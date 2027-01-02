import type { AppState } from './types';

export type Lang = 'ru' | 'en';

/** The interface language. Unset: English only when the browser itself is English. */
export function langOf(_s?: AppState): Lang {
  return LANG;
}

/** `t('Пост', 'Fast')` */
export const tr = (l: Lang) => (ru: string, en: string) => (l === 'en' ? en : ru);

/** Count with a noun: n(l, 3, ['день', 'дня', 'дней'], ['day', 'days']). */
export const nw = (l: Lang, n: number, ru: [string, string, string], en: [string, string]) =>
  `${n} ${l === 'en' ? (n === 1 ? en[0] : en[1]) : ruPlural(n, ...ru)}`;

function ruPlural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  return b === 1 ? one : many;
}

export function durL(l: Lang, ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60), r = m % 60;
  if (l === 'en') return h === 0 ? `${r} min` : r ? `${h} h ${r} min` : `${h} h`;
  return h === 0 ? `${r} мин` : r ? `${h} ч ${r} мин` : `${h} ч`;
}

export const ordL = (l: Lang, n: number) => {
  if (l === 'ru') return `${n}-я`;
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
};

// ───── Whole-app translation ─────
// Every Russian UI string goes through _t() (see scripts/i18n-codemod.cjs). The language is read once at start;
// switching it in Profile reloads the app.
import { Fragment, createElement } from 'react';
/** Filled from ./en before the app starts, only when the interface is English (see main.tsx). */
let EN: Record<string, string> = {};
export const setEN = (d: Record<string, string>) => { EN = d; };

function startLang(): Lang {
  // The services' own addresses (/halal, /prayer, /qibla, /zakat, /test/…, /quran, /dua, /nikah…): every /en/… is English, the rest keeps the language picked there (RU · EN).
  try {
    const p = location.pathname;
    if (/^\/en(\/|$)/.test(p) || (/^\/app\/?$/.test(p) && new URLSearchParams(location.search).get('lang') === 'en')) return 'en';
    if (/^\/(halal|nikah|dua|tibb|jobs|business|mosques|namaz|how-to-pray|prayer|qibla|zakat|test|quran|azkar|khutba|courses|course|new|food|umrah|basket|books|ramadan|arabic|workout|ask|sira)(\/|$)/.test(p)) { const h = localStorage.getItem('lm.halal.lang'); if (h === 'ru' || h === 'en') return h; }
  } catch { /* no location */ }
  try {
    const raw = localStorage.getItem('qadam.v1') ?? localStorage.getItem('istiqama.v1');
    const l = raw ? (JSON.parse(raw)?.settings?.lang as Lang | undefined) : undefined;
    if (l === 'ru' || l === 'en') return l;
  } catch { /* storage blocked */ }
  try { return /^en\b/i.test(navigator.language) ? 'en' : 'ru'; } catch { return 'ru'; }
}

/** The app's language for this visit. */
export const LANG: Lang = startLang();
export const isEn = LANG === 'en';
/** Locale for dates and numbers. */
export const LOC = isEn ? 'en-GB' : 'ru-RU';

const look = (s: string) => {
  if (!isEn) return s;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  const v = EN[m[2]];
  return v == null ? s : m[1] + v + m[3];
};

/** A Russian UI string in the current language; {0}, {1}… are filled from the arguments. */
export function _t(s: string, ...a: unknown[]): string {
  const out = look(s);
  return a.length ? out.replace(/\{(\d+)\}/g, (_, i) => String(a[+i])) : out;
}

/** Same for JSX text with values or elements inside: false/null/undefined print nothing. */
export function _tj(s: string, ...a: unknown[]): any {
  const parts = look(s).split(/\{(\d+)\}/);
  const vals = parts.map((p, i) => (i % 2 ? a[+p] : p)).map((v) => (v == null || typeof v === 'boolean' ? '' : v));
  return vals.every((v) => typeof v !== 'object') ? vals.join('') : createElement(Fragment, null, ...(vals as any[]));
}

// ───── Texts of ours that were saved in Russian ─────
// A habit added from a template, the title of a shared service or «Участник» is saved as plain text in the language of
// that day. In the English app such a text is shown by its English again; what a person wrote himself stays as it is.
const CYR = /[А-Яа-яЁё]/;
let TPL: { p: string[]; en: string; w: number }[] | null = null;
const ownSeen = new Map<string, string>();
const ownBack = new Map<string, string>();
const names = new Map<string, string>();
/** Our Russian phrase in the current language, with values inside too («Сура {0}»); any other text comes back untouched. */
export function own<T extends string | undefined | null>(s: T, part = false): T {
  if (!isEn || !s || !CYR.test(s)) return s;
  const was = ownSeen.get(s);
  if (was !== undefined) return was as T;
  let out: string = look(s);
  if (out === s) out = names.get(s) ?? s;
  if (out === s && s.length < 300) {
    TPL ??= Object.keys(EN).filter((k) => /\{\d\}/.test(k)).map((k) => { const p = k.split(/(\{\d\})/); return { p, en: EN[k], w: p.filter((_, i) => !(i % 2)).join('').trim().length }; }).filter((x) => x.w > 2).sort((a, b) => b.w - a.w);
    const str: string = s;
    for (const t of TPL) {
      const last = t.p[t.p.length - 1];
      if (!str.startsWith(t.p[0]) || !str.endsWith(last)) continue;
      const a: Record<string, string> = {};
      let at = t.p[0].length, ok = true;
      for (let i = 1; i < t.p.length && ok; i += 2) {
        const next = t.p[i + 1], end = i + 2 >= t.p.length ? str.length - last.length : next ? str.indexOf(next, at) : -1;
        if (end < at || end === at) { ok = false; break; }
        const v = own(str.slice(at, end), true);
        if (CYR.test(v)) ok = false; else a[t.p[i]] = v;
        at = end + next.length;
      }
      if (ok && at === str.length) { out = t.en.replace(/\{\d\}/g, (k) => a[k] ?? ''); break; }
    }
  }
  if (part) return out as T; // a value inside a phrase is not a saved text by itself
  ownSeen.set(s, out);
  if (out !== s && !ownBack.has(out)) ownBack.set(out, s);
  return out as T;
}
/** More names of ours with their English (cities, src/places.ts): they stand in own() only. */
export const ownAdd = (x: [string, string][]) => { if (isEn) for (const [ru, en] of x) names.set(ru, en); };
const walk = (f: (s: string) => string, memo: WeakMap<object, unknown>) => function go<T>(v: T): T {
  if (typeof v === 'string') return f(v) as T;
  if (!v || typeof v !== 'object') return v;
  const was = memo.get(v);
  if (was !== undefined) return was as T;
  let out: any = v;
  for (const k of Object.keys(v)) {
    const x = (v as any)[k], y = go(x);
    if (y !== x) { if (out === v) out = Array.isArray(v) ? [...v] : { ...v }; out[k] = y; }
  }
  memo.set(v, out);
  return out;
};
const seen = new WeakMap<object, unknown>();
const ownAll = walk((s) => own(s), seen);
/** The parts of the app's state where our own phrases are saved as text. */
const PARTS = ['habits', 'goals', 'quits', 'plans', 'family', 'mentor', 'studyDone', 'basket', 'food', 'trip', 'pastTrips', 'umrah', 'ramadan', 'health', 'settings'] as const;
const parts = (s: AppState, go: <T>(v: T) => T): AppState => {
  let out: any = s;
  for (const k of PARTS) { const x = s[k], y = go(x); if (y !== x) { if (out === s) out = { ...s }; out[k] = y; } }
  return out;
};
/** What the English app shows and works with; the saved state keeps its own words, so the Russian app is as it was. */
export const ownState = (s: AppState): AppState => (isEn ? parts(s, ownAll) : s);
export const ownStateBack = (s: AppState): AppState => (isEn && ownBack.size ? parts(s, walk((x) => ownBack.get(x) ?? x, new WeakMap())) : s);
