// «Работа» on the phone: the answers of the form, what fits a person, saved ads, the letters. Everything here stays on this phone
// (localStorage); the server gets nothing about the person until they ask the helper for a letter or a CV.
import { accessToken } from './auth';
import { LANG, _t } from './i18n';
import { noteApps } from './jobsCircle';
import { LANDS, SRC, askLists, catsOf, landsOf, suitsJob, type Job, CAT, shapeOf } from './jobsRules';
export { landsOf };

export type How = 'remote' | 'free' | 'near';
export interface Answers { how: How[]; cats: string[]; words: string; cc: string; move: boolean; langs: string[]; pray: boolean; juma: boolean; part: boolean; hijab: boolean;
  /** countries where to look for work on site */ lands: string[]; /** languages known a little or so-so; the others are fluent */ lv: Record<string, 1 | 2>; visa: boolean; house: boolean; /** countries to be told about when their ads come */ want: string[];
  /** «Где искать» as the person chose it; without it, scopeOf reads it from the other answers */ scope?: Scope; /** the town to count kilometres from; never leaves the phone with the wishes */ city?: Town; /** how far, km; 0 = the whole country */ km?: number }
export type Scope = 'home' | 'move' | 'remote';
export interface Town { name: string; lat: number; lng: number }
/** «Только моя страна», «Моя страна и переезд» or «Только удалённо». */
export const scopeOf = (a: Answers): Scope => a.scope ?? (!a.how.length ? 'home' : !a.how.includes('near') ? 'remote' : a.lands.some((c) => c !== a.cc) ? 'move' : 'home');
/** The answers changed from outside the form: «Где искать» is read anew. */
export const reach = (a: Answers, p: Partial<Answers>): Answers => ({ ...a, ...p, scope: undefined });
export interface Letter { t: string; c: string; text: string; at: number; /** what it says, in the person's language */ gl?: string; /** gl is the whole letter, word for word (the helper) */ full?: 1 }
/** One application: wait = no answer yet, talk = an interview (`when`), yes = taken, no = refused. `r`: the reminder letter was offered and dealt with. */
export interface App { j: Job; at: number; st: 'wait' | 'talk' | 'yes' | 'no'; when?: number; r?: 1; /** by letter from the person's own mail */ m?: 1 }
/** sent: the ad was opened on its site (the person may or may not have applied there); apps: they said they did. have: papers they named. */
export interface JobsMine { a: Answers | null; saved: Job[]; gone: string[]; sent: Record<string, number>; apps: App[]; have: string[]; morning: boolean; /** the morning message also comes into «Личные» (src/jobsChat.ts) */ chat?: boolean; /** what the circle «Работа по миру» sends into it, instead of the whole form */ jc?: JcWish; me: string; cv: string; letters: Letter[]; last: number; /** the name under the letters */ name?: string; /** ads whose letter was opened in the mail, not yet marked as sent */ mailed?: string[];
  /** the phone under the helper's letters */ tel?: string;
  /** «Мои данные для отклика» (02.01.2027): the mail, the town and a link for the forms of other sites. They never leave the phone. */ em?: string; ct?: string; ln?: string;
  /** the ready answers for the form of an employer, by ad; the newest ten */ ans?: Record<string, Form & { at: number }>; /** opened on its site and not finished */ later?: string[];
  /** «Компании рядом»: ids of the places on Google Maps one wrote to, and when. Nothing else about a company may be kept. */ firms?: Record<string, number>; /** the letter to them, one for all: it names no company */ ask?: { k: string; su: string; text: string; gl: string } }
/** r: remote, e: Europe, prof: only the professions of the form (else the digests of the circle), oa: only who takes people from outside the EU, oh: only with housing. */
export interface JcWish { r: boolean; e: boolean; prof: boolean; oa: boolean; oh: boolean }
export interface Hidden { id: string; s: string; t: string; c: string; g: string; h: string; cat: string[]; u: string; r: 0 | 1; ty: string }
export interface Feed { rows: Job[]; hid: Hidden[]; miss?: string[]; off?: 1 }

const KEY = 'lm.jobs';
const NONE: JobsMine = { a: null, saved: [], gone: [], sent: {}, apps: [], have: [], morning: false, me: '', cv: '', letters: [], last: 0 };
/** Answers of 30.12.2026 had no list of countries («Можно переехать» meant all there were) and «Повар, пекарь» was one profession. */
function fresh(a: Answers): Answers {
  if (a.lands) return { ...blank(), ...a, cats: a.cats.filter((c) => CAT[c]) };
  return { ...blank(), ...a, lands: Object.keys(LANDS).filter((c) => a.move || a.cc === c), cats: a.cats.includes('cook') ? [...a.cats, 'baker'] : a.cats };
}
export const readJobs = (): JobsMine => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); const m: JobsMine = { ...NONE, ...(v && typeof v === 'object' ? v : {}) }; if (m.a) m.a = fresh(m.a); return m; } catch { return { ...NONE }; } };
export const saveJobs = (m: JobsMine) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* full */ } noteApps(m.apps.map((x) => x.j.id)); };
export const blank = (): Answers => ({ how: [], cats: [], words: '', cc: '', move: false, langs: LANG === 'en' ? ['en'] : ['ru'], pray: true, juma: false, part: false, hijab: false, lands: [], lv: {}, visa: false, house: false, want: [] });

const MEM = new Map<string, Promise<Feed | null>>();
/** One list of ads. The answer is kept while the app is open; a failure is asked again. */
export function feed(q: string): Promise<Feed | null> {
  const old = MEM.get(q);
  if (old) return old;
  const p = fetch(`/api/hit?svc=jobs&${q}`).then((r) => (r.ok ? (r.json() as Promise<Feed>) : null)).catch(() => null).then((v) => { if (!v) MEM.delete(q); return v; });
  MEM.set(q, p);
  return p;
}
export const askList = (a: Answers): string[] => askLists(a);
/** Many lists → one, without repeats. null: nothing answered. */
export async function loadAll(a: Answers): Promise<Feed | null> {
  const got = await Promise.all(askList(a).map(feed));
  if (got.length && got.every((x) => !x)) return null;
  const seen = new Set<string>(), rows: Job[] = [], hid: Hidden[] = [];
  for (const g of got) for (const j of g?.rows ?? []) { const k = `${j.t}|${j.c}|${j.g}`.toLowerCase(); if (!seen.has(k)) { seen.add(k); rows.push(j); } }
  for (const g of got) for (const h of g?.hid ?? []) if (!seen.has(h.id)) { seen.add(h.id); hid.push(h); }
  return { rows, hid, miss: got.flatMap((x) => x?.miss ?? []), ...(got.some((x) => x?.off) ? { off: 1 as const } : {}) };
}

const words = (a: Answers) => (catsOf(a.words).length ? [] : a.words.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter((w) => w.length > 3));
const isLocal = (s: string) => SRC[s]?.where !== 'remote';
/** Does this ad fit the answers? */
export const suits = (j: { t: string; s: string; cat: string[]; g: string; ty: string }, a: Answers): boolean => suitsJob(j, a, words(a));
/** A language the employer asks for and the person does not speak well enough: its id, or ''. */
export const asksLang = (j: Job, a: Answers | null) => (a ? j.lg?.find((l) => !a.langs.includes(l) || a.lv[l] === 1) : j.lg?.[0]) ?? '';
const score = (j: Job, a: Answers, now: number) => {
  const days = Math.max(0, (now - j.at * 1000) / 864e5);
  return -Math.min(days, 40) + (j.sal || j.salt ? 3 : 0) + (j.f.flex && (a.pray || a.juma) ? 5 : 0) + (j.f.pray ? 12 : 0) + (a.hijab && j.f.hijab ? 8 : 0) + (a.part && (j.f.part || j.ty === 'part') ? 9 : 0) - j.d.length * 4
    + (a.visa && j.f.abroad ? 14 : 0) + (a.house && j.f.house ? 10 : 0) - (asksLang(j, a) ? 8 : 0) + (isLocal(j.s) ? 6 : 0) + (a.how.includes('free') && j.ty === 'contract' ? 2 : 0) + (CAT[j.cat[0]] && a.cats.includes(j.cat[0]) ? 3 : 0);
};
/** The best first; at most two ads of one company among the first, the rest after. */
export function pick(rows: Job[], a: Answers, m: JobsMine, free = false): Job[] {
  const now = Date.now(), l = rows.filter((j) => (free ? j.ty === 'contract' : true) && !m.gone.includes(j.id) && suits(j, a)).map((j) => [score(j, a, now), j] as const).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
  const by: Record<string, number> = {}, first: Job[] = [], rest: Job[] = [];
  for (const j of l) { const c = j.c.toLowerCase() || j.id; by[c] = (by[c] ?? 0) + 1; (by[c] <= 2 ? first : rest).push(j); }
  return [...first, ...rest];
}

// ===== «Мои отклики» and the messages =====
const DAY = 864e5;
/** Opened on its site, and the person has not said yet whether they applied. Newest first. */
export const unsure = (m: JobsMine): Job[] => m.saved.filter((j) => m.sent[j.id] && !m.apps.some((x) => x.j.id === j.id)).sort((x, y) => m.sent[y.id] - m.sent[x.id]).slice(0, 3);
/** Opened on its site and left for later. */
export const unfinished = (m: JobsMine): Job[] => m.saved.filter((j) => m.later?.includes(j.id) && !m.sent[j.id] && !m.apps.some((x) => x.j.id === j.id));
/** Can one apply without leaving us: the employer takes letters. */
export const here = (j: Job) => Boolean(j.ml || j.m);
/** The next one to apply to: first where the letter goes from here. */
export const nextOf = (l: Job[], m: JobsMine, id: string): Job | undefined => { const r = l.filter((j) => j.id !== id && !m.sent[j.id] && !m.later?.includes(j.id) && !m.gone.includes(j.id) && !m.apps.some((x) => x.j.id === j.id)); return r.find(here) ?? r[0]; };
/** A week without an answer: time to write politely. Ads of the last two months only. */
export const quiet = (m: JobsMine, now = Date.now()) => m.apps.find((x) => x.st === 'wait' && !x.r && now - x.at > 7 * DAY && now - x.at < 60 * DAY);
/** When to remind of an interview: the evening before at 18:00; too late for that → two hours before. 0: no time left. */
export function talkAt(when: number, now = Date.now()): number {
  const d = new Date(when); d.setDate(d.getDate() - 1); d.setHours(18, 0, 0, 0);
  return d.getTime() > now ? d.getTime() : when - 2 * 36e5 > now ? when - 2 * 36e5 : 0;
}
/** What the morning message needs to know of the form; null: no profession yet. */
export const wishes = ({ a, jc }: JobsMine) => {
  const only = jc ? { five: true, oa: jc.e && jc.oa, oh: jc.e && jc.oh } : {};
  if (jc && (!jc.prof || !a?.cats.length)) return { ...only, dg: { r: jc.r, e: jc.e }, cats: [] as string[], langs: a?.langs ?? [], visa: jc.oa };
  if (!a?.cats.length) return null;
  const w = { how: a.how, cats: a.cats, lands: a.lands, langs: a.langs, lv: a.lv, cc: a.cc, visa: a.visa };
  return jc ? { ...w, ...only, how: [...(jc.r ? ['remote', 'free'] : []), ...(jc.e ? ['near'] : [])] as How[], lands: !jc.e ? [] : a.lands.length ? a.lands : Object.keys(LANDS) } : w;
};
const PUSH = 'lm.jobsPush';
/** What the server may know, and only after the person asked: the wishes of the morning message, the time and the name of an interview. True: it changed. */
export function saveJobsPush(m: JobsMine, now = Date.now()): boolean {
  const a = wishes(m), t = m.apps.filter((x) => x.st === 'talk' && x.when && x.when > now).map((x) => ({ at: talkAt(x.when!, now), w: x.when!, g: [CAT[x.j.cat[0]]?.n[LANG === 'en' ? 1 : 0] ?? x.j.t, x.j.g].filter(Boolean).join(', ').slice(0, 80) })).filter((x) => x.at).slice(0, 10);
  const v = { ...(m.morning && a ? { a, ...(m.chat ? { c: 1 } : {}) } : {}), ...(t.length ? { t } : {}) };
  try {
    const s = Object.keys(v).length ? JSON.stringify(v) : '';
    if ((localStorage.getItem(PUSH) ?? '') === s) return false;
    if (s) localStorage.setItem(PUSH, s); else localStorage.removeItem(PUSH);
    return true;
  } catch { return false; }
}

// ===== the helper: POST /api/ask op 'jobs' (api/_jobs.js) =====
export type Fail = 'signin' | 'limit' | 'net' | 'short';
export interface Check { title: string; halal: 'ok' | 'ask' | 'no'; halal_why: string; scam: 'ok' | 'ask' | 'no'; scam_why: string; says: string[]; ask: string[]; skill: string }
export interface Tr { title: string; what: string; need: string[]; give: string[]; how: string }
export interface Lett { note: string; letter: string; gloss: string }
/** The answers for the form on the employer's site, in the language of the ad; g…: what they say. */
export interface Form { note: string; why: string; exp: string; letter: string; gwhy: string; gexp: string; gloss: string }
export interface Ask { note: string; subject: string; letter: string; gloss: string }
export interface Cv { cv: string; miss: string[] }
export interface Prep { q: { q: string; tr: string; tip: string }[] }
export interface Say { good: string; fix: string; better: string }
interface Outs { check: Check; tr: Tr; letter: Lett; form: Form; ask: Ask; cv: Cv; prep: Prep; say: Say }
export async function help<K extends keyof Outs>(kind: K, body: Record<string, unknown>): Promise<Outs[K] | Fail> {
  const t = await accessToken();
  if (!t) return 'signin';
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'jobs', kind, lang: LANG, ...body }) });
    if (r.status === 401) return 'signin';
    if (r.status === 429) return 'limit';
    const j = (await r.json().catch(() => null)) as { out?: unknown; error?: string } | null;
    if (j?.error === 'short') return 'short';
    return (r.ok && (shapeOf(kind, j?.out) as Outs[K] | null)) || 'net';
  } catch { return 'net'; }
}
/** The employer's address of one ad; '' when it is not given any more. */
export async function mailOf(ml: string): Promise<{ mail: string } | Fail> {
  const t = await accessToken();
  if (!t) return 'signin';
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'jobs', kind: 'mail', ml }) });
    if (r.status === 401) return 'signin';
    if (r.status === 429) return 'limit';
    const j = (await r.json().catch(() => null)) as { mail?: unknown } | null;
    return r.ok && typeof j?.mail === 'string' ? { mail: j.mail } : 'net';
  } catch { return 'net'; }
}
/** The subject in the language of the ad. */
const SUBJ: Record<string, [string, string]> = { ru: ['Отклик на вакансию', 'Напоминание об отклике'], nl: ['Sollicitatie', 'Herinnering aan mijn sollicitatie'], de: ['Bewerbung', 'Nachfrage zu meiner Bewerbung'], uz: ['Vakansiya bo‘yicha ariza', 'Arizam haqida eslatma'], cs: ['Reakce na nabídku práce', 'Připomenutí'], sv: ['Ansökan', 'Påminnelse om min ansökan'], en: ['Application', 'Following up on my application'] };
export const subjectOf = (l: string | undefined, t: string, g: string | undefined, remind?: boolean) => `${(SUBJ[l ?? ''] ?? SUBJ.en)[remind ? 1 : 0]}: ${[t, g].filter(Boolean).join(', ')}`.replace(/\s+/g, ' ').slice(0, 140);
/** The links that open a ready letter: Gmail (its app on a phone, its site on a computer) and the mail the phone uses by itself.
 *  `long`: the text does not fit into a link, the person pastes it (it is copied at the tap). */
export function mailLinks(to: string, su: string, body: string, ua = navigator.userAgent, ios = false): { gmail: string; other: string; long: boolean } {
  const e = encodeURIComponent, nl = (s: string) => s.replace(/\r?\n/g, '\r\n'), full = e(nl(body));
  const long = full.length > (/windows/i.test(ua) ? 1800 : 7000), b = long ? '' : full, q = `subject=${e(su)}${b && `&body=${b}`}`;
  const web = `https://mail.google.com/mail/?view=cm&fs=1&to=${e(to)}&su=${e(su)}${b && `&body=${b}`}`;
  const gmail = ios ? `googlegmail://co?to=${e(to)}&${q}`
    : /android/i.test(ua) ? `intent:${to}?${q}#Intent;action=android.intent.action.SENDTO;scheme=mailto;package=com.google.android.gm;end` : web;
  return { gmail, other: `mailto:${to}?${q}`, long };
}
export const failText = (f: Fail) => (f === 'signin' ? _t("Чтобы помощник написал письмо или проверил вакансию, войди по почте.")
  : f === 'limit' ? _t("На сегодня помощи ИИ хватит. Завтра можно снова, а вакансии открыты всегда.")
    : f === 'short' ? _t("Слишком мало текста. Вставь объявление целиком или расскажи о себе подробнее.")
      : _t("Не получилось связаться. Попробуй ещё раз чуть позже."));
