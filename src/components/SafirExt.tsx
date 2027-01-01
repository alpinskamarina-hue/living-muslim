// «YouTube и TikTok» in «Публикации» → «Неделя» of Сафир (01.01.2027): videos scheduled in the studios of YouTube and
// TikTok, only to look at: no moving, no cancelling. Data: safir_cfg.st.ext, written by api/_safir_ext.js.
import { useEffect, useState } from 'react';
import { safirOp, type SafirState, type SfExt } from '../safir';
import { hm } from './SafirPost';

const IC = { yt: '▶', tt: '♪' } as const;
const NAME = { yt: 'YouTube', tt: 'TikTok' } as const;
const past = (x: SfExt) => Date.parse(x.at) < Date.now();
const ytId = (u: string) => u.match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{11})/)?.[1] || '';

/** The marks with the switch over the week; YouTube is asked once whether what was due is public. */
export function useExt(s: SafirState) {
  const [list, setList] = useState<SfExt[]>(s.st?.ext || []);
  const [on, setOnS] = useState(() => { try { return localStorage.getItem('lm.safirExt') !== '0'; } catch { return true; } });
  const setOn = (v: boolean) => { setOnS(v); try { localStorage.setItem('lm.safirExt', v ? '1' : '0'); } catch { /* private mode */ } };
  useEffect(() => { setList(s.st?.ext || []); }, [s]);
  const due = list.some((x) => x.net === 'yt' && !x.ok && Date.parse(x.at) < Date.now() - 120e3);
  useEffect(() => {
    if (due) safirOp<{ ext?: SfExt[] }>({ act: 'ext_chk' }).then((r) => { if (r.ext) setList(r.ext); }).catch(() => { /* next time */ });
  }, [due]);
  return { list, on, setOn };
}
export const ExtIcon = ({ net }: { net: SfExt['net'] }) => <i className={`x-${net}`} aria-hidden="true">{IC[net]}</i>;

export function ExtSwitch({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return <button type="button" className="sfx-t" role="switch" aria-checked={on} onClick={() => set(!on)}><ExtIcon net="yt" /><ExtIcon net="tt" />YouTube и TikTok{on ? ' ✓' : ''}</button>;
}
export function ExtChip({ x, open, onOpen }: { x: SfExt; open: boolean; onOpen: () => void }) {
  return <button type="button" className={`sfx${open ? ' on' : ''}${past(x) ? ' out' : ''}`} aria-pressed={open} title={x.t} aria-label={`${NAME[x.net]}, ${x.lang === 'en' ? 'английский' : 'русский'}: ${x.t}, ${hm(x.at)}`} onClick={onOpen}>
    <ExtIcon net={x.net} /><span><b>{x.t}</b><small>{hm(x.at)}{x.k ? ` · ${x.k}` : ''}{x.lang === 'en' ? ' · EN' : ''}</small></span><em>{x.lang.toUpperCase()}</em>
  </button>;
}
export function ExtCard({ x }: { x: SfExt }) {
  const d = new Date(x.at).toLocaleDateString('ru-RU', { timeZone: 'Europe/Amsterdam', weekday: 'short', day: 'numeric', month: 'long' });
  const state = !past(x) ? `Выйдет сам из кабинета ${NAME[x.net]}. Здесь его нельзя перенести или отменить.`
    : x.ok ? 'Вышел, ролик открыт для всех ✓'
      : x.net === 'yt' ? 'Время прошло, но YouTube пока не показывает ролик всем. Проверь в YouTube Studio.' : 'По расписанию уже вышел. Проверить можно в TikTok Studio.';
  const studio = x.net === 'yt' ? (ytId(x.url) ? `https://studio.youtube.com/video/${ytId(x.url)}/edit` : 'https://studio.youtube.com/') : 'https://www.tiktok.com/tiktokstudio/content';
  return <div className="sfx-p sfp-calsel">
    <ExtIcon net={x.net} />
    <div><b>{x.t}</b>
      <small>{NAME[x.net]}, {x.lang === 'en' ? 'английский' : 'русский'} канал{x.k ? ` · ${x.k}` : ''} · {d}, {hm(x.at)} (Амстердам)</small>
      <small>{state}</small>
      <div className="a">{x.url && <a className="p" href={x.url} target="_blank" rel="noopener noreferrer">Открыть ролик ↗</a>}<a href={studio} target="_blank" rel="noopener noreferrer">Изменить в {NAME[x.net]} Studio ↗</a></div>
    </div>
  </div>;
}
