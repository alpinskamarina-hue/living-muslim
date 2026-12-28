// Tasks from Рашид in the room of the one they are for (07.12.2026, mockup /mnt/project-files/rashid/tasks approved):
// Хаким (comes to Claude in the morning digest too), Хабар («Навыки») and Башир («Голос») with «Принять».
import { TaskSteps } from './HandsCards';
import { hqLoad, hqPeek } from '../hqCache';
import { useEffect, useRef, useState } from 'react';
import { TeamFace } from './TeamFace';
import { RS_DAT, RS_GEN, RS_ST, RS_TO, RS_WHERE, rashidLoad, rsAnswerable, rsFrom, rsTaskRun, rsTasksAdd, rsTasksAnswered, rsTasksFor, rsTasksPatch, type RashidState, type RsRun, type RsTask, type RsTo } from '../rashid';
import { rashidAccept } from '../rashidAccept';
import { PrBlock } from './TeamTasks';
import { tkHours, tkReady, tkShipping } from '../teamTasks';

const ago = (iso?: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `${Math.round(m / 60)} ч назад`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'вчера' : `${d} дн назад`;
};

const faceOf = (from?: string): 'rashid' | 'hakim' | null => (from?.startsWith('chat:') ? null : from?.startsWith('hakim') ? 'hakim' : 'rashid');

const SHE = new Set(['katiba']);
/** «Хаким проверяет…», «Катиба смотрит…». */
const busyText = (to: RsTo) => `${RS_TO[to]} проверяет и отвечает…`;

/** A few lines of an answer: «- » lines as a list, **bold** as is. */
function AnsText({ t }: { t: string }) {
  return <>{t.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i} className={/^\s*[-•]\s/.test(l) ? 'tsa-li' : ''}>{l.replace(/^\s*[-•]\s/, '').replace(/\*\*/g, '')}</p>)}</>;
}

/** The answer of the one a task is for, under the task (08.12.2026: they answer by themselves, api/_task_run.js). */
export function TaskAnswer({ x }: { x: Pick<RsTask, 'to' | 'ans' | 'ans_at' | 'code' | 'st' | 'by'> & { pr?: RsTask['pr']; steps?: RsTask['steps'] } }) {
  if (!x.ans) return null;
  const she = SHE.has(x.to);
  return (
    <div className="tsa">
      <p className="tsa-h"><TeamFace id={x.to} size={22} /> <b>{RS_TO[x.to]} {she ? 'ответила' : 'ответил'}</b>{x.ans_at && <small> · {ago(x.ans_at)}</small>}</p>
      {x.steps?.length ? <><p className="tsa-h"><small>Сделал{SHE.has(x.to) ? 'а' : ''} сам{SHE.has(x.to) ? 'а' : ''} шагами:</small></p><TaskSteps steps={x.steps} /></> : null}
      <AnsText t={x.ans} />
      {x.code && x.pr && x.pr.st !== 'closed' && <small className="tsa-code">{x.pr.st === 'live' ? 'Claude сделал, уже на сайте ✓' : x.pr.st === 'merged' ? 'Claude сделал, выкладывается на сайт' : x.pr.st === 'ready' ? 'Claude сделал: тестовая ссылка и «Выложить» в карточке задачи' : 'Claude сделал, тестовая ссылка собирается'}.</small>}
      {x.code && (!x.pr || x.pr.st === 'closed') && <small className="tsa-code">Нужна правка кода: {she ? 'передала' : 'передал'} Claude в ближайшую проверку (каждый час, {tkHours()}). Пришлёт тестовую ссылку.</small>}
      {!x.code && x.st === 'took' && x.by && <small className="tsa-code">{x.by}.</small>}
    </div>
  );
}

/** A task an assistant prepared in «Спросить» at the owner's word: it goes only after «Поставить», and the one it
 * is for answers it right here (08.12.2026). */
export function TaskOffer({ task, from }: { task: { to: string; t: string }; from: string }) {
  const [st, setSt] = useState<'' | 'sent' | 'no' | 'dup' | 'busy'>('');
  const [run, setRun] = useState<(RsRun & { id: string }) | null>(null);
  const to = task.to as RsTo;
  if (!RS_TO[to]) return null;
  if (st === 'no') return <p className="her bs-mem">Задачу не ставлю.</p>;
  const put = async () => {
    let added: RsTask[] = [];
    try { added = await rsTasksAdd([{ to, t: task.t, why: 'ты попросил в чате' }], from); } catch { alert('Не сохранилось. Проверь, что Рашид нанят: задачи живут у него.'); return; }
    if (!added.length) { setSt('dup'); return; }
    const x = added[0];
    if (!rsAnswerable(x)) { setSt('sent'); return; }
    setSt('busy');
    const r = await rsTaskRun(x.id);
    setRun({ ...r, id: x.id });
    setSt('sent');
  };
  if (st === 'busy') return <p className="her bs-mem tsa-busy"><TeamFace id={to} size={20} /> ✓ Ушло {RS_DAT[to]}. {busyText(to)}</p>;
  if (st === 'sent' && run?.ans) return (
    <div className="rsd-offer-done">
      <p className="her bs-mem">✓ Задача у {RS_GEN[to]}.</p>
      <TaskAnswer x={{ to, ans: run.ans, steps: run.steps, ans_at: new Date().toISOString(), code: run.code, st: run.st || 'done', by: run.accept ? 'ответил, ждёт твоего «Принять»' : '' }} />
    </div>
  );
  if (st === 'sent' && run?.error) return <p className="her bs-mem">✓ Ушло {RS_DAT[to]}. {run.error === 'paused' ? run.text : `Сразу ответить не получилось: ответит по кнопке «Ответить сейчас» ${RS_WHERE[to].replace(/;.*$/, '')}.`}</p>;
  if (st) return <p className="her bs-mem">{st === 'dup' ? `Такая задача у ${RS_GEN[to]} уже есть.` : `✓ Ушло ${RS_DAT[to]}. Видно ${RS_WHERE[to]}.`}</p>;
  return (
    <div className="rsd-mem rsd-offer">
      <span>Задача для {RS_GEN[to]}: «{task.t}»</span>
      <span className="kt-acts">
        <button type="button" className="ghost-btn" onClick={() => void put()}>Поставить</button>
        <button type="button" className="link-btn" onClick={() => setSt('no')}>Не надо</button>
      </span>
    </div>
  );
}

/** Tasks inside the room of the one they are for. accept = «Принять» (Хабар, Башир, Мухтасиб). Since 08.12.2026 the
 * one it is for answers a task by itself: right after «Поставить», or here (once by itself, then «Ответить сейчас»). */
export function RashidInbox({ to, accept, note, onAccept }: { to: RsTo; accept?: boolean; note?: string; onAccept?: () => void }) {
  const [s, setS] = useState<RashidState | null>(() => hqPeek<RashidState>('rashid'));
  const fresh = useRef(false); // the first look is the copy «Штаб» holds: nothing is asked by itself from it
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(false);
  const tried = useRef(new Set<string>());
  const load = (force = true) => hqLoad('rashid', () => rashidLoad(8), force).then((x) => { fresh.current = true; setS(x); }).catch(() => {});
  useEffect(() => { void load(false); }, []);
  const list = rsTasksFor(s, to);
  const answered = rsTasksAnswered(s, to);
  const ask = async (id: string, again = false) => {
    setBusy(id);
    const r = await rsTaskRun(id, again);
    setBusy('');
    if (r.error === 'paused') alert(r.text || 'Помощник на паузе.');
    else if (r.error && r.error !== 'closed') alert('Сейчас не получилось ответить, попробуй ещё раз через минуту.');
    await load();
  };
  // A task that came while the owner was away («Ждёт», no answer yet): the one it is for answers once by itself.
  useEffect(() => {
    if (busy || !fresh.current) return;
    const x = list.find((y) => y.st === 'ok' && !y.ans && rsAnswerable(y) && !tried.current.has(y.id));
    if (!x) return;
    tried.current.add(x.id);
    void ask(x.id);
  }, [s, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list.length && !answered.length) return null;
  const set = async (id: string, p: Partial<RsTask>) => { try { await rsTasksPatch({ [id]: p }); } catch { alert('Не сохранилось.'); } void load(); };
  return (
    <div className="rsd-inbox">
      {list.length > 0 && <div className="hq-sec"><span>Задачи для {RS_GEN[to] ?? to}</span><i>{list.length}</i></div>}
      {list.map((x) => (
        <div key={x.id} className={`rsd-task rsd-ts-${x.st}`}>
          <p>{faceOf(x.from) && <TeamFace id={faceOf(x.from)!} size={20} />} <span className={`rsd-st rsd-s-${tkReady(x) ? 'ok' : x.st}`}>{tkReady(x) ? 'Проверь' : tkShipping(x) ? 'Выкладывается' : RS_ST[x.st]}</span> <small>от: {rsFrom(x.from)} · {ago(x.sent || x.at)}</small></p>
          <p className="rsd-tt">{x.t}</p>
          {x.why && <small>Зачем: {x.why}</small>}
          <PrBlock x={x} reload={() => void load()} />
          {busy === x.id ? <p className="tsa-busy"><TeamFace id={to} size={20} /> {busyText(to)}</p> : x.ans ? <TaskAnswer x={x} /> : x.by && <small className="rsd-where">{x.by}</small>}
          <div className="kt-acts">
            {accept ? <>
              <button type="button" className="p" onClick={async () => { try { await rashidAccept(to, x.t); onAccept?.(); await set(x.id, { st: 'done', by: 'ты принял, работает всегда', res: 'принято в навыки' }); } catch { alert('Не сохранилось.'); } }}>Принять</button>
              <button type="button" onClick={() => set(x.id, { st: 'no', by: 'ты отклонил' })}>Отклонить</button>
            </> : <>
              {x.st === 'ok' && !rsAnswerable(x) && <button type="button" onClick={() => set(x.id, { st: 'took', by: 'взял в работу' })}>Взял</button>}
              {!x.code && !x.pr && <button type="button" className="p" onClick={() => set(x.id, { st: 'done', by: 'отметил ты' })}>Сделано ✓</button>}
            </>}
            {rsAnswerable(x) && !busy && !x.pr && <button type="button" className="link-btn" onClick={() => void ask(x.id, !!x.ans)}>{x.ans ? 'Спросить ещё раз' : 'Ответить сейчас'}</button>}
          </div>
        </div>
      ))}
      {answered.length > 0 && (
        <div className="tsa-done">
          <button type="button" className="link-btn" onClick={() => setOpen(!open)}>{open ? '▾' : '▸'} {RS_TO[to]} {SHE.has(to) ? 'ответила' : 'ответил'} на задачи: {answered.length}</button>
          {open && answered.map((x) => (
            <div key={x.id} className="rsd-task rsd-ts-answered">
              <p><span className="rsd-st rsd-s-done">{RS_ST.done}</span> <small>от: {rsFrom(x.from)} · {ago(x.sent || x.at)}</small></p>
              <p className="rsd-tt">{x.t}</p>
              <TaskAnswer x={x} />
              <div className="kt-acts"><button type="button" className="link-btn" onClick={() => void ask(x.id, true)} disabled={!!busy}>Спросить ещё раз</button></div>
            </div>
          ))}
        </div>
      )}
      {note && list.length > 0 && <p className="tiny">{note}</p>}
    </div>
  );
}
