// «💬 Комментарии» in «Штаб» → Сафир (26.12.2026), as Карина sees it on a phone and Ильгиз's rules. The base and the server
// (api/_safir_comments.js) are real, the networks and the model are fake (tests/safir-comments-net.cjs).
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-safir-comments.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/safir-comments/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5236, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
(async () => {
  await L.db.connect(); const q = L.q; process.env.TG_BOT_TOKEN = 'T';
  await q('delete from lm_team'); await q('delete from safir_items'); await q('delete from safir_comments'); await q('truncate users cascade');
  await q(`insert into lm_team(email, name, role, perms, joined_at) values ($1, 'Ильгиз', 'super', '{}', now()), ($2, 'Карина', 'smm', '{"safir":"do"}', now())`, [O, K]);
  await q(`insert into lm_config(key, val) values ('push_secret', 'sec') on conflict (key) do update set val = 'sec'`);
  const T = (min) => new Date(Date.now() - min * 60000).toISOString();
  await q(`update safir_cfg set cfg = '{"hired":true,"tg_chat":"@living_muslim","apps":{}}', st = $1, tok = $2`, [JSON.stringify({ tg: { ok: true }, cm: { at: T(3), net: { ig: { at: T(3) }, fb: { at: T(3) }, th: { need: true, err: '(#10) permission' }, yt: { at: T(3) } } } }),
    JSON.stringify({ ig: { token: 'SECRETTOK', fb: true, user: '17', name: 'livingmuslimapp' }, fb: { token: 'SECRETTOK', page: '1', name: 'Living Muslim' }, th: { token: 'SECRETTOK', user: '9', name: 'livingmuslimapp', cm: true }, yt: { refresh: 'SECRETTOK', access: 'a', exp: Date.now() + 36e5, channel: 'UC', name: 'Living Muslim' } })]);
  const add = (net, cid, author, min, text, title, kind, draft, more = {}) => q(`insert into safir_comments(k, net, cid, author, at, text, title, kind, draft, sure, status, answer, by, done_at, url, post_at, tr) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
    [`${net}:${cid}`, net, cid, author, T(min), text, title, kind, draft, Boolean(draft), more.status || 'wait', more.answer || '', more.by || '', more.answer ? T(5) : null, 'https://www.instagram.com/p/a/', T(3000), more.tr || '']);
  await add('ig', 'c1', 'amina.k', 12, 'А в приложении есть время намаза для Казани?', 'Один стол с рассвета до ночи', 'question', 'Ассаляму алейкум! Да, выберите Казань в приложении, и время намаза покажется на главном экране. Это бесплатно, ссылка в профиле 🤍');
  await add('fb', '1_31', 'Рустам', 60, 'Можно ли читать намаз сидя в самолёте?', 'Сафар: намаз в дороге', 'faith', '');
  await add('yt', 'y1', '@Halima', 125, 'MashaAllah, so beautiful 🤍', 'Мама, я отметила зухр', 'simple', 'JazakAllahu khayran 🤍', { tr: 'МашаАллах, так красиво' });
  await add('ig', 'c4', 'crypto_win77_very_long_name_without_spaces_at_all', 180, 'Заработок от 500$ в день, пиши в личку', 'Сура Ясин', 'spam', '');
  await add('ig', 'c5', 'ali', 400, 'Спасибо', 'Сура Ясин', 'simple', '', { status: 'done', answer: 'Рады помочь!', by: 'Ильгиз' });
  const N = require('./safir-comments-net.cjs')(L.db); N.ai = () => ({ faith: false, reply: 'Да, есть: выберите Казань.' });
  const { cmOwner } = await import('../api/_safir_comments.js');
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch(); let state = '';
  const enter = async (mail, by) => {
    const pg = await L.phone(br, by); const id = L.uidOf(mail), now = Math.floor(Date.now() / 1000);
    await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [id, mail]);
    const tok = `h.${b64({ sub: id, email: mail, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, mail]);
    await pg.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}'); let out = { ok: true };
      if (b.op === 'safir' && /^cm_/.test(b.act)) { const res = { status: () => res, json: (z) => { out = z; return res; } }; await cmOwner(res, b, { secret: 'sec', client: N.client, author: by, a: { hh: 12, mm: 8 } }); }
      return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
    });
    pg.on('response', async (r) => { if (/lm_safir_/.test(r.url())) state += await r.text().catch(() => ''); });
    pg.setDefaultTimeout(8000); return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the phone (${o})`); };
  let pg;
  try {
    pg = await enter(K, 'Карина');
    await pg.goto(`${BASE}/hq?v=safir&tab=comments`); const box = pg.locator('.sfc'); await box.waitFor(); await wait(400);
    const shot = (n) => pg.screenshot({ path: `${OUT}${n}.png`, fullPage: true });
    ok(/Ждут ответа 4/.test(await box.innerText()) && (await pg.locator('.sf-room > .hk-tabs').innerText()).includes('Комментарии · 3'), 'the push opens the tab; four wait, spam is not in the number');
    ok(await box.locator('.sfc-c').count() === 4 && /Отправить готовые ответы \(2\)/.test(await box.innerText()) && /Перевод: МашаАллах/.test(await box.innerText()), 'cards, two ready, a translation'); await wide(pg, 'list'); await shot('1-list');
    await box.locator('.sfc-nets button').nth(1).click(); ok(await box.locator('.sfc-c').count() === 2, 'only Instagram'); await box.locator('.sfc-nets button').first().click();
    await box.locator('.sfc-c', { hasText: 'Рустам' }).click();
    ok(/никогда|не отвечает/.test(await box.innerText()) && !/Другой вариант|Пусть Сафир/.test(await box.innerText()) && await box.locator('.own-foot .p').isDisabled(), 'faith: no help of a model, an empty answer does not go'); await wide(pg, 'faith'); await shot('2-faith');
    await box.locator('.kt-hd button').first().click();
    await box.locator('.sfc-c', { hasText: 'amina.k' }).click(); await wide(pg, 'one'); await shot('3-one');
    await box.locator('button', { hasText: 'Короче' }).click(); await wait(400); ok((await box.locator('textarea').inputValue()) === 'Да, есть: выберите Казань.', 'shorter');
    await box.locator('textarea').fill('Да, есть! Выберите Казань.');
    // Ильгиз answered a second before
    await box.locator('button', { hasText: 'Ответить от @livingmuslimapp' }).click(); await wait(500);
    ok(/Да, есть! Выберите Казань/.test(await box.innerText()) && /ответила Карина/.test(await box.innerText()) && N.calls.filter((c) => c.path === '/c1/replies' && c.body.message === 'Да, есть! Выберите Казань.').length === 1, 'her words went out once, signed with her name in the list'); await shot('4-sent');
    await box.locator('.kt-hd button').first().click();
    await q(`update safir_comments set status = 'done', by = 'Ильгиз', answer = 'x' where k = 'yt:y1'`); await box.locator('button', { hasText: 'Отправить готовые' }).click(); await wait(700);
    ok(/уже ответили \(Ильгиз\)/.test(await box.innerText()) && !N.calls.some((c) => c.net === 'yt'), 'he was first: hers does not go');
    await box.locator('.sfc-c', { hasText: 'crypto' }).click(); await box.locator('button', { hasText: 'Скрыть' }).click(); await wait(500);
    await box.locator('.kt-chips button', { hasText: 'Скрытые' }).click(); ok(await box.locator('.sfc-c').count() === 1, 'hidden'); await wide(pg, 'hidden');
    await box.locator('.sfc-c').click(); await box.locator('button', { hasText: 'Удалить' }).click(); await wait(500); ok(pg.dialogs.some((d) => /навсегда/.test(d)) && N.calls.at(-1).m === 'DELETE', 'delete asks first');
    await box.locator('.kt-chips button', { hasText: 'Отвечены' }).click(); ok(await box.locator('.sfc-said').count() === 3, 'the answered'); await shot('5-done');
    await box.locator('.sfc-rules').click(); ok(/Подключает Ильгиз/.test(await box.innerText()) && !/Комнате/.test(await box.innerText()), 'she sees what is missing, he connects'); await pg.context().close();

    pg = await enter(O, 'Ильгиз'); const later = () => pg.locator('button', { hasText: 'Позже' }).click({ timeout: 2500 }).catch(() => {}); // the first steps of a new phone
    await pg.goto(`${BASE}/app/?go=safir`); await later(); await pg.goto(`${BASE}/app/?go=safir&tab=comments`); await wait(1500); await later(); const b2 = pg.locator('.sfc'); await b2.waitFor(); await wait(400);
    await b2.locator('.sfc-rules').click(); await wide(pg, 'rules'); await pg.screenshot({ path: `${OUT}6-rules.png`, fullPage: true });
    ok(/работает/.test(await b2.innerText()) && /одно нажатие «Подключить»/.test(await b2.innerText()) && /создать группу/.test(await b2.innerText()), 'what works and what to connect');
    await b2.locator('.own-list button', { hasText: 'Простое сам' }).click(); await b2.locator('.own-sw').first().click(); await wait(500);
    const [{ c }] = await q(`select cfg->'cm' c, tok from safir_cfg`); ok(c.mode === 'auto' && c.spam === true && c.sign === true, 'the rules are kept');
    N.group = 'administrator'; await b2.locator('button', { hasText: 'Проверить' }).click(); await wait(600); ok(!/создать группу/.test(await b2.innerText()), 'the Telegram group is found');
    await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await b2.locator('.kt-hd .own-x').click(); await wait(200); await pg.screenshot({ path: `${OUT}7-dark.png`, fullPage: true });
    ok(!/SECRETTOK/.test(state), 'no keys in the page');
  } catch (e) { fails++; console.log('  ✗', e.message.slice(0, 500)); await pg?.screenshot({ path: `${OUT}fail.png`, fullPage: true }).catch(() => {}); }
  if (L.errors.length) { fails++; console.log(L.errors.slice(0, 6)); }
  await br.close(); srv.close(); await L.db.end(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})();
