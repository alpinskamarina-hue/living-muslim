// The marks of «Стратегия» (supabase/strategy.sql): only the super-admin, one row per key. Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/strategy.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: process.env.LM_HOST || '/tmp', port: Number(process.env.LM_PORT || 5455), user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const as = async (email, sql, args = []) => {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated' } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try { const r = (await D.query(sql, args)).rows[0]; await D.query('reset role'); await D.query('release savepoint c'); return r?.r; } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
};
const O = process.env.LM_OWNER || 'owner@t.dev', X = 'stranger@t.dev';
const get = (e) => as(e, 'select public.lm_strategy_get() r'), set = (e, k, v) => as(e, 'select public.lm_strategy_set($1, $2::jsonb) r', [k, v === null ? null : JSON.stringify(v)]);
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query('delete from lm_strategy');
    ok(JSON.stringify(await get(O)) === '{}', 'empty');
    ok((await set(O, 'i:2.6', { note: 'раз' })) === true && (await set(O, 'i:2.10', { done: '2027-01-05' })) === true && (await set(O, 'm:2027-01', { at: 'x' })) === true && (await set(O, 'n:links', { n: 3 })) === true, 'saves');
    ok((await get(O))['i:2.6'].note === 'раз' && Object.keys(await get(O)).length === 4, 'reads');
    ok((await set(O, 'i:2.6', null)) === true && !('i:2.6' in (await get(O))), 'null removes');
    ok((await set(O, 'zzz', {})).err && (await set(O, 'i:2.6', [1])).err && (await set(O, 'i:2.6', { t: 'я'.repeat(20001) })).err, 'bad keys and values are refused');
    ok((await get(X)) === null && (await set(X, 'i:2.6', { note: 'чужой' })) === null && !('i:2.6' in (await get(O))), 'a stranger: nothing');
    ok((await get('')).err && (await set('', 'i:2.6', {})).err && (await as(O, 'select 1 r from public.lm_strategy')).err, 'no guests, no direct table');
    console.log(`ALL OK ${n}`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
