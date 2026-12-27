// A nick is open to everyone until its owner closes it (27.12.2026, Ильгиз): saving the profile on a phone that remembers an old
// «только сёстры» must not bring it back, and a first nick taken in the profile is found by a brother at once.
// Run: the same base as e2e-nick.cjs in another database (LM_DB), npm run build; LM_DIST=dist node tests/e2e-nick-open.cjs
const L = require('./e2e-lib.cjs');
const PORT = 5211, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const row = async (uid) => (await L.q('select nick, name, gender, sisters_only, findable, invite_from, show_photo from users where uid = $1', [uid]))[0];

(async () => {
  await L.db.connect(); await L.db.query('delete from users');
  const srv = L.server(PORT), br = await L.chromium.launch();
  const make = async (name) => (await L.q(`insert into users(name, token_hash) values ($1, encode(extensions.digest('t' || $1, 'sha256'), 'hex')) returning uid`, [name]))[0].uid;
  const find = async (uid, name, q) => (await L.q(`select lm_find_many($1, $2, $3) r`, [uid, 't' + name, q]))[0].r;
  const bro = await make('Bro'); await L.q(`update users set gender = 'm' where uid = $1`, [bro]);
  /** The profile screen of an existing person; `cache` = what this phone remembers. */
  const open = async (name, uid, cache, dead) => {
    const pg = await L.phone(br, name);
    await pg.route('**/api/**', (r) => r.fulfill({ status: 204 }));
    if (dead) await pg.context().route(/rpc\/lm_profile$/, (r) => r.abort());
    await pg.goto(BASE + '/app/'); await wait(500);
    await pg.evaluate((x) => {
      const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
      s.settings = { ...(s.settings || {}), name: x.name, me: 'f', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me' };
      localStorage.setItem('qadam.v1', JSON.stringify(s)); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.ai.hint', '1');
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem(x.key, JSON.stringify({ uid: x.uid, token: 't' + x.name, name: x.name, circles: [] }));
      if (x.cache) localStorage.setItem('lm.profile', JSON.stringify(x.cache));
    }, { name, uid, cache, key: KEY });
    await pg.goto(BASE + '/app/?go=me'); await wait(1500);
    await pg.locator('.pf-btns button', { hasText: 'Изменить' }).click();
    await pg.locator('.nk-grp').first().waitFor({ timeout: 9000 }); await wait(800);
    return pg;
  };
  const save = async (pg) => { await pg.locator('.nk-save').last().click(); await wait(1500); };
  const closed = (pg) => pg.locator('.nk-r', { hasText: 'Приглашения только от сестёр' }).locator('input');
  // «Приватность» is its own page: a switch there is saved at once.
  const toggle = async (pg) => { await pg.locator('.page > .pro-back').click(); await pg.locator('.menu-row', { hasText: 'Кто меня видит' }).click(); await closed(pg).waitFor({ state: 'attached' }); await closed(pg).evaluate((e) => e.click()); await wait(1500); };
  const KEY = require('fs').readFileSync(__dirname + '/../src/cloud.ts', 'utf8').match(/const LS = '([^']+)'/)[1];
  const runs = {
    async stale() {
      const u = await make('Zaira'); await L.q(`update users set nick = 'zaira_t', gender = 'f' where uid = $1`, [u]);
      const pg = await open('Zaira', u, { name: 'Zaira', nick: 'zaira_t', gender: 'f', sisters_only: true, findable: false, avatar: { k: 'initials' } }, true);
      await pg.locator('.nk input[maxlength="80"]').fill('Almere'); await save(pg);
      const r = await row(u); ok(r.sisters_only === false && r.findable === true, 'an old «только сёстры» in the phone does not come back with a save');
      ok((await find(bro, 'Bro', 'zaira')).length === 1, 'a brother finds her');
    },
    async first() {
      const u = await make('Amina'); await L.q(`update users set gender = 'f', sisters_only = true, findable = false where uid = $1`, [u]);
      const pg = await open('Amina', u, null, false);
      await pg.locator('.nk input[maxlength="21"], .nk .nk-nick input, .nk input[autocapitalize="none"]').first().fill('amina_t'); await wait(1200); await save(pg);
      const r = await row(u); ok(r.nick === 'amina_t' && r.sisters_only === false && r.findable === true, 'a first nick is open to everyone');
      ok((await find(bro, 'Bro', 'amin')).length === 1, 'a brother finds it by the first letters');
      await toggle(pg);
      ok((await row(u)).sisters_only === true && (await find(bro, 'Bro', 'amin')).length === 0, 'she closes it herself: closed');
      await pg.locator('.page > .pro-back').click(); await pg.locator('.pf-btns button', { hasText: 'Изменить' }).click(); await wait(1200);
      await pg.locator('.nk input[maxlength="80"]').fill('Utrecht'); await save(pg);
      ok((await row(u)).sisters_only === true, 'her own choice survives the next save');
      await toggle(pg);
      ok((await row(u)).sisters_only === false, 'and she opens it again');
    },
  };
  await Promise.all(Object.entries(runs).map(async ([k, f]) => { try { await f(); } catch (e) { bad++; console.log('✗ FAIL', k, e.message.split('\n').slice(0, 4).join(' ')); } }));
  await br.close(); srv.close(); await L.db.end();
  console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})();
