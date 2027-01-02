// Юсуф и Марьям напоминают о забытых шагах (07.12.2026, макет /mnt/project-files/assistant-nudges утверждён Ильгизом).
// Only the person's own assistant speaks to the person. What it may bring up, in this order:
//   nick    a nick, so friends find you in a circle (first since 24.12.2026, from day 2; src/nickPick.ts);
//   acct    save the account (sign in), so the path is not lost with the phone;
//   city    the city, when prayer times are only a guess;
//   news    a weekly letter (GDPR: asked once, gently; any answer ends it);
//   install the app on the phone (only after 3 days of use).
// Plus tasks from the queue (supabase/nudges.sql): an answer from «Обращения» (first, it is awaited) and a campaign
// the owner approved in the Штаб.
// When several are missing, the one brought up longest ago goes first: before 24.12 «acct» came back every 3 days and a
// guest never heard about the rest.
// Rules: not before day 3 (the nick: day 2); one at a time; not more than once in 3 days and 2 a week, together with the «всё ли
// получается?» questions (src/feedback.ts); never in worship, reading or a chat; «Не сейчас» = this step not for 3 days,
// «Мне не нужно» = this step never again, ✕ = quiet until tomorrow. An answer from «Обращения» ignores the 3-day rules.
import { accessToken, authMe } from './auth';
import { daysSinceFirst } from './emailAsk';
import { cloudMe, getProfile, isCloud } from './cloud';
import { isStandalone } from './push';
import { LANG } from './i18n';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const LS = 'lm.nudge';
const DAY = 864e5;

export type Step = 'acct' | 'city' | 'nick' | 'news' | 'install';
export const STEPS: Step[] = ['nick', 'acct', 'city', 'news', 'install'];

interface NState {
  asked: number[];                     // when a step bubble was shown (rules and campaigns)
  later: Partial<Record<Step, number>>; // «Не сейчас» time per step
  seen?: Partial<Record<Step, number>>; // when the step was last brought up
  no: Step[];                          // «Мне не нужно»
  quiet?: string;                      // ✕: the day it was closed
  rows?: Partial<Record<Step, number>>; // server row of the last bubble per step, to report «done» when the step gets done
  put?: string;                        // the day the steps were last sent to the server
  news?: [string, boolean];            // [day, subscribed] cache of mailMe()
}
const get = (): NState => {
  try { const x = JSON.parse(localStorage.getItem(LS) || 'null'); if (x && Array.isArray(x.asked)) return { later: {}, no: [], ...x }; } catch { /* */ }
  return { asked: [], later: {}, no: [] };
};
const put = (s: NState) => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch { /* private mode */ } };
const vid = () => { try { return localStorage.getItem('lm.vid') ?? ''; } catch { return ''; } };
const dayStr = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

/** When the assistant last brought up a step (feedback.ts counts these with its own questions). */
export const stepAsks = (): number[] => get().asked;

export async function rpc<T>(fn: string, args: Record<string, unknown>, signed = true): Promise<T> {
  const t = signed ? await accessToken() : null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  const txt = await r.text();
  return (txt ? JSON.parse(txt) : null) as T;
}

/** What the phone knows about each step: true = done, false = not done, absent = does not apply here. */
export interface Facts { placeGuess: boolean; nick: string | null | undefined; news?: boolean }
export function stepState(f: Facts): Partial<Record<Step, boolean>> {
  const out: Partial<Record<Step, boolean>> = { acct: Boolean(authMe()), city: !f.placeGuess };
  // Unknown until the profile was loaded once (cachedProfile): then not brought up.
  if (isCloud && f.nick !== undefined) out.nick = Boolean(f.nick);
  if (authMe() && f.news !== undefined) out.news = f.news;
  // Install only where a phone can install (not a computer) and after 3 days of use.
  if (isStandalone()) out.install = true;
  else if (/android|iphone|ipad|ipod/i.test(navigator.userAgent) && daysSinceFirst() >= 3) out.install = false;
  return out;
}

let nickTried = '';
/** My nick: from the profile cache (lm.profile, components/Nick.tsx); fetched once a day if there is none yet.
 *  null = no nick (or no identity in circles at all), undefined = unknown. */
export async function nickNow(): Promise<string | null | undefined> {
  if (!isCloud) return undefined;
  try { const p = JSON.parse(localStorage.getItem('lm.profile') || 'null'); if (p) return p.nick || null; } catch { /* */ }
  if (!cloudMe()) return null;
  if (nickTried === dayStr()) return undefined;
  nickTried = dayStr();
  const p = await getProfile().catch(() => null);
  if (!p) return undefined;
  try { localStorage.setItem('lm.profile', JSON.stringify(p)); } catch { /* */ }
  return p.nick || null;
}

/** Newsletter tick of the signed-in person, cached for a day. */
export async function newsOn(load: () => Promise<{ news: boolean; remind?: boolean } | null>): Promise<boolean | undefined> {
  if (!authMe()) return undefined;
  const s = get();
  if (s.news && s.news[0] === dayStr()) return s.news[1];
  const r = await load().catch(() => null);
  if (!r) return undefined;
  const on = r.news || Boolean(r.remind);
  put({ ...get(), news: [dayStr(), on] });
  return on;
}

/** Once a day the steps go to the server (numbers for Аналитика and the audience of campaigns); also reports
 *  «done» for a step the assistant brought up earlier. */
export async function syncSteps(st: Partial<Record<Step, boolean>>) {
  const s = get();
  const rows = { ...(s.rows ?? {}) };
  for (const k of STEPS) {
    const id = rows[k];
    if (id && st[k] === true) { delete rows[k]; void rpc('lm_nudge_mark', { p_id: id, p_status: 'done', p_vid: vid() }, Boolean(authMe())).catch(() => {}); }
  }
  if (JSON.stringify(rows) !== JSON.stringify(s.rows ?? {})) put({ ...get(), rows });
  const key = `${dayStr()}:${STEPS.map((k) => (k in st ? (st[k] ? 1 : 0) : '-')).join('')}:${authMe() ? 1 : 0}`;
  if (get().put === key || !vid() || !isCloud) return;
  const steps: Record<string, number> = {};
  for (const k of STEPS) if (k in st) steps[k] = st[k] ? 1 : 0;
  let first: string | null = null;
  try { const f = JSON.parse(localStorage.getItem('lm.ask') || '{}').first; if (f) first = dayStr(Number(f)); } catch { /* */ }
  try {
    await rpc('lm_nudge_steps_put', { p_vid: vid(), p_steps: steps, p_lang: LANG, p_first: first }, Boolean(authMe()));
    put({ ...get(), put: key });
  } catch { /* the SQL may not be run yet: try again tomorrow */ }
}

// Sections where the assistant must not interrupt (same as feedback.ts).
const QUIET = new Set(['umrah', 'azkar', 'quran', 'khutba', 'circle', 'chat', 'dm', 'stories', 'assistant', 'focus', 'tasbih', 'nap', 'study', 'biz', 'startup', 'open', 'namaz']);
export const quietSec = (sec: string) => QUIET.has(sec) || document.body.classList.contains('um-on');

/** May a step bubble come now? `asks` = all the assistant's questions (steps + «всё ли получается»). */
export function mayNudge(sec: string, asks: number[], urgent = false, day = 3): boolean {
  const s = get();
  if (quietSec(sec)) return false;
  // Not over an open sheet (consent, sign-in, a form): the person is busy with it.
  if (document.querySelector('[aria-modal="true"]')) return false;
  if (urgent) return true;
  if (s.quiet === dayStr()) return false;
  if (daysSinceFirst() < day) return false;
  const now = Date.now();
  const all = [...asks, ...s.asked];
  if (all.some((t) => now - t < 3 * DAY)) return false;
  if (all.filter((t) => now - t < 7 * DAY).length >= 2) return false;
  return true;
}

/** The nick may be brought up from the second day, everything else from the third (days since the first opening). */
export const stepDay = (k: Step) => (k === 'nick' ? 1 : 3);
/** «Не сейчас» about the nick was said less than `days` ago. */
export const nickRest = (days: number) => Date.now() - (get().later.nick ?? 0) < days * DAY;

/** The missing step to bring up now: never brought up first (in the order of STEPS), then the one asked longest ago. */
export function ruleStep(st: Partial<Record<Step, boolean>>): Step | null {
  const s = get();
  const at = (k: Step) => Math.max(s.seen?.[k] ?? 0, s.later[k] ?? 0);
  for (const k of [...STEPS].sort((a, b) => at(a) - at(b))) {
    if (st[k] !== false || daysSinceFirst() < stepDay(k)) continue;
    if (s.no.includes(k)) continue;
    if (k === 'news' && (s.rows?.news || s.later.news)) continue; // asked once: any answer ends it
    const l = s.later[k];
    if (l && Date.now() - l < 3 * DAY) continue;
    // The old «Сохрани аккаунт» line (07.12, lm.ai.acct3) counts as the first time.
    if (k === 'acct') { try { const t = Number(localStorage.getItem('lm.ai.acct3')); if (t && Date.now() - t < 3 * DAY) continue; } catch { /* */ } }
    return k;
  }
  return null;
}

export interface Task { id: number; src: 'fb' | 'camp'; step: string; topic: string; brief: string; go: string }
let lastNext = 0;
/** A task from the queue for the signed-in person (asked at most every 10 minutes). */
export async function nextTask(): Promise<Task | null> {
  if (!authMe() || !isCloud || Date.now() - lastNext < 10 * 60000) return null;
  lastNext = Date.now();
  try { return await rpc<Task | null>('lm_nudge_next', { p_vid: vid() }); } catch { return null; }
}

/** A bubble about a wish («Сейчас ищу», src/seekHelp.ts) counts in the same limits; ✕ on it = quiet until tomorrow. */
export const noteAsk = () => { const s = get(); put({ ...s, asked: [...s.asked, Date.now()].slice(-12) }); };
export const quietDay = () => put({ ...get(), quiet: dayStr() });

/** A bubble about a step was shown. `id` = the server row of a campaign task, or null for a rule (logged here). */
export async function stepShown(k: Step, id: number | null) {
  const s = get();
  put({ ...s, asked: [...s.asked, Date.now()].slice(-12), seen: { ...(s.seen ?? {}), [k]: Date.now() } });
  let row = id;
  if (row) void rpc('lm_nudge_mark', { p_id: row, p_status: 'shown', p_vid: vid() }).catch(() => {});
  else row = await rpc<number | null>('lm_nudge_log', { p_vid: vid(), p_step: k }, Boolean(authMe())).catch(() => null);
  const g = get();
  put({ ...g, rows: { ...(g.rows ?? {}), [k]: row ?? -1 } });
}

/** The person's answer: 'go' (went to do it), 'later', 'no', 'x' (✕). */
export function stepAnswer(k: Step, a: 'go' | 'later' | 'no' | 'x') {
  const s = get();
  const id = s.rows?.[k];
  const mark = (st: string) => { if (id && id > 0) void rpc('lm_nudge_mark', { p_id: id, p_status: st, p_vid: vid() }, Boolean(authMe())).catch(() => {}); };
  if (a === 'later' || a === 'x') { put({ ...s, later: { ...s.later, [k]: Date.now() }, ...(a === 'x' ? { quiet: dayStr() } : {}) }); mark('later'); }
  if (a === 'no') { put({ ...s, no: [...new Set([...s.no, k])] }); mark('no'); }
}

/** A campaign task came for a step that is already done here (or the person said «не нужно» before). */
export function taskSkip(id: number) { void rpc('lm_nudge_mark', { p_id: id, p_status: 'skip', p_vid: vid() }).catch(() => {}); }
/** An answer from «Обращения» was shown / read. */
export function taskMark(id: number, st: 'shown' | 'done' | 'later') { void rpc('lm_nudge_mark', { p_id: id, p_status: st, p_vid: vid() }).catch(() => {}); }
export const saidNo = (k: Step) => get().no.includes(k);

// ───── Owner: «Обращения» → «Застряли», «Кампании»; Аналитика → «Незавершённые шаги» ─────
export interface StuckItem { id: number; title: string; kind: string; nick: string; at: string }
export interface Stuck { sec: string; n: number; items: StuckItem[]; told: boolean }
export interface Camp { id: number; step: Step; title: string; days: number; starts: string; ends: string; status: 'draft' | 'live' | 'stopped' | 'done'; target: number; made: number; shown: number; done: number; later: number; no: number }
export interface NudgeAdmin { stuck: Stuck[]; answers: Record<string, string>; camps: Camp[]; rules: Partial<Record<Step, { shown: number; done: number; no: number }>> }
export const nudgeAdmin = () => rpc<NudgeAdmin | null>('lm_nudge_admin', {});
export const nudgeAudience = (step: Step, days: number) => rpc<number | null>('lm_nudge_audience', { p_step: step, p_days: days });
export const nudgeCampGo = (step: Step, days: number, len: number, title: string) => rpc<number | null>('lm_nudge_camp', { p_op: 'go', p_step: step, p_days: days, p_len: len, p_title: title });
export const nudgeCampStop = (id: number) => rpc<number | null>('lm_nudge_camp', { p_op: 'stop', p_id: id });
export const nudgeAnswer = (ids: number[], brief: string, go: string) => rpc<number>('lm_nudge_answer', { p_fb: ids, p_brief: brief, p_go: go });
export interface NudgeStats { phones: number; steps: Partial<Record<Step, { of: number; done: number }>>; live: { step: Step; ends: string; shown: number; done: number; target: number }[] }
export const nudgeStats = (days: number) => rpc<NudgeStats | null>('lm_nudge_stats', { p_days: days });

/** «Ник для Круга»: how many phones were offered a nick and took one, by place (owner only; supabase/usage.sql, section 'nick'). */
export const NICK_PLACES: [string, string][] = [['onb', 'в знакомстве'], ['circle', 'при входе в Круг'], ['nudge', 'после напоминания'], ['line', 'перед постом, кругом, личкой'], ['call', 'когда хотел позвонить'], ['room', 'перед разговором в круге'], ['join', 'при вступлении в круг'], ['ai', 'у помощника']];
export const nickPlaces = (days: number) => sectionActs('nick', days);
/** Phones per action of one section of the counter (owner only). */
export async function sectionActs(sec: string, days: number): Promise<Record<string, number> | null> {
  const r = await rpc<{ acts: { k: string; u: number }[] | null } | null>('lm_admin_section', { p_sec: sec, p_days: days }).catch(() => null);
  return r ? Object.fromEntries((r.acts ?? []).map((a) => [a.k, a.u])) : null;
}

/** How many people can be written to now: phones and Telegram (owner only; supabase/tg-remind.sql). */
export const reachNow = () => rpc<{ push: number; tg: number; tg_stop: number } | null>('lm_admin_reach', {});

/** The Friday letter and how many people get letters (owner only; supabase/mail-letters.sql, api/_letters.js). */
/** The weekly letter: deed, app. The monthly one («Что нового за месяц»): head, n1–n3 and s1–s3. */
export type LetterText = { ayah: string; src: string } & Partial<Record<'deed' | 'deedSub' | 'app' | 'appSub' | 'head' | 'lead' | 'l1' | 'l2' | 'l3' | 'n1' | 's1' | 'u1' | 'n2' | 's2' | 'u2' | 'n3' | 's3' | 'u3', string>>;
/** m: «Что нового за месяц»; r: a letter of Ramadan. */
export interface Letter { m?: number; r?: 'week' | 'ten' | 'eid'; go: string; ru: LetterText; en: LetterText }
export interface Letters { list: { day: string; d: Letter; st: 'wait' | 'ok' | 'skip'; sent: number }[]; week: number; month: number; ram?: number; stopped: number }
export const letters = (day?: string, act?: 'ok' | 'skip' | 'wait' | 'save', d?: Letter) => rpc<Letters | null>('lm_admin_letters', day ? { p_day: day, p_act: act, p_d: d ?? null } : {});
/** All the letters to the owner's own address. */
export async function lettersTest(d?: Letter, lang = 'ru'): Promise<number> {
  const t = await accessToken();
  const r = await fetch('/api/push-tick?mail=test', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ d, lang }) });
  return r.ok ? Number((await r.json()).sent) || 0 : 0;
}

export const STEP_NAME: Record<Step, string> = { acct: 'Сохранить аккаунт (вход)', city: 'Выбрать город', nick: 'Придумать ник', news: 'Письма раз в неделю', install: 'Установить на телефон' };
/** Screens an answer from «Обращения» may open (keys of SCREENS in src/aiActions.ts). */
export const ANSWER_GO: [string, string][] = [['', 'без кнопки'], ['me', 'Профиль → ник и фото'], ['account', 'Аккаунт'], ['prayer_settings', 'Настройки намаза'], ['circle', 'Круг'], ['goals', 'Цели'], ['reminders', 'Напоминания'], ['my_habits', 'Мои привычки']];
