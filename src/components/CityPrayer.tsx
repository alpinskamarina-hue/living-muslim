// Страницы городов (step 6, mockup approved 05.12.2026, /mnt/project-files/services-cities/): /prayer/<city> shows one
// city's times in that city's own clock, whoever opens it and wherever they are, and doesn't touch the person's own
// place. /prayer/cities lists every city. The server writes the same into the page for search (api/_svc.js).
import { useEffect, useMemo, useState } from 'react';
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import type { AppState, MethodId } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { CITIES, CITY, CITY_GROUPS, type City } from '../cities';
import { track } from '../usage';
import { ShareBtn, type ShareSpec } from './SvcShare';
import { CalSheet } from './ReturnTomorrow';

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
    return { d, today, fmt: (x: Date) => fmt.format(x), rows: Array.from({ length: n }, (_, i) => day(i + 1)), date: date0.charAt(0).toUpperCase() + date0.slice(1), month, ni, mins: Math.max(0, Math.round((nextAt.getTime() - now.getTime()) / 60000)) };
  }, [c, madhab, Math.floor(now.getTime() / 60000)]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function PrayerCityBody({ slug, state }: { slug: string; state: AppState }) {
  const c = CITY[slug];
  const [madhab, setMadhab] = useState<'shafi' | 'hanafi'>(c.madhab);
  const [cal, setCal] = useState(false);
  const [calDone, setCalDone] = useState(false);
  const x = useCity(c, madhab);
  useEffect(() => { track('prayer', 'city'); }, []);
  const labels = LABEL();
  const left = x.mins >= 60 ? _tj("{0} ч {1} мин", Math.floor(x.mins / 60), x.mins % 60) : _tj("{0} мин", x.mins);
  // the calendar and the share use this city, not the person's saved place
  const st: AppState = { ...state, settings: { ...state.settings, lat: c.lat, lng: c.lng, method: c.method as MethodId, madhab, place: nameOf(c), offsets: {} } };
  const t5 = [0, 2, 3, 4, 5].map((i) => x.fmt(x.today[i]));
  const spec: ShareSpec = {
    s: 'prayer', k: c.slug, sec: 'prayer', kick: _t("Время намаза"), foot: _t("Время для твоего города"),
    body: <><b className="sv-pc-h">{nameOf(c)}</b><span className="sv-pc-times">{t5.map((v, i) => <span key={i}><small>{labels[[0, 2, 3, 4, 5][i]]}</small><b>{v}</b></span>)}</span></>,
    text: _tj("Время намаза {0} на сегодня и на весь месяц:", inOf(c)),
  };
  const near = CITIES.filter((o) => o.group === c.group && o.slug !== c.slug);
  const faq: [string, string][] = [
    [_tj("Во сколько Фаджр {0} сегодня?", inOf(c)), _tj("В {0}, восход в {1}.", x.fmt(x.today[0]), x.fmt(x.today[1]))],
    [_t("Какой метод расчёта?"), _tj("{0}, Аср по мазхабу: {1}. Мазхаб можно сменить выше.", (METHOD[c.method] ?? (() => c.method))(), madhab === 'hanafi' ? _t("ханафитский") : _t("шафиитский"))],
    [_tj("Когда Магриб и ифтар {0} сегодня?", inOf(c)), _tj("Магриб в {0}. В Рамадан это время ифтара.", x.fmt(x.today[4]))],
  ];
  return (
    <>
      <div className="h-card sv-next"><small>{x.date}</small><b>{_tj("{0} через {1}", labels[x.ni], left)}</b></div>
      <div className="h-card sv-times">{x.today.map((v, i) => <div key={i} className={`sv-pt${i === x.ni ? ' now' : ''}`}><span>{labels[i]}</span><b>{x.fmt(v)}</b></div>)}</div>
      <div className="seg" role="group" aria-label={_t("Мазхаб для Асра")}>
        {(['shafi', 'hanafi'] as const).map((m) => <button key={m} type="button" aria-pressed={madhab === m} onClick={() => setMadhab(m)}>{m === 'shafi' ? _t("Аср: шафии, малики, ханбали") : _t("Аср: ханафи")}</button>)}
      </div>
      <div className="h-card ct-qibla"><span>🧭 {_tj("Кибла: {0}° от севера", qibla(c.lat, c.lng))}</span><a href={`${pre()}/mosques`}>{_t("Мечети рядом ›")}</a></div>
      {!calDone && (
        <div className="rs-card rt-card">
          <span className="rs-tag rt-tag">{_t("вернуться завтра")}</span>
          <b className="rs-t">{_tj("Намаз {0} в мой календарь", nameOf(c))}</b>
          <p className="rs-sub">{_t("Время само меняется каждый день")}</p>
          <button type="button" className="pri-btn" onClick={() => { track('prayer', 'rt_go_cal'); setCal(true); }}>{_t("Добавить")}</button>
        </div>
      )}
      {cal && <CalSheet cal="prayer" sec="prayer" state={st} zone={c.tz} title={_tj("Намаз {0} в календарь", nameOf(c))} onClose={() => setCal(false)} onDone={() => { setCal(false); setCalDone(true); }} />}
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

export function CitiesBody() {
  const [q, setQ] = useState('');
  useEffect(() => { track('prayer', 'cities'); }, []);
  const f = q.trim().toLowerCase();
  const hit = (c: City) => !f || c.ru.toLowerCase().includes(f) || c.en.toLowerCase().includes(f);
  return (
    <>
      <input className="ct-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти город")} aria-label={_t("Найти город")} />
      {CITY_GROUPS.map(([g, ru, en]) => {
        const list = CITIES.filter((c) => c.group === g && hit(c));
        if (!list.length) return null;
        return (
          <div key={g}>
            <h2 className="ct-h">{LANG === 'en' ? en : ru}</h2>
            <div className="ct-chips">{list.map((c) => <a key={c.slug} href={`${pre()}/prayer/${c.slug}`}>{nameOf(c)}</a>)}</div>
          </div>
        );
      })}
      <a className="ghost-btn sv-link" href={`${pre()}/prayer`}>{_t("Время намаза там, где я ›")}</a>
      <p className="tiny">{_t("Нет твоего города? На странице «Время намаза» можно выбрать любой город мира.")}</p>
    </>
  );
}

export const isCity = (k?: string) => !!k && (k === 'cities' || !!CITY[k]);
export const cityLead = (k: string) => (k === 'cities' ? _t("Время намаза на сегодня и на месяц по городам.") : _tj("Время намаза {0} на сегодня и на месяц.", inOf(CITY[k])));
