// «Работа» near home: how far the town of an ad is, and the companies around the person's town (src/jobsFirms.js has the words).
// An ad names only its town, so the kilometres are from town to town, about. Towns come from the open GeoNames data and may be
// kept; companies come from Google Maps and live only in the memory of the open page.
import { searchWorld } from './components/CityPicker';
import { googleFirm, googleFirms, type Firm, type FirmCard } from './gmaps';
import { distanceKm } from './safar';
import { judge, SRC, type Job } from './jobsRules';
import { CARD_DAY, FIRMS_DAY, KINDS, SEARCH_DAY, queryOf } from './jobsFirms';
import type { JobsMine, Town } from './jobs';

const TOWNS = 'lm.jobTowns';
type Known = Record<string, [number, number] | 0>;
const readTowns = (): Known => { try { return JSON.parse(localStorage.getItem(TOWNS) || '{}') as Known; } catch { return {}; } };
/** «Praha 5», «Ruisbroek (brab.)», «Brno, Brno-město» → the town itself. */
const townOf = (g: string) => g.split(',')[0].replace(/\(.*?\)|\d+/g, ' ').replace(/\s+/g, ' ').trim();
const keyOf = (j: Job) => { const t = townOf(j.g); return t ? `${SRC[j.s].where}:${t}` : ''; };
/** Kilometres from the town to each ad, by id; an unknown town is left out. New towns are looked up, not more than 60 at once. */
export async function kmOf(rows: Job[], from: Town): Promise<Record<string, number>> {
  const known = readTowns(), miss = [...new Set(rows.map(keyOf))].filter((k) => k && known[k] === undefined).slice(0, 60);
  if (miss.length) {
    const ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 6000);
    const work = async () => { for (let k = miss.pop(); k && !ctl.signal.aborted; k = miss.pop()) { const [cc, t] = [k.slice(0, 2), k.slice(3)]; try { const f = (await searchWorld(t, cc, ctl.signal))[0]; known[k] = f ? [Math.round(f.lat * 100) / 100, Math.round(f.lng * 100) / 100] : 0; } catch { return; } } };
    await Promise.all(Array.from({ length: 6 }, work)); clearTimeout(stop);
    try { localStorage.setItem(TOWNS, JSON.stringify(Object.fromEntries(Object.entries(known).slice(-800)))); } catch { /* full */ }
  }
  const out: Record<string, number> = {};
  for (const j of rows) { const p = known[keyOf(j)]; if (p) out[j.id] = Math.round(distanceKm(from, { lat: p[0], lng: p[1] })); }
  return out;
}

// ===== companies =====
const today = () => new Date().toLocaleDateString('en-CA');
/** One more request today? Google counts them, and above the free part they cost money. */
function take(k: 's' | 'c', max: number): boolean {
  const key = 'lm.jobAsks';
  try {
    const v = JSON.parse(localStorage.getItem(key) || '{}') as { d?: string; s?: number; c?: number }, x = v.d === today() ? v : { d: today() }, n = x[k] ?? 0;
    if (n >= max) return false;
    localStorage.setItem(key, JSON.stringify({ ...x, [k]: n + 1 })); return true;
  } catch { return true; }
}
export type Near = Firm & { km: number };
const LISTS = new Map<string, Near[]>(), CARDS = new Map<string, FirmCard>();
/** The companies of one kind, nearest first. 'limit': enough for today; 'net': Google did not answer. */
export async function firmsOf(kind: string, cc: string, from: Town, km: number): Promise<Near[] | 'limit' | 'net'> {
  const r = km || 50, key = [kind, cc, from.lat, from.lng, r].join('|'), old = LISTS.get(key);
  if (old) return old;
  if (!take('s', SEARCH_DAY)) return 'limit';
  try {
    const got = await googleFirms(queryOf(kind, cc), from, r);
    const l = got.map((f) => ({ ...f, km: distanceKm(from, f) })).filter((f) => f.name && f.km <= r && !judge(`${f.name} ${f.kind}`, '').hide).sort((a, b) => a.km - b.km);
    LISTS.set(key, l); return l;
  } catch { return 'net'; }
}
export async function firmCard(gid: string): Promise<FirmCard | 'limit' | 'net'> {
  const old = CARDS.get(gid);
  if (old) return old;
  if (!take('c', CARD_DAY)) return 'limit';
  try { const c = await googleFirm(gid); CARDS.set(gid, c); return c; } catch { return 'net'; }
}
/** The same search on Google's own site: for when the map does not open here. */
export const mapsUrl = (kind: string, cc: string, from: Town) => `https://www.google.com/maps/search/${encodeURIComponent(`${KINDS[kind] ? queryOf(kind, cc) : ''} ${from.name}`.trim())}/@${from.lat},${from.lng},11z`;

/** Letters to companies today; ten are enough. */
export const wroteToday = (m: JobsMine) => Object.values(m.firms ?? {}).filter((t) => new Date(t).toLocaleDateString('en-CA') === today()).length;
export const canWrite = (m: JobsMine, gid: string) => Boolean(m.firms?.[gid]) || wroteToday(m) < FIRMS_DAY;
/** A mail as one types it from a site. */
export const mailOk = (s: string) => /^[^\s@<>"(),;:?&]+@[^\s@<>"(),;:?&]+\.[a-z]{2,}$/i.test(s.trim());
