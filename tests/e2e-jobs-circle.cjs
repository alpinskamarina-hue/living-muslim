// The circle «Работа по миру» on real screens with the real SQL: the owner publishes, a person sees the digest in «Лента», opens a vacancy, joins, asks for the morning
// message; a closed vacancy; English without a Russian word; dark and narrow. The platforms are played.
// Run: local Postgres lmtest with supabase/*.sql, npm run build, then LM_DIST=$PWD/dist node tests/e2e-jobs-circle.cjs
const L = require('./e2e-lib.cjs'), fs = require('fs');
const OUT = (process.env.LM_SHOTS || __dirname + '/shots') + '/jobs-circle/'; fs.mkdirSync(OUT, { recursive: true });
/** LM_PART=1|2|3 runs a third of it (each with its own LM_DB copy, at the same time); without it everything runs. */
const part = (n) => !process.env.LM_PART || process.env.LM_PART === String(n);
const PORT = 5207 + Number(process.env.LM_PART || 0), B = `http://localhost:${PORT}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, m, x) => { console.log(c ? '✓' : '✗', m, c ? '' : x ?? ''); if (!c) bad++; };
const at = Math.floor(Date.now() / 1000) - 7200, ABROAD = { abroad: true }, cz = (i, t, tr, cat, sal, f = ABROAD, g = 'Praha') => ({ id: `cz:${i}`, s: 'cz', t, tr, c: 'Stavby Novák s.r.o.', g, u: `https://up.gov.cz/volna-mista/${i}`, at, ex: at + 2e6, x: 'Nabízíme práci na hlavní pracovní poměr.', l: 'cs', cat: [cat], d: [], f, m: 1, sal: { a: sal, b: sal + 10000, cur: 'CZK', per: 'month', e: [Math.round(sal / 24.6), Math.round((sal + 10000) / 24.6)] } });
const far = (i, t, cat, a, b) => ({ id: `hi:${i}`, s: 'himalayas', t, c: 'Acme', g: '', u: `https://himalayas.app/companies/acme/jobs/${i}`, at, ex: 0, x: 'We are a small remote team.', l: 'en', cat: [cat], d: [], f: {}, sal: { a, b, cur: 'USD', per: 'year', e: [Math.round(a / 1.15), Math.round(b / 1.15)] } });
const EU = [cz(1, 'Svářeč', 'Сварщик', 'welder', 75000, { abroad: true, house: true }), cz(2, 'Instalatér', 'Сантехник', 'plumber', 68000), cz(3, 'Elektrikář', 'Электрик', 'electrician', 62000), cz(4, 'Řidič', 'Водитель', 'driver', 58000), cz(5, 'Kuchař', 'Повар', 'cook', 52000)];
const RE = [far(1, 'Senior Backend Engineer', 'dev', 120000, 160000), far(2, 'Product Designer', 'design', 90000, 120000), far(3, 'Content Writer', 'texts', 50000, 70000)];
const seed = (pg, { lang = 'ru', theme = 'light' } = {}) => pg.addInitScript(([lang, theme]) => { const s = localStorage; if (s.getItem('lm.onb')) return; s.setItem('lm.consent', 'no'); s.setItem('lm.onb', 'done'); s.setItem('lm.ai.hint', '1'); s.setItem('lm.installHide', String(Date.now() + 9e11)); s.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); s.setItem('lm.halal.lang', lang);       s.setItem('qadam.v1', JSON.stringify({ version: 1, joinedAt: '2026-11-01', habits: [], log: {}, prayers: {}, settings: { place: 'Амстердам', lat: 52.37, lng: 4.9, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', me: 'f', path: 'steady', onboarded: true, lang, theme } })); s.setItem('lm.nk.circle', '1'); }, [lang, theme]);
const fits = async (p, m) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${m} fits`);
const shot = async (p, n, full) => { await wait(350); await p.screenshot({ path: `${OUT}${n}.png`, fullPage: full === 2 }); };
const clean = async (p, sel, m) => { const t = await p.locator(sel).first().innerText(), r = t.match(/[^\n]*[А-Яа-яЁё][^\n]*/); ok(!r, `English: ${m} has no Russian`, r?.[0]); };
const later = async (p) => { for (const t of ['Позже', 'Later']) { const b = p.getByText(t, { exact: true }); if (await b.count()) await b.first().click().catch(() => {}); } await wait(400); };
(async () => {
  await L.db.connect(); await L.q('truncate users cascade'); await L.q('delete from circle_posts'); await L.q('delete from jobs_digests'); await L.q('update jobs_digest_cfg set auto = false');
  await L.q(`delete from lm_team`).catch(() => {}); await L.q(`insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing`); await L.q(`insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'`);
  const J = await import('../api/_jobsCircle.js'), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()), past = new Date(Date.now() - 6e5).toISOString();
  const save = (kind, rows) => { const w = J.words(kind, rows); return L.q(`select lm_jobs_digest_save('S', $1::date, $2, $3::timestamptz, $4::jsonb, $5, $6, $7::jsonb) r`, [day, kind, past, JSON.stringify(rows), w.body, w.en, JSON.stringify(w.card)]); };
  const srv = L.server(PORT), br = await L.chromium.launch();
  const open = async (label, p = {}, w = 390) => {
    const pg = await L.phone(br, label); pg.setDefaultTimeout(8000); await pg.setViewportSize({ width: w, height: 844 }); await seed(pg, p); pg.asks = [];
    await pg.addInitScript(() => addEventListener('DOMContentLoaded', () => { const x = document.createElement('style'); x.textContent = '.ai-nudge,.toast{display:none!important}'; document.head.append(x); }));
    await pg.route('**/api/hit**', (r) => (r.request().url().includes('svc=jobs') ? r.fulfill({ json: { rows: r.request().url().includes('set=cz') ? [cz(11, 'Svářeč CO2', 'Сварщик', 'welder', 60000), cz(12, 'Svářeč TIG', 'Сварщик', 'welder', 61000)] : [], hidden: [] } }) : r.fulfill({ json: { ok: true, country: 'NL' } })));
    await pg.route('**/api/ask', async (r) => { const b = r.request().postDataJSON(); pg.asks.push(b); if (b.op === 'katiba' && b.act === 'jobs') { if (!b.again) { await save('remote', RE); await save('europe', EU); } else await save(b.again, EU.slice(1)); return r.fulfill({ json: { made: b.again ? [b.again] : ['remote', 'europe'] } }); } if (b.op === 'soc_auto' && !pg.slow) await L.q(`select lm_soc_auto_set('S', $1, 'ok', '')`, [b.id]); return r.fulfill({ json: {} }); });
    return pg;
  };
  try {
    const O = await open('O');
    const c = { sub: L.uidOf('owner@test.dev'), email: 'owner@test.dev', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }, tok = `h.${Buffer.from(JSON.stringify(c)).toString('base64url')}.s`;
    await L.q(`insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, '{}') on conflict do nothing`, [c.sub, c.email]);
    await O.addInitScript(([t, id]) => localStorage.setItem('lm.auth', JSON.stringify({ access_token: t, refresh_token: 'r.owner@test.dev', expires_at: Date.now() + 36e5, user: { id, email: 'owner@test.dev' } })), [tok, c.sub]);
    await O.goto(`${B}/app/`); await wait(3000); await later(O); await O.goto(`${B}/app/?go=katiba&jobs=1`); await O.locator('.hjc').waitFor({ timeout: 15000 });
    await O.getByText('Собрать подборки сейчас').click(); await O.locator('.hjc .jcx-ad').nth(1).waitFor(); ok(await O.getByText('Две подборки готовы').count() === 1, 'the owner sees two digests');
    await shot(O, '8-hq', 2); await fits(O, 'the room');
    await O.locator('.hjc .jcx-ad').nth(1).getByText('Посмотреть').click(); await O.locator('.lm-newsov.jcx .jcx-ad').first().waitFor(); ok(await O.locator('.lm-newsov.jcx .jcx-ad').count() > 2, '«Посмотреть» shows it without publishing'); await shot(O, '8b-look'); await O.goBack(); await wait(400);
    await O.locator('.hjc .jcx-ad').nth(0).getByText('Заменить').click(); await O.getByText('Готово, выбрала другие.').waitFor(); ok(O.asks.some((x) => x.again), '«Заменить» asks for another choice'); await save('remote', RE); await save('europe', EU); await O.goto(`${B}/app/?go=katiba&jobs=1`); await O.locator('.hjc .jcx-ad').nth(1).waitFor();
    for (let i = 0; i < 2; i++) { await O.locator('.hjc .jb-green', { hasText: 'Опубликовать' }).first().click(); await wait(700); }
    ok(O.dialogs.length >= 2 && O.dialogs[0].includes('база настоящая'), 'a test link warns before publishing', O.dialogs); ok((await L.q(`select 1 from circle_posts where by_k = 'jobs'`)).length === 2 && await O.getByText('Опубликовано ✓').count() === 2, 'both are published');
    await O.locator('.hjc [role=switch]').click(); await wait(400); ok((await L.q('select auto from jobs_digest_cfg'))[0].auto === true, '«Выходить без меня»'); await O.context().close();

    const person = async (lang, theme, w, name) => {
      const e = lang === 'en', T = (r, x) => (e ? x : r), n = `${lang}-${theme}-${w}`, p = await open(name, { lang, theme }, w);
      await p.goto(`${B}/app/?go=feed`); await wait(1500); if (!(await p.locator('.cf-feed').count())) { await p.locator('nav.nav button', { hasText: T('Круг', 'Circle') }).first().click(); await wait(1500); } const seg = p.locator('.cf-seg button').first(); if (await seg.count()) await seg.click();
      await p.locator('.jcx-hero').first().waitFor(); await shot(p, `1-feed-${n}`); await fits(p, `${n}: the feed`);
      await p.locator('.cf-only button', { hasText: T('Работа', 'Work') }).click(); await wait(300); ok(await p.locator('.jcx-hero').count() === 2, `${n}: the button «Работа» keeps the two digests`); await shot(p, `1b-filter-${n}`, true); if (e) await clean(p, '.cf-feed', 'the feed');
      await p.locator('.jcx', { has: p.locator('.jcx-hero.europe') }).locator('.jb-green').first().click(); const d = p.locator('.lm-newsov.jcx'); await d.locator('.jcx-ad').nth(4).waitFor(); await shot(p, `3-digest-${n}`, true); await fits(p, `${n}: the digest`); if (e) await clean(p, '.lm-newsov.jcx', 'the digest');
      ok(await d.locator('.jcx-src a').count() === 5, `${n}: every vacancy names its source`);
      await d.locator('.jcx-ad button').first().click(); await p.locator('.jb').waitFor(); await wait(500); await shot(p, `4-ad-${n}`, true); ok((await p.locator('.jb').innerText()).includes('Stavby'), `${n}: the vacancy opens inside «Работа»`);
      await p.locator('.jb .tb-back').first().click(); await wait(900); ok(await p.locator('.lm-newsov.jcx .jcx-ad').count() === 5, `${n}: «Назад» leads to the digest`); await p.goBack(); await wait(500);
      await p.locator('.jcx-top').waitFor(); await shot(p, `2-before-${n}`); if (e) await clean(p, '.oc-page.jcx', 'before joining'); await p.getByText(T('Вступить', 'Join'), { exact: true }).first().click(); await p.locator('.jcx-seg').waitFor(); await wait(300); const cnt = (await L.q('select count(*)::int n from jobs_members'))[0].n; ok((await p.locator('.jcx-name small').innerText()).startsWith(`${cnt} `) && await p.locator('.jcx-join').count() === 0, `${n}: joined, the number of people is real`, cnt); await shot(p, `2-circle-${n}`, true); await fits(p, `${n}: the circle`); if (e) await clean(p, '.oc-page.jcx', 'the circle');
      await p.locator('.jcx-seg button').nth(1).click(); await p.locator('.jt-in textarea').waitFor(); await wait(500); if (e) await clean(p, '.jcx-chat', 'the chat'); await shot(p, `12-empty-${n}`); ok(await p.evaluate(() => Math.abs(document.querySelector('.jt-in').getBoundingClientRect().bottom - document.querySelector('.nav').getBoundingClientRect().top) < 12), `${n}: the field stands on the menu`); await fits(p, `${n}: the chat`); await p.locator('.jcx-seg button').first().click();
      await p.locator('.jcx-name').click(); await p.locator('.jcx-abt').waitFor(); await shot(p, `13-about-${n}`, true); await fits(p, `${n}: about`); if (e) await clean(p, '.lm-newsov.jcx', 'about');
      await p.getByText(T('Присылать в Личные', 'Send to my chats')).first().click(); await p.locator('.jcx-h').waitFor(); await shot(p, `5-sub-${n}`, true); await fits(p, `${n}: what to send`); if (e) await clean(p, '.lm-newsov.jcx:last-of-type', 'what to send');
      await p.locator('.lm-newsov .tb-gold').click(); await wait(700); ok(await p.getByText(T('Чтобы получать сообщения, нужен ник', 'You need a nick to get messages')).count() > 0, `${n}: a nick is asked first`);
      return p;
    };
    if (part(1)) {
    const A = await person('ru', 'light', 390, 'A'); await person('en', 'dark', 340, 'E').then((p) => p.context().close());
    // with a nick: the chat «Работа» at once
    await A.evaluate(async () => { /* the profile is made by the server below */ });
    const inp = A.locator('.nk-pick input, .nkp input, [role=dialog] input').first(); if (await inp.count()) { await inp.fill('timur_k'); await wait(900); await shot(A, '5b-nick'); const b = A.locator('[role=dialog] button, .nk-pick button, .nkp button').filter({ hasText: /Сохранить|Готово|Взять|Дальше|Беру/ }).first(); await b.click(); await wait(2500); await later(A); await wait(600); }
    await shot(A, '6-chat', true); const row = (await L.q('select a from job_chat').catch(() => [])); ok(await A.locator('.jc').count() === 1 && row[0]?.a.dg?.r === true, 'the chat «Работа» opens with the vacancies of the digests', await A.locator('body').innerText().then((t) => t.slice(0, 300))); console.log('the wish', JSON.stringify(row));
    }
    // one vacancy to a friend: the sheet over the digest, and what the friend sees without signing in
    if (part(2)) { const S = await open('S'); await S.goto(`${B}/app/?go=jobscircle`); await S.locator('.jcx-hero.europe').click(); await S.locator('.lm-newsov .jcx-ad').nth(1).getByText('Поделиться').click(); await S.locator('.hs-sheet .hs-apps').waitFor(); await shot(S, '10-share');
      ok((await S.locator('.hs-pc-bd').innerText()).includes('Сантехник') && await S.locator('.hs-sheet').getByText('WhatsApp').isVisible(), 'one vacancy: the sheet names it');
      await S.evaluate(() => { window.open = (u) => { window.__u = u; return null; }; }); await S.locator('.hs-sheet').getByText('WhatsApp').click(); const t = decodeURIComponent((await S.evaluate(() => window.__u)).split('text=')[1]), to = new URL(t.match(/https?:\S+/)[0]); ok(t.startsWith('Вакансия: Сантехник. Praha, Чехия') && to.pathname === '/jobs/app' && to.searchParams.get('v') === 'cz:2', 'WhatsApp gets the name and the link', t); await S.context().close();
      for (const [lang, w, gone] of [['ru', 390], ['en', 340], ['ru', 390, 1]]) {
        const F = await open(`F${lang}${w}${gone || ''}`, { lang }, w); await F.route('**/api/hit**', (r) => (r.request().url().includes('svc=jobs') ? r.fulfill({ json: { rows: gone ? [] : r.request().url().includes('set=circle') ? EU : [], hid: [] } }) : r.fulfill({ json: { ok: true, country: 'NL' } })));
        await F.route((u) => /\/jobs\/app$/.test(u.pathname), (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync((process.env.LM_DIST || 'dist') + '/app/index.html', 'utf8').replace('data-page="app"', 'data-page="jobs"') })); // as vercel.json sends it
        await F.goto(`${B}${lang === 'en' ? '/en' : ''}/jobs/app${to.search}`);
        if (gone) { await F.getByText('Вакансии уже нет в списке').waitFor(); ok(await F.getByText('Открыть на Úřad práce ČR ↗').getAttribute('href') === EU[1].u, 'gone: the way to the source'); await shot(F, '11-gone'); await F.getByText('Похожие вакансии').click(); await F.locator('.jb-nav').waitFor(); ok(true, 'gone: similar ones'); }
        else { await F.locator('.jb .tb-h1', { hasText: lang === 'en' ? 'Plumber' : 'Сантехник' }).waitFor(); await shot(F, `11-friend-${lang}`); await fits(F, `the friend ${lang}`); ok(await F.locator('.jb-share').count() === 1, `the friend ${lang}: this very vacancy opens, and can be passed on`); await F.locator('.jb .tb-back').click(); await wait(300); ok(await F.locator('.jb').isVisible(), `the friend ${lang}: «Назад» leads into «Работа»`); }
        await F.context().close();
      } }
    // the common chat of three people: a check first, an answer, no phones and links, a complaint, leaving
    if (part(3)) { const chat = async (name, nm) => { const p = await open(name); await p.goto(`${B}/app/?go=jobscircle`); await p.locator('.jcx-join').click(); await p.locator('.jcx-seg').waitFor(); await L.q(`update users set name = $1, color = '#8a4b2c' where uid = $2`, [nm, await p.evaluate(() => Object.values(localStorage).map((v) => { try { return JSON.parse(v); } catch { return null; } }).find((v) => v && v.uid && v.token).uid)]); await p.locator('.jcx-seg button').nth(1).click(); await p.locator('.jt-in textarea').waitFor(); return p; };
      const say = async (p, t) => { await p.locator('.jt-in textarea').fill(t); await p.locator('.jt-in .soc-in-r button').click(); await wait(900); };
      const X = await chat('X', 'Тимур'), Y = await chat('Y', 'Исмаил');
      X.slow = true; await say(X, 'Ассаляму алейкум! Кто-нибудь работал сварщиком в Чехии? Дают ли время на намаз?'); ok(await X.getByText('Мухтасиб проверяет').count() === 1, 'chat: first it is checked'); await Y.reload(); await wait(1500);
      const id = (await L.q(`select max(id)::int id from soc_comments where k = 'j'`))[0].id; await L.q(`select lm_soc_auto_set('S', $1, 'ok', '')`, [id]); X.slow = false;
      await Y.goto(`${B}/app/?go=jobscircle`); await Y.locator('.jcx-seg .dm-segn').waitFor(); ok(await Y.locator('.jcx-seg .dm-segn').innerText() === '1', 'chat: the number of new ones'); await shot(Y, '14-new');
      await Y.locator('.jcx-seg button').nth(1).click(); await Y.locator('.jt-b').first().click(); await Y.getByText('Ответить', { exact: true }).click(); await say(Y, 'Ва алейкум ассалям. Я в Брно второй год. В обед отпускают, на джума договорился сам.');
      ok(await Y.locator('.jt-m.me .jt-re').count() === 1, 'chat: the answer names what it answers'); ok((await L.q(`select 1 from soc_notes where k = 'j' and kind = 're'`)).length === 1, 'chat: the person is told');
      await say(Y, 'Звони +420 777 123 456'); ok(await Y.getByText('Телефон здесь отправить нельзя').count() === 1, 'chat: no phones'); await shot(Y, '15-phone'); await say(Y, 'Смотри jobs-super.com'); ok(await Y.getByText('Ссылки, почту и ники').count() === 1, 'chat: no links');
      await X.reload(); await wait(1200); if (!(await X.locator('.jt').count())) { await X.goto(`${B}/app/?go=jobscircle&talk=1`); await X.locator('.jt-m').nth(1).waitFor(); } await X.locator('.jt-m:not(.me) .jt-b').first().click(); await shot(X, '16-talk'); ok(await X.evaluate(() => { const r = document.querySelector('.jt-in').getBoundingClientRect(), n = document.querySelector('.nav').getBoundingClientRect(), t = document.querySelector('.jcx-seg').getBoundingClientRect(); return Math.abs(r.bottom - n.top) < 12 && t.top >= 0; }), 'chat: the field stands on the menu, the tabs stay on top'); await X.getByText('Пожаловаться', { exact: true }).click(); await wait(500); ok(await X.getByText('жалоба отправлена').count() === 1 && (await L.q(`select reports from soc_comments where k = 'j' and reports > 0`)).length === 1, 'chat: a complaint');
      await X.locator('.jcx-name').click(); await X.locator('.jcx-abt').waitFor(); await X.locator('[role=switch]').first().click(); await wait(500); ok((await L.q('select 1 from jobs_members where mute')).length === 1, 'about: «Без звука»'); await X.getByText('Пригласить друга').click(); await wait(600); await shot(X, '17-invite'); await X.goBack(); await wait(400);
      const was = (await L.q('select count(*)::int n from jobs_members'))[0].n; await X.locator('.jcx-out').click(); await X.locator('.jcx-join').waitFor(); ok((await L.q('select count(*)::int n from jobs_members'))[0].n === was - 1, 'about: left, one less');
      await Y.goto(`${B}/app/?go=chats`); await wait(1500); await Y.locator('nav.nav button', { hasText: 'Круг' }).first().click().catch(() => {}); await wait(800); const cs = Y.locator('.cf-seg button').nth(1); if (await cs.count()) await cs.click(); await wait(600); ok(await Y.locator('.cf-pinned').getByText('Работа по миру').count() === 1, 'the circle stands in «Чаты»'); await shot(Y, '18-chats'); await X.context().close(); await Y.context().close(); }
    // a laptop and a tablet: next to the menu, in one column, nothing under it
    if (part(2)) for (const [w, lang, theme] of [[1440, 'ru', 'light'], [820, 'en', 'dark']]) {
      const n = `desk-${w}`, D = await open(`D${w}`, { lang, theme }, w), inside = async (m) => { const r = await D.evaluate(() => { const x = [...document.querySelectorAll('.lm-newsov > .page')].pop().getBoundingClientRect(), nav = document.querySelector('.nav').getBoundingClientRect(); return [nav.right, x.left, x.right, x.width, innerWidth]; }); ok(r[1] >= r[0] - 1 && r[2] <= r[4] + 1 && r[3] <= 761, `${n}: ${m} stands next to the menu`, r); await fits(D, `${n}: ${m}`); };
      await D.goto(`${B}/app/?go=jobscircle`); await D.locator('.jcx-hero.europe').waitFor(); await shot(D, `9-circle-${n}`);
      await D.locator('.jcx-hero.europe').click(); await D.locator('.lm-newsov .jcx-ad').nth(4).waitFor(); await inside('the digest'); await shot(D, `9-digest-${n}`);
      await D.locator('.lm-newsov .jcx-ad button').first().click(); await D.locator('.jb').waitFor(); await shot(D, `9-ad-${n}`); await D.locator('.jb .tb-back').first().click(); await D.locator('.lm-newsov .jcx-ad').first().waitFor(); await D.goBack(); await wait(500);
      await D.locator('.jcx-join').click(); await D.locator('.jcx-seg button').nth(1).click(); await D.locator('.jt-in textarea').waitFor(); await wait(400); await shot(D, `9-talk-${n}`); await fits(D, `${n}: the chat`); await D.locator('.jcx-name').click(); await D.locator('.jcx-abt').waitFor(); await inside('about'); await shot(D, `9-about-${n}`);
      await D.getByText(lang === 'en' ? 'Send to my chats' : 'Присылать в Личные').first().click(); await D.locator('.jcx-h').waitFor(); await inside('what to send'); await shot(D, `9-sub-${n}`); await D.context().close();
    }
    // closed
    if (part(3)) {
    await L.q(`select lm_jobs_digest_off('S', id, '["cz:1","cz:2"]'::jsonb) from jobs_digests where kind = 'europe'`);
    const C = await open('C', { theme: 'dark' }); await C.goto(`${B}/app/?go=jobscircle`); await C.locator('.jcx-hero.europe').waitFor(); await C.locator('.jcx-hero.europe').click(); await C.locator('.jcx-ad.off').nth(1).waitFor(); await wait(600); ok(await C.getByText('Похожие вакансии: 2').count() >= 1, 'a closed one is dim and offers similar ones'); await shot(C, '7-closed', true);
    await C.getByText('Похожие вакансии: 2').first().click(); await C.locator('.jb-card').first().waitFor(); ok(await C.locator('.jb-card').count() === 2, 'similar ones in «Работа»');
    }
  } catch (e) { ok(false, `stopped: ${e.message.slice(0, 400)}`); for (const c of br.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}stop-${p.label}.png` }).catch(() => {}); }
  const er = [...new Set(L.errors)].filter((x) => /PAGEERR|jobs_/.test(x)); ok(!er.length, 'no errors', er);
  await br.close(); srv.close(); await L.db.end(); console.log(bad ? `${bad} FAIL` : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
