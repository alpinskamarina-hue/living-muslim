// «Помощник ищет работу» in the database (supabase/jobs-agent.sql).
// Run: a NEW empty local Postgres database (host /tmp, port 5455): LM_DB=<its name> node tests/jobs-agent.sql.cjs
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
const job = (t) => ({ id: `cz:${t}`, t, c: 'Ocel Brno', g: 'Brno', s: 'cz', cat: ['welder'] });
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
  await db.query(sql('../supabase/jobs-chat.sql')); await db.query(sql('../supabase/jobs-agent.sql')); await db.query(sql('../supabase/jobs-agent.sql'));
  ok(true, 'the file runs, and runs again');
  const A = { p_uid: '00000000-0000-4000-8000-000000000001', p_token: 't1' }, B = { p_uid: '00000000-0000-4000-8000-000000000002', p_token: 't2' }, S = { p_secret: 's' };
  const app = (w, t, p = {}) => rpc('lm_ja_app', { ...w, p_jid: `cz:${t}`, p_job: JSON.stringify(job(t)), p_via: 'mail', p_st: 'wait', p_talk: null, ...p });
  const put = (m, st = null, talk = null, u = A.p_uid) => rpc('lm_ja_put', { ...S, p_uid: u, p_m: JSON.stringify(m), p_st: st, p_talk: talk });
  for (const t of ['job_agent', 'job_apps', 'job_mail']) { await db.query('begin'); await db.query('set local role anon'); const r = await db.query(`select * from ${t}`).then(() => 'read', (e) => e.message); await db.query('rollback'); ok(/permission denied/.test(r), `${t} is closed`, r); }
  for (const f of ['_lm_ja_say(null,null,null)', '_lm_ja_srv(null)', '_lm_ja_today(null)']) { await db.query('begin'); await db.query('set local role anon'); const r = await db.query(`select ${f}`).then(() => 'ran', (e) => e.message); await db.query('rollback'); ok(/permission denied/.test(r), `${f} is closed`, r); }
  ok(await rpc('lm_ja', { p_uid: null, p_token: '' }) === null && await rpc('lm_ja', A) === null, 'not switched on: null');
  ok((await app(A, 'x')).error === 'off', 'no application without the helper');
  const a = await rpc('lm_ja_set', { ...A, p_base: 'Timur!', p_name: 'Тимур Каримов', p_lang: 'ru' });
  ok(/^timur\.[a-z0-9]{4}$/.test(a.addr) && a.apps.length === 0, 'the address', a);
  ok((await rpc('lm_ja_set', { ...A, p_base: 'other', p_name: 'Тимур К', p_lang: 'ru' })).addr === a.addr, 'the address stays');
  ok(/^job\./.test((await rpc('lm_ja_set', { ...B, p_base: '', p_name: 'Амина', p_lang: 'en' })).addr), 'a name without Latin letters');
  ok((await rpc('lm_ja_set', { ...A, p_token: 'bad', p_base: 'x', p_name: 'yy', p_lang: '' })).error === 'auth', 'a wrong token');
  let r; for (let i = 0; i < 10; i++) r = await app(A, `w${i}`); ok(r.today === 10 && r.apps.length === 10, 'ten a day', r.today);
  ok((await app(A, 'w10')).error === 'limit' && (await app(A, 'w3', { p_st: 'no' })).apps.find((x) => x.jid === 'cz:w3').st === 'no', 'the eleventh is not taken, a known one changes');
  const id = (n) => r.apps.find((x) => x.jid === `cz:${n}`).id;
  await db.query(`insert into push_subs values ('e1', 'p', 'k', '{"lang":"ru"}', '${A.p_uid}')`);
  const w = await rpc('lm_ja_whose', { ...S, p_addr: a.addr.toUpperCase(), p_ext: 'm1' });
  ok(w.uid === A.p_uid && !w.seen && w.apps.length === 10 && w.tz === 'Europe/Amsterdam', 'whose address', w);
  ok(await rpc('lm_ja_whose', { p_secret: 'x', p_addr: a.addr, p_ext: '' }) === null && await rpc('lm_ja_whose', { ...S, p_addr: 'nobody.aaaa', p_ext: '' }) === null, 'a wrong secret, an unknown address');
  const talk = new Date(Date.now() + 40 * 6e4).toISOString();
  const m = { dir: 'in', ext: 'm1', app: id('w0'), who: 'hr@ocel.cz', subj: 'Pohovor', body: 'Dobrý den', info: { tell: 'зовут' } };
  const p = await put(m, 'talk', talk); ok(p.ok && p.subs.length === 1, 'a letter in', p);
  ok((await put(m, 'talk', talk)).ok === false, 'the same letter twice: once');
  ok((await rpc('lm_ja', A)).apps.find((x) => x.id === id('w0')).st === 'talk', 'the application became an interview');
  ok((await rpc('lm_ja_mail', { ...A, p_id: p.id }))[0].body === 'Dobrý den' && await rpc('lm_ja_mail', { ...B, p_id: p.id }) === null, 'only the owner reads the letter');
  const foreign = await put({ dir: 'in', ext: 'z', app: id('w0'), body: 'b' }, 'no', null, B.p_uid); ok(foreign.ok && (await rpc('lm_ja', A)).apps.find((x) => x.id === id('w0')).st === 'talk', 'a letter of another cannot touch my application');
  await put({ dir: 'out', ext: 'o1', app: id('w0'), who: 'hr@ocel.cz', body: 'Děkuji', files: ['a.jpg'] });
  let t = await rpc('lm_ja_tick', S); ok(t.length === 1 && t[0].k === 'hour' && t[0].subs.length === 1, 'an hour before', t); ok((await rpc('lm_ja_tick', S)).length === 0, 'and once');
  await db.query(`update job_apps set at = now() - interval '8 days' where jid = 'cz:w5'; update job_chat set is_on = true`);
  // the hour of the day: put the person where it is noon now
  const noon = ((12 - new Date().getUTCHours() + 36) % 24) - 12; await db.query(`update job_chat set tz = $1`, [`Etc/GMT${noon > 0 ? `-${noon}` : noon < 0 ? `+${-noon}` : ''}`]);
  t = await rpc('lm_ja_tick', S); ok(t.length === 1 && t[0].k === 'quiet' && (await rpc('lm_ja_tick', S)).length === 0, 'a week of silence, once', t);
  const eve = ((19 - new Date().getUTCHours() + 36) % 24) - 12; await db.query(`update job_chat set tz = $1`, [`Etc/GMT${eve > 0 ? `-${eve}` : eve < 0 ? `+${-eve}` : ''}`]);
  await db.query(`update job_apps set st = 'talk', talk = now() + interval '15 hours' where jid = 'cz:w6'`); t = await rpc('lm_ja_tick', S); ok(t.length === 1 && t[0].k === 'eve' && (await rpc('lm_ja_tick', S)).length === 0, 'the evening before, once', t);
  const c = await rpc('lm_job_chat', A), ks = c.msgs.map((x) => x.b.k); ok(['sent', 'reply', 'answered', 'hour', 'quiet', 'eve'].every((k) => ks.includes(k)) && c.msgs.every((x) => Array.isArray(x.b.rows)), 'all of it is in the chat', ks);
  await db.query(`update job_mail set at = now() - interval '181 days' where ext = 'm1'`); await rpc('lm_ja_tick', S); ok(await rpc('lm_ja_mail', { ...A, p_id: p.id }) === null, 'an old letter goes');
  ok(await rpc('lm_ja_del', A) === true && await rpc('lm_ja', A) === null && (await rpc('lm_job_chat', A)).msgs.length === 0 && (await db.query(`select count(*)::int n from job_apps where uid = $1`, [A.p_uid])).rows[0].n === 0, 'deleted: nothing stays');
  ok(await rpc('lm_job_chat_del', B) === true && await rpc('lm_ja', B) === null, 'the chat takes the helper along');
  await db.end(); console.log(bad ? `\n${bad} FAILED` : '\nALL OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
