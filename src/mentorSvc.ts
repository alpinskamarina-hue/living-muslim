// What «Наставник» knows about each service it leads (30.12.2026): its name and icon, what it already sees there, the
// questions it asks at the start, and how it notices that a task was done. All of it is read on the phone.
// Never read here: profiles and chats of «Никах», circles, private chats, the cycle.
import type { AppState, MentorItem } from './types';
import { _t, _tj } from './i18n';
import { M_DIRS } from './mentorDirs';
import { umrahReady } from './umrah/path';
import { azkarOf } from './azkar';
import { health } from './health';
import { surahName } from './goals';
import { ramadanMonth, ramadanOf } from './ramadan';
import { activeQuits } from './quit';
import { daysBetween } from './dates';

export interface MQ { k: string; q: string; opts: string[] }
export interface MSvc {
  id: string; ic: string; name: string;
  /** Words by which the person names it: «хочу в умру». */
  re: RegExp;
  /** One line of what is already there ('' = nothing yet). */
  sees: (s: AppState, today: string) => string;
  /** A short state for «было → стало». */
  now: (s: AppState) => string;
  qs: (s: AppState, today: string) => MQ[];
}

const cur = (s: AppState) => { const l = (s.books ?? []).filter((b) => !b.pages || b.page < b.pages); return l.find((b) => b.id === s.booksApp?.cur) ?? l.sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? ''))[0]; };
export const mentorBook = cur;
const read = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(k) || 'null') as T | null) ?? d; } catch { return d; } };
const siraDone = () => { const l = read<unknown>('lm.sira.done', []); return Array.isArray(l) ? l.length : 0; };
const npDone = (s: AppState) => Object.keys(s.newpath?.done ?? {}).length;
const vids = (s: AppState) => Object.values(s.videos?.byCourse ?? {}).reduce((n, l) => n + l.length, 0) + Object.values(s.videos?.pos ?? {}).filter((x) => x.done).length;
const week = (l: string[], today: string) => l.filter((d) => daysBetween(d, today) >= 0 && daysBetween(d, today) < 7).length;
const wDays = (s: AppState) => Object.entries(health(s).workouts).filter(([, l]) => l.length > 0).map(([d]) => d);
const azDays = (s: AppState) => [...new Set([...azkarOf(s).m, ...azkarOf(s).e])];
const sdDays = (s: AppState) => Object.entries(s.sadaqa?.days ?? {}).filter(([, x]) => x.money || x.deed).map(([d]) => d);
const foodDays = (s: AppState) => [...new Set([...Object.keys(s.food?.meals ?? {}).filter((d) => Object.keys(s.food!.meals[d] ?? {}).length), ...Object.keys(s.food?.log ?? {}).filter((d) => s.food!.log![d]?.length)])];
const seven = (l: string[], today: string) => (l.length ? _tj("{0} из 7 дней", week(l, today)) : '');
const les = (n: number | undefined) => (n ? _tj("уроков пройдено: {0}", n) : '');

export const MSVC: MSvc[] = [
  { id: 'umrah', ic: 'umrah', name: _t("Умра"), re: /умр|umrah|мекк|mecca|makkah|медин/i,
    sees: (s, t) => { const u = s.umrah; if (!u?.mode && !u?.from && !u?.prep?.length) return ''; const l = u.from ? daysBetween(t, u.from) : 0; return [l > 0 ? _tj("до вылета дней: {0}", l) : '', _tj("готовность {0}%", umrahReady(s))].filter(Boolean).join(', '); },
    now: (s) => (s.umrah ? `${umrahReady(s)}%` : ''),
    qs: (s) => [
      ...(!s.umrah?.from ? [{ k: 'when', q: _t("Когда хочешь поехать?"), opts: [_t("В ближайшие 2 месяца"), _t("В Рамадан"), _t("В этом году"), _t("Пока мечтаю")] }] : []),
      { k: 'hard', q: _t("Что сейчас труднее всего?"), opts: [_t("Документы"), _t("Обряды и дуа"), _t("Деньги"), _t("Много ходить")] }] },
  { id: 'quran', ic: 'quran', name: _t("Коран"), re: /коран|quran|хатм|khatm|сур[уаы]|surah/i,
    sees: (s) => (s.quran ? _tj("{0}, аят {1}", surahName(s.quran.surah), s.quran.ayah) : ''),
    now: (s) => (s.quran ? _tj("{0}, аят {1}", surahName(s.quran.surah), s.quran.ayah) : ''),
    qs: () => [{ k: 'how', q: _t("Как тебе удобнее с Кораном?"), opts: [_t("Читать по-арабски"), _t("Читать перевод"), _t("Слушать"), _t("Учить наизусть")] }] },
  { id: 'azkar', ic: 'azkar', name: _t("Азкары"), re: /азкар|adhkar|azkar|зикр|dhikr/i,
    sees: (s, t) => seven(azDays(s), t), now: (s) => String(azDays(s).length || ''),
    qs: () => [{ k: 'part', q: _t("Какие азкары хочешь закрепить?"), opts: [_t("Утренние"), _t("Вечерние"), _t("И те, и другие")] }] },
  { id: 'ramadan', ic: 'ramadan', name: _t("Рамадан"), re: /рамадан|ramadan|(^|[^а-я])пост(а|у|ы|ить|иться)?(?![а-я])|fasting/i,
    sees: (_s, t) => { const r = ramadanMonth(t); return r.state === 'now' ? _t("Рамадан уже идёт") : r.state === 'next' ? _tj("до Рамадана дней: {0}", r.daysTo) : ''; },
    now: (s) => { const n = Object.values(ramadanOf(s).fasts).filter((x) => x === 'fast').length; return n ? String(n) : ''; },
    qs: () => [{ k: 'goal', q: _t("Что главное для тебя в Рамадане?"), opts: [_t("Подготовиться заранее"), _t("Держать пост"), _t("Хатм Корана"), _t("Последние ночи")] }] },
  { id: 'books', ic: 'books', name: _t("Книги"), re: /книг|книж|чита(ть|ю) (?!коран)|дочита|book/i,
    sees: (s) => { const b = cur(s); return b ? (b.pages ? _tj("«{0}», страница {1} из {2}", b.title.slice(0, 40), b.page || 1, b.pages) : `«${b.title.slice(0, 40)}»`) : ''; },
    now: (s) => { const b = cur(s); return b?.pages ? _tj("стр. {0}", b.page || 1) : ''; },
    qs: (s) => [{ k: 'when', q: _t("Когда тебе легче читать?"), opts: [_t("Утром"), _t("В дороге"), _t("Перед сном")] },
      ...(!cur(s) ? [{ k: 'what', q: _t("Книги на полке пока нет. О чём хочешь читать?"), opts: [_t("О сердце и вере"), _t("Жизнь Пророка ﷺ"), _t("Саморазвитие"), _t("Свою загружу")] }] : [])] },
  { id: 'arabic', ic: 'arabic', name: _t("Арабский"), re: /араб|arabic/i,
    sees: (s) => les(s.courseAr?.done.length), now: (s) => (s.courseAr ? String(s.courseAr.done.length) : ''),
    qs: () => [{ k: 'why', q: _t("Зачем тебе арабский?"), opts: [_t("Понимать намаз"), _t("Читать Коран"), _t("Говорить")] }] },
  { id: 'english', ic: 'english', name: _t("Английский"), re: /англ|english/i,
    sees: (s) => les(s.course?.done.length), now: (s) => (s.course ? String(s.course.done.length) : ''),
    qs: () => [{ k: 'why', q: _t("Для чего английский?"), opts: [_t("Работа"), _t("Поездки"), _t("Общение"), _t("Экзамен")] }] },
  { id: 'sira', ic: 'sira', name: _t("Сира"), re: /сир[аыу](?![а-я])|пророк|seerah|sirah|prophet/i,
    sees: () => { const n = siraDone(); return n ? _tj("серий пройдено: {0}", n) : ''; }, now: () => String(siraDone() || ''),
    qs: () => [{ k: 'who', q: _t("С кем будешь слушать?"), opts: [_t("Один на один"), _t("С семьёй"), _t("С детьми")] }] },
  { id: 'courses', ic: 'courses', name: _t("Курсы"), re: /курс|course|видеоурок/i,
    sees: (s) => les(vids(s)), now: (s) => String(vids(s) || ''),
    qs: () => [{ k: 'pace', q: _t("В каком темпе?"), opts: [_t("Урок в день"), _t("3 урока в неделю"), _t("По выходным")] }] },
  { id: 'newpath', ic: 'newpath', name: _t("Новый путь"), re: /нов(ый|ого) (путь|мусульман)|приня(л|ла|ть) ислам|new muslim|научиться (молиться|намаз)|convert/i,
    sees: (s) => (npDone(s) ? _tj("{0} уроков из 40", npDone(s)) : ''), now: (s) => String(npDone(s) || ''),
    qs: () => [{ k: 'hard', q: _t("Что сейчас важнее всего?"), opts: [_t("Научиться намазу"), _t("Выучить суры"), _t("Понять основы")] }] },
  { id: 'workout', ic: 'health', name: _t("Тренировки"), re: /трениров|спорт|workout|gym|фитнес|накача|мышц|(^|[^а-я])сон(?![а-я])|высыпат|sleep/i,
    sees: (s, t) => { const n = week(wDays(s), t); return n ? _tj("тренировок за неделю: {0}", n) : ''; }, now: (s) => String(wDays(s).length || ''),
    qs: () => [{ k: 'goal', q: _t("Чего хочешь от тренировок?"), opts: [_t("Больше сил"), _t("Похудеть"), _t("Здоровая спина"), _t("Лучше спать")] }, { k: 'limit', q: _t("Есть травмы или ограничения?"), opts: [_t("Нет"), _t("Спина"), _t("Колени"), _t("Скажу в чате")] }] },
  { id: 'food', ic: 'food', name: _t("Питание"), re: /питан|похуд|(^|[^а-я])вес(?![а-я])|диет|еда|есть меньше|food|diet|weight/i,
    sees: (s, t) => { const n = week(foodDays(s), t); return n ? _tj("дней с отметками еды за неделю: {0}", n) : ''; }, now: (s) => { const w = Object.entries(s.food?.weight ?? {}).sort(([a], [b]) => a.localeCompare(b)).pop(); return w ? _tj("{0} кг", w[1]) : ''; },
    qs: () => [{ k: 'goal', q: _t("Что хочешь изменить в еде?"), opts: [_t("Сбросить вес"), _t("Меньше сладкого"), _t("Не переедать"), _t("Меню на неделю")] }] },
  { id: 'sadaqa', ic: 'sadaqa', name: _t("Садака"), re: /садак|sadaqa|добр(ое|ые) дел|charity|милостын/i,
    sees: (s, t) => seven(sdDays(s), t), now: (s) => String(sdDays(s).length || ''),
    qs: () => [{ k: 'kind', q: _t("Что тебе ближе?"), opts: [_t("Доброе дело в день"), _t("Немного денег"), _t("Помощь родителям")] }] },
  { id: 'quit', ic: 'quit', name: _t("Хочу оставить"), re: /остав(ить|лю)|бросить|кури|quit/i,
    // the habit itself is not named: the plan and the pushes are seen by others on a lock screen
    sees: (s, t) => { const q = activeQuits(s)[0]; return q ? _tj("решение держится, дней с начала: {0}", daysBetween(q.start, t) + 1) : ''; }, now: () => '',
    qs: () => [{ k: 'hour', q: _t("Когда бывает труднее всего?"), opts: [_t("Вечером"), _t("Когда один"), _t("При стрессе"), _t("С друзьями")] }] },
  { id: 'nikah', ic: 'nikah', name: _t("Никах"), re: /никах|жени|замуж|брак|nikah|marr/i,
    sees: () => _t("анкету и переписку не читаю"), now: () => '',
    qs: () => [{ k: 'step', q: _t("С чем помочь?"), opts: [_t("Заполнить анкету"), _t("Вопросы для знакомства"), _t("Разговор с родителями")] }] },
  { id: 'business', ic: 'business', name: _t("Исламский бизнес"), re: /бизнес|торгов|предприним|магазин|business|trade|startup|стартап/i,
    sees: () => _t("суммы и договоры не читаю"), now: () => '',
    qs: () => [{ k: 'step', q: _t("Что навести в порядок первым?"), opts: [_t("Договоры и долги"), _t("Закят с бизнеса"), _t("Намаз на работе"), _t("Отношения с партнёром")] }] },
  { id: 'sunnah', ic: 'sunnah', name: _t("Сунна-намазы"), re: /сунна-намаз|тахаджуд|витр|tahajjud/i,
    sees: (s, t) => seven(Object.keys(s.sunnah ?? {}).filter((d) => s.sunnah![d]?.length), t), now: () => '', qs: () => [] },
  { id: 'sleep', ic: 'health', name: _t("Сон"), re: /$^/, sees: () => '', now: () => '', qs: () => [] },
];
export const svcOf = (id: string) => MSVC.find((x) => x.id === id);
export const mName = (id: string) => svcOf(id)?.name ?? '';
/** How the choice is shown; legacy directions only for those who have them. */
export const M_GROUPS: { t: string; ids: string[] }[] = [
  { t: _t("Поклонение"), ids: ['umrah', 'quran', 'azkar', 'ramadan'] },
  { t: _t("Учёба"), ids: ['books', 'arabic', 'english', 'sira', 'courses', 'newpath'] },
  { t: _t("Здоровье и жизнь"), ids: ['workout', 'food', 'sadaqa', 'quit', 'nikah', 'business'] },
];
/** «Хочу в умру в Рамадан и дочитать книгу» → umrah, ramadan, books. */
export const guessDirs = (t: string): string[] => MSVC.filter((x) => !M_DIRS[x.id]?.legacy && x.re.test(t)).map((x) => x.id);

/** The names of the places a task opens: «Умра → Обряды». */
const PLACE: Record<string, string> = {
  umrah_path: _t("Путь"), umrah_rites: _t("Обряды"), umrah_know: _t("Знания"), umrah_duas: _t("Дуа"), umrah_docs: _t("Документы"), test_umrah: _t("Тест"),
  meaning: _t("Смысл аята"), quran_reciters: _t("Чтецы"), tasbih: _t("Тасбих"), ramadan_fast: _t("Пост"), ramadan_quran: _t("Коран"), ramadan_nights: _t("Ночи"),
  books_memory: _t("Память"), books_shelf: _t("Полка"), books_ask: _t("Спросить"), arabic_words: _t("Слова"), arabic_path: _t("Путь"), arabic_quran: _t("Коран"),
  english_words: _t("Слова"), english_talk: _t("Разговор"), english_path: _t("Путь"), workouts_plan: _t("План"), health_sleep: _t("Сон"), health_water: _t("Вода"),
  food_plan: _t("План"), food_body: _t("Тело"), basket: _t("Корзина"), sadaqa_jariya: _t("Джария"), sadaqa_where: _t("Куда отдать"), nikah_my: _t("Анкета"),
};
export const placeLine = (x: MentorItem) => { const p = x.go ? PLACE[x.go] : ''; const n = mName(x.dir); return [p && p !== n ? `${n} → ${p}` : n, x.min ? _tj("{0} мин", x.min) : ''].filter(Boolean).join(' · '); };
const OFFER: Record<string, string> = {
  prayer_times: _t("Время намаза"), qibla: _t("Кибла"), mosques: _t("Мечети рядом"), khutba: _t("Перевод хутбы"), dua: _t("Дуа"), tasbih: _t("Тасбих"), safar: _t("Сафар"),
  zakat: _t("Закят"), halal: _t("Халяль-сканер"), basket: _t("Корзина"), tests: _t("Тесты"), focus: _t("Фокус-таймер"), games: _t("Детские игры"),
};
export const goName = (id: string) => OFFER[id] ?? (Object.entries(M_DIRS).find(([, d]) => d.places.includes(id))?.[0] ? mName(Object.entries(M_DIRS).find(([, d]) => d.places.includes(id))![0]) : '');

/** What the service shows now, as short text; a change since the morning means the task was done there. */
function sig(s: AppState, dir: string, go: string, today: string): string {
  const u = s.umrah;
  switch (dir) {
    case 'umrah':
      if (go === 'umrah_docs') return `d${u?.docs?.length ?? 0}`;
      if (go === 'umrah_rites') return `r${(u?.talbiyaKnown ?? []).length}|${u?.watched?.length ?? 0}`;
      if (go === 'umrah_duas') return `u${u?.duas?.length ?? 0}`;
      if (go === 'umrah_path') return `p${u?.prep?.length ?? 0}|${u?.booked?.length ?? 0}|${u?.from ?? ''}`;
      return `a${u?.prep?.length ?? 0}|${u?.docs?.length ?? 0}|${(u?.talbiyaKnown ?? []).length}|${u?.watched?.length ?? 0}|${u?.booked?.length ?? 0}|${(u?.walk ?? []).length}`;
    case 'quran': return s.quran ? `${s.quran.surah}:${s.quran.ayah}` : '';
    case 'books': { const b = cur(s); return `${b?.id ?? ''}|${b?.page ?? 0}|${b?.read?.length ?? 0}|${s.booksApp?.days?.includes(today) ? 1 : 0}`; }
    case 'sira': return String(siraDone());
    case 'courses': return String(vids(s));
    case 'ramadan': { const r = ramadanOf(s); return `${r.fasts[today] === 'fast' ? 1 : 0}|${r.khatm?.startIdx ?? ''}|${r.nights[today]?.length ?? 0}|${r.qada.length}|${Object.values(r.prep ?? {}).reduce((n, l) => n + l.length, 0)}`; }
    case 'quit': return `${activeQuits(s).reduce((n, q) => n + q.clean.length + q.urges.length, 0)}`;
    default: return '';
  }
}
/** Did today's task happen in the service? snap = sig() of the morning. */
export function didToday(s: AppState, x: MentorItem, today: string, snap: Record<string, string>): boolean {
  const go = x.go ?? '';
  switch (x.dir) {
    case 'azkar': { const a = azkarOf(s); const e = x.at === 'asr' || x.at === 'maghrib' || x.at === 'isha' || x.at === 'sleep'; return go === 'tasbih' ? false : (e ? a.e : a.m).includes(today); }
    case 'arabic': case 'english': return (go === '' || !/_(words|talk|quran)$/.test(go)) && Boolean(s.langs?.days?.[x.dir === 'arabic' ? 'ar' : 'en']?.includes(today));
    case 'workout': return go === 'health_sleep' ? Boolean(health(s).sleep[today]) : go === 'health_water' ? (health(s).water[today] ?? 0) >= health(s).waterGoal : (health(s).workouts[today]?.length ?? 0) > 0;
    case 'sleep': return Boolean(health(s).sleep[today]);
    case 'food': return go === 'food_body' ? s.food?.weight?.[today] !== undefined : go === 'basket' || go === 'food_plan' ? false : foodDays(s).includes(today);
    case 'sadaqa': return sdDays(s).includes(today);
    case 'newpath': return Object.values(s.newpath?.done ?? {}).includes(today);
    case 'sunnah': return Boolean(s.sunnah?.[today]?.length);
    case 'nikah': return false; // «Никах» is not read
    default: { const k = `${x.dir}/${go}`; return k in snap && snap[k] !== sig(s, x.dir, go, today); }
  }
}
/** The picture of the morning for today's tasks and for the places a new task may get. */
export function takeSnap(s: AppState, dirs: string[], today: string): Record<string, string> {
  const v: Record<string, string> = {};
  for (const d of dirs) for (const go of ['', ...(M_DIRS[d]?.places ?? [])]) { const x = sig(s, d, go, today); if (x) v[`${d}/${go}`] = x; }
  return v;
}
export const baseOf = (s: AppState, dirs: string[]) => Object.fromEntries(dirs.map((d) => [d, svcOf(d)?.now(s) ?? '']).filter(([, v]) => v));

/** What the mentor may know now about the chosen services, for the server: the same lines the person sees, and the last chapter of the book. */
export function mentorFacts(s: AppState, dirs: string[], today: string): string[] {
  const out = dirs.map((d) => { const x = svcOf(d); const t = x?.sees(s, today); return t ? `${d}: ${t}` : ''; }).filter(Boolean);
  if (dirs.includes('books')) {
    const b = cur(s);
    const k = b?.ai ? Object.keys(b.ai).map(Number).filter((n) => b.read?.includes(n)).sort((x, y) => y - x)[0] ?? Object.keys(b.ai).map(Number).sort((x, y) => y - x)[0] : undefined;
    const a = k !== undefined ? b!.ai![k] : undefined;
    if (a) out.push(`books, chapter ${k! + 1} «${b!.chapters?.[k!]?.t ?? ''}»: ${a.main} ${a.points.slice(0, 6).join('; ')}`.slice(0, 1400));
  }
  if (dirs.includes('arabic') || dirs.includes('english')) for (const [d, l] of [['arabic', 'ar'], ['english', 'en']] as const) {
    if (!dirs.includes(d)) continue;
    const due = (s.langs?.decks?.[l] ?? []).filter((c) => c.due <= today).slice(0, 8);
    if (due.length) out.push(`${d}, words to repeat: ${due.map((c) => `${c.front} = ${c.back}`).join('; ')}`.slice(0, 500));
  }
  if (s.trip && s.trip.to >= today) out.push(`travelling: from ${s.trip.from}${s.trip.open ? '' : ` to ${s.trip.to}`}`);
  return out;
}
