// «Муаллим · учитель» и свои курсы (supabase/muallim.sql, api/_muallim.js, components/AdminMuallim.tsx, OwnCourse.tsx):
// the owner hires Муаллим, orders a course, sees a ready course (video, scenes, «Переделать сцену»), publishes it from
// «Решить»; a person finds it in «Курсы» (shelves «Вера · бесплатно» / «Навыки · сейчас бесплатно»), watches a lesson, answers the
// 3 questions, and with payments on (?store=pay) the second lesson asks for the wallet (top up €5, a course €1).
// Needs lmtest with schema.sql, admin.sql, hakim.sql, team.sql, learn.sql, kutubi.sql, store-pay.sql, crypto-*.sql, muallim.sql.
// Media: /tmp/rt (pic.jpg and w/join.mp4 from the ffmpeg check). Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-muallim.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = __dirname + '/shots/muallim/';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 5198, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = false) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const S = 'S3';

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
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
const data = async () => (await L.q('select lm_muallim_data($1) d', [S]))[0].d;
const srv = (a) => L.q('select lm_muallim_srv($1, $2::jsonb, $3::jsonb, $4::jsonb, null) r', [S, a.add ? JSON.stringify(a.add) : null, a.upd ? JSON.stringify(a.upd) : null, a.cfg ? JSON.stringify(a.cfg) : null]);

const scene = (say, cap, live = false) => ({ say, cap, pic: 'p', ...(live ? { live: true } : {}) });
const lesson = (t, k) => ({
  title: t, goal: 'g',
  scenes: [scene('Ас-саляму алейкум. Сегодня поговорим о том, как беречь время.', 'Время — это аманат'), scene('Пророк ﷺ сказал о двух благах, которыми многие обделены: здоровье и свободное время.', 'Два блага', true), scene('Начни день с Фаджра: самое ценное время для дела.', 'Утро после Фаджра')],
  text: ['Время — это аманат. В этом уроке мы разберём, как планировать день вокруг намазов.', 'Пять намазов уже делят день на части.'],
  sum: ['День уже разделён намазами', 'Важное дело — сразу после Фаджра', 'Одно дело в один отрезок'],
  act: `Завтра после Фаджра 20 минут на одно важное дело (${k})`,
  quiz: [{ q: 'Какие два блага упомянуты в хадисе?', opts: ['Здоровье и свободное время', 'Деньги и дом', 'Сон и еда'], a: 0, why: 'Хадис аль-Бухари.' }, { q: 'Когда лучше делать важное дело?', opts: ['Поздно ночью', 'После Фаджра', 'Перед сном'], a: 1 }, { q: 'Сколько дел на один отрезок?', opts: ['Пять', 'Три', 'Одно'], a: 2 }],
  src_note: 'Сахих аль-Бухари, 6412',
});

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from muallim_jobs');
  await L.q("update muallim_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb");
  await L.q("delete from lm_courses where kind = 'lm'");
  await L.q('delete from lm_wallet_tx');
  await L.q("delete from crypto_pay where plan = 'wallet:5'");
  await L.q("insert into lm_config(key, val) values ('push_secret', $1) on conflict (key) do update set val = $1", [S]);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from lm_team');
  const M = await import('../api/_muallim.js');
  const server = L.server(PORT);
  const br = await L.chromium.launch();
  const ops = [];
  const media = async (ctx) => {
    await ctx.route(/blob\.test/, (rt) => {
      const u = rt.request().url();
      if (u.endsWith('.mp4')) return rt.fulfill({ status: 200, contentType: 'video/mp4', body: fs.readFileSync('/tmp/rt/w/join.mp4') });
      return rt.fulfill({ status: 200, contentType: 'image/jpeg', body: fs.readFileSync('/tmp/rt/pic.jpg') });
    });
    // the public list of courses (loadCourses): the rows of lm_courses that are not hidden
    await ctx.route(/rest\/v1\/lm_courses/, async (rt) => {
      const rows = await L.q('select kind, yt, cat, title, channel, lang, note, pos, hidden, plan from lm_courses order by pos, created desc');
      return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
    });
  };
  try {
    const O = await L.phone(br, 'O');
    await media(O.context());
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'muallim') return rt.fulfill({ status: 204 });
      ops.push(b.act);
      const ok = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
      const D = await data();
      if (b.act === 'state') return ok({ cfg: M.cfgOf(D.cfg), st: D.st || {}, week: D.week, jobs: (D.jobs || []).map(M.lightJob) });
      if (b.act === 'cfg') { await srv({ cfg: b.cfg }); return ok({ ok: true }); }
      if (b.act === 'sources') return ok({ docs: [{ id: 1, title: 'Тайм-менеджмент в исламе (конспект)', kind: 'file', agent: 'muallim', pages: 40 }], books: [{ id: 2, title: 'Ценность времени', author: 'Абу Гудда', kind: 'pdf' }] });
      if (b.act === 'order') { const r = await srv({ add: [{ topic: b.topic, who: b.who, kind: b.kind, n: b.n, langs: b.langs, voice: b.voice, src: b.src, est: M.estCourse(b.n, b.langs) }] }); return ok({ ok: true, id: r[0].r.ids[0] }); }
      const j = D.jobs.find((x) => Number(x.id) === Number(b.id));
      if (b.act === 'redo') { await srv({ upd: [{ id: j.id, patch: { redo: [...(j.redo || []), { l: b.l, s: b.s, note: b.note, at: new Date().toISOString() }] } }] }); return ok({ ok: true }); }
      if (b.act === 'check') { await srv({ upd: [{ id: j.id, patch: { checked: !!b.on } }] }); return ok({ ok: true }); }
      if (b.act === 'publish') {
        if (j.kind === 'faith' && !j.checked) return ok({ error: 'check', text: 'Курс о вере: сначала поставь «Проверено».' });
        await L.q('select lm_muallim_course_put($1, $2::jsonb)', [S, JSON.stringify(j.langs.map((lg) => ({ ...M.courseRow(j, lg), hidden: false })))]);
        await srv({ upd: [{ id: j.id, patch: { status: 'live', step: 'На сайте', prog: 100 } }] });
        return ok({ ok: true });
      }
      return ok({ ok: true });
    });
    await O.addLocatorHandler(O.locator('.cs-sheet'), () => consent(O));
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. Hire
    await O.goto(BASE + '/app/?go=muallim'); await wait(3500);
    check(await O.locator('.hq-room.r-muallim').count() === 1, 'a link opens Муаллим\'s room');
    check(await O.locator('.mu-hire').count() === 1, 'not hired yet: the hire screen');
    await shot(O, 'mu-1-hire', true);
    await O.locator('button', { hasText: 'Нанять Муаллима' }).click(); await wait(2500);
    check((await data()).cfg.hired === true, 'db: hired');

    // 2. Order a course
    await O.locator('button', { hasText: 'Заказать курс' }).first().click(); await wait(800);
    await O.locator('.mu-order input').first().fill('Тайм-менеджмент по сунне');
    await O.locator('.mu-order .mu-chk', { hasText: 'Ценность времени' }).locator('input').check();
    await O.locator('.mu-order textarea').first().fill('https://youtu.be/dQw4w9WgXcQ');
    await shot(O, 'mu-2-order', true);
    await O.locator('.mu-order button', { hasText: 'Заказать' }).click(); await wait(2000);
    const j1 = (await data()).jobs[0];
    check(j1 && j1.topic === 'Тайм-менеджмент по сунне' && j1.src.books[0] === 2 && j1.src.yt.length === 1 && j1.status === 'new', 'db: the order with a book and a YouTube link');
    check(ops.includes('sources'), 'the sources were listed');

    // 3. He works: progress line
    await srv({ upd: [{ id: j1.id, patch: { status: 'media', prog: 46, step: 'Голос диктора, урок 2', add_cost: 2.1 } }] });
    await O.goto(BASE + '/app/?go=muallim'); await wait(3500);
    check(await O.locator('.mu-job', { hasText: 'Голос диктора, урок 2' }).count() === 1, 'what he does now, with progress');
    await shot(O, 'mu-3-working', true);

    // 4. The course is assembled (written here straight to the db, as the minute would)
    const lessons = [lesson('Время — аманат', 1), lesson('День вокруг намазов', 2), lesson('Одно дело за раз', 3)];
    const img = {}; const vid = {};
    lessons.forEach((l, i) => { l.scenes.forEach((_, s) => { img[`${i}-${s}`] = `https://blob.test/muallim/j${j1.id}-${i}-${s}.jpg`; }); vid[`ru:${i}`] = { url: `https://blob.test/muallim/j${j1.id}-ru-${i}.mp4`, d: 300 + i * 30, poster: `https://blob.test/muallim/j${j1.id}-0-0.jpg` }; });
    const course = { ru: { title: 'Тайм-менеджмент по сунне', sub: 'Как успевать главное, когда день уже разделён намазами.', cat: 'biz', outcomes: ['План дня вокруг пяти намазов', 'Одно важное дело после Фаджра', 'Меньше спешки и больше баракята'], src: ['Абу Гудда «Ценность времени»', 'Сахих аль-Бухари'], lessons } };
    const mediaJ = { src: { notes: [] }, img, vid, clip: { 0: { url: 'https://blob.test/muallim/clip0.mp4' }, 1: { err: 'x' }, 2: { err: 'x' } }, aud: {}, part: {}, saved: true };
    await srv({ upd: [{ id: j1.id, patch: { status: 'review', prog: 100, step: 'Ждёт твоей проверки', course, media: mediaJ } }] });
    // a faith course too, waiting for «Проверено»
    await srv({ add: [{ topic: 'Намаз сердцем', kind: 'faith', n: 3, langs: ['ru'], voice: 'm', src: {}, est: 3 }] });
    const j2 = (await data()).jobs.find((x) => x.kind === 'faith');
    await srv({ upd: [{ id: j2.id, patch: { status: 'review', prog: 100, step: 'Ждёт твоей проверки', course: { ru: { ...course.ru, title: 'Намаз сердцем', cat: 'faith', sub: 'Хушу за 3 урока.' } }, media: mediaJ, add_cost: 4.2 } }] });

    // 5. «Решить» in Штаб
    await O.goto(BASE + '/app/?go=hq'); await wait(4000);
    check(await O.locator('.mu-ready').count() === 2, '«Решить»: two courses wait');
    check(await O.locator('.mu-ready', { hasText: 'Намаз сердцем' }).locator('button', { hasText: 'Проверено' }).count() === 1, 'a faith course asks «Проверено» first');
    await shot(O, 'mu-4-decide', false);

    // 6. Review: video, «Главное», scenes, «Переделать сцену»
    await O.goto(BASE + '/app/?go=muallim'); await wait(3500);
    await O.locator('.mu-job', { hasText: 'Тайм-менеджмент' }).click(); await wait(1200);
    check(await O.locator('.mu-review video.mu-video').count() === 1, 'the lesson video');
    check(await O.locator('.mu-scene').count() === 3, 'three scenes of lesson 1');
    await shot(O, 'mu-5-review', true);
    await O.locator('.mu-scene').nth(2).locator('button', { hasText: 'Переделать сцену' }).click();
    await O.locator('.mu-scene').nth(2).locator('textarea').fill('Картинку светлее, утро и мечеть вдали');
    await O.locator('.mu-scene').nth(2).locator('button', { hasText: 'Переделать' }).last().click(); await wait(1500);
    check(((await data()).jobs.find((x) => x.id === j1.id).redo || []).length === 1, 'db: a redo of a scene with his words');
    // publish
    await srv({ upd: [{ id: j1.id, patch: { redo: [] } }] });
    await O.goto(BASE + '/app/?go=muallim'); await wait(3000);
    await O.locator('.mu-job', { hasText: 'Тайм-менеджмент' }).click(); await wait(1000);
    await O.locator('.mu-review button', { hasText: 'Опубликовать' }).click(); await wait(2000);
    const row = (await L.q("select hidden, plan from lm_courses where yt = $1", [`lm-${j1.id}-ru`]))[0];
    check(row && row.hidden === false && row.plan.lm.price === 'eur1' && row.plan.lm.lessons.length === 3, 'db: the course is in the app, €1, 3 lessons');
    // the faith course: check then publish
    await O.goto(BASE + '/app/?go=muallim'); await wait(3000);
    await O.locator('.mu-job', { hasText: 'Намаз сердцем' }).click(); await wait(1000);
    check(await O.locator('.mu-review button', { hasText: 'Опубликовать' }).isDisabled(), 'faith: «Опубликовать» waits for «Проверено»');
    await O.locator('.mu-review .mu-chk input').check(); await wait(1500);
    await O.locator('.mu-review button', { hasText: 'Опубликовать' }).click(); await wait(2000);
    check((await L.q("select hidden from lm_courses where yt = $1", [`lm-${j2.id}-ru`]))[0]?.hidden === false, 'db: the faith course is in the app');
    await O.close();

    // 7. A person: «Курсы» in Сервисы, the shelves, a lesson, the questions
    const P = await L.phone(br, 'P');
    await media(P.context());
    await P.addLocatorHandler(P.locator('.cs-sheet'), () => consent(P));
    await signup(P, 'Амир', 'amir@test.dev');
    await P.evaluate(() => { localStorage.removeItem('lm.courses'); localStorage.setItem('lm.owner', '0'); localStorage.removeItem('lm.store.pay'); });
    await P.goto(BASE + '/app/'); await wait(3000);
    await P.locator('nav button, .tabbar button, button', { hasText: 'Сервисы' }).last().click(); await wait(2000);
    await P.locator('input[type=search], .svs-search input').first().fill('курсы').catch(() => {}); await wait(800);
    await shot(P, 'mu-6a-services');
    const tile = P.getByText('Короткие видеоуроки', { exact: false });
    check(await tile.count() >= 1, 'Сервисы: the tile «Курсы»');
    await P.goto(BASE + `/app/?course=lm-${j1.id}-ru`); await wait(3500);
    await P.locator('.pro-back').first().click(); await wait(1200);
    check(await P.locator('.vh', { hasText: 'Вера · бесплатно' }).count() === 1 && await P.locator('.vh', { hasText: 'Навыки · сейчас бесплатно' }).count() === 1, 'shelves «Вера · бесплатно» and «Навыки · сейчас бесплатно»');
    check(await P.locator('.lmc .lmc-price', { hasText: 'Сейчас бесплатно' }).count() >= 1 && await P.locator('.vids', { hasText: '€' }).count() === 0, 'while free: no price');
    await shot(P, 'mu-6-shelves', true);
    await P.locator('.lmc', { hasText: 'Тайм-менеджмент' }).click(); await wait(1200);
    check(await P.locator('.lmc-free').count() === 1, 'course page: «Платные функции появятся позже»');
    await shot(P, 'mu-7-course', true);
    await P.locator('button', { hasText: 'Начать курс' }).click(); await wait(1500);
    check(await P.locator('video.lmc-video').count() === 1, 'the lesson video');
    await P.locator('.lmc-q').nth(0).locator('.lmc-opt').nth(0).click();
    await P.locator('.lmc-q').nth(1).locator('.lmc-opt').nth(1).click();
    await P.locator('.lmc-q').nth(2).locator('.lmc-opt').nth(0).click(); await wait(500);
    check(await P.locator('.lmc-res', { hasText: 'Верно 2 из 3' }).count() === 1, '3 questions: 2 of 3 right');
    await P.locator('button', { hasText: 'Сделать привычкой' }).click(); await wait(500);
    check(await P.locator('.lmc-act .tiny', { hasText: 'Добавлено' }).count() === 1, 'the task became a habit');
    await shot(P, 'mu-8-lesson', true);

    // 8. Payments on (?store=pay): lesson 2 asks for the wallet
    await P.goto(BASE + `/app/?store=pay&course=lm-${j1.id}-ru`); await wait(3500);
    await P.locator('.vl').nth(1).click(); await wait(1200);
    check(await P.locator('.lmc-buy').count() === 1, 'paid: lesson 2 opens the wallet sheet');
    check(await P.locator('.lmc-buy button', { hasText: 'Пополнить €5' }).count() === 1, 'empty wallet: «Пополнить €5»');
    await shot(P, 'mu-9-wallet', false);
    const me = (await L.q("select uid from users order by created desc limit 1"))[0]?.uid;
    await L.q("insert into crypto_pay(id, uid, kind, plan, eur) values ('33333333-3333-4333-a333-333333333333', $1, 'svc', 'wallet:5', 5)", [me]);
    await L.q("select _lm_crypto_give('33333333-3333-4333-a333-333333333333')");
    await P.locator('.lmc-buy button', { hasText: 'Не сейчас' }).click(); await wait(300);
    await P.locator('.vl').nth(1).click(); await wait(1500);
    check(await P.locator('.lmc-wallet b', { hasText: '€5' }).count() === 1, 'after the top-up: €5 in the wallet');
    await P.locator('.lmc-buy button', { hasText: 'Взять за €1' }).click(); await wait(1500);
    check((await L.q('select sum(cents)::int s from lm_wallet_tx where uid = $1', [me]))[0].s === 400, 'db: €1 taken, €4 left');
    await P.locator('.vl').nth(1).click(); await wait(1000);
    check(await P.locator('.lmc-lesson h1', { hasText: 'День вокруг намазов' }).count() === 1, 'lesson 2 is open');
  } catch (e) { console.log('  ✗ crashed:', e.message); fails++; }
  finally {
    await br.close(); server.close(); await L.db.end();
    const errs = L.errors.filter((x) => !/PGRST|rpc lm_(ga|usage|svc|kh_|team|hq|ai_|push|visit|nudge|seen|admin)/.test(x));
    if (errs.length) console.log('errors:\n ' + errs.slice(0, 15).join('\n '));
    console.log(fails ? `\n${fails} failed` : '\nall passed');
    process.exit(fails ? 1 : 0);
  }
})();
