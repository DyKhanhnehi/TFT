import { parseCDragon } from './parse';
import { fetchDDragon } from './ddragon';
import type { GameData } from './types';

export const DEMO = import.meta.env.VITE_DEMO === '1';
const SOURCE = (locale: string) =>
  DEMO ? './demo/cdragon.json' : `https://raw.communitydragon.org/latest/cdragon/tft/${locale}.json`;
const CACHE_KEY = (locale: string) => `bcm-data-v2-${DEMO ? 'demo-' : ''}${locale}`;
const MAX_AGE = 6 * 60 * 60 * 1000; // 6 giờ thì tải lại ngầm

export function readCachedData(locale: string): GameData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY(locale));
    return raw ? (JSON.parse(raw) as GameData) : null;
  } catch {
    return null;
  }
}

export function isStale(d: GameData): boolean {
  return Date.now() - d.fetchedAt > MAX_AGE;
}

const CD_CHECK = 'bcm-cdragon-check';

async function fetchCDragon(locale: string): Promise<GameData> {
  const tryOne = async (loc: string) => {
    const res = await fetch(SOURCE(loc), { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseCDragon(await res.json(), loc);
  };
  try {
    return await tryOne(locale);
  } catch (e) {
    if (locale === 'en_us') throw e;
    return tryOne('en_us');
  }
}

/**
 * Tải dữ liệu mới, tự chọn nguồn có set mới hơn:
 * - Data Dragon (Riot): luôn đúng set đang chạy nhưng thiếu tộc/hệ của tướng.
 * - Community Dragon: đầy đủ nhưng có thể chậm vài ngày/tuần sau khi ra set mới.
 */
export async function fetchGameData(locale: string): Promise<GameData> {
  let data: GameData;
  if (DEMO) {
    data = await fetchCDragon(locale);
  } else {
    const dd = await fetchDDragon(locale).catch(() => null);
    // Nếu vừa kiểm tra (trong 24 giờ) mà Community Dragon vẫn cũ hơn thì khỏi tải lại file 20+ MB
    let check: { set: number; at: number } | null = null;
    try { check = JSON.parse(localStorage.getItem(CD_CHECK) || 'null'); } catch { /* bỏ qua */ }
    const skipCd = !!(dd && check && check.set < dd.setNumber && Date.now() - check.at < 24 * 3600 * 1000);
    const cd = skipCd ? null : await fetchCDragon(locale).catch(() => null);
    if (cd) {
      try { localStorage.setItem(CD_CHECK, JSON.stringify({ set: cd.setNumber, at: Date.now() })); } catch { /* bỏ qua */ }
    }
    if (cd && (!dd || cd.setNumber >= dd.setNumber)) data = cd;
    else if (dd) data = dd;
    else throw new Error('Không tải được dữ liệu từ Data Dragon và Community Dragon');
  }
  try {
    localStorage.setItem(CACHE_KEY(locale), JSON.stringify(data));
  } catch {
    /* bộ nhớ đầy: vẫn dùng được trong phiên này */
  }
  return data;
}
