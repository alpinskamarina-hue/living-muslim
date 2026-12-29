// supabase/visits-pack.sql: a robot that comes with a known pack is set aside on any page; people stay.
// Run: lmtest as for e2e-visits-net.cjs; node tests/e2e-visits-pack.cjs
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const n = async (sql, a) => Number(Object.values((await su.query(sql, a)).rows[0])[0]);
const add = (vid, city, ago) => su.query(`insert into visits(day,vid,page,ref,city,country,device,lang,first_at,last_at,act) select (t at time zone 'utc')::date,$1,'prayer','google.com',$2,'US','desktop','en',t,t,true from (select now()-$3::interval t) x`, [vid, city, ago]);
const hit = (p) => su.query('select lm_hit3($1::jsonb)', [JSON.stringify({ page: 'landing', country: 'US', city: 'X', device: 'desktop', lang: 'en', host: 'living-muslim.app', ...p })]);
const where = async (vid) => `${await n('select count(*) from visits where vid=$1', [vid])}/${await n('select count(*) from visits_other where vid=$1', [vid])}`;
const file = (f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', f), 'utf8');

const put = (vid, page, city, sec, o = {}) => su.query(`insert into visits(day,vid,page,ref,city,country,device,lang,hits,first_at,last_at,act,tzc)
  select (t at time zone 'utc')::date,$1,$2,$3,$4,$5,$6,$7,$8,t,t,true,$9 from (select now()-interval '1 hour'+$10*interval '1 second' t) x`,
  [vid, page, o.ref ?? 'google.com', city, o.country ?? 'US', o.device ?? 'desktop', o.lang ?? 'en', o.hits ?? 1, o.tzc ?? 'US', sec]);

(async () => {
  await su.connect();
  await su.query('begin'); // everything is rolled back at the end
  try {
    for (const t of ['usage', 'usage_other', 'visits', 'visits_other']) await su.query(`delete from ${t}`);
    await su.query(`create table if not exists lm_team(email text, countries text[], active boolean, until timestamptz);
      create or replace function _lm_super_hq() returns boolean language sql as 'select current_setting(''t.sup'', true) = ''1'''; create or replace function _lm_hq_fresh() returns boolean language sql as 'select true';
      create or replace function _lm_can(a text, b text) returns boolean language sql as 'select current_setting(''t.can'', true) = ''1'''`);
    for (const f of ['visits-live.sql', 'visits-touch.sql', 'visits-net.sql']) await su.query(file(f));
    const pack = async () => { for (let w = 0; w < 3; w++) for (let i = 0; i < 2; i++) await add(`robot${w}${i}xxx`, `Town${i}`, `${1 + w * 2} hours ${i * 20} seconds`); };
    await pack();
    await put('other00001', 'ramadan', 'Phoenix', 10); await put('other00002', 'qibla', 'New York City', -30); await put('twice00001', 'prayer', 'Washington', 5, { hits: 2 });
    await put('vpnman0001', 'landing', 'New York City', 8, { ref: 'l.threads.com', device: 'mobile', lang: 'ru', tzc: 'RU' });
    await put('vpnman0002', 'ramadan', 'New York City', 8, { lang: 'ru', tzc: 'RU' });
    await put('britain001', 'dua', 'London', 8, { country: 'GB' }); await put('phone00001', 'dua', 'Dallas', 8, { device: 'mobile' });
    await put('later00001', 'dua', 'Dallas', 600); await put('twopages01', 'dua', 'Dallas', 8); await put('twopages01', 'zakat', 'Dallas', 40);
    await put('doer000001', 'zakat', 'Dallas', 8); await su.query(`insert into usage(day,vid,sec,act,n) values (current_date,'doer000001','zakat','share',1)`);
    await su.query(`select _lm_sweep_now(current_date - 4)`);
    ok(await where('other00001') === '1/0' && await where('twice00001') === '1/0' && await where('robot00xxx') === '0/1', 'before: only the same page was recognised');
    await su.query(`select _lm_back(vid) from visits_other`);
    for (let i = 0; i < 2; i++) await su.query(file('visits-pack.sql'));
    ok(await n(`select count(*) from visits_other where why='wave' and vid like 'robot%'`) === 6, 'the pack itself as before; the file can be run twice');
    for (const v of ['other00001', 'other00002', 'twice00001']) ok(await where(v) === '0/1', `${v}: came with the pack, set aside in the same run`);
    for (const v of ['vpnman0001', 'vpnman0002', 'britain001', 'phone00001', 'later00001', 'doer000001']) ok(await where(v) === '1/0', `${v}: stays`);
    ok(await where('twopages01') === '2/0', 'two pages: stays');
    await put('other00003', 'dua', 'Miami', 12); await su.query(`select _lm_sweep_now(current_date - 4)`); ok(await where('other00003') === '0/1', 'the pack is already set aside: still recognised');
    await hit({ vid: 'other00003', page: 'zakat', act: true }); ok(await where('other00003') === '2/0', 'touched a second page: a person after all, back');
    await su.query('delete from visits'); await su.query('delete from visits_other'); await put('lonely0001', 'dua', 'Miami', 0); await put('lonely0002', 'qibla', 'Tampa', 5);
    await su.query(`select _lm_sweep_now(current_date - 4)`); ok(await n('select count(*) from visits') === 2, 'no known robot near: nobody is touched');
    ok(await n(`select (has_function_privilege('anon','_lm_waves(date)','execute') or has_function_privilege('authenticated','_lm_waves(date)','execute'))::int`) === 0, 'rights');
  } finally { await su.query('rollback'); await su.end(); }
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
