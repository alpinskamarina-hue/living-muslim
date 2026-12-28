// Who is in the «Штаб» now (supabase/hq-here.sql): who sees whom. Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/hq-here.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
async function here(email, a = {}, old = 0) {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - old * 86400 }] } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try {
    const r = (await D.query('select public.lm_hq_here($1, $2, $3, $4) r', [a.dev ?? 'a1', a.sec ?? '', a.idle ?? 0, a.bye ?? false])).rows[0].r;
    await D.query('reset role'); await D.query('release savepoint c'); return r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
const O = 'owner@t.dev', K = 'karina@t.dev', M = 'other@t.dev', X = 'stranger@t.dev';
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query('delete from lm_team'); await D.query('delete from lm_hq_on');
    for (const [e, name, role] of [[O, 'Ильгиз', 'super'], [K, 'Карина', 'smm'], [M, 'Другой', 'mod']]) await D.query(`insert into lm_team(email, name, role, joined_at, seen_at) values ($1, $2, $3, now(), now() - interval '3 hours')`, [e, name, role]);
    const shift = (s, e = K) => D.query('update lm_hq_on set at = at - make_interval(secs => $1), act_at = act_at - make_interval(secs => $1) where email = $2', [s, e]);
    let k = await here(K, { sec: 'safir' });
    ok(k.owner.st === 'off' && k.owner.seen, 'he is not there: the last visit');
    let o = await here(O, { sec: 'users' });
    ok(o.people[K].st === 'on' && o.people[K].sec === 'safir' && o.people[M].st === 'off' && !('sec' in o.people[M]) && !o.people[O], 'he sees her and her section');
    k = await here(K, { sec: 'nikah' });
    ok(k.owner.st === 'on' && JSON.stringify(Object.keys(k)) === '["owner"]' && JSON.stringify(Object.keys(k.owner).sort()) === '["seen","st"]', 'she sees only that he is there: no section, no email, no others');
    ok((await D.query('select sec from lm_hq_on where email = $1', [O])).rows[0].sec === '', 'his section is not even kept');
    ok((await here(O)).people[K].sec === 'nikah', 'the section changes');
    await shift(301); await here(K, { idle: 301 }); ok((await here(O)).people[K].st === 'idle', '5 minutes without a touch: yellow');
    await here(K, { dev: 'phone', sec: 'chat' }); o = await here(O); ok(o.people[K].st === 'on' && o.people[K].sec === 'chat', 'two devices: the one in her hands counts');
    await here(K, { dev: 'phone', bye: true }); ok((await here(O)).people[K].st === 'idle', 'the phone is closed, the laptop stays');
    await here(K, { bye: true }); o = await here(O); ok(o.people[K].st === 'off' && Date.now() - Date.parse(o.people[K].seen) < 60000, 'closed: off at once, the time of the visit');
    await here(K); await shift(74); ok((await here(O)).people[K].st === 'on', '74 seconds of silence: still there');
    await shift(2); ok((await here(O)).people[K].st === 'off', '76 seconds: gone');
    await here(K); await D.query('update lm_team set active = false where email = $1', [K]);
    ok(!(await here(O)).people[K] && (await here(K)) === null, 'switched off: not in the list and closed for her');
    await D.query('update lm_team set active = true where email = $1', [K]);
    ok((await here(X)) === null && (await here(K, {}, 31)) === null && (await here(O, {}, 31)) === null, 'a stranger and an old sign-in: nothing');
    ok(/permission/.test((await here(null)).err), 'without a sign-in: closed');
    await here(K, { sec: "x'; drop--<b>ABCdefghijklmnopqrst", idle: -5 }); ok(/^[a-z]{0,12}$/.test((await here(O)).people[K].sec), 'a strange section is cleaned');
    await shift(3700); await here(O); ok((await D.query('select count(*)::int c from lm_hq_on where email = $1', [K])).rows[0].c === 0, 'old marks are cleaned away');
    await D.query('set local role authenticated'); const t = await D.query('select * from lm_hq_on').then(() => 'open', () => 'closed'); ok(t === 'closed', 'the table is closed');
    console.log(`${n} passed`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await D.query('rollback'); await D.end(); }
})();
