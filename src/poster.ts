// QR-плакаты для мечетей (step 5 of the services' growth, mockup approved 05.12.2026, /mnt/project-files/services-qr/).
// One short code per mosque (supabase/posters.sql); the QR leads to /m/<code>: that mosque's prayer times.
// Counted per device: opened, added to calendar, made it their mosque. Never who.
import { cloudMe, cloudRpc, isCloud } from './cloud';
import { deviceId } from './usage';

export type PosterKind = 'prayer' | 'ramadan' | 'khutba';
export interface Poster { code: string; place: string; name: string; addr?: string; lat: number; lng: number; tz?: string }
export const POSTER_RE = /^[a-z0-9-]{3,30}$/;

const TR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
  ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', ä: 'a', é: 'e',
};
const STOP = new Set(['mechet', 'mechet-', 'mosque', 'masjid', 'mescidi', 'camii', 'cami', 'dzhami', 'sobornaya', 'the', 'of', 'al', 'el', 'v', 'na', 'i']);
/** "Мечеть «Ар-Рахма»" → "ar-rahma"; the server makes it unique ("ar-rahma-2"). */
export function posterSlug(name: string): string {
  const w = name.toLowerCase().split('').map((ch) => TR[ch] ?? ch).join('').replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter((x) => x && !STOP.has(x));
  const s = w.join('-').slice(0, 24).replace(/-+$/, '');
  return s.length >= 3 ? s : 'masjid';
}

/** The code of a mosque (made once on the server, kept on this phone too). */
export async function posterCode(m: { id: string; name: string; addr?: string; lat: number; lng: number }, kind: PosterKind): Promise<string | null> {
  if (!isCloud) return null;
  const me = cloudMe();
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* */ }
  try {
    const c = await cloudRpc<string>('lm_poster_make', {
      p_place: m.id, p_name: m.name, p_addr: m.addr ?? null, p_lat: m.lat, p_lng: m.lng, p_tz: tz || null,
      p_slug: posterSlug(m.name), p_kind: kind, p_uid: me?.uid ?? null, p_token: me?.token ?? null,
    });
    return c && POSTER_RE.test(c) ? c : null;
  } catch { return null; }
}

export async function posterGet(code: string): Promise<Poster | null> {
  if (!POSTER_RE.test(code)) return null;
  try { return await cloudRpc<Poster | null>('lm_poster_get', { p_code: code }); } catch { return null; }
}

const DONE = 'lm.poster.hit';
/** Opened / added to calendar / made it mine: once per device (the server keeps it once too). */
export function posterHit(code: string, kind: PosterKind, act: 'open' | 'cal' | 'mine') {
  if (!isCloud || !POSTER_RE.test(code)) return;
  const k = `${code}:${kind}:${act}`;
  try { const d = JSON.parse(localStorage.getItem(DONE) || '[]') as string[]; if (d.includes(k)) return; localStorage.setItem(DONE, JSON.stringify([...d, k].slice(-60))); } catch { /* */ }
  void cloudRpc<boolean>('lm_poster_hit', { p_code: code, p_vid: deviceId(), p_kind: kind, p_act: act }).catch(() => false);
}

/** The printable page (the server draws it with the QR): /m/<code>/print?k=…&l=… */
export function posterPrintUrl(code: string, kind: PosterKind, lang: 'ru' | 'en') {
  const host = /^(www\.)?living-muslim\.(app|vercel\.app)$/.test(location.hostname) ? 'https://living-muslim.app' : location.origin;
  return `${host}/m/${code}/print?k=${kind}&l=${lang}`;
}

export interface MyPoster { code: string; name: string; kinds: PosterKind[]; open: number; cal: number; mine: number; khutba: number }
/** «Твои плакаты»: mosques I made posters for, with the numbers. */
export async function myPosters(days = 30): Promise<MyPoster[]> {
  const me = cloudMe();
  if (!me) return [];
  try { return (await cloudRpc<MyPoster[] | null>('lm_poster_mine', { p_uid: me.uid, p_token: me.token, p_days: days })) ?? []; } catch { return []; }
}
