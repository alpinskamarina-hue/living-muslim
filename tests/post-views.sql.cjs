// Honest «видели» (supabase/post-views.sql) without a browser; everything is rolled back.
// Run: local Postgres lmtest with supabase/*.sql incl. katiba.sql and visits-touch.sql, then node tests/post-views.sql.cjs
const fs = require('fs');
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const SQL = fs.readFileSync(__dirname + '/../supabase/post-views.sql', 'utf8');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const META = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))';
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await q('truncate public.circle_posts, public.circle_post_hits, public.visits, public.users cascade');
    const id = Number((await q(`insert into circle_posts(code, body, by_k, vis, who, at) values (null, 'Новость', 'khabar', 'public', 'all', '2026-12-20') returning id`))[0].id);
    const person = (await q(`select lm_register('A') r`))[0].r.uid;
    const old = (k, at) => q(`insert into circle_post_hits(post_id, k, kind, at) values ($1, $2, 'v', $3)`, [id, k, at]);
    await old(person, '2026-12-28 06:05:00+00');         // an account inside the robot's minutes stays
    await old('robot-in-log', '2026-12-28 06:06:00+00');
    await old('quiet-robot', '2026-12-21 07:15:00+00');  // no visit around
    await old('real-guest', '2026-12-23 19:47:31+00');
    await q(`insert into visits(day, vid, page, first_at, last_at) values ('2026-12-23', 'v1', 'app', '2026-12-23 19:47:00+00', '2026-12-23 19:47:00+00')`);
    await q('update circle_posts set views = 4 where id = $1', [id]);
    await D.query(SQL);
    const views = async () => (await q('select views from circle_posts where id = $1', [id]))[0].views;
    ok(await views() === 2, 'the account and the real guest are left');
    ok((await q('select k, why from circle_post_hits_other order by k')).map((r) => `${r.k}:${r.why}`).join() === 'quiet-robot:novisit,robot-in-log:robot', 'the others are kept aside with the reason');
    await D.query(SQL); ok(await views() === 2, 'a second run changes nothing');

    const hit = async (k, h) => { await q(`select set_config('request.headers', $1, true)`, [h ? JSON.stringify(h) : '']); return (await q(`select lm_post_hit($1::jsonb, $2, 'v') r`, [JSON.stringify([id]), k]))[0].r; };
    const site = 'https://living-muslim.app';
    ok(await hit('new-phone', { 'user-agent': IPHONE, origin: site }) === 1, 'a phone on the site counts');
    ok(await hit('new-phone', { 'user-agent': IPHONE, origin: site }) === 0, 'the same phone does not count twice');
    ok(await hit('meta-robot', { 'user-agent': META, origin: site }) === 0, 'the robot of Meta does not');
    ok(await hit('google-bot', { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)', origin: site }) === 0, 'nor Googlebot');
    ok(await hit('cubot-phone', { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; CUBOT X70) Chrome/150 Mobile', origin: site }) === 1, 'a phone called Cubot is a person');
    ok(await hit('test-link', { 'user-agent': IPHONE, origin: 'https://living-muslim-abc-habibi9.vercel.app' }) === 0, 'a test link does not count');
    ok(await hit('fake-site', { 'user-agent': IPHONE, origin: 'https://notliving-muslim.app' }) === 0, 'nor another site with a similar name');
    ok(await views() === 4, 'the number is people only');
    console.log(`all ${n} ok`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
