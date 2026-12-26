// «Идеи» of «Штаб», smiles and answers to one message (supabase/desk-ideas.sql, components/Ideas.tsx, Talk.tsx).
// Run: lmtest with all supabase/*.sql; npm run build; LM_DIST=$PWD/dist node tests/e2e-desk-ideas.cjs
const L = require('./e2e-lib.cjs'); const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/desk-ideas/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.LM_PORT) || 5233, BASE = `http://localhost:${PORT}`; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const O = 'owner@test.dev', K = 'karina@test.dev';
(async () => {
  await L.db.connect(); const own = new (require('pg').Client)({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' }); await own.connect(); const q = async (t, a) => (await own.query(t, a)).rows; await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`insert into lm_team(email, name, role, perms, joined_at) values ($1, 'Карина', 'smm', '{"safir":"do"}', now())`, [K]);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }); const pings = [];
  const open = async (email, size, url, before) => {
    const pg = await L.phone(br, email.slice(0, 6)); await pg.setViewportSize(size);
    const id = L.uidOf(email); const now = Math.floor(Date.now() / 1000);
    await q('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [id, email]);
    const tok = `h.${b64({ sub: id, email, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
    await pg.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, id, email]);
    await pg.route('**/api/ask', (rt) => { const b = JSON.parse(rt.request().postData() || '{}'); if (b.op === 'desk') pings.push([email, b.act, b.msg ?? null]); return rt.fulfill({ contentType: 'application/json', body: '{}' }); });
    if (before) await before(pg);
    pg.setDefaultTimeout(8000); await pg.goto(BASE + url); await pg.locator('.dsk-chat .dsk-in, .idea-bar, .idea-one').waitFor().catch(async (e) => { await pg.screenshot({ path: OUT + 'fail.png' }); console.log(L.log.slice(-12).join('\n')); throw e; }); await wait(700); return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing is wider than the screen (${o})`); };
  try {
    const D = { width: 1360, height: 860 }, P = { width: 390, height: 844 };
    // she adds an idea: words, voice, a document, a date
    const k = await open(K, D, '/hq?v=ideas'); await k.locator('.dsk-card', { hasText: 'Идей пока нет' }).waitFor();
    await k.locator('button', { hasText: '+ Идея' }).click(); const f = k.locator('.idea-new');
    ok(await f.locator('button', { hasText: 'Добавить идею' }).isDisabled(), 'an empty idea does not go');
    await f.locator('input[aria-label="Название идеи"]').fill('Марафон «30 дней до Рамадана» в Instagram'); await f.locator('textarea').fill('Каждый день короткий ролик: одна привычка, один аят. Людей зовём в круг.');
    await f.locator('.mic').click(); await k.locator('.dsk-rec').waitFor(); await wait(2300); await f.locator('button', { hasText: 'Приложить запись' }).click(); await f.locator('.dsk-picked', { hasText: 'Голосовое' }).waitFor();
    const pdf = Buffer.from('%PDF-1.4 план ' + 'x'.repeat(30000)); await f.locator('input[type=file]').setInputFiles({ name: 'План марафона.pdf', mimeType: 'application/pdf', buffer: pdf });
    const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
    await f.locator('input[type=date]').fill(day(15)); await k.screenshot({ path: OUT + '1-new.png' }); await wide(k, 'the form');
    ok(await f.locator('textarea').inputValue() !== '', 'the words stay after the recording');
    // the document does not go at first: the idea is saved once, the rest goes again
    let block = true; await k.route('**/rpc/lm_idea_file_send', (r) => (block && r.request().postData().includes('application/pdf') ? r.abort() : r.fallback()));
    await f.locator('button', { hasText: 'Добавить идею' }).click(); await f.locator('.hqx-err', { hasText: 'Идея сохранена' }).waitFor(); block = false;
    await f.locator('button', { hasText: 'Загрузить ещё раз' }).click(); await k.locator('.idea-c').waitFor(); await f.waitFor({ state: 'detached' });
    const c = k.locator('.idea-c'); await c.locator('.dsk-doc').waitFor();
    ok(await c.count() === 1 && await c.locator('.dsk-voice').count() === 1 && /до \d/.test(await c.locator('.idea-m').innerText()) && /Обсуждаем/.test(await c.innerText()), 'the card: voice, document, date, «Обсуждаем»');
    ok(JSON.stringify(pings) === JSON.stringify([[K, 'idea', null]]), `one push for the idea with its files (${JSON.stringify(pings)})`);

    // he sees the number, opens it, answers, takes it
    const h = await open(O, D, '/hq?v=people&idea=' + (await q('select id from lm_desk_ideas'))[0].id); await h.locator('.idea-one h2').waitFor(); await wait(500);
    ok(/Марафон/.test(await h.locator('.idea-one h2').innerText()) && !/idea=/.test(h.url()), 'the push link opens the idea itself');
    await h.locator('button', { hasText: 'Все идеи' }).click(); await h.locator('.idea-c').waitFor(); await wait(400); await h.screenshot({ path: OUT + '2-owner-list.png' }); await wide(h, 'his list');
    await h.locator('.idea-t').click(); await h.locator('.dsk-in textarea').fill('Хорошая идея. Сколько роликов успеем снять заранее?'); await h.locator('.dsk-in button[type=submit]').click(); await h.locator('.dsk-b').waitFor();
    await h.locator('button', { hasText: 'Берём в работу' }).click(); await h.locator('.idea-sys', { hasText: 'Берём в работу' }).waitFor(); await wait(400);
    ok((await q('select t, due::text d from lm_desk_tasks'))[0]?.d === day(15) && /Берём/.test(await h.locator('.idea-h').innerText()), 'taken: her task with the same date'); await h.screenshot({ path: OUT + '3-owner-idea.png' }); await wide(h, 'his idea');
    ok(pings.filter((x) => x[0] === O && x[1] === 'idea' && x[2]).length === 2, 'a push for the reply and for the decision');
    // she: the number in the menu, an answer to one message, a smile
    await k.goto(BASE + '/hq'); const tab = k.locator('.hqx-tabs button', { hasText: 'Идеи' }); await tab.locator('.dsk-n').waitFor(); ok(await tab.locator('.dsk-n').innerText() === '1', 'her menu: one idea has something new'); 
    await tab.click(); await k.locator('.idea-c.new').waitFor(); await k.locator('.idea-t').click(); const b1 = k.locator('.dsk-bw:not(.me) > .dsk-b', { hasText: 'Сколько роликов' }); await b1.locator('p').click();
    await k.locator('.dsk-act').waitFor(); await k.screenshot({ path: OUT + '4-tap.png' }); await k.locator('.dsk-act button', { hasText: 'Ответить' }).click(); await k.locator('.dsk-cite', { hasText: 'Ильгиз' }).waitFor();
    await k.locator('.dsk-in textarea').fill('Десять успею'); await k.locator('button[aria-label="Смайлики"]').click(); await k.locator('.dsk-smiles button', { hasText: '💪' }).click(); await k.locator('.dsk-smiles').scrollIntoViewIfNeeded(); await k.screenshot({ path: OUT + '5-smiles.png' });
    await k.locator('.dsk-in button[type=submit]').click(); const r1 = k.locator('.dsk-b', { hasText: 'Десять успею💪' }); await r1.waitFor();
    ok(/Сколько роликов/.test(await r1.locator('.dsk-q').innerText()) && await k.locator('.dsk-ns', { hasText: '1 ответ' }).count() === 1 && await k.locator('.dsk-cite, .dsk-smiles').count() === 0, 'the answer quotes the message, with a smile in the words');
    await b1.locator('p').click(); await k.locator('.dsk-act button', { hasText: '🤲' }).click(); await k.locator('.dsk-rx', { hasText: '🤲' }).waitFor(); ok(true, 'a smile on his message');
    await tab.locator('.dsk-n').waitFor({ state: 'detached' }); ok(true, 'the number goes when it is read');
    ok(await k.locator('button', { hasText: /Берём в работу|Отложить/ }).count() === 0 && await k.locator('.idea-side button', { hasText: 'Готово' }).count() === 1, 'she does not decide, she may finish'); await k.screenshot({ path: OUT + '6-hers.png' });
    await k.locator('.idea-due button').click(); await k.locator('.idea-side input[type=date]').fill(day(20)); await k.locator('.idea-side button', { hasText: 'Сохранить' }).click(); await k.locator('.idea-sys', { hasText: 'Срок: до' }).waitFor();
    ok((await q('select due::text d from lm_desk_tasks'))[0].d === day(20), 'she moves the date, the task too'); await wide(k, 'her idea');
    const [dl] = await Promise.all([k.waitForEvent('download'), k.locator('.idea-one .dsk-doc').click()]); ok(fs.readFileSync(await dl.path()).equals(pdf), 'the document comes down whole');
    // phone
    const p = await open(K, P, '/hq?v=ideas'); await p.locator('.idea-c').waitFor(); await wait(500); await p.screenshot({ path: OUT + '7-phone-list.png' }); await wide(p, 'phone, list'); await p.locator('button', { hasText: '+ Идея' }).click(); await wait(200); await p.screenshot({ path: OUT + '8-phone-new.png' }); await wide(p, 'phone, new'); await p.locator('.idea-new .dsk-x').click();
    await p.locator('.idea-t').click(); await p.locator('.idea-one').waitFor(); await wait(600); await p.screenshot({ path: OUT + '9-phone-idea.png', fullPage: true }); await wide(p, 'phone, idea');
    await p.reload(); await p.locator('.idea-one h2').waitFor(); ok(true, 'the open idea survives a reload');
    // the chat: an answer to a voice message, smiles from the other side
    const kc = await open(K, P, '/hq?v=desk'); await kc.locator('.dsk-btn.mic').click(); await kc.locator('.dsk-rec').waitFor(); await wait(2200); await kc.locator('button', { hasText: 'Отправить голосовое' }).click(); await kc.locator('.dsk-voice').waitFor();
    await h.locator('.dsk-seg button', { hasText: 'Чат и дела' }).click(); await h.locator('.dsk-chat .dsk-voice').waitFor(); await h.locator('.dsk-re').click(); await wait(200); await h.locator('.dsk-act button', { hasText: 'Ответить' }).click(); await h.locator('.dsk-cite', { hasText: 'Голосовое' }).waitFor();
    await h.locator('.dsk-in textarea').fill('Согласен 👍'); await h.locator('.dsk-in button[type=submit]').click(); await h.locator('.dsk-q', { hasText: 'Голосовое' }).waitFor(); await h.locator('.dsk-bw:not(.me) .dsk-re').click(); await h.locator('.dsk-act button', { hasText: '❤️' }).click(); await h.locator('.dsk-rx').waitFor(); await h.screenshot({ path: OUT + '10-chat.png' });
    await kc.reload(); await kc.locator('.dsk-q', { hasText: 'Голосовое' }).waitFor(); ok(await kc.locator('.dsk-rx', { hasText: '❤️' }).count() === 1, 'chat: she sees the answer to her voice message and the smile'); await kc.locator('.dsk-re').first().click(); await wait(200); await kc.screenshot({ path: OUT + '11-phone-chat.png' }); await wide(kc, 'phone, chat');
    // he deletes the idea
    await h.locator('.dsk-seg button', { hasText: 'Идеи' }).click(); await h.locator('.idea-c').waitFor(); h.on('dialog', (d) => d.accept().catch(() => {})); await h.locator('.idea-t').click(); await h.locator('.idea-ed button', { hasText: 'Удалить' }).click(); await h.locator('.dsk-card', { hasText: 'Идей пока нет' }).waitFor(); ok(!(await q('select 1 from lm_desk_idea_files')).length, 'deleted with its files');
    // the base without the update: no tab, no smiles on messages
    const old = await open(K, P, '/hq?v=desk', async (pg) => { for (const fn of ['lm_ideas_new', 'lm_desk_re']) await pg.route('**/rpc/' + fn, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"no"}' })); });
    ok(await old.locator('.hqx-tabs button', { hasText: 'Идеи' }).count() === 0 && await old.locator('.dsk-re').count() === 0 && await old.locator('.dsk-b').count() === 2, 'before the SQL: as it was');
    const errs = L.errors.filter((e) => !/no function|does not exist|ERR_FAILED/.test(e)); ok(!errs.length, `no errors ${errs.slice(0, 4).join(' | ')}`);
  } catch (e) { console.log('  ✗', e.message.slice(0, 600), L.errors.slice(0, 5)); for (const [i, c] of br.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${OUT}fail-${i}.png` }).catch(() => {}); fails++; } finally { await br.close(); await wait(300); await q('delete from lm_desk_msgs'); await q('delete from lm_desk_ideas'); srv.close(); await L.db.end(); await own.end(); }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
