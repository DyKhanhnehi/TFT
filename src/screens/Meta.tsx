import { useMemo, useState } from 'react';
import type { AppCtx } from '../App';
import type { Comp, Tier } from '../data/types';
import { Hex, Icon } from '../components/ui';
import { pct, timeAgo } from '../data/stats';

const FILTERS: { label: string; test: (c: Comp) => boolean }[] = [
  { label: 'Tất cả', test: () => true },
  { label: 'Dễ chơi', test: (c) => c.difficulty === 'Dễ' },
  { label: 'Lật nhanh', test: (c) => /lật|reroll|3★/i.test(c.style) },
  { label: 'Roll lv7', test: (c) => /lv ?7|cấp 7/i.test(c.style) },
  { label: 'Lên 8/9', test: (c) => /8|9/.test(c.style) && !/lv ?7/i.test(c.style) },
  { label: 'Của tôi', test: (c) => c.source === 'local' },
];

const TIER_NOTE: Record<Tier, string> = {
  S: 'Mạnh nhất bản hiện tại',
  A: 'Ổn định, dễ leo rank',
  B: 'Chơi được khi đúng đồ',
  C: 'Tình huống',
};

export function MetaScreen({ ctx }: { ctx: AppCtx }) {
  const { data, comps, auto, pinned, stats, statComps } = ctx;
  const [q, setQ] = useState('');
  const [f, setF] = useState(0);
  const champs = useMemo(() => new Map(data.champions.map((c) => [c.id, c])), [data]);

  const match = (c: Comp) => {
    if (!FILTERS[f].test(c)) return false;
    if (!q.trim()) return true;
    const s = q.trim().toLowerCase();
    if (c.name.toLowerCase().includes(s)) return true;
    return c.units.some((u) => {
      const ch = champs.get(u.id);
      return ch && (ch.name.toLowerCase().includes(s) || ch.traits.some((t) => t.toLowerCase().includes(s)));
    });
  };

  const all = [...statComps, ...comps, ...auto];
  const pinnedComps = pinned.map((id) => all.find((c) => c.id === id)).filter((c): c is Comp => !!c && match(c));
  const visible = [...statComps, ...comps].filter(match);
  const autoVisible = auto.filter(match);

  const exportMine = async () => {
    const payload = {
      patch: ctx.patch || `${data.setNumber}.x`,
      updated: new Date().toISOString().slice(0, 10),
      comps: ctx.myComps.map(({ source: _s, ...rest }) => rest),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      ctx.toast('Đã chép JSON — dán vào public/comps.json');
    } catch {
      ctx.toast('Không chép được, thử lại trên Safari');
    }
  };

  const card = (c: Comp) => {
    const units = [...c.units]
      .sort((a, b) => Number(!!b.carry) - Number(!!a.carry) || (champs.get(b.id)?.cost || 0) - (champs.get(a.id)?.cost || 0))
      .slice(0, 8);
    const isPinned = pinned.includes(c.id);
    return (
      <div key={c.id} className="card" style={{ display: 'flex', alignItems: 'center', paddingRight: 6 }}>
        <button className="comp-card" style={{ background: 'none', border: 'none' }} onClick={() => ctx.openComp(c.id)}>
          <span className={`tier tier-${c.source === 'auto' ? 'auto' : c.tier}`} style={{ alignSelf: 'flex-start' }}>
            {c.source === 'auto' ? '?' : c.tier}
          </span>
          <span className="body">
            <span className="comp-name">{c.name}</span>
            <span className="units">
              {units.map((u) => <Hex key={u.id} champ={champs.get(u.id)} size={32} carry={u.carry} />)}
            </span>
            <span className="row">
              {c.stats && <span className="chip" style={{ color: c.stats.avg <= 4.2 ? '#5AD19A' : 'var(--text-2)' }}>Hạng {c.stats.avg.toFixed(2)}</span>}
              {c.stats && <span className="chip">Top 4 {pct(c.stats.top4)}</span>}
              {c.source !== 'auto' && c.source !== 'stats' && <span className="chip">{c.difficulty}</span>}
              <span className="chip teal">{c.style}</span>
              {c.source === 'local' && <span className="chip gold">Của tôi</span>}
            </span>
          </span>
          <Icon.chevron />
        </button>
        <button className={`icon-btn${isPinned ? ' on' : ''}`} style={{ border: 'none', background: 'none' }}
          aria-label={isPinned ? 'Bỏ ghim' : 'Ghim lên đầu'} aria-pressed={isPinned} onClick={() => ctx.togglePin(c.id)}>
          <Icon.star on={isPinned} />
        </button>
      </div>
    );
  };

  return (
    <main className="screen">
      <div className="topbar">
        <div className="brand">
          <span className="brand-hex" />
          Bàn Cờ Meta
          <span className="chip teal">Set {data.setNumber}{ctx.patch ? ` · ${ctx.patch}` : ''}</span>
        </div>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <button className="icon-btn" aria-label="Đổi ngôn ngữ dữ liệu" onClick={() => ctx.setLocale(ctx.locale === 'vi_vn' ? 'en_us' : 'vi_vn')}
            style={{ fontWeight: 700, fontSize: 12 }}>
            {ctx.locale === 'vi_vn' ? 'VI' : 'EN'}
          </button>
          <button className="icon-btn" aria-label="Tải lại dữ liệu" onClick={ctx.refresh} disabled={ctx.refreshing}
            style={{ opacity: ctx.refreshing ? 0.5 : 1 }}>
            <Icon.refresh />
          </button>
        </div>
      </div>

      <div>
        <h1 className="title">Đội hình mạnh nhất</h1>
        <p className="sub">
          {statComps.length > 0 && stats
            ? `Từ ${stats.matches.toLocaleString('vi-VN')} trận Cao Thủ+ · cập nhật ${timeAgo(stats.updated)} · ★ để ghim`
            : 'Chạm để xem chi tiết · ★ để ghim lên đầu'}
        </p>
      </div>

      {data.partial && (
        <div className="card" style={{ padding: 12, fontSize: 12, lineHeight: 1.55, color: 'var(--text-2)', borderColor: '#4A3F22' }}>
          Đang dùng dữ liệu Set {data.setNumber} từ Riot (Data Dragon). Riot chưa công bố tộc/hệ của từng tướng nên
          chưa đếm được tộc/hệ và chưa có gợi ý tự động. App sẽ tự bổ sung khi Community Dragon cập nhật.
        </div>
      )}

      <input className="search" type="search" placeholder="Tìm đội hình, tướng, tộc/hệ…" aria-label="Tìm kiếm"
        value={q} onChange={(e) => setQ(e.target.value)} />

      <div className="pills" role="group" aria-label="Lọc">
        {FILTERS.map((x, i) => (
          <button key={x.label} className={`pill${i === f ? ' on' : ''}`} aria-pressed={i === f} onClick={() => setF(i)}>{x.label}</button>
        ))}
      </div>

      {pinnedComps.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="tier-head"><span className="tier" style={{ background: '#33280F', color: 'var(--gold)' }}><Icon.star on /></span><span className="sub" style={{ margin: 0 }}>Đã ghim</span></div>
          {pinnedComps.map(card)}
        </section>
      )}

      {(['S', 'A', 'B', 'C'] as Tier[]).map((t) => {
        const list = visible.filter((c) => c.tier === t && !pinned.includes(c.id));
        if (!list.length) return null;
        return (
          <section key={t} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="tier-head"><span className={`tier tier-${t}`}>{t}</span><span className="sub" style={{ margin: 0 }}>{TIER_NOTE[t]}</span></div>
            {list.map(card)}
          </section>
        );
      })}

      {comps.length === 0 && statComps.length === 0 && (
        <div className="card empty">
          Chưa có đội hình meta cho bản này.<br />
          Vào <b>Xếp đội</b> để tạo rồi bấm <b>Lưu</b>, hoặc thêm vào file <code>public/comps.json</code>.
        </div>
      )}

      {ctx.myComps.length > 0 && (
        <button className="btn" onClick={exportMine}>Chép JSON đội hình của tôi ({ctx.myComps.length})</button>
      )}

      {autoVisible.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="tier-head">
            <span className="tier tier-auto">?</span>
            <span className="sub" style={{ margin: 0 }}>Gợi ý tự động theo tộc/hệ — chưa phải số liệu meta</span>
          </div>
          {autoVisible.filter((c) => !pinned.includes(c.id)).map(card)}
        </section>
      )}

      <p className="sub" style={{ fontSize: 11, lineHeight: 1.5, textAlign: 'center' }}>
        Bàn Cờ Meta là app do người hâm mộ làm, không được Riot Games bảo trợ hay xác nhận. Hình ảnh và dữ liệu trò chơi
        thuộc Riot Games, lấy qua Data Dragon và Community Dragon.
      </p>
    </main>
  );
}
