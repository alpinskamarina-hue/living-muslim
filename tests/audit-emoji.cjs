// Crawls the app one tap deep from every tab and lists emoji that are still visible on screen (not in people's messages).
const L = require('./e2e-lib.cjs');
const BASE = 'http://localhost:5192';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const found = new Map();
async function collect(pg, where) {
  const items = await pg.evaluate(() => {
    const re = /\p{Extended_Pictographic}/u; const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) {
      const t = n.nodeValue; if (!re.test(t)) continue;
      const el = n.parentElement; if (!el || el.closest('.cc-t, .cc-cap, textarea, input, .cc-q, .st-txt, svg')) continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const cls = []; let e = el; for (let i = 0; i < 3 && e; i++, e = e.parentElement) cls.push(e.className && typeof e.className === 'string' ? e.className.split(' ')[0] : e.tagName.toLowerCase());
      out.push(t.trim().slice(0, 50) + '  @' + cls.join('<'));
    }
    return out;
  });
  for (const it of items) { if (!found.has(it)) found.set(it, where); }
}
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5192);
  const br = await L.chromium.launch();
  const A = await L.phone(br, 'A');
  await A.goto(BASE + '/');
  const f = A.locator('.js-signup').first();
  await f.locator('input[name=name]').fill('Умар'); await f.locator('input[name=email]').fill('umar@test.dev'); await f.locator('button[type=submit]').click();
  await f.locator('input[name=code]').waitFor({ timeout: 5000 }); await f.locator('input[name=code]').fill(L.CODE); await f.locator('button[type=submit]').click();
  await A.waitForURL('**/app/**', { timeout: 8000 }); await wait(2500);
  const tabs = await A.locator('nav.nav button').allInnerTexts();
  for (let ti = 0; ti < tabs.length; ti++) {
    const go = async () => { await A.goto(BASE + '/app/'); await wait(1500); await A.locator('nav.nav button').nth(ti).click(); await wait(1200); };
    await go(); await collect(A, tabs[ti].trim());
    const n = Math.min(45, await A.locator('main button, main a[href], main [role=button]').count());
    for (let i = 0; i < n; i++) {
      try {
        await go();
        const b = A.locator('main button, main a[href], main [role=button]').nth(i);
        if (!(await b.isVisible())) continue;
        const label = (await b.innerText()).trim().split('\n')[0].slice(0, 30);
        if (/Выйти|Удалить|Выход/.test(label)) continue;
        await b.click({ timeout: 2000 }); await wait(900);
        await collect(A, `${tabs[ti].trim()} › ${label}`);
      } catch { /* skip */ }
    }
  }
  for (const q of ['?umrah', '?path=new', '?sadaqa', '?khutba', '?asks']) { try { await A.goto(BASE + '/app/' + q); await wait(2000); await collect(A, q); } catch { /* */ } }
  const lines = [...found.entries()].map(([t, w]) => `${w}  |  ${t}`).sort();
  require('fs').writeFileSync(__dirname + '/shots/emoji-left.txt', lines.join('\n'));
  console.log('left:', lines.length);
  await br.close(); srv.close(); await L.db.end(); process.exit(0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
