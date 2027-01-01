// The circle «Работа по миру» (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs-circle/): Катиба chooses two digests a day
// from the lists of «Работа», without a model and without cost: 09:00 five remote jobs, 18:30 five well-paid ones in Europe.
// THE RULES: only with the pay stated, the best paid first; different professions; nothing twice in 14 days; what «Работа» hides or
// doubts (judge in src/jobsRules.js) never goes in; fewer than five good ones → fewer go out. At first the owner publishes in
// «Штаб» → Катиба → «Работа по миру»; «Выходить без меня» publishes at the hour. Base: supabase/jobs-circle.sql.
import { CAT, LANDS, SRC, fits } from '../src/jobsRules.js';
import { atAmsterdam } from './_katiba.js';
import { digestTop, jobsGone } from './_jobs.js';
import { notify } from './_hakim.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
const DAY = 864e5;
export const TIMES = { remote: '09:00', europe: '18:30' };

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000) });
  if (!r.ok) { const e = new Error(`${fn} ${r.status}`); e.status = r.status; throw e; }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// ===== the choice =====

/** Only to compare pays with each other, never shown: about how many of each money is one euro (January 2027). */
const PER_EUR = { EUR: 1, USD: 1.15, GBP: 0.87, CZK: 25, PLN: 4.3, SEK: 11, NOK: 11.7, DKK: 7.46, CHF: 0.94, CAD: 1.6, AUD: 1.75 };
const PER_MONTH = { hour: 168, day: 21, month: 1, year: 1 / 12 };
/** The pay as euros a month, by its lower end: an «up to» alone is worth less. 0: cannot be compared. */
export function monthly(sal) {
  const k = PER_MONTH[sal?.per], r = PER_EUR[sal?.cur];
  return k && r ? Math.round(((sal.a || sal.b * 0.7) * k) / r) : 0;
}
/** A kind of work, so that a mason and a roofer do not stand side by side. */
const family = (j) => { const c = j.cat?.[0]; return c ? CAT[c]?.up || c : ''; };
const AUDIENCE = ['nl', 'de', 'tr', 'kz', 'uz', 'ru', 'ae', 'eg'];
/** From how many of our people's countries a remote job can be taken, 0…1. */
const reach = (j) => AUDIENCE.filter((c) => fits(j.g, c) === true || !j.g).length / AUDIENCE.length;
/** Firms whose own trade «Работа» leaves to the person, but Катиба does not recommend: banks, insurance, speculation. */
const FIRM = /\b(ftmo|forex|trading|bank|banka|leasing|lending)\b|pojišťovn|spořiteln|úvěr|apdrošināšan/i;
/** Titles that sell the pay itself or pay by results, and posts of directors: nothing for a digest (live lists of 01.01.2027: «$6K Monthly Customer Service Agent» with 200 000 $ a year beside it). */
const LURE = /[$€£]\s?\d|\d\s?[$€£]|\bOTE\b|\b(?:EUR|USD|GBP)\s?\d|high[- ]ticket|commission|\bbonus|\bchief\b|\bC[ETOFM]O\b|founding|co-?founder/i;
/** Remote pays above 7000 € a month are believable only in these trades; some platforms put a guess of their own instead of the pay. */
const HIGH = new Set(['dev', 'data', 'design', 'engineer', 'tester']);
const same = (j) => `${j.t}|${j.c}`.toLowerCase();
const BAND = { remote: [700, 15000], europe: [1800, 7000] }; // outside it is a slip of the ad or too good to be true

/** Up to five. used: what the last 14 days gave ({id, t, c, cat, day}). */
export function choose(kind, rows, used = [], now = Date.now()) {
  const firm = new Set(used.filter((x) => x.kind === kind && x.c && now - Date.parse(x.day) < 3 * DAY).map((x) => x.c.toLowerCase()));
  const ids = new Set(used.map((x) => x.id)), names = new Set(used.map(same)), late = {};
  for (const x of used) if (now - Date.parse(x.day) < 4 * DAY && x.kind === kind) late[CAT[x.cat]?.up || x.cat] = 1;
  const l = [];
  for (const j of rows) {
    const eur = monthly(j.sal), [lo, hi] = BAND[kind], abroad = SRC[j.s]?.where;
    if ((kind === 'remote') !== (abroad === 'remote') || j.h || j.d?.length || !family(j) || eur < lo || eur > hi || ids.has(j.id) || names.has(same(j)) || FIRM.test(`${j.t} ${j.c}`)) continue;
    if (kind === 'remote' && (LURE.test(j.t) || (eur > 7000 && !HIGH.has(j.cat[0])))) continue;
    if (now - j.at * 1000 > (kind === 'remote' ? 21 : 40) * DAY || (j.ex && j.ex * 1000 < now + 3 * DAY)) continue;
    const r = kind === 'remote' ? reach(j) : 1;
    if (r < 0.4) continue;
    const w = kind === 'remote' ? 0.6 + 0.4 * r : (j.f?.abroad ? 1.25 : 1) * (j.f?.house ? 1.1 : 1) * (j.ml ? 1.05 : 1) * (CAT[j.cat[0]]?.hand ? 1.15 : 1);
    l.push({ j, eur, n: eur * w * (late[family(j)] ? 0.5 : 1) * (firm.has(j.c.toLowerCase()) ? 0.3 : 1) });
  }
  l.sort((x, y) => y.n - x.n);
  // in Europe at most two of five are office work or medicine, where a diploma has to be recognised first
  const out = [], fam = new Set(), firms = new Set(), lands = {};
  let desk = 0;
  for (const x of l) {
    const f = family(x.j), c = x.j.c.toLowerCase(), w = SRC[x.j.s].where;
    if (out.length === 5) break;
    if (fam.has(f) || (c && firms.has(c)) || (kind === 'europe' && (lands[w] === 4 || (desk === 2 && !CAT[x.j.cat[0]]?.hand)))) continue;
    fam.add(f); if (c) firms.add(c); lands[w] = (lands[w] || 0) + 1; if (!CAT[x.j.cat[0]]?.hand) desk += 1; out.push(x);
  }
  return out.sort((x, y) => y.eur - x.eur).map((x) => slim(x.j));
}
/** What is kept of a vacancy. Not the sealed address: only the mark that there is one (m), it is asked for when somebody applies. */
export const slim = ({ h, ml, n, d, ...j }) => ({ ...j, x: String(j.x || '').slice(0, 420), d: [], ...(n ? { n } : {}), ...(ml || j.m ? { m: 1 } : {}) });

// ===== the words =====

const plural = (n, a, b, c) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x > 1 && x < 5 && (y < 12 || y > 14) ? b : c; };
const num = (n, en) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, en ? ',' : ' ');
const PER = { hour: ['в час', 'an hour'], day: ['в день', 'a day'], month: ['в месяц', 'a month'], year: ['в год', 'a year'] };
const SIGN = { USD: '$', EUR: '€', GBP: '£', CZK: 'Kč', PLN: 'zł' };
const payOf = ({ a, b, cur, per }, i) => `${a && b && a !== b ? `${num(a, i)}–${num(b, i)}` : a ? num(a, i) : `${i ? 'up to' : 'до'} ${num(b, i)}`} ${SIGN[cur] || cur} ${PER[per]?.[i] || ''}`.trim();
/** The title, the line under it and the text: also what an old copy of the app, a comment or a shared link shows. */
export function words(kind, rows) {
  const n = rows.length, out = [0, 1].map((i) => {
    const t = kind === 'remote' ? (i ? `${n} remote ${n === 1 ? 'job' : 'jobs'} for today` : `${n} ${plural(n, 'удалёнка', 'удалёнки', 'удалёнок')} на сегодня`)
      : (i ? `${n} well-paid ${n === 1 ? 'job' : 'jobs'} in Europe` : `${n} ${plural(n, 'вакансия', 'вакансии', 'вакансий')} в Европе с хорошей оплатой`);
    const cats = [...new Set(rows.map((j) => CAT[j.cat[0]].n[i].split(',')[0].toLowerCase()))], rest = cats.length - 3;
    const s = `${cats.slice(0, 3).join(', ')}${rest > 0 ? (i ? ` and ${rest} more` : ` и ещё ${rest}`) : ''}`;
    const lines = rows.map((j) => { const w = SRC[j.s].where; return `• ${j.l === 'en' ? j.t : CAT[j.cat[0]].n[i]}${w === 'remote' ? '' : `, ${[j.g, LANDS[w][i]].filter(Boolean).join(', ')}`}: ${payOf(j.sal, i)}`; });
    return { t, s: s.charAt(0).toUpperCase() + s.slice(1), body: `${t}\n\n${lines.join('\n')}\n\n${i ? 'To see and apply: Services → “Work”.' : 'Посмотреть и откликнуться: Сервисы → «Работа».'}` };
  });
  return { body: out[0].body, en: out[1].body, card: { t: out[0].t, s: out[0].s, t_en: out[1].t, s_en: out[1].s, tone: kind === 'remote' ? 'green' : 'blue', jobs: { k: kind, rows } } };
}

// ===== by the clock =====

const site = async (q) => { const r = await fetch(`${SITE}/api/hit?svc=jobs&${q}`, { signal: AbortSignal.timeout(55000) }); if (!r.ok) throw new Error(`jobs ${q.slice(0, 20)} ${r.status}`); return r.json(); };
/** The live site answers from its cache; a test link and the site before the release read the platforms themselves. */
const candidates = async (kind) => {
  if (process.env.VERCEL_ENV !== 'production') return digestTop(kind);
  return (await site(kind === 'remote' ? 'set=remote' : `set=top&d=${new Date().toISOString().slice(0, 10)}`)).rows;
};
const today = (at = new Date()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, hm: +p.hour * 60 + +p.minute }; };
const save = (secret, token, day, kind, rows) => { const w = words(kind, rows); return rpc('lm_jobs_digest_save', { p_secret: secret || '', p_day: day, p_kind: kind, p_at: atAmsterdam(day, TIMES[kind]), p_rows: rows, p_body: w.body, p_en: w.en, p_card: w.card }, token); };

/** Makes the digests of the day that are not there yet, or chooses one anew (again). */
export async function makeDigests({ secret, token, again, day = today().day, ask = candidates }) {
  const ctx = await rpc('lm_jobs_digest_ctx', { p_secret: secret || '', p_day: day }, token);
  if (!ctx) return { error: 'owner' };
  const made = [], empty = [];
  for (const kind of again ? [again] : ['remote', 'europe'].filter((k) => !ctx.have.includes(k))) {
    try {
      const rows = choose(kind, await ask(kind), ctx.used);
      if (rows.length && (await save(secret, token, day, kind, rows))) made.push(kind); else empty.push(kind);
    } catch (e) { console.error('jobs circle', kind, String(e?.message || e).slice(0, 120)); empty.push(kind); }
  }
  return { made, empty };
}

const hostOk = (j) => { try { const u = new URL(j.u), h = new URL(SRC[j.s].home).hostname.replace(/^www\./, ''); return u.protocol === 'https:' && (u.hostname === h || u.hostname.endsWith(`.${h}`)); } catch { return false; } };
/** Which of these are closed. A list that does not answer closes nothing; a remote one is closed when its own page is gone. */
export async function closedOf(rows, { now = Date.now(), list = (ids) => (process.env.VERCEL_ENV === 'production' ? site(`set=gone&ids=${ids.join(',')}&d=${Math.floor(now / 36e5)}`).then((r) => r.gone) : jobsGone(ids)), page = (u) => fetch(u, { headers: { 'user-agent': 'LivingMuslim-Jobs/1.0', accept: 'text/html' }, signal: AbortSignal.timeout(9000) }).then((r) => { r.body?.cancel().catch(() => {}); return r.status; }) } = {}) {
  const off = new Set(rows.filter((j) => j.ex && j.ex * 1000 < now).map((j) => j.id)), left = rows.filter((j) => !off.has(j.id));
  const state = [...new Set(left.filter((j) => j.s === 'cz' || j.s === 'lv').map((j) => j.id))], far = left.filter((j) => SRC[j.s].where === 'remote' && hostOk(j));
  for (let i = 0; i < state.length; i += 60) for (const id of await list(state.slice(i, i + 60)).catch((e) => { console.error('jobs gone', String(e?.message || e).slice(0, 100)); return []; })) off.add(id);
  for (let i = 0; i < far.length; i += 6) await Promise.all(far.slice(i, i + 6).map(async (j) => { const s = await page(j.u).catch(() => 0); if (s === 404 || s === 410) off.add(j.id); }));
  return off;
}
async function sweep(secret, day) {
  const live = (await rpc('lm_jobs_digest_live', { p_secret: secret, p_day: day })) || [];
  const open = live.flatMap((d) => d.rows.filter((j) => !d.off.includes(j.id))), off = await closedOf(open);
  let n = 0;
  for (const d of live) {
    const gone = d.rows.filter((j) => off.has(j.id) && !d.off.includes(j.id)).map((j) => j.id);
    if (!gone.length) continue;
    n += gone.length;
    const rest = d.rows.filter((j) => !gone.includes(j.id));
    if (d.status === 'published') await rpc('lm_jobs_digest_off', { p_secret: secret, p_id: d.id, p_off: [...d.off, ...gone] });
    else if (rest.length) await save(secret, '', d.day, d.kind, rest); // not out yet: it goes out without them
  }
  return n;
}

/** Once a minute from api/push-tick.js. */
export async function jobsCircleCron(secret, now = new Date()) {
  const { day, hm } = today(now), out = [];
  const no = (e) => { if (e?.status === 404) return 'no sql'; throw e; };
  if (hm >= 450 && hm < 600 && hm % 10 === 4) {
    const r = await makeDigests({ secret, day }).catch(no);
    if (r === 'no sql') return r;
    if (r.made?.length) {
      out.push(`made ${r.made.join()}`);
      await notify(secret, 'Катиба: подборки вакансий готовы', 'Посмотри и нажми «Опубликовать»: Штаб → Катиба → «Работа по миру».', { url: '/app/?go=katiba&jobs=1' }).catch(() => {});
    } else if (r.empty?.length) out.push(`empty ${r.empty.join()}`);
  }
  if ((hm >= 540 && hm < 600) || (hm >= 1110 && hm < 1170)) { const n = await rpc('lm_jobs_digest_auto', { p_secret: secret, p_day: day }).catch(no); if (n) out.push(`auto ${n}`); }
  if ([405, 525, 645, 825, 1005, 1095, 1275].includes(hm)) { const n = await sweep(secret, day).catch(no); if (n) out.push(`closed ${n}`); }
  return out.join('; ');
}

/** The owner: «Собрать сейчас» and «Заменить» (api/ask.js op 'katiba', act 'jobs'). */
export const jobsCircleOwner = (token, again) => makeDigests({ token, again: again === 'remote' || again === 'europe' ? again : '' });

/** The open vacancies of the last day's digests, for the morning message of who asked for them (api/_jobsPush.js). pd: when the digest went out. */
export async function circleRows(now = Date.now()) {
  const d = await rpc('lm_jobs_circle', { p_uid: null, p_token: null });
  return (d?.posts || []).filter((p) => now - Date.parse(p.at) < 2 * DAY).flatMap((p) => (p.card?.jobs?.rows || []).filter((j) => !(p.card.jobs.off || []).includes(j.id)).map((j) => ({ ...j, pd: Math.floor(Date.parse(p.at) / 1000) })));
}
