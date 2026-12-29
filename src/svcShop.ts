// The picture, the facts and the screens of a service's page (components/SvcShop.tsx). Facts are only what is true and can be checked.
// A new service: public/svc-page/<id>.webp (the cover), <id>-<n>-ru.webp and -en.webp (real screens), og-<id>-ru.jpg and -en.jpg
// (1200×630, what messengers show under the link) and a line here; the same id in OG of api/_svc.js.
import { LANG, _t } from './i18n';
import { METHODS } from './prayer';
import EPS from './siraList.json';

export type Fact = [string, string, string];
export interface Shop { /** the part of the cover that is seen */ pos: string; facts: () => Fact[]; /** the numbers of the screens */ shots: string; /** the screens are in Russian only */ ru?: boolean }
const free = (): Fact => [_t("Цена"), '0 €', _t("навсегда")];
export const SHOP: Record<string, Shop> = {
  prayer: { pos: '50% 34%', facts: () => [[_t("Расчёт"), String(METHODS.length), _t("способов")], [_t("Азан"), _t("Да"), _t("чтец на выбор")], free()], shots: '12' },
  quran: { pos: '50% 42%', facts: () => [[_t("Чтецы"), '240', _t("голосов")], [_t("Без интернета"), _t("Да"), _t("скачай суру")], free()], shots: '123' },
  mosques: { pos: '50% 26%', facts: () => [[_t("Поиск"), _t("50 км"), _t("вокруг тебя")], [_t("Маршрут"), _t("Да"), _t("в один тап")], free()], shots: '' },
  ramadan: { pos: '50% 9%', facts: () => [[_t("Подготовка"), '10', _t("дел до начала")], [_t("Хатм"), _t("План"), _t("на весь месяц")], free()], shots: '134' },
  umrah: { pos: '50% 40%', facts: () => [[_t("Путь"), '6', _t("шагов")], [_t("Знания"), _t("Да"), _t("без интернета")], [_t("Обряды"), '8', _t("по порядку")]], shots: '1234' },
  sadaqa: { pos: '50% 62%', facts: () => [[_t("Видно"), _t("Тебе"), _t("больше никому")], [_t("Комиссия"), '0 €', _t("мы её не берём")], free()], shots: '12' },
  zakat: { pos: '50% 78%', facts: () => [[_t("Нисаб"), _t("85 г"), _t("золота")], [_t("Закят"), _t("2,5%"), _t("от имущества")], free()], shots: '12' },
  safar: { pos: '50% 42%', facts: () => [[_t("Намаз"), '2', _t("ракаата вместо 4")], [_t("Внутри"), '6', _t("разделов")], free()], shots: '1234' },
  arabic: { pos: '50% 46%', facts: () => [[_t("Занятие"), '10', _t("минут в день")], [_t("Курс"), '30', _t("дней")], [_t("Уровень"), 'A1', _t("с нуля")]], shots: '1234' },
  sira: { pos: '50% 30%', facts: () => [[_t("Открыто"), String(Object.keys(EPS).length), _t("серий")], [_t("Всего"), '40', _t("серий")], free()], shots: '123', ru: true },
  nikah: { pos: '50% 26%', facts: () => [[_t("Анкета"), '5', _t("коротких шагов")], [_t("Имя"), _t("Скрыто"), _t("по желанию")], [_t("Вали"), _t("Да"), _t("по выбору сестры")]], shots: '134' },
  basket: { pos: '50% 54%', facts: () => [[_t("Ценник"), _t("Фото"), _t("вместо ввода")], [_t("Список"), _t("Общий"), _t("для семьи")], free()], shots: '13' },
  games: { pos: '50% 13%', facts: () => [], shots: '' }, // its own page: GameShop.tsx
  food: { pos: '50% 48%', facts: () => [[_t("Калории"), _t("Фото"), _t("вместо ввода")], [_t("План"), '7', _t("дней")], [_t("Рецепты"), _t("Халяль"), _t("без запретного")]], shots: '1234' },
  focus: { pos: '50% 50%', facts: () => [[_t("Время"), '10–60', _t("минут или своё")], [_t("Привычка"), _t("Да"), _t("отметишь в конце")], free()], shots: '12' },
};

/** The picture messengers show under the link of a service: api/_svc.js gives the same one. */
export const ogPic = (id: string) => (id === 'games' ? `/games-page/og-${LANG === 'en' ? 'en' : 'ru'}.jpg` : `/svc-page/og-${id}-${LANG === 'en' && !SHOP[id].ru ? 'en' : 'ru'}.jpg`);
/** The picture of a service in a chat; undefined = it has none yet. */
export const picOf = (s: string): string | undefined => { const id = s === 'courses' ? 'videos' : s; return SHOP[id] ? ogPic(id) : undefined; };

/** /app/?go=svc&s=<id>: a friend's link opens the page of that service in «Сервисы» (components/Services.tsx reads it once). */
let want: string | undefined;
export const askSvc = (id: string) => { want = id; window.dispatchEvent(new Event('lm-svc-page')); };
export const takeSvc = () => { const w = want; want = undefined; return w; };
