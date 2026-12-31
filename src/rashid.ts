// «Рашид · SEO и GEO» (07.12.2026, mockup /mnt/project-files/rashid approved): data of «Штаб» → Рашид
// (supabase/rashid.sql) and his server actions (api/ask.js op 'rashid' → api/_rashid.js).
// He finds, explains and proposes; he never changes the site, the base or an article himself.
import { FB_FROM, fbTaskNew, fbTaskOf } from './fbTaskRules.js';
import { type FbItem, secName } from './feedback';
import { accessToken } from './auth';
import type { RsTrack } from './rashidBase';
import type { TaskStep } from './hands';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type RsTo = 'hakim' | 'rashid' | 'blog' | 'khabar' | 'bashir' | 'katiba' | 'muhtasib' | 'amin' | 'khazin' | 'safir' | 'kutubi' | 'muallim' | 'owner';
export const RS_TO: Record<RsTo, string> = { hakim: 'Хаким', rashid: 'Рашид', blog: 'SEO Geo', khabar: 'Хабар', bashir: 'Башир', katiba: 'Катиба', muhtasib: 'Мухтасиб', amin: 'Амин', khazin: 'Хазин', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', owner: 'Ты' };
/** «ушло Хакиму», «ушло Катибе». */
export const RS_DAT: Record<RsTo, string> = { hakim: 'Хакиму', rashid: 'Рашиду', blog: 'авторам «SEO Geo»', khabar: 'Хабару', bashir: 'Баширу', katiba: 'Катибе', muhtasib: 'Мухтасибу', amin: 'Амину', khazin: 'Хазину', safir: 'Сафиру', kutubi: 'Кутуби', muallim: 'Муаллиму', owner: 'тебе в «Решить»' };
/** «Задача для Хакима». */
export const RS_GEN: Record<RsTo, string> = { hakim: 'Хакима', rashid: 'Рашида', blog: 'авторов «SEO Geo»', khabar: 'Хабара', bashir: 'Башира', katiba: 'Катибы', muhtasib: 'Мухтасиба', amin: 'Амина', khazin: 'Хазина', safir: 'Сафира', kutubi: 'Кутуби', muallim: 'Муаллима', owner: 'тебя' };
/** Where the one it is for sees a task. */
export const RS_WHERE: Record<RsTo, string> = {
  hakim: 'в комнате Хакима; он сам проверит и ответит, а если нужен код, отдаст Claude в ближайший разбор (утром или вечером)',
  rashid: 'у Рашида во вкладке «Сегодня»; страницу он сам проверит в Google и закроет задачу',
  blog: 'в файле для авторов «SEO Geo» (раз в 20 минут), как замечания к статьям',
  khabar: 'у Хабара в «Навыки», ждёт твоего «Принять»',
  bashir: 'у Башира в «Голос», ждёт твоего «Принять»',
  katiba: 'у Катибы наверху комнаты; если нужен код, она передаст Хакиму',
  muhtasib: 'у Мухтасиба в «Правила», ждёт твоего «Принять»',
  amin: 'у Амина наверху «Почты»; он сам ответит',
  khazin: 'у Хазина наверху комнаты; он сам проверит и ответит',
  safir: 'у Сафира наверху комнаты; он сам ответит, пост выйдет по твоему «Опубликовать»',
  kutubi: 'у Кутуби наверху комнаты; он сам ответит',
  muallim: 'у Муаллима наверху комнаты; он сам ответит',
  owner: 'у тебя в «Решить»',
};
const AG_GEN: Record<string, string> = { hakim: 'Хакимом', rashid: 'Рашидом', khabar: 'Хабаром', bashir: 'Баширом', katiba: 'Катибой', muhtasib: 'Мухтасибом', amin: 'Амином', khazin: 'Хазином', safir: 'Сафиром', kutubi: 'Кутуби', muallim: 'Муаллимом', khadija: 'Хадиджей', fb: '«Обращениями»' };
const AG_FROM: Record<string, string> = { hakim: 'Хаким', rashid: 'Рашид', amin: 'Амин', fb: 'Обращения', khazin: 'Хазин', khabar: 'Хабар', bashir: 'Башир', katiba: 'Катиба', muhtasib: 'Мухтасиб', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим' };
const AG_REST: Record<string, string> = { hakim: 'Хакима', rashid: 'Рашида', amin: 'Амина', khazin: 'Хазина', khabar: 'Хабара', bashir: 'Башира', katiba: 'Катибы', muhtasib: 'Мухтасиба', safir: 'Сафира', kutubi: 'Кутуби', muallim: 'Муаллима', blog: 'авторов блога' };
/** Who gave a task: «Рашид», «Хаким сам», «ты, в чате с Хабаром». */
export function rsFrom(from?: string) {
  const f = String(from || '');
  if (f.endsWith(':auto')) return `${AG_FROM[f.slice(0, -5)] ?? f.slice(0, -5)} сам`;
  if (f.endsWith(':code')) return `${AG_FROM[f.slice(0, -5)] ?? f.slice(0, -5)}: нужен код`;
  if (f === 'amin:mail') return 'Амин: письмо по твоему каналу';
  if (f.endsWith(':note')) return `подсказка от ${AG_FROM[f.slice(0, -5)] ?? f.slice(0, -5)}`;
  if (f.endsWith(':rest')) return `остаток от ${AG_REST[f.slice(0, -5)] ?? f.slice(0, -5)}`;
  if (f.startsWith('chat:')) return `ты, в чате с ${AG_GEN[f.slice(5)] ?? f.slice(5)}`;
  if (f === 'board') return 'ты, с доски задач';
  if (f === 'mine') return 'ты, из «Моих задач»';
  if (f === 'strategy') return 'ты, из «Стратегии»';
  if (f === FB_FROM) return 'ты, из «Обращений»';
  if (f === 'kh:mentor') return 'Хадиджа, ответы Наставника';
  if (f === 'kh:asst') return 'Хадиджа, ответы Юсуфа и Марьям';
  if (f === 'kh:week') return 'ты, из итога недели Юсуфа и Марьям';
  if (f === 'stale') return 'ты, из «Старых заготовок»';
  return 'Рашид';
}
export type RsSec = 'news' | 'blog' | 'cities' | 'quran' | 'pages';

export interface RsRule { id: string; t: string; on?: boolean; at: string; from?: string }
export interface RsProp { id: string; t: string; why: string; /** the same as a short plain question to him (28.12.2026) */ q?: string; at: string }
export interface RsCfg {
  hired?: boolean; off?: boolean; limit?: number; treg?: number;
  rules?: RsRule[]; props?: RsProp[]; props_no?: string[]; base_off?: Record<string, boolean>;
  qs?: string[]; track?: RsTrack[]; engines_off?: Record<string, boolean>;
}
export interface RsQuery { q: string; clicks: number; impr: number; pos: number; was: number | null }
export interface RsGsc {
  until: string; week: { clicks: number; impr: number; from: string }; prev: { clicks: number; impr: number };
  spark: { d: string; impr: number; clicks: number }[]; pages: number; pages_by: Partial<Record<RsSec, number>>;
  queries: RsQuery[]; near: RsQuery[]; countries: { c: string; impr: number; clicks: number }[];
}
export interface RsBing {
  at: string; until: string; week: { clicks: number; impr: number }; prev: { clicks: number; impr: number };
  spark: { d: string; clicks: number; impr: number }[]; queries: { q: string; clicks: number; impr: number; pos: number }[];
  near: { q: string; clicks: number; impr: number; pos: number }[]; pages: { url: string; clicks: number; impr: number }[]; pages_n: number;
  index: number | null; crawl7: number; issues: { url: string; code: number; issues: string[] }[]; errors: string[];
}
export interface RsYandex {
  at: string; searchable?: number; excluded?: number; sqi?: number | null; problems?: { code: string; severity: string }[];
  sitemaps?: { url: string; st: string; why?: string }[]; sent: string[]; quota?: { daily: number; left: number }; errors: string[];
}
export interface RsAdvice { t: string; why: string; to: RsTo; url: string }
export interface RsDay { at: string; gsc: RsGsc; bing?: RsBing | null; fresh: Partial<Record<RsSec, { n: number; yes: number; no: number; sent: number }>>; stuck: { url: string; note: string }[]; known: number; summary?: string; advice?: RsAdvice[] }
/** new = his draft, waits for the owner's «Отправить»; ok = sent, waits for the one it is for («Ждёт»); took = «Взял»; done; no. */
export type RsTaskSt = 'new' | 'ok' | 'took' | 'done' | 'no';
export interface RsTask { id: string; to: RsTo; t: string; why: string; st: RsTaskSt; at: string; from: string; url?: string; sent?: string; took?: string; done?: string; by?: string; res?: string; later?: string; rem?: string; ans?: string; ans_at?: string; code?: boolean; /** «Стратегия»: the prepared material goes on to Claude by itself */ then?: 'claude'; pr?: RsPr; parent?: string; hakim?: string; dup?: string; /** Сафир's plan item made for this task by himself (10.12.2026) */ item?: number; /** «Хозяева каналов» (14.12.2026): the letter of Амин and its channel */ mail?: number; chan?: string; nudge?: number; /** «Ждёт тебя» (14.12.2026): a question to the owner (Claude or Хаким) and his answer */ ask?: RsAsk; /** «Руки» (20.12.2026): the steps the assistant did itself before answering */ steps?: TaskStep[]; /** «Готово = проверено» (20.12.2026, api/_task_check.js): the date, the check, the deadline ladder */ due?: string; proof?: RsProof; /** what Claude waits for (api/_task_pr.js) */ hold?: string; lad?: number; lad_at?: string; redo?: number; /** «Хадиджа решила сама» (26.12.2026, api/_task_check.js): how many times the date moved, what she decided, «Забрать себе» */ ext?: number; kd?: { k: 'ext' | 'drop' | 'once' | 'give' | 'tidy'; at: string; was?: { st?: RsTaskSt } }; own?: boolean; /** «Понятные карточки» (28.12.2026, api/_plain.js): the words of his card */ hum?: RsHum; /** «Связи» (08.12): the occasion key; шаг 6: what came out of it (Катиба's draft) */ link?: string; made?: { kind: 'draft'; id: number; at: string }; /** «Добавить замечание» (21.12.2026, issue #368): notes of the owner or an assistant to an open task, Claude reads them in the review */ notes?: RsNote[] }
/** The plain words of a card to the owner. of = plainKey of the text they are for; closes = the tasks «Сделал» closes too. */
export interface RsHum { q: string; p: string; no: string; done?: string[]; yes?: string; nope?: string; link?: { t: string; url: string }; first?: 'link' | 'yes' | 'nope'; closes?: string[]; of: string }
export interface RsNote { t: string; by: string; at: string }
export interface RsProof { st: 'wait' | 'ok' | 'fail' | 'part'; note?: string; at: string; n?: number; rest?: string; /** the point of «Стратегия» it finished (api/_task_pr.js) */ pt?: string }
/** A question on a task card (14.12.2026, mockup /mnt/project-files/katiba-news-ask): set by Claude through the hidden
 * line on GitHub (api/_task_pr.js), answered by a button; the answer goes to Claude in the next review (07:37 / 18:07). */
export interface RsAsk { q: string; opts?: string[]; by?: string; /** 'due' = Хадиджа's card about a late task (answered on the card itself) */ kind?: string; src?: number; url?: string; at: string; ans?: string; ans_at?: string; told?: string }
/** Claude's pull request for a task (api/_task_pr.js, 09.12.2026): build → ready («Проверь») → merged → live («На сайте ✓»). */
export interface RsPr { n: number; url: string; br?: string; sha?: string; at?: string; did?: string[]; path?: string; st: 'build' | 'ready' | 'fail' | 'merged' | 'live' | 'closed'; prev?: string; ready_at?: string; ship_at?: string; live_at?: string; note?: string; note_at?: string; note_done?: string; told?: string; ship_by?: string }
export interface RsWeek { at: string; numbers: Record<string, unknown>; head: string; best: string; worst: string; steps: RsTask[]; tasks?: { done: number; ok?: number; total: number; lines: { to: RsTo; t: string; st: RsTaskSt; res: string }[] } }
export interface RsEngineRes { named?: boolean; cited?: boolean; brands?: string[]; hosts?: string[]; said?: string; error?: string }
export interface RsGeoQ { q: string; ru: boolean; at: string; by: Record<string, RsEngineRes>; /** the row with the whole answers (30.12.2026) */ full?: string; ref?: { p: string; src: string } }
/** Real visits from AI assistants in Google Analytics for the 7 days before the round (api/_ai_refs.js, 26.12.2026). */
export interface RsAiRefs { from: string; to: string; total: number; by: Record<string, number>; pages: { p: string; src: string; n: number; noindex?: boolean | 'all' | 'google' }[] }
export interface RsGeo { at: string; total: number; named: number; by_engine: Record<string, { named: number; cited: number; asked: number }>; brands: [string, number][]; res: RsGeoQ[]; refs?: RsAiRefs; summary?: string; actions?: { to: RsTo; t: string }[] }
export interface RsSerpRow { q: string; lang: string; c: string; pos: number | null; url: string | null; top?: string[]; was?: number | null; error?: string }
export interface RsReview { sha: string; lang: string; slug: string; title: string; at: string; score: number; checks: { st: 'ok' | 'warn' | 'bad'; t: string }[]; fixes: string[]; summary: string; facts?: Record<string, unknown> }
export interface RsUrl { url: string; sec: RsSec; first_seen: string; google: '' | 'yes' | 'no' | 'err'; note: string; checked: string | null; sent: string | null }
type Kv<T> = { k: string; v: T; at: string };
export interface RashidState {
  cfg: RsCfg;
  st: {
    last?: string; day?: string; week?: string; spent?: { m: string; ai: number; treg: number };
    sitemap?: { at: string; n: number; fresh: number; seed: boolean }; sitemap_err?: string; day_err?: string; week_err?: string;
    geo?: { on: boolean; week: string; i?: number; res?: RsGeoQ[]; done?: string; extra?: { q: string; p: string; src: string }[]; stop?: string; redo?: boolean };
    yandex?: RsYandex; yandex_err?: string;
  };
  days: Kv<RsDay>[]; weeks: Kv<RsWeek>[]; geo: Kv<RsGeo>[]; serp: Kv<{ at: string; rows: RsSerpRow[] }>[];
  reviews: Record<string, RsReview>; tasks: { list: RsTask[] } | null;
  urls: { known: number; fresh: RsUrl[]; by: Partial<Record<RsSec, { n: number; yes: number; no: number }>> };
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export async function rashidOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; detail?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'rashid', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export const rashidLoad = (days = 8) => rpc<RashidState | null>('lm_rashid_state', { p_days: days });
/** The whole answers to one question of the AI-search check (supabase/rashid-said.sql, 30.12.2026). */
export interface RsSaid { q: string; at: string; by: Record<string, { text: string; urls: string[]; cut?: boolean }> }
export const rashidSaid = (k: string) => rpc<RsSaid | null>('lm_rashid_said', { p_k: k });
export const rashidCfgSet = (c: RsCfg) => rpc<RsCfg>('lm_rashid_cfg_set', { p_cfg: c });
export const rashidKvSet = (k: string, v: unknown) => rpc<unknown>('lm_rashid_kv_set', { p_k: k, p_v: v });

/** His drafts waiting for the owner's «Отправить». */
export const rsTasksNew = (s: RashidState | null) => (s?.cfg?.hired ? (s.tasks?.list || []).filter((x) => x.st === 'new') : []);
/** Skill proposals he made and the owner has not answered. */
export const rsPropsNew = (s: RashidState | null) => {
  if (!s?.cfg?.hired) return [];
  const no = new Set(s.cfg.props_no || []);
  const have = new Set((s.cfg.rules || []).map((r) => r.from));
  return (s.cfg.props || []).filter((p) => !no.has(p.id) && !have.has(p.id));
};
/** Articles he reviewed (newest first). */
export const rsReviews = (s: RashidState | null) => Object.values(s?.reviews || {}).sort((a, b) => b.at.localeCompare(a.at));
/** Sent tasks for one of the team that it has not finished yet («Ждёт» or «Взял»). Not tied to Рашид being hired (09.12.2026). */
export const rsTasksFor = (s: RashidState | null, to: RsTo) => (s?.tasks?.list || []).filter((x) => x.to === to && (x.st === 'ok' || x.st === 'took') && !(x.later && Date.parse(x.later) > Date.now()));
/** Change tasks on the freshest list (the server also writes it: «Взял» at the morning digest, the blog file). */
export async function rsTasksPatch(ch: Record<string, Partial<RsTask>>) {
  const s = await rashidLoad(1);
  const now = new Date().toISOString();
  const patch: Record<string, Record<string, unknown>> = {};
  const list = (s?.tasks?.list || []).map((x) => {
    const p = ch[x.id];
    if (!p) return x;
    const q: Record<string, unknown> = { ...p };
    if (p.st === 'ok' && x.st !== 'ok') q.sent = now;
    if (p.st === 'took' && !x.took) q.took = now;
    if (p.st === 'done') q.done = now;
    patch[x.id] = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v === undefined ? null : v]));
    return { ...x, ...q } as RsTask;
  });
  if (!Object.keys(patch).length) return list;
  // 20.12 (шаг 5, supabase/team-runs.sql): only these fields go, under a lock, with a line in the task's history.
  if (!(await rsTasksDb(patch, []))) await rashidKvSet('tasks', { list });
  return list;
}
let rsNoTable = false;
/** lm_tasks_patch_admin; false when team-runs.sql is not run yet (then the caller writes the whole list as before). */
async function rsTasksDb(patch: Record<string, Record<string, unknown>>, add: RsTask[]): Promise<boolean> {
  if (rsNoTable) return false;
  try {
    const n = await rpc<number | null>('lm_tasks_patch_admin', { p_patch: patch, p_add: add, p_del: [], p_by: 'Ильгиз' });
    return n !== null;
  } catch (e) {
    if (e instanceof Error && e.message === 'nosql') { rsNoTable = true; return false; }
    throw e;
  }
}
/** One task's history for its card («История», шаг 5): who changed what and when, newest first. */
export interface RsLog { at: string; by: string; diff: Record<string, unknown> }
export const rsTaskLog = (id: string) => rpc<RsLog[] | null>('lm_tasks_log_get', { p_id: id }).catch(() => null);
/** The list keeps every open task and the closed ones for 30 days («Сделано» on the board, 08.12.2026), at most 200. */
export const rsTrim = (list: RsTask[]) => list.filter((x) => (x.st !== 'done' && x.st !== 'no') || Date.now() - Date.parse(x.done || x.ans_at || x.at) < 30 * 86400000).slice(0, 200);
/** Add tasks (sent at once: the owner pressed «В задачи» / «Поставить задачи всем»). Returns the added ones. */
export async function rsTasksAdd(xs: { to: RsTo; t: string; why?: string; url?: string }[], from: string): Promise<RsTask[]> {
  const s = await rashidLoad(1);
  const list = s?.tasks?.list || [];
  const now = new Date().toISOString();
  const add = xs.filter((x) => !list.some((y) => y.t === x.t)).map((x, i): RsTask => ({ id: `t${Date.now().toString(36)}${i}`, to: x.to, t: x.t, why: x.why || '', st: 'ok', at: now, sent: now, from, ...(x.url ? { url: x.url } : {}) }));
  if (add.length && !(await rsTasksDb({}, add))) await rashidKvSet('tasks', { list: rsTrim([...add, ...list]) });
  return add;
}
/** «Начать» on a point of «Стратегия» (28.12.2026): one task for each of its people, all at once. `code` = Claude's own part,
 * already given to him (the next hourly review takes it); `then: 'claude'` = the answer goes on to Claude (api/_task_run.js).
 * The same task is opened again, not doubled. */
export interface RsPart { to: RsTo; t: string; why: string; code?: boolean; then?: 'claude' }
export async function rsTasksStart(xs: RsPart[], from: string, by = 'ты нажал «Начать» в «Стратегии»'): Promise<RsTask[]> {
  const s = await rashidLoad(1);
  if (!s) throw new Error('no access');
  const list = s.tasks?.list || [];
  const now = new Date().toISOString();
  const add: RsTask[] = [], patch: Record<string, Record<string, unknown>> = {}, out: RsTask[] = [];
  xs.forEach((x, i) => {
    const p = { to: x.to, t: x.t, why: x.why, from, st: (x.code ? 'took' : 'ok') as RsTaskSt, sent: now, ...(x.code ? { code: true, took: now, by } : {}), ...(x.then ? { then: x.then } : {}) };
    const old = list.find((y) => y.t === x.t && y.to === x.to);
    if (old && (old.st === 'ok' || old.st === 'took')) { out.push(old); return; }
    if (!old) { const y: RsTask = { id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}${i}`, at: now, ...p }; add.push(y); out.push(y); return; }
    const gone = Object.fromEntries(['took', 'done', 'by', 'res', 'ans', 'ans_at', 'code', 'then', 'pr', 'ask', 'proof', 'hold', 'hakim', 'dup', 'steps', 'made', 'due', 'ext', 'lad', 'redo', 'later', 'try_at', 'nudge', 'nudge_at'].map((k) => [k, null]));
    patch[old.id] = { ...gone, ...p };
    out.push({ id: old.id, at: old.at, ...p });
  });
  if ((add.length || Object.keys(patch).length) && !(await rsTasksDb(patch, add))) await rashidKvSet('tasks', { list: rsTrim([...add, ...list.map((y) => (patch[y.id] ? out.find((z) => z.id === y.id)! : y))]) });
  return out;
}
/** «Сделать» on an idea of «Обращения» (24.12.2026): a task for Claude; a second tap finds the first one. */
export async function rsIdeaTask(x: FbItem): Promise<RsTask> {
  const s = await rashidLoad(1);
  if (!s) throw new Error('no access');
  const list = s.tasks?.list || [];
  const have = fbTaskOf(list, x.id);
  if (have) return have;
  const t = fbTaskNew(x, secName(x.sec));
  if (!(await rsTasksDb({}, [t]))) await rashidKvSet('tasks', { list: rsTrim([t, ...list]) });
  return t;
}
// The one a task is for answers it by itself (08.12.2026, api/_task_run.js). Same as ANSWERS / answerable there.
const RS_ANSWERS = new Set<RsTo>(['hakim', 'rashid', 'khazin', 'amin', 'katiba', 'khabar', 'bashir', 'muhtasib', 'safir', 'kutubi', 'muallim']);
export const rsAnswerable = (x: Pick<RsTask, 'to' | 'url'>) => RS_ANSWERS.has(x.to) && !(x.to === 'rashid' && x.url);
export interface RsRun { steps?: TaskStep[]; ans?: string; st?: RsTaskSt; code?: boolean; accept?: boolean; hakim?: string; dup?: string; error?: string; text?: string }
/** Ask the one it is for to answer the task now (with its own data and a fresh check). */
export async function rsTaskRun(id: string, again = false): Promise<RsRun> {
  const t = await accessToken();
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'task', id, again }) });
    return (await r.json().catch(() => ({ error: 'net' }))) as RsRun;
  } catch { return { error: 'net' }; }
}
/** «Выложить» on task cards: merges Claude's pull requests on GitHub (api/_task_pr.js). */
export interface RsShip { ok?: boolean; merged?: number[]; failed?: { n: number; why: string; /** given to Claude (a conflict with the site) */ prep?: boolean }[]; error?: string }
export async function rsTaskShip(prs: number[]): Promise<RsShip> {
  const t = await accessToken();
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'task_ship', prs }) });
    return (await r.json().catch(() => ({ error: 'net' }))) as RsShip;
  } catch { return { error: 'net' }; }
}
/** Шаг 7 (api/_ship.js): «Откатить сайт» / «Оставить» after a bad ship, «Подготовить» / «Закрыть» old pull requests. */
export async function siteShip(act: 'rollback' | 'keep' | 'prep' | 'close' | 'drop', prs?: number[]): Promise<{ ok?: boolean; closed?: number[]; error?: string }> {
  const t = await accessToken();
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'site_ship', act, prs }) });
    return await r.json().catch(() => ({ error: 'net' }));
  } catch { return { error: 'net' }; }
}
/** After «Отправить» of several tasks: each one that can answer does so, one after another, in the background. */
export function rsTasksAnswer(xs: RsTask[], done?: () => void) {
  const q = xs.filter(rsAnswerable);
  if (!q.length) return;
  void (async () => { for (const x of q) await rsTaskRun(x.id); done?.(); })();
}
/** Recently answered tasks of one of the team (closed by its own answer in the last 3 days). */
export const rsTasksAnswered = (s: RashidState | null, to: RsTo) => (s?.tasks?.list || []).filter((x) => x.to === to && x.ans && x.st === 'done' && Date.now() - Date.parse(x.ans_at || x.done || x.at) < 3 * 86400000);
export const RS_ST: Record<RsTaskSt, string> = { new: 'черновик', ok: 'Ждёт', took: 'Взял', done: 'Сделано', no: 'Не надо' };
/** The text a task gets when it is copied for Claude, Хаким or the project «SEO Geo». */
export const rsTaskText = (x: RsTask) => `Задача (дал: ${rsFrom(x.from)}) для ${RS_TO[x.to] ?? x.to}: ${x.t}${x.why ? `\nЗачем: ${x.why}` : ''}`;
/** Search Console no longer accepts the page address in its link (it uses its own code since 12.2026, a raw address gives 404).
 *  So we copy the address, open the site in Search Console and say where to paste it. */
export const SC_HOME = `https://search.google.com/search-console?resource_id=${encodeURIComponent('sc-domain:living-muslim.app')}`;
export const scFull = (url: string) => (url.startsWith('http') ? url : `https://living-muslim.app${url}`);
export function scInspectOpen(url: string) {
  const full = scFull(url);
  window.open(SC_HOME, '_blank', 'noopener');
  const say = (ok: boolean) => {
    const el = document.createElement('div');
    el.textContent = ok
      ? `Адрес скопирован. В Search Console нажми на строку поиска сверху, вставь (Ctrl/Cmd+V), Enter, потом «Запросить индексацию».`
      : `Скопируй адрес: ${full} и вставь его в строку поиска сверху в Search Console.`;
    el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:min(92vw,520px);background:#24384f;color:#fff;padding:12px 16px;border-radius:14px;font:14px/1.4 inherit;z-index:99999;box-shadow:0 8px 24px rgba(0,0,0,.25)';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ok ? 7000 : 15000);
  };
  try { navigator.clipboard.writeText(full).then(() => say(true), () => say(false)); } catch { say(false); }
}
