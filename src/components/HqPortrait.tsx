import { useEffect, useState } from 'react';
import { hqPortrait, type KN, type Portrait } from '../hqData';
import { SRC_KIND } from '../srcKind';
import { sectionActs } from '../steps';
import { ccName, NEAR } from './HqStats';

// Штаб → «Пользователи» → «Портрет аудитории» (28.12.2026, макет /mnt/project-files/hq-users-more/mockup.png). Numbers only:
// no names, nicks or emails (supabase/hq-users-more.sql). «Зачем пришли» are the answers of the meeting with Юсуф and
// Марьям («Что тебе сейчас ближе?»), counted by phones and not tied to accounts.

const DAYS = 90;

function Rows({ rows, name }: { rows: KN[]; name: (k: string) => string }) {
  if (!rows.some((r) => r.n > 0)) return <p className="tiny">Пока нет данных.</p>;
  const max = Math.max(1, ...rows.map((r) => r.n));
  return <div className="hqx-st-bars">{rows.map((r) => (
    <div key={r.k} className="hqx-st-hb"><span>{name(r.k)}</span><i><b className={r.k === '?' || r.k === 'none' ? 'hqx-gl' : 'v'} style={{ width: `${r.n ? Math.max(3, (r.n / max) * 100) : 0}%` }} /></i><em>{r.n}</em></div>
  ))}</div>;
}
/** The first rows and the unknown ones; the rest in one line. */
const top = (rows: KN[], n = 8): KN[] => {
  const unk = rows.filter((r) => r.k === '?' || r.k === 'none'), known = rows.filter((r) => !unk.includes(r));
  const rest = known.slice(n).reduce((a, r) => a + r.n, 0);
  return [...known.slice(0, n), ...(rest ? [{ k: '+', n: rest }] : []), ...unk];
};

export function HqPortrait() {
  const [d, setD] = useState<Portrait | null | undefined>(undefined);
  const [near, setNear] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    hqPortrait().then((x) => { if (live) setD(x); }).catch(() => { if (live) setD(null); });
    void sectionActs('meet', DAYS).then((x) => { if (live) setNear(x); });
    return () => { live = false; };
  }, []);
  if (d === undefined) return <p className="tiny">Загружаю…</p>;
  if (!d) return <p className="hqx-note">Не получилось загрузить. Попробуй ещё раз.</p>;
  const w = d.way;
  const way: [string, number][] = [['Оставили почту', w.mail], ['Ввели код', w.code], ['Взяли ник', w.nick], ['Вошли в круг', w.circle], ['Вернулись через неделю', w.back]];
  return <>
    <p className="tiny">Все, кто вошёл: {d.n}. Только числа, без имён. Серое: пока не знаем. Страну и источник узнаём, когда человек открывает приложение, поэтому серого станет меньше со временем.</p>
    <div className="hqx-st-grid">
      <section className="hqx-st-card"><b>Откуда пришли</b><Rows rows={top(d.src)} name={(k) => (k === 'none' ? 'Не знаем' : k === '+' ? 'Остальные' : SRC_KIND[k] ?? k)} /></section>
      <section className="hqx-st-card"><b>Страны</b><Rows rows={top(d.cc)} name={(k) => (k === '?' ? 'Не знаем' : k === '+' ? 'Остальные' : ccName(k))} /></section>
      <section className="hqx-st-card"><b>Пол</b><Rows rows={d.sex} name={(k) => ({ f: 'Сёстры', m: 'Братья' })[k] ?? 'Не указан'} /></section>
      <section className="hqx-st-card"><b>Язык</b><Rows rows={d.lang} name={(k) => (k === '?' ? 'Не знаем' : k.toUpperCase())} /></section>
      <section className="hqx-st-card"><b>Зачем пришли</b><Rows rows={NEAR.map(([k]) => ({ k, n: near?.[k] ?? 0 })).sort((a, b) => b.n - a.n)} name={(k) => { const t = NEAR.find((x) => x[0] === k)?.[1] ?? k; return t.charAt(0).toUpperCase() + t.slice(1); }} />
        <p className="tiny">Ответы новичков Юсуфу и Марьям («Что тебе сейчас ближе?») за {DAYS} дней. Считаем телефоны, без связи с аккаунтом.</p></section>
      <section className="hqx-st-card"><b>Где теряем людей</b><Rows rows={way.map(([k, n]) => ({ k, n }))} name={(k) => k} />
        <p className="tiny">«Вернулись»: были в приложении спустя 7 дней или позже. Столько времени прошло у {w.old} из {w.code}.</p></section>
    </div>
  </>;
}
