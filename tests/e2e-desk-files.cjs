// Voice, documents and photos in the chat of «Штаб» (supabase/desk-files.sql, components/Desk.tsx, DeskFiles.tsx).
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-desk-files.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/desk-files/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.LM_PORT) || 5233, BASE = `http://localhost:${PORT}`; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const O = 'owner@test.dev', K = 'karina@test.dev';
(async () => {
  await L.db.connect(); const q = L.q; await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at) values ($1, 'Карина', 'smm', '{"safir":"do"}', now())`, [K]);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }); const pings = [];
  const open = async (email, size, url, before) => {
    const pg = await L.phone(br, email.slice(0, 6)); await pg.setViewportSize(size);
    const id = L.uidOf(email); const now = Math.floor(Date.now() / 1000);
    await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [id, email]);
    const tok = `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, email]);
    await pg.route('**/api/ask', (rt) => { const b = JSON.parse(rt.request().postData() || '{}'); if (b.op === 'desk') pings.push(email); return rt.fulfill({ contentType: 'application/json', body: '{}' }); });
    if (before) await before(pg);
    pg.setDefaultTimeout(8000); await pg.goto(BASE + url); await pg.locator('.dsk-chat .dsk-in').waitFor().catch(async (e) => { await pg.screenshot({ path: OUT + 'fail.png' }); console.log(L.log.slice(-12).join('\n')); throw e; }); await wait(700); return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the screen (${o})`); };
  try {
    const p = await open(K, { width: 390, height: 844 }, '/hq?v=desk'); const mic = p.locator('.dsk-btn.mic');
    // a tap: recording with buttons
    await mic.click(); await p.locator('.dsk-rec').waitFor(); await wait(2300); await p.screenshot({ path: OUT + '1-rec.png' }); await wide(p, 'recording');
    await p.locator('button', { hasText: 'Отменить' }).click(); await wait(500);
    ok(await p.locator('.dsk-voice').count() === 0 && await p.locator('.dsk-in textarea').count() === 1, 'cancelled: nothing went');
    await mic.click(); await p.locator('.dsk-rec').waitFor(); await wait(2300); await p.locator('button', { hasText: 'Отправить голосовое' }).click();
    await p.locator('.dsk-voice').waitFor(); ok(true, 'a voice message by a tap');
    // hold and release
    const bx = await mic.boundingBox(); await p.mouse.move(bx.x + 10, bx.y + 10); await p.mouse.down(); await wait(2200); await p.mouse.up(); await wait(1200);
    ok(await p.locator('.dsk-voice').count() === 2, 'hold, release: it went');
    await p.mouse.move(bx.x + 10, bx.y + 10); await p.mouse.down(); await wait(1500); await p.mouse.move(bx.x - 150, bx.y + 10); await wait(200); await p.mouse.up(); await wait(800);
    ok(await p.locator('.dsk-voice').count() === 2, 'slide left: cancelled');
    // a photo and a document at once, with words
    const png = await p.screenshot(); const pdf = Buffer.from('%PDF-1.4 договор ' + 'x'.repeat(40000));
    await p.locator('.dsk-in input[type=file]').setInputFiles([{ name: 'Договор с блогером, январь 2027.pdf', mimeType: 'application/pdf', buffer: pdf }, { name: 'макет.png', mimeType: 'image/png', buffer: png }]);
    await p.locator('.dsk-in textarea').fill('Посмотри, пожалуйста, пункт 3'); await p.screenshot({ path: OUT + '2-picked.png' }); await wide(p, 'picked');
    await p.locator('.dsk-in button[type=submit]').click(); await p.locator('.dsk-photo img').waitFor(); await wait(600);
    ok(await p.locator('.dsk-b', { hasText: 'пункт 3' }).locator('.dsk-doc').count() === 1 && await p.locator('.dsk-picked').count() === 0, 'both went, the words are with the first');
    await p.screenshot({ path: OUT + '3-phone.png' }); await wide(p, 'phone');
    await p.locator('.dsk-in input[type=file]').setInputFiles({ name: 'big.zip', mimeType: 'application/zip', buffer: Buffer.alloc(10485761) });
    ok(await p.locator('.hqx-err', { hasText: 'Больше 10 МБ' }).count() === 1 && await p.locator('.dsk-picked').count() === 0, 'too big: said at once');
    await p.locator('.dsk-in input[type=file]').setInputFiles({ name: 'x.exe', mimeType: 'application/x-msdownload', buffer: Buffer.alloc(20) }); await p.locator('.dsk-in button[type=submit]').click(); await wait(700);
    ok(await p.locator('.hqx-err', { hasText: 'нельзя отправлять' }).count() === 1, 'a program is refused');

    // the owner
    const o = await open(O, { width: 1360, height: 860 }, '/hq?v=people&chat=1'); await o.locator('.dsk-photo img').waitFor();
    ok(await o.locator('.dsk-voice').count() === 2 && await o.locator('.dsk-doc').count() === 1, 'he sees all of it'); await o.screenshot({ path: OUT + '4-owner.png' }); await wide(o, 'owner');
    const v = o.locator('.dsk-voice').first(); await v.locator('.dsk-play').click(); await v.locator('.dsk-rate').waitFor(); await wait(500);
    ok(await v.locator('.dsk-wave i.on').count() > 0, 'the voice plays'); 
    await o.locator('.dsk-voice').nth(1).locator('.dsk-play').click(); await wait(500); ok(await o.locator('.dsk-rate').count() === 1, 'one at a time');
    const [dl] = await Promise.all([o.waitForEvent('download'), o.locator('.dsk-doc').click()]);
    const got = fs.readFileSync(await dl.path()); ok(got.equals(pdf), `the document comes down whole (${got.length})`); ok(dl.suggestedFilename() === 'Договор с блогером, январь 2027.pdf', `with its name: ${dl.suggestedFilename()}`);
    await o.locator('.dsk-photo').click(); await o.locator('.dsk-view img').waitFor(); await wait(200); await o.screenshot({ path: OUT + '5-view.png' }); await o.keyboard.press('Escape'); ok(await o.locator('.dsk-view').count() === 0, 'the photo opens and closes');
    // drop on the chat
    await o.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['Дата;Тема'], 'План на январь.csv', { type: 'text/csv' })); const c = document.querySelector('.dsk-chat .dsk-talk'); for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { dataTransfer: d, bubbles: true, cancelable: true })); });
    await o.locator('.dsk-picked', { hasText: 'План на январь.csv' }).waitFor(); await o.locator('.dsk-in button[type=submit]').click(); await wait(900); ok(await o.locator('.dsk-doc').count() === 2, 'a file dropped on the chat');
    // no connection: the recording is kept
    await o.route('**/rpc/lm_desk_file_send', (r) => r.abort()); await o.locator('.dsk-btn.mic').click(); await o.locator('.dsk-rec').waitFor(); await wait(1800); await o.locator('button', { hasText: 'Отправить голосовое' }).click();
    const again = o.locator('button', { hasText: 'Отправить голосовое ещё раз' }); await again.waitFor(); await o.unroute('**/rpc/lm_desk_file_send'); await again.click(); await wait(1000);
    ok(await o.locator('.dsk-voice').count() === 3 && await again.count() === 0, 'no connection: kept and sent again');
    ok(pings.filter((x) => x === K).length === 4 && pings.filter((x) => x === O).length === 2, `a push for each (${pings.length})`);
    const day = await L.phone(br, 'x'); await day.close();
    await p.goto(BASE + '/hq'); await p.locator('.dsk-card.gold').first().waitFor(); await wait(500);
    ok(await p.locator('.dsk-card.gold .dsk-voice').count() === 1, 'on «Мой день» the voice plays at once'); await p.screenshot({ path: OUT + '6-day.png' }); await wide(p, 'Мой день');
    // the base without the update: only text
    const old = await open(K, { width: 390, height: 844 }, '/hq?v=desk', (pg) => pg.route('**/rpc/lm_desk_file', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"no"}' })));
    ok(await old.locator('.dsk-btn.ic .li').count() === 0 && await old.locator('.dsk-in textarea').count() === 1, 'before the SQL: only text, nothing broken');
    const errs = L.errors.filter((e) => !/no function|does not exist/.test(e)); ok(!errs.length, `no errors ${errs.slice(0, 4).join(' | ')}`);
  } catch (e) { console.error(e.message.slice(0, 700), L.errors.slice(0, 5)); fails++; } finally { await br.close(); await wait(300); await q('delete from lm_desk_msgs'); srv.close(); await L.db.end(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
