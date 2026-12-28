// Робот экранов Сафира (15.12.2026, шаг 2 «📷 Своя картинка»).
// Opens the real services of the site like a new guest on a phone (no account, no personal data), and takes one
// screenshot of each. Writes out/shots/<id>.png and out/index.json {at, shots:[{id, svc, n, w, path, file, hash}]}.
// The workflow .github/workflows/safir-shots.yml runs it after every push to main and every Monday, and keeps the result
// on the branch «safir-screens». Сафир (api/_safir.js robotTick) takes the changed ones into his library «📱 Экраны»
// once a day, as src 'robot'. A screen the owner deleted there is never brought back.
// Run: node scripts/safir-shots.mjs [out-dir] [site]   (site: https://living-muslim.app)
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

// installed by the workflow next to the repository; a machine with a global Playwright also works
const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));

const OUT = process.argv[2] || 'out';
const SITE = (process.argv[3] || process.env.SHOTS_SITE || 'https://living-muslim.app').replace(/\/$/, '');

// [id, service (the groups of the library, api/_safir_pics.js SVC), name, when it fits, path]
export const SHOTS = [
  ['today', 'today', 'Сегодня', 'главный экран дня: намазы, привычки', '/app/'],
  ['prayer', 'prayer', 'Время намаза', 'время намаза в городе', '/prayer'],
  ['quran', 'quran', 'Коран', 'чтение Корана, суры', '/quran'],
  ['quran-36', 'quran', 'Сура Ясин', 'чтение суры с переводом', '/quran/36'],
  ['azkar', 'azkar', 'Азкары', 'утренние и вечерние азкары', '/azkar'],
  ['halal', 'halal', 'Халяль-сканер', 'проверка продукта по штрихкоду', '/halal'],
  ['zakat', 'zakat', 'Закят', 'расчёт закята', '/zakat'],
  ['qibla', 'qibla', 'Кибла', 'направление киблы и мечети рядом', '/qibla'],
  ['services', 'services', 'Все сервисы', 'обзор всех сервисов', '/services'],
  ['nikah', 'nikah', 'Никах', 'знакомство для никаха', '/nikah/app'],
  ['food', 'food', 'Питание', 'питание и калории', '/food/app'],
  ['workout', 'workout', 'Тренировки', 'тренировки дома', '/workout/app'],
  ['arabic', 'arabic', 'Арабский', 'уроки арабского', '/arabic/app'],
  ['english', 'english', 'Английский', 'уроки английского', '/english/app'],
  ['books', 'books', 'Книги', 'книги с пересказом', '/books/app'],
  ['basket', 'basket', 'Корзина', 'список покупок с бюджетом', '/basket'],
  ['ramadan', 'ramadan', 'Рамадан', 'режим Рамадана, ифтар и сухур', '/ramadan'],
  ['umrah', 'umrah', 'Умра', 'подготовка к умре', '/umrah/app'],
  ['courses', 'courses', 'Курсы', 'курсы по исламу', '/courses'],
  ['khutba', 'khutba', 'Хутба', 'живой перевод хутбы', '/khutba'],
  ['new', 'other', 'Новый путь', 'первые шаги нового мусульманина', '/new'],
  ['ask', 'other', 'Помощник', 'ИИ-помощник отвечает на вопрос', '/ask'],
  ['news', 'news', 'Новости', 'новости мусульманского мира', '/news'],
];

const sha = (b) => createHash('sha1').update(b).digest('hex').slice(0, 16);

async function main() {
  await mkdir(`${OUT}/shots`, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU',
    timezoneId: 'Europe/Amsterdam', geolocation: { latitude: 52.3676, longitude: 4.9041 }, permissions: ['geolocation'],
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1 LivingMuslimScreens',
  });
  // a guest who has already said «no» to analytics, hidden the install banner, skipped the first-day card and chosen
  // «я молюсь и хочу постоянства»: only the service is on the screen, not the welcome of a first visit
  await ctx.addInitScript(() => {
    try {
      const L = localStorage;
      const d = new Date().toISOString().slice(0, 10);
      L.setItem('lm.consent', 'no');
      L.setItem('lm.installHide', String(Date.now() + 9e11));
      L.setItem('lm.onb', 'skip');
      L.setItem('lm.ai.hint', '1');
      L.setItem('lm.ai.tipd', JSON.stringify({ d, n: 99 }));
      L.setItem('lm.ai.secn', JSON.stringify({ d, n: 99, q: true }));
      L.setItem('lm.robot', '1');
      if (!L.getItem('qadam.v1')) {
        L.setItem('qadam.v1', JSON.stringify({ version: 1, habits: [], log: {}, hard: {}, notes: {}, prayers: {},
          settings: { place: 'Амстердам', lat: 52.3676, lng: 4.9041, method: 'MuslimWorldLeague', madhab: 'shafi', name: '', path: 'steady' } }));
      }
    } catch {}
  });
  const out = [];
  const todo = SHOTS.filter((x) => !process.env.SHOTS_ONLY || process.env.SHOTS_ONLY.split(',').includes(x[0]));
  for (const [id, svc, n, w, path] of todo) {
    const page = await ctx.newPage();
    try {
      await page.goto(`${SITE}${path}${path.includes('?') ? '&' : '?'}src=robot`, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
      await page.waitForTimeout(3500);
      // no animations half-way and no blinking caret on the picture
      await page.addStyleTag({ content: '*,*::before,*::after{animation-play-state:paused!important;transition:none!important;caret-color:transparent!important}.ai-nudge{display:none!important}' }).catch(() => {});
      const png = await page.screenshot({ type: 'png' });
      if (png.length < 15000) throw new Error('empty page');
      const file = `shots/${id}.png`;
      await writeFile(`${OUT}/${file}`, png);
      out.push({ id, svc, n, w, path, file, hash: sha(png) });
      console.log('✓', id, png.length);
    } catch (e) {
      console.log('✗', id, String(e?.message || e).slice(0, 100));
    }
    await page.close();
  }
  await browser.close();
  await writeFile(`${OUT}/index.json`, JSON.stringify({ at: new Date().toISOString(), site: SITE, shots: out }, null, 1));
  console.log(`${out.length}/${todo.length} screens`);
  if (out.length < todo.length / 2) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
