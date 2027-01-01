// «Мухтасиб · модератор» (supabase/muhtasib.sql, api/_muhtasib.js, components/AdminMuhtasib.tsx, MhNotice.tsx):
// the owner hires him, sees the queues and the cases a round brought (the model is faked: the round saves what
// api/_muhtasib.js would save), decides «Запрет писать 7 дней» on a rude message; the person sees the reason and
// presses «Не согласен»; the owner agrees and the restriction is lifted; skills and settings are saved.
// Needs lmtest with all supabase/*.sql (muhtasib.sql last). Run: npm run build, then LM_DIST=$PWD/dist node tests/e2e-muhtasib.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/muhtasib/';
require('fs').mkdirSync(OUT, { recursive: true });
const PORT = 5207, BASE = `http://localhost:${PORT}`;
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
const me = async (pg) => JSON.parse(await pg.evaluate(() => localStorage.getItem('lm.cloud')));

const agreed = (pg) => pg.context().addInitScript(() => { try { if (!localStorage.getItem('lm.docs')) localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() })); } catch (e) { /* */ } });
(async () => {
  await L.db.connect();
  await L.q("insert into lm_config(key, val) values ('push_secret', 'S') on conflict (key) do update set val = 'S'");
  await L.q('delete from mh_items'); await L.q('delete from mh_notices'); await L.q('delete from mh_mutes');
  await L.q(`update mh_cfg set cfg = '{}'::jsonb, st = '{}'::jsonb`);
  await L.q("update users set nick = null where lower(nick) in ('ahmad_k', 'aisha')");
  await L.q('delete from chat_reports');   await L.q("delete from chat_msgs where code = 'mhbiz1'");
  await L.q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
  await L.q("update lm_team set email = 'owner@test.dev' where role = 'super'");
  const srv = L.server(PORT);
  const br = await L.chromium.launch();
  try {
    const A = await L.phone(br, 'A'); await agreed(A);
    await signup(A, 'Ахмад', 'ahmad@test.dev');
    const a = await me(A);
    const S = await L.phone(br, 'S'); await agreed(S);
    await signup(S, 'Аиша', 'aisha@test.dev');
    const s = await me(S);
    check(Boolean(a?.uid && s?.uid), 'two people have accounts');
    await L.q("update users set gender = 'm', nick = 'ahmad_k' where uid = $1", [a.uid]);
    await L.q("update users set gender = 'f', nick = 'aisha' where uid = $1", [s.uid]);
    await L.q('insert into circles(code, owner) values ($1, $2) on conflict do nothing', ['mhbiz1', s.uid]);
    const [m1] = await L.q("insert into chat_msgs(code, uid, body) values ('mhbiz1', $1, 'Давайте перенесём встречу на четверг?') returning id", [s.uid]);
    const [m2] = await L.q("insert into chat_msgs(code, uid, body) values ('mhbiz1', $1, 'Сиди дома и не лезь в мужские дела, глупая') returning id", [a.uid]);
    await L.q("insert into chat_msgs(code, uid, body) values ('mhbiz1', $1, 'Так нельзя.')", [s.uid]);
    const [rep] = await L.q("insert into chat_reports(msg_id, by_uid, reason) values ($1, $2, 'оскорбление') returning id", [m2.id, s.uid]);
    const scan = (await L.q("select lm_mh_scan('S') r"))[0].r;
    check(scan.chat.length === 1 && scan.chat[0].around.length === 3 && scan.chat[0].around.some((x) => x.w === 'reporter' && x.g === 'f'), 'scan: the complaint with the conversation around, roles without names');

    // What a round of api/_muhtasib.js saves (the model is faked here)
    const gEpoch = (await L.q('select floor(extract(epoch from updated))::bigint::text e from umrah_guides where uid = $1', [s.uid]))[0]?.e;
    const ROUND = [
      { src: 'chat', ref: String(rep.id), who: a.uid, by: s.uid, label: 'rude', sev: 'wait', status: 'wait', note: 'Грубость в адрес сестры, не спор по делу. Первый раз.', propose: 'mute7',
        ctx: { msg: m2.id, t: 'Сиди дома и не лезь в мужские дела, глупая', reason: 'оскорбление', n: 1, past: 0, around: scan.chat[0].around }, act: 'hide' },
      { src: 'post', ref: 'c:999001', who: a.uid, label: 'scam', sev: 'urgent', status: 'wait', note: 'Сбор «на мечеть» на личную карту, аккаунт новый. Opus: похоже на мошенничество.', propose: 'ban_del', ctx: { t: 'Срочно! Сбор на мечеть, переводите на карту 5536…', flags: ['money'] } },
      { src: 'guide', ref: `${s.uid}:${gEpoch}`, who: s.uid, label: 'docs', sev: 'wait', status: 'wait', note: 'Лицензия читается, имя совпадает. Срок до 03.2027.', propose: 'verify',
        ctx: { name: 'Юсуф Ахмедов', kind: 'guide', checks: [{ ok: 'yes', t: 'Лицензия Мин. хаджа и умры читается' }, { ok: 'yes', t: 'Имя совпадает с анкетой' }, { ok: 'unsure', t: 'Срок до 03.2027' }] } },
      { src: 'halal', ref: '87123456', label: 'sign_doubt', sev: 'wait', status: 'wait', note: 'Знака сертификата не видно. В составе: E120, желатин.', propose: 'sign_no', ctx: { name: 'Мармелад Fruity', signs: 2, bad: ['E120 (кармин, из насекомых)', 'желатин (источник не указан)'] } },
      { src: 'nikah', ref: `${a.uid}:2`, who: a.uid, label: 'ok', sev: 'auto', status: 'auto', did: 'passed', note: 'Чистая анкета', ctx: { t: 'Ищу жену' } },
    ];
    await L.q("insert into umrah_guides(uid, name) values ($1, 'Юсуф Ахмедов') on conflict do nothing", [s.uid]);

    const O = await L.phone(br, 'O'); await agreed(O);
    let runs = 0;
    await O.route('**/api/ask', async (rt) => {
      const b = JSON.parse(rt.request().postData() || '{}');
      if (b.op !== 'muhtasib') return rt.fulfill({ status: 204 });
      runs++;
      if (runs === 1) await L.q("select lm_mh_put('S', $1::jsonb)", [JSON.stringify(ROUND)]);
      await L.q(`select lm_mh_save('S', '{"last":"${new Date().toISOString()}","cp":0}'::jsonb)`);
      return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ r: 'cases 1, saved 5, pushed 0, $0.012' }) });
    });
    await signup(O, 'Ильгиз', 'owner@test.dev');

    // 1. Hire
    await O.goto(BASE + '/app/?go=muhtasib'); await wait(3500);
    check(await O.locator('.hq-room.r-muhtasib').count() === 1, 'a push link opens Мухтасиб\'s room');
    check(await O.locator('.mh-hire').count() === 1, 'not hired yet: the hire screen');
    await shot(O, 'mh-1-hire', true);
    await O.locator('button', { hasText: 'Нанять Мухтасиба' }).click(); await wait(3500);
    check((await L.q('select cfg from mh_cfg'))[0].cfg.hired === true, 'db: hired');
    const hidden = (await L.q('select deleted, body from chat_msgs where id = $1', [m2.id]))[0];
    check(hidden.deleted && hidden.body === '', 'the rude message is hidden until the owner decides');
    check(await O.locator('.mh-q').count() === 5, 'five queues');
    check(await O.locator('.mh-card').count() === 4, 'four cases wait (the clean nikah profile does not)');
    check(await O.locator('.mh-card.urg').count() === 1, 'the money collection is urgent');
    check(await O.locator('.mh-card', { hasText: 'Переписка вокруг' }).locator('.mh-ctx p.bad').count() === 1, 'the reported message is marked in the conversation');
    check(await O.locator('.mh-done', { hasText: 'анкета никаха' }).count() === 1, '«Сделал сам»: the clean nikah profile');
    await shot(O, 'mh-2-room', true);

    // 2. The rude message: «Запрет писать 7 дней»
    const card = O.locator('.mh-card', { hasText: 'сообщение в круге' });
    check(await card.locator('.mh-acts button.p', { hasText: 'Запрет писать 7 дней' }).count() === 1, 'his proposal is the main button');
    await card.locator('.mh-acts button.p').click(); await wait(2000);
    const mute = await L.q('select until > now() + interval \'6 days\' ok from mh_mutes where uid = $1', [a.uid]);
    check(mute.length === 1 && mute[0].ok, 'db: Ахмад cannot write for 7 days');
    const notes = await L.q('select uid, kind from mh_notices order by id');
    check(notes.some((n) => n.uid === a.uid && n.kind === 'mute7') && notes.some((n) => n.uid === s.uid && n.kind === 'thanks'), 'notices: the reason to Ахмад, «разобрали» to Аиша');
    let blocked = false;
    try { await L.q("insert into chat_msgs(code, uid, body) values ('mhbiz1', $1, 'ещё')", [a.uid]); } catch (e) { blocked = /muted/.test(e.message); }
    check(blocked, 'db: a new message of Ахмад is refused');

    // 3. Guide: «проверен»; halal: «Не знак»
    await O.locator('.mh-card', { hasText: 'Юсуф Ахмедов' }).locator('.mh-acts button.p').click(); await wait(1800);
    check((await L.q('select status from umrah_guides where uid = $1', [s.uid]))[0].status === 'ok', 'db: the guide is verified by the owner');
    await O.locator('.mh-card', { hasText: 'Мармелад' }).locator('.mh-acts button', { hasText: 'Не знак' }).click(); await wait(1800);
    check((await L.q("select ok from lm_halal_review where code = '87123456'"))[0]?.ok === false, 'db: the halal sign is marked «не знак»');

    // 4. «Решить»: the urgent case is first
    await O.locator('.hq-back').click(); await wait(500);
    await O.locator('button', { hasText: 'Решить' }).first().click(); await wait(2500);
    const first = O.locator('.hq-dec').first();
    check(await first.locator('.mh-card.urg').count() === 1, '«Решить»: the urgent case of Мухтасиб is first');
    await shot(O, 'mh-3-inbox', true);
    await O.locator('button', { hasText: 'Команда' }).first().click(); await wait(800);
    check(await O.locator('.hq-ag', { hasText: 'Мухтасиб' }).count() === 1, '«Команда» lists Мухтасиб');

    // 5. The person sees the reason and disagrees
    await A.goto(BASE + '/app/?mh=1'); await wait(3000);
    check(await A.locator('.mhn-sheet', { hasText: 'Писать пока нельзя' }).count() === 1, 'Ахмад sees «Писать пока нельзя» with the reason');
    check(await A.locator('.mhn-sheet', { hasText: 'Бухари' }).count() === 1, 'with the hadith');
    await shot(A, 'mh-4-person', false);
    await A.locator('.mhn-row button', { hasText: 'Не согласен' }).click(); await wait(300);
    await A.locator('.mhn-ta').fill('Я уже извинился перед сестрой в личке.');
    await A.locator('.mhn-sheet button', { hasText: 'Отправить' }).click(); await wait(1500);
    check(await A.locator('.mhn-sheet', { hasText: 'прочитает человек' }).count() === 1, '«Твой ответ прочитает человек»');
    await shot(A, 'mh-5-appeal', false);
    check((await L.q("select appeal_st from mh_notices where kind = 'mute7'"))[0].appeal_st === 'wait', 'db: the appeal waits');

    // 6. The owner agrees → the restriction is lifted, the message comes back
    await O.goto(BASE + '/app/?go=muhtasib'); await wait(3500);
    check(await O.locator('.mh-card', { hasText: 'Я уже извинился' }).count() === 1, 'the appeal is in the room');
    await O.locator('.mh-card', { hasText: 'Я уже извинился' }).locator('button', { hasText: 'Согласен' }).click(); await wait(2000);
    check((await L.q('select count(*)::int n from mh_mutes'))[0].n === 0, 'db: the restriction is lifted');
    check((await L.q('select deleted from chat_msgs where id = $1', [m2.id]))[0].deleted === false, 'db: the message is back');

    // 7. Skills: three same decisions → a proposal; settings
    await L.q(`update mh_cfg set cfg = cfg || '{"props":[{"id":"chat:rude:mute7","at":"2026-12-07T10:00:00Z","src":"chat","label":"rude","act":"mute7"}]}'::jsonb`);
    await O.goto(BASE + '/app/?go=muhtasib'); await wait(3500);
    await O.locator('.mh-room .hk-tabs button', { hasText: 'Навыки' }).click(); await wait(400);
    check(await O.locator('.mh-prop', { hasText: 'грубость' }).count() === 1, 'a skill proposal from the decisions');
    await O.locator('.mh-prop button', { hasText: 'Да' }).click(); await wait(1500);
    check(((await L.q('select cfg from mh_cfg'))[0].cfg.rules || []).length === 1, 'db: the skill is saved');
    await shot(O, 'mh-6-skills', true);
    await O.locator('.mh-room .hk-tabs button', { hasText: 'Настройки' }).click(); await wait(400);
    await O.locator('.mh-sw', { hasText: 'Пропускать чистые анкеты' }).locator('.uo-sw').click(); await wait(1500);
    check((await L.q('select cfg from mh_cfg'))[0].cfg.auto?.nikah === false, 'db: «Пропускать чистые анкеты» switched off');
    await shot(O, 'mh-7-settings', true);
    await O.locator('.mh-room .hk-tabs button', { hasText: 'Журнал' }).click(); await wait(400);
    check(await O.locator('.mh-log').count() >= 3, 'the journal lists the decisions');
    await shot(O, 'mh-8-journal', true);
    await O.locator('.hq-room-tabs button', { hasText: 'Правила' }).click(); await wait(500);
    check(await O.locator('.hq-fixed', { hasText: 'Только ты' }).count() >= 1, 'rules: block only by the owner');
  } catch (e) { console.error(e); fails++; }
  await br.close(); srv.close(); await L.db.end();
  const errs = L.errors.filter((e) => /mh_|muhtasib|PAGEERR/.test(e));
  if (errs.length) { console.log('errors:', errs); fails += errs.length; }
  console.log(fails ? `FAILED ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
