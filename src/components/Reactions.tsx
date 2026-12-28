// 8 reactions of posts (06.12.2026, Ильгиз, supabase/reactions8.sql): our own icons, 3 that fit the post, the rest under «＋».
// Stored as emoji in the database; drawn as brand icons (LIcon.tsx).
import { useEffect, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, LANG } from '../i18n';

export type Rx8 = '🤲' | '✨' | '💚' | '❤' | '📿' | '🕊' | '🌿' | '👍';
export const RX8: { e: Rx8; ic: string; ru: string; hint: string }[] = [
  { e: '✨', ic: 'mashaallah', ru: 'МашаАллах', hint: 'радость, успех' },
  { e: '🤲', ic: 'amin', ru: 'Амин', hint: 'дуа, просьба' },
  { e: '💚', ic: 'alhamdu', ru: 'Альхамдулиллях', hint: 'хорошая новость' },
  { e: '❤', ic: 'jazak', ru: 'Джазак Аллаху хайран', hint: 'спасибо, польза' },
  { e: '📿', ic: 'subhan', ru: 'СубханАллах', hint: 'удивительное' },
  { e: '🕊', ic: 'inna', ru: 'Инна лилляхи', hint: 'смерть, горе' },
  { e: '🌿', ic: 'baraka', ru: 'БаракАллаху фик', hint: 'поздравление' },
  { e: '👍', ic: 'agree', ru: 'ИншаАллах, буду', hint: 'событие, сбор' },
];
export const RX_BY = Object.fromEntries(RX8.map((r) => [r.e, r])) as Record<Rx8, (typeof RX8)[number]>;
export type RxKind = 'sad' | 'news' | 'good' | 'digest' | 'person' | 'team' | 'dua' | 'meet' | 'wonder' | 'article';
const SETS: Record<RxKind, Rx8[]> = {
  sad: ['🤲', '🕊', '📿'],
  news: ['🤲', '📿', '❤'],
  good: ['💚', '✨', '❤'],
  digest: ['🤲', '💚', '❤'],
  person: ['✨', '🌿', '🤲'],
  team: ['👍', '❤', '🤲'],
  dua: ['🤲', '👍', '🌿'],
  meet: ['👍', '❤', '✨'],
  wonder: ['📿', '✨', '❤'],
  article: ['❤', '✨', '🌿'],
};
// What a post of a person is about, by a few words in it (Russian and English): the fitting answers stand first.
const ABOUT: [RxKind, RegExp][] = [
  ['sad', /инна ли|умер|скончал|похорон|джаназ|соболезн|passed away|funeral|janaza|inna lilla/i],
  ['dua', /дуа|дуъа|помолит|боле[ею]т|болезн|операци|du['’]?a\b|pray for|\bsick\b|surgery/i],
  ['meet', /приглаша|приход|собира|встреч|ифтар|кто будет|кто едет|приезжа|\bjoin\b|invite|come to|iftar|gather/i],
  ['good', /альхамдул|алхамдул|родил|принял[аи]? ислам|никах|alhamdul|newborn|took (?:her|his|my) shahada/i],
  ['wonder', /впервые|удивит|чудо|субхан|first time|amazing|subhan/i],
];
export const rxAbout = (text: string): RxKind => ABOUT.find(([, re]) => re.test(text))?.[0] ?? 'person';

const nf = (n: number) => n.toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU');

/** The answers under every post, news item and article, always in sight (26.12.2026, Ильгиз): the ones that fit first, then the
 *  others already given, then the rest; the strip scrolls sideways, «Ещё» at its end opens all 8 with hints. */
export function RxStrip({ kind, rx, my, onReact, off }: { kind: RxKind; rx: Partial<Record<string, number>>; my: string | null; onReact: (e: Rx8) => void; off?: boolean }) {
  const [sheet, setSheet] = useState(false);
  // the order is set once: a chip must not jump away from under the finger
  const [order] = useState(() => { const all = RX8.map((r) => r.e), n = (e: Rx8) => rx[e] ?? 0; return [...SETS[kind], ...all.filter((e) => !SETS[kind].includes(e)).sort((a, b) => n(b) - n(a))]; });
  const shown = off ? order.filter((e) => (rx[e] ?? 0) > 0) : order;
  if (!shown.length) return null;
  const n = my ? rx[my] ?? 0 : 0;
  return (
    <>
      <div className="soc-rx">
        <div>
          {shown.map((e) => (
            <button key={e} type="button" className={my === e ? 'on' : ''} disabled={off} aria-pressed={my === e} onClick={() => onReact(e)}>
              <Ic e={RX_BY[e].ic} cls="rx" /><span>{_t(RX_BY[e].ru)}</span>{(rx[e] ?? 0) > 0 && <em>{nf(rx[e]!)}</em>}
            </button>
          ))}
        </div>
        {!off && <button type="button" className="soc-rx-all" onClick={() => setSheet(true)}>{_t("Ещё")}</button>}
      </div>
      {my && n > 1 && <p className="rx8-who">{_tj("Ты и ещё {0} сказали «{1}»", nf(n - 1), _t(RX_BY[my as Rx8]?.ru ?? ''))}</p>}
      {sheet && <RxSheet my={my} onPick={(e) => { setSheet(false); onReact(e); }} onClose={() => setSheet(false)} />}
    </>
  );
}

/** The row under a post: the 3 that fit, any other already given, «＋» for all 8, and «Ты и ещё N сказали «Амин»». */
export function RxRow({ kind, rx, my, onReact, off, children }: {
  kind: RxKind; rx: Partial<Record<string, number>>; my: string | null; onReact: (e: Rx8) => void; off?: boolean; children?: React.ReactNode;
}) {
  const [sheet, setSheet] = useState(false);
  const base = SETS[kind];
  const extra = RX8.map((r) => r.e).filter((e) => !base.includes(e) && ((rx[e] ?? 0) > 0 || my === e));
  const shown = [...base, ...extra].filter((e) => !off || (rx[e] ?? 0) > 0);
  const top = RX8.map((r) => r.e).filter((e) => (rx[e] ?? 0) > 0).sort((a, b) => (rx[b] ?? 0) - (rx[a] ?? 0))[0];
  const topN = top ? rx[top] ?? 0 : 0;
  const who = my && (rx[my] ?? 0) > 1 ? _tj("Ты и ещё {0} сказали «{1}»", (rx[my] ?? 1) - 1, _t(RX_BY[my as Rx8]?.ru ?? ''))
    : my ? '' : topN >= 2 ? _tj("{0} сказали «{1}»", nf(topN), _t(RX_BY[top].ru)) : '';
  return (
    <>
      <div className="ps-rx rx8">
        {shown.map((e) => {
          const n = rx[e] ?? 0;
          return (
            <button key={e} type="button" className={my === e ? 'on' : ''} disabled={off} aria-label={_t(RX_BY[e].ru)} onClick={() => onReact(e)}>
              <Ic e={RX_BY[e].ic} cls="rx" /><span>{_t(RX_BY[e].ru)}</span>{n > 0 && <em>{nf(n)}</em>}
            </button>
          );
        })}
        {!off && <button type="button" className="rx8-plus" aria-label={_t("Все реакции")} onClick={() => setSheet(true)}>＋</button>}
        {children}
      </div>
      {who && <p className="rx8-who">{who}</p>}
      {sheet && <RxSheet my={my} onPick={(e) => { setSheet(false); onReact(e); }} onClose={() => setSheet(false)} />}
    </>
  );
}

/** All 8 reactions. */
export function RxSheet({ my, onPick, onClose }: { my: string | null; onPick: (e: Rx8) => void; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="rx8-dim" onClick={onClose}>
      <div className="rx8-sheet" role="dialog" aria-label={_t("Ответить на пост")} onClick={(e) => e.stopPropagation()}>
        <i className="rx8-g" />
        <b>{_t("Ответить на пост")}</b>
        <div className="rx8-grid">
          {RX8.map((r) => (
            <button key={r.e} type="button" className={my === r.e ? 'on' : ''} onClick={() => onPick(r.e)}>
              <Ic e={r.ic} cls="rx" /><span><b>{_t(r.ru)}</b><small>{_t(r.hint)}</small></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
