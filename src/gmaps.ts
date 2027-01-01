// Google Maps for «Мечети рядом» and «Время намаза» (approved mockup 04.12).
// The browser key only works on living-muslim.app and our preview links, and only for Maps JS + Places.
// Everything here is optional: no key, no network or a used-up quota → the callers fall back to
// OpenStreetMap and the plain radar, exactly as before.
import { LANG } from './i18n';

export const GMAPS_KEY: string = (import.meta.env.VITE_GMAPS_KEY as string | undefined) ?? '';
export const hasGmaps = () => !!GMAPS_KEY;

let loading: Promise<any> | null = null;

/** Load the Maps JavaScript API once per page. Resolves with `google.maps`. */
export function loadGmaps(): Promise<any> {
  const w = window as any;
  if (w.google?.maps?.Map) return Promise.resolve(w.google.maps);
  if (!GMAPS_KEY) return Promise.reject(new Error('no key'));
  if (loading) return loading;
  loading = new Promise((res, rej) => {
    const cb = `__lmGmaps${Date.now()}`;
    const t = setTimeout(() => { loading = null; rej(new Error('timeout')); }, 15000);
    w[cb] = () => { clearTimeout(t); delete w[cb]; res(w.google.maps); };
    // A wrong key or a quota stop: Google calls this instead of throwing.
    w.gm_authFailure = () => { w.__lmGmapsFailed = true; window.dispatchEvent(new Event('lm-gmaps-fail')); };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GMAPS_KEY)}&v=weekly&loading=async&libraries=places&language=${LANG}&callback=${cb}`;
    s.async = true;
    s.onerror = () => { clearTimeout(t); loading = null; rej(new Error('script')); };
    document.head.appendChild(s);
  });
  return loading;
}

export const gmapsFailed = () => !!(window as any).__lmGmapsFailed;

/** One opening-hours period: [day 0=Sun, hour, minute]. No close = open around the clock. */
export interface Period { o: [number, number, number]; c?: [number, number, number] }

export interface GPlace {
  gid: string; name: string; lat: number; lng: number; addr?: string;
  rating?: number; nRating?: number; phone?: string; hours?: Period[];
}

const pt = (p: any): [number, number, number] => [p.day ?? 0, p.hour ?? 0, p.minute ?? 0];

/** Mosques around a point from Google Places (New). One request, up to 20 places. */
export async function googleMosques(at: { lat: number; lng: number }, radiusM: number): Promise<GPlace[]> {
  const maps = await loadGmaps();
  const { Place } = await maps.importLibrary('places');
  const { places } = await Place.searchNearby({
    fields: ['id', 'displayName', 'location', 'formattedAddress', 'rating', 'userRatingCount', 'nationalPhoneNumber', 'regularOpeningHours'],
    locationRestriction: { center: at, radius: radiusM },
    includedTypes: ['mosque'],
    maxResultCount: 20,
    rankPreference: 'DISTANCE',
    language: LANG,
  });
  return (places ?? []).map((p: any): GPlace => ({
    gid: p.id,
    name: p.displayName ?? '',
    lat: p.location.lat(),
    lng: p.location.lng(),
    addr: shortAddr(p.formattedAddress),
    rating: p.rating ?? undefined,
    nRating: p.userRatingCount ?? undefined,
    phone: p.nationalPhoneNumber ?? undefined,
    hours: p.regularOpeningHours?.periods?.map((x: any) => ({ o: pt(x.open), c: x.close ? pt(x.close) : undefined })),
  }));
}

/** A company for «Работа → Компании рядом». Live only: by Google's terms nothing of it is kept, only `gid` may be. */
export interface Firm { gid: string; name: string; kind: string; lat: number; lng: number }
/** Companies by a few words in a square around a point. One request, up to 20. Only the cheaper fields: phone, site and hours come with the card. */
export async function googleFirms(q: string, at: { lat: number; lng: number }, km: number): Promise<Firm[]> {
  const maps = await loadGmaps();
  const { Place } = await maps.importLibrary('places');
  const dy = km / 111, dx = km / (111 * Math.max(0.2, Math.cos((at.lat * Math.PI) / 180)));
  const { places } = await Place.searchByText({
    textQuery: q, fields: ['id', 'displayName', 'location', 'primaryTypeDisplayName', 'businessStatus'],
    locationRestriction: { north: at.lat + dy, south: at.lat - dy, east: at.lng + dx, west: at.lng - dx },
    maxResultCount: 20, language: LANG,
  });
  return (places ?? []).filter((p: any) => p.location && (!p.businessStatus || p.businessStatus === 'OPERATIONAL'))
    .map((p: any): Firm => ({ gid: p.id, name: p.displayName ?? '', kind: p.primaryTypeDisplayName ?? '', lat: p.location.lat(), lng: p.location.lng() }));
}
export interface FirmCard { phone: string; site: string; hours?: Period[] }
export async function googleFirm(gid: string): Promise<FirmCard> {
  const maps = await loadGmaps();
  const { Place } = await maps.importLibrary('places');
  const p = new Place({ id: gid });
  await p.fetchFields({ fields: ['internationalPhoneNumber', 'websiteURI', 'regularOpeningHours'] });
  return { phone: p.internationalPhoneNumber ?? '', site: /^https?:\/\//.test(p.websiteURI ?? '') ? p.websiteURI : '', hours: p.regularOpeningHours?.periods?.map((x: any) => ({ o: pt(x.open), c: x.close ? pt(x.close) : undefined })) };
}

/** The street address at a point, from Google's geocoder; '' when there is none or the key may not geocode. */
export async function googleAddress(at: { lat: number; lng: number }): Promise<string> {
  const maps = await loadGmaps();
  const { Geocoder } = await maps.importLibrary('geocoding');
  const { results } = await new Geocoder().geocode({ location: at, language: LANG });
  const part = (r: any, t: string): string => r.address_components.find((c: any) => c.types.includes(t))?.long_name ?? '';
  for (const r of results ?? []) {
    const road = part(r, 'route');
    if (road) return [road, part(r, 'street_number')].filter(Boolean).join(' ');
  }
  return '';
}

/** «Street 12, 1056 Amsterdam, Netherlands» → «Street 12». */
function shortAddr(a?: string) {
  if (!a) return undefined;
  return a.split(',')[0].trim() || undefined;
}

/** A photo of the place, fetched only when someone opens its card. */
export async function placePhoto(gid: string): Promise<string | null> {
  const maps = await loadGmaps();
  const { Place } = await maps.importLibrary('places');
  const p = new Place({ id: gid });
  await p.fetchFields({ fields: ['photos'] });
  const ph = p.photos?.[0];
  return ph ? ph.getURI({ maxWidth: 640, maxHeight: 360 }) : null;
}

/** Open now? And until / from when, as "HH:MM". Uses the phone's clock: the mosque is nearby. */
export function openState(hours: Period[] | undefined, now = new Date()): { open: boolean; at?: string } | null {
  if (!hours?.length) return null;
  if (hours.length === 1 && !hours[0].c) return { open: true };
  const WEEK = 7 * 1440;
  const m = (p: [number, number, number]) => p[0] * 1440 + p[1] * 60 + p[2];
  const t = now.getDay() * 1440 + now.getHours() * 60 + now.getMinutes();
  const hm = (p: [number, number, number]) => `${String(p[1]).padStart(2, '0')}:${String(p[2]).padStart(2, '0')}`;
  for (const h of hours) {
    if (!h.c) continue;
    const o = m(h.o); let c = m(h.c);
    if (c <= o) c += WEEK;
    if ((t >= o && t < c) || (t + WEEK >= o && t + WEEK < c)) return { open: true, at: hm(h.c) };
  }
  // Closed: the next opening.
  let best: { d: number; p: [number, number, number] } | null = null;
  for (const h of hours) {
    const d = (m(h.o) - t + WEEK) % WEEK;
    if (!best || d < best.d) best = { d, p: h.o };
  }
  return { open: false, at: best && best.d < 1440 ? hm(best.p) : undefined };
}

export interface Found { name: string; sub: string; lat: number; lng: number }

let session: any = null;
/** City / district / address search for the place picker (Places Autocomplete, one session per pick). */
export async function searchPlaces(q: string, near?: { lat: number; lng: number }): Promise<{ text: string; sub: string; pick: () => Promise<Found> }[]> {
  const maps = await loadGmaps();
  const { AutocompleteSuggestion, AutocompleteSessionToken } = await maps.importLibrary('places');
  session = session ?? new AutocompleteSessionToken();
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: q, sessionToken: session, language: LANG,
    ...(near ? { origin: near, locationBias: { center: near, radius: 50000 } } : {}),
  });
  return (suggestions ?? []).filter((s: any) => s.placePrediction).slice(0, 6).map((s: any) => {
    const pp = s.placePrediction;
    return {
      text: pp.mainText?.text ?? pp.text?.text ?? '',
      sub: pp.secondaryText?.text ?? '',
      pick: async () => {
        const p = pp.toPlace();
        await p.fetchFields({ fields: ['displayName', 'location'] });
        session = null; // the session ends with the details call
        return { name: p.displayName ?? pp.mainText?.text ?? '', sub: pp.secondaryText?.text ?? '', lat: p.location.lat(), lng: p.location.lng() };
      },
    };
  });
}
