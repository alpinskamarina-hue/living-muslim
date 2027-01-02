// «Сафир · соцсети» (supabase/safir.sql, api/_safir.js, components/AdminSafir.tsx): the owner hires Сафир, sees the
// plan of the week («Решить» and the room), approves it, sees the script with the storyboard, picks the video model and
// presses «Снимать» (the server is faked here), checks the ready video and presses «Опубликовать» (time and places),
// sees what went out with links, checks the Telegram channel, changes the money limit and the rules.
// Needs lmtest with admin.sql, push.sql, khabar.sql, safir.sql.
// Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-safir.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/safir/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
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

// What api/_safir.js saves: the plan of the next week (Amsterdam).
const PLAN = `insert into safir_items(week, at, kind, plats, topic, idea, src, link, model, dur, est, status) values
  (current_date + 7, now() + interval '6 days 2 hours', 'reel', '{ig,yt,tg}', '4 дела в пятницу', 'Гусль, сура Кахф, салават, дуа в последний час: короткий ролик с мечетью на закате.', 'svc', '/prayer', 'google/veo-3.1-lite-generate-001', 8, 0.32, 'plan'),
  (current_date + 7, now() + interval '4 days 1 hour', 'reel', '{ig,yt,tg}', 'Халяль-сканер за 5 секунд', 'Руки в магазине, штрихкод, спокойный свет.', 'svc', '/halal', 'google/veo-3.1-lite-generate-001', 8, 0.32, 'plan'),
  (current_date + 7, now() + interval '3 days', 'tg', '{tg}', 'Аят дня: облегчение', 'Сура Аш-Шарх 94:5 и короткая мысль.', 'ayah', '/quran', '', 0, 0, 'plan'),
  (current_date + 7, now() + interval '5 days', 'tg', '{tg}', 'Хадис о пятнице', 'Короткий хадис с источником.', 'hadith', '/prayer', '', 0, 0, 'plan')`;
// «Подтверди согласие» covers the screen for a new account: tick both and go on.
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from safir_items');
  await L.q(`update safir_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb, tok = '{}'::jsonb`);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from lm_team'); // team.sql seeds a «super» placeholder: the owner is then lm_admins
  await L.q("delete from visits where utm like 's%'");
  const srv = L.server(PORT);
  // the mocks of api/ask write on their own connection: L.q shares the client with the RPC transactions (set local role)
  const M = new (require('pg').Client)({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
  await M.connect();
  const mq = async (sql, a) => (await M.query(sql, a)).rows;
  const br = await L.chromium.launch();
  const ops = [];
  try {
    const O = await L.phone(br, 'O');
    await O.context().route(/blob\.test/, (rt) => (rt.request().url().endsWith('.mp4') ? rt.fulfill({ status: 404 }) : rt.fulfill({ status: 200, contentType: 'image/png', body: PNG })));
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'safir') return rt.fulfill({ status: 204 });
      ops.push(b.act);
      const ok = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
      if (b.act === 'plan') {
        if (!(await mq('select count(*)::int n from safir_items'))[0].n) {
          await mq(PLAN);
          await mq(`update safir_cfg set st = st || jsonb_build_object('plan_week', (current_date + 7)::text, 'plan_at', now(), 'plan_say', 'Неделя про пятницу и пользу приложения.')`);
          return ok({ r: 'planned 4' });
        }
        return ok({ r: 'planned' });
      }
      if (b.act === 'run') {
        // the cron writes the scripts of the approved items and draws the frames
        await mq(`update safir_items set status = 'script', cost = cost + 0.08, script = jsonb_build_object('title', 'Пятница: 4 дела', 'hook', 'Мечеть на закате, свет в окнах',
          'caption', 'Пятница — лучший день недели. Вот четыре дела, которые легко не пропустить.', 'caption_en', 'Friday is the best day of the week.', 'tags', '["джума","пятница","islam"]'::jsonb,
          'frames', jsonb_build_array(jsonb_build_object('t', '0–2 с', 'd', 'Рассвет над куполом', 'prompt', 'dome at dawn', 'img', 'https://blob.test/safir/' || id || '-f1.png'),
                                      jsonb_build_object('t', '2–5 с', 'd', 'Руки открывают мусхаф', 'prompt', 'hands open a closed book', 'img', 'https://blob.test/safir/' || id || '-f2.png'),
                                      jsonb_build_object('t', '5–8 с', 'd', 'Люди со спины идут к мечети', 'prompt', 'people from behind', 'img', 'https://blob.test/safir/' || id || '-f3.png')),
          'video_prompt', 'A calm mosque at sunset, slow dolly in, no people close up, no text.') where kind = 'reel' and status = 'todo'`);
        await mq(`update safir_items set status = 'script', media = jsonb_build_object('img', 'https://blob.test/safir/' || id || '-tg.png'),
          script = jsonb_build_object('text', E'Аят дня. Если сегодня тяжело, это не навсегда.\\n\\nliving-muslim.app/quran?src=s' || id) where kind = 'tg' and status = 'todo'`);
        return ok({ r: 'ok' });
      }
      if (b.act === 'shoot') {
        const d = (await mq('select model, dur from safir_items where id = $1', [b.id]))[0];
        await mq(`update safir_items set status = 'shoot', cost = cost + 0.24, media = media || '{"job":{"op":"x"}}' where id = $1`, [b.id]);
        return ok({ ok: true, est: d.model.includes('seedance-2.5') ? 6.93 : 0.24 });
      }
      if (b.act === 'tg') {
        await mq(`update safir_cfg set st = st || jsonb_build_object('tg', jsonb_build_object('ok', true, 'title', 'Living Muslim', 'bot', 'livingmuslim_bot', 'chat', $1::text))`, [b.chat]);
        return ok({ ok: true, title: 'Living Muslim', bot: 'livingmuslim_bot' });
      }
      if (b.act === 'fit') {
        if (b.net === 'yt') await mq(`update safir_items set script = script || jsonb_build_object('net', coalesce(script->'net', '{}') || '{"yt":{"title":"Четыре дела пятницы","desc":"Коротко о пятнице."}}') where id = $1`, [b.id]);
        return ok({ ok: true });
      }
      if (b.act === 'dup') {
        await mq(`insert into safir_items(week, at, kind, plats, topic, idea, src, link, model, dur, est, status, script, media)
          select week, at + interval '1 day', kind, plats, topic, idea, src, link, model, dur, est, 'script', script, media from safir_items where id = $1`, [b.id]);
        return ok({ ok: true });
      }
      if (b.act === 'av') {
        const d = (await mq('select script, media from safir_items where id = $1', [b.id]))[0];
        const sc = {};
        if (b.sound) sc.sound = { ...b.sound, own: true };
        if (b.subs) sc.subs = { ...(d.script.subs || {}), ...b.subs, own: true };
        await mq(`update safir_items set script = script || $2::jsonb, media = media || '{"mix":"todo"}' where id = $1`, [b.id, JSON.stringify(sc)]);
        return ok({ ok: true, mix: 'todo' });
      }
      if (b.act === 'subsfit') {
        await mq(`update safir_items set script = jsonb_set(script, '{subs,lines}', '[{"a":0,"b":4,"t":"Two seconds at the shop"},{"a":4,"b":8,"t":"Halal or not: you know"}]'::jsonb) where id = $1`, [b.id]);
        return ok({ ok: true });
      }
      if (b.act === 'auth') return ok({ error: 'noapp' });
      return rt.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"act"}' });
    });
    await O.addLocatorHandler(O.locator('.cs-sheet'), () => consent(O));
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. Hire
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    check(await O.locator('.hq-room.r-safir').count() === 1, 'a push link opens Сафир\'s room');
    check(await O.locator('.sf-hire').count() === 1, 'not hired yet: the hire screen');
    check(await O.locator('.sf-place').count() === 4, 'four places: Instagram, Facebook, YouTube, Telegram');
    await O.locator('.sf-place', { hasText: 'YouTube' }).click(); await wait(300);
    check(await O.locator('.sf-how code', { hasText: 'living-muslim.app/safir/yt' }).count() === 1, 'YouTube: the steps with the return address');
    await shot(O, 'sf-1-hire', true);
    await O.locator('.hq-rule', { hasText: 'Деньги' }).locator('button', { hasText: '$15' }).click();
    await O.locator('button', { hasText: 'Нанять Сафира' }).click(); await wait(3500);
    const cfg = (await L.q('select cfg from safir_cfg'))[0].cfg;
    check(cfg.hired === true && cfg.budget === 15, 'db: hired, limit $15');
    check(!ops.includes('plan'), 'hiring does not make a plan by itself');

    // 2. The plan of the week
    await O.locator('.sf-room .hk-tabs button', { hasText: 'План' }).click(); await wait(400);
    await O.locator('button', { hasText: 'Составить план сейчас' }).click(); await wait(2500);
    check(ops.includes('plan'), 'the button asks for the plan');
    check(await O.locator('.sf-plan .sfp-row').count() === 4, 'the plan: 4 lines');
    check(await O.locator('.sf-plan', { hasText: 'Неделя про пятницу' }).count() === 1, 'the idea of the week');
    await shot(O, 'sf-2-plan', true);
    await O.locator('.sf-plan .sfp-item', { hasText: 'Хадис о пятнице' }).locator('.sfp-row').click(); await wait(400);
    await O.locator('.sf-plan .sfp-item', { hasText: 'Хадис о пятнице' }).locator('.sfp-bar button', { hasText: 'Убрать' }).click(); await wait(1500);
    check((await L.q("select status from safir_items where topic = 'Хадис о пятнице'"))[0].status === 'skip', 'db: one item removed');
    await O.locator('.sf-plan button', { hasText: 'Утвердить план' }).click(); await wait(2000);
    const st1 = await L.q("select status, count(*)::int n from safir_items group by status order by status");
    check(st1.find((x) => x.status === 'todo')?.n === 3, `db: 3 approved (${JSON.stringify(st1)})`);

    // 3. «Публикации»: the drafts come, the reel: storyboard, models, «Снимать»
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Публикации' }).click(); await wait(400);
    await O.locator('button', { hasText: 'Написать черновики сейчас' }).click(); await wait(3000);
    check(await O.locator('.sfp-flt button[aria-pressed=true]', { hasText: 'Ждут меня' }).count() === 1, '«Ждут меня» is the first filter');
    check(await O.locator('.sfp-list .sfp-row').count() === 3, 'three posts wait for me');
    check(await O.locator('.sfp-week > button:not(.nav)').count() === 7, 'the week strip: 7 days');
    await shot(O, 'sf-3-week', true);
    const reel = O.locator('.sfp-item', { hasText: '4 дела в пятницу' });
    await reel.locator('.sfp-row').click(); await wait(500);
    check(await reel.locator('.sfp-tabs [role=tab]').count() === 5, 'tabs: Telegram, Instagram, Facebook, YouTube, Все');
    check(await reel.locator('.sfp-frames figure').count() === 3, 'the storyboard: 3 frames');
    check(await reel.locator('.sfp-look', { hasText: 'Пятница — лучший день' }).count() === 1, 'the caption in the Telegram preview');
    check(await reel.locator('.sf-models > button').count() === 3, 'three video models with prices');
    await reel.locator('.sf-models > button', { hasText: 'Seedance 2.5 Flash' }).click(); await wait(1500);
    let r1 = (await L.q("select model, dur, est from safir_items where topic = '4 дела в пятницу'"))[0];
    check(r1.model === 'bytedance/seedance-2.5-flash' && r1.dur === 8, `db: model Seedance 2.5 Flash, 8 s (${r1.model} ${r1.dur})`);
    await reel.locator('.hq-tri button', { hasText: '15 с' }).click(); await wait(1500);
    r1 = (await L.q("select model, dur, est from safir_items where topic = '4 дела в пятницу'"))[0];
    check(r1.dur === 15 && Number(r1.est) === 2.25, `db: 15 s, $2.25 (${r1.dur} ${r1.est})`);
    check(await reel.locator('.sfp-bar button.p', { hasText: 'Снимать · $2.25' }).count() === 1, '«Снимать» shows the price');
    // the YouTube tab: title and the per-network rewrite
    await reel.locator('.sfp-tabs [role=tab]', { hasText: 'YouTube' }).click(); await wait(300);
    check(await reel.locator('.sfp-yt b', { hasText: '#Shorts' }).count() === 1, 'YouTube: the Shorts title');
    await reel.locator('.sfp-tools button', { hasText: 'Переписать' }).first().click(); await wait(1800);
    check(ops.includes('fit'), 'the per-network rewrite asks the server');
    check(await reel.locator('.sfp-yt b', { hasText: 'Четыре дела пятницы' }).count() === 1, 'YouTube: the rewritten title');
    await shot(O, 'sf-3-script', true);
    await reel.locator('.sfp-bar button.p', { hasText: 'Снимать' }).click(); await wait(2500);
    check((await L.q("select status from safir_items where topic = '4 дела в пятницу'"))[0].status === 'shoot', 'db: shooting');
    check(await O.locator('.sfp-item', { hasText: '4 дела в пятницу' }).locator('.sf-wait').count() === 1, '«Снимается» shown, the post stays open');

    // 4. The video is ready → networks → «По расписанию»
    await L.q("update safir_items set status = 'ready', media = media || '{\"video\":\"https://blob.test/safir/1.mp4\"}' where topic = '4 дела в пятницу'");
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    const ready = O.locator('.sfp-item', { hasText: '4 дела в пятницу' });
    await ready.locator('.sfp-row').click(); await wait(500);
    check(await ready.locator('video.sfp-media').count() === 1, 'the video player');
    await ready.locator('.sfp-tabs [role=tab]', { hasText: 'Instagram' }).click(); await wait(300);
    check(await ready.locator('.sfp-sw', { hasText: 'не подключ' }).count() === 1, 'Instagram: «не подключён»');
    await ready.locator('button.sfp-sw').click(); await wait(1500);
    check(JSON.stringify((await L.q("select plats from safir_items where topic = '4 дела в пятницу'"))[0].plats) === '["yt","tg"]', 'db: Instagram switched off for this one');
    await shot(O, 'sf-4-ready', true);
    // «Когда выйдет»: any day of the week and any minute
    const wc = ready.locator('.sfw');
    check(await wc.count() === 1 && await wc.locator('.sfw-days button').count() === 7, '«Когда выйдет»: 7 days from today');
    check(await wc.locator('.sfw-q', { hasText: 'после Фаджра' }).count() === 1 && await wc.locator('.sfw-q', { hasText: 'после Магриба' }).count() === 1, 'quick times by the prayers');
    await wc.locator('.sfw-days button').nth(2).click(); await wait(150);
    await wc.locator('.sfw-time').fill('07:45'); await wait(150);
    const day2 = await O.evaluate(() => new Date(Date.now() + 2 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' }));
    check(await wc.locator('.sfp-bar button.p', { hasText: 'Запланировать' }).count() === 1, 'the button «Запланировать · …»');
    await shot(O, 'sf-4b-when', true);
    await wc.locator('.sfp-bar button.p').click(); await wait(2000);
    let r4 = (await L.q("select status, to_char(at at time zone 'Europe/Amsterdam', 'YYYY-MM-DD HH24:MI') t from safir_items where topic = '4 дела в пятницу'"))[0];
    check(r4.status === 'sched' && r4.t === `${day2} 07:45`, `db: scheduled for the chosen day and minute (${r4.t})`);
    const sched = O.locator('.sfp-item', { hasText: '4 дела в пятницу' });
    check(await sched.locator('.sfp-st', { hasText: 'Выйдет' }).count() === 1, '«Выйдет …»');
    check(await sched.locator('.sfp-bar button', { hasText: 'Перенести' }).count() === 1 && await sched.locator('.sfp-bar button', { hasText: 'Отменить выход' }).count() === 1, 'scheduled: «Перенести», «Отменить выход»');
    // move it without cancelling
    await sched.locator('.sfp-bar button', { hasText: 'Перенести' }).click(); await wait(300);
    await sched.locator('.sfw .sfw-days button').nth(3).click(); await wait(150);
    await sched.locator('.sfw .sfp-bar button.p', { hasText: 'Перенести на' }).click(); await wait(2000);
    const day3 = await O.evaluate(() => new Date(Date.now() + 3 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' }));
    r4 = (await L.q("select status, to_char(at at time zone 'Europe/Amsterdam', 'YYYY-MM-DD HH24:MI') t from safir_items where topic = '4 дела в пятницу'"))[0];
    check(r4.status === 'sched' && r4.t === `${day3} 07:45`, `db: moved, still scheduled (${r4.t})`);
    // the full editor over the page, «Сохранить и перенести»
    await sched.locator('.sfp-bar button', { hasText: 'Править' }).click(); await wait(400);
    const sh = O.locator('.sfw-sheet');
    check(await sh.count() === 1 && await sh.locator('.sfp-tabs [role=tab]').count() === 4, 'editor: over the page, a tab per network');
    await sh.locator('.sfp-edit textarea').fill('Пятница — лучший день. Четыре дела.');
    await sh.locator('.sfw .sfw-time').fill('20:15'); await wait(150);
    await shot(O, 'sf-4c-editor', false);
    await sh.locator('.kt-acts button.p', { hasText: 'Сохранить и перенести' }).click(); await wait(2000);
    r4 = (await L.q("select script->>'caption' c, to_char(at at time zone 'Europe/Amsterdam', 'HH24:MI') t from safir_items where topic = '4 дела в пятницу'"))[0];
    check(r4.c.startsWith('Пятница — лучший день. Четыре') && r4.t === '20:15' && await O.locator('.sfw-sheet').count() === 0, `db: text and time saved in one press (${r4.t})`);

    // 5. The Telegram post: the Facebook tab with its own text, own time, «Все», «Дублировать», then schedule
    await L.q(`update safir_cfg set tok = tok || '{"fb":{"token":"t","page":"77","name":"Living Muslim"}}'`);
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    const post = O.locator('.sfp-item', { hasText: 'Аят дня: облегчение' });
    await post.locator('.sfp-row').click(); await wait(500);
    check(await post.locator('.sf-tgp', { hasText: 'это не навсегда' }).count() === 1, 'the channel post text');
    await post.locator('.sfp-tabs [role=tab]', { hasText: 'Facebook' }).click(); await wait(300);
    check(await post.locator('.sfp-fb', { hasText: 'это не навсегда' }).count() === 1, 'Facebook: the Telegram text by default');
    await post.locator('button.sfp-sw').click(); await wait(1500);
    check((await L.q("select plats from safir_items where topic = 'Аят дня: облегчение'"))[0].plats.includes('fb'), 'db: Facebook switched on');
    await post.locator('.sfp-tools button', { hasText: 'Править' }).click(); await wait(300);
    await O.locator('.sfw-sheet .sfp-edit textarea').fill('Аят дня для Facebook.\n\nЕсли тяжело, это пройдёт.');
    await O.locator('.sfw-sheet .kt-acts button').first().click(); await wait(1500);
    const sc5 = (await L.q("select script from safir_items where topic = 'Аят дня: облегчение'"))[0].script;
    check(sc5.net?.fb?.text?.startsWith('Аят дня для Facebook') && sc5.text.includes('это не навсегда'), 'db: own Facebook text, Telegram text untouched');
    check(await post.locator('.sfp-tools button', { hasText: 'Взять из Telegram' }).count() === 1, '«Взять из Telegram» appears');
    const pw = post.locator('.sfw');
    await pw.locator('.sfw-seg button', { hasText: 'У каждой сети своё' }).click(); await wait(200);
    check(await pw.locator('.sfw-nets button').count() === 2, 'own time: a line per network that is on');
    await pw.locator('.sfw-nets button', { hasText: 'Facebook' }).click(); await wait(150);
    await pw.locator('.sfw-date input').fill('2030-01-02'); await wait(150);
    await pw.locator('.sfw-time').fill('10:30'); await wait(150);
    check(await pw.locator('.sfp-bar button.p', { hasText: '2 времени' }).count() === 1, '«Запланировать · 2 времени»');
    await pw.locator('.sfp-bar button.p').click(); await wait(2000);
    const r5 = (await L.q("select status, at, script from safir_items where topic = 'Аят дня: облегчение'"))[0];
    check(r5.status === 'sched' && /^2030-01-02T09:30/.test(r5.script.times?.fb || '') && Date.parse(r5.script.times?.tg) === r5.at.getTime(), 'db: scheduled at the Telegram time, Facebook own time (Amsterdam → UTC)');
    await shot(O, 'sf-5-fb', true);
    await post.locator('.sfp-tabs [role=tab]', { hasText: 'Все' }).click(); await wait(300);
    check(await post.locator('.sfp-sum').count() === 3, '«Все»: a line per network (Telegram, Instagram, Facebook)');
    await post.locator('.sfp-all button', { hasText: 'Дублировать' }).click(); await wait(1800);
    check(ops.includes('dup') && (await L.q("select count(*)::int n from safir_items where topic = 'Аят дня: облегчение'"))[0].n === 2, 'db: a copy for the next day');
    await shot(O, 'sf-5-all', true);
    check((await L.q("select count(*)::int n from safir_items where topic = 'Аят дня: облегчение' and status = 'sched'"))[0].n === 1, 'db: the post is scheduled');

    // 6. What went out, with links and numbers
    await L.q(`update safir_items set status = 'out', at = now() - interval '1 hour', pub = '{"yt":{"id":"abc","url":"https://youtube.com/shorts/abc","stats":{"views":120,"likes":9}},"tg":{"id":"12","url":"https://t.me/livingmuslim/12"}}' where topic = '4 дела в пятницу'`);
    const sid = (await L.q("select id from safir_items where topic = '4 дела в пятницу'"))[0].id;
    await L.q(`insert into visits(vid, page, utm) values ('w1', 'landing', 's${sid}'), ('w1', 'app', ''), ('w2', 'landing', 's${sid}') on conflict do nothing`);
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    await O.locator('.sfp-flt button', { hasText: 'Вышло' }).click(); await wait(400);
    const out = O.locator('.sfp-item', { hasText: '4 дела в пятницу' });
    check(await out.locator('.sfp-row', { hasText: '120 просм.' }).count() === 1, 'the line shows the views');
    await out.locator('.sfp-row').click(); await wait(500);
    await out.locator('.sfp-tabs [role=tab]', { hasText: 'YouTube' }).click(); await wait(300);
    check(await out.locator('.sfp-sw.done a[href="https://youtube.com/shorts/abc"]').count() === 1, 'YouTube: the link and the numbers');
    await shot(O, 'sf-6-out', true);

    // 6b. «Неделя»: the same posts as a calendar, a card opens the post under it
    await O.locator('.sfp-seg [role=tab]', { hasText: 'Неделя' }).click(); await wait(400);
    await O.locator('.sfp-flt button', { hasText: 'Все' }).click(); await wait(300);
    check(await O.locator('.sfp-cal .col').count() === 7, 'calendar: 7 days');
    check(await O.locator('.sfp-cal .col.today').count() === 1, 'calendar: today is marked');
    const cc = O.locator('.sfp-cc.out', { hasText: '4 дела в пятницу' });
    check(await cc.count() === 1, 'calendar: what went out is green');
    check(await cc.locator('.d i.p-yt:not(.off)').count() === 1 && await cc.locator('.d i.p-ig.off').count() === 1, 'calendar: the dots of the networks');
    await cc.click(); await wait(500);
    check(await O.locator('.sfp-calsel .sfp-item.on', { hasText: '4 дела в пятницу' }).count() === 1, 'calendar: the card opens the post');
    await shot(O, 'sf-6b-week', true);
    // drag a card to another day (desktop)
    const dc = O.locator('.sfp-cc[draggable="true"]').first();
    if (await dc.count()) {
      const did = await O.evaluate(() => { const c = document.querySelector('.sfp-cc[draggable="true"]'); const cols = [...document.querySelectorAll('.sfp-cal .col')]; const i = cols.indexOf(c.closest('.col')); const free = cols.map((x, k) => k).filter((k) => k !== i && !cols[k].classList.contains('past')); return { i, to: free[free.length - 1], topic: c.querySelector('b').textContent }; });
      const before = (await L.q('select at from safir_items where topic = $1 order by id limit 1', [did.topic]))[0].at;
      await dc.dragTo(O.locator('.sfp-cal .col').nth(did.to)); await wait(2000);
      const after = (await L.q('select at from safir_items where topic = $1 order by id limit 1', [did.topic]))[0].at;
      const dd = Math.round((after - before) / 864e5);
      check(dd === did.to - did.i && after.getUTCMinutes() === before.getUTCMinutes(), `calendar: dragged ${did.to - did.i} days, same time (${dd})`);
    } else check(false, 'calendar: a card to drag');
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    check(await O.locator('.sfp-cal').count() === 1, 'calendar: the choice is remembered');
    await O.setViewportSize({ width: 390, height: 844 }); await wait(400);
    await shot(O, 'sf-6c-week-phone', true);
    const ov = await O.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(ov <= 1, `phone: the week fits the screen (${ov}px)`);
    await O.setViewportSize({ width: 1280, height: 900 }); await wait(300);
    await O.locator('.sfp-seg [role=tab]', { hasText: 'Список' }).click(); await wait(300);
    check(await O.locator('.sfp-week').count() === 1, 'back to the list');
    await L.q(`update safir_cfg set tok = tok - 'fb'`);

    // 6d. Sound and captions of a reel: nature sound by Сафир, the adhan only by the owner, captions in 3 styles and 3 fonts
    await L.q(`update safir_items set status = 'ready', media = '{"video":"https://blob.test/safir/h-av.mp4","raw":"https://blob.test/safir/h.mp4","mix":"ok","mix_at":"2026-12-09T15:00:00Z"}',
      script = script || '{"sound":{"id":"birds"},"subs":{"on":true,"lang":"ru","style":"box","font":"manrope","lines":[{"a":0,"b":4,"t":"Две секунды у полки"},{"a":4,"b":8,"t":"Халяль или нет: ты знаешь"}]}}' where topic = 'Халяль-сканер за 5 секунд'`);
    const hid = (await L.q("select id from safir_items where topic = 'Халяль-сканер за 5 секунд'"))[0].id;
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    await O.locator('.sfp-flt button', { hasText: 'Все' }).click().catch(() => {}); await wait(300);
    const hr = O.locator('.sfp-item', { hasText: 'Халяль-сканер за 5 секунд' }).first();
    await hr.locator('.sfp-row').click(); await wait(600);
    const av = hr.locator('.sf-av');
    check(await av.count() === 1, 'reel: the block «Звук» and «Титры»');
    check(await av.locator('.sf-mix.ok').count() === 1, 'reel: sound and captions are on the video');
    check(await av.locator('.sf-chip.on', { hasText: 'Птицы утром' }).count() === 1, 'sound: Сафир chose «Птицы утром»');
    check(await hr.locator('video[muted]').count() === 0, 'the video is not muted: the sound can be heard');
    check(await av.locator('.sf-chip.a').count() === 0, 'the adhan is hidden until he opens it');
    await av.locator('.sf-adhan-t').click(); await wait(200);
    check(await av.locator('.sf-chip.a').count() === 4, 'four adhan recordings');
    await av.locator('.sf-chip.a button', { hasText: 'Красивый азан' }).click(); await wait(1500);
    let h = (await L.q('select script, media from safir_items where id = $1', [hid]))[0];
    check(ops.includes('av') && h.script.sound.id === 'adhan' && h.script.sound.own === true && h.script.sound.vol === 0.6 && h.media.mix === 'todo', 'db: the adhan by the owner, 60 %, mixed again');
    check(await hr.locator('.sf-mix.wait').count() === 1, 'reel: «Накладываю звук и титры…»');
    await av.locator('.sf-styles button', { hasText: 'Заголовок' }).click(); await wait(1200);
    await av.locator('.sf-subrow button', { hasText: 'Lora' }).click(); await wait(1200);
    h = (await L.q('select script from safir_items where id = $1', [hid]))[0];
    check(h.script.subs.style === 'title' && h.script.subs.font === 'lora', 'db: captions «Заголовок», Lora');
    await av.locator('.sf-lines input').first().fill('Две секунды у полки магазина'); await wait(200);
    await av.locator('button', { hasText: 'Сохранить титры' }).click(); await wait(1500);
    h = (await L.q('select script from safir_items where id = $1', [hid]))[0];
    check(h.script.subs.lines[0].t === 'Две секунды у полки магазина', 'db: a line of the captions edited');
    await shot(O, 'sf-6d-sound', true);
    await av.locator('.sf-subrow button', { hasText: 'English' }).click(); await wait(2500);
    h = (await L.q('select script from safir_items where id = $1', [hid]))[0];
    check(ops.includes('subsfit') && h.script.subs.lang === 'en' && /Halal/.test(h.script.subs.lines[1].t), 'English: captions rewritten in English');
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Комната' }).click(); await wait(400);
    check(await O.locator('.sf-lib-r').count() === 15, 'Room: «Звуки» with 15 sounds, source and licence');
    check(await O.locator('.sf-lib-r em', { hasText: 'CC0' }).count() === 15, 'Room: every sound CC0');
    await O.locator('.hq-rule', { hasText: 'Титры по умолчанию' }).locator('button', { hasText: 'Спокойный' }).click(); await wait(1200);
    check((await L.q('select cfg from safir_cfg'))[0].cfg.subs_style === 'calm', 'db: default captions «Спокойный»');
    await O.locator('.hq-rule', { hasText: 'Звуки' }).scrollIntoViewIfNeeded();
    await shot(O, 'sf-6e-room-sounds', true);
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Публикации' }).click().catch(() => {}); await wait(300);

    // 7. Room: money, people, places, rules
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Комната' }).click(); await wait(400);
    check(await O.locator('.sf-money', { hasText: 'из $15' }).count() === 1, 'money of the month against the limit');
    const kv = await O.locator('.bs-res .kh-kv').allInnerTexts();
    check(/1\s*роликов/.test(kv[0]) && /2\s*переходов/.test(kv[0]) && /1\s*открыли приложение/.test(kv[1]), `1 reel, 2 clicks, 1 opened the app (${kv.join(' | ').replace(/\n/g, ' ')})`);
    check(await O.locator('.bs-res .kh-off', { hasText: '4 дела в пятницу' }).count() >= 1, 'what brought people');
    await O.locator('.sf-place', { hasText: 'Telegram' }).click(); await wait(300);
    await O.locator('.sf-how input').fill('livingmuslim');
    await O.locator('.sf-how button', { hasText: 'Проверить' }).click(); await wait(2500);
    check((await L.q('select cfg from safir_cfg'))[0].cfg.tg_chat === '@livingmuslim', 'db: channel @livingmuslim');
    check(await O.locator('.sf-place.ok', { hasText: 'Telegram' }).count() === 1, 'Telegram: «готово ✓»');
    await O.locator('.hq-rule', { hasText: 'Аят дня' }).locator('button', { hasText: 'Аят сам' }).click(); await wait(1500);
    await O.locator('.hq-rule', { hasText: 'Лимит в месяц' }).locator('button', { hasText: '$40' }).click(); await wait(1500);
    const c2 = (await L.q('select cfg from safir_cfg'))[0].cfg;
    check(c2.tg_auto === true && c2.budget === 40, 'db: «Аят сам», limit $40');
    await O.locator('.sf-place', { hasText: 'Instagram' }).click(); await wait(300);
    await O.locator('.sf-how input').first().fill('1234567890');
    await O.locator('.sf-how input.sf-key').fill('s3cr3t');
    await O.locator('.sf-how button', { hasText: 'Подключить Instagram' }).click(); await wait(2500);
    const apps = (await L.q("select cfg->'apps' a from safir_cfg"))[0].a;
    check(apps?.ig?.id === '1234567890' && apps?.ig?.secret === 's3cr3t', 'db: Instagram app keys saved');
    await L.q('begin'); await L.q('set local role authenticated');
    await L.q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: L.uidOf('owner@test.dev'), email: 'owner@test.dev', role: 'authenticated' })]);
    const seen = JSON.stringify((await L.q('select lm_safir_state(14) s'))[0].s); await L.q('commit');
    check(!seen.includes('s3cr3t'), 'the secret never comes back to the browser');
    await shot(O, 'sf-6-room', true);

    // 8. «Решить» and «Команда»
    await L.q(`update safir_items set status = 'plan' where topic = 'Хадис о пятнице'`);
    await O.locator('.hq-back').click(); await wait(500);
    await O.locator('button', { hasText: 'Решить' }).first().click(); await wait(2500);
    check(await O.locator('.hq-dec', { hasText: 'Сафир' }).locator('.sf-plan').count() === 1, '«Решить» shows the plan to approve');
    await shot(O, 'sf-7-inbox', true);
    await O.locator('button', { hasText: 'Команда' }).first().click(); await wait(800);
    check(await O.locator('.hq-ag', { hasText: 'Сафир' }).count() === 1, '«Команда» lists Сафир');
    await shot(O, 'sf-8-team', false);
  } catch (e) { console.error(e); fails++; }
  await br.close(); srv.close(); await L.db.end(); await M.end();
  const errs = L.errors.filter((e) => /safir|PAGEERR/.test(e));
  if (errs.length) { console.log('errors:', errs); fails += errs.length; }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
