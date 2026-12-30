// «Халяль-сканер» as its own service (mockup approved 04.12.2026): living-muslim.app/halal and /halal/<barcode>.
// The page is the app's own index.html with the scanner's title and link-preview tags put in, so WhatsApp and
// Telegram show the product and the colour of the answer. The answer is worked out here with the same rules as
// on the phone (src/halalRules.js), from the open database and the shared base; nothing is stored.
// Reached through api/hit.js (?halal=page | ?halal=img), because the Hobby plan allows only 12 functions.
import { readFile } from 'node:fs/promises';
import { checkProduct, fromOff, OFF_FIELDS } from '../src/halalRules.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
// Link previews use the strict default (the scanner's own default): hanafi, E471 counted as doubtful.
const OPTS = { mz: 'hanafi', sea: true, e471: true };

const okCode = (c) => /^\d{8,14}$/.test(c || '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const NAMES = {
  ru: { pork: 'свинина', blood: 'кровь', alcohol: 'алкоголь', gelatin: 'желатин', meat: 'мясо без сертификата', fat: 'животный жир', e471: 'E471 и похожие', carmine: 'E120 (кармин)', shellac: 'E904 (шеллак)', bone: 'E542 (костный фосфат)', cysteine: 'E920 (L-цистеин)', rennet: 'сычужный фермент', flavour: 'экстракт на спирту', sea: 'морепродукты' },
  en: { pork: 'pork', blood: 'blood', alcohol: 'alcohol', gelatin: 'gelatin', meat: 'meat without a certificate', fat: 'animal fat', e471: 'E471 and similar', carmine: 'E120 (carmine)', shellac: 'E904 (shellac)', bone: 'E542 (bone phosphate)', cysteine: 'E920 (L-cysteine)', rennet: 'rennet', flavour: 'extract in alcohol', sea: 'seafood' },
};
const T = {
  ru: {
    green: 'Халяль: есть сертификат', red: 'Харам по составу', yellow: 'Сомнительно, проверь', clean: 'Запрещённого в составе нет', unknown: 'Состава в базе нет',
    unnamed: 'Товар без названия', scanner: 'Халяль-сканер', brand: 'Living Muslim',
    title: 'Халяль-сканер · Living Muslim',
    desc: 'Наведи камеру на штрихкод в магазине и узнай, нет ли в составе свинины, спирта, желатина и сомнительных добавок. Бесплатно.',
    cleanWhy: 'Сертификата нет, но и запрещённого не нашли', unknownWhy: 'Проверь по фото состава',
    greenWhy: 'Знак халяль на упаковке', in: 'В составе', check: 'Проверь своё за 5 секунд', note: 'Подсказка по составу, не фетва',
  },
  en: {
    green: 'Halal: certified', red: 'Haram by ingredients', yellow: 'Doubtful, check', clean: 'Nothing forbidden in the ingredients', unknown: 'No ingredients in the database',
    unnamed: 'Unnamed product', scanner: 'Halal scanner', brand: 'Living Muslim',
    title: 'Halal scanner · Living Muslim',
    desc: 'Point your camera at a barcode in the shop and see whether the ingredients have pork, alcohol, gelatin or doubtful additives. Free.',
    cleanWhy: 'No certificate, but nothing forbidden found', unknownWhy: 'Check it from a photo of the ingredients',
    greenWhy: 'Halal sign on the pack', in: 'Contains', check: 'Check yours in 5 seconds', note: 'A hint from the ingredients, not a fatwa',
  },
};

async function timed(url, init, ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); } finally { clearTimeout(t); }
}

/** The product and the answer, as the phone would show them with the default settings. Null when unknown. */
export async function halalLook(code, lang) {
  if (!okCode(code)) return null;
  const [off, sh] = await Promise.all([
    timed(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`, { headers: { 'User-Agent': 'LivingMuslim/1.0 (halal scanner link preview)' } }, 4000)
      .then(async (r) => (r.ok ? r.json() : null)).catch(() => null),
    timed(`${SB}/rest/v1/rpc/lm_halal_get`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code }) }, 3000)
      .then(async (r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  const t = T[lang];
  let p = off && off.status !== 0 ? fromOff(code, off.product, lang, t.unnamed) : null;
  if (sh && (sh.ingredients || sh.ok === true)) {
    if (!p) p = { code, n: String(sh.name || '') || t.unnamed, label: false, t: Date.now() };
    if (!p.ing && sh.ingredients) p.ing = String(sh.ingredients);
    if (sh.ok === true && Number(sh.signs) > 0) p.label = true;
  }
  if (!p) return null;
  const c = checkProduct(p, OPTS, false);
  const names = NAMES[lang];
  const v = c.verdict;
  const why = v === 'red' ? `${t.in}: ${c.found.filter((f) => f.level === 'red').map((f) => names[f.id] || f.id).join(', ')}`
    : v === 'yellow' ? `${t.in}: ${c.found.map((f) => names[f.id] || f.id).slice(0, 3).join(', ')}`
    : v === 'green' ? t.greenWhy : v === 'clean' ? t.cleanWhy : t.unknownWhy;
  return { p, v, title: t[v], why };
}

// The app's page, read once per instance: from the deployment's own files, else over the network.
let shell = null;
export async function appShell(host) {
  if (shell) return shell;
  for (const f of [new URL('../dist/app/index.html', import.meta.url)]) {
    try { shell = await readFile(f, 'utf8'); if (shell.includes('id="root"')) return shell; } catch { /* next */ }
  }
  try {
    const r = await timed(`https://${host}/app/index.html`, {}, 4000);
    if (r.ok) { const h = await r.text(); if (h.includes('id="root"')) { shell = h; return h; } }
  } catch { /* fall through */ }
  shell = null;
  return null;
}

// What a reader without JavaScript gets (29.12.2026, «Стратегия» 4.8): most AI robots read only the ready text of a page, and this
// one was empty for them. The groups are the ones of src/halalRules.js; when a rule changes, change the words here too.
export const HALAL_TEXT = {
  ru: {
    h: 'Халяль-сканер: проверка продукта по штрихкоду',
    p: ['Наведи камеру телефона на штрихкод, и сканер проверит состав: нет ли в нём свинины, алкоголя, желатина и сомнительных добавок. Можно ввести цифры штрихкода руками. Бесплатно.',
      'Состав берётся из открытой базы Open Food Facts и общей базы Living Muslim. Это подсказка по составу, а не фетва. Мясу нужен сертификат, которому ты доверяешь.'],
    lists: [['Что сканер считает запрещённым', ['свинина, сало и бекон', 'кровь', 'алкоголь в составе']],
      ['Что сомнительно и зависит от источника', ['желатин (E441), если это не рыбный желатин', 'мясо и птица без сертификата халяль', 'животный жир', 'E471, E472, E422, E570, E631, E635: бывают из растительного и из животного сырья', 'E120 (кармин)', 'E904 (шеллак)', 'E542 (костный фосфат)', 'E920 (L-цистеин)', 'сычужный фермент, если он не микробный', 'ванильный экстракт и ароматизаторы на спирту', 'креветки, кальмары, мидии и другие морепродукты: мазхабы расходятся']],
      ['Какие бывают ответы', ['Халяль: есть сертификат. На упаковке стоит знак халяль.', 'Запрещённого в составе нет. Сертификата нет, но и запрещённого не нашли.', 'Сомнительно, проверь. Есть вещество, источник которого неизвестен.', 'Харам по составу. Есть запрещённое.', 'Состава в базе нет. Можно сфотографировать состав с упаковки.']]],
    q: [['Желатин халяль или харам?', 'Зависит от того, из чего он сделан. Рыбный желатин и желатин с сертификатом халяль подходят, свиной запрещён. Если источник не указан, сканер отвечает «сомнительно».'],
      ['E471 халяль?', 'E471 делают из растительных или из животных жиров, на упаковке это обычно не пишут. Поэтому без знака халяль ответ «сомнительно»: спроси производителя или выбери продукт с сертификатом.'],
      ['Что делать, если товара нет в базе?', 'Сфотографировать состав на упаковке: сканер прочитает его и проверит по тем же правилам. Для этого нужен вход.']],
    all: 'Халяль-сканер',
  },
  en: {
    h: 'Halal scanner: check a product by its barcode',
    p: ['Point your phone camera at a barcode and the scanner checks the ingredients for pork, alcohol, gelatin and doubtful additives. You can also type the digits. Free.',
      'The ingredients come from the open database Open Food Facts and the shared Living Muslim database. It is a hint from the ingredients, not a fatwa. Meat needs a certificate you trust.'],
    lists: [['What the scanner counts as forbidden', ['pork, lard and bacon', 'blood', 'alcohol among the ingredients']],
      ['What is doubtful and depends on the source', ['gelatin (E441), unless it is fish gelatin', 'meat and poultry without a halal certificate', 'animal fat', 'E471, E472, E422, E570, E631, E635: made from plants or from animals', 'E120 (carmine)', 'E904 (shellac)', 'E542 (bone phosphate)', 'E920 (L-cysteine)', 'rennet, unless it is microbial', 'vanilla extract and flavourings in alcohol', 'shrimp, squid, mussels and other seafood: the schools differ']],
      ['The answers it gives', ['Halal: certified. There is a halal sign on the pack.', 'Nothing forbidden in the ingredients. No certificate, but nothing forbidden found.', 'Doubtful, check. There is an ingredient whose source is unknown.', 'Haram by ingredients. Something forbidden is there.', 'No ingredients in the database. You can take a photo of the ingredients on the pack.']]],
    q: [['Is gelatin halal or haram?', 'It depends on what it is made from. Fish gelatin and halal-certified gelatin are fine, pork gelatin is forbidden. When the source is not named, the scanner answers “doubtful”.'],
      ['Is E471 halal?', 'E471 is made from plant or animal fats, and packs usually do not say which. So without a halal sign the answer is “doubtful”: ask the producer or choose a certified product.'],
      ['What if the product is not in the database?', 'Take a photo of the ingredients on the pack: the scanner reads them and checks them by the same rules. This needs signing in.']],
    all: 'Halal scanner',
  },
};
function halalText(lang, code, look) {
  const x = HALAL_TEXT[lang], t = T[lang];
  if (code) return `<noscript><h1>${esc(look ? look.p.n : t.unknown)}</h1><p>${esc(code)}</p>${look ? `<p>${esc(look.title)}. ${esc(look.why)}</p>` : ''}<p>${esc(t.note)}.</p><p><a href="${lang === 'en' ? '/en' : ''}/halal">${esc(x.all)}</a></p></noscript>\n`;
  return `<noscript><h1>${esc(x.h)}</h1>${x.p.map((s) => `<p>${esc(s)}</p>`).join('')}${x.lists.map(([h, l]) => `<h2>${esc(h)}</h2><ul>${l.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`).join('')}${x.q.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</noscript>\n`;
}

/** GET ?halal=page[&code=][&en=1]: the scanner page with its own title and link preview. */
export async function halalPage(req, res) {
  const lang = req.query.en ? 'en' : 'ru';
  const code = okCode(String(req.query.code || '')) ? String(req.query.code) : '';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'living-muslim.app').replace(/[^a-z0-9.:-]/gi, '');
  const origin = `https://${host}`;
  const path = `${lang === 'en' ? '/en' : ''}/halal${code ? `/${code}` : ''}`;
  const t = T[lang];
  const look = code ? await halalLook(code, lang).catch(() => null) : null;
  const title = look ? `${look.p.n}: ${look.title[0].toLowerCase()}${look.title.slice(1)}` : t.title;
  const desc = look ? `${look.why}. ${t.note}. ${t.check}: living-muslim.app/halal` : t.desc;
  const img = code ? `${origin}/api/hit?halal=img&code=${code}${lang === 'en' ? '&en=1' : ''}` : `${origin}/svc-page/og-halal-${lang === 'en' ? 'en' : 'ru'}.jpg`; // a product keeps its own drawing
  const meta = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="https://living-muslim.app${path}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Living Muslim">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${origin}${path}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="apple-mobile-web-app-title" content="${esc(t.scanner)}">`,
  ].join('\n');
  const base = await appShell(host);
  let html;
  if (base) {
    html = base.replace(/<meta name="apple-mobile-web-app-title"[^>]*>\n?/, '')
      .replace(/<title>[^<]*<\/title>/, meta)
      .replace('<html lang="ru">', `<html lang="${lang}">`)
      .replace('data-page="app"', 'data-page="halal"')
      .replace('<div id="root">', () => `${halalText(lang, code, look)}<div id="root">`);
  } else {
    // The app's page could not be read: a tiny page with the same preview that opens the app's scanner.
    const to = `/app/?halal=${code || '1'}${lang === 'en' ? '&lang=en' : ''}`;
    html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${meta}<meta http-equiv="refresh" content="0;url=${to}"></head><body><script>location.replace(${JSON.stringify(to)})</script></body></html>`;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', base ? 'public, max-age=0, must-revalidate, s-maxage=3600, stale-while-revalidate=86400' : 'no-store');
  return res.status(200).send(html);
}

// ---------- the preview picture (1200×630 PNG) ----------

const COL = {
  red: { bg: '#F7E2DA', ink: '#A8432E', dot: '#A8432E', d: 'M18 6 6 18M6 6l12 12' },
  yellow: { bg: '#F8EBC9', ink: '#94660F', dot: '#C08A1E', d: 'M12 6v8M12 18h.01' },
  green: { bg: '#E3EEDB', ink: '#1D6B49', dot: '#1D6B49', d: 'M20 6 9 17l-5-5' },
  clean: { bg: '#EAEEE4', ink: '#4F6B5A', dot: '#4F6B5A', d: 'm7 12 3.5 3.5L17 9' },
  unknown: { bg: '#EFE7D6', ink: '#6B5B47', dot: '#8F6519', d: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01' },
};

let fonts = null;
export async function loadFonts() {
  if (fonts) return fonts;
  const f = (n) => readFile(new URL(`./_fonts/${n}`, import.meta.url));
  const [r, b, s] = await Promise.all([f('PTSans-Regular.woff'), f('PTSans-Bold.woff'), f('PTSerif-Bold.woff')]);
  fonts = [
    { name: 'Sans', data: r, weight: 400, style: 'normal' },
    { name: 'Sans', data: b, weight: 700, style: 'normal' },
    { name: 'Serif', data: s, weight: 700, style: 'normal' },
  ];
  return fonts;
}

const h = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

/** The crescent and star, drawn (the fonts have no ☪). */
export const crescent = (size, color) => ({
  type: 'svg',
  props: { width: size, height: size, viewBox: '0 0 24 24', children: [
    { type: 'path', props: { d: 'M15.5 3.2A9 9 0 1 0 20.8 15 7.2 7.2 0 1 1 15.5 3.2z', fill: color } },
    { type: 'path', props: { d: 'M18 6.2l.9 1.9 2.1.3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.4 2.1-.3z', fill: color } },
  ] },
});

async function productImage(url) {
  if (!url || !/^https:\/\/images\.openfoodfacts\.org\//.test(url)) return null;
  try {
    const r = await timed(url, {}, 2500);
    if (!r.ok) return null;
    const type = r.headers.get('content-type') || 'image/jpeg';
    if (!/^image\/(jpeg|png)/.test(type)) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > 600_000) return null;
    return `data:${type};base64,${b.toString('base64')}`;
  } catch { return null; }
}

/** GET ?halal=img[&code=][&en=1]: the picture shown in WhatsApp / Telegram under the link. */
export async function halalImage(req, res) {
  const lang = req.query.en ? 'en' : 'ru';
  const code = String(req.query.code || '');
  const t = T[lang];
  const [look, f] = await Promise.all([okCode(code) ? halalLook(code, lang).catch(() => null) : null, loadFonts()]);
  const pic = look ? await productImage(look.p.img) : null;
  const top = h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 56px', height: 110, background: 'linear-gradient(160deg, #0d4634, #1b5f4c)', color: '#FBF4E6' },
    h('div', { display: 'flex', alignItems: 'center', gap: 16, fontFamily: 'Sans', fontWeight: 700, fontSize: 30, letterSpacing: 3 }, crescent(40, '#E0B45C'), t.scanner.toUpperCase()),
    h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 38 }, t.brand));
  const foot = h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 56px', height: 96, background: '#F1E4C8', color: '#8F6519', fontFamily: 'Sans', fontWeight: 700, fontSize: 32 },
    h('div', { display: 'flex' }, t.check), h('div', { display: 'flex' }, 'living-muslim.app/halal'));
  let mid;
  if (look) {
    const c = COL[look.v];
    const name = look.p.n.length > 46 ? `${look.p.n.slice(0, 44)}…` : look.p.n;
    mid = h('div', { display: 'flex', flex: 1, alignItems: 'center', gap: 44, padding: '0 56px' },
      pic
        ? { type: 'img', props: { src: pic, width: 250, height: 250, style: { width: 250, height: 250, objectFit: 'contain', borderRadius: 28, background: '#FFFFFF', border: '2px solid #E8DCC6' } } }
        : h('div', { display: 'flex', width: 250, height: 250, borderRadius: 28, background: '#FFFBF4', border: '2px solid #E8DCC6', alignItems: 'center', justifyContent: 'center' }, crescent(110, '#D8C7A6')),
      h('div', { display: 'flex', flexDirection: 'column', flex: 1, gap: 18 },
        h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: name.length > 26 ? 50 : 62, color: '#2B2219', lineHeight: 1.1 }, name),
        h('div', { display: 'flex', alignItems: 'center', gap: 20, background: c.bg, borderRadius: 26, padding: '20px 26px' },
          h('div', { display: 'flex', width: 66, height: 66, borderRadius: 33, background: c.dot, color: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
            { type: 'svg', props: { width: 40, height: 40, viewBox: '0 0 24 24', children: { type: 'path', props: { d: c.d, fill: 'none', stroke: '#FFFFFF', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } } } }),
          h('div', { display: 'flex', flexDirection: 'column', gap: 4 },
            h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 42, color: c.ink }, look.title),
            h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 28, color: '#4B3D2C' }, look.why.length > 60 ? `${look.why.slice(0, 58)}…` : look.why)))));
  } else {
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 20, padding: '0 56px' },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 66, color: '#2B2219', lineHeight: 1.1 }, lang === 'en' ? 'Halal or not? Scan the barcode' : 'Халяль или нет? Наведи на штрихкод'),
      h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 32, color: '#6B5B47', lineHeight: 1.4 }, lang === 'en' ? 'Pork, alcohol, gelatin and doubtful additives, in 5 seconds. Free.' : 'Свинина, спирт, желатин и сомнительные добавки за 5 секунд. Бесплатно.'));
  }
  const tree = h('div', { display: 'flex', flexDirection: 'column', width: 1200, height: 630, background: '#F6EFE3' }, top, mid, foot);
  const { ImageResponse } = await import('@vercel/og');
  const img = new ImageResponse(tree, { width: 1200, height: 630, fonts: f });
  const buf = Buffer.from(await img.arrayBuffer());
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', look || !code ? 'public, s-maxage=86400, stale-while-revalidate=604800' : 'public, s-maxage=600');
  return res.status(200).send(buf);
}
