// Threads in «Штаб» → Сафир (26.12.2026, supabase/safir-threads.sql): the tab of a post, its own text and topic, the
// summary, the room with «Подключить Threads»; the secret and the token never reach the page.
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-safir-threads.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/safir-threads/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5233, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev'; // the room is the same for both; «Штаб» opens it without the app around
(async () => {
  await L.db.connect(); const q = L.q;
  await q('delete from lm_team'); await q('delete from safir_items'); await q('truncate users cascade');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at, until) values ($1, 'Карина', 'smm', '{"safir":"do"}', now(), now() + interval '90 days')`, [K]);
  await q(`update safir_cfg set cfg = '{"hired":true,"budget":30,"tg_chat":"@living_muslim","apps":{"th":{"id":"258","secret":"APPSECRET"}}}', st = '{"tg":{"ok":true,"title":"Living Muslim","bot":"b"}}',
    tok = jsonb_build_object('ig', '{"token":"SECRETTOK","name":"livingmuslimapp"}'::jsonb, 'fb', '{"token":"SECRETTOK","name":"Living Muslim","page":"1"}'::jsonb, 'th', jsonb_build_object('token', 'SECRETTOK', 'name', 'livingmuslimapp', 'user', '9', 'exp', now() + interval '50 days'))`);
  const noon = `((now() at time zone 'Europe/Amsterdam')::date + time '%') at time zone 'Europe/Amsterdam'`;
  const img = 'https://blob.test/a.jpg';
  const text = 'Почему утро решает день\n\nПророк ﷺ просил благословения для утра своей общины. Встань на 10 минут раньше и начни с Корана.\n\nЧто сделать сегодня: прочитай одну страницу после Фаджра.\n\n👉 Открыть Коран: living-muslim.app/quran';
  await q(`insert into safir_items(kind, plats, topic, status, at, link, script, media, pub) values
    ('tg', '{tg,ig,fb,th}', 'Почему утро решает день', 'script', ${noon.replace('%', '23:40')}, '/quran', $1, $2, '{}'),
    ('tg', '{tg,th}', 'Вечерние азкары', 'out', ${noon.replace('%', '00:10')}, '/azkar', '{"text":"Азкары"}', '{}', '{"tg":{"id":"1","at":"2026-12-26T07:30:00Z"},"th":{"id":"5","url":"https://www.threads.com/@livingmuslimapp/post/A","at":"2026-12-26T07:31:00Z","stats":{"views":412,"likes":23,"comments":4}}}')`,
  [JSON.stringify({ text, tags: ['ислам'], net: { fb: { text: 'FB', tags: [] }, th: { text: 'Самые спокойные мои дни начинаются не с телефона, а с одной страницы Корана.\n\nПопробуй завтра после Фаджра: 10 минут, без спешки. А что помогает тебе утром?', tag: 'Ислам' } } }), JSON.stringify({ img })]);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch();
  try {
    const pg = await L.phone(br, 'karina');
    const id = L.uidOf(K); const now = Math.floor(Date.now() / 1000);
    await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [id, K]);
    const tok = `h.${b64({ sub: id, email: K, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, K]);
    const pic = await require('sharp')({ create: { width: 800, height: 1000, channels: 3, background: '#2f6f57' } }).jpeg().toBuffer();
    await pg.context().route(/blob\.test/, (rt) => rt.fulfill({ contentType: 'image/jpeg', body: pic }));
    const ops = [];
    await pg.route('**/api/ask', (rt) => { const b = JSON.parse(rt.request().postData() || '{}'); if (b.op === 'safir') ops.push(b); return rt.fulfill({ contentType: 'application/json', body: b.act === 'auth' ? `{"url":"${BASE}/auth-page"}` : '{"ok":true}' }); });
    let state = ''; pg.on('response', async (r) => { if (/lm_safir_state/.test(r.url())) state += await r.text().catch(() => ''); });
    pg.setDefaultTimeout(8000);
    await pg.goto(`${BASE}/hq`); await pg.locator('.hqx-tabs button', { hasText: 'Соцсети' }).click(); await pg.locator('.sf-room').waitFor(); await wait(900);
    const tab = (t) => pg.locator('.sf-room > .hk-tabs button', { hasText: t }).click();
    const wide = async (n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the phone (${o})`); };
    await tab('Публикации'); await wait(500);
    await pg.locator('text=Почему утро решает день').first().click(); await pg.locator('.sfp-tabs').first().waitFor(); await wait(400);
    const names = await pg.locator('.sfp-tabs').first().locator('button').allInnerTexts();
    ok(names.some((x) => /Threads/.test(x)), `the tab is there: ${names.map((x) => x.replace(/\s+/g, ' ')).join(' | ')}`);
    const tops = await pg.locator('.sfp-tabs').first().locator('button').evaluateAll((b) => [...new Set(b.map((x) => Math.round(x.getBoundingClientRect().top)))]);
    ok(tops.length === 1, `the tabs stand in one line (${tops.length})`);
    await pg.locator('.sfp-tabs').first().locator('button', { hasText: 'Все' }).click(); await wait(300);
    ok((await pg.locator('.sfp-sum', { hasText: 'Threads' }).count()) === 1, '«Все»: the line of Threads');
    await wide('«Все»'); await pg.screenshot({ path: `${OUT}1-all.png` });
    await pg.locator('.sfp-tabs button', { hasText: 'Threads' }).first().click(); await wait(400);
    const look = await pg.locator('.sfp-thr').innerText();
    ok(/Самые спокойные/.test(look) && /› Ислам/.test(look) && /living-muslim\.app\/quran\?src=s/.test(look), 'the look: his text, the topic, the link');
    ok((await pg.locator('.sfp-chk').innerText()).includes('всё по стандартам Threads'), 'the checks are green');
    await wide('Threads'); await pg.locator('.sfp-tabs').first().scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${OUT}2-threads.png` });
    await pg.locator('.sfp-net button', { hasText: 'Переписать' }).click(); await wait(500);
    ok(ops.some((b) => b.act === 'fit' && b.net === 'th'), '«Переписать для Threads» asks the server');
    await pg.locator('.sfp-net button', { hasText: 'Править' }).click(); await wait(300);
    await pg.locator('.sfp-edit textarea').fill('Новый текст 🌙 '.repeat(50));
    ok(/лишнее обрежется/.test(await pg.locator('.sfp-thn').innerText()), 'too long: it says so');
    await pg.locator('.sfp-edit textarea').fill('Новый короткий текст 🌙'); await pg.locator('.sfp-tags input').fill('#Коран'); await pg.screenshot({ path: `${OUT}3-edit.png` });
    await pg.locator('.sfp-edit button', { hasText: 'Сохранить' }).first().click(); await wait(800);
    const s = (await q(`select script from safir_items where topic like 'Почему%'`))[0].script;
    ok(s.net.th.text === 'Новый короткий текст 🌙' && s.net.th.tag === 'Коран' && s.net.fb.text === 'FB' && s.text === text, 'saved only for Threads');
    await pg.locator('.sfp-net .sfp-sw').click(); await wait(700);
    ok(!(await q(`select plats from safir_items where topic like 'Почему%'`))[0].plats.includes('th'), 'the switch: off');
    await pg.locator('.sfp-net .sfp-sw').click(); await wait(700);
    ok((await q(`select plats from safir_items where topic like 'Почему%'`))[0].plats.includes('th'), 'and on again (the base takes «th»)');
    await pg.goto(`${BASE}/hq`); await pg.locator('.hqx-tabs button', { hasText: 'Соцсети' }).click(); await pg.locator('.sf-room').waitFor(); await wait(900);
    await tab('Комната'); await wait(500);
    const place = pg.locator('.sf-place', { hasText: 'Threads' });
    ok(/@livingmuslimapp/.test(await place.innerText()) && /готово/.test(await place.innerText()), 'the room: Threads is connected');
    ok(await pg.locator('.sf-seen button, .sf-seen input').count() === 0, 'a person of the team cannot connect'); await wide('Комната');
    // the owner connects
    const oid = L.uidOf(O); await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [oid, O]);
    const otok = `h.${b64({ sub: oid, email: O, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [otok, oid, O]);
    await pg.goto(`${BASE}/app/?go=safir`); await pg.locator('button', { hasText: 'Позже' }).click().catch(() => {}); await pg.goto(`${BASE}/app/?go=safir`); await wait(2500); await pg.locator('button', { hasText: 'Позже' }).click({ timeout: 2000 }).catch(() => {}); await pg.locator('.sf-room').waitFor({ timeout: 15000 }); await wait(900); await tab('Комната');
    await place.click(); await wait(300); await place.scrollIntoViewIfNeeded(); await wide('Комната, владелец');
    await pg.evaluate(() => { const e = [...document.querySelectorAll('.sf-place')].find((x) => /Threads/.test(x.textContent)); window.scrollTo(0, 0); e.scrollIntoView({ block: 'start' }); }); await pg.screenshot({ path: `${OUT}4-room.png` });
    ok(!/SECRETTOK|APPSECRET/.test(state) && /"th":\{"ok":true/.test(state.replace(/\s/g, '')), 'the page never gets the token or the secret');
    await pg.locator('.sf-how button', { hasText: 'Отключить' }).click(); await wait(800);
    ok(!('th' in (await q('select tok from safir_cfg'))[0].tok), '«Отключить» forgets the token');
    ok(await pg.locator('.sf-how input[type=password]').count() === 0 && await pg.locator('.sf-key').evaluate((e) => getComputedStyle(e).webkitTextSecurity) === 'disc', 'the key is hidden, and it is no password field for the browser');
    await pg.locator('.sf-how input').first().fill('someone@test.dev'); await pg.locator('.sf-key').fill('a-password');
    await pg.locator('.sf-how button', { hasText: 'Подключить Threads' }).click(); await wait(500);
    ok((await q('select cfg from safir_cfg'))[0].cfg.apps.th.id === '258' && !ops.some((b) => b.act === 'auth') && /похоже на почту/.test(await pg.locator('.sf-room').innerText()), 'an email instead of the ID is not saved');
    await pg.locator('.sf-how input').first().fill(''); await pg.locator('.sf-key').fill(`EAAB${'z'.repeat(120)}`);
    await pg.locator('.sf-how button', { hasText: 'Подключить Threads' }).click(); await wait(500);
    ok(!/EAAB/.test(JSON.stringify((await q('select cfg from safir_cfg'))[0].cfg)) && !ops.some((b) => b.act === 'auth') && /не секрет Threads/.test(await pg.locator('.sf-room').innerText()), 'the Meta key in the Threads field is not saved, and it is said why');
    const SEC = 'a1'.repeat(16);
    await pg.locator('.sf-how input').first().fill('2589869951518057'); await pg.locator('.sf-how input').nth(1).fill(SEC);
    await pg.locator('.sf-how button', { hasText: 'Подключить Threads' }).click(); await pg.waitForURL('**/auth-page').catch(() => {});
    const cfg = (await q('select cfg from safir_cfg'))[0].cfg;
    ok(cfg.apps.th.id === '2589869951518057' && cfg.apps.th.secret === SEC && ops.some((b) => b.act === 'auth' && b.p === 'th'), '«Подключить» keeps the keys and opens the login');
    ok(!L.errors.length, `no errors ${L.errors.slice(0, 3).join(' ; ')}`);
  } catch (e) { await br.contexts()[0]?.pages()[0]?.screenshot({ path: '/tmp/fail.png' }).catch(() => {}); fails++; console.log('  ✗', e.message.split('\n').slice(0, 4).join(' | ')); } finally { await br.close(); srv.close(); await L.db.end(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
