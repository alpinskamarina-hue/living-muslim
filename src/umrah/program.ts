import type { UmrahState } from '../types';
import type { PathModel } from './path';
import { HEART } from './path';
import { PREP } from './guide';
import { _t, _tj } from '../i18n';

// «40 → 0 → 40»: the umrah as a programme, not a reference book. Forty days before the flight
// one small task a day (a talbiya line, a lesson, a document, the savings), then the days on site,
// then forty days after to keep the state. The person picks the stage; the dates only prompt.

export const PROGRAM_DAYS = 40;

/** Each path step has its deadline, in days before the flight. */
export const STEP_DUE: Record<PathModel['steps'][number]['id'], number> = { gather: 40, dates: 35, travel: 21, docs: 14, money: 3, road: 1 };

export type TaskGo = { k: 'know'; page: 'video' | 'talbiya' | 'heart' | 'rites' } | { k: 'step'; i: number } | { k: 'docs' };

export interface DayTask {
  id: string;
  /** What kind of task: tells the screen which icon and which «done» rule. */
  kind: 'video' | 'talbiya' | 'heart' | 'deed' | 'step';
  t: string;
  s: string;
  /** Minutes, roughly. */
  min: number;
  /** Days before the flight when it should be done. */
  due: number;
  /** A prep id the person can tick right on the card. */
  tick?: string;
  go: TaskGo;
}

interface Lesson { id: string; t: string; s: number }
interface In { u: UmrahState; model: PathModel; lessons: Lesson[]; talbiyaAll: number }

const dueOf = (when: string) => parseInt(when, 10) || 7;

/** All open tasks, the most pressing first. Empty when everything is done. */
export function openTasks({ u, model, lessons, talbiyaAll }: In): DayTask[] {
  const out: DayTask[] = [];
  const watched = u.watched ?? [];
  lessons.forEach((l, i) => { if (!watched.includes(l.id)) out.push({ id: `video:${l.id}`, kind: 'video', t: _tj("Урок {0}: {1}", i + 1, l.t), s: _t("Видеоурок · Знания"), min: Math.max(3, Math.round(l.s / 60)), due: 38 - i * 2, go: { k: 'know', page: 'video' } }); });
  const known = (u.talbiyaKnown ?? []).length;
  if (known < talbiyaAll) out.push({ id: `talbiya:${known}`, kind: 'talbiya', t: _tj("Выучи {0}-ю строку тальбии", known + 1), s: _tj("Тальбия · {0} из {1} строк", known, talbiyaAll), min: 6, due: 16 - known * 2, go: { k: 'know', page: 'talbiya' } });
  for (const p of PREP) {
    if (u.prep.includes(p.id) || p.id === 'tickets') continue;
    const heart = HEART.includes(p.id);
    if (heart && (p.id === 'learn' || p.id === 'talbiya')) continue; // covered by the lessons and the talbiya lines
    out.push({ id: `prep:${p.id}`, kind: heart ? 'heart' : 'deed', t: p.text, s: heart ? _t("Сердце") : _t("Дело"), min: heart ? 5 : 15, due: dueOf(p.when), tick: p.id, go: heart ? { k: 'know', page: 'heart' } : { k: 'step', i: p.id === 'nusuk' || p.id === 'vaccine' || p.id === 'rawdah' ? 3 : 5 } });
  }
  model.steps.forEach((st, i) => {
    if (st.ok || st.id === 'gather') return;
    out.push({ id: `step:${st.id}`, kind: 'step', t: st.next, s: _tj("Путь · {0}", st.t), min: 10, due: STEP_DUE[st.id], go: st.id === 'docs' ? { k: 'docs' } : { k: 'step', i } });
  });
  return out.sort((a, b) => b.due - a.due);
}

/** Which day of the forty we are on; null when the flight is more than forty days away or there are no dates. */
export const programDay = (left: number | null) => (left === null || left > PROGRAM_DAYS || left <= 0 ? null : PROGRAM_DAYS - left + 1);

/** Consecutive days with the task done, counting back from today or yesterday. */
export function streakOf(days: string[], today: string) {
  const set = new Set(days);
  let d = Date.parse(today);
  if (!set.has(today)) d -= 86400000;
  let n = 0;
  while (set.has(new Date(d).toISOString().slice(0, 10))) { n++; d -= 86400000; }
  return n;
}

/** Monday to Sunday of this week as YYYY-MM-DD. */
export function weekOf(today: string) {
  const t = new Date(today + 'T00:00:00Z');
  const dow = (t.getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => new Date(t.getTime() + (i - dow) * 86400000).toISOString().slice(0, 10));
}
