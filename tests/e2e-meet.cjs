// «Встреча голосом» (src/meet.ts, components/VoiceTalk.tsx): opens only for the two people the server names, says salam after a
// touch, hears one phrase (a fake microphone: a tone, then silence), sends it to the assistant and speaks the answer.
// Run: npm run build; node tests/e2e-meet.cjs   (SHOT=dir keeps pictures)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = 5211, BASE = `http://localhost:${PORT}`;
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
/** 16-bit mono WAV from [seconds, loudness] parts. */
const wav = (parts, rate = 16000) => {
  const pcm = Buffer.concat(parts.map(([s, v]) => { const b = Buffer.alloc(s * rate * 2); for (let i = 0; i < s * rate; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * v * 32000), i * 2); return b; }));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};
const VOICE = wav([[1, 0.2]]).toString('base64');
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.startsWith('/api/')) { r.statusCode = 204; return r.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(PORT);
const jwt = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'a@test.dev', role: 'authenticated', exp: 4e9 })).toString('base64url')}.s`;

async function phone(br, { who, signed = true, owner = false, mic = true, url = '/app/', auto = false }) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', serviceWorkers: 'block', permissions: mic ? ['microphone'] : [] });
  const log = [];
  await ctx.route(/supabase\.co/, (rt) => {
    const fn = rt.request().url().split('/').pop();
    return rt.fulfill({ status: fn === 'lm_is_admin' ? 200 : 404, contentType: 'application/json', body: fn === 'lm_is_admin' ? String(owner) : '{}' });
  });
  await ctx.route('**/api/ask', async (rt) => {
    const b = rt.request().postDataJSON(); log.push(b);
    const j = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    if (b.op !== 'meet') return j({ text: 'Ва алейкум ассалям! **Два намаза** ты уже отметил, до Асра ещё час.\n\n- Прочитаем зикр вместе? 🌿' });
    if (b.act === 'me') return j({ who });
    if (b.act === 'say') { await wait(150); return j({ mime: 'audio/wav', audio: VOICE }); }
    await wait(500); return j({ text: 'Салам, что у меня сегодня?' });
  });
  await ctx.addInitScript(([tok, sg, ow, m, au]) => {
    // Playwright's own calls count as a touch for the browser, so «no sound before a touch» is played here by hand
    let touched = false; addEventListener('pointerdown', () => { touched = true; }, true);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { return au || touched ? play.call(this) : Promise.reject(new DOMException('no', 'NotAllowedError')); };
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    localStorage.setItem('lm.onb', 'done');
    if (sg) localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: 4e12, user: { id: 'u1', email: 'a@test.dev' } }));
    if (ow) localStorage.setItem('lm.owner', '1');
    if (!m && navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  }, [jwt, signed, owner, mic, auto]);
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + url);
  const at = (x, ms = 15000) => pg.waitForSelector(`.vtalk-${x}`, { timeout: ms });
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: path.join(process.env.SHOT, `${n}.png`) }) : null);
  return { pg, log, at, shot, errs };
}

async function talk(br) {
  const p = await phone(br, { who: 'owner', owner: true });
  await p.at('tap'); await wait(500); await p.shot('1-tap');
  ok(/Хадиджа/.test(await p.pg.textContent('.vtalk-top')), 'the owner is met by Хадиджа');
  await p.pg.click('.vtalk-go'); await p.at('say'); await p.shot('2-say'); ok(true, 'a touch starts her voice');
  await p.at('listen'); await wait(400); await p.shot('3-listen');
  await p.at('think'); ok(true, 'the end of the phrase is found without a button');
  await p.at('say'); await wait(300); await p.shot('4-answer');
  const her = await p.pg.textContent('.vtalk-her');
  ok(!/[*🌿]/u.test(her) && /Два намаза/.test(her), `the answer is spoken clean: ${her}`);
  const q = p.log.find((b) => b.op !== 'meet');
  ok(q.voice === true && q.name === 'Хадиджа', 'the assistant is told that this is a voice talk');
  ok(p.log.find((b) => b.act === 'hear').audio.length > 1000, 'the recording went out');
  await p.at('listen'); ok(true, 'and she listens again');
  await p.pg.click('text=Написать в чат'); await wait(400); await p.shot('5-chat');
  ok(!(await p.pg.$('.vtalk')) && (await p.pg.$$('.ai-msg.me')).length >= 1, 'the talk stays in the chat as text');
  ok(!p.errs.length, `no page errors ${p.errs.join()}`);
}
async function karina(br) {
  const p = await phone(br, { who: 'member' });
  await p.at('tap'); ok(/Марьям/.test(await p.pg.textContent('.vtalk-top')), 'Карина is met by Марьям');
  await p.pg.click('text=Сегодня не здоровайся'); await wait(300);
  ok(!(await p.pg.$('.vtalk')) && !(await p.pg.$('.ai-sess')), 'closes');
  await p.pg.reload(); await wait(3500); ok(!(await p.pg.$('.vtalk')), 'and stays away for the day');
}
async function byHerself(br) {
  const p = await phone(br, { who: 'owner', owner: true, auto: true });
  await p.at('say'); ok(p.log.some((b) => b.act === 'say'), 'where the browser allows it, she says salam without a touch');
}
async function noMic(br) {
  const p = await phone(br, { who: 'owner', owner: true, mic: false });
  await p.at('tap'); await p.pg.click('.vtalk-go'); await p.at('rest'); await p.shot('6-nomic');
  ok(/микрофон/.test(await p.pg.textContent('.vtalk-note')), 'no microphone: says how to allow it');
}
async function others(br) {
  const a = await phone(br, { who: '' });
  const g = await phone(br, { who: 'owner', signed: false });
  const l = await phone(br, { who: 'owner', owner: true, url: '/app/?go=azkar' });
  await wait(5000);
  for (const x of [a, g, l]) ok((await x.pg.textContent('body')).length > 100, 'the app itself is on the screen');
  ok(!(await a.pg.$('.vtalk')) && a.log.every((b) => b.act === 'me'), 'anybody else sees nothing');
  ok(!(await g.pg.$('.vtalk')) && !g.log.length, 'without an account the server is not even asked');
  ok(!(await l.pg.$('.vtalk')), 'a link into the app is not interrupted');
}
(async () => {
  const f = path.join(require('os').tmpdir(), 'lm-mic.wav');
  fs.writeFileSync(f, wav([[2, 0], [2, 0.5], [3, 0]], 48000));
  const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${f}`, '--autoplay-policy=no-user-gesture-required'] });
  const r = await Promise.allSettled([talk(br), karina(br), noMic(br), others(br), byHerself(br)]);
  await br.close(); srv.close();
  const bad = r.filter((x) => x.status === 'rejected');
  bad.forEach((x) => console.error('✗', x.reason.message));
  if (bad.length) process.exit(1);
})();
