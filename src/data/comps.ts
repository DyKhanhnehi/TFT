import { DEMO } from './gameData';
import type { Champion, Comp, CompUnit, CompsFile, GameData, Trait } from './types';

export async function fetchCompsFile(): Promise<CompsFile | null> {
  try {
    const res = await fetch(DEMO ? './demo/comps.json' : './comps.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as CompsFile;
  } catch {
    return null;
  }
}

export interface ActiveTrait {
  trait: Trait;
  count: number;
  level: number; // 0 = chưa kích hoạt, 1 = mốc đầu…
  next?: number;
}

/** Đếm tộc/hệ của đội hình (mỗi tướng chỉ tính 1 lần). */
export function countTraits(unitIds: string[], data: GameData): ActiveTrait[] {
  const champs = new Map(data.champions.map((c) => [c.id, c]));
  const traitByName = new Map(data.traits.map((t) => [t.name, t]));
  const counts = new Map<string, number>();
  for (const id of new Set(unitIds)) {
    const c = champs.get(id);
    c?.traits.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
  }
  const out: ActiveTrait[] = [];
  for (const [name, count] of counts) {
    const trait = traitByName.get(name);
    if (!trait) continue;
    const bps = trait.breakpoints;
    const level = bps.filter((b) => count >= b).length;
    out.push({ trait, count, level, next: bps.find((b) => b > count) });
  }
  return out.sort((a, b) => b.level - a.level || b.count - a.count || a.trait.name.localeCompare(b.trait.name));
}

/** Màu theo mốc: đồng / bạc / vàng / cầu vồng. */
export function traitColor(t: ActiveTrait): { bg: string; fg: string } {
  if (t.level === 0) return { bg: '#171C2E', fg: '#8A93AD' };
  const n = t.trait.breakpoints.length;
  const fromTop = n - t.level; // 0 = mốc cao nhất
  if (n >= 4 && fromTop === 0) return { bg: '#3DD6C4', fg: '#0B1F1E' };
  if (fromTop === 0 && n >= 2) return { bg: '#E8B04B', fg: '#1A1406' };
  if (t.level >= 2) return { bg: '#C9CFDF', fg: '#0E1220' };
  return { bg: '#C08A5B', fg: '#1A1006' };
}

/**
 * Gợi ý đội hình tự động theo tộc/hệ (KHÔNG phải số liệu meta):
 * lấy 1 tộc/hệ lớn làm lõi rồi thêm tướng giúp kích hoạt thêm nhiều tộc/hệ nhất.
 */
export function autoComps(data: GameData, max = 8): Comp[] {
  const members = new Map<string, Champion[]>();
  for (const c of data.champions) c.traits.forEach((t) => members.set(t, [...(members.get(t) || []), c]));

  const cores = data.traits
    .filter((t) => t.breakpoints.length >= 2 && (members.get(t.name)?.length || 0) >= 4)
    .sort((a, b) => (members.get(b.name)!.length - members.get(a.name)!.length));

  const result: Comp[] = [];
  for (const core of cores) {
    if (result.length >= max) break;
    const target = core.breakpoints.find((b) => b >= 4) ?? core.breakpoints[core.breakpoints.length - 1];
    const pool = [...members.get(core.name)!].sort((a, b) => b.cost - a.cost);
    const picked: Champion[] = pool.slice(0, Math.min(target, 6));
    while (picked.length < 8) {
      let best: Champion | null = null;
      let bestScore = -1;
      for (const c of data.champions) {
        if (picked.includes(c) || c.cost > 5) continue;
        const ids = [...picked, c].map((p) => p.id);
        const score =
          countTraits(ids, data).reduce((s, t) => s + t.level * 3 + (t.level === 0 ? t.count * 0.5 : 0), 0) + c.cost * 0.4;
        if (score > bestScore) { bestScore = score; best = c; }
      }
      if (!best) break;
      picked.push(best);
    }
    result.push({
      id: `auto-${core.id}`,
      name: `${core.name} (${target})`,
      tier: 'C',
      difficulty: 'Trung bình',
      style: 'Lên 8',
      units: placeUnits(picked),
      source: 'auto',
    });
  }
  return result;
}

/** Xếp vị trí đơn giản: tướng đắt (chủ lực) hàng cuối, còn lại hàng đầu. */
export function placeUnits(champs: Champion[]): CompUnit[] {
  const sorted = [...champs].sort((a, b) => b.cost - a.cost);
  const carries = sorted.slice(0, 2).map((c) => c.id);
  const backCols = [0, 6, 1, 5, 2, 4, 3];
  const frontCols = [3, 2, 4, 1, 5, 0, 6];
  let b = 0, f = 0;
  return sorted.map((c) => {
    const isBack = carries.includes(c.id) || (c.cost >= 4 && b < 3);
    if (isBack) return { id: c.id, row: 3, col: backCols[b++ % 7], carry: carries.includes(c.id) };
    return { id: c.id, row: 0, col: frontCols[f++ % 7] };
  });
}

/** Chia sẻ link: dùng bảng chia sẻ của iPhone, không được thì chép link. */
export async function shareOrCopy(url: string, title: string, toast: (m: string) => void) {
  if (navigator.share) {
    try { await navigator.share({ title, url }); return; } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
    }
  }
  try { await navigator.clipboard.writeText(url); toast('Đã chép link'); }
  catch { toast('Không chia sẻ được ở đây'); }
}

/* ---- Mã chia sẻ (đưa vào link #c=...) ---- */
export function encodeComp(comp: Comp): string {
  const json = JSON.stringify(comp);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeComp(code: string): Comp | null {
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const comp = JSON.parse(new TextDecoder().decode(bytes)) as Comp;
    return Array.isArray(comp.units) ? comp : null;
  } catch {
    return null;
  }
}
