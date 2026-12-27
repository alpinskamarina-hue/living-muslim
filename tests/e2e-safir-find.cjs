// «🔎 Ветки» in «Штаб» → Сафир (27.12.2026): Карина answers on a phone, Ильгиз sets the rules and sees the results. The base and
// api/_safir_find.js are real, Threads and the model are fake (tests/safir-find-net.cjs).
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-safir-find.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/safir-find/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5237, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev', K = 'karina@test.dev';
(async () => {
  await L.db.connect(); const q = L.q; process.env.TREG_TOKEN = 'T';
  await q('delete from lm_team'); await q('delete from safir_items'); await q('delete from safir_finds'); await q('delete from visits'); await q('truncate users cascade');
  await q(`insert into lm_team(email, name, role, perms, joined_at) values ($1, 'Ильгиз', 'super', '{}', now()), ($2, 'Карина', 'smm', '{"safir":"do"}', now())`, [O, K]);
  await q(`insert into lm_config(key, val) values ('push_secret', 'sec') on conflict (key) do update set val = 'sec'`);
  const { N, W, codeAt } = require('./safir-find-net.cjs')(L.db);
  await q(`update safir_cfg set cfg = '{"hired":true}', st = $1, tok = '{"th":{"token":"SECRETTOK","name":"livingmuslimapp"}}'`, [JSON.stringify({ fd: { at: new Date(Date.now() - 36e5).toISOString(), looked: 38, n: 3, round: 1 } })]);
  let i = 0; const add = async (author, h, text, m) => { const k = codeAt(Date.now() - h * 36e5, ++i), code = 'abcde' + (i + 1); await q(`insert into safir_finds(k, code, url, author, at, text, tr, lang, replies, why, svc, draft, pitch, link_on, status, answer, by, done_at) values ($1,$2,$3,$4,$5,$6,$7,$8,4,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
    [k, code, `https://www.threads.com/@${author}/post/${k}`, author, new Date(Date.now() - h * 36e5).toISOString(), text, m.tr || '', m.lang || 'ru', 'Просит практический совет', m.svc || '', m.draft || '', m.pitch || '', Boolean(m.link), m.status || 'wait', m.answer || '', m.by || '', m.status ? new Date(Date.now() - (m.d || 1) * 864e5).toISOString() : null]); return [k, code]; };
  const [k1, c1] = await add('amina_with_a_very_long_name_1234', 2, 'Еду в умру впервые, одна. Подскажите, что взять с собой и как не растеряться?', { svc: 'umrah', draft: 'Ассаляму алейкум! Возьмите удобную обувь, копии документов и список дуа на телефоне.', pitch: 'Мы делаем для этого бесплатный сервис:', link: true });
  await add('sam', 5, 'New revert here, how do I start praying?', { lang: 'en', tr: 'Недавно принял ислам, как начать молиться?', svc: 'prayer', draft: 'Assalamu alaikum! Start with one prayer a day and add the next one each week.', pitch: 'We make a free tool for this:' });
  await add('lena', 9, 'Как не просыпать фаджр?', { draft: 'Лягте на час раньше и поставьте два будильника.' });
  const [, cd] = await add('done1', 40, 'Как учить суры?', { svc: 'quran', status: 'done', answer: 'Начните с коротких.', by: 'Карина', link: true }); await add('done2', 50, 'Рамадан?', { status: 'done', answer: 'Начните с сухура.', by: 'Ильгиз', d: 12 });
  for (const v of ['a', 'b', 'c']) await q(`insert into visits(day, vid, page, utm) values (current_date, $1, '/quran', $2)`, [v, `v-${cd}`]);
  N.ai = () => ({ reply: 'Возьмите удобную обувь и копии документов.' });
  const { fdOwner } = await import('../api/_safir_find.js');
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch(); let state = '';
  const enter = async (mail, by) => {
    const pg = await L.phone(br, by); const id = L.uidOf(mail), now = Math.floor(Date.now() / 1000);
    await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [id, mail]);
    const tok = `h.${b64({ sub: id, email: mail, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, mail]);
    await pg.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await pg.addInitScript(() => { window.__open = []; window.open = (u, t, f) => { window.__open.push([u, t, f]); return null; }; });
    await pg.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}'); let out = { ok: true };
      if (b.op === 'safir' && /^fd_/.test(b.act)) { const res = { status: () => res, json: (z) => { out = z; return res; } }; await fdOwner(res, b, { secret: 'sec', client: N.client }); }
      return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
    });
    pg.on('response', async (r) => { if (/lm_safir_/.test(r.url())) state += await r.text().catch(() => ''); });
    pg.setDefaultTimeout(8000); return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the phone (${o})`); };
  const row = async (k) => (await q('select * from safir_finds where k = $1', [k]))[0];
  let pg;
  try {
    pg = await enter(K, 'Карина');
    await pg.goto(`${BASE}/hq?v=safir&tab=finds`); const box = pg.locator('.sff'); await box.waitFor(); await wait(400);
    const shot = (n) => pg.screenshot({ path: `${OUT}${n}.png`, fullPage: true }), t = () => box.innerText();
    ok(/Новые 3/.test(await t()) && /0 из 7/.test(await t()) && (await pg.locator('.sf-room > .hk-tabs').innerText()).includes('Ветки · 3'), 'the push opens the tab: three wait');
    ok(/просмотрено 38, подошло 3/.test(await t()) && /Перевод: Недавно принял/.test(await t()), 'the last search, a translation'); await wide(pg, 'list'); await shot('1-list');
    await box.locator('.sfc-c', { hasText: 'amina' }).click(); await wide(pg, 'one'); await shot('2-one');
    ok(await box.locator('.sff-url').innerText().then((x) => x.includes(`src=v-${c1}`)), 'the link with its mark');
    await box.locator('button', { hasText: 'Короче' }).click(); await wait(400); ok((await box.locator('#sff-a').inputValue()) === 'Возьмите удобную обувь и копии документов.', 'shorter');
    await box.locator('#sff-a').fill('я'.repeat(480)); ok(await box.locator('.own-foot .p').isDisabled() && /сократи/.test(await t()), 'over 500 signs: cannot copy');
    await box.locator('#sff-a').fill('Возьмите обувь.');
    await box.locator('button', { hasText: 'Скопировать и открыть' }).click(); await wait(400);
    const cp = await pg.evaluate(() => navigator.clipboard.readText()), op = await pg.evaluate(() => window.__open);
    ok(cp.startsWith('Возьмите обувь.\n\nМы делаем для этого бесплатный сервис:\nliving-muslim.app/') && cp.includes(`v-${c1}`), `copied: ${JSON.stringify(cp)}`);
    ok(op.length === 1 && op[0][0].endsWith(k1) && (await row(k1)).lock_by === 'Карина' && (await row(k1)).status === 'wait', 'the thread is opened, held by her, nothing counted yet');
    await box.locator('button', { hasText: 'Я ответил' }).click(); await wait(500);
    let r = await row(k1); ok(r.status === 'done' && r.by === 'Карина' && r.answer === cp && r.link_on && /1 из 7/.test(await t()), 'answered: 1 of 7');
    await box.locator('.sfc-c', { hasText: 'lena' }).click(); await box.locator('.own-chip', { hasText: 'Не по теме' }).click(); await wait(400);
    await box.locator('.kt-chips button', { hasText: 'Отвечено' }).click(); ok(await box.locator('.sfc-said').count() === 3 && /lena/.test(await t()), 'the answered and the refused'); await wide(pg, 'done'); await shot('3-done');
    await box.locator('button', { hasText: 'Вернуть' }).click(); await wait(400); await box.locator('.kt-chips button', { hasText: 'Новые' }).click(); ok(/lena/.test(await t()), 'back');
    await box.locator('.kt-chips button', { hasText: 'Итоги' }).click(); ok(/2\s*ответа/.test(await t()) && /3\s*перехода/.test(await t()) && /Лучший ответ/.test(await t()), 'a week: 2 answers, 3 visits');
    await box.locator('.kt-chips button', { hasText: '30 дней' }).click(); ok(/3\s*ответа/.test(await t()), '30 days: 3'); await wide(pg, 'results'); await shot('4-results'); await pg.context().close();

    pg = await enter(O, 'Ильгиз'); const later = () => pg.locator('button', { hasText: 'Позже' }).click({ timeout: 2500 }).catch(() => {});
    await pg.goto(`${BASE}/app/?go=safir`); await later(); await pg.goto(`${BASE}/app/?go=safir&tab=finds`); await wait(1500); await later(); const b2 = pg.locator('.sff'); await b2.waitFor(); await wait(400);
    await b2.locator('.sfc-rules').click(); ok(await b2.locator('button', { hasText: 'Сафир отвечает сам' }).isDisabled(), '«сам» is closed');
    for (let z = 0; z < 6; z++) await b2.locator('[aria-label="Ответов в день, не больше: меньше"]').click();
    ok(await b2.locator('[aria-label="Ответов в день, не больше: меньше"]').isDisabled(), 'not less than one');
    await b2.locator('[aria-label="Своя тема"]').fill('хадж 2027'); await b2.locator('.sff-add button').click(); await b2.locator('button', { hasText: 'Никах' }).click(); await wait(600);
    const [{ c }] = await q(`select cfg->'fd' c from safir_cfg`); ok(c.day === 1 && c.own[0] === 'хадж 2027' && c.topics.includes('nikah') && c.link === 3, 'the rules are kept'); await wide(pg, 'rules'); await pg.screenshot({ path: `${OUT}5-rules.png`, fullPage: true });
    await b2.locator('.kt-hd .own-x').click(); await b2.locator('.sfc-c', { hasText: 'sam' }).click(); ok(/На сегодня хватит/.test(await b2.innerText()) && await b2.locator('.own-foot .p').isDisabled(), 'the limit of the day'); await b2.locator('.kt-hd .own-x').click();
    W.add('fresh', 1, 'Как начать читать Коран? Посоветуйте'); N.ai = (x) => ({ list: [{ n: 1, kind: 'fit', score: 9, lang: 'ru', why: 'w', reply: 'Начните с алфавита.', svc: '', pitch: '' }] });
    await b2.locator('button', { hasText: 'Искать ещё' }).click(); await wait(1200); ok(/Новых веток: 1/.test(await b2.innerText()) && /fresh/.test(await b2.innerText()), 'search more');
    await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await b2.locator('.sfc-c', { hasText: 'sam' }).click(); await wait(200); await pg.screenshot({ path: `${OUT}6-dark.png`, fullPage: true });
    ok(!/SECRETTOK/.test(state), 'no keys in the page');
  } catch (e) { fails++; console.log('  ✗', e.message.slice(0, 500)); await pg?.screenshot({ path: `${OUT}fail.png`, fullPage: true }).catch(() => {}); }
  if (L.errors.length) { fails++; console.log(L.errors.slice(0, 6)); }
  await br.close(); srv.close(); await L.db.end(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})();
