// The exam of Марьям and Юсуф (27.12.2026): what an ordinary person asks, and the taps their knowledge must hold for it.
// It checks what they are given, not how the model says it. Run: node tests/unit-assistants-know.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP_GUIDE, CLOSED, SUGGEST } from '../api/_appguide.js';
import { svcGuide } from '../api/_svcguide.js';
import { NEWS, WHATS_NEW_DAYS, whatsNew } from '../api/_whatsnew.js';
import { names, peoples, words } from '../scripts/check-guide.mjs';

let n = 0;
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } n++; console.log('✓', m); };

// [the question, words that stand together in one line of the general guide (asked from any screen), the section that explains it in depth]
const EXAM = [
  ['Почему я каждый раз вхожу по коду, можно сделать пароль?', ['kept in this very browser', '«Задать пароль»', '«Войти по паролю»', '«Входить без письма?»'], null],
  ['Как поменять почту в аккаунте?', ['no button for changing the account email', '«Привязать»', 'opens a second, empty account'], null],
  ['Как посмотреть свой ник в приложении?', ["WHERE TO SEE ONE'S OWN NICK", 'under the name', 'never guess or confirm a nick'], null],
  ['Кто сделал Living Muslim и как с вами связаться?', ['Ильгиз Юсупов', 'living-muslim.app/about', 'hello@living-muslim.app']],
  ['Я из России, как мне оплатить или поддержать проект?', ['cannot pay from Russia', '«Поддержать проект»', 'free', 'never advise a workaround'], 'sadaqa'],
  ['Как сменить шрифт в чате?', ['«Вид»', '«Шрифт»'], 'circle'],
  ['Как поставить фон в переписке?', ['«Вид»', '«Фон»'], 'circle'],
  ['Как понять, какие голосовые я уже прослушал?', ['gold dot', 'heard to the end', 'pale'], 'circle'],
  ['Почему у моей ссылки в чате нет картинки?', ['a preview', 'the cross', 'gives nothing about itself'], 'circle'],
  ['Как провести онлайн-урок для 30 учеников?', ['«Учёба»', 'up to 50 students', 'the cap in the circle', '«Начать урок»'], 'circle'],
  ['Я учитель, как дать ученику слово на уроке?', ['«Рука»', '«Дать слово»', '«Включить микрофон»'], 'circle'],
  ['Я пропустил урок, где посмотреть запись и сколько она хранится?', ['«Занятия» → «Уроки»', '30 days', 'deletes itself'], 'circle'],
  ['Меня записывают на уроке?', ['only the teacher decides', 'Their voices are not recorded', '«Голоса учеников тоже»'], 'circle'],
  ['Как выйти из круга?', ['«Данные круга»', '«Выйти из круга»'], 'circle'],
  ['Я удалил круг случайно, можно вернуть?', ['7 days', '«Удалённые круги»'], 'circle'],
  ['Я ошибся в сообщении, как его исправить?', ['ong press', '«Изменить»', '24 hours', '«изменено»'], 'circle'],
  ['Как выглядят сервисы на компьютере и куда делось меню?', ['the menu is on the left', 'two or three columns', 'the prayer times and the assistant on the right'], null],
  ['Почему на ноутбуке в «Чатах» справа нет времени намаза, а в «Ленте» есть?', ['the prayer times and the assistant on the right', 'next to «Лента»', 'the open chat takes its place'], null],
  ['Как вставить скриншот в сообщение на ноутбуке?', ['Cmd+V', 'Ctrl+V', 'Ctrl+Cmd+Shift+4'], 'circle'],
  ['Я написал комментарий под статьёй, почему его не видно?', ['«Комментарии»', 'no sign-in needed', 'reads it first', '«ждёт проверки»'], 'circle'],
  ['Как переслать сообщение в другой круг?', ['long press', '«Переслать»'], 'circle'],
  ['Где найти фото, которое мне прислали месяц назад?', ['⋯', '«Медиа и файлы»', 'Only personal chats have it'], 'circle'],
  ['Как позвать подругу в круг?', ['«Позвать»', 'by nick'], 'circle'],
  ['Я преподаю таджвид сёстрам, как мне набрать учениц?', ['«Я учительница»', '«Создать круг для учениц»', '«Найти круг»'], 'cycle'],
  ['Как создать круг?', ['«＋»', '«Новый круг»'], 'circle'],
  ['Как поменять фото круга?', ['«Данные круга»', '«Своё фото»', 'Only the owner'], 'circle'],
  ['Как сделать, чтобы братья мне не писали?', ['«Приватность»|Приватность', '«Братья могут мне писать»', 'switches it OFF'], 'circle'],
  ['Как показать свой экран на созвоне в круге, как в Zoom?', ['«Созвоны»', '«Камера и показ экрана»', '«Экран»', 'Android'], 'circle'],
  ['Я свернул звонок, а он пропал сверху. Как вернуться в разговор?', ['«Свернуть»', 'small green tab', 'right edge'], 'circle'],
  ['Можно во время звонка написать в другой чат, звонок не прервётся?', ['«Свернуть»', 'write in any chat', 'not cut'], 'circle'],
  ['Как говорить по звонку, когда еду по Google Картам?', ['«Окошко»', '«В дороге»', 'microphone off'], 'circle'],
  ['Почему у меня нет кнопки видеозвонка в личном чате? Мне звонят с видео, меня увидят?', ['not open to everyone yet', '«Позвонить с видео»', '«Голосом»', 'the camera never turns on by itself', '«Видео на паузе»'], null],
  ['Как поменять мелодию звонка и звук сообщения?', ['«Уведомления» → «Звуки»', '«Звонок»', '«Новое сообщение»', 'closed'], 'circle'],
  ['Где посмотреть пропущенные звонки?', ['«Звонки»', '«Пропущенные»'], 'circle'],
  ['Как отправить, где я нахожусь?', ['«＋»', '«Место»'], 'circle'],
  ['Как разрешить другим писать посты в моём круге?', ['«Кто пишет посты»', '«Выбранные участники»', '«Все участники»'], 'circle'],
  ['Как написать пост для всех?', ['«Чем поделишься?»', '«Всему миру»'], 'circle'],
  ['Как ответить «Амин» под статьёй и как убрать свой ответ?', ['«Нравится»', '«Другие»', 'a second tap takes it back'], 'circle'],
  ['Куда делись мои привычки после перерыва?', ['«На паузе после перерыва»', '«Вернуть»', 'nothing is deleted'], 'today'],
  ['Где азкары, раньше были в «Практике»?', ['СЕРВИСЫ|Время намаза', 'Азкары'], 'practice'],
  ['Откуда ты знаешь, что я ищу работу, и как это выключить?', ['«Что я сейчас ищу»', '«Советовать по тому, что я ищу»', 'Профиль → Настройки → Помощник'], null],
  ['Я сантехник, где найти работу без харама?', ['«Работа»', 'plumber', '«Показать работу»', '«Нашёл сам?»'], 'jobs'],
  ['Где страница про исламский бизнес, хочу отправить другу?', ['living-muslim.app/business', '«Открыть справочник»', '«Проверить сделку»'], 'business'],
  ['Партнёр просит пеню за просрочку, можно ли по исламу?', ['Исламский бизнес', '«Проверить сделку»', '«Черновики договоров»', 'No fatwa', 'late penalty'], 'business'],
  ['Я из Узбекистана, где найти работу в Европе с визой?', ['«Берут иностранцев»', 'Czechia', '«Где искать»', 'not a promise'], 'jobs'],
  ['Открыл компанию на карте. Как узнать, какие работники ей нужны и куда писать?', ['«На сайте ищут людей»', '«Кому»', 'we read the company\'s own website'], 'jobs'],
  ['Я живу в Голландии и переезжать не хочу. Как найти работу рядом с домом?', ['«Только моя страна»', '«Компании рядом»', 'not vacancies'], 'jobs'],
  ['Как получать новые вакансии каждое утро?', ['«Присылать новые утром»', '«Подборка»', 'every morning'], 'jobs'],
  ['Я откликнулся на вакансию, а мне не отвечают. Что делать?', ['«Отклики»', '«Моё»', 'a reminder to the employer'], 'jobs'],
  ['Почему отклик ведёт на чужой сайт и как не писать всё заново?', ['«Откликнуться на сайте»', '«Отклик здесь»', 'ready answers'], 'jobs'],
  ['Я из Казахстана, где смотреть новые заказы каждое утро?', ['«Посмотри новые заказы на Freelance.kz»', 'Kazakhstan'], 'jobs'],
  ['Где найти заказы на фрилансе на русском языке?', ['«Биржи на русском»', '«Вставить заказ»', '«Фриланс»'], 'jobs'],
  ['Какие документы нужны, чтобы работать в Чехии?', ['«Виза: что делать по шагам»', 'Czechia', 'Russia and Belarus'], 'jobs'],
  ['Что за круг «Работа по миру» и как в него вступить?', ['«Вступить»', 'with the pay stated', 'without an invitation'], 'jobs'],
  ['Как получать вакансии из круга каждое утро сообщением?', ['«Присылать в Личные»', '«Только моя профессия»', '8:30'], 'jobs'],
  ['Сколько людей в круге «Работа по миру» и видно ли там моё имя?', ['only the number is shown', '«Выйти из круга»'], 'jobs'],
  ['Где спросить других, кто работает сварщиком в Чехии?', ['«Общение»', 'links, mail addresses, nicks and phone numbers do not pass'], 'jobs'],
  ['Как отключить уведомления из круга с вакансиями?', ['«О круге»', '«Без звука»'], 'jobs'],
  ['Почему у вакансии в круге написано «Уже закрыта»?', ['«Уже закрыта»', 'took the ad down', '14 days'], 'jobs'],
  ['Как отправить другу одну вакансию в WhatsApp?', ['«Поделиться»', 'this very vacancy', 'WhatsApp'], 'jobs'],
  ['Как отправить другу страницу про работу?', ['living-muslim.app/jobs', '«Найти работу»', 'three fresh ads'], 'jobs'],
  ['Как отправить маме страницу про медицину Пророка?', ['living-muslim.app/tibb', '«Открыть справочник»', '112'], 'tibb'],
  ['У ребёнка температура, что советовал Пророк ﷺ?', ['Медицина Пророка ﷺ', '«У ребёнка»', '112', 'no honey under one year'], 'tibb'],
  ['Как поставить сервис рядом с Кораном?', ['«Мои сервисы»', '«Добавить в'], 'services'],
  ['Как оставить отзыв о сервисе и увидят ли моё имя?', ['«★ Написать отзыв»', 'with the nick', 'Сервисы'.toUpperCase()], 'services'],
  ['Что в Сервисах открывают другие?', ['«Чаще всего открывают»'], 'services'],
  ['Где теперь «Бесплатные» и подборки в Сервисах?', ['five shelves', '«Все»'], 'services'],
  ['Где дуа на дорогу?', ['Сервисы → Дуа'], 'dua'],
  ['Как поменять план Наставника, если я заболел?', ['Отменить', 'заболел'], 'mentor'],
  ['Почему в плане Наставника галочка встала сама?', ['the tick by itself'], 'mentor'],
  ['Кто может вести меня каждый день по плану?', ['Наставник', 'weekly plan'], 'mentor'],
  ['Как составить меню на неделю?', ['Питание', 'week\'s menu'], 'food'],
  ['Как поговорить на английском?', ['Английский', '«Разговор»'], 'english'],
  ['Где в Никахе анкеты?', ['Никах', 'Анкеты'], 'nikah'],
  ['Никах платный или бесплатный?', ['paid service', 'free for now'], 'nikah'],
  ['Что такое «Мои часы»?', ['«Мои часы»', '3 hours'], null],
  ['Как отправить халяль-сканер подруге?', ['Халяль-сканер', 'barcode'], 'halal'],
  ['Вошла через Google, а мои круги и приглашение пропали?', ['TWO accounts', '«Войти в прежний аккаунт»', '«Выйти»'], null],
  ['Открыл старую ссылку из Телеграма, а приложение пустое. Где мой аккаунт?', ['keeps its own sign-in', 'hello@living-muslim.app'], null],
  ['Я почистила браузер, и всё пропало. Можно вернуть круги и переписки?', ['«Да, вернуть мой путь»', 'cannot be brought back', '«Мой цикл»'], null],
  ['Мне не приходит код на почту, что делать?', ['«Почта приняла письмо»', 'Spam', '«Письмо не дошло»', '«Продолжить с Google»'], null],
  ['Как сделать, чтобы почта и Google открывали один аккаунт?', ['«Привязать»', '«Этот Google уже занят»'], null],
  ['Как сидеть в одном аккаунте и с телефона, и с ноутбука?', ['the phone and the laptop work at the same time', '«Уже есть аккаунт? Войти»', 'within half a minute'], null],
  ['Как поставить приложение на айфон?', ['Safari', 'three lines', '«Поделиться»', '«На экран „Домой“»', '«Добавить»'], null],
  ['Это приложение или просто сайт?', ['web app', 'its own icon', 'not in the App Store or Google Play yet'], null],
  ['Не вижу кнопку «Поставить» внизу «Сегодня»?', ['closed with ✕', '«Мои данные»', '«Поставить на главный экран»'], null],
  ['Как вывести приложение на главный экран телефона?', ['in TWO places', 'very bottom of Сегодня', 'Профиль → Аккаунт и вход → «Мои данные» → «Поставить на главный экран» → «Поставить»', 'already installed'], null],
  ['Открыла из Инстаграма, а установить не получается?', ['Instagram', '«Открыть в Safari»'], null],
  ['Кто читает мою переписку с тобой?', ['nobody of the team', 'not stored on the server', 'without a name', '/privacy'], null],
  ['Как подключить вас в Claude?', ['«Подключить в Claude»', 'living-muslim.app/ai', 'Never say that Anthropic'], null],
  ['Сколько это стоит?', ['EVERYTHING in the app is open and free'], null],
];
const lines = `${APP_GUIDE}\n${SUGGEST}`.split('\n');
const has = (l, w) => w.split('|').some((x) => l.includes(x));
ok(['in TWO places', 'not in the App Store or Google Play yet'].every((w) => APP_GUIDE.includes(w)), 'installing is known to the assistant of guests too (it is not given SUGGEST)');
ok(/three lines left of the address \(iOS 27\)[^\n]*three dots right of it \(iOS 26\)/.test(readFileSync(new URL('../api/_guest.js', import.meta.url), 'utf8')), 'Не нахожу «Поделиться» на айфоне: the page for guests names the first tap');
for (const [q, need, sec] of EXAM) {
  ok(lines.some((l) => need.every((w) => has(l, w))), q);
  if (sec) ok(svcGuide(sec).length > 200, `  «${sec}» is explained in depth`);
}

ok(['«Оставить только звёзды»', 'never hidden', '«Сообщить команде»', '«Пожаловаться на отзыв»'].every((w) => svcGuide('services').includes(w)), 'Спрячут ли плохой отзыв и можно ли без ника? The section of «Сервисы» answers');

ok(['«Откуда это число»', 'never by name', 'from 50 people on', '«Популярно на неделе»'].every((w) => svcGuide('services').includes(w)), 'Сколько людей пользуется Арабским и видят ли в круге, что я открываю? The section of «Сервисы» answers');

ok(['at most once a day', '«Напомнить о себе?»', 'Employee Card', 'up to 60 days', '«Подходишь ли ты»'].every((w) => svcGuide('jobs').includes(w)), '«Работа», шаг 2: in depth');
ok(['«Откликнуться письмом»', '«Отправить через Gmail»', '«Открыть в другой почте»', 'from their own mailbox', 'no access to the mailbox', '«Письмо отправлено?»', '«Отсюда письмо не отправить»', '«Скопировать письмо и открыть сайт ↗»', '«Отклик здесь»'].every((w) => svcGuide('jobs').includes(w)) && /«Откликнуться письмом»/.test(SUGGEST), 'Можно ли откликнуться на вакансию письмом со своей почты, и видите ли вы мой ящик? The section of «Работа» answers');
ok(['«Написать с помощником»', '«Кому»', 'at most 10 companies a day', '«Что сказать по телефону»', 'osonish.uz', '«Сообщить мне»', 'We keep nothing about the companies'].every((w) => svcGuide('jobs').includes(w)) && NEWS.some((x) => !x.who && x.t.includes('«Компании рядом»')), 'Это вакансии или просто фирмы на карте, и где взять их почту? Есть ли работа в Узбекистане? The section of «Работа» answers');
ok(['«Чаты»', '«Открыть чат «Работа»»', '«Не присылать»', 'not a person', 'needs a nick'].every((w) => svcGuide('jobs').includes(w)) && /«Присылать новые утром»[^\n]*«Чаты»/.test(SUGGEST) && NEWS.some((x) => !x.who && ['«Присылать новые утром»', '«Чаты»'].every((w) => x.t.includes(w))), 'Куда приходят утренние вакансии и как их отключить? Круг, «Чаты», «Работа»');
ok(['«Юсуф ищет работу за тебя»', 'Марьям for sisters', '«Откликнуться»', 'OWN Gmail', '«Ответ пришёл на мою почту»', '«Удалить адрес и переписку»', 'at most 10 applications a day', 'never invents experience'].every((w) => svcGuide('jobs').includes(w)) && /«Юсуф ищет работу за тебя»/.test(SUGGEST) && NEWS.some((x) => !x.who && x.t.includes('«Юсуф ищет работу за тебя»')), 'Юсуф, найди мне работу и напиши работодателю сам: the helper of «Работа»');
ok(['«Поиск каждый день»', '«Искать каждый день»', '«Пропустить эту компанию»', 'without the person\'s tap', 'up to 15 websites'].every((w) => svcGuide('jobs').includes(w)) && NEWS.some((x) => !x.who && x.t.includes('«Поиск каждый день»')), 'Юсуф, можешь сам каждый день искать, какие компании рядом берут людей, и не напишешь ли им без меня? The section of «Работа» answers');
// one look for every service (29.12.2026)
ok(['swiped sideways', '«Как выглядит внутри»', '«Поделиться» is on the page of every service', 'never the person'].every((w) => svcGuide('services').includes(w)) && NEWS.some((x) => !x.who && ['«Как выглядит внутри»', '«Поделиться»', '«Хочу оставить»'].every((w) => x.t.includes(w))),
  'Как посмотреть сервис до того, как открыть, и увидит ли друг мои данные? The page of the service; only the service is sent');
ok(svcGuide('halal').includes('«Поделиться сканером с друзьями»'), 'the halal section says how to send the scanner itself');

ok(!CLOSED.includes('Сира') && ['Open to everybody', 'without signing in', '«Сира»', '«Слушать на карте»', '«Читать»'].every((w) => svcGuide('sira').includes(w)) && SUGGEST.includes('open sira'), 'Как послушать «Сиру», нужно ли приглашение? No: Сервисы → «Сира», open to everybody');

ok(svcGuide('sira').includes('living-muslim.app/en/sira') && svcGuide('sira').includes('episodes 1–3 also have an English voice') && NEWS.some((x) => !x.who && x.t.includes('en/sira') && x.t.includes('English voice')) && NEWS.some((x) => !x.who && x.t.includes('en/sira') && x.t.includes('English subtitles')), 'Is there Sira in English? Yes: episodes 1–3 with an English voice, the next ones with subtitles');
ok(NEWS.some((x) => !x.who && ['«Сира»', '«Начать путь»', 'episode 1'].every((w) => x.t.includes(w))), 'С какой серии начинается «Сира»? From the first one');
ok(NEWS.some((x) => !x.who && ['«Сира»', '«Путь»', '1–29'].every((w) => x.t.includes(w))) && svcGuide('sira').includes('1–29'), 'Какие серии «Сиры» уже открыты? 1–29');
ok(NEWS.some((x) => !x.who && ['«Сира»', '«Исра и Мирадж»', '«Люди из Ясриба»', '«Путь»'].every((w) => x.t.includes(w))), 'Есть ли серия про Исра и Мирадж? Episode 16: Сервисы, «Сира», «Путь»');
ok(NEWS.some((x) => !x.who && ['«Сира»', '«Кибла меняется»', '«Бадр»', '«Его семья»', '«Путь»'].every((w) => x.t.includes(w))) && svcGuide('sira').includes('25 Badr'), 'Есть ли в «Сире» серия про Бадр? Episode 25: Сервисы, «Сира», «Путь»');
ok(NEWS.some((x) => !x.who && ['«Сира»', '27 «Ухуд»', '28 «Тяжёлые вести»', '29 «Клевета и оправдание Аиши»', '«Путь»'].every((w) => x.t.includes(w))) && svcGuide('sira').includes('27 Uhud'), 'В какой серии про Аишу и про Ухуд? Episodes 29 and 27: Сервисы, «Сира», «Путь»');

ok(/type @/.test(APP_GUIDE) && NEWS.some((x) => !x.who && /type @/.test(x.t)), 'Как обратиться к одному человеку в круге? Type @ and tap the person');
ok(/number on «Посты»/i.test(readFileSync(new URL('../api/_svcguide.js', import.meta.url), 'utf8')) && NEWS.some((x) => !x.who && ['«Посты»', '«Комментарии»'].every((w) => x.t.includes(w))), 'Что за цифра на «Постах» в круге? New posts and new comments');
ok(/whole world[^\n]*«Поделиться»[^\n]*«Всему миру»[^\n]*«Рассказать миру»/.test(SUGGEST) && NEWS.some((x) => !x.who && ['«Поделиться»', '«Всему миру»', '«Рассказать миру»', '«Мир»'].every((w) => x.t.includes(w))), 'Как рассказать о сервисе всем, а не только своему кругу? «Поделиться» → «Всему миру»');
ok(/«Поделиться»[^\n]*«В Living Muslim»/.test(SUGGEST) && NEWS.some((x) => !x.who && ['«В Living Muslim»', '«Отправить»', '«Все»'].every((w) => x.t.includes(w))), 'Как отправить сервис в свой круг или в личку? «Поделиться» → «В Living Muslim»');

ok(/last step, the nick: «Взять ник» or «Позже»/.test(APP_GUIDE) && NEWS.some((x) => !x.who && ['«Позже»', '[[open:nick]]'].every((w) => x.t.includes(w))), 'В начале я нажал «Позже», где теперь взять ник? The assistant offers it by a button');
ok(/25 minutes after Fajr and Asr/.test(APP_GUIDE) && /hold the icon/.test(APP_GUIDE) && NEWS.some((x) => !x.who && ['«Включить уведомления»', '«Не сейчас»', '«Азкары»', 'after the first marked prayer'].every((w) => x.t.includes(w))), 'Как включить уведомления и напоминание об азкарах? The screen at the first opening, «Уведомления» → «Азкары», and what to do after a refusal');

ok(/«Прислать на почту»[^\n]*before the last ten nights/.test(svcGuide('ramadan')) && NEWS.some((x) => !x.who && x.t.includes('«Прислать на почту»')), 'Можно прислать расписание Рамадана на почту?');

// «Детские игры» are open to everybody since 29.12.2026
ok(!CLOSED.includes('«Детские игры»') && /Детские игры[^\n]*open to everyone, free for now, no sign-in/.test(APP_GUIDE) && /child[^\n]*\(open games\)/.test(SUGGEST), 'Есть ли у вас что-нибудь для детей? «Детские игры», open to everyone, free for now');
ok(NEWS.some((x) => !x.who && ['«Город света»', 'without an invitation', '«Семья и дом»', '«Играть»'].every((w) => x.t.includes(w))), 'Нужно ли приглашение в игру? No: Сервисы → «Детские игры» → «Открыть» → «Играть»');
const GAME = svcGuide('games');
for (const [q, ...need] of [
  ['Сколько стоит игра для детей?', 'free for now', 'never name a price'],
  ['Что отправить подруге, чтобы она посмотрела игру?', 'living-muslim.app/games', 'answers for parents'],
  ['Как отправить игру в наш семейный круг?', '«Поделиться»', 'a circle or a person under «В Living Muslim»'],
  ['Сколько детей играет?', '«Играют»', 'from 50 people on', 'not downloads'],
  ['Есть ли в игре реклама и чат?', 'No music, ads, chat or links', 'no prices inside'],
  ['Кто говорит в «Городе света» и как выключить звук?', 'a storyteller, a grandfather and a grandmother', 'loudspeaker'],
  ['Есть ли «Город света» на английском?', 'follows the language of the app', 'the same city and coins'],
  ['Можно ли купить монетки?', 'cannot be bought', 'sadaqa box', 'no coins are given for prayer'],
  ['Где пекарня, библиотека и обсерватория?', 'Behind the palms', 'the bakery', 'from right to left', 'North Star', 'the boat never sinks'],
  ['Ребёнок пропустил день в Рамадане, что с фонариком?', 'wall of 30 lanterns', 'a missed lantern can be lit', '8 February 2027'],
  ['Как ходить по улице?', 'the button Street', 'with a finger', 'the sun or the moon'],
  ['Когда выйдут серии?', 'Friday 8 January 2027', '15 January', '22 January', 'begin with any of them'],
  ['Пропадёт ли город на новом телефоне?', 'the same on all devices', 'on this phone only'],
]) ok(need.every((w) => GAME.includes(w)), q);

// a meeting where somebody is not seen (30.12.2026)
ok(['«камера выключена»', 'not that the internet is bad', '«Тебя не видно»', '«Попробовать снова»'].every((w) => svcGuide('circle').includes(w)), 'Почему я не вижу родных в созвоне круга?');
ok(['NO CAMERA AND NO SCREEN BUTTON', '«Показать экран»', 'load the page again'].every((w) => svcGuide('circle').includes(w)), 'Почему на созвоне с ноутбука нет видео и кнопки «Показать экран»?');

ok(/The welcome letter: one, about 15 minutes after signing up.*look in spam/.test(APP_GUIDE), 'Я зарегистрировался, а письмо не пришло. Где оно?');

// news
const day = (d) => Date.parse(`${NEWS[0].at}T12:00:00Z`) + d * 86400000;
ok(whatsNew(day(0)).includes(NEWS.find((x) => !x.who).t), 'a fresh change is in the prompt at once');
ok(!NEWS.filter((x) => x.who === 'closed').some((x) => whatsNew(day(0)).includes(x.t)), 'what is closed is not told as news');
ok(NEWS.filter((x) => x.who === 'closed').every((x) => CLOSED.includes(names(x.t)[0])), 'what is closed is named in CLOSED');
ok(/within 50 km/.test(whatsNew(day(0))), '«рядом со мной нет мечети»: the nearest ones further away');
ok(/double tap/.test(whatsNew(day(0))), '«как приблизить картинку сервиса»: a tap opens it full screen, a double tap brings it closer');
ok(/only for sisters/.test(whatsNew(day(0))), 'news for sisters are marked');
ok(whatsNew(day(WHATS_NEW_DAYS + 1)) === '', 'old news leave the prompt by themselves');
for (const f of ['ask.js', '_guest.js']) { const s = readFileSync(new URL(`../api/${f}`, import.meta.url), 'utf8'); ok(s.includes('${CLOSED}') && s.includes('${whatsNew()}'), `api/${f} gives them the news`); }

// the guard, on a copy with its own history
ok([...words(`_t("Вид") + _tj('Фон {0}', x)`)].join() === 'Вид,Фон {0}', 'the words of a screen are read');
ok(peoples('src/components/Circle.tsx') && !peoples('src/components/SafirPost.tsx') && !peoples('src/en.ts'), 'the rooms of the team do not count');
const root = new URL('..', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'know-'));
try {
  for (const d of ['src', 'landing', 'public', 'api', 'scripts']) { mkdirSync(join(dir, d)); cpSync(join(root, d), join(dir, d), { recursive: true, filter: (f) => !/\.(png|webp|jpe?g|mp[34]|glb|bin|woff2?|enc|pdf|wasm)$/.test(f) }); }
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  const env = { ...process.env, VERCEL: '', GUIDE_OK: '', GITHUB_BASE_REF: '' };
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, env, stdio: 'pipe' });
  const run = (e = {}) => spawnSync(process.execPath, ['scripts/check-guide.mjs'], { cwd: dir, env: { ...env, ...e }, encoding: 'utf8' });
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'main'); git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  ok(run().status === 0, 'nothing changed: the build goes on');
  const f = join(dir, 'src/components/Dm.tsx'), src = readFileSync(f, 'utf8');
  writeFileSync(f, `${src}\nexport const x1 = () => _t("Новая волшебная кнопка");\n`);
  let r = run();
  ok(r.status === 1 && r.stderr.includes('+ Новая волшебная кнопка'), 'a new button without a word to them stops the build');
  ok(run({ VERCEL: '1' }).status === 0, 'on Vercel a release is not stopped');
  git('commit', '-qam', 'fix\n\nGuide: nothing new'); ok(run().status === 0, '«Guide: nothing new» in the commit lets it through');
  git('commit', '-q', '--amend', '-m', 'fix'); ok(run().status === 1, 'without the line it stops again');
  const w = join(dir, 'api/_whatsnew.js'), news = readFileSync(w, 'utf8');
  const add = (t) => writeFileSync(w, news.replace('export const NEWS = [', `export const NEWS = [\n  { at: '${NEWS[0].at}', t: '${t}' },`));
  add('In a chat: «Новая волшебная кнопка».'); ok(run().status === 0, 'told to them: the build goes on');
  add('In a chat: «Кнопка, которой нет».'); r = run();
  ok(r.status === 1 && r.stderr.includes('«Кнопка, которой нет»'), 'a button that does not exist is caught');
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`ALL OK, ${n}`);
