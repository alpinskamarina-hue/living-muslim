// The picture, the facts and the screens of a service's page (components/SvcShop.tsx). Facts are only what is true and can be checked.
// A new service: public/svc-page/<id>.webp (the cover), <id>-<n>-ru.webp and -en.webp (real screens), og-<id>-ru.jpg and -en.jpg
// (1200×630, what messengers show under the link) and a line here; the same id in OG of api/_svc.js.
import { LANG, _t } from './i18n';
import { METHODS } from './prayer';
import { SRC as JOB_SRC } from './jobsRules';
import EPS from './siraOpen.json'; // only the open ones: siraList.json has those still being made too

export type Fact = [string, string, string];
export interface Shop { /** the part of the cover that is seen */ pos: string; facts: () => Fact[]; /** the numbers of the screens */ shots: string; /** the screens are in Russian only */ ru?: boolean }
const free = (): Fact => [_t("Цена"), '0 €', _t("навсегда")];
export const SHOP: Record<string, Shop> = {
  prayer: { pos: '50% 72%', facts: () => [[_t("Расчёт"), String(METHODS.length), _t("способов")], [_t("Азан"), _t("Да"), _t("чтец на выбор")], free()], shots: '12' },
  quran: { pos: '50% 66%', facts: () => [[_t("Чтецы"), '240', _t("голосов")], [_t("Без интернета"), _t("Да"), _t("скачай суру")], free()], shots: '123' },
  mosques: { pos: '50% 40%', facts: () => [[_t("Поиск"), _t("50 км"), _t("вокруг тебя")], [_t("Маршрут"), _t("Да"), _t("в один тап")], free()], shots: '' },
  ramadan: { pos: '50% 70%', facts: () => [[_t("Подготовка"), '10', _t("дел до начала")], [_t("Хатм"), _t("План"), _t("на весь месяц")], free()], shots: '134' },
  umrah: { pos: '50% 58%', facts: () => [[_t("Путь"), '6', _t("шагов")], [_t("Знания"), _t("Да"), _t("без интернета")], [_t("Обряды"), '8', _t("по порядку")]], shots: '1234' },
  sadaqa: { pos: '50% 72%', facts: () => [[_t("Видно"), _t("Тебе"), _t("больше никому")], [_t("Комиссия"), '0 €', _t("мы её не берём")], free()], shots: '12' },
  zakat: { pos: '50% 48%', facts: () => [[_t("Нисаб"), _t("85 г"), _t("золота")], [_t("Закят"), _t("2,5%"), _t("от имущества")], free()], shots: '12' },
  safar: { pos: '50% 88%', facts: () => [[_t("Намаз"), '2', _t("ракаата вместо 4")], [_t("Внутри"), '6', _t("разделов")], free()], shots: '1234' },
  arabic: { pos: '50% 78%', facts: () => [[_t("Занятие"), '10', _t("минут в день")], [_t("Курс"), '30', _t("дней")], [_t("Уровень"), 'A1', _t("с нуля")]], shots: '1234' },
  sira: { pos: '50% 52%', facts: () => [[_t("Открыто"), String(Object.keys(EPS).length), _t("серий")], [_t("Всего"), '40', _t("серий")], free()], shots: '123', ru: true },
  nikah: { pos: '50% 88%', facts: () => [[_t("Анкета"), '5', _t("коротких шагов")], [_t("Имя"), _t("Скрыто"), _t("по желанию")], [_t("Вали"), _t("Да"), _t("по выбору сестры")]], shots: '134' },
  basket: { pos: '50% 78%', facts: () => [[_t("Ценник"), _t("Фото"), _t("вместо ввода")], [_t("Список"), _t("Общий"), _t("для семьи")], free()], shots: '13' },
  games: { pos: '50% 13%', facts: () => [], shots: '' }, // its own page: GameShop.tsx
  food: { pos: '50% 62%', facts: () => [[_t("Калории"), _t("Фото"), _t("вместо ввода")], [_t("План"), '7', _t("дней")], [_t("Рецепты"), _t("Халяль"), _t("без запретного")]], shots: '1234' },
  focus: { pos: '50% 68%', facts: () => [[_t("Время"), '10–60', _t("минут или своё")], [_t("Привычка"), _t("Да"), _t("отметишь в конце")], free()], shots: '12' },
  qibla: { pos: '50% 50%', facts: () => [[_t("Компас"), _t("Да"), _t("по телефону")], [_t("Место"), _t("Любое"), _t("весь мир")], free()], shots: '1' },
  azkar: { pos: '50% 72%', facts: () => [[_t("Азкары"), '2', _t("раза в день")], [_t("Перевод"), _t("Да"), _t("и транскрипция")], free()], shots: '12' },
  jobs: { pos: '50% 60%', facts: () => [[_t("Анкета"), _t("1 экран"), _t("без входа")], [_t("Площадки"), String(Object.keys(JOB_SRC).length), _t("со всего мира")], [_t("Поиск"), '0 €', _t("навсегда")]], shots: '1234' },
  business: { pos: '50% 60%', facts: () => [[_t("Ситуации"), '20', _t("из жизни")], [_t("Источники"), _t("Да"), _t("в каждой карточке")], [_t("Договоры"), '4', _t("черновика")]], shots: '1234' },
  tibb: { pos: '50% 66%', facts: () => [[_t("Ситуации"), '20', _t("на каждый день")], [_t("Хадисы"), _t("Да"), _t("с источником")], free()], shots: '1234' },
  dua: { pos: '50% 78%', facts: () => [[_t("Дуа"), '90', _t("с источником")], [_t("Разделы"), '10', _t("на любой случай")], free()], shots: '12' },
  tasbih: { pos: '50% 62%', facts: () => [[_t("Круг"), '100', _t("поминаний")], [_t("Вибрация"), _t("Да"), _t("на 33, 66 и 100")], free()], shots: '1' },
  khutba: { pos: '50% 74%', facts: () => [[_t("Слушает"), '3', _t("языка")], [_t("Звук"), _t("Нет"), _t("не сохраняем")], free()], shots: '1' },
  english: { pos: '50% 62%', facts: () => [[_t("Курс"), '30', _t("дней")], [_t("Занятие"), '10', _t("минут в день")], [_t("Разговор"), '30', _t("ситуаций")]], shots: '1234', ru: true },
  videos: { pos: '50% 62%', facts: () => [[_t("Свой урок"), '5–7', _t("минут")], [_t("Сертификат"), _t("Да"), _t("в конце курса")], [_t("Цена"), '0 €', _t("сейчас")]], shots: '' }, // the pictures of the lessons come from YouTube
  books: { pos: '50% 84%', facts: () => [[_t("Пересказ"), _t("ИИ"), _t("каждой главы")], [_t("Вопросы"), '3', _t("после главы")], [_t("Файлы"), 'PDF', _t("EPUB и TXT")]], shots: '1234' },
  mentor: { pos: '50% 48%', facts: () => [[_t("План"), '7', _t("дней")], [_t("Сервисы"), '16', _t("на выбор")], [_t("Сообщения"), '50', _t("в день")]], shots: '12' },
  new: { pos: '50% 58%', facts: () => [[_t("Путь"), '40', _t("дней")], [_t("Позы намаза"), '8', _t("с картинками")], free()], shots: '123' },
  tests: { pos: '50% 74%', facts: () => [[_t("Тесты"), '3', _t("о себе")], [_t("Время"), '2–3', _t("минуты")], [_t("Ответы"), _t("Тебе"), _t("больше никому")]], shots: '123' },
  halal: { pos: '50% 74%', facts: () => [[_t("Сканер"), _t("Да"), _t("по штрихкоду")], [_t("Состав"), _t("Фото"), _t("если нет в базе")], free()], shots: '12' },
  workout: { pos: '50% 82%', facts: () => [[_t("План"), '7', _t("дней")], [_t("Место"), '3', _t("дом, зал, улица")], [_t("Голос"), _t("Да"), _t("в таймере")]], shots: '124' },
  quit: { pos: '50% 60%', facts: () => [[_t("Видно"), _t("Тебе"), _t("больше никому")], [_t("Помощь"), '10', _t("минут переждать")], free()], shots: '12' },
};

/** The picture messengers show under the link of a service: api/_svc.js gives the same one. */
export const ogPic = (id: string) => (id === 'games' ? `/games-page/og-${LANG === 'en' ? 'en' : 'ru'}.jpg` : `/svc-page/og-${id}-${LANG === 'en' && !SHOP[id].ru ? 'en' : 'ru'}.jpg`);
/** The picture of a service in a chat; undefined = it has none yet. */
export const picOf = (s: string): string | undefined => { const id = s === 'courses' ? 'videos' : s; return SHOP[id] ? ogPic(id) : undefined; };

/** /app/?go=svc&s=<id>: a friend's link opens the page of that service in «Сервисы» (components/Services.tsx reads it once). */
let want: string | undefined;
export const askSvc = (id: string) => { want = id; window.dispatchEvent(new Event('lm-svc-page')); };
export const takeSvc = () => { const w = want; want = undefined; return w; };
