// What the person's assistant (Юсуф / Марьям) may write about once a day (25.12.2026, Ильгиз: «не только о намазах, а
// вообще обо всём сервисе»). The phone picks the topics and sends only their codes; the words are on the server
// (api/_tips.js). Health, «Хочу оставить», «Мой цикл» and Никах are never among them: a notification is seen by others.
import type { AppState, ReminderPrefs } from './types';
import type { GoTo } from './guide';
import { myCircles } from './cloud';
import { tgOn } from './tgRemind';
import { secOpened } from './secOpened';

const DAY = 864e5;
const MAX = 20; // as in cleanCodes (api/_tips.js)

/** Screens a notification may open: /app/?go=to&s=<key> (the keys of `go` in api/_tips.js). */
export const TIP_GO: Record<string, GoTo> = {
  habits: { tab: 'today' }, add_habit: { add: true }, quran: { practice: 'quran' }, goals: { tab: 'progress' }, books: { practice: 'books' },
  languages: { practice: 'langs' }, courses: { practice: 'videos' }, azkar: { practice: 'azkar' }, circle: { tab: 'circle' }, sadaqa: { practice: 'sadaqa' },
  tests: { practice: 'tests' }, halal: { open: 'halal' }, ai: { assistant: true }, ramadan_nights: { ramadan: true },
  // these open the sheet «Что это · Какая тебе польза · Как начать» first
  x_safar: { explain: 'safar' }, x_umrah: { explain: 'umrah' }, x_jobs: { explain: 'jobs' }, x_business: { explain: 'business' }, x_mentor: { explain: 'mentor' },
};

/** Two topics the person has started, then one they have not tried, and so on; the server takes the next one each day. */
export function tipCodes(st: AppState, today: string): string[] {
  const recent = (d?: string, n = 60) => Boolean(d) && Date.parse(today) - Date.parse(d!) < n * DAY;
  const go: string[] = [], add: string[] = [];
  const either = (on: boolean, c: string, t: string) => { if (on) go.push(c); else add.push(t); };
  either(st.habits.some((h) => h.status === 'active'), 'c_habits', 't_habit');
  either(Boolean(st.quran && (st.quran.surah > 1 || st.quran.ayah > 1)), 'c_quran', 't_quran');
  either((st.goals ?? []).some((g) => g.status === 'active'), 'c_goal', 't_goal');
  either(myCircles().length > 0, 'c_circle', 't_circle');
  either(recent([...(st.azkar?.m ?? []), ...(st.azkar?.e ?? [])].sort().slice(-1)[0], 30), 'c_azkar', 't_azkar');
  either((st.books ?? []).some((b) => b.page > 1 && !b.doneAt && b.page < b.pages), 'c_book', 't_book');
  either(Boolean(st.videos?.last), 'c_course', 't_course');
  either(Boolean(st.courseAr?.done.length), 'c_arabic', 't_arabic');
  if (st.course?.done.length) go.push('c_english');
  add.push('t_ask', 't_sadaqa', 't_test', 't_halal');
  // Services a person may not know about (02.01.2027); what was opened already is not explained again.
  if (!st.trip && !secOpened(['safar'])) add.push('t_safar');
  if (!secOpened(['mentor'])) add.push('t_mentor');
  if (!st.umrah?.mode && !st.umrah?.from && !secOpened(['umrah'])) add.push('t_umrah');
  if (!secOpened(['jobs'])) add.push('t_jobs');
  if (!secOpened(['business'])) add.push('t_business');
  const out: string[] = [];
  while (out.length < MAX && (go.length || add.length)) out.push(...go.splice(0, 2), ...add.splice(0, 1));
  return out.slice(0, MAX);
}

// ───── «Куда тебе напомнить?»: when the app may ask on its own ─────
// After the second marked prayer or the first done habit. The first-run screen of the installed app counts as the first time.
// «Не сейчас» → once more after 3 days, then never.
const KEY = 'lm.remask';
interface Asked { n: number; at: number }
const load = (): Asked => { try { return { n: 0, at: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { n: 0, at: 0 }; } };
export function mayAskRemind(r?: ReminderPrefs): boolean {
  if (r?.on || tgOn()) return false;
  const a = load();
  return a.n < 2 && Date.now() - a.at > 3 * DAY;
}
export function remindAsked() { const a = load(); try { localStorage.setItem(KEY, JSON.stringify({ n: a.n + 1, at: Date.now() })); } catch { /* private mode */ } }

/** All marks ever made: the sheet comes when this grows while the app is open. */
export const marksOf = (st: AppState) => ({
  prayers: Object.values(st.prayers).reduce((n, d) => n + Object.values(d ?? {}).filter((m) => m === 'ontime' || m === 'late').length, 0),
  habits: Object.values(st.log).reduce((n, d) => n + Object.values(d ?? {}).filter((m) => m === 'done' || m === 'min').length, 0),
});
