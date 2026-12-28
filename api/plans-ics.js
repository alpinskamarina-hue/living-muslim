// Calendar subscription for «Планы» (Google, Apple, Outlook): GET /api/plans-ics?t=<secret>.
// Plans from two weeks back to two months ahead, and the five prayers for the next month, at the person's place.
// The secret is made in Профиль → Планы → ⚙︎ and can be replaced or switched off there.
import adhan from 'adhan';

const { Coordinates, CalculationMethod, PrayerTimes, Madhab, HighLatitudeRule } = adhan;
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const NAMES = { ru: { fajr: 'Фаджр', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша', jumuah: 'Джума' }, en: { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha', jumuah: "Jumu'ah" } };
const AFTER = { ru: { fajr: 'после Фаджра', dhuhr: 'после Зухра', asr: 'после Асра', maghrib: 'после Магриба', isha: 'после Иши', jumuah: 'после Джумы' }, en: { fajr: 'after Fajr', dhuhr: 'after Dhuhr', asr: 'after Asr', maghrib: 'after Maghrib', isha: 'after Isha', jumuah: "after Jumu'ah" } };
const ANCHORS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function localParts(tz, at) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute };
}
export function zoned(tz, y, m, d, hh, mm) {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const p = localParts(tz, new Date(guess));
  return guess - (Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm) - guess);
}
const keyOf = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const fromKey = (k) => k.split('-').map(Number);
const addDays = (k, n) => { const [y, m, d] = fromKey(k); const t = new Date(Date.UTC(y, m - 1, d + n)); return keyOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
const dow = (k) => { const [y, m, d] = fromKey(k); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

function onDay(p, k) {
  if (p.del || k < p.date) return false;
  if (k === p.date) return true;
  if (!p.repeat) return false;
  if (p.repeat === 'day') return true;
  if (p.repeat === 'week') return dow(p.date) === dow(k);
  return fromKey(p.date)[2] === fromKey(k)[2];
}

const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (t) => String(t || '').replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n');
/** Lines longer than 75 octets are folded, as calendars expect. */
function fold(line) {
  const b = Buffer.from(line, 'utf8');
  if (b.length <= 74) return line;
  const out = []; let cur = '';
  for (const ch of line) { if (Buffer.byteLength(cur + ch) > 73) { out.push(cur); cur = ' ' + ch; } else cur += ch; }
  out.push(cur);
  return out.join('\r\n');
}

export function buildIcs(plans, place, now = Date.now()) {
  const tz = place.tz || 'UTC';
  const lang = place.lang === 'en' ? 'en' : 'ru';
  const hasPlace = typeof place.lat === 'number' && typeof place.lng === 'number';
  let params, coords;
  if (hasPlace) {
    coords = new Coordinates(place.lat, place.lng);
    params = (CalculationMethod[place.method] || CalculationMethod.MuslimWorldLeague)();
    params.madhab = place.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
    params.highLatitudeRule = HighLatitudeRule.recommended(coords);
    const o = place.offsets || {};
    params.adjustments = { fajr: o.fajr || 0, sunrise: 0, dhuhr: o.dhuhr || 0, asr: o.asr || 0, maghrib: o.maghrib || 0, isha: o.isha || 0 };
  }
  const cache = new Map();
  const times = (k) => {
    if (!hasPlace) return null;
    if (!cache.has(k)) { const [y, m, d] = fromKey(k); cache.set(k, new PrayerTimes(coords, new Date(y, m - 1, d, 12), params)); }
    return cache.get(k);
  };
  const t0 = localParts(tz, new Date(now));
  const today = keyOf(t0.y, t0.m, t0.d);
  const ev = [];
  const add = (uid, title, start, end, allDay, desc) => {
    ev.push('BEGIN:VEVENT', `UID:${uid}@living-muslim`, `DTSTAMP:${stamp(now)}`);
    if (allDay) ev.push(`DTSTART;VALUE=DATE:${start.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(start, 1).replace(/-/g, '')}`);
    else ev.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`);
    ev.push(fold(`SUMMARY:${esc(title)}`));
    if (desc) ev.push(fold(`DESCRIPTION:${esc(desc)}`));
    ev.push('END:VEVENT');
  };

  for (const p of Array.isArray(plans) ? plans.slice(0, 2000) : []) {
    if (!p || p.del || typeof p.text !== 'string' || typeof p.date !== 'string') continue;
    for (let i = -14; i <= 60; i++) {
      const k = addDays(today, i);
      if (!(p.week ? k === p.date : onDay(p, k))) continue;
      const done = Array.isArray(p.done) && p.done.includes(k);
      const title = (done ? '✓ ' : '') + p.text.slice(0, 200);
      const desc = [p.week ? (lang === 'en' ? 'this week' : 'на неделе') : '', p.after ? AFTER[lang][p.after] : '', p.list || '', p.note || ''].filter(Boolean).join('\n');
      let start = null;
      if (p.after && ANCHORS.concat('jumuah').includes(p.after)) {
        const t = times(k);
        if (t) start = t[p.after === 'jumuah' ? 'dhuhr' : p.after].getTime() + (p.after === 'jumuah' ? 60 : 30) * 60000;
      } else if (typeof p.time === 'string' && /^\d{1,2}:\d{2}$/.test(p.time)) {
        const [y, m, d] = fromKey(k); const [hh, mm] = p.time.split(':').map(Number);
        start = zoned(tz, y, m, d, hh, mm);
      }
      const uid = `${String(p.id).slice(0, 24)}-${k}`;
      if (start == null) add(uid, title, k, null, true, desc);
      else add(uid, title, start, start + 30 * 60000, false, desc);
    }
  }
  if (hasPlace) {
    for (let i = -1; i <= 30; i++) {
      const k = addDays(today, i); const t = times(k);
      const fri = dow(k) === 5;
      for (const a of ANCHORS) {
        const s = t[a].getTime();
        add(`pr-${a}-${k}`, `🕌 ${a === 'dhuhr' && fri ? NAMES[lang].jumuah : NAMES[lang][a]}`, s, s + 15 * 60000, false, '');
      }
    }
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Living Muslim//Plans//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    fold(`X-WR-CALNAME:${lang === 'en' ? 'Living Muslim · Plans' : 'Living Muslim · Планы'}`), `X-WR-TIMEZONE:${tz}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

// ───── Шаг 4 (05.12.2026): «Напомнить мне завтра» from a service page, without an account ─────
// GET /api/plans-ics?svc=azkar&lat=42.7&lng=23.3&tz=Europe/Sofia&a=fajr&o=20 … Only the place (rounded) and the
// choice are in the address: no name, no email. The calendar refreshes it, so times follow the prayers.
const SITE = 'https://living-muslim.app';
const SV = {
  ru: {
    azkar: { m: 'Утренние азкары · 5 минут', e: 'Вечерние азкары · 5 минут', d: 'Со счётчиком, транскрипцией и переводом.' },
    quran: { t: 'Коран: джуз дня', d: 'Читай и слушай, 240 чтецов, перевод смыслов.' },
    arabic: { t: 'Арабский: урок дня · 10 минут', d: 'Фразы со звуком и транскрипцией.' },
    english: { t: 'Английский: урок дня · 10 минут', d: 'Фразы со звуком, диалоги, разговор вслух.' },
    workout: { t: 'Тренировка дня · 12 минут', d: 'Дома, без инвентаря: таймер и голос.' },
    zakat: { t: 'Закят: пора посчитать', d: 'Прошёл лунный год. Посчитай закят за минуту, суммы остаются у тебя.' },
    ramadan: { s: 'Сухур до {0}', i: 'Ифтар', d: 'Время для твоего города.' },
    cal: 'Living Muslim · {0}', fajr: 'Фаджр', asr: 'Аср', after: 'после намаза {0}',
  },
  en: {
    azkar: { m: 'Morning adhkar · 5 minutes', e: 'Evening adhkar · 5 minutes', d: 'With a counter, transliteration and translation.' },
    quran: { t: 'Quran: today\'s juz', d: 'Read and listen, 240 reciters, translation of meanings.' },
    arabic: { t: 'Arabic: today\'s lesson · 10 minutes', d: 'Phrases with audio and transliteration.' },
    english: { t: 'English: today\'s lesson · 10 minutes', d: 'Phrases with audio, dialogues, speaking.' },
    workout: { t: 'Workout of the day · 12 minutes', d: 'At home, no equipment: a timer and a voice.' },
    zakat: { t: 'Zakat: time to work it out', d: 'A lunar year has passed. Work out your zakat in a minute, the sums stay with you.' },
    ramadan: { s: 'Suhoor until {0}', i: 'Iftar', d: 'Times for your city.' },
    cal: 'Living Muslim · {0}', fajr: 'Fajr', asr: 'Asr', after: 'after {0}',
  },
};
const CALNAME = { ru: { prayer: 'Намаз', azkar: 'Азкары', quran: 'Коран', ramadan: 'Рамадан', arabic: 'Арабский', english: 'Английский', workout: 'Тренировка', zakat: 'Закят' }, en: { prayer: 'Prayer', azkar: 'Adhkar', quran: 'Quran', ramadan: 'Ramadan', arabic: 'Arabic', english: 'English', workout: 'Workout', zakat: 'Zakat' } };
const HIJRI = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'UTC', month: 'numeric' });
const hijriMonth = (k) => { const [y, m, d] = fromKey(k); return Number(HIJRI.formatToParts(new Date(Date.UTC(y, m - 1, d, 12))).find((v) => v.type === 'month')?.value); };
const fillS = (t, ...a) => t.replace(/\{(\d)\}/g, (_, i) => a[Number(i)] ?? '');

export function buildSvcIcs(q, now = Date.now()) {
  const svc = String(q.svc || '');
  const lang = q.lang === 'en' ? 'en' : 'ru';
  const L = SV[lang];
  if (!CALNAME[lang][svc]) return null;
  let tz = String(q.tz || '').slice(0, 60);
  try { new Intl.DateTimeFormat('en', { timeZone: tz || 'UTC' }); } catch { tz = ''; }
  tz = tz || 'UTC';
  const lat = Number(q.lat), lng = Number(q.lng);
  const hasPlace = q.lat !== undefined && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const place = { lat: hasPlace ? Math.round(lat * 100) / 100 : undefined, lng: hasPlace ? Math.round(lng * 100) / 100 : undefined, tz, lang, method: String(q.m || '').slice(0, 30), madhab: q.z === 'hanafi' ? 'hanafi' : 'shafi' };
  const name = fillS(L.cal, CALNAME[lang][svc]);
  if (svc === 'prayer') return buildIcs([], place, now).replace(/X-WR-CALNAME:[^\r]*/, `X-WR-CALNAME:${esc(name)}`);
  let coords, params;
  if (hasPlace) {
    coords = new Coordinates(place.lat, place.lng);
    params = (CalculationMethod[place.method] || CalculationMethod.MuslimWorldLeague)();
    params.madhab = place.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
    params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  }
  const times = (k) => { const [y, m, d] = fromKey(k); return new PrayerTimes(coords, new Date(y, m - 1, d, 12), params); };
  const t0 = localParts(tz, new Date(now));
  const today = keyOf(t0.y, t0.m, t0.d);
  const off = Math.max(0, Math.min(180, parseInt(String(q.o || '0'), 10) || 0));
  const anchors = String(q.a || '').split(',').filter((a) => ANCHORS.includes(a));
  const hm = /^\d{1,2}:\d{2}$/.test(String(q.t || '')) ? String(q.t).split(':').map(Number) : null;
  const wdays = String(q.w || '').replace(/[^0-6]/g, '');
  const ev = [];
  const add = (uid, title, start, mins, desc, url, allDay = false) => {
    ev.push('BEGIN:VEVENT', `UID:${svc}-${uid}@living-muslim`, `DTSTAMP:${stamp(now)}`);
    if (allDay) ev.push(`DTSTART;VALUE=DATE:${start.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(start, 1).replace(/-/g, '')}`);
    else ev.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(start + mins * 60000)}`);
    ev.push(fold(`SUMMARY:${esc(title)}`), fold(`DESCRIPTION:${esc(`${desc}\n${url}`)}`), fold(`URL:${url}`));
    if (!allDay) ev.push('BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc(title)}`), 'TRIGGER:PT0M', 'END:VALARM');
    ev.push('END:VEVENT');
  };
  const pre = lang === 'en' ? '/en' : '';
  const at = (k) => { if (!hm) return null; const [y, m, d] = fromKey(k); return zoned(tz, y, m, d, hm[0], hm[1]); };
  const days = (n) => Array.from({ length: n }, (_, i) => addDays(today, i - 1));
  if (svc === 'azkar' && hasPlace) {
    const set = anchors.length ? anchors : ['fajr', 'asr'];
    for (const k of days(31)) {
      const t = times(k);
      if (set.includes('fajr')) add(`m-${k}`, L.azkar.m, t.fajr.getTime() + off * 60000, 10, L.azkar.d, `${SITE}${pre}/azkar?p=m`);
      if (set.includes('asr')) add(`e-${k}`, L.azkar.e, t.asr.getTime() + off * 60000, 10, L.azkar.d, `${SITE}${pre}/azkar?p=e`);
    }
  } else if (svc === 'quran' || svc === 'arabic' || svc === 'english' || svc === 'workout') {
    const x = L[svc];
    const a = anchors[0];
    for (const k of days(31)) {
      if (svc === 'workout' && wdays && !wdays.includes(String(dow(k)))) continue;
      const start = hm ? at(k) : hasPlace && a ? times(k)[a].getTime() + off * 60000 : null;
      if (start == null) continue;
      add(k, x.t, start, svc === 'quran' ? 20 : 15, x.d, `${SITE}${pre}/${svc}`);
    }
  } else if (svc === 'ramadan' && hasPlace) {
    // Only the days of Ramadan, up to a year ahead: suhoor ends at Fajr, iftar at Maghrib.
    let n = 0;
    for (let i = -1; i <= 400 && n < 31; i++) {
      const k = addDays(today, i);
      if (hijriMonth(k) !== 9) { if (n) break; continue; }
      n++;
      const t = times(k);
      const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(t.fajr);
      add(`s-${k}`, fillS(L.ramadan.s, f), t.fajr.getTime() - 40 * 60000, 40, L.ramadan.d, `${SITE}${pre}/ramadan`);
      add(`i-${k}`, L.ramadan.i, t.maghrib.getTime(), 20, L.ramadan.d, `${SITE}${pre}/ramadan`);
    }
  } else if (svc === 'zakat') {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(q.d || '')) ? String(q.d) : addDays(today, 354);
    add(`y-${d}`, L.zakat.t, d, 0, L.zakat.d, `${SITE}${pre}/zakat`, true);
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Living Muslim//Services//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    fold(`X-WR-CALNAME:${esc(name)}`), `X-WR-TIMEZONE:${tz}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', 'X-PUBLISHED-TTL:PT12H',
    ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

export default async function handler(req, res) {
  if (req.query?.svc) {
    const ics = buildSvcIcs(req.query);
    if (!ics) return res.status(404).send('Not found');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="living-muslim-${String(req.query.svc).replace(/[^a-z]/g, '')}.ics"`);
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    return res.send(ics);
  }
  const t = String(req.query?.t || '');
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(t)) return res.status(404).send('Not found');
  const r = await fetch(`${SB}/rest/v1/rpc/lm_plans_feed`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_key: t }) });
  if (!r.ok) return res.status(502).send('Calendar is not available right now');
  const j = await r.json().catch(() => null);
  if (!j) return res.status(404).send('Not found');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="living-muslim-plans.ics"');
  res.setHeader('Cache-Control', 'private, max-age=900');
  return res.send(buildIcs(j.plans, j.place || {}));
}
