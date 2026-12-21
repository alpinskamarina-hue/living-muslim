// Run: npx vite --port 5199, then node tests/e2e-basket3.cjs [outdir]
// «Корзина», step 3: a family list shared by two phones (the database is a fake in this file), who added what,
// «куплено» seen by the other, an invite link, and the month limit as a goal in «Цели».
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5199';
const OUT = (process.argv[2] || __dirname + '/shots') + '/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK', m); };

// A tiny in-memory copy of supabase/basket.sql.
const db = { lists: {}, members: {}, items: {} }; // members: uid -> {list, name, at}
const uidOf = (req) => ({ 'Bearer tokA': 'uA', 'Bearer tokB': 'uB' })[req.headers().authorization];
const my = (u) => {
  const m = db.members[u]; if (!m) return null; const l = db.lists[m.list];
  return { id: m.list, code: l.code, members: Object.entries(db.members).filter(([, x]) => x.list === m.list).sort((a, b) => a[1].at - b[1].at).map(([k, x]) => ({ name: x.name, me: k === u })), items: Object.values(db.items[m.list] || {}) };
};
const apply = (list, put, del) => {
  const it = (db.items[list] ||= {});
  for (const x of put || []) it[x.id] = x;
  for (const id of del || []) delete it[id];
};
let n = 0;
function rpc(fn, u, a) {
  if (fn === 'lm_basket_create') { if (!db.members[u]) { const id = 'L' + ++n; db.lists[id] = { code: 'K7MX2Q' }; db.members[u] = { list: id, name: a.p_name, at: n }; } apply(db.members[u].list, a.p_items); return my(u); }
  if (fn === 'lm_basket_join') { const id = Object.keys(db.lists).find((k) => db.lists[k].code === a.p_code); if (!id) return { err: 'nocode' }; db.members[u] = { list: id, name: a.p_name, at: ++n }; apply(id, a.p_items); return my(u); }
  if (fn === 'lm_basket_sync') { if (!db.members[u]) return null; apply(db.members[u].list, a.p_put, a.p_del); return my(u); }
  if (fn === 'lm_basket_leave') { delete db.members[u]; return null; }
  return null;
}
async function open(b, who, { url = '/app/', list = [], history = [], limit } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam' });
  await ctx.route(/nominatim|overpass|open-meteo|supabase/, async (r) => {
    const m = /rpc\/(lm_basket_\w+)/.exec(r.request().url());
    if (!m) return r.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    const out = rpc(m[1], uidOf(r.request()), JSON.parse(r.request().postData() || '{}'));
    if (out && out.err) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: out.err }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(out) });
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await pg.clock.install({ time: new Date('2026-12-10T15:00:00+01:00') });
  await pg.goto(BASE + '/app/');
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
  await pg.evaluate(({ who, list, history, limit }) => {
    const r = JSON.parse(localStorage.getItem('qadam.v1')); localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.pall', '1');
    r.settings = { ...r.settings, name: who.name, place: 'Амстердам', lat: 52.3676, lng: 4.9041, path: 'steady', lang: 'ru', theme: 'light' };
    r.basket = { cur: '€', budget: 50, shops: ['AH'], dua: false, useList: true, trip: null, history, list, prices: { 'молоко': 1.49, 'хлеб': 2.1 }, ...(limit ? { monthLimit: limit } : {}) };
    localStorage.setItem('qadam.v1', JSON.stringify(r));
    localStorage.setItem('lm.auth', JSON.stringify({ access_token: who.tok, refresh_token: 'ref', expires_at: Date.now() + 3600e3 * 24 * 30, user: { id: who.uid, email: who.uid + '@test.dev' } }));
  }, { who, list, history, limit });
  await pg.goto(BASE + url); await wait(1500);
  if (url === '/app/') {
    await pg.getByRole('button', { name: 'Практика', exact: true }).last().click(); await wait(400);
    await pg.locator('.prow', { hasText: 'Корзина' }).first().click(); await wait(500);
  }
  return { ctx, pg };
}
const st = (pg) => pg.evaluate(() => JSON.parse(localStorage.getItem('qadam.v1')));
const A = { name: 'Марьям', tok: 'tokA', uid: 'uA' }, B = { name: 'Юсуф', tok: 'tokB', uid: 'uB' };
(async () => {
  const b = await chromium.launch();
  const history = [
    { id: 'h1', date: '2026-12-02', shop: 'AH', budget: 80, items: [{ id: 'a', name: 'Курица', price: 60, qty: 1, planned: true }], total: 60, saved: 0 },
    { id: 'h2', date: '2026-12-07', shop: 'Lidl', budget: 80, items: [{ id: 'b', name: 'Финики', price: 72, qty: 1 }], total: 72, saved: 0 },
  ];
  const a = await open(b, A, { history, limit: 400 });
  await a.pg.locator('.seg button', { hasText: 'Список' }).click(); await wait(200);
  await a.pg.locator('.bk .task-add input').last().fill('молоко 2, хлеб');
  await a.pg.locator('.bk .task-add .pri-btn', { hasText: 'Добавить' }).click(); await wait(200);
  await a.pg.locator('.bk-share .pri-btn', { hasText: 'Сделать общим' }).click();
  await a.pg.locator('.bk-share.on').waitFor({ timeout: 5000 });
  ok((await a.pg.locator('.bk-share.on').innerText()).includes('K7MX2Q'), 'A: list is shared, code shown');
  ok(Object.keys(db.items.L1).length === 2, 'server has A\'s 2 lines');
  ok(Object.values(db.items.L1).every((x) => x.by === 'Марьям' && x.bu === 'uA'), 'lines carry who added them');
  await a.pg.screenshot({ path: OUT + 'bk3-1-shared.png' });

  // B opens the invite link with a line of their own.
  const bb = await open(b, B, { url: '/app/?basket=K7MX2Q', list: [{ id: 'f', name: 'Финики', qty: 1 }] });
  await bb.pg.locator('.bk-share', { hasText: 'Вас пригласили' }).waitFor({ timeout: 5000 });
  ok((await bb.pg.locator('.bk-share input').inputValue()) === 'K7MX2Q', 'B: invite link fills the code');
  await bb.pg.screenshot({ path: OUT + 'bk3-2-invite.png' });
  await bb.pg.locator('.bk-share .pri-btn', { hasText: 'Войти в список' }).click();
  await bb.pg.locator('.bk-share.on').waitFor({ timeout: 5000 });
  ok((await bb.pg.locator('.bk-share.on').innerText()).includes('вы и Марьям'), 'B: sees who is in the list');
  ok(await bb.pg.locator('.bk-it').count() === 3, 'B: 3 lines (2 from A + own)');
  ok((await bb.pg.locator('.bk-it', { hasText: 'Молоко' }).locator('.bk-who').innerText()) === 'М', 'B: A\'s line marked М');
  // B buys the bread.
  await bb.pg.locator('.bk-it', { hasText: 'Хлеб' }).locator('input[type=checkbox]').check();
  await bb.pg.clock.runFor(1500); await wait(500);
  const bread = Object.values(db.items.L1).find((x) => x.name === "Хлеб");
  ok(bread.got && bread.gotBy === 'Юсуф', 'server: bread bought by Юсуф');

  // A's phone picks it up on the next 15 s sync.
  await a.pg.clock.runFor(16000); await wait(600);
  const rowA = a.pg.locator('.bk-it', { hasText: 'Хлеб' });
  ok((await rowA.innerText()).includes('куплено · Юсуф'), 'A: sees «куплено · Юсуф»');
  ok(await a.pg.locator('.bk-it', { hasText: 'Финики' }).count() === 1, 'A: sees B\'s line');
  ok((await a.pg.locator('.bk-it', { hasText: 'Финики' }).locator('.bk-who').innerText()) === 'Ю', 'A: B\'s line marked Ю');
  await a.pg.screenshot({ path: OUT + 'bk3-3-bought.png' });

  // A removes the milk; B no longer has it after a sync.
  await a.pg.locator('.bk-it', { hasText: 'Молоко' }).locator('.bk-q button').first().click(); await wait(100);
  let s = await st(a.pg);
  ok(s.basket.list.find((x) => x.name === 'Молоко').qty === 1, 'A: milk 2 → 1');
  await a.pg.locator('.bk-it', { hasText: 'Молоко' }).locator('.bk-q button').first().click();
  await a.pg.clock.runFor(1500); await wait(500);
  ok(!Object.values(db.items.L1).some((x) => x.name === 'Молоко'), 'server: milk removed');
  await bb.pg.clock.runFor(16000); await wait(600);
  ok(await bb.pg.locator('.bk-it', { hasText: 'Молоко' }).count() === 0, 'B: milk gone too');

  // Month limit → goal in «Цели».
  await a.pg.locator('.seg button', { hasText: 'Месяц' }).click(); await wait(200);
  await a.pg.locator('.bk-goal-btn').click(); await wait(200);
  s = await st(a.pg);
  const g = s.goals.find((x) => x.source === 'basket');
  ok(g && g.target === 400, 'goal made with the 400 limit');
  ok((await a.pg.locator('.bk-goal-on').count()) === 1, 'month shows the goal is on');
  await a.pg.screenshot({ path: OUT + 'bk3-4-month.png', fullPage: true });
  await a.pg.locator('.icon-btn[aria-label="Выйти"]').first().click(); await wait(200);
  await a.pg.getByRole('button', { name: 'Цели', exact: true }).last().click(); await wait(500);
  const card = a.pg.locator('.g-card', { hasText: 'Продукты в рамках бюджета' });
  ok((await card.innerText()).includes('Осталось €268.00 до конца месяца'), 'goal card: €268 left');
  ok((await card.innerText()).includes('€132.00 из €400.00 за месяц'), 'goal card: spent of limit');
  await a.pg.screenshot({ path: OUT + 'bk3-5-goal.png' });
  await card.locator('.g-top').click(); await wait(300);
  ok((await a.pg.locator('.g-big').innerText()).includes('€268.00'), 'goal view: money left');
  await a.pg.screenshot({ path: OUT + 'bk3-6-goal-view.png' });
  // A change of the limit in Корзина moves the goal.
  await a.pg.locator('.g-step .g-go').click(); await wait(500);
  ok(await a.pg.locator('.bk').count() === 1, 'goal step opens Корзина');

  await b.close();
  console.log('ALL OK');
})().catch((e) => { console.error(e); process.exit(1); });
