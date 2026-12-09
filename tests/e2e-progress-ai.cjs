// Steps of the assistant and of «Фото еды» instead of three dots (09.12). Stand as tests/e2e-progress.cjs; /api/* is faked here.
const L = require('./e2e-lib.cjs');
const OUT = process.env.OUT || __dirname + '/shots/';
const BASE = 'http://localhost:5194';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}
(async () => {
  await L.db.connect();
  await L.db.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$; truncate auth.users cascade;`);
  const srv = L.server(5194);
  const br = await L.chromium.launch();
  try {
    const A = await L.phone(br, 'A');
    await A.addLocatorHandler(A.locator('.cs-sheet'), () => consent(A));
    let n = 0;
    await A.context().route(/\/api\/ask/, async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op) return rt.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      const last = (b.messages || []).at(-1);
      const tool = Array.isArray(last?.content) && last.content.some((c) => c.type === 'tool_result');
      const q = typeof last?.content === 'string' && /Фаджр/.test(last.content);
      if (!tool && !q) return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'Ассаляму алейкум!' }) });
      await wait(2600);
      const body = !tool
        ? { text: '', calls: [{ id: 't1', name: 'read_data', input: { what: 'prayers', days: 7 } }, { id: 't2', name: 'set_reminder', input: { text: 'Фаджр', time: '05:40' } }], content: [{ type: 'tool_use', id: 't1', name: 'read_data', input: {} }, { type: 'tool_use', id: 't2', name: 'set_reminder', input: {} }] }
        : { text: 'Фаджр отмечен 3 из 7. Поставил напоминание на 5:40, ин шаа Аллах.' };
      return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await A.goto(BASE + '/');
    const f = A.locator('.js-signup').first();
    await f.locator('input[name=name]').fill('Ильгиз'); await f.locator('input[name=email]').fill('ilgiz@test.dev');
    await f.locator('button[type=submit]').click(); await f.locator('input[name=code]').waitFor({ timeout: 5000 });
    await f.locator('input[name=code]').fill(L.CODE); await f.locator('button[type=submit]').click();
    await A.waitForURL('**/app/**', { timeout: 8000 }); await wait(3000);
    await A.locator('.ai-fab').click(); await wait(1500);
    const ta = A.locator('.ai-input textarea, form textarea').last();
    await ta.fill('Почему я пропускаю Фаджр? Посмотри мою неделю и поставь будильник');
    await A.locator('button[type=submit][aria-label="Отправить"]').last().click();
    await wait(1200); say('round 1:', await A.locator('.prg-ai').innerText().then((x) => x.replace(/\n+/g, ' | ')).catch(() => '-'));
    await A.screenshot({ path: OUT + 'ai-1.png' });
    await wait(2700); say('round 2:', await A.locator('.prg-ai').innerText().then((x) => x.replace(/\n+/g, ' | ')).catch(() => '-'));
    await A.screenshot({ path: OUT + 'ai-2.png' });
    await wait(3000); say('answer:', await A.locator('.ai-msg').last().innerText().catch(() => '-'));
  } catch (e) { console.error('FAIL', e); }
  say('errors:', L.errors.filter((e) => !/lm_hit|lm_nikah|lm_course|courses|founder/.test(e)).slice(0, 10));
  await br.close(); srv.close(); await L.db.end();
})();
