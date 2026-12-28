// supabase/visits-touch.sql: the robot that also «touches» the page leaves the reports; people who look alike stay.
// Run: lmtest with e2e-pre.sql, admin.sql, visits-clean.sql, usage.sql, visits-svc.sql, usage-real.sql; node tests/e2e-visits-touch.cjs
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const n = async (sql, a) => Number(Object.values((await su.query(sql, a)).rows[0])[0]);
const add = (vid, o) => { const v = { page: 'prayer', ref: 'google.com', city: 'X', country: 'US', device: 'desktop', lang: 'en', ago: '1 hour', act: true, stay: '0', ...o };
  return su.query(`insert into visits(day,vid,page,ref,city,country,device,lang,first_at,last_at,act) select (t at time zone 'utc')::date,$1,$2,$3,$4,$5,$6,$7,t,t+$10::interval,$9 from (select now()-$8::interval t) x`,
    [vid, v.page, v.ref, v.city, v.country, v.device, v.lang, v.ago, v.act, v.stay]); };
const hit = (p) => su.query('select lm_hit3($1::jsonb)', [JSON.stringify({ page: 'prayer', ref: 'google.com', country: 'US', city: 'X', device: 'desktop', lang: 'en', ...p })]);
const where = async (vid) => `${await n('select count(*) from visits where vid=$1', [vid])}/${await n('select count(*) from visits_other where vid=$1', [vid])}`;
const sweep = () => su.query('select _lm_sweep_now(current_date - 4)');
const file = (f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', f), 'utf8');

(async () => {
  await su.connect();
  await su.query('begin'); // everything is rolled back at the end
  try {
    for (const t of ['usage', 'usage_other', 'visits', 'visits_other']) await su.query(`delete from ${t}`);
    // visits-live.sql needs the tables and rights of the Штаб.
    await su.query(`create table if not exists lm_team(email text, countries text[], active boolean, until timestamptz); create or replace function _lm_super_hq() returns boolean language sql as 'select true';`);
    await su.query(file('visits-live.sql'));
    for (let w = 0; w < 3; w++) for (let i = 0; i < 3; i++) await add(`robottouch${w}${i}`, { city: `Town${i}`, ago: `${10 + w * 2} hours ${i * 20} seconds` });
    await add('robotalone1', { ago: '15 hours' });
    // People: another country or page of the same kind, a real action, a second page, a long stay, a phone.
    await add('persongb001', { country: 'GB', ago: '10 hours' }); await add('personpage1', { page: 'qibla', ago: '10 hours' });
    await add('personact01', { ago: '10 hours' }); await su.query(`insert into usage(day,vid,sec,act,n) values (current_date,'personact01','prayer','share',1)`);
    await add('persontwo01', { ago: '10 hours' }); await add('persontwo01', { page: 'landing', ago: '9 hours' });
    await add('personstay1', { ago: '10 hours', stay: '20 minutes' }); await add('personphone', { device: 'mobile', ago: '10 hours' });
    // Touched visits from Google in one language but from different countries are not one robot.
    for (let w = 0; w < 4; w++) for (const c of ['NL', 'DE']) await add(`ru${c.toLowerCase()}person${w}`, { lang: 'ru', country: c, city: c, ago: `${3 + w * 2} hours` });
    await sweep(); ok(await n(`select count(*) from visits_other`) === 0, 'before the file: the touching robot is counted as people');
    const all = await n('select count(*) from visits');
    await su.query(file('visits-touch.sql')); await su.query(file('visits-touch.sql'));
    ok(await n(`select count(*) from visits where vid like 'robot%'`) === 0 && await n(`select count(*) from visits_other where why='wave'`) === 10, 'the whole robot is set aside');
    ok(await n('select count(*) from visits') + await n('select count(*) from visits_other') === all, 'nothing is lost; the file can be run again');
    for (const v of ['persongb001', 'personpage1', 'personact01', 'personstay1', 'personphone']) ok(await where(v) === '1/0', `${v} stays`);
    ok(await where('persontwo01') === '2/0' && await n(`select count(*) from visits where lang='ru'`) === 8, 'two pages, and people of different countries: stay');
    ok(await n(`select count(*) from _lm_live(current_date - 6, current_date) x where x.vid like 'robot%'`) === 0, 'not among «Живые люди»');
    await add('robotnew001', { city: 'Newtown', ago: '20 minutes' });
    await sweep(); ok(await where('robotnew001') === '0/1', 'a known robot goes at once, not after three new waves');
    await hit({ vid: 'robottouch00', act: true, up: true }); await sweep();
    ok(await where('robottouch00') === '1/0', 'came back hours later: a person, and is not set aside again');
    ok(await n(`select (has_function_privilege('anon','_lm_waves(date)','execute') or has_function_privilege('authenticated','_lm_waves(date)','execute'))::int`) === 0, 'closed to the public');
  } finally { await su.query('rollback'); await su.end(); }
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
