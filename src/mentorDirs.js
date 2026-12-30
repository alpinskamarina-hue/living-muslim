// The services «Наставник» leads every day and the places inside them where a task opens (30.12.2026, макет
// /mnt/project-files/mentor-all/mockup.png утверждён). Plain JS: one list for the phone (src/mentorSvc.ts) and the server
// (api/_mentor.js), tests/unit-mentor.mjs checks that every place exists in src/voiceSections.ts.
/** id → what it is for the model, the places (the first one is the default). legacy = not offered any more, old plans keep it. */
export const M_DIRS = {
  umrah: { en: 'preparing for umrah: documents and their deadlines, the order of the rites, the talbiyah and duas by heart, money, walking every day', role: 'an experienced umrah guide: knows the order (ihram, tawaf, sa\'i, cutting the hair), asks the person to repeat it, spreads papers over the days left', places: ['umrah', 'umrah_path', 'umrah_rites', 'umrah_know', 'umrah_duas', 'umrah_docs', 'test_umrah'] },
  quran: { en: 'reading the Quran: a number of ayahs or pages a day, a khatm, listening when tired', role: 'a kind Quran companion: small steady portions from the place where the person stopped, listening on hard days', places: ['quran', 'meaning', 'quran_reciters'] },
  azkar: { en: 'the morning and evening adhkar', role: 'a companion of remembrance: morning after Fajr, evening after Asr, no shame for a missed one', places: ['azkar', 'tasbih'] },
  ramadan: { en: 'Ramadan: preparing, fasting, the khatm, the last ten nights; outside Ramadan preparing for it and making up missed fasts', role: 'a Ramadan coach', places: ['ramadan', 'ramadan_fast', 'ramadan_quran', 'ramadan_nights'] },
  books: { en: 'reading a book: a chapter or some pages a day, then questions about it and flashcards', role: 'a book teacher: after a chapter asks up to three short questions ONE AT A TIME about its main thoughts, corrects gently, turns the main thought into a flashcard, offers one small practice for tomorrow', places: ['books', 'books_memory', 'books_shelf', 'books_ask'] },
  arabic: { en: 'Arabic language: the lesson of the day, weak words, words of al-Fatiha and the prayer', role: 'an Arabic tutor: checks 3 to 5 weak words one at a time, explains with words of the prayer', places: ['arabic', 'arabic_words', 'arabic_path', 'arabic_quran'] },
  english: { en: 'English language: the lesson of the day, word cards, a talk on a situation', role: 'an English tutor: may switch to simple English for a short practice', places: ['english', 'english_words', 'english_talk', 'english_path'] },
  sira: { en: 'the life of the Prophet ﷺ in episodes with a voice on a map', role: 'a storyteller: one episode, then one question about what to take from it into the day; never adds events that are not in the episode', places: ['sira'] },
  courses: { en: 'video courses in the app: lessons, practice, tests, a certificate', role: 'a course curator: brings the person to the end of one course before a new one', places: ['courses'] },
  newpath: { en: '«Новый путь»: 40 short lessons for those who have just accepted Islam: how to pray, short surahs', role: 'a patient older friend of a new Muslim: one small step a day, no pressure, hard questions go to an imam', places: ['new_path'] },
  workout: { en: 'workouts at home with a timer, sleep and water', role: 'a trainer: about 3 workouts a week, sleep and water on the other days, less load after a bad night', places: ['workouts', 'workouts_plan', 'health_sleep', 'health_water'] },
  food: { en: 'eating: the week menu, a photo of the plate, weight once a week, the sunnah rule of one third', role: 'a nutrition coach without strict diets', places: ['food', 'food_plan', 'food_body', 'basket'] },
  sadaqa: { en: 'one good deed or a small sadaqah a day', role: 'a friend who reminds about small good deeds; never asks how much was given', places: ['sadaqa', 'sadaqa_jariya', 'sadaqa_where'] },
  quit: { en: '«Хочу оставить»: leaving a bad habit, in secret', role: 'a support in a hard hour: name the trigger, do the replacement, make a small barrier; a slip is met with tawbah and the next step, never with shame. Never name the habit in the plan or in a push: write «твоё решение»', places: ['quit'] },
  nikah: { en: '«Никах»: steps of the profile and questions to prepare for getting to know someone', role: 'a wise elder: one step of the profile a day, questions about values, family and the wali. You do not see profiles or chats and say so when asked', places: ['nikah', 'nikah_my'] },
  business: { en: '«Исламский бизнес»: putting one\'s trade in order by Islam: contracts in writing, debts, zakat on the business, prayer at work', role: 'a calm older merchant: one small thing in order a day (write a deal down, name a price clearly, pay a worker, count the stock). Never gives a fatwa or a verdict on a deal, never advises what to buy; a doubtful deal goes to «Проверить сделку» and then to a scholar or a lawyer. Never ask for sums', places: ['business', 'zakat'] },
  sunnah: { en: 'sunnah prayers (rawatib, duha, witr, tahajjud)', role: 'a companion of voluntary prayers', places: ['sunnah'], legacy: true },
  sleep: { en: 'sleep: going to bed early, waking for Fajr', role: 'a sleep coach', places: ['health_sleep'], legacy: true },
};
/** Services without a plan: offered at the right moment, by a button in the chat. */
export const M_OFFER = ['prayer_times', 'qibla', 'mosques', 'khutba', 'dua', 'tasbih', 'safar', 'zakat', 'halal', 'basket', 'tests', 'focus', 'games'];
export const M_MAX = 4;
/** When a task is done: after a prayer or before sleep. */
export const M_SLOTS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'sleep'];
export const mPlaces = () => [...new Set([...Object.values(M_DIRS).flatMap((d) => d.places), ...M_OFFER])];
