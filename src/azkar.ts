// Morning and evening adhkar («Крепость мусульманина»). Texts need a review by a knowledgeable person (imam), like the hadiths in words.ts.
// The texts are in azkarData.js (the server for ChatGPT and Claude reads them too, api/_mcp.js).
// Each item: Arabic, transliteration, meaning in our own words, source and virtue in RU and EN. The evening wording differs in a few items.
import type { AppState } from './types';
import { isEn, _t } from './i18n';
import { prayerTimes } from './prayer';
import { here } from './safar';
import { addDays, fromKey, hhmm } from './dates';
import { AZKAR_ROWS } from './azkarData.js';

export type Part = 'm' | 'e';
type L = [string, string];
export interface Dhikr {
  id: string;
  when: 'b' | Part;   // both, morning only, evening only
  n: number;          // how many times
  short?: boolean;    // in the short set
  title: L;
  ar: string; arE?: string;
  tr: L; trE?: L;
  mean: L; meanE?: L;
  src: L;
  virtue?: L;
}

export const pick = (x: L) => (isEn ? x[1] : x[0]);

export const AZKAR = AZKAR_ROWS as Dhikr[];

export type AzkarState = NonNullable<AppState['azkar']>;
export const azkarOf = (s: AppState): AzkarState => s.azkar ?? { m: [], e: [] };

/** The set for this part of the day, in order. */
export function setFor(part: Part, short: boolean) {
  return AZKAR.filter((d) => (d.when === 'b' || d.when === part) && (!short || d.short));
}

export const textOf = (d: Dhikr, part: Part) => ({
  ar: part === 'e' && d.arE ? d.arE : d.ar,
  tr: pick(part === 'e' && d.trE ? d.trE : d.tr),
  mean: pick(part === 'e' && d.meanE ? d.meanE : d.mean),
});

export const isDone = (s: AppState, day: string, part: Part) => azkarOf(s)[part].includes(day);

export function markDone(s: AppState, day: string, part: Part): AppState {
  const a = azkarOf(s);
  if (a[part].includes(day)) return s;
  return { ...s, azkar: { ...a, [part]: [...a[part], day].sort().slice(-400) } };
}

/** Days in a row with this part read, counting today if done, else from yesterday. */
export function streak(s: AppState, today: string, part: Part) {
  const set = new Set(azkarOf(s)[part]);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/**
 * Which part fits now and the line under it. Morning: from Fajr, best before sunrise, until Dhuhr.
 * Evening: from Asr, best before Maghrib, until sleep. Between Dhuhr and Asr the evening ones are next.
 */
export function azkarNow(s: AppState, today: string, now = new Date()) {
  const t = prayerTimes(here(s, today), fromKey(today));
  const ms = now.getTime();
  let part: Part, live: boolean, line: string;
  if (ms < t.fajr.getTime()) { part = 'e'; live = true; line = _t("Вечерние · можно до сна"); }
  else if (ms < t.sunrise.getTime()) { part = 'm'; live = true; line = _t("Утренние · до восхода {0}", hhmm(t.sunrise)); }
  else if (ms < t.dhuhr.getTime()) { part = 'm'; live = true; line = _t("Утренние · можно до Зухра {0}", hhmm(t.dhuhr)); }
  else if (ms < t.asr.getTime()) { part = 'e'; live = false; line = _t("Вечерние с Асра {0}", hhmm(t.asr)); }
  else if (ms < t.maghrib.getTime()) { part = 'e'; live = true; line = _t("Вечерние · до Магриба {0}", hhmm(t.maghrib)); }
  else { part = 'e'; live = true; line = _t("Вечерние · можно до сна"); }
  // Before Fajr it is still last night: the evening of yesterday.
  const day = ms < t.fajr.getTime() ? addDays(today, -1) : today;
  return { part, live, line, day, done: isDone(s, day, part) };
}

/** Habits that are about adhkar (by name), and whether one fits this part of the day. */
export function azkarHabits(s: AppState, part: Part) {
  return s.habits.filter((h) => {
    if (h.status !== 'active') return false;
    const a = h.action.toLowerCase();
    const m = /утр|morning/.test(a), e = /вечер|evening/.test(a);
    if (!/азкар|adhkar|azkar/.test(a) && !(/зикр|dhikr/.test(a) && (m || e))) return false;
    return part === 'm' ? m || !e : e || !m;
  });
}
