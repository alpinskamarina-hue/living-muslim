// Nicks kept for the project (supabase/nick-reserved.sql). Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/nick-reserved.sql.cjs (LM_DB=<base> chooses another one)
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const one = async (s, a) => Object.values((await D.query(s, a)).rows[0])[0];
(async () => {
  await D.connect(); await D.query('begin');
  try {
    const reg = (name) => one('select lm_register($1)', [name]);
    const A = await reg('А'), B = await reg('Б');
    const free = (x, u = A) => one('select lm_nick_free($1, $2)', [u.uid, x]);
    const set = (u, p) => one('select lm_profile_set($1, $2, $3)', [u.uid, u.token, JSON.stringify(p)]);
    for (const x of ['admin', 'Admin', 'adm1n', 'ad_min', 'admin_24', 'support', 'support2026', 'livingmuslim', 'living.muslim', 'l1ving_mus1im', 'livingmuslim_help', 'my.livingmuslim', 'khadija', 'hadidzha', 'maryam', 'yusuf', 'yusuf_lm', 'lm.rashid', 'khabar_bot', 'nikah', 'allah'])
      ok((await free(x)) === 'taken', `kept: ${x}`);
    for (const x of ['yusuf_almere', 'yusuf85', 'yusuf_5', 'maryam_k', 'amina', 'amin_nl', 'rashidov', 'safiya', 'timur', 'modi', 'ilgiz', 'teamur', 'adminur', 'muslim_nl', 'news_fan'])
      ok((await free(x)) === 'ok', `free: ${x}`);
    ok((await free('a')) === 'bad' && (await free('.abc')) === 'bad', 'a wrong nick is still wrong');
    ok((await one('select lm_nick_free(null, $1)', ['zz_probe'])) === 'ok' && (await one('select lm_nick_free(null, $1)', ['admin'])) === 'taken', 'before there is a profile');
    ok((await set(A, { nick: 'support' })) === 'nick_taken' && (await one('select nick from users where uid = $1', [A.uid])) === null, 'the server refuses to save a kept nick');
    ok((await set(A, { nick: 'timur', name: 'Тимур' })) === 'ok' && (await free('timur', B)) === 'taken', 'an ordinary nick is saved');
    await D.query(`update users set nick = 'yusuf' where uid = $1`, [B.uid]);
    ok((await free('yusuf', B)) === 'ok' && (await set(B, { nick: 'yusuf', bio: 'x' })) === 'ok', 'whoever holds one already keeps it and can save the profile');
    ok((await set(B, { nick: 'yusuf85' })) === 'ok' && (await set(B, { nick: 'yusuf' })) === 'nick_taken', 'once given up it does not come back');
    await D.query(`update lm_nick_reserved set for_uid = $1 where shown = 'support'`, [A.uid]);
    ok((await set(A, { nick: 'support' })) === 'ok' && (await free('support', B)) === 'taken', 'an official account takes the nick kept for it');
    for (const r of ['anon', 'authenticated']) { await D.query('savepoint s'); await D.query(`set local role ${r}`); ok(await D.query('select * from lm_nick_reserved').then(() => false, () => true), `${r}: the list is closed`); await D.query('rollback to savepoint s'); }
    console.log(`${n} checks passed`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
