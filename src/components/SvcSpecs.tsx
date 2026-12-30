// What each service shares (wave 1): the card the friend sees, the message and the address. Used on the
// service pages (/prayer, /qibla, /zakat) and inside the app (Profile → Азан, Кибла, Садака → Закят).
// A person's own numbers (zakat amounts, test answers) never go into a card.
import type { Settings } from '../types';
import { ANCHORS, ANCHOR_LABEL } from '../types';
import type { DayTimes } from '../prayer';
import { hhmm } from '../dates';
import { LANG, LOC, _t, _tj, nw } from '../i18n';
import { SHARE_URL } from '../plan';
import { gamesPic, type ShareKey, type ShareSpec } from './SvcShare';
import { META } from '../svcStore';
import { ogPic, SHOP } from '../svcShop';

const cityOf = (s: Settings) => String(s.place || '').split(',')[0].trim();
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };

/** Today's five prayer times for the person's place; the link carries the place so the preview shows them. */
export function prayerSpec(s: Settings, times: DayTimes): ShareSpec {
  const city = cityOf(s);
  const day = new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'long' }).format(new Date());
  const zone = tz();
  const q: Record<string, string> = zone ? { c: city.slice(0, 40), lat: s.lat.toFixed(2), lng: s.lng.toFixed(2), tz: zone, m: s.method, z: s.madhab } : {};
  return {
    s: 'prayer', q, sec: 'prayer', kick: _t("Время намаза"), foot: _t("Время для твоего города"),
    body: (
      <>
        <b className="sv-pc-h">{city ? `${city} · ${day}` : day}</b>
        <span className="sv-pc-times">
          {ANCHORS.map((a) => <span key={a}><small>{ANCHOR_LABEL[a].ru}</small><b>{hhmm(times[a])}</b></span>)}
        </span>
      </>
    ),
    text: city ? _tj("Время намаза в городе {0} на сегодня. Для своего города посмотри здесь:", city) : _t("Время намаза на сегодня. Для своего города посмотри здесь:"),
  };
}

export function qiblaSpec(): ShareSpec {
  return {
    s: 'qibla', sec: 'qibla', kick: _t("Кибла"), foot: _t("Кибла из любого места"),
    body: <><b className="sv-pc-h">{_t("Где кибла? Компас прямо в телефоне")}</b><small>{_t("Направление на Каабу из любого места. Без входа.")}</small></>,
    text: _t("Кибла из любого места, компас прямо в телефоне:"),
  };
}

export function mosquesSpec(): ShareSpec {
  return {
    s: 'mosques', sec: 'mosques', kick: _t("Мечети рядом"), foot: _t("Карта · рейтинг · часы работы"),
    body: <><b className="sv-pc-h">{_t("Мечети рядом с тобой")}</b><small>{_t("Карта, часы работы и маршрут. Без входа.")}</small></>,
    text: _t("Мечети рядом на карте: часы работы, рейтинг и маршрут. Открой, и увидишь ближайшие к тебе:"),
  };
}

export function zakatSpec(): ShareSpec {
  return {
    s: 'zakat', sec: 'sadaqa', kick: _t("Закят"), foot: _t("Цифры видишь только ты"), niyyah: true,
    body: <><b className="sv-pc-h">{_t("Посчитай свой закят за минуту")}</b><small>{_t("Нисаб по золоту или серебру. Твои суммы в карточку не попадают.")}</small></>,
    text: _t("Удобный калькулятор закята: нисаб по золоту или серебру, всё считает сам. Цифры видишь только ты:"),
  };
}

/** «Дуа» as a whole: what a friend gets from «Сервисы». */
export function duaSpec(): ShareSpec {
  return {
    s: 'dua', sec: 'dua', kick: _t("Дуа"), foot: _t("Дуа на каждый случай"),
    body: <><b className="sv-pc-h">{_t("90 дуа на каждый случай")}</b><small>{_t("Арабский, транскрипция, перевод и источник. Без входа.")}</small></>,
    text: _t("Дуа на каждый случай: арабский, транскрипция, перевод и источник:"),
  };
}

/** «Работа» as a whole. */
export function jobsSpec(): ShareSpec {
  return {
    s: 'jobs', sec: 'jobs', kick: _t("Работа"), foot: _t("Вакансии и фриланс"),
    body: <><b className="sv-pc-h">{_t("Работа без харама и обмана")}</b><small>{_t("От сантехника до дизайнера. Поиск бесплатный, без входа.")}</small></>,
    text: _t("Вакансии и фриланс без харама и обмана, от сантехника до дизайнера. Поиск бесплатный:"),
  };
}

/** «Исламский бизнес» as a whole. */
export function businessSpec(): ShareSpec {
  return {
    s: 'business', sec: 'business', kick: _t("Исламский бизнес"), foot: _t("Что можно, чего нельзя и как исправить"),
    body: <><b className="sv-pc-h">{_t("Что делать, если сделка вызывает вопрос")}</b><small>{_t("20 ситуаций с источниками, проверка сделки и черновики договоров.")}</small></>,
    text: _t("Кредит, рассрочка, партнёр, акции: что можно по исламу, чего нельзя и как исправить сделку:"),
  };
}

/** «Медицина Пророка ﷺ» as a whole. */
export function tibbSpec(): ShareSpec {
  return {
    s: 'tibb', sec: 'tibb', kick: _t("Медицина Пророка ﷺ"), foot: _t("Когда к врачу, сунна и дуа"),
    body: <><b className="sv-pc-h">{_t("Что делать, если дома кто-то заболел")}</b><small>{_t("20 ситуаций, каждый хадис с источником. Без входа.")}</small></>,
    text: _t("Если дома кто-то заболел: когда к врачу, что советовал Пророк ﷺ и какую дуа читать:"),
  };
}

// ───── Wave 2: Quran, azkar, khutba, courses, «Новый путь» ─────

/** A surah, or one ayah of it (the card shows the Arabic and the translation; the picture draws them too). */
export function quranSpec(n: number, name: string, a?: number, ar?: string, tr?: string): ShareSpec {
  const ref = a ? `${n}:${a}` : String(n);
  return {
    s: 'quran', k: a ? `${n}/${a}` : String(n), sec: 'quran', head: a ? _t("Поделиться аятом") : _t("Поделиться сурой"), niyyah: true,
    kick: a ? `${_t("Коран")} · ${ref}` : `${_t("Коран")} · ${_tj("сура {0}", n)}`,
    foot: a ? _tj("Сура «{0}», аят {1}", name, a) : _tj("Сура «{0}»", name),
    body: (
      <>
        {ar && <b className="sv-pc-ar" lang="ar" dir="rtl">{ar.length > 220 ? `${ar.slice(0, 218)}…` : ar}</b>}
        {!ar && <b className="sv-pc-h">{name}</b>}
        {tr && <small>{tr.length > 200 ? `${tr.slice(0, 198)}…` : tr}</small>}
      </>
    ),
    text: a ? `${tr ? `«${tr.length > 160 ? `${tr.slice(0, 158)}…` : tr}» ` : ''}(${_tj("Коран {0}", ref)}). ${_t("Читать и слушать дальше:")}`
      : _tj("Сура «{0}» с переводом смыслов и чтецом:", name),
  };
}

export function quranHomeSpec(): ShareSpec {
  return {
    s: 'quran', sec: 'quran', kick: _t("Коран"), foot: _t("Читай и слушай бесплатно"), niyyah: true,
    body: <><b className="sv-pc-h">{_t("Коран с переводом и 240 чтецами")}</b><small>{_t("114 сур, перевод смыслов и транскрипция. Без входа.")}</small></>,
    text: _t("Коран с переводом смыслов, транскрипцией и 240 чтецами, бесплатно:"),
  };
}

/** «Напомнить другу»: the morning or evening set. */
export function azkarSpec(part: 'm' | 'e'): ShareSpec {
  const t = part === 'm' ? _t("Утренние азкары") : _t("Вечерние азкары");
  return {
    s: 'azkar', q: { p: part }, sec: 'azkar', head: _t("Напомнить другу"), kick: _t("Азкары"), foot: _t("5 минут утром и вечером"), niyyah: true,
    body: <><b className="sv-pc-h">{`${t} · ${_t("5 минут")}`}</b><small>{_t("С транскрипцией и переводом, счётчик нажатием. Без входа.")}</small></>,
    text: part === 'm' ? _t("Напоминаю про утренние азкары, тут всё по порядку со счётчиком:") : _t("Напоминаю про вечерние азкары, тут всё по порядку со счётчиком:"),
  };
}

export function khutbaSpec(): ShareSpec {
  return {
    s: 'khutba', sec: 'khutba', kick: _t("Перевод хутбы"), foot: _t("Понимай каждую джуму"),
    body: <><b className="sv-pc-h">{_t("Перевод хутбы прямо в мечети")}</b><small>{_t("Телефон слушает имама и показывает перевод текстом.")}</small></>,
    text: _t("Если не понимаешь хутбу на арабском: телефон слушает имама и показывает перевод текстом."),
  };
}

export function coursesSpec(): ShareSpec {
  return {
    s: 'courses', sec: 'videos', kick: _t("Курсы"), foot: _t("Первый урок без входа"),
    body: <><b className="sv-pc-h">{_t("Курсы по исламу и жизни")}</b><small>{_t("Короткие видеоуроки с заметками и тестами. Бесплатно.")}</small></>,
    text: _t("Бесплатные курсы: сира, история пророков, намаз, бизнес, здоровье. Короткие уроки с тестами:"),
  };
}

export function courseSpec(id: string, title: string, lessons?: number): ShareSpec {
  return {
    s: 'course', k: id, sec: 'videos', head: _t("Позвать друга на курс"), kick: _t("Курс"), foot: _t("Первый урок без входа"),
    body: <><b className="sv-pc-h">{title}</b><small>{lessons ? _tj("{0} уроков · с тестом в конце · бесплатно", lessons) : _t("Видеоуроки с тестом в конце · бесплатно")}</small></>,
    text: _tj("Давай пройдём курс «{0}» вместе? Первый урок открыт:", title),
  };
}

export function newPathSpec(): ShareSpec {
  return {
    s: 'new', sec: 'newpath', head: _t("Отправить тому, кто недавно пришёл в ислам"), kick: _t("Новый путь"), foot: _t("По одному шагу в день"),
    body: <><b className="sv-pc-h">{_t("Новый путь · 40 маленьких шагов")}</b><small>{_t("Для тех, кто недавно принял ислам. Спокойно и без спешки.")}</small></>,
    text: _t("Здесь спокойно и по шагу в день: шахада, чистота, омовение, первый намаз. Может пригодиться:"),
  };
}

// ───── Wave 3 (04.12.2026): food, umrah, the family list, books ─────

/** Calories by photo: only an invitation, never the person's own meals. */
export function foodSpec(): ShareSpec {
  return {
    s: 'food', sec: 'food', head: _t("Посоветовать другу"), kick: _t("Калории по фото"), foot: _t("Ккал, белки, жиры, углеводы"),
    body: <><b className="sv-pc-h">{_t("Сфотографируй еду и узнай калории")}</b><small>{_t("По одной фотографии тарелки. Штрихкод без входа.")}</small></>,
    text: _t("Попробуй, считает калории по фото тарелки:"),
  };
}

export function umrahSpec(): ShareSpec {
  return {
    s: 'umrah', sec: 'umrah', head: _t("Отправить гид тому, кто едет"), kick: _t("Умра"), foot: _t("Обряды шаг за шагом"), niyyah: true,
    body: <><b className="sv-pc-h">{_t("Умра шаг за шагом")}</b><small>{_t("Ихрам, таваф и саи со счётчиком кругов, свои дуа. Без входа.")}</small></>,
    text: _t("Гид по умре: обряды по шагам и счётчик кругов тавафа и саи. Пригодится в Мекке:"),
  };
}

/** The family list: who invites and how many lines, never the lines themselves. */
export function basketSpec(code: string, name: string, count: number): ShareSpec {
  return {
    s: 'basket', k: code, sec: 'basket', head: _t("Позвать в общий список"), kick: _t("Покупки"), foot: _t("Все видят сразу"),
    body: <><b className="sv-pc-h">{name ? _tj("{0} зовёт в общий список покупок", name) : _t("Общий список покупок")}</b><small>{_tj("{0} поз. · отмечай, что купил", count)}</small></>,
    text: _t("Добавил тебя в наш список покупок:"),
  };
}

/** «Главное» of a chapter: the book's title and up to three points go into the picture; no text of the book. */
export function booksSpec(title: string, chapter: string, points: string[]): ShareSpec {
  const pts = points.slice(0, 3).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 140));
  return {
    // The chapter's points need the service page's own preview, so this link opens /books/app (the landing at /books is static).
    s: 'books', k: 'app', sec: 'books', head: _t("Поделиться главным"), kick: _t("Книги"), foot: _t("Главное из главы"),
    q: { t: title.slice(0, 80), c: chapter.slice(0, 80), p: pts.join('\n') },
    body: <><b className="sv-pc-h">{_tj("{0} мысли из «{1}»", pts.length, title)}</b><small>{pts.map((x, i) => `${i + 1}. ${x}`).join(' ')}</small></>,
    text: _tj("Главное из «{0}», {1}:", title, chapter),
  };
}

export function booksHomeSpec(): ShareSpec {
  return {
    s: 'books', sec: 'books', kick: _t("Книги"), foot: _t("Свои книги, пересказ по желанию"),
    body: <><b className="sv-pc-h">{_t("Читай свои книги, пересказ глав по желанию")}</b><small>{_t("PDF, EPUB, TXT. Файл остаётся на телефоне.")}</small></>,
    text: _t("Удобная читалка для своих книг, можно с пересказом глав:"),
  };
}

// ───── Wave 4 (04.12.2026): Ramadan, Arabic, the workout, the assistant ─────

/** «Рамадан через N дней» (or «день N»): the link carries the place, so the picture shows the friend's times for it. */
export function ramadanSpec(s: Settings, r: { state: 'now' | 'past' | 'next'; daysTo: number; day: number | null; suhoor: Date; iftar: Date }): ShareSpec {
  const city = cityOf(s);
  const zone = tz();
  const q: Record<string, string> = zone ? { c: city.slice(0, 40), lat: s.lat.toFixed(2), lng: s.lng.toFixed(2), tz: zone, m: s.method, z: s.madhab } : {};
  const head = r.state === 'now' && r.day ? _tj("Рамадан · день {0}", r.day) : r.state === 'next' ? _tj("Рамадан через {0}", nw(LANG, r.daysTo, ['день', 'дня', 'дней'], ['day', 'days'])) : _t("Рамадан");
  return {
    s: 'ramadan', q, sec: 'ramadan', head: _t("Поделиться"), kick: _t("Рамадан"), foot: _t("Время сухура и ифтара для твоего города"), niyyah: true,
    body: (
      <>
        <b className="sv-pc-h">{head}</b>
        <small>{city ? `${city} · ` : ''}{_tj("сухур до {0} · ифтар {1}", hhmm(r.suhoor), hhmm(r.iftar))}</small>
      </>
    ),
    text: r.state === 'next' ? _tj("До Рамадана {0}, давай готовиться вместе 🌙 Время сухура и ифтара для своего города тут:", nw(LANG, r.daysTo, ['день', 'дня', 'дней'], ['day', 'days']))
      : r.state === 'now' ? _t("Время сухура и ифтара для своего города, отметка постов и хатм:") : _t("Рамадан в Living Muslim: время сухура и ифтара, посты и хатм:"),
  };
}

export function arabicSpec(): ShareSpec {
  return {
    s: 'arabic', sec: 'arabic', head: _t("Позвать учить вместе"), kick: _t("Арабский по дням"), foot: _t("10 минут в день, со звуком"),
    body: <><b className="sv-pc-h">{_t("Учу арабский по 10 минут в день")}</b><small>{_t("Фусха A1: фразы со звуком и транскрипцией. Первые 3 дня без входа.")}</small></>,
    text: _t("Учу арабский по 10 минут в день, со звуком и транскрипцией. Давай вместе?"),
  };
}

export function englishSpec(): ShareSpec {
  return {
    s: 'english', sec: 'english', head: _t("Позвать учить вместе"), kick: _t("Английский по дням"), foot: _t("10 минут в день, со звуком"),
    body: <><b className="sv-pc-h">{_t("Учу английский по 10 минут в день")}</b><small>{_t("Разговорный A1: фразы со звуком, диалоги, «Говори». Первые 3 дня без входа.")}</small></>,
    text: _t("Учу английский по 10 минут в день: фразы со звуком, диалоги, разговор вслух. Давай вместе?"),
  };
}

export function workoutSpec(): ShareSpec {
  return {
    s: 'workout', sec: 'health', head: _t("Тренируйся со мной"), kick: _t("Тренировка дня"), foot: _t("Дома, без инвентаря"),
    body: <><b className="sv-pc-h">{_t("Тренировка дома за 10–15 минут")}</b><small>{_t("Таймер, голос и картинки «как правильно». Без входа.")}</small></>,
    text: _t("Тренируйся со мной: 10–15 минут дома, таймер и голос подскажут:"),
  };
}

export function askSpec(): ShareSpec {
  return {
    s: 'ask', sec: 'assistant', kick: _t("Помощник"), foot: _t("Ответы ИИ, не фетва"),
    body: <><b className="sv-pc-h">{_t("Спроси помощника Living Muslim")}</b><small>{_t("Намаз, Коран, привычки, Рамадан. Юсуф для братьев, Марьям для сестёр.")}</small></>,
    text: _t("Можно спросить помощника про намаз, Коран, привычки или Рамадан:"),
  };
}

// ───── The app's «Сервисы» tab (04.12.2026): the scanner and the whole list ─────

export function halalSpec(): ShareSpec {
  return {
    s: 'halal', sec: 'halal', kick: _t("Халяль-сканер"), foot: _t("Штрихкод в магазине"), noPic: true,
    body: <><b className="sv-pc-h">{_t("Есть ли в продукте запрещённое?")}</b><small>{_t("Наведи камеру на штрихкод и узнай за секунду. Без входа.")}</small></>,
    text: _t("Проверяю продукты на халяль по штрихкоду, удобно в магазине:"),
  };
}

export function servicesSpec(): ShareSpec {
  return {
    s: 'services', sec: 'services', head: _t("Поделиться всеми сервисами"), kick: _t("Сервисы"), foot: _t("Бесплатно, без входа"), noPic: true,
    body: <><b className="sv-pc-h">{_t("Время намаза, кибла, Коран, халяль-сканер")}</b><small>{_t("И ещё много полезного для мусульманина. Открывается без регистрации.")}</small></>,
    text: _t("Полезные сервисы для мусульманина: время намаза, кибла, Коран, халяль-сканер и другое. Без регистрации:"),
  };
}

/** Профиль → «Твои ссылки» → «Пригласить друга»: the app itself, by my own link. */
export function inviteSpec(): ShareSpec {
  return {
    s: 'services', sec: 'reflinks', head: _t("Пригласить друга"), kick: _t("Приглашение"), foot: _t("Бесплатно"), noPic: true, noName: true, noIn: true, url: SHARE_URL,
    body: <><b className="sv-pc-h">{_t("Намаз, привычки и круг близких")}</b><small>{_t("Всё вокруг пяти намазов: время, Коран, цели и свой круг.")}</small></>,
    text: _t("Я держу намазы и привычки в Living Muslim, а близкие в круге помогают не бросать. Попробуй:"),
  };
}

// ───── «Поделиться» в момент результата (05.12.2026): only numbers in the link, the words are the server's ─────

/** After a workout: «3 из 4 на этой неделе». */
export function workoutResSpec(wn: number, goal: number): ShareSpec {
  const h = _tj("{0} из {1} тренировок на этой неделе", wn, goal);
  return {
    ...workoutSpec(), k: 'app', q: { rw: `${wn}-${goal}` }, head: _t("Поделиться тренировкой"),
    body: <><b className="sv-pc-h">{h}</b><small>{_t("12 минут дома, таймер и голос. Попробуй сам, без входа.")}</small></>,
    text: _tj("{0}, по 12 минут дома. Попробуй со мной:", h),
  };
}

/** A round streak in Arabic or English: 3, 7 or 30 days in a row. */
export function langResSpec(lang: 'ar' | 'en', n: number): ShareSpec {
  const base = lang === 'ar' ? arabicSpec() : englishSpec();
  const days = (k: number) => nw(LANG, k, ['день', 'дня', 'дней'], ['day', 'days']);
  const h = lang === 'ar' ? _tj("{0} арабского подряд", days(n)) : _tj("{0} английского подряд", days(n));
  return {
    ...base, q: { rs: String(n) }, head: _t("Поделиться серией"),
    body: <><b className="sv-pc-h">{h}</b><small>{_t("Урок 10 минут в день, первые 3 дня без входа.")}</small></>,
    text: _tj("{0}, по 10 минут в день. Давай вместе?", h),
  };
}

/** «Готовность к умре: 80%» (only the percent, never the answers). */
export function umrahTestResSpec(pct: number): ShareSpec {
  const h = _tj("Готовность к умре: {0}%", pct);
  return {
    s: 'test', k: 'umrah', q: { rp: String(pct) }, sec: 'test-umrah', head: _t("А сколько у друга?"), kick: _t("Тест"), foot: _t("Пройди тест за 3 минуты"),
    body: <><b className="sv-pc-h">{h}</b><small>{_t("12 вопросов, 3 минуты. Без ответов, только процент.")}</small></>,
    text: _tj("У меня {0}. А сколько у тебя? Тест за 3 минуты:", h),
  };
}

/** A circle finished the whole Quran: an invitation to start one, nobody's own count. */
export function khatmDoneSpec(): ShareSpec {
  return {
    ...quranHomeSpec(), q: { kh: '1' }, head: _t("Позвать на следующий хатм"),
    body: <><b className="sv-pc-h">{_t("Наш круг прочитал Коран целиком")}</b><small>{_t("Начни хатм со своими: каждый берёт свободные джузы.")}</small></>,
    text: _t("Наш круг прочитал Коран целиком, альхамдулиллях. Начни хатм со своими, каждый берёт свободные джузы:"),
  };
}

// ───── Никах отдельным сервисом (05.12.2026): only the service, a test or the questions are shared, never a profile ─────

export function nikahSpec(): ShareSpec {
  return {
    s: 'nikah', sec: 'nikah', head: _t("Поделиться сервисом"), kick: _t("Никах"), foot: _t("Анкеты рядом, вали по выбору"),
    body: <><b className="sv-pc-h">{_t("Никах через семью и своих людей")}</b><small>{_t("Без фото и переписки с незнакомыми. Путь по сунне, тест, вопросы для встречи семей.")}</small></>,
    text: _t("Путь к никаху по сунне: через вали и своих людей, без фото и переписки с незнакомыми:"),
  };
}

export function nikahTestSpec(): ShareSpec {
  return {
    s: 'nikah', k: 'test', sec: 'nikah', head: _t("Отправить тест"), kick: _t("Тест"), foot: _t("12 вопросов, итог видишь только ты"),
    body: <><b className="sv-pc-h">{_t("Готов ли я к никаху?")}</b><small>{_t("Вера, характер, дом, деньги, семья. 3 минуты.")}</small></>,
    text: _t("Пройди тест «Готов ли я к никаху?», 12 вопросов, итог видишь только ты:"),
  };
}

export function nikahQSpec(): ShareSpec {
  return {
    s: 'nikah', k: 'questions', sec: 'nikah', head: _t("Поделиться списком"), kick: _t("Никах"), foot: _t("Для встречи семей"),
    body: <><b className="sv-pc-h">{_t("Вопросы для встречи семей")}</b><small>{_t("Что важно обсудить до никаха: намаз, жильё, дети, работа, родители.")}</small></>,
    text: _t("Что важно спросить на встрече семей перед никахом:"),
  };
}

// ───── Детские игры (29.12.2026, Ильгиз): the link leads to the page for parents /games, with its picture ─────

export function gamesSpec(): ShareSpec {
  return {
    s: 'games', sec: 'games', noName: true, head: _t("Поделиться игрой"), pic: gamesPic(), kick: _t("Детские игры"), foot: _t("Бесплатно, без рекламы и музыки"),
    body: <><b className="sv-pc-h">{_t("«Город света»: город, который зажигает твой ребёнок")}</b><small>{_t("Исламская 3D-игра для детей 6–9 лет.")}</small></>,
    text: _t("Ас-саляму алейкум! Смотри, 3D-игра для детей: построить мечеть, сад и целый город света. Бесплатно и без рекламы:"),
  };
}

// ───── Every service of the store (30.12.2026, Ильгиз: «везде единый стандарт») ─────

/** Services with a public page of their own; the rest are shared by /s/<id>, which opens them in the app (api/_svc.js svcGo). */
const OWN: Record<string, ShareKey> = { sira: 'sira', azkar: 'azkar', basket: 'basket', videos: 'courses', books: 'books' };
const WORSHIP = new Set(['sira', 'azkar', 'tasbih', 'sadaqa', 'safar']);

/** «Поделиться» of a service that had no words of its own: its name and its line in the store, nothing about the person. */
export function shopSpec(id: string, title: string): ShareSpec {
  const m = META[id], own = OWN[id];
  return {
    s: own ?? 's', k: own ? undefined : id, sec: id, noName: true, noPic: !SHOP[id], niyyah: WORSHIP.has(id), head: _t("Поделиться сервисом"), kick: title, foot: _t("Бесплатно в Living Muslim"),
    body: <><b className="sv-pc-h">{m.pitch()}</b><small>{m.inside().slice(0, 2).join('. ')}</small></>,
    text: `${title}. ${m.pitch()}:`,
  };
}

/** The picture of the service over the words, the one messengers show; not where the card has the friend's own times. */
export const withPic = (id: string, sp: ShareSpec): ShareSpec => (SHOP[id] && !sp.q && !sp.pic ? { ...sp, pic: ogPic(id), noPic: false } : sp);
