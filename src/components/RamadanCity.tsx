// «Рамадан 2027 в <городе>» (SEO city pages, mockup approved 06.12.2026, /mnt/project-files/seo-cities/):
// /ramadan-2027/<city> is one city's suhoor and iftar for every day of Ramadan, in that city's clock, whoever opens it.
// /ramadan-2027 lists the cities. The server writes the same into the page for search (api/_svc.js rmcText).
import { useEffect, useMemo, useState } from 'react';
import type { AppState, MethodId } from '../types';
import { LANG, _t, _tj, nw } from '../i18n';
import { CITIES, CITY, CITY_GROUPS, type City } from '../cities';
import { RM_PATH, RM_YEAR, fastLen, ramadanNow, ramadanTable } from '../ramadanCity';
import { track } from '../usage';
import { ShareBtn, type ShareSpec } from './SvcShare';
import { CalSheet } from './ReturnTomorrow';

const pre = () => (LANG === 'en' ? '/en' : '');
const nameOf = (c: City) => (LANG === 'en' ? c.en : c.ru);
const inOf = (c: City) => (LANG === 'en' ? c.en : c.inRu);
const days = (n: number) => nw(LANG, n, ['день', 'дня', 'дней'], ['day', 'days']);
const METHOD: Record<string, () => string> = {
  MuslimWorldLeague: () => _t("Всемирная исламская лига"), MoonsightingCommittee: () => 'Moonsighting Committee', NorthAmerica: () => _t("ISNA (Северная Америка)"),
  Egyptian: () => _t("Египетское управление"), Karachi: () => _t("Университет Карачи"), UmmAlQura: () => _t("Умм аль-Кура (Мекка)"), Dubai: () => _t("Дубай"), Turkey: () => _t("Диянет (Турция)"),
};

export const isRmCity = (k?: string) => !!k && (k === 'cities' || !!CITY[k]);
export const rmLead = (k: string) => (k === 'cities'
  ? _tj("Сухур и ифтар на каждый день Рамадана {0} по городам.", RM_YEAR)
  : _tj("Сухур и ифтар {0} на каждый день Рамадана {1}.", inOf(CITY[k]), RM_YEAR));

export function RamadanCityBody({ slug, state }: { slug: string; state: AppState }) {
  const c = CITY[slug];
  const tb = useMemo(() => ramadanTable(c, RM_YEAR)!, [c]);
  const [now, setNow] = useState(() => new Date());
  const [cal, setCal] = useState(false);
  const [calDone, setCalDone] = useState(false);
  useEffect(() => { track('ramadan', 'city'); const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t); }, []);
  const st = ramadanNow(tb, c.tz, now);
  const loc = LANG === 'en' ? 'en-GB' : 'ru-RU';
  const dm = (u: Date) => new Intl.DateTimeFormat(loc, { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(u);
  const dShort = (u: Date) => new Intl.DateTimeFormat(loc, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(u).replace('.', '');
  const en = LANG === 'en';
  const r0 = tb.rows[0], rl = tb.rows[tb.n - 1];
  const rt = st.state === 'now' ? tb.rows[st.day - 1] : r0;
  const lens = tb.rows.slice(0, tb.n).map((r) => r.len);
  const method = (METHOD[c.method] ?? (() => c.method))();
  // the calendar and the share use this city, not the person's saved place
  const cs: AppState = { ...state, settings: { ...state.settings, lat: c.lat, lng: c.lng, method: c.method as MethodId, madhab: c.madhab, place: nameOf(c), offsets: {} } };
  const url = `${location.origin}${pre()}${RM_PATH}/${c.slug}`;
  const spec: ShareSpec = {
    s: 'ramadan', q: { city: c.slug }, url, sec: 'ramadan', kick: _tj("Рамадан {0}", RM_YEAR), foot: _t("Сухур и ифтар"),
    body: <><b className="sv-pc-h">{nameOf(c)}</b><span className="sv-pc-times"><span><small>{_t("Сухур до")}</small><b>{rt.s}</b></span><span><small>{_t("Ифтар")}</small><b>{rt.i}</b></span></span></>,
    text: _tj("Рамадан {0} {1}: сухур и ифтар на каждый день", RM_YEAR, inOf(c)),
  };
  const near = CITIES.filter((o) => o.group === c.group && o.slug !== c.slug);
  const faq: [string, string][] = [
    [_tj("Когда начинается Рамадан {0} {1}?", RM_YEAR, inOf(c)), _tj("По календарю Умм аль-Кура первый пост {0}, вечером накануне таравих. Точный день решает луна, возможен сдвиг на день.", dm(r0.utc))],
    [_tj("До скольки можно есть сухур {0}?", inOf(c)), _tj("До Фаджра: в первый день до {0}, в последний до {1}.", r0.s, rl.s)],
    [_tj("Во сколько ифтар {0}?", inOf(c)), _tj("В Магриб: в первый день в {0}, в последний в {1}.", r0.i, rl.i)],
    [_tj("Сколько длится пост {0}?", inOf(c)), _tj("От {0} в начале до {1} в конце месяца.", fastLen(Math.min(...lens), en), fastLen(Math.max(...lens), en))],
    [_tj("Когда Ураза-байрам {0}?", inOf(c)), _tj("Ожидается {0}, если в месяце 29 дней, или на день позже.", dm(tb.eid))],
    [_t("По какому методу время?"), _tj("{0}. В мечети время может отличаться на несколько минут.", method)],
  ];
  return (
    <>
      <nav className="rmc-crumb rmc-print" aria-label={_t("Навигация")}><a href={`${pre()}/`}>Living Muslim</a> › <a href={`${pre()}${RM_PATH}`}>{_tj("Рамадан {0}", RM_YEAR)}</a> › <b>{nameOf(c)}</b></nav>
      <h1 className="rmc-h1 rmc-print">{_tj("Рамадан {0} {1}", RM_YEAR, inOf(c))}</h1>
      <div className="h-card sv-rm">
        {st.state === 'next' ? (
          <>
            <small>{_t("До Рамадана")}</small>
            <b className="sv-rm-big">{days(st.daysTo)}</b>
            <small>{_tj("Первый сухур {0} до {1} · ифтар в {2}", dm(r0.utc), r0.s, r0.i)}</small>
          </>
        ) : st.state === 'now' ? (
          <>
            <small>{_tj("Рамадан · день {0}", st.day)}</small>
            <b className="sv-rm-big sm">{_tj("Ифтар в {0}", rt.i)}</b>
            <small>{_tj("Сухур сегодня до {0}", rt.s)}</small>
          </>
        ) : (
          <>
            <small>{_tj("Рамадан {0} прошёл", RM_YEAR)}</small>
            <b className="sv-rm-big sm">{_t("Да примет Аллах")}</b>
          </>
        )}
      </div>
      <p className="rmc-span rmc-print">{_tj("{0} – {1} {2} · {3} {4}", dm(r0.utc), dm(rl.utc), RM_YEAR, _t("расчёт:"), method)}</p>
      <div className="h-card ct-tw rmc-print">
        <table className="ct-t rmc-t">
          <thead><tr><th>{LANG === 'en' ? 'Day' : 'День'}</th><th>{_t("Дата")}</th><th>{_t("Сухур до")}</th><th>{_t("Ифтар")}</th><th>{_t("Пост")}</th></tr></thead>
          <tbody>{tb.rows.map((r) => (
            <tr key={r.n} className={`${st.state === 'now' && r.n === st.day ? 'on' : ''}${r.maybe ? ' rmc-maybe' : ''}`}>
              <td>{r.n}{r.maybe ? '*' : ''}</td><td>{dShort(r.utc)}</td><td><b>{r.s}</b></td><td><b>{r.i}</b></td><td className="rmc-len">{`${Math.floor(r.len / 60)}:${String(r.len % 60).padStart(2, '0')}`}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="tiny rmc-note">{_tj("* 30-й день, если в месяце будет 30 дней. Ураза-байрам ожидается {0}.", dm(tb.eid))}</p>
      </div>
      <div className="rmc-act">
        {!calDone && <button type="button" className="ghost-btn" onClick={() => { track('ramadan', 'city_cal'); setCal(true); }}>{_t("В календарь")}</button>}
        <button type="button" className="ghost-btn" onClick={() => { track('ramadan', 'city_print'); window.print(); }}>{_t("Распечатать")}</button>
      </div>
      <ShareBtn ghost label={_tj("Поделиться: {0}", nameOf(c))} spec={spec} />
      {cal && <CalSheet cal="ramadan" sec="ramadan" state={cs} zone={c.tz} title={_tj("Сухур и ифтар {0} в календарь", inOf(c))} onClose={() => setCal(false)} onDone={() => { setCal(false); setCalDone(true); }} />}
      <h2 className="ct-h">{_t("Частые вопросы")}</h2>
      <div className="h-card ct-faq">{faq.map(([q, a]) => <div key={q}><b>{q}</b><p>{a}</p></div>)}</div>
      <div className="rs-card rt-card">
        <span className="rs-tag rt-tag">{_t("бесплатно")}</span>
        <b className="rs-t">{_t("Режим Рамадана")}</b>
        <p className="rs-sub">{_t("Напомню о сухуре и ифтаре, отмечу посты, хатм Корана с близкими.")}</p>
        <a className="pri-btn" href={`${pre()}/ramadan`} onClick={() => track('ramadan', 'city_open')}>{_t("Открыть Рамадан")}</a>
      </div>
      {near.length > 0 && <><h2 className="ct-h">{_t("Рядом")}</h2><div className="ct-chips">{near.map((o) => <a key={o.slug} href={`${pre()}${RM_PATH}/${o.slug}`}>{nameOf(o)}</a>)}</div></>}
      <h2 className="ct-h">{_tj("Ещё про {0}", LANG === 'en' ? c.en : c.ru)}</h2>
      <div className="ct-chips">
        <a href={`${pre()}/prayer/${c.slug}`}>{_tj("Время намаза {0} ›", inOf(c))}</a>
        <a href={`${pre()}/qibla`}>{_t("Кибла")}</a>
        <a href={`${pre()}/mosques`}>{_t("Мечети рядом")}</a>
      </div>
      <a className="link-btn ct-all" href={`${pre()}${RM_PATH}`}>{_tj("Рамадан {0} во всех городах · {1}", RM_YEAR, CITIES.length)}</a>
    </>
  );
}

export function RamadanCitiesBody() {
  const [q, setQ] = useState('');
  useEffect(() => { track('ramadan', 'cities'); }, []);
  const f = q.trim().toLowerCase();
  const hit = (c: City) => !f || c.ru.toLowerCase().includes(f) || c.en.toLowerCase().includes(f);
  return (
    <>
      <h1 className="rmc-h1">{_tj("Рамадан {0}: сухур и ифтар по городам", RM_YEAR)}</h1>
      <input className="ct-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти город")} aria-label={_t("Найти город")} />
      {CITY_GROUPS.map(([g, ru, en]) => {
        const list = CITIES.filter((c) => c.group === g && hit(c));
        if (!list.length) return null;
        return (
          <div key={g}>
            <h2 className="ct-h">{LANG === 'en' ? en : ru}</h2>
            <div className="ct-chips">{list.map((c) => <a key={c.slug} href={`${pre()}${RM_PATH}/${c.slug}`}>{nameOf(c)}</a>)}</div>
          </div>
        );
      })}
      <a className="ghost-btn sv-link" href={`${pre()}/ramadan`}>{_t("Рамадан там, где я ›")}</a>
    </>
  );
}
