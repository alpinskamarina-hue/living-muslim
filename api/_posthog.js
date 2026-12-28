// PostHog for Хаким (08.12.2026): what people do inside the app and where they leave.
// The site sends events only after «Принять» in the cookie bar (public/ga.js, src/usage.ts): $pageview, section_open,
// section_action and the funnel steps signed_in, first_habit, first_mark (once per device, no content, no emails).
// Here the server reads them back with HogQL through PostHog's query API (EU cloud, project «Living Muslim»).
// Key: POSTHOG_PERSONAL_API_KEY in Vercel = a personal API key with the single scope «Query: Read», made by the owner
// in PostHog → Settings → Personal API keys. Without it everything here returns { off: true } and Хаким says «не подключено».
// Counted per device (PostHog distinct_id); a device that refused cookies is not counted at all.

const HOST = 'https://eu.posthog.com';
const PROJECT = process.env.POSTHOG_PROJECT_ID || '389564';
// The day PostHog started collecting on living-muslim.app: earlier weeks are empty, not «no people».
export const PH_SINCE = '2026-12-08';

const key = () => process.env.POSTHOG_PERSONAL_API_KEY || '';
export const phOn = () => Boolean(key());

/** One HogQL query → rows (arrays). Throws with the status on a refusal. */
export async function hogql(query, timeout = 15000) {
  const r = await fetch(`${HOST}/api/projects/${PROJECT}/query/`, {
    method: 'POST', signal: AbortSignal.timeout(timeout),
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query }, name: 'hakim' }),
  });
  if (!r.ok) {
    const e = new Error(`posthog ${r.status} ${(await r.text().catch(() => '')).slice(0, 160)}`);
    e.status = r.status;
    throw e;
  }
  return (await r.json()).results || [];
}

// Events that mean «the person did something» (a return visit); $opt_in / $pageleave alone are not a visit.
const ACTIVE = "event IN ('$pageview', '$autocapture', 'section_open', 'section_action', 'signed_in', 'first_habit', 'first_mark')";
const APP = "properties.$pathname LIKE '/app%'";

const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);

/** Numbers for Хаким: funnel of new devices, retention, live and quiet sections, pages. Cached 20 minutes. */
let cache = null;
export async function phWeek({ fresh = false } = {}) {
  if (!phOn()) return { off: true, todo: 'Ключ POSTHOG_PERSONAL_API_KEY не задан в Vercel' };
  if (!fresh && cache && Date.now() - cache.at < 20 * 60_000) return cache.v;
  const [funnel, ret, totals, sections, pages] = await Promise.all([
    // New devices of the last 14 full days: how far each got.
    hogql(`SELECT count(), countIf(landed), countIf(app), countIf(signed), countIf(habit), countIf(mark),
        countIf(d0 < today() - 1), countIf(d0 < today() - 1 AND has(days, d0 + 1))
      FROM (SELECT distinct_id, min(toDate(timestamp)) AS d0, groupUniqArray(toDate(timestamp)) AS days,
          max(event = '$pageview' AND NOT (${APP}) AND NOT (properties.$pathname LIKE '/hq%')) AS landed, max(${APP}) AS app,
          max(event = 'signed_in') AS signed, max(event = 'first_habit') AS habit, max(event = 'first_mark') AS mark
        FROM events WHERE timestamp >= today() - 28 AND ${ACTIVE} GROUP BY distinct_id)
      WHERE d0 >= today() - 14 AND d0 < today()`),
    // Came back: next day, in days 7–13, after day 30 (each only for devices old enough to know).
    hogql(`SELECT countIf(d0 < today() - 1), countIf(d0 < today() - 1 AND has(days, d0 + 1)),
        countIf(d0 <= today() - 14), countIf(d0 <= today() - 14 AND arrayExists(x -> x >= d0 + 7 AND x <= d0 + 13, days)),
        countIf(d0 <= today() - 31), countIf(d0 <= today() - 31 AND arrayExists(x -> x >= d0 + 30, days))
      FROM (SELECT distinct_id, min(toDate(timestamp)) AS d0, groupUniqArray(toDate(timestamp)) AS days
        FROM events WHERE timestamp >= today() - 90 AND ${ACTIVE} GROUP BY distinct_id)
      WHERE d0 >= today() - 75 AND d0 < today()`),
    // People this week and the week before, and of them in the app.
    hogql(`SELECT uniqIf(distinct_id, timestamp >= today() - 7), uniqIf(distinct_id, timestamp < today() - 7),
        uniqIf(distinct_id, timestamp >= today() - 7 AND ${APP}), uniqIf(distinct_id, timestamp < today() - 7 AND ${APP})
      FROM events WHERE timestamp >= today() - 14 AND timestamp < today() AND ${ACTIVE}`),
    // Sections: people this week vs the week before, and when the section was first opened (new features).
    hogql(`SELECT properties.section AS s, uniqIf(distinct_id, timestamp >= today() - 7), uniqIf(distinct_id, timestamp >= today() - 14 AND timestamp < today() - 7),
        toString(min(toDate(timestamp))), uniq(distinct_id)
      FROM events WHERE event = 'section_open' AND timestamp >= today() - 60 AND timestamp < today() AND s IS NOT NULL
      GROUP BY s ORDER BY 2 DESC, 5 DESC LIMIT 80`),
    // Pages (services) by people this week.
    hogql(`SELECT properties.$pathname AS p, uniq(distinct_id) FROM events
      WHERE event = '$pageview' AND timestamp >= today() - 7 AND timestamp < today() GROUP BY p ORDER BY 2 DESC LIMIT 20`),
  ]);
  const f = funnel[0] || [];
  const r = ret[0] || [];
  const t = totals[0] || [];
  const steps = [['пришли (новые устройства)', f[0]], ['видели лендинг или страницу сервиса', f[1]], ['открыли приложение', f[2]], ['вошли (почта или Google)', f[3]], ['завели первую привычку', f[4]], ['отметили привычку', f[5]]];
  const secs = sections.map(([s, w, p, first, all]) => ({ s, week: w, prev: p, first, all }));
  const v = {
    since: PH_SINCE,
    note: 'Только устройства, где нажали «Принять» cookies. Вход, первая привычка и отметка считаются с 08.12.2026; люди, у которых привычки были раньше, в воронку не попадают.',
    people: { week: t[0] || 0, prev_week: t[1] || 0, app_week: t[2] || 0, app_prev_week: t[3] || 0 },
    funnel_new_14d: steps.map(([step, n], i) => ({ step, n: n || 0, of_prev_pct: i ? pct(n || 0, steps[i - 1][1] || 0) : null })),
    next_day_new_14d: { base: f[6] || 0, back: f[7] || 0, pct: pct(f[7] || 0, f[6] || 0) },
    retention: {
      d1: { base: r[0] || 0, back: r[1] || 0, pct: pct(r[1] || 0, r[0] || 0) },
      w1: { base: r[2] || 0, back: r[3] || 0, pct: pct(r[3] || 0, r[2] || 0), means: 'вернулись на 7–13 день' },
      m1: { base: r[4] || 0, back: r[5] || 0, pct: pct(r[5] || 0, r[4] || 0), means: 'вернулись после 30-го дня' },
    },
    sections_live: secs.filter((x) => x.week > 0).slice(0, 15),
    sections_quiet: secs.filter((x) => x.week === 0 && x.prev > 0).slice(0, 15),
    sections_new_14d: secs.filter((x) => x.first > PH_SINCE && Date.parse(x.first) >= Date.now() - 14 * 86400000),
    pages_week: pages.map(([p, n]) => ({ p, n })),
  };
  cache = { at: Date.now(), v };
  return v;
}

/** Хаким's check: the key works and events come in. Once an hour is enough (cached between rounds). */
let checkCache = null;
export async function phCheck() {
  if (!phOn()) return { ok: true, note: 'не подключено: нужен ключ POSTHOG_PERSONAL_API_KEY' };
  if (checkCache && Date.now() - checkCache.at < 55 * 60_000) return checkCache.v;
  let v;
  try {
    const [[n = 0, d = 0] = []] = await hogql(`SELECT count(), uniq(distinct_id) FROM events WHERE timestamp > now() - INTERVAL 7 DAY AND ${ACTIVE}`, 10000);
    v = n ? { ok: true, note: `за 7 дней ${d} устройств, событий ${n}` }
      : { ok: false, note: 'в PostHog 0 событий за 7 дней: код на сайте мог сломаться' };
  } catch (e) {
    if (e.status === 401 || e.status === 403) v = { ok: false, note: 'PostHog не принял ключ (удалён или нет права Query: Read)' };
    else return { ok: false, note: `PostHog не ответил: ${String(e?.message || e).slice(0, 60)}` };
  }
  checkCache = { at: Date.now(), v };
  return v;
}
