// How many people use a service (supabase/svc-people.sql). Everything is rolled back.
// Run: local Postgres with all supabase/*.sql, then LM_DB=<base> node tests/svc-people.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: process.env.LM_HOST || '/tmp', port: Number(process.env.LM_PORT || 5455), user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const anon = async (sql, args = []) => {
  await D.query('savepoint c'); await D.query('set local role anon');
  try { const r = (await D.query(sql, args)).rows[0]; await D.query('reset role'); await D.query('release savepoint c'); return r?.r; } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
};
const people = () => anon('select public.lm_svc_people() r');
const opened = (p, s) => anon('select public.lm_svc_opened($1, $2, $3) r', [p.uid, p.token, s]);
const circle = (p) => anon('select public.lm_svc_circle($1, $2) r', [p.uid, p.token]);
const used = (svc, from, to, ago = 0, act = 'open_') => D.query(`insert into usage(day, vid, sec, act) select (now() at time zone 'utc')::date - $4::int, 'dev' || lpad(i::text, 9, '0'), 'services', $5 || $1, 1 from generate_series($2::int, $3::int) i on conflict do nothing`.replace(', 1 from', ' from'), [svc, from, to, ago, act]);
const fresh = () => D.query('delete from lm_svc_people_kept');
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query('delete from usage'); await fresh();
    let r = await people();
    ok(r.top.length === 0 && r.hot.length === 0 && !Object.keys(r.people).length, 'empty base');
    await used('nikah', 1, 12); await used('qibla', 1, 8, 10); await used('dua', 1, 4); await used('arabic', 1, 49, 3); await used('halal', 1, 50, 60); await used('sira', 1, 60); await used('course', 1, 60);
    await used('qibla', 5, 9, 10, 'in_'); await used('food', 1, 6, 1, 'in_');
    ok((await people()).top.length === 0, 'kept for 10 minutes'); await fresh();
    r = await people();
    ok(r.top.join() === 'arabic,nikah,qibla,food', `the order over 30 days, from 5 people (${r.top})`);
    ok(r.hot.join() === 'arabic,nikah,food', 'popular this week: three at most');
    ok(JSON.stringify(r.people) === '{"halal":50}', '49 are not told, 50 are; closed services and courses never');
    ok((await anon('select count(*) r from lm_svc_used')).err && (await anon('select count(*) r from lm_svc_people_kept')).err, 'the tables are shut');

    const P = []; for (let i = 0; i < 8; i++) P.push((await D.query('select public.lm_register($1) r', [`P${i}`])).rows[0].r);
    const club = async (code, who) => { await D.query('insert into circles(code, owner) values ($1, $2)', [code, P[who[0]].uid]); for (const i of who) await D.query('insert into members(code, uid) values ($1, $2)', [code, P[i].uid]); };
    ok((await opened(P[0], 'qibla')) === false, 'without a circle nothing is kept');
    await club('AAAA1', [0, 1, 2, 3, 4, 5]);
    ok((await opened({ uid: P[1].uid, token: 'x' }, 'qibla')) === false && (await opened(P[1], 'nikah')) === false && (await opened(P[1], 'zzz')) === false && (await opened(P[1], 'sira')) === false, 'wrong token, private, unknown, closed');
    for (const i of [1, 2]) await opened(P[i], 'qibla');
    await opened(P[0], 'qibla'); await opened(P[2], 'qibla');
    ok(!Object.keys(await circle(P[0])).length, 'two others: silent, I do not count myself');
    await opened(P[3], 'qibla');
    ok(JSON.stringify(await circle(P[0])) === '{"qibla":3}', 'three others: told');
    await opened(P[4], 'qibla');
    ok(!Object.keys(await circle(P[0])).length, 'four of five would point at everybody: silent');
    await D.query('delete from lm_svc_used where uid = $1', [P[4].uid]);
    ok(!Object.keys(await circle(P[7])).length && !Object.keys(await circle({ uid: P[0].uid, token: 'x' })).length, 'a stranger and a wrong token get nothing');
    await D.query("update lm_svc_used set at = at - 91 where uid = $1", [P[1].uid]);
    ok(!Object.keys(await circle(P[0])).length, 'older than 90 days does not count'); await opened(P[1], 'qibla');
    ok((await circle(P[0])).qibla === 3, 'opened again');
    await D.query(`insert into circle_open(code, owner, title, kind) values ('AAAA1', $1, 'Open', 'own')`, [P[0].uid]).catch(async (e) => { throw e; });
    ok(!Object.keys(await circle(P[0])).length, 'an open circle does not count');
    await D.query(`delete from circle_open where code = 'AAAA1'`);
    ok((await anon('select public.lm_svc_forget($1, $2) r', [P[2].uid, P[2].token])) === true && !(await D.query('select 1 from lm_svc_used where uid = $1', [P[2].uid])).rows.length, 'the consent taken back: forgotten');
    await D.query('delete from users where uid = $1', [P[3].uid]);
    ok(!(await D.query('select 1 from lm_svc_used where uid = $1', [P[3].uid])).rows.length, 'goes away with the account');
    console.log('ALL OK', n);
  } catch (e) { console.log('FAIL', e.message); process.exitCode = 1; }
  await D.query('rollback'); await D.end();
})();
