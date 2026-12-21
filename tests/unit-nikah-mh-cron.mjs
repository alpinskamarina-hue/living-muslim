// «Мухтасиб утверждает анкеты никаха»: the round of api/_muhtasib.js against the local base (lmtest with nikah-mh.sql),
// the model faked by the profile text. Checks what he decides himself and what goes to the owner.
// Run: NODE_PATH=/tmp/nm/node_modules node tests/unit-nikah-mh-cron.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
await db.connect();
const q = async (sql, a = []) => (await db.query(sql, a)).rows;
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

// Supabase REST → local Postgres as anon
const told = [];
globalThis.fetch = async (url, o = {}) => {
  const m = String(url).match(/\/rest\/v1\/rpc\/(\w+)$/);
  if (!m) return new Response('{}', { status: 200 });
  const fn = m[1]; const args = JSON.parse(o.body || '{}');
  if (fn === 'lm_hakim_targets') { told.push(args); return new Response('null', { status: 200 }); }
  const t = (await q(`select proargnames n, (select array_agg(format_type(x, null) order by i) from unnest(proargtypes) with ordinality u(x, i)) t from pg_proc where proname = $1`, [fn]))[0];
  if (!t) return new Response('no', { status: 404 });
  const ty = {}; (t.n || []).forEach((n, i) => { ty[n] = t.t[i]; });
  const keys = Object.keys(args);
  try {
    await db.query('begin'); await db.query('set local role anon');
    const r = await db.query(`select to_json(public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${ty[k] || 'text'}`).join(', ')})) r`, keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])));
    await db.query('commit');
    return new Response(JSON.stringify(r.rows[0].r), { status: 200 });
  } catch (e) { await db.query('rollback'); return new Response(e.message, { status: 400 }); }
};
// the model: verdict by words in the profile text
const client = { messages: { create: async (p) => {
  const tool = p.tools[0].name; const txt = JSON.stringify(p.messages);
  let input = {};
  if (tool === 'nikah') {
    input = /спонсор/.test(txt) ? { verdict: 'fix', problems: ['Просит деньги'], fix_ru: 'убери просьбу о спонсоре', fix_en: 'remove the sponsor request', under18: false, note: 'деньги' }
      : /мисьяр/.test(txt) ? { verdict: 'owner', problems: ['Спорный вопрос фикха'], fix_ru: '', fix_en: '', under18: false, note: 'мисьяр: спорно, решай ты' }
      : /школ/.test(txt) ? { verdict: 'ok', problems: [], fix_ru: '', fix_en: '', under18: true, note: 'пишет, что учится в школе' }
      : { verdict: 'ok', problems: [], fix_ru: '', fix_en: '', under18: false, note: 'всё по правилам' };
  }
  return { content: [{ type: 'tool_use', name: tool, input }], usage: { input_tokens: 10, output_tokens: 10 } };
} } };
const { muhtasibCron, nkWatch } = await import('../api/_muhtasib.js');

const P = { a: 'c0000000-0000-4000-a000-00000000000a', b: 'c0000000-0000-4000-a000-00000000000b', c: 'c0000000-0000-4000-a000-00000000000c', d: 'c0000000-0000-4000-a000-00000000000d', e: 'c0000000-0000-4000-a000-00000000000e', f: 'c0000000-0000-4000-a000-00000000000f' };
await q("insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'");
await q('truncate mh_items cascade');
await q("update mh_cfg set cfg = '{\"hired\": true}'::jsonb, st = '{\"cp\": 0, \"up\": 0, \"du\": 0}'::jsonb");
await q('update nikah_profiles set active = false, mh_hold = false');
const mk = async (uid, g, about, age = '27') => {
  await q("insert into users(uid, token_hash, name, gender) values ($1, 'x', 'p', $2) on conflict (uid) do update set gender = excluded.gender", [uid, g]);
  await q(`insert into nikah_profiles(uid, gender, data, about, active, open, self_wali, lat, lng) values ($1, $2, $3::jsonb, $4, true, true, $2 = 'f', 52.3, 4.9)
    on conflict (uid) do update set gender = excluded.gender, data = excluded.data, about = excluded.about, active = true, open = true, mh_hold = false, updated = now()`,
    [uid, g, JSON.stringify({ age, city: 'Амстердам', prayer: '5' }), about]);
};
await mk(P.a, 'f', 'Учусь на медсестру, люблю готовить');
await mk(P.b, 'm', 'Пишите в WhatsApp +31 612345678');
await mk(P.c, 'm', 'Ищу спонсора для переезда');
await mk(P.d, 'f', 'Ищу никах мисьяр');
await mk(P.e, 'f', 'Ещё учусь в школе');
await mk(P.f, 'm', 'Ищу жену, работаю', '40');
await q("update users set gender = 'f' where uid = $1", [P.f]); // gender does not match → fake
const r = await muhtasibCron('S', client, { force: true });
console.log('  round:', r);
const it = Object.fromEntries((await q("select who::text, status, sev, label, did, propose, fix from mh_items where src = 'nikah'")).map((x) => [x.who, x]));
const st = async (u) => (await q('select mh_ok, mh_hold, active from nikah_profiles where uid = $1', [u]))[0];
check(it[P.a]?.did === 'approved' && (await st(P.a)).mh_ok, 'clean profile: approved by himself');
check(it[P.b]?.status === 'auto' && it[P.b]?.did === 'held' && /телефон/.test(it[P.b].fix) && !(await st(P.b)).mh_ok, 'phone in the text: back for a fix by himself');
check(it[P.c]?.status === 'auto' && /спонсор/.test(it[P.c].fix), 'money: back for a fix with the model\'s words');
check(it[P.d]?.status === 'wait' && it[P.d]?.propose === 'ok' && !(await st(P.d)).mh_ok, 'disputed fiqh: to the owner, not shown');
check(it[P.e]?.sev === 'urgent' && it[P.e]?.label === 'child', 'under 18: urgent to the owner');
check(it[P.f]?.status === 'wait' && it[P.f]?.label === 'fake' && it[P.f]?.propose === 'fake', 'gender does not match: fake → only the owner');
check(told.some((t) => t.p_secret === 'S'), 'Хадиджа was told (urgent / waiting cases)');
const nt = await q("select uid::text, kind from mh_notices where kind like 'nikah%' and uid = any($1::uuid[])", [Object.values(P)]);
check(nt.some((n) => n.uid === P.a && n.kind === 'nikah_ok') && nt.some((n) => n.uid === P.b && n.kind === 'nikah_fix') && !nt.some((n) => n.uid === P.d), 'notices: approved, fix; nothing yet to who waits for the owner');

// third fix in a row → owner
await q("insert into mh_items(src, ref, who, label, status, did) values ('nikah', 'x1', $1, 'contact', 'auto', 'held'), ('nikah', 'x2', $1, 'contact', 'auto', 'held')", [P.b]);
await q("update nikah_profiles set about = 'Мой телеграм @brother_b', updated = now() + interval '2 seconds' where uid = $1", [P.b]);
await muhtasibCron('S', client, { force: true });
const b2 = (await q("select status, propose from mh_items where src = 'nikah' and who = $1 order by id desc limit 1", [P.b]))[0];
check(b2.status === 'wait' && b2.propose === 'fix', 'the third failed fix goes to the owner');

// «Всегда спрашивать»
await q("update mh_cfg set cfg = cfg || '{\"nk_mode\": \"ask\"}'::jsonb");
await q("update nikah_profiles set about = 'Учусь на медсестру', updated = now() + interval '3 seconds' where uid = $1", [P.a]);
await muhtasibCron('S', client, { force: true });
const a2 = (await q("select status, propose from mh_items where src = 'nikah' and who = $1 order by id desc limit 1", [P.a]))[0];
check(a2.status === 'wait' && a2.propose === 'ok' && !(await st(P.a)).mh_ok, '«Всегда спрашивать»: even a clean profile waits for the owner');

// paused: profiles wait, Хадиджа is told once
await q("update mh_cfg set cfg = cfg || '{\"off\": true, \"nk_mode\": \"report\"}'::jsonb, st = st - 'nk_alarm'");
await q("update nikah_profiles set about = 'Новый текст', updated = now() - interval '20 minutes' where uid = $1", [P.a]);
told.length = 0;
const r3 = await nkWatch('S', 'Мухтасиб на паузе.');   // what push-tick and the round call when he is paused
check(/nk stuck 1, told/.test(r3) && told.length === 1, `paused: «анкеты ждут» to Хадиджа (${r3})`);
const r4 = await nkWatch('S', 'Мухтасиб на паузе.');
check(/nk stuck 1$/.test(r4), 'and not again within 3 hours');
console.log(fails ? `FAILED ${fails}` : 'ALL OK');
await db.end();
process.exit(fails ? 1 : 0);
