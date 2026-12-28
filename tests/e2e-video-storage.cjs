// Videos in a post, a story and a chat through the file storage (25.12.2026, supabase/video-storage.sql, src/media.ts):
// they go up while the words are being written, the other person plays them while they load, removed ones leave.
// Run: as tests/video-storage.cjs (the real storage server on port 5000), BLOG_PREVIEW=1 npm run build, then
// LM_JWT=… LM_BIG=<over 20 MB, 20 s, with sound>.mp4 LM_LONG=<40 s>.mp4 node tests/e2e-video-storage.cjs
// LM_MBIT=4 = the connection of the phone, both ways. LM_OLD=1 = only measures the old way (SQL not run) for comparison.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { Client } = require('pg');
const { chromium } = require('playwright');
const DIST = process.env.LM_DIST || path.join(__dirname, '../dist'), OUT = path.join(__dirname, 'shots/'); fs.mkdirSync(OUT, { recursive: true });
const PORT = 5196, API = 5099, BASE = `http://localhost:${PORT}`, SB = 'https://pbpllsoiesquknuibyyj.supabase.co', OLD = !!process.env.LM_OLD;
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' }), R = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' }); // R: as the phones, D: checks
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const head = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ role: 'anon', exp: Math.floor(Date.now() / 1000) + 7200 })}`;
const ANON = `${head}.${crypto.createHmac('sha256', process.env.LM_JWT).update(head).digest('base64url')}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0; const errors = [];
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const until = async (f, m, ms = 60000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f().catch(() => false); if (v) break; await wait(50); } ok(v, m); return v; };
const q1 = async (s, a) => (await D.query(s, a)).rows[0];

// ---------- the server: functions against Postgres, files to the real storage ----------
const seen = []; let breakNext = 0; const types = {};
let chain = Promise.resolve();
const rpc = (fn, a) => { const p = chain.then(async () => {
  if (OLD && /media|_video$/.test(fn)) return [404, { message: 'no function' }];
  types[fn] ??= (await R.query(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc where pronamespace = 'public'::regnamespace and proname = $1`, [fn])).rows[0];
  const t = types[fn]; if (!t) { delete types[fn]; return [404, { message: 'no function' }]; }
  const k = Object.keys(a), ty = (x) => t.t[(t.n || []).indexOf(x)] || 'text';
  await R.query('begin'); await R.query('set local role anon'); await R.query(`set local statement_timeout = '3s'`);
  try { const r = await R.query(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}::${ty(x)}`).join(', ')})) r`, k.map((x) => { const v = a[x]; return v == null ? null : ty(x).endsWith('[]') ? `{${v.join(',')}}` : typeof v === 'object' ? JSON.stringify(v) : String(v); })); await R.query('commit'); return [200, r.rows[0].r]; } catch (e) { await R.query('rollback'); if (!/permission denied/.test(e.message)) errors.push(`${fn}: ${e.message}`); return [400, { message: e.message }]; }
}); chain = p.catch(() => {}); return p; };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-upsert, cache-control, x-client-info', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
const api = http.createServer((q, r) => {
  if (q.method === 'OPTIONS') { r.writeHead(204, { ...CORS, 'access-control-max-age': '3600' }); return r.end(); }
  if (q.url.startsWith('/storage/v1/')) {
    const e = { m: q.method, u: q.url.slice(11), at: Date.now(), n: 0 }; seen.push(e);
    if (breakNext && q.method === 'POST' && q.url.startsWith('/storage/v1/object/media/')) { breakNext--; q.once('data', () => q.socket.destroy()); return; }
    const p = http.request({ port: 5000, path: q.url.slice(11), method: q.method, headers: { ...q.headers, host: 'localhost', authorization: `Bearer ${ANON}` } }, (a) => { e.s = a.statusCode; r.writeHead(a.statusCode, { ...a.headers, ...CORS }); a.on('data', (d) => { e.n += d.length; }); a.pipe(r); });
    p.on('error', () => r.destroy()); r.on('close', () => p.destroy()); q.pipe(p); return;
  }
  const bits = []; q.on('data', (d) => bits.push(d)); q.on('end', async () => {
    const fn = q.url.split('/').pop(), raw = Buffer.concat(bits); const e = { m: 'RPC', u: fn, size: raw.length, at: Date.now() }; seen.push(e);
    const [s, j] = q.url.startsWith('/rest/v1/rpc/') ? await rpc(fn, JSON.parse(raw.toString() || '{}')).catch((x) => [500, { message: x.message }]) : [404, {}];
    r.writeHead(s, { ...CORS, 'content-type': 'application/json' }); r.end(JSON.stringify(j ?? null));
  });
});
const tmp = path.join(os.tmpdir(), 'lm-vs-dist'); fs.rmSync(tmp, { recursive: true, force: true }); fs.cpSync(DIST, tmp, { recursive: true });
for (const f of fs.readdirSync(path.join(tmp, 'app/assets'))) if (f.endsWith('.js')) { const p = path.join(tmp, 'app/assets', f), s = fs.readFileSync(p, 'utf8'); if (s.includes(SB)) fs.writeFileSync(p, s.replaceAll(SB, `http://localhost:${API}`)); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const site = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.startsWith('/api/')) { r.statusCode = 204; return r.end(); }
  if (p.endsWith('/')) p += 'index.html'; const f = path.join(tmp, p);
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
});

async function phone(br, name, me, code) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', serviceWorkers: 'block', permissions: ['camera', 'microphone'] });
  await ctx.addInitScript((x) => { if (!localStorage.getItem('lm.cloud')) localStorage.setItem('lm.cloud', JSON.stringify(x)); }, { ...me, name, circle: code, circles: [{ code, title: 'Братья', kind: 'brothers' }] });
  const pg = await ctx.newPage(); pg.setDefaultTimeout(15000);
  pg.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`)); pg.on('dialog', (d) => d.accept());
  await pg.goto(BASE + '/app/?tab=circle');
  const cs = pg.locator('.cs-sheet'); await cs.waitFor({ timeout: 5000 }).catch(() => {});
  if (await cs.count()) { for (const i of await cs.locator('input[type=checkbox]').all()) if (!(await i.isChecked())) await i.check({ force: true }); await cs.locator('.pri-btn, .gold-btn').first().click(); await wait(600); }
  await pg.goto(`${BASE}/app/?chat=${code}`);
  const jb = pg.locator('button', { hasText: 'Присоединиться' }).first(); await jb.waitFor({ timeout: 3000 }).catch(() => {});
  if (await jb.count()) { await jb.click(); await wait(900); }
  return pg;
}
const slow = async (pg) => { const k = Number(process.env.LM_MBIT || 4) * 125000, c = await pg.context().newCDPSession(pg); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: k * 2, uploadThroughput: k }); return async () => { await c.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); }; };
const toList = async (pg) => { await pg.goto(BASE + '/app/?tab=circle'); await pg.locator('nav.nav button', { hasText: 'Круг' }).click(); await wait(700); for (let i = 0; i < 6 && !(await pg.locator('.cf-seg').count()); i++) { const x = pg.locator('.wa-back, button:text-is("Круги")'); if (await x.count()) await x.first().click(); await wait(700); } };
const toFeed = async (pg) => { await toList(pg); await pg.locator('.cf-seg [role=tab]', { hasText: 'Лента' }).click(); await pg.locator('.up-bar').waitFor(); await wait(600); };
const ups = () => seen.filter((e) => e.m === 'POST' && e.u.startsWith('/object/media/'));
/** Taps, then waits for the first moving frame; how many seconds and how much of the file it took. */
const firstFrame = async (pg, tap, sel) => { const mark = seen.length, t = Date.now(); await tap(); await until(() => pg.evaluate((s) => { const v = document.querySelector(s); return v && v.currentTime > 0.05 && v.videoWidth > 0; }, sel), 'it plays'); return { s: (Date.now() - t) / 1000, n: seen.slice(mark).filter((e) => e.m === 'GET').reduce((a, e) => a + e.n, 0) }; };
const T = {}; let pages = [];

(async () => {
  await D.connect(); await R.connect(); api.listen(API); site.listen(PORT);
  await D.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename not in ('lm_admins', 'lm_config') loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$`);
  await D.query(`insert into lm_config(key, val) values ('push_secret', 'sec') on conflict (key) do update set val = 'sec'`);
  const reg = async (x) => { const r = (await q1(`select public.lm_register($1) r`, [x])).r; return { uid: r.uid, token: r.token }; };
  const [a, k] = [await reg('Ильгиз'), await reg('Рустам')];
  const code = (await q1(`select public.lm_create_circle($1, $2) r`, [a.uid, a.token])).r;
  await D.query(`select public.lm_join($1, $2, $3)`, [k.uid, k.token, code]);
  const br = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const [A, B] = await Promise.all([phone(br, 'Ильгиз', a, code), phone(br, 'Рустам', k, code)]); pages = [A, B];

  // ---------- a post ----------
  await toFeed(A); let fast = await slow(A);
  await A.locator('.up-bar-t').click(); await A.locator('.soc-tiles').waitFor();
  let t = Date.now();
  await A.locator('#up-video').setInputFiles(process.env.LM_BIG);
  await A.locator('.soc-att video').waitFor({ timeout: 120000 }); T.shrink = (Date.now() - t) / 1000;
  if (!OLD) { await A.locator('.soc-att .prg').waitFor(); await A.screenshot({ path: OUT + 'vs-1-post.png' }); }
  await A.locator('.up-ta').fill('Собираемся на умру, смотрите, как было в прошлый раз'); await wait(OLD ? 0 : 10000); // the words take a while
  if (!OLD) ok(ups().length === 1 && ups()[0].s === 200, 'the video went up while the post was being written');
  t = Date.now(); await A.locator('.up-go').click(); await until(async () => await A.locator('.up-new').count() === 0, 'published', 120000); T.publish = (Date.now() - t) / 1000;
  const f = await q1(`select path, size, length(data) n, meta from user_post_files`);
  T.size = f.size / 1e6;
  if (!OLD) ok(f.path && f.n === 0 && !seen.some((e) => e.m === 'RPC' && e.size > 100000), `${(f.size / 1e6).toFixed(1)} MB in the storage, nothing big through the database`);
  await fast();
  await toFeed(B); fast = await slow(B);
  const film = B.locator('.soc-film').first(); await film.scrollIntoViewIfNeeded(); await wait(500);
  let r = await firstFrame(B, () => film.click(), 'video.soc-film'); T.play = r.s; T.playMB = r.n / 1e6;
  await B.screenshot({ path: OUT + 'vs-2-play.png' });
  if (OLD) { console.log('OLD', JSON.stringify(T)); process.exit(0); }
  ok(r.s < 4, `it starts in ${r.s.toFixed(1)} s`);
  await fast();
  // closing without publishing
  await toFeed(A); await A.locator('.up-bar-t').click(); await A.locator('#up-video').setInputFiles(process.env.LM_LONG); await A.locator('.soc-att video').waitFor({ timeout: 60000 });
  await until(async () => ups().length === 2 && ups()[1].s === 200, 'another one goes up'); await wait(500);
  await A.locator('.soc-att .soc-x').click(); await until(async () => (await q1(`select state from media order by created desc limit 1`)).state === 'dead', 'taken off the post: the server forgets it'); await A.goBack();

  // ---------- a story ----------
  const cam = async (pg) => { await toList(pg); await pg.locator('.cf-seg [role=tab]').first().click(); await pg.locator('.st-plus').first().click(); await pg.locator('.sc-cam').waitFor(); };
  await cam(A); await A.locator('.sc-cam input[type=file]').setInputFiles(process.env.LM_LONG);
  await until(async () => (await A.locator('.sc-err').innerText()).includes('длиннее 30'), 'over 30 seconds is refused in words');
  breakNext = 1; const before = ups().length;
  await A.locator('.sc-cam input[type=file]').setInputFiles(process.env.LM_BIG);
  await A.locator('.sc-left').waitFor(); await A.screenshot({ path: OUT + 'vs-3-cam.png' });
  await A.locator('.st-prev video').waitFor({ timeout: 60000 }); ok(true, `a gallery video of ${(fs.statSync(process.env.LM_BIG).size / 1e6).toFixed(0)} MB is taken for a story`);
  await until(async () => ups().length === before + 2 && ups().at(-1).s === 200, 'the connection breaks: it goes again by itself');
  await A.screenshot({ path: OUT + 'vs-4-story.png' });
  t = Date.now(); await A.locator('button', { hasText: 'Поделиться: 1' }).click(); await until(async () => (await q1(`select count(*)::int n from stories`)).n === 1, 'the story is there'); T.story = (Date.now() - t) / 1000;
  ok((await q1(`select s.kind, p.path, length(p.data) n from stories s join story_photos p using (id)`)).n === 0, 'in the storage');
  // from the camera of the app
  await wait(800); await cam(A); await wait(1500); await A.locator('.sc-modes button', { hasText: 'Видео' }).click(); await A.locator('.sc-btn').click(); await wait(2600); await A.locator('.sc-btn').click();
  await A.locator('.st-prev video').waitFor({ timeout: 60000 }); await A.locator('button', { hasText: 'Поделиться: 1' }).click();
  await until(async () => (await q1(`select count(*)::int n from stories`)).n === 2, 'a story from the camera');
  ok((await q1(`select mime from story_photos order by id desc limit 1`)).mime === 'video/mp4', 'it is MP4: an iPhone plays it');
  await toList(B); await B.locator('.cf-seg [role=tab]').first().click(); fast = await slow(B);
  r = await firstFrame(B, () => B.locator('.st-p').nth(1).click(), '.st-view video'); T.storyPlay = r.s; ok(r.s < 4, `the other person: it starts in ${r.s.toFixed(1)} s`);
  await B.screenshot({ path: OUT + 'vs-5-view.png' }); await fast();

  // ---------- a chat ----------
  await A.goto(`${BASE}/app/?chat=${code}`); await A.locator('.cc-in').waitFor(); await wait(800);
  const pick = async (file) => { await A.locator('.cc-plus').click(); await wait(300); const [ch] = await Promise.all([A.waitForEvent('filechooser'), A.getByText('Галерея', { exact: true }).click()]); await ch.setFiles(file); };
  let c0 = ups().length; await pick(process.env.LM_LONG); await until(async () => ups().length === c0 + 1 && ups().at(-1).s === 200, 'chosen in a chat: it goes up at once');
  await A.locator('.cc-pick button').click(); await until(async () => (await q1(`select state from media order by created desc limit 1`)).state === 'dead', 'taken off: forgotten');
  c0 = ups().length; await pick(process.env.LM_BIG); await until(async () => ups().length === c0 + 1 && ups().at(-1).s === 200, 'another one');
  await A.locator('.cc-in textarea, textarea.cc-in').first().fill('Смотри'); t = Date.now(); await A.locator('.cc-send').click();
  await until(async () => (await q1(`select count(*)::int n from chat_files`)).n === 1, 'sent'); T.chat = (Date.now() - t) / 1000;
  ok(ups().length === c0 + 1 && (await q1(`select body from chat_msgs where kind = 'file'`)).body === 'Смотри', 'once, with the words');
  await B.goto(`${BASE}/app/?chat=${code}`); await B.locator('.cc-video').waitFor(); await wait(800); fast = await slow(B);
  r = await firstFrame(B, () => B.locator('.cc-video').click(), '.cc-view video'); T.chatPlay = r.s; ok(r.s < 4, `the other person: it starts in ${r.s.toFixed(1)} s`);
  const href = await B.locator('.cc-view-bar a').getAttribute('href'); const dl = await fetch(href); ok(dl.status === 200 && /attachment/.test(dl.headers.get('content-disposition') || ''), '«Скачать» gives a file: ' + dl.headers.get('content-disposition'));
  await B.screenshot({ path: OUT + 'vs-6-chat.png' });

  ok(!errors.length, 'no errors ' + errors.slice(0, 5).join(' | '));
  console.log('TIMES', JSON.stringify(T)); console.log(`ALL OK ${n}`); process.exit(0);
})().catch(async (e) => { console.error('FAIL', e.message, errors.slice(-6), seen.slice(-12).map((x) => `${x.m} ${x.u.slice(0, 60)} ${x.s ?? ''}`)); for (const [i, p] of pages.entries()) await p.screenshot({ path: `${OUT}vs-fail-${i}.png` }).catch(() => {}); process.exit(1); });
