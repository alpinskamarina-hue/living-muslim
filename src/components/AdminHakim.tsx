import { TeamFace } from './TeamFace';
import { useSent, sentTime, copyText } from '../sentMark';
import { accessToken } from '../auth';
import { AlarmLearn, hiddenByMark } from './HakimSkills';
import type { HkLearn } from '../hakimLearn';

// «Для владельца» → Хаким (05.12.2026): the owner's technical director. Morning summary, what is broken right now,
// a chat on live numbers, the state of every service and his settings. Data: supabase/hakim.sql; checks, summary
// and answers: api/_hakim.js (through api/push-tick.js and api/ask.js). He never changes anything himself.

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export interface Check { k: string; ok: boolean; ms: number; note: string; at: string }
interface DayRow { k: string; runs: number; fails: number; avg: number; max: number }
export interface Inc { id: number; k: string; title: string; level: 'red' | 'yellow' | 'quiet'; info: Record<string, any>; opened: string; closed?: string | null }
interface Kpi { day?: string; people: number; peoplePrev: number; signins: number; signinsAvg: number; signinsPrev?: number; errors: number; errorsPrev?: number }
export interface Report { day: string; kind: string; text: string; data: { kpi?: Kpi; commits?: { sha: string; msg: string }[]; gaps?: { pages: string[]; sql: string[] }; hits?: Record<string, number> }; at: string }
export type HkSwitch = 'morning' | 'urgent' | 'night' | 'tg' | 'weekly';
export interface HakimSettings extends HkLearn { morning?: boolean; urgent?: boolean; night?: boolean; tg?: boolean; weekly?: boolean; links?: Record<string, boolean>; /** шаг 6: links paused by themselves (api/_link_use.js) */ links_idle?: Record<string, { at?: string; n?: number; keep?: string }>; /** шаг 7 (api/_ship.js) */ ship_watch?: ShipWatch; stale_prs?: StalePr[]; stale_at?: string }
export interface ShipWatch { at: string; prs: number[]; paths?: string[]; prev?: string; st: 'wait' | 'ok' | 'bad' | 'keep' | 'rolled' | 'nobuild'; chk?: string; lines?: string[]; rolled?: string }
export interface StalePr { n: number; t: string; at: string; br: string; url: string; conf?: boolean; prev?: string; /** given to Claude at; its task; merged with the site and the test link opens at */ prep?: string; tid?: string; ready?: string }
export interface HakimState {
  last: Check[]; day: DayRow[]; open: Inc[]; settings: HakimSettings; reports: Report[]; incidents: Inc[];
  today: { people: number; signins: number; errors: number }; subs: number;
}

export async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}

/**
 * Hakim's state for the screens. «Хаким учится» (07.12): an alarm a rule silenced (level 'quiet') is only history,
 * and one the owner called «Ложная тревога» leaves «Решить» and «Сводку» at once (the next round closes it by the rule).
 */
export async function loadState(): Promise<HakimState> {
  const s = await call<HakimState>('lm_admin_hakim');
  if (s) s.open = (s.open || []).filter((i) => i.level !== 'quiet' && !hiddenByMark(s.settings, i));
  return s;
}

/** Hakim's face: the team style «Михраб» (06.12.2026) — blue arch, kufi, beard, gold pulse badge; see TeamFace.tsx. */
export function HakimFace({ size = 46, status }: { size?: number; round?: boolean; status?: 'ok' | 'wait' | 'sleep' }) {
  return <TeamFace id="hakim" size={size} status={status} className="hk-face" />;
}

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
export const fmtWhen = (iso: string) => {
  const d = new Date(iso); const now = new Date();
  const same = d.toDateString() === now.toDateString();
  return same ? fmtTime(iso) : `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} ${fmtTime(iso)}`;
};
export const mins = (iso: string, to?: string | null) => Math.max(1, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(iso)) / 60000));
export const dur = (m: number) => (m < 60 ? `${m} мин` : m < 1440 ? `${Math.round(m / 60)} ч` : `${Math.round(m / 1440)} дн`);

/** **bold** and paragraphs, nothing else (the text is Hakim's own). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i}>{p.split('\n').map((line, j) => (
          <span key={j}>{j > 0 && <br />}{line.replace(/^- /, '• ').split(/(\*\*[^*]+\*\*)/).map((x, n) => (x.startsWith('**') && x.endsWith('**') ? <b key={n}>{x.slice(2, -2)}</b> : <span key={n}>{x}</span>))}</span>
        ))}</p>
      ))}
    </>
  );
}

/** The text the owner copies and gives to Claude. */
function reportFor(i: Inc) {
  const f = i.info || {};
  return [
    'Отчёт Хакима для Claude (Living Muslim):',
    `Что сломалось: ${i.title}`,
    `С какого времени: ${fmtWhen(i.opened)} (${i.closed ? `починилось в ${fmtWhen(i.closed)}` : `уже ${dur(mins(i.opened))}`})`,
    f.who && `Кого касается: ${f.who}`,
    f.checked && `Что проверено: ${f.checked}`,
    f.sample && `Пример ошибки: ${f.sample}`,
    f.files && `Файлы: ${(f.files as string[]).join(', ')}`,
    f.tech && `Где в коде: ${f.tech}`,
    f.todo && `Что предлагаю: ${f.todo}`,
  ].filter(Boolean).join('\n');
}

export const copy = copyText;

export function IncCard({ i, s, onLearn }: { i: Inc; s?: HkLearn; onLearn?: () => void }) {
  const [at, mark] = useSent(`inc:${i.id}`);
  const send = async () => { if (await copy(reportFor(i))) mark(); };
  const f = i.info || {};
  return (
    <section className={`adm-box hk-inc ${i.level}${at ? ' hk-sent' : ''}`}>
      <h3>{i.level === 'red' ? '🔴' : '🟡'} {i.title}</h3>
      <div className="hk-kv">
        <div><span>С какого времени</span>{fmtWhen(i.opened)} ({dur(mins(i.opened))})</div>
        {f.who && <div><span>Кого касается</span>{f.who}</div>}
        {f.checked && <div><span>Что я проверил</span>{f.checked}</div>}
        {f.sample && <div><span>Пример</span>{f.sample}</div>}
        {f.todo && <div><span>Что делать</span>{f.todo}</div>}
      </div>
      <div className="hk-btns">
        {at
          ? <button type="button" className="ghost-btn hk-ok" onClick={send}>✓ Отправлено Claude · {sentTime(at)}</button>
          : <button type="button" className={i.level === 'red' ? 'pri-btn hk-red' : 'ghost-btn'} onClick={send}>Скопировать отчёт для Claude</button>}
      </div>
      {at && <p className="tiny">Отчёт скопирован. Вставь его в чат с Claude, он исправит через тестовую ссылку.</p>}
      <AlarmLearn i={i} s={s} onDone={onLearn} />
    </section>
  );
}

/** Hakim's state (for «Штаб»). */
export const hakimLoad = loadState;
export const hakimSet = (p: HakimSettings) => call<HakimSettings>('lm_admin_hakim_set', { p_settings: p });
export { Rich };
