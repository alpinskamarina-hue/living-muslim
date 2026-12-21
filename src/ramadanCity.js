// «Рамадан 2027 в <городе>» (SEO city pages, mockup approved 06.12.2026, /mnt/project-files/seo-cities/).
// Shared by the page (src/components/RamadanCity.tsx) and the server (api/_svc.js): Ramadan's days by Umm al-Qura
// (as the app counts them), suhoor = Fajr and iftar = Maghrib in the city's own clock. Plain JS, like cities.js.
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';

export const RM_YEAR = 2027;
export const RM_PATH = `/ramadan-${RM_YEAR}`;
const HIJ = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
const hij = (dt) => { const p = HIJ.formatToParts(dt); const g = (k) => Number(p.find((v) => v.type === k)?.value); return { d: g('day'), m: g('month'), y: g('year') }; };

/** 1 Ramadan in a Gregorian year, how many days Umm al-Qura gives it (29 or 30) and the Hijri year. UTC noon dates. */
export function ramadanSpan(year = RM_YEAR) {
  let start = null, n = 0, hy = 0;
  for (let i = 0; i < 366; i++) {
    const dt = new Date(Date.UTC(year, 0, 1 + i, 12));
    const h = hij(dt);
    if (h.m === 9) { if (!start) { start = dt; hy = h.y; } n++; } else if (start) break;
  }
  return start ? { start, n, hy } : null;
}

/** «Коротко» of /ramadan-2027 (Рашид 08.12: «when does ramadan end 2027», «ramadan 2027 dates start end»): the first fast,
 *  the last fast (29 or 30 days, so the second one a day later) and Eid. Umm al-Qura; the moon and the muftiate decide. */
export function ramadanDates(year = RM_YEAR) {
  const sp = ramadanSpan(year);
  if (!sp) return null;
  const day = (i) => new Date(sp.start.getTime() + i * 86400000);
  return { hy: sp.hy, start: sp.start, eve: day(-1), last: day(sp.n - 1), last2: day(sp.n), eid: day(sp.n), eid2: day(sp.n + 1) };
}

/** The short answer and the start / end / Eid table of /ramadan-2027, in words for the page, its description and FAQ data. */
export function rmDatesText(lang) {
  const r = ramadanDates(RM_YEAR);
  if (!r) return null;
  const en = lang === 'en';
  const f = (u, wd) => new Intl.DateTimeFormat(en ? 'en-GB' : 'ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(wd ? { weekday: 'long' } : {}) }).format(u);
  const two = (a, b) => (en ? `${f(a)} or ${f(b)}` : `${f(a)} или ${f(b)}`);
  const Y = RM_YEAR;
  const note = en
    ? 'Dates are by astronomical calculation (the Umm al-Qura calendar). The exact day depends on the new moon and on the decision of your country’s muftiate or mosque, so it may move by one day.'
    : 'Даты по астрономическому расчёту (календарь Умм аль-Кура). Точный день зависит от новолуния и решения муфтията твоей страны или мечети, поэтому может сдвинуться на день.';
  const short = en
    ? `In short: Ramadan ${Y} is expected to begin on ${f(r.start, 1)} (the first fast; tarawih the evening before) and end on ${two(r.last, r.last2)}. Eid al-Fitr is expected on ${two(r.eid, r.eid2)}.`
    : `Коротко: Рамадан ${Y} ожидается с ${f(r.start)} (${f(r.start, 1).split(',')[0]}, первый пост; таравих накануне вечером) по ${two(r.last, r.last2)}. Ураза-байрам (Ид аль-Фитр) ожидается ${two(r.eid, r.eid2)}.`;
  const rows = en
    ? [['Start (first fast)', f(r.start, 1)], ['End (last fast)', two(r.last, r.last2)], ['Eid al-Fitr', two(r.eid, r.eid2)]]
    : [['Начало (первый пост)', f(r.start)], ['Конец (последний пост)', two(r.last, r.last2)], ['Ураза-байрам', two(r.eid, r.eid2)]];
  const faq = en
    ? [[`When does Ramadan ${Y} start?`, `Expected on ${f(r.start, 1)}, with tarawih the evening before. ${note}`], [`When does Ramadan ${Y} end?`, `The last fast is expected on ${two(r.last, r.last2)}: the month has 29 or 30 days. ${note}`], [`When is Eid al-Fitr ${Y}?`, `Expected on ${two(r.eid, r.eid2)}. ${note}`]]
    : [[`Когда начинается Рамадан ${Y}?`, `Ожидается ${f(r.start)}, таравих накануне вечером. ${note}`], [`Когда заканчивается Рамадан ${Y}?`, `Последний пост ожидается ${two(r.last, r.last2)}: в месяце 29 или 30 дней. ${note}`], [`Когда Ураза-байрам ${Y}?`, `Ожидается ${two(r.eid, r.eid2)}. ${note}`]];
  return { short, note, rows, faq };
}

/** 30 days (the 30th marked when Umm al-Qura gives 29): date, suhoor until, iftar, fast length in minutes. */
export function ramadanTable(c, year = RM_YEAR) {
  const sp = ramadanSpan(year);
  if (!sp) return null;
  const params = CalculationMethod[c.method]();
  params.madhab = c.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const coords = new Coordinates(c.lat, c.lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: c.tz, hour: '2-digit', minute: '2-digit', hour12: false });
  const rows = Array.from({ length: 30 }, (_, i) => {
    const u = new Date(sp.start.getTime() + i * 86400000);
    const t = new PrayerTimes(coords, new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 12), params);
    return { n: i + 1, ymd: u.toISOString().slice(0, 10), utc: u, s: hm.format(t.fajr), i: hm.format(t.maghrib), len: Math.round((t.maghrib.getTime() - t.fajr.getTime()) / 60000), maybe: i + 1 > sp.n };
  });
  const eid = new Date(sp.start.getTime() + sp.n * 86400000);
  return { year, hy: sp.hy, n: sp.n, rows, eid };
}

/** Where the city is in it today: before (days to go), during (day N) or after. */
export function ramadanNow(tb, tz, now = new Date()) {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const today = Date.UTC(...ymd.split('-').map((v, i) => Number(v) - (i === 1 ? 1 : 0)), 12);
  const d = Math.round((today - tb.rows[0].utc.getTime()) / 86400000);
  if (d < 0) return { state: 'next', daysTo: -d, day: 0 };
  if (d < tb.n) return { state: 'now', daysTo: 0, day: d + 1 };
  return { state: 'past', daysTo: 0, day: 0 };
}

/** «11 ч 14 мин» / «11 h 14 min». */
export const fastLen = (m, en) => (en ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} ч ${m % 60} мин`);
