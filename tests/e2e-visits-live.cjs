// Честная аналитика (supabase/visits-live.sql): waves of a robot and servers of Facebook leave the reports and come back
// after a touch; lm_hq_stats tells living people from those who only opened a page; countries by the phone's clock.
// Run: lmtest with e2e-pre.sql, admin.sql, visits-clean.sql, usage.sql, visits-svc.sql, usage-real.sql; node tests/e2e-visits-live.cjs
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const n = async (sql, a) => Number(Object.values((await su.query(sql, a)).rows[0])[0]);
const add = (vid, o) => { const v = { page: 'prayer', ref: 'google.com', city: 'X', country: 'US', device: 'desktop', lang: 'en', ago: '1 hour', ...o };
  return su.query(`insert into visits(day,vid,page,ref,city,country,device,lang,first_at,last_at) select (t at time zone 'utc')::date,$1,$2,$3,$4,$5,$6,$7,t,t from (select now()-$8::interval t) x on conflict do nothing`, [vid, v.page, v.ref, v.city, v.country, v.device, v.lang, v.ago]); };
const hit = (p) => su.query('select lm_hit3($1::jsonb)', [JSON.stringify({ page: 'landing', country: 'NL', city: 'Utrecht', device: 'mobile', lang: 'ru', ...p })]);
const where = async (vid) => `${await n('select count(*) from visits where vid=$1', [vid])}/${await n('select count(*) from visits_other where vid=$1', [vid])}`;

(async () => {
  await su.connect();
  await su.query('begin'); // everything is rolled back at the end
  try {
    for (const t of ['usage', 'usage_other', 'visits', 'visits_other', 'auth.users']) await su.query(`delete from ${t}`);
    await su.query(`create table if not exists lm_team(email text, countries text[], active boolean, until timestamptz); create table if not exists ga_weekly(week date, data jsonb, partial boolean);
      create table if not exists signups(email text, created timestamptz); create table if not exists users(auth_id uuid); create table if not exists mail_prefs(email text, created timestamptz, news boolean, auth_id uuid); alter table auth.users add column if not exists email_confirmed_at timestamptz;`);
    await su.query(`create or replace function _lm_super_hq() returns boolean language sql as 'select true'; create or replace function _lm_hq_fresh() returns boolean language sql as 'select true';
      create or replace function _lm_can(a text, b text) returns boolean language sql as 'select true'; create or replace function _lm_me() returns text language sql as $$ select ''::text $$;
      create or replace function _lm_k(n bigint, sup boolean) returns bigint language sql immutable as 'select case when sup or n = 0 or n >= 5 then n else -1 end';`);
    // The robot: 4 waves, plus one single visit of the same kind.
    for (let w = 0; w < 4; w++) for (let i = 0; i < 3; i++) await add(`robotwave${w}${i}`, { city: `Town${i}`, ago: `${10 + w * 2} hours ${i * 20} seconds` });
    await add('robotalone1', { ago: '15 hours' });
    await su.query(`insert into usage(day,vid,sec,act,n) values (current_date,'robotwave00','prayer','page',1),(current_date,'robotwave00','prayer','city',1),(current_date,'personact1','prayer','share',1)`);
    // People who look alike: did something, came twice, a phone, another language; two people by chance in one minute.
    await add('personact1', { ago: '14 hours' }); await add('persontwo1', { ago: '14 hours' }); await add('persontwo1', { page: 'landing', ago: '13 hours' });
    await add('personphone1', { device: 'mobile', ago: '12 hours' });
    await add('chanceone1', { ref: 't.co', city: 'A', ago: '5 hours' }); await add('chancetwo1', { ref: 't.co', city: 'B', ago: '5 hours' });
    await add('fbserver01', { ref: 'm.facebook.com', city: 'Forest City', device: 'mobile', page: 'news' });
    await add('fbperson01', { ref: 'm.facebook.com', city: 'Chicago', device: 'mobile', page: 'news' });
    const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'visits-live.sql'), 'utf8');
    const all = await n('select count(*) from visits');
    await su.query(sql); await su.query(sql);
    ok(await n(`select count(*) from visits_other where why='wave'`) === 13, 'the whole robot is set aside, its single visit too');
    ok(await n(`select count(*) from visits_other where why='fb'`) === 1 && await where('fbserver01') === '0/1', 'the Facebook server too');
    ok(await n('select count(*) from visits') + await n('select count(*) from visits_other') === all, 'nothing is lost; the file can be run again');
    for (const v of ['personact1', 'personphone1', 'chanceone1', 'chancetwo1', 'fbperson01']) ok(await where(v) === '1/0', `${v} stays`);
    ok(await where('persontwo1') === '2/0', 'two pages: stays');
    ok(await n(`select count(*) from usage where vid like 'robot%'`) === 0 && await n('select count(*) from usage_other') === 2, 'the robot leaves «Сервисы» too');

    await hit({ vid: 'robotwave00', page: 'prayer', act: true, up: true });
    ok((await where('robotwave00')).endsWith('/0') && await n(`select count(*) from usage where vid='robotwave00'`) === 2, 'a touch brings the browser back with its sections');
    await hit({ vid: 'fbnew00001', why: 'fb', country: 'US' }); ok(await where('fbnew00001') === '0/1', 'fb: aside');
    await hit({ vid: 'fbnew00001', act: true, up: true, country: 'US' }); ok(await where('fbnew00001') === '1/0' && await n(`select hits from visits where vid='fbnew00001'`) === 1, 'then touched: a person, counted once');
    await hit({ vid: 'person0001', tzc: 'RU' }); await hit({ vid: 'person0001', act: true, up: true, tzc: 'RU' });
    ok(await n(`select count(*) from visits where vid='person0001' and act and hits=1 and tzc='RU'`) === 1, '«up» marks the touch without a second visit');
    await hit({ vid: 'person0002', act: true, tzc: 'NL' }); await hit({ vid: 'glance0001', tzc: 'DE' }); await hit({ vid: 'owner00001', act: true }); await hit({ vid: 'owner00001', why: 'me' });
    await hit({ vid: 'bad', act: true }); await hit({ vid: 'person0003', page: 'nopage' }); await hit({ vid: 'person0004', tzc: 'xx1', act: true });
    ok(await n(`select count(*) from visits where vid in ('bad','person0003')`) === 0 && await n(`select count(*) from visits where vid='person0004' and tzc=''`) === 1, 'wrong input is ignored');
    await su.query(`select lm_hit2('oldcaller1','landing','','','NL','Utrecht','mobile','ru','living-muslim.app','')`); ok(await where('oldcaller1') === '1/0', 'the old function still works');
    // A new robot is swept by the counter itself.
    for (let w = 0; w < 3; w++) for (let i = 0; i < 2; i++) await add(`newwave0${w}${i}`, { ref: 'bing.com', city: `T${i}`, ago: `${1 + w} hours` });
    await su.query(`update lm_sweep set at='epoch'`); await hit({ vid: 'person0005', act: true });
    if (process.env.DBG) console.log((await su.query(`select * from lm_sweep`)).rows, (await su.query(`select vid,day,ref,city,hits,act,first_at,device,page from visits where vid like 'newwave%'`)).rows, (await su.query('select * from _lm_waves(current_date-4)')).rows);
    ok(await n(`select count(*) from visits_other where vid like 'newwave%'`) === 6, 'the next visit sweeps a new robot away');

    const s = (await su.query('select lm_hq_stats(7, null) j')).rows[0].j;
    const liveIds = (await su.query(`select vid from _lm_live(current_date-6,current_date) order by 1`)).rows.map((r) => r.vid);
    ok(liveIds.includes('personact1') && liveIds.includes('person0001') && !liveIds.includes('glance0001') && !liveIds.includes('fbperson01'), 'living = touched / did something, not a glance');
    ok(s.live === liveIds.filter((v) => v !== 'owner00001').length && s.visitors > s.live, `stats: ${s.live} living of ${s.visitors}, the owner is not counted`);
    ok(s.tz.vpn === 1 && s.tz.n === 2 && s.tz.rows.find((r) => r.k === 'RU').n === 1 && s.tz.rows.find((r) => r.k === 'RU').i === 0 && s.tz.rows.find((r) => r.k === 'NL').i === 2, 'by the clock: Russia behind a Dutch VPN');
    ok(s.bots.why.find((r) => r.k === 'wave').n === 18 && s.countries.reduce((a, r) => a + r.l, 0) === s.live && s.countries.reduce((a, r) => a + r.n, 0) === s.visitors, 'robots by reason; countries add up');
    const cc = (await su.query(`select lm_hq_stats(7, 'NL') j`)).rows[0].j; ok(cc.accounts === null && cc.countries.length === 1 && cc.accounts_ok === null, 'one country');
    ok(await n(`select has_function_privilege('anon','lm_hit3(jsonb)','execute')::int`) === 1 && await n(`select (has_function_privilege('anon','_lm_aside(text[],text)','execute') or has_function_privilege('anon','_lm_back(text)','execute') or has_function_privilege('authenticated','_lm_sweep_now(date)','execute') or has_function_privilege('anon','_lm_live(date,date)','execute') or has_function_privilege('anon','lm_hq_stats(int,text)','execute') or has_table_privilege('anon','lm_sweep','select'))::int`) === 0, 'the public can only send a visit');
    if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(s));
  } finally { await su.query('rollback'); await su.end(); }
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
