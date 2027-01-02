// The common counters of habits (supabase/habit-watch.sql) against a real local Postgres.
// Run: LM_DB=<a local database with supabase/*.sql, host /tmp, port 5455> node tests/habit-watch.sql.cjs
const { Client } = require('pg'); const fs = require('fs'), path = require('path');
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
(async () => {
  const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB }); await db.connect();
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/habit-watch.sql'), 'utf8');
  await db.query(sql); await db.query(sql); ok(true, 'the file runs, and runs again');
  await db.query(`truncate lm_hw; delete from lm_rate where kind = 'hw'`);
  await db.query('begin');
  const hit = async (p, ip = '9.9.9.9') => { await db.query('set local role anon'); await db.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'x-forwarded-for': ip })]); const r = (await db.query('select lm_hw_hit($1::jsonb) r', [JSON.stringify(p)])).rows[0].r; await db.query('reset role'); return r; };
  const all = async () => (await db.query('select m, k, w, n from lm_hw order by 1, 2, 3')).rows;
  const m = '2027-01';
  ok(await hit([{ k: 'quran', m, w: 0 }, { k: 'quran', m, w: 0 }, { k: 'own', m, w: 2 }]) === true, 'taken'); await hit([{ k: 'quran', m, w: 0 }]);
  let a = await all(); ok(a.length === 2 && a.find((x) => x.k === 'quran').n === 3, 'added up', a);
  ok(await hit([{ k: 'моя привычка', m, w: 0 }, { k: 'quran', m: '2026-12', w: 0 }, { k: 'quran', m: '2031-01', w: 0 }, { k: 'quran', m, w: 3 }, { k: 'quran', m, w: 'x' }, { k: 'quran' }, 5, null, 'x', [1]]) === true, 'nonsense does not break it');
  ok(JSON.stringify(await all()) === JSON.stringify(a), 'and is not counted', await all());
  for (const p of [null, {}, 'x', 5]) ok(await hit(p) === false, `not a list: ${JSON.stringify(p)}`);
  ok(await hit(Array.from({ length: 500 }, () => ({ k: 'quran', m, w: 0 }))) === false, 'too long');
  let last; for (let i = 0; i < 32; i++) last = await hit([{ k: 'dua', m, w: 0 }], '8.8.8.8'); a = await all();
  ok(last === false && a.find((x) => x.k === 'dua').n === 30, 'a limit for one address', a);
  await db.query('savepoint s'); let no = ''; try { await db.query('set local role anon'); await db.query('select * from lm_hw'); } catch (e) { no = e.message; } await db.query('rollback to s');
  ok(/permission denied/.test(no), 'nobody reads the table from outside', no);
  await db.query('rollback'); await db.query(`delete from lm_rate where kind = 'hw'`); await db.end();
  console.log(bad ? `${bad} FAILED` : 'ok'); process.exit(bad ? 1 : 0);
})();
