// «Как совершать намаз» (SEO step 2.2, mockup approved 06.12.2026, /mnt/project-files/seo-guides/): wudu and prayer
// step by step with our own photos of the poses (public/app/salah), the words in Arabic, transliteration and meaning,
// 2 / 3 / 4 rak'ahs, brother / sister, Hanafi and Shafi'i differences, common mistakes and questions.
// Shared by the page (components/NamazPage.tsx) and the server (api/_svc.js namazText). Pairs are [RU, EN].
// Texts need a review by a knowledgeable person (imam), like duas.js.

export const NAMAZ_PATH = '/namaz';
export const NAMAZ_PATH_EN = '/how-to-pray';

/** Wudu: what to do, how many times. */
export const WUDU = [
  [['Намерение и «Бисмиллях»', 'Intention and Bismillah'], ['Намерься в сердце совершить омовение для намаза и скажи «Бисмиллях».', 'Intend in your heart to make wudu for prayer and say “Bismillah”.']],
  [['Кисти рук', 'Hands'], ['Вымой кисти рук до запястий 3 раза, промой между пальцами.', 'Wash your hands up to the wrists 3 times, between the fingers too.']],
  [['Рот', 'Mouth'], ['Набери воды правой рукой и прополощи рот 3 раза.', 'Take water with your right hand and rinse your mouth 3 times.']],
  [['Нос', 'Nose'], ['Втяни воду в нос и высморкай её левой рукой 3 раза.', 'Sniff water into your nose and blow it out with your left hand 3 times.']],
  [['Лицо', 'Face'], ['Вымой лицо 3 раза: от волос на лбу до подбородка и от уха до уха.', 'Wash your face 3 times: from the hairline to the chin and from ear to ear.']],
  [['Руки до локтей', 'Arms to the elbows'], ['Вымой правую руку вместе с локтем 3 раза, потом левую.', 'Wash your right arm including the elbow 3 times, then the left.']],
  [['Голова и уши', 'Head and ears'], ['Проведи мокрыми руками по голове ото лба к затылку и обратно, потом протри уши: указательными пальцами внутри, большими снаружи.', 'Pass your wet hands over your head from the forehead to the back and back again, then wipe your ears: index fingers inside, thumbs outside.']],
  [['Ноги', 'Feet'], ['Вымой правую ногу вместе с щиколоткой 3 раза, промой между пальцами, потом левую.', 'Wash your right foot including the ankle 3 times, between the toes too, then the left.']],
];
export const WUDU_DUA = {
  ar: 'أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ',
  tr: ['Ашхаду ан ля иляха илля-Ллаху вахдаху ля шарика лях, ва ашхаду анна Мухаммадан ‘абдуху ва расулюх.', 'Ashhadu an la ilaha illa-llahu wahdahu la sharika lah, wa ashhadu anna Muhammadan ‘abduhu wa rasuluh.'],
  m: ['Свидетельствую, что нет божества, кроме одного Аллаха, у Которого нет сотоварища, и свидетельствую, что Мухаммад — Его раб и посланник.', 'I bear witness that there is no god but Allah alone, without partner, and I bear witness that Muhammad is His servant and messenger.'],
  src: ['Муслим 234', 'Muslim 234'],
};
export const WUDU_BREAK = [
  'Омовение нарушают: туалет (малая и большая нужда, газы), глубокий сон лёжа, потеря сознания. В ханафитском мазхабе ещё кровь или гной, которые вытекли, и рвота полным ртом.',
  'Wudu is broken by: using the toilet (urine, stool, wind), deep sleep lying down, losing consciousness. In the Hanafi school also blood or pus that flows, and vomiting a mouthful.',
];

/**
 * One rak'ah step by step: photo frame (public/app/salah/m-<f>.webp, w- for sisters), title, what to do (brother / sister
 * where it differs), and the words: Arabic, transliteration, meaning, how many times. `dua` links to /dua/<slug>.
 */
export const STEPS = [
  { id: 'niyya', f: 'qiyam', t: ['Намерение', 'Intention'],
    d: ['Встань лицом к кибле. Намерься в сердце, какой намаз совершаешь, например «два ракаата фарда утреннего намаза». Вслух говорить не нужно.', 'Stand facing the qibla. Intend in your heart which prayer you are praying, for example “two rak‘ahs of the fard of Fajr”. You do not need to say it aloud.'] },
  { id: 'takbir', f: 'takbir', t: ['Такбир: начало намаза', 'Takbir: starting the prayer'],
    d: ['Подними руки ладонями к кибле: большие пальцы к мочкам ушей (ханафи) или ладони на уровне плеч (шафии), и скажи «Аллаху акбар».', 'Raise your hands, palms towards the qibla: thumbs to the earlobes (Hanafi) or palms at shoulder height (Shafi‘i), and say “Allahu akbar”.'],
    dw: ['Подними руки до уровня плеч, кончики пальцев на уровне плеч, и скажи «Аллаху акбар».', 'Raise your hands to shoulder height and say “Allahu akbar”.'],
    ar: 'اللَّهُ أَكْبَرُ', tr: ['Аллаху акбар', 'Allahu akbar'], m: ['Аллах велик', 'Allah is the Greatest'] },
  { id: 'qiyam', f: 'qiyam', t: ['Стояние: Фатиха и сура', 'Standing: al-Fatiha and a surah'],
    d: ['Положи правую руку на левую: под пупком (ханафи) или выше пупка (шафии). Смотри на место земного поклона. Прочитай «Субханака», «А‘узу би-Лляхи мина-ш-шайтани-р-раджим», «Бисмилляхи-р-Рахмани-р-Рахим», суру аль-Фатиха и после неё короткую суру.', 'Place your right hand over the left: below the navel (Hanafi) or above it (Shafi‘i). Look at the place of prostration. Recite “Subhanaka”, “A‘udhu billahi mina-sh-shaytani-r-rajim”, “Bismillahi-r-Rahmani-r-Rahim”, Surah al-Fatiha and a short surah after it.'],
    dw: ['Положи правую руку на левую на груди. Смотри на место земного поклона. Прочитай «Субханака», «А‘узу би-Лляхи…», «Бисмиллях…», суру аль-Фатиха и короткую суру.', 'Place your right hand over the left on your chest. Look at the place of prostration. Recite “Subhanaka”, “A‘udhu billahi…”, “Bismillah…”, Surah al-Fatiha and a short surah.'],
    dua: 'dua-istiftah', read: true },
  { id: 'ruku', f: 'ruku', t: ['Поясной поклон (руку)', 'Bowing (ruku)'],
    d: ['Скажи «Аллаху акбар» и поклонись: спина ровная, голова на одной линии со спиной, ладони на коленях, пальцы раскрыты.', 'Say “Allahu akbar” and bow: back straight, head in line with the back, palms on the knees, fingers spread.'],
    dw: ['Скажи «Аллаху акбар» и поклонись чуть меньше, чем брат: ладони на коленях, пальцы сомкнуты.', 'Say “Allahu akbar” and bow a little less than a brother: palms on the knees, fingers together.'],
    ar: 'سُبْحَانَ رَبِّيَ الْعَظِيمِ', tr: ['Субхана Раббияль-‘Азым', 'Subhana Rabbiya-l-‘Adhim'], m: ['Пречист мой Великий Господь', 'Glory be to my Lord, the Most Great'], n: 3, dua: 'v-ruku' },
  { id: 'itidal', f: 'itidal', t: ['Выпрямление после поклона', 'Rising from the bow'],
    d: ['Выпрямись, говоря «Сами‘а-Ллаху лиман хамидах», и стоя скажи «Раббана ва ляка-ль-хамд». Постой спокойно мгновение.', 'Stand up straight saying “Sami‘a-llahu liman hamidah”, and standing say “Rabbana wa laka-l-hamd”. Pause calmly for a moment.'],
    ar: 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ، رَبَّنَا وَلَكَ الْحَمْدُ', tr: ['Сами‘а-Ллаху лиман хамидах. Раббана ва ляка-ль-хамд', 'Sami‘a-llahu liman hamidah. Rabbana wa laka-l-hamd'], m: ['Аллах слышит того, кто Его восхваляет. Господь наш, Тебе хвала', 'Allah hears the one who praises Him. Our Lord, to You is all praise'], dua: 'posle-ruku' },
  { id: 'sujud', f: 'sujud', t: ['Земной поклон (суджуд)', 'Prostration (sujud)'],
    d: ['Скажи «Аллаху акбар» и опустись: колени, ладони, потом лоб и нос. Ладони на уровне ушей или плеч, локти отведены от боков и не лежат на полу, пальцы ног упираются в пол.', 'Say “Allahu akbar” and go down: knees, palms, then forehead and nose. Palms level with the ears or shoulders, elbows away from the sides and off the floor, toes pressed into the floor.'],
    dw: ['Скажи «Аллаху акбар» и опустись: колени, ладони, лоб и нос. Прижми локти к бокам и живот к бёдрам, будь собранной.', 'Say “Allahu akbar” and go down: knees, palms, forehead and nose. Keep your elbows close to your sides and your stomach to your thighs.'],
    ar: 'سُبْحَانَ رَبِّيَ الْأَعْلَى', tr: ['Субхана Раббияль-А‘ля', 'Subhana Rabbiya-l-A‘la'], m: ['Пречист мой Всевышний Господь', 'Glory be to my Lord, the Most High'], n: 3, dua: 'v-sudzhude' },
  { id: 'jalsa', f: 'jalsa', t: ['Сидение между поклонами', 'Sitting between the prostrations'],
    d: ['Скажи «Аллаху акбар» и сядь на левую стопу, правая стоит на пальцах. Ладони на бёдрах. Посиди спокойно.', 'Say “Allahu akbar” and sit on your left foot, the right one upright on its toes. Palms on the thighs. Sit calmly.'],
    dw: ['Скажи «Аллаху акбар» и сядь, ноги отведены вправо (ханафи) или на левую стопу. Ладони на бёдрах.', 'Say “Allahu akbar” and sit with your feet out to the right (Hanafi) or on your left foot. Palms on the thighs.'],
    ar: 'رَبِّ اغْفِرْ لِي، رَبِّ اغْفِرْ لِي', tr: ['Рабби-гфир ли, Рабби-гфир ли', 'Rabbi-ghfir li, Rabbi-ghfir li'], m: ['Господи, прости меня', 'My Lord, forgive me'], dua: 'mezhdu-sudzhudami' },
  { id: 'sujud2', f: 'sujud', t: ['Второй земной поклон', 'Second prostration'],
    d: ['Скажи «Аллаху акбар» и сделай второй суджуд так же, как первый. После него ракаат завершён: встань со словами «Аллаху акбар» на следующий или сядь для ташаххуда.', 'Say “Allahu akbar” and make the second sujud like the first. With it the rak‘ah is complete: stand up saying “Allahu akbar” for the next one, or sit for the tashahhud.'],
    ar: 'سُبْحَانَ رَبِّيَ الْأَعْلَى', tr: ['Субхана Раббияль-А‘ля', 'Subhana Rabbiya-l-A‘la'], m: ['Пречист мой Всевышний Господь', 'Glory be to my Lord, the Most High'], n: 3 },
  { id: 'tash', f: 'tash', t: ['Сидение: ташаххуд', 'Sitting: tashahhud'],
    d: ['После второго ракаата и в конце намаза сядь и прочитай ат-тахийят. На словах «ашхаду ан ля иляха илля-Ллах» подними указательный палец правой руки. В последнем сидении добавь салават и дуа.', 'After the second rak‘ah and at the end of the prayer, sit and recite at-tahiyyat. At “ashhadu an la ilaha illa-llah” raise the index finger of your right hand. In the final sitting add the salawat and a dua.'],
    dua: 'tashahhud', read: true },
  { id: 'salam', f: 'tash', t: ['Салам: конец намаза', 'Salam: ending the prayer'],
    d: ['Поверни голову направо и скажи «Ас-саляму ‘аляйкум ва рахмату-Ллах», потом налево и скажи то же. Намаз завершён.', 'Turn your head to the right and say “As-salamu ‘alaykum wa rahmatu-llah”, then to the left and say the same. The prayer is complete.'],
    ar: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ', tr: ['Ас-саляму ‘аляйкум ва рахмату-Ллах', 'As-salamu ‘alaykum wa rahmatu-llah'], m: ['Мир вам и милость Аллаха', 'Peace be upon you and the mercy of Allah'] },
];

/** How many rak'ahs and what to recite in each. */
export const PLANS = {
  2: { names: ['Фаджр (утренний)', 'Fajr (dawn)'], rows: [
    ['1-й ракаат: такбир, «Субханака», Фатиха и сура, руку, два суджуда.', '1st rak‘ah: takbir, “Subhanaka”, al-Fatiha and a surah, ruku, two sujuds.'],
    ['2-й ракаат: Фатиха и сура, руку, два суджуда.', '2nd rak‘ah: al-Fatiha and a surah, ruku, two sujuds.'],
    ['Сидение: ташаххуд, салават, дуа, салам.', 'Sitting: tashahhud, salawat, dua, salam.'],
  ] },
  3: { names: ['Магриб (вечерний)', 'Maghrib (sunset)'], rows: [
    ['1-й и 2-й ракааты: как в Фаджре, Фатиха и сура.', '1st and 2nd rak‘ahs: as in Fajr, al-Fatiha and a surah.'],
    ['Первое сидение: только ташаххуд, потом встань со словами «Аллаху акбар».', 'First sitting: only the tashahhud, then stand saying “Allahu akbar”.'],
    ['3-й ракаат: только Фатиха, про себя.', '3rd rak‘ah: only al-Fatiha, silently.'],
    ['Последнее сидение: ташаххуд, салават, дуа, салам.', 'Final sitting: tashahhud, salawat, dua, salam.'],
  ] },
  4: { names: ['Зухр, Аср, Иша', 'Dhuhr, Asr, Isha'], rows: [
    ['1-й и 2-й ракааты: Фатиха и сура.', '1st and 2nd rak‘ahs: al-Fatiha and a surah.'],
    ['Первое сидение: только ташаххуд, потом встань.', 'First sitting: only the tashahhud, then stand.'],
    ['3-й и 4-й ракааты: только Фатиха, про себя.', '3rd and 4th rak‘ahs: only al-Fatiha, silently.'],
    ['Последнее сидение: ташаххуд, салават, дуа, салам.', 'Final sitting: tashahhud, salawat, dua, salam.'],
  ] },
};
export const LOUD = [
  'Вслух (если ты имам или брат молишься один, по желанию) читают Фатиху и суру в первых двух ракаатах Фаджра, Магриба и Иши. В Зухре и Асре всё про себя. Сёстры читают тихо.',
  'Aloud (for the imam, and optionally for a brother praying alone) are al-Fatiha and the surah in the first two rak‘ahs of Fajr, Maghrib and Isha. In Dhuhr and Asr everything is silent. Sisters recite quietly.',
];
export const RAKAHS = [
  ['Фаджр', 'Fajr', 2, '2 сунны до'], ['Зухр', 'Dhuhr', 4, '4 сунны до, 2 после'], ['Аср', 'Asr', 4, ''], ['Магриб', 'Maghrib', 3, '2 сунны после'], ['Иша', 'Isha', 4, '2 сунны после, потом витр'],
];
export const RAKAHS_EN = { '2 сунны до': '2 sunnah before', '4 сунны до, 2 после': '4 sunnah before, 2 after', '2 сунны после': '2 sunnah after', '2 сунны после, потом витр': '2 sunnah after, then witr' };

/** The two short texts every prayer needs. Ayah ends are marked ﴿١﴾ ﴿٢﴾ … (۝ alone renders badly in Amiri). */
const AR_DIG = '٠١٢٣٤٥٦٧٨٩';
const num = (ar) => { let n = 0; const mark = () => ` ﴿${String(++n).split('').map((d) => AR_DIG[d]).join('')}﴾`; return ar.split(' ۝ ').map((x) => x + mark()).join(' '); };
const READ0 = [
  { id: 'fatiha', t: ['Сура аль-Фатиха', 'Surah al-Fatiha'], to: '/quran/1',
    ar: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ ۝ الرَّحْمَٰنِ الرَّحِيمِ ۝ مَالِكِ يَوْمِ الدِّينِ ۝ إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ۝ اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ ۝ صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ',
    tr: ['Бисмилляхи-р-Рахмани-р-Рахим. Аль-хамду ли-Лляхи Рабби-ль-‘алямин. Ар-Рахмани-р-Рахим. Малики йауми-д-дин. Ийяка на‘буду ва ийяка наста‘ин. Ихдина-с-сырата-ль-мустаким. Сырата-ллязина ан‘амта ‘аляйхим, гайри-ль-магдуби ‘аляйхим ва ля-д-даллин. (Амин.)', 'Bismillahi-r-Rahmani-r-Rahim. Al-hamdu lillahi Rabbi-l-‘alamin. Ar-Rahmani-r-Rahim. Maliki yawmi-d-din. Iyyaka na‘budu wa iyyaka nasta‘in. Ihdina-s-sirata-l-mustaqim. Sirata-lladhina an‘amta ‘alayhim, ghayri-l-maghdubi ‘alayhim wa la-d-dallin. (Amin.)'],
    m: ['С именем Аллаха, Милостивого, Милосердного. Хвала Аллаху, Господу миров, Милостивому, Милосердному, Властелину Дня воздаяния. Тебе одному мы поклоняемся и Тебя одного просим о помощи. Веди нас прямым путём, путём тех, кого Ты облагодетельствовал, не тех, на кого пал гнев, и не заблудших.', 'In the name of Allah, the Most Merciful, the Most Compassionate. Praise be to Allah, Lord of the worlds, the Most Merciful, the Most Compassionate, Master of the Day of Judgement. You alone we worship and You alone we ask for help. Guide us to the straight path, the path of those You have favoured, not of those who earned anger, nor of those who went astray.'] },
  { id: 'ikhlas', t: ['Короткая сура: аль-Ихлас', 'A short surah: al-Ikhlas'], to: '/quran/112',
    ar: 'قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ',
    tr: ['Куль хуа-Ллаху ахад. Аллаху-с-самад. Лям ялид ва лям юляд. Ва лям якуль-ляху куфуван ахад.', 'Qul huwa-llahu ahad. Allahu-s-samad. Lam yalid wa lam yulad. Wa lam yakun lahu kufuwan ahad.'],
    m: ['Скажи: Он — Аллах Единый, Аллах Самодостаточный. Он не родил и не был рождён, и нет никого, равного Ему.', 'Say: He is Allah, the One, Allah, the Self-Sufficient. He neither begets nor was begotten, and there is none equal to Him.'] },
];
export const READ = READ0.map((r) => ({ ...r, ar: num(r.ar) }));

/** Hanafi and Shafi'i: where they differ in what a beginner sees. */
export const MADHAB = [
  [['Руки при такбире', 'Hands at the takbir'], ['Большие пальцы к мочкам ушей', 'Thumbs to the earlobes'], ['Ладони на уровне плеч', 'Palms at shoulder height']],
  [['Где держать руки стоя', 'Where to hold the hands'], ['Под пупком', 'Below the navel'], ['Выше пупка, под грудью', 'Above the navel, below the chest']],
  [['«Амин» после Фатихи', '“Amin” after al-Fatiha'], ['Про себя', 'Silently'], ['Вслух в громких намазах', 'Aloud in the loud prayers']],
  [['Поднимать руки при руку', 'Raising the hands at ruku'], ['Нет, только при первом такбире', 'No, only at the first takbir'], ['Да, перед руку и после', 'Yes, before and after ruku']],
  [['Кунут', 'Qunut'], ['В витре, перед руку третьего ракаата', 'In witr, before the ruku of the third rak‘ah'], ['В Фаджре, после руку второго ракаата', 'In Fajr, after the ruku of the second rak‘ah']],
  [['Последнее сидение', 'The final sitting'], ['На левой стопе, как в первом', 'On the left foot, as in the first'], ['Таваррук: на полу, левая стопа под правой ногой', 'Tawarruk: on the floor, left foot under the right leg']],
];
export const MADHAB_NOTE = [
  'Оба пути верны. Держись мазхаба, которому следуют в твоей мечети или семье, и не смешивай их внутри одного намаза.',
  'Both ways are valid. Follow the school of your mosque or family and do not mix them within one prayer.',
];

export const MISTAKES = [
  ['Спешить: не задерживаться спокойно в руку, суджуде и между ними. Каждая поза держится хотя бы на одно «Субхана-Ллах».', 'Rushing: not pausing calmly in ruku, in sujud and between them. Hold each position at least for one “Subhan-Allah”.'],
  ['В суджуде отрывать нос или пальцы ног от пола.', 'Lifting the nose or the toes off the floor in sujud.'],
  ['Читать молча без движения языка. Даже про себя губы и язык произносят слова.', 'Reciting “silently” without moving the tongue. Even when quiet, the lips and tongue form the words.'],
  ['Смотреть по сторонам и вверх. Взгляд на месте суджуда.', 'Looking around or up. Keep your eyes on the place of sujud.'],
  ['Опережать имама в общем намазе. Двигайся после него.', 'Moving ahead of the imam in congregation. Move after him.'],
  ['Молиться в одежде, которая не закрывает аурат: у брата от пупка до колен, у сестры всё, кроме лица и кистей.', 'Praying in clothes that do not cover the ‘awrah: for a brother from navel to knees, for a sister everything except the face and hands.'],
];

export const FAQ = [
  [['Сколько ракаатов в каждом намазе?', 'How many rak‘ahs are in each prayer?'], ['Фаджр 2, Зухр 4, Аср 4, Магриб 3, Иша 4. Это обязательные (фард). К ним есть сунны: 2 до Фаджра, 4 до Зухра и 2 после, 2 после Магриба, 2 после Иши, и витр.', 'Fajr 2, Dhuhr 4, Asr 4, Maghrib 3, Isha 4. These are the obligatory (fard) rak‘ahs. Sunnahs come with them: 2 before Fajr, 4 before Dhuhr and 2 after, 2 after Maghrib, 2 after Isha, and witr.']],
  [['Что делать, если ещё не выучил Фатиху?', 'What if I have not learned al-Fatiha yet?'], ['Учи её понемногу, по аяту в день. Пока не выучил, в стоянии повторяй «Субхана-Ллах, аль-хамду ли-Ллях, ля иляха илля-Ллах, Аллаху акбар» (Абу Дауд 832). Держать бумагу или телефон в руках во время намаза по ханафитскому мазхабу нельзя.', 'Learn it little by little, an ayah a day. Until then, while standing repeat “Subhan-Allah, al-hamdu lillah, la ilaha illa-llah, Allahu akbar” (Abu Dawud 832). In the Hanafi school you may not hold a paper or phone during the prayer.']],
  [['Что делать, если сбился или забыл что-то в намазе?', 'What if I make a mistake or forget something in the prayer?'], ['Если пропустил обязательное действие (ваджиб), в конце сделай два поклона забывчивости (сахв). По ханафи: после ташаххуда один салам направо, два суджуда, снова ташаххуд, салават и салам. Если пропустил столп (руку, суджуд), его нужно сделать, иначе ракаат не засчитан.', 'If you missed a required act (wajib), make two prostrations of forgetfulness (sahw) at the end. Hanafi: after the tashahhud one salam to the right, two sujuds, the tashahhud again, salawat and salam. If you missed a pillar (ruku, sujud), it has to be done, otherwise the rak‘ah does not count.']],
  [['Можно ли совершать намаз на своём языке?', 'Can I pray in my own language?'], ['Фатиху, суры и слова намаза говорят на арабском. Своими словами на родном языке проси Аллаха после намаза: дуа после салама можно на любом языке.', 'Al-Fatiha, the surahs and the words of the prayer are said in Arabic. Ask Allah in your own words and language after the prayer: dua after the salam can be in any language.']],
  [['Нужно ли омовение перед каждым намазом?', 'Do I need wudu before every prayer?'], ['Нет. Одним омовением можно совершить несколько намазов, пока оно не нарушено.', 'No. One wudu is enough for several prayers as long as it is not broken.']],
  [['Как совершает намаз женщина?', 'How does a woman pray?'], ['Так же по порядку, с небольшими отличиями в позах: руки на груди, руку чуть меньше, в суджуде собранно, локти у боков. Включи «Сестра» вверху страницы. В дни месячных и после родов намаз не совершают и потом не восполняют.', 'In the same order, with small differences in the poses: hands on the chest, a slightly shorter bow, a compact sujud with the elbows by the sides. Switch to “Sister” at the top of the page. During menstruation and after childbirth the prayer is not performed and is not made up later.']],
];
