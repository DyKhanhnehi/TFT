import { useEffect, useMemo, useState } from 'react';
import type { AppCtx } from '../App';
import type { Comp, CompUnit, Tier } from '../data/types';
import { countTraits, encodeComp, shareOrCopy } from '../data/comps';
import { KEYS, load, save } from '../data/storage';
import { Board } from '../components/Board';
import { Hex, Icon, ItemIcon, Sheet, TraitChip, boardCellSize, COST_COLOR } from '../components/ui';

const MAX_UNITS = 10;
type Meta = Omit<Comp, 'units'>;

const blankMeta = (): Meta => ({
  id: `local-${Date.now()}`,
  name: '',
  tier: 'A',
  difficulty: 'Trung bình',
  style: 'Lên 8',
  plan: {},
  when: [],
  augments: [],
  source: 'local',
});

interface Draft { units: CompUnit[]; meta: Meta }

export function Planner({ ctx, seed }: { ctx: AppCtx; seed: { comp: Comp; n: number } | null }) {
  const { data } = ctx;
  const [draft, setDraft] = useState<Draft>(() => load(KEYS.planner, { units: [], meta: blankMeta() }));
  const [sel, setSel] = useState<{ row: number; col: number } | null>(null);
  const [cost, setCost] = useState(0);
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState<'items' | 'save' | null>(null);
  const [itemQ, setItemQ] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!seed) return;
    const { units, ...meta } = seed.comp;
    setDraft({ units: units.map((u) => ({ ...u })), meta: { ...blankMeta(), ...meta } });
    setSel(null);
  }, [seed?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { save(KEYS.planner, draft); }, [draft]);

  const champs = useMemo(() => new Map(data.champions.map((c) => [c.id, c])), [data]);
  const itemMap = useMemo(() => new Map(data.items.map((i) => [i.id, i])), [data]);
  const { units, meta } = draft;
  const setUnits = (fn: (u: CompUnit[]) => CompUnit[]) => setDraft((d) => ({ ...d, units: fn(d.units) }));
  const setMeta = (patch: Partial<Meta>) => setDraft((d) => ({ ...d, meta: { ...d.meta, ...patch } }));

  const traits = countTraits(units.map((u) => u.id), data);
  const gold = units.reduce((s, u) => s + (champs.get(u.id)?.cost || 0), 0);
  const at = (r: number, c: number) => units.find((u) => u.row === r && u.col === c);
  const selUnit = sel ? at(sel.row, sel.col) : undefined;
  const selChamp = selUnit ? champs.get(selUnit.id) : undefined;

  const firstFree = (cost: number) => {
    const rows = cost >= 4 ? [3, 2, 1, 0] : [0, 1, 2, 3];
    const cols = [3, 2, 4, 1, 5, 0, 6];
    for (const r of rows) for (const c of cols) if (!at(r, c)) return { row: r, col: c };
    return null;
  };

  const addChamp = (id: string) => {
    if (units.length >= MAX_UNITS) return ctx.toast(`Tối đa ${MAX_UNITS} tướng`);
    const ch = champs.get(id);
    if (!ch) return;
    const spot = sel && !at(sel.row, sel.col) ? sel : firstFree(ch.cost);
    if (!spot) return;
    setUnits((u) => [...u, { id, row: spot.row, col: spot.col }]);
    setSel(null);
  };

  const onCell = (row: number, col: number) => {
    const target = at(row, col);
    if (sel && (sel.row !== row || sel.col !== col)) {
      const moving = at(sel.row, sel.col);
      if (moving) {
        setUnits((list) => list.map((u) => {
          if (u === moving) return { ...u, row, col };
          if (u === target) return { ...u, row: sel.row, col: sel.col };
          return u;
        }));
        setSel(null);
        return;
      }
    }
    if (sel && sel.row === row && sel.col === col) return setSel(null);
    setSel({ row, col });
  };

  const updateSel = (fn: (u: CompUnit) => CompUnit | null) => {
    if (!selUnit) return;
    setUnits((list) => list.flatMap((u) => {
      if (u !== selUnit) return [u];
      const next = fn(u);
      return next ? [next] : [];
    }));
  };

  const pool = data.champions.filter((c) => {
    if (cost && c.cost !== cost) return false;
    if (!q.trim()) return true;
    const s = q.trim().toLowerCase();
    return c.name.toLowerCase().includes(s) || c.traits.some((t) => t.toLowerCase().includes(s));
  });
  const onBoard = new Set(units.map((u) => u.id));

  const shareLink = async () => {
    if (!units.length) return ctx.toast('Bàn cờ đang trống');
    const comp: Comp = { ...meta, name: meta.name || 'Đội hình của tôi', units, source: undefined };
    const url = `${location.origin}${location.pathname}#c=${encodeComp(comp)}`;
    await shareOrCopy(url, comp.name, ctx.toast);
  };

  const doSave = () => {
    if (!units.length) return ctx.toast('Bàn cờ đang trống');
    if (!meta.name.trim()) return ctx.toast('Đặt tên cho đội hình');
    const when = (meta.when || []).map((w) => w.trim()).filter(Boolean);
    ctx.saveMyComp({ ...meta, name: meta.name.trim(), when, units, source: 'local' });
    setSheet(null);
    ctx.toast('Đã lưu vào Meta › Của tôi');
  };

  const items = data.items.filter((i) => !itemQ.trim() || i.name.toLowerCase().includes(itemQ.trim().toLowerCase()));
  const size = boardCellSize();

  return (
    <main className="screen">
      <div className="topbar">
        <h1 className="title">Xếp đội</h1>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <button className="icon-btn" aria-label="Chia sẻ link" onClick={shareLink}><Icon.share /></button>
          <button className="btn primary" onClick={() => setSheet('save')}>Lưu</button>
        </div>
      </div>

      <div className="row">
        <span className="chip">{units.length}/{MAX_UNITS} tướng</span>
        <span className="chip gold">Tổng {gold} vàng</span>
        {meta.name && <span className="chip teal">{meta.name}</span>}
        {units.length > 0 && (
          <button className="chip" style={{ border: 'none', marginLeft: 'auto', minHeight: 30 }}
            onClick={() => {
              if (!confirmClear) { setConfirmClear(true); window.setTimeout(() => setConfirmClear(false), 2500); return; }
              setDraft({ units: [], meta: blankMeta() }); setSel(null); setConfirmClear(false);
            }}>
            {confirmClear ? 'Chạm lần nữa' : 'Làm mới'}
          </button>
        )}
      </div>

      <Board data={data} units={units} size={size} selected={sel} onCell={onCell}
        hint={sel ? (selUnit ? 'Chạm ô khác để chuyển / đổi chỗ' : 'Chọn tướng bên dưới để đặt vào ô này') : 'Chạm tướng bên dưới để thêm · chạm tướng trên bàn để chỉnh'} />

      {selUnit && selChamp && (
        <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
            <Hex champ={selChamp} size={40} carry={selUnit.carry} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>{selChamp.name} <span style={{ color: COST_COLOR[selChamp.cost], fontSize: 12 }}>● {selChamp.cost} vàng</span></div>
              <div className="sub" style={{ margin: 0 }}>{selChamp.traits.join(' · ')}</div>
            </div>
          </div>
          <div className="row">
            {(selUnit.items || []).map((id, i) => <ItemIcon key={i} item={itemMap.get(id)} size={30} />)}
          </div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button className={`btn${selUnit.carry ? ' primary' : ''}`} style={{ flex: 1 }} aria-pressed={!!selUnit.carry}
              onClick={() => updateSel((u) => ({ ...u, carry: !u.carry }))}>Chủ lực</button>
            <button className="btn" style={{ flex: 1 }} onClick={() => setSheet('items')}>Đồ {(selUnit.items || []).length}/3</button>
            <button className="btn danger" aria-label="Gỡ khỏi bàn" onClick={() => { updateSel(() => null); setSel(null); }}><Icon.trash /></button>
          </div>
          {selChamp.abilityName && (
            <p className="desc"><b style={{ color: 'var(--text)' }}>{selChamp.abilityName}:</b> {selChamp.abilityDesc}</p>
          )}
        </div>
      )}

      {data.partial && units.length > 0 && (
        <p className="sub" style={{ margin: 0 }}>Set {data.setNumber}: chưa có dữ liệu tộc/hệ của tướng, phần đếm tộc/hệ sẽ hiện khi dữ liệu đầy đủ.</p>
      )}

      {traits.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="h2" style={{ fontSize: 13 }}>Tộc / hệ</span>
          <div className="row">{traits.map((t) => <TraitChip key={t.trait.id} t={t} />)}</div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <span className="h2" style={{ fontSize: 13 }}>Chọn tướng</span>
          <div className="row" role="group" aria-label="Lọc theo giá" style={{ flexWrap: 'nowrap', gap: 4 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} aria-label={`Giá ${n} vàng`} aria-pressed={cost === n} onClick={() => setCost(cost === n ? 0 : n)}
                style={{ width: 36, height: 36, borderRadius: 8, border: `2px solid ${COST_COLOR[n]}`, background: cost === n ? COST_COLOR[n] : 'var(--surface)', color: cost === n ? '#0E1220' : 'var(--text)', fontWeight: 700 }}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <input className="search" type="search" placeholder="Tìm tướng hoặc tộc/hệ…" aria-label="Tìm tướng" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid-5">
          {pool.map((c) => (
            <button key={c.id} className={`pick${onBoard.has(c.id) ? ' dim' : ''}`} onClick={() => addChamp(c.id)} aria-label={`Thêm ${c.name}`}>
              <Hex champ={c} size={46} />
              <span className="nm">{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      {sheet === 'items' && selUnit && (
        <Sheet label="Chọn đồ" onClose={() => setSheet(null)}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="h2">Đồ cho {selChamp?.name}</span>
            <button className="btn" onClick={() => setSheet(null)}>Xong</button>
          </div>
          <div className="row">
            {(selUnit.items || []).length === 0 && <span className="sub" style={{ margin: 0 }}>Chạm đồ bên dưới để thêm (tối đa 3)</span>}
            {(selUnit.items || []).map((id, i) => (
              <button key={i} className="chip" style={{ border: 'none', paddingLeft: 3, minHeight: 32 }}
                onClick={() => updateSel((u) => ({ ...u, items: (u.items || []).filter((_, j) => j !== i) }))}>
                <ItemIcon item={itemMap.get(id)} size={22} /> {itemMap.get(id)?.name} ✕
              </button>
            ))}
          </div>
          <input className="search" type="search" placeholder="Tìm đồ…" aria-label="Tìm đồ" value={itemQ} onChange={(e) => setItemQ(e.target.value)} />
          <div className="grid-5">
            {items.map((it) => (
              <button key={it.id} className="pick" aria-label={it.name}
                onClick={() => updateSel((u) => ((u.items || []).length >= 3 ? u : { ...u, items: [...(u.items || []), it.id] }))}>
                <ItemIcon item={it} size={42} />
                <span className="nm">{it.name}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'save' && (
        <Sheet label="Lưu đội hình" onClose={() => setSheet(null)}>
          <span className="h2">Lưu đội hình</span>
          <label className="field">Tên đội hình
            <input value={meta.name} placeholder="Ví dụ: Pháp Sư lên 8" onChange={(e) => setMeta({ name: e.target.value })} />
          </label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <label className="field" style={{ flex: 1 }}>Hạng
              <select value={meta.tier} onChange={(e) => setMeta({ tier: e.target.value as Tier })}>
                {['S', 'A', 'B', 'C'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="field" style={{ flex: 1 }}>Độ khó
              <select value={meta.difficulty} onChange={(e) => setMeta({ difficulty: e.target.value as Comp['difficulty'] })}>
                {['Dễ', 'Trung bình', 'Khó'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="field" style={{ flex: 1.2 }}>Lối chơi
              <select value={meta.style} onChange={(e) => setMeta({ style: e.target.value })}>
                {['Lật nhanh 1★→3★', 'Roll lv6', 'Roll lv7', 'Lên 8', 'Lên 9'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
          </div>
          <label className="field">Đầu game
            <textarea value={meta.plan?.early || ''} onChange={(e) => setMeta({ plan: { ...meta.plan, early: e.target.value } })} />
          </label>
          <label className="field">Giữa game
            <textarea value={meta.plan?.mid || ''} onChange={(e) => setMeta({ plan: { ...meta.plan, mid: e.target.value } })} />
          </label>
          <label className="field">Cuối game
            <textarea value={meta.plan?.late || ''} onChange={(e) => setMeta({ plan: { ...meta.plan, late: e.target.value } })} />
          </label>
          <label className="field">Lõi nên chọn (cách nhau bằng dấu phẩy)
            <input value={(meta.augments || []).join(', ')}
              onChange={(e) => setMeta({ augments: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
          </label>
          <label className="field">Khi nào nên chơi (mỗi dòng 1 ý)
            <textarea value={(meta.when || []).join('\n')} onChange={(e) => setMeta({ when: e.target.value.split('\n') })} />
          </label>
          <button className="btn primary block" onClick={doSave}>Lưu vào Meta</button>
        </Sheet>
      )}
    </main>
  );
}
