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

(async () => {
  await db.connect();
  if ((await one('select count(*)::int c from users')).c) throw new Error('the database must be new and empty');
  const A = await reg('Тимур');
  let r = await sync(A);
  ok(r.left === 0 && r.got.length === 0, 'nothing done, no days', r);
  r = await sync(A, { claims: ['nick', 'acct', 'circle', 'friend:x', 'quran', 'habit', 'habit'] });
  ok(keys(r) === 'habit', 'the phone cannot claim what the server can check itself', r);
  await nick(A, 'timur'); r = await sync(A);
  ok(keys(r, 1) === 'nick' && r.left === 2 && r.first === 1, 'nick: +1, first of the thousand', r);
  await nick(A, 'timur2'); r = await sync(A);
  ok(keys(r, 1) === '' && r.left === 2, 'another nick gives nothing more', r);

  const code = await rpc('lm_create_circle', A);
  r = await sync(A); ok(keys(r, 1) === 'circle', 'circle: +1', r);
  await db.query(`insert into chat_msgs(code, uid, kind, body) values ($1, $2, 'event', '')`, [code, A.p_uid]);
  r = await sync(A); ok(keys(r, 1) === '', 'an automatic event is not a message', r);
  await db.query(`insert into chat_msgs(code, uid, body) values ($1, $2, 'Салям')`, [code, A.p_uid]);
  r = await sync(A); ok(keys(r, 1) === 'msg', 'first message: +1', r);

  const rc = await rpc('lm_ref_code', A);
  await rpc('lm_ref_hit', { p_code: rc, p_vid: 'phone-A-000', p_sec: 'quran', p_act: 'open' });
  r = await sync(A, { vid: 'phone-A-000' }); ok(keys(r, 1) === '', 'opening my own link gives nothing', r);
  await rpc('lm_ref_hit', { p_code: rc, p_vid: 'phone-B-000', p_sec: 'quran', p_act: 'open' });
  r = await sync(A, { vid: 'phone-A-000' }); ok(keys(r, 1) === 'ref', 'a friend opened it: +1', r);

  const B = await reg('Билал');
  r = await sync(B, { vid: 'phone-B-000', from: rc }); ok(r.left === 0, 'a friend without a nick does not count yet', r);
  await nick(B, 'bilal'); r = await sync(B, { vid: 'phone-B-000', from: rc });
  ok(keys(r) === 'invited,nick' && r.got.find((g) => g.k === 'invited').who === 'Тимур' && r.first === 2, 'the friend: two days at once, knows who called', r);
  r = await sync(A);
  const f = r.got.find((g) => g.k === 'friend');
  ok(keys(r, 1) === 'friend' && f.who === 'Билал' && f.uid === B.p_uid, 'the one who invited: +1, told once', r);
  r = await sync(A); ok(keys(r, 1) === '', '… and not told twice', r);
  const B2 = await reg('Билал'); await nick(B2, 'bilal_again'); r = await sync(B2, { vid: 'phone-B-000', from: rc });
  ok(keys(r) === 'nick', 'the same phone with a new profile is not a new friend', r);
  r = await sync(A, { vid: 'phone-A-000', from: await rpc('lm_ref_code', B) });
  ok(!r.got.some((g) => g.k === 'invited'), 'two friends cannot invite each other', r);
  const O = await reg('Старый'); await nick(O, 'old'); await db.query(`update users set created = now() - interval '8 days' where uid = $1`, [O.p_uid]);
  r = await sync(O, { vid: 'phone-O-000', from: rc }); ok(keys(r) === 'nick', 'an old profile is not a new friend', r);
  const S = await reg('Айша'); await nick(S, 'aisha', { gender: 'f', sisters_only: true }); await sync(S, { vid: 'phone-S-000', from: rc });
  r = await sync(A);
  const s = r.got.find((g) => g.new);
  ok(s && s.k === 'friend' && s.who === null && s.uid === null, 'a sister who shows herself only to sisters: a day, but no name', s);

  await db.query(`insert into lm_reward_visits select $1, d::date from generate_series(date_trunc('week', now() at time zone 'utc'), date_trunc('week', now() at time zone 'utc') + interval '4 days', '1 day') d on conflict do nothing`, [B.p_uid]);
  r = await sync(B); ok(keys(r, 1) === 'week' && r.week >= 5, 'five days of the week: +1', r);
  r = await sync(B); ok(keys(r, 1) === '', '… once a week', r);

  const have = (await sync(A)).left;
  r = await rpc('lm_reward_spend', { ...A, p_svc: 'umrah', p_days: 1 }); ok(r.error === 'input', 'Umrah is not opened by days', r);
  r = await rpc('lm_reward_spend', { ...A, p_svc: 'mentor', p_days: 1 }); ok(r.error === 'input', 'Mentor neither', r);
  r = await rpc('lm_reward_spend', { ...A, p_svc: 'arabic', p_days: have + 1 }); ok(r.error === 'few', 'not more than I have', r);
  r = await rpc('lm_reward_spend', { ...A, p_svc: 'arabic', p_days: -5 }); ok(r.error === 'input', 'not a negative number', r);
  r = await rpc('lm_reward_spend', { ...A, p_svc: 'arabic', p_days: 2 });
  const hours = (x) => (Date.parse(x) - Date.now()) / 36e5;
  ok(r.left === have - 2 && Math.abs(hours(r.until) - 48) < 0.1, 'two days open Arabic for 48 hours', r);
  r = await rpc('lm_reward_spend', { ...A, p_svc: 'arabic', p_days: 1 }); ok(Math.abs(hours(r.until) - 72) < 0.1, 'more days go to the end', r);
  ok('arabic' in (await rpc('lm_store_mine', A)), 'the store sees the service as open');

  await db.query(`insert into lm_rewards(uid, key) select $1, 'week:t' || i from generate_series(1, 60) i`, [O.p_uid]);
  r = await sync(O, { claims: ['habit'] }); ok(!r.got.some((g) => g.k === 'habit'), 'no more days while 30 or more are in stock', r.left);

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
