import { useMemo, useState } from 'react';
import type { AppCtx } from '../App';
import type { Item } from '../data/types';
import { ItemIcon } from '../components/ui';

export function ItemsScreen({ ctx }: { ctx: AppCtx }) {
  const { data } = ctx;
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const parts = useMemo(() => new Map(data.components.map((c) => [c.id, c])), [data]);

  // Chưa đủ 2 mảnh: chạm là thêm (chạm 2 lần cùng mảnh = ghép đôi). Đủ 2: chạm mảnh đã chọn để bỏ, mảnh khác để thay mảnh thứ 2.
  const toggle = (id: string) =>
    setPicked((p) => {
      if (p.length < 2) return [...p, id];
      const i = p.indexOf(id);
      return i >= 0 ? p.filter((_, j) => j !== i) : [p[0], id];
    });

  const recipeKey = (a: string, b: string) => [a, b].sort().join('+');
  const result = picked.length === 2 ? data.items.find((it) => it.recipe && recipeKey(...it.recipe) === recipeKey(picked[0], picked[1])) : undefined;

  let list: Item[] = data.items;
  if (picked.length === 1) list = data.items.filter((it) => it.recipe?.includes(picked[0]));
  if (q.trim()) list = list.filter((it) => it.name.toLowerCase().includes(q.trim().toLowerCase()));

  const row = (it: Item) => {
    const [a, b] = it.recipe || [];
    const isOpen = open === it.id;
    return (
      <button key={it.id} className="card" onClick={() => setOpen(isOpen ? null : it.id)} aria-expanded={isOpen}
        style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 10px', textAlign: 'left', width: '100%' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
          <ItemIcon item={parts.get(a!)} size={26} />
          <span style={{ color: 'var(--muted)' }}>+</span>
          <ItemIcon item={parts.get(b!)} size={26} />
          <span style={{ color: 'var(--muted)' }}>=</span>
          <ItemIcon item={it} size={34} />
          <span style={{ fontWeight: 600, fontSize: 13, flex: 1, minWidth: 0 }}>{it.name}</span>
        </span>
        {isOpen && it.desc && <span className="desc">{it.desc}</span>}
      </button>
    );
  };

  return (
    <main className="screen">
      <div>
        <h1 className="title">Ghép đồ</h1>
        <p className="sub">Chọn 2 mảnh để xem đồ hoàn chỉnh · chọn 1 mảnh để xem mọi công thức</p>
      </div>

      <div className="grid-4">
        {data.components.map((c) => {
          const count = picked.filter((p) => p === c.id).length;
          return (
            <button key={c.id} className={`part${count ? ' on' : ''}`} aria-pressed={count > 0} onClick={() => toggle(c.id)}>
              <ItemIcon item={c} size={38} />
              <span className="nm">{c.name}{count === 2 ? ' ×2' : ''}</span>
            </button>
          );
        })}
      </div>
      <p className="sub" style={{ marginTop: -8 }}>Chạm 2 lần cùng một mảnh để ghép 2 mảnh giống nhau</p>

      {picked.length > 0 && (
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, borderColor: '#4A3F22', background: '#181E33' }}>
          <div className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
            <ItemIcon item={parts.get(picked[0])} size={42} />
            <span style={{ color: 'var(--muted)', fontSize: 18 }}>+</span>
            {picked[1] ? <ItemIcon item={parts.get(picked[1])} size={42} /> : <span className="item-ico" style={{ width: 42, height: 42, border: '1px dashed var(--line-2)', background: 'none' }}>?</span>}
            <span style={{ color: 'var(--muted)', fontSize: 18 }}>=</span>
            {result ? <ItemIcon item={result} size={50} /> : <span className="item-ico" style={{ width: 50, height: 50 }}>?</span>}
            <span style={{ fontWeight: 700, fontSize: 15, flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{result?.name || (picked.length === 2 ? 'Không ghép được' : '')}</span>
          </div>
          {result?.desc && <p className="desc">{result.desc}</p>}
          <button className="btn" onClick={() => setPicked([])}>Chọn lại</button>
        </div>
      )}

      {picked.length !== 2 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="h2" style={{ fontSize: 14 }}>
            {picked.length === 1 ? `Mọi công thức từ ${parts.get(picked[0])?.name}` : `Tất cả đồ hoàn chỉnh (${data.items.length})`}
          </span>
          <input className="search" type="search" placeholder="Tìm đồ…" aria-label="Tìm đồ" value={q} onChange={(e) => setQ(e.target.value)} />
          {list.map(row)}
        </section>
      )}
    </main>
  );
}
