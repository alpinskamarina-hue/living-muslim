// What the live voice opens (src/live.ts → open_section) and the owner's assistant in the chat (open_screen), 27.12.2026, обращение №14. The names and the contents she knows are in
// api/_sections.js with the same ids; tests/unit-live.mjs compares the two lists, tests/e2e-voice-sections.cjs opens every one.
import type { GoTo } from './guide';

interface Place { go: GoTo; in?: [string, string] }
const hq = (id: string): Place => ({ go: { profile: 'admin' }, in: ['hq', id] });

export const PLACES: Record<string, Place> = {
  today: { go: { tab: 'today' } }, add_habit: { go: { add: true } }, muhasaba: { go: { muhasaba: true } },
  ramadan: { go: { ramadan: true } }, ramadan_fast: { go: { ramadan: true }, in: ['ramadan', 'fast'] }, ramadan_quran: { go: { ramadan: true }, in: ['ramadan', 'quran'] }, ramadan_nights: { go: { ramadan: true }, in: ['ramadan', 'nights'] }, ramadan_eid: { go: { ramadan: true }, in: ['ramadan', 'eid'] },

  practice: { go: { tab: 'practice' } }, quran: { go: { practice: 'quran' } }, quran_reciters: { go: { practice: 'quran' }, in: ['quran', 'reciters'] }, meaning: { go: { practice: 'meaning' } }, sunnah: { go: { practice: 'sunnah' } },
  books: { go: { practice: 'books' } }, books_shelf: { go: { practice: 'books' }, in: ['books', 'shelf'] }, books_memory: { go: { practice: 'books' }, in: ['books', 'memory'] }, books_ask: { go: { practice: 'books' }, in: ['books', 'ask'] },
  courses: { go: { practice: 'videos' } }, languages: { go: { practice: 'langs' } },
  arabic: { go: { practice: 'langs', ref: 'ar' } }, arabic_path: { go: { practice: 'langs', ref: 'ar' }, in: ['arabic', 'path'] }, arabic_words: { go: { practice: 'langs', ref: 'ar' }, in: ['arabic', 'words'] }, arabic_quran: { go: { practice: 'langs', ref: 'ar' }, in: ['arabic', 'quran'] },
  english: { go: { practice: 'langs', ref: 'en' } }, english_path: { go: { practice: 'langs', ref: 'en' }, in: ['english', 'path'] }, english_words: { go: { practice: 'langs', ref: 'en' }, in: ['english', 'words'] }, english_talk: { go: { practice: 'langs', ref: 'en' }, in: ['english', 'talk'] },
  mentor: { go: { practice: 'mentor' } },

  services: { go: { tab: 'services' } }, prayer_times: { go: { practice: 'prayer' } }, qibla: { go: { open: 'qibla' } }, mosques: { go: { open: 'mosques' } }, azkar: { go: { practice: 'azkar' } }, dua: { go: { practice: 'dua' } }, tibb: { go: { practice: 'tibb' } }, jobs: { go: { practice: 'jobs' } }, business: { go: { practice: 'business' } }, tasbih: { go: { practice: 'tasbih' } },
  halal: { go: { open: 'halal' } }, khutba: { go: { open: 'khutba' } }, new_path: { go: { path: true } }, focus: { go: { practice: 'focus' } }, quit: { go: { open: 'quit' } }, sira: { go: { open: 'sira' } },
  sadaqa: { go: { practice: 'sadaqa' } }, sadaqa_jariya: { go: { practice: 'sadaqa' }, in: ['sadaqa', 'jariya'] }, sadaqa_where: { go: { practice: 'sadaqa' }, in: ['sadaqa', 'where'] }, zakat: { go: { practice: 'sadaqa', ref: 'zakat' } }, basket: { go: { practice: 'basket' } }, games: { go: { practice: 'games' } },
  food: { go: { practice: 'food' } }, food_plan: { go: { practice: 'food' }, in: ['food', 'plan'] }, food_body: { go: { practice: 'food' }, in: ['food', 'body'] }, food_sunna: { go: { practice: 'food' }, in: ['food', 'sunna'] },
  workouts: { go: { practice: 'workout' } }, workouts_plan: { go: { practice: 'workout' }, in: ['workout', 'plan'] }, workouts_progress: { go: { practice: 'workout' }, in: ['workout', 'progress'] }, workouts_rest: { go: { practice: 'workout' }, in: ['workout', 'rest'] },
  health: { go: { practice: 'health' } }, health_water: { go: { practice: 'health' }, in: ['health', 'water'] }, health_sleep: { go: { practice: 'health' }, in: ['health', 'sleep'] }, health_fasts: { go: { practice: 'health' }, in: ['health', 'fasts'] },
  umrah: { go: { practice: 'umrah' } }, umrah_path: { go: { practice: 'umrah' }, in: ['umrah', 'path'] }, umrah_people: { go: { practice: 'umrah' }, in: ['umrah', 'people'] }, umrah_know: { go: { practice: 'umrah' }, in: ['umrah', 'know'] }, umrah_rites: { go: { practice: 'umrah' }, in: ['umrah', 'rites'] }, umrah_duas: { go: { practice: 'umrah' }, in: ['umrah', 'duas'] }, umrah_docs: { go: { practice: 'umrah' }, in: ['umrah', 'docs'] },
  safar: { go: { safar: true } }, safar_road: { go: { safar: true }, in: ['safar', 'road'] }, safar_masah: { go: { safar: true }, in: ['safar', 'masah'] }, safar_dua: { go: { safar: true }, in: ['safar', 'dua'] }, safar_near: { go: { safar: true }, in: ['safar', 'near'] },
  nikah: { go: { profile: 'nikah' } }, nikah_cards: { go: { profile: 'nikah' }, in: ['nikah', 'cards'] }, nikah_rooms: { go: { profile: 'nikah' }, in: ['nikah', 'rooms'] }, nikah_my: { go: { profile: 'nikah' }, in: ['nikah', 'my'] },
  tests: { go: { practice: 'tests' } }, test_umrah: { go: { practice: 'test-umrah' } }, test_salah: { go: { practice: 'test-salah' } },

  circle: { go: { tab: 'circle' } }, circle_feed: { go: { tab: 'circle' }, in: ['circle', 'feed'] }, circle_chats: { go: { tab: 'circle' }, in: ['circle', 'chats'] }, circle_calls: { go: { tab: 'circle' }, in: ['circle', 'calls'] }, seekers: { go: { profile: 'seekers' } },
  goals: { go: { tab: 'progress' } }, plans: { go: { tab: 'progress' }, in: ['goals', 'plans'] }, goals_stats: { go: { tab: 'progress' }, in: ['goals', 'stats'] }, goals_review: { go: { tab: 'progress' }, in: ['goals', 'review'] },

  profile: { go: { tab: 'profile' } }, settings: { go: { profile: 'settings' } }, prayer_settings: { go: { profile: 'prayer' } }, adhan: { go: { profile: 'adhan' } }, reminders: { go: { profile: 'remind' } }, my_reminders: { go: { profile: 'pings' } }, my_habits: { go: { profile: 'habits' } }, garden: { go: { profile: 'garden' } }, ideas: { go: { profile: 'ideas' } }, days: { go: { profile: 'days' } }, look: { go: { profile: 'look' } }, language: { go: { profile: 'lang' } }, edit_profile: { go: { profile: 'me' } }, account: { go: { profile: 'account' } }, privacy: { go: { profile: 'privacy' } }, data: { go: { profile: 'data' } }, assistant: { go: { profile: 'assistant' } }, seek: { go: { profile: 'seek' } }, sisters: { go: { profile: 'sisters' } }, cycle: { go: { profile: 'cycle' } }, refs: { go: { profile: 'refs' } }, pro: { go: { profile: 'pro' } }, founders: { go: { profile: 'founders' } }, support: { go: { profile: 'support' } }, guide: { go: { profile: 'guide' } }, help: { go: { profile: 'help' } },

  // only the owner's line has these ids; the page itself is closed to others by the server
  hq: { go: { profile: 'admin' } }, hq_khadija: hq('khadija'), hq_hakim: hq('hakim'), hq_katiba: hq('katiba'), hq_fb: hq('fb'), hq_amin: hq('amin'), hq_khabar: hq('khabar'), hq_bashir: hq('bashir'), hq_safir: hq('safir'), hq_kutubi: hq('kutubi'), hq_muallim: hq('muallim'), hq_mentor: hq('mentor'), hq_rashid: hq('rashid'), hq_muhtasib: hq('muhtasib'), hq_khazin: hq('khazin'),
};

/** The place she asked for; a surah by its number opens at once. */
export function placeOf(screen: string, surah?: unknown): GoTo | undefined {
  const n = Number(surah);
  if (screen === 'quran' && Number.isInteger(n) && n >= 1 && n <= 114) return { practice: 'quran', ref: String(n) };
  if (!Object.prototype.hasOwnProperty.call(PLACES, screen)) return undefined;
  const p = PLACES[screen];
  return p.in ? { ...p.go, in: p.in } : p.go;
}
