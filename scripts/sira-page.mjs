// /sira and /en/sira for those who read without JavaScript (robots of search and of AI, a link sent to a friend): dist/sira.html and
// dist/en/sira.html are the page of the app with its own title, picture and words about every open episode. The app replaces the words on
// its first render (src/siraBoot.tsx). Runs after landing.mjs. The episodes are taken from src/sira.ts, so a new one gets here by itself;
// its English is in src/en.ts (check-en.mjs asks for it).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync('src/sira.ts', 'utf8');
const eps = [...src.matchAll(/\{ n: (\d+), title: '([^']+)', about: '([^']+)', min: '([^']+)', when: '([^']+)' \}/g)].map(([, n, title, about, min, when]) => ({ n: +n, title, about, min, when }));
const LIST = JSON.parse(readFileSync('src/siraList.json', 'utf8')), voiced = eps.filter((e) => LIST[e.n]?.voiceEn).map((e) => e.n); // with an English recording
if (voiced.some((n, i) => n !== i + 1)) throw new Error('sira-page: the English voices are not in a row, change the words of `lead`');
if (eps.length < 29) throw new Error(`sira-page: only ${eps.length} episodes found in src/sira.ts`);
const EN = new Map([...readFileSync('src/en.ts', 'utf8').matchAll(/^ {2}("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*"),$/gm)].map(([, a, b]) => [JSON.parse(a), JSON.parse(b)]));
const en = (s) => EN.get(s) ?? s;
const SITE = 'https://living-muslim.app';
const W = {
  ru: { u: '/sira', name: 'Сира: жизнь Пророка Мухаммада ﷺ на живой карте', d: `Жизнеописание Пророка Мухаммада ﷺ в коротких аудиосериях на 3D-карте: ${eps.length} серий от Аравии до ислама до Медины. С источниками, бесплатно и без входа.`,
    lead: 'Путь Пророка Мухаммада ﷺ от Мекки до Медины в коротких сериях. Голос рассказывает, а 3D-карта показывает землю, по которой он прошёл. Людей, пророков и ангелов мы не изображаем: на карте только места и свет пути. После каждой серии стоят аят, источники и вопросы. Бесплатно, без входа.',
    h2: 'Открытые серии', li: (e) => `<li><b>Серия ${e.n}. ${e.title}</b> (${e.when}, ${e.min}). ${e.about}</li>`,
    plan: 'Всего будет 40 серий в пяти частях: до откровения, первые годы в Мекке, испытания, община в Медине, победа и прощание.',
    foot: '<a href="/">Living Muslim</a>: намаз, Коран, азкары, привычки и другие сервисы для мусульман. <a href="/services">Все сервисы</a> · <a href="/en/sira" hreflang="en">English</a>' },
  en: { u: '/en/sira', name: 'Sira: the life of the Prophet Muhammad ﷺ on a living map', d: `The life of the Prophet Muhammad ﷺ in short audio episodes on a 3D map: ${eps.length} episodes from Arabia before Islam to Madinah. English text and subtitles, with sources, free and without signing in.`,
    lead: `The path of the Prophet Muhammad ﷺ from Makkah to Madinah in short episodes. A voice tells the story (${voiced.length === eps.length ? 'in English' : `episodes 1–${voiced.length} in English, the next ones in Russian with English subtitles for now`}; the full English text is there too), and a 3D map shows the land he walked. We do not depict people, prophets or angels: the map has only places and the light of the way. After every episode there are an ayah, sources and questions. Free, no sign-in.`,
    h2: 'Open episodes', li: (e) => `<li><b>Episode ${e.n}. ${en(e.title)}</b> (${en(e.when)}, ${LIST[e.n]?.minEn ?? e.min}). ${en(e.about)}</li>`,
    plan: 'There will be 40 episodes in five parts: before the revelation, the first years in Makkah, the trials, the community in Madinah, victory and farewell.',
    foot: '<a href="/en/">Living Muslim</a>: prayer, Quran, adhkar, habits and other services for Muslims. <a href="/en/services">All services</a> · <a href="/sira" hreflang="ru">Русский</a>' },
};
const shell = readFileSync('dist/app/index.html', 'utf8');
for (const [lang, w] of Object.entries(W)) {
  const U = SITE + w.u, IMG = `${SITE}/svc-page/og-sira-${lang}.jpg`;
  const ld = { '@context': 'https://schema.org', '@type': 'CreativeWorkSeries', name: w.name, url: U, description: w.d, image: IMG, inLanguage: lang, isAccessibleForFree: true,
    publisher: { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Living Muslim', url: `${SITE}/` } };
  let h = shell;
  const rep = (from, to) => { if (!h.includes(from)) throw new Error(`sira-page: not found ${String(from).slice(0, 60)}`); h = h.replace(from, () => to); };
  if (lang === 'en') rep('<html lang="ru"', '<html lang="en"');
  rep('<title>Living Muslim</title>', `<title>${w.name} · Living Muslim</title>
<meta name="description" content="${w.d}">
<link rel="canonical" href="${U}">
<link rel="alternate" hreflang="ru" href="${SITE}/sira"><link rel="alternate" hreflang="en" href="${SITE}/en/sira"><link rel="alternate" hreflang="x-default" href="${SITE}/sira">
<meta property="og:type" content="website"><meta property="og:site_name" content="Living Muslim"><meta property="og:title" content="${w.name}">
<meta property="og:description" content="${w.d}"><meta property="og:url" content="${U}"><meta property="og:image" content="${IMG}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>#sira-text{box-sizing:border-box;min-height:100vh;margin:0;padding:22px 20px 60px;background:#0b1530;color:#cfd3e2;font:16px/1.55 Manrope,system-ui,sans-serif}#sira-text>*{max-width:640px;margin:0 auto 14px}#sira-text h1,#sira-text h2{color:#fff3d6;font-family:"Cormorant Garamond",Georgia,serif;line-height:1.15}#sira-text a{color:#e8c170}#sira-text ol{padding:0;list-style:none}#sira-text li{margin-bottom:10px}</style>`);
  const a = h.indexOf('<div id="root">'), b = h.indexOf('<script', a);
  if (a < 0 || b < 0) throw new Error('sira-page: #root not found');
  h = `${h.slice(0, a)}<div id="root"><main id="sira-text">
<h1>${w.name}</h1>
<p>${w.lead}</p>
<h2>${w.h2}</h2>
<ol>${eps.map(w.li).join('\n')}</ol>
<p>${w.plan}</p>
<p>${w.foot}</p>
</main></div>
${h.slice(b)}`;
  mkdirSync('dist/en', { recursive: true });
  writeFileSync(`dist${w.u}.html`, h);
}
console.log(`sira-page: /sira and /en/sira, ${eps.length} episodes in words`);
