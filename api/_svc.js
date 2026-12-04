// Services on their own addresses (wave 1, mockup approved 04.12.2026), made like /halal:
// living-muslim.app/prayer, /qibla, /zakat, /test/umrah|salah|hard (and /en/…), plus /circle/<code> (only a link
// preview that opens the circle in the app). Each page is the app's own index.html with its own title and
// link-preview tags; the picture under the link is drawn here. Nothing is stored.
// Reached through api/hit.js (?svc=page | ?svc=img), because the Hobby plan allows only 12 functions.
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import { appShell, crescent, loadFonts } from './_halal.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

export const SVC = ['prayer', 'qibla', 'zakat', 'test'];
const TESTS = ['umrah', 'salah', 'hard'];

const T = {
  ru: {
    prayer: { kick: 'ВРЕМЯ НАМАЗА', title: 'Время намаза · Living Muslim', h: 'Время намаза для твоего города', d: 'Точное время пяти намазов на сегодня для любого города мира, со сменой мазхаба. Бесплатно и без регистрации.', foot: 'Время для твоего города' },
    qibla: { kick: 'КИБЛА', title: 'Кибла и мечети рядом · Living Muslim', h: 'Где кибла? Компас прямо в телефоне', d: 'Направление на Каабу из любого места и ближайшие мечети. Бесплатно и без регистрации.', foot: 'Кибла из любого места' },
    zakat: { kick: 'ЗАКЯТ', title: 'Калькулятор закята · Living Muslim', h: 'Посчитай свой закят за минуту', d: 'Нисаб по золоту или серебру, 2,5% от того, что лежит год. Цифры остаются только на твоём телефоне. Бесплатно.', foot: 'Цифры не уходят с телефона' },
    test: {
      umrah: { kick: 'ТЕСТ', title: 'Тест: готов ли ты к умре? · Living Muslim', h: 'Готов ли ты к умре?', d: '12 вопросов, 3 минуты. Узнаешь, что уже готово и что осталось до поездки. Бесплатно.', foot: 'Пройди тест за 3 минуты' },
      salah: { kick: 'ТЕСТ', title: 'Тест «Намаз и Коран» · Living Muslim', h: 'Намаз и Коран: где ты сейчас?', d: 'Короткий тест: что уже получается в намазе и чтении Корана и с чего начать. Бесплатно.', foot: 'Пройди тест за 3 минуты' },
      hard: { kick: 'ТЕСТ', title: 'Тест «Что мне даётся труднее» · Living Muslim', h: 'Что мне даётся труднее?', d: 'Вера, тело, питание, ум: короткий тест покажет, где труднее всего и с чего начать. Бесплатно.', foot: 'Пройди тест за 3 минуты' },
    },
    services: { kick: 'СЕРВИСЫ', title: 'Сервисы · Living Muslim', h: 'Время намаза, кибла, закят, халяль-сканер', d: 'Полезное для мусульманина каждый день. Бесплатно и без регистрации.', foot: 'Бесплатно · без регистрации' },
    circle: { kick: 'КРУГ', h: 'Тебя зовут в круг', named: 'Тебя зовут в круг «{0}»', d: 'Намаз, Коран и привычки вместе с близкими. Присоединяйся в Living Muslim.', foot: 'Вместе легче не бросать' },
    city: 'Время намаза: {0}', names: ['Фаджр', 'Зухр', 'Аср', 'Магриб', 'Иша'],
  },
  en: {
    prayer: { kick: 'PRAYER TIMES', title: 'Prayer times · Living Muslim', h: 'Prayer times for your city', d: 'Exact times of the five prayers today for any city in the world, with your madhab. Free, no sign-up.', foot: 'Times for your city' },
    qibla: { kick: 'QIBLA', title: 'Qibla and mosques nearby · Living Muslim', h: 'Where is the qibla? A compass in your phone', d: 'The direction of the Kaaba from anywhere, and the nearest mosques. Free, no sign-up.', foot: 'Qibla from anywhere' },
    zakat: { kick: 'ZAKAT', title: 'Zakat calculator · Living Muslim', h: 'Work out your zakat in a minute', d: 'Nisab by gold or silver, 2.5% of what you have held for a year. Your numbers stay on your phone. Free.', foot: 'Your numbers stay on your phone' },
    test: {
      umrah: { kick: 'TEST', title: 'Test: are you ready for umrah? · Living Muslim', h: 'Are you ready for umrah?', d: '12 questions, 3 minutes. See what is ready and what is left before the trip. Free.', foot: 'Take the test in 3 minutes' },
      salah: { kick: 'TEST', title: 'Test: prayer and Quran · Living Muslim', h: 'Prayer and Quran: where are you now?', d: 'A short test: what already works in your prayer and Quran reading, and where to start. Free.', foot: 'Take the test in 3 minutes' },
      hard: { kick: 'TEST', title: 'Test: what is hardest for me? · Living Muslim', h: 'What is hardest for me?', d: 'Faith, body, food, mind: a short test shows where it is hardest and where to start. Free.', foot: 'Take the test in 3 minutes' },
    },
    services: { kick: 'TOOLS', title: 'Tools · Living Muslim', h: 'Prayer times, qibla, zakat, halal scanner', d: 'Useful things for a Muslim every day. Free, no sign-up.', foot: 'Free · no sign-up' },
    circle: { kick: 'CIRCLE', h: 'You are invited to a circle', named: 'You are invited to the circle «{0}»', d: 'Prayer, Quran and habits together with the people close to you. Join on Living Muslim.', foot: 'Easier to keep going together' },
    city: 'Prayer times: {0}', names: ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'],
  },
};

const fill = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[Number(i)] ?? '');
const hostOf = (req) => String(req.headers['x-forwarded-host'] || req.headers.host || 'living-muslim.app').replace(/[^a-z0-9.:-]/gi, '');

/** Today's five times for a place shared in the link (?lat=&lng=&tz=&m=&z=), or null. */
function linkTimes(q, lang) {
  const lat = Number(q.lat), lng = Number(q.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  let tz = clean(q.tz, 60);
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = ''; }
  if (!tz) return null;
  const method = CalculationMethod[clean(q.m, 30)] ? clean(q.m, 30) : 'MuslimWorldLeague';
  const params = CalculationMethod[method]();
  params.madhab = q.z === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const coords = new Coordinates(lat, lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  // «Today» where the place is: the date there, at noon, so the day does not slip at night.
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [y, mo, d] = ymd.split('-').map(Number);
  const t = new PrayerTimes(coords, new Date(y, mo - 1, d, 12), params);
  const hm = (x) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(x);
  const day = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ru-RU', { timeZone: tz, day: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, mo - 1, d, 12)));
  return { city: clean(q.c, 40), day, times: [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha].map(hm) };
}

/** What a page is about: the words and the address of its picture. */
function look(req) {
  const lang = req.query.en ? 'en' : 'ru';
  const s = String(req.query.s || '');
  const t = T[lang];
  if (s === 'circle') {
    const code = clean(req.query.code, 16).replace(/[^a-z0-9]/gi, '');
    const n = clean(req.query.n, 40);
    return { lang, s, code, n, kick: t.circle.kick, h: n ? fill(t.circle.named, n) : t.circle.h, d: t.circle.d, foot: t.circle.foot, title: n ? fill(t.circle.named, n) : t.circle.h };
  }
  if (s === 'test') {
    const k = TESTS.includes(String(req.query.k)) ? String(req.query.k) : 'umrah';
    const x = t.test[k];
    return { lang, s, k, ...x, path: `/test/${k}` };
  }
  if (s === 'services') return { lang, s, ...t.services, path: '/services' };
  if (!SVC.includes(s)) return null;
  const x = t[s];
  const pt = s === 'prayer' ? linkTimes(req.query, lang) : null;
  return { lang, s, ...x, pt, path: `/${s}`, title: pt?.city ? `${fill(t.city, pt.city)} · ${pt.day}` : x.title };
}

/** GET ?svc=page&s=…: the service's page with its own title and link preview. */
export async function svcPage(req, res) {
  const L = look(req);
  if (!L) return res.status(404).end();
  if (L.s === 'services') return res.redirect(302, L.lang === 'en' ? '/en/services' : '/services'); // a page of its own (scripts/landing.mjs)
  const host = hostOf(req);
  const origin = `https://${host}`;
  const keep = new URLSearchParams();
  for (const k of ['lat', 'lng', 'tz', 'm', 'z', 'c']) if (req.query[k]) keep.set(k, clean(req.query[k], 60));
  const imgQ = new URLSearchParams({ svc: 'img', s: L.s, ...(L.k ? { k: L.k } : {}), ...(L.lang === 'en' ? { en: '1' } : {}), ...(L.pt ? Object.fromEntries(keep) : {}), ...(L.s === 'circle' && L.n ? { n: L.n } : {}) });
  const img = `${origin}/api/hit?${imgQ}`;
  const pre = L.lang === 'en' ? '/en' : '';
  const desc = L.pt ? `${T[L.lang].names.map((n, i) => `${n} ${L.pt.times[i]}`).join(' · ')}. ${L.d}` : L.d;
  if (L.s === 'circle') {
    // Only a preview: people go straight on into the circle in the app.
    const q = new URLSearchParams({ c: L.code.toLowerCase() });
    if (L.n) q.set('n', L.n);
    const k = clean(req.query.k, 20).replace(/[^a-z-]/g, '');
    if (k) q.set('k', k);
    const um = clean(req.query.umrah, 12).replace(/[^a-z]/g, '');
    if (um) q.set('umrah', um);
    if (L.lang === 'en') q.set('lang', 'en');
    const to = `/app/?${q}`;
    const meta = ogTags({ title: L.title, desc, url: `${origin}/circle/${L.code}`, img, app: 'Living Muslim' });
    const html = `<!doctype html><html lang="${L.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${meta}<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${esc(to)}"></head><body><script>location.replace(${JSON.stringify(to)})</script></body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    return res.status(200).send(html);
  }
  const meta = ogTags({ title: L.title, desc, url: `${origin}${pre}${L.path}`, canon: `https://living-muslim.app${pre}${L.path}`, img, app: L.h });
  const base = await appShell(host);
  let html;
  if (base) {
    html = base.replace(/<meta name="apple-mobile-web-app-title"[^>]*>\n?/, '')
      .replace(/<title>[^<]*<\/title>/, meta)
      .replace('<html lang="ru">', `<html lang="${L.lang}">`)
      .replace('data-page="app"', `data-page="${L.s === 'test' ? `test-${L.k}` : L.s}"`);
  } else {
    const to = `/app/?tab=practice${L.lang === 'en' ? '&lang=en' : ''}`;
    html = `<!doctype html><html lang="${L.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${meta}<meta http-equiv="refresh" content="0;url=${to}"></head><body><script>location.replace(${JSON.stringify(to)})</script></body></html>`;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', base ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store');
  return res.status(200).send(html);
}

function ogTags({ title, desc, url, canon, img, app }) {
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    canon ? `<link rel="canonical" href="${esc(canon)}">` : '',
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Living Muslim">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="apple-mobile-web-app-title" content="${esc(app)}">`,
  ].filter(Boolean).join('\n');
}

// ---------- the preview picture (1200×630 PNG) ----------

const h = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

/** GET ?svc=img&s=…: the picture shown in WhatsApp / Telegram under the link (and «Отправить картинкой»). */
export async function svcImage(req, res) {
  const L = look(req);
  if (!L) return res.status(404).end();
  const f = await loadFonts();
  const site = `living-muslim.app${L.s === 'circle' ? '' : L.path}`;
  const top = h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 56px', height: 110, background: 'linear-gradient(160deg, #0d4634, #1b5f4c)', color: '#FBF4E6' },
    h('div', { display: 'flex', alignItems: 'center', gap: 16, fontFamily: 'Sans', fontWeight: 700, fontSize: 30, letterSpacing: 3 }, crescent(40, '#E0B45C'), L.kick),
    h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 38 }, 'Living Muslim'));
  const foot = h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 56px', height: 96, background: '#F1E4C8', color: '#8F6519', fontFamily: 'Sans', fontWeight: 700, fontSize: 32 },
    h('div', { display: 'flex' }, L.foot), h('div', { display: 'flex' }, site));
  let mid;
  if (L.pt) {
    const names = T[L.lang].names;
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 26, padding: '0 56px' },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 56, color: '#2B2219' }, `${L.pt.city || ''}${L.pt.city ? ' · ' : ''}${L.pt.day}`),
      h('div', { display: 'flex', gap: 14 }, ...L.pt.times.map((tm, i) => h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, background: '#FFFBF4', border: '2px solid #E8DCC6', borderRadius: 24, padding: '18px 0' },
        h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 28, color: '#6B5B47' }, names[i]),
        h('div', { display: 'flex', fontFamily: 'Sans', fontWeight: 700, fontSize: 50, color: '#11553A' }, tm)))));
  } else {
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 20, padding: '0 56px' },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: L.h.length > 34 ? 58 : 68, color: '#2B2219', lineHeight: 1.1 }, L.h),
      h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 31, color: '#6B5B47', lineHeight: 1.4 }, L.d));
  }
  const tree = h('div', { display: 'flex', flexDirection: 'column', width: 1200, height: 630, background: '#F6EFE3' }, top, mid, foot);
  const { ImageResponse } = await import('@vercel/og');
  const img = new ImageResponse(tree, { width: 1200, height: 630, fonts: f });
  const buf = Buffer.from(await img.arrayBuffer());
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', L.pt ? 'public, s-maxage=1800' : 'public, s-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).send(buf);
}
