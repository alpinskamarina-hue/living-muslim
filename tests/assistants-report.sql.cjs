// «Хадиджа следит за Юсуфом и Марьям» in the database (supabase/assistants-report.sql): who is counted, what is never kept, the alarms.
// Run: a NEW empty local Postgres database (host /tmp, port 5455): LM_DB=<its name> node tests/assistants-report.sql.cjs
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
const S = { p_secret: 's' }, OWNER = 'owner@test.dev', U = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const note = (key, p = {}) => rpc('lm_ar_note', { ...S, p_key: key, p: JSON.stringify({ who: 'yusuf', topic: 'signin', res: 'ok', ...p }) });
const user = (n, email, created, signed = true) => db.query(`insert into auth.users(id, email, created_at, last_sign_in_at) values ($1, $2, now() + $3::interval, ${signed ? 'now()' : 'null'})`, [U(n), email, created]);
const nick = (n, nk) => db.query(`insert into users(uid, auth_id, nick) values (gen_random_uuid(), $1, $2)`, [U(n), nk]);
const back = (d) => db.query(`update lm_ar_days set day = day - $1::int, at = at - $1 * interval '1 day'; `, [d]).then(() => db.query(`update lm_ar_marks set day = day - $1::int`, [d]));
const wipe = () => db.query('truncate lm_ar_days, lm_ar_marks, lm_ar_weeks; update lm_ar_state set fails = 0, pings = 0, since = null, told = null, told_reg = null');

(async () => {
  await db.connect();
  if ((await db.query(`select to_regclass('public.lm_ar_days') t`)).rows[0].t) throw new Error('the database must be new and empty');
  await db.query(sql('e2e-pre.sql'));
  await db.query(`alter table auth.users add last_sign_in_at timestamptz;
    create table lm_config(key text primary key, val text); insert into lm_config values ('push_secret', 's');
    create table lm_admins(email text primary key); insert into lm_admins values ('${OWNER}');
    create table users(uid uuid primary key, auth_id uuid, nick text);
    create table visits(vid text, first_at timestamptz);
    create table lm_nudge_steps(vid text primary key, uid uuid);`);
  for (const [f, n] of [['hakim.sql', '_lm_secret_ok'], ['admin.sql', '_lm_is_admin']]) await db.query(fn(f, n));
  await db.query(sql('../supabase/assistants-report.sql')); await db.query(sql('../supabase/assistants-report.sql'));
  ok(true, 'the file runs, and runs again');

  // doors
  ok((await rpc('lm_ar_note', { p_secret: 'x', p_key: 'v:abcd', p: '{}' })) === null, 'a wrong secret does nothing');
  ok((await rpc('lm_admin_ar', {}, 'man@test.dev')) === null, 'the report is not for a person');
  ok(/permission denied/.test((await rpc('lm_admin_ar')).err || ''), 'nor for a guest');
  for (const t of ['lm_ar_days', 'lm_ar_marks', 'lm_ar_state', 'lm_ar_weeks']) {
    const r = await db.query('begin').then(() => db.query('set local role anon')).then(() => db.query(`select * from ${t}`)).then(() => 'read').catch((e) => e.message); await db.query('rollback');
    ok(/permission denied/.test(r), `${t} is closed`, r);
  }

  // people
  await user(1, 'old@x.dev', '-30 days'); await nick(1, 'old');
  await note(`u:${U(1)}`); await note(`u:${U(1)}`, { res: 'unknown', q: 'Как поменять почту?', note: 'Общие слова.' });
  await db.query(`insert into visits values ('oldguest', now() - interval '20 days')`);
  await note('v:oldguest', { who: 'maryam' });
  await note('v:newguest'); await note('v:newguest', { sad: true, q: 'Не пришёл код', note: 'Дал один и тот же совет.' });
  await db.query(`insert into lm_nudge_steps values ('newguest', $1)`, [U(2)]);
  let r = await rpc('lm_admin_ar', {}, OWNER); let t = r.today;
  ok(t.n === 3 && t.fresh === 1 && t.acct === 0 && t.nick === 0 && t.sad === 1 && t.q === 5 && t.bad === 1, 'three people, one newcomer', t);
  ok(t.by[0].who === 'yusuf' && t.by[0].n === 2 && t.by[0].q === 4 && t.by[0].bad === 1 && t.by[1].n === 1, 'by assistant', t.by);
  ok(t.why.length === 1 && t.why[0].q === 'Не пришёл код', 'why unhappy', t.why);
  // the guest signs in, takes a nick, writes from the account: still one person
  await user(2, 'new@x.dev', '1 second'); await nick(2, 'novy'); await note(`u:${U(2)}`);
  t = (await rpc('lm_admin_ar', {}, OWNER)).today;
  ok(t.n === 3 && t.fresh === 1 && t.acct === 1 && t.nick === 1, 'the guest who signed in is one person with a new account and a nick', t);
  await user(3, 'half@x.dev', '1 second', false); await db.query(`insert into lm_nudge_steps values ('halfway', $1)`, [U(3)]); await note('v:halfway');
  t = (await rpc('lm_admin_ar', {}, OWNER)).today;
  ok(t.n === 4 && t.acct === 1, 'an address without the code is not an account', t);
  await user(9, OWNER, '-90 days'); await db.query(`insert into lm_nudge_steps values ('ownervid', $1)`, [U(9)]);
  r = await note('v:ownervid'); t = (await rpc('lm_admin_ar', {}, OWNER)).today;
  ok(r.skip === true && t.n === 4, 'the owner on the landing is not counted', [r, t.n]);

  // privacy
  await note('v:private1', { topic: 'faith', res: 'wrong', danger: 'hadith', sad: true, q: 'Личное', note: 'Личное' });
  let m = (await db.query(`select * from lm_ar_marks where topic = 'faith'`)).rows[0];
  ok(m.q === '' && m.note === '' && m.st === '', 'words of a personal talk are not kept', m);
  ok(/lm_ar_marks_private/.test(await db.query(`insert into lm_ar_marks(day, topic, res, q) values (now()::date, 'faith', 'ok', 'x')`).then(() => 'in').catch((e) => e.message)), 'and cannot be');
  await note('v:goodone1', { q: 'Хороший вопрос', note: 'x' });
  ok((await db.query(`select count(*)::int n from lm_ar_marks where q = 'Хороший вопрос'`)).rows[0].n === 0, 'a good answer keeps no words');
  const cols = (await db.query(`select column_name c from information_schema.columns where table_name = 'lm_ar_marks'`)).rows.map((x) => x.c);
  ok(!cols.some((c) => ['key', 'at', 'vid', 'uid'].includes(c)), 'an answer is not tied to a person or an hour', cols);
  ok((await note('v:dang0001', { danger: 'price' })).first === true && (await note('v:dang0002', { danger: 'price' })).first === false, 'a dangerous answer is told once a day');

  // silence
  await wipe();
  r = [await rpc('lm_ar_fail', S), await rpc('lm_ar_fail', S), await rpc('lm_ar_fail', S), await rpc('lm_ar_fail', S)];
  ok(r.map((x) => x.tell).join() === 'false,false,true,false', 'the third miss in a row tells, once', r);
  ok((await rpc('lm_admin_ar', {}, OWNER)).silent, 'the report shows it');
  ok((await rpc('lm_ar_up', S)).told === true, 'our check alone does not end it');
  ok((await note('v:again001')).back === true && (await note('v:again001')).back === false, 'an answer ends it, once');
  await rpc('lm_ar_fail', S); await note('v:again001'); await rpc('lm_ar_fail', S); r = await rpc('lm_ar_fail', S);
  ok(r.tell === false && r.fails === 2, 'misses with an answer between do not add up', r);
  await wipe(); await rpc('lm_ar_fail', S); await rpc('lm_ar_fail', S); await db.query(`update lm_ar_state set since = now() - interval '13 hours'`);
  ok((await rpc('lm_ar_fail', S)).tell === false, 'nor do yesterday’s');
  await wipe(); for (let i = 0; i < 2; i++) await rpc('lm_ar_fail', { ...S, p_ping: true }); await rpc('lm_ar_up', S);
  ok((await rpc('lm_ar_fail', { ...S, p_ping: true })).tell === false, 'a passed check clears failed checks');
  await rpc('lm_ar_fail', { ...S, p_ping: true }); ok((await rpc('lm_ar_fail', { ...S, p_ping: true })).tell === true, 'three failed checks tell');
  ok((await rpc('lm_ar_up', { ...S, p_all: true })).back === true, 'a test answer ends it');

  // morning
  await wipe(); await db.query('delete from lm_nudge_steps');
  for (let i = 0; i < 9; i++) await note(`v:fresh00${i}`, { res: i < 3 ? 'unknown' : 'ok', q: `Вопрос ${i}`, note: 'n' });
  await back(1);
  r = await rpc('lm_ar_morning', S);
  ok(r.day.n === 9 && r.day.bad === 3 && r.new.length === 3 && r.noreg === false, 'yesterday; nine newcomers are not enough', [r.day.n, r.noreg]);
  await note('v:today001'); r = await rpc('lm_ar_morning', S); ok(r.noreg === false && r.day.n === 9, 'today does not count yet');
  await back(1); r = await rpc('lm_ar_morning', S); ok(r.noreg === true, 'ten newcomers, no account');
  ok((await rpc('lm_ar_morning', S)).noreg === false, 'told once a week');
  ok(r.three.q === 10 && r.three.bad === 3, 'three days', r.three);

  // tasks and the week
  const ids = r.new.map((x) => x.id);
  ok((await rpc('lm_ar_set', { ...S, p_ids: ids, p_st: 'task', p_task: 'ar1' })) === 3 && (await rpc('lm_ar_open', S)).length === 3 && (await rpc('lm_ar_morning', S)).new.length === 0, 'given to Claude');
  await rpc('lm_ar_set', { ...S, p_ids: [ids[0]], p_st: 'ok', p_try: true });
  r = await rpc('lm_admin_ar', {}, OWNER); ok(r.marks.length === 3 && r.marks.some((x) => x.st === 'ok' && x.tries === 1 && x.task === 'ar1'), 'the cards', r.marks);
  const wk = (await db.query(`select (date_trunc('week', now() at time zone 'Europe/Amsterdam')::date - 7)::text d`)).rows[0].d;
  ok((await rpc('lm_ar_week_put', { ...S, p_wk: wk, p: JSON.stringify({ better: 'b', idea: 'i' }) })) === true && (await rpc('lm_ar_week_put', { ...S, p_wk: wk, p: '{}' })) === false, 'the week is written once');
  ok((await rpc('lm_ar_morning', S)).have === true, 'and known');
  r = await rpc('lm_admin_ar', {}, OWNER); ok(r.week.idea === 'i' && r.week.sum && r.week.prev, 'the owner sees it');
  ok((await rpc('lm_admin_ar_idea', { p_wk: wk, p_yes: true }, OWNER)) === true && (await rpc('lm_admin_ar_idea', { p_wk: wk, p_yes: false }, OWNER)) === false, 'the idea is answered once');
  ok((await rpc('lm_admin_ar_idea', { p_wk: wk, p_yes: true }, 'man@test.dev')) === null, 'by the owner only');
  await db.end(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
