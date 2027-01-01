// Services on their own addresses (wave 1, mockup approved 04.12.2026), made like /halal:
// living-muslim.app/prayer, /qibla, /zakat, /test/umrah|salah|hard (and /en/…), plus /circle/<code> (only a link
// preview that opens the circle in the app). Each page is the app's own index.html with its own title and
// link-preview tags; the picture under the link is drawn here. Nothing is stored.
// Wave 2 (approved 04.12.2026): /quran (/quran/36, /quran/94/5 with the ayah in the picture), /azkar, /khutba,
// /courses and /course/<id>, /new. The Quran's pages also carry the text for search engines.
// Reached through api/hit.js (?svc=page | ?svc=img), because the Hobby plan allows only 12 functions.
import { metalFor } from './_metal.js';
import { metalSources } from '../src/metalSrc.js';
import { readFile } from 'node:fs/promises';
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import { appShell, crescent, loadFonts } from './_halal.js';
import { arLines } from './_ar.js';
import { BUILTIN_INFO } from './_builtin-courses.js';
import { CITIES, CITY, CITY_GROUPS, COUNTRIES, COUNTRY, nearOf } from '../src/cities.js';
import { bingOpen, amsDay, openCount, BING_ORDER, BING_START, PER_DAY } from '../src/bingOpen.js';
import { yaOpen } from '../src/yandexOpen.js';
import { RM_PATH, RM_YEAR, fastLen, rmDatesText, ramadanNow, ramadanTable } from '../src/ramadanCity.js';
import { AZKAR_ROWS } from '../src/azkarData.js';
import { CAT as JCAT, CATS as JCATS, SRC as JSRCS, HIDE as JHIDE, JOBS_PATH, SHOWN as JSRC, LANDS as JLANDS, sharedAd } from '../src/jobsRules.js';
import * as TB from '../src/tibb.js';
import * as BZ from '../src/business.js';
import { DUA, DUAS, DUA_CATS, DUA_PATH, duaShort } from '../src/duas.js';
import * as NZ from '../src/namaz.js';
import { surahTr } from './_quranTr.js';
import { SURAH_RU } from '../src/surahRu.js';
import { ABOUT } from '../src/svcAbout.js';
import QRCode from 'qrcode';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

export const SVC = ['prayer', 'qibla', 'mosques', 'zakat', 'test', 'quran', 'azkar', 'khutba', 'courses', 'course', 'new', 'food', 'umrah', 'basket', 'books', 'ramadan', 'arabic', 'english', 'workout', 'ask', 'nikah', 'dua', 'tibb', 'jobs', 'business', 'namaz'];
const TESTS = ['umrah', 'salah', 'hard'];

const T = {
  ru: {
    prayer: { kick: 'ВРЕМЯ НАМАЗА', title: 'Время намаза · Living Muslim', h: 'Время намаза для твоего города', d: 'Точное время пяти намазов на сегодня для любого города мира, со сменой мазхаба. Бесплатно и без регистрации.', foot: 'Время для твоего города' },
    qibla: { kick: 'КИБЛА', title: 'Где кибла? Компас онлайн · Living Muslim', h: 'Где кибла? Компас прямо в телефоне', d: 'Направление на Каабу из любого места мира. Бесплатно и без регистрации.', foot: 'Кибла из любого места' },
    mosques: { kick: 'МЕЧЕТИ РЯДОМ', title: 'Мечети рядом на карте · Living Muslim', h: 'Мечети рядом с тобой', d: 'Мечети и молельные комнаты рядом на карте: рейтинг, часы работы, телефон и маршрут. Бесплатно и без регистрации.', foot: 'Карта · рейтинг · часы работы' },
    zakat: { kick: 'ЗАКЯТ', title: 'Калькулятор закята онлайн: нисаб на сегодня · Living Muslim', h: 'Посчитай свой закят за минуту', d: 'Нисаб по золоту или серебру, 2,5% от того, что лежит год. Цифры остаются только на твоём телефоне. Бесплатно.', foot: 'Цифры не уходят с телефона',
      dNow: 'Нисаб на сегодня: {0} € по золоту (85 г), {1} € по серебру (595 г). Закят — 2,5% от того, что лежит год сверх нисаба. Цифры остаются на твоём телефоне. Бесплатно.',
      ex: 'Пример', exT: 'У тебя 6 000 € на счетах и 1 200 € в золоте, долг к оплате 500 €. Итого 6 700 €. Если это больше нисаба и лежит год, закят = 6 700 × 2,5% = 167,50 €.',
      faq: [['Что такое нисаб?', 'Минимум, с которого платят закят: стоимость 85 г золота или 595 г серебра. Ханафиты и многие современные советы считают по серебру, остальные чаще по золоту.'],
        ['Сколько платить закята?', '2,5% (одна сороковая) от денег, золота, серебра, товара и вложений, если сумма была не меньше нисаба целый лунный год (354 дня).'],
        ['С чего не платят закят?', 'С жилья, машины для себя, одежды, мебели и вещей для работы. Долги к оплате сейчас вычитают.'],
        ['Кому отдать закят?', 'Восьми категориям из Корана (9:60): бедным, нуждающимся, сборщикам закята, тем, чьи сердца привлекают, на освобождение невольников, должникам, на пути Аллаха и путникам.'],
        ['Когда платить закят?', 'Когда прошёл лунный год с того дня, как имущество достигло нисаба. Многие платят в Рамадан, но срок считается от твоей даты.']] },
    test: {
      umrah: { kick: 'ТЕСТ', title: 'Тест: готов ли ты к умре? · Living Muslim', h: 'Готов ли ты к умре?', d: '12 вопросов, 3 минуты. Узнаешь, что уже готово и что осталось до поездки. Бесплатно.', foot: 'Пройди тест за 3 минуты' },
      salah: { kick: 'ТЕСТ', title: 'Тест «Намаз и Коран» · Living Muslim', h: 'Намаз и Коран: где ты сейчас?', d: 'Короткий тест: что уже получается в намазе и чтении Корана и с чего начать. Бесплатно.', foot: 'Пройди тест за 3 минуты' },
      hard: { kick: 'ТЕСТ', title: 'Тест «Что мне даётся труднее» · Living Muslim', h: 'Что мне даётся труднее?', d: 'Вера, тело, питание, ум: короткий тест покажет, где труднее всего и с чего начать. Бесплатно.', foot: 'Пройди тест за 3 минуты' },
    },
    home: { kick: 'ПРИЛОЖЕНИЕ', title: 'Living Muslim', h: 'Вера, которая живёт каждый день', d: 'Привычки вокруг пяти намазов: Коран, азкары, Рамадан, цели и Круг близких. Без рекламы.', foot: 'Бесплатно · RU / EN' },
    services: { kick: 'СЕРВИСЫ', title: 'Сервисы · Living Muslim', h: 'Намаз, кибла, Коран, азкары, халяль-сканер', d: 'Полезное для мусульманина каждый день. Бесплатно и без регистрации.', foot: 'Бесплатно · без регистрации' },
    about: { kick: 'О ПРИЛОЖЕНИИ', title: 'О Living Muslim', h: 'О Living Muslim', d: 'Бесплатное приложение для мусульман: кто его делает, зачем и что внутри.', foot: 'Русский и английский · без рекламы' },
    ai: { kick: 'CHATGPT И CLAUDE', title: 'Living Muslim в ChatGPT и Claude', h: 'Living Muslim в ChatGPT и Claude', d: 'Время намаза, кибла, Рамадан, азкары и закят прямо в чате, со ссылкой для проверки.', foot: 'Один адрес · без регистрации' },
    quran: {
      kick: 'КОРАН', title: 'Коран с переводом смыслов и чтецами · Living Muslim', h: 'Коран с переводом и 240 чтецами',
      d: '114 сур с переводом смыслов и транскрипцией, слушать любого из 240 чтецов. Бесплатно и без регистрации.', foot: 'Читай и слушай бесплатно',
      sura: 'КОРАН · СУРА {0}', suraTitle: 'Сура {0}: текст на арабском, транскрипция и перевод смыслов · Коран · Living Muslim', suraH: 'Сура {0} · {1}',
      suraD: '{0}: {1} аятов, {2}. Текст на арабском, транскрипция русскими буквами, перевод смыслов Э. Кулиева и 240 чтецов. Бесплатно.', suraFoot: '{0} аятов · перевод и чтецы',
      meccan: 'мекканская', medinan: 'мединская', ayahTitle: '«{0}» · Коран {1}', ayahFoot: 'Сура «{0}», аят {1}',
      list: 'Все 114 сур', h1: 'Сура {1} ({0}): текст на арабском, транскрипция и перевод', faqN: 'Сколько аятов в суре {0}?', faqA: '{0} аятов, сура {1}, {2}-я по порядку в Мусхафе.', faqT: 'Где найти транскрипцию суры {0}?', faqTA: 'Транскрипция русскими буквами стоит под каждым аятом на этой странице. Она помогает читать вслед за чтецом, но не заменяет арабский текст и учителя таджвида.', trNote: 'Транскрипция',
    },
    azkar: { kick: 'АЗКАРЫ', title: 'Утренние и вечерние азкары · Living Muslim', h: 'Утренние и вечерние азкары', d: 'По «Крепости мусульманина», с транскрипцией и переводом, счётчик нажатием. 5 минут утром и вечером. Бесплатно.', foot: '5 минут утром и вечером', m: 'Утренние азкары · 5 минут', e: 'Вечерние азкары · 5 минут' },
    khutba: { kick: 'ПЕРЕВОД ХУТБЫ', title: 'Перевод хутбы в мечети · Living Muslim', h: 'Перевод хутбы прямо в мечети', d: 'Телефон слушает имама и показывает перевод текстом. С арабского, турецкого и английского. Бесплатно, нужен вход.', foot: 'Понимай каждую джуму' },
    courses: { kick: 'КУРСЫ', title: 'Курсы по исламу и жизни · Living Muslim', h: 'Курсы по исламу и жизни', d: 'Короткие видеоуроки с заметками и тестами: сира, история пророков, намаз, бизнес, здоровье. Первый урок без входа. Бесплатно.', foot: 'Первый урок без входа' },
    course: { kick: 'КУРС', title: 'Курс «{0}» · Living Muslim', h: 'Курс в Living Muslim', d: 'Видеоуроки с заметками и тестом в конце. Первый урок без входа, бесплатно.', by: '{0}. ', foot: 'Первый урок без входа' },
    new: { kick: 'НОВЫЙ ПУТЬ', title: 'Новый путь: для тех, кто недавно принял ислам · Living Muslim', h: 'Новый путь · 40 маленьких шагов', d: 'Для тех, кто недавно принял ислам: шахада, чистота, омовение, первый намаз. По одному шагу в день, спокойно и без спешки. Бесплатно.', foot: 'По одному шагу в день' },
    food: { kick: 'КАЛОРИИ ПО ФОТО', title: 'Калории по фото еды · Living Muslim', h: 'Сфотографируй еду и узнай калории', d: 'Ккал, белки, жиры и углеводы по одной фотографии тарелки. Штрихкод без входа. Бесплатно.', foot: 'Ккал, белки, жиры, углеводы' },
    umrah: { kick: 'УМРА', title: 'Умра шаг за шагом: гид и счётчик тавафа · Living Muslim', h: 'Умра шаг за шагом', d: 'Ихрам, таваф и саи со счётчиком кругов, подготовка и свои дуа. Работает без входа. Бесплатно.', foot: 'Обряды шаг за шагом' },
    basket: { kick: 'ПОКУПКИ', title: 'Список покупок с бюджетом · Living Muslim', h: 'Список покупок с бюджетом', d: 'Покупки с бюджетом, ценником по фото и общим списком для семьи. Бесплатно.', foot: 'Все видят сразу', named: '{0} зовёт в общий список покупок', shared: 'Общий список покупок', cnt: '{0} поз. в списке', joinD: 'Отмечай, что купил, и все в списке увидят это сразу.' },
    ramadan: { kick: 'РАМАДАН', title: 'Рамадан: время сухура и ифтара · Living Muslim', h: 'Рамадан: время сухура и ифтара', d: 'Обратный отсчёт до Рамадана, время сухура и ифтара для твоего города, подготовка, посты и хатм Корана. Бесплатно, без входа.', foot: 'Время для твоего города', next: 'Рамадан через {0}', now: 'Рамадан · день {0}', titleNext: 'До Рамадана {0} · время сухура и ифтара · Living Muslim', titleNow: 'Рамадан, день {0}: время сухура и ифтара · Living Muslim', suhoor: 'Сухур до', iftar: 'Ифтар', first: 'первый день', today: 'сегодня', dNext: 'Рамадан {0} начнётся ≈ {1}. ', starts: 'Начало примерно {0}' },
    english: { kick: 'АНГЛИЙСКИЙ ПО ДНЯМ', title: 'Английский по дням: 10 минут в день · Living Muslim', h: 'Учу английский по 10 минут в день', d: 'Разговорный A1: фразы со звуком, диалоги, «Говори» и карточки слов. Первые 3 дня без входа. Бесплатно.', foot: '10 минут в день, со звуком' },
    nikah: { kick: 'НИКАХ', title: 'Никах по сунне: анкеты рядом, вали, истихара · Living Muslim', h: 'Никах по сунне: анкеты рядом с тобой', d: 'Анкета с именем по желанию, вали по выбору сестры, анкеты братьев и сестёр рядом с тобой, «Интересна» → «да» → контакты. Тест «Готов ли я», вопросы для встречи семей, истихара и чек-лист никаха. Бесплатно.', foot: 'Имя по желанию, с вали',
      test: ['ТЕСТ', 'Тест: готов ли я к никаху? · Living Muslim', 'Готов ли я к никаху?', '12 вопросов о вере, характере, доме, деньгах и семье. Итог видишь только ты. Бесплатно.', '12 вопросов, 3 минуты'],
      questions: ['НИКАХ', 'Вопросы для встречи семей перед никахом · Living Muslim', 'Вопросы для встречи семей', 'Что важно спросить на первой встрече семей перед никахом: намаз, жильё, дети, работа, родители. Список можно отправить родителям.', 'Для встречи семей'],
      wali: ['НИКАХ', 'Просьба быть вали · Living Muslim', 'Просьба быть вали', 'Тебя просят быть вали в поиске пары для никаха. Открой, чтобы узнать, что это значит. Анкета показывается только после входа.', 'Через семью, с вали'],
      m: ['ВСТРЕЧА СЕСТЁР', '', 'Онлайн-встреча сестёр', 'Разговор о никахе только для сестёр. Запись по ссылке, вопрос можно задать без имени.', 'Только для сестёр'],
      a: { kick: 'АНКЕТА ДЛЯ НИКАХА', f: 'Сестра', m: 'Брат', seekF: 'ищет мужа', seekM: 'ищет жену', title: '{0} · анкета для никаха · Living Muslim', d: 'Анкета без контактов. Если знаешь подходящего человека, перешли ему ссылку.', closed: 'Анкета больше не ищет пару', closedD: 'Человек закрыл ссылку. Посмотри другие анкеты рядом с тобой.', foot: 'Без контактов, с уважением', yrs: '{0} лет', wali: 'с вали', P: { five: 'намаз 5 раз', try: 'стараюсь 5 раз', start: 'начинаю намаз' }, M: { hanafi: 'ханафи', shafii: 'шафии', maliki: 'малики', hanbali: 'ханбали' } } },
    arabic: { kick: 'АРАБСКИЙ ПО ДНЯМ', title: 'Арабский по дням: 10 минут в день · Living Muslim', h: 'Учу арабский по 10 минут в день', d: 'Фусха A1: фразы со звуком, транскрипцией и карточками. Первые 3 дня без входа. Бесплатно.', foot: '10 минут в день, со звуком' },
    workout: { kick: 'ТРЕНИРОВКА ДНЯ', title: 'Тренировка дома за 10–15 минут · Living Muslim', h: 'Тренировка дома за 10–15 минут', d: 'Таймер, голос и картинки «как правильно». Без инвентаря и без входа. Бесплатно.', foot: 'Дома, без инвентаря' },
    ask: { kick: 'ПОМОЩНИК', title: 'Спроси помощника Living Muslim', h: 'Спроси помощника о намазе, Коране и привычках', d: 'Юсуф для братьев, Марьям для сестёр. 2 вопроса без входа. Ответы ИИ, не фетва.', foot: 'Ответы ИИ, не фетва' },
    books: { kick: 'КНИГИ', title: 'Читалка и пересказ глав · Living Muslim', h: 'Читай свои книги, пересказ глав по желанию', d: 'PDF, EPUB, TXT: файл остаётся на телефоне. Пересказ глав, главное и карточки для повторения. Бесплатно.', foot: 'Свои книги, пересказ по желанию', pts: '{0} мысли из «{1}»', ch: 'Главное из главы' },
    circle: { kick: 'КРУГ', h: 'Тебя зовут в круг', named: 'Тебя зовут в круг «{0}»', by: '{0} зовёт тебя в круг', byNamed: '{0} зовёт тебя в круг «{1}»', d: 'Намаз, Коран и привычки вместе с близкими. Присоединяйся в Living Muslim.', foot: 'Вместе легче не бросать' },
    adv: '{0} советует: {1}',
    namaz: { kick: 'КАК СОВЕРШАТЬ НАМАЗ', foot: 'По шагам, с картинками', h: 'Как совершать намаз: по шагам, с картинками', title: 'Как совершать намаз: пошагово с картинками для начинающих (брат и сестра) · Living Muslim', d: 'Как правильно совершать намаз по шагам: омовение, такбир, Фатиха, руку, суджуд, ташаххуд и салам. Слова на арабском с транскрипцией и переводом, 2, 3 и 4 ракаата, для братьев и сестёр, ханафи и шафии.', steps: 'Намаз по шагам', plan: 'Сколько ракаатов и что читать', read: 'Что читать в намазе', wudu: 'Омовение (вуду) по шагам', after: 'После омовения скажи:', madhab: 'Ханафи и шафии: в чём разница', hanafi: 'Ханафи', shafii: 'Шафии', mistakes: 'Частые ошибки новичков', faq: 'Частые вопросы', sister: 'Сестре', fard: 'фард', test: 'Тест «Намаз и Коран»', newp: 'Новый путь для новых мусульман', duas: 'Дуа на каждый случай', prayer: 'Время намаза', home: 'Как совершать намаз' },
    jobs: { kick: 'РАБОТА', ad: 'Открыть вакансию', foot: 'Вакансии · фриланс · помощь с письмом', h: 'Работа для мусульман: вакансии и фриланс без харама и обмана', title: 'Работа для мусульман: вакансии и фриланс без харама и обмана · Living Muslim', d: 'Работа руками и удалённо: сантехник, электрик, строитель, водитель, повар, дизайнер, программист, переводчик. Скрываем алкоголь, азартные игры, проценты и обман. Поиск бесплатный, без входа.',
      how: 'Как это работает', steps: ['Отметь, что умеешь, где живёшь и какие языки знаешь. Ответы остаются на твоём телефоне.', 'Посмотри подборку. У каждой вакансии видно, откуда она, сколько платят и что сказано о графике и молитве. Кнопка «Берут иностранцев» оставляет тех, кто готов взять человека не из ЕС.', 'Нашёл вакансию сам? Вставь её текст, и помощник проверит его на запретное и обман.', 'Откликнись на сайте источника. Помощник поможет написать письмо, собрать резюме и подготовиться к разговору.'],
      hands: 'Рабочие профессии', desk: 'Работа за компьютером и с людьми', hide: 'Что мы скрываем', hideD: 'Мы не показываем вакансии, где видны', mark: 'Спорное (страхование, банки, криптовалюта) мы помечаем, но не решаем за человека. О намазе и хиджабе пишем, только если это сказано в объявлении.', src: 'Откуда вакансии', remote: 'удалённая работа', qs: 'Частые вопросы',
      faq: [['В каких странах есть работа?', 'Удалённая работа и фриланс есть для многих стран. Работа на месте сейчас есть в Бельгии, Чехии, Латвии и Швеции. В Чехии видно, берёт ли работодатель людей не из ЕС. Другие страны подключаем.'], ['Как мусульманину найти халяльную работу?', 'Смотри, чем зарабатывает компания и что будешь делать именно ты. Алкоголь, свинина, азартные игры, выдача кредитов под процент и обман не подходят. Если сомневаешься, спроси знающего человека, а у работодателя уточни свои обязанности.'], ['Как спросить у работодателя о намазе?', 'Коротко и спокойно: «Мне нужно около 10 минут днём на молитву. Удобно ли это при вашем графике?» Лучше спросить до того, как подпишешь договор.'], ['Как понять, что вакансия обман?', 'Просят деньги вперёд, код из СМС или фото паспорта до договора, общаются только в мессенджере, обещают много денег за простое дело. За работу не платит тот, кто её ищет.'], ['Сколько это стоит?', 'Поиск бесплатный и останется бесплатным. Входить не нужно.']] },
    business: { kick: 'ИСЛАМСКИЙ БИЗНЕС', foot: 'Что можно · чего нельзя · как исправить', h: 'Исламский бизнес: что делать, если сделка вызывает вопрос', title: 'Исламский бизнес: что можно и чего нельзя в торговле и сделках · Living Muslim', d: '20 ситуаций предпринимателя: кредит, инвестор, рассрочка, партнёр, работники, акции, страхование. Что можно, чего нельзя, аят или хадис с источником, оба мнения там, где учёные расходятся.', one: '{0}: что можно по исламу и чего нельзя · Living Muslim', home: 'Исламский бизнес', yes: 'Можно', no: 'Нельзя', dis: 'Учёные расходятся', src: 'Источник', cl: 'Правда ли это хадис?', deal: 'Проверка сделки: 5 вопросов', docs: 'Черновики договоров', ask: 'Спроси учёного или юриста: это справка, а не фетва. Свой случай покажи тому, кто знает.', paid: 'Платный сервис. Пока бесплатно, потому что идёт развитие.' },
    tibb: { kick: 'МЕДИЦИНА ПРОРОКА ﷺ', foot: 'Когда к врачу · сунна · дуа', h: 'Медицина Пророка ﷺ: что делать, если дома кто-то заболел', title: 'Медицина Пророка ﷺ: что делать, если дома кто-то заболел · Living Muslim', d: '20 ситуаций на каждый день: жар у ребёнка, кашель, живот, бессонница, тревога. Когда к врачу, достоверный хадис с источником, что сделать дома и дуа. Мёд, чёрный тмин, тальбина: кому нельзя. Бесплатно.', one: '{0}: сунна, что сделать дома и дуа · Living Muslim', rem: '{0} в сунне: как применяют и кому нельзя · Living Muslim', home: 'Медицина Пророка ﷺ', all: 'Все ситуации', kit: 'Аптечка сунны', cl: 'Правда ли это?', sos: 'Когда звонить 112', red: 'Срочно к врачу или 112, если', doc: 'Покажись врачу, если', say: 'Коран и сунна', do: 'Что сделать сейчас', duas: 'Дуа', no: 'Кому нельзя', use: 'Как применяют дома', dis: 'Учёные расходятся', warn: 'Это справочник, он не ставит диагноз и не заменяет врача. Лекарства, которые назначил врач, не отменяй.' },
    dua: { kick: 'ДУА', foot: 'Арабский · транскрипция · перевод', h: 'Дуа на каждый случай', title: 'Дуа на каждый случай: {0} дуа с транскрипцией и переводом · Living Muslim', d: '{0} дуа из «Крепости мусульманина» и Корана по разделам: дом, еда, сон, дорога, намаз, погода, трудности, Рамадан. Текст на арабском, транскрипция, перевод и источник. Бесплатно.', one: '{0}: текст на арабском, транскрипция и перевод · Living Muslim', oneD: '{0} Перевод: «{1}» Источник: {2}.', src: 'Источник', note: 'Как читать', all: 'Все дуа', more: 'Ещё в разделе «{0}»', home: 'Дуа', azkar: 'Утренние и вечерние азкары' },
    qc: { kick: 'КИБЛА', foot: 'Кибла из твоего города', h: 'Кибла {0}', title: 'Кибла {0}: {1}°, {2} · Living Muslim', d: 'Направление на Каабу {0}: {1}° от севера по часовой стрелке ({2}), до Мекки {3} км. Компас онлайн в телефоне, бесплатно.', faq: 'Частые вопросы',
      q1: 'В какую сторону кибла {0}?', a1: '{0}° от севера по часовой стрелке, это {1}.', q2: 'Сколько километров до Мекки, если ты {0}?', a2: 'Около {0} км по прямой (по дуге большого круга).',
      q3: 'Как найти киблу без компаса?', a3: 'Встань лицом на север и повернись по часовой стрелке на {0}°. Или посмотри на михраб ближайшей мечети: он всегда к кибле.', q4: 'Почему на карте линия кажется кривой?', a4: 'Кибла считается по кратчайшему пути на шаре Земли, поэтому на плоской карте он выглядит дугой.',
      prayer: 'Время намаза {0}', rm: 'Рамадан 2027 {0}', near: 'Рядом', all: 'Все города', compass: 'Компас онлайн',
      dirs: ['север', 'северо-северо-восток', 'северо-восток', 'восток-северо-восток', 'восток', 'восток-юго-восток', 'юго-восток', 'юго-юго-восток', 'юг', 'юго-юго-запад', 'юго-запад', 'запад-юго-запад', 'запад', 'запад-северо-запад', 'северо-запад', 'северо-северо-запад'] },
    cty: { kick: 'ВРЕМЯ НАМАЗА', foot: 'Время для твоего города', h: 'Время намаза: {0}', title: 'Время намаза: {0}, {1} городов · Living Muslim', d: 'Время намаза, Рамадан 2027 и кибла в {0} городах страны «{1}». Бесплатно, без регистрации.', prayer: 'Намаз', rm: 'Рамадан', qibla: 'Кибла', all: 'Все страны', allD: 'Время намаза, Рамадан 2027 и кибла в {0} городах {1} стран. Бесплатно, без регистрации.' },
    rmc: { kick: 'РАМАДАН {0}', foot: 'Сухур и ифтар', h: 'Рамадан {0} {1}', title: 'Рамадан {0} {1}: сухур и ифтар на каждый день · Living Muslim', d: '{0} – {1} {2}. Сухур до {3}, ифтар в {4} в первый день. Таблица на 30 дней, календарь, напоминания. Бесплатно.', day: 'День', date: 'Дата', suhoor: 'Сухур до', iftar: 'Ифтар', len: 'Пост', maybe: 'если в месяце 30 дней', faq: 'Частые вопросы',
      q1: 'Когда начинается Рамадан {0} {1}?', a1: 'По календарю Умм аль-Кура первый пост {0}, вечером накануне таравих. Точный день решает луна, возможен сдвиг на день.',
      q2: 'До скольки можно есть сухур {0}?', a2: 'До Фаджра: в первый день до {0}, в последний до {1}.',
      q3: 'Во сколько ифтар {0}?', a3: 'В Магриб: в первый день в {0}, в последний в {1}.',
      q4: 'Сколько длится пост {0}?', a4: 'От {0} в начале до {1} в конце месяца.',
      q5: 'Когда Ураза-байрам {0}?', a5: 'Ожидается {0}, если в месяце 29 дней, или на день позже.',
      q6: 'По какому методу время?', a6: '{0}. В мечети время может отличаться на несколько минут.',
      near: 'Рядом', more: 'Ещё про {0}', prayer: 'Время намаза {0}', all: 'Рамадан {0} во всех городах', allH: 'Рамадан {0}: сухур и ифтар по городам', datesTitle: 'Рамадан {0}: даты начала и конца · Living Muslim', allD: 'Расписание сухура и ифтара на Рамадан {0} в {1} городах: Россия, Средняя Азия, Турция, Залив, Европа и Америка. Бесплатно.', home: 'Рамадан' },
    city6: { polar: 'За полярным кругом в это время года солнце не восходит или не заходит, поэтому часть времён рассчитать нельзя. Спроси в местной мечети, по какому времени там молятся.', title: 'Время намаза {0} сегодня, {1} · Living Muslim', h: 'Время намаза {0}', d: 'Расписание на {0}, кибла и мечети рядом. Бесплатно, без регистрации.', kick: 'ВРЕМЯ НАМАЗА', foot: 'Время для твоего города', month: 'Расписание на {0}', date: 'Дата', sunrise: 'Восход', faq: 'Вопросы', q1: 'Во сколько Фаджр {0} сегодня?', a1: 'В {0}, восход в {1}.', q2: 'Какой метод расчёта?', a2: '{0}, Аср по мазхабу {1}. На странице можно сменить мазхаб.', q3: 'Когда Магриб и ифтар {0} сегодня?', a3: 'Магриб в {0}. В Рамадан это время ифтара.', near: 'Другие города', all: 'Все города', allH: 'Время намаза по городам', allD: 'Время намаза на сегодня и на месяц в {0} городах: Россия, Средняя Азия, Турция, Залив, Европа и Америка. Бесплатно, без регистрации.', hanafi: 'ханафитскому', shafi: 'шафиитскому', methods: { MuslimWorldLeague: 'Всемирная исламская лига', MoonsightingCommittee: 'Moonsighting Committee', NorthAmerica: 'ISNA (Северная Америка)', Egyptian: 'Египетское управление', Karachi: 'Университет Карачи', UmmAlQura: 'Умм аль-Кура (Мекка)', Dubai: 'Дубай', Turkey: 'Диянет (Турция)' } },
    // «Поделиться» в момент результата (05.12.2026): only numbers come in the link, the words are ours.
    res: { wk: '{0} из {1} тренировок на этой неделе', ar: '{0} арабского подряд', en: '{0} английского подряд', test: 'Готовность к умре: {0}%', kh: 'Наш круг прочитал Коран целиком', khD: 'Начни хатм со своими: каждый берёт свободные джузы, в круге видно, сколько прочитано вместе. Бесплатно.' },
    tg: { kick: 'ВМЕСТЕ', azkar: 'Азкары вместе', what: 'утренние и вечерние азкары', K: {
      quran: ['Хатм вместе', 'хатм Корана', 'Каждый берёт свободные джузы. В круге видно, сколько уже прочитано вместе.'],
      workout: ['Тренировка вместе', 'тренировки по 12 минут', '12 минут в день дома. В круге видно только «сделал сегодня», можно мягко напомнить друг другу.'],
      arabic: ['Арабский вместе', 'учить арабский', 'Урок дня 10–15 минут. В круге видно только «позанимался сегодня», можно мягко напомнить.'],
      english: ['Английский вместе', 'учить английский', 'Урок дня 10–15 минут. В круге видно только «позанимался сегодня», можно мягко напомнить.'],
      fast: ['Постимся вместе', 'пост в Рамадан', 'В круге видно только «постился сегодня». Причины пропуска не видит никто.'] }, days: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'дня' : 'дней'}`, by: '{0} зовёт тебя: {1} вместе', anon: 'Тебя зовут: {0} вместе', d: '5 минут утром и вечером. В круге видно только «прочитал сегодня», можно мягко напомнить друг другу.', foot: 'Вместе легче не бросать' },
    city: 'Время намаза: {0}', names: ['Фаджр', 'Зухр', 'Аср', 'Магриб', 'Иша'],
  },
  en: {
    prayer: { kick: 'PRAYER TIMES', title: 'Prayer times · Living Muslim', h: 'Prayer times for your city', d: 'Exact times of the five prayers today for any city in the world, with your madhab. Free, no sign-up.', foot: 'Times for your city' },
    qibla: { kick: 'QIBLA', title: 'Qibla finder: a compass online · Living Muslim', h: 'Where is the qibla? A compass in your phone', d: 'The direction of the Kaaba from anywhere in the world. Free, no sign-up.', foot: 'Qibla from anywhere' },
    mosques: { kick: 'MOSQUES NEARBY', title: 'Mosques near me on a map · Living Muslim', h: 'Mosques near you', d: 'Mosques and prayer rooms near you on a map: ratings, opening hours, phone and directions. Free, no sign-up.', foot: 'Map · ratings · opening hours' },
    zakat: { kick: 'ZAKAT', title: 'Zakat calculator online: today’s nisab · Living Muslim', h: 'Work out your zakat in a minute', d: 'Nisab by gold or silver, 2.5% of what you have held for a year. Your numbers stay on your phone. Free.', foot: 'Your numbers stay on your phone',
      dNow: 'Nisab today: €{0} by gold (85 g), €{1} by silver (595 g). Zakat is 2.5% of what you have held above the nisab for a year. Your numbers stay on your phone. Free.',
      ex: 'Example', exT: 'You have €6,000 in the bank and €1,200 in gold, and a debt of €500 due now. That is €6,700. If it is above the nisab and was held for a year, zakat = 6,700 × 2.5% = €167.50.',
      faq: [['What is the nisab?', 'The minimum from which zakat is paid: the value of 85 g of gold or 595 g of silver. Hanafis and many modern councils use silver, most others gold.'],
        ['How much zakat do I pay?', '2.5% (one fortieth) of money, gold, silver, goods for sale and investments, if the total stayed at or above the nisab for a whole lunar year (354 days).'],
        ['What is zakat not paid on?', 'Your home, your own car, clothes, furniture and tools for work. Debts due now are subtracted.'],
        ['Who can receive zakat?', 'The eight groups named in the Quran (9:60): the poor, the needy, zakat collectors, those whose hearts are to be won, freeing captives, debtors, in the way of Allah and travellers.'],
        ['When is zakat paid?', 'When a lunar year has passed since your wealth reached the nisab. Many pay in Ramadan, but the date is counted from your own start.']] },
    test: {
      umrah: { kick: 'TEST', title: 'Test: are you ready for umrah? · Living Muslim', h: 'Are you ready for umrah?', d: '12 questions, 3 minutes. See what is ready and what is left before the trip. Free.', foot: 'Take the test in 3 minutes' },
      salah: { kick: 'TEST', title: 'Test: prayer and Quran · Living Muslim', h: 'Prayer and Quran: where are you now?', d: 'A short test: what already works in your prayer and Quran reading, and where to start. Free.', foot: 'Take the test in 3 minutes' },
      hard: { kick: 'TEST', title: 'Test: what is hardest for me? · Living Muslim', h: 'What is hardest for me?', d: 'Faith, body, food, mind: a short test shows where it is hardest and where to start. Free.', foot: 'Take the test in 3 minutes' },
    },
    home: { kick: 'APP', title: 'Living Muslim', h: 'Faith that lives every day', d: 'Habits around the five daily prayers: Quran, adhkar, Ramadan, goals and a Circle of close ones. No ads.', foot: 'Free · EN / RU' },
    services: { kick: 'TOOLS', title: 'Tools · Living Muslim', h: 'Prayer, qibla, Quran, adhkar, halal scanner', d: 'Useful things for a Muslim every day. Free, no sign-up.', foot: 'Free · no sign-up' },
    about: { kick: 'ABOUT THE APP', title: 'About Living Muslim', h: 'About Living Muslim', d: 'A free app for Muslims: who makes it, why, and what is inside.', foot: 'English and Russian · no ads' },
    ai: { kick: 'CHATGPT AND CLAUDE', title: 'Living Muslim in ChatGPT and Claude', h: 'Living Muslim in ChatGPT and Claude', d: 'Prayer times, qibla, Ramadan, adhkar and zakat right in the chat, with a link to check.', foot: 'One address · no sign-up' },
    quran: {
      kick: 'QURAN', title: 'Quran with translation and reciters · Living Muslim', h: 'The Quran with translation and 240 reciters',
      d: '114 surahs with translation and transliteration, listen to any of 240 reciters. Free, no sign-up.', foot: 'Read and listen for free',
      sura: 'QURAN · SURAH {0}', suraTitle: 'Surah {0}: Arabic text, transliteration and translation · Quran · Living Muslim', suraH: 'Surah {0} · {1}',
      suraD: '{0}: {1} ayahs, {2}. Arabic text, transliteration in English letters, Saheeh International translation and 240 reciters. Free.', suraFoot: '{0} ayahs · translation and reciters',
      meccan: 'Meccan', medinan: 'Medinan', ayahTitle: '«{0}» · Quran {1}', ayahFoot: 'Surah {0}, ayah {1}',
      list: 'All 114 surahs', h1: 'Surah {1} ({0}): Arabic text, transliteration and translation', faqN: 'How many ayahs are in Surah {0}?', faqA: '{0} ayahs, a {1} surah, number {2} in the Mushaf.', faqT: 'Where can I find the transliteration of Surah {0}?', faqTA: 'The transliteration in English letters is under every ayah on this page. It helps to read along with the reciter but does not replace the Arabic text and a tajweed teacher.', trNote: 'Transliteration',
    },
    azkar: { kick: 'ADHKAR', title: 'Morning and evening adhkar · Living Muslim', h: 'Morning and evening adhkar', d: 'From «Fortress of the Muslim», with transliteration and meaning, a tap counter. 5 minutes in the morning and evening. Free.', foot: '5 minutes morning and evening', m: 'Morning adhkar · 5 minutes', e: 'Evening adhkar · 5 minutes' },
    khutba: { kick: 'KHUTBAH TRANSLATION', title: 'Khutbah translation in the mosque · Living Muslim', h: 'Khutbah translation right in the mosque', d: 'Your phone listens to the imam and shows the translation as text. From Arabic, Turkish and English. Free, sign-in needed.', foot: 'Understand every Jumuah' },
    courses: { kick: 'COURSES', title: 'Courses on Islam and life · Living Muslim', h: 'Courses on Islam and life', d: 'Short video lessons with notes and tests: seerah, stories of the prophets, prayer, business, health. First lesson without sign-up. Free.', foot: 'First lesson without sign-up' },
    course: { kick: 'COURSE', title: 'Course «{0}» · Living Muslim', h: 'A course on Living Muslim', d: 'Video lessons with notes and a test at the end. First lesson without sign-up, free.', by: '{0}. ', foot: 'First lesson without sign-up' },
    new: { kick: 'NEW PATH', title: 'New path: for those who have just accepted Islam · Living Muslim', h: 'New path · 40 small steps', d: 'For those who have just accepted Islam: shahada, purity, wudu, the first prayer. One step a day, calmly and without hurry. Free.', foot: 'One step a day' },
    food: { kick: 'CALORIES BY PHOTO', title: 'Calories from a food photo · Living Muslim', h: 'Take a photo of your food, see the calories', d: 'Calories, protein, fat and carbs from one photo of your plate. Barcodes without sign-up. Free.', foot: 'Calories, protein, fat, carbs' },
    umrah: { kick: 'UMRAH', title: 'Umrah step by step: guide and tawaf counter · Living Muslim', h: 'Umrah step by step', d: 'Ihram, tawaf and sa\'i with a lap counter, preparation and your own duas. Works without sign-up. Free.', foot: 'The rites step by step' },
    basket: { kick: 'SHOPPING', title: 'Shopping list with a budget · Living Muslim', h: 'Shopping list with a budget', d: 'Shopping with a budget, price tags by photo and a shared family list. Free.', foot: 'Everyone sees it at once', named: '{0} invites you to a shared shopping list', shared: 'A shared shopping list', cnt: '{0} items on the list', joinD: 'Tick what you bought and everyone on the list sees it at once.' },
    ramadan: { kick: 'RAMADAN', title: 'Ramadan: suhoor and iftar times · Living Muslim', h: 'Ramadan: suhoor and iftar times', d: 'A countdown to Ramadan, suhoor and iftar times for your city, preparation, fasts and a Quran khatm. Free, no sign-up.', foot: 'Times for your city', next: 'Ramadan in {0}', now: 'Ramadan · day {0}', titleNext: '{0} to Ramadan · suhoor and iftar times · Living Muslim', titleNow: 'Ramadan, day {0}: suhoor and iftar times · Living Muslim', suhoor: 'Suhoor until', iftar: 'Iftar', first: 'first day', today: 'today', dNext: 'Ramadan {0} begins ≈ {1}. ', starts: 'Starts around {0}' },
    english: { kick: 'ENGLISH DAY BY DAY', title: 'English day by day: 10 minutes a day · Living Muslim', h: 'Learning English 10 minutes a day', d: 'Spoken A1 for Russian speakers: phrases with audio, dialogues and speaking. Free.', foot: '10 minutes a day, with audio' },
    nikah: { kick: 'NIKAH', title: 'Nikah by the sunnah: profiles near you, wali, istikhara · Living Muslim', h: 'Nikah by the sunnah: profiles near you', d: 'A profile with a name only if you wish, a wali by the sister\'s choice, brothers and sisters near you, «Interested» → «yes» → contacts. An «Am I ready» test, questions for the families, istikhara and a nikah checklist. Free.', foot: 'Name if you wish, with a wali',
      test: ['TEST', 'Test: am I ready for nikah? · Living Muslim', 'Am I ready for nikah?', '12 questions on faith, character, home, money and family. Only you see the result. Free.', '12 questions, 3 minutes'],
      questions: ['NIKAH', 'Questions for the families before nikah · Living Muslim', 'Questions for the families meeting', 'What to ask at the first meeting of the families before nikah: prayer, home, children, work, parents. Send the list to your parents.', 'For the families meeting'],
      wali: ['NIKAH', 'A request to be a wali · Living Muslim', 'A request to be a wali', 'You are asked to be the wali in the search for a spouse. Open to see what it means. The profile is shown only after signing in.', 'Through family, with a wali'],
      m: ['SISTERS\' MEETING', '', 'An online meeting of sisters', 'A talk about nikah for sisters only. Sign up by the link, ask a question without your name.', 'Sisters only'],
      a: { kick: 'NIKAH PROFILE', f: 'Sister', m: 'Brother', seekF: 'looking for a husband', seekM: 'looking for a wife', title: '{0} · nikah profile · Living Muslim', d: 'A profile without contacts. If you know someone suitable, forward them the link.', closed: 'This profile is no longer looking', closedD: 'The person closed the link. See other profiles near you.', foot: 'No contacts, with respect', yrs: '{0}', wali: 'with a wali', P: { five: 'prays 5 times', try: 'tries 5 times', start: 'starting to pray' }, M: { hanafi: 'Hanafi', shafii: 'Shafi\'i', maliki: 'Maliki', hanbali: 'Hanbali' } } },
    arabic: { kick: 'ARABIC DAY BY DAY', title: 'Arabic day by day: 10 minutes a day · Living Muslim', h: 'Learning Arabic 10 minutes a day', d: 'Fusha A1: phrases with audio, transliteration and cards. The first 3 days without sign-up. Free.', foot: '10 minutes a day, with audio' },
    workout: { kick: 'WORKOUT OF THE DAY', title: 'A home workout in 10–15 minutes · Living Muslim', h: 'A home workout in 10–15 minutes', d: 'A timer, a voice and pictures of the right form. No equipment, no sign-up. Free.', foot: 'At home, no equipment' },
    ask: { kick: 'ASSISTANT', title: 'Ask the Living Muslim assistant', h: 'Ask about prayer, the Quran and habits', d: 'Yusuf for brothers, Maryam for sisters. 2 questions without sign-up. AI answers, not a fatwa.', foot: 'AI answers, not a fatwa' },
    books: { kick: 'BOOKS', title: 'Book reader and chapter summaries · Living Muslim', h: 'Read your own books, chapter summaries if you like', d: 'PDF, EPUB, TXT: the file stays on your phone. Chapter retellings, key points and review cards. Free.', foot: 'Your books, summaries if you like', pts: '{0} ideas from «{1}»', ch: 'Key points of a chapter' },
    circle: { kick: 'CIRCLE', h: 'You are invited to a circle', named: 'You are invited to the circle «{0}»', by: '{0} invites you to a circle', byNamed: '{0} invites you to the circle «{1}»', d: 'Prayer, Quran and habits together with the people close to you. Join on Living Muslim.', foot: 'Easier to keep going together' },
    adv: '{0} recommends: {1}',
    namaz: { kick: 'HOW TO PRAY', foot: 'Step by step, with pictures', h: 'How to pray in Islam: step by step, with pictures', title: 'How to pray Salah: a step-by-step guide with pictures for beginners (men and women) · Living Muslim', d: 'How to perform the Muslim prayer step by step: wudu, takbir, al-Fatiha, ruku, sujud, tashahhud and salam. The words in Arabic with transliteration and meaning, 2, 3 and 4 rak‘ahs, for brothers and sisters, Hanafi and Shafi‘i.', steps: 'The prayer step by step', plan: 'How many rak‘ahs and what to recite', read: 'What to recite in the prayer', wudu: 'Wudu step by step', after: 'After wudu say:', madhab: 'Hanafi and Shafi‘i: the differences', hanafi: 'Hanafi', shafii: 'Shafi‘i', mistakes: 'Common beginner mistakes', faq: 'Questions', sister: 'For sisters', fard: 'fard', test: 'Test: Prayer and Quran', newp: 'New path for new Muslims', duas: 'Duas for every occasion', prayer: 'Prayer times', home: 'How to pray' },
    jobs: { kick: 'JOBS', ad: 'Open the vacancy', foot: 'Vacancies · freelance · help with a letter', h: 'Jobs for Muslims: vacancies and freelance work without haram or scams', title: 'Halal jobs for Muslims: vacancies and freelance work without scams · Living Muslim', d: 'Work with your hands or remote: plumber, electrician, builder, driver, cook, designer, developer, translator. Alcohol, gambling, interest and scams are hidden. Free search, no sign-in.',
      how: 'How it works', steps: ['Mark what you can do, where you live and which languages you speak. The answers stay on your phone.', 'Look through your list. Every job shows where it comes from, what it pays and what it says about hours and prayer. The button “Hire from abroad” keeps only employers ready to take people from outside the EU.', 'Found a job yourself? Paste its text and the assistant checks it for anything questionable and for scams.', 'Apply on the website of the source. The assistant helps with a letter, a CV and a rehearsal of the interview.'],
      hands: 'Trades and hands-on work', desk: 'Desk work and work with people', hide: 'What we hide', hideD: 'We do not show jobs that involve', mark: 'What people differ about (insurance, banks, crypto) is marked, not decided for you. We write about prayer and hijab only when the ad itself says it.', src: 'Where the jobs come from', remote: 'remote work', qs: 'Common questions',
      faq: [['Which countries have jobs?', 'Remote jobs and freelance work are open to many countries. Work on site is now in Belgium, Czechia, Latvia and Sweden. Czech ads say whether the employer hires people from outside the EU. We are adding other countries.'], ['How can a Muslim find a halal job?', 'Look at how the company earns and at what you yourself would do. Alcohol, pork, gambling, lending with interest and deceit are out. If in doubt, ask a knowledgeable person, and ask the employer about your exact duties.'], ['How do I ask an employer about prayer?', 'Briefly and calmly: “I need about 10 minutes in the afternoon for prayer. Would that fit your schedule?” It is best to ask before you sign.'], ['How do I recognise a job scam?', 'They ask for money up front, a code from an SMS or a passport photo before a contract, talk only in a messenger, or promise a lot for a simple task. The person looking for work never pays for it.'], ['What does it cost?', 'The search is free and stays free. No sign-in needed.']] },
    business: { kick: 'ISLAMIC BUSINESS', foot: 'What is allowed · what is not · how to fix it', h: 'Islamic business: what to do when a deal raises a question', title: 'Islamic business: what is allowed in trade and deals and what is not · Living Muslim', d: '20 situations of a business owner: a loan, an investor, instalments, a partner, employees, shares, insurance. What is allowed and what is not, the ayah or hadith with its source, and both opinions where scholars differ.', one: '{0}: what Islam allows and what it does not · Living Muslim', home: 'Islamic business', yes: 'Allowed', no: 'Not allowed', dis: 'Scholars differ', src: 'Source', cl: 'Is it really a hadith?', deal: 'Check a deal: 5 questions', docs: 'Drafts of contracts', ask: 'Ask a scholar or a lawyer: this is a reference, not a fatwa. Show your own case to someone who knows.', paid: 'A paid service. Free for now, while it is being developed.' },
    tibb: { kick: 'PROPHETIC MEDICINE', foot: 'When to see a doctor · sunnah · dua', h: 'Prophetic medicine: what to do when someone at home is ill', title: 'Prophetic medicine (Tibb an-Nabawi): what to do when someone is ill · Living Muslim', d: '20 everyday situations: a child with a fever, cough, stomach ache, sleeplessness, anxiety. When to see a doctor, an authentic hadith with its source, what to do at home and duas. Honey, black seed, talbina: who must not take them. Free.', one: '{0}: the sunnah, what to do at home and duas · Living Muslim', rem: '{0} in the sunnah: how it is used and who should avoid it · Living Muslim', home: 'Prophetic medicine', all: 'All situations', kit: 'Sunnah remedies', cl: 'Is it true?', sos: 'When to call 112', red: 'Urgently to a doctor, or call 112, if', doc: 'See a doctor if', say: 'The Quran and sunnah', do: 'What to do now', duas: 'Duas', no: 'Who should avoid it', use: 'How it is used at home', dis: 'Scholars differ', warn: 'This is a reference: it does not diagnose and does not replace a doctor. Do not stop medicine your doctor prescribed.' },
    dua: { kick: 'DUA', foot: 'Arabic · transliteration · meaning', h: 'Duas for every occasion', title: 'Duas for every occasion: {0} duas with transliteration and translation · Living Muslim', d: '{0} duas from Hisn al-Muslim and the Quran by section: home, food, sleep, travel, prayer, weather, hardship, Ramadan. Arabic text, transliteration, meaning and source. Free.', one: '{0}: Arabic text, transliteration and meaning · Living Muslim', oneD: '{0} Meaning: “{1}” Source: {2}.', src: 'Source', note: 'How to say it', all: 'All duas', more: 'More in “{0}”', home: 'Duas', azkar: 'Morning and evening adhkar' },
    qc: { kick: 'QIBLA', foot: 'Qibla from your city', h: 'Qibla direction in {0}', title: 'Qibla in {0}: {1}°, {2} · Living Muslim', d: 'The direction of the Kaaba from {0}: {1}° clockwise from north ({2}), {3} km to Mecca. A compass online on your phone, free.', faq: 'Questions',
      q1: 'Which way is the qibla in {0}?', a1: '{0}° clockwise from north, that is {1}.', q2: 'How far is Mecca from {0}?', a2: 'About {0} km in a straight line (along the great circle).',
      q3: 'How do I find the qibla without a compass?', a3: 'Face north and turn clockwise by {0}°. Or look at the mihrab of the nearest mosque: it always faces the qibla.', q4: 'Why does the line look curved on a map?', a4: 'The qibla follows the shortest path over the globe, so on a flat map it looks like an arc.',
      prayer: 'Prayer times in {0}', rm: 'Ramadan 2027 in {0}', near: 'Nearby', all: 'All cities', compass: 'Compass online',
      dirs: ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'] },
    cty: { kick: 'PRAYER TIMES', foot: 'Times for your city', h: 'Prayer times in {0}', title: 'Prayer times in {0}: {1} cities · Living Muslim', d: 'Prayer times, Ramadan 2027 and qibla in {0} cities of {1}. Free, no sign-up.', prayer: 'Prayer', rm: 'Ramadan', qibla: 'Qibla', all: 'All countries', allD: 'Prayer times, Ramadan 2027 and qibla in {0} cities of {1} countries. Free, no sign-up.' },
    rmc: { kick: 'RAMADAN {0}', foot: 'Suhoor and iftar', h: 'Ramadan {0} in {1}', title: 'Ramadan {0} in {1}: suhoor & iftar timetable · Living Muslim', d: '{0} – {1} {2}. Suhoor until {3}, iftar at {4} on day one. Full 30-day table, calendar, reminders. Free.', day: 'Day', date: 'Date', suhoor: 'Suhoor until', iftar: 'Iftar', len: 'Fast', maybe: 'if the month has 30 days', faq: 'Questions',
      q1: 'When does Ramadan {0} start in {1}?', a1: 'By the Umm al-Qura calendar the first fast is on {0}, with tarawih the evening before. The moon decides the exact day, it may move by one day.',
      q2: 'Until what time can I eat suhoor in {0}?', a2: 'Until Fajr: {0} on the first day, {1} on the last.',
      q3: 'What time is iftar in {0}?', a3: 'At Maghrib: {0} on the first day, {1} on the last.',
      q4: 'How long is the fast in {0}?', a4: 'From {0} at the start to {1} at the end of the month.',
      q5: 'When is Eid al-Fitr in {0}?', a5: 'Expected on {0} if the month has 29 days, or a day later.',
      q6: 'Which calculation method is used?', a6: '{0}. Your mosque may differ by a few minutes.',
      near: 'Nearby', more: 'More about {0}', prayer: 'Prayer times in {0}', all: 'Ramadan {0} in all cities', allH: 'Ramadan {0}: suhoor and iftar by city', datesTitle: 'Ramadan {0}: Start and End Dates · Living Muslim', allD: 'Suhoor and iftar timetables for Ramadan {0} in {1} cities: Russia, Central Asia, Turkey, the Gulf, Europe and America. Free.', home: 'Ramadan' },
    city6: { polar: 'Beyond the polar circle the sun does not rise or does not set at this time of year, so some times cannot be calculated. Ask your local mosque which times it follows.', title: 'Prayer times in {0} today, {1} · Living Muslim', h: 'Prayer times in {0}', d: 'The timetable for {0}, qibla and mosques nearby. Free, no sign-up.', kick: 'PRAYER TIMES', foot: 'Times for your city', month: 'Timetable for {0}', date: 'Date', sunrise: 'Sunrise', faq: 'Questions', q1: 'What time is Fajr in {0} today?', a1: 'At {0}, sunrise at {1}.', q2: 'Which calculation method is used?', a2: '{0}, Asr by the {1} madhab. You can change the madhab on the page.', q3: 'When are Maghrib and iftar in {0} today?', a3: 'Maghrib is at {0}. In Ramadan this is iftar time.', near: 'Other cities', all: 'All cities', allH: 'Prayer times by city', allD: 'Prayer times for today and the month in {0} cities: Russia, Central Asia, Turkey, the Gulf, Europe and America. Free, no sign-up.', hanafi: 'Hanafi', shafi: 'Shafi', methods: { MuslimWorldLeague: 'Muslim World League', MoonsightingCommittee: 'Moonsighting Committee', NorthAmerica: 'ISNA (North America)', Egyptian: 'Egyptian authority', Karachi: 'University of Karachi', UmmAlQura: 'Umm al-Qura (Mecca)', Dubai: 'Dubai', Turkey: 'Diyanet (Turkey)' } },
    res: { wk: '{0} of {1} workouts this week', ar: '{0} of Arabic in a row', en: '{0} of English in a row', test: 'Ready for umrah: {0}%', kh: 'Our circle read the whole Quran', khD: 'Start a khatm with your people: everyone takes free juz, the circle sees how much is read together. Free.' },
    tg: { kick: 'TOGETHER', azkar: 'Adhkar together', what: 'the morning and evening adhkar', K: {
      quran: ['Khatm together', 'a Quran khatm', 'Everyone takes free juz. The circle sees how much is read together.'],
      workout: ['Workout together', '12-minute workouts', '12 minutes a day at home. The circle only sees «done today», and you can gently remind each other.'],
      arabic: ['Arabic together', 'learning Arabic', 'A 10–15 minute lesson a day. The circle only sees «studied today».'],
      english: ['English together', 'learning English', 'A 10–15 minute lesson a day. The circle only sees «studied today».'],
      fast: ['Fasting together', 'the Ramadan fast', 'The circle only sees «fasted today». Nobody sees the reasons for a missed day.'] }, days: (n) => `${n} ${n === 1 ? 'day' : 'days'}`, by: '{0} invites you: {1} together', anon: 'You are invited: {0} together', d: '5 minutes morning and evening. The circle only sees «read today», and you can gently remind each other.', foot: 'Easier to keep going together' },
    city: 'Prayer times: {0}', names: ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'],
  },
};

const fill = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[Number(i)] ?? '');
const hostOf = (req) => String(req.headers['x-forwarded-host'] || req.headers.host || 'living-muslim.app').replace(/[^a-z0-9.:-]/gi, '');

/** Today's five times for a place shared in the link (?lat=&lng=&tz=&m=&z=), or null. */
function linkTimes(q, lang) {
  const lat = Number(q.lat), lng = Number(q.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  let tz = clean(q.tz, 60);
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = ''; }
  if (!tz) return null;
  const method = CalculationMethod[clean(q.m, 30)] ? clean(q.m, 30) : 'MuslimWorldLeague';
  const params = CalculationMethod[method]();
  params.madhab = q.z === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const coords = new Coordinates(lat, lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  // «Today» where the place is: the date there, at noon, so the day does not slip at night.
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [y, mo, d] = ymd.split('-').map(Number);
  const t = new PrayerTimes(coords, new Date(y, mo - 1, d, 12), params);
  const hm = (x) => hmIn(x, tz);
  const day = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ru-RU', { timeZone: tz, day: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, mo - 1, d, 12)));
  return { city: clean(q.c, 40), day, times: [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha].map(hm) };
}

const HIJRI = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
const hijri = (dt) => { const p = HIJRI.formatToParts(dt); const g = (k) => Number(p.find((v) => v.type === k)?.value); return { day: g('day'), month: g('month'), year: g('year') }; };
/** Ramadan as seen today (Umm al-Qura, like the app): «через N дней» or «день N», and suhoor/iftar for the place in the
 * link on its first day (or today), if the link has one. */
const ruDays = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'дня' : 'дней');
function ramadanInfo(q, lang) {
  let tz = clean(q.tz, 60);
  try { new Intl.DateTimeFormat('en', { timeZone: tz || 'UTC' }); } catch { tz = ''; }
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [y, mo, d] = ymd.split('-').map(Number);
  let i = 0, h = null;
  for (; i <= 400; i++) { h = hijri(new Date(Date.UTC(y, mo - 1, d + i, 12))); if (h.month === 9) break; }
  if (!h || h.month !== 9) return null;
  const state = i === 0 ? 'now' : 'next';
  const startI = state === 'now' ? 0 : i;
  const at = new Date(Date.UTC(y, mo - 1, d + startI, 12));
  const date = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(at);
  let times = null;
  const lat = Number(q.lat), lng = Number(q.lng);
  if (tz && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && q.lat !== undefined) {
    const method = CalculationMethod[clean(q.m, 30)] ? clean(q.m, 30) : 'MuslimWorldLeague';
    const params = CalculationMethod[method]();
    params.madhab = q.z === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
    const coords = new Coordinates(lat, lng);
    params.highLatitudeRule = HighLatitudeRule.recommended(coords);
    const pt = new PrayerTimes(coords, new Date(y, mo - 1, d + startI, 12), params);
    const hm = (x) => hmIn(x, tz);
    times = [hm(pt.fajr), hm(pt.maghrib)];
  }
  return { state, day: state === 'now' ? h.day : 0, daysTo: i, year: h.year, date, city: clean(q.c, 40), times };
}

// The Quran's text (the same files the app reads), kept for the life of the function.
const QURAN = {};
function quranData(lang) {
  if (!QURAN[lang]) {
    QURAN[lang] = readFile(new URL(`../public/quran-${lang}.json`, import.meta.url), 'utf8').then(JSON.parse);
    QURAN[lang].catch(() => { delete QURAN[lang]; });
  }
  return QURAN[lang];
}

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
/** The first name behind a personal link's code (supabase/ref-links.sql). */
async function refNameOf(code) {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_ref_name`, { method: 'POST', headers: { apikey: SBKEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code }), signal: AbortSignal.timeout(2000) });
    if (!r.ok) return '';
    const n = await r.json();
    return typeof n === 'string' ? n.replace(/[<>"&]/g, '').slice(0, 30) : '';
  } catch { return ''; }
}
const SBKEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
/** A course's title: a starter one from the catalog, else the owner's list (lm_courses). */
async function courseInfo(id, lang) {
  const b = BUILTIN_INFO[id];
  if (b) return { t: lang === 'en' ? b.te : b.t, c: lang === 'en' ? b.ce : b.c };
  try {
    const r = await fetch(`${SB}/rest/v1/lm_courses?yt=eq.${encodeURIComponent(id)}&select=title,channel,hidden&limit=1`, { headers: { apikey: SBKEY }, signal: AbortSignal.timeout(2500) });
    const [row] = r.ok ? await r.json() : [];
    return row && !row.hidden ? { t: clean(row.title, 90), c: clean(row.channel, 60) } : null;
  } catch { return null; }
}
/** A family list by its code (supabase/basket-peek.sql): the first member's name and the number of lines. */
async function basketPeek(code) {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_basket_peek`, { method: 'POST', headers: { apikey: SBKEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code }), signal: AbortSignal.timeout(2500) });
    const j = r.ok ? await r.json() : null;
    return j ? { name: clean(j.name, 40), n: Array.isArray(j.items) ? j.items.filter((x) => !x?.got).length : 0 } : null;
  } catch { return null; }
}
/** A nikah profile by its share link (supabase/nikah-share.sql): no name, no contact; the photo only if the person chose «Видно». */
async function nikahPeek(code) {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_nikah_share_peek`, { method: 'POST', headers: { apikey: SBKEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code, p_count: false }), signal: AbortSignal.timeout(2500) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** A meeting for sisters (supabase/nikah-grow.sql): title and words for the preview, never the link of the broadcast. */
async function meetPeek(code) {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_nikah_meet_page`, { method: 'POST', headers: { apikey: SBKEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code }), signal: AbortSignal.timeout(2500) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** A result in the link (only numbers): ?rw=3-4 workouts this week, ?rs=7 days in a row, ?rp=80 test percent. */
function resOf(q, s, lang) {
  const x = T[lang].res;
  if (s === 'workout') { const m = /^(\d{1,2})-(\d{1,2})$/.exec(String(q.rw || '')); if (m && +m[1] > 0 && +m[1] <= +m[2] && +m[2] <= 14) return { h: fill(x.wk, m[1], m[2]), q: { rw: `${m[1]}-${m[2]}` } }; }
  if (s === 'arabic' || s === 'english') {
    const n = parseInt(String(q.rs || ''), 10);
    if ([3, 7, 30].includes(n)) return { h: fill(s === 'arabic' ? x.ar : x.en, lang === 'en' ? `${n} days` : `${n} ${ruDays(n)}`), q: { rs: String(n) } };
  }
  if (s === 'test') { const n = parseInt(String(q.rp || ''), 10); if (n >= 0 && n <= 100 && String(n) === String(q.rp)) return { h: fill(x.test, n), q: { rp: String(n) } }; }
  return null;
}
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[\s.,;:!?-]+$/, '')}…` : s);

// QR-плакаты для мечетей (step 5, 05.12.2026, supabase/posters.sql): /m/<code> is one mosque's prayer times.
export async function posterGet(code) {
  if (!/^[a-z0-9-]{3,30}$/.test(code)) return null;
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_poster_get`, { method: 'POST', headers: { apikey: SBKEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code }), signal: AbortSignal.timeout(2500) });
    const j = r.ok ? await r.json() : null;
    return j && Number.isFinite(j.lat) ? { code: j.code, name: clean(j.name, 80), addr: clean(j.addr, 120), lat: j.lat, lng: j.lng, tz: clean(j.tz, 40) } : null;
  } catch { return null; }
}
/** The listed city nearest to a point: its method, madhab and (without a zone of its own) its clock. */
export function nearestCity(lat, lng) {
  const r = Math.PI / 180;
  let best = CITIES[0], bd = Infinity;
  for (const c of CITIES) {
    const x = (c.lng - lng) * Math.cos(((c.lat + lat) / 2) * r), y = c.lat - lat, d = x * x + y * y;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
const tzOk = (z) => { try { if (!z) return false; new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
/** A mosque as a "city": its own place, the nearest city's method, madhab and neighbours. */
export function mosqueCity(p) {
  const n = nearestCity(p.lat, p.lng);
  return { ...n, lat: p.lat, lng: p.lng, tz: tzOk(p.tz) ? p.tz : n.tz, ru: p.name, en: p.name, inRu: `в мечети «${p.name}»`, slug: `m/${p.code}`, near: n.slug };
}
const PT = {
  ru: { prayer: ['Время намаза этой мечети в твоём телефоне', 'Наведи камеру на код', ['🕌 Пять намазов на каждый день и азан', '📖 Коран: 114 сур, 240 чтецов', '🤲 Утренние и вечерние азкары']],
    ramadan: ['Сухур и ифтар каждый день в телефоне', 'Время по этой мечети, отсчёт до ифтара', ['🌙 Время сухура и ифтара на весь месяц', '📅 Сразу в календарь телефона', '📖 Общий хатм Корана с братьями']],
    khutba: ['Понимай хутбу на своём языке', 'Телефон слушает имама и показывает перевод', []],
    kick: { prayer: 'Мечеть «{0}»', ramadan: 'Рамадан · Мечеть «{0}»', khutba: 'Джума · «{0}»' }, free: 'Бесплатно, без регистрации', noreg: 'Без регистрации',
    print: 'Распечатать или сохранить PDF', hint: 'Повесь плакат с разрешения имама или управляющего мечети.', title: 'Плакат для мечети «{0}»' },
  en: { prayer: ['This mosque’s prayer times on your phone', 'Point your camera at the code', ['🕌 Five prayers every day, with the adhan', '📖 Quran: 114 surahs, 240 reciters', '🤲 Morning and evening adhkar']],
    ramadan: ['Suhoor and iftar every day on your phone', 'Times for this mosque, countdown to iftar', ['🌙 Suhoor and iftar for the whole month', '📅 Straight into your phone’s calendar', '📖 A shared Quran khatm with your brothers']],
    khutba: ['Understand the khutbah in your language', 'Your phone listens to the imam and shows a translation', []],
    kick: { prayer: '{0} mosque', ramadan: 'Ramadan · {0} mosque', khutba: 'Jumuah · {0}' }, free: 'Free, no sign-up', noreg: 'No sign-up',
    print: 'Print or save as PDF', hint: 'Put the poster up with the permission of the imam or the mosque’s managers.', title: 'Poster for {0} mosque' },
};
/** GET ?svc=poster&mq=<code>&k=prayer|ramadan|khutba&l=ru|en: an A4 (khutba: A6) page to print, with the QR. */
export async function posterPrint(req, res) {
  const code = clean(req.query.mq, 30).toLowerCase();
  const p = await posterGet(code);
  if (!p) return res.status(404).end();
  const k = ['prayer', 'ramadan', 'khutba'].includes(String(req.query.k)) ? String(req.query.k) : 'prayer';
  const lang = req.query.l === 'en' ? 'en' : 'ru';
  const x = PT[lang];
  const pre = lang === 'en' ? '/en' : '';
  const url = k === 'khutba' ? `https://living-muslim.app${pre}/khutba?mq=${code}` : `https://living-muslim.app${pre}/m/${code}${k === 'ramadan' ? '?r=1' : ''}`;
  const short = k === 'khutba' ? 'living-muslim.app/khutba' : `living-muslim.app/m/${code}`;
  const qr = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0d3f2b', light: '#ffffff' } });
  const [h, sub, list] = x[k];
  const kick = fill(x.kick[k], p.name);
  const a6 = k === 'khutba';
  const dark = k === 'ramadan';
  const body = a6
    ? `<div class="sheet a6"><div class="arch"></div><div class="row"><div class="qr">${qr}</div><div><div class="k">${esc(kick)}</div><h1>${esc(h)}</h1><p class="sub">${esc(sub)}</p></div></div><div class="ft">${esc(x.noreg)} · <b>${esc(short)}</b></div></div>`
    : `<div class="sheet${dark ? ' dark' : ''}"><div class="arch"></div><div class="k">${esc(kick)}</div><h1>${esc(h)}</h1><p class="sub">${esc(sub)}</p><div class="qr">${qr}</div><ul>${list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><div class="ft">${esc(x.free)} · <b>${esc(short)}</b></div></div>`;
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(fill(x.title, p.name))}</title>
<style>
@page{size:${a6 ? 'A6 landscape' : 'A4'};margin:0}
*{box-sizing:border-box}html,body{margin:0;background:#e9e2d2;font-family:'PT Sans',system-ui,-apple-system,sans-serif;color:#2a2a22}
.bar{max-width:210mm;margin:12px auto;display:flex;flex-direction:column;gap:8px;padding:0 12px}
.bar button{background:#11553a;color:#fff;border:0;border-radius:12px;padding:14px;font-size:16px;font-weight:700;cursor:pointer}
.bar p{margin:0;font-size:14px;color:#6b6255;text-align:center}
.sheet{width:210mm;height:297mm;margin:0 auto 16px;background:#fffdf7;position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;padding:18mm 18mm 14mm;box-shadow:0 8px 30px #0002;overflow:hidden}
.arch{position:absolute;inset:7mm;border:1.2mm solid #c99a3e;border-radius:95mm 95mm 4mm 4mm}
.k{margin-top:22mm;font-size:5mm;letter-spacing:.14em;text-transform:uppercase;color:#b08532;font-weight:700}
h1{font-family:'PT Serif',Georgia,serif;font-size:15mm;line-height:1.12;margin:5mm 0 3mm;color:#11553a}
.sub{font-size:6mm;color:#6b6255;margin:0 0 7mm}
.qr{background:#fff;border:1.2mm solid #11553a;border-radius:6mm;padding:5mm;width:100mm;height:100mm}.qr svg{width:100%;height:100%;display:block}
ul{list-style:none;padding:0;margin:9mm 0 0;font-size:6.4mm;text-align:left}li{margin:2.5mm 0}
.ft{margin-top:auto;font-size:4.6mm;color:#6b6255}.ft b{color:#11553a}
.dark{background:linear-gradient(180deg,#0d3f2b,#11553a);color:#fff}.dark h1{color:#fff}.dark .sub,.dark .ft{color:#e8dcc0}.dark .ft b{color:#f3e3bd}.dark .k{color:#e0c27a}.dark .qr{border-color:#c99a3e}
.a6{width:148mm;height:105mm;padding:10mm 12mm 8mm}.a6 .arch{inset:4mm;border-width:.8mm;border-radius:24mm 24mm 3mm 3mm}
.a6 .row{display:flex;gap:7mm;align-items:center;margin-top:12mm;text-align:left}.a6 .qr{width:48mm;height:48mm;padding:2.5mm;flex:none;border-width:.8mm;border-radius:4mm}
.a6 .k{margin:0;font-size:3.2mm}.a6 h1{font-size:7.6mm;margin:2mm 0}.a6 .sub{font-size:3.8mm;margin:0}.a6 .ft{font-size:3.2mm}
@media print{html,body{background:none}.bar{display:none}.sheet{margin:0;box-shadow:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media screen and (max-width:820px){.sheet{zoom:.45}.a6{zoom:.6}}
</style></head><body>
<div class="bar"><button type="button" onclick="window.print()">${esc(x.print)}</button><p>${esc(x.hint)}</p></div>
${body}
</body></html>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  return res.status(200).send(html);
}

/** A clock time in a zone. Beyond the polar circle the sun may not rise or set for weeks (Murmansk, Norilsk): there is no
 * such time then, and formatting it threw and took the whole page down (24.12.2026). */
export const NO_TIME = '—';
const hmIn = (x, tz) => (Number.isNaN(x.getTime()) ? NO_TIME : new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(x));

/** The date where the city is: [year, month, day]. */
export const cityToday = (c) => new Intl.DateTimeFormat('en-CA', { timeZone: c.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-').map(Number);
/** The six times of any day in a city's own clock (NO_TIME where the sun does not rise or set). The page and the server for
 * ChatGPT and Claude (api/_mcp.js) both count here, so they always agree. */
export function cityDay(c) {
  const params = CalculationMethod[c.method]();
  params.madhab = c.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const coords = new Coordinates(c.lat, c.lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  return (y, mo, d) => { const t = new PrayerTimes(coords, new Date(y, mo - 1, d, 12), params); return [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map((x) => hmIn(x, c.tz)); };
}

/** One city's day and month (step 6, 05.12.2026): today's six times and every day of this month, where the city is. */
function cityTimes(c, lang) {
  const [y, mo, d] = cityToday(c);
  const day6 = cityDay(c);
  const at = (dd) => day6(y, mo, dd);
  const n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const loc = lang === 'en' ? 'en-GB' : 'ru-RU';
  const day = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, mo - 1, d, 12)));
  const month = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', month: 'long' }).format(new Date(Date.UTC(y, mo - 1, 15)));
  const monthIn = month;
  const today = at(d);
  return { day, d, month, monthIn, today, rows: Array.from({ length: n }, (_, i) => [i + 1, ...at(i + 1)]) };
}

const KAABA = [21.4225, 39.8262];
/** Degrees from north to the Kaaba and the great-circle distance in km. */
export function qiblaOf(lat, lng) {
  const r = Math.PI / 180, f1 = lat * r, f2 = KAABA[0] * r, dl = (KAABA[1] - lng) * r;
  const deg = Math.round(((Math.atan2(Math.sin(dl), Math.cos(f1) * Math.tan(f2) - Math.sin(f1) * Math.cos(dl)) / r) + 360) % 360);
  const a = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  return { deg, km: Math.round(2 * 6371 * Math.asin(Math.sqrt(a))) };
}
export const dirOf = (deg, lang) => T[lang].qc.dirs[Math.round(deg / 22.5) % 16];
const kmStr = (km, lang) => km.toLocaleString(lang === 'en' ? 'en-GB' : 'ru-RU').replace(/\u00a0/g, ' ');

/** What a page is about: the words and the address of its picture. */
/** A book of «Библиотека Living Muslim» (Кутуби's shelf «Для всех») for the preview of /books?b=<id> (09.12.2026). */
async function libBook(id) {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_books_lib`, { method: 'POST', headers: { apikey: SBKEY, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(2500) });
    if (!r.ok) return null;
    const l = await r.json();
    return (Array.isArray(l) ? l : []).find((b) => b.id === id) || null;
  } catch { return null; }
}

async function look(req) {
  const lang = req.query.en ? 'en' : 'ru';
  const s = String(req.query.s || '');
  const t = T[lang];
  if (s === 'quran') {
    const q = t.quran;
    // /quran/94/5 arrives as n=94&a=5 (rewrites), the picture asks with k=94/5.
    const [kn, ka] = String(req.query.k || '').split('/');
    const n = Number(req.query.n || kn), a = Number(req.query.a || ka);
    if (!(n >= 1 && n <= 114)) {
      // A circle finished a khatm: the friend is called to start one, nobody's own count is in it.
      if (req.query.kh === '1') return { lang, s, ...q, h: t.res.kh, d: t.res.khD, kh: true, path: '/quran' };
      return { lang, s, ...q, path: '/quran' };
    }
    const data = await quranData(lang).catch(() => null);
    const su = data?.[n - 1];
    if (!su) return { lang, s, ...q, path: `/quran/${n}` };
    const [ar, name0, mean, kind, ayahs] = su;
    // Russian pages name the surah in Russian («Сура Аль-Фатиха»), as people search for it.
    const name = lang === 'ru' && SURAH_RU[n - 1] ? SURAH_RU[n - 1][0].toUpperCase() + SURAH_RU[n - 1].slice(1) : name0;
    // Surahs people search by their first words (Рашид 08.12: «iqra bismi rabbika surah» → /quran/96).
    const aka = SURA_AKA[n]?.[lang];
    const nameT = aka ? `${name} (${aka[0]})` : name;
    const base = { lang, s, n, su, name, h1: fill(q.h1, n, nameT, mean) };
    if (a >= 1 && a <= ayahs.length) {
      const [aar, atr] = ayahs[a - 1];
      return { ...base, a, ar: aar, tr: atr, kick: `${q.kick} · ${n}:${a}`, h: fill(q.ayahFoot, name, a), d: cut(atr, 300), foot: fill(q.ayahFoot, name, a), title: fill(q.ayahTitle, cut(atr, 70), `${n}:${a}`), path: `/quran/${n}/${a}` };
    }
    return { ...base, arName: ar, kick: fill(q.sura, n), h: fill(q.suraH, name, mean), d: (aka ? `${aka[1]} ` : '') + fill(q.suraD, mean, ayahs.length, kind === 'meccan' ? q.meccan : q.medinan), foot: fill(q.suraFoot, ayahs.length), title: fill(q.suraTitle, nameT, n), path: `/quran/${n}` };
  }
  if (s === 'azkar') {
    const p = req.query.p === 'm' || req.query.p === 'e' ? req.query.p : '';
    return { lang, s, ...t.azkar, ...(p ? { h: t.azkar[p], p } : {}), path: '/azkar' };
  }
  if (s === 'course') {
    const id = clean(req.query.k, 64).replace(/[^\w-]/g, '');
    if (!id) return null;
    const c = await courseInfo(id, lang);
    const x = t.course;
    return { lang, s, k: id, kick: x.kick, foot: x.foot, h: c?.t || x.h, d: `${c?.c ? fill(x.by, c.c) : ''}${x.d}`, title: c ? fill(x.title, c.t) : x.h, path: `/course/${id}` };
  }
  if (['mosques', 'khutba', 'courses', 'new', 'food', 'umrah', 'arabic', 'english', 'workout', 'ask'].includes(s)) {
    const r = resOf(req.query, s, lang);
    return { lang, s, ...t[s], ...(r ? { h: r.h, res: r.q } : {}), path: `/${s}` };
  }
  if (s === 'nikah') {
    // Only the service, the test, the questions or a wali request: no person's data ever reaches a preview.
    const x = t.nikah, k = String(req.query.k || '');
    const am = /^a\.([a-z0-9]{6,12})$/.exec(k) || (k === 'a' && /^[a-z0-9]{6,12}$/.test(String(req.query.c || '')) ? [0, String(req.query.c)] : null);
    if (am) {
      // A profile shared by its owner (05.12.2026): gender, age, city, prayer, madhab, one line; never a name or a contact.
      const a = x.a, code = am[1], pk = await nikahPeek(code);
      const base = { lang, s, k: `a.${code}`, kick: a.kick, foot: a.foot, path: `/nikah/a/${code}`, noindex: true };
      if (!pk || pk.state !== 'ok') return { ...base, h: a.closed, d: a.closedD, title: `${a.closed} · Living Muslim` };
      const d = pk.data || {}, g = pk.gender === 'f' ? 'f' : 'm';
      const nm = clean(d.name, 30);
      const who = `${nm || (g === 'f' ? a.f : a.m)}${d.age ? `, ${fill(a.yrs, clean(String(d.age), 3))}` : ''}`;
      const head = `${who} · ${g === 'f' ? a.seekF : a.seekM}`;
      const pills = [clean(d.city, 40), a.P[d.prayer], a.M[d.madhab], pk.wali ? a.wali : ''].filter(Boolean);
      const about = clean(pk.about, 160);
      const pic = typeof pk.pic === 'string' && /^data:image\/jpeg;base64,/.test(pk.pic) && pk.pic.length < 200000 ? pk.pic : null;
      return { ...base, h: head, title: fill(a.title, who), d: `${pills.join(' · ')}${about ? `. «${cut(about, 120)}»` : ''}. ${a.d}`, nk: { pills, about, pic } };
    }
    if (k === 'm') { // a meeting for sisters: its title, never the link of the broadcast or who signed up
      const code = /^[a-z0-9]{6,12}$/.test(String(req.query.c || '')) ? String(req.query.c) : '', m = code ? await meetPeek(code) : null, y = x.m;
      return { lang, s, kick: y[0], title: `${m?.title ? clean(m.title, 100) : y[2]} · Living Muslim`, h: m?.title ? clean(m.title, 100) : y[2], d: m?.about ? cut(clean(m.about, 300), 180) : y[3], foot: y[4], path: code ? `/nikah/m/${code}` : '/nikah', noindex: true };
    }
    const sub = ['test', 'questions', 'wali'].includes(k) ? x[k] : null;
    if (!sub) return { lang, s, kick: x.kick, title: x.title, h: x.h, d: x.d, foot: x.foot, path: '/nikah', ...(k === 'p' ? { noindex: true } : {}) };
    return { lang, s, k, kick: sub[0], title: sub[1], h: sub[2], d: sub[3], foot: sub[4], path: k === 'wali' ? '/nikah' : `/nikah/${k}`, ...(k === 'wali' ? { noindex: true } : {}) };
  }
  if (s === 'ramadan' && req.query.city) {
    // «Рамадан 2027 в <городе>» (06.12.2026): /ramadan-2027/<city> comes as city=…, /ramadan-2027 as city=cities.
    const slug = clean(req.query.city, 40).toLowerCase();
    const x = t.rmc, Y = RM_YEAR;
    const cityQ = { city: slug };
    if (slug === 'cities') {
      const dd = rmDatesText(lang);
      return { lang, s, kick: fill(x.kick, Y), foot: x.foot, h: fill(x.allH, Y), d: dd ? `${dd.short} ${fill(x.allD, Y, CITIES.length)}` : fill(x.allD, Y, CITIES.length), title: fill(x.datesTitle, Y), rmCities: true, rmDates: dd, path: RM_PATH, cityQ };
    }
    const c = CITY[slug];
    const tb = c && ramadanTable(c, Y);
    if (!tb) return null;
    const name = lang === 'en' ? c.en : c.ru, inName = lang === 'en' ? c.en : c.inRu;
    const loc = lang === 'en' ? 'en-GB' : 'ru-RU';
    const dm = (u) => new Intl.DateTimeFormat(loc, { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(u);
    const r0 = tb.rows[0], rl = tb.rows[tb.n - 1];
    const now = ramadanNow(tb, c.tz);
    const rm = { state: now.state === 'now' ? 'now' : 'next', day: now.day, daysTo: now.daysTo, year: tb.hy, date: dm(r0.utc), city: name, times: [r0.s, r0.i] };
    return { lang, s, kick: fill(x.kick, Y), foot: x.foot, h: fill(x.h, Y, inName), title: fill(x.title, Y, inName), d: fill(x.d, dm(r0.utc), dm(rl.utc), Y, r0.s, r0.i),
      city: c, rmc: { tb, dm, r0, rl }, rm, name, inName, path: `${RM_PATH}/${slug}`, cityQ, ...noidx(c) };
  }
  if (s === 'ramadan') {
    const x = t.ramadan;
    const rm = ramadanInfo(req.query, lang);
    if (!rm) return { lang, s, ...x, path: '/ramadan' };
    const nd = lang === 'en' ? `${rm.daysTo} day${rm.daysTo === 1 ? '' : 's'}` : `${rm.daysTo} ${ruDays(rm.daysTo)}`;
    const head = rm.state === 'now' ? fill(x.now, rm.day) : fill(x.next, nd);
    const tm = rm.times ? `${rm.city ? `${rm.city}: ` : ''}${x.suhoor.toLowerCase()} ${rm.times[0]} · ${x.iftar.toLowerCase()} ${rm.times[1]}. ` : '';
    return { lang, s, ...x, h: head, rm, d: `${rm.state === 'next' ? fill(x.dNext, rm.year, rm.date) : ''}${tm}${x.d}`, title: rm.state === 'now' ? fill(x.titleNow, rm.day) : fill(x.titleNext, nd), path: '/ramadan' };
  }
  if (s === 'basket') {
    const x = t.basket;
    const code = clean(req.query.k, 12).replace(/[^a-z0-9]/gi, '').toUpperCase();
    if (!code) return { lang, s, ...x, path: '/basket' };
    // Only who invites and how many lines: the lines themselves never go into the preview.
    const pk = await basketPeek(code);
    const head = pk?.name ? fill(x.named, pk.name) : x.shared;
    return { lang, s, k: code, kick: x.kick, foot: x.foot, h: head, title: head, d: `${pk ? `${fill(x.cnt, pk.n)}. ` : ''}${x.joinD}`, path: `/basket/${code}`, noindex: true };
  }
  if (s === 'books') {
    const x = t.books;
    const bid = Number(req.query.b);
    if (Number.isInteger(bid) && bid > 0) {
      const bk = await libBook(bid);
      if (bk) {
        const ti = cut(String(bk.title || ''), 90), au = cut(String(bk.author || ''), 60);
        const ab = cut(String(bk.about || ''), 140) || (lang === 'en' ? 'Free to read in Living Muslim' : 'Читать бесплатно в Living Muslim');
        return { lang, s, kick: x.kick, foot: au || x.foot, h: ti, title: `${ti}${au ? ` · ${au}` : ''} · Living Muslim`, d: ab, path: `/books/app?b=${bid}` };
      }
    }
    const bt = clean(req.query.t, 80), bc = clean(req.query.c, 80);
    const pts = String(req.query.p || '').split('\n').map((v) => clean(v, 140)).filter(Boolean).slice(0, 3);
    if (!bt || !pts.length) return { lang, s, ...x, path: '/books' };
    const head = fill(x.pts, pts.length, bt);
    return { lang, s, kick: x.kick, foot: bc ? cut(bc, 40) : x.ch, h: head, title: `${head} · Living Muslim`, d: pts.map((v, i) => `${i + 1}. ${v}`).join(' '), pts, bq: { t: bt, c: bc, p: pts.join('\n') }, path: '/books', noindex: true };
  }
  if (s === 'circle') {
    const code = clean(req.query.code, 16).replace(/[^a-z0-9]/gi, '');
    const n = clean(req.query.n, 40);
    // «Делать вместе» (05.12.2026): the invite carries the shared deed and who invites.
    const tk = String(req.query.t || '');
    if (tk === 'azkar' || (tk && t.tg.K[tk])) {
      const x = t.tg;
      const [kh, kw, kd] = tk === 'azkar' ? [x.azkar, x.what, x.d] : x.K[tk];
      const days = Math.max(0, Math.min(365, parseInt(String(req.query.d || '0'), 10) || 0));
      const by = clean(req.query.by, 30);
      const head = days ? `${kh} · ${x.days(days)}` : kh;
      const title = by ? fill(x.by, by, kw) : fill(x.anon, kw);
      const tg = { t: tk, ...(days ? { d: String(days) } : {}), ...(by ? { by } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.ts || '')) ? { ts: String(req.query.ts) } : {}) };
      return { lang, s, code, n, kick: x.kick, h: head, d: by ? `${title}. ${kd}` : kd, foot: x.foot, title, tg };
    }
    // Who invites (27.12.2026): «Тимур зовёт тебя в круг «…»».
    const by = clean(req.query.by, 30);
    if (by) return { lang, s, code, n, by, kick: t.circle.kick, h: n ? fill(t.circle.byNamed, by, n) : fill(t.circle.by, by), d: t.circle.d, foot: t.circle.foot, title: n ? fill(t.circle.byNamed, by, n) : fill(t.circle.by, by) };
    return { lang, s, code, n, kick: t.circle.kick, h: n ? fill(t.circle.named, n) : t.circle.h, d: t.circle.d, foot: t.circle.foot, title: n ? fill(t.circle.named, n) : t.circle.h };
  }
  if (s === 'test') {
    const k = TESTS.includes(String(req.query.k)) ? String(req.query.k) : 'umrah';
    const x = t.test[k];
    const r = k === 'umrah' ? resOf(req.query, 'test', lang) : null;
    return { lang, s, k, ...x, ...(r ? { h: r.h, res: r.q } : {}), path: `/test/${k}` };
  }
  if (s === 'home') return { lang, s, ...t.home, path: '' };
  if (s === 'services') return { lang, s, ...t.services, path: '/services' };
  if (s === 'ai') return { lang, s, ...t.ai, path: '/ai' };
  if (s === 'about') return { lang, s, ...t.about, path: '/about' };
  if (s === 'prayer' && req.query.mq) {
    const code = clean(req.query.mq, 30).toLowerCase();
    const p = await posterGet(code);
    if (!p) return null;
    const c = mosqueCity(p);
    const ct = cityTimes(c, lang);
    const x = t.city6;
    const rm = req.query.r === '1';
    const inName = lang === 'en' ? `${p.name} mosque` : c.inRu;
    const h = rm ? (lang === 'en' ? `Suhoor and iftar at ${inName}` : `Сухур и ифтар ${inName}`) : fill(x.h, inName);
    return { lang, s, kick: x.kick, foot: x.foot, h, d: fill(x.d, ct.monthIn), title: rm ? `${h}, ${ct.day} · Living Muslim` : fill(x.title, inName, ct.day), city: c, ct, name: p.name, inName, noindex: true,
      pt: { city: p.name, day: ct.day, times: [ct.today[0], ct.today[2], ct.today[3], ct.today[4], ct.today[5]] }, path: `/m/${code}`, cityQ: { mq: code } };
  }
  if (s === 'namaz') {
    // «Как совершать намаз» (SEO step 2.2, 06.12.2026): /namaz and /en/how-to-pray
    const x = t.namaz;
    return { lang, s, kick: x.kick, foot: x.foot, h: x.h, title: x.title, d: x.d, path: lang === 'en' ? NZ.NAMAZ_PATH_EN : NZ.NAMAZ_PATH, namazQ: true };
  }
  // «Работа» (30.12.2026): one page for search, no page of its own for any ad (SEO: no thousands of alike pages)
  const ad = s === 'jobs' ? sharedAd((k) => clean(req.query[k], 300)) : null; // «Поделиться» one vacancy
  if (ad) {
    const x = t.jobs, j = await sharedJob(ad);
    if (j) {
      const [h, d] = jobWords(j, lang);
      return { lang, s, kick: x.kick, foot: x.ad, h, title: h, d, path: JOBS_PATH, own: `${JOBS_PATH}/app?${new URLSearchParams({ v: ad.id, ...(ad.cat ? { w: ad.cat } : {}) })}`, jobsQ: true, noindex: true, bq: { v: ad.id, ...(ad.cat ? { w: ad.cat } : {}) } };
    }
    return { lang, s, kick: x.kick, foot: x.foot, h: x.h, title: x.title, d: x.d, path: JOBS_PATH, jobsQ: true, noindex: true };
  }
  if (s === 'jobs') { const x = t.jobs; return { lang, s, kick: x.kick, foot: x.foot, h: x.h, title: x.title, d: x.d, path: JOBS_PATH, jobsQ: true }; }
  if (s === 'business') {
    // «Исламский бизнес» (30.12.2026): /business is for search; /business/<slug> is only a friend's link (noindex)
    const x = t.business, i = lang === 'en' ? 1 : 0, slug = clean(req.query.d || req.query.k, 60).toLowerCase();
    if (!slug) return { lang, s, kick: x.kick, foot: x.foot, h: x.h, title: x.title, d: x.d, path: BZ.BIZ_PATH, bizQ: true };
    if (!Object.prototype.hasOwnProperty.call(BZ.CARD, slug)) return null;
    const c = BZ.CARD[slug];
    return { lang, s, kick: x.kick, foot: x.foot, h: c.t[i], title: fill(x.one, c.t[i]), d: cut(BZ.SAID[c.say[0]].t[i], 200), k: slug, path: `${BZ.BIZ_PATH}/${slug}`, bizQ: true, noindex: true };
  }
  if (s === 'tibb') {
    // «Медицина Пророка ﷺ» (30.12.2026): /tibb is for search; /tibb/<slug> is only a friend's link (noindex, until Ильгиз decides otherwise)
    const x = t.tibb, i = lang === 'en' ? 1 : 0, slug = clean(req.query.d || req.query.k, 60).toLowerCase();
    if (!slug) return { lang, s, kick: x.kick, foot: x.foot, h: x.h, title: x.title, d: x.d, path: TB.TIBB_PATH, tibbQ: true };
    const own = (o) => Object.prototype.hasOwnProperty.call(o, slug), c = own(TB.CARD) ? TB.CARD[slug] : null, r = own(TB.REM) ? TB.REM[slug] : null;
    if (!c && !r) return null;
    const y = c ?? r;
    return { lang, s, kick: x.kick, foot: x.foot, h: y.t[i], title: fill(c ? x.one : x.rem, y.t[i]), d: cut(TB.SAID[y.say[0]].t[i], 200), k: slug, path: `${TB.TIBB_PATH}/${slug}`, tibbQ: true, noindex: true };
  }
  if (s === 'dua') {
    // «Дуа на каждый случай» (SEO step 2.1, 06.12.2026): /dua and /dua/<slug> (the picture asks with k=<slug>)
    const x = t.dua, en = lang === 'en', i = en ? 1 : 0;
    const slug = clean(req.query.d || req.query.k, 60).toLowerCase();
    if (!slug) return { lang, s, kick: x.kick, foot: x.foot, h: x.h, title: fill(x.title, DUAS.length), d: fill(x.d, DUAS.length), path: DUA_PATH, duaQ: true };
    const d = DUA[slug];
    if (!d) return null;
    return { lang, s, kick: x.kick, foot: duaShort(d, en), h: d.t[i], title: fill(x.one, d.t[i]), d: cut(fill(x.oneD, d.tr[i].length <= 120 ? d.tr[i] : '', d.m[i].replace(/\.$/, ''), d.src[i]).trim(), 300), dua: d, k: slug, path: `${DUA_PATH}/${slug}`, duaQ: true,
      ...(d.ar.length <= 140 ? { ar: d.ar, tr: d.m[i] } : {}) };
  }
  if (s === 'qibla' && req.query.city) {
    // «Кибла в <городе>» (SEO step 2, 06.12.2026): /qibla/<city>
    const slug = clean(req.query.city, 40).toLowerCase();
    const c = CITY[slug];
    if (!c) return null;
    const x = t.qc, q = qiblaOf(c.lat, c.lng), dir = dirOf(q.deg, lang);
    const name = lang === 'en' ? c.en : c.ru, inName = lang === 'en' ? c.en : c.inRu;
    return { lang, s, kick: x.kick, foot: x.foot, h: fill(x.h, inName), title: fill(x.title, inName, q.deg, dir), d: fill(x.d, inName, q.deg, dir, kmStr(q.km, lang)),
      city: c, qc: { ...q, dir }, name, inName, path: `/qibla/${slug}`, cityQ: { city: slug }, ...noidx(c) };
  }
  if (s === 'prayer' && req.query.country) {
    const k = COUNTRY[clean(req.query.country, 40).toLowerCase()];
    if (!k) return null;
    const x = t.cty, kn = lang === 'en' ? k.en : k.ru;
    return { lang, s, kick: x.kick, foot: x.foot, h: fill(x.h, kn), title: fill(x.title, kn, k.cities.length), d: fill(x.d, k.cities.length, kn), country: k, path: `/prayer/country/${k.slug}`, cityQ: { country: k.slug } };
  }
  if (s === 'prayer' && (req.query.city || req.query.k)) {
    // /prayer/<city> comes as city=…, the picture of a shared city page as k=…
    const slug = clean(req.query.city || req.query.k, 40).toLowerCase();
    const x = t.city6;
    if (slug === 'cities') return { lang, s, kick: x.kick, foot: x.foot, h: x.allH, d: fill(t.cty.allD, CITIES.length, COUNTRIES.length), title: `${x.allH} · Living Muslim`, cities: true, path: '/prayer/cities', cityQ: { city: 'cities' } };
    const c = CITY[slug];
    if (!c) return null;
    const ct = cityTimes(c, lang);
    const name = lang === 'en' ? c.en : c.ru;
    const inName = lang === 'en' ? c.en : c.inRu;
    return { lang, s, kick: x.kick, foot: x.foot, h: fill(x.h, inName), d: fill(x.d, ct.monthIn), title: fill(x.title, inName, ct.day), city: c, ct, name, inName,
      pt: { city: name, day: ct.day, times: [ct.today[0], ct.today[2], ct.today[3], ct.today[4], ct.today[5]] }, path: `/prayer/${slug}`, cityQ: { city: slug }, ...noidx(c) };
  }
  if (s === 'zakat') {
    const x = t.zakat, nb = nisabEur(await Promise.race([metalFor(lang === 'en'), new Promise((r) => setTimeout(() => r(null), 2500))]));
    const loc = lang === 'en' ? 'en-GB' : 'ru-RU', n = (v) => v.toLocaleString(loc).replace(/\u00a0/g, ' ');
    return { lang, s, ...x, d: nb ? fill(x.dNow, n(nb.gold), n(nb.silver)) : x.d, path: '/zakat', zakatQ: true };
  }
  if (!['prayer', 'qibla', 'zakat'].includes(s)) return null;
  const x = t[s];
  const pt = s === 'prayer' ? linkTimes(req.query, lang) : null;
  return { lang, s, ...x, pt, path: `/${s}`, title: pt?.city ? `${fill(t.city, pt.city)} · ${pt.day}` : x.title };
}

// Шаг 4 (05.12.2026): an icon of one service on the home screen opens that service, under its own short name.
const SHORT = {
  ru: { prayer: 'Намаз', qibla: 'Кибла', mosques: 'Мечети', zakat: 'Закят', test: 'Тест', quran: 'Коран', azkar: 'Азкары', khutba: 'Хутба', courses: 'Курсы', course: 'Курс', new: 'Новый путь', food: 'Калории', umrah: 'Умра', basket: 'Покупки', books: 'Книги', ramadan: 'Рамадан', arabic: 'Арабский', english: 'Английский', workout: 'Тренировка', ask: 'Помощник', nikah: 'Никах', dua: 'Дуа', tibb: 'Медицина ﷺ', jobs: 'Работа', business: 'Бизнес', namaz: 'Намаз' },
  en: { prayer: 'Prayer', qibla: 'Qibla', mosques: 'Mosques', zakat: 'Zakat', test: 'Test', quran: 'Quran', azkar: 'Adhkar', khutba: 'Khutba', courses: 'Courses', course: 'Course', new: 'New path', food: 'Calories', umrah: 'Umrah', basket: 'Shopping', books: 'Books', ramadan: 'Ramadan', arabic: 'Arabic', english: 'English', workout: 'Workout', ask: 'Assistant', nikah: 'Nikah', dua: 'Duas', tibb: 'Tibb', jobs: 'Jobs', business: 'Business', namaz: 'How to pray' },
};
const shortOf = (lang, s) => SHORT[lang][s] || 'Living Muslim';

/** GET ?svc=man&s=…: a web app manifest of one service (its own id, name and start address). */
/** 26.12.2026 (src/bingOpen.js): /sitemap-bing.xml — the generated cities already open for Bing, growing by 40 a day.
 * Sent only in Bing Webmaster Tools; not in robots.txt and not in Search Console (Google keeps noindex on them). */
export function bingSitemap(req, res) {
  const day = amsDay();
  const n = openCount(day);
  const urls = BING_ORDER.slice(0, n).flatMap((slug, i) => {
    const from = new Date(Date.parse(`${BING_START}T12:00:00Z`) + Math.floor(i / PER_DAY) * 864e5).toISOString().slice(0, 10);
    return ['prayer', 'qibla', 'ramadan-2027'].flatMap((k) => ['', '/en'].map((l) => `<url><loc>https://living-muslim.app${l}/${k}/${slug}</loc><lastmod>${from}</lastmod></url>`));
  });
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  return res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}

export function svcManifest(req, res) {
  const lang = req.query.en ? 'en' : 'ru';
  const s = String(req.query.s || '');
  if (!SVC.includes(s) || s === 'circle') return res.status(404).end();
  const k = s === 'test' ? (TESTS.includes(String(req.query.k)) ? String(req.query.k) : 'umrah') : '';
  const path = `${lang === 'en' ? '/en' : ''}/${s === 'test' ? `test/${k}` : s}`;
  const name = shortOf(lang, s);
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400');
  return res.status(200).send(JSON.stringify({
    id: path, name: `${name} · Living Muslim`, short_name: name, lang, start_url: `${path}?pwa=1`, scope: '/', display: 'standalone',
    background_color: '#0f5132', theme_color: '#0f5132',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  }));
}

/** GET ?svc=page&s=…: the service's page with its own title and link preview. */
export async function svcPage(req, res) {
  if (req.query.s === 'quran' && req.query.slug) {
    const n = await quranSlug(clean(req.query.slug, 40), req.query.en ? 'en' : 'ru');
    if (!n) return res.status(404).end();
    res.setHeader('Cache-Control', 'public, s-maxage=86400');
    return res.redirect(301, `${req.query.en ? '/en' : ''}/quran/${n}`);
  }
  const L = await look(req);
  if (!L) return res.status(404).end();
  // Личная ссылка (05.12.2026): ?f=CODE of who shared it → «Насим советует: …» in the preview.
  const f = clean(req.query.f, 10).toLowerCase();
  if (/^[a-z0-9]{4,10}$/.test(f) && !(L.tg && L.tg.by) && !L.by) {
    const nm = await refNameOf(f);
    if (nm) L.title = fill(T[L.lang].adv, nm, L.title || L.h);
  }
  if (L.s === 'services') return res.redirect(302, L.lang === 'en' ? '/en/services' : '/services'); // a page of its own (scripts/landing.mjs)
  if (L.s === 'about') return res.redirect(302, L.lang === 'en' ? '/en/about' : '/about'); // landing/about-section.html
  if (L.s === 'ai') return res.redirect(302, L.lang === 'en' ? '/en/ai' : '/ai'); // landing/ai-section.html
  if (L.s === 'home') return res.redirect(302, L.lang === 'en' ? '/en/' : '/'); // the landing itself; ?svc=img&s=home is only its preview picture
  const host = hostOf(req);
  const origin = `https://${host}`;
  const keep = new URLSearchParams();
  for (const k of ['lat', 'lng', 'tz', 'm', 'z', 'c']) if (req.query[k]) keep.set(k, clean(req.query[k], 60));
  const sub = L.s === 'quran' && L.n ? `${L.n}${L.a ? `/${L.a}` : ''}` : L.k;
  const imgQ = new URLSearchParams({ svc: 'img', s: L.s, ...(sub ? { k: sub } : {}), ...(L.lang === 'en' ? { en: '1' } : {}), ...(L.pt || L.rm ? Object.fromEntries(keep) : {}), ...(L.s === 'circle' && L.n ? { n: L.n } : {}), ...(L.by ? { by: L.by } : {}), ...(L.tg ?? {}), ...(L.p ? { p: L.p } : {}), ...(L.bq ?? {}), ...(L.res ?? {}), ...(L.kh ? { kh: '1' } : {}), ...(L.cityQ ?? {}) });
  // the plain page of a service has its cover; a city, a surah, a result or the friend's times keep their own drawing
  const img = OG.has(L.s) && [...imgQ.keys()].every((k) => k === 'svc' || k === 's' || k === 'en') ? `${origin}${ogOf(L.s, L.lang)}` : `${origin}/api/hit?${imgQ}`;
  const pre = L.lang === 'en' ? '/en' : '';
  const desc = L.pt ? `${T[L.lang].names.map((n, i) => `${n} ${L.pt.times[i]}`).join(' · ')}. ${L.d}` : L.d;
  if (L.s === 'circle') {
    // Only a preview: people go straight on into the circle in the app.
    const q = new URLSearchParams({ c: L.code.toLowerCase() });
    if (L.n) q.set('n', L.n);
    const k = clean(req.query.k, 20).replace(/[^a-z-]/g, '');
    if (k) q.set('k', k);
    const um = clean(req.query.umrah, 12).replace(/[^a-z]/g, '');
    if (um) q.set('umrah', um);
    if (L.by) q.set('by', L.by);
    for (const [kk, vv] of Object.entries(L.tg ?? {})) q.set(kk, vv);
    if (/^[a-z0-9]{4,10}$/.test(f)) q.set('f', f);
    if (L.lang === 'en') q.set('lang', 'en');
    const to = `/app/?${q}`;
    const meta = ogTags({ title: L.title, desc, url: `${origin}/circle/${L.code}`, img, app: 'Living Muslim' });
    const html = `<!doctype html><html lang="${L.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${meta}<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${esc(to)}"></head><body><script>location.replace(${JSON.stringify(to)})</script></body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    return res.status(200).send(html);
  }
  const meta = ogTags({ title: L.title, desc, url: `${origin}${pre}${L.own || L.path}`, canon: `https://living-muslim.app${pre}${L.path}`, img, app: shortOf(L.lang, L.s) }) + (L.noindex ? noidxTag(L) : '') + (L.cityQ ? cityHead(L) : '') + (L.duaQ ? duaHead(L) : '') + (L.namazQ ? namazHead(L) : '') + (L.s === 'quran' && L.su && !L.a ? quranHead(L) : '') + (L.zakatQ ? zakatHead(L) : '') + aboutHead(L) + (L.noindex || L.cityQ || L.duaQ || L.namazQ || L.zakatQ || (L.s === 'quran' && L.su && !L.a) ? '' : langAlt(L.path));
  const base = await appShell(host);
  let html;
  if (base) {
    html = base.replace(/<meta name="apple-mobile-web-app-title"[^>]*>\n?/, '')
      .replace(/<title>[^<]*<\/title>/, meta)
      .replace('<link rel="manifest" href="/manifest.webmanifest">', `<link rel="manifest" href="/api/hit?svc=man&s=${L.s}${L.s === 'test' ? `&k=${L.k}` : ''}${L.lang === 'en' ? '&en=1' : ''}">`)
      .replace('<html lang="ru">', `<html lang="${L.lang}">`)
      .replace('data-page="app"', `data-page="${L.s === 'test' ? `test-${L.k}` : L.s}"`)
      .replace('<div id="root">', `${await seoText(L)}<div id="root">`);
  } else {
    const to = `/app/?tab=practice${L.lang === 'en' ? '&lang=en' : ''}`;
    html = `<!doctype html><html lang="${L.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${meta}<meta http-equiv="refresh" content="0;url=${to}"></head><body><script>location.replace(${JSON.stringify(to)})</script></body></html>`;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // The browser asks again each time (max-age=0): a saved old page would ask for /app/assets files of an older
  // release that are gone (src/stale.ts). Our CDN still keeps the page (s-maxage).
  res.setHeader('Cache-Control', !base ? 'no-store' : L.s === 'basket' ? 'public, max-age=0, must-revalidate, s-maxage=600' : L.s === 'ramadan' || L.cityQ ? 'public, max-age=0, must-revalidate, s-maxage=1800' : 'public, max-age=0, must-revalidate, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(html);
}

/** «О сервисе» (07.12.2026, src/svcAbout.js): only the main page of a service, as /prayer or /test/umrah. */
/** 17.12.2026: Google took ~7 000 near-identical city pages at once and the site's impressions fell to zero.
 * Only the 139 hand-made cities stay in the index; the ~1 100 generated ones (extra) still open for people, with noindex. */
// 26.12.2026 (src/bingOpen.js): from 27.12, 40 of them a day open for Bing (ChatGPT searches through Bing); for those the
// noindex is written for Google and Yandex only, so Google sees exactly what it saw before.
// 31.12.2026 (src/yandexOpen.js): from 31.12, 10 of them a day open for Yandex too, the Russian pages only.
export const noidx = (c, day = amsDay()) => (c.extra ? { noindex: bingOpen(c.slug, day) ? 'google' : true, yaOpen: yaOpen(c.slug, day) } : {});
/** The noindex tag: for everyone, or by name for those search engines the page is still closed for (Google always). */
export const noidxTag = (L) => {
  const ya = Boolean(L.yaOpen) && L.lang === 'ru';
  if (L.noindex !== 'google' && !ya) return '\n<meta name="robots" content="noindex">';
  return ['googlebot', ...(L.noindex === 'google' ? [] : ['bingbot']), ...(ya ? [] : ['yandex'])].map((b) => `\n<meta name="${b}" content="noindex">`).join('');
};

function aboutOf(L) {
  if (L.noindex || !L.path || (L.s === 'nikah' && L.k)) return null;
  const a = ABOUT[L.path.slice(1).replace('/', '-')];
  return a ? a[L.lang === 'en' ? 'en' : 'ru'] : null;
}
function aboutText(L) {
  const a = aboutOf(L);
  if (!a) return '';
  const faq = L.lang === 'en' ? 'Questions' : 'Частые вопросы';
  const h1 = L.s === 'quran' ? '' : `<h1>${esc(L.h)}</h1><p>${esc(L.d)}</p>`;
  return `<noscript>${h1}<h2>${esc(a.h)}</h2>${a.p.map((x) => `<p>${esc(x)}</p>`).join('')}<h3>${esc(a.how)}</h3><ol>${a.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><h2>${esc(faq)}</h2>${a.q.map(([q, x]) => `<h3>${esc(q)}</h3><p>${esc(x)}</p>`).join('')}</noscript>\n`;
}
function aboutHead(L) {
  const a = aboutOf(L);
  if (!a) return '';
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: a.q.map(([q, x]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: x } })) };
  return `\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}
/** RU ↔ EN for every other service page (07.12.2026): Google sees /x and /en/x as one page in two languages. */
function langAlt(p) {
  return `\n<link rel="alternate" hreflang="ru" href="https://living-muslim.app${p}">\n<link rel="alternate" hreflang="en" href="https://living-muslim.app/en${p}">\n<link rel="alternate" hreflang="x-default" href="https://living-muslim.app${p}">`;
}
/** The Quran's words in the page itself, for search engines and readers without scripts. */
/** City pages: RU ↔ EN, and the questions as FAQ data for search. */
function cityHead(L) {
  const p = L.path;
  const alt = `\n<link rel="alternate" hreflang="ru" href="https://living-muslim.app${p}">\n<link rel="alternate" hreflang="en" href="https://living-muslim.app/en${p}">\n<link rel="alternate" hreflang="x-default" href="https://living-muslim.app${p}">`;
  const crumbs = L.rmc || L.rmCities ? `\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Living Muslim', '/'], [fill(T[L.lang].rmc.all, RM_YEAR), RM_PATH], ...(L.rmc ? [[L.name, L.path]] : [])].map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: `https://living-muslim.app${i && L.lang === 'en' ? '/en' : ''}${i === 0 && L.lang === 'en' ? '/en/' : u}` })) }).replace(/</g, '\\u003c')}</script>` : '';
  if (L.rmDates) return `${alt}\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: L.rmDates.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }).replace(/</g, '\\u003c')}</script>${crumbs}`;
  if (!L.city) return alt + crumbs;
  const f = L.rmc ? rmcFaq(L) : L.qc ? qcFaq(L) : cityFaq(L);
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: f.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  return `${alt}\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>${crumbs}`;
}
function qcFaq(L) {
  const x = T[L.lang].qc, q = L.qc;
  return [[fill(x.q1, L.inName), fill(x.a1, q.deg, q.dir)], [fill(x.q2, L.inName), fill(x.a2, kmStr(q.km, L.lang))], [x.q3, fill(x.a3, q.deg)], [x.q4, x.a4]];
}
function rmcFaq(L) {
  const x = T[L.lang].rmc, en = L.lang === 'en', { tb, dm, r0, rl } = L.rmc;
  const lens = tb.rows.slice(0, tb.n).map((r) => r.len);
  return [[fill(x.q1, RM_YEAR, L.inName), fill(x.a1, dm(r0.utc))], [fill(x.q2, L.inName), fill(x.a2, r0.s, rl.s)], [fill(x.q3, L.inName), fill(x.a3, r0.i, rl.i)],
    [fill(x.q4, L.inName), fill(x.a4, fastLen(Math.min(...lens), en), fastLen(Math.max(...lens), en))], [fill(x.q5, L.inName), fill(x.a5, dm(tb.eid))],
    [x.q6, fill(x.a6, T[L.lang].city6.methods[L.city.method] || L.city.method)]];
}
function cityFaq(L) {
  const x = T[L.lang].city6, c = L.city, t = L.ct.today;
  const has = (...i) => i.every((k) => t[k] !== NO_TIME);
  return [...(has(0, 1) ? [[fill(x.q1, L.inName), fill(x.a1, t[0], t[1])]] : []), [x.q2, fill(x.a2, x.methods[c.method] || c.method, x[c.madhab])], ...(has(4) ? [[fill(x.q3, L.inName), fill(x.a3, t[4])]] : [])];
}
/** What search engines read before the page's script runs: today, the month, the questions and the neighbours. */
function cityText(L) {
  const x = T[L.lang].city6, pre = L.lang === 'en' ? '/en' : '';
  const nm = (c) => (L.lang === 'en' ? c.en : c.ru);
  const names = [...T[L.lang].names.slice(0, 1), x.sunrise, ...T[L.lang].names.slice(1)];
  if (L.rmCities || L.rmc) return rmcText(L, nm, pre);
  if (L.cities) return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p>${countryList(L.lang, pre)}</noscript>\n`;
  if (L.country) {
    const y = T[L.lang].cty, k = L.country;
    const li = k.cities.map((c) => `<li><a href="${pre}/prayer/${c.slug}">${esc(nm(c))}</a> · <a href="${pre}${RM_PATH}/${c.slug}">${esc(y.rm)}</a> · <a href="${pre}/qibla/${c.slug}">${esc(y.qibla)}</a></li>`).join('');
    return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p><ul>${li}</ul><p><a href="${pre}/prayer/cities">${esc(y.all)}</a></p></noscript>\n`;
  }
  if (L.qc) {
    const y = T[L.lang].qc, q = L.qc;
    const faq = qcFaq(L).map(([a, b]) => `<h3>${esc(a)}</h3><p>${esc(b)}</p>`).join('');
    const near = nearOf(L.city).map((c) => `<a href="${pre}/qibla/${c.slug}">${esc(nm(c))}</a>`).join(' · ');
    return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p><p>${q.deg}° · ${esc(q.dir)} · ${kmStr(q.km, L.lang)} km</p><h2>${esc(y.faq)}</h2>${faq}<h2>${esc(y.near)}</h2><p>${near}</p><p><a href="${pre}/prayer/${L.city.slug}">${esc(fill(y.prayer, L.inName))}</a> · <a href="${pre}${RM_PATH}/${L.city.slug}">${esc(fill(y.rm, L.inName))}</a> · <a href="${pre}/qibla">${esc(y.compass)}</a></p></noscript>\n`;
  }
  const head = `<tr><th>${esc(x.date)}</th>${names.map((n) => `<th>${esc(n)}</th>`).join('')}</tr>`;
  const rows = L.ct.rows.map((r) => `<tr><td>${r[0]}</td>${r.slice(1).map((v) => `<td>${v}</td>`).join('')}</tr>`).join('');
  const today = names.map((n, i) => `<li>${esc(n)}: ${L.ct.today[i]}</li>`).join('');
  const faq = cityFaq(L).map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('');
  const near = nearOf(L.city).map((c) => `<a href="${pre}/prayer/${c.slug}">${esc(nm(c))}</a>`).join(' · ');
  return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.ct.day)}</p><ul>${today}</ul>${L.ct.today.includes(NO_TIME) ? `<p>${esc(x.polar)}</p>` : ''}<h2>${esc(fill(x.month, L.ct.monthIn))}</h2><table>${head}${rows}</table><h2>${esc(x.faq)}</h2>${faq}<h2>${esc(x.near)}</h2><p>${near}</p><p><a href="${pre}${RM_PATH}/${L.city.slug}">${esc(fill(T[L.lang].qc.rm, L.inName))}</a> · <a href="${pre}/qibla/${L.city.slug}">${esc(fill(T[L.lang].qc.h, L.inName))}</a> · <a href="${pre}/prayer/cities">${esc(x.all)}</a></p></noscript>\n`;
}

/** Regions → countries with links to their pages (every city is linked from there). */
function countryList(lang, pre) {
  return CITY_GROUPS.map(([g, ru, en]) => `<h2>${esc(lang === 'en' ? en : ru)}</h2><ul>${COUNTRIES.filter((k) => k.group === g).map((k) => `<li><a href="${pre}/prayer/country/${k.slug}">${esc(lang === 'en' ? k.en : k.ru)}</a> (${k.cities.length})</li>`).join('')}</ul>`).join('');
}
function rmcText(L, nm, pre) {
  const x = T[L.lang].rmc, P = `${pre}${RM_PATH}`;
  if (L.rmCities) {
    const dd = L.rmDates;
    const tbl = dd ? `<p>${esc(dd.short)}</p><table>${dd.rows.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table><p>${esc(dd.note)}</p>${dd.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}` : '';
    return `<noscript><h1>${esc(L.h)}</h1>${tbl}<p>${esc(fill(x.allD, RM_YEAR, CITIES.length))}</p>${countryList(L.lang, pre)}</noscript>\n`;
  }
  const { tb, dm } = L.rmc;
  const en = L.lang === 'en';
  const rows = tb.rows.map((r) => `<tr><td>${r.n}${r.maybe ? '*' : ''}</td><td>${esc(dm(r.utc))}</td><td>${r.s}</td><td>${r.i}</td><td>${esc(fastLen(r.len, en))}</td></tr>`).join('');
  const faq = rmcFaq(L).map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('');
  const near = nearOf(L.city).map((c) => `<a href="${P}/${c.slug}">${esc(nm(c))}</a>`).join(' · ');
  return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p><table><tr><th>${x.day}</th><th>${x.date}</th><th>${x.suhoor}</th><th>${x.iftar}</th><th>${x.len}</th></tr>${rows}</table><p>* ${esc(x.maybe)}</p><h2>${esc(x.faq)}</h2>${faq}<h2>${esc(x.near)}</h2><p>${near}</p><p><a href="${P}">${esc(fill(x.all, RM_YEAR))}</a> · <a href="${pre}/prayer/${L.city.slug}">${esc(fill(x.prayer, L.inName))}</a> · <a href="${pre}/ramadan">${esc(x.home)}</a></p></noscript>\n`;
}

/** GET ?svc=metal (&w=1 for English, other sources: src/metalSrc.js): today's prices per gram in USD with rates, for the zakat calculator. */
export async function metalPrices(req, res) {
  const v = await metalFor(req.query?.w === '1');
  res.setHeader('Cache-Control', v ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'no-store');
  return v ? res.status(200).json(v) : res.status(503).json({ error: 'unavailable' });
}
const nisabEur = (m) => (m && m.rates.EUR ? { gold: Math.round(m.gold * 85 * m.rates.EUR), silver: Math.round(m.silver * 595 * m.rates.EUR) } : null);
/** /zakat: the questions as FAQ data and the text for readers without scripts. */
function zakatHead(L) {
  const x = T[L.lang].zakat;
  const alt = `\n<link rel="alternate" hreflang="ru" href="https://living-muslim.app/zakat">\n<link rel="alternate" hreflang="en" href="https://living-muslim.app/en/zakat">\n<link rel="alternate" hreflang="x-default" href="https://living-muslim.app/zakat">`;
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: x.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  return `${alt}\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}
function zakatText(L) {
  const x = T[L.lang].zakat;
  return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p><h2>${esc(x.ex)}</h2><p>${esc(x.exT)}</p>${x.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}${`<p>${metalSources(L.lang === 'en').map((s) => `${s.what}: <a href="${s.url}">${s.name}</a>`).join('. ')}</p>`}</noscript>\n`;
}

/** «Как совершать намаз»: RU ↔ EN (different addresses), the questions, the steps and the breadcrumbs for search. */
function namazHead(L) {
  const en = L.lang === 'en', i = en ? 1 : 0, x = T[L.lang].namaz;
  const ru = `https://living-muslim.app${NZ.NAMAZ_PATH}`, enU = `https://living-muslim.app/en${NZ.NAMAZ_PATH_EN}`, me = en ? enU : ru;
  const alt = `\n<link rel="alternate" hreflang="ru" href="${ru}">\n<link rel="alternate" hreflang="en" href="${enU}">\n<link rel="alternate" hreflang="x-default" href="${ru}">`;
  const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: NZ.FAQ.map(([q, a]) => ({ '@type': 'Question', name: q[i], acceptedAnswer: { '@type': 'Answer', text: a[i] } })) };
  const how = { '@context': 'https://schema.org', '@type': 'HowTo', name: x.h, description: x.d, inLanguage: L.lang, step: NZ.STEPS.map((st, n) => ({ '@type': 'HowToStep', position: n + 1, name: st.t[i], text: st.d[i], image: `https://living-muslim.app/app/salah/m-${st.f}.webp`, url: `${me}#steps` })) };
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Living Muslim', `https://living-muslim.app${en ? '/en/' : '/'}`], [x.home, me]].map(([n, u], k) => ({ '@type': 'ListItem', position: k + 1, name: n, item: u })) };
  return alt + [faq, how, crumbs].map((o) => `\n<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('');
}
function namazText(L) {
  const en = L.lang === 'en', i = en ? 1 : 0, x = T[L.lang].namaz, pre = en ? '/en' : '';
  const words = (ar, tr, m) => `<p lang="ar" dir="rtl">${esc(ar)}</p><p>${esc(tr)}</p><p>${esc(m)}</p>`;
  const steps = NZ.STEPS.map((st, n) => { const d = st.dua ? DUA[st.dua] : null;
    return `<h3>${n + 1}. ${esc(st.t[i])}</h3><p>${esc(st.d[i])}</p>${st.dw ? `<p>${esc(x.sister)}: ${esc(st.dw[i])}</p>` : ''}${st.ar ? words(st.ar, st.tr[i], st.m[i]) : ''}${st.read && d ? words(d.ar, d.tr[i], d.m[i]) : ''}`; }).join('');
  const plans = [2, 3, 4].map((r) => `<h3>${esc(NZ.PLANS[r].names[i])}</h3><ol>${NZ.PLANS[r].rows.map((w) => `<li>${esc(w[i])}</li>`).join('')}</ol>`).join('');
  const rak = `<ul>${NZ.RAKAHS.map(([ru, enN, n]) => `<li>${esc(en ? enN : ru)}: ${n} ${x.fard}</li>`).join('')}</ul>`;
  const read = NZ.READ.map((r) => `<h3>${esc(r.t[i])}</h3>${words(r.ar, r.tr[i], r.m[i])}`).join('') + ['tashahhud', 'salavat'].map((k) => `<h3><a href="${pre}${DUA_PATH}/${k}">${esc(DUA[k].t[i])}</a></h3>${words(DUA[k].ar, DUA[k].tr[i], DUA[k].m[i])}`).join('');
  const wudu = `<ol>${NZ.WUDU.map(([t, d]) => `<li>${esc(t[i])}. ${esc(d[i])}</li>`).join('')}</ol><p>${esc(x.after)}</p>${words(NZ.WUDU_DUA.ar, NZ.WUDU_DUA.tr[i], NZ.WUDU_DUA.m[i])}<p>${esc(NZ.WUDU_BREAK[i])}</p>`;
  const mz = `<table><tr><th></th><th>${x.hanafi}</th><th>${x.shafii}</th></tr>${NZ.MADHAB.map(([a, b, c]) => `<tr><td>${esc(a[i])}</td><td>${esc(b[i])}</td><td>${esc(c[i])}</td></tr>`).join('')}</table><p>${esc(NZ.MADHAB_NOTE[i])}</p>`;
  const faq = NZ.FAQ.map(([q, a]) => `<h3>${esc(q[i])}</h3><p>${esc(a[i])}</p>`).join('');
  return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p><h2>${esc(x.steps)}</h2>${steps}<h2>${esc(x.plan)}</h2>${rak}${plans}<p>${esc(NZ.LOUD[i])}</p><h2>${esc(x.read)}</h2>${read}<h2>${esc(x.wudu)}</h2>${wudu}<h2>${esc(x.madhab)}</h2>${mz}<h2>${esc(x.mistakes)}</h2><ul>${NZ.MISTAKES.map((m) => `<li>${esc(m[i])}</li>`).join('')}</ul><h2>${esc(x.faq)}</h2>${faq}<p><a href="${pre}/test/salah">${esc(x.test)}</a> · <a href="${pre}/new">${esc(x.newp)}</a> · <a href="${pre}${DUA_PATH}">${esc(x.duas)}</a> · <a href="${pre}/prayer">${esc(x.prayer)}</a></p></noscript>\n`;
}

/** Dua pages: RU ↔ EN and the breadcrumbs for search. */
function duaHead(L) {
  const p = L.path, en = L.lang === 'en', x = T[L.lang].dua, abs = (u) => `https://living-muslim.app${en ? '/en' : ''}${u}`;
  const alt = `\n<link rel="alternate" hreflang="ru" href="https://living-muslim.app${p}">\n<link rel="alternate" hreflang="en" href="https://living-muslim.app/en${p}">\n<link rel="alternate" hreflang="x-default" href="https://living-muslim.app${p}">`;
  const items = [['Living Muslim', abs('/')], [x.home, abs(DUA_PATH)], ...(L.dua ? [[duaShort(L.dua, en), abs(p)]] : [])];
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })) };
  return `${alt}\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}
/** What search engines read before the script runs: every dua by section, or one dua in full. */
function duaText(L) {
  const x = T[L.lang].dua, en = L.lang === 'en', i = en ? 1 : 0, pre = en ? '/en' : '';
  const link = (d) => `<a href="${pre}${DUA_PATH}/${d.slug}">${esc(d.t[i])}</a>`;
  if (!L.dua) {
    const secs = DUA_CATS.map(([k, , ru, enN]) => `<h2 id="${k}">${esc(en ? enN : ru)}</h2><ul>${DUAS.filter((d) => d.cat === k).map((d) => `<li>${link(d)}</li>`).join('')}</ul>`).join('');
    return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p>${secs}<p><a href="${pre}/azkar">${esc(x.azkar)}</a></p></noscript>\n`;
  }
  const d = L.dua, cat = DUA_CATS.find((c) => c[0] === d.cat);
  const more = DUAS.filter((o) => o.cat === d.cat && o.slug !== d.slug).map(link).join(' · ');
  return `<noscript><h1>${esc(d.t[i])}</h1><p lang="ar" dir="rtl">${esc(d.ar).replace(/\n/g, '<br>')}</p><p>${esc(d.tr[i])}</p><p>${esc(d.m[i])}</p><p>${esc(x.src)}: ${esc(d.src[i])}</p>${d.note ? `<h2>${esc(x.note)}</h2><p>${esc(d.note[i])}</p>` : ''}<h2>${esc(fill(x.more, cat ? (en ? cat[3] : cat[2]) : ''))}</h2><p>${more}</p><p><a href="${pre}${DUA_PATH}">${esc(x.all)}</a></p></noscript>\n`;
}

/** A shared vacancy out of our own lists (kept by the site's cache); a messenger does not wait long. */
async function sharedJob(a) {
  const got = a.q.map((q) => fetch(`https://living-muslim.app/api/hit?svc=jobs&${q}`, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).then((d) => (d?.rows || []).find((j) => j.id === a.id) || Promise.reject(new Error('none'))));
  return Promise.any(got).catch(() => null);
}
/** [«Сварщик», «Praha, Чехия · 75 000–85 000 Kč в месяц · берут не из ЕС»] */
export function jobWords(j, lang) {
  const i = lang === 'en' ? 1 : 0, c = JCAT[j.cat?.[0]], far = JSRCS[j.s].where === 'remote', x = j.sal, f = (n) => n.toLocaleString(i ? 'en-US' : 'ru-RU').replace(/\u00a0/g, ' ');
  const pay = x ? `${x.a && x.b && x.a !== x.b ? `${f(x.a)}–${f(x.b)}` : f(x.a || x.b)} ${{ USD: '$', EUR: '€', GBP: '£', CZK: 'Kč', SEK: 'kr' }[x.cur] || x.cur}${x.per ? ` ${{ hour: ['в час', 'per hour'], day: ['в день', 'per day'], month: ['в месяц', 'per month'], year: ['в год', 'per year'] }[x.per][i]}` : ''}` : '';
  const land = JLANDS[JSRCS[j.s].where];
  return [j.l !== 'en' && c ? c.n[i] : cut(j.t, 80), [far ? ['Удалённо', 'Remote'][i] : [j.g, land?.[i]].filter(Boolean).join(', '), pay, j.f?.abroad ? ['берут не из ЕС', 'people from outside the EU are welcome'][i] : '', j.f?.house ? ['есть жильё', 'with housing'][i] : ''].filter(Boolean).join(' · ')];
}

/** /jobs: how it works, the professions, what is hidden and why, the platforms, common questions. No ads: they change every hour. */
function jobsText(L) {
  const x = T[L.lang].jobs, i = L.lang === 'en' ? 1 : 0, p = (t) => `<p>${esc(t)}</p>`, ul = (l) => `<ul>${l.map((y) => `<li>${y}</li>`).join('')}</ul>`;
  const cats = (hand) => ul(JCATS.filter((c) => !!c.hand === hand).map((c) => esc(c.n[i])));
  return `<noscript><h1>${esc(L.h)}</h1>${p(L.d)}<h2>${esc(x.how)}</h2><ol>${x.steps.map((y) => `<li>${esc(y)}</li>`).join('')}</ol><h2>${esc(x.hands)}</h2>${cats(true)}<h2>${esc(x.desk)}</h2>${cats(false)}<h2>${esc(x.hide)}</h2>${p(`${x.hideD}: ${JHIDE.map((h) => h.n[i]).join(', ')}.`)}${p(x.mark)}<h2>${esc(x.src)}</h2>${ul(JSRC.map((s) => `<a href="${s.home}">${esc(s.n)}</a>: ${esc(JLANDS[s.where]?.[i] ?? x.remote)}`))}<h2>${esc(x.qs)}</h2>${x.faq.map(([q, a]) => `<h3>${esc(q)}</h3>${p(a)}`).join('')}</noscript>\n`;
}

/** /business: every situation with its short answer and source (src/business.js). The steps, the drafts and the check of a deal stay inside:
 *  the service becomes paid later. */
function bizText(L) {
  const x = T[L.lang].business, i = L.lang === 'en' ? 1 : 0, pre = i ? '/en' : '', p = (t) => `<p>${esc(t)}</p>`;
  const say = (k) => { const q = BZ.SAID[k]; return `<blockquote>${p(q.t[i])}${p(`${q.src[i]}${q.g === 'quran' ? '' : ` (${BZ.GRADES[q.g][i]})`}`)}</blockquote>`; };
  const li = (l) => `<ul>${l.map((v) => `<li>${esc(v[i])}</li>`).join('')}</ul>`;
  const card = (c, full) => `<h3>${esc(c.t[i])}</h3>${(full ? c.say : c.say.slice(0, 1)).map(say).join('')}<p><b>${esc(x.yes)}</b></p>${li(full ? c.yes : c.yes.slice(0, 2))}<p><b>${esc(x.no)}</b></p>${li(full ? c.no : c.no.slice(0, 2))}${c.dis ? `${p(`${x.dis}: ${c.dis.q[i]}`)}<ul>${c.dis.a.map((a) => `<li>${esc(`${a[0][i]}. ${a[1][i]} ${a[2][i]}`)}</li>`).join('')}</ul>` : ''}${c.src.length ? p(`${x.src}: ${c.src.map((k) => BZ.SRC[k].t[i]).join('; ')}`) : ''}`;
  const foot = `${p(x.ask)}${p(x.paid)}<p>${L.k ? `<a href="${pre}${BZ.BIZ_PATH}">${esc(x.home)}</a> · ` : ''}<a href="${pre}/zakat">${i ? 'Zakat' : 'Закят'}</a></p>`;
  if (L.k) return `<noscript><h1>${esc(L.h)}</h1>${card(BZ.CARD[L.k], true)}${foot}</noscript>\n`;
  return `<noscript><h1>${esc(L.h)}</h1>${p(L.d)}${p(x.paid)}${BZ.GROUPS.map((g) => `<h2>${esc(g[i + 1])}</h2>${BZ.CARDS.filter((c) => c.g === g[0]).map((c) => card(c)).join('')}`).join('')}<h2>${esc(x.deal)}</h2>${li(BZ.DEAL.map((d) => d.q))}<h2>${esc(x.docs)}</h2>${li(BZ.DOCS.map((d) => [`${d.t[0]}: ${d.l[0]}`, `${d.t[1]}: ${d.l[1]}`]))}<h2>${esc(x.cl)}</h2>${BZ.CLAIMS.map((c) => p(`${c.t[i]} ${BZ.GRADES[c.g][i]}. ${c.d[i]}`)).join('')}${foot}</noscript>\n`;
}

/** /tibb: every situation, remedy and dua in full, the same words as on the screen (src/tibb.js); /tibb/<slug>: one of them. */
function tibbText(L) {
  const x = T[L.lang].tibb, i = L.lang === 'en' ? 1 : 0, pre = i ? '/en' : '', p = (t) => `<p>${esc(t)}</p>`;
  const say = (l) => l.map((k) => { const q = TB.SAID[k]; return `<blockquote>${p(q.t[i])}${p(`${q.src[i]}${q.g === 'quran' ? '' : ` (${TB.GRADES[q.g][i]})`}`)}</blockquote>`; }).join('');
  const dua = (k) => { const d = TB.TDUA[k]; return `<h4>${esc(d.t[i])}</h4><p lang="ar" dir="rtl">${esc(d.ar)}</p>${p(d.tr[i])}${p(`${d.m[i]} (${d.src[i]})`)}`; };
  const card = (c, full) => `<h3>${esc(c.t[i])}</h3>${c.red ? p(`${x.red}: ${c.red[i]}.`) : ''}${p(`${x.doc}: ${c.doc[i]}.`)}${say(c.say)}<ul>${c.do.map(([, b, t]) => `<li><b>${esc(b[i])}:</b> ${esc(t[i])}</li>`).join('')}</ul>${c.note ? p(`${c.note[0][i]} ${c.note[1][i]}`) : ''}${full ? `<h3>${esc(x.duas)}</h3>${c.duas.map(dua).join('')}` : p(`${x.duas}: ${c.duas.map((k) => TB.TDUA[k].t[i]).join(', ')}`)}`;
  const rem = (r) => `<h3>${esc(r.t[i])}</h3>${p(`${x.no}: ${r.no[i]}`)}${say(r.say)}<ul>${r.use.map((u) => `<li><b>${esc(u[i])}:</b> ${esc(u[i + 2])}</li>`).join('')}</ul>${r.note ? p(r.note[i]) : ''}`;
  const foot = `${p(x.warn)}<p>${L.k ? `<a href="${pre}${TB.TIBB_PATH}">${esc(x.home)}</a> · ` : ''}<a href="${pre}${DUA_PATH}">${esc(T[L.lang].dua.home)}</a></p>`;
  if (L.k) return `<noscript><h1>${esc(L.h)}</h1>${TB.CARD[L.k] ? card(TB.CARD[L.k], true) : rem(TB.REM[L.k])}${foot}</noscript>\n`;
  const groups = TB.GROUPS.map((g) => `<h2>${esc(g[i + 1])}</h2>${TB.CARDS.filter((c) => c.g === g[0]).map((c) => card(c)).join('')}`).join('');
  return `<noscript><h1>${esc(L.h)}</h1>${p(L.d)}<h2>${esc(x.sos)}</h2><ul>${TB.SOS.map((v) => `<li>${esc(v[i])}</li>`).join('')}</ul>${groups}<h2>${esc(x.kit)}</h2>${TB.REMS.map(rem).join('')}<h2>${esc(x.cl)}</h2>${TB.CLAIMS.map((c) => p(`${c.t[i]} ${c.dis ? x.dis : TB.GRADES[c.g][i]}. ${c.d[i]}`)).join('')}<h2>${esc(x.duas)}</h2>${Object.keys(TB.TDUA).map(dua).join('')}${foot}</noscript>\n`;
}

/** /azkar: the adhkar themselves, not only about them (29.12.2026, «Стратегия» 4.8): Arabic, how it sounds, the meaning, how many times. */
function azkarText(L) {
  const en = L.lang === 'en', i = en ? 1 : 0;
  const words = (ar, tr, m) => `<p lang="ar" dir="rtl">${esc(ar).replace(/\n/g, '<br>')}</p><p>${esc(tr[i])}</p><p>${esc(m[i])}</p>`;
  const one = (d, part) => { const e = part === 'e';
    const name = e && d.arE ? (en ? `In place of “${d.title[i]}”` : `Вместо «${d.title[i]}»`) : d.title[i];
    return `<h3>${esc(name)} (${en ? `${d.n}×` : `${d.n} раз${d.n % 10 >= 2 && d.n % 10 <= 4 && (d.n % 100 < 10 || d.n % 100 >= 20) ? 'а' : ''}`})</h3>${words(e && d.arE ? d.arE : d.ar, e && d.trE ? d.trE : d.tr, e && d.meanE ? d.meanE : d.mean)}<p>${en ? 'Source' : 'Источник'}: ${esc(d.src[i])}</p>`; };
  // What is said the same way morning and evening is written once; the evening list has only what differs.
  const m = AZKAR_ROWS.filter((d) => d.when !== 'e'), ev = AZKAR_ROWS.filter((d) => d.when === 'e' || (d.when === 'b' && d.arE)), same = AZKAR_ROWS.filter((d) => d.when === 'b' && !d.arE);
  return `<noscript><h2>${en ? 'Morning adhkar: text, transliteration and translation' : 'Утренние азкары: текст, транскрипция и перевод'}</h2>${m.map((d) => one(d, 'm')).join('')}<h2>${en ? 'Evening adhkar: text, transliteration and translation' : 'Вечерние азкары: текст, транскрипция и перевод'}</h2><p>${en ? 'The same as in the morning' : 'Так же, как утром'}: ${same.map((d) => esc(d.title[i])).join('; ')}.</p>${ev.map((d) => one(d, 'e')).join('')}</noscript>\n`;
}
async function seoText(L) {
  const ab = aboutText(L);
  if (ab && L.s === 'azkar') return ab + azkarText(L);
  if (ab && !(L.s === 'quran')) return ab;
  if (L.cityQ) return cityText(L);
  if (L.duaQ) return duaText(L);
  if (L.jobsQ) return jobsText(L);
  if (L.tibbQ) return tibbText(L);
  if (L.bizQ) return bizText(L);
  if (L.namazQ) return namazText(L);
  if (L.zakatQ) return zakatText(L);
  if (L.s !== 'quran') return '';
  const pre = L.lang === 'en' ? '/en' : '';
  if (!L.su) {
    const data = await quranData(L.lang).catch(() => null);
    if (!data) return '';
    const items = data.map((x, i) => `<li><a href="${pre}/quran/${i + 1}">${i + 1}. ${esc(L.lang === 'ru' && SURAH_RU[i] ? SURAH_RU[i][0].toUpperCase() + SURAH_RU[i].slice(1) : x[1])} (${esc(x[2])})</a></li>`).join('');
    return `<noscript><h1>${esc(L.h)}</h1><p>${esc(L.d)}</p><h2>${esc(T[L.lang].quran.list)}</h2><ol>${items}</ol></noscript>\n${ab}`;
  }
  const q = T[L.lang].quran;
  if (L.a) {
    const tl = surahTr(L.n, L.su[4], L.lang === 'en' ? 'lat' : 'ru')[L.a - 1];
    const post = ayahPost(L.n, L.a, L.lang);
    return `<noscript><h1>${esc(L.h1)}</h1><p lang="ar" dir="rtl">${esc(L.ar)}</p><p>${esc(tl)}</p><p>${L.n}:${L.a} ${esc(L.tr)}</p>${post ? `<p><a href="${post[0]}">${esc(post[1])}</a></p>` : ''}<p><a href="${pre}/quran/${L.n}">${esc(L.name)}</a> · <a href="${pre}/quran">${esc(q.list)}</a></p></noscript>\n`;
  }
  // SEO step 2.3 (06.12.2026): the transliteration of every ayah is in the page too («сура … транскрипция»).
  const tls = surahTr(L.n, L.su[4], L.lang === 'en' ? 'lat' : 'ru');
  const ayahs = L.su[4].map(([ar, tr], i) => { const post = ayahPost(L.n, i + 1, L.lang); return `<p id="a${i + 1}"><span lang="ar" dir="rtl">${esc(ar)}</span><br><i>${esc(tls[i])}</i><br>${L.n}:${i + 1} ${esc(tr)}${post ? `<br><a href="${post[0]}">${esc(post[1])}</a>` : ''}</p>`; }).join('');
  const faq = suraFaq(L).map(([a, b]) => `<h3>${esc(a)}</h3><p>${esc(b)}</p>`).join('');
  return `<noscript><h1>${esc(L.h1)}</h1><p>${esc(L.d)}</p>${ayahs}${faq}<p><a href="${pre}/quran">${esc(q.list)}</a></p></noscript>\n`;
}
function quranHead(L) {
  const p = L.path;
  const alt = `\n<link rel="alternate" hreflang="ru" href="https://living-muslim.app${p}">\n<link rel="alternate" hreflang="en" href="https://living-muslim.app/en${p}">\n<link rel="alternate" hreflang="x-default" href="https://living-muslim.app${p}">`;
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: suraFaq(L).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  return `${alt}\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}
/** Blog articles about one ayah (Рашид 14.12: /quran/2 ↔ статьи про Аятуль-Курси): the surah and ayah pages link to them, they link back. */
const AYAH_POSTS = {
  '2:255': { ru: ['/blog/ayat-al-kursi/', 'Аятуль-Курси: текст на арабском, транскрипция и перевод'], en: ['/en/blog/ayatul-kursi/', 'Ayatul Kursi: transliteration, meaning and benefits'] },
};
const ayahPost = (n, a, lang) => AYAH_POSTS[`${n}:${a}`]?.[lang === 'en' ? 'en' : 'ru'] || null;
/** Other names of a surah that people search by (its first words): [short name, first sentence of the page]. */
const SURA_AKA = {
  96: {
    ru: ['Икра', 'Начинается словами «Икра бисми раббика» («Читай во имя Господа твоего»), первыми аятами Корана, ниспосланными Пророку ﷺ.'],
    en: ['Iqra', 'It begins with “Iqra bismi rabbika” (“Read in the name of your Lord”), the first verses of the Quran revealed to the Prophet ﷺ.'],
  },
};
/** Short addresses by name: /quran/al-fatiha, /quran/yasin, /quran/al-mulk → /quran/<n>. */
const slugKey = (x) => String(x).toLowerCase().replace(/['’ʿʾ`]/g, '').replace(/[^a-z]+/g, '').replace(/h$/, '');
export async function quranSlug(slug, lang) {
  const data = await quranData(lang).catch(() => null);
  const k = slugKey(slug);
  const i = data ? data.findIndex((x) => slugKey(x[1]) === k) : -1;
  if (i < 0) { const m = Object.keys(SURA_AKA).find((n) => slugKey(SURA_AKA[n].en[0]) === k); if (m) return Number(m); }
  return i >= 0 ? i + 1 : 0;
}
function suraFaq(L) {
  const q = T[L.lang].quran;
  return [[fill(q.faqN, L.name), fill(q.faqA, L.su[4].length, L.su[3] === 'meccan' ? q.meccan : q.medinan, L.n)], [fill(q.faqT, L.name), q.faqTA]];
}

/** Services with a picture of their own (public/svc-page/og-<id>-<ru|en>.jpg, the ids of src/svcShop.ts): the same one the app shows in «Поделиться». */
const OG = new Set(['prayer', 'quran', 'mosques', 'ramadan', 'umrah', 'sadaqa', 'zakat', 'safar', 'arabic', 'nikah', 'basket', 'food', 'focus', 'qibla', 'azkar', 'dua', 'tibb', 'jobs', 'business', 'tasbih', 'khutba', 'videos', 'books', 'mentor', 'new', 'tests', 'halal', 'workout', 'quit', 'courses']);
const ogOf = (s, lang) => `/svc-page/og-${s === 'courses' ? 'videos' : s}-${lang === 'en' ? 'en' : 'ru'}.jpg`;

/** /s/<id>: a friend's link to a service that lives only in the app. Not a page for search (noindex): words and a picture
 *  for the messenger, then the page of the service in «Сервисы». */
const INAPP = {
  sadaqa: [['Садака', 'Каждый день понемногу, в тайне. Календарь благих дел и садака за близких.'], ['Sadaqa', 'A little every day, in secret. A calendar of good deeds and sadaqa for your loved ones.']],
  tasbih: [['Тасбих', '33 · 33 · 34 после намаза. Нажимай в любом месте круга.'], ['Tasbih', '33 · 33 · 34 after the prayer. Tap anywhere on the circle.']],
  safar: [['Сафар', 'Намаз в поездке: сокращение, объединение, дуа путника и кибла в любом городе.'], ['Safar', 'Prayer on a trip: shortening, combining, the traveller’s dua and the qibla in any city.']],
  mentor: [['Наставник', 'Один помощник для всех целей: умра, Коран, языки, книги, тренировки. План по намазам каждый день.'], ['Mentor', 'One helper for all your goals: umrah, the Quran, languages, books, workouts. A plan around your prayers every day.']],
  quit: [['Хочу оставить', 'Помощь тому, кто решил оставить вредную привычку. Видно только тебе.'], ['I want to quit', 'Help for those who decided to leave a bad habit. Only you can see it.']],
  focus: [['Фокус-таймер', 'Время на одно дело без отвлечений: от 10 до 60 минут или своё.'], ['Focus timer', 'Time for one thing without distractions: 10 to 60 minutes or your own.']],
  tests: [['Тесты', 'Три коротких теста о себе: что даётся труднее, готовность к умре, намаз и Коран.'], ['Tests', 'Three short tests about yourself: what is harder for you, readiness for umrah, prayer and the Quran.']],
};
export function svcGo(req, res) {
  const s = String(req.query.s || '');
  if (!Object.prototype.hasOwnProperty.call(INAPP, s)) return res.redirect(302, '/services');
  const lang = req.query.en ? 'en' : 'ru', [title, desc] = INAPP[s][lang === 'en' ? 1 : 0];
  const origin = `https://${hostOf(req)}`, q = new URLSearchParams({ go: 'svc', s });
  const f = clean(req.query.f, 10).toLowerCase();
  if (/^[a-z0-9]{4,10}$/.test(f)) q.set('f', f);
  if (req.query.r === 's') q.set('r', 's');
  if (lang === 'en') q.set('lang', 'en');
  const to = `/app/?${q}`, img = OG.has(s) ? ogOf(s, lang) : `/api/hit?svc=img&s=services${lang === 'en' ? '&en=1' : ''}`;
  const meta = ogTags({ title: `${title} · Living Muslim`, desc, url: `${origin}${lang === 'en' ? '/en' : ''}/s/${s}`, img: `${origin}${img}`, app: 'Living Muslim' });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  return res.status(200).send(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${meta}<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${esc(to)}"></head><body><h1>${esc(title)}</h1><p>${esc(desc)}</p><p><a href="${esc(to)}">Living Muslim</a></p><script>location.replace(${JSON.stringify(to)})</script></body></html>`);
}

function ogTags({ title, desc, url, canon, img, app }) {
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    canon ? `<link rel="canonical" href="${esc(canon)}">` : '',
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Living Muslim">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="apple-mobile-web-app-title" content="${esc(app)}">`,
  ].filter(Boolean).join('\n');
}

// ---------- the preview picture (1200×630 PNG) ----------

let amiri = null;
const arFont = () => (amiri ??= readFile(new URL('./_fonts/Amiri-Ar.woff', import.meta.url)));

const h = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });

/** GET ?svc=img&s=…: the picture shown in WhatsApp / Telegram under the link (and «Отправить картинкой»). */
export async function svcImage(req, res) {
  const L = await look(req);
  if (!L) return res.status(404).end();
  const f = L.ar || L.arName ? [...await loadFonts(), { name: 'Ar', data: await arFont(), weight: 400, style: 'normal' }] : await loadFonts();
  const site = `living-muslim.app${L.s === 'circle' ? '' : L.s === 'course' ? '/courses' : L.s === 'basket' ? '/basket' : L.nk ? '/nikah' : L.path}`;
  const top = h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 56px', height: 110, background: 'linear-gradient(160deg, #0d4634, #1b5f4c)', color: '#FBF4E6' },
    h('div', { display: 'flex', alignItems: 'center', gap: 16, fontFamily: 'Sans', fontWeight: 700, fontSize: 30, letterSpacing: 3 }, crescent(40, '#E0B45C'), L.kick),
    h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 38 }, 'Living Muslim'));
  const foot = h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 56px', height: 96, background: '#F1E4C8', color: '#8F6519', fontFamily: 'Sans', fontWeight: 700, fontSize: 32 },
    h('div', { display: 'flex' }, L.foot), h('div', { display: 'flex' }, site));
  let mid;
  if (L.ar) {
    // One ayah: the Arabic (joined and ordered in _ar.js), then the translation.
    const letters = [...L.ar].filter((c) => /\p{L}/u.test(c)).length;
    const [size, per] = letters <= 80 ? [64, 40] : letters <= 120 ? [54, 50] : [46, 60];
    const lines = arLines(L.ar, per, 2);
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 22, padding: '0 56px' },
      h('div', { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 },
        ...lines.map((ln) => h('div', { display: 'flex', fontFamily: 'Ar', fontSize: size, color: '#11553A', lineHeight: 1.55 }, ln))),
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: L.tr.length > 120 ? 32 : 38, color: '#2B2219', lineHeight: 1.3 }, cut(L.tr, lines.length > 1 ? 150 : 210)));
  } else if (L.arName) {
    mid = h('div', { display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between', gap: 40, padding: '0 56px' },
      h('div', { display: 'flex', flexDirection: 'column', gap: 18, flex: 1 },
        h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 66, color: '#2B2219', lineHeight: 1.1 }, L.h),
        h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 31, color: '#6B5B47', lineHeight: 1.4 }, L.d)),
      h('div', { display: 'flex', fontFamily: 'Ar', fontSize: 120, color: '#11553A' }, arLines(L.arName, 30, 1)[0]));
  } else if (L.nk) {
    // A shared nikah profile: who and what they look for, a few pills, one line about; the photo only when it is open to all.
    const pill = (v) => h('div', { display: 'flex', padding: '8px 22px', borderRadius: 40, background: '#FFFBF4', border: '2px solid #E8DCC6', fontFamily: 'Sans', fontSize: 28, color: '#0f5c5a' }, v);
    const text = h('div', { display: 'flex', flexDirection: 'column', gap: 22, flex: 1 },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: L.h.length > 34 ? 54 : 62, color: '#2B2219', lineHeight: 1.1 }, L.h),
      h('div', { display: 'flex', flexWrap: 'wrap', gap: 12 }, ...L.nk.pills.map(pill)),
      ...(L.nk.about ? [h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 30, color: '#6B5B47', lineHeight: 1.35 }, `«${cut(L.nk.about, 110)}»`)] : []));
    mid = h('div', { display: 'flex', flex: 1, alignItems: 'center', gap: 40, padding: '0 56px' }, text,
      ...(L.nk.pic ? [{ type: 'img', props: { src: L.nk.pic, width: 300, height: 360, style: { width: 300, height: 360, objectFit: 'cover', borderRadius: '150px 150px 24px 24px', border: '6px solid #c4623a' } } }] : []));
  } else if (Array.isArray(L.pts)) { // the plain /books page has its own text «pts» (a template), not the points of a chapter
    // A chapter's key points (books): the title, then the points one under another.
    const sz = L.pts.join('').length > 300 ? 28 : 32;
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 14, padding: '0 56px' },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: L.h.length > 40 ? 46 : 54, color: '#2B2219', lineHeight: 1.1 }, cut(L.h, 70)),
      ...L.pts.map((v, i) => h('div', { display: 'flex', gap: 14, fontFamily: 'Sans', fontSize: sz, color: '#3E3226', lineHeight: 1.3 },
        h('div', { display: 'flex', color: '#11553A', fontWeight: 700 }, `${i + 1}.`), h('div', { display: 'flex', flex: 1 }, cut(v, 120)))));
  } else if (L.rm) {
    // Ramadan: «через N дней» / «день N» large, then suhoor and iftar for the friend's city.
    const x = T[L.lang].ramadan;
    const cell = (lb, tm) => h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, background: '#FFFBF4', border: '2px solid #E8DCC6', borderRadius: 24, padding: '14px 0' },
      h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 28, color: '#6B5B47' }, lb),
      h('div', { display: 'flex', fontFamily: 'Sans', fontWeight: 700, fontSize: 56, color: '#11553A' }, tm),
      h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 24, color: '#8F6519' }, L.rm.state === 'now' ? x.today : x.first));
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 22, padding: '0 56px' },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: L.rm.times ? 72 : 88, color: '#2B2219', lineHeight: 1.05 }, L.h),
      L.rm.times
        ? h('div', { display: 'flex', gap: 18, alignItems: 'center' },
          ...(L.rm.city ? [h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 40, color: '#2B2219', width: 300 }, cut(L.rm.city, 22))] : []),
          cell(x.suhoor, L.rm.times[0]), cell(x.iftar, L.rm.times[1]))
        : h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 31, color: '#6B5B47', lineHeight: 1.4 }, L.rm.state === 'next' ? `${fill(x.starts, L.rm.date)} · ${x.d}` : x.d));
  } else if (L.pt) {
    const names = T[L.lang].names;
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 26, padding: '0 56px' },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: 56, color: '#2B2219' }, `${L.pt.city || ''}${L.pt.city ? ' · ' : ''}${L.pt.day}`),
      h('div', { display: 'flex', gap: 14 }, ...L.pt.times.map((tm, i) => h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, background: '#FFFBF4', border: '2px solid #E8DCC6', borderRadius: 24, padding: '18px 0' },
        h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 28, color: '#6B5B47' }, names[i]),
        h('div', { display: 'flex', fontFamily: 'Sans', fontWeight: 700, fontSize: 50, color: '#11553A' }, tm)))));
  } else {
    mid = h('div', { display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 20, padding: '0 56px' },
      h('div', { display: 'flex', fontFamily: 'Serif', fontWeight: 700, fontSize: L.h.length > 34 ? 58 : 68, color: '#2B2219', lineHeight: 1.1 }, L.h),
      h('div', { display: 'flex', fontFamily: 'Sans', fontSize: 31, color: '#6B5B47', lineHeight: 1.4 }, L.d));
  }
  const tree = h('div', { display: 'flex', flexDirection: 'column', width: 1200, height: 630, background: '#F6EFE3' }, top, mid, foot);
  const { ImageResponse } = await import('@vercel/og');
  const img = new ImageResponse(tree, { width: 1200, height: 630, fonts: f });
  const buf = Buffer.from(await img.arrayBuffer());
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', L.pt || L.rm || L.s === 'basket' || L.noindex && L.s === 'nikah' ? 'public, s-maxage=600' : 'public, s-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).send(buf);
}
