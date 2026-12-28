// Run: local Postgres lmtest (tests/e2e-pre.sql + supabase/*.sql), npm run build, LM_DIST=dist node tests/e2e-progress.cjs
// Checks the upload bubble with % and «Отменить» in a circle chat, the download bar, and the book reading steps.
const L = require('./e2e-lib.cjs');
const OUT = process.env.OUT || __dirname + '/shots/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5192';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });
async function signup(pg, name, email) {
  await pg.goto(BASE + '/');
  const f = pg.locator('.js-signup').first();
  await f.locator('input[name=name]').fill(name);
  await f.locator('input[name=email]').fill(email);
  await f.locator('button[type=submit]').click();
  await f.locator('input[name=code]').waitFor({ timeout: 5000 });
  await f.locator('input[name=code]').fill(L.CODE);
  await f.locator('button[type=submit]').click();
  await pg.waitForURL('**/app/**', { timeout: 8000 });
  await wait(2500);
}
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5192);
  const br = await L.chromium.launch();
  try {
    const A = await L.phone(br, 'A');
    await A.addLocatorHandler(A.locator('.cs-sheet'), () => consent(A));
    // Playwright holds routed requests whole, so the browser never reports upload steps here: play them for the screenshots
    await A.addInitScript(() => {
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function (b) {
        const tot = typeof b === 'string' ? b.length : 1; let k = 0;
        const t = setInterval(() => { k += 0.16; if (k >= 1) { clearInterval(t); return; } this.upload.dispatchEvent(new ProgressEvent('progress', { lengthComputable: true, loaded: Math.round(tot * k), total: tot })); }, 300);
        return send.call(this, b);
      };
    });
    await signup(A, 'Ильгиз', 'ilgiz@test.dev');
    // slow the file send down so the bubble can be seen
    await A.context().route(/lm_chat_file_send/, async (rt) => { await wait(Number(process.env.SLOW || 3000)); await rt.fallback(); });
    await consent(A);
    await A.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(1500);
    await shot(A, 'p0-circle');
    await A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }).click(); await wait(1000);
    await A.locator('.wa-fab').click(); await wait(400);
    await A.locator('.cf-menu button').first().click(); await wait(1000);
    const own = A.locator('[role=tab]', { hasText: 'Создать свой' }); if (await own.count()) { await own.click(); await wait(600); }
    await shot(A, 'p0b-new');
    await A.locator('button', { hasText: 'Братья' }).first().click();
    const t = A.locator('input[placeholder^="Например"]'); if (await t.count()) await t.fill('Семья');
    await A.locator('button', { hasText: 'Создать круг' }).click(); await wait(2500);
    if (!(await A.locator('.cc-in').count())) { const sg = A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }); if (await sg.count()) { await sg.click(); await wait(1200); } const r = A.locator('.wa-rows .wa-row'); if (await r.count()) { await r.first().click(); await wait(1500); } }
    const code = JSON.parse(await A.evaluate(() => localStorage.getItem('lm.cloud'))).circle;
    const B = await L.phone(br, 'B');
    await B.addLocatorHandler(B.locator('.cs-sheet'), () => consent(B));
    await signup(B, 'Rustam', 'rustam@test.dev');
    await B.goto(`${BASE}/app/?c=${code}&n=${encodeURIComponent('Братья')}&k=brothers`); await wait(2500);
    await B.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(1500);
    const jb = B.locator('button', { hasText: /Вступить|Присоединиться/ }); if (await jb.count()) { await jb.first().click(); await wait(2500); }
    say('members:', await L.q('select count(*)::int n from members where code = $1', [code]));
    await A.reload(); await wait(3000);
    await A.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(1500);
    for (let i = 0; i < 3 && !(await A.locator('.cc-in').count()); i++) {
      const sg = A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }); if (await sg.count()) { await sg.click(); await wait(1000); }
      const r = A.locator('.wa-rows .wa-row'); if (await r.count()) { await r.first().click(); await wait(1500); }
      const tb = A.locator('.cc-tabs button', { hasText: 'Чат' }); if (await tb.count()) { await tb.click(); await wait(800); }
    }
    await shot(A, 'p1-chat');
    const inp = A.locator('.cc-in input[type=file]');
    say('file input:', await inp.count());
    const big = Buffer.alloc(3.5 * 1024 * 1024, 7); Buffer.from('%PDF-1.4\n').copy(big);
    await inp.setInputFiles({ name: 'Расписание Рамадана.pdf', mimeType: 'application/pdf', buffer: big });
    await wait(300); await A.locator('.cc-send').click(); await wait(1900);
    say('bubble:', await A.locator('.cc-up').innerText().catch(() => '-'));
    await shot(A, 'p2-upload');
    await wait(3500);
    say('after:', await A.locator('.cc-up').count(), await A.locator('.cc-file').allInnerTexts(), 'note:', await A.locator('.cc-note').allInnerTexts());
    await shot(A, 'p2b-after');
    // «Отменить» is checked against a real slow server (Playwright routes cannot abort a request they hold).
    say('db files:', await L.q(`select m.file->>'name' n from chat_msgs m where m.kind='file'`));
    // download bar (open as another device: clear cache by reload)
    await A.reload(); await wait(3000);
    await consent(A);
    if (!(await A.locator('.cc-in').count())) { await A.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(1200); const sg = A.locator('.cf-seg [role=tab]', { hasText: 'Чаты' }); if (await sg.count()) { await sg.click(); await wait(1000); await A.locator('.wa-rows .wa-row').first().click(); await wait(1500); } }
    await A.context().route(/lm_chat_file$/, async (rt) => { await wait(2500); await rt.fallback(); });
    await A.locator('.cc-file').first().click(); await wait(800);
    await shot(A, 'p3-download');
    say('download card:', await A.locator('.cc-file').first().innerText());
    await wait(3000);
    // a photo: ring on the picture
    await A.locator('.cc-in input[type=file]').setInputFiles({ name: 'iftar.png', mimeType: 'image/png', buffer: await A.screenshot() });
    await wait(300); await A.locator('.cc-send').click();
    for (let i = 0; i < 14; i++) { await wait(400); if (i === 3) await shot(A, 'p4-photo'); say('t', i, await A.locator('.cc-up').innerText().then((x) => x.replace(/\n+/g, ' | ')).catch(() => '-'), await A.locator('.cc-up-ph').count()); }
    say('photo bubble:', await A.locator('.cc-up').innerText().catch(() => '-'));
    await wait(3500);
    // a book: steps and «страница N из M» (CPU slowed like a cheap phone)
    if (process.env.BOOK) {
      await A.goto(BASE + '/app/?go=books'); await wait(2500);
      const cdp = await A.context().newCDPSession(A); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 12 });
      const fin = A.locator('input[type=file][accept*="pdf"]').first();
      say('book input:', await fin.count());
      await fin.setInputFiles(process.env.BOOK);
      for (let i = 0; i < 12; i++) { await wait(700); const t = await A.locator('.bk-prog').innerText().catch(() => ''); if (/страниц/.test(t)) { say('book:', t.replace(/\n+/g, ' | ')); await shot(A, 'p5-book'); break; } }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
  } catch (e) { console.error('FAIL', e); }
  say('errors:', L.errors.filter((e) => !/lm_hit|lm_nikah|lm_course|courses/.test(e)).slice(0, 10));
  await br.close(); srv.close(); await L.db.end();
})();
