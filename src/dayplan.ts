// «На сегодня»: the practice items a person planned for today (habits that live in a practice, and goals' daily steps).
// An item leaves the list once it is started or the habit is ticked; the count lights up on the Practice and Goals tabs.
import type { AppState, Anchor, Goal, Habit } from './types';
import { ANCHORS } from './types';
import { isCounted } from './store';
import { todayStep } from './goals';
import { isCloud } from './cloud';
import { _t } from './i18n';
import { addDays } from './dates';
import { ANCHOR_LABEL } from './types';
import { azkarHabits, azkarNow } from './azkar';
import { catalog } from './videos';
import { daysBetween } from './dates';
import { lastRun, repeatIn } from './selftest';
import { isMeaning, meaningTitle } from './meaning';

export type PlanMode = 'tests' | 'azkar' | 'quran' | 'videos' | 'course' | 'course-ar' | 'langs' | 'books' | 'tasbih' | 'health' | 'umrah' | 'focus' | 'meaning';
export interface PlanItem {
  key: string;            // h:<habitId> or g:<goalId>
  ic: string;
  title: string;
  sub: string;
  mode: PlanMode;
  ref?: string;           // video course id
  habitId?: string;       // ticking the habit when the practice ends
  anchor?: Anchor;
  min?: string;           // the minimum version, for «2 минуты»
  done?: boolean;         // only with dayPlan(..., true): already done or started today
}

const IC: Record<PlanMode, string> = { tests: '🌱', azkar: '🤲', quran: '📖', videos: '▶', course: '🇬🇧', 'course-ar': 'ع', langs: 'Aa', books: '📚', tasbih: '📿', health: '🌿', umrah: '🕋', focus: '⏱', meaning: '💡' };

/** Which practice a habit lives in, guessed from its name (English is checked before «урок», so «урок английского» goes to the course). */
export function modeOfHabit(h: Habit, s: AppState): PlanMode | null {
  const a = h.action.toLowerCase();
  // 10.12.2026: studying the meaning of an ayah is its own practice, not reading the Quran.
  if (isMeaning(h) && /коран|аят|сур[аыу]|quran|qur'an|ayah|surah|тафсир|tafsir|тадаббур|tadabbur/.test(a)) return 'meaning';
  if (/араб|arabic/.test(a)) return s.courseAr ? 'course-ar' : 'langs';
  if (/англ|english|язык|слов|language|word/.test(a)) return s.course ? 'course' : 'langs';
  if (/коран|аят|сур[аыу]|quran|qur'an|ayah|surah/.test(a)) return 'quran';
  if (isCloud && /видео|ролик|урок|курс|лекци|video|lesson|course|lecture/.test(a)) return 'videos';
  if (/книг|чита|страниц|глав|book|read|page|chapter/.test(a)) return 'books';
  if (/азкар|adhkar|azkar/.test(a) || (/зикр|dhikr/.test(a) && /утр|вечер|morning|evening/.test(a))) return 'azkar';
  if (/тасбих|зикр|dhikr|tasbih/.test(a)) return 'tasbih';
  if (/трениров|спорт|зарядк|бег|отжим|workout|exercise|run|sport/.test(a)) return 'health';
  return null;
}

const GOAL_MODE: Partial<Record<string, PlanMode>> = { quran: 'quran', books: 'books', course: 'course', videos: 'videos', health: 'health', umrah: 'umrah' };

export const startedOf = (s: AppState, today: string) => s.started?.[today] ?? [];
/** Remember a started item for today; days before yesterday are dropped. */
export function markStarted(s: AppState, today: string, key: string): AppState {
  const cur = startedOf(s, today);
  if (cur.includes(key)) return s;
  const keep = Object.fromEntries(Object.entries(s.started ?? {}).filter(([d]) => d >= addDays(today, -1) && d < today));
  return { ...s, started: { ...keep, [today]: [...cur, key] } };
}

/** Everything planned for today in Practice, in prayer order, not yet started. */
export function dayPlan(s: AppState, today: string, withDone = false): PlanItem[] {
  const started = startedOf(s, today);
  const out: PlanItem[] = [];
  const modes = new Set<PlanMode>();
  const habits = s.habits.filter((h) => h.status === 'active').sort((a, b) => ANCHORS.indexOf(a.anchor) - ANCHORS.indexOf(b.anchor));
  // Adhkar in their time (morning from Fajr, evening from Asr) until read or started.
  const az = azkarNow(s, today);
  const azKey = `az:${az.part}`;
  const azHabit = azkarHabits(s, az.part)[0];
  for (const h of habits) {
    const m = modeOfHabit(h, s);
    if (m === 'azkar' && h.id !== azHabit?.id) continue;
    if (m === 'azkar' && (!az.live || az.done)) continue;
    if (!m) continue;
    if (isCounted(s.log[today]?.[h.id]) || started.includes(`h:${h.id}`)) {
      if (withDone) { modes.add(m); out.push({ key: `h:${h.id}`, ic: IC[m], title: h.action, sub: '', mode: m, habitId: h.id, done: true }); }
      continue;
    }
    modes.add(m);
    out.push({ key: `h:${h.id}`, ic: IC[m], title: m === 'meaning' ? meaningTitle(h) : h.action, sub: _t("{0} · минимум: {1}", afterLabel(h.anchor), h.min), mode: m, habitId: h.id, anchor: h.anchor, min: h.min });
  }
  if (withDone && az.live && !azHabit && (az.done || started.includes(azKey))) {
    out.push({ key: azKey, ic: az.part === 'm' ? '☀️' : '🌙', title: az.part === 'm' ? _t("Утренние азкары") : _t("Вечерние азкары"), sub: '', mode: 'azkar', done: true });
  }
  if (az.live && !az.done && !azHabit && !started.includes(azKey)) {
    out.push({ key: azKey, ic: az.part === 'm' ? '☀️' : '🌙', title: az.part === 'm' ? _t("Утренние азкары") : _t("Вечерние азкары"), sub: az.line, mode: 'azkar' });
  }
  for (const g of (s.goals ?? []).filter((x) => x.status === 'active')) {
    const st = todayStep(s, g, today);
    const m = GOAL_MODE[st.action];
    if (!m) continue;
    // A habit for the same practice already covers this goal today.
    if (modes.has(m) && m !== 'videos') continue;
    if (started.includes(`g:${g.id}`)) { if (withDone) out.push({ key: `g:${g.id}`, ic: IC[m], title: st.text, sub: '', mode: m, ref: st.ref, done: true }); continue; }
    out.push({ key: `g:${g.id}`, ic: IC[m], title: st.text, sub: _t("Цель: {0}", g.title), mode: m, ref: st.ref });
  }
  // A course in progress: its next lesson, unless a lesson was already watched today.
  const vs = s.videos;
  const cid = vs?.last?.item;
  if (isCloud && vs && cid && !out.some((x) => x.mode === 'videos') && !vs.doneC?.[cid] && vs.lastDay !== today && !started.includes(`c:${cid}`)) {
    const it = [...vs.mine, ...catalog()].find((x) => x.id === cid);
    if (it?.kind === 'list') {
      const quiet = vs.lastDay ? daysBetween(vs.lastDay, today) : 0;
      out.push({ key: `c:${cid}`, ic: IC.videos, title: _t("Курс: следующий урок"), sub: quiet >= 3 ? _t("«{0}» · {1} дн. без уроков, вернись хотя бы на 10 минут", it.title, quiet) : it.title, mode: 'videos', ref: cid });
    }
  }
  // «Тесты»: 30 days after the last run, a nudge to repeat it and see what changed.
  const tr = lastRun(s);
  if (tr && repeatIn(tr, today) <= 0 && !started.includes('t:hard')) {
    out.push({ key: 't:hard', ic: IC.tests, title: _t("Пройти тест снова"), sub: _t("Прошло 30 дней. Посмотри, что изменилось"), mode: 'tests' });
  }
  return out;
}

/** Active goals that have a step for today and were not touched yet (the Goals tab count). */
export function goalsWaiting(s: AppState, today: string): Goal[] {
  const started = startedOf(s, today);
  return (s.goals ?? []).filter((g) => g.status === 'active' && g.source !== 'basket' && !started.includes(`g:${g.id}`) && todayStep(s, g, today).action !== 'today');
}

const afterLabel = (a: Anchor) => ANCHOR_LABEL[a].after.replace(_t("После"), _t("после"));
