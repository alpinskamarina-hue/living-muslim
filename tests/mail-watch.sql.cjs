// «Письма с кодом» in the database (supabase/mail-watch.sql): whose letter a phone may ask about, who did not come in, is it broken.
// Run: a NEW empty local Postgres database (host /tmp, port 5455): node tests/mail-watch.sql.cjs   (LM_DB=<its name>)
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const sql = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const fn = (file, name) => sql(`../supabase/${file}`).match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`))[0];
/** RPC as the app calls it: anonymous, or signed in with this email. */
async function rpc(name, args = {}, email = '', ip = '') {
  const k = Object.keys(args);
  await db.query('begin');
  await db.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  await db.query(`select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)`, [email ? JSON.stringify({ email }) : '', ip ? JSON.stringify({ 'cf-connecting-ip': ip }) : '']);
  try { const r = await db.query(`select to_json(public.${name}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, Object.values(args)); await db.query('commit'); return r.rows[0].r; }
  catch (e) { await db.query('rollback'); return { err: e.message }; }
}
const key = (x) => require('crypto').createHash('md5').update(x).digest('hex');
const ago = (s) => new Date(Date.now() - s * 1000).toISOString();
const S = { p_secret: 's' }, OWNER = 'owner@test.dev';
const put = (rows, sent = 1) => rpc('lm_mail_put', { ...S, p_rows: JSON.stringify(rows), p_sent: sent });
const user = (email, inAt, lang = 'ru', sent = null) => db.query(`insert into auth.users(id, email, last_sign_in_at, raw_user_meta_data, confirmation_sent_at) values (gen_random_uuid(), $1, $2, $3, $4)`, [email, inAt, JSON.stringify({ name: 'Умар', lang }), sent]);
const ticket = (k, email, sid, at, n = 0) => db.query('insert into lm_mail_tickets(key, sid, email, at, bad) values ($1, $2, $3, $4, $5)', [key(k), sid, email, at, n]);
const wipe = () => db.query('truncate lm_mail_codes, lm_mail_tickets, lm_mail_seen, auth.users');

(async () => {
  await db.connect();
  if ((await db.query(`select to_regclass('public.lm_mail_codes') t`)).rows[0].t) throw new Error('the database must be new and empty');
  await db.query(sql('e2e-pre.sql'));
  await db.query(`alter table auth.users add last_sign_in_at timestamptz, add email_confirmed_at timestamptz, add confirmation_sent_at timestamptz, add recovery_sent_at timestamptz;
    create table lm_config(key text primary key, val text); insert into lm_config values ('push_secret', 's');
    create table lm_admins(email text primary key); insert into lm_admins values ('${OWNER}');
    create table lm_rate(kind text, ip text, hour timestamptz, n int, primary key (kind, ip, hour));`);
  for (const [f, n] of [['hakim.sql', '_lm_secret_ok'], ['admin.sql', '_lm_is_admin'], ['bot-guard.sql', '_lm_ip'], ['bot-guard.sql', '_lm_rate_take']]) await db.query(fn(f, n));
  await db.query(sql('../supabase/mail-watch.sql')); await db.query(sql('../supabase/mail-watch.sql'));
  ok(true, 'the file runs, and runs again');

  let r = await rpc('lm_mail_ticket', { p_key: key('a'), p_email: ' Umar@Mail.com ', p_sid: 'a'.repeat(16) }); ok(r === true, 'a ticket', r);
  r = await rpc('lm_mail_ticket', { p_key: 'short', p_email: 'umar@mail.com' }); ok(r === false, 'a wrong key is refused', r);
  r = await rpc('lm_mail_ticket', { p_key: key('zz'), p_email: 'nomail' }); ok(r === false, 'not an address', r);
  ok((await rpc('lm_mail_state', { ...S, p_key: key('a') })) === '', 'nothing known yet');
  await put([{ id: 'old', email: 'umar@mail.com', at: ago(300), st: 'ok', done: ago(299) }]);
  ok((await rpc('lm_mail_state', { ...S, p_key: key('a') })) === '', 'an earlier letter is not told');
  await put([{ id: 'm1', email: 'umar@mail.com', at: ago(0), st: 'noaddr', done: null }]);
  ok((await rpc('lm_mail_state', { ...S, p_key: key('a') })) === 'noaddr', 'the letter of this ticket');
  await put([{ id: 'm1', email: 'umar@mail.com', at: ago(0), st: 'ok', done: ago(0) }]); await put([{ id: 'm1', email: 'umar@mail.com', at: ago(0), st: 'sent', done: null }]);
  ok((await rpc('lm_mail_state', { ...S, p_key: key('a') })) === 'ok', 'delivered stays delivered');
  ok((await rpc('lm_mail_state', { p_secret: 'x', p_key: key('a') })) === null, 'without the secret nothing');
  ok((await rpc('lm_mail_state', { ...S, p_key: key('nobody') })) === '', 'without a ticket nothing');
  for (let i = 0; i < 11; i++) r = await rpc('lm_mail_ticket', { p_key: key('t' + i), p_email: 'flood@mail.com' }); ok(r === false, 'one address: 10 an hour', r);
  for (let i = 0; i < 31; i++) r = await rpc('lm_mail_ticket', { p_key: key('i' + i), p_email: `p${i}@mail.com` }, '', '1.2.3.4'); ok(r === false, 'one network: 30 an hour', r);
  ok((await rpc('lm_mail_ticket', { p_key: key('a'), p_email: '', p_ev: 'bad' })) === true, 'a wrong code is counted');
  r = [await rpc('lm_mail_poll_take', S), await rpc('lm_mail_poll_take', S)]; ok(r[0] === 2 && r[1] === null, 'Brevo is asked once in 15 seconds', r);
  for (const t of ['lm_mail_codes', 'lm_mail_tickets', 'lm_mail_seen', 'lm_mail_poll']) { await db.query('begin; set local role anon'); const e = await db.query(`select * from ${t}`).catch((x) => x); await db.query('rollback'); ok(/permission denied/.test(e.message), `${t} is closed`, e.rows); }
  ok(/permission denied/.test((await rpc('lm_admin_mail_missed')).err), 'a guest cannot call the owner part');
  ok((await rpc('lm_admin_mail_missed', {}, 'other@test.dev')) === null && (await rpc('lm_admin_mail_codes', {}, 'other@test.dev')) === null && (await rpc('lm_admin_mail_write', { p_email: 'umar@mail.com' }, 'other@test.dev')) === null, 'only the super-admin');

  await wipe();
  const Y = (await db.query(`select extract(epoch from ((now() at time zone 'Europe/Amsterdam')::date - 1 + time '12:00') at time zone 'Europe/Amsterdam')::float8 t`)).rows[0].t;
  const y = (s) => new Date((Y + s) * 1000).toISOString();
  const L = (id, email, s, st = 'ok', d = 4) => ({ id, email, at: y(s), st, done: st === 'ok' ? y(s + d) : null });
  await put([L('1', 'in@a.com', 0), L('2', 'typo@gmai.com', 100, 'noaddr'), L('3', 'typo@gmail.com', 200), L('4', 'out@a.com', 300), L('5', 'three@a.com', 400), L('6', 'gone@a.com', 500, 'noaddr'), L('7', OWNER, 600), L('8', 'eng@a.com', 700)], 9);
  await user('in@a.com', y(60)); await user('typo@gmail.com', y(260)); await user('out@a.com', null); await user('three@a.com', null); await user('eng@a.com', null, 'en');
  await ticket('w', 'typo@gmai.com', 'b'.repeat(16), y(99)); await ticket('g', 'typo@gmail.com', 'b'.repeat(16), y(199)); await ticket('b3', 'three@a.com', 'c'.repeat(16), y(399), 3);
  r = await rpc('lm_admin_mail_codes', {}, OWNER); const by = Object.fromEntries(r.list.map((x) => [x.email, x]));
  ok(r.list.length === 7 && !by['typo@gmai.com'] && by['typo@gmail.com'].fixed && by['in@a.com'].came && by['in@a.com'].secs === 4 && !by['in@a.com'].fixed && by['three@a.com'].bad === 3, 'yesterday, a mistyped address is the same person', r.list);
  ok(r.week.n === 8 && r.week.ok === 6, 'the week', r.week);
  r = await rpc('lm_admin_mail_missed', {}, OWNER); ok(r.map((x) => x.email).join() === 'out@a.com,three@a.com,gone@a.com,eng@a.com', 'who did not come in, without the owner', r);
  r = await rpc('lm_admin_mail_write', { p_email: 'out@a.com' }, OWNER); ok(r?.email === 'out@a.com' && r.lang === 'ru', 'may be written to', r);
  ok((await rpc('lm_admin_mail_write', { p_email: 'out@a.com' }, OWNER)) === null, 'only once');
  await rpc('lm_admin_mail_write', { p_email: 'out@a.com', p_undo: true }, OWNER); ok((await rpc('lm_admin_mail_write', { p_email: 'out@a.com' }, OWNER))?.email, 'after a failed letter: again');
  ok((await rpc('lm_admin_mail_write', { p_email: 'gone@a.com' }, OWNER)) === null && (await rpc('lm_admin_mail_write', { p_email: 'in@a.com' }, OWNER)) === null && (await rpc('lm_admin_mail_write', { p_email: 'stranger@a.com' }, OWNER)) === null, 'not to a dead address, not to who is in, not to a stranger');
  r = await rpc('lm_admin_mail_missed', {}, OWNER); ok(r.length === 3, 'who was written to is off the list', r);
  await rpc('lm_admin_mail_missed', { p_act: 'ok' }, OWNER); r = await rpc('lm_admin_mail_missed', {}, OWNER); ok(r.length === 0, '«Понятно»', r);

  const h = () => rpc('lm_mail_health', S), W = (id, s, st, d) => ({ id, email: `${id}@a.com`, at: ago(s), st, done: d == null ? null : ago(s - d) });
  await wipe(); await put([W('a', 900, 'ok', 5), W('b', 700, 'noaddr'), W('c', 600, 'refused'), W('d', 500, 'full')], 250); r = await h();
  ok(r.fails === 3 && r.since && r.sent === 250 && r.slow === 0 && r.lost === 0, 'three people in a row without a letter', r);
  await put([W('e', 400, 'ok', 5)]); r = await h(); ok(r.fails === 0, 'one letter arrived: fine again', r);
  await wipe(); await put([W('a', 900, 'ok', 400), W('b', 700, 'ok', 300)]); r = await h(); ok(r.slow === 2, 'two people waited longer than 3 minutes', r);
  await wipe(); for (const x of ['a', 'b', 'c']) await user(`${x}@a.com`, null, 'ru', ago(900)); await put([]); r = await h(); ok(r.lost === 3, 'codes that never left', r);
  await put([W('a', 899, 'ok', 5)]); r = await h(); ok(r.lost === 2, 'a letter Brevo has is not lost', r);
  await db.end(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
