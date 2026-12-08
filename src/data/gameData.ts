import { parseCDragon } from './parse';
import type { GameData } from './types';

export const DEMO = import.meta.env.VITE_DEMO === '1';
const SOURCE = (locale: string) =>
  DEMO ? './demo/cdragon.json' : `https://raw.communitydragon.org/latest/cdragon/tft/${locale}.json`;
const CACHE_KEY = (locale: string) => `bcm-data-v1-${DEMO ? 'demo-' : ''}${locale}`;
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

/** Tải dữ liệu mới. Tiếng Việt lỗi thì tự chuyển sang tiếng Anh. */
export async function fetchGameData(locale: string): Promise<GameData> {
  const tryOne = async (loc: string) => {
    const res = await fetch(SOURCE(loc), { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseCDragon(await res.json(), loc);
  };
  let data: GameData;
  try {
    data = await tryOne(locale);
  } catch (e) {
    if (locale === 'en_us') throw e;
    data = await tryOne('en_us');
  }
  try {
    localStorage.setItem(CACHE_KEY(locale), JSON.stringify(data));
  } catch {
    /* bộ nhớ đầy: vẫn dùng được trong phiên này */
  }
  return data;
}
