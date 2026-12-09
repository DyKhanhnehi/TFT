import { useMemo, useState, type ReactNode } from 'react';
import type { AppCtx } from '../App';
import type { Stat, Tier } from '../data/types';
import { pct, prettify, resolver, tierByRank, timeAgo } from '../data/stats';
import { COST_COLOR, Hex, ItemIcon, Sheet } from '../components/ui';

type Seg = 'champs' | 'items' | 'traits' | 'augs';
type Sort = 'avg' | 'top4' | 'pick' | 'delta';
const SEGS: { key: Seg; label: string }[] = [
  { key: 'champs', label: 'Tướng' },
  { key: 'items', label: 'Trang bị' },
  { key: 'traits', label: 'Tộc/Hệ' },
  { key: 'augs', label: 'Nâng cấp' },
];

const ITEM_KINDS = [
  { key: 'normal', label: 'Thường' },
  { key: 'radiant', label: 'Ánh Sáng' },
  { key: 'artifact', label: 'Tạo Tác' },
  { key: 'emblem', label: 'Ấn' },
  { key: 'other', label: 'Khác' },
];
function itemKind(id: string): string {
  if (/radiant/i.test(id)) return 'radiant';
  if (/artifact|ornn/i.test(id)) return 'artifact';
  if (/emblem/i.test(id)) return 'emblem';
  if (/component|shield|support|consumable|tactician|crown|spatula|fryingpan/i.test(id)) return 'other';
  if (/[a-z]\d{2}(_|$)/i.test(id)) return 'other'; // đồ riêng của tộc/hệ trong set (vd. Heavenscale19_…)
  return 'normal';
}

interface Row { id: string; name: string; icon: ReactNode; s: Stat & { delta?: number }; extra?: ReactNode; cost?: number }

export function Rankings({ ctx }: { ctx: AppCtx }) {
  const { data, stats } = ctx;
  const [seg, setSeg] = useState<Seg>('champs');
  const [sort, setSort] = useState<Sort>('avg');
  const [cost, setCost] = useState(0);
  const [stage, setStage] = useState(-1);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Row | null>(null);

  const findChamp = useMemo(() => resolver(data.champions), [data]);
  const findItem = useMemo(() => resolver([...data.items, ...data.components, ...(data.allItems || [])]), [data]);
  const [kind, setKind] = useState('normal');
  const findTrait = useMemo(() => resolver(data.traits), [data]);
  const findAug = useMemo(() => resolver(data.augments || []), [data]);

  if (!stats || stats.set !== data.setNumber) {
    return (
      <main className="screen">
        <h1 className="title">Xếp hạng</h1>
        <div className="card empty">
          Chưa có số liệu thống kê cho Set {data.setNumber}.<br />
          Số liệu sẽ tự xuất hiện khi Riot duyệt API key và script thu thập chạy lần đầu (mỗi 6 giờ).
        </div>
      </main>
    );
  }

  const champName = (id: string) => findChamp(id)?.name || prettify(id);
  const itemName = (id: string) => findItem(id)?.name || prettify(id);

  let rows: Row[] = [];
  if (seg === 'champs') {
    rows = stats.champions.map((s) => {
      const c = findChamp(s.id);
      return { id: s.id, name: c?.name || prettify(s.id), cost: c?.cost, icon: <Hex champ={c} size={30} label={prettify(s.id).slice(0, 2)} />, s: s };
    });
    if (cost) rows = rows.filter((r) => r.cost === cost);
  } else if (seg === 'items') {
    rows = stats.items.map((s) => {
      const it = findItem(s.id);
      return {
        id: s.id, name: it?.name || prettify(s.id), icon: <ItemIcon item={it || { id: s.id, name: prettify(s.id), icon: '', desc: '' }} size={30} />, s: s,
        extra: <span style={{ color: s.delta <= 0 ? '#5AD19A' : '#F28B82', fontWeight: 700 }}>{s.delta > 0 ? '+' : ''}{s.delta.toFixed(2)}</span>,
      };
    });
    rows = rows.filter((r) => itemKind(r.id) === kind);
  } else if (seg === 'traits') {
    rows = stats.traits.map((s) => {
      const t = findTrait(s.id);
      return {
        id: s.id, name: t?.name || prettify(s.id), s: s,
        icon: <span className="item-ico" style={{ width: 30, height: 30, background: '#232A40' }}>{t?.icon ? <img src={t.icon} alt="" /> : (t?.name || prettify(s.id)).slice(0, 2)}</span>,
      };
    });
  } else {
    rows = stats.augments.map((s) => {
      const a = findAug(s.id);
      const st = stage >= 0 ? s.stages[stage] : null;
      const view = stage >= 0 && st ? { ...s, avg: st.avg, games: st.games, pick: st.games / stats.boards } : s;
      return { id: s.id, name: a?.name || prettify(s.id), icon: <ItemIcon item={a || { id: s.id, name: prettify(s.id), icon: '', desc: '' }} size={30} />, s: view };
    });
    if (stage >= 0) rows = rows.filter((r) => r.s.games > 0);
  }
  if (q.trim()) rows = rows.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()));

  // Bậc S/A/B/C luôn tính theo hạng TB; sắp xếp hiển thị theo lựa chọn
  const byAvg = [...rows].sort((a, b) => a.s.avg - b.s.avg);
  const tierOf = new Map<string, Tier>(byAvg.map((r, i) => [r.id, tierByRank(i, byAvg.length)]));
  rows = sort === 'avg' ? byAvg
    : sort === 'delta' ? [...rows].sort((a, b) => (a.s.delta ?? 0) - (b.s.delta ?? 0))
    : [...rows].sort((a, b) => b.s[sort] - a.s[sort]);

  const head = (label: string, key: Sort) => (
    <button onClick={() => setSort(key)} aria-pressed={sort === key}
      style={{ background: 'none', border: 'none', padding: 0, fontSize: 11, fontWeight: 700, color: sort === key ? 'var(--gold)' : 'var(--muted)', textAlign: 'right' }}>
      {label}{sort === key ? ' ▾' : ''}
    </button>
  );

  return (
    <main className="screen">
      <div>
        <h1 className="title">Xếp hạng</h1>
        <p className="sub">
          Set {stats.set} · {stats.matches.toLocaleString('vi-VN')} trận Cao Thủ+ · cập nhật {timeAgo(stats.updated)}
          {stats.collecting ? ' · đang thu thập thêm' : ''}
        </p>
      </div>

      <div className="seg" role="tablist">
        {SEGS.map((s) => (
          <button key={s.key} role="tab" aria-selected={seg === s.key} className={seg === s.key ? 'on' : ''} onClick={() => { setSeg(s.key); setQ(''); if (sort === 'delta') setSort('avg'); }}>{s.label}</button>
        ))}
      </div>

      <input className="search" type="search" placeholder="Tìm…" aria-label="Tìm" value={q} onChange={(e) => setQ(e.target.value)} />

      {seg === 'champs' && (
        <div className="row" role="group" aria-label="Lọc theo giá">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} aria-pressed={cost === n} onClick={() => setCost(cost === n ? 0 : n)}
              style={{ width: 40, height: 36, borderRadius: 8, border: `2px solid ${COST_COLOR[n]}`, background: cost === n ? COST_COLOR[n] : 'var(--surface)', color: cost === n ? '#0E1220' : 'var(--text)', fontWeight: 700 }}>
              {n}
            </button>
          ))}
        </div>
      )}
      {seg === 'items' && (
        <div className="pills" role="group" aria-label="Loại đồ">
          {ITEM_KINDS.map((k) => (
            <button key={k.key} className={`pill${kind === k.key ? ' on' : ''}`} aria-pressed={kind === k.key} onClick={() => setKind(k.key)}>{k.label}</button>
          ))}
        </div>
      )}
      {seg === 'augs' && stats.augments.length === 0 && (
        <div className="card empty">
          Từ Set 19, dữ liệu trận Riot cung cấp không còn ghi nâng cấp người chơi đã chọn, nên chưa thống kê được phần này.
          Script vẫn tự dò mỗi lần chạy: khi Riot thêm lại, bảng này và phần nâng cấp theo đội hình sẽ tự hiện.
        </div>
      )}
      {seg === 'augs' && (
        <div className="pills" role="group" aria-label="Vòng chọn">
          {['Tất cả', '2-1', '3-2', '4-2'].map((l, i) => (
            <button key={l} className={`pill${stage === i - 1 ? ' on' : ''}`} aria-pressed={stage === i - 1} onClick={() => setStage(i - 1)}>{l}</button>
          ))}
        </div>
      )}

      <div className="card" style={{ overflow: 'hidden' }}>
        <div className="rank-row rank-head">
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>{SEGS.find((s) => s.key === seg)!.label}</span>
          <span />
          {head('Hạng TB', 'avg')}
          {head('Top 4', 'top4')}
          {seg === 'items' ? head('Biến động', 'delta') : head('Tần suất', 'pick')}
        </div>
        {rows.map((r) => (
          <button key={r.id} className="rank-row" onClick={() => setOpen(r)}>
            <span className="rank-name">{r.icon}<span>{r.name}</span></span>
            <span className={`tier tier-${tierOf.get(r.id)}`} style={{ width: 24, height: 24, fontSize: 12 }}>{tierOf.get(r.id)}</span>
            <span className="num" style={{ color: r.s.avg <= 4 ? '#5AD19A' : 'var(--text)', fontWeight: 700 }}>{r.s.avg.toFixed(2)}</span>
            <span className="num">{pct(r.s.top4)}</span>
            <span className="num">{r.extra ?? pct(r.s.pick)}</span>
          </button>
        ))}
        {rows.length === 0 && <div className="empty">Không có kết quả.</div>}
      </div>
      <p className="sub" style={{ fontSize: 11 }}>
        Hạng TB càng thấp càng tốt. {seg === 'items' ? 'Biến động: hạng TB của tướng khi cầm đồ này so với khi không cầm (âm là tốt).' : 'Tần suất: tỉ lệ bàn cờ có dùng.'}
      </p>

      {open && (
        <Sheet label={open.name} onClose={() => setOpen(null)}>
          <div className="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
            {open.icon}
            <span className="h2" style={{ flex: 1 }}>{open.name}</span>
            <button className="btn" onClick={() => setOpen(null)}>Đóng</button>
          </div>
          <div className="grid-4" style={{ gap: 6 }}>
            {[['Hạng TB', open.s.avg.toFixed(2)], ['Top 4', pct(open.s.top4)], ['Thắng', pct(open.s.win)], ['Số lần', open.s.games.toLocaleString('vi-VN')]].map(([l, v]) => (
              <div key={l} className="card" style={{ padding: '8px 10px' }}>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>{l}</div>
                <div style={{ fontSize: 16, fontWeight: 800 }}>{v}</div>
              </div>
            ))}
          </div>
          {seg === 'champs' && (() => {
            const s = stats.champions.find((x) => x.id === open.id)!;
            return (
              <>
                <span className="h2" style={{ fontSize: 14 }}>Trang bị hay dùng</span>
                {s.items.map((it) => (
                  <div key={it.id} className="detail-row">
                    <ItemIcon item={findItem(it.id)} size={28} /><span style={{ flex: 1 }}>{itemName(it.id)}</span>
                    <span className="num">{it.avg.toFixed(2)}</span><span className="num">{pct(it.freq)}</span>
                  </div>
                ))}
                <p className="sub" style={{ margin: 0 }}>Tỉ lệ 1★ / 2★ / 3★: {s.stars.map((x) => pct(x)).join(' / ')}</p>
              </>
            );
          })()}
          {seg === 'items' && (() => {
            const s = stats.items.find((x) => x.id === open.id)!;
            return (
              <>
                <span className="h2" style={{ fontSize: 14 }}>Tướng hay cầm</span>
                {s.champs.map((c) => (
                  <div key={c.id} className="detail-row">
                    <Hex champ={findChamp(c.id)} size={28} /><span style={{ flex: 1 }}>{champName(c.id)}</span>
                    <span className="num">{c.avg.toFixed(2)}</span><span className="num">{c.games.toLocaleString('vi-VN')}</span>
                  </div>
                ))}
              </>
            );
          })()}
          {seg === 'traits' && (() => {
            const s = stats.traits.find((x) => x.id === open.id)!;
            return (
              <>
                <span className="h2" style={{ fontSize: 14 }}>Theo mốc</span>
                {s.levels.map((l) => (
                  <div key={l.tier} className="detail-row">
                    <span style={{ flex: 1 }}>Mốc {l.units ?? l.tier}</span>
                    <span className="num">{l.avg.toFixed(2)}</span><span className="num">{pct(l.freq)}</span>
                  </div>
                ))}
                <p className="sub" style={{ margin: 0 }}>Cột giữa: hạng TB · cột phải: tỉ lệ dùng mốc đó</p>
              </>
            );
          })()}
          {seg === 'augs' && (() => {
            const s = stats.augments.find((x) => x.id === open.id)!;
            return (
              <>
                <span className="h2" style={{ fontSize: 14 }}>Theo vòng chọn</span>
                {['2-1', '3-2', '4-2'].map((l, i) => (
                  <div key={l} className="detail-row">
                    <span style={{ flex: 1 }}>{l}</span>
                    <span className="num">{s.stages[i] ? s.stages[i]!.avg.toFixed(2) : '—'}</span>
                    <span className="num">{s.stages[i] ? s.stages[i]!.games.toLocaleString('vi-VN') : '—'}</span>
                  </div>
                ))}
                {(() => {
                  const fits = ctx.statComps
                    .map((c) => ({ c, a: c.augs?.find((x) => x.id === open.id) }))
                    .filter((x) => x.a && x.a.games >= 5)
                    .sort((x, y) => x.a!.delta - y.a!.delta)
                    .slice(0, 6);
                  if (!fits.length) return null;
                  return (
                    <>
                      <span className="h2" style={{ fontSize: 14 }}>Đội hình hợp nhất</span>
                      {fits.map(({ c, a }) => (
                        <button key={c.id} className="detail-row" style={{ background: 'none', border: 'none', borderTop: '1px solid var(--line)', width: '100%', textAlign: 'left', color: 'inherit' }}
                          onClick={() => { setOpen(null); ctx.openComp(c.id); }}>
                          <span style={{ flex: 1, fontWeight: 600 }}>{c.name}</span>
                          <span className="num">{a!.avg.toFixed(2)}</span>
                          <span className="num" style={{ color: a!.delta <= 0 ? '#5AD19A' : '#F28B82', fontWeight: 700 }}>{a!.delta > 0 ? '+' : ''}{a!.delta.toFixed(2)}</span>
                        </button>
                      ))}
                    </>
                  );
                })()}
              </>
            );
          })()}
        </Sheet>
      )}
    </main>
  );
}
