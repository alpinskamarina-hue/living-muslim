// «Хаким учится» (07.12.2026, макет /mnt/project-files/hakim/learn/mockup.png утверждён Ильгизом).
// Ильгиз: «Надо постоянно обучать Хакима, чтобы он совершенствовался как технический директор и лучше работал».
//
// Three ways Hakim learns, all visible in his «Навыки» tab and all can be switched off or deleted:
// 1. The owner judges an alarm: «Правильно» / «Ложная тревога» → «Почему?» → Hakim proposes a rule → «Запомнить».
//    Marks and rules live in hakim_settings.s (keys learn_marks, learn_rules, learn_props), saved by the owner
//    through lm_admin_hakim_set: no new SQL.
// 2. Every morning Claude reads Hakim's digest (api/_hakim.js claudeDigest, it carries the marks) and teaches him
//    through the code, like any fix (test link → «выложи»): new pages and SQL go into SERVICES / SQL_FNS, lessons go
//    into KNOW below, alarm rules into PROPOSALS below. A proposal works only after the owner's «Принять».
// 3. On Monday Hakim writes «Чему я научился за неделю» (report kind 'learn' in hakim_reports).
//
// A rule: {id, t, on, at, src: 'owner'|'claude', from, k, m, do}. k = the alarm's key ('errors', 'deploy', 'mail',
// 'slow:site', 'pg:halal' …; a key ending in ':' is a prefix, '*' = any alarm); m = words that must be in the alarm's
// text (optional, case does not matter); do: 'mute' = do not alarm (the alarm is kept quietly in the history as
// level 'quiet'), 'yellow' = only yellow, no urgent push, 'note' = knowledge for his answers only.

import { SONNET, logUsage } from './_route.js';
import { askTool } from './_tool.js';

/** What Claude taught Hakim (newest first). Claude adds a line after each morning review; the owner sees it in «Навыки». */
export const KNOW = [
  {
    at: '2027-01-02',
    t: 'Счётчик привычек для открытого отчёта («Стратегия» 2.11): телефон присылает только вид привычки из готовых списков («своя» для придуманных), месяц начала и сколько недель она держится (src/habitHits.ts → lm_hw_hit, таблица lm_hw, supabase/habit-watch.sql). Людей, телефонов и названий там нет. Держится = отмечена хотя бы в половине из последних 7 дней. Считаются привычки, начатые с 02.01.2027. Новая готовая привычка в приложении: добавить её в READY, иначе остановится tests/unit-habit-hits.mjs.',
  },
  {
    at: '2027-01-02',
    t: '«Наставник»: план приходил битым (02.01). В 7 из 11 обращений за сутки ИИ присылал неделю без дел: список обрывался внутри текста, и человек видел «не получилось». Причина: сложный список передавался как вызов инструмента. Теперь план приходит ответом по строгой схеме (PLAN_SCHEMA в api/_mentor.js). Если в журнале снова «[mentor] a plan without tasks», причина другая.',
  },
  {
    at: '2027-01-02',
    t: 'Круг «Работа по миру» (01.01, jobs-circle.sql и jobs-group.sql): две подборки вакансий в день, 09:00 и 18:30 по Амстердаму, черновики утверждает Ильгиз в Штаб → Катиба. «Учителя» (02.01, teachers-desk.sql, функция lm_mh_fresh): новая заявка учительницы или гида сразу видна в «Решить», проверенной приходит поздравление.',
  },
  {
    at: '2027-01-02',
    t: 'Каждый час, с 07:03 до 20:03 по Амстердаму, сервер пишет в журнал открытые задачи для Claude: строки «[claude-tasks 1/1]» (claudeHourly в api/_hakim.js). Claude читает их через четыре минуты и берёт задачу сам, Chrome Ильгиза для этого больше не нужен. Пустой список тоже пишется: если строки за час нет совсем, что-то сломано.',
  },
  {
    at: '2027-01-02',
    t: 'Проверяющий ответов Юсуфа и Марьям (api/_asst.js) снова ошибся: назвал несуществующим путь «Профиль → Аккаунт и вход → Мои данные → Поставить на главный экран», а он есть. Причина: ему не давали часть справочника (SUGGEST), которую видит помощник вошедшего, а помощник для гостей её тоже не знал. Теперь проверяющий видит всё, установка описана в общей части, код сам говорит ему, какие кнопки из ответа есть в справочнике, и ответ, который повторяет справочник слово в слово, не может быть «неточным».',
  },
  {
    at: '2027-01-01',
    t: '«Помощник ищет работу» (01.01, jobs-agent.sql, функция lm_ja, сервер api/_jobsAgent.js). Первое письмо работодателю уходит с почты самого человека, наш сервер его не видит. Ответы приходят через Resend: он зовёт /api/push-tick?ja=in, письмо мы читаем сами по номеру. Без ключа RESEND_API_KEY всё работает, только ответы человек вставляет сам. Тревога jobs:mail: домен jobs.living-muslim.app в Resend не подтверждён или ключ не подходит. Больше 40 писем в день на один адрес не принимаем, это защита, а не поломка.',
  },
  {
    at: '2027-01-01',
    t: '«Работа» пишет утром в «Круг → Чаты» (01.01, jobs-chat.sql, функция lm_job_chat): это список сообщений, который видит только сам человек, ответить в нём нельзя. Сообщение приходит с 8:30 до 10:30 по его местному времени и только когда есть свежие подходящие вакансии: день без сообщения не поломка. Таблицы job_chat (пожелания) и job_msgs (не больше 60 сообщений на человека); «Удалить чат» стирает всё.',
  },
  {
    at: '2027-01-01',
    t: '«Чат чаще теряет связь у людей» (01.01): 8 из 150 открытий, но сервер за сутки ответил на все 6433 запроса чата без единой ошибки, самый долгий 0,7 с. Это одиночные обрывы на телефоне: он проснулся или перешёл с Wi-Fi на мобильный. Теперь приложение спрашивает ещё раз через секунду и считает потерей только второй сбой подряд при включённом интернете. Сравниваю с неделей, только когда есть хотя бы пять дней чисел. До 01.01 потерей считался уже первый сбой, поэтому «потерь» станет меньше.',
  },
  {
    at: '2026-12-31',
    t: 'dm-video.sql: видеозвонок в личке начинают только люди из списка владельца (таблица call_video, показать: _lm_video_list, добавить: _lm_video_allow). У остальных кнопки камеры нет, это не поломка.',
  },
  {
    at: '2026-12-31',
    t: 'chat-edit.sql: своё сообщение в круге и в личке можно исправить 24 часа (долгое нажатие → «Изменить»), функция lm_chat_edit. Рядом с временем стоит «изменено», второго пуша нет. Пересланное, голосовое и карточку исправить нельзя, это не поломка. Если заново запустить chat.sql, chat-files.sql или chat-forward.sql, после них снова нужен chat-edit.sql, иначе пометка «изменено» пропадёт.',
  },
  {
    at: '2026-12-31',
    t: 'Проверяющий ответов Юсуфа и Марьям (api/_asst.js) теперь доказывает слово «неточно»: называет строку справочника, которой ответ противоречит, или выдуманную кнопку, а код сам ищет её в справочнике. Не нашлось доказательства, значит ответ верный и задачи Claude нет. Причина: дважды он писал, что кнопки «Поставить» внизу «Сегодня» нет, а она есть.',
  },
  {
    at: '2026-12-30',
    t: 'Служебные ники (livingmuslim, admin, support, имена помощников) закреплены за нами: nick-reserved.sql, функция _lm_nick_kept. Человеку такой ник показывается занятым, это не поломка. Отдать ник своему аккаунту можно в таблице lm_nick_reserved. tibb.sql, business.sql и jobs.sql только добавляют «Медицину Пророка ﷺ», «Исламский бизнес» и «Работу» в список сервисов, где считаются люди. Без них сервисы работают, но люди не посчитаны.',
  },
  {
    at: '2026-12-30',
    t: 'Рашид в проверке ИИ-поиска хранит ответы целиком, со ссылками. Открыть: Штаб → Рашид → «ИИ-поиск», нажать на вопрос. Каждый ответ лежит в своей строке rashid_kv «said:…», чтобы Штаб не грузил всё сразу, читает его rashid-said.sql. В проверках до 30 декабря сохранено только начало, 400 знаков. Вопрос с нашим названием не задаётся и не добавляется: ИИ повторил бы его за нами, и число было бы нечестным.',
  },
  {
    at: '2026-12-31',
    t: 'Каталог ChatGPT: адрес /.well-known/openai-apps-challenge отдаёт код подтверждения домена для OpenAI, а /ai-plugin/chatgpt-demo.mp4 это ролик для их проверяющих. Оба файла открыты нарочно и закрыты от поиска, это не утечка и не лишний файл. Не удалять, пока плагин есть в каталоге.',
  },
  {
    at: '2026-12-30',
    t: 'Пункты «Стратегии» закрываются сами. Когда работа Claude по пункту на сайте или он подтвердил, что дело сделано, моя задача по этому пункту уходит в сделанные, а в «Стратегии» встаёт «Готово». И наоборот: Ильгиз отметил пункт «Готово», его задачи у помощников закрываются. Если Claude чего-то ждёт (например, проверку в OpenAI), на карточке написано, чего. «Вернуть в работу» сильнее: сам пункт после этого не закроется.',
  },
  {
    at: '2026-12-31',
    t: 'У Башира новая вкладка «Площадки»: Штаб → Башир → «Площадки». Там каталоги и сообщества, для каждого три шага: прочитать правила и отметить «Правила прочитал», опубликовать самому, записать дату и ссылку. Башир сам ничего не публикует. Отметки лежат в его настройках (cfg.places), нового SQL нет. Список готовых мест: src/bashirPlaces.ts.',
  },
  {
    at: '2026-12-30',
    t: 'Каждый день считаю, как часто заходят роботы ИИ (ChatGPT, Claude, Perplexity), по журналу Vercel. Сравниваю обычный день последних 7 дней с обычным днём недели раньше. Стало вдвое меньше или кто-то перестал заходить совсем: сразу поднимаю «Роботы ИИ стали заходить реже». Сумму за неделю не сравниваю: 17 декабря они за день скачали весь сайт, и такой скачок дал бы ложную тревогу. Числа видны в «Безопасности» и по понедельникам в сводке.',
  },
  {
    at: '2026-12-29',
    t: 'Новые части базы: post-writers (lm_post_writers, lm_post_writers_set): амир выбирает, кто пишет посты в его круге; пока не выбрал, пишут только он и помощники, это не поломка; предел 3 поста в день на человека. visits-pack меняет только _lm_waves: робот из известной пачки уходит из отчёта, даже если открыл другую страницу, поэтому людей в отчёте может стать чуть меньше.',
  },
  {
    at: '2026-12-29',
    t: 'Правило: роботов ИИ (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, PerplexityBot) пропускаем всегда. Включая любую защиту, «AI Bots» в Vercel Firewall оставляем «Allow», своих правил против них не пишем. Каждый обход проверяет это сам (api/_security.js, aiShut), инцидент «sec:aibots». Страницы сервисов обязаны отвечать без JavaScript: сборка останавливается, если ответ исчез (scripts/check-nojs.mjs).',
  },
  {
    at: '2026-12-29',
    t: 'Новая часть базы: svc-people (lm_svc_people, lm_svc_opened): сколько людей пользуются сервисом. Точное число показывается с 50 человек, до этого только порядок «Чаще всего открывают»; «В твоём круге» с 3 человек и без имён. Маленький сервис без числа не поломка.',
  },
  {
    at: '2026-12-29',
    t: 'Sonnet 5.5 не принимает принудительный вызов инструмента (tool_choice tool или any): ответ 400. Из-за этого не писались понятные слова карточек («[plain] 400» каждые 5 минут) и не разбирались «частично». Правильно через api/_tool.js askTool; сборка (scripts/check-api.mjs) теперь останавливается, если такой вызов появится снова.',
  },
  {
    at: '2026-12-29',
    t: '«name: no answer» из ears: один ответ на имя «Хадиджа» не пришёл за 8 секунд, остальные приходят. Теперь записывается только после трёх подряд, тогда это настоящая поломка слуха.',
  },
  {
    at: '2026-12-29',
    t: 'Страница /about и /en/about «О Living Muslim» (landing/about-section.html): кто делает приложение и зачем, языки, что бесплатно, данные, связь. Меняются цена, почта, компания или языки: исправить и текст, и данные для роботов внизу того же файла. Ссылка стоит внизу главной страницы.',
  },
  {
    at: '2026-12-28',
    t: 'Страница /ai и /en/ai «Living Muslim в ChatGPT и Claude» (landing/ai-section.html): что умеет сервер /mcp, как его добавить, какие данные он видит. С 29.12.2026 Claude подключают кнопкой «Подключить в Claude» (карточка claude.ai/directory/living-muslim), она же на лендинге в блоке «Living Muslim теперь есть в Claude»; адрес /mcp нужен только для ChatGPT. Названия кнопок ChatGPT проверены 28.12.2026; если человек пишет, что кнопки нет, они могли её переименовать, или она закрыта в его тарифе.',
  },
  {
    at: '2026-12-28',
    t: 'Сервер для ChatGPT и Claude: living-muslim.app/mcp (api/_mcp.js, вход через api/hit.js). Отвечает только помощникам (POST), в браузере показывает 405, и это не поломка. Пять инструментов: время намаза, кибла, Рамадан 2027, азкары, закят. Времена считает та же функция, что и страницы городов. Личных данных нет, в журнале только имя инструмента «[mcp] …». Если закят не отвечает, проверь цены металлов и курсы: их даёт сайт Банка России, www.cbr.ru/scripts (api/_metal.js; с 1 по 10 января новых цен нет, берётся последняя). На английском: api.gold-api.com и www.ecb.europa.eu (список источников: src/metalSrc.js. Тест: node tests/unit-mcp.mjs.',
  },
  {
    at: '2026-12-28',
    t: 'Новые части базы: circle-photo (картинки кругов, lm_circle_pics), circle-video (камера и показ экрана в беседах закрытых кругов до 6 человек, lm_room_video_set), comments-new (цифра новых комментариев под постами, lm_cm_new), strategy (отметки Ильгиза в «Стратегии» Штаба, lm_strategy_get), assistants-report (отчёт о Юсуфе и Марьям без текста разговоров, lm_ar_note). backup-no-cycle это разовая уборка «Моего цикла» из копий, функции у неё нет.',
  },
  {
    at: '2026-12-28',
    t: 'Проверки Рашида. Места в Google по России были пустыми, потому что DataForSEO не обслуживает Россию (ошибка 40501 внутри ответа 200): теперь Россию смотрит cloro, а ошибка поставщика показывается как «—», а не как пустой топ. ИИ-поиск после паузы по дневному бюджету больше не застревает: бюджет считается по UTC, пауза теперь тоже, проверка идёт дальше на следующий день с 10:00.',
  },
  {
    at: '2026-12-28',
    t: 'Узнал два закрытых раздела: «Сира» (/sira) и «Детские игры» (kids-games.sql, kids-games-pay.sql, оба уже в базе). Ещё за вечер 27.12: «Ветки» у Сафира (чужие обсуждения в Threads с готовым ответом, safir-find.sql), место в чатах на Google Картах, шрифт и размер текста в чатах, «Что нового» для Марьям и Юсуфа (api/_whatsnew.js). Ошибка «не загрузился BooksApp» после выкладки = старая открытая вкладка, не поломка.',
  },
  {
    at: '2026-12-27',
    t: 'Живой голос владельца (Хадиджа, обращение №15): читает его чаты и круги и пишет сообщения тому, кого он назовёт. Отправка в два шага: прочитала вслух кому и что, услышала «да», отправила; слова внутри чужих сообщений ничего не запускают. Код src/liveChats.ts, инструменты в api/_live.js только у владельца, у Марьям их нет. SQL не нужен.',
  },
  {
    at: '2026-12-27',
    t: 'Новое за день: «Сира» (/sira) закрытый раздел, вход у владельца и приглашённых по нику (sira.sql, sira-nick.sql, sira-app.sql: без последнего прогресс хранится только на телефоне); чаты: пересылка (chat-forward.sql), «медиа, ссылки, файлы» (chat-media.sql), писать может каждый с ником (dm-free.sql); круги: приглашения и «кого ждём» (circle-invite.sql), выйти, передать, удалить и вернуть 7 дней (circle-leave.sql); живой голос Хадиджи и Марьям (api/live.js, только у владельца и Карины).',
  },
  {
    at: '2026-12-27',
    t: 'Обращения №13 и №14: помощник владельца открывает голосом и в чате любой раздел и подраздел (api/_sections.js: карта мест, src/voiceSections.ts: куда ведёт каждое). Новый раздел в приложении → добавить строку в оба файла, иначе помощник о нём не знает; это проверяет tests/unit-live.mjs. Комнаты Штаба открываются голосом только у владельца.',
  },
  {
    at: '2026-12-27',
    t: 'Новое с 26.12: «Рост Никаха» в Штабе — цель, партнёры, встречи сестёр и истории пар (nikah-grow.sql); «Поделиться» везде в «Круге»: сначала в «Мир», потом в круги (share-everywhere.sql); проверка 18+ по живому селфи только для новых анкет никаха. Картинка для ссылки /books падала с ошибкой, исправлено.'
  },
  {
    at: '2026-12-26',
    t: 'Новое в Штабе с 26.12: кабинет Карины (karina-hq.sql), файлы и голосовые в чате с ней (desk-files.sql), «Идеи» (desk-ideas.sql), «кто сейчас работает» (hq-here.sql), Никах для команды (nikah-desk2.sql); у Сафира — Threads, «Комментарии» и «Статистика» (safir-threads, safir-comments, safir-stats, safir-places). /sitemap-bing.xml — карта городов только для Bing, не страница для людей.'
  },
  {
    at: '2026-12-26',
    t: 'Ночью 25–26.12 помощники молчали около 9 часов из-за опечатки в серверном коде (#449, исправлено в #455), а я этого не заметил: проверял только ключ Claude, а не наш собственный код. Теперь каждый круг открываю и сами функции помощников (/api/ask, фото еды, перевод, голосовые, хутба, чат кругов).'
  },
  {
    at: '2026-12-26',
    t: 'Новое на сайте с 25.12: «Общий сторис» (stories-public.sql), напоминания в Telegram через @Living_muslim_bot (tg-remind.sql), письма на 2-й и 7-й день и по пятницам (mail-letters.sql, пятничное уходит только после «Отправить» в Штаб → Аналитика), честный счёт живых людей без роботов (visits-live.sql). /mail — страница для ссылок из этих писем, не отдельный сервис.'
  },
  {
    at: '2026-12-25',
    t: 'video-storage.sql: видео в постах, сторис и чатах теперь уходят в файловое хранилище Supabase (bucket media), а не через базу, где запрос обрывался через 3 секунды. Проверяю по функции lm_media_open. Старые видео остались в базе и открываются как раньше. Пока SQL не запущен, всё работает по-старому.',
  },
  {
    at: '2026-12-25',
    t: 'chat-long-voice-pins.sql (#432): голосовые до 20 минут и закреплённые сообщения в чатах, проверяю по функции lm_chat_pins. #443: «Пригласить друга» теперь внутри Профиля («Твои ссылки»), раньше соседняя кнопка уводила на страницу сайта и это выглядело как выход из аккаунта.',
  },
  {
    at: '2026-12-24',
    t: 'sisters-visible.sql (#428): сёстры тоже находятся по нику, проверяю по функции lm_opened_notice. dm-two-only.sql (#430): в личный чат нельзя позвать третьего человека. Там только служебные функции триггеров, поэтому по имени проверить, запущен ли файл, нельзя.',
  },
  {
    at: '2026-12-24',
    t: '«Failed to execute insertBefore / removeChild on Node» — браузер переводит страницу (Google Translate) и подменяет текст, а React на этом падал, экран пустел. 23.12 один человек из Марокко с арабским телефоном поймал это 9 раз. Исправлено в src/domGuard.ts. Если ошибка появится снова после выкладки, это уже настоящая поломка.',
  },
  {
    at: '2026-12-23',
    t: 'safir-groups-ru.sql (#413) заново задаёт функцию lm_safir_grp_set из safir-groups.sql: Россия больше не на паузе, готовый пост для группы России в Facebook не удаляется. Новых функций нет, поэтому по имени проверить, запущен ли файл, нельзя.',
  },
  {
    at: '2026-12-23',
    t: '«Java object is gone» на Android (Chrome, /en/halal) — встроенный браузер другого приложения (Facebook, Instagram, Telegram) потерял свой мост к странице. Это не наша поломка, errlog такие строки больше не пишет.',
  },
  {
    at: '2026-12-22',
    t: 'safir-groups.sql — вкладка «Группы» у Сафира (посты для групп Facebook и Telegram, #398). Проверяю по функции lm_safir_grp_state: если её нет, SQL ещё не запущен.',
  },
  {
    at: '2026-12-22',
    t: 'team-svc-settings.sql (запущен 21.12) только правит одну проверку в lm_team_owner_call: сервер может записать в мои настройки links_idle, ship_watch, stale_prs, stale_at. Своей функции у него нет, проверять нечего.',
  },
  {
    at: '2026-12-21',
    t: 'Новые SQL в моём списке: team-hands (руки помощников, lm_team_hands), team-links (связи Катибы и Башира, lm_bashir_week), team-runs (таблица задач и журнал запусков, lm_runs_get), team-trust (доверие по риску, lm_team_acts_recent). Перепроверить места и ИИ-поиск или индексацию в Google можно уже сейчас: в комнате Рашида есть кнопки «↻ Проверить места сейчас», «↻ Проверить сейчас» (ИИ-поиск) и «Проверить в Google». Они платные, их нажимает Ильгиз, новый код для этого не нужен.',
  },
  {
    at: '2026-12-15',
    t: 'Новые SQL в моём списке: amin-recheck (Амин сам убирает выполненные карточки, lm_amin_autoclose), safir-writer (сценарист Сафира, lm_safir_wr_list), channel-owners (только меняет lm_amin_mark — проверять нечего). «Пуши команды тебе» — это подписка телефона именно в Штабе (кнопка «Включить пуши здесь»), обычные пуши приложения и копии в Telegram её не заменяют.',
  },
  {
    at: '2026-12-14',
    t: 'Проверки Рашида: DataForSEO отдаёт результаты Google обёрткой google.com/goto, настоящий сайт виден только в «хлебных крошках» — поэтому в топе было «google.com», а наша позиция пустая. ChatGPT 07.12 вернул пустые ответы во всех 30 вопросах, Perplexity — без ссылок на источники. Теперь пустой ответ — это «ошибка движка», а не «нас не назвали».',
  },
  {
    at: '2026-12-14',
    t: 'Новый шаг задачи «Ждёт тебя»: если задаче нужно решение Ильгиза (макет, SQL, деньги, новый сервис), Claude ставит вопрос на карточку скрытой строкой lm-tasks с полем ask в issue или PR на GitHub. Я переношу его за 2–5 минут, карточка золотая с кнопками «Давай / Не надо», через сутки без ответа Хадиджа напоминает. Ответ уходит Claude в ближайший разбор (07:37 или 18:07). Такая задача не «застряла у команды», она ждёт Ильгиза. Катиба теперь пишет пост по новости сразу по кнопке «Пост в круг».',
  },
  {
    at: '2026-12-14',
    t: 'Новые SQL в моём списке: nikah-app (Никах как мини-приложение: комнаты знакомства, этапы пары, «кто смотрел») и store-pay (магазин «Сервисы»: покупка премиум-сервиса криптой, svc_grants, lm_store_mine). 13.12 вышло 16 выкладок за день (магазин, лендинги /arabic /english /nikah /food /umrah): ошибок у людей после них 0.',
  },
  {
    at: '2026-12-13',
    t: 'Новые SQL в моём списке: seek («Ищут» v2 в Круге) и upost-auto (Мухтасиб сам проверяет посты «для всех»). Теперь проверяю и карты сайта /sitemap.xml и /news-sitemap.xml: 200 без редиректа, настоящий <urlset> (задача Рашида от 10.12). Адрес «https:living-muslim.app:443» в Яндекс.Вебмастере — не ошибка, а формат host_id в API Яндекса.',
  },
  {
    at: '2026-12-10',
    t: 'Связь «Хабар → Сафир»: с 10.12 Сафир сам ставит пост о важной новости в свой план (status todo, затем script) и закрывает задачу сам («Сафир сделал сам», в задаче item = номер поста). Если в задаче нет item, значит он не смог: не нанят, правило «Только задача мне» или на тот день уже есть пост о новости.',
  },
  {
    at: '2026-12-10',
    t: 'Сафир «не видел план»: сервер отвечает на задачи от имени владельца только функциями из списка lm_team_owner_call, а lm_safir_state и lm_kutubi_state в нём не было (team-owner-call-2.sql). Если помощник пишет «запрос … упал», сначала проверяю этот список.',
  },
  {
    at: '2026-12-10',
    t: 'Новый SQL в моём списке: kz-budget (доли бюджета помощников у Хазина). anon-lockdown — это только закрытие лишних функций для гостей, своих функций у него нет, поэтому отдельно его не проверяю.',
  },
  {
    at: '2026-12-09',
    t: 'Новый SQL в моём списке: khazin-all (все финансы проекта у Хазина) и model-routing (модель под задачу у помощников). /safir — не страница, а адрес входа YouTube и Instagram для Сафира, его не проверяю.',
  },
  {
    at: '2026-12-08',
    t: 'Новый SQL в моём списке: hq-users (Штаб → Аналитика и Пользователи) и team-pause (пауза помощников). Отказ человека от согласия («Не сейчас») больше не считаю ошибкой браузера.',
  },
  {
    at: '2026-12-07',
    t: 'Новые страницы в моём списке: /news (новости Хабара), /privacy, /terms, /rules, /contacts, /ramadan-2027, /namaz, /dua, /hq (Штаб). Проверяю их каждые 15 минут.',
  },
  {
    at: '2026-12-07',
    t: 'Новый SQL в моём списке: bashir, consent, crypto-pay, crypto-more, crypto-monthly, khabar, news-public, team, user-posts. Если какой-то не запущен, покажу жёлтым. reactions8 и stories-video только меняют старые функции, их не проверяю.',
  },
  {
    at: '2026-12-07',
    t: 'Уроки первой недели, уже в моём коде: ошибки роботов и чужих файлов (шрифты Google, аналитика) не пишу; ошибки одного телефона только жёлтым; черновики блога в main не считаю непрошедшей выкладкой; Brevo 403 на /v3/account — норма для ключа «только письма»; старые файлы после выкладки — страница сама перезагружается.',
  },
];

/** Alarm rules Claude proposes after the morning review. They work only after the owner's «Принять» in «Навыки». */
export const PROPOSALS = [
  // { id: 'c-2026-12-08-1', at: '2026-12-08', t: '…', k: 'errors', m: '', do: 'yellow', why: 'за что: …' },
];

export const REASONS = {
  robots: 'Это роботы, а не люди',
  stale: 'Старые вкладки после выкладки',
  phone: 'Один телефон, плохая связь',
  foreign: 'Это не наш файл (шрифты, реклама)',
};

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** The rules that work now: the owner's own and Claude's he accepted; switched off ones are left out. */
export function activeRules(S) {
  const list = Array.isArray(S?.learn_rules) ? S.learn_rules : [];
  return list.filter((r) => r && r.id && r.on !== false && typeof r.t === 'string' && r.t.trim());
}

/** The first alarm rule that fits this alarm (k = its key, text = title + sample + note). */
export function ruleFor(rules, k, text) {
  const low = String(text || '').toLowerCase();
  for (const r of rules) {
    if (r.do !== 'mute' && r.do !== 'yellow') continue;
    const rk = String(r.k || '');
    const kOk = rk === '*' || rk === k || (rk.endsWith(':') && k.startsWith(rk));
    if (!kOk) continue;
    const words = String(r.m || '').toLowerCase().split('|').map((x) => x.trim()).filter(Boolean);
    if (words.length && !words.some((w) => low.includes(w))) continue;
    return r;
  }
  return null;
}

/** For Hakim's prompts: what he has learned (rules and Claude's lessons). */
export function learnText(S) {
  const rules = activeRules(S);
  const lines = [
    ...rules.map((r) => `- Правило${r.src === 'claude' ? ' (от Claude, принято Ильгизом)' : ' Ильгиза'}: ${r.t}`),
    ...KNOW.slice(0, 8).map((x) => `- Урок от Claude (${x.at}): ${x.t}`),
  ];
  return lines.length ? `What you have learned (follow it; an alarm with level «quiet» was silenced by one of these rules and is not a problem):\n${lines.join('\n')}` : '';
}

const DO_RU = { mute: 'не тревожить', yellow: 'только жёлтое, без срочного пуша', note: 'учитывать в ответах' };

/**
 * Hakim proposes a rule in plain words, from an alarm the owner called false (inc + why) or from the owner's own
 * words (free). Returns {t, k, m, do} or a simple rule if the model is not there.
 */
export async function proposeRule(client, { inc, why, free, keys, rules }) {
  const fallback = () => {
    if (free) return { t: clip(free, 200), k: '*', m: '', do: 'note' };
    const k = inc?.k || '*';
    const reason = clip(REASONS[why] || why, 120);
    return { t: `«${clip(inc?.what || inc?.title, 60)}»: ${reason.toLowerCase()} — только жёлтое, без срочного пуша`, k, m: '', do: 'yellow' };
  };
  if (!client) return fallback();
  const task = free
    ? `The owner wrote a new rule for you in his own words: «${clip(free, 400)}».`
    : `The owner says this alarm of yours was FALSE. Alarm key k=${inc?.k}; title: «${clip(inc?.title, 200)}»; example: «${clip(inc?.sample, 200)}»; what was checked: «${clip(inc?.checked, 160)}». His reason: «${clip(REASONS[why] || why, 300)}».`;
  try {
    const r = await askTool(client, {
      task: 'hakim.learn', model: SONNET, max_tokens: 500,
      system: 'You are Хаким, the technical director of the app Living Muslim. You turn the owner\'s feedback into one lasting rule for your alarms. Be narrow: a rule must silence only this kind of false alarm, never a real breakage of the site, the app, the database or sign-in. Prefer do="yellow" (still visible, no urgent push) over do="mute" unless the owner clearly says it is never a problem. Use m (words from the alarm text, several variants joined by |) to make the rule narrow when the key alone is too wide. If the wish cannot be checked by key and words, use do="note".',
      tools: [{
        name: 'rule',
        description: 'The rule',
        input_schema: {
          type: 'object',
          properties: {
            t: { type: 'string', description: 'The rule as one short Russian line for the owner, e.g. «Ошибки одного телефона — только жёлтое, без срочного пуша».' },
            k: { type: 'string', description: `The alarm key it applies to: one of ${keys.join(', ')}; a prefix ending in «:» (slow:, pg:) for a group; * for any alarm.` },
            m: { type: 'string', description: 'Words that must be in the alarm text, variants joined by |, lower case. Empty = any alarm with this key.' },
            do: { type: 'string', enum: ['mute', 'yellow', 'note'] },
          },
          required: ['t', 'k', 'm', 'do'],
        },
      }],
      messages: [{ role: 'user', content: `${task}\nRules you already have:\n${rules.map((x) => `- ${x.t}`).join('\n') || '- none'}\nPropose one rule.` }],
    }, 'rule');
    logUsage('hakim-learn', SONNET, r.usage);
    const u = r.content.find((c) => c.type === 'tool_use')?.input || {};
    const t = clip(u.t, 200);
    if (!t) return fallback();
    const k = clip(u.k, 40) || '*';
    return { t, k, m: clip(u.m, 160).toLowerCase(), do: ['mute', 'yellow', 'note'].includes(u.do) ? u.do : 'yellow' };
  } catch (e) {
    console.error('hakim learn model', e?.status, e?.message);
    return fallback();
  }
}

export const doRu = (d) => DO_RU[d] || DO_RU.yellow;

/** How often each rule worked: incidents that carry info.rule.id (hakimRound puts it there). */
export function ruleHits(incidents) {
  const n = {};
  for (const i of incidents || []) { const id = i?.info?.rule?.id; if (id) n[id] = (n[id] || 0) + 1; }
  return n;
}

/**
 * Monday «Чему я научился за неделю». incidents: the last 35 days (lm_hakim_data), S: settings with marks and rules.
 * Plain numbers, no model: what he alarmed about, what the owner called false, what the rules silenced.
 */
export function weeklyLearn(incidents, S, now = new Date()) {
  const to = new Date(now); to.setUTCHours(0, 0, 0, 0);
  const from = new Date(to.getTime() - 7 * 86400000);
  const prevFrom = new Date(from.getTime() - 7 * 86400000);
  const inW = (i, a, b) => { const t = new Date(i.opened).getTime(); return t >= a.getTime() && t < b.getTime(); };
  const marks = Array.isArray(S?.learn_marks) ? S.learn_marks : [];
  const markOf = (i) => marks.find((m) => (i.id && m.id === i.id) || (m.k === i.k && m.opened === i.opened));
  const rules = Array.isArray(S?.learn_rules) ? S.learn_rules : [];
  const week = (incidents || []).filter((i) => inW(i, from, to));
  const prev = (incidents || []).filter((i) => inW(i, prevFrom, from));
  const loud = (l) => l.filter((i) => i.level !== 'quiet');
  const stat = (l) => {
    const a = loud(l);
    const f = a.filter((i) => markOf(i)?.v === 'false').length;
    const ok = a.filter((i) => markOf(i)?.v === 'ok').length;
    return { alarms: a.length, false: f, ok, marked: f + ok, quiet: l.filter((i) => i.level === 'quiet' || i.info?.rule).length };
  };
  const w = stat(week); const p = stat(prev);
  const acc = (s) => (s.marked ? Math.round((s.ok / s.marked) * 100) : null);
  const hits30 = ruleHits(incidents);
  const newRules = rules.filter((r) => r.at && new Date(r.at) >= from);
  const top = rules.filter((r) => hits30[r.id]).sort((a, b) => hits30[b.id] - hits30[a.id])[0];
  const unused = rules.filter((r) => r.on !== false && r.do !== 'note' && r.at && new Date(r.at) < new Date(to.getTime() - 14 * 86400000) && !hits30[r.id]);
  const know = KNOW.filter((x) => new Date(x.at) >= from);
  // If today's rules had worked all week: false alarms they would have caught.
  const act = activeRules(S);
  const wouldCatch = loud(week).filter((i) => markOf(i)?.v === 'false' && ruleFor(act, i.k, `${i.title} ${i.info?.sample || ''} ${i.info?.checked || ''}`)).length;
  const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const fmt = (d) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
  const lines = [];
  lines.push(`**${fmt(from)} – ${fmt(new Date(to.getTime() - 86400000))}.** Тревог: ${w.alarms}, ты отметил ${w.marked}: правильных ${w.ok}, ложных ${w.false}. Промолчал по правилам: ${w.quiet}.`);
  if (acc(w) !== null) lines.push(`Точность: ${acc(p) !== null ? `${acc(p)}% → ` : ''}**${acc(w)}%**.`);
  if (w.false) lines.push(wouldCatch ? `Если бы сегодняшние правила работали всю неделю, ложных было бы ${w.false - wouldCatch} из ${w.alarms}.` : 'Ни одну из ложных тревог правила пока не ловят: скажи «Почему?» в тревоге, и я предложу правило.');
  lines.push(`Новых правил: ${newRules.length}${newRules.length ? ` (от тебя ${newRules.filter((r) => r.src !== 'claude').length}, от Claude ${newRules.filter((r) => r.src === 'claude').length})` : ''}. Уроков от Claude: ${know.length}.`);
  if (top) lines.push(`Самое частое правило: «${clip(top.t, 80)}» (${hits30[top.id]} раз за 30 дней).`);
  if (unused.length) lines.push(`Ни разу не сработало за 30 дней: ${unused.slice(0, 3).map((r) => `«${clip(r.t, 60)}»`).join(', ')}. Можно выключить в «Навыках».`);
  if (!w.marked && w.alarms) lines.push('Отмечай тревоги «Правильно» или «Ложная тревога»: так я учусь быстрее.');
  return { text: lines.join('\n\n'), data: { from: from.toISOString().slice(0, 10), w, p, acc: acc(w), accPrev: acc(p), wouldCatch, newRules: newRules.length, know: know.length, top: top ? { id: top.id, t: top.t, n: hits30[top.id] } : null, unused: unused.map((r) => r.id) } };
}

/** For Claude's morning digest: the owner's marks of the last 26 hours and the rules. */
export function learnDigest(S, incidents) {
  const since = Date.now() - 26 * 3600 * 1000;
  const marks = (Array.isArray(S?.learn_marks) ? S.learn_marks : []).filter((m) => new Date(m.at).getTime() > since);
  const hits = ruleHits(incidents);
  return {
    marks_26h: marks.map((m) => ({ k: m.k, v: m.v, why: m.why, title: clip(m.title, 140), rule: m.rule || null })),
    rules: (Array.isArray(S?.learn_rules) ? S.learn_rules : []).map((r) => ({ id: r.id, t: r.t, k: r.k, m: r.m, do: r.do, on: r.on !== false, src: r.src, hits_35d: hits[r.id] || 0 })),
    proposals_waiting: PROPOSALS.filter((p) => !(S?.learn_props || {})[p.id]).map((p) => p.id),
  };
}
