// «Обращения» (supabase/feedback.sql, src/feedback.ts): the assistant asks «всё ли получается?», takes a problem
// with a screenshot, passes it after «Да, передай» (the model is faked), the owner sees it in «Для владельца» →
// «Обращения» with Hakim's note, presses «Починили ✓», and the person's assistant tells them.
// Run: lmtest with schema, nicks, claim-fix, signups, admin, push, usage, assistant, hakim, feedback; npm run build;
// LM_DIST=dist node tests/e2e-feedback.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/feedback/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5197';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const shot = (pg, n) => pg.screenshot({ path: OUT + n + '.png' });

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
}

// The faked model: asks to confirm, then calls send_feedback after «Да, передай».
let turn = 0;
function fakeAsk(rt) {
  const b = JSON.parse(rt.request().postData() || '{}');
  if (b.op) return rt.fulfill({ status: 204 });
  const msgs = b.messages || [];
  const last = msgs[msgs.length - 1];
  const lastText = typeof last.content === 'string' ? last.content : (last.content || []).map((x) => x.text || '').join('');
  const isTool = Array.isArray(last.content) && last.content.some((x) => x.type === 'tool_result');
  const j = (o) => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
  turn++;
  if (isTool) return j({ text: 'Передала ✓ Команда читает каждое сообщение. Пока можно заполнить анкету с компьютера.' });
  if (/Да, передай/.test(lastText)) {
    const content = [{ type: 'tool_use', id: 'tu1', name: 'send_feedback', input: { kind: 'bug', section: 'nikah', title: 'Никах: анкета не сохраняется на шаге 3', details: 'Жму «Дальше» на шаге 3, ничего не происходит', notify: true, screenshot: true } }];
    return j({ text: '', calls: [{ id: 'tu1', name: 'send_feedback', input: content[0].input }], content });
  }
  if (/не работает|не сработало/.test(lastText)) return j({ text: 'Спасибо, что сказала, это очень помогает. Где это было и что случилось? Можешь приложить скриншот 📎.' });
  return j({ text: 'Поняла. Я передам так: **«Никах: анкета не сохраняется на шаге 3»**. Телефон и последняя ошибка уйдут сами, ник увидит только владелец. Передать?\n[[ask:Да, передай|Без моего ника|Не надо]]' });
}

(async () => {
  await L.db.connect();
  await L.db.query(`insert into lm_admins values ('owner@test.dev') on conflict do nothing`).catch(() => {});
  await L.db.query('delete from lm_feedback');
  const srv = L.server(5197);
  const br = await L.chromium.launch();
  const A = await L.phone(br, 'A');
  const O = await L.phone(br, 'O');
  await O.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await A.route('**/api/ask', fakeAsk);
  await O.route('**/api/ask', (rt) => rt.fulfill({ status: 204 }));
  try {
    await signup(A, 'Амина', 'amina@test.dev');
    await A.locator('button', { hasText: 'Я сестра' }).first().click().catch(() => {}); await wait(800);
    await A.locator('button', { hasText: /Разберусь сам|Позже|Пропустить/ }).first().click().catch(() => {}); await wait(500);
    await A.evaluate(() => { localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.ai.tipd', JSON.stringify({ d: new Date().toISOString().slice(0, 10), n: 3 })); });
    // 06.12 bug: a person who started days before this code still counted «day 1» and was never asked.
    await A.evaluate(() => {
      const st = JSON.parse(localStorage.getItem('qadam.v1') || '{}');
      const d = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10);
      st.prayers = { ...(st.prayers || {}), [d]: {} }; localStorage.setItem('qadam.v1', JSON.stringify(st));
      localStorage.setItem('lm.fb', JSON.stringify({ first: Date.now(), asked: [], keys: [] }));
    });
    await A.reload(); await wait(12500);
    ok(/3 дня/.test(await A.locator('.ai-nudge p').innerText().catch(() => '')), 'an earlier user (started 5 days ago) is asked at once');
    await shot(A, '00a-old-user');
    // A brand-new person: on day 1, after opening two sections.
    await A.evaluate(() => { localStorage.setItem('lm.fb', JSON.stringify({ first: Date.now(), asked: [], keys: [], real: true, today: [new Date().toISOString().slice(0, 10), ['practice', 'services']] })); });
    await A.reload(); await wait(12500);
    ok(/первое знакомство/.test(await A.locator('.ai-nudge p').innerText().catch(() => '')), 'a new person is asked on day 1 after looking around');
    await shot(A, '00b-day1');
    await A.goto(BASE + '/app/?pulsetest'); await wait(12500);
    await shot(A, '00-before');
    ok(await A.locator('.ai-nudge .ai-pulse button').count() === 4, 'the assistant asks «всё ли получается?» with 4 answers');
    ok(/3 дня/.test(await A.locator('.ai-nudge p').innerText()), 'day-3 text');
    await shot(A, '01-pulse');
    await A.locator('.ai-pulse button', { hasText: 'Что-то не работает' }).click(); await wait(2500);
    const moods = await L.q(`select mood, trig from lm_feedback where kind = 'mood'`);
    ok(moods.length === 1 && moods[0].mood === 'bug' && moods[0].trig === 'd3', 'the tap is kept as a mood number');
    ok(await A.locator('.ai-msg.me', { hasText: 'Что-то не работает' }).count() === 1, 'the chat opens with the answer');
    // The person explains and attaches a screenshot.
    await A.locator('input[type=file]').first().setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: require('fs').readFileSync(__dirname + '/../public/apple-touch-icon.png') });
    await wait(800);
    await A.locator('textarea').first().fill('Анкета в Никахе не сохраняется, жму Дальше и ничего');
    await A.locator('.ai-send, button[aria-label="Отправить"], button[type=submit][aria-label]').first().click(); await wait(2000);
    ok(await A.locator('.ai-asks button').count() === 3, 'reply buttons under the question «Передать?»');
    await shot(A, '02-confirm');
    await A.locator('.ai-asks button', { hasText: 'Да, передай' }).click(); await wait(3500);
    const rows = await L.q(`select kind, sec, title, nick, device, length(shot) shot, notify from lm_feedback where kind <> 'mood'`);
    ok(rows.length === 1 && rows[0].kind === 'bug' && rows[0].sec === 'nikah', 'the message reached the team');
    ok(rows[0].shot > 1000, 'with the screenshot');
    ok(rows[0].device.length > 0, 'with the phone family');
    ok(await A.locator('.ai-acts', { hasText: 'Передано команде' }).count() === 1, 'the chat shows «Передано команде»');
    await shot(A, '03-sent');

    // The owner.
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.goto(BASE + '/app/?go=hakim'); await wait(2500);
    await O.locator('.adm-tabs button', { hasText: 'Обращения' }).click(); await wait(1500);
    ok(await O.locator('.adm-fb-it').count() === 1, 'owner sees the message');
    ok(await O.locator('.adm-fb-hk').count() === 1, 'with Hakim\'s note');
    await O.locator('.adm-fb-it button', { hasText: 'Показать скриншот' }).click(); await wait(800);
    ok(await O.locator('.adm-fb-shot').count() === 1, 'screenshot opens');
    await O.locator('.adm-fb-it button', { hasText: 'Отчёт для Claude' }).click(); await wait(400);
    const clip = await O.evaluate(() => navigator.clipboard.readText());
    ok(/Отчёт Хакима для Claude/.test(clip) && /Никах/.test(clip), 'report for Claude copied');
    await shot(O, '04-owner');
    await O.locator('.adm-fb-it button', { hasText: 'Починили' }).click(); await wait(1200);
    const st = await L.q(`select status, delivered from lm_feedback where kind = 'bug'`);
    ok(st[0].status === 'done' && st[0].delivered === false, 'marked fixed, waiting to be told');

    // The person opens the app again: her assistant tells her.
    await A.goto(BASE + '/app/'); await wait(4000);
    ok(Number(await A.locator('.ai-fab .ai-unread').innerText().catch(() => '0')) >= 1, 'red number on the assistant button');
    await A.locator('.ai-fab').click(); await wait(1500);
    ok(await A.locator('.ai-msg.it', { hasText: 'Мы это починили' }).count() === 1, '«Спасибо, починили» in the chat');
    await shot(A, '05-fixed');
    const d = await L.q(`select delivered from lm_feedback where kind = 'bug'`);
    ok(d[0].delivered === true, 'marked as told');
    const errs = L.errors.filter((e) => !/lm_err|currentSubscription|PAGEERR.*push|lm_hakim|lm_admin|404|401/i.test(e));
    console.log(errs.slice(0, 10).join('\n'));
  } finally { await br.close(); srv.close(); await L.db.end(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
