// What the assistant knows about this person: a short plain-text summary built on the phone from the app's own data
// and sent with each question (it is not stored on the server). Only the person's own data, plus what their circle
// already sees (names and day totals); notes and the dua list stay out unless they belong to a goal the person keeps.
import { tgOn } from './tgRemind';
import { addDays as plAdd, dayPlans, isDone, listsOf, live as livePlans } from './plans';
import type { AppState, Anchor } from './types';
import { ANCHORS, ANCHOR_LABEL } from './types';
import { addDays } from './dates';
import { health, parseW, weekCount, wGoal } from './health';
import { isCounted, streak } from './store';
import { daysLeft, progressLabel, todayStep } from './goals';
import { dayPlan } from './dayplan';
import { localNick } from './nickPick';
import { catalog } from './videos';
import { cloudMe, myCircles, currentCircle } from './cloud';
import { INTENTS, modeOf } from './person';
import { EXPLAIN, svcFor, wishesOf } from './seekHelp';
import type { CircleApi } from './circle';
import type { DayTimes } from './prayer';

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const cut = (t: string, n = 140) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

/** All that the voice model of the live talk is told by itself (src/live.ts). The rest it asks the app for, when it is needed. */
export function liveAbout(s: AppState, times?: DayTimes): string {
  const now = new Date();
  return [`Now: ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${hm(now)}. City: ${s.settings.place || '—'}.`,
    s.settings.name ? `Name of the person: ${s.settings.name}.` : '', s.settings.me === 'f' ? 'A woman.' : s.settings.me === 'm' ? 'A man.' : '',
    times ? `Prayer times today: ${ANCHORS.map((a) => `${a} ${hm(times[a])}`).join(', ')}.` : ''].filter(Boolean).join('\n');
}

export function buildContext(s: AppState, today: string, now: Date, times?: DayTimes, circle?: CircleApi): string {
  const L: string[] = [];
  const st = s.settings;
  L.push(`Today: ${today} (${now.toLocaleDateString('en-GB', { weekday: 'long' })}), local time ${hm(now)}. City: ${st.place || '—'}.`);
  if (st.name) L.push(`Name in the app: ${st.name}.`);
  L.push(localNick() ? `NICK: @${localNick()}.` : 'NICK: none on this phone (cannot call by voice, friends cannot find them).');
  // How long they use the app (earliest marked prayer or habit): the first week gets «Кстати, здесь есть ещё…».
  const first = [...Object.keys(s.prayers ?? {}), ...s.habits.map((h) => h.createdAt)].filter(Boolean).sort()[0];
  if (first) { const d = Math.max(0, Math.round((Date.parse(today) - Date.parse(first)) / 864e5)); L.push(`Using the app for ${d + 1} day(s)${d < 7 ? ' (NEW USER: first week)' : ''}.`); }
  else L.push('Using the app: just started (NEW USER: first week).');
  if (st.path) L.push(`Path chosen at start: ${st.path === 'new' ? 'new Muslim' : st.path === 'back' ? 'returning to prayer after a break' : 'praying, wants consistency'}.`);

  // Prayers
  if (times) L.push(`Prayer times today: ${ANCHORS.map((a) => `${a} ${hm(times[a])}`).join(', ')} (sunrise ${hm(times.sunrise)}).`);
  const pm = s.prayers[today] ?? {};
  L.push(`Prayers marked today: ${ANCHORS.map((a) => `${a} ${pm[a] === 'ontime' ? 'on time' : pm[a] === 'late' ? 'late' : '—'}`).join(', ')}.`);
  let p7 = 0, on7 = 0, fj7 = 0;
  for (let i = 0; i < 7; i++) { const d = s.prayers[addDays(today, -i)] ?? {}; for (const a of ANCHORS) { if (d[a]) p7++; if (d[a] === 'ontime') on7++; } if (d.fajr) fj7++; }
  L.push(`Last 7 days: ${p7} of 35 prayers marked, ${on7} on time, Fajr on ${fj7} of 7 days.`);

  // Habits
  const act = s.habits.filter((h) => h.status === 'active');
  if (act.length) {
    L.push('', 'HABITS (after which prayer · habit · minimum · today · streak days · last 7 days):');
    for (const h of act) {
      let w = 0; for (let i = 0; i < 7; i++) if (isCounted(s.log[addDays(today, -i)]?.[h.id])) w++;
      const m = s.log[today]?.[h.id];
      L.push(`- [id:${h.id}] after ${ANCHOR_LABEL[h.anchor as Anchor].ru} · ${cut(h.action, 80)} · min: ${cut(h.min, 50)} · today: ${m === 'done' ? 'done' : m === 'min' ? 'minimum done' : m === 'later' ? 'postponed' : 'not yet'} · streak ${streak(s, h, today)} · ${w}/7${h.formed ? ' · formed' : ''}`);
    }
  } else L.push('', 'HABITS: none yet.');
  const queued = s.habits.filter((h) => h.status === 'queued');
  if (queued.length) L.push(`Habits waiting in the queue: ${queued.map((h) => `[id:${h.id}] ${cut(h.action, 60)}`).join('; ')}.`);

  // Goals
  const goals = s.goals ?? [];
  const live = goals.filter((g) => g.status !== 'done');
  if (live.length) {
    L.push('', 'GOALS:');
    for (const g of live) {
      const left = daysLeft(g, today);
      L.push(`- [id:${g.id}] «${cut(g.title, 90)}» (${g.source === 'steps' ? 'tracked by steps' : `counted automatically: ${g.source}`})${g.status === 'later' ? ' (postponed)' : ''} · progress: ${progressLabel(s, g, today)}${g.due ? ` · due ${g.due}${left != null ? ` (${left} days left)` : ''}` : ''}`);
      if (g.niyya) L.push(`  niyya: ${cut(g.niyya)}`);
      if (g.identity) L.push(`  identity: «${cut(g.identity, 90)}»`);
      if (g.steps?.length) L.push(`  steps: ${g.steps.map((x) => `[id:${x.id}] ${x.done ? '✓' : '○'} ${cut(x.text, 60)}`).join('; ')}`);
      if (g.habitIds.length) L.push(`  linked habits: ${g.habitIds.map((id) => s.habits.find((h) => h.id === id)?.action).filter(Boolean).map((t) => cut(t!, 50)).join('; ')}`);
      if (g.status === 'active') { const t = todayStep(s, g, today); L.push(`  today's step: ${t.text}${t.sub ? ` (${t.sub})` : ''}`); }
      const notes = (g.notes ?? []).slice(-3);
      if (notes.length) L.push(`  latest notes: ${notes.map((n) => `${n.day}: ${cut(n.text, 100)}`).join(' | ')}`);
    }
  } else L.push('', 'GOALS: none yet.');
  const done = goals.filter((g) => g.status === 'done');
  if (done.length) L.push(`Goals reached: ${done.map((g) => `[id:${g.id}] «${cut(g.title, 60)}»${g.doneAt ? ` (${g.doneAt})` : ''}`).join('; ')}.`);

  // Ideas
  const pings = (s.pings ?? []).filter((x) => x.at > Date.now() - 3600e3).sort((a, b) => a.at - b.at).slice(0, 15);
  { const r = s.settings.reminders; if (r?.on) { const off = [!r.prayers.length && 'prayer_times', r.habits === false && 'habits', r.tips === false && 'daily_message', r.back === false && 'comeback', r.friday === false && 'friday', r.courses === false && 'new_courses', r.chat === false && 'circle_messages'].filter(Boolean); L.push('', `NOTIFICATIONS: on, ${r.freq === 'day' ? 'once_a_day' : r.freq === 'fri' ? 'fridays' : 'every_prayer'}${off.length ? `, switched off: ${off.join(', ')}` : ''}.`); } else L.push('', 'NOTIFICATIONS: off on this phone.'); if (tgOn()) L.push('REMINDERS IN TELEGRAM: connected (@Living_muslim_bot), the same choice of how often and about what.'); }
  if (pings.length) L.push('', `REMINDERS set (local time): ${pings.map((x) => `[id:${x.id}] ${new Date(x.at).toString().slice(0, 21)}${x.prayer ? ` (after ${x.prayer})` : ''}: ${cut(x.text, 100)}`).join(' | ')}. Phone notifications: ${s.settings.reminders?.on ? 'on' : 'OFF'}.`);
  // Plans («Планы»)
  try {
    const lines: string[] = [];
    for (let i = -7; i <= 14; i++) {
      const k = plAdd(today, i);
      for (const p of dayPlans(s, k)) {
        if (i < 0 && (p.repeat || isDone(p, k))) continue;
        lines.push(`[id:${p.id}] ${k}${p.after ? ` after ${p.after}` : p.time ? ` ${p.time}` : ''}${p.remind ? ' ⏰' : ''}${p.repeat ? ` (every ${p.repeat})` : ''}${p.list ? ` #${p.list}` : ''}: ${cut(p.text, 100)}${isDone(p, k) ? ' — DONE' : i < 0 ? ' — NOT DONE (overdue)' : ''}`);
      }
    }
    for (const p of livePlans(s).filter((x) => x.week && x.date >= today && x.date <= plAdd(today, 14))) lines.push(`[id:${p.id}] week ending ${p.date}: ${cut(p.text, 100)}${isDone(p, p.date) ? ' — DONE' : ''}`);
    if (lines.length) L.push('', `PLANS (Планы, local days, -7..+14): ${lines.slice(0, 60).join(' | ')}. Lists: ${listsOf(s).join(', ')}.`);
    else L.push('', `PLANS: none yet. Lists: ${listsOf(s).join(', ')}.`);
  } catch { /* plans are a nice-to-have */ }
  const ideas = (s.ideas ?? []).slice(-15);
  if (ideas.length) L.push('', `MY IDEAS (newest last): ${ideas.map((x) => `[id:${x.id}] ${new Date(x.at).toISOString().slice(0, 10)}: ${cut(x.text, 120)}`).join(' | ')}`);

  // Today's plan («На сегодня»)
  try {
    const plan = dayPlan(s, today);
    if (plan.length) L.push('', `PLANNED FOR TODAY (not started yet): ${plan.map((p) => `${p.title}${p.sub ? ` — ${p.sub}` : ''}`).join('; ')}.`);
  } catch { /* plan is a nice-to-have */ }

  // Quitting bad habits
  const quits = (s.quits ?? []).filter((q) => q.status === 'active');
  if (quits.length) {
    L.push('', 'LEAVING BEHIND (bad habits, private):');
    for (const q of quits) {
      const last = q.slips.length ? q.slips[q.slips.length - 1].day : q.start;
      L.push(`- [id:${q.id}] ${cut(q.what, 60)} · since ${q.start} · last slip ${q.slips.length ? last : 'none'} · resisted urges: ${q.urges.length}${q.instead ? ` · instead: ${cut(q.instead, 60)}` : ''}`);
    }
  }

  // Learning
  const v = s.videos;
  if (v?.started?.length) {
    const cat = catalog(true);
    L.push('', `COURSES started: ${v.started.map((id) => `${cut(cat.find((c) => c.id === id)?.title ?? id, 60)} (${v.byCourse?.[id]?.length ?? 0} lessons watched)`).join('; ')}.`);
  }
  if (s.quran) L.push(`Quran: stopped at surah ${s.quran.surah}, ayah ${s.quran.ayah}.`);
  if (s.books?.length) L.push(`Books: ${s.books.map((b) => `[id:${b.id}] ${cut(b.title, 50)} p. ${b.page}/${b.pages}`).join('; ')}.`);
  if (s.course) L.push(`English by days: day ${s.course.day}, ${s.course.learned.length} words learned.`);
  if (s.courseAr) L.push(`Arabic by days: day ${s.courseAr.day}, ${s.courseAr.learned.length} words learned.`);

  // Health, sadaqa, trip, umrah
  const hl = s.health;
  if (hl) {
    const parts = [hl.water?.[today] ? `water ${hl.water[today]}/${hl.waterGoal} glasses today` : '', hl.sleep?.[today] ? `slept ${hl.sleep[today].bed}–${hl.sleep[today].wake}` : 'sleep not logged for last night', hl.fasts?.[today] ? 'fasting today' : '', `workout days this week ${weekCount(health(s), today)} of goal ${wGoal(health(s))}`, hl.workouts?.[today]?.length ? `workouts today: ${hl.workouts[today].map((w) => { const e = parseW(w); return `${e.name}${e.min ? ` ${e.min} min` : ''}`; }).join(', ')}` : ''].filter(Boolean);
    if (parts.length) L.push(`Health: ${parts.join(', ')}.`);
  }
  const az = s.azkar;
  if (az) L.push(`Adhkar today: morning ${az.m.includes(today) ? 'read' : 'not yet'}, evening ${az.e.includes(today) ? 'read' : 'not yet'}.`);
  const fd = s.food;
  if (fd) {
    const eaten = fd.log?.[today] ?? [];
    const w = Object.keys(fd.weight ?? {}).sort().pop();
    const bits = [`mode ${fd.mode ?? 'mera'}`, eaten.length ? `eaten today ${eaten.reduce((a, x) => a + x.k, 0)} kcal (${eaten.map((x) => `[id:${x.id}] ${cut(x.n, 30)} ${x.g} g ${x.k} kcal`).join(', ')})` : '', w ? `last weight ${fd.weight[w]} kg on ${w}` : ''].filter(Boolean);
    L.push(`Food: ${bits.join(', ')}.`);
  }
  const rf = s.ramadan?.fasts?.[today];
  if (rf && rf !== 'period') L.push(`Ramadan log today: ${rf}.`); // a sister's days never go to the assistant
  const kids = s.family?.kids ?? [];
  if (kids.length) L.push('', `CHILDREN (family tasks): ${kids.map((k) => `[id:${k.id}] ${cut(k.name, 20)}, ${k.age}: ${k.tasks.map((t) => `[id:${t.id}] ${(k.log[today] ?? []).includes(t.id) ? '✓' : '○'} ${cut(t.t, 40)}`).join('; ')}`).join(' | ')}.`);
  const sd = s.sadaqa?.days;
  if (sd) { const m = today.slice(0, 7); const n = Object.entries(sd).filter(([d, x]) => d.startsWith(m) && (x.money || x.deed)).length; if (n) L.push(`Sadaqa: ${n} days this month${sd[today] ? ', given today' : ''}.`); }
  if (s.trip && s.trip.to >= today) L.push(`Travelling (safar): ${s.trip.place}, from ${s.trip.from}${s.trip.open ? (s.trip.open === 'long' ? ', staying long (moving/study/work)' : ', return date unknown') : ` to ${s.trip.to}`}.`);
  const u = s.umrah;
  if (u?.mode || u?.from) {
    const left = u.from ? Math.round((Date.parse(u.from) - Date.parse(today)) / 86400000) : null;
    const how: Record<string, string> = { group: 'with a group', solo: 'alone', agency: 'with an agency', dream: 'only dreaming for now, no dates' };
    L.push(`Umrah plan: ${u.mode ? how[u.mode] ?? u.mode : 'not chosen'}${left !== null ? (left > 0 ? `, ${left} days until departure` : left === 0 ? ', departs today' : ', already there or back') : ''}${typeof u.ready === 'number' ? `, readiness ${u.ready}%` : ''}${u.ihram ? ', in ihram now' : ''}.`);
  }
  if (u?.from) L.push(`Umrah trip: ${u.from}${u.to ? ` to ${u.to}` : ''}; preparation items done: ${u.prep?.length ?? 0}; duas on the list: ${u.duas?.length ?? 0}; tawaf counter ${u.tawaf ?? 0}/7, sa'i ${u.saee ?? 0}/7.`);

  // «Что я сейчас ищу»: only the person's own, and only while «Советовать по тому, что я ищу» is on
  const wishes = wishesOf(cloudMe()?.uid, st);
  if (wishes.length) L.push('', `LOOKING FOR NOW («Что я сейчас ищу»): ${wishes.map((w) => {
    if (w.kind === 'nikah') return 'nikah (PRIVATE: never bring it up first)';
    const svc = svcFor(w.kind, w.mode, w.side);
    return `${w.side === 'help' ? `OFFERS HELP with ${INTENTS[w.kind].label}` : `${INTENTS[w.kind].label} · ${modeOf(w).label || w.kind}`}${w.title ? `: «${cut(w.title, 80)}»` : ''}${w.note ? ` (${cut(w.note, 100)})` : ''}, until ${w.until}${svc ? ` → fits: ${EXPLAIN[svc].name}` : ''}`;
  }).join(' | ')}.`);

  // Circles
  const mine = myCircles();
  if (mine.length) {
    const cur = currentCircle();
    L.push('', `CIRCLES: ${mine.map((c) => `${c.title}${c.code === cur?.code ? ' (open now)' : ''}`).join('; ')}.`);
    if (circle?.status === 'ready' && circle.members.length) {
      const nm = (id: string) => circle.names[id]?.name || 'member';
      L.push(`In the open circle today (only day totals are shared): ${circle.members.map((m) => `${m.id === circle.me ? 'me' : nm(m.id)}: ${m.day === today ? `${m.prayers}/5 prayers, ${m.done}/${m.total} habits` : 'not marked today'}`).join('; ')}.`);
      const asks = circle.members.filter((m) => m.ask?.t && m.id !== circle.me).map((m) => `${nm(m.id)}: «${cut(m.ask!.t, 80)}»`);
      if (asks.length) L.push(`Dua requests in the circle: ${asks.join('; ')}.`);
    }
  }

  return L.join('\n').slice(0, 12000);
}
