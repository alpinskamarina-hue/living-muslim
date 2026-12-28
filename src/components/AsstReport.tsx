import { useEffect, useState } from 'react';
import { AR_ST, AR_TOPIC, AR_WHO, arIdea, arLoad, type ArData, type ArSum, type ArWho } from '../asstReport';
import { hmAms } from '../khadija';
import { TeamFace } from './TeamFace';

// «Штаб» → Хадиджа → «Юсуф и Марьям» (28.12.2026, макет /mnt/project-files/assistants-report/mockup.png утверждён).

const pl = (n: number, a: string, b: string, c: string) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; };
const dm = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const f = (who: ArWho, m: string, w: string) => (who === 'maryam' ? w : m);

function Sum({ s }: { s: ArSum }) {
  if (!s.n) return <p className="tiny">Никто не писал.</p>;
  const top = s.topics.slice(0, 6), rest = s.topics.slice(6).reduce((n, x) => n + x.n, 0);
  const bars = rest ? [...top, { t: 'rest', n: rest }] : top;
  const max = Math.max(...bars.map((x) => x.n), 1);
  return (
    <>
      <div className="ar-n">
        <div><b>{s.n}</b>{pl(s.n, 'написал', 'написали', 'написали')}</div>
        <div><b>{s.fresh}</b>{pl(s.fresh, 'новичок', 'новичка', 'новичков')}</div>
        <div><b>{s.acct}</b>{pl(s.acct, 'новый аккаунт', 'новых аккаунта', 'новых аккаунтов')}</div>
        <div><b>{s.nick}</b>{pl(s.nick, 'взял ник', 'взяли ник', 'взяли ник')}</div>
      </div>
      <div className="kh-dig">
        {s.by.map((x) => (
          <div key={x.who || 'x'} className="ar-as">
            {x.who ? <img src={`/ai-${x.who}.svg`} alt="" width={32} height={32} /> : <img src="/ai-helper.svg" alt="" width={32} height={32} />}
            <span><b>{AR_WHO[x.who]}</b>{x.q ? `${x.n} ${pl(x.n, 'человек', 'человека', 'человек')}, ${x.q} ${pl(x.q, 'вопрос', 'вопроса', 'вопросов')}, ${f(x.who, 'ответил', 'ответила')} на ${x.q - x.bad}${x.none ? `, не проверено ${x.none}` : ''}` : `${f(x.who, 'Ему', 'Ей')} никто не писал`}</span>
          </div>
        ))}
      </div>
      <div className="kh-dig">
        <b>О чём спрашивали</b>
        {bars.map((x) => <div key={x.t} className="ar-bar"><span>{x.t === 'rest' ? 'Остальное' : AR_TOPIC[x.t] ?? x.t}</span><i style={{ width: `${Math.round((x.n / max) * 100)}%` }} /><em>{x.n}</em></div>)}
      </div>
      {s.sad > 0 && (
        <div className="kh-dig">
          <b>{pl(s.sad, 'Недоволен', 'Недовольны', 'Недовольны')} {s.sad} {pl(s.sad, 'человек', 'человека', 'человек')}</b>
          {s.why.map((x, i) => <p key={i}>{x.q}{x.note && ` ${x.note}`}</p>)}
          {!s.why.length && <p>В личном разговоре. О чём он, здесь не видно.</p>}
        </div>
      )}
    </>
  );
}

export function AsstReport() {
  const [d, setD] = useState<ArData | null>(null);
  const [err, setErr] = useState('');
  const [per, setPer] = useState<'yday' | 'today' | 'cur'>('yday');
  const [busy, setBusy] = useState(false);
  const load = () => arLoad().then((x) => { setD(x); setErr(x ? '' : 'Только для владельца.'); }).catch(() => setErr('Не загрузилось. Может, ещё не запущен assistants-report.sql.'));
  useEffect(() => { void load(); }, []);
  if (err) return <p className="tiny hk-warn">{err}</p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const w = d.week;
  const answer = async (yes: boolean) => {
    if (!w) return;
    setBusy(true);
    try { await arIdea(w, yes); await load(); } catch { setErr('Не сохранилось, проверь интернет и открой ещё раз.'); }
    setBusy(false);
  };
  const row = (t: string, k: 'n' | 'fresh' | 'acct' | 'nick' | 'bad' | 'sad') => w && <tr key={k}><td>{t}</td><td>{d.since && d.since <= w.prev.to ? w.prev[k] : '–'}</td><td>{w.sum[k]}</td></tr>;
  return (
    <>
      {d.silent && <div className="kh-urg"><b>Срочно</b>Юсуф и Марьям не отвечают людям с {hmAms(d.silent)}.</div>}
      {!d.since && <p className="tiny">Отчёт начнётся, когда придёт первый вопрос. Прошлые разговоры посчитать нельзя: они не хранятся.</p>}
      {d.since && (
        <>
          <div className="hk-tabs">
            {([['yday', 'Вчера'], ['today', 'Сегодня'], ['cur', 'Эта неделя']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={per === k} onClick={() => setPer(k)}>{t}</button>)}
          </div>
          {per === 'yday' && d.since > d.yday.to ? <p className="tiny">Вчера ещё не считали: отчёт идёт с {dm(d.since)}.</p> : <Sum s={d[per]} />}
        </>
      )}
      {d.marks.length > 0 && (
        <>
          <div className="hq-sec"><span>Где не знали ответа</span></div>
          {d.marks.map((m) => (
            <div key={m.id} className="kh-dig ar-q">
              <small>{AR_WHO[m.who]} {m.res === 'wrong' ? f(m.who, 'ответил неточно', 'ответила неточно') : f(m.who, 'не знал ответа', 'не знала ответа')}, {dm(m.day)}</small>
              <b>{m.q}</b>
              {m.note && <p>{m.note}</p>}
              <p className={`ar-st s-${m.st}`}>{AR_ST[m.st]}</p>
            </div>
          ))}
        </>
      )}
      {w && (
        <>
          <div className="hq-sec"><span>Итог недели, {dm(w.sum.from)} – {dm(w.sum.to)}</span></div>
          <div className="kh-dig">
            <table className="ar-t">
              <thead><tr><th /><th>Прошлая</th><th>Эта</th></tr></thead>
              <tbody>{row('Написали', 'n')}{row('Из них новички', 'fresh')}{row('Новые аккаунты', 'acct')}{row('Взяли ник', 'nick')}{row('Не знали ответа', 'bad')}{row('Недовольны', 'sad')}</tbody>
            </table>
          </div>
          {(w.better || w.worse) && (
            <div className="kh-dig">
              {w.better && <><b>Стало лучше</b><p>{w.better}</p></>}
              {w.worse && <><b className="ar-bad">Стало хуже</b><p>{w.worse}</p></>}
            </div>
          )}
          {!w.better && !w.worse && !w.idea && <p className="tiny">Выводов нет: людей пока мало.</p>}
          {w.idea && (
            <div className="kh-dig ar-q">
              <small className="ar-kh"><TeamFace id="khadija" size={22} /> Что предлагаю</small>
              <b>{w.idea}</b>
              {w.why && <p>{w.why}</p>}
              {w.st === '' ? (
                <div className="ar-two">
                  <button type="button" className="pri-btn" disabled={busy} onClick={() => void answer(true)}>Отдать Claude</button>
                  <button type="button" className="ghost-btn" disabled={busy} onClick={() => void answer(false)}>Не надо</button>
                </div>
              ) : <p className={`ar-st ${w.st === 'yes' ? 's-ok' : 's-no'}`}>{w.st === 'yes' ? '✓ Отдано Claude' : 'Не надо'}</p>}
            </div>
          )}
        </>
      )}
      <p className="tiny">Здесь только числа, темы и вопросы о приложении в пересказе. Переписка, имена и личные разговоры в отчёт не попадают. Живой разговор голосом пока не считается.</p>
    </>
  );
}
