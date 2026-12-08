// Thu thập trận TFT xếp hạng của Thách Đấu / Đại Cao Thủ / Cao Thủ qua Riot API,
// gộp số liệu theo ngày và xuất public/stats/latest.json cho app.
//
// Biến môi trường:
//   RIOT_API_KEY        bắt buộc (không có thì script bỏ qua, không lỗi)
//   REGIONS             mặc định na1,euw1,eun1,kr,vn2
//   DAYS                số ngày gần nhất đưa vào thống kê, mặc định 3
//   MAX_MINUTES         thời gian chạy tối đa mỗi lần, mặc định 45
//   PLAYERS_PER_REGION  số người chơi top mỗi server, mặc định 200
//   MATCHES_PER_PLAYER  số trận gần nhất lấy mỗi người, mặc định 20
//   RATE_LIMITS         giới hạn mỗi vùng "số_request:giây,...", mặc định 20:1,100:120 (key cá nhân)
//   RIOT_BASE           chỉ dùng khi kiểm thử với server giả
import fs from 'node:fs/promises';
import path from 'node:path';
import { emptyAgg, compactMatch, addMatch, mergeAgg, pruneAgg, finalize } from './aggregate.mjs';

const env = process.env;
const KEY = env.RIOT_API_KEY;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'public', 'stats');

const REGIONS = (env.REGIONS || 'na1,euw1,eun1,kr,vn2').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const DAYS = Number(env.DAYS || 3);
const MAX_MIN = Number(env.MAX_MINUTES || 45);
const PLAYERS = Number(env.PLAYERS_PER_REGION || 200);
const PER_PLAYER = Number(env.MATCHES_PER_PLAYER || 20);
const LIMITS = (env.RATE_LIMITS || '20:1,100:120').split(',').map((x) => {
  const [n, s] = x.split(':').map(Number);
  return { n, ms: s * 1000 };
});
const RANKED_QUEUE = 1100;

const ROUTE = {
  na1: 'americas', br1: 'americas', la1: 'americas', la2: 'americas',
  euw1: 'europe', eun1: 'europe', tr1: 'europe', ru: 'europe', me1: 'europe',
  kr: 'asia', jp1: 'asia',
  vn2: 'sea', oc1: 'sea', sg2: 'sea', tw2: 'sea', ph2: 'sea', th2: 'sea',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const dayOf = (ts) => new Date(ts).toISOString().slice(0, 10);

/* ---------- Giới hạn tốc độ theo từng vùng (mỗi host có hạn mức riêng) ---------- */
const stamps = new Map();
async function acquire(host) {
  const list = stamps.get(host) || [];
  stamps.set(host, list);
  for (;;) {
    const now = Date.now();
    let wait = 0;
    for (const { n, ms } of LIMITS) {
      const recent = list.filter((t) => now - t < ms);
      if (recent.length >= n) wait = Math.max(wait, recent[recent.length - n] + ms - now + 50);
    }
    if (wait <= 0) break;
    await sleep(wait);
  }
  list.push(Date.now());
  const keep = Math.max(...LIMITS.map((l) => l.ms));
  while (list.length && Date.now() - list[0] > keep) list.shift();
}

class FatalError extends Error {}

async function riot(host, p) {
  const url = env.RIOT_BASE ? `${env.RIOT_BASE}/${host}${p}` : `https://${host}.api.riotgames.com${p}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    await acquire(host);
    let res;
    try {
      res = await fetch(url, { headers: { 'X-Riot-Token': KEY } });
    } catch (e) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if (res.status === 401 || res.status === 403) throw new FatalError(`Riot API từ chối key (HTTP ${res.status}). Kiểm tra lại secret RIOT_API_KEY.`);
    if (res.status === 429) {
      const s = Number(res.headers.get('retry-after') || 10);
      log(`429 ở ${host}, đợi ${s}s`);
      await sleep(s * 1000 + 200);
      continue;
    }
    await sleep(1500 * (attempt + 1)); // 5xx
  }
  return null;
}

/* ---------- Đọc/ghi dữ liệu ---------- */
async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
}

async function loadSeen() {
  const dir = path.join(DATA, 'seen');
  const seen = new Set();
  const files = await fs.readdir(dir).catch(() => []);
  const cutoff = dayOf(Date.now() - (DAYS + 2) * 86400e3);
  for (const f of files) {
    const d = f.replace('.txt', '');
    if (d < cutoff) { await fs.rm(path.join(dir, f)).catch(() => {}); continue; }
    const txt = await fs.readFile(path.join(dir, f), 'utf8').catch(() => '');
    txt.split('\n').filter(Boolean).forEach((id) => seen.add(id));
  }
  return seen;
}

async function topPlayers(platform) {
  const out = [];
  for (const tier of ['challenger', 'grandmaster', 'master']) {
    if (out.length >= PLAYERS) break;
    const league = await riot(platform, `/tft/league/v1/${tier}?queue=RANKED_TFT`);
    const entries = (league?.entries || []).sort((a, b) => (b.leaguePoints || 0) - (a.leaguePoints || 0));
    for (const e of entries) {
      if (out.length >= PLAYERS) break;
      let puuid = e.puuid;
      if (!puuid && e.summonerId) {
        const s = await riot(platform, `/tft/summoner/v1/summoners/${e.summonerId}`);
        puuid = s?.puuid;
      }
      if (puuid) out.push(puuid);
    }
  }
  return out;
}

async function main() {
  if (!KEY) {
    log('Chưa có RIOT_API_KEY, bỏ qua bước thu thập.');
    return;
  }
  const started = Date.now();
  const deadline = started + MAX_MIN * 60e3;
  const startTime = Math.floor((Date.now() - DAYS * 86400e3) / 1000);
  const seen = await loadSeen();
  const newIds = [];
  const dayAggs = new Map(); // "set/day" → agg
  let fetched = 0, kept = 0;
  let sampleSaved = false;

  // Gom server theo vùng định tuyến (mỗi vùng có hạn mức riêng nên chạy song song)
  const byRoute = new Map();
  for (const p of REGIONS) {
    if (!ROUTE[p]) { log(`Bỏ qua server lạ: ${p}`); continue; }
    byRoute.set(ROUTE[p], [...(byRoute.get(ROUTE[p]) || []), p]);
  }

  await Promise.all([...byRoute.entries()].map(async ([route, platforms]) => {
    // 1. Danh sách người chơi top
    const players = [];
    for (const p of platforms) {
      const list = await topPlayers(p);
      log(`${p}: ${list.length} người chơi`);
      list.forEach((puuid) => players.push({ puuid, platform: p }));
    }
    // 2. Mã trận gần đây (xen kẽ giữa các server cho đều)
    players.sort((a, b) => platforms.indexOf(a.platform) - platforms.indexOf(b.platform));
    const queue = [];
    const queued = new Set();
    for (const { puuid, platform } of interleave(players)) {
      if (Date.now() > deadline) break;
      const ids = await riot(route, `/tft/match/v1/matches/by-puuid/${puuid}/ids?start=0&count=${PER_PLAYER}&startTime=${startTime}`);
      for (const id of ids || []) {
        if (seen.has(id) || queued.has(id)) continue;
        queued.add(id);
        queue.push({ id, platform });
      }
    }
    log(`${route}: ${queue.length} trận mới cần tải`);
    // 3. Chi tiết trận
    for (const { id, platform } of queue) {
      if (Date.now() > deadline) break;
      const m = await riot(route, `/tft/match/v1/matches/${id}`);
      if (!m) continue;
      fetched += 1;
      if (!sampleSaved) {
        sampleSaved = true;
        await saveSample(m).catch(() => {});
      }
      seen.add(id);
      newIds.push(id);
      const cm = compactMatch(m, platform);
      if (cm.queue !== RANKED_QUEUE || !cm.set || cm.boards.length === 0) continue;
      const key = `${cm.set}/${dayOf(cm.ts || Date.now())}`;
      const agg = dayAggs.get(key) || emptyAgg(cm.set);
      addMatch(agg, cm);
      dayAggs.set(key, agg);
      kept += 1;
    }
  })).catch((e) => {
    if (e instanceof FatalError) { console.error(e.message); process.exitCode = 1; }
    else throw e;
  });

  log(`Đã tải ${fetched} trận, ${kept} trận xếp hạng dùng được.`);

  // 4. Ghi mã trận đã xem
  if (newIds.length) {
    await fs.mkdir(path.join(DATA, 'seen'), { recursive: true });
    await fs.appendFile(path.join(DATA, 'seen', `${dayOf(Date.now())}.txt`), newIds.join('\n') + '\n');
  }

  // 5. Cộng vào file của từng ngày
  for (const [key, agg] of dayAggs) {
    const file = path.join(DATA, 'days', `${key}.json`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    const old = await readJson(file, null);
    const merged = old ? mergeAgg(old, agg) : agg;
    await fs.writeFile(file, JSON.stringify(pruneAgg(merged)));
  }

  await buildLatest();
}

/** Lưu cấu trúc 1 trận mẫu (đã bỏ thông tin người chơi) để kiểm tra Riot có đổi định dạng không */
async function saveSample(m) {
  const strip = (o) => {
    if (Array.isArray(o)) return o.slice(0, 3).map(strip);
    if (o && typeof o === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(o)) {
        if (/puuid|riotId|gameName|tagLine|summoner/i.test(k)) continue;
        out[k] = strip(v);
      }
      return out;
    }
    return o;
  };
  const p0 = m?.info?.participants?.[0] || {};
  const sample = { infoKeys: Object.keys(m?.info || {}), participantKeys: Object.keys(p0), participant: strip(p0) };
  await fs.mkdir(DATA, { recursive: true });
  await fs.writeFile(path.join(DATA, 'sample-match.json'), JSON.stringify(sample, null, 1));
}

function* interleave(players) {
  const groups = new Map();
  for (const p of players) groups.set(p.platform, [...(groups.get(p.platform) || []), p]);
  const lists = [...groups.values()];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) yield l[i];
}

/** Gộp các ngày gần nhất của set mới nhất thành public/stats/latest.json */
export async function buildLatest() {
  const daysDir = path.join(DATA, 'days');
  const sets = (await fs.readdir(daysDir).catch(() => [])).map(Number).filter(Boolean).sort((a, b) => b - a);
  if (!sets.length) { log('Chưa có dữ liệu để tổng hợp.'); return; }
  const set = sets[0];
  const cutoff = dayOf(Date.now() - DAYS * 86400e3);
  const purge = dayOf(Date.now() - (DAYS + 1) * 86400e3);
  let total = null;
  for (const s of sets) {
    const files = await fs.readdir(path.join(daysDir, String(s))).catch(() => []);
    for (const f of files) {
      const day = f.replace('.json', '');
      const file = path.join(daysDir, String(s), f);
      if (day < purge) { await fs.rm(file).catch(() => {}); continue; } // dọn ngày cũ
      if (s !== set || day < cutoff) continue;
      const agg = await readJson(file, null);
      if (agg) total = total ? mergeAgg(total, agg) : agg;
    }
  }
  if (!total) { log('Không có ngày nào trong khoảng thống kê.'); return; }
  const stats = finalize(total, { regions: REGIONS });
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(path.join(OUT, 'latest.json'), JSON.stringify(stats));
  log(`Xuất stats: set ${stats.set}, ${stats.matches} trận, ${stats.comps.length} đội hình, ${stats.champions.length} tướng.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
