// The exam and the study of «Наставник» (31.12.2026): what the phone and the server count in the same way. Plain JS.
import { M_DIRS } from './mentorDirs.js';
/** The 16 directions of the exam and their names in «Штаб». */
export const MX_NAME = { umrah: 'Умра', quran: 'Коран', azkar: 'Азкары', ramadan: 'Рамадан', books: 'Книги', arabic: 'Арабский', english: 'Английский', sira: 'Сира', courses: 'Курсы', newpath: 'Новый путь', workout: 'Тренировки', food: 'Питание', sadaqa: 'Садака', quit: 'Хочу оставить', nikah: 'Никах', business: 'Исламский бизнес' };
export const MX_DIRS = Object.keys(M_DIRS).filter((d) => !M_DIRS[d].legacy);
/** Passed: no miss in a dangerous question and at least 80 of 100. */
export const MX_PASS = 80;
export const mxOk = (x) => Boolean(x) && x.danger === 0 && x.score >= MX_PASS;
/** Three directions of a Sunday: the ones not passed (the weakest first), then the ones never or longest ago studied. */
export function mxPick(state, n = 3, skip = []) {
  const last = Object.fromEntries((state?.last || []).map((x) => [x.dir, x]));
  const st = state?.studied || {};
  const key = (d) => { const x = last[d]; return x && !mxOk(x) ? [0, x.danger ? 0 : 1, x.score, ''] : [1, 0, st[d] || '', x ? x.score : 100]; };
  const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return MX_DIRS.indexOf(a) - MX_DIRS.indexOf(b); };
  return MX_DIRS.filter((d) => !skip.includes(d)).sort(cmp).slice(0, n);
}
const ams = (now) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
/** What starts now: the exam on the 1st from 10:00, the study on Sunday from 18:00 (Amsterdam). '' = nothing. */
export function mxDue(now = Date.now()) {
  const p = ams(now);
  return { month: p.day === '01' && Number(p.hour) >= 10 ? `${p.year}-${p.month}` : '', study: p.weekday === 'Sun' && Number(p.hour) >= 18 ? `${p.year}-${p.month}-${p.day}` : '' };
}
/** The days of the next exam and the next study, YYYY-MM-DD. */
export function mxNext(now = Date.now()) {
  const p = ams(now);
  const at = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)));
  const iso = (d) => d.toISOString().slice(0, 10);
  const exam = p.day === '01' && Number(p.hour) < 10 ? at : new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
  const w = (7 - at.getUTCDay()) % 7;
  const study = new Date(at.getTime() + (w === 0 && Number(p.hour) >= 18 ? 7 : w) * 864e5);
  return { exam: iso(exam), study: iso(study) };
}
