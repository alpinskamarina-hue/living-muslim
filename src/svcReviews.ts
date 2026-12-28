// Ratings and reviews of the services (28.12.2026, supabase/svc-reviews.sql, mockup services-reviews): like the App Store.
// Until that SQL is run reviewsOn() is false and nothing about them is shown.
import { useEffect, useState } from 'react';
import { cloudMe, cloudRpc, isCloud, meRpc, serverHas } from './cloud';
import { accessToken, authMe } from './auth';
import { LANG, _t, nw } from './i18n';
import { tellOpened } from './svcPeople';

/** avg and s (ones … fives) come only from 5 ratings on. */
export interface SvcStat { n: number; avg: number | null; s: number[] | null }
export interface SvcReview { id: number; who: string; stars: number; body: string; at: string; answer: string; my: boolean; rep: boolean }
export interface MyReview { id: number; stars: number; body: string; status: 'ok' | 'review' | 'doubt' | 'hid'; why: '' | 'abuse' | 'ads' | 'private'; at: string; answer: string }
export interface SvcReviews { mine: MyReview | null; can: boolean; n: number; list: SvcReview[] }
export const BODY_MAX = 600;

let onP: Promise<boolean> | null = null;
export const reviewsOn = () => (onP ??= isCloud ? serverHas('lm_svc_stats', {}) : Promise.resolve(false));

const KEY = 'lm.svc.stats';
type Stats = Record<string, SvcStat>;
const kept = (): { at: number; m: Stats } | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const EV = 'lm:svcstats';
let loading: Promise<void> | null = null;
function load(force = false): Promise<void> {
  const c = kept();
  if (!force && c && Date.now() - c.at < 3600000) return Promise.resolve();
  loading ??= reviewsOn().then(async (on) => {
    if (!on) return;
    const m = await cloudRpc<Stats>('lm_svc_stats', {});
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), m: m ?? {} })); } catch { /* private mode */ }
    window.dispatchEvent(new Event(EV));
  }).catch(() => {}).finally(() => { loading = null; });
  return loading;
}
/** Ratings of every service, kept for an hour. */
export function useSvcStats(): Stats {
  const [m, setM] = useState<Stats>(() => kept()?.m ?? {});
  useEffect(() => {
    const f = () => setM(kept()?.m ?? {});
    window.addEventListener(EV, f); void load();
    return () => window.removeEventListener(EV, f);
  }, []);
  return m;
}

export const avgText = (a: number) => Number(a).toFixed(1).replace('.', LANG === 'en' ? '.' : ',');
export const ratingsN = (n: number) => nw(LANG, n, ['оценка', 'оценки', 'оценок'], ['rating', 'ratings']);
export function whenText(iso: string): string {
  const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
  const n = day(Date.now()) - day(Date.parse(iso));
  if (n <= 0) return _t("сегодня");
  if (n === 1) return _t("вчера");
  if (n < 30) return _t("{0} назад", nw(LANG, n, ['день', 'дня', 'дней'], ['day', 'days']));
  return new Date(iso).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** null = no connection. */
export const reviewsOf = (svc: string, off = 0): Promise<SvcReviews | null> =>
  cloudRpc<SvcReviews>('lm_svc_reviews_of', { p_uid: cloudMe()?.uid ?? null, p_token: cloudMe()?.token ?? null, p_svc: svc, p_off: off }).catch(() => null);

export interface RateResult { r: 'ok' | 'auth' | 'nick' | 'bad' | 'many' | 'error'; id?: number; status?: MyReview['status'] }
export async function rateSvc(svc: string, stars: number, body: string): Promise<RateResult> {
  const x = await meRpc<RateResult>('lm_svc_rate', { p_svc: svc, p_stars: stars, p_body: body.trim().slice(0, BODY_MAX) }).catch(() => null);
  if (x?.r === 'ok') { noteAsked(svc); void load(true); }
  return x ?? { r: 'error' };
}
export async function dropReview(svc: string): Promise<boolean> {
  const ok = await meRpc<boolean>('lm_svc_review_del', { p_svc: svc }).catch(() => false);
  if (ok) void load(true);
  return Boolean(ok);
}
export const reportReview = (id: number) => meRpc<boolean>('lm_svc_review_report', { p_id: id }).catch(() => false);
/** Мухтасиб reads the text now (api/_svcReviews.js); if this fails, the minute round picks it up. */
export async function handOver(id: number) {
  try { await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'svc_review_auto', id }), signal: AbortSignal.timeout(40000) }); } catch { /* the minute round */ }
}

// ---------- who has used it, and the one gentle question ----------
const DID = 'lm.svc.did', ASKED = 'lm.svc.asked', USE = 'lm.svc.use';
const rd = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
/** The service was opened on this device, from any place of the app. */
export function noteDid(id: string) { const d = rd<Record<string, 1>>(DID, {}); if (!d[id]) wr(DID, { ...d, [id]: 1 }); tellOpened(id); }
export const usedSvc = (id: string) => Boolean(rd<Record<string, 1>>(DID, {})[id] || rd<Record<string, number[]>>(USE, {})[id]?.length);
const noteAsked = (id: string) => wr(ASKED, { ...rd<Record<string, number>>(ASKED, {}), [id]: Date.now() });
export const askedNo = noteAsked;

/** Private matters and rooms by invitation: never asked about by ourselves. */
const NEVER_ASK = ['quit', 'nikah', 'sira', 'games'];
/** A service to ask about: opened on 4 different days, each one asked once, no more than one question in 2 weeks. */
export function askAbout(has: (id: string) => boolean): string | null {
  if (!isCloud || !authMe()) return null;
  const asked = rd<Record<string, number>>(ASKED, {});
  if (Object.values(asked).some((t) => Date.now() - t < 14 * 864e5)) return null;
  const days = Object.entries(rd<Record<string, number[]>>(USE, {})).map(([id, l]) => ({ id, d: new Set((Array.isArray(l) ? l : []).map((t) => new Date(t).toDateString())).size }));
  return days.filter((x) => x.d >= 4 && has(x.id) && !asked[x.id] && !NEVER_ASK.includes(x.id)).sort((a, b) => b.d - a.d)[0]?.id ?? null;
}

// ---------- the owner («Штаб» → «Отзывы») ----------
export interface AdminSvcReview { id: number; svc: string; who: string; stars: number; body: string; note: string; why: string; draft: string; answer: string; reports: number; at: string; status: MyReview['status'] }
export const svcReviewsAdmin = async (): Promise<AdminSvcReview[] | null> => ((await reviewsOn()) ? cloudRpc<AdminSvcReview[] | null>('lm_admin_svc_reviews', {}, (await accessToken()) ?? undefined) : []);
export const svcReviewAct = async (id: number, act: 'show' | 'hide' | 'answer' | 'skip', text = '') => cloudRpc<boolean>('lm_admin_svc_review_set', { p_id: id, p_act: act, p_text: text }, (await accessToken()) ?? undefined);
export const rvDoubt = (l: AdminSvcReview[] | null) => (l ?? []).filter((x) => x.status === 'doubt');
export const rvAnswer = (l: AdminSvcReview[] | null) => (l ?? []).filter((x) => x.status === 'ok' && x.draft && !x.answer);
