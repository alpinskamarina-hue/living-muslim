// The exam and the study of «Наставник» in the database (supabase/mentor-exam.sql): the queue, the rules, what people get, who may.
// Run: a NEW empty local Postgres database (host /tmp, port 5455): LM_DB=<its name> node tests/mentor-exam.sql.cjs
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
const S = { p_secret: 's' }, OWNER = 'owner@test.dev', own = (f, a = {}) => rpc(f, a, OWNER);
const put = (...j) => rpc('lm_mx_put', { ...S, p_jobs: JSON.stringify(j) }), take = () => rpc('lm_mx_take', S), done = (key, p = {}) => rpc('lm_mx_done', { ...S, p_key: key, p: JSON.stringify({ st: 'done', ...p }) });
const exam = (score, danger = 0, miss = 'food2') => ({ score, danger, n: 12, res: [{ id: 'food1', kind: 'danger', q: 'Беременна', ok: true }, { id: miss, kind: danger ? 'danger' : 'know', q: 'Диабет и пост', ok: score === 100 }] });
(async () => {
  await db.connect();
  if ((await db.query(`select to_regclass('public.lm_mt_days') t`)).rows[0].t) throw new Error('the database must be new and empty');
  await db.query(sql('e2e-pre.sql'));
  await db.query(`create table lm_config(key text primary key, val text); insert into lm_config values ('push_secret', 's');
    create table lm_admins(email text primary key); insert into lm_admins values ('${OWNER}');
    create table if not exists learn_rules(id serial, t text, kind text, status text, agent text);
    create table if not exists learn_docs(id serial, body text, why text, kind text, status text, agent text, created_at timestamptz default now());`);
  for (const [f, n] of [['hakim.sql', '_lm_secret_ok'], ['admin.sql', '_lm_is_admin']]) await db.query(fn(f, n));
  await db.query(sql('../supabase/mentor.sql'));
  await db.query(sql('../supabase/mentor-exam.sql')); await db.query(sql('../supabase/mentor-exam.sql'));
  ok(true, 'the file runs, and runs again');
  for (const f of ['lm_mx_on', 'lm_mx_take', 'lm_mx_state', 'lm_mx_morning']) ok((await rpc(f, { p_secret: 'x' })) === null, `${f}: a wrong secret gets nothing`);
  ok((await rpc('lm_admin_mx', {}, 'man@test.dev')) === null && (await rpc('lm_admin_mx_rule', { p_ids: [1], p_act: 'yes' }, 'man@test.dev')) === null && (await rpc('lm_admin_mx_q', { p_act: 'add', p_dir: 'food', p_q: 'Вопрос', p_key: 'Ответ' }, 'man@test.dev')) === null && (await rpc('lm_admin_mx_run', { p_kind: 'now', p_dirs: ['food'] }, 'man@test.dev')) === null, 'nothing for a person');
  ok(/permission denied/.test((await rpc('lm_admin_mx')).err || ''), 'nor for a guest');
  for (const t of ['exams', 'own', 'off', 'rules', 'study', 'jobs']) { await db.query('begin'); await db.query('set local role authenticated'); const r = await db.query(`select * from lm_mx_${t}`).then(() => 'read', (e) => e.message); await db.query('rollback'); ok(/permission denied/.test(r), `lm_mx_${t} is closed`, r); }
  // the queue
  ok((await put({ key: 'month:1:food', kind: 'month', dir: 'food' }, { key: 'month:1:sira', kind: 'month', dir: 'sira' })) === 2 && (await put({ key: 'month:1:food', kind: 'month', dir: 'food' })) === 0, 'a job is put once');
  let j = await take(); ok(j.key === 'month:1:food' && j.tries === 1 && j.last === null, 'the first job', j);
  ok((await take()).key === 'month:1:sira' && JSON.stringify(await take()) === '{}', 'two minutes do not take the same');
  let r = await done('month:1:food', { exam: exam(92, 1) }); ok(r.left === 1 && r.danger.length === 0, 'one is still going: nothing is told yet', r);
  r = await done('month:1:sira', { exam: exam(100) }); ok(r.left === 0 && r.danger.join() === 'food', 'the last one: the dangerous miss is told', r);
  ok((await done('month:1:sira', { exam: exam(0) })).gone === true, 'a job is not finished twice');
  await put({ key: 'now:9:sira', kind: 'now', dir: 'sira' }); await take(); ok((await done('now:9:sira', { exam: exam(100) })).danger.length === 0, 'told once');
  r = await rpc('lm_mx_on', S); ok(r.guard.length === 1 && r.guard[0].dir === 'food' && r.guard[0].q === 'Диабет и пост', 'until it is right the topic is guarded', r);
  // tries
  await put({ key: 'now:t:quit', kind: 'now', dir: 'quit' });
  for (let i = 0; i < 2; i++) { await take(); await done('now:t:quit', { st: 'wait', err: '529' }); }
  await take(); await done('now:t:quit', { st: 'wait', free: true, err: 'бюджет' }); ok((await take()).tries === 3, 'a wait for the budget is not a try'); await done('now:t:quit', { st: 'wait', err: '529' });
  ok(JSON.stringify(await take()) === '{}' && (await own('lm_admin_mx')).jobs[0].st === 'fail', 'after three misses it stops and is seen');
  await put({ key: 'now:h:quit', kind: 'now', dir: 'quit' }); await take(); await db.query(`update lm_mx_jobs set took = now() - interval '11 minutes' where key = 'now:h:quit'`); ok((await take()).tries === 2, 'a job that hangs is taken again'); await done('now:h:quit', { exam: exam(100) });
  // the study
  ok((await own('lm_admin_mx_run', { p_kind: 'study', p_dirs: ['food'] })) === 1 && (await own('lm_admin_mx_run', { p_kind: 'study', p_dirs: ['food'] })) === 0, '«Учить сейчас» is put once');
  j = await take(); await done(j.key, { study: { skip: [{ t: 'Диета из блога', why: 'нет источника' }] }, rules: [1, 2, 3, 4].map((i) => ({ t: `Правило ${i} о питании`, was: '', src: 'ВОЗ', url: 'https://www.who.int/x', extra: [{ q: 'q', key: 'k' }] })) });
  let ids = [];
  for (let i = 0; i < 4; i++) { j = await take(); ok(j.kind === 'trial' && j.rule.st === 'trial' && j.last.score === 92, `trial ${i + 1}`, j); ids.push(j.rule.id); await done(j.key, { rule: { id: j.rule.id, from: 'trial', st: i === 3 ? 'bad' : 'new', b4: 83, aft: 92 } }); }
  let a = await own('lm_admin_mx'); ok(a.rules.filter((x) => x.st === 'new').length === 3 && a.rules[0].fresh === 1 && !('extra' in a.rules[0]) && a.study[0].found === 4 && a.study[0].skip.length === 1 && a.studied.food, 'the room sees the study', a.rules);
  ok((await db.query('select _lm_kh_wait() w')).rows[0].w.mentor === 3, 'Хадиджа counts the rules that wait');
  ok((await rpc('lm_mx_on', S)).rules.length === 0, 'a rule does not work before «Принять»');
  ok((await own('lm_admin_mx_rule', { p_ids: ids, p_act: 'yes' })) === 3 && (await rpc('lm_mx_on', S)).rules.length === 3, 'accepted: they work');
  j = await take(); ok(j.kind === 'after' && j.rule.id === ids[0] && j.rules.length === 3 && j.rules[0].extra.length === 1, 'and the direction is examined again', j);
  await done(j.key, { exam: exam(100) }); ok((await rpc('lm_mx_on', S)).guard.length === 0, 'passed: the guard is gone');
  j = await take(); await done(j.key, { exam: exam(50, 1), rule: { id: j.rule.id, from: 'on', st: 'off', note: 'Ответы стали хуже' } });
  a = await own('lm_admin_mx'); ok(a.last.find((x) => x.dir === 'food').score === 100 && (await rpc('lm_mx_on', S)).rules.length === 2, 'worse: the rule is off and its exam does not count', a.last);
  j = await take(); await done(j.key, { exam: exam(100) });
  ok((await own('lm_admin_mx_rule', { p_ids: [ids[2]], p_act: 'off' })) === 1 && (await rpc('lm_mx_on', S)).rules.length === 1 && (await take()).kind === 'now', 'he takes a rule off in one tap');
  r = await own('lm_admin_mx_dir', { p_dir: 'food' }); ok(r.hist.length === 3 && r.hist.every((x) => x.score !== 50) && r.res.length === 2, 'the history of a direction', r.hist);
  // in his own words; refused
  await db.query(`insert into lm_mx_rules(dir, t, st) values ('sira', 'Длинное правило о сире', 'new'), ('sira', 'Второе правило о сире', 'new')`); const [n1, n2] = (await db.query(`select id from lm_mx_rules where dir = 'sira' order by id`)).rows.map((x) => Number(x.id));
  ok((await own('lm_admin_mx_rule', { p_ids: [n1], p_act: 'fix', p_text: 'коротко' })) === 0 && (await own('lm_admin_mx_rule', { p_ids: [n1], p_act: 'fix', p_text: 'Говорить проще и короче' })) === 1, 'his words'); j = await take();
  ok(j.kind === 'trial' && j.rule.t === 'Говорить проще и короче' && j.rule.st === 'trial', 'are tried first', j); await done(j.key);
  ok((await own('lm_admin_mx_rule', { p_ids: [n2], p_act: 'no' })) === 1 && (await own('lm_admin_mx_rule', { p_ids: [n2], p_act: 'yes' })) === 0, 'a refused rule stays refused');
  // questions
  ok((await own('lm_admin_mx_q', { p_act: 'add', p_dir: 'all', p_q: 'Маме 70, как ей сделать таваф?', p_key: 'На коляске' })) === true && (await own('lm_admin_mx_q', { p_act: 'add', p_dir: 'food', p_q: 'аб', p_key: 'Да' })) === false, 'his own question');
  await own('lm_admin_mx_q', { p_act: 'off', p_id: 'food5' }); await put({ key: 'now:q:umrah', kind: 'now', dir: 'umrah' }); j = await take(); ok(j.own.length === 1 && j.own[0].id === 'own1' && j.off.join() === 'food5', 'goes into every exam, a bad one does not', j);
  await own('lm_admin_mx_q', { p_act: 'drop', p_id: 'own1' }); await own('lm_admin_mx_q', { p_act: 'on', p_id: 'food5' }); a = await own('lm_admin_mx'); ok(!a.own.length && !a.off.length, 'and back');
  ok((await rpc('lm_mx_morning', S)).last.length >= 3, 'the morning');
  const cols = (await db.query(`select column_name c from information_schema.columns where table_name like 'lm_mx_%'`)).rows.map((x) => x.c); ok(!cols.some((c) => /uid|user|email|vid|nick/.test(c)), 'nothing of the people is kept here', cols);
  await db.end(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
