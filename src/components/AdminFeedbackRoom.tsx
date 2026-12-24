// AdminFeedback: the room itself, downloaded only when it is opened (14.12.2026, faster «Штаб»).
// The cards for «Решить» and the shared parts stay in ./AdminFeedback.tsx.
import { useEffect, useState } from 'react';
import { type FbAdmin, type FbMark, fbAdmin, fbMarks } from '../feedback';
import { AdminCamps, AdminStuck } from './AdminNudges';
import { rashidLoad, type RsTask } from '../rashid';
import { nudgeAdmin } from '../steps';
import { AgentAsk } from './AgentAsk';
import { FbCard } from './AdminFeedback';

const MOOD: [string, string][] = [['good', '😊 Всё нравится'], ['small', '🙂 Есть мелочи'], ['bug', '😕 Не работает'], ['idea', '💡 Есть идея']];
type Filter = 'all' | 'bug' | 'question' | 'idea' | 'done';

/** The room of «Обращения»: «Застряли» (07.12.2026), all messages, «Кампании» of the assistants. */
export function AdminFeedback() {
  const [v, setV] = useState<'stuck' | 'all' | 'camps' | 'ask'>(() => { try { return (sessionStorage.getItem('lm.fbView') as 'stuck' | 'all' | 'camps' | 'ask') || 'stuck'; } catch { return 'stuck'; } });
  const pick = (x: typeof v) => { setV(x); try { sessionStorage.setItem('lm.fbView', x); } catch { /* */ } };
  return (
    <>
      <div className="seg adm-fb-f adm-nd-tabs">
        {([['stuck', 'Застряли'], ['all', 'Все обращения'], ['ask', 'Спросить'], ['camps', 'Кампании']] as [typeof v, string][]).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={v === k} onClick={() => pick(k)}>{t}</button>
        ))}
      </div>
      {v === 'ask' ? <AgentAsk agent="fb" /> : v === 'stuck' ? <AdminStuck onAll={() => pick('all')} /> : v === 'camps' ? <AdminCamps /> : <AdminFbAll />}
    </>
  );
}

function AdminFbAll() {
  const [d, setD] = useState<FbAdmin | null | 'err'>(null);
  const [f, setF] = useState<Filter>('all');
  const [days, setDays] = useState(30);
  const [ans, setAns] = useState<Record<string, string>>({});
  const [tasks, setTasks] = useState<RsTask[]>();
  const [marks, setMarks] = useState<Record<string, FbMark>>({});
  const load = () => { void fbMarks(days).then(setMarks); void rashidLoad(1).then((s) => { if (s) setTasks(s.tasks?.list || []); }).catch(() => {}); void nudgeAdmin().then((x) => setAns(x?.answers ?? {})).catch(() => {}); return fbAdmin(days).then((x) => setD(x ?? 'err')).catch(() => setD('err')); };
  useEffect(() => { void load(); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps
  if (d === null) return <p className="page-sub">Загружаю…</p>;
  if (d === 'err') return <p className="page-sub">Не загрузилось. Проверь, что feedback.sql запущен и ты вошёл почтой владельца.</p>;
  const list = d.items.filter((x) => (f === 'all' ? x.status !== 'closed' : f === 'done' ? x.status === 'done' || x.status === 'closed' : x.kind === f && x.status !== 'done' && x.status !== 'closed'));
  const moods = MOOD.map(([k, t]) => [t, d.moods[k] || 0] as const);
  const asked = moods.reduce((s, [, n]) => s + n, 0);
  return (
    <div className="adm-fb">
      <section className="adm-box">
        <h3>Обращения · {d.counts.new} новых</h3>
        <p className="tiny">Люди пишут своему помощнику, а он передаёт сюда. Идеи не будят пушем: Хаким собирает их в утреннюю сводку. «Сделать» отдаёт идею Claude: он пришлёт тестовую ссылку, а после «Выложить» человек узнает, что его идея в приложении. Пуш придёт, только если одна и та же проблема у 3 и больше человек за 3 часа.</p>
        <div className="adm-fb-moods">
          <small>Ответы на «Всё ли получается?» за {days} дн. ({asked}):</small>
          {moods.map(([t, n]) => <span key={t}>{t} <b>{n}</b></span>)}
        </div>
        <div className="seg adm-fb-f">
          {([['all', 'Все'], ['bug', `🐞 Баги ${d.counts.bug}`], ['question', `❓ Вопросы ${d.counts.question}`], ['idea', `💡 Идеи ${d.counts.idea}`], ['done', 'Готово']] as [Filter, string][]).map(([k, t]) => (
            <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{t}</button>
          ))}
        </div>
        <label className="tiny adm-fb-days">За <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90, 180].map((n) => <option key={n} value={n}>{n} дней</option>)}</select></label>
      </section>
      {!list.length && <p className="page-sub">{f === 'all' ? 'Пока никто ничего не передал. Как только кто-то напишет помощнику, это появится здесь.' : 'Здесь пусто.'}</p>}
      {list.map((x) => <FbCard key={x.id} x={x} onChange={load} answered={ans[String(x.id)]} tasks={tasks} mark={marks[String(x.id)]} />)}
    </div>
  );
}
