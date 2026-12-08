export interface Champion {
  id: string; // apiName, ví dụ TFT19_Ahri
  name: string;
  cost: number;
  traits: string[]; // tên tộc/hệ (theo ngôn ngữ đang chọn)
  icon: string;
  abilityName: string;
  abilityDesc: string;
}

export interface Trait {
  id: string;
  name: string;
  icon: string;
  desc: string;
  breakpoints: number[]; // số tướng để kích hoạt từng mốc, ví dụ [2, 4, 6]
}

export interface Item {
  id: string;
  name: string;
  icon: string;
  desc: string;
  recipe?: [string, string]; // 2 mảnh ghép (id), không có = mảnh thành phần
}

export interface GameData {
  setNumber: number;
  setName: string;
  locale: string;
  fetchedAt: number;
  champions: Champion[];
  traits: Trait[];
  components: Item[];
  items: Item[]; // đồ hoàn chỉnh
  augments?: Item[];
  allItems?: Item[]; // mọi đồ (cả Ấn, Ánh Sáng, Tạo Tác) để tra tên/ảnh
  source?: 'cdragon' | 'ddragon' | 'demo';
  partial?: boolean; // true = thiếu tộc/hệ của tướng (Data Dragon Set 19)
}

export interface CompUnit {
  id: string; // apiName tướng
  row: number; // 0 = hàng trên cùng (gần đối thủ) … 3 = hàng cuối
  col: number; // 0 … 6
  items?: string[]; // id đồ hoàn chỉnh, tối đa 3
  carry?: boolean;
}

export type Tier = 'S' | 'A' | 'B' | 'C';

export interface Comp {
  id: string;
  name: string;
  tier: Tier;
  difficulty: 'Dễ' | 'Trung bình' | 'Khó';
  style: string; // Lật nhanh, Roll lv7, Lên 8…
  units: CompUnit[];
  augments?: string[];
  plan?: { early?: string; mid?: string; late?: string };
  when?: string[];
  source?: 'file' | 'local' | 'auto' | 'stats';
  stats?: { games: number; avg: number; top4: number; win: number; pick: number; level?: number };
  augs?: CompAug[];
}

export interface CompsFile {
  patch: string;
  updated: string;
  comps: Comp[];
}

/* ---- Số liệu tổng hợp từ trận thật (public/stats/latest.json) ---- */
export interface Stat { id: string; games: number; avg: number; top4: number; win: number; pick: number }
export interface ChampStat extends Stat { stars: number[]; items: { id: string; games: number; avg: number; freq: number }[] }
export interface ItemStat extends Stat { delta: number; champs: { id: string; games: number; avg: number }[] }
export interface TraitStat extends Stat { levels: { tier: number; units: number | null; games: number; avg: number; freq: number }[] }
export interface AugStat extends Stat { stages: ({ games: number; avg: number } | null)[] }
export interface CompStat {
  id: string; mainTrait: string; carries: string[];
  games: number; avg: number; top4: number; win: number; pick: number; level: number;
  units: { id: string; freq: number; star: number; items: { id: string; freq: number }[] }[];
  traits: { id: string; freq: number }[];
  augments?: CompAug[];
}
export interface CompAug {
  id: string; games: number; avg: number; delta: number; freq: number;
  stages: ({ games: number; avg: number; delta: number } | null)[];
}
export interface Stats {
  v: number; set: number; updated: string; matches: number; boards: number; regions: string[]; version: string; collecting: boolean;
  champions: ChampStat[]; items: ItemStat[]; traits: TraitStat[]; augments: AugStat[]; comps: CompStat[];
  champTraits: Record<string, string[]>; breakpoints: Record<string, number[]>;
}
