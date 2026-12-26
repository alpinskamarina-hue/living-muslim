// The base of «Штаб для сотрудника» (supabase/karina-hq.sql): who may do what. Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/karina-hq.sql.cjs (LM_DB=<base> chooses another one)
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const amr = (d = 0) => [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - d * 86400 }];
/** A call as the browser makes it: role authenticated, the sign-in of this email. An error is returned as {err}. */
async function as(email, fn, args = {}, old = 0) {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated', amr: amr(old) } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try {
    const k = Object.keys(args);
    const r = await q(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])));
    await D.query('reset role'); await D.query('release savepoint c');
    return r[0].r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
const O = 'owner@t.dev', K = 'karina@t.dev', M = 'mod@t.dev', X = 'stranger@t.dev';
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await q('delete from lm_team'); await q('delete from safir_items');
    await q(`insert into lm_team(email, name, role) values ($1, 'Ильгиз', 'super')`, [O]);
    let r = await as(O, 'lm_team_put', { p_who: K, p_name: 'Карина', p_role: 'smm', p_countries: '{}', p_perms: { safir: 'do', money: 'do' }, p_days: 90 });
    ok(r.new === true, 'the owner invites with the new role');
    await as(O, 'lm_team_put', { p_who: M, p_name: 'Модератор', p_role: 'mod', p_countries: '{}', p_perms: { reports: 'do', nikah: 'do', safir: 'ask' }, p_days: 0 });
    ok((await q(`select perms from lm_team where email = $1`, [K]))[0].perms.money === undefined, 'money is never given');

    // Сафир
    const it = (await q(`insert into safir_items(kind, plats, topic, status, at, script) values ('tg', '{tg,ig}', 'Зачем вали', 'script', now() + interval '3 hours', '{"title":"x"}') returning id`))[0].id;
    for (const [fn, a] of [['lm_safir_state', {}], ['lm_safir_wr_list', {}], ['lm_safir_grp_state', {}]]) {
      ok((await as(K, fn, a)) && !(await as(K, fn, a)).err, `${fn}: open to her`);
      ok((await as(M, fn, a)) === null && (await as(X, fn, a)) === null, `${fn}: closed to others`);
      ok(await as(O, fn, a), `${fn}: open to the owner`);
    }
    ok((await as(K, 'lm_safir_state', {}, 31)) === null, 'a sign-in older than 30 days is not enough');
    ok((await as(K, 'lm_can', { p_section: 'safir' })) === true && (await as(K, 'lm_can', { p_section: 'nikahdesk' })) === false && (await as(M, 'lm_can', { p_section: 'safir' })) === false && (await as(K, 'lm_can', { p_section: 'money' })) === false, 'lm_can');
    ok((await as(K, 'lm_is_admin')) === false, 'she is not an admin');
    const log0 = (await q('select coalesce(max(id), 0) m from lm_team_log'))[0].m; // the journal cannot be cleaned
    await as(K, 'lm_safir_edit', { p_id: it, p_patch: { text: 'a' } }); await as(K, 'lm_safir_edit', { p_id: it, p_patch: { text: 'b' } });
    ok((await as(K, 'lm_safir_act', { p_id: it, p_act: 'go' })).r === 'ok', 'she publishes');
    let log = await q(`select kind, what, target, actor from lm_team_log where kind = 'safir' and id > ${log0} order by id`);
    ok(log.length === 2 && log[0].what === 'пост изменён' && /^публикация: \d\d\.\d\d \d\d:\d\d \(tg, ig\)$/.test(log[1].what) && log[1].target === `#${it} Зачем вали` && log.every((x) => x.actor === K), 'both are in the journal, typing once');
    await as(O, 'lm_safir_cfg_set', { p_cfg: { tg_chat: '@lm', apps: { ig: { id: '1', secret: 'TOPSECRET' } } } }); await q(`update safir_cfg set tok = '{"ig":{"token":"T"}}'`);
    const keys = async () => JSON.stringify((await q(`select cfg->'apps' a, cfg->'tg_chat' c, tok from safir_cfg`))[0]); const k0 = await keys();
    for (const c of [{ apps: { ig: { id: 'karina@t.dev', secret: 'herpassword' } } }, { disc: 'ig' }, { tg_chat: '@other' }]) ok(/owner only/.test((await as(K, 'lm_safir_cfg_set', { p_cfg: c })).err), `she cannot connect or disconnect: ${Object.keys(c)}`);
    ok(k0.includes('TOPSECRET') && (await keys()) === k0, 'the keys of the networks stay as they were');
    await as(K, 'lm_safir_cfg_set', { p_cfg: { budget: 50 } });
    log = await q(`select what, target from lm_team_log where what like 'настройки%'`);
    ok(log.length === 1 && log[0].target.includes('budget') && !JSON.stringify(log).includes('TOPSECRET'), 'settings: names only, no keys');
    ok(!JSON.stringify(await as(K, 'lm_safir_state')).includes('TOPSECRET'), 'the keys do not come back');
    await as(O, 'lm_safir_act', { p_id: it, p_act: 'back' });
    ok((await q(`select count(*)::int n from lm_team_log where kind = 'safir' and actor = $1`, [O]))[0].n === 0, 'the owner is not journaled');
    ok((await as(K, 'lm_team_note', { p_section: 'safir', p_what: 'съёмка ролика', p_target: '#1' })) === true && (await as(M, 'lm_team_note', { p_section: 'safir', p_what: 'x' })) === false, 'the server note');

    // everything else stays closed
    for (const [fn, a] of [['lm_mh_state', {}], ['lm_kh_state', {}], ['lm_khazin_state', { p_days: 7 }], ['lm_amin_state', { p_days: 7 }], ['lm_team_list', {}], ['lm_hq_users', {}], ['lm_admin_hakim', {}], ['lm_desk_inbox', {}], ['lm_nk_desk_state', {}], ['lm_mh_decide', { p_id: 1, p_act: 'ok' }]]) {
      const v = await as(K, fn, a); ok(v === null || (v.err && !/syntax/.test(v.err)), `${fn}: closed to her`);
    }
    for (const fn of ['_lm_mh_decide_desk', '_lm_sec', '_lm_desk_of', '_lm_team_log']) ok(/permission denied|does not exist/.test((await as(K, fn, fn === '_lm_mh_decide_desk' ? { p_id: 1, p_act: 'ok', p_note: '' } : fn === '_lm_team_log' ? { p_kind: 'a', p_what: 'b' } : fn === '_lm_sec' ? { p_section: 'safir' } : { p_member: K })).err), `${fn}: not callable`);
    await D.query('savepoint t'); await D.query('set local role authenticated');
    ok(await D.query('select * from lm_desk_msgs').then(() => false, () => true), 'the table itself is closed'); await D.query('rollback to savepoint t');

    // Никах
    const P = {}; for (const x of ['А', 'Б']) P[x] = (await q(`select lm_register($1) r`, [`Имя${x}`]))[0].r.uid;
    await q(`insert into nikah_profiles(uid, gender, data, about, active, pic, pic_blur) values ($1, 'f', '{"age":"27"}', 'о себе', true, 'data:clear', 'data:blur')`, [P['А']]);
    const ver = (await q(`select _lm_nk_ver(p) v from nikah_profiles p where uid = $1`, [P['А']]))[0].v;
    const mk = async (src, ref, label, sev, ctx, extra = {}) => (await q(`insert into mh_items(src, ref, who, by_uid, label, sev, did, note, propose, ctx) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`, [src, ref, P['А'], src === 'nikah' ? null : P['Б'], label, sev, extra.did || '', extra.note || '', extra.propose || '', ctx]))[0].id;
    const a1 = await mk('nikah', ver, 'contact', 'wait', { name: 'Амина', t: 'Я Амина, пиши @amina_nl или +31 6 1234 5678, amina@mail.com, https://t.me/amina', g: 'f', data: { age: 27, country: 'Нидерланды', city: 'Утрехт' } }, { note: 'Амина оставила телефон' });
    const c1 = await mk('nikah_rep', 'r1', 'rude', 'wait', { t: 'текст', reason: 'грубо' });
    const f1 = await mk('nikah', 'x:1', 'fake', 'wait', { t: 'фейк' }); const u1 = await mk('nikah_rep', 'r2', 'rude', 'urgent', { t: 'x' }); const h1 = await mk('chat', 'c1', 'rude', 'wait', { t: 'секретный чат' });
    await as(O, 'lm_team_put', { p_who: K, p_name: 'Карина', p_role: 'smm', p_countries: '{}', p_perms: { safir: 'do', nikahdesk: 'do' }, p_days: 90 });
    r = await as(K, 'lm_nk_desk_state'); const js = JSON.stringify(r);
    ok(r.items.length === 2 && r.own === 2 && !js.includes('секретный'), 'only what she may decide; hard cases are a number');
    ok(!/Амина|amina|1234|Утрехт|data:clear/.test(js) && !js.includes('data:blur') && r.items.every((x) => x.t === '') && !js.includes(P['А']), 'no text of the profile or photo, name, contacts, city, id or clear photo');
    ok((await as(M, 'lm_nk_desk_state')) === null, 'the old right «nikah» does not open the desk');
    const dec = (id, act, note = '') => as(K, 'lm_nk_desk_decide', { p_id: id, p_act: act, p_note: note });
    ok((await dec(f1, 'ok')).error === 'own' && (await dec(u1, 'warn')).error === 'own' && (await dec(h1, 'warn')).error === 'own', 'fake, urgent, other places: only the owner');
    ok((await dec(a1, 'fake')).error === 'act' && (await dec(c1, 'ban')).error === 'act', 'no block, no «fake»');
    r = await dec(a1, 'fix', 'Убери контакты'); ok(r.ok, `she returns a profile (${JSON.stringify(r)})`);
    ok((await q(`select mh_hold h from nikah_profiles where uid = $1`, [P['А']]))[0].h === true && (await q(`select count(*)::int n from mh_notices where uid = $1 and kind = 'nikah_fix'`, [P['А']]))[0].n === 1, 'the profile waits, the person got the note');
    ok((await dec(a1, 'ok')).error === 'gone', 'a decided one is gone');
    ok((await dec(c1, 'restore')).ok, 'she closes a complaint');
    ok((await q(`select count(*)::int n from lm_team_log where kind = 'nikah' and actor = $1`, [K]))[0].n === 2, 'in the journal, without people');

    // the chat
    const ask = await as(K, 'lm_desk_say', { p_member: null, p_body: 'Можно рекламу за 20 €?', p_kind: 'ask', p_ref: { k: 'safir', id: it, t: 'Зачем вали', evil: 'x' } });
    ok(ask.id, 'a question');
    ok((await as(K, 'lm_desk_say', { p_member: M, p_body: 'x' })) === null && (await as(K, 'lm_desk_get', { p_member: M })) === null && (await as(X, 'lm_desk_get')) === null && (await as(null, 'lm_desk_get')).err, 'only her own room');
    ok((await as(M, 'lm_desk_ping', { p_id: ask.id })) === null && (await as(O, 'lm_desk_ping', { p_id: ask.id })) === null, 'a push only by who wrote');
    r = await as(K, 'lm_desk_ping', { p_id: ask.id }); ok(r.to === 'owner' && r.kind === 'ask' && (await as(K, 'lm_desk_ping', { p_id: ask.id })) === null, 'one push');
    r = await as(O, 'lm_desk_inbox'); ok(r.asks.length === 1 && r.asks[0].name === 'Карина' && r.unread[K] === 1 && !r.asks[0].ref.evil, 'in «Решить»');
    ok((await as(K, 'lm_desk_answer', { p_id: ask.id, p_ans: 'yes' })) === false, 'she cannot answer herself');
    ok((await as(O, 'lm_desk_answer', { p_id: ask.id, p_ans: 'yes', p_text: 'но до 20 €' })) === true && (await as(O, 'lm_desk_answer', { p_id: ask.id, p_ans: 'no' })) === false, 'the owner answers once');
    r = await as(O, 'lm_desk_ping', { p_id: ask.id }); ok(r.to === 'member' && r.body === 'Да. но до 20 €' && (await as(O, 'lm_desk_ping', { p_id: ask.id })) === null, 'the answer is pushed once');
    r = await as(K, 'lm_desk_get'); ok(r.unread === 1 && r.msgs[0].ans === 'yes', 'she sees an unread answer');
    await as(K, 'lm_desk_seen'); ok((await as(K, 'lm_desk_get')).unread === 0, 'read');
    const t1 = await as(O, 'lm_desk_task', { p_member: K, p_act: 'add', p_t: 'Два поста', p_due: '2026-12-31' });
    ok((await as(K, 'lm_desk_task', { p_member: null, p_act: 'del', p_id: t1.id })).error === 'gone', 'she cannot delete his task');
    ok((await as(K, 'lm_desk_task', { p_member: null, p_act: 'done', p_id: t1.id })).id && (await as(M, 'lm_desk_task', { p_member: null, p_act: 'undone', p_id: t1.id })).error === 'gone', 'she closes it, another person cannot touch it');

    // phones and the digest
    await q(`insert into push_subs(endpoint, p256dh, auth) values ('https://p/1', 'a', 'b')`);
    await q(`insert into lm_config(key, val) values ('push_secret', 's3') on conflict (key) do update set val = 's3'`);
    ok((await as(K, 'lm_desk_push', { p_endpoint: 'https://p/none', p_on: true })) === 'none' && (await as(K, 'lm_desk_push', { p_endpoint: 'https://p/1', p_on: true })) === 'ok' && (await as(X, 'lm_desk_push', { p_endpoint: 'https://p/1', p_on: true })) === 'auth', 'her phone');
    ok((await as(null, 'lm_desk_phones', { p_secret: 's3', p_member: K })).length === 1 && (await as(null, 'lm_desk_phones', { p_secret: 'no', p_member: K })) === null, 'phones only with the secret');
    r = await as(null, 'lm_desk_day', { p_secret: 's3' }); ok(r.length === 1 && r[0].pub[0] === 'Зачем вали' && r[0].nikah === 2 && r[0].done === 1, 'the day for Хадиджа');

    // off = closed at once
    await as(O, 'lm_team_switch', { p_email: K, p_on: false });
    ok((await as(K, 'lm_safir_state')) === null && (await as(K, 'lm_desk_get')) === null && (await as(K, 'lm_nk_desk_state')) === null && (await as(K, 'lm_safir_act', { p_id: it, p_act: 'go' })).r === 'auth' && (await as(null, 'lm_desk_phones', { p_secret: 's3', p_member: K })).length === 0, 'switched off: everything is closed');
    ok(await as(O, 'lm_desk_get', { p_member: K }), 'the owner still reads the chat');
    console.log(`\n${n} checks passed`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
