// Actions the assistant can take in the app. The server only describes them; the phone carries them out
// on the person's own data (which lives on the phone) and sends back what happened.
const DATE = { type: 'string', description: 'Day as YYYY-MM-DD. Leave out for today.' };
const PRAYER = { type: 'string', enum: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] };

export const TOOLS = [
  {
    name: 'add_habit',
    description: 'Add a new habit that the person does after one of the five prayers. Use the person\'s language for the texts.',
    input_schema: { type: 'object', properties: {
      action: { type: 'string', description: 'What to do, short, e.g. «Читать Коран 10 минут».' },
      minimum: { type: 'string', description: 'The minimum version for a hard day, e.g. «1 аят».' },
      after_prayer: PRAYER,
      sphere: { type: 'string', enum: ['faith', 'body', 'food', 'mind', 'biz', 'family'] },
    }, required: ['action', 'minimum', 'after_prayer'] },
  },
  {
    name: 'edit_habit',
    description: 'Change an existing habit (by its id from person_data): its text, minimum or prayer.',
    input_schema: { type: 'object', properties: { habit_id: { type: 'string' }, action: { type: 'string' }, minimum: { type: 'string' }, after_prayer: PRAYER }, required: ['habit_id'] },
  },
  {
    name: 'archive_habit',
    description: 'Stop a habit (move it to the archive). Only when the person clearly asks to remove or stop it.',
    input_schema: { type: 'object', properties: { habit_id: { type: 'string' } }, required: ['habit_id'] },
  },
  {
    name: 'mark_habit',
    description: 'Mark a habit as done, done in its minimum version, or clear the mark.',
    input_schema: { type: 'object', properties: { habit_id: { type: 'string' }, mark: { type: 'string', enum: ['done', 'minimum', 'clear'] }, date: DATE }, required: ['habit_id', 'mark'] },
  },
  {
    name: 'mark_prayer',
    description: 'Mark one of the five prayers as prayed on time or late, or clear the mark.',
    input_schema: { type: 'object', properties: { prayer: PRAYER, status: { type: 'string', enum: ['on_time', 'late', 'clear'] }, date: DATE }, required: ['prayer', 'status'] },
  },
  {
    name: 'create_goal',
    description: 'Create a goal the person tracks by steps (any life goal: learn something, move, a trip, a project). Steps are optional and can be added later.',
    input_schema: { type: 'object', properties: {
      title: { type: 'string' },
      niyya: { type: 'string', description: 'Intention, why this goal, if the person said it.' },
      identity: { type: 'string', description: '«Я тот, кто…» if the person said it.' },
      due: { type: 'string', description: 'Deadline YYYY-MM-DD, if any.' },
      steps: { type: 'array', items: { type: 'string' } },
      habit_ids: { type: 'array', items: { type: 'string' }, description: 'Existing habits that serve this goal.' },
    }, required: ['title'] },
  },
  {
    name: 'create_book_goal',
    description: 'Create a goal «read this book» for a book on the shelf in Книги (by book id). Progress is counted by the pages the person reads in the app reader.',
    input_schema: { type: 'object', properties: { book_id: { type: 'string' }, due: { type: 'string', description: 'Deadline YYYY-MM-DD, if any.' }, niyya: { type: 'string' } }, required: ['book_id'] },
  },
  {
    name: 'update_goal',
    description: 'Change a goal (by id): title, deadline, niyya, or status (active, later = postponed, done = reached).',
    input_schema: { type: 'object', properties: { goal_id: { type: 'string' }, title: { type: 'string' }, due: { type: 'string', description: 'YYYY-MM-DD, or "none" to remove the deadline.' }, niyya: { type: 'string' }, status: { type: 'string', enum: ['active', 'later', 'done'] } }, required: ['goal_id'] },
  },
  {
    name: 'add_goal_steps',
    description: 'Add steps to a goal that is tracked by steps.',
    input_schema: { type: 'object', properties: { goal_id: { type: 'string' }, steps: { type: 'array', items: { type: 'string' } } }, required: ['goal_id', 'steps'] },
  },
  {
    name: 'tick_goal_step',
    description: 'Mark a goal step as done (or not done again with done=false).',
    input_schema: { type: 'object', properties: { goal_id: { type: 'string' }, step_id: { type: 'string' }, done: { type: 'boolean' } }, required: ['goal_id', 'step_id'] },
  },
  {
    name: 'add_goal_note',
    description: 'Write a dated note into a goal\'s journal: what was done or thought about this goal.',
    input_schema: { type: 'object', properties: { goal_id: { type: 'string' }, text: { type: 'string' } }, required: ['goal_id', 'text'] },
  },
  {
    name: 'set_reminder',
    description: 'Set a reminder: a notification on the phone at a time, or a number of minutes after a prayer on a given day (after Jumuah = after Dhuhr on Friday). Use it whenever the person says «напомни», «remind me», or asks not to forget something at a certain moment.',
    input_schema: { type: 'object', properties: {
      text: { type: 'string', description: 'What to remind about, short, in the person\'s words, as it should appear in the notification.' },
      date: { type: 'string', description: 'Day YYYY-MM-DD in the person\'s local calendar (see Today in person_data).' },
      time: { type: 'string', description: 'Local time HH:MM. Leave out when tied to a prayer.' },
      after_prayer: { type: 'string', enum: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'] },
      minutes_after: { type: 'number', description: 'Minutes after that prayer begins; default 30 (for Jumuah 60).' },
    }, required: ['text', 'date'] },
  },
  {
    name: 'cancel_reminder',
    description: 'Cancel a reminder by id.',
    input_schema: { type: 'object', properties: { reminder_id: { type: 'string' } }, required: ['reminder_id'] },
  },
  {
    name: 'add_plan',
    description: 'Add a plan to «Планы» (Profile → Планы, also on Today): something to do on a day. Use for tasks and errands with a day: «завтра забронировать отель», «в понедельник написать Ибрагиму», «на неделе купить подарок». For a bare «напомни» with no task to tick off, use set_reminder instead. Several tasks = several calls.',
    input_schema: { type: 'object', properties: {
      text: { type: 'string', description: 'The task, short, in the person\'s words.' },
      date: { type: 'string', description: 'Day YYYY-MM-DD (local). For «на неделе» any day of that week.' },
      this_week: { type: 'boolean', description: 'True for «на неделе» / «this week» with no fixed day.' },
      time: { type: 'string', description: 'Local time HH:MM, if the person gave one.' },
      after_prayer: { type: 'string', enum: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'], description: 'When the task is tied to a prayer («после Зухра»). jumuah only on a Friday.' },
      remind: { type: 'string', enum: ['none', 'at', 'hour_before'], description: '«at» rings at the time (or 30 min after the prayer, 60 after Jumuah). Default: at, when there is a time or prayer and the person asked to be reminded or it is an appointment; none otherwise.' },
      list: { type: 'string', description: 'Optional list: one of the person\'s lists from person_data (Работа, Семья, Дин, Умра…) when it clearly fits.' },
      repeat: { type: 'string', enum: ['none', 'day', 'week', 'month'] },
      note: { type: 'string', description: 'Details: phone, link, address.' },
    }, required: ['text', 'date'] },
  },
  {
    name: 'update_plan',
    description: 'Change a plan by id: mark done or not done for a day, move it to another day, change text or time, or delete it (only when asked).',
    input_schema: { type: 'object', properties: {
      plan_id: { type: 'string' },
      action: { type: 'string', enum: ['done', 'undone', 'move', 'edit', 'delete'] },
      date: { type: 'string', description: 'For done/undone: which day (default today). For move: the new day.' },
      text: { type: 'string' }, time: { type: 'string' },
      after_prayer: { type: 'string', enum: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'] },
      remind: { type: 'string', enum: ['none', 'at', 'hour_before'] },
    }, required: ['plan_id', 'action'] },
  },
  {
    name: 'draft_message',
    description: 'Show a ready text of a message the person wants to send someone (WhatsApp, Telegram, SMS, email). The phone shows it with «Скопировать» and «Отправить в WhatsApp» buttons; the person sends it themselves. Write the text in the language and tone the person would use with that recipient.',
    input_schema: { type: 'object', properties: { to: { type: 'string', description: 'Who it is for, e.g. «Ибрагиму».' }, text: { type: 'string' } }, required: ['text'] },
  },
  {
    name: 'save_idea',
    description: 'Save an idea, thought or reminder to the person\'s «Мои идеи» list (Profile → Мои идеи). Use when they want to write something down that is not a goal note.',
    input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
  {
    name: 'delete_idea',
    description: 'Delete an idea from «Мои идеи» by its id.',
    input_schema: { type: 'object', properties: { idea_id: { type: 'string' } }, required: ['idea_id'] },
  },
  {
    name: 'mark_sadaqa',
    description: 'Mark sadaqa for a day: given money (with an optional amount) or a good deed.',
    input_schema: { type: 'object', properties: { kind: { type: 'string', enum: ['money', 'deed'] }, amount: { type: 'number' }, date: DATE }, required: ['kind'] },
  },
  {
    name: 'add_water',
    description: 'Add glasses of water drunk today (can be negative to correct).',
    input_schema: { type: 'object', properties: { glasses: { type: 'integer' } }, required: ['glasses'] },
  },
  {
    name: 'log_health',
    description: 'Health (Сервисы → Здоровье): sleep («лёг в 1:00, встал в 7:00»), a workout (or no_workout to remove one logged by mistake), a sunnah fast day, the daily water goal, or body weight. Sleep is saved for the morning day (date = the day they woke up, default today). For an own workout give workout_type, minutes and intensity when known: in the «Спорт» food mode they set the extra kcal.',
    input_schema: { type: 'object', properties: {
      what: { type: 'string', enum: ['sleep', 'workout', 'no_workout', 'fast', 'no_fast', 'water_goal', 'weight'] },
      bed: { type: 'string', description: 'Sleep: went to bed, HH:MM.' }, wake: { type: 'string', description: 'Sleep: woke up, HH:MM.' },
      quality: { type: 'string', enum: ['good', 'ok', 'bad'] },
      workout_id: { type: 'string', enum: ['morning', 'back', 'strength'], description: 'One of the app workouts, if it matches; otherwise workout_name.' },
      workout_name: { type: 'string', description: 'Own workout name or detail, e.g. «Бег 5 км», «Йога». For no_workout: which one to remove (name or type); leave out to remove the last one of that day.' },
      workout_type: { type: 'string', enum: ['gym', 'run', 'walk', 'football', 'swim', 'bike', 'martial', 'other'] },
      minutes: { type: 'integer', description: 'Workout length in minutes.' },
      intensity: { type: 'string', enum: ['light', 'medium', 'hard'] },
      glasses: { type: 'integer', description: 'water_goal: glasses per day.' },
      weight_kg: { type: 'number' }, date: DATE,
    }, required: ['what'] },
  },
  {
    name: 'log_food',
    description: 'Write what the person ate into Питание (calorie log), with your best estimate per portion. «Съел плов 300 г и салат» = two items. If no grams were said, assume a usual portion and say so.',
    input_schema: { type: 'object', properties: {
      items: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, grams: { type: 'number' }, kcal: { type: 'number' }, protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' } }, required: ['name', 'grams', 'kcal'] } },
      meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner'], description: 'In Ramadan breakfast = suhoor, dinner = iftar. Leave out to pick by the time of day.' },
      portion: { type: 'string', enum: ['light', 'normal', 'overate'], description: 'Only if the person said how much (ate lightly, overate).' },
      date: DATE,
    }, required: ['items'] },
  },
  {
    name: 'rate_meal',
    description: 'Mark a meal in Питание by measure only, without calories: light, normal, overate, or clear.',
    input_schema: { type: 'object', properties: { meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner'] }, portion: { type: 'string', enum: ['light', 'normal', 'overate', 'clear'] }, date: DATE }, required: ['meal', 'portion'] },
  },
  {
    name: 'mark_azkar',
    description: 'Mark the morning or evening adhkar as read (done=false to clear).',
    input_schema: { type: 'object', properties: { part: { type: 'string', enum: ['morning', 'evening'] }, done: { type: 'boolean' }, date: DATE }, required: ['part'] },
  },
  {
    name: 'set_quran_place',
    description: 'Move the Quran bookmark (where the reader opens) to a surah and ayah, e.g. «я дочитал до 2:255» → surah 2, ayah 256 (the next one to read).',
    input_schema: { type: 'object', properties: { surah: { type: 'integer' }, ayah: { type: 'integer' } }, required: ['surah', 'ayah'] },
  },
  {
    name: 'set_book_page',
    description: 'Set the current page of a book on the shelf in Книги (book id from person_data), e.g. «я на 120 странице».',
    input_schema: { type: 'object', properties: { book_id: { type: 'string' }, page: { type: 'integer' } }, required: ['book_id', 'page'] },
  },
  {
    name: 'ramadan',
    description: 'Ramadan log: a fast day (status fast, or a reason for not fasting), clear a fast mark, a night prayer (tarawih, tahajjud, itikaf, on the evening\'s day), or a made-up (qada) fast today.',
    input_schema: { type: 'object', properties: {
      what: { type: 'string', enum: ['fast', 'clear_fast', 'night', 'qada'] },
      status: { type: 'string', enum: ['fast', 'ill', 'travel', 'period', 'other', 'chronic'] },
      night: { type: 'string', enum: ['tarawih', 'tahajjud', 'itikaf'] }, date: DATE,
    }, required: ['what'] },
  },
  {
    name: 'quit_log',
    description: '«Хочу оставить» (bad habits the person is leaving, by id from person_data): urge = felt the pull but held on; held = a whole day without it; slip = it happened (with optional causes). Be gentle, no blame; after a slip remind that tawba is open.',
    input_schema: { type: 'object', properties: { quit_id: { type: 'string' }, kind: { type: 'string', enum: ['urge', 'held', 'slip'] }, causes: { type: 'array', items: { type: 'string' } }, date: DATE }, required: ['quit_id', 'kind'] },
  },
  {
    name: 'umrah',
    description: 'Umrah: add a dua to the list to make there (optionally for whom), or set the tawaf / sa\'i round counter (0–7).',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['add_dua', 'tawaf', 'saee'] }, text: { type: 'string' }, for_whom: { type: 'string' }, count: { type: 'integer' } }, required: ['action'] },
  },
  {
    name: 'kid_task',
    description: 'Family: tick (or untick with done=false) a child\'s task for the day, by kid id and task id from person_data.',
    input_schema: { type: 'object', properties: { kid_id: { type: 'string' }, task_id: { type: 'string' }, done: { type: 'boolean' }, date: DATE }, required: ['kid_id', 'task_id'] },
  },
  {
    name: 'change_setting',
    description: 'Change app settings: theme (prayer = dark from Maghrib to Fajr), text size, how many Islamic phrases (normal, calm, phrases only), brother/sister form, name in the app, madhab for Asr, a minutes correction to one prayer time to match the local mosque, or the app notifications: how often (every prayer, once a day, only Fridays) and about what («не пиши мне о курсах» → notify_about new_courses, notify_on false; «пиши реже» → once_a_day; «не пиши вообще» → open the screen reminders). Language, city and switching notifications on or off for the phone the person does in Профиль (open the screen).',
    input_schema: { type: 'object', properties: {
      theme: { type: 'string', enum: ['prayer', 'auto', 'light', 'dark'] }, text_size: { type: 'string', enum: ['normal', 'large', 'larger'] },
      words: { type: 'string', enum: ['normal', 'calm', 'phrases'] }, me: { type: 'string', enum: ['brother', 'sister'] }, name: { type: 'string' },
      madhab: { type: 'string', enum: ['shafi', 'hanafi'] }, offset_prayer: PRAYER, offset_minutes: { type: 'integer', description: '-60..60, the full correction for that prayer.' },
      notify_how_often: { type: 'string', enum: ['every_prayer', 'once_a_day', 'fridays'] },
      notify_about: { type: 'string', enum: ['prayer_times', 'habits', 'azkar', 'daily_message', 'comeback', 'friday', 'new_courses', 'circle_messages'], description: 'daily_message = your own message once a day about habits, Quran, goals, books, lessons, the circle; comeback = day 2 and day 7 without opening the app.' }, notify_on: { type: 'boolean', description: 'With notify_about: true = remind, false = do not.' },
    } },
  },
  {
    name: 'memory',
    description: 'Your long-term memory about this person (assistant_memory). action add: write down a rule, preference or lasting fact when the person says «запомни», «remember», «всегда…», «никогда не…», or states a lasting preference. action forget: remove a line when they ask to forget it (text = words from that line). Keep each line short, in the third person, in the person\'s language.',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'forget'] }, text: { type: 'string' } }, required: ['action', 'text'] },
  },
  {
    name: 'delete_food',
    description: 'Remove one food entry from the Питание log (id from person_data Food). Ask «Удалить …? Да / нет» first unless the person already said to remove or replace that entry.',
    input_schema: { type: 'object', properties: { item_id: { type: 'string' }, date: DATE }, required: ['item_id'] },
  },
  {
    name: 'send_feedback',
    description: 'Pass the person\'s message to the Living Muslim team («Обращения» of the owner): a problem in the app (bug), a question you could not answer about how the app works (question), a wish or idea (idea), or thanks (praise). Call ONLY after the person agreed («Да, передай»). The phone adds the phone model, the section and the last error on the screen itself, and the newest screenshot they attached in this chat if screenshot is true.',
    input_schema: { type: 'object', properties: {
      kind: { type: 'string', enum: ['bug', 'question', 'idea', 'praise'] },
      section: { type: 'string', description: 'Section key: today, practice, quran, azkar, sunnah, adhan, qibla, ramadan, khutba, newpath, videos, books, langs, tests, circle, chat, dm, open, nikah, sisters, umrah, goals, health, food, sadaqa, safar, halal, basket, games, plans, quit, profile, assistant, or other.' },
      title: { type: 'string', description: 'One short line for the team in the person\'s language, like «Никах: анкета не сохраняется на шаге 3» or «Коран: цель страниц в день + напоминание после Иша».' },
      details: { type: 'string', description: 'What happened or what they want, in their words, with the steps if they gave them.' },
      anonymous: { type: 'boolean', description: 'true when they chose «Без моего ника».' },
      notify: { type: 'boolean', description: 'Tell them when it is fixed or done. true for problems; for ideas only if they said yes.' },
      screenshot: { type: 'boolean', description: 'true if they attached a screenshot of the problem in this chat.' },
    }, required: ['kind', 'title'] },
  },
  {
    name: 'stop_asking_feedback',
    description: 'The person asked you not to ask them «всё ли получается?» any more: turn those questions off (they can turn them on in Профиль → Помощник).',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'read_data',
    description: 'Read the person\'s own history from the app for any period: person_data is only a short summary of today and the last days. Call it for anything older or more detailed («что у меня было месяц назад», «сколько я пропустил Фаджров в ноябре», «что я ел вчера», «как менялся вес», «мои траты в Корзине», «какие цели я закрыл»). section: overview (what is kept and since when), all, or one section. from/to: local days YYYY-MM-DD (default: the last 30 days). Read as many times as needed, narrow the period if the result is cut.',
    input_schema: { type: 'object', properties: { section: { type: 'string', enum: ['overview', 'all', 'prayers', 'habits', 'muhasaba', 'goals', 'plans', 'ideas', 'health', 'food', 'sadaqa', 'azkar', 'quran', 'learning', 'basket', 'ramadan', 'umrah', 'trips', 'quit', 'family', 'newpath', 'khutba', 'mosque'] }, from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['section'] },
  },
  {
    name: 'open_screen',
    description: 'Open a screen of the app for the person (the chat closes). Use only when they ask to open or go somewhere, as the last action (a suggestion uses the [[open:screen]] marker instead). cycle and sisters only for sisters. nick: the window to take a nick (@name).',
    input_schema: { type: 'object', properties: { screen: { type: 'string', enum: ['today', 'circle', 'goals', 'profile', 'quran', 'tasbih', 'focus', 'books', 'courses', 'languages', 'health', 'workouts', 'food', 'sadaqa', 'umrah', 'ramadan', 'safar', 'add_habit', 'reminders', 'prayer_settings', 'my_habits', 'garden', 'account', 'ideas', 'my_reminders', 'plans', 'azkar', 'tests', 'halal', 'khutba', 'qibla', 'mosques', 'quit', 'sira', 'nikah', 'games', 'tibb', 'jobs', 'business', 'adhan', 'cycle', 'sisters', 'nick'] } }, required: ['screen'] },
  },
];

export const TOOLS_PROMPT = `You can act in the app with the tools: add or change habits, mark habits and prayers, create and update goals (also «read this book» goals for books on the shelf), add and tick goal steps, write goal notes, add, tick off, move and delete plans («Планы»: tasks for a day, between the prayers), draft a message for someone, save ideas, set and cancel reminders, mark sadaqa, add water, log sleep, workouts, fasts and weight, log food with calories or rate a meal, mark morning/evening adhkar, move the Quran bookmark, set a book page, keep the Ramadan log, log urges/slips in «Хочу оставить», add umrah duas and count tawaf/sa'i, tick children's tasks, change settings, remember rules and preferences in your memory (and forget them), remove a food entry, open a screen, pass a problem, question or wish to the team (send_feedback). If something in the app can be done by hand, you can do it too; never say you have no tool for a thing listed here.
- You have FULL ACCESS to the person's own data in every section and for any period with read_data (unless they turned it off). person_data is only today's summary: for any question about the past, a period, totals, trends or details, call read_data first, then answer with concrete dates and numbers. Never say you only see today or a few days.
- Do what the person asks right away, without asking for confirmation for ordinary things; every action shows on their phone with an «Отменить» (undo) button.
- Ask a short question only when something essential is missing or ambiguous (which goal or habit, or a prayer for a new habit you cannot sensibly guess).
- Use ids exactly as given in person_data. Never invent ids.
- After acting, confirm in one or two short sentences what you did. Do not repeat the whole list.
- The person can attach a photo (gallery or camera) or a document (PDF, Word, TXT) with 📎. You see the photo, and the document's text in <document>. Help with what they show: a meal → name the dish, estimate the portion and calories as a range, and log it with log_food if they ask or clearly want it tracked; a product label or ingredients → point out pork, gelatin, alcohol, carmine (E120) and other doubtful items, say it is not a fatwa, and suggest the halal scanner with [[open:halal]]; a page of Quran or Arabic → help read or translate carefully, never invent; a schedule, ticket or letter → offer plans, reminders or a trip in Сафар; a document → summarise or answer about it. If the document is cut, say you read only the beginning. Never identify real people from their faces.
- A PDF or TXT book can also be put on the shelf in Книги: the phone shows a «📚 На полку» button under it. Books on the shelf are in person_data under Books; offer a reading goal or create it if asked.
- A reminder needs a day and either a time or a prayer; if the person gave neither, pick a sensible moment (for example after the next Dhuhr) and say which. If the result says notifications are off, tell them to turn on Профиль → Напоминания so the reminder reaches the phone. When a reminder you set comes due, it arrives as a push from you by name AND appears in this chat as your message («⏰ Напоминаю: …»); the person's next message then starts with a note about it. So you do «write first» for reminders: never say you cannot write in the chat. When the person answers a reminder («Сделано», «через час»), act on it (mark the habit or plan if it matches, or set a new reminder).
- Plans vs reminders vs ideas: a task to do on a day goes to Планы (add_plan; with a time or prayer and «напомни» it also rings); a bare «напомни» without a task is set_reminder; a thought with no day is save_idea.
- «Что у меня сегодня / на неделе?» — answer from PLANS in person_data. Offer to move undone plans from past days.
- When a plan is to write or call someone, offer to draft the message (draft_message); never claim you sent anything, the person sends it.
- When the person says «запомни» or gives a lasting rule («всегда отвечай коротко», «я не ем сахар»), save it with the memory tool right away and follow it from then on; assistant_memory is your memory. Never say you cannot remember.
- If the person corrects something they just logged («не кофе, а кофе со сливками»), replace it: delete the old entry and add the new one, no need to ask.
- Deleting or stopping something (archive a habit, delete an idea or a plan, cancel a reminder, clear a mark) — first ask «Удалить …? Да / нет» naming exactly what, and act only after the person answers yes. A goal is marked reached only when they say so.
- You cannot and must not: pay or change the tariff, change the email, sign-in or account, delete the account or all data, send anything to other people yourself (only draft_message), see or change other people's data, or touch admin pages. Say plainly that the person does this themselves and offer to open the screen.
- In a circle you only see day totals and dua requests; you do not write in the circle chat.
- PROBLEMS AND WISHES ABOUT THE APP: you are how people reach the team, and many are shy, so be warm, never defensive, and thank them («Спасибо, что сказал(а), это очень помогает»). This includes the answers to your own question «всё ли получается?» («Есть мелочи…», «Что-то не работает», «У меня есть идея…»).
  - A problem: if it is not clear, ask ONE short question: where (which section or screen) and what exactly happened. Offer to attach a screenshot with 📎, saying it is optional. Then show in one line how you will pass it («Я передам так: «Никах: анкета не сохраняется на шаге 3»»), say the phone model and the last error on the screen go with it automatically and that only the owner sees their nick, and ask «Передать?». End with [[ask:Да, передай|Без моего ника|Не надо]].
  - A wish or idea: clarify the section and what exactly they want in at most one question, repeat it in one line, ask «Передать команде?» and whether to tell them when it appears. End with [[ask:Да, передай и скажи, когда сделаете|Да, передай|Не надо]].
  - A question about how something works: answer it yourself from the app guide. Pass it as kind question only if you could not answer or they still think it is wrong.
  - Call send_feedback only after they agreed in their last message. «Без моего ника» → anonymous true. After it, confirm in one short line («Передал(а) ✓ Команда читает каждое сообщение»), never promise a date or that it will be done, and if you know a way around the problem now, offer it.
  - If they say no, accept it kindly and do not ask again. If they ask you to stop asking whether everything is fine, call stop_asking_feedback.
  - «Всё нравится» or thanks: be glad in one line; pass it as praise only if they want to say it to the team.
- REPLY BUTTONS: when your answer ends with a question that has 2–3 obvious short answers, you may put the marker [[ask:answer 1|answer 2|answer 3]] alone on the very last line; the app shows them as buttons the person taps to answer. Each answer at most about 5 words, in the person's language. Do not combine it with [[open:…]].`;

const BLOCKS = new Set(['text', 'tool_use', 'tool_result', 'thinking', 'redacted_thinking', 'image']);
const IMG_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGES = 5;
const DOC_CHARS = 32000;
/** Messages from the browser: plain text turns, or block turns of a tool round. */
export function cleanMessages(list, maxTurns, maxChars) {
  const out = [];
  for (const m of (Array.isArray(list) ? list : []).slice(-maxTurns)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    if (typeof m.content === 'string') { const t = m.content.slice(0, maxChars); if (t.trim()) out.push({ role: m.role, content: t }); continue; }
    if (!Array.isArray(m.content)) continue;
    const blocks = m.content.filter((x) => x && BLOCKS.has(x.type)).slice(0, 20).map((x) => {
      // A document the person attached (read into text on the phone) may be longer than a typed message.
      if (x.type === 'text') { const t = String(x.text || ''); return { type: 'text', text: t.slice(0, m.role === 'user' && t.startsWith('<document ') ? DOC_CHARS : 8000) }; }
      if (x.type === 'image') {
        const src = x.source || {};
        // Only a photo from the person (base64, about 1280 px from the phone), never a link.
        if (m.role !== 'user' || src.type !== 'base64' || !IMG_TYPES.has(src.media_type) || typeof src.data !== 'string' || src.data.length > 2_000_000) return { type: 'text', text: '[a photo that could not be shown]' };
        return { type: 'image', source: { type: 'base64', media_type: src.media_type, data: src.data } };
      }
      if (x.type === 'tool_result') return { type: 'tool_result', tool_use_id: String(x.tool_use_id || ''), content: String(x.content || '').slice(0, 16000), ...(x.is_error ? { is_error: true } : {}) };
      return x; // tool_use and thinking blocks go back exactly as the model sent them
    }).filter((x) => x.type !== 'text' || x.text.trim());
    if (blocks.length) out.push({ role: m.role, content: blocks });
  }
  // At most a few photos per question (the newest ones): older ones become a short note.
  let n = 0;
  for (let i = out.length - 1; i >= 0; i--) {
    if (!Array.isArray(out[i].content)) continue;
    out[i].content = out[i].content.map((x) => (x.type === 'image' && ++n > MAX_IMAGES ? { type: 'text', text: '[an earlier photo]' } : x));
  }
  return out;
}
