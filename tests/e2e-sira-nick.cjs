// «Сира» by nick (27.12.2026, supabase/sira-nick.sql): the owner picks a nick, the person gets a message in «Личные» with a button
// and enters with no sign-in. Rules: strangers cannot invite, a blocked person is not found, closed «Личные» are not written to.
// Run: a database with e2e-pre.sql, schema, nicks, claim-fix, nick-search, push, chat, chat-files, open-circles, posts, nikah, chat-reads,
// circle-kick, intents, profile-path, seek, dm, dm-two-only, admin, team, sira, sira-nick; npm run build;
// LM_DB=<it> LM_DIST=$PWD/dist node tests/e2e-sira-nick.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs'), crypto = require('crypto');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/sira/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5249, BASE = `http://localhost:${PORT}`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const O = 'owner@test.dev', S = 'stranger@test.dev';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const as = (email) => ({ sub: L.uidOf(email), email, role: 'authenticated' });
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
// 1 owner, 2 the guest, 3 closed «Личные», 4 blocked the owner, 5 hidden from the search, 6 a sister, 7 a stranger
const P = [[1, 'Ильгиз', 'ilgiz', 'm'], [2, 'Рустам', 'rustam', 'm'], [3, 'Рушан', 'rushan', 'm'], [4, 'Руслан', 'ruslan', 'm'], [5, 'Рузиль', 'ruzil', 'm'], [6, 'Румия', 'rumiya', 'f'], [7, 'Чужой', 'chuzhoy', 'm']];
(async () => {
  await L.db.connect(); const q = L.q;
  await q('truncate users cascade'); await q('truncate circles cascade'); await q('delete from lm_sira_access'); await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Owner', 'super', now())`, [O]);
  for (const [n, name, nick, g] of P) await q(`insert into users(uid, nick, token_hash, name, gender, created) values ($1, $2, $3, $4, $5, now() - interval '9 days')`, [uid(n), nick, crypto.createHash('sha256').update('t' + n).digest('hex'), name, g]);
  await q('update users set auth_id = $1 where uid = $2', [L.uidOf(O), uid(1)]); await q('update users set auth_id = $1 where uid = $2', [L.uidOf(S), uid(7)]);
  await q(`update users set ask_from = 'none' where uid = $1`, [uid(3)]); await q(`update users set findable = false where uid = $1`, [uid(5)]);
  await q('insert into blocks(uid, other) values ($1, $2)', [uid(4), uid(1)]);
  const call = async (email, sql) => {
    await q('begin'); await q(`set local role ${email ? 'authenticated' : 'anon'}`);
    await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? as(email) : { role: 'anon' })]);
    try { const r = await q(`select ${sql} r`); await q('commit'); return r[0].r; } catch (e) { await q('rollback'); return 'ERR ' + e.message; }
  };
  const enter = (n, t = 't' + n) => call(null, `lm_sira_open('${uid(n)}', '${t}')`);
  ok(/^ERR permission/.test(await call(null, `lm_sira_invite('${uid(2)}')`)) && (await call(S, `lm_sira_invite('${uid(7)}')`)).r === 'no', 'a guest and a stranger cannot invite');
  ok((await call(S, `lm_sira_find('ru')`)).length === 0 && await call(S, 'lm_sira_people()') === null && await call(S, `lm_sira_drop('${uid(2)}')`) === 'no', 'a stranger cannot search, see or change the list');
  for (const w of [O, null]) ok(/^ERR permission/.test(await call(w, '(select count(*) from lm_sira_people)')), `lm_sira_people is not readable directly (${w || 'guest'})`);
  ok((await enter(2)).ok === false && !(await enter(2)).keys, 'before the invitation: no, and no keys');
  ok((await call(O, `lm_sira_find('ru')`)).map((x) => x.nick).sort().join() === 'rumiya,rushan,rustam', 'the search hides those who blocked the owner or hid themselves');
  const cl = await call(O, `lm_sira_invite('${uid(3)}')`); ok(cl.r === 'ok' && cl.sent === false && (await q('select count(*)::int c from chat_msgs'))[0].c === 0, 'closed «Личные»: the access is open, nothing is written');
  ok((await call(O, `lm_sira_invite('${uid(4)}')`)).r === 'who', 'the one who blocked the owner is not added');
  ok((await call(O, `lm_sira_invite('${uid(6)}')`)).sent === true, 'a sister gets the invitation');
  await q('update users set dm_bro = false where uid = $1', [uid(6)]); await q('delete from circles'); await q('delete from dms'); await q('delete from lm_sira_people');
  ok((await call(O, `lm_sira_invite('${uid(6)}')`)).sent === false, 'a sister who closed messages from brothers is not written to');
  await q('delete from lm_sira_people');

  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/sira(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch();
  const open = async (n, email, url, size) => {
    const p = await L.phone(br, 'p' + n); if (size) await p.setViewportSize(size); p.setDefaultTimeout(15000);
    await p.addInitScript(([tok, u, me]) => {
      if (window.top !== window || localStorage.getItem('lm.onb')) return;
      if (u) { localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: Date.now() + 36e5, user: u })); localStorage.setItem('lm.claimed2', u.id); }
      localStorage.setItem('lm.cloud', JSON.stringify(me));
      localStorage.setItem('qadam.v1', JSON.stringify({ v: 1, joinedAt: '2026-11-01', habits: [], logs: {}, prayers: {}, settings: { name: me.name, me: 'm', city: 'Амстердам', lat: 52.37, lon: 4.9, onboarded: true } }));
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.onb', 'done');
    }, [email ? `h.${b64(as(email))}.s` : '', email && { id: L.uidOf(email), email }, { uid: uid(n), token: 't' + n, name: P[n - 1][1], circles: [] }]);
    await p.goto(BASE + url); return p;
  };
  const shot = (p, n) => p.screenshot({ path: `${OUT}${n}.png` });
  try {
    let g = await open(2, null, '/sira'); await g.locator('text=Раздел пока закрыт').waitFor(); ok(true, 'the guest before: closed'); await g.context().close();
    const o = await open(1, O, '/sira'); await o.locator('.sra-nav button', { hasText: 'Вместе' }).click(); await o.locator('.sira-nick input').fill('@Rus'); await o.locator('.sira-hits li').first().waitFor();
    await o.locator('.sira-nick').scrollIntoViewIfNeeded(); await o.evaluate(() => document.querySelector('.sira-guests').scrollIntoView()); await shot(o, 'n1-search');
    await o.locator('.sira-hits button', { hasText: '@rustam' }).click(); await o.locator('text=приглашение уже в личных сообщениях').waitFor(); await o.locator('.sira-people li').waitFor(); await shot(o, 'n2-sent');
    ok(await o.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'the phone: nothing is wider than the screen');
    const m = (await q(`select m.*, d.a, d.b from chat_msgs m join dms d on d.code = m.code`)); ok(m.length === 1 && m[0].uid === uid(1) && m[0].b === uid(2), 'one message, from the owner to the person');
    g = await open(2, null, `/app/?chat=${m[0].code}`); await g.addStyleTag({ content: '.ai-nudge{display:none!important}' });
    await g.locator('.cc-sira').waitFor(); await g.waitForTimeout(700); await shot(g, 'n3-message');
    await g.locator('.cc-sira').click(); await g.locator('.sra-card').waitFor(); ok(new URL(g.url()).pathname === '/sira' && await g.locator('.sira-guests').count() === 0, 'one tap on the message and the person is inside, with no sign-in'); await shot(g, 'n4-inside');
    await g.goto(BASE + '/app/?go=services'); await g.locator('section[data-cat="study"] .link-btn').click(); await g.locator('.svs-list').waitFor(); ok(await g.locator('.svs-row', { has: g.locator('b', { hasText: /^Сира$/ }) }).count() === 1, 'and the tile is in their «Сервисы»');
    await g.goto(BASE + '/app/'); await g.locator('nav.nav button', { hasText: 'Круг' }).click(); await g.locator('button', { hasText: 'Личные' }).first().click(); await g.locator('text=Ильгиз').first().waitFor(); await g.waitForTimeout(500); await shot(g, 'n5-list'); ok(true, 'the chat is in «Личные»');
    ok((await call(O, 'lm_sira_people()'))[0].seen !== null, 'the owner sees the visit');
    ok((await enter(2, 'wrong')).ok === false, 'a wrong token opens nothing');
    const d = await open(1, O, '/sira', { width: 1360, height: 860 }); await d.locator('.sra-nav button', { hasText: 'Вместе' }).click(); await d.locator('.sira-people li').waitFor(); await d.locator('.sira-nick input').fill('ru'); await d.locator('.sira-hits li').first().waitFor(); await d.evaluate(() => document.querySelector('.sira-guests').scrollIntoView()); await shot(d, 'n6-desktop');
    await d.locator('.sira-people button', { hasText: 'Закрыть доступ' }).click(); await d.locator('button', { hasText: 'Точно закрыть?' }).click(); await d.locator('text=Доступ для @rustam закрыт').waitFor();
    ok((await enter(2)).ok === false, 'closed: the person is out at once');
  } catch (e) { ok(false, e.message); }
  const bad = L.errors.filter((e) => !/permission denied|open-meteo/.test(e)); ok(bad.length === 0, 'no errors on the page ' + bad.slice(0, 5).join(' | '));
  await br.close(); srv.close(); await L.db.end(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
