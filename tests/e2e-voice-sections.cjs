// Обращения №13 and №14 (27.12.2026): the live voice opens every section and every part inside it (src/voiceSections.ts,
// api/_sections.js), each from another section and with something open over the tabs. The line is played by hand.
// Run: npm run build; node tests/e2e-voice-sections.cjs   (DUMP=1 prints what each place shows, SHOT=dir keeps pictures)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.LM_DIST || 'dist', PORT = 5213, BASE = `http://localhost:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.startsWith('/api/')) { r.statusCode = 204; return r.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
}).listen(PORT);
const jwt = `h.${Buffer.from(JSON.stringify({ sub: 'u1', email: 'a@test.dev', role: 'authenticated', exp: 4e9 })).toString('base64url')}.s`;

/** What must be on the screen: [the page says, the chosen tab]. */
const WANT = {
  today: [/До (Фаджра|Зухра|Асра|Магриба|Иша|восхода)|Сейчас окно/i, 'Сегодня'], add_habit: [/Новая привычка/], muhasaba: [/./, 'Сегодня'],
  ramadan: [/До Рамадана|День \d+ из|Рамадан \d+ прошёл/], ramadan_fast: [/Рамадан/, 'Пост'], ramadan_quran: [/Рамадан/, 'Коран'], ramadan_nights: [/Рамадан/, 'Ночи'], ramadan_eid: [/Рамадан/, 'Ид'],
  practice: [/Здесь растёшь ты/], quran: [/Чтение и слушание/], quran_reciters: [/Выбрать чтеца/], meaning: [/Смысл аята/], sunnah: [/Сунна-намазы/],
  books: [/ЧТЕНИЕ НА СЕГОДНЯ/i, 'Сегодня'], books_shelf: [/Полка/, 'Полка'], books_memory: [/Память/, 'Память'], books_ask: [/По всей полке/, 'Спросить'], courses: [/Короткие уроки/], languages: [/Арабский/],
  arabic: [/Арабский.*ЗАНЯТИЕ НА СЕГОДНЯ/i, 'Сегодня'], arabic_path: [/Неделя 1/, 'Путь'], arabic_words: [/\+ слово/], arabic_quran: [/коротких сур/, 'Коран'],
  english: [/Английский.*ЗАНЯТИЕ НА СЕГОДНЯ/i, 'Сегодня'], english_path: [/Неделя 1/, 'Путь'], english_words: [/\+ фраза/], english_talk: [/СИТУАЦИЯ НЕДЕЛИ/i, 'Разговор'], mentor: [/личный наставник/],
  services: [/Найди сервис/, 'Сервисы'], prayer_times: [/Время намаза.*Фаджр/], qibla: [/Кибла/], mosques: [/Мечети/], azkar: [/[Аа]зкар/], dua: [/Дуа/], tasbih: [/Тасбих/], halal: [/Халяль-сканер/], khutba: [/Перевод хутбы/], new_path: [/Новый путь/], focus: [/Телефон в сторону/], quit: [/Хочу оставить/],
  sadaqa: [/Садака/, 'День'], sadaqa_jariya: [/Садака/, 'Джария'], sadaqa_where: [/Куда отдать/], zakat: [/Закят к выплате/, 'Закят'], basket: [/Корзина/], games: [/← Сервисы.*Детские игры/],
  food: [/Питание/, 'Сегодня'], food_plan: [/Неделя под твой режим/, 'План'], food_body: [/Вес раз в неделю/, 'Тело'], food_sunna: [/Сунна в еде/, 'Сунна'],
  workouts: [/Тренировки/], workouts_plan: [/План недели/, 'План'], workouts_progress: [/Минуты по неделям/, 'Прогресс'], workouts_rest: [/Восстановление/, 'Отдых'],
  health: [/Здоровье/], health_water: [/Стакан после каждого намаза/], health_sleep: [/Сон от Фаджра/], health_fasts: [/Посты сунны/],
  umrah: [/Умра/, 'Сегодня'], umrah_path: [/6 шагов/, 'Путь'], umrah_people: [/[Гг]рупп/, 'Люди'], umrah_know: [/Работает без интернета/, 'Знания'], umrah_rites: [/Обряды по шагам/], umrah_duas: [/у Каабы/], umrah_docs: [/Загранпаспорт/],
  safar: [/Сафар/, 'Поездка'], safar_road: [/Сафар/, 'Дорога'], safar_masah: [/Сафар/, 'Масх'], safar_dua: [/Сафар/, 'Дуа'], safar_near: [/Сафар/, 'Рядом'],
  nikah: [/Никах/, 'Сегодня'], nikah_cards: [/Анкеты/, 'Анкеты'], nikah_rooms: [/Знакомства/, 'Знакомства'], nikah_my: [/Мой никах/, 'Мой никах'],
  tests: [/труднее/], test_umrah: [/умре/], test_salah: [/[Нн]амаз/],
  circle: [/Круг/, 'Круг'], circle_feed: [/Лента/, 'Лента'], circle_chats: [/Семья/, 'Чаты'], circle_calls: [/Звонки/, 'Звонки'], seekers: [/Что ты ищешь/],
  goals: [/Начни с намерения/, 'Цели'], plans: [/Цели/, 'Планы'], goals_stats: [/Цели/, 'Прогресс'], goals_review: [/Пересмотр недели/],
  profile: [/Аккаунт и вход.*Приватность/], settings: [/Настройки.*Время намазов/], prayer_settings: [/Намазы.*по расчёту/], adhan: [/Азан в начале намаза/], reminders: [/Уведомления · Куда/], my_reminders: [/Мои напоминания/], my_habits: [/Мои привычки/], garden: [/Сад и значки/], ideas: [/Мои идеи/], days: [/Мои часы/], look: [/Вид и тон · Тема/], language: [/Language/], edit_profile: [/Изменить профиль/], account: [/Аккаунт и вход · Как войти/], privacy: [/Приватность/], data: [/Мои данные/], assistant: [/Аватар/], seek: [/Что я сейчас ищу/], sisters: [/Для сестёр/], cycle: [/Мой цикл/], refs: [/Твои ссылки/], pro: [/Living Muslim Pro/], founders: [/Круг основателей/], support: [/Поддержать Living Muslim/], guide: [/Как пользоваться/], help: [/Помощь/],
  hq: [/Мои задачи/, 'Решить'], hq_khadija: [/секретарша команды/, 'Команда'], hq_hakim: [/Технический директор/], hq_katiba: [/Ведёт главный круг/], hq_fb: [/приносят от людей/], hq_amin: [/Почта admin@/], hq_khabar: [/Новости уммы/], hq_bashir: [/Маркетолог/], hq_safir: [/Соцсети/], hq_kutubi: [/Библиотекарь/], hq_muallim: [/Учитель/], hq_rashid: [/SEO и GEO/], hq_muhtasib: [/Модератор/], hq_khazin: [/Казначей/],
  surah: [/36\. Ya-Sin/],
};

const NIKAH = JSON.stringify({ mine: { gender: 'm', data: { age: '27', city: 'Амстердам', name: 'Тест' }, about: '', active: true, status: 'ok', circles: [], shared: [], wali: null, wali_ok: false, photos: [] }, wards: [], inbox: [], sent: [] });
async function open(br, ids) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', serviceWorkers: 'block', permissions: ['microphone'] });
  await ctx.route(/supabase\.co/, (rt) => {
    const fn = rt.request().url().split('/').pop().split('?')[0];
    const yes = fn === 'lm_is_admin', nk = fn === 'lm_nikah_me' || fn === 'lm_nikah_today' || fn === 'lm_calls_list';
    return rt.fulfill({ status: yes || nk ? 200 : 404, contentType: 'application/json', body: yes ? 'true' : fn === 'lm_nikah_me' ? NIKAH : nk ? 'null' : '{}' });
  });
  await ctx.route('**/api/ask', (rt) => { const b = rt.request().postDataJSON() || {}; return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b.op === 'meet' && b.act === 'me' ? { who: 'owner' } : {}) }); });
  let line; const up = [];
  await ctx.routeWebSocket(/\/api\/live$/, (ws) => { line = ws; ws.onMessage((m) => { if (typeof m === 'string') { const x = JSON.parse(m); up.push(x); if (x.t === 'hi') setTimeout(() => ws.send('{"t":"ready"}'), 50); } }); });
  await ctx.addInitScript((tok) => {
    localStorage.setItem('lm.docs', JSON.stringify({ v: '2026-12-06', at: Date.now(), faith: Date.now() }));
    for (const [k, v] of [['lm.onb', 'done'], ['lm.consent', 'no'], ['lm.owner', '1'], ['lm.pall', '1']]) localStorage.setItem(k, v);
    localStorage.setItem('lm.auth', JSON.stringify({ access_token: tok, refresh_token: 'r', expires_at: 4e12, user: { id: 'u1', email: 'a@test.dev' } }));
  }, jwt);
  const pg = await ctx.newPage(), errs = [], bad = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`${BASE}/app/`);
  // a person who has already set the big sections up: their first page (goal, level…) has no tabs yet
  await pg.waitForFunction(() => localStorage.getItem('qadam.v1'), null, { timeout: 15000 });
  await pg.evaluate(() => {
    const r = JSON.parse(localStorage.getItem('qadam.v1'));
    r.settings = { ...r.settings, me: 'm' };
    r.booksApp = { on: true, mins: 15, genres: ['self'], days: [] };
    r.langs = { ...(r.langs ?? {}), current: r.langs?.current ?? null, decks: r.langs?.decks ?? {}, lvl: { ar: 0, en: 0 } };
    r.food = { meals: {}, rules: ['sweet'], clean: {}, sunna: {}, weight: {}, mode: 'mera', app: { started: '2026-12-01' } };
    r.health = { ...(r.health ?? {}), coach: { started: '2026-12-01' } };
    localStorage.setItem('lm.cloud', JSON.stringify({ uid: 'c1', token: 't', name: 'Тест', circle: 'AAAAAA', circles: [{ code: 'AAAAAA', title: 'Семья', kind: 'family' }] }));
    localStorage.setItem('qadam.v1', JSON.stringify(r)); sessionStorage.setItem('lm.nikah', '1'); sessionStorage.setItem('lm.histOn', '1');
  });
  await pg.reload();
  await pg.click('.ai-fab'); await pg.click('.ai-voice'); for (let i = 0; !up.length && i < 100; i++) await wait(100); await wait(500);
  for (const id of ids) {
    line.send(JSON.stringify({ t: 'do', id, name: 'open_section', args: JSON.stringify(id === 'surah' ? { screen: 'quran', surah: 36 } : { screen: id }) }));
    const see = () => pg.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2))); return !!t && (e.contains(t) || t.contains(e)); };
      const on = [...document.querySelectorAll('[aria-current="page"], [aria-pressed="true"], [role=tab][aria-selected="true"], .nav button.on')].filter(vis).map((e) => e.textContent.trim());
      const words = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const x = w.currentNode.textContent.trim(), p = w.currentNode.parentElement; if (x && p && !p.closest('script,style,.lt-box') && vis(p)) words.push(x); }
      return { on: on.join(' | '), text: words.join(' · ') };
    });
    let s; const [say, tab] = WANT[id] || [];
    const good = () => (!say || say.test(s.text)) && (!tab || s.on.split(' | ').includes(tab));
    const t0 = Date.now();
    do { await wait(process.env.DUMP ? 900 : 150); s = await see(); } while (!process.env.DUMP && !good() && Date.now() - t0 < 6000);
    const did = up.find((x) => x.t === 'did' && x.id === id);
    if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, `${id}.png`) });
    if (process.env.DUMP) console.log(`${id}\t${s.on}\t${s.text.slice(0, 170)}`);
    else if (!WANT[id] || !good() || !/^Open/.test(did?.out || '')) bad.push(`${id}: ${s.on} // ${s.text.slice(0, 200)}`);
  }
  if (errs.length) bad.push(`page errors: ${[...new Set(errs)].join('; ')}`);
  await ctx.close();
  return bad;
}
(async () => {
  const { sectionIds } = await import(path.resolve('api/_sections.js'));
  const ids = process.env.ONLY ? sectionIds(true).filter((x) => new RegExp(process.env.ONLY).test(x)) : [...sectionIds(true), 'surah'], br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  // four phones at once, each walks through its own part
  const N = 4, n = Math.ceil(ids.length / N);
  const bad = (await Promise.all([...Array(N).keys()].map((k) => open(br, ids.slice(k * n, k * n + n))))).flat();
  await br.close(); srv.close();
  if (bad.length) { console.error(`✗ ${bad.join('\n✗ ')}`); process.exit(1); }
  console.log(`✓ all ${ids.length} places open by voice`);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
