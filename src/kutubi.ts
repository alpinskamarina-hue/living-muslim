// «Кутуби · библиотекарь» (09.12.2026, mockup /mnt/project-files/books-agent approved): data of «Штаб» → Кутуби
// (supabase/kutubi.sql) and his server actions (api/ask.js op 'kutubi' → api/_kutubi.js).
// Books come from the owner's Telegram (our bot) and from open libraries; two shelves: «Только мне» and «Для всех».
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type KbLic = 'free' | 'perm' | 'ask' | 'paid' | 'pirate';
export type KbShelf = 'none' | 'mine' | 'all';
export type KbGenre = 'islam' | 'self' | 'biz' | 'tech' | 'fiction';
/** «Для кого» (09.12.2026, mockup /mnt/project-files/books-shelves): [] = всем. spouses = 18+, never in «Детям». */
export type KbAud = 'sisters' | 'brothers' | 'parents' | 'spouses' | 'kids';
export type KbTopic = 'aqida' | 'quran' | 'sira' | 'heart' | 'fiqh' | 'money' | 'history' | 'mind' | 'other';
export type KbAge = '' | '3-6' | '7-10' | '11-14';
export const KB_AUD: Record<KbAud, string> = { sisters: 'Сёстрам', brothers: 'Братьям', parents: 'Родителям', spouses: 'Супругам 18+', kids: 'Детям' };
/** The order of the theme shelves in «Книги». */
export const KB_TOPICS: KbTopic[] = ['sira', 'heart', 'aqida', 'quran', 'fiqh', 'money', 'history', 'mind', 'other'];
export const KB_TOPIC: Record<KbTopic, string> = { aqida: 'Вера', quran: 'Коран и тафсир', sira: 'Сира и сахабы', heart: 'Сердце и нравы', fiqh: 'Фикх', money: 'Деньги', history: 'История', mind: 'Мышление', other: 'Разное' };
export const KB_TOPIC_C: Record<KbTopic, string> = { aqida: '#1f5a45', quran: '#11553a', sira: '#2f5f86', heart: '#7a3d54', fiqh: '#8a5a24', money: '#6b6b2a', history: '#4a4a6a', mind: '#3d6b6b', other: '#5a5a5a' };
export const KB_AGES: KbAge[] = ['3-6', '7-10', '11-14'];
export interface KbBook {
  id: number; created: string; src: 'tg' | 'lib' | 'ask'; title: string; author: string; year: number | null; lang: string; genre: KbGenre;
  about: string; lic: KbLic; lic_why: string; shelf: KbShelf; status: 'wait' | 'ok' | 'off';
  file: { url?: string; name?: string; kind?: 'pdf' | 'epub' | 'txt'; size?: number; src?: string };
  link: string; tg: { chat?: number; title?: string; msg?: number; q?: number }; task: string; edited: string | null;
  aud?: KbAud[]; topic?: KbTopic | ''; age?: KbAge; orig?: string; sorted?: string | null; fixed?: string | null;
}
export interface KbTask { id: string; t: string; n: number; dow: number | null; on: boolean; lang?: string }
export interface KbCfg {
  hired?: boolean; off?: boolean;
  libs?: { gut?: boolean; ol?: boolean; ws?: boolean };
  tasks?: KbTask[];
  trust?: { lib?: 'ask' | 'report' | 'self' };
  never?: string[];
}
export interface KbChat { title: string; type: string; on: boolean; gone?: boolean; at: string }
export interface KutubiState {
  cfg: KbCfg;
  tg: { linked: boolean; owner?: { chat: number; name: string; at: string }; bot?: string; chats?: Record<string, KbChat>; hook?: { ok: boolean; url?: string; pending?: number; err?: string; err_at?: string | null; at?: string } };
  st: { last?: string; last_say?: string; last_n?: number; error?: string | null };
  books: KbBook[];
  n: { all: number; mine: number; wait: number; off: number; unsorted?: number; check?: number };
}
/** A book of the shelf «Для всех» (Книги → «Библиотека Living Muslim»). */
export interface LibBook { id: number; title: string; author: string; year: number | null; lang: string; genre: KbGenre; about: string; url: string; kind: 'pdf' | 'epub' | 'txt'; size: number; aud?: KbAud[]; topic?: KbTopic | ''; age?: KbAge; orig?: string; name?: string }

export const KB_LIC: Record<KbLic, [string, 'g' | 'y' | 'r' | 'p']> = {
  free: ['Свободная', 'g'], perm: ['Есть разрешение', 'p'], ask: ['Права неясны', 'y'], paid: ['Платная', 'r'], pirate: ['Пиратская', 'r'],
};
export const KB_SRC: Record<KbBook['src'], string> = { tg: 'Telegram', lib: 'задача', ask: 'твоя просьба' };
export const KB_LIBS: { k: 'gut' | 'ol' | 'ws'; n: string; d: string }[] = [
  { k: 'ws', n: 'Викитека', d: 'старые книги и переводы на русском' },
  { k: 'ol', n: 'Internet Archive / Open Library', d: 'только «public domain»' },
  { k: 'gut', n: 'Project Gutenberg', d: 'классика, в основном на английском' },
];
export const KB_DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

async function rpc<T>(fn: string, args: Record<string, unknown> = {}, anon = false): Promise<T> {
  const t = anon ? null : await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export async function kutubiOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; text?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'kutubi', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export const kutubiLoad = (days = 60) => rpc<KutubiState | null>('lm_kutubi_state', { p_days: days });
export const kutubiCfgSet = (c: KbCfg & { chat?: { id: string; on: boolean }; chat_del?: string; unlink?: boolean }) => rpc<KbCfg>('lm_kutubi_cfg_set', { p_cfg: c });
export type KbEdit = { title?: string; author?: string; about?: string; aud?: KbAud[]; topic?: KbTopic; age?: KbAge; ok?: boolean };
/** The owner fixes how Кутуби sorted a book (id 0 + ok: «всё верно» for every sorted book). */
export const kutubiEdit = (id: number, patch: KbEdit) => rpc<{ r: string }>('lm_kutubi_edit', { p_id: id, p_patch: patch });
export const kutubiAct = (id: number, act: 'mine' | 'all' | 'off' | 'back', perm = false) => rpc<{ r: string }>('lm_kutubi_act', { p_id: id, p_act: act, p_perm: perm });
/** The shelf «Для всех» for every user (no sign-in needed). Before kutubi.sql is run: an empty list. */
export const booksLib = () => rpc<LibBook[]>('lm_books_lib', {}, true).catch(() => [] as LibBook[]);

export const kbWaiting = (s: KutubiState | null) => (s?.books ?? []).filter((b) => b.status === 'wait');
export const kbMine = (s: KutubiState | null) => (s?.books ?? []).filter((b) => b.status === 'ok' && b.shelf === 'mine' && b.file?.url);
export const kbMb = (n?: number) => (n ? `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',')} МБ` : '');
