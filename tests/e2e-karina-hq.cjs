// «Штаб» of a person of the team (supabase/karina-hq.sql, components/Desk.tsx): Карина works, Ильгиз answers.
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-karina-hq.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/karina-hq/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5231, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
(async () => {
  await L.db.connect(); const q = L.q;
  await q('delete from lm_team'); await q('delete from safir_items'); await q(`delete from mh_items`); await q('truncate users cascade');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', '{"safir":"do"}', now(), now() + interval '90 days')`, [K]);
  await q(`update safir_cfg set cfg = '{"hired":true,"budget":30}', st = '{"tg":{"ok":true,"title":"Living Muslim"}}', tok = '{"ig":{"token":"SECRETTOK","name":"living.muslim"}}'`);
  const noon = `((now() at time zone 'Europe/Amsterdam')::date + time '%') at time zone 'Europe/Amsterdam'`;
  await q(`insert into safir_items(kind, plats, topic, status, at, script) values
    ('tg', '{tg,ig}', 'Вали: зачем он нужен', 'script', ${noon.replace('%', '23:30')}, '{"title":"Вали: зачем он нужен","text":"Он не «разрешение», а защита.","caption":"Он не «разрешение», а защита."}'),
    ('tg', '{tg}', 'Дуа утра', 'out', ${noon.replace('%', '00:10')}, '{"title":"Дуа утра","text":"x"}')`);
  await q(`insert into users(uid, name, token_hash) select gen_random_uuid(), 'Амина', 'x'`).catch(async () => { await q(`select lm_register('Амина')`); });
  const who = (await q('select uid from users limit 1'))[0].uid;
  await q(`insert into nikah_profiles(uid, gender, data, active) values ($1, 'f', '{"age":"27"}', true)`, [who]);
  const ver = (await q('select _lm_nk_ver(p) v from nikah_profiles p'))[0].v;
  await q(`insert into mh_items(src, ref, who, label, note, propose, fix, ctx) values ('nikah', $1, $2, 'photo', 'На фото двое людей, по правилам нужен один. Советую вернуть на правку.', 'fix', 'Поставь фото, где ты одна.', '{"name":"Амина","t":"Ищу спокойного мужа, меня зовут Амина.","g":"f","data":{"age":27,"country":"Германия"}}')`, [ver, who]);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; }); const br = await L.chromium.launch(); const pings = [];
  const open = async (email, size, url) => {
    const pg = await L.phone(br, email.slice(0, 6)); await pg.setViewportSize(size);
    const id = L.uidOf(email); const now = Math.floor(Date.now() / 1000);
    await q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [id, email]);
    const tok = `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, email]);
    await pg.route('**/api/ask', (rt) => { const b = JSON.parse(rt.request().postData() || '{}'); if (b.op === 'desk') pings.push([email, b.id]); return rt.fulfill({ contentType: 'application/json', body: b.op === 'agent' ? '{"say":"Сейчас ждёт одна анкета."}' : '{}' }); });
    pg.setDefaultTimeout(8000); await pg.goto(BASE + url); await pg.locator('.hqx-tabs, .hqx-gate').first().waitFor(); await wait(900); return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the screen (${o})`); };
  const shot = (pg, n) => pg.screenshot({ path: `${OUT}${n}.png` });
  const DESK = { width: 1360, height: 860 }, PHONE = { width: 390, height: 844 };
  try {
    const k = await open(K, DESK, '/hq'); const nav = (t) => k.locator('.hqx-tabs button', { hasText: new RegExp('^\\s*' + t) }).click();
    const tabs = (await k.locator('.hqx-tabs button').allInnerTexts()).map((x) => x.trim());
    ok(JSON.stringify(tabs) === JSON.stringify(['Мой день', 'Соцсети', 'Ильгиз', 'Идеи', 'Мой журнал', 'Настройки']), `her tabs, Никах is off: ${tabs}`);
    ok(await k.locator('text=Вали: зачем он нужен').count() === 1 && await k.locator('text=Дуа утра').count() === 1, 'the posts of today');
    await shot(k, '1-day'); await wide(k, 'Мой день');
    await nav('Соцсети'); await k.locator('.sf-room').waitFor();
    const sf = (await k.locator('.sf-room > .hk-tabs button').allInnerTexts()).map((x) => x.replace(/ ·.*/, '').trim());
    ok(JSON.stringify(sf) === JSON.stringify(['План', 'Публикации', '💬 Комментарии', '📊 Статистика', '✦ Сценарист', '📱 Экраны', '👥 Группы', 'Спросить', 'Комната']), `all the tabs of Сафир: ${sf}`);
    await wait(500); await shot(k, '2-safir'); await wide(k, 'Соцсети');
    for (const t of ['План', 'Сценарист', 'Экраны', 'Группы', 'Спросить', 'Комната']) { await k.locator('.sf-room > .hk-tabs button', { hasText: t }).click(); await wait(500); ok((await k.locator('.sf-room').innerText()).length > 120, `«${t}» opens`); }
    const pl = k.locator('.sf-seen'); await shot(k, '2b-places');
    ok(await pl.locator('.sf-place').count() === 5 && await pl.locator('button, input').count() === 0 && !/Подключить|Отключить/.test(await k.locator('.sf-room').innerText()) && await k.locator('.sf-room input[type=password]').count() === 0, 'Комната: she sees the networks, nothing to connect or type');
    await k.locator('button', { hasText: 'Спросить Ильгиза' }).click();
    await k.locator('.dsk-askf select').selectOption({ index: 1 }); await k.locator('.dsk-askf textarea').fill('Можно запустить рекламу поста за 20 €?'); await k.locator('.dsk-askf .n').click();
    await k.locator('text=Вопрос у Ильгиза').waitFor(); ok(true, 'a question about a post');
    // she publishes
    await k.locator('.sf-room > .hk-tabs button', { hasText: 'Публикации' }).click(); await wait(300);
    await nav('Мой день'); await k.locator('button', { hasText: '+ Новый пост' }).click(); await wait(1200);
    ok(await k.locator('.sf-addsheet').count() === 1, '«+ Новый пост» opens the window of a post'); await shot(k, '3-new');
    const it = (await q(`select id from safir_items where topic like 'Вали%'`))[0].id;
    await nav('Мой день'); await nav('Соцсети'); await wait(700);
    ok(await k.locator('.sf-addsheet').count() === 0, 'only once');
    const row = k.locator('.sfp-list, .sfp-cal').locator('text=Вали: зачем он нужен').first(); await row.click(); await wait(500);
    const go = k.locator('button', { hasText: /^Запланировать ·/ }).first();
    ok(await go.count() > 0, 'the button «Запланировать» is there'); if (await go.count()) { await go.click(); await wait(900); }
    ok((await q('select status from safir_items where id = $1', [it]))[0].status === 'sched', 'she put the post in the queue herself');

    // the owner
    const o = await open(O, DESK, '/hq?v=people&chat=1');
    ok(await o.locator('.dsk-chat', { hasText: 'Можно запустить рекламу' }).count() === 1, 'the push opens her room'); await wait(800);
    ok(await o.locator('.dsk-row.log', { hasText: 'публикация:' }).count() >= 1, 'what she did today');
    ok((await o.locator('.dsk-2.chat .dsk-col h3').allInnerTexts()).map((t) => t.split('\n')[0].replace(/ставите.*/, '').trim()).join() === 'Задачи,За неделю,Сделано сегодня', 'on the right: the tasks, the week, then the day');
    await shot(o, '4-owner'); await wide(o, 'Карина у Ильгиза');
    await o.locator('.dsk-in textarea').fill('Сделай, пожалуйста, два поста про Никах для сестёр.'); await o.locator('.dsk-in button', { hasText: '+ Задача' }).click(); await wait(700);
    ok(await o.locator('.dsk-row label', { hasText: 'два поста' }).count() === 1, 'a message became a task');
    // she stands in his menu under «Команда» and lights up when she writes
    const mate = o.locator('.hqx-tabs .hqx-mate', { hasText: 'Карина' });
    const menu = (await o.locator('.hqx-tabs button').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    ok(menu.findIndex((x) => /Карина/.test(x)) === menu.indexOf('Команда') + 1, `Карина is right under «Команда»: ${menu}`);
    ok(/\bon\b/.test(await mate.getAttribute('class')) && await mate.locator('.dsk-n').count() === 0, 'her room is open: lit, no number');
    await o.locator('.hqx-tabs button', { hasText: 'Журнал' }).click(); await wait(500);
    await q(`insert into lm_desk_msgs(member, own, body) values ($1, false, 'Салам!'), ($1, false, 'Пост готов')`, [K]);
    await mate.locator('.dsk-n', { hasText: '2' }).waitFor({ timeout: 25000 }); ok(true, 'two new messages show by themselves'); await shot(o, '4b-menu');
    await mate.click(); await o.locator('.dsk-chat', { hasText: 'Пост готов' }).waitFor(); await wait(900);
    await o.locator('.hqx-tabs button', { hasText: 'Команда' }).click(); await wait(900);
    ok(await o.locator('.hqx-person').count() === 2 && await mate.locator('.dsk-n').count() === 0, '«Команда» is the list again, the number is gone');
    await mate.click(); await o.locator('.dsk-seg').waitFor();
    await o.locator('.dsk-seg button', { hasText: 'Доступ' }).click(); await wait(300); await shot(o, '5-access');
    await o.locator('button', { hasText: 'Изменить права' }).click();
    ok(await o.locator('.hqx-prow', { hasText: 'Соцсети (кабинет' }).locator('.hqx-tri button').count() === 2, 'the room of Сафир: whole or nothing');
    await o.locator('.hqx-prow', { hasText: 'Никах с Мухтасибом' }).locator('button', { hasText: 'Делает' }).click(); await o.locator('.hqx-sheet .hqx-btn').click(); await wait(800);
    const m = (await q('select role, perms from lm_team where email = $1', [K]))[0]; ok(m.role === 'smm' && m.perms.nikahdesk === 'do' && m.perms.safir === 'do', 'Никах is on, the role stays');
    await o.locator('.hqx-tabs button', { hasText: 'Помощники' }).click(); await o.locator('.dsk-inask').waitFor({ timeout: 8000 });
    await shot(o, '6-decide'); ok(true, 'the question is in «Решить»');
    await o.locator('.dsk-inask button', { hasText: 'Да' }).first().click(); await wait(1200);
    ok(await o.locator('.dsk-inask').count() === 0, 'answered, gone from «Решить»');
    ok(pings.filter(([e]) => e === K).length === 1 && pings.filter(([e]) => e === O).length === 2, `pushes asked: ${pings.length}`);

    // her phone
    const p = await open(K, PHONE, '/hq'); const pn = (t) => p.locator('.hqx-tabs button', { hasText: new RegExp('^\\s*' + t) }).click();
    ok(await p.locator('.dsk-card.gold', { hasText: 'Ильгиз ответил' }).count() === 1, 'the answer on «Мой день»'); await wait(500); await shot(p, '7-phone-day'); await wide(p, 'телефон, Мой день');
    await pn('Никах'); await p.locator('.dsk-nk').waitFor(); const body = await p.locator('body').innerText();
    ok(!body.includes('Амина') && body.includes('Германия'), 'a profile without the name'); await shot(p, '8-phone-nikah'); await wide(p, 'телефон, Никах');
    await p.locator('.dsk-btn', { hasText: 'На правку' }).click(); await p.locator('button', { hasText: 'Отправить на правку' }).click(); await wait(900);
    ok((await q('select decision from mh_items'))[0].decision === 'fix', 'she returned the profile');
    await pn('Ильгиз'); await wait(900); ok(await p.locator('.dsk-ans', { hasText: 'Да' }).count() === 1, 'the answer in the chat'); await shot(p, '9-phone-chat'); await wide(p, 'телефон, чат');
    await p.locator('.dsk-row input[type=checkbox]').first().click(); await wait(900); ok((await q('select count(*)::int n from lm_desk_tasks where done is not null'))[0].n === 1, 'the task is done');
    await pn('Соцсети'); await wait(1200); await wide(p, 'телефон, Соцсети'); await shot(p, '10-phone-safir');
    await pn('Мой журнал'); await wait(600); ok(await p.locator('.hqx-log', { hasText: 'публикация' }).count() >= 1, 'her journal'); await wide(p, 'телефон, журнал');
    await q(`insert into lm_desk_msgs(member, own, body) values ($1, false, 'Ещё вопрос')`, [K]);
    const op = await open(O, PHONE, '/hq?v=people');
    ok(await op.locator('.hqx-sum:visible').count() === 1, 'phone: the number is on «Команда» too'); await wide(op, 'телефон, Команда'); await shot(op, '11a-phone-team'); await op.locator('.hqx-person', { hasText: 'Карина' }).click(); await wait(1200); await wide(op, 'телефон, у Ильгиза'); await shot(op, '11-phone-owner');
    // the switch
    await q('update lm_team set active = false where email = $1', [K]); await p.reload(); await wait(1200);
    ok(await p.locator('text=Нет доступа').count() === 1, 'switched off: closed');
    ok(!JSON.stringify(L.log).includes('SECRETTOK'), 'no token of a network in the browser');
    const errs = L.errors.filter((e) => !/no function|does not exist/.test(e)); ok(!errs.length, `no errors ${errs.slice(0, 4).join(' | ')}`);
  } catch (e) { console.error(e.message.slice(0, 600), L.errors.slice(0, 5)); fails++; } finally {
    await br.close(); await wait(300);
    await q('delete from lm_desk_msgs'); srv.close(); await L.db.end();
  }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
