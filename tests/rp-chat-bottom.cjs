// 06.12: the last chat card (a dua request) stayed under the fixed «Сообщение» field when it grew after the jump to the bottom.
const L = require('./e2e-lib.cjs');
const BASE = 'http://localhost:5191';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nav = async (pg, t) => { await pg.locator('nav.nav button', { hasText: t }).click(); await wait(900); };
async function signup(pg, name, email) {
  await pg.goto(BASE + '/');
  const f = pg.locator('.js-signup').first();
  await f.locator('input[name=name]').fill(name); await f.locator('input[name=email]').fill(email);
  await f.locator('button[type=submit]').click();
  await f.locator('input[name=code]').waitFor({ timeout: 5000 }); await f.locator('input[name=code]').fill(L.CODE);
  await f.locator('button[type=submit]').click(); await pg.waitForURL('**/app/**', { timeout: 8000 }); await wait(2500);
}
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5191); const br = await L.chromium.launch();
  const A = await L.phone(br, 'A');
  await signup(A, 'Ильгиз', 'i@test.dev');
  await nav(A, 'Круг'); await A.locator('button', { hasText: 'Я брат' }).click(); await wait(800);
  await A.locator('button', { hasText: 'Создать свой' }).click(); await wait(1000);
  await A.locator('button', { hasText: 'Бизнес' }).first().click();
  await A.locator('.cl-name input').fill('Ria Group');
  await A.locator('button', { hasText: 'Создать круг' }).click(); await wait(3000);
  const cl = JSON.parse(await A.evaluate(() => localStorage.getItem('lm.cloud')));
  const B = await L.phone(br, 'B'); await signup(B, 'Maxim', 'm@test.dev');
  await B.goto(`${BASE}/app/?c=${cl.circle}&n=x&k=biz`); await wait(2500); await nav(B, 'Круг');
  const j = B.locator('button', { hasText: /Вступить|Присоединиться/ }); if (await j.count()) { await j.first().click(); await wait(2500); }
  const today = new Date().toISOString().slice(0, 10);
  for (let i = 1; i <= 15; i++) await L.db.query(`insert into chat_msgs(code, uid, body) values ($1, $2, $3)`, [cl.circle, cl.uid, 'Сообщение ' + i]);
  for (const t of ['Ассаляму алейкум', 'Как вы братья?', 'Здесь можно поднять вести дела и бизнес'])
    await L.db.query(`insert into chat_msgs(code, uid, body) values ($1, $2, $3)`, [cl.circle, cl.uid, t]);
  await L.db.query(`insert into chat_msgs(code, uid, kind, body, ref) values ($1, $2, 'event', 'Братья не забывайте делать Дуа за проект', $3)`, [cl.circle, cl.uid, JSON.stringify({ t: 'dua', d: today })]);
  await A.reload(); await wait(3000); await nav(A, 'Круг'); await wait(1200);
  const ch = A.locator('button', { hasText: 'Чаты' }); if (await ch.count()) { await ch.first().click(); await wait(800); }
  await A.locator('.wa-row', { hasText: 'Ria' }).first().click(); await wait(3000);
  await A.evaluate(() => { const cc = document.querySelector('.cc'); let n = cc; while (n && n.parentElement && !n.parentElement.classList.contains('page')) n = n.parentElement; let s = n && n.nextElementSibling; while (s) { if (!s.classList.contains('cc-compose') && !s.querySelector('.cc-compose') && getComputedStyle(s).position !== 'fixed') s.style.display = 'none'; s = s.nextElementSibling; } });
  await A.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await wait(800);
  // late growth after the jump to the bottom (dua replies, fonts, photos load later)
  await A.evaluate(() => { const d = document.createElement('div'); d.id = 'late'; d.textContent = 'Ты просишь дуа (позже)'; d.style.height = '260px'; d.style.background = '#c90'; document.querySelector('.cc-list').appendChild(d); });
  await wait(800);
  const m = await A.evaluate(() => {
    const comp = document.querySelector('.cc-compose').getBoundingClientRect();
    const end = document.querySelector('.cc [class]:last-of-type');
    const last = document.getElementById('late').getBoundingClientRect().bottom;
    return { composeTop: Math.round(comp.top), composeH: Math.round(comp.height), lastBottom: Math.round(last), ccH: document.querySelector('.cc').style.getPropertyValue('--cc-h') };
  });
  console.log(await A.evaluate(() => { const cc = document.querySelector('.cc'); const r = cc.getBoundingClientRect(); return { ccBottom: Math.round(r.bottom), pad: getComputedStyle(cc).paddingBottom, docH: document.documentElement.scrollHeight, y: scrollY, below: [...document.querySelectorAll('body *')].filter((e) => { const b = e.getBoundingClientRect(); return b.top >= r.bottom - 2 && b.height > 10 && getComputedStyle(e).position !== 'fixed' && !e.closest('.cc-compose,nav'); }).slice(0, 6).map((e) => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().top) + '-' + Math.round(e.getBoundingClientRect().bottom)), pageB: Math.round(document.querySelector('.page.wa').getBoundingClientRect().bottom), tail: [...cc.children].slice(-4).map((e) => e.className + ':' + Math.round(e.getBoundingClientRect().bottom)) }; }));
  console.log(m, m.lastBottom <= m.composeTop ? 'OK: last card above the field' : 'FAIL: hidden under the field');
  await A.screenshot({ path: '/tmp/rp/chat-bottom.png' });
  console.log(L.errors.filter((e) => !/founder_tiers/.test(e)).slice(0, 5));
  await br.close(); srv.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
