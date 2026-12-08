// Tạo trận TFT giả (đúng định dạng TFT-MATCH-V1) từ dữ liệu mẫu, để kiểm thử script và làm bản test.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const demo = JSON.parse(fs.readFileSync(path.join(here, '../../public/demo/cdragon.json'), 'utf8'));
const set = demo.setData[0];
const traitByName = new Map(set.traits.map((t) => [t.name, t]));
const champs = set.champions;
const augs = demo.items.filter((i) => i.isAugment).map((i) => i.apiName);
const completed = demo.items.filter((i) => !i.isAugment && Array.isArray(i.composition) && i.composition.length === 2 && !i.apiName.includes('Emblem')).map((i) => i.apiName);

export function rng(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Các lối chơi mẫu: tộc/hệ lõi + độ mạnh
const ARCH = [
  { trait: 'Pháp Sư', power: 1.0, items: ['TFT_Item_JeweledGauntlet', 'TFT_Item_BlueBuff', 'TFT_Item_ArchangelsStaff', 'TFT_Item_RabadonsDeathcap'] },
  { trait: 'Xạ Thủ', power: 0.9, items: ['TFT_Item_GuinsoosRageblade', 'TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper', 'TFT_Item_GiantSlayer'] },
  { trait: 'Hộ Vệ', power: 0.75, items: ['TFT_Item_TitansResolve', 'TFT_Item_BrambleVest', 'TFT_Item_WarmogsArmor', 'TFT_Item_SunfireCape'] },
  { trait: 'Sát Thủ', power: 0.6, items: ['TFT_Item_EdgeofNight', 'TFT_Item_InfinityEdge', 'TFT_Item_Bloodthirster', 'TFT_Item_HandofJustice'] },
  { trait: 'Đấu Sĩ', power: 0.7, items: ['TFT_Item_SteraksGage', 'TFT_Item_Bloodthirster', 'TFT_Item_TitansResolve', 'TFT_Item_WarmogsArmor'] },
  { trait: 'Nhạc Công', power: 0.8, items: ['TFT_Item_SpearofShojin', 'TFT_Item_JeweledGauntlet', 'TFT_Item_Morellonomicon', 'TFT_Item_BlueBuff'] },
];

function pick(r, list) { return list[Math.floor(r() * list.length)]; }
// Mỗi lối chơi hợp với vài nâng cấp riêng (để số liệu mẫu có ý nghĩa)
ARCH.forEach((a, i) => { a.augs = [augs[(i * 2) % augs.length], augs[(i * 2 + 1) % augs.length], augs[(i * 2 + 7) % augs.length]]; });

function makeBoard(r) {
  const arch = pick(r, ARCH);
  const level = 7 + Math.floor(r() * 3);
  const core = champs.filter((c) => c.traits.includes(arch.trait)).sort((a, b) => b.cost - a.cost);
  const units = core.slice(0, Math.min(core.length, 4 + Math.floor(r() * 3)));
  while (units.length < level) {
    const c = pick(r, champs);
    if (!units.includes(c)) units.push(c);
  }
  const carries = [...units].sort((a, b) => b.cost - a.cost || a.apiName.localeCompare(b.apiName)).slice(0, 2);
  const outUnits = units.map((c) => {
    const isCarry = carries.includes(c);
    const items = isCarry
      ? [...arch.items].sort(() => r() - 0.5).slice(0, 3).map((it) => (r() < 0.15 ? pick(r, completed) : it))
      : r() < 0.3 ? [pick(r, completed)] : [];
    return { character_id: c.apiName, itemNames: items, rarity: c.cost - 1, tier: r() < 0.25 ? 3 : r() < 0.7 ? 2 : 1 };
  });
  const counts = new Map();
  for (const c of units) for (const t of c.traits) counts.set(t, (counts.get(t) || 0) + 1);
  const traits = [...counts].map(([name, n]) => {
    const def = traitByName.get(name);
    const bps = (def?.effects || []).map((e) => e.minUnits);
    const tier = bps.filter((b) => n >= b).length;
    return { name: def?.apiName || name, num_units: n, style: tier, tier_current: tier, tier_total: bps.length };
  });
  const chosen = [0, 1, 2].map(() => (r() < 0.45 ? pick(r, arch.augs) : pick(r, augs)));
  const bonus = chosen.filter((a) => arch.augs.includes(a)).length * 0.25;
  const strength = arch.power + units.reduce((s, c) => s + c.cost, 0) / 40 + level * 0.05 + bonus + r() * 1.2;
  return { strength, level, traits, units: outUnits, augments: chosen };
}

export function makeMatch(id, ts = Date.now()) {
  const r = rng(id);
  const boards = Array.from({ length: 8 }, () => makeBoard(r)).sort((a, b) => b.strength - a.strength);
  return {
    metadata: { match_id: id, participants: boards.map((_, i) => `puuid-${id}-${i}`) },
    info: {
      game_datetime: ts,
      game_version: 'Version 19.1 (mock)',
      queue_id: 1100,
      tft_set_number: 19,
      participants: boards.map((b, i) => ({
        placement: i + 1, level: b.level, augments: b.augments, traits: b.traits, units: b.units, puuid: `puuid-${id}-${i}`,
      })),
    },
  };
}
