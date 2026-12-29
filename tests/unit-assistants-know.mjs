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
  ['Как поменять почту в аккаунте?', ['no button for changing the account email', '«Привязать»', 'opens a second, empty account'], null],
  ['Как посмотреть свой ник в приложении?', ["WHERE TO SEE ONE'S OWN NICK", 'under the name', 'never guess or confirm a nick'], null],
  ['Кто сделал Living Muslim и как с вами связаться?', ['Ильгиз Юсупов', 'living-muslim.app/about', 'hello@living-muslim.app']],
  ['Я из России, как мне оплатить или поддержать проект?', ['cannot pay from Russia', '«Поддержать проект»', 'free', 'never advise a workaround'], 'sadaqa'],
  ['Как сменить шрифт в чате?', ['«Вид»', '«Шрифт»'], 'circle'],
  ['Как поставить фон в переписке?', ['«Вид»', '«Фон»'], 'circle'],
  ['Как понять, какие голосовые я уже прослушал?', ['gold dot', 'heard to the end', 'pale'], 'circle'],
  ['Как выйти из круга?', ['«Данные круга»', '«Выйти из круга»'], 'circle'],
  ['Я удалил круг случайно, можно вернуть?', ['7 days', '«Удалённые круги»'], 'circle'],
  ['Как переслать сообщение в другой круг?', ['long press', '«Переслать»'], 'circle'],
  ['Где найти фото, которое мне прислали месяц назад?', ['⋯', '«Медиа и файлы»', 'Only personal chats have it'], 'circle'],
  ['Как позвать подругу в круг?', ['«Позвать»', 'by nick'], 'circle'],
  ['Как создать круг?', ['«＋»', '«Новый круг»'], 'circle'],
  ['Как поменять фото круга?', ['«Данные круга»', '«Своё фото»', 'Only the owner'], 'circle'],
  ['Как сделать, чтобы братья мне не писали?', ['«Приватность»|Приватность', '«Братья могут мне писать»', 'switches it OFF'], 'circle'],
  ['Как показать свой экран на созвоне в круге, как в Zoom?', ['«Созвоны»', '«Камера и показ экрана»', '«Экран»', 'Android'], 'circle'],
  ['Где посмотреть пропущенные звонки?', ['«Звонки»', '«Пропущенные»'], 'circle'],
  ['Как отправить, где я нахожусь?', ['«＋»', '«Место»'], 'circle'],
  ['Как разрешить другим писать посты в моём круге?', ['«Кто пишет посты»', '«Выбранные участники»', '«Все участники»'], 'circle'],
  ['Как написать пост для всех?', ['«Чем поделишься?»', '«Всему миру»'], 'circle'],
  ['Как ответить «Амин» под статьёй и как убрать свой ответ?', ['«Нравится»', '«Другие»', 'a second tap takes it back'], 'circle'],
  ['Куда делись мои привычки после перерыва?', ['«На паузе после перерыва»', '«Вернуть»', 'nothing is deleted'], 'today'],
  ['Где азкары, раньше были в «Практике»?', ['СЕРВИСЫ|Время намаза', 'Азкары'], 'practice'],
  ['Как поставить сервис рядом с Кораном?', ['«Мои сервисы»', '«Добавить в'], 'services'],
  ['Как оставить отзыв о сервисе и увидят ли моё имя?', ['«★ Написать отзыв»', 'with the nick', 'Сервисы'.toUpperCase()], 'services'],
  ['Что в Сервисах открывают другие?', ['«Чаще всего открывают»'], 'services'],
  ['Где теперь «Бесплатные» и подборки в Сервисах?', ['five shelves', '«Все»'], 'services'],
  ['Где дуа на дорогу?', ['Сервисы → Дуа'], 'dua'],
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
  ['Открыла из Инстаграма, а установить не получается?', ['Instagram', '«Открыть в Safari»'], null],
  ['Кто читает мою переписку с тобой?', ['nobody of the team', 'not stored on the server', 'without a name', '/privacy'], null],
  ['Как подключить вас в Claude?', ['«Подключить в Claude»', 'living-muslim.app/ai', 'Never say that Anthropic'], null],
  ['Сколько это стоит?', ['EVERYTHING in the app is open and free'], null],
];
const lines = `${APP_GUIDE}\n${SUGGEST}`.split('\n');
const has = (l, w) => w.split('|').some((x) => l.includes(x));
for (const [q, need, sec] of EXAM) {
  ok(lines.some((l) => need.every((w) => has(l, w))), q);
  if (sec) ok(svcGuide(sec).length > 200, `  «${sec}» is explained in depth`);
}

ok(['«Оставить только звёзды»', 'never hidden', '«Сообщить команде»', '«Пожаловаться на отзыв»'].every((w) => svcGuide('services').includes(w)), 'Спрячут ли плохой отзыв и можно ли без ника? The section of «Сервисы» answers');

ok(['«Откуда это число»', 'never by name', 'from 50 people on', '«Популярно на неделе»'].every((w) => svcGuide('services').includes(w)), 'Сколько людей пользуется Арабским и видят ли в круге, что я открываю? The section of «Сервисы» answers');

ok(svcGuide('halal').includes('«Поделиться сканером с друзьями»'), 'the halal section says how to send the scanner itself');

ok(!CLOSED.includes('Сира') && ['Open to everybody', 'without signing in', '«Сира»', '«Слушать на карте»', '«Читать»'].every((w) => svcGuide('sira').includes(w)) && SUGGEST.includes('open sira'), 'Как послушать «Сиру», нужно ли приглашение? No: Сервисы → «Сира», open to everybody');

ok(NEWS.some((x) => !x.who && ['«Сира»', '«Начать путь»', 'episode 1'].every((w) => x.t.includes(w))), 'С какой серии начинается «Сира»? From the first one');
ok(NEWS.some((x) => x.who === 'closed' && ['«Город света»', 'every day', 'a missed day puts nothing out', '«Играть»'].every((w) => x.t.includes(w))), 'Что нового в «Городе света»? A short task every day, a lantern for each');
ok(NEWS.some((x) => x.who === 'closed' && ['golden coins', 'cannot be bought', 'sadaqa box', 'no coins are given for prayer'].every((w) => x.t.includes(w))), 'Можно ли купить монетки в «Городе света»? Play coins only: earned in the game, spent on the city or given as sadaqa');
ok(NEWS.some((x) => x.who === 'closed' && ['bakery', 'Behind the palms', 'cannot be spoiled', 'a third and a quarter'].every((w) => x.t.includes(w))), 'Где пекарня в «Городе света» и чему она учит? Behind the palms on the map of the city; halves, thirds, quarters and sharing');
ok(NEWS.some((x) => x.who === 'closed' && ['library', 'from right to left', 'nur (light)', 'after the bakery'].every((w) => x.t.includes(w))), 'Где в «Городе света» учат арабские буквы? In the library behind the palms, after the bakery: three words from right to left');
ok(NEWS.some((x) => x.who === 'closed' && ['observatory', 'North Star', 'Kaaba', 'after the library'].every((w) => x.t.includes(w))), 'Где в «Городе света» дети узнают про луну и киблу? In the observatory behind the palms, after the library: the young moon, four moons in order, the Dipper and the North Star, the needle to the Kaaba');
ok(NEWS.some((x) => x.who === 'closed' && ['the pier is open', 'mirrors', 'never sinks', 'after the observatory'].every((w) => x.t.includes(w))), 'Может ли лодка утонуть в игре на пристани? No: it only tilts and waits at a rock; the pier opens after the observatory: equal loads, far means stronger, mirrors of the lighthouse, the beam leads the boat');
ok(NEWS.some((x) => x.who === 'closed' && ['wall of 30 lanterns', 'A missed lantern can be lit', '8 February 2027', 'No coins are given for good deeds', 'after the pier'].every((w) => x.t.includes(w))), 'Ребёнок пропустил день в Рамадан, его фонарь пропал? No: a missed lantern can be lit any later day of Ramadan and in the first days after it; the wall opens after the finale behind the palms');
ok(NEWS.some((x) => x.who === 'closed' && ['living street', 'with a finger', 'the button Street', 'A kitten walks along', 'the sun or the moon'].every((w) => x.t.includes(w))), 'Как ходить по улице в «Городе света»? The button Street on the map, lead the lantern with a finger; windows light up at the doors, a kitten walks along');
ok(NEWS.some((x) => x.who === 'closed' && ['recorded voices', 'Mila tells the story', 'a kind grandfather and a grandmother', 'spoken in Arabic', 'loudspeaker'].every((w) => x.t.includes(w))), 'Кто говорит в «Городе света» и как выключить голос? Mila tells, a grandfather and a grandmother answer on the street, Arabic letters are spoken in Arabic; the loudspeaker button');
ok(NEWS.some((x) => x.who === 'closed' && ['The honest merchant', 'Friday 22 January 2027', 'begin with any of them', '12 coins in rows of five', 'One cannot lose', 'al-Bukhari, 2079', 'stall with spices stays'].every((w) => x.t.includes(w))), 'Чему учит серия «Честный торговец» в «Городе света» и когда она выйдет? From Friday 22 January: Street on the map; to give back what is not ours and to tell the buyer the truth');
ok(NEWS.some((x) => x.who === 'closed' && ['The dry well', 'Friday 15 January 2027', 'play the first later', 'make 7 together (3 and 4)', 'One cannot lose', 'al-Bukhari, 2989'].every((w) => x.t.includes(w))), 'Можно ли начать со второй серии «Города света», про сухой колодец? Yes, from Friday 15 January: Street on the map, buttons Episode 1 and Episode 2; the first can be played later');
ok(NEWS.some((x) => x.who === 'closed' && ['The lost kitten', 'Friday 8 January 2027', 'Meet the caravan', 'One cannot lose', 'al-Bukhari, 2466', 'played again on any day'].every((w) => x.t.includes(w))), 'Когда выйдет серия про котёнка в «Городе света» и можно ли пройти её ещё раз? From Friday 8 January: Street on the map, Meet the caravan; it stays open and can be played again');
ok(NEWS.some((x) => x.who === 'closed' && ['«Город света»', 'speaks English', 'follows the language of the app', 'the same in both languages'].every((w) => x.t.includes(w))), 'Есть ли «Город света» на английском? Yes, it follows the language of the app; the city and the coins stay');
ok(NEWS.some((x) => !x.who && ['«Сира»', '«Путь»', '1–15 and 18–23'].every((w) => x.t.includes(w))) && svcGuide('sira').includes('1–15 and 18–23'), 'Какие серии «Сиры» уже открыты? 1–15 and 18–23');

ok(/type @/.test(APP_GUIDE) && NEWS.some((x) => !x.who && /type @/.test(x.t)), 'Как обратиться к одному человеку в круге? Type @ and tap the person');
ok(/number on «Посты»/i.test(readFileSync(new URL('../api/_svcguide.js', import.meta.url), 'utf8')) && NEWS.some((x) => !x.who && ['«Посты»', '«Комментарии»'].every((w) => x.t.includes(w))), 'Что за цифра на «Постах» в круге? New posts and new comments');
ok(/«Поделиться»[^\n]*«В Living Muslim»/.test(SUGGEST) && NEWS.some((x) => !x.who && ['«В Living Muslim»', '«Отправить»', '«Все»'].every((w) => x.t.includes(w))), 'Как отправить сервис в свой круг или в личку? «Поделиться» → «В Living Muslim»');

ok(/last step, the nick: «Взять ник» or «Позже»/.test(APP_GUIDE) && NEWS.some((x) => !x.who && ['«Позже»', '[[open:nick]]'].every((w) => x.t.includes(w))), 'В начале я нажал «Позже», где теперь взять ник? The assistant offers it by a button');
ok(/25 minutes after Fajr and Asr/.test(APP_GUIDE) && /hold the icon/.test(APP_GUIDE) && NEWS.some((x) => !x.who && ['«Включить уведомления»', '«Не сейчас»', '«Азкары»', 'after the first marked prayer'].every((w) => x.t.includes(w))), 'Как включить уведомления и напоминание об азкарах? The screen at the first opening, «Уведомления» → «Азкары», and what to do after a refusal');

ok(/look for the tile «Детские игры»: it is there = open/.test(CLOSED) && /You do not see the invitation/.test(CLOSED), 'Как узнать, открыт ли мне доступ к игре «Детские игры»? Look for the tile in Сервисы');

// news
const day = (d) => Date.parse(`${NEWS[0].at}T12:00:00Z`) + d * 86400000;
ok(whatsNew(day(0)).includes(NEWS.find((x) => !x.who).t), 'a fresh change is in the prompt at once');
ok(!NEWS.filter((x) => x.who === 'closed').some((x) => whatsNew(day(0)).includes(x.t)), 'what is closed is not told as news');
ok(NEWS.filter((x) => x.who === 'closed').every((x) => CLOSED.includes(names(x.t)[0])), 'what is closed is named in CLOSED');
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
