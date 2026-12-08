// Dữ liệu TFT từ Data Dragon của Riot (cập nhật theo lịch patch TFT).
// Từ Set 19 (client Unreal) Data Dragon có tên, giá, ảnh tướng/đồ/tộc hệ
// nhưng KHÔNG có tộc/hệ của từng tướng, mốc kích hoạt, kỹ năng và công thức đồ.
import type { Champion, GameData, Item, Trait } from './types';

const DD = 'https://ddragon.leagueoflegends.com';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

const DD_LOCALE: Record<string, string> = { vi_vn: 'vi_VN', en_us: 'en_US' };

async function getJson(url: string): Promise<Raw> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

/** Đoán số set từ mã tướng: DA_19_Ahri, DA_AkaliKDA19 → 19 */
export function guessSetNumber(ids: string[]): number {
  const count = new Map<number, number>();
  for (const id of ids) {
    const m = id.match(/(\d{1,2})(?=_|$)/g);
    if (!m) continue;
    const n = Number(m[m.length - 1]);
    if (n >= 1 && n <= 40) count.set(n, (count.get(n) || 0) + 1);
  }
  let best = 0, bestN = 0;
  for (const [n, c] of count) if (c > bestN) { best = n; bestN = c; }
  return best;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Công thức đồ chuẩn (theo tên tiếng Anh). Data Dragon không có công thức nên dùng bảng này.
const COMPONENTS = [
  'B.F. Sword', 'Recurve Bow', 'Needlessly Large Rod', 'Tear of the Goddess',
  'Chain Vest', 'Negatron Cloak', "Giant's Belt", 'Sparring Gloves',
];
const RECIPES: [string, string, string[]][] = [
  ['B.F. Sword', 'B.F. Sword', ['Deathblade']],
  ['B.F. Sword', 'Recurve Bow', ['Giant Slayer']],
  ['B.F. Sword', 'Needlessly Large Rod', ['Hextech Gunblade']],
  ['B.F. Sword', 'Tear of the Goddess', ['Spear of Shojin']],
  ['B.F. Sword', 'Chain Vest', ['Edge of Night']],
  ['B.F. Sword', 'Negatron Cloak', ['Bloodthirster']],
  ['B.F. Sword', "Giant's Belt", ["Sterak's Gage"]],
  ['B.F. Sword', 'Sparring Gloves', ['Infinity Edge']],
  ['Recurve Bow', 'Recurve Bow', ['Red Buff']],
  ['Recurve Bow', 'Needlessly Large Rod', ["Guinsoo's Rageblade"]],
  ['Recurve Bow', 'Tear of the Goddess', ['Void Staff']],
  ['Recurve Bow', 'Chain Vest', ["Titan's Resolve"]],
  ['Recurve Bow', 'Negatron Cloak', ["Kraken's Fury", "Runaan's Hurricane"]],
  ['Recurve Bow', "Giant's Belt", ["Nashor's Tooth"]],
  ['Recurve Bow', 'Sparring Gloves', ['Last Whisper']],
  ['Needlessly Large Rod', 'Needlessly Large Rod', ["Rabadon's Deathcap"]],
  ['Needlessly Large Rod', 'Tear of the Goddess', ["Archangel's Staff"]],
  ['Needlessly Large Rod', 'Chain Vest', ['Crownguard']],
  ['Needlessly Large Rod', 'Negatron Cloak', ['Ionic Spark']],
  ['Needlessly Large Rod', "Giant's Belt", ['Morellonomicon']],
  ['Needlessly Large Rod', 'Sparring Gloves', ['Jeweled Gauntlet']],
  ['Tear of the Goddess', 'Tear of the Goddess', ['Blue Buff']],
  ['Tear of the Goddess', 'Chain Vest', ["Protector's Vow"]],
  ['Tear of the Goddess', 'Negatron Cloak', ['Adaptive Helm']],
  ['Tear of the Goddess', "Giant's Belt", ['Spirit Visage']],
  ['Tear of the Goddess', 'Sparring Gloves', ['Hand of Justice']],
  ['Chain Vest', 'Chain Vest', ['Bramble Vest']],
  ['Chain Vest', 'Negatron Cloak', ['Gargoyle Stoneplate']],
  ['Chain Vest', "Giant's Belt", ['Sunfire Cape']],
  ['Chain Vest', 'Sparring Gloves', ['Steadfast Heart']],
  ['Negatron Cloak', 'Negatron Cloak', ["Dragon's Claw"]],
  ['Negatron Cloak', "Giant's Belt", ['Evenshroud']],
  ['Negatron Cloak', 'Sparring Gloves', ['Quicksilver']],
  ["Giant's Belt", "Giant's Belt", ["Warmog's Armor"]],
  ["Giant's Belt", 'Sparring Gloves', ["Striker's Flail"]],
  ['Sparring Gloves', 'Sparring Gloves', ["Thief's Gloves"]],
];

export async function fetchDDragon(locale: string): Promise<GameData> {
  const versions: string[] = await getJson(`${DD}/api/versions.json`);
  const v = versions[0];
  const loc = DD_LOCALE[locale] || 'en_US';
  const file = (name: string, l = loc) => getJson(`${DD}/cdn/${v}/data/${l}/${name}.json`);
  const img = (group: string, f?: string) => (f ? `${DD}/cdn/${v}/img/${group}/${f}` : '');

  let champsRaw: Raw, traitsRaw: Raw, itemsRaw: Raw;
  try {
    [champsRaw, traitsRaw, itemsRaw] = await Promise.all([file('tft-champion'), file('tft-trait'), file('tft-item')]);
  } catch {
    [champsRaw, traitsRaw, itemsRaw] = await Promise.all([
      file('tft-champion', 'en_US'), file('tft-trait', 'en_US'), file('tft-item', 'en_US'),
    ]);
  }
  const augRaw: Raw = await file('tft-augments').catch(() => file('tft-augments', 'en_US')).catch(() => ({ data: {} }));
  const augments: Item[] = Object.values<Raw>(augRaw.data || {})
    .filter((a) => a && a.id && a.name)
    .map((a) => ({ id: a.id, name: a.name, icon: img(a.image?.group || 'tft-augment', a.image?.full), desc: '' }));
  // Tên tiếng Anh của đồ để ghép công thức
  const itemsEn: Raw = loc === 'en_US' ? itemsRaw : await file('tft-item', 'en_US').catch(() => itemsRaw);

  const champions: Champion[] = Object.values<Raw>(champsRaw.data || {})
    .filter((c) => c && c.id && c.name && Number(c.cost ?? c.tier) >= 1 && Number(c.cost ?? c.tier) <= 10)
    .map((c) => ({
      id: c.id,
      name: c.name,
      cost: Number(c.cost ?? c.tier),
      traits: [],
      icon: img(c.image?.group || 'tft-champion', c.image?.icon || c.image?.full),
      abilityName: '',
      abilityDesc: '',
    }))
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));

  const traits: Trait[] = Object.values<Raw>(traitsRaw.data || {})
    .filter((t) => t && t.id && t.name)
    .map((t) => ({ id: t.id, name: t.name, icon: img(t.image?.group || 'tft-trait', t.image?.full), desc: '', breakpoints: [] }));

  const enName = new Map<string, string>(); // id → tên tiếng Anh đã chuẩn hoá
  for (const it of Object.values<Raw>(itemsEn.data || {})) if (it?.id) enName.set(it.id, norm(it.name || ''));
  const all: Raw[] = Object.values<Raw>(itemsRaw.data || {}).filter((it) => it && it.id && it.name && !/radiant|artifact|ornn|consumable|changeme/i.test(it.id));
  const byEn = new Map<string, Raw>();
  for (const it of all) {
    const key = enName.get(it.id) || norm(it.name);
    // ưu tiên mã ngắn gọn (bỏ bản biến thể)
    if (!byEn.has(key) || String(it.id).length < String(byEn.get(key).id).length) byEn.set(key, it);
  }

  const toItem = (it: Raw, recipe?: [string, string]): Item => ({
    id: it.id, name: it.name, icon: img(it.image?.group || 'tft-item', it.image?.full), desc: '', recipe,
  });

  const compByName = new Map<string, Raw>();
  for (const n of COMPONENTS) {
    const it = byEn.get(norm(n));
    if (it) compByName.set(n, it);
  }
  const items: Item[] = [];
  for (const [a, b, names] of RECIPES) {
    const ca = compByName.get(a), cb = compByName.get(b);
    if (!ca || !cb) continue;
    const done = names.map((n) => byEn.get(norm(n))).find(Boolean);
    if (done) items.push(toItem(done, [ca.id, cb.id]));
  }
  const used = new Set(items.flatMap((i) => i.recipe || []));
  const components = COMPONENTS.map((n) => compByName.get(n)).filter((c) => c && used.has(c.id)).map((c) => toItem(c));

  return {
    setNumber: guessSetNumber(champions.map((c) => c.id)),
    setName: '',
    locale,
    fetchedAt: Date.now(),
    champions,
    traits,
    components,
    items: items.sort((a, b) => a.name.localeCompare(b.name)),
    augments,
    allItems: Object.values<Raw>(itemsRaw.data || {}).filter((it) => it && it.id && it.name).map((it) => toItem(it)),
    source: 'ddragon',
    partial: true,
  };
}
