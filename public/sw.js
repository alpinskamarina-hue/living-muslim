// Living Muslim service worker: works offline and shows prayer reminders.
const CACHE = 'lm-v3';
// lm-quran-audio: surahs saved for listening offline (src/quranAudio.ts). Never delete it here.
// lm-games: the parts of the kids' games (src/kidsGames.ts), it clears the old ones itself.
// lm-sira: the files of «Сира» (src/siraFiles.ts), the same.
// lm-links: previews of links in chats (src/linkPrev.ts), it clears the old ones itself.
const KEEP = ['lm-local', 'lm-quran-audio', 'lm-games', 'lm-sira', 'lm-links'];
const SHELL = ['/app/', '/manifest.webmanifest', '/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && !KEEP.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim())
    // Right after the first visit the app's files are saved too, so the next open works without the network.
    .then(() => caches.open(CACHE)).then((c) => prefetchRelease(c)).catch(() => {}));
});

const isApp = (u) => u.pathname === '/app/' || u.pathname === '/app' || u.pathname === '/app/index.html';

// The app page opens straight from the phone and refreshes in the background. When a new release appears, the
// files of its first screen (dist/app/precache.json, written by scripts/precache.mjs) are downloaded here first,
// so the next open shows the new release at once instead of waiting for the network. Open windows hear about it
// only after that (the app reloads only if it was opened a moment ago, main.tsx).
let prefetching = null;
async function wantsEnglish() {
  try { const c = await caches.open('lm-local'); return Boolean(await c.match('/__lm-en')); } catch { return false; }
}
async function prefetchRelease(c) {
  const r = await fetch('/app/precache.json', { cache: 'no-store' });
  if (!r.ok) return;
  const j = await r.json();
  const want = Array.isArray(j.files) ? j.files.slice() : [];
  if (await wantsEnglish()) want.push(...(Array.isArray(j.en) ? j.en : []));
  // A few at a time, so the phone's connection is not flooded while the person is using the app.
  const queue = want.slice();
  let failed = 0;
  async function worker() {
    for (let u = queue.shift(); u; u = queue.shift()) {
      if (await c.match(u)) continue;
      try {
        const res = await fetch(u);
        if (res.ok) await c.put(u, res); else failed++;
      } catch { failed++; }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (failed) return;
  // The old release's files are no longer needed: without this the saved copies would grow by a few MB per release.
  const keep = new Set(want.concat(Array.isArray(j.en) ? j.en : []));
  for (const k of await c.keys()) {
    const p = new URL(k.url).pathname;
    if (p.startsWith('/app/assets/') && !keep.has(p)) await c.delete(k);
  }
}
function appPage(e) {
  const key = '/app/';
  const net = fetch(e.request).then(async (res) => {
    if (!res.ok) return res;
    const c = await caches.open(CACHE);
    const old = await c.match(key);
    const [a, b] = await Promise.all([old ? old.clone().text() : Promise.resolve(''), res.clone().text()]);
    await c.put(key, res.clone());
    if (old && a !== b) {
      if (!prefetching) prefetching = prefetchRelease(c).catch(() => {}).then(() => { prefetching = null; });
      await prefetching;
      const ws = await self.clients.matchAll({ type: 'window' });
      ws.forEach((w) => w.postMessage({ type: 'lm-update' }));
    }
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  return caches.match(key).then((m) => m || net).catch(() => net);
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  const u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/games-data/')) return; // big files with a hash in the name: src/kidsGames.ts keeps them
  if (/^\/sira-data\/.*-[0-9a-f]{10}\./.test(u.pathname)) return; // the same: src/siraFiles.ts keeps them
  if (r.mode === 'navigate' && isApp(u)) { e.respondWith(appPage(e)); return; }
  // Files with a content hash in the name never change: phone first.
  if (u.pathname.startsWith('/app/assets/')) {
    e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); }
      return res;
    })));
    return;
  }
  // Everything else: network first, the saved copy when offline.
  e.respondWith(
    fetch(r).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r).then((m) => m || caches.match('/app/'))),
  );
});

// A sister's days without prayer: the page leaves a flag on the phone (Cache Storage), and prayer reminders
// turn into a soft «время зикра». The server never learns about these days.
async function sisFlag() {
  try {
    const c = await caches.open('lm-local');
    const r = await c.match('/__lm-sis');
    return r ? await r.json() : null;
  } catch { return null; }
}
const SIS_RU = { fajr: 'Утренние азкары, пара минут.', dhuhr: 'СубханАллах 33 раза, одна минута.', asr: 'Послушай суру аль-Мульк.', maghrib: 'Вечерние азкары, пара минут.', isha: 'Короткое дуа своими словами.' };
const SIS_EN = { fajr: 'Morning adhkar, a couple of minutes.', dhuhr: 'SubhanAllah 33 times, one minute.', asr: 'Listen to Surah al-Mulk.', maghrib: 'Evening adhkar, a couple of minutes.', isha: 'A short dua in your own words.' };

// «Мой цикл»: a reminder 2 days before the guessed start (with the Dhuhr reminder) and «tomorrow you can make up
// a fast» (with the Isha reminder). Shown by the phone itself, once a day; the server never learns about it.
async function cycFlag() {
  try {
    const c = await caches.open('lm-local');
    const r = await c.match('/__lm-cyc');
    return r ? await r.json() : null;
  } catch { return null; }
}
const localKey = (dt) => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
async function onceToday(kind) {
  try {
    const c = await caches.open('lm-local');
    const k = '/__lm-cyc-shown-' + kind;
    const r = await c.match(k);
    const today = localKey(new Date());
    if (r && (await r.text()) === today) return false;
    await c.put(k, new Response(today));
    return true;
  } catch { return true; }
}
async function cycExtra(tag) {
  const f = await cycFlag();
  if (!f) return;
  const now = new Date();
  const modest = f.modest !== false;
  const say = (body) => self.registration.showNotification('Living Muslim', { body: modest ? (f.en ? 'A reminder from Living Muslim' : 'Напоминание от Living Muslim') : body, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'lm-cyc', data: { url: '/app/?go=cycle' } });
  if (tag === 'prayer-dhuhr' && f.rem && f.rem === localKey(now) && (await onceToday('rem'))) {
    return say(f.en ? 'In about 2 days your days without prayer may begin.' : 'Через 2 дня, возможно, начнутся дни без намаза.');
  }
  if (tag === 'prayer-isha' && Array.isArray(f.qd)) {
    const tm = new Date(now.getTime() + 86400000);
    const wd = (tm.getDay() + 6) % 7;
    if (f.qd.includes(wd) && (await onceToday('qd'))) return say(f.en ? 'Tomorrow you can make up a fast. Bismillah.' : 'Завтра можно восполнить пост. Бисмиллях.');
  }
}

const HUSHED = '/__lm-call-hushed';
async function hushedCall() {
  try { const r = await (await caches.open('lm-local')).match(HUSHED); return r ? await r.text() : ''; } catch { return ''; }
}
self.addEventListener('notificationclose', (e) => {
  const id = e.notification.data && e.notification.data.call;
  if (id) e.waitUntil(caches.open('lm-local').then((c) => c.put(HUSHED, new Response(id))).catch(() => {}));
});

/** The app on the screen sounds by itself (src/sounds.ts), or the person switched its sounds off: the notification keeps silent. */
async function appSounds() {
  const ws = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((w) => w.visibilityState === 'visible' && new URL(w.url).pathname.startsWith('/app'));
  if (!ws.length) return false;
  return Promise.race([
    Promise.all(ws.map((w) => new Promise((ok) => { const ch = new MessageChannel(); ch.port1.onmessage = (m) => ok(Boolean(m.data)); w.postMessage({ type: 'lm-chat-ask' }, [ch.port2]); }))).then((l) => l.some(Boolean)),
    new Promise((ok) => setTimeout(() => ok(false), 500)),
  ]).catch(() => false);
}

async function callPush(d) {
  const ws = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  ws.forEach((w) => w.postMessage({ type: 'lm-call' }));
  const seen = ws.some((w) => w.visibilityState === 'visible' && new URL(w.url).pathname.startsWith('/app'));
  // «Позвонит» several times while nobody answers (api/_call.js): swiped away once, the same call does not sound again.
  const silent = Boolean(d.silent || seen || (d.call === 'ring' && d.id && (await hushedCall()) === d.id));
  await self.registration.showNotification(d.title, {
    body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag, data: { url: d.url || '/app/', call: d.call === 'ring' ? d.id : undefined },
    renotify: (d.call === 'ring' || d.call === 'room') && !silent, silent,
    ...(d.call === 'ring' ? { requireInteraction: true, ...(silent ? {} : { vibrate: [400, 200, 400, 200, 400, 200, 400] }) } : {}),
  });
}

// The number on the icon while the app is closed: every message or invitation adds to what the app said last (src/appBadge.ts).
const BADGE = '/__lm-badge';
async function badgeAdd(d) {
  if (!/^(chat-|inv-|ask$)/.test(d.tag || '') || !self.navigator.setAppBadge) return;
  try {
    const ws = await self.clients.matchAll({ type: 'window' });
    if (ws.some((w) => w.visibilityState === 'visible')) return; // the open app counts itself
    const c = await caches.open('lm-local');
    const r = await c.match(BADGE);
    const n = (r ? Number(await r.text()) || 0 : 0) + (Number(d.n) || 1);
    await c.put(BADGE, new Response(String(n)));
    await self.navigator.setAppBadge(n);
  } catch { /* */ }
}
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'lm-badge') e.waitUntil(caches.open('lm-local').then((c) => c.put(BADGE, new Response(String(Number(e.data.n) || 0)))).catch(() => {}));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Living Muslim', body: e.data && e.data.text() }; }
  const tag0 = d.tag || '';
  e.waitUntil((/^(prayer-|azkar-|tip-quran$|tip-azkar$|back-2$)/.test(tag0) ? sisFlag() : Promise.resolve(null)).then((sis) => {
    // On such a day the prayer reminder already speaks of the morning adhkar: the second one takes its place quietly.
    if (sis && sis.on && !sis.modest && /^azkar-/.test(tag0)) d = tag0 === 'azkar-m' ? { ...d, tag: 'prayer-fajr' } : d;
    else if (sis && sis.on) {
      const a = String(d.tag).replace('prayer-', '');
      d = sis.modest
        ? { ...d, title: 'Living Muslim', body: sis.en ? 'A reminder from Living Muslim' : 'Напоминание от Living Muslim', url: '/app/', actions: undefined }
        : { ...d, title: sis.en ? '☾ Time for dhikr' : '☾ Время зикра', body: (sis.en ? SIS_EN : SIS_RU)[a] || (sis.en ? 'A short dhikr.' : 'Короткий зикр.'), url: '/app/', actions: undefined };
    }
    // A voice call (api/_call.js): an open app rings by itself, so there the notification only wakes it and stays silent.
    if (d.call) return callPush(d);
    return (/^chat-/.test(tag0) ? appSounds() : Promise.resolve(false)).then((silent) => Promise.all([badgeAdd(d), /^prayer-(dhuhr|isha)$/.test(tag0) ? cycExtra(tag0).catch(() => {}) : null, self.registration.showNotification(d.title || 'Living Muslim', {
    body: d.body || '',
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    tag: d.tag || 'lm',
    renotify: /^chat-/.test(d.tag || '') && !silent,
    ...(silent ? { silent } : {}),
    data: { url: d.url || '/app/' },
    // Plans: «Сделано», «Через час», «Завтра» (Android and installed iPhone apps show up to 2–3 buttons).
    ...(Array.isArray(d.actions) ? { actions: d.actions.slice(0, 3) } : {}),
  })]));
  }));
});

// A tap on a notification must land in the home-screen app, not in the browser.
// 1. The app window tells this worker it runs as an installed app (main.tsx, {type:'lm-standalone'}); such a window
//    wins over a browser tab with the same page. 2. Once the app was installed on this phone, a tap with no app
//    window open opens a new one (Android hands in-scope links to the installed app) instead of focusing an old
//    browser tab. 3. Notifications from the old address (living-muslim.vercel.app) open the new address.
const OLD_HOST = 'living-muslim.vercel.app';
const NEW_SITE = 'https://living-muslim.app';
async function appMarks() {
  try {
    const c = await caches.open('lm-local');
    const r = await c.match('/__lm-standalone');
    const j = r ? await r.json() : null;
    return { ids: Array.isArray(j && j.ids) ? j.ids : [], installed: Boolean(j && j.installed) };
  } catch { return { ids: [], installed: false }; }
}
async function markApp(id) {
  try {
    const m = await appMarks();
    const ids = [id, ...m.ids.filter((x) => x !== id)].slice(0, 20);
    const c = await caches.open('lm-local');
    await c.put('/__lm-standalone', new Response(JSON.stringify({ ids, installed: true })));
  } catch { /* */ }
}
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'lm-standalone' && e.source && e.source.id) e.waitUntil(markApp(e.source.id));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  let url = (e.notification.data && e.notification.data.url) || '/app/';
  if (e.action) url += (url.includes('?') ? '&' : '?') + 'do=' + encodeURIComponent(e.action);
  if (location.hostname === OLD_HOST && url.startsWith('/')) url = NEW_SITE + url;
  const abs = new URL(url, location.origin).href;
  const sameSite = new URL(abs).origin === location.origin;
  e.waitUntil(Promise.all([self.clients.matchAll({ type: 'window', includeUncontrolled: true }), appMarks()]).then(async ([ws, m]) => {
    const pass = (w) => w && 'focus' in w;
    const show = (w) => { w.postMessage({ type: 'open', url: abs }); return w.focus(); };
    if (sameSite) {
      // The home-screen app window first.
      const app = ws.find((w) => m.ids.includes(w.id) && pass(w));
      if (app) {
        if (new URL(app.url).pathname.startsWith('/app')) return show(app);
        // The app is on another of our pages (a service, /hq): bring it to the page of the notification.
        if ('navigate' in app) { try { const n = await app.navigate(abs); if (n) return n.focus(); } catch { /* */ } }
        return show(app);
      }
      // No app window: if this phone has the app, open it there; otherwise reuse an open tab with the app.
      const tab = ws.find((w) => w.url.includes('/app/') && pass(w));
      if (tab && !m.installed) return show(tab);
    }
    const opened = await self.clients.openWindow(abs).catch(() => null);
    if (opened) return opened;
    const any = ws.find((w) => w.url.includes('/app/') && pass(w));
    if (any) return show(any);
    return null;
  }));
});
