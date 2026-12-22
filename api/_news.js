// Living Muslim News on the open site (06.12, Ильгиз: «давай» for SEO). Helper of api/hit.js, not its own function.
//   /news, /en/news                  the list of news the owner published (Хабар wrote them, the owner pressed «Опубликовать»)
//   /news/<id>-<slug>, /en/news/...  one news item: own retelling, «Что это значит для тебя», sources, a tool of the site
//   /news-sitemap.xml                every news page for Google (robots.txt points to it)
// Rendered here on request from supabase/news-public.sql, inside the blog's head/header/footer (dist/news-shell.json,
// written by scripts/blog.mjs). Cached on Vercel's edge for 5 minutes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CITY } from '../src/cities.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
const BASE = { ru: '/news/', en: '/en/news/' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const ORG = { '@type': 'Organization', name: 'Living Muslim', url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/icon-512.png' },
  sameAs: ['https://www.youtube.com/@livingmuslimapp', 'https://t.me/living_muslim', 'https://www.instagram.com/livingmuslimapp/', 'https://www.facebook.com/profile.php?id=61597538844398', 'https://www.producthunt.com/products/living-muslim'] };

const TAG = {
  ummah: ['Умма', 'Ummah'], umrah: ['Умра и хадж', 'Umrah & Hajj'], help: ['Помощь', 'Help'],
  mosque: ['Мечети', 'Mosques'], culture: ['Культура', 'Culture'], science: ['Наука', 'Science'],
};
const T = {
  ru: {
    news: 'Новости', h1: 'Новости уммы', home: 'Главная',
    title: 'Новости уммы · Living Muslim News',
    desc: 'Новости мусульманского мира каждый день: хадж и умра, мечети, общины, помощь, культура и наука. Только факты, у каждой новости источники.',
    lead: 'Новости мусульманского мира каждый день. Только факты, без политики и споров, у каждой новости источники. Готовит Хабар, помощник Living Muslim, публикует команда.',
    mean: 'Что это значит для тебя', srcs: 'Источники', more: 'Ещё новости', all: 'Все новости', empty: 'Скоро здесь появятся первые новости.',
    app: 'Читать новости в приложении', appSub: 'Круг «Living Muslim News» в приложении: новости каждый день и «Умма за день» вечером. Бесплатно.',
    todo: 'Что делать', hubs: 'Подборки', hubEmpty: 'Хабар следит за этой темой. Как только появятся проверенные новости, они будут здесь.', country: 'Страна', what: 'Что известно', when: 'Обновлено', hubNews: 'Новости по теме',
    open: 'Открыть', tool: 'Полезно по теме', none: 'Такой новости нет или её сняли.', back: '← Все новости',
    months: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  },
  en: {
    news: 'News', h1: 'News of the Ummah', home: 'Home',
    title: 'News of the Ummah · Living Muslim News',
    desc: 'News of the Muslim world every day: Hajj and Umrah, mosques, communities, aid, culture and science. Facts only, every item with its sources.',
    lead: 'News of the Muslim world every day. Facts only, no politics and no disputes, every item with its sources. Prepared by Khabar, the Living Muslim assistant, published by the team.',
    mean: 'What it means for you', srcs: 'Sources', more: 'More news', all: 'All news', empty: 'The first news will appear here soon.',
    app: 'Read the news in the app', appSub: 'The «Living Muslim News» circle in the app: news every day and «The Ummah today» in the evening. Free.',
    todo: 'What to do', hubs: 'Collections', hubEmpty: 'Khabar follows this topic. As soon as there is verified news, it will be here.', country: 'Country', what: 'What is known', when: 'Updated', hubNews: 'News on this topic',
    open: 'Open', tool: 'Useful on this topic', none: 'This news item does not exist or was taken down.', back: '← All news',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};

// The site's own tools by topic: a news page leads people to a tool they can use without signing up.
const TOOLS = {
  ramadan: ['/ramadan', 'Рамадан: подготовка и дни поста', 'Ramadan: getting ready and fasting days'],
  umrah: ['/umrah', 'Умра: путь, обряды, дуа', 'Umrah: the path, rites, duas'],
  mosque: ['/mosques', 'Мечети рядом с тобой', 'Mosques near you'],
  prayer: ['/prayer', 'Время намаза в твоём городе', 'Prayer times in your city'],
  quran: ['/quran', 'Коран с переводом и чтецами', 'The Quran with translation and reciters'],
  halal: ['/halal', 'Халяль-сканер по штрихкоду', 'Halal scanner by barcode'],
  zakat: ['/zakat', 'Калькулятор закята', 'Zakat calculator'],
  new: ['/new', '«Новый путь» для новых мусульман', 'New path for new Muslims'],
  azkar: ['/azkar', 'Азкары утром и вечером', 'Morning and evening adhkar'],
};
// «Новости с пользой» collections: /news/<hub>, one per topic of api/_khabar.js USEFUL.
const HUBS = {
  'ramadan-2027': { topic: 'ramadan', table: true, tool: 'ramadan',
    ru: ['Рамадан 2027: даты по странам', 'Когда начнётся Рамадан 2027 и праздники в разных странах: решения муфтиятов и официальных органов, со ссылками на источники.'],
    en: ['Ramadan 2027: dates by country', 'When Ramadan 2027 and Eid begin in different countries: decisions of muftiates and official bodies, with sources.'] },
  'umrah-hajj-2027': { topic: 'umrah', table: true, tool: 'umrah',
    ru: ['Умра и хадж 2027: визы, квоты, правила', 'Новое о визах на умру, квотах на хадж и правилах для паломников по странам. Только проверенные факты со ссылками.'],
    en: ['Umrah and Hajj 2027: visas, quotas, rules', 'News on Umrah visas, Hajj quotas and rules for pilgrims by country. Verified facts with sources only.'] },
  mosques: { topic: 'mosque', tool: 'mosque',
    ru: ['Новые мечети в городах', 'Где открылись новые мечети и что нового в мечетях городов, где живут наши читатели.'],
    en: ['New mosques in cities', 'Where new mosques opened and what is new in mosques of the cities our readers live in.'] },
  halal: { topic: 'halal', tool: 'halal',
    ru: ['Халяль: новости и правила', 'Сертификаты, стандарты и новости о халяль-продуктах по странам.'],
    en: ['Halal: news and rules', 'Certificates, standards and news about halal products by country.'] },
  study: { topic: 'study', tool: 'quran',
    ru: ['Учёба: Коран, медресе, конкурсы', 'Конкурсы чтецов Корана, медресе и курсы: новости для тех, кто учится.'],
    en: ['Learning: Quran, schools, competitions', 'Quran recitation competitions, Islamic schools and courses: news for learners.'] },
};
const HUB_OF = Object.fromEntries(Object.entries(HUBS).map(([k, h]) => [h.topic, k]));
const COUNTRY = {
  RU: ['Россия', 'Russia'], KZ: ['Казахстан', 'Kazakhstan'], UZ: ['Узбекистан', 'Uzbekistan'], KG: ['Кыргызстан', 'Kyrgyzstan'], TJ: ['Таджикистан', 'Tajikistan'],
  AZ: ['Азербайджан', 'Azerbaijan'], TR: ['Турция', 'Turkey'], DE: ['Германия', 'Germany'], NL: ['Нидерланды', 'Netherlands'], BG: ['Болгария', 'Bulgaria'],
  FR: ['Франция', 'France'], GB: ['Великобритания', 'United Kingdom'], BE: ['Бельгия', 'Belgium'], AT: ['Австрия', 'Austria'], SE: ['Швеция', 'Sweden'],
  US: ['США', 'USA'], SA: ['Саудовская Аравия', 'Saudi Arabia'], AE: ['ОАЭ', 'UAE'], EG: ['Египет', 'Egypt'],
};
const L = (lang) => (lang === 'en' ? 1 : 0);
/** A useful item: its own tool first (a city mosque → prayer times of that city), then the collection. */
function usefulLinks(n, lang) {
  const u = n.u;
  if (!u?.topic) return [];
  const pre = lang === 'en' ? '/en' : '';
  const out = [];
  const c = u.city && CITY[u.city];
  if (c) out.push([`${pre}/prayer/${u.city}`, lang === 'en' ? `Prayer times in ${c.en}` : `Время намаза ${c.inRu}`]);
  const h = HUB_OF[u.topic];
  if (h) {
    const tk = HUBS[h].tool;
    if (TOOLS[tk] && !(c && tk === 'mosque')) out.push([`${pre}${TOOLS[tk][0]}`, TOOLS[tk][lang === 'en' ? 2 : 1]]);
    out.push([`${BASE[lang]}${h}`, HUBS[h][lang][0]]);
  }
  return out;
}
function toolsOf(n) {
  const text = `${n.body}\n${n.en}`.toLowerCase();
  const out = [];
  const add = (k) => { if (TOOLS[k] && !out.includes(k)) out.push(k); };
  if (/рамадан|ramadan|ураза|ифтар|iftar|сухур|suhoor/.test(text)) add('ramadan');
  if (n.tag === 'umrah' || /умр|хадж|hajj|umrah|мекк|makkah|mecca|медин|madinah/.test(text)) add('umrah');
  if (/халял|halal/.test(text)) add('halal');
  if (/закят|zakat/.test(text)) add('zakat');
  if (/коран|quran|qur'an|хафиз|hafiz/.test(text)) add('quran');
  if (/принял ислам|приняли ислам|new muslim|revert|convert|шахад|shahada/.test(text)) add('new');
  if (n.tag === 'mosque' || /мечет|mosque/.test(text)) add('mosque');
  if (n.tag === 'help') add('azkar');
  // The button Хабар put under the post, when it is a page of the open site.
  const u = n.link?.u;
  if (typeof u === 'string' && /^\/[a-z]/.test(u) && !u.startsWith('/app')) { const k = Object.keys(TOOLS).find((x) => TOOLS[x][0] === u.split('?')[0]); if (k) add(k); }
  add('prayer');
  return out.slice(0, 2);
}

// ---------- data ----------
export async function load(id, limit, { topic = null, city = null } = {}) {
  const r = await fetch(`${SB}/rest/v1/rpc/lm_news_public`, {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(topic || city ? { p_id: id ?? null, p_limit: limit, p_topic: topic, p_city: city } : { p_id: id ?? null, p_limit: limit }),
  });
  if (!r.ok) throw new Error(`news ${r.status}`);
  return (await r.json()) || [];
}

const split = (s) => { const [t, ...rest] = String(s || '').split('\n'); return [t.trim(), rest.join('\n').trim()]; };
const parts = (n, lang) => {
  const [t, x] = split(lang === 'en' && n.en ? n.en : n.body);
  return { title: t, text: x, mean: lang === 'en' ? n.mean_en || '' : n.mean || '' };
};
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const slugOf = (s) => String(s || '').toLowerCase().split('').map((c) => (c in TR ? TR[c] : c)).join('')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^(.{70}).+$/, (m, a) => a.replace(/-[^-]*$/, '')) || 'news';
const pathOf = (n, lang) => `${BASE[lang]}${n.id}-${slugOf(parts(n, lang).title)}`;
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const human = (d, lang) => {
  const x = new Date(new Date(d).toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' }));
  const m = T[lang].months[x.getMonth()];
  return lang === 'ru' ? `${x.getDate()} ${m} ${x.getFullYear()}` : `${m} ${x.getDate()}, ${x.getFullYear()}`;
};
const host = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };

// ---------- the owner's card look and the small markdown (the same rules as src/newsLook.tsx) ----------
const plain = (s) => String(s || '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^\s*(?:[-•]|\d{1,2}[.)])\s+/gm, '');
const inl = (s) => esc(s)
  .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, t, u) => `<a href="${u}" rel="nofollow noopener" target="_blank">${t}</a>`)
  .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\n]+)\*/g, '<i>$1</i>');
export function richHtml(text) {
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`<${list.k}>${list.items.map((x) => `<li>${x}</li>`).join('')}</${list.k}>`); list = null; } };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim();
    if (!l) { close(); continue; }
    const ul = l.match(/^[-•]\s+(.*)$/), ol = l.match(/^\d{1,2}[.)]\s+(.*)$/);
    const k = ul ? 'ul' : ol ? 'ol' : '';
    if (k) { if (!list || list.k !== k) { close(); list = { k, items: [] }; } list.items.push(inl((ul || ol)[1])); continue; }
    close(); out.push(`<p>${inl(l)}</p>`);
  }
  close();
  return out.join('');
}
const LOOK = {
  color: { gr: 'linear-gradient(135deg,#0b3d26,#1f6a3f)', hj: 'linear-gradient(135deg,#6b4a12,#b8862c)', hu: 'linear-gradient(135deg,#6a2c1b,#b4583a)', li: '#fffbf4', nt: 'linear-gradient(135deg,#0d1226,#22305e)' },
  icons: ['🌙', '🕋', '🕌', '📖', '🤲', '☪️', '🌍', '✨'],
  label: { urgent: ['Срочно', 'Urgent'], good: ['Хорошая новость', 'Good news'], official: ['Официально', 'Official'] },
};
const lookOf = (n) => (n.look && typeof n.look === 'object' ? n.look : {});

// ---------- the shell from the blog ----------
let SHELL = null;
function shell() {
  if (SHELL) return SHELL;
  for (const p of [new URL('../dist/news-shell.json', import.meta.url), join(process.cwd(), 'dist/news-shell.json')]) {
    try { SHELL = JSON.parse(readFileSync(p, 'utf8')); return SHELL; } catch { /* next */ }
  }
  throw new Error('no news shell');
}
const CSS = `<style>
.nw{max-width:760px;margin:0 auto;padding:22px 18px 40px}
.nw h1{font-family:'Cormorant Garamond',serif;font-size:40px;line-height:1.1;margin:6px 0 10px;color:var(--ink,#2b2219)}
.nw .lead{color:#6b5b47;font-size:16px;line-height:1.55;margin:0 0 22px}
.nw .crumbs{font-size:13px;color:#6b5b47}.nw .crumbs a{color:inherit}
.nw .pill{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#22305e;background:#e5e9f6;border-radius:999px;padding:3px 10px}
.nw .meta{font-size:13px;color:#6b5b47;margin:6px 0 0}
.nw-list{display:grid;gap:12px;margin:0;padding:0;list-style:none}
.nw-it a{display:block;text-decoration:none;color:inherit;background:#fffbf4;border:1px solid #e8dcc6;border-radius:16px;padding:14px 16px}
.nw-it a:hover{border-color:#22305e}
.nw-it h2{font-family:'Cormorant Garamond',serif;font-size:23px;line-height:1.2;margin:8px 0 6px}
.nw-it p{margin:0;color:#4a3d2f;font-size:15px;line-height:1.5}
.nw-art .hd{background:linear-gradient(135deg,#22305e,#3b4f8f);color:#fff;border-radius:20px;padding:22px 20px;margin:10px 0 18px}
.nw-art .hd .pill{background:rgba(255,255,255,.16);color:#fff}
.nw-art .hd h1{color:#fff;font-size:34px;margin:10px 0 6px}.nw-art .hd .meta{color:rgba(255,255,255,.8)}
.nw-art .tx{font-size:18px;line-height:1.65;color:#2b2219;margin:0 0 16px}.nw-art .tx p{margin:0 0 12px}.nw-art .tx.sp-tight p{margin:0 0 4px}.nw-art .tx.sp-loose p{margin:0 0 22px}
.nw-art .tx ul,.nw-art .tx ol{margin:0 0 12px;padding-left:22px}.nw-art .tx li{margin:0 0 4px}.nw-art .tx a{color:#22305e}
.nw-art .hd{position:relative;overflow:hidden}.nw-art .hd.sz-s h1{font-size:26px}.nw-art .hd.sz-l h1{font-size:42px}.nw-art .hd.ph{min-height:220px;display:flex;flex-direction:column;justify-content:flex-end}
.nw-art .hd.li{border:1.5px solid #e3cf9e}.nw-art .hd.li h1{color:#22305e}.nw-art .hd.li .pill{background:#f4ecdf;color:#7a5a14}.nw-art .hd.li .meta{color:#6b5b47}
.nw-art .hd .nic{position:absolute;right:18px;top:14px;font-size:44px;opacity:.9}
.nw-mean{background:#eef3ee;border-radius:14px;padding:12px 14px;margin:0 0 14px;font-size:16px;line-height:1.5}
.nw-dua{border:1px solid #e3cf9e;background:#fdf6e6;border-radius:14px;padding:12px 14px;margin:0 0 14px}
.nw-dua .ar{font-family:Amiri,serif;font-size:24px;direction:rtl;text-align:right;margin:0 0 4px}
.nw-srcs{font-size:14px;color:#6b5b47;margin:0 0 20px}.nw-srcs a{display:inline-block;margin:4px 6px 0 0;padding:4px 10px;border-radius:999px;background:#f4ecdf;color:#2b2219;text-decoration:none;font-weight:600}
.nw-tools{display:grid;gap:10px;margin:6px 0 22px}.nw-tools b{font-size:13px;color:#6b5b47;text-transform:uppercase;letter-spacing:.04em}
.nw-tools a{display:flex;justify-content:space-between;align-items:center;gap:10px;text-decoration:none;color:#fff;background:#0f5132;border-radius:14px;padding:13px 16px;font-weight:700}
.nw-app{background:#172019;color:#f1e8d8;border-radius:18px;padding:18px;margin:26px 0 0}.nw-app b{font-size:18px}.nw-app p{margin:6px 0 12px;color:#b9ac95;font-size:14px;line-height:1.5}
.nw-app a{display:inline-block;background:#d9ad55;color:#1b1208;font-weight:800;border-radius:12px;padding:10px 16px;text-decoration:none}
@media(max-width:440px){.top .brand span{display:none}}
.nw h3{font-size:15px;text-transform:uppercase;letter-spacing:.05em;color:#6b5b47;margin:28px 0 10px}
.nw-use{background:#fbf3df;border:1px solid #e3cf9e;border-radius:14px;padding:12px 14px;margin:0 0 14px;font-size:16px;line-height:1.5}.nw-use>b{display:block;font-size:17px}
.nw-use span{display:block;margin:8px 0 2px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#7a5a14}.nw-use ol{margin:0;padding-left:20px}
.nw-hubs{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:-8px 0 20px;font-size:14px;color:#6b5b47}.nw-hubs a{padding:6px 12px;border-radius:999px;background:#e5e9f6;color:#22305e;font-weight:700;text-decoration:none}
.nw-tab{width:100%;border-collapse:collapse;margin:0 0 22px;font-size:15px;background:#fffbf4;border:1px solid #e8dcc6;border-radius:14px;overflow:hidden}
.nw-tab th,.nw-tab td{text-align:left;padding:10px 12px;border-bottom:1px solid #efe5d3;vertical-align:top}.nw-tab th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#6b5b47;background:#f6eedf}
.nw-tab td a{color:#22305e;font-weight:600}.nw-tab td:last-child{white-space:nowrap;color:#6b5b47;font-size:13px}
@media(max-width:520px){.nw-tab td:last-child,.nw-tab th:last-child{display:none}}
</style>`;

function page(lang, { title, desc, canon, alt, other, type = 'website', ld = [], body, og = '/blog/og.png' }) {
  const s = shell()[lang];
  const fill = (h) => h.replace(/%%TITLE%%/g, esc(title)).replace(/%%DESC%%/g, esc(desc)).replace(/%%CANON%%/g, canon)
    .replace(/%%ALTRU%%/g, alt.ru).replace(/%%ALTEN%%/g, alt.en).replace(/%%OG%%/g, og).replace(/%%TYPE%%/g, type)
    .replace('%%EXTRA%%', CSS + ld.map(jsonld).join('\n')).replace(/%%OTHER%%/g, other);
  return fill(s.head) + fill(s.header) + `<main class="nw">${body}</main>` + s.footer;
}
const appBox = (lang) => `<div class="nw-app"><b>${T[lang].app}</b><p>${T[lang].appSub}</p><a href="/app/?news=1">${T[lang].open} →</a></div>`;
const crumbs = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
const card = (n, lang) => {
  const p = parts(n, lang);
  return `<li class="nw-it"><a href="${pathOf(n, lang)}"><span class="pill">${esc(TAG[n.tag]?.[lang === 'en' ? 1 : 0] || '')}</span><h2>${esc(p.title)}</h2><p>${esc(plain(p.text))}</p><div class="meta">${human(n.at, lang)}</div></a></li>`;
};

function listPage(lang, list) {
  const t = T[lang];
  const ld = [
    crumbs([[t.home, lang === 'en' ? '/en/' : '/'], [t.news, BASE[lang]]]),
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.title, description: t.desc, url: SITE + BASE[lang], inLanguage: lang, publisher: ORG,
      mainEntity: { '@type': 'ItemList', itemListElement: list.slice(0, 30).map((n, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + pathOf(n, lang), name: parts(n, lang).title })) } },
  ];
  const body = `<h1>${t.h1}</h1><p class="lead">${t.lead}</p>${hubLinks(lang, list)}`
    + (list.length ? `<ul class="nw-list">${list.map((n) => card(n, lang)).join('')}</ul>` : `<p class="lead">${t.empty}</p>`) + appBox(lang);
  return page(lang, { title: t.title, desc: t.desc, canon: BASE[lang], alt: BASE, other: lang === 'en' ? BASE.ru : BASE.en, ld, body });
}

function itemPage(lang, n, more) {
  const t = T[lang], p = parts(n, lang);
  const canon = pathOf(n, lang);
  const desc = plain(p.text || p.title).replace(/\s+/g, ' ').slice(0, 158);
  const srcs = (Array.isArray(n.srcs) ? n.srcs : []).filter((s) => s && /^https?:\/\//.test(s.u));
  const ul = usefulLinks(n, lang);
  const tools = ul.length ? [] : toolsOf(n);
  const u = n.u;
  const todo = u ? (lang === 'en' && u.todo_en?.length ? u.todo_en : u.todo || []) : [];
  const fact = u ? (lang === 'en' ? u.fact_en || u.fact : u.fact) : '';
  const ld = [
    crumbs([[t.home, lang === 'en' ? '/en/' : '/'], [t.news, BASE[lang]], [p.title, canon]]),
    { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: p.title.slice(0, 110), description: desc, inLanguage: lang,
      datePublished: new Date(n.at).toISOString(), dateModified: new Date(n.edited || n.at).toISOString(),
      mainEntityOfPage: { '@type': 'WebPage', '@id': SITE + canon }, url: SITE + canon, image: [SITE + '/blog/og.png'],
      articleSection: TAG[n.tag]?.[lang === 'en' ? 1 : 0], author: ORG, publisher: ORG,
      isBasedOn: srcs.map((s) => s.u), citation: srcs.map((s) => ({ '@type': 'CreativeWork', name: s.n, url: s.u })) },
  ];
  const lk = lookOf(n);
  const ph = lk.cover === 'photo' && n.photo;
  const img = ph ? `${SITE}/news/img/${n.id}` : SITE + '/blog/og.png';
  const bg = ph ? `linear-gradient(180deg,rgba(0,0,0,.1),rgba(0,0,0,.72)),url(/news/img/${n.id}) center/cover` : LOOK.color[lk.color] || '';
  const hdCls = `hd sz-${['s', 'm', 'l'].includes(lk.size) ? lk.size : 'm'}${lk.color === 'li' && !ph ? ' li' : ''}${ph ? ' ph' : ''}`;
  const hdStyle = bg ? ` style="background:${bg}"` : '';
  const icon = lk.cover === 'icon' && LOOK.icons.includes(lk.icon) ? `<span class="nic" aria-hidden="true">${lk.icon}</span>` : '';
  const label = LOOK.label[lk.label]?.[lang === 'en' ? 1 : 0] || TAG[n.tag]?.[lang === 'en' ? 1 : 0] || '';
  const sp = ['tight', 'normal', 'loose'].includes(lk.space) ? lk.space : 'normal';
  ld[1].image = [img];
  const dua = n.dua?.ar ? `<div class="nw-dua"><p class="ar" lang="ar">${esc(n.dua.ar)}</p><span>${esc(lang === 'en' ? n.dua.en || n.dua.ru : n.dua.ru || n.dua.en)}</span></div>` : '';
  const body = `<div class="crumbs"><a href="${BASE[lang]}">${t.back}</a></div>
<article class="nw-art"><div class="${hdCls}"${hdStyle}><span class="pill">Living Muslim News · ${esc(label)}</span><h1>${esc(p.title)}</h1><div class="meta"><time datetime="${new Date(n.at).toISOString()}">${human(n.at, lang)}</time></div>${icon}</div>
${p.text ? `<div class="tx sp-${sp}">${richHtml(p.text)}</div>` : ''}
${fact ? `<div class="nw-use"><b>${esc(fact)}</b>${todo.length ? `<span>${t.todo}</span><ol>${todo.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</div>` : ''}
${p.mean ? `<div class="nw-mean"><b>${t.mean}:</b> ${esc(p.mean)}</div>` : ''}
${dua}
${srcs.length ? `<div class="nw-srcs">${t.srcs}: ${srcs.map((s) => `<a href="${esc(s.u)}" rel="nofollow noopener" target="_blank">${esc(s.n || host(s.u))} ↗</a>`).join('')}</div>` : ''}
${ul.length ? `<div class="nw-tools"><b>${t.tool}</b>${ul.map(([h, l]) => `<a href="${h}"><span>${esc(l)}</span><span>›</span></a>`).join('')}</div>` : ''}
${tools.length ? `<div class="nw-tools"><b>${t.tool}</b>${tools.map((k) => `<a href="${lang === 'en' ? '/en' : ''}${TOOLS[k][0]}"><span>${TOOLS[k][lang === 'en' ? 2 : 1]}</span><span>›</span></a>`).join('')}</div>` : ''}
</article>
${appBox(lang)}
${more.length ? `<h3>${t.more}</h3><ul class="nw-list">${more.map((x) => card(x, lang)).join('')}</ul>` : ''}`;
  return page(lang, { title: `${p.title} · Living Muslim News`, desc, canon, alt: { ru: pathOf(n, 'ru'), en: pathOf(n, 'en') }, other: pathOf(n, lang === 'en' ? 'ru' : 'en'), type: 'article', ld, body, og: ph ? `/news/img/${n.id}` : undefined });
}

function hubPage(lang, key, list) {
  const h = HUBS[key], t = T[lang];
  const [h1, desc] = h[lang];
  const canon = `${BASE[lang]}${key}`;
  // The table: the newest fact for each country (the list is newest first).
  const rows = [];
  if (h.table) for (const n of list) if (n.u?.fact && !rows.some((r) => r.u.country === n.u.country)) rows.push(n);
  const name = (c) => (c && COUNTRY[c] ? COUNTRY[c][L(lang)] : lang === 'en' ? 'Worldwide' : 'Весь мир');
  const tk = h.tool;
  const ld = [
    crumbs([[t.home, lang === 'en' ? '/en/' : '/'], [t.news, BASE[lang]], [h1, canon]]),
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: h1, description: desc, url: SITE + canon, inLanguage: lang, publisher: ORG,
      mainEntity: { '@type': 'ItemList', itemListElement: list.slice(0, 30).map((n, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + pathOf(n, lang), name: parts(n, lang).title })) } },
  ];
  const table = rows.length ? `<table class="nw-tab"><thead><tr><th>${t.country}</th><th>${t.what}</th><th>${t.when}</th></tr></thead><tbody>${rows.map((n) => `<tr><td>${esc(name(n.u.country))}</td><td><a href="${pathOf(n, lang)}">${esc(lang === 'en' ? n.u.fact_en || n.u.fact : n.u.fact)}</a></td><td>${human(n.at, lang)}</td></tr>`).join('')}</tbody></table>` : '';
  const body = `<div class="crumbs"><a href="${BASE[lang]}">${t.back}</a></div><h1>${esc(h1)}</h1><p class="lead">${esc(desc)}</p>${table}
${TOOLS[tk] ? `<div class="nw-tools"><b>${t.tool}</b><a href="${lang === 'en' ? '/en' : ''}${TOOLS[tk][0]}"><span>${TOOLS[tk][lang === 'en' ? 2 : 1]}</span><span>›</span></a></div>` : ''}
${list.length ? `<h3>${t.hubNews}</h3><ul class="nw-list">${list.map((n) => card(n, lang)).join('')}</ul>` : `<p class="lead">${t.hubEmpty}</p>`}
${appBox(lang)}`;
  const html = page(lang, { title: `${h1} · Living Muslim News`, desc, canon, alt: { ru: `${BASE.ru}${key}`, en: `${BASE.en}${key}` }, other: `${BASE[lang === 'en' ? 'ru' : 'en']}${key}`, ld, body });
  // An empty collection is not for search yet.
  return list.length ? html : html.replace('<meta name="robots" content="index, follow, max-image-preview:large">', '<meta name="robots" content="noindex">');
}
/** Links to the collections that have news, for the list page. */
const hubLinks = (lang, list) => {
  const have = Object.keys(HUBS).filter((k) => list.some((n) => n.u?.topic === HUBS[k].topic));
  return have.length ? `<div class="nw-hubs"><b>${T[lang].hubs}:</b>${have.map((k) => `<a href="${BASE[lang]}${k}">${esc(HUBS[k][lang][0])}</a>`).join('')}</div>` : '';
};

function sitemap(list) {
  const u = (loc, mod, alts) => `<url><loc>${SITE}${loc}</loc><lastmod>${mod}</lastmod>${Object.entries(alts).map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${h}"/>`).join('')}</url>`;
  const newest = list[0] ? ymd(list[0].at) : ymd(Date.now());
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${u(BASE.ru, newest, BASE)}
${u(BASE.en, newest, BASE)}
${Object.keys(HUBS).map((k) => { const l = list.filter((n) => n.u?.topic === HUBS[k].topic); if (!l.length) return ''; const a = { ru: `${BASE.ru}${k}`, en: `${BASE.en}${k}` }; return `${u(a.ru, ymd(l[0].at), a)}\n${u(a.en, ymd(l[0].at), a)}\n`; }).join('')}${list.map((n) => { const a = { ru: pathOf(n, 'ru'), en: pathOf(n, 'en') }; return `${u(a.ru, ymd(n.edited || n.at), a)}\n${u(a.en, ymd(n.edited || n.at), a)}`; }).join('\n')}
</urlset>
`;
}

// GET /api/hit?news=list|item|map[&id=][&en=1] (rewrites in vercel.json).
export async function newsPage(req, res) {
  const q = req.query || {};
  const lang = q.en ? 'en' : 'ru';
  const cache = () => res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  try {
    if (q.news === 'img') {
      const id = Number(q.id);
      const r = Number.isFinite(id) && id > 0 ? await fetch(`${SB}/rest/v1/rpc/lm_news_photo`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: id }) }) : null;
      const x = r && r.ok ? await r.json() : null;
      if (!x?.b64 || !/^image\/(jpeg|png|webp)$/.test(x.mime)) { res.setHeader('Cache-Control', 'public, s-maxage=60'); return res.status(404).end(); }
      res.setHeader('Content-Type', x.mime); res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      return res.status(200).send(Buffer.from(x.b64, 'base64'));
    }
    if (q.news === 'map') {
      const list = await load(null, 500);
      cache(); res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.status(200).send(sitemap(list));
    }
    if (q.news === 'hub') {
      const key = String(q.h || '');
      if (!HUBS[key]) { res.setHeader('Location', BASE[lang]); return res.status(302).end(); }
      const list = await load(null, 100, { topic: HUBS[key].topic });
      cache(); res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(hubPage(lang, key, list));
    }
    if (q.news === 'item') {
      const id = Number(String(q.id || '').split('-')[0]);
      const [n] = Number.isFinite(id) && id > 0 ? await load(id, 1) : [];
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (!n) {
        res.setHeader('Cache-Control', 'public, s-maxage=60');
        const t = T[lang];
        return res.status(404).send(page(lang, { title: `${t.news} · Living Muslim`, desc: t.desc, canon: BASE[lang], alt: BASE, other: lang === 'en' ? BASE.ru : BASE.en,
          body: `<h1>${t.h1}</h1><p class="lead">${t.none}</p><p><a href="${BASE[lang]}">${t.all} →</a></p>` }).replace('<meta name="robots" content="index, follow, max-image-preview:large">', '<meta name="robots" content="noindex">'));
      }
      // One address per news item: an old or wrong slug goes to the right one.
      const want = pathOf(n, lang);
      if (`${BASE[lang]}${q.id}` !== want) { res.setHeader('Location', want); res.setHeader('Cache-Control', 'public, s-maxage=300'); return res.status(301).end(); }
      const more = (await load(null, 7)).filter((x) => x.id !== n.id).slice(0, 5);
      cache();
      return res.status(200).send(itemPage(lang, n, more));
    }
    const list = await load(null, 60);
    cache(); res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(listPage(lang, list));
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).send(`<!doctype html><meta charset="utf-8"><title>Living Muslim News</title><p style="font-family:sans-serif;padding:24px">${lang === 'en' ? 'News are not available right now. Please try again in a minute.' : 'Новости сейчас недоступны. Попробуй через минуту.'} <a href="/">Living Muslim</a></p>`);
  }
}
