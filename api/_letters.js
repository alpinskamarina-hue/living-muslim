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
export function fridayDraft(day) {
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
export const appLink = (kind, go) => `${HOME}/app/?${go ? `go=to&s=${go}&` : ''}from=mail_${kind}`;

/** kind: welcome | back2 | back7 | friday. p: a row of lm_mail_list; d: the Friday letter. welcome: api/_welcome.js,
 *  p.tok only when the button «Да, пишите мне» can be offered. */
export function letter(kind, p, d) {
  const en = p.lang === 'en', nm = first(p.name), she = p.she === true;
  const hi = en ? `As-salamu alaykum${nm ? `, ${esc(nm)}` : ''}!` : `Ассаляму алейкум${nm ? `, ${esc(nm)}` : ''}!`;
  const P = (t) => `<p style="margin:0 0 14px">${t}</p>`;
  let subject, h, body, btn, go = '', why, less = kind === 'welcome' ? '' : 'fri';
  const dt = kind === 'back2' ? daysText(p.days, en) : null;
  if (kind === 'welcome') {
    subject = en ? `${nm ? `${nm}, your` : 'Your'} path has begun` : `${nm ? `${nm}, твой` : 'Твой'} путь начался`;
    h = en ? 'Your account is ready' : 'Твой аккаунт готов';
    body = P(hi) + P(en ? 'Now your marks, habits and goals will not be lost: sign in on any phone, and everything is in its place.' : 'Теперь отметки, привычки и цели не потеряются: войдёшь с любого телефона, и всё на месте.')
      + (she ? card(en ? 'First step' : 'Первый шаг', en ? 'Mark your first habit' : 'Отметь первую привычку', en ? 'one tap, and the first day has begun' : 'одно нажатие, и первый день начат')
        : card(en ? 'First step' : 'Первый шаг', en ? 'Mark the next prayer' : 'Отметь ближайший намаз', en ? 'one tap, and the first day has begun' : 'одно нажатие, и первый день начат'));
    btn = en ? 'Open Living Muslim' : 'Открыть Living Muslim';
    why = en ? 'This letter comes once, after you register.' : 'Это письмо приходит один раз, после регистрации.';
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
  const yes = kind === 'welcome' && p.tok ? `<p style="margin:22px 0 10px">${en ? 'Shall we send you an ayah and one deed for the day on Fridays? And a reminder if you are away: on day 2 and day 7, then silence.' : 'Хочешь, по пятницам будем присылать аят и одно дело на день? И напомним, если пропадёшь: на 2-й и 7-й день, потом тишина.'}</p>
<p style="margin:0 0 18px"><a href="${`${u('yes')}${p.tz ? `&z=${encodeURIComponent(p.tz)}` : ''}`.replace(/&/g, '&amp;')}" style="display:block;text-align:center;border:2px solid ${G};color:${G};text-decoration:none;padding:12px 18px;border-radius:14px;font-weight:bold">${en ? 'Yes, write to me' : 'Да, пишите мне'}</a></p>` : '';
  const html = `<!doctype html><html lang="${en ? 'en' : 'ru'}"><body style="margin:0;background:#f4eee2;padding:20px 10px"><table role="presentation" width="100%"><tr><td align="center"><table role="presentation" width="100%" style="max-width:520px;background:#fffdf8;border-radius:16px;text-align:left"><tr><td style="padding:26px 24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#2b2219">
<h1 style="font-family:Georgia,serif;font-size:25px;line-height:1.2;color:${G};margin:0 0 14px">${h}</h1>
${body}
<p style="margin:18px 0"><a href="${kind === 'welcome' ? `${HOME}/app/?src=mail-welcome` : appLink(kind, go).replace(/&/g, '&amp;')}" style="display:block;text-align:center;background:${G};color:#fffdf8;text-decoration:none;padding:14px 18px;border-radius:14px;font-weight:bold">${btn}</a></p>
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
/** What is due for this person at this minute: [kind, key] or null. fri: approved Friday letters by day. */
export function dueOf(p, now, fri) {
  const { day, hh } = localOf(p.tz, now), had = (k) => (p.sent || []).includes(k);
  if (dow(day) === 5 && fri[day] && hh >= 9 && hh < 18 && ((p.remind && p.friday !== false) || (p.news && +day.slice(8) <= 7))) return had(`fri:${day}`) ? null : ['friday', `fri:${day}`];
  if (!p.remind || p.back === false || p.other || !p.seen || hh < 11 || hh >= 20) return null;
  const n = Math.round((Date.parse(day) - Date.parse(p.seen)) / DAY);
  if (n !== 2 && n !== 7) return null;
  if (had(`back${n}:${p.seen}`) || had(`fri:${day}`)) return null;
  return [`back${n}`, `back${n}:${p.seen}`];
}

/** Every 5 minutes from api/push-tick.js. Nothing happens until supabase/mail-letters.sql is run. */
export async function lettersCron(secret, now = Date.now()) {
  const sender = process.env.BREVO_SENDER;
  if (!sender || !process.env.BREVO_API_KEY) return 'no brevo';
  const list = await rpc('lm_mail_list', { p_secret: secret }).catch((e) => { if (/ 404$/.test(e.message)) return null; throw e; });
  if (!list) return 'no sql';
  // Thursday from 10:00 in Amsterdam: the draft for tomorrow, and a line to the owner (once).
  const ams = localOf('Europe/Amsterdam', now), fri = {};
  if (dow(ams.day) === 4 && ams.hh >= 10) {
    const next = new Date(Date.parse(ams.day) + DAY).toISOString().slice(0, 10);
    const x = await rpc('lm_mail_friday', { p_secret: secret, p_day: next, p_d: fridayDraft(next) });
    if (x?.new) await notify(secret, 'Письмо на пятницу готово', 'Посмотри и нажми «Отправить» в Штабе → Аналитика. Без этого письмо не уйдёт.', { agent: 'site', kind: 'ask', due: `${next}T06:00:00Z`, url: '/hq?v=stats' }).catch(() => {});
  }
  // Around the date line it is Friday for a day and a half: both dates are read.
  for (const day of new Set([localOf('Pacific/Auckland', now).day, localOf('Pacific/Honolulu', now).day])) {
    if (dow(day) !== 5) continue;
    const x = await rpc('lm_mail_friday', { p_secret: secret, p_day: day });
    if (x?.st === 'ok') fri[day] = x.d;
  }
  let sent = 0, bad = 0, days;
  for (const p of list) {
    if (sent + bad >= 25) break; // the rest in the next round
    const due = dueOf(p, now, fri);
    if (!due) continue;
    if (!(await rpc('lm_mail_claim', { p_secret: secret, p_email: p.email, p_key: due[1] }).catch(() => false))) continue;
    // «Мои часы» for the letter of day 2: asked once a round, and without the SQL the letter goes as before.
    if (due[0] === 'back2') { days ??= (await rpc('lm_reward_mail', { p_secret: secret }).catch(() => null)) ?? {}; p.days = days[p.tok]; }
    const m = letter(due[0], p, fri[due[1].slice(4)]);
    if (await brevoQuiet(payload(p.email, m, sender), 'letters')) sent++; else bad++;
  }
  return `${sent} sent of ${list.length}${bad ? `, ${bad} failed` : ''}`;
}

/** Штаб → «Прислать мне пробные»: the four letters to the owner's own address. body.d: the text on the screen now. */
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
  const p = { lang: body?.lang === 'en' ? 'en' : 'ru', name: ur.user_metadata?.name || '', she: false, remind: true, tok: '0'.repeat(32) };
  const ok = await Promise.all(['welcome', 'back2', 'back7', 'friday'].map((k) => { const m = letter(k, p, d); return brevoQuiet(payload(ur.email, { ...m, subject: `[проба] ${m.subject}` }, sender), 'letters test'); }));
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
