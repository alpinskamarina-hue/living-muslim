import type { Anchor, AppState } from './types';
import { addDays } from './dates';
import { _t } from './i18n';

/** Groups the person can switch on or off in «Что отмечать». */
export type SunnahGroup = 'rawatib' | 'witr' | 'duha' | 'tahajjud' | 'extra' | 'today';
export type SunnahPrefs = Partial<Record<SunnahGroup, boolean>>;

/** Default: rawatib, witr and duha on; tahajjud and the extra (not muakkada) ones off; the row on Today on. */
const DEF: Record<SunnahGroup, boolean> = { rawatib: true, witr: true, duha: true, tahajjud: false, extra: false, today: true };

export interface SunnahItem { id: string; at: Anchor; rak: number; g: Exclude<SunnahGroup, 'today'>; label: () => string; sub?: () => string }

/** In prayer order. Duha stands at Fajr (after sunrise); witr and tahajjud at Isha. */
export const SUNNAH: SunnahItem[] = [
  { id: 'fajr_b', at: 'fajr', rak: 2, g: 'rawatib', label: () => _t("2 до") },
  { id: 'duha', at: 'fajr', rak: 2, g: 'duha', label: () => _t("Духа"), sub: () => _t("после восхода") },
  { id: 'dhuhr_b', at: 'dhuhr', rak: 4, g: 'rawatib', label: () => _t("4 до") },
  { id: 'dhuhr_a', at: 'dhuhr', rak: 2, g: 'rawatib', label: () => _t("2 после") },
  { id: 'asr_b', at: 'asr', rak: 4, g: 'extra', label: () => _t("4 до") },
  { id: 'maghrib_a', at: 'maghrib', rak: 2, g: 'rawatib', label: () => _t("2 после") },
  { id: 'isha_b', at: 'isha', rak: 4, g: 'extra', label: () => _t("4 до") },
  { id: 'isha_a', at: 'isha', rak: 2, g: 'rawatib', label: () => _t("2 после") },
  { id: 'witr', at: 'isha', rak: 3, g: 'witr', label: () => _t("Витр") },
  { id: 'tahajjud', at: 'isha', rak: 2, g: 'tahajjud', label: () => _t("Тахаджуд"), sub: () => _t("ночью") },
];
export const RAWATIB = SUNNAH.filter((x) => x.g === 'rawatib');
export const RAWATIB_RAK = RAWATIB.reduce((n, x) => n + x.rak, 0); // 12

export const sunnahPrefs = (s: AppState): Record<SunnahGroup, boolean> => ({ ...DEF, ...(s.sunnahSet ?? {}) });

export const setSunnahPref = (s: AppState, g: SunnahGroup, v: boolean): AppState => ({ ...s, sunnahSet: { ...(s.sunnahSet ?? {}), [g]: v } });

/** Items switched on, optionally only at one prayer. */
export function sunnahShown(s: AppState, at?: Anchor): SunnahItem[] {
  const p = sunnahPrefs(s);
  return SUNNAH.filter((x) => p[x.g] && (!at || x.at === at));
}

export const sunnahDone = (s: AppState, day: string, id: string) => Boolean(s.sunnah?.[day]?.includes(id));

export function toggleSunnah(s: AppState, day: string, id: string): AppState {
  const l = s.sunnah?.[day] ?? [];
  const next = l.includes(id) ? l.filter((x) => x !== id) : [...l, id];
  const all = { ...(s.sunnah ?? {}) };
  if (next.length) all[day] = next; else delete all[day];
  return { ...s, sunnah: all };
}

/** Rak‘ahs of the 12 rawatib prayed that day. */
export const rawatibRak = (s: AppState, day: string) => RAWATIB.filter((x) => sunnahDone(s, day, x.id)).reduce((n, x) => n + x.rak, 0);

/** Days in a row with all 12; today counts only when already complete. */
export function rawatibStreak(s: AppState, today: string) {
  let n = 0;
  let d = rawatibRak(s, today) === RAWATIB_RAK ? today : addDays(today, -1);
  while (rawatibRak(s, d) === RAWATIB_RAK && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}

/** The short line after a tap, e.g. «Сунна Зухра ✓ · 8 из 12 ракаатов сегодня». */
const OF: Record<Anchor, () => string> = {
  fajr: () => _t("Сунна Фаджра"), dhuhr: () => _t("Сунна Зухра"), asr: () => _t("Сунна Асра"), maghrib: () => _t("Сунна Магриба"), isha: () => _t("Сунна Иша"),
};
export function sunnahLine(s: AppState, day: string, it: SunnahItem): string {
  if (it.g === 'rawatib') return _t("{0} ✓ · {1} из {2} ракаатов сегодня", OF[it.at](), rawatibRak(s, day), RAWATIB_RAK);
  return _t("{0} ✓", it.label());
}
