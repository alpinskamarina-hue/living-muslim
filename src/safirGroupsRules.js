// «Группы» у Сафира (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз): the rules, shared by the
// server (api/_safir_groups.js) and the screen (src/components/SafirGroups.tsx). Pure, no network.
//   - what we advertise: every service of the store (src/svcStore.ts META; tests/unit-safir-groups.mjs and
//     scripts/landing.mjs stop when the lists, the kinds or PAY_ON drift apart);
//   - where the next post may go: the pause of a group, no product twice within 3 months, the first two posts of a group
//     only about free services, Russia on pause. The yes of the admin is not needed (Ильгиз 22.12.2026: many groups let
//     anybody post); only when he chose to ask do we wait for the answer;
//   - links: ?src=<label of the group>, counted by public/hit.js → visits.utm.
export const SITE_URL = 'https://living-muslim.app';
export const DAY = 86400000;
/** The same switch as PAY_ON of src/svcStore.ts: false = everything is free now, and the post says so (no prices). */
export const GRP_PAY_ON = false;
/**
 * Russia (Ильгиз 23.12.2026, instead of the pause of 22.12): we write only in Facebook, only about free services and as a calm story
 * without calls and prices, because an advertisement in Facebook is forbidden there, also a free one. Telegram groups are only collected.
 */
export const onPause = (g) => g.country === 'RU' && g.plat === 'tg';
/** The readers are (or may be) in Russia: the calm post. Russian without a country too, until he says «Можно писать» himself. */
export const calmFor = (g) => g.country === 'RU' || (g.plat !== 'tg' && g.lang === 'ru' && !g.country && g.ru_ok !== true);
export const CFG_DEF = { pause: 14, again: 90, day_max: 3, free_first: 2, cc: ['NL', 'DE', 'GB', 'CA', 'KZ'] };

// id = the id of the store. path = its own page ('' = no page of its own: the page of all services).
// lang: the languages of a post it fits. scr = the group of the screens library («📱 Экраны»), en = there is an English
// screen in public/safir-screens/en. who, where = for the table; facts = all the model may say about it.
export const PRODUCTS = [
  { id: 'prayer', ic: '🕌', n: 'Время намаза', en: 'Prayer times', kind: 'free', path: '/prayer', scr: 'prayer', shot: 1, who: 'всем, особенно после переезда', where: 'любая страна и город', facts: 'Prayer times for your place: allow location or type your city; choose your madhhab for Asr; correct the minutes to match your own mosque; adhan with a choice of muezzin. Opens without an account.' },
  { id: 'halal', ic: '🥫', n: 'Халяль-сканер', en: 'Halal scanner', kind: 'free', path: '/halal', scr: 'halal', shot: 1, who: 'кто покупает в обычном магазине', where: 'Европа, Канада, США', facts: 'Point the camera at a barcode in the shop (or type the digits): it shows the ingredients that are haram or doubtful. A shared base of checked products. It helps to read the label, it is not a halal certificate. Opens without an account.' },
  { id: 'new', ic: '🌱', n: 'Новый путь', en: 'New path', kind: 'free', path: '/new', scr: 'new', shot: 1, who: 'кто недавно принял ислам', where: 'группы новых мусульман, все страны', facts: '40 days for those who recently came to Islam: a prayer teacher with the poses, short suras step by step, a quiet mode for those whose family does not know yet.' },
  { id: 'quran', ic: '📖', n: 'Коран', en: 'Quran', kind: 'free', path: '/quran', scr: 'quran', shot: 1, who: 'всем', where: 'все страны', facts: 'Read and listen to the Quran: Arabic text, transliteration and translation of the meanings; 240 reciters, a sura can be saved to listen offline; a bookmark where you stopped.' },
  { id: 'azkar', ic: '📿', n: 'Азкары', en: 'Azkar', kind: 'free', path: '/azkar', scr: 'azkar', shot: 1, who: 'всем', where: 'все страны', facts: 'Morning and evening adhkar with a counter: it picks morning or evening by itself; Arabic, transliteration and translation; counts the repeats and the days in a row.' },
  { id: 'jobs', ic: '💼', n: 'Работа', en: 'Jobs', kind: 'free', path: '/jobs', scr: '', who: 'тем, кто ищет работу или заказы', where: 'удалённо все страны; на месте Нидерланды, Германия, Великобритания, Швеция и Норвегия', facts: 'vacancies and freelance orders from nine open platforms, from plumber and driver to designer; alcohol, gambling, interest and scams are hidden with the reason; what the ad says about prayer and hours; a pasted vacancy is checked; help with a letter and a CV; the search is free, no sign-in' },
  { id: 'business', ic: '⚖️', n: 'Исламский бизнес', en: 'Islamic business', kind: 'free', path: '/business', scr: '', who: 'предпринимателям', where: 'все страны', facts: '20 situations of a person who trades (a loan, an investor, instalments, a partner, hiring, shares, insurance): what is allowed, what is not, the ayah or hadith with its grade, both opinions where scholars differ; a check of a deal in 5 questions, zakat on a business, 4 drafts of contracts. A reference, not a fatwa. A paid service, open to all for now while it is being developed. No price is named, no consultants yet.' },
  { id: 'tibb', ic: '🍯', n: 'Медицина Пророка ﷺ', en: 'Prophetic medicine', kind: 'free', path: '/tibb', scr: '', who: 'мамам и семьям', where: 'все страны', facts: '20 everyday situations at home (a child with a fever, cough, sleep, sadness): when to see a doctor first, a hadith with its source and grade, simple steps at home and duas; 10 remedies of the sunnah with who must not take them. A reference, not a diagnosis. Opens without an account.' },
  { id: 'dua', ic: '🤲', n: 'Дуа', en: 'Dua', kind: 'free', path: '/dua', scr: '', who: 'всем', where: 'все страны', facts: '90 duas for every occasion, each with its source: home, food, sleep, the road, illness, Ramadan. Arabic, transliteration and translation; a search by words such as «before eating» or «anxiety». Opens without an account.' },
  { id: 'ramadan', ic: '🌙', n: 'Рамадан', en: 'Ramadan', kind: 'free', path: '/ramadan', scr: 'ramadan', shot: 1, who: 'всем', where: 'все страны, до конца месяца', facts: 'For Ramadan: a countdown to iftar for your city, a plan to finish the Quran in the month, a record of the fasts and of the days to make up later.' },
  { id: 'mosques', ic: '🕍', n: 'Мечети рядом', en: 'Mosques nearby', kind: 'free', path: '/mosques', scr: 'qibla', who: 'приезжим и путешественникам', where: 'Европа, Канада', facts: 'The nearest mosques on a map, with the rating and opening hours where known, and the way there in one tap.' },
  { id: 'qibla', ic: '🧭', n: 'Кибла', en: 'Qibla', kind: 'free', path: '/qibla', scr: 'qibla', shot: 1, who: 'всем, в дороге и на работе', where: 'все страны', facts: 'The direction of the Kaaba anywhere: a compass by the phone and a map with a line to Mecca.' },
  { id: 'khutba', ic: '🎙', n: 'Перевод хутбы', en: 'Khutba translation', kind: 'free', path: '/khutba', scr: 'khutba', shot: 1, who: 'кто не понимает арабский или турецкий', where: 'Европа: мечети с чужим языком', facts: 'Live translation of the khutba in the mosque: open it, put the phone near, the text goes in your language in real time. From Arabic and Turkish. A summary after the prayer. A machine translation: it can make mistakes.' },
  { id: 'zakat', ic: '⚖️', n: 'Закят', en: 'Zakat', kind: 'free', path: '/zakat', scr: 'zakat', shot: 1, who: 'работающим и бизнесу', where: 'все страны', facts: 'Count your zakat in a minute: the nisab by gold and silver of today; the sums never leave your phone.' },
  { id: 'videos', ic: '🎓', n: 'Курсы', en: 'Courses', kind: 'free', path: '/courses', scr: 'courses', who: 'кто хочет учиться понемногу', where: 'все страны', facts: 'Short video courses with a task and a certificate: 5–7 lessons of 5–7 minutes. Courses about the faith are free, skills cost 1 euro.' },
  { id: 'basket', ic: '🛒', n: 'Корзина', en: 'Basket', kind: 'free', path: '/basket', scr: 'basket', shot: 1, who: 'семьям', where: 'все страны', facts: 'A shopping list with a budget: see what the till will say before you pay, take a photo of a price tag or a receipt, share one list with the family.' },
  { id: 'tests', ic: '✅', n: 'Тесты', en: 'Tests', kind: 'free', path: '/test/salah', scr: '', who: 'всем', where: 'живые чаты', facts: 'A short quiz about prayer and the Quran, a few minutes, with the result at once. There are two more: what is harder for me, and am I ready for Umrah.' },
  { id: 'sadaqa', ic: '💚', n: 'Садака', en: 'Sadaqa', kind: 'free', path: '/app/?go=sadaqa', scr: 'sadaqa', who: 'всем', where: 'все страны', facts: 'A private calendar of good deeds: a little sadaqa every day; nobody sees it.' },
  { id: 'safar', ic: '✈️', n: 'Сафар', en: 'Safar', kind: 'free', path: '/app/?go=safar', scr: 'safar', who: 'путешественникам', where: 'группы о поездках', facts: 'For a trip: shortened and combined prayers for any city of the world, the qibla, the dua of a traveller.' },
  { id: 'tasbih', ic: '🟢', n: 'Тасбих', en: 'Tasbih', kind: 'free', path: '/app/?go=tasbih', scr: '', who: 'всем', where: 'все страны', facts: 'A tasbih on the phone: 33, 33, 34 after the prayer, tap anywhere, it vibrates at 33, 66 and 100.' },
  { id: 'quit', ic: '🚭', n: 'Хочу оставить', en: 'Quit a habit', kind: 'free', path: '/app/?go=quit', scr: '', who: 'кто бросает вредную привычку', where: 'тема личная, осторожно', facts: 'Leave a bad habit quietly: a counter of clean days that only you see.' },
  { id: 'focus', ic: '⏱', n: 'Фокус-таймер', en: 'Focus timer', kind: 'free', path: '/app/?go=focus', scr: '', who: 'студентам и айтишникам', where: 'учебные и рабочие группы', facts: 'A timer for any task: 10–60 minutes or your own time.' },
  { id: 'arabic', ic: '🔤', n: 'Арабский', en: 'Arabic', kind: 'premium', path: '/arabic', scr: 'arabic', shot: 1, who: 'кто хочет читать Коран', where: 'русскоязычные и англоязычные', facts: 'Learn Arabic to read the Quran and understand the prayer: a beginner course (A1) by days, 10 minutes a day; a speaker’s voice and a recording of your own; cards with words of the Quran and the prayer.' },
  { id: 'english', ic: '💬', n: 'Английский', en: 'English', kind: 'premium', path: '/english', scr: 'english', shot: 0, lang: ['ru'], who: 'русскоязычным за границей, айтишникам', where: 'русскоязычные группы', facts: 'Spoken English for Russian speakers in 30 days: 30 situations from life; say it aloud and the phone hears you; talk to an AI partner.' },
  { id: 'umrah', ic: '🕋', n: 'Умра', en: 'Umrah', kind: 'premium', path: '/umrah', scr: 'umrah', shot: 1, who: 'кто собирается в поездку', where: 'все страны', facts: 'The whole way of the Umrah: the preparation with dates before the trip, the group, documents and guides, the rites with counters on the spot. The rites and the counters are always free; what is paid is the Umrah Pass.' },
  { id: 'nikah', ic: '💍', n: 'Никах', en: 'Nikah', kind: 'free', path: '/nikah', scr: 'nikah', shot: 1, off: true, who: 'кто ищет брак через вали', where: 'где админ разрешает знакомства', facts: 'Acquaintance for marriage the halal way: a profile in 5 steps, a wali chosen by the sister, meeting through people you trust.' },
  { id: 'food', ic: '🥗', n: 'Питание', en: 'Food', kind: 'premium', path: '/food', scr: 'food', shot: 1, who: 'кто следит за питанием', where: 'сёстры, спорт, здоровье', facts: 'A personal food plan: what to eat now by the time of the prayers, a week of halal meals for your budget, a photo of the plate counts the calories.' },
  { id: 'workout', ic: '💪', n: 'Тренировки', en: 'Workouts', kind: 'premium', path: '/workout', scr: 'workout', shot: 1, who: 'братьям и сёстрам дома', where: 'спорт, здоровье', facts: 'Workouts at home around the prayers: your own plan, a voice in the timer, pictures of the right form, plus sleep and water.' },
  { id: 'books', ic: '📚', n: 'Книги с ИИ', en: 'Books with AI', kind: 'premium', path: '/books', scr: 'books', shot: 1, who: 'читающим, студентам', where: 'учебные группы', facts: 'Your own books in a comfortable reader; the AI retells a chapter, gives the main points and schemes; cards to remember.' },
  { id: 'mentor', ic: '🧑‍🏫', n: 'Наставник', en: 'Mentor', kind: 'premium', path: '', scr: '', off: true, who: 'кому нужен личный план', where: 'после первых отзывов', facts: 'A personal AI mentor: sets a goal, gives tasks for the day and asks in the evening how it went.' },
];
export const productOf = (id) => PRODUCTS.find((p) => p.id === id) || null;
export const isFree = (id) => productOf(id)?.kind === 'free';
/** Do we advertise it: his switch, else the default. */
export const adOn = (cfg, id) => { const s = cfg?.svc || {}; return id in s ? s[id] !== false : !productOf(id)?.off; };

// ---------- countries: the search words in both languages ----------
// [code, name, «в …», English, cities ru, cities en]
export const COUNTRIES = [
  ['NL', 'Нидерланды', 'в Нидерландах', 'Netherlands', ['Амстердам', 'Роттердам'], ['Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht']],
  ['DE', 'Германия', 'в Германии', 'Germany', ['Берлин', 'Гамбург', 'Мюнхен'], ['Berlin', 'Munich', 'Frankfurt', 'Hamburg']],
  ['GB', 'Великобритания', 'в Великобритании', 'UK', ['Лондон'], ['London', 'Birmingham', 'Manchester', 'Leeds']],
  ['CA', 'Канада', 'в Канаде', 'Canada', ['Торонто', 'Монреаль'], ['Toronto', 'Calgary', 'Ottawa', 'Vancouver']],
  ['KZ', 'Казахстан', 'в Казахстане', 'Kazakhstan', ['Алматы', 'Астана', 'Шымкент'], ['Almaty', 'Astana']],
  ['BE', 'Бельгия', 'в Бельгии', 'Belgium', ['Брюссель', 'Антверпен'], ['Brussels', 'Antwerp']],
  ['FR', 'Франция', 'во Франции', 'France', ['Париж', 'Страсбург', 'Ницца'], ['Paris', 'Lyon']],
  ['AT', 'Австрия', 'в Австрии', 'Austria', ['Вена'], ['Vienna']],
  ['CH', 'Швейцария', 'в Швейцарии', 'Switzerland', ['Цюрих', 'Женева'], ['Zurich', 'Geneva']],
  ['SE', 'Швеция', 'в Швеции', 'Sweden', ['Стокгольм'], ['Stockholm', 'Malmo']],
  ['NO', 'Норвегия', 'в Норвегии', 'Norway', ['Осло'], ['Oslo']],
  ['DK', 'Дания', 'в Дании', 'Denmark', ['Копенгаген'], ['Copenhagen']],
  ['FI', 'Финляндия', 'в Финляндии', 'Finland', ['Хельсинки'], ['Helsinki']],
  ['PL', 'Польша', 'в Польше', 'Poland', ['Варшава', 'Краков'], ['Warsaw', 'Krakow']],
  ['CZ', 'Чехия', 'в Чехии', 'Czechia', ['Прага'], ['Prague']],
  ['BG', 'Болгария', 'в Болгарии', 'Bulgaria', ['София', 'Варна'], ['Sofia']],
  ['ES', 'Испания', 'в Испании', 'Spain', ['Барселона', 'Аликанте'], ['Barcelona', 'Madrid']],
  ['IT', 'Италия', 'в Италии', 'Italy', ['Милан', 'Рим'], ['Milan', 'Rome']],
  ['IE', 'Ирландия', 'в Ирландии', 'Ireland', ['Дублин'], ['Dublin']],
  ['US', 'США', 'в США', 'USA', ['Нью-Йорк', 'Чикаго', 'Майами'], ['New York', 'Chicago', 'Houston', 'Dallas']],
  ['AU', 'Австралия', 'в Австралии', 'Australia', ['Сидней', 'Мельбурн'], ['Sydney', 'Melbourne']],
  ['TR', 'Турция', 'в Турции', 'Turkey', ['Стамбул', 'Анталья', 'Аланья'], ['Istanbul', 'Antalya']],
  ['AE', 'ОАЭ', 'в Эмиратах', 'UAE', ['Дубай', 'Шарджа'], ['Dubai', 'Abu Dhabi']],
  ['SA', 'Саудовская Аравия', 'в Саудовской Аравии', 'Saudi Arabia', ['Медина', 'Мекка'], ['Madinah', 'Jeddah', 'Riyadh']],
  ['EG', 'Египет', 'в Египте', 'Egypt', ['Каир', 'Хургада'], ['Cairo']],
  ['MY', 'Малайзия', 'в Малайзии', 'Malaysia', ['Куала-Лумпур'], ['Kuala Lumpur']],
  ['UZ', 'Узбекистан', 'в Узбекистане', 'Uzbekistan', ['Ташкент', 'Самарканд'], ['Tashkent']],
  ['KG', 'Кыргызстан', 'в Кыргызстане', 'Kyrgyzstan', ['Бишкек', 'Ош'], ['Bishkek']],
  ['TJ', 'Таджикистан', 'в Таджикистане', 'Tajikistan', ['Душанбе'], ['Dushanbe']],
  ['AZ', 'Азербайджан', 'в Азербайджане', 'Azerbaijan', ['Баку'], ['Baku']],
  ['GE', 'Грузия', 'в Грузии', 'Georgia', ['Тбилиси', 'Батуми'], ['Tbilisi']],
  ['RU', 'Россия', 'в России', 'Russia', ['Москва', 'Казань'], []],
];
// Countries where Muslims write in their own language and read Russian (Ильгиз 23.12.2026: «столько групп есть в Казахстане,
// в Кыргызстане, в Узбекистане»): such groups fit, our post there is in Russian. They are found only by words of that language:
// «мусульмане в Кыргызстане» brings news, «Ислам дини мусулмандар» brings the groups. Checked on the live search.
export const LOCAL = {
  KZ: ['Ислам діні мұсылмандар', 'Мұсылман күнделігі намаз', 'уағыздар ханафи иман', 'қажылық умра Қазақстан', 'Құран хадис қазақша', 'мұсылман апа-сіңлілер', 'дұға намаз үйрену', 'жұма мүбәрәк бауырлар'],
  KG: ['Ислам дини Кыргызстан мусулмандар', 'намаз ислам Бишкек', 'намаз үйрөнүү кыргызча', 'мусулмандар биримдиги', 'Кыргызстан аалымдары баян', 'дуба намаз ыймандуулук', 'Куран хадис кыргызча', 'ажылык умра Кыргызстан'],
  UZ: ['Ислом дини мусулмонлар', 'Қуръон ва хадис', 'муслима опа-сингиллар', 'намоз дуо ўзбекча', 'Islom dini musulmonlar guruhi', 'умра ҳаж Ўзбекистон', 'жума муборак азизлар', 'Muslim va Muslimalar'],
  TJ: ['дини ислом мусулмонони Тоҷикистон', 'намоз дуо тоҷикӣ', 'Қуръон ҳадис тоҷикӣ', 'мусулмонон Душанбе'],
};
// Russia: only Facebook and only by what people talk about. «Мусульмане в России» brings news and politics,
// «Коран и Сунна на русском» brings the groups. Checked on the live search 23.12.2026.
export const RU_WORDS = ['Коран и Сунна на русском', 'ислам напоминание хадис на русском', 'мусульманки сёстры в исламе', 'татары мусульмане дин намаз', 'джума мубарак дуа на русском ислам', 'семья в исламе', 'аяты Корана хадисы Пророка', 'как читать намаз вопросы мусульман', 'моя религия ислам', 'поездка в умру и хадж', 'ислам в Татарстане', 'мусульмане Дагестан ислам', 'мусульмане Башкортостан Уфа', 'приняла ислам истории сестёр', 'халяль рецепты мусульманки', 'мусульмане Москва джамаат', 'изучаем арабский язык Коран', 'дуа зикр азкары на русском'];
export const countryOf = (cc) => COUNTRIES.find((c) => c[0] === cc) || null;
export const flagOf = (cc) => (/^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : '🌍');
export const countryName = (cc) => {
  if (!cc) return 'Без страны';
  const c = countryOf(cc);
  if (c) return c[1];
  try { return new Intl.DisplayNames(['ru'], { type: 'region' }).of(cc) || cc; } catch { return cc; }
};

// ---------- addresses ----------
const TG_NOT = new Set(['s', 'share', 'joinchat', 'addstickers', 'addemoji', 'proxy', 'socks', 'iv', 'c', 'login', 'setlanguage', 'addlist', 'boost', 'invoice', 'telegram', 'durov', 'm', 'a', 'k']);
const FB_NOT = new Set(['feed', 'discover', 'joins', 'create', 'search', 'browse', 'categories']);
/** Any address of a group (or of a post in it) → {plat, k: the key, url: the clean address}, or null. */
export function parseGroup(raw) {
  let s = String(raw || '').trim();
  if (/^@[a-z0-9_]{4,32}$/i.test(s)) s = `https://t.me/${s.slice(1)}`;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u; try { u = new URL(s); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const seg = u.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  if (/(^|\.)(facebook|fb)\.com$/.test(host)) {
    if (seg[0] !== 'groups' || !seg[1] || FB_NOT.has(seg[1].toLowerCase()) || !/^[A-Za-z0-9._-]{2,80}$/.test(seg[1])) return null;
    return { plat: 'fb', k: `fb:${seg[1].toLowerCase()}`, url: `https://www.facebook.com/groups/${seg[1]}` };
  }
  if (host === 't.me' || host === 'telegram.me') {
    if (seg[0] === 's' && seg[1]) seg.shift();
    if (seg[0] === 'joinchat' && seg[1]) seg.splice(0, 2, `+${seg[1]}`);
    const n = seg[0] || '';
    if (/^\+[A-Za-z0-9_-]{8,40}$/.test(n)) return { plat: 'tg', k: `tg:${n}`, url: `https://t.me/${n}` };
    if (TG_NOT.has(n.toLowerCase()) || /bot$/i.test(n) || !/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(n)) return null;
    return { plat: 'tg', k: `tg:${n.toLowerCase()}`, url: `https://t.me/${n}` };
  }
  return null;
}

const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const STOP = new Set(['the', 'in', 'of', 'and', 'for', 'a', 'v', 'i', 'na', 'group', 'gruppa', 'chat', 'public', 'official']);
/**
 * The mark in the links of a group: «fb-expat-muslims-nl». Always with a hyphen after the network, so it is never
 * taken for a code of Башир (^b[a-z0-9]{5,8}$) or a post of Сафир (s<id>).
 */
export function labelOf(g, taken = []) {
  const w = String(g.name || '').toLowerCase().replace(/[а-яё]/g, (c) => TR[c] ?? '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((x) => x && !STOP.has(x));
  const cc = String(g.country || '').toLowerCase();
  let core = w.slice(0, 3).join('-').slice(0, 26).replace(/-+$/, '');
  if (!core) core = String(g.k || '').replace(/^\w+:/, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'group';
  const base = `${g.plat === 'tg' ? 'tg' : 'fb'}-${core}${cc && !core.split('-').includes(cc) ? `-${cc}` : ''}`;
  const set = new Set(taken);
  let l = base;
  for (let i = 2; set.has(l); i++) l = `${base}-${i}`;
  return l;
}

/** The address in a post: the page of the service in the language of the group, with the mark. */
export function linkOf(svc, lang, label) {
  const p = productOf(svc);
  const path = p?.path || '/services';
  // no page of its own: it opens in the app itself (App.tsx, ?go=…); /services is not counted in the visits
  if (path.startsWith('/app/')) return `${SITE_URL}${path}${lang === 'en' ? '&lang=en' : ''}&src=${label}`;
  return `${SITE_URL}${lang === 'en' ? '/en' : ''}${path}?src=${label}`;
}
const eurRu = (n) => `${String(n).replace('.', ',')} €`;
/** What the post must say about the price ('' for a free one). pr = the row of src/storePrices.json. */
export function priceLine(svc, lang, pr, payOn = GRP_PAY_ON) {
  const p = productOf(svc);
  if (!p || p.kind === 'free') return '';
  if (!pr) return '';
  const en = lang === 'en';
  const v = pr.once ?? pr.m;
  const per = pr.once ? (en ? 'once' : 'один раз') : (en ? 'a month' : 'в месяц');
  const cost = en ? `€${v} ${per}` : `${eurRu(v)} ${per}`;
  if (payOn) return en ? `It costs ${cost}.` : `Стоит ${cost}.`;
  // 26.12.2026 (Ильгиз): no prices while everything is free
  return en ? 'It is free now.' : 'Сейчас бесплатно.';
}

// ---------- the ready posts (Ильгиз 26.12.2026: «пост один раз можно написать и его там сохранить») ----------
// One text of a service for all groups: Russian, Russian for Russia (calm), English. Kept in safir_grp_cfg.st, a key of its own
// for every text ('tpl:quran:ru' → {t, ru, at}), so two texts written at once never lose each other and no SQL is needed.
export const TPL_VARS = ['ru', 'calm', 'en'];
/** Which of the texts a group gets. */
export const tplVar = (g) => (calmFor(g) ? (g.lang === 'en' ? 'encalm' : 'calm') : g.lang === 'en' ? 'en' : 'ru');
/** During Ramadan its post is another one than before it. */
export const tplKey = (svc, v, now = Date.now()) => `tpl:${svc}${svc === 'ramadan' && hijriMonth(now) === 9 ? '-now' : ''}:${v}`;
/** Does a text of this kind exist at all: Russia only about free services, English lessons only for Russian speakers. */
export const tplMay = (svc, v) => {
  const p = productOf(svc), lang = v.startsWith('en') ? 'en' : 'ru';
  return Boolean(p) && !(p.lang && !p.lang.includes(lang)) && !(v.endsWith('calm') && p.kind !== 'free');
};
/** The words, the price and the link of one group (or of the list of ready posts: label «groups»). */
export const joinPost = (words, svc, { lang, calm, label }, pr) => [words, priceLine(svc, lang, pr), `${calm ? '' : '👉 '}${linkOf(svc, lang, label).replace('https://', '')}`].filter(Boolean).join('\n\n');

// ---------- where the next post may go ----------
const T = (x) => (x ? Date.parse(x) : 0);
export const dayKey = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date(t));
const cfgOf = (cfg) => ({ ...CFG_DEF, ...(cfg || {}) });
export const donePosts = (posts, gid) => posts.filter((p) => p.gid === gid && p.status === 'done' && p.done_at).sort((a, b) => T(b.done_at) - T(a.done_at));

/** May we prepare posts for this group at all → '' or the reason. */
export function groupStop(g) {
  if (!g || g.status === 'no') return 'gone';
  if (onPause(g)) return 'ru';
  if (g.ads === 'no') return 'ads_no';
  if (g.ads === 'wait') return 'ads'; // he asked the admin himself and waits
  // Russian without a country: many readers may be in Russia; for Telegram Ильгиз says yes himself, once
  if (g.lang === 'ru' && !g.country && g.ru_ok === false) return 'ru_no';
  if (g.lang === 'ru' && !g.country && g.plat === 'tg' && g.ru_ok !== true) return 'ru_ask';
  return '';
}
/** When the pause of the group ends (ms); 0 = now. */
export function nextAt(g, posts, cfg) {
  const last = donePosts(posts, g.id)[0];
  return last ? T(last.done_at) + cfgOf(cfg).pause * DAY : 0;
}
/** The season of a product: Ramadan from the beginning of Rajab, two months before (Ильгиз 23.12.2026), to the end of the month. */
export function inSeason(svc, now = Date.now()) {
  if (svc !== 'ramadan') return true;
  const m = hijriMonth(now);
  return !m || (m >= 7 && m <= 9);
}
/** The month of the Hijri calendar, 0 = not known. */
function hijriMonth(t) {
  try {
    const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { month: 'numeric' }).formatToParts(new Date(t));
    return Number(p.find((x) => x.type === 'month')?.value) || 0;
  } catch { return 0; }
}
/** The first day of the coming Ramadan (2027-02-08), '' when it is already here or far. */
export function ramadanFrom(now = Date.now()) {
  if (hijriMonth(now) === 9) return '';
  for (let i = 1; i < 100; i++) if (hijriMonth(now + i * DAY) === 9) return new Date(now + i * DAY).toISOString().slice(0, 10);
  return '';
}
/**
 * May this product be the next post of this group → '' or the reason:
 * nofit (not for them), paid (Russia: only free ones), again (was here within 3 months), free (a new group: free services first), off (his switch), season.
 */
export function pairStop(g, svc, posts, cfg, now = Date.now()) {
  const c = cfgOf(cfg), p = productOf(svc);
  if (!p) return 'off';
  if (p.lang && !p.lang.includes(g.lang)) return 'nofit';
  if (p.kind !== 'free' && (g.fit?.no || []).includes(svc)) return 'nofit';
  if (p.kind !== 'free' && calmFor(g)) return 'paid';
  const done = donePosts(posts, g.id);
  if (done.some((x) => x.svc === svc && now - T(x.done_at) < c.again * DAY)) return 'again';
  if (p.kind !== 'free' && done.length < c.free_first) return 'free';
  if (!adOn(c, svc)) return 'off';
  if (!inSeason(svc, now)) return 'season';
  if ((g.fit?.no || []).includes(svc)) return 'nofit'; // last: a free one he may still choose himself
  return '';
}
/** The products that may go next, the best first: what fits the group, what brings people, not what others get today. */
export function rankFor(g, posts, cfg, { now = Date.now(), busy = [], clicks = {} } = {}) {
  const best = g.fit?.best || [];
  const done = donePosts(posts, g.id);
  const max = Math.max(1, ...Object.values(clicks));
  return PRODUCTS.map((p, i) => ({ p, i })).filter(({ p }) => !pairStop(g, p.id, posts, cfg, now)).map(({ p, i }) => {
    let s = 40 - i;
    const b = best.indexOf(p.id);
    if (b >= 0) s += 60 - b * 8;
    if (p.id === 'ramadan') s += 45; // in season it is what everybody looks for
    s += ((clicks[p.id] || 0) / max) * 15;
    if (busy.includes(p.id)) s -= 50; // the same service in several groups on one day looks like spam
    if (done.some((x) => x.svc === p.id)) s -= 25; // was here long ago: something new first
    return { id: p.id, s };
  }).sort((a, b) => b.s - a.s).map((x) => x.id);
}
/** The groups that may get a post now, those that waited longest first. */
export function groupsDue(groups, posts, cfg, now = Date.now()) {
  const open = new Set(posts.filter((p) => p.status === 'draft').map((p) => p.gid));
  const endOfDay = Date.parse(`${dayKey(now)}T23:59:59Z`);
  return groups.filter((g) => !groupStop(g) && !open.has(g.id) && nextAt(g, posts, cfg) <= endOfDay)
    .sort((a, b) => nextAt(a, posts, cfg) - nextAt(b, posts, cfg) || (b.rank || 0) - (a.rank || 0) || a.id - b.id);
}
/** How many more posts may be prepared for today. */
export function roomToday(posts, cfg, now = Date.now()) {
  const today = dayKey(now);
  const n = posts.filter((p) => (p.status === 'draft' && (p.day || '') <= today) || (p.status === 'done' && dayKey(p.done_at) === today)).length;
  return Math.max(0, cfgOf(cfg).day_max - n);
}

/** Al-Huda TV is never named in a Russian text (Ильгиз 22.12.2026: it is banned in Russia). */
export const HUDA = /(al|аль|ал|эль)[\s\u2010-\u2015-]*(huda|hudaa|худа|хъуда)(?![а-яёa-z])/i;
