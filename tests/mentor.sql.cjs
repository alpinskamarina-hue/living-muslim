// «Наставник» in the database (supabase/mentor.sql): who is counted, what is never kept, the alarms, the check of Хаким.
// Run: a NEW empty local Postgres database (host /tmp, port 5455): LM_DB=<its name> node tests/mentor.sql.cjs
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const sql = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const fn = (file, name) => sql(`../supabase/${file}`).match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`))[0];
async function rpc(name, args = {}, email = '') {
  const k = Object.keys(args);
  await db.query('begin');
  await db.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [email ? JSON.stringify({ email }) : '']);
  try { const r = await db.query(`select to_json(public.${name}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, Object.values(args)); await db.query('commit'); return r.rows[0].r; }
  catch (e) { await db.query('rollback'); return { err: e.message }; }
}
const S = { p_secret: 's' }, OWNER = 'owner@test.dev';
const note = (u, p = {}) => rpc('lm_mt_note', { ...S, p_key: `u:${u}`, p: JSON.stringify({ kind: 'chat', topic: 'personal', res: 'ok', ...p }) });
const back = (d) => db.query(`update lm_mt_days set day = day - ${d}; `).then(() => db.query(`update lm_mt_marks set day = day - ${d}`)).then(() => db.query(`update lm_mt_dirs set day = day - ${d}`));
(async () => {
  await db.connect();
  if ((await db.query(`select to_regclass('public.lm_mt_days') t`)).rows[0].t) throw new Error('the database must be new and empty');
  await db.query(sql('e2e-pre.sql'));
  await db.query(`create table lm_config(key text primary key, val text); insert into lm_config values ('push_secret', 's');
    create table lm_admins(email text primary key); insert into lm_admins values ('${OWNER}');
    create table if not exists learn_rules(id serial, t text, kind text, status text, agent text);
    create table if not exists learn_docs(id serial, body text, why text, kind text, status text, agent text, created_at timestamptz default now());`);
  for (const [f, n] of [['hakim.sql', '_lm_secret_ok'], ['admin.sql', '_lm_is_admin']]) await db.query(fn(f, n));
  await db.query(sql('../supabase/mentor.sql')); await db.query(sql('../supabase/mentor.sql'));
  ok(true, 'the file runs, and runs again');
  ok((await rpc('lm_mt_note', { p_secret: 'x', p_key: 'u:abcd', p: '{}' })) === null && (await rpc('lm_mt_learn', { p_secret: 'x' })) === null && (await rpc('lm_mt_morning', { p_secret: 'x' })) === null, 'a wrong secret does nothing');
  ok((await rpc('lm_admin_mt', {}, 'man@test.dev')) === null, 'the room is not for a person');
  ok(/permission denied/.test((await rpc('lm_admin_mt')).err || ''), 'nor for a guest');
  for (const t of ['lm_mt_days', 'lm_mt_dirs', 'lm_mt_marks', 'lm_mt_state']) {
    const r = await db.query('begin').then(() => db.query('set local role authenticated')).then(() => db.query(`select * from ${t}`)).then(() => 'read').catch((e) => e.message); await db.query('rollback');
    ok(/permission denied/.test(r), `${t} is closed`, r);
  }
  // counting
  await note('one1', { kind: 'plan', dirs: ['umrah', 'books'] }); await note('one1'); await note('one1', { topic: 'app', res: 'weak', q: 'Как перенести дело?', note: 'Общие слова.' }); await note('two2', { sad: true });
  let t = (await rpc('lm_admin_mt', {}, OWNER)).today;
  ok(t.n === 2 && t.plans === 1 && t.q === 3 && t.bad === 1 && t.sad === 1 && t.dirs.length === 2, 'people, plans, answers, services', t);
  // privacy
  await note('two2', { res: 'wrong', q: 'Личное', note: 'Личное' }); await note('two2', { topic: 'app', res: 'ok', q: 'Хорошо' });
  ok((await db.query(`select count(*)::int n from lm_mt_marks where q in ('Личное', 'Хорошо')`)).rows[0].n === 0, 'words of a personal talk and of a good answer are not kept');
  ok(/lm_mt_marks_private/.test(await db.query(`insert into lm_mt_marks(day, topic, res, q) values (now()::date, 'personal', 'ok', 'x')`).then(() => 'in').catch((e) => e.message)), 'and cannot be');
  const cols = (await db.query(`select table_name || '.' || column_name c from information_schema.columns where table_name in ('lm_mt_marks', 'lm_mt_dirs')`)).rows.map((x) => x.c);
  ok(!cols.some((c) => /\.(key|at|uid|vid)$/.test(c)), 'an answer and a service are not tied to a person', cols);
  ok((await note('d1x1', { danger: 'fatwa' })).first === true && (await note('d1x2', { danger: 'fatwa' })).first === false, 'a dangerous answer is told once a day');
  // silence
  let r = []; for (let i = 0; i < 4; i++) r.push(await rpc('lm_mt_fail', S));
  ok(r.map((x) => x.tell).join() === 'false,false,true,false', 'the third miss in a row tells, once', r);
  ok((await rpc('lm_admin_mt', {}, OWNER)).silent, 'the room shows it');
  ok((await note('one1')).back === true && (await note('one1')).back === false, 'an answer ends it, once');
  // the check of Хаким
  ok(JSON.stringify(await rpc('lm_mt_probe', S)) === '{}', 'no check yet');
  await rpc('lm_mt_probe', { ...S, p: JSON.stringify({ at: 'x', ok: false, bad: 1 }) });
  ok((await rpc('lm_mt_probe', { ...S, p: JSON.stringify({ at: 'y', ok: true }) })).bad === 1 && (await rpc('lm_mt_probe', S)).ok === true, 'the check gives the one before it');
  // morning
  await back(1); r = await rpc('lm_mt_morning', S);
  ok(r.day.n === 4 && r.new.length === 1 && r.new[0].q === 'Как перенести дело?', 'yesterday for the digest', [r.day, r.new]);
  ok((await rpc('lm_mt_set', { ...S, p_ids: [r.new[0].id], p_st: 'task', p_task: 'mt1' })) === 1 && (await rpc('lm_mt_morning', S)).new.length === 0 && (await rpc('lm_mt_morning', S)).open[0].task === 'mt1', 'given to Claude');
  // training
  await db.query(`insert into learn_rules(t, kind, status, agent) values ('Своё', 'do', 'on', 'mentor'), ('Чужое', 'do', 'on', 'all'), ('Команда', 'do', 'on', 'hakim'), ('Ждёт', 'do', 'new', 'mentor')`);
  r = await rpc('lm_mt_learn', S); ok(r.rules.length === 1 && r.rules[0].t === 'Своё', 'only its own accepted rules', r);
  ok((await db.query(`select _lm_learn_agent('mentor') a, _lm_learn_agent('muallim') b, _lm_learn_agent('x') c`)).rows[0].a === true, 'it has its own shelf in «Обучение»');
  await db.end(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
