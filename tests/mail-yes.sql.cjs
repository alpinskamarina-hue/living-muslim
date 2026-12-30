// «Да, пишите мне» in the database (supabase/mail-yes.sql): the key goes only to its owner, one press turns the letters on.
// Run: a NEW empty local Postgres database (host /tmp, port 5455): node tests/mail-yes.sql.cjs   (LM_DB=<its name>)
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
  await db.query(sql('../supabase/mail-yes.sql')); await db.query(sql('../supabase/mail-yes.sql'));
  let r = await row('old@x.y'); ok(r.news && !r.remind, 'runs twice, an existing consent is the same', r);
  r = await rpc('lm_mail_invite'); ok(r?.err, 'a guest gets no key', r);
  const k = await rpc('lm_mail_invite', {}, 'new@x.y'); r = await row('new@x.y'); ok(k === r.tok && !r.remind && !r.news, 'the key alone turns nothing on', [k, r]);
  ok((await rpc('lm_mail_invite', {}, 'new@x.y')) === k, 'the same key again');
  r = await rpc('lm_mail_yes', { p_tok: 'f'.repeat(32), p_tz: '', p_lang: 'ru' }); ok(r === null, 'a made-up key', r);
  r = await rpc('lm_mail_yes', { p_tok: k, p_tz: 'Asia/Almaty', p_lang: 'en' }); const n = await row('new@x.y');
  ok(r.remind === true && n.remind && n.remind_at && n.remind_src === 'welcome' && n.tz === 'Asia/Almaty' && n.lang === 'en' && n.seen && n.she && !n.news, 'one press: on, with its date and source', n);
  ok((await rpc('lm_mail_invite', {}, 'new@x.y')) === null, 'already on: no button');
  await rpc('lm_mail_remind', { p: JSON.stringify({ she: false, tz: 'Europe/Moscow', seen: '2026-12-01' }) }, 'new@x.y'); ok((await row('new@x.y')).she === false && (await row('new@x.y')).tz === 'Europe/Moscow', 'the app then writes the right wording');
  await rpc('lm_mail_click', { p_tok: k, p_act: 'stop' }); r = await rpc('lm_mail_me', {}, 'new@x.y'); ok(r.stopped === true && !r.remind, 'unsubscribed: the app knows', r);
  ok((await rpc('lm_mail_invite', {}, 'new@x.y')) === null, 'unsubscribed: no button');
  r = await rpc('lm_mail_me', {}, 'none@x.y'); ok(r.stopped === false && r.remind === false, 'nobody yet', r);
  r = (await db.query(`select has_function_privilege('anon', 'public.lm_mail_invite()', 'execute') a, has_table_privilege('anon', 'mail_prefs', 'select') t`)).rows[0]; ok(!r.a && !r.t, 'no access for guests', r);
  await db.end(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
