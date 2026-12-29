import { useEffect, useState } from 'react';
import { awCheck, awLoad, awWeek, type AwData, type AwPart } from '../appWatch';
import { cwSec } from '../circleWatch';
import { TeamFace } from './TeamFace';

// «Штаб» → Хаким → «Приложение» (29.12.2026, макет /mnt/project-files/app-hakim/mockup.png утверждён).

const TZ = 'Europe/Amsterdam';
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dm = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const when = (iso: string, today: string) => (dayOf(iso) === today ? `сегодня в ${hm(iso)}` : `${dm(dayOf(iso))} в ${hm(iso)}`);
const WD = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'], WS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MAIN = ['today', 'growth', 'goals', 'services'];

const Row = ({ p, once }: { p: AwPart; once: boolean }) => (
  <div className="cw-row"><i className={`hk-dot ${!p.ok ? (once ? 'y' : 'r') : p.slow ? 'y' : ''}`} /><span><b>{p.t}</b>{p.slow && p.was ? `Обычно ${cwSec(p.was)}` : p.link ? `${p.link}: ${p.note}` : p.note}</span><em>{p.ok ? cwSec(p.ms) : 'нет'}</em></div>
);

function Shelf({ t, l, once }: { t: string; l: AwPart[]; once: boolean }) {
  const ok = l.filter((p) => p.ok).length, bad = ok < l.length;
  return (
    <details className="aw-sh" open={bad}>
      <summary><i className={`hk-dot ${bad ? (once ? 'y' : 'r') : l.some((p) => p.slow) ? 'y' : ''}`} /><b>{t}</b><em>{ok} из {l.length}</em></summary>
      <div>{[...l].sort((a, b) => Number(a.ok) - Number(b.ok)).map((p) => <Row key={p.t} p={p} once={once} />)}</div>
    </details>
  );
}

function Week({ d }: { d: AwData }) {
  const w = awWeek(d);
  if (!w) return null;
  return (
    <>
      <div className="hq-sec"><span>Итог недели, {dm(w.from)} – {dm(w.to)}</span></div>
      <div className="kh-dig">
        <b>Проверки за неделю</b>
        <div className="cw-days">{w.boxes.map((x, i) => <span key={x.day} className={x.lvl}><i />{WS[i]}</span>)}</div>
        {w.boxes.map((x, i) => x.note && <p key={x.day}>{WD[i]}: {x.note}</p>)}
        {w.boxes.some((x) => x.lvl === 'g') && <p className="tiny">Серый день: проверки не было.</p>}
      </div>
      {w.slow.length > 0 && (
        <div className="kh-dig">
          <table className="ar-t">
            <thead><tr><th>Медленнее всех</th><th>Прошлая</th><th>Эта</th></tr></thead>
            <tbody>{w.slow.map((r) => <tr key={r.t}><td>{r.t}</td><td>{r.a === null ? '–' : cwSec(r.a)}</td><td>{cwSec(r.b!)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

const How = () => (
  <details className="kh-dig cw-how">
    <summary>Как он проверяет</summary>
    <p><b>Утром в 06:30</b> полная проверка: «Сегодня», «Развитие», «Цели», «Сервисы» и каждый сервис внутри.</p>
    <p><b>Каждый час</b> короткая: «Сегодня» и «Сервисы».</p>
    <p><b>Пишет сразу</b>, если раздел или сервис не открылся две проверки подряд. Если открывается втрое дольше обычного, ждёт утра.</p>
    <p>Робот открывает сайт в браузере, как телефон нового человека. Аккаунта у него нет, данных людей он не видит, в числа Аналитики не попадает.</p>
    <p>Под названием сервиса то, что робот увидел на экране. Так видно, что открылся именно он, а не главная и не пустая страница.</p>
    <p><b>Новый сервис</b> попадает в проверку сам, как только появляется в «Сервисах».</p>
    <p><b>«Сиру»</b> робот как гость не откроет. Про неё он проверяет только, что страница и файлы отвечают. У «Детских игр» он открывает страницу и отдельно проверяет файлы игры.</p>
    <p><b>Чего проверка не покажет.</b> Поломку только на iPhone, камеру, оплату и то, что видно лишь после входа, например анкеты Никаха.</p>
  </details>
);

export function AppWatch() {
  const [d, setD] = useState<AwData | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => awLoad().then((x) => { setD(x); setErr(x ? '' : 'Только для владельца.'); }).catch((e) => setErr(String((e as Error).message) === 'nosql' ? 'Нужно запустить app-watch.sql в Supabase.' : 'Не загрузилось. Проверь интернет и открой ещё раз.'));
  useEffect(() => { void load(); }, []);
  const going = !!d?.req;
  useEffect(() => { if (!going) return; const t = setInterval(() => void load(), 15000); return () => clearInterval(t); }, [going]);
  if (!d) return <p className={`tiny ${err ? 'hk-warn' : ''}`}>{err || 'Загружаю…'}</p>;
  const check = async () => {
    setBusy(true); setErr('');
    const e = await awCheck().catch(() => 'Нет связи с сервером. Попробуй ещё раз.');
    await load(); setErr(e); setBusy(false);
  };
  const c = d.cur, P = c.parts ?? {}, has = Object.keys(P).length > 0, none = d.last?.lvl === 'none', once = c.lvl === 'once';
  const shelves = (c.shelves ?? []).map((s) => ({ t: s.t, l: s.l.map((id) => P[`s:${id}`]).filter(Boolean) })).filter((s) => s.l.length);
  const all = shelves.flatMap((s) => s.l), closed = Object.keys(P).filter((k) => k.startsWith('c:')).map((k) => P[k]), shot = c.found && c.shots?.[c.found.k];
  const many = d.errors >= 10 && d.errors >= 2 * Math.max(d.errors_was, 1);
  return (
    <div className="cw aw">
      <div className="kh-dig cw-top">
        <small className="ar-kh"><TeamFace id="hakim" size={24} /> {d.last ? `Проверено ${when(d.last.at, d.today)}` : 'Ещё не проверял'}</small>
        <b className={`cw-t l-${none ? 'none' : c.lvl ?? ''}`}>{none ? 'Проверить не получилось' : has ? c.title : 'Первая проверка будет в течение часа'}</b>
        {none ? <p>Сам робот не сработал, поэтому о приложении это ничего не говорит.{has ? ' Ниже прошлая проверка.' : ''} Повторю сам.</p> : c.sub && <p>{c.sub}</p>}
      </div>
      {c.found && (
        <div className="kh-dig ar-q">
          <small className="ar-kh"><TeamFace id="hakim" size={24} /> Что нашёл</small>
          <b>{c.found.t}</b>
          <p>{c.found.p}{shot ? ' Вот что увидел робот:' : ''}</p>
          {shot && <img className="aw-shot" src={shot} alt="Экран, который увидел робот" />}
          {c.task && <p className="ar-st">{c.urgent ? 'Хаким уже ищет причину' : 'Отдал Claude, исправление придёт тебе на «Выложить»'}</p>}
        </div>
      )}
      {has && <div className="kh-dig">{MAIN.map((k) => P[k] && <Row key={k} p={P[k]} once={once} />)}</div>}
      {all.length > 0 && (
        <div className="kh-dig">
          <b>Сервисы внутри: {all.filter((p) => p.ok).length} из {all.length}</b>
          {shelves.map((s) => <Shelf key={s.t} t={s.t} l={s.l} once={once} />)}
          {closed.length > 0 && <Shelf t="Закрытые и файлы игр" l={closed} once={once} />}
        </div>
      )}
      <div className="kh-dig"><div className="cw-row"><i className={`hk-dot ${many ? 'y' : ''}`} /><span><b>Ошибки на телефонах людей</b>вчера{d.errors_was ? `, обычно около ${d.errors_was} в день` : ''}</span><em>{d.errors}</em></div></div>
      <button type="button" className="ghost-btn cw-go" disabled={busy || going} onClick={() => void check()}>{busy || going ? 'Робот проверяет, это несколько минут…' : 'Проверить сейчас'}</button>
      {err && <p className="tiny hk-warn">{err}</p>}
      <Week d={d} />
      <How />
    </div>
  );
}
