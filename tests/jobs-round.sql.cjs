// «Помощник сам обходит компании» in the database (supabase/jobs-round.sql).
// Run: a NEW empty local Postgres database (host /tmp, port 5455): LM_DB=<its name> node tests/jobs-round.sql.cjs
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const sql = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
async function rpc(name, args = {}) {
  const k = Object.keys(args);
  await db.query('begin'); await db.query('set local role anon');
  try { const r = await db.query(`select to_json(public.${name}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, Object.values(args)); await db.query('commit'); return r.rows[0].r; }
  catch (e) { await db.query('rollback'); return { err: e.message }; }
}
(async () => {
  await db.connect();
  if ((await db.query(`select to_regclass('public.users') t`)).rows[0].t) throw new Error('the database must be new and empty');
  await db.query(sql('e2e-pre.sql'));
  await db.query(`set search_path = public, extensions;
    create table users (uid uuid primary key default gen_random_uuid(), token_hash text not null, name text default '', color text default '', created timestamptz default now());
    create table lm_config(key text primary key, val text); insert into lm_config values ('push_secret', 's');
    create table push_subs (endpoint text primary key, p256dh text, auth text, prefs jsonb default '{}', uid uuid);
    insert into users (uid, token_hash) select ('00000000-0000-4000-8000-00000000000' || n)::uuid, encode(extensions.digest('t' || n, 'sha256'), 'hex') from generate_series(1, 2) n;`);
  await db.query(sql('../supabase/schema.sql').match(/create or replace function public\._lm_ok[\s\S]*?\$\$;/)[0]);
  await db.query(sql('../supabase/jobs-chat.sql')); await db.query(sql('../supabase/jobs-agent.sql')); await db.query(sql('../supabase/jobs-round.sql')); await db.query(sql('../supabase/jobs-round.sql'));
  ok(true, 'the file runs, and runs again');
  const A = { p_uid: '00000000-0000-4000-8000-000000000001', p_token: 't1' }, B = { p_uid: '00000000-0000-4000-8000-000000000002', p_token: 't2' }, S = { p_secret: 's' };
  const near = { cats: ['beauty'], cc: 'uz', lat: 41.31, lng: 69.28, city: 'Ташкент', km: 10 }, set = (w, v) => rpc('lm_ja_near_set', { ...w, p_near: v && JSON.stringify(v) });
  const due = () => rpc('lm_ja_near_due', { ...S, p_max: 5 }), row = { id: 'site:aa', s: 'site', t: 'Usta', c: 'Salon A', cat: ['beauty'] };
  const put = (rows, seen, rest = 0, day = null) => rpc('lm_ja_near_put', { ...S, p_uid: A.p_uid, p_day: day, p_n: 2, p_seen: JSON.stringify(seen), p_rows: JSON.stringify(rows), p_rest: rest });
  // the hour of the person's place now: pick the zone where it is h o'clock
  const at = async (h) => { const o = ((h - new Date().getUTCHours() + 36) % 24) - 12; await db.query(`update job_chat set tz = $1`, [`Etc/GMT${o > 0 ? `-${o}` : o < 0 ? `+${-o}` : ''}`]); return (await db.query(`select (now() at time zone (select tz from job_chat limit 1))::date::text d`)).rows[0].d; };
  const ago = () => db.query(`update job_agent set near_at = now() - interval '1 hour'`);
  await db.query('begin'); await db.query('set local role anon'); const cl = await db.query('select * from job_sites').then(() => 'read', (e) => e.message); await db.query('rollback'); ok(/permission denied/.test(cl), 'job_sites is closed', cl);
  ok((await set(A, near)).error === 'off' && await rpc('lm_ja_near', A) === null, 'not without the helper');
  await rpc('lm_ja_set', { ...A, p_base: 'amina', p_name: 'Амина', p_lang: 'ru' }); await rpc('lm_ja_set', { ...B, p_base: 'b', p_name: 'Бб', p_lang: 'ru' });
  ok((await rpc('lm_ja_near', A)).near === null && (await set(A, { cats: [] })).error === 'bad' && (await set(A, { ...near, lat: 'x' })).error === 'bad' && (await set({ ...A, p_token: 'no' }, near)).error === 'auth', 'bad wishes are refused');
  const on = await set(A, near); ok(on.near.city === 'Ташкент' && on.first === true, 'switched on', on);
  await db.query(`update job_chat set is_on = true`);
  await at(12); await db.query(`update job_chat set is_on = false`); ok((await due()).length === 0, 'the chat is paused: no round'); await db.query(`update job_chat set is_on = true`);
  ok(await rpc('lm_ja_near_due', { p_secret: 'x', p_max: 5 }) === null, 'a wrong secret');
  let d = await due(); ok(d.length === 1 && d[0].first && d[0].uid === A.p_uid && (await due()).length === 0, 'the first round at once, and taken once', d);
  ok(await put([row], [{ g: 'g1', st: 'seek', job: row }, { g: 'g2', st: 'none' }, { g: 'g3', st: 'nosite' }, { g: '', st: 'none' }, { g: 'g4', st: 'bad' }], 0, d[0].day), 'kept');
  let t = await rpc('lm_ja_near_say', S); let c = await rpc('lm_job_chat', A); ok(t.length === 1 && t[0].n === 1 && c.msgs[0].b.k === 'near' && c.msgs[0].b.n === 2 && c.msgs[0].b.rows[0].c === 'Salon A' && (await rpc('lm_ja_near_say', S)).length === 0, 'told at once, and once', [t, c]);
  const st = await rpc('lm_ja_near', A); ok(st.seen === 2 && st.seek === 1 && st.found.length === 1 && st.first === false, 'the week in numbers', st);
  await ago(); ok((await due()).length === 0, 'today is done');
  const noon = await at(4); await db.query(`update job_agent set near_day = $1::date - 1`, [noon]); await ago();
  d = await due(); ok(d.length === 1 && !d[0].first && d[0].skip.length === 3 && d[0].n === 2, 'the next night, and what was looked at is known', d);
  await put([], [{ g: 'g5', st: 'none' }], 3, noon); ok((await rpc('lm_ja_near_say', S)).length === 0 && (await rpc('lm_job_chat', A)).msgs.length === 1, 'at 4 in the morning it is quiet');
  await at(10); await rpc('lm_ja_near_say', S); c = await rpc('lm_job_chat', A); const n1 = c.msgs.length;
  ok(n1 >= 1 && (await db.query(`select near_out from job_agent where uid = $1`, [A.p_uid])).rows[0].near_out === null, 'in the morning it is told', c.msgs.map((x) => x.b));
  const d2 = await at(4); await db.query(`update job_agent set near_day = $1::date + 2`, [d2]); await ago(); ok((await due()).length === 0, 'rests when little is left');
  await set(A, { ...near, km: 20 }); await db.query(`update job_agent set near_day = $1::date - 1`, [d2]); ok((await due()).length === 1, 'wider: looks again');
  await ago(); ok((await due()).length === 1, 'a broken round is tried twice'); await ago(); ok((await due()).length === 0, 'and not a third time');
  const jb = (i) => rpc('lm_ja_app', { ...A, p_jid: `site:${i}`, p_job: JSON.stringify(row), p_via: 'mail', p_st: 'wait', p_talk: null }); await jb(1); await db.query(`update job_agent set near_try = 0`); ok((await due())[0].had.length === 1, 'who got a letter is named');
  await set(A, null); ok(await put([row], [{ g: 'z', st: 'seek' }], 0, d2) === false && (await rpc('lm_ja_near', A)).near === null, 'switched off meanwhile: nothing is kept');
  await db.query(`update job_sites set at = now() - interval '31 days'; update job_msgs set at = now() - interval '31 days'`); await rpc('lm_ja_near_say', S); ok((await db.query('select count(*)::int n from job_sites')).rows[0].n === 0 && !(await rpc('lm_job_chat', A)).msgs.some((x) => x.b.k === 'near'), 'after 30 days nothing stays');
  await set(A, near); ok(await rpc('lm_ja_del', A) === true && await rpc('lm_ja_near', A) === null, 'deleted with the helper');
  await db.end(); console.log(bad ? `\n${bad} FAILED` : '\nALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
