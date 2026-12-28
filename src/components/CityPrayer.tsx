// Страницы городов (step 6, mockup approved 05.12.2026, /mnt/project-files/services-cities/): /prayer/<city> shows one
// city's times in that city's own clock, whoever opens it and wherever they are, and doesn't touch the person's own
// place. /prayer/cities lists every city. The server writes the same into the page for search (api/_svc.js).
import { useEffect, useMemo, useState } from 'react';
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import type { AppState, MethodId } from '../types';
type Update = (fn: (s: AppState) => AppState) => void;
import { LANG, _t, _tj } from '../i18n';
import { CITIES, CITY, CITY_GROUPS, COUNTRIES, COUNTRY, nearOf, type City, type Country } from '../cities';
import { track } from '../usage';
import { ShareBtn, type ShareSpec } from './SvcShare';
import { CalSheet } from './ReturnTomorrow';
import { posterGet, posterHit, type Poster, type PosterKind } from '../poster';
import { mosq, setMine } from '../mosques';

const pre = () => (LANG === 'en' ? '/en' : '');
const nameOf = (c: City) => (LANG === 'en' ? c.en : c.ru);
const inOf = (c: City) => (LANG === 'en' ? c.en : c.inRu);
const KAABA = { lat: 21.4225, lng: 39.8262 };
/** Degrees from north to the Kaaba. */
function qibla(lat: number, lng: number): number {
  const r = Math.PI / 180, f1 = lat * r, f2 = KAABA.lat * r, dl = (KAABA.lng - lng) * r;
  const y = Math.sin(dl), x = Math.cos(f1) * Math.tan(f2) - Math.sin(f1) * Math.cos(dl);
  return Math.round(((Math.atan2(y, x) / r) + 360) % 360);
}
const METHOD: Record<string, () => string> = {
  MuslimWorldLeague: () => _t("Всемирная исламская лига"), MoonsightingCommittee: () => 'Moonsighting Committee', NorthAmerica: () => _t("ISNA (Северная Америка)"),
  Egyptian: () => _t("Египетское управление"), Karachi: () => _t("Университет Карачи"), UmmAlQura: () => _t("Умм аль-Кура (Мекка)"), Dubai: () => _t("Дубай"), Turkey: () => _t("Диянет (Турция)"),
};
const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
const LABEL = () => [_t("Фаджр"), _t("Восход"), _t("Зухр"), _t("Аср"), _t("Магриб"), _t("Иша")];

/** The city's date now, and the times of any day of its month, in its own clock. */
function useCity(c: City, madhab: 'shafi' | 'hanafi') {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  return useMemo(() => {
    const params = CalculationMethod[c.method as MethodId]();
    params.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
    const coords = new Coordinates(c.lat, c.lng);
    params.highLatitudeRule = HighLatitudeRule.recommended(coords);
    const [y, mo, d] = new Intl.DateTimeFormat('en-CA', { timeZone: c.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now).split('-').map(Number);
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: c.tz, hour: '2-digit', minute: '2-digit', hour12: false });
    const day = (dd: number) => { const t = new PrayerTimes(coords, new Date(y, mo - 1, dd, 12), params); return KEYS.map((k) => t[k]); };
    const today = day(d);
    const n = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const loc = LANG === 'en' ? 'en-GB' : 'ru-RU';
    const date0 = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, mo - 1, d, 12)));
    const month = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', month: 'long' }).format(new Date(Date.UTC(y, mo - 1, 15)));
    // the next prayer (not sunrise); after Isha, tomorrow's Fajr
    const order = [0, 2, 3, 4, 5];
    let ni = order.find((i) => today[i].getTime() > now.getTime());
    const nextAt = ni === undefined ? day(d + 1)[0] : today[ni];
    if (ni === undefined) ni = 0;
    // Beyond the polar circle the sun may not rise or set for weeks: there is no such time then.
    const has = (x: Date) => !Number.isNaN(x.getTime());
    return { d, today, has, polar: !today.every(has), nextOk: has(nextAt), fmt: (x: Date) => (has(x) ? fmt.format(x) : '—'), rows: Array.from({ length: n }, (_, i) => day(i + 1)), date: date0.charAt(0).toUpperCase() + date0.slice(1), month, ni, mins: Math.max(0, Math.round((nextAt.getTime() - now.getTime()) / 60000)) };
  }, [c, madhab, Math.floor(now.getTime() / 60000)]); // eslint-disable-line react-hooks/exhaustive-deps
}

interface CityNewsItem { id: number; at: string; body: string; en: string; u?: { fact?: string; fact_en?: string } | null }
/** «Мусульмане <города>: новости»: published news of Living Muslim News about this city (supabase/news-public.sql p_city), the last 60 days only. */
function CityNews({ c }: { c: City }) {
  const [list, setList] = useState<CityNewsItem[]>([]);
  useEffect(() => {
    let on = true;
    fetch('https://pbpllsoiesquknuibyyj.supabase.co/rest/v1/rpc/lm_news_public', {
      method: 'POST', headers: { apikey: 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo', 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: null, p_limit: 3, p_topic: null, p_city: c.slug }),
    }).then((r) => (r.ok ? r.json() : [])).then((x: CityNewsItem[]) => {
      if (on && Array.isArray(x)) setList(x.filter((n) => Date.parse(n.at) > Date.now() - 60 * 86400000));
    }).catch(() => {});
    return () => { on = false; };
  }, [c.slug]);
  if (!list.length) return null;
  const en = LANG === 'en';
  return (
    <div className="h-card ct-news">
      <small>Living Muslim News</small>
      <b>{_tj("Мусульмане {0}: новости", en ? c.en : c.ru)}</b>
      {list.map((n) => {
        const title = ((en && n.en) || n.body).split('\n')[0];
        const fact = n.u ? (en && n.u.fact_en) || n.u.fact : '';
        return <a key={n.id} href={`${pre()}/news/${n.id}`}><span>{title}</span>{fact && <em>{fact}</em>}</a>;
      })}
    </div>
  );
}

export function PrayerCityBody({ slug, state }: { slug: string; state: AppState }) {
  return <CityBody c={CITY[slug]} state={state} />;
}

interface Mq { p: Poster; kind: PosterKind; update: Update }
function CityBody({ c, state, mq }: { c: City; state: AppState; mq?: Mq }) {
  const [madhab, setMadhab] = useState<'shafi' | 'hanafi'>(c.madhab);
  const [cal, setCal] = useState(false);
  const [calDone, setCalDone] = useState(false);
  const x = useCity(c, madhab);
  useEffect(() => { track('prayer', mq ? 'mosque' : 'city'); if (mq) posterHit(mq.p.code, mq.kind, 'open'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const isMine = !!mq && mosq(state).mine?.id === mq.p.place;
  const makeMine = () => {
    if (!mq) return;
    const p = mq.p;
    mq.update((s) => setMine(s, { id: p.place, name: p.name, lat: p.lat, lng: p.lng, kind: 'mosque', addr: p.addr || undefined, ...(p.place.startsWith('g/') ? { gid: p.place.slice(2) } : {}) }));
    posterHit(p.code, mq.kind, 'mine');
    track('prayer', 'mosque_mine');
  };
  const labels = LABEL();
  const left = x.mins >= 60 ? _tj("{0} ч {1} мин", Math.floor(x.mins / 60), x.mins % 60) : _tj("{0} мин", x.mins);
  // the calendar and the share use this city, not the person's saved place
  const st: AppState = { ...state, settings: { ...state.settings, lat: c.lat, lng: c.lng, method: c.method as MethodId, madhab, place: nameOf(c), offsets: {} } };
  const t5 = [0, 2, 3, 4, 5].map((i) => x.fmt(x.today[i]));
  const spec: ShareSpec = {
    s: 'prayer', ...(mq ? { q: { mq: mq.p.code }, url: `${location.origin}${pre()}/m/${mq.p.code}` } : { k: c.slug }), sec: 'prayer', kick: _t("Время намаза"), foot: _t("Время для твоего города"),
    body: <><b className="sv-pc-h">{nameOf(c)}</b><span className="sv-pc-times">{t5.map((v, i) => <span key={i}><small>{labels[[0, 2, 3, 4, 5][i]]}</small><b>{v}</b></span>)}</span></>,
    text: _tj("Время намаза {0} на сегодня и на весь месяц:", inOf(c)),
  };
  const near = mq ? [] : nearOf(c);
  const faq: [string, string][] = [
    ...(x.has(x.today[0]) && x.has(x.today[1]) ? [[_tj("Во сколько Фаджр {0} сегодня?", inOf(c)), _tj("В {0}, восход в {1}.", x.fmt(x.today[0]), x.fmt(x.today[1]))] as [string, string]] : []),
    [_t("Какой метод расчёта?"), _tj("{0}, Аср по мазхабу: {1}. Мазхаб можно сменить выше.", (METHOD[c.method] ?? (() => c.method))(), madhab === 'hanafi' ? _t("ханафитский") : _t("шафиитский"))],
    ...(x.has(x.today[4]) ? [[_tj("Когда Магриб и ифтар {0} сегодня?", inOf(c)), _tj("Магриб в {0}. В Рамадан это время ифтара.", x.fmt(x.today[4]))] as [string, string]] : []),
  ];
  return (
    <>
      {mq && (isMine
        ? <div className="rf-from"><span aria-hidden="true">🕌</span><span>{_tj("«{0}» — твоя мечеть", mq.p.name)}</span></div>
        : <div className="rf-from ct-mq"><span aria-hidden="true">🕌</span><span>{_tj("Ты из мечети «{0}». Сделать её своей?", mq.p.name)}</span><button type="button" className="link-btn" onClick={makeMine}>{_t("Сделать")}</button></div>)}
      {mq?.kind === 'ramadan' && (
        <div className="h-card ct-rm"><b>{_tj("Сухур до {0} · ифтар в {1}", x.fmt(x.today[0]), x.fmt(x.today[4]))}</b><a href={`${pre()}/ramadan`}>{_t("Рамадан: посты, дуа и хатм ›")}</a></div>
      )}
      <div className="h-card sv-next"><small>{x.date}</small>{x.nextOk && <b>{_tj("{0} через {1}", labels[x.ni], left)}</b>}</div>
      <div className="h-card sv-times">{x.today.map((v, i) => <div key={i} className={`sv-pt${x.nextOk && i === x.ni ? ' now' : ''}`}><span>{labels[i]}</span><b>{x.fmt(v)}</b></div>)}</div>
      {x.polar && <p className="tiny">{_t("За полярным кругом в это время года солнце не восходит или не заходит, поэтому часть времён рассчитать нельзя. Спроси в местной мечети, по какому времени там молятся.")}</p>}
      <div className="seg" role="group" aria-label={_t("Мазхаб для Асра")}>
        {(['shafi', 'hanafi'] as const).map((m) => <button key={m} type="button" aria-pressed={madhab === m} onClick={() => setMadhab(m)}>{m === 'shafi' ? _t("Аср: шафии, малики, ханбали") : _t("Аср: ханафи")}</button>)}
      </div>
      {!mq && <CityNews c={c} />}
      {!mq && <a className="link-btn ct-all ct-rm2027" href={`${pre()}/ramadan-2027/${c.slug}`}>{_tj("Рамадан 2027 {0} ›", inOf(c))}</a>}
      <div className="h-card ct-qibla">{mq ? <span>🧭 {_tj("Кибла: {0}° от севера", qibla(c.lat, c.lng))}</span> : <a className="ct-q-l" href={`${pre()}/qibla/${c.slug}`}>🧭 {_tj("Кибла: {0}° от севера", qibla(c.lat, c.lng))}</a>}<a href={`${pre()}/mosques`}>{_t("Мечети рядом ›")}</a></div>
      {!calDone && (
        <div className="rs-card rt-card">
          <span className="rs-tag rt-tag">{_t("вернуться завтра")}</span>
          <b className="rs-t">{_tj("Намаз {0} в мой календарь", nameOf(c))}</b>
          <p className="rs-sub">{_t("Время само меняется каждый день")}</p>
          <button type="button" className="pri-btn" onClick={() => { track('prayer', 'rt_go_cal'); setCal(true); }}>{_t("Добавить")}</button>
        </div>
      )}
      {cal && <CalSheet cal="prayer" sec="prayer" state={st} zone={c.tz} title={_tj("Намаз {0} в календарь", nameOf(c))} onClose={() => setCal(false)} onDone={() => { setCal(false); setCalDone(true); if (mq) posterHit(mq.p.code, mq.kind, 'cal'); }} />}
      <ShareBtn label={_tj("Поделиться временем: {0}", nameOf(c))} spec={spec} />
      <a className="ghost-btn sv-link" href={`${pre()}/prayer`}>{_t("Не мой город? Определить ›")}</a>

      <h2 className="ct-h">{_tj("Расписание на {0}", x.month)}</h2>
      <div className="h-card ct-tw">
        <table className="ct-t">
          <thead><tr><th>{_t("Дата")}</th>{labels.map((l) => <th key={l}>{l}</th>)}</tr></thead>
          <tbody>{x.rows.map((r, i) => <tr key={i} className={i + 1 === x.d ? 'on' : ''}><td>{i + 1}</td>{r.map((v, j) => <td key={j}>{x.fmt(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <h2 className="ct-h">{_t("Вопросы")}</h2>
      <div className="h-card ct-faq">{faq.map(([q, a]) => <div key={q}><b>{q}</b><p>{a}</p></div>)}</div>
      {near.length > 0 && <><h2 className="ct-h">{_t("Другие города")}</h2><div className="ct-chips">{near.map((o) => <a key={o.slug} href={`${pre()}/prayer/${o.slug}`}>{nameOf(o)}</a>)}</div></>}
      <a className="link-btn ct-all" href={`${pre()}/prayer/cities`}>{_tj("Все города · {0}", CITIES.length)}</a>
      <p className="tiny">{_tj("Расчёт: {0}. В мечети время может отличаться на несколько минут.", (METHOD[c.method] ?? (() => c.method))())}</p>
    </>
  );
}

/** Search over every city (both languages), then the countries by region: /prayer/cities and /ramadan-2027. */
export function CityFinder({ to }: { to: (c: City) => string }) {
  const [q, setQ] = useState('');
  const f = q.trim().toLowerCase();
  const found = f.length < 2 ? [] : CITIES.filter((c) => c.ru.toLowerCase().includes(f) || c.en.toLowerCase().includes(f)).slice(0, 40);
  const kn = (k: Country) => (LANG === 'en' ? k.en : k.ru);
  return (
    <>
      <input className="ct-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти город")} aria-label={_t("Найти город")} />
      {f.length >= 2 && (found.length
        ? <div className="ct-chips ct-found">{found.map((c) => <a key={c.slug} href={to(c)}>{nameOf(c)}</a>)}</div>
        : <p className="tiny">{_t("Такого города нет в списке. На странице «Время намаза» можно выбрать любой город мира.")}</p>)}
      {!f && CITY_GROUPS.map(([g, ru, en]) => {
        const list = COUNTRIES.filter((k) => k.group === g);
        return (
          <div key={g}>
            <h2 className="ct-h">{LANG === 'en' ? en : ru}</h2>
            <div className="ct-chips">{list.map((k) => <a key={k.cc} href={`${pre()}/prayer/country/${k.slug}`}>{kn(k)} <small>{k.cities.length}</small></a>)}</div>
          </div>
        );
      })}
    </>
  );
}

export function CitiesBody() {
  useEffect(() => { track('prayer', 'cities'); }, []);
  return (
    <>
      <CityFinder to={(c) => `${pre()}/prayer/${c.slug}`} />
      <a className="ghost-btn sv-link" href={`${pre()}/prayer`}>{_t("Время намаза там, где я ›")}</a>
      <p className="tiny">{_t("Нет твоего города? На странице «Время намаза» можно выбрать любой город мира.")}</p>
    </>
  );
}

/** /prayer/country/<slug>: every listed city of one country, each with its prayer times, Ramadan 2027 and qibla pages. */
export function CountryBody({ slug }: { slug: string }) {
  const k = COUNTRY[slug];
  const [q, setQ] = useState('');
  useEffect(() => { track('prayer', 'country'); }, []);
  const f = q.trim().toLowerCase();
  const list = k.cities.filter((c) => !f || c.ru.toLowerCase().includes(f) || c.en.toLowerCase().includes(f));
  return (
    <>
      <nav className="rmc-crumb" aria-label={_t("Навигация")}><a href={`${pre()}/prayer/cities`}>{_t("Все страны")}</a> › <b>{LANG === 'en' ? k.en : k.ru}</b></nav>
      <h1 className="rmc-h1">{_tj("Время намаза: {0}", LANG === 'en' ? k.en : k.ru)}</h1>
      {k.cities.length > 12 && <input className="ct-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти город")} aria-label={_t("Найти город")} />}
      <div className="h-card ct-list">
        {list.map((c) => (
          <div key={c.slug} className="ct-row">
            <a className="ct-row-n" href={`${pre()}/prayer/${c.slug}`}>{nameOf(c)}</a>
            <a href={`${pre()}/ramadan-2027/${c.slug}`}>{_t("Рамадан")}</a>
            <a href={`${pre()}/qibla/${c.slug}`}>{_t("Кибла")}</a>
          </div>
        ))}
      </div>
      <a className="link-btn ct-all" href={`${pre()}/prayer/cities`}>{_tj("Все страны · {0}", COUNTRIES.length)}</a>
    </>
  );
}

/** The listed city nearest to a point: its method, madhab and neighbours (the server has the same in api/_svc.js). */
function nearestCity(lat: number, lng: number): City {
  const r = Math.PI / 180;
  let best = CITIES[0], bd = Infinity;
  for (const c of CITIES) {
    const x = (c.lng - lng) * Math.cos(((c.lat + lat) / 2) * r), y = c.lat - lat, d = x * x + y * y;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
const tzOk = (z?: string) => { try { if (!z) return false; new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };

/** /m/<code>: a mosque's poster QR (QR-плакаты, 05.12.2026). The nearest city lends its method and neighbours. */
export function MosquePrayerBody({ code, state, update }: { code: string; state: AppState; update: Update }) {
  const [p, setP] = useState<Poster | null | 'none'>(null);
  useEffect(() => { void posterGet(code).then((x) => setP(x ?? 'none')); }, [code]);
  const c = useMemo<City | null>(() => {
    if (!p || p === 'none') return null;
    const n = nearestCity(p.lat, p.lng);
    return { ...n, slug: `m/${p.code}`, lat: p.lat, lng: p.lng, tz: tzOk(p.tz) ? p.tz! : n.tz, ru: p.name, en: `${p.name} mosque`, inRu: _tj("в мечети «{0}»", p.name) };
  }, [p]);
  if (p === null) return <p className="tiny">{_t("Загружаю…")}</p>;
  if (p === 'none' || !c) return <><p className="q-msg">{_t("Такой мечети нет. Возможно, QR повреждён.")}</p><a className="ghost-btn sv-link" href={`${pre()}/prayer`}>{_t("Время намаза там, где я ›")}</a></>;
  const kind: PosterKind = new URLSearchParams(location.search).get('r') === '1' ? 'ramadan' : 'prayer';
  return <CityBody c={c} state={state} mq={{ p, kind, update }} />;
}

export const isCity = (k?: string) => !!k && (k === 'cities' || !!CITY[k] || (k.startsWith('country/') && !!COUNTRY[k.slice(8)]));
export const cityLead = (k: string) => k.startsWith('country/') ? _tj("Время намаза, Рамадан и кибла в {0} городах.", COUNTRY[k.slice(8)].cities.length) : k.startsWith('m:') ? _t("Время намаза этой мечети на сегодня и на месяц.") : (k === 'cities' ? _t("Время намаза на сегодня и на месяц по городам.") : _tj("Время намаза {0} на сегодня и на месяц.", inOf(CITY[k])));
