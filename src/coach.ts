// «Тренировки» as the mini-app «Личный тренер» (13.12.2026, variant В, mockup approved by Ильгиз:
// /mnt/project-files/workout-app/mockup.png). Everything lives in state.health.coach on the phone. The week plan is
// made here without AI (always works, also offline) and, with the tariff, by Claude (api/_coach.js through
// api/ask.js op 'coach'). Here: the week generator, the load that follows «Как прошло?», the records, the Friday
// review context and the calls.
import type { AppState, CoachDay, CoachGoal, CoachPlace, CoachState, CoachWeek, CoachWhen, HealthState } from './types';
import { LANG, _t, _tj } from './i18n';
import { accessToken } from './auth';
import { addDays, fromKey } from './dates';
import { WORKOUTS, health, hijri, ownEntry, patchHealth, wEntries, weekStart, workoutMin, type Workout } from './health';
import { fastOn } from './foodApp';
import { isSister, mamaOf, sisNow } from './sisters';
import { lastWeight } from './foodcalc';

export const SVC = 'workout';
export type Fail = 'signin' | 'limit' | 'net' | 'refused';
export const isFail = (x: unknown): x is Fail => x === 'signin' || x === 'limit' || x === 'net' || x === 'refused';

export const coachOf = (h: HealthState): CoachState => h.coach ?? {};
export const patchCoach = (s: AppState, fn: (c: CoachState) => Partial<CoachState>): AppState =>
  patchHealth(s, (h) => ({ coach: { ...coachOf(h), ...fn(coachOf(h)) } }));

export const GOALS = (): { id: CoachGoal; l: string; d: string }[] => [
  { id: 'lose', l: _t("Похудеть"), d: _t("Больше движения, круги и ходьба") },
  { id: 'strength', l: _t("Стать сильнее"), d: _t("Сила всего тела, отдых между днями") },
  { id: 'back', l: _t("Здоровая спина"), d: _t("Корпус, осанка, без нагрузки на позвоночник") },
  { id: 'endure', l: _t("Выносливость"), d: _t("Кардио и ноги, дольше и спокойнее") },
  { id: 'soft', l: _t("Мягко, для себя"), d: _t("Растяжка, дыхание, лёгкое движение") },
];
export const PLACES = (): { id: CoachPlace; l: string }[] => [
  { id: 'home', l: _t("Дома") }, { id: 'gym', l: _t("В зале") }, { id: 'out', l: _t("На улице") },
];
export const WHENS = (): { id: CoachWhen; l: string; a: string }[] => [
  { id: 'fajr', l: _t("Фаджр"), a: _t("после Фаджра") }, { id: 'dhuhr', l: _t("Зухр"), a: _t("после Зухра") }, { id: 'asr', l: _t("Аср"), a: _t("после Асра") },
  { id: 'maghrib', l: _t("Магриб"), a: _t("после Магриба") }, { id: 'isha', l: _t("Иша"), a: _t("после Иши") },
];
export const LIMITS = (sister: boolean): { id: string; l: string }[] => [
  { id: 'knees', l: _t("Колени") }, { id: 'back', l: _t("Спина") }, { id: 'pressure', l: _t("Давление") },
  ...(sister ? [{ id: 'preg', l: _t("Беременность") }, { id: 'post', l: _t("После родов") }] : []),
];
/** «после Асра». */
export const afterName = (w?: CoachWhen) => WHENS().find((x) => x.id === w)?.a ?? _t("после Фаджра");

/** Monday = 0. Training days by how many a week; Friday (4) stays free for jumu'ah. */
const PATTERN: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 5], 4: [0, 1, 3, 5], 5: [0, 1, 2, 3, 5] };
const SIS: Record<string, string> = { strength: 'sis-strength', back: 'sis-back', morning: 'sis-soft' };

/** The app's timer workouts for this goal, in the order of the week. */
function rotation(goal: CoachGoal, sister: boolean, limits: string[]): string[] {
  if (limits.includes('preg')) return ['sis-preg', 'stretch'];
  if (limits.includes('post')) return ['sis-post', 'sis-soft'];
  const base: Record<CoachGoal, string[]> = {
    lose: ['strength', 'cardio', 'core', 'legs'],
    strength: ['strength', 'legs', 'core'],
    back: ['back', 'core', 'stretch'],
    endure: ['cardio', 'legs', 'cardio', 'core'],
    soft: sister ? ['sis-soft', 'sis-back', 'stretch'] : ['back', 'stretch', 'morning'],
  };
  let r = base[goal];
  if (sister) r = r.map((id) => SIS[id] ?? id);
  // Knees: no legs day, the back day instead; pressure: no cardio day.
  if (limits.includes('knees')) r = r.map((id) => (id === 'legs' ? (sister ? 'sis-back' : 'back') : id));
  if (limits.includes('pressure')) r = r.map((id) => (id === 'cardio' ? 'core' : id));
  return r;
}

export const wById = (id?: string) => WORKOUTS.find((w) => w.id === id);
/** Rounds that fit the minutes the person gave. */
export const roundsFor = (w: Workout, min: number) => Math.max(1, Math.min(5, Math.round(min / Math.max(1, workoutMin({ ...w, rounds: 1 })))));

const OWN: Record<CoachGoal, { gym: string[]; out: string[]; tg: string; to: string }> = {
  lose: { gym: [_t("Разминка на дорожке 5 мин"), _t("Присед в тренажёре 3×12"), _t("Тяга верхнего блока 3×12"), _t("Жим гантелей 3×12"), _t("Велотренажёр 10 мин")], out: [_t("Быстрая ходьба 10 мин"), _t("Лёгкий бег 1 мин / шаг 2 мин × 6"), _t("Растяжка 5 мин")], tg: 'gym', to: 'run' },
  strength: { gym: [_t("Присед 4×6–8"), _t("Жим лёжа 4×6–8"), _t("Тяга штанги в наклоне 3×8"), _t("Планка 3×40 сек")], out: [_t("Подтягивания 4 подхода"), _t("Отжимания на брусьях 4 подхода"), _t("Выпады 3×10 на ногу")], tg: 'gym', to: 'other' },
  back: { gym: [_t("Гиперэкстензия 3×12"), _t("Тяга верхнего блока 3×12"), _t("Ягодичный мост 3×12"), _t("Растяжка спины 5 мин")], out: [_t("Ходьба 20 мин, спина прямая"), _t("Вис на турнике 3×20 сек"), _t("Растяжка 5 мин")], tg: 'gym', to: 'walk' },
  endure: { gym: [_t("Гребной тренажёр 10 мин"), _t("Велотренажёр 15 мин"), _t("Присед с гантелями 3×15")], out: [_t("Бег в спокойном темпе 20–30 мин"), _t("Ускорения 6×20 сек"), _t("Растяжка 5 мин")], tg: 'gym', to: 'run' },
  soft: { gym: [_t("Ходьба на дорожке 15 мин"), _t("Растяжка на коврике 10 мин"), _t("Лёгкая тяга блока 2×12")], out: [_t("Спокойная прогулка 30 мин"), _t("Растяжка в парке 5 мин")], tg: 'gym', to: 'walk' },
};

/** Does the person fast that day? Ramadan always; the sunnah fasts only when «Питание» knows the person fasts them. */
export function fastDay(s: AppState, d: string): string | null {
  const h = hijri(fromKey(d));
  if (h?.month === 9) return _t("Рамадан");
  if (health(s).fasts[d]) return _t("Пост");
  const fa = s.food?.app;
  return fa?.started ? fastOn(d, fa.fastPref) : null;
}

/** The week from Monday, made here: the same goal, place, minutes and days as the AI would get. */
export function localWeek(s: AppState, from: string): CoachWeek {
  const c = coachOf(health(s));
  const goal = c.goal ?? 'strength', place = c.place ?? 'home', min = c.min ?? 20, n = Math.min(5, Math.max(2, c.days ?? 3));
  const sister = isSister(s), limits = c.limits ?? [];
  const rot = rotation(goal, sister, limits);
  const train = PATTERN[n];
  let k = 0;
  const days: CoachDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(from, i);
    const fast = fastDay(s, d);
    if (!train.includes(i)) {
      const note = i === 4 ? _t("Джума: отдых, прогулка до мечети") : goal === 'lose' ? _t("6–8 тысяч шагов, прогулка после Асра") : _t("Тело растёт, пока отдыхает");
      return { d, kind: 'rest', title: _t("Отдых"), min: 0, note };
    }
    const light = Boolean(fast);
    const when: CoachWhen | undefined = fast ? 'maghrib' : c.when;
    // Gym or outside: every second training day there, the others at home with the timer (core and back).
    if (place !== 'home' && !light && k % 2 === 0) {
      k++;
      const o = OWN[goal];
      const todo = place === 'gym' ? o.gym : o.out;
      return { d, kind: 'own', type: place === 'gym' ? o.tg : o.to, title: place === 'gym' ? _t("Зал") : _t("На улице"), todo, min: Math.max(min, 30), when };
    }
    const id = light ? (sister ? 'sis-soft' : 'stretch') : rot[k++ % rot.length];
    const w = wById(id)!;
    const m = light ? Math.min(min, 15) : min;
    return { d, kind: 'w', wid: id, rounds: roundsFor(w, m), title: w.title, min: Math.max(5, workoutMin({ ...w, rounds: roundsFor(w, m) })), when, light: light || undefined, note: fast ? _tj("{0}: легче и после ифтара", fast) : undefined };
  });
  const gl = GOALS().find((g) => g.id === goal)?.l ?? '';
  return { from, goal: _tj("{0} · {1} тренировки по {2} мин", gl, n, min), days, at: Date.now() };
}

export const weekLive = (c: CoachState, today: string) => Boolean(c.week && c.week.from === weekStart(today));
export const dayOf = (c: CoachState, d: string) => c.week?.days.find((x) => x.d === d);

/** The workout to run for a plan day: the rounds of the plan, the work seconds moved by the load (±5 s a step). */
export function runnable(c: CoachState, day: CoachDay): Workout | null {
  const w = wById(day.wid);
  if (!w) return null;
  const load = Math.max(-3, Math.min(3, c.load ?? 0));
  const tired = Boolean(c.tired);
  return { ...w, rounds: Math.max(1, (day.rounds ?? w.rounds) - (tired ? 1 : 0)), ex: w.ex.map((e) => ({ ...e, sec: Math.max(15, e.sec + (tired ? -10 : load * 5)) })) };
}

/** Was the plan day done? An entry of that workout (or any own one on an own day) on that date. */
export function doneOn(h: HealthState, day: CoachDay) {
  const es = wEntries(h, day.d);
  if (day.kind === 'w') return es.some((e) => e.timer === day.wid) || (day.light ? es.length > 0 : false);
  if (day.kind === 'own') return es.some((e) => !e.timer);
  return false;
}

/** «Как прошло?»: easy → a bit harder, hard → a bit easier; «что-то болело» → softer days until the next answer. */
export function rate(c: CoachState, d: string, r: 1 | 2 | 3 | 4, wid: string): Partial<CoachState> {
  const load = Math.max(-3, Math.min(3, (c.load ?? 0) + (r === 1 ? 1 : r === 3 ? -1 : r === 4 ? -1 : 0)));
  return { load, rates: { ...(c.rates ?? {}), [d]: { r, w: wid } }, tired: r === 4 ? _t("что-то болело") : r === 1 || r === 2 ? undefined : c.tired };
}
/** The own day done in one tap: the plan lines become an entry «Зал, 45 мин». */
export const ownDone = (day: CoachDay) => ownEntry(day.type ?? 'gym', day.min, 2, day.title === _t("Зал") || day.title === _t("На улице") ? undefined : day.title);

// ───── Records ─────
export const REC = (): { id: string; l: string; u: string }[] => [
  { id: 'push', l: _t("Отжимания подряд"), u: _t("раз") },
  { id: 'plank', l: _t("Планка"), u: _t("сек") },
  { id: 'squat', l: _t("Приседания за минуту"), u: _t("раз") },
];
export const best = (c: CoachState, id: string): [string, number] | null => {
  const e = Object.entries(c.recs?.[id] ?? {}).sort((a, b) => b[1] - a[1]);
  return e.length ? e[0] : null;
};
export const firstRec = (c: CoachState, id: string): [string, number] | null => {
  const e = Object.entries(c.recs?.[id] ?? {}).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return e.length ? e[0] : null;
};

// ───── Friday review ─────
export const reviewDue = (c: CoachState, today: string) => {
  const wd = fromKey(today).getDay();
  return (wd === 5 || wd === 6 || wd === 0) && c.started && c.started < today && c.review?.week !== weekStart(today);
};

export function personCtx(s: AppState) {
  const h = health(s), c = coachOf(h);
  const f = s.food;
  return {
    sex: isSister(s) ? 'f' : 'm', age: f?.body?.age, weight: f ? lastWeight({ ...f, weight: f.weight ?? {} }) : undefined,
    goal: c.goal ?? 'strength', place: c.place ?? 'home', min: c.min ?? 20, days: c.days ?? 3, when: c.when ?? 'fajr',
    limits: [...(c.limits ?? []), ...(isSister(s) && sisNow(s) ? ['period days: soft only'] : []), ...(mamaOf(s)?.k === 'preg' && !(c.limits ?? []).includes('preg') ? ['preg'] : [])],
    load: c.load ?? 0, tired: c.tired, fixes: (c.fixes ?? []).slice(-4),
  };
}

export function catalog(s: AppState) {
  const sister = isSister(s);
  return WORKOUTS.filter((w) => sister || !w.sis).map((w) => ({ id: w.id, t: w.title, m: workoutMin({ ...w, rounds: 1 }), f: Boolean(w.sis) }));
}

const WDN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function datesCtx(s: AppState, from: string, today: string) {
  const h = health(s);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(from, i);
    return { d, wd: WDN[fromKey(d).getDay()], fast: fastDay(s, d) ?? '', done: d <= today ? wEntries(h, d).map((e) => e.name).join(', ') : '' };
  });
}

export function reviewCtx(s: AppState, from: string) {
  const h = health(s), c = coachOf(h);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(from, i);
    const p = dayOf(c, d);
    const es = wEntries(h, d);
    const sl = h.sleep[d];
    const sleep = sl ? (() => { const [a, b] = [sl.bed, sl.wake].map((t) => { const [x, y] = t.split(':').map(Number); return x * 60 + y; }); const m = b - a <= 0 ? b - a + 1440 : b - a; return Math.round(m / 6) / 10; })() : 0;
    return { d, plan: p && p.kind !== 'rest' ? p.title : '', done: es.length > 0, min: es.reduce((a, e) => a + (e.min ?? 30), 0), rate: c.rates?.[d]?.r ?? 0, fast: Boolean(fastDay(s, d)), sleep };
  });
  const recs = REC().map((r) => { const b = best(c, r.id); return b ? `${r.l} ${b[1]} ${r.u}` : ''; }).filter(Boolean).join(', ');
  return { from, to: addDays(from, 6), week, recs, prevFix: c.review?.fix ?? '' };
}

/** POST /api/ask op 'coach'. */
export async function call<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T | Fail> {
  const t = await accessToken();
  if (!t) return 'signin';
  try {
    const r = await fetch('/api/ask', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'coach', lang: LANG, ...body }) });
    if (r.status === 401) return 'signin';
    if (r.status === 429) return 'limit';
    if (!r.ok) return 'net';
    const j = await r.json().catch(() => null);
    if (!j || j.refused) return 'refused';
    return j as T;
  } catch { return 'net'; }
}

export const failText = (f: Fail) => f === 'signin' ? _t("Войди, чтобы план составил ИИ. Пока держим план без ИИ.")
  : f === 'limit' ? _t("На сегодня ИИ-планов хватит. Завтра можно снова.")
  : _t("Не получилось связаться. Держим план без ИИ, попробуй позже.");
