// «Компании рядом»: what the company's own site says about work (02.01.2027; the server reads it, api/_jobsSite.js).
// The site is read only when the person opens a company. On the phone stay, for three days and by the id of the place, only
// the names of the vacancies, for the list; the address and the pages live in the memory of the open app.
import { accessToken } from './auth';
import { LANG } from './i18n';
import type { Fail } from './jobs';

/** t: the title in the person's language, o: as on the site, s: schedule and the like, p: pay, c: profession or ''. */
export interface SiteJob { t: string; o: string; s: string; p: string; c: string }
/** closed: could not be read; social: only a page in a social network. m: address, mu: the page it is on, u: the page with jobs, l: its language. */
export interface SiteSays { st: 'ok' | 'closed' | 'social'; v: SiteJob[]; open: boolean; l: string; m: string; mu: string; u: string; at: number }

const KEY = 'lm.jobSites', DAYS = 3;
const MEM = new Map<string, Promise<SiteSays | Fail>>();
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
const web = (v: unknown) => { const u = str(v, 600); return /^https?:\/\//.test(u) ? u : ''; };

type Kept = Record<string, { at: number; v: string[] }>;
/** id of a place → the names of its vacancies, [] when its site names none. */
export function seenSites(now = Date.now()): Kept {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}') as Kept).filter(([, x]) => x && Array.isArray(x.v) && now - x.at < DAYS * 864e5)); } catch { return {}; }
}
const keep = (gid: string, v: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([[gid, { at: Date.now(), v }] as const, ...Object.entries(seenSites()).filter(([k]) => k !== gid)].slice(0, 150)))); } catch { /* full */ } };

async function ask(gid: string, url: string): Promise<SiteSays | Fail> {
  const t = await accessToken();
  if (!t) return 'signin';
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'jobs', kind: 'site', lang: LANG, url }), signal: AbortSignal.timeout(40_000) });
    if (r.status === 401) return 'signin';
    const j = (await r.json().catch(() => null)) as { site?: Record<string, unknown>; error?: unknown } | null, x = j?.site;
    if (r.status === 429) return j?.error === 'limit' ? 'limit' : 'net'; // else it is the guard of the server: too many at once, a minute later it works
    if (!r.ok || !x || !['ok', 'closed', 'social'].includes(String(x.st))) return 'net';
    const v = (Array.isArray(x.v) ? x.v : []).map((j) => ({ t: str(j?.t, 90), o: str(j?.o, 90), s: str(j?.s, 90), p: str(j?.p, 50), c: str(j?.c, 20) })).filter((j) => j.t && j.o);
    if (x.st === 'ok') keep(gid, v.map((j) => j.t).slice(0, 4));
    return { st: x.st as SiteSays['st'], v, open: x.open === true, l: str(x.l, 2), m: str(x.m, 90), mu: web(x.mu), u: web(x.u), at: Date.now() };
  } catch { return 'net'; }
}
/** One reading of a site while the app is open; what failed is asked again. */
export function siteOf(gid: string, url: string): Promise<SiteSays | Fail> {
  const old = MEM.get(gid);
  if (old) return old;
  const p = ask(gid, url).then((x) => { if (typeof x !== 'object') MEM.delete(gid); return x; });
  MEM.set(gid, p);
  return p;
}
/** The reading that is going on or done; null when this site was not asked for. */
export const readingOf = (gid: string) => MEM.get(gid) ?? null;
/** The vacancies of the person's own trades first. */
export const sortJobs = (v: SiteJob[], cats: string[]) => [...v].sort((a, b) => Number(cats.includes(b.c)) - Number(cats.includes(a.c)));
