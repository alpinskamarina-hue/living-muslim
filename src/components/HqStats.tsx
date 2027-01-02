import { type Letter, type Letters, letters, lettersTest, type LetterText, NICK_PLACES, nickPlaces, reachNow, sectionActs, STEPS, STEP_NAME, type NudgeStats, nudgeStats } from '../steps';
import { EXPLAIN, seekNumbers, type SvcId } from '../seekHelp';
import { amsDay, codeLine, mailCodes, type CodeDay } from '../mailCodes';
import { lazy, Suspense, useEffect, useState } from 'react';
import { secInfo } from '../sections';
import { countryName, flag } from '../team';
import { NowCard, NowPage, useOnline } from './HqNow';
import { hqStats, type KN, type Stats } from '../hqData';

// Штаб → «Аналитика» (07.12.2026, макет /mnt/project-files/hq-analytics/mockup.png, экраны 1, 2, 6).
// Numbers only: no emails, nicks or names. The super-admin sees everything and can open the detailed old reports;
// a person of the team with «stats» sees the same screen, a country admin only their countries, counts under 5 as «<5».

const AdminSections = lazy(() => import('./AdminSections').then((m) => ({ default: m.AdminSections })));
const AdminServices = lazy(() => import('./AdminServices').then((m) => ({ default: m.AdminServices })));
const HqFunnel = lazy(() => import('./HqFunnel').then((m) => ({ default: m.HqFunnel })));
const HqBlog = lazy(() => import('./HqBlog').then((m) => ({ default: m.HqBlog })));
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
export const ccName = (k: string) => (k === '?' ? '🌐 Неизвестно' : `${flag(k)} ${countryName(k)}`);

function Delta({ a, b }: { a: number | null; b: number | null }) {
  if (a == null || b == null || a < 0 || b < 0) return null;
  if (b === 0) return a > 0 ? <span className="hqx-st-d up">новое</span> : null;
  const p = Math.round(((a - b) / b) * 100);
  if (p === 0) return <span className="hqx-st-d">как раньше</span>;
  return <span className={`hqx-st-d ${p > 0 ? 'up' : 'dn'}`}>{p > 0 ? '▲' : '▼'} {Math.abs(p)}% к прошлому сроку</span>;
}

export function Bars({ rows, name, tone = '' }: { rows: KN[]; name: (k: string) => string; tone?: string }) {
  if (!rows.length) return <p className="tiny">Пока нет данных.</p>;
  const max = Math.max(1, ...rows.map((r) => (r.n < 0 ? 4 : r.n)));
  return <div className="hqx-st-bars">{rows.map((r) => (
    <div key={r.k} className="hqx-st-hb"><span>{name(r.k)}</span><i><b className={tone} style={{ width: `${Math.max(3, ((r.n < 0 ? 4 : r.n) / max) * 100)}%` }} /></i><em>{n0(r.n)}</em></div>
  ))}</div>;
}

const abs = (n: number | null | undefined) => (n == null ? 0 : n < 0 ? 4 : n);
const Legend = () => <p className="tiny hqx-st-leg"><i className="hqx-lv" />живые <i className="hqx-gl" />просто открыли страницу</p>;

/** Living people and, paler, those who only opened a page. The number at the end = living. */
function Duo({ rows }: { rows: (KN & { l?: number })[] }) {
  if (!rows.length) return <p className="tiny">Пока нет данных.</p>;
  const max = Math.max(1, ...rows.map((r) => abs(r.n)));
  return <div className="hqx-st-bars">{rows.map((r) => (
    <div key={r.k} className="hqx-st-hb"><span>{ccName(r.k)}</span><i className="duo"><b className="hqx-lv" style={{ width: `${(abs(r.l) / max) * 100}%` }} /><b className="hqx-gl" style={{ width: `${(Math.max(0, abs(r.n) - abs(r.l)) / max) * 100}%` }} /></i><em>{n0(r.l)}</em></div>
  ))}</div>;
}

const WHY: Record<string, [string, string]> = {
  wave: ['Пачки одинаковых заходов', 'Несколько заходов в одну минуту из разных городов: одна страница, один и тот же вид браузера.'],
  fb: ['Серверы Facebook', 'Проверяют наши ссылки, когда мы публикуем пост.'],
  net: ['Сети дата-центров', 'Заход с сервера, а не из дома или с телефона. Если там человек и он что-то сделает в приложении, он вернётся в отчёты.'],
  dc: ['Другие серверы', 'Города, где стоят дата-центры Amazon, Google, Microsoft.'],
  robot: ['Автоматический браузер', 'Программа сама сообщила, что это не человек. Сюда же попадают наши проверки.'],
  me: ['Твой телефон', 'Чтобы ты не считался посетителем.'],
  test: ['Тестовые ссылки', 'Заходы на ссылки, где мы проверяем новое.'],
};
const Back = ({ t, back }: { t: string; back: () => void }) => <button type="button" className="hqx-st-back" onClick={back}>‹ {t}</button>;

/** «Не люди»: what is not in the reports and why (visits_other). */
function Bots({ d, back }: { d: Stats; back: () => void }) {
  const b = d.bots!;
  return <>
    <Back t="Не люди" back={back} />
    <div className="hqx-note">{b.n ? <><b>Не вошли в отчёты: {n0(b.n)}.</b> Ничего не удалено. Если за отсеянным браузером окажется живой человек, он сам вернётся в отчёты.</> : 'За этот срок никого не отсеяли.'}</div>
    {b.why.map((r) => { const [t, x] = WHY[r.k] ?? [r.k, '']; return <div key={r.k} className="hqx-st-card"><div className="hqx-st-row"><b>{t}</b><em>{n0(r.n)}</em></div>{x && <p className="tiny">{x}</p>}</div>; })}
    {b.places.length > 0 && <section className="hqx-st-card"><b>Откуда чаще всего</b><Bars rows={b.places} name={(k) => { const m = /^(.*), ([A-Z]{2})$/.exec(k); return m ? `${flag(m[2])} ${m[1]}` : k; }} tone="hqx-gl" /></section>}
  </>;
}

/** «Страны»: by the network (a VPN shows its own country) and by the phone's clock. */
function Countries({ d, back }: { d: Stats; back: () => void }) {
  const [by, setBy] = useState<'net' | 'tz'>('net');
  const z = d.tz;
  return <>
    <Back t="Страны" back={back} />
    <div className="hqx-fn-seg hqx-st-seg">
      <button type="button" aria-pressed={by === 'net'} onClick={() => setBy('net')}>По интернету</button>
      <button type="button" aria-pressed={by === 'tz'} onClick={() => setBy('tz')}>По часам телефона</button>
    </div>
    {by === 'net' ? <section className="hqx-st-card"><Duo rows={d.countries} /><Legend /></section> : <>
      <div className="hqx-note"><b>Зачем два вида.</b> Интернет показывает страну VPN, а часы телефона обычно показывают, где человек живёт.</div>
      {!z || !z.n ? <p className="tiny">Пока нет данных: часы телефонов сохраняются с 25 декабря 2026.</p> : <>
        {z.rows.map((r) => <div key={r.k} className="hqx-st-card"><div className="hqx-st-row"><b>{ccName(r.k)}<small>{r.i === r.n ? 'по интернету столько же' : `по интернету: ${n0(r.i)}`}</small></b><em>{n0(r.n)}</em></div></div>)}
        <div className="hqx-st-card"><div className="hqx-st-row"><b>Похоже на VPN или поездку<small>страна и часы не совпали</small></b><em>{n0(z.vpn)}</em></div></div>
        <p className="tiny">Здесь живые люди, у которых известны часы телефона: {n0(z.n)}. За дни до 25 декабря 2026 их нет.</p>
      </>}
    </>}
  </>;
}

/** The super-admin has three screens here: the overview, sources and services (23.12.2026), the blog (01.01.2027). */
export function HqStats({ sup, mine }: { sup: boolean; mine?: string[] }) {
  const [tab, setTab] = useState<'all' | 'way' | 'blog'>(() => { const t = new URLSearchParams(location.search).get('t'); return t === 'way' || t === 'blog' ? t : 'all'; });
  if (!sup) return <Overview sup={false} mine={mine} />;
  return <>
    <div className="hqx-fn-tabs">
      <button type="button" aria-pressed={tab === 'all'} onClick={() => setTab('all')}>Обзор</button>
      <button type="button" aria-pressed={tab === 'way'} onClick={() => setTab('way')}>Источники</button>
      <button type="button" aria-pressed={tab === 'blog'} onClick={() => setTab('blog')}>Блог</button>
    </div>
    {tab === 'all' ? <Overview sup /> : <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}>{tab === 'way' ? <HqFunnel /> : <HqBlog />}</Suspense>}
  </>;
}

function Overview({ sup, mine }: { sup: boolean; mine?: string[] }) {
  const [days, setDays] = useState(7);
  const [cc, setCc] = useState<string | null>(null);
  const [d, setD] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  const [more, setMore] = useState<'' | 'sec' | 'svc'>('');
  const [sub, setSub] = useState<'' | 'bots' | 'cc' | 'now'>('');
  const on = useOnline(cc);
  const open = (x: '' | 'bots' | 'cc' | 'now') => { setSub(x); window.scrollTo({ top: 0 }); };
  useEffect(() => {
    let live = true;
    setErr('');
    hqStats(days, cc).then((x) => { if (!live) return; if (!x) setErr('Нет доступа к аналитике.'); setD(x); })
      .catch((e) => { if (live) setErr(String((e as Error).message) === '404' ? 'Нужно один раз запустить hq-users.sql в Supabase.' : 'Не получилось загрузить. Попробуй ещё раз.'); });
    return () => { live = false; };
  }, [days, cc]);

  const own = mine && mine.length ? mine : null;
  const live = d?.live != null; // before visits-live.sql is run the old numbers are shown
  const ccList = own ?? (d?.countries ?? []).map((x) => x.k).filter((k) => /^[A-Z]{2}$/.test(k)).slice(0, 8);
  const all = d && !d.ccs;
  const peak = d ? Math.max(1, ...d.series.map((x) => Math.max(x.v < 0 ? 4 : x.v, live ? 0 : (x.s ?? 0) * 3))) : 1;
  const ret = d && d.visitors > 0 && d.returning >= 0 ? Math.round((d.returning / d.visitors) * 100) : null;
  const wd = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString('ru-RU', d && d.days > 7 ? { day: 'numeric', month: 'numeric' } : { weekday: 'short' });

  return (
    <div className="hqx-body hqx-st">
      {own ? <div className="hqx-scope">🔒 Цифры только по: {own.map(ccName).join(', ')}. Почт, ников и списка людей здесь нет.</div>
        : !sup ? <div className="hqx-scope">🔒 Цифры без почт, ников и имён.</div> : null}
      {on && !sub && <NowCard d={on} open={() => open('now')} />}
      {on && sub === 'now' && <NowPage d={on} back={() => open('')} bars={(rows, name) => <Bars rows={rows} name={name} tone="v" />} ccName={ccName} secName={(k) => (k ? SVC[k] ?? secInfo(k).t : 'Приложение')} />}
      {sub !== 'now' && <><div className="hqx-chips">
        {([[1, 'Сегодня'], [7, '7 дней'], [30, '30 дней'], [90, '90 дней']] as [number, string][]).map(([n, l]) => <button type="button" key={n} className={`hqx-chip${days === n ? ' on' : ''}`} onClick={() => setDays(n)}>{l}</button>)}
      </div>
      <div className="hqx-chips">
        <button type="button" className={`hqx-chip${cc === null ? ' on' : ''}`} onClick={() => setCc(null)}>{own && own.length > 1 ? 'Все мои страны' : own ? ccName(own[0]) : '🌐 Все страны'}</button>
        {(own && own.length < 2 ? [] : ccList).map((k) => <button type="button" key={k} className={`hqx-chip${cc === k ? ' on' : ''}`} onClick={() => setCc(k)}>{ccName(k)}</button>)}
      </div></>}
      {sub === 'now' && on ? null : <>{err && <p className="hqx-note">{err}</p>}
      {d && sub === 'bots' && d.bots ? <Bots d={d} back={() => open('')} /> : d && sub === 'cc' ? <Countries d={d} back={() => open('')} /> : !d ? (!err && <p className="tiny">Загружаю цифры…</p>) : <>
        {live && <div className="hqx-st-hero"><span>{days === 1 ? 'Живые люди за сегодня' : `Живые люди за ${days} дней`}</span><b>{n0(d.live)}</b><small>открыли приложение, вернулись в другой день или что-то нажали</small><Delta a={d.live!} b={d.live_prev ?? null} /></div>}
        <div className="hqx-st-tiles">
          {live ? <>
            <div className="hqx-st-tile"><span>Просто открыли</span><b>{d.visitors < 0 || d.live! < 0 ? '—' : n0(d.visitors - d.live!)}</b><small>посмотрели страницу и ушли</small></div>
            <button type="button" className="hqx-st-tile go" onClick={() => open('bots')}><span>Не люди</span><b>{n0(d.bots?.n)}</b><small>роботы, в отчёты не входят</small></button>
          </> : <div className="hqx-st-tile"><span>Посетители</span><b>{n0(d.visitors)}</b><Delta a={d.visitors} b={d.visitors_prev} /></div>}
          {all ? <div className="hqx-st-tile"><span>Новые аккаунты</span><b>{n0(d.accounts)}</b>{d.accounts_ok != null && <small>с подтверждённой почтой: {n0(d.accounts_ok)}</small>}<Delta a={d.accounts} b={d.accounts_prev} /></div>
            : <div className="hqx-st-tile"><span>Новые посетители</span><b>{n0(d.new_visitors)}</b><small>впервые за всё время</small></div>}
          {!live && <div className="hqx-st-tile"><span>Открывали приложение за 7 дней</span><b>{n0(d.active7)}</b>{all && d.accounts_total != null && <small>аккаунтов всего: {n0(d.accounts_total)}</small>}</div>}
          <div className="hqx-st-tile"><span>Вернулись</span><b>{n0(d.returning)}</b><small>приходили больше одного дня{ret == null ? '' : `, ${ret}% посетителей`}</small></div>
        </div>

        <div className="hqx-st-card">
          <b>{live ? 'По дням' : all ? 'Посетители и регистрации по дням' : 'Посетители по дням'}</b>
          <div className="hqx-st-chart">{d.series.map((x) => live ? (
            <div key={x.d} className="st" title={`${x.d}: живых ${n0(x.l)} из ${n0(x.v)}${x.s != null ? ` · регистраций ${x.s}` : ''}`}>
              <i className="hqx-gl" style={{ height: `${(Math.max(0, abs(x.v) - abs(x.l)) / peak) * 100}%` }} />
              <i className="hqx-lv" style={{ height: `${(abs(x.l) / peak) * 100}%` }} />
            </div>
          ) : (
            <div key={x.d} title={`${x.d}: ${n0(x.v)}${x.s != null ? ` · регистраций ${x.s}` : ''}`}>
              <i style={{ height: `${((x.v < 0 ? 4 : x.v) / peak) * 100}%` }} />
              {all && <i className="g" style={{ height: `${(((x.s ?? 0) * 3) / peak) * 100}%` }} />}
            </div>
          ))}</div>
          {d.series.length <= 14 && <div className="hqx-st-lbl">{d.series.map((x) => <span key={x.d}>{wd(x.d)}</span>)}</div>}
          {live ? <Legend /> : <p className="tiny">{all ? '■ синий — посетители, ■ золотой — регистрации (×3, чтобы было видно). ' : ''}Роботы уже отфильтрованы.</p>}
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
        {all && <MeetCard days={Math.max(days, 7)} />}
        {all && <ReachCard days={Math.max(days, 7)} />}
        {all && sup && <CodesCard />}
        {all && sup && <LettersCard />}

        <div className="hqx-st-grid">
          <section className="hqx-st-card"><b>{d.ccs ? 'Города' : 'Страны'}</b>{d.ccs ? <Bars rows={d.cities} name={(k) => k} /> : live ? <><Duo rows={d.countries.slice(0, 10)} /><Legend /></> : <Bars rows={d.countries} name={ccName} />}
            {live && !d.ccs && <button type="button" className="hqx-st-more" onClick={() => open('cc')}>Все страны и VPN ›</button>}</section>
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
      </>}</>}
    </div>
  );
}

/** What a newcomer says is closer now (the meeting, public/meet-new.js). */
export const NEAR: [string, string][] = [['near_pray', 'молиться вовремя'], ['near_quran', 'читать Коран'], ['near_habits', 'привычки'], ['near_path', 'недавно в исламе'], ['near_circle', 'общаться']];
/** «Встреча новичков» (27.12.2026): at which step new people leave the meeting with Юсуф and Марьям. Counted by the phones
 *  themselves (section 'meet' of the counter, public/meet-new.js, src/meetNew.ts), numbers only. */
function MeetCard({ days }: { days: number }) {
  const [d, setD] = useState<Record<string, number> | null>(null);
  useEffect(() => { let live = true; void sectionActs('meet', days).then((x) => { if (live) setD(x); }); return () => { live = false; }; }, [days]);
  if (!d) return null;
  const n = (k: string) => d[k] ?? 0;
    const all = NEAR.reduce((a, [k]) => a + n(k), 0);
  return (
    <div className="hqx-st-card">
      <b>Встреча новичков за {days} дн.</b>
      <div className="hqx-nd-row"><span>1. Увидели Юсуфа и Марьям</span><b>{n('seen')} <small>(«Посмотрю сам»: {n('skip1')})</small></b></div>
      <div className="hqx-nd-row"><span>2. Выбрали «брат» или «сестра»</span><b>{n('bro') + n('sis')} <small>(братья {n('bro')}, сёстры {n('sis')}, ушли после: {n('skip2') + n('skip3')})</small></b></div>
      <div className="hqx-nd-row"><span>3. Ответили, что ближе</span><b>{all} <small>({NEAR.map(([k, t]) => `${t} ${n(k)}`).join(', ')})</small></b></div>
      <div className="hqx-nd-row"><span>4. Нажали «Сохранить»</span><b>{n('google') + n('mail')} <small>(Google {n('google')}, почта {n('mail')}, «Пока без аккаунта» {n('noacct')})</small></b></div>
      <div className="hqx-nd-row"><span>5. Появился аккаунт</span><b>{n('acct')}</b></div>
      <div className="hqx-nd-row"><span>6. Предложили ник</span><b>{n('nick_seen')} <small>(взяли {n('nick_took')}, «Позже» {n('nick_later')}, отправили другу {n('nick_share')})</small></b></div>
    </div>
  );
}

/** «Возвращаем людей» (25.12.2026): who agreed to notifications and which of them brought people back. Counted by
 *  the phones themselves (section 'push' of the counter, src/tips.ts, App.tsx ?from=), numbers only. */
function ReachCard({ days }: { days: number }) {
  const [d, setD] = useState<Record<string, number> | null>(null);
  useEffect(() => { let live = true; void sectionActs('push', days).then((x) => { if (live) setD(x); }); return () => { live = false; }; }, [days]);
  const [to, setTo] = useState<{ push: number; tg: number; tg_stop: number } | null>(null);
  useEffect(() => { let live = true; reachNow().then((x) => { if (live) setTo(x); }).catch(() => { /* tg-remind.sql not run yet */ }); return () => { live = false; }; }, []);
  if (!d) return null;
  const n = (k: string) => d[k] ?? 0;
  const back: [string, string][] = [['tap_prayer', 'время намаза'], ['tap_habits', 'привычки после намаза'], ['tap_azkar', 'азкары'], ['tap_tip', 'сообщение Юсуфа или Марьям'], ['tap_friday', 'польза в пятницу'], ['tap_back2', 'день 2 без приложения'], ['tap_back7', 'день 7 без приложения'], ['tap_circle', '«Тебя ждут в круге»'], ['tap_month', '«Что нового за месяц»'], ['tap_ramadan', 'письма о Рамадане'], ['tap_welcome', 'приветственное письмо']];
  return (
    <div className="hqx-st-card">
      <b>Возвращаем людей за {days} дн.</b>
      {to && <div className="hqx-nd-row"><span>Можем написать сейчас</span><b>телефон {to.push}, Telegram {to.tg} <small>(остановили бота: {to.tg_stop})</small></b></div>}
      <div className="hqx-nd-row"><span>Первое открытие с иконки: включили</span><b>{n('first_yes')} из {n('first')} <small>(«Не сейчас»: {n('first_later')}, телефон не разрешил: {n('first_denied')})</small></b></div>
      <div className="hqx-nd-row"><span>Спросили «Напомнить?»</span><b>{n('ask')}</b></div>
      <div className="hqx-nd-row"><span>Включили на телефоне</span><b>{n('ask_yes')} <small>(«Не сейчас»: {n('ask_later')}, iPhone без установки: {n('ask_ios')})</small></b></div>
      <div className="hqx-nd-row"><span>Подключили Telegram</span><b>{n('tg_yes')} <small>(открыли бота: {n('tg_open')})</small></b></div>
      <div className="hqx-nd-row"><span>Включили письма</span><b>{n('mail_yes')} <small>(нажали «На почту»: {n('mail_open')}; спросили после входа: {n('mail_ask')}, отказались: {n('mail_no')})</small></b></div>
      <b>Кто вернулся по нажатию</b>
      {back.map(([k, t]) => <div key={k} className="hqx-nd-row"><span>{t}</span><b>{n(k)}{n(k.replace('tap_', 'tap_tg_')) > 0 && <small> (и из Telegram: {n(k.replace('tap_', 'tap_tg_'))})</small>}{n(k.replace('tap_', 'tap_mail_')) > 0 && <small> (и из письма: {n(k.replace('tap_', 'tap_mail_'))})</small>}</b></div>)}
      <p className="tiny">Считаются люди, а не нажатия.</p>
    </div>
  );
}

/** «Письма с кодом» (28.12.2026, макет mail-safe, экран 5): who asked for a code, did the letter arrive, did they come in.
 *  With addresses, so only the super-admin sees it (lm_admin_mail_codes answers nobody else). */
function CodesCard() {
  const [back, setBack] = useState(1);
  const [d, setD] = useState<CodeDay | null>(null);
  const [off, setOff] = useState(false);
  useEffect(() => { let live = true; mailCodes(amsDay(back)).then((x) => { if (live) { if (x) setD(x); else setOff(true); } }).catch(() => { if (live) setOff(true); }); return () => { live = false; }; }, [back]);
  if (off && !d) return null; // mail-watch.sql is not run yet
  const inn = d?.list.filter((x) => x.came).length ?? 0;
  return (
    <div className="hqx-st-card hqx-mc">
      <b>Письма с кодом</b>
      <div className="seg3" role="radiogroup" aria-label="День">{([[1, 'Вчера'], [0, 'Сегодня']] as const).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={back === k} onClick={() => setBack(k)}>{t}</button>)}</div>
      {!d ? <p className="tiny">Загружаю…</p> : <>
        <div className="hqx-mc-n">
          <div className="hqx-st-tile"><b>{d.list.length}</b><span>запросили код</span></div>
          <div className="hqx-st-tile"><b>{inn}</b><span>вошли</span></div>
          <div className={`hqx-st-tile${d.list.length > inn ? ' bad' : ''}`}><b>{d.list.length - inn}</b><span>не вошли</span></div>
        </div>
        {!d.list.length && <p className="tiny">{back ? 'Вчера' : 'Сегодня'} никто не просил код.</p>}
        {d.list.map((x) => <div key={x.email} className="hqx-mc-r"><div><b>{x.email}</b><em className={x.came ? 'y' : ''}>{x.came ? 'есть вход' : 'нет входа'}</em></div><small>{codeLine(x)}</small></div>)}
        <p className="tiny">За 7 дней: доставлено {d.week.ok} из {d.week.n}. Видишь только ты.</p>
      </>}
    </div>
  );
}

/** «Письма» (25.12.2026): the Friday letter waits here for the owner's «Отправить»; without it nothing goes out. */
const LT_F: [keyof LetterText, string][] = [['ayah', 'Аят'], ['src', 'Откуда'], ['deed', 'Дело на сегодня'], ['deedSub', 'Пояснение'], ['app', 'В приложении'], ['appSub', 'Пояснение']];
const LT_M: [keyof LetterText, string][] = [['head', 'Заголовок'], ['n1', 'Первое'], ['s1', 'Пояснение'], ['n2', 'Второе'], ['s2', 'Пояснение'], ['n3', 'Третье'], ['s3', 'Пояснение'], ['ayah', 'Аят'], ['src', 'Откуда']];
const LT_R: [keyof LetterText, string][] = [['head', 'Заголовок'], ['ayah', 'Аят'], ['src', 'Откуда'], ['lead', 'Текст'], ['n1', 'Первое'], ['s1', 'Пояснение'], ['n2', 'Второе'], ['s2', 'Пояснение'], ['n3', 'Третье'], ['s3', 'Пояснение']];
const LT_NAME = { week: 'Рамадан через неделю', ten: 'Последние десять ночей', eid: 'Ид мубарак' };
const LT_AT = { week: '9:00', ten: '12:00', eid: '7:00' };
const ltDate = (k: string) => new Date(`${k}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
function LettersCard() {
  const [x, setX] = useState<Letters | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const take = (r: Letters | null) => { if (r) setX(r); return Boolean(r); };
  const [off, setOff] = useState(false); // mail-letters.sql is not run yet: only the test letters work
  useEffect(() => { letters().then(take).catch(() => setOff(true)); }, []);
  if (!x && !off) return null;
  // A letter of Ramadan may stand next to a Friday one: every letter that is still ahead is here, the nearest first.
  const live = (x?.list ?? []).filter((r) => r.day >= new Date().toISOString().slice(0, 10)).reverse();
  const test = async (d?: Letter, l = 'ru') => { setBusy(true); setMsg(''); const n = await lettersTest(d, l).catch(() => 0); setMsg(n ? `Отправлено писем: ${n}. Проверь свою почту, и папку «Спам» тоже.` : 'Не отправилось. Попробуй ещё раз.'); setBusy(false); };
  return (
    <div className="hqx-st-card hqx-lt">
      <b>Письма</b>
      {x && <><div className="hqx-nd-row"><span>Каждую пятницу и на 2-й, 7-й день</span><b>{x.week}</b></div>
      <div className="hqx-nd-row"><span>Раз в месяц (старое согласие)</span><b>{x.month}</b></div>
      {x.ram !== undefined && <div className="hqx-nd-row"><span>Попросили расписание Рамадана</span><b>{x.ram}</b></div>}
      <div className="hqx-nd-row"><span>Отписались</span><b>{x.stopped}</b></div></>}
      {live.map((r) => <LetterDraft key={r.day} top={r} take={take} test={test} />)}
      {!live.length && <>
        <p className="tiny">{off ? 'Рассылка ещё не включена в базе. Пробные письма уже можно посмотреть.' : 'Письмо на ближайшую пятницу появится здесь в четверг в 10:00. Без твоего «Отправить» оно не уйдёт.'}</p>
        <button type="button" className="hqx-btn o" disabled={busy} onClick={() => void test()}>Прислать мне пробные письма</button>
      </>}
      {msg && <p className="tiny" role="status">{msg}</p>}
      <p className="tiny">Письма 2-го и 7-го дня и «Тебя ждут в круге» уходят сами, только тем, кто включил «Почту» и не получает напоминания на телефон или в Telegram.</p>
    </div>
  );
}

/** One letter that waits for «Отправить». */
function LetterDraft({ top, take, test }: { top: Letters['list'][number]; take: (r: Letters | null) => boolean; test: (d: Letter, l: string) => Promise<void> }) {
  const [d, setD] = useState<Letter>(top.d);
  const [l, setL] = useState<'ru' | 'en'>('ru');
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (act: 'ok' | 'skip' | 'wait' | 'save') => {
    setBusy(true); setMsg('');
    const r = await letters(top.day, act, d).catch(() => null); const ok = take(r);
    if (ok) { setD(r!.list.find((q) => q.day === top.day)?.d ?? d); setEdit(false); }
    setMsg(!ok ? 'Не получилось. Проверь интернет и попробуй ещё раз.' : act === 'save' ? 'Текст сохранён.' : '');
    setBusy(false);
  };
  const tryIt = async () => { setBusy(true); await test(d, l); setBusy(false); };
  const t = d[l], date = ltDate(top.day);
  const fields = (d.r ? LT_R : d.m ? LT_M : LT_F).filter(([k]) => !d.r || t[k]);
  const rows: [string, string | undefined, string | undefined][] = d.r ? [...(t.ayah ? [['Аят', t.ayah, t.src] as [string, string, string]] : []), ...([1, 2, 3] as const).filter((i) => t[`n${i}`]).map((i): [string, string | undefined, string | undefined] => [t[`l${i}`] || String(i), t[`n${i}`], t[`s${i}`]])]
    : d.m ? [['1', t.n1, t.s1], ['2', t.n2, t.s2], ['3', t.n3, t.s3], ['Аят', t.ayah, t.src]] : [['Аят', t.ayah, t.src], ['Дело на сегодня', t.deed, t.deedSub], ['В приложении', t.app, t.appSub]];
  return (
    <div className="hqx-lt">
      <b>{d.r ? `«${LT_NAME[d.r]}»` : 'Пятница'}, {date}: {top.st === 'ok' ? (top.sent ? `отправлено ${top.sent}` : `уйдёт в ${d.r ? LT_AT[d.r] : '9:00'} по времени человека`) : top.st === 'skip' ? 'не отправляем' : 'ждёт твоего решения'}</b>
      <div className="seg3" role="radiogroup" aria-label="Язык письма">{(['ru', 'en'] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={l === k} onClick={() => setL(k)}>{k === 'ru' ? 'По-русски' : 'По-английски'}</button>)}</div>
      {d.m && !edit && <p className="tiny">Первая пятница месяца: «{t.head}». Его получат и те, кто согласился на «раз в месяц».</p>}
      {d.r && !edit && <><p className="tiny">{d.r === 'week' ? 'Получат все, кто согласился на письма. Кому известен город, увидит его время сухура и ифтара.' : 'Получат те, кто включил «Почту», и те, кто попросил расписание.'}{d.r === 'eid' ? ' Нажми «Отправить», когда Ид объявят. Если он на день позже, не отправляй: завтра появится черновик на следующий день.' : ''}</p><p className="tiny">«{t.head}». {t.lead}</p></>}
      {edit ? fields.map(([k, n]) => <label key={k} className="field"><span>{n}</span><textarea rows={k === 'ayah' || k === 'lead' ? 3 : 2} maxLength={300} value={t[k] ?? ''} onChange={(e) => setD({ ...d, [l]: { ...t, [k]: e.target.value } })} /></label>)
        : rows.map(([a, b, c]) => <div key={a} className="hqx-lt-c"><small>{a}</small><b>{b}</b><small>{c}</small></div>)}
      {edit ? <button type="button" className="hqx-btn g" disabled={busy} onClick={() => void go('save')}>Сохранить текст</button> : <>
        {top.st !== 'ok' && <button type="button" className="hqx-btn g" disabled={busy} onClick={() => void go('ok')}>{d.r ? `Отправить ${date}` : 'Отправить в пятницу'}</button>}
        {top.st === 'ok' && <button type="button" className="hqx-btn red" disabled={busy} onClick={() => void go('wait')}>{top.sent ? 'Остановить отправку' : 'Отменить отправку'}</button>}
        {!top.sent && <button type="button" className="hqx-btn o" disabled={busy} onClick={() => setEdit(true)}>Изменить текст</button>}
        {top.st === 'wait' && <button type="button" className="hqx-btn o" disabled={busy} onClick={() => void go('skip')}>{d.r ? 'Не отправлять' : 'В эту пятницу не отправлять'}</button>}
        <button type="button" className="hqx-btn o" disabled={busy} onClick={() => void tryIt()}>Прислать мне пробные письма</button>
      </>}
      {msg && <p className="tiny" role="status">{msg}</p>}
    </div>
  );
}

const SVCS = Object.keys(EXPLAIN) as SvcId[];
/** «Незавершённые шаги» (07.12.2026, src/steps.ts): of the phones that opened the app in these days, how many did each
 *  step, and the campaigns of Юсуф / Марьям that run now. Numbers only. */
function StepsCard({ days }: { days: number }) {
  const [d, setD] = useState<NudgeStats | null | 'none'>(null);
  useEffect(() => { let live = true; nudgeStats(days).then((x) => { if (live) setD(x ?? 'none'); }).catch(() => { if (live) setD('none'); }); return () => { live = false; }; }, [days]);
  const [nk, setNk] = useState<Record<string, number> | null>(null);
  useEffect(() => { let live = true; void nickPlaces(days).then((x) => { if (live) setNk(x); }); return () => { live = false; }; }, [days]);
  const [sk, setSk] = useState<Record<string, number> | null>(null);
  useEffect(() => { let live = true; void seekNumbers(days).then((x) => { if (live) setSk(x); }); return () => { live = false; }; }, [days]);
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
      {sk && SVCS.some((k) => sk[`offer_${k}`]) && <>
        <b>«Сейчас ищу»: что предложили помощники</b>
        {SVCS.map((k) => sk[`offer_${k}`] || sk[`how_${k}`] || sk[`go_${k}`] ? <div key={k} className="hqx-nd-row"><span>{EXPLAIN[k].name}</span><b>{sk[`go_${k}`] ?? 0} <small>открыли · объяснение прочли {sk[`how_${k}`] ?? 0} · предложили {sk[`offer_${k}`] ?? 0}</small></b></div> : null)}
      </>}
      {d.live.map((c) => <p key={c.step} className="tiny">Идёт кампания «{STEP_NAME[c.step]}» до {new Date(c.ends).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}: услышали {c.shown}, сделали {c.done}.</p>)}
      <p className="tiny">Юсуф и Марьям сами мягко напоминают о шагах; кампании запускаются в «Обращения» → «Кампании».</p>
    </div>
  );
}
