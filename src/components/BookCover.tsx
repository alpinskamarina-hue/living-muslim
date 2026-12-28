// Book covers drawn by the app (27.12.2026, mockup /mnt/project-files/books-shelf-v3 approved by Ильгиз): every theme has
// its colour and its ornament, three variants inside a theme, so a shelf never looks like one colour. No living beings.
import type { ReactNode } from 'react';
import { KB_TOPICS, type KbTopic } from '../kutubi';
import { _t } from '../i18n';

const GOLD = '#e3c07c', PAPER = '#f1e6d0';
/** Three tones of a theme; the second variant is a light cover with the theme's ink. */
const TONES: Record<KbTopic, [string, string]> = {
  sira: ['#1f4668', '#173553'], heart: ['#6d3a50', '#55304a'], aqida: ['#1f5a45', '#16463a'], quran: ['#11553a', '#0d4230'], fiqh: ['#85551f', '#6d4419'],
  money: ['#5f6430', '#4a4e24'], history: ['#44446a', '#34345a'], mind: ['#2f6060', '#234c4e'], other: ['#5c5248', '#463e36'],
};
export const coverTopic = (t?: string): KbTopic => ((KB_TOPICS as string[]).includes(t || '') ? (t as KbTopic) : 'other');
export const coverTone = (t?: string) => TONES[coverTopic(t)];
const cleanTitle = (s: string) => s.replace(/\.(pdf|epub|txt)$/i, '').trim();
/** The same book has the same cover everywhere: the variant comes from its title. */
function variantOf(title: string): 0 | 1 | 2 {
  let h = 7;
  for (const c of cleanTitle(title).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 3) as 0 | 1 | 2;
}
const rnd = (n: number) => { const x = Math.sin(n * 12.9898 + 4) * 43758.5; return x - Math.floor(x); };
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);

/** The ornament of a theme, in a 100×75 box. */
function Ornament({ k, v, ink, bg }: { k: KbTopic; v: number; ink: string; bg: string }) {
  const s = { fill: 'none', stroke: ink, strokeWidth: 0.9 };
  if (k === 'sira') return (
    <>
      <circle cx={50 + v * 7} cy="36" r="13" fill={ink} /><circle cx={56 + v * 7} cy="32" r="12" fill={bg} />
      {seq(14).map((i) => <circle key={i} cx={11 + rnd(i + v * 20) * 81} cy={10 + rnd(i + v * 20 + 99) * 52} r={i % 3 ? 0.7 : 1.1} fill={ink} />)}
    </>
  );
  if (k === 'heart') { const n = [8, 12, 10][v]; return (
    <g transform="translate(50 37)">
      {seq(n).map((i) => <ellipse key={i} cy="-13" rx={v === 1 ? 5 : 7} ry="13" transform={`rotate(${(i * 360) / n})`} {...s} />)}
      <circle r="27.5" {...s} /><circle r="4" fill={ink} />
    </g>
  ); }
  if (k === 'aqida') return (
    <>
      {seq(3).map((i) => { const x = 22 + i * 7, t = 14 + i * 9; return <path key={i} d={`M${x} 66V${t + 18}Q${x} ${t + 8} 50 ${t - 4}Q${100 - x} ${t + 8} ${100 - x} ${t + 18}V66`} {...s} />; })}
      <path d="M14 66H86M50 28V43" {...s} /><circle cx="50" cy={47 + v} r="3.5" fill={ink} />
    </>
  );
  if (k === 'quran') return (
    <g transform="translate(50 37)">
      {[0, 45].map((a) => <rect key={a} x="-19" y="-19" width="38" height="38" transform={`rotate(${a})`} {...s} />)}
      <circle r={[13, 15, 11][v]} {...s} /><path d="M-9 4Q-4 0 0 4Q4 0 9 4V-6Q4 -10 0 -6Q-4 -10 -9 -6ZM0 -6V4" {...s} />
    </g>
  );
  if (k === 'fiqh') return (
    <g transform="translate(50 37)">
      {seq(v + 2).flatMap((i) => { const r = (26 - i * 7) * 0.72; return [0, 45].map((a) => <rect key={`${i}${a}`} x={-r} y={-r} width={r * 2} height={r * 2} transform={`rotate(${a})`} {...s} />); })}
    </g>
  );
  if (k === 'money') return <>{seq(4 + v).map((i) => <circle key={i} cx={50 + (i - (3 + v) / 2) * 9} cy="37" r="17" {...s} />)}<circle cx="50" cy="37" r="5" fill={ink} /></>;
  if (k === 'history') return (
    <>
      <path d={`M12 64H88M32 64V46Q32 34 50 22Q68 34 68 46V64M50 22V14M43 64V52Q43 47 50 43Q57 47 57 52V64M${v === 2 ? '' : '18 64V26L22 18L26 26V64M'}74 64V26L78 18L82 26V64`} {...s} />
      <circle cx="50" cy="12" r="2.2" fill={ink} />
    </>
  );
  if (k === 'mind') return (
    <g transform="translate(50 58)">
      {seq(13 + v * 2).map((i) => { const a = Math.PI + (i * Math.PI) / (12 + v * 2), r = i % 2 ? 31 : 38; return <path key={i} d={`M${14 * Math.cos(a)} ${14 * Math.sin(a)}L${r * Math.cos(a)} ${r * Math.sin(a)}`} {...s} />; })}
      <path d="M-11 0A11 11 0 0 1 11 0Z" fill={ink} /><path d="M-38 0H38" {...s} />
    </g>
  );
  return <>{seq(5).map((i) => <path key={i} d={`M14 ${20 + i * 9}q9 ${v === 1 ? 9 : -9} 18 0t18 0t18 0t18 0`} {...s} />)}</>;
}

/** The size of the title in % of the cover's width: long titles and long words are smaller. */
function titleSize(t: string) {
  const word = Math.max(...t.split(/[\s-]+/).map((w) => w.length), 1);
  return Math.min(t.length > 44 ? 10.6 : t.length > 26 ? 11.6 : t.length > 19 ? 12.4 : 14, 78 / (word * 0.55));
}

export function Cover({ title, author, topic, ok, pct, lock, big, small }: {
  title: string; author?: string; topic?: string;
  /** ✓: on my shelf, or read to the end. */ ok?: boolean | string; /** A bar of what is read, in %. */ pct?: number; /** Only the owner sees it. */ lock?: boolean; big?: boolean; small?: boolean;
}): ReactNode {
  const k = coverTopic(topic), v = variantOf(title), light = v === 1;
  const [base, deep] = TONES[k];
  const bg = light ? PAPER : v === 2 ? deep : base, ink = light ? base : GOLD, t = cleanTitle(title), long = t.length > 26;
  return (
    <span className={`bkc${big ? ' big' : small ? ' sm' : ''}${long ? ' bkc-lg' : ''}`} style={{ background: bg, color: light ? deep : '#fff8ea' }}>
      <svg viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true">
        <g transform={small ? 'translate(-14 28) scale(1.28)' : long ? 'translate(16 3) scale(.68)' : undefined}><Ornament k={k} v={v} ink={ink} bg={bg} /></g>
        {k === 'sira' && !small && <><path d="M0 122Q30 104 62 116T100 108V150H0Z" fill={light ? '#0001' : '#0003'} /><path d="M0 134Q38 118 70 130T100 124V150H0Z" fill={light ? '#0001' : '#0004'} /></>}
        <rect x="8" y="4" width="87" height="142" rx="1.5" fill="none" stroke={ink} strokeWidth=".7" opacity=".75" />
      </svg>
      {!small && <span className="bkc-t" style={{ fontSize: `${titleSize(t).toFixed(1)}cqw` }}>{t}</span>}
      {!small && author && <span className="bkc-a">{author}</span>}
      {lock && <i className="bkc-lk" aria-hidden="true">🔒</i>}
      {ok && <i className="bkc-ok" role="img" aria-label={typeof ok === 'string' ? ok : _t("Книга загружена")}>✓</i>}
      {pct != null && pct > 0 && <i className="bkc-br" aria-hidden="true"><i style={{ width: `${Math.max(4, pct)}%` }} /></i>}
    </span>
  );
}
