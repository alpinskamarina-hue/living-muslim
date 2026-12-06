// Living Muslim News on the open site (06.12, Ильгиз: «давай» for SEO). Helper of api/hit.js, not its own function.
//   /news, /en/news                  the list of news the owner published (Хабар wrote them, the owner pressed «Опубликовать»)
//   /news/<id>-<slug>, /en/news/...  one news item: own retelling, «Что это значит для тебя», sources, a tool of the site
//   /news-sitemap.xml                every news page for Google (robots.txt points to it)
// Rendered here on request from supabase/news-public.sql, inside the blog's head/header/footer (dist/news-shell.json,
// written by scripts/blog.mjs). Cached on Vercel's edge for 5 minutes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
const BASE = { ru: '/news/', en: '/en/news/' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const ORG = { '@type': 'Organization', name: 'Living Muslim', url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/icon-512.png' } };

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
async function load(id, limit) {
  const r = await fetch(`${SB}/rest/v1/rpc/lm_news_public`, {
    method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: id ?? null, p_limit: limit }),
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
.nw-art .tx{font-size:18px;line-height:1.65;color:#2b2219;margin:0 0 16px}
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
</style>`;

function page(lang, { title, desc, canon, alt, other, type = 'website', ld = [], body }) {
  const s = shell()[lang];
  const fill = (h) => h.replace(/%%TITLE%%/g, esc(title)).replace(/%%DESC%%/g, esc(desc)).replace(/%%CANON%%/g, canon)
    .replace(/%%ALTRU%%/g, alt.ru).replace(/%%ALTEN%%/g, alt.en).replace(/%%OG%%/g, '/blog/og.png').replace(/%%TYPE%%/g, type)
    .replace('%%EXTRA%%', CSS + ld.map(jsonld).join('\n')).replace(/%%OTHER%%/g, other);
  return fill(s.head) + fill(s.header) + `<main class="nw">${body}</main>` + s.footer;
}
const appBox = (lang) => `<div class="nw-app"><b>${T[lang].app}</b><p>${T[lang].appSub}</p><a href="/app/?news=1">${T[lang].open} →</a></div>`;
const crumbs = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
const card = (n, lang) => {
  const p = parts(n, lang);
  return `<li class="nw-it"><a href="${pathOf(n, lang)}"><span class="pill">${esc(TAG[n.tag]?.[lang === 'en' ? 1 : 0] || '')}</span><h2>${esc(p.title)}</h2><p>${esc(p.text)}</p><div class="meta">${human(n.at, lang)}</div></a></li>`;
};

function listPage(lang, list) {
  const t = T[lang];
  const ld = [
    crumbs([[t.home, lang === 'en' ? '/en/' : '/'], [t.news, BASE[lang]]]),
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.title, description: t.desc, url: SITE + BASE[lang], inLanguage: lang, publisher: ORG,
      mainEntity: { '@type': 'ItemList', itemListElement: list.slice(0, 30).map((n, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + pathOf(n, lang), name: parts(n, lang).title })) } },
  ];
  const body = `<h1>${t.h1}</h1><p class="lead">${t.lead}</p>`
    + (list.length ? `<ul class="nw-list">${list.map((n) => card(n, lang)).join('')}</ul>` : `<p class="lead">${t.empty}</p>`) + appBox(lang);
  return page(lang, { title: t.title, desc: t.desc, canon: BASE[lang], alt: BASE, other: lang === 'en' ? BASE.ru : BASE.en, ld, body });
}

function itemPage(lang, n, more) {
  const t = T[lang], p = parts(n, lang);
  const canon = pathOf(n, lang);
  const desc = (p.text || p.title).replace(/\s+/g, ' ').slice(0, 158);
  const srcs = (Array.isArray(n.srcs) ? n.srcs : []).filter((s) => s && /^https?:\/\//.test(s.u));
  const tools = toolsOf(n);
  const ld = [
    crumbs([[t.home, lang === 'en' ? '/en/' : '/'], [t.news, BASE[lang]], [p.title, canon]]),
    { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: p.title.slice(0, 110), description: desc, inLanguage: lang,
      datePublished: new Date(n.at).toISOString(), dateModified: new Date(n.edited || n.at).toISOString(),
      mainEntityOfPage: { '@type': 'WebPage', '@id': SITE + canon }, url: SITE + canon, image: [SITE + '/blog/og.png'],
      articleSection: TAG[n.tag]?.[lang === 'en' ? 1 : 0], author: ORG, publisher: ORG,
      isBasedOn: srcs.map((s) => s.u), citation: srcs.map((s) => ({ '@type': 'CreativeWork', name: s.n, url: s.u })) },
  ];
  const dua = n.dua?.ar ? `<div class="nw-dua"><p class="ar" lang="ar">${esc(n.dua.ar)}</p><span>${esc(lang === 'en' ? n.dua.en || n.dua.ru : n.dua.ru || n.dua.en)}</span></div>` : '';
  const body = `<div class="crumbs"><a href="${BASE[lang]}">${t.back}</a></div>
<article class="nw-art"><div class="hd"><span class="pill">Living Muslim News · ${esc(TAG[n.tag]?.[lang === 'en' ? 1 : 0] || '')}</span><h1>${esc(p.title)}</h1><div class="meta"><time datetime="${new Date(n.at).toISOString()}">${human(n.at, lang)}</time></div></div>
${p.text ? `<p class="tx">${esc(p.text)}</p>` : ''}
${p.mean ? `<div class="nw-mean"><b>${t.mean}:</b> ${esc(p.mean)}</div>` : ''}
${dua}
${srcs.length ? `<div class="nw-srcs">${t.srcs}: ${srcs.map((s) => `<a href="${esc(s.u)}" rel="nofollow noopener" target="_blank">${esc(s.n || host(s.u))} ↗</a>`).join('')}</div>` : ''}
${tools.length ? `<div class="nw-tools"><b>${t.tool}</b>${tools.map((k) => `<a href="${lang === 'en' ? '/en' : ''}${TOOLS[k][0]}"><span>${TOOLS[k][lang === 'en' ? 2 : 1]}</span><span>›</span></a>`).join('')}</div>` : ''}
</article>
${appBox(lang)}
${more.length ? `<h3>${t.more}</h3><ul class="nw-list">${more.map((x) => card(x, lang)).join('')}</ul>` : ''}`;
  return page(lang, { title: `${p.title} · Living Muslim News`, desc, canon, alt: { ru: pathOf(n, 'ru'), en: pathOf(n, 'en') }, other: pathOf(n, lang === 'en' ? 'ru' : 'en'), type: 'article', ld, body });
}

function sitemap(list) {
  const u = (loc, mod, alts) => `<url><loc>${SITE}${loc}</loc><lastmod>${mod}</lastmod>${Object.entries(alts).map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${h}"/>`).join('')}</url>`;
  const newest = list[0] ? ymd(list[0].at) : ymd(Date.now());
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${u(BASE.ru, newest, BASE)}
${u(BASE.en, newest, BASE)}
${list.map((n) => { const a = { ru: pathOf(n, 'ru'), en: pathOf(n, 'en') }; return `${u(a.ru, ymd(n.edited || n.at), a)}\n${u(a.en, ymd(n.edited || n.at), a)}`; }).join('\n')}
</urlset>
`;
}

// GET /api/hit?news=list|item|map[&id=][&en=1] (rewrites in vercel.json).
export async function newsPage(req, res) {
  const q = req.query || {};
  const lang = q.en ? 'en' : 'ru';
  const cache = () => res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  try {
    if (q.news === 'map') {
      const list = await load(null, 500);
      cache(); res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.status(200).send(sitemap(list));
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
