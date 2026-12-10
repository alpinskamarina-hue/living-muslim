// «Мухтасиб утверждает анкеты никаха» (supabase/nikah-mh.sql): the database side, step by step, as the anon role the app
// and the cron use. Needs lmtest with all supabase/*.sql (nikah-mh.sql last). Run: node tests/unit-nikah-mh.cjs
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const q = async (sql, a = []) => (await db.query(sql, a)).rows;
const as = async (role, sql, a = [], claims = null) => {
  await db.query('begin');
  try {
    await db.query(`set local role ${role}`);
    if (claims) await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    const r = (await db.query(sql, a)).rows;
    await db.query('commit');
    return r;
  } catch (e) { await db.query('rollback'); throw e; }
};
const U = { b: 'b0000000-0000-4000-a000-00000000000b', s: 'b0000000-0000-4000-a000-00000000000c', s2: 'b0000000-0000-4000-a000-00000000000d', w: 'b0000000-0000-4000-a000-00000000000e' };
const save = async (uid, p) => {
  const r = (await as('anon', 'select lm_nikah_save($1, $2, $3::jsonb) r', [uid, 'tok-' + uid.slice(-1), JSON.stringify(p)]))[0].r;
  // place and «показывать поблизости» (the wizard sends them in its own calls)
  await q("update nikah_profiles set open = true, lat = 51.92, lng = 4.48, self_wali = (gender = 'f') where uid = $1", [uid]);
  return r;
};
const mine2 = (uid) => as('anon', 'select lm_nikah_mine2($1, $2) r', [uid, 'tok-' + uid.slice(-1)]).then((r) => r[0].r);
const near = (uid) => as('anon', 'select lm_nikah_near($1, $2, 500) r', [uid, 'tok-' + uid.slice(-1)]).then((r) => r[0].r);
const like = (uid, to) => as('anon', 'select lm_nikah_like($1, $2, $3) r', [uid, 'tok-' + uid.slice(-1), to]).then((r) => r[0].r);
const scan = () => as('anon', "select lm_mh_scan('S') r").then((r) => r[0].r);
const put = (items) => as('anon', "select lm_mh_put('S', $1::jsonb) r", [JSON.stringify(items)]).then((r) => r[0].r);
const tick = () => as('anon', "select lm_mh_nk_tick('S') r").then((r) => r[0].r);
const owner = { role: 'authenticated', email: 'owner@test.dev' };
const decide = (id, act, note = '') => as('authenticated', 'select lm_mh_decide($1, $2, $3) r', [id, act, note], owner).then((r) => r[0].r);
const desk = () => as('authenticated', 'select lm_mh_nikah(7) r', [], owner).then((r) => r[0].r);
const prof = (g, age, about, extra = {}) => ({ gender: g, about, data: { age: String(age), city: 'Роттердам', country: 'NL', prayer: '5', ...extra }, active: true, open: true, lat: 51.92, lng: 4.48, photo: 'none', self_wali: g === 'f', circles: [], shared: [] });

(async () => {
  await db.connect();
  await q("insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'");
  await q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  await q('delete from nikah_likes'); await q('delete from nikah_views');
  await q('delete from nikah_profiles where uid = any($1::uuid[])', [Object.values(U)]);
  await q("delete from mh_items where src = 'nikah'"); await q("delete from mh_notices where kind like 'nikah%'");
  for (const [k, uid] of Object.entries(U)) {
    await q("insert into users(uid, token_hash, name, gender) values ($1, encode(extensions.digest($2, 'sha256'), 'hex'), $3, $4) on conflict (uid) do update set token_hash = excluded.token_hash, gender = excluded.gender",
      [uid, 'tok-' + uid.slice(-1), k, k === 'b' || k === 'w' ? 'm' : 'f']);
  }
  await q("update mh_cfg set cfg = '{\"hired\": true}'::jsonb, st = '{}'::jsonb");
  await q('update nikah_profiles set active = false, mh_hold = false');   // other tests' profiles out of the way

  console.log('1. A new profile is not shown until approved');
  check(await save(U.b, prof('m', 30, 'Работаю инженером, ищу жену для семьи')) === 'ok', 'brother saved');
  check(await save(U.s, prof('f', 26, 'Учусь, люблю Коран')) === 'ok', 'sister saved');
  const m = await mine2(U.s);
  check(m.mh === 'wait' && m.listed === false, `sister: «на проверке», not listed (${m.mh}, ${m.listed})`);
  await as('anon', 'select lm_nikah_consent($1, $2)', [U.b, 'tok-b']);
  let n = await near(U.b);
  check(n.state === 'ok' && n.list.length === 0, 'brother sees no sisters before the check');
  check(await like(U.s, U.b) === 'check' || await like(U.s, U.b) === 'closed', '«Интересна» closed for a not approved profile');

  console.log('2. The round: the scan gives both profiles, approve one, fix the other');
  let sc = await scan();
  const nk = sc.nikah.filter((x) => [U.b, U.s].includes(x.who));
  check(nk.length === 2 && nk.every((x) => !x.rechk && x.fixes === 0), 'scan: 2 new profiles, not re-checks');
  const rs = nk.find((x) => x.who === U.s), rb = nk.find((x) => x.who === U.b);
  await put([{ src: 'nikah', ref: rs.ref, who: U.s, label: 'ok', sev: 'auto', status: 'auto', note: 'ok', ctx: { g: 'f' }, act: 'approve' },
    { src: 'nikah', ref: rb.ref, who: U.b, label: 'contact', sev: 'auto', status: 'auto', note: 'контакты', fix: 'убери телефон', ctx: { g: 'm', fix_en: 'remove the phone' }, act: 'hold' }]);
  check((await mine2(U.s)).mh === 'ok' && (await mine2(U.s)).listed === true, 'sister approved and listed');
  const mb = await mine2(U.b);
  check(mb.mh === 'hold' && mb.mh_fix === 'убери телефон', `brother: «поправь» with the fix (${mb.mh}, ${mb.mh_fix})`);
  const notes = await q("select kind, en from mh_notices where uid = any($1::uuid[]) order by id", [[U.s, U.b]]);
  check(notes.some((x) => x.kind === 'nikah_ok') && notes.some((x) => x.kind === 'nikah_fix' && /remove the phone/.test(x.en)), 'notices: «одобрена» to her, «поправь» (EN from the model) to him');
  check((await scan()).nikah.every((x) => x.who !== U.s && x.who !== U.b), 'the next scan does not repeat them');

  console.log('3. He fixes it: a new version is checked again; her edit hides her again');
  await new Promise((r) => setTimeout(r, 1100));
  await save(U.b, prof('m', 30, 'Работаю инженером, ищу жену для семьи и дома'));
  check((await mine2(U.b)).mh === 'wait', 'brother after the edit: «на проверке» again');
  sc = await scan();
  const rb2 = sc.nikah.find((x) => x.who === U.b);
  check(rb2 && rb2.fixes === 1, 'scan: his new version, 1 fix before');
  await put([{ src: 'nikah', ref: rb2.ref, who: U.b, label: 'ok', sev: 'auto', status: 'auto', note: 'ok', ctx: {}, act: 'approve' }]);
  const mb2 = await mine2(U.b);
  check(mb2.mh === 'ok', 'brother approved after the fix');
  n = await near(U.b);
  check(n.list.length === 1 && n.list[0].uid === U.s, 'now he sees her in «рядом»');
  check(await like(U.b, U.s) === 'ok', 'and «Интересна» works');
  await new Promise((r) => setTimeout(r, 1100));
  await save(U.s, prof('f', 26, 'Учусь, люблю Коран, мой инстаграм @aisha'));
  check((await mine2(U.s)).mh === 'wait', 'her change of the text sends her to the check again');
  await q("update nikah_profiles set wali = $2 where uid = $1", [U.s, U.w]);
  await q("update nikah_profiles set photo = 'blur' where uid = $1", [U.b]);
  check((await mine2(U.b)).mh === 'ok', 'a change of photo visibility only does not reset the approval');

  console.log('4. Doubt → the owner; «Одобрить» only for the version on the card');
  sc = await scan();
  const rs2 = sc.nikah.find((x) => x.who === U.s);
  const saved = await put([{ src: 'nikah', ref: rs2.ref, who: U.s, label: 'other', sev: 'wait', status: 'wait', note: 'не уверен', propose: 'ok', ctx: { g: 'f' }, act: '' }]);
  const id = saved.items[0].id;
  check((await mine2(U.s)).mh === 'wait', 'waiting for the owner = still «на проверке» for her');
  await new Promise((r) => setTimeout(r, 1100));
  await save(U.s, prof('f', 26, 'Учусь, люблю Коран'));
  check((await decide(id, 'ok')).error === 'changed', 'the owner cannot approve an old version');
  sc = await scan();
  const rs3 = sc.nikah.find((x) => x.who === U.s);
  const s3 = await put([{ src: 'nikah', ref: rs3.ref, who: U.s, label: 'other', sev: 'wait', status: 'wait', note: 'не уверен', propose: 'ok', ctx: { g: 'f' }, act: '' }]);
  check((await decide(s3.items[0].id, 'ok')).ok === true && (await mine2(U.s)).mh === 'ok', 'the owner approves the current version');
  const d = await desk();
  check(d && d.ok >= 3 && d.fix >= 1 && Array.isArray(d.list) && d.list.length >= 4, `«Анкеты» in his room: ok ${d?.ok}, fix ${d?.fix}, list ${d?.list?.length}`);

  console.log('5. Fake → only the owner; profiles shown before are read once; too long → tick');
  await save(U.s2, prof('f', 24, 'Скромная, ищу мужа'));
  sc = await scan();
  const rf = sc.nikah.find((x) => x.who === U.s2);
  const sf = await put([{ src: 'nikah', ref: rf.ref, who: U.s2, label: 'fake', sev: 'wait', status: 'wait', note: 'фото на другой анкете', propose: 'fake', ctx: { g: 'f' }, act: '' }]);
  await decide(sf.items[0].id, 'fake');
  const mf = await mine2(U.s2);
  check(mf.mh === 'fake' && !mf.listed, 'after «Не показывать» she sees «анкета не показывается»');
  // a profile shown before 10.12
  await q("update nikah_profiles set mh_ok = true, mh_rechk = true where uid = $1", [U.s2]);
  await q("update nikah_profiles set open = true, active = true, mh_hold = false where uid = $1", [U.s2]);
  sc = await scan();
  const rr = sc.nikah.find((x) => x.who === U.s2);
  check(rr && rr.rechk && rr.ref.endsWith(':r'), 'an old shown profile is in the scan once, as a re-check');
  await put([{ src: 'nikah', ref: rr.ref, who: U.s2, label: 'ok', sev: 'auto', status: 'auto', note: 'ok', ctx: {}, act: 'rechecked' }]);
  const r2 = await q('select mh_ok, mh_rechk from nikah_profiles where uid = $1', [U.s2]);
  check(r2[0].mh_ok && !r2[0].mh_rechk && !(await scan()).nikah.some((x) => x.who === U.s2), 'read once: stays shown, not in the scan again');
  await q("update nikah_profiles set mh_ok = false, mh_hold = false, active = true, updated = now() - interval '20 minutes' where uid = $1", [U.s2]);
  const t = await tick();
  check(t.stuck >= 1, `tick: ${t.stuck} profile(s) wait longer than 15 minutes`);
  await q("update mh_items set created = now() - interval '25 hours' where id = $1", [s3.items[0].id]);
  await q("update mh_items set status = 'wait' where id = $1", [s3.items[0].id]);
  const t2 = await tick();
  check(t2.slow === 1 && (await tick()).slow === 0, '«чуть дольше обычного» once to a person waiting for the owner > 24 h');
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  await db.end();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
