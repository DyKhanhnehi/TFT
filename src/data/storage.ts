// Lưu nhẹ trên máy: đội hình tự tạo, ghim, màn đang xem.
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* bỏ qua */
  }
}

export const KEYS = {
  myComps: 'bcm-my-comps',
  pinned: 'bcm-pinned',
  nav: 'bcm-nav',
  locale: 'bcm-locale',
  planner: 'bcm-planner-draft',
};
