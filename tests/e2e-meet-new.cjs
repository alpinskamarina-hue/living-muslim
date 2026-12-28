// «Экран встречи» for new people (27.12.2026): landing and app, the cookie strip after it, what is set up, who does not see it.
// Run: npm run build; node tests/e2e-meet-new.cjs [part…]   SHOT=<dir> saves screenshots. No server, no database needed.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = Number(process.env.PORT) || 5231, BASE = 'http://lm.test'; // not localhost: the cookie bar is silent there
const SHOT = process.env.SHOT || '';
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});
const WAV = (() => { const n = 16000, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b; })();

async function phone(br, o = {}) {
  const dev = devices[o.dev || 'iPhone 13'];
  const ctx = await br.newContext({ ...dev, defaultBrowserType: undefined, locale: o.locale || 'ru-RU', serviceWorkers: 'block' });
  const s = { acts: [], clips: [], rpc: [], went: [], errs: [] };
  await ctx.route('**/*', async (rt) => {
    const u = new URL(rt.request().url());
    const j = (b, st = 200) => rt.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.pathname === '/api/transcribe') { s.clips.push(u.searchParams.get('clip')); return rt.fulfill({ status: 200, contentType: 'audio/wav', body: WAV }); }
    if (u.pathname === '/api/hit' && u.searchParams.get('ip')) return o.noCity ? j({ ok: false }) : j({ ok: true, city: 'Роттердам', lat: 51.92, lng: 4.48 });
    if (u.hostname === 'lm.test') { if (u.pathname.startsWith('/api/')) return j({}); return rt.continue({ url: `http://localhost:${PORT}${u.pathname}${u.search}` }).catch(() => {}); }
    if (/\/auth\/v1\/authorize/.test(u.pathname)) { s.went.push('google'); return rt.fulfill({ status: 200, contentType: 'text/html', body: 'google' }); }
    if (/rpc\/lm_use$/.test(u.pathname)) { for (const x of JSON.parse(rt.request().postData() || '{}').p_items || []) if (x.s === 'meet') s.acts.push(x.a); return rt.fulfill({ status: 204 }); }
    const f = (u.pathname.match(/rpc\/(\w+)$/) || [])[1], b = f ? JSON.parse(rt.request().postData() || '{}') : {};
    if (f) s.rpc.push([f, b]);
    if (f === 'lm_nick_free') return o.noServer ? rt.abort() : j(b.p_nick === 'karim' ? 'taken' : 'ok');
    if (f === 'lm_register') return j({ uid: 'u-new', token: 't' });
    if (f === 'lm_claim') return j({ uid: 'u-new', token: 't', name: b.p_name, same: true });
    if (f === 'lm_profile') return j({ nick: o.nick || '' });
    if (f === 'lm_profile_set') return j(b.p.nick === 'busy_one' ? 'nick_taken' : 'ok');
    if (/supabase\.co/.test(u.hostname)) return j(null);
    return rt.abort();
  });
  if (o.ls) await ctx.addInitScript((v) => { if (sessionStorage.getItem('t.ls')) return; sessionStorage.setItem('t.ls', '1'); for (const k in v) if (localStorage.getItem(k) === null) localStorage.setItem(k, v[k]); }, o.ls);
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => s.errs.push(String(e)));
  await pg.goto(BASE + (o.url || '/'), { waitUntil: 'load' });
  const shot = async (n) => { if (SHOT) { await wait(400); await pg.screenshot({ path: path.join(SHOT, `${(o.dev || 'iPhone 13').replace(/ /g, '')}-${n}.png`) }); } };
  return { pg, s, shot, st: () => pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1') || 'null')) };
}
const hit = (pg, sel) => pg.$$eval(sel, (es) => es.length > 0 && es.every((e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && (e === t || e.contains(t)); }));

const parts = {
  // the whole way: landing → app
  async way(br, dev) {
    const p = await phone(br, { dev });
    await wait(1500); ok(!(await p.pg.$('.lmm')), 'not at once'); ok(!(await p.pg.$('#lm-consent')), 'the cookie strip waits');
    await p.pg.waitForSelector('.lmm h2', { timeout: 6000 }); await p.shot('1-hello');
    ok(await hit(p.pg, '.lmm button'), `${dev}: every button of the first screen can be tapped`);
    ok((await p.pg.$$('.lmg-nudge')).length === 0, 'the small bubble stays away');
    await p.pg.click('.lmm >> text=Я сестра'); await p.pg.waitForSelector('.lmm.talk'); await p.shot('2-maryam');
    ok(/Я Марьям/.test(await p.pg.textContent('.lmm-it')), 'Марьям answers a sister, with her voice');
    ok(p.s.clips.includes('hi-f-ru'), 'her phrase was asked for');
    await p.pg.click('.lmm >> text=Давай, Марьям'); await p.shot('3-near'); ok(await hit(p.pg, '.lmm-op'), `${dev}: all five answers can be tapped`);
    await p.pg.click('.lmm >> text=Молиться вовремя'); await p.pg.waitForURL(/\/app\//);
    await p.pg.waitForSelector('.lmm-ok', { timeout: 15000 }); await p.shot('4-ready');
    const t = await p.pg.textContent('.lmm-ok');
    ok(/Время намаза: (?!Амстердам)\S/.test(t) && /Первая привычка: Намаз вовремя/.test(t), `ready: ${t}`);
    ok(await hit(p.pg, '.lmm button'), `${dev}: the account buttons can be tapped`);
    const st = await p.st();
    ok(st.settings.me === 'f' && st.settings.placeBy === 'ip' && st.habits.length === 1, 'sister, city and one habit are saved');
    ok(/Шаг 2 из 3/.test(await p.pg.textContent('.lmm-hd')), 'step 2 of 3');
    await p.pg.click('.lmm >> text=Пока без аккаунта'); await p.pg.waitForSelector('.lmm-nk'); await p.shot('4b-nick');
    ok(/Шаг 3 из 3/.test(await p.pg.textContent('.lmm-hd')) && /Хорошо, сестра, аккаунт можно сохранить потом/.test(await p.pg.textContent('.lmm-it')), 'without an account: the nick is the last step');
    ok(await p.pg.isDisabled('.lmm-go.gold') && await hit(p.pg, '.lmm button:not(:disabled), .lmm input'), `${dev}: an empty field, «Позже» can be tapped`);
    await p.pg.click('.lmm >> text=Позже'); await p.pg.waitForSelector('#lm-consent', { timeout: 5000 }); await p.shot('5-strip');
    const h = await p.pg.$eval('#lm-consent', (e) => e.offsetHeight); ok(h <= 100, `the strip is thin: ${h}px`);
    ok(await hit(p.pg, '#lm-consent button'), 'its buttons can be tapped');
    await p.pg.waitForSelector('.ai-fab'); ok(await hit(p.pg, '.ai-fab'), 'the round button is not covered');
    await wait(5500); for (const a of ['seen', 'sis', 'near_pray', 'noacct', 'nick_seen', 'nick_later']) ok(p.s.acts.filter((x) => x === a).length === 1, `counted once: ${a}`);
    await p.pg.reload(); await wait(4500); ok(!(await p.pg.$('.lmm')), 'never again');
    ok(!p.s.errs.length, `no page errors ${p.s.errs.join()}`);
  },
  async app(br) {
    const p = await phone(br, { url: '/app/' });
    await p.pg.waitForSelector('.lmm h2', { timeout: 15000 }); await p.shot('6-app');
    await p.pg.click('.lmm >> text=Я брат'); ok(/Я Юсуф/.test(await p.pg.textContent('.lmm-it')), 'straight in the app: Юсуф answers a brother');
    await p.pg.click('.lmm >> text=Без звука'); ok(!(await p.pg.$('.lmm.talk')), '«Без звука» stops the voice');
    await p.pg.click('.lmm >> text=Давай, Юсуф'); ok(/Общаться с братьями/.test(await p.pg.textContent('.lmm-sh')), 'brothers talk with brothers');
    await p.pg.click('.lmm >> text=Я недавно в исламе'); await p.pg.waitForSelector('.lmm-ok', { timeout: 10000 });
    ok((await p.st()).settings.path === 'new', 'a new Muslim gets the path');
    await p.pg.click('.lmm >> text=Продолжить с Google'); await wait(1500); ok(p.s.went.length === 1, 'Google opens');
    const o = await phone(br, { url: '/app/', noServer: true }); await o.pg.waitForSelector('.lmm h2', { timeout: 15000 }); await o.pg.click('.lmm >> text=Я брат'); await o.pg.click('.lmm >> text=Давай, Юсуф'); await o.pg.click('.lmm >> text=Полезные привычки'); await o.pg.waitForSelector('.lmm-ok', { timeout: 10000 });
    await o.pg.click('.lmm >> text=Пока без аккаунта'); await wait(500); ok(!(await o.pg.$('.lmm')), 'the server is silent: no nick step, the person goes on');
    ok(!p.s.errs.length, `no page errors ${p.s.errs.join()}`);
  },
  async mail(br) {
    const p = await phone(br, { url: '/app/', noCity: true });
    await p.pg.waitForSelector('.lmm h2', { timeout: 15000 }); await p.pg.click('.lmm >> text=Я сестра'); await p.pg.click('.lmm >> text=Давай, Марьям');
    await p.pg.click('.lmm >> text=Общаться с сёстрами'); await p.pg.waitForSelector('.lmm-ok', { timeout: 12000 });
    ok(!/Время намаза/.test(await p.pg.textContent('.lmm-ok')), 'no city found: nothing is claimed');
    ok(!(await p.pg.evaluate(() => localStorage.getItem('lm.onb'))), 'and the card on «Сегодня» will still ask for it');
    await p.pg.click('.lmm >> text=По почте'); await wait(1200); await p.shot('7-mail');
    ok(await p.pg.$('[aria-modal="true"]') && !(await p.pg.isVisible('#lm-consent')), 'the e-mail door opens and the strip does not lie over it');
    await p.pg.click('.cs-sheet .em-later'); await p.pg.waitForSelector('.lmm-nk', { timeout: 5000 }); ok(/аккаунт можно сохранить потом/.test(await p.pg.textContent('.lmm-it')), 'no account after all: the nick is still offered');
  },
  // no account: a taken nick, the consent, the nick is saved, then the Circle
  async nick(br) {
    const p = await phone(br, { url: '/app/' });
    await p.pg.waitForSelector('.lmm h2', { timeout: 15000 }); await p.pg.click('.lmm >> text=Я брат'); await p.pg.click('.lmm >> text=Давай, Юсуф');
    await p.pg.click('.lmm >> text=Общаться с братьями'); await p.pg.waitForSelector('.lmm-ok', { timeout: 12000 }); await wait(500);
    await p.pg.click('.lmm >> text=Пока без аккаунта'); await p.pg.waitForSelector('.lmm-nk'); ok(p.s.clips.includes('nonick-m-ru'), 'Юсуф says it aloud');
    const em = (t) => p.pg.waitForFunction((x) => document.querySelector('.lmm-nk em').textContent.includes(x), t, { timeout: 5000 });
    await p.pg.fill('.lmm-nk input', 'Т'); await em('латиница'); await p.pg.fill('.lmm-nk input', 'karim'); await em('занят'); ok(await p.pg.isDisabled('.lmm-go.gold'), 'a taken nick cannot be chosen');
    await p.pg.fill('.lmm-nk input', 'busy_one'); await em('свободен'); await p.pg.click('.lmm >> text=Взять @busy_one');
    await p.pg.waitForSelector('.cs-sheet'); await p.shot('10-consent'); ok(await hit(p.pg, '.cs-sheet .big-btn'), 'the consent comes first and can be reached');
    ok(!p.s.rpc.some(([f]) => f === 'lm_register'), 'nothing went to the server before it');
    await p.pg.click('.cs-sheet .em-later'); await p.pg.waitForSelector('.lmm-er:not([hidden])'); ok(/без согласия/.test(await p.pg.textContent('.lmm-er')), 'no consent: it is said why, «Позже» stays');
    await p.pg.click('.lmm-go.gold'); await p.pg.waitForSelector('.cs-sheet'); for (const c of await p.pg.$$('.cs-sheet input')) await c.check(); await p.pg.click('.cs-sheet .big-btn');
    await p.pg.waitForFunction(() => /уже занят/.test(document.querySelector('.lmm-er')?.textContent || '')); ok(true, 'somebody was quicker: try another one');
    await p.pg.fill('.lmm-nk input', '@Karim_R'); await em('свободен'); await p.pg.click('.lmm >> text=Взять @karim_r'); await p.pg.waitForSelector('.lmm-big'); await p.shot('11-took');
    const set = p.s.rpc.filter(([f]) => f === 'lm_profile_set').pop()[1].p; ok(set.nick === 'karim_r' && set.findable === true && set.sisters_only === false, 'saved, and everybody finds it');
    ok(/@karim_r/.test(await p.pg.textContent('.lmm-big')) && p.s.clips.includes('took-m-ru'), 'the nick is theirs');
    await p.pg.click('.lmm >> text=Начать'); await wait(3500); ok(!(await p.pg.$('.lmm, .nkt-sheet')), 'then the Circle, and the nick is not asked again'); await p.shot('12-after');
    ok(!p.s.errs.length, `no page errors ${p.s.errs.join()}`);
  },
  // Google: another page, back with an account
  async back(br) {
    const auth = JSON.stringify({ access_token: 'x.' + Buffer.from('{"sub":"u1"}').toString('base64') + '.x', refresh_token: 'x', expires_at: 4e12, user: { id: 'u1', email: 'a@test.dev', name: 'Тимур Р' } });
    const st = JSON.stringify({ version: 1, log: {}, hard: {}, notes: {}, prayers: {}, settings: { me: "m", place: "Бургас", lat: 42.5, lng: 27.46, placeBy: "ip", method: "MuslimWorldLeague", madhab: "shafi", name: "" }, habits: [{ id: 'h', action: 'x', min: 'x', anchor: 'fajr', sphere: 'faith', status: 'active', createdAt: '2026-12-01' }] });
    const ls = { 'lm.auth': auth, 'qadam.v1': st, 'lm.onb': 'done', 'lm.meet.seen': '1', 'lm.authNew': 'u1', 'lm.docs': JSON.stringify({ v: '2026-12-06', at: 1, faith: 1 }) };
    const near = JSON.stringify({ near: 'pray', at: Date.now() });
    const [p, q, r] = await Promise.all([phone(br, { url: '/app/', ls: { ...ls, 'lm.meet.nick': near } }), phone(br, { url: '/app/', nick: 'timur', ls: { ...ls, 'lm.meet.nick': near, 'lm.authNew': 'x' } }), phone(br, { url: '/app/', ls: { ...ls, 'lm.authNew': 'x', 'lm.meet.nick': JSON.stringify({ near: 'pray', at: Date.now() - 36e5 }) } })]);
    await p.pg.waitForSelector('.rg-welcome', { timeout: 15000 }); await wait(2000); ok(!(await p.pg.$('.lmm')), '«Ты зарегистрирован» first'); await p.pg.click('.rg-welcome .pri-btn');
    await p.pg.waitForSelector('.lmm-nk', { timeout: 15000 }); await p.shot('13-back');
    ok(/Аккаунт сохранён, брат/.test(await p.pg.textContent('.lmm-it')) && await p.pg.inputValue('.lmm-nk input') === 'timur', 'then the nick, made of the name');
    ok(await hit(p.pg, '.lmm button'), 'every button can be tapped');
    await p.pg.click('.lmm-ch button >> nth=1'); const n = await p.pg.inputValue('.lmm-nk input'); await p.pg.click('.lmm-go.gold'); await p.pg.waitForSelector('.lmm-big'); ok((await p.pg.textContent('.lmm-big')) === '@' + n, 'one tap takes it');
    await p.pg.click('.lmm >> text=Начать'); await p.pg.reload(); await wait(5000); ok(!(await p.pg.$('.lmm')), 'only once');
    ok(!(await q.pg.$('.lmm')) && !(await r.pg.$('.lmm')), 'not for someone who has a nick, nor long after');
    ok(!p.s.errs.length, `no page errors ${p.s.errs.join()}`);
  },
  async skip(br) {
    const p = await phone(br, {});
    await p.pg.waitForSelector('.lmm h2', { timeout: 8000 }); await p.pg.click('.lmm >> text=Посмотрю сначала сам');
    await p.pg.waitForSelector('#lm-consent'); await p.shot('8-skip');
    ok(await hit(p.pg, '.lmg-fab') && await hit(p.pg, '#lm-consent button'), 'landing: the helper and the strip do not cover each other');
    await p.pg.click('#lm-consent .n'); ok(!(await p.pg.$('#lm-consent')) && await p.pg.evaluate(() => localStorage.getItem('lm.consent')) === 'no', '«Отказаться» is kept');
    await p.pg.goto(BASE + '/app/'); await p.pg.waitForSelector('.onb', { timeout: 15000 }); await wait(3500);
    ok(!(await p.pg.$('.lmm')), 'not asked again in the app, the first card is there');
  },
  async others(br) {
    const used = JSON.stringify({ version: 1, log: {}, hard: {}, notes: {}, prayers: {}, settings: { place: "Бургас", lat: 42.5, lng: 27.46, method: "MuslimWorldLeague", madhab: "shafi", name: "" }, habits: [{ id: 'h', action: 'x', min: 'x', anchor: 'fajr', sphere: 'faith', status: 'active', createdAt: '2026-12-01' }] });
    const auth = JSON.stringify({ access_token: 'x', refresh_token: 'x', expires_at: 4e9, user: { id: 'u1', email: 'a@test.dev' } });
    const [a, b, c, d, e] = await Promise.all([
      phone(br, { url: '/app/', ls: { 'qadam.v1': used } }), phone(br, { url: '/app/', ls: { 'lm.auth': auth } }), phone(br, { url: '/app/?go=azkar' }), phone(br, { ls: { 'lm.onb': 'done' } }),
      phone(br, { url: '/en/', locale: 'en-US' })]);
    await e.pg.waitForSelector('.lmm h2', { timeout: 15000 }); ok(/Yusuf/.test(await e.pg.textContent('.lmm-two')) && !/[а-яё]/i.test(await e.pg.textContent('.lmm-sh')), 'English page: all in English'); await e.shot('9-en');
    await wait(4000);
    ok(!(await a.pg.$('.lmm')), 'someone who already uses the app sees nothing'); ok(!(await b.pg.$('.lmm')), 'nor someone with an account');
    ok(!(await c.pg.$('.lmm')), 'a link into the app is not interrupted'); ok(!(await d.pg.$('.lmm')), 'nor someone who knows the app, on the landing');
    ok(await a.pg.$('#lm-consent') && await d.pg.$('#lm-consent'), 'the cookie strip comes to them as before');
  },
  async force(br) {
    const st = { version: 1, log: {}, hard: {}, notes: {}, prayers: {}, settings: { me: "m", place: "Бургас", lat: 42.5, lng: 27.46, placeBy: "me", method: "MuslimWorldLeague", madhab: "shafi", name: "" }, habits: [{ id: 'h', action: 'x', min: 'x', anchor: 'fajr', sphere: 'faith', status: 'active', createdAt: '2026-12-01' }] };
    const p = await phone(br, { url: '/app/?meet=1', ls: { 'qadam.v1': JSON.stringify(st), 'lm.onb': 'done' } });
    await p.pg.waitForSelector('.lmm h2', { timeout: 15000 }); await p.pg.click('.lmm >> text=Я сестра'); await p.pg.click('.lmm >> text=Давай, Марьям'); await p.pg.click('.lmm >> text=Полезные привычки'); await p.pg.waitForSelector('.lmm-ok'); await wait(500); await p.pg.click('.lmm >> text=Пока без аккаунта'); await p.pg.fill('.lmm-nk input', 'test_nick'); await p.pg.waitForSelector('.lmm-nk em.ok'); await p.pg.click('.lmm-go.gold'); await p.pg.waitForSelector('.lmm-big'); await p.pg.click('.lmm >> text=Начать');
    ok(!p.s.rpc.some(([f]) => f === 'lm_profile_set' || f === 'lm_register'), 'a look saves no nick');
    const s = await p.st(); ok(s.settings.me === 'm' && s.settings.place === 'Бургас' && s.habits.length === 1, '?meet=1 only shows the screen, nothing of a used phone changes');
    await wait(5500); ok(!p.s.acts.length, 'and is not counted');
  },
};
(async () => {
  await new Promise((r) => srv.listen(PORT, r));
  const br = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const want = process.argv.slice(2);
  try {
    for (const k of want.length ? want : ['way', 'app', 'mail', 'nick', 'back', 'skip', 'others', 'force']) {
      if (k === 'way') for (const d of (process.env.DEV || 'iPhone 13,iPhone 15 Pro Max,Pixel 7,iPhone SE').split(',')) await parts.way(br, d);
      else await parts[k](br);
    }
    console.log('OK');
  } catch (e) { console.error('✗', e.message.slice(0, 600)); process.exitCode = 1; }
  await br.close(); srv.close();
})();
