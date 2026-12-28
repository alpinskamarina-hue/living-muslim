// «Что нового» for Марьям and Юсуф (27.12.2026, Ильгиз: «после того, как это сделано, автоматически информация должна
// уходить Марьям и Юсуфу»). The knowledge goes out in the same deployment as the feature, so they know it from the first minute.
//
// Every change that people can see adds ONE line here, on top, in the same pull request, and corrects the place where the
// screen is described: api/_appguide.js (the whole app) and api/_svcguide.js (one section in depth). The guides stay for good;
// a line here is spoken about for WHATS_NEW_DAYS and then drops out of the prompt by itself (old lines may be deleted).
// scripts/check-guide.mjs stops the build when it is forgotten and when a «button» named here does not exist in the app.
//
// {at: 'YYYY-MM-DD', t: what it is and the exact taps, plain English with the Russian screen names in «»,
//  who?: 'sisters' (only for sisters) | 'closed' (only invited people see it: never offered)}

export const WHATS_NEW_DAYS = 21;
const MAX = 30;

export const NEWS = [
  { at: '2026-12-28', t: 'A service can be sent straight into a circle or a personal chat, not only to WhatsApp and Telegram. Сервисы → open a service (or its page) → «Поделиться» or «Другу» → under «В Living Muslim» tap a circle or a person (up to 5 at once; «Все» opens the whole list with a search) → add words if they wish → «Отправить». In the chat it is a card with a button that opens the service. The same for an ayah, a dua, a course, a test and an answer of the halal scanner. A link to a service pasted into a chat becomes such a card too.' },
  { at: '2026-12-28', t: 'A new person chooses a nick already at the first meeting with you: after the account («Продолжить с Google», «По почте» or «Пока без аккаунта») comes the last step with free nicks made of their name, or an empty field; «Взять ник» or «Позже», it is never obligatory. When it is taken, «Отправить другу» sends the nick to a friend. Whoever tapped «Позже» can take one any time: offer [[open:nick]].' },
  { at: '2026-12-28', t: '«Сервисы» stand on five shelves now: «Намаз и Коран», «Рамадан, умра и садака», «Учёба», «Семья и дом», «Здоровье и привычки»; «Все» beside the name opens the whole shelf. And every service takes ratings and reviews, as in the App Store: Сервисы → tap an icon → «★ Написать отзыв» → stars, a text if they wish → «Отправить». The text is shown with the nick after a short check; without a nick «Оставить только звёзды» works. The team answers under reviews.' },
  { at: '2026-12-28', who: 'closed', t: 'In «Город света» a new quarter behind the palms has opened, its first place is the bakery. The way: Сервисы → «Детские игры» → «Открыть» → «Играть», on the map of the city the button Behind the palms (it appears when the mosque, the garden, the bridge and the market are built), then Build the bakery. The child bakes three breads (they cannot be spoiled), cuts them for two, three and four guests, puts an equal piece on every plate and at the end shares their own half with one more guest: a half, a third and a quarter are seen with the eyes. 10 play coins for the bakery; after that it also gives tasks of the day. A library, an observatory and a pier will come later, without a date.' },
  { at: '2026-12-28', t: 'About the talks with you (Юсуф and Марьям): the conversation is still not stored on the server. New: the team sees how many people asked, the topics and where an answer was bad; a question about the app that you did not know may be kept retold in one line without a name, a personal talk is only counted. Written in full on living-muslim.app/privacy, part 5.' },
  { at: '2026-12-28', t: 'The code from the letter is harder to lose. When signing in by email a slip in the address (gmail.con, hotmil.com) is noticed before sending: «Да, исправить» or «Оставить мой». After sending the screen says «Почта приняла письмо» (then the letter is there: look for Living Muslim, also in Spam) or «Письмо не дошло» with the reason: no such address or a full mailbox; correct it and tap «Отправить на исправленный адрес», or «Продолжить с Google». A new code can be asked for after a minute, only the latest one works.' },
  { at: '2026-12-28', t: 'New comments under the posts of a circle are seen at once: a number on «Посты» in the circle, «+2» beside «Комментарии» under the post, and a red mark on the circle in Круг → «Чаты». A tap on «Посты» leads to that post; the number goes out when its «Комментарии» are opened.' },
  { at: '2026-12-28', t: 'The phone and the laptop work at the same time as one account: open living-muslim.app/app/ on the laptop, «Уже есть аккаунт? Войти», the same email or Google. A circle made, joined, renamed or left on one device changes on the other by itself; the conversation with the assistant and the Mentor, chat font and background, plans and marks are the same everywhere; the newcomer steps are not shown again. «Мой цикл», files of books and umrah documents stay on their own device.' },
  { at: '2026-12-28', t: 'Putting the app on the phone is easier: «Поставить на телефон» on the front page of the site and «Поставить» in the app show the steps with pictures for this very phone (iPhone, iPad, each version of Safari). In the browser of Instagram, Facebook, Threads or TikTok a strip offers «Открыть в Safari» (Android: «Открыть в браузере»), the steps open there by themselves.' },
  { at: '2026-12-28', who: 'closed', t: '«Детские игры», the game «Город света»: golden coins and a money jar. 3 coins for each daily task, 10 at once for the finished city; the coin chip is at the top of the city map. Coins buy decorations for the city (flowers 6, doves 9, a carpet at the mosque 12, a fountain 30) or go into the sadaqa box (water for a traveller 3, a tree 6, a meal for a family 9, or one coin), and everything appears in the city. Play coins only: they cannot be bought or cashed out, there are no random prizes, and no coins are given for prayer.' },
  { at: '2026-12-28', who: 'closed', t: '«Детские игры», the game «Город света»: a new short task every day once the whole city is lit (a new garden, a new arch of the bridge, new purchases or a new pattern, about 3 minutes). For each one a lantern lights up on the embankment; a missed day puts nothing out. Сервисы → «Детские игры» → «Открыть» → «Играть».' },
  { at: '2026-12-28', t: 'Meetings with a camera and a shared screen, like Zoom, in closed circles, up to 6 people, not recorded. Off until the owner of the circle switches it on: circle → ⋮ «Данные круга» → «Созвоны» → «Камера и показ экрана», or when making a circle: «Дополнительно» → «Камера и показ экрана». Then the header of the circle has a camera instead of the phone → «Начать созвон»; inside: «Микрофон», «Камера», «Экран», «Чат», «Выйти». A screen is shown from a computer or an iPhone with iOS 27; from Android one can only watch.' },
  { at: '2026-12-28', t: 'In a circle one can call a person by nick, as in WhatsApp: type @ in the message, a list of the people of the circle opens, tap one. The nick is marked in the message, that person\'s notification says they were called, and an @ stands beside the circle in Круг → «Чаты».' },
  { at: '2026-12-28', t: 'Google can be added to an account made by email, also with another address, so both open one account: Профиль → «Аккаунт и вход» → Google → «Привязать» → «Выбрать аккаунт Google»; «Отвязать» in the same place. «Этот Google уже занят» means that Google already has a separate account here and cannot be linked.' },
  { at: '2026-12-28', t: 'Came back by an old link and the app is empty? Each browser keeps its own sign-in (Telegram, Safari and Chrome are different ones), the account is safe. On the first screen «Уже есть аккаунт? Войти», or Профиль → «Аккаунт и вход» → the same email and a code. Inside Telegram a strip on top offers «Открыть в Safari» (Android: «Открыть в браузере»).' },
  { at: '2026-12-28', t: 'One person, one account. Signed in with Google or another email and the circles, nick and invitations are gone? This is a new second account, the first one is safe. Right after signing in: «Уже заходил сюда раньше?» → «Войти в прежний аккаунт» → the earlier email and a code, or «Другой аккаунт Google». Later: Профиль → «Аккаунт и вход» → «Выйти» and sign in the earlier way.' },
  { at: '2026-12-28', t: 'A picture for a circle: Круг → «Чаты» → «＋» → «Новый круг» offers three pictures that fit the name, «Ещё картинки» opens the whole collection, «Своё фото» takes one from the phone. For a circle that exists: ⋮ «Данные круга» → tap the round picture → «Выбрать картинку», «Своё фото» or «Нарисовать под название» (only the owner).' },
  { at: '2026-12-28', who: 'closed', t: '«Сира»: three new episodes, 4 «Сирота», 5 «Юность и торговля», 6 «Хадиджа и Чёрный камень»: the whole part «До откровения» is ready. Сервисы → «Сира» → «Путь» → tap the episode. Open now: 1–6 and 18–23.' },
  { at: '2026-12-28', who: 'closed', t: '«Сира»: the story now starts from the beginning: episodes 1 «Аравия до ислама», 2 «Год Слона и рождение», 3 «Детство в пустыне». Сервисы → «Сира» → «Начать путь», or «Путь» → tap the episode. ' },
  { at: '2026-12-28', who: 'closed', t: '«Сира»: three new episodes about Medina, 21 «Город выходит встречать», 22 «Мечеть и братство», 23 «Договор города». Сервисы → «Сира» → «Путь» → tap the episode.' },
  { at: '2026-12-28', t: 'Answers under posts, news and articles in Круг → «Лента» stand in one row: «Нравится», two words that fit the post and «Другие» with all eight; the number is beside each one, one\'s own answer is marked.' },
  { at: '2026-12-28', t: 'Халяль-сканер: the scanner itself can be sent to friends (WhatsApp, Telegram or a link). On the page living-muslim.app/halal tap «Поделиться сканером с друзьями».' },
  { at: '2026-12-27', t: 'Places in chats are shown on Google Maps, «Маршрут» opens the way there: in a chat «＋» → «Место».' },
  { at: '2026-12-27', t: 'Font and text size of chats: six fonts and a slider. Personal chat ⋯ → «Вид», circle ⋮ → «Вид», tab «Шрифт».' },
  { at: '2026-12-27', t: 'Eight Islamic backgrounds for chats, personal and circles: ⋯ or ⋮ → «Вид» → «Фон».' },
  { at: '2026-12-27', t: '«С возвращением»: after 3 or more missed days the app greets once with «Рады тебе снова» and offers «Начать с одного»: one habit stays, the others rest. They come back one by one, or at once: Профиль → «Привычки» → «На паузе после перерыва» → «Вернуть».' },
  { at: '2026-12-27', t: 'Книги: a new «Полка» with covers, one search over the library, my books and the text inside them, and the filter by «Кому» and «О чём».' },
  { at: '2026-12-27', t: 'Профиль is rebuilt into clear blocks: «Моё», «Аккаунт и вход», «Приватность», «Настройки», «Помощь». Name, photo and nick: «✎ Изменить».' },
  { at: '2026-12-27', t: 'Circles: a new one is made on one screen, invitations show «Кого ждём», one can leave, hand over or delete a circle and bring it back for 7 days.' },
  { at: '2026-12-27', t: 'Everyone who has a nick can write to everyone, no common circle needed.' },
  { at: '2026-12-27', who: 'sisters', t: 'A sister decides whether brothers may write to her: Профиль → «Приватность» → switch OFF «Братья могут мне писать» and only sisters write.' },
  { at: '2026-12-27', t: 'Personal chats: everything sent is in one place, ⋯ → «Медиа и файлы» (photos, links, files, with search).' },
  { at: '2026-12-27', t: 'Messages can be forwarded to other chats and circles: long press → «Переслать» or «Выбрать несколько».' },
  { at: '2026-12-27', t: 'A tap on the quote in a reply goes to the original message; chats show «печатает…» and «записывает голосовое…».' },
  { at: '2026-12-27', who: 'closed', t: '«Сира»: the path of the Prophet ﷺ on a living map.' },
  { at: '2026-12-27', who: 'closed', t: '«Детские игры»: the game «Город света» for ages 6–9.' },
  { at: '2026-12-26', t: 'Никах → «Анкеты»: all filters are open to everyone, and a country can be chosen.' },
  { at: '2026-12-26', t: '«Мои часы» in Профиль: 3 hours of any premium service for each first step; everything is free now, so they wait and do not burn.' },
  { at: '2026-12-26', t: 'Круг → «Лента»: sharing with the whole world («Всему миру»), own articles, automatic translation, eight Islamic answers under posts.' },
  { at: '2026-12-25', t: 'The common story: a story can be shown to everyone in Living Muslim, a sister\'s only to sisters.' },
  { at: '2026-12-25', t: 'Reminders come to the phone, Telegram or by e-mail, and one chooses how often: Профиль → «Настройки» → «Уведомления».' },
  { at: '2026-12-24', t: 'Voice calls in personal chats, talks of up to 6 people in a circle, and the history in Круг → «Звонки».' },
  { at: '2026-12-24', t: 'Voice messages up to 20 minutes, videos from the gallery up to a minute, pinned messages.' },
  { at: '2026-12-24', t: 'Сервисы → «Дуа»: about 90 duas for every occasion. Sunrise («Восход (шурук)») stands in the prayer times.' },
];

/** The block of the prompt: the fresh lines, without the closed ones (they are in CLOSED of api/_appguide.js). */
export function whatsNew(now = Date.now()) {
  const from = new Date(now - WHATS_NEW_DAYS * 86400000).toISOString().slice(0, 10);
  const l = NEWS.filter((n) => n.at >= from && n.who !== 'closed').slice(0, MAX);
  if (!l.length) return '';
  return `<whats_new>
The latest changes in Living Muslim, newest first. You already know them: for «что нового?» name the 2 or 3 that fit this person best, with the exact taps. Do not announce news when nobody asked, unless one line solves what they are asking about. If the person remembers an older way («раньше было…»), say where it is now.
${l.map((n) => `- ${n.at}${n.who === 'sisters' ? ' (only for sisters: do not tell brothers)' : ''}: ${n.t}`).join('\n')}
</whats_new>`;
}
