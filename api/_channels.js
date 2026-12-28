// «Хозяева каналов» (14.12.2026, макет /mnt/project-files/channel-owners, Ильгиз: «пускай Амин отправляет письма
// тому, кто отвечает за этот сервис: YouTube → Сафиру, сайт → Хакиму»). Every outside channel or service of
// Living Muslim has one owner among the assistants and helpers who get a short note. Амин reads a service letter,
// finds its channel here and gives the owner a task with the letter (api/_amin.js); the owner answers by himself
// (api/_links.js linksAnswer → api/_task_run.js) and, if a reply by mail is needed, writes a draft that Амин sends
// only after the owner's «Отправить». The same list (names and owners) is in src/channels.ts.

/** re: matched against «from address + from name + subject + the service name Амин gave + the start of the letter». */
export const CHANNELS = [
  { id: 'youtube', name: 'YouTube', owner: 'safir', help: ['rashid'], re: /youtube|yt[- ]?api|api audit|youtube-disputes/i },
  { id: 'instagram', name: 'Instagram', owner: 'safir', help: [], re: /instagram/i },
  { id: 'meta', name: 'Facebook · Meta', owner: 'safir', help: [], re: /facebookmail|facebook|threads\.(?:com|net)|meta for developers|business\.facebook|@meta\.com|meta business|business suite/i },
  { id: 'telegram', name: 'Telegram', owner: 'safir', help: ['hakim'], re: /telegram/i },
  { id: 'tiktok', name: 'TikTok', owner: 'safir', help: [], re: /tiktok/i },
  { id: 'gsc', name: 'Google Search Console', owner: 'rashid', help: ['hakim'], re: /search console|sc-noreply|search-console/i },
  { id: 'bing', name: 'Bing Webmaster', owner: 'rashid', help: [], re: /bing webmaster|bing\.com|bingwebmaster/i },
  { id: 'yandex', name: 'Яндекс Вебмастер', owner: 'rashid', help: [], re: /yandex|яндекс/i },
  { id: 'launch', name: 'Product Hunt · запуски', owner: 'bashir', help: ['safir', 'rashid'], re: /product ?hunt|producthunt|alternativeto|betalist|saashub|indie ?hackers|hacker news|ycombinator/i },
  { id: 'communities', name: 'Reddit · X', owner: 'bashir', help: [], re: /reddit|twitter|@x\.com|\bx\.com/i },
  { id: 'money', name: 'Оплаты', owner: 'khazin', help: ['hakim'], re: /nowpayments|stripe|paypal|wise\.com|ai gateway.*(?:balance|credit|top.?up)|(?:balance|credits?) (?:low|running)/i },
  { id: 'play', name: 'Google Play', owner: 'hakim', help: ['khadija'], re: /google play|play console/i },
  { id: 'site', name: 'Сайт и сервисы', owner: 'hakim', help: [], re: /vercel|github|supabase|cloudflare|brevo|zoho|anthropic|claude|google cloud|analytics|domain|dns|ssl|firebase|sentry|posthog|treg/i },
];
/** The channel of a sorted letter. m: { from_addr, from_name, subject, body }, s: { svc } from Амин's sorting. null = none matched. */
export function channelOf(m, s = {}) {
  const t = `${m.from_addr || ''} ${m.from_name || ''}\n${m.subject || ''}\n${s.svc || ''}\n${String(m.body || '').slice(0, 1200)}`;
  // the sender and the subject first (a Vercel letter that mentions YouTube in its footer is Vercel's)
  const head = `${m.from_addr || ''} ${m.from_name || ''}\n${m.subject || ''}\n${s.svc || ''}`;
  return CHANNELS.find((c) => c.re.test(head)) || CHANNELS.find((c) => c.re.test(t)) || null;
}
export const NAME_TO = Object.fromEntries(CHANNELS.map((c) => [c.name, c]));
/** At most this many letter tasks a day from Амин (one letter = one task). */
export const MAIL_TASKS_DAY = 8;
