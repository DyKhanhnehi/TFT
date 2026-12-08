import { useState, type ReactNode } from 'react';
import type { Champion, Item } from '../data/types';
import type { ActiveTrait } from '../data/comps';
import { traitColor } from '../data/comps';

export const COST_COLOR: Record<number, string> = {
  1: 'var(--c1)', 2: 'var(--c2)', 3: 'var(--c3)', 4: 'var(--c4)', 5: 'var(--c5)', 6: 'var(--teal)', 7: '#F28BD0', 8: '#F28BD0',
};

/** Ảnh có dự phòng: lỗi tải (mất mạng, sai link) thì hiện chữ thay thế. */
function Img({ src, alt, fallback }: { src?: string; alt: string; fallback: ReactNode }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) return <>{fallback}</>;
  return <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} />;
}

/** Cỡ ô bàn cờ vừa khít bề ngang màn hình điện thoại. */
export function boardCellSize(): number {
  const avail = Math.min(window.innerWidth, 520) - 32 - 16;
  return Math.max(28, Math.min(48, Math.floor((avail - 26) / 7.5)));
}

export function Hex({ champ, size = 36, carry, label }: { champ?: Champion; size?: number; carry?: boolean; label?: string }) {
  const h = Math.round(size * 1.15);
  const border = Math.max(2, Math.round(size / 12));
  return (
    <span className="hex-wrap" title={champ?.name}>
      <span className="hex" style={{ width: size, height: h, background: champ ? COST_COLOR[champ.cost] : '#1F2640' }}>
        <span className="in" style={{ width: size - border * 2, height: h - border * 2, fontSize: Math.round(size / 2.8) }}>
          <Img src={champ?.icon} alt={champ?.name || ''} fallback={label ?? champ?.name.slice(0, 2)} />
        </span>
      </span>
      {carry && <span className="carry-dot" aria-label="Chủ lực" />}
    </span>
  );
}

export function ItemIcon({ item, size = 32 }: { item?: Item; size?: number }) {
  return (
    <span className="item-ico" style={{ width: size, height: size }} title={item?.name}>
      <Img src={item?.icon} alt={item?.name || ''} fallback={(item?.name || '?').slice(0, 3)} />
    </span>
  );
}

export function TraitChip({ t }: { t: ActiveTrait }) {
  const c = traitColor(t);
  const goal = t.level === 0 ? t.next : t.trait.breakpoints[t.level];
  return (
    <span className={`trait${t.level === 0 ? ' off' : ''}`} style={{ background: c.bg, color: c.fg }} title={t.trait.desc}>
      {t.trait.icon && <TraitIcon src={t.trait.icon} dark={t.level > 0} />}
      {t.trait.name} {goal ? `${t.count}/${goal}` : t.count}
    </span>
  );
}

function TraitIcon({ src, dark }: { src: string; dark: boolean }) {
  const [bad, setBad] = useState(false);
  if (bad) return null;
  return <img src={src} alt="" aria-hidden="true" onError={() => setBad(true)} style={{ filter: dark ? 'brightness(0.2)' : 'none' }} />;
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <span className="sheet-grab" />
        {children}
      </div>
    </div>
  );
}

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const Icon = {
  meta: () => (<svg width="22" height="22" viewBox="0 0 24 24" {...S} aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" /></svg>),
  board: () => (<svg width="22" height="22" viewBox="0 0 24 24" {...S} aria-hidden="true"><path d="M12 2l4 2.3v4.6L12 11 8 8.9V4.3zM7 11l4 2.3v4.6L7 20l-4-2.1v-4.6zM17 11l4 2.3v4.6L17 20l-4-2.1v-4.6z" /></svg>),
  sword: () => (<svg width="22" height="22" viewBox="0 0 24 24" {...S} aria-hidden="true"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2" /></svg>),
  chart: () => (<svg width="22" height="22" viewBox="0 0 24 24" {...S} aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>),
  back: () => (<svg width="20" height="20" viewBox="0 0 24 24" {...S} strokeWidth={2} aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>),
  chevron: () => (<svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke="#8A93AD" strokeWidth={2} aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>),
  star: ({ on }: { on?: boolean }) => (<svg width="20" height="20" viewBox="0 0 24 24" {...S} fill={on ? 'currentColor' : 'none'} aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>),
  share: () => (<svg width="20" height="20" viewBox="0 0 24 24" {...S} aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></svg>),
  refresh: () => (<svg width="20" height="20" viewBox="0 0 24 24" {...S} aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>),
  trash: () => (<svg width="20" height="20" viewBox="0 0 24 24" {...S} aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>),
};
