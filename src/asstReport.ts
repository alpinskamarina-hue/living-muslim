// «Юсуф и Марьям» in the room of Хадиджа (28.12.2026, supabase/assistants-report.sql, api/_asst.js): how many people wrote,
// what about, where the answer was bad. Numbers and topics only: the talks are not stored and cannot be opened here.
import { khCall } from './khadija';
import { rsTasksStart } from './rashid';

export type ArWho = '' | 'yusuf' | 'maryam';
export interface ArSum {
  from: string; to: string; n: number; fresh: number; acct: number; nick: number; sad: number; q: number; bad: number; none: number;
  by: { who: ArWho; n: number; q: number; bad: number; none: number }[]; topics: { t: string; n: number }[]; why: { who: ArWho; q: string; note: string }[];
}
export interface ArMark { id: string; day: string; who: ArWho; res: string; q: string; note: string; st: 'new' | 'task' | 'ready' | 'live' | 'ok' | 'bad' | 'no'; task: string; tries: number }
export interface ArWeek { wk: string; better: string; worse: string; idea: string; why: string; st: '' | 'yes' | 'no'; sum: ArSum; prev: ArSum }
export interface ArData { since: string | null; today: ArSum; yday: ArSum; cur: ArSum; week: ArWeek | null; silent: string | null; marks: ArMark[] }

/** The same as TOPICS in api/_asst.js (tests/unit-asst.mjs compares them). */
export const AR_TOPIC: Record<string, string> = {
  faith: 'Вера и личное', signin: 'Вход, регистрация', prayer: 'Время намаза', quran: 'Коран', habits: 'Привычки и цели', circles: 'Круги, чаты, звонки',
  nikah: 'Никах', travel: 'Умра и поездки', health: 'Питание и спорт', learn: 'Курсы, языки, книги', settings: 'Профиль, настройки', price: 'Цена и оплата', about: 'О приложении', other: 'Другое',
};
export const AR_WHO: Record<ArWho, string> = { yusuf: 'Юсуф', maryam: 'Марьям', '': 'Помощник' };
export const AR_ST: Record<ArMark['st'], string> = {
  new: 'Уйдёт Claude с утренней сводкой', task: 'Claude дописывает справочник', ready: 'Готово, ждёт твоего «Выложить»', live: 'На сайте. Перепроверяю ответ',
  ok: '✓ На сайте. Проверила: теперь отвечает верно', bad: 'Отвечает плохо и после исправления', no: 'Задача закрыта без изменений',
};

export const arLoad = () => khCall('lm_admin_ar', {}) as Promise<ArData | null>;
/** «Отдать Claude» / «Не надо» on the idea of the week. */
export async function arIdea(w: ArWeek, yes: boolean) {
  if (yes) await rsTasksStart([{ to: 'hakim', code: true, t: w.idea, why: `Хадиджа предложила по итогу недели Юсуфа и Марьям, Ильгиз согласен.${w.why ? ` Почему: ${w.why}` : ''} Сделать и прислать тестовую ссылку. Если нужен новый экран, сначала макет.` }], 'kh:week', 'ты нажал «Отдать Claude» в итоге недели');
  await khCall('lm_admin_ar_idea', { p_wk: w.wk, p_yes: yes });
}
