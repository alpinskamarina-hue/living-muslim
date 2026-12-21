// «Определять место автоматически»: on open (and on coming back to the app) quietly check where the phone is,
// only when geolocation is already allowed. Moved more than 10 km: the city and prayer times follow by themselves.
// More than 80 km from home and no trip: offer «Сафар» instead of silently moving home.
import { locate } from './mosques';
import { distanceKm, tripOn, MIN_KM } from './safar';
import { PLACES } from './prayer';
import { LANG, _t } from './i18n';
import type { AppState } from './types';

export const AUTO_KM = 10;
export const FAR_KM = MIN_KM;
/** Not more often than this between two checks (the phone's fix is also reused for 10 minutes). */
const EVERY_MS = 10 * 60 * 1000;
const AT_KEY = 'lm.place.at';
const ASKED_KEY = 'lm.place.asked';
const SKIP_KEY = 'lm.place.skip';

export interface Spot { name: string; lat: number; lng: number }
export type PlaceResult =
  | { kind: 'home'; spot: Spot; by?: 'ip' | 'phone' }
  | { kind: 'trip'; spot: Spot }
  | { kind: 'far'; spot: Spot; km: number; home: string };

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export const autoOn = (s: AppState) => s.settings.autoPlace !== false;

/** The built-in default (Amsterdam) that nobody chose: a new person whose city we do not know yet.
 *  Only before the helper's first step on this phone (lm.onb empty), so someone who really chose Amsterdam keeps it. */
export const placeUnset = (s: AppState) => !s.settings.placeBy && !read('lm.onb')
  && Math.abs(s.settings.lat - 52.3676) < 1e-4 && Math.abs(s.settings.lng - 4.9041) < 1e-4;
/** Home is only a guess (the default or the internet): the phone's location may simply replace it, no «далеко от дома». */
export const placeGuess = (s: AppState) => placeUnset(s) || s.settings.placeBy === 'ip';

/** Roughly where the person is, from the internet connection (city level, no permission needed). Null when unknown. */
export async function ipSpot(): Promise<Spot | null> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch('/api/hit?ip=1', { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!r.ok) return null;
    const j = await r.json();
    if (!j?.ok || !Number.isFinite(j.lat) || !Number.isFinite(j.lng)) return null;
    let name = await cityName(j.lat, j.lng);
    if (genericName(name) && j.city) name = String(j.city);
    return { name, lat: j.lat, lng: j.lng };
  } catch { return null; }
}

/** Ask the phone for its place, with the reason when it does not give one. */
export type PhoneFix = { pos: { lat: number; lng: number } } | { err: 'denied' | 'off' | 'none' };
export function phoneSpot(): Promise<PhoneFix> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve({ err: 'none' });
  const once = (opt: PositionOptions) => new Promise<PhoneFix>((res) => {
    try {
      navigator.geolocation.getCurrentPosition(
        (p) => res({ pos: { lat: p.coords.latitude, lng: p.coords.longitude } }),
        (e) => res({ err: e.code === 1 ? 'denied' : 'off' }),
        opt,
      );
    } catch { res({ err: 'none' }); }
  });
  // A quick rough fix first (Wi-Fi / cell, a recent one is fine); if that fails, one more try with more time.
  return once({ enableHighAccuracy: false, timeout: 12000, maximumAge: 30 * 60 * 1000 })
    .then((r) => ('err' in r && r.err === 'off' ? once({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }) : r));
}

/** A place saved without a real city name («Моё место», «около: X», «Где я сейчас»): worth naming even without moving. */
export const genericName = (n?: string) => !n || ['Моё место', 'My location', 'Где я сейчас', 'Where I am now', _t("Моё место"), _t("Где я сейчас")].includes(n) || /^(около: |near )/.test(n);

async function permState(): Promise<string> {
  try { const st = await (navigator as any).permissions?.query({ name: 'geolocation' }); return st?.state ?? 'unknown'; } catch { return 'unknown'; }
}

/** The nearest city from our own list, with «около» when it is not really that city. */
function fromList(lat: number, lng: number): string {
  let best = PLACES[0], d = Infinity;
  for (const p of PLACES) {
    const k = distanceKm({ lat, lng }, p);
    if (k < d) { d = k; best = p; }
  }
  if (!best) return _t("Моё место");
  return d <= 12 ? best.name : d <= 40 ? _t("около: {0}", best.name) : _t("Моё место");
}

/** The city name: OpenStreetMap on a ~1 km grid (no exact spot leaves the phone), our list as the fallback. */
export async function cityName(lat: number, lng: number): Promise<string> {
  const g = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${g(lat)}&lon=${g(lng)}&accept-language=${LANG === 'en' ? 'en' : 'ru'}`, { signal: ctl.signal });
    clearTimeout(t);
    if (r.ok) {
      const j = await r.json();
      const a = j?.address ?? {};
      const n = a.city || a.town || a.village || a.municipality || a.county || '';
      if (n) return String(n).slice(0, 60);
    }
  } catch { /* offline or blocked: the list will do */ }
  return fromList(lat, lng);
}

const skipped = (p: { lat: number; lng: number }) => {
  try {
    const s = JSON.parse(read(SKIP_KEY) || 'null');
    return s && Date.now() - s.at < 3 * 864e5 && distanceKm(s, p) < 30;
  } catch { return false; }
};
/** «Не сейчас» on the far offer: keep quiet about this place for three days. */
export const skipFar = (p: { lat: number; lng: number }) => write(SKIP_KEY, JSON.stringify({ lat: p.lat, lng: p.lng, at: Date.now() }));

/** One quiet check. `force` skips the 10-minute pause (the Profile switch just turned on). */
export async function checkPlace(s: AppState, today: string, force = false): Promise<PlaceResult | null> {
  if (!autoOn(s)) return null;
  const last = Number(read(AT_KEY) || 0);
  if (!force && Date.now() - last < EVERY_MS) return null;
  const guess = placeGuess(s);
  // Location never asked on this phone yet: ask once (the switch is on by default), then only quietly.
  // A new person is not asked on open: the helper asks in step 1, with the reason, so the answer is more often «yes».
  let pos = await locate(true);
  if (!pos && !guess && !read(ASKED_KEY) && (await permState()) === 'prompt') { write(ASKED_KEY, '1'); pos = await locate(false); }
  if (!pos) {
    // No phone location and the city was never set: take it roughly from the internet instead of Amsterdam.
    if (!placeUnset(s)) return null;
    write(AT_KEY, String(Date.now()));
    const spot = await ipSpot();
    return spot ? { kind: 'home', spot, by: 'ip' } : null;
  }
  write(AT_KEY, String(Date.now()));
  const home = s.settings;
  // Home was only a guess: the phone knows better, just take it.
  if (guess && !(tripOn(s, today) && s.trip)) return { kind: 'home', spot: { name: await cityName(pos.lat, pos.lng), lat: pos.lat, lng: pos.lng }, by: 'phone' };
  if (tripOn(s, today) && s.trip) {
    // On a trip: the trip's place follows the phone; home stays where it is.
    if (distanceKm(s.trip, pos) <= AUTO_KM && !genericName(s.trip.place)) return null;
    const name = await cityName(pos.lat, pos.lng);
    if (distanceKm(s.trip, pos) <= AUTO_KM && (genericName(name) || name === s.trip.place)) return null;
    return { kind: 'trip', spot: { name, lat: pos.lat, lng: pos.lng } };
  }
  const km = distanceKm(home, pos);
  if (km <= AUTO_KM && !genericName(home.place)) return null;
  const spot = { name: await cityName(pos.lat, pos.lng), lat: pos.lat, lng: pos.lng };
  // Same spot, only the name was missing: name it, or leave it if we still have no better name.
  if (km <= AUTO_KM) return genericName(spot.name) || spot.name === home.place ? null : { kind: 'home', spot };
  if (km > FAR_KM) return skipped(pos) ? null : { kind: 'far', spot, km: Math.round(km), home: home.place };
  return { kind: 'home', spot };
}
