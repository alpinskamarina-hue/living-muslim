import { useEffect, useState } from 'react';
import { hmAms } from '../khadija';
import { mtLoad, type MtData, type MtMark, type MtSum } from '../mentorHq';
import { M_KNOW } from '../mentorKnow';
import { MSVC, mName, svcOf } from '../mentorSvc';
import { M_DIRS } from '../mentorDirs';
import { SvcIcon } from './SvcIcon';
import { ExamBlock } from './MentorExam';

// «Штаб» → Наставник → «Работа» (30.12.2026, слова Ильгиза: он в команде, отчитывается Хадидже, Хаким смотрит за техникой, знает лучшее
// в своей области). Numbers only: the talks are not stored.

const pl = (n: number, a: string, b: string, c: string) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; };
const dm = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const ST: Record<MtMark['st'], string> = { new: 'Уйдёт Claude с утренней сводкой', task: 'Claude исправляет', ready: 'Готово, ждёт твоего «Выложить»', live: 'На сайте', no: 'Задача закрыта без изменений' };

function Sum({ s }: { s: MtSum }) {
  if (!s.n) return <p className="tiny">Никто не занимался.</p>;
  const max = Math.max(...s.dirs.map((x) => x.n), 1);
  return (
    <>
      <div className="ar-n">
        <div><b>{s.n}</b>{pl(s.n, 'человек', 'человека', 'человек')}</div>
        <div><b>{s.plans}</b>{pl(s.plans, 'новый план', 'новых плана', 'новых планов')}</div>
        <div><b>{s.q}</b>{pl(s.q, 'ответ', 'ответа', 'ответов')}</div>
        <div><b>{s.bad}</b>{pl(s.bad, 'слабый', 'слабых', 'слабых')}</div>
      </div>
      {s.dirs.length > 0 && <div className="kh-dig"><b>Что выбирают</b>{s.dirs.slice(0, 15).map((x) => <div key={x.d} className="ar-bar"><span>{mName(x.d) || x.d}</span><i style={{ width: `${Math.round((x.n / max) * 100)}%` }} /><em>{x.n}</em></div>)}</div>}
      {(s.danger > 0 || s.sad > 0) && <p className="tiny hk-warn">{[s.danger ? `Опасных ответов: ${s.danger}` : '', s.sad ? `Недовольны: ${s.sad}` : ''].filter(Boolean).join(' · ')}</p>}
    </>
  );
}

export function AdminMentor() {
  const [d, setD] = useState<MtData | null>(null);
  const [err, setErr] = useState('');
  const [per, setPer] = useState<'yday' | 'today' | 'week'>('yday');
  const [deep, setDeep] = useState(false);
  const load = () => mtLoad().then((x) => { setD(x); setErr(x ? '' : 'Только для владельца.'); }).catch(() => setErr('Счёт не загрузился. Может, ещё не запущен mentor.sql.'));
  useEffect(() => { void load(); }, []);
  const p = d?.probe;
  const part = (ok: boolean | undefined, t: string) => <span className={ok ? 'ok' : 'bad'}>{ok ? '✓' : '✕'} {t}</span>;
  return (
    <>
      {err && <p className="tiny hk-warn">{err}</p>}
      {!d && !err && <p className="tiny">Загружаю…</p>}
      {d?.silent && <div className="kh-urg"><b>Срочно</b>Наставник не отвечает людям с {hmAms(d.silent)}.</div>}
      {d && <ExamBlock d={d} reload={() => { void load(); }} onView={setDeep} />}
      {deep ? null : <>
      {d && (
        <>
          <div className="kh-dig amt-tech">
            <b>Техника: смотрит Хаким</b>
            {p?.at && p.ok !== undefined && p.ok !== null ? <><p>{part(p.plan, 'составляет план')}{part(p.chat, 'отвечает')}{part(p.push, 'шлёт напоминания')}</p><small>Проверено {dm(p.at.slice(0, 10))} в {hmAms(p.at)}. Проверка три раза в день.</small></> : <small>Первая проверка пройдёт в 05:50, 13:50 или 21:50 по Амстердаму.</small>}
          </div>
          {!d.since ? <p className="tiny">Счёт начнётся с первого человека, который составит план.</p> : (
            <>
              <div className="hk-tabs">{([['yday', 'Вчера'], ['today', 'Сегодня'], ['week', '7 дней']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={per === k} onClick={() => setPer(k)}>{t}</button>)}</div>
              <Sum s={d[per]} />
            </>
          )}
          {d.marks.length > 0 && <>
            <div className="hq-sec"><span>Где ответил слабо</span></div>
            {d.marks.map((m) => <div key={m.id} className="kh-dig ar-q"><small>{m.res === 'wrong' ? 'неверно' : 'общие слова'}, {dm(m.day)}</small><b>{m.q}</b>{m.note && <p>{m.note}</p>}<p className={`ar-st s-${m.st}`}>{ST[m.st]}</p></div>)}
          </>}
        </>
      )}
      <div className="hq-sec"><span>Что он изучил</span></div>
      <p className="tiny">По каждому направлению у него своя папка знаний. Человек выбрал «Питание», и Наставник работает по папке питания. Новое добавляй во вкладке «Обучение»: книга, ссылка или пример.</p>
      {MSVC.filter((x) => !M_DIRS[x.id]?.legacy).map((x) => (
        <details key={x.id} className="kh-dig amt-know">
          <summary><SvcIcon k={svcOf(x.id)?.ic ?? ''} size={30} /><b>{x.name}</b></summary>
          <p>{M_KNOW[x.id]?.src.join('; ')}</p>
        </details>
      ))}
      <p className="tiny">Общее для всех: {M_KNOW._all.src.join('; ')}.</p>
      <p className="tiny">Разговоры людей не хранятся: здесь только числа и пересказ вопросов о приложении, где ответ был слабым.</p>
      </>}
    </>
  );
}
