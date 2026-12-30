// «Сервисы» как магазин мини-приложений (mockup approved by Ильгиз 13.12.2026).
// Worship and everyday help are free forever; useful extras (languages, nikah, AI books, sport, food) are
// paid one by one, each with 3 free days first, then a choice of plan. Umrah stays as it is: Umrah Pass €10 once.
// Prices approved by Ильгиз 13.12.2026 (the same table: api/_crypto.js STORE, supabase/store-pay.sql _lm_store_eur).
// 13.12.2026 (Ильгиз): PAY_ON=false again — everything is free while we gather the first subscribers.
// 26.12.2026 (Ильгиз): and no prices are shown anywhere, only «Сейчас бесплатно, платные функции появятся позже» (FreeNow.tsx).
// The prices stay in storePrices.json for that day; he switches it on with a word. ?store=pay on a device shows the paid flow
// for testing (the owner too: his own phone looks like everybody's).
import { _t } from './i18n';
import { meRpc } from './cloud';
import { trackOnce } from './usage';
// Prices live in one file (13.12.2026); the landing reads the same file at build.
import PR from './storePrices.json';
import { founderPro } from './founders';

/** Kill switch: true = premium services lock after their 3 free days. false until Ильгиз says «включай». */
export const PAY_ON = false;
/** Shown instead of a price, while PAY_ON is off. */
export const FREE_NOW = () => _t("Сейчас бесплатно");
export const PAID_LATER = () => _t("Платные функции появятся позже, когда мы улучшим сервис. Предупредим заранее.");
export const LATER_PAID = () => _t("Платный сервис. Пока бесплатно, потому что идёт развитие.");
export const TRIAL_DAYS = 3;

/** m: a month, y: a year, q: 3 months at once (Никах), once: a one-off (Umrah Pass). */
export type Price = { m?: number; y?: number; q?: number; once?: number };
export type Meta = {
  /** free forever, or premium (paid one by one) */
  kind: 'free' | 'premium';
  pitch: () => string;
  inside: () => string[];
  /** extra search words */
  tags: string;
  price?: Price;
  /** Umrah: its own Umrah Pass inside, never gated here. */
  own?: boolean;
  /** A paid service that is open to all while it is being developed (28.12.2026, Ильгиз): says so instead of «Бесплатно навсегда». */
  later?: boolean;
  /** «Детские игры» sell themselves on their own page (KidsGames.tsx), once gamesPay() is on. */
  paid?: boolean;
};

/** «Всё включено»: every premium service. Family: the same for up to 5 people. */
export const ALL_IN: Price = PR.all;
export const FAMILY: Price = PR.family;
export const FAMILY_N = PR.familyN;
/** «Наставник» is not part of «Всё включено»: alone €9.99, or together with it for €16.99 (svc 'allm'). */
export const MENTOR_ALL: Price = PR.allm;

export const META: Record<string, Meta> = {
  prayer: { kind: 'free', tags: 'намаз азан время prayer adhan salah', pitch: () => _t("Пять намазов на сегодня для твоего города"), inside: () => [_t("Время намазов по твоему месту"), _t("Азан с выбором чтеца"), _t("Мазхаб и поправка под свою мечеть")] },
  qibla: { kind: 'free', tags: 'кибла компас кааба qibla compass kaaba', pitch: () => _t("Направление на Каабу где угодно"), inside: () => [_t("Компас по телефону"), _t("Карта с линией на Мекку")] },
  mosques: { kind: 'free', tags: 'мечеть карта рядом mosque map', pitch: () => _t("Ближайшие мечети на карте"), inside: () => [_t("Карта, рейтинг, часы работы"), _t("Маршрут в один тап")] },
  azkar: { kind: 'free', tags: 'азкары зикр утро вечер azkar dhikr morning evening', pitch: () => _t("Утренние и вечерние азкары со счётчиком"), inside: () => [_t("Сам выбирает утро или вечер"), _t("Арабский, транскрипция и перевод"), _t("Счётчик повторов и серия дней")] },
  jobs: { kind: 'free', tags: 'работа вакансии фриланс подработка сантехник электрик строитель сварщик водитель повар уборка склад няня швея резюме письмо собеседование удалёнка заработок jobs work vacancy freelance remote plumber electrician builder welder driver cook cleaner warehouse nanny cv resume letter interview', pitch: () => _t("Вакансии и фриланс без харама и обмана"), inside: () => [_t("Подборка под тебя, а не тысяча объявлений"), _t("Работа руками и удалённо, фриланс из любой страны"), _t("Помощь с письмом, резюме и разговором")] },
  business: { kind: 'free', later: true, tags: 'исламский бизнес халяль сделка торговля кредит процент риба рассрочка партнёр инвестор мудараба закят с бизнеса договор акции крипта страхование лизинг дропшиппинг консультант business halal deal trade loan interest riba instalments partner investor mudaraba zakat contract shares crypto insurance leasing', pitch: () => _t("Что делать, если сделка вызывает вопрос"), inside: () => [_t("Ответ на один экран: что можно, чего нельзя, как сделать"), _t("Проверка сделки за 5 вопросов"), _t("Закят с бизнеса и черновики договоров")] },
  tibb: { kind: 'free', tags: 'медицина пророка тибб сунна лечение болезнь болит ребёнок температура жар кашель живот голова сглаз мёд черный тмин хиджама тальбина врач здоровье medicine sunnah tibb ill sick child fever cough stomach headache honey black seed hijama evil eye', pitch: () => _t("Что делать, если дома кто-то заболел"), inside: () => [_t("Ответ на один экран: сунна, что сделать дома, дуа"), _t("Когда ждать нельзя и пора к врачу"), _t("Аптечка сунны: мёд, чёрный тмин, тальбина")] },
  dua: { kind: 'free', tags: 'дуа мольба молитва крепость мусульманина dua supplication hisn', pitch: () => _t("90 дуа на каждый случай, с источником"), inside: () => [_t("Арабский, транскрипция и перевод"), _t("Разделы: дом, еда, сон, дорога, болезнь, Рамадан"), _t("Поиск по словам: «перед едой», «тревога»")] },
  tasbih: { kind: 'free', tags: 'тасбих чётки зикр tasbih beads', pitch: () => _t("33 · 33 · 34 после намаза"), inside: () => [_t("Нажимай в любом месте круга"), _t("Вибрация на 33, 66 и 100")] },
  sira: { kind: 'free', tags: 'сира пророк мухаммад хиджра история мекка медина карта sira seerah prophet hijra', pitch: () => _t("Жизнь Пророка ﷺ, рассказанная на живой карте"), inside: () => [_t("Серии по 4–9 минут: голос и 3D-карта"), _t("Источники, аят и вопросы после каждой серии"), _t("Людей не изображаем, только свет пути")] },
  // 27.12.2026 (Ильгиз): by subscription later, the mosque free; 29.12.2026: free for everybody until he switches the payment on (src/kidsGames.ts).
  games: { kind: 'premium', own: true, paid: true, price: PR.games, tags: 'дети детские игры игра ребёнок город света мечеть kids children games play mosque', pitch: () => _t("Ребёнок зажигает свет и строит город"), inside: () => [_t("Мечеть, сад, мост, рынок и целый квартал"), _t("Буквы, доли, счёт и добрые дела"), _t("Без рекламы, чата и ссылок"), _t("Игра сохраняется на всех твоих устройствах")] },
  quran: { kind: 'free', tags: 'коран сура аят чтец quran surah ayah reciter', pitch: () => _t("Читать и слушать, 240 чтецов"), inside: () => [_t("Текст, транскрипция и перевод смыслов"), _t("240 чтецов, можно скачать без интернета"), _t("Закладка и цели по сурам")] },
  zakat: { kind: 'free', tags: 'закят калькулятор zakat calculator', pitch: () => _t("Посчитать закят за минуту"), inside: () => [_t("Нисаб по золоту и серебру"), _t("Суммы видишь только ты")] },
  ramadan: { kind: 'free', tags: 'рамадан пост ифтар сухур ramadan fast iftar', pitch: () => _t("Пост, ифтар, хатм и последние ночи"), inside: () => [_t("Обратный отсчёт до ифтара"), _t("План хатма Корана"), _t("Учёт постов и долга")] },
  new: { kind: 'free', tags: 'новый путь шахада новичок new muslim', pitch: () => _t("40 дней для тех, кто недавно принял ислам"), inside: () => [_t("Учитель намаза с позами"), _t("Короткие суры по шагам"), _t("Тихий режим")] },
  sadaqa: { kind: 'free', tags: 'садака милостыня добро sadaqa charity', pitch: () => _t("Каждый день понемногу, в тайне"), inside: () => [_t("Календарь благих дел"), _t("Куда отдать"), _t("Садака за кого-то")] },
  tests: { kind: 'free', tags: 'тест проверка test quiz', pitch: () => _t("Три коротких теста о себе"), inside: () => [_t("Что мне даётся труднее"), _t("Готовность к умре"), _t("Намаз и Коран")] },
  halal: { kind: 'free', tags: 'халяль штрихкод сканер состав halal barcode scan', pitch: () => _t("Штрихкод в магазине: есть ли запрещённое"), inside: () => [_t("Сканер штрихкода"), _t("Общая база проверенных товаров")] },
  basket: { kind: 'free', tags: 'корзина покупки магазин бюджет basket shopping', pitch: () => _t("Покупки с бюджетом и общим списком"), inside: () => [_t("Сколько выйдет на кассе"), _t("Фото ценника и чека"), _t("Общий список для семьи")] },
  safar: { kind: 'free', tags: 'сафар поездка путешествие travel trip', pitch: () => _t("Поездка: сокращённые намазы, кибла, дуа"), inside: () => [_t("Любой город мира"), _t("Сокращение и объединение намазов"), _t("Дуа путника")] },
  quit: { kind: 'free', tags: 'оставить вредная привычка quit habit', pitch: () => _t("Оставить вредную привычку, тайно"), inside: () => [_t("Счётчик чистых дней"), _t("Видно только тебе")] },
  focus: { kind: 'free', tags: 'фокус таймер помидор focus timer', pitch: () => _t("Засечь время на любое дело"), inside: () => [_t("10–60 минут или своё"), _t("Отметка привычки в конце")] },
  // ---- premium: 3 days free, then a plan ----
  mentor: { kind: 'premium', price: PR.mentor, tags: 'наставник план коуч помощник ии репетитор тренер учитель mentor coach tutor trainer plan ai', pitch: () => _t("Один помощник для всех твоих целей"), inside: () => [_t("Ведёт до четырёх сервисов сразу: умра, Коран, языки, книги, тренировки, питание и другие"), _t("Ставит дела по намазам и пишет первым"), _t("Открывает нужное место и сам ставит галочку, когда дело сделано"), _t("Одна фраза «заболел» или «уехал» перестраивает весь план"), _t("Доводит до результата: ставит цель, даёт задание на каждый день, проверяет и разбирает неделю"), _t("Заменяет репетитора по арабскому и английскому, учителя Корана, тренера по фитнесу и наставника по питанию и сну"), _t("Пишет первым утром, вечером спрашивает, как прошло, и не даёт бросить"), _t("Помнит тебя и подстраивает план, если что-то не получается"), _t("Репетитор приходит раз в неделю, Наставник рядом каждый день"), _t("Про здоровье даёт общие советы и не заменяет врача")] },
  arabic: { kind: 'premium', price: PR.arabic, tags: 'арабский язык курс alphabet arabic language', pitch: () => _t("Читать Коран и понимать намаз"), inside: () => [_t("Курс A1 по дням, 10 минут в день"), _t("Голос диктора и запись своего голоса"), _t("Карточки слов из Корана и намаза")] },
  english: { kind: 'premium', price: PR.english, tags: 'английский язык курс english language разговор speaking', pitch: () => _t("Заговорить за 30 дней"), inside: () => [_t("30 ситуаций из жизни, разговор с ИИ-собеседником"), _t("«Скажи это по-английски»: телефон слышит тебя"), _t("Ситуация недели и 3 фразы на повтор")] },
  umrah: { kind: 'premium', own: true, price: PR.umrah, tags: 'умра хадж мекка umrah hajj mecca pass', pitch: () => _t("Весь путь умры: подготовка, группа, гиды"), inside: () => [_t("Путь со сроками до поездки"), _t("Группа, документы и гиды"), _t("Обряды со счётчиком на месте")] },
  // 26.12.2026 (Ильгиз): Никах is free for now, no price anywhere; paid functions come later (PR.nikah is kept for that day).
  // 28.12.2026 (Ильгиз): and it says openly that it is a paid service, free only while it is being developed.
  nikah: { kind: 'free', later: true, tags: 'никах брак жена муж вали nikah marriage', pitch: () => _t("Анкета, вали и свои круги"), inside: () => [_t("Анкета в 5 шагов"), _t("Вали по выбору сестры"), _t("Знакомство через своих людей")] },
  books: { kind: 'premium', price: PR.books, tags: 'книги пересказ ии читалка books ai', pitch: () => _t("Свои книги и пересказ глав ИИ"), inside: () => [_t("Удобная читалка"), _t("Пересказ глав, главное, схемы"), _t("Карточки для запоминания")] },
  workout: { kind: 'premium', price: PR.workout, tags: 'тренировки спорт здоровье сон вода workout sport health', pitch: () => _t("Тренировки, сон и вода"), inside: () => [_t("Свои тренировки и серия"), _t("Голос в таймере"), _t("Как правильно: живое фото")] },
  food: { kind: 'premium', price: PR.food, tags: 'питание еда калории фото план меню food calories plan', pitch: () => _t("Личный план питания"), inside: () => [_t("Что есть сейчас, по времени намаза"), _t("План недели из халяль-блюд под режим и бюджет"), _t("Фото тарелки, штрихкод, голос"), _t("Вес, тренд и прогноз"), _t("Сунна, посты и дуа бесплатно")] },
  // 13.12 Ильгиз: «Курсы» в Сервисы. Сам сервис бесплатный: курсы о вере бесплатно, навыки по €1 из кошелька курса.
  videos: { kind: 'free', tags: 'курсы видео уроки обучение бизнес развитие courses video lessons', pitch: () => _t("Короткие видеокурсы с заданием и сертификатом"), inside: () => [_t("Свои курсы Living Muslim: 5–7 уроков по 5–7 минут"), _t("Вера и навыки, сейчас всё бесплатно"), _t("Задание, 3 вопроса и сертификат")] },
  // 13.12 Ильгиз: перевод хутбы — это исламское, бесплатно.
  khutba: { kind: 'free', tags: 'хутба перевод мечеть пятница khutba translation friday', pitch: () => _t("Живой перевод хутбы в мечети"), inside: () => [_t("Текст на твоём языке в реальном времени"), _t("Арабский и турецкий"), _t("Итог хутбы после намаза")] },
};

/** The five shelves of «Сервисы» (28.12.2026, mockup services-reviews): every service stands on exactly one (tests/unit-svc-cats.mjs).
 *  `top`: the four seen on the main screen, the rest behind «Все N ›». */
export interface Cat { id: string; title: () => string; tone: string; ids: string[]; top: string[]; /** all of it about worship */ free?: boolean }
export const CATS: Cat[] = [
  { id: 'pray', title: () => _t("Намаз и Коран"), tone: 'em', free: true, ids: ['prayer', 'quran', 'azkar', 'dua', 'qibla', 'mosques', 'tasbih', 'khutba'], top: ['quran', 'qibla', 'azkar', 'mosques'] },
  { id: 'ramadan', title: () => _t("Рамадан, умра и садака"), tone: 'cu', ids: ['ramadan', 'umrah', 'sadaqa', 'zakat', 'safar'], top: ['ramadan', 'umrah', 'sadaqa', 'zakat'] },
  { id: 'study', title: () => _t("Учёба и работа"), tone: 'bl', ids: ['jobs', 'arabic', 'english', 'videos', 'books', 'mentor', 'business', 'new', 'tests', 'sira'], top: ['jobs', 'arabic', 'english', 'videos'] },
  { id: 'family', title: () => _t("Семья и дом"), tone: 'pl', ids: ['nikah', 'basket', 'halal', 'games'], top: ['nikah', 'basket', 'halal', 'games'] },
  { id: 'health', title: () => _t("Здоровье и привычки"), tone: 'em', ids: ['tibb', 'food', 'workout', 'quit', 'focus'], top: ['tibb', 'food', 'workout', 'quit'] },
];
export const catOf = (id: string) => CATS.find((c) => c.ids.includes(id));

/** «Выбор Living Muslim»: one service a week, in turn. */
export const PICKS: { id: string; title: () => string; sub: () => string }[] = [
  { id: 'azkar', title: () => _t("Азкары после Фаджра"), sub: () => _t("Пять минут утром, со счётчиком") },
  { id: 'arabic', title: () => _t("Арабский за 10 минут в день"), sub: () => _t("Начни понимать слова своего намаза") },
  { id: 'dua', title: () => _t("Дуа на каждый случай"), sub: () => _t("Перед дорогой, едой и сном, с источником") },
  { id: 'halal', title: () => _t("Проверь состав в магазине"), sub: () => _t("Наведи камеру на штрихкод") },
  { id: 'sadaqa', title: () => _t("Садака каждый день"), sub: () => _t("Маленькое благо, о котором знаешь только ты") },
  { id: 'food', title: () => _t("План питания на неделю"), sub: () => _t("Халяль-блюда под твой режим") },
  { id: 'books', title: () => _t("Книга с пересказом глав"), sub: () => _t("Прочитай главное и запомни по карточкам") },
  { id: 'tests', title: () => _t("Узнай, что даётся труднее"), sub: () => _t("Короткий тест о себе") },
];
export function pickOfWeek(has: (id: string) => boolean, now = Date.now()) {
  const l = PICKS.filter((p) => has(p.id));
  return l.length ? l[Math.floor((now / 864e5 + 3) / 7) % l.length] : undefined; // the week turns on Monday
}

// ---- local state of the store (on the device; payments will move to the server when they exist) ----
const K_TRIAL = 'lm.store.trial';
const K_OWN = 'lm.store.own';
const K_PAY = 'lm.store.pay';
/** What the server says I paid for (lm_store_mine): {svc: until ISO}. */
const K_SRV = 'lm.store.srv';
const rd = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };

// ?store=pay (or ?store=off) on any page turns the paid flow on/off on this device, for testing before launch.
try {
  const m = /[?&]store=(pay|off)\b/.exec(location.search);
  if (m) { if (m[1] === 'pay') localStorage.setItem(K_PAY, '1'); else localStorage.removeItem(K_PAY); }
} catch { /* */ }

/** Paid flow visible: switched on for everyone, or on this device for testing (?store=pay). */
export function payMode(): boolean {
  if (PAY_ON) return true;
  try { return localStorage.getItem(K_PAY) === '1'; } catch { return false; }
}

export const isPremium = (id: string) => META[id]?.kind === 'premium';
const DAY = 864e5;
export function trialStart(id: string): number | undefined { return rd<Record<string, number>>(K_TRIAL, {})[id]; }
export function startTrial(id: string) { const t = rd<Record<string, number>>(K_TRIAL, {}); if (!t[id]) { t[id] = Date.now(); wr(K_TRIAL, t); } }
/** Whole free days left (3 → 0); undefined = trial not started. */
export function trialLeft(id: string): number | undefined {
  const t = trialStart(id);
  if (!t) return undefined;
  return Math.max(0, TRIAL_DAYS - Math.floor((Date.now() - t) / DAY));
}
/** Until when a paid service is open (server grants; 'all' and 'family' open every premium service). */
export function paidUntil(id: string): number | undefined {
  const g = rd<Record<string, string>>(K_SRV, {});
  const keys = id === 'mentor' ? ['mentor', 'allm'] : [id, 'all', 'family', 'allm'];
  let t = Math.max(...keys.map((k) => (g[k] ? Date.parse(g[k]) : 0)));
  // 13.12.2026: the Founders Circle gives «Всё включено» (was Pro) for the level's time: every premium service except Mentor.
  if (id !== 'mentor') { const fp = founderPro(); if (fp.on) t = Math.max(t, fp.forever ? 8.64e15 : fp.until!.getTime()); }
  return t > Date.now() ? t : undefined;
}
export function owned(id: string): boolean { const o = rd<string[]>(K_OWN, []); return o.includes(id) || (id !== 'mentor' && o.includes('all')) || paidUntil(id) !== undefined; }
/** Asks the server what I paid for (after a payment and when «Сервисы» opens). */
export async function storeSync(): Promise<void> {
  try { const g = await meRpc<Record<string, string> | null>('lm_store_mine'); if (g) { wr(K_SRV, g); Object.keys(g).forEach((k) => trackOnce('store', `paid_${k}`)); } } catch { /* not signed in, or store-pay.sql not run yet */ }
}

export type Access = 'free' | 'open' | 'trial-new' | 'trial' | 'locked';
/** What happens when the person opens the service. */
export function access(id: string): Access {
  const m = META[id];
  if (!m || m.kind === 'free') return 'free';
  if (m.own || !payMode() || owned(id)) return 'open';
  const l = trialLeft(id);
  if (l === undefined) return 'trial-new';
  return l > 0 ? 'trial' : 'locked';
}

export const eur = (n: number) => `€${Number.isInteger(n) ? n : n.toFixed(2)}`;
/** «€2 / мес», «€10 разово». */
export function priceLabel(p?: Price): string {
  if (!p) return '';
  if (p.once) return `${eur(p.once)} ${_t("разово")}`;
  return `${eur(p.m ?? 0)} ${_t("/ мес")}`;
}
