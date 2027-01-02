import { _t } from './i18n';
export type Anchor = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type Sphere = 'faith' | 'body' | 'food' | 'mind' | 'biz' | 'family';
export type Mark = 'done' | 'min' | 'later';
export type PrayerMark = 'ontime' | 'late';
export type HabitStatus = 'active' | 'queued' | 'archived';

export interface Habit {
  id: string;
  action: string;
  min: string;
  anchor: Anchor;
  sphere: Sphere;
  status: HabitStatus;
  /** Formed habits (21 days at 80%) stay on screen but free a slot in the limit of 5. */
  formed?: boolean;
  createdAt: string; // YYYY-MM-DD
  /** Hijri year: a habit taken on only for that Ramadan. */
  ramadan?: number;
  /** Rested after a return («С возвращением»): archived for now, comes back one by one. */
  rest?: boolean;
  /** «Смысл аята» habits: the ayah being studied now (src/meaning.ts). order: the prayer order (al-Fatiha, then short surahs). n: ayahs understood. */
  study?: { s: number; a: number; order: boolean; n?: number };
}

export type MethodId =
  | 'MuslimWorldLeague'
  | 'MoonsightingCommittee'
  | 'NorthAmerica'
  | 'Egyptian'
  | 'Karachi'
  | 'UmmAlQura'
  | 'Dubai'
  | 'Turkey';

export interface Settings {
  place: string;
  /** Habit ids not shown in «Путь» of my profile. */
  pathHide?: string[];
  lat: number;
  lng: number;
  method: MethodId;
  madhab: 'shafi' | 'hanafi';
  name: string;
  /** Minutes added to each calculated prayer time, to match the local mosque. */
  offsets?: Partial<Record<Anchor, number>>;
  /** prayer = dark from Maghrib to Fajr (the default when missing); auto = like the phone. */
  theme?: 'prayer' | 'auto' | 'light' | 'dark';
  /** Text size: 1 normal, 1.1 large, 1.2 larger. */
  textScale?: number;
  reminders?: ReminderPrefs;
  /** Who I am, for Arabic and Russian word forms: brother or sister. */
  me?: 'm' | 'f';
  /** Islamic phrases and reminders: normal, calm (default), or phrases only. */
  words?: 'normal' | 'calm' | 'phrases';
  /** Follow the phone's location for prayer times (quiet check on open, only if already allowed); default on. */
  autoPlace?: boolean;
  /** How the home city was set: 'ip' = guessed from the internet (rough), 'phone' = the phone's location, 'me' = chosen or confirmed by hand.
   *  Missing = never set (a new person still on the built-in default). */
  placeBy?: 'ip' | 'phone' | 'me';
  /** Rain on Today and the dua for the weather; default on. */
  rainDua?: boolean;
  /** Interface language. For now only Ramadan and its reminders speak English. */
  lang?: 'ru' | 'en';
  /** Night colours in Ramadan; default on. */
  ramadanTheme?: boolean;
  /** «Где ты сейчас на своём пути?»: new to Islam, praying and want consistency, coming back to prayer. */
  path?: 'new' | 'steady' | 'back';
  /** Quiet mode: notifications without religious words («Время для себя»). */
  quiet?: boolean;
  /** Adhan: reciter, Fajr reciter, what plays at each prayer, volume. */
  adhan?: AdhanPrefs;
  /** The assistant's name the person chose; empty means «Помощник». */
  aiName?: string;
  /** The assistant's look: an ornament badge or the person's own photo (kept on the device). */
  aiStyle?: import('./aiLook').AiStyle;
  /** The chat's light: a running gold ring (default), a soft aurora, or night with zellige stars. */
  aiGlow?: 'ring' | 'aurora' | 'night';
  /** 3D finish of the assistant's picture: gold medal (default), pearl, halo, glass, night star. */
  aiFinish?: import('./aiLook').AiFinish;
  /** «Память помощника»: false = do not remember between conversations. */
  aiMemory?: boolean;
  /** «Полный доступ к данным»: the assistant may read the whole history of every section (read_data). Missing = on. */
  aiData?: boolean;
  /** «Советовать по тому, что я ищу» (src/seekHelp.ts): the assistant sees «Что я сейчас ищу». Missing = on. */
  aiSeek?: boolean;
  /** Badge colour key from AI_COLORS. */
  aiColor?: string;
  /** How it speaks: «ты» or «вы», short or detailed, soft / warm / to the point. */
  aiYou?: 'ty' | 'vy';
  aiLen?: 'short' | 'long';
  aiTone?: 'soft' | 'warm' | 'direct';
  /** The round button at the bottom right; on unless switched off. */
  aiFab?: boolean;
}

export type AdhanMode = 'full' | 'short' | 'off';
export interface AdhanPrefs {
  /** Plays at the start of each prayer while the app is open. */
  on: boolean;
  reciter: string;
  /** Reciter for Fajr; '' = the same as the others. */
  fajr: string;
  /** Missing means a full adhan. */
  mode: Partial<Record<Anchor, AdhanMode>>;
  /** 0..1 */
  vol: number;
}

export interface ReminderPrefs {
  on: boolean;
  prayers: Anchor[];
  /** Minutes before the prayer time; 0 = at the time. */
  before: number;
  /** Evening muhasabah reminder, "HH:MM" or '' for off. */
  muhasaba: string;
  /** Ramadan reminders; missing means the defaults (RPUSH_DEFAULT). */
  ramadan?: RamadanPush;
  /** New messages in circle chats; missing means on. */
  chat?: boolean;
  /** Habit nudges 25 minutes after a prayer, at most 3 a day; missing means on. */
  habits?: boolean;
  /** Morning and evening adhkar, 25 minutes after Fajr and Asr (29.12.2026). Missing means off: who turned the reminders on before was not told about it. */
  azkar?: boolean;
  /** «New course» notices; missing means on. */
  courses?: boolean;
  /** Sadaqa reminder: Friday morning (default), every morning or off. */
  sadaqa?: 'fri' | 'day' | 'off';
  /** How often (25.12.2026): every prayer (missing), one message a day, or Fridays only. */
  freq?: 'all' | 'day' | 'fri';
  /** Once a day the assistant writes about the rest of the app (src/tips.ts); missing means on. */
  tips?: boolean;
  /** Day 2 and day 7 without opening the app; missing means on. */
  back?: boolean;
  /** «Польза в пятницу»; missing means on. */
  friday?: boolean;
  /** When the person turned the notifications on (the consent, ISO time). */
  since?: string;
}

export interface RamadanPush {
  /** Minutes before Fajr to wake for suhoor; 0 = off. */
  suhoor: number;
  /** Minutes before Maghrib; -1 = off, 0 = at the time. */
  iftar: number;
  tarawih: boolean;
  /** Odd nights of the last ten and the first night of Ramadan. */
  nights: boolean;
  /** Zakat al-fitr a few days before Eid. */
  fitr: boolean;
}

export interface AppState {
  version: 1;
  habits: Habit[];
  /** log[date][habitId] = mark */
  log: Record<string, Record<string, Mark>>;
  hard: Record<string, Anchor[]>;
  notes: Record<string, string>;
  /** prayers[date][anchor] = whether the prayer was prayed on time or late */
  prayers: Record<string, Partial<Record<Anchor, PrayerMark>>>;
  settings: Settings;
  videos?: import('./videos').VideoState;
  /** Study circle plans finished and confirmed (badges in the profile). */
  studyDone?: { k: string; t: string; d: string; ic?: string }[];
  /** Practice ids pinned to the top of Practice (up to 4). */
  practiceFav?: string[];
  /** Sunnah prayers: sunnah[date] = ids from SUNNAH (sunnah.ts) prayed that day. */
  sunnah?: Record<string, string[]>;
  /** «Что отмечать» in «Сунна-намазы»; missing keys use the defaults in sunnah.ts. */
  sunnahSet?: import('./sunnah').SunnahPrefs;
  /** «Сунна-намазы» was added once to a custom «Мои практики». */
  sunnahFav?: boolean;
  /** «Мои сервисы» in «Развитие» (13.12.2026): services added from the «Сервисы» store, in order. */
  devSvc?: string[];
  /** The old «Мои практики» were moved once into devSvc (practices that became store services). */
  devSvcMig?: boolean;
  /** «Наставник» (13.12.2026, src/mentor.ts): the plan it leads, what it remembers. */
  mentor?: MentorState;
  /** started[day] = keys of today's practice items the person already started (h:<habitId>, g:<goalId>). */
  started?: Record<string, string[]>;
  /** How far each habit is told to the common counters (src/habitHits.ts): «id:day it began» → an index of HW_WEEKS. */
  hw?: Record<string, number>;
  /** Morning (m) and evening (e) adhkar: the days they were read; short = the short set; tr = show transliteration. */
  azkar?: { m: string[]; e: string[]; short?: boolean; tr?: boolean };
  /** «Хочу оставить»: bad habits the person is leaving (private, device only). */
  quits?: import('./quit').Quit[];
  /** «Моя мечеть», jamaat times, the Today card switch, Friday sunnah ticks. Position and search results stay on the phone. */
  mosque?: import('./mosques').MosqueSettings;
  /** «Смысл аята»: what the person wrote they understood, by «surah:ayah». */
  ayahNotes?: Record<string, string>;
  quran?: { surah: number; ayah: number; translation: boolean; size: number; lang?: 'ru' | 'en' | 'tr'; /** Reading in Russian or Latin letters under the Arabic; missing means on. */ tr?: boolean; /** Listening: reciter id (src/quranAudio.ts), favourite reciters, speed. */ reciter?: string; fav?: string[]; rate?: number; /** The chosen MP3Quran reciter, kept so it works without loading their list. */ mq?: import('./quranAudio').Reciter };
  langs?: LangState;
  /** from: the day the learner started at (first-run level question, 05.12.2026); days before it are open. */
  course?: { learned: string[]; done: number[]; day: number; rec?: Record<number, string>; from?: number };
  /** «Разговор» of the English mini-app (13.12.2026): talks with the AI partner, the weekly situations, «Скажи это по-английски». */
  talkEn?: TalkState;
  /** Arabic A1 course: the same shape as the English one. */
  courseAr?: { learned: string[]; done: number[]; day: number; rec?: Record<number, string>; tr?: boolean; from?: number };
  books?: BookMeta[];
  summaryRead?: string[];
  /** AI retellings of book chapters this month («2026-12»), for the monthly limit. */
  bookAiMonth?: { m: string; n: number };
  booksApp?: BooksAppState;
  summaryNotes?: { key: string; date: string; text: string }[];
  health?: HealthState;
  trip?: Trip | null;
  umrah?: UmrahState;
  goals?: Goal[];
  food?: FoodState;
  sadaqa?: SadaqaState;
  basket?: BasketState;
  ramadan?: RamadanState;
  goalReview?: string; // day of the last weekly review
  pastTrips?: PastTrip[];
  /** Socks for wiping (masah): when put on after wudu and when wudu first broke after that, ms. */
  masah?: Masah | null;
  /** The «С возвращением» card after a trip ends, until closed. */
  tripBack?: PastTrip | null;
  family?: FamilyState;
  /** «Новый путь» for those who have just accepted Islam. */
  newpath?: import('./newpath').NewPathState;
  /** «Тесты» in Practice: past runs per test (answers stay on the phone). */
  tests?: import('./selftest').TestsState;
  /** «Мои идеи»: ideas and notes the person (or the assistant for them) wrote down. */
  ideas?: Idea[];
  /** Reminders the assistant (or the person) set: a push at `at` (ms), shown in Мои идеи. */
  pings?: Ping[];
  /** «Перевод хутбы»: languages, text size and saved sermons. */
  khutba?: import('./khutba').KhutbaState;
  /** «Планы»: things to do on a day, between the prayers. */
  plans?: import('./plans').Plan[];
  plansSet?: import('./plans').PlansSettings;
  /** Last day the app was opened (for «С возвращением»). */
  seen?: string;
  /** The last return after a gap: answer, rested habits, when to offer the next one back. */
  back?: import('./comeback').BackState;
  /** «Для сестёр»: days without prayer, kept on this phone only. */
  sis?: import('./sisters').SisState;
}

export interface Idea { id: string; at: number; text: string }

export interface KidTask { id: string; t: string; icon: string }
export interface Kid {
  id: string;
  name: string;
  age: number;
  color: string;
  tasks: KidTask[];
  log: Record<string, string[]>; // day -> task ids done
  created: string;
  /** Ramadan for children: day -> fast (full or until midday) and the good deed of the day. */
  ramadan?: Record<string, { fast?: 'full' | 'half'; deed?: boolean }>;
}
export interface FamilyState {
  kids: Kid[];
  together: Record<string, Anchor[]>; // day -> prayers prayed together at home
  promise?: { text: string; days: number } | null;
  on?: boolean; // owner turned the circle into a family circle
}

/** A chapter of a book on the shelf: its title and first page in the reader (text books: also its first character). */
export interface BookChapter { t: string; p: number; s?: number }
/** What the AI wrote about one chapter («С пересказом ИИ»). */
export interface BookDiagram {
  title: string; kind: 'flow' | 'compare';
  levels?: { t: string; n?: string }[][];
  cols?: string[]; rows?: { label: string; cells: string[] }[];
}
export interface ChapterAi {
  retell: string; main: string; points: string[]; quotes: { t: string; p?: number }[]; at: string; cut?: boolean;
  /** Flashcards to review the chapter. */
  cards?: { q: string; a: string }[];
  /** Technical and business books: one diagram of the chapter. */
  diagram?: BookDiagram;
}
export type BookGenre = 'self' | 'tech' | 'biz' | 'fiction' | 'islam';

export interface BookMeta {
  id: string;
  title: string;
  /** epub: kept on the phone as its plain text, read like a txt. */
  kind: 'pdf' | 'txt' | 'epub';
  pages: number;
  page: number;
  addedAt: string;
  notes?: { date: string; page: number; text: string }[];
  /** Bookmarked pages in the reader. */
  marks?: number[];
  /** «Обычная» (read as is, the default) or «С пересказом ИИ». */
  mode?: 'plain' | 'ai';
  genre?: BookGenre;
  chapters?: BookChapter[];
  /** chapter index → its retelling. */
  ai?: Record<string, ChapterAi>;
  /** Chapters marked «Прочитал главу». */
  read?: number[];
  /** The «Прочитать книгу» goal (by chapters) made for this book. */
  goalId?: string;
  /** Flashcard review: «chapter:card» → box (0…5) and the day it is due again. */
  cardsDue?: Record<string, { box: number; due: string }>;
  /** From «Библиотека Living Muslim» (Кутуби): author, theme and «для кого», for search and the shelves (09.12.2026). */
  author?: string;
  topic?: string;
  aud?: string[];
  libId?: number;
  /** «Карта книги» and «Книга за 10 минут» (the Books mini-app, 13.12.2026). */
  map?: { diagram?: BookDiagram; brief: string; at: string };
  /** After a chapter: 3 questions and one step to apply, by chapter index. done = answered. */
  quiz?: Record<string, BookQuiz>;
  /** Cards the person made from a selected passage («В карточки»). */
  myCards?: { q: string; a: string; page: number }[];
  /** The day the whole book was finished. */
  doneAt?: string;
}
export interface BookQuiz { qs: { q: string; opts: string[]; ok: number }[]; apply?: string; done?: boolean; score?: number }
/** The Books mini-app (Сегодня · Полка · Память · Спросить). */
export interface BooksAppState {
  on: boolean;
  mins: number;
  genres: string[];
  /** Days with reading done, for the streak. */
  days: string[];
  /** The book of today's reading. */
  cur?: string;
  /** Today's 4 steps: вспомнить → читать → вопросы → карточки. */
  step?: { d: string; n: number };
  /** The «12 книг в год» goal. */
  yearGoalId?: string;
}

export const ANCHORS: Anchor[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const ANCHOR_LABEL: Record<Anchor, { ru: string; after: string; ar: string }> = {
  fajr: { ru: _t("Фаджр"), after: _t("После Фаджра"), ar: 'الفجر' },
  dhuhr: { ru: _t("Зухр"), after: _t("После Зухра"), ar: 'الظهر' },
  asr: { ru: _t("Аср"), after: _t("После Асра"), ar: 'العصر' },
  maghrib: { ru: _t("Магриб"), after: _t("После Магриба"), ar: 'المغرب' },
  isha: { ru: _t("Иша"), after: _t("После Иша"), ar: 'العشاء' },
};

export const SPHERES: { id: Sphere; ru: string }[] = [
  { id: 'faith', ru: _t("Вера") },
  { id: 'body', ru: _t("Тело") },
  { id: 'food', ru: _t("Еда") },
  { id: 'mind', ru: _t("Знания") },
  { id: 'biz', ru: _t("Бизнес") },
  { id: 'family', ru: _t("Семья") },
];

export const sphereName = (s: Sphere) => SPHERES.find((x) => x.id === s)?.ru ?? '';

export interface Card {
  id: string;
  front: string;
  back: string;
  box: number; // Leitner box 0..5
  due: string; // YYYY-MM-DD
  tr?: string; // pronunciation (IPA) found for a word the person added
  /** Course lesson the phrase came from (0-based day), so the word list can say «день 6». */
  day?: number;
  /** Where the word came from: q = tapped in the Quran tab of the Arabic app, s = the words of the prayer. */
  src?: 'q' | 's' | 't';
}

export interface TalkLog { d: string; sit: number; n: number; ok?: number; exam?: number }
export interface TalkState {
  who?: 'adam' | 'sara';
  /** What the person needs English for (start screen): work, travel, study, mosque, kids. */
  goals?: string[];
  log: TalkLog[];
  /** Weekly situations passed: week → the day, what the person managed, phrases to repeat. */
  exam?: Record<number, { d: string; did: string; tips: string[] }>;
  /** «Скажи это по-английски»: day → phrases said well. */
  say?: Record<string, number>;
}

export interface LangState {
  current: string; // language id
  decks: Record<string, Card[]>;
  /** A lesson was finished in earnest (3 minutes or more), for the hours in «Мои часы». */
  real?: boolean;
  /** Languages the learner answered «с какого места» for (05.12.2026): language → start day. */
  lvl?: Record<string, number>;
  /** Days with a finished lesson, per language: the streak on the language screen. */
  days?: Record<string, string[]>;
  /** Minutes a day the learner chose (Arabic mini-app, 13.12.2026): 5 · 10 · 15 · 30 · 45. */
  mins?: Record<string, number>;
}

export interface SleepLog { bed: string; wake: string; q: 1 | 2 | 3 }
export interface HealthState {
  sleepHours: number;
  wakeBefore: number; // minutes before Fajr
  sleep: Record<string, SleepLog>; // keyed by the morning's day
  waterGoal: number;
  water: Record<string, number>;
  fasts: Record<string, true>;
  /** Per day: timer ids ('morning', 'back|7' with real minutes) and own entries ('own:gym|60|3', see health.ts parseW). */
  workouts: Record<string, string[]>;
  /** Workout settings: days a week (2–5), timer sound, voice language, reminder after a prayer. */
  wgoal?: number;
  wsound?: 'voice' | 'beep' | 'off';
  wvoice?: 'ru' | 'en';
  wrem?: 'none' | 'fajr' | 'asr' | 'isha';
  /** «Тренировки» as a mini-app «Личный тренер» (13.12.2026): the goal, the week plan, how it went, the Friday review. */
  coach?: CoachState;
}

export type CoachGoal = 'lose' | 'strength' | 'back' | 'endure' | 'soft';
export type CoachPlace = 'home' | 'gym' | 'out';
export type CoachWhen = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
/** One day of the week plan. w: a timer workout (wid from WORKOUTS, rounds to fit the minutes); own: the gym or outside
 * (todo lines, «Сделал ✓» logs it); rest: a day off (note: steps, a walk). */
export interface CoachDay { d: string; kind: 'w' | 'own' | 'rest'; title: string; wid?: string; rounds?: number; type?: string; todo?: string[]; min: number; when?: CoachWhen; note?: string; light?: boolean }
export interface CoachWeek { from: string; goal: string; days: CoachDay[]; at: number; ai?: boolean }
/** How a workout went: 1 easy, 2 fine, 3 hard, 4 it hurt. */
export interface CoachRate { r: 1 | 2 | 3 | 4; w: string }
export interface CoachReview { week: string; title?: string; text: string; fix: string; ok?: boolean; at: number }
export interface CoachState {
  started?: string;
  goal?: CoachGoal;
  place?: CoachPlace;
  min?: number;
  days?: number;
  when?: CoachWhen;
  limits?: string[];
  /** −2…+3: seconds added to each exercise (×5), moved by «как прошло». */
  load?: number;
  week?: CoachWeek;
  rates?: Record<string, CoachRate>;
  /** The day the body is tired: the plan gives a light day. */
  tired?: string;
  review?: CoachReview;
  fixes?: string[];
  /** Records: test id → day → value (push-ups in a row, plank seconds, squats in a minute). */
  recs?: Record<string, Record<string, number>>;
}

export interface Trip {
  place: string;
  lat: number;
  lng: number;
  from: string; // departure day
  to: string; // return day
  stayDays: number; // planned days at the destination
  paused: string[]; // habit ids on pause during the trip
  checklist: string[]; // ticked items: 'c0'.. for built-in ones (older copies hold the text), own items by text
  /** Own checklist items. */
  extra?: string[];
  /** The road: how and when. depTime "HH:MM" on `from`, by the phone's clock; dur in minutes. */
  mode?: 'plane' | 'train' | 'car';
  depTime?: string;
  dur?: number;
  /** Day I told the circle I am on the road. */
  told?: string;
  /** Circle dua requests I made dua for on this trip (asker ids). */
  duas?: string[];
  /** No return date: 'unknown' (may leave any day) or 'long' (moving, study, work). `to` is then OPEN_TO. */
  open?: 'unknown' | 'long';
  /** Day the person decided to stay: from then on not a traveller. */
  settled?: string;
  /** Plan ids added to «Планы» for departure and return. */
  planIds?: string[];
}

export interface PastTrip { from: string; to: string; open?: boolean; place?: string; prayers?: number; total?: number; duas?: number; sunnah?: boolean }
export interface Masah { worn: number; broke?: number; wipes?: number }

export interface UmrahState {
  prep: string[];
  duas: { id: string; text: string; who?: string; done?: boolean }[];
  tawaf: number;
  saee: number;
  /** My own travel days when I go without a Circle group (YYYY-MM-DD). */
  from?: string;
  to?: string;
  /** Dua requests from the Circle I have already made: `${from}:${host}:${i}`. */
  asked?: string[];
  /** Umrah video lessons already watched (video ids). */
  watched?: string[];
  vlang?: 'ru' | 'en';
  /** The flight for the miqat countdown: where from and landing time (datetime-local). */
  flight?: { dir: 'north' | 'east' | 'south' | 'medina'; land: string };
  /** When I entered ihram (ms), until I leave it. */
  ihram?: number;
  /** Savings for umrah: mine (no `for`) and gifts for a parent. Sums only, the money stays with the person. */
  /** On the ground: hotel for the lost card, walk to the mosque, group meeting point and leader. */
  site?: { city?: 'makkah' | 'madinah'; hotel?: string; hotelAr?: string; address?: string; walk?: number; meet?: string; amir?: string; amirName?: string };
  /** One habit kept for 40 days after the trip. */
  keep?: { what: string; start: string; days: string[] };
  /** Pilgrim's diary, on this device only. */
  diary?: { id: string; d: string; text: string }[];
  /** "Made at the Kaaba" notes I have already seen. */
  madeSeen?: string[];
  /** Days I did the walking norm (YYYY-MM-DD). */
  walk?: string[];
  /** Share my place with my trip group while there (this device). */
  shareLoc?: boolean;
  /** Trip pieces ready: visa, flight, hotel, esim, insure. */
  booked?: string[];
  /** My umrah documents: the files stay on this phone (IndexedDB), only this list is in the state. */
  docs?: { id: string; kind: string; name: string; type: string; size: number; added: string; until?: string }[];
  /** My plan for days on site: time (HH:MM) and what, by day (YYYY-MM-DD). */
  dayPlan?: { id: string; d: string; t: string; text: string }[];
  /** Talbiya phrases I know by heart (indexes 0..3). */
  talbiyaKnown?: number[];
  funds?: { id: string; goal: number; cur: string; by?: string; for?: string; entries: { d: string; amt: number; who?: string }[] }[];
  /** How I go: with a group, alone, with an agency, or only dreaming for now (the first question of «Моя умра»). */
  mode?: 'group' | 'solo' | 'agency' | 'dream';
  /** Where I am on the way, chosen by the person (never by the calendar): preparing, on site, back. */
  stage?: 'prep' | 'there' | 'after';
  /** The 40-day programme: the day I started preparing, the day I came back, the days the task of the day was done. */
  began?: string;
  returned?: string;
  days?: string[];
  /** The agency's name when I go with one. */
  agency?: string;
  /** The one readiness number (heart + tasks + money), kept so Goals and Practice show the same figure. */
  ready?: number;
  /** The circle where my group trip lives, so the trip is found from any circle. */
  tripAt?: { code: string; title: string };
}

export type GoalSource = 'quran' | 'pages' | 'bookch' | 'chapters' | 'course' | 'prayers' | 'fasts' | 'workouts' | 'umrah' | 'habits' | 'manual' | 'video' | 'hifz' | 'steps' | 'basket';
export interface GoalStepItem { id: string; text: string; done?: string }
/** A dated note in an open goal (Nasim, 19.11): what was done or thought, for long goals with rare steps. */
export interface GoalNote { id: string; day: string; at: number; text: string }

export interface Goal {
  id: string;
  title: string;
  source: GoalSource;
  identity: string;
  niyya: string;
  target: number;
  unit: string;
  start: number; // value when the goal was created (for counters)
  manual: number; // for source 'manual'
  due?: string;
  habitIds: string[];
  status: 'active' | 'later' | 'done';
  createdAt: string;
  snaps?: Record<string, number>; // day -> value, for the weekly review
  shared?: boolean;
  /** Circles the goal is shown in (standalone site); empty = the open one. */
  circles?: string[];
  /** video: course id; hifz: surah numbers, «67» or «112,113,114». */
  ref?: string;
  /** hifz: learned ayahs per surah. */
  hifz?: Record<string, number>;
  /** steps: a life goal (move, trip, wedding) as a list of steps; done = the day it was ticked. */
  steps?: GoalStepItem[];
  /** Goal journal, newest last. */
  notes?: GoalNote[];
  doneAt?: string;
}

export type Meal = 'b' | 'l' | 'd';
export interface FoodState {
  meals: Record<string, Partial<Record<Meal, 1 | 2 | 3>>>; // 1 light, 2 normal, 3 overate
  rules: string[]; // chosen clean-day rules
  clean: Record<string, string[]>; // day -> rules kept
  sunna: Record<string, string[]>;
  weight: Record<string, number>;
  own?: { id: string; l: string }[]; // own clean-day rules («Без хлеба на ночь»)
  goal?: number; // weight goal, kg
  /** Nutrition mode (20.11): Мера (default, no numbers) or a mode with daily targets. */
  mode?: FoodMode;
  body?: FoodBody;
  /** Daily kcal set by hand instead of the calculated one. */
  kcal?: number;
  /** What was eaten, typed in: day -> items. */
  log?: Record<string, FoodItem[]>;
  /** «Питание» as a mini-app (13.12): the week plan made by AI, its settings, the Friday review. */
  app?: FoodAppState;
}

export type PlanSlot = 'b' | 'l' | 'd' | 's';
/** One meal of the week plan: slot, name, kcal, protein, ingredients; the recipe steps come when opened. */
export interface PlanMeal { id: string; s: PlanSlot; n: string; k: number; p: number; ing: string[]; min?: number; steps?: string[]; portion?: string; ate?: boolean }
export interface PlanDay { d: string; train?: boolean; fast?: boolean; note?: string; meals: PlanMeal[] }
export interface FoodWeek { from: string; days: PlanDay[]; goal: string; shop: string[]; cost?: number; at: number }
export interface FoodReview { week: string; title?: string; text: string; fix: string; ok?: boolean; at: number }
export interface FoodAppState {
  started?: string;
  /** € a week for food, set by the person. */
  budget?: number;
  /** «Не ем»: free text given to the plan. */
  avoid?: string;
  fastPref?: 'mt' | 'white' | 'ram';
  water?: boolean;
  week?: FoodWeek;
  review?: FoodReview;
  /** Accepted fixes of past reviews, given to the next plan. */
  fixes?: string[];
  /** Waist and hips in cm by day. */
  meas?: Record<string, { waist?: number; hips?: number }>;
}

export type FoodMode = 'mera' | 'lose' | 'sport' | 'keep' | 'preg' | 'feed';
export interface FoodBody { h: number; age: number; sex: 'm' | 'f'; act: 1 | 2 | 3 | 4 }
/** One logged food: name, grams, kcal, protein, fat, carbs, meal slot. */
export interface FoodItem { id: string; n: string; g: number; k: number; p: number; f: number; c: number; m: Meal }

export interface SadaqaDay { money?: boolean; amt?: number; deed?: boolean; for?: string } // for: «за маму», on whose behalf
export interface SadaqaState {
  days: Record<string, SadaqaDay>;
  secret: boolean; // amounts hidden until tapped
  cur: string;
  ramadan: { total: number; odd2: boolean; given: number[] } | null; // given = nights (21..30) already sent
  jariya: { id: string; title: string; kind: string; forWhom?: string; date: string }[];
  zakat?: ZakatState;
  /** Circles may count «gave sadaqa this week» (a yes, never amounts). Off unless turned on. */
  circle?: boolean;
  /** Own «за кого» chips added with ＋. */
  forList?: string[];
}
export interface ZakatState {
  basis: 'gold' | 'silver';
  gold: number; // price of 1 g of gold
  silver: number; // price of 1 g of silver
  manual?: boolean; // the person typed the price; otherwise today's price is used (06.12.2026)
  items: Record<string, number>; // cash, bank, gold, silver, invest, goods, owed, debts
  paid: { date: string; amt: number }[];
}

export type FastMark = 'fast' | 'ill' | 'travel' | 'period' | 'other' | 'chronic';
export interface RamadanState {
  fasts: Record<string, FastMark>; // gregorian day -> mark
  qada: string[]; // days a missed fast was made up
  khatm: { rate: number; startDay?: number; startIdx: number; rounds: number; year: number } | null; // rate = juz per day
  nights: Record<string, string[]>; // day of the evening -> tarawih | tahajjud | itikaf
  fitr: number[]; // hijri years zakat al-fitr was given
  keep: Record<string, string>; // hijri year -> the one habit to keep
  plan?: Record<string, 'min' | 'pause'>; // habit id -> how it runs during Ramadan
  prep?: Record<string, string[]>; // hijri year -> preparation items done
  deeds?: Record<string, number[]>; // hijri year -> days of the 30-day programme whose good deed is done
  duas?: RDua[]; // personal dua list, private
  qadr?: Record<string, string[]>; // day of the evening -> night plan items done
  qadaPlan?: { perWeek: number; from: string } | null; // making up missed fasts: days per week from a date
  fidyaPrice?: number; // price of one meal for fidyah, in the sadaqa currency
  itikaf?: { year: number; from: string; end?: string } | null;
  itikafLog?: Record<string, string[]>; // day -> schedule items done
  wake?: string; // "HH:MM" when I get up for work, for the sleep plan
}
export interface RDua { id: string; t: string; at: string; ok?: string }

export interface Ping {
  id: string;
  text: string;
  /** When to remind, ms since epoch. */
  at: number;
  /** Set relative to a prayer («после Зухра»): which one, for the label. */
  prayer?: Anchor | 'jumuah';
  made: number;
}

/** «Корзина»: shopping with a budget. Kept on the phone only. */
export type BasketDeal = '2for1' | '3for2' | '2nd50' | 'pct';
export interface BasketItem {
  id: string; name: string; price: number; qty: number; deal?: BasketDeal; pct?: number; planned?: boolean; cat?: string;
  /** barcode and the halal checker's verdict, when scanned */
  code?: string; hv?: 'green' | 'red' | 'yellow' | 'clean' | 'unknown';
}
export interface BasketTrip {
  id: string; date: string; shop: string; budget: number; items: BasketItem[];
  /** Set when the trip is finished. */
  total?: number; saved?: number; sadaqa?: number; at?: number;
}
export interface BasketListItem {
  id: string; name: string; qty: number; got?: boolean;
  /** Shared list: who added it (name and user id), who bought it, when the line last changed (ms). */
  by?: string; bu?: string; gotBy?: string; at?: number;
}
export interface BasketState {
  cur: string;
  budget: number;
  shops: string[];
  dua: boolean;
  useList: boolean;
  trip: BasketTrip | null;
  history: BasketTrip[];
  list: BasketListItem[];
  /** Last price seen per product name (lower case), for list estimates. */
  prices: Record<string, number>;
  monthLimit?: number;
  /** The family list in the cloud (supabase/basket.sql) and my changes not sent yet. */
  shared?: { id: string; code: string; members: { name: string; me?: boolean }[]; at?: number };
  qPut?: string[]; qDel?: string[];
}

/** «Наставник» (src/mentor.ts). done: 1 done, 2 partly, 0 not done, missing = not told yet. */
export type MentorItem = {
  id: string; dir: string; t: string; done?: 0 | 1 | 2;
  /** Which prayer it goes after ('sleep' = before sleep), the place it opens (src/voiceSections.ts), minutes. */
  at?: string; go?: string; min?: number;
  /** The time (HH:MM) the service itself showed it done; '' = the person took that tick off, leave it. */
  auto?: string;
};
export type MentorDay = { d: string; items: MentorItem[] };
export type MentorState = {
  on: boolean;
  dirs: string[];
  /** Minutes a day. */
  min: number;
  /** When it writes first: after Fajr, at 8:00, at 13:00. */
  when: 'fajr' | 'morning' | 'day';
  /** The evening question after Isha. */
  eve: boolean;
  week: number;
  goal: string;
  days: MentorDay[];
  mem: string[];
  paused?: boolean;
  /** The answers of the acquaintance, per service: «question: answer». */
  ask?: Record<string, string[]>;
  /** «Хочу в умру в Рамадан и дочитать книгу»: what the person wrote when choosing. */
  wish?: string;
  /** What each service showed when the day began: a difference means the task was done there. */
  snap?: { d: string; v: Record<string, string> };
  /** The same at the start of the week, for «35% → 48%». */
  base?: Record<string, string>;
  /** false = no hints about other services. */
  hints?: boolean;
  /** The review of the week that just ended, shown with the next plan until accepted. */
  review?: { week: number; review: string[]; changes: string[]; done: number; total: number; next: { goal: string; days: MentorDay[]; hello: string } };
};
