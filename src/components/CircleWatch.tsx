import { useEffect, useState } from 'react';
import { CW_NAME, cwCheck, cwLoad, cwNow, cwSec, cwWeek, type CwData } from '../circleWatch';
import { TeamFace } from './TeamFace';

// «Штаб» → Хаким → «Круг» (29.12.2026, макет /mnt/project-files/circle-hakim/mockup.png утверждён).

const TZ = 'Europe/Amsterdam';
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dm = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const when = (iso: string, today: string) => (dayOf(iso) === today ? `сегодня в ${hm(iso)}` : `${dm(dayOf(iso))} в ${hm(iso)}`);
const WD = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'], WS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const low = (s: string) => (s.startsWith('Лент') ? s : s.charAt(0).toLowerCase() + s.slice(1));

function Row({ c, t, d, v }: { c: string; t: string; d: string; v: string }) {
  return <div className="cw-row"><i className={`hk-dot ${c}`} /><span><b>{t}</b>{d}</span><em>{v}</em></div>;
}

function People({ d }: { d: CwData }) {
  const y = new Date(Date.parse(`${d.today}T12:00:00Z`) - 864e5).toISOString().slice(0, 10), h = d.hits[y];
  if (!d.since || d.since > y) return <div className="kh-dig"><b>У людей вчера</b><p>Телефоны только начали считать. Числа появятся завтра.</p></div>;
  const n = (k: 'open' | 'lost' | 'unsent' | 'later' | 'call' | 'broke') => h?.[k] ?? 0;
  const many = d.full?.lvl === 'warn' ? d.full.title : '';
  return (
    <div className="kh-dig">
      <b>У людей вчера</b>
      <Row c={many.startsWith('Чат') ? 'y' : ''} t="Чат терял связь" d={`из ${n('open')} открытий`} v={String(n('lost'))} />
      <Row c="" t="Сообщение не ушло сразу" d={!n('unsent') ? 'все ушли с первого раза' : n('later') >= n('unsent') ? 'все потом дошли' : `потом дошли ${n('later')}`} v={String(n('unsent'))} />
      <Row c={many.startsWith('Звонки') ? 'y' : ''} t="Срывались звонки" d={`из ${n('call')} звонков`} v={String(n('broke'))} />
    </div>
  );
}

function Week({ d }: { d: CwData }) {
  const w = cwWeek(d);
  if (!w) return null;
  return (
    <>
      <div className="hq-sec"><span>Итог недели, {dm(w.from)} – {dm(w.to)}</span></div>
      <div className="kh-dig">
        <b>Проверки за неделю</b>
        <div className="cw-days">{w.boxes.map((x, i) => <span key={x.day} className={x.lvl}><i />{WS[i]}</span>)}</div>
        {w.boxes.map((x, i) => x.note && <p key={x.day}>{WD[i]}: {low(x.note)}</p>)}
        {w.boxes.some((x) => x.lvl === 'g') && <p className="tiny">Серый день: проверки не было.</p>}
      </div>
      <div className="kh-dig">
        <table className="ar-t">
          <thead><tr><th /><th>Прошлая</th><th>Эта</th></tr></thead>
          <tbody>{w.rows.map((r) => <tr key={r.t}><td>{r.t}</td><td>{r.a}</td><td>{r.b}</td></tr>)}</tbody>
        </table>
      </div>
      {(w.better.length > 0 || w.worse.length > 0) && (
        <div className="kh-dig">
          {w.better.length > 0 && <><b>Стало лучше</b>{w.better.map((x) => <p key={x}>{x}</p>)}</>}
          {w.worse.length > 0 && <><b className="ar-bad">Стало хуже</b>{w.worse.map((x) => <p key={x}>{x}</p>)}</>}
        </div>
      )}
    </>
  );
}

const How = () => (
  <details className="kh-dig cw-how">
    <summary>Как он проверяет</summary>
    <p><b>Утром в 06:30</b> полная проверка: сообщения, круги, Лента, звонки.</p>
    <p><b>Каждый час</b> короткая: одно сообщение и один вызов. Если не прошло, повторит через 15 минут. Сразу напишет, только если не прошло два раза подряд.</p>
    <p>Два тестовых участника пишут друг другу в закрытом круге. Они появляются на несколько секунд, а после проверки удаляются со всеми сообщениями. Люди их не видят, в Аналитике они не остаются.</p>
    <p><b>С телефонов людей</b> приходят только числа: сколько раз чат терял связь, сколько сообщений не ушло, сколько звонков сорвалось.</p>
    <p><b>Хаким не видит</b> сообщения и голосовые людей, кто с кем говорит и у кого именно зависло.</p>
    <p><b>Чего проверка не покажет.</b> Качество звука и видео в звонке: его слышно только на настоящих телефонах.</p>
  </details>
);

export function CircleWatch() {
  const [d, setD] = useState<CwData | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => cwLoad().then((x) => { setD(x); setErr(x ? '' : 'Только для владельца.'); }).catch((e) => setErr(String((e as Error).message) === 'nosql' ? 'Нужно запустить circle-watch.sql в Supabase.' : 'Не загрузилось. Проверь интернет и открой ещё раз.'));
  useEffect(() => { void load(); }, []);
  if (!d) return <p className={`tiny ${err ? 'hk-warn' : ''}`}>{err || 'Загружаю…'}</p>;
  const check = async () => {
    setBusy(true); setErr('');
    const e = await cwCheck().catch(() => 'Нет связи с сервером. Попробуй ещё раз.');
    await load(); setErr(e); setBusy(false);
  };
  const s = cwNow(d);
  return (
    <div className="cw">
      <div className="kh-dig cw-top">
        <small className="ar-kh"><TeamFace id="hakim" size={24} /> {s ? `Проверено ${when(s.at, d.today)}` : 'Ещё не проверял'}</small>
        <b className={s ? `cw-t l-${s.lvl}` : 'cw-t'}>{s ? s.title : 'Первая проверка будет в течение часа'}</b>
        {s?.sub && <p>{s.sub}</p>}
        {s?.lvl === 'none' && <p>Проверка сорвалась, поэтому о самом Круге сейчас ничего не известно. Повторю сам.</p>}
      </div>
      {s && Object.keys(s.parts).length > 0 && (
        <div className="kh-dig">
          {CW_NAME.map(([k, t]) => { const p = s.parts[k]; return p && <Row key={k} c={!p.ok ? (s.lvl === 'once' ? 'y' : 'r') : p.slow ? 'y' : ''} t={t} d={p.slow ? (p.was ? `Вчера было ${cwSec(p.was)}` : 'Обычно быстрее') : p.ok ? p.note : p.title ?? p.note} v={p.ok ? cwSec(p.ms) : 'нет'} />; })}
        </div>
      )}
      {s?.found && (
        <div className="kh-dig ar-q">
          <small className="ar-kh"><TeamFace id="hakim" size={24} /> Что нашёл</small>
          <b>{s.found.t}</b>
          <p>{s.found.p}</p>
          {s.task && <p className="ar-st">{s.urgent ? 'Хаким уже ищет причину' : 'Отдал Claude, исправление придёт тебе на «Выложить»'}</p>}
        </div>
      )}
      <People d={d} />
      <button type="button" className="ghost-btn cw-go" disabled={busy} onClick={() => void check()}>{busy ? 'Проверяю…' : 'Проверить сейчас'}</button>
      {err && <p className="tiny hk-warn">{err}</p>}
      <Week d={d} />
      <How />
    </div>
  );
}
