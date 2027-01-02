// Every outside service Living Muslim pays for or could start paying for (31.12.2026, Ильгиз: «когда у нас какой-то
// сервис платный добавляется, чтобы Хазин сразу это контролировал»). THE RULE is in CLAUDE.md, «A new service goes to
// Хазин»: a service that is not in this list does not go to the site.
//   - scripts/check-services.mjs stops the build when the code uses a key or an API address that no service here owns;
//   - api/_khazin.js kzWatch sends the list to the register once an hour (supabase/kz-services.sql lm_kz_svc_sync): a new
//     line appears in Хазин → «Сервисы» by itself and he writes a card in «Решить»;
//   - api/_khazin.js kzBill: a receipt on hello@ from someone who is not here → a card in «Решить» too.
// A price or a plan changed? Change the line and raise `rev`: the register takes the new words, the price and the date.
// A line with a price and no `next` makes him ask for the date; a plan without a price makes him ask for the price.
// No secrets here: only the NAMES of the keys.
//
// kind: plan (every month) | year | prepaid (a balance) | usage (by use) | fee (a share of payments) | free
// auto: Хазин reads the number himself (api/_billing.js), so it is not added to the month from here.
// since: the first month it counts. mail: hello | gmail | other | none (not checked yet).
export const SERVICES = [
  { k: 'vercel', rev: 2, name: 'Vercel Pro', why: 'сайт, сборки, функции, хранилище файлов', kind: 'plan', usd: 20, cur: '$', mail: 'hello', auto: true, note: '$20 в месяц + сверх тарифа по расходу. Счёт общий для всех сайтов команды',
    env: ['VERCEL_TOKEN', 'VERSEL_TOKEN', 'VERCEL_BILLING_TOKEN', 'VERCEL_OIDC_TOKEN', 'BLOB_READ_WRITE_TOKEN', 'BLOG_DEPLOY_HOOK'], hosts: ['api.vercel.com'], re: /vercel/i },
  { k: 'anthropic', rev: 1, name: 'Anthropic (Claude)', why: 'все помощники и ИИ в приложении', kind: 'prepaid', cur: '$', mail: 'gmail', auto: true, note: 'расход Хазин считает сам, остаток отмечаешь ты',
    env: ['ANTHROPIC_API_KEY'], hosts: ['api.anthropic.com'], re: /anthropic|claude/i },
  { k: 'claudemax', rev: 1, name: 'Claude Max', why: 'Claude, который строит сайт и ведёт эти чаты', kind: 'plan', usd: 90, cur: '€', next: '2027-01-04', since: '2026-12-04', mail: 'gmail', note: 'личная подписка; дополнительный расход сверх неё ($20 от 10.12) пополняется отдельно', re: /anthropic|claude/i },
  { k: 'supabase', rev: 2, name: 'Supabase Pro', why: 'база, вход, файлы кругов', kind: 'plan', usd: 35, cur: '$', next: '2027-01-24', since: '2026-12-24', mail: 'gmail', note: 'с 24.12 в организации Veksa: $25 тариф на всю организацию + $10 наш проект',
    env: ['SUPABASE_SERVICE_KEY'], hosts: ['pbpllsoiesquknuibyyj.supabase.co'], re: /supabase/i },
  { k: 'elevenlabs', rev: 1, name: 'ElevenLabs Creator', why: 'голоса «Сиры», игр и роликов YouTube', kind: 'plan', usd: 26.4, cur: '$', next: '2027-01-29', since: '2027-01-29', mail: 'none', note: '$22 + налог; кредиты можно докупать, автопополнение выключено. На какую почту записан, проверить', re: /elevenlabs|eleven labs/i },
  { k: 'gateway', rev: 2, name: 'Vercel AI Gateway', why: 'видео и картинки Сафира, живой голос, голосовые, курсы', kind: 'prepaid', cur: '$', mail: 'hello', auto: true, note: 'предоплата; остаток и расход Хазин видит сам раз в день',
    env: ['AI_GATEWAY_API_KEY'], hosts: ['ai-gateway.vercel.sh'], re: /ai gateway/i },
  { k: 'treg', rev: 2, name: 'Treg', why: 'данные для SEO, кадры для роликов YouTube', kind: 'prepaid', cur: '$', mail: 'gmail', auto: true, note: 'расход помощников считается сам; кадры, которые заказывает Claude в чатах, нет: отмечай остаток',
    env: ['TREG_TOKEN'], hosts: ['treg.to'], re: /treg/i },
  { k: 'maps', rev: 3, name: 'Google Карты', why: 'мечети рядом, карта намаза, «Работа»: компании рядом', kind: 'usage', cur: '€', mail: 'gmail', auto: true, note: 'бюджет €10 в месяц это только предупреждение, а не стоп; «Компании рядом» с одного телефона не больше 25 поисков и 25 карточек в день; ночной поиск помощника «Работы» на всех вместе не больше 32 поисков в сутки, это в пределах 1000 бесплатных в месяц',
    env: ['VITE_GMAPS_KEY'], hosts: ['places.googleapis.com', 'maps.googleapis.com', 'pubsub.googleapis.com'], re: /google cloud|google maps/i },
  { k: 'turn', rev: 2, name: 'Cloudflare: сервер звонков и уроков', why: 'звонки, созвоны и онлайн-уроки до 50 человек', kind: 'usage', cur: '$', since: '2026-12-24', mail: 'gmail', note: '1000 ГБ в месяц бесплатно на звонки и уроки вместе, дальше $0,05 за ГБ; карта привязана. Расход смотреть в Cloudflare → Realtime',
    env: ['CF_TURN_KEY_ID', 'CF_TURN_KEY_TOKEN', 'CF_SFU_APP_ID', 'CF_SFU_APP_TOKEN', 'CF_SFU_URL'], hosts: ['rtc.live.cloudflare.com'], re: /cloudflare/i },
  { k: 'domain', rev: 1, name: 'Домен living-muslim.app', why: 'адрес сайта и почты', kind: 'year', cur: '$', next: '2027-12-02', mail: 'hello', note: 'продление в Vercel с карты; цену впиши', re: /domain/i },
  { k: 'nowpay', rev: 1, name: 'NOWPayments', why: 'приём оплат криптой', kind: 'fee', cur: '$', mail: 'gmail', auto: true, note: 'комиссия ≈ 0,5% с каждой оплаты',
    env: ['NOWPAYMENTS_API_KEY', 'NOWPAYMENTS_IPN_SECRET'], hosts: ['api.nowpayments.io'], re: /nowpayments/i },
  { k: 'stripe', rev: 1, name: 'Stripe', why: 'садака и «Круг основателей»', kind: 'fee', cur: '€', mail: 'none', off: true, note: 'ещё не подключён',
    env: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'], hosts: ['api.stripe.com'], re: /stripe/i },
  { k: 'resend', rev: 1, name: 'Resend', why: 'приём ответов работодателей в «Работе» и ответы им', kind: 'free', usd: 0, cur: '$', mail: 'hello', auto: true, note: 'Free: 3 000 писем в месяц и 100 в день, вместе с приёмом. Не хватит: Pro 20 $ в месяц, сам не включается',
    env: ['RESEND_API_KEY'], hosts: ['api.resend.com'], re: /resend/i },
  { k: 'brevo', rev: 2, name: 'Brevo', why: 'письма с сайта и коды входа', kind: 'free', usd: 0, cur: '$', mail: 'hello', auto: true, note: 'Free: 300 писем в день, лимит общий с другими сайтами',
    env: ['BREVO_API_KEY', 'BREVO_SENDER'], hosts: ['api.brevo.com'], re: /brevo|sendinblue/i },
  { k: 'zoho', rev: 1, name: 'Zoho Mail', why: 'почта hello@ и admin@', kind: 'free', usd: 0, cur: '$', mail: 'hello', note: '', hosts: ['mail.zoho.eu', 'accounts.zoho.eu', 'api-console.zoho.eu'], re: /zoho/i },
  { k: 'cloudflare', rev: 1, name: 'Cloudflare Turnstile', why: 'защита форм от роботов', kind: 'free', usd: 0, cur: '$', mail: 'gmail', note: '',
    env: ['TURNSTILE_SECRET'], hosts: ['challenges.cloudflare.com'], re: /cloudflare/i },
  { k: 'posthog', rev: 1, name: 'PostHog', why: 'записи и клики на сайте', kind: 'free', usd: 0, cur: '$', since: '2026-12-08', mail: 'gmail', note: 'Free: у него есть месячные лимиты',
    env: ['POSTHOG_PERSONAL_API_KEY', 'POSTHOG_PROJECT_ID'], hosts: ['eu.posthog.com'], re: /posthog/i },
  { k: 'firecrawl', rev: 1, name: 'Firecrawl', why: 'читает закрытые сайты для Claude в чатах', kind: 'free', usd: 0, cur: '$', mail: 'gmail', note: 'Free: разовые кредиты кончились 23.12', re: /firecrawl/i },
  { k: 'higgsfield', rev: 1, name: 'Higgsfield', why: 'пробы видео в чатах с Claude', kind: 'free', usd: 0, cur: '$', mail: 'gmail', note: 'Free: 10 кредитов', re: /higgsfield/i },
  { k: 'github', rev: 1, name: 'GitHub', why: 'код сайта', kind: 'free', usd: 0, cur: '$', mail: 'hello', note: '', env: ['GITHUB_TOKEN'], hosts: ['api.github.com'], re: /github/i },
  { k: 'google', rev: 1, name: 'Google Analytics и Search Console', why: 'аналитика и поиск', kind: 'free', usd: 0, cur: '$', mail: 'hello', note: '',
    env: ['YT_SEARCH_KEY'], hosts: ['www.googleapis.com', 'oauth2.googleapis.com', 'sts.googleapis.com', 'iamcredentials.googleapis.com', 'searchconsole.googleapis.com', 'analyticsdata.googleapis.com'], re: /google/i },
];

/** Keys and API addresses that are free for good, or are not a service at all (our own secrets, open data). Say why. */
export const NOT_PAID = {
  env: {
    PUSH_SECRET: 'our own', VAPID_PUBLIC: 'our own', VAPID_PRIVATE: 'our own', VITE_SIRA_KEYS: 'our own',
    LM_TURN_HOST: 'the spare server for calls is not bought yet: its own line in SERVICES on the day it is', LM_TURN_SECRET: 'our own',
    TG_BOT_TOKEN: 'Telegram bots are free', YANDEX_WM_TOKEN: 'Яндекс Вебмастер is free', BING_WMT_KEY: 'Bing Webmaster is free', NAV_FEED_TOKEN: 'open job feed of NAV, Norway',
  },
  hosts: {
    'api.telegram.org': 'free', 'graph.threads.com': 'free (Meta)', 'graph.instagram.com': 'free (Meta)', 'api.instagram.com': 'free (Meta)', 'graph.facebook.com': 'free (Meta)', 'api.webmaster.yandex.net': 'free',
    'ssl.bing.com': 'free', 'api.indexnow.org': 'free', 'api.gold-api.com': 'open data', 'gold-api.com': 'open data', 'api.open-meteo.com': 'open data', 'geocoding-api.open-meteo.com': 'open data', 'overpass-api.de': 'open data (OpenStreetMap)', 'api.dictionaryapi.dev': 'open data', 'fonts.googleapis.com': 'free', 'api.frankfurter.app': 'open data',
    'jobsearch.api.jobtechdev.se': 'open data', 'leforem-digitalwallonia.opendatasoft.com': 'open data (CC BY-SA)', 'data.mpsv.cz': 'open data', 'up.gov.cz': 'link only', 'data.gov.lv': 'open data (CC0)', 'pubapi.registry.google': 'open data (WHOIS)',
  },
};

/** What goes to the register (supabase/kz-services.sql lm_kz_svc_sync). */
export const forRegister = () => SERVICES.map(({ k, rev, name, why, kind, usd, cur, next, since, mail, auto, off, note }, i) => ({
  k, rev, name, why, kind, usd: usd ?? null, cur, next_at: next ?? null, since: since ?? null, mail, auto: !!auto, on: !off, note: note || '', sort: (i + 1) * 10,
}));

const BILL = /\b(receipt|invoice|payment (?:received|confirmation|confirmed|successful|succeeded)|(?:your|new) subscription|subscription (?:started|confirmed|confirmation|renewed|renewal|active)|trial (?:ends|ending|started|is ending)|order confirmation|you(?:'|’)ve been charged)\b|квитанци|чек об оплате|счёт на оплату|счет на оплату|оплата прошла|подписка (?:оформлена|активна|продлена)/i;
/** Is the letter a receipt of a service nobody told Хазин about? → its name or null. rows: the register (lm_kz_raw services). */
export function unknownBill(m, rows = []) {
  if (!BILL.test(`${m.subject || ''} ${m.gist || ''}`)) return null;
  const from = `${m.from_name || ''} ${m.from_addr || ''}`;
  const all = `${from} ${m.subject || ''}`;
  if (/living-muslim\.app/i.test(m.from_addr || '')) return null;
  if (SERVICES.some((s) => s.re.test(all))) return null;
  // what he wrote into the register by hand: any long word of its name in the letter
  const low = all.toLowerCase();
  if (rows.some((s) => String(s.name || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).some((w) => w.length > 3 && low.includes(w)))) return null;
  const dom = String(m.from_addr || '').split('@')[1]?.replace(/>.*$/, '').split('.').slice(-2).join('.') || '';
  return { name: String(m.from_name || dom || 'неизвестный сервис').slice(0, 50), key: (dom || String(m.from_name || '')).toLowerCase().slice(0, 50) };
}
