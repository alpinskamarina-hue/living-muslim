// «Хаким», the owner's technical director (05.12.2026). Lives only in «Для владельца» → Хаким, nobody else sees him.
// - Every 15 minutes (api/push-tick.js) he checks the site, the app, the database, sign-in, AI, letters and every
//   service page, saves the result (supabase/hakim.sql) and opens an incident when something is broken. Something
//   serious broken twice in a row → a push «Хаким · срочно» to the owner's phone (and Telegram, if switched on);
//   when it works again → «починилось».
// - Every morning at 07:00 Amsterdam he writes a summary of yesterday (people, sign-ins, errors, services, what was
//   put on the site) and pushes it.
// - In the chat he answers the owner's questions from live numbers (api/ask.js, op 'hakim').
// He never changes anything: no code, no database rows, no settings. He finds the problem and writes a report that
// the owner gives to Claude.
//
// HOW HAKIM LEARNS A NEW SERVICE: add it to SERVICES below in the same change that adds the service (page, SQL
// file, what it depends on, a short technical note), and its SQL file to SQL_FNS. Every morning he also reads
// yesterday's commits on GitHub and compares vercel.json and supabase/*.sql with this list: a new page or SQL file
// that is not here comes in the summary as «не знаю этот сервис».
import webpush from 'web-push';
import { SONNET, logUsage } from './_route.js';
import { googleToken, report as gaReport } from './_ga.js';
import tls from 'node:tls';
import { blogLine } from './_blog.js';
import { mailHealth } from './_mailwatch.js';
import { billingRound } from './_billing.js';
import { claudeTasks, taskPrompt, taskOf, teamTaskAdd, TASK_RULES } from './_rashid_tasks.js';
import { khRoute, khadijaDigest } from './_khadija.js';
import { KNOW, PROPOSALS, activeRules, ruleFor, learnText, learnDigest, weeklyLearn, ruleHits, proposeRule } from './_hakim_learn.js';
import { SVC, svcRpc } from './_svc_owner.js';
import { linkTask } from './_link_task.js';
import { teamUse } from './_team_use.js';
import { phWeek, phCheck, phOn } from './_posthog.js';
import { jobsHealth } from './_jobs.js';
import { jaHealth } from './_jobsAgent.js';
import { aiVisits, secRound } from './_security.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
const REPO = 'alpinskamarina-hue/living-muslim';
const TZ = 'Europe/Amsterdam';

/**
 * Every service of Living Muslim. k: id; name: as the owner calls it; path: the page Hakim opens to check it
 * (null = no own page); expect: text the page must contain; sql: files in supabase/ it needs; deps: outside
 * services it relies on; note: what is technically inside, so that Hakim can tell what is wrong.
 */
export const SERVICES = [
  { k: 'landing', name: 'Лендинг', path: '/', expect: 'Living Muslim', sql: ['admin', 'signups', 'mail', 'bot-guard'], deps: ['turnstile', 'brevo', 'ga'], note: 'landing/index.html, счётчик public/hit.js → api/hit.js → rpc lm_hit (таблица visits); почта со страницы → signups; гостевой помощник public/guest-ai.js → api/ask.js (guest, Haiku).' },
  { k: 'app', name: 'Приложение', path: '/app/', expect: '<div id="root"', sql: ['nicks', 'nick-reserved', 'push', 'assistant', 'usage', 'backup', 'claim-fix', 'habit-watch'], deps: ['supabase', 'anthropic'], note: 'React-сборка dist/app, данные на телефоне (localStorage) + круги в Supabase; вход Supabase Auth (код на почту через Brevo, Google OAuth); помощник api/ask.js (Sonnet 5.5), счёт разделов src/usage.ts → rpc lm_use; ошибки браузера src/errlog.ts → rpc lm_err.' },
  { k: 'investors', name: 'Для инвесторов', path: '/investors/', expect: 'Living Muslim', sql: ['invest', 'founders', 'founders-badges'], deps: ['brevo', 'telegram', 'stripe'], note: 'landing/investors.html, заявки api/invest.js → rpc lm_invest_lead + Telegram + письмо с PDF через Brevo; Stripe-ключи ещё не заданы.' },
  { k: 'services', name: 'Страница «Сервисы»', path: '/services', expect: 'Living Muslim', sql: ['store-pay'], deps: [], note: 'Собирается scripts/landing.mjs из landing/services-section.html.' },
  { k: 'about', name: 'О Living Muslim', path: '/about', expect: 'hello@living-muslim.app', sql: [], deps: [], note: 'Страница «О Living Muslim»: scripts/landing.mjs из landing/about-section.html.' },
  { k: 'games-page', name: 'Страница «Город света»', path: '/games', expect: '/games/app', sql: [], deps: [], note: 'Страница детской игры для родителей: scripts/landing.mjs из landing/games-section.html, картинки и голоса в public/games-page.' },
  { k: 'ai', name: 'Living Muslim в ChatGPT и Claude', path: '/ai', expect: 'living-muslim.app/mcp', sql: [], deps: [], note: 'Страница о сервере /mcp: scripts/landing.mjs из landing/ai-section.html. Сам сервер: api/_mcp.js.' },
  { k: 'blog', name: 'Блог', path: '/blog/', expect: 'Living Muslim', sql: ['blog-visits', 'blog-comments', 'blog-approve', 'author-voice'], deps: ['github', 'vercel-hook', 'gsc', 'indexnow'], note: 'Статьи blog/ru и blog/en пишет проект «Living Muslim SEO Geo», собираются scripts/blog.mjs. С 06.12 каждая статья выходит только после «Утвердить» владельца (Катиба → «Статьи блога», api/_blog.js, таблица blog_articles, сборка спрашивает lm_blog_public). В дату выхода в 08:00 Амстердам сайт пересобирается (BLOG_DEPLOY_HOOK); с 08:15 я проверяю, что статья на сайте, отправляю её в IndexNow (Bing/Яндекс), через сутки проверяю Google (Search Console, URL Inspection), раз в неделю ИИ-поиск. «Поправить» уходит авторам через blog/_review.json (GitHub Action blog-review.yml). С 17.12 «Мнение автора»: голос владельца к статье (author-voice.sql, api/_voice.js), новая статья без него не утверждается; вопросы недели Рашида по понедельникам 08:10.' },
  { k: 'guide', name: 'Гид', path: '/guide/', expect: 'Living Muslim', sql: [], deps: [], note: 'landing/guide.html.' },
  { k: 'prayer', name: 'Время намаза', path: '/prayer', expect: '<html', sql: ['svc-stats', 'posters'], deps: ['gmaps'], note: 'api/hit.js?svc=page&s=prayer → api/_svc.js (adhan), города /prayer/<город>, плакаты /m/<код> (posters.sql), Google Карты.' },
  { k: 'qibla', name: 'Кибла', path: '/qibla', expect: '<html', sql: [], deps: [], note: 'Страница сервиса из api/_svc.js, компас на телефоне.' },
  { k: 'mosques', name: 'Мечети рядом', path: '/mosques', expect: '<html', sql: [], deps: ['gmaps'], note: 'Google Карты (ключ VITE_GMAPS_KEY с ограничением по сайту).' },
  { k: 'zakat', name: 'Закят', path: '/zakat', expect: '<html', sql: [], deps: [], note: 'Калькулятор на телефоне.' },
  { k: 'test', name: 'Тесты', path: '/test/salah', expect: '<html', sql: [], deps: [], note: '/test/umrah, /test/salah, /test/hard.' },
  { k: 'quran', name: 'Коран', path: '/quran', expect: '<html', sql: [], deps: ['everyayah', 'mp3quran'], note: 'Тексты public/quran-*.json, аудио EveryAyah (49 чтецов) и MP3Quran (240), офлайн-кеш в sw.js.' },
  { k: 'azkar', name: 'Азкары', path: '/azkar', expect: '<html', sql: [], deps: [], note: 'Тексты в коде, «Делать вместе» через круги.' },
  { k: 'khutba', name: 'Перевод хутбы', path: '/khutba', expect: '<html', sql: [], deps: ['anthropic'], note: 'api/khutba.js: распознавание и перевод через ИИ.' },
  { k: 'courses', name: 'Курсы', path: '/courses', expect: '<html', sql: ['courses', 'course-plan', 'course-reviews'], deps: ['youtube'], note: 'Видео YouTube (api/yt.js, YT_SEARCH_KEY), курсы владельца в Supabase.' },
  { k: 'new', name: 'Новый путь', path: '/new', expect: '<html', sql: [], deps: [], note: 'Путь для новых мусульман, тексты в коде.' },
  { k: 'food', name: 'Питание', path: '/food', expect: '<html', sql: ['food-photo'], deps: ['anthropic'], note: 'Фото еды → api/food-photo.js (ИИ), лимит фото lm_photo_give.' },
  { k: 'umrah', name: 'Умра', path: '/umrah', expect: '<html', sql: ['umrah-group', 'umrah-open', 'guides', 'guides2-legal'], deps: [], note: 'Поездка, «Ищут людей», гиды; пуши lm_umrah_push.' },
  { k: 'basket', name: 'Корзина', path: '/basket', expect: '<html', sql: ['basket', 'basket-peek'], deps: ['anthropic'], note: 'Ценник/чек через ИИ (api/food-photo.js), общий список basket.sql.' },
  { k: 'books', name: 'Книги', path: '/books', expect: '<html', sql: [], deps: ['anthropic'], note: 'Пересказ глав api/ask.js op book (api/_book.js), лимит 30 в месяц.' },
  { k: 'ramadan', name: 'Рамадан', path: '/ramadan', expect: '<html', sql: [], deps: [], note: 'Пуши сухур/ифтар в api/push-tick.js.' },
  { k: 'arabic', name: 'Арабский', path: '/arabic', expect: '<html', sql: [], deps: [], note: 'Звук public/app/ar/*.mp3.' },
  { k: 'english', name: 'Английский', path: '/english', expect: '<html', sql: [], deps: [], note: 'Голос диктора ещё не записан.' },
  { k: 'workout', name: 'Тренировки', path: '/workout', expect: '<html', sql: [], deps: [], note: 'Таймер и голос на телефоне.' },
  { k: 'ask', name: 'Помощник (страница)', path: '/ask', expect: '<html', sql: ['assistant'], deps: ['anthropic'], note: 'api/ask.js: вошедшие на Sonnet 5.5, гости на Haiku 5.5, лимит 30 вопросов в день.' },
  { k: 'nikah', name: 'Никах', path: '/nikah', expect: '<html', sql: ['nikah', 'nikah-country', 'nikah-wali-link', 'nikah-open', 'nikah-share', 'nikah-name', 'nikah-mh', 'nikah-app', 'nikah-filters', 'nikah-age'], deps: [], note: 'Анкеты, вали по ссылке, «Поделиться анкетой» /nikah/a/<код>. С 10.12 анкету никто не видит, пока её не одобрил Мухтасиб (nikah-mh.sql: lm_mh_nikah, lm_mh_nk_tick); «на проверке» до 10 минут — это нормально.' },
  { k: 'halal', name: 'Халяль-сканер', path: '/halal', expect: '<html', sql: ['halal', 'halal-hist'], deps: ['openfoodfacts'], note: 'api/hit.js?halal=page → api/_halal.js, общая база знаков halal.sql.' },
  { k: 'circles', name: 'Круги и чат', path: null, sql: ['chat', 'chat-files', 'chat-reads', 'chat-typing', 'chat-mentions', 'chat-transcribe', 'circle-ai', 'circle-kick', 'open-circles', 'posts', 'stories', 'dm', 'dm-calls', 'calls-open', 'dm-video', 'chat-edit', 'circle-calls', 'call-history', 'location', 'nick-search', 'intents', 'profile-path', 'biz-work', 'startup', 'study', 'sisters-circles', 'seek'], deps: ['anthropic'], note: 'Чаты в Supabase, пуши о сообщениях lm_chat_push, перевод api/translate.js, расшифровка голосовых api/transcribe.js.' },
  { k: 'khadija', name: 'Хадиджа (секретарша команды)', path: null, sql: ['khadija'], deps: [], note: 'api/_khadija.js: все пуши помощников идут через notify() → khRoute (срочное сразу под её именем, остальное в kh_items), сводки 08:00/20:00 Амстердам (push-tick khadijaCron), «ещё раз» через 30 мин; настройки hakim_settings.s.kh; «Штаб» → Решить (lm_kh_state, lm_kh_seen).' },
  { k: 'circlewatch', name: 'Проверка Круга', path: null, sql: ['circle-watch'], deps: [], note: 'api/_circle_watch.js: два тестовых участника пишут, шлют голосовое и фото, открывают Чаты и Ленту, звонят. В 06:30 полностью, каждый час коротко, повтор через 15 минут, тревога после второго сбоя. Участники и всё их удаляются в конце проверки. src/circleHits.ts: числа с телефонов без людей (lm_cw_days). Отчёт: Штаб → Хаким → «Круг».' },
  { k: 'appwatch', name: 'Проверка приложения', path: null, sql: ['app-watch'], deps: ['github'], note: 'api/_app_watch.js: робот scripts/app-watch.mjs на GitHub (.github/workflows/app-watch.yml, ответ в ветке app-watch) открывает «Сегодня», «Развитие», «Цели», «Сервисы» и каждый сервис как новый человек и смотрит, тот ли экран. В 06:30 полностью, каждый час коротко, повтор через 15 минут, тревога после двух сбоев подряд' },
  { k: 'asst', name: 'Проверка ответов Юсуфа и Марьям', path: null, sql: ['assistants-report'], deps: ['anthropic'], note: 'api/_asst.js: после ответа (api/ask.js, api/_guest.js) код считает человека и вопрос, Haiku отмечает тему и качество; переписка не хранится, вера и личное только числом. Строка в утренней сводке Хадиджи, плохие ответы задачей Claude (from kh:asst), после выкладки перепроверка; 3 ответа подряд не дошли или опасный ответ = срочно (kind asst). push-tick asstCron: каждые 5 минут отвечает ли /api/ask. Экран: Штаб → Хадиджа → «Юсуф и Марьям» (lm_admin_ar).' },
  { k: 'mentor', name: 'Наставник (личный помощник по сервисам)', path: '/mentor', expect: '<html', sql: ['mentor'], deps: ['anthropic'], note: 'api/_mentor.js: план и ответы (api/ask.js op mentor, Sonnet, 50 сообщений в день), сервисы и места в src/mentorDirs.js, план и память человека на его телефоне (src/mentor.ts, src/mentorSvc.ts). api/_mentor_check.js: проверяющий на Haiku, строка в утренней сводке Хадиджи, твоя техническая проверка в 05:50, 13:50 и 21:50 Амстердам (настоящий план, ответ и напоминание, тревога со второго промаха подряд). Лендинг /mentor и /en/mentor. Комната: Штаб → Наставник.' },
  { k: 'katiba', name: 'Марьям Катиба (главный круг)', path: null, sql: ['katiba', 'post-views'], deps: ['anthropic', 'github'], note: 'api/_katiba.js: черновики постов общего круга в 07:30 Амстердам (push-tick, Sonnet), «Для владельца» → Катиба (api/ask.js op katiba), автопубликация в 12:00 только если включена; таблицы katiba_drafts, katiba_cfg; просмотры и нажатия постов circle_post_hits (28.12, post-views.sql: только люди и только пост, который был на экране; роботы и тестовые ссылки не считаются, старые отложены в circle_post_hits_other).' },
  { k: 'plans', name: 'Планы (календарь)', path: null, sql: ['plans'], deps: [], note: 'Календарь, ссылка для Google/Apple api/plans-ics.js.' },
  { k: 'sadaqa', name: 'Садака и поддержка', path: null, sql: ['sadaqa'], deps: ['stripe'], note: 'Stripe ещё не настроен, оплат нет.' },
  { k: 'feedback', name: 'Обращения (жалобы и пожелания)', path: null, sql: ['feedback'], deps: ['anthropic'], note: 'Помощник (api/ask.js, инструмент send_feedback в api/_tools.js) передаёт сообщение после согласия человека: src/feedback.ts → rpc lm_fb_send (таблица lm_feedback, с устройством, последней ошибкой из src/errlog.ts и скриншотом). Вопрос «Всё ли получается?» в пузыре помощника (AssistantFab). «Для владельца» → «Обращения» (AdminFeedback.tsx, lm_fb_admin, lm_fb_set); ответ и «Починили» доходят человеку через lm_fb_news в чате помощника, «взяли в работу» (статус plan) через lm_fb_work. Когда исправление вышло на сайт, обращение закрывается само (api/_fb_live.js, номер обращения в описании PR, lm_fb_live). Пуш Хакима, если одна проблема у 3+ человек за 3 часа (lm_fb_burst).' },
  { k: 'nudges', name: 'Забытые шаги и задания помощникам', path: null, sql: ['nudges'], deps: [], note: 'src/steps.ts: Юсуф/Марьям сами напоминают о шагах (аккаунт, город, ник, письма, установка) пузырём у круглой кнопки (AssistantFab), не раньше 3-го дня (ник со 2-го и первым), не чаще раза в 3 дня; с 24.12 ник ещё предлагают в знакомстве, при первом входе в Круг и строкой перед постом/кругом/личкой (src/nickPick.ts, components/NickTake.tsx, счётчик usage sec=nick); очередь lm_nudges: ответы из «Обращения» → «Застряли»/«Через помощника» (lm_nudge_answer) и кампании Штаба (lm_nudge_camp, AdminNudges.tsx); раз в день телефон шлёт lm_nudge_steps_put; Аналитика → «Незавершённые шаги» (lm_nudge_stats); 3+ застрявших → задача Хадидже (lm_nudge_stuck_due).' },
  { k: 'amin', name: 'Амин (почта)', path: null, sql: ['amin'], deps: ['zoho', 'anthropic'], note: 'api/_amin.js: каждые 15 минут (push-tick, минуты 2/17/32/47) читает ящик Zoho admin@living-muslim.app по OAuth владельца (accounts.zoho.eu, ключи в amin_cfg), сортирует письма (Sonnet): спам → папка «Амин · убрано», сервисные → мне (таблица amin_mail, cat service, act = нужно действие владельца), вопросы людей → «Обращения» (lm_amin_fb), люди/инвесторы/партнёры → «Решить» с черновиком. Отправляет с hello@ только по «Отправить» владельца (api/ask.js op amin). Ошибки раунда в amin_cfg.st (error, block = тариф Zoho без API).' },
  { k: 'khazin', name: 'Хазин (казна)', path: null, sql: ['khazin', 'khazin-all', 'kz-budget', 'kz-services', 'crypto-pay'], deps: [], note: 'api/_khazin.js: каждые 15 минут (push-tick, минуты 7/22/37/52), только если владелец нанял Хазина: спрашивает NOWPayments о зависших оплатах (lm_khazin_cron → /payment/{id} → lm_crypto_update), недоплаты в «Решить» с пушем, письмо «Pro заканчивается через 3 дня» (Brevo), сводка в 08:00. Комната: src/components/AdminKhazin.tsx.' },
  { k: 'billing', name: 'Оплаты (Хазин, расходы)', path: null, sql: ['billing'], deps: ['anthropic', 'vercel', 'gmaps'], note: 'api/_billing.js: раз в день в 06:30 Амстердам и по «Обновить» картина оплат в hakim_billing (Vercel Pro по токену VERCEL_BILLING_TOKEN, AI Gateway /v1/credits по OIDC, Google Карты из бюджета €10 через Pub/Sub lm-billing-hakim, Treg и Claude по отметкам владельца hakim_marks, Supabase и Brevo лимиты). Каждый ответ Claude считается в api/_aicost.js (aiClient(src) → rpc lm_ai_cost_add, таблица lm_ai_cost); отказ «мало средств» → lm_ai_cost_err → срочный пуш из круга проверок. Вкладка «Оплаты» у Хакима (src/components/HakimPay.tsx).' },
  // Added 07.12 by Claude (Хаким учится: «Не знаю этот сервис» → знания).
  { k: 'news', name: 'Новости (Хабар)', path: '/news', expect: '<html', sql: ['khabar', 'news-public'], deps: ['anthropic'], note: 'Открытые новости Хабара: api/hit.js?news=list|item|hub|img|map → api/_news.js, только опубликованные владельцем (lm_news_public, lm_news_photo); /news-sitemap.xml для Google News. Черновики и «Умма за день» — Штаб → Хабар (api/_khabar.js, khabar.sql).' },
  { k: 'ramadan27', name: 'Рамадан 2027 по городам', path: '/ramadan-2027', expect: '<html', sql: [], deps: [], note: 'api/hit.js?svc=page&s=ramadan&city=… → api/_svc.js: календарь Рамадана 2027 по городам (/ramadan-2027/<город>).' },
  { k: 'namaz', name: 'Как совершать намаз', path: '/namaz', expect: '<html', sql: [], deps: [], note: 'api/_svc.js s=namaz; /how-to-pray ведёт туда же.' },
  { k: 'dua', name: 'Дуа', path: '/dua', expect: '<html', sql: [], deps: [], note: 'api/_svc.js s=dua, отдельные дуа /dua/<слаг>.' },
  { k: 'jobs', name: 'Работа', path: '/jobs', expect: '<html', sql: ['seek', 'jobs', 'jobs-chat', 'jobs-agent', 'jobs-group', 'jobs-circle'], deps: [], note: 'api/_jobs.js: вакансии площадок (список SRC в src/jobsRules.js) без своей базы; Чехия читает файл дня целиком (17 МБ) раз в 6 часов; слова стран api/_jobwords.js, правила src/jobsRules.js, экран components/JobsPage.tsx; «Свои» = доска «Ищут». Площадка молчит → тревога jobs:<площадка>.' },
  { k: 'tibb', name: 'Медицина Пророка ﷺ', path: '/tibb', expect: '<html', sql: ['tibb'], deps: [], note: 'api/_svc.js s=tibb, тексты src/tibb.js, экран components/TibbPage.tsx. Без tibb.sql работает всё, кроме счёта людей.' },
  { k: 'business', name: 'Исламский бизнес', path: '/business', expect: '<html', sql: ['business'], deps: [], note: 'api/_svc.js s=business, тексты src/business.js, экран components/BusinessPage.tsx. Без business.sql работает всё, кроме счёта людей.' },
  { k: 'legal', name: 'Документы (условия, конфиденциальность, правила, контакты)', path: '/terms', expect: '<html', sql: ['consent'], deps: [], note: 'Статичные /terms.html, /privacy.html, /rules.html, /contacts.html; согласие вошедших с версией документов — consent.sql (lm_consent_set, lm_consent_mine).' },
  { k: 'hq', name: 'Штаб команды', path: '/hq', expect: '<div id="root"', sql: ['team', 'team-owner-call-2', 'bashir', 'safir', 'safir-social', 'kutubi', 'muallim', 'muallim-yt', 'khabar', 'rashid', 'rashid-said', 'muhtasib', 'hq-users', 'team-pause', 'model-routing'], deps: ['anthropic'], note: 'Приложение /app на адресе /hq: «Штаб» владельца и команды (роли и права team.sql, журнал; «Аналитика» и «Пользователи» hq-users.sql: lm_hq_stats, lm_hq_users; пауза и выключение помощников team-pause.sql: lm_admin_agent_pause, lm_agent_pause_srv), помощники Хадиджа, Хаким, Катиба, Амин, Хазин, Хабар (khabar.sql), Башир (bashir.sql), Рашид SEO и GEO (rashid.sql), Мухтасиб модератор (muhtasib.sql), Сафир соцсети (safir.sql, safir-social.sql: Facebook, свои тексты и время у сетей), Кутуби библиотекарь (kutubi.sql: книги из Telegram и открытых библиотек; вебхук Telegram /api/push-tick?tg=kutubi, его отвечает 401 без секрета — это нормально).' },
  { k: 'sira', name: 'Сира', path: '/sira', expect: '<div id="root"', sql: ['sira', 'sira-nick', 'sira-app'], deps: ['supabase'], note: 'Страница dist/sira.html (scripts/sira-page.mjs) с приложением: карта Мекка–Медина и серии. С 29.12 открыта всем без входа: ключи вышедших серий в src/siraOpen.json, ключи невышедших в базе, их видят владелец и приглашённые по нику.' },
  { k: 'kids-games', name: 'Детские игры', path: null, sql: ['kids-games', 'kids-games-open', 'kids-games-pay'], deps: ['nowpayments'], note: '«Город света» внутри «Сервисов»: с 29.12 открыты всем и бесплатно, без приглашения и входа (kids-games-open.sql, ключи отдаёт lm_games_all). Подписка €2,99 в месяц или €23,99 в год с бесплатной мечетью готова, но выключена до слова Ильгиза (GAMES_PAY_ON, kids-games-pay.sql). Игры зашифрованы в public/games-data, ключи в базе lm_games_keys.' },
  { k: 'uposts', name: 'Лента постов людей', path: null, sql: ['user-posts', 'reactions8', 'stories-video', 'upost-auto', 'post-social', 'post-parts', 'video-storage', 'world-share'], deps: ['anthropic'], note: '«Всему миру» (world-share.sql): лента «Мир» по отклику lm_world_feed, свои статьи до 10 000 знаков, ♥ отдельно от слов, «Кто ответил» lm_soc_who, просмотры lm_upost_seen, перевод постов lm_upost_tr. Лайки, комментарии, вложения и опросы у постов, карточка поста в чате круга (post-social.sql: lm_soc_open, lm_soc_add, lm_upost_new, lm_upost_file_up; комментарии «для всех» сначала читает Мухтасиб). Посты каждого человека в «Круг» → «Лента» (user-posts.sql: lm_upost_feed, lm_upost_add, жалобы lm_upost_report, проверка владельцем lm_admin_uposts), 8 реакций (reactions8.sql), видео-сторис до 30 с (stories-video.sql). Видео постов, сторис и чатов лежат в Supabase Storage, закрытый bucket media (video-storage.sql: lm_media_open, lm_media_dead); файлы удалённых постов стирает api/push-tick.js каждую минуту (шаг media).' },
  { k: 'crypto', name: 'Оплата криптой (NOWPayments)', path: null, sql: ['crypto-pay', 'crypto-more', 'crypto-monthly'], deps: ['nowpayments'], note: 'Pro/семья криптой (crypto-pay.sql), круг основателей и садака криптой (crypto-more.sql), «каждый месяц криптой» с напоминанием (crypto-monthly.sql); статусы оплат обновляет Хазин.' },
  { k: 'analytics', name: 'Аналитика владельца', path: null, sql: ['admin', 'usage', 'svc-stats', 'funnel', 'ga', 'visits-clean', 'ref-links', 'hakim'], deps: ['ga', 'posthog'], note: '«Для владельца»: Аналитика, Разделы, Сервисы, недельная сводка GA (api/_ga.js, понедельник 07:00), Хаким (api/_hakim.js). PostHog (api/_posthog.js, HogQL, ключ POSTHOG_PERSONAL_API_KEY): воронка новых (лендинг → приложение → вход → первая привычка → отметка → вернулся завтра), удержание, живые и затихшие разделы; события шлёт src/usage.ts (section_open, signed_in, first_habit, first_mark) только после согласия на cookies.' },
];

/** One database function per SQL file: if it is missing, that file was not run in Supabase. */
export const SQL_FNS = {
  'rashid-said': 'lm_rashid_said', 'nick-reserved': '_lm_nick_kept',
  'circle-watch': 'lm_cw_open', 'habit-watch': 'lm_hw_hit', 'app-watch': 'lm_aw_ask',
  funnel: 'lm_admin_funnel',
  'safir-social': 'lm_safir_social_ok', kutubi: 'lm_kutubi_state', muallim: 'lm_muallim_state', 'muallim-yt': 'lm_muallim_list_put',
  admin: 'lm_admin_stats', nudges: 'lm_nudge_next', assistant: 'lm_ai_take', backup: 'lm_move_take', 'basket-peek': 'lm_basket_peek', basket: 'lm_basket_leave', 'svc-people': 'lm_svc_people',
  'biz-work': 'lm_biz_decision_set', 'blog-comments': 'lm_blog_comment_set', 'blog-views': 'lm_hq_blog', 'chat-files': 'lm_chat_file', 'chat-transcribe': 'lm_chat_tr_save',
  chat: 'lm_chat_reports', 'circle-ai': 'lm_chat_ai_sent_mark', 'circle-kick': 'lm_kicked', 'course-reviews': 'lm_course_review_hide',
  courses: 'lm_course_delete', dm: 'lm_admin_dm_report', 'dm-calls': 'lm_call_push', 'chat-typing': 'lm_chat_typing', 'calls-open': 'lm_call_can', 'dm-video': 'lm_call_start_video', 'chat-edit': 'lm_chat_edit', 'circle-calls': 'lm_room_push', 'call-history': 'lm_calls_hide', 'food-photo': 'lm_photo_give', 'founders-badges': 'lm_founder_tiers', founders: 'lm_admin_founders',
  ga: 'lm_admin_ga', guides: 'lm_guide_decide', 'guides2-legal': 'lm_guide_report_done', hakim: 'lm_admin_hakim', katiba: 'lm_katiba_list', khadija: 'lm_kh_state', 'halal-hist': 'lm_halal_hist_list',
  'reward-days': 'lm_reward_sync', halal: 'lm_halal_decide', intents: 'lm_intents_feed', seek: 'lm_seek_mine', 'upost-auto': 'lm_upost_auto_due', 'post-social': 'lm_soc_open', 'post-parts': 'lm_upost_file_open', 'video-storage': 'lm_media_open', 'world-share': 'lm_world_feed', 'nikah-app': 'lm_nikah_rooms', 'nikah-filters': 'lm_nikah_near2', 'nikah-age': 'lm_nikah_age', 'store-pay': 'lm_store_mine',
  // 24.12: сёстры тоже находятся по нику (#428).
  // 26.12: письма 2-й и 7-й день и пятница, общий сторис, напоминания в Telegram, честная аналитика (#447–#453).
  // 26.12 вечер: кабинет сотрудника (Карина), «Идеи», Никах для команды, комментарии и статистика Сафира (#463–#487).
  'karina-hq': 'lm_desk_get', 'desk-files': 'lm_desk_file_send', 'desk-ideas': 'lm_idea_get', 'hq-here': 'lm_hq_here', 'nikah-desk2': 'lm_nk_list',
  'nikah-grow': 'lm_ng', 'share-everywhere': 'lm_story_open',
  'safir-comments': 'lm_safir_cm_list', 'safir-stats': 'lm_safir_stats', 'safir-find': 'lm_safir_fd_list',
  'mail-letters': 'lm_mail_friday', 'mail-yes': 'lm_mail_yes', 'circle-letters': 'lm_mail_circles', 'ramadan-letters': 'lm_mail_ramadan', 'mail-watch': 'lm_mail_health', 'stories-public': 'lm_story_unpub', 'tg-remind': 'lm_tg_list', 'visits-live': 'lm_hit3', 'visits-net': 'lm_hq_sweep', 'online': 'lm_online_ping',
  // 28.12: «Детские игры» по нику и по подписке (#530, #533).
  'kids-games': 'lm_games_find', 'kids-games-open': 'lm_games_all', 'kids-games-pay': '_lm_games_until',
  // 27.12: «Сира», чаты (пересылка, медиа, писать всем) и круги (приглашения, выйти и вернуть 7 дней) (#500–#526).
  sira: 'lm_sira_me', 'sira-nick': 'lm_sira_find', 'sira-app': 'lm_sira_prog', 'chat-forward': 'lm_chat_forward', 'chat-mentions': 'lm_chat_men', 'chat-media': 'lm_chat_media',
  'dm-free': 'lm_dm_open', 'circle-invite': 'lm_circle_people', 'circle-leave': 'lm_circle_leave',
  'sisters-visible': 'lm_opened_notice', 'chat-long-voice-pins': 'lm_chat_pins',
  // 21.12: руки, связи, журнал запусков и доверие помощников Штаба (#371–#376).
  'safir-groups': 'lm_safir_grp_state', 'team-hands': 'lm_team_hands', 'team-links': 'lm_bashir_week', 'team-runs': 'lm_runs_get', 'team-trust': 'lm_team_acts_recent',
  // 15.12: Амин сам закрывает карточки, писатель Сафира.
  'amin-recheck': 'lm_amin_autoclose', 'safir-writer': 'lm_safir_wr_list', 'my-tasks': 'lm_my_tasks_get', invest: 'lm_invest_lead', location: 'lm_loc_setting', mail: 'lm_admin_mail',
  'nick-search': 'lm_circle_mates', nicks: 'lm_circle_meta', 'nikah-open': 'lm_admin_nikah_act', 'nikah-mh': 'lm_mh_nikah', 'nikah-share': 'lm_nikah_share_join',
  'nikah-wali-link': 'lm_nikah_wali_claim', nikah: 'lm_nikah_withdraw', 'open-circles': 'lm_admin_dua', plans: 'lm_plans_feed', posters: 'lm_admin_posters',
  posts: 'lm_post_push', 'profile-path': 'lm_ask_push', push: 'lm_push_mark', 'push-heal': 'lm_push_drop', 'ref-links': 'lm_ref_name', sadaqa: 'lm_admin_charity_del',
  'sisters-circles': 'lm_admin_teacher_set', startup: 'lm_su_pulse_set', stories: 'lm_story_admin_delete', study: 'lm_st_quiz_ans',
  'svc-stats': 'lm_admin_services', 'svc-reviews': 'lm_svc_stats', 'umrah-open': 'lm_umrah_push', usage: 'lm_admin_section', 'visits-clean': 'lm_admin_other',
  feedback: 'lm_fb_send', 'feedback-seen': 'lm_fb_marks', 'feedback-work': 'lm_fb_work', 'feedback-live': 'lm_fb_live', learn: 'lm_learn_for', 'blog-approve': 'lm_blog_admin', 'author-voice': 'lm_bq_public', billing: 'lm_ai_cost_add', amin: 'lm_amin_state', khazin: 'lm_khazin_state', 'hakim-claude': 'lm_hakim_errs',
  // 08.12 (утренний разбор): Штаб → Аналитика и Пользователи, пауза помощников.
  'hq-users': 'lm_hq_users', 'hq-users-more': 'lm_hq_people', 'team-pause': 'lm_admin_agent_pauses',
  // 08.12: all project finance of Хазин (khazin-all.sql) and the model per task of the assistants (model-routing.sql).
  'khazin-all': 'lm_kz_fin', 'model-routing': 'lm_admin_models',
  // 09.12: shares of the budget per assistant (Хазин, kz-budget.sql).
  'kz-budget': 'lm_kz_bud_state',
  // 31.12: a new paid service goes to Хазин by itself (src/kzservices.js → lm_kz_svc_sync).
  'kz-services': 'lm_kz_svc_sync',
  // 08.12: команда (доверие, навыки, связи, польза) и «После Рашида».
  'team-boost': 'lm_team_use', 'khabar-rashid': 'lm_khabar_rv', safir: 'lm_safir_state',
  // 07.12 (Хаким учится): the SQL files he did not know yet.
  bashir: 'lm_bashir_state', rashid: 'lm_rashid_state', muhtasib: 'lm_mh_state', consent: 'lm_consent_set', 'crypto-pay': 'lm_crypto_prepare', 'crypto-more': 'lm_crypto_prepare_ref',
  // 09.12: аудит безопасности (лимиты и «Безопасность» Хакима).
  'rate-guard': 'lm_rate_srv', 'security-watch': 'lm_admin_security',
  'crypto-monthly': 'lm_crypto_sub_new', khabar: 'lm_khabar_state', 'news-public': 'lm_news_public', team: 'lm_team_list', 'user-posts': 'lm_upost_feed',
  // 28.12: фото и видео кругов, новые комментарии, «Стратегия» Штаба, отчёт о Юсуфе и Марьям.
  'circle-photo': 'lm_circle_pics', 'circle-video': 'lm_room_video_set', 'comments-new': 'lm_cm_new', strategy: 'lm_strategy_get', 'assistants-report': 'lm_ar_note', mentor: 'lm_admin_mt',
  // 01.01: «Работа» пишет утром в «Круг → Чаты».
  'jobs-chat': 'lm_job_chat',
  'jobs-agent': 'lm_ja', 'jobs-group': 'lm_jobs_group', 'jobs-circle': 'lm_jobs_circle', 'teachers-desk': 'lm_mh_fresh',
  // 29.12: кто пишет посты в круге.
  'post-writers': 'lm_post_writers',
};
// SQL files that only change tables or replace functions of other files: nothing to check by name.
const SQL_NO_FN = ['tibb', 'business', 'jobs', 'visits-pack', 'team-structure', 'blog-visits', 'visits-svc', 'visits-touch', 'post-views', 'usage-real', 'bot-guard', 'chat-reads', 'claim-fix', 'course-plan', 'nikah-country', 'nikah-name', 'schema', 'signups', 'umrah-group', 'reactions8', 'stories-video', 'anon-lockdown', 'team-owner-call-2', 'channel-owners', 'team-svc-settings', 'safir-groups-ru', 'dm-two-only', 'safir-places', 'safir-threads', 'feedback-seen-fix', 'backup-no-cycle'];

/** Checks that are not a service page. */
export const CHECKS = {
  site: { name: 'Сайт living-muslim.app', who: 'все, кто открывает сайт и сервисы', todo: 'Vercel → Deployments: последняя выкладка, ошибки сборки; при поломке вернуть прошлую выкладку.' },
  app: { name: 'Приложение /app', who: 'все, кто открывает приложение', todo: 'Vercel → последняя выкладка; открыть /app/ и консоль браузера.' },
  db: { name: 'База Supabase', who: 'круги, чаты, вход, аналитика, сохранение почты', todo: 'Supabase → Logs; не превышен ли бесплатный лимит; не на паузе ли проект.' },
  auth: { name: 'Вход (Supabase Auth)', who: 'новые люди не могут войти', todo: 'Supabase → Auth → Logs; капча Turnstile; Brevo SMTP.' },
  ai: { name: 'Помощник ИИ (Claude)', who: 'Марьям и Юсуф, книги, фото еды, перевод', todo: 'Ключ ANTHROPIC_API_KEY в Vercel и баланс в Anthropic Console.' },
  api: { name: 'Код помощников на сервере', who: 'Марьям, Юсуф, Хадиджа и чаты Штаба молчат; фото еды, перевод, голосовые', todo: 'Vercel → Logs: ошибка загрузки функции из заметки (часто опечатка в api/ после последней выкладки); вернуть прошлую выкладку или исправить.' },
  mail: { name: 'Письма (Brevo)', who: 'коды входа по почте, письма инвесторам', todo: 'Brevo → Transactional → Logs (что ушло и что нет); план и лимит писем. Ключ в Vercel ограничен правом «Transactional email», поэтому /v3/account даёт 403 — это норма.' },
  mail_codes: { name: 'Письма с кодом входа', who: 'люди, которые входят по почте', todo: 'Штаб → Аналитика → «Письма с кодом»; Brevo → Transactional → Logs (причина отказа); Supabase → Auth → Logs; лимит 300 писем в день общий с Огледко и Veksa.' },
  owner_push: { name: 'Пуши команды тебе', who: 'срочное и сводки Хадиджи, ответы на задачи', todo: 'Открой Штаб на своём телефоне и нажми «Включить пуши здесь» (на iPhone — из установленного приложения).' },
  push: { name: 'Пуш-уведомления', who: 'напоминания о намазе и сообщения кругов', todo: 'VAPID-ключи в Vercel.' },
  tg: { name: 'Telegram-бот заявок', who: 'заявки инвесторов и пуши Хакима в Telegram', todo: 'Токен TG_BOT_TOKEN в Vercel; бот не удалён в @BotFather.' },
  maps: { name: 'Google Карты', who: '«Мечети рядом», карта во «Время намаза», выбор места', todo: 'Google Cloud → ключ VITE_GMAPS_KEY: включён ли Places API (New), не исчерпана ли квота, есть ли living-muslim.app в разрешённых сайтах.' },
  captcha: { name: 'Защита форм (Turnstile)', who: 'формы почты и заявок инвесторов', todo: 'Cloudflare → Turnstile: ключ TURNSTILE_SECRET в Vercel совпадает с виджетом.' },
  posthog: { name: 'PostHog (что делают в приложении)', who: 'недельный разбор «где теряем людей» в сводке Хакима', todo: 'PostHog → Settings → Personal API keys: ключ с правом Query: Read должен быть в Vercel как POSTHOG_PERSONAL_API_KEY; код на сайте — public/ga.js (грузится только после «Принять» cookies).' },
  ga: { name: 'Google Analytics', who: 'недельная сводка GA и утренний отчёт', todo: 'Google Cloud: доступ ga-reader к GA4 «Living Muslim»; Vercel OIDC включён. GA считает только тех, кто нажал «Принять» в плашке cookies, поэтому людей там меньше, чем в нашем счётчике.' },
  yt: { name: 'Видео YouTube', who: 'видео в курсах и прямые трансляции (api/yt.js)', todo: 'api/yt.js читает страницы YouTube без ключа: если YouTube поменял страницу, поправить разбор ytInitialData.' },
  sitemap: { name: 'Карты сайта (sitemap.xml)', who: 'Google, Bing и Яндекс узнают новые страницы; ChatGPT ищет через Bing', todo: 'Открыть /sitemap.xml и /news-sitemap.xml: должны отдавать 200 без редиректа и начинаться с <urlset. Страницы из карты не должны иметь noindex (по одной из каждой группы за раз): если есть, убрать страницу из карты (scripts/blog.mjs) или снять noindex (api/_svc.js). Собираются в scripts/blog.mjs при сборке и в api/hit.js?news=sitemap.' },
  deploy: { name: 'Выкладка на сайт', who: 'новое, что смёржено, но не выложено', todo: 'Vercel → Deployments: собралась ли последняя выкладка из main; при ошибке сборки смотреть Build Logs.' },
  domain: { name: 'Домен и сертификат', who: 'весь сайт, если домен или сертификат истечёт', todo: 'Vercel → Domains: продление living-muslim.app (оплачен до 02.12.2027) и сертификат (Vercel продлевает сам).' },
  dns: { name: 'Почтовые записи домена', who: 'письма с hello@ попадут в спам или не дойдут; почта Zoho', todo: 'Vercel → Domains → DNS: MX Zoho, SPF (zohomail.eu + spf.brevo.com), DKIM brevo1/zmail, DMARC.' },
  ai_money: { name: 'Деньги на счёте Claude', who: 'Марьям, Юсуф, Хаким, книги, фото еды, перевод: все ИИ молчат', todo: 'Пополнить баланс на console.anthropic.com → Billing, потом в «Оплатах» нажать «Я пополнил».' },
  errors: { name: 'Ошибки у людей', who: 'люди видят сломанный экран', todo: 'Открыть отчёт, повторить на таком же браузере.' },
  sql: { name: 'SQL в базе', who: 'функции, для которых не запущен SQL', todo: 'Запустить нужный файл из supabase/ в SQL Editor.' },
  // 09.12.2026 (аудит безопасности): api/_security.js → secRound.
  'sec:flood': { name: 'Всплеск запросов (роботы)', who: 'помощник, перевод и записи без входа: робот выбирает лимиты', todo: 'Хаким → Безопасность: заблокировать адрес или «Режим атаки» на час.' },
  'sec:signups': { name: 'Много новых входов', who: 'похоже на роботов-регистраторов', todo: 'Хаким → Безопасность → «Режим атаки»; Штаб → Пользователи.' },
  'sec:db': { name: 'Место в базе', who: 'при 8 ГБ (тариф Pro) база перестаёт сохранять у всех', todo: 'Supabase → Database → размер таблиц.' },
  'sec:ai': { name: 'Попытка обойти лимит помощника', who: 'расход на ИИ', todo: 'Хаким → Безопасность.' },
  'sec:aivisits': { name: 'Роботы ИИ заходят реже', who: 'ChatGPT, Claude и другие реже читают сайт и могут реже советовать нас', todo: 'Claude в ближайшем разборе найдёт причину.' },
  'sec:aibots': { name: 'Роботы ИИ закрыты', who: 'ChatGPT, Claude и другие не читают сайт и не советуют нас', todo: 'Vercel → Firewall: «AI Bots» = «Allow».' },
};
const CRITICAL = new Set(['site', 'app', 'db', 'auth']);
// Хадиджа sends these as «безопасность» (07.12): the robot shield, the domain and its certificate, the mail records.
const SECURITY = new Set(['captcha', 'domain', 'dns']);
const SLOW_MS = 3000;
// Outside services: their speed is not a problem of the site.
const NOT_SPEED = new Set(['ai', 'api', 'mail', 'tg', 'maps', 'captcha', 'ga', 'posthog', 'yt', 'deploy', 'domain', 'dns', 'owner_push']);

// ===== small helpers =====

async function rpc(fn, args, token) {
  if (token === SVC) return svcRpc(fn, args); // «Связи»: the server answers a task as the owner (api/_svc_owner.js)
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function amsterdam(at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute, dow: p.weekday };
}
const hm = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const minsSince = (iso) => Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));

/** Open a URL and time it. ok: status 2xx/3xx and, if given, the text contains expect. */
async function probe(url, { expect, headers, timeout = 12000 } = {}) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'LivingMuslim-Hakim/1.0 (health check)', ...(headers || {}) }, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
    const body = expect ? await r.text() : '';
    const ms = Date.now() - t0;
    if (!r.ok) return { ok: false, ms, note: `ответ ${r.status}` };
    if (expect && !body.includes(expect)) return { ok: false, ms, note: 'страница открылась, но пустая или чужая' };
    return { ok: true, ms, note: ms > SLOW_MS ? 'медленно' : '' };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, note: e?.name === 'TimeoutError' ? `не ответил за ${Math.round(timeout / 1000)} с` : `не открылся: ${String(e?.message || e).slice(0, 80)}` };
  }
}

// ===== checks =====

async function checkMail() {
  // The Vercel key is restricted in Brevo to the "Transactional email" scope (safer), so /v3/account answers 403
  // for it. Check the key with a transactional endpoint instead; 401 = key refused, 403 = scope only (still sends).
  const key = process.env.BREVO_API_KEY;
  if (!key) return { ok: true, ms: 0, note: 'ключ Brevo не задан в этой выкладке' };
  const t0 = Date.now();
  const h = { headers: { 'api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(10000) };
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1', h);
    const ms = Date.now() - t0;
    if (r.status === 401) return { ok: false, ms, note: 'Brevo не принял ключ (401): ключ отозван или заменён' };
    if (r.ok) {
      const j = await r.json().catch(() => ({}));
      const sent = Number(j.requests) || 0, bad = (Number(j.hardBounces) || 0) + (Number(j.blocked) || 0) + (Number(j.invalid) || 0);
      if (sent >= 5 && bad / sent > 0.5) return { ok: false, ms, note: `за сутки ${sent} писем, не дошло ${bad}` };
      return { ok: true, ms, note: `за сутки писем: ${sent}${bad ? `, не дошло ${bad}` : ''}` };
    }
    // other scope limits: try the account (plan and credits) only as a bonus
    const a = await fetch('https://api.brevo.com/v3/account', h).catch(() => null);
    if (a?.ok) {
      const j = await a.json().catch(() => ({}));
      const plan = (j.plan || []).find((p) => p.creditsType === 'sendLimit') || (j.plan || [])[0];
      const left = typeof plan?.credits === 'number' ? plan.credits : null;
      if (left !== null && left <= 0) return { ok: false, ms, note: 'лимит писем исчерпан' };
      return { ok: true, ms, note: left !== null ? `осталось писем: ${left}` : '' };
    }
    if (r.status === 403 || a?.status === 403) return { ok: true, ms, note: 'ключ рабочий (права только на отправку)' };
    return { ok: false, ms, note: `Brevo ответил ${r.status}` };
  } catch (e) { return { ok: false, ms: Date.now() - t0, note: `Brevo не ответил: ${String(e?.message || e).slice(0, 60)}` }; }
}

async function checkAi() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { ok: false, ms: 0, note: 'ключ ANTHROPIC_API_KEY не задан' };
  const t0 = Date.now();
  try {
    // The list of models costs nothing and proves the key and the service work.
    const r = await fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, signal: AbortSignal.timeout(10000) });
    const ms = Date.now() - t0;
    return r.ok ? { ok: true, ms, note: '' } : { ok: false, ms, note: r.status === 401 ? 'ключ не принят' : `Claude ответил ${r.status}` };
  } catch (e) { return { ok: false, ms: Date.now() - t0, note: `Claude не ответил: ${String(e?.message || e).slice(0, 60)}` }; }
}

// 25–26.12.2026: a typo in api/_tools.js kept /api/ask from loading for 9 hours, and checkAi was green, because it asks
// Claude and not our own function. A GET is free: a living function answers 405 at once, a broken one answers 5xx.
const API_FNS = ['ask', 'food-photo', 'remember', 'transcribe', 'translate', 'khutba', 'circle-ai'];
async function checkApi() {
  const t0 = Date.now();
  const bad = (await Promise.all(API_FNS.map(async (f) => {
    try {
      const r = await fetch(`${SITE}/api/${f}`, { headers: { 'user-agent': 'LivingMuslim-Hakim/1.0 (health check)' }, signal: AbortSignal.timeout(12000) });
      return r.status >= 500 || r.status === 404 ? `/api/${f}: ответ ${r.status}` : '';
    } catch (e) { return `/api/${f}: ${e?.name === 'TimeoutError' ? 'не ответил за 12 с' : 'не открылся'}`; }
  }))).filter(Boolean);
  return { ok: !bad.length, ms: Date.now() - t0, note: bad.join(', ') };
}

// Rules for every check below, so Hakim never cries wolf:
// - ok:false only when the service itself is broken or refuses our key (401/invalid key/not found);
// - a key that works but has fewer rights than a question needs is NOT a failure (Brevo's send-only key taught us);
// - a key that is not set is ok with a note «не подключено»; an alarm is raised only after two failed rounds in a row.
const timed = async (fn) => { const t0 = Date.now(); try { const r = await fn(); return { ms: Date.now() - t0, ...r }; } catch (e) { return { ok: false, ms: Date.now() - t0, note: e?.name === 'TimeoutError' ? 'не ответил за 10 с' : `не ответил: ${String(e?.message || e).slice(0, 60)}` }; } };
const T10 = () => AbortSignal.timeout(10000);

const checkTg = () => timed(async () => {
  const tok = process.env.TG_BOT_TOKEN;
  if (!tok) return { ok: true, note: 'не подключено' };
  const r = await fetch(`https://api.telegram.org/bot${tok}/getMe`, { signal: T10() });
  if (r.status === 401 || r.status === 404) return { ok: false, note: 'Telegram не принял токен бота (бот удалён или токен заменён)' };
  if (!r.ok) return { ok: r.status === 429, note: `Telegram ответил ${r.status}` };
  const j = await r.json().catch(() => ({}));
  return { ok: true, note: j?.result?.username ? `@${j.result.username}` : '' };
});

const checkMaps = () => timed(async () => {
  const key = process.env.VITE_GMAPS_KEY;
  if (!key) return { ok: true, note: 'не подключено' };
  // Text Search asking for place ids only (free tier), the way «Мечети рядом» uses Places (New); the key allows our site only.
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', signal: T10(),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id', Referer: `${SITE}/app/` },
    body: JSON.stringify({ textQuery: 'mosque Amsterdam', pageSize: 1 }),
  });
  if (r.ok) return { ok: true, note: '' };
  const t = (await r.text().catch(() => '')).slice(0, 400);
  if (/REFERRER|referer/i.test(t)) return { ok: true, note: '⚠ ключ разрешён только для сайта, с сервера не проверить' };
  if (r.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(t)) return { ok: false, note: 'исчерпана квота Google Карт' };
  if (/API_KEY_INVALID|expired|not valid/i.test(t)) return { ok: false, note: 'Google не принял ключ Карт' };
  if (/SERVICE_DISABLED|not been used|disabled/i.test(t)) return { ok: false, note: 'в Google Cloud выключен Places API' };
  if (/BILLING/i.test(t)) return { ok: false, note: 'Google Cloud: проблема с оплатой (billing)' };
  return { ok: false, note: `Google Карты ответили ${r.status}` };
});

const checkCaptcha = () => timed(async () => {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return { ok: true, note: 'не подключено' };
  // A made-up token: Cloudflare must answer «invalid-input-response». «invalid-input-secret» means our key is wrong.
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', signal: T10(), body: new URLSearchParams({ secret, response: 'hakim-health-check' }) });
  if (!r.ok) return { ok: false, note: `Cloudflare ответил ${r.status}` };
  const codes = (await r.json().catch(() => ({})))['error-codes'] || [];
  if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) return { ok: false, note: 'Cloudflare не принял ключ TURNSTILE_SECRET: формы откажут людям' };
  return { ok: true, note: '' };
});

const checkGa = (oidc) => timed(async () => {
  if (!oidc) return { ok: true, note: 'нет OIDC-токена в этом запуске' };
  const tok = await googleToken(oidc);
  const rep = await gaReport(tok, { dateRanges: [{ startDate: 'yesterday', endDate: 'yesterday' }, { startDate: '7daysAgo', endDate: 'yesterday' }], metrics: [{ name: 'activeUsers' }] });
  const by = {};
  for (const r of rep.rows || []) by[r.dimensionValues?.[0]?.value || 'date_range_0'] = Number(r.metricValues?.[0]?.value || 0);
  const y = by.date_range_0 || 0, w = by.date_range_1 || 0;
  // Few people accept cookies, so a quiet day can be 0: only 0 for the whole week is a sign the tag is broken.
  if (w === 0) return { ok: false, note: 'в GA 0 человек за 7 дней: метка на сайте могла сломаться' };
  return { ok: true, note: `вчера ${y}, за 7 дней ${w} чел. (согласились на cookies)` };
});

// Videos of courses and live streams come through our own /api/yt (it reads YouTube pages, no Google key;
// YT_SEARCH_KEY is only the owner's password for the curation search). So check that /api/yt still reads a video.
const checkYt = () => timed(async () => {
  const r = await fetch(`${SITE}/api/yt?v=jNQXAC9IVRw`, { headers: { 'user-agent': 'LivingMuslim-Hakim/1.0 (health check)' }, signal: T10() });
  if (r.ok) return { ok: true, note: '' };
  const t = (await r.text().catch(() => '')).slice(0, 80);
  return { ok: false, note: `не читает видео с YouTube (${r.status}${t ? `: ${t}` : ''})` };
});

/** The two sitemaps (task of Рашид 10.12.2026): 200, no redirect, a real <urlset>. Bing/ChatGPT read the site through them. */
/** Task of Рашид 21.12.2026 (nmxwfkafc8qa): a page in sitemap.xml must not say noindex (meta robots or X-Robots-Tag).
 *  noindex is set per page template (api/_svc.js L.noindex) or per generated city, so one address of each group
 *  (first two path parts) is enough; within a group the address rotates every run, so all 1 500+ are seen over days. */
async function sitemapNoindex(xml) {
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()).filter((u) => u.startsWith(SITE) || u.startsWith('https://living-muslim.app'));
  const groups = new Map();
  for (const u of locs) { const path = u.replace(/^https:\/\/[^/]+/, ''); const g = path.split('/').slice(0, 3).join('/'); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(path); }
  const run = Math.floor(Date.now() / 900000);
  const pick = [...groups.values()].slice(0, 40).map((a) => a[run % a.length]);
  const hit = [];
  await Promise.all(pick.map(async (path) => {
    const r = await fetch(`${SITE}${path}`, { headers: { 'user-agent': 'LivingMuslim-Hakim/1.0 (health check)' }, signal: T10() }).catch(() => null);
    if (!r || !r.ok) return;
    const head = (await r.text().catch(() => '')).slice(0, 6000);
    if (/noindex/i.test(r.headers.get('x-robots-tag') || '') || /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(head)) hit.push(path);
  }));
  return { n: pick.length, hit: hit.slice(0, 5) };
}

const checkSitemap = () => timed(async () => {
  const bad = [];
  let noidx = null;
  for (const p of ['/sitemap.xml', '/news-sitemap.xml']) {
    const r = await fetch(`${SITE}${p}`, { redirect: 'manual', headers: { 'user-agent': 'LivingMuslim-Hakim/1.0 (health check)' }, signal: T10() });
    if (r.status >= 300 && r.status < 400) { bad.push(`${p} редирект ${r.status} → ${r.headers.get('location') || '?'}`); continue; }
    if (!r.ok) { bad.push(`${p} ответ ${r.status}`); continue; }
    const full = await r.text().catch(() => '');
    const t = full.slice(0, 400);
    if (!/<urlset/.test(t)) { bad.push(`${p} не карта сайта (${t.replace(/\s+/g, ' ').slice(0, 40)})`); continue; }
    if (p === '/sitemap.xml') noidx = await sitemapNoindex(full).catch(() => null);
  }
  if (noidx?.hit?.length) bad.push(`в карте есть страницы с noindex: ${noidx.hit.join(', ')}`);
  const seen = noidx ? `, noindex нет (${noidx.n} адресов проверено)` : '';
  return bad.length ? { ok: false, note: bad.join('; ').slice(0, 600) } : { ok: true, note: `обе карты 200, без редиректа${seen}` };
});

/** Is what is merged into main live? The running deployment knows its own commit. */
const checkDeploy = () => timed(async () => {
  const live = process.env.VERCEL_GIT_COMMIT_SHA || '';
  if (!live) return { ok: true, note: 'выкладка не из GitHub, сравнить не с чем' };
  const r = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'LivingMuslim-Hakim' }, signal: T10() });
  if (!r.ok) return { ok: true, note: `GitHub ответил ${r.status}, сравню позже` };
  const c = await r.json();
  if (c.sha === live) return { ok: true, note: `на сайте последнее (${live.slice(0, 7)})` };
  const ago = Math.round((Date.now() - Date.parse(c.commit?.committer?.date || c.commit?.author?.date)) / 60000);
  // A fresh merge is being built right now: give it 30 minutes.
  if (ago < 30) return { ok: true, note: `собирается новое (${c.sha.slice(0, 7)})` };
  // Only blog drafts since the live commit (blog/*): they go out with the blog rebuild at 07:49 (api/_blog.js),
  // not a failed deploy (07.12: 10 false yellow checks a night for a draft of tomorrow's article).
  const cmp = await fetch(`https://api.github.com/repos/${REPO}/compare/${live}...${c.sha}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'LivingMuslim-Hakim' }, signal: T10() }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const files = (cmp?.files || []).map((f) => f.filename);
  if (cmp?.status === 'ahead' && files.length && files.length < 300 && files.every((f) => f.startsWith('blog/'))) return { ok: true, note: `в main только статьи блога (${c.sha.slice(0, 7)}), выйдут с пересборкой в 07:49` };
  return { ok: false, note: `в main ${c.sha.slice(0, 7)} уже ${ago} мин, а на сайте ${live.slice(0, 7)}: выкладка не прошла` };
});

function certDays(host) {
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host, port: 443, servername: host, timeout: 10000 }, () => {
      const c = s.getPeerCertificate(); s.end();
      resolve(Math.floor((Date.parse(c.valid_to) - Date.now()) / 86400000));
    });
    s.on('error', reject); s.on('timeout', () => { s.destroy(); reject(new Error('timeout')); });
  });
}
const DOMAIN = 'living-muslim.app';
const checkDomain = () => timed(async () => {
  const [cert, rd] = await Promise.all([
    certDays(DOMAIN).catch(() => null),
    fetch(`https://pubapi.registry.google/rdap/domain/${DOMAIN}`, { headers: { accept: 'application/rdap+json' }, signal: T10() }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  const exp = rd?.events?.find((e) => e.eventAction === 'expiration')?.eventDate;
  const dom = exp ? Math.floor((Date.parse(exp) - Date.now()) / 86400000) : null;
  const parts = [dom !== null ? `домен ещё ${dom} дн.` : 'срок домена не узнал', cert !== null ? `сертификат ${cert} дн.` : 'сертификат не прочитал'];
  // Vercel renews certificates ~30 days ahead; under 10 days means renewal failed. The domain: warn a month ahead.
  if ((cert !== null && cert < 10) || (dom !== null && dom < 30)) return { ok: false, note: parts.join(', ') };
  return { ok: true, note: parts.join(', ') };
});

const dnsq = async (name, type) => {
  const r = await fetch(`https://dns.google/resolve?name=${name}&type=${type}`, { headers: { accept: 'application/dns-json' }, signal: T10() });
  if (!r.ok) throw new Error(`dns ${r.status}`);
  return ((await r.json()).Answer || []).map((a) => String(a.data || ''));
};
const checkDns = () => timed(async () => {
  const [mx, txt, dmarc, b1, b2, z] = await Promise.all([
    dnsq(DOMAIN, 'MX'), dnsq(DOMAIN, 'TXT'), dnsq(`_dmarc.${DOMAIN}`, 'TXT'),
    dnsq(`brevo1._domainkey.${DOMAIN}`, 'CNAME'), dnsq(`brevo2._domainkey.${DOMAIN}`, 'CNAME'), dnsq(`zmail._domainkey.${DOMAIN}`, 'TXT'),
  ]);
  const miss = [];
  if (!mx.some((x) => /zoho/i.test(x))) miss.push('MX Zoho');
  const spf = txt.find((t) => t.includes('v=spf1')) || '';
  if (!spf.includes('spf.brevo.com')) miss.push('SPF Brevo');
  if (!spf.includes('zoho')) miss.push('SPF Zoho');
  if (!dmarc.some((t) => t.includes('v=DMARC1'))) miss.push('DMARC');
  if (!b1.length || !b2.length) miss.push('DKIM Brevo');
  if (!z.length) miss.push('DKIM Zoho');
  return miss.length ? { ok: false, note: `нет записей: ${miss.join(', ')}` } : { ok: true, note: 'MX, SPF, DKIM, DMARC на месте' };
});

/** Do the team's pushes reach the owner (08.12.2026)? A living subscription of his phone linked in «Штаб». */
async function checkOwnerPush(secret) {
  const t = await rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);
  if (!t) return { k: 'owner_push', ok: true, ms: 0, note: 'не удалось проверить' };
  const n = (t.subs || []).length;
  const tg = Boolean(process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID);
  return n ? { k: 'owner_push', ok: true, ms: 0, note: `телефонов: ${n}` }
    : { k: 'owner_push', ok: false, ms: 0, note: `ни один твой телефон не подписан, пуши Хадиджи не доходят${tg ? ' (копии идут в Telegram)' : ''}: открой Штаб на телефоне → «Включить пуши здесь»` };
}

/** All checks of one round: [{k, ok, ms, note}]. Service pages are 'pg:<k>'. */
export async function runChecks(secret, oidc) {
  const pages = SERVICES.filter((s) => s.path && s.k !== 'landing' && s.k !== 'app');
  const EXTRA = [['api', checkApi], ['tg', checkTg], ['maps', checkMaps], ['captcha', checkCaptcha], ['ga', () => checkGa(oidc)], ['posthog', () => timed(phCheck)], ['yt', checkYt], ['sitemap', checkSitemap], ['deploy', checkDeploy], ['domain', checkDomain], ['dns', checkDns]];
  const extraP = Promise.all(EXTRA.map(([, f]) => f()));
  const [site, app, auth, ai, mail, ...pg] = await Promise.all([
    probe(`${SITE}/`, { expect: 'Living Muslim' }),
    probe(`${SITE}/app/`, { expect: '<div id="root"' }),
    probe(`${SB}/auth/v1/health`, { headers: { apikey: KEY } }),
    checkAi(),
    checkMail(),
    ...pages.map((s) => probe(`${SITE}${s.path}`, { expect: s.expect })),
  ]);
  const extra = await extraP;
  const t0 = Date.now();
  let db;
  try { await rpc('lm_hakim_has_report', { p_secret: secret, p_day: '2000-01-01', p_kind: 'ping' }); db = { ok: true, ms: Date.now() - t0, note: '' }; } catch (e) { db = { ok: false, ms: Date.now() - t0, note: String(e?.message || e).slice(0, 100) }; }
  const pick = (k, r) => ({ k, ok: r.ok, ms: r.ms || 0, note: r.note || '' });
  const vapid = Boolean(process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE);
  return [pick('site', site), pick('app', app), pick('db', db), pick('auth', auth), pick('ai', ai), pick('mail', mail),
    { k: 'push', ok: vapid, ms: 0, note: vapid ? '' : 'VAPID-ключи не заданы' }, await checkOwnerPush(secret), ...EXTRA.map(([k], i) => pick(k, extra[i])), ...pages.map((s, i) => pick(`pg:${s.k}`, pg[i]))];
}

export function checkName(k) {
  if (k.startsWith('slow:')) return checkName(k.slice(5));
  if (k.startsWith('pg:')) { const s = SERVICES.find((x) => x.k === k.slice(3)); return `Страница «${s?.name || k.slice(3)}» (${s?.path || ''})`; }
  return CHECKS[k]?.name || k;
}

/** What Hakim tells the owner about a broken check. */
function incidentInfo(k, row, extra = {}) {
  const base = k.startsWith('slow:') ? k.slice(5) : k;
  const c = CHECKS[base];
  const s = base.startsWith('pg:') ? SERVICES.find((x) => x.k === base.slice(3)) : null;
  const { title, ...rest } = extra;
  return {
    what: checkName(base),
    who: c?.who || (s ? `люди на странице ${s.path}` : ''),
    checked: row ? `${row.note || 'не работает'} (${row.ms} мс)` : '',
    tech: s?.note || '',
    todo: c?.todo || (s ? `Открыть ${SITE}${s.path}, посмотреть Vercel → Logs для api/hit.js.` : ''),
    ...rest,
  };
}

// ===== notifications =====

/**
 * Every assistant's push to the owner. Since 07.12.2026 it goes through Хадиджа (api/_khadija.js): the urgent ones at
 * once, signed «Хадиджа · срочно · от …», the rest wait for her digest at 08:00 / 20:00. Pass `kind` (see KINDS there)
 * and `agent`; without them she guesses from the title.
 */
export async function notify(secret, title, body, opts = {}) {
  const t = await rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);
  if (!t) return 0;
  return khRoute(secret, t, title, body, opts);
}

/** A phone the push service calls gone (404/410): logged and deleted (supabase/push-heal.sql); before that SQL, only deleted. */
export async function dropSub(secret, endpoint, code, via) {
  await rpc('lm_push_drop', { p_secret: secret, p_endpoint: endpoint, p_code: code, p_via: via })
    .catch(() => rpc('lm_push_delete', { p_endpoint: endpoint }).catch(() => {}));
}

/** A push straight to the owner's phones (and Telegram if Хаким's switch is on). Хадиджа decides when to call it. */
export async function pushNow(secret, t, title, body, { night = false, url = '/app/?go=hakim' } = {}) {
  if (!t) t = await rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);
  if (!t) return 0;
  const S = t.settings || {};
  const a = amsterdam();
  const isNight = a.hh >= 23 || a.hh < 6;
  // At night only what may wake the owner (site, app, base, sign-in), while that switch is on.
  if (isNight && S.night !== false && !night) return 0;
  let sent = 0;
  if (process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE) {
    webpush.setVapidDetails(SITE, process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
    for (const s of t.subs || []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body: String(body).slice(0, 180), tag: `hakim-${Date.now() % 100000}`, url }), { TTL: 6 * 3600, urgency: 'high' });
        sent++;
      } catch (e) {
        // A gone phone (404/410): drop it now, so «Штаб» shows «Включить пуши здесь» (08.12.2026: since 07.12 every push
        // of Хадиджа went to a dead subscription and nobody knew). Other errors go to the log.
        if (e?.statusCode === 404 || e?.statusCode === 410) await dropSub(secret, s.endpoint, e.statusCode, 'owner');
        else console.error('owner push', e?.statusCode || '', String(e?.message || e).slice(0, 120));
      }
    }
  }
  // No phone got it: a copy goes to Telegram (when the bot is set), even with the Telegram switch off.
  if ((S.tg || !sent) && process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID) {
    const chats = String(process.env.TG_CHAT_ID).split(',').map((x) => x.trim()).filter(Boolean);
    const ok = await Promise.all(chats.map((chat_id) => fetch(`https://api.telegram.org/bot${process.env.TG_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id, text: `${title}\n${body}`, disable_web_page_preview: true }),
    }).then((r) => r.ok).catch(() => false)));
    sent += ok.filter(Boolean).length;
  }
  return sent;
}

// ===== one round =====

/** Run the checks, save them, open and close incidents, send urgent pushes. */
export async function hakimRound(secret, oidc) {
  const rows = await runChecks(secret, oidc);
  const fns = [...new Set(Object.values(SQL_FNS))];
  const st = await rpc('lm_hakim_save_checks', { p_secret: secret, p_rows: rows, p_fns: fns });
  if (!st) return 'no secret';
  const S = st.settings || {};
  const has = new Set(st.has || []);
  const prev = st.prev || {};
  const open = new Map((st.open || []).map((i) => [i.k, i]));
  const out = [];
  const inc = (op, k, title = '', level = '', info = null) => rpc('lm_hakim_incident', { p_secret: secret, p_op: op, p_k: k, p_title: title, p_level: level, p_info: info });

  // «Хаким учится» (07.12): the owner's rules (and Claude's he accepted) can silence or soften an alarm. A silenced
  // alarm stays in the history with level 'quiet' and info.rule, so the owner sees «промолчал по правилу» and the
  // rule's count; a softened one is yellow without an urgent push. Never for a check the rule does not name.
  const rules = activeRules(S);
  const raise = async (k, level0, row, extra = {}) => {
    // Red only after two failed rounds in a row: one blip of the network is no reason to wake anyone.
    if (row && !k.startsWith('slow:') && prev[k] !== false && !open.has(k)) return;
    const title = extra.title || `${checkName(k)}: ${row?.note || 'не работает'}`;
    const info = incidentInfo(k, row, extra);
    let level = level0;
    // The site, the app, the database and sign-in going down always alarm: no rule touches them (their slowness may).
    const rule = CRITICAL.has(k) ? null : ruleFor(rules, k, `${title} ${info.sample || ''} ${info.checked || ''}`);
    if (rule && (rule.do === 'mute' || level0 === 'red')) {
      level = rule.do === 'mute' ? 'quiet' : 'yellow';
      info.rule = { id: rule.id, t: String(rule.t).slice(0, 160), do: rule.do };
    }
    // The alarm is open at another level (a rule was added or switched off since): close it quietly and open anew.
    const was = open.get(k);
    if (was && was.level && was.level !== level) { await inc('close', k); open.delete(k); out.push(`relevel ${k} ${level}`); }
    const r = await inc('open', k, title, level, info);
    if (level === 'red' && r && !r.notified && S.urgent !== false) {
      const sec = SECURITY.has(k) || k.startsWith('sec:');
      const n = await notify(secret, 'Хаким · срочно', `${r.title}${r.opened ? `, уже ${minsSince(r.opened)} мин` : ''}.${extra.say ? ` ${extra.say}` : ''}`, { night: CRITICAL.has(k) || sec, agent: 'hakim', kind: sec ? 'security' : 'break' });
      if (n) await inc('notified', k);
    }
    out.push(`open ${k}`);
  };
  const settle = async (k) => {
    const was = open.get(k);
    if (!was) return;
    const c = await inc('close', k);
    if (c && was.notified && S.urgent !== false) {
      await notify(secret, 'Хаким', `Починилось в ${hm(new Date())}: ${c.title}. Не работало ${minsSince(c.opened)} мин.`, { agent: 'hakim', kind: 'fixed', night: CRITICAL.has(k) || SECURITY.has(k) || k.startsWith('sec:') });
      await inc('closed_notified', k);
    }
    // Own area (07.12.2026): a service page works again → Рашид checks that Google still sees it.
    if (k.startsWith('pg:') && was.level !== 'quiet') {
      const s = SERVICES.find((x) => x.k === k.slice(3));
      if (s?.path) {
        const url = `https://living-muslim.app${s.path}`;
        await teamTaskAdd(secret, { to: 'rashid', url, from: 'hakim:auto', t: `Страница «${s.name || s.k}» (${s.path}) снова работает после сбоя. Проверь, что Google её видит, и при надобности отправь на переобход.`, why: `Не работала ${minsSince(c?.opened || was.opened)} мин, Хаким починил или она поднялась сама.` }).catch(() => {});
        out.push(`task rashid ${k}`);
      }
    }
    out.push(`close ${k}`);
  };

  for (const row of rows) {
    const red = CRITICAL.has(row.k) || row.k === 'mail' || row.k === 'captcha' || row.k === 'domain' || row.k.startsWith('pg:');
    if (!row.ok) await raise(row.k, red ? 'red' : 'yellow', row);
    else await settle(row.k);
    if (row.ok && row.ms > SLOW_MS && !NOT_SPEED.has(row.k)) await raise(`slow:${row.k}`, 'yellow', row, { title: `${checkName(row.k)}: медленно (${(row.ms / 1000).toFixed(1)} с)` });
    else if (row.ok) await settle(`slow:${row.k}`);
  }
  // «Письма с кодом» (28.12.2026, api/_mailwatch.js): urgent only when it is broken for everybody; one lost letter waits in «Нужно от тебя».
  const mw = await mailHealth(secret);
  if (mw?.t) await raise('mail_codes', 'red', null, { title: mw.t.title, head: mw.t.title, say: mw.t.p });
  else if (mw) await settle('mail_codes');
  // Many errors in people's browsers within the hour.
  const eh = Number(st.errors_hour || 0);
  const top = (st.errors_top_hour || [])[0];
  // One phone with a bad connection can log 30 «errors» in a minute (06.12, Spain, Safari): red only when 2+ people
  // have errors; one phone is a yellow «посмотреть».
  const ep = Number(st.errors_people_hour || 0);
  if (eh > 10) await raise('errors', ep >= 2 ? 'red' : 'yellow', null, { title: `${eh} ошибок у людей за час (${ep} чел.)`, sample: top ? `${top.msg} · ${top.path}` : '' });
  else if (eh <= 3) await settle('errors');
  // «Обращения»: the same problem in one section from 3 or more people within 3 hours (supabase/feedback.sql).
  const burst = await rpc('lm_fb_burst', { p_secret: secret }).catch(() => null);
  if (Array.isArray(burst)) {
    const now = new Set(burst.map((b) => `fb:${b.sec}`));
    for (const b of burst) {
      if (open.has(`fb:${b.sec}`)) continue;
      const r = await inc('open', `fb:${b.sec}`, `Жалобы: ${b.n} чел. пишут о проблеме в разделе «${b.sec}» за 3 часа («${b.sample || ''}»)`, 'red', { what: 'Обращения людей', who: `${b.n} человек`, todo: 'Открыть «Для владельца» → «Обращения», нажать «Отчёт для Claude».' });
      // «Связи» (08.12): the same complaint of 3+ people becomes Хаким's own task, so it gets an answer (or goes to Claude).
      if (r && !r.notified) await linkTask(secret, 'fb_hakim', { key: `fb${b.sec}`, t: `${b.n} человек за 3 часа пишут о проблеме в разделе «${b.sec}»: «${String(b.sample || '').slice(0, 200)}». Найди причину по ошибкам и проверкам; если нужен код, передай Claude.`, why: 'Обращения: одна жалоба у 3+ людей.' }).catch(() => false);
      if (r && !r.notified && S.urgent !== false) {
        const n = await notify(secret, 'Хаким · жалобы', `${b.n} чел. за 3 часа: «${b.sample || b.sec}». Смотри «Обращения».`, { agent: 'fb', kind: 'crowd' });
        if (n) await inc('notified', `fb:${b.sec}`);
      }
      out.push(`open fb:${b.sec}`);
    }
    for (const k of open.keys()) if (k.startsWith('fb:') && !now.has(k)) await settle(k);
  }
  // «Застряли» (07.12.2026, supabase/nudges.sql): 3+ people stuck in one section within a week → «улучшить экран» into
  // Хадиджа's digest (not urgent), once a week per section. People themselves get answers through their Юсуф / Марьям.
  const stuck = await rpc('lm_nudge_stuck_due', { p_secret: secret }).catch(() => null);
  if (Array.isArray(stuck)) {
    for (const g of stuck.slice(0, 3)) {
      await notify(secret, 'Обращения · улучшить экран', `${g.n} чел. за неделю застряли в разделе «${g.sec}» («${g.sample || ''}»). Предлагаю сделать это место понятнее; людям можно ответить через их помощников: «Обращения» → «Застряли».`, { agent: 'fb', kind: 'stuck' });
      await rpc('lm_nudge_stuck_told', { p_secret: secret, p_sec: g.sec, p_n: g.n }).catch(() => null);
      out.push(`stuck ${g.sec}`);
    }
  }
  // Claude refused answers for money in the last 20 minutes (api/_aicost.js): every assistant is silent.
  const money = await rpc('lm_hakim_ai_err', { p_secret: secret, p_min: 20 }).catch(() => null);
  if (money && money.n > 0) await raise('ai_money', 'red', null, { title: `Claude не отвечает: мало средств на счёте Anthropic (${money.n} отказ.)`, sample: money.msg || '' });
  else if (money) await settle('ai_money');
  // SQL files whose functions are missing.
  const missing = Object.entries(SQL_FNS).filter(([, fn]) => !has.has(fn)).map(([f]) => `${f}.sql`);
  if (missing.length) await raise('sql', 'yellow', null, { title: `Не запущен SQL: ${missing.join(', ')}`, files: missing });
  else await settle('sql');
  // Безопасность (09.12.2026): robots hitting the limits, bursts of sign-ins, the database filling up.
  await secRound(secret, raise, settle).catch((e) => console.error('secRound', String(e?.message || e).slice(0, 120)));
  // «Работа» (30.12.2026): do the job platforms still answer (api/_jobs.js, four times a day).
  await jobsHealth(raise, settle).catch((e) => console.error('jobsHealth', String(e?.message || e).slice(0, 120)));
  if (new Date().getUTCMinutes() < 10 && new Date().getUTCHours() % 6 === 2) await jaHealth(raise, settle).catch((e) => console.error('jaHealth', String(e?.message || e).slice(0, 120)));
  return out.join(', ') || 'ok';
}

// ===== what changed (GitHub, the repository is public) =====

async function gh(path) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'LivingMuslim-Hakim' }, signal: AbortSignal.timeout(10000) });
  return r.ok ? r.json() : null;
}

/** Commits on main since a time: [{sha, at, msg}] (first line of each message). */
export async function commitsSince(iso) {
  const list = await gh(`commits?sha=main&since=${encodeURIComponent(iso)}&per_page=40`).catch(() => null);
  return (list || []).map((c) => ({ sha: c.sha.slice(0, 7), at: c.commit?.author?.date, msg: String(c.commit?.message || '').split('\n')[0].slice(0, 140) }));
}

/** Pages in vercel.json and SQL files in supabase/ that Hakim does not know yet. */
export async function registryGaps() {
  const [vj, dir] = await Promise.all([
    fetch(`https://raw.githubusercontent.com/${REPO}/main/vercel.json`, { signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    gh('contents/supabase').catch(() => null),
  ]);
  const known = new Set(SERVICES.filter((s) => s.path).map((s) => s.path.split('/')[1] || ''));
  // Not pages: the Zoho sign-in callback of Амин, the YouTube/Instagram sign-in callbacks of Сафир (/safir/yt, /safir/ig), the news sitemap, the page of the links in our letters (/mail, api/_letters.js), the second address of /namaz, the other documents, the server for ChatGPT and Claude (/mcp, api/_mcp.js: it answers only POST), the short link that opens a service (/s/<service>, api/hit.js svc=go).
  ['en', 'circle', 'm', 'course', 'amin', 'safir', 'news-sitemap.xml', 'sitemap-bing.xml', 'how-to-pray', 'mail', 'privacy', 'rules', 'contacts', 'mcp', 's'].forEach((x) => known.add(x));
  const pages = new Set();
  for (const r of vj?.rewrites || []) {
    const seg = String(r.source || '').split('/')[1]?.replace(/[:(].*$/, '') || '';
    if (seg && !known.has(seg)) pages.add(`/${seg}`);
  }
  const files = new Set(Object.keys(SQL_FNS).concat(SQL_NO_FN));
  const sql = (dir || []).map((f) => f.name).filter((n) => n.endsWith('.sql') && !files.has(n.replace(/\.sql$/, '')));
  return { pages: [...pages], sql };
}

// ===== morning summary =====

export const HAKIM_VOICE = `You are Хаким (Hakim), the technical director of Living Muslim, an app and website for Muslims (living-muslim.app). You work only for the owner, Ильгиз (Ilgiz), a brother; speak to him in Russian with «ты», as a calm, competent colleague. You watch traffic, Google Analytics, PostHog (what people do inside the app and where they leave), sign-ins, errors in people's browsers, and whether every service, the database, AI, letters and pushes work. You read code changes. You never change anything yourself (no code, no database, no settings); when something must be fixed you prepare a short report the owner gives to Claude, who builds the app.
Rules:
- Use only the numbers given to you. Never invent numbers, causes or events. If the data does not show something, say so plainly.
- Days in the data are UTC days; «people» = unique devices of the site's own counter (visits), «app» = of them opened the app, «signins» = new accounts, «emails» = emails left on the site, «errors» = errors in browsers, «ai» = questions to the assistant.
- Name pages and services the way the owner knows them (Халяль-сканер /halal, Никах /nikah, приложение /app).
- Short paragraphs of 1–2 sentences for a phone screen, no headings, no tables. Mark 1–2 key things in **bold**.`;

function kpi(data) {
  const d = data.daily || [];
  const y = d[d.length - 2] || {}; const b = d[d.length - 3] || {};
  const week = d.slice(-8, -1);
  const avg = (k) => (week.length ? Math.round(week.reduce((s, x) => s + (x[k] || 0), 0) / week.length) : 0);
  return { day: y.d, people: y.people || 0, peoplePrev: b.people || 0, signins: y.signins || 0, signinsPrev: b.signins || 0, signinsAvg: avg('signins'), errors: y.errors || 0, errorsPrev: b.errors || 0, ai: y.ai || 0, app: y.app || 0, emails: y.emails || 0 };
}

/** Write and save the morning summary for today (Amsterdam), push it. force: the owner pressed «Собрать сводку». */
export async function hakimMorning(secret, client, { force = false } = {}) {
  const a = amsterdam();
  if (!force && (await rpc('lm_hakim_has_report', { p_secret: secret, p_day: a.day, p_kind: 'morning' }))) return 'have';
  const data = await rpc('lm_hakim_data', { p_secret: secret, p_days: 35 });
  if (!data) return 'no secret';
  const since = new Date(Date.now() - 26 * 3600 * 1000).toISOString();
  const [commits, gaps, feedback, blogData, bill] = await Promise.all([commitsSince(since).catch(() => []), registryGaps().catch(() => ({ pages: [], sql: [] })), rpc('lm_fb_digest', { p_secret: secret }).catch(() => null), rpc('lm_blog_cron', { p_secret: secret }).catch(() => null), rpc('lm_hakim_billing_raw', { p_secret: secret }).catch(() => null)]);
  const k = kpi(data);
  const state = data.state || {};
  // An alarm silenced by a rule (level 'quiet') is not a problem for the summary.
  const openInc = (state.open || []).filter((i) => i.level !== 'quiet');
  const S = state.settings || {};
  const weekly = a.dow === 'Mon' && S.weekly !== false;
  const learn = learnText(S);
  // PostHog only on Mondays: the weekly «где теряем людей» (one set of queries a week, no extra model calls).
  const ph = weekly && phOn() ? await phWeek({ fresh: true }).catch((e) => ({ error: String(e?.message || e).slice(0, 120) })) : null;
  // Mondays: how often robots of AI came («Стратегия» 4.5). A drop is told the same day by secRound (sec:aivisits).
  const robots = weekly ? await aiVisits().catch(() => null) : null;
  const input = {
    today: a.day, weekday: a.dow, monday_weekly: weekly,
    yesterday: k,
    daily_last_35_days: data.daily,
    top_pages_35d: data.pages, sources_35d: data.refs, utm_35d: data.utm, countries_35d: data.countries,
    services_35d: data.services, sections_35d: data.sections,
    errors_top_35d: data.errors_top,
    checks_last_24h: state.day, checks_now: state.last, open_incidents: openInc, incidents_35d: data.incidents,
    ga_weeks: (data.ga || []).slice(0, 2),
    posthog_week: ph,
    ai_robots_week: robots ? { usual_day: robots.usual, usual_day_week_before: robots.before, week: robots.who.map((w) => ({ who: w.t, visits: w.n, days: w.days })) } : null,
    commits_last_24h: commits,
    unknown_to_hakim: gaps,
    feedback_from_people: feedback,
    blog: blogLine(blogData),
    payments: bill?.prev?.data ? { day: bill.prev.day, line: bill.prev.data.line, alerts: (bill.prev.data.alerts || []).map((x) => x.text) } : null,
    silenced_by_rules_35d: (data.incidents || []).filter((i) => i.info?.rule).length,
  };
  let text = '';
  if (client) {
    try {
      const r = await client.messages.create({
        // 08.12: with 1500 the summary came back without any text (out=1500) and the plain fallback went out instead.
        task: 'hakim.morning', model: SONNET, max_tokens: 4000,
        system: learn ? `${HAKIM_VOICE}\n${learn}` : HAKIM_VOICE,
        messages: [{ role: 'user', content: `Write the morning summary for ${a.day} about yesterday (UTC day ${k.day}). Each part a short paragraph:
1) «Ас-саляму алейкум, Ильгиз.» and whether everything works now (from open_incidents and checks_last_24h).
2) «Главное за вчера:» 1–2 sentences with the most useful facts (people vs the day before, where they came from, which service grew, sign-ins vs the weekly average). If checks_now has them, add in one short sentence: letters sent (k=mail) and people in Google Analytics (k=ga).
3) «Внимание:» only if there is something: open incidents, errors (what, where, which browser), slow pages, SQL not run, failed checks. Skip it if there is nothing.
4) «Вчера добавлено:» only if commits_last_24h is not empty: 1–3 short items in plain words of what changed for people, ending with «проверяю с сегодняшнего дня».
4b) «Люди пишут:» only if feedback_from_people has something yesterday or open bugs: how many problems, questions, ideas and «всё нравится» yesterday, the open problems in a few words (section + what), and the ideas of the week grouped by what is asked most («3 человека просят …»). Skip if empty.
4c) «Блог:» one sentence from blog: did today's article come out (today[].live) or does it wait (status pending = ждёт твоего «Утвердить», fix = на правке у авторов), tomorrow's article and its status, how many of the last 30 days are in Google (in_google_30d), titles not in Google for 3 days. Skip if blog is null or has nothing.
4d) «Оплаты:» one sentence from payments.line (and payments.alerts if any): is everything paid, the nearest charge, how long Claude's money lasts. Skip if payments is null.
5) «Не знаю этот сервис:» only if unknown_to_hakim has pages or sql: name them and say they need a note in Hakim's list (ask Claude to add them).
${weekly ? '6) «Неделя:» the last 7 days vs the 7 days before (people, sign-ins, errors) and the best and the weakest service.' : ''}
${robots ? '6b) «Роботы ИИ:» one sentence from ai_robots_week: a usual day (usual_day) against the week before, and who came (ChatGPT, Claude, Perplexity). It is the robots of the assistants reading the site, not people.' : ''}
${ph && !ph.error ? `7) «Где теряем людей:» from posthog_week (PostHog, only people who accepted cookies; it started on ${ph.since}, so say when the numbers are still too few to judge, under about 20 people): the step of funnel_new_14d with the biggest drop (with the numbers «из N дошли M»), next_day_new_14d and retention (d1, w1, m1; skip a part whose base is 0), 2–3 sections_live and any sections_quiet (opened the week before, nobody this week), how many people used sections_new_14d. End with one concrete suggestion what to fix first, starting «Советую:». No invented causes.` : ''}
At most about ${weekly ? (ph && !ph.error ? 280 : 180) : 130} words in total. Data:
${JSON.stringify(input).slice(0, 60000)}` }],
      });
      logUsage('hakim-morning', SONNET, r.usage);
      text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
      if (!text || r.stop_reason === 'max_tokens') console.error('hakim morning: no full text', r.stop_reason, r.content.map((c) => c.type).join(','), text.length);
    } catch (e) { console.error('hakim morning model', e?.status, e?.message); }
  }
  if (!text) {
    text = `Ас-саляму алейкум, Ильгиз. ${openInc.length ? `Есть проблем: ${openInc.length}.` : 'Всё работает.'}\n\nВчера **${k.people} человек** (позавчера ${k.peoplePrev}), новых входов ${k.signins}, ошибок ${k.errors}.`;
  }
  const lights = Object.fromEntries((state.last || []).map((c) => [c.k, c.ok]));
  await rpc('lm_hakim_save_report', { p_secret: secret, p_day: a.day, p_kind: 'morning', p_text: text, p_data: { kpi: k, lights, open: openInc.length, commits, gaps, hits: ruleHits(data.incidents) } });
  // Monday: «Чему я научился за неделю» (report kind 'learn', shown in Hakim's «Сводка» and «Навыки»).
  if (weekly) {
    const wl = weeklyLearn(data.incidents, S);
    await rpc('lm_hakim_save_report', { p_secret: secret, p_day: a.day, p_kind: 'learn', p_text: wl.text, p_data: wl.data }).catch(() => null);
  }
  await claudeDigest(secret, a.day, { text, k, state, openInc, incidents: data.incidents, commits, gaps, bill, blogData }).catch((e) => console.error('hakim claude digest', e?.message));
  if (S.morning !== false && !force) {
    const head = openInc.length ? `Есть проблем: ${openInc.length}` : 'Всё работает';
    await notify(secret, 'Хаким', `${head}. Вчера ${k.people} человек, новых входов ${k.signins}${k.errors ? `, ошибок ${k.errors}` : ''}.`, { agent: 'hakim', kind: 'morning' });
  }
  return 'saved';
}

/** One task of the list as Claude reads it. */
const taskLine = (x) => ({ id: x.id, to: x.to, task: x.t, why: x.why || '', sent: x.sent || x.at, status: x.st === 'ok' ? 'new' : 'already taken', needs_code: !!x.code, assistant_answer: x.ans ? String(x.ans).slice(0, 800) : undefined, pr: x.pr ? { n: x.pr.n, st: x.pr.st, owner_note: x.pr.note || undefined } : undefined, notes: Array.isArray(x.notes) && x.notes.length ? x.notes.slice(-6).map((n) => ({ by: n.by, at: n.at, t: String(n.t).slice(0, 500) })) : undefined, ask: x.ask ? { q: String(x.ask.q).slice(0, 300), src: x.ask.src, owner_answer: x.ask.ans ? String(x.ask.ans).slice(0, 600) : null, answered: x.ask.ans_at || null } : undefined });
/** Log lines stay well under Vercel's per-line limit: 3500 characters each, numbered so the reader can join them. */
function logParts(tag, d) {
  const parts = JSON.stringify(d).match(/[\s\S]{1,3500}/g) || [];
  parts.forEach((x, i) => console.log(`[${tag} ${i + 1}/${parts.length}] ${x}`));
  return parts.length;
}

/** Is it Claude's turn? Not when its test link waits for the owner or a question to him is not answered yet. */
export const claudeTurn = (x) => (x.ask && !x.ask.ans ? false : !x.pr || ['closed', 'fail'].includes(x.pr.st) || Boolean(x.pr.note));

/**
 * Every hour the open tasks for Claude go to the log (02.01.2027, Ильгиз: «чтобы тебе не напоминать»). The hourly look read them
 * through the Chrome of his Mac: it was closed in the morning, and the task of Хадиджа waited until he asked. Lines
 * «[claude-tasks i/n]» at :03, the look comes at :07. An empty list is written too: no line at all means that something is broken.
 */
export async function claudeHourly(secret) {
  const tasks = (await claudeTasks(secret)).filter(claudeTurn).map(taskLine);
  logParts('claude-tasks', { at: new Date().toISOString(), tasks });
  return `claude tasks ${tasks.length}`;
}

/**
 * The morning «отчёт для Claude» (06.12, Ильгиз chose «каждое утро»). A scheduled Claude session reads it at
 * 07:30 Amsterdam from this project's Vercel runtime logs (lines «[hakim-claude i/n] …», query «hakim-claude»),
 * so no key leaves the server. Vercel Pro keeps runtime logs for a day; the morning summary itself stays in hakim_reports.
 * Only technical facts: no names, emails or message texts of people.
 */
async function claudeDigest(secret, day, { text, k, state, openInc, incidents, commits, gaps, bill, blogData, tag = 'hakim-claude', hours = 26 }) {
  const since = Date.now() - hours * 3600 * 1000;
  const errors = (await rpc('lm_hakim_errs', { p_secret: secret, p_hours: hours }).catch(() => null)) || [];
  // Рашид's technical tasks (SEO): Claude does them like a fix, through a test link and the owner's «выложи». Taking them here = «Взял».
  // 09.12.2026 (схема команды): only what Хаким passed on («КОД: да») or left unanswered for 12 hours (api/_rashid_tasks.js).
  const rashid = await claudeTasks(secret).catch(() => []);
  const coded = [];
  const d = {
    day, review: tag === 'hakim-claude' ? 'morning' : 'evening', window_hours: hours,
    summary_for_owner: text,
    people_yesterday: k?.people, errors_yesterday: k?.errors,
    open_incidents: (openInc || []).map((i) => ({ k: i.k, title: i.title, level: i.level, info: i.info, opened: i.opened })),
    incidents_26h: (incidents || []).filter((i) => i.closed && Date.parse(i.closed) > since).map((i) => ({ k: i.k, title: i.title, opened: i.opened, closed: i.closed })),
    checks_failed_24h: (state?.day || []).filter((c) => c.fails > 0).map((c) => ({ k: c.k, runs: c.runs, fails: c.fails })),
    checks_not_ok_now: (state?.last || []).filter((c) => !c.ok || /⚠/.test(c.note || '')).map((c) => ({ k: c.k, ok: c.ok, note: String(c.note || '').slice(0, 160) })),
    slow_checks: (state?.day || []).filter((c) => c.max > 8000).map((c) => ({ k: c.k, avg_ms: c.avg, max_ms: c.max })),
    browser_errors_26h: errors,
    commits_26h: (commits || []).slice(0, 25),
    unknown_to_hakim: gaps,
    payments_alerts: (bill?.prev?.data?.alerts || []).map((x) => x.text),
    blog: blogLine(blogData),
    // «Хаким учится»: the owner's «Правильно / Ложная тревога» of the last day, the rules and how often each worked.
    // Claude answers with lessons (KNOW) and proposed rules (PROPOSALS) in api/_hakim_learn.js, through «выложи».
    learn: learnDigest(state?.settings, incidents),
    rashid_tasks: [...rashid, ...coded].map(taskLine),
    quiet_by_rules_26h: (incidents || []).filter((i) => i.info?.rule && Date.parse(i.opened) > since).map((i) => ({ k: i.k, title: i.title, rule: i.info.rule.t })),
  };
  return logParts(tag, d);
}

/** The two reviews of Claude a day (14.12.2026, Ильгиз: «чтобы кольцо замкнулось»): 07:37 the morning one, 18:07 the evening one (Amsterdam). */
export const REVIEWS = ['07:37', '18:07'];

/**
 * The evening «отчёт для Claude» (17:55 Amsterdam): what happened since the morning review (11 hours) and the code tasks
 * given during the day. Claude reads it at 18:07 (lines «[hakim-claude-pm i/n]»): checks the morning fixes, takes the new tasks,
 * and says the result of the day. No model call here: only facts, so it costs nothing.
 */
export async function hakimEvening(secret) {
  const a = amsterdam();
  const data = await rpc('lm_hakim_data', { p_secret: secret, p_days: 2 });
  if (!data) return 'no secret';
  const state = data.state || {};
  const openInc = (state.open || []).filter((i) => i.level !== 'quiet');
  const since = new Date(Date.now() - 11 * 3600 * 1000).toISOString();
  const [commits, gaps] = await Promise.all([commitsSince(since).catch(() => []), registryGaps().catch(() => ({ pages: [], sql: [] }))]);
  const n = await claudeDigest(secret, a.day, { text: null, k: null, state, openInc, incidents: data.incidents, commits, gaps, bill: null, blogData: null, tag: 'hakim-claude-pm', hours: 11 });
  return `evening digest ${n}`;
}

/** Minute cron from api/push-tick.js: checks every 15 minutes, the summary from 07:00 Amsterdam, the evening digest at 17:55. */
export async function hakimCron(secret, client, oidc) {
  const a = amsterdam();
  const out = [];
  if (a.mm % 15 === 7) out.push(await hakimRound(secret, oidc).catch((e) => `round error: ${String(e?.message || e).slice(0, 120)}`));
  // «Оплаты»: one picture a day from 06:30, before the morning summary (api/_billing.js).
  if (a.hh >= 6 && a.hh < 12 && (a.hh > 6 || a.mm >= 30) && a.mm % 15 === 4) out.push(await billingRound(secret, oidc).catch((e) => `billing error: ${String(e?.message || e).slice(0, 120)}`));
  if (a.hh >= 7 && a.hh < 12 && a.mm % 15 === 10) out.push(await hakimMorning(secret, client).catch((e) => `morning error: ${String(e?.message || e).slice(0, 120)}`));
  if (a.hh === 17 && a.mm === 55) out.push(await hakimEvening(secret).catch((e) => `evening error: ${String(e?.message || e).slice(0, 120)}`));
  if (a.hh >= 7 && a.hh <= 20 && a.mm === 3) out.push(await claudeHourly(secret).catch((e) => `claude tasks error: ${String(e?.message || e).slice(0, 120)}`));
  return out.join('; ') || 'skip';
}

/** The owner's «Проверить сейчас» / «Собрать сводку» in «Для владельца» → Хаким. */
export async function hakimOwner(secret, jwt, what, client, oidc) {
  if (!jwt || !(await rpc('lm_is_admin', {}, jwt).catch(() => false))) return { error: 'not owner' };
  if (!secret) return { error: 'PUSH_SECRET is not set for this deployment (preview links have no secrets)' };
  if (what === 'morning') return { ok: true, r: await hakimMorning(secret, client, { force: true }) };
  if (what === 'billing') return { ok: true, r: await billingRound(secret, oidc, { force: true }) };
  if (what === 'digest') return { ok: true, r: await khadijaDigest(secret, amsterdam().hh < 14 ? 'am' : 'pm', { force: true }) };
  if (what === 'app') { const e = await (await import('./_app_watch.js')).send(secret, 'full'); return e && e !== 'busy' ? { ok: false, error: e } : { ok: true, r: e || 'sent' }; }
  if (what === 'circle') return { ok: true, r: await (await import('./_circle_watch.js')).circleRound(secret, true) };
  // «Польза за неделю» now (the owner's «Посчитать сейчас»): last full week, Monday of this week.
  if (what === 'use') { const d = new Date(`${amsterdam().day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return { ok: true, r: await teamUse(secret, d.toISOString().slice(0, 10)) }; }
  return { ok: true, r: await hakimRound(secret, oidc) };
}

// ===== chat =====

const registryText = () => SERVICES.map((s) => `- ${s.name}${s.path ? ` (${s.path})` : ''}: ${s.note}${s.sql.length ? ` SQL: ${s.sql.join(', ')}.` : ''}${s.deps.length ? ` Зависит от: ${s.deps.join(', ')}.` : ''}`).join('\n');

// Everything the owner sees in the tabs of «Для владельца», read with his own sign-in (each RPC checks the owner itself).
// A tab whose SQL is not run (or that fails) is left out with a short note; each part is cut so the whole fits.
const OWNER_TABS = [
  ['analytics', 'Аналитика: посещения, источники, страны, входы', 'lm_admin_stats', (d) => ({ p_days: d })],
  ['analytics_other', 'Аналитика: прочее (роботы, языки)', 'lm_admin_other', (d) => ({ p_days: d })],
  ['mail', 'Аналитика: почты и рассылка', 'lm_admin_mail', () => ({})],
  ['ga_weeks', 'Google Analytics по неделям', 'lm_admin_ga', () => ({})],
  ['sections', 'Разделы: что открывают и делают', 'lm_admin_sections', (d) => ({ p_days: d })],
  ['services', 'Сервисы: страницы, поделиться, ссылки', 'lm_admin_services', (d) => ({ p_days: d })],
  ['svc_reviews', 'Отзывы о сервисах: звёзды, тексты, ответы, спорные', 'lm_admin_svc_reviews', () => ({})],
  ['posters', 'QR-плакаты мечетей', 'lm_admin_posters', (d) => ({ p_days: d })],
  ['reports_chat', 'Жалобы на сообщения в кругах', 'lm_chat_reports', () => ({})],
  ['reports_dm', 'Жалобы в личных сообщениях', 'lm_admin_dm_reports', () => ({})],
  ['posts', 'Посты в открытых кругах', 'lm_admin_posts', () => ({})],
  ['halal_queue', 'Халяль: ждут проверки', 'lm_halal_queue', () => ({})],
  ['circle_watch', 'Проверка Круга: last = последняя проверка, runs = полные и неудачные за 3 недели (parts: msg сообщения, circ круги, feed Лента, call звонки; ms), hits = числа с телефонов по дням (open открыли чат, lost чат терял связь, unsent сообщение не ушло сразу, later потом дошло, call звонки, broke сорвались)', 'lm_admin_cw', () => ({})],
  ['app_watch', 'Проверка приложения роботом: cur = как сейчас (parts: today, growth, goals, services, s:<сервис>, c:<закрытый>; ok, ms, note), alarm = что не открывается, runs = полные и неудачные за 3 недели, errors = ошибки на телефонах вчера, errors_was = в среднем за день до этого', 'lm_admin_aw', () => ({})],
  ['guides_queue', 'Гиды: заявки', 'lm_guide_queue', () => ({})],
  ['guides_reports', 'Гиды: жалобы', 'lm_guide_reports', () => ({})],
  ['open_circles', 'Открытые круги и просьбы о дуа', 'lm_admin_open', () => ({})],
  ['teachers', 'Учителя (сёстры)', 'lm_admin_teachers', () => ({})],
  ['founders', 'Круг основателей', 'lm_admin_founders', () => ({})],
  ['sadaqa', 'Садака и фонды', 'lm_admin_sadaqa', () => ({})],
  ['nikah', 'Никах', 'lm_admin_nikah', () => ({})],
  ['blog_comments', 'Комментарии блога', 'lm_blog_comments_admin', () => ({})],
  ['blog', 'Блог: статьи (status pending = ждёт утверждения владельца, fix = на правке у авторов, approved, skip), pub = дата выхода, live_at = когда я увидел её на сайте, google yes/no, ai = ссылается ли ИИ-поиск, deploy_at = последняя пересборка', 'lm_blog_admin', () => ({})],
  ['billing', 'Оплаты: ai_days/ai_month_src = расход Claude по дням и по тому, кто тратит ($), marks = отметки владельца (bal = остаток после отметки, spent_at = сколько было насчитано тогда; остаток Claude ≈ bal − (ai_spent − spent_at)), db_bytes/files_bytes = размер базы и файлов Supabase (лимит Pro 8 ГБ и 100 ГБ), pic = картинка оплат дня (items: Vercel Pro, Claude, Google Карты, Treg, AI Gateway, домен, Supabase, Brevo; alerts; line)', 'lm_admin_billing', () => ({})],
  ['feedback', 'Обращения: жалобы (bug), вопросы, идеи и «спасибо» людей через их помощника; moods = ответы на «Всё ли получается?»; same = ещё людей с той же проблемой в разделе за сутки; err_near = ошибки на этом телефоне рядом по времени; status new/plan/later/done/closed', 'lm_fb_admin', (d) => ({ p_days: Math.min(d, 60) })],
];
const TAB_CAP = 9000;

async function ownerTabs(token, days) {
  const out = {};
  const courses = fetch(`${SB}/rest/v1/lm_courses?select=title,cat,lang,kind,hidden,created&order=pos`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(15000) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  await Promise.all(OWNER_TABS.map(async ([k, , fn, args]) => {
    try {
      const v = await rpc(fn, args(days), token);
      const j = JSON.stringify(v ?? null);
      out[k] = j.length > TAB_CAP ? `${j.slice(0, TAB_CAP)}… (обрезано)` : v;
    } catch (e) { out[k] = { unavailable: String(e?.message || e).slice(0, 80) }; }
  }));
  const c = await courses;
  out.courses = Array.isArray(c) ? { count: c.length, hidden: c.filter((x) => x.hidden).length, list: c.slice(0, 80) } : { unavailable: 'lm_courses' };
  return out;
}
const tabsLegend = () => [...OWNER_TABS.map(([k, t]) => `${k} = ${t}`), 'courses = Курсы (список, скрытые)'].join('; ');

/**
 * Hakim answers the owner from live data. `via` 'maryam': the question came through Марьям (her ask_hakim tool),
 * so the answer is short and goes back to her. Returns { status, text }.
 */
export async function hakimAnswer(token, rawMsgs, client, { days: d, via, facts } = {}) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return { status: 403, text: '' };
  const days = Math.max(7, Math.min(120, Number(d) || 60));
  const [data, tabs, commits, posthog] = await Promise.all([
    rpc('lm_admin_hakim_stats', { p_days: days }, token).catch((e) => ({ error: String(e?.message || e).slice(0, 200) })),
    ownerTabs(token, Math.min(days, 90)),
    commitsSince(new Date(Date.now() - 7 * 86400000).toISOString()).catch(() => []),
    phOn() ? phWeek().catch((e) => ({ error: String(e?.message || e).slice(0, 120) })) : Promise.resolve({ off: true }),
  ]);
  const raw = Array.isArray(rawMsgs) ? rawMsgs : [];
  const msgs = raw.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { status: 400, text: '' };
  const last = msgs[msgs.length - 1];
  last.content = `<live_data days="${days}" now="${new Date().toISOString()}">\n${JSON.stringify({ ...data, commits_7d: commits, posthog, check_guide: CHECKS }).slice(0, 80000)}\n</live_data>\n\n<owner_tabs>\n${JSON.stringify(tabs).slice(0, 120000)}\n</owner_tabs>\n\n${facts ? `<live_checks>\n${JSON.stringify(facts).slice(0, 12000)}\n</live_checks>\n\n` : ''}${last.content}`;
  const system = `${HAKIM_VOICE}
- Answer the owner's question from <live_data> (the last ${days} days; Amsterdam is UTC+1) and <owner_tabs> (everything he sees in the tabs of «Для владельца»: ${tabsLegend()}). Give real numbers. If he asks about a longer period than the data has, say how many days you see. A part marked unavailable means its SQL is not run or it failed: say so.
- Service checks: a service is broken only if it has an open incident (two failed checks in a row). One failed check without an incident is a blip: say «один сбой, перепроверяю», not «не работает». A note starting with «⚠» means it works but is worth a look. Google Analytics counts only people who accepted cookies, so it shows fewer people than our own counter; it started collecting on 03.12.2026. Explain what a check means using its «todo» hint; never guess causes.
- For «where do we lose people», funnels, «возвращаются ли», retention, which sections are alive or quiet and whether a new feature is used, use posthog in <live_data> (PostHog: devices that accepted cookies, since posthog.since; funnel_new_14d = new devices of the last 14 days step by step; retention d1/w1/m1; sections_live/quiet/new_14d). posthog.off = the key is not in Vercel yet: say PostHog is not connected. Small numbers (under ~20 people) are too few for conclusions: say so.
- For «where did people come from» use refs (referrer host; «(прямой)» = direct), utm, analytics and GA weeks; for «what broke» use incidents, errors_top and state; for «что ждёт моей проверки» count halal_queue, guides_queue, guides_reports, reports_chat, reports_dm, open_circles to verify, teachers, nikah and blog_comments waiting.
- Never repeat private messages, phone numbers or e-mails of people in full; names and counts are fine.
- If something needs fixing, end with one line offering «подготовлю отчёт для Claude». If he asks for that report, write it as a plain block starting with «Отчёт Хакима для Claude:» with: что сломалось, с какого времени, кого касается, что проверено, где в коде искать (from the service notes), что предлагаю.
- If he asks about his own habits or prayers, say kindly that this is for Марьям, his personal assistant; you see only the project.
${via === 'maryam' ? '- This question was passed to you by Марьям, his personal assistant, who will tell him your answer. Answer her directly with the facts and numbers, about 80 words, no greeting, no «подготовлю отчёт» line.' : via === 'task' ? TASK_RULES : '- About 120 words unless he asks for detail; lists as «- » lines.'}

${via ? '' : taskPrompt('hakim')}

${learnText(data?.state?.settings)}

Services you watch (your technical notes):
${registryText()}`;
  try {
    const r = await client.messages.create({ task: 'hakim.chat', model: SONNET, max_tokens: 2000, system, messages: msgs });
    logUsage(via === 'maryam' ? 'hakim-via-maryam' : via === 'task' ? 'hakim-task' : 'hakim-chat', SONNET, r.usage);
    const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    return { status: 200, text: text || 'Не получилось ответить, спроси ещё раз.' };
  } catch (e) {
    console.error('hakim chat', e?.status, e?.message);
    return { status: 502, text: '' };
  }
}

/** A question to Hakim from «Для владельца» (api/ask.js, op 'hakim'). Only the owner. */
export async function hakimChat(res, b, token, client) {
  if (b.learn) return hakimLearn(res, b.learn, token, client);
  const r = await hakimAnswer(token, b.messages, client, { days: b.days });
  if (r.status === 403) return res.status(403).json({ error: 'owner' });
  if (r.status === 400) return res.status(400).json({ error: 'empty' });
  if (r.status !== 200) return res.status(502).json({ error: 'model' });
  const tk = taskOf(r.text);
  return res.status(200).json({ text: tk.text, task: tk.task });
}

// ===== «Штаб» → «Спросить»: one chat with the whole team (06.12.2026) =====

// The team the owner talks to in «Для владельца» → «Штаб». Keep in step with AGENTS in src/hq.ts: a new assistant
// gets a line here (marker, who it is, what data it speaks from) when it is built.
export const TEAM = `- [hakim] Хаким, the technical director (a brother, «я проверил»): services, errors, traffic, sign-ins, Google Analytics, PostHog (funnel, retention, which sections live), code and what was put on the site, what waits in the manual screens. Speaks from <live_data> and <owner_tabs>.
- [katiba] Марьям Катиба, a sister (feminine verbs: «я подготовила», «я написала»), leads the main circle «Living Muslim» (2–3 posts a day, drafts at 07:30 that the owner publishes) and brings blog articles for his «Утвердить». Speaks from <katiba> (drafts with status draft/published/skipped, posts with views/opens/reactions, her settings cfg) and owner_tabs.blog and owner_tabs.blog_comments.
- [fb] Обращения: what people pass to the team through their assistants Юсуф and Марьям (bugs, questions, ideas, thanks, answers to «Всё ли получается?»). Speaks neutrally in the third person («пишут», «трое жалуются»). Speaks from owner_tabs.feedback.
- [amin] Амин, a brother («я разобрал», «я написал черновик»), reads the company mail admin@ / hello@living-muslim.app: sorts letters (spam, service letters for Хаким, people's questions to «Обращения», people / investors / partners / press to the owner with a draft reply) and sends a reply only after the owner's «Отправить». Speaks from <amin> (letters of the last 14 days: from, cat, tag, svc, gist, status wait/sent/skip/later/done, act = a service letter needs the owner). Хаким also speaks about service letters from <amin> (cat service).
- [khazin] Хазин, the treasurer, a brother («я проверил», «пришло»): every payment (crypto through NOWPayments now; sadaqa and the founders' circle once Stripe is set), stuck and underpaid payments, «Pro ends in 3 days» letters, money in and out by month, the export for the accountant. He never moves money himself. Speaks from <khazin> (paid: count, euro and USDT paid out; by_month; waiting; partial = underpayments that wait for the owner; last payments; log of what he did). Spending on services (Vercel, Claude, Google Maps, Treg) is his too, from owner_tabs billing if present.`;

/** The owner asks his team; each assistant that has something to say answers in its own paragraph. Returns { status, text }. */
export async function teamAnswer(token, rawMsgs, client, { via, who } = {}) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return { status: 403, text: '' };
  const days = 30;
  const [data, tabs, commits, katiba, amin, khazin] = await Promise.all([
    rpc('lm_admin_hakim_stats', { p_days: days }, token).catch((e) => ({ error: String(e?.message || e).slice(0, 200) })),
    ownerTabs(token, days),
    commitsSince(new Date(Date.now() - 7 * 86400000).toISOString()).catch(() => []),
    rpc('lm_katiba_list', { p_days: 14 }, token).catch(() => ({ unavailable: 'katiba.sql' })),
    rpc('lm_amin_brief', { p_days: 14 }, token).catch(() => ({ unavailable: 'amin.sql' })),
    rpc('lm_khazin_brief', { p_days: 31 }, token).catch(() => ({ unavailable: 'khazin.sql' })),
  ]);
  const raw = Array.isArray(rawMsgs) ? rawMsgs : [];
  const msgs = raw.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return { status: 400, text: '' };
  const last = msgs[msgs.length - 1];
  last.content = `<live_data days="${days}" now="${new Date().toISOString()}">\n${JSON.stringify({ ...data, commits_7d: commits, check_guide: CHECKS }).slice(0, 70000)}\n</live_data>\n\n<owner_tabs>\n${JSON.stringify(tabs).slice(0, 100000)}\n</owner_tabs>\n\n<katiba>\n${JSON.stringify(katiba).slice(0, 30000)}\n</katiba>\n\n<amin>\n${JSON.stringify(amin).slice(0, 30000)}\n</amin>\n\n<khazin>\n${JSON.stringify(khazin).slice(0, 20000)}\n</khazin>\n\n${last.content}`;
  const system = `You write the answers of the owner's team of AI assistants in Living Muslim, an app and website for Muslims (living-muslim.app). The owner is Ильгиз (Ilgiz), a brother; everyone speaks to him in Russian with «ты», calmly and to the point, as colleagues. The team:
${TEAM}

How to answer:
- Each assistant that has something real to say on the question writes its own short paragraph that starts with its marker on the same line, exactly «[hakim] », «[katiba] », «[fb] », «[amin] » or «[khazin] ». Nothing before the first marker. Usually one or two assistants answer, not all. For a general question («что за ночь», «что мне сделать сегодня») each one with something relevant answers.
- If the owner names someone («@Хаким», «Хаким,», «@Катиба», «Катиба», «@Обращения», «@Амин», «Амин»), only that one answers. Questions about letters and the mail («что пришло на почту», letters of investors or partners) are for Амин. Questions about money (payments, crypto, «сколько пришло», underpayments, spending on services, the accountant) are for Хазин («@Хазин», «Хазин»).
- Give real numbers from the data (the last ${days} days; Amsterdam is UTC+1). A part marked unavailable means its SQL is not run or it failed: say so. Never invent a number.
- Service checks: something is broken only if it has an open incident; one failed check without an incident is «один сбой, перепроверяю».
- What waits for the owner is in «Решить» (Katiba's drafts, articles to approve, new обращения, Hakim's incidents) and in «Вручную» (halal_queue, guides_queue, guides_reports, reports_chat, reports_dm, open_circles to verify, teachers, nikah, blog_comments). When he asks what to do, say where it is («в "Решить" ждёт…»).
- Nobody here can publish, change code, the database or settings from this chat. Katiba publishes only by his button in «Решить»; Амин sends a reply only by his «Отправить» in «Решить». If a fix is needed, Хаким offers «подготовлю отчёт для Claude»; if asked for it, Хаким writes a plain block starting with «Отчёт Хакима для Claude:».
- Never repeat private messages, phone numbers or e-mails of people in full; nicks and counts are fine. No fatwas. His own habits and prayers are for his personal Марьям, not this team.
${via === 'maryam' ? `- This question comes from Хадиджа, the owner's personal assistant (Хадиджа, the secretary of the whole team; Марьям Катиба is a separate member who leads the main circle, she answers as usual). She will retell the answers to him in her chat. Answer her directly, facts and numbers, no greeting, about 90 words in total, still one paragraph per assistant with its marker.${who && who !== 'all' ? ` She asks only ${who === 'fb' ? 'Обращения [fb]' : who === 'amin' ? 'Амин [amin]' : who === 'khazin' ? 'Хазин [khazin]' : 'Хаким [hakim]'}: only that one answers.` : ''}` : '- About 120 words in total unless he asks for detail; lists as «- » lines; **bold** only for key numbers.'}`;
  try {
    const r = await client.messages.create({ task: 'hakim.chat', model: SONNET, max_tokens: 2000, system, messages: msgs });
    logUsage(via === 'maryam' ? 'hq-via-maryam' : 'hq-chat', SONNET, r.usage);
    const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    return { status: 200, text: text || '[hakim] Не получилось ответить, спроси ещё раз.' };
  } catch (e) {
    console.error('hq chat', e?.status, e?.message);
    return { status: 502, text: '' };
  }
}

/** «Штаб» → «Спросить» (api/ask.js, op 'hq'). Only the owner. */
export async function teamChat(res, b, token, client) {
  const r = await teamAnswer(token, b.messages, client);
  if (r.status === 403) return res.status(403).json({ error: 'owner' });
  if (r.status === 400) return res.status(400).json({ error: 'empty' });
  if (r.status !== 200) return res.status(502).json({ error: 'model' });
  return res.status(200).json({ text: r.text });
}

// ===== «Хаким учится»: a rule from the owner's «Ложная тревога» or from his own words (api/_hakim_learn.js) =====

/** The keys an alarm rule can name: every check, every service page, groups slow: and pg:. */
const ruleKeys = () => [...Object.keys(CHECKS), 'site', 'app', 'db', 'auth', 'push', ...SERVICES.filter((x) => x.path && x.k !== 'landing' && x.k !== 'app').map((x) => `pg:${x.k}`), 'slow:', 'pg:', 'fb:', '*'];

async function hakimLearn(res, L, token, client) {
  if (!(await rpc('lm_is_admin', {}, token).catch(() => false))) return res.status(403).json({ error: 'owner' });
  // What Claude taught him (lessons and proposed rules live in the code: api/_hakim_learn.js).
  if (L.get) return res.status(200).json({ know: KNOW, props: PROPOSALS });
  const st = await rpc('lm_admin_hakim_set', { p_settings: {} }, token).catch(() => null);
  const rules = Array.isArray(st?.learn_rules) ? st.learn_rules : [];
  const inc = L.inc && typeof L.inc === 'object' ? { k: String(L.inc.k || '').slice(0, 60), title: String(L.inc.title || '').slice(0, 240), what: String(L.inc.what || '').slice(0, 120), sample: String(L.inc.sample || '').slice(0, 240), checked: String(L.inc.checked || '').slice(0, 200) } : null;
  const free = typeof L.free === 'string' ? L.free.slice(0, 400) : '';
  if (!inc && !free) return res.status(400).json({ error: 'empty' });
  const keys = [...new Set(ruleKeys())];
  const rule = await proposeRule(client, { inc, why: String(L.why || '').slice(0, 300), free, keys, rules });
  if (rule.k !== '*' && !keys.includes(rule.k) && !rule.k.endsWith(':') && !(inc && rule.k === inc.k)) rule.k = inc?.k || '*';
  return res.status(200).json({ rule });
}
