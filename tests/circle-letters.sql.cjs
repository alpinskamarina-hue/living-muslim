// «Тебя ждут в круге» in the database (supabase/circle-letters.sql): whose circles wait, and nothing more than a number.
// Run: a NEW empty local Postgres database (host /tmp, port 5455): node tests/circle-letters.sql.cjs   (LM_DB=<its name>)
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const sql = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const fn = (file, name) => sql(`../supabase/${file}`).match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`))[0];
const T = 'a'.repeat(32), id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const get = async (s = 's') => { await db.query('begin; set local role anon'); const r = await db.query('select public.lm_mail_circles($1) r', [s]); await db.query('commit'); return r.rows[0].r; };
const msg = (code, uid, ago, kind = 'text', del = false) => db.query(`insert into chat_msgs(code, uid, kind, body, deleted, created) values ($1, $2, $3, 'secret', $4, now() - $5::interval) returning id`, [code, uid, kind, del, ago]).then((r) => r.rows[0].id);
(async () => {
  await db.connect();
  if ((await db.query(`select to_regclass('public.mail_prefs') t`)).rows[0].t) throw new Error('the database must be new and empty');
  await db.query(sql('e2e-pre.sql'));
  await db.query(`alter table auth.users add if not exists email_confirmed_at timestamptz;
    create table lm_config(key text primary key, val text); insert into lm_config values ('push_secret', 's');
    create table mail_prefs(email text primary key, tok text, remind boolean default true, back boolean default true, other boolean default false, seen date);
    create table users(uid uuid primary key, name text default '', auth_id uuid); create table members(code text, uid uuid, joined timestamptz default now() - interval '30 days');
    create table chat_msgs(id bigserial primary key, code text, uid uuid, kind text, body text, deleted boolean, created timestamptz);
    create table chat_seen(code text, uid uuid, last_id bigint); create table circle_open(code text); create table dms(code text); create table blocks(uid uuid, other uuid);
    insert into auth.users(id, email, email_confirmed_at) values ('${id(1)}', 'Me@x.y', now());
    insert into users(uid, name, auth_id) values ('${id(1)}', 'Me', '${id(1)}'), ('${id(2)}', 'Omar', null), ('${id(3)}', 'Bad', null);
    insert into members(code, uid) values ('fam', '${id(1)}'), ('open', '${id(1)}'), ('dm', '${id(1)}'); insert into circle_open values ('open'); insert into dms values ('dm'); insert into blocks values ('${id(1)}', '${id(3)}');
    insert into mail_prefs(email, tok, seen) values ('me@x.y', '${T}', current_date - 2);`);
  await db.query(fn('hakim.sql', '_lm_secret_ok')); await db.query(sql('../supabase/circle-letters.sql')); await db.query(sql('../supabase/circle-letters.sql'));
  ok(await get('wrong') === null, 'only the sender');
  const none = async (m) => { const r = await get(); ok(Object.keys(r).length === 0, m, r); };
  await msg('open', id(2), '2 days'); await msg('dm', id(2), '2 days'); await none('open circles and personal chats are not counted');
  await msg('fam', id(1), '2 days'); await msg('fam', id(3), '2 days'); await msg('fam', id(2), '2 days', 'event'); await msg('fam', id(2), '2 days', 'ai'); await msg('fam', id(2), '2 days', 'text', true); await msg('fam', id(2), '9 days'); await msg('fam', id(2), '40 days');
  await none('own, blocked, «вступил», the assistant, deleted, older than a week: not counted');
  await msg('fam', id(2), '3 hours'); await none('less than a day: the person may still come');
  const last = await msg('fam', id(2), '30 hours', 'voice'); let r = await get(); ok(JSON.stringify(r) === JSON.stringify({ [T]: 2 }), 'waits for more than a day: only the key and the number', r);
  for (const [set, back, m] of [['remind = false', 'remind = true', 'no consent'], ['back = false', 'back = true', '«Писать реже»'], ['other = true', 'other = false', 'the phone or Telegram already reach'], ['seen = current_date', 'seen = current_date - 2', 'was here today']]) { await db.query(`update mail_prefs set ${set}`); await none(m); await db.query(`update mail_prefs set ${back}`); }
  await db.query(`insert into chat_seen values ('fam', '${id(1)}', ${last})`); await none('read');
  await db.end(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
