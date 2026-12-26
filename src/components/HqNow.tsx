import { useEffect, useState } from 'react';
import { hqOnline, type KN, type Online } from '../hqData';

// Штаб → «Аналитика» → «Сейчас в приложении» (26.12.2026, макет /mnt/project-files/analytics-now/mockup.png).
// The server side is supabase/online.sql. Numbers only: sections and countries, never who.

/** The answer of the server, asked again every 30 seconds while the screen is visible. Null before the SQL is run. */
export function useOnline(cc: string | null): Online | null {
  const [d, setD] = useState<Online | null>(null);
  useEffect(() => {
    let live = true;
    setD(null);
    const go = () => { if (document.visibilityState === 'visible') hqOnline(cc).then((x) => { if (live) setD(x); }).catch(() => { /* the last numbers stay */ }); };
    go();
    const t = setInterval(go, 30000);
    document.addEventListener('visibilitychange', go);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', go); };
  }, [cc]);
  return d;
}

const n0 = (n: number) => (n < 0 ? '<5' : n.toLocaleString('ru-RU'));
const plural = (n: number, a: string, b: string, c: string) => { const t = n % 100, o = n % 10; return t > 10 && t < 20 ? c : o === 1 ? a : o > 1 && o < 5 ? b : c; };

function ago(iso: string): string {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 60) return `${m} ${plural(m, 'минуту', 'минуты', 'минут')} назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${plural(h, 'час', 'часа', 'часов')} назад`;
  const d = Math.round(h / 24);
  return `${d} ${plural(d, 'день', 'дня', 'дней')} назад`;
}

const Head = ({ on }: { on: boolean }) => <span><i className={`hqx-st-dot${on ? '' : ' off'}`} />Сейчас в приложении</span>;

export function NowCard({ d, open }: { d: Online; open: () => void }) {
  const say = d.n === 0 && d.last ? `последний был ${ago(d.last)}` : d.site ? `и ещё ${n0(d.site)} на сайте` : d.n === 0 ? 'сейчас никого нет' : 'на сайте больше никого';
  return <button type="button" className="hqx-st-now" onClick={open}><Head on={d.n !== 0} /><b>{n0(d.n)}</b><small>{say}</small></button>;
}

const hourOf = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

export function NowPage({ d, back, bars, ccName, secName }: { d: Online; back: () => void; bars: (rows: KN[], name: (k: string) => string) => JSX.Element; ccName: (k: string) => string; secName: (k: string) => string }) {
  // 24 hours up to this one; an hour nobody came in has no row.
  const cur = Math.floor(Date.now() / 36e5) * 36e5;
  const by = new Map((d.hours ?? []).map((x) => [Date.parse(x.h), x.n]));
  const hours = Array.from({ length: 24 }, (_, i) => { const t = cur - (23 - i) * 36e5; return { t, n: by.get(t) ?? 0 }; });
  const size = (n: number) => (n < 0 ? 4 : n);
  const max = Math.max(1, ...hours.map((x) => size(x.n)));
  const today = new Date().toDateString();
  const peak = hours.filter((x) => new Date(x.t).toDateString() === today).reduce((a, x) => (size(x.n) > size(a.n) ? x : a), { t: 0, n: 0 });
  return <>
    <button type="button" className="hqx-st-back" onClick={back}>‹ Сейчас</button>
    <div className="hqx-st-now"><Head on={d.n !== 0} /><b>{n0(d.n)}</b><small>{d.n === 0 && d.last ? `последний был ${ago(d.last)}` : 'обновляется само каждые 30 секунд'}</small></div>
    <div className="hqx-st-tiles">
      <div className="hqx-st-tile"><span>На сайте ещё</span><b>{n0(d.site)}</b><small>читают лендинг, блог или страницу сервиса</small></div>
      {d.hours && <div className="hqx-st-tile"><span>Пик сегодня</span><b>{n0(peak.n)}</b><small>{peak.n ? `между ${hourOf(peak.t)} и ${hourOf(peak.t + 36e5)}` : 'сегодня ещё никого не было'}</small></div>}
    </div>
    {d.n !== 0 && <>
      <section className="hqx-st-card"><b>Где они сейчас</b>{bars(d.secs, secName)}<p className="tiny">Раздел, который человек открыл последним.</p></section>
      <section className="hqx-st-card"><b>Из каких стран</b>{bars(d.countries, ccName)}</section>
    </>}
    {d.hours && <section className="hqx-st-card"><b>За последние 24 часа</b>
      <div className="hqx-st-chart">{hours.map((x) => <div key={x.t} title={`${hourOf(x.t)}: ${n0(x.n)}`}><i className={x.t === cur ? '' : 'hqx-lv'} style={{ height: `${(size(x.n) / max) * 100}%` }} /></div>)}</div>
      <div className="hqx-st-ends"><span>{hourOf(hours[0].t)}</span><span>{hourOf(hours[12].t)}</span><span>сейчас</span></div>
      <p className="tiny">Сколько человек было одновременно, самое большое число за каждый час.</p>
    </section>}
    <p className="tiny">Человек считается, пока приложение открыто у него на экране. Закрыл или свернул: пропадёт примерно через 2 минуты. Полчаса не касался экрана: тоже не считается. Роботов здесь нет. Телефона владельца тоже, если на нём включено «Не считать этот телефон».</p>
  </>;
}
