import { useEffect, useState } from 'react';
import { accessToken } from '../auth';

// «Для владельца» → Аналитика, first block: the weekly Google Analytics summary (supabase/ga.sql, api/_ga.js).
// The server saves last week every Monday at 07:00 Amsterdam; «Обновить» fetches last week and this week so far.

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const GA_URL = 'https://analytics.google.com/analytics/web/#/a413422781p567141269/reports/intelligenthome';

interface KN { k: string; n: number }
interface Tot { users: number; new: number; sessions: number; views: number; avg: number }
interface Data { from: string; to: string; now: Tot; prev: Tot | null; sources: KN[]; pages: KN[]; countries: KN[]; devices: KN[]; app: number }
interface Week { week: string; data: Data; partial: boolean; at: string; own: number }

const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dm = (s: string) => { const [, m, d] = s.split('-').map(Number); return { d, m: MON[m - 1] }; };
const span = (a: string, b: string) => { const x = dm(a), y = dm(b); return x.m === y.m ? `${x.d}–${y.d} ${y.m}` : `${x.d} ${x.m} – ${y.d} ${y.m}`; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const regions = (() => { try { return new Intl.DisplayNames(['ru'], { type: 'region' }); } catch { return null; } })();
const countryName = (cc: string) => (!cc || cc === '(not set)' ? 'Не определено' : regions?.of(cc) ?? cc);
const SRC: Record<string, string> = { '(direct)': 'Прямой заход', google: 'Google (поиск)', 'l.instagram.com': 'Instagram', instagram: 'Instagram', 'instagram.com': 'Instagram', 't.me': 'Telegram', telegram: 'Telegram', 'chatgpt.com': 'ChatGPT', bing: 'Bing', yandex: 'Яндекс', 'yandex.ru': 'Яндекс', 'm.facebook.com': 'Facebook', 'l.facebook.com': 'Facebook', 'perplexity.ai': 'Perplexity', 'living-muslim.vercel.app': 'Старый адрес сайта' };
const DEV: Record<string, string> = { mobile: 'телефон', desktop: 'компьютер', tablet: 'планшет' };
function pageName(p: string) {
  if (p === '/' || p === '') return 'Главная (лендинг)';
  if (p.startsWith('/app')) return 'Приложение';
  if (p.startsWith('/investors')) return 'Для инвесторов';
  if (p.startsWith('/guide')) return 'Гид';
  if (p.startsWith('/privacy')) return 'Конфиденциальность';
  if (p.startsWith('/terms')) return 'Условия';
  if (p.startsWith('/rules')) return 'Правила сообщества';
  if (p.startsWith('/contacts')) return 'Контакты';
  if (p === '/blog/' || p === '/blog') return 'Блог';
  if (p === '/en/blog/' || p === '/en/blog') return 'Блог (EN)';
  const m = /^\/(en\/)?blog\/([^/]+)/.exec(p);
  if (m) return `Блог${m[1] ? ' (EN)' : ''}: ${decodeURIComponent(m[2]).replace(/-/g, ' ')}`;
  return p;
}
/** Same page under several paths (/app/, /app/?x) adds up. */
function mergePages(rows: KN[]) {
  const out = new Map<string, number>();
  for (const r of rows) { const k = pageName(r.k); out.set(k, (out.get(k) ?? 0) + r.n); }
  return [...out].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n).slice(0, 5);
}
function mergeSources(rows: KN[]) {
  const out = new Map<string, number>();
  for (const r of rows) { const k = SRC[r.k] ?? r.k; out.set(k, (out.get(k) ?? 0) + r.n); }
  return [...out].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n).slice(0, 5);
}

function Delta({ a, b }: { a: number; b: number | undefined }) {
  if (b == null || b === 0) return a > 0 && b === 0 ? <span className="ga-d u">новое</span> : null;
  const p = Math.round(((a - b) / b) * 100);
  if (p === 0) return <span className="ga-d">как прошлая</span>;
  return <span className={`ga-d ${p > 0 ? 'u' : 'n'}`}>{p > 0 ? '▲' : '▼'} {Math.abs(p)}%</span>;
}

function Rows({ title, rows }: { title: string; rows: KN[] }) {
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <>
      <h3 className="ga-h">{title}</h3>
      {rows.map((r) => (
        <div key={r.k} className="adm-row"><span className="adm-k">{r.k}</span><div className="adm-bar"><i style={{ width: `${Math.max(4, (r.n / max) * 100)}%` }} /></div><b>{r.n}</b></div>
      ))}
    </>
  );
}

/** Next Monday 07:00, for «первая сводка придёт…». */
function nextMonday() {
  const d = new Date();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return `${d.getDate()} ${MON[d.getMonth()]}`;
}

export function AdminGa() {
  const [weeks, setWeeks] = useState<Week[] | null>(null);
  const [i, setI] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const t = await accessToken();
    if (!t) return;
    const r = await fetch(`${SB}/rest/v1/rpc/lm_admin_ga`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: '{}' });
    if (!r.ok) { setErr(r.status === 404 ? 'Нужно запустить ga.sql в Supabase.' : `Не получилось загрузить (${r.status}).`); setWeeks([]); return; }
    const w = ((await r.json()) as Week[] | null) ?? [];
    // Show the last full week first; the week in progress sits one step to the right.
    setWeeks(w);
    setI(w.length > 1 && w[0].partial ? 1 : 0);
  };
  useEffect(() => { load().catch(() => setWeeks([])); }, []);

  const refresh = async () => {
    setBusy(true); setErr('');
    try {
      const t = await accessToken();
      const r = await fetch('/api/push-tick?ga=1', { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(`Google ответил ошибкой: ${j.error ?? r.status}`);
      await load();
    } catch (e) { setErr(String(e)); } finally { setBusy(false); }
  };

  if (!weeks) return <section className="adm-box ga-box"><p className="tiny">Загружаю Google Analytics…</p></section>;

  const w = weeks[i];
  if (!w) {
    return (
      <section className="adm-box ga-box ga-empty">
        <b>Google Analytics</b>
        <p className="tiny">Первая сводка придёт в понедельник, {nextMonday()}, в 07:00. Google начал считать 3 декабря.</p>
        {err && <p className="tiny ga-err">{err}</p>}
        <div className="ga-foot"><a href={GA_URL} target="_blank" rel="noreferrer">Открыть Google Analytics ↗</a><button type="button" className="link-btn" onClick={refresh} disabled={busy}>{busy ? 'Загружаю…' : '↻ Загрузить сейчас'}</button></div>
      </section>
    );
  }
  const d = w.data, n = d.now, p = d.prev ?? undefined;
  const sources = mergeSources(d.sources ?? []);
  const pages = mergePages(d.pages ?? []);
  const countries = (d.countries ?? []).slice(0, 3).map((r) => ({ k: countryName(r.k), n: r.n }));
  const devTotal = (d.devices ?? []).reduce((s, r) => s + r.n, 0);
  const share = w.own > 0 ? Math.min(100, Math.round((n.users / w.own) * 100)) : null;
  const appShare = n.users > 0 ? Math.round((d.app / n.users) * 100) : 0;
  const at = new Date(w.at);

  return (
    <section className="adm-box ga-box">
      <div className="ga-top">
        <b>Google Analytics · {w.partial ? 'эта неделя' : 'неделя'}</b>
        <span className="ga-wk">
          <button type="button" aria-label="Неделя раньше" disabled={i >= weeks.length - 1} onClick={() => setI(i + 1)}>‹</button>
          {span(d.from, d.to)}
          <button type="button" aria-label="Неделя позже" disabled={i <= 0} onClick={() => setI(i - 1)}>›</button>
        </span>
      </div>
      {w.partial && <p className="tiny">Неделя ещё идёт: цифры по {dm(d.to).d} {dm(d.to).m} включительно, сравнение с теми же днями прошлой недели.</p>}
      <div className="adm-kpi ga-kpi">
        <div><b>{n.users.toLocaleString('ru-RU')}</b><small>пользователей</small><Delta a={n.users} b={p?.users} /></div>
        <div><b>{n.new.toLocaleString('ru-RU')}</b><small>новых</small><Delta a={n.new} b={p?.new} /></div>
        <div><b>{n.sessions.toLocaleString('ru-RU')}</b><small>сеансов</small><Delta a={n.sessions} b={p?.sessions} /></div>
        <div><b>{mmss(n.avg)}</b><small>среднее время на сайте</small><Delta a={n.avg} b={p?.avg} /></div>
      </div>
      {n.users > 0 && (
        <p className="ga-sum">
          Главное: {sources[0] ? <>больше всего людей пришло {sources[0].k === 'Прямой заход' ? 'напрямую' : <>из «{sources[0].k}»</>} ({sources[0].n})</> : 'источников пока нет'}
          {pages.find((x) => !/^Главная|^Приложение/.test(x.k)) ? <>, лучшая страница кроме главной: «{pages.find((x) => !/^Главная|^Приложение/.test(x.k))!.k}»</> : null}
          . В приложение перешли {appShare}% пользователей.
        </p>
      )}
      <Rows title="Откуда пришли" rows={sources} />
      <Rows title="Популярные страницы" rows={pages} />
      <Rows title="Страны" rows={countries} />
      {devTotal > 0 && <p className="tiny">{(d.devices ?? []).map((r) => `${DEV[r.k] ?? r.k} ${Math.round((r.n / devTotal) * 100)}%`).join(' · ')}</p>}
      {share != null && (
        <div className="ga-note">Google видит только тех, кто нажал «Принять»: примерно {share}% от наших посетителей за эти дни ({n.users} из {w.own}).</div>
      )}
      {err && <p className="tiny ga-err">{err}</p>}
      <div className="ga-foot">
        <a href={GA_URL} target="_blank" rel="noreferrer">Открыть Google Analytics ↗</a>
        <button type="button" className="link-btn" onClick={refresh} disabled={busy}>{busy ? 'Обновляю…' : '↻ Обновить'}</button>
      </div>
      <p className="tiny">Обновлено {at.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' })}, {at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}. Новая сводка каждый понедельник в 07:00.</p>
    </section>
  );
}
