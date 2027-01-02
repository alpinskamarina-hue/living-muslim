// What Юсуф / Марьям say in a notification about the whole app (25.12.2026, mockup /mnt/project-files/comeback approved;
// Ильгиз: «не только о намазах, а вообще обо всём сервисе»). Not a Vercel function (the «_»).
// The phone sends only topic codes (src/tips.ts), never titles or names; the words are here. One message a day.
// c_ = go on with what the person has already started, t_ = something they have not tried yet.
// The texts avoid «ты сделал / сделала», so they fit brothers and sisters.
export const TIPS = {
  c_habits: { go: 'habits', ru: ['Как сегодня твои привычки? Отметь хотя бы одну, хватит и минимума.', 'Маленькое дело каждый день сильнее большого раз в месяц. Какое сегодня?'], en: ['How are your habits today? Tick at least one, the minimum is enough.', 'A small deed every day beats a big one once a month. Which one today?'] },
  c_quran: { go: 'quran', ru: ['Твоё место в Коране сохранено. Одна страница перед сном?', 'Пара аятов сегодня? Коран откроется на твоём месте.'], en: ['Your place in the Quran is saved. One page before sleep?', 'A couple of ayahs today? The Quran opens at your place.'] },
  c_goal: { go: 'goals', ru: ['Твоя цель ждёт следующий шаг. Какой самый маленький можно сделать сегодня?', 'Загляни в свои цели: видно, сколько уже пройдено.'], en: ['Your goal is waiting for its next step. What is the smallest one for today?', 'Look at your goals and see how far you have come.'] },
  c_book: { go: 'books', ru: ['Закладка в книге на месте. Десять минут чтения сегодня?', 'Одна глава сегодня, и книга ближе к концу.'], en: ['Your bookmark is in place. Ten minutes of reading today?', 'One chapter today, and the book is closer to the end.'] },
  c_arabic: { go: 'languages', ru: ['Урок арабского на сегодня короткий. Продолжим?', 'Пять новых слов на языке Корана. Начнём?'], en: ['Today\'s Arabic lesson is short. Shall we go on?', 'Five new words in the language of the Quran. Shall we start?'] },
  c_english: { go: 'languages', ru: ['Урок английского на сегодня короткий. Продолжим?'], en: ['Today\'s lesson is short. Shall we go on?'] },
  c_course: { go: 'courses', ru: ['Следующий урок твоего курса готов. Посмотрим?'], en: ['The next lesson of your course is ready. Shall we watch it?'] },
  c_azkar: { go: 'azkar', ru: ['Вечерние азкары занимают пару минут. Прочитаем?'], en: ['The evening adhkar take a couple of minutes. Shall we read them?'] },
  c_circle: { go: 'circle', ru: ['Загляни в круг: как там твои? Доброе слово укрепляет.', 'Кому в круге сегодня нужна твоя поддержка или дуа?'], en: ['Look into your circle: how is everyone? A kind word helps.', 'Who in your circle needs your support or dua today?'] },
  t_habit: { go: 'add_habit', ru: ['Начнём с одной маленькой привычки после намаза? Я помогу выбрать.'], en: ['Shall we start with one small habit after a prayer? I will help you choose.'] },
  t_quran: { go: 'quran', ru: ['Здесь есть Коран с переводом, транскрипцией и чтецами. Начнём с короткой суры?'], en: ['There is a Quran here with translation, transliteration and reciters. Start with a short surah?'] },
  t_goal: { go: 'goals', ru: ['О чём ты мечтаешь? Запиши цель, и мы разделим её на шаги.'], en: ['What do you dream of? Write it down as a goal and we will split it into steps.'] },
  t_azkar: { go: 'azkar', ru: ['Утренние и вечерние азкары есть здесь со счётчиком. Попробуем вечерние?'], en: ['The morning and evening adhkar are here with a counter. Shall we try the evening ones?'] },
  t_circle: { go: 'circle', ru: ['Вместе легче. Позови друга или семью в круг и поддерживайте друг друга.'], en: ['It is easier together. Invite a friend or family to a circle and support each other.'] },
  t_course: { go: 'courses', ru: ['Есть короткие видеокурсы об основах веры. Первый урок сегодня?'], en: ['There are short video courses on the basics of faith. The first lesson today?'] },
  t_book: { go: 'books', ru: ['На полке есть книги бесплатно. Выберем одну?'], en: ['There are free books on the shelf. Shall we pick one?'] },
  t_arabic: { go: 'languages', ru: ['Арабский по дням: слова намаза и Корана понемногу. Первый урок?'], en: ['Arabic day by day: the words of prayer and the Quran, little by little. First lesson?'] },
  t_sadaqa: { go: 'sadaqa', ru: ['Улыбка тоже садака. Какое доброе дело запишем сегодня?'], en: ['A smile is sadaqa too. Which good deed shall we write down today?'] },
  t_test: { go: 'tests', ru: ['Короткий тест покажет, что тебе даётся труднее и с чего начать.'], en: ['A short test shows what is harder for you and where to start.'] },
  t_halal: { go: 'halal', ru: ['Сомневаешься в составе? Наведи камеру на штрихкод, и я проверю.'], en: ['Not sure about the ingredients? Point the camera at the barcode and I will check.'] },
  // x_…: the sheet «Что это · Какая тебе польза · Как начать» (src/seekHelp.ts). General words: a notification never says what the person is looking for.
  t_safar: { go: 'x_safar', ru: ['Собираешься в дорогу? «Сафар» сам посчитает намазы в пути и сбережёт привычки. Показать, как?'], en: ['Going on a trip? «Safar» counts the prayers on the road and keeps your habits safe. Show you how?'] },
  t_umrah: { go: 'x_umrah', ru: ['Мечтаешь об умре? Здесь есть весь путь: что взять, что читать и что делать. Показать?'], en: ['Dreaming of umrah? The whole path is here: what to take, read and do. Shall I show you?'] },
  t_jobs: { go: 'x_jobs', ru: ['«Работа» сама подбирает вакансии по профессии и стране. Рассказать, как пользоваться?'], en: ['«Work» picks vacancies by trade and country. Shall I tell you how to use it?'] },
  t_business: { go: 'x_business', ru: ['Договор, долг или партнёр? «Исламский бизнес» покажет слабые места сделки. Посмотрим?'], en: ['A contract, a debt or a partner? «Islamic Business» shows the weak places of a deal. Shall we look?'] },
  t_mentor: { go: 'x_mentor', ru: ['Не знаешь, с чего начать? «Наставник» составит план и разложит дела по намазам. Показать, как?'], en: ['Not sure where to start? «Mentor» makes a plan and sets the tasks by the prayers. Shall I show you how?'] },
  t_ask: { go: 'ai', ru: ['Есть вопрос о намазе, вере или своём плане? Спроси меня, я рядом.'], en: ['A question about prayer, faith or your plan? Ask me, I am here.'] },
};

// «1 действие = 3 часа» (src/rewards.ts): what the next hours are given for, by the code of the step.
const NEXT = {
  nick: ['ник', 'a nick'], circle: ['вступление в круг', 'joining a circle'], acct: ['сохранённый аккаунт', 'saving your account'],
  lesson: ['первый урок арабского, это 10 минут', 'the first Arabic lesson, 10 minutes'],
  habit: ['привычка, выполненная 3 дня', 'a habit kept for 3 days'], msg: ['первое сообщение в круге', 'the first message in a circle'],
  remind: ['напоминания', 'reminders'], install: ['значок на главном экране', 'the icon on your home screen'], friend: ['друг, который придёт по твоему совету и останется', 'a friend who comes by your advice and stays'],
};
const ru = (n, one, few, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
/** «У тебя 9 часов в запасе» for someone who has not come for two days; null when there are none. d.n: whole days, from an app not updated yet. */
export function daysText(d, en) {
  const h = Math.min(720, Math.floor(Number(d?.h ?? (d?.n ?? 0) * 24)) || 0);
  if (h < 1) return null;
  const days = Math.floor(h / 24), rest = h % 24;
  const t = [days && (en ? `${days} ${days === 1 ? 'day' : 'days'}` : ru(days, 'день', 'дня', 'дней')), rest && (en ? `${rest} ${rest === 1 ? 'hour' : 'hours'}` : ru(rest, 'час', 'часа', 'часов'))].filter(Boolean).join(' ');
  const next = Object.hasOwn(NEXT, d.next || '') ? NEXT[d.next][en ? 1 : 0] : '';
  return en
    ? { title: `You have ${t} saved up`, body: `They open any paid service.${next ? ` Three more hours are for: ${next}.` : ''}` }
    : { title: `У тебя ${t} в запасе`, body: `Это время любого платного сервиса.${next ? ` Ещё 3 часа за шаг: ${next}.` : ''}` };
}

const dayNo = (key) => Math.round(Date.parse(key) / 864e5);
export const cleanCodes = (list) => (Array.isArray(list) ? [...new Set(list)].filter((c) => typeof c === 'string' && Object.hasOwn(TIPS, c)).slice(0, 20) : []);

/** Today's topic from the phone's list: the next one every day, and another wording each time round. */
export function tipOf(codes, key, en) {
  const list = cleanCodes(codes);
  if (!list.length) return null;
  const n = dayNo(key), code = list[n % list.length], t = TIPS[code], v = en ? t.en : t.ru;
  return { code, go: t.go, body: v[Math.floor(n / list.length) % v.length] };
}
/** Whole days since the app was last opened. */
export const quietDays = (prefs, key) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(prefs.seen || '') ? prefs.seen : prefs.nudge?.d;
  return d ? Math.max(0, dayNo(key) - dayNo(d)) : 0;
};
/** How often: 'all' (every prayer), 'day' (one message a day), 'fri' (Fridays only). */
export const freqOf = (prefs) => (prefs.freq === 'day' || prefs.freq === 'fri' ? prefs.freq : 'all');
