// «Задачи» of every assistant + the board in «Команда» (08.12.2026, mockup /mnt/project-files/team-tasks approved by
// Ильгиз). No new store: the tasks between the team live in Рашид's list (src/rashid.ts, rashid_kv 'tasks'). Here only
// how to read one task: its column (Ждёт / В работе / Сделано), the line «где сейчас», its path step by step, stuck.
import { FB_FROM } from './fbTaskRules.js';
import { humOf } from './plainRules.js';
import { RS_GEN, RS_TO, rsAnswerable, rsFrom, type RashidState, type RsTask, type RsTo } from './rashid';

export type TkCol = 'wait' | 'work' | 'check' | 'done';
export const TK_COL: Record<TkCol, string> = { wait: 'Ждёт', work: 'В работе', check: 'Проверяю', done: 'Готово' };
/** Assistants that tasks can go to, in the order of «Команда». */
export const TK_AGENTS: RsTo[] = ['hakim', 'rashid', 'katiba', 'khazin', 'amin', 'khabar', 'bashir', 'muhtasib', 'safir', 'kutubi', 'muallim'];
const SHE = new Set<string>(['katiba']);
const DAY = 86400000;
/** The same rule as Хадиджа's line (api/_rashid_tasks.js stuckLine): sent or taken more than 3 days ago, not done. */
export const STUCK_DAYS = 3;

/** All tasks (the list lives in Рашид's table, but the board works whether he is hired or not, 09.12.2026). Newest first. */
export const tkAll = (s: RashidState | null): RsTask[] => [...(s?.tasks?.list || [])].sort((a, b) => (b.sent || b.at).localeCompare(a.sent || a.at));
/** «Сделал» on his own card: the task, and the tasks it asked to close (28.12.2026). */
export const ownDone = (x: RsTask, by = 'ты сделал'): Record<string, Partial<RsTask>> => ({ ...Object.fromEntries((humOf(x)?.closes ?? []).map((id) => [id, { st: 'done' as const, by: 'ты закрыл' }])), [x.id]: { st: 'done', by } });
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
/** When Claude's review takes a task given to Claude: 07:37, then every hour 08:07–20:07 Amsterdam (27.12.2026, Ильгиз: «давай»; before that three times a day). */
const REVIEWS: [number, number][] = [[7, 37], ...Array.from({ length: 13 }, (_, i): [number, number] => [8 + i, 7])];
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
  return { t: `У Claude · возьмёт ${myDay(next) === myDay(Date.now()) ? 'сегодня' : 'завтра'} в ${hm(new Date(next).toISOString())}`, now: false };
}
/** «8:07–20:07» Amsterdam on the owner's own clock (28.12.2026: he is in Sofia and read 18:07 as his time). */
export function tkHours(): string {
  const day = amsDay(Date.now());
  const at = (h: number) => [1, 2].map((off) => new Date(`${day}T${String(h - off).padStart(2, '0')}:07:00Z`)).find((t) => Number(t.toLocaleTimeString('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit' })) === h)!;
  return `${hm(at(8).toISOString()).replace(/^0/, '')}–${hm(at(20).toISOString())}`;
}

export function tkCol(x: RsTask): TkCol {
  if (x.st === 'done' || x.st === 'no') return 'done';
  if (tkReady(x) || tkAsking(x)) return 'wait';
  if (x.st === 'took' && x.proof?.st === 'wait') return 'check';
  if (x.st === 'took') return 'work';
  return 'wait';
}
export const tkAge = (x: RsTask, now = Date.now()) => Math.floor((now - Date.parse(x.sent || x.at)) / DAY);
/** Late: the date passed (20.12.2026, «Готово = проверено»); the old tasks without a date after 3 days, as before. */
export const tkStuck = (x: RsTask, now = Date.now()) => (x.st === 'ok' || x.st === 'took') && x.to !== 'owner' && !tkLater(x) && !tkAsking(x) && (x.due ? Date.parse(x.due) < now : tkAge(x, now) >= STUCK_DAYS);
/** The day and the time on the clock of the one who looks. */
const myDay = (t: number | string) => new Date(t).toLocaleDateString('en-CA');
const amsDay = (t: number | string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
const doneAt = (x: RsTask) => x.done || x.ans_at || x.at;
/** Done today (Amsterdam day) — for «Сделано сегодня». */
export const tkDoneToday = (x: RsTask) => tkCol(x) === 'done' && amsDay(doneAt(x)) === amsDay(Date.now());
/** «Сделано» keeps 30 days (older ones are dropped from the list when it is saved). */
export const tkDoneRecent = (x: RsTask) => tkCol(x) === 'done' && Date.now() - Date.parse(doneAt(x)) < 30 * DAY;
/** A task is shown in a column (closed ones only for 30 days, put-off ones not at all). */
export const tkShown = (x: RsTask) => !tkLater(x) && (tkCol(x) !== 'done' || tkDoneRecent(x));

export interface TkCounts { wait: number; work: number; check: number; done: number; today: number; stuck: number }
export function tkCounts(xs: RsTask[]): TkCounts {
  const c: TkCounts = { wait: 0, work: 0, check: 0, done: 0, today: 0, stuck: 0 };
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
  if (f === 'board' || f === 'mine' || f === 'strategy' || f === FB_FROM || f === 'stale' || f.startsWith('chat:')) return null;
  if (f === 'amin:mail') return 'amin';
  if (f.endsWith(':auto') || f.endsWith(':code') || f.endsWith(':note') || f.endsWith(':rest')) return f.slice(0, -5);
  return 'rashid';
}
export const tkFrom = (from?: string) => (from === 'board' ? 'ты, с доски задач' : from === 'mine' ? 'ты, из «Моих задач»' : rsFrom(from));

const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '');
/** «сегодня 07:12», «вчера 22:10», «6 дек». */
export function tkWhen(iso?: string) {
  if (!iso) return '';
  const t = Date.parse(iso);
  const d = myDay(t);
  if (d === myDay(Date.now())) return `сегодня ${hm(iso)}`;
  if (d === myDay(Date.now() - DAY)) return `вчера ${hm(iso)}`;
  return new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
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
  if (x.st === 'done' && x.proof?.st === 'part') return { t: `◐ Частично: ${x.proof.note || x.res || 'сделано не всё'}${x.proof.rest ? ' · остаток стал новой задачей' : ''}`, tone: 'ok' };
  if (x.st === 'done' && x.proof?.st === 'ok') return { t: `✓ Проверено: ${x.proof.note || x.res || 'сделано'}${x.done ? ` · ${tkWhen(x.done)}` : ''}`, tone: 'ok' };
  if (x.st === 'done') return { t: `✓ ${x.res || x.by || 'Сделано'}${x.done ? ` · ${tkWhen(x.done)}` : ''}`, tone: 'ok' };
  if (x.proof?.st === 'wait' && x.st === 'took') return { t: `⏱ ${n} ${she ? 'сделала' : 'сделал'}, проверяю: ${TK_KIND_RU[tkKind(x)]}`, tone: tone('ok') };
  if (x.proof?.st === 'fail' && (x.st === 'ok' || x.st === 'took')) return { t: `↩ Не подтвердилось: ${x.proof.note || ''} · вернул ${RS_GEN[x.to] ?? n}`, tone: 'bad' };
  if (tkLater(x)) return { t: `Отложено до ${tkWhen(x.later)}`, tone: 'gray' };
  if (x.st === 'new') return { t: '✋ Черновик Рашида: ждёт твоего «Отправить»', tone: 'me' };
  if (x.to === 'owner') return { t: '✋ Ждёт тебя в «Решить»', tone: tone('me') };
  if (tkAsking(x)) return { t: `✋ Ждёт тебя · вопрос от ${x.ask!.by || 'Claude'} · ${tkFor({ ...x, sent: x.ask!.at })}`, tone: 'me' };
  if (x.pr && x.pr.st !== 'closed') {
    if (x.pr.note?.startsWith('Соединить с сайтом')) return { t: '⏱ У Claude: соединит с сайтом и вернёт тебе', tone: tone('ok') };
    if (x.pr.note) return { t: '⏱ У Claude: исправит по твоему замечанию в ближайший разбор', tone: tone('ok') };
    if (x.pr.st === 'ready') return { t: '✋ Ждёт тебя: посмотри и нажми «Выложить»', tone: 'me' };
    if (x.pr.st === 'merged') return { t: '⏱ Выкладывается на сайт · 2–3 минуты', tone: 'ok' };
    if (x.pr.st === 'fail') return { t: '⏱ Тестовая ссылка не собралась · Claude поправит', tone: tone('ok') };
    return { t: '⏱ Claude сделал · тестовая ссылка собирается', tone: 'ok' };
  }
  if (x.hold) return { t: `⏱ У Claude: ${x.hold}`, tone: 'ok' };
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
  if (from === 'strategy') return 'Ты отдал из «Стратегии»';
  if (from === FB_FROM) return 'Ты нажал «Сделать» в «Обращениях»';
  if (from === 'stale') return 'Ты отдал из «Старых заготовок»';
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
    if (pr.note) out.push({ t: pr.note.startsWith('Соединить с сайтом') ? 'Вернулось Claude' : 'Ты вернул с замечанием', sub: pr.note, at: pr.note_at, k: 'done' });
    if (pr.ship_at) out.push({ t: pr.ship_by === 'owner' || !pr.ship_by ? 'Выложено: ты нажал «Выложить»' : 'Выложено', at: pr.ship_at, k: 'done' });
    if (pr.st === 'live') {
      out.push({ t: 'На сайте, проверено', at: pr.live_at, k: 'done' });
      if (x.to === 'hakim' && (x.from || '').startsWith('rashid')) out.push({ t: 'Рашид посмотрит позиции в Google', sub: 'через 3–5 дней, сам', k: 'next' });
      return out;
    }
  }
  if (x.proof?.st === 'fail') out.push({ t: 'Проверка не подтвердила', sub: x.proof.note, at: x.proof.at, k: 'done' });
  if (x.lad && x.lad >= 2 && x.lad_at) out.push({ t: x.lad >= 3 ? 'Хадиджа решала: срок прошёл 2 дня назад' : 'Хадиджа спросила, что мешает', at: x.lad_at, k: 'done' });
  if (x.st === 'done' && x.proof?.st === 'ok') { out.push({ t: 'Проверено ✓', sub: x.proof.note, at: x.proof.at || x.done, k: 'done' }); return out; }
  if (x.st === 'done' && x.proof?.st === 'part') { out.push({ t: 'Частично', sub: `${x.proof.note || ''}${x.proof.rest ? ' · остаток стал новой задачей' : ''}`, at: x.proof.at, k: 'done' }); return out; }
  if (x.st === 'done') { out.push({ t: 'Сделано', sub: x.res || x.by, at: x.done, k: 'done' }); return out; }
  if (x.st === 'no') { out.push({ t: 'Не надо', sub: x.by, at: x.done, k: 'done' }); return out; }
  out.push({ t: tkWhere(x).t.replace(/^[⏱✋✓]\s*/, ''), sub: 'сейчас', k: 'now' });
  if (pr?.st === 'ready' && !pr.note) out.push({ t: 'На сайте', sub: 'сразу после «Выложить», само', k: 'next' });
  else if (pr?.st === 'merged') out.push({ t: 'На сайте ✓, задача закроется сама', k: 'next' });
  else if (tkAsking(x)) out.push({ t: 'Claude возьмёт в ближайшую проверку после ответа', sub: `каждый час, ${tkHours()}`, k: 'next' }, { t: 'Тестовая ссылка тебе', k: 'next' });
  else if (x.code || pr) {
    out.push({ t: 'Тестовая ссылка тебе', k: 'next' }, { t: 'На сайте', sub: 'после «Выложить», закроется само', k: 'next' });
    if (x.to === 'hakim' && (x.from || '').startsWith('rashid')) out.push({ t: 'Рашид проверит в Google и закроет сам', sub: 'через 2–5 дней', k: 'next' });
  } else if (x.st === 'ok' && rsAnswerable(x)) out.push({ t: 'Ответ придёт тебе через Хадиджу', k: 'next' });
  if (x.proof?.st === 'wait') out.push({ t: 'Проверка сайтом', sub: TK_KIND_RU[tkKind(x)], k: 'next' }, { t: 'Готово ✓, закроется само', k: 'next' });
  const due = tkDue(x);
  if (due && due.tone !== 'r') out.push({ t: due.t.replace(/^срок /, 'Срок: '), sub: 'не успеет: Хадиджа один раз продлит на 2 дня, потом снимет', k: 'next' });
  else if (tkStuck(x)) out.push({ t: x.due ? `${due?.t[0].toUpperCase()}${due?.t.slice(1)}: ${x.ext ? 'Хадиджа уже продлила один раз; не сделает, снимет' : 'Хадиджа спросит, что мешает; через 2 дня решит сама'}` : `Хадиджа напомнит в вечерней сводке: без движения ${tkAge(x)} дн.`, k: 'next' });
  return out;
}

// ===== «Готово = проверено» (20.12.2026, mockup /mnt/project-files/team-done approved by Ильгиз «Утверждаю») =====
// The same kinds and days as api/_task_check.js (DUE, KIND_RU, taskKind).
export type TkKind = 'page' | 'post' | 'news' | 'mail' | 'code' | 'links' | 'answer';
export const TK_DUE: Record<TkKind, number> = { page: 2, post: 1, news: 1, mail: 1, code: 3, links: 2, answer: 1 };
export const TK_KIND_RU: Record<TkKind, string> = { page: 'страница открывается и есть в sitemap', post: 'у поста есть ссылка в каждой его сети', news: 'новость вышла', mail: 'черновик письма лежит у Амина', code: 'PR дошёл до «На сайте ✓»', links: 'ссылка стоит на странице', answer: 'ответ есть и он не «частично»' };
export function tkKind(x: RsTask): TkKind {
  if (x.code || x.pr || (x.to === 'hakim' && /нужен код/i.test(x.t || ''))) return 'code';
  if (x.mail) return 'mail';
  if (x.to === 'safir' && (x.item || /\b(пост|ролик|видео|reel)/i.test(x.t || ''))) return 'post';
  if (x.to === 'khabar') return 'news';
  if (x.to === 'blog' || (x.to === 'rashid' && x.url)) return 'page';
  if ((x.to === 'rashid' || x.to === 'hakim') && /ссылк/i.test(x.t || '')) return 'links';
  return 'answer';
}
const shortDay = (t: number) => new Date(t).toLocaleDateString('ru-RU', { timeZone: 'Europe/Amsterdam', weekday: 'short', day: '2-digit', month: '2-digit' });
/** The date chip of an open task: «срок вт, 22.12» / «сегодня» / «завтра» / «просрочено 2 дн». null when closed or none. */
export function tkDue(x: RsTask, now = Date.now()): { t: string; tone: 'ok' | 'w' | 'r' } | null {
  if (!x.due || (x.st !== 'ok' && x.st !== 'took') || x.to === 'owner') return null;
  const d = Date.parse(x.due);
  if (d < now) { const n = Math.max(1, Math.floor((now - d) / DAY)); return { t: `просрочено ${n} дн`, tone: 'r' }; }
  if (amsDay(d) === amsDay(now)) return { t: 'срок сегодня', tone: 'w' };
  if (amsDay(d) === amsDay(now + DAY)) return { t: 'срок завтра', tone: 'w' };
  return { t: `срок ${shortDay(d)}`, tone: 'ok' };
}
/** Move the date by `days` from now (or from the date, if it is later): the owner's «+1 день» / «Продлить на 2 дня». */
export const tkMoveDue = (x: RsTask, days: number, now = Date.now()): Partial<RsTask> => ({ due: new Date(Math.max(now, Date.parse(x.due || '') || now) + days * DAY).toISOString(), lad: 0, ext: undefined, redo: undefined });
/** Хадиджа's card «Срок прошёл 2 дня назад»: the owner's button → the change of the task. */
export function tkDueAnswer(x: RsTask, ans: string, now = Date.now()): Partial<RsTask> {
  const iso = new Date(now).toISOString();
  const ask = x.ask ? { ...x.ask, ans, ans_at: iso } : undefined;
  if (/^снять/i.test(ans) || /^(не надо|нет)$/i.test(ans)) return { ask, st: 'no', by: 'ты снял: срок прошёл' };
  const give = ans.match(/^Отдать:\s*(.+)$/i);
  if (give) {
    const to = (Object.keys(RS_TO) as RsTo[]).find((k) => RS_TO[k] === give[1].trim() || RS_TO[k]?.endsWith(give[1].trim()));
    if (to) return { ask, to, st: 'ok', sent: iso, took: undefined, ans: undefined, ans_at: undefined, res: undefined, proof: undefined, lad: 0, redo: undefined, by: `ты отдал от ${RS_GEN[x.to] ?? x.to}`, due: new Date(now + TK_DUE[tkKind({ ...x, to })] * DAY).toISOString() };
  }
  return { ask, ...tkMoveDue(x, 2, now) };
}
export const tkProofOk = (x: RsTask) => x.st === 'done' && (x.proof?.st === 'ok' || x.pr?.st === 'live' || /Google видит|проверено/.test(`${x.by || ''} ${x.res || ''}`));
/** «Честный счёт недели»: per assistant, 7 days — checked ✓, not confirmed, late. */
export interface TkScore { to: RsTo; ok: number; fail: number; late: number }
export function tkScore(xs: RsTask[], now = Date.now()): TkScore[] {
  const by = new Map<RsTo, TkScore>();
  const row = (to: RsTo) => { if (!by.has(to)) by.set(to, { to, ok: 0, fail: 0, late: 0 }); return by.get(to)!; };
  for (const x of xs) {
    if (x.to === 'owner') continue;
    if (tkProofOk(x) && now - Date.parse(x.done || x.ans_at || x.at) < 7 * DAY) row(x.to).ok++;
    if (x.proof?.st === 'fail' && now - Date.parse(x.proof.at) < 7 * DAY) row(x.to).fail++;
    if (tkStuck(x, now) && x.due) row(x.to).late++;
  }
  return [...by.values()].sort((a, b) => b.ok - a.ok || b.late - a.late);
}
