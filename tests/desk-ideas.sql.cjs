// «Идеи» of «Штаб» (supabase/desk-ideas.sql): who may add, decide and open. Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/desk-ideas.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
async function as(email, fn, args = {}) {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try {
    const k = Object.keys(args);
    const r = (await D.query(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])))).rows;
    await D.query('reset role'); await D.query('release savepoint c'); return r[0].r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
const q = async (s, a) => (await D.query(s, a)).rows;
const O = 'owner@t.dev', K = 'karina@t.dev', M = 'other@t.dev', X = 'stranger@t.dev';
const B = (len) => Buffer.alloc(len, 7).toString('base64');
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query('delete from lm_team');
    for (const [e, name, role] of [[O, 'Ильгиз', 'super'], [K, 'Карина', 'smm'], [M, 'Другой', 'mod']]) await D.query('insert into lm_team(email, name, role, joined_at) values ($1, $2, $3, now())', [e, name, role]);
    const a = await as(K, 'lm_idea_add', { p_member: null, p_t: ' Марафон ', p_body: 'Каждый день ролик', p_due: '2027-01-10' }); ok(a.id, 'she adds an idea');
    const b = await as(O, 'lm_idea_add', { p_member: K, p_t: 'Семья и Коран' }); ok(b.id, 'he adds an idea, no date');
    ok((await as(O, 'lm_idea_add', { p_member: null, p_t: 'x' })) === null && (await as(M, 'lm_idea_add', { p_member: K, p_t: 'x' })) === null && (await as(X, 'lm_idea_add', { p_member: null, p_t: 'x' })) === null, 'nobody adds into a room that is not theirs');
    ok((await as(K, 'lm_idea_add', { p_member: null, p_t: '  ' })).error === 'empty', 'an empty one is refused');
    let l = await as(O, 'lm_ideas', { p_member: K });
    ok(l.length === 2 && l[0].t === 'Марафон' && l[0].new && l[0].due === '2027-01-10' && !l[1].new, 'his list: hers is new, his own is not');
    ok((await as(O, 'lm_ideas_new'))[K] === 1 && (await as(K, 'lm_ideas_new'))[K] === 1 && JSON.stringify(await as(M, 'lm_ideas_new')) === '{}', 'one new for each side');
    const v = await as(K, 'lm_idea_file_send', { p_id: a.id, p_att: { k: 'voice', mime: 'audio/webm', sec: 34, bars: [1, 2] }, p_b64: B(400), p_top: true });
    const f = await as(O, 'lm_idea_file_send', { p_id: a.id, p_att: { k: 'file', name: 'План.pdf', mime: 'application/pdf' }, p_b64: B(3000), p_body: 'Смотри' });
    ok(v.id && f.id && !(await q('select 1 from lm_desk_msgs')).length && !(await q('select 1 from lm_desk_files')).length, 'voice and a document go into the idea, the chat stays empty');
    ok((await as(O, 'lm_idea_file_send', { p_id: a.id, p_att: { k: 'file', name: 'a.pdf' }, p_b64: B(9), p_top: true })).error === 'many' && (await as(K, 'lm_idea_file_send', { p_id: a.id, p_att: { k: 'file', name: 'a.exe' }, p_b64: B(9) })).error === 'type', 'the material of an idea is its author’s; programs are refused');
    for (const id of [v.id, f.id]) {
      ok((await as(O, 'lm_idea_file', { p_id: id })).b64 && (await as(K, 'lm_idea_file', { p_id: id })).b64, 'both open the file');
      ok((await as(M, 'lm_idea_file', { p_id: id })) === null && (await as(X, 'lm_idea_file', { p_id: id })) === null && /permission/.test((await as(null, 'lm_idea_file', { p_id: id })).err), 'others do not');
    }
    ok((await as(M, 'lm_idea_get', { p_id: a.id })) === null && (await as(M, 'lm_idea_say', { p_id: a.id, p_body: 'x' })) === null && (await as(M, 'lm_idea_set', { p_id: a.id, p_act: 'del' })) === null, 'another person of the team: closed');
    const s = await as(O, 'lm_idea_say', { p_id: a.id, p_body: 'Сколько успеем?' });
    let g = await as(K, 'lm_idea_get', { p_id: a.id });
    ok(g.top.length === 1 && g.top[0].att.sec === 34 && g.msgs.length === 2 && g.msgs[0].att.cap === 'Смотри' && !JSON.stringify(g).includes(B(300)), 'the talk, no files in the list');
    ok(await as(K, 'lm_idea_seen', { p_id: a.id }) && (await as(K, 'lm_idea_get', { p_id: a.id })).msgs.every((m) => m.seen) && (await as(O, 'lm_ideas_new'))[K] === 1, 'she read it; it is still new for him');
    await as(O, 'lm_idea_seen', { p_id: a.id }); ok(!(await as(O, 'lm_ideas_new'))[K], 'he opened it');
    // the decision
    for (const act of ['go', 'later', 'done', 'talk']) ok((await as(K, 'lm_idea_set', { p_id: a.id, p_act: act })).error === 'owner', `she cannot decide: ${act}`);
    const go = await as(O, 'lm_idea_set', { p_id: a.id, p_act: 'go' });
    let t = await q('select * from lm_desk_tasks'); ok(go.msg && t.length === 1 && t[0].t === 'Марафон' && t[0].own && t[0].due, 'taken: her task with the same date');
    await as(O, 'lm_idea_set', { p_id: a.id, p_act: 'go' }); ok((await q('select 1 from lm_desk_tasks')).length === 1, 'twice makes no second task');
    await as(K, 'lm_idea_set', { p_id: a.id, p_act: 'due', p_v: { due: '2027-01-12' } });
    ok((await q(`select due::text d from lm_desk_tasks`))[0].d === '2027-01-12' && (await as(O, 'lm_idea_get', { p_id: a.id })).msgs.at(-1).body === 'Срок: до 12.01.2027', 'she moves the date: the task too, and he sees it');
    ok((await as(K, 'lm_idea_set', { p_id: a.id, p_act: 'due', p_v: { due: 'завтра' } })).error === 'date', 'not a date');
    await as(K, 'lm_desk_task', { p_member: null, p_act: 'done', p_id: Number(t[0].id) });
    g = await as(O, 'lm_idea_get', { p_id: a.id }); ok(g.st === 'done' && g.msgs.at(-1).body === 'Готово' && !g.msgs.at(-1).own, 'the task is ticked: the idea is done');
    await as(K, 'lm_desk_task', { p_member: null, p_act: 'undone', p_id: Number(t[0].id) }); ok((await as(O, 'lm_idea_get', { p_id: a.id })).st === 'go', 'and back');
    const c0 = (await as(O, 'lm_idea_get', { p_id: a.id })).msgs.length; await as(K, 'lm_idea_set', { p_id: a.id, p_act: 'done' });
    g = await as(O, 'lm_idea_get', { p_id: a.id }); ok(g.st === 'done' && g.msgs.length === c0 + 1 && (await q('select done from lm_desk_tasks'))[0].done, 'she may finish what is taken; one line, the task is ticked');
    await as(O, 'lm_idea_set', { p_id: a.id, p_act: 'later' }); ok(!(await q('select 1 from lm_desk_tasks')).length && (await as(O, 'lm_idea_get', { p_id: a.id })).st === 'later', 'put off: the task goes away');
    // words
    ok((await as(O, 'lm_idea_set', { p_id: a.id, p_act: 'edit', p_v: { t: 'x' } })).error === 'owner' && (await as(K, 'lm_idea_set', { p_id: a.id, p_act: 'edit', p_v: { t: 'Марафон 30 дней', body: '' } })).id, 'only the author changes the words');
    // push
    const p = await as(K, 'lm_idea_ping', { p_id: a.id }); ok(p.to === 'owner' && p.fresh && p.t === 'Марафон 30 дней' && (await as(K, 'lm_idea_ping', { p_id: a.id })) === null, 'a push for the new idea, once');
    const p2 = await as(O, 'lm_idea_ping', { p_id: a.id, p_msg: s.id }); ok(p2.to === 'member' && p2.body === 'Сколько успеем?' && (await as(K, 'lm_idea_ping', { p_id: a.id, p_msg: f.id })) === null, 'a push for a reply, only from who wrote it');
    // the reminder
    await q(`insert into lm_config(key, val) values ('push_secret', 's') on conflict (key) do update set val = 's'`);
    const h = Number((await q(`select extract(hour from now() at time zone 'Europe/Amsterdam') h`))[0].h);
    await q(`update lm_desk_ideas set due = (now() at time zone 'Europe/Amsterdam')::date + 1, st = 'talk'`);
    ok((await as(null, 'lm_ideas_due', { p_secret: 'bad' })) === null, 'no secret: nothing');
    const r1 = await as(null, 'lm_ideas_due', { p_secret: 's' }), r2 = await as(null, 'lm_ideas_due', { p_secret: 's' });
    ok(h >= 10 && h <= 20 ? r1.length === 2 && r1[0].member === K && r2.length === 0 : r1.length === 0, `the reminder: once, by day only (${h} h, ${r1.length})`);
    ok((await as(K, 'lm_idea_set', { p_id: b.id, p_act: 'del' })).error === 'owner' && (await as(O, 'lm_idea_set', { p_id: a.id, p_act: 'del' })).id && !(await q('select 1 from lm_desk_idea_files')).length, 'she cannot delete his; the files go with the idea');
    ok((await q(`select what from lm_team_log where actor = $1 and what in ('новая идея', 'идея готова')`, [K])).length === 2, 'the journal');
    // the chat: an answer to one message and smiles
    const m1 = await as(K, 'lm_desk_say', { p_member: null, p_body: 'Готово' }), m2 = await as(O, 'lm_desk_say', { p_member: K, p_body: 'Отлично' });
    ok((await as(O, 'lm_desk_re', { p_id: m2.id, p_re: m1.id })) === true && (await as(M, 'lm_desk_re', { p_id: m1.id, p_re: m2.id })) === false && (await as(K, 'lm_desk_re', { p_id: m2.id, p_re: m1.id })) === false, 'an answer to one message, only on your own');
    ok(await as(O, 'lm_desk_react', { p_id: m1.id, p_e: '👍' }) && await as(K, 'lm_desk_react', { p_id: m1.id, p_e: '❤️' }), 'a smile of each side');
    let c = await as(K, 'lm_desk_get'); const x1 = c.msgs.find((m) => m.id === m1.id); ok(c.msgs.find((m) => m.id === m2.id).re === m1.id && x1.rx.o === '👍' && x1.rx.m === '❤️', 'both see the answer and the smiles');
    await as(O, 'lm_desk_react', { p_id: m1.id, p_e: '👍' }); c = await as(K, 'lm_desk_get'); ok(!c.msgs.find((m) => m.id === m1.id).rx.o, 'again: taken off');
    ok((await as(M, 'lm_desk_react', { p_id: m1.id, p_e: '👍' })) === false && (await as(O, 'lm_desk_react', { p_id: m1.id, p_e: '<b>' })) === false, 'others and not a smile: refused');
    const s2 = await as(K, 'lm_idea_say', { p_id: b.id, p_body: 'Могу в воскресенье' }), s3 = await as(O, 'lm_idea_say', { p_id: b.id, p_body: 'Хорошо', p_re: s2.id });
    await as(O, 'lm_desk_react', { p_id: s2.id, p_e: '🤲', p_idea: true }); const gb = await as(K, 'lm_idea_get', { p_id: b.id });
    ok(gb.msgs.find((m) => m.id === s3.id).re === s2.id && gb.msgs.find((m) => m.id === s2.id).rx.o === '🤲', 'the same in an idea');
    console.log(`\n${n} checks passed`);
  } catch (e) { console.error('FAILED', e.message); process.exitCode = 1; } finally { await D.query('rollback').catch(() => {}); await D.end(); }
})();
