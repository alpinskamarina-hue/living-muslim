// «Работа» on the phone: the answers of the form, what fits a person, saved ads, the letters. Everything here stays on this phone
// (localStorage); the server gets nothing about the person until they ask the helper for a letter or a CV.
import { accessToken } from './auth';
import { LANG, _t } from './i18n';
import { LANDS, SRC, catsOf, fits, needsLang, type Job, CAT, shapeOf } from './jobsRules';

export type How = 'remote' | 'free' | 'near';
export interface Answers { how: How[]; cats: string[]; words: string; cc: string; move: boolean; langs: string[]; pray: boolean; juma: boolean; part: boolean; hijab: boolean;
  /** countries where to look for work on site */ lands: string[]; /** languages known a little or so-so; the others are fluent */ lv: Record<string, 1 | 2>; visa: boolean; house: boolean; /** countries to be told about when their ads come */ want: string[] }
export interface Letter { t: string; c: string; text: string; at: number }
export interface JobsMine { a: Answers | null; saved: Job[]; gone: string[]; sent: Record<string, number>; me: string; cv: string; letters: Letter[]; last: number }
export interface Hidden { id: string; s: string; t: string; c: string; g: string; h: string; cat: string[]; u: string; r: 0 | 1; ty: string }
export interface Feed { rows: Job[]; hid: Hidden[]; miss?: string[]; off?: 1 }

const KEY = 'lm.jobs';
const NONE: JobsMine = { a: null, saved: [], gone: [], sent: {}, me: '', cv: '', letters: [], last: 0 };
/** Answers of 30.12.2026 had no list of countries («Можно переехать» meant all there were) and «Повар, пекарь» was one profession. */
function fresh(a: Answers): Answers {
  if (a.lands) return { ...blank(), ...a, cats: a.cats.filter((c) => CAT[c]) };
  return { ...blank(), ...a, lands: Object.keys(LANDS).filter((c) => a.move || a.cc === c), cats: a.cats.includes('cook') ? [...a.cats, 'baker'] : a.cats };
}
export const readJobs = (): JobsMine => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); const m: JobsMine = { ...NONE, ...(v && typeof v === 'object' ? v : {}) }; if (m.a) m.a = fresh(m.a); return m; } catch { return { ...NONE }; } };
export const saveJobs = (m: JobsMine) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* full */ } };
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
/** The countries whose own ads a person wants to see. */
export const landsOf = (a: Answers) => Object.keys(LANDS).filter((c) => a.how.includes('near') && a.lands.includes(c));
const little = (a: Answers) => a.langs.filter((l) => a.lv[l] === 1);
export const askList = (a: Answers): string[] => {
  const l: string[] = [], local = a.cats.filter((c) => CAT[c]?.hand || CAT[c]?.isco).slice(0, 6);
  if (a.how.includes('remote') || a.how.includes('free')) l.push('set=remote', 'set=slow');
  // Latvia is small: one list for all; the others are asked by profession
  for (const k of landsOf(a)) if (k === 'lv') l.push('set=lv'); else for (const c of local) l.push(`set=${k}&cat=${c}`);
  return l;
};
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
export function suits(j: { t: string; s: string; cat: string[]; g: string; ty: string }, a: Answers): boolean {
  const cat = !a.cats.length && !words(a).length ? true : j.cat.some((c) => a.cats.includes(c)) || words(a).some((w) => j.t.toLowerCase().includes(w));
  if (!cat) return false;
  if (isLocal(j.s)) return landsOf(a).includes(SRC[j.s].where);
  if (needsLang(j.t, a.langs, little(a))) return false;
  if (j.ty === 'contract' ? !(a.how.includes('free') || a.how.includes('remote')) : !a.how.includes('remote')) return false;
  return fits(j.g, a.cc) !== false;
}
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

// ===== the helper: POST /api/ask op 'jobs' (api/_jobs.js) =====
export type Fail = 'signin' | 'limit' | 'net' | 'short';
export interface Check { title: string; halal: 'ok' | 'ask' | 'no'; halal_why: string; scam: 'ok' | 'ask' | 'no'; scam_why: string; says: string[]; ask: string[]; skill: string }
export interface Tr { title: string; what: string; need: string[]; give: string[]; how: string }
export interface Lett { note: string; letter: string; gloss: string }
export interface Cv { cv: string; miss: string[] }
export interface Prep { q: { q: string; tr: string; tip: string }[] }
export interface Say { good: string; fix: string; better: string }
interface Outs { check: Check; tr: Tr; letter: Lett; cv: Cv; prep: Prep; say: Say }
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
export const failText = (f: Fail) => (f === 'signin' ? _t("Чтобы помощник написал письмо или проверил вакансию, войди по почте.")
  : f === 'limit' ? _t("На сегодня помощи ИИ хватит. Завтра можно снова, а вакансии открыты всегда.")
    : f === 'short' ? _t("Слишком мало текста. Вставь объявление целиком или расскажи о себе подробнее.")
      : _t("Не получилось связаться. Попробуй ещё раз чуть позже."));
