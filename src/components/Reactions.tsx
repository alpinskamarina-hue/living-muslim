// 8 reactions of posts (06.12.2026, Ильгиз, supabase/reactions8.sql): our own icons, 3 that fit the post, the rest under «＋».
// Stored as emoji in the database; drawn as brand icons (LIcon.tsx).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

/** One small row under every post, news item and article (28.12.2026, Ильгиз): ♥, one word that fits the post (or my own),
 *  the words of others as an icon with a number, and «•••» with all 8. Nothing is cut off or scrolls sideways:
 *  the icons that have no room are left out (at last the word stands as an icon too, never cut in the middle), and «•••» shows every number. */
export function RxTiles({ kind, rx, my, likes, liked, onReact, onLike, off }: {
  kind: RxKind; rx: Partial<Record<string, number>>; my: string | null; likes: number; liked: boolean; onReact: (e: Rx8) => void; onLike: () => void; off?: boolean;
}) {
  const [sheet, setSheet] = useState(false);
  const n = (e: Rx8) => rx[e] ?? 0;
  const mine = my && my in RX_BY ? (my as Rx8) : null;
  // my word keeps its place when taken back: a button must not jump away from under the finger
  const [kept, setKept] = useState<Rx8>(SETS[kind][0]);
  const word = mine ?? kept;
  useEffect(() => { setKept(word); }, [word]);
  const given = RX8.map((r) => r.e).filter((e) => n(e) > 0).sort((a, b) => n(b) - n(a));
  const others = given.filter((e) => e !== word);
  const row = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(RX8.length);
  const [width, setWidth] = useState(0);
  const sizes = `${width} ${word} ${likes} ${n(word)} ${others.map((e) => e + n(e)).join()}`;
  const [fitted, setFitted] = useState(sizes);
  if (fitted !== sizes) { setFitted(sizes); setRoom(RX8.length); }
  useLayoutEffect(() => {
    const el = row.current;
    if (el && !off && room >= 0 && el.scrollWidth > el.clientWidth) setRoom(Math.min(room, others.length) - 1);
  });
  useEffect(() => {
    if (!row.current) return;
    const o = new ResizeObserver(([x]) => setWidth(Math.round(x.contentRect.width)));
    o.observe(row.current);
    return () => o.disconnect();
  }, []);
  if (off && !likes && !given.length) return null;
  const pill = (e: Rx8, named: boolean) => (
    <button key={e} type="button" className={`soc-word${mine === e ? ' on' : ''}`} disabled={off} aria-pressed={mine === e} aria-label={`${_t(RX_BY[e].ru)}${n(e) > 0 ? ` ${nf(n(e))}` : ''}`} onClick={() => onReact(e)}>
      <Ic e={RX_BY[e].ic} cls="rx" />{named && <span>{_t(RX_BY[e].ru)}</span>}{n(e) > 0 && <em>{nf(n(e))}</em>}
    </button>
  );
  return (
    <>
      <div className={`soc-rx${off ? ' off' : ''}`} ref={row}>
        {(!off || likes > 0) && (
          <button type="button" className={`soc-like${liked ? ' on' : ''}`} disabled={off} aria-pressed={liked} aria-label={`${_t("Нравится")}${likes > 0 ? ` ${nf(likes)}` : ''}`} onClick={onLike}>
            <Ic e="heart" />{likes > 0 && <em>{nf(likes)}</em>}
          </button>
        )}
        {off ? given.map((e) => pill(e, true)) : [pill(word, room >= 0), ...others.slice(0, Math.max(0, room)).map((e) => pill(e, false))]}
        {!off && <button type="button" className="soc-rx-all" aria-label={_t("Другие")} onClick={() => setSheet(true)}><i /><i /><i /></button>}
      </div>
      {sheet && <RxSheet my={my} rx={rx} onPick={(e) => { setSheet(false); onReact(e); }} onClose={() => setSheet(false)} />}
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
      {sheet && <RxSheet my={my} rx={rx} onPick={(e) => { setSheet(false); onReact(e); }} onClose={() => setSheet(false)} />}
    </>
  );
}

/** All 8 reactions: what each is for and how many have said it. */
export function RxSheet({ my, rx, onPick, onClose }: { my: string | null; rx: Partial<Record<string, number>>; onPick: (e: Rx8) => void; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="rx8-dim" onClick={onClose}>
      <div className="rx8-sheet" role="dialog" aria-label={_t("Ответить на пост")} onClick={(e) => e.stopPropagation()}>
        <i className="rx8-g" />
        <b>{_t("Твой ответ")}</b>
        <p>{_t("Выбери одно слово. Нажми ещё раз, чтобы убрать.")}</p>
        <div className="rx8-grid">
          {RX8.map((r) => (
            <button key={r.e} type="button" className={my === r.e ? 'on' : ''} aria-pressed={my === r.e} onClick={() => onPick(r.e)}>
              <Ic e={r.ic} cls="rx" /><span><b>{_t(r.ru)}</b><small>{_t(r.hint)}</small></span>{(rx[r.e] ?? 0) > 0 && <em>{nf(rx[r.e]!)}</em>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
