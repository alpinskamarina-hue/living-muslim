// The base of «Рост Никаха» (supabase/nikah-grow.sql). Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/nikah-grow.sql.cjs (LM_DB=<base> chooses another one)
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const one = async (s, a) => Object.values((await q(s, a))[0] ?? { x: null })[0];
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
const as = (email, fn, args = {}) => call('authenticated', { email, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] }, fn, args);
const ph = (u, fn, args = {}) => call('anon', { role: 'anon' }, fn, { p_uid: u.uid, p_token: u.token, ...args });
const anon = (fn, args = {}) => call('anon', { role: 'anon' }, fn, args);
const O = 'owner@t.dev', K = 'karina@t.dev', S = { p_secret: 'sek' };
(async () => {
  await D.connect(); await D.query('begin');
  try {
    for (const t of ['lm_team', 'nikah_profiles', 'nikah_notes', 'nk_goals', 'nk_partners', 'nk_meets', 'nk_stories', 'nk_mail', 'visits', 'push_subs', 'nikah_rooms']) await q(`delete from ${t}`);
    await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
    const perms = async (p) => q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', $2, now(), now() + interval '90 days') on conflict (email) do update set perms = excluded.perms`, [K, JSON.stringify(p)]);
    await perms({ safir: 'do' });
    await q(`create or replace function public._lm_secret_ok(p_secret text) returns boolean language sql as $$ select p_secret = 'sek' $$`);
    let i = 0;
    const reg = async (name, g, mail = true) => {
      const r = await one('select lm_register($1)', [name]); const u = { uid: r.uid, token: r.token, email: `p${++i}@t.dev` };
      await q('update users set gender = $2 where uid = $1', [u.uid, g]);
      if (mail) { const id = await one('insert into auth.users(id, email, email_confirmed_at) values (gen_random_uuid(), $1, now()) returning id', [u.email]); await q('update users set auth_id = $2 where uid = $1', [u.uid, id]); }
      return u;
    };
    const prof = async (u, g, country = 'KZ') => { await q(`insert into nikah_profiles(uid, gender, data, about, open, active, consent) values ($1, $2, $3, 'о себе', true, true, now())`, [u.uid, g, JSON.stringify({ country, age: '27' })]); return u; };

    // ---- rights
    const MINE = [['lm_ng'], ['lm_ng_n'], ['lm_ng_goal', { p_n: 5, p_who: 'f', p_country: '' }], ['lm_ng_partners'], ['lm_ng_partner', { p_id: null, p: { name: 'x' } }], ['lm_ng_partner_act', { p_id: 1, p_act: 'off' }], ['lm_ng_meets'], ['lm_ng_meet', { p_id: null, p: {} }], ['lm_ng_meet_act', { p_id: 1, p_act: 'off' }], ['lm_ng_stories'], ['lm_ng_story', { p_id: 1, p_t: 'x' }]];
    for (const [fn, a] of MINE) ok((await as(K, fn, a)) === null, `${fn}: closed without the right`);
    for (const [fn, a] of MINE) ok(/permission denied/.test((await anon(fn, a)).err), `${fn}: closed for a visitor`);
    for (const fn of ['lm_ng_week', 'lm_ng_mail', 'lm_ng_meet_due']) ok((await anon(fn, { p_secret: 'no' })) === null, `${fn}: needs the secret`);
    for (const t of ['nk_src', 'nk_goals', 'nk_partners', 'nk_meets', 'nk_meet_signs', 'nk_meet_qs', 'nk_stories', 'nk_mail']) { await D.query('savepoint t'); await D.query('set local role authenticated'); ok(await D.query(`select * from ${t}`).then(() => false, () => true), `${t}: closed`); await D.query('rollback to savepoint t'); }
    await perms({ nikahdesk: 'do' });

    // ---- the goal
    let g = await as(K, 'lm_ng');
    ok(g.goal.set === false && g.attn.some((x) => x.k === 'goal') && (await as(K, 'lm_ng_n')) === g.attn.length, 'no goal: it is in «Требует внимания» and in the number');
    ok((await as(K, 'lm_ng_goal', { p_n: 0, p_who: 'f', p_country: '' })).error === 'bad' && (await as(K, 'lm_ng_goal', { p_n: 5, p_who: null, p_country: '' })).error === 'bad', 'a wrong goal is refused');
    ok((await as(K, 'lm_ng_goal', { p_n: 10, p_who: 'f', p_country: 'KZ' })).ok, 'the goal is set');
    const A = await prof(await reg('Амина', 'f'), 'f'), Z = await prof(await reg('Зара', 'f'), 'f', 'DE');
    g = await as(O, 'lm_ng');
    if (g.err) throw new Error(g.err);
    ok(g.goal.got === 1 && g.goal.n === 10 && g.f === 2 && g.goal.by === 'Карина', 'only sisters of that country count; the owner sees it');
    ok(await one(`select count(*) from lm_team_log where kind = 'nkgrow' and actor = $1`, [K]) === '1', 'the goal is in the journal');

    // ---- partners and sources
    const P = (await as(K, 'lm_ng_partner', { p_id: null, p: { name: 'Имам Рустам', kind: 'имам', city: 'Казань', slug: 'Imam Rustam!' } })).id;
    const P2 = (await as(K, 'lm_ng_partner', { p_id: null, p: { name: 'Рустам', slug: 'imam-rustam' } })).id;
    let ps = await as(K, 'lm_ng_partners'); const p1 = ps.find((x) => x.id === P);
    ok(p1.slug === 'imam-rustam' && ps.find((x) => x.id === P2).slug === 'imam-rustam-2', 'the link of a partner is clean and unique');
    ok((await as(K, 'lm_ng_partner', { p_id: null, p: { name: ' ' } })).error === 'name', 'a partner needs a name');
    ok(await ph(A, 'lm_nikah_src', { p_src: 'p:imam-rustam' }) === true && await ph(A, 'lm_nikah_src', { p_src: 'm:abcdef1234' }) === false, 'the source is written once');
    ok(await ph({ uid: Z.uid, token: 'bad' }, 'lm_nikah_src', { p_src: 'a' }) === false && await ph(Z, 'lm_nikah_src', { p_src: '<script>' }) === false, 'a wrong token or mark writes nothing');
    await q(`update nikah_profiles set created = now() - interval '5 days' where uid = $1`, [Z.uid]);
    ok(await ph(Z, 'lm_nikah_src', { p_src: 'a' }) === false, 'an older profile gets no source later');
    await q(`insert into visits(day, vid, page, ref, utm) values ((now() at time zone 'utc')::date, 'v1', 'nikah', '', 'p:imam-rustam'), ((now() at time zone 'utc')::date, 'v2', 'nikah', '', 'p:imam-rustam'), ((now() at time zone 'utc')::date, 'v3', 'nikah', 't.me', '')`);
    ps = await as(K, 'lm_ng_partners'); ok(ps.find((x) => x.id === P).opens === 2 && ps.find((x) => x.id === P).made === 1, 'opens and profiles of a partner');
    g = await as(K, 'lm_ng'); ok(g.src[0].k === 'p:imam-rustam' && g.src[0].t === 'Имам Рустам, имам' && g.src[0].f === 1 && g.src.some((x) => x.k === 'tg' && x.opens === 1), 'the table of sources');
    const pub = await anon('lm_nikah_partner', { p_key: p1.key });
    ok(JSON.stringify(Object.keys(pub).sort()) === '["made","name","opens","slug"]' && pub.made === 1, 'the partner sees only numbers');
    ok((await anon('lm_nikah_partner', { p_key: 'imam-rustam' })) === null, 'and only by the secret key');
    await as(K, 'lm_ng_partner_act', { p_id: P, p_act: 'reply' }); await q(`update nk_partners set touched = now() - interval '2 days' where id = $1`, [P]);
    ok((await as(K, 'lm_ng')).attn.some((x) => x.k === 'partner' && /ждёт ответа/.test(x.t)), 'a partner who waits two days needs attention');
    await as(K, 'lm_ng_partner_act', { p_id: P2, p_act: 'wait' }); await as(K, 'lm_ng_partner_act', { p_id: P2, p_act: 'later', p_days: 3 });
    ok(!(await as(K, 'lm_ng_partners')).find((x) => x.id === P2).due, 'a reminder is not due at once');
    await q(`update nk_partners set remind = current_date - 1 where id = $1`, [P2]); ok((await as(K, 'lm_ng_partners')).find((x) => x.id === P2).due === true, 'and is due on its day');
    ok((await as(K, 'lm_ng_partner_act', { p_id: 999999, p_act: 'help' })).error === 'gone', 'a wrong partner');

    // ---- meetings
    const at = (h) => new Date(Date.now() + h * 36e5).toISOString();
    const M = { title: 'Как понять, что готова к никаху', about: 'Разговор сестёр', host: 'Карина', guest: '', at: at(48), tz: 'Europe/Moscow', dur: 60, url: '' };
    ok((await as(K, 'lm_ng_meet', { p_id: null, p: { ...M, title: '' } })).error === 'title' && (await as(K, 'lm_ng_meet', { p_id: null, p: { ...M, url: 'javascript:1' } })).error === 'url' && (await as(K, 'lm_ng_meet', { p_id: null, p: { ...M, at: at(-5) } })).error === 'past' && (await as(K, 'lm_ng_meet', { p_id: null, p: { ...M, tz: 'No/Zone' } })).error === 'at', 'a wrong meeting is refused');
    const mid = (await as(K, 'lm_ng_meet', { p_id: null, p: M })).id; const code = await one('select code from nk_meets where id = $1', [mid]);
    ok((await as(K, 'lm_ng')).attn.some((x) => /нет ссылки/.test(x.t)), 'a near meeting without a link needs attention');
    const URL = 'https://meet.google.com/abc-defg-hij';
    await as(K, 'lm_ng_meet', { p_id: mid, p: { ...M, url: URL } });
    const B = await reg('Брат', 'm'), N = await reg('Гостья', 'f', false);
    const sign = (u, x = {}) => ph(u, 'lm_nikah_meet_sign', { p_code: code, ...x });
    ok((await sign(N)) === 'auth' && (await sign(B)) === 'sisters', 'only a signed-in sister signs up');
    ok((await sign(A, { p_q: 'Пишите @amina_nl в телеграм' })) === 'contact' && (await sign(A, { p_q: 'Как сказать родителям?' })) === 'ok' && (await sign(Z)) === 'ok', 'a question without contacts');
    await sign(A, { p_q: 'Второй вопрос' }); await sign(A, { p_q: 'Третий вопрос' }); ok((await sign(A, { p_q: 'Четвёртый' })) === 'many', 'three questions at most');
    let ms = await as(K, 'lm_ng_meets'); const js = JSON.stringify(ms);
    ok(ms[0].n === 2 && ms[0].qs.length === 3 && !js.includes(A.uid) && !js.includes(A.email) && !js.includes('Амина'), 'the desk sees how many and the questions, not who');
    let page = await anon('lm_nikah_meet_page', { p_code: code });
    ok(page.state === 'ok' && !page.mine && !JSON.stringify(page).includes('meet.google') && !('n' in page), 'the page of a meeting has no link and no count');
    ok((await ph(A, 'lm_nikah_meet_page', { p_code: code })).mine === true && (await ph(A, 'lm_nikah_meet_go', { p_code: code })) === '', 'two days before there is no link yet');
    ok(await as(K, 'lm_ng_meet_q', { p_id: ms[0].qs[0].id, p_st: 'plan' }) === true, 'a question goes into the plan');
    ok((await anon('lm_ng_meet_due', S)).length === 0, 'too early for a reminder');
    await q(`update nk_meets set at = now() + interval '20 hours' where id = $1`, [mid]); await q(`update nk_meet_signs set created = now() - interval '3 days' where meet = $1 and uid = $2`, [mid, A.uid]);
    let due = await anon('lm_ng_meet_due', S); ok(due.length === 1 && due[0].k === 'day' && due[0].email === A.email && (await anon('lm_ng_meet_due', S)).length === 0, 'a day before, once; not for one who has just signed up');
    await as(K, 'lm_ng_meet', { p_id: mid, p: { ...M, url: URL, at: at(30) } });
    due = await anon('lm_ng_meet_due', S); ok(due.length === 2 && due.every((x) => x.k === 'moved'), 'a new time is told to everybody');
    await q(`update nk_meets set at = now() + interval '40 minutes' where id = $1`, [mid]);
    due = await anon('lm_ng_meet_due', S); ok(due.length === 2 && due.every((x) => x.k === 'hour') && !JSON.stringify(due).includes('meet.google'), 'an hour before');
    ok((await ph(A, 'lm_nikah_meet_page', { p_code: code })).open === true && (await ph(A, 'lm_nikah_meet_go', { p_code: code })) === URL && (await ph(B, 'lm_nikah_meet_go', { p_code: code })) === '', 'the link only for those who signed up');
    ok((await as(K, 'lm_ng_meet_act', { p_id: mid, p_act: 'done', p_came: 3 })).error === 'early', 'no result before the end');
    await q(`update nk_meets set at = now() - interval '2 hours' where id = $1`, [mid]);
    await q(`update nikah_profiles set created = now() - interval '3 hours' where uid = $1`, [A.uid]);
    const late = await prof(await reg('Лейла', 'f'), 'f'); await ph(late, 'lm_nikah_src', { p_src: 'm:' + code });
    ok((await as(K, 'lm_ng')).attn.some((x) => x.t === 'Нужен итог встречи'), 'the result is asked for');
    ok((await as(K, 'lm_ng_meet_act', { p_id: mid, p_act: 'done', p_came: 14, p_t: 'Говорили о родителях' })).ok, 'the result');
    ms = await as(K, 'lm_ng_meets'); ok(ms[0].came === 14 && ms[0].came_auto === 1 && ms[0].made === 1 && ms[0].over, 'who came and the profiles after it');
    ok((await sign(late)) === 'over', 'nobody signs up after the end');
    const m2 = (await as(K, 'lm_ng_meet', { p_id: null, p: { ...M, title: 'Вторая встреча' } })).id; const c2 = await one('select code from nk_meets where id = $1', [m2]);
    await ph(A, 'lm_nikah_meet_sign', { p_code: c2 }); await as(K, 'lm_ng_meet_act', { p_id: m2, p_act: 'off' });
    due = await anon('lm_ng_meet_due', S); ok(due.length === 1 && due[0].k === 'off' && (await anon('lm_nikah_meet_page', { p_code: c2 })).state === 'off', 'a cancelled meeting is told');
    ok((await anon('lm_ng_mail_off', { p_tok: due[0].tok })) === true, 'a letter of a meeting can be stopped');

    // ---- stories
    const T = await prof(await reg('Тимур', 'm'), 'm');
    const pair = async (m, f) => { const id = await one(`insert into nikah_rooms(m_uid, f_uid) values ($1, $2) returning id`, [m.uid, f.uid]); await q(`update nikah_rooms set status = 'done', done_at = now() where id = $1`, [id]); return id; };
    await pair(T, A);
    ok(await one(`select count(*) from nikah_notes where kind = 'story'`) === '2', 'both are asked');
    let st = (await as(K, 'lm_ng_stories'))[0]; const sid = st.id;
    ok(st.st === 'ask' && !st.one && !('words' in st), 'the desk sees only a line');
    ok((await ph(A, 'lm_nikah_story')).yes === null && (await ph(Z, 'lm_nikah_story')) === null, 'the pair sees the question, others do not');
    ok((await ph(A, 'lm_nikah_story_act', { p_act: 'yes', p_t: 'Мы говорили спокойно, вали помог.' })) === 'ok', 'she agrees');
    st = (await as(K, 'lm_ng_stories'))[0]; ok(st.st === 'ask' && st.one && !JSON.stringify(st).includes('вали помог'), 'her words are not shown until the second «да»');
    ok((await as(K, 'lm_ng_story', { p_id: sid, p_t: 'x'.repeat(50), p_send: true })).error === 'gone', 'no text before both agreed');
    await ph(T, 'lm_nikah_story_act', { p_act: 'yes', p_t: 'Пишите @timur_x' }).then((r) => ok(r === 'contact', 'no contacts in the words'));
    await ph(T, 'lm_nikah_story_act', { p_act: 'yes' }); st = (await as(K, 'lm_ng_stories'))[0];
    ok(st.st === 'draft' && st.words.length === 1 && (await as(K, 'lm_ng')).attn.some((x) => x.k === 'story'), 'both agreed: the words and the task');
    const TXT = 'Сестра из Казани и брат из Уфы познакомились осенью. Разговор вёл вали, через два месяца был никах.';
    ok((await as(K, 'lm_ng_story', { p_id: sid, p_t: 'коротко', p_send: true })).error === 'len' && (await as(K, 'lm_ng_story', { p_id: sid, p_t: TXT, p_send: true })).ok, 'the text goes to the pair');
    ok((await ph(T, 'lm_nikah_story')).t === TXT && (await anon('lm_nikah_stories')).length === 0, 'they read it, the site does not show it yet');
    await ph(A, 'lm_nikah_story_act', { p_act: 'ok' }); ok((await as(K, 'lm_ng_stories'))[0].oks === 1, 'one read it');
    await ph(T, 'lm_nikah_story_act', { p_act: 'edit', p_t: TXT + ' Альхамдулиллях.' }); st = (await as(K, 'lm_ng_stories'))[0];
    ok(st.oks === 1 && st.fixed === 'pair' && (await ph(A, 'lm_nikah_story')).ok === false, 'a change resets the other side');
    await ph(A, 'lm_nikah_story_act', { p_act: 'ok' });
    let pubS = await anon('lm_nikah_stories'); ok(pubS.length === 1 && JSON.stringify(Object.keys(pubS[0])) === '["t"]', 'published, only the text');
    ok((await as(K, 'lm_ng_story', { p_id: sid, p_t: TXT, p_send: true })).error === 'gone', 'a published text is not changed');
    await as(K, 'lm_ng_story_where', { p_id: sid, p_site: false, p_soc: true }); ok((await anon('lm_nikah_stories')).length === 0, 'off the site by a switch'); await as(K, 'lm_ng_story_where', { p_id: sid, p_site: true, p_soc: true });
    await ph(A, 'lm_nikah_story_act', { p_act: 'off' });
    ok((await anon('lm_nikah_stories')).length === 0 && await one('select t from nk_stories where id = $1', [sid]) === '' && await one(`select count(*) from lm_desk_tasks where t like 'Пара отозвала%'`) === '1', 'taken back: gone at once, a task to remove the posts');
    ok((await ph(T, 'lm_nikah_story')) === null, 'nothing more is asked');

    // ---- letters about interest
    const like = async (f, t, min) => q(`insert into nikah_likes(from_uid, to_uid, created) values ($1, $2, now() - make_interval(mins => $3))`, [f.uid, t.uid, min]);
    await like(T, late, 5); ok((await anon('lm_ng_mail', S)).length === 0, 'a fresh tap waits 15 minutes');
    await q(`update nikah_likes set created = now() - interval '20 minutes'`);
    let L = await anon('lm_ng_mail', S); ok(L.length === 1 && L[0].email === late.email && !JSON.stringify(L).includes('Тимур') && (await anon('lm_ng_mail', S)).length === 0, 'one letter, without the other side');
    await like(await prof(B, 'm'), late, 30); await q(`update nikah_likes set created = now() - interval '16 minutes' where from_uid = $1`, [B.uid]); ok((await anon('lm_ng_mail', S)).length === 0, 'not twice a day');
    ok((await anon('lm_ng_mail_off', { p_tok: L[0].tok })) === true && (await anon('lm_ng_mail_off', { p_tok: 'x' })) === false, '«Отключить» by the link');
    await q(`update nk_mail set last_at = now() - interval '2 days'`); ok((await anon('lm_ng_mail', S)).length === 0, 'off means off');

    // ---- vouching and Friday
    const V = await reg('Соседка', 'f'); await q(`insert into circles(code, owner) values ('TSTGRW', $1)`, [V.uid]); await q(`insert into members(code, uid) values ('TSTGRW', $1), ('TSTGRW', $2)`, [V.uid, late.uid]);
    ok((await ph(V, 'lm_nikah_vouch', { p_target: late.uid })) === 1, 'she vouches'); let v = await ph(V, 'lm_nikah_vouched');
    ok(v.length === 1 && v[0].me === true && v[0].n === 1 && (await ph(late, 'lm_nikah_vouched')).find((x) => x.uid === late.uid)?.me === false, 'who vouched is not told, only the number');
    ok((await ph(V, 'lm_nikah_vouch', { p_target: late.uid, p_on: false })) === 0, 'and takes it back');
    const w = await anon('lm_ng_week', S); ok(w.goal.set && typeof w.made === 'number' && 'block' in w && w.best, 'the Friday lines');
    const srcs = [['p:imam', '', 'p:imam'], ['r:t.me', '', 'tg'], ['', 'web.telegram.org', 'tg'], ['s12', 't.me', 's12'], ['', 'l.instagram.com', 'net:instagram.com'], ['', 'www.google.com', 'find'], ['mailday2', '', 'mail'], ['whatever', '', '']];
    for (const [u, r, x] of srcs) ok(await one('select _lm_ng_key($1, $2)', [u, r]) === x, `source ${u || r} → «${x}»`);
    console.log(`\n${n} checks passed`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await D.query('rollback'); await D.end(); }
})();
