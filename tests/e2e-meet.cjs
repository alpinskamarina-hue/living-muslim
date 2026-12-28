// «Хадиджа на связи» (src/live.ts, components/LiveTalk.tsx): only for the two people the server names; she is silent until she is called by name
// (src/ears.ts) or by the button in the chat, then talks from her
// round picture over the app (the line is played here by hand), opens sections, asks the app, and hangs up by herself.
// Run: npm run build; node tests/e2e-meet.cjs   (SHOT=dir keeps pictures)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = 5211, BASE = `http://localhost:${PORT}`;
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
/** A tone as bare PCM16 24 kHz: her voice. */
const tone = (sec) => { const n = Math.round(sec * 24000), b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 9) * 4000), i * 2); return b; };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.startsWith('/api/')) { r.statusCode = 204; return r.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(PORT);
const jwt = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'a@test.dev', role: 'authenticated', exp: 4e9 })).toString('base64url')}.s`;

async function phone(br, { who, signed = true, owner = false, mic = true, url = '/app/', ears = '', old = false, size = [390, 844] }) {
  const ctx = await br.newContext({ viewport: { width: size[0], height: size[1] }, locale: 'ru-RU', serviceWorkers: 'block', permissions: mic ? ['microphone'] : [] });
  const log = [], name = { is: false };
  await ctx.route(/supabase\.co/, (rt) => {
    const fn = rt.request().url().split('/').pop();
    return rt.fulfill({ status: fn === 'lm_is_admin' ? 200 : 404, contentType: 'application/json', body: fn === 'lm_is_admin' ? String(owner) : '{}' });
  });
  await ctx.route('**/api/ask', async (rt) => {
    const b = rt.request().postDataJSON(); log.push(b);
    const j = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    if (b.op !== 'meet') return j({ text: 'Два намаза ты уже отметил, до Асра ещё час.' });
    if (b.act === 'me') return j({ who });
    if (b.act === 'name') return j({ hit: name.is });
    return j({});
  });
  // the line: what the phone says goes to `up`, `say` speaks for the server
  const up = [], line = { ws: null, bytes: 0, n: 0 };
  await ctx.routeWebSocket(/\/api\/live$/, (ws) => {
    line.ws = ws; line.n++;
    ws.onMessage((m) => { if (typeof m === 'string') { const x = JSON.parse(m); up.push(x); if (x.t === 'hi') setTimeout(() => ws.send('{"t":"ready"}'), 100); } else line.bytes += m.length; });
  });
  const say = (o) => line.ws.send(Buffer.isBuffer(o) ? o : JSON.stringify(o));
  const until = async (f, m, ms = 8000) => { const t = Date.now(); while (!(await f())) { if (Date.now() - t > ms) throw new Error(`waited for: ${m}`); await wait(50); } console.log('✓', m); };
  await ctx.addInitScript(([tok, sg, ow, m, e, od]) => {
    if (e) localStorage.setItem('lm.ears', e);
    // the microphone of the test: silence until speak() is called
    const md = navigator.mediaDevices; window.mics = 0;
    if (md && m) md.getUserMedia = async () => {
      const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(), d = c.createMediaStreamDestination();
      g.gain.value = 0.0005; o.connect(g); g.connect(d); o.start(); window.mics++;
      window.speak = (ms) => { g.gain.setValueAtTime(0.3, c.currentTime); g.gain.setValueAtTime(0.0005, c.currentTime + ms / 1000); };
      const t = d.stream.getAudioTracks()[0], stop = t.stop.bind(t); t.stop = () => { if (t.readyState === 'live') window.mics--; stop(); };
      return d.stream;
    };
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    // a person from before the first-day card has no mark of it at all
    if (od) localStorage.setItem('qadam.v1', JSON.stringify({ version: 1, log: {}, hard: {}, notes: {}, prayers: {}, settings: { place: 'Бяла', lat: 43.45, lng: 25.73, method: 'MuslimWorldLeague', madhab: 'shafi', name: '' }, habits: [{ id: 'h', action: 'x', min: 'x', anchor: 'fajr', sphere: 'faith', status: 'active', createdAt: '2026-12-01' }].flatMap((x) => ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((anchor) => ({ ...x, id: anchor, anchor }))) }));
    else localStorage.setItem('lm.onb', 'done');
    if (sg) localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: 4e12, user: { id: 'u1', email: 'a@test.dev' } }));
    if (ow) localStorage.setItem('lm.owner', '1');
    if (!m && navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  }, [jwt, signed, owner, mic, ears, old]);
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + url);
  const calm = () => pg.addStyleTag({ content: '.ai-nudge { display: none !important }' }); // her daily hint may come over the button at any moment
  const at = (x, ms = 15000) => pg.waitForSelector(`.lt-${x}`, { timeout: ms });
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: path.join(process.env.SHOT, `${n}.png`) }) : null);
  const chat = async () => { await calm(); await pg.click('.ai-fab'); await pg.click('.ai-voice'); };
  return { pg, log, name, chat, at, shot, errs, up, line, say, until };
}

const cap = (p) => p.pg.textContent('.lt-cap').catch(() => '');
async function talk(br) {
  const p = await phone(br, { who: 'owner', owner: true }), { pg } = p;
  await pg.waitForSelector('.ears-dot', { state: 'attached' }); await wait(700); await p.shot('1-waits');
  ok(!(await pg.$('.ears-ask')) && await pg.evaluate(() => window.mics === 1) && !p.line.n && !(await pg.$('.lt-box')), 'for the owner the microphone waits for the name at once, she is silent');
  const names = () => p.log.filter((b) => b.act === 'name');
  await wait(1500); ok(!names().length, 'silence is not sent anywhere');
  await pg.evaluate(() => window.speak(700)); await p.until(() => names().length === 1, 'a piece of speech is checked');
  await wait(800); ok(!p.line.n && !(await pg.$('.lt-box')), 'without the name nothing happens');
  // the app plays something: the microphone is let go, and comes back afterwards
  await pg.evaluate(async () => { const b = new Uint8Array(44 + 32000), d = new DataView(b.buffer); 'RIFF'.split('').forEach((c, i) => { b[i] = c.charCodeAt(0); }); d.setUint32(4, 32036, true); 'WAVEfmt '.split('').forEach((c, i) => { b[8 + i] = c.charCodeAt(0); }); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); 'data'.split('').forEach((c, i) => { b[36 + i] = c.charCodeAt(0); }); d.setUint32(40, 32000, true); await new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))).play(); });
  ok(await pg.evaluate(() => window.mics === 0), 'a sound in the app: the microphone is let go');
  await p.until(() => pg.evaluate(() => window.mics === 1), 'and taken again when it ends');
  await pg.click('.ai-fab'); await pg.waitForSelector('.ai-sess'); ok(!p.line.n, 'the round button opens the chat as for everybody'); await pg.keyboard.press('Escape'); if (await pg.$('.ai-sess')) await pg.click('.ai-sess button'); await pg.waitForSelector('.ai-sess', { state: 'detached' });
  p.name.is = true; await wait(1200); await pg.evaluate(() => window.speak(900)); await p.at('think');
  await p.until(() => p.up[0], 'her name opens the line');
  ok(p.up[0].greet === false && p.up[0].called === true && /City:/.test(p.up[0].about) && !/HABITS|Last 7 days/.test(p.up[0].about), 'she knows that she was called, the clock and the city, nothing personal');
  await p.until(() => p.line.bytes >= 40000, 'what was said with the name goes to the line first'); ok(await pg.evaluate(() => window.mics === 1), 'the same microphone goes on');
  p.say({ t: 'her', d: '[warm] Ас-саляму алейкум, Ильгиз! ' }); p.say(tone(1.2)); await p.at('say'); await wait(300); await p.shot('2-say');
  ok(/Ас-саляму алейкум/.test(await cap(p)) && !/warm/.test(await cap(p)), 'her words are beside her while she speaks'); p.say({ t: 'end' });
  await p.at('listen'); await p.until(() => p.line.bytes > 48000, 'the microphone goes to the line');
  // walking around: the talk goes on
  await pg.click('.nav button:nth-of-type(4)'); await wait(400); await p.shot('3-circle');
  ok(p.line.n === 1 && await pg.isVisible('.lt-listen'), 'another section, the same talk');
  // she opens a section
  p.say({ t: 'you' }); p.say({ t: 'think' }); p.say({ t: 'said', text: 'Открой сервисы.' }); p.say({ t: 'do', id: 'c1', name: 'open_section', args: '{"screen":"services"}' });
  await p.until(() => p.up.find((x) => x.t === 'did' && x.id === 'c1'), 'the section is opened and she knows it');
  ok(/Сервисы/.test(await pg.textContent('.nav button.on')), '«Сервисы» are on the screen');
  p.say({ t: 'her', d: 'Открыла. Что ищешь, киблу или мечеть рядом?' }); p.say({ t: 'end' }); p.say(tone(3)); await wait(700); await p.shot('4-services');
  // an interruption
  p.say({ t: 'you' }); p.say({ t: 'hush' }); await p.at('listen', 1000); ok(!(await pg.$('.lt-cap')), 'interrupted: she is silent at once');
  p.say({ t: 'do', id: 'c0', name: 'open_section', args: '{"screen":"quran"}' }); await wait(700);
  ok(await pg.isVisible('.lt-face'), 'and she stays over an open section'); await p.shot('5-quran');
  // the app's own assistant
  p.say({ t: 'said', text: 'Сколько намазов я отметил?' }); p.say({ t: 'do', id: 'c2', name: 'ask_app', args: '{"question":"Сколько намазов я сегодня отметил?"}' });
  await p.until(() => p.up.find((x) => x.id === 'c2' && /Два намаза/.test(x.out)), 'a question about the person goes through the assistant');
  const q = p.log.find((b) => b.op !== 'meet' && b.voice); ok(q.voice === true && /Prayers marked/.test(q.ctx), 'with the usual summary');
  p.say({ t: 'end' });
  const said = p.log.filter((b) => b.op !== 'meet').length;
  // the panel
  await pg.click('.lt-face'); await pg.waitForSelector('.lt-panel'); await wait(200); await p.shot('6-panel');
  ok(/на связи \d:\d\d/.test(await pg.textContent('.lt-panel')), 'the panel shows how long they talk');
  await pg.click('text=Микрофон выключить'); await pg.mouse.click(200, 100); await p.at('mute'); ok(!(await pg.$('.lt-panel')), 'a tap outside closes it, the microphone is off'); await p.shot('7-mute');
  await pg.click('.lt-face'); await pg.click('text=Открыть чат'); await pg.waitForSelector('.ai-sess'); await wait(500); await p.shot('8-chat');
  const list = await pg.textContent('.ai-list');
  ok(list.indexOf('Открой сервисы') >= 0 && list.indexOf('Открой сервисы') < list.indexOf('Открыла. Что ищешь'), 'the talk is in the chat as text, in order');
  ok(p.log.filter((b) => b.op !== 'meet').length === said, 'the chat does not begin a talk of its own meanwhile');
  p.say({ t: 'said', text: 'Новая фраза' }); await p.until(async () => /Новая фраза/.test(await pg.textContent('.ai-list')), 'and goes on there');
  // moving her
  const b = await (await pg.$('.lt-face')).boundingBox();
  await pg.mouse.move(b.x + 30, b.y + 30); await pg.mouse.down(); await pg.mouse.move(100, 300, { steps: 6 }); await pg.mouse.up(); await wait(200);
  const c = await (await pg.$('.lt-face')).boundingBox(); ok(c.x < 30 && Math.abs(c.y - 268) < 40 && !(await pg.$('.lt-panel')), 'she can be moved to the other edge'); 
  // the end by a word, after the last words
  p.say({ t: 'her', d: 'До встречи!' }); p.say(tone(0.5)); p.say({ t: 'do', id: 'c3', name: 'end_talk', args: '{}' }); p.say({ t: 'end' });
  await p.shot('9-left'); await pg.waitForSelector('.lt-box', { state: 'detached', timeout: 4000 }); ok(true, 'goodbye ends the talk');
  await p.until(() => pg.evaluate(() => window.mics === 1), 'and she waits for her name again');
  ok(!p.errs.length, `no page errors ${p.errs.join()}`);
}
async function karina(br) {
  const p = await phone(br, { who: 'member' });
  await p.pg.waitForSelector('.ears-ask'); await p.shot('1-offer'); ok(/Марьям/.test(await p.pg.textContent('.ears-ask')) && await p.pg.evaluate(() => window.mics === 0), 'Карина is asked for leave once, the microphone is off');
  await p.pg.click('text=Не нужно'); await p.pg.reload(); await wait(3500);
  ok(!(await p.pg.$('.lt-box, .ears-ask')) && !p.line.n && await p.pg.evaluate(() => window.mics === 0), 'refused: never asked again, no microphone');
  await p.chat(); await p.until(() => p.line.n === 1, 'the button in the chat still starts the talk');
  await p.at('think'); await wait(300);
  p.say({ t: 'her', d: 'Салам!' }); p.say(tone(0.3)); p.say({ t: 'end' }); await p.at('listen');
  // the line is joined again with the last words
  p.say({ t: 'bye', why: 'again' }); p.line.ws.close(); await p.until(() => p.line.n === 2 && p.up.filter((x) => x.t === 'hi').length === 2, 'the line is joined again by itself');
  const h = p.up.filter((x) => x.t === 'hi')[1]; ok(!h.greet && /You: Салам!/.test(h.before), 'without a second salam');
  await p.at('listen');
  // the app is hidden
  await p.pg.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); });
  await p.at('rest'); ok(/на паузе/.test(await cap(p)), 'hidden: a pause'); await p.shot('10-pause');
  await p.pg.click('.lt-cap .go'); await p.until(() => p.line.n === 3, 'a touch goes on'); await p.at('listen');
  // a minute of silence (the clock is moved)
  await p.pg.evaluate(() => { const n = Date.now; Date.now = () => n() + 61000; });
  await p.pg.waitForSelector('.lt-box', { state: 'detached', timeout: 3000 }); ok(await p.pg.isVisible('.ai-voice'), 'a minute of silence: she hangs up, the chat is as before');
  ok(!p.errs.length, `no page errors ${p.errs.join()}`);
}
async function noMic(br) {
  const p = await phone(br, { who: 'owner', owner: true, mic: false, size: [320, 568] });
  await p.until(async () => /Коснись экрана/.test(await p.pg.textContent('.ears-ask').catch(() => '')), 'the phone wants a touch first: says so');
  await p.pg.mouse.click(8, 300); await p.until(async () => /не слышу/.test(await p.pg.textContent('.ears-ask').catch(() => '')) && !(await p.pg.$('.ears-dot')), 'no microphone: says so, no dot'); await p.shot('11-small'); await p.pg.click('.ears-ask .go'); await p.chat(); await p.until(async () => /микрофон/.test(await cap(p)), 'no microphone: says how to allow it'); await p.shot('12-nomic');
}
async function oldUser(br) {
  const p = await phone(br, { who: 'owner', owner: true, old: true, size: [1500, 800] });
  await p.pg.waitForSelector('.ears-dot', { state: 'attached' });
  ok(await p.pg.evaluate(() => getComputedStyle(document.querySelector('.nav-ask'), '::after').width === '14px'), 'an old user on a wide screen: she waits too, the dot is on the button at the side'); await p.shot('14-desk-dot');
  p.name.is = true; await wait(1200); await p.pg.evaluate(() => window.speak(900)); await p.until(() => p.line.n === 1, 'and she comes by her name');
}
// 27.12.2026: the styles of the talk caught the «Позже» button of a habit (both were .lt) and put it over her button on «Сегодня».
async function seenToday(br) {
  const p = await phone(br, { who: 'owner', owner: true, old: true });
  await p.pg.waitForSelector('.ai-fab'); await p.pg.waitForSelector('.acts .lt', { state: 'attached' }); await p.pg.addStyleTag({ content: '.ai-nudge { display: none !important }' }); await wait(600); await p.shot('15-today');
  ok(await p.pg.evaluate(() => { const r = document.querySelector('.ai-fab').getBoundingClientRect(); return Boolean(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.ai-fab')); }), 'on «Сегодня» nothing lies over her button');
  ok(await p.pg.evaluate(() => getComputedStyle(document.querySelector('.acts .lt')).position !== 'fixed'), '«Позже» stays in the row of its habit');
}
async function others(br) {
  const a = await phone(br, { who: '' });
  const g = await phone(br, { who: 'owner', signed: false });
  const l = await phone(br, { who: 'owner', owner: true, ears: '1', url: '/app/?go=azkar' });
  await wait(5000);
  for (const x of [a, g, l]) ok((await x.pg.textContent('body')).length > 100, 'the app itself is on the screen');
  ok(!(await a.pg.$('.lt-box, .ears-ask, .ears-dot')) && a.log.every((b) => b.act === 'me'), 'anybody else sees nothing');
  await a.pg.click('.ai-fab'); await a.pg.waitForSelector('.ai-sess'); ok(!a.line.n && !(await a.pg.$('.ai-voice')), 'their round button opens the chat as before');
  ok(!(await g.pg.$('.lt-box')) && !g.log.length, 'without an account the server is not even asked');
  ok(!(await l.pg.$('.lt-box')), 'a link into the app is not interrupted'); ok(await l.pg.$('.ears-dot'), 'and she waits for her name there too');
}
(async () => {
  const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const r = await Promise.allSettled([talk(br), karina(br), noMic(br), others(br), oldUser(br), seenToday(br)]);
  await br.close(); srv.close();
  const bad = r.filter((x) => x.status === 'rejected');
  bad.forEach((x) => console.error('✗', x.reason.message));
  if (bad.length) process.exit(1);
})();
