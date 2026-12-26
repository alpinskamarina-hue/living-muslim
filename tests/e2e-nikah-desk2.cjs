// «Никах: Карина работает с Мухтасибом, Ильгиз наблюдает, Юсуф и Марьям сообщают о парах» (supabase/nikah-desk2.sql).
// Run: a base with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-nikah-desk2.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/nikah-desk2/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5237, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
const DESK = { width: 1360, height: 900 }, PHONE = { width: 390, height: 844 };
(async () => {
  await L.db.connect();
  // own connection: the pages call the base at the same time through L.db, inside a transaction with another role
  const { Client } = require('pg'); const mine = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' }); await mine.connect();
  const q = async (s, a) => (await mine.query(s, a)).rows; const one = async (s, a) => Object.values((await q(s, a))[0])[0];
  for (const t of ['lm_team', 'mh_items', 'nk_quests', 'nikah_notes']) await q(`delete from ${t}`); await q('truncate users cascade');
  await q("insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'");
  await q(`update mh_cfg set cfg = '{"hired":true}' where id = 1`);
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', '{"nikahdesk":"do"}', now(), now() + interval '90 days')`, [K]);
  const sis = { age: '27', country: 'de', city: 'Берлин', prayer: 'five', madhab: 'hanafi', kids: 'want', wWork: 'discuss', wPoly: 'no', have: 'none', wChild: 'yes', move: 'yes', wAgeFrom: '28', wAgeTo: '40', wDist: 'world', wValues: 'prayer,kind', traits: 'calm', work: 'учительница', marital: 'never', quran: 'read' };
  const bro = { ...sis, age: '34', country: 'nl', city: 'Утрехт', wPoly: 'first', wAgeFrom: '22', wAgeTo: '32', work: 'инженер' };
  const PIC = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><defs><filter id="b"><feGaussianBlur stdDeviation="9"/></filter></defs><rect width="96" height="96" fill="#b9a68c"/><g filter="url(#b)"><circle cx="48" cy="40" r="22" fill="#7a5a45"/><rect x="14" y="62" width="68" height="40" rx="18" fill="#3e5f5a"/></g></svg>').toString('base64');
  const prof = async (name, g, data, days, x = {}) => {
    const r = await one('select lm_register($1)', [name]);
    await q('update users set gender = $2 where uid = $1', [r.uid, g]);
    await q(`insert into nikah_profiles(uid, gender, data, about, open, active, self_wali, wali, wali_ok, lat, lng, consent, photo, pic, pic_blur) values ($1, $2, $3, $4, true, true, $5, $6, false, 52, 5, now(), $7, $8, $8)`,
      [r.uid, g, JSON.stringify({ name, ...data }), x.about ?? 'Люблю тихие вечера с книгой и учить детей.', g === 'f' && !x.wali, x.wali ?? null, x.photo ?? 'none', x.photo ? PIC : null]);
    await q(`update nikah_profiles set mh_ok = $2, mh_ok_at = now() - make_interval(days => $3), updated = now() - make_interval(days => $3), created = now() - make_interval(days => $3) where uid = $1`, [r.uid, x.ok ?? true, days]);
    if (x.team !== false) await q('insert into nk_prefs(uid, team_ok) values ($1, now())', [r.uid]);
    return { ...r, name, no: await one('select no from nk_nums where uid = $1', [r.uid]) };
  };
  const wali = await one(`select lm_register('Ибрагим')`);
  const A = await prof('Амина', 'f', sis, 5, { photo: 'blur' });
  const T = await prof('Тимур', 'm', bro, 6);
  const W = await prof('Лейла', 'f', { ...sis, age: '31', country: 'ru', city: 'Казань', wAgeFrom: '50', wAgeTo: '60' }, 4, { wali: wali.uid, photo: 'blur' });
  const F = await prof('Юсуп', 'm', { ...bro, age: '29', country: 'tr', city: 'Стамбул', wAgeFrom: '18', wAgeTo: '20' }, 3, { ok: false, team: false });
  const ver = (u) => one('select _lm_nk_ver(p) from nikah_profiles p where uid = $1', [u.uid]);
  await q('update nikah_profiles set mh_hold = true where uid = $1', [F.uid]);
  await q(`insert into mh_items(src, ref, who, label, sev, status, did, note, fix, created) values ('nikah', $1, $2, 'contact', 'auto', 'auto', 'held', 'Телефон в тексте', 'Убери телефон из текста.', now() - interval '3 days')`, [await ver(F), F.uid]);
  const N = await prof('Сара', 'f', { ...sis, age: '24', country: 'fr', city: 'Лион', wAgeFrom: '60' }, 0, { ok: false });
  await q(`insert into mh_items(src, ref, who, label, sev, status, note, propose, fix, ctx) values ('nikah', $1, $2, 'photo', 'wait', 'wait', 'На фото двое людей, по правилам нужен один.', 'fix', 'Поставь фото, где ты одна.', $3)`, [await ver(N), N.uid, JSON.stringify({ g: 'f', who: 'desk', t: 'Люблю тихие вечера', data: { age: '24', country: 'fr' }, checks: [{ ok: 'no', t: 'На фото один человек' }, { ok: 'yes', t: 'Контактов в тексте нет' }] })]);
  await q(`create or replace function public._lm_nk_awake(u uuid) returns boolean language sql as $$ select true $$`);
  ok(Number(await one('select _lm_nk_find()')) === 1, 'Мухтасиб found one pair');

  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch();
  const auth = async (pg, email) => {
    const id = L.uidOf(email); const now = Math.floor(Date.now() / 1000);
    await q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [id, email]);
    const tok = `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, email]);
    await pg.route('**/api/ask', (rt) => rt.fulfill({ contentType: 'application/json', body: '{}' }));
    pg.setDefaultTimeout(8000);
  };
  const open = async (email, size, url) => { const pg = await L.phone(br, email.slice(0, 6)); await pg.setViewportSize(size); await auth(pg, email); await pg.goto(BASE + url); await pg.locator('.hqx-tabs, .hqx-gate').first().waitFor(); await wait(900); return pg; };
  const person = async (u) => {
    const pg = await L.phone(br, u.name || 'wali'); await auth(pg, `${u.uid.slice(0, 8)}@test.dev`);
    await pg.addInitScript((c) => { localStorage.setItem('lm.cloud', JSON.stringify(c)); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); }, { uid: u.uid, token: u.token, name: u.name || 'Ибрагим', circles: [] });
    return pg;
  };
  const nikah = async (pg) => { await pg.goto(BASE + '/app/?go=nikah'); await pg.locator('.nk-app .la-top').waitFor(); await wait(1500); for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = pg.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); } };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the screen (${o})`); };
  const shot = (pg, n, full = false) => pg.screenshot({ path: `${OUT}${n}.png`, fullPage: full });
  try {
    // Карина
    const k = await open(K, DESK, '/hq?v=nikah');
    await k.locator('.dsk-seg button', { hasText: 'Анкеты' }).waitFor(); ok(await k.locator('text=Анкета № ').count() === 1, 'the push opens «Никах», the case is there');
    ok(await k.locator('.dsk-prow').count() === 2, 'two reminders are ready: the wali, the fix'); await shot(k, 'k1-day'); await wide(k, 'Сегодня');
    await k.locator('button', { hasText: 'Открыть анкету' }).click(); await k.locator('.dsk-prof').waitFor(); await wait(400);
    ok(await k.locator('.dsk-prof', { hasText: 'Нужно решение' }).count() === 1 && await k.locator('.dsk-chk .y', { hasText: 'один человек' }).count() === 1, 'the case opens as a whole profile'); await shot(k, 'k2-case');
    await k.locator('.dsk-prof button', { hasText: 'На правку' }).click(); await k.locator('.dsk-prof button', { hasText: 'Отправить на правку' }).click(); await wait(700);
    ok(await one('select mh_hold from nikah_profiles where uid = $1', [N.uid]) === true, 'returned for a fix from the profile');
    await k.locator('button', { hasText: 'К списку' }).click(); await k.locator('.dsk-prow').first().waitFor();
    ok(await k.locator('.dsk-prow').count() === 5, 'all five profiles'); await shot(k, 'k3-list');
    await k.locator('.dsk-seg button', { hasText: 'Застряли' }).click(); ok(await k.locator('.dsk-prow').count() === 2, '«Застряли»');
    await k.locator('.dsk-prow', { hasText: 'Казань' }).click(); await k.locator('.dsk-prof').waitFor(); await wait(400);
    const t = await k.locator('.dsk-prof').innerText();
    ok(/учительница/.test(t) && /ханафи/.test(t) && /30|50–60/.test(t) && !/Лейла|Ибрагим/.test(t), 'her profile in words, no name, no wali'); await shot(k, 'k4-profile'); await wide(k, 'Анкета');
    await k.locator('button', { hasText: 'Изменить' }).click(); await k.locator('textarea[aria-label="Текст напоминания"]').fill('Ассаляму алейкум! Отправь ссылку вали ещё раз, мы поможем.'); await k.locator('.dsk-prof button', { hasText: 'Отправить' }).first().click();
    await k.locator('text=Отправлено. Человек увидит').waitFor(); ok(/мы поможем/.test(await one(`select ru from mh_notices where uid = $1 and kind = 'nikah_help'`, [W.uid])), 'her own words went');
    await k.locator('button', { hasText: 'К списку' }).click(); await k.locator('.dsk-prow', { hasText: 'Турция' }).click(); await k.locator('text=Анкета закрыта').waitFor();
    ok(!/инженер|Стамбул/.test(await k.locator('.dsk-prof').innerText()), 'without the consent of the person the profile is closed'); await shot(k, 'k5-lock');
    await k.setViewportSize(PHONE); await wait(300); await wide(k, 'the phone');

    // Марьям tells the sister
    const s = await person(A); await nikah(s);
    await s.locator('.nk-pair').waitFor(); const ps = await s.locator('.nk-pair').innerText();
    ok(/МАРЬЯМ/i.test(ps) && /из/.test(ps) && /Он ещё не знает/.test(ps), 'Марьям: there is a fitting profile'); await shot(s, 's1-pair'); await wide(s, 'Сегодня of the sister');
    const b = await person(T); await nikah(b); ok(await b.locator('.nk-pair').count() === 0, 'the brother sees nothing yet');
    await s.locator('button', { hasText: 'Посмотреть анкету' }).click(); await wait(1200); await shot(s, 's2-profile');
    await s.locator('button', { hasText: 'Интересен' }).first().click(); await wait(1200);
    ok(await one('select st from nk_pairs') === 'liked', 'she pressed «Интересен»');
    await nikah(b); await b.locator('.nk-pair').waitFor(); ok(/ЮСУФ/i.test(await b.locator('.nk-pair').innerText()), 'now Юсуф tells the brother'); await shot(b, 'b1-pair');

    // a question
    await nikah(s); await s.locator('button', { hasText: 'Задать вопрос' }).click(); await s.locator('.nk-qs textarea').fill('Как позвать вали, если он не в приложении?'); await s.locator('.nk-qs button', { hasText: 'Отправить' }).click();
    await s.locator('text=Вопрос получен').waitFor(); ok(true, 'the question is sent');
    const qid = await one('select id from nk_quests');
    await q(`select lm_nk_quest_put('S', $1)`, [JSON.stringify([{ id: qid, kind: 'app', draft: 'Отправь ему ссылку: Никах, «Мой никах», «Вали».', note: 'как пригласить вали', send: false }])]);
    await k.setViewportSize(DESK); await k.goto(BASE + '/hq?v=nikah'); await k.locator('.dsk-seg button', { hasText: 'Вопросы' }).click(); await k.locator('textarea[aria-label="Ответ"]').waitFor(); await shot(k, 'k6-quests');
    await k.locator('button', { hasText: 'Отправить ответ' }).click(); await k.locator('text=Вопросов без ответа нет').waitFor();
    await nikah(s); await s.locator('.nk-qa .a', { hasText: 'Отправь ему ссылку' }).waitFor(); await s.locator('.nk-qs').scrollIntoViewIfNeeded(); await shot(s, 's3-answer');
    await s.locator('.la-nav button', { hasText: 'Мой никах' }).click(); await s.locator('text=Подсказывать подходящие анкеты').waitFor();
    await s.locator('.nk-tog', { hasText: 'Помощь команды' }).scrollIntoViewIfNeeded(); await shot(s, 's4-my');
    await s.locator('.nk-tog', { hasText: 'Помощь команды' }).locator('input').click(); await wait(600);
    ok(await one('select team_ok is null from nk_prefs where uid = $1', [A.uid]) === true, 'she takes the consent back');
    await nikah(b); ok(await b.locator('.nk-ask', { hasText: 'из-за пределов ЕС' }).count() === 0, 'who agreed is not asked again');
    const u = await person(F); await nikah(u); await u.locator('.nk-ask', { hasText: 'из-за пределов ЕС' }).waitFor(); await u.locator('.nk-ask').scrollIntoViewIfNeeded(); await shot(u, 'u1-consent');
    await u.locator('.nk-ask button', { hasText: 'Согласен' }).click(); await wait(600); ok(await one('select team_ok is not null from nk_prefs where uid = $1', [F.uid]) === true, 'the consent of who has a profile');

    // the owner watches
    const o = await open(O, DESK, '/hq'); await o.goto(BASE + '/app/?go=muhtasib_nk'); await o.locator('.mh-nk-tabs button', { hasText: 'Отчёт' }).waitFor(); await o.locator('.dsk-prow').first().waitFor();
    ok(await o.locator('.dsk-prow').count() === 5, 'the owner has the same list'); await shot(o, 'o1-list');
    await o.locator('.dsk-prow', { hasText: 'Берлин' }).click(); await o.locator('.dsk-prof dl').waitFor(); ok(await o.locator('button', { hasText: 'Спросить Ильгиза' }).count() === 0, 'and opens a profile');
    await o.locator('.mh-nk-tabs button', { hasText: 'Отчёт' }).click(); await o.locator('.dsk-fun').first().waitFor(); await shot(o, 'o2-report', true); await wide(o, 'Отчёт');
    ok(/Карина \d+/.test(await o.locator('.dsk', { hasText: 'Открывали анкет' }).last().innerText()), 'how many she opened');
    await o.locator('button', { hasText: 'Отдать: Карина' }).click(); await o.locator('text=Задача у Карина').waitFor(); ok(Number(await one('select count(*) from lm_desk_tasks')) >= 1, 'a task for her');
    await o.locator('.dsk-row button', { hasText: 'Отменить' }).first().click(); await wait(900); ok(await one('select mh_hold from nikah_profiles where uid = $1', [N.uid]) === false, 'he cancelled her decision');
    await o.locator('.mh-nk-tabs button', { hasText: 'Правила' }).click(); const rule = o.locator('.hq-rule', { hasText: 'Напоминание застрявшему' }); await rule.locator('button', { hasText: 'Сам' }).click(); await wait(700);
    ok(await one(`select cfg#>>'{nk_who,remind}' from mh_cfg`) === 'self' && await rule.locator('button[aria-pressed=true]').innerText() === 'Сам', '«Сам / С командой / Ко мне» is kept'); await rule.scrollIntoViewIfNeeded(); await shot(o, 'o3-rules');
    await o.setViewportSize(PHONE); await wait(300); await wide(o, 'the rules on a phone'); await shot(o, 'o4-phone');
    const bad = L.errors.filter((e) => !/safir|lm_hq_here|404/i.test(e)); ok(bad.length === 0, `no errors on the pages ${bad.slice(0, 3).join(' | ')}`);
  } catch (e) { console.log('  ✗ stopped:', e.message.slice(0, 500)); fails++; for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}zz-${p.label}.png` }).catch(() => {}); }
  await br.close(); srv.close(); await L.db.end(); await mine.end(); console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
