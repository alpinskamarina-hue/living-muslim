// «Питание» as a mini-app (13.12.2026, mockup approved by Ильгиз: /mnt/project-files/food-app/mockup.png).
// The plan, the settings and the review live in state.food.app; the server (api/_foodplan.js through
// api/ask.js op 'foodplan') only asks Claude. Here: the calls, the week dates, the weight trend and forecast,
// the sunnah fasts of the coming days and the white days from the hijri calendar.
import type { AppState, FoodAppState, FoodItem, FoodState, PlanDay, PlanMeal, PlanSlot } from './types';
import { LANG, _t } from './i18n';
import { accessToken } from './auth';
import { addDays, fromKey } from './dates';
import { health, hijri, sunnahFast, wEntries, workoutKcal, round50 } from './health';
import { target } from './foodcalc';

export const SVC = 'food';
/** Photos of the plate a day without a plan (the server allows 30 to everyone, src/foodphoto.ts). */
export const FREE_PHOTOS = 3;
export const PLANS_DAY = 6;

export const appOf = (f: FoodState): FoodAppState => f.app ?? {};
export const SLOT_NAMES = (): Record<PlanSlot, string> => ({ b: _t("Завтрак"), l: _t("Обед"), d: _t("Ужин"), s: _t("Перекус") });
export const SLOT_ICON: Record<PlanSlot, string> = { b: '🌅', l: '🍲', d: '🥗', s: '🍎' };

export type Fail = 'signin' | 'limit' | 'net' | 'refused';
const isFail = (x: unknown): x is Fail => x === 'signin' || x === 'limit' || x === 'net' || x === 'refused';
export { isFail };

/** One call of the food planner; a word on failure instead of an object. */
export async function call<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T | Fail> {
  const t = await accessToken();
  if (!t) return 'signin';
  try {
    const r = await fetch('/api/ask', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'foodplan', lang: LANG, ...body }) });
    if (r.status === 401) return 'signin';
    if (r.status === 429) return 'limit';
    if (!r.ok) return 'net';
    const j = await r.json().catch(() => null);
    if (!j || j.refused) return 'refused';
    return j as T;
  } catch { return 'net'; }
}

/** What the planner needs to know about the person, the same for every kind. */
export function personCtx(s: AppState, f: FoodState, today: string) {
  const a = appOf(f);
  const t = target(s, f, today);
  const names = Object.keys(f.log ?? {}).sort().slice(-14).flatMap((d) => (f.log?.[d] ?? []).map((x) => x.n));
  const likes = [...new Set(names)].slice(-20);
  const h = hijri(fromKey(today));
  return { mode: f.mode ?? 'mera', target: t ? { k: t.k, p: t.p, floor: t.floor } : null, sex: f.body?.sex ?? s.settings.me ?? 'm', age: f.body?.age, budget: a.budget, avoid: a.avoid, likes, fixes: (a.fixes ?? []).slice(-4), ramadan: h?.month === 9 };
}

/** Monday of the week that holds the day (weeks run Monday to Sunday, as in the mockup). */
export const weekFrom = (today: string) => addDays(today, -((fromKey(today).getDay() + 6) % 7));
export const weekDates = (from: string) => Array.from({ length: 7 }, (_, i) => addDays(from, i));
/** The 7 days a new plan covers: today and the next six. */
export const planDates = (today: string) => weekDates(today);

/** Does the person want to fast on that day, by their preference (пн/чт, white days, Ramadan only)? */
export function fastOn(d: string, pref: FoodAppState['fastPref']): string | null {
  const date = fromKey(d);
  const h = hijri(date);
  if (h?.month === 9) return _t("Рамадан");
  if (pref === 'ram') return null;
  const why = sunnahFast(date);
  if (!why) return null;
  const white = h ? h.day >= 13 && h.day <= 15 : false;
  const special = h ? (h.month === 12 && h.day === 9) || (h.month === 1 && (h.day === 9 || h.day === 10)) : false;
  if (pref === 'white') return white || special ? why : null;
  // Default «пн и чт»: Mondays and Thursdays, plus Arafa and Ashura.
  return white ? null : why;
}

/** The days a plan asks for: the fast and the training (a day with a workout logged on that weekday in the last 2 weeks). */
export function planDaysCtx(s: AppState, f: FoodState, today: string, dates: string[]) {
  const h = health(s);
  const w = lastWeightOf(f) ?? 70;
  return dates.map((d) => {
    const wd = fromKey(d).getDay();
    const trained = [7, 14].map((n) => addDays(d, -n)).some((p) => wEntries(h, p).length > 0 && fromKey(p).getDay() === wd);
    const extra = trained ? round50(Math.max(150, workoutKcal(h, [7, 14].map((n) => addDays(d, -n)).find((p) => wEntries(h, p).length > 0) ?? d, w))) : 0;
    const fast = fastOn(d, appOf(f).fastPref);
    return { d, ...(trained ? { train: true, extra } : {}), ...(fast ? { fast } : {}) };
  });
}

export const lastWeightOf = (f: FoodState) => { const e = Object.entries(f.weight).sort(([a], [b]) => (a < b ? -1 : 1)); return e.length ? e[e.length - 1][1] : undefined; };
export const firstWeightOf = (f: FoodState) => { const e = Object.entries(f.weight).sort(([a], [b]) => (a < b ? -1 : 1)); return e.length ? e[0] : undefined; };

/** Weight trend in kg a week over the last 28 days (least squares); null with fewer than 2 points. */
export function trend(f: FoodState, today: string): number | null {
  const from = addDays(today, -28);
  const pts = Object.entries(f.weight).filter(([d]) => d >= from && d <= today).map(([d, w]) => [(fromKey(d).getTime() - fromKey(from).getTime()) / 86400000, w] as [number, number]);
  if (pts.length < 2) return null;
  const n = pts.length, sx = pts.reduce((a, p) => a + p[0], 0), sy = pts.reduce((a, p) => a + p[1], 0);
  const sxx = pts.reduce((a, p) => a + p[0] * p[0], 0), sxy = pts.reduce((a, p) => a + p[0] * p[1], 0);
  const den = n * sxx - sx * sx;
  if (!den) return null;
  return Math.round(((n * sxy - sx * sy) / den) * 7 * 100) / 100;
}

/** «При таком темпе цель к …»: the day the goal is reached, or null when the trend goes the wrong way. */
export function forecast(f: FoodState, today: string): string | null {
  const w = lastWeightOf(f), g = f.goal, t = trend(f, today);
  if (w === undefined || !g || t === null || Math.abs(t) < 0.05) return null;
  const left = g - w;
  if (Math.sign(left) !== Math.sign(t)) return null;
  const weeks = left / t;
  if (weeks > 104) return null;
  return addDays(today, Math.round(weeks * 7));
}

/** The next «white days» (13–15 of a hijri month) from today: first and last day, within 60 days. */
export function nextWhiteDays(today: string): { from: string; to: string; month: number } | null {
  let from = '';
  for (let i = 0; i < 60; i++) {
    const d = addDays(today, i);
    const h = hijri(fromKey(d));
    if (!h) return null;
    if (h.month === 9) continue;
    if (h.day === 13 && !from) from = d;
    if (h.day === 15 && from) return { from, to: d, month: h.month };
    if (h.day > 15 && from) return { from, to: addDays(d, -1), month: h.month };
  }
  return null;
}

export const HIJRI_MONTHS = (): string[] => [_t("мухаррам"), _t("сафар"), _t("раби аль-авваль"), _t("раби ас-сани"), _t("джумада аль-уля"), _t("джумада аль-ахира"), _t("раджаб"), _t("шаабан"), _t("рамадан"), _t("шавваль"), _t("зуль-када"), _t("зуль-хиджа")];

/** The plan's day, if the plan covers that date. */
export const planDay = (a: FoodAppState, d: string): PlanDay | undefined => a.week?.days.find((x) => x.d === d);
export const planLive = (a: FoodAppState, today: string) => Boolean(a.week && a.week.days.some((x) => x.d >= today));
/** The planned meal for a slot of the day (the first snack when asked for one). */
export const planMeal = (day: PlanDay | undefined, s: PlanSlot): PlanMeal | undefined => day?.meals.find((m) => m.s === s);

/** A log line from a planned meal («Съел это»). */
export const itemOfMeal = (m: PlanMeal, slot: 'b' | 'l' | 'd'): FoodItem => ({ id: `pl-${Date.now().toString(36)}`, n: m.n, g: 0, k: m.k, p: m.p, f: 0, c: 0, m: slot });

/** kcal eaten on a day. */
export const eatenKcal = (f: FoodState, d: string) => (f.log?.[d] ?? []).reduce((a, x) => a + (x.k || 0), 0);
/** kcal planned for a day. */
export const plannedKcal = (a: FoodAppState, d: string) => (planDay(a, d)?.meals ?? []).reduce((s, m) => s + m.k, 0);

/** The ids kept in food.sunna besides the sunnah foods: the adab marks of the day. */
export const ADAB_IDS = { bism: 'adab-bism', right: 'adab-right', third: 'adab-third' } as const;

/** Lines of the week for the Friday review: plan vs eaten, late eating, fast, training, bismillah, «переел». */
export function reviewCtx(s: AppState, f: FoodState, from: string, to: string) {
  const a = appOf(f);
  const h = health(s);
  const days = weekDates(from).filter((d) => d <= to).map((d) => {
    const log = f.log?.[d] ?? [];
    const eaten = log.reduce((x, y) => x + (y.k || 0), 0);
    return { d, plan: plannedKcal(a, d) || undefined, eaten: eaten || undefined, late: f.clean[d] && f.rules.includes('late') ? !f.clean[d].includes('late') : undefined, fast: Boolean(h.fasts[d]) || undefined, train: wEntries(h, d).length > 0 || undefined, bism: f.sunna[d]?.includes(ADAB_IDS.bism) || undefined, over: Object.values(f.meals[d] ?? {}).includes(3) || undefined };
  });
  const ws = Object.entries(f.weight).filter(([d]) => d >= addDays(from, -7) && d <= to).sort(([x], [y]) => (x < y ? -1 : 1));
  const weight = ws.length >= 2 ? `${ws[0][1]} → ${ws[ws.length - 1][1]} kg (${ws[0][0]} → ${ws[ws.length - 1][0]})` : ws.length === 1 ? `${ws[0][1]} kg on ${ws[0][0]}` : '';
  const rules = f.rules.map((id) => `${id}: ${days.filter((x) => f.clean[x.d]?.includes(id)).length}/${days.length} days`);
  return { week: days, weight, rules, from, to, prevFix: a.review?.ok ? a.review.fix : undefined };
}

/** Friday from Maghrib, or Saturday: the review of the week that ends is due when there is something to review. */
export function reviewDue(f: FoodState, today: string): string | null {
  const wd = fromKey(today).getDay();
  if (wd !== 5 && wd !== 6 && wd !== 0) return null;
  const from = weekFrom(today);
  if (appOf(f).review?.week === from) return null;
  const logged = weekDates(from).filter((d) => d <= today && ((f.log?.[d] ?? []).length > 0 || f.meals[d])).length;
  return logged >= 3 ? from : null;
}
