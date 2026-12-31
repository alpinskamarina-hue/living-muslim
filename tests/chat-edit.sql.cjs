// The database part of correcting a message (supabase/chat-edit.sql) without a browser; everything is rolled back.
// Run: local Postgres lmtest with supabase/*.sql incl. chat-edit.sql, then node tests/chat-edit.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const J = (x) => (x !== null && typeof x === 'object' ? JSON.stringify(x) : x);
const f = async (fn, ...a) => (await q(`select to_json(public.${fn}(${a.map((x, i) => `$${i + 1}${x !== null && typeof x === 'object' ? '::jsonb' : ''}`).join(',')})) r`, a.map(J)))[0].r;
(async () => {
  await D.connect(); await D.query('begin');
  try {
    const P = {}; for (const x of ['a', 'b', 'c', 'x']) P[x] = await f('lm_register', x.toUpperCase());
    await q(`update users set gender = 'm', created = now() - interval '9 days', nick = 'nk' || lower(name) where uid = any($1)`, [Object.values(P).map((p) => p.uid)]);
    const as = (x, fn, ...a) => f(fn, P[x].uid, P[x].token, ...a);
    const c = await as('a', 'lm_create_circle'); for (const x of ['b', 'c']) await as(x, 'lm_join', c);
    const put = async (x, code, kind, body, more = {}) => (await q(`insert into chat_msgs(code, uid, kind, body, ref, fwd, created) values ($1, $2, $3, $4, $5, $6, now() - $7::interval) returning id`, [code, P[x].uid, kind, body, J(more.ref ?? null), more.fwd ?? 0, more.ago ?? '1 minute']))[0].id * 1;
    const edit = (x, id, body, mn = null) => f('lm_chat_edit', P[x].uid, P[x].token, id, body, mn);
    const row = async (id) => (await q('select * from chat_msgs where id = $1', [id]))[0];
    const fails = async (go) => { await q('savepoint s'); try { await go(); return ''; } catch (e) { await q('rollback to s'); return e.message; } };

    ok(await f('lm_chat_edit', null, null, 0, '', null) === null, 'the probe answers null');
    const t = await put('a', c, 'text', 'Встеча в 18', { ref: { r: 5, mn: ['x'] } });
    ok((await f('lm_chat_edit', P.a.uid, 'wrong', t, 'x', null)).error === 'auth', 'a wrong token');
    ok((await edit('b', t, 'x')).error === 'auth' && (await edit('x', t, 'x')).error === 'auth', 'nobody else, neither a member nor a stranger');
    let r = await edit('a', t, '  Встреча в 18  ');
    ok(r.body === 'Встреча в 18' && r.ed && r.id * 1 === t, 'the same message with new words and the mark');
    ok((await row(t)).ref.r === 5 && !(await row(t)).ref.mn, 'it stays a reply, the old names are off');
    ok((await as('b', 'lm_chat_list', c, 0, 0)).msgs.find((m) => m.id * 1 === t).ed, 'the others get the mark');
    const same = await put('a', c, 'text', 'ок'); ok(!(await edit('a', same, 'ок ')).ed, 'nothing changed: no mark');
    ok((await edit('a', t, '   ')).error === 'empty', 'a text does not become empty');
    const ph = await put('a', c, 'photo', 'подпсь'); r = await edit('a', ph, ''); ok(r.body === '' && r.ed, 'the words under a photo may go');
    ok((await edit('a', await put('a', c, 'text', 'x', { ago: '25 hours' }), 'y')).error === 'late', 'after 24 hours it is late');
    for (const [k, more, m] of [['voice', {}, 'a voice message'], ['event', { ref: { t: 'poll' } }, 'a poll'], ['text', { fwd: 1 }, 'a forwarded one'], ['text', { ref: { t: 'loc' } }, 'a place']]) ok((await edit('a', await put('a', c, k, 'x', more), 'y')).error === 'kind', `${m} is not changed`);
    const d = await put('a', c, 'text', 'x'); await as('a', 'lm_chat_delete', d); ok((await edit('a', d, 'y')).error === 'gone', 'a deleted one stays deleted');

    const men = async (id) => (await q('select uid from chat_men where id = $1', [id])).map((x) => x.uid).join();
    const at = await put('a', c, 'text', 'Салам @nkb'); ok(await men(at) === P.b.uid, 'b is called');
    await edit('a', at, 'Салам @nkc'); ok(await men(at) === P.c.uid, 'corrected: c is called, b is not');
    await edit('a', at, 'Салам'); ok(await men(at) === '', 'no name, no call');

    const dm = 'dmdmtest'; await q('insert into circles(code, owner) values ($1, $2)', [dm, P.a.uid]);
    await q('insert into dms(code, a, b, src) values ($1, $2, $3, $4)', [dm, P.a.uid, P.b.uid, '']);
    for (const x of ['a', 'b']) await q(`insert into members(code, uid, title) values ($1, $2, 'x')`, [dm, P[x].uid]);
    const h = await put('a', dm, 'text', 'Салам');
    ok(/dm_first/.test(await fails(() => edit('a', h, 'https://spam.com'))), 'no link through a correction before the first answer');
    ok((await edit('a', h, 'Салам!')).ed, 'but the words can be corrected');
    await put('b', dm, 'text', 'Ва алейкум'); ok((await edit('a', h, 'https://ok.com')).ed, 'after the answer a link too');
    await q('insert into blocks(uid, other) values ($1, $2)', [P.b.uid, P.a.uid]);
    ok(/dm_blocked/.test(await fails(() => edit('a', h, 'ещё'))), 'nothing new to someone who blocked me');
    await as('a', 'lm_chat_delete', h); ok((await row(h)).deleted, 'deleting works as before');
    const many = []; for (let i = 0; i < 21; i++) many.push(await put('c', c, 'text', 'x'));
    let last; for (const id of many) last = await edit('c', id, 'y'); ok(last.error === 'slow', 'not more than 20 a minute');
    console.log(`ALL OK ${n}`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
