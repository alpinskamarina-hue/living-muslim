// «Сухур и ифтар на почту» in the database (supabase/ramadan-letters.sql): its own consent, only the letters of Ramadan.
// Run: a NEW empty local Postgres database (host /tmp, port 5455): node tests/ramadan-letters.sql.cjs   (LM_DB=<its name>)
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const sql = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const fn = (file, name) => sql(`../supabase/${file}`).match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`))[0];
const ID = '11111111-1111-1111-1111-111111111111';
async function rpc(name, args = {}, email = '') {
  const k = Object.keys(args);
  await db.query('begin'); await db.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  await db.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [email ? JSON.stringify({ email, sub: ID }) : '', email ? ID : '']);
  try { const r = await db.query(`select to_json(public.${name}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, Object.values(args)); await db.query('commit'); return r.rows[0].r; }
  catch (e) { await db.query('rollback'); return { err: e.message }; }
}
const row = async (e) => (await db.query('select * from mail_prefs where email = $1', [e])).rows[0];
(async () => {
  await db.connect();
  if ((await db.query(`select to_regclass('public.mail_prefs') t`)).rows[0].t) throw new Error('the database must be new and empty');
  await db.query(sql('e2e-pre.sql'));
  await db.query(`alter table auth.users add if not exists email_confirmed_at timestamptz; alter table auth.users add if not exists raw_user_meta_data jsonb;
    create table lm_config(key text primary key, val text); insert into lm_config values ('push_secret', 's'); create table lm_admins(email text primary key);
    create table lm_consent(user_id uuid, lang text, at timestamptz);
    create table lm_rate(kind text, ip text, hour timestamptz, n int, primary key (kind, ip, hour));`);
  for (const [f, n] of [['hakim.sql', '_lm_secret_ok'], ['admin.sql', '_lm_is_admin'], ['bot-guard.sql', '_lm_ip'], ['bot-guard.sql', '_lm_rate_take'], ['bot-guard.sql', '_lm_bot_guard']]) await db.query(fn(f, n));
  await db.query(sql('../supabase/mail.sql')); await db.query(sql('../supabase/mail-letters.sql'));
  await db.query(`insert into mail_prefs(email, news, news_at) values ('old@x.y', true, now())`);
  await db.query(sql('../supabase/mail-yes.sql')); await db.query(sql('../supabase/ramadan-letters.sql')); await db.query(sql('../supabase/ramadan-letters.sql'));
  await db.query(`insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data) values ('${ID}', 'Ram@x.y', now(), '{"name":"Тимур"}'), (gen_random_uuid(), 'old@x.y', now(), '{}'), (gen_random_uuid(), 'fri@x.y', now(), '{}')`);
  await db.query(`insert into mail_prefs(email, remind) values ('fri@x.y', true)`); await db.query(`insert into lm_admins values ('own@x.y')`);
  let r = await row('old@x.y'); ok(r.news && !r.remind && r.ram === null, 'an existing consent is the same', r);
  r = await rpc('lm_mail_ramadan', { p: '{"city":"kazan"}' }); ok(r?.err, 'a guest cannot', r);
  ok((await rpc('lm_mail_me', {}, 'ram@x.y')).ram === null, 'not asked yet');
  r = await rpc('lm_mail_ramadan', { p: JSON.stringify({ city: 'kazan', lang: 'en', tz: 'Europe/Moscow', name: 'Tim' }) }, 'ram@x.y'); let n = await row('ram@x.y');
  ok(r.ram === 'kazan' && !n.remind && !n.news && n.ram_at && n.she && n.lang === 'en' && n.name === 'Tim', 'one press: only Ramadan, with its date', n);
  await rpc('lm_mail_ramadan', { p: JSON.stringify({ city: "x'; drop", she: false }) }, 'ram@x.y'); n = await row('ram@x.y'); ok(n.ram === '' && n.she === false && n.lang === 'en', 'a strange city is no city', n);
  r = await rpc('lm_mail_list', { p_secret: 's' }); ok(r.length === 3 && r.find((x) => x.email === 'ram@x.y').ram === '' && r.find((x) => x.email === 'fri@x.y').ram === null, 'the sender sees them', r); ok(await rpc('lm_mail_list', { p_secret: 'no' }) === null, 'only the sender');
  await db.query(`insert into mail_fridays(day, d, st) values ('2027-02-01', '{"r":"week"}', 'ok'), ('2027-02-05', '{"m":1}', 'ok'), ('2027-02-27', '{"r":"ten"}', 'wait')`);
  const claim = (e, k) => rpc('lm_mail_claim', { p_secret: 's', p_email: e, p_key: k });
  ok(await claim('ram@x.y', 'fri:2027-02-01') === true && await claim('ram@x.y', 'fri:2027-02-01') === false, 'the letter of Ramadan, once');
  ok(await claim('ram@x.y', 'fri:2027-02-05') === false && await claim('ram@x.y', 'back2:2027-02-01') === false, 'no Friday letter, no reminders'); ok(await claim('ram@x.y', 'fri:2027-02-27') === false, 'not approved');
  ok(await claim('old@x.y', 'fri:2027-02-01') && await claim('fri@x.y', 'fri:2027-02-05') && await claim('fri@x.y', 'back2:2027-02-01'), 'the others as before');
  r = await rpc('lm_admin_letters', {}, 'own@x.y'); ok(r.ram === 1 && r.week === 1 && r.month === 1 && r.list.find((x) => x.day === '2027-02-01').sent === 2, 'the owner sees the numbers', r); ok(await rpc('lm_admin_letters', {}, 'ram@x.y') === null, 'nobody else');
  await rpc('lm_mail_click', { p_tok: n.tok, p_act: 'stop' }); n = await row('ram@x.y'); ok(n.ram === null && n.stopped_at, '«Отписаться» stops these too', n);
  r = (await db.query(`select has_function_privilege('anon', 'public.lm_mail_ramadan(jsonb)', 'execute') a, has_function_privilege('anon', 'public.lm_admin_letters(date, text, jsonb)', 'execute') b, has_table_privilege('anon', 'mail_prefs', 'select') t`)).rows[0]; ok(!r.a && !r.b && !r.t, 'no access for guests', r);
  await db.end(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
