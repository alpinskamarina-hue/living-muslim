// Entry: the English dictionary is a separate download, fetched only for English, and set before any
// module that translates strings at load time is evaluated.
import { isEn, LANG, setEN } from './i18n';
import { guardDom } from './domGuard';
import { startErrorLog } from './errlog';
import { staleReload } from './stale';

// Errors in people's browsers go to «Хаким» (the owner's technical director).
startErrorLog();
// index.html says «ru»; the page is in the language of the app (the guest assistant, the browser's translator and screen
// readers go by it).
document.documentElement.lang = LANG;
// Before React draws anything: a translated page must not break the app.
guardDom();

// Mini-apps with a landing (13.12.2026) open at /<svc>/app: those paths load the service page too, not the main app.
// After a new release, a lazily loaded part of an old page may be gone from the server: reload to the new one
// (src/stale.ts). Vite then gives the import nothing, so the screen waits quietly until the reload.
window.addEventListener('vite:preloadError', (e) => {
  if (staleReload()) e.preventDefault();
});

// The install prompt can fire before the app code arrives: keep it for push.ts.
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).__lmInstall = e; });

// A newer version arrived in the background: take it now only if the app was opened a moment ago.
const openedAt = Date.now();
// A link to one screen (/app/?go=games) must survive that reload: the app has already taken it out of the address.
const openedOn = /^\?go=[a-z]+$/.test(location.search) ? location.href : '';
if (openedOn) (window as any).__lmOpenedOn = { url: openedOn, at: openedAt }; // and the reload of a stale page (stale.ts)
let touched = false;
['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, () => { touched = true; }, { once: true, capture: true }));
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'lm-update' && !touched && Date.now() - openedAt < 8000) { if (openedOn) location.replace(openedOn); else location.reload(); }
});

// The service worker downloads a new release in the background (public/sw.js, prefetchRelease); it takes the
// English dictionary only when this phone reads the app in English.
try {
  caches?.open('lm-local').then(async (c) => { if (isEn) await c.put('/__lm-en', new Response('1')); else await c.delete('/__lm-en'); }).catch(() => {});
} catch { /* no cache storage */ }

// Tell the service worker this window is the home-screen app, so a tap on a notification lands here and not in a
// browser tab (public/sw.js, notificationclick).
if (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true) {
  const say = () => { try { navigator.serviceWorker?.controller?.postMessage({ type: 'lm-standalone' }); } catch { /* */ } };
  say();
  navigator.serviceWorker?.addEventListener('controllerchange', say);
  navigator.serviceWorker?.ready.then(say).catch(() => {});
}

// Moving from the old address: move.js reloads the page itself, so the app does not start here.
const moving = Boolean((window as any).__lmMoveIn || (window as any).__lmMoveOut);
// /umrah is the full Umrah app (path, people, documents, guides), as before: the page itself only carries the
// messenger preview, then the app opens on it.
const umrahGo = !moving && /^\/(en\/)?umrah\/?$/.test(location.pathname);
if (umrahGo) location.replace(`/app/?umrah${isEn ? '&lang=en' : ''}`);
// iPhone home-screen app, first start: bring the data over from Safari before anything reads it (iosMove.ts).
const movedIn = !moving && !umrahGo && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && (navigator as any).standalone === true && (() => { try { return !localStorage.getItem('lm.mvDone'); } catch { return false; } })()
  ? import('./iosMove').then((m) => Promise.race([m.moveIn(), new Promise((r) => setTimeout(r, 6000))])).catch(() => {})
  : Promise.resolve();
if (!moving && !umrahGo) movedIn.then(() => (/[?&]via=tg/.test(location.search) ? import('./tgGate').then((m) => (m.tgGateNeeded() ? m.tgGate() : undefined)) : undefined)).then(() => isEn ? import('./en').then((m) => setEN(m.EN)) : Promise.resolve())
  .then(() => (/^\/hq(\/|$)/.test(location.pathname) ? import('./hqBoot')
    : /^\/(en\/)?sira\/?$/.test(location.pathname) ? import('./siraBoot')
    : /^\/(en\/)?halal(\/|$)/.test(location.pathname) || /[?&]halal=/.test(location.search) ? import('./halalBoot')
    : /^\/(en\/)?(prayer(\/[a-z0-9-]{2,40}|\/country\/[a-z0-9-]{2,40})?|m\/[a-z0-9-]{3,30}|qibla(\/[a-z0-9-]{2,40})?|dua(\/[a-z0-9-]{2,60})?|tibb(\/[a-z0-9-]{2,60})?|business(\/[a-z0-9-]{2,60})?|jobs(\/app)?|namaz|how-to-pray|mosques|zakat|azkar|khutba|courses|new|(food|umrah|books|arabic|english|workout)(\/app)?|ramadan(-2027(\/[a-z0-9-]{2,40})?)?|ask|nikah(\/(app|tools|my|questions|test|(wali|a|m|p)\/[a-z0-9]{6,12}))?|basket(\/[A-Za-z0-9]{4,12})?|test\/(umrah|salah|hard)|quran(\/\d{1,3}(\/\d{1,3})?)?|course\/[\w-]{1,64})\/?$/.test(location.pathname) ? import('./svcBoot') : import('./boot')))
  .catch(() => { staleReload(); });
