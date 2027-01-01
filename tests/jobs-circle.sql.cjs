// The circle «Работа по миру» in the database (supabase/jobs-circle.sql); everything is rolled back.
// Run: local Postgres lmtest with supabase/*.sql, then node tests/jobs-circle.sql.cjs
const fs = require('fs'), { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m, x) => { if (!c) throw new Error(`${m} ${JSON.stringify(x)}`); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const as = (email) => q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated' } : { role: 'anon' })]);
/** as a visitor: the role of the app, not the owner of the base */
const rpc = async (f, a = {}) => {
  const k = Object.keys(a); await q('set local role anon');
  try { return (await q(`select to_json(public.${f}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, Object.values(a).map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x))))[0].r; } finally { await q('reset role'); }
};
const fails = async (f) => { await q('savepoint s'); try { await f(); return false; } catch { return true; } finally { await q('rollback to s'); await q('reset role'); } };
const job = (i) => ({ id: `cz:${i}`, t: `T${i}`, c: 'F', cat: ['welder'], s: 'cz' });
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await q('truncate circle_posts, circle_post_hits, usage, lm_team cascade'); await q(`delete from lm_admins`); await q(`insert into lm_admins(email) values ('boss@test.dev')`);
    await q(`insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'`);
    await D.query(fs.readFileSync(__dirname + '/../supabase/jobs-circle.sql', 'utf8'));
    await q('truncate jobs_digests'); await q('update jobs_digest_cfg set auto = false');
    const day = (await q(`select to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM-DD') d`))[0].d, past = new Date(Date.now() - 36e5).toISOString(), soon = new Date(Date.now() + 36e5).toISOString();
    const save = (p = {}) => rpc('lm_jobs_digest_save', { p_secret: 'S', p_day: day, p_kind: 'remote', p_at: past, p_rows: [job(1), job(2)], p_body: 'текст', p_en: 'text', p_card: { t: 'Т', s: 's', jobs: { k: 'remote', rows: [job(1), job(2)] } }, ...p });
    await as('');
    for (const t of ['jobs_digests', 'jobs_digest_cfg']) ok(await fails(async () => { await q('set local role anon'); await q(`select * from ${t}`); }), `${t} cannot be read`);
    ok(await fails(() => rpc('_lm_jobs_post', { p_id: 1 })), 'nor the inner function called');
    ok(await save({ p_secret: 'x' }) === null && await rpc('lm_jobs_digest_ctx', { p_secret: 'x', p_day: day }) === null && await rpc('lm_jobs_digest_list', { p_day: day }) === null && await rpc('lm_jobs_digest_live', { p_secret: 'x', p_day: day }) === null, 'a stranger gets nothing');
    const id = await save(), later = await save({ p_kind: 'europe', p_at: soon });
    ok(id && later && await save({ p_rows: [job(1), job(3)] }) === id, 'two digests; another choice replaces the draft');
    ok(await save({ p_rows: [] }) === null && await save({ p_rows: [1, 2, 3, 4, 5, 6].map(job) }) === null, 'one to five vacancies');
    ok(await rpc('lm_jobs_digest_pub', { p_id: id }) === null && await rpc('lm_jobs_digest_cfg', { p_auto: true }) === null, 'a stranger publishes nothing and switches nothing');
    ok((await rpc('lm_jobs_circle', { p_uid: null, p_token: null })).posts.length === 0, 'a draft is not seen');
    await as('boss@test.dev');
    ok((await rpc('lm_jobs_digest_ctx', { p_secret: '', p_day: day })).used.length === 4, 'the owner needs no secret');
    const post = await rpc('lm_jobs_digest_pub', { p_id: id }), p2 = await rpc('lm_jobs_digest_pub', { p_id: later });
    ok(post && p2 && await rpc('lm_jobs_digest_pub', { p_id: id }) === null, 'published once'); ok(await save() === null, 'a published one does not change');
    await as('');
    let c = (await rpc('lm_jobs_circle', { p_uid: null, p_token: null })).posts;
    ok(c.length === 1 && c[0].id === post && c[0].card.jobs.rows.length === 2, 'the morning one is seen at once, the evening one at its hour', c);
    ok((await rpc('lm_jobs_digest_live', { p_secret: 'S', p_day: day })).length === 2 && await rpc('lm_jobs_digest_off', { p_secret: 'S', p_id: id, p_off: ['cz:1'] }) === true, 'a closed vacancy gets its mark');
    c = (await rpc('lm_jobs_circle', { p_uid: null, p_token: null })).posts; ok(c[0].card.jobs.off.join() === 'cz:1', 'and the app sees it');
    ok(await rpc('lm_jobs_digest_off', { p_secret: 'x', p_id: id, p_off: [] }) === false, 'not by a stranger');
    await q(`update circle_posts set at = now() - interval '15 days' where id = $1`, [post]); ok((await rpc('lm_jobs_circle', { p_uid: null, p_token: null })).posts.length === 0, 'after 14 days it is gone from the circle');
    await q('truncate jobs_digests'); await save(); await save({ p_kind: 'europe', p_at: soon });
    ok(await rpc('lm_jobs_digest_auto', { p_secret: 'S', p_day: day }) === 0, '«Выходить без меня» is off at first'); await as('boss@test.dev'); ok(await rpc('lm_jobs_digest_cfg', { p_auto: true }) === true, 'the owner switches it on'); await as('');
    ok(await rpc('lm_jobs_digest_auto', { p_secret: 'x', p_day: day }) === 0 && await rpc('lm_jobs_digest_auto', { p_secret: 'S', p_day: day }) === 1 && await rpc('lm_jobs_digest_auto', { p_secret: 'S', p_day: day }) === 0, 'then only the one whose hour has come goes out, once');
    await q(`insert into circle_post_hits(post_id, k, kind, at) values ($1, 'a', 'v', now()), ($1, 'b', 'v', now()), ($1, 'a', 'o', now())`, [post]);
    await as('boss@test.dev'); const w = (await rpc('lm_jobs_digest_list', { p_day: day })); ok(w.week.saw === 2 && w.week.opened === 1 && w.week.subs === 0 && w.list.length === 2 && w.auto, 'the numbers of the week', w.week);
    console.log(`all ${n} ok`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
