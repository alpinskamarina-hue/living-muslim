// «Медицина Пророка ﷺ» (mockup approved by Ильгиз 30.12.2026, /mnt/project-files/tibb/): «что делать, если…» for a family.
// Shared by the app (components/TibbPage.tsx), the server (api/_svc.js writes the same text into /tibb) and the assistants.
// THE RULES of every card: when to see a doctor stands first; a hadith has its source and grade; no advice stands on a weak one;
// no doses of medicines and no diagnosis. Texts are checked by a knowledgeable person and a doctor before a release.
// Hadith numbers and grades were compared with the open base fawazahmed0/hadith-api (30.12.2026); warnings: NHS, CDC, FDA, MHRA.
// Pairs are [RU, EN]. The translations convey the meaning.
import { DUA } from './duas.js';

export const TIBB_PATH = '/tibb';

/** ok: sahih, good: hasan, quran, weak, not: not a hadith */
export const GRADES = { ok: ['Достоверный', 'Authentic'], good: ['Хороший', 'Good (hasan)'], quran: ['Коран', 'Quran'], weak: ['Слабый', 'Weak'], not: ['Не хадис', 'Not a hadith'] };

const BU = (n) => [`аль-Бухари ${n}`, `al-Bukhari ${n}`], MU = (n) => [`Муслим ${n}`, `Muslim ${n}`], TI = (n) => [`ат-Тирмизи ${n}`, `at-Tirmidhi ${n}`], QU = (n) => [`Коран ${n}`, `Quran ${n}`];
/** What was said: key → text, source, grade. */
export const SAID = {
  cure: { t: ['«Аллах не создал болезни, не создав для неё лечения»', '“Allah has not created a disease without creating a treatment for it”'], src: BU(5678), g: 'ok' },
  treat: { t: ['«Лечитесь, о рабы Аллаха»', '“Seek treatment, O servants of Allah”'], src: ['ат-Тирмизи 2038, Абу Дауд 3855', 'at-Tirmidhi 2038, Abu Dawud 3855'], g: 'ok' },
  fever: { t: ['«Жар от зноя Ада, остужайте его водой»', '“Fever is from the heat of Hell, so cool it with water”'], src: BU(5725), g: 'ok' },
  sins: { t: ['«Что бы ни постигло мусульманина: усталость, болезнь, печаль или даже укол шипа, Аллах прощает ему за это часть грехов»', '“No fatigue, illness, sorrow or even the prick of a thorn befalls a Muslim but Allah forgives some of their sins for it”'], src: BU(5641), g: 'ok' },
  honeyQ: { t: ['О мёде: «В нём исцеление для людей»', 'About honey: “In it there is healing for people”'], src: QU('16:69'), g: 'quran' },
  honeyB: { t: ['Человек сказал, что у его брата болит живот. Пророк ﷺ ответил: «Напои его мёдом»', 'A man said his brother had stomach trouble. The Prophet ﷺ said: “Let him drink honey”'], src: BU(5684), g: 'ok' },
  three: { t: ['«Исцеление в трёх вещах: глоток мёда, хиджама и прижигание, но прижигание я запрещаю»', '“Healing is in three things: a drink of honey, cupping and cautery, but I forbid cautery”'], src: BU(5680), g: 'ok' },
  throat: { t: ['«Не мучайте своих детей, надавливая им на горло»', '“Do not torture your children by pressing their throats”'], src: BU(5696), g: 'ok' },
  best: { t: ['«Лучшее, чем вы лечитесь, это хиджама и морской кыст»', '“The best remedies you use are cupping and sea costus”'], src: BU(5696), g: 'ok' },
  seven: { t: ['Об индийском костусе (кысте): «В нём семь исцелений»', 'About Indian costus: “In it there are seven cures”'], src: ['Ибн Маджа 3462', 'Ibn Majah 3462'], g: 'ok' },
  protect: { t: ['Пророк ﷺ просил у Аллаха защиты для Хасана и Хусейна и говорил, что так же Ибрахим просил за Исмаила и Исхака', 'The Prophet ﷺ asked Allah to protect al-Hasan and al-Husayn, and said that Ibrahim asked the same for Isma‘il and Ishaq'], src: BU(3371), g: 'ok' },
  hand: { t: ['«Положи руку на место, которое болит, и скажи: „С именем Аллаха“»', '“Put your hand on the place that hurts and say: ‘In the name of Allah’”'], src: MU(2202), g: 'ok' },
  headCup: { t: ['Пророку ﷺ делали хиджаму на голове, когда у него болела голова', 'The Prophet ﷺ was cupped on his head when he had a headache'], src: BU(5701), g: 'ok' },
  third: { t: ['«Человек не наполнял сосуда хуже, чем живот… Треть для еды, треть для питья и треть для дыхания»', '“No one fills a vessel worse than the stomach… A third for food, a third for drink and a third for breath”'], src: ['ат-Тирмизи 2380, Ибн Маджа 3349', 'at-Tirmidhi 2380, Ibn Majah 3349'], g: 'ok' },
  talbina: { t: ['«Тальбина успокаивает сердце больного и снимает часть печали»', '“Talbina soothes the heart of the sick and takes away some of the sorrow”'], src: ['аль-Бухари 5417, Муслим 2216', 'al-Bukhari 5417, Muslim 2216'], g: 'ok' },
  side: { t: ['«Когда идёшь спать, соверши омовение, как для намаза, и ляг на правый бок»', '“When you go to bed, make wudu as for prayer and lie on your right side”'], src: BU(247), g: 'ok' },
  quls: { t: ['Перед сном и во время болезни Пророк ﷺ читал аль-Ихлас, аль-Фаляк и ан-Нас, дул на ладони и проводил ими по телу', 'Before sleep and in illness the Prophet ﷺ recited al-Ikhlas, al-Falaq and an-Nas, blew on his palms and passed them over his body'], src: BU(5748), g: 'ok' },
  fatima: { t: ['Фатима просила помощника по дому. Пророк ﷺ сказал: перед сном 33 раза «Субхана-Ллах», 33 раза «Аль-хамду ли-Ллях» и 34 раза «Аллаху акбар», это лучше', 'Fatimah asked for a servant. The Prophet ﷺ said: before sleep say “Subhan Allah” 33 times, “Alhamdulillah” 33 times and “Allahu akbar” 34 times, this is better'], src: BU(5362), g: 'ok' },
  mother: { t: ['«Мать носила его, слабея раз за разом»', '“Their mother carried them in weakness upon weakness”'], src: QU('31:14'), g: 'quran' },
  fastOff: { t: ['«Аллах снял пост с беременной и кормящей»', '“Allah has lifted the fast from the pregnant and the breastfeeding woman”'], src: TI(715), g: 'good' },
  maryam: { t: ['Марьям после родов было сказано: «Потряси ствол пальмы, и на тебя упадут свежие финики. Ешь, пей и радуйся»', 'Maryam was told as she gave birth: “Shake the trunk of the palm, fresh dates will fall to you. So eat, drink and be comforted”'], src: QU('19:25–26'), g: 'quran' },
  feed: { t: ['«Матери кормят своих детей грудью два полных года, если хотят завершить кормление»', '“Mothers breastfeed their children for two full years, for those who wish to complete it”'], src: QU('2:233'), g: 'quran' },
  hearts: { t: ['«Разве не поминанием Аллаха успокаиваются сердца?»', '“Surely in the remembrance of Allah do hearts find rest”'], src: QU('13:28'), g: 'quran' },
  worry: { t: ['Пророк ﷺ часто просил у Аллаха защиты от тревоги и печали', 'The Prophet ﷺ often asked Allah for refuge from worry and grief'], src: BU(6369), g: 'ok' },
  eye: { t: ['«Сглаз есть на самом деле»', '“The evil eye is real”'], src: BU(5740), g: 'ok' },
  baqara: { t: ['«Шайтан убегает из дома, в котором читают суру аль-Бакара»', '“Satan flees from the house in which Surah al-Baqarah is recited”'], src: MU(780), g: 'ok' },
  dream: { t: ['«Хороший сон от Аллаха, а плохой от шайтана». Кому приснилось дурное, пусть трижды подует влево и попросит защиты у Аллаха, и сон не навредит', '“A good dream is from Allah and a bad one is from Satan.” Whoever sees something bad should blow three times to the left and seek refuge with Allah, and it will not harm them'], src: BU(5747), g: 'ok' },
  tears: { t: ['Когда умирал его сын Ибрахим, Пророк ﷺ плакал и сказал: «Глаза плачут, сердце скорбит, но мы говорим только то, чем доволен наш Господь»', 'When his son Ibrahim was dying, the Prophet ﷺ wept and said: “The eyes weep and the heart grieves, but we say only what pleases our Lord”'], src: BU(1303), g: 'ok' },
  visit: { t: ['«Навещайте больного»', '“Visit the sick”'], src: BU(5649), g: 'ok' },
  garden: { t: ['«Кто навещает больного, тот в садах Рая, пока не вернётся»', '“Whoever visits the sick is in the gardens of Paradise until they return”'], src: MU(2568), g: 'ok' },
  black: { t: ['«В чёрном тмине исцеление от всякой болезни, кроме смерти»', '“In black seed there is healing for every disease except death”'], src: BU(5688), g: 'ok' },
  zamzam: { t: ['О воде зам-зам: «Она благословенна, она насыщает, как еда»', 'About Zamzam water: “It is blessed, it nourishes like food”'], src: MU(2473), g: 'ok' },
  ajwa: { t: ['«Кто утром съест семь фиников аджва, тому в этот день не повредят ни яд, ни колдовство»', '“Whoever eats seven ajwa dates in the morning will not be harmed that day by poison or magic”'], src: BU(5445), g: 'ok' },
  oil: { t: ['«Ешьте оливковое масло и умащайтесь им: оно от благословенного дерева»', '“Eat olive oil and use it on your skin: it is from a blessed tree”'], src: TI(1851), g: 'ok' },
  siwak: { t: ['«Сивак очищает рот, и им доволен Господь»', '“The siwak purifies the mouth and pleases the Lord”'], src: ['ан-Насаи 5', 'an-Nasa’i 5'], g: 'ok' },
  ithmid: { t: ['«Лучшая сурьма для вас исмид: она проясняет зрение и растит ресницы»', '“The best of your kohl is ithmid: it clears the sight and makes the lashes grow”'], src: ['Абу Дауд 3878', 'Abu Dawud 3878'], g: 'ok' },
};

const D = (slug, n, how) => { const d = DUA[slug]; return { t: d.t, ar: d.ar, tr: d.tr, m: d.m, src: d.src, g: 'ok', n, how }; };
/** Duas of the cards: n is how many times it is said (the counter). The words of the common ones live in duas.js. */
export const TDUA = {
  heal: { ...D('ob-iscelenii-bolnogo', 7, ['Говорят больному 7 раз', 'Said to the sick person 7 times']), t: ['Дуа за больного', 'Dua for the sick'] },
  rabb: { t: ['Правая рука на больном', 'Right hand on the sick'], ar: 'اللَّهُمَّ رَبَّ النَّاسِ، أَذْهِبِ الْبَاسَ، اشْفِهِ وَأَنْتَ الشَّافِي، لَا شِفَاءَ إِلَّا شِفَاؤُكَ، شِفَاءً لَا يُغَادِرُ سَقَمًا',
    tr: ['Аллахумма Рабба-н-нас, азхиби-ль-ба’с, ишфихи ва Анта-ш-Шафи, ля шифа’а илля шифа’ук, шифа’ан ля йугадиру сакама.', 'Allahumma Rabba-n-nas, adhhibi-l-ba’s, ishfihi wa Anta-sh-Shafi, la shifa’a illa shifa’uk, shifa’an la yughadiru saqama.'],
    m: ['О Аллах, Господь людей, убери беду и исцели, ведь Ты Исцеляющий. Нет исцеления, кроме Твоего, исцеления, после которого не остаётся болезни.', 'O Allah, Lord of people, remove the harm and heal, for You are the Healer. There is no healing but Yours, a healing that leaves no illness behind.'],
    src: BU(5743), g: 'ok', n: 1, how: ['Проводят правой рукой по больному месту и говорят', 'Said while passing the right hand over the place that hurts'] },
  pain: { ...D('ot-boli', 7, ['Рука на месте боли: «Бисмилляхи» 3 раза, остальное 7 раз', 'Hand on the pain: “Bismillah” 3 times, the rest 7 times']), t: ['Рука на место боли', 'Hand on the pain'] },
  child: { t: ['Защита для детей', 'Protection for children'], ar: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّةِ، مِنْ كُلِّ شَيْطَانٍ وَهَامَّةٍ، وَمِنْ كُلِّ عَيْنٍ لَامَّةٍ',
    tr: ['А‘узу би-калимати-Ллахи-т-таммати мин кулли шайтанин ва хамма, ва мин кулли ‘айнин лямма.', 'A‘udhu bi-kalimati-llahi-t-tammati min kulli shaytanin wa hammah, wa min kulli ‘aynin lammah.'],
    m: ['Прошу защиты совершенными словами Аллаха от всякого шайтана и вредных тварей и от всякого дурного глаза.', 'I seek refuge in the perfect words of Allah from every devil and harmful creature, and from every evil eye.'],
    src: BU(3371), g: 'ok', n: 1, how: ['Так Пророк ﷺ просил за внуков', 'This is how the Prophet ﷺ asked for his grandsons'] },
  tahur: D('naveshchaya-bolnogo', 1, ['Говорят, когда входят к больному', 'Said when you come to the sick person']),
  fear: D('strah-vo-sne', 1, ['Скажи сам или прочитай над ребёнком', 'Say it yourself or read it over the child']),
  dream: D('plohoy-son', 3, ['Трижды, подув влево. Потом повернись на другой бок', 'Three times, blowing to the left. Then turn to the other side']),
  bed: D('lozhas-na-pravyy-bok', 1, ['Последние слова перед сном', 'The last words before sleep']),
  worry: D('ot-trevogi-leni-i-dolga', 1, ['Пророк ﷺ говорил её часто', 'The Prophet ﷺ said it often']),
  sad: D('pri-trevoge-i-pechali', 1, ['Когда тяжело на душе', 'When the heart is heavy']),
  yunus: D('dua-yunusa', 1, ['Когда кажется, что выхода нет', 'When there seems to be no way out']),
  hard: D('v-bede', 1, ['В самую трудную минуту', 'In the hardest moment']),
  easy: D('trudnoe-delo', 1, ['Когда трудно', 'When it is difficult']),
  loss: D('pri-potere', 1, ['Когда пришло горе', 'When grief comes']),
  condole: D('soboleznovanie', 1, ['Говорят родным умершего', 'Said to the family of the one who died']),
};

const YEARS = { id: 'age', q: ['Сколько ребёнку?', 'How old is the child?'], o: [['m3', 'До 3 месяцев', 'Under 3 months'], ['m6', '3–6 месяцев', '3–6 months'], ['y1', 'До года', 'Under 1 year'], ['y5', '1–5 лет', '1–5 years'], ['big', 'Старше', 'Older']] };
const NOW = ['Не жди, нужен врач сейчас', 'Do not wait, a doctor is needed now'], TODAY = ['Покажи врачу сегодня', 'See a doctor today'];
const BREATH = { id: 'br', q: ['Дышит легко?', 'Is breathing easy?'], o: [['ok', 'Да, легко', 'Yes, easy'], ['bad', 'Тяжело или очень часто', 'Hard or very fast']] };

/** The four groups of situations; who: under which half of the first screen they stand. */
export const GROUPS = [['kid', 'Дети', 'Children', 'kid'], ['adult', 'Взрослые', 'Adults', 'adult'], ['mom', 'Мамы', 'Mothers', 'adult'], ['soul', 'Душа', 'The soul', 'adult']];

/** A situation: when to see a doctor (112 and doctor), what was said, what to do now (icon, bold, text, only: hidden for babies under a year),
 *  a note, duas, remedies, words for the search. ask: questions first; danger(answers) gives the red screen. */
export const CARDS = [
  { s: 'zhar', g: 'kid', ic: 'fever', t: ['Жар', 'Fever'], w: 'температура горячий озноб fever temperature hot',
    red: ['трудно дышать, посинели губы, судороги, сыпь не бледнеет при нажатии, ребёнок вялый или его трудно разбудить', 'breathing is hard, lips turn blue, a seizure, a rash that does not fade when pressed, the child is floppy or hard to wake'],
    doc: ['Жар дольше 5 дней, ребёнок не пьёт или тебе просто неспокойно', 'Fever for more than 5 days, the child does not drink, or you simply feel uneasy'],
    ask: [YEARS, { id: 'temp', q: ['Какая температура?', 'What is the temperature?'], o: [['lo', 'Ниже 38', 'Below 38'], ['38', '38 и выше', '38 or more'], ['39', '39 и выше', '39 or more'], ['no', 'Не мерили', 'Not measured']] }],
    danger: (a) => (a.age === 'm3' && (a.temp === '38' || a.temp === '39') ? { l: 'now', t: NOW, d: ['У малыша до 3 месяцев температура 38 и выше может быть опасной, даже если других признаков нет.', 'In a baby under 3 months a temperature of 38 or more can be dangerous even without other signs.'] }
      : a.age === 'm6' && a.temp === '39' ? { l: 'now', t: NOW, d: ['В 3–6 месяцев температура 39 и выше требует врача сразу.', 'At 3–6 months a temperature of 39 or more needs a doctor at once.'] }
      : a.age === 'm3' && a.temp === 'no' ? { l: 'today', t: ['Измерь температуру сейчас', 'Measure the temperature now'], d: ['Если у малыша до 3 месяцев 38 и выше, врач нужен сразу.', 'If a baby under 3 months has 38 or more, a doctor is needed at once.'] } : null),
    say: ['fever', 'cure'], do: [['drop', ['Пить чаще', 'Drink often'], ['маленькими глотками. Малыша чаще прикладывать к груди', 'in small sips. Offer a baby the breast more often']], ['baby', ['Не кутать', 'Do not wrap up'], ['лёгкая одежда, в комнате прохладно', 'light clothes, a cool room']], ['fever', ['Жаропонижающее', 'Fever medicine'], ['если ребёнку плохо: по возрасту, по инструкции или как сказал врач. Аспирин детям нельзя', 'if the child feels unwell: by age, by the leaflet or as the doctor said. No aspirin for children']]],
    note: [['А как же вода?', 'What about water?'], ['Хадис верен. Но обтирать ребёнка врачи сегодня не советуют: он может начать дрожать, и станет хуже. Пить воду можно и нужно, а остальное решает врач.', 'The hadith is authentic. But doctors today do not advise sponging a child: they may start to shiver and feel worse. Drinking water is good and needed; the rest is for the doctor to decide.']],
    duas: ['heal', 'rabb', 'child'], rem: [] },
  { s: 'kashel', g: 'kid', ic: 'cough', t: ['Кашель и простуда', 'Cough and cold'], w: 'насморк сопли горло cough cold runny nose',
    red: ['трудно или очень часто дышит, втягивается кожа между рёбрами, посинели губы, подавился', 'breathing is hard or very fast, the skin pulls in between the ribs, lips turn blue, the child has choked on something'],
    doc: ['Кашель дольше 3 недель, жар держится, болит ухо или грудь', 'A cough for more than 3 weeks, fever that stays, ear or chest pain'],
    ask: [YEARS, BREATH], danger: (a) => (a.br === 'bad' ? { l: 'now', t: NOW, d: ['Когда ребёнку тяжело дышать, домашние средства не подходят.', 'When a child struggles to breathe, home remedies are not the answer.'] } : a.age === 'm3' ? { l: 'today', t: TODAY, d: ['У малыша до 3 месяцев кашель лучше сразу показать врачу.', 'In a baby under 3 months a cough is best shown to a doctor straight away.'] } : null),
    say: ['three', 'throat'], do: [['drop', ['Тёплое питьё', 'Warm drinks'], ['часто и понемногу', 'often and in small amounts']], ['jar', ['Ложечка мёда', 'A little honey'], ['в тёплом питье. Только детям старше года', 'in a warm drink. Only for children over 1 year'], 'y1'], ['air', ['Прохладный воздух', 'Cool air'], ['проветрить комнату и не курить рядом', 'air the room and no smoking nearby']], ['stop', ['Без сиропов наугад', 'No random syrups'], ['до 6 лет аптечные средства от кашля только по совету врача', 'under 6 years cough medicines only on a doctor’s advice']]],
    duas: ['heal', 'rabb', 'child'], rem: ['med', 'kyst'] },
  { s: 'zhivot-u-rebyonka', g: 'kid', ic: 'belly', t: ['Боль в животе и понос', 'Tummy pain and diarrhoea'], w: 'болит живот рвота тошнота понос stomach vomiting',
    red: ['кровь в стуле, рвота зелёная или с кровью, сильная боль не проходит, ребёнок сонный, запали глаза', 'blood in the stool, green or bloody vomit, strong pain that does not go, the child is drowsy, sunken eyes'],
    doc: ['Понос дольше 7 дней, рвота дольше 2 дней, мало мокрых подгузников', 'Diarrhoea for more than 7 days, vomiting for more than 2 days, few wet nappies'],
    ask: [YEARS, { id: 'dr', q: ['Пьёт и ходит в туалет?', 'Drinking and passing urine?'], o: [['ok', 'Да, как обычно', 'Yes, as usual'], ['bad', 'Почти нет', 'Hardly']] }],
    danger: (a) => (a.dr === 'bad' ? { l: 'now', t: NOW, d: ['Ребёнок быстро теряет воду. Это опасно, особенно для маленьких.', 'The child is losing water quickly. This is dangerous, above all for the little ones.'] } : a.age === 'm3' || a.age === 'm6' ? { l: 'today', t: TODAY, d: ['Малыши до полугода обезвоживаются быстрее.', 'Babies under six months lose water faster.'] } : null),
    say: ['honeyB'], do: [['drop', ['Раствор из аптеки', 'Rehydration solution'], ['для питья при поносе, по глотку каждые несколько минут', 'from the pharmacy, a sip every few minutes']], ['baby', ['Грудь или смесь', 'Breast milk or formula'], ['как обычно, не отменять', 'as usual, do not stop']], ['stop', ['Без сока и газировки', 'No juice or fizzy drinks'], ['от них понос сильнее', 'they make diarrhoea worse']]],
    note: [['А как же мёд?', 'What about honey?'], ['Хадис о мёде достоверный, он о взрослом человеке. Ребёнку сначала раствор и врач, до года мёд нельзя совсем.', 'The hadith on honey is authentic and is about a grown man. For a child the solution and the doctor come first; under 1 year honey is not allowed at all.']],
    duas: ['pain', 'heal', 'rabb'], rem: ['med', 'talbina'] },
  { s: 'ispugalsya', g: 'kid', ic: 'sleep', t: ['Не спит, испугался', 'Cannot sleep, frightened'], w: 'плачет ночью страх кошмар сон не спит night fear crying',
    red: ['ребёнка трудно разбудить, судороги, во сне останавливается дыхание', 'the child is hard to wake, has a seizure, stops breathing in sleep'],
    doc: ['Громко храпит каждую ночь, страхи длятся неделями, плачет от боли', 'Loud snoring every night, fears that last for weeks, crying from pain'],
    say: ['protect', 'quls'], do: [['heart', ['Обнять и сказать', 'Hug and say'], ['«Я рядом, Аллах нас бережёт»', '“I am here, Allah is taking care of us”']], ['book', ['Три суры', 'Three surahs'], ['аль-Ихлас, аль-Фаляк, ан-Нас: подуть на ладони и провести по телу', 'al-Ikhlas, al-Falaq, an-Nas: blow on your palms and pass them over the body']], ['sleep', ['Тихий вечер', 'A quiet evening'], ['за час до сна без экранов, ложиться в одно время', 'no screens for an hour before sleep, bed at the same time']]],
    duas: ['child', 'fear'], rem: [] },
  { s: 'uho', g: 'kid', ic: 'ear', t: ['Болит ухо', 'Earache'], w: 'ухо отит ear',
    red: ['ребёнок вялый, шея не сгибается, судороги', 'the child is floppy, has a stiff neck or a seizure'],
    doc: ['Боль дольше 3 дней, из уха течёт, жар, отёк за ухом, ребёнку меньше 2 лет и болят оба уха', 'Pain for more than 3 days, fluid from the ear, fever, swelling behind the ear, a child under 2 with both ears hurting'],
    say: ['hand', 'cure'], do: [['fever', ['Обезболить', 'Ease the pain'], ['детским средством по возрасту и по инструкции', 'with a children’s painkiller by age and by the leaflet']], ['warm', ['Тёплая салфетка', 'A warm cloth'], ['приложить снаружи, не горячую', 'on the outside, not hot']], ['stop', ['Ничего не капать', 'No drops'], ['ни масло, ни мёд, пока врач не посмотрит ухо', 'no oil or honey until a doctor has looked at the ear']]],
    duas: ['pain', 'heal', 'rabb'], rem: [] },
  { s: 'upal', g: 'kid', ic: 'fall', t: ['Упал, ушибся', 'Fell and got hurt'], w: 'ударился голова шишка синяк кровь fall bump bruise head',
    red: ['терял сознание, сонный и трудно разбудить, судороги, рвота, прозрачная жидкость или кровь из уха или носа, упал с большой высоты', 'passed out, is drowsy and hard to wake, has a seizure, vomits, clear fluid or blood from the ear or nose, fell from a height'],
    doc: ['Ребёнку меньше года и он ударился головой, рука или нога не двигается, рана глубокая', 'A baby under 1 year who hit the head, an arm or leg that does not move, a deep wound'],
    ask: [{ id: 'hd', q: ['Что было после удара?', 'What happened after the fall?'], o: [['ok', 'Поплакал и играет', 'Cried and plays again'], ['bad', 'Сонный, рвота или терял сознание', 'Drowsy, vomiting or passed out'], ['cut', 'Глубокая рана или не двигает рукой, ногой', 'Deep wound or a limb that does not move']] }],
    danger: (a) => (a.hd === 'bad' ? { l: 'now', t: NOW, d: ['После удара головой такие признаки проверяют в больнице сразу.', 'After a blow to the head these signs are checked in hospital at once.'] } : a.hd === 'cut' ? { l: 'today', t: TODAY, d: ['Рану и возможный перелом осматривают в тот же день. Прижмите рану чистой тканью.', 'A wound or a possible fracture is examined the same day. Press the wound with a clean cloth.'] } : null),
    say: ['sins', 'hand'], do: [['ice', ['Холод на 10 минут', 'Cold for 10 minutes'], ['через ткань, не на голую кожу', 'through a cloth, not on bare skin']], ['drop', ['Ранку промыть', 'Wash the scratch'], ['чистой водой и закрыть', 'with clean water and cover it']], ['eyeo', ['Смотреть 48 часов', 'Watch for 48 hours'], ['если ударился головой. Спать можно, но проверяй, что легко просыпается', 'if the head was hit. Sleep is fine, but check that the child wakes easily']]],
    duas: ['pain', 'rabb', 'heal'], rem: [] },

  { s: 'golova', g: 'adult', ic: 'head', t: ['Болит голова', 'Headache'], w: 'мигрень давление голова migraine head',
    red: ['боль внезапная и самая сильная в жизни, перекосило лицо, слабеет рука, путается речь, шея не сгибается, плохо видно, боль после удара', 'the pain is sudden and the worst ever, the face droops, an arm is weak, speech is confused, the neck is stiff, sight is poor, or it came after a blow'],
    doc: ['Болит часто или всё сильнее, обычные средства не помогают', 'It hurts often or more and more, usual medicines do not help'],
    ask: [{ id: 'hs', q: ['Как началась боль?', 'How did the pain start?'], o: [['ok', 'Постепенно, как бывало', 'Slowly, as before'], ['bad', 'Внезапно, самая сильная в жизни', 'Suddenly, the worst ever'], ['nerv', 'Немеет рука или путается речь', 'A numb arm or confused speech']] }],
    danger: (a) => (a.hs === 'bad' || a.hs === 'nerv' ? { l: 'now', t: NOW, d: ['Так может начинаться инсульт или другая опасная болезнь. Важна каждая минута.', 'This may be the start of a stroke or another dangerous illness. Every minute matters.'] } : null),
    say: ['headCup', 'hand'], do: [['drop', ['Стакан воды', 'A glass of water'], ['и поесть, если давно без еды', 'and some food if you have not eaten']], ['sleep', ['Тишина и темнота', 'Quiet and dark'], ['полежать 20–30 минут без телефона', 'lie down for 20–30 minutes without the phone']], ['fever', ['Обычное обезболивающее', 'A usual painkiller'], ['по инструкции и не каждый день', 'by the leaflet and not every day']]],
    note: [['А хиджама?', 'And cupping?'], ['Она есть в сунне. Делает её только обученный специалист со стерильными инструментами, дома нельзя.', 'It is in the Sunnah. It is done only by a trained specialist with sterile tools, never at home.']],
    duas: ['pain', 'rabb'], rem: ['hidzhama'] },
  { s: 'prostuda', g: 'adult', ic: 'cough', t: ['Простуда и горло', 'Cold and sore throat'], w: 'грипп горло кашель насморк flu throat cough',
    red: ['трудно дышать, боль в груди, кашель с кровью, не получается глотать слюну, путаются мысли', 'breathing is hard, chest pain, coughing blood, unable to swallow saliva, confusion'],
    doc: ['Не легче за 10 дней, кашель дольше 3 недель, жар вернулся', 'No better in 10 days, a cough for more than 3 weeks, the fever came back'],
    say: ['three', 'cure'], do: [['jar', ['Тёплое питьё с мёдом', 'A warm drink with honey'], ['мёд смягчает горло', 'honey soothes the throat']], ['sleep', ['Отдых', 'Rest'], ['лечь раньше: тело имеет на тебя право', 'go to bed earlier: your body has a right over you']], ['air', ['Беречь других', 'Protect others'], ['мыть руки, проветривать, больным не ходить в гости', 'wash hands, air the room, do not visit people while ill']]],
    duas: ['pain', 'heal'], rem: ['med', 'chyornyy-tmin', 'kyst'] },
  { s: 'zheludok', g: 'adult', ic: 'belly', t: ['Живот и желудок', 'Stomach'], w: 'изжога тошнота живот понос запор stomach heartburn',
    red: ['резкая сильная боль, твёрдый живот, рвота с кровью или чёрный стул, боль отдаёт в грудь или руку', 'sudden strong pain, a hard belly, vomiting blood or black stool, pain that spreads to the chest or arm'],
    doc: ['Болит дольше нескольких дней или возвращается, худеешь без причины', 'It hurts for more than a few days or comes back, you lose weight for no reason'],
    say: ['third', 'honeyB'], do: [['bowl', ['Есть меньше', 'Eat less'], ['треть желудка еде, треть воде, треть дыханию', 'a third for food, a third for water, a third for breath']], ['drop', ['Пить понемногу', 'Drink little by little'], ['при поносе аптечный раствор для питья', 'with diarrhoea, a rehydration solution']], ['warm', ['Простая еда', 'Simple food'], ['каша, рис, тальбина. Без жирного и острого', 'porridge, rice, talbina. Nothing greasy or spicy']]],
    duas: ['pain', 'rabb'], rem: ['med', 'talbina'] },
  { s: 'telo', g: 'adult', ic: 'body', t: ['Боль в теле', 'Body pain'], w: 'спина суставы ноги мышцы шея back joints muscles pain',
    red: ['давит в груди и отдаёт в руку или челюсть, внезапная слабость или онемение, боль в спине и не чувствуешь, как идёшь в туалет', 'pressure in the chest that spreads to the arm or jaw, sudden weakness or numbness, back pain with loss of bladder or bowel control'],
    doc: ['Одна нога отекла и горячая, боль после травмы, не проходит несколько недель', 'One leg is swollen and hot, pain after an injury, it lasts for several weeks'],
    say: ['hand', 'sins'], do: [['body', ['Двигаться понемногу', 'Move a little'], ['лежать весь день при боли в спине хуже', 'lying all day makes back pain worse']], ['warm', ['Тепло или холод', 'Warmth or cold'], ['свежий ушиб холодом, старую боль теплом', 'cold for a fresh bruise, warmth for an old pain']], ['oil', ['Лёгкий массаж', 'A light massage'], ['с оливковым маслом, если кожа целая', 'with olive oil, if the skin is not broken']]],
    duas: ['pain', 'rabb'], rem: ['maslo', 'hidzhama'] },
  { s: 'bessonnica', g: 'adult', ic: 'sleep', t: ['Бессонница', 'Insomnia'], w: 'не спится сон ночь sleep night',
    red: ['приходят мысли причинить себе вред', 'thoughts of harming yourself come'],
    doc: ['Плохо спишь несколько недель и это мешает жить', 'You sleep badly for several weeks and it affects your life'],
    say: ['side', 'quls'], do: [['drop', ['Омовение', 'Wudu'], ['и лечь на правый бок', 'and lie on your right side']], ['book', ['Аят аль-Курси и три суры', 'Ayat al-Kursi and three surahs'], ['аль-Ихлас, аль-Фаляк, ан-Нас', 'al-Ikhlas, al-Falaq, an-Nas']], ['sleep', ['Телефон в другой комнате', 'Phone in another room'], ['после Аср без кофе, вставать в одно время', 'no coffee after Asr, get up at the same time']]],
    duas: ['bed', 'fear', 'worry'], rem: [] },
  { s: 'ustalost', g: 'adult', ic: 'tired', t: ['Усталость и слабость', 'Tiredness and weakness'], w: 'нет сил устала устал слабость tired weak exhausted',
    red: ['слабость внезапная, с болью в груди, одышкой или обмороком', 'the weakness is sudden, with chest pain, breathlessness or fainting'],
    doc: ['Нет сил несколько недель, худеешь, обильные месячные, всё время хочется пить', 'No strength for several weeks, weight loss, heavy periods, constant thirst'],
    say: ['fatima', 'sins'], do: [['beads', ['Тасбих Фатимы перед сном', 'The tasbih of Fatimah'], ['33, 33 и 34 раза', '33, 33 and 34 times before sleep']], ['sleep', ['Лечь после Иша', 'Sleep after Isha'], ['хотя бы три вечера подряд', 'at least three evenings in a row']], ['bowl', ['Поесть нормально', 'Eat properly'], ['каша, финики, вода. Не только чай', 'porridge, dates, water. Not only tea']], ['heart', ['Попросить о помощи', 'Ask for help'], ['дела дома делят, это тоже сунна', 'housework is shared, that is the Sunnah too']]],
    duas: ['worry', 'easy'], rem: ['adzhva', 'talbina'] },

  { s: 'beremennost', g: 'mom', ic: 'mom', t: ['Беременность: дуа и спокойствие', 'Pregnancy: dua and calm'], w: 'беременна токсикоз роды pregnant birth',
    red: ['идёт кровь, малыш шевелится меньше или перестал, сильная головная боль или мушки в глазах, отекли лицо и руки, жар 38, отошли воды раньше срока', 'bleeding, the baby moves less or has stopped, a severe headache or spots before the eyes, swollen face and hands, a fever of 38, waters breaking early'],
    doc: ['Рвота не даёт есть и пить, болит внизу живота, жжёт при мочеиспускании', 'Vomiting that does not let you eat or drink, pain low in the belly, burning when passing urine'],
    say: ['mother', 'fastOff'], do: [['heart', ['Отдыхать без вины', 'Rest without guilt'], ['то, что тебе тяжело, видит Аллах', 'Allah sees how hard it is']], ['stop', ['Травы только с врачом', 'Herbs only with a doctor'], ['чёрный тмин в больших количествах, кыст и хиджама при беременности не подходят', 'large amounts of black seed, costus and cupping are not for pregnancy']], ['book', ['Коран рядом', 'Quran nearby'], ['любая сура, от которой спокойно. Особой суры «для лёгких родов» в достоверных хадисах нет', 'any surah that calms you. Authentic hadith do not name a special surah “for easy birth”']]],
    note: [['Пост в Рамадан', 'Fasting in Ramadan'], ['Если пост вредит тебе или малышу, есть облегчение. Как восполнить, спроси у имама.', 'If fasting harms you or the baby, there is an ease. Ask an imam how to make up for it.']],
    duas: ['easy', 'worry', 'child'], rem: [] },
  { s: 'posle-rodov', g: 'mom', ic: 'baby', t: ['После родов', 'After birth'], w: 'роды кровь слабость грусть postpartum birth',
    red: ['прокладка промокает за час, жар 38, сильная головная боль, боль в груди, трудно дышать, мысли навредить себе или малышу', 'a pad soaks through in an hour, a fever of 38, a severe headache, chest pain, hard breathing, thoughts of harming yourself or the baby'],
    doc: ['Нога болит и отекла, шов краснеет, грустно дольше 2 недель', 'A leg is painful and swollen, stitches turn red, sadness for more than 2 weeks'],
    say: ['maryam', 'talbina'], do: [['bowl', ['Тёплая еда и вода', 'Warm food and water'], ['финики, каша, суп. Пусть готовит кто-то другой', 'dates, porridge, soup. Let someone else cook']], ['sleep', ['Спать вместе с малышом', 'Sleep when the baby sleeps'], ['днём тоже, но каждый в своей кровати', 'in the day too, each in their own bed']], ['heart', ['Говорить о грусти', 'Talk about sadness'], ['это не слабость веры. Скажи мужу, маме или врачу', 'it is not weak faith. Tell your husband, mother or doctor']]],
    note: [['Что можно без намаза', 'Without the prayer'], ['Дуа, зикр и азкары можно читать и в эти дни.', 'Dua, dhikr and adhkar can be said on these days too.']],
    duas: ['worry', 'sad', 'child'], rem: ['talbina', 'adzhva'] },
  { s: 'kormlenie', g: 'mom', ic: 'heart', t: ['Кормление', 'Breastfeeding'], w: 'грудь молоко мастит лактация milk breast mastitis',
    red: ['малыш вялый, не просыпается есть, почти нет мокрых подгузников', 'the baby is floppy, does not wake to feed, has hardly any wet nappies'],
    doc: ['Грудь горячая, красная и болит, и за сутки не легче, или у тебя жар', 'The breast is hot, red and painful and no better within a day, or you have a fever'],
    say: ['feed', 'fastOff'], do: [['drop', ['Стакан воды рядом', 'Water nearby'], ['каждый раз, когда кормишь', 'every time you feed']], ['baby', ['Не бросать резко', 'Do not stop suddenly'], ['при застое кормить дальше, это помогает', 'with a blocked breast keep feeding, it helps']], ['stop', ['Без мёда для малыша', 'No honey for the baby'], ['до года ни на соску, ни на губы', 'under 1 year not on a dummy or lips']]],
    note: [['Если не получается', 'If it does not work out'], ['Смесь не делает тебя плохой мамой. В том же аяте сказано: «Душе не поручается сверх её сил».', 'Formula does not make you a bad mother. The same verse says: “No soul is burdened beyond its capacity.”']],
    duas: ['child', 'easy'], rem: ['talbina'] },

  { s: 'trevoga', g: 'soul', ic: 'heart', t: ['Тревога и печаль', 'Worry and sadness'], w: 'депрессия паника стресс грусть страх anxiety panic stress',
    red: ['не хочется жить или приходят мысли навредить себе. Позвони близкому прямо сейчас, не оставайся в одиночестве', 'you do not want to live or think of harming yourself. Call someone close right now, do not stay alone'],
    doc: ['Тяжело дольше 2 недель, не спишь, не ешь, ничего не радует', 'It has been heavy for more than 2 weeks, you do not sleep or eat, nothing brings joy'],
    say: ['hearts', 'worry'], do: [['air', ['Выдох длиннее вдоха', 'Breathe out longer'], ['пять раз, медленно', 'five times, slowly']], ['drop', ['Омовение и два ракаата', 'Wudu and two rak‘ahs'], ['и говорить с Аллахом своими словами', 'and speak to Allah in your own words']], ['chat', ['Сказать одному человеку', 'Tell one person'], ['«Мне сейчас тяжело»', '“I am having a hard time”']]],
    note: [['Лечиться можно', 'Treatment is allowed'], ['Тревога и депрессия бывают болезнью, как и болезни тела. Врач или психолог не спорят с упованием на Аллаха.', 'Anxiety and depression can be an illness, like those of the body. A doctor or a psychologist does not contradict trust in Allah.']],
    duas: ['worry', 'sad', 'yunus'], rem: ['talbina'] },
  { s: 'sglaz', g: 'soul', ic: 'eyeo', t: ['Сглаз и защита дома', 'Evil eye and protection'], w: 'сглаз порча джинны рукья защита evil eye ruqyah jinn',
    red: ['человеку внезапно стало плохо: трудно дышать, судороги, потерял сознание. Сначала врач, рукья не вместо него', 'someone suddenly becomes very ill: hard breathing, a seizure, fainting. A doctor first, ruqyah does not replace one'],
    doc: ['Ребёнок не ест, худеет или плачет без остановки: причина чаще всего в теле', 'A child does not eat, loses weight or cries without stopping: the cause is most often in the body'],
    say: ['eye', 'baqara', 'quls'], do: [['book', ['Три суры утром и вечером', 'Three surahs morning and evening'], ['аль-Ихлас, аль-Фаляк, ан-Нас', 'al-Ikhlas, al-Falaq, an-Nas']], ['home', ['Аль-Бакара дома', 'Al-Baqarah at home'], ['можно по частям и вместе с чтецом', 'in parts is fine, together with a reciter']], ['stop', ['Без амулетов и «целителей»', 'No amulets or “healers”'], ['кто просит деньги и имя матери, тот не лечит по Корану', 'whoever asks for money and your mother’s name does not heal with the Quran']]],
    duas: ['child', 'fear'], rem: ['adzhva'] },
  { s: 'plohoy-son', g: 'soul', ic: 'sleep', t: ['Плохой сон', 'A bad dream'], w: 'кошмар приснилось сон nightmare dream',
    red: null, doc: ['Кошмары приходят много ночей подряд, особенно после пережитой беды', 'Nightmares come many nights in a row, above all after something hard you went through'],
    say: ['dream', 'side'], do: [['air', ['Подуть влево три раза', 'Blow to the left three times'], ['и попросить у Аллаха защиты', 'and seek refuge with Allah']], ['sleep', ['Лечь на другой бок', 'Turn to the other side'], ['так учил Пророк ﷺ (Муслим 2262)', 'as the Prophet ﷺ taught (Muslim 2262)']], ['stop', ['Никому не пересказывать', 'Do not retell it'], ['и не искать толкование в интернете', 'and do not look for its meaning online']]],
    duas: ['dream', 'fear'], rem: [] },
  { s: 'gore', g: 'soul', ic: 'tear', t: ['Горе и утрата', 'Grief and loss'], w: 'умер смерть похороны утрата death died funeral',
    red: ['не хочется жить. Позвони близкому прямо сейчас', 'you do not want to live. Call someone close right now'],
    doc: ['Проходят недели, а ты не ешь, не спишь и не можешь ничего делать', 'Weeks pass and you do not eat, sleep or manage anything'],
    say: ['tears', 'talbina'], do: [['tear', ['Плакать можно', 'You may cry'], ['слёзы это милость, а не слабость веры', 'tears are a mercy, not weak faith']], ['bowl', ['Тёплая еда', 'Warm food'], ['Аиша готовила скорбящим тальбину. Соседи приносят еду', '‘A’ishah cooked talbina for the grieving. Neighbours bring food']], ['heart', ['Садака и дуа за умершего', 'Sadaqa and dua'], ['это то, что ты ещё можешь ему подарить', 'for the one who died: it is what you can still give them']]],
    duas: ['loss', 'condole', 'hard'], rem: ['talbina'] },
  { s: 'naveshchayu', g: 'soul', ic: 'visit', t: ['Навещаю больного', 'Visiting the sick'], w: 'больница навестить посещение hospital visit',
    red: ['больному при тебе стало хуже: тяжело дышит, путается, теряет сознание', 'the person gets worse in front of you: hard breathing, confusion, fainting'],
    doc: ['Если у тебя простуда или жар, лучше позвони и приди позже', 'If you have a cold or a fever, call instead and come later'],
    say: ['garden', 'visit'], do: [['phone', ['Спросить, удобно ли', 'Ask if it is a good time'], ['и прийти ненадолго', 'and keep it short']], ['heart', ['Говорить доброе', 'Speak good words'], ['без страшных историй и советов против врача', 'no scary stories and no advice against the doctor']], ['bowl', ['Помочь делом', 'Help with something'], ['еда, дети, аптека', 'food, children, the pharmacy']]],
    duas: ['tahur', 'heal', 'rabb'], rem: ['talbina'] },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.s, c]));
/** The six tiles of each half of the first screen. */
export const TILES = { kid: ['zhar', 'kashel', 'zhivot-u-rebyonka', 'uho', 'ispugalsya', 'upal'], adult: ['golova', 'prostuda', 'zheludok', 'ustalost', 'trevoga', 'sglaz'] };

/** The remedies: who must not (first), what was said, how it is used at home. pos: its place on the cover. */
export const REMS = [
  { s: 'med', ic: 'jar', t: ['Мёд', 'Honey'], l: ['Горло, кашель, живот', 'Throat, cough, stomach'], no: ['Детям до года нельзя, даже каплю: опасность ботулизма. При диабете и аллергии сначала спроси врача.', 'Not for children under 1 year, not even a drop: risk of botulism. With diabetes or an allergy ask a doctor first.'], say: ['honeyQ', 'honeyB', 'three'],
    use: [['Кашель', 'Cough', 'ложечка в тёплом питье, детям старше года', 'a little in a warm drink, over 1 year of age'], ['Горло', 'Throat', 'рассосать медленно перед сном, потом почистить зубы', 'let it melt slowly before sleep, then brush your teeth'], ['Живот', 'Stomach', 'взрослому с тёплой водой. При поносе важнее раствор для питья', 'for an adult with warm water. With diarrhoea the rehydration solution matters more']] },
  { s: 'chyornyy-tmin', ic: 'seed', t: ['Чёрный тмин', 'Black seed'], l: ['Семена и масло', 'Seeds and oil'], no: ['При беременности не принимать как лекарство. С таблетками от диабета, давления и для разжижения крови только после врача. Детям не давать без врача.', 'Not as a medicine in pregnancy. With tablets for diabetes, blood pressure or blood thinning only after a doctor. Not for children without a doctor.'], say: ['black'],
    use: [['В еду', 'In food', 'щепотка семян в хлеб, салат или кашу', 'a pinch of seeds in bread, salad or porridge'], ['С мёдом', 'With honey', 'немного молотых семян, если врач не против', 'a little ground seed, if the doctor agrees']], note: ['Учёные объясняют слова «от всякой болезни» по-разному: многие говорят, что это о болезнях, для которых он подходит. Лекарства он не отменяет.', 'Scholars explain “every disease” in different ways: many say it means the illnesses it suits. It does not replace medicines.'] },
  { s: 'talbina', ic: 'bowl', t: ['Тальбина', 'Talbina'], l: ['Каша из ячменя, при печали и слабости', 'Barley porridge, for sorrow and weakness'], no: ['Нельзя при непереносимости глютена (целиакии): в ячмене он есть. Малышам до года без мёда.', 'Not with coeliac disease: barley contains gluten. For babies under 1 year without honey.'], say: ['talbina'],
    use: [['Как сварить', 'How to cook', '2 ложки ячменной муки на стакан воды или молока, помешивать 10 минут на слабом огне', '2 spoons of barley flour to a glass of water or milk, stir for 10 minutes on low heat'], ['Когда', 'When', 'больному, после родов, в дни печали', 'for the sick, after birth, in days of sorrow']] },
  { s: 'zam-zam', ic: 'drop', t: ['Вода зам-зам', 'Zamzam water'], l: ['Благословенная вода из Мекки', 'The blessed water of Makkah'], no: ['Пей ту, что привезли свои люди: в магазинах бывает подделка. Кому врач ограничил воду (сердце, почки), тот считает и её. Малышам смесь на ней не готовят.', 'Drink what your own people brought: shops may sell fakes. If a doctor limits your water (heart, kidneys), count it too. Not for a baby’s formula.'], say: ['zamzam'],
    use: [['Как пьют', 'How to drink', 'с именем Аллаха, правой рукой, с дуа о том, что нужно', 'in the name of Allah, with the right hand, with a dua for what you need']] },
  { s: 'adzhva', ic: 'date', t: ['Финики аджва', 'Ajwa dates'], l: ['Семь утром', 'Seven in the morning'], no: ['При диабете сначала спроси врача: в финиках много сахара. Маленьким детям без косточки и кусочками, чтобы не подавились.', 'With diabetes ask a doctor first: dates are rich in sugar. For small children without the stone and in pieces, so they do not choke.'], say: ['ajwa'],
    use: [['Утром', 'In the morning', 'семь штук до другой еды', 'seven, before other food'], ['Когда нет сил', 'When you are weak', 'с водой или молоком', 'with water or milk']], note: ['Это не противоядие: при отравлении сразу звони 112.', 'It is not an antidote: in a poisoning call 112 at once.'] },
  { s: 'maslo', ic: 'oil', t: ['Оливковое масло', 'Olive oil'], l: ['В еду и для кожи', 'In food and on the skin'], no: ['Не капать в ухо и не мазать ожог. Для кожи новорождённого и при экземе не подходит.', 'Do not drip it into the ear or put it on a burn. Not for a newborn’s skin or eczema.'], say: ['oil'],
    use: [['В еду', 'In food', 'вместо жирного соуса: в салат, кашу, на хлеб', 'instead of a heavy sauce: in salad, porridge, on bread'], ['Массаж', 'Massage', 'немного тёплого масла на уставшие плечи и ноги', 'a little warm oil on tired shoulders and legs']] },
  { s: 'sivak', ic: 'twig', t: ['Сивак', 'Siwak'], l: ['Чистота рта', 'A clean mouth'], no: ['Не делиться одним сиваком. Если дёсны кровят дольше недели, покажись стоматологу.', 'Do not share one siwak. If gums bleed for more than a week, see a dentist.'], say: ['siwak'],
    use: [['Когда', 'When', 'перед намазом, при пробуждении, перед чтением Корана', 'before prayer, on waking, before reading the Quran'], ['Вместе с пастой', 'With toothpaste', 'сивак не мешает чистить зубы щёткой с фтором', 'siwak goes well with a brush and fluoride toothpaste']] },
  { s: 'surma', ic: 'eyeo', t: ['Сурьма исмид', 'Ithmid kohl'], l: ['Для глаз, с осторожностью', 'For the eyes, with care'], no: ['Детям, беременным и кормящим не наносить. Во многих «сурьмах» с рынка нашли свинец, он опасен для мозга ребёнка.', 'Not for children, in pregnancy or when breastfeeding. Lead, which harms a child’s brain, was found in many market kohls.'], say: ['ithmid'],
    use: [['Если пользуешься', 'If you use it', 'только с проверкой на свинец и своей палочкой', 'only one tested for lead, and with your own stick'], ['Болит глаз', 'A sore eye', 'не сурьма, а врач', 'not kohl but a doctor']] },
  { s: 'kyst', ic: 'root', t: ['Кыст (костус)', 'Costus'], l: ['Корень, о котором сказано в сунне', 'A root named in the Sunnah'], no: ['Нельзя беременным, кормящим и детям. Под его именем продают и ядовитые для почек корни. Без врача не принимать.', 'Not in pregnancy, when breastfeeding or for children. Roots that poison the kidneys are sold under its name. Do not take it without a doctor.'], say: ['best', 'seven'],
    use: [['Только со знающим', 'Only with an expert', 'с врачом, который знает и травы, и твои болезни', 'with a doctor who knows both herbs and your illnesses']] },
  { s: 'hidzhama', ic: 'cup', t: ['Хиджама', 'Cupping (hijama)'], l: ['Только у обученного специалиста', 'Only by a trained specialist'], no: ['Дома не делать. Нельзя беременным, детям, при анемии, плохой свёртываемости и таблетках, разжижающих кровь, при болезни сердца без врача.', 'Never at home. Not in pregnancy, for children, with anaemia, clotting problems or blood thinners, or with heart disease without a doctor.'], say: ['three', 'headCup'],
    use: [['Как выбрать', 'How to choose', 'медицинское образование, одноразовые лезвия и банки, вопросы о здоровье до начала', 'medical training, single-use blades and cups, questions about your health before the start'], ['Сёстрам', 'For sisters', 'к женщине-специалисту', 'go to a woman specialist']] },
];
export const REM = Object.fromEntries(REMS.map((r) => [r.s, r]));

/** «Правда ли это?»: words people send each other, and what they really are. */
export const CLAIMS = [
  { t: SAID.black.t, g: 'ok', d: ['аль-Бухари 5688. Учёные объясняют «от всякой болезни» по-разному. Лекарства не отменяем.', 'al-Bukhari 5688. Scholars explain “every disease” in different ways. It does not replace medicines.'] },
  { t: SAID.talbina.t, g: 'ok', d: ['аль-Бухари 5417, Муслим 2216. Тальбина это каша из ячменя.', 'al-Bukhari 5417, Muslim 2216. Talbina is a barley porridge.'] },
  { t: SAID.treat.t, g: 'ok', d: ['ат-Тирмизи 2038, Абу Дауд 3855. Лечиться и ходить к врачу это сунна.', 'at-Tirmidhi 2038, Abu Dawud 3855. Seeking treatment and seeing a doctor is Sunnah.'] },
  { t: ['«Вино не лекарство, а болезнь»', '“Wine is not a cure but a disease”'], g: 'ok', d: ['Ибн Маджа 3500. Алкоголь «для лечения» не пьют.', 'Ibn Majah 3500. Alcohol is not drunk “as a cure”.'] },
  { t: ['«Не заставляйте больных есть»', '“Do not force the sick to eat”'], g: 'ok', dis: true, d: ['ат-Тирмизи 2040. Аль-Албани считал достоверным, Зубайр Али Заи слабым. Пить больному нужно всегда.', 'at-Tirmidhi 2040. Al-Albani graded it authentic, Zubair Ali Zai weak. The sick must always drink.'] },
  { t: ['«Если бы что-то лечило от смерти, это была бы сенна»', '“If anything could cure death, it would be senna”'], g: 'weak', d: ['ат-Тирмизи 2081. На этом хадисе совет не строим.', 'at-Tirmidhi 2081. We build no advice on this hadith.'] },
  { t: ['«Желудок — дом болезней, а диета — главное лекарство»', '“The stomach is the home of disease and diet is the best medicine”'], g: 'not', d: ['Приписывают врачу арабов аль-Харису ибн Каляде.', 'Attributed to the Arab physician al-Harith ibn Kaladah.'] },
];

/** «Очень плохо прямо сейчас?»: the signs when an ambulance is called. */
export const SOS = [
  ['Не дышит, задыхается, посинели губы', 'Not breathing, choking, blue lips'],
  ['Без сознания или трудно разбудить', 'Unconscious or hard to wake'],
  ['Судороги', 'A seizure'],
  ['Давит в груди, отдаёт в руку, шею или челюсть', 'Pressure in the chest that spreads to the arm, neck or jaw'],
  ['Перекосило лицо, слабеет рука, путается речь', 'The face droops, an arm is weak, speech is confused'],
  ['Сильное кровотечение, которое не останавливается', 'Heavy bleeding that does not stop'],
  ['Сыпь не бледнеет, если прижать стаканом', 'A rash that does not fade under a glass'],
  ['Отёк лица или горла после еды, укуса, лекарства', 'Swelling of the face or throat after food, a sting or a medicine'],
  ['Проглотил таблетки, батарейку, химию', 'Swallowed tablets, a battery or chemicals'],
];

/** Who the card is for has a baby under a year: honey is hidden. */
export const under1 = (a) => a.age === 'm3' || a.age === 'm6' || a.age === 'y1';
/** Search in the words of a mother: «болит живот», «не спит», «кашель». */
export function findTibb(q, i = 0) {
  const ws = q.toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter((w) => w.length > 2 && !/^(болит|болят|боль|the|has|при|что|делать|ребенка|ребенок)$/.test(w)).map((w) => (w.length > 4 ? w.replace(/[аяоеиыуюьй]+$/, '') : w));
  const all = q.toLowerCase().replace(/ё/g, 'е').trim();
  const hit = (s) => { const x = s.toLowerCase().replace(/ё/g, 'е'); return ws.length ? ws.every((w) => x.includes(w)) : all.length > 2 && x.includes(all.slice(0, 4)); };
  return { cards: CARDS.filter((c) => hit(`${c.t[0]} ${c.t[1]} ${c.w}`)), rems: REMS.filter((r) => hit(`${r.t[i]} ${r.l[i]}`)) };
}
