// «Сира» as an app (27.12.2026): the living map, the stop after an episode, questions, the deed, the plan, revelation, «Вместе» (supabase/sira-app.sql).
// Run: the database of tests/e2e-sira-nick.cjs with sira-app.sql and the real keys; npm run build;
// LM_DB=<it> LM_DIST=$PWD/dist node tests/e2e-sira-app.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs'), crypto = require('crypto');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/sira/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5251, BASE = `http://localhost:${PORT}`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const O = 'owner@test.dev', S = 'stranger@test.dev';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const as = (email) => ({ sub: L.uidOf(email), email, role: 'authenticated' });
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const P = [[1, 'Ильгиз', 'ilgiz'], [2, 'Рустам', 'rustam'], [3, 'Марат', 'marat'], [7, 'Чужой', 'chuzhoy']];
(async () => {
  await L.db.connect(); const q = L.q;
  await q('truncate users cascade'); await q('delete from lm_sira_access'); await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Owner', 'super', now())`, [O]);
  await q('delete from auth.users where email = $1', [O]); await q('insert into auth.users(id, email) values ($1, $2)', [L.uidOf(O), O]);
  for (const [n, name, nick] of P) await q(`insert into users(uid, nick, token_hash, name, gender, created) values ($1, $2, $3, $4, 'm', now() - interval '9 days')`, [uid(n), nick, crypto.createHash('sha256').update('t' + n).digest('hex'), name]);
  await q('update users set auth_id = $1 where uid = $2', [L.uidOf(O), uid(1)]); await q('update users set auth_id = $1 where uid = $2', [L.uidOf(S), uid(7)]);
  await q('insert into lm_sira_people(uid) values ($1), ($2)', [uid(2), uid(3)]);
  const call = async (email, sql) => {
    await q('begin'); await q(`set local role ${email ? 'authenticated' : 'anon'}`); await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? as(email) : { role: 'anon' })]);
    try { const r = await q(`select ${sql} r`); await q('commit'); return r[0].r; } catch (e) { await q('rollback'); return 'ERR ' + e.message; }
  };
  const prog = (n, d, t = 't' + n, mail = null) => call(mail, `lm_sira_prog('${uid(n)}', '${t}', '{${d}}')`);
  ok((await prog(7, '18')).ok === false && (await prog(7, '18', 't7', S)).ok === false && (await prog(2, '18', 'bad')).ok === false, 'a stranger and a wrong token: no');
  ok(/^ERR permission/.test(await call(null, '(select count(*) from lm_sira_done)')) && /^ERR permission/.test(await call(O, '(select count(*) from lm_sira_done)')), 'lm_sira_done is not readable directly');
  const a = await prog(3, '19,18,18,99,-4'); ok(a.ok && a.done.join() === '18,19' && a.people === null && a.host.name === 'Ильгиз' && a.host.n === 0, 'a guest: his episodes, the owner beside him, nobody else');
  ok((await prog(3, '')).done.join() === '18,19', 'another device gets the same path');
  const w = await prog(1, '20', 't1', O); ok(w.done.join() === '20' && w.host === null && w.people.map((x) => `${x.name}${x.n}`).join() === 'Марат2,Рустам0', 'the owner sees the people he invited'); await q('delete from lm_sira_done where uid = $1', [uid(1)]);

  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/sira(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const open = async (n, email, size) => {
    const p = await L.phone(br, 'p' + n); if (size) await p.setViewportSize(size); p.setDefaultTimeout(20000); await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.route(/everyayah\.com/, (r) => { (p.ayat ??= []).push(r.request().url().split('/').pop()); return r.abort(); });
    await p.addInitScript(([tok, u, me]) => {
      if (window.top !== window || localStorage.getItem('lm.cloud')) return;
      if (u) { localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 36e5, user: u })); localStorage.setItem('lm.claimed2', u.id); }
      localStorage.setItem('lm.cloud', JSON.stringify(me));
    }, [email ? `h.${b64(as(email))}.s` : '', email && { id: L.uidOf(email), email }, { uid: uid(n), token: 't' + n, name: '', circles: [] }]);
    await p.goto(BASE + '/sira'); return p;
  };
  const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });
  const mapOk = (p, s = '.sra-map') => p.locator(`${s}[data-st=ok]`).waitFor({ timeout: 45000 });
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const tab = (p, t) => p.locator('.sra-nav button', { hasText: t }).click();
  const part = process.env.LM_PART || '';
  try {
    if (part !== '2') {
      const p = await open(2); await mapOk(p); await p.waitForTimeout(1200); await shot(p, 'a0-first');
      ok((await p.locator('.sra-card h2').textContent()) === 'Аравия до ислама' && await p.locator('.sra-prog', { hasText: '1–15 и 18–23' }).count() === 1, 'the path starts from episode 1, two groups are open');
      await p.evaluate(() => localStorage.setItem('lm.sira.done', '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]')); await p.reload(); await mapOk(p); await p.waitForTimeout(1200); await shot(p, 'a1-map');
      ok(await p.evaluate(() => document.querySelector('link[rel=manifest]').getAttribute('href')) === '/sira.webmanifest', 'its own icon and name when installed');
      await p.locator('.sra-pin', { hasText: 'Мекка' }).click(); await p.locator('.sra-card h2', { hasText: 'Мекка' }).waitFor(); await p.waitForTimeout(700); await shot(p, 'a2-place');
      await p.locator('.sra-cx').click();
      await p.locator('.sra-card .sra-b').click(); const f = p.frameLocator('.sira-play iframe'); await f.locator('#go').waitFor({ timeout: 45000 });
      await p.goBack(); await p.locator('.sira-play').waitFor({ state: 'detached' }); ok(new URL(p.url()).pathname === '/sira', '«Назад» closes the episode, not the app');
      await p.locator('.sra-card .sra-b').click(); await f.locator('#go').waitFor({ timeout: 45000 });
      await p.frames().find((x) => x.url().startsWith('blob:')).evaluate(() => parent.postMessage('sira-end', '*'));
      await p.locator('.sra-stop').waitFor(); await p.waitForTimeout(500); await shot(p, 'a3-stop');
      await p.locator('.sra-voice').click(); await p.waitForTimeout(400); ok(p.ayat?.[0] === '008030.mp3', 'the reciter reads the ayah 8:30');
      await p.locator('.sra-stop > section > .sra-b').click(); await mapOk(p, '.sra-qmap'); await p.waitForTimeout(500); await shot(p, 'a4-question');
      await p.locator('.sra-pin', { hasText: 'Савр' }).click(); await p.locator('.sra-ok', { hasText: 'Верно' }).waitFor(); await p.waitForTimeout(300); await shot(p, 'a5-right');
      await p.locator('.sra-quiz > .sra-b').click(); await p.locator('.sra-opts button', { hasText: 'Четыре дня' }).click(); await p.locator('.sra-ok.sra-no').waitFor(); await shot(p, 'a6-wrong'); ok(await p.locator('text=вернётся завтра').count() === 1, 'a mistake comes back tomorrow');
      await p.locator('.sra-quiz > .sra-b').click(); await p.locator('.sra-take').waitFor(); await p.locator('.sra-act .sra-b').click(); for (let i = 0; i < 11; i++) await p.locator('.sra-take .sra-row').click();
      ok((await p.locator('.sra-row strong').textContent()) === '10/10', 'ten salawat'); await shot(p, 'a7-take');
      await p.locator('.sra-full .sra-x').click(); await p.locator('.sra-chip', { hasText: 'Дело на сегодня' }).waitFor(); await mapOk(p); await p.waitForTimeout(500); await shot(p, 'a8-map2');
      await p.locator('.sra-chip button').click(); ok(await p.locator('.sra-chip').count() === 0, 'the deed is done');
      ok((await p.locator('.sra-card h2').textContent()) === 'Пещера Савр', 'the next episode waits on the map');
      ok((await q('select eps from lm_sira_done where uid = $1', [uid(2)]))[0].eps.join() === '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,18', 'the finished episode is kept with the profile');
      await p.evaluate(() => { const m = JSON.parse(localStorage['lm.sira.q']); for (const k in m) m[k].due = 0; localStorage['lm.sira.q'] = JSON.stringify(m); }); await p.reload();
      await p.locator('.sra-chip', { hasText: '2 вопроса' }).click(); await p.locator('.sra-quiz').waitFor(); ok(true, 'the questions come back'); await p.goBack();
      await p.context().close();
    }
    if (part !== '1') {
      const p = await open(3); await tab(p, 'Путь'); await p.locator('.sra-part.now li button').first().waitFor(); await shot(p, 'b1-path'); ok(await p.locator('.sra-part li').count() === 40 && await p.locator('.sra-part li button').count() === 21, '40 episodes, 21 are open');
      ok(await p.locator('.sra-part em').count() === 2, 'the path of another device is here'); ok(await wide(p) <= 0, 'nothing is wider than the phone');
      await p.locator('.sra-part.now li button', { hasText: 'Дорога в Медину' }).click(); await p.locator('.sra-sheet').waitFor(); await p.waitForTimeout(400); await shot(p, 'b2-episode');
      ok(await p.locator('.sra-row', { hasText: 'Аят' }).isDisabled(), 'the questions open after the episode'); await p.locator('.sra-row', { hasText: 'Читать' }).click(); await p.locator('.sra-read p').first().waitFor(); await shot(p, 'b3-read');
      await p.keyboard.press('Escape'); await p.locator('.sra-full').waitFor({ state: 'detached' });
      // episode 15 is the last of its group: its stop and what comes after it
      await p.locator('.sra-part.now li button', { hasText: 'Таиф' }).click(); await p.locator('.sra-row', { hasText: 'Читать' }).click(); await p.locator('.sra-read > .sra-b').click();
      await p.locator('.sra-stop').waitFor(); await p.waitForTimeout(400); await shot(p, 'b3a-stop15'); await p.locator('.sra-stop > section > .sra-b').click();
      for (const w of ['Что надеется на их', 'Аль-Мутима ибн Ади']) { await p.locator('.sra-opts button', { hasText: w }).click(); await p.locator('.sra-ok', { hasText: 'Верно' }).waitFor(); await p.locator('.sra-quiz > .sra-b').click(); }
      await p.locator('.sra-soon', { hasText: 'Исра и Мирадж' }).waitFor(); ok(await p.locator('.sra-take .sra-b', { hasText: 'Пока: серия 18. Ночь ухода' }).count() === 1, 'episode 16 is being prepared, the next open one is offered'); await shot(p, 'b3b-take15'); await p.locator('.sra-full .sra-x').click(); p.ayat = [];
      await tab(p, 'Откровения'); await shot(p, 'b4-revelation'); await p.locator('.sra-su button').first().click(); await p.waitForTimeout(300); ok(p.ayat?.[0] === '105001.mp3', 'a passage is read from its first ayah');
      await tab(p, 'Вместе'); await p.locator('.sra-men li', { hasText: 'Ильгиз' }).waitFor(); await shot(p, 'b5-together'); ok(await p.locator('.sira-guests').count() === 0 && await p.locator('.sra-men li').count() === 2, 'a guest sees only the owner and himself'); await p.context().close();
      const o = await open(1, O); await tab(o, 'Вместе'); await o.locator('.sra-men li', { hasText: 'Марат' }).waitFor(); await o.locator('.sira-people li').first().waitFor(); await o.screenshot({ path: `${OUT}b6-owner.png`, fullPage: true }); ok(await o.locator('.sra-men li').count() === 3 && await wide(o) <= 0, 'the owner sees who has gone how far, and the access by nick'); await o.context().close();
      const d = await open(1, O, { width: 1360, height: 820 }); await mapOk(d); await d.waitForTimeout(1000); await shot(d, 'c1-desktop'); await tab(d, 'Путь'); await d.waitForTimeout(400); await shot(d, 'c2-desktop-path'); await d.context().close();
      const x = await open(7, S); await x.locator('text=доступ пока не открыт').waitFor(); ok(await x.locator('.sra').count() === 0, 'a stranger does not enter');
    }
  } catch (e) { ok(false, e.message.slice(0, 900)); const pg = br.contexts().at(-1)?.pages()[0]; if (pg) await shot(pg, 'fail').catch(() => {}); }
  const bad = L.errors.filter((e) => !/permission denied|ERR_FAILED/.test(e)); ok(bad.length === 0, 'no errors on the page ' + bad.slice(0, 5).join(' | '));
  await br.close(); srv.close(); await L.db.end(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
