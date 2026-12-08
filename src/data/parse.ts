// Chuyển file JSON khổng lồ của Community Dragon thành dữ liệu gọn cho set mới nhất.
import type { Champion, GameData, Item, Trait } from './types';

const ASSET_BASE = 'https://raw.communitydragon.org/latest/game/';

/** Đổi đường dẫn .tex/.dds trong file JSON thành link ảnh .png tải được. */
export function assetUrl(path: string | null | undefined): string {
  if (!path) return '';
  return ASSET_BASE + path.toLowerCase().replace(/\.(tex|dds)$/, '.png');
}

type Effects = Record<string, number | null | undefined> | undefined;

/** Thay biến @Ten@ / @Ten*100@ bằng số, bỏ thẻ định dạng. */
export function cleanDesc(desc: string | null | undefined, effects?: Effects): string {
  if (!desc) return '';
  let s = desc.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/@([A-Za-z0-9_.]+)(\*100)?@/g, (_m, key: string, pct?: string) => {
    const raw = effects ? findEffect(effects, key) : undefined;
    if (raw === undefined || raw === null) return '?';
    const v = pct ? raw * 100 : raw;
    return String(Math.round(v * 10) / 10);
  });
  s = s.replace(/%i:[A-Za-z0-9_]+%/g, '');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

function findEffect(effects: NonNullable<Effects>, key: string): number | undefined {
  if (key in effects) return effects[key] ?? undefined;
  const lower = key.toLowerCase();
  for (const k of Object.keys(effects)) if (k.toLowerCase() === lower) return effects[k] ?? undefined;
  return undefined;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

function pickSet(raw: Raw): Raw | null {
  let sets: Raw[] = [];
  if (Array.isArray(raw.setData)) sets = raw.setData;
  else if (raw.sets && typeof raw.sets === 'object') {
    sets = Object.entries(raw.sets).map(([num, s]: [string, Raw]) => ({ number: Number(num), ...s }));
  }
  sets = sets.filter((s) => Array.isArray(s.champions) && s.champions.length > 0);
  if (sets.length === 0) return null;
  const score = (s: Raw) => {
    const n = Number(s.number) || 0;
    const exact = typeof s.mutator === 'string' && s.mutator === `TFTSet${n}` ? 0.5 : 0;
    return n + exact;
  };
  return sets.reduce((best, s) => (score(s) > score(best) ? s : best));
}

const BAD_NAME = /dummy|target|debug|deprecated|tutorial|placeholder/i;

export function parseCDragon(raw: Raw, locale: string): GameData {
  const set = pickSet(raw);
  if (!set) throw new Error('Không tìm thấy dữ liệu set trong file Community Dragon');
  const setNumber = Number(set.number) || 0;

  const traits: Trait[] = (set.traits || [])
    .filter((t: Raw) => t && t.name)
    .map((t: Raw) => ({
      id: t.apiName,
      name: t.name,
      icon: assetUrl(t.icon),
      desc: cleanDesc(t.desc),
      breakpoints: Array.from(
        new Set<number>((t.effects || []).map((e: Raw) => Number(e.minUnits)).filter((n: number) => n > 0))
      ).sort((a, b) => a - b),
    }));
  const traitNames = new Set(traits.map((t) => t.name));

  const champions: Champion[] = (set.champions || [])
    .filter(
      (c: Raw) =>
        c && c.apiName && c.name && c.cost >= 1 && c.cost <= 10 &&
        Array.isArray(c.traits) && c.traits.length > 0 && !BAD_NAME.test(c.apiName)
    )
    .map((c: Raw) => ({
      id: c.apiName,
      name: c.name,
      cost: Number(c.cost),
      traits: (c.traits as string[]).filter((n) => traitNames.has(n) || traitNames.size === 0),
      icon: assetUrl(c.squareIcon || c.tileIcon || c.icon),
      abilityName: c.ability?.name || '',
      abilityDesc: cleanDesc(c.ability?.desc, varsToEffects(c.ability?.variables)),
    }))
    .sort((a: Champion, b: Champion) => a.cost - b.cost || a.name.localeCompare(b.name));

  // ---- Đồ ----
  const allItems: Raw[] = Array.isArray(raw.items) ? raw.items : [];
  const byId = new Map<string, Raw>();
  for (const it of allItems) if (it && it.apiName) byId.set(it.apiName, it);

  const setItemIds: Set<string> | null =
    Array.isArray(set.items) && set.items.length > 0 ? new Set(set.items as string[]) : null;
  const prefixOk = (id: string) => id.startsWith('TFT_Item_') || id.startsWith(`TFT${setNumber}_Item_`);

  const candidates = allItems.filter((it) => {
    if (!it || it.isAugment || !it.name) return false;
    if (!Array.isArray(it.composition) || it.composition.length !== 2) return false;
    if (BAD_NAME.test(it.apiName) || /radiant|corrupted|artifact|ornn|support/i.test(it.apiName)) return false;
    if (setItemIds && !setItemIds.has(it.apiName)) return false;
    if (!setItemIds && !prefixOk(it.apiName)) return false;
    return it.composition.every((cid: string) => byId.has(cid));
  });

  // Mỗi cặp mảnh chỉ giữ 1 món (bỏ bản trùng của các set cũ)
  const rank = (id: string) => (id.startsWith(`TFT${setNumber}_`) ? 0 : 1);
  const byRecipe = new Map<string, Raw>();
  for (const it of candidates) {
    const key = [...it.composition].sort().join('+');
    const prev = byRecipe.get(key);
    if (!prev || rank(it.apiName) < rank(prev.apiName)) byRecipe.set(key, it);
  }

  const toItem = (it: Raw): Item => ({
    id: it.apiName,
    name: it.name,
    icon: assetUrl(it.icon),
    desc: cleanDesc(it.desc, it.effects),
    recipe: Array.isArray(it.composition) && it.composition.length === 2 ? [it.composition[0], it.composition[1]] : undefined,
  });

  const items = [...byRecipe.values()].map(toItem).sort((a, b) => a.name.localeCompare(b.name));
  const componentIds = new Set<string>();
  for (const it of items) it.recipe?.forEach((id) => componentIds.add(id));
  const ORDER = [
    'TFT_Item_BFSword', 'TFT_Item_RecurveBow', 'TFT_Item_NeedlesslyLargeRod', 'TFT_Item_TearOfTheGoddess',
    'TFT_Item_ChainVest', 'TFT_Item_NegatronCloak', 'TFT_Item_GiantsBelt', 'TFT_Item_SparringGloves',
    'TFT_Item_Spatula', 'TFT_Item_FryingPan',
  ];
  const components = [...componentIds]
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((it) => ({ ...toItem(it), recipe: undefined }))
    .sort((a, b) => {
      const ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name);
    });

  const augments: Item[] = allItems
    .filter((it) => it && it.isAugment && it.name && (String(it.apiName).startsWith(`TFT${setNumber}_`) || String(it.apiName).startsWith('TFT_')))
    .map((it) => ({ id: it.apiName, name: it.name, icon: assetUrl(it.icon), desc: cleanDesc(it.desc, it.effects) }));

  const allItemsOut: Item[] = allItems
    .filter((it) => it && !it.isAugment && it.name && it.apiName && (String(it.apiName).startsWith('TFT_Item_') || String(it.apiName).startsWith(`TFT${setNumber}_`)))
    .map(toItem);

  return {
    setNumber,
    augments,
    allItems: allItemsOut,
    setName: set.name || `Set ${setNumber}`,
    locale,
    fetchedAt: Date.now(),
    champions,
    traits,
    components,
    items,
    source: 'cdragon',
  };
}

function varsToEffects(vars: Raw): Record<string, number> {
  const out: Record<string, number> = {};
  if (!Array.isArray(vars)) return out;
  for (const v of vars) {
    if (!v || !v.name || !Array.isArray(v.value)) continue;
    // value thường là mảng theo cấp sao [0, 1★, 2★, 3★, …]; lấy mốc 1★
    const val = v.value[1] ?? v.value[0];
    if (typeof val === 'number') out[v.name] = val;
  }
  return out;
}
