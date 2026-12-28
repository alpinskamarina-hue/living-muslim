// supabase/visits-net.sql: the report sweeps robots away before it opens; servers of data centres are counted apart and
// people among them come back. Run: lmtest as for e2e-visits-live.cjs (with e2e-pre.sql … usage-real.sql); node tests/e2e-visits-net.cjs
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const n = async (sql, a) => Number(Object.values((await su.query(sql, a)).rows[0])[0]);
const add = (vid, city, ago) => su.query(`insert into visits(day,vid,page,ref,city,country,device,lang,first_at,last_at,act) select (t at time zone 'utc')::date,$1,'prayer','google.com',$2,'US','desktop','en',t,t,true from (select now()-$3::interval t) x`, [vid, city, ago]);
const hit = (p) => su.query('select lm_hit3($1::jsonb)', [JSON.stringify({ page: 'landing', country: 'US', city: 'X', device: 'desktop', lang: 'en', host: 'living-muslim.app', ...p })]);
const use = (vid, s, a) => su.query('select lm_use($1,$2::jsonb)', [vid, JSON.stringify([{ d: new Date().toISOString().slice(0, 10), s, a, n: 1 }])]);
const where = async (vid) => `${await n('select count(*) from visits where vid=$1', [vid])}/${await n('select count(*) from visits_other where vid=$1', [vid])}`;
const due = () => su.query(`update lm_sweep set at='epoch'`);
const fresh = () => su.query(`update lm_sweep set at=now()`);
const file = (f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', f), 'utf8');

(async () => {
  await su.connect();
  await su.query('begin'); // everything is rolled back at the end
  try {
    for (const t of ['usage', 'usage_other', 'visits', 'visits_other']) await su.query(`delete from ${t}`);
    await su.query(`create table if not exists lm_team(email text, countries text[], active boolean, until timestamptz);
      create or replace function _lm_super_hq() returns boolean language sql as 'select current_setting(''t.sup'', true) = ''1'''; create or replace function _lm_hq_fresh() returns boolean language sql as 'select true';
      create or replace function _lm_can(a text, b text) returns boolean language sql as 'select current_setting(''t.can'', true) = ''1'''`);
    for (const f of ['visits-live.sql', 'visits-touch.sql', 'visits-net.sql', 'visits-net.sql']) await su.query(file(f));
    ok(true, 'the file can be run twice');

    // The case of 28.12: a known robot came last, and nobody after it.
    const robot = async (k) => { for (let w = 0; w < 3; w++) for (let i = 0; i < 2; i++) await add(`robot${k}${w}${i}x`, `Town${i}`, `${1 + w * 2} hours ${i * 20} seconds`); };
    await robot('a'); await due();
    await su.query('select lm_hq_sweep()'); ok(await n(`select count(*) from visits`) === 6, 'without rights to «Аналитика» nothing happens');
    await su.query(`select set_config('t.can', '1', true)`); await su.query('select lm_hq_sweep()');
    ok(await n(`select count(*) from visits`) === 0 && await n(`select count(*) from visits_other where why='wave'`) === 6, 'opening the report sets the robot aside, no new visitor is needed');
    await add('robotlate1', 'Townx', '30 minutes'); await su.query('select lm_hq_sweep()'); ok(await where('robotlate1') === '1/0', 'not more often than once in 20 seconds');
    await due(); await hit({ vid: 'headless01', why: 'robot' }); ok(await where('robotlate1') === '0/1', 'a visit of another robot starts the sweep too');

    // Networks of data centres.
    await fresh();
    await hit({ vid: 'server0001', why: 'net', act: true }); ok(await where('server0001') === '0/1', 'a server is set aside even with a touch');
    await hit({ vid: 'server0001', why: 'net', act: true, up: true }); ok(await where('server0001') === '0/1', 'and stays there after «up»');
    await hit({ vid: 'server0002', why: 'net' }); await hit({ vid: 'server0002', why: 'net', page: 'prayer' }); ok(await where('server0002') === '0/2', 'two pages without a touch: still a server');
    await use('server0001', 'circle', 'open'); await use('server0001', 'feed', 'via:circle'); await due(); await su.query('select lm_hq_sweep()');
    ok(await where('server0001') === '0/1', 'an opened section is not yet a person');
    await hit({ vid: 'person0001', why: '' }); await hit({ vid: 'person0001', why: 'net', page: 'prayer' }); ok(await where('person0001') === '2/0', 'a person known before turns on a VPN: stays');
    await hit({ vid: 'person0002', why: 'net', act: true }); await hit({ vid: 'person0002', why: 'net', page: 'app', act: true }); ok(await where('person0002') === '2/0', 'a touch on a second page: a person, the first page comes back too');
    await hit({ vid: 'person0003', why: 'net', act: true }); await use('person0003', 'prayer', 'open'); await use('person0003', 'prayer', 'share'); await due(); await su.query('select lm_hq_sweep()');
    ok(await where('person0003') === '1/0' && await n(`select count(*) from usage where vid='person0003'`) === 2, 'did something in a service: back with the sections');
    await hit({ vid: 'person0004', why: 'net' }); await su.query(`update visits_other set day = day - 1 where vid='person0004'`); await hit({ vid: 'person0004', why: 'net' }); ok(await where('person0004') === '2/0', 'came another day: a person');
    await hit({ vid: 'person0005', why: 'net' }); await hit({ vid: 'person0005', page: 'prayer' }); ok(await where('person0005') === '2/0', 'then from a home network: a person');
    await hit({ vid: 'owner00001', why: 'net' }); await hit({ vid: 'owner00001', why: 'me', page: 'app' }); await use('owner00001', 'prayer', 'share'); await due(); await su.query('select lm_hq_sweep()'); ok(await where('owner00001') === '0/2', "the owner's phone stays out");
    await hit({ vid: 'person0006', act: true }); ok(await where('person0006') === '1/0', 'an ordinary visit as before');
    ok(await n(`select (has_function_privilege('anon','lm_hq_sweep()','execute') or has_function_privilege('authenticated','_lm_back(text)','execute') or has_function_privilege('anon','_lm_sweep_now(date)','execute') or has_function_privilege('anon','_lm_waves(date)','execute'))::int`) === 0
      && await n(`select (has_function_privilege('authenticated','lm_hq_sweep()','execute') and has_function_privilege('anon','lm_hit3(jsonb)','execute'))::int`) === 1, 'rights');
  } finally { await su.query('rollback'); await su.end(); }
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
