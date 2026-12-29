// «Хаким следит за приложением» (supabase/app-watch.sql + api/_app_watch.js) against a real local Postgres: a robot is sent, its answer is taken
// once, a second failure is told once and closed when it works again. GitHub is faked. It cleans nothing up: give it a new copy of the database.
// Run: createdb -T <a database with all of supabase/*.sql> aw1 (host /tmp, port 5455), then LM_DB=aw1 node tests/app-watch.sql.cjs
const { Pool } = require('pg'); const fs = require('fs'), path = require('path');
const db = new Pool({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB, max: 6 });
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m, c ? '' : JSON.stringify(x)); };
const Q = async (s, a) => (await db.query(s, a)).rows;
const file = fs.readFileSync(path.join(__dirname, '../supabase/app-watch.sql'), 'utf8');
const types = {};
async function rpc(fn, args, admin = false) {
  if (!types[fn]) {
    const r = await Q(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`, [fn]);
    if (!r[0]) return [404, {}];
    types[fn] = Object.fromEntries((r[0].n || []).map((n, i) => [n, r[0].t[i]]));
  }
  const k = Object.keys(args), c = await db.connect();
  try {
    await c.query('begin'); await c.query(`set local role ${admin ? 'authenticated' : 'anon'}`);
    const list = k.map((x, i) => x + ' => $' + (i + 1) + '::' + types[fn][x]).join(', ');
    const r = await c.query(`select to_json(public.${fn}(${list})) r`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])));
    await c.query('commit'); return [200, r.rows[0].r];
  } catch (e) { await c.query('rollback'); return [400, { message: e.message }]; } finally { c.release(); }
}
const pushes = [], tasks = [], sent = []; let result = null, refuse = 0;
globalThis.fetch = async (u, o = {}) => {
  const js = (x, status = 200) => new Response(status === 204 ? null : JSON.stringify(x), { status });
  if (/api\.github\.com/.test(u)) {
    if (/\/dispatches$/.test(u)) { if (refuse) return js({}, refuse); sent.push(JSON.parse(o.body)); return js(null, 204); }
    if (/contents\/result\.json\?ref=app-watch$/.test(u)) return result ? js({ content: Buffer.from(JSON.stringify(result)).toString('base64') }) : js({}, 404);
    return js({}, 404);
  }
  const fn = String(u).split('/rpc/')[1], b = JSON.parse(o.body);
  if (fn === 'lm_kh_add') { pushes.push(b.p); return js(1); }
  if (fn === 'lm_hakim_targets') return js({ subs: [], settings: {} });
  if (fn === 'lm_rashid_recent') return js({ tasks: { list: tasks } });
  if (fn === 'lm_tasks_patch') { tasks.push(...b.p_add); return js(b.p_add.length); }
  const [st, v] = await rpc(fn, b); return js(v, st);
};
const P = (t, ms = 900) => ({ t, ok: true, ms, note: 'ok' }), F = (t) => ({ t, ok: false, ms: 0, note: 'Открылась главная' });
const parts = (x = {}) => ({ today: P('Сегодня'), growth: P('Развитие'), goals: P('Цели'), services: P('Страница «Сервисы»'), 's:zakat': P('Закят'), 's:quran': P('Коран'), ...x });
const state = async () => (await Q('select * from lm_aw_state'))[0], last = async () => (await Q('select * from lm_aw_runs order by id desc limit 1'))[0];
const openInc = () => Q(`select * from hakim_incidents where k = 'aw:app' and closed is null`);
(async () => {
  const t0 = Date.now(), min = (n) => new Date(t0 + n * 60000), W = await import('../api/_app_watch.js');
  ok((await W.appCron('s')) === 'no app-watch.sql', 'before the SQL it does nothing');
  await db.query(file); await db.query(file); ok(true, 'the file runs, and runs again');
  await Q(`insert into lm_config(key, val) values ('push_secret', 's') on conflict (key) do update set val = 's'`);
  const no = await Promise.all([rpc('lm_aw_get', { p_secret: 'x' }), rpc('lm_aw_ask', { p_secret: 'x', p: {} }), rpc('lm_aw_save', { p_secret: 'x', p_id: 'a', p: {}, p_alarm: {}, p_cur: {} })]);
  ok(no.every((r) => r[0] === 200 && r[1] === null) && (await rpc('lm_aw_get', { p_secret: 'x', p_light: true }))[1] === null, 'nothing without the secret', no);
  ok((await rpc('lm_admin_aw', {}))[0] === 400 && (await rpc('lm_admin_aw', {}, true))[1] === null && (await rpc('_lm_aw_view', {}))[0] === 400, 'the report is only for the owner');
  for (const t of ['lm_aw_runs', 'lm_aw_state']) ok(!(await Q(`select has_table_privilege('anon', $1, 'select') or has_table_privilege('authenticated', $1, 'select') x`, [t]))[0].x, `${t} is closed`);
  /** The robot is sent, comes back with `p`, and the server takes it at minute n. */
  const go = async (mode, p, n, only = null) => {
    const e = await W.send('s', mode, only); if (e) return e;
    result = { id: sent.at(-1).client_payload.id, mode, parts: p, shelves: mode === 'full' ? [{ id: 'a', t: 'Рамадан', l: ['zakat', 'quran'] }] : [], shots: {} };
    await Q(`update lm_aw_state set req = req || jsonb_build_object('at', $1::text)`, [min(n - 2).toISOString()]);
    const r = await W.appCron('s', min(n));
    await Q(`update lm_aw_runs set at = $1 where id = (select max(id) from lm_aw_runs)`, [min(n)]); return r;
  };
  let r = await go('full', parts(), 0); ok(r === 'full ok' && (await state()).cur.title === 'Всё открывается' && (await state()).req === null, 'a full check', r);
  ok(sent[0].event_type === 'app-watch' && Object.keys(sent[0].client_payload).length <= 10 && !JSON.stringify(sent).includes('"s"'), 'no secret goes to GitHub', sent[0]);
  ok(!pushes.length && !tasks.length, 'all is well: no push, no task');
  await W.send('s', 'short'); ok((await W.send('s', 'short')) === 'busy', 'two robots are not sent at once');
  ok((await W.appCron('s', min(2))) === 'skip', 'an old answer is not taken for the new one');
  ok((await W.appCron('s', min(30))) === 'none no answer' && (await last()).lvl === 'none' && (await state()).cur.lvl === 'ok', 'the robot is silent: says nothing about the app');
  refuse = 403; ok((await W.send('s', 'short')) === 'GitHub 403' && (await last()).data.err === 'GitHub 403' && !(await state()).req, 'GitHub refuses: noted'); refuse = 0;
  r = await go('full', parts({ 's:zakat': F('Закят') }), 40); ok(r === 'full once «Закят» не открывается' && !pushes.length && !tasks.length, 'one failure: nobody is woken', r);
  const x = await W.appCron('s', min(54)), pl = sent.at(-1).client_payload; ok(/^(again|full) sent$/.test(x), 'asked again a quarter later', x);
  if (pl.mode === 'again') ok(['today', 'services', 's:zakat'].every((k) => pl.only.includes(k)) && !pl.only.includes('s:quran'), 'only what failed and the two main screens', pl);
  await Q('update lm_aw_state set req = null');
  r = await go('again', { today: P('Сегодня'), 's:zakat': F('Закят') }, 55, ['today', 's:zakat']);
  ok(r === 'again bad «Закят» не открывается' && pushes.length === 1 && /^«Закят» не открывается с \d\d:\d\d\. Хаким уже ищет причину\.$/.test(pushes[0].body) && pushes[0].kind === 'break', 'the second in a row: at once', [r, pushes]);
  const inc = await openInc(); ok(tasks.length === 1 && tasks[0].st === 'ok' && tasks[0].link === 'aw:s:zakat' && inc.length === 1 && inc[0].notified && (await state()).cur.task, 'Хаким has the task, the incident is open', [tasks, inc]);
  await go('again', { 's:zakat': F('Закят') }, 70); ok(pushes.length === 1 && tasks.length === 1, 'the third: not told again');
  r = await go('again', { 's:zakat': P('Закят') }, 85);
  ok(pushes.length === 2 && pushes[1].kind === 'fixed' && /^«Закят» снова открывается\. Не работало с/.test(pushes[1].body) && !(await openInc()).length && JSON.stringify((await state()).alarm) === '{}', 'works again: told, closed', [r, pushes]);
  ok((await rpc('lm_aw_save', { p_secret: 's', p_id: 'old', p: { lvl: 'ok' }, p_alarm: {}, p_cur: {} }))[1] === null, 'an answer nobody waits for is not saved');
  const e0 = (await rpc('lm_aw_get', { p_secret: 's' }))[1];
  for (const [d, n] of [[1, 3], [3, 70], [0, 5]]) await Q(`insert into lm_errors(vid, path, msg, src, ua, at) select 'v', '/', 'm', '', '', now() - $1 * interval '1 day' from generate_series(1, $2)`, [d, n]);
  const v = (await rpc('lm_aw_get', { p_secret: 's' }))[1];
  ok(v.errors - e0.errors === 3 && v.errors_was - e0.errors_was === 10 && v.runs.length && v.full && v.cur.shelves.length === 1, 'the errors of people: a number', v);
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await db.end(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
