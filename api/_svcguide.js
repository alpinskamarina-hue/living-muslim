// What the assistant knows about each service in depth (05.12.2026, Nasim: «помощник должен знать всё о том сервисе,
// в котором он находится, вдоль и поперёк»). Sent with the question when the person asks from a service page
// (living-muslim.app/<service>, api/_guest.js) or from a section of the app (api/ask.js, the last section opened).
// Screen names are the Russian ones people see; English in brackets. Keep it true to the screens: when a screen
// changes, change its guide here.

const G = {};

G.nikah = `НИКАХ (Nikah; living-muslim.app/nikah, in the app Сервисы → Никах). A path to marriage by the sunnah, private and without names.
Tabs: «Сегодня», «Анкеты», «Знакомства», «Мой никах».
- A paid service that is free for now, while it is being developed: the page in «Сервисы» and the «Мой никах» tab say so. No price is set; people will be told in advance.
- «Сегодня»: who waits for an answer, the next step, new profiles nearby, a tip of the day.
- «Анкеты»: profiles of sisters or brothers, up to 10 new a day; «Фильтры» (country, distance, age, madhhab, children, second wife, verified photo), order «По совпадению» / «Поближе» / «Новые». Choosing a country removes the distance limit.
- «Знакомства»: when both said «да», a room opens here in the app, not a phone number: 10 questions in turn, then free talk, then «Этапы»: meeting of families (date and place, the wali approves) → istikhara → nikah. Phone numbers and links do not pass; contacts open only when both press «Обменяться контактами». A room with 14 days of silence closes by itself; «Не сложилось» closes it gently. One acquaintance at a time.
- The wali reads the room, sees who is interested and approves the meeting («Я вали»).
- «Мой никах»: own profile and its state, and the tools: «Готов ли я?» test (12 questions), «Вопросы семьям», «Истихара» (the answer need not come in a dream), «Чек-лист никаха» (mahr, wali, two witnesses, imam, walima).
- Every new profile is checked by the moderator before others see it. If a card «Проверка 18+» appears, it asks for a live selfie only to make sure the person is an adult; the selfie does not go into the profile.
- Анкета (needs sign-in, free, Google or email), 5 steps: «Обо мне» (who is looking: «Брат, ищу жену» / «Сестра, ищу мужа», age, height, marital status, children, country and city, origin, languages), «Вера» (prayer is the only required field, Quran, madhhab, how I dress), «Жизнь» (education, work, relocation, character in 3 words, a few lines about myself without contacts), «Кого ищу» (age range, how far: my city / up to 100 km / my country / whole world, what matters in a spouse, children, wife's work after nikah, children from a previous marriage, second wife: a sister answers whether she is ready; a brother looking for a second wife never sees sisters who answered «не готова»), «Вали, фото и кто видит».
- Wali for a sister: «Со мной вали» (choose from her circles or invite by a link that works 7 days for one person; the profile is shown only after the wali confirms, «Интересна» goes to her and the wali; families talk through the wali) or «Решаю сама» (in the Hanafi madhhab an adult woman may conclude nikah herself; in the Shafi'i, Maliki and Hanbali madhhabs a wali is required). Up to 5 trusted people (e.g. an imam) can be added.
- Photo: none, «Размыто» (blurred until she or he opens it to the one who pressed «Интересна») or «Видно»; every photo carries the viewer's nickname as a watermark. Contact (wali's phone or Telegram) is shown only after both press «Обменяться контактами».
- Profiles nearby: only people who filled in their own profile and accepted the rules see others; only an approximate distance by city (the city comes from «Время намаза»); at most 10 new profiles a day; nobody can write to a stranger: «Интересна»/«Интересен» → answer «да» → the room «Знакомство»; «Скрыть» and «Пожаловаться» on every profile, the service owner checks reports. Matching answers put the best profiles first.
- The profile can be changed, hidden, shown again or deleted in «Мой никах».
- «Поделиться анкетой»: a link /nikah/a/<код> without name or contacts (photo only if «Видно»), a story picture, «Показать в моих кругах» (there people know you by name; the circle gets a card «Ищет жену/мужа» with «Знаю подходящую»), counters (opened, filled a profile, «Интересна»), «Закрыть ссылку».
Help: explain each step, the rules about the wali by madhhab without a fatwa, what to ask the family, how istikhara is done; never help to bypass the wali or the privacy rules; serious fiqh questions → an imam.`;

G.books = `КНИГИ (Books; living-muslim.app/books, in the app Развитие → Книги). The person's own books plus ready retellings.
- «+ Добавить книгу»: PDF, EPUB or TXT from the phone; the file stays only on this device. On adding: «Как читать эту книгу?» → «Обычная книга» (just read it; advised for Islamic books, hadith, tafsir) or «С пересказом ИИ» (by chapters); «Что это за книга?» (Саморазвитие, Техническая, Бизнес, Исламская, Художественная); option «Сделать целью «Прочитать книгу»» (a goal by chapters or pages in Цели) or «Положить на полку». A book can be switched later: «✨ Сделать пересказ» / «📖 Читать без ИИ», «Убрать с полки». The 📎 in the assistant chat also puts a PDF or TXT on the shelf.
- Four tabs. «Сегодня»: the reading for the day in steps «Вспомнить» → «Читать» → «3 вопроса» → «Карточки», the goal «12 книг». «Полка»: one search on top (library, my books and the text inside my books), tabs «Библиотека» (free books, «Читать», «На полку») and «Мои книги», filter «Что показать» by «Кому» (Всем, Сёстрам, Семье, Детям) and «О чём»; ⋯ on a book: retelling, remove from the shelf. «Память»: cards that come back after 1 · 2 · 4 · 7 · 15 · 30 days, highlights, notes. «Спросить»: a question about any book on the shelf.
- Book with AI retelling: tabs «Главы», «Мои заметки», «Карточки». A chapter is retold when opened (20–40 seconds; needs sign-in): «Пересказ», «Главное» (the main idea and key points), «Схема» (a diagram for technical books), «Оригинал ›». Under it: «✎ Добавить свою заметку», «Поделиться главным», «✨ Спросить о главе» (asks the assistant). Cards for review: «Помню» / «Не помню», hard cards come back tomorrow, easy ones in a few days. Limit: 30 retellings a month; a scanned chapter without text cannot be retold, read the original. AI may be inaccurate: check important things in the original.
- Reader («Читать»): «Содержание и поиск» (chapters, «Закладки», «Заметки», «Поиск» by words), bookmark by the ribbon at the top right, select text with a finger → «В заметки», «Читать вслух», «Вид текста» (Белый/Сепия/Контраст, serif or not, font size, line spacing, «Крупный режим» for weak eyesight), «Как в книге» (the PDF page as is, with pictures; «Убрать пустые поля»). «Закончить» marks the reading habit (full or «Минимум»).
Help: how to add a book, which mode to choose, how to make it a goal, how retelling and cards work, why a chapter has no text (scan).`;

G.basket = `КОРЗИНА / ПОКУПКИ (Basket; living-muslim.app/basket, in the app Сервисы → Корзина). Shopping with a budget: you always see what you will pay at the till.
Tabs: «Поход» (a shopping trip), «Список» (what to buy), «Месяц» (spending for the month and a monthly limit).
- Start: «В магазин» → budget for this time (or «Своя сумма»), shop name (e.g. «Lidl у дома»), currency, optional «Дуа при входе на рынок» shown at the start → «Начать покупки». Items from «Список» are at hand during the trip.
- Add an item as you put it in the cart: «Голосом» (say «молоко 1,49, две штуки»), «Ценник» (photo of the price tag, AI reads it: check it; needs sign-in, daily photo limit), «Штрихкод» (shows whether the composition has haram ingredients by the same base as Халяль-сканер), «Вручную» (name, price, quantity, «Акция», «Скидка %», category). The total «Выйдет» updates; «Бюджет превышен» offers «Что можно отложить, чтобы уложиться» with items not from the list.
- At the till: «К оплате на кассе», «Округлить в садаку?» (round up and mark it as sadaqa: «Садака не уменьшает имущества», Muslim 2588), «Сверить с чеком» (a photo of the receipt finds double charges or wrong prices), «Завершить поход», then «Поделиться покупками».
- Shared family list: «Пригласить» makes a code/link (living-muslim.app/basket/<код>), up to 8 people, everyone sees what is already bought; joining needs sign-in; «Выйти из общего списка».
- «Месяц»: completed trips by category and a monthly limit; it can be a goal in Цели.
Help: how to start a trip, add items by voice or photo, stay within budget, invite family, what the halal mark on a barcode means (a hint, not a fatwa).`;

G.games = `ДЕТСКИЕ ИГРЫ (Kids' games; in the app Сервисы → the shelf «Семья и дом» → the big picture «Город света» → «Играть», or «Детские игры» → «Играть»; direct link living-muslim.app/app/?go=games). A tap on the picture itself opens the page of the game: pictures, what is inside, reviews, and «Играют», how many people play (it is not downloads, nothing is installed; the number is shown from 50 people on, before that «Новое»). To send it to somebody: «Поделиться» on that page → a circle or a person under «В Living Muslim», or WhatsApp, Telegram, the link, «Отправить картинкой». To tell other parents about it: the page living-muslim.app/games (English living-muslim.app/en/games) with pictures, voices and answers for parents; its button leads to the game. For now one game, «Город света», for ages 6–9. Open to everyone and free for now, no invitation and no sign-in. If a subscription comes later, we will say so in advance; never name a price.
- What it is: a little lantern brings light to a city. The child builds a mosque, brings a garden to life, raises a bridge and opens a market; then on the map come the daily task, the button Behind the palms (a new quarter) and the button Street. People, prophets and companions are not drawn, neighbours speak from their windows. No music, ads, chat or links, and no prices inside. One cannot lose: a mistake costs nothing, a hint comes by itself, finished steps are kept, one may leave in the middle.
- Voices: everything is read aloud by recorded voices, a storyteller, a grandfather and a grandmother; Arabic letters and words are spoken in Arabic. When the app is in English, the texts and the voices are English with the same city and coins; the game follows the language of the app. The button with the loudspeaker turns the sound off and on. No sound on an iPhone: check the silent switch and the volume.
- Behind the palms (opens when the mosque, the garden, the bridge and the market are built), one after another: the bakery (a half, a third and a quarter), the library (Arabic letters laid from right to left into words such as nur, salam, kitab), the observatory (the young moon that begins a month, the North Star, the needle of a compass to the Kaaba), the pier (balance, mirrors, a lighthouse; the boat never sinks), and the night of Ramadan. After it a wall of 30 lanterns: in Ramadan (from 8 February 2027 by the calendar) a small good deed every day; a missed lantern can be lit any later day of Ramadan.
- A short task every day when the four main places are built, about 3 minutes; a missed day puts nothing out.
- Coins: play coins only, 3 for a daily task, 10 for each new place. They buy decorations or go into the sadaqa box of the game. They cannot be bought or cashed out, no random prizes, no coins are given for prayer or good deeds.
- Street (when the four main places are built): lead the lantern with a finger, light the windows in the evening or give salam in the morning, a kitten walks along; the button with the sun or the moon changes the time of day.
- Episodes of the story, about 6 minutes each, on the street under Meet the caravan. They open by the calendar of the phone and stay open, one can begin with any of them and play each again: The lost kitten on Friday 8 January 2027, The dry well on 15 January, The honest merchant on 22 January. Each one tells the meaning of a hadith (al-Bukhari 2466, 2989, 2079). Later ones: say they are being made, never promise a date.
- The city is saved on the phone by itself; signed in, it is the same on all devices. Without signing in it stays on this phone only: cleaning the data of the browser empties it.
- The first opening downloads a few megabytes, the next ones start at once. It does not load: check the internet and tap «Играть» again; an old phone may draw it slowly, close other apps.
Help: where the game is, how to begin, what it teaches, why a place or an episode is still closed (what has to be built first, or its Friday), whether it is safe for a child, how not to lose the city.`;

G.prayer = `ВРЕМЯ НАМАЗА (Prayer times; living-muslim.app/prayer and /prayer/<город>, in the app the header of «Сегодня» and Профиль → Настройки → Время намазов).
- Today's five prayers plus sunrise for the person's city; times change by themselves every day; the next prayer is highlighted. «Не мой город? Определить ›» uses the phone's location; «Найти город» and «Другие города» choose any city in the world; city pages /prayer/<город> show today and the month.
- Settings: calculation method («Какой метод расчёта?»: Всемирная исламская лига (MWL), ISNA (North America), Египетское управление, Университет Карачи, Умм аль-Кура (Мекка), Дубай, Диянет (Турция) and others) and «Мазхаб для Асра» (Shafi'i/Maliki/Hanbali = earlier Asr, Hanafi = later Asr). A difference with Muslim Pro or the mosque is usually the method or the Asr madhhab, not the location. In the app there is also a correction in minutes for one's own mosque (Профиль → Настройки → Время намазов).
- Mosque QR posters /m/<код>: the prayer times of that mosque for today and the month.
- Links: «Мечети рядом ›», «Рамадан: посты, дуа и хатм ›», «Поделиться» (a card with today's times for the city).
- Sunrise (восход, шурук) stands between Фаджр and Зухр in every list: «Сегодня», Сервисы → Время намаза, Профиль → Настройки → Время намазов and Азан. It is not a prayer: no mark, no adhan.
- In the app: tap a prayer on «Сегодня» to mark it (on time, second tap late, third clears); Азан with reciters and reminders in Профиль → Азан / Напоминания.
Help: which method to pick for their country (Europe often MWL or the local mosque's method, Turkey Diyanet, Gulf Umm al-Qura, North America ISNA), why Asr differs, how to fix wrong times.`;

G.qibla = `КИБЛА (Qibla; living-muslim.app/qibla, in the app the chip «Кибла» on «Сегодня», also in Сафар).
- A compass on the phone that points to the Kaaba from any place, without signing in; the direction in degrees and the distance to Mecca. The browser asks for location and, on iPhone, for motion/orientation access.
- Accuracy tips: hold the phone flat, away from metal and magnets (cases with magnets, cars), calibrate by moving the phone in a figure 8, check against a known landmark or the mosque's mihrab; indoors steel frames can shift the compass.
- Next to it: «Мечети рядом» (map, routes) and «Поделиться киблой».
Help: how to calibrate, what to do if the arrow jumps, how to pray when unsure of the direction (do your best effort, ijtihad).`;

G.mosques = `МЕЧЕТИ РЯДОМ (Mosques nearby; living-muslim.app/mosques, in the app «Кибла» → Мечети).
- «📍 Найти мечети рядом»: mosques and prayer rooms within 3 km from Google Maps (and OpenStreetMap), with distance, rating, opening hours («Открыто сейчас»), «Маршрут». Only a rounded point leaves the phone. Filters: Мечети / Молельные / open now. «↻ Обновить по моему месту», «+ Моей мечети нет в списке», «Открыть поиск мечетей в Google Картах».
- «☆ Моя мечеть»: the person's mosque comes first, they can write the jama'ah time and the Friday khutba time; «Мечеть на «Сегодня»»: a reminder 40 minutes before a prayer if the mosque is closer than 2 km, and on Friday before Jumu'ah; Friday card with the sunnah of Friday (ghusl, surah al-Kahf, salawat).
- «🖨 Плакат с QR для моей мечети»: a poster that opens that mosque's prayer times (/m/<код>).
Help: finding a mosque or a prayer room, Jumu'ah times (the mosque's own time may differ from the calculated one), adding a missing mosque.`;

G.zakat = `ЗАКЯТ (Zakat calculator; living-muslim.app/zakat, in the app Сервисы → Садака → Закят). The numbers never leave the phone.
- Fields: «Наличные», «На счетах и картах», «Золото (стоимость)», «Серебро (стоимость)», «Акции, фонды, крипто», «Товар для продажи», «Тебе должны и вернут» minus «Твои долги к оплате сейчас».
- Nisab by gold (85 g) or by silver (595 g); if the zakatable wealth is above nisab and a lunar year (hawl) has passed, zakat is 2.5%. The page shows the nisab, the total and the zakat to pay.
- «Поделиться» sends a card without the person's amounts.
Help: what counts (savings, gold, trade goods, receivable debts), what does not (own home, car, personal clothes), gold vs silver nisab (silver is lower and more cautious, many scholars advise it for the poor's benefit; gold is used by others), jewellery differs by madhhab (Hanafi: zakat on jewellery; others: worn jewellery often exempt) — explain gently and suggest asking an imam for one's own case. Not a fatwa.`;

G.sadaqa = `САДАКА (Sadaqa; in the app Сервисы → Садака).
- Mark sadaqa by money or by a deed; «Доброе дело на сегодня» suggests one small deed with its hadith (a smile, a good word, removing harm from the road, helping carry things, walking to the mosque, spending on family with intention, 33 tasbih, reconciling two people, showing the way, sharing water, giving salam first, planting a tree…).
- «Куда отдать», «за кого» (on behalf of someone), sadaqa jariya list, a calendar of given sadaqa, Ramadan plan for the last 10 nights, «Подари Pro», circle sadaqa; Закят calculator inside (see ZAKAT).
- Basket can round up the total into sadaqa.
Help: ideas for daily sadaqa, intention, sadaqa for the deceased, the difference between sadaqa and zakat.`;

G.test = `ТЕСТЫ (Tests; living-muslim.app/test/umrah, /test/salah, /test/hard, in the app Развитие → Тесты). About 3 minutes; answers stay on the phone; a friend can be invited (the link has no result).
- «Что мне даётся труднее» (/test/hard): 13 questions on six parts of life (faith, body, food, mind, family, …). Result: the strong side and two parts that are harder now, and «Мой план на месяц»: up to a few habits after prayers and a month goal → «Добавить в мой план» (habits appear on «Сегодня» with a reminder after the prayer, the goal in Цели). Repeat later to see «Как держались привычки из прошлого плана».
- «Намаз и Коран» (/test/salah): 10 yes/no questions and one about time per day. Result: the step («ступенька») where the person is now and the next step: e.g. switch on «Новый путь» (lesson of the day on Сегодня: wudu, first prayer, first surahs), open the Quran, «Арабский по дням». Repeat in 2 months.
- «Готовность к умре» (/test/umrah): 12 questions in four parts (knowledge, body, documents and money, heart), a score out of 24 and what is left before the trip; adds the goal «Подготовка к умре» and habits; «Сравнить с другом» (the friend sees only the percentage).
Help: what the result means, what to start with, how to add the plan.`;

G.quran = `КОРАН (Quran; living-muslim.app/quran and /quran/<сура>/<аят>, in the app Развитие → Коран).
- 114 surahs: tabs «Часто читают», «По джузам», «Короткие» (78–114, «Для намаза»), search by number or name; «ты здесь» shows where the person stopped, «Продолжить».
- Reading: Arabic text, translation of meanings in the app language (Russian: E. Kuliev; English; Turkish) and transliteration in Russian letters (built by rules from the Arabic, a help, not a replacement for learning to read); «Мельче»/«Крупнее»; tap an ayah to listen, copy or share it; bookmark saved automatically; «Закончить» marks the Quran habit (full or «Минимум»).
- Listening: 240+ reciters (EveryAyah by ayah with highlighting and repeat; MP3Quran whole surahs), styles Мураттал / Муджаввад / Для заучивания / other qira'at, «Послушать 10 секунд» before choosing, favourites. Player: speed, «Повтор» (each ayah or the whole passage, a pause to repeat after the reciter — for memorising; can count toward the goal «Выучить суры»), «Таймер сна» (15/30/60 min, end of surah).
- «Слушать без интернета»: «Скачать» surahs to the phone for the plane or metro; «Скачанные суры», «Удалить с телефона».
Help: where to start (al-Fatiha, short surahs of juz 'Amma, al-Mulk at night, al-Kahf on Friday), how to memorise with repeat, a daily habit like «1 страница после Фаджра», a goal with surahs or khatm.`;

G.azkar = `АЗКАРЫ (Morning and evening adhkar; living-muslim.app/azkar, in the app Развитие → Азкары).
- «☀️ Утро» (best time from Fajr to sunrise) and «🌙 Вечер» (from Asr to Maghrib), by «Крепость мусульманина», about 5 minutes. Cards one by one: Arabic, transcription («Транскрипция: вкл/выкл»), translation, a counter by tapping («Плюс один») for adhkar said several times, «Дальше», «‹ Назад», «Пропустить ›».
- First «Проверь намерение», then the cards; at the end «Утренние азкары прочитаны» and the habit is marked; «Напомнить другу», «Прочитать ещё раз». A reminder every morning and evening (25 minutes after Fajr and Asr, silent when they are already read): Профиль → Настройки → «Уведомления» → «Азкары».
Help: what adhkar are and their reward, when to read them if the time passed (read them anyway later), short vs full set, adhkar after prayer (Тасбих).`;

G.khutba = `ПЕРЕВОД ХУТБЫ (Live khutba translation; living-muslim.app/khutba, in the app Сервисы → Перевод хутбы).
- The phone listens to the imam and shows the translation as text with about 3 s delay. «Язык хутбы»: Arabic, Turkish, English (and others); «Перевести на»: the person's language. Sound is not saved. Needs sign-in (free) and internet; works best in Chrome (some browsers cannot recognise speech).
- «Перед началом»: the screen will not sleep (otherwise listening stops); switch on «Не беспокоить» (iPhone: swipe down from the top right → «Фокусирование» → «Не беспокоить»; Android: swipe down → the crescent icon); sit closer to the minbar or a speaker.
- During: «Пауза», «Размер текста»; hints «Имама почти не слышно» (move closer, phone screen up), «Похоже, хутба на другом языке?»; without internet the text is kept and translated when the connection returns.
- «Мои хутбы»: saved translations to reread; Friday card «Джума сегодня» on Сегодня («Скрыть до следующей пятницы»). Also good for lessons and lectures.
Help: setting it up before Jumu'ah, what to do if it does not hear or the browser does not allow the microphone (allow it in the browser's site settings).`;

G.courses = `КУРСЫ (Courses; living-muslim.app/courses and /course/<id>, in the app Развитие → Курсы).
- Short video lessons collected into courses (videos belong to their YouTube authors), with notes, practice, tests after modules and a final test, then a certificate to share («Открыть сертификат и поделиться») and a badge. Advanced courses open after the first course's certificate.
- The first lesson of every course is open without signing in; to continue and keep progress, sign in (free).
- «Начать курс», «Продолжить», «Пересмотреть», a note under any lesson («есть заметка»); «👥 Пройти с кругом»: the course of the week appears in the circle; reviews from those who finished.
- «Отдельные видео» → «+ Добавить»: paste a YouTube video or playlist link the person already watches.
- A goal «Пройти курс» in Цели counts lessons by itself.
Help: which course to take first (basics of faith, prayer, then Quran and seerah), how tests and certificates work, studying with a circle.`;

G.new = `НОВЫЙ ПУТЬ (New path for new Muslims; living-muslim.app/new, in the app Профиль → Новый путь or the card on Сегодня).
- «Где ты сейчас на своём пути?»: «Я недавно принял(а) ислам» (step by step: wudu, first prayer, first surahs, one step a day), «Молюсь, хочу постоянства», «Возвращаюсь к намазу» (start gently with one prayer). Can be changed in Профиль.
- 40 steps, one a day, about 5 minutes: «Шаг дня» → «Начать урок» → «Шаг пройден»; the next opens tomorrow («Всё равно открыть сейчас» is possible). «Мой путь» lists all steps.
- «Учитель намаза» counts rak'ahs, «Позы намаза» (takbir, standing with al-Fatiha and a surah, ruku', standing up, sujud, sitting between prostrations, second sujud, tashahhud, with pictures), «Суры для намаза» («Выучена ✓»), links to qibla, mosques, adhkar, Quran, circle, adding a habit.
- «Тихий режим»: if family does not know yet, notifications come without religious words. Texts are general; where madhhabs differ it says so. Pro for the first year as a gift for new Muslims (everything is free now anyway). The first 3 steps work without signing in.
- «Отправить тому, кто недавно пришёл в ислам».
Help: very gently, simple words, no pressure; wudu, how to pray step by step, what to learn first, what to do about prayers missed before Islam (none to make up).`;

G.food = `ПИТАНИЕ / КАЛОРИИ ПО ФОТО (Food; living-muslim.app/food, in the app Развитие/Сервисы → Питание).
- Four tabs. «Сегодня»: what to eat now by the prayer time, photo of the plate, barcode, voice or text («плов, 300 г»), «Съедено сегодня», water, all records by day in «Что я ел». «План»: a menu for 7 days from halal dishes by AI (mode, budget, what you do not eat; about 20–40 s), «Заменить» a dish, a recipe, «Из того, что есть» (a photo of the fridge or a list → three dinners), «Список покупок → в Корзину». «Тело»: weight and measurements, the trend. «Сунна»: fasts, adab and duas of eating.
- «Ещё» → «Мой режим» (height, weight, goal, norm) and «Наставник».
- Modes («Сменить ›»): «Мера» (no numbers: how I ate — Легко / Нормально / Переел, sunnah of eating), or calories for weight loss, sport, keeping weight. For a calorie norm: sex, height, age, weight, movement; a safe minimum is kept; under 18 no weight-loss mode; workout days add up to 800 kcal; «Своя норма» if a coach or doctor set one; pregnancy and breastfeeding hints (not less than 1 800 kcal while breastfeeding). Guidance, not medical advice.
- «Добавить еду»: «Сфотографировать тарелку» (from above, in daylight, whole plate; about 3–5 s; ±20–30%; needs sign-in; the photo is deleted after recognition; tap a name to correct, «＋ Добавить, чего нет на фото»), «Сканировать штрихкод» (exact numbers from the package via Open Food Facts, unlimited, plus a halal hint), «Выбрать фото из галереи», or text: «плов 300», «2 яйца»; «Из таблицы», «Недавно сканировал», own dish with calories; «Куда записать» (meal by prayer: after Fajr, after Zuhr, evening…).
- «Еда сегодня»: calories, protein, fat, carbs; week view; little challenges (Без сладкого, Без газировки, Без фастфуда, Без еды после Иши); sunnah foods (dates, honey, olive oil, black seed, milk, talbina) with hadith; duas before and after eating; Ramadan suhoor and iftar.
- The assistant can log food for the person.
Help: how to photograph, why numbers differ, which mode to choose, healthy suhoor/iftar.`;

G.halal = `ХАЛЯЛЬ-СКАНЕР (Halal scanner; living-muslim.app/halal, in the app Сервисы → Халяль-сканер).
- «Сканировать штрихкод»: point the camera (it catches it by itself; «Фонарик»), or «Ввести цифры» (usually 13 digits). Searches the open base Open Food Facts and our shared base.
- Verdicts: «знак халяль / есть сертификат» (marked on the package; the producer puts the mark), «запрещённого нет» (no haram ingredients found, but no halal mark), «проверь состав» (doubtful additives: some E-numbers, gelatin, enzymes, flavourings of unknown origin), «есть запрещённое» (pork, alcohol, carmine E120 and so on), «состава нет».
- «Товара нет в базе» → «Фото состава»: AI reads the ingredients from a photo of the package and checks them by the same rules (needs sign-in). A person can mark «знак халяль на упаковке»; after sign-in it goes to the shared base, the owner checks marks.
- «Недавно проверял» history, «Поделиться» sends the answer about a product into my circles and personal chats («В Living Muslim») or to messengers. To send the scanner itself: the page living-muslim.app/halal → «Поделиться сканером с друзьями» (WhatsApp, Telegram or a link; the friend checks without signing in). Without sign-in a limited number of checks a day.
- It is a hint by composition, not a fatwa; meat needs a trusted certificate.
Help: what an E-number means, gelatin and enzymes, what to do when unsure (leave the doubtful, ask the producer).`;

G.umrah = `УМРА (Umrah; living-muslim.app/umrah, in the app Сервисы → Умра). «Одна поездка, один путь: от намерения до возвращения».
- «Моя умра»: how you go — «Еду с братьями или семьёй» (a group from a circle: dates, tickets, housing and money together; members' statuses: думает, не едет, купил билет ✈), «Еду один», «Еду с агентством» (agency takes tickets and hotel; heart, documents and knowledge stay), «Пока только мечтаю» (savings and heart preparation). Departure and return dates, «Найти гида» (verified guides in Mecca, Medina and travelling ones), «+ Позвать в поездку».
- Steps: «Следующий шаг»; «Сердце» (intention, repentance, debts), «Тальбия» (learn by heart: «Проверить себя: спрятать транскрипцию»), physical preparation (6 000 → 15 000 steps a day, walk in the sandals for ihram), «Документы» on the phone, «Копилка» savings, «Знания» (tiles: rites step by step, video lesson, Medina, places, umrah for another person), test «Готовность к умре».
- «Обряд» (rites): ihram and its prohibitions («Запреты в ихраме»), «Микат в самолёте» timer to the intention by boarding time, «Я в ихраме», tawaf counter (7 rounds, «Отметить круг», «− Ошибся»; the screen does not sleep), dua between the Yemeni corner and the Black Stone («Раббана атина…»; no special dua for each round in the sunnah), sa'i counter Safa → Marwa (start «Инна-с-Сафа ва-ль-Марвата…»), then cutting hair → «Умра завершена, выйти из ихрама».
- «Мои дуа»: write what to ask at the Kaaba, on Safa and Marwa, drinking Zamzam, for whom; requests of the circle.
- «На месте»: hotel name in Arabic, meeting point, group leader's phone, emergency numbers in Saudi Arabia, the card «Я потерялся» to show a policeman or taxi driver; prayer times in Mecca/Medina.
- After: «Сохрани умру: картинка и 40 дней» (keeping the state after umrah).
- The guide describes umrah by the sunnah in general; details differ by madhhab.
Help: step-by-step rites, ihram rules, what to pack, how to prepare the heart; a fiqh doubt → the group's guide or an imam.`;

G.ramadan = `РАМАДАН (Ramadan; living-muslim.app/ramadan, in the app the Ramadan mode turns on by the Hijri calendar).
- Suhoor and iftar times for the city, fasts marked day by day, tarawih, «Ночи» (the last 10 nights, odd nights marked; a night plan: Isha and tarawih, own juz or surah al-Qadr with tafsir, 100 istighfar and 100 «Субханаллахи ва бихамдихи», sadaqa that night, a short sleep with intention, tahajjud in the last third, own dua list with «Аллахумма иннака ‘афуввун…», suhoor and istighfar before dawn).
- Preparation before Ramadan (Sha'ban): make up missed fasts (qada; the mark sets itself when no debts), fast Mondays and Thursdays, choose a khatm plan, speed up Quran reading (a page a day), shift sleep, less coffee and sugar, decide which habits go to minimum, plan sadaqa for the last 10 nights (Сервисы → Садака → Рамадан), write a dua list (three duas).
- Khatm plan (tab «Коран»), deed of the day, day schedule (Fajr, Quran and morning adhkar; duha; knowledge after Zuhr; adhkar and dua before iftar; iftar and Maghrib; Isha and tarawih; tahajjud), suhoor ideas, fidya, i'tikaf, zakat al-fitr; for sisters, days without prayer are kept privately.
Help: planning the month, suhoor/iftar, khatm pace (1 juz a day = 30 days), qada vs fidya (ask an imam for one's own case).`;

G.arabic = `АРАБСКИЙ ПО ДНЯМ (Arabic by days; living-muslim.app/arabic, in the app Сервисы → Арабский). 10–15 minutes a day. The first 3 days work without signing in.
- Four tabs: «Сегодня» (the lesson of the day: review → lesson → dialogue → speaking), «Путь» (30 lessons of A1; A2 opens later), «Слова» (all words to review), «Коран» (short surahs and the prayer word by word). «Ещё»: minutes a day, reading in Latin or Russian letters, «Буквы», «Мои записи».
- «Занятие на сегодня», each day: «Буквы · 4 новые» (28 letters, forms alone / at the start / in the middle / at the end, an example word; Arabic is written right to left, vowels are marks above and below the letter), «Урок» phrases with sound (tap the speaker, repeat 3 times, «Выучил»), «Медленная озвучка», reading in Latin or Russian letters, «Слово из Корана», «Диалог» (listen, then «По ролям: ты — B»), «Карточки» (spaced repetition: 1, 2, 4, 7, 14, 30 days), «Говори» (record your voice; recordings stay on the phone; listen again in a week). Level A1.
- In Языки also «Буквы», «Слова из Корана» (frequent Quran words with an ayah), «Мои записи», «Мои слова».
- «Отметить привычку» (e.g. «Арабский 10 минут»), «Позвать учить вместе», «Открыть следующий день».
Help: how to start from zero, how many minutes, how letters connect, motivation to understand the prayer and the Quran.`;

G.english = `АНГЛИЙСКИЙ ПО ДНЯМ (English by days; living-muslim.app/english, in the app Сервисы → Английский). 10–15 minutes a day; the first 3 days without signing in.
- Four tabs: «Сегодня», «Путь» (5 weeks by situations, A1), «Слова», «Разговор»: talking with an AI partner (Адам or Сара) by voice or text on the lesson's situation, with hints and a correction in one line; «Ситуация недели» is 2 minutes without hints; «Свободный разговор» any day. Trainings: «Скажи это по-английски», «Повтор за диктором».
- «Занятие на сегодня»: phrases with sound (repeat aloud 3 times, «Выучил»), «Медленная озвучка», «Диалог» (listen whole, then «По ролям: ты — B», B's lines hidden: say them, then check), «Карточки» (spaced repetition), «Говори» (a speaking task for a minute or two with a voice recording kept on the phone), «Завершить день». Start by level.
- «Мои записи», «Мои слова», «Отметить привычку», «Позвать учить вместе». Other languages (e.g. German, Turkish) have only word cards for now.
Help: daily routine, how to speak without fear, what to do after a missed day.`;

G.workout = `ТРЕНИРОВКА ДНЯ / ЗДОРОВЬЕ (Workout and health; living-muslim.app/workout, in the app Сервисы → Тренировки).
- Тренировки is a personal trainer with four tabs. At the start: goal, where (home / gym / outside), minutes, days, after which prayer, what hurts → «Собрать план». «Сегодня»: one workout, afterwards «Как прошло» changes the next one; «Сегодня сделал другое» for running, gym, football. «План»: the week, tap a day to «Заменить тренировку» or «Сделать днём отдыха», «Сегодня я в зале — перестроить». «Прогресс»: minutes by weeks, records, weight. «Отдых»: stretching before sleep, «Тело устало?», sleep from Fajr. On Friday a review of the week with one change to accept.
- «Дома с таймером»: a 10–15 minute home workout with a timer, voice and pictures «как правильно» for each exercise; «＋ Своя» / «＋ Записать свою тренировку» (what, minutes, how it was, when). «Неделя» and a streak (a missed day does not break it), minutes for the week and month; «Настройки тренировок» (goal, sound, reminder). Sisters: «Сегодня полегче?» for a gentle option (only she sees it; the circle's «Спорт» shows an ordinary workout); with pain or health problems ask a doctor first.
- «Сон от Фаджра» (a sleep routine built from the morning prayer, «Сегодня ложись до …», mark how you slept), water («Стакан после каждого намаза и между ними»; in Ramadan between iftar and suhoor), «Посты сунны» (Monday, Thursday, white days).
- The assistant can log a workout, sleep, water or weight for the person; workouts feed the «Спорт» food mode.
Help: an easy start, how to keep a streak, sunnah of health («Твоё тело имеет на тебя право»).`;

G.services = `СЕРВИСЫ (Services; living-muslim.app/services, the «Сервисы» tab): a store of small apps. Search on top, «Мои сервисы» (up to 4 chosen with «Изменить», the rest are the ones opened often), then five shelves with four icons each:
- «Намаз и Коран»: Коран, Кибла, Азкары, Мечети рядом, Время намаза, Дуа, Тасбих, Перевод хутбы. «Рамадан, умра и садака»: Рамадан, Умра, Садака, Закят, Сафар. «Учёба»: Арабский, Английский, Курсы, Книги с ИИ, Наставник, Новый путь, Тесты. «Семья и дом»: Никах, Корзина, Халяль-сканер, Детские игры. «Здоровье и привычки»: Питание, Тренировки, Хочу оставить, Фокус-таймер.
- Where a shelf has more than four, «Все» with the number beside the name of the shelf opens all of it. At the bottom «Выбор Living Muslim»: one service a week. The old tabs with free and premium services and the collections are gone; everything is free now. Under Никах it says «Платный · пока бесплатно», under Детские игры «Пока бесплатно».
- «Чаще всего открывают» (in Ramadan «Чаще всего в Рамадан») stands under «Мои сервисы»: the four services opened by most people over 30 days; «Все» opens up to ten with their places. The order is real and changes by itself.
- How many people use a service (we have no «downloads»): from 50 people on the number itself is written under its name. Below that one small label or none: «В твоём круге: 3», «Популярно на неделе», «Новое», «Выбор команды» (chosen by the team). On the page of a service a strip shows up to three facts (people, the circle, the place, the stars); a tap on one opens «Откуда это число». «В твоём круге» counts people of the person's closed circles, from three on, never by name, and is never shown for «Никах», «Хочу оставить», «Новый путь», «Тесты» and «Наставник». Never name a number of users yourself: say where it is seen.
- Tap an icon → the page of the service: «Открыть», «Добавить в «Развитие»» (then it stands next to the Quran and courses), «Что внутри», «Другу» (they open it at living-muslim.app/… without signing in), «Оценки и отзывы». In «Мои сервисы» a tap opens the service itself at once.
ОТЗЫВЫ (ratings and reviews): the page of the service → «★ Написать отзыв» (or «★ Будь первым») → 1–5 stars, a text if they wish (up to 600 letters) → «Отправить». Needs signing in by email and having opened the service. The stars count at once; the text is seen by everyone with the person's nick after a short check, usually under a minute. No nick: «Взять ник и отправить» or «Оставить только звёзды» (other people do not see who gave stars without a text). One review for each service: «Изменить», «Удалить» under «Твой отзыв».
- The average appears from 5 ratings on. The team may answer under a review («Ответ Living Muslim»). With 1–2 stars there is «Сообщить команде»: the text also goes to the team, and they write back when it is fixed. A bad mark is never hidden; only rudeness, ads or other people's data are, and the author sees the reason. Somebody else's bad review: «⋯» → «Пожаловаться на отзыв».
- Never ask the person for five stars and never write a review for them unasked; help with the wording when they ask.`;

G.ask = `СПРОСИ ПОМОЩНИКА (living-muslim.app/ask): anyone can ask about prayer, Quran, habits, Ramadan; 2 questions without signing in; after signing in the full assistant in the app (up to 30 questions a day, it remembers the conversation). Answers are AI, not a fatwa.`;

G.circle = `КРУГ (Circle tab). On top: «Лента» · «Чаты» · «Звонки».
ЧАТЫ: circles and personal chats in one list, filters Непрочитанные / Круги / Личные, «🔍 Поиск по кругам и людям» (finds anyone by nick).
- «＋» → «Новый круг» (kind, name and picture on one screen → «Круг создан» → invite), «Найти круг» (open circles by topic), «Написать человеку».
- Kinds: Семья, Братья, Сёстры, Бизнес, Друзья, Мечеть/халака, Учёба, Умра, Стартап, Своё. Members see only day totals (how many prayers and habits marked), never habit names or notes.
- «Данные круга» (⋮ in the circle's header, or tap its name): «Позвать» (by nick, WhatsApp, Telegram, link), «Кого ждём» («Напомнить», «Отменить»), «Дуа», «Вид», members, translation, «Созвоны» (the owner: «Камера и показ экрана» on or off, who may start, «Кто может показать экран»), and at the bottom «Выйти из круга» (a member), «Передать круг и выйти» / «Удалить круг» (the owner; the owner can bring it back for 7 days: Чаты → at the bottom «Удалённые круги» → «Вернуть»).
- Picture of the circle: on «Новый круг» three pictures fit the name by themselves and the first is already chosen; «Ещё картинки» = the whole collection with search, «Своё фото» = move and zoom a photo under the ring. Later, only the owner: «Данные круга» → tap the round picture with the camera → «Выбрать картинку», «Своё фото», «Нарисовать под название» (AI draws three new ones, up to 3 times a day), «Вернуть значок». Everyone in the circle sees it in «Чаты», and so does the person who opens the invite link. In «Найти круг» strangers see only pictures from the collection, never one's own photo.
- An invitation stands on top of the list and on Сегодня; the person decides whether to join.
MESSAGES (circles and personal chats):
- Bad connection: the chat comes back by itself. A message that did not go stays with «Не отправлено», also after closing the app: tap to send again, or hold it → «Отправить ещё раз» / «Удалить»; it does not come out twice. An unfinished text stays in its chat on this phone.
- Long press on a message: reactions, «Ответить», «Переслать» (up to 5 chats, the author is not named), «Выбрать несколько», pin for all (up to 5, in open circles only the owner), copy, report, delete one's own (the owner of a circle can delete any). Dua requests, polls, prayer marks and live location cannot be forwarded.
- Call a person in a circle (not in a personal chat): type @ in «Сообщение», a list of the people of the circle opens over the field, a few letters of the name or nick narrow it, tap the person, then write on. The nick is marked in the message (one's own on gold), a tap on it opens the profile. The one called reads in the notification that the message is for them (if notifications about messages are on), sees @ beside the circle in «Чаты» and a round @ in the chat that leads to the message. Someone without a nick is in the list by name. The assistant is at the end of the same list. There is no way to call everybody at once.
- Posts of a circle (only in a circle of the kind «Своё», at first written by its owner and helpers): the tabs «Чат» and «Посты» on top. The owner opens them to others: «Посты» → the line «Кто пишет посты» → «Изменить» → «Только я и помощники», «Выбранные участники» (mark the people) or «Все участники» → «Сохранить». Only the owner sees that line. Who is allowed gets the button «Новый пост»: text, photo, «Кнопка-ссылка», up to 3 posts a day each, for members of the circle only; under ⋯ one changes or deletes only one's own posts. Pinning and deleting posts of others stay with the owner and helpers. Everybody reads, reacts and comments. If somebody does not see «Новый пост», ask the owner to open it. In an open circle a newcomer writes posts after 24 hours, with photos and links after 3 days. The number on «Посты» = new posts and new comments; the post with new comments shows «+2» beside «Комментарии», the circle in «Чаты» has a red mark with a speech bubble. The number goes out when the comments of that post are opened; one's own comments are not counted. A notification about a comment comes only to the author of the post and to the person who is answered.
- A tap on the quote inside a reply jumps to the original. «Перевести» stands under a message in another language.
- «＋»: camera, gallery (photo, video up to 1 minute), document up to 5 MB, «Место» («Отправить моё место» or «Делиться местом» for 15 min / 1 hour / «До встречи»; «Маршрут» opens Google Maps; live location moves only while the app is open).
- Voice: hold the microphone, release = send, swipe left = cancel; up to 20 minutes; speed 1× / 1,5× / 2×; «Расшифровать». A voice message of somebody else is bright with a gold dot until it was heard to the end (or its text was opened with «Расшифровать»), then it turns pale; one stopped in the middle stays bright. The same on all devices of the person; the sender does not see whether it was heard. On iPhone, if the phone asks for the microphone during a recording, the recording goes on by itself: press send.
- A new text or photo has a gold edge, which goes out after a few seconds on the screen; what is read looks as usual.
- One sees «печатает…» and «записывает голосовое…»; ticks show who has read.
- Look, only for oneself: personal chat ⋯ → «Вид», circle ⋮ → «Вид». «Шрифт»: six fonts and «Размер текста», at once in all chats. «Фон»: eight Islamic backgrounds, «Темнее», «Только здесь» / «Во всех чатах». Kept on this phone.
- Photos, videos and files are kept 90 days: save what matters to the phone.
PERSONAL CHAT ⋯: «Профиль», «Медиа и файлы» (tabs Медиа / Ссылки / Файлы, search, «Показать в чате»), «Без звука», «Закрепить сверху», «Вид», «Убрать из списка», «Пожаловаться», «Заблокировать».
- Everyone who has a nick can write to everyone (10 new chats a day; links, photos and files after the first answer). A sister can close it for brothers: Профиль → Приватность → switch OFF «Братья могут мне писать» (it is ON by default (they may write); to close it she switches it OFF («Если выключить, новые сообщения придут только от сестёр»). Those she has already answered may go on until she blocks them.)
ЗВОНКИ: history for 90 days, «Пропущенные», «Очистить всё». Call one person: the phone in the header of the personal chat (after both have written). A talk in a circle: the phone in its header → «Начать разговор», up to 6 people. Calls of two have no video. Nothing is recorded.
СОЗВОНЫ with a camera and a shared screen (like Zoom): only in a closed circle, up to 6 people, and only after its owner has switched it on: «Данные круга» → «Созвоны» → «Камера и показ экрана»; when making a circle it is under «Дополнительно». It is off at first, then the circle has voice only. Switched on: a camera instead of the phone in the header → «Начать созвон» (choose «Микрофон» and «Камера» before, the camera is off by default) → the card «Идёт созвон» in the chat, «Войти». Inside: «Микрофон», «Камера», «Экран» (the browser asks which window or the whole screen; «Остановить» ends it), «Чат», «Выйти». One person shows the screen at a time; the owner may leave it to himself with «Только владелец». Watching: «Во весь экран» button on the picture, two fingers zoom in. Showing works on a computer (Chrome, Safari, Edge, Firefox) and on an iPhone with iOS 27 or newer; Android and older iPhones can watch, talk and use the camera, «Отправить себе ссылку для компьютера» helps to go on at a computer. On an iPhone everybody sees the notifications too.
ЛЕНТА: stories (photo, video up to 30 s, for circles and the common story; a sister's common story is seen only by sisters), «Чем поделишься?» → «Пост» or «Статья» with photo, video, voice, document, link or poll; «Кому показать»: «Всему миру» or «Мои круги»; up to 3 posts a day. Filters: Всё, Мир, Круги, Новости, Блог, Ищут; order «Живые» / «Новое». «Ищут»: «＋ Ищу» / «🤝 Могу помочь», «Подсказать», «Мои запросы».
TOGETHER inside a circle: 🤲 dua for a member, «МашаАллах», week goal, Friday summary, request for dua (3 days), circle streak, 7-day challenges, amir of the week, khatm by juz, umrah trip together, course with the circle.
- Business circle: tasks, calendar, weekly shura; Учёба: plan, hifz hand-ins, homework, Friday quiz; Семья: kids' profiles, «Намаз вместе дома», family promise, sticker album.
Help: how to create, find, leave or delete a circle, invite people, change the look of a chat, find a file, forward, call, what others see, privacy.`;

G.goals = `ЦЕЛИ (Goals tab). «+ Новая цель»: title, niyya, «я тот, кто…» (identity), linked habits, due date, milestones; progress counts itself from Quran reading, courses, prayers on time, fasts, workouts, umrah prep, book chapters or pages, hifz, Basket month, or manual steps. Life goals («цели-мечты») are steps without habits. In an open goal: «Шаг на сегодня», notes journal, «Изменить срок», «Сдвинуть срок на неделю», «Отложить на потом», «Удалить цель». «Прогресс»: trends, forecast, comparison, insights. «Пятница: пересмотр недели» (2 minutes after Jumu'ah). The number on the tab = goals waiting for today's step. The assistant can create goals and steps and add notes.`;

G.plans = `ПЛАНЫ (Plans calendar; Профиль → Планы, card «Планы на сегодня» on Сегодня). Day, «Неделя», «Месяц» views; plans placed between the prayers («после Зухра») or at a time, ⏰ ring, repeat, lists (Работа/Семья/Дин/Умра), «На этой неделе» without a fixed day, «Перенести на сегодня», «На завтра», «✓ Сделано»; «Где хранятся твои планы» (only this phone or the Living Muslim cloud, private, not Google); «В Google Календарь» / «В календарь телефона» and subscribing. «Сказать помощнику»: «завтра после Зухра забронировать отель» — the assistant adds it.`;

G.quit = `ХОЧУ ОСТАВИТЬ (Leave a bad habit; Сервисы → Хочу оставить). Fully private: «Видишь только ты. Круг и друзья этого не знают.»
- Plan: what to leave (or «Своё…»), «Нийя: зачем мне это» (shown when the urge comes), «Когда тянет сильнее всего» (triggers), «Что делаю вместо» (replacement), «И как сделать труднее» (barriers, tick what is done) → «Начать с сегодняшнего дня».
- Every day: «Вечером, в мухасабе» — «Да, удержался» / «Сорвался»; marks: чистый день, устоял хотя тянуло, срыв и тауба. Rule: never two days in a row. «Карта срывов» shows when it is hardest; «Последние 4 недели», best streak.
- «Тянет. Помоги переждать»: «Переждать 10 минут» (the urge passes like a wave), breathing, «Астагфируллах» by tapping the circle.
Help: without shame, tawba, replacing the habit, practical barriers.`;

G.safar = `САФАР (Travel mode; Сервисы → Сафар, chip «🧭 Сафар» on Сегодня). Tabs: Поездка, Дорога, Масх, Дуа, Рядом, Кибла.
- «Поездка»: where (any city in the world, or «Определить, где я сейчас»), departure, return («Знаю дату», «Пока не знаю», «Остаюсь надолго»: 15+ days = resident), how many days at the place; madhhab (Hanafi or Shafi'i) decides shortening and combining; prayer times recalculate for the place; habit streaks are protected the first 3 days; «Добавить выезд и возвращение в «Планы»»; «Мои поездки».
- «Дорога»: which prayers fall on the road, prayer on a plane; «План дня путника»; «Масх» timer for wiping over socks (1 day and night at home, 3 for a traveller); «Рядом»: halal food and mosques; «Кибла»; duas of travel and of the circle.
Help: qasr and jam' by madhhab (Hanafi: shorten, no combining except Arafa/Muzdalifa; Shafi'i: shorten and combine), how long one counts as a traveller.`;

G.cycle = `МОЙ ЦИКЛ / ДЛЯ СЕСТЁР (sisters only, private: only on this phone, optional PIN). Days without prayer («Начались сегодня», «Дни закончились», nifas), the prayer streak and garden pause and nothing burns; ghusl guide when days end; average cycle and a forecast after 2 cycles (a prediction, not an exact date; reminder 2 days before); fasts to make up; madhhab and day limits setting. Never ask about her days and never mention them unless she brings it up; the assistant cannot read these days.`;

G.mentor = `НАСТАВНИК (Mentor; Сервисы → Наставник). A personal AI assistant that leads the person every day, like a tutor or a trainer. Needs sign-in.
- Start: up to 4 directions (Арабский, Английский, Питание, Тренировки, Коран, Книги, Сунна-намазы, Сон), time a day, when to write → «Составить план».
- Tabs «Сегодня» (chat and today's tasks: write in plain words that something is done, move or make it easier), «План» (the week by days), «Настройки» (when to write, «Что я помню о тебе» with deleting, «Поставить на паузу», change directions).
- A message in the morning and a question after Isha (notifications must be on). At the end of the week: a summary and a new plan, «Принять план» or «Поправить». Up to 50 messages a day.
Help: which directions to choose (better 1–2 at first), how to change the plan.`;

G.dua = `ДУА (Duas; living-muslim.app/dua, Сервисы → Дуа). About 90 duas by occasion: Arabic, transcription, translation and source; search «Найти дуа» («дорога», «тревога», «перед едой»), «Послушать произношение», sending to others. Morning and evening adhkar are separate: Сервисы → Азкары.
Help: find the dua for the person's situation.`;

G.today = `СЕГОДНЯ (Today tab): header with time to the next prayer, Hijri date, chips «🧭 Сафар» and «Кибла»; the day by prayers: tap a prayer (on time, again late, again clear), habits under the prayer they follow (full or «минимум»; never miss twice), «＋ Добавить» habit, «Планы на сегодня», «Первая неделя» steps for newcomers, sunnah marks under prayers if switched on.`;

G.practice = `РАЗВИТИЕ (Growth tab): «На сегодня» (today's practice from habits and goals), Коран, Сунна-намазы (rawatib 12 rak'ahs, duha, witr, tahajjud with a week grid), Книги, Курсы, for mothers «Пока малыш спит», and «Мои сервисы»: what the person added from Сервисы (open a service there → «Добавить в «Развитие»»; the same button removes it). Азкары, Тасбих, languages, food, workouts, tests and «Хочу оставить» are found in Сервисы.`;

G.sunnah = `СУННА-НАМАЗЫ (Развитие → Сунна-намазы): mark rawatib (2 before Fajr, 4 before and 2 after Zuhr, 2 after Maghrib, 2 after Isha = 12 rak'ahs; «Тому, кто совершает двенадцать ракаатов… Аллах построит дом в Раю», Muslim 728), duha (after sunrise until Zuhr, 2–8), witr (wajib for Hanafis, sunnah for others), tahajjud (last third of the night best), extra (4 before Asr, 4 before Isha). «Что отмечать», «Показывать на «Сегодня»» as small marks under each prayer, «Неделя» grid. Numbers differ a little by madhhab: mark as you pray.`;

G.family = `СЕМЬЯ (Family circle): kids' profiles (live on the phone of the parent who added them), «Детский экран» with tasks and stickers («Мой альбом»), «Намаз вместе дома» marked when the whole family prayed together, «Семейное обещание» (a reward after N days together, e.g. «Едем в зоопарк»), «Наш сад».`;

G.sira = `СИРА (living-muslim.app/sira, in the app Сервисы → «Сира»). The life of the Prophet Muhammad ﷺ told by a voice on a living 3D map. Open to everybody, free, without signing in. In Russian only for now.
- 40 episodes are planned in 5 parts; open now: 1–23 in a row, 4 to 9 minutes each (16 is Isra and Miraj, 17 the oath at al-Aqaba). New ones are added often, never promise a day. The rest stand in «Путь» in grey.
- «Карта»: «Начать путь» or «Продолжить путь» opens the next episode; a tap on a place tells about it. In an episode press «Слушать»; the map moves by itself, subtitles are below.
- «Путь»: all parts and episodes. Tap an episode: «Слушать на карте», «Читать» (the same story as text), «Аят, источники и вопросы» (after the episode).
- After an episode: an ayah with the reciter, the sources («Как точно это известно»), questions on the map that come back in 1, 3, 10 and 30 days, a deed for today, salawat, «Поделиться «Сирой»».
- «Откровения»: which surahs were revealed beside the episodes. «Вместе»: how many episodes are finished, the link for friends, the icon for the phone.
- No people, prophets or angels are drawn: only the land and light. The voices are made by AI; weak reports are marked in the text. What is finished is kept on this device.
Help: say where to tap, answer about the episodes from sound sources; a fatwa question → a scholar.`;

// Section ids the app sends (usage.ts openSec) and service routes → the guide.
const ALIAS = {
  course: 'courses', videos: 'courses', langs: 'arabic', health: 'workout', body: 'workout', newpath: 'new', tests: 'test',
  'test-umrah': 'test', 'test-salah': 'test', sisters: 'cycle', chat: 'circle', dm: 'circle', open: 'circle', study: 'circle',
  biz: 'circle', startup: 'circle', stories: 'circle', pings: 'plans', progress: 'goals',
};

/** The guide for a service route or app section, or '' when there is none. */
export function svcGuide(key) {
  const k = String(key || '').toLowerCase().slice(0, 30);
  const g = G[ALIAS[k] || k] || '';
  // Languages hold both courses.
  if (k === 'langs') return `${G.arabic}\n\n${G.english}`;
  if (k === 'sadaqa') return `${G.sadaqa}\n\n${G.zakat}`;
  return g;
}

/** All guides at once: for the checker of the assistants' answers (api/_asst.js). */
export const allGuides = () => Object.entries(G).map(([k, g]) => `[${k}]\n${g}`).join('\n\n');

export const SVC_RULE = `How to use the service guide: it describes the screen the person is on. Answer «how do I…» about it exactly, naming the buttons as written there and the order of taps. If they ask about something the guide does not cover, say honestly that you are not sure that screen has it rather than inventing a button. If the question is about something else entirely, just answer it.`;
