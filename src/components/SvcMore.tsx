// «Тебе может пригодиться» at the foot of every service page (mockup approved 04.12.2026): two services that fit
// this page (four took too much room, owner 06.12.2026), as tiles with an icon and a short line, and one button to
// /services. Replaced 19 equal pill links.
import { LANG, _t, _tj } from '../i18n';
import { PIcon } from './PIcon';
import { track } from '../usage';

type K = 'prayer' | 'qibla' | 'mosques' | 'ramadan' | 'quran' | 'azkar' | 'dua' | 'tibb' | 'jobs' | 'business' | 'arabic' | 'english' | 'ask' | 'workout' | 'zakat' | 'umrah' | 'food' | 'books' | 'basket' | 'test' | 'courses' | 'new' | 'khutba' | 'halal' | 'nikah';

const INFO: Record<K, { ic: string; t: () => string; s: () => string; p?: string }> = {
  prayer: { ic: 'clock', t: () => _t("Время намаза"), s: () => _t("Для твоего города") },
  qibla: { ic: 'compass', t: () => _t("Кибла"), s: () => _t("Компас из любого места") },
  mosques: { ic: 'arch', t: () => _t("Мечети рядом"), s: () => _t("На карте, с дорогой") },
  ramadan: { ic: 'moon', t: () => _t("Рамадан"), s: () => _t("Сухур и ифтар") },
  quran: { ic: 'book', t: () => _t("Коран"), s: () => _t("С переводом и чтецами") },
  azkar: { ic: 'sun', t: () => _t("Азкары"), s: () => _t("Утро и вечер") },
  dua: { ic: 'hands', t: () => _t("Дуа"), s: () => _t("На каждый случай") },
  jobs: { ic: 'work', t: () => _t("Работа"), s: () => _t("Вакансии и фриланс без обмана") },
  tibb: { ic: 'leaf', t: () => _t("Медицина Пророка ﷺ"), s: () => _t("Если дома кто-то заболел") },
  business: { ic: 'coins', t: () => _t("Исламский бизнес"), s: () => _t("Если сделка вызывает вопрос") },
  arabic: { ic: 'lang', t: () => _t("Арабский по дням"), s: () => _t("10 минут в день") },
  english: { ic: 'lang', t: () => _t("Английский по дням"), s: () => _t("10 минут в день") },
  ask: { ic: 'chat', t: () => _t("Помощник"), s: () => _t("Спроси о намазе и Коране") },
  workout: { ic: 'dumbbell', t: () => _t("Тренировка дня"), s: () => _t("10–15 минут дома") },
  zakat: { ic: 'scale', t: () => _t("Закят"), s: () => _t("Посчитать за минуту") },
  umrah: { ic: 'kaaba', t: () => _t("Умра"), s: () => _t("Обряды по шагам") },
  food: { ic: 'apple', t: () => _t("Калории по фото"), s: () => _t("Сфотографируй тарелку") },
  books: { ic: 'books', t: () => _t("Книги"), s: () => _t("Читалка и пересказ") },
  basket: { ic: 'cart', t: () => _t("Покупки"), s: () => _t("Список с бюджетом") },
  test: { ic: 'test', t: () => _t("Тесты"), s: () => _t("3 минуты о себе"), p: 'test/umrah' },
  courses: { ic: 'play', t: () => _t("Курсы"), s: () => _t("Уроки и сертификат") },
  new: { ic: 'sunrise', t: () => _t("Новый путь"), s: () => _t("Для новых мусульман") },
  khutba: { ic: 'mic', t: () => _t("Перевод хутбы"), s: () => _t("Живой текст в мечети") },
  halal: { ic: 'scan', t: () => _t("Халяль-сканер"), s: () => _t("Штрихкод в магазине") },
  nikah: { ic: 'rings', t: () => _t("Никах"), s: () => _t("Анкеты рядом, вали по выбору") },
};

/** Neighbours for each page, best first: the first two are shown (the rest stand in if one is the page itself). */
const NEAR: Record<string, K[]> = {
  prayer: ['qibla', 'mosques', 'ramadan', 'quran'],
  qibla: ['prayer', 'mosques', 'quran', 'azkar'],
  mosques: ['prayer', 'qibla', 'khutba', 'quran'],
  ramadan: ['prayer', 'quran', 'zakat', 'azkar'],
  quran: ['azkar', 'arabic', 'courses', 'books'],
  azkar: ['dua', 'quran', 'prayer', 'arabic', 'ask'],
  dua: ['azkar', 'tibb', 'quran', 'prayer', 'ask'],
  jobs: ['english', 'courses', 'halal', 'ask'],
  tibb: ['dua', 'azkar', 'quran', 'ask'],
  business: ['zakat', 'dua', 'books', 'ask'],
  arabic: ['english', 'quran', 'courses', 'books'],
  english: ['arabic', 'courses', 'books', 'ask'],
  ask: ['quran', 'prayer', 'courses', 'new'],
  workout: ['food', 'basket', 'prayer', 'ramadan'],
  zakat: ['business', 'ramadan', 'umrah', 'halal', 'prayer'],
  umrah: ['prayer', 'qibla', 'test', 'zakat'],
  food: ['workout', 'basket', 'halal', 'ramadan'],
  books: ['quran', 'courses', 'arabic', 'ask'],
  basket: ['halal', 'food', 'zakat', 'prayer'],
  test: ['umrah', 'quran', 'courses', 'prayer'],
  courses: ['books', 'arabic', 'quran', 'test'],
  course: ['courses', 'books', 'arabic', 'quran'],
  new: ['prayer', 'quran', 'azkar', 'ask'],
  khutba: ['mosques', 'prayer', 'quran', 'arabic'],
  halal: ['basket', 'food', 'zakat', 'prayer'],
  nikah: ['courses', 'test', 'ask', 'quran'],
};

/** How many services there are (each one in INFO has its own page). */
const TOTAL = Object.keys(INFO).length;

export function SvcMore({ page, sec }: { page: string; sec: string }) {
  const pre = LANG === 'en' ? '/en' : '';
  const near = (NEAR[page] ?? ['prayer', 'qibla', 'quran', 'halal']).filter((k) => k !== page && (k !== 'english' || LANG !== 'en')).slice(0, 2);
  return (
    <nav className="sv-near" aria-label={_t("Тебе может пригодиться")}>
      <small className="fd-lbl">{_t("Тебе может пригодиться")}</small>
      <div className="sv-near-g">
        {near.map((k) => { const it = INFO[k]; return (
          <a key={k} href={`${pre}/${it.p ?? k}`} onClick={() => track(sec, `go_${k}`)}>
            <PIcon k={it.ic} />
            <b>{it.t()}</b>
            <small>{it.s()}</small>
          </a>
        ); })}
      </div>
      <a className="sv-near-all" href={`${pre}/services`} onClick={() => track(sec, 'go_services')}><span>{_tj("Все сервисы · {0}", LANG === 'en' ? TOTAL - 1 : TOTAL)}</span><em aria-hidden="true">→</em></a>
    </nav>
  );
}
