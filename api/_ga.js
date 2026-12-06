// Weekly Google Analytics summary for the owner (supabase/ga.sql, «Для владельца» → Аналитика).
// No key file: Vercel signs this function in to Google Cloud with its OIDC token (Workload Identity Federation,
// pool «vercel» in the owner's Google Cloud project), and acts as ga-reader@…, which is only a Viewer of the
// GA4 property «Living Muslim». Called from /api/push-tick: by the minute cron (Mondays from 07:00 Amsterdam)
// and by the owner's «Обновить» button (?ga=1 with the owner's sign-in, checked with lm_is_admin).
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const PROPERTY = '567141269';
const PROJECT_NUMBER = '575044293816';
const SA = 'ga-reader@project-87a23447-9ec2-4a09-a81.iam.gserviceaccount.com';
const AUDIENCE = `//iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/vercel/providers/vercel`;
const TZ = 'Europe/Amsterdam';

async function rpc(fn, args, bearer) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export async function googleToken(oidc, scopes = ['https://www.googleapis.com/auth/analytics.readonly']) {
  if (!oidc) throw new Error('no Vercel OIDC token (Project → Settings → Security → Secure backend access with OIDC)');
  const sts = await fetch('https://sts.googleapis.com/v1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange', audience: AUDIENCE,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
      subjectToken: oidc, subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    }),
  });
  if (!sts.ok) throw new Error(`sts ${sts.status} ${(await sts.text()).slice(0, 300)}`);
  const fed = (await sts.json()).access_token;
  const r = await fetch(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${SA}:generateAccessToken`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${fed}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope: scopes }),
  });
  if (!r.ok) throw new Error(`iam ${r.status} ${(await r.text()).slice(0, 300)}`);
  return (await r.json()).accessToken;
}

export async function report(tok, body) {
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPERTY}:runReport`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`ga ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

const ymd = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };

/** Today and weekday in Amsterdam. */
export function amsterdamNow(at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
    .formatToParts(at).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  return { day, dow, hh: +p.hour, mm: +p.minute, monday: addDays(day, -dow) };
}

const rows = (rep) => (rep.rows || []).map((r) => ({ k: r.dimensionValues?.[0]?.value ?? '', n: Number(r.metricValues?.[0]?.value || 0) }));

/** Numbers for one week (Monday..Sunday, or up to `until` for the week in progress), with the week before to compare. */
export async function fetchWeek(oidc, week, until) {
  const tok = await googleToken(oidc);
  const end = until || addDays(week, 6);
  const range = { startDate: week, endDate: end };
  const prev = { startDate: addDays(week, -7), endDate: addDays(end, -7) };
  const M = ['activeUsers', 'newUsers', 'sessions', 'userEngagementDuration', 'screenPageViews'];
  const top = (dim, limit) => report(tok, { dateRanges: [range], dimensions: [{ name: dim }], metrics: [{ name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }], limit });
  const [tot, src, pages, countries, devices, app] = await Promise.all([
    report(tok, { dateRanges: [range, prev], metrics: M.map((name) => ({ name })) }),
    top('sessionSource', 6),
    top('pagePath', 8),
    top('countryId', 5),
    top('deviceCategory', 4),
    report(tok, { dateRanges: [range], metrics: [{ name: 'activeUsers' }], dimensionFilter: { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/app' } } } }),
  ]);
  // Totals: one row per date range (GA adds a dateRange dimension when there are two ranges).
  const byRange = {};
  for (const r of tot.rows || []) {
    const k = r.dimensionValues?.[0]?.value || 'date_range_0';
    byRange[k] = Object.fromEntries(M.map((m, i) => [m, Number(r.metricValues[i]?.value || 0)]));
  }
  const pack = (t) => t && { users: t.activeUsers, new: t.newUsers, sessions: t.sessions, views: t.screenPageViews, avg: t.activeUsers ? Math.round(t.userEngagementDuration / t.activeUsers) : 0 };
  return {
    from: week, to: end,
    now: pack(byRange.date_range_0) || { users: 0, new: 0, sessions: 0, views: 0, avg: 0 },
    prev: pack(byRange.date_range_1) || null,
    sources: rows(src), pages: rows(pages), countries: rows(countries), devices: rows(devices),
    app: Number(app.rows?.[0]?.metricValues?.[0]?.value || 0),
  };
}

/** Minute cron: from Monday 07:00 Amsterdam, save last week once (tries every 15 minutes until it works). */
export async function gaCron(secret, oidc, at = new Date()) {
  const t = amsterdamNow(at);
  if (t.dow === 0 && t.hh < 7) return 'wait';
  if (t.mm % 15 !== 0) return 'skip';
  // Every morning at 06:45 refresh the week in progress (before Hakim's 07:00 summary), so it is never days old.
  if (t.hh === 6 && t.mm === 45) {
    const cur = await fetchWeek(oidc, t.monday, addDays(t.day, -1));
    await rpc('lm_ga_save', { p_secret: secret, p_week: t.monday, p_data: cur, p_partial: true });
  }
  const last = addDays(t.monday, -7);
  if (await rpc('lm_ga_has', { p_secret: secret, p_week: last })) return 'have';
  const data = await fetchWeek(oidc, last);
  await rpc('lm_ga_save', { p_secret: secret, p_week: last, p_data: data, p_partial: false });
  return 'saved';
}

/** The owner's «Обновить»: last full week and this week so far. */
export async function gaRefresh(secret, oidc, userJwt) {
  if (!userJwt || !(await rpc('lm_is_admin', {}, userJwt))) return { error: 'not owner' };
  if (!secret) return { error: 'PUSH_SECRET is not set for this deployment (preview links have no secrets)' };
  const t = amsterdamNow();
  const last = addDays(t.monday, -7);
  const [a, b] = await Promise.all([fetchWeek(oidc, last), fetchWeek(oidc, t.monday, t.day)]);
  await rpc('lm_ga_save', { p_secret: secret, p_week: last, p_data: a, p_partial: false });
  await rpc('lm_ga_save', { p_secret: secret, p_week: t.monday, p_data: b, p_partial: true });
  return { ok: true };
}
