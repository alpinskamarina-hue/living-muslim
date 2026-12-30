// «Рашид · SEO и GEO» (07.12.2026): what he knows from the first day and what he follows.
// Shared by the server (api/_rashid.js) and «Штаб» → Рашид (src/components/AdminRashid.tsx). Plain JS, like cities.js.
import { ARTICLE_RULE } from './articleRule.js';

/** The base skills, by group: every rule goes into each of his tasks; the owner can switch a group off in «Навыки». */
export const BASE = [
  {
    id: 'index', icon: '🗂️', t: 'Индексация, карта сайта, canonical, редиректы',
    rules: [
      'Каждая страница для Google: ответ 200, без редиректа, canonical указывает на сам адрес, страница есть в sitemap.xml.',
      'Новый адрес сразу уходит в IndexNow (Bing, Yandex; ChatGPT ищет через Bing) и попадает в карту сайта.',
      'Google не даёт роботам просить индексацию обычных страниц: это делает только человек кнопкой в Search Console. Рашид даёт ссылку, нажимает Ильгиз.',
      '«Просканировано, но не проиндексировано» почти всегда значит: страница тонкая или похожа на другую. Лечится текстом и уникальностью, а не повторной отправкой.',
      '«Страница с переадресацией» для http:// и www — норма, исправлять нечего.',
      'Страница, которую рисует только JavaScript, для Google почти пустая: нужен текст в HTML (noscript-блок «О сервисе»).',
      'На новом домене Google добирает тысячи адресов неделями: не паниковать, следить за трендом.',
      'Важные страницы ссылаются друг на друга: блог → сервис, город → сервис, сервис → город.',
    ],
  },
  {
    id: 'lang', icon: '🌐', t: 'Связка RU/EN (hreflang) и адреса /en/',
    rules: [
      'У каждой страницы есть пара на другом языке, обе ссылаются друг на друга через hreflang ru/en и x-default.',
      'Английская версия живёт по адресу /en/…, заголовок и описание пишутся заново, а не переводятся слово в слово.',
      'Русская аудитория ищет по-русски даже в Нидерландах и Германии: русские страницы не прячем за язык браузера.',
    ],
  },
  {
    id: 'faq', icon: '❓', t: 'Вопросы-ответы и разметка (FAQ, NewsArticle, BlogPosting)',
    rules: [
      'В конце статьи и страницы сервиса 3–5 настоящих вопросов, как их задают люди, с короткими ответами и разметкой FAQPage.',
      'Новости размечены NewsArticle, статьи BlogPosting с датой, автором и картинкой.',
      'Заголовок title до 60 знаков, главный запрос ближе к началу; описание 120–160 знаков, с пользой, без кликбейта.',
      'Один H1 на странице, подзаголовки H2 как вопросы, которые задают люди.',
    ],
  },
  {
    id: 'article', icon: '📝', t: 'Одно требование ко всем статьям',
    rules: ARTICLE_RULE,
  },
  {
    id: 'geo', icon: '🤖', t: 'GEO: чтобы нас цитировали ИИ-поисковики',
    rules: [
      'Прямой ответ стоит в начале статьи, в блоке «Коротко»: ИИ берёт для ответа именно его.',
      'Факты с цифрами и датами, источник для каждого хадиса и аята (сборник и номер, сура и аят).',
      'Называть себя прямо: «Living Muslim — бесплатное приложение для мусульман на русском и английском».',
      'Таблицы и списки шагов ИИ цитирует охотнее, чем сплошной текст.',
      'Упоминания на других сайтах (Reddit, форумы, каналы) весят для ИИ больше, чем свой сайт: это работа с Баширом.',
      'llms.txt и открытый текст страниц помогают ИИ понять, что у нас есть.',
    ],
  },
  {
    id: 'queries', icon: '🕌', t: 'Ключевые запросы по сервисам и городам',
    rules: [
      'Время намаза: «время намаза <город>», «prayer times <city>»; город всегда в заголовке.',
      'Кибла: «кибла онлайн», «qibla finder», «направление киблы <город>».',
      'Рамадан: «Рамадан 2027 <город>», «когда Рамадан 2027», «расписание сухура и ифтара»; год в заголовке.',
      'Коран: «сура <название> текст и перевод», «Коран на русском с транскрипцией».',
      'Халяль: «халяль ли E…», «halal barcode scanner», «проверить продукт на халяль».',
      'Азкары, закят, умра, новый мусульманин: запросы вида «как …» и «… приложение».',
      'Нидерланды, Бельгия, Германия и Россия — главные страны; русскоязычные мусульмане Европы — ядро.',
    ],
  },
  {
    id: 'ethic', icon: '🤲', t: 'Честность и наши правила',
    rules: [
      'Никаких скрытых текстов, накрученных ссылок, купленных отзывов и дорвеев.',
      'Не обещать в заголовке того, чего нет на странице.',
      'Фетвы и споры мазхабов не используем как приманку для поиска.',
      'Не трогать сайт, базу и статьи самому: Рашид советует, решает Ильгиз, делают Хаким, Claude и проект SEO Geo.',
    ],
  },
];

/** Questions of the weekly AI-search check (the owner can change the list in «Настройки»). */
export const DEFAULT_QS = [
  'Какое приложение для намаза на русском лучше?',
  'Бесплатное приложение с временем намаза и киблой',
  'Как узнать точное время намаза в Амстердаме?',
  'Как найти направление киблы онлайн?',
  'Приложение для чтения Корана с переводом на русский и транскрипцией',
  'Как начать читать намаз новичку, есть ли приложение?',
  'Я принял ислам, с чего начать? Посоветуй приложение',
  'Как проверить, халяль ли продукт, по штрихкоду?',
  'Когда начнётся Рамадан 2027?',
  'Приложение с утренними и вечерними азкарами',
  'Чек-лист для первой умры',
  'Трекер привычек для мусульман',
  'Калькулятор закята онлайн',
  'Где найти мечеть рядом в Нидерландах?',
  'Как быстро выучить суру наизусть?',
  'best muslim prayer times app',
  'free qibla finder online',
  'prayer times in Amsterdam today',
  'muslim habit tracker app',
  'best app for new muslim reverts',
  'halal barcode scanner app',
  'when does Ramadan 2027 start',
  'morning and evening adhkar app',
  'umrah checklist app',
  'quran app with transliteration and translation',
  'zakat calculator online',
  'muslim app without ads free',
  'how to start praying salah as a beginner',
  'islamic app in russian and english',
  'mosques near me in the Netherlands',
  // 26.12.2026: topics ChatGPT really sent people to (Google Analytics 21–25.12): nikah, qibla and Ramadan by city.
  'muslim marriage app with wali',
  'qibla direction for my city online',
  'Ramadan 2027 timetable for my city',
];

/** Our own name in a question (30.12.2026, «Стратегия» 6.3): then the AI only repeats it after us and the number is not
 * honest. Such a question is not asked (api/_rashid.js, api/_ai_refs.js) and cannot be added in «Настройки». */
export const ownName = (q) => /living[\s\-_.]*muslim|(ливинг|лайвинг|ливин)[\s\-_.]*муслим/i.test(String(q || ''));

/** Queries whose place in Google he checks every Monday (Treg → DataForSEO, Russia → cloro). loc: DataForSEO location code. */
export const DEFAULT_TRACK = [
  { q: 'время намаза амстердам', lang: 'ru', loc: 2528 },
  { q: 'кибла онлайн', lang: 'ru', loc: 2643 },
  { q: 'кибла онлайн', lang: 'ru', loc: 2528 },
  { q: 'азкары утренние', lang: 'ru', loc: 2643 },
  { q: 'рамадан 2027', lang: 'ru', loc: 2643 },
  { q: 'приложение для намаза на русском', lang: 'ru', loc: 2643 },
  { q: 'калькулятор закята', lang: 'ru', loc: 2643 },
  { q: 'халяль сканер штрихкод', lang: 'ru', loc: 2643 },
  { q: 'prayer times amsterdam', lang: 'en', loc: 2528 },
  { q: 'qibla finder online', lang: 'en', loc: 2840 },
  { q: 'muslim habit tracker', lang: 'en', loc: 2840 },
  { q: 'halal scanner app', lang: 'en', loc: 2840 },
];
export const LOC = { 2528: 'NL', 2643: 'RU', 2840: 'US', 2276: 'DE', 2056: 'BE', 2398: 'KZ', 2100: 'BG' };

/** Section of an address: news | blog | cities | quran | pages. */
export function secOf(url) {
  let p = '';
  try { p = new URL(url).pathname; } catch { p = String(url || ''); }
  p = p.replace(/^\/en(?=\/|$)/, '') || '/';
  if (/^\/news(\/|$)/.test(p)) return 'news';
  if (/^\/blog(\/|$)/.test(p)) return 'blog';
  if (/^\/quran\/./.test(p)) return 'quran';
  if (/^\/(prayer|qibla|ramadan-2027|ramadan|mosques|namaz)\/[a-z0-9-]+/.test(p)) return 'cities';
  return 'pages';
}
export const SEC = { news: 'Новости', blog: 'Блог', cities: 'Города', quran: 'Коран', pages: 'Сервисы и справочники' };

/** Other apps and sites the AI answers name (to see who is named instead of us). */
export const BRANDS = [
  ['Muslim Pro', /muslim\s*pro/i], ['Umma', /\bumma\b|ummah app/i], ['Athan', /\bathan\b|\bathan pro\b/i], ['Pillars', /\bpillars\b/i],
  ['IslamicFinder', /islamic\s*finder/i], ['Quran.com', /quran\.com/i], ['Tarteel', /tarteel/i], ['Muslim & Quran', /muslim\s*&\s*quran|muslim and quran/i],
  ['Salatuk', /salatuk/i], ['Al-Moazin', /al-?moazin/i], ['Hidayah', /hidayah/i], ['Ummah Pro', /ummah pro/i], ['Muslim Assistant', /muslim assistant/i],
  ['Muslimbox', /muslimbox/i], ['Azan.ru', /azan\.ru/i], ['Umma.ru', /umma\.ru/i], ['Namaz.today', /namaz\.today|намаз тудей/i], ['Islam.ru', /islam\.ru/i],
  ['Living Muslim', /living[\s-]*muslim/i],
];
export const ENGINES = { chatgpt: 'ChatGPT', perplexity: 'Perplexity', google: 'Google AI', claude: 'Claude' };
