// «Задачи» of every assistant + the board in «Команда» (08.12.2026, mockup /mnt/project-files/team-tasks approved by
// Ильгиз). No new store: the tasks between the team live in Рашид's list (src/rashid.ts, rashid_kv 'tasks'). Here only
// how to read one task: its column (Ждёт / В работе / Сделано), the line «где сейчас», its path step by step, stuck.
import { RS_GEN, RS_TO, rsAnswerable, rsFrom, type RashidState, type RsTask, type RsTo } from './rashid';

export type TkCol = 'wait' | 'work' | 'done';
export const TK_COL: Record<TkCol, string> = { wait: 'Ждёт', work: 'В работе', done: 'Сделано' };
/** Assistants that tasks can go to, in the order of «Команда». */
export const TK_AGENTS: RsTo[] = ['hakim', 'rashid', 'katiba', 'khazin', 'amin', 'khabar', 'bashir', 'muhtasib', 'safir', 'kutubi', 'muallim'];
const SHE = new Set<string>(['katiba']);
const DAY = 86400000;
/** The same rule as Хадиджа's line (api/_rashid_tasks.js stuckLine): sent or taken more than 3 days ago, not done. */
export const STUCK_DAYS = 3;

/** All tasks (the list lives in Рашид's table, but the board works whether he is hired or not, 09.12.2026). Newest first. */
export const tkAll = (s: RashidState | null): RsTask[] => [...(s?.tasks?.list || [])].sort((a, b) => (b.sent || b.at).localeCompare(a.sent || a.at));
/** A task put off by «Позже» is hidden until then. */
export const tkLater = (x: RsTask) => !!(x.later && Date.parse(x.later) > Date.now());

// ===== Claude's pull request on a task (09.12.2026, mockup /mnt/project-files/task-status) =====
/** Claude made it and the test link works: the owner looks and presses «Выложить» (not after his note). */
export const tkReady = (x: RsTask) => !!x.pr && x.pr.st === 'ready' && !x.pr.note && (x.st === 'ok' || x.st === 'took');
/** Going to the site right now (merged, the site not yet rebuilt). */
export const tkShipping = (x: RsTask) => !!x.pr && x.pr.st === 'merged' && x.st !== 'done' && x.st !== 'no';
/** The task waits for the owner's answer to a question (14.12.2026): gold card «Ждёт тебя» with buttons. */
export const tkAsking = (x: RsTask) => !!x.ask && !x.ask.ans && (x.st === 'ok' || x.st === 'took');
/** The buttons of a question: its own (at most 3) or «Давай / Не надо». */
export const tkAskOpts = (x: RsTask) => (x.ask?.opts?.length ? x.ask.opts.slice(0, 3) : ['Давай', 'Не надо']);
/** An answer that closes the task. */
export const tkAskNo = (a: string) => /^(не надо|нет|не нужно|отмена)$/i.test(a.trim());
export const tkLive = (x: RsTask) => x.pr?.st === 'live';
/** The test page: the preview + the task's page. */
export const tkPrevUrl = (x: RsTask) => (x.pr?.prev ? `${x.pr.prev.replace(/\/$/, '')}${x.pr.path || '/'}` : '');
/** The page on the site. */
export const tkLiveUrl = (x: RsTask) => `https://living-muslim.app${x.pr?.path || x.url || '/'}`;
/** When Claude's review takes a task given to Claude: the first 07:37 or 18:07 Amsterdam after it was given (14.12.2026: twice a day). */
const REVIEWS: [number, number][] = [[7, 37], [18, 7]];
export function tkReviewAt(x: RsTask): { t: string; now: boolean } {
  const from = Date.parse(x.ask?.ans_at || x.ans_at || x.took || x.sent || x.at);
  // hh:mm Amsterdam on the day of `d` (Amsterdam is UTC+1 in winter, UTC+2 in summer)
  const at = (d: number, hh: number, mm: number) => {
    const day = new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
    const want = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    for (const off of [1, 2]) { const t = Date.parse(`${day}T${String(hh - off).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`); if (new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }) === want) return t; }
    return Date.parse(`${day}T${String(hh - 1).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);
  };
  const next = [0, DAY].flatMap((add) => REVIEWS.map(([h, m]) => at(from + add, h, m))).filter((t) => t >= from).sort((p, q) => p - q)[0];
  if (Date.now() >= next) return { t: 'Claude делает · пришлёт тестовую ссылку', now: true };
  const hm = new Date(next).toLocaleTimeString('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
  return { t: `У Claude · возьмёт ${amsDay(next) === amsDay(Date.now()) ? 'сегодня' : 'завтра'} в ${hm}`, now: false };
}

export function tkCol(x: RsTask): TkCol {
  if (x.st === 'done' || x.st === 'no') return 'done';
  if (tkReady(x) || tkAsking(x)) return 'wait';
  if (x.st === 'took') return 'work';
  return 'wait';
}
export const tkAge = (x: RsTask, now = Date.now()) => Math.floor((now - Date.parse(x.sent || x.at)) / DAY);
export const tkStuck = (x: RsTask, now = Date.now()) => (x.st === 'ok' || x.st === 'took') && !tkLater(x) && !tkAsking(x) && tkAge(x, now) >= STUCK_DAYS;
const amsDay = (t: number | string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
const doneAt = (x: RsTask) => x.done || x.ans_at || x.at;
/** Done today (Amsterdam day) — for «Сделано сегодня». */
export const tkDoneToday = (x: RsTask) => tkCol(x) === 'done' && amsDay(doneAt(x)) === amsDay(Date.now());
/** «Сделано» keeps 30 days (older ones are dropped from the list when it is saved). */
export const tkDoneRecent = (x: RsTask) => tkCol(x) === 'done' && Date.now() - Date.parse(doneAt(x)) < 30 * DAY;
/** A task is shown in a column (closed ones only for 30 days, put-off ones not at all). */
export const tkShown = (x: RsTask) => !tkLater(x) && (tkCol(x) !== 'done' || tkDoneRecent(x));

export interface TkCounts { wait: number; work: number; done: number; today: number; stuck: number }
export function tkCounts(xs: RsTask[]): TkCounts {
  const c: TkCounts = { wait: 0, work: 0, done: 0, today: 0, stuck: 0 };
  for (const x of xs) {
    if (!tkShown(x)) continue;
    c[tkCol(x)]++;
    if (tkDoneToday(x)) c.today++;
    if (tkStuck(x)) c.stuck++;
  }
  return c;
}

/** The face of who gave it, when it is one of the team (null = the owner himself). */
export function tkFromFace(from?: string): string | null {
  const f = String(from || '');
  if (f === 'board' || f === 'mine' || f.startsWith('chat:')) return null;
  if (f === 'amin:mail') return 'amin';
  if (f.endsWith(':auto') || f.endsWith(':code') || f.endsWith(':note')) return f.slice(0, -5);
  return 'rashid';
}
export const tkFrom = (from?: string) => (from === 'board' ? 'ты, с доски задач' : from === 'mine' ? 'ты, из «Моих задач»' : rsFrom(from));

const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }) : '');
/** «сегодня 07:12», «вчера 22:10», «6 дек». */
export function tkWhen(iso?: string) {
  if (!iso) return '';
  const t = Date.parse(iso);
  const d = amsDay(t);
  if (d === amsDay(Date.now())) return `сегодня ${hm(iso)}`;
  if (d === amsDay(Date.now() - DAY)) return `вчера ${hm(iso)}`;
  return new Date(t).toLocaleDateString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short' }).replace('.', '');
}
/** How long a task has been waiting: «9 ч», «4 дн». */
export function tkFor(x: RsTask) {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(x.sent || x.at)) / 60000));
  return m < 60 ? `${m} мин` : m < 1440 ? `${Math.round(m / 60)} ч` : `${Math.floor(m / 1440)} дн`;
}

const ACCEPTS = new Set<string>(['khabar', 'bashir', 'muhtasib']);
/** «Где сейчас»: one line and its tone (ok = green, me = waits for the owner, bad = stuck, gray = closed). */
export type TkTone = 'ok' | 'me' | 'bad' | 'gray';
export function tkWhere(x: RsTask): { t: string; tone: TkTone } {
  const n = RS_TO[x.to] ?? x.to;
  const she = SHE.has(x.to);
  const tone = (t: TkTone): TkTone => (tkStuck(x) ? 'bad' : t);
  if (x.st === 'no') return { t: `Не надо${x.by ? ` · ${x.by}` : ''}`, tone: 'gray' };
  if (x.st === 'done' && tkLive(x)) return { t: `✓ На сайте${x.pr?.live_at ? ` · ${tkWhen(x.pr.live_at)}` : ''}`, tone: 'ok' };
  if (x.st === 'done') return { t: `✓ ${x.res || x.by || 'Сделано'}${x.done ? ` · ${tkWhen(x.done)}` : ''}`, tone: 'ok' };
  if (tkLater(x)) return { t: `Отложено до ${tkWhen(x.later)}`, tone: 'gray' };
  if (x.st === 'new') return { t: '✋ Черновик Рашида: ждёт твоего «Отправить»', tone: 'me' };
  if (x.to === 'owner') return { t: '✋ Ждёт тебя в «Решить»', tone: tone('me') };
  if (tkAsking(x)) return { t: `✋ Ждёт тебя · вопрос от ${x.ask!.by || 'Claude'} · ${tkFor({ ...x, sent: x.ask!.at })}`, tone: 'me' };
  if (x.pr && x.pr.st !== 'closed') {
    if (x.pr.note) return { t: '⏱ У Claude: исправит по твоему замечанию в ближайший разбор', tone: tone('ok') };
    if (x.pr.st === 'ready') return { t: '✋ Ждёт тебя: посмотри и нажми «Выложить»', tone: 'me' };
    if (x.pr.st === 'merged') return { t: '⏱ Выкладывается на сайт · 2–3 минуты', tone: 'ok' };
    if (x.pr.st === 'fail') return { t: '⏱ Тестовая ссылка не собралась · Claude поправит', tone: tone('ok') };
    return { t: '⏱ Claude сделал · тестовая ссылка собирается', tone: 'ok' };
  }
  if (x.code) return { t: `⏱ ${tkReviewAt(x).t}`, tone: tone('ok') };
  if (/Принять/.test(x.by || '') || (ACCEPTS.has(x.to) && !x.ans && !rsAnswerable(x))) return { t: '✋ Ждёт твоего «Принять» в его комнате', tone: tone('me') };
  if (x.to === 'rashid' && x.url) return { t: '⏱ Рашид ждёт Google: проверит страницу и закроет сам', tone: tone('ok') };
  if (x.to === 'blog') return { t: x.st === 'took' ? '⏱ У авторов «SEO Geo»: задачу получили' : '⏱ Уйдёт авторам «SEO Geo» (раз в 20 минут)', tone: tone('ok') };
  if (x.st === 'took') return { t: `⏱ ${x.by ? x.by[0].toUpperCase() + x.by.slice(1) : `${n} ${she ? 'взяла' : 'взял'} в работу`}`, tone: tone('ok') };
  if (rsAnswerable(x)) return { t: `⏱ Ждёт ответа ${RS_GEN[x.to]}: ответит сам или по «Ответить сейчас»`, tone: tone('ok') };
  return { t: `⏱ Ждёт ${RS_GEN[x.to] ?? n}`, tone: tone('ok') };
}

/** Who started it, as the first step of the path. */
function starter(from: string) {
  if (from === 'board') return 'Ты поставил с доски задач';
  if (from === 'mine') return 'Ты отдал из «Моих задач»';
  if (from.startsWith('chat:')) return `Ты поставил ${rsFrom(from).replace(/^ты, /, '')}`;
  if (from.endsWith(':auto')) return `${rsFrom(from).replace(/ сам$/, '')} поставил сам`;
  if (from.endsWith(':code')) return `${rsFrom(from).replace(/: нужен код$/, '')} передал Хакиму: нужен код`;
  return 'Рашид поставил';
}

/** The path of a task, step by step: what happened (done), where it is now (now) and what comes next (next). */
export interface TkStep { t: string; sub?: string; at?: string; k: 'done' | 'now' | 'next' }
export function tkPath(x: RsTask): TkStep[] {
  const n = RS_TO[x.to] ?? x.to;
  const she = SHE.has(x.to);
  const out: TkStep[] = [{ t: starter(x.from || ''), sub: x.why ? `Зачем: ${x.why}` : undefined, at: x.at, k: 'done' }];
  if (x.st === 'new') {
    out.push({ t: 'Ждёт твоего «Отправить»', k: 'now' }, { t: `Уйдёт: ${n}`, k: 'next' });
    return out;
  }
  if (x.sent && Math.abs(Date.parse(x.sent) - Date.parse(x.at)) > 60000) out.push({ t: `Ты отправил: ${n}`, at: x.sent, k: 'done' });
  if (x.ans) out.push({ t: `${n} ${she ? 'ответила' : 'ответил'}`, sub: x.st === 'done' ? undefined : x.res || undefined, at: x.ans_at, k: 'done' });
  else if (x.took && x.st !== 'ok') out.push({ t: `${n} ${she ? 'взяла' : 'взял'} в работу`, sub: x.by, at: x.took, k: 'done' });
  if (x.hakim && !x.code) out.push({ t: `${she ? 'Передала' : 'Передал'} Хакиму: нужен код`, sub: 'Хаким решит, отдать ли Claude', at: x.ans_at || x.took, k: 'done' });
  if (x.dup) out.push({ t: 'Хаким: такая задача уже есть', sub: `дубль ${x.dup}`, at: x.done, k: 'done' });
  if (x.code || x.pr) out.push({ t: x.to === 'hakim' ? 'Хаким передал Claude в ближайший разбор' : `${she ? 'Передала' : 'Передал'} Claude в ближайший разбор`, at: x.ans_at || x.took, k: 'done' });
  if (x.ask) out.push({ t: `${x.ask.by || 'Claude'} спросил тебя`, sub: x.ask.q.length > 90 ? `${x.ask.q.slice(0, 88)}…` : x.ask.q, at: x.ask.at, k: 'done' });
  if (x.ask?.ans) out.push({ t: `Ты ответил: «${x.ask.ans.length > 60 ? `${x.ask.ans.slice(0, 58)}…` : x.ask.ans}»`, at: x.ask.ans_at, k: 'done' });
  const pr = x.pr && x.pr.st !== 'closed' ? x.pr : null;
  if (pr) {
    if (pr.ready_at || pr.st !== 'build') out.push({ t: 'Claude сделал, тестовая ссылка', at: pr.ready_at || pr.at, k: 'done' });
    if (pr.note_done) out.push({ t: 'Claude исправил по замечанию', sub: pr.note_done, k: 'done' });
    if (pr.note) out.push({ t: 'Ты вернул с замечанием', sub: pr.note, at: pr.note_at, k: 'done' });
    if (pr.ship_at) out.push({ t: pr.ship_by === 'owner' || !pr.ship_by ? 'Выложено: ты нажал «Выложить»' : 'Выложено', at: pr.ship_at, k: 'done' });
    if (pr.st === 'live') {
      out.push({ t: 'На сайте, проверено', at: pr.live_at, k: 'done' });
      if (x.to === 'hakim' && (x.from || '').startsWith('rashid')) out.push({ t: 'Рашид посмотрит позиции в Google', sub: 'через 3–5 дней, сам', k: 'next' });
      return out;
    }
  }
  if (x.st === 'done') { out.push({ t: 'Сделано', sub: x.res || x.by, at: x.done, k: 'done' }); return out; }
  if (x.st === 'no') { out.push({ t: 'Не надо', sub: x.by, at: x.done, k: 'done' }); return out; }
  out.push({ t: tkWhere(x).t.replace(/^[⏱✋✓]\s*/, ''), sub: 'сейчас', k: 'now' });
  if (pr?.st === 'ready' && !pr.note) out.push({ t: 'На сайте', sub: 'сразу после «Выложить», само', k: 'next' });
  else if (pr?.st === 'merged') out.push({ t: 'На сайте ✓, задача закроется сама', k: 'next' });
  else if (tkAsking(x)) out.push({ t: 'Claude возьмёт в ближайший разбор после ответа', sub: '07:37 или 18:07', k: 'next' }, { t: 'Тестовая ссылка тебе', k: 'next' });
  else if (x.code || pr) {
    out.push({ t: 'Тестовая ссылка тебе', k: 'next' }, { t: 'На сайте', sub: 'после «Выложить», закроется само', k: 'next' });
    if (x.to === 'hakim' && (x.from || '').startsWith('rashid')) out.push({ t: 'Рашид проверит в Google и закроет сам', sub: 'через 2–5 дней', k: 'next' });
  } else if (x.st === 'ok' && rsAnswerable(x)) out.push({ t: 'Ответ придёт тебе через Хадиджу', k: 'next' });
  if (tkStuck(x)) out.push({ t: `Хадиджа напомнит в вечерней сводке: без движения ${tkAge(x)} дн.`, k: 'next' });
  return out;
}
