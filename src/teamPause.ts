// Пауза и выключение помощников Штаба (07.12.2026, макет /mnt/project-files/team-pause/mockup.png утверждён).
// State in hakim_settings.s.pause (supabase/team-pause.sql); the server side is api/_pause.js: a paused assistant has
// no cron and no model calls; what it made stays. Until team-pause.sql is run, the owner's changes go through
// lm_admin_hakim_set (same place, without the indelible journal), so the switch works from the first minute.
import { accessToken } from './auth';
import type { AgentId } from './hq';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export interface PauseEntry { mode: 'pause' | 'off' | 'on'; until: string | null; at: string; by: 'owner' | 'auto'; why?: 'money' | 'cap' | 'all'; warned?: string }
export interface PauseAuto { money?: boolean; cap?: number }
export interface PauseLog { at: string; agent: string; what: string; by: string }
export interface PauseData { pause: Partial<Record<AgentId, PauseEntry>>; auto: PauseAuto; log: PauseLog[]; week: Record<string, number>; v2: boolean }

/** Which model sources (lm_ai_cost.src) belong to which assistant: the money a pause saves. Same as api/_pause.js. */
export const AGENT_SRC: Partial<Record<AgentId, string[]>> = { hakim: ['hakim', 'blog'], katiba: ['katiba'], amin: ['amin'], khabar: ['khabar'], bashir: ['bashir'], rashid: ['rashid'], muhtasib: ['muhtasib'], khadija: ['hq'], khazin: [] };
/** Can be paused (Обращения is the people's own assistants: never). */
export const PAUSABLE = new Set<AgentId>(['khadija', 'hakim', 'katiba', 'amin', 'khabar', 'bashir', 'rashid', 'muhtasib', 'khazin']);
/** Safety and the owner's mail of the team: at most 7 days, a warning, never stopped by the automatic rules. */
export const GUARDS = new Set<AgentId>(['hakim', 'muhtasib', 'khadija']);

/** What stops and what stays, for the sheet (screen 2 of the mockup). */
export const STOPS: Partial<Record<AgentId, [string, string]>> = {
  khadija: ['сводки утром и вечером, «ещё раз» по срочному, ответы в «Спросить»', 'помощники пишут тебе сами, напрямую, как до неё'],
  hakim: ['проверки сайта каждые 15 минут, утренняя сводка, слежка за статьями блога, его чат', 'старые проверки, отчёты и открытые проблемы'],
  katiba: ['черновики постов по утрам, автопубликация в 12:00, «Написать пост», «Поправить»', 'утверждённые тобой посты и черновики'],
  amin: ['разбор почты каждые 15 минут и черновики ответов', 'письма лежат в Zoho, готовые черновики можно отправить'],
  khabar: ['чтение новостных лент и «Умма за день»', 'новости, что ждут тебя, можно опубликовать'],
  bashir: ['поиск вопросов в соцсетях, черновики ответов, расходы Treg', 'готовые черновики: можно открыть и отправить'],
  rashid: ['IndexNow, Search Console, проверка статей и отчёты', 'задачи и отчёты, что уже есть'],
  muhtasib: ['разбор жалоб, анкет Никаха, гидов, халяля и постов', 'всё новое ждёт тебя во «Вручную», срочное Хадиджа пришлёт сразу'],
  khazin: ['проверка оплат каждые 15 минут, «Pro заканчивается», сводка', 'сами оплаты приходят как обычно, их видно во «Вручную»'],
};
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (r.status === 404) throw Object.assign(new Error('nofn'), { nofn: true });
  if (!r.ok) throw new Error(String(r.status));
  const txt = await r.text();
  return txt ? (JSON.parse(txt) as T) : null;
}
const nofn = (e: unknown) => Boolean((e as { nofn?: boolean })?.nofn);

export async function pauseLoad(): Promise<PauseData | null> {
  try {
    const r = await rpc<Omit<PauseData, 'v2'>>('lm_admin_agent_pauses');
    return r ? { pause: r.pause || {}, auto: r.auto || {}, log: r.log || [], week: r.week || {}, v2: true } : null;
  } catch (e) {
    if (!nofn(e)) throw e;
    const s = await rpc<Record<string, unknown>>('lm_admin_hakim_set', { p_settings: {} });
    if (!s) return null;
    return { pause: (s.pause as PauseData['pause']) || {}, auto: (s.pause_auto as PauseAuto) || {}, log: (s.pause_log as PauseLog[]) || [], week: {}, v2: false };
  }
}

/** Set one assistant: state null = работает. `cur` is the screen's data (for the fallback before the SQL). */
export async function pauseSet(agent: AgentId, state: PauseEntry | null, what: string, cur: PauseData | null): Promise<void> {
  try {
    await rpc('lm_admin_agent_pause', { p_agent: agent, p_state: state, p_what: what });
  } catch (e) {
    if (!nofn(e)) throw e;
    const pause = { ...(cur?.pause || {}) };
    if (state) pause[agent] = state; else delete pause[agent];
    const log = [{ at: new Date().toISOString(), agent, what, by: 'owner' }, ...(cur?.log || [])].slice(0, 40);
    await rpc('lm_admin_hakim_set', { p_settings: { pause, pause_log: log } });
  }
}

export async function pauseAutoSet(p: PauseAuto, cur: PauseData | null): Promise<void> {
  try {
    await rpc('lm_admin_agent_pause_auto', { p });
  } catch (e) {
    if (!nofn(e)) throw e;
    await rpc('lm_admin_hakim_set', { p_settings: { pause_auto: { ...(cur?.auto || {}), ...p } } });
  }
}

/**
 * «Включить»: a plain switch on, but after an automatic pause the rules leave the assistant alone for a while
 * (money: 1 hour, the daily cap: until the next UTC midnight), or they would pause it again the next minute.
 */
export function switchOnState(p: PauseEntry | null | undefined): PauseEntry | null {
  if (!p || p.by !== 'auto' || (p.why !== 'money' && p.why !== 'cap')) return null;
  const until = p.why === 'cap' ? (() => { const t = new Date(); t.setUTCHours(24, 0, 0, 0); return t.toISOString(); })() : new Date(Date.now() + 3600000).toISOString();
  return { mode: 'on', until, at: new Date().toISOString(), by: 'owner', why: p.why };
}

/** The entry if paused or off right now. */
export function pausedOf(d: PauseData | null, id: AgentId, now = Date.now()): PauseEntry | null {
  const p = d?.pause?.[id];
  if (!p || p.mode === 'on') return null;
  if (p.mode === 'off' || !p.until) return p;
  return Date.parse(p.until) > now ? p : null;
}

const TZ = 'Europe/Amsterdam';
export const whenRu = (iso: string) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const plural = (n: number, a: string, b: string, c: string) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
export function leftRu(iso: string): string {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return 'уже вышел';
  const h = Math.round(ms / 3600000);
  if (h < 1) return `осталось ${Math.max(1, Math.round(ms / 60000))} мин`;
  if (h < 36) return `осталось ${h} ${plural(h, 'час', 'часа', 'часов')}`;
  const d = Math.round(h / 24);
  return `осталось ${d} ${plural(d, 'день', 'дня', 'дней')}`;
}
/** One line for «Команда»: «пауза до пт, 12 дек., 09:00 · осталось 4 дня» / «пауза до включения» / «выключен с 05.12». */
export function pauseLine(p: PauseEntry): string {
  const why = p.why === 'money' ? ' · кончились деньги на ИИ' : p.why === 'cap' ? ' · предел расходов за день' : '';
  if (p.mode === 'off') return `выключен с ${new Date(p.at).toLocaleDateString('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit' })}`;
  return p.until ? `пауза до ${whenRu(p.until)} · ${leftRu(p.until)}${why}` : `пауза до включения${why}`;
}

export const weekUsd = (d: PauseData | null, id: AgentId) => (AGENT_SRC[id] || []).reduce((s, x) => s + Number(d?.week?.[x] || 0), 0);
export const usd = (n: number) => `$${n.toFixed(2).replace('.', ',')}`;

/** «Поставил Башира», «Включил Хадиджу». */
export const ACC: Partial<Record<AgentId, string>> = { khadija: 'Хадиджу', hakim: 'Хакима', katiba: 'Марьям Катибу', amin: 'Амина', khabar: 'Хабара', bashir: 'Башира', rashid: 'Рашида', muhtasib: 'Мухтасиба', khazin: 'Хазина' };
export const acc = (id: AgentId, name: string) => ACC[id] || name;

/** The choices of the sheet. ms null = до включения. */
export const SPANS: { k: string; t: string; on: string; ms: number | null }[] = [
  { k: '1h', t: '1 час', on: 'на 1 час', ms: 3600000 },
  { k: '1d', t: '1 день', on: 'на 1 день', ms: 86400000 },
  { k: '3d', t: '3 дня', on: 'на 3 дня', ms: 3 * 86400000 },
  { k: '7d', t: 'Неделя', on: 'на неделю', ms: 7 * 86400000 },
  { k: '30d', t: 'Месяц', on: 'на месяц', ms: 30 * 86400000 },
  { k: 'date', t: 'До даты…', on: '', ms: 0 },
  { k: 'open', t: 'До включения', on: 'до включения', ms: null },
];
export const GUARD_SPANS = ['1h', '1d', '3d', '7d', 'date'];
export const MAX_GUARD_MS = 7 * 86400000;
