// «Коран» tab of the Arabic mini-app (13.12.2026): the short suras and the words of the prayer, word by word,
// so the learner sees which words they already understand. Glosses are short dictionary meanings, not tafsir.
export type QW = [string, string, string]; // arabic word, russian, english
export type Sura = { n: number; ru: string; en: string; ayat: QW[][] };

const A: QW = ['ٱللَّهِ', 'Аллаха', 'of Allah'];
const RHM: QW = ['ٱلرَّحْمَٰنِ', 'Милостивого', 'the Most Merciful'];
const RHIM: QW = ['ٱلرَّحِيمِ', 'Милосердного', 'the Especially Merciful'];
const QUL: QW = ['قُلْ', 'скажи', 'say'];
const AUDHU: QW = ['أَعُوذُ', 'прибегаю к защите', 'I seek refuge'];
const BIRABB: QW = ['بِرَبِّ', 'у Господа', 'in the Lord'];
const MIN: QW = ['مِن', 'от', 'from'];
const SHARR: QW = ['شَرِّ', 'зла', 'the evil'];
const WAMIN: QW = ['وَمِن', 'и от', 'and from'];
const NAS: QW = ['ٱلنَّاسِ', 'людей', 'mankind'];
const IDHA: QW = ['إِذَا', 'когда', 'when'];

export const SURAS: Sura[] = [
  { n: 1, ru: 'Аль-Фатиха', en: 'Al-Fatiha', ayat: [
    [['بِسْمِ', 'с именем', 'in the name'], A, RHM, RHIM],
    [['ٱلْحَمْدُ', 'хвала', 'all praise'], ['لِلَّهِ', 'Аллаху', 'to Allah'], ['رَبِّ', 'Господу', 'Lord'], ['ٱلْعَٰلَمِينَ', 'миров', 'of the worlds']],
    [RHM, RHIM],
    [['مَٰلِكِ', 'Властелину', 'Master'], ['يَوْمِ', 'дня', 'of the Day'], ['ٱلدِّينِ', 'воздаяния', 'of Judgement']],
    [['إِيَّاكَ', 'Тебе одному', 'You alone'], ['نَعْبُدُ', 'мы поклоняемся', 'we worship'], ['وَإِيَّاكَ', 'и Тебя одного', 'and You alone'], ['نَسْتَعِينُ', 'просим о помощи', 'we ask for help']],
    [['ٱهْدِنَا', 'веди нас', 'guide us'], ['ٱلصِّرَٰطَ', 'путём', 'the path'], ['ٱلْمُسْتَقِيمَ', 'прямым', 'the straight']],
    [['صِرَٰطَ', 'путём', 'the path'], ['ٱلَّذِينَ', 'тех, кого', 'of those whom'], ['أَنْعَمْتَ', 'Ты облагодетельствовал', 'You have blessed'], ['عَلَيْهِمْ', 'их', 'upon them'], ['غَيْرِ', 'не', 'not'], ['ٱلْمَغْضُوبِ', 'под гневом', 'those who earned anger'], ['عَلَيْهِمْ', 'на них', 'upon them'], ['وَلَا', 'и не', 'and not'], ['ٱلضَّآلِّينَ', 'заблудших', 'those astray']],
  ] },
  { n: 112, ru: 'Аль-Ихляс', en: 'Al-Ikhlas', ayat: [
    [QUL, ['هُوَ', 'Он', 'He'], ['ٱللَّهُ', 'Аллах', 'Allah'], ['أَحَدٌ', 'Един', 'the One']],
    [['ٱللَّهُ', 'Аллах', 'Allah'], ['ٱلصَّمَدُ', 'Самодостаточный', 'the Eternal Refuge']],
    [['لَمْ', 'не', 'not'], ['يَلِدْ', 'родил', 'He begets'], ['وَلَمْ', 'и не', 'nor'], ['يُولَدْ', 'был рождён', 'was He born']],
    [['وَلَمْ', 'и не', 'and not'], ['يَكُن', 'есть', 'is there'], ['لَّهُۥ', 'у Него', 'to Him'], ['كُفُوًا', 'равного', 'equal'], ['أَحَدٌۢ', 'никого', 'anyone']],
  ] },
  { n: 113, ru: 'Аль-Фаляк', en: 'Al-Falaq', ayat: [
    [QUL, AUDHU, BIRABB, ['ٱلْفَلَقِ', 'рассвета', 'of the daybreak']],
    [MIN, SHARR, ['مَا', 'того, что', 'what'], ['خَلَقَ', 'Он сотворил', 'He created']],
    [WAMIN, SHARR, ['غَاسِقٍ', 'мрака', 'darkness'], IDHA, ['وَقَبَ', 'сгущается', 'it settles']],
    [WAMIN, SHARR, ['ٱلنَّفَّٰثَٰتِ', 'дующих', 'the blowers'], ['فِى', 'на', 'in'], ['ٱلْعُقَدِ', 'узлы', 'the knots']],
    [WAMIN, SHARR, ['حَاسِدٍ', 'завистника', 'an envier'], IDHA, ['حَسَدَ', 'он завидует', 'he envies']],
  ] },
  { n: 114, ru: 'Ан-Нас', en: 'An-Nas', ayat: [
    [QUL, AUDHU, BIRABB, NAS],
    [['مَلِكِ', 'Царя', 'the King'], NAS],
    [['إِلَٰهِ', 'Бога', 'the God'], NAS],
    [MIN, SHARR, ['ٱلْوَسْوَاسِ', 'наущающего', 'the whisperer'], ['ٱلْخَنَّاسِ', 'отступающего', 'who withdraws']],
    [['ٱلَّذِى', 'который', 'who'], ['يُوَسْوِسُ', 'наущает', 'whispers'], ['فِى', 'в', 'in'], ['صُدُورِ', 'груди', 'the breasts'], NAS],
    [['مِنَ', 'из', 'from'], ['ٱلْجِنَّةِ', 'джиннов', 'the jinn'], ['وَٱلنَّاسِ', 'и людей', 'and mankind']],
  ] },
  { n: 103, ru: 'Аль-Аср', en: 'Al-Asr', ayat: [
    [['وَٱلْعَصْرِ', 'клянусь временем', 'by time']],
    [['إِنَّ', 'воистину', 'indeed'], ['ٱلْإِنسَٰنَ', 'человек', 'mankind'], ['لَفِى', 'в', 'is in'], ['خُسْرٍ', 'убытке', 'loss']],
    [['إِلَّا', 'кроме', 'except'], ['ٱلَّذِينَ', 'тех, которые', 'those who'], ['ءَامَنُوا۟', 'уверовали', 'believe'], ['وَعَمِلُوا۟', 'и совершали', 'and do'], ['ٱلصَّٰلِحَٰتِ', 'праведные дела', 'righteous deeds'], ['وَتَوَاصَوْا۟', 'и заповедали друг другу', 'and advise each other'], ['بِٱلْحَقِّ', 'истину', 'to truth'], ['وَتَوَاصَوْا۟', 'и заповедали друг другу', 'and advise each other'], ['بِٱلصَّبْرِ', 'терпение', 'to patience']],
  ] },
  { n: 108, ru: 'Аль-Каусар', en: 'Al-Kawthar', ayat: [
    [['إِنَّآ', 'воистину, Мы', 'indeed, We'], ['أَعْطَيْنَٰكَ', 'даровали тебе', 'have given you'], ['ٱلْكَوْثَرَ', 'аль-Каусар (изобилие)', 'al-Kawthar (abundance)']],
    [['فَصَلِّ', 'так молись', 'so pray'], ['لِرَبِّكَ', 'Господу твоему', 'to your Lord'], ['وَٱنْحَرْ', 'и приноси жертву', 'and sacrifice']],
    [['إِنَّ', 'воистину', 'indeed'], ['شَانِئَكَ', 'ненавистник твой', 'your enemy'], ['هُوَ', 'он', 'is'], ['ٱلْأَبْتَرُ', 'лишённый (блага)', 'the one cut off']],
  ] },
];

export type SalahPart = { id: string; ru: string; en: string; when: [string, string]; words: QW[] };
/** What is said in the prayer, word by word. */
export const SALAH: SalahPart[] = [
  { id: 'takbir', ru: 'Такбир', en: 'Takbir', when: ['в начале и между движениями', 'at the start and between movements'], words: [['ٱللَّهُ', 'Аллах', 'Allah'], ['أَكْبَرُ', 'величайший', 'is the Greatest']] },
  { id: 'sana', ru: 'Сана', en: 'Thana', when: ['после первого такбира', 'after the first takbir'], words: [['سُبْحَانَكَ', 'пречист Ты', 'glory be to You'], ['ٱللَّهُمَّ', 'о Аллах', 'O Allah'], ['وَبِحَمْدِكَ', 'и хвала Тебе', 'and praise to You'], ['وَتَبَارَكَ', 'и благословенно', 'and blessed is'], ['ٱسْمُكَ', 'имя Твоё', 'Your name'], ['وَتَعَالَىٰ', 'и возвышенно', 'and exalted is'], ['جَدُّكَ', 'величие Твоё', 'Your majesty'], ['وَلَا', 'и нет', 'and there is no'], ['إِلَٰهَ', 'бога', 'god'], ['غَيْرُكَ', 'кроме Тебя', 'but You']] },
  { id: 'ruku', ru: 'Руку‘', en: 'Ruku', when: ['в поясном поклоне, 3 раза', 'bowing, 3 times'], words: [['سُبْحَانَ', 'пречист', 'glory to'], ['رَبِّيَ', 'Господь мой', 'my Lord'], ['ٱلْعَظِيمِ', 'Великий', 'the Great']] },
  { id: 'rise', ru: 'Подъём из руку‘', en: 'Rising from ruku', when: ['выпрямляясь', 'standing up'], words: [['سَمِعَ', 'услышал', 'hears'], ['ٱللَّهُ', 'Аллах', 'Allah'], ['لِمَنْ', 'того, кто', 'the one who'], ['حَمِدَهُ', 'восхвалил Его', 'praises Him'], ['رَبَّنَا', 'Господь наш', 'our Lord'], ['وَلَكَ', 'и Тебе', 'and to You'], ['ٱلْحَمْدُ', 'хвала', 'is the praise']] },
  { id: 'sujud', ru: 'Суджуд', en: 'Sujud', when: ['в земном поклоне, 3 раза', 'in prostration, 3 times'], words: [['سُبْحَانَ', 'пречист', 'glory to'], ['رَبِّيَ', 'Господь мой', 'my Lord'], ['ٱلْأَعْلَىٰ', 'Всевышний', 'the Most High']] },
  { id: 'between', ru: 'Между суджудами', en: 'Between the prostrations', when: ['сидя', 'sitting'], words: [['رَبِّ', 'Господи', 'my Lord'], ['ٱغْفِرْ', 'прости', 'forgive'], ['لِي', 'меня', 'me']] },
  { id: 'tashahhud', ru: 'Ташаххуд', en: 'Tashahhud', when: ['сидя во 2-м и последнем рака‘ате', 'sitting in the 2nd and last rak‘ah'], words: [['ٱلتَّحِيَّاتُ', 'приветствия', 'greetings'], ['لِلَّهِ', 'Аллаху', 'to Allah'], ['وَٱلصَّلَوَاتُ', 'и молитвы', 'and prayers'], ['وَٱلطَّيِّبَاتُ', 'и благие дела', 'and good deeds'], ['ٱلسَّلَامُ', 'мир', 'peace'], ['عَلَيْكَ', 'тебе', 'be upon you'], ['أَيُّهَا', 'о', 'O'], ['ٱلنَّبِيُّ', 'Пророк', 'Prophet'], ['وَرَحْمَةُ', 'и милость', 'and the mercy'], ['ٱللَّهِ', 'Аллаха', 'of Allah'], ['وَبَرَكَاتُهُ', 'и Его благословения', 'and His blessings'], ['ٱلسَّلَامُ', 'мир', 'peace'], ['عَلَيْنَا', 'нам', 'be upon us'], ['وَعَلَىٰ', 'и', 'and upon'], ['عِبَادِ', 'рабам', 'the servants'], ['ٱللَّهِ', 'Аллаха', 'of Allah'], ['ٱلصَّالِحِينَ', 'праведным', 'the righteous'], ['أَشْهَدُ', 'свидетельствую', 'I bear witness'], ['أَن', 'что', 'that'], ['لَّا', 'нет', 'there is no'], ['إِلَٰهَ', 'бога', 'god'], ['إِلَّا', 'кроме', 'but'], ['ٱللَّهُ', 'Аллах', 'Allah'], ['وَأَشْهَدُ', 'и свидетельствую', 'and I bear witness'], ['أَنَّ', 'что', 'that'], ['مُحَمَّدًا', 'Мухаммад', 'Muhammad'], ['عَبْدُهُ', 'раб Его', 'is His servant'], ['وَرَسُولُهُ', 'и посланник Его', 'and His messenger']] },
  { id: 'salam', ru: 'Салям', en: 'Salam', when: ['в конце, направо и налево', 'at the end, right and left'], words: [['ٱلسَّلَامُ', 'мир', 'peace'], ['عَلَيْكُمْ', 'вам', 'be upon you'], ['وَرَحْمَةُ', 'и милость', 'and the mercy'], ['ٱللَّهِ', 'Аллаха', 'of Allah']] },
];

// ---- matching: does the learner know this word? ----
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
/** Bare letters: no harakat, one alif, one ya, ta-marbuta as ha. */
export const bare = (w: string) => w.replace(MARKS, '').replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^ء-ي]/g, '');
/** The forms a word can be looked up as: as is, without a clitic prefix (و ف ب ل ك ال), without a pronoun suffix. */
export function stems(w: string): string[] {
  const b = bare(w);
  if (!b) return [];
  const out = new Set<string>([b]);
  const pre = (s: string) => { for (const p of ['وال', 'فال', 'بال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل', 'ك']) if (s.startsWith(p) && s.length - p.length >= (p.length > 1 ? 3 : 2)) out.add(s.slice(p.length)); };
  pre(b);
  for (const s of [...out]) for (const x of ['كم', 'هم', 'نا', 'ها', 'ك', 'ه', 'ي']) if (s.endsWith(x) && s.length - x.length >= 3) { out.add(s.slice(0, -x.length)); pre(s.slice(0, -x.length)); }
  return [...out];
}
/** Every stem of every word in the texts the learner knows (card fronts can be whole phrases). */
export function knownStems(fronts: string[]): Set<string> {
  const s = new Set<string>();
  for (const f of fronts) for (const w of f.split(/[\s،,.!?؟]+/)) for (const x of stems(w)) s.add(x);
  return s;
}
export const isKnown = (known: Set<string>, w: string) => stems(w).some((x) => known.has(x));
/** Unique words in a list and how many the learner knows. */
export function knownCount(known: Set<string>, words: QW[]): { know: number; total: number } {
  const seen = new Map<string, boolean>();
  for (const [w] of words) { const k = bare(w); if (!seen.has(k)) seen.set(k, isKnown(known, w)); }
  return { know: [...seen.values()].filter(Boolean).length, total: seen.size };
}
