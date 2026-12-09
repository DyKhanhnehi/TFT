// Đọc số liệu tổng hợp (public/stats/latest.json) và nối với dữ liệu tướng/đồ/tộc hệ của app.
import { DEMO } from './gameData';
import { placeUnits } from './comps';
import type { Champion, Comp, GameData, Item, Stats, Tier, Trait } from './types';

export async function fetchStats(): Promise<Stats | null> {
  try {
    const res = await fetch(DEMO ? './demo/stats.json' : `./stats/latest.json?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const s = (await res.json()) as Stats;
    return Array.isArray(s.champions) ? s : null;
  } catch {
    return null;
  }
}

/** Mã chuẩn hoá để khớp mã trong trận (TFT19_Ahri, TFT_Item_X) với mã Data Dragon (DA_19_Ahri, DA_X). */
export function canon(id: string): string {
  return String(id)
    .replace(/^(TFT\d*|DA)_/i, '')
    .replace(/^\d+_/, '')
    .replace(/(Item|Augment|Component|Trait)_/gi, '')
    .replace(/\d+/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** Tên dễ đọc khi không tìm thấy trong dữ liệu: TFT19_Augment_GoldenTicket → Golden Ticket */
export function prettify(id: string): string {
  const s = String(id).replace(/^(TFT\d*|DA)_/i, '').replace(/^\d+_/, '').replace(/(Item|Augment|Component|Trait)_/gi, '').replace(/_/g, ' ');
  return s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\d+$/, '').trim() || id;
}

export function resolver<T extends { id: string }>(list: T[]): (id: string) => T | undefined {
  const exact = new Map(list.map((x) => [x.id, x]));
  const loose = new Map<string, T>();
  for (const x of list) if (!loose.has(canon(x.id))) loose.set(canon(x.id), x);
  return (id) => exact.get(id) ?? loose.get(canon(id));
}

/** Bổ sung tộc/hệ của tướng và mốc kích hoạt (suy ra từ trận) khi nguồn dữ liệu còn thiếu. */
export function enrichData(data: GameData, stats: Stats | null): GameData {
  if (!stats || stats.set !== data.setNumber) return data;
  const needTraits = data.champions.every((c) => c.traits.length === 0);
  const needBp = data.traits.some((t) => t.breakpoints.length === 0);
  if (!needTraits && !needBp) return data;

  const findTrait = resolver(data.traits);
  const traits: Trait[] = data.traits.map((t) => ({ ...t }));
  const traitFor = (sid: string): Trait => {
    const found = findTrait(sid);
    if (found) return traits.find((t) => t.id === found.id)!;
    const t: Trait = { id: sid, name: prettify(sid), icon: '', desc: '', breakpoints: [] };
    traits.push(t);
    return t;
  };
  for (const [sid, bps] of Object.entries(stats.breakpoints)) {
    const t = traitFor(sid);
    if (t.breakpoints.length === 0) t.breakpoints = bps;
  }
  let champions: Champion[] = data.champions;
  if (needTraits) {
    const byCanon = new Map<string, string[]>();
    for (const [cid, tids] of Object.entries(stats.champTraits)) byCanon.set(canon(cid), tids.map((t) => traitFor(t).name));
    champions = data.champions.map((c) => ({ ...c, traits: stats.champTraits[c.id]?.map((t) => traitFor(t).name) ?? byCanon.get(canon(c.id)) ?? [] }));
  }
  const filled = champions.some((c) => c.traits.length > 0);
  return { ...data, champions, traits, partial: data.partial && !filled };
}

/** Xếp bậc theo thứ hạng trung bình: 12% đầu S, 23% A, 30% B, còn lại C. */
export function tierByRank(index: number, total: number): Tier {
  const q = total <= 1 ? 0 : index / (total - 1);
  return q <= 0.12 ? 'S' : q <= 0.35 ? 'A' : q <= 0.65 ? 'B' : 'C';
}

/** Đổi đội hình thống kê thành Comp để dùng chung màn Meta / Chi tiết / Xếp đội. */
export function statsComps(stats: Stats | null, data: GameData): Comp[] {
  if (!stats || stats.set !== data.setNumber) return [];
  const findChamp = resolver(data.champions);
  const findTrait = resolver(data.traits);
  const findItem = resolver<Item>([...data.items, ...data.components, ...(data.allItems || [])]);
  const list = stats.comps.filter((c) => c.units.length >= 4);
  const out = list.map((c, i) => {
    const units = c.units.map((u) => ({ u, champ: findChamp(u.id) })).filter((x): x is { u: typeof x.u; champ: Champion } => !!x.champ);
    const placed = placeUnits(units.map((x) => x.champ));
    const carryIds = new Set(c.carries.map((id) => findChamp(id)?.id).filter(Boolean) as string[]);
    const merged = placed.map((p) => {
      const src = units.find((x) => x.champ.id === p.id)!.u;
      const isCarry = carryIds.has(p.id);
      return {
        ...p,
        carry: isCarry,
        row: isCarry ? 3 : p.row,
        items: isCarry || src.items.some((it) => it.freq >= 0.4)
          ? src.items.map((it) => findItem(it.id)?.id || it.id).slice(0, 3)
          : undefined,
      };
    });
    // tránh 2 tướng trùng ô sau khi kéo chủ lực xuống hàng cuối
    const used = new Set<string>();
    for (const u of merged) {
      let col = u.col;
      while (used.has(`${u.row}-${col}`)) col = (col + 1) % 7;
      u.col = col;
      used.add(`${u.row}-${col}`);
    }
    const carryName = findChamp(c.carries[0])?.name || prettify(c.carries[0] || '');
    const traitName = c.mainTrait !== '-' ? findTrait(c.mainTrait)?.name || prettify(c.mainTrait) : '';
    const threeStar = c.units.some((u) => u.star >= 2.6);
    const style = threeStar ? 'Lật nhanh 3★' : c.level >= 8.6 ? 'Lên 9' : c.level >= 7.6 ? 'Lên 8' : 'Roll lv7';
    return {
      id: `stats-${c.id}`,
      name: [carryName, traitName].filter(Boolean).join(' '),
      tier: tierByRank(i, list.length),
      difficulty: 'Trung bình' as const,
      style,
      units: merged,
      source: 'stats' as const,
      stats: { games: c.games, avg: c.avg, top4: c.top4, win: c.win, pick: c.pick, level: c.level },
      augs: c.augments || [],
      second: c.carries[1] ? findChamp(c.carries[1])?.name || prettify(c.carries[1]) : '',
    };
  });
  // Tên trùng thì thêm chủ lực thứ 2 cho dễ phân biệt
  const count = new Map<string, number>();
  out.forEach((c) => count.set(c.name, (count.get(c.name) || 0) + 1));
  return out.map(({ second, ...c }) => (count.get(c.name)! > 1 && second ? { ...c, name: `${c.name} · ${second}` } : c));
}

export function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.round(ms / 60000);
  if (m < 60) return `${Math.max(1, m)} phút trước`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} giờ trước`;
  return `${Math.round(h / 24)} ngày trước`;
}

export const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
