// Who is in the «Штаб» now (supabase/hq-here.sql, src/hqHere.ts): the dots at the owner and at a person of the team.
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-hq-here.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/hq-here/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5239, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
(async () => {
  await L.db.connect(); const q = L.q;
  await q('delete from lm_team'); await q('delete from lm_hq_on'); await q('delete from lm_desk_msgs');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at, seen_at, until) values ($1, 'Карина', 'smm', '{"safir":"do"}', now(), now() - interval '2 days', now() + interval '90 days')`, [K]);
  await q(`insert into lm_desk_msgs(member, own, body, seen) values ($1, true, 'Салам!', now())`, [K]);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; }); const br = await L.chromium.launch();
  const open = async (email, size, url, { nosql, clock } = {}) => {
    const pg = await L.phone(br, email.slice(0, 6)); await pg.setViewportSize(size); if (clock) await pg.clock.install();
    const id = L.uidOf(email); const now = Math.floor(Date.now() / 1000);
    await q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [id, email]);
    const tok = `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, email]);
    await pg.route('**/api/ask', (rt) => rt.fulfill({ contentType: 'application/json', body: '{}' }));
    if (nosql) await pg.route('**/rpc/lm_hq_here', (rt) => rt.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"no function"}' }));
    pg.setDefaultTimeout(24000); await pg.goto(BASE + url); await pg.locator('.hqx-tabs').waitFor(); await wait(900); return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the screen (${o})`); };
  const shot = (pg, n) => pg.screenshot({ path: `${OUT}${n}.png` });
  const DESK = { width: 1360, height: 700 }, PHONE = { width: 390, height: 844 };
  try {
    const o = await open(O, DESK, '/hq?v=people');
    const mate = o.locator('.hqx-mate'), card = o.locator('.hqx-person', { hasText: 'Карина' });
    ok(await mate.locator('.hq-dot').count() === 0 && /последний раз/.test(await mate.innerText()) && /последний раз/.test(await card.innerText()), 'she is away: no dot, the last visit'); await shot(o, '1-off');
    const k = await open(K, DESK, '/hq', { clock: true });
    ok(await k.locator('.hqx-tabs button', { hasText: 'Ильгиз' }).locator('.hq-dot.on').count() === 1, 'she sees his green dot at once');
    await k.locator('.hqx-tabs button', { hasText: 'Соцсети' }).click();
    await mate.locator('.hq-dot.on').waitFor(); await mate.locator('text=в Штабе · Соцсети').waitFor();
    ok(/сейчас в Штабе · Соцсети/.test(await card.innerText()), 'her green dot and section show by themselves'); await shot(o, '2-on'); await wide(o, 'Команда');
    await mate.click(); await o.locator('.dsk-who .hq-dot.on').waitFor(); ok(/сейчас в Штабе · Соцсети/.test(await o.locator('.dsk-who').innerText()), 'in the room too'); await shot(o, '3-room');
    await k.locator('.hqx-tabs button', { hasText: 'Ильгиз' }).click(); await k.locator('.dsk-own .hq-dot.on').waitFor();
    ok(/Ильгиз\s+сейчас в Штабе$/.test((await k.locator('.dsk-own').innerText()).trim()), 'her chat: he is here, without a section'); await shot(k, '4-hers'); await wide(k, 'чат у неё');
    const net = []; k.on('response', async (r) => { if (r.url().includes('lm_hq_here')) net.push(await r.text().catch(() => '')); });
    // her clock jumps, the clock of the base does not: move her last touch there too
    await q(`update lm_hq_on set act_at = act_at - interval '330 seconds' where email = $1`, [K]);
    await k.clock.fastForward('05:30'); await wait(1500);
    ok(net.length && net.every((x) => !x.includes('@') && !x.includes('sec')), 'nothing extra comes to her browser');
    await mate.locator('.hq-dot.idle').waitFor(); ok(/не у экрана/.test(await mate.innerText()), '5 minutes without a touch: yellow'); await shot(o, '5-idle');
    await k.mouse.move(300, 300); await k.mouse.move(400, 330); await mate.locator('.hq-dot.on').waitFor(); ok(true, 'she touched the mouse: green');
    await k.close({ runBeforeUnload: false }); await wait(300); await q('delete from lm_hq_on where email = $1', [K]);
    const k2 = await open(K, PHONE, '/hq?v=desk'); await wait(600); ok(await k2.locator('.dsk-own .hq-dot').count() === 1, 'her phone'); await shot(k2, '6-phone'); await wide(k2, 'телефон');
    // the fake base stands in the page's own network, which dies with the page: so the event only, the page stays
    await k2.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await wait(700); ok((await q('select count(*)::int n from lm_hq_on where email = $1', [K]))[0].n === 0, 'left the page: the mark is gone at once');
    await o.locator('.dsk-who .hq-st.off').waitFor(); ok(/последний раз в \d\d:\d\d/.test(await o.locator('.dsk-who').innerText()), 'closed: the time of the last visit');
    const op = await open(O, PHONE, '/hq?v=people'); await wide(op, 'телефон у него'); await shot(op, '7-phone-owner');
    const app = await open(O, PHONE, '/hq?v=people', { nosql: true }); ok(await app.locator('.hq-dot, .hq-st').count() === 0 && /был|сейчас/.test(await app.locator('.hqx-person', { hasText: 'Карина' }).innerText()), 'the base without the SQL: as before');
    const e = L.errors.filter((x) => !/404/.test(String(x))); ok(!e.length, `no errors ${e.slice(0, 3).join(' | ')}`);
  } catch (e) { fails++; console.log('  ✗', e.message.slice(0, 600)); }
  await br.close(); srv.close(); await L.db.end(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
