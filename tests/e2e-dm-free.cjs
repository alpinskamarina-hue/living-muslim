// Everyone with a nick writes to everyone (27.12.2026, supabase/dm-free.sql): a brother finds a sister by nick with no common
// circle, writes at once, she answers and both may call; another sister leaves only sisters with one tap.
// Run: local Postgres (LM_DB) with nick-search, dm, seek, location, dm-calls, calls-open and dm-free .sql, npm run build,
// then LM_DIST=dist node tests/e2e-dm-free.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (s, a) => (await su.query(s, a)).rows;
const PORT = 5217, BASE = `http://localhost:${PORT}`;
const OUT = process.env.LM_SHOTS || __dirname + '/shots/'; fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const KEY = fs.readFileSync(__dirname + '/../src/cloud.ts', 'utf8').match(/const LS = '([^']+)'/)[1];

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  const make = async (name, nick, g) => (await Q(`insert into users(name, nick, gender, token_hash) values ($1, $2, $3, encode(extensions.digest('t' || $2, 'sha256'), 'hex')) returning uid`, [name, nick, g]))[0].uid;
  const bro = await make('Ильгиз', 'ilgiz_t', 'm'), sis = await make('Заира', 'zaira_t', 'f'), sis2 = await make('Амина', 'amina_t', 'f');
  const srv = L.server(PORT), br = await L.chromium.launch();
  const open = async (uid, name, nick, g, go) => {
    const pg = await L.phone(br, nick); pg.setDefaultTimeout(9000);
    await pg.route('**/api/**', (r) => r.fulfill({ status: 204 }));
    await pg.goto(BASE + '/app/'); await wait(500);
    await pg.evaluate((x) => {
      const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
      s.settings = { ...(s.settings || {}), name: x.name, me: x.g, place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me' };
      localStorage.setItem('qadam.v1', JSON.stringify(s)); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.ai.hint', '1');
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem(x.KEY, JSON.stringify({ uid: x.uid, token: 't' + x.nick, name: x.name, circles: [] }));
      localStorage.setItem('lm.profile', JSON.stringify({ name: x.name, nick: x.nick, gender: x.g, findable: true, sisters_only: false }));
    }, { uid, name, nick, g, KEY });
    await pg.goto(BASE + '/app/' + (go || '')); await wait(3000);
    return pg;
  };
  const person = async (pg, uid) => { await pg.evaluate((u) => window.dispatchEvent(new CustomEvent('lm-person', { detail: { uid: u } })), uid); await pg.locator('.pp-hd').waitFor(); await wait(1200); };
  const type = async (pg, t) => { const b = pg.locator('.cc-compose textarea, .cc-compose input[type=text]').first(); await b.fill(t); await b.press('Enter'); await wait(1800); };
  const texts = async (a, b) => (await Q(`select m.body from chat_msgs m join dms d on d.code = m.code where (d.a, d.b) in (($1, $2), ($2, $1)) and m.kind = 'text' order by m.id`, [a, b])).map((x) => x.body);
  const chat = async (a, b) => (await Q(`select code from dms where (a, b) in (($1, $2), ($2, $1))`, [a, b]))[0]?.code;
  try {
    const A = await open(bro, 'Ильгиз', 'ilgiz_t', 'm');
    for (const [u, m] of [[sis, 'Ассаляму алейкум, Заира!'], [sis2, 'Ассаляму алейкум, Амина!']]) {
      await person(A, u);
      const b = A.locator('.pp-btns button', { hasText: 'Написать' });
      ok(await b.count() === 1 && !(await b.innerText()).includes('по делу'), 'a sister with no common circle: «Написать»');
      ok(await A.locator('.pp-lock').count() === 0, 'and no lock line');
      if (u === sis) await A.screenshot({ path: OUT + 'free-1-person.png' });
      await b.click(); await A.locator('.dm-head').waitFor(); await wait(1500);
      await type(A, m);
      ok((await texts(bro, u)).join() === m, 'his message is there at once, without a request');
      if (u === sis) await A.screenshot({ path: OUT + 'free-2-chat.png' });
    }
    const S = await open(sis, 'Заира', 'zaira_t', 'f', `?chat=${await chat(bro, sis)}`);
    const note = S.locator('.oc-chatnote button', { hasText: 'Оставить только сестёр' });
    await note.waitFor(); ok(true, 'she sees «Оставить только сестёр» above his first message');
    await S.screenshot({ path: OUT + 'free-3-first.png' });
    await type(S, 'Ва алейкум ассалям!');
    ok((await texts(bro, sis)).length === 2, 'she answers');
    ok(await note.count() === 0, 'after her answer the line is gone');
    ok((await Q(`select lm_call_can($1, 'tilgiz_t', $2) r`, [bro, await chat(bro, sis)]))[0].r.r === 'ok', 'both have written: he may call her');

    const T = await open(sis2, 'Амина', 'amina_t', 'f', `?chat=${await chat(bro, sis2)}`);
    await T.locator('.oc-chatnote button', { hasText: 'Оставить только сестёр' }).click(); await wait(1500);
    ok((await Q('select dm_bro from users where uid = $1', [sis2]))[0].dm_bro === false, 'one tap: only sisters write to her');
    ok(/теперь тебе пишут только сёстры/.test(await T.locator('.oc-chatnote').innerText()), 'and she is told so');
    await T.screenshot({ path: OUT + 'free-4-shut.png' });
    await type(A, 'Ау?'); // A still has her chat open
    ok((await texts(bro, sis2)).length === 1, 'he cannot go on');
    ok(/только от сестёр/.test(await A.locator('.cc-note').first().innerText()), 'and is told why');

    await T.goto(BASE + '/app/?go=me'); await wait(1500);
    await T.locator('.menu-row', { hasText: 'Кто меня видит' }).click(); await wait(1200); await T.locator('.nk-r', { hasText: 'Звонки' }).click();
    const sw = T.locator('.dm-tg', { hasText: 'Братья могут мне писать' }).locator('input'); await sw.waitFor();
    ok(!(await sw.isChecked()), 'her settings: «Братья могут мне писать» is off');
    await T.screenshot({ path: OUT + 'free-5-settings.png', fullPage: true });
    await sw.evaluate((e) => e.click()); await wait(1200);
    ok((await Q('select dm_bro from users where uid = $1', [sis2]))[0].dm_bro === true, 'and she can switch it on again');
    console.log('ALL OK');
  } catch (e) { console.log('FAIL', e.message); console.log(L.errors.slice(-8).join('\n')); process.exitCode = 1; for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}fail-${Math.random().toString(36).slice(2, 5)}.png` }).catch(() => {}); }
  finally { await br.close(); srv.close(); await L.db.end(); await su.end(); }
})();
