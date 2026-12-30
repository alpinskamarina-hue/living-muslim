// How many people use a service (28.12.2026, supabase/svc-people.sql, mockup services-reviews/people), instead of «downloads».
// A number is told from 50 people on. Below that: a place on «Чаще всего открывают», or one quiet label, and most have none.
// Until the SQL is run there is no shelf and no numbers; only «Новое» and «Выбор команды» are ours and need no counting.
import { useEffect, useState } from 'react';
import { cloudMe, cloudRpc, isCloud, meRpc, serverHas } from './cloud';
import { getConsent } from './consent';
import { LANG } from './i18n';

export interface SvcPeople { /** most opened first */ top: string[]; /** popular this week */ hot: string[]; /** from 50 on */ people: Record<string, number>; /** in my circles, from 3 on */ circle: Record<string, number> }
const NONE: SvcPeople = { top: [], hot: [], people: {}, circle: {} };
const KEY = 'lm.svc.people', EV = 'lm:svcpeople', SENT = 'lm.svc.sent';
const rd = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const has = () => (isCloud ? serverHas('lm_svc_people', {}) : Promise.resolve(false));

type Kept = { at: number; uid: string; m: SvcPeople };
const who = () => cloudMe()?.uid ?? '';
/** What was kept for another person on this phone is not shown to me. */
const kept = (): Kept | null => { const k = rd<Kept | null>(KEY, null); return k && k.uid === who() ? k : null; };
let loading: Promise<void> | null = null;
function load(): Promise<void> {
  const c = kept();
  if (c && Date.now() - c.at < 3600000) return Promise.resolve();
  loading ??= has().then(async (on) => {
    if (!on) return;
    const uid = who();
    const [a, circle] = await Promise.all([cloudRpc<Omit<SvcPeople, 'circle'>>('lm_svc_people', {}), uid ? meRpc<Record<string, number>>('lm_svc_circle').catch(() => ({})) : {}]);
    wr(KEY, { at: Date.now(), uid, m: { ...NONE, ...a, circle: circle ?? {} } });
    window.dispatchEvent(new Event(EV));
  }).catch(() => {}).finally(() => { loading = null; });
  return loading;
}
export function useSvcPeople(): SvcPeople {
  const [m, setM] = useState<SvcPeople>(() => kept()?.m ?? NONE);
  useEffect(() => {
    const f = () => setM(kept()?.m ?? NONE);
    window.addEventListener(EV, f); void load();
    return () => window.removeEventListener(EV, f);
  }, []);
  return m;
}

/** Private matters: never kept by account and nothing about the circle (the server refuses them too). */
const PRIVATE = ['nikah', 'quit', 'new', 'tests', 'mentor', 'tibb', 'jobs', 'sira'];
/** I opened a service: once a day for each, only for «в твоём круге», only with the consent about faith data (the server keeps it only for people of a closed circle). */
export function tellOpened(id: string) {
  const uid = who();
  if (!uid || PRIVATE.includes(id) || !getConsent().faith) return;
  const day = new Date().toISOString().slice(0, 10), k = `${uid}|${id}`, s = rd<Record<string, string>>(SENT, {});
  if (s[k] === day) return;
  void has().then(async (on) => { if (on && await meRpc<boolean>('lm_svc_opened', { p_svc: id })) wr(SENT, { ...rd<Record<string, string>>(SENT, {}), [k]: day }); }).catch(() => {});
}

/** The consent was taken back. */
export async function forgetOpened() { try { if (who() && await has()) await meRpc('lm_svc_forget'); localStorage.removeItem(SENT); } catch { /* no connection: without circles nobody is told anything */ } }

/** The day a service came to the store: «Новое» for 45 days. Add a line with every new service. */
export const SINCE: Record<string, string> = { mentor: '2026-12-13', dua: '2026-12-24', sira: '2026-12-27', games: '2026-12-29', tibb: '2026-12-30', jobs: '2026-12-30', business: '2026-12-30' };
export const isNew = (id: string, now = Date.now()) => { const t = Date.parse(SINCE[id] ?? ''); return t <= now && now - t < 45 * 864e5; };
/** «Выбор команды»: a few on purpose; a label on everything would mean nothing. */
export const TEAM: string[] = ['azkar', 'arabic', 'videos', 'halal'];

export type Label = { k: 'n' | 'circle' | 'hot' | 'new' | 'team'; n?: number };
/** One label for a service, or none. */
export function labelOf(id: string, p: SvcPeople): Label | null {
  if (p.people[id]) return { k: 'n', n: p.people[id] };
  if (p.circle[id]) return { k: 'circle', n: p.circle[id] };
  if (p.hot.includes(id)) return { k: 'hot' };
  if (isNew(id)) return { k: 'new' };
  return TEAM.includes(id) ? { k: 'team' } : null;
}
const loc = () => (LANG === 'en' ? 'en-GB' : 'ru-RU');
export const numText = (n: number) => n.toLocaleString(loc());
/** 1 240 → «1 200+»: rounded down, so it never says more than there is. */
export const roundText = (n: number) => { if (n < 1000) return numText(n); const s = 10 ** (Math.floor(Math.log10(n)) - 1); return `${numText(Math.floor(n / s) * s)}+`; };
