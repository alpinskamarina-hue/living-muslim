// Забытые шаги (supabase/nudges.sql, src/steps.ts): Юсуф reminds a brother of a missing step by himself, the owner
// answers people stuck in one place through their assistants («Обращения» → «Застряли») and starts a campaign
// («Кампании»); the person's assistant tells the answer in his own voice.
// Run: lmtest with schema, nicks, claim-fix, signups, admin, push, usage, assistant, hakim, team, mail, feedback, nudges;
// npm run build; NODE_PATH=/tmp/nm/node_modules LM_DIST=dist node tests/e2e-nudges.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/nudges/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5198';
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
// An old phone: first opened 5 days ago, nothing asked yet, the greeting seen.
const oldPhone = (pg) => pg.evaluate(() => {
  const five = Date.now() - 5 * 864e5;
  localStorage.setItem('lm.ask', JSON.stringify({ first: five }));
  localStorage.setItem('lm.ai.hint', '1');
  localStorage.setItem('lm.ai.tipd', JSON.stringify({ d: new Date().toISOString().slice(0, 10), n: 3 }));
  localStorage.setItem('lm.fb', JSON.stringify({ first: five, asked: [Date.now() - 20 * 864e5], keys: ['d1', 'd3', 'd7'], real: true }));
  localStorage.removeItem('lm.nudge');
  localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
});

(async () => {
  await L.db.connect();
  await L.db.query(`insert into lm_admins values ('owner@test.dev') on conflict do nothing`).catch(() => {});
  for (const t of ['lm_nudges', 'lm_nudge_camps', 'lm_nudge_steps', 'lm_nudge_stuck', 'lm_feedback']) await L.db.query(`delete from ${t}`);
  const srv = L.server(5198);
  const br = await L.chromium.launch();
  const A = await L.phone(br, 'A');
  const O = await L.phone(br, 'O');
  for (const p of [A, O]) await p.route('**/api/ask', (rt) => rt.fulfill({ status: 204 }));
  try {
    await signup(A, 'Тимур', 'timur@test.dev');
    await A.locator('button', { hasText: 'Я брат' }).first().click().catch(() => {}); await wait(800);
    await A.locator('button', { hasText: /Разберусь сам|Позже|Пропустить/ }).first().click().catch(() => {}); await wait(500);
    await oldPhone(A);
    await A.goto(BASE + '/app/'); await wait(15000);
    const txt = await A.locator('.ai-nudge p').innerText().catch(() => '');
    console.log('   bubble:', txt.slice(0, 90));
    ok(await A.locator('.ai-nudge button', { hasText: 'Мне это не нужно' }).count() === 1, 'Юсуф brings up a missing step by himself, with «Мне это не нужно»');
    ok(await A.locator('.ai-nudge button', { hasText: 'Не сейчас' }).count() === 1, '… and «Не сейчас»');
    ok(!/Сестра/.test(txt), 'speaks to a brother');
    await shot(A, '01-step');
    const st = await L.q(`select steps, uid is not null signed from lm_nudge_steps`);
    ok(st.length === 1 && st[0].signed && st[0].steps.acct === 1, 'the phone reported its steps (signed in = done)');
    await A.locator('.ai-nudge button', { hasText: 'Не сейчас' }).click(); await wait(1200);
    const r1 = await L.q(`select src, step, status from lm_nudges`);
    ok(r1.length === 1 && r1[0].src === 'rule' && r1[0].status === 'later', `«Не сейчас» is counted (${r1[0]?.step})`);
    // Within 3 days nothing more, even after a reload.
    await A.reload(); await wait(14000);
    ok(await A.locator('.ai-nudge').count() === 0, 'no second reminder within 3 days');

    // Two people stuck in one place; the owner answers both through their assistants.
    const aUid = L.uidOf('timur@test.dev');
    await L.q(`insert into lm_feedback(uid, vid, kind, sec, title) values ($1, 'vA', 'question', 'me', 'Где поменять ник?'), (gen_random_uuid(), 'vZ', 'question', 'me', 'Не вижу, где @ник')`, [aUid]);
    await signup(O, 'Ильгиз', 'owner@test.dev');
    await O.goto(BASE + '/app/?go=hq'); await wait(3000);
    await O.locator('button', { hasText: 'Позже' }).first().click().catch(() => {}); await wait(500);
    ok(await O.locator('button', { hasText: 'Через помощника' }).count() === 2, '«Через помощника» on each message in «Решить»');
    await O.locator('button', { hasText: 'Команда' }).first().click(); await wait(1200);
    await O.locator('text=Обращения').first().click(); await wait(2500);
    await O.locator('.adm-nd-tabs button', { hasText: 'Застряли' }).click().catch(() => {}); await wait(1500);
    ok(await O.locator('.adm-fb-it', { hasText: '2 чел.' }).count() === 1, 'owner sees «застряли: 2 чел.» in one section');
    await shot(O, '02-stuck');
    await O.locator('.adm-fb-it button', { hasText: 'Ответить всем 2' }).click(); await wait(500);
    await O.locator('.adm-fb-it textarea').fill('ник в Профиле, сразу под фото, строка «@ник». Нажми на неё.');
    await O.locator('.adm-fb-it select').selectOption('me');
    await shot(O, '03-answer');
    await O.locator('.adm-fb-it button', { hasText: 'Передать 2 помощникам' }).click(); await wait(1500);
    const t = await L.q(`select src, uid, status, go from lm_nudges where src = 'fb' order by id`);
    ok(t.length === 2 && t.every((x) => x.status === 'new' && x.go === 'me'), 'two tasks for two assistants');
    ok((await L.q(`select status from lm_feedback where kind = 'question'`)).every((x) => x.status === 'closed'), 'the questions are closed');

    // A campaign.
    await O.locator('.adm-nd-tabs button', { hasText: 'Кампании' }).click(); await wait(2000);
    await shot(O, '04-camps');
    await O.locator('.adm-box button', { hasText: 'Утвердить' }).click(); await wait(1500);
    ok((await L.q(`select status from lm_nudge_camps`))[0]?.status === 'live', 'campaign approved and live');

    // The person: Юсуф tells the answer at once (it is awaited), the 3-day pause does not hold it back.
    await A.reload(); await wait(15000);
    const ans = await A.locator('.ai-nudge p').innerText().catch(() => '');
    console.log('   answer:', ans.slice(0, 120));
    ok(/Тимур, помнишь, ты спрашивал: «Где поменять ник»\? Я узнал у команды: ник в Профиле/.test(ans), 'Юсуф passes the answer in his own words');
    await shot(A, '05-answer');
    await A.locator('.ai-nudge button', { hasText: 'Открыть' }).click(); await wait(2000);
    ok(await A.locator('text=Аккаунт и приватность').count() >= 1, '«Открыть» goes to the nick screen');
    await shot(A, '06-opened');
    const done = await L.q(`select status from lm_nudges where src = 'fb' and uid = $1`, [aUid]);
    ok(done[0].status === 'done', 'the task is marked done');
    const adm = await L.q(`select lm_nudge_admin is not null from (select 1) x`).catch(() => null);
    void adm;
    const errs = L.errors.filter((e) => !/lm_err|currentSubscription|PAGEERR.*push|lm_hakim|lm_admin|404|401|lm_kh|lm_team|lm_hq/i.test(e));
    console.log(errs.slice(0, 12).join('\n'));
  } finally { await br.close(); srv.close(); await L.db.end(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
