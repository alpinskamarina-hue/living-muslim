// The base of «Никах: Карина работает с Мухтасибом» (supabase/nikah-desk2.sql). Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/nikah-desk2.sql.cjs (LM_DB=<base> chooses another one)
const { Client } = require('pg');
const esbuild = require('esbuild');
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
    const r = await q(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])));
    await D.query('reset role'); await D.query('release savepoint c');
    return r[0].r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
/** As the browser of «Штаб» makes it, and as a phone of a person does. */
const as = (email, fn, args = {}) => call('authenticated', { email, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] }, fn, args);
const ph = (u, fn, args = {}) => call('anon', { role: 'anon' }, fn, { p_uid: u.uid, p_token: u.token, ...args });
const O = 'owner@t.dev', K = 'karina@t.dev', M = 'mod@t.dev', S = 'sek';
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await q('delete from lm_team'); await q('delete from mh_items'); await q('delete from nikah_profiles'); await q('delete from push_subs');
    await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
    const perms = async (nk) => { await q('delete from lm_team where email = $1', [K]); await q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', $2, now(), now() + interval '90 days')`, [K, JSON.stringify(nk ? { nikahdesk: 'do' } : { safir: 'do' })]); };
    await perms(false);
    await q(`insert into lm_team(email, name, role, perms, joined_at) values ($1, 'Модератор', 'mod', '{"nikah":"do","reports":"do"}', now())`, [M]);
    await q(`create or replace function public._lm_secret_ok(p_secret text) returns boolean language sql as $$ select p_secret = 'sek' $$`);
    await q(`update mh_cfg set cfg = '{"hired":true}' where id = 1`);
    const U = {};
    const reg = async (name) => { const r = await one(`select lm_register($1)`, [name]); return (U[name] = { uid: r.uid, token: r.token }); };
    const sis = { age: '27', country: 'DE', city: 'Берлин', prayer: 'five', madhab: 'hanafi', kids: 'want', wWork: 'discuss', wPoly: 'no', have: 'none', wChild: 'yes', move: 'yes', wAgeFrom: '28', wAgeTo: '40', wDist: 'world', wValues: 'prayer,kind', traits: 'calm', work: 'учитель, inst: @amina_x', name: 'Амина' };
    const bro = { ...sis, age: '34', country: 'NL', city: 'Утрехт', wPoly: 'first', wAgeFrom: '22', wAgeTo: '32', work: 'инженер', name: 'Тимур' };
    const prof = async (name, g, data, x = {}) => {
      const u = await reg(name); const p = { about: 'о себе', open: true, active: true, self_wali: g === 'f', lat: 52, lng: 5, consent: 'now()', mh_ok: true, days: 6, photo: 'none', ...x };
      await q(`insert into nikah_profiles(uid, gender, data, about, open, active, self_wali, lat, lng, consent, photo, pic, pic_blur, contact, wali, wali_ok) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), $10, 'data:FULLPIC', 'data:BLURPIC', '+31612345678', $11, $12)`,
        [u.uid, g, JSON.stringify(data), p.about, p.open, p.active, p.self_wali, p.lat, p.lng, p.photo, p.wali ?? null, p.wali_ok ?? false]);
      await q(`update nikah_profiles set mh_ok = $2, mh_ok_at = now() - make_interval(days => $3), updated = now() - make_interval(days => $3) where uid = $1`, [u.uid, p.mh_ok, p.days]);
      u.no = Number(await one('select no from nk_nums where uid = $1', [u.uid])); return u;
    };
    const wali = await reg('Ибрагим');
    const A = await prof('Амина', 'f', sis, { about: 'Я Амина, пиши @amina_nl или +31 6 1234 5678', photo: 'blur', self_wali: false, wali: wali.uid, wali_ok: false });
    const T = await prof('Тимур', 'm', bro, { photo: 'open' });

    // rights
    for (const [fn, a] of [['lm_nk_list', {}], ['lm_nk_open', { p_no: A.no }], ['lm_nk_remind', { p_no: A.no }], ['lm_nk_return', { p_no: A.no, p_note: 'x' }], ['lm_nk_quests', {}], ['lm_nk_answer', { p_id: 1, p_text: 'xx' }], ['lm_nk_day', {}], ['lm_nk_report', {}], ['lm_nk_undo', { p_id: 1 }]]) {
      ok((await as(K, fn, a)) === null && (await as(M, fn, a)) === null, `${fn}: closed without the right «nikahdesk»`);
    }
    ok((await as(K, 'lm_nk_remind_all')) === 0, 'lm_nk_remind_all: nothing without the right');
    await perms(true);
    ok((await as(K, 'lm_nk_report')) === null && (await as(K, 'lm_nk_undo', { p_id: 1 })) === null, 'the report and «Отменить» are the owner\'s');
    for (const fn of ['_lm_nk_find', '_lm_nk_state', '_lm_nk_send', '_lm_nk_by_no', '_lm_nk_answer']) ok(/permission denied|does not exist/.test((await as(K, fn, {})).err), `${fn}: not callable`);
    for (const t of ['nk_nums', 'nk_pairs', 'nk_quests', 'nk_prefs', 'nk_helps']) { await D.query('savepoint t'); await D.query('set local role authenticated'); ok(await D.query(`select * from ${t}`).then(() => false, () => true), `${t}: the table is closed`); await D.query('rollback to savepoint t'); }

    // the list and an open profile
    let l = await as(K, 'lm_nk_list'); let a = l.list.find((x) => x.no === A.no);
    ok(l.total === 2 && l.desk === true && a.st === 'wali' && a.k === 'wali' && a.due && /ждёт вали 6 дней/.test(a.line) && a.lock && a.city === null, 'the list: she waits for her wali, stuck; no city');
    let p = await as(K, 'lm_nk_open', { p_no: A.no });
    ok(p.lock && !p.data && !p.about && !p.pic && /подтверждение вали/.test(p.help), 'the profile does not open to the team, a reminder may go');
    ok(Number(await one(`select count(*) from lm_team_log where what = 'открыта анкета' and actor = $1`, [K])) === 0, 'and nothing was opened');
    p = await as(O, 'lm_nk_open', { p_no: A.no });
    ok(p.data.madhab === 'hanafi' && p.pic === 'data:BLURPIC' && p.wali === 'wait', 'the owner opens it, the photo is blurred');
    ok(await ph(A, 'lm_nikah_help_act', { p_act: 'team' }) === true && await ph(T, 'lm_nikah_help_act', { p_act: 'team' }) === true, 'the older app can still say yes');
    p = await as(K, 'lm_nk_open', { p_no: A.no }); const t1 = await as(K, 'lm_nk_open', { p_no: T.no });
    ok([p, t1].every((x) => x.lock && !x.data && !x.about && !x.pic && !x.checks && !('likes_in' in x) && x.city === null), 'even then she never reads it (Ильгиз 26.12): only the owner does');
    const js = JSON.stringify(await as(O, 'lm_nk_open', { p_no: A.no })); await as(O, 'lm_nk_open', { p_no: A.no });
    ok(/\[контакт\]/.test(js) && /\[телефон\]/.test(js) && !/Амина|amina|FULLPIC|3161|Ибрагим/.test(js) && !js.includes(A.uid) && !js.includes(wali.uid), 'no name, nick, phone, clear photo, wali or uid');
    ok((await as(O, 'lm_nk_open', { p_no: T.no })).pic === 'data:FULLPIC', 'an open photo is seen as he chose');
    ok(Number(await one(`select count(*) from lm_team_log where what = 'открыта анкета' and actor = $1`, [O])) === 2 && Number(await one(`select count(*) from lm_team_log where what = 'открыта анкета' and actor = $1`, [K])) === 0, 'every opening is in the journal (once in 10 minutes)');
    ok((await as(K, 'lm_nk_open', { p_no: 999999 })).error === 'gone', 'a wrong number');

    // reminders
    let d = await as(K, 'lm_nk_day');
    ok(d.helps.length === 1 && d.helps[0].no === A.no && d.helps[0].help, '«Сегодня»: one reminder is ready');
    ok((await as(K, 'lm_nk_remind', { p_no: A.no, p_text: 'Напиши мне в telegram @karina' })).error === 'contact', 'no contacts in a reminder');
    ok((await as(K, 'lm_nk_remind', { p_no: A.no })).ok === true && (await as(K, 'lm_nk_remind', { p_no: A.no })).error === 'soon', 'sent once, not twice');
    let nt = (await q(`select * from mh_notices where uid = $1 and kind = 'nikah_help'`, [A.uid]))[0];
    ok(/ссылку ещё раз/.test(nt.ru) && /Send him the link/.test(nt.en) && !nt.can_appeal, 'the person gets it in both languages');
    ok((await as(K, 'lm_nk_remind', { p_no: T.no })).error === 'moved', 'nothing to remind him of');
    ok((await as(K, 'lm_nk_day')).helps.length === 0, 'and it left the list');
    await q(`update nk_helps set created = created - interval '4 days'`); ok((await as(K, 'lm_nk_remind_all')) === 1, '«Отправить все готовые»');
    await q(`update nk_helps set created = created - interval '4 days'`); ok((await as(K, 'lm_nk_list')).list.find((x) => x.no === A.no).due === false, 'after two reminders he stops');

    // «Вернуть на правку» and «Отменить»
    await q('update nikah_profiles set wali_ok = true where uid = $1', [A.uid]);
    ok((await as(K, 'lm_nk_return', { p_no: A.no, p_note: '' })).error === 'empty', 'a return needs words');
    ok((await as(K, 'lm_nk_return', { p_no: A.no, p_note: 'Убери контакты.' })).error === 'lock', 'what she cannot read she does not return');
    const vA = await one(`select _lm_nk_ver(p) from nikah_profiles p where uid = $1`, [A.uid]);
    const cA = Number(await one(`insert into mh_items(src, ref, who, label, sev, status, note, propose, ctx) values ('nikah', $1, $2, 'other', 'wait', 'wait', 'Контакты в тексте?', 'fix', '{"g":"f","who":"desk","t":"Я Амина, люблю книги","name":"Амина"}') returning id`, [vA, A.uid]));
    const its = [(await as(K, 'lm_nk_desk_state')).items.find((x) => x.id === cA), (await as(O, 'lm_nk_desk_state')).items.find((x) => x.id === cA)];
    ok(its[0].t === '' && its[0].pic === null && its[0].note && /книги/.test(its[1].t), 'a doubt: she sees the note of Мухтасиб, not the text or the photo');
    ok((await as(K, 'lm_nk_desk_decide', { p_id: cA, p_act: 'fix', p_note: 'Убери контакты из текста.' })).ok, 'she returns it for a fix by his note');
    let r = (await q('select mh_ok, mh_hold, active from nikah_profiles where uid = $1', [A.uid]))[0];
    ok(!r.mh_ok && r.mh_hold && !r.active, 'the profile is not shown');
    ok((await ph(A, 'lm_nikah_mine2')).mh === 'hold' && (await ph(A, 'lm_nikah_mine2')).mh_fix === 'Убери контакты из текста.', 'the person sees what to change');
    let rep = await as(O, 'lm_nk_report'); let row = rep.log.find((x) => x.item === cA);
    ok(row.who === 'Карина' && row.undo && rep.funnel.made === 2 && rep.desk[0].email === K, 'the report: what she decided');
    ok((await as(K, 'lm_nk_undo', { p_id: row.item })) === null && (await as(O, 'lm_nk_undo', { p_id: row.item })).ok, 'the owner cancels it');
    r = (await q('select mh_ok, mh_hold, active from nikah_profiles where uid = $1', [A.uid]))[0];
    ok(r.mh_ok && !r.mh_hold && r.active && (await as(O, 'lm_nk_undo', { p_id: row.item })).error === 'gone', 'shown again, once');
    const ver = (u) => one(`select _lm_nk_ver(p) from nikah_profiles p where uid = $1`, [u.uid]);
    const N = await prof('Новая', 'f', sis, { mh_ok: false, days: 0 });
    const mk = async (u, ctx = {}, extra = '') => Number(await one(`insert into mh_items(src, ref, who, label, sev, status, note, propose, ctx) values ('nikah', $1, $2, 'other', 'wait', 'wait', 'Не уверен', 'ok', $3) returning id`, [(await ver(u)) + extra, u.uid, JSON.stringify({ g: 'f', ...ctx })]));
    const i1 = await mk(N, { who: 'me' });
    ok((await as(K, 'lm_nk_desk_state')).items.every((x) => x.id !== i1) && (await as(K, 'lm_nk_desk_decide', { p_id: i1, p_act: 'ok' })).error === 'own', '«Ко мне»: the case is not on her desk');
    ok((await as(K, 'lm_nk_list')).list.find((x) => x.no === N.no).st === 'own', 'in the list: решает Ильгиз');
    await ph(N, 'lm_nikah_help_act', { p_act: 'team' }); ok((await as(K, 'lm_nk_return', { p_no: N.no, p_note: 'x' })).error === 'lock', 'and she cannot return it');
    await q(`update mh_items set ctx = ctx || '{"who":"desk"}' where id = $1`, [i1]);
    ok((await as(K, 'lm_nk_day')).nos[i1] === N.no && (await as(K, 'lm_nk_desk_decide', { p_id: i1, p_act: 'ok' })).ok, '«С Кариной»: she approves');
    ok((await as(O, 'lm_nk_undo', { p_id: i1 })).ok && (await one('select mh_ok from nikah_profiles where uid = $1', [N.uid])) === false && (await as(K, 'lm_nk_desk_state')).items.every((x) => x.id !== i1), 'cancelled: hidden again and back to the owner');
    await q('delete from nikah_profiles where uid = $1', [N.uid]);
    const cfg = (w) => q(`update mh_cfg set cfg = jsonb_set(cfg, '{nk_who}', $1) where id = 1`, [JSON.stringify(w)]);
    await cfg({ remind: 'me', doubt: 'me', quest: 'me' });
    ok((await as(K, 'lm_nk_remind', { p_no: A.no })).error === 'own' && (await as(K, 'lm_nk_return', { p_no: T.no, p_note: 'x' })).error === 'own', 'the owner keeps reminders and returns for himself');
    await cfg({});

    // the matching is the same as on the phone
    const out = esbuild.buildSync({ entryPoints: [__dirname + '/../src/nikahOpen.ts'], bundle: true, write: false, format: 'cjs', platform: 'node', define: { 'import.meta.env': '{}' }, logLevel: 'error' }).outputFiles[0].text;
    global.localStorage = { getItem: () => null, setItem() {} }; global.location = { hostname: 'x', pathname: '/', search: '' }; global.window = { addEventListener() {}, dispatchEvent() {} };
    try { Object.defineProperty(global, 'navigator', { value: { language: 'ru' }, configurable: true }); } catch { /* */ }
    const m = { exports: {} }; new Function('module', 'exports', 'require', out)(m, m.exports, require);
    const pick = (l2) => l2[Math.floor(Math.random() * l2.length)];
    const rnd = (g) => Object.fromEntries(Object.entries({ age: ['', '19', '27', '35', '52'], wAgeFrom: ['', '20', '30'], wAgeTo: ['', '33', '45'], wDist: ['', 'city', '100', 'country', 'world'], prayer: ['', 'five', 'try', 'start'], madhab: ['', 'any', 'hanafi', 'shafii'], kids: ['', 'want', 'discuss', 'no'], wWork: ['', 'home', 'work', 'discuss'],
      wPoly: g === 'f' ? ['', 'yes', 'no', 'maybe'] : ['', 'first', 'second'], have: ['', 'none', 'yes', 'with'], wChild: ['', 'yes', 'discuss', 'no'], move: ['', 'yes', 'country', 'no'], wValues: ['', 'prayer', 'humor,kind', 'kind', 'prayer,humor'], traits: ['', 'humor,calm', 'calm'] }).map(([k, v]) => [k, pick(v)]).filter(([, v]) => v));
    let bad = 0;
    for (let i = 0; i < 1500; i++) {
      const g = pick(['m', 'f']); const me = rnd(g), o = rnd(g === 'm' ? 'f' : 'm'), km = pick([0, 10, 30, 60, 100, 500, 900, 3000]);
      const s = await one('select _lm_nk_match($1, $2, $3, $4)', [me, o, km, g]); const t = m.exports.match(me, o, km, g);
      if (s.n !== t.n || s.of !== t.of || [...s.hits].sort().join() !== [...t.hits].sort().join()) { bad++; if (bad < 3) console.log(me, o, km, g, s, t); }
    }
    ok(bad === 0, 'the base counts «8 из 9» exactly as the phone (1500 random pairs)');

    // pairs
    await q(`create or replace function public._lm_nk_awake(u uuid) returns boolean language sql as $$ select coalesce(current_setting('lm.awake', true), '1') = '1' $$`);
    await q(`select set_config('lm.awake', '0', true)`); ok((await one('select _lm_nk_find()')) === 0, 'not at night'); await q(`select set_config('lm.awake', '1', true)`);
    await cfg({ pair: 'off' }); ok((await ph({}, 'lm_nk_round', {}).catch(() => 0)) && (await call('anon', {}, 'lm_nk_round', { p_secret: S, p_hour: true })).pairs === 0, 'switched off by the owner'); await cfg({});
    ok((await call('anon', {}, 'lm_nk_round', { p_secret: 'wrong', p_hour: true })) === null, 'the round needs the secret');
    await ph(T, 'lm_nikah_help_act', { p_act: 'off' }); ok((await one('select _lm_nk_find()')) === 0, 'he switched suggestions off'); await ph(T, 'lm_nikah_help_act', { p_act: 'on' });
    await q(`update nikah_profiles set data = data || '{"wPoly":"second"}' where uid = $1`, [T.uid]); await q('update nikah_profiles set mh_ok = true where uid = $1', [T.uid]);
    ok((await one('select _lm_nk_find()')) === 0, 'a sister who is not ready to be a second wife is not told about him');
    await q(`update nikah_profiles set data = data || '{"wPoly":"first"}' where uid = $1`, [T.uid]);
    ok((await one('select _lm_nk_find()')) === 0, 'a profile that is not approved is not suggested'); await q('update nikah_profiles set mh_ok = true where uid = $1', [T.uid]);
    await q(`insert into nikah_hidden(viewer, target) values ($1, $2)`, [T.uid, A.uid]); ok((await one('select _lm_nk_find()')) === 0, 'hidden from each other'); await q('delete from nikah_hidden');
    await q('delete from nikah_notes');
    r = await call('anon', {}, 'lm_nk_round', { p_secret: S, p_hour: true });
    ok(r.pairs === 1 && r.desk === true && r.who.remind === 'desk', 'one pair is found');
    const notes = await q('select to_uid, kind from nikah_notes order by id');
    ok(notes.length === 2 && notes[0].to_uid === A.uid && notes[0].kind === 'pair' && notes[1].to_uid === wali.uid && notes[1].kind === 'pair_w', 'the sister and her wali are told, the brother is not');
    let h = await ph(A, 'lm_nikah_help');
    ok(h.pair.card.uid === T.uid && h.pair.m.n >= 8 && h.pair.card.contact === '' && !h.off && h.team, 'her card: who he is and how many match, no contact');
    ok((await ph(T, 'lm_nikah_help')).pair === null, 'he sees nothing yet');
    const w = await ph(wali, 'lm_nikah_help'); ok(w.wards.length === 1 && w.wards[0].name === 'Амина' && w.pair === null, 'the wali sees it for his ward');
    ok((await one('select _lm_nk_find()')) === 0, 'not a second one while the first waits');
    ok((await ph(A, 'lm_nikah_like', { p_to: T.uid })) === 'closed' && (await ph(T, 'lm_nikah_help_act', { p_act: 'open', p_id: h.pair.id })) === false, 'only she opens it');
    ok((await ph(A, 'lm_nikah_help_act', { p_act: 'open', p_id: h.pair.id })) === true && Number((await ph(A, 'lm_nikah_today')).left) === 10, 'opened: it does not take one of the 10 profiles of the day');
    ok((await ph(A, 'lm_nikah_like', { p_to: T.uid })) === 'ok', 'she pressed «Интересен»');
    h = await ph(T, 'lm_nikah_help'); ok(h.pair.card.uid === A.uid && h.pair.m.of >= 5 && (await ph(A, 'lm_nikah_help')).pair === null, 'now he learns');
    const like = await one('select id from nikah_likes where from_uid = $1', [A.uid]);
    ok((await ph(T, 'lm_nikah_like_answer', { p_id: like, p_act: 'yes' })) === 'ok' && (await one('select st from nk_pairs')) === 'yes' && (await ph(T, 'lm_nikah_help')).pair === null, '«да» opens a room as usual');
    l = await as(K, 'lm_nk_list'); ok(l.list.every((x) => x.st === 'room' && !x.k), 'the list: знакомятся');
    await q(`update nikah_rooms set last_at = now() - interval '6 days'`); await q('delete from nk_helps');
    d = await as(K, 'lm_nk_day'); ok(d.helps.length === 1 && d.helps[0].k === 'room' && !JSON.stringify(d).includes('Знакомство открыто'), 'a quiet room is one task, no messages in it');
    await as(K, 'lm_nk_remind', { p_no: d.helps[0].no }); ok(Number(await one('select count(*) from nk_helps')) === 2, 'both are reminded');
    rep = await as(O, 'lm_nk_report'); ok(rep.pairs.told === 1 && rep.pairs.yes === 1 && rep.funnel.rooms === 2, 'the report counts the pair');

    // reminders by himself
    await cfg({ remind: 'self' }); await q('delete from nk_helps'); ok((await call('anon', {}, 'lm_nk_round', { p_secret: S, p_hour: true })).helps === 1 && (await as(K, 'lm_nk_day')).helps.length === 0, '«Сам»: Мухтасиб sends them'); await cfg({});

    // questions
    ok((await ph(A, 'lm_nikah_ask', { p_text: 'а?' })) === 'empty' && (await ph({ uid: A.uid, token: 'x' }, 'lm_nikah_ask', { p_text: 'Как позвать вали?' })) === 'auth', 'an empty question, a wrong token');
    for (const t of ['Как позвать вали? Амина, +31 6 1234 5678', 'Можно без вали?', 'Он просит деньги']) ok((await ph(A, 'lm_nikah_ask', { p_text: t })) === 'ok', `asked: ${t.slice(0, 16)}`);
    ok((await ph(A, 'lm_nikah_ask', { p_text: 'ещё один вопрос' })) === 'limit', '3 a day');
    const rd = (await call('anon', {}, 'lm_nk_round', { p_secret: S })).quests; ok(rd.length === 3 && rd[0].g === 'f', 'he reads them');
    await call('anon', {}, 'lm_nk_quest_put', { p_secret: S, p_items: JSON.stringify([{ id: rd[0].id, kind: 'app', draft: 'Мой никах, Вали, ссылка.', send: true }, { id: rd[1].id, kind: 'fiqh', draft: 'можно', note: 'фикх' }, { id: rd[2].id, kind: 'owner', note: 'деньги' }]) });
    let qs = await as(K, 'lm_nk_quests');
    ok(qs.length === 3 && qs[0].draft && !/Амина|1234/.test(JSON.stringify(qs)) && qs[0].may && !qs[1].may && qs[1].draft === '' && !qs[2].may, 'her desk: a draft for the app, fiqh and money are the owner\'s; no name, no phone');
    ok(qs[0].st === 'wait', 'he does not answer himself until the owner allows it');
    ok((await as(K, 'lm_nk_answer', { p_id: qs[1].id, p_text: 'да' })).error === 'own' && (await as(K, 'lm_nk_answer', { p_id: qs[0].id, p_text: 'Мой никах → Вали → ссылка.' })).ok && (await as(O, 'lm_nk_answer', { p_id: qs[1].id, p_text: 'Спроси имама.' })).ok, 'she answers hers, the owner his');
    h = await ph(A, 'lm_nikah_help'); ok(h.quests.filter((x) => x.st === 'done' && !x.seen).length === 2 && (await ph(A, 'lm_nikah_help_act', { p_act: 'read' })) && (await ph(A, 'lm_nikah_help')).quests.every((x) => x.st !== 'done' || x.seen), 'the person reads the answers');
    ok(!('ans_by' in h.quests[0]) && !JSON.stringify(h).includes(K), 'who answered is not told');
    const mo = await call('anon', {}, 'lm_nk_morning', { p_secret: S }); ok(Array.isArray(mo) && mo.length === 0, 'the morning: nothing waits for her, no push');
    await q(`insert into nk_quests(uid, body, kind) values ($1, 'вопрос', 'app')`, [A.uid]); ok((await call('anon', {}, 'lm_nk_morning', { p_secret: S }))[0].quests === 1, 'one question: a push at 9:00');

    // Марьям writes to her: new profiles, who is stuck
    await q(`update nikah_profiles set created = now() - interval '1 day' where uid = $1`, [T.uid]); d = await as(K, 'lm_nk_day');
    ok(d.notes[0]?.fresh && d.notes.some((x) => x.fresh && x.no === T.no) && d.notes.every((x) => x.lock && x.city === null) && !/Тимур|Амина/.test(JSON.stringify(d.notes)), 'the notes: the new one first, no names or cities');
    const hr = Number(await one(`select extract(hour from now() at time zone 'Europe/Amsterdam')`)); await q('update nk_nums set told = null');
    const f1 = await call('anon', {}, 'lm_nk_fresh', { p_secret: S }), f2 = await call('anon', {}, 'lm_nk_fresh', { p_secret: S });
    ok(hr >= 9 && hr <= 20 ? f1.members[0] === K && f1.list.length >= 1 && f1.list.every((x) => x.no && x.g) : f1 === null, 'the push about new profiles, only in the day'); ok(f2 === null, 'and only once');

    // off
    await q('update lm_team set active = false where email = $1', [K]);
    ok((await as(K, 'lm_nk_list')) === null && (await as(K, 'lm_nk_open', { p_no: A.no })) === null && (await as(O, 'lm_nk_list')).desk === false, 'switched off: everything is closed to her');
    ok((await ph(A, 'lm_nikah_delete')) !== null && (await as(O, 'lm_nk_open', { p_no: A.no })).error === 'gone' && Number(await one('select count(*) from nk_nums where uid = $1', [A.uid])) === 0, 'a deleted profile is gone from the desk');
    console.log(`\n${n} checks passed`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await D.query('rollback'); await D.end(); }
})();
