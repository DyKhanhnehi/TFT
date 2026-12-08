// Gom số liệu trận TFT thành các bảng có thể cộng dồn theo ngày, rồi xuất ra stats.json cho app.
// Không phụ thuộc thư viện ngoài. Dùng chung cho script thu thập và cho bản test (dữ liệu mẫu).

export function emptyAgg(set) {
  return {
    v: 1, set, matches: 0, boards: 0,
    regions: {}, versions: {},
    champ: {}, champItem: {}, item: {}, trait: {}, traitBp: {}, aug: {}, champTrait: {}, comps: {},
  };
}

function inc(obj, key, place) {
  const e = obj[key] || (obj[key] = { n: 0, p: 0, t4: 0, w: 0 });
  e.n += 1;
  e.p += place;
  if (place <= 4) e.t4 += 1;
  if (place === 1) e.w += 1;
  return e;
}

/** Lấy nâng cấp của người chơi. Riot từng đổi tên trường nên dò nhiều kiểu. */
export function findAugments(p) {
  for (const k of ['augments', 'augmentNames', 'augment_names', 'augmentIds', 'augment_ids']) {
    if (Array.isArray(p?.[k]) && p[k].length) return p[k].map((a) => (typeof a === 'string' ? a : a?.name || a?.id || a?.apiName)).filter(Boolean);
  }
  // dò mảng bất kỳ có phần tử chứa chữ "Augment"
  for (const [k, v] of Object.entries(p || {})) {
    if (!Array.isArray(v) || !v.length || k === 'units' || k === 'traits') continue;
    const ids = v.map((a) => (typeof a === 'string' ? a : a?.name || a?.id || a?.apiName)).filter((x) => typeof x === 'string');
    if (ids.length && ids.some((x) => /augment/i.test(x))) return ids;
  }
  return [];
}

/** Rút gọn 1 trận từ TFT-MATCH-V1 (chỉ giữ thứ cần cho thống kê, không giữ tên/PUUID người chơi). */
export function compactMatch(m, region) {
  const info = m?.info || {};
  return {
    id: m?.metadata?.match_id || '',
    set: Number(info.tft_set_number) || 0,
    queue: Number(info.queue_id) || 0,
    ver: String(info.game_version || ''),
    ts: Number(info.game_datetime) || 0,
    region,
    boards: (info.participants || []).map((p) => ({
      place: Number(p.placement) || 8,
      level: Number(p.level) || 0,
      augments: findAugments(p),
      traits: (p.traits || []).map((t) => ({
        id: t.name, n: Number(t.num_units) || 0, tier: Number(t.tier_current) || 0, total: Number(t.tier_total) || 0,
      })),
      units: (p.units || []).map((u) => ({
        id: u.character_id, star: Number(u.tier) || 1, items: Array.isArray(u.itemNames) ? u.itemNames.filter(Boolean) : [],
      })).filter((u) => u.id),
    })),
  };
}

/** Chữ ký đội hình: tộc/hệ chính + 2 chủ lực (tướng cầm nhiều đồ nhất). */
export function compSignature(board) {
  const main = board.traits
    .filter((t) => t.tier >= 1 && t.total > 1)
    .sort((a, b) => b.tier / b.total - a.tier / a.total || b.n - a.n || String(a.id).localeCompare(String(b.id)))[0];
  const carries = [...board.units]
    .sort((a, b) => b.items.length - a.items.length || b.star - a.star || String(a.id).localeCompare(String(b.id)))
    .slice(0, 2)
    .map((u) => u.id)
    .sort();
  return `${main ? main.id : '-'}|${carries.join('+')}`;
}

export function addMatch(agg, cm) {
  agg.matches += 1;
  agg.regions[cm.region] = (agg.regions[cm.region] || 0) + 1;
  if (cm.ver) agg.versions[cm.ver] = (agg.versions[cm.ver] || 0) + 1;

  for (const b of cm.boards) {
    const place = b.place;
    agg.boards += 1;
    const present = b.traits.filter((t) => t.n > 0).map((t) => t.id);
    const uniq = [...new Set(b.units.map((u) => u.id))];

    for (const id of uniq) {
      const e = inc(agg.champ, id, place);
      const best = Math.max(...b.units.filter((u) => u.id === id).map((u) => u.star));
      e.s = e.s || [0, 0, 0, 0, 0];
      e.s[Math.min(4, Math.max(1, best))] += 1;
      const ct = agg.champTrait[id] || (agg.champTrait[id] = {});
      for (const t of present) ct[t] = (ct[t] || 0) + 1;
    }
    for (const u of b.units) {
      const ci = agg.champItem[u.id] || (agg.champItem[u.id] = {});
      for (const it of u.items) {
        inc(agg.item, it, place);
        const e = ci[it] || (ci[it] = { n: 0, p: 0 });
        e.n += 1;
        e.p += place;
      }
    }
    for (const t of b.traits) {
      const bp = agg.traitBp[t.id] || (agg.traitBp[t.id] = { max: 0 });
      bp.max = Math.max(bp.max, t.total);
      if (t.tier >= 1) {
        const k = String(t.tier);
        bp[k] = bp[k] === undefined ? t.n : Math.min(bp[k], t.n);
        const e = inc(agg.trait, t.id, place);
        e.lv = e.lv || {};
        const l = e.lv[k] || (e.lv[k] = { n: 0, p: 0 });
        l.n += 1;
        l.p += place;
      }
    }
    b.augments.slice(0, 3).forEach((a, i) => {
      const e = inc(agg.aug, a, place);
      e.s = e.s || [[0, 0], [0, 0], [0, 0]];
      e.s[i][0] += 1;
      e.s[i][1] += place;
    });

    const sig = compSignature(b);
    const c = agg.comps[sig] || (agg.comps[sig] = { n: 0, p: 0, t4: 0, w: 0, lvl: 0, units: {}, traits: {}, augs: {} });
    c.n += 1;
    c.p += place;
    if (place <= 4) c.t4 += 1;
    if (place === 1) c.w += 1;
    c.lvl += b.level;
    for (const id of uniq) {
      const cu = c.units[id] || (c.units[id] = { n: 0, star: 0, items: {} });
      cu.n += 1;
      cu.star += Math.max(...b.units.filter((u) => u.id === id).map((u) => u.star));
      for (const u of b.units.filter((x) => x.id === id)) for (const it of u.items) cu.items[it] = (cu.items[it] || 0) + 1;
    }
    for (const t of b.traits) if (t.tier >= 1) c.traits[t.id] = (c.traits[t.id] || 0) + 1;
    // Nâng cấp theo đội hình (vị trí trong mảng = vòng chọn 2-1, 3-2, 4-2)
    c.augs = c.augs || {};
    b.augments.slice(0, 3).forEach((a, i) => {
      const ca = c.augs[a] || (c.augs[a] = { n: 0, p: 0, s: [[0, 0], [0, 0], [0, 0]] });
      ca.n += 1;
      ca.p += place;
      ca.s[i][0] += 1;
      ca.s[i][1] += place;
    });
  }
}

/** Cộng 2 bảng (dùng để gộp nhiều ngày). */
export function mergeAgg(a, b) {
  const out = sumDeep(a, b, []);
  out.set = a.set;
  out.v = 1;
  // traitBp: mốc = số tướng nhỏ nhất từng thấy ở mỗi bậc, max = số bậc lớn nhất
  out.traitBp = {};
  for (const id of new Set([...Object.keys(a.traitBp || {}), ...Object.keys(b.traitBp || {})])) {
    const x = a.traitBp?.[id] || {}, y = b.traitBp?.[id] || {};
    const o = { max: Math.max(x.max || 0, y.max || 0) };
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (k === 'max') continue;
      o[k] = Math.min(x[k] ?? Infinity, y[k] ?? Infinity);
    }
    out.traitBp[id] = o;
  }
  return out;
}

function sumDeep(a, b, path) {
  if (a === undefined) return clone(b);
  if (b === undefined) return clone(a);
  if (typeof a === 'number' && typeof b === 'number') return a + b;
  if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    return Array.from({ length: n }, (_, i) => sumDeep(a[i], b[i], path));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = sumDeep(a[k], b[k], [...path, k]);
    return o;
  }
  return clone(b);
}

const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

/** Cắt bớt phần ít gặp để file ngày không phình to. */
export function pruneAgg(agg, { maxComps = 300, maxItemsPerChamp = 15, maxItemsPerCompUnit = 8 } = {}) {
  const comps = Object.entries(agg.comps).sort((x, y) => y[1].n - x[1].n).slice(0, maxComps);
  agg.comps = {};
  for (const [sig, c] of comps) {
    const units = {};
    for (const [id, u] of Object.entries(c.units)) {
      if (u.n < Math.max(1, c.n * 0.05)) continue;
      u.items = Object.fromEntries(Object.entries(u.items).sort((x, y) => y[1] - x[1]).slice(0, maxItemsPerCompUnit));
      units[id] = u;
    }
    c.units = units;
    c.augs = Object.fromEntries(Object.entries(c.augs || {}).sort((x, y) => y[1].n - x[1].n).slice(0, 60));
    agg.comps[sig] = c;
  }
  for (const id of Object.keys(agg.champItem)) {
    agg.champItem[id] = Object.fromEntries(Object.entries(agg.champItem[id]).sort((x, y) => y[1].n - x[1].n).slice(0, maxItemsPerChamp));
  }
  return agg;
}

const r = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/** Xuất ra file stats.json gọn cho app. */
export function finalize(agg, { updated = new Date().toISOString(), regions } = {}) {
  const B = Math.max(1, agg.boards);
  const stat = (e) => ({ games: e.n, avg: r(e.p / e.n, 2), top4: r(e.t4 / e.n), win: r(e.w / e.n), pick: r(e.n / B, 4) });
  const minGames = Math.max(10, Math.round(B * 0.0005));
  const minItemGames = Math.max(25, Math.round(B * 0.0015));

  const champAvg = {};
  for (const [id, e] of Object.entries(agg.champ)) champAvg[id] = e.p / e.n;

  const champions = Object.entries(agg.champ)
    .filter(([, e]) => e.n >= minGames)
    .map(([id, e]) => ({
      id,
      ...stat(e),
      stars: (e.s || []).slice(1, 4).map((x) => r(x / e.n)),
      items: Object.entries(agg.champItem[id] || {})
        .filter(([, x]) => x.n >= Math.max(5, e.n * 0.02))
        .sort((x, y) => y[1].n - x[1].n)
        .slice(0, 8)
        .map(([iid, x]) => ({ id: iid, games: x.n, avg: r(x.p / x.n, 2), freq: r(x.n / e.n) })),
    }));

  // Biến động thứ hạng ước tính của đồ: hạng TB của tướng khi cầm đồ trừ hạng TB chung của tướng đó
  const itemChamps = {};
  for (const [cid, items] of Object.entries(agg.champItem)) {
    for (const [iid, x] of Object.entries(items)) (itemChamps[iid] = itemChamps[iid] || []).push([cid, x]);
  }
  const items = Object.entries(agg.item)
    .filter(([, e]) => e.n >= minItemGames)
    .map(([id, e]) => {
      const list = itemChamps[id] || [];
      let n = 0, d = 0;
      for (const [cid, x] of list) {
        if (champAvg[cid] === undefined) continue;
        n += x.n;
        d += x.n * (x.p / x.n - champAvg[cid]);
      }
      return {
        id,
        ...stat(e),
        delta: n ? r(d / n, 2) : 0,
        champs: list.sort((x, y) => y[1].n - x[1].n).slice(0, 6).map(([cid, x]) => ({ id: cid, games: x.n, avg: r(x.p / x.n, 2) })),
      };
    });

  const breakpoints = {};
  for (const [id, bp] of Object.entries(agg.traitBp)) {
    const tiers = Object.keys(bp).filter((k) => k !== 'max').map(Number).sort((a, b) => a - b);
    const list = [];
    for (const t of tiers) if (Number.isFinite(bp[t]) && (!list.length || bp[t] > list[list.length - 1])) list.push(bp[t]);
    if (list.length) breakpoints[id] = list;
  }

  const traits = Object.entries(agg.trait)
    .filter(([, e]) => e.n >= minGames)
    .map(([id, e]) => ({
      id,
      ...stat(e),
      levels: Object.entries(e.lv || {})
        .map(([tier, x]) => ({ tier: Number(tier), units: breakpoints[id]?.[Number(tier) - 1] ?? null, games: x.n, avg: r(x.p / x.n, 2), freq: r(x.n / e.n) }))
        .sort((a, b) => a.tier - b.tier),
    }));

  const augments = Object.entries(agg.aug)
    .filter(([, e]) => e.n >= minGames)
    .map(([id, e]) => ({
      id,
      ...stat(e),
      stages: (e.s || []).map(([n, p]) => (n ? { games: n, avg: r(p / n, 2) } : null)),
    }));

  const minComp = Math.max(15, Math.round(B * 0.001));
  const comps = Object.entries(agg.comps)
    .filter(([, c]) => c.n >= minComp)
    .map(([sig, c]) => {
      const units = Object.entries(c.units)
        .map(([id, u]) => ({
          id,
          freq: r(u.n / c.n),
          star: r(u.star / u.n, 2),
          items: Object.entries(u.items).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([iid, n]) => ({ id: iid, freq: r(n / u.n) })).filter((x) => x.freq >= 0.15),
        }))
        .filter((u) => u.freq >= 0.3)
        .sort((a, b) => b.freq - a.freq)
        .slice(0, 10);
      return {
        id: sig,
        mainTrait: sig.split('|')[0],
        carries: (sig.split('|')[1] || '').split('+').filter(Boolean),
        games: c.n, avg: r(c.p / c.n, 2), top4: r(c.t4 / c.n), win: r(c.w / c.n), pick: r(c.n / B, 4),
        level: r(c.lvl / c.n, 1),
        units,
        traits: Object.entries(c.traits).map(([id, n]) => ({ id, freq: r(n / c.n) })).filter((t) => t.freq >= 0.5).sort((a, b) => b.freq - a.freq),
        // Nâng cấp hợp đội hình: hạng TB khi chọn nâng cấp đó, so với hạng TB chung của đội hình (âm = tốt hơn)
        augments: Object.entries(c.augs || {})
          .filter(([, a]) => a.n >= Math.max(3, c.n * 0.02))
          .map(([id, a]) => ({
            id, games: a.n, avg: r(a.p / a.n, 2), delta: r(a.p / a.n - c.p / c.n, 2), freq: r(a.n / c.n),
            stages: a.s.map(([n, p]) => (n ? { games: n, avg: r(p / n, 2), delta: r(p / n - c.p / c.n, 2) } : null)),
          }))
          // xếp theo hạng TB đã "kéo về" hạng TB đội hình khi ít trận, tránh nâng cấp hiếm lên đầu do may mắn
          .sort((x, y) => (x.games * x.avg + 10 * c.p / c.n) / (x.games + 10) - (y.games * y.avg + 10 * c.p / c.n) / (y.games + 10))
          .slice(0, 30),
      };
    })
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 80);

  // Suy ra tướng thuộc tộc/hệ nào: tướng có mặt thì tộc/hệ đó luôn có mặt
  const champTraits = {};
  for (const [cid, ct] of Object.entries(agg.champTrait)) {
    const n = agg.champ[cid]?.n || 0;
    if (n < 30) continue;
    const list = Object.entries(ct).filter(([, k]) => k / n >= 0.99).map(([t]) => t);
    if (list.length) champTraits[cid] = list;
  }

  const versions = Object.entries(agg.versions).sort((a, b) => b[1] - a[1]);
  return {
    v: 1,
    set: agg.set,
    updated,
    matches: agg.matches,
    boards: agg.boards,
    regions: regions || Object.keys(agg.regions),
    version: versions[0]?.[0] || '',
    collecting: agg.boards < 4000,
    champions, items, traits, augments, comps, champTraits, breakpoints,
  };
}
