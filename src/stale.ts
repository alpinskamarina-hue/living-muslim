// After a new release the server keeps only the new /app/assets/*-<hash>.js|css files. A page opened before it
// (a tab left open, an Android tab restored from cache, the home-screen app showing its saved copy) still asks
// for the old ones, gets 404, and a screen or its styles fail to load. Then we quietly reload the page once,
// so it picks up the new release. Vercel Hobby has no «skew protection» that would keep the old files.

const KEY = 'lm.reloadedAt';
// Not more often than this, so a phone that is offline or a real bug never loops.
const GAP = 20000;

/** Messages browsers give when a lazily loaded part of the app is missing on the server. */
export const STALE_MSG = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading (CSS )?chunk .* failed/i;

/** A file of our own build: /app/assets/<name>-<hash>.js|css. */
export const isOwnAsset = (url: string) => {
  try { return new URL(url, location.href).origin === location.origin && /^\/app\/assets\//.test(new URL(url, location.href).pathname); } catch { return false; }
};

/** True while the page is reloading to the new release: errors from the old page are not errors. */
export const reloading = () => Boolean((window as any).__lmStale);

/** Reload to the new release. Returns true when a reload is on its way (or already was). */
export function staleReload(): boolean {
  if (reloading()) return true;
  if (navigator.onLine === false || (window as any).__lmCallLive?.()) return false; // never in the middle of a voice call
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < GAP) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* storage blocked: still reload once per page */ }
  (window as any).__lmStale = true;
  // The home-screen app opens /app/ from the phone's saved copy (sw.js). Refresh that copy first, so the
  // reload shows the new release and not the same old page again.
  const fresh = /^\/app(\/|$)/.test(location.pathname)
    ? Promise.race([fetch('/app/', { cache: 'reload' }).catch(() => null), new Promise((r) => setTimeout(r, 3000))])
    : Promise.resolve();
  // Opened by a link to one screen (/app/?go=games) a moment ago: the app has already taken it out of the address,
  // so go back to the link itself, not to «Сегодня» (main.tsx).
  const on = (window as any).__lmOpenedOn as { url: string; at: number } | undefined;
  fresh.then(() => { if (on && Date.now() - on.at < 20000) location.replace(on.url); else location.reload(); });
  return true;
}

/**
 * A file of ours did not load. Gone after a new release (404) → reload to the new release. Still on the server →
 * the load was cut (the page was leaving, or the phone's connection dropped): not our error. No answer at all →
 * the phone has no connection to the site. Never throws.
 */
export async function assetFailed(url: string): Promise<'gone' | 'there' | 'offline'> {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (r.status === 404) { staleReload(); return 'gone'; }
    return 'there';
  } catch { return 'offline'; }
}
