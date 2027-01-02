// The assistant sees «Что я сейчас ищу» and explains the service that fits it (02.01.2027, mockup
// /mnt/project-files/seek-assistant approved by Ильгиз: «объяснять людям, что это такое, как им пользоваться, какую пользу оно принесет»).
//   at once, under the wish that was just switched on (Person.tsx);
//   once, 3 days later, when the service has not been opened (the bubble, Assistant.tsx);
//   when the time of the wish runs out: «Ещё ищешь?»;
//   in the chat (aiContext.ts) and from the daily message (tips.ts → the sheet).
// Only the person's own wishes, only «Ищу» (not «Могу помочь»). Никах is never brought up outside its own section: the screen and
// the notifications are seen by others. «Советовать по тому, что я ищу» off = the assistant does not see the wishes at all.
// The limits of the bubbles are common with src/steps.ts. Numbers for the Штаб: section 'seek', actions offer_/how_/go_<service>, no names.
import type { GoTo } from './guide';
import type { Intent, IntentKind } from './person';
import type { Settings } from './types';
import { sectionActs } from './steps';
import { track } from './usage';
import { _t } from './i18n';
import { secOpened } from './secOpened';

const LS = 'lm.seek';
const DAY = 864e5;

// ───── What the assistant says about each service: what it is, what good it does, how to start ─────
export type SvcId = 'umrah' | 'jobs' | 'business' | 'study' | 'arabic' | 'seekers' | 'safar' | 'mentor';
export interface Explain { name: string; title: string; /** one line of benefit for the bubble and the card */ line: string; what: string; good: string; how: [string, string, string]; btn: string; go: GoTo; /** sections (src/usage.ts) that mean it was opened */ secs: string[] }

export const EXPLAIN: Record<SvcId, Explain> = {
  umrah: { name: _t("Умра"), title: _t("Умра: твой проводник"), secs: ['umrah'], go: { practice: 'umrah' }, btn: _t("Открыть Умру"),
    line: _t("Здесь есть раздел «Умра»: он ведёт от подготовки до последнего тавафа, чтобы ничего не забыть."),
    what: _t("Раздел, который помогает до поездки, в пути и на месте."),
    good: _t("Знаешь, что взять и что делать на каждом шаге. Дуа и счёт кругов всегда под рукой."),
    how: [_t("Открой «Моя умра» и скажи, как и когда едешь"), _t("Отмечай, что уже готово"), _t("Нет попутчиков? Загляни в «Ищут людей»")] },
  jobs: { name: _t("Работа"), title: _t("«Работа»: вакансии под тебя"), secs: ['jobs'], go: { practice: 'jobs' }, btn: _t("Заполнить анкету"),
    line: _t("Здесь есть сервис, который сам подбирает вакансии под тебя. Не нужно каждый день листать сайты."),
    what: _t("Сервис подбирает вакансии по твоей профессии и стране."),
    good: _t("Экономишь время: подходящее уже собрано, а новое может приходить утром само. С откликом и письмом я помогу."),
    how: [_t("Заполни анкету: что умеешь и где ищешь"), _t("Посмотри вакансии в «Подборке»"), _t("Открой подходящую и откликнись")] },
  business: { name: _t("Исламский бизнес"), title: _t("«Исламский бизнес»: сделка без рибы"), secs: ['business'], go: { practice: 'business' }, btn: _t("Открыть справочник"),
    line: _t("Прежде чем договариваться о партнёрстве или деньгах, загляни в «Исламский бизнес»: он покажет слабые места сделки."),
    what: _t("Справочник о сделках, партнёрах и долгах по исламу, с источниками."),
    good: _t("До подписания видно, нет ли в договоре рибы или спорного условия. Это не фетва: важное уточни у учёного."),
    how: [_t("Нажми «Проверить сделку» и ответь на пять вопросов"), _t("Посмотри, что исправить"), _t("Возьми черновик договора и покажи его юристу")] },
  study: { name: _t("Круг «Учёба»"), title: _t("Круг «Учёба»: учиться вместе"), secs: ['study', 'open'], go: { find: 'study' }, btn: _t("Найти круг"),
    line: _t("Есть круги «Учёба»: общий план, домашние задания и проверка по пятницам. Вместе труднее бросить."),
    what: _t("Небольшая группа, где вместе учат Коран, арабский или курс."),
    good: _t("Труднее бросить: есть план, задания и с кем сверяться."),
    how: [_t("Открой «Найти круг» и выбери «Учёба»"), _t("Вступи в подходящий"), _t("Нет подходящего? Создай свой и позови друзей")] },
  arabic: { name: _t("Арабский"), title: _t("«Арабский»: понемногу каждый день"), secs: ['langs', 'course-ar'], go: { practice: 'langs', ref: 'ar' }, btn: _t("Открыть «Арабский»"),
    line: _t("Здесь есть «Арабский» по дням: короткий урок, и слова намаза и Корана становятся понятными."),
    what: _t("Короткие уроки арабского на каждый день, со звуком."),
    good: _t("Понемногу начинаешь понимать слова намаза и Корана. Хватает десяти минут в день."),
    how: [_t("Открой «Арабский» и начни первое занятие"), _t("Слушай слова и повторяй вслух"), _t("Вернись завтра: место сохранится")] },
  seekers: { name: _t("Доска «Ищут»"), title: _t("«Ищут»: спроси у своих"), secs: ['seekers'], go: { profile: 'seekers' }, btn: _t("Открыть «Ищут»"),
    line: _t("Посмотри доску «Ищут»: там люди пишут, что ищут и чем могут помочь. Может, нужный человек уже там."),
    what: _t("Доска, где люди пишут, что ищут и чем могут помочь: жильё, попутчик, работа, совет, руки."),
    good: _t("Отвечают свои, а не случайные люди. Номер телефона никто не видит."),
    how: [_t("Открой «Ищут» и посмотри, кто может помочь"), _t("В своём запросе напиши подробнее, что нужно"), _t("Выбери, кто его видит: круги, город или все")] },
  safar: { name: _t("Сафар"), title: _t("«Сафар»: помощник в дороге"), secs: ['safar'], go: { safar: true }, btn: _t("Открыть «Сафар»"),
    line: _t("«Сафар» сам посчитает намазы в пути, а привычки поставит на паузу."),
    what: _t("Раздел для любой поездки: намазы в дороге, дуа, кибла и мечети рядом."),
    good: _t("Не нужно гадать, что сокращать и объединять. Серия привычек не сгорает."),
    how: [_t("Скажи, куда и когда едешь"), _t("Выбери свой мазхаб: по нему считаются намазы"), _t("В пути смотри «Дорога» и «Рядом»")] },
  mentor: { name: _t("Наставник"), title: _t("«Наставник»: план на каждый день"), secs: ['mentor'], go: { practice: 'mentor' }, btn: _t("Открыть «Наставника»"),
    line: _t("«Наставник» составит план и проведёт по нему день за днём."),
    what: _t("Личный помощник, который ведёт тебя к цели по всем сервисам."),
    good: _t("Не надо думать, с чего начать утром: дела уже разложены по намазам."),
    how: [_t("Скажи своими словами, чего хочешь"), _t("Ответь на пару вопросов и выбери, сколько минут в день"), _t("Отмечай сделанное, а план можно менять одной фразой")] },
};

/** The service for a wish; null: nothing to offer (никах has its own section, «Могу помочь» is not a search). */
export function svcFor(k: IntentKind, mode = '', side: string = 'seek'): SvcId | null {
  if (side === 'help' || k === 'nikah' || mode === 'share') return null;
  if (k === 'umrah') return 'umrah';
  if (k === 'job') return mode === 'hire' ? 'seekers' : 'jobs';
  if (k === 'biz') return mode === 'partner' || mode === 'invest' || !mode ? 'business' : 'seekers';
  if (k === 'study') return mode === 'arabic' ? 'arabic' : 'study';
  return 'seekers';
}

// ───── The wishes on this phone: a copy of the person's own list, renewed once a day and after every change ─────
interface SState { u: string; d: string; list: Intent[]; /** the 3-day reminder was shown (once per wish) */ told: Partial<Record<IntentKind, number>>; /** «Ещё ищешь?» was asked about this end date */ end: Partial<Record<IntentKind, string>>; no: IntentKind[] }
const today = () => new Date().toISOString().slice(0, 10);
function load(uid: string): SState {
  try { const x = JSON.parse(localStorage.getItem(LS) || 'null'); if (x && x.u === uid && Array.isArray(x.list)) return { told: {}, end: {}, no: [], ...x }; } catch { /* */ }
  return { u: uid, d: '', list: [], told: {}, end: {}, no: [] }; // another person on this phone starts empty
}
const save = (s: SState) => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch { /* private mode */ } };
export function keepWishes(uid: string, list: Intent[]) {
  const s = load(uid), has = (k: string) => list.some((i) => i.kind === k);
  // A wish that was taken away and comes back later is a new one.
  const only = <T,>(o: Partial<Record<IntentKind, T>>) => Object.fromEntries(Object.entries(o).filter(([k]) => has(k))) as Partial<Record<IntentKind, T>>;
  save({ ...s, d: today(), list, told: only(s.told), end: only(s.end) });
}
/** The list has changed on the server: read it again next time. */
export const wishesChanged = (uid: string) => save({ ...load(uid), d: '' });
export const wishesFresh = (uid: string) => load(uid).d === today();
export const adviseOn = (s: Settings) => s.aiSeek !== false;
/** What the person is looking for now (for the assistant). Empty when it is switched off. */
export const wishesOf = (uid: string | undefined, s: Settings): Intent[] => (uid && adviseOn(s) ? load(uid).list.filter((i) => i.until >= today()) : []);


export interface SeekNudge { how: 'remind' | 'end'; wish: Intent; svc: SvcId; over: boolean }
/** The one thing to say about a wish now: its time runs out, or the service is not opened 3 days after. */
export function seekDue(uid: string | undefined, set: Settings, now = Date.now()): SeekNudge | null {
  if (!uid || !adviseOn(set)) return null;
  const s = load(uid), d = (n: number) => new Date(now + n * DAY).toISOString().slice(0, 10);
  const mine = s.list.flatMap((w) => { const svc = svcFor(w.kind, w.mode, w.side); return svc ? [{ wish: w, svc }] : []; });
  const old = (w: Intent) => now - Date.parse(w.updated) >= 3 * DAY;
  const end = mine.find(({ wish: w }) => old(w) && w.until <= d(3) && w.until >= d(-14) && s.end[w.kind] !== w.until);
  if (end) return { how: 'end', ...end, over: end.wish.until < d(0) };
  const rem = mine.find(({ wish: w, svc }) => old(w) && w.until > d(3) && !s.told[w.kind] && !s.no.includes(w.kind) && !secOpened(EXPLAIN[svc].secs));
  return rem ? { how: 'remind', ...rem, over: false } : null;
}
export function seekShown(uid: string, n: SeekNudge) {
  const s = load(uid), k = n.wish.kind;
  save(n.how === 'end' ? { ...s, end: { ...s.end, [k]: n.wish.until } } : { ...s, told: { ...s.told, [k]: Date.now() } });
  if (n.how === 'remind') track('seek', `offer_${n.svc}`);
}
/** «Мне это не нужно»: never again about this wish. */
export const seekNever = (uid: string, k: IntentKind) => { const s = load(uid); save({ ...s, no: [...new Set([...s.no, k])] }); };

// ───── The sheet «Что это · Какая тебе польза · Как начать» (components/SvcExplain.tsx) ─────
/** `from`: 'tip' is not counted here (the tap on the notification is counted already). */
export interface ExplainOpen { id: SvcId; from: 'seek' | 'tip' }
export const openExplain = (id: SvcId, from: ExplainOpen['from'] = 'seek') => { if (from === 'seek') track('seek', `how_${id}`); window.dispatchEvent(new CustomEvent<ExplainOpen>('lm:explain', { detail: { id, from } })); };
export const countGo = (id: SvcId) => track('seek', `go_${id}`);

/** Штаб → Аналитика: phones offered / read the explanation / opened the service. */
export const seekNumbers = (days: number) => sectionActs('seek', days);
