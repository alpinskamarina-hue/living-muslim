// Called once a minute by the database scheduler (pg_cron). Sends due prayer and muhasabah reminders,
// habit nudges after prayers and «new course» notices.
import webpush from 'web-push';
import adhan from 'adhan';
import { BUILTIN_COURSES } from './_builtin-courses.js';
import { gaCron, gaRefresh } from './_ga.js';
import { aiClient } from './_aicost.js';
import { setOidc } from './_models.js';
import { callApi, callSweep } from './_call.js';
import { dropSub, hakimCron, hakimOwner } from './_hakim.js';
import { katibaCron } from './_katiba.js';
import { jobsCircleCron } from './_jobsCircle.js';
import { aminCallback, aminCron } from './_amin.js';
import { blogCommentsCron } from './_blogc.js';
import { blogCron } from './_blog.js';
import { khazinCron } from './_khazin.js';
import { khabarCron } from './_khabar.js';
import { bashirCron } from './_bashir.js';
import { safirCron, safirCallback } from './_safir.js';
import { cmHook } from './_safir_comments.js';
import { HOOK as TG_HOOK, hookSecret, kutubiCron, kutubiHook } from './_kutubi.js';
import { epHash, hookAlive, isAssist, remindHook, remindStranger, remindTg, tgList } from './_remind_tg.js';
import { lettersCron, lettersTest, mailPage } from './_letters.js';
import { mailPoll } from './_mailwatch.js';
import { nkGrowCron } from './_nkgrow.js';
import { muallimTick } from './_muallim.js';
import { rashidCron } from './_rashid.js';
import { muhtasibCron, nkWatch } from './_muhtasib.js';
import { mediaClean, upostAuto, socAuto } from './_upostAuto.js';
import { svcReviewsAuto } from './_svcReviews.js';
import { khadijaCron } from './_khadija.js';
import { asstCron } from './_asst.js';
import { mentorCron } from './_mentor_check.js';
import { mentorProbe } from './_mentor.js';
import { jobsScout } from './_jobs.js';
import { jaHook, jaRound, jaTick, jaWire } from './_jobsAgent.js';
import { MORNING, jobsChatTick, jobsMorning, talkEvents } from './_jobsPush.js';
import { circleCron } from './_circle_watch.js';
import { appCron } from './_app_watch.js';
import { ideasCron } from './_desk.js';
import { pauseCron, pausedNow, pauseText } from './_pause.js';
import { linksCron } from './_links.js';
import { taskPrCron } from './_task_pr.js';
import { fbLiveCron } from './_fb_live.js';
import { shipCron } from './_ship.js';
import { runsSave } from './_runs.js';
import { daysText, freqOf, quietDays, tipOf } from './_tips.js';

const { Coordinates, CalculationMethod, PrayerTimes, Madhab, HighLatitudeRule } = adhan;
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const WINDOW_MS = 15 * 60 * 1000;
const NAMES = { fajr: 'Фаджр', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша' };
const AFTER = { fajr: 'Фаджра', dhuhr: 'Зухра', asr: 'Асра', maghrib: 'Магриба', isha: 'Иши' };

const rpcTargets = (secret) => rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function localParts(tz, at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute, key: `${p.year}-${p.month}-${p.day}` };
}
/** UTC instant for a wall-clock time in a time zone. */
function zoned(tz, y, m, d, hh, mm) {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const p = localParts(tz, new Date(guess));
  const off = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm) - guess;
  return guess - off;
}
const hhmm = (ms, tz) => new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));

const RPUSH_DEFAULT = { suhoor: 45, iftar: 15, tarawih: false, nights: true, fitr: true };
const NAMES_EN = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

/** Day of Ramadan (1..30) for a calendar date, by the Umm al-Qura calendar, or null. */
export function ramadanDayOf(y, m, d) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric' }).formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
    const g = (t) => Number(parts.find((p) => p.type === t)?.value);
    return g('month') === 9 ? g('day') : null;
  } catch { return null; }
}

/** Suhoor, iftar, tarawih, odd nights and zakat al-fitr. Texts in the user's language. */
function ramadanEvents(prefs, day, tz, t, params, coords) {
  const R = { ...RPUSH_DEFAULT, ...(prefs.ramadan || {}) };
  const en = prefs.lang === 'en';
  const rd = ramadanDayOf(day.y, day.m, day.d);
  const nx = new Date(Date.UTC(day.y, day.m - 1, day.d + 1));
  const night = ramadanDayOf(nx.getUTCFullYear(), nx.getUTCMonth() + 1, nx.getUTCDate());
  const out = [];
  const at = (k, ms, title, body) => out.push({ key: `${day.key}:r-${k}`, at: ms, title, body, tag: `ramadan-${k}` });
  const fmt = (ms) => hhmm(ms, tz);
  if (rd && R.suhoor > 0) {
    at('suhoor', t.fajr.getTime() - R.suhoor * 60000,
      en ? `Suhoor: ${R.suhoor} min left` : `Сухур: осталось ${R.suhoor} мин`,
      en ? `Fajr at ${fmt(t.fajr.getTime())}. "Eat suhoor, for in suhoor there is blessing." Day ${rd} of Ramadan.` : `Фаджр в ${fmt(t.fajr.getTime())}. «Ешьте сухур, ведь в сухуре баракат». ${rd}-й день Рамадана.`);
  }
  if (rd && R.iftar >= 0) {
    at('iftar', t.maghrib.getTime() - R.iftar * 60000,
      R.iftar ? (en ? `Iftar in ${R.iftar} min` : `Ифтар через ${R.iftar} мин`) : (en ? 'Time for iftar' : 'Время ифтара'),
      en ? `Maghrib at ${fmt(t.maghrib.getTime())}. Now is a time when du‘a is answered. Dhahaba-dh-dhama’u wabtallati-l-‘uruqu wa thabata-l-ajru in sha’ Allah.` : `Магриб в ${fmt(t.maghrib.getTime())}. Время, когда принимается дуа. Захаба-з-зама’у ва-бталляти-ль-‘урук ва сабата-ль-аджру ин ша’а-Ллах.`);
  }
  if (night && R.tarawih) {
    at('tarawih', t.isha.getTime() + 20 * 60000,
      en ? `Night ${night} of Ramadan` : `${night}-я ночь Рамадана`,
      en ? 'Tarawih tonight? Mark it in the app once you have prayed.' : 'Таравих сегодня? Отметь в приложении, когда помолишься.');
  }
  if (night === 1 && R.nights) {
    at('first', t.maghrib.getTime() + 20 * 60000,
      en ? 'Ramadan Mubarak! 🌙' : 'Рамадан мубарак! 🌙',
      en ? 'Tonight is the first night of Ramadan and tomorrow the first fast. Make your intention.' : 'Сегодня первая ночь Рамадана, завтра первый день поста. Не забудь намерение.');
  }
  if (night && night >= 21 && night % 2 && R.nights) {
    const tf = new PrayerTimes(coords, new Date(nx.getUTCFullYear(), nx.getUTCMonth(), nx.getUTCDate(), 12), params);
    const third = t.maghrib.getTime() + ((tf.fajr.getTime() - t.maghrib.getTime()) * 2) / 3;
    at('odd', t.isha.getTime() + 30 * 60000,
      en ? `Night ${night}: an odd night` : `${night}-я ночь, нечётная`,
      en ? `It may be Laylat al-Qadr. The last third begins at ${fmt(third)}. Your night plan and du‘a list are in the app.` : `Может быть, это Ляйлят аль-Кадр. Последняя треть ночи с ${fmt(third)}. План ночи и твой список дуа в приложении.`);
  }
  if (rd === 27 && R.fitr) {
    at('fitr', zoned(tz, day.y, day.m, day.d, 12, 0),
      en ? 'Zakat al-fitr' : 'Закят аль-фитр',
      en ? 'Eid is two or three days away. Give zakat al-fitr for yourself and your family before the Eid prayer.' : 'До Ида два-три дня. Отдай закят аль-фитр за себя и семью до праздничного намаза.');
  }
  return out;
}

const ORDER = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const NUDGE_AFTER_MS = 25 * 60 * 1000;
const ruDeeds = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'дело' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'дела' : 'дел');

/**
 * Habit nudges, 25 minutes after a prayer, at most 3 a day (2 when the assistant also writes about the app that day).
 * The phone sends only counts per prayer (b: all active habits, p: what is still open today, q: one of them is Quran),
 * never habit names. The prayers are picked from b, Quran first, so the set stays the same all day.
 * Two days without opening the app: silence here, the day 2 and day 7 messages (backEvents) speak instead.
 */
export function nudgeEvents(prefs, day, t) {
  const N = prefs.nudge;
  if (prefs.habits === false || !N || !N.b || freqOf(prefs) !== 'all') return [];
  if (quietDays(prefs, day.key) >= 2) return [];
  const en = prefs.lang === 'en';
  const chosen = ORDER.filter((a) => t[a] && N.b[a]?.n > 0)
    .sort((x, y) => (N.b[y].q ? 1 : 0) - (N.b[x].q ? 1 : 0) || ORDER.indexOf(x) - ORDER.indexOf(y))
    .slice(0, Array.isArray(prefs.tips) && prefs.tips.length ? 2 : 3);
  const open = N.d === day.key ? N.p || {} : N.b;
  const out = [];
  for (const a of ORDER.filter((x) => chosen.includes(x))) {
    const v = open[a];
    if (!v || !(v.n > 0)) continue;
    const n = v.n, q = Boolean(v.q);
    const body = en
      ? q ? (n > 1 ? `Quran and ${n - 1} more. Even the minimum counts.` : 'Time for your Quran. Even the minimum counts.')
        : n > 1 ? `${n} small deeds are waiting. Even the minimum counts.` : 'One small deed is waiting. Even the minimum counts.'
      : q ? (n > 1 ? `Коран и ещё ${n - 1} ${ruDeeds(n - 1)}. Хватит и минимума.` : 'Время для Корана. Хватит и минимума.')
        : n > 1 ? `Тебя ждут ${n} ${ruDeeds(n)}. Хватит и минимума.` : 'Тебя ждёт одно маленькое дело. Хватит и минимума.';
    out.push({ key: `${day.key}:h-${a}`, at: t[a].getTime() + NUDGE_AFTER_MS, title: who(prefs) ? `${who(prefs)} · ${en ? 'after' : 'после'} ${en ? NAMES_EN[a] : AFTER[a]}` : en ? `After ${NAMES_EN[a]}` : `После ${AFTER[a]}`, body, tag: `habits-${a}`, url: '/app/?from=habits' });
  }
  return out;
}

/**
 * Morning and evening adhkar, 25 minutes after Fajr and Asr, unless already read today (the phone says so in prefs.az).
 * After one prayer comes one reminder: the habits of that prayer go into the same message.
 */
export function withAzkar(prefs, day, t, nudges) {
  if (prefs.azkar !== true || prefs.quiet || freqOf(prefs) !== 'all' || quietDays(prefs, day.key) >= 2) return nudges;
  const en = prefs.lang === 'en', N = prefs.nudge || {}, read = prefs.az && prefs.az.d === day.key ? prefs.az : {};
  const out = nudges.slice();
  for (const [a, k] of [['fajr', 'm'], ['asr', 'e']]) {
    if (!t[a] || read[k]) continue;
    const i = out.findIndex((e) => e.key === `${day.key}:h-${a}`);
    let more = '';
    if (i >= 0) {
      out.splice(i, 1);
      const v = (N.d === day.key ? N.p : N.b)[a], n = v.n;
      more = en ? ` Then ${v.q ? (n > 1 ? `Quran and ${n - 1} more` : 'Quran') : n > 1 ? `${n} small deeds` : 'one small deed'}: even the minimum counts.`
        : ` Потом ${v.q ? (n > 1 ? `Коран и ещё ${n - 1} ${ruDeeds(n - 1)}` : 'Коран') : n > 1 ? `${n} ${ruDeeds(n)}` : 'одно маленькое дело'}, хватит и минимума.`;
    }
    out.push({ key: `${day.key}:z-${a}`, at: t[a].getTime() + NUDGE_AFTER_MS,
      title: k === 'm' ? (en ? 'Morning adhkar' : 'Утренние азкары') : en ? 'Evening adhkar' : 'Вечерние азкары',
      body: (en ? `A couple of minutes after ${NAMES_EN[a]}.` : `Пара минут после ${AFTER[a]}.`) + more, tag: `azkar-${k}`, url: '/app/?go=to&s=azkar&from=azkar' });
  }
  return out;
}

/** The person's own assistant (Юсуф / Марьям or the name they gave), who signs what is not a prayer time. */
const who = (prefs) => (typeof prefs.ainame === 'string' ? prefs.ainame.trim().slice(0, 30) : '');
/** The first of these local times that is not close to a prayer (20 min before … 35 min after), always 9:00–21:00. */
function calm(day, tz, t, hours) {
  const ms = hours.map(([h, m]) => zoned(tz, day.y, day.m, day.d, h, m));
  return ms.find((at) => ORDER.every((a) => at < t[a].getTime() - 20 * 60000 || at > t[a].getTime() + 35 * 60000)) ?? ms[0];
}

/** «Если меня давно нет»: day 2 and day 7 without opening the app, then silence. Not for «по пятницам». */
export function backEvents(prefs, day, tz, t) {
  if (prefs.back === false || freqOf(prefs) === 'fri') return [];
  const n = quietDays(prefs, day.key);
  if (n !== 2 && n !== 7) return [];
  const en = prefs.lang === 'en', she = prefs.she === true;
  // «Мои часы»: the hours that wait are the better reason to come back.
  const dt = n === 2 ? daysText(prefs.days, en) : null;
  const [title, body] = dt ? [dt.title, dt.body] : n === 2
    ? en ? ['Your path is right here', 'Go on from where you stopped. One prayer is enough.'] : ['Твой путь на месте', `Продолжи с того, где ${she ? 'остановилась' : 'остановился'}. Хватит одного намаза.`]
    : en ? ['Start small?', 'One habit for the week. The rest can wait.'] : ['Начнём с малого?', 'Одна привычка на неделю. Остальные подождут.'];
  return [{ key: `${day.key}:back`, at: calm(day, tz, t, [[12, 0], [11, 15], [14, 30], [10, 30]]), title, body, tag: `back-${n}`, url: `/app/?${dt ? 'go=days&' : ''}from=back${n}` }];
}

/** Once a day the assistant writes about the app: what the person has started or has not tried yet (api/_tips.js). */
export function tipEvents(prefs, day, tz, t) {
  if (freqOf(prefs) === 'fri' || quietDays(prefs, day.key) >= 2) return [];
  if (prefs.friday !== false && isFriday(day)) return []; // the Friday message is the one of that day
  const en = prefs.lang === 'en';
  const x = tipOf(prefs.tips, day.key, en);
  if (!x) return [];
  return [{ key: `${day.key}:tip`, at: calm(day, tz, t, [[19, 0], [18, 0], [20, 0], [17, 15]]), title: who(prefs) || 'Living Muslim', body: x.body, tag: `tip-${x.code.slice(2)}`, url: `/app/?go=to&s=${x.go}&from=tip` }];
}

/** Courses added in the admin screen in the last 15 minutes (not changes to built-in ones, not hidden). */
async function freshCourses(now) {
  const since = new Date(now - WINDOW_MS).toISOString();
  try {
    const r = await fetch(`${SB}/rest/v1/lm_courses?select=id,yt,title,lang,created&hidden=eq.false&created=gte.${encodeURIComponent(since)}`, { headers: { apikey: KEY } });
    if (!r.ok) return [];
    const builtIn = new Set(BUILTIN_COURSES);
    return (await r.json()).filter((c) => !builtIn.has(c.yt));
  } catch { return []; }
}

/** One notice per new course, in the person's app language, never in quiet mode. */
export function courseEvents(prefs, day, tz, courses) {
  if (prefs.courses === false || prefs.quiet || freqOf(prefs) === 'fri' || quietDays(prefs, day.key) > 7) return [];
  const en = prefs.lang === 'en';
  return courses
    .filter((c) => (c.lang || 'ru') === (en ? 'en' : 'ru'))
    .map((c) => ({ c, at: new Date(c.created).getTime() }))
    .filter(({ at }) => localParts(tz, new Date(at)).key === day.key)
    .map(({ c, at }) => ({
      key: `${day.key}:c-${c.id}`, at,
      title: en ? 'New course in Living Muslim' : 'Новый курс в Living Muslim',
      body: (en ? `“${c.title}”. The first lesson is ready.` : `«${c.title}». Первый урок уже ждёт.`).slice(0, 160),
      tag: `course-${c.id}`, url: `/app/?course=${encodeURIComponent(c.yt)}`,
    }));
}

const isFriday = (day) => new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay() === 5;

/**
 * «Польза в пятницу» and sadaqa. Friday 9:00 is one message: Surah al-Kahf one week, sadaqa the next (sadaqa «по
 * пятницам» is the default in Садака); only the one the person kept on, if the other is off. Sadaqa «каждое утро»
 * comes at 9:00 on the other days. Never in quiet mode.
 */
export function sadaqaEvents(prefs, day, tz) {
  if (prefs.quiet) return [];
  const v = prefs.sadaqa || 'fri', en = prefs.lang === 'en', at = zoned(tz, day.y, day.m, day.d, 9, 0);
  const sadaqa = en ? 'Every morning two angels ask: "O Allah, give the one who spends a replacement." Sadaqa today, even €1?' : 'Каждое утро два ангела просят: «О Аллах, дай расходующему замену». Садака сегодня, даже €1?';
  if (!isFriday(day)) return v === 'day' && freqOf(prefs) === 'all' ? [{ key: `${day.key}:sadaqa`, at, title: en ? 'Sadaqa today' : 'Садака сегодня', body: sadaqa, tag: 'sadaqa', url: '/app/?go=sadaqa' }] : [];
  // Day 2 or 7 of silence on a Friday: that message is enough.
  if (prefs.back !== false && freqOf(prefs) !== 'fri' && [2, 7].includes(quietDays(prefs, day.key))) return [];
  const kahf = prefs.friday !== false, give = v !== 'off';
  if (!kahf && !give) return [];
  const title = en ? 'Jumu\'ah Mubarak' : 'Джума мубарак';
  const week = Math.floor(Date.UTC(day.y, day.m - 1, day.d) / (7 * 864e5));
  if (kahf && (!give || week % 2 === 0)) return [{ key: `${day.key}:friday`, at, title, body: en ? 'A good day to read Surah al-Kahf. You can start with the first ten ayahs.' : 'Сегодня хорошо прочитать суру «Аль-Кахф». Можно начать с первых десяти аятов.', tag: 'tip-quran', url: '/app/?go=to&s=quran&from=friday' }];
  return [{ key: `${day.key}:sadaqa`, at, title, body: sadaqa, tag: 'sadaqa', url: '/app/?go=sadaqa&from=friday' }];
}

/** Does a reminder of «Наставник» become a push: the same path as for people, with a made-up phone. */
export function mentorPushOk(now) {
  const at = now + 60000;
  const e = events({ tz: 'UTC', lat: 52.37, lng: 4.9, prayers: [], pings: [{ k: 'amtest', at, t: 'test', m: 1 }] }, at).list.find((x) => x.tag === 'mentor-amtest');
  return Boolean(e && e.at === at && e.body === 'test' && e.url === '/app/?go=mentor');
}

export function events(prefs, now, courses = []) {
  const tz = prefs.tz || 'Europe/Amsterdam';
  const day = localParts(tz, new Date(now));
  const out = [];
  const coords = new Coordinates(prefs.lat, prefs.lng);
  const params = (CalculationMethod[prefs.method] || CalculationMethod.MuslimWorldLeague)();
  params.madhab = prefs.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  const o = prefs.offsets || {};
  params.adjustments = { fajr: o.fajr || 0, sunrise: 0, dhuhr: o.dhuhr || 0, asr: o.asr || 0, maghrib: o.maghrib || 0, isha: o.isha || 0 };
  // adhan reads the calendar date from the Date's local fields; the server runs in UTC.
  const t = new PrayerTimes(coords, new Date(day.y, day.m - 1, day.d, 12), params);
  const before = Number(prefs.before) || 0;
  // Adhan chosen in the app: the notification names the reciter and a tap opens the app playing it.
  const adhan = prefs.adhan && !prefs.quiet && Array.isArray(prefs.adhan.p) ? prefs.adhan : null;
  const freq = freqOf(prefs);
  const city = typeof prefs.city === 'string' ? prefs.city.trim().slice(0, 40) : '';
  for (const a of freq === 'all' ? prefs.prayers || [] : []) {
    if (!t[a]) continue;
    const at = t[a].getTime() - before * 60000;
    const withAdhan = adhan && adhan.p.includes(a);
    const who = withAdhan ? String((a === 'fajr' ? adhan.fajr : adhan.name) || '').slice(0, 40) : '';
    const tap = !withAdhan ? '' : prefs.lang === 'en' ? ` Tap to play the adhan${who ? ` (${who})` : ''}.` : ` Нажми, чтобы включить азан${who ? ` (${who})` : ''}.`;
    out.push({
      key: `${day.key}:${a}`, at,
      title: prefs.lang === 'en' ? (before ? `${NAMES_EN[a]} in ${before} min` : `Time for ${NAMES_EN[a]}`) : before ? `Через ${before} мин ${NAMES[a]}` : `Время ${AFTER[a]}`,
      body: `${city ? `${city}, ` : prefs.lang === 'en' ? 'At ' : 'В '}${hhmm(t[a].getTime(), tz)}.` + (tap || (prefs.lang === 'en' ? ' Mark it once you have prayed.' : ' Отметь, когда прочитаешь.')),
      tag: `prayer-${a}`,
      url: withAdhan ? `/app/?adhan=${a}` : '/app/?from=prayer',
    });
  }
  if (freq === 'all') out.push(...ramadanEvents(prefs, day, tz, t, params, coords));
  out.push(...withAzkar(prefs, day, t, nudgeEvents(prefs, day, t)));
  out.push(...courseEvents(prefs, day, tz, courses));
  out.push(...talkEvents(prefs, day.key, tz));
  out.push(...sadaqaEvents(prefs, day, tz));
  out.push(...backEvents(prefs, day, tz, t));
  out.push(...tipEvents(prefs, day, tz, t));
  if (/^\d\d:\d\d$/.test(prefs.muhasaba || '')) {
    const [hh, mm] = prefs.muhasaba.split(':').map(Number);
    out.push({ key: `${day.key}:muhasaba`, at: zoned(tz, day.y, day.m, day.d, hh, mm), title: prefs.lang === 'en' ? 'Muhasabah' : 'Мухасаба', body: prefs.lang === 'en' ? 'A couple of minutes to look back on the day: what went well and what you are grateful for.' : 'Пара минут, чтобы оглянуться на день: что получилось и за что ты благодарен.', tag: 'muhasaba', url: '/app/' });
  }
  // Reminders set in the app (often by the assistant): sent on their own day, at their minute.
  // Plans with ⏰ come the same way (pl = plan id, d = its day, a = the prayer it follows), with buttons.
  const en = prefs.lang === 'en';
  for (const r of Array.isArray(prefs.pings) ? prefs.pings.slice(0, 30) : []) {
    if (!r || typeof r.at !== 'number' || typeof r.t !== 'string') continue;
    if (localParts(tz, new Date(r.at)).key !== day.key) continue;
    if (typeof r.pl === 'string') {
      const pl = r.pl.slice(0, 24), d = /^\d{4}-\d{2}-\d{2}$/.test(r.d || '') ? r.d : day.key;
      const after = r.a && AFTER[r.a] ? (en ? ` after ${NAMES_EN[r.a] || "Jumu'ah"}` : ` после ${r.a === 'jumuah' ? 'Джумы' : AFTER[r.a]}`) : '';
      const base = `/app/?go=plans&pl=${encodeURIComponent(pl)}&d=${d}`;
      out.push({ key: `${day.key}:pl-${pl}-${Math.round(r.at / 60000) % 1e6}`, at: r.at, title: `🗓 ${en ? 'Plan' : 'План'}${after}`, body: r.t.slice(0, 160), tag: `plan-${pl}`, url: base,
        actions: [{ action: 'done', title: en ? 'Done' : 'Сделано' }, { action: 'hour', title: en ? 'In an hour' : 'Через час' }, { action: 'tomorrow', title: en ? 'Tomorrow' : 'Завтра' }] });
      continue;
    }
    if (r.m === 1) {
      // «Наставник» (src/mentor.ts): the morning plan and the evening question, made on the phone from the plan.
      out.push({ key: `${day.key}:m-${String(r.k).slice(0, 24)}`, at: r.at, title: en ? '🧭 Mentor' : '🧭 Наставник', body: r.t.slice(0, 200), tag: `mentor-${String(r.k).slice(0, 24)}`, url: '/app/?go=mentor' });
      continue;
    }
    if (r.w === 1) {
      // Workout reminder (Здоровье → Тренировки): only on a day without a workout while the week is behind its goal.
      out.push({ key: `${day.key}:w-${String(r.k).slice(0, 24)}`, at: r.at, title: en ? '💪 Workout' : '💪 Тренировка', body: r.t.slice(0, 160), tag: 'workout', url: '/app/?go=workouts' });
      continue;
    }
    // Set by the assistant: the notification comes from her by name and opens her chat, where the reminder waits as her message.
    const who = typeof prefs.ainame === 'string' && prefs.ainame.trim() ? prefs.ainame.trim().slice(0, 30) : '';
    out.push({ key: `${day.key}:p-${String(r.k).slice(0, 24)}`, at: r.at, title: who ? `⏰ ${who}` : en ? '⏰ Reminder' : '⏰ Напоминание', body: r.t.slice(0, 160), tag: `ping-${String(r.k).slice(0, 24)}`, url: '/app/?go=ai' });
  }
  return { day: day.key, list: out };
}

/** Quiet mode (someone whose family does not know yet): no religious words on the lock screen. */
export function quietText(prefs, e) {
  if (!prefs.quiet) return { title: e.title, body: e.body };
  const en = prefs.lang === 'en';
  return { title: en ? 'Time for yourself' : 'Время для себя', body: en ? 'A few quiet minutes, as planned.' : 'Пара спокойных минут, как договаривались.' };
}

/** True during the first 20 minutes after a prayer starts: chat waits until after the prayer. */
export function inPrayer(prefs, now) {
  if (typeof prefs.lat !== 'number') return false;
  const tz = prefs.tz || 'Europe/Amsterdam';
  const day = localParts(tz, new Date(now));
  const params = (CalculationMethod[prefs.method] || CalculationMethod.MuslimWorldLeague)();
  params.madhab = prefs.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const coords = new Coordinates(prefs.lat, prefs.lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  const t = new PrayerTimes(coords, new Date(day.y, day.m - 1, day.d, 12), params);
  return ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].some((a) => now >= t[a].getTime() && now - t[a].getTime() < 20 * 60000);
}

/** «@ник» (supabase/chat-mentions.sql): the message that calls this person goes first, even when others wrote after it. */
export const menLine = (c, en) => `${c.men.from} ${en ? 'mentioned you' : 'обращается к тебе'}: ${c.men.body}`.slice(0, 140) + (c.n > 1 ? (en ? ` · ${c.n} new` : ` · новых: ${c.n}`) : '');

/** New circle messages: one notification per circle, replaced by the next one (same tag). */
/** To the phones of one person: the helper of «Работа» has something to say. `must`: an interview is not missed because of the prayer time. */
const jaRing = (secret) => async (subs, words, must = false) => {
  for (const s of subs) {
    const prefs = s.prefs || {}, en = prefs.lang === 'en';
    if (!must && inPrayer(prefs, Date.now())) continue; // the message waits in the chat
    const w = prefs.quiet ? { title: en ? 'New message' : 'Новое сообщение', body: en ? 'Open the app to read it.' : 'Открой приложение, чтобы прочитать.' } : words(en);
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...w, tag: 'jobs-agent', url: '/app/?go=jobchat' }), { TTL: 3600 }); }
    catch (err) { if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, s.endpoint, err.statusCode, 'jobs'); }
  }
};
async function chatPush(secret, subs, now) {
  let list;
  try { list = (await rpc('lm_chat_push', { p_secret: secret })) || []; } catch { return 0; } // chat.sql not run yet
  const byEp = new Map(subs.map((s) => [s.endpoint, s]));
  let sent = 0;
  for (const c of list) {
    const s = byEp.get(c.endpoint);
    if (!s) continue;
    const prefs = s.prefs || {};
    if (inPrayer(prefs, now)) continue;
    const en = prefs.lang === 'en';
    // «Омар вступил в круг» (circle-invite.sql); «создал круг» is news to nobody
    const joined = c.kind === 'event' && /^(вступила? в круг|теперь в круге)$/.test(c.body || '');
    if (!c.men && c.kind === 'event' && /^созда(ла?|ёт) круг$/.test(c.body || '')) continue;
    // circle-leave.sql: «вышел из круга» alone does not ring, «передал круг. Теперь хозяин: Омар» does
    const left = c.kind === 'event' && /^(вышла? из круга|вышел из круга|больше не в круге)$/.test(c.body || '');
    if (left && c.n === 1) continue;
    const owner = c.kind === 'event' && /^переда(ла?|ёт) круг\. Теперь хозяин: (.*)$/.exec(c.body || '');
    const what = c.kind === 'voice' ? (en ? '🎙 voice message' : '🎙 голосовое') : c.kind === 'event' && String(c.body).startsWith('📞') ? (en ? (/Проп/.test(c.body) ? '📞 Missed call' : '📞 Call') : c.body) : c.kind === 'event' ? `🤲 ${c.body}` : c.kind === 'photo' ? `📷 ${c.body || (en ? 'photo' : 'фото')}` : c.kind === 'file' && /\.(mp4|m4v|mov|webm|3gp|mkv)$/i.test(c.body || '') ? (en ? '🎬 video' : '🎬 видео') : c.kind === 'file' ? `📄 ${c.body || (en ? 'file' : 'файл')}` : c.kind === 'ai' ? `✨ ${c.body}` : c.body;
    const title = prefs.quiet ? (en ? 'New message' : 'Новое сообщение') : c.title || (en ? 'Your circle' : 'Круг');
    const body = prefs.quiet ? (en ? 'Open the app to read it.' : 'Открой приложение, чтобы прочитать.') : c.men ? menLine(c, en) : joined ? `👋 ${c.from} ${en ? 'joined the circle' : c.body}` : left ? `${c.from} ${en ? 'left the circle' : c.body}` : owner ? `${c.from} ${en ? `handed the circle over. New owner: ${owner[2]}` : c.body}` : c.n > 1 ? `${c.from}: ${what}`.slice(0, 120) + (en ? ` · ${c.n} new` : ` · новых: ${c.n}`) : `${c.from}: ${what}`.slice(0, 140);
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body, tag: `chat-${c.code}`, url: `/app/?chat=${c.code}`, n: c.n }), { TTL: 3600 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) { await dropSub(secret, s.endpoint, err.statusCode, 'chat'); continue; }
    }
    await rpc('lm_chat_push_mark', { p_secret: secret, p_endpoint: s.endpoint, p_code: c.code, p_id: c.last }).catch(() => {});
  }
  return sent;
}

/** Reminders the assistant set in a circle chat (supabase/circle-ai.sql): for one member or for everyone. */
async function aiPush(secret) {
  let list;
  try { list = (await rpc('lm_chat_ai_due', { p_secret: secret })) || []; } catch { return 0; } // circle-ai.sql not run yet
  let sent = 0;
  for (const p of list) {
    const en = p.lang === 'en';
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ title: `⏰ ${p.title || (en ? 'Your circle' : 'Круг')}`, body: String(p.body || '').slice(0, 160), tag: `aip-${p.id}`, url: `/app/?chat=${p.code}` }), { TTL: 900 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, p.endpoint, err.statusCode, 'ai');
    }
    await rpc('lm_chat_ai_sent_mark', { p_secret: secret, p_id: p.id, p_endpoint: p.endpoint }).catch(() => {});
  }
  return sent;
}

/** «Ищут людей» (supabase/umrah-open.sql): a new request for the amir, the amir's answer for the person who asked. */
async function umrahPush(secret) {
  let list;
  try { list = (await rpc('lm_umrah_push', { p_secret: secret })) || []; } catch { return 0; } // umrah-open.sql not run yet
  let sent = 0;
  for (const p of list) {
    const prefs = p.prefs || {};
    const en = prefs.lang === 'en';
    const t = p.title || (en ? 'Umrah' : 'Умра');
    const msg = p.k === 'ask' ? { title: en ? '🕋 Asks to join your umrah' : '🕋 Просятся в поездку', body: en ? `${p.who} asks to join «${t}»` : `${p.who} просится в «${t}»` }
      : p.k === 'accepted' ? { title: en ? '🕋 You are in!' : '🕋 Тебя приняли', body: en ? `${p.who} accepted you into «${t}». Open the Circle invite.` : `${p.who} принял тебя в «${t}». Приглашение в круг ждёт в «Круге».` }
      : p.k === 'declined' ? { title: en ? 'Umrah group' : 'Группа на умру', body: en ? `«${t}»: not this time. Other groups are in «Looking for people».` : `«${t}»: не в этот раз. Другие группы есть в «Ищут людей».` }
      : { title: en ? `🕋 ${p.who} replied` : `🕋 ${p.who} ответил`, body: String(p.reply || '').slice(0, 140) };
    if (prefs.quiet) { msg.title = en ? 'Umrah' : 'Умра'; msg.body = en ? 'Open the app to see it.' : 'Открой приложение, чтобы посмотреть.'; }
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...msg, tag: `um-${p.k}`, url: p.k === 'accepted' ? '/app/' : p.k === 'ask' ? '/app/?umrah=group' : '/app/?umrah=open' }), { TTL: 3600 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, p.endpoint, err.statusCode, 'umrah');
    }
  }
  return sent;
}

// «Просят написать»: a new message request, once each (supabase/profile-path.sql)
async function askPush(secret) {
  let list;
  try { list = (await rpc('lm_ask_push', { p_secret: secret })) || []; } catch { return 0; } // profile-path.sql not run yet
  const RU = { meet: 'познакомиться', question: 'с вопросом', umrah: 'про умру', learn: 'учиться вместе', job: 'про работу', biz: 'про бизнес', dua: 'с просьбой о дуа', study: 'про учёбу', home: 'про жильё', ride: 'про поездку', advice: 'за советом', help: 'про помощь' };
  const EN = { meet: 'to get to know you', question: 'with a question', umrah: 'about umrah', learn: 'to study together', job: 'about work', biz: 'about business', dua: 'asking for dua', study: 'about studies', home: 'about housing', ride: 'about a ride', advice: 'for advice', help: 'about help' };
  let sent = 0;
  for (const p of list) {
    const prefs = p.prefs || {};
    const en = prefs.lang === 'en';
    const msg = { title: en ? `📩 ${p.who} asks to write to you` : `📩 ${p.who} просит написать тебе`,
      body: en ? `Topic: ${EN[p.kind] || 'a message'}. Nothing reaches you until you accept.` : `Тема: ${RU[p.kind] || 'сообщение'}. Пока ты не примешь, ничего не придёт.` };
    if (prefs.quiet) { msg.title = en ? 'Living Muslim' : 'Living Muslim'; msg.body = en ? 'Open the app to see it.' : 'Открой приложение, чтобы посмотреть.'; }
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...msg, tag: 'ask', url: '/app/?asks=1' }), { TTL: 3600 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, p.endpoint, err.statusCode, 'ask');
    }
  }
  return sent;
}

/** «Тимур зовёт тебя в круг» (supabase/circle-invite.sql): once per invitation, and once more after «Напомнить». */
async function invitePush(secret, now) {
  let list;
  try { list = (await rpc('lm_invite_push', { p_secret: secret })) || []; } catch { return 0; } // circle-invite.sql not run yet
  let sent = 0;
  for (const p of list) {
    const prefs = p.prefs || {};
    if (inPrayer(prefs, now)) continue; // after the prayer
    const en = prefs.lang === 'en';
    const who = p.who || (en ? 'A friend' : 'Друг');
    const msg = { title: en ? `${who} invites you to a circle` : `${who} зовёт тебя в круг`, body: `${p.title || (en ? 'Circle' : 'Круг')}. ${p.again ? (en ? 'Still waiting for your answer.' : 'Ждёт твоего ответа.') : en ? 'Tap to answer.' : 'Нажми, чтобы ответить.'}` };
    if (prefs.quiet) { msg.title = 'Living Muslim'; msg.body = en ? 'Open the app to see it.' : 'Открой приложение, чтобы посмотреть.'; }
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...msg, tag: `inv-${p.id}`, url: '/app/?go=invites' }), { TTL: 43200 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) { await dropSub(secret, p.endpoint, err.statusCode, 'invite'); continue; }
    }
    await rpc('lm_invite_push_mark', { p_secret: secret, p_id: p.id }).catch(() => {});
  }
  return sent;
}

/** «Ищут» v2 (supabase/seek.sql): «тебя подсказали» and «спасибо, нашёл», once each. */
async function seekPush(secret) {
  let list;
  try { list = (await rpc('lm_seek_push', { p_secret: secret })) || []; } catch { return 0; } // seek.sql not run yet
  const RU = { umrah: 'умру', job: 'работу', biz: 'партнёра по бизнесу', study: 'напарника по учёбе', home: 'жильё', ride: 'попутчика', advice: 'совет', help: 'помощь' };
  const EN = { umrah: 'umrah', job: 'a job', biz: 'a business partner', study: 'a study partner', home: 'housing', ride: 'a ride', advice: 'advice', help: 'help' };
  let sent = 0;
  for (const p of list) {
    const prefs = p.prefs || {};
    const en = prefs.lang === 'en';
    const what = (en ? EN : RU)[p.ikind] || (en ? 'something' : 'кое-что');
    const msg = p.k === 'tip'
      ? { title: en ? `↗ ${p.who} suggested you` : `↗ ${p.who} подсказал тебя`, body: en ? `${p.owner} is looking for ${what}${p.title ? `: ${p.title}` : ''}. Can you help?` : `${p.owner} ищет ${what}${p.title ? `: ${p.title}` : ''}. Сможешь помочь?` }
      : { title: en ? `🤝 ${p.who} found it. Thank you!` : `🤝 ${p.who} нашёл. Спасибо тебе!`, body: en ? `${p.title || what}. Your profile now shows «Helped to find».` : `${p.title || what}. В твоём профиле теперь значок «Помог найти».` };
    if (prefs.quiet) { msg.title = 'Living Muslim'; msg.body = en ? 'Open the app to see it.' : 'Открой приложение, чтобы посмотреть.'; }
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...msg, tag: `seek-${p.k}`, url: '/app/?seek=1' }), { TTL: 3600 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, p.endpoint, err.statusCode, 'seek');
    }
  }
  return sent;
}

// Posts of the team in the common circle with «Пуш» on (supabase/posts.sql), once each.
async function postPush(secret) {
  let list;
  try { list = (await rpc('lm_post_push', { p_secret: secret })) || []; } catch { return 0; } // posts.sql not run yet
  let sent = 0;
  for (const p of list) {
    const prefs = p.prefs || {};
    if (prefs.common === false) continue; // «Без звука» in the main circle
    const en = prefs.lang === 'en';
    const text = en && p.en ? p.en : p.body;
    const msg = prefs.quiet
      ? { title: 'Living Muslim', body: en ? 'A new post from the team. Open the app to read it.' : 'Новый пост от команды. Открой приложение, чтобы прочитать.' }
      : p.byk === 'khabar'
        // «Умма за день»: the first line is the title, the news follow.
        ? { title: String(text || '').split('\n')[0].slice(0, 60), body: String(text || '').split('\n').slice(1).join(' ').replace(/\s+/g, ' ').slice(0, 160) }
        : { title: 'Living Muslim', body: String(text || '').replace(/\s+/g, ' ').slice(0, 160) };
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...msg, tag: `post-${p.id}`, url: p.byk === 'khabar' ? '/app/?news=1' : '/app/?common=1' }), { TTL: 6 * 3600 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, p.endpoint, err.statusCode, 'post');
    }
  }
  return sent;
}

/** Likes and comments on people's posts (supabase/post-social.sql): a comment at once, likes together. */
async function socPush(secret) {
  let list;
  try { list = (await rpc('lm_soc_push', { p_secret: secret })) || []; } catch { return 0; } // post-social.sql not run yet
  let sent = 0;
  for (const p of list) {
    const prefs = p.prefs || {};
    const en = prefs.lang === 'en';
    const who = p.who || (en ? 'Someone' : 'Кто-то'), more = p.n - 1;
    const body = String(p.body || '').replace(/\s+/g, ' ').slice(0, 140);
    const msg = p.kind === 'like'
      ? { title: en ? '♥ Your post' : '♥ Твой пост', body: en ? `Liked by ${who}${more > 0 ? ` and ${more} more` : ''}` : more > 0 ? `Понравился: ${who} и ещё ${more}` : `Понравился: ${who}` }
      : { title: p.kind === 're' ? (en ? `💬 ${who} answered you` : `💬 ${who}: ответ тебе`) : (en ? `💬 ${who} commented on your post` : `💬 ${who}: комментарий к твоему посту`), body };
    if (prefs.quiet) { msg.title = 'Living Muslim'; msg.body = en ? 'Open the app to see it.' : 'Открой приложение, чтобы посмотреть.'; }
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...msg, tag: `soc-${p.kind}-${p.k}${p.id}`, url: p.k === 'j' ? '/app/?go=jobscircle&talk=1' : `/app/?post=${p.k}${p.id}` }), { TTL: 6 * 3600 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, p.endpoint, err.statusCode, 'soc');
    }
  }
  return sent;
}

// Никах как мини-приложение (supabase/nikah-app.sql): interest, «да», a message in a room, the wali, a meeting, a closed room.
// One push per person and kind each minute («3 новых сообщения», not three pushes). Rooms silent 14 days close here too.
async function nikahPush(secret) {
  let list;
  try { list = (await rpc('lm_nikah_push', { p_secret: secret })) || []; } catch { return 0; } // nikah-app.sql not run yet
  try { await rpc('lm_nikah_tick', { p_secret: secret }); } catch { /* */ }
  const RU = {
    like: (n, f) => [n > 1 ? `💍 Тобой заинтересовались: ${n}` : '💍 Тобой заинтересовались', f ? 'Открой анкету и ответь «да» или «с уважением, нет».' : 'Открой анкету и ответь.'],
    yes: () => ['🌙 Ответ «да»', 'Знакомство открыто. Первый вопрос ждёт в комнате.'],
    msg: (n) => [n > 1 ? `💬 Новых сообщений: ${n}` : '💬 Новое сообщение', 'В комнате знакомства.'],
    wali: () => ['🕌 Вали написал в комнате', 'Открой знакомство.'],
    contact_ask: () => ['🤝 Предложение обменяться контактами', 'Нажми «Обменяться», если тоже готов(а).'],
    contact: () => ['🤝 Контакты открыты', 'Вы оба нажали «Обменяться». Контакты в комнате.'],
    meet: () => ['👨‍👩‍👧 Встреча семей', 'Предложена дата или подтверждение. Посмотри в «Этапах».'],
    stage: () => ['🪜 Новый этап', 'Пара перешла на следующий шаг. Открой «Этапы».'],
    close: () => ['🌿 Знакомство завершено', 'Пусть Аллах даст тебе лучшее.'],
    done: () => ['🎉 Никах!', 'Баракаллаху лякума. Анкеты закрыты, круг дуа рад за вас.'],
    silence: () => ['⏳ Тишина 12 дней', 'Через 2 дня знакомство закроется само. Напиши или заверши его.'],
    // Мухтасиб found a pair: the person's own assistant tells it (supabase/nikah-desk2.sql); a brother learns only from «like»
    pair: (n, f, a) => [`💍 ${a || (f ? 'Марьям' : 'Юсуф')}: есть подходящая анкета`, 'Многое совпало с тем, кого ты ищешь. Посмотри, когда будет время.'],
    pair_w: () => ['💍 Подходящая анкета для твоей подопечной', 'Она уже знает. Открой Никах и посмотрите вместе.'],
    answer: () => ['💬 Ответ на твой вопрос', 'Открой Никах, чтобы прочитать.'],
    // the story of a pair (supabase/nikah-grow.sql)
    story: () => ['🌙 Баракаллаху лякума', 'Можно рассказать вашу историю без имён? Ответь в Никахе, когда будет время.'],
    story_read: () => ['📝 Текст вашей истории готов', 'Прочитай его в Никахе. Без твоего согласия он не выйдет.'],
  };
  const EN = {
    like: (n) => [n > 1 ? `💍 ${n} people are interested in you` : '💍 Someone is interested in you', 'Open the profile and answer.'],
    yes: () => ['🌙 A «yes»', 'The room is open. The first question is waiting.'],
    msg: (n) => [n > 1 ? `💬 ${n} new messages` : '💬 A new message', 'In your room.'],
    wali: () => ['🕌 The wali wrote in the room', 'Open the room.'],
    contact_ask: () => ['🤝 An offer to exchange contacts', 'Press «Exchange» if you are ready too.'],
    contact: () => ['🤝 Contacts are open', 'You both pressed «Exchange». They are in the room.'],
    meet: () => ['👨‍👩‍👧 Family meeting', 'A date was proposed or confirmed. See «Stages».'],
    stage: () => ['🪜 A new stage', 'The pair moved to the next step.'],
    close: () => ['🌿 The room is closed', 'May Allah give you the best.'],
    done: () => ['🎉 Nikah!', 'Barakallahu lakuma. The profiles are closed.'],
    silence: () => ['⏳ 12 days of silence', 'In 2 days the room closes by itself. Write or end it.'],
    pair: (n, f, a) => [`💍 ${a || (f ? 'Maryam' : 'Yusuf')}: a profile that fits you`, 'Much of what you look for matches. Have a look when you have time.'],
    pair_w: () => ['💍 A fitting profile for your ward', 'She already knows. Open Nikah and look at it together.'],
    answer: () => ['💬 An answer to your question', 'Open Nikah to read it.'],
    story: () => ['🌙 Barakallahu lakuma', 'May we tell your story without names? Answer in Nikah when you have time.'],
    story_read: () => ['📝 The text of your story is ready', 'Read it in Nikah. It will not go out without your consent.'],
  };
  let sent = 0;
  for (const p of list) {
    const prefs = p.prefs || {};
    const en = prefs.lang === 'en';
    const f = (en ? EN : RU)[p.k];
    if (!f) continue;
    const [title, body] = f(Number(p.n) || 1, p.gender === 'f', who(prefs));
    const msg = prefs.quiet ? { title: 'Living Muslim', body: en ? 'Open the app to see it.' : 'Открой приложение, чтобы посмотреть.' } : { title, body };
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...msg, tag: `nikah-${p.k}`, url: p.room ? `/app/?go=nikah&room=${p.room}` : '/app/?go=nikah' }), { TTL: 6 * 3600 });
      sent++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, p.endpoint, err.statusCode, 'nikah');
    }
  }
  return sent;
}

export default async function handler(req, res) {
  const secret = process.env.PUSH_SECRET;
  const oidc = req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
  setOidc(oidc); // «Другая модель» через AI Gateway (api/_models.js)
  // The owner's «Обновить» in «Для владельца» → Аналитика: Google Analytics summary (api/_ga.js).
  if (req.query?.ga === '1') {
    const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    try {
      const out = await gaRefresh(secret, oidc, jwt);
      return res.status(out.error ? 403 : 200).json(out);
    } catch (e) {
      return res.status(500).json({ error: String(e instanceof Error ? e.message : e).slice(0, 400) });
    }
  }
  // The owner's «Проверить сейчас» / «Собрать сводку» in «Для владельца» → Хаким (api/_hakim.js).
  if (req.query?.hakim === 'check' || req.query?.hakim === 'morning' || req.query?.hakim === 'billing' || req.query?.hakim === 'circle' || req.query?.hakim === 'app') {
    const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const hp = await pausedNow('hakim');
    if (hp) return res.status(423).json({ error: 'paused', text: `Хаким ${pauseText(hp)}. Включи его в Штабе → Команда.` });
    try {
      const out = await hakimOwner(secret, jwt, req.query.hakim, process.env.ANTHROPIC_API_KEY ? aiClient('hakim') : null, oidc);
      return res.status(out.error ? 403 : 200).json(out);
    } catch (e) {
      return res.status(500).json({ error: String(e instanceof Error ? e.message : e).slice(0, 400) });
    }
  }
  // Letters (api/_letters.js): «Отписаться» / «Писать реже» from a letter (vercel.json /mail), the owner's test letters.
  if (req.query?.mail === 'page') return mailPage(req, res);
  if (req.query?.mail === 'test') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const out = await lettersTest(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''), b).catch((e) => { console.error('letters test', e?.message); return { error: 'server' }; });
    return res.status(out.error ? 403 : 200).json(out);
  }
  // Voice calls in chats of two (api/_call.js): from the app, checked by the person's own token.
  if (req.query?.call) return callApi(req, res, secret, inPrayer);
  // Амин: Zoho sends the owner back here after «Разрешить» (vercel.json /amin/zoho → ?amin=cb, api/_amin.js).
  if (req.query?.amin === 'cb') {
    const to = await aminCallback(secret, req.query).catch((e) => { console.error('amin cb', e?.message); return 'https://living-muslim.app/app/?go=amin&amin=error'; });
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(302, to);
  }
  // Сафир: Google / Instagram / Threads send the owner back here after «Разрешить» (vercel.json /safir/yt|ig|th → ?safir=yt|ig|th).
  if (['yt', 'ig', 'th'].includes(req.query?.safir)) {
    const p = req.query.safir;
    const to = await safirCallback(secret, p, req.query).catch((e) => { console.error('safir cb', e?.message); return `https://living-muslim.app/app/?go=safir&safir=${p}-error`; });
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(302, to);
  }
  // Кутуби (библиотекарь): Telegram sends here what comes to @Living_muslim_bot (setWebhook in api/_kutubi.js tgLink,
  // checked by the secret token in the header). Always 200 after the check, or Telegram repeats the update.
  if (req.query?.tg === 'kutubi') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
    if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== hookSecret(secret)) return res.status(401).json({ ok: false, r: 'auth' });
    // Reminders of people first (api/_remind_tg.js), the owner's books after. Any trouble there never stops Кутуби.
    const u = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const rm = await remindHook(secret, u, { events }).catch((e) => { console.error('tg remind hook', e?.message); return null; });
    if (rm) return res.status(200).json({ ok: true, r: rm });
    // The comments of the channel live in its discussion group (Сафир → «Комментарии», api/_safir_comments.js).
    const cr = await cmHook(secret, u).catch((e) => { console.error('cm hook', e?.message); return null; });
    if (cr) return res.status(200).json({ ok: true, r: cr });
    const kp = await pausedNow('kutubi').catch(() => null);
    const r = await kutubiHook(req, secret, process.env.ANTHROPIC_API_KEY ? aiClient('kutubi') : null, { paused: Boolean(kp), stranger: (m) => remindStranger(secret, m) }).catch((e) => { console.error('kutubi hook', e?.message); return `error: ${String(e?.message || e).slice(0, 120)}`; });
    return res.status(r === 'auth' ? 401 : 200).json({ ok: r !== 'auth', r });
  }
  // «Помощник ищет работу»: Resend brings a letter of an employer (api/_jobsAgent.js, checked by the key in the address).
  if (req.query?.ja === 'in') {
    webpush.setVapidDetails('mailto:admin@living-muslim.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
    return jaHook(req, res, secret, process.env.ANTHROPIC_API_KEY ? aiClient('mentor') : null, jaRing(secret));
  }
  if (!secret || req.headers['x-push-secret'] !== secret) return res.status(401).json({ error: 'unauthorized' });
  webpush.setVapidDetails('mailto:admin@living-muslim.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  // Муаллим (курсы): his own minute from pg_cron 'lm-muallim' (supabase/muallim.sql): writes a course, draws, voices and
  // assembles the video lessons step by step (api/_muallim.js). A lock in the base keeps two minutes from overlapping.
  if (req.query?.muallim === '1') {
    const mp = await pausedNow('muallim').catch(() => null);
    const r = await muallimTick(secret, process.env.ANTHROPIC_API_KEY ? aiClient('muallim') : null, oidc, { paused: Boolean(mp), budgetMs: 150000 }).catch((e) => `error: ${String(e?.message || e).slice(0, 200)}`);
    return res.status(200).json({ ok: true, muallim: r });
  }

  // Шаг 5 «Журнал запусков» (20.12.2026, supabase/team-runs.sql): every part is timed and its result written to lm_runs,
  // and the parts that do not depend on each other run side by side (before: about 22 one after another, the minute
  // often took longer than a minute). 3 errors in a row of one part → a card for the owner through Хаким.
  const t0 = Date.now();
  const parts = {};
  const errOf = (e) => `error: ${String(e instanceof Error ? e.message : e).slice(0, 200)}`;
  const run = async (name, fn) => {
    const t = Date.now();
    let r;
    try { r = await fn(); } catch (e) { r = errOf(e); }
    const txt = typeof r === 'string' ? r : r === undefined || r === null ? '' : typeof r === 'number' ? String(r) : JSON.stringify(r);
    parts[name] = [Date.now() - t, !/^error/.test(txt), txt.slice(0, 160)];
    return r;
  };
  const ai = (k) => (process.env.ANTHROPIC_API_KEY ? aiClient(k) : null);

  // ----- волна 1: пуши людям (не зависят друг от друга) -----
  const now = Date.now();
  const subs = (await rpc('lm_push_list', { p_secret: secret })) || [];
  const [courses, tgs] = await Promise.all([freshCourses(now), tgList(secret)]);
  // Phones whose person also reads Telegram: the assistant writes there, not twice (api/_remind_tg.js).
  const inTg = new Map(tgs.filter((s) => s.prefs?.ep).map((s) => [s.prefs.ep, s.over || {}]));
  let sent = 0, dropped = 0;
  const pushes = run('push', () => Promise.all(subs.map(async (s) => {
    const over = inTg.size ? inTg.get(epHash(s.endpoint)) : undefined;
    const prefs = { ...s.prefs, ...over };
    if (typeof prefs.lat !== 'number') return;
    const { day, list: all } = events(prefs, now, courses);
    const list = over ? all.filter((e) => !isAssist(e)) : all;
    const done = (s.sent || []).filter((k) => k.startsWith(day));
    const due = list.filter((e) => now >= e.at && now - e.at < WINDOW_MS && !done.includes(e.key));
    // «Работа», once a day at 08:30: only this phone waits for the lists
    if (prefs.jobs) {
      const tz = prefs.tz || 'Europe/Amsterdam', d = localParts(tz, new Date(now));
      const j = await jobsMorning(prefs, day, zoned(tz, d.y, d.m, d.d, ...MORNING), now, done).catch((e) => { console.error('jobs morning', e?.message); return null; });
      if (j) due.push(j);
    }
    if (!due.length) return;
    for (const e of due) {
      if (e.skip) { done.push(e.key); continue; }
      const q = quietText(prefs, e);
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: q.title, body: q.body, tag: e.tag, url: prefs.quiet && !e.actions ? '/app/' : e.url || '/app/', ...(e.actions ? { actions: e.actions } : {}) }), { TTL: 900 });
        sent++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) { dropped++; await dropSub(secret, s.endpoint, err.statusCode, 'tick'); return; }
      }
      done.push(e.key);
    }
    await rpc('lm_push_mark', { p_secret: secret, p_endpoint: s.endpoint, p_sent: done }).catch(() => {});
  })).then(() => `${sent} sent${dropped ? `, ${dropped} dropped` : ''}`));
  const [, chat, aiN, um, asks, inv, seek, nikah, posts, ga, media] = await Promise.all([
    pushes,
    run('chat', async () => { await callSweep(secret, inPrayer); return chatPush(secret, subs, now); }),
    run('ai', () => aiPush(secret)),
    run('umrah', () => umrahPush(secret)),
    run('asks', () => askPush(secret)),
    run('invites', () => invitePush(secret, now)),
    run('seek', () => seekPush(secret)),
    run('nikah', () => nikahPush(secret)),
    run('posts', async () => (await postPush(secret)) + (await socPush(secret))),
    run('ga', () => gaCron(secret, oidc)),
    run('media', () => mediaClean(secret)),
    run('jobchat', () => jobsChatTick(rpc, secret, now)),
    run('jobagent', () => jaTick(secret, jaRing(secret))),
    new Date(now).getUTCMinutes() % 10 === 4 ? run('jobwire', () => jaWire(secret)) : null,
    run('tg', () => remindTg(secret, tgs, new Set(subs.map((s) => epHash(s.endpoint))), now, courses, { events, quietText })),
    new Date(now).getUTCMinutes() % 5 === 3 ? run('letters', () => lettersCron(secret, now)) : null,
    new Date(now).getUTCMinutes() % 5 === 1 ? run('mail', () => mailPoll(secret, now)) : null, // did the letters with codes arrive
    new Date(now).getUTCMinutes() === 7 && process.env.TG_BOT_TOKEN ? run('tghook', () => hookAlive(TG_HOOK, hookSecret(secret))) : null,
  ]);
  // Пауза помощников (Штаб → Команда, api/_pause.js): returns from pauses, the automatic rules, and who sleeps this minute.
  const pz = await pauseCron(secret, await rpcTargets(secret)).catch((e) => ({ paused: new Set(), log: errOf(e) }));
  const off = (a) => pz.paused.has(a);
  const part = (name, agent, fn) => (agent && off(agent) ? Promise.resolve('paused') : run(name, fn));

  // ----- волна 2: помощники, каждый со своими данными, рядом -----
  const [hakim, blog, katiba, amin, khazin, khabar, bashir, safir, kutubi, muhtasib, uposts] = await (async () => {
    // Хаким и блог (оба «hakim»), Мухтасиб и посты «для всех» (одни и те же посты) идут парами друг за другом.
    const hb = (async () => [await part('hakim', 'hakim', () => hakimCron(secret, ai('hakim'), oidc)), await part('blog', 'hakim', () => blogCron(secret, ai('blog'), oidc))])();
    const mu = (async () => [
      off('muhtasib') ? `paused, ${await nkWatch(secret, 'Мухтасиб на паузе.').catch(() => 'nk ?')}` : await run('muhtasib', () => muhtasibCron(secret, ai('muhtasib'))),
      // Posts «для всех» the app could not hand over to Мухтасиб at once: every minute (api/_upostAuto.js).
      await part('uposts', 'muhtasib', async () => `${await upostAuto(secret, ai('muhtasib'), null, true)}; comments ${await socAuto(secret, ai('muhtasib'))}; reviews ${await svcReviewsAuto(secret, ai('muhtasib'))}`),
    ])();
    const [[h, b], m, ...rest] = await Promise.all([
      hb, mu,
      part('katiba', 'katiba', async () => [await katibaCron(secret, ai('katiba')), await jobsCircleCron(secret).catch((e) => `jobs circle error: ${String(e?.message || e).slice(0, 100)}`)].filter(Boolean).join('; ')),
      part('amin', 'amin', () => aminCron(secret, ai('amin'))),
      // Хазин (казна): stuck payments, underpayments, «Pro ends in 3 days», the digest (api/_khazin.js).
      part('khazin', 'khazin', () => khazinCron(secret)),
      // Хабар (новости уммы): the feeds every few hours, «Умма за день» at 18:30 (api/_khabar.js).
      part('khabar', 'khabar', () => khabarCron(secret, ai('khabar'))),
      // Башир (маркетолог): at the chosen hours finds questions online and drafts replies for the owner (api/_bashir.js). Never posts.
      part('bashir', 'bashir', () => bashirCron(secret, ai('bashir'))),
      // Сафир (соцсети): план недели, сценарии, видео через AI Gateway, публикация того, что владелец отправил (api/_safir.js).
      run('safir', () => safirCron(secret, ai('safir'), oidc, { paused: off('safir') })),
      // Кутуби (библиотекарь): поиск книг по задачам владельца в 09:03 (api/_kutubi.js). Telegram приходит вебхуком выше.
      part('kutubi', 'kutubi', () => kutubiCron(secret, ai('kutubi'))),
      // «Помощник сам обходит компании»: the nightly round for who switched it on (api/_jobsRound.js)
      run('jobround', () => jaRound(secret, ai('mentor'))),
    ]);
    const [kt, am, kz, kb, bs, sf, ku] = rest;
    return [h, b, kt, am, kz, kb, bs, sf, ku, m[0], m[1]];
  })();

  // ----- волна 3: то, что читает сделанное помощниками, по очереди -----
  // Хадиджа (07.12): the owner's two digests of everything the team brought, «ещё раз» for unopened urgent pushes (api/_khadija.js).
  const khadija = await part('khadija', 'khadija', () => khadijaCron(secret));
  // New comments under the articles: one push an hour at most, the card is in «Нужно от тебя» (api/_blogc.js).
  const blogc = await run('blogc', async () => blogCommentsCron(secret, await rpcTargets(secret), now));
  // Хадиджа следит за Юсуфом и Марьям (28.12): do they answer, the questions given to Claude, asked again after the release (api/_asst.js).
  // Хаким watches «Наставник» (30.12.2026, api/_mentor_check.js): a real plan, a real answer and a reminder, three times a day.
  const mentor = await part('mentor', 'hakim', () => mentorCron(secret, { probe: () => mentorProbe(ai('app')), push: () => mentorPushOk(now) }, now));
  const asst = await part('asst', 'khadija', () => asstCron(secret, ai, { minute: new Date(now).getUTCMinutes() }));
  // Хаким отвечает за Круг (29.12): two test members write and call each other, full at 06:30, short every hour (api/_circle_watch.js).
  // «Работа»: on Mondays a look for new free platforms, a question to the owner for each (api/_jobs.js)
  await part('jobs', 'hakim', () => jobsScout(secret, ai('hakim'), now));
  const circle = await part('circle', 'hakim', () => circleCron(secret));
  // Хаким следит за приложением (29.12): a robot on GitHub opens the sections and every service, full at 06:30, short every hour (api/_app_watch.js).
  const appw = await part('appwatch', 'hakim', () => appCron(secret));
  // Рашид (SEO и GEO): sitemap → IndexNow, Search Console status of new pages, daily numbers, article review, weekly SERP/report, Sunday AI-search round (api/_rashid.js).
  const rashid = await part('rashid', 'rashid', () => rashidCron(secret, ai('rashid'), req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN));
  // «Связи» (08.12): the assistants' tasks to each other are answered every 15 minutes without the owner (api/_links.js).
  // letters about interest, reminders of meetings (supabase/nikah-grow.sql)
  const nkgrow = new Date(now).getUTCMinutes() % 5 === 1 ? await run('nkgrow', () => nkGrowCron(secret, { dropSub })) : null;
  const links = await run('links', () => linksCron(secret, oidc, new Date().getUTCMinutes()));
  // Карточки задач у Claude (09.12): тестовая ссылка готова → «Проверь», выложено → «На сайте ✓» (api/_task_pr.js).
  const prs = await run('prs', () => taskPrCron(secret, new Date().getUTCMinutes()));
  // «Обращения» (27.12): исправление на сайте → «Починили ✓», помощник сам скажет человеку (api/_fb_live.js).
  const fblive = await run('fblive', () => fbLiveCron(secret, new Date().getUTCMinutes()));
  // Шаг 7 (20.12): 10 minutes after «Выложить» Хаким checks the site; Monday 07:00 the old pull requests (api/_ship.js).
  const ship = await run('ship', () => shipCron(secret));
  // «Идеи» в Штабе (26.12): за день до срока напоминание Ильгизу и человеку команды (api/_desk.js).
  const ideas = await run('ideas', () => ideasCron(secret));

  const ms = Date.now() - t0;
  const runs = await runsSave(secret, ms, parts).catch((e) => errOf(e));
  res.status(200).json({ ok: true, ms, mentor, subs: subs.length, sent, dropped, chat, ai: aiN, um, asks, inv, seek, nikah, posts, ga, media, pause: pz.log, hakim, katiba, blog, blogc, amin, khazin, khabar, bashir, safir, kutubi, rashid, muhtasib, uposts, khadija, asst, circle, appw, nkgrow, links, prs, fblive, ship, runs });
}
