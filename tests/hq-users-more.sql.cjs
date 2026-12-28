// The base of «Пользователи: больше о людях» (supabase/hq-users-more.sql). Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/hq-users-more.sql.cjs (LM_DB=<base> chooses another one)
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const id = (i) => `00000000-0000-4000-8000-00000000000${i}`;
/** A call as the browser makes it. An error comes back as {err}. */
async function as(email, sub, fn, args = {}) {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, sub, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) }] } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try {
    const k = Object.keys(args);
    const r = await q(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => args[x]));
    await D.query('reset role'); await D.query('release savepoint c');
    return r[0].r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'hq-users-more.sql'), 'utf8'));
    await D.query(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'hq-users-more.sql'), 'utf8'));
    ok(true, 'the file can be run twice');
    await q('delete from lm_team'); await q('delete from users'); await q('delete from auth.users'); await q('delete from visits'); await q('delete from usage');
    const O = 'owner@t.dev', old = "now() - interval '20 days'";
    await q(`insert into lm_team(email, name, role) values ($1, 'Ильгиз', 'super')`, [O]);
    await q(`insert into auth.users(id, email, created_at, last_sign_in_at, raw_user_meta_data) values
      ('${id(1)}', 'amina@t.dev', ${old}, ${old}, '{"lang":"ru"}'), ('${id(2)}', 'never@t.dev', now() - interval '2 days', null, '{"lang":"en"}'),
      ('${id(3)}', 'omar@t.dev', ${old}, ${old}, '{}'), ('${id(4)}', 'gone@t.dev', ${old}, ${old}, '{}')`);
    await q(`insert into users(uid, auth_id, nick, name, gender, token_hash) values ('${id(5)}', '${id(1)}', 'amina', 'Амина', 'f', 'x'), ('${id(6)}', '${id(3)}', null, 'Омар', '', 'y')`)
      .catch(async (e) => { throw new Error(`fixture: ${e.message}`); });
    await q(`insert into circles(code, owner) values ('TSTAAA', '${id(5)}')`); await q(`insert into members(code, uid) values ('TSTAAA', '${id(5)}') on conflict do nothing`);
    await q(`insert into visits(day, vid, page, ref, utm, country, city, tzc, first_at, last_at) values
      (current_date - 21, 'aminaphone1', 'landing', 'google.com', '', 'NL', 'Utrecht', 'DE', now() - interval '21 days', now() - interval '21 days'),
      (current_date - 20, 'aminaphone1', 'app', '', 'threads-dua', 'NL', 'Utrecht', '', ${old}, ${old}),
      (current_date, 'omarnewone1', 'app', 'facebook.com', '', 'KZ', 'Almaty', '', now(), now())`);

    ok((await as(null, null, 'lm_acct_put', { p_vid: 'aminaphone1' })).err, 'without signing in nothing is written');
    const put = (i, e, a) => as(e, id(i), 'lm_acct_put', a);
    ok(await put(1, 'amina@t.dev', { p_vid: 'aminaphone1', p_device: 'ios', p_installed: true, p_lang: 'ru', p_gender: 'm', p_remind: true }) === true, 'the phone sends the facts');
    let r = (await q(`select * from lm_acct where user_id = '${id(1)}'`))[0];
    ok(r.country === 'DE' && r.src === 'threads' && r.device === 'ios' && r.installed && r.remind, 'country by the clock, the source as a kind');
    ok(!JSON.stringify(r).includes('aminaphone1') && !JSON.stringify(r).includes('Utrecht'), 'no device id and no city are kept');
    await put(1, 'amina@t.dev', { p_vid: 'omarnewone1', p_device: 'desktop', p_installed: null });
    r = (await q(`select * from lm_acct where user_id = '${id(1)}'`))[0];
    ok(r.src === 'threads' && r.installed === true && r.device === 'ios' && r.remind && r.lang === 'ru', 'a computer changes neither the source nor what the phone said');
    await put(3, 'omar@t.dev', { p_vid: 'omarnewone1', p_device: "x'; drop", p_installed: false, p_lang: 'RU!', p_gender: 'zzz' });
    r = (await q(`select * from lm_acct where user_id = '${id(3)}'`))[0];
    ok(r.src === '' && r.country === 'KZ' && r.device === '' && r.lang === '' && r.gender === '', 'a new phone of an old account: the source is not known; wrong values are dropped');

    const list = (a = {}) => as(O, id(9), 'lm_hq_people', a);
    for (const fn of ['lm_hq_people', 'lm_hq_portrait']) ok(await as('omar@t.dev', id(3), fn) === null && (await as(null, null, fn)).err, `${fn}: only the owner`);
    ok(await as('omar@t.dev', id(3), 'lm_hq_person', { p_key: `a:${id(1)}` }) === null, 'the card: only the owner');
    ok((await as('omar@t.dev', id(3), '_lm_people2')).err && (await as('omar@t.dev', id(3), '_lm_src_kind', { p_vid: 'aminaphone1' })).err, 'inner functions are closed');
    let d = await list(); if (!d || d.err) throw new Error(JSON.stringify(d)); const by = Object.fromEntries(d.rows.map((x) => [x.email, x]));
    ok(d.total === 4 && d.tiles.all === 4 && d.tiles.inn === 3 && d.tiles.nocode === 1, 'tiles: signed in and stopped at the code');
    ok(d.tiles.week === 2 && d.tiles.old === 3 && d.tiles.back === 2, 'tiles: this week, came back after a week');
    ok(by['never@t.dev'].seen === null && by['never@t.dev'].step === 'code' && by['never@t.dev'].lang === 'en', 'never signed in: no «Был»');
    ok(by['amina@t.dev'].step === 'done' && by['amina@t.dev'].gender === 'f' && by['amina@t.dev'].country === 'DE', 'all steps; the profile wins over the phone');
    ok(by['omar@t.dev'].step === 'nick', 'the first missing step');
    const only = async (a) => (await list(a)).rows.map((x) => x.email.split('@')[0]).sort().join();
    ok(await only({ p_filter: 'nocode' }) === 'never' && await only({ p_filter: 'in' }) === 'amina,gone,omar' && await only({ p_filter: 'new' }) === 'never', 'filters: in, no code, new');
    ok(await only({ p_filter: 'nonick' }) === 'gone,omar' && await only({ p_filter: 'nocircle' }) === 'gone,omar' && await only({ p_filter: 'away' }) === 'gone', 'filters: no nick, no circle, away');
    ok(await only({ p_filter: 'sis' }) === 'amina' && await only({ p_cc: 'KZ' }) === 'omar' && await only({ p_cc: '?' }) === 'gone,never' && await only({ p_src: 'threads' }) === 'amina', 'filters: sisters, country, source');
    ok(await only({ p_q: '@AMI' }) === 'amina' && await only({ p_q: '%' }) === '', 'search');
    ok(d.counts.nocode === 1 && d.ccs.find((x) => x.k === 'DE').n === 1, 'counts on the buttons');
    const log0 = (await q('select count(*)::int c from lm_team_log'))[0].c;
    const c = await as(O, id(9), 'lm_hq_person', { p_key: `a:${id(1)}` });
    ok(c.device === 'ios' && c.src === 'threads' && c.circles.length === 1 && c.reports && c.known === true, 'the card has the old and the new parts');
    ok((await q('select count(*)::int c from lm_team_log'))[0].c === log0 + 1, 'opening a card is in the journal once');
    ok(await as(O, id(9), 'lm_hq_person', { p_key: 'a:none' }) === null, 'nobody: empty');
    const p = await as(O, id(9), 'lm_hq_portrait');
    ok(p.n === 3 && p.way.mail === 4 && p.way.code === 3 && p.way.nick === 1 && p.way.circle === 1, 'the portrait');
    ok(!/amina|omar|@/.test(JSON.stringify(p)), 'the portrait names nobody');
    ok((await as(O, id(9), 'lm_hq_users')).total === 4, 'the old list still answers');
    await q(`delete from auth.users where id = '${id(1)}'`);
    ok((await q('select count(*)::int c from lm_acct'))[0].c === 1, 'deleted together with the account');
    console.log(`ALL OK ${n}`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; } finally { await D.query('rollback'); await D.end(); }
})();
