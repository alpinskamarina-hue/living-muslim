// The base of «Никах: проверка 18+» (supabase/nikah-age.sql). Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/nikah-age.sql.cjs (LM_DB=<base> chooses another one)
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const one = async (s, a) => Object.values((await q(s, a))[0])[0];
async function call(role, claims, fn, args) {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
  await D.query(`set local role ${role}`);
  try {
    const k = Object.keys(args);
    const r = await q(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => args[x]));
    await D.query('reset role'); await D.query('release savepoint c');
    return r[0].r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
const as = (email, fn, args = {}) => call('authenticated', { email, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] }, fn, args);
const ph = (u, fn, args = {}) => call('anon', { role: 'anon' }, fn, { p_uid: u.uid, p_token: u.token, ...args });
const O = 'owner@t.dev', K = 'karina@t.dev', M = 'mod@t.dev';
(async () => {
  await D.connect(); await D.query('begin');
  try {
    for (const t of ['lm_team', 'mh_items', 'nikah_profiles', 'mh_notices', 'nikah_age']) await q(`delete from ${t}`);
    await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
    await q(`insert into lm_team(email, name, role, perms, joined_at) values ($1, 'Модератор', 'mod', '{"nikah":"do","reports":"do"}', now())`, [M]);
    const karina = () => q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', '{"nikahdesk":"do"}', now(), now() + interval '90 days')`, [K]);
    await q(`create or replace function public._lm_secret_ok(p_secret text) returns boolean language sql as $$ select p_secret = 'sek' $$`);
    await q(`update mh_cfg set cfg = '{"hired":true}' where id = 1`);
    const prof = async (name, g, age, ok18 = true) => {
      const r = await one(`select lm_register($1)`, [name]);
      await q(`insert into nikah_profiles(uid, gender, data, about, open, active, self_wali, lat, lng, consent) values ($1, $2, $3, 'о себе', true, true, $4, 52, 5, now())`, [r.uid, g, JSON.stringify({ age, country: 'NL', city: 'Утрехт' }), g === 'f']);
      await q(`update nikah_profiles set mh_ok = $2, mh_ok_at = now() - interval '6 days', updated = now() - interval '6 days' where uid = $1`, [r.uid, ok18]);
      return { ...r, no: Number(await one('select no from nk_nums where uid = $1', [r.uid])) };
    };
    const A = await prof('Амина', 'f', '27'), T = await prof('Тимур', 'm', '34');
    const listed = (u) => one('select _lm_nk_listed(p) from nikah_profiles p where uid = $1', [u.uid]);
    const shown = (u) => one('select _lm_nk_shown(p) from nikah_profiles p where uid = $1', [u.uid]);
    const st = async (u) => one('select _lm_nk_state(p) from nikah_profiles p where uid = $1', [u.uid]);
    const take = (u, s = 'sek') => ph(u, 'lm_nikah_age_take', { p_secret: s });
    const put = (u, res, why = '', s = 'sek') => ph(u, 'lm_nikah_age_put', { p_secret: s, p_res: res, p_why: why });

    // off: nothing changes
    ok(await listed(A) && await shown(A) && (await st(A)).st === 'shown', 'off: profiles are shown as before');
    ok((await ph(A, 'lm_nikah_age')).on === false, 'off: the phone knows');

    // rights
    for (const [fn, a] of [['lm_nk_age_list', {}], ['lm_nk_age_act', { p_no: A.no, p_act: 'ok' }], ['lm_nk_age_set', { p_on: true }]]) ok((await as(M, fn, a)) === null, `${fn}: closed for a moderator`);
    for (const fn of ['_lm_nk_age_pass', '_lm_nk_age_slots', '_lm_nk_age_cfg']) ok(/permission denied|does not exist/.test((await as(O, fn, {})).err), `${fn}: not callable`);
    await D.query('savepoint t'); await D.query('set local role authenticated'); ok(await D.query('select * from nikah_age').then(() => false, () => true), 'the table is closed'); await D.query('rollback to savepoint t');
    ok(await take(A, 'x') === null && await put(A, 'ok', '', 'x') === null, 'only the server may write the result');
    ok((await ph({ uid: A.uid, token: T.token }, 'lm_nikah_age')) === null, 'nobody asks about another person');

    // on: whoever has a profile already is left alone
    let r = await as(O, 'lm_nk_age_set', { p_on: true });
    ok(r.ok && r.old === 2 && await listed(A) && await listed(T) && Number(await one('select count(*) from mh_notices')) === 0, 'on: the two old profiles stay shown, nobody is written to');
    ok((await ph(A, 'lm_nikah_age')).old === true && (await st(A)).st === 'shown' && Number((await as(O, 'lm_nk_age_list')).n_wait) === 0, 'an old profile has nothing to do, no reminder, not counted');
    await q(`update nikah_profiles set about = 'новое' where uid = $1`, [A.uid]); await q('update nikah_profiles set mh_ok = true where uid = $1', [A.uid]); ok(await listed(A), 'also after an edit');
    const N = await prof('Новый', 'm', '30', false);
    await as(O, 'lm_nk_age_set', { p_on: false }); ok((await as(O, 'lm_nk_age_set', { p_on: true })).old === 0 && (await ph(N, 'lm_nikah_age')).old === false, 'off and on again: a new profile does not become an old one');
    await q(`select _lm_mh_note($1, 'nikah_ok', 'Анкета одобрена, её видят.', 'ok', null, false)`, [N.uid]);
    const nt = (await q('select kind, ru from mh_notices where uid = $1 order by id desc limit 1', [N.uid]))[0];
    ok(nt.kind === 'nikah_help' && /подтвердить, что тебе есть 18/.test(nt.ru), '«одобрена» of a new profile says that the age is left');
    await q('update nikah_profiles set mh_ok = true where uid = $1', [N.uid]);
    ok(!(await listed(N)) && !(await shown(N)), 'a new profile is hidden without the mark');
    ok(await ph(N, 'lm_nikah_like', { p_to: A.uid }) === 'age', '«Интересна» says why');
    await q(`update nikah_age set due = null, updated = now() - interval '2 days' where uid = $1`, [T.uid]); // from here he is a new one
    const s1 = await st(T); ok(!(await listed(T)) && s1.st === 'age' && s1.k === 'age' && s1.due, 'a new one without the mark: hidden, «застряла», a reminder may go');
    ok((await as(O, 'lm_nk_list')).list.find((x) => x.no === T.no).a18 === false, 'the list knows about the mark');
    ok((await as(O, 'lm_nk_remind', { p_no: T.no })).ok && /есть 18/.test(await one('select ru from mh_notices where uid = $1 order by id desc limit 1', [T.uid])), 'the reminder about the age');

    // the selfie
    r = await ph(T, 'lm_nikah_age_start'); ok(r.tasks.length === 2 && r.tasks.filter((x) => /left|right/.test(x)).length === 1, 'two tasks, one is a turn of the head');
    r = await take(T); ok(r.tasks.length === 2 && r.th === 25 && r.age === 34, 'the server gets the tasks, the threshold 25, the age of the profile');
    ok((await take(T)).error === 'old', 'the tasks work once');
    ok((await put(T, 'ok')).res === 'ok' && await listed(T) && (await ph(T, 'lm_nikah_age')).ok, 'passed: shown again');
    ok((await ph(T, 'lm_nikah_age_start')).error === 'done', 'no second time');
    const cols = (await q(`select column_name c from information_schema.columns where table_name = 'nikah_age'`)).map((x) => x.c); ok(!cols.some((c) => /pic|photo|est|doc|age$/.test(c)), 'no column for a picture or an estimated age');
    await ph(N, 'lm_nikah_age_start'); await q(`update nikah_age set tasks_at = now() - interval '6 minutes' where uid = $1`, [N.uid]); ok((await take(N)).error === 'old', 'after 5 minutes the tasks are old');
    const seq = []; for (let i = 0; i < 3; i++) { await ph(N, 'lm_nikah_age_start'); await take(N); const x = await put(N, 'bad', 'bad'); seq.push(x.res + (x.left ?? '')); }
    ok(seq.join() === 'bad2,bad1,second', `three bad pictures: ${seq}`);
    ok((await ph(N, 'lm_nikah_age_start')).error === 'done', 'then only a person decides');

    // a call: brothers with the owner
    let a = await ph(N, 'lm_nikah_age'); ok(a.st === 'second' && a.sis === false && a.slots.length === 6, 'six free times');
    ok(await ph(N, 'lm_nikah_age_call', { p_slot: new Date(Date.now() + 5e6).toISOString(), p_contact: '+31600000' }) === 'busy', 'only times from the list');
    ok(await ph(N, 'lm_nikah_age_call', { p_slot: a.slots[0], p_contact: '1' }) === 'contact', 'a contact is needed');
    ok(await ph(N, 'lm_nikah_age_call', { p_slot: a.slots[0], p_contact: '+31611111111' }) === 'ok', 'booked');
    await karina();
    const B = await prof('Брат2', 'm', '22'); ok(await ph(B, 'lm_nikah_age_call', { p_slot: a.slots[0], p_contact: '@brat' }) === 'busy', 'the same time cannot be taken twice');
    let kl = await as(K, 'lm_nk_age_list'); ok(kl.owner === false && kl.list.length === 0, 'Карина does not see brothers');
    ok((await as(K, 'lm_nk_age_act', { p_no: N.no, p_act: 'yes' })).error === 'own', 'and cannot decide about them');
    let ol = await as(O, 'lm_nk_age_list'); ok(ol.list[0].contact === '+31611111111' && ol.list[0].mine, 'the owner calls him');
    ok((await as(O, 'lm_nk_age_act', { p_no: N.no, p_act: 'move' })).ok && (await ph(N, 'lm_nikah_age')).st === 'second', 'moved: he chooses again');
    await ph(N, 'lm_nikah_age_call', { p_slot: a.slots[1], p_contact: '+31611111111' });
    ok((await as(O, 'lm_nk_age_act', { p_no: N.no, p_act: 'ok' })).ok && await listed(N) && (await q('select via, contact from nikah_age where uid = $1', [N.uid]))[0].contact === '', 'approved after the call, the contact is gone');

    // sisters with Карина, the last word is the owner's
    a = await ph(A, 'lm_nikah_age'); ok(a.sis === true, 'a sister will call her');
    ok(await ph(A, 'lm_nikah_age_call', { p_slot: a.slots[0], p_contact: '@amina' }) === 'ok', 'instead of a selfie she chooses a call at once');
    let rd = await ph(A, 'lm_nk_age_round', {}).catch(() => 0); rd = await call('anon', {}, 'lm_nk_age_round', { p_secret: 'sek' });
    ok(rd.list.some((x) => x.k === 'new' && x.g === 'f') && rd.members.length === 1 && !/amina/.test(JSON.stringify(rd)), 'the push goes to the team, without a contact');
    ok((await call('anon', {}, 'lm_nk_age_round', { p_secret: 'sek' })).list.length === 0, 'once');
    await q(`update nikah_age set slot = now() + interval '10 minutes' where uid = $1`, [A.uid]); ok((await call('anon', {}, 'lm_nk_age_round', { p_secret: 'sek' })).list[0].k === 'soon', 'and once more before the call');
    kl = await as(K, 'lm_nk_age_list'); ol = await as(O, 'lm_nk_age_list');
    ok(kl.list[0].contact === '@amina' && ol.list.find((x) => x.g === 'f').contact === '' && !ol.list.find((x) => x.g === 'f').mine, 'only the sister sees her contact, the owner does not');
    ok(!JSON.stringify([kl, ol]).includes('Амина') && !JSON.stringify([kl, ol]).includes(A.uid), 'no name, no uid');
    ok((await as(K, 'lm_nk_age_act', { p_no: A.no, p_act: 'ok' })).error === 'moved', 'she cannot approve by herself');
    ok((await as(K, 'lm_nk_age_act', { p_no: A.no, p_act: 'no' })).ok && await one('select contact from nikah_age where uid = $1', [A.uid]) === '' && await listed(A), 'her «нет 18» is a word for the owner, nothing changes yet');
    ok((await call('anon', {}, 'lm_nk_age_round', { p_secret: 'sek' })).list[0].k === 'desk_no', 'the owner is told');
    const lk = await one(`insert into nikah_likes(from_uid, to_uid, status) values ($1, $2, 'yes') returning id`, [T.uid, A.uid]);
    const room = await one(`insert into nikah_rooms(m_uid, f_uid, like_id) values ($1, $2, $3) returning id`, [T.uid, A.uid, lk]);
    ok((await as(O, 'lm_nk_age_act', { p_no: A.no, p_act: 'no' })).ok && !(await listed(A)) && await one('select status from nikah_rooms where id = $1', [room]) === 'closed', 'the owner says no: hidden, the room is closed');
    ok((await ph(A, 'lm_nikah_age')).st === 'no' && await one('select kind from mh_notices where uid = $1 order by id desc limit 1', [A.uid]) === 'nikah_age', 'a kind message, «Не согласен» works');
    ok(await ph(A, 'lm_nikah_age_call', { p_slot: a.slots[2], p_contact: '@amina' }) === 'done', 'closed');
    await as(O, 'lm_nk_age_set', { p_on: false }); ok(!(await listed(A)) && await listed(B), 'switched off: others are back, she stays hidden');

    ok((await as(K, 'lm_nk_age_list')).list.length === 0 && (await as(O, 'lm_nk_age_list')).list.some((x) => x.st === 'no'), 'a closed one stays in the list of the owner only');
    ok((await as(O, 'lm_nk_age_act', { p_no: A.no, p_act: 'move' })).ok && (await ph(A, 'lm_nikah_age')).st === 'second', 'and may get another chance');

    // answers to likes
    await as(O, 'lm_nk_age_set', { p_on: true }); const S = await prof('Сестра', 'f', '25');
    const li = await one(`insert into nikah_likes(from_uid, to_uid) values ($1, $2) returning id`, [T.uid, S.uid]);
    ok(await ph(S, 'lm_nikah_like_answer', { p_id: li, p_act: 'yes' }) === 'age' && await one('select status from nikah_likes where id = $1', [li]) === 'new', '«да» waits for the mark of both');
    ok(await ph(S, 'lm_nikah_like_answer', { p_id: li, p_act: 'no' }) !== 'age', '«нет» always works');
    ok((await as(O, 'lm_nk_age_set', { p_th: 30 })).error === 'th' && (await as(O, 'lm_nk_age_set', { p_th: 21 })).ok && (await as(O, 'lm_nk_age_list')).th === 21, 'the threshold');
    ok((await as(O, 'lm_nk_age_set', { p_times: ['25:00'] })).error === 'times' && (await as(O, 'lm_nk_age_set', { p_times: ['10:30'] })).ok, 'the hours');
    console.log(`\n${n} checks passed`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await D.query('rollback'); await D.end(); }
})();
