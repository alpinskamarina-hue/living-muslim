// «Марьям Катиба» (supabase/katiba.sql, api/_katiba.js): the owner sees the morning drafts in «Для владельца» → Катиба,
// changes one with «Поправить» (the model is faked here), publishes; a brother sees the main circle pinned first in
// «Круги» with Katiba's line, opens it and sees her post with the picture card and the button; mute.
// Needs lmtest with open-circles.sql, posts.sql, hakim.sql and katiba.sql.
// Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-katiba.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/katiba/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5199, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
const nav = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).click(); await wait(1200); };
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

async function signup(pg, name, email) {
  await pg.goto(BASE + '/');
  const f = pg.locator('.js-signup').first();
  await f.locator('input[name=name]').fill(name);
  await f.locator('input[name=email]').fill(email);
  await f.locator('button[type=submit]').click();
  await f.locator('input[name=code]').waitFor({ timeout: 5000 });
  await f.locator('input[name=code]').fill(L.CODE);
  await f.locator('button[type=submit]').click();
  await pg.waitForURL('**/app/**', { timeout: 8000 });
  await wait(2500);
  for (const t of ['Пропустить', 'Не сейчас', 'Позже']) { const b = pg.locator('button', { hasText: t }); if (await b.count()) await b.first().click().catch(() => {}); }
}
const pickGender = async (pg, t) => { const b = pg.locator('.oc-gender button', { hasText: t }); if (await b.count()) { await b.first().click(); await wait(1500); } };

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from circle_posts');
  await L.q('delete from katiba_drafts');
  await L.q("update katiba_cfg set cfg = '{}'::jsonb");
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  // This morning's drafts, as api/_katiba.js saves them (one already due, one later today).
  await L.q(`insert into katiba_drafts(day, at, kind, body, en, link, card, push, topic) values
    ((now() at time zone 'Europe/Amsterdam')::date, now() - interval '5 minutes', 'new',
     E'«Языки» теперь на одном экране 📚\\nОткрыл, и сразу видно занятие на сегодня. Можно начать с нуля или со своего уровня. Арабский и английский бесплатно.',
     E'Languages, now on one screen 📚\\nOpen it and today''s lesson is right there. Start from zero or from your level. Arabic and English, free.',
     '{"l":"Открыть Языки","l_en":"Open Languages","u":"/english"}', '{"t":"Языки","s":"Занятие на сегодня · 10 минут","t_en":"Languages","s_en":"Today''s lesson · 10 min","ic":"📚","tone":"green"}', true, 'languages'),
    ((now() at time zone 'Europe/Amsterdam')::date, now() + interval '3 hours', 'svc',
     E'Халяль или нет? Наведи камеру\\nСканер читает штрихкод и показывает состав и знаки халяль. Если знака нет, подскажет, на что смотреть.',
     E'Halal or not? Point your camera\\nThe scanner reads the barcode and shows the ingredients and halal marks.',
     '{"l":"Открыть сканер","l_en":"Open the scanner","u":"/halal"}', '{"t":"Халяль-сканер","s":"Штрихкод → состав","t_en":"Halal scanner","s_en":"Barcode → ingredients","ic":"☪","tone":"blue"}', false, 'halal')`);
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    // 1. The owner: «Для владельца» → Катиба
    const O = await L.phone(br, 'O');
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'katiba') return rt.fulfill({ status: 204 });
      if (b.act === 'rewrite') {
        await L.q(`update katiba_drafts set body = E'Халяль или нет? Наведи камеру 📷\\nСканер прочтёт штрихкод и покажет состав. Ответ можно сразу отправить другу в WhatsApp.', edited = now() where id = $1`, [b.id]);
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ draft: { id: b.id }, reply: 'Сделала короче и добавила про WhatsApp, на обоих языках.' }) });
      }
      return rt.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"act"}' });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.goto(BASE + '/app/?go=katiba'); await wait(3000);
    check(await O.locator('.adm-tabs button[aria-pressed="true"]', { hasText: 'Катиба' }).count() === 1, 'a push link opens «Для владельца» on Катиба');
    check(await O.locator('.kt-dr').count() === 2, 'two drafts of this morning');
    check(await O.locator('.kt-dr .ps-pic', { hasText: 'Языки' }).count() === 1, 'the picture card is shown in the draft');
    await shot(O, 'kt-1-drafts', true);
    await O.locator('.kt-dr').nth(1).locator('.kt-lang button', { hasText: 'EN' }).click(); await wait(300);
    check(await O.locator('.kt-dr').nth(1).locator('.kt-prev', { hasText: 'Halal or not' }).count() === 1, 'EN preview');
    await O.locator('.kt-dr').nth(1).locator('.kt-lang button', { hasText: 'RU' }).click();
    await O.locator('.kt-dr').nth(1).locator('.kt-acts button', { hasText: 'Поправить' }).click(); await wait(300);
    await O.locator('.kt-fix .kt-chips button', { hasText: 'Короче' }).click(); await wait(1800);
    check(await O.locator('.kt-fix p.her', { hasText: 'Сделала короче' }).count() === 1, 'Katiba answers after «Короче»');
    check(await O.locator('.kt-dr').nth(1).locator('.kt-prev', { hasText: 'WhatsApp' }).count() === 1, 'the draft shows the new text');
    await O.locator('.kt-fix .kt-chips button', { hasText: 'Только братьям' }).click(); await wait(1200);
    check((await L.q("select who from katiba_drafts where kind = 'svc'"))[0].who === 'brothers', 'db: «Только братьям» saved');
    await O.locator('.kt-fix .kt-chips button', { hasText: 'Всем' }).click(); await wait(1200);
    await shot(O, 'kt-2-fix', true);
    // publish the due one now
    await O.locator('.kt-dr').first().locator('.kt-acts button.p').click(); await wait(2000);
    const posts = await L.q("select id, by_k, push, en is not null en, card->>'t' t from circle_posts where code is null");
    check(posts.length === 1 && posts[0].by_k === 'katiba' && posts[0].push && posts[0].en && posts[0].t === 'Языки', 'db: Katiba\'s post is in the common circle with EN, card and push');
    check(await O.locator('.kt-dr.st-published').count() === 1, 'the draft shows «вышел» with counters');
    await O.locator('.kt-tabs button', { hasText: 'Настройки' }).click(); await wait(600);
    await O.locator('.kt-set .kt-seg button', { hasText: '2' }).click(); await wait(800);
    check((await L.q('select cfg from katiba_cfg'))[0].cfg.n === 2, 'db: posts a day = 2');
    await shot(O, 'kt-3-settings', true);
    await O.locator('.kt-tabs button', { hasText: 'Как зашли' }).click(); await wait(600);
    check(await O.locator('.kt-st').count() === 1, 'stats list the post');

    // 2. A brother with his own circle: the main circle pinned first
    const A = await L.phone(br, 'A');
    await A.addInitScript(() => { const u = navigator.userAgent.replace('Headless', ''); Object.defineProperty(navigator, 'webdriver', { get: () => false }); Object.defineProperty(navigator, 'userAgent', { get: () => u }); }); // «видели» counts people only
    await signup(A, 'Абдулла', 'a-kat@test.lm');
    await nav(A, 'Круг');
    await pickGender(A, 'Я брат');
    await A.locator('.oc-seg button', { hasText: 'Создать свой' }).click(); await wait(500);
    await A.locator('.cl-kinds button', { hasText: 'Своё' }).first().click();
    await A.locator('.cl-name input').fill('Фаджр в мечети');
    await A.locator('button', { hasText: 'Создать круг' }).click(); await wait(3500);
    await A.goBack().catch(() => {}); await wait(800);
    if (!(await A.locator('.wa-rows').count())) { await nav(A, 'Сегодня'); await nav(A, 'Круг'); }
    await wait(1500);
    const first = A.locator('.wa-rows > button').first();
    check(await first.evaluate((e) => e.classList.contains('lm-main')), 'Living Muslim is the first row');
    check(await first.locator('b', { hasText: 'Марьям Катиба' }).count() === 1, 'its line shows Katiba\'s last post');
    await A.locator('.wa-filt button', { hasText: 'Непрочитанные' }).click().catch(() => {}); await wait(400);
    check(await A.locator('.wa-rows > button.lm-main').count() === 1, 'still first with a filter');
    await A.locator('.wa-filt button', { hasText: 'Все' }).click().catch(() => {});
    await shot(A, 'kt-4-circles');
    await first.click(); await wait(2500);
    await A.locator('.ps-tabs button', { hasText: 'Посты' }).click().catch(() => {}); await wait(800);
    const card = A.locator('.ps-card', { hasText: 'Языки' });
    check(await card.locator('.kt-face').count() === 1 && await card.locator('.ps-by b', { hasText: 'Марьям Катиба' }).count() === 1, 'the post is signed by Марьям Катиба');
    check(await card.locator('.ps-pic').count() === 1 && await card.locator('.ps-link', { hasText: 'Открыть Языки' }).count() === 1, 'picture card and the button');
    await shot(A, 'kt-5-post', true);
    await wait(1000);
    check((await L.q('select views from circle_posts where code is null'))[0].views === 1, 'db: «видели» counted once for the brother');
    await A.locator('.lm-mainnote button', { hasText: 'Без звука' }).click(); await wait(400);
    check(await A.evaluate(() => localStorage.getItem('lm.commonMute')) === '1', 'mute is kept on the phone');
    check(await A.locator('.lm-mainnote button', { hasText: 'Включить звук' }).count() === 1, 'button turns into «Включить звук»');
  } catch (e) {
    console.log('FAILED', e.message); fails++;
  } finally {
    await br.close(); srv.close(); await L.db.end();
    const errs = L.errors.filter((e) => !/lm_push|lm_hit|lm_err|lm_use|lm_ai|lm_svc|lm_move|lm_backup|lm_fb|lm_ref|lm_founder|lm_mail|404/.test(e));
    if (errs.length) { console.log('errors:'); errs.slice(0, 25).forEach((e) => console.log('  ', e)); }
    console.log(fails ? `${fails} FAILED` : 'ALL OK');
    process.exit(fails ? 1 : 0);
  }
})();
