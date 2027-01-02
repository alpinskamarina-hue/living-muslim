// Letters to people who agreed to them (25.12.2026, mockup /mnt/project-files/comeback/2-pisma-i-pravila.png approved):
// day 2 and day 7 without opening the app, then silence, and «польза в пятницу». Not a Vercel function (the «_»).
//   • Who: supabase/mail-letters.sql. «Почта» in Напоминания = every Friday and day 2 / 7; the older «Полезное раз в
//     месяц» = the Friday letter once a month and nothing else, because that is what those people agreed to.
//   • One message in one channel: day 2 / 7 are not mailed when reminders reach the phone or Telegram (`other`).
//   • The Friday letter is drafted on Thursday from LIBRARY and waits for the owner in Штаб → Аналитика. No «ok», no letter.
//   • Every letter has «Писать реже» and «Отписаться» (/mail, no sign-in) and the one-click header of mail programs.
import { brevoQuiet, esc } from './_founders.js';
import { notify } from './_hakim.js';
import { nkMailOff } from './_nkgrow.js';
import { daysText } from './_tips.js';
import { CITY } from '../src/cities.js';
import { RM_PATH, RM_YEAR, ramadanDates, ramadanTable } from '../src/ramadanCity.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const HOME = 'https://living-muslim.app';
const DAY = 864e5;

async function rpc(fn, args, jwt) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// ---------- the Friday letter: an ayah, a deed, something in the app ----------
// The ayahs and hadiths are the ones already used in the app (src/words.ts).
const AYAHS = [
  ['Воистину, за тягостью облегчение.', 'Indeed, with hardship comes ease.', '94:6'],
  ['Если будете благодарны, Я приумножу вам.', 'If you are grateful, I will surely increase you.', '14:7'],
  ['Аллах не возлагает на душу сверх её возможностей.', 'Allah does not burden a soul beyond what it can bear.', '2:286'],
  ['Мы облегчили Коран для поминания. Есть ли поминающий?', 'We have made the Quran easy to remember. Is there anyone who will remember?', '54:17'],
  ['Не теряйте надежды на милость Аллаха.', 'Do not despair of the mercy of Allah.', '39:53'],
  ['Когда решишься, уповай на Аллаха.', 'When you have decided, rely upon Allah.', '3:159'],
  ['Вы не достигнете благочестия, пока не будете расходовать из того, что любите.', 'You will not attain righteousness until you spend from what you love.', '3:92'],
  ['Господи, прибавь мне знания.', 'My Lord, increase me in knowledge.', '20:114'],
];
const DEEDS = [
  ['Сура «Аль-Кахф»', 'Можно начать с первых десяти аятов', 'Surah al-Kahf', 'You can start with the first ten ayahs'],
  ['Салават Пророку ﷺ', '«Чаще благословляйте меня в пятницу» (Абу Давуд, 1047)', 'Blessings upon the Prophet ﷺ', '“Send abundant blessings upon me on Friday” (Abu Dawud, 1047)'],
  ['Дуа в особый час пятницы', 'В пятнице есть час, когда дуа принимается (аль-Бухари, 935)', 'Dua in the special hour of Friday', 'On Friday there is an hour when dua is answered (al-Bukhari, 935)'],
];
const APP = [
  ['quran', 'Коран на твоём месте', 'С переводом, транскрипцией и чтецами', 'The Quran at your place', 'With translation, transliteration and reciters'],
  ['circle', 'Круг для семьи и друзей', 'Общие цели, чат и дуа друг за друга', 'A circle for family and friends', 'Shared goals, a chat and dua for each other'],
  ['azkar', 'Утренние и вечерние азкары', 'Со счётчиком, займут пару минут', 'Morning and evening adhkar', 'With a counter, a couple of minutes'],
  ['courses', 'Короткие видеокурсы', 'Основы веры по одному уроку', 'Short video courses', 'The basics of faith, one lesson at a time'],
  ['halal', 'Проверка состава по штрихкоду', 'Наведи камеру, и помощник подскажет', 'Check ingredients by barcode', 'Point the camera and the assistant will help'],
  ['languages', 'Арабский по дням', 'Слова намаза и Корана понемногу', 'Arabic day by day', 'The words of prayer and the Quran, little by little'],
  ['books', 'Полка с книгами', 'Бесплатные книги, закладка сохранится', 'A shelf of books', 'Free books, your bookmark is kept'],
];
export const GO = APP.map((x) => x[0]);
const weekNo = (day) => Math.floor(Date.parse(day) / (7 * DAY));
// «Что нового за месяц» (30.12.2026, mockup comeback/7-scenarii-teksty.png): the letter of the FIRST Friday of a month.
// [title, line, page] three times, by month. A month without a list gets three sections of the app, and says so.
const NEW = {
  '2027-01': {
    ru: [['«Сира»: жизнь Пророка ﷺ', 'Рассказ голосом на живой карте, бесплатно и без входа', '/sira'], ['«Город света»', 'Игра для детей 6–9 лет, без рекламы', '/games'], ['«Работа»', 'Вакансии без алкоголя, азартных игр и процентов', '/jobs']],
    en: [['City of Light', 'A game for children aged 6–9, no ads', '/en/games'], ['Work', 'Jobs without alcohol, gambling or interest', '/en/jobs'], ['Medicine of the Prophet ﷺ', 'A reference for the day someone at home is ill', '/en/tibb']],
  },
};
export const isMonth = (day) => new Date(`${day}T00:00:00Z`).getUTCDay() === 5 && +day.slice(8) <= 7;
function monthDraft(day) {
  const n = weekNo(day), a = AYAHS[n % AYAHS.length], own = NEW[day.slice(0, 7)];
  const some = [0, 1, 2].map((i) => APP[(n + i) % APP.length]);
  const text = (l) => {
    const three = own ? own[l] : some.map((p) => (l === 'en' ? [p[3], p[4], `go:${p[0]}`] : [p[1], p[2], `go:${p[0]}`]));
    return { ayah: a[l === 'en' ? 1 : 0], src: l === 'en' ? `Quran ${a[2]}` : `Коран, ${a[2]}`,
      head: own ? (l === 'en' ? 'Three new things this month' : 'Три новинки месяца') : l === 'en' ? 'Three things worth opening' : 'Что стоит открыть в этом месяце',
      ...Object.fromEntries(three.flatMap(([t, s, u], i) => [[`n${i + 1}`, t], [`s${i + 1}`, s], [`u${i + 1}`, u]])) };
  };
  return { m: 1, go: '', ru: text('ru'), en: text('en') };
}

// ---------- the three letters of Ramadan (30.12.2026, mockup comeback/7-scenarii-teksty.png) ----------
// Kept and approved like a Friday letter, on their own days: a week before, the day before the 21st night, Eid. The days are
// by Umm al-Qura. Eid may be a day later: when the owner did not send the letter for the first day, a draft for the second comes.
const DATES = {};
const ymd = (d) => d.toISOString().slice(0, 10), plus = (day, n) => ymd(new Date(Date.parse(day) + n * DAY));
function occDays(year) {
  if (!(year in DATES)) { const x = ramadanDates(year); DATES[year] = x && { start: ymd(x.start), week: plus(ymd(x.start), -7), ten: plus(ymd(x.start), 19), eid: ymd(x.eid), eid2: ymd(x.eid2) }; }
  return DATES[year];
}
/** week | ten | eid | '' */
export function occOf(day) { const o = occDays(+day.slice(0, 4)); return !o ? '' : day === o.week ? 'week' : day === o.ten ? 'ten' : day === o.eid || day === o.eid2 ? 'eid' : ''; }
const dayText = (day, en) => new Intl.DateTimeFormat(en ? 'en-GB' : 'ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00:00Z`));
function occDraft(r, day) {
  const start = occDays(+day.slice(0, 4)).start;
  const T = {
    week: {
      ru: { head: 'Рамадан уже близко', lead: `По расчёту пост начнётся ${dayText(start)}. Точный день объявит твоя мечеть или муфтият.`, l1: 'Расписание', n1: 'Сухур и ифтар на весь месяц', s1: 'для твоего города, по дням', l2: 'Успей до начала', n2: 'Восполни пропущенные дни', s2: 'если остались с прошлого года', l3: 'Начни сегодня', n3: 'Одна страница Корана в день', s3: 'так к Рамадану войдёшь в ритм' },
      en: { head: 'Ramadan is near', lead: `By calculation the fast begins on ${dayText(start, true)}. Your mosque or muftiate will announce the exact day.`, l1: 'Timetable', n1: 'Suhoor and iftar for the whole month', s1: 'for your city, day by day', l2: 'Before it begins', n2: 'Make up the days you missed', s2: 'if any are left from last year', l3: 'Start today', n3: 'One page of the Quran a day', s3: 'so you enter Ramadan in rhythm' },
    },
    ten: {
      ru: { head: 'Ночь лучше тысячи месяцев', ayah: 'Ночь предопределения лучше тысячи месяцев', src: 'Коран, 97:3', lead: 'Пророк ﷺ велел искать её в нечётные ночи последних десяти (аль-Бухари, 2017). Если в твоей мечети Рамадан начался на день позже, десять ночей начнутся завтра.', l1: '', n1: 'Дуа этой ночи', s1: 'с произношением и переводом', l2: '', n2: 'Немного Корана', s2: 'с того места, где ты остановился' },
      en: { head: 'A night better than a thousand months', ayah: 'The Night of Decree is better than a thousand months', src: 'Quran 97:3', lead: 'The Prophet ﷺ told us to seek it in the odd nights of the last ten (al-Bukhari, 2017). If Ramadan began a day later in your mosque, the ten nights begin tomorrow.', l1: '', n1: 'The dua of this night', s1: 'with transliteration and translation', l2: '', n2: 'A little Quran', s2: 'from the place where you stopped' },
    },
    eid: {
      ru: { head: 'Ид мубарак!', lead: 'Да примет Аллах твой пост, намазы и дуа.', l1: 'Сегодня', n1: 'Такбир и праздничный намаз', s1: 'слова такбира и сунны праздника', l2: 'Дальше', n2: 'Шесть дней шавваля', s2: '«…будто постился весь год» (Муслим, 1164)', l3: '', n3: 'Что оставишь себе?', s3: 'выбери одну привычку из Рамадана' },
      en: { head: 'Eid Mubarak!', lead: 'May Allah accept your fast, your prayers and your dua.', l1: 'Today', n1: 'Takbir and the Eid prayer', s1: 'the words of takbir and the sunnahs of the day', l2: 'Next', n2: 'Six days of Shawwal', s2: '“…as if he fasted the whole year” (Muslim, 1164)', l3: '', n3: 'What will you keep?', s3: 'choose one habit from Ramadan' },
    },
  }[r];
  return { r, go: '', ru: { ayah: '', src: '', ...T.ru }, en: { ayah: '', src: '', ...T.en } };
}
// A sister may be in days without prayer. A text changed by the owner stays as he wrote it.
const SHE = {
  'Немного Корана': ['Зикр и салават', 'сколько получится, своими словами тоже'], 'A little Quran': ['Dhikr and salawat', 'as much as you can, in your own words too'],
  'Такбир и праздничный намаз': ['Такбир и радость праздника'], 'Takbir and the Eid prayer': ['Takbir and the joy of Eid'],
  'Да примет Аллах твой пост, намазы и дуа.': ['Да примет Аллах твой пост, дуа и добрые дела.'], 'May Allah accept your fast, your prayers and your dua.': ['May Allah accept your fast, your dua and your good deeds.'],
};
/** The page with the timetable, of the person's city when it is known. */
const ramPage = (p, en) => `${HOME}${en ? '/en' : ''}${CITY[p.ram] ? `${RM_PATH}/${p.ram}` : '/ramadan'}?src=mail-ramadan`;

export function fridayDraft(day) {
  if (occOf(day)) return occDraft(occOf(day), day);
  if (isMonth(day)) return monthDraft(day);
  const n = weekNo(day), a = AYAHS[n % AYAHS.length], d = DEEDS[n % DEEDS.length], p = APP[n % APP.length];
  return {
    go: p[0],
    ru: { ayah: a[0], src: `Коран, ${a[2]}`, deed: d[0], deedSub: d[1], app: p[1], appSub: p[2] },
    en: { ayah: a[1], src: `Quran ${a[2]}`, deed: d[2], deedSub: d[3], app: p[3], appSub: p[4] },
  };
}

// ---------- the look ----------
const G = '#11553a';
const card = (label, title, sub) => `<table role="presentation" width="100%" style="border-collapse:separate;margin:0 0 12px"><tr><td style="background:#f6efe2;border-radius:12px;padding:14px 16px">${label ? `<div style="font-size:13px;color:#6b5b47">${esc(label)}</div>` : ''}<div style="font-size:16px;font-weight:bold;color:#2b2219">${esc(title)}</div>${sub ? `<div style="font-size:13px;color:#6b5b47;margin-top:2px">${esc(sub)}</div>` : ''}</td></tr></table>`;
const first = (name) => String(name || '').trim().split(/\s+/)[0].replace(/[<>"]/g, '').slice(0, 30);
/** «Добро пожаловать»: the app opens the assistant, and a question goes out at once when the person is signed in there (App.tsx, `ask`). */
const askLink = (q) => `${HOME}/app/?src=mail-welcome&from=mail_welcome&ask=${encodeURIComponent(q)}`;
export const welcomeAsks = (en, she) => (en ? ['Where do I start?', she ? 'What is here for sisters?' : 'How do I turn on prayer reminders?', 'What is useful here for my family?']
  : ['С чего мне начать?', she ? 'Что здесь есть для сестёр?' : 'Как включить напоминания о намазе?', 'Что здесь полезного для семьи?']);
// PNG, because mail programs do not show SVG. A test link shows its own pictures: they are not on the site yet.
const PICS = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : HOME;
export const appLink = (kind, go) => `${HOME}/app/?${go ? `go=to&s=${go}&` : ''}from=mail_${kind}`;

/** Only our own pages: the text of the letter can be changed in Штаб, the links cannot lead outside. */
const pageOf = (u) => (/^go:[a-z_]{2,20}$/.test(u || '') ? appLink('month', u.slice(3)) : /^\/[a-z/-]{2,40}$/.test(u || '') ? `${HOME}${u}?src=mail-month` : '');
const linked = (html, u) => (u ? `<a href="${esc(u)}" style="color:inherit;text-decoration:none">${html}</a>` : html);
const msgs = (n, en) => (en ? `${n} new message${n === 1 ? '' : 's'}` : `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'новое сообщение' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'новых сообщения' : 'новых сообщений'}`);

/** kind: welcome | back2 | back7 | circle (p.n: how many messages) | friday (d.m: the monthly one, d.r: one of the three of Ramadan). p: a row of lm_mail_list; d: the Friday letter. welcome: api/_welcome.js,
 *  p.tok only when the button «Да, пишите мне» can be offered. */
export function letter(kind, p, d) {
  const en = p.lang === 'en', nm = first(p.name), she = p.she === true;
  const hi = en ? `As-salamu alaykum${nm ? `, ${esc(nm)}` : ''}!` : `Ассаляму алейкум${nm ? `, ${esc(nm)}` : ''}!`;
  const P = (t) => `<p style="margin:0 0 14px">${t}</p>`;
  let subject, h, body, btn, go = '', href = '', why, less = kind === 'welcome' ? '' : 'fri';
  const dt = kind === 'back2' ? daysText(p.days, en) : null;
  if (kind === 'welcome') {
    // Mockup /mnt/project-files/welcome-letter/mockup.png (02.01.2027): registered, two lines about the service, then the assistant.
    const who = she ? (en ? 'Maryam' : 'Марьям') : en ? 'Yusuf' : 'Юсуф';
    subject = en ? (nm ? `${nm}, we are glad you are here` : 'We are glad you are here') : nm ? `${nm}, рады, что ты с нами` : 'Рады, что ты с нами';
    h = en ? 'We are glad you are here' : 'Рады, что ты с нами';
    body = P(hi)
      + `<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;margin:0 0 16px"><tr><td style="background:#e3f0e2;border-radius:12px;padding:14px 16px"><div style="font-size:16px;font-weight:bold;color:${G}">✓ ${en ? 'All set, you are registered' : she ? 'Всё в порядке, ты зарегистрирована' : 'Всё в порядке, ты зарегистрирован'}</div><div style="font-size:14px;color:#4c4636;margin-top:3px">${en ? 'Your account is ready. Your marks, habits and goals are kept: sign in on any phone and everything is in its place.' : 'Аккаунт готов. Отметки, привычки и цели сохранятся: войдёшь с любого телефона, и всё на месте.'}</div></td></tr></table>`
      + P(en ? 'Thank you for choosing Living Muslim. Prayer and Quran, habits and goals, a circle of people close to you and everyday services are all in one place.' : `Спасибо, что ${she ? 'выбрала' : 'выбрал'} Living Muslim. Здесь в одном месте намаз и Коран, привычки и цели, круг близких людей и сервисы на каждый день.`)
      + P(en ? '<b>You do not have to figure it all out alone.</b> The best way in is to talk to your assistant.' : `<b>Разбираться во всём ${she ? 'самой' : 'самому'} не нужно.</b> Проще всего спросить помощника.`)
      + `<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;margin:0 0 16px"><tr><td width="66" style="background:#f6efe2;border-radius:12px 0 0 12px;padding:14px 0 14px 14px"><img src="${PICS}/mail-${she ? 'maryam' : 'yusuf'}.png" width="62" height="62" alt="${who}" style="display:block;border:0"></td><td style="background:#f6efe2;border-radius:0 12px 12px 0;padding:14px"><div style="font-size:16px;font-weight:bold;color:#2b2219">${en ? `${who}, your assistant` : she ? `${who}, твоя помощница` : `${who}, твой помощник`}</div><div style="font-size:14px;color:#5d4e3c;margin-top:2px">${en ? `${she ? 'She' : 'He'} knows every section. Ask in your own words, and ${she ? 'she' : 'he'} will explain and show you where things are.` : `Знает каждый раздел. Спроси своими словами, ${she ? 'она' : 'он'} объяснит и покажет, где что находится.`}</div></td></tr></table>`
      + `<div style="font-size:14px;color:#6b5b47;margin:0 0 8px">${en ? `Tap a question and ${who} will answer` : `Нажми на вопрос, и ${who} ответит`}</div>`
      + welcomeAsks(en, she).map((q) => `<a href="${askLink(q).replace(/&/g, '&amp;')}" style="display:block;border:1px solid #d9cdb2;border-radius:12px;padding:12px 14px;margin:0 0 8px;color:${G};font-size:15px;font-weight:bold;text-decoration:none">${q}</a>`).join('');
    btn = en ? `Write to ${who}` : she ? 'Написать Марьям' : 'Написать Юсуфу';
    href = askLink('');
    why = en ? 'This letter comes once, after you register. Something did not work? Just reply to it.' : 'Это письмо приходит один раз, после регистрации. Что-то не получилось? Просто ответь на него.';
  } else if (kind === 'back2') {
    subject = en ? `${nm ? `${nm}, shall` : 'Shall'} we go on from the same place?` : `${nm ? `${nm}, продолжим` : 'Продолжим'} с того же места?`;
    h = en ? 'Your path is saved' : 'Твой путь сохранён';
    // A sister may be in days without prayer, so her letters never ask for a prayer.
    body = P(hi) + P(en ? 'Your marks, habits and goals are in their place and waiting for you.' : 'Твои отметки, привычки и цели на месте и ждут тебя.')
      + card('', en ? 'The most beloved deeds to Allah are the most consistent, even if small.' : 'Самые любимые дела у Аллаха самые постоянные, даже если их мало.', en ? 'al-Bukhari, 6464; Muslim, 783' : 'аль-Бухари, 6464; Муслим, 783')
      + (dt ? card('', dt.title, dt.body) : '')
      + P(she ? (en ? 'One small deed is enough today.' : 'Сегодня хватит одного маленького дела.') : en ? 'One step is enough today: mark the next prayer.' : 'Сегодня хватит одного шага: отметить следующий намаз.');
    btn = en ? 'Go on' : 'Продолжить';
    why = en ? 'You get this letter because you turned on reminders by email.' : 'Письмо пришло, потому что у тебя включены напоминания на почту.';
  } else if (kind === 'back7') {
    subject = en ? 'One habit instead of all' : 'Одна привычка вместо всех';
    h = en ? 'Start small?' : 'Начнём с малого?';
    body = P(hi) + P(en ? 'Everyone has a break. There is no need to catch up on the week. Choose one thing, the rest can wait:' : 'Перерыв бывает у каждого. Не нужно догонять неделю. Выбери одно, остальное подождёт:')
      + (she ? card('', en ? 'One dua a day' : 'Одно дуа в день', en ? 'in your own words' : 'своими словами') : card('', en ? 'One prayer a day on time' : 'Один намаз в день вовремя', en ? 'one tap to mark it' : 'одно нажатие, чтобы отметить'))
      + (she ? card('', en ? 'One page of a good book' : 'Одна страница полезной книги', en ? 'about 3 minutes' : 'около 3 минут') : card('', en ? 'One page of the Quran' : 'Одна страница Корана', en ? 'about 3 minutes' : 'около 3 минут'))
      + card('', en ? 'Morning adhkar' : 'Утренние азкары', en ? 'about 5 minutes' : 'около 5 минут');
    btn = en ? 'Choose one' : 'Выбрать одну'; go = 'add_habit';
    why = en ? 'We will not write about coming back again.' : 'Больше напоминать о возвращении не будем.';
  } else if (kind === 'circle') {
    // No names, no words of the messages, not even which circle: a letter can be read over the shoulder.
    subject = en ? 'New messages in your circle' : 'В твоём круге новые сообщения';
    h = en ? 'Your circle is waiting' : 'Тебя ждут в круге';
    body = P(hi) + P(en ? 'People wrote in your circle while you were away. Have a look when you have a minute.' : 'Пока тебя не было, в круге писали. Загляни, когда будет минута.')
      + card('', p.n > 99 ? (en ? 'More than 99 new messages' : 'Больше 99 новых сообщений') : msgs(p.n || 1, en), en ? 'in your circles' : 'в твоих кругах')
      + card('', en ? 'A Muslim’s dua for his brother in his absence is answered.' : 'Дуа мусульманина за брата заочно принимается.', en ? 'Muslim, 2733' : 'Муслим, 2733')
      + `<p style="margin:0 0 14px;font-size:14px;color:#6b5b47">${en ? 'Who wrote and what is seen only in the app.' : 'Кто и что написал, видно только в приложении.'}</p>`;
    btn = en ? 'Open the circle' : 'Открыть круг'; go = 'circle';
    why = en ? 'This letter comes at most once a week.' : 'Письмо приходит не чаще раза в неделю.';
  } else if (d.r) {
    const t = d[en ? 'en' : 'ru'], c = CITY[p.ram], late = d.r === 'week' && p.late;
    const of = (k, i = 0) => (she && SHE[t[k]]?.[i]) || t[k];
    let cards = [1, 2, 3].filter((i) => t[`n${i}`] && !(late && i === 2)).map((i) => ({ l: t[`l${i}`], n: of(`n${i}`), s: (she && SHE[t[`n${i}`]]?.[1]) || t[`s${i}`] }));
    if (d.r === 'week') {
      const row = c && ramadanTable(c, RM_YEAR)?.rows[0], where = c ? (en ? ` in ${c.en}` : ` ${c.inRu}`) : '';
      subject = late ? (en ? `Ramadan: suhoor and iftar times${where}` : `Рамадан: время сухура и ифтара${where}`) : en ? `Ramadan in a week: suhoor and iftar times${where}` : `Рамадан через неделю: сухур и ифтар${where}`;
      if (row) cards[0].s = en ? `${dayText(row.ymd, true)}: suhoor until ${row.s}, iftar at ${row.i}. The rest is in the timetable.` : `${dayText(row.ymd)}: сухур до ${row.s}, ифтар в ${row.i}. Остальные дни в расписании.`;
      btn = en ? 'Open the timetable' : 'Открыть расписание'; href = ramPage(p, en);
    } else if (d.r === 'ten') {
      subject = en ? 'The last ten nights begin today' : 'Сегодня начинаются последние десять ночей';
      btn = en ? 'Open the dua' : 'Открыть дуа'; go = 'ramadan_nights';
    } else {
      subject = en ? `Eid Mubarak${nm ? `, ${nm}` : ''}!` : `Ид мубарак${nm ? `, ${nm}` : ''}!`;
      btn = en ? 'Choose a habit' : 'Выбрать привычку'; go = 'add_habit';
    }
    h = late ? (en ? 'Your Ramadan timetable' : 'Расписание на Рамадан') : t.head;
    const lead = late ? (en ? `The first day of fasting by calculation: ${dayText(occDays(RM_YEAR).start, true)}. Your mosque or muftiate announces the exact day.` : `Первый день поста по расчёту: ${dayText(occDays(RM_YEAR).start)}. Точный день объявляет твоя мечеть или муфтият.`) : of('lead');
    body = P(hi) + (t.ayah ? card(en ? 'Ayah' : 'Аят', en ? `“${t.ayah}”` : `«${t.ayah}»`, t.src) : '') + (lead ? P(esc(lead)) : '') + cards.map((x) => card(x.l, x.n, x.s)).join('');
    why = en ? 'You get letters about Ramadan from Living Muslim.' : 'Ты получаешь письма о Рамадане от Living Muslim.';
    less = p.remind ? 'month' : '';
  } else if (d.m) {
    const t = d[en ? 'en' : 'ru'];
    subject = en ? 'Jumu\'ah Mubarak: what is new this month' : 'Джума мубарак: что нового за месяц';
    h = t.head;
    body = P(hi) + [1, 2, 3].filter((i) => t[`n${i}`]).map((i) => linked(card('', t[`n${i}`], t[`s${i}`]), pageOf(t[`u${i}`]))).join('') + card(en ? 'Ayah' : 'Аят', en ? `“${t.ayah}”` : `«${t.ayah}»`, t.src);
    btn = en ? 'Open Living Muslim' : 'Открыть Living Muslim';
    why = p.remind ? (en ? 'This letter comes on the first Friday of the month.' : 'Это письмо приходит в первую пятницу месяца.') : en ? 'This letter comes once a month.' : 'Письмо приходит раз в месяц.';
    less = p.remind ? 'month' : '';
  } else {
    const t = d[en ? 'en' : 'ru'];
    subject = en ? 'Jumu\'ah Mubarak: three things for today' : 'Джума мубарак: три вещи на сегодня';
    h = en ? 'Jumu\'ah Mubarak!' : 'Джума мубарак!';
    body = card(en ? 'Ayah' : 'Аят', en ? `“${t.ayah}”` : `«${t.ayah}»`, t.src) + card(en ? 'A deed for today' : 'Дело на сегодня', t.deed, t.deedSub) + card(en ? 'In the app' : 'В приложении', t.app, t.appSub);
    btn = en ? 'Open Living Muslim' : 'Открыть Living Muslim'; go = GO.includes(d.go) ? d.go : '';
    why = p.remind ? (en ? 'This letter comes once a week, on Fridays.' : 'Письмо приходит раз в неделю, по пятницам.') : en ? 'This letter comes once a month.' : 'Письмо приходит раз в месяц.';
    less = p.remind ? 'month' : '';
  }
  const u = (a) => `${HOME}/mail?k=${p.tok}&a=${a}${en ? '&l=en' : ''}`;
  const link = (a, t) => `<a href="${u(a)}" style="color:${G}">${t}</a>`;
  const yes = kind === 'welcome' && p.tok ? `<p style="margin:0 0 14px;font-size:14px;color:#5d4e3c">${en ? 'An ayah and one deed for the day on Fridays?' : 'Хочешь аят и одно дело на день по пятницам?'} <a href="${`${u('yes')}${p.tz ? `&z=${encodeURIComponent(p.tz)}` : ''}`.replace(/&/g, '&amp;')}" style="color:${G};font-weight:bold">${en ? 'Yes, write to me' : 'Да, пишите мне'}</a></p>` : '';
  const html = `<!doctype html><html lang="${en ? 'en' : 'ru'}"><body style="margin:0;background:#f4eee2;padding:20px 10px"><table role="presentation" width="100%"><tr><td align="center"><table role="presentation" width="100%" style="max-width:520px;background:#fffdf8;border-radius:16px;text-align:left"><tr><td style="padding:26px 24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#2b2219">
<h1 style="font-family:Georgia,serif;font-size:25px;line-height:1.2;color:${G};margin:0 0 14px">${h}</h1>
${body}
<p style="margin:18px 0"><a href="${(href || appLink(kind === 'friday' && d.r ? 'ramadan' : kind === 'friday' && d.m ? 'month' : kind, go)).replace(/&/g, '&amp;')}" style="display:block;text-align:center;background:${G};color:#fffdf8;text-decoration:none;padding:14px 18px;border-radius:14px;font-weight:bold">${btn}</a></p>
${yes}${kind === 'back2' ? `<p style="margin:0 0 14px;font-size:14px;color:#6b5b47">${en ? 'If something was unclear, just reply to this letter.' : 'Если что-то было непонятно, просто ответь на это письмо.'}</p>` : ''}
<p style="border-top:1px solid #e7dcc6;margin:18px 0 0;padding-top:12px;font-size:12px;color:#6b5b47">${why}<br>${less ? `${link(less, en ? 'Write less often' : 'Писать реже')} · ` : ''}${kind === 'welcome' ? '' : `${link('stop', en ? 'Unsubscribe' : 'Отписаться')}<br>`}Living Muslim · living-muslim.app</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, unsub: u('stop') };
}

export function payload(to, m, sender) {
  return { sender: { email: sender, name: 'Living Muslim' }, replyTo: { email: 'hello@living-muslim.app', name: 'Living Muslim' }, to: [{ email: to }], subject: m.subject, htmlContent: m.html,
    headers: { 'List-Unsubscribe': `<${m.unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

// ---------- when ----------
export function localOf(tz, now) {
  const get = (z) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  let p; try { p = get(tz || 'Europe/Amsterdam'); } catch { p = get('Europe/Amsterdam'); }
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour };
}
const dow = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();
/** The local day of a letter already sent, read from its key. Day 7 may go out on day 9 at the latest: that one is taken. */
const sentDay = (k) => { const [a, b] = String(k).split(':'); return /^back\d$/.test(a) ? new Date(Date.parse(b) + (a === 'back2' ? 2 : 9) * DAY).toISOString().slice(0, 10) : b; };
/** What is due for this person at this minute: [kind, key] or null. fri: approved Friday letters by day; n: unread messages
 *  in circles older than a day. At most one letter a day and two in seven days. */
export function dueOf(p, now, fri, unread = 0) {
  const { day, hh } = localOf(p.tz, now), had = (k) => (p.sent || []).includes(k), o = occDays(+day.slice(0, 4));
  const weekly = p.remind && p.friday !== false, ram = typeof p.ram === 'string', occ = fri[day]?.r;
  // Ramadan: the first letter to everyone with a consent, the other two not to those who chose «Писать реже» or once a month.
  if (occ && (occ === 'week' ? weekly || p.news || ram : (weekly && p.back !== false) || ram)) {
    const [a, b] = occ === 'eid' ? [7, 13] : occ === 'ten' ? [12, 18] : [9, 18];
    return hh < a || hh >= b || had(`fri:${day}`) || (occ === 'eid' && (had(`fri:${o.eid}`) || had(`fri:${o.eid2}`))) ? null : ['friday', `fri:${day}`];
  }
  if (dow(day) === 5 && !occ && fri[day] && hh >= 9 && hh < 18) {
    const lately = (days) => (p.sent || []).some((k) => k.startsWith('fri:') && occOf(k.slice(4)) && Date.parse(day) - Date.parse(k.slice(4)) < days * DAY);
    // Once a month is once a month: in the month of the letter about Ramadan there is no other. «Писать реже» is one a week.
    if (weekly ? !(p.back === false && lately(7)) : p.news && +day.slice(8) <= 7 && !(p.sent || []).some((k) => k.startsWith(`fri:${day.slice(0, 7)}`))) return had(`fri:${day}`) ? null : ['friday', `fri:${day}`];
  }
  // Asked for the timetable after that letter had gone: it comes the same or the next day.
  if (ram && o && fri[o.week] && day > o.week && day < o.ten && dow(day) !== 5 && hh >= 9 && hh < 20 && !had(`fri:${o.week}`)) return ['friday', `fri:${o.week}`];
  if (!p.remind || p.back === false || p.other || !p.seen || hh < 11 || hh >= 20) return null;
  // A letter of Ramadan and the Friday one are already two in seven days: around them nothing else is sent.
  for (let i = 1; i < 7; i++) if (occOf(plus(day, i)) || (occOf(plus(day, -i)) && had(`fri:${plus(day, -i)}`))) return null;
  // n: days without the app. Letters of the seven days that end on day x of the absence.
  const from = Date.parse(p.seen), n = Math.round((Date.parse(day) - from) / DAY);
  const week = (x) => (p.sent || []).filter((k) => { const ago = x - Math.round((Date.parse(sentDay(k)) - from) / DAY); return ago >= -2 && ago < 7; });
  const now7 = week(n);
  if (now7.some((k) => sentDay(k) === day)) return null;
  // Day 7 waits a day or two when that week already had its two letters.
  const k = n === 2 || n === 7 ? n : (n === 8 || n === 9) && week(7).length > 1 ? 7 : 0;
  const alone = !now7.some((x) => !x.startsWith('fri:')); // Friday keeps its own place in the week
  if (k && now7.length < 2 && (k === 7 || alone) && !had(`back${k}:${p.seen}`)) return [`back${k}`, `back${k}:${p.seen}`];
  // People wrote: from the first day away, in place of the letter of day 2 when it comes earlier.
  // After four weeks away the circle is quiet too.
  if (unread > 0 && n >= 1 && n <= 28 && dow(day) !== 5 && now7.length < 2 && alone) return ['circle', `circle:${day}`];
  return null;
}

/** Every 5 minutes from api/push-tick.js. Nothing happens until supabase/mail-letters.sql is run. */
export async function lettersCron(secret, now = Date.now()) {
  const sender = process.env.BREVO_SENDER;
  if (!sender || !process.env.BREVO_API_KEY) return 'no brevo';
  const list = await rpc('lm_mail_list', { p_secret: secret }).catch((e) => { if (/ 404$/.test(e.message)) return null; throw e; });
  if (!list) return 'no sql';
  // Thursday from 10:00 in Amsterdam: the draft for tomorrow, and a line to the owner (once).
  const ams = localOf('Europe/Amsterdam', now), fri = {};
  const next = plus(ams.day, 1), o = occOf(next);
  // The second day of Eid only when the letter was not sent for the first one.
  const second = o === 'eid' && next === occDays(+next.slice(0, 4)).eid2 && (await rpc('lm_mail_friday', { p_secret: secret, p_day: ams.day }))?.st === 'ok';
  if (ams.hh >= 10 && (dow(ams.day) === 4 || o) && !second) {
    const x = await rpc('lm_mail_friday', { p_secret: secret, p_day: next, p_d: fridayDraft(next) });
    if (x?.new) await notify(secret, o === 'week' ? 'Письмо «Рамадан через неделю» готово' : o === 'ten' ? 'Письмо о последних десяти ночах готово' : o === 'eid' ? 'Письмо «Ид мубарак» готово' : 'Письмо на пятницу готово', `${o === 'eid' ? 'Нажми «Отправить», когда объявят, что Ид завтра. Если он на день позже, завтра придёт новый черновик.' : 'Посмотри и нажми «Отправить» в Штабе → Аналитика.'} Без этого письмо не уйдёт.`, { agent: 'site', kind: 'ask', due: `${next}T06:00:00Z`, url: '/hq?v=stats' }).catch(() => {});
  }
  // Around the date line it is Friday for a day and a half: both dates are read.
  for (const day of new Set([localOf('Pacific/Auckland', now).day, localOf('Pacific/Honolulu', now).day])) {
    if (dow(day) !== 5 && !occOf(day)) continue;
    const x = await rpc('lm_mail_friday', { p_secret: secret, p_day: day });
    if (x?.st === 'ok') fri[day] = x.d;
  }
  const od = occDays(+ams.day.slice(0, 4));
  if (od && ams.day >= od.week && ams.day <= od.ten && !fri[od.week] && list.some((p) => typeof p.ram === 'string' && !(p.sent || []).includes(`fri:${od.week}`))) {
    const x = await rpc('lm_mail_friday', { p_secret: secret, p_day: od.week });
    if (x?.st === 'ok') fri[od.week] = x.d;
  }
  let sent = 0, bad = 0, days;
  // Only a number for a person, by the key of their letters. Without circle-letters.sql: no such letters.
  const unread = list.some((p) => p.remind && p.back !== false && !p.other && p.seen) ? (await rpc('lm_mail_circles', { p_secret: secret }).catch(() => null)) ?? {} : {};
  for (const p of list) {
    if (sent + bad >= 25) break; // the rest in the next round
    const due = dueOf(p, now, fri, unread[p.tok] || 0);
    p.n = unread[p.tok];
    if (!due) continue;
    if (!(await rpc('lm_mail_claim', { p_secret: secret, p_email: p.email, p_key: due[1] }).catch(() => false))) continue;
    // «Мои часы» for the letter of day 2: asked once a round, and without the SQL the letter goes as before.
    if (due[0] === 'back2') { days ??= (await rpc('lm_reward_mail', { p_secret: secret }).catch(() => null)) ?? {}; p.days = days[p.tok]; }
    p.late = due[1] === `fri:${od?.week}` && localOf(p.tz, now).day !== od.week;
    const m = letter(due[0], p, fri[due[1].slice(4)]);
    if (await brevoQuiet(payload(p.email, m, sender), 'letters')) sent++; else bad++;
  }
  return `${sent} sent of ${list.length}${bad ? `, ${bad} failed` : ''}`;
}

/** Штаб → «Прислать мне пробные»: the letters to the owner's own address. body.d: the text on the screen now. */
export async function lettersTest(jwt, body) {
  const [ur, admin] = await Promise.all([
    fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${jwt}` } }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    rpc('lm_is_admin', {}, jwt).catch(() => false),
  ]);
  if (admin !== true || !ur?.email) return { error: 'auth' };
  const sender = process.env.BREVO_SENDER;
  if (!sender || !process.env.BREVO_API_KEY) return { error: 'brevo' };
  const next = (() => { let d = Date.now(); while (new Date(d).getUTCDay() !== 5) d += DAY; return new Date(d).toISOString().slice(0, 10); })();
  const d = body?.d?.ru && body?.d?.en ? body.d : fridayDraft(next);
  // The key of a test letter belongs to nobody: its «Отписаться» changes nothing.
  const p = { lang: body?.lang === 'en' ? 'en' : 'ru', name: ur.user_metadata?.name || '', she: false, remind: true, n: 3, tok: '0'.repeat(32) };
  const od = occDays(RM_YEAR), all = [...['welcome', 'back2', 'back7', 'circle'].map((k) => [k]), ...(d.r ? [] : [['friday', d]]), ...[od.week, od.ten, od.eid].map((x) => ['friday', d.r === occOf(x) ? d : fridayDraft(x)])];
  p.ram = CITY[body?.city] ? body.city : 'sofia';
  const ok = await Promise.all(all.map(([k, x]) => { const m = letter(k, p, x); return brevoQuiet(payload(ur.email, { ...m, subject: `[проба] ${m.subject}` }, sender), 'letters test'); }));
  return { sent: ok.filter(Boolean).length };
}

// ---------- /mail: «Писать реже», «Отписаться» ----------
/**
 * GET shows a page with one button and changes nothing: mail programs open links by themselves to check them.
 * POST does it, from that button or from the mail program's own «Unsubscribe» (RFC 8058).
 */
export async function mailPage(req, res) {
  const q = req.query || {}, tok = /^[0-9a-f]{32}$/.test(q.k || '') ? q.k : '', en = q.l === 'en';
  const act = ['stop', 'fri', 'month', 'nk', 'meet', 'yes'].includes(q.a) ? q.a : 'stop';
  const tz = /^[A-Za-z0-9_+/-]{2,40}$/.test(q.z || '') ? q.z : '';
  let done = false, fail = false;
  if (req.method === 'POST' && tok) {
    try { done = tok === '0'.repeat(32) || Boolean(await (act === 'nk' || act === 'meet' ? nkMailOff(tok) : act === 'yes' ? rpc('lm_mail_yes', { p_tok: tok, p_tz: tz, p_lang: en ? 'en' : 'ru' }) : rpc('lm_mail_click', { p_tok: tok, p_act: act }))); fail = !done; } catch { fail = true; }
  }
  const T = {
    stop: en ? ['Unsubscribe?', 'No more letters with reminders and news. Sign-in codes and receipts will still come.', 'Unsubscribe', 'Done, no more letters', 'Your path in the app stays as it is.'] : ['Отписаться от писем?', 'Больше не будет писем с напоминаниями и новостями. Коды входа и чеки приходить будут.', 'Отписаться', 'Готово, больше не пишем', 'Твой путь в приложении на месте.'],
    fri: en ? ['Only on Fridays?', 'We will not write when you are away, only the Friday letter once a week.', 'Only on Fridays', 'Done, only on Fridays', 'You can change it in the app: Profile → Settings → Notifications.'] : ['Писать только по пятницам?', 'Не будем писать, если тебя давно нет. Останется одно письмо в неделю.', 'Только по пятницам', 'Готово, только по пятницам', 'Изменить можно в приложении: Профиль → Настройки → Уведомления.'],
    month: en ? ['Once a month?', 'Instead of every Friday, one letter at the start of the month.', 'Once a month', 'Done, once a month', 'You can change it in the app: Profile → Settings → Notifications.'] : ['Писать раз в месяц?', 'Вместо каждой пятницы одно письмо в начале месяца.', 'Раз в месяц', 'Готово, раз в месяц', 'Изменить можно в приложении: Профиль → Настройки → Уведомления.'],
    yes: en ? ['Shall we write to you?', 'On Fridays: an ayah and one deed for the day. If you are away: a reminder on day 2 and day 7, then silence. You can unsubscribe in any letter.', 'Yes, write to me', 'Done, we will write', 'The first letter comes on Friday morning. You can change it in the app: Profile → Settings → Notifications.'] : ['Писать тебе?', 'По пятницам: аят и одно дело на день. Если пропадёшь: напомним на 2-й и 7-й день, потом тишина. Отписаться можно в любом письме.', 'Да, пишите мне', 'Готово, будем писать', 'Первое письмо придёт в пятницу утром. Изменить можно в приложении: Профиль → Настройки → Уведомления.'],
    nk: en ? ['Turn off letters about interest?', 'We will no longer write when someone is interested in your profile. You will see it in the app.', 'Turn off', 'Done, no more such letters', 'You will see new interest in the app, in Nikah.'] : ['Отключить письма об интересе?', 'Больше не будем писать, когда твоя анкета кого-то заинтересовала. Это будет видно в приложении.', 'Отключить', 'Готово, таких писем больше не будет', 'Новый интерес увидишь в приложении, в разделе «Никах».'],
    meet: en ? ['Cancel your sign-up?', 'We will not send reminders of this meeting.', 'Cancel my sign-up', 'Done, your sign-up is cancelled', 'You can sign up again on the meeting page.'] : ['Отменить запись на встречу?', 'Напоминаний об этой встрече больше не будет.', 'Отменить запись', 'Готово, запись отменена', 'Записаться снова можно на странице встречи.'],
  }[act];
  const err = en ? ['It did not work', 'The link is old or there is no connection. Write to hello@living-muslim.app and we will do it by hand.'] : ['Не получилось', 'Ссылка устарела или нет связи. Напиши на hello@living-muslim.app, и мы сделаем это вручную.'];
  const [h, t] = !tok || fail ? err : done ? [T[3], T[4]] : [T[0], T[1]];
  const self = (a) => `/mail?k=${tok}&amp;a=${a}${a === 'yes' && tz ? `&amp;z=${encodeURIComponent(tz)}` : ''}${en ? '&amp;l=en' : ''}`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('Referrer-Policy', 'no-referrer');
  return res.status(!tok ? 404 : fail ? 502 : 200).send(`<!doctype html><html lang="${en ? 'en' : 'ru'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${h} · Living Muslim</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4eee2;color:#2b2219;font:17px/1.5 system-ui,sans-serif}main{max-width:400px;margin:20px;padding:28px 24px;background:#fffdf8;border-radius:20px;text-align:center}h1{font:600 27px/1.2 Georgia,serif;color:#11553a;margin:0 0 10px}p{margin:0 0 20px}button,.b{display:block;box-sizing:border-box;width:100%;padding:14px;border:0;border-radius:14px;background:#11553a;color:#fffdf8;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.l{display:block;margin-top:14px;color:#11553a}</style></head><body><main><h1>${h}</h1><p>${t}</p>${tok && !done && !fail ? `<form method="post" action="${self(act)}"><button>${T[2]}</button></form>${act === 'stop' || act === 'yes' ? '' : `<a class="l" href="${self('stop')}">${en ? 'Unsubscribe from all' : 'Отписаться совсем'}</a>`}` : `<a class="b" href="${HOME}/app/">Living Muslim</a>`}</main></body></html>`);
}
