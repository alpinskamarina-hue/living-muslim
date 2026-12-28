// «Обращения» (05.12.2026, Ильгиз): people tell their assistant (Юсуф / Марьям) what does not work or what they wish for,
// and the assistant passes it to the team (supabase/feedback.sql → «Для владельца» → «Обращения»).
// People are shy in a new app, so the assistant also asks itself, rarely and gently, «всё ли получается?»:
//   day 3 and day 7, the second day a person opens a service, a quiet line after an error, then once a month.
// Never more than once in 4 days and 3 in 30 days, never in Umrah, azkar, Quran reading, khutba or a circle chat,
// not when the person wrote to the team in the last 14 days; «Не спрашивай больше» stops it for good
// (back in Профиль → Помощник). When the team fixes something, the person's assistant tells them in the chat.
import { accessToken, authMe } from './auth';
import { browser, recentErrors } from './errlog';
import { type AiMsg, type FbReact, getUnread, loadChat, saveChat, setUnread } from './assistant';
import { secInfo } from './sections';
import { _t, LANG } from './i18n';
import { stepAsks } from './steps';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const LS = 'lm.fb';
const DAY = 864e5;

interface FbState {
  first: number;          // first day this phone ran the app with this code
  asked: number[];        // when the assistant asked (bubble shown)
  keys: string[];         // which triggers were used: d3, d7, s:<sec>, m:<YYYY-MM>
  never?: boolean;        // «Не спрашивай больше»
  sent?: number;          // the person wrote to the team (any kind)
  secs?: Record<string, string[]>; // days a section was opened (up to 2)
  errAt?: number;         // the last «что-то пошло не так» line
  real?: boolean;         // `first` was moved back to the real start (earliest prayer or habit), see fbInit
  today?: [string, string[]]; // sections opened today (for the first-day question)
}

const get = (): FbState => {
  try { const x = JSON.parse(localStorage.getItem(LS) || 'null'); if (x && typeof x.first === 'number') return { asked: [], keys: [], ...x }; } catch { /* */ }
  return { first: Date.now(), asked: [], keys: [] };
};
const put = (s: FbState) => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch { /* private mode */ } };
const vid = () => { try { return localStorage.getItem('lm.vid') ?? ''; } catch { return ''; } };
const dayStr = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

export const askingOn = () => !get().never;
/** When the «всё ли получается?» bubble was shown (src/steps.ts counts them with its own reminders). */
export const pulseAsks = (): number[] => get().asked;
export function setAsking(on: boolean) { const s = get(); put({ ...s, never: !on }); }
/** Day 1 is the day the person really started (earliest marked prayer or habit), not the day this code first ran:
 *  06.12 bug: everyone who came before 06.12 counted «day 1» on 06.12, so nobody was asked for days. */
export function fbInit(st?: { prayers?: Record<string, unknown>; habits?: { createdAt?: string }[] }) {
  let s = get();
  if (!s.real && st) {
    const d = [...Object.keys(st.prayers ?? {}), ...(st.habits ?? []).map((h) => h.createdAt ?? '')].filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).sort()[0];
    const t = d ? Date.parse(d) : NaN;
    s = { ...s, first: Number.isFinite(t) ? Math.min(s.first, t) : s.first, real: true };
    put(s);
  }
  if (!localStorage.getItem(LS)) put(s);
  // For checking on a test link: ?pulsetest = «day 3» now (limits reset), ?errtest = an error on the screen in 4 s.
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('pulsetest')) put({ first: Date.now() - 2.5 * DAY, asked: [], keys: [], secs: s.secs });
    if (q.has('errtest')) put({ ...get(), errAt: 0, never: false });
    if (q.has('errtest')) setTimeout(() => { throw new Error('Проверка: тестовая ошибка на экране'); }, 4000);
  } catch { /* */ }
}

// Sections where a question would disturb: worship in progress, reading, a conversation with people.
const QUIET = new Set(['umrah', 'azkar', 'quran', 'khutba', 'circle', 'chat', 'dm', 'stories', 'assistant', 'focus', 'tasbih', 'nap', 'study', 'biz', 'startup', 'open']);
// Services worth asking about after the second day of use.
const ASK_SECS = new Set(['basket', 'books', 'food', 'halal', 'safar', 'langs', 'nikah', 'plans', 'health', 'sadaqa', 'quit', 'videos', 'qibla', 'ramadan', 'sunnah', 'goals', 'tests', 'newpath']);

export const secName = (sec: string) => (sec ? secInfo(sec).t : '');

/** Remember that a section was opened today (two different days make it «second time»). */
export function fbSeen(sec: string) {
  if (sec) {
    const s0 = get(); const d0 = dayStr();
    const td: [string, string[]] = s0.today?.[0] === d0 ? s0.today : [d0, []];
    if (!td[1].includes(sec) && td[1].length < 10) put({ ...s0, today: [d0, [...td[1], sec]] });
  }
  if (!ASK_SECS.has(sec)) return;
  const s = get();
  const secs = { ...(s.secs ?? {}) };
  const d = dayStr();
  const list = secs[sec] ?? [];
  if (list.length >= 2 || list.includes(d)) return;
  secs[sec] = [...list, d];
  put({ ...s, secs });
}

export interface Pulse { key: string; trig: string; text: string; sec: string }

/** The «всё ли получается?» question due now, or null. `sec`: the section open now ('' on the main tabs). */
export function pulseDue(sec: string, name: string): Pulse | null {
  const s = get();
  if (s.never || !authMe()) return null;
  if (QUIET.has(sec) || document.body.classList.contains('um-on')) return null;
  const now = Date.now();
  if (s.sent && now - s.sent < 14 * DAY) return null;
  const last = Math.max(0, ...s.asked);
  if (now - last < 4 * DAY) return null;
  if (s.asked.filter((t) => now - t < 30 * DAY).length >= 3) return null;
  // Together with the step reminders (src/steps.ts, 07.12): not within 3 days of one, at most 2 a week in all.
  const st = stepAsks();
  if (st.some((t) => now - t < 3 * DAY)) return null;
  if ([...st, ...s.asked].filter((t) => now - t < 7 * DAY).length >= 2) return null;
  const day = Math.floor((now - s.first) / DAY) + 1;
  const C = (x: string) => (name ? `${name}, ${x}` : x.charAt(0).toUpperCase() + x.slice(1));
  const has = (k: string) => s.keys.includes(k);
  if (day >= 7 && !has('d7')) return { key: 'd7', trig: 'd7', sec, text: C(_t("ты с нами уже неделю 🌿 Всё ли получается? Скажи честно: мне важно, а обидеть меня невозможно 🙂")) };
  if (day >= 3 && day < 7 && !has('d3')) return { key: 'd3', trig: 'd3', sec, text: C(_t("ты с нами уже 3 дня 🌿 Скажи честно, всё ли получается? Мне важно, а обидеть меня невозможно 🙂")) };
  // Day 1-2: once the person has looked around (2 sections opened today), ask about the first impression.
  const seenToday = s.today?.[0] === dayStr() ? s.today[1].length : 0;
  if (day <= 2 && seenToday >= 2 && !has('d1')) return { key: 'd1', trig: 'd1', sec, text: C(_t("как тебе первое знакомство с приложением? Всё понятно и удобно? Скажи честно: мне важно, а обидеть меня невозможно 🙂")) };
  if (sec && ASK_SECS.has(sec) && (s.secs?.[sec]?.length ?? 0) >= 2 && !has(`s:${sec}`) && day >= 2) {
    return { key: `s:${sec}`, trig: `s:${sec}`, sec, text: _t("Как тебе «{0}»? Всё понятно и работает как надо? Мне важно знать.", secName(sec)) };
  }
  const m = `m:${dayStr().slice(0, 7)}`;
  if (day >= 30 && now - last >= 30 * DAY && !has(m) && !s.keys.some((k) => k.startsWith('m:') && now - last < 30 * DAY)) {
    return { key: m, trig: m, sec, text: C(_t("как тебе последние недели в приложении? Может, что-то мешает или чего-то не хватает?")) };
  }
  return null;
}

/** The bubble with the question was shown. */
export function pulseShown(p: Pulse) {
  const s = get();
  // Day 7 covers day 3 for people who came back after a week.
  const keys = [...s.keys, p.key, ...(p.key === 'd7' ? ['d3'] : [])];
  put({ ...s, asked: [...s.asked, Date.now()].slice(-12), keys: [...new Set(keys)].slice(-80) });
}

/** A quiet line after an error on the screen: at most once a day, not where asking would disturb. */
export function errLineDue(sec: string): boolean {
  const s = get();
  if (s.never || QUIET.has(sec)) return false;
  if (s.errAt && Date.now() - s.errAt < DAY) return false;
  put({ ...s, errAt: Date.now() });
  return true;
}

export type Mood = 'good' | 'small' | 'bug' | 'idea';
/** What the person tapped: kept as a number for the owner; the other answers open the chat with this question. */
export function moodAsk(m: Mood, sec: string): string {
  const where = sec ? _t(" (раздел «{0}»)", secName(sec)) : '';
  if (m === 'small') return _t("Есть мелочи, которые мне мешают") + where;
  if (m === 'bug') return _t("Что-то не работает") + where;
  if (m === 'idea') return _t("У меня есть идея для приложения");
  return '';
}

async function rpc<T>(fn: string, args: Record<string, unknown>, signed = true): Promise<T> {
  const t = signed ? await accessToken() : null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

/** A function that returns nothing (204, no body). */
async function rpcVoid(fn: string, args: Record<string, unknown>): Promise<void> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
}

export interface FbSend {
  kind: 'bug' | 'question' | 'idea' | 'praise' | 'mood';
  sec?: string; title?: string; body?: string; anon?: boolean; notify?: boolean; shot?: string; mood?: Mood | ''; trig?: string;
}

/** Sends one message to the team. Device and the last errors go with it. Returns the id or null. */
export async function sendFeedback(f: FbSend): Promise<number | null> {
  const errs = recentErrors(30).map((e) => `${new Date(e.at).toISOString().slice(11, 16)} ${e.msg} · ${e.path}`).join('\n');
  try {
    const id = await rpc<number | null>('lm_fb_send', {
      p_kind: f.kind, p_sec: f.sec || '', p_title: f.title || '', p_body: f.body || '', p_device: browser(), p_errs: f.kind === 'bug' ? errs : '',
      p_shot: f.shot || '', p_anon: Boolean(f.anon), p_notify: f.notify !== false, p_vid: vid(), p_lang: LANG, p_mood: f.mood || '', p_trig: f.trig || 'self',
    }, f.kind !== 'mood' || Boolean(authMe()));
    if (f.kind !== 'mood' && id) { const s = get(); put({ ...s, sent: Date.now() }); }
    return id ?? null;
  } catch { return null; }
}

/** A screenshot the person attached in the chat (the newest photo of their last messages), made small for the team. */
export async function shotFrom(msgs: AiMsg[]): Promise<string> {
  for (let i = msgs.length - 1, n = 0; i >= 0 && n < 8; i--) {
    const m = msgs[i];
    if (m.role !== 'user' || m.hidden) continue;
    n++;
    const a = (m.atts ?? (m.att ? [m.att] : [])).filter((x) => x.kind === 'img').pop();
    const src = a?.data ? (a.data.startsWith('data:') ? a.data : `data:image/jpeg;base64,${a.data}`) : a?.thumb;
    if (src) return shrink(src).catch(() => '');
  }
  return '';
}
async function shrink(src: string): Promise<string> {
  const img = new Image(); img.src = src; await img.decode();
  const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.7, 0.5, 0.35]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 380000) return u; }
  return '';
}

// ───── «Спасибо, починили»: news about the person's own messages, told by their assistant ─────
interface News { id: number; kind: string; sec: string; title: string; status: string; reply: string }
let lastNews = 0;
// What this phone has told and the server still offers: `id:status:reply`. 27.12.2026 bug: lm_fb_seen failed on the live
// database, so «delivered» was never kept and the same news came into the chat at every opening of the app.
const TOLD = 'lm.fb.told';
const newsKey = (x: News) => `${x.id}:${x.status}:${x.reply}`;
/** The news not told on this phone yet. A key is forgotten once the server stops offering it, so a message that is
 *  fixed a second time is told again. */
function notTold(list: News[]): News[] {
  let told: string[] | null = null;
  try { const x = JSON.parse(localStorage.getItem(TOLD) || 'null'); if (Array.isArray(x)) told = x; } catch { /* */ }
  if (!told) {
    // First run with this code: what is in the chat was told; of several copies one stays (with the reaction, or the last).
    const chat = loadChat();
    const keep = new Map<number, AiMsg>();
    for (const m of chat) if (m.fb && !keep.get(m.fb.id)?.fb?.react) keep.set(m.fb.id, m);
    const one = chat.filter((m) => !m.fb || keep.get(m.fb.id) === m);
    const extra = chat.length - one.length;
    if (extra) { saveChat(one); const u = getUnread(); if (u) setUnread(Math.max(1, u - extra)); }
    told = list.filter((x) => keep.has(x.id)).map(newsKey);
  }
  const fresh = list.filter((x) => !told!.includes(newsKey(x)));
  try { localStorage.setItem(TOLD, JSON.stringify(list.map(newsKey))); } catch { /* private mode */ }
  return fresh;
}
// ───── «Заявка принята, уже чиним» (27.12.2026, supabase/feedback-work.sql): the team took the message to work ─────
interface Work { id: number; kind: string; title: string; at: string }
const WORK = 'lm.fb.work';
/** Told once, like the news above: this phone remembers it even if the server does not keep the mark. */
async function deliverFbWork(she: boolean, name: string): Promise<number> {
  let list: Work[] = [];
  try { list = await rpc<Work[]>('lm_fb_work', {}); } catch { return 0; } // the SQL may not be run yet
  if (!Array.isArray(list)) return 0;
  let told: string[] = [];
  try { const x = JSON.parse(localStorage.getItem(WORK) || '[]'); if (Array.isArray(x)) told = x; } catch { /* */ }
  const key = (x: Work) => `${x.id}:${x.at}`;
  const fresh = list.filter((x) => !told.includes(key(x)));
  try { localStorage.setItem(WORK, JSON.stringify(list.map(key))); } catch { /* private mode */ }
  if (!list.length) return 0;
  const C = (x: string) => (name ? `${name}, ${x}` : x.charAt(0).toUpperCase() + x.slice(1));
  const out: AiMsg[] = fresh.map((x) => {
    const what = x.title ? ` «${x.title}»` : '';
    const t = x.kind === 'idea' ? `💡 ${C(_t("твою идею взяли в работу:"))}${what}. ${_t("Как только она появится в приложении, я сразу тебе напишу.")}`
      : x.kind === 'question' ? `💬 ${C(_t("твой вопрос принят, команда уже разбирается:"))}${what}. ${_t("Как только будет ответ, я сразу тебе напишу.")}`
        : `🛠 ${C(_t("твоя заявка принята, команда уже чинит:"))}${what}. ${she ? _t("Как только починим, я сразу тебе напишу. Спасибо, что сказала!") : _t("Как только починим, я сразу тебе напишу. Спасибо, что сказал!")}`;
    return { role: 'assistant', content: t, at: Date.now() };
  });
  if (out.length) { saveChat([...loadChat(), ...out]); setUnread(getUnread() + out.length); }
  try { await rpcVoid('lm_fb_work_told', { p_ids: list.map((x) => x.id) }); } catch { /* offered again, not told twice */ }
  return out.length;
}

/** Phone side: asks at most every 10 minutes; puts the news into the chat as the assistant's messages. */
export async function deliverFbNews(she: boolean, name: string): Promise<number> {
  if (!authMe() || Date.now() - lastNews < 10 * 60000) return 0;
  lastNews = Date.now();
  await deliverFbWork(she, name);
  let list: News[] = [];
  try { list = await rpc<News[]>('lm_fb_news', {}); } catch { return 0; }
  if (!Array.isArray(list)) return 0;
  const msgs0 = notTold(list);
  if (!list.length) return 0;
  const C = (x: string) => (name ? `${name}, ${x}` : x.charAt(0).toUpperCase() + x.slice(1));
  const out: AiMsg[] = msgs0.map((x) => {
    const what = x.title ? `«${x.title}»` : '';
    const extra = x.reply ? `\n\n${x.reply}` : '';
    let t: string;
    if (x.reply && x.status !== 'done') t = `💬 ${C(_t("ответ команды на твоё сообщение"))} ${what}:\n\n${x.reply}`;
    else if (x.kind === 'idea') t = `🌿 ${C(_t("твоя идея уже в приложении!"))} ${what}${extra}\n\n${she ? _t("Джазакаллаху хайран, что подсказала!") : _t("Джазакаллаху хайран, что подсказал!")}`;
    else t = `🌿 ${C(she ? _t("хорошая новость. Ты писала:") : _t("хорошая новость. Ты писал:"))} ${what}. ${she ? _t("Мы это починили, джазакаллаху хайран, что сказала!") : _t("Мы это починили, джазакаллаху хайран, что сказал!")}${extra}`;
    return { role: 'assistant', content: t, at: Date.now(), fb: { id: x.id, kind: x.kind } };
  });
  if (out.length) { saveChat([...loadChat(), ...out]); setUnread(getUnread() + out.length); }
  try { await rpcVoid('lm_fb_seen', { p_ids: list.map((x) => x.id) }); } catch { /* offered again next time; notTold keeps it from being told twice */ }
  return out.length;
}

/** The person opened the chat with the news, and their reaction under it (supabase/feedback-seen.sql, 24.12.2026). */
export const fbRead = (ids: number[]) => rpcVoid('lm_fb_read', { p_ids: ids });
export const fbReact = (id: number, r: FbReact, text = '') => rpc<boolean>('lm_fb_react', { p_id: id, p_react: r, p_text: text });
/** The words of a reaction; for a bug the third one says that it is still broken. */
export const fbReactName = (r: FbReact, kind: string) => (r === 'jazak' ? _t("Джазакаллаху хайран") : r === 'like' ? _t("Нравится") : kind === 'bug' ? _t("Всё ещё не работает") : _t("Не совсем то"));

// ───── Owner: «Для владельца» → «Обращения» ─────
export interface FbItem {
  id: number; at: string; nick: string; anon: boolean; kind: 'bug' | 'question' | 'idea' | 'praise'; sec: string; title: string; body: string;
  device: string; errs: string; shot: boolean; lang: string; notify: boolean; status: 'new' | 'plan' | 'later' | 'done' | 'closed';
  reply: string; done_at: string | null; delivered: boolean; trig: string; same: number; err_near: { n: number; msg: string | null } | null;
}
export interface FbAdmin { items: FbItem[]; moods: Record<string, number>; counts: { new: number; bug: number; question: number; idea: number } }
export const fbAdmin = (days = 30) => rpc<FbAdmin | null>('lm_fb_admin', { p_days: days });
export const fbSet = (id: number, status: FbItem['status'] | null, reply?: string) => rpc<boolean>('lm_fb_set', { p_id: id, p_status: status, p_reply: reply ?? null });
/** Told, read, the reaction, and told that it is in work, by message id; {} while feedback-seen.sql is not run. */
export interface FbMark { work?: string | null; told: string | null; seen: string | null; react: FbReact | ''; text: string }
export const fbMarks = (days = 30) => rpc<Record<string, FbMark> | null>('lm_fb_marks', { p_days: days }).then((x) => x ?? {}).catch(() => ({} as Record<string, FbMark>));
export const fbShot = (id: number) => rpc<string | null>('lm_fb_shot', { p_id: id });
