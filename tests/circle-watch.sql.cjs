// Хаким checks the circle (supabase/circle-watch.sql + api/_circle_watch.js) against a real local Postgres: the two members write, send, call,
// and nothing of them is left; what is broken in the database is found, told once and closed when it works again.
// Run: a local Postgres database with all of supabase/*.sql (host /tmp, port 5455): LM_DB=<its name> node tests/circle-watch.sql.cjs
const { Pool } = require('pg'); const fs = require('fs'), path = require('path');
const db = new Pool({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB, max: 6 });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const Q = async (s, a) => (await db.query(s, a)).rows;
const file = (f) => fs.readFileSync(path.join(__dirname, '../supabase', f), 'utf8');
const types = {};
async function rpc(fn, args, admin = false) {
  if (!types[fn]) { const r = await Q(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`, [fn]); if (!r[0]) return [404, {}]; types[fn] = Object.fromEntries((r[0].n || []).map((n, i) => [n, r[0].t[i]])); }
  const k = Object.keys(args), c = await db.connect();
  try {
    await c.query('begin'); await c.query(`set local role ${admin ? 'authenticated' : 'anon'}`);
    await c.query(`select set_config('request.headers', '{"x-forwarded-for":"9.9.9.9"}', true)`);
    const r = await c.query(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}::${types[fn][x]}`).join(', ')})) r`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])));
    await c.query('commit'); return [200, r.rows[0].r];
  } catch (e) { await c.query('rollback'); return [400, { message: e.message }]; } finally { c.release(); }
}
const pushes = [], tasks = [], calls = []; let cut = null;
globalThis.fetch = async (u, o = {}) => {
  const js = (x, status = 200) => new Response(JSON.stringify(x), { status });
  if (/rtc\.live\.cloudflare/.test(u)) return cut === 'turn' ? js({}, 500) : js({ iceServers: { urls: ['stun:x:3478', 'turn:x:3478?transport=udp'] } });
  const fn = String(u).split('/rpc/')[1], b = JSON.parse(o.body); calls.push([fn, b]);
  if (fn === 'lm_kh_add') { pushes.push(b.p); return js(1); }
  if (fn === 'lm_hakim_targets') return js({ subs: [], settings: {} });
  if (fn === 'lm_rashid_recent') return js({ tasks: { list: tasks } });
  if (fn === 'lm_tasks_patch') { tasks.push(...b.p_add); return js(b.p_add.length); }
  const [st, v] = await rpc(fn, b); return js(v, st);
};
const E = { CF_TURN_KEY_ID: 'x', CF_TURN_KEY_TOKEN: 'y' };
/** Every table of the database with how many rows it has, without our own and the counters of robots. */
const count = async () => Object.fromEntries(await Promise.all((await Q(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and relname not like 'lm_cw_%' and relname not in ('lm_rate', 'hakim_incidents')`)).map(async ({ relname: t }) => [t, (await Q(`select count(*)::int n from public."${t}"`))[0].n])));
const last = async () => (await Q('select * from lm_cw_runs order by id desc limit 1'))[0];
const older = (m) => Q(`update lm_cw_runs set at = at - $1 * interval '1 minute'`, [m]);

(async () => {
  await db.query(file('circle-watch.sql')); await db.query(file('circle-watch.sql')); ok(true, 'the file runs, and runs again');
  await db.query(file('schema.sql').match(/create or replace function public\._lm_ok\([\s\S]*?\$\$;/)?.[0] || (() => { throw new Error('_lm_ok'); })());
  await Q(`insert into lm_config(key, val) values ('push_secret', 's') on conflict (key) do update set val = 's'`);
  await Q('truncate lm_cw_runs, lm_cw_days, lm_cw_live'); await Q(`delete from lm_rate where kind = 'cw'`); await Q(`update lm_cw_state set alarm = '{}'`); await Q(`delete from hakim_incidents where k like 'cw:%'`);
  const W = await import('../api/_circle_watch.js');
  for (const f of ['lm_cw_open', 'lm_cw_close', 'lm_cw_get']) ok((await rpc(f, { p_secret: 'x' }))[1] === null, `${f}: nothing without the secret`);
  ok((await rpc('lm_cw_save', { p_secret: 'x', p: { lvl: 'ok' }, p_alarm: {} }))[1] === null && !(await last()), 'lm_cw_save: the same');
  ok((await rpc('_lm_cw_view', {}))[0] === 400 && (await rpc('lm_admin_cw', {}))[0] === 400 && (await rpc('lm_admin_cw', {}, true))[1] === null, 'the report is only for the owner');

  // a real post with a photo, so that «Лента» has something to open
  const au = '00000000-0000-4000-a000-0000000000f1';
  await Q(`insert into users(uid, token_hash, name, nick) values ($1, 'x', 'Автор', 'avtorcw') on conflict do nothing`, [au]);
  const post = (await Q(`insert into user_posts(uid, body, photo, aud, status) values ($1, 'Пост', true, 'all', 'ok') returning id`, [au]))[0].id; await Q(`insert into user_post_photo(id, mime, data) values ($1, 'image/jpeg', '\\x${'ab'.repeat(3000)}')`, [post]);
  const n0 = await count();
  let r = await W.circleRound('s', true, null, E), l = await last(); const p = l.data.parts;
  ok(r === 'full ok' && l.lvl === 'ok' && ['msg', 'circ', 'feed', 'call'].every((k) => p[k].ok), 'the full check passes', [r, l]); ok(p.feed.note === 'Посты и фото на месте' && p.feed.pic === 3, 'the feed was opened with its photo', p.feed);
  console.log('   ', Object.entries(p).map(([k, x]) => `${k} ${x.ms} ms, ${x.note}`).join(' | '));
  const n1 = await count(), diff = Object.keys(n0).filter((t) => n0[t] !== n1[t]);
  ok(!diff.length && !(await Q('select 1 from lm_cw_live')).length, `nothing is left in any of ${Object.keys(n0).length} tables`, diff.map((t) => [t, n0[t], n1[t]]));
  ok(!calls.some(([f]) => /post_add|upost_add|story_add/.test(f)), 'nothing is published');
  const live = calls.length; r = await W.circleRound('s', false, null, E); ok(r === 'short ok' && !(await last()).data.parts.feed, `the short one: only a message and a call, ${calls.length - live} requests`, r);
  ok(!pushes.length && !tasks.length, 'all is well: no push, no task');

  // while it runs: nobody can find the two, a second check waits, a broken-off one is cleaned by the next
  const o = (await rpc('lm_cw_open', { p_secret: 's' }))[1];
  ok((await rpc('lm_cw_open', { p_secret: 's' }))[1].busy, 'two checks do not run at once');
  const find = async (f, a) => JSON.stringify((await rpc(f, a))[1] ?? '');
  const seen = (await Promise.all([find('lm_circle_mates', { p_uid: au, p_token: 'x' }), find('lm_open_circles', { p_uid: null, p_token: null, p_gender: '' })])).join('');
  ok(!seen.includes(o.a.uid) && !seen.includes(o.circle) && !(await Q('select 1 from circle_open where code in ($1, $2)', [o.circle, o.dm])).length, 'not in the catalogue, not among people');
  ok(!(await Q(`select 1 from users where uid in ($1, $2) and (nick is not null or findable or auth_id is not null)`, [o.a.uid, o.b.uid])).length, 'no nick, no account: a search by nick does not find them');
  await Q(`update lm_cw_live set at = now() - interval '5 minutes'`); r = await W.circleRound('s', false, null, E);
  ok(r === 'short ok' && !(await Q('select 1 from users where uid = $1', [o.a.uid])).length, 'what a broken-off check left is gone', r);

  // messages do not get through: the first time only noted, the second is an alarm, then it works again
  const src = (await Q(`select pg_get_functiondef('public.lm_chat_list'::regproc) d`))[0].d;
  await Q(src.replace(/\bbegin\b/i, `begin if p_uid is not null then return json_build_object('msgs', '[]'::json); end if;`));
  r = await W.circleRound('s', false, null, E); ok(r.startsWith('short once') && !pushes.length && !tasks.length, 'one failure: nobody is woken', r);
  await older(15); r = await W.circleRound('s', false, null, E);
  ok(r.startsWith('short bad') && pushes.length === 1 && /^Сообщения в Круге не доходят с \d\d:\d\d\. Хаким уже ищет причину\.$/.test(pushes[0].body) && pushes[0].kind === 'break', 'the second in a row: at once', [r, pushes]);
  ok(tasks.length === 1 && tasks[0].to === 'hakim' && tasks[0].st === 'ok' && (await Q(`select 1 from hakim_incidents where k = 'cw:msg' and closed is null and notified`)).length === 1, 'Хаким has the task, the incident is open');
  await older(15); await W.circleRound('s', false, null, E); ok(pushes.length === 1 && tasks.length === 1, 'the third: not told again');
  await Q(src); await older(15); r = await W.circleRound('s', false, null, E);
  ok(r === 'short ok' && pushes.length === 2 && pushes[1].kind === 'fixed' && /снова доходят/.test(pushes[1].body) && !(await Q(`select 1 from hakim_incidents where k like 'cw:%' and closed is null`)).length, 'it works again: told, closed', [r, pushes]);
  ok(JSON.stringify((await Q('select alarm from lm_cw_state'))[0].alarm) === '{}', 'no alarm is left');

  tasks.length = pushes.length = 0; await older(60); cut = 'turn'; await W.circleRound('s', false, null, E); await older(15); await W.circleRound('s', false, null, E); cut = null;
  ok(pushes.length === 1 && /^Звонки в Круге не проходят/.test(pushes[0].body) && /сервер связи/.test((await last()).data.found.p), 'the relay of calls is silent twice', pushes); await W.circleRound('s', false, null, E);
  // the feed is not urgent
  tasks.length = pushes.length = 0; await older(60); const fd = (await Q(`select pg_get_functiondef('public.lm_world_feed'::regproc) d`))[0].d;
  await Q(fd.replace(/\bbegin\b/i, `begin raise exception 'broken';`)); await W.circleRound('s', true, null, E); await older(12); r = await W.circleRound('s', true, null, E); l = await last();
  ok(l.title === 'Лента не открывается' && l.data.sub === 'Остальное работает.' && !pushes.length && tasks.length === 1 && tasks[0].code && tasks[0].st === 'took', '«Лента» is broken: a task for Claude, no push', [l, pushes, tasks]); await Q(fd);
  ok(!Object.entries(await count()).filter(([t, n]) => n !== n0[t]).length, 'after all this still nothing is left');

  // the numbers of the phones
  await rpc('lm_cw_hit', { p: { open: 3, lost: 1, evil: 5, call: 'x', broke: -4, unsent: 1e9 } }); await rpc('lm_cw_hit', { p: { open: 2 } });
  const d = Object.fromEntries((await Q('select k, n from lm_cw_days')).map((x) => [x.k, x.n])); ok(JSON.stringify(d) === JSON.stringify({ lost: 1, unsent: 50, open: 5 }) || (d.open === 5 && d.lost === 1 && d.unsent === 50 && !d.call && !d.broke && !d.evil), 'only known numbers, capped', d);
  ok((await Q(`select string_agg(attname, ',' order by attnum) c from pg_attribute where attrelid = 'lm_cw_days'::regclass and attnum > 0`))[0].c === 'day,k,n', 'a day, a kind, a number: nothing about a person');
  for (let i = 0; i < 130; i++) await rpc('lm_cw_hit', { p: { open: 1 } }); ok((await Q(`select n from lm_cw_days where k = 'open'`))[0].n < 126, 'one address cannot flood it');
  await Q('delete from users where uid = $1', [au]);
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await db.end(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
