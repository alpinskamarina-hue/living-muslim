import { useEffect, useRef, useState } from 'react';
import { TeamFace } from './TeamFace';
import { useSent, sentTime, copyText } from '../sentMark';
import { accessToken } from '../auth';
import { currentSubscription } from '../push';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { HakimBlog } from './AdminBlogReview';
import { HakimSkills, AlarmLearn, LearnWeek, hiddenByMark } from './HakimSkills';
import { HakimSec } from './HakimSec';
import type { HkLearn } from '../hakimLearn';
import { RashidInbox, TaskOffer } from './RashidInbox';

// «Для владельца» → Хаким (05.12.2026): the owner's technical director. Morning summary, what is broken right now,
// a chat on live numbers, the state of every service and his settings. Data: supabase/hakim.sql; checks, summary
// and answers: api/_hakim.js (through api/push-tick.js and api/ask.js). He never changes anything himself.

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const REPO = 'alpinskamarina-hue/living-muslim';

interface Check { k: string; ok: boolean; ms: number; note: string; at: string }
interface DayRow { k: string; runs: number; fails: number; avg: number; max: number }
export interface Inc { id: number; k: string; title: string; level: 'red' | 'yellow' | 'quiet'; info: Record<string, any>; opened: string; closed?: string | null }
interface Kpi { day?: string; people: number; peoplePrev: number; signins: number; signinsAvg: number; signinsPrev?: number; errors: number; errorsPrev?: number }
export interface Report { day: string; kind: string; text: string; data: { kpi?: Kpi; commits?: { sha: string; msg: string }[]; gaps?: { pages: string[]; sql: string[] }; hits?: Record<string, number> }; at: string }
export type HkSwitch = 'morning' | 'urgent' | 'night' | 'tg' | 'weekly';
export interface HakimSettings extends HkLearn { morning?: boolean; urgent?: boolean; night?: boolean; tg?: boolean; weekly?: boolean; links?: Record<string, boolean> }
export interface HakimState {
  last: Check[]; day: DayRow[]; open: Inc[]; settings: HakimSettings; reports: Report[]; incidents: Inc[];
  today: { people: number; signins: number; errors: number }; subs: number;
}
interface Msg { role: 'user' | 'assistant'; content: string; task?: { to: string; t: string } }

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}

/**
 * Hakim's state for the screens. «Хаким учится» (07.12): an alarm a rule silenced (level 'quiet') is only history,
 * and one the owner called «Ложная тревога» leaves «Решить» and «Сводку» at once (the next round closes it by the rule).
 */
async function loadState(): Promise<HakimState> {
  const s = await call<HakimState>('lm_admin_hakim');
  if (s) s.open = (s.open || []).filter((i) => i.level !== 'quiet' && !hiddenByMark(s.settings, i));
  return s;
}

/** Hakim's face: the team style «Михраб» (06.12.2026) — blue arch, kufi, beard, gold pulse badge; see TeamFace.tsx. */
export function HakimFace({ size = 46, status }: { size?: number; round?: boolean; status?: 'ok' | 'wait' | 'sleep' }) {
  return <TeamFace id="hakim" size={size} status={status} className="hk-face" />;
}

const CORE: Record<string, string> = { site: 'Сайт living-muslim.app', app: 'Приложение /app', db: 'База Supabase', auth: 'Вход', ai: 'Помощник ИИ', mail: 'Письма Brevo', push: 'Пуш-уведомления',
  deploy: 'Выкладка на сайт', domain: 'Домен и сертификат', dns: 'Почтовые записи домена', captcha: 'Защита форм (Turnstile)', tg: 'Telegram-бот', maps: 'Google Карты', ga: 'Google Analytics', yt: 'Видео YouTube', owner_push: 'Пуши команды тебе' };
const PAGES: Record<string, string> = {
  investors: 'Для инвесторов', services: 'Сервисы', blog: 'Блог', guide: 'Гид', prayer: 'Время намаза', qibla: 'Кибла', mosques: 'Мечети рядом', zakat: 'Закят',
  test: 'Тесты', quran: 'Коран', azkar: 'Азкары', khutba: 'Хутба', courses: 'Курсы', new: 'Новый путь', food: 'Питание', umrah: 'Умра', basket: 'Корзина',
  books: 'Книги', ramadan: 'Рамадан', arabic: 'Арабский', english: 'Английский', workout: 'Тренировки', ask: 'Помощник', nikah: 'Никах', halal: 'Халяль-сканер',
  news: 'Новости', ramadan27: 'Рамадан 2027', namaz: 'Как совершать намаз', dua: 'Дуа', legal: 'Документы', hq: 'Штаб',
};
const nameOf = (k: string): string => (k.startsWith('slow:') ? nameOf(k.slice(5)) : k.startsWith('pg:') ? PAGES[k.slice(3)] ?? k.slice(3) : CORE[k] ?? (k === 'errors' ? 'Ошибки у людей' : k === 'sql' ? 'SQL в базе' : k));
const LIGHTS: [string, string[]][] = [['Сайт и приложение', ['site', 'app']], ['База и вход', ['db', 'auth']], ['Помощник ИИ', ['ai']], ['Письма (Brevo)', ['mail']], ['Пуш-уведомления', ['push']], ['Выкладка и домен', ['deploy', 'sitemap', 'domain', 'dns']], ['Подключённые сервисы', ['captcha', 'tg', 'maps', 'ga', 'yt']], ['Страницы сервисов', ['pg:']]];

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const fmtWhen = (iso: string) => {
  const d = new Date(iso); const now = new Date();
  const same = d.toDateString() === now.toDateString();
  return same ? fmtTime(iso) : `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} ${fmtTime(iso)}`;
};
const mins = (iso: string, to?: string | null) => Math.max(1, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(iso)) / 60000));
const dur = (m: number) => (m < 60 ? `${m} мин` : m < 1440 ? `${Math.round(m / 60)} ч` : `${Math.round(m / 1440)} дн`);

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

function Delta({ a, b, bad }: { a: number; b?: number; bad?: boolean }) {
  if (b == null) return null;
  const d = a - b;
  if (!d) return <span className="hk-d">как позавчера</span>;
  return <span className={`hk-d ${(d > 0) !== Boolean(bad) ? 'u' : 'n'}`}>{d > 0 ? '▲' : '▼'} {Math.abs(d)}</span>;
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

const copy = copyText;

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

// ===== chat =====

const CHAT = 'lm.hakim.chat';
const CHIPS = ['Что ждёт моей проверки?', 'Откуда пришли люди за неделю?', 'Что сломалось за неделю?', 'Какой сервис растёт?'];

function Chat() {
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(localStorage.getItem(CHAT) || '[]'); } catch { return []; } });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // Voice, as with Марьям: the text appears in the field, he reads it and sends with ➤ (or adds more).
  const mic = useRef<Listening | null>(null);
  const [rec, setRec] = useState(false);
  const [micErr, setMicErr] = useState('');
  useEffect(() => () => mic.current?.abort(), []);
  const startMic = () => {
    if (busy || rec) return;
    setMicErr(''); hush();
    if (!sttAvailable()) { setMicErr('Здесь запись голоса не работает. Нажми микрофон на клавиатуре телефона и говори, текст появится в поле.'); return; }
    const before = q.trim();
    const l = listen('ru-RU', (t) => setQ(before ? `${before} ${t}` : t), (t0, e) => {
      const t = before ? `${before} ${t0}`.trim() : t0;
      mic.current = null; setRec(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') { setMicErr('Нет доступа к микрофону. Разреши его в настройках браузера для этого сайта.'); return; }
      if (e && !t) { setMicErr('Не получилось распознать. Попробуй ещё раз или напиши.'); return; }
      setQ((x) => (t || x).trim());
    });
    if (!l) { setMicErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
    try { navigator.vibrate?.(10); } catch { /* */ }
  };
  const cancelMic = () => { mic.current?.abort(); mic.current = null; setRec(false); setQ(''); };
  useEffect(() => { try { localStorage.setItem(CHAT, JSON.stringify(msgs.slice(-30))); } catch { /* */ } end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);

  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', content: text }];
    setMsgs(next); setQ(''); setBusy(true);
    try {
      const t = await accessToken();
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'hakim', messages: next.slice(-12) }) });
      const j = await r.json().catch(() => ({}));
      setMsgs([...next, { role: 'assistant', task: r.ok && j.task ? j.task : undefined, content: r.ok ? j.text : r.status === 403 ? 'Я отвечаю только владельцу. Войди своей почтой.' : 'Не получилось ответить, попробуй ещё раз через минуту.' }]);
    } catch {
      setMsgs([...next, { role: 'assistant', content: 'Нет связи. Попробуй ещё раз.' }]);
    } finally { setBusy(false); }
  };

  return (
    <div className="hk-chat">
      {!msgs.length && <p className="tiny">Спроси голосом или текстом: посещаемость, регистрации, ошибки, сервисы, код и всё из вкладок «Для владельца» (жалобы, халяль, гиды, круги, курсы, никах, садака). Я вижу живые цифры за 60 дней.</p>}
      {msgs.map((m, i) => (
        <div key={i} className={m.role === 'user' ? 'hk-me' : 'hk-him'}>
          {m.role === 'user' ? m.content : <Rich text={m.content} />}
          {m.role === 'assistant' && /Отчёт Хакима для Claude/.test(m.content) && <CopyBtn text={m.content.slice(m.content.indexOf('Отчёт Хакима'))} />}
          {m.task && <TaskOffer task={m.task} from="chat:hakim" />}
        </div>
      ))}
      {busy && <div className="hk-him hk-typing">Хаким смотрит данные…</div>}
      <div ref={end} />
      <div className="hk-chips">{CHIPS.map((c) => <button key={c} type="button" onClick={() => ask(c)} disabled={busy}>{c}</button>)}</div>
      <form className={`hk-input${rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); if (rec) mic.current?.stop(); else ask(q); }}>
        {rec && <button type="button" className="hk-mic-x" onClick={cancelMic} aria-label="Отменить запись">✕</button>}
        <textarea value={q} onChange={(e) => setQ(e.target.value)} readOnly={rec} placeholder={rec ? 'Говори, я слушаю… Нажми ■, когда закончишь' : 'Напиши или скажи вопрос…'} rows={1} maxLength={2000} />
        {rec
          ? <button key="stop" type="submit" className="hk-mic on" aria-label="Остановить запись"><i /></button>
          : q.trim()
            ? <button key="send" type="submit" className="pri-btn" disabled={busy}>➤</button>
            : <button key="mic" type="button" className="hk-mic" disabled={busy} onClick={startMic} aria-label="Сказать голосом">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              </button>}
      </form>
      {micErr && <p className="tiny hk-warn">{micErr}</p>}
      {msgs.length > 0 && <button type="button" className="link-btn" onClick={() => setMsgs([])}>Очистить переписку</button>}
    </div>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="ghost-btn hk-copy" onClick={async () => setOk(await copy(text))}>{ok ? 'Скопировано ✓' : 'Скопировать отчёт для Claude'}</button>;
}

// ===== services =====

function Services({ st, onCheck, busy }: { st: HakimState; onCheck: () => void; busy: boolean }) {
  const [commits, setCommits] = useState<{ sha: string; msg: string; at: string }[] | null>(null);
  useEffect(() => {
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    fetch(`https://api.github.com/repos/${REPO}/commits?sha=main&since=${since}&per_page=60`).then((r) => (r.ok ? r.json() : [])).then((l: any[]) => setCommits(l.map((c) => ({ sha: c.sha.slice(0, 7), msg: String(c.commit?.message || '').split('\n')[0], at: c.commit?.author?.date })))).catch(() => setCommits([]));
  }, []);
  const day = new Map(st.day.map((d) => [d.k, d]));
  const at = st.last.length ? st.last.reduce((a, c) => (c.at > a ? c.at : a), st.last[0].at) : '';
  const CORE_ORDER = ['site', 'app', 'db', 'auth', 'ai', 'mail', 'push', 'deploy', 'sitemap', 'domain', 'dns', 'captcha', 'tg', 'maps', 'ga', 'yt'];
  const order = (c: Check) => (c.k.startsWith('pg:') ? 100 : CORE_ORDER.indexOf(c.k) + 1 || 50);
  const rows = [...st.last].sort((a, b) => order(a) - order(b));
  const sql = st.open.find((i) => i.k === 'sql');
  return (
    <>
      <section className="adm-box">
        <div className="hk-row-h"><h3>Сервисы{at ? ` · проверено в ${fmtTime(at)}` : ''}</h3><button type="button" className="link-btn" onClick={onCheck} disabled={busy}>{busy ? 'Проверяю…' : '↻ Проверить сейчас'}</button></div>
        {!rows.length && <p className="tiny">Первая проверка будет в течение 15 минут после выкладки.</p>}
        {rows.map((c) => {
          const d = day.get(c.k);
          // «⚠» in a note: works, but worth a look (no alarm). External services are not judged by speed.
          const slow = c.ok && ((c.ms > 3000 && (['site', 'app', 'db', 'auth'].includes(c.k) || c.k.startsWith('pg:'))) || (c.note || '').startsWith('⚠'));
          return (
            <div key={c.k} className="hk-svc">
              <i className={`hk-dot ${!c.ok ? (st.open.some((i) => i.k === c.k) ? 'r' : 'y') : slow ? 'y' : ''}`} />
              <span>{nameOf(c.k)}{c.note && <small> · {c.note}</small>}{d && d.fails > 0 && <small className="hk-warn"> · сбоев за сутки: {d.fails}</small>}</span>
              <small>{c.ms ? `${(c.ms / 1000).toFixed(1)} с` : ''}</small>
            </div>
          );
        })}
      </section>
      <section className="adm-box">
        <h3>Код и выкладки · 7 дней</h3>
        {commits === null ? <p className="tiny">Загружаю…</p> : (
          <>
            <div className="hk-svc"><i className="hk-dot" /><span>Изменений на сайте: {commits.length >= 60 ? '60+' : commits.length}</span><small>GitHub</small></div>
            <div className="hk-svc"><i className="hk-dot y" /><span>Функций api/: 12 из 12 (лимит Vercel Hobby)</span><small>новые только внутри</small></div>
            <div className="hk-svc"><i className={`hk-dot ${sql ? 'y' : ''}`} /><span>{sql ? sql.title : 'Весь SQL запущен'}</span><small>Supabase</small></div>
            {commits.slice(0, 6).map((c) => <p key={c.sha} className="tiny hk-commit">{fmtWhen(c.at)} · {c.msg}</p>)}
          </>
        )}
      </section>
      {st.incidents.length > 0 && (
        <section className="adm-box">
          <h3>История сбоев</h3>
          {st.incidents.slice(0, 12).map((i) => (
            <div key={i.id} className="hk-svc"><i className={`hk-dot ${i.closed || i.level === 'quiet' ? '' : i.level === 'red' ? 'r' : 'y'}`} /><span>{i.title}{i.info?.rule && <small> · 🤫 {i.level === 'quiet' ? 'промолчал' : 'только жёлтое'} по правилу «{String(i.info.rule.t).slice(0, 60)}»</small>}</span><small>{fmtWhen(i.opened)}{i.closed ? ` · ${dur(mins(i.opened, i.closed))}` : ' · сейчас'}</small></div>
          ))}
        </section>
      )}
      <p className="tiny">Хаким читает код и журналы, но ничего не меняет сам: ни код, ни базу, ни настройки.</p>
    </>
  );
}

// ===== settings =====

function SettingsView({ st, reload }: { st: HakimState; reload: () => void }) {
  const [s, setS] = useState<HakimSettings>(st.settings || {});
  const [here, setHere] = useState<boolean | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    currentSubscription().then(async (sub) => {
      if (!sub) { setHere(false); return; }
      setHere(Boolean(await call<boolean>('lm_admin_hakim_has_sub', { p_endpoint: sub.endpoint }).catch(() => false)));
    }).catch(() => setHere(false));
  }, []);
  const flip = async (k: HkSwitch, v: boolean) => {
    setS({ ...s, [k]: v });
    try { setS(await call<HakimSettings>('lm_admin_hakim_set', { p_settings: { [k]: v } })); } catch { setMsg('Не сохранилось, попробуй ещё раз.'); }
  };
  const phone = async (on: boolean) => {
    setMsg('');
    const sub = await currentSubscription();
    if (!sub) { setMsg('Сначала включи уведомления на этом телефоне: Профиль → Напоминания.'); return; }
    const r = await call<string>('lm_admin_hakim_sub', { p_endpoint: sub.endpoint, p_on: on }).catch(() => 'err');
    if (r === 'ok') { setHere(on); reload(); } else setMsg(r === 'no push' ? 'Сначала включи уведомления на этом телефоне: Профиль → Напоминания.' : 'Не получилось, попробуй ещё раз.');
  };
  const T = ({ k, label, def = true }: { k: HkSwitch; label: string; def?: boolean }) => (
    <label className="hk-tog"><span>{label}</span><span className="switch"><input type="checkbox" checked={s[k] ?? def} onChange={(e) => flip(k, e.target.checked)} /><span /></span></label>
  );
  return (
    <>
      <section className="adm-box">
        <label className="hk-tog"><span>Пуши Хакима на этот телефон{st.subs ? <small> · телефонов: {st.subs}</small> : null}</span><span className="switch"><input type="checkbox" checked={Boolean(here)} disabled={here === null} onChange={(e) => phone(e.target.checked)} /><span /></span></label>
        <T k="morning" label="Утренняя сводка в 07:00" />
        <T k="urgent" label="Срочные пуши при поломке" />
        <T k="night" label="Будить ночью только из-за сайта и входа" />
        <T k="tg" label="Копия в Telegram" def={false} />
        <T k="weekly" label="Недельный итог в понедельник" />
        {msg && <p className="tiny hk-warn">{msg}</p>}
      </section>
      <section className="adm-box">
        <h3>Что видит Хаким</h3>
        <p className="tiny">Все вкладки «Для владельца»: аналитику, разделы, сервисы, курсы, жалобы, халяль, гидов, открытые круги, учителей, основателей, садаку, никах и комментарии блога. Плюс ошибки, проверки сервисов и код за неделю. Каждый новый сервис попадает в его список вместе с технической запиской, и он начинает его проверять.</p>
      </section>
    </>
  );
}

// ===== main =====

export function AdminHakim() {
  const [st, setSt] = useState<HakimState | null>(null);
  const [err, setErr] = useState('');
  // «Оплаты» moved to Хазин, the treasurer (06.12.2026): a push «Хаким · Оплаты» opens Хазин → Расходы (App.tsx).
  const [view, setView] = useState<'main' | 'chat' | 'svc' | 'sec' | 'skills' | 'set'>(() => (/[?&]tab=skills/.test(location.search) ? 'skills' : /[?&]tab=sec/.test(location.search) ? 'sec' : 'main'));
  const [busy, setBusy] = useState('');

  const load = () => loadState().then((s) => { setSt(s); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'Нужно запустить hakim.sql в Supabase.' : 'Не получилось загрузить.'));
  useEffect(() => { load(); }, []);

  const run = async (what: 'check' | 'morning') => {
    setBusy(what); setErr('');
    try {
      const t = await accessToken();
      const r = await fetch(`/api/push-tick?hakim=${what}`, { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(String(j.error || r.status).includes('PUSH_SECRET') ? 'На тестовой ссылке нет секретов: проверка и сводка работают только на основном сайте.' : `Ошибка: ${j.error ?? r.status}`);
      await load();
    } catch (e) { setErr(String(e)); } finally { setBusy(''); }
  };

  if (!st) return <section className="adm-box"><p className="tiny">{err || 'Хаким загружает данные…'}</p></section>;

  const rep = st.reports.find((r) => r.kind === 'morning');
  const k = rep?.data?.kpi;
  const byK = new Map(st.last.map((c) => [c.k, c]));
  const light = (keys: string[]) => {
    const list = keys[0] === 'pg:' ? st.last.filter((c) => c.k.startsWith('pg:')) : keys.map((x) => byK.get(x)).filter(Boolean) as Check[];
    if (!list.length) return { cls: 'g', note: 'ещё не проверял' };
    // Red only for what Hakim has confirmed (an open incident = two failed rounds in a row); one failure is «перепроверяю».
    const openK = new Set(st.open.map((i) => i.k));
    const bad = list.filter((c) => !c.ok && openK.has(c.k));
    const once = list.filter((c) => !c.ok && !openK.has(c.k));
    const own = (c: Check) => ['site', 'app', 'db', 'auth'].includes(c.k) || c.k.startsWith('pg:');
    const slow = list.filter((c) => c.ok && c.ms > 3000 && own(c));
    const look = list.filter((c) => c.ok && (c.note || '').startsWith('⚠'));
    if (bad.length) return { cls: 'r', note: keys[0] === 'pg:' ? `не открываются: ${bad.length}` : 'не работает' };
    if (once.length) return { cls: 'y', note: 'один сбой, перепроверяю' };
    if (slow.length) return { cls: 'y', note: 'медленно' };
    if (look.length) return { cls: 'y', note: 'посмотреть' };
    return { cls: '', note: '' };
  };
  const red = st.open.filter((i) => i.level === 'red');
  const yellow = st.open.filter((i) => i.level !== 'red');

  const tabs = (
    <div className="hk-tabs">
      {([['main', 'Сводка'], ['chat', 'Спросить'], ['svc', 'Все сервисы'], ['sec', 'Безопасность'], ['skills', 'Навыки'], ['set', 'Настройки']] as const).map(([v, t]) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{t}{v === 'main' && st.open.length ? <em>{st.open.length}</em> : null}{v === 'sec' && st.open.some((i) => i.k.startsWith('sec:')) ? <em>!</em> : null}</button>
      ))}
    </div>
  );

  return (
    <div className="hk">
      <div className="hk-who">
        <HakimFace size={46} />
        <div><b>Хаким</b><small>технический директор · сводка в 07:00</small></div>
      </div>
      {tabs}
      {err && <p className="tiny hk-warn">{err}</p>}

      {view === 'main' && (
        <>
          {red.map((i) => <IncCard key={i.id} i={i} s={st.settings} onLearn={load} />)}
          <RashidInbox to="hakim" note="Хаким сам проверяет и отвечает на задачу. Если нужна правка кода, он передаёт её Claude: Claude разбирает дважды в день, в 07:37 и в 18:07, и берёт её в ближайший разбор. Когда готово, карточка сама станет «Проверь»: тестовая ссылка и «Выложить» прямо в ней, после выкладки задача закроется сама." />
          <section className="adm-box hk-box">
            <div className={`hk-ok ${red.length ? 'bad' : ''}`}><i className={`hk-dot ${red.length ? 'r' : yellow.length ? 'y' : ''}`} />{red.length ? `Сейчас не работает: ${red.length}` : 'Ас-саляму алейкум, Ильгиз. Всё работает.'}</div>
            <div className="hk-lights">
              {LIGHTS.map(([t, keys]) => { const l = light(keys); return <span key={t}><i className={`hk-dot ${l.cls}`} />{t}{l.note && <small> · {l.note}</small>}</span>; })}
            </div>
            <div className="hk-kpi">
              {k ? (
                <>
                  <div><b>{k.people}</b><small>людей вчера</small><Delta a={k.people} b={k.peoplePrev} /></div>
                  <div><b>{k.signins}</b><small>новых входов</small><Delta a={k.signins} b={k.signinsPrev} /></div>
                  <div><b>{k.errors}</b><small>ошибок сайта</small><Delta a={k.errors} b={k.errorsPrev} bad /></div>
                </>
              ) : (
                <>
                  <div><b>{st.today.people}</b><small>людей сегодня</small></div>
                  <div><b>{st.today.signins}</b><small>новых входов</small></div>
                  <div><b>{st.today.errors}</b><small>ошибок за сутки</small></div>
                </>
              )}
            </div>
            {rep ? (
              <div className="hk-sum"><Rich text={rep.text} /><p className="tiny">Сводка за {new Date(rep.day).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, {fmtTime(rep.at)}</p></div>
            ) : (
              <p className="tiny">Первая сводка придёт завтра в 07:00 по Амстердаму.</p>
            )}
            <div className="hk-btns">
              <button type="button" className="pri-btn hk-pri" onClick={() => setView('chat')}>Спросить Хакима</button>
              <button type="button" className="ghost-btn" onClick={() => setView('svc')}>Все сервисы</button>
              <button type="button" className="link-btn" onClick={() => run('morning')} disabled={!!busy}>{busy === 'morning' ? 'Собираю…' : '↻ Собрать сводку сейчас'}</button>
            </div>
          </section>
          <LearnWeek st={st} onOpen={() => setView('skills')} />
          {yellow.map((i) => <IncCard key={i.id} i={i} s={st.settings} onLearn={load} />)}
          <HakimBlog />
          {!st.subs && <p className="tiny">Чтобы сводка и тревоги приходили пушем, включи «Пуши Хакима на этот телефон» в Настройках.</p>}
        </>
      )}
      {view === 'chat' && <Chat />}
      {view === 'svc' && <Services st={st} onCheck={() => run('check')} busy={busy === 'check'} />}
      {view === 'sec' && <HakimSec />}
      {view === 'skills' && <HakimSkills st={st} reload={load} />}
      {view === 'set' && <SettingsView st={st} reload={load} />}
    </div>
  );
}
