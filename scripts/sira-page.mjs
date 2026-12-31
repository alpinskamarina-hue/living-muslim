// /sira for those who read without JavaScript (robots of search and of AI, a link sent to a friend): dist/sira.html is the page of the
// app with its own title, picture and words about every open episode. The app replaces the words on its first render (src/siraBoot.tsx).
// Runs after landing.mjs. The episodes are taken from src/sira.ts, so a new one gets here by itself.
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync('src/sira.ts', 'utf8');
const eps = [...src.matchAll(/\{ n: (\d+), title: '([^']+)', about: '([^']+)', min: '([^']+)', when: '([^']+)' \}/g)].map(([, n, title, about, min, when]) => ({ n: +n, title, about, min, when }));
if (eps.length < 29) throw new Error(`sira-page: only ${eps.length} episodes found in src/sira.ts`);
const T = 'Сира: жизнь Пророка Мухаммада ﷺ на живой карте · Living Muslim';
const D = `Жизнеописание Пророка Мухаммада ﷺ в коротких аудиосериях на 3D-карте: ${eps.length} серий от Аравии до ислама до Медины. С источниками, бесплатно и без входа.`;
const U = 'https://living-muslim.app/sira', IMG = 'https://living-muslim.app/svc-page/og-sira-ru.jpg';
const ld = { '@context': 'https://schema.org', '@type': 'CreativeWorkSeries', name: 'Сира: жизнь Пророка Мухаммада ﷺ на живой карте', url: U, description: D, image: IMG, inLanguage: 'ru', isAccessibleForFree: true,
  publisher: { '@type': 'Organization', '@id': 'https://living-muslim.app/#org', name: 'Living Muslim', url: 'https://living-muslim.app/' } };

let h = readFileSync('dist/app/index.html', 'utf8');
const rep = (from, to) => { if (!h.includes(from)) throw new Error(`sira-page: not found ${String(from).slice(0, 60)}`); h = h.replace(from, () => to); };
rep('<title>Living Muslim</title>', `<title>${T}</title>
<meta name="description" content="${D}">
<link rel="canonical" href="${U}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Living Muslim"><meta property="og:title" content="Сира: жизнь Пророка Мухаммада ﷺ на живой карте">
<meta property="og:description" content="${D}"><meta property="og:url" content="${U}"><meta property="og:image" content="${IMG}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>#sira-text{box-sizing:border-box;min-height:100vh;margin:0;padding:22px 20px 60px;background:#0b1530;color:#cfd3e2;font:16px/1.55 Manrope,system-ui,sans-serif}#sira-text>*{max-width:640px;margin:0 auto 14px}#sira-text h1,#sira-text h2{color:#fff3d6;font-family:"Cormorant Garamond",Georgia,serif;line-height:1.15}#sira-text a{color:#e8c170}#sira-text ol{padding:0;list-style:none}#sira-text li{margin-bottom:10px}</style>`);
const a = h.indexOf('<div id="root">'), b = h.indexOf('<script', a);
if (a < 0 || b < 0) throw new Error('sira-page: #root not found');
h = `${h.slice(0, a)}<div id="root"><main id="sira-text">
<h1>Сира: жизнь Пророка Мухаммада ﷺ на живой карте</h1>
<p>Путь Пророка Мухаммада ﷺ от Мекки до Медины в коротких сериях. Голос рассказывает, а 3D-карта показывает землю, по которой он прошёл. Людей, пророков и ангелов мы не изображаем: на карте только места и свет пути. После каждой серии стоят аят, источники и вопросы. Бесплатно, без входа.</p>
<h2>Открытые серии</h2>
<ol>${eps.map((e) => `<li><b>Серия ${e.n}. ${e.title}</b> (${e.when}, ${e.min}). ${e.about}</li>`).join('\n')}</ol>
<p>Всего будет 40 серий в пяти частях: до откровения, первые годы в Мекке, испытания, община в Медине, победа и прощание.</p>
<p><a href="/">Living Muslim</a>: намаз, Коран, азкары, привычки и другие сервисы для мусульман. <a href="/services">Все сервисы</a></p>
</main></div>
${h.slice(b)}`;
writeFileSync('dist/sira.html', h);
console.log(`sira-page: /sira, ${eps.length} episodes in words`);
