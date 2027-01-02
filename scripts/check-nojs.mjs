// The answer is in the page without JavaScript («Стратегия» 4.8, 29.12.2026). Most robots of AI read only the text the server sends;
// /halal was an empty shell for them. Runs at the end of `npm run build` on what was just built, without the network.
// It also keeps the site open to these robots (4.4): robots.txt and vercel.json. The Firewall is watched by Hakim (api/_security.js).
import { readFileSync } from 'node:fs';
import { svcPage } from '../api/_svc.js';
import { halalPage } from '../api/_halal.js';
import { AI_BOTS } from '../api/_security.js';

const svc = (q) => ({ svc: 'page', ...q });
// address: [a file of dist/ or the query of the function, words that are the answer in Russian, in English (null: no such page)]
const PAGES = {
  '/': ['index.html', ['намаз', 'Коран'], ['prayer', 'Quran']],
  '/services': ['services', ['Кибла', 'Закят'], ['Qibla', 'Zakat']],
  '/mentor': ['mentor.html', ['Наставник', 'Умра', 'намаз'], ['Mentor', 'Umrah', 'prayer']],
  '/ai': ['ai.html', ['ChatGPT', 'Claude'], ['ChatGPT', 'Claude']],
  '/about': ['about.html', ['Living Muslim', 'бесплатно'], ['Living Muslim', 'free']],
  '/prayer': [svc({ s: 'prayer' }), ['Фаджр', 'Магриб'], ['Fajr', 'Maghrib']],
  '/prayer/moscow': [svc({ s: 'prayer', city: 'moscow' }), ['Москв', 'Фаджр', /\d\d:\d\d/], ['Moscow', 'Fajr', /\d\d:\d\d/]],
  '/prayer/country/russia': [svc({ s: 'prayer', country: 'russia' }), ['Россия', 'Казань'], ['Russia', 'Kazan']],
  '/qibla': [svc({ s: 'qibla' }), ['Кааб'], ['Kaaba']],
  '/qibla/moscow': [svc({ s: 'qibla', city: 'moscow' }), ['Москв', /\d+°/], ['Moscow', /\d+°/]],
  '/zakat': [svc({ s: 'zakat' }), ['2,5%', '85 г'], ['2.5%', '85 g']],
  '/ramadan': [svc({ s: 'ramadan' }), ['Рамадан'], ['Ramadan']],
  '/ramadan-2027': [svc({ s: 'ramadan', city: 'cities' }), ['8 февраля', 'Ураза-байрам'], ['8 February', 'Eid']],
  '/ramadan-2027/moscow': [svc({ s: 'ramadan', city: 'moscow' }), ['Москв', /\d\d:\d\d/], ['Moscow', /\d\d:\d\d/]],
  '/azkar': [svc({ s: 'azkar' }), ['Утренние азкары', 'Вечерние азкары', 'Аят аль-Курси', 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ'], ['Morning adhkar', 'Evening adhkar', 'Ayat al-Kursi']],
  '/dua': [svc({ s: 'dua' }), ['Дуа'], ['Dua']],
  '/jobs': ['jobs.html', ['Сантехник', 'Himalayas', 'Platsbanken', 'Алкоголь', 'Как мусульманину найти халяльную работу'], ['Plumber', 'Himalayas', 'Platsbanken', 'Alcohol', 'How can a Muslim find a halal job']],
  '/jobs/app': [svc({ s: 'jobs' }), ['Сантехник', 'Himalayas', 'Platsbanken', 'алкоголь'], ['Plumber', 'Himalayas', 'Platsbanken', 'alcohol']],
  '/tibb': ['tibb.html', ['Жар', 'аль-Бухари 5725', 'Чёрный тмин', 'к врачу', 'Кашель и простуда'], ['Fever', 'al-Bukhari 5725', 'Black seed', 'doctor']],
  '/tibb/app': [svc({ s: 'tibb' }), ['Кашель и простуда', 'аль-Бухари', 'Чёрный тмин', 'к врачу'], ['Cough and cold', 'al-Bukhari', 'Black seed', 'doctor']],
  '/business/app': [svc({ s: 'business' }), ['Беру кредит на бизнес', 'Коран, 2:275'], ['Taking a business loan', 'Quran 2:275']],
  '/business': ['business.html', ['Беру кредит на бизнес', 'Коран, 2:275', 'Международная академия фикха', 'Платный сервис'], ['Taking a business loan', 'Quran 2:275', 'Fiqh Academy', 'paid service']],
  '/quran': [svc({ s: 'quran' }), ['Аль-Фатиха'], ['Fati']],
  '/quran/36': [svc({ s: 'quran', n: '36' }), ['36:83', 'يس'], ['36:83', 'يس']],
  '/quran/2/255': [svc({ s: 'quran', n: '2', a: '255' }), ['2:255'], ['2:255']],
  '/namaz': [svc({ s: 'namaz' }), ['ракаат', 'омовени'], ['rak', 'wudu']],
  '/mosques': [svc({ s: 'mosques' }), ['мечет'], ['mosque']],
  '/khutba': [svc({ s: 'khutba' }), ['хутб'], ['khutba']],
  '/new': [svc({ s: 'new' }), ['ислам'], ['Islam']],
  '/halal': [{ halal: 'page' }, ['желатин', 'E471', 'свинина'], ['gelatin', 'E471', 'pork']],
  '/umrah': ['umrah.html', ['умр'], ['umrah']],
  '/food': ['food.html', ['халяль'], ['halal']],
  '/games': ['games.html', ['Город света', '6–9 лет', 'бесплатн'], ['City of Light', 'ages 6–9', 'free']],
  '/arabic': ['arabic.html', ['араб'], ['Arabic']],
  '/english': ['english.html', ['англий'], null],
  '/sira': ['sira.html', ['Пророка Мухаммада ﷺ', 'Аравия до ислама', 'Хадиджа', 'Медин'], ['Prophet Muhammad ﷺ', 'Arabia before Islam', 'Khadijah', 'Madinah']],
  '/nikah': ['nikah.html', ['никах'], ['nikah']],
  '/blog': ['blog', ['Рамадан'], ['Ramadan']],
};
const MIN = 500; // letters of text; the empty shell of the app has about 60

const bad = [];
globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => '' });
async function server(q) {
  let html = '', code = 200;
  const res = { setHeader() {}, status: (s) => { code = s; return res; }, send: (b) => { html = String(b); return res; }, end: (b) => { html = String(b ?? html); return res; }, json: () => res, redirect: (s) => { code = s; return res; } };
  await (q.halal ? halalPage : svcPage)({ method: 'GET', query: q, headers: { host: 'living-muslim.app' } }, res);
  if (code !== 200) throw new Error(`answer ${code}`);
  return html;
}
function file(p) {
  for (const f of [p, `${p}/index.html`]) { try { return readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8'); } catch { /* next */ } }
  throw new Error(`no dist/${p}`);
}
/** The text of the page's body as a reader without JavaScript has it. */
export const textOf = (html) => html.slice(html.search(/<body/i)).replace(/<(script|style|template|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

let n = 0;
for (const [path, [from, ru, en]] of Object.entries(PAGES)) {
  for (const [lang, words] of [['ru', ru], ['en', en]]) {
    if (!words) continue;
    const at = lang === 'en' ? `/en${path}` : path;
    n++;
    try {
      const t = textOf(typeof from === 'string' ? file(lang === 'en' ? `en/${from}` : from) : await server({ ...from, ...(lang === 'en' ? { en: '1' } : {}) }));
      const low = t.toLowerCase();
      const miss = words.filter((w) => (w instanceof RegExp ? !w.test(t) : !low.includes(w.toLowerCase())));
      if (t.length < MIN) bad.push(`${at}: only ${t.length} letters without JavaScript`);
      else if (miss.length) bad.push(`${at}: without JavaScript there is no «${miss.join('», «')}»`);
    } catch (e) { bad.push(`${at}: ${String(e?.message || e)}`); }
  }
}

// 4.4: nothing of ours closes the site to robots of AI.
let who = [], open = false;
for (const line of file('robots.txt').split('\n')) {
  const [, k, v] = line.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) || [];
  if (!k) continue;
  if (/^user-agent$/i.test(k)) { if (!open) who = []; who.push(v); open = true; continue; }
  open = false;
  if (/^disallow$/i.test(k) && !/^(\/api\/|\/investors\/)?$/.test(v)) bad.push(`robots.txt closes ${v} to ${who.join(', ')}: robots of AI go through (api/_security.js, THE RULE)`);
}
const vercel = readFileSync(new URL('../vercel.json', import.meta.url), 'utf8').toLowerCase();
for (const b of AI_BOTS) if (vercel.includes(b.toLowerCase())) bad.push(`vercel.json treats ${b} in its own way: robots of AI get the same pages as people`);

if (bad.length) { console.error(`check-nojs:\n  ${bad.join('\n  ')}`); process.exit(1); }
console.log(`check-nojs: ${n} main pages answer without JavaScript, robots of AI are let in`);
process.exit(0);
