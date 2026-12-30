// «Поделиться» everywhere in «Круг»: stories, my own posts of circles, the week of a circle, the list of articles
// (26.12.2026, supabase/share-everywhere.sql).
// Run: local Postgres lmtest with supabase/*.sql incl. share-everywhere.sql, BLOG_PREVIEW=1 npm run build,
// then LM_DIST=$PWD/dist node tests/e2e-share-everywhere.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs'), path = require('path');
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = 5197, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const until = async (f, m, ms = 9000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(150); } ok(v, m); return v; };
const q1 = async (s, a) => (await D.query(s, a)).rows[0];
const shot = async (pg, nm) => { await wait(350); await pg.screenshot({ path: OUT + nm + '.png' }); };
const uid = (k) => `00000000-0000-4000-a000-00000000000${k}`;
// 1 and 2 share «Братья»; 3 is from elsewhere; 4 is a sister
const P = [[1, 'Ильгиз', 'm', 'brothrs1', 'Братья', 'brothers'], [2, 'Рустам', 'm', 'brothrs1', 'Братья', 'brothers'], [3, 'Тимур', 'm', 'timurc01', 'Семья', 'family']];

(async () => {
  await L.db.connect(); await D.connect();
  await D.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$`);
  await D.query(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) $$`);
  for (const [k, name, g, code, title, kind] of P) {
    await D.query(`insert into users(uid, nick, findable, token_hash, name, gender, invite_from, created) values ($1, 'nick' || $3, true, 'x', $2, $4, 'all', now() - interval '9 days')`, [uid(k), name, String(k), g]);
    await D.query(`insert into circles(code, owner) values ($1, $2) on conflict do nothing`, [code, uid(k)]);
    await D.query(`insert into members(code, uid, title, kind) values ($1, $2, $3, $4)`, [code, uid(k), title, kind]);
  }
  const srv = L.server(PORT), br = await L.chromium.launch();
  const phone = async (k) => {
    const [, name, g, code, title, kind] = P[k - 1];
    const pg = await L.phone(br, name); pg.setDefaultTimeout(9000);
    await pg.context().addInitScript(([u, t, nm, c, ti, ki, ge]) => {
      if (localStorage.getItem('lm.cloud')) return;
      localStorage.setItem('lm.gender', ge); localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: t, name: nm, circle: c, circles: [{ code: c, title: ti, kind: ki }] }));
    }, [uid(k), 't' + k, name, code, title, kind, g]);
    await pg.addLocatorHandler(pg.locator('.cs-sheet'), async () => { await pg.getByText('Позже', { exact: true }).click(); });
    await pg.context().route('**/meet-new.js', (r) => r.abort()); // the greeting of a new visitor would cover the page
    await pg.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op === 'upost_auto') { await D.query(`update user_posts set status = 'ok', mh_at = now() where id = $1`, [b.id]); return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ r: `${b.id} ok` }) }); }
      return rt.fulfill({ status: 204 });
    });
    return pg;
  };
  const toFeed = async (pg) => {
    await pg.goto(BASE + '/app/'); await wait(1200);
    await pg.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(900);
    for (let i = 0; i < 6 && !(await pg.locator('.cf-seg').count()); i++) { const b = pg.locator('.wa-back, button:text-is("Круги")'); if (await b.count()) await b.first().click(); await wait(900); }
    await pg.locator('.cf-seg [role=tab]', { hasText: 'Лента' }).click(); await pg.locator('.up-bar').waitFor(); await wait(900);
  };
  const chip = (pg, t) => pg.locator('.wa-filt button', { hasText: new RegExp(`^${t}`) });
  const go = (pg) => pg.locator('.soc-go');
  const story = (k, body, pub) => q1(`insert into stories(uid, kind, body, card, circles, pub) values ($1, 'text', $2, '{"bg":"green"}', array[$3], $4) returning id`, [uid(k), body, P[k - 1][3], pub]).then((r) => Number(r.id));
  try {
    const s1 = await story(1, 'Завтра Фаджр в мечети', null);
    const p1 = Number((await q1(`insert into user_posts(uid, body, circles) values ($1, 'Братья, жду на ифтар', array['brothrs1']) returning id`, [uid(1)])).id);
    const [A, B, C] = await Promise.all([phone(1), phone(2), phone(3)]);
    await Promise.all([toFeed(A), toFeed(B), toFeed(C)]);

    // somebody else's story of a circle: only that circle
    await B.locator('.st-p', { hasText: 'Ильгиз' }).click(); await B.locator('.st-view .st-share').waitFor();
    await shot(B, 'se-1-story-circle');
    await B.locator('.st-share').click(); await B.locator('.soc-sheet').waitFor();
    ok(await B.locator('.aud-world').count() === 0 && await B.locator('.soc-to').count() === 1, 'a story of a circle by somebody else: no world, only this circle');
    await wait(7000); ok(await B.locator('.st-view').count() === 1, 'the story waits while the sheet is open');
    await B.goBack(); await wait(500);
    ok(await B.locator('.soc-sheet').count() === 0 && await B.locator('.st-view').count() === 1, '«Back» closes the sheet, not the story');
    await B.goBack(); await until(async () => (await B.locator('.st-view').count()) === 0, 'then the story');

    // my own: the world is first, not ticked
    await A.locator('.st-p').first().click(); await A.locator('.st-foot').waitFor(); await shot(A, 'se-2-story-mine');
    await A.locator('.st-foot button', { hasText: 'Поделиться' }).click(); await A.locator('.aud-world').waitFor();
    ok(await A.locator('.aud-world').getAttribute('aria-checked') === 'false' && await go(A).isDisabled(), 'my story of a circle: the world is first, but I tick it myself');
    await shot(A, 'se-3-story-sheet');
    await A.locator('.aud-world').click(); await A.locator('.soc-to').first().click();
    ok((await go(A).innerText()) === 'Рассказать миру и 1 кругу', 'the button says who gets it');
    await go(A).click();
    await until(async () => (await A.locator('.soc-toast').innerText()).includes('видит весь мир'), 'told');
    await until(async () => (await q1(`select pub from stories where id = $1`, [s1])).pub === 'all' && (await q1(`select ref from chat_msgs where coalesce(ref->>'t','') <> 'join' and code = 'brothrs1'`)).ref.t === 'story', 'common now, and a card in the circle');
    await A.goBack();

    // from elsewhere: the card in «Мир» opens the story, which can be shared further
    await toFeed(C); await chip(C, 'Мир').click();
    const card = C.locator('.up-card .soc-shared'); await card.waitFor();
    ok(/Сторис · Ильгиз[\s\S]*Завтра Фаджр/.test(await card.innerText()), 'the card of the story in «Мир»'); await shot(C, 'se-4-world');
    await card.click(); await C.locator('.st-view').waitFor(); ok((await C.locator('.st-text').innerText()).includes('Фаджр'), 'it opens the story');
    await shot(C, 'se-5-stranger');
    await C.locator('.st-share').click(); await C.locator('.aud-world').waitFor();
    ok(await C.locator('.aud-world').getAttribute('aria-checked') === 'true', 'a common story: the world is ticked');
    await C.goBack(); await wait(400); await C.goBack(); await wait(400);

    // the card in the chat
    await B.goto(`${BASE}/app/?chat=brothrs1`); const cc = B.locator('.cc-upost');
    for (const pg of [A, B]) { if (pg === A) await pg.goto(`${BASE}/app/?chat=brothrs1`); const jb = pg.locator('button', { hasText: 'Присоединиться' }).first(); await jb.waitFor({ timeout: 6000 }).catch(() => {}); if (await jb.count()) { await jb.click(); await wait(1200); } } // today's totals are shared: then the chat opens
    await B.goto(`${BASE}/app/?chat=brothrs1`);
    await cc.waitFor(); await shot(B, 'se-6-chat');
    await cc.click(); await B.locator('.st-view').waitFor(); ok(true, 'the card in the chat opens the story'); await B.goBack(); await wait(400);

    // my post of a circle to the world
    await toFeed(A); await chip(A, 'Круги').click();
    const mine = A.locator(`[data-up="${p1}"]`); await mine.locator('.soc-share').click(); await A.locator('.aud-world').waitFor();
    ok(await go(A).isDisabled(), 'my post of a circle: nothing goes to the world by itself'); await shot(A, 'se-7-post-sheet');
    await A.locator('.aud-world').click(); await go(A).click();
    await until(async () => (await q1(`select aud, status from user_posts where id = $1`, [p1])).status === 'ok', 'the same post is for everyone after the check');
    await C.reload(); await toFeed(C); await chip(C, 'Мир').click(); await C.locator(`[data-up="${p1}"]`).waitFor(); ok(true, 'the world sees it');

    // articles in the list
    await chip(C, 'Блог').click();
    const li = C.locator('.cb-li').first(); await li.scrollIntoViewIfNeeded(); await shot(C, 'se-8-blog');
    const t = await li.locator('b').innerText(); await li.locator('.cb-li-sh').click(); await C.locator('.soc-sheet').waitFor();
    ok((await C.locator('.soc-prev').innerText()).includes(t) && (await go(C).innerText()) === 'Рассказать миру', 'an article in the list is shared right there'); await C.goBack(); await wait(300);

    // a summary of the week, a certificate, a khutba: plain words to the world and to my circle
    await toFeed(A); await A.evaluate(() => window.dispatchEvent(new CustomEvent('lm-soc', { cancelable: true, detail: { a: 'share', it: { k: 't', text: 'Наш круг за неделю:\n70 намазов', from: 'Наш круг', h: 'Итог недели', priv: true, url: 'https://living-muslim.app', ext: 'x' } } })));
    await A.locator('.aud-world').waitFor(); ok(await go(A).isDisabled(), 'the week: the world is first, not ticked'); await shot(A, 'se-9-week');
    await A.locator('.aud-world').click(); await A.locator('.soc-to').first().click(); await go(A).click();
    await until(async () => (await q1(`select body from user_posts where aud = 'all' and status = 'ok' order by id desc limit 1`)).body.includes('70 намазов') && (await q1(`select body from chat_msgs order by id desc limit 1`)).body.includes('70 намазов'), 'the week is a post in the world and a message in the circle');

    // the story is gone: so is its post, and the card in the chat says so
    await D.query(`delete from stories where id = $1`, [s1]);
    ok((await q1(`select count(*)::int n from user_posts where x ? 'sh'`)).n === 0, 'no post about a story that is gone');
    await B.goto(`${BASE}/app/?chat=brothrs1`); await cc.click();
    await until(async () => (await B.locator('.soc-toast').innerText()).includes('исчезла'), 'the card says it is gone');
    const bad = L.errors.filter((e) => !/api\/|204/.test(e)); ok(!bad.length, `no errors ${bad.slice(0, 5).join(' | ')}`);
    console.log(`\n${n} checks passed`);
  } catch (e) { console.error('FAIL', e.message); let i = 0; for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}se-fail-${++i}.png` }).catch(() => {}); console.error(L.errors.slice(0, 8)); process.exitCode = 1; }
  await br.close(); srv.close(); await D.end(); await L.db.end();
})();
