// iPhone: an app added to the home screen starts with empty storage. Only Safari's cookies are copied into it,
// once, at the moment of adding (iOS 17.2+). So while the site is open in Safari, the phone keeps an encrypted
// copy of its data on our server under a random id, and the id + key sit in a cookie. The new home-screen app
// reads the cookie, takes the copy (the server deletes it), decrypts it and starts with everything in place.
// The key never leaves the phone: the server holds only ciphertext. Copies older than 30 days are dropped.
// No imports: this runs in main.tsx before the app code loads.
const isIOS = () => (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const CK = 'lm_mv';
const DONE = 'lm.mvDone';
// A sign-in session must not live in two places (its refresh token rotates): the app signs in again.
const SKIP = new Set(['lm.auth', 'lm.mvDone', 'lm.cloudAt']);

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s: string) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const pipe = async (u: Uint8Array, t: { readable: ReadableStream; writable: WritableStream }) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t as any)).arrayBuffer());
const zip = typeof CompressionStream === 'function';

function cookie(): { id: string; key: string } | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${CK}=([A-Za-z0-9_-]{32,})\\.([A-Za-z0-9_-]{40,})`));
  return m ? { id: m[1], key: m[2] } : null;
}
function makeCookie() {
  const r = (n: number) => b64(crypto.getRandomValues(new Uint8Array(n)));
  const v = { id: r(24), key: r(32) };
  document.cookie = `${CK}=${v.id}.${v.key}; Max-Age=2592000; Path=/; SameSite=Lax; Secure`;
  return v;
}
const aes = (k: string) => crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive: fn === 'lm_move_put', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Is this Safari on an iPhone, before installing? Then the copy is worth keeping fresh. */
export const needsMove = () => typeof window !== 'undefined' && isIOS() && !isStandalone() && !/claude|anthropic/.test(location.hostname);

let busy = false;
/** Safari side: pack, encrypt and upload this phone's data (called after changes and when the install steps open). */
export async function movePack(): Promise<void> {
  if (!needsMove() || busy || !crypto?.subtle) return;
  busy = true;
  try {
    const d: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      const v = localStorage.getItem(k) ?? '';
      if (SKIP.has(k) || !(k.startsWith('lm.') || k === 'qadam.v1')) continue;
      if (k !== 'qadam.v1' && v.length > 200000) continue;
      d[k] = v;
    }
    if (!d['qadam.v1']) return;
    const c = cookie() ?? makeCookie();
    let raw = enc.encode(JSON.stringify({ v: 1, at: Date.now(), d }));
    if (zip) raw = await pipe(raw, new CompressionStream('gzip'));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(c.key), raw));
    await rpc('lm_move_put', { p_id: c.id, p_data: (zip ? 'z' : 'j') + b64(iv) + '.' + b64(ct) });
  } catch { /* try again after the next change */ } finally { busy = false; }
}

const emptyHere = () => { try { const s = JSON.parse(localStorage.getItem('qadam.v1') || 'null'); return !s || (!(s.habits ?? []).length && !Object.keys(s.log ?? {}).length && !Object.keys(s.prayers ?? {}).length); } catch { return true; } };

/** Home-screen side, before the app starts: bring Safari's data in once. Resolves true when something came in. */
export async function moveIn(): Promise<boolean> {
  try {
    if (!isIOS() || !isStandalone() || localStorage.getItem(DONE) || !crypto?.subtle) return false;
    const c = cookie();
    if (!c || !emptyHere()) { localStorage.setItem(DONE, '1'); return false; }
    const got: string | null = await rpc('lm_move_take', { p_id: c.id });
    localStorage.setItem(DONE, '1');
    document.cookie = `${CK}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
    if (!got) return false;
    const [iv, ct] = got.slice(1).split('.');
    let raw = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aes(c.key), unb64(ct)));
    if (got[0] === 'z') raw = await pipe(raw, new DecompressionStream('gzip'));
    const x = JSON.parse(dec.decode(raw)) as { d?: Record<string, string> };
    for (const [k, v] of Object.entries(x.d ?? {})) if (k === 'qadam.v1' || localStorage.getItem(k) === null) localStorage.setItem(k, v);
    sessionStorage.setItem('lm.movedFromSafari', '1');
    return true;
  } catch { return false; }
}
