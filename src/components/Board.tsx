import type { CompUnit, GameData } from '../data/types';
import { Hex } from './ui';

interface Props {
  data: GameData;
  units: CompUnit[];
  size?: number;
  selected?: { row: number; col: number } | null;
  onCell?: (row: number, col: number) => void;
  hint?: string;
}

/** Bàn cờ 4 hàng x 7 ô lục giác, hàng lẻ thụt vào nửa ô. */
export function Board({ data, units, size = 42, selected, onCell, hint }: Props) {
  const champs = new Map(data.champions.map((c) => [c.id, c]));
  const items = new Map([...(data.allItems || []), ...data.items, ...data.components].map((i) => [i.id, i]));
  const at = (r: number, c: number) => units.find((u) => u.row === r && u.col === c);
  const h = Math.round(size * 1.15);
  const half = Math.round((size + 4) / 2);

  return (
    <div className="board">
      <p className="board-hint" style={{ margin: '0 0 8px', alignSelf: 'flex-start' }}>↑ Phía đối thủ</p>
      {[0, 1, 2, 3].map((r) => (
        <div key={r} className="board-row" style={{ paddingLeft: r % 2 ? half : 0, paddingRight: r % 2 ? 0 : half }}>
          {[0, 1, 2, 3, 4, 5, 6].map((c) => {
            const u = at(r, c);
            const champ = u ? champs.get(u.id) : undefined;
            const isSel = selected?.row === r && selected?.col === c;
            const label = champ ? `${champ.name}, hàng ${r + 1} ô ${c + 1}` : `Ô trống hàng ${r + 1} ô ${c + 1}`;
            const inner = champ ? (
              <>
                <Hex champ={champ} size={size} carry={u?.carry} />
                {u?.items && u.items.length > 0 && (
                  <span className="cell-items">
                    {u.items.slice(0, 3).map((id, i) => {
                      const it = items.get(id);
                      return it?.icon ? <img key={i} src={it.icon} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null;
                    })}
                  </span>
                )}
              </>
            ) : (
              <span className="cell-empty" style={{ display: 'block', width: size, height: h, outline: isSel ? '2px solid var(--gold)' : 'none' }} />
            );
            return onCell ? (
              <button
                key={c}
                className={`cell${isSel ? ' sel' : ''}`}
                aria-label={label}
                aria-pressed={isSel}
                onClick={() => onCell(r, c)}
                style={isSel && champ ? { filter: 'drop-shadow(0 0 6px var(--gold))' } : undefined}
              >
                {inner}
              </button>
            ) : (
              <span key={c} className="cell" aria-label={label}>{inner}</span>
            );
          })}
        </div>
      ))}
      {hint && <p className="board-hint">{hint}</p>}
    </div>
  );
}
