// «Рост Никаха» in «Штаб» (26.12.2026, макет /mnt/project-files/karina-hq/rost/mockup.png утверждён): the goal of the week,
// where profiles come from, partners, meetings for sisters, stories of pairs. Base: supabase/nikah-grow.sql.
import { useCallback, useEffect, useState } from 'react';
import { adminCall } from './isAdmin';
import { countryName } from './nikah';

export type NgWho = 'f' | 'm' | 'any';
export type NgTab = 'goal' | 'part' | 'meet' | 'story';
export interface NgGoal { week: string; set: boolean; n?: number; who?: NgWho; country?: string; by?: string; got?: number; last?: { n: number; who: NgWho; country: string } | null }
/** k: p:<partner> | m:<meeting> | s<post> | tg | net:<network> | find | a | mail | app | '' (not known); t: its own name. */
export interface NgSrc { k: string; t: string; opens: number; made: number; f: number }
/** work: known and being done, not counted in the red number. */
export interface NgAttn { k: string; id?: number; t: string; s: string; go: NgTab; work?: boolean }
export interface NgAll {
  goal: NgGoal; f: number; m: number; rooms: number; rooms_prev: number; done: number; src: NgSrc[]; weeks: { week: string; f: number; m: number }[];
  team: { partners: number; fresh: number; help: number; meet: { at: string; tz: string; n: number } | null; stories: number; asks: number; out: number };
  attn: NgAttn[]; desk: { email: string; name: string }[];
}
export type NgSt = 'new' | 'wait' | 'reply' | 'date' | 'help' | 'off';
export interface NgPartner { id: number; slug: string; key: string; name: string; kind: string; city: string; note: string; st: NgSt; remind: string | null; days: number; due: boolean; opens: number; made: number; f: number; rooms: number }
export interface NgQ { id: string; t: string; st: 'new' | 'plan' | 'imam' }
export interface NgMeet { id: number; code: string; title: string; about: string; host: string; guest: string; at: string; tz: string; dur: number; url: string; came: number | null; result: string; done_at: string | null; over: boolean; n: number; came_auto: number; made: number; qs: NgQ[] }
export interface NgStory { id: number; st: 'ask' | 'draft' | 'read' | 'out' | 'off'; one: boolean; site: boolean; soc: boolean; fixed: '' | 'pair'; created: string; touched: string; out_at: string | null; t?: string; words?: string[]; oks?: number }
export type NgR = { ok?: boolean; id?: number; error?: string } | null;

export const ngAll = () => adminCall<NgAll>('lm_ng', {});
export const ngGoal = (n: number, who: NgWho, country: string) => adminCall<NgR>('lm_ng_goal', { p_n: n, p_who: who, p_country: country });
export const ngPartners = () => adminCall<NgPartner[]>('lm_ng_partners', {});
export const ngPartner = (id: number | null, p: Partial<NgPartner>) => adminCall<NgR>('lm_ng_partner', { p_id: id, p });
export const ngPartnerAct = (id: number, act: NgSt | 'later', days = 3) => adminCall<NgR>('lm_ng_partner_act', { p_id: id, p_act: act, p_days: days });
export const ngMeets = () => adminCall<NgMeet[]>('lm_ng_meets', {});
export const ngMeet = (id: number | null, p: Partial<NgMeet>) => adminCall<NgR>('lm_ng_meet', { p_id: id, p });
export const ngMeetAct = (id: number, act: 'off' | 'done', came: number | null = null, t = '') => adminCall<NgR>('lm_ng_meet_act', { p_id: id, p_act: act, p_came: came, p_t: t });
export const ngMeetQ = (id: string, st: NgQ['st'] | 'drop') => adminCall<boolean>('lm_ng_meet_q', { p_id: id, p_st: st });
export const ngStories = () => adminCall<NgStory[]>('lm_ng_stories', {});
export const ngStory = (id: number, t: string, send: boolean) => adminCall<NgR>('lm_ng_story', { p_id: id, p_t: t, p_send: send });
export const ngStoryWhere = (id: number, site: boolean, soc: boolean) => adminCall<boolean>('lm_ng_story_where', { p_id: id, p_site: site, p_soc: soc });

const ERR: Record<string, string> = {
  bad: 'Проверь цифру: от 1 до 1000.', name: 'Напиши имя партнёра.', gone: 'Этого уже нет. Обнови страницу.', many: 'Партнёров уже 500, это предел.',
  title: 'Напиши тему встречи, хотя бы 3 буквы.', url: 'Ссылка должна начинаться с https://', at: 'Проверь дату, время и длительность (от 15 минут до 4 часов).', past: 'Это время уже прошло.',
  early: 'Встреча ещё не закончилась.', over: 'Встреча уже прошла, её не отменить.', len: 'Текст должен быть от 40 до 1200 знаков.', contact: 'В тексте есть телефон, ник или ссылка. Убери их.',
};
export const ngErr = (r?: NgR) => (r?.error ? ERR[r.error] ?? 'Не получилось. Обнови страницу.' : 'Не получилось. Проверь связь и обнови страницу.');

/** The red number of the menu; null: no SQL in the base yet or no right, then there is no «Рост Никаха» at all. */
export function useNgN(on: boolean): { n: number | null; load: () => void } {
  const [n, setN] = useState<number | null>(null);
  const load = useCallback(() => { if (on) void adminCall<number>('lm_ng_n', {}).then((x) => setN(typeof x === 'number' ? x : null)).catch(() => {}); }, [on]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 120000);
    return () => clearInterval(t);
  }, [load]);
  return { n, load };
}

// ===== words =====
const ru = (n: number, a: string, b: string, c: string) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
export const ngRu = (n: number, a: string, b: string, c: string) => `${n} ${ru(n, a, b, c)}`;
export const WHO: Record<NgWho, string> = { f: 'новых сестёр', m: 'новых братьев', any: 'новых анкет' };
export const place = (c?: string) => (c ? countryName(c.toLowerCase()) : 'Все страны');
export function goalSub(g: NgGoal): string {
  const left = (g.n ?? 0) - (g.got ?? 0);
  return `${place(g.country)} · до воскресенья · ${left > 0 ? `осталось ${left}` : 'цель выполнена, альхамдулиллях'}`;
}
const NET: Record<string, string> = { 'instagram.com': 'Instagram', 'facebook.com': 'Facebook', 'threads.com': 'Threads', 'threads.net': 'Threads', 'youtube.com': 'YouTube', 'tiktok.com': 'TikTok', 'vk.com': 'ВКонтакте', 'x.com': 'X', 't.co': 'X' };
export function srcName(s: Pick<NgSrc, 'k' | 't'>): string {
  if (s.k.startsWith('p:')) return `Партнёр: ${s.t}`;
  if (s.k.startsWith('m:')) return s.t ? `Встреча «${s.t}»` : 'Встреча';
  if (/^s\d/.test(s.k)) return `Пост: ${s.t}`;
  if (s.k.startsWith('net:')) return NET[s.k.slice(4)] ?? s.k.slice(4);
  return { tg: 'Telegram', find: 'Поиск (Google, Яндекс)', a: 'Анкетой поделились', mail: 'Письмо', app: 'Из приложения' }[s.k] ?? 'Не знаем, откуда';
}
export function balance(f: number, m: number): string {
  if (!f && !m) return 'Анкет пока нет.';
  if (m - f >= 3 && m > f * 1.3) return 'Братьев больше. На этой неделе зовём только сестёр.';
  if (f - m >= 3 && f > m * 1.3) return 'Сестёр больше. На этой неделе зовём братьев.';
  return 'Почти поровну, так и нужно.';
}
/** One line by the numbers, without AI. */
export function ngHint(a: Pick<NgAll, 'src' | 'goal' | 'team'>): string {
  const posts = a.src.filter((s) => /^(s\d|tg|net:)/.test(s.k)).reduce((n, s) => n + s.made, 0);
  const p = a.src.filter((s) => s.k.startsWith('p:')).sort((x, y) => y.made - x.made)[0];
  if (p && p.made > posts) return `${srcName(p)}: анкет больше, чем со всех постов. Найди ещё двух таких партнёров.`;
  if (!a.team.partners) return 'Партнёров пока нет. Начни с трёх людей, которых знаешь: имам, ведущая женского круга, сваха.';
  const dry = a.src.find((s) => s.k && s.opens >= 40 && !s.made);
  if (dry) return `${srcName(dry)}: открыли ${ngRu(dry.opens, 'раз', 'раза', 'раз')}, а анкет нет. Объясни в тексте, что анкету видят только подтверждённые люди.`;
  if (!a.team.meet) return 'Ближайшей встречи нет. Назначь разговор с сёстрами: после него легче заполнить анкету.';
  if (a.goal.set && (a.goal.got ?? 0) < (a.goal.n ?? 0)) return `До цели ${ngRu((a.goal.n ?? 0) - (a.goal.got ?? 0), 'анкета', 'анкеты', 'анкет')}. Попроси партнёров ещё раз поделиться ссылкой.`;
  return 'Цель выполнена. Поблагодари партнёров и поставь цель чуть выше.';
}

export const HOST = 'https://living-muslim.app';
export const partnerUrl = (p: Pick<NgPartner, 'slug'>) => `${HOST}/nikah?p=${p.slug}`;
export const partnerPage = (p: Pick<NgPartner, 'key'>) => `${HOST}/nikah/p/${p.key}`;
export const meetUrl = (m: Pick<NgMeet, 'code'>) => `${HOST}/nikah/m/${m.code}`;
export const PST: Record<NgSt, [string, string]> = { new: ['написать', 'b'], wait: ['ждём ответа', ''], reply: ['ответить', 'r'], date: ['назначить дату', 'b'], help: ['помогает', 'g'], off: ['убран', ''] };
export const pTag = (p: Pick<NgPartner, 'st' | 'due' | 'days'>): [string, string] => (p.st === 'reply' ? [p.days >= 1 ? 'ответить сегодня' : 'ответить', 'r'] : p.due ? ['напомнить', 'y'] : PST[p.st]);
export const PF = { all: 'Все', new: 'Написать', wait: 'Ждём ответа', help: 'Помогают' } as const;
export type NgPF = keyof typeof PF;
export const pFilter = (l: NgPartner[], f: NgPF) => l.filter((p) => (f === 'all' ? p.st !== 'off' : f === 'new' ? ['new', 'reply', 'date'].includes(p.st) || (p.due && p.st !== 'off') : p.st === f));
/** The address of a partner's link from the name: «Имам Рустам» → imam-rustam. */
export function slugOf(name: string): string {
  const T: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  return [...name.toLowerCase()].map((c) => T[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
}
export const partnerText = (p: NgPartner) => `Ассаляму алейкум! Мы делаем Никах в Living Muslim: знакомство ради брака, вали может быть в переписке, фото и контакты закрыты. Сейчас это бесплатно.

Если знаете тех, кто ищет мужа или жену, поделитесь, пожалуйста, этой ссылкой:
${partnerUrl(p)}

Сколько анкет пришло по ссылке, видно здесь:
${partnerPage(p)}
Кто эти люди, мы никому не показываем.`;

// ===== meetings =====
export const ZONES: [string, string][] = [['Europe/Moscow', 'Москва'], ['Europe/Amsterdam', 'Амстердам'], ['Asia/Almaty', 'Алматы'], ['Asia/Tashkent', 'Ташкент'], ['Asia/Baku', 'Баку'], ['Europe/Istanbul', 'Стамбул'], ['Asia/Yekaterinburg', 'Екатеринбург'], ['Asia/Dubai', 'Дубай'], ['Europe/London', 'Лондон']];
export const zoneName = (tz: string) => ZONES.find((z) => z[0] === tz)?.[1] ?? tz.split('/').pop()!.replace(/_/g, ' ');
/** The clock on the wall in a zone: 2027-01-14T20:00. */
export function wall(iso: string | number, tz: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** And back: that clock in that zone as a moment. */
export function fromWall(w: string, tz: string): string {
  const want = Date.parse(`${w}:00Z`);
  let t = want;
  for (let i = 0; i < 3; i++) t += want - Date.parse(`${wall(t, tz)}:00Z`);
  return new Date(t).toISOString();
}
export const meetWhen = (iso: string, tz: string, lang = 'ru-RU') => new Date(iso).toLocaleString(lang, { timeZone: tz, weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export const inviteText = (m: NgMeet) => `Ассаляму алейкум, сёстры!

«${m.title}», онлайн-встреча только для сестёр.
${meetWhen(m.at, m.tz)} (${zoneName(m.tz)}).${m.host ? ` Ведёт ${m.host}${m.guest ? `, гость: ${m.guest}` : ''}.` : ''}${m.about ? `\n\n${m.about}` : ''}

Запись здесь, вопрос можно задать без имени:
${meetUrl(m)}`;
export type NgStep = [string, 'ok' | 'now' | ''];
/** Тема → Ссылка → Зовём → Эфир → Итог. */
export function meetSteps(m: Pick<NgMeet, 'url' | 'at' | 'dur' | 'done_at'>, now = Date.now()): NgStep[] {
  const t = Date.parse(m.at), end = t + m.dur * 60000;
  const at = m.done_at ? 5 : now > end ? 4 : now > t - 3600000 ? 3 : m.url ? 2 : 1;
  return ['Тема', 'Ссылка', 'Зовём', 'Эфир', 'Итог'].map((x, i) => [x, i < at ? (i === 1 && !m.url ? '' : 'ok') : i === at ? 'now' : '']);
}
export function storySteps(s: NgStory): NgStep[] {
  const at = s.st === 'ask' ? (s.one ? 1 : 0) : s.st === 'draft' ? 2 : s.st === 'read' ? 3 : 5;
  return [s.one || at > 0 ? 'Один согласен' : 'Ждём ответа', 'Второй ответ', 'Текст', 'Обе стороны прочли', 'Вышла'].map((x, i) => [x, i < at ? 'ok' : i === at ? 'now' : '']);
}
