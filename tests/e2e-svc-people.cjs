// «Сервисы»: how many people use a service (28.12.2026, supabase/svc-people.sql, components/SvcPeople.tsx).
// Run on a copy of lmtest with all supabase/*.sql: BLOG_PREVIEW=1 npm run build; LM_DB=<copy> LM_DIST=$PWD/dist node tests/e2e-svc-people.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/svc-people/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5247, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const until = async (f, m, ms = 9000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(120); } ok(v, m); return v; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev';
const DAY = 864e5;
const HIDE = '.ai-nudge,.nkt-dim,.nkt-sheet,.rwd-sheet{display:none!important}'; // windows of other features that open by themselves
(async () => {
  await L.db.connect();
  // its own connection: L.db holds the transactions of the page, and a question in the middle of one would break it
  const { Client } = require('pg'); const own = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' }); await own.connect(); const q = (t, a) => own.query(t, a).then((r) => r.rows);
  await q('delete from lm_svc_reviews'); await q('delete from lm_feedback'); await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`update mh_cfg set cfg = cfg || '{"hired":true,"off":false}'::jsonb where id = 1`);
  await q(`create or replace function public._lm_secret_ok(p_secret text) returns boolean language sql as $$ select p_secret = 'test' $$`);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch();
  const user = async (email, nick) => {
    const id = L.uidOf(email); await q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [id, email]);
    const me = (await q(`select public.lm_register($1) r`, [nick || 'Гость']))[0].r;
    await q('delete from users where auth_id = $1', [id]); await q('update users set auth_id = $1, nick = $2 where uid = $3', [id, nick, me.uid]);
    return { ...me, id, email, nick };
  };
  const rate = (p, svc, stars, body = '') => q('select public.lm_svc_rate($1, $2, $3, $4, $5) r', [p.uid, p.token, svc, stars, body]).then((r) => r[0].r);
  const verdict = async (id, act = 'ok', note = '', draft = '') => { const v = (await q('select ver from lm_svc_reviews where id = $1', [id]))[0].ver; await q(`select public.lm_svc_auto_set('test', $1, $2, $3, $4, $5)`, [id, v, act, note, draft]); };
  const open = async (p, { q: qs = '', lang = 'ru', theme = 'light', use = {}, nosql } = {}) => {
    const pg = await L.phone(br, p?.nick || 'guest');
    const now = Math.floor(Date.now() / 1000);
    const tok = p && `h.${b64({ sub: p.id, email: p.email, role: 'authenticated', exp: now + 7200 })}.s`;
    await pg.route('**/api/**', async (rt) => {
      let b = {}; try { b = JSON.parse(rt.request().postData() || '{}'); } catch { /* */ }
      if (b.op === 'svc_review_auto') { await wait(500); await verdict(b.id, pg.say || 'ok', pg.say === 'doubt' ? 'похоже на рекламу' : '', pg.draft || ''); return rt.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
      return rt.fulfill({ status: 204 });
    });
    if (nosql) await pg.route('**/rpc/lm_svc_stats', (rt) => rt.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202"}' }));
    pg.setDefaultTimeout(9000);
    await pg.addInitScript((c) => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = c; document.head.append(e); }), HIDE);
    await pg.goto(BASE + '/blog/');
    await pg.evaluate(([p, tok, lang, theme, use]) => {
      const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
      if (p) { localStorage.setItem('lm.cloud', JSON.stringify({ uid: p.uid, token: p.token, name: 'Карим' })); localStorage.setItem('lm.claimed2', p.id);
        localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r.' + p.email, expires_at: Date.now() + 7200e3, user: { id: p.id, email: p.email } })); }
      localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.ai.hint', '1');
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.svc.use', JSON.stringify(use));
      sessionStorage.setItem('__seed', JSON.stringify({ lang, theme })); void s;
    }, [p, tok, lang, theme, use]);
    await pg.goto(BASE + '/app/'); await pg.waitForFunction(() => localStorage.getItem('qadam.v1')); await wait(300); await pg.goto(BASE + '/blog/');
    await pg.evaluate(([lang, theme]) => { const s = JSON.parse(localStorage.getItem('qadam.v1')); s.settings = { ...s.settings, name: 'Карим', me: 'm', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', lang, theme }; localStorage.setItem('qadam.v1', JSON.stringify(s)); }, [lang, theme]);
    await pg.goto(BASE + '/app/?tab=services' + qs); await pg.addStyleTag({ content: HIDE });
    await pg.locator('section[data-cat]').first().waitFor(); await wait(p ? 5000 : 900); await pg.locator('section[data-cat]').first().waitFor(); // somebody with a circle: the app takes their data from the cloud and opens anew once
    return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing wider than the screen (${o})`); };
  const shot = async (pg, n, full = false) => { await wait(350); await pg.screenshot({ path: `${OUT}${n}.png`, fullPage: full }); };
  const icon = (pg, cat, t) => pg.locator(`section[data-cat="${cat}"] .svt-sm`, { hasText: t });
  const recent = (days) => days.map((d) => Date.now() - d * DAY);

  const used = (svc, from, to, ago = 0) => q(`insert into usage(day, vid, sec, act) select (now() at time zone 'utc')::date - $4::int, 'dev' || lpad(i::text, 9, '0'), 'services', 'open_' || $1::text from generate_series($2::int, $3::int) i on conflict do nothing`, [svc, from, to, ago]);
  try {
    await q('delete from usage'); await q('delete from lm_svc_people_kept'); await q('delete from lm_svc_used');
    const A = await user('ppl_karim@test.dev', 'ppl_karim'), C = []; for (let i = 0; i < 5; i++) C.push(await user(`ppl${i}@test.dev`, `ppl_sosed_${i}`));
    await q(`delete from circles where code = 'PPLX1'`); await q(`insert into circles(code, owner) values ('PPLX1', $1)`, [A.uid]);
    for (const p of [A, ...C]) await q(`insert into members(code, uid) values ('PPLX1', $1)`, [p.uid]);

    console.log('nobody yet');
    const z = await open(null); ok(!(await z.locator('section[data-top]').count()), 'no shelf while there is nothing to count');
    await icon(z, 'family', 'Корзина').click(); await z.locator('.svs-cta').waitFor(); ok(!(await z.locator('.sp-facts [data-f]').count()) && await z.locator('.sp-facts > div').count() === 3, 'no numbers, only what is true of the service');

    console.log('few people');
    await used('nikah', 1, 12); await used('mosques', 1, 10); await used('qibla', 1, 8, 9); await used('safar', 1, 7, 9); await used('arabic', 1, 6, 9); await used('halal', 1, 6, 9);
    for (const i of [0, 1, 2]) for (const s of ['arabic', 'nikah']) await q('select public.lm_svc_opened($1, $2, $3)', [C[i].uid, C[i].token, s]);
    await q('delete from lm_svc_people_kept');
    const a = await open(A); const top = a.locator('section[data-top]'); await top.waitFor();
    ok((await top.locator('.svt-sm').allInnerTexts()).map((x) => x.trim()).join() === 'Никах,Мечети рядом,Кибла,Сафар', 'the shelf in the real order');
    ok(!/\d/.test(await top.innerText()), 'no numbers on the main screen'); await wide(a, 'main'); await shot(a, '1-main', true);
    await top.locator('.link-btn').click(); const rows = await a.locator('.svs-row').allInnerTexts();
    ok(rows.length === 6 && rows.every((r, i) => r.trim().startsWith(String(i + 1))), 'inside: with places');
    ok(/Популярно на неделе/.test(rows[0]) && !/круге/.test(rows[0]) && /В твоём круге: 3/.test(rows[4]), 'labels; nothing about the circle for «Никах»'); await wide(a, 'top'); await shot(a, '2-top');
    await a.locator('.svs-row', { hasText: 'Никах' }).locator('.svs-rt').click();
    ok(/Платный · пока бесплатно/.test(rows[0]) && rows.slice(1).every((r) => !/Платный/.test(r)), '«Никах» says it is paid, free for now');
    ok(/Платный сервис\. Пока бесплатно/.test(await a.locator('.gsh-head').innerText()), 'and on its page');
    let f = (await a.locator('.sp-facts').innerText()).replace(/\s+/g, ' '); ok(await a.locator('.sp-facts > *').count() === 3 && !/круге/.test(f), f); await shot(a, '3-nikah');
    ok(/Чаще всего открывают/i.test(await a.locator('.pro-back, .gsh-cover button').innerText()), 'back goes to the shelf'); await a.locator('.pro-back, .gsh-cover button').click();
    await a.locator('.svs-row', { hasText: 'Арабский' }).locator('.svs-rt').click(); f = (await a.locator('.sp-facts').innerText()).replace(/\s+/g, ' '); ok(/В твоём круге 3/.test(f), f); await wide(a, 'page'); await shot(a, '4-page');
    await a.locator('.sp-facts [data-f=circle]').click(); ok(/Имена не показываем/.test(await a.locator('.sp-why').innerText()), '«Откуда это число»'); await wide(a, 'why'); await shot(a, '5-why'); await a.locator('.sp-why .svs-b1').click();
    await a.locator('.pro-back, .gsh-cover button').click(); await a.locator('.pro-back, .gsh-cover button').click(); await a.locator('section[data-cat="study"] .link-btn').click(); await shot(a, '6-study');
    await a.locator('.pro-back, .gsh-cover button').click(); await icon(a, 'health', 'Питание').click(); await a.locator('.svs-cta .svs-b1').click();
    await until(async () => (await q(`select 1 from lm_svc_used where uid = $1 and svc = 'food'`, [A.uid])).length === 1, 'my own opening is kept for the circle');

    console.log('many people');
    for (const [s, n] of [['arabic', 1240], ['english', 610], ['videos', 870], ['books', 190], ['tests', 74], ['new', 49]]) await used(s, 1, n, 2);
    for (let i = 0; i < 5; i++) await rate(C[i], 'arabic', i ? 5 : 4); await q('delete from lm_svc_people_kept');
    const b = await open(A); await b.locator('section[data-cat="study"] .link-btn').click(); const t = await b.locator('.svs-list').innerText();
    ok(/★ 4,8 · пользуются 1\s240/.test(t) && /пользуются 74/.test(t) && !/49/.test(t), 'numbers from 50 on, with the stars'); await wide(b, 'many'); await shot(b, '7-many');
    await b.locator('.svs-row', { hasText: 'Арабский' }).locator('.svs-rt').click(); f = (await b.locator('.sp-facts').innerText()).replace(/\s+/g, ' '); ok(/Пользуются 1 200\+ человек/.test(f) && /4,8 ★ 5 оценок/.test(f) && /В твоём круге 3/.test(f), f); await shot(b, '8-many-page');
    const e = await open(A, { lang: 'en', theme: 'dark' }); await e.locator('section[data-top] .link-btn').click(); ok(!/[а-яё]/i.test(await e.locator('.svs-page').innerText()), 'no Russian in English'); await wide(e, 'en'); await shot(e, '9-en-dark');
    await e.locator('.svs-row').first().locator('.svs-rt').click(); await e.locator('.sp-facts button').first().click(); ok(!/[а-яё]/i.test((await e.locator('.sp-facts').innerText()) + (await e.locator('.sp-why').innerText())), 'nor on the page'); await shot(e, '10-en-why');
    const er = L.errors.filter((x) => /svc|people/i.test(String(x))); ok(!er.length, `no errors ${er.slice(0, 3).join(' | ')}`);
  } catch (e) { fails++; console.log('  ✗', e.message.slice(0, 700)); }
  await br.close(); srv.close(); await L.db.end(); await own.end(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
