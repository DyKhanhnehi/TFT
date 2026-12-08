import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEMO, fetchGameData, isStale, readCachedData } from './data/gameData';
import { autoComps, decodeComp, fetchCompsFile } from './data/comps';
import { enrichData, fetchStats, statsComps } from './data/stats';
import { KEYS, load, save } from './data/storage';
import type { Comp, CompsFile, GameData, Stats } from './data/types';
import { Icon } from './components/ui';
import { MetaScreen } from './screens/Meta';
import { CompDetail } from './screens/CompDetail';
import { Planner } from './screens/Planner';
import { ItemsScreen } from './screens/Items';
import { Rankings } from './screens/Rankings';

export type Tab = 'meta' | 'ranks' | 'planner' | 'items';
interface Nav { tab: Tab; compId?: string | null }

export interface AppCtx {
  data: GameData;
  stats: Stats | null;
  statComps: Comp[];
  comps: Comp[]; // file + của tôi
  auto: Comp[];
  pinned: string[];
  togglePin: (id: string) => void;
  saveMyComp: (c: Comp) => void;
  deleteMyComp: (id: string) => void;
  myComps: Comp[];
  openComp: (id: string) => void;
  editInPlanner: (c: Comp) => void;
  toast: (msg: string) => void;
  patch: string;
  locale: string;
  setLocale: (l: string) => void;
  refresh: () => void;
  refreshing: boolean;
}

export default function App() {
  const [locale, setLocaleState] = useState<string>(() => load(KEYS.locale, 'vi_vn'));
  const [stats, setStats] = useState<Stats | null>(null);
  const [rawData, setData] = useState<GameData | null>(() => readCachedData(load(KEYS.locale, 'vi_vn')));
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [file, setFile] = useState<CompsFile | null>(null);
  const [myComps, setMyComps] = useState<Comp[]>(() => load(KEYS.myComps, []));
  const [pinned, setPinned] = useState<string[]>(() => load(KEYS.pinned, []));
  const [nav, setNav] = useState<Nav>(() => load(KEYS.nav, { tab: 'meta' } as Nav));
  const [plannerSeed, setPlannerSeed] = useState<{ comp: Comp; n: number } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const refresh = useCallback(
    (loc = locale) => {
      setRefreshing(true);
      fetchGameData(loc)
        .then((d) => { setData(d); setError(null); })
        .catch((e) => setError(String(e?.message || e)))
        .finally(() => setRefreshing(false));
    },
    [locale]
  );

  // Lần đầu: dùng bản đã lưu ngay, tải lại ngầm nếu cũ
  useEffect(() => {
    const cached = readCachedData(locale);
    if (!cached || isStale(cached)) refresh(locale);
    fetchCompsFile().then(setFile);
    fetchStats().then(setStats);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mở link chia sẻ #c=...
  useEffect(() => {
    const m = location.hash.match(/^#c=(.+)$/);
    if (!m) return;
    const comp = decodeComp(m[1]);
    history.replaceState(null, '', location.pathname + location.search);
    if (comp) {
      setPlannerSeed({ comp: { ...comp, id: `local-${Date.now()}`, source: 'local' }, n: Date.now() });
      setNav({ tab: 'planner' });
    }
  }, []);

  useEffect(() => { save(KEYS.nav, nav); }, [nav]);

  const setLocale = (l: string) => {
    setLocaleState(l);
    save(KEYS.locale, l);
    const cached = readCachedData(l);
    if (cached) setData(cached);
    if (!cached || isStale(cached)) refresh(l);
  };

  const comps = useMemo(() => {
    const fromFile = (file?.comps || []).map((c) => ({ ...c, source: 'file' as const }));
    return [...fromFile, ...myComps];
  }, [file, myComps]);
  const data = useMemo(() => (rawData ? enrichData(rawData, stats) : null), [rawData, stats]);
  const statComps = useMemo(() => (data ? statsComps(stats, data) : []), [data, stats]);
  const auto = useMemo(() => (data && statComps.length === 0 ? autoComps(data) : []), [data, statComps]);

  if (!data) {
    return (
      <div className="app">
        <div className="loading">
          {error ? (
            <>
              <p style={{ color: 'var(--text)', fontWeight: 700 }}>Chưa tải được dữ liệu</p>
              <p>Cần mạng ở lần mở đầu tiên để tải tướng, tộc/hệ và đồ. ({error})</p>
              <button className="btn primary" onClick={() => refresh()}>Thử lại</button>
            </>
          ) : (
            <>
              <span className="spin" />
              <p>Đang tải dữ liệu set mới nhất…</p>
            </>
          )}
        </div>
      </div>
    );
  }

  const ctx: AppCtx = {
    data,
    stats,
    statComps,
    comps,
    auto,
    pinned,
    myComps,
    togglePin: (id) => {
      const next = pinned.includes(id) ? pinned.filter((p) => p !== id) : [id, ...pinned].slice(0, 5);
      setPinned(next);
      save(KEYS.pinned, next);
    },
    saveMyComp: (c) => {
      const next = [c, ...myComps.filter((m) => m.id !== c.id)];
      setMyComps(next);
      save(KEYS.myComps, next);
    },
    deleteMyComp: (id) => {
      const next = myComps.filter((m) => m.id !== id);
      setMyComps(next);
      save(KEYS.myComps, next);
      setNav({ tab: 'meta' });
    },
    openComp: (id) => setNav({ tab: 'meta', compId: id }),
    editInPlanner: (c) => {
      const editable = c.source === 'local' ? c : { ...c, id: `local-${Date.now()}`, source: 'local' as const };
      setPlannerSeed({ comp: editable, n: Date.now() });
      setNav({ tab: 'planner' });
    },
    toast,
    patch: file?.patch || '',
    locale,
    setLocale,
    refresh: () => refresh(),
    refreshing,
  };

  const allComps = [...statComps, ...comps, ...auto];
  const openComp = nav.tab === 'meta' && nav.compId ? allComps.find((c) => c.id === nav.compId) : undefined;

  return (
    <div className="app">
      {DEMO && (
        <div style={{ background: '#2A2148', color: '#E6DBFF', fontSize: 12, fontWeight: 600, textAlign: 'center', padding: 'calc(env(safe-area-inset-top) + 6px) 12px 6px' }}>
          Bản test · tướng, tộc/hệ và đội hình là dữ liệu mẫu
        </div>
      )}
      {nav.tab === 'meta' && !openComp && <MetaScreen ctx={ctx} />}
      {openComp && <CompDetail ctx={ctx} comp={openComp} onBack={() => setNav({ tab: 'meta' })} />}
      {nav.tab === 'ranks' && <Rankings ctx={ctx} />}
      {nav.tab === 'planner' && <Planner ctx={ctx} seed={plannerSeed} />}
      {nav.tab === 'items' && <ItemsScreen ctx={ctx} />}

      <nav className="tabbar" aria-label="Điều hướng chính">
        <div className="tabbar-in">
          <button className={`tab${nav.tab === 'meta' ? ' on' : ''}`} onClick={() => setNav({ tab: 'meta' })}><Icon.meta />Đội hình</button>
          <button className={`tab${nav.tab === 'ranks' ? ' on' : ''}`} onClick={() => setNav({ tab: 'ranks' })}><Icon.chart />Xếp hạng</button>
          <button className={`tab${nav.tab === 'planner' ? ' on' : ''}`} onClick={() => setNav({ tab: 'planner' })}><Icon.board />Xếp đội</button>
          <button className={`tab${nav.tab === 'items' ? ' on' : ''}`} onClick={() => setNav({ tab: 'items' })}><Icon.sword />Ghép đồ</button>
        </div>
      </nav>
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
