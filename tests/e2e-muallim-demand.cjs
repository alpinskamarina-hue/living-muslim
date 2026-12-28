// Муаллим: идеи недели по спросу (Google/Bing/наш сайт) и «Собрать бесплатные из YouTube» (supabase/muallim-yt.sql,
// api/_muallim_demand.js, api/_muallim_yt.js, components/AdminMuallim.tsx). The owner sees the ideas with numbers,
// opens one (queries, countries, advice), orders it; the card in «Решить»; the rules; a YouTube batch: «Проверено»,
// publish → the course appears in «Курсы» for a person, the rest is taken away.
// Needs lmtest as e2e-muallim.cjs plus muallim-yt.sql. Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-muallim-demand.cjs
const L = require('./e2e-lib.cjs');
const fs = require('fs');
const OUT = __dirname + '/shots/muallim-demand/';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 5199, BASE = `http://localhost:${PORT}`;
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
const setSt = (st) => L.q('select lm_muallim_srv($1, null, null, null, $2::jsonb)', [S, JSON.stringify(st)]);
const setCfg = (cfg) => L.q('select lm_muallim_srv($1, null, null, $2::jsonb, null)', [S, JSON.stringify(cfg)]);
const put = (rows) => L.q('select lm_muallim_list_put($1, $2::jsonb) n', [S, JSON.stringify(rows)]);

const now = new Date().toISOString();
const IDEAS = [
  { t: 'Как вставать на Фаджр', t_en: 'Waking up for Fajr', kind: 'faith', n: 5, why: '5 уроков по 6 минут, бесплатно.', src: 'Сад праведных', have: '', vol: 14800, ru: 6200, en: 8600, bing: 1300, site: 38, trend: 22, comp: 'низкая',
    geo: [{ c: 'США', v: 5400 }, { c: 'Великобритания', v: 1800 }, { c: 'Казахстан', v: 900 }],
    q: [{ s: 'g', q: 'how to wake up for fajr', v: 5400, lg: 'en' }, { s: 'g', q: 'как просыпаться на фаджр', v: 3600, lg: 'ru' }, { s: 'b', q: 'fajr wake up tips', v: 1300, lg: 'en' }, { s: 'site', q: 'фаджр будильник', v: 38, lg: '' }] },
  { t: 'Халяльные инвестиции для начинающих', t_en: 'Halal investing for beginners', kind: 'skill', n: 6, why: '6 уроков, цифры и ошибки.', vol: 9900, ru: 2500, en: 7400, trend: 41, comp: 'средняя', geo: [], q: [{ s: 'g', q: 'halal investing', v: 7400, lg: 'en' }] },
  { t: 'Таджвид с нуля', t_en: 'Tajweed from zero', kind: 'faith', n: 6, why: 'w', have: 'есть YouTube-плейлист', vol: 8100, ru: 3600, en: 4500, trend: 0, geo: [], q: [] },
  { t: 'Свой бизнес по исламу', kind: 'skill', n: 5, why: 'w', vol: 4400, ru: 1900, en: 2500, trend: 12, geo: [], q: [] },
  { t: 'Истории пророков', t_en: 'Stories of the prophets', kind: 'faith', n: 7, why: 'w', vol: 2900, ru: 2900, en: 0, trend: -8, geo: [], q: [] },
];
const plan = (n) => ({ about: 'Курс известного учителя о том, как не проспать утренний намаз.', checked: false, outcomes: ['a', 'b', 'c'], lessons: {}, modules: [{ title: 'Часть 1', n, quiz: [{ q: 'Когда лучше ложиться?', opts: ['После Иша', 'В полночь', 'Под утро'], a: 0 }] }] });
const ITEMS = [
  { yt: 'PLmuFajr00001', title: 'Как не проспать Фаджр', channel: 'Набиль аль-Авады', lang: 'ru', count: 6, sec: 2880, kind: 'faith', cat: 'faith', topic: 'Как вставать на Фаджр', st: 'ready', checked: false },
  { yt: 'PLmuTajw00002', title: 'Tajweed for beginners', channel: 'Yaqeen Institute', lang: 'en', count: 12, sec: 6000, kind: 'faith', cat: 'faith', topic: 'Таджвид с нуля', st: 'ready', checked: false },
  { yt: 'PLmuProp00003', title: 'Истории пророков', channel: 'Ясир Кады на русском', lang: 'ru', count: 15, sec: 14400, kind: 'faith', cat: 'faith', topic: 'Истории пророков', st: 'ready', checked: false },
];

(async () => {
  await L.db.connect();
  await L.q('truncate users cascade');
  await L.q('delete from muallim_jobs');
  await L.q("update muallim_cfg set cfg = '{\"hired\": true}'::jsonb, st = '{}'::jsonb");
  await L.q("delete from lm_courses where kind = 'lm' or plan->>'by' = 'muallim' or yt like 'PLmu%'");
  await L.q("insert into lm_config(key, val) values ('push_secret', $1) on conflict (key) do update set val = $1", [S]);
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q('delete from lm_team');
  const M = await import('../api/_muallim.js');
  const Dm = await import('../api/_muallim_demand.js');
  const Yt = await import('../api/_muallim_yt.js');
  const server = L.server(PORT);
  const br = await L.chromium.launch();
  const ops = [];
  const courses = async (ctx) => ctx.route(/rest\/v1\/lm_courses/, async (rt) => {
    const rows = await L.q('select kind, yt, cat, title, channel, lang, note, pos, hidden, plan from lm_courses order by pos, created desc');
    return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
  });
  try {
    // the state Муаллим has after a Monday scan, and a batch he assembled (rows hidden in lm_courses)
    await setSt({ ideas: IDEAS, ideas_at: now, dm: { usd: 0.47, n: 186, src: ['site', 'sug', 'google', 'bing'], at: now, calls: 11 }, dm_wk: { wk: Dm.isoWeek(), usd: 0.47 },
      ytb: { id: 1, status: 'ready', want: 3, topics: [], i: 3, items: ITEMS, skipped: [{ t: 'Сира для детей', why: 'нет плейлиста у проверенных каналов' }], at: now, done_at: now } });
    check(Number((await put(ITEMS.map((x) => ({ yt: x.yt, cat: x.cat, title: x.title, channel: x.channel, lang: x.lang, note: 'n', plan: plan(x.count) }))))[0].n) === 3, 'db: the batch is in lm_courses');
    check((await L.q("select count(*)::int n from lm_courses where yt like 'PLmu%' and hidden and plan->>'by' = 'muallim'"))[0].n === 3, 'db: hidden until published, marked as his');

    const O = await L.phone(br, 'O');
    await courses(O.context());
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'muallim') return rt.fulfill({ status: 204 });
      ops.push(b.act);
      const ok = (x) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
      const D = await data();
      const cfg = M.cfgOf(D.cfg);
      if (b.act === 'state') return ok({ cfg: { ...cfg, dm: Dm.dmOf(cfg), ytb: Yt.ytbOf(cfg), yt_ch: Yt.channelsOf(cfg) }, st: D.st || {}, week: D.week, jobs: (D.jobs || []).map(M.lightJob) });
      if (b.act === 'cfg') { await setCfg(b.cfg.dm ? { dm: Dm.dmOf({ dm: { ...(cfg.dm || {}), ...b.cfg.dm } }) } : b.cfg); return ok({ ok: true }); }
      if (b.act === 'sources') return ok({ docs: [], books: [] });
      if (b.act === 'ideas_seen') { await setSt({ ideas_seen: D.st.ideas_at }); return ok({ ok: true }); }
      if (b.act === 'order') { await L.q('select lm_muallim_srv($1, $2::jsonb, null, null, null)', [S, JSON.stringify([{ topic: b.topic, who: b.who || '', kind: b.kind, n: b.n, langs: b.langs, voice: b.voice, src: b.src, est: 4 }])]); return ok({ ok: true, id: 1 }); }
      if (b.act === 'yt_batch') { await setSt({ ytb: { id: 2, status: 'work', want: b.opt.n, topics: b.topics, i: 0, items: [], skipped: [], at: new Date().toISOString() } }); return ok({ ok: true }); }
      if (['yt_check', 'yt_publish', 'yt_off'].includes(b.act)) {
        const items = D.st.ytb.items.map((x) => ({ ...x }));
        const ids = new Set(b.yts);
        if (b.act === 'yt_check') { for (const x of items) if (ids.has(x.yt)) x.checked = !!b.on; await put([...ids].map((yt) => ({ yt, checked: !!b.on }))); }
        if (b.act === 'yt_publish') { const go = items.filter((x) => ids.has(x.yt) && x.checked); await put(go.map((x) => ({ yt: x.yt, hidden: false }))); for (const x of go) x.st = 'live'; }
        if (b.act === 'yt_off') { await put([...ids].map((yt) => ({ yt, hidden: true }))); for (const x of items) if (ids.has(x.yt)) x.st = 'off'; }
        await setSt({ ytb: { ...D.st.ytb, items } });
        return ok({ ok: true, items });
      }
      return ok({ ok: true });
    });
    await O.addLocatorHandler(O.locator('.cs-sheet'), () => consent(O));
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. «Решить»: the ideas card and the batch card
    await O.goto(BASE + '/app/?go=hq'); await wait(4000);
    const idc = O.locator('.mu-ready', { hasText: 'идеи недели' });
    check(await idc.count() === 1, '«Решить»: the ideas of the week');
    check(await idc.locator('.mu-dr').count() === 3 && await idc.locator('.mu-dr em', { hasText: '14 800' }).count() === 1, 'the 3 best with numbers');
    check(await O.locator('.mu-ready', { hasText: 'бесплатных курсов из YouTube' }).count() === 1, '«Решить»: the YouTube batch waits');
    await shot(O, 'dm-4-decide', false);

    // 2. The room: ideas by demand
    await idc.locator('button', { hasText: 'Открыть все' }).click(); await wait(4000);
    check((await data()).st.ideas_seen === now, 'db: the ideas were seen (the card goes away)');
    check(await O.locator('.mu-plq', { hasText: 'Google, Bing' }).count() === 1, 'where he looked and what it cost');
    check(await O.locator('.mu-idea2').count() >= 5, 'all ideas');
    check(await O.locator('.mu-idea2', { hasText: 'Как вставать на Фаджр' }).locator('.mu-up', { hasText: '22%' }).count() === 1, 'trend ↑ 22%');
    check(await O.locator('.mu-idea2', { hasText: 'Таджвид' }).locator('.mu-tg', { hasText: 'есть YouTube-плейлист' }).count() === 1, 'what we already have');
    await shot(O, 'dm-1-ideas', true);

    // 3. One idea: queries, sources, countries, advice → order
    await O.locator('.mu-idea2', { hasText: 'Как вставать на Фаджр' }).click(); await wait(800);
    check(await O.locator('.mu-kw').count() === 4, 'the real queries');
    check(await O.locator('.mu-kw i', { hasText: 'Bing' }).count() === 1 && await O.locator('.mu-kw i', { hasText: 'Наш сайт' }).count() === 1, 'from Google, Bing and our site');
    check(await O.locator('.mu-chips span', { hasText: 'США' }).count() === 1, 'where people search most');
    check(await O.locator('.mu-advice', { hasText: 'Сад праведных' }).count() === 1, 'the advice with the source');
    await shot(O, 'dm-2-idea', true);
    await O.locator('button', { hasText: 'Заказать этот курс' }).click(); await wait(1200);
    check(await O.locator('.mu-order input').first().inputValue() === 'Как вставать на Фаджр', 'the order form gets the topic');
    await O.locator('.mu-order button', { hasText: 'Заказать' }).click(); await wait(2000);
    const j = (await data()).jobs[0];
    check(j && j.topic === 'Как вставать на Фаджр' && j.kind === 'faith', 'db: the course is ordered as faith');

    // 4. Rules: where to look
    await O.goto(BASE + '/app/?go=muallim'); await wait(3500);
    const rules = O.locator('button, [role=tab]', { hasText: 'Правила' }).first();
    if (await rules.count()) { await rules.click(); await wait(1500); }
    check(await O.getByText('Спрос в Bing').count() >= 1 && await O.getByText('Лимит поиска в неделю').count() >= 1, 'rules: sources and the weekly limit');
    await shot(O, 'dm-3-rules', true);

    // 5. Batch from YouTube: new batch form
    await O.goto(BASE + '/app/?go=muallim'); await wait(3500);
    await O.locator('button', { hasText: 'Собрать бесплатные из YouTube' }).click(); await wait(800);
    check(await O.locator('.mu-chips button.on').count() === 0, 'nothing is picked before a tap');
    check(await O.locator('button', { hasText: 'Сначала выбери тему' }).isDisabled(), 'the button asks to pick a topic');
    await O.locator('.mu-chips button').first().click(); await wait(300);
    check(await O.locator('.mu-chips button.on').count() === 1, 'a tap picks the topic');
    check(await O.locator('.mu-h', { hasText: 'выбрано 1' }).count() === 1, 'shows how many are picked');
    check(!(await O.locator('button', { hasText: /^Собрать \d+ курсов/ }).isDisabled()), 'the button is on once a topic is picked');
    await O.locator('.mu-pane textarea').first().fill('Сира для детей');
    await shot(O, 'dm-5-ytnew', true);
    // (do not start a new batch here: the one below is ready)

    // 6. The ready batch: «Проверено», publish, take away
    await O.goto(BASE + '/app/?go=muallim'); await wait(3500);
    await O.locator('.mu-idea2', { hasText: 'Последняя пачка' }).click(); await wait(800);
    check(await O.locator('.mu-yt').count() === 3, 'three courses in the batch');
    check(await O.locator('button', { hasText: 'Опубликовать проверенные (0)' }).isDisabled(), 'nothing to publish before «Проверено»');
    await O.locator('.mu-yt', { hasText: 'Как не проспать Фаджр' }).locator('.mu-chk input').check(); await wait(1500);
    check((await L.q("select plan->>'checked' c from lm_courses where yt = 'PLmuFajr00001'"))[0].c === 'true', 'db: checked (summaries and tests show)');
    await shot(O, 'dm-6-batch', true);
    await O.locator('button', { hasText: 'Опубликовать проверенные (1)' }).click(); await wait(1500);
    check((await L.q("select hidden from lm_courses where yt = 'PLmuFajr00001'"))[0].hidden === false, 'db: published');
    await O.locator('button', { hasText: 'Убрать непроверенные' }).click(); await wait(1500);
    check((await data()).st.ytb.items.filter((x) => x.st === 'off').length === 2, 'the other two are taken away');
    check((await L.q("select count(*)::int n from lm_courses where yt like 'PLmu%' and not hidden"))[0].n === 1, 'db: only the checked one is in the app');
    // the owner's own course is never touched
    await L.q("insert into lm_courses(kind, yt, cat, title) values ('list', 'PLownerOwn01', 'faith', 'Свой') on conflict do nothing");
    await put([{ yt: 'PLownerOwn01', hidden: true }]);
    check((await L.q("select hidden from lm_courses where yt = 'PLownerOwn01'"))[0].hidden === false, 'db: his own courses stay as they are');
    await O.close();

    // 7. A person sees the free YouTube course
    const P = await L.phone(br, 'P');
    await courses(P.context());
    await P.addLocatorHandler(P.locator('.cs-sheet'), () => consent(P));
    await signup(P, 'Амир', 'amir@test.dev');
    await P.evaluate(() => { localStorage.removeItem('lm.courses'); localStorage.setItem('lm.owner', '0'); });
    await P.goto(BASE + '/app/?course=PLmuFajr00001'); await wait(4000);
    check(await P.getByText('Как не проспать Фаджр').count() >= 1, 'the course is in «Курсы» for everyone');
    await shot(P, 'dm-7-person', true);
  } catch (e) { console.log('  ✗ crashed:', e.message); fails++; }
  finally {
    await br.close(); server.close(); await L.db.end();
    const errs = L.errors.filter((x) => !/PGRST|rpc lm_(ga|usage|svc|kh_|team|hq|ai_|push|visit|nudge|seen|admin|khazin)/.test(x));
    if (errs.length) console.log('errors:\n ' + errs.slice(0, 15).join('\n '));
    console.log(fails ? `\n${fails} failed` : '\nall passed');
    process.exit(fails ? 1 : 0);
  }
})();
