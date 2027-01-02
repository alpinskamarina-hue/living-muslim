// Notifications: how often, the assistant's message of the day, day 2 / day 7, Friday (api/push-tick.js, api/_tips.js),
// and the phone's side: topic codes and when the app may ask (src/tips.ts). node tests/unit-reminders.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
const { events, quietText } = await import('../api/push-tick.js');
const { TIPS, tipOf } = await import('../api/_tips.js');
let n = 0;
const ok = (name, f) => { f(); n++; console.log('✓', name); };

const H = { fajr: { n: 1 }, dhuhr: { n: 2 }, asr: { n: 1, q: 1 }, isha: { n: 1 } };
const base = { lat: 55.79, lng: 49.12, tz: 'Europe/Moscow', method: 'MuslimWorldLeague', city: 'Казань', prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], before: 0, ainame: 'Юсуф', sadaqa: 'fri', tips: ['c_habits', 'c_quran', 't_goal'], freq: 'all', back: true, friday: true, lang: 'ru' };
const on = (day, seen, more = {}) => ({ now: Date.parse(`${day}T09:00:00Z`), p: { ...base, seen, nudge: { d: seen, b: H, p: H }, ...more } });
const list = (day, seen, more) => { const { now, p } = on(day, seen, more); return events(p, now).list; };
const kinds = (l) => l.map((e) => e.key.slice(11)).sort();
const hour = (e, tz = 'Europe/Moscow') => { const [h, m] = new Date(e.at).toLocaleTimeString('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).split(':').map(Number); return h + m / 60; };
const WED = '2026-12-23', FRI = '2026-12-25';

ok('every prayer: 5 prayers, 2 habit nudges, one message of the assistant', () => {
  const l = list(WED, WED);
  assert.deepEqual(kinds(l), ['asr', 'dhuhr', 'fajr', 'h-asr', 'h-fajr', 'isha', 'maghrib', 'tip']);
  const asr = l.find((e) => e.key.endsWith(':asr'));
  assert.equal(asr.title, 'Время Асра'); assert.match(asr.body, /^Казань, \d\d:\d\d\. Отметь, когда прочитаешь\.$/);
  assert.equal(l.find((e) => e.key.endsWith(':tip')).title, 'Юсуф');
  assert.equal(l.find((e) => e.key.endsWith('h-asr')).title, 'Юсуф · после Асра');
});
ok('once a day: exactly one message every day of two weeks', () => {
  for (let i = 0; i < 14; i++) { const d = new Date(Date.parse('2026-12-14') + i * 864e5).toISOString().slice(0, 10); assert.equal(list(d, d, { freq: 'day' }).length, 1, d); }
});
ok('Fridays only: one on Friday, nothing on other days, no day 2', () => {
  assert.equal(list(FRI, FRI, { freq: 'fri' }).length, 1); assert.equal(list(WED, WED, { freq: 'fri' }).length, 0);
  assert.equal(list(WED, '2026-12-21', { freq: 'fri' }).length, 0);
  assert.equal(list(FRI, '2026-12-23', { freq: 'fri' }).length, 1);
});
ok('away: day 2 and day 7, silence between and after (prayer times stay as chosen)', () => {
  const at = (q) => kinds(list(WED, new Date(Date.parse(WED) - q * 864e5).toISOString().slice(0, 10), { prayers: [] }));
  assert.deepEqual(at(1), ['h-asr', 'h-fajr', 'tip']); assert.deepEqual(at(2), ['back']); assert.deepEqual(at(7), ['back']);
  for (const q of [3, 4, 5, 6, 8, 9, 14, 40]) assert.deepEqual(at(q), [], `day ${q}`);
  assert.equal(list(WED, '2026-12-21').find((e) => e.key.endsWith(':back')).body, 'Продолжи с того, где остановился. Хватит одного намаза.');
  assert.match(list(WED, '2026-12-21', { she: true }).find((e) => e.key.endsWith(':back')).body, /остановилась/);
  assert.deepEqual(kinds(list(WED, '2026-12-21', { prayers: [], back: false })), []);
});
ok('Friday: one message; day 2 on a Friday replaces it; al-Kahf and sadaqa take turns', () => {
  assert.equal(list(FRI, FRI, { prayers: [], habits: false }).length, 1);
  assert.deepEqual(kinds(list(FRI, '2026-12-23', { prayers: [] })), ['back']);
  const two = [FRI, '2027-01-01'].map((d) => kinds(list(d, d, { prayers: [], habits: false }))[0]).sort();
  assert.deepEqual(two, ['friday', 'sadaqa']);
  assert.deepEqual(kinds(list(FRI, FRI, { prayers: [], habits: false, friday: false, sadaqa: 'off' })), ['tip']);
});
ok('the messages come between 9 and 21 and never at a prayer, all year, in 5 cities', () => {
  const cities = [[55.79, 49.12, 'Europe/Moscow'], [52.37, 4.9, 'Europe/Amsterdam'], [21.42, 39.83, 'Asia/Riyadh'], [40.71, -74, 'America/New_York'], [59.93, 30.33, 'Europe/Moscow']];
  let near = 0, all = 0;
  for (const [lat, lng, tz] of cities) for (let i = 0; i < 365; i += 5) {
    const d = new Date(Date.parse('2027-01-02') + i * 864e5).toISOString().slice(0, 10);
    for (const seen of [d, new Date(Date.parse(d) - 2 * 864e5).toISOString().slice(0, 10)]) {
      const l = events({ ...base, lat, lng, tz, habits: false, seen }, Date.parse(`${d}T12:00:00Z`)).list;
      const pr = l.filter((e) => /^prayer-/.test(e.tag));
      for (const e of l.filter((x) => /:(tip|back|friday|sadaqa)$/.test(x.key))) {
        all++; const h = hour(e, tz); assert.ok(h >= 9 && h <= 21, `${d} ${tz} ${e.key} ${h}`);
        if (pr.some((p) => Math.abs(p.at - e.at) < 20 * 60000)) near++;
      }
    }
  }
  assert.equal(near, 0, `${near} of ${all} too close to a prayer`);
});
ok('topics go round day after day, with both wordings', () => {
  const codes = ['c_habits', 'c_quran', 't_goal'], seen = new Set();
  for (let i = 0; i < 6; i++) seen.add(tipOf(codes, new Date(Date.parse(WED) + i * 864e5).toISOString().slice(0, 10), false).body);
  assert.equal(seen.size, 5); // 2 + 2 + 1 texts
  assert.equal(tipOf(['constructor', '__proto__', 5, 'x'], WED, false), null);
});
ok('adhkar: 25 minutes after Fajr and Asr, one reminder after a prayer, not when read', () => {
  const l = list(WED, WED, { azkar: true });
  assert.deepEqual(kinds(l), ['asr', 'dhuhr', 'fajr', 'isha', 'maghrib', 'tip', 'z-asr', 'z-fajr']);
  const z = l.find((e) => e.key.endsWith('z-asr')), asr = l.find((e) => e.key.endsWith(':asr'));
  assert.equal(z.title, 'Вечерние азкары'); assert.equal(z.body, 'Пара минут после Асра. Потом Коран, хватит и минимума.'); assert.equal(z.at - asr.at, 25 * 60000); assert.equal(z.tag, 'azkar-e');
  assert.equal(list(WED, WED, { azkar: true, habits: false }).find((e) => e.key.endsWith('z-fajr')).body, 'Пара минут после Фаджра.');
  assert.deepEqual(kinds(list(WED, WED, { azkar: true, az: { d: WED, m: 1, e: 1 } })), ['asr', 'dhuhr', 'fajr', 'h-asr', 'h-fajr', 'isha', 'maghrib', 'tip']);
  assert.ok(kinds(list(WED, WED, { azkar: true, az: { d: '2026-12-22', m: 1, e: 1 } })).includes('z-fajr'), 'yesterday does not count');
  assert.equal(list(WED, WED, { azkar: true, freq: 'day' }).length, 1); assert.ok(!kinds(list(WED, '2026-12-20', { azkar: true })).some((k) => k.startsWith('z-')), 'silent when away');
  assert.ok(!kinds(list(WED, WED, { azkar: true, quiet: true })).some((k) => k.startsWith('z-')));
  assert.ok(!/[А-Яа-я]/.test(JSON.stringify(list(WED, WED, { azkar: true, lang: 'en', city: 'Kazan', ainame: 'Yusuf' }).filter((e) => /z-/.test(e.key)))));
});
ok('an old phone (no new fields) keeps working; quiet mode shows no religious words', () => {
  const old = { ...base, nudge: { d: WED, b: H, p: H } }; for (const k of ['tips', 'freq', 'back', 'friday', 'city']) delete old[k];
  assert.deepEqual(kinds(events(old, Date.parse(`${WED}T09:00:00Z`)).list), ['asr', 'dhuhr', 'fajr', 'h-asr', 'h-dhuhr', 'h-fajr', 'isha', 'maghrib']);
  assert.equal(quietText({ quiet: true, lang: 'ru' }, { title: 'x', body: 'Коран' }).title, 'Время для себя');
});

// ----- the phone -----
const stub = { name: 's', setup(b) { b.onResolve({ filter: /^\.\/(cloud|guide|tgRemind)$/ }, (a) => ({ path: a.path, namespace: 's' })); b.onLoad({ filter: /.*/, namespace: 's' }, () => ({ contents: 'export const myCircles=()=>globalThis.CIR||[],tgOn=()=>false', loader: 'js' })); } };
const js = (await build({ entryPoints: [new URL('../src/tips.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', plugins: [stub] })).outputFiles[0].text;
const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
const T = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
ok('every topic of the phone has words and a screen; nothing private among them', () => {
  const src = readFileSync(new URL('../src/tips.ts', import.meta.url), 'utf8');
  const codes = [...src.matchAll(/'([ct]_[a-z]+)'/g)].map((m) => m[1]);
  assert.ok(codes.length > 18); for (const c of codes) assert.ok(TIPS[c], c);
  for (const [c, t] of Object.entries(TIPS)) { assert.ok(T.TIP_GO[t.go], `${c} → ${t.go}`); assert.ok(codes.includes(c), `${c} is never sent`); assert.equal(t.ru.length, t.en.length, c); for (const x of [...t.ru, ...t.en]) assert.ok(x.length <= 110, `${c}: ${x.length}`); }
});
ok('codes: started first, two to one with new ones', () => {
  const c = T.tipCodes({ habits: [{ status: 'active' }], quran: { surah: 18, ayah: 5 }, goals: [], books: [], log: {}, prayers: {} }, WED);
  assert.deepEqual(c.slice(0, 3), ['c_habits', 'c_quran', 't_goal']); assert.equal(new Set(c).size, c.length); assert.ok(c.length <= 20);
  assert.ok(c.includes('t_safar') && c.includes('t_mentor')); store['lm.secs'] = JSON.stringify({ safar: 1 });
  assert.ok(!T.tipCodes({ habits: [], goals: [], books: [], log: {}, prayers: {} }, WED).includes('t_safar'), 'an opened service is not explained again'); delete store['lm.secs'];
});
ok('asking: «Не сейчас» → again after 3 days → never', () => {
  const real = Date.now; let t = real(); Date.now = () => t;
  assert.equal(T.mayAskRemind({ on: true }), false); assert.equal(T.mayAskRemind(), true); T.remindAsked();
  assert.equal(T.mayAskRemind(), false); t += 2 * 864e5; assert.equal(T.mayAskRemind(), false);
  t += 2 * 864e5; assert.equal(T.mayAskRemind(), true); T.remindAsked(); t += 400 * 864e5; assert.equal(T.mayAskRemind(), false);
  Date.now = real;
});
console.log(`\n${n} ok`);
process.exit(0);
