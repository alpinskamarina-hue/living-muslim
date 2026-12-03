// Blog: blog/ru/*.md and blog/en/*.md become static pages at /blog/<slug>/ and /en/blog/<slug>/.
// Also writes sitemap.xml, robots.txt, llms.txt, RSS feeds and the «Из блога» block on the landing.
// Runs after scripts/landing.mjs (needs dist/index.html). No server functions. How to write: blog/README.md.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, cpSync } from 'node:fs';
import { marked } from 'marked';
import YAML from 'yaml';

const SITE = 'https://living-muslim.app';
const OUT = process.env.BLOG_OUT || 'dist';
const TODAY = new Date().toISOString().slice(0, 10);
const LANGS = ['ru', 'en'];
const BASE = { ru: '/blog/', en: '/en/blog/' };

const T = {
  ru: {
    blog: 'Блог', home: 'Главная', open: 'Открыть', min: 'мин', all: 'Все', find: 'Найти статью', nothing: 'Ничего не нашлось. Попробуйте другое слово.', soon: 'Первые статьи появятся здесь совсем скоро.',
    h1: 'Вера, которая живёт каждый день', lead: 'Практичные статьи о намазе, Коране, Рамадане, привычках и семье. Коротко, по делу, с источниками.',
    short: 'Коротко', toc: 'Содержание', faq: 'Частые вопросы', also: 'Читайте также', allPosts: '← Все статьи', other: 'This article in English →', otherIdx: 'Blog in English →',
    updated: 'обновлено', team: 'Редакция Living Muslim', tryE: 'Попробуй в Living Muslim', free: 'бесплатно',
    fromBlog: 'Из блога', fromH: 'Читайте, пока привычка растёт', allLink: 'Все статьи →', guide: 'Как пользоваться', app: 'Открыть приложение', privacy: 'Конфиденциальность',
    desc: 'Блог Living Muslim: практичные статьи о намазе, Коране, Рамадане, умре, привычках и семье.',
    months: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  },
  en: {
    blog: 'Blog', home: 'Home', open: 'Open app', min: 'min', all: 'All', find: 'Find an article', nothing: 'Nothing found. Try another word.', soon: 'The first articles are coming very soon.',
    h1: 'Faith that lives every day', lead: 'Practical articles on prayer, Quran, Ramadan, habits and family. Short, to the point, with sources.',
    short: 'In short', toc: 'Contents', faq: 'Frequently asked questions', also: 'Read next', allPosts: '← All articles', other: 'Эта статья на русском →', otherIdx: 'Блог на русском →',
    updated: 'updated', team: 'Living Muslim editorial team', tryE: 'Try it in Living Muslim', free: 'for free',
    fromBlog: 'From the blog', fromH: 'Read while the habit grows', allLink: 'All articles →', guide: 'How to use', app: 'Open the app', privacy: 'Privacy',
    desc: 'Living Muslim blog: practical articles on prayer, Quran, Ramadan, Umrah, habits and family.',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};

// «Попробуй в Living Muslim»: frontmatter `try:` picks the app section.
const TRY = {
  today: { url: '/app/', ru: ['Начни день с пяти намазов', 'Время намаза по твоему городу, мягкий азан и маленькие привычки вокруг каждого намаза. Без вины за пропуски.', 'Открыть «Сегодня»'], en: ['Start your day with the five prayers', 'Prayer times for your city, a gentle adhan and small habits around each prayer. No guilt for missed days.', 'Open Today'] },
  prayer: { url: '/app/', ru: ['Отмечай намазы и держи серию', 'Время намаза по твоему городу, азан с выбором чтеца, отметка фард и сунна-намазов. Серия без вины за пропуски.', 'Открыть намазы'], en: ['Track your prayers and keep a streak', 'Prayer times for your city, adhan with your favourite reciter, fard and sunnah tracking. A streak without guilt.', 'Open prayers'] },
  practice: { url: '/app/?tab=practice', ru: ['Всё для практики в одном месте', 'Коран, азкары, курсы, питание, халяль-сканер и многое другое. Выбирай своё и иди маленькими шагами.', 'Открыть «Практику»'], en: ['Everything for practice in one place', 'Quran, adhkar, courses, food, halal scanner and more. Pick yours and go in small steps.', 'Open Practice'] },
  quran: { url: '/app/?tab=practice', ru: ['Читай Коран каждый день', 'Перевод и транскрипция, 240 чтецов, цель по сурам и напоминание после намаза.', 'Открыть Коран'], en: ['Read the Quran every day', 'Translation and transliteration, 240 reciters, surah goals and a reminder after prayer.', 'Open the Quran'] },
  ramadan: { url: '/app/?tab=practice', ru: ['Режим Рамадана', 'Сухур и ифтар по твоему городу, план чтения Корана на месяц, дуа и садака каждый день.', 'Открыть Рамадан'], en: ['Ramadan mode', 'Suhoor and iftar for your city, a Quran plan for the month, daily dua and sadaqa.', 'Open Ramadan'] },
  habits: { url: '/app/', ru: ['Привычки вокруг пяти намазов', 'Маленькие шаги после каждого намаза, серия и напоминания. Без вины за пропуски.', 'Начать привычку'], en: ['Habits around the five prayers', 'Small steps after each prayer, streaks and reminders. No guilt for missed days.', 'Start a habit'] },
  goals: { url: '/app/?tab=goals', ru: ['Цели с шагами и прогрессом', 'Ставь цели, разбивай на шаги и смотри, как растёшь неделя за неделей.', 'Открыть «Цели»'], en: ['Goals with steps and progress', 'Set goals, break them into steps and see how you grow week by week.', 'Open Goals'] },
  circle: { url: '/app/?tab=circle', ru: ['Круг близких', 'Поддерживай друзей и семью: общая цель недели, просьба о дуа и чат.', 'Открыть «Круг»'], en: ['Your circle', 'Support friends and family: a shared weekly goal, dua requests and chat.', 'Open Circle'] },
  umrah: { url: '/app/?umrah', ru: ['Умра шаг за шагом', 'Подготовка, обряды по порядку, дуа и группа для поездки в одном месте.', 'Открыть Умру'], en: ['Umrah step by step', 'Preparation, rites in order, duas and your travel group in one place.', 'Open Umrah'] },
  newmuslim: { url: '/app/?path=new', ru: ['Новый путь', 'Для тех, кто недавно пришёл в Ислам: намаз по шагам, первые суры и поддержка.', 'Начать путь'], en: ['New path', 'For new Muslims: prayer step by step, first surahs and support.', 'Start the path'] },
  khutba: { url: '/app/?khutba', ru: ['Перевод хутбы в мечети', 'Живой перевод пятничной хутбы на твой язык прямо в телефоне.', 'Открыть перевод'], en: ['Live khutbah translation', 'Live translation of the Friday khutbah into your language on your phone.', 'Open translation'] },
  azkar: { url: '/app/?tab=practice', ru: ['Утренние и вечерние азкары', 'Азкары по одному, с переводом, транскрипцией и счётчиком.', 'Открыть азкары'], en: ['Morning and evening adhkar', 'Adhkar one by one, with translation, transliteration and a counter.', 'Open adhkar'] },
  food: { url: '/app/?tab=practice', ru: ['Питание и халяль-сканер', 'Калории по фото, режимы питания и проверка продуктов по штрихкоду.', 'Открыть «Питание»'], en: ['Food and halal scanner', 'Calories from a photo, eating plans and barcode product checks.', 'Open Food'] },
  books: { url: '/app/?tab=practice', ru: ['Книги с пересказом ИИ', 'Читай книгу как цель: пересказ глав, главное, схемы и карточки.', 'Открыть книги'], en: ['Books with AI summaries', 'Read a book as a goal: chapter summaries, key points, diagrams and cards.', 'Open books'] },
  sadaqa: { url: '/app/?tab=practice', ru: ['Садака каждый день', 'Маленькая садака по календарю, за близких и вместе с Кругом.', 'Открыть садаку'], en: ['Daily sadaqa', 'Small sadaqa on a schedule, for loved ones and with your circle.', 'Open sadaqa'] },
};
TRY.halal = TRY.food;

const COVERS = {
  c1: 'radial-gradient(420px 220px at 85% 0%, #2a8a59, transparent 70%), #0f5132',
  c2: 'radial-gradient(420px 220px at 20% 0%, #e7c477, transparent 70%), #b88a2c',
  c3: 'radial-gradient(420px 220px at 80% 0%, #3b6d8f, transparent 70%), #1d3b52',
  c4: 'radial-gradient(420px 220px at 30% 0%, #a5664a, transparent 70%), #6d3b2a',
  c5: 'radial-gradient(420px 220px at 70% 0%, #6c5a9e, transparent 70%), #33284f',
  c6: 'radial-gradient(420px 220px at 50% 0%, #4f9c8f, transparent 70%), #1f4a44',
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const slugify = (s) => strip(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 's';
const ymd = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? '').slice(0, 10));
const human = (d, l) => { const [y, m, dd] = ymd(d).split('-').map(Number); return l === 'ru' ? `${dd} ${T.ru.months[m - 1]} ${y}` : `${T.en.months[m - 1]} ${dd}, ${y}`; };
const jsonld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const coverCss = (p) => p.image ? `background:url('${esc(p.image)}') center/cover` : `background:${COVERS[p.cover] || COVERS.c1}`;

// ---------- read posts ----------
function load(lang) {
  const dir = `blog/${lang}`;
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md') && !x.startsWith('_')).sort()) {
    const raw = readFileSync(`${dir}/${f}`, 'utf8').replace(/^\uFEFF/, '');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) throw new Error(`blog/${lang}/${f}: нет блока --- в начале файла`);
    let fm;
    try { fm = YAML.parse(m[1]) || {}; } catch (e) { throw new Error(`blog/${lang}/${f}: ошибка в шапке: ${e.message}`); }
    const slug = String(fm.slug || f.replace(/\.md$/, '')).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    for (const k of ['title', 'description', 'date']) if (!fm[k]) throw new Error(`blog/${lang}/${f}: не заполнено поле ${k}`);
    if (fm.draft) continue;
    const date = ymd(fm.date);
    if (date > TODAY) continue; // scheduled: appears on the first build on/after its date
    out.push({ ...fm, lang, slug, date, updated: fm.updated ? ymd(fm.updated) : date, body: m[2], file: f, faq: Array.isArray(fm.faq) ? fm.faq : [] });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.title.localeCompare(b.title)));
}
const posts = { ru: load('ru'), en: load('en') };
const url = (p) => `${BASE[p.lang]}${p.slug}/`;
const pairOf = (p) => {
  const o = p.lang === 'ru' ? 'en' : 'ru';
  return p.pair ? posts[o].find((x) => x.slug === p.pair) : posts[o].find((x) => x.pair === p.slug);
};

// ---------- markdown ----------
function render(md) {
  const toc = [];
  const used = new Set();
  const r = new marked.Renderer();
  r.heading = function ({ tokens, depth }) {
    const text = this.parser.parseInline(tokens);
    let id = slugify(text); while (used.has(id)) id += '-2'; used.add(id);
    if (depth === 2) toc.push({ id, text: strip(text) });
    return `<h${depth} id="${id}">${text}</h${depth}>\n`;
  };
  r.link = function ({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens);
    const ext = /^https?:\/\//.test(href) && !href.startsWith(SITE);
    return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${ext ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
  };
  r.image = function ({ href, title, text }) {
    return `<img src="${esc(href)}" alt="${esc(text)}" loading="lazy" decoding="async"${title ? ` title="${esc(title)}"` : ''}>`;
  };
  r.table = ((orig) => function (t) { return `<div class="tbl">${orig.call(this, t)}</div>`; })(r.table);
  let html = marked.parse(md, { renderer: r, gfm: true });
  // Arabic-only paragraphs: right-to-left, Amiri.
  html = html.replace(/<p>([^<]*?)<\/p>/g, (all, t) => (/[\u0600-\u06FF]/.test(t) && !/[A-Za-zА-Яа-яЁё]/.test(t) ? `<p class="ar" dir="rtl" lang="ar">${t}</p>` : all));
  return { html, toc };
}

// ---------- shared chunks ----------
const LOGO = `<svg viewBox="0 0 160 100" width="40" height="25" aria-hidden="true"><path d="M6 72 H44 A18 18 0 0 1 80 72 H90 L97 16 L104 72 H120 L126 62 L132 72 H144" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="62" cy="40.5" r="7" fill="#d9ad55"/><circle cx="152" cy="72" r="8" fill="#d9ad55"/></svg>`;
const FAVICON = readFileSync('landing/index.html', 'utf8').match(/<link rel="icon"[^>]*>/)?.[0] || '';
const CSS = readFileSync('blog/_style.css', 'utf8').replace(/\s*\n\s*/g, '\n');

function head({ lang, title, desc, canon, alt, og, type = 'website', extra = '' }) {
  const alts = alt ? Object.entries(alt).map(([l, h]) => `<link rel="alternate" hreflang="${l}" href="${SITE}${h}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${SITE}${alt.ru || alt.en}">` : '';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${canon}">
${alts}
<meta name="theme-color" content="#0f5132">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Living Muslim">
<meta property="og:locale" content="${lang === 'ru' ? 'ru_RU' : 'en_US'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${canon}">
<meta property="og:image" content="${SITE}${og || '/blog/og.png'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="Living Muslim ${T[lang].blog}" href="${SITE}${BASE[lang]}feed.xml">
${FAVICON}
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cormorant+Garamond:wght@600;700&family=Manrope:wght@400;500;600;700;800&display=swap" media="print" onload="this.media='all'">
<style>${CSS}</style>
${extra}
<script defer src="/hit.js" data-page="blog"></script>
<script src="/ga.js" defer></script>
</head>
<body>`;
}

function header(lang, other) {
  const t = T[lang];
  return `<header class="top"><div class="wrap">
<a class="brand" href="${lang === 'ru' ? '/' : '/'}" aria-label="Living Muslim">${LOGO}<span>Living Muslim</span></a>
<nav><a class="blog-l on" href="${BASE[lang]}">${t.blog}</a><a class="lang" href="${other}" hreflang="${lang === 'ru' ? 'en' : 'ru'}" lang="${lang === 'ru' ? 'en' : 'ru'}">${lang === 'ru' ? 'EN' : 'RU'}</a><a class="btn gold" href="/app/">${t.open}</a></nav>
</div></header>`;
}

function footer(lang) {
  const t = T[lang];
  return `<footer><div class="wrap">
<span>© ${new Date().getFullYear()} Living Muslim</span>
<a href="${BASE[lang]}">${t.blog}</a><a href="/guide/">${t.guide}</a><a href="/privacy.html">${t.privacy}</a><a href="/app/">${t.app}</a>
</div></footer>
</body></html>`;
}

const ORG = { '@type': 'Organization', name: 'Living Muslim', url: SITE + '/', logo: { '@type': 'ImageObject', url: SITE + '/icon-512.png' } };
const crumbs = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + u })) });
const minutes = (p) => Math.max(1, Math.round(strip(marked.parse(p.body)).split(' ').length / 200));

function card(p, big = false) {
  const t = T[p.lang];
  const k = `<span class="k">${esc(p.tag || '')}</span>`;
  if (big) return `<a class="feat" href="${url(p)}" data-tag="${esc(p.tag || '')}" data-s="${esc((p.title + ' ' + p.description).toLowerCase())}">
<div class="cover" style="${coverCss(p)}">${p.tag ? `<span class="pill">${esc(p.tag)}</span>` : ''}</div>
<div class="t"><h2>${esc(p.title)}</h2><div class="meta">${human(p.date, p.lang)} · ${minutes(p)} ${t.min}</div><p>${esc(p.description)}</p></div></a>`;
  return `<a class="it" href="${url(p)}" data-tag="${esc(p.tag || '')}" data-s="${esc((p.title + ' ' + p.description).toLowerCase())}">
<div class="th" style="${coverCss(p)}"></div><div>${k}<h3>${esc(p.title)}</h3><div class="meta">${human(p.date, p.lang)} · ${minutes(p)} ${t.min}</div></div></a>`;
}

// ---------- index pages ----------
function indexPage(lang) {
  const t = T[lang], list = posts[lang];
  const tags = [...new Set(list.map((p) => p.tag).filter(Boolean))];
  const other = lang === 'ru' ? BASE.en : BASE.ru;
  const ld = [
    crumbs([[t.home, '/'], [t.blog, BASE[lang]]]),
    { '@context': 'https://schema.org', '@type': 'Blog', name: `Living Muslim · ${t.blog}`, description: t.desc, url: SITE + BASE[lang], inLanguage: lang, publisher: ORG,
      blogPost: list.slice(0, 30).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: SITE + url(p), datePublished: p.date, dateModified: p.updated })) },
  ];
  return head({ lang, title: `${t.blog} Living Muslim · ${t.h1}`, desc: t.desc, canon: BASE[lang], alt: { ru: BASE.ru, en: BASE.en }, extra: ld.map(jsonld).join('\n') })
    + header(lang, other) + `
<main class="wrap narrow">
<nav class="crumbs" aria-label="breadcrumbs"><a href="/">${t.home}</a> › <span>${t.blog}</span></nav>
<div class="bh"><p class="eyebrow">${t.blog}</p><h1>${t.h1}</h1><p class="lead">${t.lead}</p></div>
${list.length > 3 ? `<label class="search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="${t.find}" aria-label="${t.find}"></label>` : ''}
${tags.length > 1 ? `<div class="tags" id="tags"><button class="on" data-t="">${t.all}</button>${tags.map((g) => `<button data-t="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
<div id="posts">
${list[0] ? card(list[0], true) : ''}
<div class="list">${list.slice(1).map((p) => card(p)).join('\n')}</div>
</div>
<p class="none" id="none" hidden>${t.nothing}</p>
${list.length ? '' : `<p class="soon">${t.soon}</p>`}
<p class="lnav"><a href="${other}">${t.otherIdx}</a></p>
</main>
<script>
(function(){var q=document.getElementById('q'),tg=document.getElementById('tags'),cur='',none=document.getElementById('none');
function run(){var s=(q&&q.value||'').trim().toLowerCase(),n=0;document.querySelectorAll('#posts [data-s]').forEach(function(a){var ok=(!cur||a.getAttribute('data-tag')===cur)&&(!s||a.getAttribute('data-s').indexOf(s)>=0);a.hidden=!ok;if(ok)n++;});none.hidden=n>0;}
if(q)q.addEventListener('input',run);
if(tg)tg.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;cur=b.getAttribute('data-t');tg.querySelectorAll('button').forEach(function(x){x.classList.toggle('on',x===b);});run();});})();
</script>
` + footer(lang);
}

// ---------- article ----------
function articlePage(p) {
  const t = T[p.lang], lang = p.lang;
  const pair = pairOf(p);
  const { html, toc } = render(p.body);
  const alt = pair ? { [lang]: url(p), [pair.lang]: url(pair) } : null;
  const og = p.image && p.image.startsWith('/') ? p.image : undefined;
  const tr = TRY[p.try] || TRY.today;
  const [tryH, tryP, tryB] = p.try_title ? [p.try_title, p.try_text || tr[lang][1], p.try_button || tr[lang][2]] : tr[lang];
  const tryUrl = p.try_url || tr.url;
  const related = [...posts[lang].filter((x) => x !== p && x.tag && x.tag === p.tag), ...posts[lang].filter((x) => x !== p && x.tag !== p.tag)].slice(0, 3);
  const ld = [
    crumbs([[t.home, '/'], [t.blog, BASE[lang]], [p.title, url(p)]]),
    { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description, inLanguage: lang,
      datePublished: p.date, dateModified: p.updated, mainEntityOfPage: SITE + url(p), url: SITE + url(p), image: SITE + (og || '/blog/og.png'),
      author: p.author ? { '@type': 'Person', name: p.author } : ORG, publisher: ORG, articleSection: p.tag || undefined,
      keywords: Array.isArray(p.keywords) ? p.keywords.join(', ') : p.keywords || undefined, wordCount: strip(html).split(' ').length },
  ];
  if (p.faq.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: strip(f.q), acceptedAnswer: { '@type': 'Answer', text: strip(marked.parseInline(String(f.a))) } })) });
  const faqHtml = p.faq.length ? `<h2 id="faq">${t.faq}</h2><div class="faq">${p.faq.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><div>${marked.parse(String(f.a))}</div></details>`).join('')}</div>` : '';
  const tocItems = [...toc, ...(p.faq.length ? [{ id: 'faq', text: t.faq }] : [])];
  return head({ lang, title: p.seo_title || `${p.title} · Living Muslim`, desc: p.description, canon: url(p), alt, og, type: 'article',
    extra: ld.map(jsonld).join('\n') + `\n<meta property="article:published_time" content="${p.date}">\n<meta property="article:modified_time" content="${p.updated}">` })
    + header(lang, pair ? url(pair) : (lang === 'ru' ? BASE.en : BASE.ru)) + `
<main class="wrap narrow">
<nav class="crumbs" aria-label="breadcrumbs"><a href="/">${t.home}</a> › <a href="${BASE[lang]}">${t.blog}</a>${p.tag ? ` › <span>${esc(p.tag)}</span>` : ''}</nav>
<article class="art">
<p class="eyebrow">${p.tag ? esc(p.tag) + ' · ' : ''}${minutes(p)} ${t.min}</p>
<h1>${esc(p.title)}</h1>
<div class="by"><i>LM</i><div><b>${esc(p.author || t.team)}</b><br><time datetime="${p.date}">${human(p.date, lang)}</time>${p.updated !== p.date ? ` · ${t.updated} <time datetime="${p.updated}">${human(p.updated, lang)}</time>` : ''}</div></div>
${p.image ? `<img class="hero-img" src="${esc(p.image)}" alt="${esc(p.image_alt || p.title)}" fetchpriority="high">` : ''}
${p.answer ? `<div class="ans"><b>${t.short}</b>${marked.parseInline(String(p.answer))}</div>` : ''}
${tocItems.length > 2 ? `<nav class="toc" aria-label="${t.toc}"><div class="h">${t.toc}</div>${tocItems.map((x, i) => `<a href="#${x.id}">${i + 1}. ${esc(x.text)}</a>`).join('')}</nav>` : ''}
<div class="body">${html}</div>
<aside class="try"><div class="e">${t.tryE}</div><h3>${esc(tryH)}</h3><p>${esc(tryP)}</p><a class="btn gold" href="${esc(tryUrl)}">${esc(tryB)} ${t.free}</a></aside>
${faqHtml}
</article>
${related.length ? `<section class="rel"><h2>${t.also}</h2><div class="list">${related.map((x) => card(x)).join('\n')}</div></section>` : ''}
<p class="lnav">${pair ? `<a href="${url(pair)}" hreflang="${pair.lang}">${t.other}</a>` : ''}<a href="${BASE[lang]}">${t.allPosts}</a></p>
</main>
` + footer(lang);
}

// ---------- write ----------
const w = (path, s) => { mkdirSync(path.replace(/\/[^/]*$/, ''), { recursive: true }); writeFileSync(path, s); };
for (const lang of LANGS) {
  w(`${OUT}${BASE[lang]}index.html`, indexPage(lang));
  for (const p of posts[lang]) w(`${OUT}${url(p)}index.html`, articlePage(p));
  const t = T[lang];
  w(`${OUT}${BASE[lang]}feed.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Living Muslim · ${t.blog}</title><link>${SITE}${BASE[lang]}</link><description>${esc(t.desc)}</description><language>${lang}</language>
${posts[lang].slice(0, 50).map((p) => `<item><title>${esc(p.title)}</title><link>${SITE}${url(p)}</link><guid>${SITE}${url(p)}</guid><pubDate>${new Date(p.date + 'T08:00:00Z').toUTCString()}</pubDate><description>${esc(p.description)}</description></item>`).join('\n')}
</channel></rss>`);
}
if (existsSync('blog/img')) cpSync('blog/img', `${OUT}/blog/img`, { recursive: true });
cpSync('blog/og.png', `${OUT}/blog/og.png`);

// sitemap
const urlTag = (loc, lastmod, alts) => `<url><loc>${SITE}${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${alts ? Object.entries(alts).map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${h}"/>`).join('') : ''}</url>`;
const all = [...posts.ru, ...posts.en];
const newest = all.reduce((m, p) => (p.updated > m ? p.updated : m), '');
writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlTag('/', TODAY)}
${urlTag('/guide/', TODAY)}
${urlTag(BASE.ru, newest || TODAY, { ru: BASE.ru, en: BASE.en })}
${urlTag(BASE.en, newest || TODAY, { ru: BASE.ru, en: BASE.en })}
${all.map((p) => { const q = pairOf(p); return urlTag(url(p), p.updated, q ? { [p.lang]: url(p), [q.lang]: url(q) } : null); }).join('\n')}
</urlset>
`);

writeFileSync(`${OUT}/robots.txt`, `User-agent: *
Allow: /
Disallow: /api/
Disallow: /investors/

Sitemap: ${SITE}/sitemap.xml
`);

// llms.txt (https://llmstxt.org): a plain map of the site for AI assistants and AI search.
writeFileSync(`${OUT}/llms.txt`, `# Living Muslim

> Living Muslim is a free web app for Muslims (Russian and English) that builds daily habits around the five prayers: prayer times and adhan, Quran with 240 reciters, morning and evening adhkar, Ramadan mode, Umrah guide, goals, courses, halal food scanner, an AI helper, and a private "Circle" of family and friends for mutual support. No ads, no guilt for missed days. Website: ${SITE}/ · App: ${SITE}/app/

## Pages
- [Landing](${SITE}/): what the app does, pricing, FAQ (RU/EN)
- [How to use](${SITE}/guide/): guide to every section of the app
- [Blog, Russian](${SITE}${BASE.ru}): ${T.ru.desc}
- [Blog, English](${SITE}${BASE.en}): ${T.en.desc}

## Articles (English)
${posts.en.map((p) => `- [${p.title}](${SITE}${url(p)}): ${p.description}`).join('\n') || '- (soon)'}

## Статьи (русский)
${posts.ru.map((p) => `- [${p.title}](${SITE}${url(p)}): ${p.description}`).join('\n') || '- (скоро)'}
`);

// «Из блога» on the landing: 2 newest posts per language, before FAQ.
const landing = `${OUT}/index.html`;
if (existsSync(landing)) {
  const block = LANGS.filter((l) => posts[l].length).map((l) => { const t = T[l]; return `<section class="bl-s" lang="${l}"><div class="wrap">
<p class="eyebrow">${t.fromBlog}</p><h2>${t.fromH}</h2>
<div class="bl-grid">${posts[l].slice(0, 2).map((p) => `<a class="bl-card" href="${url(p)}"><span class="bl-th" style="${coverCss(p)}"></span><span><span class="bl-k">${esc(p.tag || '')}</span><h3>${esc(p.title)}</h3></span></a>`).join('')}</div>
<a class="bl-all" href="${BASE[l]}">${t.allLink}</a></div></section>`; }).join('\n');
  writeFileSync(landing, readFileSync(landing, 'utf8').replace('<!--BLOG-LATEST-->', block));
}
console.log(`blog: ${posts.ru.length} ru, ${posts.en.length} en → ${BASE.ru}, ${BASE.en}, sitemap.xml, robots.txt, llms.txt`);
