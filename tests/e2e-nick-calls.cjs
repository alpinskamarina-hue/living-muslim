// Calls and circle talks go by nick (26.12.2026, mockup /mnt/project-files/nick-remind/calls-mockup.png): without one the
// helper explains the rule, offers a free nick, and the call goes on by itself. Answering works without a nick.
// Run: a database as for e2e-dm-calls and e2e-circle-calls; npm run build; LM_DIST=dist node tests/e2e-nick-calls.cjs
const L = require('./e2e-lib.cjs');
const OUT = __dirname + '/shots/nick/';
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:5197', wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log(c ? '✓' : '✗ FAIL', m); };
const uid = (n) => `00000000-0000-4000-a000-00000000000${n}`;
const NAMES = { 1: 'Тимур', 2: 'Билал', 3: 'Айгуль', 4: 'Марат', 5: 'Абдурахман', 6: 'Ислам' }, DM = 'dmcall01', C = 'circle77', T = 'Соседи';
const su = new (require('pg').Client)({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' }); // its own line: the server switches roles on the shared one
const Q = async (s, a) => (await su.query(s, a)).rows;
const nick = async (n) => (await Q('select nick from users where uid = $1', [uid(n)]))[0].nick;

(async () => {
  await L.db.connect(); await su.connect();
  await Q('truncate users cascade'); await Q('truncate circles cascade');
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || right(p_uid::text, 1) or exists (select 1 from users where uid = p_uid and uid::text not like '00000000%') $$`);
  for (const n of [1, 2, 3, 4, 5, 6]) await Q(`insert into users(uid, nick, token_hash, name, gender, color, created) values ($1, $2, 'x', $3, $4, '#2f7f7a', now() - interval '9 days')`, [uid(n), n === 2 ? 'bilal' : n === 4 ? 'marat' : null, NAMES[n], n === 3 ? 'f' : 'm']);
  await Q(`insert into circles(code, owner) values ($1, $3), ($2, $3)`, [DM, C, uid(2)]);
  await Q(`insert into circles(code, owner) values ('dmcall05', $1)`, [uid(2)]);
  for (const [c, n] of [[DM, 1], ['dmcall05', 5]]) await Q(`insert into dms(code, a, b, src) values ($1, $2, $3, 'c:x')`, [c, uid(n), uid(2)]);
  for (const [c, n, t] of [['dmcall05', 5, 'Билал'], ['dmcall05', 2, 'Абдурахман'], [DM, 1, 'Билал'], [DM, 2, 'Тимур'], [C, 2, T], [C, 3, T], [C, 4, T]]) await Q(`insert into members(code, uid, title, kind) values ($1, $2, $3, 'friends')`, [c, uid(n), t]);
  for (const [c, n, t] of [['dmcall05', 2, 'Салям!'], ['dmcall05', 5, 'Ва алейкум ассалям!'], [DM, 2, 'Ва алейкум ассалям! Да, могу говорить'], [DM, 1, 'Отлично, сейчас наберу'], [C, 2, 'Обсудим ифтар голосом?']]) await Q(`insert into chat_msgs(code, uid, body, created) values ($1, $2, $3, now() - interval '20 minutes')`, [c, uid(n), t]);
  const room = (await Q(`select lm_room_enter($1, 't4', $2, 'dev-4aaaa', true, false, false) r`, [uid(4), C]))[0].r;
  ok(room.room, 'somebody talks in the circle');
  const beat = setInterval(() => { void Q('update room_seats set beat = now()').catch(() => {}); }, 5000);

  const srv = L.server(5197);
  const br = await L.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const open = async (label, path, n, en) => {
    const pg = await L.phone(br, label);
    await pg.context().routeWebSocket(/supabase\.co/, (w) => w.close());
    await pg.route('**/api/**', (r) => r.fulfill({ status: 204 }));
    await pg.context().addInitScript(([u, tk, name, she, dm, c, lang]) => {
      if (localStorage.getItem('lm.e2e')) return;
      localStorage.setItem('lm.e2e', '1'); localStorage.setItem('lm.rw.met', '1'); // the sheet of «1 действие = 1 день» has its own test
      localStorage.setItem('lm.consent', 'no'); localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
      localStorage.setItem('lm.onb', 'done'); localStorage.setItem('lm.nk.circle', '1');
      if (!u || u.endsWith('6')) { if (u) localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circles: [] })); return; }
      localStorage.setItem('lm.cloud', JSON.stringify({ uid: u, token: tk, name, circle: she ? c : dm, circles: [she ? { code: c, title: 'Соседи', kind: 'friends' } : { code: dm, title: 'Билал', kind: 'friends' }] }));
      if (!she) { localStorage.setItem('lm.dm', JSON.stringify([dm])); localStorage.setItem('lm.dms', JSON.stringify([{ code: dm, uid: '00000000-0000-4000-a000-000000000002', name: 'Билал', nick: 'bilal', color: '#2f7f7a', avatar: null, gender: 'm', photo: '', src: 'c:x', mine: true, muted: false, pinned: false, hidden: false, blocked: false }])); }
    }, [n ? uid(n) : '', `t${n}`, n ? NAMES[n] : 'Юнус', n === 3, n === 5 ? 'dmcall05' : DM, C, en]);
    await pg.goto(BASE + '/app/'); await pg.waitForFunction(() => localStorage.getItem('qadam.v1') && document.querySelector('nav'), null, { timeout: 20000 }); await wait(700);
    await pg.evaluate(([name, me, lang]) => { const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}'); s.settings = { ...s.settings, name, me, place: 'Almere', lat: 52.37, lng: 5.22, placeBy: 'me', ...(lang ? { lang } : {}) }; localStorage.setItem('qadam.v1', JSON.stringify(s)); localStorage.setItem('lm.ai.hint', '1'); localStorage.setItem('lm.ai.tipd', JSON.stringify({ d: new Date().toISOString().slice(0, 10), n: 3 })); }, [n ? NAMES[n] : 'Юнус', n === 3 ? 'f' : 'm', en]);
    await pg.goto(BASE + path);
    return pg;
  };
  const shot = (p, f) => p.screenshot({ path: OUT + f + '.png' });
  const runs = {
    async call() {
      const p = await open('call', `/app/?chat=${DM}`, 1);
      await p.locator('.vcall-hb').click({ timeout: 20000 });
      const sh = p.locator('.nkt-sheet'); await sh.waitFor({ timeout: 8000 }); await p.locator('.nkt-sheet .pri-btn:not([disabled])').waitFor({ timeout: 8000 }); await wait(400); await shot(p, 'call-ask');
      const t = await sh.innerText();
      ok(/Для звонка нужен ник/.test(t) && /Telegram/.test(t) && /Билал увидит/.test(t) && /Юсуф/.test(t), '«Позвонить» without a nick: Юсуф explains the rule');
      ok((await sh.boundingBox()).y >= 0, 'the sheet fits the screen');
      ok((await Q('select count(*)::int n from dm_calls'))[0].n === 0, 'and nobody is called yet');
      await sh.getByRole('button', { name: 'Не сейчас' }).click(); await wait(400);
      ok(await sh.count() === 0 && await p.locator('.cc-field textarea').count() === 1 && await nick(1) === null, '«Не сейчас»: back in the chat, no nick taken');
      await p.locator('.vcall-hb').click(); await p.locator('.nkt-sheet .pri-btn', { hasText: 'и позвонить' }).click({ timeout: 8000 });
      await p.locator('.vcall.p-out').waitFor({ timeout: 8000 }); await wait(500); await shot(p, 'call-out');
      const n = await nick(1); ok(n && (await p.locator('.vcall-as').innerText()).includes('@' + n), `the nick is taken (@${n}) and the call goes by itself`);
      ok((await Q('select count(*)::int n from dm_calls'))[0].n === 1, 'one call on the server');
      await p.getByRole('button', { name: 'Отменить' }).click(); await wait(1200);
      await p.locator('.vcall').getByRole('button', { name: 'В чат' }).click({ timeout: 2500 }).catch(() => {});
      await p.locator('.vcall-hb').click(); await p.locator('.vcall.p-out').waitFor({ timeout: 8000 });
      ok(await p.locator('.nkt-sheet').count() === 0, 'with a nick the next call starts at once'); 
      await p.getByRole('button', { name: 'Отменить' }).click();
    },
    async room() {
      const p = await open('room', `/app/?chat=${C}`, 3);
      await p.getByRole('button', { name: 'Присоединиться' }).click({ timeout: 20000 });
      await p.locator('.vroom-card button').click({ timeout: 20000 });
      const sh = p.locator('.nkt-sheet'); await sh.waitFor({ timeout: 8000 }); await p.locator('.nkt-sheet .pri-btn:not([disabled])').waitFor({ timeout: 8000 }); await wait(400); await shot(p, 'room-ask');
      const t = await sh.innerText(); ok(/Для разговора нужен ник/.test(t) && /umm_yusuf/.test(t) && /Марьям/.test(t), 'a sister comes into a talk: Марьям explains');
      await p.keyboard.press('Escape'); await wait(300); ok(await sh.count() === 0, 'Esc closes it');
      await p.locator('.vcall-hb').click(); await p.locator('.vroom.p-look').waitFor({ timeout: 6000 });
      await p.locator('.vroom .vcall-bs button').first().click(); await sh.waitFor({ timeout: 6000 });
      await p.locator('.nkt-sheet .pri-btn', { hasText: 'и войти' }).click({ timeout: 8000 });
      ok(true, 'from the screen of the talk too, the sheet is above it');
      for (let i = 0; i < 20 && !(await Q('select 1 from room_seats where uid = $1', [uid(3)])).length; i++) await wait(400);
      ok((await Q('select 1 from room_seats where uid = $1', [uid(3)])).length === 1 && Boolean(await nick(3)), 'she has a nick and is inside');
      await shot(p, 'room-in');
    },
    async join() {
      const p = await open('join', `/app/?c=${C}`, 0);
      await p.locator('.cl-setup .nkt-pick .pri-btn:not([disabled])').waitFor({ timeout: 20000 }); await wait(400);
      await p.locator('.cl-inv').scrollIntoViewIfNeeded(); await shot(p, 'join-ask'); await p.screenshot({ path: OUT + 'join-full.png', fullPage: true });
      ok(await p.locator('.cl-setup .pri-btn').count() === 1, 'one main button when joining by an invitation');
      const f = p.locator('.cl-setup .cl-f input').first(); await f.fill(''); await p.locator('.nkt-pick .pri-btn').click(); await wait(500);
      ok(/Напиши имя/.test(await p.locator('.cl-setup').innerText()), 'no name: said plainly, nothing is taken'); await f.fill('Юнус');
      const label = await p.locator('.nkt-pick .pri-btn').innerText(); await p.locator('.nkt-pick .pri-btn').click();
      for (let i = 0; i < 20 && !(await Q(`select 1 from users u join members m using(uid) where m.code = $1 and u.nick like 'yunus%'`, [C])).length; i++) await wait(400);
      const u = (await Q(`select u.nick, u.name from users u join members m using(uid) where m.code = $1 and u.nick like 'yunus%'`, [C]))[0];
      ok(u && label.includes('@' + u.nick) && u.name === 'Юнус', `«${label}»: the nick and the circle in one tap`);
    },
    async joinNo() {
      const p = await open('joinNo', `/app/?c=${DM.replace('dmcall01', C)}`, 0, 'en');
      await p.locator('.cl-setup .nkt-later').waitFor({ timeout: 20000 }); await wait(800); await shot(p, 'join-en');
      await p.locator('.cl-setup .cl-f input').first().fill('Yunus'); await p.locator('.cl-setup .nkt-later').click();
      for (let i = 0; i < 20 && !(await Q(`select 1 from users u join members m using(uid) where m.code = $1 and u.nick is null and u.uid::text not like '00000000%'`, [C])).length; i++) await wait(400);
      ok((await Q(`select 1 from users u join members m using(uid) where m.code = $1 and u.nick is null and u.uid::text not like '00000000%'`, [C])).length === 1, '«Вступить без ника» joins without one');
    },
    async helper() {
      const p = await open('helper', '/app/', 6);
      await p.evaluate(() => localStorage.setItem('lm.ai.chat', JSON.stringify([{ role: 'user', content: 'Почему я не могу позвонить брату?', at: Date.now() - 6e4 }, { role: 'assistant', content: 'Здесь звонят по нику. Придумай его, и звонок пойдёт. [[open:nick]]', at: Date.now() - 5e4 }])));
      await p.goto(BASE + '/app/?go=ai'); const b = p.getByRole('button', { name: 'Придумать ник' }); await b.waitFor({ timeout: 15000 }); await wait(500); await shot(p, 'helper-chat');
      await b.click(); await p.locator('.nkt-sheet .pri-btn:not([disabled])').waitFor({ timeout: 8000 }); await wait(500); await shot(p, 'helper-nick');
      ok(true, 'the button in the chat with the helper opens the nick window');
      await p.locator('.nkt-sheet .pri-btn').first().click(); for (let i = 0; i < 15 && !await nick(6); i++) await wait(300);
      ok(Boolean(await nick(6)), 'and the nick is taken there');
    },
    async small() {
      const p = await open('small', `/app/?chat=dmcall05`, 5);
      await p.setViewportSize({ width: 320, height: 568 });
      await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('qadam.v1')); s.settings.theme = 'dark'; localStorage.setItem('qadam.v1', JSON.stringify(s)); }); await p.goto(BASE + '/app/?chat=dmcall05');
      await p.locator('.vcall-hb').click({ timeout: 20000 }); await p.locator('.nkt-sheet .pri-btn:not([disabled])').waitFor({ timeout: 8000 }); await wait(500); await shot(p, 'call-small-dark');
      const b = await p.locator('.nkt-sheet').boundingBox(), over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(b.y >= 0 && over <= 0, 'a 320 px phone in the dark theme: the sheet fits');
    },
  };
  await Promise.all(Object.entries(runs).map(async ([k, f]) => { try { await f(); } catch (e) { bad++; console.log('✗ FAIL', k, e.message.split('\n').slice(0, 3).join(' ')); for (const c of br.contexts()) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: `${OUT}fail-${k}-${br.contexts().indexOf(c)}${i}.png` }).catch(() => {}); } }));
  console.log(L.errors.slice(0, 10).join('\n'));
  clearInterval(beat); await br.close(); srv.close(); await L.db.end(); await su.end();
  console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})();
