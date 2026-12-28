// «Никах: проверка 18+»: the consent, the live camera, the results, a call, «Штаб» of the owner and of the team.
// Run: a base with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-nikah-age.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/nikah-age/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5241, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
(async () => {
  await L.db.connect();
  const { Client } = require('pg'); const mine = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' }); await mine.connect();
  const q = async (s, a) => (await mine.query(s, a)).rows; const one = async (s, a) => Object.values((await q(s, a))[0])[0];
  for (const t of ['lm_team', 'mh_items']) await q(`delete from ${t}`); await q('truncate users cascade');
  await q("insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'");
  await q(`update mh_cfg set cfg = '{"hired":true}' where id = 1`);
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', '{"nikahdesk":"do"}', now(), now() + interval '90 days')`, [K]);
  const prof = async (name, g, age) => {
    const r = await one('select lm_register($1)', [name]); await q('update users set gender = $2 where uid = $1', [r.uid, g]);
    await q(`insert into nikah_profiles(uid, gender, data, about, open, active, self_wali, lat, lng, consent) values ($1, $2, $3, 'Люблю тихие вечера.', true, true, $4, 52, 5, now())`, [r.uid, g, JSON.stringify({ name, age, country: 'nl', city: 'Утрехт', prayer: 'five' }), g === 'f']);
    await q(`update nikah_profiles set mh_ok = true, mh_ok_at = now() where uid = $1`, [r.uid]); return { ...r, name };
  };
  const T = await prof('Тимур', 'm', '34'), A = await prof('Амина', 'f', '20');
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const auth = async (pg, email) => {
    const id = L.uidOf(email); const now = Math.floor(Date.now() / 1000);
    await q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [id, email]);
    const tok = `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, email]);
    pg.next = 'ok'; pg.sent = [];
    // stands for api/_nkage.js: the same two calls to the base, the answer of the model is chosen by the test
    await pg.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}'); if (b.op !== 'nkage') return rt.fulfill({ contentType: 'application/json', body: '{}' });
      pg.sent.push(b);
      if (b.try) return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ res: ['ok', ''], saw: { face: 'good', live: 'yes', same: 'yes', task1: true, task2: true, age_low: 33, age: 38, age_high: 43 } }) });
      const t = await one(`select lm_nikah_age_take($1, $2, 'S')`, [b.me.uid, b.me.token]); if (t.error) return rt.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify(t) });
      return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(await one(`select lm_nikah_age_put($1, $2, 'S', $3, 'young')`, [b.me.uid, b.me.token, pg.next])) });
    });
    pg.setDefaultTimeout(9000);
  };
  const hq = async (email, url, size) => { const pg = await L.phone(br, email.slice(0, 6)); await pg.setViewportSize(size); await auth(pg, email); await pg.addInitScript(() => localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }))); await pg.goto(BASE + url); return pg; };
  const person = async (u, noCam) => {
    const pg = await L.phone(br, u.name); await auth(pg, `${u.uid.slice(0, 8)}@test.dev`);
    if (noCam) await pg.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
    await pg.addInitScript((c) => { localStorage.setItem('lm.cloud', JSON.stringify(c)); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); }, { uid: u.uid, token: u.token, name: u.name, circles: [] });
    return pg;
  };
  const nikah = async (pg) => { await pg.goto(BASE + '/app/?go=nikah'); await pg.locator('.nk-app .la-top').waitFor(); await wait(1200); for (const t of ['Пропустить', 'Не сейчас', 'Позже', 'Понятно']) { const b = pg.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); } };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the screen (${o})`); };
  const shot = (pg, n, full = false) => pg.screenshot({ path: `${OUT}${n}.png`, fullPage: full });
  try {
    const b = await person(T); await nikah(b); ok(await b.locator('.nka-card').count() === 0, 'switched off: people see nothing new');

    // the owner switches it on
    const o = await hq(O, '/hq', { width: 1200, height: 900 }); await o.locator('.hqx-tabs, .hqx-gate').first().waitFor(); await wait(900); await o.goto(BASE + '/app/?go=muhtasib_nk'); await o.locator('.mh-nk-tabs button', { hasText: 'Возраст' }).click(); await o.locator('text=Проверка выключена').waitFor(); await wait(300); await shot(o, 'o1-rules', true);
    await o.locator('button', { hasText: 'Сделать пробу' }).click(); await o.locator('.nka-cam').waitFor(); await o.locator('.nkag-try').waitFor({ timeout: 20000 }); ok(/На вид 38/.test(await o.locator('.nkag-try').innerText()) && o.sent[0].shots.length === 3, '«Проба на себе»');
    await o.locator('button', { hasText: 'Включить для новых' }).click(); await o.locator('text=Проверка включена').waitFor(); ok(true, 'switched on');

    await nikah(b); ok(await b.locator('.nka-card').count() === 0, 'whoever had a profile before sees nothing');

    // a brother with a new profile: consent, camera, ok
    await q('update nikah_age set due = null where uid = $1', [T.uid]); await q('delete from mh_notices');
    await nikah(b); await b.locator('.nka-card').waitFor(); await wait(300); await shot(b, 'b1-today');
    await b.locator('.nka-card button').click(); ok(await b.locator('button', { hasText: 'Сделать селфи' }).isDisabled(), 'no selfie without the consent'); await wait(300); await shot(b, 'b2-ask', true); await wide(b, 'the consent');
    b.next = 'bad'; await b.locator('.nka-agree input').check(); await b.locator('button', { hasText: 'Сделать селфи' }).click(); await b.locator('.nka-oval svg').waitFor(); await wait(4300); await shot(b, 'b3-cam');
    await b.locator('text=Лицо плохо видно').waitFor({ timeout: 15000 }); ok(/Осталось попыток: 2/.test(await b.locator('.nka').innerText()), 'a bad picture: 2 tries left'); await shot(b, 'b4-bad');
    ok(b.sent[0].shots.length === 3 && b.sent[0].shots.every((s) => s.length > 1000 && !s.startsWith('data:')) && !b.sent[0].tasks, 'three pictures go, the tasks stay on the server');
    b.next = 'ok'; await b.locator('button', { hasText: 'Снять ещё раз' }).click(); await b.locator('text=Возраст подтверждён').waitFor({ timeout: 25000 }); await wait(200); await shot(b, 'b5-ok');
    await b.locator('button', { hasText: 'Оставить как есть' }).click(); await b.locator('.la-nav button', { hasText: 'Мой никах' }).click(); await b.locator('text=Возраст 18+ ✓').waitFor(); ok(await b.locator('.nka-card').count() === 0, 'the card is gone, the mark is there');

    // a sister: no camera, then a call
    await q('update nikah_age set due = null where uid = $1', [A.uid]);
    const s = await person(A, true); await nikah(s); await s.locator('.nka-card button').click(); await s.locator('.nka-shield').waitFor(); await wait(300); await shot(s, 's1-ask', true); await wide(s, 'the consent of a sister');
    await s.locator('.nka-agree input').check(); await s.locator('button', { hasText: 'Сделать селфи' }).click(); await s.locator('text=Нет доступа к камере').waitFor(); await shot(s, 's2-denied');
    await s.locator('button', { hasText: 'Проверить иначе' }).click(); await s.locator('.nka-slots button').first().click(); await s.locator('.nka-f input').fill('@amina_test'); await wait(200); await shot(s, 's3-call', true); await wide(s, 'the call');
    await s.locator('button', { hasText: 'Записаться на звонок' }).click(); await s.locator('.nka-big', { hasText: 'Записали' }).waitFor(); await s.locator('button', { hasText: 'Готово' }).click(); await s.locator('.nka-card', { hasText: 'Звонок:' }).waitFor(); await shot(s, 's4-booked');

    // Карина calls, the owner decides
    const k = await hq(K, '/hq?v=nikah', { width: 390, height: 844 }); await k.locator('.dsk-seg button', { hasText: 'Возраст' }).click(); await k.locator('.nkag-case').waitFor(); await wait(300);
    const kt = await k.locator('.nkag').innerText(); ok(/@amina_test/.test(kt) && !/Амина|Порог/.test(kt), 'Карина sees the time and the contact, no name, no rules'); await shot(k, 'k1-call', true); await wide(k, 'Карина on a phone');
    await k.locator('button', { hasText: 'Документ видела, 18 есть' }).click(); await k.locator('text=Сейчас никто не ждёт').waitFor();
    await o.goto(BASE + '/hq'); const c = o.locator('.nkag-case'); await c.first().waitFor({ timeout: 15000 }); ok(/документ видела, 18 есть/.test(await c.innerText()) && !/@amina/.test(await c.innerText()), '«Решить»: her word, no contact'); await c.scrollIntoViewIfNeeded(); await shot(o, 'o2-decide');
    await c.locator('button', { hasText: 'Есть 18, одобрить' }).click(); await c.waitFor({ state: 'detached' });
    ok(await one('select ok from nikah_age where uid = $1', [A.uid]) === true, 'approved');
    await nikah(b); await b.locator('.la-nav button', { hasText: 'Анкеты' }).click(); await b.locator('.nko-bdg em', { hasText: '18+ ✓' }).first().waitFor(); ok(true, 'the badge on her card'); await shot(b, 'b6-cards');
  } catch (e) { fails++; console.log('  ✗', e.message.slice(0, 900)); }
  const bad = L.errors.filter((e) => !/rpc (lm_|_)\w+: .*does not exist/.test(e)); if (bad.length) { console.log('page errors:', [...new Set(bad)].slice(0, 8)); }
  await q("update mh_cfg set cfg = cfg - 'nk_age'"); // the next test must not find the check switched on
  await br.close(); srv.close(); await L.db.end(); await mine.end();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})();
