// «Стратегия» (28.12.2026, mockup /mnt/project-files/ai-strategy approved by Ильгиз «Утверждаю»): the plan that makes ChatGPT,
// Claude and Gemini notice Living Muslim, as a section of the «Штаб». The plan itself (52 points, 6 directions, 5 stages, targets)
// is here; his marks (done, moved date, note, given to whom) live in lm_strategy (supabase/strategy.sql), one row per point.
// «Начать» (28.12, Ильгиз: «если я что-то выбрал, оно должно сразу превратиться в задание и уходить моим помощникам») makes a
// normal team task for everybody in the point (stParts → src/rashid.ts rsTasksStart, from 'strategy'); the point follows them.
import { accessToken } from './auth';
import { rashidLoad, rsTasksPatch, type RashidState, type RsPart, type RsTask, type RsTo } from './rashid';
import { tkWhere } from './teamTasks';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
/** The whole text of the strategy: facts, sources, what we do not do. */
export const ST_DOC = 'https://claude.ai/artifact/VTgXBATEhZTwEfiFL2Gzha';

export type StWho = 'claude' | 'ilgiz' | 'karina' | RsTo;
export const ST_WHO: Partial<Record<StWho, string>> = { claude: 'Claude', ilgiz: 'Ты', karina: 'Карина', rashid: 'Рашид', katiba: 'Катиба', khabar: 'Хабар', safir: 'Сафир', bashir: 'Башир', hakim: 'Хаким' };

export interface StItem {
  id: string; t: string; why: string; ready: string; who: StWho[]; stage: 1 | 2 | 3 | 4 | 5;
  /** Until this day; `when` says it in words when there is no exact day. Neither = waits for something. */
  due?: string; when?: string;
  /** What Ильгиз himself gives. */
  me?: { t: string; min: number; due?: string; /** the button: he says it is already done, it starts nothing */ ok: string;
    /** first the others prepare it, then it is his turn */ prep?: true; /** his part is the last step: with it the point is done */ end?: true; /** his part is an answer: it goes into «Заметку» */ say?: true };
  /** Points that must be ready before this one. */
  after?: string[];
  /** A ready text he can take or change. */
  draft?: string;
  /** The material of the assistant must get onto the site: his answer goes on to Claude by itself. */
  site?: true;
  /** Done before the section appeared. */
  done?: string;
}
export interface StDir { n: number; t: string; s: string; why: string; items: StItem[] }
export interface StStage { n: 1 | 2 | 3 | 4 | 5; t: string; till: string; s: string }

export const ST_STAGES: StStage[] = [
  { n: 1, t: 'Порядок', till: '2027-01-10', s: 'Одно описание, профили автора, ровная проверка ответов' },
  { n: 2, t: 'К Рамадану', till: '2027-02-08', s: 'Living Muslim внутри ChatGPT и Claude, умра, азкары, закят, ролики' },
  { n: 3, t: 'Рамадан, быть полезными', till: '2027-03-09', s: 'Большое новое не запускаем, обновляем ответы о Рамадане. Даты по расчёту, зависят от луны' },
  { n: 4, t: 'Выводы', till: '2027-03-31', s: 'Большой разбор чисел, сравнение, вторая версия' },
  { n: 5, t: 'Упоминания', till: '2027-06-30', s: 'Магазины приложений, письма, каталоги. Начнём раньше, если компания откроется раньше' },
];

const AFTER = 'после открытия компании';
export const ST_DIRS: StDir[] = [
  { n: 1, t: 'Внутри ChatGPT и Claude', s: 'Внутри ИИ', why: 'Самый прямой путь: помощник не просто упоминает нас, а берёт у нас время намаза или расписание Рамадана и показывает источник. Первая версия отдаёт только открытые данные, личных данных людей в ней нет.', items: [
    { id: '1.1', t: 'Показать, что умеет первая версия', why: 'Время намаза, кибла, расписание Рамадана 2027 по городу, утренние и вечерние азкары, закят.', ready: 'Ты увидел примеры вопросов и ответов и сказал «да».', who: ['claude'], due: '2027-01-05', stage: 2 },
    { id: '1.2', after: ['1.1'], t: 'Собрать сервер на тестовой ссылке', why: 'Один сервер подойдёт и ChatGPT, и Claude. Каждый ответ со ссылкой на нужную страницу сайта.', ready: 'Сервер отвечает на тестовой ссылке.', who: ['claude'], due: '2027-01-12', stage: 2 },
    { id: '1.3', after: ['1.2'], t: 'Проверить на 30 вопросах', why: 'По-русски и по-английски, времена намаза сверить с сайтом.', ready: 'Все 30 ответов верные, времена совпали с сайтом.', who: ['claude', 'rashid'], due: '2027-01-15', stage: 2 },
    { id: '1.4', after: ['1.2'], t: 'Страница «Living Muslim в ChatGPT и Claude»', why: 'Человек должен понять, как подключить, что это умеет и какие данные видит.', ready: 'Страница на сайте на двух языках.', who: ['claude'], due: '2027-01-18', stage: 2 },
    { id: '1.5', t: 'Решить, на кого оформляем публикацию', why: 'Каталоги спрашивают, кто издатель: человек или компания. ChatGPT проверяет личность или компанию.', ready: 'Ты выбрал: на себя или на компанию.', who: ['ilgiz'], due: '2027-01-15', stage: 2, me: { t: 'Решить, на кого оформляем публикацию', min: 2, ok: 'Я решил', say: true } },
    { id: '1.6', after: ['1.2', '1.3', '1.4', '1.5'], t: 'Подать в каталог Claude', why: 'В каталоге нас увидят люди, которые ищут инструменты. Нужен платный тариф Claude.', ready: 'Заявка отправлена.', who: ['claude', 'ilgiz'], due: '2027-01-25', stage: 2, me: { t: 'Отправить заявку в каталог Claude, Claude всё подготовит', min: 5, ok: 'Я отправил заявку', prep: true, end: true } },
    { id: '1.7', after: ['1.2', '1.3', '1.4', '1.5'], t: 'Подать в каталог плагинов ChatGPT', why: 'Срок их проверки заранее неизвестен, часть плагинов может быть недоступна в Европе. Поэтому на один ChatGPT не рассчитываем.', ready: 'Заявка отправлена.', who: ['claude', 'ilgiz'], due: '2027-01-25', stage: 2, me: { t: 'Отправить заявку в каталог ChatGPT, Claude всё подготовит', min: 10, ok: 'Я отправил заявку', prep: true, end: true } },
    { id: '1.8', after: ['1.2'], t: 'Вторая версия: халяль по штрихкоду и мечети рядом', why: 'Добавляем то, чего нет у похожих инструментов.', ready: 'Обе функции отвечают внутри ChatGPT и Claude.', who: ['claude'], due: '2027-03-31', when: 'март', stage: 4 },
  ] },
  { n: 2, t: 'Содержание, которого нет у других', s: 'Содержание', why: 'Общую статью помощник напишет сам. Ему нужны личный опыт, свои цифры и точный ответ. По каждой теме одна сильная страница на двух языках, а не десять похожих.', items: [
    { id: '2.1', site: true, t: 'Чек-лист первой умры с твоим опытом', why: 'У помощников нет явного лидера на этот вопрос, а личного опыта у них нет вообще.', ready: 'Страница с твоими словами вышла на двух языках.', who: ['katiba', 'ilgiz'], due: '2027-01-15', stage: 2, me: { t: 'Наговорить опыт первой умры', min: 10, ok: 'Я рассказал', say: true } },
    { id: '2.2', site: true, t: 'Азкары: как встроить в день', why: 'Свободная тема: списков азкаров много, а как не забывать их, почти никто не пишет.', ready: 'Страница об утренних и вечерних азкарах вышла на двух языках.', who: ['katiba'], due: '2027-01-22', stage: 2 },
    { id: '2.3', site: true, t: 'Калькулятор закята: пример и нисаб с датой', why: 'Помощнику нужен проверяемый пример расчёта и дата, на которую взят нисаб.', ready: 'На странице закята есть пример и нисаб с датой.', who: ['katiba'], due: '2027-01-31', stage: 2 },
    { id: '2.4', site: true, t: 'Проверка халяль по штрихкоду', why: 'Честно рассказать, что сканер видит и чего не видит.', ready: 'Страница вышла на двух языках.', who: ['katiba'], due: '2027-02-28', when: 'февраль', stage: 3 },
    { id: '2.5', site: true, t: 'Трекер привычек для мусульманина', why: 'Чем он отличается от обычного трекера. Явного лидера у помощников нет.', ready: 'Страница вышла на двух языках.', who: ['katiba'], due: '2027-02-28', when: 'февраль', stage: 3 },
    { id: '2.6', site: true, t: 'Усилить «Как читать намаз»', why: 'Google прочитал статью, но в поиск не взял. Нужен ответ в первых двух предложениях и твой личный опыт.', ready: 'Статья обновлена на сайте, и Рашид увидел её в поиске Google.', who: ['katiba', 'rashid'], due: '2027-01-10', stage: 1 },
    { id: '2.7', site: true, t: 'Усилить статью о Рамадане 2027', why: 'У неё 15 показов в Google на местах 3–10, но ни одного клика. Статья и страницы городов должны ссылаться друг на друга.', ready: 'Статья обновлена, ссылки стоят в обе стороны.', who: ['rashid'], due: '2027-01-10', stage: 1 },
    { id: '2.8', t: 'Новость о начале Рамадана 2027', why: 'Прямой ответ с датой в первом абзаце: такой абзац помощники и цитируют.', ready: 'Новость вышла на двух языках.', who: ['khabar'], due: '2027-01-25', stage: 2 },
    { id: '2.9', site: true, t: 'Никах: ответы на 5 частых вопросов', why: 'Люди уже приходят из ChatGPT на Никах. Без споров о мазхабах.', ready: 'Пять ответов стоят на странице Никаха.', who: ['katiba', 'karina'], due: '2027-02-28', when: 'февраль', stage: 3 },
    { id: '2.10', t: 'Длина поста по городам Европы', why: 'Одна таблица на Рамадан 2027 из наших расчётов. На свои данные ссылаются.', ready: 'Таблица на сайте.', who: ['claude'], due: '2027-01-20', stage: 2 },
    { id: '2.11', t: 'Какие привычки люди держат дольше всего', why: 'Только общие цифры без имён, когда наберётся достаточно людей.', ready: 'Отчёт с цифрами вышел на сайте.', who: ['claude'], due: '2027-05-31', when: 'май', stage: 5 },
    { id: '2.12', t: 'Одно требование ко всем статьям', why: 'Ответ в первых двух предложениях, «Мнение автора», источники и дата обновления.', ready: 'Правило записано у Катибы и у Рашида.', who: ['claude'], due: '2027-01-05', stage: 1 },
  ] },
  { n: 3, t: 'Нас упоминают другие', s: 'Упоминания', why: 'Google видит две внешние ссылки на весь сайт. Пока это так, на вопрос «какое приложение выбрать» помощники будут называть других. Все аккаунты заводим на hello@living-muslim.app.', items: [
    { id: '3.1', t: 'YouTube: 6 коротких роликов', why: 'Понятный вопрос в названии и ссылка в описании.', ready: 'Шесть роликов вышли.', who: ['safir', 'ilgiz'], due: '2027-02-08', stage: 2, me: { t: 'Записать 6 коротких роликов, Сафир подготовит тексты', min: 60, ok: 'Я записал ролики', prep: true } },
    { id: '3.2', t: 'Reddit: 3 недели просто полезно отвечать', why: 'Помощники часто берут ответы из Reddit. Сначала помогаем людям, без ссылок на себя.', ready: 'Аккаунту три недели, есть полезные ответы.', who: ['bashir', 'ilgiz'], due: '2027-01-26', when: 'с 5 января', stage: 2, me: { t: 'Публиковать ответы в Reddit, Башир их подготовит', min: 5, due: '2027-01-05', ok: 'Я публикую ответы', prep: true } },
    { id: '3.3', after: ['3.2'], t: 'Reddit: честный рассказ основателя', why: '«Я сделал приложение, вот что получилось». Только там, где правила раздела это разрешают, и сразу пишем, что мы авторы.', ready: 'Рассказ опубликован.', who: ['ilgiz', 'bashir'], due: '2027-02-28', when: 'февраль', stage: 3, me: { t: 'Опубликовать рассказ основателя в Reddit', min: 15, ok: 'Я опубликовал рассказ', prep: true, end: true } },
    { id: '3.4', t: 'Threads и Telegram: раз в неделю одна цифра', why: 'Цифра или таблица из наших данных со ссылкой.', ready: 'Четыре недели подряд пост вышел.', who: ['safir'], due: '2027-02-02', when: 'с 5 января', stage: 2 },
    { id: '3.5', t: '10 честных отзывов', why: 'Попросить настоящих пользователей написать там, где они сами бывают. Отзывы не покупаем.', ready: 'Десять человек написали отзыв.', who: ['ilgiz', 'karina'], due: '2027-02-28', when: 'февраль', stage: 3, me: { t: 'Попросить знакомых пользователей об отзыве', min: 15, ok: 'Я попросил' } },
    { id: '3.6', t: 'Google Play', why: 'Нас нет ни в одном магазине, поэтому нас нет и в подборках «лучшие приложения».', ready: 'Приложение можно скачать в Google Play.', who: ['claude', 'ilgiz'], when: AFTER, stage: 5 },
    { id: '3.7', t: 'RuStore', why: 'На вопросы о приложениях помощники чаще всего берут RuStore. Сначала проверить, пустят ли компанию из ЕС.', ready: 'Известно, пустят ли нас, и заявка подана.', who: ['claude'], when: AFTER, stage: 5 },
    { id: '3.8', t: 'App Store: решить отдельно', why: 'Требования строже, чем у Google.', ready: 'Ты решил, идём туда или нет.', who: ['claude'], due: '2027-04-30', when: 'апрель', stage: 5 },
    { id: '3.9', t: '10 писем в СМИ и мечети', why: 'Письма готовы и ждут компании.', ready: 'Все десять писем отправлены.', who: ['ilgiz'], when: AFTER, stage: 5 },
    { id: '3.10', t: 'Каталоги и подборки: 20–30 мест', why: 'По списку Рашида, по 3 в неделю.', ready: 'Мы стоим в двадцати местах.', who: ['rashid', 'claude'], when: AFTER, stage: 5 },
    { id: '3.11', t: 'Написать авторам готовых подборок', why: 'Попросить авторов «приложений для мусульман» посмотреть нас.', ready: 'Письма готовы и отправлены с твоего согласия.', who: ['bashir'], due: '2027-04-30', when: 'апрель', stage: 5 },
  ] },
  { n: 4, t: 'Техника и индекс', s: 'Техника', why: 'Основа уже стоит, поэтому здесь немного работы: не сломать доступ роботам и подтянуть Bing. Страницы городов не открываем и не закрываем.', items: [
    { id: '4.1', t: 'Роботам ИИ открыт весь сайт', why: 'В robots.txt закрыты только служебные папки.', ready: 'Проверено.', who: ['claude'], stage: 1, done: '2026-12-28' },
    { id: '4.2', t: 'Настройка Google для ответов ИИ включена', why: '«Search generative AI» в Search Console.', ready: 'Проверено.', who: ['claude'], stage: 1, done: '2026-12-28' },
    { id: '4.3', t: 'Роботы получают страницы без отказа', why: 'OpenAI, Claude и Perplexity: за неделю ни одного отказа.', ready: 'Проверено.', who: ['claude'], stage: 1, done: '2026-12-28' },
    { id: '4.4', t: 'Правило: роботов ИИ пропускаем', why: 'Если включим проверку на роботов, помощники ИИ должны проходить без неё.', ready: 'Правило записано там, где включается защита.', who: ['claude'], due: '2027-01-05', stage: 1 },
    { id: '4.5', t: 'Каждую неделю смотреть, заходят ли роботы ИИ', why: 'Если заходов стало вдвое меньше, узнать об этом сразу.', ready: 'Хаким предупреждает сам.', who: ['hakim'], due: '2027-01-15', stage: 2 },
    { id: '4.6', t: 'Понять, почему Bing берёт мало страниц', why: 'Bing знает наши адреса, но в индексе только 5–6 страниц, а через него ищет Copilot. Сначала причина. Отправку по 100 адресов в день не останавливаем.', ready: 'Причина известна, рост индекса сверен 15 января.', who: ['rashid'], due: '2027-01-15', stage: 2 },
    { id: '4.7', t: '6 статей и 5 новостей, которых нет в Google', why: 'Начать с четырёх, которые Google прочитал и не взял: халяль по штрихкоду, суры наизусть, мечети в Нидерландах, «Как читать намаз». Добавить короткий ответ, вопросы и 2–3 внутренние ссылки. Страницы не закрывать.', ready: 'По каждой известна причина, исправленные отправлены в Google.', who: ['rashid'], due: '2027-01-20', stage: 2 },
    { id: '4.8', t: 'Ответ виден без JavaScript', why: 'Многие роботы читают только готовый текст страницы.', ready: 'Главные страницы проверены.', who: ['claude'], due: '2027-01-10', stage: 1 },
    { id: '4.9', t: 'Проверить падение показов после 13 декабря', why: 'Показы в Google упали почти до нуля. Смотрим, возвращаются ли.', ready: 'Есть вывод с цифрами.', who: ['rashid'], due: '2027-01-07', stage: 1 },
  ] },
  { n: 5, t: 'Понятный бренд и автор', s: 'Бренд', why: 'Помощник должен одинаково понимать, что такое Living Muslim, где бы он о нас ни прочитал. Слова «living Muslim» обычные, поэтому рядом всегда должно стоять, что это приложение.', items: [
    { id: '5.1', t: 'Утвердить описание в 25 слов', why: 'Одно и то же описание везде, на русском и английском.', ready: 'Ты утвердил оба текста.', who: ['ilgiz'], due: '2027-01-05', stage: 1, me: { t: 'Утвердить описание в 25 слов', min: 2, ok: 'Утверждаю' },
      draft: 'Living Muslim: бесплатное приложение для мусульман на русском и английском. Время намаза, кибла, Коран, азкары, привычки, Рамадан, умра, круги с друзьями и знакомства для никаха.\n\nLiving Muslim is a free app for Muslims in English and Russian: prayer times, qibla, Quran, adhkar, habits, Ramadan, Umrah, circles with friends and meeting for marriage.' },
    { id: '5.2', after: ['5.1'], t: 'Поставить описание во все соцсети', why: 'YouTube, Telegram, Instagram, Facebook, Threads и Product Hunt.', ready: 'Описание одинаковое везде.', who: ['claude', 'safir'], due: '2027-01-12', stage: 2 },
    { id: '5.3', t: 'Связать страницу автора с профилями', why: 'Сейчас список твоих профилей на сайте пустой, и помощник не понимает, что это один человек.', ready: 'Ссылки стоят на странице автора.', who: ['claude', 'ilgiz'], due: '2027-01-10', stage: 1, me: { t: 'Прислать ссылки на свои профили', min: 3, ok: 'Я прислал ссылки', say: true } },
    { id: '5.4', t: 'Страница «О Living Muslim»', why: 'Кто делает, зачем, на каких языках, что бесплатно, как связаться.', ready: 'Страница на сайте на двух языках.', who: ['claude'], due: '2027-01-20', stage: 2 },
    { id: '5.5', site: true, t: 'Честное сравнение с Muslim Pro, Athan и Umma', why: 'В чём они сильнее и в чём мы.', ready: 'Страница вышла, факты проверены.', who: ['katiba'], due: '2027-03-31', when: 'март', stage: 4 },
    { id: '5.6', t: 'Проверить биографию автора', why: 'Название МАИБ должно быть одинаковым и верным.', ready: 'Ты сказал, какое название верное.', who: ['ilgiz'], due: '2027-01-10', stage: 1, me: { t: 'Сказать, какое название МАИБ верное', min: 1, ok: 'Я ответил', say: true } },
  ] },
  { n: 6, t: 'Измерение', s: 'Измерение', why: 'Без ровной проверки мы не узнаем, что сработало. Сейчас на полный круг вопросов не хватает дневного бюджета Рашида.', items: [
    { id: '6.1', t: '15 главных вопросов в неделю', why: 'Полный круг раз в месяц, так проверка укладывается в бюджет. Список не меняем: время намаза Амстердам, кибла онлайн, утренние азкары, Рамадан 2027, приложение для намаза на русском, калькулятор закята, халяль сканер, prayer times Amsterdam, qibla finder online, Muslim habit tracker, halal scanner app, как читать намаз, как проверить халяль по штрихкоду, когда Рамадан 2027, приложение для никаха.', ready: 'Рашид задал все 15 вопросов за одну неделю.', who: ['rashid'], due: '2027-01-05', stage: 1 },
    { id: '6.2', t: 'Сохранять полный текст ответа', why: 'Чтобы видеть, что именно о нас сказали.', ready: 'Ответ можно открыть целиком.', who: ['claude'], due: '2027-01-10', stage: 1 },
    { id: '6.3', t: 'Проверить, что нашего названия нет в вопросах', why: 'Иначе помощник повторяет название за нами, и число нечестное.', ready: 'Ни в одном вопросе нет Living Muslim.', who: ['claude'], due: '2027-01-05', stage: 1 },
    { id: '6.4', t: 'Добавить вопросы о Никахе и городах Европы', why: 'Именно на эти страницы люди уже приходят из ChatGPT.', ready: 'Вопросы есть в проверке.', who: ['rashid'], due: '2027-01-05', stage: 1 },
    { id: '6.5', t: 'Пять чисел в разделе «Стратегия»', why: 'Чтобы ты видел их, не спрашивая.', ready: 'Числа наверху раздела.', who: ['claude'], stage: 1, done: '2026-12-28' },
    { id: '6.6', t: 'Раз в месяц разбор', why: 'Что сработало, что убираем: 1 февраля, 1 марта, 1 апреля.', ready: 'Три разбора прошли.', who: ['rashid', 'claude'], due: '2027-04-01', when: '1 февраля, 1 марта, 1 апреля', stage: 4 },
  ] },
];
export const ST_ALL = ST_DIRS.flatMap((d) => d.items);
export const stItem = (id: string) => ST_ALL.find((x) => x.id === id) || null;
export const stDir = (id: string) => ST_DIRS[Number(id.split('.')[0]) - 1];

// ===== his marks =====

/** What changed in one point. Absent = as in the plan. */
export interface StMark { done?: string | null; off?: string; due?: string; to?: RsTo; tk?: string; /** «Начать»: the tasks of everybody in the point (tk is the first of them) */ tks?: string[]; gave?: string; note?: string; me?: string }
/** The month's review: the task of Рашид and his answer (kept here: the team list forgets closed tasks after 30 days). */
export interface StMonth { tk?: string; at: string; ans?: string; keep?: string[] }
/** k: 'i:2.6' a point, 'm:2027-01' a month, 'n:links' a number he enters. */
export type StData = Record<string, unknown>;
const LOCAL = 'lm.strategy';
const local = (): StData => { try { return JSON.parse(localStorage.getItem(LOCAL) || '{}') as StData; } catch { return {}; } };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
const put = (k: string, v: unknown) => rpc<boolean | null>('lm_strategy_set', { p_k: k, p_v: v ?? null });

/** Before strategy.sql is run the marks stay in this browser; afterwards they move to the base by themselves. */
export async function stLoad(): Promise<{ data: StData; here: boolean }> {
  try {
    const d = (await rpc<StData | null>('lm_strategy_get')) ?? {};
    const mine = local();
    const move = Object.keys(mine).filter((k) => !(k in d));
    for (const k of move) { if ((await put(k, mine[k])) !== true) throw new Error('save'); d[k] = mine[k]; }
    if (Object.keys(mine).length) { try { localStorage.removeItem(LOCAL); } catch { /* */ } }
    return { data: d, here: false };
  } catch (e) {
    if (e instanceof Error && e.message === 'nosql') return { data: local(), here: true };
    throw e;
  }
}
export async function stSave(k: string, v: unknown, here: boolean): Promise<void> {
  if (here) { const d = local(); if (v == null) delete d[k]; else d[k] = v; localStorage.setItem(LOCAL, JSON.stringify(d)); return; }
  if ((await put(k, v)) !== true) throw new Error('save');
}
export const stMark = (d: StData, id: string): StMark => (d[`i:${id}`] as StMark | undefined) ?? {};

// ===== where a point is =====

export type StSt = 'done' | 'check' | 'me' | 'work' | 'late' | 'next' | 'off';
export const ST_PILL: Record<StSt, string> = { done: 'Готово', check: 'Проверь', me: 'Ждёт тебя', work: 'В работе', late: 'Срок прошёл', next: 'Впереди', off: 'Убрали' };
export const MAX_WORK = 5;
const DAY = 86400000;
export const stToday = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
export const stDue = (x: StItem, m: StMark) => m.due ?? x.due;
export const stDone = (x: StItem, m: StMark) => (m.done === null ? undefined : m.done ?? x.done);
export const stOpen = (y: RsTask) => y.st !== 'done' && y.st !== 'no';
/** The tasks of a point: the ones «Начать» gave and what came out of them (passed on to Claude, the rest). Hints to neighbours are not the point's work. */
export function stTasks(m: StMark, team: RsTask[]): RsTask[] {
  const ids = new Set(m.tks ?? (m.tk ? [m.tk] : []));
  if (!ids.size) return [];
  const out = team.filter((y) => ids.has(y.id));
  for (let more = true; more;) {
    const next = team.filter((y) => y.parent && ids.has(y.parent) && !ids.has(y.id) && !y.from.endsWith(':note'));
    next.forEach((y) => { ids.add(y.id); out.push(y); });
    more = next.length > 0;
  }
  return out.filter((y) => y.st !== 'no');
}
/** Closed not by words: it is on the site, or the check of the site / Claude confirmed it («ответ есть» only says that a text came). */
const sure = (y: RsTask) => y.pr?.st === 'live' || (y.proof?.st === 'ok' && y.proof.note !== 'ответ есть');
/**
 * The day a point got finished by the work itself (30.12, Ильгиз: «чтобы она автоматически была выполнена»), or undefined:
 * Claude said so (proof.pt), or all its tasks are closed, one of them surely, and nothing is left for Ильгиз.
 * «Вернуть в работу» (done: null) wins: it is not closed over his word.
 */
export function stFinished(x: StItem, m: StMark, team: RsTask[]): string | undefined {
  if (m.off || m.done === null || stDone(x, m)) return undefined;
  const day = (iso?: string) => stToday(iso ? Date.parse(iso) : undefined);
  const said = team.find((y) => y.st === 'done' && y.proof?.pt === x.id && (!m.gave || y.proof.at >= m.gave));
  if (said) return day(said.proof!.at);
  const ys = stTasks(m, team);
  if (!ys.length || ys.some(stOpen) || ys.some((y) => y.proof?.st === 'part' || y.proof?.st === 'fail')) return undefined;
  if (x.me && !(m.me && (x.me.end || !x.me.prep))) return undefined;
  const now = ys.filter((y) => !m.gave || !y.done || y.done >= m.gave); // started again: the old round does not close the new one
  return now.some(sure) || (now.length && m.me && x.me?.end) ? day(now.map((y) => y.done ?? '').sort().pop() || undefined) : undefined;
}
/** The open tasks of a closed point: they have nothing to do any more. Work that waits for «Выложить» stays. */
export function stLeft(x: StItem, m: StMark, team: RsTask[]): RsTask[] {
  const own = team.filter((y) => y.from === 'strategy' && y.t.startsWith(`Стратегия, пункт ${x.id}:`)).map((y) => y.id);
  return stTasks({ tks: [...new Set([...(m.tks ?? (m.tk ? [m.tk] : [])), ...own])] }, team).filter((y) => stOpen(y) && (!y.pr || y.pr.st === 'closed'));
}
export const stClosed = (ys: RsTask[]): Record<string, Partial<RsTask>> => Object.fromEntries(ys.map((y) => [y.id, { st: 'done' as const, done: new Date().toISOString(), by: 'пункт закрыт в «Стратегии»' }]));
/** Work and plan say the same: finished points get their tick, tasks of ticked points close. Runs when the Штаб opens and in «Стратегия». */
export async function stSync(d: StData, team: RsTask[]): Promise<{ marks: StData; closed: number }> {
  const marks: StData = {}, left: RsTask[] = [];
  for (const x of ST_ALL) {
    const m = stMark(d, x.id);
    const day = stFinished(x, m, team);
    if (day) { const v = { ...m, done: day }; if ((await put(`i:${x.id}`, v)) !== true) throw new Error('save'); marks[`i:${x.id}`] = v; }
    if (!m.off && (day || stDone(x, m))) left.push(...stLeft(x, m, team));
  }
  if (left.length) await rsTasksPatch(stClosed(left));
  return { marks, closed: left.length };
}
export async function stSyncAll(): Promise<number> {
  const [s, r] = await Promise.all([rashidLoad(1), stLoad()]);
  return s?.tasks && !r.here ? (await stSync(r.data, s.tasks.list)).closed : 0;
}
/** What is asked of Ильгиз is shown a month ahead, not in December about March. */
export function stAsks(x: StItem, m: StMark, today = stToday(), team: RsTask[] = []): boolean {
  if (!x.me || m.off || stDone(x, m)) return false;
  // his turn comes after the others: nothing is asked before they finished (28.12: «Сделал» looked like «start the work»)
  if (x.me.prep) { const ys = stTasks(m, team); return !m.me && ys.length > 0 && !ys.some(stOpen); }
  if (m.me) return false;
  const due = m.due ?? x.me.due ?? x.due;
  return !!due && Date.parse(due) - Date.parse(today) <= 31 * DAY;
}
export function stState(x: StItem, m: StMark, team: RsTask[], today = stToday()): StSt {
  if (m.off) return 'off';
  if (stDone(x, m)) return 'done';
  const ys = stTasks(m, team);
  const asks = stAsks(x, m, today, team);
  if (ys.length && !ys.some(stOpen)) return asks ? 'me' : 'check'; // everybody finished; whether the point is done, Ильгиз says
  if (ys.some((y) => stOpen(y) && tkWhere(y).tone === 'me')) return 'me';
  if (asks) return 'me';
  if (ys.length) return 'work';
  const due = stDue(x, m);
  return due && due < today ? 'late' : 'next';
}
const RU = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const stDay = RU;
/** «до 10 января», «февраль», «после открытия компании»; a date moved by him wins. */
export const stWhen = (x: StItem, m: StMark) => (m.due ? `до ${RU(m.due)}` : x.when ?? (x.due ? `до ${RU(x.due)}` : ''));
export const stStage = (today = stToday()) => ST_STAGES.find((s) => today <= s.till) ?? ST_STAGES[4];
/** By due date; the ones without a date are last. */
export const stByDue = (d: StData) => (a: StItem, b: StItem) => (stDue(a, stMark(d, a.id)) ?? '9999').localeCompare(stDue(b, stMark(d, b.id)) ?? '9999');

/** What must be ready first and is not. */
export const stBefore = (x: StItem, d: StData) => (x.after ?? []).filter((id) => { const m = stMark(d, id); return !m.off && !stDone(stItem(id)!, m); });
/** Whom to give a point to: the assistants of the point first. Claude's own points go through Хаким (his code tasks reach Claude). */
export function stTeam(x: StItem): RsTo[] {
  const own = x.who.map((w): RsTo | null => (w === 'claude' ? 'hakim' : w === 'ilgiz' || w === 'karina' ? null : w)).filter((w): w is RsTo => !!w);
  return [...new Set<RsTo>([...own, 'katiba', 'rashid', 'hakim', 'safir', 'khabar', 'bashir'])];
}
/** One tap «Начать» = these tasks. Empty: only Ильгиз (or Карина) can do the point. `to` = he chose somebody else himself. */
export function stParts(x: StItem, m: StMark, to?: RsTo): RsPart[] {
  const t = `Стратегия, пункт ${x.id}: ${x.t}`;
  // the note goes first: Рашид reads 1 500 signs of a task, the end may be cut (api/_task_run.js pointLine adds the order)
  const why = [m.note && `Заметка Ильгиза: ${m.note.slice(0, 500)}.`, `Готово, когда: ${x.ready}`, x.after && `Сначала должны быть готовы пункты ${x.after.join(', ')}; чего ещё нет, скажи прямо и подготовь то, что можно заранее.`, x.why, stWhen(x, m) && `Срок: ${stWhen(x, m)}.`].filter(Boolean).join(' ').slice(0, 1000);
  if (to) return [{ to, t, why, ...(x.site && to !== 'hakim' ? { then: 'claude' as const } : {}) }];
  const team = [...new Set(x.who.filter((w): w is RsTo => w !== 'claude' && w !== 'ilgiz' && w !== 'karina'))];
  return [
    ...(x.who.includes('claude') ? [{ to: 'hakim' as const, t, why: `Ильгиз нажал «Начать» в «Стратегии». Сделать и прислать тестовую ссылку; если нужен новый экран, сначала макет; если нужно решение Ильгиза, спросить. ${why}`, code: true }] : []),
    ...team.map((w, i): RsPart => ({ to: w, t, why, ...(x.site && i === 0 ? { then: 'claude' } : {}) })),
  ];
}
/** «Катиба, потом Claude»: who gets it, for the line under the button. */
export function stGoes(x: StItem): string {
  const p = stParts(x, {});
  const names = p.map((y) => (y.code ? 'Claude' : ST_WHO[y.to] ?? y.to)).join(' и ');
  return p.some((y) => y.then) ? `${names}, потом Claude` : names;
}

// ===== five numbers =====

export interface StNum { k: 'named' | 'cited' | 'visits' | 'links' | 'bing'; t: string; v: number | null; sub: string; goal: number; edit?: boolean }
const TO_MARCH = '2027-03-31';
/** Live from what Рашид already keeps; the number of linking sites has no API, Ильгиз or Claude writes it in. */
export function stNums(s: RashidState | null, d: StData, today = stToday()): StNum[] {
  const late = today > TO_MARCH;
  const g = s?.geo?.[0]?.v;
  // an even check = all of 15–20 questions answered; a cut or a full round of 40 is not comparable with the target
  const even = g && g.res.length >= 15 && g.res.length <= 20 ? g : null;
  const month = (s?.geo ?? []).filter((x) => Date.parse(today) - Date.parse(x.v.at) <= 31 * DAY);
  const cited = month.reduce((n, x) => n + x.v.res.reduce((k, q) => k + Object.values(q.by).filter((r) => r.cited).length, 0), 0);
  const refs = s?.geo?.find((x) => x.v.refs)?.v.refs;
  const bing = s?.days?.find((x) => x.v.bing?.index != null)?.v.bing;
  const links = (d['n:links'] as { n: number; at: string } | undefined) ?? { n: 2, at: '2026-12-28' };
  const dm = (iso: string) => RU(iso.slice(0, 10));
  return [
    { k: 'named', t: 'Нас назвали, вопросов из 15', v: even ? even.named : null, sub: even ? `проверка ${dm(even.at)}` : 'первый ровный замер в январе', goal: late ? 7 : 4 },
    { k: 'cited', t: 'Ссылки на наш сайт в ответах', v: month.length ? cited : null, sub: month.length ? 'за месяц' : 'проверок за месяц не было', goal: late ? 10 : 3 },
    { k: 'visits', t: 'Переходы из ИИ за неделю', v: refs ? refs.total : null, sub: refs ? `${dm(refs.from)} – ${dm(refs.to)}` : 'Рашид ещё не считал', goal: late ? 100 : 30 },
    { k: 'links', t: 'Сайты, которые на нас ссылаются', v: links.n, sub: `на ${dm(links.at)}`, goal: late ? 40 : 15, edit: true },
    { k: 'bing', t: 'Страницы в индексе Bing', v: bing?.index ?? null, sub: bing ? `на ${dm(bing.until || bing.at)}` : 'Рашид ещё не считал', goal: late ? 400 : 100 },
  ];
}

// ===== the month's review =====

export const ST_FIRST_MONTH = '2027-01';
export const stMonthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString('ru-RU', { month: 'long', timeZone: 'UTC' });
/** The last month that is over, or null while the first one still runs. */
export function stLastMonth(today = stToday()): string | null {
  const [y, m] = today.split('-').map(Number);
  const ym = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  return ym >= ST_FIRST_MONTH ? ym : null;
}
/** Рашид's task for the review: the numbers and what was done are in it, the shape of the answer too. */
export function stReviewTask(ym: string, d: StData, nums: StNum[]) {
  const done = ST_ALL.filter((x) => stDone(x, stMark(d, x.id))?.startsWith(ym)).map((x) => `${x.id} ${x.t}`);
  const open = ST_ALL.filter((x) => { const m = stMark(d, x.id); return !m.off && !stDone(x, m); }).map((x) => x.id);
  return {
    t: `Стратегия: итог за ${stMonthName(ym)} ${ym.slice(0, 4)}`,
    // the assistant reads about 1 500 signs of a task (api/_rashid.js), so the shape of the answer goes first
    why: `Разбери месяц простыми словами по своим данным, ничего не придумывай. Ответь ровно четырьмя частями, каждая с новой строки и с этого слова: «ИТОГ:» вывод в 2–3 предложениях; «СРАБОТАЛО:» что дало рост; «УБРАТЬ:» номера пунктов без пользы и почему, или «нечего»; «ДАЛЬШЕ:» до пяти номеров открытых пунктов на следующий месяц. Числа: ${nums.map((n) => `${n.t}: ${n.v ?? 'нет замера'} (цель ${n.goal})`).join('; ')}. Открытые пункты: ${open.join(', ')}. Закрыли: ${done.join('; ') || 'ничего'}.`.slice(0, 1380),
  };
}
export interface StReview { sum: string; good: string; drop: string; next: string; dropIds: string[] }
/** His answer in four parts; an answer in another shape is shown whole as the conclusion. */
export function stParse(ans: string): StReview {
  const s = ans.replace(/\*\*/g, '').trim();
  const heads = [...s.matchAll(/(?:^|\n)[\s#>*-]*(ИТОГ|СРАБОТАЛО|УБРАТЬ|ДАЛЬШЕ)\s*:/g)];
  const part = (h: string) => {
    const i = heads.findIndex((m) => m[1] === h);
    return i < 0 ? '' : s.slice(heads[i].index! + heads[i][0].length, heads[i + 1]?.index).trim();
  };
  if (!heads.length) return { sum: s, good: '', drop: '', next: '', dropIds: [] };
  const drop = part('УБРАТЬ');
  const ids = [...new Set([...drop.matchAll(/(?<![\d.])([1-6]\.\d{1,2})(?![\d.]*\d)/g)].map((m) => m[1]))].filter((id) => stItem(id));
  return { sum: part('ИТОГ') || s.slice(0, heads[0].index).trim(), good: part('СРАБОТАЛО'), drop, next: part('ДАЛЬШЕ'), dropIds: ids };
}
/** Questions of the last check where nobody named us, but others were named. */
export function stMissing(s: RashidState | null) {
  const g = s?.geo?.[0]?.v;
  return (g?.res ?? []).map((q) => {
    const rs = Object.values(q.by).filter((r) => !r.error);
    return { q: q.q, us: rs.some((r) => r.named), brands: [...new Set(rs.flatMap((r) => r.brands ?? []))], hosts: [...new Set(rs.flatMap((r) => r.hosts ?? []))] };
  }).filter((q) => !q.us && q.brands.length).sort((a, b) => b.brands.length - a.brands.length).slice(0, 5);
}
