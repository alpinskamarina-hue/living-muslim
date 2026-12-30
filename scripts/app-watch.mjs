// Хаким следит за приложением (29.12.2026, макет /mnt/project-files/app-hakim/mockup.png утверждён).
// The robot: opens the real app in a real browser like the phone of a new person, taps through «Сегодня», «Развитие», «Цели»,
// «Сервисы» and every service inside, and looks at the SCREEN: the words of this very service must be there. An answer 200 is not
// enough: on 13.12 /<service>/app answered well and showed the main page.
// api/_app_watch.js calls it through .github/workflows/app-watch.yml (06:30 all of it, every hour the two main screens) and reads
// result.json from the branch «app-watch». A new service is checked by itself: «Сервисы» tells the robot what is on its shelves
// (data-svcs, src/components/Services.tsx). Add its words to WANT below and its address to ADDR, else only its name is looked for.
// It has no account, writes nothing to the database, calls no AI and is not counted anywhere (see `quiet`).
// Run: node scripts/app-watch.mjs [out.json] [site]     PAYLOAD='{"id":"x","mode":"full|short|again","only":["s:zakat"],"usual":{"s:zakat":800}}'
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

/** id: [the words of its first screen for a new person, what Хаким writes under its name]. */
export const WANT = {
  prayer: [/Фаджр[\s\S]*Зухр[\s\S]*Магриб/, 'Время пяти намазов на месте'], quran: [/Al-Fatihah/, 'Список сур на месте'], azkar: [/(Утренние|Вечерние) азкары|Утро[\s\S]*Вечер/, 'Утренние и вечерние на месте'],
  jobs: [/Что ищешь|Для тебя/, 'Анкета на месте'], tibb: [/Что случилось/, 'Ситуации на месте'], business: [/Что решаешь/, 'Ситуации на месте'], dua: [/Дом и семья|Дуа на каждый случай/, 'Дуа по случаям на месте'], qibla: [/от севера|компас/i, 'Направление показано'], mosques: [/\d\s?мин\s(пешком|на машине)/, 'Мечети найдены, расстояние есть'],
  tasbih: [/0 \/ 33/, 'Счётчик на месте'], khutba: [/Язык хутбы/, 'Выбор языка на месте'],
  ramadan: [/До Рамадана|День \d+|Рамадан[\s\S]*Пост/, 'Дни до Рамадана на месте'], umrah: [/Где ты сейчас на пути к умре|Умра[\s\S]*Путь/, 'Выбор пути на месте'], sadaqa: [/Понемногу, но постоянно/, 'Дни садаки на месте'],
  zakat: [/Закят к выплате|Нисаб/, 'Калькулятор на месте'], safar: [/Укажи, куда едешь/, 'Выбор города на месте'],
  arabic: [/Читать Коран и понимать намаз|Арабский[\s\S]*(день|уровень)/i, 'Первый экран на месте'], english: [/Заговорить за 30 дней|Английский[\s\S]*(день|уровень)/i, 'Первый экран на месте'],
  videos: [/Короткие уроки/, 'Список курсов на месте'], books: [/Читать каждый день/, 'Выбор книг на месте'], mentor: [/Чем займёмся вместе/, 'Выбор сервисов на месте'],
  games: [/Город света[\s\S]*Играть|\[экран: Город света\]/, 'Игра «Город света» на месте'], new: [/недавно принял ислам/, '40 шагов на месте'], tests: [/Что мне даётся труднее/, 'Вопросы на месте'],
  nikah: [/Создать анкету|Никах по сунне/, 'Анкета и условия на месте'], basket: [/Бюджет на этот раз|Начать покупки/, 'Список и бюджет на месте'], halal: [/Ввести код|Фото состава/, 'Сканер на месте'],
  food: [/Личный план питания/, 'Выбор режима на месте'], workout: [/Личный тренер/, 'Выбор цели на месте'], quit: [/Что хочешь оставить/, 'Выбор привычки на месте'], focus: [/Телефон в сторону/, 'Таймер на месте'],
};
/** The own address of a service: what a friend opens from a link. */
export const ADDR = {
  prayer: '/prayer', quran: '/quran', azkar: '/azkar', dua: '/dua', tibb: '/tibb/app', jobs: '/jobs/app', business: '/business/app', qibla: '/qibla', mosques: '/mosques', khutba: '/khutba', ramadan: '/ramadan', umrah: '/umrah/app', zakat: '/zakat',
  arabic: '/arabic/app', english: '/english/app', videos: '/courses', books: '/books/app', new: '/new', tests: '/test/hard', nikah: '/nikah/app', basket: '/basket', halal: '/halal', food: '/food/app', workout: '/workout/app',
};
/** Where the page of the address says it in other words than the app. */
export const WANT_ADDR = { mosques: /Мечети рядом/, umrah: /Ихрам и намерение/, food: /Калории по фото/, workout: /Тренировка дня/, nikah: /Путь к никаху по сунне/ };
/** Closed to a guest (and the files of the game, which the tap on its tile does not show): only the page and the files. The names come from the repository, which may be a few minutes ahead of the site, so half of them is enough. */
const CLOSED = [['sira', 'Сира', '/sira', '/sira-data/', '../src/siraList.json'], ['games', 'Детские игры, файлы', '/app/', '/games-data/', '../src/gamesList.json']];
const MAIN = { today: 'Сегодня', growth: 'Развитие', goals: 'Цели', services: 'Страница «Сервисы»' };
const WAIT = +process.env.AW_WAIT || 20000; // a person has left long before
const SLOW_X = 3, SLOW_MIN = 1500; // as in api/_app_watch.js
const TODAY = /До (Фаджра|Зухра|Асра|Магриба|Иша|восхода)|Сейчас окно/i;

/** The words a person sees now (not what lies under a sheet or off the screen). */
const SEE = () => {
  const vis = (e) => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
    const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2)));
    return !!t && (e.contains(t) || t.contains(e));
  };
  const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const x = w.currentNode.textContent.trim(), p = w.currentNode.parentElement; if (x && p && !p.closest('script,style,noscript') && vis(p)) out.push(x); }
  // a screen of its own over the app (the game, which «Играть» in «Сервисы» opens at once): its words are out of reach, its name is not
  for (const f of document.querySelectorAll('iframe[title]')) if (vis(f)) out.push(`[экран: ${f.title}]`);
  return out.join('\n');
};
const see = (pg) => pg.evaluate(SEE).catch(() => '');

/** Something is on the screen, but not the words of WANT: perhaps only the words have changed, so nobody is woken by it. */
const ODD = 'На экране не те слова, что обычно';

/** What is on the screen instead, in words for the owner. */
export function instead(text, url, dead = '') {
  const path = (() => { try { return new URL(url).pathname; } catch { return ''; } })();
  if (dead) return dead;
  if (text.replace(/\s/g, '').length < 25) return 'Пустой экран';
  if (/Найти сервис|Начни с этого[\s\S]*Мечети рядом/.test(text) && !/^\/(?!app)/.test(path)) return 'Осталась страница «Сервисы»';
  if (TODAY.test(text) && /Развитие/.test(text) && /Цели/.test(text)) return 'Открылась главная';
  if (/Сервис карт сейчас не отвечает/.test(text)) return 'Сервис карт не отвечает';
  if (/не открылось|что-то пошло не так|не загрузил/i.test(text)) return 'На экране сообщение об ошибке';
  return ODD;
}

/** Waits until `ok(text)`; returns {ms} or {fail}. */
async function until(pg, ok, t0, dead) {
  for (;;) {
    const s = await see(pg);
    if (ok(s)) return { ms: Date.now() - t0 };
    if (Date.now() - t0 > WAIT) return { fail: instead(s, pg.url(), dead?.() || ''), why: `видно: ${s.replace(/\s+/g, ' ').slice(0, 170)}` };
    await new Promise((r) => setTimeout(r, 100));
  }
}

export async function watch(chromium, site, { mode = 'full', only = null, usual = {} } = {}, log = () => {}) {
  const br = await chromium.launch(process.env.AW_CHANNEL ? { channel: process.env.AW_CHANNEL } : {});
  const out = { parts: {}, shelves: [], shots: {} };
  const T0 = Date.now(), TOP = 9.5 * 60000; let down = 0; // GitHub stops the robot after 14 minutes: what is not looked at by then is left out
  const need = (k) => (!only || only.includes(k)) && Date.now() - T0 < TOP;
  const fresh = async () => {
    const ctx = await br.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ru-RU', timezoneId: 'Europe/Amsterdam', serviceWorkers: 'block',
      geolocation: { latitude: 52.3676, longitude: 4.9041 }, permissions: ['geolocation'],
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1 LivingMuslimRobot',
    });
    // quiet: no counters, no errors of the robot among those of people, no AI, no letters. Nothing is written anywhere.
    await ctx.route((u) => /\/api\//.test(u.pathname) || /\/rpc\/lm_(use|err|cw_hit|visit)/.test(u.pathname), (rt) => {
      const q = rt.request();
      return q.method() === 'GET' && !/\/rpc\//.test(q.url()) ? rt.continue() : rt.fulfill({ status: 204, body: '' });
    });
    await ctx.addInitScript(() => {
      try {
        const L = localStorage, d = new Date().toISOString().slice(0, 10);
        if (L.getItem('lm.robot')) return;
        for (const [k, v] of Object.entries({ 'lm.robot': '1', 'lm.notrack': '1', 'lm.consent': 'no', 'lm.onb': 'skip', 'lm.installHide': String(Date.now() + 9e11), 'lm.ai.hint': '1',
          'lm.ai.tipd': JSON.stringify({ d, n: 99 }), 'lm.ai.secn': JSON.stringify({ d, n: 99, q: true }) })) L.setItem(k, v);
      } catch { /* */ }
    });
    return ctx;
  };
  const tab = (pg, t) => pg.locator('nav.nav button', { hasText: t }).first().click({ timeout: WAIT });
  const page = async (ctx) => { const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(String(e.message).slice(0, 160))); return pg; };
  const shot = async (pg, k) => {
    if (Object.keys(out.shots).length >= 3) return;
    const b = await pg.screenshot({ type: 'jpeg', quality: 45, clip: { x: 0, y: 0, width: 390, height: 440 } }).catch(() => null);
    if (b && b.length < 120000) out.shots[k] = `data:image/jpeg;base64,${b.toString('base64')}`;
  };
  /** One thing, in a page of its own. What failed is tried once more at once: a hiccup of the network is not a breakage. */
  const one = async (ctx, k, title, note, go) => {
    if (!need(k)) return;
    let r;
    for (let n = down < 6 ? 0 : 1; n < 2; n++) {
      const pg = await page(ctx);
      try { r = await go(pg); } catch (e) {
        const net = /ERR_|net::/.test(e.message);
        r = { fail: net ? 'Сайт не ответил' : instead(await see(pg), pg.url()), why: String(e.message).split('\n')[0].slice(0, 160) };
      }
      if (r.fail && n) { await shot(pg, k); if (pg.errs.length) r.err = pg.errs[0]; }
      await pg.close();
      if (!r.fail) break;
    }
    if (r.fail) down++;
    const u = usual[k];
    if (!r.fail && u && r.ms > SLOW_MIN && r.ms > u * SLOW_X) {
      const pg = await page(ctx); const x = await go(pg).catch(() => null); await pg.close();
      if (x?.ms && x.ms < r.ms) r = x;
    }
    out.parts[k] = r.fail ? { t: title, ok: false, ms: 0, note: r.fail, ...(r.fail === ODD ? { odd: true } : {}), ...(r.link ? { link: r.link } : {}), ...(r.err || r.why ? { err: r.err || r.why } : {}) } : { t: title, ok: true, ms: r.ms, note };
    log(`${r.fail ? '✗' : '✓'} ${k} ${r.fail ? `${r.fail} ${r.link || ''} ${r.err || r.why || ''}` : `${r.ms} ms`}`);
  };
  const app = async (pg) => { const t0 = Date.now(); await pg.goto(`${site}/app/`, { waitUntil: 'commit', timeout: WAIT }); return t0; };
  const home = async (pg) => { await app(pg); await pg.waitForSelector('nav.nav button', { timeout: WAIT }); };
  const store = async (pg) => { await home(pg); const t0 = Date.now(); await tab(pg, 'Сервисы'); return t0; };
  try {
    // «Сегодня» as on the very first opening: nothing is kept on the phone yet
    const first = await fresh();
    await one(first, 'today', MAIN.today, 'Намазы и привычки на месте', async (pg) => { const t0 = await app(pg); return until(pg, (s) => TODAY.test(s) && /Развитие/.test(s), t0); });
    await first.close();
    const ctx = await fresh();
    if (mode !== 'short') {
      await one(ctx, 'growth', MAIN.growth, 'Коран, сунна-намазы, книги, курсы', async (pg) => { await home(pg); const t0 = Date.now(); await tab(pg, 'Развитие'); return until(pg, (s) => /Коран/.test(s) && /Сунна-намазы/.test(s) && /Книги/.test(s) && /Курсы/.test(s), t0); });
      await one(ctx, 'goals', MAIN.goals, 'Цели, Планы и Прогресс', async (pg) => {
        await home(pg); const t0 = Date.now(); await tab(pg, 'Цели');
        const r = await until(pg, (s) => /Новая цель/.test(s), t0); if (r.fail) return r;
        for (const [t, w] of [['Планы', /Сегодня|Неделя|дел/i], ['Прогресс', /./]]) {
          await pg.getByRole('button', { name: t, exact: true }).or(pg.getByRole('tab', { name: t, exact: true })).first().click({ timeout: 5000 });
          await new Promise((x) => setTimeout(x, 400));
          const s = await see(pg);
          if (/Новая цель/.test(s) || !w.test(s) || s.length < 60) return { fail: `«${t}» не открылись` };
        }
        return r;
      });
    }
    // what is on the shelves now: also when only one service is asked again
    let shelves = [];
    const readShelves = async (pg) => { shelves = JSON.parse(await pg.locator('[data-svcs]').getAttribute('data-svcs', { timeout: 5000 })); };
    await one(ctx, 'services', MAIN.services, 'Все полки на месте', async (pg) => {
      const t0 = await store(pg);
      const r = await until(pg, (s) => /Намаз и Коран/i.test(s), t0); if (r.fail) return r;
      await readShelves(pg);
      return shelves.length < 3 || shelves.flatMap((x) => x.l).length < 10 ? { fail: 'Часть сервисов пропала с полок' } : r;
    });
    // the app itself does not open: the services inside cannot either, and the owner should not wait for 27 of them
    if (mode !== 'short' && !(out.parts.today?.ok === false && out.parts.services?.ok === false)) {
      if (!shelves.length) { const pg = await page(ctx); try { await store(pg); await readShelves(pg); } catch { /* «Сервисы» are down: says the part above */ } await pg.close(); }
      out.shelves = shelves.map((s) => ({ id: s.id, t: s.t, l: s.l.map((x) => x[0]) }));
      for (const [id, title] of shelves.flatMap((s) => s.l)) {
        const [w, note] = WANT[id] || [new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'Открывается'];
        const good = (s) => w.test(s) && !/Найти сервис|Начни с этого/.test(s);
        await one(ctx, `s:${id}`, title, note, async (pg) => {
          await store(pg);
          await pg.locator('.svt-q').fill(title, { timeout: WAIT });
          const b = pg.locator(`[data-svc="${id}"] .svs-open, [data-svc="${id}"] .svs-buy`).first();
          await b.waitFor({ timeout: 5000 });
          const t0 = Date.now(); await b.click({ timeout: 5000 });
          const r = await until(pg, good, t0); if (r.fail || !ADDR[id]) return r;
          // the same service by its own link
          let dead = '';
          const res = await pg.goto(`${site}${ADDR[id]}`, { waitUntil: 'commit', timeout: WAIT });
          if (res && res.status() >= 400) dead = `Сервер ответил ошибкой ${res.status()}`;
          const a = await until(pg, (s) => (WANT_ADDR[id] || w).test(s) && !(TODAY.test(s) && /Развитие/.test(s) && /Цели/.test(s)), Date.now(), () => dead);
          return a.fail ? { ...a, link: ADDR[id] } : r;
        });
      }
      for (const [id, title, path, dir, list] of CLOSED) {
        const k = `c:${id}`; if (!need(k)) continue;
        const t0 = Date.now();
        const r = await ctx.request.get(`${site}${path}`, { timeout: WAIT }).catch(() => null), html = r?.ok() ? await r.text() : '';
        const ms = Date.now() - t0;
        const names = [...new Set((await readFile(new URL(list, import.meta.url), 'utf8')).match(/[\w-]+-[0-9a-f]{10}\.\w+/g) || [])].slice(0, 12);
        const got = (await Promise.all(names.map((n) => ctx.request.head(`${site}${dir}${n}`, { timeout: WAIT }).then((x) => x.ok() && !/html/.test(x.headers()['content-type'] || ''), () => false)))).filter(Boolean).length;
        const note = !html.includes('id="root"') ? 'Страница не отвечает' : got * 2 < names.length ? 'Файлы раздела не отвечают' : '';
        out.parts[k] = { t: title, ok: !note, ms: note ? 0 : ms, note: note || 'Страница и файлы отвечают' };
        log(`${note ? '✗' : '✓'} ${k} ${got}/${names.length} ${note}`);
      }
    }
    await ctx.close();
  } finally { await br.close(); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { chromium } = await import('playwright-core').catch(() => import('playwright')).catch(() => createRequire(import.meta.url)('playwright'));
  const p = (() => { try { return JSON.parse(process.env.PAYLOAD || '{}') || {}; } catch { return {}; } })();
  const site = (process.argv[3] || 'https://living-muslim.app').replace(/\/$/, '');
  const r = await watch(chromium, site, p, console.log);
  await writeFile(process.argv[2] || 'result.json', JSON.stringify({ id: String(p.id || ''), mode: p.mode || 'full', at: new Date().toISOString(), site, ...r }));
  const bad = Object.values(r.parts).filter((x) => !x.ok).length;
  console.log(`${Object.keys(r.parts).length - bad}/${Object.keys(r.parts).length} open`);
  if (process.env.AW_STRICT && bad) process.exit(1);
}
