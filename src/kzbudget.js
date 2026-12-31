// «Доли бюджета» (09.12.2026, макет /mnt/project-files/khazin/budget-shares/mockup.png). Plain JS, shared by the server
// (api/_budget.js asks budDecide before every model call) and Хазин's screen «Бюджет» (src/components/KhazinBudget.tsx).
// S = what supabase/kz-budget.sql gives (lm_kz_bud_state / lm_kz_bud): today's and last week's spending by src, by task,
// Treg by who, Сафир's media of the week, the rules (khazin_cfg.rules: lim + bud) and st.bud (shares by last week, month).
// Every assistant has a share of the team's day; planned work goes first, extra work («попросить ещё», chats, fixes)
// only from what the plan leaves; over the share it takes from the common reserve; with none left the work waits for
// tomorrow and Хазин asks «Разрешить ещё $X». Above everything the month: 80 % a warning, 100 % everything stops but the
// guards (Хаким, Мухтасиб, Хадиджа) and people's answers in the app. Хазин never pays and never switches a service off.

/** Which sources of lm_ai_cost (aiClient(src)) are whose share. */
export const BUD_SRC = {
  rashid: ['rashid'], khabar: ['khabar'], hakim: ['hakim', 'blog'], learn: ['learn'], safir: ['safir'], kutubi: ['kutubi'], muallim: ['muallim'], amin: ['amin'],
  bashir: ['bashir'], katiba: ['katiba'], khadija: ['hq'], muhtasib: ['muhtasib'], khazin: ['khazin'], mentor: ['mentor'],
};
export const BUD_NAME = {
  rashid: 'Рашид', khabar: 'Хабар', hakim: 'Хаким', learn: 'Обучение', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', amin: 'Амин', bashir: 'Башир',
  katiba: 'Катиба', khadija: 'Хадиджа', muhtasib: 'Мухтасиб', khazin: 'Хазин', mentor: 'Наставник',
};
export const BUD_ROLE = {
  rashid: 'SEO', khabar: 'новости', hakim: 'техник', learn: 'папки «Обучение»', safir: 'соцсети', kutubi: 'книги', muallim: 'курсы', amin: 'почта', bashir: 'маркетинг',
  katiba: 'главный круг', khadija: 'Штаб', muhtasib: 'модерация', khazin: 'казначей', mentor: 'экзамен и учёба',
};
/** Never stopped by the budget (they still count): site errors, moderation, the secretary. */
export const BUD_GUARDS = new Set(['hakim', 'muhtasib', 'khadija']);
/** The shares before a week of numbers (09.12: 3 days of real spending + 30 %, Сафир by his plan).
 * Муаллим (13.12): spends only on a course the owner ordered, about $6–9 a course; his own limits ($10 a course,
 * $40 a week, room «Правила») stop him first. */
export const SHARE_DEF = { rashid: 1.5, khabar: 0.6, hakim: 0.5, learn: 0.4, safir: 0.5, kutubi: 0.3, muallim: 6, amin: 0.2, bashir: 0.15, katiba: 0.15, khadija: 0.15, muhtasib: 0.1, khazin: 0.05, mentor: 5 };
/** «Наставник» (31.12.2026): his exam (about $4) and study (about $3) fall on five days a month, so his share is not taken from the
 * common reserve of every day and the average of last week does not lower it. His answers to people are «app», never stopped here. */
const RARE = { mentor: 5 };
export const BUD_DEF = { on: true, auto: true, plan_first: true, out: 'ask', m80: true, m100: 'stop', app: 'tell', vid_week: 10 };
const SRC_KEY = Object.fromEntries(Object.entries(BUD_SRC).flatMap(([a, ss]) => ss.map((s) => [s, a])));
/** The app's own sources (people's assistants): never stopped unless the owner chose «Ограничить». */
export const budKeyOf = (src) => SRC_KEY[src] || null;

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = (v) => Math.round(n(v) * 100) / 100;
const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
/** Extra work: chats, fixes, «попросить ещё». The rest (crons, plans, articles, checks) is planned work. */
export const isExtra = (task) => !!task && (task === 'agent.ask' || /\.(chat|fix|ask|more|redo)$/.test(task));
/** Whose share a task is (the task name starts with the assistant: rashid.day, khabar.write…). */
export function taskKey(task) {
  const p = String(task || '').split('.')[0];
  if (p === 'learn') return 'learn';
  return BUD_SRC[p] ? p : null;
}

export function budRules(S) {
  const R = { ...BUD_DEF, ...(S?.rules?.bud || {}) };
  const lim = S?.rules?.lim || {};
  R.team_day = lim.team_day != null ? n(lim.team_day) : 5;
  R.app_day = lim.app_day != null ? n(lim.app_day) : 3;
  R.month = lim.month != null ? n(lim.month) : 250;
  return R;
}

/** Shares by last week: average per day + 30 %, rounded up to 5 cents; Сафир at least his plan's $0,50. */
export function autoShares(S) {
  const days = Math.max(1, Math.min(7, n(S?.days7)));
  if (n(S?.days7) < 3) return null;
  const out = {};
  for (const [a, ss] of Object.entries(BUD_SRC)) {
    const avg = (ss.reduce((s, x) => s + n(S.src7?.[x]), 0) + n(S.treg7?.[a])) / days;
    out[a] = Math.max(RARE[a] || (a === 'safir' ? 0.5 : 0.05), Math.ceil(avg * 1.3 * 20) / 20);
  }
  return out;
}

export function sharesOf(S) {
  const R = budRules(S);
  const base = (R.auto !== false && S?.st?.shares) || SHARE_DEF;
  const out = {};
  for (const a of Object.keys(BUD_SRC)) {
    const own = R.auto === false || R.own?.[a] ? R.shares?.[a] : undefined;
    out[a] = r2(own != null ? own : base[a] != null ? base[a] : SHARE_DEF[a]);
  }
  return out;
}

const day = (S, now) => S?.day || now.toISOString().slice(0, 10);
/** «Разрешить ещё» of today, per assistant. */
export function extraOf(S, a, now = new Date()) {
  const x = budRules(S).extra;
  return x && x.day === day(S, now) ? n(x[a]) : 0;
}
export const spentOf = (S, a) => (BUD_SRC[a] || []).reduce((s, x) => s + n(S?.src?.[x]), 0) + n(S?.treg?.[a]);
const planOf = (tasks, a) => Object.entries(tasks || {}).filter(([t]) => taskKey(t) === a && !isExtra(t)).reduce((s, [, v]) => s + n(v), 0);
/** What the plan of today still needs: its usual day (last week's average) minus what it spent today. */
export function planHold(S, a) {
  const days = Math.max(1, Math.min(7, n(S?.days7) || 1));
  return Math.max(0, planOf(S?.task7, a) / days - planOf(S?.task, a));
}

/** The whole picture of today for the screen and the decisions. */
export function budView(S, now = new Date()) {
  const R = budRules(S);
  const sh = sharesOf(S);
  const rows = Object.keys(BUD_SRC).map((a) => {
    const share = r2(sh[a] + extraOf(S, a, now));
    const spent = spentOf(S, a);
    // extra = chats, fixes, «попросить ещё» and Treg; everything else (calls with no task too) is planned work
    const ex = Object.entries(S?.task || {}).filter(([t]) => taskKey(t) === a && isExtra(t)).reduce((x, [, v]) => x + n(v), 0) + n(S?.treg?.[a]);
    const plan = Math.max(0, spent - ex);
    return { a, name: BUD_NAME[a], role: BUD_ROLE[a], share, spent: r2(spent), plan: r2(plan), extra: r2(Math.min(spent, ex)), treg: r2(S?.treg?.[a]), hold: r2(planHold(S, a)), over: r2(Math.max(0, spent - share)), guard: BUD_GUARDS.has(a), take: R.take?.[a] || 'yes', own: R.auto === false || !!R.own?.[a] };
  });
  const sumShares = rows.reduce((s, r) => s + (RARE[r.a] ? 0 : sh[r.a]), 0);
  const reserve = r2(Math.max(0, R.team_day - sumShares) + n(R.extra?.day === day(S, now) ? R.extra?.reserve : 0));
  const used = r2(rows.reduce((s, r) => s + r.over, 0));
  const team = r2(rows.reduce((s, r) => s + r.spent, 0));
  const app = r2(Object.entries(S?.src || {}).filter(([k]) => !SRC_KEY[k]).reduce((s, [, v]) => s + n(v), 0));
  const m = monthKey(now);
  const cap = r2(R.month + n(R.add?.[m]));
  const mon = S?.st?.month?.m === m ? n(S.st.month.spent) : null;
  const wk = S?.safir?.week || null;
  const vidCap = r2(n(R.vid_week) + n(R.add?.[`vid:${wk}`]));
  return {
    R, rows, shares: sh, sumShares: r2(sumShares), reserve, reserveLeft: r2(reserve - used), team, app,
    month: { m, cap, spent: mon, pct: mon != null && cap > 0 ? mon / cap : null },
    vid: { week: wk, spent: r2(S?.safir?.media), planned: r2(S?.safir?.planned), cap: vidCap },
  };
}

/**
 * May this call go? null = yes. Else { why: 'share' | 'month' | 'app', a, ... , block } — block false means only tell
 * (the owner chose «Только сообщить»).
 */
export function budDecide(S, src, task, now = new Date()) {
  if (!S || S.hired === false) return null;
  const R = budRules(S);
  if (R.on === false) return null;
  const a = budKeyOf(src);
  const v = budView(S, now);
  if (!a) {
    const cap = R.app_day + extraOf(S, 'app', now);
    if (R.app === 'limit' && cap > 0 && v.app >= cap && src !== 'guest') return { why: 'app', a: 'app', spent: v.app, cap, block: true };
    return null;
  }
  if (v.month.pct != null && v.month.pct >= 1 && !BUD_GUARDS.has(a)) return { why: 'month', a, spent: v.month.spent, cap: v.month.cap, block: R.m100 !== 'tell' };
  if (BUD_GUARDS.has(a)) return null;
  const row = v.rows.find((r) => r.a === a);
  const extra = isExtra(task);
  const hold = extra && R.plan_first !== false ? row.hold : 0;
  if (row.spent + hold < row.share) return null;
  const take = R.take?.[a] || 'yes';
  if ((take === 'yes' || (take === 'plan' && !extra)) && v.reserveLeft > 0) return null;
  return { why: 'share', a, share: row.share, spent: row.spent, extra, reserve: v.reserve, block: R.out !== 'tell', ask: R.out !== 'wait' };
}

/** «Разрешить ещё $X»: half a share, at least 50 cents, rounded up to 10 cents. */
export const askMore = (share) => Math.max(0.5, Math.ceil(n(share) * 0.5 * 10) / 10);
export const budUsd = (v) => `$${r2(v).toFixed(2).replace('.', ',')}`;
