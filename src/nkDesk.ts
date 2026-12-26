// «Никах» in «Штаб» for the owner and a person of the team (26.12.2026, макет /mnt/project-files/karina-hq/nikah/mockup.png
// утверждён): the list of profiles, an open profile, reminders, questions, the report. Base: supabase/nikah-desk2.sql.
import { adminCall } from './isAdmin';
import { countryName } from './nikah';
import type { NkData } from './nikah';

export type NkSt = 'own' | 'doubt' | 'fake' | 'fix' | 'done' | 'off' | 'new' | 'wali' | 'place' | 'circles' | 'room' | 'shown' | 'age';
/** What a reminder is about; null: nothing to remind of. */
export type NkHelpK = 'fix' | 'wali' | 'nowali' | 'place' | 'answer' | 'room' | 'age';
export interface NkP { no: number; g: 'm' | 'f'; age: string | null; country: string | null; city: string | null; lock: boolean; created: string; st: NkSt; line: string; days: number | null; k: NkHelpK | null; due: boolean; last: string | null; /** The mark 18+ (supabase/nikah-age.sql). */ a18?: boolean }
export interface NkFull extends NkP {
  case: number | null; own: boolean; may: { remind: boolean; doubt: boolean }; help: string | null;
  data?: NkData; about?: string; photo?: 'none' | 'blur' | 'open'; pic?: string | null; selfie?: boolean; wali?: 'self' | 'none' | 'ok' | 'wait' | null;
  checks?: { ok: 'yes' | 'no' | 'unsure'; t: string }[]; note?: string | null; fix?: string | null; fixes?: number; likes_in?: number; likes_out?: number; rooms?: number;
  helps?: { kind: NkHelpK; at: string; auto: boolean }[];
}
export type NkWho = Partial<Record<'clean' | 'contact' | 'doubt' | 'remind' | 'quest' | 'fiqh' | 'pair', 'self' | 'desk' | 'me' | 'off'>>;
export interface NkList { list: NkP[]; total: number; who: NkWho; desk: boolean }
export interface NkQuest { id: number; t: string; lang: string; kind: '' | 'app' | 'fiqh' | 'owner'; draft: string; note: string; st: 'wait' | 'done' | 'skip'; ans: string; ans_at: string | null; created: string; g: 'm' | 'f' | null; may: boolean }
export interface NkDay { ok24: number; fix24: number; nos: Record<string, number>; helps: (NkP & { help: string })[]; quests: number; remind: boolean; notes?: (NkP & { fresh: boolean })[] }
export interface NkReport {
  funnel: { made: number; passed: number; shown: number; liked: number; rooms: number }; stuck: Partial<Record<NkHelpK, number>>; meets: number; done: number;
  pairs: { told: number; liked: number; yes: number; no: number }; helps: { team: number; self: number }; quests: { done: number; wait: number };
  opened: { name: string; n: number }[]; desk: { email: string; name: string }[];
  log: { id: number; at: string; who: string; what: string; target: string; item: number | null; undo: boolean; undone: boolean }[];
}
type R = { ok?: boolean; error?: string } | null;

export const nkList = () => adminCall<NkList>('lm_nk_list', {});
export const nkOpen = (no: number) => adminCall<NkFull & { error?: string }>('lm_nk_open', { p_no: no });
export const nkRemind = (no: number, text: string | null = null) => adminCall<R>('lm_nk_remind', { p_no: no, p_text: text });
export const nkRemindAll = () => adminCall<number>('lm_nk_remind_all', {});
export const nkReturn = (no: number, note: string) => adminCall<R>('lm_nk_return', { p_no: no, p_note: note });
export const nkUndo = (id: number) => adminCall<R>('lm_nk_undo', { p_id: id });
export const nkQuests = () => adminCall<NkQuest[]>('lm_nk_quests', {});
/** text null: close it without an answer. */
export const nkAnswer = (id: number, text: string | null) => adminCall<R>('lm_nk_answer', { p_id: id, p_text: text });
export const nkDay = () => adminCall<NkDay>('lm_nk_day', {});
export const nkReport = (days: number) => adminCall<NkReport>('lm_nk_report', { p_days: days });

// ── the check 18+ (supabase/nikah-age.sql) ──
export interface NkAgeCase { no: number; g: 'm' | 'f'; age: string | null; country: string | null; st: 'second' | 'call' | 'desk_ok' | 'desk_no' | 'no'; why: '' | 'young' | 'mismatch' | 'bad' | 'fake' | 'choice'; slot: string | null; at: string; mine: boolean; contact: string }
export interface NkAgeData { on: boolean; th: 21 | 23 | 25; times: string[]; owner: boolean; desk: boolean; n_ok: number; n_call: number; n_no: number; n_wait: number; list: NkAgeCase[] }
export const nkAgeList = () => adminCall<NkAgeData>('lm_nk_age_list', {});
export const nkAgeAct = (no: number, act: 'ok' | 'yes' | 'no' | 'move') => adminCall<R>('lm_nk_age_act', { p_no: no, p_act: act });
export const nkAgeSet = (p: { p_on?: boolean; p_th?: number; p_times?: string[] }) => adminCall<R>('lm_nk_age_set', p);

export const NK_ERR: Record<string, string> = {
  own: 'Это решает только Ильгиз.', gone: 'Этого уже нет: человек удалил анкету или вопрос закрыт.', moved: 'У человека уже всё изменилось. Обнови список.', soon: 'Напоминание уже отправлено. Следующее можно через 3 дня.',
  contact: 'В тексте есть телефон, ник или ссылка. Убери их: общение идёт только через приложение.', empty: 'Напиши несколько слов.', lock: 'Анкету читает только Ильгиз.', changed: 'Человек уже изменил анкету, отменять нечего.',
};
export const nkErr = (r: R | undefined) => (r?.error ? NK_ERR[r.error] ?? 'Не получилось. Обнови страницу.' : 'Не получилось. Проверь связь и обнови страницу.');
/** No SQL in the base yet: the old parts only. */
export const nkNoSql = (e: unknown) => /^404/.test(String((e as Error)?.message));

export const NK_TAG: Record<NkSt, [string, string]> = {
  own: ['у Ильгиза', 'r'], doubt: ['ждёт решения', 'r'], fake: ['не показываем', 'r'], fix: ['на правке', 'y'], done: ['никах', 'g'], off: ['скрыта', ''], new: ['новая', 'b'],
  wali: ['нет вали', 'y'], place: ['нет города', 'y'], circles: ['свои круги', ''], room: ['знакомятся', 'g'], age: ['ждёт 18+', 'y'], shown: ['показана', 'g'],
};
export const nkTag = (p: Pick<NkP, 'st' | 'k'>): [string, string] => (p.k && !['fix', 'doubt', 'own'].includes(p.st) ? ['застряла', 'y'] : NK_TAG[p.st] ?? [p.st, '']);
export const nkName = (p: Pick<NkP, 'g' | 'age' | 'city' | 'country'>) => `${p.g === 'f' ? 'Сестра' : 'Брат'}${p.age ? `, ${p.age}` : ''}${p.city || p.country ? ` · ${[p.city, countryName(p.country ?? '')].filter(Boolean).join(', ')}` : ''}`;
export const NK_F = { all: 'Все', f: 'Сёстры', m: 'Братья', stuck: 'Застряли', fix: 'На правке', new: 'Новые' } as const;
export type NkF = keyof typeof NK_F;
export const nkFilter = (l: NkP[], f: NkF) => l.filter((p) => (f === 'all' ? true : f === 'f' || f === 'm' ? p.g === f : f === 'stuck' ? p.k !== null : f === 'fix' ? p.st === 'fix' : p.st === 'new' || Date.now() - Date.parse(p.created) < 7 * 86400000));

export const NK_STUCK: Record<NkHelpK, [string, string]> = {
  wali: ['ждут подтверждения вали', 'Подготовить пост «Зачем нужен вали и как его пригласить»'], nowali: ['не выбрали вали', 'Подготовить пост «Как выбрать: со мной вали или решаю сама»'],
  fix: ['не исправили анкету', 'Подготовить пост «Как заполнить анкету никаха, чтобы её приняли с первого раза»'], place: ['не выбрали город', 'Подготовить пост «Как включить анкеты рядом с тобой»'],
  age: ['не подтвердили возраст', 'Подготовить пост «Зачем в Никахе проверка 18+ и как её пройти»'],
  answer: ['не ответили на интерес', 'Подготовить пост «Как вежливо ответить «да» или «нет» в Никахе»'], room: ['замолчали в знакомстве', 'Подготовить пост «О чём говорить в начале знакомства»'],
};
