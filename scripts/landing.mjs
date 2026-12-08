// After the app build: the landing becomes the site root, the app moves to /app/.
import { copyFileSync, mkdirSync, renameSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('dist/app', { recursive: true });
renameSync('dist/index.html', 'dist/app/index.html');
for (const f of readdirSync('dist')) if (/^quran-.*\.json$/.test(f)) copyFileSync(`dist/${f}`, `dist/app/${f}`);
copyFileSync('landing/index.html', 'dist/index.html');
// Legal pages (06.12.2026): privacy, terms (with payments and refunds), community rules, contacts.
// One shell (landing/legal/shell.html) + RU/EN body per page. Company details live here, in one place.
// Served at /privacy, /terms, /rules, /contacts (rewrites in vercel.json) and the old /privacy.html.
{
  const CO = {
    CO_RU: '«НАВО МОТЪРС БЪЛГАРИЯ» ЕООД', CO_EN: 'NAVO MOTORS BULGARIA EOOD', EIK: '200117125',
    ADDR_RU: 'ул. «Брегова» № 39, 9101 гр. Бяла, обл. Варна, Болгария', ADDR_EN: '39 Bregova St., 9101 Byala, Varna Province, Bulgaria',
    MGR_RU: 'Илгиз Юсупов', MGR_EN: 'Ilgiz Yusupov',
    HELLO: 'hello@living-muslim.app', ADMIN: 'admin@living-muslim.app',
    DATE_RU: '6 декабря 2026', DATE_EN: '6 December 2026',
  };
  const PAGES = [
    ['privacy', 'Конфиденциальность', 'Privacy', 'Какие данные хранит Living Muslim, где и зачем. Privacy policy of Living Muslim.'],
    ['terms', 'Условия использования', 'Terms of Use', 'Условия использования Living Muslim, оплата и возврат. Terms of use, payments and refunds.'],
    ['rules', 'Правила сообщества', 'Community Rules', 'Правила общения в кругах, чатах и постах Living Muslim. Community rules.'],
    ['contacts', 'Контакты', 'Contacts', 'Почта и реквизиты компании, которая ведёт Living Muslim. Contacts and company details.'],
  ];
  const shell = readFileSync('landing/legal/shell.html', 'utf8');
  const fill = (h) => h.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => { if (!(k in CO)) throw new Error(`legal: unknown ${m}`); return CO[k]; });
  for (const [slug, ru, en, desc] of PAGES) {
    const docs = `<div class="docs">${PAGES.map(([s, r, e]) => `<a href="/${s}"${s === slug ? ' class="on"' : ''}><span lang="ru">${r}</span><span lang="en">${e}</span></a>`).join('')}</div>`;
    const foot = `<div class="foot"><p lang="ru">Living Muslim — продукт ${CO.CO_RU} (${CO.CO_EN}), ЕИК ${CO.EIK}, ${CO.ADDR_RU}.</p><p lang="en">Living Muslim is a product of ${CO.CO_EN}, company no. (EIK) ${CO.EIK}, ${CO.ADDR_EN}.</p><p><a href="mailto:${CO.HELLO}">${CO.HELLO}</a> · <a href="mailto:${CO.ADMIN}">${CO.ADMIN}</a></p></div>`;
    const body = readFileSync(`landing/legal/${slug}.html`, 'utf8');
    let page = shell.replace('{{TITLE}}', `${ru} · ${en}`).replace('{{DESC}}', desc).replace('{{SLUG}}', slug).replace('{{DOCS}}', docs);
    page += `\n${body}\n${foot}\n</main>\n<script>var l='';try{l=localStorage.getItem('lm.lang')}catch(e){}if(/[?&]lang=en/.test(location.search))l='en';if(/[?&]lang=ru/.test(location.search))l='ru';document.documentElement.dataset.l = (l || (/^ru|^uk|^be|^kk/i.test(navigator.language) ? 'ru' : 'en'));</script>\n<script src="/hit.js" data-page="${slug}" defer></script>\n<script src="/ga.js" defer></script>\n</body>\n</html>\n`;
    page = fill(page);
    writeFileSync(`dist/${slug}.html`, page);
  }
}
mkdirSync('dist/guide', { recursive: true });
copyFileSync('landing/guide.html', 'dist/guide/index.html');
mkdirSync('dist/investors', { recursive: true });
copyFileSync('landing/investors.html', 'dist/investors/index.html');
copyFileSync('landing/investors-deck.pdf', 'dist/investors/LivingMuslim-deck-q7m4x2.pdf');

// Pricing lives on its own page /pricing/ (04.12.2026): hidden while there are no payments.
// Not linked from anywhere, noindex. Built from the landing's head, header, sign-up block and footer
// plus landing/pricing-section.html, so it always matches the landing's look.
{
  const land = readFileSync('landing/index.html', 'utf8');
  const cut = (from, to) => { const i = land.indexOf(from), j = land.indexOf(to, i); if (i < 0 || j < 0) throw new Error(`pricing: not found ${from}`); return land.slice(i, j); };
  const rep = (h, from, to) => { if (!h.includes(from)) throw new Error(`pricing: not found ${from.slice(0, 60)}`); return h.split(from).join(to); };
  let head = land.slice(0, land.indexOf('</header>') + '</header>'.length);
  head = head.replace(/<link rel="(canonical|alternate)"[^>]*>\n/g, '').replace(/<script type="application\/ld\+json">.*<\/script>\n/, '');
  head = rep(head, '<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">');
  head = head.replace(/<title>[^<]*<\/title>/, '<title>Living Muslim · Тарифы · Pricing</title>');
  head = rep(head, "if (q.has('home')) return;", 'return; // the pricing page never redirects to the app');
  head = head.replace(/href="#/g, 'href="/#');
  const join = cut('<section class="final" id="join">', '<footer>');
  let tail = land.slice(land.indexOf('<footer>'));
  tail = rep(tail, 'data-page="landing"', 'data-page="pricing"');
  mkdirSync('dist/pricing', { recursive: true });
  writeFileSync('dist/pricing/index.html', `${head}\n<main id="top">\n${readFileSync('landing/pricing-section.html', 'utf8')}\n${join}</main>\n${tail}`);
}

// Tools page /services and /en/services (04.12.2026): every service that opens without signing in.
// Built like /pricing/ from the landing's head, header and footer plus landing/services-section.html.
// Unlike the landing it never sends returning users to the app: the page is for trying things.
{
  const land = readFileSync('landing/index.html', 'utf8');
  const rep = (h, from, to) => { if (!h.includes(from)) throw new Error(`services: not found ${from.slice(0, 60)}`); return h.split(from).join(to); };
  const TT = {
    ru: { title: 'Сервисы для мусульман без регистрации · Living Muslim', desc: 'Бесплатно и без регистрации: время намаза для любого города, кибла, Коран с чтецами, азкары, гид по умре, калории по фото, халяль-сканер, закят, покупки, книги, курсы и тесты.', og: 'Сервисы · Living Muslim' },
    en: { title: 'Free Muslim tools, no sign-up · Living Muslim', desc: 'Free, no sign-up: prayer times for any city, qibla, the Quran with reciters, adhkar, an umrah guide, calories by photo, halal scanner, zakat, shopping list, books, courses and tests.', og: 'Tools · Living Muslim' },
  };
  for (const l of ['ru', 'en']) {
    const t = TT[l], path = l === 'en' ? '/en/services' : '/services';
    let head = land.slice(0, land.indexOf('</header>') + '</header>'.length);
    head = head.replace(/<link rel="(canonical|alternate)"[^>]*>\n/g, '').replace(/<meta property="og:[^>]*>\n/g, '').replace(/<meta name="twitter:card"[^>]*>\n/, '').replace(/<script type="application\/ld\+json">.*<\/script>\n/, '');
    head = head.replace(/<title>[^<]*<\/title>/, `<title>${t.title}</title>`);
    head = head.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${t.desc}">`);
    head = rep(head, '<meta name="apple-mobile-web-app-title" content="Living Muslim">', [
      `<meta name="apple-mobile-web-app-title" content="${l === 'en' ? 'Muslim tools' : 'Сервисы'}">`,
      `<link rel="canonical" href="https://living-muslim.app${path}">`,
      '<link rel="alternate" hreflang="ru" href="https://living-muslim.app/services">',
      '<link rel="alternate" hreflang="en" href="https://living-muslim.app/en/services">',
      '<link rel="alternate" hreflang="x-default" href="https://living-muslim.app/services">',
      '<meta property="og:type" content="website">', '<meta property="og:site_name" content="Living Muslim">',
      `<meta property="og:title" content="${t.og}">`, `<meta property="og:description" content="${t.desc}">`,
      `<meta property="og:url" content="https://living-muslim.app${path}">`,
      `<meta property="og:image" content="https://living-muslim.app/api/hit?svc=img&amp;s=services${l === 'en' ? '&amp;en=1' : ''}">`,
      '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
      '<meta name="twitter:card" content="summary_large_image">',
    ].join('\n'));
    head = rep(head, "if (q.has('home')) return;", 'return; // the tools page never sends people on to the app');
    if (l === 'en') head = rep(head, '<html lang="ru" data-l="ru">', '<html lang="en" data-l="en">');
    head = head.replace(/href="#/g, 'href="/#');
    head = rep(head, '<a class="svc-l" href="/services"', '<a class="svc-l on" aria-current="page" href="/services"');
    let tail = land.slice(land.indexOf('<footer>'));
    tail = rep(tail, 'data-page="landing"', 'data-page="services"');
    // The language flags switch between /services and /en/services, and the title follows.
    tail = rep(tail, 'var EN_PATH = /^\\/en\\/?$/.test(location.pathname);', 'var EN_PATH = /^\\/en\\/services\\/?$/.test(location.pathname);');
    tail = rep(tail, "var want = l === 'en' ? '/en/' : '/';", "var want = l === 'en' ? '/en/services' : '/services';");
    tail = rep(tail, "if ((location.pathname === '/' || EN_PATH) && location.pathname !== want) {", "if (/^\\/(en\\/)?services\\/?$/.test(location.pathname) && location.pathname !== want) {");
    tail = rep(tail, "document.title = l === 'en' ? 'Living Muslim · habits around the five daily prayers' : 'Living Muslim · привычки вокруг пяти намазов';", `document.title = l === 'en' ? ${JSON.stringify(TT.en.title)} : ${JSON.stringify(TT.ru.title)};`);
    const out = l === 'en' ? 'dist/en/services' : 'dist/services';
    mkdirSync(out, { recursive: true });
    writeFileSync(`${out}/index.html`, `${head}\n<main id="top">\n${readFileSync('landing/services-section.html', 'utf8')}</main>\n${tail}`);
  }
}
console.log('landing at /, app at /app/, hidden pricing at /pricing/, tools at /services');
