// «1 действие = 1 день» on the server (supabase/reward-days.sql): each step counts once, only what is really done counts,
// a friend gives a day to both, 30 days at most, spending cannot go below zero.
// Run: a NEW empty local Postgres database (host /tmp, port 5455) with the files named in the header of reward-days.sql,
// then LM_DB=<its name> node tests/reward-days.sql.cjs
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let bad = 0;
const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const one = async (sql, a) => (await db.query(sql, a)).rows[0];
/** RPC as the app calls it: with the rights of an anonymous visitor. */
async function rpc(fn, args) {
  const k = Object.keys(args);
  await db.query('begin');
  await db.query('set local role anon');
  try {
    const r = await db.query(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, Object.values(args));
    await db.query('commit');
    return r.rows[0].r;
  } catch (e) { await db.query('rollback'); return { err: e.message }; }
}
const reg = async (name) => { const r = await rpc('lm_register', { p_name: name }); return { p_uid: r.uid, p_token: r.token }; };
const sync = (me, o = {}) => rpc('lm_reward_sync', { ...me, p_claims: o.claims ?? [], p_vid: o.vid ?? '', p_from: o.from ?? '' });
const keys = (r, only) => r.got.filter((g) => !only || g.new).map((g) => g.k).sort().join();
const nick = (me, n, more = {}) => rpc('lm_profile_set', { ...me, p: { nick: n, ...more } });

const h32 = (x) => require('crypto').createHash('sha256').update(x).digest('hex').slice(0, 32);
/** The account is saved: what lm_claim leaves after the code from the letter or Google. */
const account = (me) => db.query(`with a as (insert into auth.users(id, email) values (gen_random_uuid(), $1::text || '@example.test') returning id) update users set auth_id = (select id from a) where uid = $1::uuid`, [me.p_uid]);
/** The app was opened n days ago. */
const visits = (me, n) => db.query(`insert into lm_reward_visits values ($1, (now() at time zone 'utc')::date - $2::int) on conflict do nothing`, [me.p_uid, n]);

(async () => {
  await db.connect();
  if ((await one('select count(*)::int c from users')).c) throw new Error('the database must be new and empty');
  const A = await reg('Тимур');
  let r = await sync(A);
  ok(r.hours === 0 && r.got.length === 0, 'nothing done, no days', r);
  r = await sync(A, { claims: ['nick', 'acct', 'circle', 'friend:x', 'quran', 'habit', 'lesson', 'remind', 'habit3', 'push:' + 'a'.repeat(32), 'tg:' + 'b'.repeat(32)] });
  ok(keys(r) === '', 'a tap is not enough: nothing the server can check, no codes of the first version, no habit on the first day', r);
  r = await sync(A, { claims: ['lesson3', 'lesson3'] }); ok(keys(r) === 'lesson', 'a lesson done to the end: +3 h, once', r);
  await nick(A, 'timur'); r = await sync(A);
  ok(keys(r, 1) === 'nick' && r.hours === 6 && r.first === 1, 'nick: +3 h, first of the thousand', r);
  await nick(A, 'timur2'); r = await sync(A);
  ok(keys(r, 1) === '' && r.hours === 6, 'another nick gives nothing more', r);

  await visits(A, 1); r = await sync(A, { claims: ['habit3'] }); ok(keys(r, 1) === '', 'a habit: the server has seen the person on two days only', r);
  await visits(A, 2); r = await sync(A, { claims: ['habit3'] }); ok(keys(r, 1) === 'habit', 'a habit kept on three days: +3 h', r);

  // reminders: only when there is a way for them to arrive
  const ep = 'https://push.example/abc';
  r = await sync(A, { claims: ['push:' + h32(ep)] }); ok(keys(r, 1) === '', 'the switch without a subscription gives nothing', r);
  await db.query(`insert into push_subs(endpoint, p256dh, auth) values ($1, 'x', 'y')`, [ep]);
  r = await sync(A, { claims: ['push:' + h32(ep)] }); ok(keys(r, 1) === 'remind', 'a working subscription: +3 h', r);
  const T1 = await reg('Телеграм'), tg = 'c'.repeat(32);
  await db.query(`insert into tg_subs(id) values ($1)`, [tg]);
  r = await sync(T1, { claims: ['tg:' + tg] }); ok(keys(r) === '', 'the bot was not started: nothing', r);
  await db.query(`update tg_subs set chat = 5, is_on = true where id = $1`, [tg]);
  r = await sync(T1, { claims: ['tg:' + tg] }); ok(keys(r) === 'remind', 'the bot is connected: +3 h', r);

  // a circle: with other people in it
  const N = await reg('Сосед'); // someone else in the circles
  const code = await rpc('lm_create_circle', A);
  r = await sync(A); ok(keys(r, 1) === '', 'a circle made for oneself is not yet joining one', r);
  await db.query(`insert into chat_msgs(code, uid, body) values ($1, $2, 'Салям')`, [code, A.p_uid]);
  r = await sync(A); ok(keys(r, 1) === '', 'a message nobody can read does not count', r);
  await db.query(`update chat_msgs set deleted = true where code = $1`, [code]);
  await db.query(`insert into members(code, uid) values ($1, $2)`, [code, N.p_uid]);
  r = await sync(A); ok(keys(r, 1) === 'circle', 'another person is in the circle: +3 h', r);
  await db.query(`insert into chat_msgs(code, uid, kind, body) values ($1, $2, 'event', '')`, [code, A.p_uid]);
  await db.query(`insert into chat_msgs(code, uid, body) values ($1, $2, '.')`, [code, A.p_uid]);
  r = await sync(A); ok(keys(r, 1) === '', 'an automatic event, a dot or a deleted message is not a message', r);
  await db.query(`insert into chat_msgs(code, uid, body) values ($1, $2, 'Салям')`, [code, A.p_uid]);
  r = await sync(A); ok(keys(r, 1) === 'msg', 'first message: +3 h', r);

  // a friend: came by the link, saved the account and began to use the app
  const rc = await rpc('lm_ref_code', A);
  await rpc('lm_ref_hit', { p_code: rc, p_vid: 'phone-B-000', p_sec: 'quran', p_act: 'open' });
  r = await sync(A, { vid: 'phone-A-000' }); ok(keys(r, 1) === '', 'a friend only opened the link: no day', r);
  const B = await reg('Билал'), fromB = { vid: 'phone-B-000', from: rc };
  await nick(B, 'bilal'); r = await sync(B, fromB);
  ok(keys(r) === 'nick' && r.inv === 'Тимур', 'a nick is not enough: the invitation waits and says whose it is', r);
  await account(B); r = await sync(B, fromB);
  ok(keys(r, 1) === 'acct' && r.inv === 'Тимур', 'the account is saved, but nothing is done yet: still waits', r);
  r = await sync(A); ok(keys(r, 1) === '', '… and the one who invited has no day yet', r);
  await db.query(`insert into members(code, uid) values ($1, $2)`, [code, B.p_uid]); r = await sync(B, fromB);
  ok(keys(r, 1) === 'circle,invited' && r.got.find((g) => g.k === 'invited').who === 'Тимур' && r.inv === null, 'saved and began: the day comes', r);
  r = await sync(A);
  const f = r.got.find((g) => g.k === 'friend');
  ok(keys(r, 1) === 'friend' && f.who === 'Билал' && f.uid === B.p_uid, 'the one who invited: +3 h, told once', r);
  r = await sync(A); ok(keys(r, 1) === '', '… and not told twice', r);
  const B2 = await reg('Билал'); await account(B2); await visits(B2, 1); r = await sync(B2, fromB);
  ok(keys(r) === 'acct' && r.inv === null, 'the same phone with a new profile is not a new friend', r);
  r = await sync(A, { vid: 'phone-A-000', from: await rpc('lm_ref_code', B) });
  ok(!r.got.some((g) => g.k === 'invited'), 'two friends cannot invite each other', r);
  const O = await reg('Старый'); await account(O); await visits(O, 1); await db.query(`update users set created = now() - interval '31 days' where uid = $1`, [O.p_uid]);
  r = await sync(O, { vid: 'phone-O-000', from: rc }); ok(keys(r) === 'acct' && r.inv === null, 'an old profile is not a new friend', r);
  const S = await reg('Айша'); await nick(S, 'aisha', { gender: 'f', sisters_only: true }); await account(S); await visits(S, 1);
  r = await sync(S, { vid: 'phone-S-000', from: rc }); ok(keys(r) === 'acct,invited,nick', 'an account and a second day are enough', r);
  r = await sync(A);
  const s = r.got.find((g) => g.new);
  ok(s && s.k === 'friend' && s.who === null && s.uid === null, 'a sister who shows herself only to sisters: a day, but no name', s);
  const Q = await reg('Тихий'); await account(Q); await visits(Q, 1); await sync(Q, { vid: 'phone-Q-000', from: rc });
  r = await sync(A); ok(r.got.find((g) => g.new)?.who === null, 'a friend without a nick: a day, but no name', r);

  await db.query(`insert into lm_reward_visits select $1, d::date from generate_series(date_trunc('week', now() at time zone 'utc'), date_trunc('week', now() at time zone 'utc') + interval '4 days', '1 day') d on conflict do nothing`, [B.p_uid]);
  r = await sync(B); ok(keys(r, 1) === 'week' && r.week >= 5, 'five days of the week: +3 h', r);
  r = await sync(B); ok(keys(r, 1) === '', '… once a week', r);

  ok(r.got.every((g) => g.h === 3), 'every step gives 3 hours', r.got);
  const have = (await sync(A)).hours, hours = (x) => (Date.parse(x) - Date.now()) / 36e5;
  const open = (o) => rpc('lm_reward_open', { ...A, p_svc: 'arabic', p_hours: 3, ...o });
  r = await open({ p_svc: 'umrah' }); ok(r.error === 'input', 'Umrah is not opened by hours', r);
  r = await open({ p_svc: 'mentor' }); ok(r.error === 'input', 'Mentor neither', r);
  r = await open({ p_hours: have + 1 }); ok(r.error === 'few', 'not more than I have', r);
  r = await open({ p_hours: -5 }); ok(r.error === 'input', 'not a negative number', r);
  r = await open({ p_hours: 6 }); ok(r.hours === have - 6 && Math.abs(hours(r.until) - 6) < 0.1, 'six hours open Arabic for six hours', r);
  r = await open({}); ok(Math.abs(hours(r.until) - 9) < 0.1, 'more hours go to the end', r);
  r = await rpc('lm_reward_spend', { ...A, p_svc: 'arabic', p_days: 1 }); ok(r.error === 'few', 'an app not updated yet asks in days: 24 hours are needed', r);
  ok('arabic' in (await rpc('lm_store_mine', A)), 'the store sees the service as open');

  await db.query(`insert into lm_rewards(uid, key) select $1, 'week:t' || i from generate_series(1, 240) i`, [O.p_uid]);
  r = await sync(O, { claims: ['lesson3'] }); ok(!r.got.some((g) => g.k === 'lesson'), 'no more while 30 days or more are in stock', r.hours);

  ok((await rpc('lm_reward_sync', { p_uid: A.p_uid, p_token: 'wrong' })) === null, 'a wrong token gets nothing');
  ok(/permission denied/.test((await rpc('_lm_reward_give', { p_uid: A.p_uid, p_key: 'x' })).err), 'nobody can give days from outside');
  for (const t of ['lm_rewards', 'lm_reward_friends', 'lm_first']) {
    ok((await one(`select has_table_privilege('anon', 'public.${t}', 'select') or has_table_privilege('authenticated', 'public.${t}', 'select') x`)).x === false, `${t} cannot be read from outside`);
  }
  const F = await rpc('lm_firsts', { ...A, p_uids: [A.p_uid, B.p_uid] }); ok(F[A.p_uid] === 1 && F[B.p_uid] === 2, 'numbers for the badge', F);
  const casc = await one(`select count(*)::int c from pg_constraint where confrelid = 'public.users'::regclass and confdeltype = 'c' and conrelid in ('lm_rewards'::regclass, 'lm_reward_visits'::regclass, 'lm_reward_spent'::regclass, 'lm_reward_friends'::regclass, 'lm_first'::regclass)`);
  ok(casc.c === 6, 'a deleted profile takes its days with it (cascade on every table)', casc);

  await db.query(`insert into users(uid, token_hash, nick) select gen_random_uuid(), 'x', 'n' || i from generate_series(1, 1003) i`);
  const n = await one('select count(*)::int c, max(n) m from lm_first'); ok(n.c === 1000 && n.m === 1000, 'exactly a thousand', n);
  ok((await nick(await reg('Поздний'), 'late')) === 'ok', 'the 1001st still takes a nick');
  await db.end();
  console.log(bad ? `${bad} failed` : 'all good');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
