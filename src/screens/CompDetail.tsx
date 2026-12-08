import { useEffect, useMemo, useState } from 'react';
import type { AppCtx } from '../App';
import type { Comp } from '../data/types';
import { countTraits, encodeComp, shareOrCopy } from '../data/comps';
import { Board } from '../components/Board';
import { Hex, Icon, ItemIcon, TraitChip, boardCellSize } from '../components/ui';

export function CompDetail({ ctx, comp, onBack }: { ctx: AppCtx; comp: Comp; onBack: () => void }) {
  const { data } = ctx;
  const champs = useMemo(() => new Map(data.champions.map((c) => [c.id, c])), [data]);
  const items = useMemo(() => new Map(data.items.map((i) => [i.id, i])), [data]);
  const traits = countTraits(comp.units.map((u) => u.id), data);
  const withItems = comp.units.filter((u) => u.carry || (u.items && u.items.length));
  const isPinned = ctx.pinned.includes(comp.id);

  useEffect(() => { window.scrollTo(0, 0); }, [comp.id]);

  const share = async () => {
    const url = `${location.origin}${location.pathname}#c=${encodeComp({ ...comp, source: undefined })}`;
    await shareOrCopy(url, comp.name, ctx.toast);
  };
  const [confirmDel, setConfirmDel] = useState(false);

  const stages: [string, string | undefined, string][] = [
    ['Đầu game', comp.plan?.early, 'var(--teal)'],
    ['Giữa game', comp.plan?.mid, 'var(--c3)'],
    ['Cuối game', comp.plan?.late, 'var(--gold)'],
  ];
  const plan = stages.filter(([, t]) => t && t.trim());

  return (
    <main className="screen">
      <div className="topbar">
        <button className="icon-btn" aria-label="Quay lại" onClick={onBack}><Icon.back /></button>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <button className="icon-btn" aria-label="Chia sẻ" onClick={share}><Icon.share /></button>
          <button className={`icon-btn${isPinned ? ' on' : ''}`} aria-label={isPinned ? 'Bỏ ghim' : 'Ghim'} aria-pressed={isPinned}
            onClick={() => ctx.togglePin(comp.id)}><Icon.star on={isPinned} /></button>
        </div>
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
          <span className={`tier tier-${comp.source === 'auto' ? 'auto' : comp.tier}`}>{comp.source === 'auto' ? '?' : comp.tier}</span>
          <h1 className="title" style={{ fontSize: 23 }}>{comp.name}</h1>
        </div>
        <div className="row">
          {comp.source !== 'auto' && <span className="chip">{comp.difficulty}</span>}
          <span className="chip teal">{comp.style}</span>
          {comp.source === 'auto' && <span className="chip gold">Gợi ý tự động, chưa phải meta</span>}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 className="h2">Vị trí đứng cuối game</h2>
        <Board data={data} units={comp.units} size={boardCellSize()} />
        <div className="row">{traits.map((t) => <TraitChip key={t.trait.id} t={t} />)}</div>
      </section>

      {withItems.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className="h2">Đồ cho chủ lực</h2>
          {withItems.map((u) => {
            const ch = champs.get(u.id);
            return (
              <div key={u.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px' }}>
                <Hex champ={ch} size={38} carry={u.carry} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{ch?.name}{u.carry ? ' · chủ lực' : ''}</span>
                  <div className="row">
                    {(u.items || []).length === 0 && <span className="sub" style={{ margin: 0 }}>Chưa chọn đồ</span>}
                    {(u.items || []).map((id, i) => {
                      const it = items.get(id);
                      return (
                        <span key={i} className="chip" style={{ paddingLeft: 3 }}>
                          <ItemIcon item={it} size={20} /> {it?.name || id}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {plan.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className="h2">Lộ trình</h2>
          <ol className="tl">
            {plan.map(([label, text, color], i) => (
              <li key={label}>
                <div className="rail"><span className="dot" style={{ background: color }} />{i < plan.length - 1 && <span className="line" />}</div>
                <div><div className="stage" style={{ color }}>{label}</div><div className="txt">{text}</div></div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {comp.augments && comp.augments.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className="h2">Lõi nên chọn</h2>
          <div className="row">{comp.augments.map((a) => <span key={a} className="chip" style={{ background: '#2A2148', color: 'var(--text)', padding: '6px 12px', borderRadius: 999 }}>{a}</span>)}</div>
        </section>
      )}

      {comp.when && comp.when.length > 0 && (
        <section className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 className="h2" style={{ fontSize: 15 }}>Khi nào nên chơi</h2>
          {comp.when.map((w, i) => <p key={i} className="desc">• {w}</p>)}
        </section>
      )}

      <button className="btn primary block" onClick={() => ctx.editInPlanner(comp)}>
        <Icon.board /> {comp.source === 'local' ? 'Sửa trong Xếp đội' : 'Mở trong Xếp đội'}
      </button>
      {comp.source === 'local' && (
        <button className="btn danger block" onClick={() => (confirmDel ? ctx.deleteMyComp(comp.id) : setConfirmDel(true))}>
          <Icon.trash /> {confirmDel ? 'Chạm lần nữa để xoá' : 'Xoá đội hình'}
        </button>
      )}
    </main>
  );
}
