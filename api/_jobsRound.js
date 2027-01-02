// «Помощник сам обходит компании» (mockup approved by Ильгиз 02.01.2027, /mnt/project-files/jobs/auto/; base: supabase/jobs-round.sql).
// Once a night, for who switched it on: companies of their trade near their town, the companies' own sites, and who looks for people.
// THE RULES:
// - nothing is written to a company here: the person reads every letter and sends it from their own mail (src/components/JobAgent.tsx);
// - only companies whose own site names a vacancy of the person's trade are told about; one company, one letter;
// - a site is read by the rules of api/_jobsSite.js (robots.txt, only general addresses), each at most once in 30 days for a person;
// - of Google Maps only the id of a place is kept and the kilometres for 30 days; the name, the address and the phone that people see
//   come from the company's own site. Above its free part (1000 a month) a search costs $0.035, so all people together have
//   ROUND_ALL searches a day: who did not get one is first in line tomorrow.
import { createHash } from 'node:crypto';
import { readSite } from './_jobsSite.js';
import { take } from './_rl.js';
import { CAT, judge } from '../src/jobsRules.js';
import { KINDS, kindsOf, queryOf, talkOf } from '../src/jobsFirms.js';

export const ROUND_ALL = 32, SITES = 15, ASKS = 3, SHOW = 8;
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

/** The wishes as the base has them → safe ones, or null. */
export function nearOf(v) {
  const cats = (Array.isArray(v?.cats) ? v.cats : []).filter((c) => typeof c === 'string' && Object.hasOwn(CAT, c)).slice(0, 12), lat = Number(v?.lat), lng = Number(v?.lng);
  return cats.length && Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? { cats, lat, lng, cc: /^[a-z]{2}$/.test(v.cc || '') ? v.cc : 'xx', city: str(v.city, 60), km: Math.min(50, Math.max(3, Number(v.km) || 25)) } : null;
}
export const kmOf = (a, b) => { const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

/** One page of companies from Google Places. The same key as the app's, and it allows our site. */
export async function search(w, kind, token = '') {
  const dy = w.km / 111, dx = w.km / (111 * Math.max(0.2, Math.cos((w.lat * Math.PI) / 180)));
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.VITE_GMAPS_KEY || '', 'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.businessStatus,places.websiteUri,nextPageToken', Referer: 'https://living-muslim.app/app/' },
    body: JSON.stringify({ textQuery: queryOf(kind, w.cc), pageSize: 20, locationRestriction: { rectangle: { low: { latitude: w.lat - dy, longitude: w.lng - dx }, high: { latitude: w.lat + dy, longitude: w.lng + dx } } }, ...(token ? { pageToken: token } : {}) }),
  });
  if (!r.ok) throw new Error(`places ${r.status}`);
  const j = await r.json();
  return { next: str(j.nextPageToken, 3000), l: (j.places || []).filter((p) => p.id && p.location && (!p.businessStatus || p.businessStatus === 'OPERATIONAL'))
    .map((p) => ({ g: p.id, name: str(p.displayName?.text, 120), site: str(p.websiteUri, 600), km: kmOf(w, { lat: p.location.latitude, lng: p.location.longitude }) })) };
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
/** One company is known by the address of its site: two branches are one, and it gets one letter. */
export const idOf = (site) => `site:${createHash('sha256').update(hostOf(site)).digest('hex').slice(0, 16)}`;
/** What the site says → the vacancy as the chat holds it, or null when it is not for this person. */
export function rowOf(s, f, w, now = Date.now()) {
  const fit = s?.st === 'ok' ? s.v.filter((x) => w.cats.includes(x.c)) : [];
  if (!fit.length) return null;
  const x = fit[0], host = hostOf(f.site);
  return { id: idOf(f.site), s: 'site', t: x.o, tr: x.t, more: fit.slice(1, 3).map((y) => y.t), c: s.n || host, g: w.city, r: 0, ty: '', sal: null, salt: x.p, cat: [x.c], u: s.u || `https://${host}/`, at: Math.floor(now / 1000), ex: 0,
    x: [x.o, x.s, x.p].filter(Boolean).join('. '), f: {}, d: [], l: s.l || talkOf(w.cc)[0], to: s.m, tel: s.m ? '' : s.tel || '', km: Math.max(1, Math.round(f.km)) };
}

/** The round of one person. may: one more search for all of us today? Returns what the base keeps, or null when nothing could be looked at. */
export async function round(p, client, { find = search, read = readSite, may = () => take('jobs_round', 'all', ROUND_ALL), now = Date.now() } = {}) {
  const w = nearOf(p.near);
  if (!w) return { n: p.n, seen: [], rows: [], rest: 7 };
  const all = kindsOf(w.cats), kinds = all.length > 1 ? all.filter((k) => k !== 'office' && KINDS[k]) : all; // an agency's vacancies are not its own
  const known = new Set(p.skip || []), had = new Set(p.had || []), hosts = new Set(), todo = [], seen = [];
  let n = Number(p.n) || 0, token = '', asked = 0;
  for (let i = 0; i < Math.min(ASKS, kinds.length * 2) && todo.length < SITES; i++) {
    if (!(await may())) break;
    const r = await find(w, kinds[n % kinds.length], token); asked++;
    let fresh = 0;
    for (const f of r.l.sort((a, b) => a.km - b.km)) {
      if (known.has(f.g) || f.km > w.km) continue;
      known.add(f.g); fresh++;
      const id = f.site && idOf(f.site);
      if (!f.site || judge(f.name, '').hide) { seen.push({ g: f.g, st: 'nosite' }); continue; }
      if (had.has(id) || hosts.has(id)) { seen.push({ g: f.g, st: 'nosite' }); continue; }
      if (todo.length < SITES) { hosts.add(id); todo.push(f); } // the others wait for another night
    }
    // little that is new on this page: the next one, else another kind of companies
    if (fresh < 5 && r.next && !token) token = r.next; else { token = ''; n++; }
  }
  if (!asked) return null;
  const rows = [], work = async () => {
    for (let f = todo.shift(); f; f = todo.shift()) {
      const s = await read(f.site, p.lang === 'en' ? 'en' : 'ru', client).catch(() => ({ st: 'closed' })), row = rowOf(s, f, w, now);
      if (row) rows.push(row);
      seen.push({ g: f.g, st: row ? 'seek' : s.st === 'ok' ? 'none' : 'closed', ...(row ? { job: row } : {}) });
    }
  }, sites = todo.length;
  await Promise.all(Array.from({ length: 5 }, work));
  rows.sort((a, b) => Number(Boolean(b.to)) - Number(Boolean(a.to)) || a.km - b.km);
  return { n, seen, rows: rows.slice(0, SHOW), rest: sites < 4 ? 3 : 0 };
}

/** Once a minute: at most two people, until everybody has had their round. */
export async function roundTick(rpc, secret, client, opt = {}) {
  if (!process.env.VITE_GMAPS_KEY || !client) return '';
  const due = (await rpc('lm_ja_near_due', { p_secret: secret, p_max: 2 }).catch((e) => { if (/ 404$/.test(e.message)) return null; throw e; })) || [];
  const done = await Promise.all(due.map(async (p) => {
    const r = await round(p, client, opt).catch((e) => { console.error('jobs round', String(e?.message || e).slice(0, 120)); return null; });
    if (!r) return '';
    await rpc('lm_ja_near_put', { p_secret: secret, p_uid: p.uid, p_day: p.day, p_n: r.n, p_seen: r.seen, p_rows: r.rows, p_rest: r.rest });
    return `${r.seen.length} places, ${r.rows.length} seek`;
  }));
  return done.filter(Boolean).join('; ');
}
