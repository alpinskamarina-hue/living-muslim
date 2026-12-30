// After the app build: the landing becomes the site root, the app moves to /app/.
import * as BZ from '../src/business.js';
import * as TB from '../src/tibb.js';
import { copyFileSync, existsSync, mkdirSync, renameSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('dist/app', { recursive: true });
renameSync('dist/index.html', 'dist/app/index.html');
for (const f of readdirSync('dist')) if (/^quran-.*\.json$/.test(f)) copyFileSync(`dist/${f}`, `dist/app/${f}`);
// Landing tokens (13.12.2026): {{P:<svc>:<m|y|q|once>}} and {{P:familyN}} come from src/storePrices.json (the same file the app
// reads), {{ICON:<key>}} becomes the brand service icon from src/components/SvcIcon.tsx. So prices and icons are never typed twice.
const PRICES = JSON.parse(readFileSync('src/storePrices.json', 'utf8'));
{
  // api/_crypto.js charges from its own STORE table: stop the build if it drifts from storePrices.json.
  const cr = readFileSync('api/_crypto.js', 'utf8');
  for (const [svc, pr] of Object.entries(PRICES)) {
    if (svc.startsWith('_') || typeof pr !== 'object' || svc === 'umrah') continue;
    for (const [per, eur] of Object.entries(pr)) {
      const m = cr.match(new RegExp(`'${svc}:${per}':\\s*([\\d.]+)`));
      if (!m || Number(m[1]) !== eur) throw new Error(`prices: api/_crypto.js STORE '${svc}:${per}' is ${m ? m[1] : 'missing'}, storePrices.json says ${eur}`);
    }
  }
}
{
  // Сафир's posts in groups say «сейчас бесплатно» while PAY_ON is off: stop the build if his rules forgot the switch.
  const on = (f, k) => (readFileSync(f, 'utf8').match(new RegExp(`export const ${k} = (true|false)`)) || [])[1];
  if (on('src/svcStore.ts', 'PAY_ON') !== on('src/safirGroupsRules.js', 'GRP_PAY_ON')) throw new Error('prices: PAY_ON of src/svcStore.ts and GRP_PAY_ON of src/safirGroupsRules.js differ');
}
const ICONS = (() => {
  const src = readFileSync('src/components/SvcIcon.tsx', 'utf8');
  const grp = JSON.parse(src.match(/const GRP[^=]*=\s*(\{[^;]*\});/)[1].replace(/'/g, '"').replace(/(\w+):/g, '"$1":'));
  const i = src.indexOf('const I:'), body = src.slice(src.indexOf('{', i), src.indexOf('\n};', i) + 2);
  return { grp, I: JSON.parse(body) };
})();
const icon = (k) => {
  const it = ICONS.I[k]; if (!it) throw new Error(`landing: no service icon ${k}`);
  const [c1, c2] = ICONS.grp[it[0]], id = `lmsi-${k}`;
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" rx="17" fill="url(#${id})"/><path d="M10 64V34C10 20 21 11 32 6c11 5 22 14 22 28v30z" fill="#fff" opacity=".07"/><rect x=".75" y=".75" width="62.5" height="62.5" rx="16.5" fill="none" stroke="#e8c170" stroke-opacity=".35" stroke-width="1.5"/>${it[1]}</svg>`;
};
const eur = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const fillLanding = (h) => h
  .replace(/\{\{P:familyN\}\}/g, String(PRICES.familyN))
  .replace(/\{\{P:(\w+):(\w+)\}\}/g, (m, svc, per) => { const v = PRICES[svc]?.[per]; if (typeof v !== 'number') throw new Error(`landing: no price ${m}`); return eur(v); })
  .replace(/\{\{ICON:(\w+)\}\}/g, (m, k) => icon(k));
writeFileSync('dist/index.html', fillLanding(readFileSync('landing/index.html', 'utf8')));
// Legal pages (06.12.2026): privacy, terms (with payments and refunds), community rules, contacts.
// One shell (landing/legal/shell.html) + RU/EN body per page. Company details live here, in one place.
// Served at /privacy, /terms, /rules, /contacts (rewrites in vercel.json) and the old /privacy.html.
{
  const CO = {
    CO_RU: '«НАВО МОТЪРС БЪЛГАРИЯ» ЕООД', CO_EN: 'NAVO MOTORS BULGARIA EOOD', EIK: '200117125',
    ADDR_RU: 'ул. «Брегова» № 39, 9101 гр. Бяла, обл. Варна, Болгария', ADDR_EN: '39 Bregova St., 9101 Byala, Varna Province, Bulgaria',
    MGR_RU: 'Илгиз Юсупов', MGR_EN: 'Ilgiz Yusupov',
    HELLO: 'hello@living-muslim.app', ADMIN: 'admin@living-muslim.app',
    DATE_RU: '8 декабря 2026', DATE_EN: '8 December 2026',
    PRIV_RU: '29 декабря 2026', PRIV_EN: '29 December 2026',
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
    const foot = `<div class="foot"><p lang="ru">Living Muslim ведёт ${CO.CO_RU}, ЕИК ${CO.EIK}, Болгария.</p><p lang="en">Living Muslim is run by ${CO.CO_EN}, company no. ${CO.EIK}, Bulgaria.</p><p><a href="mailto:${CO.HELLO}">${CO.HELLO}</a> · <a href="mailto:${CO.ADMIN}">${CO.ADMIN}</a></p></div>`;
    const body = readFileSync(`landing/legal/${slug}.html`, 'utf8');
    let page = shell.replace('{{TITLE}}', ru).replace('{{DESC}}', desc).replace('{{SLUG}}', slug).replace('{{DOCS}}', docs);
    page += `\n${body}\n${foot}\n</main>\n<script>var l='';try{l=localStorage.getItem('lm.lang')}catch(e){}if(/[?&]lang=en/.test(location.search))l='en';if(/[?&]lang=ru/.test(location.search))l='ru';document.documentElement.dataset.l = (l || (/^ru|^uk|^be|^kk/i.test(navigator.language) ? 'ru' : 'en'));if(document.documentElement.dataset.l==='en'){document.documentElement.lang='en';document.title='${en} · Living Muslim';document.querySelector('.lflags').setAttribute('aria-label','Language')}</script>\n<script src="/hit.js" data-page="${slug}" defer></script>\n<script src="/ga.js" defer></script>\n</body>\n</html>\n`;
    page = fill(page);
    writeFileSync(`dist/${slug}.html`, page);
  }
}
mkdirSync('dist/guide', { recursive: true });
copyFileSync('landing/guide.html', 'dist/guide/index.html');
mkdirSync('dist/investors', { recursive: true });
writeFileSync('dist/investors/index.html', fillLanding(readFileSync('landing/investors.html', 'utf8')));
copyFileSync('landing/investors-deck.pdf', 'dist/investors/LivingMuslim-deck-q7m4x2.pdf');

// /pricing/ (old Pro/Ultra page) is gone since 13.12.2026: vercel.json sends it to /#store.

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
// Language mini-apps' own landings (13.12.2026, mockups approved): /arabic + /en/arabic, and /english (Russian only:
// it teaches English to Russian speakers). Same head, header and footer as /services; the buttons open the mini-app
// at /<svc>/app (the service page that used to live at /<svc>).
const lineIcon = (page) => { const src = readFileSync(`src/components/${page}.tsx`, 'utf8'); return (k) => { const m = src.match(new RegExp(`[{,\\s]${k}: '(M[^']+)'`)); if (!m) throw new Error(`landing: no line icon ${k}`); return `<svg class="li" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${m[1]}"/></svg>`; }; };
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const T = (p) => `<span lang="ru">${esc(p[0])}</span><span lang="en">${esc(p[1])}</span>`;
// The situations of /business come from src/business.js and its line icons from the app's screen: {{BIZ:tabs}}, {{BIZ:all}}, {{LI:<icon>}}.
const bizFill = (h) => {
  if (!h.includes('{{BIZ:')) return h;
  const li = lineIcon('BusinessPage');
  const ul = (l) => `<ul>${l.map((x) => `<li>${T(x)}</li>`).join('')}</ul>`;
  const say = (k) => { const q = BZ.SAID[k]; return `<p class="bz-say">${T(q.t)}<small>${T(q.g === 'quran' ? q.src : q.src.map((x, i) => `${x} · ${BZ.GRADES[q.g][i]}`))}</small></p>`; };
  const card = (c) => `${say(c.say[0])}<div class="bz-yn"><div class="y"><b>${T(['Можно', 'Allowed'])}</b>${ul(c.yes)}</div><div class="n"><b>${T(['Нельзя', 'Not allowed'])}</b>${ul(c.no)}</div></div>${c.dis ? `<div class="bz-dis"><b>${T(['Учёные расходятся', 'Scholars differ'])}</b> ${T(c.dis.q)}${c.dis.a.map((a) => `<p><b>${T(a[0])}.</b> ${T(a[1])} <small>${T(a[2])}</small></p>`).join('')}</div>` : ''}${c.src.length ? `<p class="bz-src">${T(['Источник:', 'Source:'])} ${c.src.map((k) => T(BZ.SRC[k].t)).join('; ')}</p>` : ''}<p class="bz-src"><a href="/business/${c.s}" data-en="/en/business/${c.s}">${T(['Что сделать, шаг за шагом →', 'What to do, step by step →'])}</a></p>`;
  const tabs = `<div class="bz-tabs" role="tablist">${BZ.TILES.map(([s, t], i) => `<button type="button" role="tab" id="bz-t${i}" aria-controls="bz-p${i}" aria-selected="${!i}">${li(BZ.CARD[s].ic)}${T(t ?? BZ.CARD[s].t)}</button>`).join('')}</div>\n${BZ.TILES.map(([s], i) => `<div class="bz-pan" role="tabpanel" id="bz-p${i}" aria-labelledby="bz-t${i}"${i ? ' hidden' : ''}><h3>${T(BZ.CARD[s].t)}</h3>${card(BZ.CARD[s])}</div>`).join('\n')}`;
  const shown = BZ.TILES.map(([s]) => s), rest = BZ.CARDS.filter((c) => !shown.includes(c.s));
  const all = `<details class="bz-all"><summary>${T([`Ещё ${rest.length} ситуаций`, `${rest.length} more situations`])}</summary><div class="bz-in">${BZ.GROUPS.map((g) => `<h3>${T([g[1], g[2]])}</h3>${rest.filter((c) => c.g === g[0]).map((c) => `<details><summary>${T(c.t)}</summary><div>${card(c)}</div></details>`).join('')}`).join('')}</div></details>`;
  return h.replace('{{BIZ:tabs}}', () => tabs).replace('{{BIZ:all}}', () => all).replace(/\{\{LI:(\w+)\}\}/g, (m, k) => li(k));
};
// /tibb: {{TIB:sos|tabs|all|kit|claims|dua}} from src/tibb.js. The app asks the age and the signs first; here nobody asks, so everything
// those questions would warn about stands in the red box of the card.
const tibFill = (h) => {
  if (!h.includes('{{TIB:')) return h;
  const li = lineIcon('TibbPage'), dot = (t) => (/[.!?…»]$/.test(t) ? t : `${t}.`), P2 = (p) => T(p.map(dot));
  const say = (k) => { const q = TB.SAID[k]; return `<p class="bz-say">${T(q.t)}<small>${T(q.g === 'quran' ? q.src : q.src.map((x, i) => `${x} · ${TB.GRADES[q.g][i]}`))}</small></p>`; };
  const warn = (c) => {
    if (!c.danger) return [];
    let all = [{}]; for (const q of c.ask ?? []) all = [...all, ...all.flatMap((a) => q.o.map((o) => ({ ...a, [q.id]: o[0] })))];
    return [...new Map(all.map((a) => c.danger(a)).filter((d) => d && !/^Измерь/.test(d.t[0])).map((d) => [d.d[0], d])).values()].sort((a, b) => (a.l === 'now' ? 0 : 1) - (b.l === 'now' ? 0 : 1));
  };
  const card = (c) => `<div class="tl-red">${c.red ? `<p><b>${T(['Срочно к врачу или 112, если:', 'See a doctor at once or call 112 if:'])}</b> ${P2(c.red)}</p>` : ''}${warn(c).map((d) => `<p>${P2(d.d)}</p>`).join('')}<p><b>${T(['Покажись врачу, если:', 'See a doctor if:'])}</b> ${P2(c.doc)}</p></div>${say(c.say[0])}<b>${T(['Что сделать сейчас', 'What to do now'])}</b><ul class="tl-do">${c.do.map((d) => `<li><b>${T(d[1])}:</b> ${P2(d[2])}</li>`).join('')}</ul>${c.note ? `<p class="tl-note"><b>${T(c.note[0].map(dot))}</b> ${T(c.note[1])}</p>` : ''}<p class="bz-src"><a href="/tibb/${c.s}" data-en="/en/tibb/${c.s}">${T(['Открыть с дуа и всеми хадисами →', 'Open with the duas and all the hadith →'])}</a></p>`;
  const top = ['zhar', 'kashel', 'zhivot-u-rebyonka', 'golova', 'ustalost', 'trevoga'].map((s) => TB.CARD[s]), rest = TB.CARDS.filter((c) => !top.includes(c));
  const out = {
    sos: () => `<details class="tl-sos"><summary>${T(['Очень плохо прямо сейчас? Когда звонить 112', 'Very unwell right now? When to call 112'])}</summary><div><ul>${TB.SOS.map((x) => `<li>${T(x)}</li>`).join('')}</ul><a href="tel:112">${T(['Позвонить 112', 'Call 112'])}</a><p>${T(['112 работает в Европе, России и многих других странах. Если у тебя другой номер, звони по нему.', '112 works in Europe, Russia and many other countries. If your number is different, call that one.'])}</p></div></details>`,
    tabs: () => `<div class="bz-tabs" role="tablist">${top.map((c, i) => `<button type="button" role="tab" id="bz-t${i}" aria-controls="bz-p${i}" aria-selected="${!i}">${li(c.ic)}${T(c.t)}</button>`).join('')}</div>\n${top.map((c, i) => `<div class="bz-pan" role="tabpanel" id="bz-p${i}" aria-labelledby="bz-t${i}"${i ? ' hidden' : ''}><h3>${T(c.t)}</h3>${card(c)}</div>`).join('\n')}`,
    all: () => `<details class="bz-all"><summary>${T([`Ещё ${rest.length} ситуаций`, `${rest.length} more situations`])}</summary><div class="bz-in">${TB.GROUPS.map((g) => `<h3>${T([g[1], g[2]])}</h3>${rest.filter((c) => c.g === g[0]).map((c) => `<details><summary>${T(c.t)}</summary><div>${card(c)}</div></details>`).join('')}`).join('')}</div></details>`,
    kit: () => `<div class="tl-kit">${TB.REMS.map((r) => `<details><summary>${li(r.ic)}<span><b>${T(r.t)}</b><small>${T(r.l)}</small></span></summary><div><div class="tl-red" style="margin:0"><b>${T(['Кому нельзя:', 'Who must avoid it:'])}</b> ${P2(r.no)}</div>${say(r.say[0])}<ul class="tl-do">${r.use.map((u) => `<li><b>${T([u[0], u[1]])}:</b> ${P2([u[2], u[3]])}</li>`).join('')}</ul>${r.note ? `<p class="tl-note">${T(r.note)}</p>` : ''}</div></details>`).join('')}</div>`,
    claims: () => `<div class="tl-cl">${TB.CLAIMS.filter((c) => c.g === 'not' || (c.g === 'weak' && !c.dis) || TB.CLAIMS.indexOf(c) === 0).map((c) => `<div><p>${T(c.t)}</p><b${c.g === 'ok' ? '' : ' class="w"'}>${T(TB.GRADES[c.g])}</b><small>${T(c.d)}</small></div>`).join('')}</div>`,
    dua: () => { const d = TB.TDUA.heal; return `<div class="tl-du"><p class="ar" lang="ar" dir="rtl">${esc(d.ar)}</p><p>${T(d.tr)}</p><p><b>${T(d.m)}</b></p><small>${T(d.src.map((x, i) => `${dot(d.how[i])} ${x}`))}</small></div>`; },
  };
  return h.replace(/\{\{TIB:(\w+)\}\}/g, (m, k) => out[k]()).replace(/\{\{LI:(\w+)\}\}/g, (m, k) => li(k));
};
// /jobs: only the line icons; the ads come live from /api/hit?svc=jobs.
const jobFill = (h) => (h.includes('{{LI:') ? h.replace(/\{\{LI:(\w+)\}\}/g, (m, k) => lineIcon('BusinessPage')(k)) : h);
const LANG_LANDINGS = {
  arabic: {
    langs: ['ru', 'en'], icon: ['Арабский', 'Arabic'], svcName: ['Арабский по дням', 'Arabic day by day'],
    ru: { title: 'Арабский для намаза и Корана по 10 минут в день · Living Muslim', desc: 'Учи арабский с нуля: буквы, 30 уроков фусхи A1 со звуком, слова Фатихи и намаза, карточки и практика речи. Понимай намаз и Коран, общайся с мусульманами мира. Сейчас бесплатно.', og: 'Арабский по 10 минут в день · Living Muslim' },
    en: { title: 'Arabic for prayer and the Quran, 10 minutes a day · Living Muslim', desc: 'Learn Arabic from zero: letters, 30 Fusha A1 lessons with audio, the words of Al-Fatiha and the prayer, cards and speaking practice. Understand your prayer, talk with Muslims worldwide. Free now.', og: 'Arabic, 10 minutes a day · Living Muslim' },
  },
  nikah: {
    langs: ['ru', 'en'], icon: ['Никах', 'Nikah'], svcName: ['Никах', 'Nikah'], signedApp: true, marks: true,
    ru: { title: 'Никах по сунне: анкеты мусульман рядом, знакомство при вали · Living Muslim', desc: 'Найди мужа или жену для никаха: анкеты мусульман рядом, знакомство в комнате при вали, 10 главных вопросов, номер скрыт до обоюдного «Обменяться», этапы до никаха. Анкета бесплатно.', og: 'Никах по сунне · Living Muslim' },
    en: { title: 'Nikah the Sunnah way: Muslim profiles near you, meet with the wali · Living Muslim', desc: 'Find a husband or wife for nikah: profiles of Muslims near you, a room to get to know each other with the wali, 10 key questions, your number hidden until you both tap Exchange, stages up to the nikah. Free profile.', og: 'Nikah the Sunnah way · Living Muslim' },
  },
  umrah: {
    langs: ['ru', 'en'], icon: ['Умра', 'Umrah'], svcName: ['Умра', 'Umrah'], stateKey: 'umrah',
    ru: { title: 'Умра своими силами: путь за 40 дней, группа, гиды, обряды · Living Muslim', desc: 'Собери умру сам или с группой из своего круга: путь со сроками за 40 дней до вылета, документы, проверенные гиды в Мекке и Медине, обряды шаг за шагом со счётчиком тавафа и саи. Не агентство. Бесплатно.', og: 'Умра своими силами · Living Muslim' },
    en: { title: 'Umrah on your own: a 40-day path, group, guides, rites · Living Muslim', desc: 'Plan umrah yourself or with a group from your circle: a path with deadlines 40 days before the flight, documents, verified guides in Makkah and Madinah, the rites step by step with a tawaf and saʿi counter. Not an agency. Free.', og: 'Umrah on your own · Living Muslim' },
  },
  food: {
    langs: ['ru', 'en'], icon: ['Питание', 'Food'], svcName: ['Питание', 'Food'], signedApp: true,
    ru: { title: 'Питание по сунне: личный план халяль, калории по фото, без диет · Living Muslim', desc: 'Ешь так, чтобы хватало сил на намаз, работу и семью: личный план из халяль-блюд под бюджет и время намаза, калории по фото или голосом, правило трети, посты по сунне, тренд веса. «Мера» бесплатно.', og: 'Питание по сунне · Living Muslim' },
    en: { title: 'Eating by the sunnah: a halal personal plan, calories by photo, no diets · Living Muslim', desc: 'Eat so you have strength for prayer, work and family: a personal plan of halal meals for your budget and prayer times, calories by photo or voice, the rule of a third, sunnah fasts, weight trend. “Measure” is free.', og: 'Eating by the sunnah · Living Muslim' },
  },
  books: {
    langs: ['ru', 'en'], icon: ['Книги', 'Books'], svcName: ['Книги с ИИ', 'Books with AI'], signedApp: true,
    ru: { title: 'Книги с ИИ: читай и помни — пересказ глав, карточки, карта книги · Living Muslim', desc: 'Читай свои книги PDF, EPUB, TXT и свободную библиотеку по 10 минут в день: пересказ главы, главное, карта книги, 3 вопроса и карточки для повторения, «Спросить» по книге. Читалка бесплатно.', og: 'Книги с ИИ: читай и помни · Living Muslim' },
    en: { title: 'Books with AI: read and remember — chapter retellings, cards, book map · Living Muslim', desc: 'Read your own PDF, EPUB, TXT books and the free library 10 minutes a day: chapter retellings, key points, a book map, 3 questions and review cards, Ask about the book. The reader is free.', og: 'Books with AI: read and remember · Living Muslim' },
  },
  workout: {
    langs: ['ru', 'en'], icon: ['Тренировки', 'Workouts'], svcName: ['Тренировки', 'Workouts'], signedApp: true,
    ru: { title: 'Тренировки дома по 12 минут: таймер с голосом, «как правильно», серия недели · Living Muslim', desc: 'Сила для поклонения, семьи и работы: тренировки дома без инвентаря по 12 минут, таймер говорит голосом, живое фото «как правильно», цель недели и серия, мягкие тренировки для сестёр, сон, вода и посты сунны. Бесплатно.', og: 'Тренировки дома по 12 минут · Living Muslim' },
    en: { title: 'Home workouts in 12 minutes: a voice timer, “how to do it”, a weekly streak · Living Muslim', desc: 'Strength for worship, family and work: home workouts with no equipment in 12 minutes, a timer that speaks, live photos of how to do it, a weekly goal and streak, gentle workouts for sisters, sleep, water and sunnah fasts. Free.', og: 'Home workouts in 12 minutes · Living Muslim' },
  },
  mentor: {
    langs: ['ru', 'en'], icon: ['Наставник', 'Mentor'], svcName: ['Наставник', 'Mentor'],
    ru: { title: 'Наставник: личный помощник по умре, Корану, арабскому и книгам · Living Muslim', desc: 'Один помощник для всех целей: выбери умру, Коран, арабский, книгу, питание или тренировки. Наставник составит план по намазам, напишет первым, проверит и подстроит. Сейчас бесплатно.', og: 'Наставник: один помощник для всех целей · Living Muslim' },
    en: { title: 'Mentor: a personal helper for umrah, the Quran, Arabic and books · Living Muslim', desc: 'One helper for all your goals: choose umrah, the Quran, Arabic, a book, food or workouts. The Mentor makes a plan around your prayers, writes first, checks in and adjusts. Free now.', og: 'Mentor: one helper for all your goals · Living Muslim' },
  },
  business: { // 30.12.2026
    langs: ['ru', 'en'], icon: ['Бизнес', 'Business'], svcName: ['Исламский бизнес', 'Islamic business'], signedApp: true,
    ru: { title: 'Исламский бизнес: что можно в торговле и сделках, а чего нельзя · Living Muslim', desc: 'Кредит, инвестор, рассрочка, партнёр, сотрудники, акции и закят с бизнеса: 20 ситуаций с аятами, хадисами и решениями Академии фикха. Проверка сделки за минуту и черновики договоров.', og: 'Исламский бизнес: проверь сделку до подписи' },
    en: { title: 'Islamic business: what is allowed in trade and deals and what is not · Living Muslim', desc: 'A loan, an investor, instalments, a partner, staff, shares and business zakat: 20 situations with ayahs, hadith and Fiqh Academy resolutions. A one-minute deal check and contract drafts.', og: 'Islamic business: check a deal before you sign' },
  },
  jobs: { // 30.12.2026
    langs: ['ru', 'en'], icon: ['Работа', 'Jobs'], svcName: ['Работа', 'Jobs'], signedApp: true,
    ru: { title: 'Работа для мусульман: вакансии и фриланс без харама и обмана · Living Muslim', desc: 'Сантехник, электрик, водитель, повар, дизайнер, программист, переводчик. Собираем вакансии с открытых площадок, скрываем алкоголь, азартные игры, проценты и обман, помогаем спросить о намазе и написать письмо. Поиск бесплатный.', og: 'Работа без харама и обмана' },
    en: { title: 'Halal jobs for Muslims: vacancies and freelance work without scams · Living Muslim', desc: 'Plumber, electrician, driver, cook, designer, developer, translator. We gather jobs from open platforms, hide alcohol, gambling, interest and scams, and help you ask about prayer and write the letter. Free search.', og: 'Work without haram or scams' },
  },
  tibb: { // 30.12.2026
    langs: ['ru', 'en'], icon: ['Медицина ﷺ', 'Tibb'], svcName: ['Медицина Пророка ﷺ', 'Prophetic medicine'], signedApp: true,
    ru: { title: 'Медицина Пророка ﷺ: что делать, если дома кто-то заболел · Living Muslim', desc: 'Жар у ребёнка, кашель, живот, бессонница, тревога: 20 ситуаций. Когда к врачу, хадис с источником, что сделать дома и дуа. Мёд, чёрный тмин, хиджама: кому нельзя. Бесплатно.', og: 'Медицина Пророка ﷺ: если дома кто-то заболел' },
    en: { title: 'Prophetic medicine: what to do when someone at home is ill · Living Muslim', desc: 'A child with a fever, a cough, tummy ache, no sleep, worry: 20 situations. When to see a doctor, the hadith with its source, what to do at home and the dua. Honey, black seed, cupping: who must avoid them. Free.', og: 'Prophetic medicine: when someone at home is ill' },
  },
  ai: {
    langs: ['ru', 'en'], noGuest: true, icon: ['ChatGPT и Claude', 'ChatGPT & Claude'], svcName: ['Living Muslim в ChatGPT и Claude', 'Living Muslim in ChatGPT and Claude'],
    ru: { title: 'Living Muslim в ChatGPT и Claude: время намаза, кибла, азкары, закят', desc: 'Как добавить Living Muslim в ChatGPT и Claude: один адрес, без регистрации. Время намаза в 1 259 городах, кибла, Рамадан 2027, азкары и закят со ссылкой для проверки.', og: 'Living Muslim в ChatGPT и Claude' },
    en: { title: 'Living Muslim in ChatGPT and Claude: prayer times, qibla, adhkar, zakat', desc: 'How to add Living Muslim to ChatGPT and Claude: one address, no sign-up. Prayer times in 1,259 cities, qibla, Ramadan 2027, adhkar and zakat, with a link to check.', og: 'Living Muslim in ChatGPT and Claude' },
  },
  games: { // 29.12.2026: the children's game, for parents who come from outside
    langs: ['ru', 'en'], noGuest: true, noMeet: true, ogImg: true, icon: ['Город света', 'City of Light'], svcName: ['Детские игры', 'Kids’ games'],
    ru: { title: '«Город света»: 3D-игра для мусульманских детей 6–9 лет, без рекламы и музыки · Living Muslim', desc: 'Бесплатная исламская 3D-игра для детей 6–9 лет: построить мечеть, сад, мост и рынок, узнать арабские буквы, доли и счёт. Прямо в браузере, без регистрации, рекламы и музыки.', og: '«Город света»: город, который зажигает твой ребёнок' },
    en: { title: 'City of Light: a 3D game for Muslim kids 6–9, no ads, no music · Living Muslim', desc: 'A free Islamic 3D game for children aged 6–9: build a mosque, a garden, a bridge and a market, learn Arabic letters, fractions and counting. In the browser, no sign-up, no ads, no music.', og: 'City of Light: a city your child lights up' },
  },
  about: {
    langs: ['ru', 'en'], noGuest: true, noMeet: true, icon: ['О Living Muslim', 'About Living Muslim'], svcName: ['О Living Muslim', 'About Living Muslim'],
    ru: { title: 'О Living Muslim: кто делает приложение, зачем и что бесплатно', desc: 'Living Muslim: бесплатное приложение для мусульман на русском и английском. Кто его делает и зачем, что бесплатно, где хранятся данные и как нам написать.', og: 'О Living Muslim' },
    en: { title: 'About Living Muslim: who makes the app, why, and what is free', desc: 'Living Muslim is a free app for Muslims in English and Russian. Who makes it and why, what is free, where your data stays and how to write to us.', og: 'About Living Muslim' },
  },
  english: {
    langs: ['ru'], icon: ['Английский', 'English'], svcName: ['Английский по дням', 'English day by day'],
    ru: { title: 'Английский разговорный по 10 минут в день, с ИИ-собеседником · Living Muslim', desc: 'Заговори по-английски с нуля: 30 уроков A1 по ситуациям со звуком, разговор с ИИ-собеседником, «Скажи это по-английски», ситуация недели. Для работы, бизнеса, поездок и умры. Сейчас бесплатно.', og: 'Английский по 10 минут в день · Living Muslim' },
  },
};
for (const [svc, cfg] of Object.entries(LANG_LANDINGS)) {
  const land = readFileSync('landing/index.html', 'utf8');
  const rep = (h, from, to) => { if (!h.includes(from)) throw new Error(`${svc}: not found ${from.slice(0, 60)}`); return h.split(from).join(to); };
  const both = cfg.langs.includes('en');
  for (const l of cfg.langs) {
    const t = cfg[l], path = l === 'en' ? `/en/${svc}` : `/${svc}`;
    let head = land.slice(0, land.indexOf('</header>') + '</header>'.length);
    head = head.replace(/<link rel="(canonical|alternate)"[^>]*>\n/g, '').replace(/<meta property="og:[^>]*>\n/g, '').replace(/<meta name="twitter:card"[^>]*>\n/, '').replace(/<script type="application\/ld\+json">.*<\/script>\n/, '');
    head = head.replace(/<title>[^<]*<\/title>/, `<title>${t.title}</title>`);
    head = head.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${t.desc}">`);
    head = rep(head, '<meta name="apple-mobile-web-app-title" content="Living Muslim">', [
      `<meta name="apple-mobile-web-app-title" content="${cfg.icon[l === 'en' ? 1 : 0]}">`,
      `<link rel="canonical" href="https://living-muslim.app${path}">`,
      ...(both ? [`<link rel="alternate" hreflang="ru" href="https://living-muslim.app/${svc}">`, `<link rel="alternate" hreflang="en" href="https://living-muslim.app/en/${svc}">`, `<link rel="alternate" hreflang="x-default" href="https://living-muslim.app/${svc}">`] : []),
      '<meta property="og:type" content="website">', '<meta property="og:site_name" content="Living Muslim">',
      `<meta property="og:title" content="${t.og}">`, `<meta property="og:description" content="${t.desc}">`,
      `<meta property="og:url" content="https://living-muslim.app${path}">`,
      `<meta property="og:image" content="https://living-muslim.app/${cfg.ogImg ? `${svc}-page/og-${l}.jpg` : existsSync(`public/svc-page/og-${svc}-${l}.jpg`) ? `svc-page/og-${svc}-${l}.jpg` : `api/hit?svc=img&amp;s=${svc}${l === 'en' ? '&amp;en=1' : ''}`}">`,
      '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
      '<meta name="twitter:card" content="summary_large_image">',
    ].join('\n'));
    // A friend's shared link (?r=s, with ?f=<code> and result params like ?rs=7) shows the landing first (Ильгиз 13.12.2026:
    // «вначале появился лендинг, человек прочитал и уже туда прошёл»); its buttons carry the query on to /<svc>/app, so the
    // friend is still counted. Other app links (?pwa=1 from the installed icon, ?go=…) open the mini-app itself.
    head = rep(head, "if (q.has('home')) return;", "var ks = []; q.forEach(function (v, k) { if (!/^(lang|home|utm_\\w+|gclid|fbclid|yclid|ref|src)$/.test(k)) ks.push(k); }); if (ks.length && !q.has('r')) { location.replace(location.pathname.replace(/\\/$/, '') + '/app' + location.search); return; } return; // this landing never sends people on to the app");
    if (l === 'en') head = rep(head, '<html lang="ru" data-l="ru">', '<html lang="en" data-l="en">');
    // The link of a partner (/nikah?p=amina) and of a post (?src=s12&n=tg) shows the landing first too; hit.js keeps the mark.
    if (cfg.marks) head = rep(head, '|ref|src)$/', '|ref|src|p|n)$/');
    // Signed in (Никах): the landing is for newcomers, people with an account go straight to the mini-app.
    if (cfg.signedApp) head = rep(head, 'return; // this landing never sends people on to the app', "try { var au = JSON.parse(localStorage.getItem('lm.auth') || 'null'); if (au && au.access_token) { location.replace(location.pathname.replace(/\\/$/, '') + '/app' + location.search); return; } } catch (e) {} return; // newcomers stay on the landing");
    // Already preparing an umrah (Умра): straight back to the mini-app.
    if (cfg.stateKey) head = rep(head, 'return; // this landing never sends people on to the app', `try { var st = JSON.parse(localStorage.getItem('qadam.v1') || 'null'); if (st && st.${cfg.stateKey}) { location.replace(location.pathname.replace(/\\/$/, '') + '/app' + location.search); return; } } catch (e) {} return; // newcomers stay on the landing`);
    if (!both) head = rep(head, '</style>', '.lflags { display: none !important; }\n</style>');
    head = head.replace(/href="#/g, 'href="/#');
    let tail = land.slice(land.indexOf('<footer>'));
    tail = rep(tail, 'data-page="landing"', `data-page="${svc}"`);
    tail = rep(tail, `<script src="/guest-ai.js" data-page="${svc}" defer></script>`, `<script src="/guest-ai.js" data-page="service" data-svc="${svc}" data-name="${cfg.svcName[l === 'en' ? 1 : 0]}" defer></script>`);
    // A page of steps (/ai): the helpers' greeting would cover them.
    if (cfg.noGuest) tail = tail.replace(/<script src="\/guest-ai\.js"[^>]*><\/script>\n?/, '');
    // A page to read (/about: press, partners): the meeting with a new person waits for the main page.
    if (cfg.noMeet) tail = tail.replace(/<script src="\/meet-new\.js"[^>]*><\/script>\n?/, '');
    tail = rep(tail, 'var EN_PATH = /^\\/en\\/?$/.test(location.pathname);', both ? `var EN_PATH = /^\\/en\\/${svc}\\/?$/.test(location.pathname);` : 'var EN_PATH = false;');
    tail = rep(tail, "var want = l === 'en' ? '/en/' : '/';", both ? `var want = l === 'en' ? '/en/${svc}' : '/${svc}';` : `var want = '/${svc}';`);
    tail = rep(tail, "if ((location.pathname === '/' || EN_PATH) && location.pathname !== want) {", `if (/^\\/(en\\/)?${svc}\\/?$/.test(location.pathname) && location.pathname !== want) {`);
    tail = rep(tail, "document.title = l === 'en' ? 'Living Muslim · habits around the five daily prayers' : 'Living Muslim · привычки вокруг пяти намазов';", `document.title = l === 'en' ? ${JSON.stringify((cfg.en || cfg.ru).title)} : ${JSON.stringify(cfg.ru.title)};`);
    // The friend's query (r=s, f=<code>…) rides along on every button into the mini-app.
    tail = rep(tail, '</body>', `<script>(function () { var q = new URLSearchParams(location.search); q.delete('lang'); q.delete('home'); var s = q.toString(); if (!s) return; document.querySelectorAll('a[href]').forEach(function (a) { ['href', 'data-en'].forEach(function (n) { var v = a.getAttribute(n); if (v && /^\\/(en\\/)?${svc}\\/app(\\?[^#]*)?$/.test(v)) a.setAttribute(n, v + (v.indexOf('?') < 0 ? '?' : '&') + s); }); }); })();</script>\n</body>`);
    // A Russian-only page stays Russian whatever the browser says.
    if (!both) tail = rep(tail, "var q = new URLSearchParams(location.search).get('lang');", "var q = 'ru';");
    mkdirSync(l === 'en' ? 'dist/en' : 'dist', { recursive: true });
    let section = jobFill(tibFill(bizFill(readFileSync(`landing/${svc}-section.html`, 'utf8'))));
    // Labels for screen readers: aria-label in Russian, data-al-en with the same in English.
    section = section.replace(/aria-label="([^"]*)" data-al-en="([^"]*)"/g, (m, r, e) => `aria-label="${l === 'en' ? e : r}"`);
    writeFileSync(l === 'en' ? `dist/en/${svc}.html` : `dist/${svc}.html`, fillLanding(`${head}\n<main id="top">\n${section}</main>\n${tail}`));
  }
}
console.log('landing at /, app at /app/, tools at /services, language landings at /arabic, /english, /nikah, /umrah, /food, /books, /workout, the game at /games');
