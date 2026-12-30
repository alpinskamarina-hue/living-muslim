// The app's sounds (src/sounds.ts) in a real browser and the silent notifications (public/sw.js). Run: node tests/unit-sounds.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { build } from 'esbuild';
const { chromium } = createRequire('/')('playwright');
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } console.log('✓', m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- the browser ----------
const js = (await build({ entryPoints: [new URL('../src/sounds.ts', import.meta.url).pathname], bundle: true, write: false, format: 'iife', globalName: 'S' })).outputFiles[0].text;
const br = await chromium.launch();
const pg = await br.newPage();
await pg.route('**/*', (r) => { const p = new URL(r.request().url()).pathname; const m = /^\/app\/snd\/([\w-]+\.mp3)$/.exec(p); return m ? r.fulfill({ body: readFileSync(new URL(`../public/app/snd/${m[1]}`, import.meta.url)), contentType: 'audio/mpeg' }) : r.fulfill({ body: '<button>x</button>', contentType: 'text/html' }); });
await pg.goto('http://x.test/app/');
await pg.evaluate(() => { window.N = []; window.off = 0; const st = AudioBufferSourceNode.prototype.start, sp = AudioBufferSourceNode.prototype.stop; AudioBufferSourceNode.prototype.start = function (...a) { N.push([this.buffer.duration, this.context.state]); return st.apply(this, a); }; AudioBufferSourceNode.prototype.stop = function (...a) { off++; return sp.apply(this, a); }; });
await pg.addScriptTag({ content: js });
const n = () => pg.evaluate(() => N.length);
await wait(4200);
await pg.evaluate(() => S.msgSound()); await wait(300);
ok(await n() === 0, 'before the first tap nothing sounds and nothing breaks');
await pg.click('button'); await wait(4100);
await pg.evaluate(() => S.msgSound()); await wait(400);
let l = await pg.evaluate(() => N); ok(l.length === 1 && l[0][1] === 'running' && l[0][0] > 0.8, 'a new message sounds after the audio was put to rest');
await pg.evaluate(() => S.msgSound()); await wait(200); ok(await n() === 1, 'two messages in a row: one sound');
await pg.evaluate(() => { S.soundHush('quran', true); }); await wait(4000);
await pg.evaluate(() => S.msgSound()); await wait(200); ok(await n() === 1, 'silent while the Quran is read');
await pg.evaluate(() => { S.soundHush('quran', false); S.setSoundsOn(false); S.msgSound(); S.roomSound('in'); }); await wait(200); ok(await n() === 1, 'silent when switched off');
await pg.evaluate(() => { S.setSoundsOn(true); S.setSoundQuiet(() => true); S.msgSound(); }); await wait(200); ok(await n() === 1, 'silent after the adhan');
await pg.evaluate(() => { S.setSoundQuiet(() => false); S.setSoundsOn(false); window.plain = 0; S.ringStart(() => { plain++; }); }); await wait(5200);
l = await pg.evaluate(() => [N.length, plain]); ok(l[0] === 3 && l[1] === 0, 'a call rings again and again, also with the switch off');
await pg.evaluate(() => S.ringStop()); const o = await pg.evaluate(() => off); await wait(4600); ok(o >= 1 && await n() === 3, 'and stops at once');
ok(await pg.evaluate(() => S.grew({ a: 1 }, { a: 1, b: 2 }) && !S.grew({ a: 2 }, { a: 1 }) && !S.grew({}, { a: 1 }, () => true)), 'only growth counts, not a silenced chat');
const D = () => pg.evaluate(() => N[N.length - 1][0].toFixed(2));
const seen = new Set(); for (const [k, l] of Object.entries(await pg.evaluate(() => S.SOUNDS()))) for (const x of l) { const was = await n(); await pg.evaluate(([k, id]) => { S.setSoundPick(k, id); S.trySound(k); }, [k, x.id]); await wait(k === 'room' ? 1500 : 250); if (await n() !== was + (k === 'room' ? 2 : 1)) ok(false, `${k} ${x.id} does not sound`); seen.add(`${k} ${await D()}`); }
ok(seen.size >= 8, 'every sound of the list plays in the settings');
await pg.evaluate(() => { S.setSoundPick('ring', 'oud'); localStorage.setItem('lm.sounds.msg', 'gone'); });
ok(await pg.evaluate(() => S.soundPick('ring') === 'oud' && S.soundPick('msg') === 'drop'), 'the choice stays, an unknown one falls back');
await br.close();

// ---------- the notifications ----------
const h = {}, shown = [], store = new Map(); let wins = [];
class Ch { constructor() { this.port1 = {}; this.port2 = { postMessage: (d) => this.port1.onmessage?.({ data: d }) }; } }
const self = { addEventListener: (k, f) => { (h[k] ??= []).push(f); }, registration: { showNotification: async (t, x) => { if (x.silent && x.vibrate) throw new TypeError('silent'); shown.push({ t, ...x }); } }, clients: { matchAll: async () => wins }, navigator: {}, skipWaiting() {} };
const caches = { open: async () => ({ match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => { store.set(k, await r.text()); } }) };
vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, caches, clients: self.clients, location: { hostname: 'living-muslim.app', origin: 'https://living-muslim.app' }, URL, Response, MessageChannel: Ch, setTimeout, Promise, fetch: async () => { throw 0; } });
const fire = async (k, e) => { const p = []; for (const f of h[k]) f({ ...e, waitUntil: (x) => p.push(x) }); await Promise.all(p); return shown[shown.length - 1]; };
const push = (d) => fire('push', { data: { json: () => d } });
const win = (path, ans, visibilityState = 'visible') => ({ url: `https://living-muslim.app${path}`, visibilityState, postMessage: (m, tr) => { if (m.type === 'lm-chat-ask' && ans !== undefined) tr[0].postMessage(ans); } });
const M = { title: 'Али', body: 'Салям', tag: 'chat-a' };
let r = await push(M); ok(!r.silent && r.renotify, 'a message to the closed app sounds');
wins = [win('/app/', true)]; r = await push(M); ok(r.silent && !r.renotify, 'the open app sounds itself: the notification is silent');
wins = [win('/app/', false)]; ok(!(await push(M)).silent, 'the open app cannot sound yet: the notification does');
wins = [win('/app/')]; ok(!(await push(M)).silent, 'an old page does not answer: the notification sounds');
wins = [win('/app/', true, 'hidden')]; ok(!(await push(M)).silent, 'the app is behind another window: the notification sounds');
wins = [win('/app/', true)]; ok(!(await push({ title: 'Фаджр', tag: 'prayer-fajr' })).silent, 'the time of prayer sounds as before');
wins = [];
const C = { title: 'Али звонит', tag: 'chat-a', call: 'ring', id: 'c1' };
r = await push(C); ok(r.renotify && !r.silent && r.vibrate && r.data.call === 'c1', 'a call sounds each time it comes');
await fire('notificationclose', { notification: { data: { call: 'c1' } } });
r = await push(C); ok(r.silent && !r.renotify, 'swiped away: this call is silent');
ok(!(await push({ ...C, id: 'c2' })).silent, 'the next call sounds');
r = await push({ title: 'Братья', tag: 'chat-a', call: 'room' }); ok(r.renotify && !r.silent && !r.requireInteraction, 'a talk in the circle sounds over an older notification');
console.log('ok');
