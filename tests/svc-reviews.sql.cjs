// Ratings and reviews of services (supabase/svc-reviews.sql). Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/svc-reviews.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: process.env.LM_HOST || '/tmp', port: Number(process.env.LM_PORT || 5455), user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const as = async (email, sql, args = []) => {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated' } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try { const r = (await D.query(sql, args)).rows[0]; await D.query('reset role'); await D.query('release savepoint c'); return r?.r; } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
};
const O = 'boss-rev@t.dev', S = 'test-secret';
const person = async (nick, mail = true) => {
  const me = (await D.query('select public.lm_register($1) r', [nick || 'Гость'])).rows[0].r;
  if (mail) { const id = (await D.query(`insert into auth.users(id, email) values (gen_random_uuid(), $1) returning id`, [`${nick || 'x'}${me.uid.slice(0, 6)}@t.dev`])).rows[0].id; await D.query('update users set auth_id = $1 where uid = $2', [id, me.uid]); }
  if (nick) await D.query('update users set nick = $1 where uid = $2', [nick, me.uid]);
  return me;
};
const rate = (p, svc, stars, body = '') => as('', 'select public.lm_svc_rate($1, $2, $3, $4, $5) r', [p.uid, p.token, svc, stars, body]);
const page = (p, svc, off = 0) => as('', 'select public.lm_svc_reviews_of($1, $2, $3, $4) r', [p?.uid ?? null, p?.token ?? null, svc, off]);
const stats = () => as('', 'select public.lm_svc_stats() r');
const adm = (e = O) => as(e, 'select public.lm_admin_svc_reviews() r');
const act = (id, a, t = '', e = O) => as(e, 'select public.lm_admin_svc_review_set($1, $2, $3) r', [id, a, t]);
const due = (s = S, id = null) => as('', 'select public.lm_svc_auto_due($1, $2) r', [s, id]);
const set = (id, ver, a, note = '', draft = '', s = S) => as('', 'select public.lm_svc_auto_set($1, $2, $3, $4, $5, $6) r', [s, id, ver, a, note, draft]);
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query('delete from lm_svc_reviews');
    await D.query('insert into lm_admins(email) values ($1) on conflict do nothing', [O]);
    await D.query(`insert into lm_team(email, name, role) values ($1, 'Boss', 'super') on conflict do nothing`, [O]);
    await D.query(`create or replace function public._lm_secret_ok(p_secret text) returns boolean language sql as $$ select p_secret = '${S}' $$`);
    const a = await person('anna_rv'), b = await person('bilal_rv'), g = await person('', true), q = await person('quest_rv', false);

    ok((await rate(q, 'dua', 5)).r === 'auth' && (await rate({ uid: a.uid, token: 'x' }, 'dua', 5)).r === 'auth', 'only people signed in by email');
    ok((await rate(a, 'dua', 6)).r === 'bad' && (await rate(a, 'Bad;', 5)).r === 'bad' && (await rate(a, 'dua', 5, 'я'.repeat(601))).r === 'bad', 'bad stars, service, long text');
    ok((await rate(g, 'dua', 4, 'Без ника')).r === 'nick' && (await rate(g, 'dua', 4)).r === 'ok', 'no nick: stars yes, text no');
    const r1 = await rate(a, 'dua', 5, 'Очень удобно');
    ok(r1.r === 'ok' && r1.status === 'review', 'a text waits');
    let p = await page(b, 'dua');
    ok(p.list.length === 0 && p.n === 0 && p.can && p.mine === null, 'others do not see it yet');
    p = await page(a, 'dua');
    ok(p.mine.body === 'Очень удобно' && p.mine.status === 'review', 'the author does');
    let st = await stats();
    ok(st.dua.n === 2 && st.dua.avg === null && st.dua.s === null, 'under 5 ratings no average');

    ok((await due('wrong')) === null && (await set(r1.id, 1, 'ok', '', '', 'wrong')) === false, 'the secret is needed');
    let d = await due();
    ok(d.items.length === 1 && d.items[0].ver === 1 && d.items[0].stars === 5, 'Мухтасиб gets it');
    await rate(a, 'dua', 5, 'Другой текст');
    ok((await set(r1.id, 1, 'ok')) === false && (await set(r1.id, 2, 'ok', '', 'Спасибо!')) === true, 'a late verdict does not touch a new text');
    p = await page(b, 'dua');
    ok(p.list.length === 1 && p.list[0].who === 'anna_rv' && p.list[0].my === false && p.n === 1, 'now everyone sees it, with the nick');
    ok(!('draft' in p.list[0]) && !('note' in p.list[0]) && !('uid' in p.list[0]), 'no draft, note or uid for people');
    ok((await page(null, 'dua')).list.length === 1 && (await page(null, 'dua')).can === false, 'a guest reads');

    ok((await adm('stranger@t.dev')) === null && (await act(r1.id, 'hide', 'ads', 'stranger@t.dev')) === false && (await adm('')).err, 'the owner only');
    let l = await adm();
    ok(l.find((x) => x.id === r1.id).draft === 'Спасибо!', 'the draft of the answer');
    ok((await act(r1.id, 'answer', 'Рады помочь')) && (await page(b, 'dua')).list[0].answer === 'Рады помочь' && !(await adm()).find((x) => x.id === r1.id).draft, 'answered');
    ok((await act(r1.id, 'hide', '')) === false && (await act(r1.id, 'hide', 'low')) === false, 'hiding needs a real reason');
    ok((await act(r1.id, 'hide', 'ads')) && (await page(b, 'dua')).list.length === 0 && (await stats()).dua.n === 1, 'hidden: not shown, not counted');
    ok((await rate(a, 'dua', 4, 'Другой текст')).status === 'hid', 'the same text stays hidden');
    ok((await page(a, 'dua')).mine.why === 'ads', 'the author knows why');
    ok((await act(r1.id, 'show')) && (await page(b, 'dua')).list.length === 1, 'shown again');
    ok((await adm()).find((x) => x.id === r1.id).note === 'owner', 'and it is known that the owner let it through');

    const more = []; for (let i = 0; i < 4; i++) more.push(await person(`more_rv${i}`));
    for (const m of more.slice(0, 3)) await rate(m, 'dua', 5);
    st = await stats();
    ok(st.dua.n === 5 && Number(st.dua.avg) === 4.6 && JSON.stringify(st.dua.s) === '[0,0,0,2,3]', 'from 5 on: the average and the bars');
    const rep = (x) => as('', 'select public.lm_svc_review_report($1, $2, $3) r', [x.uid, x.token, r1.id]);
    ok((await rep(a)) === false && (await rep(q)) === false, 'not my own, not without an email');
    await rep(more[0]); await rep(more[0]); await rep(more[1]);
    ok((await page(b, 'dua')).list.length === 1, 'one person counts once');
    await rep(more[2]);
    ok((await page(b, 'dua')).list.length === 0 && (await adm()).find((x) => x.id === r1.id).status === 'doubt', 'three complaints: to the owner');

    const r2 = await rate(b, 'quran', 1, 'Не работает звук');
    for (let i = 0; i < 3; i++) await set(r2.id, 1, 'fail');
    ok((await due()).items.length === 0 && (await adm()).find((x) => x.id === r2.id).status === 'doubt', 'unread three times: to the owner');
    ok((await rate(b, 'quran', 2, '')).status === 'ok' && (await page(b, 'quran')).mine.body === '', 'the text taken away');
    ok((await as('', 'select public.lm_svc_review_del($1, $2, $3) r', [b.uid, b.token, 'quran'])) && (await page(b, 'quran')).mine === null, 'deleted');
    ok((await as('', 'select 1 r from public.lm_svc_reviews')).err && (await as(O, 'select 1 r from public.lm_svc_reviews')).err, 'no direct table');
    await D.query('delete from users where uid = $1', [a.uid]);
    ok((await adm()).every((x) => x.who !== 'anna_rv'), 'goes away with the account');
    console.log(`ALL OK ${n}`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
