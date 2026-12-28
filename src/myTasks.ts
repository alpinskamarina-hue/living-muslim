// «Мои задачи» (17.12.2026, mockup /mnt/project-files/my-tasks approved by Ильгиз «Утверждаю»): his own kanban of
// tasks, plans and ideas, the fifth tab of the Штаб. The list lives in lm_my_tasks (supabase/my-tasks.sql).
// «Отдать помощнику» makes a normal team task (src/rashid.ts rsTasksAdd, from 'mine'); the card keeps its id (tk) and
// reads where it is from the team list, so the assistant's work moves the card by itself.
import { accessToken } from './auth';
import type { RsTask, RsTo } from './rashid';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type MyCol = 'idea' | 'todo' | 'work' | 'done';
export const MY_COLS: MyCol[] = ['idea', 'todo', 'work', 'done'];
export const MY_COL: Record<MyCol, string> = { idea: 'Идеи', todo: 'Сделать', work: 'В работе', done: 'Готово' };
export const MY_COL_SUB: Record<MyCol, string> = { idea: 'на будущее, без срока', todo: 'решил, что нужно', work: 'у тебя или у помощника', done: 'за 30 дней' };
export const MY_TAGS = ['Приложение', 'Маркетинг', 'Контент', 'Компания', 'Деньги'] as const;

export interface MyTask {
  id: string; t: string; note?: string; col: MyCol; tag?: string; hi?: boolean; due?: string;
  at: string; moved?: string; done?: string;
  /** Given to an assistant: the id of the team task and to whom. */
  tk?: string; to?: RsTo; gave?: string;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}

export const myLoad = async (): Promise<MyTask[]> => ((await rpc<{ list: MyTask[] } | null>('lm_my_tasks_get'))?.list || []);
/** Done cards are kept 30 days. */
const DAY = 86400000;
export const myTrim = (xs: MyTask[]) => xs.filter((x) => x.col !== 'done' || Date.now() - Date.parse(x.done || x.moved || x.at) < 30 * DAY).slice(0, 500);
export const mySave = async (xs: MyTask[]) => ((await rpc<{ list: MyTask[] } | null>('lm_my_tasks_set', { p_v: { list: myTrim(xs) } }))?.list || xs);
export const myNew = (t: string, col: MyCol = 'idea', extra: Partial<MyTask> = {}): MyTask =>
  ({ id: `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, t: t.trim(), col, at: new Date().toISOString(), ...extra });

/** The team task of a card that was given to an assistant (null: not given or no longer in the list). */
export const myLinked = (x: MyTask, team: RsTask[]) => (x.tk ? team.find((y) => y.id === x.tk) || null : null);
/** The column the card shows: a given card follows its assistant (finished there = «Готово» here). */
export function myColOf(x: MyTask, team: RsTask[]): MyCol {
  const y = myLinked(x, team);
  if (!y) return x.col;
  if (y.st === 'done') return 'done';
  if (y.st === 'no') return x.col === 'work' ? 'todo' : x.col;
  return 'work';
}
/** The number on the tab: «Сделать» + «В работе». */
export const myCount = (xs: MyTask[], team: RsTask[]) => xs.filter((x) => { const c = myColOf(x, team); return c === 'todo' || c === 'work'; }).length;

// ===== who fits a card best (the gold ring on the faces) =====
const FIT: [RsTo, RegExp][] = [
  ['hakim', /баг|ошибк|код|сайт|приложени|страниц|кнопк|экран|сервер|база|supabase|vercel|домен|скорост|тех|сломал|не работает|вход|пуш/i],
  ['rashid', /seo|geo|google|гугл|яндекс|bing|индекс|поиск|запрос|ключев|выдач/i],
  ['katiba', /блог|стать|главн\w* круг|пост в круг|текст/i],
  ['safir', /reels|рилс|instagram|инстаграм|shorts|шортс|youtube|ютуб|telegram|телеграм|соцсет|видео|ролик|сторис/i],
  ['bashir', /реклам|маркетинг|продвиж|канал|аудитор|блогер|охват|reddit|партн[её]р|продаж|рост/i],
  ['khazin', /деньг|оплат|цен[аыу]|бюджет|расход|подписк|stripe|крипт|ндс|налог|счёт|счет|€|\$|стоит/i],
  ['amin', /почт|письм|mail|ящик|zoho|brevo/i],
  ['kutubi', /книг|библиот/i],
  ['muallim', /курс|урок|обучени/i],
  ['muhtasib', /жалоб|модерац|никах|анкет|бан|спам/i],
  ['khabar', /новост|умм[аы]/i],
];
const TAG_FIT: Record<string, RsTo[]> = { Приложение: ['hakim'], Маркетинг: ['bashir', 'safir'], Контент: ['katiba', 'rashid'], Компания: ['khazin'], Деньги: ['khazin'] };
/** Up to two assistants who fit a card by its words and topic, best first. */
export function myFit(x: Pick<MyTask, 't' | 'note' | 'tag'>): RsTo[] {
  const s = `${x.t} ${x.note || ''}`;
  const out: RsTo[] = [];
  for (const [id, re] of FIT) if (re.test(s) && !out.includes(id)) out.push(id);
  for (const id of TAG_FIT[x.tag || ''] || []) if (!out.includes(id)) out.push(id);
  return out.slice(0, 2);
}
/** Хадиджа «сама решит»: the best fit, else Хаким (he is the way to Claude and knows the project). */
export const myKhadijaPick = (x: Pick<MyTask, 't' | 'note' | 'tag'>): RsTo => myFit(x)[0] || 'hakim';
