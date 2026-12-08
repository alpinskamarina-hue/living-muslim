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
        if (!(await L.q('select count(*)::int n from safir_items'))[0].n) {
          await L.q(PLAN);
          await L.q(`update safir_cfg set st = st || jsonb_build_object('plan_week', (current_date + 7)::text, 'plan_at', now(), 'plan_say', 'Неделя про пятницу и пользу приложения.')`);
          return ok({ r: 'planned 4' });
        }
        return ok({ r: 'planned' });
      }
      if (b.act === 'run') {
        // the cron writes the scripts of the approved items and draws the frames
        await L.q(`update safir_items set status = 'script', cost = cost + 0.08, script = jsonb_build_object('title', 'Пятница: 4 дела', 'hook', 'Мечеть на закате, свет в окнах',
          'caption', 'Пятница — лучший день недели. Вот четыре дела, которые легко не пропустить.', 'caption_en', 'Friday is the best day of the week.', 'tags', '["джума","пятница","islam"]'::jsonb,
          'frames', jsonb_build_array(jsonb_build_object('t', '0–2 с', 'd', 'Рассвет над куполом', 'prompt', 'dome at dawn', 'img', 'https://blob.test/safir/' || id || '-f1.png'),
                                      jsonb_build_object('t', '2–5 с', 'd', 'Руки открывают мусхаф', 'prompt', 'hands open a closed book', 'img', 'https://blob.test/safir/' || id || '-f2.png'),
                                      jsonb_build_object('t', '5–8 с', 'd', 'Люди со спины идут к мечети', 'prompt', 'people from behind', 'img', 'https://blob.test/safir/' || id || '-f3.png')),
          'video_prompt', 'A calm mosque at sunset, slow dolly in, no people close up, no text.') where kind = 'reel' and status = 'todo'`);
        await L.q(`update safir_items set status = 'script', media = jsonb_build_object('img', 'https://blob.test/safir/' || id || '-tg.png'),
          script = jsonb_build_object('text', E'Аят дня. Если сегодня тяжело, это не навсегда.\\n\\nliving-muslim.app/quran?src=s' || id) where kind = 'tg' and status = 'todo'`);
        return ok({ r: 'ok' });
      }
      if (b.act === 'shoot') {
        const d = (await L.q('select model, dur from safir_items where id = $1', [b.id]))[0];
        await L.q(`update safir_items set status = 'shoot', cost = cost + 0.24, media = media || '{"job":{"op":"x"}}' where id = $1`, [b.id]);
        return ok({ ok: true, est: d.model.includes('seedance-2.5') ? 6.93 : 0.24 });
      }
      if (b.act === 'tg') {
        await L.q(`update safir_cfg set st = st || jsonb_build_object('tg', jsonb_build_object('ok', true, 'title', 'Living Muslim', 'bot', 'livingmuslim_bot', 'chat', $1::text))`, [b.chat]);
        return ok({ ok: true, title: 'Living Muslim', bot: 'livingmuslim_bot' });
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
    check(await O.locator('.sf-place').count() === 3, 'three places: Instagram, YouTube, Telegram');
    await O.locator('.sf-place', { hasText: 'YouTube' }).click(); await wait(300);
    check(await O.locator('.sf-how code', { hasText: 'living-muslim.app/safir/yt' }).count() === 1, 'YouTube: the steps with the return address');
    await shot(O, 'sf-1-hire', true);
    await O.locator('.hq-rule', { hasText: 'Деньги' }).locator('button', { hasText: '$15' }).click();
    await O.locator('button', { hasText: 'Нанять Сафира' }).click(); await wait(3500);
    const cfg = (await L.q('select cfg from safir_cfg'))[0].cfg;
    check(cfg.hired === true && cfg.budget === 15, 'db: hired, limit $15');
    check(ops.includes('plan'), 'hiring asks for the first plan');

    // 2. The plan of the week
    check(await O.locator('.sf-plan .sf-row').count() === 4, 'the plan: 4 items');
    check(await O.locator('.sf-plan', { hasText: 'Неделя про пятницу' }).count() === 1, 'the idea of the week');
    await shot(O, 'sf-2-plan', true);
    await O.locator('.sf-plan .sf-row', { hasText: 'Хадис о пятнице' }).locator('button', { hasText: 'Убрать' }).click(); await wait(1500);
    check((await L.q("select status from safir_items where topic = 'Хадис о пятнице'"))[0].status === 'skip', 'db: one item removed');
    await O.locator('.sf-plan button', { hasText: 'Утвердить план' }).click(); await wait(2000);
    const st1 = await L.q("select status, count(*)::int n from safir_items group by status order by status");
    check(st1.find((x) => x.status === 'todo')?.n === 3, `db: 3 approved (${JSON.stringify(st1)})`);

    // 3. The scripts come: storyboard, models, «Снимать»
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Ролики' }).click(); await wait(400);
    await O.locator('button', { hasText: 'Написать сценарии сейчас' }).click(); await wait(3000);
    const reel = O.locator('.sf-dr', { hasText: '4 дела в пятницу' });
    check(await reel.locator('.sf-frames figure').count() === 3, 'the storyboard: 3 frames');
    check(await reel.locator('.sf-cap', { hasText: 'Пятница — лучший день' }).count() === 1, 'the caption');
    check(await reel.locator('.sf-models > button').count() === 3, 'three video models with prices');
    await reel.locator('.sf-models > button', { hasText: 'Seedance 2.5 Flash' }).click(); await wait(1500);
    let r1 = (await L.q("select model, dur, est from safir_items where topic = '4 дела в пятницу'"))[0];
    check(r1.model === 'bytedance/seedance-2.5-flash' && r1.dur === 8, `db: model Seedance 2.5 Flash, 8 s (${r1.model} ${r1.dur})`);
    await reel.locator('.hq-tri button', { hasText: '15 с' }).click(); await wait(1500);
    r1 = (await L.q("select model, dur, est from safir_items where topic = '4 дела в пятницу'"))[0];
    check(r1.dur === 15 && Number(r1.est) === 2.25, `db: 15 s, $2.25 (${r1.dur} ${r1.est})`);
    check(await reel.locator('.kt-acts button.p', { hasText: 'Снимать · $2.25' }).count() === 1, '«Снимать» shows the price');
    await shot(O, 'sf-3-script', true);
    await reel.locator('.kt-acts button.p', { hasText: 'Снимать' }).click(); await wait(2500);
    check((await L.q("select status from safir_items where topic = '4 дела в пятницу'"))[0].status === 'shoot', 'db: shooting');
    check(await O.locator('.sf-dr', { hasText: '4 дела в пятницу' }).locator('.sf-wait').count() === 1, '«Снимается» shown');

    // 4. The video is ready → time and places → «Опубликовать»
    await L.q("update safir_items set status = 'ready', media = media || '{\"video\":\"https://blob.test/safir/1.mp4\"}' where topic = '4 дела в пятницу'");
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Ролики' }).click(); await wait(400);
    const ready = O.locator('.sf-dr', { hasText: '4 дела в пятницу' });
    check(await ready.locator('video.sf-video').count() === 1, 'the video player');
    check(await ready.locator('.sf-to button.no').count() === 2, 'Instagram and YouTube: «не подключён»');
    await ready.locator('.sf-to button', { hasText: 'Instagram' }).click(); await wait(1500);
    check(JSON.stringify((await L.q("select plats from safir_items where topic = '4 дела в пятницу'"))[0].plats) === '["yt","tg"]', 'db: Instagram switched off for this one');
    await shot(O, 'sf-4-ready', true);
    await ready.locator('.kt-acts button.p', { hasText: 'Опубликовать' }).click(); await wait(2000);
    check((await L.q("select status from safir_items where topic = '4 дела в пятницу'"))[0].status === 'sched', 'db: scheduled');
    check(await O.locator('.sf-dr', { hasText: '4 дела в пятницу' }).locator('.kt-done', { hasText: 'Выйдет' }).count() === 1, '«Выйдет …» with «Отменить»');

    // 5. Telegram post in «План» → «Опубликовать»
    await O.locator('.sf-room .hk-tabs button', { hasText: 'План' }).click(); await wait(400);
    const post = O.locator('.sf-dr', { hasText: 'Аят дня: облегчение' });
    check(await post.locator('.sf-post', { hasText: 'это не навсегда' }).count() === 1, 'the channel post text');
    await post.locator('.kt-acts button.p', { hasText: 'Опубликовать' }).click(); await wait(1800);
    check((await L.q("select status from safir_items where topic = 'Аят дня: облегчение'"))[0].status === 'sched', 'db: the post is scheduled');

    // 6. What went out, with links and people who came
    await L.q(`update safir_items set status = 'out', at = now() - interval '1 hour', pub = '{"yt":{"id":"abc","url":"https://youtube.com/shorts/abc"},"tg":{"id":"12","url":"https://t.me/livingmuslim/12"}}' where topic = '4 дела в пятницу'`);
    const sid = (await L.q("select id from safir_items where topic = '4 дела в пятницу'"))[0].id;
    await L.q(`insert into visits(vid, page, utm) values ('w1', 'landing', 's${sid}'), ('w1', 'app', ''), ('w2', 'landing', 's${sid}') on conflict do nothing`);
    await O.goto(BASE + '/app/?go=safir'); await wait(3500);
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Вышло' }).click(); await wait(400);
    check(await O.locator('.sf-out a', { hasText: 'YouTube' }).count() === 1 && await O.locator('.sf-out a', { hasText: 'Telegram' }).count() === 1, 'links to YouTube and Telegram');
    await shot(O, 'sf-5-out', true);

    // 7. Room: money, people, places, rules
    await O.locator('.sf-room .hk-tabs button', { hasText: 'Комната' }).click(); await wait(400);
    check(await O.locator('.sf-money', { hasText: 'из $15' }).count() === 1, 'money of the month against the limit');
    const kv = await O.locator('.bs-res .kh-kv').allInnerTexts();
    check(/1\s*роликов/.test(kv[0]) && /2\s*переходов/.test(kv[0]) && /1\s*открыли приложение/.test(kv[1]), `1 reel, 2 clicks, 1 opened the app (${kv.join(' | ').replace(/\n/g, ' ')})`);
    check(await O.locator('.bs-res .kh-off', { hasText: '4 дела в пятницу' }).count() === 1, 'what brought people');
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
    await O.locator('.sf-how input[type=password]').fill('s3cr3t');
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
  await br.close(); srv.close(); await L.db.end();
  const errs = L.errors.filter((e) => /safir|PAGEERR/.test(e));
  if (errs.length) { console.log('errors:', errs); fails += errs.length; }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
