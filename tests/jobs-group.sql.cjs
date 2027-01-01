// «Работа по миру» as an open group (supabase/jobs-group.sql); everything is rolled back.
// Run: local Postgres lmtest with supabase/*.sql, then node tests/jobs-group.sql.cjs
const fs = require('fs'), { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m, x) => { if (!c) throw new Error(`${m} ${JSON.stringify(x)}`); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const as = (email) => q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated' } : { role: 'anon' })]);
const rpc = async (f, a = {}, role = 'anon') => { const k = Object.keys(a); await q(`set local role ${role}`); try { return (await q(`select to_json(public.${f}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, Object.values(a)))[0].r; } finally { await q('reset role'); } };
const fails = async (f) => { await q('savepoint s'); try { await f(); return false; } catch { return true; } finally { await q('rollback to s'); await q('reset role'); } };
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query(fs.readFileSync(__dirname + '/../supabase/jobs-group.sql', 'utf8'));
    await q('truncate users cascade'); await q(`delete from lm_admins`); await q(`insert into lm_admins(email) values ('boss@test.dev')`);
    await q(`insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'`); await as('');
    const U = {}; for (const [k, name] of [['a', 'Тимур Алиев'], ['b', 'Исмаил'], ['c', 'Амина'], ['d', 'Чужой']]) { const t = `tok-${k}-0123456789abcdef0123456789`; const [r] = await q(`insert into users(uid, token_hash, name) values (gen_random_uuid(), encode(sha256(convert_to($1, 'UTF8')), 'hex'), $2) returning uid`, [t, name]).catch(async (e) => { throw new Error('users: ' + e.message); }); U[k] = { p_uid: r.uid, p_token: t }; }
    ok(await rpc('lm_jobs_group', U.a), 'the group answers'); const join = (u, on = true) => rpc('lm_jobs_join', { ...U[u], p_on: on }), say = (u, b, re = null) => rpc('lm_jobs_say', { ...U[u], p_body: b, p_re: re }), talk = async (u) => (await rpc('lm_jobs_talk', U[u]))?.msgs, grp = (u) => rpc('lm_jobs_group', U[u]), pass = (id) => rpc('lm_soc_auto_set', { p_secret: 'S', p_id: id, p_act: 'ok', p_note: '' });
    for (const t of ['jobs_members', 'soc_comments']) ok(await fails(async () => { await q('set local role anon'); await q(`select * from ${t}`); }), `${t} cannot be read`);
    ok(await rpc('lm_jobs_join', { p_uid: U.a.p_uid, p_token: 'x', p_on: true }) === null, 'nobody joins for another');
    for (const u of ['a', 'b', 'c']) await join(u); let g = await join('a'); ok(g.n === 3 && g.in, 'three are in, each once', g);
    g = await rpc('lm_jobs_group', { p_uid: null, p_token: null }); ok(g.n === 3 && !g.in && g.last === null, 'a visitor sees the number and nothing else', g);
    ok(await rpc('lm_jobs_talk', U.d) === null && (await say('d', 'привет')).r === 'out', 'who is not in neither reads nor writes');
    const m = await say('a', 'Кто работал в Чехии?'); ok(m.r === 'ok' && m.status === 'review', 'a message waits for the check', m);
    ok((await talk('a')).length === 1 && (await talk('b')).length === 0 && (await grp('b')).new === 0, 'until then only the writer sees it');
    const due = await rpc('lm_soc_auto_due', { p_secret: 'S' }); ok(due.cms.length === 1 && due.cms[0].k === 'j', 'Мухтасиб gets it with the kind', due.cms);
    await pass(m.id); ok((await talk('b')).length === 1, 'then all see it'); g = await grp('b'); ok(g.new === 1 && g.last.by === 'Тимур' && (await grp('a')).new === 0, 'new for others, not for me', g);
    await rpc('lm_jobs_seen', { ...U.b, p_last: m.id }); ok((await grp('b')).new === 0, 'seen');
    const r1 = await say('b', 'Я в Брно', m.id); await pass(r1.id); ok((await talk('a'))[1].re.body === 'Кто работал в Чехии?' && (await q(`select to_uid from soc_notes where k = 'j'`))[0].to_uid === U.a.p_uid, 'an answer names the message and tells its writer');
    await rpc('lm_jobs_mute', { ...U.a, p_mute: true }); await pass((await say('b', 'Ещё', m.id)).id); ok((await q(`select 1 from soc_notes where k = 'j'`)).length === 1, '«Без звука»: no more notes');
    for (const [t, r] of [['звони +420 777 123 456', 'phone'], ['777 123 456', 'phone'], ['пиши a@b.cz', 'link'], ['смотри super-job.com', 'link'], ['t.me/x', 'link'], ['', 'empty'], ['x'.repeat(1001), 'long']]) ok((await say('c', t)).r === r, `refused: ${r}`, t);
    ok((await say('c', 'Платят 25 000 - 35 000 крон, с 01.02.2027, с 8:00 до 16:30')).r === 'ok', 'pay, dates and hours pass');
    await rpc('lm_soc_set', { ...U.c, p_id: m.id, p_act: 'report' }); ok(await rpc('lm_soc_set', { ...U.c, p_id: m.id, p_act: 'del' }) === false && await rpc('lm_soc_set', { ...U.d, p_id: m.id, p_act: 'report' }) === false, 'a member complains, nobody deletes another, a stranger does nothing');
    await as('boss@test.dev'); const adm = await rpc('lm_admin_soc', {}, 'authenticated'); ok(adm.some((x) => x.id === m.id && /Работа по миру/.test(x.post)), 'the owner sees the complaint with the place', adm); await as('');
    ok(await rpc('lm_soc_set', { ...U.b, p_id: r1.id, p_act: 'del' }) === true, 'mine I delete'); await q(`insert into mh_mutes(uid, until) values ($1, now() + interval '1 day')`, [U.b.p_uid]); ok((await say('b', 'ещё раз')).r === 'muted', 'who may not write does not');
    await q(`delete from soc_comments`); g = await join('c', false); ok(g.n === 2 && !g.in, 'left'); await q('delete from users where uid = $1', [U.a.p_uid]); ok((await grp('b')).n === 1, 'a deleted account is not counted');
    console.log(`all ${n} ok`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
