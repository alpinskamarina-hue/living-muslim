import { NICK_PLACES, nickPlaces, STEPS, STEP_NAME, type NudgeStats, nudgeStats } from '../steps';
import { lazy, Suspense, useEffect, useState } from 'react';
import { secInfo } from '../sections';
import { countryName, flag } from '../team';
import { hqStats, type KN, type Stats } from '../hqData';

// Штаб → «Аналитика» (07.12.2026, макет /mnt/project-files/hq-analytics/mockup.png, экраны 1, 2, 6).
// Numbers only: no emails, nicks or names. The super-admin sees everything and can open the detailed old reports;
// a person of the team with «stats» sees the same screen, a country admin only their countries, counts under 5 as «<5».

const AdminSections = lazy(() => import('./AdminSections').then((m) => ({ default: m.AdminSections })));
const AdminServices = lazy(() => import('./AdminServices').then((m) => ({ default: m.AdminServices })));
const HqFunnel = lazy(() => import('./HqFunnel').then((m) => ({ default: m.HqFunnel })));
const AdminGa = lazy(() => import('./AdminGa').then((m) => ({ default: m.AdminGa })));

const SVC: Record<string, string> = {
  prayer: 'Время намаза', qibla: 'Кибла', sadaqa: 'Закят', halal: 'Халяль-сканер', quran: 'Коран', azkar: 'Азкары', mosques: 'Мечети рядом',
  khutba: 'Перевод хутбы', videos: 'Курсы', newpath: 'Новый путь', food: 'Калории по фото', umrah: 'Умра', nikah: 'Никах',
  basket: 'Покупки', books: 'Книги', ramadan: 'Рамадан', arabic: 'Арабский по дням', english: 'Английский', health: 'Тренировка дня',
  assistant: 'Спроси помощника', 'test-umrah': 'Тест: умра', 'test-salah': 'Тест: намаз и Коран', tests: 'Тест: что труднее',
};
const DEV: Record<string, string> = { phone: 'Телефон', mobile: 'Телефон', desktop: 'Компьютер', tablet: 'Планшет', '?': 'Неизвестно' };
const n0 = (n: number | null | undefined) => (n == null ? '—' : n < 0 ? '<5' : n.toLocaleString('ru-RU'));
const refName = (k: string) => (k === 'direct' ? 'Прямой заход' : k.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''));
const ccName = (k: string) => (k === '?' ? '🌐 Неизвестно' : `${flag(k)} ${countryName(k)}`);

function Delta({ a, b }: { a: number | null; b: number | null }) {
  if (a == null || b == null || a < 0 || b < 0) return null;
  if (b === 0) return a > 0 ? <span className="hqx-st-d up">новое</span> : null;
  const p = Math.round(((a - b) / b) * 100);
  if (p === 0) return <span className="hqx-st-d">как раньше</span>;
  return <span className={`hqx-st-d ${p > 0 ? 'up' : 'dn'}`}>{p > 0 ? '▲' : '▼'} {Math.abs(p)}% к прошлому сроку</span>;
}

function Bars({ rows, name, tone = '' }: { rows: KN[]; name: (k: string) => string; tone?: string }) {
  if (!rows.length) return <p className="tiny">Пока нет данных.</p>;
  const max = Math.max(1, ...rows.map((r) => (r.n < 0 ? 4 : r.n)));
  return <div className="hqx-st-bars">{rows.map((r) => (
    <div key={r.k} className="hqx-st-hb"><span>{name(r.k)}</span><i><b className={tone} style={{ width: `${Math.max(3, ((r.n < 0 ? 4 : r.n) / max) * 100)}%` }} /></i><em>{n0(r.n)}</em></div>
  ))}</div>;
}

/** The super-admin has two screens here: the overview and «Источники и сервисы» (23.12.2026). */
export function HqStats({ sup, mine }: { sup: boolean; mine?: string[] }) {
  const [tab, setTab] = useState<'all' | 'way'>(() => (new URLSearchParams(location.search).get('t') === 'way' ? 'way' : 'all'));
  if (!sup) return <Overview sup={false} mine={mine} />;
  return <>
    <div className="hqx-fn-tabs">
      <button type="button" aria-pressed={tab === 'all'} onClick={() => setTab('all')}>Обзор</button>
      <button type="button" aria-pressed={tab === 'way'} onClick={() => setTab('way')}>Источники и сервисы</button>
    </div>
    {tab === 'all' ? <Overview sup /> : <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}><HqFunnel /></Suspense>}
  </>;
}

function Overview({ sup, mine }: { sup: boolean; mine?: string[] }) {
  const [days, setDays] = useState(7);
  const [cc, setCc] = useState<string | null>(null);
  const [d, setD] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  const [more, setMore] = useState<'' | 'sec' | 'svc'>('');
  useEffect(() => {
    let live = true;
    setErr('');
    hqStats(days, cc).then((x) => { if (!live) return; if (!x) setErr('Нет доступа к аналитике.'); setD(x); })
      .catch((e) => { if (live) setErr(String((e as Error).message) === '404' ? 'Нужно один раз запустить hq-users.sql в Supabase.' : 'Не получилось загрузить. Попробуй ещё раз.'); });
    return () => { live = false; };
  }, [days, cc]);

  const own = mine && mine.length ? mine : null;
  const ccList = own ?? (d?.countries ?? []).map((x) => x.k).filter((k) => /^[A-Z]{2}$/.test(k)).slice(0, 8);
  const all = d && !d.ccs;
  const peak = d ? Math.max(1, ...d.series.map((x) => Math.max(x.v < 0 ? 4 : x.v, (x.s ?? 0) * 3))) : 1;
  const ret = d && d.visitors > 0 && d.returning >= 0 ? Math.round((d.returning / d.visitors) * 100) : null;
  const wd = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString('ru-RU', d && d.days > 7 ? { day: 'numeric', month: 'numeric' } : { weekday: 'short' });

  return (
    <div className="hqx-body hqx-st">
      {own ? <div className="hqx-scope">🔒 Цифры только по: {own.map(ccName).join(', ')}. Почт, ников и списка людей здесь нет.</div>
        : !sup ? <div className="hqx-scope">🔒 Цифры без почт, ников и имён.</div> : null}
      <div className="hqx-chips">
        {([[1, 'Сегодня'], [7, '7 дней'], [30, '30 дней'], [90, '90 дней']] as [number, string][]).map(([n, l]) => <button type="button" key={n} className={`hqx-chip${days === n ? ' on' : ''}`} onClick={() => setDays(n)}>{l}</button>)}
      </div>
      <div className="hqx-chips">
        <button type="button" className={`hqx-chip${cc === null ? ' on' : ''}`} onClick={() => setCc(null)}>{own && own.length > 1 ? 'Все мои страны' : own ? ccName(own[0]) : '🌐 Все страны'}</button>
        {(own && own.length < 2 ? [] : ccList).map((k) => <button type="button" key={k} className={`hqx-chip${cc === k ? ' on' : ''}`} onClick={() => setCc(k)}>{ccName(k)}</button>)}
      </div>
      {err && <p className="hqx-note">{err}</p>}
      {!d ? (!err && <p className="tiny">Загружаю цифры…</p>) : <>
        <div className="hqx-st-tiles">
          <div className="hqx-st-tile"><span>Посетители</span><b>{n0(d.visitors)}</b><Delta a={d.visitors} b={d.visitors_prev} /></div>
          {all ? <div className="hqx-st-tile"><span>Новые регистрации</span><b>{n0(d.accounts)}</b><Delta a={d.accounts} b={d.accounts_prev} /></div>
            : <div className="hqx-st-tile"><span>Новые посетители</span><b>{n0(d.new_visitors)}</b><small>впервые за всё время</small></div>}
          <div className="hqx-st-tile"><span>Открывали приложение за 7 дней</span><b>{n0(d.active7)}</b>{all && d.accounts_total != null && <small>аккаунтов всего: {n0(d.accounts_total)}</small>}</div>
          <div className="hqx-st-tile"><span>Приходили больше одного дня</span><b>{ret == null ? n0(d.returning) : `${ret}%`}</b><small>{n0(d.returning)} из {n0(d.visitors)}</small></div>
        </div>

        <div className="hqx-st-card">
          <b>{all ? 'Посетители и регистрации по дням' : 'Посетители по дням'}</b>
          <div className="hqx-st-chart">{d.series.map((x) => (
            <div key={x.d} title={`${x.d}: ${n0(x.v)}${x.s != null ? ` · регистраций ${x.s}` : ''}`}>
              <i style={{ height: `${((x.v < 0 ? 4 : x.v) / peak) * 100}%` }} />
              {all && <i className="g" style={{ height: `${(((x.s ?? 0) * 3) / peak) * 100}%` }} />}
            </div>
          ))}</div>
          {d.series.length <= 14 && <div className="hqx-st-lbl">{d.series.map((x) => <span key={x.d}>{wd(x.d)}</span>)}</div>}
          <p className="tiny">{all ? '■ синий — посетители, ■ золотой — регистрации (×3, чтобы было видно). ' : ''}Роботы уже отфильтрованы.</p>
        </div>

        <div className="hqx-st-card">
          <b>Путь человека</b>
          <div className="hqx-st-fun">
            <div style={{ width: '100%' }}>Зашли на сайт <em>{n0(d.visitors)}</em></div>
            <div style={{ width: `${Math.max(48, d.visitors > 0 && d.app >= 0 ? (d.app / d.visitors) * 100 : 60)}%` }}>Открыли приложение <em>{n0(d.app)}</em></div>
            {all && <div className="g" style={{ width: `${Math.max(44, d.visitors > 0 ? ((d.mails ?? 0) / d.visitors) * 100 : 40)}%` }}>Оставили почту <em>{n0(d.mails)}</em></div>}
            {all && <div className="y" style={{ width: `${Math.max(40, d.visitors > 0 ? ((d.accounts ?? 0) / d.visitors) * 100 : 30)}%` }}>Вошли кодом или Google <em>{n0(d.accounts)}</em></div>}
          </div>
          {!all && <p className="tiny">Почты и входы не привязаны к стране, поэтому они видны только во «Все страны».</p>}
        </div>

        {all && <StepsCard days={Math.max(days, 7)} />}

        <div className="hqx-st-grid">
          <section className="hqx-st-card"><b>{d.ccs ? 'Города' : 'Страны'}</b>{d.ccs ? <Bars rows={d.cities} name={(k) => k} /> : <Bars rows={d.countries} name={ccName} />}</section>
          <section className="hqx-st-card"><b>Откуда пришли</b><Bars rows={d.refs} name={refName} tone="g" /></section>
          <section className="hqx-st-card"><b>Разделы приложения</b><Bars rows={d.sections.slice(0, 10)} name={(k) => secInfo(k).t} tone="v" /></section>
          <section className="hqx-st-card"><b>Сервисы (отдельные страницы)</b><Bars rows={d.services.slice(0, 10)} name={(k) => SVC[k] ?? secInfo(k).t} tone="v" /></section>
          <section className="hqx-st-card"><b>Устройства</b><Bars rows={d.devices} name={(k) => DEV[k] ?? k} /></section>
          <section className="hqx-st-card"><b>Язык</b><Bars rows={d.langs} name={(k) => k.toUpperCase()} /></section>
          {!d.ccs && <section className="hqx-st-card"><b>Города</b><Bars rows={d.cities} name={(k) => k} /></section>}
          {all && sup && <section className="hqx-st-card"><b>Почты и гости</b>
            <div className="hqx-st-kv"><span>Согласны на рассылку</span><em>{n0(d.news_total)}</em><span>Гости без почты (с ником или без)</span><em>{n0(d.guests_total)}</em></div></section>}
        </div>

        {!sup && <div className="hqx-ok">Маленькие числа (меньше 5 человек) показаны как «&lt;5», чтобы по цифрам нельзя было узнать конкретного человека.</div>}
        {sup && <>
          <div className="hqx-sec">Подробно</div>
          <div className="hqx-chips">
            <button type="button" className={`hqx-chip${more === 'sec' ? ' on' : ''}`} onClick={() => setMore(more === 'sec' ? '' : 'sec')}>📈 Разделы подробно</button>
            <button type="button" className={`hqx-chip${more === 'svc' ? ' on' : ''}`} onClick={() => setMore(more === 'svc' ? '' : 'svc')}>🧩 Сервисы подробно</button>
          </div>
          <Suspense fallback={<p className="tiny">Загружаю…</p>}>
            {more === 'sec' && <AdminSections />}
            {more === 'svc' && <AdminServices />}
            <div className="hqx-sec">Google Analytics</div>
            <AdminGa />
          </Suspense>
        </>}
      </>}
    </div>
  );
}

/** «Незавершённые шаги» (07.12.2026, src/steps.ts): of the phones that opened the app in these days, how many did each
 *  step, and the campaigns of Юсуф / Марьям that run now. Numbers only. */
function StepsCard({ days }: { days: number }) {
  const [d, setD] = useState<NudgeStats | null | 'none'>(null);
  useEffect(() => { let live = true; nudgeStats(days).then((x) => { if (live) setD(x ?? 'none'); }).catch(() => { if (live) setD('none'); }); return () => { live = false; }; }, [days]);
  const [nk, setNk] = useState<Record<string, number> | null>(null);
  useEffect(() => { let live = true; void nickPlaces(days).then((x) => { if (live) setNk(x); }); return () => { live = false; }; }, [days]);
  if (d === null || d === 'none') return null;
  const rows = STEPS.map((k) => [k, d.steps[k]] as const).filter(([, v]) => v && v.of > 0);
  return (
    <div className="hqx-st-card">
      <b>Незавершённые шаги · {d.phones} телефонов за {days} дн.</b>
      {!rows.length && <p className="tiny">Цифры появятся, когда люди откроют приложение с новой версией.</p>}
      {rows.map(([k, v]) => { const p = Math.round((v!.done / v!.of) * 100); return (
        <div key={k}><div className="hqx-nd-row"><span>{STEP_NAME[k]}</span><b>{p}% <small>({v!.done} из {v!.of})</small></b></div><div className="hqx-nd-bar"><i style={{ width: `${p}%` }} /></div></div>
      ); })}
      {nk && NICK_PLACES.some(([k]) => nk[`ask_${k}`] || nk[`took_${k}`]) && <>
        <b>Ник: где предложили и где взяли</b>
        {NICK_PLACES.map(([k, t]) => (nk[`ask_${k}`] || nk[`took_${k}`]) ? <div key={k} className="hqx-nd-row"><span>{t}</span><b>{nk[`took_${k}`] ?? 0} <small>(из {nk[`ask_${k}`] ?? 0})</small></b></div> : null)}
      </>}
      {d.live.map((c) => <p key={c.step} className="tiny">Идёт кампания «{STEP_NAME[c.step]}» до {new Date(c.ends).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}: услышали {c.shown}, сделали {c.done}.</p>)}
      <p className="tiny">Юсуф и Марьям сами мягко напоминают о шагах; кампании запускаются в «Обращения» → «Кампании».</p>
    </div>
  );
}
