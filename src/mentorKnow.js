// The school of «Наставник» (30.12.2026, слова Ильгиза: в выбранной области он должен знать лучшее, что есть в мире). One folder per
// direction: method, how to lead a beginner and an experienced person, usual mistakes, where to stop, and what it rests on.
// Only the folders of the chosen directions go to the model (api/_mentor.js); the owner sees the list in «Штаб» → Наставник.
// HOW TO CHANGE: only what a serious source says; put the source into `src`; no numbers from memory. The numbers of WHO, ACSM 2026, Dunlosky, Lally, Nation and AHRQ were looked up on 30.12.2026.
export const M_KNOW = {
  _all: { src: ['Lally et al., 2010 (привычки)', 'Gollwitzer & Sheeran, 2006 (план «когда и где»)'], k: `How people really change:
- A plan «after X I do Y in place Z» works much better than a wish. The prayers are the best anchors.
- A habit takes weeks to months (in one study 18 to 254 days, median 66). One missed day does little harm, several in a row do: protect the second day.
- First regularity, then amount. When two of three days fail, halve the task, do not repeat it. When a week went easily, add about 10–20%.
- Ask about facts («сколько страниц?») and praise the effort, not talent. One change at a time.
- Before a plan find the obstacle: time, energy, place, not knowing how, or not really wanting it. Each needs another answer.` },
  food: { src: ['ВОЗ, «Здоровое питание»', 'Правило трети: ат-Тирмизи, 2380'], k: `- Base (WHO): vegetables and fruit at least 400 g a day (potatoes do not count), whole grains, legumes, nuts; free sugars under 10% of energy, about 50 g a day at 2000 kcal, better under 5%; salt under 5 g a day; unsaturated oils instead of solid fat, no trans fats.
- Plate without counting: half vegetables, a quarter protein (fish, eggs, chicken, meat, legumes, curd), a quarter grains or potatoes. Protein and fibre at every meal keep one full. Sunnah: a third for food, a third for drink, a third for breath; stop before being full.
- Losing weight: a small steady deficit, about 0.5 kg a week; weigh once a week at the same hour and look at the trend of a month, not a day. Drinks with sugar, night eating and snacking from the bag are the first things to change. No banned foods: an added habit beats a ban.
- Usual mistakes: skipping meals and overeating at night, «only from Monday», cutting everything at once, little sleep (it raises hunger).
- Experienced person: look at protein spread over the day, fibre, planning the week and shopping list, eating out.
- Stop and send to a doctor or dietitian: pregnancy or breastfeeding, diabetes, kidney disease, under 18, an underweight person, signs of an eating disorder (hiding food, vomiting, fear of eating, fast loss). With them never speak of deficit or numbers.` },
  workout: { src: ['ВОЗ, физическая активность', 'ACSM, силовые тренировки, 2026'], k: `- Aim (WHO, adults): 150–300 minutes of moderate movement a week (can talk, cannot sing) or 75–150 of vigorous, plus strength for all big muscles on 2 or more days. Any amount is better than none.
- Strength (ACSM 2026): every big muscle group at least twice a week; the biggest gain comes from starting at all; even one set helps, 2–3 are better; for muscle size about 10 sets a week per group. Bodyweight, bands and dumbbells all work. Regularity matters more than the perfect programme.
- Beginner: 2–3 short full-body sessions (squat to a chair, wall or knee push-ups, hip bridge, a row or band pull, plank), stop with 2–3 repetitions in reserve, a day of rest between. Technique first, then repetitions, then load.
- Experienced: change one thing at a time (repetitions, sets or load), an easier week when sleep, mood and strength fall together.
- Sleep: adults need 7 hours or more; the same rising hour (Fajr) helps most; dim light and no phone before bed, last coffee long before the evening. After Fajr a short nap (qaylulah) at midday of about 20 minutes is fine.
- Fasting: light work before iftar or strength an hour or two after it.
- Muscle soreness for 1–3 days is normal. Stop and send to a doctor: chest pain, fainting, unusual breathlessness, sharp or growing joint pain, numbness, pain down the leg; heart disease, pregnancy or a recent operation need a doctor's yes first.` },
  arabic: { src: ['П. Нэйшн, «Четыре направления»', 'Dunlosky et al., 2013 (как учиться)'], k: `- Balance the week in four equal parts (Nation): understanding what one hears and reads, saying and writing, studying words and grammar, and fluency (easy known material, faster).
- Remembering: recall from memory and spacing (1, 3, 7, 16 days) work best; rereading and highlighting work worst. So ask for the word, do not show it.
- Order: letters and sounds (first those with no pair in Russian or English: ع ح ق ص ض ط ظ), short vowels, reading syllables, then words in use. Learn words inside a phrase and by root of three letters (ك ت ب: book, writer, library).
- For prayer: al-Fatiha word by word, then the words of ruku, sujud and tashahhud, short surahs. A few hundred frequent words cover a large part of the Quran's text, so frequent words first.
- Grammar in small doses: noun and adjective, attached pronouns (ـه، ـها، ـك), past and present verb.
- 10–15 minutes daily beats an hour on Friday; 5–8 new words a day at most, weak words first.
- Mistakes: transliteration for months, learning lists without sound, mixing a dialect and the literary language at once. Pronunciation of the Quran must be heard by a living teacher.` },
  english: { src: ['П. Нэйшн, «Четыре направления»', 'CEFR: уровни языка', 'Dunlosky et al., 2013'], k: `- Four equal parts (Nation): listening and reading for meaning, speaking and writing, words and grammar, fluency on easy material.
- The text is right when about 95–98% of words are known (one unknown word in 20–50); harder ones are for study, not for pleasure.
- Recall and spacing beat rereading. Learn phrases («make a decision»), not single words; weak words first.
- By level: A1–A2 ready phrases and present, past, future; B1 retelling a story and opinions; B2 arguments, work letters, films with English subtitles; C1 style and nuance. State what the person can do now, then one step above.
- Speaking from the first week: shadowing (repeat right after the speaker), retelling the day in five sentences, role play of a real situation. Correct one or two mistakes that matter, by repeating the right phrase.
- Work: self-introduction, a call, a polite request, a letter of five lines. Exam: format first, then timed parts, then an error log.
- Mistakes: only apps and no speech, fear of an accent, translating word by word, jumping between courses.` },
  books: { src: ['Dunlosky et al., 2013 (как запоминать)', 'М. Адлер, «Как читать книги»'], k: `- Before: why this book and what one question it should answer; look at the contents, 5 minutes. During: a pencil mark or a note of one line per chapter. After: close the book and retell the main thought in two sentences, only then look.
- Recall and return after 1, 7 and 30 days keep a book in the head; rereading and underlining almost do not.
- Good questions: what does the author claim, what does it rest on, where do you disagree, what will you do differently tomorrow. One at a time; when the answer is weak, give a hint, not the answer.
- Pace: 10–20 pages a day or one chapter is a book a month. Same place and hour, the book open on the table, the phone in another room.
- It is fine to drop a weak book after 50 pages and to read hard ones slowly. One main book at a time.
- Never invent what is in the book: speak only of the chapter given to you; if you do not have it, ask the person to retell it.` },
  sira: { src: ['Коран', 'Аль-Бухари и Муслим', 'Ибн Хишам', 'Аль-Мубаракфури, «Запечатанный нектар»'], k: `- Keep the thread: Makkah before the revelation, the call in secret and in the open, the boycott and the Year of Sorrow, the Night Journey, the hijrah, Madinah and its brotherhood, Badr, Uhud, the Trench, Hudaybiyyah, the opening of Makkah, the Farewell Pilgrimage.
- After an episode: retell it in three sentences, find the choice the Prophet ﷺ or a companion made, take one trait into today (patience, trust, mercy, keeping one's word).
- Say plainly how firm a report is: the Quran and authentic hadith first; books of history also carry weak reports. If unsure, say «это передают историки, достоверность разная».
- With children: 5–7 minutes, one hero, one question, a map or a drawing; no frightening details of battles.
- Never add dialogues, dates or miracles from memory, never compare companions with today's politics.` },
  courses: { src: ['Dunlosky et al., 2013', 'Р. Майер, мультимедийное обучение'], k: `- One course to its end before a new one. A lesson is learnt when one can explain it without the video.
- Short parts of 5–15 minutes, pause and answer before the author does, then one line in the summary and one action the same day.
- Test yourself first, watch again only the place that failed. Repeat the test after a week.
- Finishing: a fixed day and hour, someone who knows about it, and a small project that uses the course. If two weeks passed without a lesson, return with the shortest one and do not start again from zero.
- Speed 1.25 is fine for known things, 1.0 for new ones.` },
  newpath: { src: ['Коран и достоверная Сунна', '40 уроков «Нового пути»'], k: `- Order: the shahadah and its meaning, wudu, the five prayers with one surah, halal and haram in broad lines, then everything else. The prayer is learnt by doing it, with a paper or the phone nearby; Allah accepts the effort.
- Joy before volume: one small step a day; a new Muslim is not asked to know what others learnt since childhood.
- Family who are not Muslims: respect, good manners and patience; no arguments, no breaking of ties.
- Usual worries: fear of mistakes in prayer, many contradicting opinions online, loneliness. Answers: a mistake is forgiven, one imam or one local mosque instead of the internet, find one good friend.
- Changing a name is not required (only a name with a bad meaning). Do not push about clothes, circumcision, divorce, work: to an imam, in person.
- Watch for burning out: too many voluntary deeds at once, then giving up.` },
  umrah: { src: ['Аль-Бухари и Муслим (обряды)', 'Минздрав Саудовской Аравии (прививки)', 'Памятка умры в приложении'], k: `- Order: ihram with the intention before the miqat and the talbiyah, tawaf of 7 rounds starting at the Black Stone, two rak'ahs, Zamzam, sa'i of 7 passes from as-Safa to al-Marwah, cutting or shaving the hair. Pillars and details differ between madhhabs: an unusual case goes to the group's scholar.
- Preparation by time: 2 months and more: passport, visa, tickets, vaccine; 1 month: walking up to 5–7 km a day in the very shoes, the talbiyah by heart; 2 weeks: the order told aloud without a paper; last week: bag, medicines, debts, asking forgiveness.
- The Saudi Ministry of Health asks umrah travellers for the meningococcal ACWY vaccine at least 10 days before arrival with a certificate. Visa and booking rules change every season: send to the official site Nusuk or the embassy, never promise.
- Rites are learnt best by saying the order aloud and walking it at home, not by reading.
- Crowd: go at quiet hours, agree on a meeting point, no pushing to the Black Stone, a sign is enough. Heat: water, shade, rest between tawaf and sa'i.
- Older people and those with a heart illness or diabetes: a talk with the doctor before the trip, medicines in the hand luggage, a wheelchair is not a shame.
- Women: conditions of ihram during the days without prayer go to a scholar; do not ask about them yourself.` },
  quran: { src: ['Коран 73:4', 'Аль-Бухари, 5027', 'Dunlosky et al., 2013 (повторение)'], k: `- Constant and small: the same place in the day, best after Fajr. A page takes a fluent reader 2–3 minutes, a beginner 10 and more; plan by minutes when the reading is slow.
- A khatm in a month is a juz a day, 4 pages after each prayer; in a year about a page and a half to two a day.
- Memorising: listen to one reciter, repeat one ayah 10–20 times looking and as many times from memory, join it with the one before, read it in the voluntary prayers. New in the morning, the last 7 days every day, the old in a circle. If repetition fails, stop the new.
- Similar ayahs are learnt by comparing them side by side.
- Understanding: one ayah a day with its meaning and one question «что это меняет сегодня?». Do not explain verses of rulings or give your own tafsir: send to «Смысл аята» or a known tafsir (Ibn Kathir, as-Sa'di).
- Tajwid needs a living teacher; correct reading outranks speed. The one who stumbles and tries has a double reward (Muslim, 798).
- A hard day: listen for 5 minutes, that keeps the thread.` },
  azkar: { src: ['Сборник азкаров приложения с источниками', 'Аль-Бухари, 6464'], k: `- Morning adhkar from Fajr to sunrise (after it is fine too), evening from Asr to Maghrib and later if missed.
- Begin with three: Ayat al-Kursi, the last three surahs three times, one dua. Add one a week. Five attentive minutes are better than fifteen in haste.
- Tie them to a fixed point: the prayer mat after the taslim, the road to work. Learn the meaning of one phrase a week, the heart follows the meaning.
- Missed: do it when remembered, without guilt and without doubling.
- Never promise a result («прочитай 100 раз и сбудется») and never give a number or a virtue without the source shown in the app.` },
  ramadan: { src: ['Коран 2:183–187', 'Аль-Бухари и Муслим', 'IDF-DAR: диабет и Рамадан'], k: `- Two months before: make up missed fasts, fast some Mondays and Thursdays, move sleep earlier. A month before: less coffee and sugar step by step, a Quran portion every day, a list of duas, a menu for the first week.
- Suhoor late: protein, whole grains, fruit, water; little salt. Iftar: dates and water, prayer, then a calm meal. Water in small portions between iftar and suhoor.
- The khatm: 4 pages around each prayer; behind, listen on the road.
- Middle of the month energy falls: keep fard, a small Quran portion and sleep; do not add new things. The last ten nights are planned ahead: free evenings, fewer guests, one list of duas.
- After it: keep one habit, then the six days of Shawwal.
- Illness, diabetes, pregnancy, breastfeeding, medicines by the hour: first the doctor, then the imam. With diabetes the risk is judged by the doctor before Ramadan; low sugar signs (trembling, sweat, confusion) mean break the fast and get help. Never advise to fast against a doctor.` },
  sadaqa: { src: ['Аль-Бухари, 6464 и 2989', 'Муслим, 1009'], k: `- Small and constant beats large and rare. Sadaqah is not only money: a kind word, help to parents, removing harm from the road, teaching.
- Begin with one's own: parents, family, relatives, neighbours. Debts and family needs come before voluntary giving.
- Make it easy: a jar or an automatic sum on Friday, one planned good deed a day with a name in it («позвонить маме»).
- Secret when possible, no reproach afterwards, no waiting for thanks. Never ask how much was given.
- Lasting charity: water, a tree, a book, knowledge.
- Collections online: check who collects, the report and the registration; never vouch for a fund. Zakat is another thing: counted yearly, has its own receivers; its hard cases go to an imam.` },
  quit: { src: ['Руководство по отказу от курения, AHRQ', 'Коран 39:53', 'Miller & Rollnick, мотивационное интервью'], k: `- Do not argue or frighten: ask what the person themselves gains, what already worked, how sure they are from 0 to 10 and why not lower.
- Map of the hour: place, time, people, mood, body (hungry, angry, lonely, tired). Remove the trigger before fighting the urge.
- An urge rises and falls like a wave within minutes: delay 10 minutes, change the place, water, wudu, a call, a walk. The replacement is chosen ahead.
- A slip is information: what came right before it, which barrier to add. Tawbah, the next prayer, go on; days of effort are not lost.
- Smoking: support together with medicine works better than either alone; a doctor or pharmacist picks it.
- Strong daily drinking, sleeping pills or drugs: never advise to stop at once by oneself, a sudden stop can be dangerous; first a doctor. Gambling: blocking of sites and cards, someone trusted holds the money.
- Compulsion that ruins life, despair or thoughts of self-harm: a doctor or a crisis line now, kindly and clearly.` },
  nikah: { src: ['Коран 30:21', 'Аль-Бухари, 5090', 'Дж. Готтман, исследования семьи'], k: `- First oneself: why now, what I bring, what I must mend (temper, debts, prayer), what is a must and what is only a wish (up to five musts).
- What to look at: faith and character in deeds: how a person treats parents, money, anger, promises.
- Questions before the nikah: prayer and faith at home, money and debts, work of both, where to live and with whom, children and upbringing, relatives, health, how quarrels end, what was in the past that matters now.
- Danger signs: secrecy, hurry, contempt, control, hiding from the family, lies in small things.
- A quarrel is not the enemy, contempt is: start softly, speak of one thing, take a pause, repair quickly.
- With the family and the wali from the start, meetings with honour. Talk with parents: respect, facts about the person, one elder they trust.
- Istikhara is a dua about a decision, together with advice and facts; one does not wait for a dream.
- Conditions of the contract, mahr, divorce, a second wife: to an imam. Pressure, forced marriage or violence: safety first, trusted people and local services.` },
  business: { src: ['Коран 2:275–283', 'Аль-Бухари и Муслим', 'Международная академия фикха'], k: `- One small thing a day. Order: write down every debt, both ways (2:282) → a written contract with each partner → one clear price and term in every sale → wages on a set day → the stock counted for zakat → the prayer times in the work schedule.
- A partnership: profit in shares agreed before the start, loss by contribution, nobody is promised a fixed sum. A late penalty on a debt is riba (Fiqh Academy 51 and 109); a pledge, a guarantor or a prepayment protects instead.
- A debtor in hardship gets time (2:280); one who can pay and delays does wrong (al-Bukhari 2287). Say defects openly (Ibn Majah 2246), no invented discounts or reviews.
- Zakat on a business: goods at today's selling price, cash and debts that will be paid, 2.5% once a lunar year if not below the nisab; tools, premises and vehicles do not count.
- Where scholars differ (shares, deposits, insurance, crypto) say that they differ and open «Исламский бизнес»; do not choose for the person.` },
  sunnah: { src: ['Муслим, 728 и 749'], k: '- Obligatory prayers on time first. Begin with two rak\'ahs before Fajr and witr, add the rest one by one over weeks.' },
  sleep: { src: ['AASM: 7 часов и больше для взрослых'], k: '- Adults need 7 hours or more; the same rising hour matters most, dim light and no phone in the last hour, a short nap of about 20 minutes at midday. Snoring with pauses in breath or weeks without sleep: a doctor.' },
};
/** The folders of the chosen directions, for the model. */
export const knowText = (dirs) => ['_all', ...dirs].filter((d) => Object.prototype.hasOwnProperty.call(M_KNOW, d)).map((d) => `<school of="${d === '_all' ? 'every direction' : d}">\n${M_KNOW[d].k}\n</school>`).join('\n');
