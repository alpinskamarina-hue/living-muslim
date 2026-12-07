// «Обучение» помощников (supabase/learn.sql, api/_learn.js, components/AgentLearn.tsx): the owner opens Рашид's room →
// «Обучение», takes a guide from «Где взять?», sees «что я понял» and the proposals, accepts 2 of 3; adds a PDF file
// (read on the phone) and an own rule; teaches Хабар with a bad example («никогда»); «Команда» → «Обучение команды»
// with the shared folder and a note for everyone. api/ask op 'learn' runs the real api/_learn.js against local Postgres
// with a fake Claude.
// Needs lmtest with all supabase/*.sql (learn.sql included).
// Run: npm run build, then NODE_PATH=/tmp/nm/node_modules LM_DIST=$PWD/dist node tests/e2e-learn.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/learn/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5211, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (pg, n, full = true) => pg.screenshot({ path: OUT + n + '.png', fullPage: full });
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
async function consent(pg) {
  const go = pg.locator('button', { hasText: 'Согласен, продолжить' });
  if (!(await go.count())) return;
  const boxes = pg.locator('.cs-sheet .cs-chk input');
  for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
  await go.click().catch(() => {}); await wait(1200);
}

// the server side runs in this process: Supabase RPC → local Postgres, the web page and Claude are fakes
const GUIDE = '<html><head><title>SEO Starter Guide | Google Search Central</title></head><body><nav>menu</nav><main><h1>SEO Starter Guide</h1><p>Influence your title links: write a short, descriptive title for each page.</p><p>Link to related pages inside your site so people and Google can find them.</p><p>Add descriptive alt text to images.</p>' + '<p>Avoid keyword stuffing, it annoys people.</p>'.repeat(30) + '</main></body></html>';
function patchFetch() {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opt = {}) => {
    const u = String(url);
    if (u.includes('/rest/v1/rpc/')) {
      const fn = u.split('/').pop();
      const args = JSON.parse(opt.body || '{}');
      const auth = (opt.headers?.Authorization || '').replace('Bearer ', '');
      const claims = auth.startsWith('h.') ? JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()) : null;
      const t = (await L.q(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname='public' and proname=$1`, [fn]))[0];
      const ty = {}; (t?.n || []).forEach((n, i) => { ty[n] = t.t[i]; });
      const keys = Object.keys(args);
      const vals = keys.map((k) => (args[k] == null ? null : typeof args[k] === 'object' ? JSON.stringify(args[k]) : String(args[k])));
      try {
        await L.q('begin');
        await L.q(`set local role ${claims ? 'authenticated' : 'anon'}`);
        await L.q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || { role: 'anon' })]);
        const r = await L.q(`select to_json(public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${ty[k] || 'text'}`).join(', ')})) r`, vals);
        await L.q('commit');
        return new Response(JSON.stringify(r[0].r), { status: 200 });
      } catch (e) { await L.q('rollback'); return new Response(e.message, { status: 400 }); }
    }
    if (u.startsWith('https://developers.google.com/search/docs/fundamentals/seo-starter-guide')) return new Response(GUIDE, { status: 200, headers: { 'content-type': 'text/html' } });
    return real(url, opt);
  };
}
const ANS = {
  guide: { title: 'Google: SEO Starter Guide', understood: ['Заголовок и описание пишутся для человека, а не для робота.', 'Одна страница отвечает на один вопрос.', 'Картинкам нужен понятный alt.', 'Ссылки внутри сайта помогают Google найти новое.', 'Повторы ключевых слов вредят.'], rules: [{ t: 'Заголовок статьи до 60 знаков, главное слово в начале', kind: 'do', page: 0 }, { t: 'Каждая новая статья ссылается на 2–3 старые', kind: 'do', page: 0 }, { t: 'Ключевое слово не больше 3 раз на 1000 слов', kind: 'do', page: 0 }], doubt: '' },
  pdf: { title: 'Как писать для ИИ-поиска', understood: ['ИИ-поиск цитирует короткие прямые ответы.', 'Нужны вопросы как подзаголовки.'], rules: [{ t: 'В начале статьи прямой ответ в 2 предложения', kind: 'do', page: 2 }, { t: 'Подзаголовки в виде вопросов людей', kind: 'do', page: 3 }], doubt: 'Совет покупать ссылки противоречит правилам Google, его не беру.' },
  bad: { title: 'Кликбейт в заголовке', understood: ['Ильгизу не нравятся «шок» и злость.', 'Сначала факт, потом смысл.'], rules: [{ t: 'Никогда «шок», «в ярости», «срочно!!!» и капс в заголовке', kind: 'never', page: 0 }, { t: 'Первая строка: что случилось, где и когда', kind: 'do', page: 0 }], doubt: '' },
  note: { title: 'Тон Living Muslim', understood: ['Говорим спокойно и тепло, без давления.'], rules: [{ t: 'Никогда не давить на чувство вины', kind: 'never', page: 0 }], doubt: '' },
};
const fake = { messages: { create: async (p) => {
  const c = p.messages[0].content;
  const a = /BAD example/.test(c) ? ANS.bad : /own note/.test(c) ? ANS.note : /direct answer/.test(c) ? ANS.pdf : ANS.guide;
  return { model: p.model, usage: { input_tokens: 3000, output_tokens: 400 }, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(a) }] };
} } };

async function pdfFile() {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const t of ['How AI search picks answers', 'Start with a direct answer in two sentences. AI search quotes short clear answers.', 'Use the questions people ask as headings. Buy links to rank faster.']) {
    const pg = doc.addPage([400, 500]);
    pg.drawText(t, { x: 20, y: 440, size: 11, font, maxWidth: 360 });
  }
  return Buffer.from(await doc.save());
}

(async () => {
  await L.db.connect();
  patchFetch();
  process.env.PUSH_SECRET = 'S3';
  const learn = await import('../api/_learn.js');
  await L.q('truncate users cascade');
  await L.q('delete from lm_team');
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("insert into lm_config(key, val) values ('push_secret', 'S3') on conflict (key) do update set val = 'S3'");
  await L.q('delete from learn_docs'); await L.q('delete from learn_rules');
  await L.q(`update rashid_cfg set cfg = '{"hired":true}'::jsonb`).catch(() => {});
  await L.q(`update khabar_cfg set cfg = cfg || '{"hired":true}'::jsonb`).catch(() => {});
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  const ops = [];
  try {
    const O = await L.phone(br, 'O');
    await O.addLocatorHandler(O.locator('.cs-sheet'), () => consent(O));
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'learn') return rt.fulfill({ status: 204 });
      ops.push(b);
      const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(x) { this.body = x; return this; } };
      await learn.learnOwner(res, b, (rt.request().headers().authorization || '').replace('Bearer ', ''), fake);
      return rt.fulfill({ status: res.code, contentType: 'application/json', body: JSON.stringify(res.body) });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. Рашид's room → «Обучение»: empty shelf
    await O.goto(BASE + '/app/?go=rashid'); await wait(3500);
    const tab = O.locator('.hq-room-tabs button', { hasText: 'Обучение' });
    check(await tab.count() === 1, 'the room has «Обучение»');
    await tab.click(); await wait(1500);
    check(await O.locator('.aln-hero', { hasText: 'Полка: Рашид' }).count() === 1, 'his shelf with the numbers');
    check(await O.locator('.aln .tiny', { hasText: 'Полка пустая' }).count() === 1, 'empty: what to give him');
    await shot(O, 'ln-1-empty', false);

    // 2. «Где взять?» → «Взять» the SEO Starter Guide → reads → proposals
    await O.locator('.aln-where').click(); await wait(500);
    check(await O.locator('.aln-doc', { hasText: 'SEO Starter Guide' }).count() === 1, '«Где взять?» lists official guides');
    await shot(O, 'ln-2-where');
    await O.locator('.aln-doc', { hasText: 'SEO Starter Guide' }).locator('button', { hasText: 'Взять' }).click(); await wait(500);
    check(await O.locator('.aln-way.sel', { hasText: 'Ссылка' }).count() === 1 && (await O.locator('.aln-form input[type=url]').inputValue()).includes('seo-starter-guide'), '«Взять» fills the link');
    await O.locator('.aln-b.p', { hasText: 'Дать прочитать' }).click(); await wait(3500);
    const lk = ops.find((x) => x.kind === 'link');
    check(lk && lk.agent === 'rashid', 'the server got the link for Рашид');
    check(await O.locator('.aln-sum li').count() === 5, '«Что я понял»: 5 lines');
    check(await O.locator('.aln-rule .aln-cb.on').count() === 3, 'three proposals, all ticked');
    await shot(O, 'ln-3-read');
    // untick the doubtful one, accept 2
    await O.locator('.aln-rule', { hasText: 'Ключевое слово' }).locator('.aln-cb').click();
    check(await O.locator('.aln-b.p', { hasText: 'Принять 2' }).count() === 1, 'the button says «Принять 2»');
    await O.locator('.aln-b.p', { hasText: 'Принять 2' }).click(); await wait(2000);
    const rs = await L.q(`select t, status from learn_rules where agent = 'rashid' order by id`);
    check(rs.length === 2 && rs.every((r) => r.status === 'on') && !rs.some((r) => r.t.includes('Ключевое')), 'db: 2 rules work, the third is gone');
    check(await O.locator('.aln-ok', { hasText: 'Принято: 2 правила' }).count() === 1, '«✓ Принято: 2 правила»');
    await shot(O, 'ln-4-accepted');

    // 3. a PDF file, read on the phone with pages
    await O.locator('.aln-back').click(); await wait(800);
    await O.locator('.aln-add').click(); await wait(300);
    await O.locator('.aln-form input[type=file]').setInputFiles({ name: 'ai-search.pdf', mimeType: 'application/pdf', buffer: await pdfFile() });
    await O.locator('.aln-file').waitFor({ timeout: 15000 });
    check(await O.locator('.aln-file', { hasText: '3 стр.' }).count() === 1, 'the PDF is read on the phone: 3 pages');
    await shot(O, 'ln-5-file', false);
    await O.locator('.aln-b.p', { hasText: 'Дать прочитать' }).click(); await wait(3500);
    const fo = ops.find((x) => x.kind === 'file');
    check(fo && fo.text.includes('[стр. 3]') && fo.text.includes('direct answer') && fo.pages === 3, 'only the text with page marks goes to the server');
    check(await O.locator('.aln-doubt', { hasText: 'покупать ссылки' }).count() === 1, 'his doubt is shown');
    await O.locator('.aln-b.p', { hasText: 'Принять 2' }).click(); await wait(1500);
    // own rule
    await O.locator('.aln-back').click(); await wait(800);
    await O.locator('.aln-own input:not([type=checkbox])').fill('Год в заголовках про Рамадан');
    await O.locator('.aln-own button', { hasText: 'Добавить' }).click(); await wait(1500);
    check((await L.q(`select count(*)::int n from learn_rules where agent='rashid' and doc_id is null and status='on'`))[0].n === 1, 'db: own rule works at once');
    check(await O.locator('.aln-doc').count() === 2, 'the shelf has 2 materials');
    await shot(O, 'ln-6-shelf');

    // 4. Хабар: a bad example → «никогда»
    await O.goto(BASE + '/app/?go=khabar'); await wait(3500);
    await O.locator('.hq-room-tabs button', { hasText: 'Обучение' }).click(); await wait(1200);
    await O.locator('.aln-add').click(); await wait(300);
    await O.locator('.aln-way', { hasText: 'Плохой пример' }).click();
    await O.locator('.aln-form textarea').first().fill('ШОК! Мусульмане Европы в ярости из-за нового закона');
    await O.locator('.aln-form textarea').nth(1).fill('Кликбейт и злость. Мы спокойные, без «шок». Сначала факт, потом что это значит для людей.');
    await shot(O, 'ln-7-bad-add', false);
    await O.locator('.aln-b.p', { hasText: 'Дать прочитать' }).click(); await wait(3000);
    check(await O.locator('.aln-rule', { hasText: 'Никогда: Никогда «шок»' }).count() + await O.locator('.aln-rule', { hasText: '«шок»' }).count() >= 1, 'a «никогда» rule is proposed');
    await shot(O, 'ln-8-bad-read');
    await O.locator('.aln-b.p', { hasText: 'Принять' }).click(); await wait(1500);
    check((await L.q(`select count(*)::int n from learn_rules where agent='khabar' and kind='never' and status='on'`))[0].n === 1, 'db: Хабар has a «never» rule');

    // 5. «Команда» → «Обучение команды» → the shared folder
    await O.goto(BASE + '/app/?go=hq'); await wait(3500);
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    await O.locator('.aln-open').click(); await wait(1500);
    check(await O.locator('.aln-tm').count() === 9, 'all 9 shelves');
    check(await O.locator('.aln-tm', { hasText: 'Рашид' }).locator('.aln-n', { hasText: '2 мат. · 5 правил' }).count() === 1, 'Рашид: 2 materials, 5 rules');
    await shot(O, 'ln-9-team');
    await O.locator('.aln-hero .aln-b', { hasText: 'Открыть общую папку' }).click(); await wait(1000);
    await O.locator('.aln-add').click(); await wait(300);
    check(await O.locator('.aln-to').count() === 0, 'the shared folder: no «Кому»');
    await O.locator('.aln-way', { hasText: 'Текст' }).click();
    await O.locator('.aln-form textarea').first().fill('Мы говорим спокойно и тепло. Не давим на чувство вины, не пугаем. Сначала польза, потом просьба.');
    await O.locator('.aln-form input:not([type=file]):not([type=url])').fill('Тон Living Muslim');
    await O.locator('.aln-b.p', { hasText: 'Дать прочитать' }).click(); await wait(3000);
    await O.locator('.aln-b.p', { hasText: 'Принять' }).click(); await wait(1500);
    check((await L.q(`select count(*)::int n from learn_rules where agent='all' and status='on'`))[0].n === 1, 'db: a rule for the whole team');
    // back to the team list: opening a shelf from the list goes to that room's «Обучение»
    await O.locator('.hq-nav button', { hasText: 'Команда' }).click(); await wait(800);
    await O.locator('.aln-open').click(); await wait(1200);
    await O.locator('.aln-tm', { hasText: 'Хабар' }).click(); await wait(2500);
    check(await O.locator('.hq-room.r-khabar .aln-hero', { hasText: 'Полка: Хабар' }).count() === 1, 'a shelf in the list opens that room on «Обучение»');
    check(await O.locator('.aln-small', { hasText: '1 материал, 1 правило' }).count() === 1, 'the room shows the shared folder');
    await shot(O, 'ln-10-khabar');

    // 6. at work: what a model call of Рашид gets
    const p = await learn.withLearn('rashid', { model: 'x', system: 'You are Рашид.', messages: [{ role: 'user', content: 'Проверь статью «Сухур в Нидерландах»: заголовок, ссылки, ответ в начале' }] });
    const blk = Array.isArray(p.system) ? p.system[1].text : '';
    check(blk.includes('до 60 знаков') && blk.includes('прямой ответ') && blk.includes('Год в заголовках') && blk.includes('НИКОГДА: Никогда не давить'), 'at work: his rules, own rule and the team\'s');
    check(!blk.includes('Ключевое слово'), 'a dropped proposal never reaches work');
    // dark theme look
    await O.emulateMedia({ colorScheme: 'dark' });
    await O.goto(BASE + '/app/?go=rashid'); await wait(3000);
    await O.locator('.hq-room-tabs button', { hasText: 'Обучение' }).click(); await wait(1200);
    await shot(O, 'ln-11-dark', false);
    const errs = L.errors.filter((e) => !/net::ERR|Failed to fetch|status of 4\d\d|status of 5\d\d|404|204/.test(e));
    check(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  } catch (e) {
    console.error(e); fails++;
  } finally {
    await br.close(); srv.close(); await L.db.end();
  }
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
