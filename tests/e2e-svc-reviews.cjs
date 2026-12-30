// «Сервисы»: five shelves, ratings and reviews (28.12.2026, supabase/svc-reviews.sql, components/SvcReviews.tsx, AdminSvcReviews.tsx).
// Run on a copy of lmtest with all supabase/*.sql: BLOG_PREVIEW=1 npm run build; LM_DB=<copy> LM_DIST=$PWD/dist node tests/e2e-svc-reviews.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = process.env.LM_SHOTS || __dirname + '/shots/svc-reviews/'; fs.mkdirSync(OUT, { recursive: true });
const PORT = 5243, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const until = async (f, m, ms = 9000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(120); } ok(v, m); return v; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const O = 'owner@test.dev';
const DAY = 864e5;
const HIDE = '.ai-nudge,.nkt-dim,.nkt-sheet{display:none!important}'; // windows of other features that open by themselves
(async () => {
  await L.db.connect();
  // its own connection: L.db holds the transactions of the page, and a question in the middle of one would break it
  const { Client } = require('pg'); const own = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' }); await own.connect(); const q = (t, a) => own.query(t, a).then((r) => r.rows);
  await q('delete from lm_svc_reviews'); await q('delete from lm_feedback'); await q('delete from lm_team');
  await q(`insert into lm_team(email, name, role, joined_at) values ($1, 'Ильгиз', 'super', now())`, [O]);
  await q(`update mh_cfg set cfg = cfg || '{"hired":true,"off":false}'::jsonb where id = 1`);
  await q(`create or replace function public._lm_secret_ok(p_secret text) returns boolean language sql as $$ select p_secret = 'test' $$`);
  const srv = L.server(PORT); srv.prependListener('request', (r) => { if (/^\/hq(\?|$)/.test(r.url)) r.url = '/app/index.html'; });
  const br = await L.chromium.launch();
  const user = async (email, nick) => {
    const id = L.uidOf(email); await q(`insert into auth.users(id, email) values ($1, $2) on conflict do nothing`, [id, email]);
    const me = (await q(`select public.lm_register($1) r`, [nick || 'Гость']))[0].r;
    await q('delete from users where auth_id = $1', [id]); await q('update users set auth_id = $1, nick = $2 where uid = $3', [id, nick, me.uid]);
    return { ...me, id, email, nick };
  };
  const rate = (p, svc, stars, body = '') => q('select public.lm_svc_rate($1, $2, $3, $4, $5) r', [p.uid, p.token, svc, stars, body]).then((r) => r[0].r);
  const verdict = async (id, act = 'ok', note = '', draft = '') => { const v = (await q('select ver from lm_svc_reviews where id = $1', [id]))[0].ver; await q(`select public.lm_svc_auto_set('test', $1, $2, $3, $4, $5)`, [id, v, act, note, draft]); };
  const open = async (p, { q: qs = '', lang = 'ru', theme = 'light', use = {}, nosql } = {}) => {
    const pg = await L.phone(br, p?.nick || 'guest');
    const now = Math.floor(Date.now() / 1000);
    const tok = p && `h.${b64({ sub: p.id, email: p.email, role: 'authenticated', exp: now + 7200 })}.s`;
    await pg.route('**/api/**', async (rt) => {
      let b = {}; try { b = JSON.parse(rt.request().postData() || '{}'); } catch { /* */ }
      if (b.op === 'svc_review_auto') { await wait(500); await verdict(b.id, pg.say || 'ok', pg.say === 'doubt' ? 'похоже на рекламу' : '', pg.draft || ''); return rt.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
      return rt.fulfill({ status: 204 });
    });
    if (nosql) await pg.route('**/rpc/lm_svc_stats', (rt) => rt.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202"}' }));
    pg.setDefaultTimeout(9000);
    await pg.goto(BASE + '/blog/');
    await pg.evaluate(([p, tok, lang, theme, use]) => {
      const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
      if (p) { localStorage.setItem('lm.cloud', JSON.stringify({ uid: p.uid, token: p.token, name: 'Карим' })); localStorage.setItem('lm.claimed2', p.id);
        localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r.' + p.email, expires_at: Date.now() + 7200e3, user: { id: p.id, email: p.email } })); }
      localStorage.setItem('lm.meet.seen', '1'); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.ai.hint', '1');
      localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.svc.use', JSON.stringify(use));
      sessionStorage.setItem('__seed', JSON.stringify({ lang, theme })); void s;
    }, [p, tok, lang, theme, use]);
    await pg.goto(BASE + '/app/'); await pg.waitForFunction(() => localStorage.getItem('qadam.v1')); await wait(300); await pg.goto(BASE + '/blog/');
    await pg.evaluate(([lang, theme]) => { const s = JSON.parse(localStorage.getItem('qadam.v1')); s.settings = { ...s.settings, name: 'Карим', me: 'm', place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', lang, theme }; localStorage.setItem('qadam.v1', JSON.stringify(s)); }, [lang, theme]);
    await pg.goto(BASE + '/app/?tab=services' + qs); await pg.addStyleTag({ content: HIDE });
    await pg.locator('section[data-cat]').first().waitFor(); await wait(900);
    return pg;
  };
  const wide = async (pg, n) => { const o = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${n}: nothing wider than the screen (${o})`); };
  const shot = async (pg, n, full = false) => { await wait(350); await pg.screenshot({ path: `${OUT}${n}.png`, fullPage: full }); };
  const icon = (pg, cat, t) => pg.locator(`section[data-cat="${cat}"] .svt-sm`, { hasText: t });
  const recent = (days) => days.map((d) => Date.now() - d * DAY);
  try {
    const A = await user('karim@test.dev', 'karim_nur'), N = await user('new@test.dev', null), W = await user(O, 'ilgiz_t');
    const crowd = []; for (let i = 0; i < 6; i++) crowd.push(await user(`c${i}@test.dev`, `sosed_${i}`));

    console.log('shelves');
    const a = await open(A, { use: { arabic: recent([1, 2, 3, 5]) } });
    ok(await a.locator('section[data-cat]').count() === 5 && !(await a.locator('.svs-seg, .svs-colls').count()), 'five shelves, no tabs and collections');
    ok((await a.locator('section[data-cat]').evaluateAll((l) => l.every((x) => { const n = x.querySelectorAll('.svt-sm').length; return n >= 3 && n <= 4; }))), 'three or four icons on each');
    ok(await a.locator('section[data-cat] .link-btn').count() === 3, '«Все» only where there is more');
    ok(await a.locator('.svs-coll.big').count() === 1, 'the choice of the week'); await wide(a, 'main'); await shot(a, '1-main', true);
    await a.locator('section[data-cat="pray"] .link-btn').click();
    ok(await a.locator('.svs-row').count() === 8 && /бесплатно навсегда/.test(await a.locator('.svs-coll.big').innerText()), 'the whole shelf: 8');
    ok(!(await a.locator('.rv-line').count()), 'no stars while there are no ratings'); await shot(a, '2-shelf');
    await a.locator('.svs-row', { hasText: 'Кибла' }).locator('.svs-rt').click(); await a.locator('.rv-none').waitFor();
    ok(/Намаз и Коран/i.test(await a.locator('.pro-back, .gsh-cover button').innerText()) && /Ещё в «Намаз и Коран»/i.test(await a.locator('.svs-page').innerText()), 'back goes to the shelf');
    await shot(a, '3-empty', true);
    await a.locator('.rv-wr').click(); ok(/Сначала открой/.test(await a.locator('.rv-msg').innerText()), 'not used yet: try it first');
    await a.locator('.pro-back, .gsh-cover button').click(); await a.locator('.svs-row').first().waitFor(); await a.locator('.pro-back, .gsh-cover button').click();

    console.log('the question and a review');
    ok(/Как тебе «Арабский»/.test(await a.locator('.rv-ask').innerText()), 'after 4 days of use: one gentle question');
    await a.locator('.rv-ask .rv-pick button').nth(4).click(); await a.locator('.rv-sheet').waitFor();
    ok(await a.locator('.rv-sheet .rv-pick button.on').count() === 5, 'the sheet opens with the stars'); 
    await a.locator('.rv-ta').fill('Удобно, что занятие короткое. Успеваю перед работой.');
    await until(async () => /@karim_nur/.test(await a.locator('.rv-nick').innerText()), 'says that it goes with the nick'); await wide(a, 'sheet'); await shot(a, '4-write');
    await a.locator('.rv-sheet .svs-b1').click();
    await until(async () => /на проверке/.test(await a.locator('.rv-mine').innerText()), 'waits for the check');
    await until(async () => !(await a.locator('.rv-mine .rv-state').count()), 'checked by itself in a moment');
    ok((await q(`select stars, status from lm_svc_reviews where uid = $1`, [A.uid]))[0].status === 'ok', 'saved');
    await a.locator('.pro-back, .gsh-cover button').click(); ok(!(await a.locator('.rv-ask').count()), 'not asked again');

    console.log('low stars');
    await icon(a, 'health', 'Фокус').click(); await a.locator('.svs-cta .svs-b1').click(); await wait(600);
    await a.goto(BASE + '/app/?tab=services'); await a.addStyleTag({ content: HIDE }); await icon(a, 'health', 'Фокус').click(); await a.locator('.rv-wr').click();
    await a.locator('.rv-sheet .rv-pick button').nth(1).click(); await a.locator('.rv-ta').fill('Таймер молчит в конце');
    ok(await a.locator('.rv-fix input').isChecked() && /Что не понравилось/.test(await a.locator('.rv-sheet').innerText()), '1–2 stars: «Сообщить команде»'); await shot(a, '5-low');
    await a.locator('.rv-sheet .svs-b1').click();
    await until(async () => (await q(`select count(*)::int n from lm_feedback where body = 'Таймер молчит в конце' and kind = 'bug'`))[0].n === 1, 'the team got it');
    await until(async () => (await q(`select status from lm_svc_reviews where svc = 'focus'`))[0]?.status === 'ok', 'and the review is still published');
    await a.locator('.rv-acts button').first().click(); await a.locator('.rv-ta').fill('Таймер молчит в конце. Починили!'); await a.locator('.rv-sheet .rv-pick button').nth(3).click(); await a.locator('.rv-sheet .svs-b1').click();
    await until(async () => (await q(`select stars from lm_svc_reviews where svc = 'focus'`))[0].stars === 4, 'changed');
    await until(async () => !(await a.locator('.rv-mine .rv-state').count()), 'checked again');
    await a.locator('.rv-acts button').nth(1).click(); await until(async () => !(await q(`select 1 from lm_svc_reviews where svc = 'focus'`)).length, 'deleted');
    await until(async () => await a.locator('.rv-none').count() === 1, 'empty again');

    console.log('without a nick');
    const n = await open(N, { use: { basket: recent([1]), food: recent([1]) } });
    ok(!(await n.locator('.rv-ask').count()), 'one day of use: no question');
    await icon(n, 'family', 'Корзина').click(); await n.locator('.rv-wr').click(); await n.locator('.rv-sheet .rv-pick button').nth(4).click(); await n.locator('.rv-ta').fill('Список с женой общий, удобно'); await n.locator('.rv-sheet .svs-b1').click();
    await n.locator('.rv-sheet .nkt-pick').waitFor(); await n.locator('.nkt-ideas button').first().waitFor(); await shot(n, '6-nick');
    await n.locator('.nkt-later').click(); await until(async () => (await q(`select body from lm_svc_reviews where svc = 'basket'`))[0]?.body === '', '«Оставить только звёзды»');
    await n.locator('.rv-mine').waitFor(); await n.locator('.rv-acts button').first().click(); await n.locator('.rv-ta').fill('Список с женой общий, удобно'); await n.locator('.rv-sheet .svs-b1').click();
    await n.locator('.nkt-in input').fill('novyi_brat'); await n.locator('.nkt-in em.ok').waitFor(); await n.locator('.rv-sheet .pri-btn').click();
    await until(async () => { const r = (await q(`select r.body, r.status, u.nick from lm_svc_reviews r join users u using (uid) where svc = 'basket'`))[0]; return r.nick === 'novyi_brat' && r.body && r.status === 'ok'; }, 'took a nick and the review went by itself');

    console.log('many reviews');
    const TXT = ['Хорошо, но не хватает медленного произношения.', 'За две недели начала узнавать слова в аль-Фатихе.', 'Спокойный темп, спасибо.', 'Карточки помогают.', '', 'Пишите мне в другой сервис, там лучше.'];
    const ids = []; for (let i = 0; i < 6; i++) { const r = await rate(crowd[i], 'arabic', [4, 5, 5, 5, 5, 1][i], TXT[i]); ids.push(r.id); if (TXT[i] && i < 5) await verdict(r.id, 'ok', '', i ? '' : 'Спасибо за подсказку! Передали команде пожелание о медленном произношении.'); }
    await verdict(ids[5], 'doubt', 'похоже на рекламу');

    console.log('штаб');
    const hq = await L.phone(br, 'owner'); { const now = Math.floor(Date.now() / 1000); const tok = `h.${b64({ sub: W.id, email: O, role: 'authenticated', exp: now + 7200, amr: [{ method: 'otp', timestamp: now - 60 }] })}.s`;
      await hq.addInitScript(([t, i, e]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r', expires_at: Date.now() + 7200e3, user: { id: i, email: e } })), [tok, W.id, O]); }
    await hq.route('**/api/**', (rt) => rt.fulfill({ contentType: 'application/json', body: '{}' })); hq.setDefaultTimeout(15000);
    await hq.goto(BASE + '/hq'); const need = hq.locator('[data-need="svr"]');
    await until(async () => /2 отзыва/.test(await need.innerText()) && /спорных 1/.test(await need.innerText()), '«Решить»: two reviews, one doubtful', 20000); await need.scrollIntoViewIfNeeded(); await shot(hq, '7-hq-need');
    await hq.locator('button', { hasText: /^Вручную/ }).first().click(); await hq.locator('.hq-tiles button', { hasText: 'Отзывы о сервисах' }).click();
    const ad = hq.locator('.rv-admin'); await ad.locator('.rv-ad').waitFor();
    ok(/Ответить · 1/.test(await ad.innerText()) && /Черновик ответа/.test(await ad.innerText()), 'a draft of the answer'); ok(await ad.evaluate((e) => [...e.querySelectorAll('*')].every((x) => x.getBoundingClientRect().right <= innerWidth + 1)), 'штаб: nothing goes out of the screen'); await shot(hq, '8-hq-answer');
    await ad.locator('button', { hasText: 'Изменить' }).click(); await ad.locator('.rv-ta').fill('Спасибо! Передали команде.'); await ad.locator('button', { hasText: 'Опубликовать' }).click();
    await until(async () => (await q('select answer from lm_svc_reviews where id = $1', [ids[0]]))[0].answer === 'Спасибо! Передали команде.', 'the answer is published');
    await ad.locator('[role=tab]', { hasText: 'Спорные' }).click(); ok(/похоже на рекламу/.test(await ad.innerText()), 'the doubtful one with the reason'); await shot(hq, '9-hq-doubt');
    await ad.locator('button', { hasText: 'Оставить скрытым' }).click(); await ad.locator('button', { hasText: 'Реклама' }).click();
    await until(async () => (await q('select status, why from lm_svc_reviews where id = $1', [ids[5]]))[0].why === 'ads', 'hidden for ads');
    await ad.locator('[role=tab]', { hasText: 'Все' }).click(); await until(async () => await ad.locator('.rv-ad').count() === 8, 'all of them');
    ok(await ad.locator('.rv-okd', { hasText: 'Мухтасиб принял' }).count() === 6, 'every accepted text says that Мухтасиб accepted it'); await shot(hq, '9-hq-all');
    await ad.locator('.rv-ad', { hasText: 'Пишите мне' }).locator('button', { hasText: 'Показать' }).click(); await until(async () => /Ты разрешил показать/.test(await ad.locator('.rv-ad', { hasText: 'Пишите мне' }).innerText()), 'the one he let through says so');
    await ad.locator('.rv-ad', { hasText: 'Пишите мне' }).locator('button', { hasText: 'Скрыть' }).click(); await ad.locator('button', { hasText: 'Реклама' }).click(); await until(async () => (await q('select status from lm_svc_reviews where id = $1', [ids[5]]))[0].status === 'hid', 'and hidden again');

    console.log('what people see');
    const g = await open(null); await icon(g, 'study', 'Арабский').click(); await g.locator('.rv-sum').waitFor();
    const t = await g.locator('.rv-box').innerText(); await shot(g, '10-page', true);
    await g.locator('.rv-box .link-btn', { hasText: 'Все' }).click(); const all = await g.locator('.rv-box').innerText();
    ok(/4,8/.test(t) && /6 оценок/.test(t) && /@sosed_3/.test(t), 'the average and the nicks'); ok(/@sosed_0/.test(all) && /Ответ Living Muslim/i.test(all) && /Передали команде/.test(all), '«Все»: the answer of the team');
    ok(!/другой сервис/.test(await g.locator('.rv-box').innerText()), 'the hidden one is not there'); await wide(g, 'page'); await g.locator('.rv-one', { hasText: 'Передали' }).scrollIntoViewIfNeeded(); await shot(g, '10-answer');
    ok(/4,8.*6 оценок/.test(await g.locator('.sp-rate, .sp-facts [data-f=rate]').innerText().then((x) => x.replace(/\s+/g, ' '))), 'the average under the buttons');
    const nl = await open(null, { nosql: true }); await icon(nl, 'study', 'Арабский').click(); await wait(900); ok(!(await nl.locator('.rv-box').count()), 'before the SQL: nothing about reviews');
    const e = await open(crowd[1], { lang: 'en', theme: 'dark', use: { arabic: recent([1]) } }); const ru = (await e.locator('.svt-page').innerText()).split('\n').filter((x) => /[а-яё]/i.test(x) && x !== 'К' /* his own letter */); ok(!ru.length, `no Russian on the English main screen ${ru.slice(0, 5).join(' | ')}`); await shot(e, '11-en-dark', true);
    await icon(e, 'study', 'Arabic').click(); await e.locator('.rv-sum').waitFor();
    ok(!/[а-яё]/i.test((await e.locator('.svs-page').innerText()).replace(/^.*(произнош|слова|темп|Карточки|занятие|Передали).*$/gim, '')), 'no Russian on the English page'); await shot(e, '12-en-page', true);
    await e.locator('.rv-more').first().click(); await e.locator('.rv-one .rv-rep').click(); await until(async () => (await q('select count(*)::int n from lm_svc_review_reports'))[0].n === 1, 'a complaint about a review');
    const er = L.errors.filter((x) => /svc|review/.test(String(x))); ok(!er.length, `no errors ${er.slice(0, 3).join(' | ')}`);
  } catch (e) { fails++; console.log('  ✗', e.message.slice(0, 700)); }
  await br.close(); srv.close(); await L.db.end(); await own.end(); console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
