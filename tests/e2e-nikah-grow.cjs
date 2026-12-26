// «Рост Никаха» in the browser (supabase/nikah-grow.sql): Карина, Ильгиз, a sister at a meeting, a partner, a pair, a circle.
// Run: a base with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-nikah-grow.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/nikah-grow/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5239, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
const DESK = { width: 1280, height: 860 }, PHONE = { width: 390, height: 844 };
(async () => {
  await L.db.connect();
  const { Client } = require('pg'); const mine = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' }); await mine.connect();
  const q = async (s, a) => (await mine.query(s, a)).rows; const one = async (s, a) => Object.values((await q(s, a))[0] ?? { x: null })[0];
  for (const t of ['lm_team', 'nikah_notes', 'nk_goals', 'nk_partners', 'nk_meets', 'nk_stories', 'visits']) await q(`delete from ${t}`); await q('truncate users cascade');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', '{"nikahdesk":"do","safir":"do"}', now(), now() + interval '90 days')`, [K]);
  const user = async (name, g) => { const r = await one('select lm_register($1)', [name]); const email = `${r.uid.slice(0, 8)}@test.dev`, id = L.uidOf(email);
    await q(`insert into auth.users(id, email, email_confirmed_at) values ($1, $2, now()) on conflict do nothing`, [id, email]); await q('update users set gender = $2, auth_id = $3 where uid = $1', [r.uid, g, id]); return { ...r, name, email }; };
  const prof = async (name, g, days = 1) => { const u = await user(name, g); await q(`insert into nikah_profiles(uid, gender, data, about, open, active, self_wali, consent, mh_ok, mh_ok_at) values ($1, $2, $3, 'о себе', true, true, $4, now(), true, now())`, [u.uid, g, JSON.stringify({ name, age: '27', country: 'kz', city: 'Алматы', prayer: 'five' }), g === 'f']);
    await q('update nikah_profiles set created = now() - make_interval(hours => $2) where uid = $1', [u.uid, days * 24]); return u; };
  const A = await prof('Амина', 'f', 0), T = await prof('Тимур', 'm', 0), Z = await prof('Аиша', 'f', 0);
  for (const [n, d] of [['Б1', 0], ['Б2', 8], ['Б3', 9], ['Б4', 15], ['Б5', 16]]) await prof(n, 'm', d);

  await q('truncate circles cascade'); await q(`insert into circles(code, owner) values ('nkgrow01', $1)`, [T.uid]);
  for (const u of [A, T, Z]) await q(`insert into members(code, uid, title, kind, joined) values ('nkgrow01', $1, 'Свои · Друзья семьи', 'custom', now() - interval '9 days')`, [u.uid]);
  await q(`update nikah_profiles set circles = '{nkgrow01}' where uid = $1`, [Z.uid]);  await q('update nikah_profiles set mh_ok = true, mh_hold = false, mh_ok_at = now()');
  await q(`insert into safir_cfg(id) values (1) on conflict do nothing`); await q(`update safir_cfg set cfg = '{"hired":true,"budget":30,"tg_chat":"@living_muslim"}', st = '{"tg":{"ok":true,"title":"Living Muslim","bot":"b"}}'`);
  for (const u of [A, T, Z]) await q(`insert into docs(code, coll, key, data) values ('nkgrow01', 'circle', $1, $2)`, [u.uid, { day: '2026-01-01', done: 1, total: 2, prayers: 1, ontime: 1, updated: new Date().toISOString() }]);

  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)|^\/(en\/)?nikah\/[mp]\//.test(r.url)) r.url = '/app/index.html'; else if (/^\/nikah(\?|$)/.test(r.url)) r.url = '/nikah.html'; });
  const br = await L.chromium.launch();
  const auth = async (pg, email) => {
    const id = L.uidOf(email), now = Math.floor(Date.now() / 1000);
    await q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [id, email]);
    const tok = `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, email]);
  };
  const base = async (label, size) => { const pg = await L.phone(br, label); await pg.setViewportSize(size); await pg.route('**/api/ask', (rt) => rt.fulfill({ contentType: 'application/json', body: '{}' })); pg.setDefaultTimeout(8000); return pg; };
  const open = async (email, size, url) => { const pg = await base(email.slice(0, 6), size); await auth(pg, email); await pg.goto(BASE + url); await pg.locator('.hqx-tabs').first().waitFor(); await wait(700); return pg; };
  const person = async (u) => { const pg = await base(u.name, PHONE); await auth(pg, u.email);
    await pg.addInitScript((c) => { localStorage.setItem('lm.cloud', JSON.stringify(c)); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); }, { uid: u.uid, token: u.token, name: u.name, circles: [] }); return pg; };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the screen (${o})`); };
  const shot = (pg, n) => pg.screenshot({ path: `${OUT}${n}.png`, fullPage: true });
  const seg = (pg, t) => pg.locator('.ngr > .dsk-hello .dsk-seg button', { hasText: t }).click();
  try {
    // ---- Карина: the goal
    const k = await open(K, DESK, '/hq'); await k.locator('.hqx-tabs button', { hasText: 'Рост Никаха' }).click(); await k.locator('.ngr h2').waitFor();
    ok(await k.locator('.hqx-tabs button', { hasText: 'Рост Никаха' }).locator('.dsk-n').count() === 1, 'the red number: there is no goal');
    await k.locator('button', { hasText: 'Поставить цель' }).click(); await k.locator('.ngr-form input').first().fill('10'); await k.locator('.ngr-form select').selectOption('kz'); await k.locator('button', { hasText: 'Сохранить цель' }).click();
    await k.locator('text=2 из 10 новых сестёр').waitFor(); ok(/Казахстан/.test(await k.locator('.dsk-card.gold').first().innerText()), 'the goal with the country');
    ok(/Братьев больше/.test(await k.locator('.ngr').innerText()), 'the balance');

    // ---- partners
    await seg(k, 'Партнёры'); await k.locator('button', { hasText: '+ Партнёр' }).click(); await k.locator('.ngr-form input').nth(0).fill('Амина Садыкова'); ok(await k.locator('.ngr-form input').nth(3).inputValue() === 'amina-sadykova', 'the address of the link by itself');
    await k.locator('.ngr-form input').nth(1).fill('ведёт женский круг'); await k.locator('.ngr-form input').nth(2).fill('Алматы'); await k.locator('.ngr-form button[type=submit]').click(); await k.locator('text=living-muslim.app/nikah?p=amina-sadykova').waitFor();
    await k.locator('.ngr-st button', { hasText: 'помогает' }).click(); await k.locator('.dsk-prow .dsk-tag.g').waitFor(); ok(true, 'a partner, «помогает»');
    await k.locator('button', { hasText: 'Текст для партнёра' }).click(); ok(/nikah\/p\//.test(await k.locator('textarea[aria-label="Текст для партнёра"]').inputValue()), 'the text with both links');
    const key = await one('select key from nk_partners');

    // ---- a visitor by the partner's link
    const v = await base('guest', PHONE); await v.goto(`${BASE}/nikah?p=amina-sadykova`); await wait(800); ok((await v.evaluate(() => localStorage.getItem('lm.nk.src') || '')).startsWith('p:amina-sadykova|'), 'the landing remembers the partner');
    ok(await v.locator('#stories').isHidden(), 'no stories: no block');
    const a = await person(Z); await a.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('lm.nk.src', 'p:amina-sadykova|' + Date.now()); } }); await a.goto(BASE + '/app/?go=nikah'); await a.locator('.nk-app .la-top').waitFor(); await wait(1500);
    ok(await one('select src from nk_src where uid = $1', [Z.uid]) === 'p:amina-sadykova' && !(await a.evaluate(() => localStorage.getItem('lm.nk.src'))), 'the profile keeps its source');
    await v.goto(`${BASE}/nikah/p/${key}`); await v.locator('.nkm-nums').waitFor(); ok(/1\s*заполнили анкету/.test((await v.locator('.nkm-nums').innerText()).replace(/\n/g, ' ')), 'the partner sees one profile'); await shot(v, 'p1-partner'); await wide(v, 'partner');

    // ---- a meeting
    await seg(k, 'Встречи'); await k.locator('button', { hasText: '+ Новая встреча' }).click(); const f = k.locator('.ngr-form');
    await f.locator('input').first().fill('10 вопросов до никаха'); await f.locator('textarea').fill('Что спросить на первой встрече, чтобы не жалеть потом.'); await f.locator('select').first().selectOption('Asia/Almaty');
    const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10); await f.locator('input[type=datetime-local]').fill(`${day}T20:00`); await f.locator('input[type=url]').fill('https://meet.google.com/abc-defg-hij'); await f.locator('button[type=submit]').click();
    await k.locator('.ngr-steps li.now', { hasText: 'Зовём' }).waitFor(); ok(new Date(await one('select at from nk_meets')).toISOString() === `${day}T15:00:00.000Z`, '20:00 in Almaty is 15:00 UTC');
    const code = await one('select code from nk_meets');
    await v.goto(`${BASE}/nikah/m/${code}`); await v.locator('.nkm h2').waitFor(); ok(/по твоему времени/.test(await v.locator('.nkm-at').innerText()) && !/meet\.google/.test(await v.content()), 'the page of the meeting: her own time, no link'); await shot(v, 'm1-guest'); await wide(v, 'meeting');
    await v.locator('button', { hasText: 'Записаться' }).click(); await wait(600); ok(await one('select count(*) from nk_meet_signs') === '0' && (await v.locator('input[type=email]').count()) > 0, 'a guest is asked to sign in');
    const s = await person(A); await s.goto(`${BASE}/nikah/m/${code}`); await s.locator('.nkm textarea').fill('Как рассказать о себе без лишнего?'); await s.locator('button', { hasText: 'Записаться' }).click(); await s.locator('text=Ты записана').waitFor(); await shot(s, 'm2-signed');
    ok(await one('select count(*) from nk_meet_qs') === '1', 'signed up with a question');
    const m = await person(T); await m.goto(`${BASE}/nikah/m/${code}`); await m.locator('button', { hasText: 'Записаться' }).click(); await m.locator('text=Эта встреча только для сестёр').waitFor(); ok(true, 'a brother is refused');
    await q(`update nk_meets set at = now() + interval '30 minutes'`); await s.reload(); await s.locator('button', { hasText: 'Войти в эфир' }).waitFor(); await s.route('https://meet.google.com/**', (r) => r.fulfill({ body: 'live' })); await s.locator('button', { hasText: 'Войти в эфир' }).click(); await s.waitForURL('https://meet.google.com/**'); ok(await one('select count(*) from nk_meet_signs where came is not null') === '1', 'the broadcast opens and she is counted');
    await q(`update nk_meets set at = $1`, [`${day}T15:00:00Z`]);
    await seg(k, 'Цель'); await seg(k, 'Встречи'); await k.locator('text=Как рассказать о себе').waitFor(); await k.locator('button', { hasText: 'Взять в план' }).click(); await k.locator('.dsk-tag', { hasText: 'в плане' }).waitFor(); await shot(k, 'k3-meet'); await wide(k, 'Встречи');
    await k.locator('button', { hasText: 'Пост в соцсети' }).click(); await k.locator('.hq-room.r-safir').waitFor(); await wait(1500);
    await k.locator('.sf-addsheet button', { hasText: 'Везде' }).click(); await k.locator('.sf-addsheet button', { hasText: 'Дальше' }).click(); await wait(500);
    const typed = await k.evaluate(() => [...document.querySelectorAll('textarea')].map((x) => x.value).join('|')); ok(/10 вопросов до никаха/.test(typed) && typed.includes(code), `«Пост в соцсети»: the text and the link are in the new post (${typed.slice(0, 60)})`);
    await shot(k, 'k5-safir'); await k.goto(BASE + '/hq'); await k.locator('.hqx-tabs').first().waitFor();

    // ---- «Ручаюсь» in a circle
    const c = await base('circle', PHONE); await auth(c, T.email); await c.addInitScript((u) => { localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); localStorage.setItem('lm.cloud', JSON.stringify(u)); }, { uid: T.uid, token: T.token, name: T.name, circle: 'nkgrow01', circles: [{ code: 'nkgrow01', title: 'Свои · Друзья семьи', kind: 'custom' }] });
    await c.goto(BASE + '/app/'); await c.locator('nav.nav button', { hasText: 'Круг' }).first().click(); await c.locator('.cf-seg button', { hasText: 'Чаты' }).click(); await c.locator('.wa-row', { hasText: 'Друзья семьи' }).click(); await wait(1500); const later = c.locator('button', { hasText: /^Позже$/ }); if (await later.count()) await later.first().click().catch(() => {});
    if (!await c.locator('.nk-circle').count()) { await c.locator('.wa-head, header').getByText('Ты, Амина, Аиша').click().catch(() => c.getByText('Ты, Амина, Аиша').click()); await wait(700); }
    await c.locator('button', { hasText: 'Ручаюсь за неё' }).click(); await c.locator('text=Ты ручаешься за неё').waitFor(); ok(await one('select count(*) from nikah_vouch where target = $1', [Z.uid]) === '1' && /ручается круг · 1/i.test(await c.locator('.nkm-v').innerText()), '«Ручаюсь» works in a circle'); await c.locator('.nk-circle').screenshot({ path: `${OUT}c1-vouch.png` }); await wide(c, 'circle');

    // ---- a story
    const room = await one('insert into nikah_rooms(m_uid, f_uid) values ($1, $2) returning id', [T.uid, A.uid]); await q(`update nikah_rooms set status = 'done', done_at = now() where id = $1`, [room]);
    const nk = async (pg) => { await pg.goto(BASE + '/app/?go=nikah'); await pg.locator('.nkm-story').waitFor(); await wait(400); };
    await nk(s); await s.locator('.nkm-story textarea').fill('Мы говорили спокойно, вали был рядом с первого дня.'); await shot(s, 's1-ask'); await s.locator('.nkm-story button', { hasText: 'Да, можно' }).click(); await s.locator('text=Ждём второй ответ').waitFor();
    await k.locator('.hqx-tabs button', { hasText: 'Рост Никаха' }).click(); await seg(k, 'Истории'); await k.locator('text=Новая пара сообщила').waitFor(); ok(!/вали был рядом/.test(await k.locator('.ngr').innerText()), 'before two «да» only a line');
    await nk(m); await m.locator('.nkm-story button', { hasText: 'Да, можно' }).click(); await m.locator('text=готовим текст').waitFor();
    await seg(k, 'Цель'); await seg(k, 'Истории'); await k.locator('textarea[aria-label="Текст истории"]').fill('Мы жили в разных городах. Её вали был с нами в чате с первого дня, и это сняло все неловкости. Через три месяца был никах.'); await k.locator('button', { hasText: 'Отправить паре' }).click(); await k.locator('.dsk-tag', { hasText: 'пара читает' }).waitFor(); await shot(k, 'k4-story'); await wide(k, 'Истории');
    await nk(s); await s.locator('.nkm-story button', { hasText: 'Всё верно' }).click(); await s.locator('text=Ждём вторую сторону').waitFor(); await nk(m); await m.locator('.nkm-story button', { hasText: 'Всё верно' }).click(); await m.locator('text=помогает другим').waitFor(); await shot(m, 's2-out');
    await v.goto(`${BASE}/nikah`); await v.locator('#stories blockquote').waitFor(); ok(/разных городах/.test(await v.locator('#stories').innerText()), 'the story is on the site'); await v.locator('#stories').screenshot({ path: `${OUT}s3-landing.png` });
    await nk(s); await s.locator('.nkm-story button', { hasText: 'Убрать историю' }).click(); await wait(700); await v.reload(); await wait(800); ok(await v.locator('#stories').isHidden(), 'taken back: gone from the site'); ok(await one(`select count(*) from lm_desk_tasks where t like 'Пара отозвала%'`) === '1', 'and a task for Карина');

    // ---- the goal with sources; the phone
    await q(`insert into visits(day, vid, page, ref, utm) select (now() at time zone 'utc')::date, 'g' || i, 'nikah', '', 'p:amina-sadykova' from generate_series(1, 9) i`); await q(`insert into visits(day, vid, page, ref, utm) select (now() at time zone 'utc')::date, 't' || i, 'nikah', 't.me', '' from generate_series(1, 14) i`);
    await k.reload(); await k.locator('.hqx-tabs button', { hasText: 'Рост Никаха' }).click(); await k.locator('.ngr-t').waitFor(); ok(/Партнёр: Амина Садыкова, ведёт женский круг/.test(await k.locator('.ngr-t').innerText()) && /Telegram/.test(await k.locator('.ngr-t').innerText()), 'the sources'); await shot(k, 'k1-goal'); await wide(k, 'Цель');
    await k.locator('button', { hasText: 'В задачи' }).click(); await k.locator('text=Задача добавлена').waitFor(); ok(true, 'the hint becomes a task');
    await seg(k, 'Партнёры'); await k.locator('.dsk-prow').first().click(); await wait(300); await shot(k, 'k2-partners'); await k.setViewportSize(PHONE); await wait(300); await wide(k, 'partners on a phone'); await shot(k, 'k6-phone'); for (const t of ['Встречи', 'Цель']) { await seg(k, t); await wait(600); await wide(k, `${t} on a phone`); } await shot(k, 'k7-phone');

    // ---- the owner
    const o = await open(O, DESK, '/hq?v=grow'); await o.locator('.ngr-weeks').waitFor(); const ot = await o.locator('.ngr').innerText();
    ok(/2 \/ 10/.test(ot) && /Что делает Карина/.test(ot) && /Требует внимания/.test(ot), 'the owner sees the overview'); await shot(o, 'o1-view'); await wide(o, 'Обзор');
    await o.locator('button', { hasText: 'Открыть, как видит Карина' }).click(); await o.locator('.ngr-t').waitFor(); ok(true, 'and the page of Карина'); await o.locator('.ngr-back').click();
    await o.locator('button', { hasText: 'Написать: Карина' }).click(); await o.locator('.dsk-chat, .hqx-body').first().waitFor(); ok(await o.locator('.hqx-mate.on').count() === 1, '«Написать» opens the chat');
    await o.locator('.hqx-tabs button', { hasText: 'Журнал' }).click(); await o.locator('.hqx-chip', { hasText: 'Рост Никаха' }).click(); await o.locator('.hqx-log').first().waitFor(); ok(await o.locator('.hqx-log').count() >= 5, 'everything is in the journal');
    await o.setViewportSize(PHONE); await o.goto(BASE + '/hq?v=grow'); await o.locator('.ngr-weeks').waitFor(); await wide(o, 'the overview on a phone'); await shot(o, 'o2-phone');

    const bad = L.errors.filter((e) => !/safir|lm_hq_here|404/i.test(e)); ok(bad.length === 0, `no errors on the pages ${bad.slice(0, 4).join(' | ')}`);
  } catch (e) { console.log('  ✗ stopped:', e.message.slice(0, 700)); fails++; for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}zz-${p.label}.png` }).catch(() => {}); console.log(L.errors.slice(0, 6)); }
  await br.close(); srv.close(); await L.db.end(); await mine.end(); console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
