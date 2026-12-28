import { AskBlock } from './TaskAsk';
import { ownDone, tkAsking, tkFromFace } from '../teamTasks';
import { humOf } from '../plainRules.js';
import { agentOf, type AgentId } from '../hq';
import { rashidAccept } from '../rashidAccept';
import { TaskAnswer } from './RashidInbox';
import { RS_ST, RS_TO, RS_WHERE, rsFrom, rashidCfgSet, rsPropsNew, rsReviews, rsTasksAnswer, rsTasksFor, rsTasksNew, rsTasksPatch, type RashidState, type RsCfg, type RsProp, type RsTask, type RsTo } from '../rashid';
export const uid = () => Math.random().toString(36).slice(2, 9);

export function ToChip({ to }: { to: RsTo }) {
  return <span className={`rsd-to t-${to}`}>{to === 'blog' ? '📝 ' : ''}{RS_TO[to] ?? to}</span>;
}

export function PropCard({ p, cfg, set }: { p: RsProp; cfg: RsCfg; set: (c: RsCfg) => Promise<void> }) {
  return (
    <div className="rsd-adv rsd-prop">
      <p><b>{p.t}</b></p>
      {p.why && <small>{p.why}</small>}
      <div className="kt-acts">
        <button type="button" className="p" onClick={() => set({ rules: [...(cfg.rules || []), { id: uid(), t: p.t, on: true, at: new Date().toISOString(), from: p.id }].slice(-30) })}>Включить</button>
        <button type="button" onClick={() => set({ props_no: [...(cfg.props_no || []), p.id].slice(-30) })}>Нет</button>
      </div>
    </div>
  );
}

const WHERE = RS_WHERE;

function Flow({ st }: { st: RsTask['st'] }) {
  const n = st === 'ok' ? 0 : st === 'took' ? 1 : st === 'done' ? 2 : -1;
  if (n < 0) return null;
  return <div className="rsd-flow">{['Ждёт', 'Взял', 'Сделано'].map((x, i) => <span key={x} className={i <= n ? 'on' : ''}>{x}</span>)}</div>;
}

function TaskRow({ x, set }: { x: RsTask; set: (id: string, p: Partial<RsTask>) => void }) {
  return (
    <div className={`rsd-task rsd-ts-${x.st}`}>
      <p><ToChip to={x.to} /> <span className={`rsd-st rsd-s-${x.st}`}>{RS_ST[x.st]}</span>{x.from && (x.from.endsWith(':auto') || x.from.startsWith('chat:')) ? <small> · дал: {rsFrom(x.from)}</small> : null}</p>
      <p className="rsd-tt">{x.t}</p>
      {x.why && <small>Зачем: {x.why}</small>}
      {x.st !== 'new' && <Flow st={x.st} />}
      {(x.st === 'ok' || x.st === 'took') && <small className="rsd-where">Где: {WHERE[x.to]}.{x.by ? ` ${x.by}.` : ''}</small>}
      {x.ans ? <TaskAnswer x={x} /> : x.res && <small className="rsd-where">Итог: {x.res}</small>}
      <div className="kt-acts">
        {x.st === 'new' && <><button type="button" className="p" onClick={() => set(x.id, { st: 'ok' })}>Отправить: {RS_TO[x.to] ?? x.to}</button><button type="button" onClick={() => set(x.id, { st: 'no' })}>Не надо</button></>}
        {(x.st === 'ok' || x.st === 'took') && <><button type="button" className="p" onClick={() => set(x.id, { st: 'done', by: 'отметил ты' })}>Сделано ✓</button><button type="button" onClick={() => set(x.id, { st: 'no' })}>Отменить</button></>}
        {(x.st === 'done' || x.st === 'no') && <button type="button" className="link-btn" onClick={() => set(x.id, { st: x.st === 'no' ? 'new' : 'ok', res: '' })}>Вернуть</button>}
      </div>
    </div>
  );
}

/** The tasks for the team; also the «Решить» card of his drafts. */
export function RashidTasks({ s, reload, only }: { s: RashidState; reload: () => void; only?: 'new' }) {
  const all = s.tasks?.list || [];
  const list = all.filter((x) => (only ? x.st === only : true));
  // «Отправить»: the one it is for answers by itself right after (api/_task_run.js, 08.12.2026).
  const set = async (id: string, p: Partial<RsTask>) => { try { const l = await rsTasksPatch({ [id]: p }); if (p.st === 'ok') rsTasksAnswer(l.filter((y) => y.id === id && !y.ans), reload); } catch { alert('Не сохранилось.'); } reload(); };
  const fresh = list.filter((x) => x.st === 'new');
  const sendAll = async () => { try { const l = await rsTasksPatch(Object.fromEntries(fresh.map((x) => [x.id, { st: 'ok' as const }]))); rsTasksAnswer(l.filter((y) => fresh.some((f) => f.id === y.id)), reload); } catch { alert('Не сохранилось.'); } reload(); };
  const open = all.filter((x) => x.st === 'ok' || x.st === 'took').length;
  const done = all.filter((x) => x.st === 'done' && x.done && Date.now() - Date.parse(x.done) < 7 * 86400000).length;
  return (
    <div className="rsd-tasks">
      {!only && (open + done > 0) && <p className="tiny">В работе {open}, сделано за неделю {done}.</p>}
      {fresh.length > 0 && <button type="button" className="pri-btn big-btn rsd-btn" onClick={sendAll}>Отправить всем ({fresh.length})</button>}
      {list.map((x) => <TaskRow key={x.id} x={x} set={set} />)}
    </div>
  );
}

/** «Подробнее» of his own card: what is done already and the assistant's text as it was (28.12.2026, clear-cards). */
function PlainBody({ x, by }: { x: RsTask; by: string }) {
  const h = humOf(x);
  return <>
    {(h?.done?.length ?? 0) > 0 && <ul className="need-ok">{h!.done!.map((t) => <li key={t}>{t}</li>)}</ul>}
    <div className="need-orig"><b>Как написал {by}</b>{x.t}{x.why && <small>Зачем: {x.why}</small>}</div>
  </>;
}

// ===== «Решить» =====
export interface RsCard { key: string; /** whose card it is in «Решить» (23.12.2026: not everything is Рашид's) */ agent?: AgentId; tag: [string, string]; rank: number; node: JSX.Element }
const CARD_OF: readonly string[] = ['khadija', 'hakim', 'katiba', 'amin', 'muhtasib', 'khazin', 'khabar', 'bashir', 'safir', 'kutubi', 'muallim', 'rashid'];
/** The assistant whose card a task is; the blog authors have no room, Катиба brings their articles. */
const cardOf = (id: string): AgentId => (id === 'blog' ? 'katiba' : CARD_OF.includes(id) ? id as AgentId : 'rashid');
/** What of Рашид waits for the owner: the weekly steps to confirm, his skill proposals. */
export function rashidCards(s: RashidState | null, reload: () => void): RsCard[] {
  const asks = (s?.tasks?.list || []).filter((x) => tkAsking(x) && x.ask?.kind !== 'due'); // a late task is Хадиджа's to decide (26.12.2026, api/_task_check.js)
  const out: RsCard[] = [];
  // «Ждёт тебя» (14.12.2026): questions of Claude on the team's tasks, on top of «Решить», whether Рашид is hired or not.
  for (const x of asks) out.push({ key: `rs-q-${x.id}`, agent: cardOf(x.to), tag: [`${RS_TO[x.to] ?? x.to} · вопрос от ${x.ask?.by || 'Claude'}`, 'look'], rank: 3, node: (
    <div className="rsd-task">
      <p className="rsd-tt">{x.t}</p>
      <AskBlock x={x} reload={reload} />
    </div>) });
  if (!s?.cfg?.hired) return out;
  if (rsTasksNew(s).length) out.push({ key: 'rs-tasks', tag: ['задачи команде', 'look'], rank: 5, node: <><p className="tiny">{s.weeks[0]?.v?.head}</p><RashidTasks s={s} reload={reload} only="new" /></> });
  const set = async (id: string, p: Partial<RsTask>) => { try { await rsTasksPatch({ [id]: p }); } catch { alert('Не сохранилось.'); } reload(); };
  // Tasks for the owner himself: «Сделал / Позже / Не нужно».
  for (const x of rsTasksFor(s, 'owner')) out.push({ key: `rs-o-${x.id}`, agent: cardOf(tkFromFace(x.from) ?? 'khadija'), tag: ['просит тебя', 'look'], rank: 6, node: (
    <div className="rsd-task">
      <PlainBody x={x} by={agentOf(cardOf(tkFromFace(x.from) ?? 'khadija')).name} />
      <div className="kt-acts">
        <button type="button" className="p" onClick={() => void rsTasksPatch(ownDone(x)).catch(() => alert('Не сохранилось.')).then(reload)}>Сделал</button>
        <button type="button" onClick={() => set(x.id, { later: new Date(Date.now() + 86400000).toISOString() })}>Позже</button>
        <button type="button" onClick={() => set(x.id, { st: 'no', by: 'ты: не нужно' })}>Не нужно</button>
      </div>
    </div>) });
  // New rules for Хабар and Башир: they work only after «Принять». Only his own tasks: advice of one assistant to another
  // Хадиджа takes into account once by herself (26.12.2026), «Сделать правилом» is in «Хадиджа решила сама».
  for (const to of ['khabar', 'bashir'] as const) for (const x of rsTasksFor(s, to).filter((y) => tkFromFace(y.from) === null)) out.push({ key: `rs-a-${x.id}`, agent: to, tag: [`правило: ${RS_TO[to]}`, 'idea'], rank: 7, node: (
    <div className="rsd-task">
      <p className="rsd-tt">{x.t}</p>
      {x.why && <small>Зачем: {x.why}</small>}
      <small className="rsd-where">После «Принять» {RS_TO[to]} делает так всегда (правило в его «{to === 'khabar' ? 'Навыки' : 'Голос'}»).</small>
      <div className="kt-acts">
        <button type="button" className="p" onClick={async () => { try { await rashidAccept(to, x.t); } catch { alert('Не сохранилось.'); return; } await set(x.id, { st: 'done', by: 'ты принял, работает всегда', res: 'принято в навыки' }); }}>Принять</button>
        <button type="button" onClick={() => set(x.id, { st: 'no', by: 'ты отклонил' })}>Отклонить</button>
      </div>
    </div>) });
  for (const p of rsPropsNew(s)) out.push({ key: `rs-${p.id}`, tag: ['новый навык', 'idea'], rank: 7, node: <PropCard p={p} cfg={s.cfg} set={async (c) => { try { await rashidCfgSet(c); } catch { alert('Не сохранилось.'); } reload(); }} /> });
  return out;
}
/** What he did by himself, for «Сделали сами». */
export function rashidDone(s: RashidState | null): string[] {
  if (!s?.cfg?.hired) return [];
  const out: string[] = [];
  const day = Date.now() - 86400000;
  const yes = (s.urls.fresh || []).filter((u) => u.google === 'yes' && u.checked && Date.parse(u.checked) > day).length;
  if (yes) out.push(`Рашид: в Google новых страниц ${yes}`);
  const rev = rsReviews(s).filter((r) => Date.parse(r.at) > day).length;
  if (rev) out.push(`Рашид проверил статей: ${rev}`);
  return out;
}
