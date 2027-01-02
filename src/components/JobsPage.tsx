// «Работа» (mockup approved by Ильгиз 30.12.2026, /mnt/project-files/jobs/): honest vacancies and freelance orders from platforms
// that allow showing them. The form, the pick of the day, one ad with what it says about prayer and hours, freelance, «Свои»
// (the board «Ищут»), an ad of one's own to check, a letter, a CV and a rehearsal. Rules and professions: src/jobsRules.js.
// The same component inside the app («Сервисы») and on /jobs; the answers of the form stay on the phone (src/jobs.ts).
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { ASK_PRAY, CAT, CATS, DOUBT_N, GROUPS, HIDE_N, NEED_N, fitOf, HOMES, LANDS, LANGS, SHOWN, SOON, SRC, catsOf, findCats, judge, landName, sharedAd, type FitLine, type Job } from '../jobsRules';
import { askList, blank, feed, help, here, landsOf, loadAll, mailLinks, mailOf, nextOf, pick, quiet, reach, readJobs, saveJobs, saveJobsPush, scopeOf, subjectOf, suits, talkAt, unfinished, unsure, type Answers, type App, type Check, type Cv, type Fail, type Feed, type Hidden, type How, type JobsMine, type Lett, type Prep, type Say, type Scope, type Town, type Tr } from '../jobs';
import { kmOf } from '../jobsNear';
import { STATE_SITE } from '../jobsFirms';
import { ALL_PLACES, countryOf } from '../places';
import { searchWorld, type Found } from './CityPicker';
import type { Firm } from '../gmaps';
import { isSister } from '../sisters';
import { savedGender } from '../openCircles';
import { cloudMe } from '../cloud';
import { jobChatReady, loadJobChat, openJobChat, takeJobsGo } from '../jobsChat';
import { openJobsCircle } from '../jobsCircle';
import { sentWishes, setJobChat, wishesSent } from '../jobsChatSet';
import { localNick, nickGate } from '../nickPick';
import { Chips, Copy, LaterPaid, Li, Me, Oops, Say2, ago } from './JobBits';
import { AskView, FirmView, FirmsTab, whereText, type FromSite } from './JobFirms';
import { DataView, PdfBtn, SiteView, Sure, adFrom, urlOf, type Ad, type Up } from './JobApply';
import { AgentCard, AgentList, AgentView } from './JobAgent';
import { useAgent } from '../jobAgent';
import { Exchanges } from './JobExchanges';
import { JobTags, L, fmt, isLocal, langName, nameOf, pay, placeOf } from './JobCard';
import { JobShare } from './JobShare';
import { SeekAdd, SeekBoard } from './SeekBoard';
import { useLayer } from '../layer';
import { copyText } from '../sentMark';
import { track } from '../usage';
import { enablePush, onlySet, pushState, pushSupported, syncPush, isIOS, isStandalone } from '../push';

const pre = () => (LANG === 'en' ? '/en' : '');
export const jobsLead = () => _t("Вакансии и фриланс без харама и обмана: от сантехника до дизайнера. Поиск бесплатный.");

/** About how much in euros, for a pay in another money. */
const euros = (j: Job) => { const e = j.sal?.e, l = e?.filter(Boolean) ?? []; return l.length ? _tj("примерно {0} €", l.length > 1 && l[0] !== l[1] ? `${fmt(l[0])}–${fmt(l[1])}` : fmt(l[0])) : ''; };
// ───── the form ─────

type Pick = 'cats' | 'langs' | 'lands' | 'home' | 'city';
const byName = <T extends [string, string]>(l: T[]) => [...l].sort((x, y) => x[1].localeCompare(y[1], LANG === 'en' ? 'en' : 'ru'));

/** A field of the form that opens a list. */
const Field = ({ label, v, ph, open }: { label: string; v: string; ph: string; open: () => void }) => (
  <><div className="tb-lbl">{label}</div><button type="button" className={`jb-field${v ? '' : ' none'}`} aria-haspopup="dialog" aria-label={`${label}: ${v || ph}`} onClick={open}><span>{v || ph}</span><Li k="dn" s={19} /></button></>
);
function Tick({ on, tap, t, r }: { on: boolean; tap: () => void; t: string; r?: string }) {
  return <label className="jb-tick"><input type="checkbox" checked={on} onChange={tap} /><span>{t}</span>{r && <small>{r}</small>}</label>;
}

/** The lists of the form, one over the whole screen: professions by groups, languages with the level, countries. */
function Lists({ k, a, up, tapCat, close }: { k: Pick; a: Answers; up: (p: Partial<Answers>) => void; tapCat: (c: string) => void; close: () => void }) {
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState<string[]>(() => { const g = GROUPS.filter(([x]) => a.cats.some((c) => CAT[c]?.g === x)).map((x) => x[0]); return g.length ? g.slice(0, 1) : ['build']; });
  const [towns, setTowns] = useState<Found[] | null | undefined>(undefined); // undefined: looking; null: no answer
  useEffect(() => {
    if (k !== 'city' || q.trim().length < 2) return undefined;
    setTowns(undefined);
    const ctl = new AbortController(), w = setTimeout(() => { searchWorld(q.trim(), a.cc === 'xx' ? '' : a.cc, ctl.signal).then(setTowns, () => { if (!ctl.signal.aborted) setTowns(null); }); }, 350);
    return () => { clearTimeout(w); ctl.abort(); };
  }, [k, q, a.cc]);
  const box = useRef<HTMLDivElement>(null), end = useRef(close);
  end.current = close;
  useLayer(true, close); // «Back» of the phone closes the list, not the form
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, y = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; box.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { end.current(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const l = [...box.current.querySelectorAll<HTMLElement>('button, input, a[href]')].filter((x) => x.offsetParent), x = document.activeElement;
      if (e.shiftKey ? x === l[0] || x === box.current : x === l[l.length - 1]) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0]?.focus(); }
    };
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = y; was?.focus?.(); };
  }, []);
  const t = q.trim().toLowerCase(), hit = (...n: string[]) => !t || n.some((x) => x.toLowerCase().split(/[\s,(]+/).some((w) => w.startsWith(t)) || x.toLowerCase().startsWith(t));
  const flip = (l: string[], c: string) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]);
  const none = <p className="jb-note">{_t("Такого в списке нет. Попробуй другое слово.")}</p>;
  let title: string, ph: string, n = 0, list: ReactNode;
  if (k === 'cats') {
    title = _t("Что умеешь"); ph = _t("Найти профессию"); n = a.cats.length;
    const found = findCats(t), row = (c: string) => <Tick key={c} on={a.cats.includes(c)} tap={() => tapCat(c)} t={L(CAT[c].n)} />;
    list = t ? (found.length ? <div className="jb-box">{found.map(row)}</div> : none) : GROUPS.map(([g, ru, en]) => {
      const l = CATS.filter((c) => c.g === g), m = l.filter((c) => a.cats.includes(c.id)).length, on = grp.includes(g);
      return (
        <div key={g} className="jb-box jb-grp">
          <button type="button" aria-expanded={on} onClick={() => setGrp(flip(grp, g))}><b>{LANG === 'en' ? en : ru}</b><small>{m ? _tj("{0} · выбрано {1}", l.length, m) : l.length}</small><Li k="dn" s={18} /></button>
          {on && l.map((c) => row(c.id))}
        </div>
      );
    });
  } else if (k === 'langs') {
    title = _t("Языки"); ph = _t("Найти язык"); n = a.langs.length;
    const all = LANGS.filter(([c, ru, en]) => !a.langs.includes(c) && hit(ru, en)).map(([c]) => [c, langName(c)] as [string, string]);
    const LV: [0 | 1 | 2, string][] = [[1, _t("Немного")], [2, _t("Говорю")], [0, _t("Свободно")]];
    list = (
      <>
        {!t && a.langs.length > 0 && <><div className="tb-lbl">{_t("Твои языки")}</div>{a.langs.map((c) => (
          <div key={c} className="jb-box jb-lang"><p><b>{langName(c)}</b><button type="button" className="link-btn" aria-label={_tj("Убрать: {0}", langName(c))} onClick={() => up({ langs: a.langs.filter((x) => x !== c) })}>{_t("Убрать")}</button></p>
            <div role="group" aria-label={langName(c)}>{LV.map(([v, w]) => <button key={v} type="button" aria-pressed={(a.lv[c] ?? 0) === v} onClick={() => { const lv = { ...a.lv }; if (v) lv[c] = v; else delete lv[c]; up({ lv }); }}>{w}</button>)}</div></div>
        ))}<p className="tb-tiny">{_t("Если языка немного, не покажем удалённую работу, где он главный.")}</p></>}
        <div className="tb-lbl">{_t("Все языки")}</div>
        {all.length ? <div className="jb-box">{(t ? all : [...all.slice(0, 6), ...byName(all.slice(6))]).map(([c, w]) => <Tick key={c} on={false} tap={() => { up({ langs: [...a.langs, c] }); setQ(''); }} t={w} />)}</div> : none}
      </>
    );
  } else if (k === 'lands') {
    title = _t("Куда готов переехать"); ph = _t("Найти страну"); n = a.lands.length;
    const now = byName(Object.entries(LANDS).filter(([, x]) => hit(...x)).map(([c, x]) => [c, L(x)])), soon = byName(Object.entries(SOON).filter(([, x]) => hit(...x)).map(([c, x]) => [c, L(x)]));
    list = (
      <>
        {now.length > 0 && <><div className="tb-lbl">{_t("Вакансии есть")}</div><div className="jb-box">{now.map(([c, w]) => <Tick key={c} on={a.lands.includes(c)} tap={() => up({ lands: flip(a.lands, c) })} t={w} r={_t("есть сейчас")} />)}</div></>}
        {soon.length > 0 && <><div className="tb-lbl">{_t("Подключаем")}</div><div className="jb-box">{soon.map(([c, w]) => <p key={c} className="jb-soon"><span>{w}</span><button type="button" className="link-btn" aria-pressed={a.want.includes(c)} aria-label={`${w}: ${_t("Сообщить")}`} onClick={() => { if (!a.want.includes(c)) track('jobs', `want-${c}`); up({ want: flip(a.want, c) }); }}>{a.want.includes(c) ? _t("Сообщим ✓") : _t("Сообщить")}</button></p>)}</div><p className="tb-tiny">{_t("Скажем здесь, в «Работе», когда вакансии этой страны появятся.")}</p></>}
        {!now.length && !soon.length && <p className="jb-note">{_t("В этой стране открытых площадок у нас пока нет. Удалённая работа и фриланс доступны отовсюду.")}</p>}
      </>
    );
  } else if (k === 'city') {
    title = _t("Город"); ph = _t("Найти город или село");
    const l = t.length > 1 ? towns : ALL_PLACES.filter((x) => x.country === a.cc).slice(0, 30).map((x): Found => ({ name: x.name, lat: x.lat, lng: x.lng, cc: a.cc, sub: '' }));
    list = l && l.length ? <div className="jb-box">{l.map((x) => <label key={`${x.name}${x.lat}`} className="jb-tick"><input type="radio" name="jb-city" checked={a.city?.name === x.name && a.city.lat === x.lat} onChange={() => { up({ city: { name: x.name, lat: x.lat, lng: x.lng } }); close(); }} /><span>{x.name}</span>{x.sub && <small>{x.sub.split(', ').slice(-1)[0]}</small>}</label>)}</div>
      : l === undefined ? <p className="tb-tiny" role="status">{_t("Ищу город…")}</p> : l === null ? <p className="jb-note" role="alert">{_t("Поиск города сейчас не отвечает. Попробуй через минуту.")}</p> : t ? <p className="jb-note">{_t("Такого города не нашли. Проверь название.")}</p> : <p className="tb-tiny">{_t("Напиши название города.")}</p>;
  } else {
    title = _t("Где живёшь"); ph = _t("Найти страну");
    const l = HOMES.filter(([, ru, en]) => hit(ru, en));
    list = l.length ? <div className="jb-box">{l.map(([c, ru, en]) => <label key={c} className="jb-tick"><input type="radio" name="jb-home" checked={a.cc === c} onChange={() => { up({ cc: c }); close(); }} /><span>{LANG === 'en' ? en : ru}</span></label>)}</div> : none;
  }
  return createPortal(
    <div className="tb jb jb-full" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
      <div className="jb-top"><button type="button" className="jb-x1" aria-label={_t("Назад")} onClick={close}><Li k="back" s={22} /></button><h2>{title}</h2></div>
      <div className="jb-scroll"><Say2 rows={1} v={q} set={setQ} ph={ph} label={ph} />{list}</div>
      <div className="jb-foot"><button type="button" className="jb-green" onClick={close}>{n ? _tj("Готово · выбрано {0}", n) : _t("Готово")}</button></div>
    </div>, document.body);
}

/** The answers for «Где искать»: work on site in one's own country, there and elsewhere, or only from home. */
function aim(a: Answers, scope: Scope, cc = a.cc): Answers {
  const own = LANDS[cc] ? [cc] : [], far: How[] = a.how.filter((h) => h !== 'near');
  if (scope === 'remote') return { ...a, cc, scope, how: ['remote', 'free'] };
  const how: How[] = ['near', ...(a.scope === 'remote' ? [] : far)];
  return { ...a, cc, scope, how, lands: scope === 'home' ? own : [...new Set([...own, ...a.lands.filter((c) => c !== a.cc || c === cc)])] };
}
function Form({ a0, sister, place, done }: { a0: Answers | null; sister: boolean; place?: Town; done: (a: Answers) => void }) {
  const [a, setA] = useState<Answers>(() => { const x = a0 ?? blank(); return x.how.length ? { ...x, scope: scopeOf(x) } : aim(x, 'home'); });
  const [list, setList] = useState<Pick | null>(null);
  const flip = <T,>(l: T[], k: T) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]);
  // another country: its own ads, and the town starts anew (the town of the app, when it is there)
  const live = (x: Answers, cc: string): Answers => ({ ...aim(x, x.scope ?? 'home', cc), city: x.cc === cc && x.city ? x.city : place && countryOf(place) === cc ? place : undefined });
  const up = (p: Partial<Answers>) => setA((x) => (p.cc ? live(x, p.cc) : { ...x, ...p }));
  // the country by the internet address, once and only if nothing is chosen
  useEffect(() => { if (a.cc) return; fetch('/api/hit?ip=1').then((r) => (r.ok ? r.json() : null)).then((j) => { const c = String(j?.country || '').toLowerCase(); if (HOMES.some((h) => h[0] === c)) setA((x) => (x.cc ? x : live(x, c))); }).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tapCat = (k: string) => setA((x) => ({ ...x, words: '', cats: flip(x.cats, k) }));
  const sc = a.scope ?? 'home', near = sc !== 'remote', far = a.how.includes('remote') || a.how.includes('free');
  const ready = (a.cats.length > 0 || a.words.trim().length > 2) && (sc === 'remote' || (sc === 'home' ? Boolean(a.cc) : a.lands.length > 0));
  const home = HOMES.find((h) => h[0] === a.cc);
  return (
    <>
      <h1 className="tb-h1">{_t("Что ищешь?")}</h1>
      <div className="tb-lbl">{_t("Где искать")}</div>
      <div className="jb-scope" role="radiogroup" aria-label={_t("Где искать")}>{([['home', _t("Только моя страна")], ['move', _t("Моя страна и переезд")], ['remote', _t("Только удалённо")]] as [Scope, string][]).map(([k, t]) => <label key={k} className={sc === k ? 'on' : ''}><input type="radio" name="jb-scope" checked={sc === k} onChange={() => setA((x) => aim(x, k))} /><span>{t}</span></label>)}</div>
      {sc === 'move' && <Field label={_t("Куда готов переехать")} v={a.lands.map((c) => L(landName(c))).join(', ')} ph={_t("Выбери страны")} open={() => setList('lands')} />}
      <Field label={_t("Где живёшь")} v={home ? (LANG === 'en' ? home[2] : home[1]) : ''} ph={_t("Выбери страну")} open={() => setList('home')} />
      {near && a.cc && <Field label={_t("Город")} v={a.city?.name ?? ''} ph={_t("Выбери город")} open={() => setList('city')} />}
      {near && a.city && <><div className="tb-lbl">{_t("Как далеко готов ездить")}</div><Chips label={_t("Как далеко готов ездить")} l={[['10', _tj("{0} км", 10)], ['25', _tj("{0} км", 25)], ['50', _tj("{0} км", 50)], ['0', _t("Вся страна")]]} on={(k) => String(a.km ?? 25) === k} tap={(k) => up({ km: Number(k) })} /></>}
      <Field label={_t("Что умеешь")} v={a.cats.map((c) => L(CAT[c].n)).join(', ') || a.words} ph={_t("Выбери профессии")} open={() => setList('cats')} />
      <Field label={_t("Языки")} v={a.langs.map((c) => (a.lv[c] === 1 ? _tj("{0} (немного)", langName(c)) : langName(c))).join(', ')} ph={_t("Выбери языки")} open={() => setList('langs')} />
      <div className="tb-lbl">{_t("Что важно")}</div>
      <Chips label={_t("Что важно")} l={[['pray', _t("Успевать намаз")], ['juma', _t("Свободна джума")], ['part', _t("Неполный день")], ...(sc === 'move' ? [['visa', _t("Нужна виза")], ['house', _t("Нужно жильё")]] as [string, string][] : []), ...(sister ? [['hijab', _t("Можно в хиджабе")] as [string, string]] : [])]} on={(k) => Boolean(a[k as 'pray'])} tap={(k) => up({ [k]: !a[k as 'pray'] })} />
      {near && <label className="jb-tick jb-also"><input type="checkbox" checked={far} onChange={() => up({ how: far ? ['near'] : ['near', 'remote', 'free'] })} /><span>{_t("Показывать ещё удалённую работу и фриланс")}</span></label>}
      <button type="button" className="tb-gold" disabled={!ready} onClick={() => done(a)}>{near ? _t("Показать работу рядом") : _t("Показать работу")}</button>
      <p className="tb-tiny">{ready ? _t("Ответы остаются на этом телефоне. Входить не нужно.") : sc === 'move' && !a.lands.length ? _t("Выбери страны и хотя бы одну профессию.") : _t("Выбери страну и хотя бы одну профессию.")}</p>
      {list && <Lists k={list} a={a} up={up} tapCat={tapCat} close={() => setList(null)} />}
    </>
  );
}

// ───── letters, the CV, the rehearsal, the check ─────
const adOf = (ad: Ad) => ({ id: ad.id, t: ad.t, c: ad.c, x: ad.x });

function LetterView({ ad, m, up, go, remind }: { ad: Ad; remind?: boolean; m: JobsMine; up: (p: Partial<JobsMine>) => void; go: (v: View) => void }) {
  // back from the CV or from the mail: the letter of this ad is still here
  const [out, setOut] = useState<Lett | Fail | null>(() => { const o = ad.j && !remind && !m.apps.some((x) => x.j.id === ad.id) ? m.letters.find((x) => x.t === ad.t && x.c === ad.c) : undefined; return o ? { note: '', letter: o.text, gloss: o.gl ?? '' } : null; });
  const [busy, setBusy] = useState(false);
  const [own, setOwn] = useState<string | null>(null); // the letter as the person changed it
  const [edit, setEdit] = useState(false);
  const make = async (mood = '') => {
    setBusy(true); track('jobs', 'letter');
    const r = await help('letter', { ad: adOf(ad), me: [m.me, m.cv].filter(Boolean).join('\n'), langs: m.a?.langs, mood: mood || (remind ? 'remind' : ''), prev: mood && out && typeof out === 'object' ? own ?? out.letter : undefined });
    setBusy(false);
    if (typeof r === 'object') { setOut(r); setOwn(null); setEdit(false); up({ letters: [{ t: ad.t, c: ad.c, text: r.letter, gl: r.gloss, at: Date.now() }, ...m.letters.filter((x) => x.t !== ad.t || x.c !== ad.c)].slice(0, 20) }); } else setOut((o) => (o && typeof o === 'object' ? o : r));
  };
  const ok = out && typeof out === 'object' ? out : null, name = (m.name ?? '').trim();
  const signed = (s: string) => (name ? s.replace(/\[name\]/gi, name) : s), text = ok ? signed(own ?? ok.letter) : '', noName = /\[name\]/i.test(own ?? ok?.letter ?? '');
  return (
    <>
      <h1 className="tb-h1">{remind ? _t("Напомнить о себе") : _t("Письмо")}</h1>
      <p className="jb-under">{[ad.t, ad.c].filter(Boolean).join(' · ')}</p>
      {!ok && <><Me m={m} up={up} /><button type="button" className="tb-gold" disabled={busy || m.me.trim().length < 15} onClick={() => make()}>{busy ? _t("Пишу…") : remind ? _t("Написать напоминание") : _t("Написать письмо")}</button></>}
      {typeof out === 'string' && <Oops f={out} />}
      {ok && (
        <>
          {ok.note && <p className="jb-note">{ok.note}</p>}
          {noName && <label className="jb-name">{_t("Имя и фамилия в письме")}<input type="text" autoComplete="name" maxLength={60} value={m.name ?? ''} onChange={(e) => up({ name: e.target.value })} /></label>}
          {edit ? <textarea className="jb-cv" rows={12} value={text} aria-label={_t("Письмо")} lang={ad.l} onChange={(e) => { const v = e.target.value; setOwn(v); up({ letters: m.letters.map((x) => (x.t === ad.t && x.c === ad.c ? { ...x, text: v } : x)) }); }} /> : <div className="tb-card jb-letter" lang={ad.l}>{text}</div>}
          {ok.gloss && <p className="jb-note"><b>{_t("О чём письмо:")}</b> {signed(ok.gloss)}</p>}
          <div className="jb-qr"><button type="button" disabled={busy} onClick={() => make('short')}>{_t("Короче")}</button><button type="button" disabled={busy} onClick={() => make('warm')}>{_t("Теплее")}</button><button type="button" disabled={busy} onClick={() => make('pray')}>{_t("Спросить о намазе")}</button></div>
          {busy && <p className="tb-tiny" role="status">{_t("Пишу…")}</p>}
          <div className="tb-r2"><button type="button" className="tb-wh" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? _t("Готово") : _t("Исправить")}</button><Copy text={text} /></div>
          {ad.j?.ml ? <MailSend j={ad.j} text={text} noName={/\[name\]/i.test(text)} remind={remind} m={m} up={up} go={go} /> : ad.j && <SiteSend j={ad.j} text={text} remind={remind} m={m} up={up} />}
          {!ad.j?.ml && <button type="button" className="tb-wh" onClick={() => go({ v: 'prep', ad })}>{_t("Репетиция")}</button>}
          {!ad.j && <p className="tb-tiny">{remind ? _t("Прочитай и отправь туда же, куда ушёл отклик: на почту работодателя или на сайт вакансии.") : _t("Прочитай перед отправкой. Отправить нужно на сайте вакансии.")}</p>}
        </>
      )}
      <LaterPaid />
    </>
  );
}

/** No mail in the data of the platform: say so, and take the letter to the site of the ad in one tap. */
function SiteSend({ j, text, remind, m, up }: { j: Job; text: string; remind?: boolean; m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  const [done, setDone] = useState<boolean | null>(null);
  const open = () => {
    track('jobs', 'letter-site'); void copyText(text).then(setDone);
    if (!remind && !m.apps.some((x) => x.j.id === j.id)) up({ sent: { ...m.sent, [j.id]: Date.now() }, mailed: (m.mailed ?? []).filter((x) => x !== j.id), saved: m.saved.some((x) => x.id === j.id) ? m.saved : [j, ...m.saved].slice(0, 60) });
  };
  return (
    <>
      {done !== null && m.sent[j.id] && !m.apps.some((x) => x.j.id === j.id) && <Sure j={j} m={m} up={up} />}
      <div className="jb-ver ask"><b>{_t("Отсюда письмо не отправить")}</b><p>{_tj("{0} не даёт почту работодателя в этой вакансии. Скопируем письмо и откроем вакансию у них: там видно, как откликнуться.", SRC[j.s].n)}</p></div>
      <a className="tb-gold" href={urlOf(j)} target="_blank" rel="noopener" onClick={open}>{_t("Скопировать письмо и открыть сайт ↗")}</a>
      {done !== null && <p className="tb-tiny" role="status">{done ? _t("Письмо скопировано. Вставь его на сайте вакансии.") : _t("Скопировать не получилось. Нажми «Скопировать» над этой кнопкой.")}</p>}
    </>
  );
}

/** The letter goes from the person's own mail: we only open it with everything filled in, and never see whether it was sent. */
function MailSend({ j, text, noName, remind, m, up, go }: { j: Job; text: string; noName: boolean; remind?: boolean; m: JobsMine; up: (p: Partial<JobsMine>) => void; go: (v: View) => void }) {
  const [to, setTo] = useState<{ mail: string } | Fail | null>(null);
  const [n, setN] = useState(0);
  const [cv, setCv] = useState(false);
  const [opened, setOpened] = useState(false);
  useEffect(() => { let off = false; setTo(null); void mailOf(j.ml!).then((x) => { if (!off) setTo(x); }); return () => { off = true; }; }, [j.ml, n]);
  const site = <a href={urlOf(j)} target="_blank" rel="noopener">{_t("Открыть объявление ↗")}</a>;
  if (!to) return <p className="tb-tiny" role="status">{_t("Открываю адрес…")}</p>;
  if (typeof to === 'string') return <><Oops f={to} /><button type="button" className="tb-wh" onClick={() => setN(n + 1)}>{_t("Попробовать ещё раз")}</button></>;
  if (!to.mail) return <p className="jb-note">{_t("Адрес для писем больше не открыт. Откликнись на сайте вакансии.")} {site}</p>;
  const su = subjectOf(j.l, j.t, j.g, remind), body = cv && m.cv ? `${text}\n\n---\n\n${m.cv}` : text, k = mailLinks(to.mail, su, body, navigator.userAgent, isIOS());
  const sent = () => {
    track('jobs', remind ? 'mail-remind' : 'mail'); setOpened(true);
    if (k.long) void copyText(body);
    if (!remind && !m.apps.some((x) => x.j.id === j.id)) up({ sent: { ...m.sent, [j.id]: Date.now() }, mailed: [j.id, ...(m.mailed ?? []).filter((x) => x !== j.id)].slice(0, 60), saved: m.saved.some((x) => x.id === j.id) ? m.saved : [j, ...m.saved].slice(0, 60) });
  };
  const web = k.gmail.startsWith('https:') ? { target: '_blank', rel: 'noopener' } : {};
  return (
    <>
      {opened && m.sent[j.id] && !m.apps.some((x) => x.j.id === j.id) && <Sure j={j} m={m} up={up} />}
      <div className="tb-card jb-to"><p><span>{_t("Кому")}</span><b>{to.mail}</b></p><p><span>{_t("Тема письма")}</span><b lang={j.l}>{su}</b></p></div>
      {m.cv ? <label className="jb-tick jb-addcv"><input type="checkbox" checked={cv} onChange={(e) => setCv(e.target.checked)} /><span>{_t("Добавить резюме под письмом")}</span></label> : !remind && <button type="button" className="tb-wh" onClick={() => go({ v: 'cv' })}>{_t("Собрать резюме")}</button>}
      {noName ? <p className="jb-note">{_t("Впиши имя и фамилию выше, и письмо можно отправлять.")}</p> : (
        <>
          <a className="tb-gold" href={k.gmail} {...web} onClick={sent}>{_t("Отправить через Gmail")}</a>
          <a className="tb-wh" href={k.other} onClick={sent}>{_t("Открыть в другой почте")}</a>
        </>
      )}
      {k.long && <p className="jb-note">{_t("Письмо длинное и само в почту не поместится. Мы скопируем текст: вставь его в открывшееся письмо.")}</p>}
      {!remind && m.apps.some((x) => x.j.id === j.id) && <p className="jb-note" role="status">{_t("Отклик отмечен в «Моё». Через 7 дней без ответа предложим напомнить о себе.")}</p>}
      <p className="tb-tiny">{opened && _t("Gmail не открылся? Нажми «Открыть в другой почте».")} {_t("Письмо уйдёт с твоего ящика, и ответ придёт тебе. Файл можно прикрепить в самой почте. Адрес работодатель указал в объявлении для откликов: пиши только об этой работе.")} {site}</p>
    </>
  );
}

const VOICE: Record<string, string> = { sv: 'sv-SE', no: 'nb-NO', fr: 'fr-BE', cs: 'cs-CZ', lt: 'lt-LT', lv: 'lv-LV' };
function PrepView({ ad, m, up }: { ad: Ad; m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  const [out, setOut] = useState<Prep | Fail | null>(null);
  const [busy, setBusy] = useState(false);
  const [i, setI] = useState(0);
  const [ans, setAns] = useState('');
  const [fix, setFix] = useState<Say | Fail | null>(null);
  const voice = VOICE[ad.l ?? ''] ? VOICE[ad.l ?? ''] : /[а-яё]{4}/i.test(ad.x) ? 'ru-RU' : 'en-US';
  const start = async () => { setBusy(true); setOut(await help('prep', { ad: adOf(ad), me: [m.me, m.cv].filter(Boolean).join('\n'), langs: m.a?.langs })); setBusy(false); setI(0); };
  const ok = out && typeof out === 'object' && out.q?.length ? out : null, q = ok?.q[i];
  const send = async () => { if (!q) return; setBusy(true); setFix(await help('say', { ad: adOf(ad), me: m.me, langs: m.a?.langs, q: q.q, a: ans })); setBusy(false); };
  return (
    <>
      <h1 className="tb-h1">{_t("Репетиция")}</h1>
      <p className="jb-under">{[ad.t, ad.c].filter(Boolean).join(' · ')}</p>
      {!ok && <><Me m={m} up={up} /><button type="button" className="tb-gold" disabled={busy} onClick={start}>{busy ? _t("Готовлю вопросы…") : _t("Начать репетицию")}</button>{typeof out === 'string' && <Oops f={out} />}</>}
      {ok && q && (
        <>
          <div className="tb-lbl">{_tj("Вопрос {0} из {1}", i + 1, ok.q.length)}</div>
          <div className="tb-card"><p className="tb-q">{q.q}</p>{q.tr && <small className="tb-r">{q.tr}</small>}</div>
          <p className="jb-note"><b>{_t("Что сказать:")}</b> {q.tip}</p>
          <Say2 rows={4} v={ans} set={setAns} lang={voice} ph={_t("Ответь как на встрече: напиши или скажи")} label={_t("Твой ответ")} />
          <button type="button" className="jb-green" disabled={busy || ans.trim().length < 3} onClick={send}>{busy ? _t("Слушаю внимательно…") : _t("Проверить ответ")}</button>
          {typeof fix === 'string' && <Oops f={fix} />}
          {fix && typeof fix === 'object' && <div className="tb-card jb-list"><p><b>{_t("Хорошо:")}</b> {fix.good}</p><p><b>{_t("Поправь:")}</b> {fix.fix}</p><p><b>{_t("Можно так:")}</b> {fix.better}</p></div>}
          {i + 1 < ok.q.length ? <button type="button" className="tb-wh" onClick={() => { setI(i + 1); setAns(''); setFix(null); }}>{_t("Следующий вопрос")}</button> : <p className="jb-note">{_t("Это был последний вопрос. Пусть Аллах облегчит тебе встречу.")}</p>}
        </>
      )}
      <LaterPaid />
    </>
  );
}

function CvView({ m, up }: { m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState('en');
  const [out, setOut] = useState<Cv | Fail | null>(null);
  const make = async () => { setBusy(true); track('jobs', 'cv'); const r = await help('cv', { me: m.me, langs: m.a?.langs, to }); setBusy(false); setOut(r); if (typeof r === 'object') up({ cv: r.cv }); };
  return (
    <>
      <h1 className="tb-h1">{_t("Резюме")}</h1>
      <Me m={m} up={up} />
      <div className="tb-lbl">{_t("На каком языке")}</div>
      <Chips label={_t("На каком языке")} l={[['en', _t("Английский")], ['ru', _t("Русский")], ['sv', _t("Шведский")], ['fr', _t("Французский")], ['cs', _t("Чешский")], ['lt', _t("Литовский")], ['lv', _t("Латышский")]]} on={(k) => to === k} tap={setTo} />
      <button type="button" className="tb-gold" disabled={busy || m.me.trim().length < 20} onClick={make}>{busy ? _t("Собираю…") : m.cv ? _t("Собрать заново") : _t("Собрать резюме")}</button>
      {typeof out === 'string' && <Oops f={out} />}
      {out && typeof out === 'object' && out.miss.length > 0 && <div className="jb-note"><b>{_t("Допиши о себе, и станет сильнее:")}</b><ul>{out.miss.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {m.cv && <><textarea className="jb-cv" rows={14} value={m.cv} aria-label={_t("Резюме")} onChange={(e) => up({ cv: e.target.value })} /><div className="tb-r2"><PdfBtn m={m} /><Copy text={m.cv} /></div></>}
      <LaterPaid />
    </>
  );
}

function CheckView({ m, up, go, sister, order }: { sister: boolean; /** an order from an exchange, not a vacancy */ order?: boolean; m: JobsMine; up: (p: Partial<JobsMine>) => void; go: (v: View) => void }) {
  const [x, setX] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Check | Fail | null>(null);
  const quick = useMemo(() => (x.trim().length > 30 ? judge(x.slice(0, 200), x) : null), [x]);
  const run = async () => { setBusy(true); track('jobs', 'check'); setOut(await help('check', { ad: { t: '', c: '', x } })); setBusy(false); };
  const ok = out && typeof out === 'object' ? out : null;
  const ad: Ad = { t: ok?.title ?? '', c: '', x };
  const near = () => { const f = ok ? catsOf(`${ok.skill} ${ok.title}`) : []; if (!f.length) { go({ v: 'form' }); return; } up({ a: reach(m.a ?? blank(), { cats: f, words: '', how: f.some((c) => CAT[c].hand) ? ['near', 'remote', 'free'] : ['remote', 'free'] }) }); go({ v: 'main', tab: 'pick' }); };
  const verdict = (k: 'ok' | 'ask' | 'no', t: [string, string, string], why: string) => <div className={`jb-ver ${k}`}><b>{k === 'ok' ? t[0] : k === 'ask' ? t[1] : t[2]}</b><p>{why}</p></div>;
  return (
    <>
      <h1 className="tb-h1">{order ? _t("Проверить заказ") : sister ? _t("Нашла сама?") : _t("Нашёл сам?")}</h1>
      <p className="jb-under">{order ? _t("Скопируй текст заказа на бирже и вставь сюда. Проверим, а потом вместе напишем отклик.") : _t("Вакансия из LinkedIn, Telegram или от знакомого. Вставь её текст, проверим.")}</p>
      <div className="jb-say"><textarea rows={7} maxLength={8000} value={x} placeholder={order ? _t("Вставь сюда текст заказа") : _t("Вставь сюда текст вакансии")} aria-label={order ? _t("Текст заказа") : _t("Текст вакансии")} onChange={(e) => { setX(e.target.value); setOut(null); }} /></div>
      {quick && !ok && (quick.hide || quick.doubt.length > 0) && <div className={`jb-ver ${quick.hide ? 'no' : 'ask'}`}><b>{quick.hide ? _t("Сразу видно") : _t("Есть вопрос")}</b><p>{quick.hide ? _tj("В тексте есть: {0}.", L(HIDE_N[quick.hide])) : quick.doubt.map((d) => L(DOUBT_N[d])).join('. ')}</p></div>}
      {!ok && <button type="button" className="tb-gold" disabled={busy || x.trim().length < 30} onClick={run}>{busy ? _t("Читаю…") : order ? _t("Проверить заказ") : _t("Проверить вакансию")}</button>}
      {typeof out === 'string' && <Oops f={out} />}
      {ok && (
        <>
          <h2 className="tb-h2">{ok.title}</h2>
          {verdict(ok.halal, [_t("В самой работе вопросов не видно"), _t("Есть вопрос"), _t("Похоже, работа с запретным")], ok.halal_why)}
          {verdict(ok.scam, [_t("Обмана не видно"), _t("Проверь перед откликом"), _t("Похоже на обман")], ok.scam_why)}
          {ok.says.length > 0 && <><div className="tb-lbl">{_t("Что сказано об условиях")}</div><div className="tb-card jb-list"><ul>{ok.says.map((s) => <li key={s}>{s}</li>)}</ul></div></>}
          {ok.ask.length > 0 && <><div className="tb-lbl">{_t("О чём спросить")}</div><div className="tb-card jb-list"><ul>{ok.ask.map((s) => <li key={s}>{s}</li>)}</ul></div></>}
          <div className="tb-list">
            <button type="button" className="tb-row" onClick={near}><i className="tb-ri"><Li k="search" /></i><span>{_t("Найти похожие")}</span><em>›</em></button>
            {ok.scam !== 'no' && ok.halal !== 'no' && <><button type="button" className="tb-row" onClick={() => go({ v: 'letter', ad })}><i className="tb-ri"><Li k="pen" /></i><span>{order ? _t("Написать отклик") : _t("Написать письмо")}</span><em>›</em></button>
              <button type="button" className="tb-row" onClick={() => go({ v: 'prep', ad })}><i className="tb-ri"><Li k="mic" /></i><span>{_t("Подготовиться к разговору")}</span><em>›</em></button></>}
          </div>
        </>
      )}
      <div className="jb-ask"><Li k="ask" s={22} /><span><b>{_t("Это подсказка, а не фетва")}</b><small>{_t("Спорное решает тот, кто знает.")}</small></span></div>
      <LaterPaid />
    </>
  );
}

// ───── «Подходишь ли ты»: words, never percents ─────
const fitWord = (x: FitLine, a: Answers): string => {
  const l = x.x ?? '';
  if (x.id === 'cat') return _tj("Твоя профессия: {0}", L(CAT[l].n).toLowerCase());
  if (x.id === 'place') return x.k === 'yes' ? _t("Берут из твоей страны") : _t("Берут ли из твоей страны");
  if (x.id === 'abroad') return x.k === 'yes' ? _t("Берут граждан стран не из ЕС") : _t("Берут ли граждан стран не из ЕС");
  if (x.id === 'house') return x.k === 'yes' ? _t("Дают жильё") : _t("Помогают ли с жильём");
  if (x.id === 'lang') return a.lv[l] === 1 && x.k === 'need' ? _tj("{0}: нужен уверенный", langName(l)) : _tj("Язык: {0}", langName(l).toLowerCase());
  if (x.id === 'lang0') return x.k === 'yes' ? _tj("Язык: {0}", langName(l).toLowerCase()) : _tj("Хватит ли твоих языков. {0} в объявлении не упомянут", langName(l));
  if (x.id === 'paper') return NEED_N[l] ? L(NEED_N[l]) : l;
  if (x.id === 'part') return x.k === 'yes' ? _t("Неполный день") : x.k === 'need' ? _t("Полный день, а тебе нужен неполный") : _t("Бывает ли неполный день");
  if (x.id === 'flex') return _t("Гибкий график, намаз легче уместить");
  if (x.id === 'pray') return x.k === 'yes' ? _t("Есть время или место для намаза") : _t("Можно ли отойти на намаз");
  if (x.id === 'juma') return _t("Свободна ли пятница днём");
  return x.k === 'yes' ? _t("Можно в хиджабе") : _t("Можно ли в хиджабе");
};
function FitBox({ j, m, up }: { j: Job; m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  if (!m.a) return null;
  const l = fitOf(j, m.a, m.have), yes = l.filter((x) => x.k === 'yes').length;
  const W = { yes: _t("Да"), ask: _t("Спроси"), need: _t("Нужно") }, C = { yes: '', ask: 'wk', need: 'no' };
  return (
    <>
      <div className="tb-lbl jb-fitl">{_t("Подходишь ли ты")}<span>{_tj("{0} из {1}", yes, l.length)}</span></div>
      <div className="tb-card jb-ck jb-fit">
        {l.map((x) => (
          <p key={x.id + (x.x ?? '')}><span className={`jb-gd ${C[x.k]}`}>{W[x.k]}</span><span>{fitWord(x, m.a!)}</span>
            {x.id === 'paper' && <button type="button" className="jb-mini" aria-pressed={x.k === 'yes'} onClick={() => up({ have: x.k === 'yes' ? m.have.filter((h) => h !== x.x) : [...m.have, x.x!] })}>{x.k === 'yes' ? _t("Убрать") : _t("У меня есть")}</button>}</p>
        ))}
      </div>
      <p className="tb-tiny">{SRC[j.s].thin ? _t("Здесь площадка даёт только название и несколько фактов. Остальное прочитай у неё на сайте.") : _t("Это по словам объявления и твоей анкеты. Остальное решит разговор с работодателем.")}</p>
    </>
  );
}
/** What a person from outside the EU does, by country. Checked 01.01.2027: ipc.gov.cz and mzv.gov.cz, the EU Immigration Portal and emploi.wallonie.be, nva.gov.lv and pmlp.gov.lv, migrationsverket.se. */
const EUP = 'https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/';
const VISA: Record<string, () => { s: string[]; no?: string; u: [string, string] }> = {
  cz: () => ({ s: [_t("Договорись с работодателем и получи договор или обещание договора. Спроси номер вакансии в чешском реестре: без него заявление не примут."), _t("Запишись в посольство Чехии там, где живёшь, и подай заявление на карту сотрудника (Employee Card)."), _t("Решение обычно занимает до 60 дней, в сложных случаях до 90. Потом посольство даёт визу, чтобы приехать за картой.")],
    no: _t("От граждан России и Беларуси чешские посольства такие заявления почти не принимают. Сначала спроси в посольстве."), u: ['ipc.gov.cz', 'https://ipc.gov.cz/en/visa-and-residence-permit-types/third-country-nationals/long-term-residence-permits/employee-card/'] }),
  be: () => ({ s: [_t("Договорись с работодателем. Разрешение привязано к нему и к этой работе."), _t("Заявление на единое разрешение (single permit) подаёт работодатель, а не ты."), _t("В Валлонии ответ обычно приходит примерно через месяц, иногда дольше. Потом посольство Бельгии даёт визу.")], u: [_t("портал ЕС о работе в Бельгии"), `${EUP}employed-worker-belgium_en`] }),
  lv: () => ({ s: [_t("Договорись с работодателем. Сначала он держит вакансию открытой для местных не меньше 10 рабочих дней."), _t("Потом работодатель оформляет на тебя приглашение в латвийском управлении миграции (PMLP)."), _t("С приглашением ты подаёшь документы на визу и вид на жительство.")],
    no: _t("Гражданам России Латвия рабочие визы сейчас не даёт, гражданам Беларуси нужны дополнительные документы."), u: ['nva.gov.lv', 'https://www.nva.gov.lv/en/employment-third-country-nationals-latvia'] }),
  se: () => ({ s: [_t("Получи от работодателя письменное предложение работы."), _t("Зарплата должна быть не ниже 90% средней по стране. В июне 2026 это было 34 470 крон в месяц до налога, для простой работы это много."), _t("Заявление начинает работодатель на сайте миграционной службы, ты дополняешь его своими документами и ждёшь решения.")], u: ['migrationsverket.se', 'https://www.migrationsverket.se/en/employers/you-want-to-employ/employing-someone-from-outside-the-eu-eea.html'] }),
};
function VisaBox({ land, open }: { land: string; open: boolean }) {
  const v = VISA[land]?.();
  if (!v) return null;
  return (
    <details className="jb-visa" open={open}>
      <summary><Li k="globe" s={22} /><span><b>{_t("Виза: что делать по шагам")}</b><small>{_tj("Если у тебя нет гражданства ЕС. {0}", L(landName(land)))}</small></span></summary>
      <ol>{v.s.map((x) => <li key={x}>{x}</li>)}</ol>
      {v.no && <p><b>{_t("Важно:")}</b> {v.no}</p>}
      <p><b>{_t("Деньги вперёд за визу и место не плати.")}</b> {_t("Правила меняются, проверь перед подачей:")} <a href={v.u[1]} target="_blank" rel="noopener">{v.u[0]}</a>.</p>
    </details>
  );
}

// ───── one ad ─────
function AdView({ j, m, up, go, sister }: { j: Job; m: JobsMine; up: (p: Partial<JobsMine>) => void; go: (v: View) => void; sister: boolean }) {
  const [tr, setTr] = useState<Tr | Fail | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, orig] = nameOf(j, m.a?.cats), p = pay(j), far = Boolean(SRC[j.s].thin) || !j.x;
  const ad = adFrom(j);
  const not: [string, string] = far ? ['wk', _t("На сайте")] : ['wk', _t("Не сказано")];
  const line = (yes: boolean | undefined, t: string) => <p><span className={`jb-gd ${yes ? '' : not[0]}`}>{yes ? _t("Да") : not[1]}</span><span>{t}</span></p>;
  const tl = async () => { setBusy(true); setTr(await help('tr', { ad: adOf(ad) })); setBusy(false); };
  const phrase = ASK_PRAY[j.l] ?? ASK_PRAY.en, mine = ASK_PRAY[LANG === 'en' ? 'en' : 'ru'];
  const bySite = () => { track('jobs', 'apply'); up({ sent: { ...m.sent, [j.id]: Date.now() }, mailed: (m.mailed ?? []).filter((x) => x !== j.id), saved: m.saved.some((x) => x.id === j.id) ? m.saved : [j, ...m.saved].slice(0, 60) }); };
  const sent = m.sent[j.id], app = m.apps.find((x) => x.j.id === j.id), local = isLocal(j), home = m.a?.cc === SRC[j.s].where;
  return (
    <>
      <h1 className="tb-h1">{name}</h1>
      <p className="jb-under">{orig && <><i lang={j.l}>{orig}</i><br /></>}{[j.c, placeOf(j)].filter(Boolean).join(' · ')}{p && <b>{p}</b>}{euros(j)}</p>
      <JobShare j={j} cls="jcx-sh jb-share" />
      <div className="tb-card jb-ck">
        <p><span className={`jb-gd ${far || j.d.length ? 'wk' : ''}`}>{far ? _t("На сайте") : j.d.length ? _t("Спроси") : _t("Проверено")}</span><span>{far ? _t("Площадка даёт только название. Прочитай на сайте, чем занимается компания") : j.d.length ? j.d.map((d) => L(DOUBT_N[d])).join('. ') : _t("Алкоголя, азартных игр, процентов и признаков обмана в тексте не нашли")}</span></p>
        {!m.a && j.f.abroad && line(true, _t("Берут граждан стран не из ЕС"))}
        {m.a && j.f.abroad && !(m.a.visa && local) && line(true, _t("Берут граждан стран не из ЕС"))}
        {j.f.house && !m.a?.house && line(true, _t("Дают жильё"))}
        {!m.a && (j.lg ?? []).map((l) => <p key={l}><span className={`jb-gd ${m.a?.langs.includes(l) && m.a.lv[l] !== 1 ? '' : 'wk'}`}>{m.a?.langs.includes(l) && m.a.lv[l] !== 1 ? _t("Да") : _t("Нужно")}</span><span>{_tj("Язык: {0}", langName(l).toLowerCase())}</span></p>)}
        {!m.a?.pray && j.f.flex && line(true, _t("Гибкий график"))}
        {!m.a?.pray && line(j.f.pray, _t("Можно ли отойти на намаз"))}
        {sister && !m.a?.hijab && line(j.f.hijab, _t("Можно ли в хиджабе"))}
      </div>
      <FitBox j={j} m={m} up={up} />
      {!j.f.pray && <div className="jb-ask"><Li k="ask" s={22} /><span><b>{_t("Как спросить о намазе")}</b><small lang={j.l}>«{phrase}»</small>{phrase !== mine && <small>{mine}</small>}</span><Copy text={phrase} cls="jb-mini" /></div>}
      {j.x && !(tr && typeof tr === 'object') && <><div className="tb-lbl">{_t("Начало объявления")}</div><div className="tb-card jb-x" lang={j.l}>{j.x}</div></>}
      {tr && typeof tr === 'object' && <div className="tb-card jb-list"><b>{tr.title}</b><p>{tr.what}</p>{tr.need.length > 0 && <><b>{_t("Нужно")}</b><ul>{tr.need.map((x) => <li key={x}>{x}</li>)}</ul></>}{tr.give.length > 0 && <><b>{_t("Предлагают")}</b><ul>{tr.give.map((x) => <li key={x}>{x}</li>)}</ul></>}{tr.how && <p>{tr.how}</p>}</div>}
      {typeof tr === 'string' && <Oops f={tr} />}
      {(LANG !== 'en' || j.l !== 'en') && !(tr && typeof tr === 'object') && <button type="button" className="tb-wh" disabled={busy} onClick={tl}>{busy ? _t("Читаю…") : _t("Перевести и объяснить")}</button>}
      {local && !home && <VisaBox land={SRC[j.s].where} open={Boolean(m.a?.visa)} />}
      {j.ml || j.m ? (
        <>
          <div className="jb-ver"><b>{_t("Работодатель принимает отклики по почте")}</b><p>{_t("Напишем письмо вместе, а отправишь его со своего ящика. Адрес подставим сами.")}</p></div>
          <button type="button" className="tb-gold" onClick={() => go({ v: 'letter', ad })}>{_t("Откликнуться письмом")}</button>
          <div className="tb-r2"><button type="button" className="tb-wh" onClick={() => go({ v: 'prep', ad })}>{_t("Подготовиться")}</button><a className="tb-wh" href={urlOf(j)} target="_blank" rel="noopener" onClick={bySite}>{_t("На сайте ↗")}</a></div>
        </>
      ) : (
        <>
          <button type="button" className="tb-gold" onClick={() => go({ v: 'site', j })}>{m.later?.includes(j.id) || m.ans?.[j.id] ? _t("Продолжить отклик") : _t("Откликнуться на сайте")}</button>
          <button type="button" className="tb-wh" onClick={() => go({ v: 'prep', ad })}>{_t("Подготовиться")}</button>
          <p className="tb-tiny">{_t("Почту работодателя здесь не дают. Ответы для их формы подготовим тут, а отправишь ты их на сайте.")}</p>
        </>
      )}
      {app ? <p className="jb-note">{_tj("Отклик отправлен: {0}. Ответ отметь в «Моё».", ago(app.at / 1000))}</p> : sent && <Sure j={j} m={m} up={up} />}
      <p className="tb-tiny">{_t("Источник:")} <a href={urlOf(j)} target="_blank" rel="noopener">{SRC[j.s].n}</a>. {j.ml ? _t("Полный текст у них.") : _t("Полный текст и отклик у них.")} {j.at > 0 && _tj(SRC[j.s].upd ? "Обновлено: {0}." : "Опубликовано: {0}.", ago(j.at))} {j.ex > 0 && _tj("Открыто до {0}.", new Date(j.ex * 1000).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }))}</p>
      <button type="button" className="link-btn jb-more" onClick={() => { up({ gone: [j.id, ...m.gone].slice(0, 300), saved: m.saved.filter((x) => x.id !== j.id) }); go({ v: 'back' }); }}>{_t("Больше не показывать")}</button>
    </>
  );
}

// ───── «Мои отклики» ─────
const two = (x: number) => String(x).padStart(2, '0');
const whenText = (ms: number) => new Date(ms).toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
function AppCard({ x, m, up, go, similar }: { x: App; m: JobsMine; up: Up; go: (v: View) => void; similar: (j: Job) => void }) {
  const [ask, setAsk] = useState(false);
  const d = new Date(x.when ?? Date.now() + 864e5), [day, setDay] = useState(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`), [time, setTime] = useState(x.when ? `${two(d.getHours())}:${two(d.getMinutes())}` : '10:00');
  const set = (p: Partial<App>) => up({ apps: m.apps.map((y) => (y.j.id === x.j.id ? { ...y, ...p } : y)) });
  const ad = adFrom(x.j), over = x.st === 'talk' && Boolean(x.when) && x.when! < Date.now();
  const at = new Date(`${day}T${time}`).getTime();
  return (
    <div className="tb-card jb-app">
      <button type="button" className="jb-open" onClick={() => (x.j.s === 'site' ? void window.open(x.j.u, '_blank', 'noopener') : go({ v: 'ad', j: x.j }))}><b>{nameOf(x.j, m.a?.cats)[0]}</b><small>{[x.j.c, placeOf(x.j)].filter(Boolean).join(' · ')}</small>
        <small>{x.st === 'talk' && x.when ? <strong>{whenText(x.when)}</strong> : x.m ? _tj("Отклик письмом: {0}", ago(x.at / 1000)) : _tj("Отклик: {0}", ago(x.at / 1000))}</small></button>
      {ask ? (
        <div className="jb-when"><label>{_t("Дата")}<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label><label>{_t("Время")}<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <button type="button" className="jb-green" disabled={!(at > Date.now())} onClick={() => { track('jobs', 'talk'); set({ st: 'talk', when: at }); setAsk(false); }}>{_t("Сохранить")}</button><button type="button" className="link-btn" onClick={() => setAsk(false)}>{_t("Отмена")}</button></div>
      ) : (
        <div className="jb-qr">
          {x.st === 'wait' && <><button type="button" onClick={() => setAsk(true)}>{_t("Зовут на разговор")}</button><button type="button" onClick={() => set({ st: 'no' })}>{_t("Отказ")}</button></>}
          {x.st === 'talk' && !over && <><button type="button" onClick={() => go({ v: 'prep', ad })}>{_t("Подготовиться")}</button><button type="button" onClick={() => setAsk(true)}>{_t("Другое время")}</button></>}
          {over && <><button type="button" onClick={() => set({ st: 'yes' })}>{_t("Берут на работу")}</button><button type="button" onClick={() => set({ st: 'wait', at: Date.now(), when: undefined, r: undefined })}>{_t("Жду решения")}</button><button type="button" onClick={() => set({ st: 'no' })}>{_t("Отказ")}</button></>}
          {x.st === 'no' && <button type="button" onClick={() => similar(x.j)}>{_t("Найти похожие")}</button>}
          {(x.st === 'no' || x.st === 'yes') && <button type="button" onClick={() => up({ apps: m.apps.filter((y) => y.j.id !== x.j.id), sent: Object.fromEntries(Object.entries(m.sent).filter(([k]) => k !== x.j.id)) })}>{_t("Убрать")}</button>}
        </div>
      )}
    </div>
  );
}
function Apps({ m, up, go, similar, note }: { m: JobsMine; up: Up; go: (v: View) => void; similar: (j: Job) => void; note: ReactNode }) {
  const q = quiet(m), un = unsure(m), late = unfinished(m);
  const done = (x: App) => up({ apps: m.apps.map((y) => (y.j.id === x.j.id ? { ...y, r: 1 as const } : y)) });
  const G: [App['st'], string][] = [['talk', _t("Зовут на разговор")], ['yes', _t("Альхамдулиллях, берут")], ['wait', _t("Жду ответа")], ['no', _t("Не сложилось")]];
  return (
    <>
      {q && <div className="jb-ask jb-week"><Li k="ask" s={22} /><span><b>{_t("Прошло 7 дней, ответа нет")}</b><small>{_tj("«{0}». Напомнить о себе?", [nameOf(q.j, m.a?.cats)[0], placeOf(q.j)].filter(Boolean).join(', '))}</small></span><div className="jb-qr"><button type="button" onClick={() => { done(q); go({ v: 'letter', ad: adFrom(q.j), remind: true }); }}>{_t("Написать")}</button><button type="button" onClick={() => done(q)}>{_t("Не нужно")}</button></div></div>}
      {un.map((j) => <Sure key={j.id} j={j} m={m} up={up} name={[nameOf(j, m.a?.cats)[0], placeOf(j)].filter(Boolean).join(' · ')} />)}
      {late.length > 0 && <><div className="tb-lbl">{_t("Не закончено")}</div>{late.map((j) => (
        <div key={j.id} className="tb-card jb-app"><button type="button" className="jb-open" onClick={() => go({ v: 'ad', j })}><b>{nameOf(j, m.a?.cats)[0]}</b><small>{[j.c, placeOf(j)].filter(Boolean).join(' · ')}</small>{m.ans?.[j.id] && <small>{_t("Ответы готовы")}</small>}</button>
          <div className="jb-qr"><button type="button" onClick={() => go(here(j) ? { v: 'ad', j } : { v: 'site', j })}>{_t("Продолжить")}</button><button type="button" onClick={() => up({ later: (m.later ?? []).filter((x) => x !== j.id) })}>{_t("Убрать")}</button></div></div>
      ))}</>}
      {G.map(([k, t]) => { const l = m.apps.filter((x) => x.st === k).sort((x, y) => (k === 'talk' ? (x.when ?? 0) - (y.when ?? 0) : y.at - x.at)); return l.length > 0 && <div key={k}><div className="tb-lbl">{t}</div>{l.map((x) => <AppCard key={x.j.id} x={x} m={m} up={up} go={go} similar={similar} />)}{k === 'talk' && note}</div>; })}
      {!m.apps.length && !un.length && !late.length && <p className="jb-note">{_t("Здесь будут твои отклики. Открой вакансию, нажми «Откликнуться письмом» или «Откликнуться на сайте», а потом отметь, что отклик отправлен.")}</p>}
    </>
  );
}

// ───── the morning message ─────
type Upd = (fn: (s: AppState) => AppState) => void;
/** Turns the notifications of this phone on if they are off; '' or why not. */
async function pushOn(state: AppState, update: Upd): Promise<string> {
  const r = state.settings.reminders, next = onlySet(r);
  try { if (r?.on && (await pushState()) === 'on') { await syncPush(state.settings, r); return ''; } const e = await enablePush(state.settings, next); if (e) return e; } catch { return 'fail'; }
  if (!r?.on) update((s) => ({ ...s, settings: { ...s.settings, reminders: next } }));
  return '';
}
const pushFail = (e: string) => (!e ? '' : e === 'denied' ? _t("Телефон запретил уведомления. Разреши их в настройках телефона для Living Muslim.") : e === 'ios-install' ? _t("На iPhone сначала добавь приложение на экран «Домой».") : e === 'fail' ? _t("Не получилось связаться. Попробуй ещё раз чуть позже.") : _t("Этот браузер не умеет присылать уведомления."));
/** «Присылать новые утром»: into the chat «Работа» in «Круг → Чаты» (a nick is needed), and a notification too where the phone lets us.
 *  Where the server has no such chat yet, only the notification. */
function Morning({ m, up, state, update, picks }: { m: JobsMine; up: Up; state?: AppState; update?: Upd; picks: Job[] }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ready, setReady] = useState(false);
  useEffect(() => { void jobChatReady().then(setReady); }, []);
  const on = m.morning && (Boolean(m.chat) || Boolean(state?.settings.reminders?.on));
  if (!m.a?.cats.length) return null;
  const start = async () => {
    if (!state || !update) return;
    setBusy(true); setErr('');
    saveJobsPush({ ...m, morning: true, chat: ready });
    const push = pushOn(state, update); // asked in the tap itself, and not waited for: the chat works without it
    const chat = ready && (await setJobChat(true, { ...m, morning: true }, picks));
    const e = chat ? '' : ready ? 'fail' : await push;
    setBusy(false); setErr(pushFail(e));
    if (e) saveJobsPush(m); else { track('jobs', chat ? 'morning-chat' : 'morning'); up({ morning: true, chat }); }
  };
  const flip = async () => {
    if (!state || !update) return;
    if (!on) { if (!ready || nickGate('job', '', () => void start())) void start(); return; }
    if (m.chat) { setBusy(true); const ok = await setJobChat(false, m); setBusy(false); setErr(ok ? '' : pushFail('fail')); if (!ok) return; }
    up({ morning: false, chat: false });
  };
  const can = state && update && (ready || pushSupported() || (isIOS() && !isStandalone()));
  return (
    <div className="tb-card jb-morn">
      <div><b>{_t("Присылать новые утром")}</b><small>{ready && (m.chat || !on) ? (on ? _t("В 8:30 придёт сообщение в «Круг → Чаты», от «Работы». Только если есть свежие.") : _t("Сообщение в «Круг → Чаты» в 8:30, если появились вакансии под твою анкету.")) : on ? _t("В 8:30, не чаще раза в день и только если есть свежие.") : _t("Одно сообщение в 8:30, если появились вакансии под твою анкету.")}</small></div>
      {can ? <button type="button" role="switch" className="jb-sw" aria-checked={on} aria-label={_t("Присылать новые утром")} disabled={busy} onClick={flip}><i /></button> : !state && <a className="jb-mini" href="/app/?go=jobs">{_t("В приложении")}</a>}
      {on && m.chat && <button type="button" className="jb-green" onClick={openJobChat}>{_t("Открыть чат «Работа»")}</button>}
      <p className="tb-tiny">{err || (on ? _t("Сервер знает только профессии, страны, языки и отметку о визе. Выключишь, и он это забудет.") : _t("Для этого сервер узнает профессии, страны, языки и отметку о визе. Письма, резюме и отклики остаются на телефоне."))}</p>
    </div>
  );
}

/** Under the interviews: will the reminder come? */
function TalkNote({ m, state, update }: { m: JobsMine; state?: AppState; update?: Upd }) {
  const [err, setErr] = useState('');
  const t = m.apps.some((x) => x.st === 'talk' && x.when && talkAt(x.when));
  if (!t || !state || !update) return null;
  if (state.settings.reminders?.on) return <p className="tb-tiny">{_t("Напомним накануне в 18:00. Для этого сервер узнает время, профессию и город разговора.")}</p>;
  return <div className="jb-note"><p>{err || _t("Напомнить накануне вечером? Сервер узнает только время, профессию и город разговора.")}</p><button type="button" className="jb-green" onClick={() => void pushOn(state, update).then((e) => setErr(pushFail(e)))}>{_t("Включить напоминание")}</button></div>;
}

type Tab = 'pick' | 'free' | 'own' | 'mine';
export type View = { v: 'check'; order?: boolean } | { v: 'form' | 'cv' | 'back' | 'agent' | 'data' } | { v: 'site'; j: Job } | { v: 'main'; tab: Tab } | { v: 'ad'; j: Job } | { v: 'letter' | 'prep'; ad: Ad; remind?: boolean } | { v: 'hid'; l: Hidden[] } | { v: 'firm' | 'ask'; f: Firm & { km: number }; x?: FromSite };

/** A country whose ads we do not have yet: be told later, and three ways for today. */
function Bare({ a, up, own, firms }: { a: Answers; up: Up; own: () => void; firms: () => void }) {
  const h = HOMES.find((x) => x[0] === a.cc), name = h ? (LANG === 'en' ? h[2] : h[1]) : '', on = a.want.includes(a.cc), site = STATE_SITE[a.cc], far = a.how.includes('remote');
  return (
    <>
      <div className="jb-ask jb-plain jb-bare"><span><b>{_tj("{0}: вакансий пока нет", name)}</b><small>{a.cc === 'uz' ? _t("Хотим подключить государственную базу Oson Ish. Скажем здесь, когда вакансии появятся.") : _t("Ищем площадку, которая разрешит их показывать. Скажем здесь, когда вакансии появятся.")}</small></span>
        {a.cc !== 'xx' && <button type="button" className="jb-mini" aria-pressed={on} onClick={() => { if (!on) track('jobs', `want-${a.cc}`); up({ a: { ...a, want: on ? a.want.filter((c) => c !== a.cc) : [...a.want, a.cc] } }); }}>{on ? _t("Сообщим ✓") : _t("Сообщить мне")}</button>}</div>
      <div className="tb-lbl">{_t("Что можно сделать сегодня")}</div>
      <div className="jb-ver"><b>{_t("Компании рядом")}</b><p>{_t("Мастерские и фирмы твоего города на карте. Поможем написать и позвонить.")}</p><button type="button" className="jb-green" onClick={firms}>{_t("Открыть карту")}</button></div>
      <div className="tb-card jb-list"><b>{_t("Свои")}</b><p>{_t("Братья и сёстры ищут работников и мастеров. Можно написать о себе.")}</p><button type="button" className="tb-wh" onClick={own}>{_t("Посмотреть «Свои»")}</button></div>
      {!far && <div className="tb-card jb-list"><b>{_t("Удалённая работа")}</b><p>{_t("Вакансии, куда берут из твоей страны. Почти все на английском.")}</p><button type="button" className="tb-wh" onClick={() => up({ a: { ...a, how: [...new Set<How>([...a.how, 'remote', 'free'])] } })}>{_t("Показать")}</button></div>}
      {site && <p className="tb-tiny">{_t("Поискать самому на государственном сайте:")} <a href={site[1]} target="_blank" rel="noopener">{site[0]} ↗</a></p>}
    </>
  );
}

/** From the landing: /jobs/app?v=check opens the check of a pasted ad, ?cat=plumber (&move=1) the form with this profession. */
function asked(a: Answers | null): { check?: true; a0?: Answers } {
  if (!/\/jobs\/app\/?$/.test(location.pathname)) return {};
  const q = new URLSearchParams(location.search), c = q.get('cat') ?? '';
  if (q.get('v') === 'check') return { check: true };
  if (!CATS.some((x) => x.id === c)) return {};
  const x = a ?? blank(), way: How = CAT[c].hand ? 'near' : 'remote';
  return { a0: reach(x, { cats: [c], words: '', how: x.how.includes(way) ? x.how : [...x.how, way], lands: x.lands.length || !CAT[c].hand ? x.lands : Object.keys(LANDS) }) };
}

/** «Похожие вакансии» of a closed ad: the form with its profession and place added. */
function likeOf(j: Job, a0?: Answers): Answers {
  const a = a0 ?? blank(), c = j.cat.find((x) => CAT[x]), way: How = isLocal(j) ? 'near' : 'remote', land = SRC[j.s].where;
  return reach(a, { cats: [...new Set([...(c ? [c] : []), ...a.cats])], how: a.how.includes(way) ? a.how : [...a.how, way], lands: way === 'near' && !a.lands.includes(land) ? [...a.lands, land] : a.lands });
}

const N0 = { pick: 8, free: 8, pick2: 8, free2: 8 };
export function JobsApp({ back, onExit, state, update }: { back?: string; onExit?: () => void; state?: AppState; update?: (fn: (s: AppState) => AppState) => void }) {
  const [chatGo] = useState(takeJobsGo); // opened from the chat «Работа» or from a digest of «Работа по миру»: «Назад» goes there
  const [m, setM] = useState<JobsMine>(() => { const x = readJobs(); return chatGo?.v === 'like' ? { ...x, a: x.a ? { ...x.a, ...likeOf(chatGo.j, x.a) } : likeOf(chatGo.j) } : x; });
  const [from] = useState(() => asked(m.a));
  const home = () => { if (chatGo && 'post' in chatGo) openJobsCircle(chatGo.post); else if (chatGo) openJobChat(); else onExit?.(); };
  const [st, setSt] = useState<View[]>(() => chatGo?.v === 'like' ? [{ v: 'main', tab: 'pick' }] : chatGo && (m.a || chatGo.v === 'ad') ? [chatGo.v === 'main' ? { v: 'main', tab: 'pick' } : chatGo] : [m.a && !from.a0 ? { v: 'main', tab: 'pick' } : { v: 'form' }, ...(from.check ? [{ v: 'check' as const }] : [])]);
  const [f, setF] = useState<Feed | null | undefined>(undefined);
  const [n, setN] = useState(N0);
  const [again, setAgain] = useState(0);
  const [fl, setFl] = useState<string[]>([]);
  const [svc, setSvc] = useState(false);
  const [side, setSide] = useState<'ads' | 'firms'>('ads'); // «Вакансии» or «Компании рядом»
  const [firmKind, setFirmKind] = useState('');
  const cur = st[st.length - 1];
  const ys = useRef<number[]>([]);
  const top = useRef<HTMLDivElement>(null);
  // a vacancy of a digest keeps only the mark that its employer takes letters: the sealed address comes now
  // a friend's link to one vacancy: it is looked for in our lists and opens by itself
  const [link] = useState(() => (onExit ? null : sharedAd((k) => new URLSearchParams(location.search).get(k))));
  const [found, setFound] = useState<'wait' | 'gone' | 'net' | ''>(link ? 'wait' : '');
  const seek = () => {
    if (!link) return;
    setFound('wait');
    void Promise.all(link.q.map(feed)).then((l) => {
      const j = l.flatMap((x) => x?.rows ?? []).find((x) => x.id === link.id);
      if (j) { track('jobs', 'shared_ad'); setFound(''); setSt((v) => [...v, { v: 'ad', j }]); } else setFound(l[0] ? 'gone' : 'net');
    });
  };
  useEffect(seek, []); // eslint-disable-line react-hooks/exhaustive-deps
  const late = cur.v === 'ad' ? cur.j : undefined, lateId = late?.m && !late.ml ? late.id : '';
  useEffect(() => {
    if (!lateId) return undefined;
    let on = true;
    void fetch(`/api/hit?svc=jobs&set=one&ids=${encodeURIComponent(lateId)}`).then((r) => (r.ok ? (r.json() as Promise<{ ml?: string }>) : null)).catch(() => null).then((x) => {
      if (!on || !x) return;
      const put = (j: Job): Job => { const { m: _, ...y } = j; return x.ml ? { ...y, ml: x.ml } : y; };
      setSt((l) => l.map((v) => (v.v === 'ad' && v.j.id === lateId ? { ...v, j: put(v.j) } : v.v === 'letter' && v.ad.j?.id === lateId ? { ...v, ad: { ...v.ad, j: put(v.ad.j) } } : v)));
    });
    return () => { on = false; };
  }, [lateId]);
  const seen = useRef(m.last);
  const sister = state ? isSister(state) : savedGender() === 'f';
  const up = (p: Partial<JobsMine>) => setM((x) => { const y = { ...x, ...p }; saveJobs(y); return y; });
  useEffect(() => { track('jobs', 'home'); up({ last: Math.floor(Date.now() / 1000) }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [seg, setSeg] = useState<'apps' | 'saved' | 'cv'>('apps');
  // the wishes and the interviews for the messages: to the server only when something changed and the notifications are on
  useEffect(() => { const r = state?.settings.reminders; if (saveJobsPush(m) && state && r?.on) void syncPush(state.settings, r); }, [m.a, m.morning, m.chat, m.apps]); // eslint-disable-line react-hooks/exhaustive-deps
  const similar = (j: Job) => { if (!m.a) { up({ a: likeOf(j) }); go({ v: 'main', tab: 'pick' }); return; } const cats = j.cat.filter((c) => CAT[c]); if (m.a && cats.length && !cats.some((c) => m.a!.cats.includes(c))) up({ a: { ...m.a, cats: [...cats, ...m.a.cats] } }); go({ v: 'main', tab: 'pick' }); };
  const key = m.a ? askList(m.a).join('|') : '';
  useEffect(() => {
    if (!m.a) return undefined;
    let off = false;
    setF(undefined);
    void loadAll(m.a).then((x) => { if (!off) setF(x); });
    return () => { off = true; };
  }, [key, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = () => { if (onExit) window.scrollTo(0, 0); else top.current?.scrollIntoView({ block: 'start' }); };
  const pop = () => { if (st.length < 2) { home(); return; } const y = ys.current.pop() ?? 0; setSt((l) => l.slice(0, -1)); setTimeout(() => window.scrollTo(0, y), 0); };
  const go = (v: View) => {
    if (v.v === 'back') { pop(); return; }
    if (v.v === 'main') { ys.current = []; setSt([v]); } else { ys.current.push(window.scrollY); setSt((l) => [...l, v]); }
    setTimeout(show, 0);
  };
  const a = m.a;
  const picks = useMemo(() => (a && f ? pick(f.rows, a, m) : []), [f, a, m.gone]); // eslint-disable-line react-hooks/exhaustive-deps
  // the chat «Работа»: switched on or off on another phone; the morning of before the chat existed moves there; a changed form is sent
  useEffect(() => {
    if (state) void loadJobChat().then((c) => {
      if (c?.on && !m.morning) { sentWishes(m); up({ morning: true, chat: true }); }
      else if (c !== undefined && !c?.on && m.morning && m.chat) up({ morning: false, chat: false });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!state || !f || !m.morning || (m.chat ? wishesSent(m) : !localNick())) return;
    void setJobChat(true, m, m.chat ? [] : picks).then((ok) => { if (ok && !m.chat) up({ chat: true }); });
  }, [f, m.a, m.morning, m.chat]); // eslint-disable-line react-hooks/exhaustive-deps
  const free = useMemo(() => (a && f ? pick(f.rows, { ...a, how: [...new Set<How>([...a.how, 'free'])] }, m, true) : []), [f, a, m.gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const ja = useAgent(), own = ja ? m.apps.filter((x) => !ja.apps.some((y) => y.jid === x.j.id)) : m.apps;
  const hid = useMemo(() => (a && f ? f.hid.filter((h) => suits(h, a)) : []), [f, a]);
  const FL: [string, string, (j: Job) => boolean][] = [['abroad', _t("Берут иностранцев"), (j) => Boolean(j.f.abroad)], ['mail', _t("Отклик здесь"), here], ['house', _t("Жильё"), (j) => Boolean(j.f.house)], ['pay', _t("С зарплатой"), (j) => Boolean(pay(j))]];
  // kilometres from the person's town: only for the own country, the nearest first and the rest of the country after
  const round = a && scopeOf(a) === 'home' && a.city && (a.km ?? 25) ? a.km ?? 25 : 0;
  const [kms, setKms] = useState<Record<string, number> | null>(null);
  const local = useMemo(() => picks.filter(isLocal), [picks]);
  useEffect(() => {
    if (!round || !a?.city || !local.length) { setKms({}); return undefined; }
    let off = false; setKms(null);
    void kmOf(local, a.city).then((x) => { if (!off) setKms(x); });
    return () => { off = true; };
  }, [local, round, a?.city?.lat, a?.city?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = (j: Job) => kms?.[j.id] !== undefined && kms[j.id] <= round;
  const filters = FL.filter(([k, , ok]) => fl.includes(k) || picks.some(ok)), shown = picks.filter((j) => FL.every(([k, , ok]) => !fl.includes(k) || ok(j)));
  const came = a?.want.filter((c) => LANDS[c]) ?? [];
  const has = (j: Job) => m.saved.some((x) => x.id === j.id);
  const keep = (j: Job) => up({ saved: has(j) ? m.saved.filter((x) => x.id !== j.id) : [j, ...m.saved].slice(0, 60) });

  const card = (j: Job) => {
    const [name, orig] = nameOf(j, a?.cats), p = pay(j);
    return (
      <div key={j.id} className="tb-card jb-card">
        <button type="button" className="jb-open" onClick={() => go({ v: 'ad', j })}>
          <b>{name}</b>
          {orig && <small lang={j.l}>{orig}</small>}
          <small>{[j.c, placeOf(j), round > 0 && kms?.[j.id] !== undefined && _tj("примерно {0} км", kms[j.id])].filter(Boolean).join(' · ')}</small>
          <strong className={p ? undefined : 'none'}>{p || _t("Оплата не указана")}</strong>
          <JobTags j={j} a={a} have={m.have} sister={sister} way />
          <small className="jb-from">{SRC[j.s].n} · {ago(j.at)}{seen.current > 0 && j.at > seen.current && <em>{_t("новое")}</em>}{m.apps.some((x) => x.j.id === j.id) ? <em>{_t("отклик отправлен")}</em> : m.sent[j.id] && <em>{_t("уже смотрели")}</em>}</small>
        </button>
        <button type="button" className={`tb-save${has(j) ? ' on' : ''}`} aria-pressed={has(j)} aria-label={has(j) ? _t("Убрать из сохранённого") : _t("Сохранить")} onClick={() => keep(j)}><Li k="save" /></button>
      </div>
    );
  };
  const part = (l: Job[], k: keyof typeof N0) => <>{l.slice(0, n[k]).map(card)}{l.length > n[k] && <button type="button" className="tb-wh" onClick={() => setN({ ...n, [k]: n[k] + 12 })}>{_tj("Показать ещё · {0}", l.length - n[k])}</button>}</>;
  // first the ads whose letter goes from here, then the ones that lead to another site (02.01.2027)
  const first = (l: Job[]) => [...l.filter(here), ...l.filter((j) => !here(j))];
  const list = (l: Job[], k: 'pick' | 'free') => {
    const x = l.filter(here), y = l.filter((j) => !here(j));
    if (!x.length || !y.length) return part(l, k);
    return <><div className="tb-lbl">{_tj("Откликнуться прямо здесь · {0}", x.length)}</div>{part(x, k)}<div className="tb-lbl">{_tj("Отклик на сайте компании · {0}", y.length)}</div>{part(y, `${k}2`)}</>;
  };
  const ring = () => {
    if (!round) return list(shown, 'pick');
    if (!kms) return <p className="jb-wait" role="status">{_t("Считаю, что ближе…")}</p>;
    const by = first(shown.filter(close).sort((x, y) => kms[x.id] - kms[y.id])), rest = first(shown.filter((j) => !close(j))), all = [...by, ...rest], top = all.slice(0, n.pick);
    return (
      <>
        {!by.length && shown.some(isLocal) && <p className="jb-note">{_tj("Ближе {0} км сегодня ничего нет. Вот что есть дальше.", round)}</p>}
        {top.slice(0, by.length).map(card)}
        {by.length > 0 && top.length > by.length && <div className="tb-lbl">{_t("Остальные вакансии")}</div>}
        {top.slice(by.length).map(card)}
        {all.length > n.pick && <button type="button" className="tb-wh" onClick={() => setN({ ...n, pick: n.pick + 12 })}>{_tj("Показать ещё · {0}", all.length - n.pick)}</button>}
      </>
    );
  };
  const wait = f === undefined ? <p className="jb-wait" role="status">{_t("Собираю свежие вакансии…")}</p> : f === null ? <div className="jb-note" role="alert">{_t("Площадки сейчас не отвечают. Проверь интернет или попробуй через минуту.")} <button type="button" className="link-btn" onClick={() => setAgain(again + 1)}>{_t("Попробовать ещё раз")}</button></div> : null;
  // work near home exists only where a platform lets us: say it, and offer what there is
  const scope = a ? scopeOf(a) : 'home', onSite = scope !== 'remote';
  const nearNo = a && scope === 'move' && !landsOf(a).length;
  // the person's own country has no ads with us yet: what one can do today instead of an empty screen
  const bare = Boolean(a && scope === 'home' && a.cc && !LANDS[a.cc]);
  const handOnly = a && a.cats.length > 0 && a.cats.every((c) => CAT[c]?.hand);

  let body: ReactNode;
  if (link && found) body = found === 'wait' ? <p className="jb-wait" role="status">{_t("Открываю вакансию…")}</p> : (
    <>
      <h1 className="tb-h1">{found === 'net' ? _t("Вакансия не открылась") : _t("Вакансии уже нет в списке")}</h1>
      <p className="jb-under">{found === 'net' ? _t("Площадки сейчас не отвечают. Проверь интернет или попробуй через минуту.") : _t("Её могли закрыть, или она вышла давно. Проверить можно на сайте, откуда она.")}</p>
      {found === 'net' && <button type="button" className="tb-gold" onClick={seek}>{_t("Попробовать ещё раз")}</button>}
      {link.url && <a className="tb-wh" href={link.url} target="_blank" rel="noopener">{_tj("Открыть на {0} ↗", SRC[link.s].n)}</a>}
      <button type="button" className={found === 'net' ? 'tb-wh' : 'tb-gold'} onClick={() => { setFound(''); if (link.cat) similar({ cat: [link.cat], s: link.s } as Job); }}>{link.cat ? _t("Похожие вакансии") : _t("Найти работу")}</button>
    </>
  );
  else if (cur.v === 'form') body = <Form a0={(st.length === 1 && from.a0) || a} sister={sister} place={state?.settings.place ? { name: state.settings.place, lat: state.settings.lat, lng: state.settings.lng } : undefined} done={(x) => { up({ a: x, jc: undefined }); setN(N0); setSide('ads'); go({ v: 'main', tab: 'pick' }); }} />;
  else if (cur.v === 'check') body = <CheckView order={cur.order} m={m} up={up} go={go} sister={sister} />;
  else if (cur.v === 'cv') body = <CvView m={m} up={up} />;
  else if (cur.v === 'agent') body = <AgentView she={sister} m={m} up={up} picks={picks} toCv={() => go({ v: 'cv' })} />;
  else if (cur.v === 'letter') body = <LetterView ad={cur.ad} remind={cur.remind} m={m} up={up} go={go} />;
  else if (cur.v === 'data') body = <DataView m={m} up={up} go={go} />;
  else if (cur.v === 'site') { const nx = nextOf(picks, m, cur.j.id); body = <SiteView key={cur.j.id} j={cur.j} m={m} up={up} go={go} next={nx && <><div className="tb-lbl">{_t("Следующая для тебя")}</div>{card(nx)}<button type="button" className="tb-gold" onClick={() => go(here(nx) ? { v: 'ad', j: nx } : { v: 'site', j: nx })}>{here(nx) ? _t("Откликнуться письмом") : _t("Откликнуться на сайте")}</button></>} />; }
  else if (cur.v === 'prep') body = <PrepView ad={cur.ad} m={m} up={up} />;
  else if (cur.v === 'ad') body = <AdView j={cur.j} m={m} up={up} go={go} sister={sister} />;
  else if (cur.v === 'firm') body = <FirmView f={cur.f} m={m} write={(x) => go({ v: 'ask', f: cur.f, x })} />;
  else if (cur.v === 'ask') body = <AskView f={cur.f} from={cur.x} m={m} up={up} toCv={() => go({ v: 'cv' })} />;
  else if (cur.v === 'hid') {
    body = (
      <>
        <h1 className="tb-h1">{_t("Что мы скрыли")}</h1>
        <p className="jb-under">{_t("Показываем причину, чтобы нас можно было проверить.")}</p>
        {cur.l.map((h) => <div key={h.id} className="tb-card jb-card"><div className="jb-open"><b>{h.t}</b><small>{h.c}</small><span className="jb-tags"><i className="jb-gd no">{L(HIDE_N[h.h])}</i></span><small className="jb-from">{SRC[h.s].n}</small></div></div>)}
        <p className="tb-tiny">{_t("Проверяет программа по словам в объявлении, она может ошибиться. Это подсказка, а не фетва.")}</p>
      </>
    );
  } else if (cur.v === 'main') {
    const T: [Tab, string, string][] = [['pick', 'search', _t("Подборка")], ['free', 'globe', _t("Фриланс")], ['own', 'two', _t("Свои")], ['mine', 'doc', _t("Моё")]];
    const tab = cur.tab, ru = Boolean(a?.langs.includes('ru')), ex = <Exchanges paste={() => go({ v: 'check', order: true })} />;
    body = (
      <>
        <div className="jb-nav" role="tablist" aria-label={_t("Работа")}>{T.map(([k, ic, t]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go({ v: 'main', tab: k })}><Li k={ic} s={21} />{t}</button>)}</div>
        {tab === 'pick' && a && (
          <>
            <h1 className="tb-h1">{onSite && (side === 'firms' || scope === 'home') ? whereText(a) : f ? (picks.length ? _tj("Для тебя · {0}", shown.length) : _t("Пока ничего нет")) : _t("Для тебя")}<button type="button" className="link-btn jb-edit" onClick={() => go({ v: 'form' })}>{_t("Анкета")}</button></h1>
            {onSite && <div className="jb-seg" role="tablist" aria-label={_t("Что показать")}>{([['ads', _t("Вакансии")], ['firms', _t("Компании рядом")]] as ['ads' | 'firms', string][]).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => { if (k === 'firms') track('jobs', 'firms'); setSide(k); }}>{t}</button>)}</div>}
            {onSite && side === 'firms' ? <FirmsTab a={a} m={m} kind={firmKind} setKind={setFirmKind} open={(x) => go({ v: 'firm', f: x })} form={() => go({ v: 'form' })} /> : <>
            {came.length > 0 && a && <div className="jb-note"><p>{_tj("Появились вакансии: {0}.", came.map((c) => L(LANDS[c])).join(', '))}</p><button type="button" className="jb-green" onClick={() => up({ a: { ...a, lands: [...new Set([...a.lands, ...came])], want: a.want.filter((c) => !LANDS[c]), ...(came.every((c) => c === a.cc) ? {} : { scope: undefined }) } })}>{_t("Показать")}</button></div>}
            {bare && <Bare a={a} up={up} own={() => go({ v: 'main', tab: 'own' })} firms={() => { track('jobs', 'firms'); setSide('firms'); setTimeout(show, 0); }} />}
            {nearNo && <div className="jb-note"><p>{_t("Чтобы увидеть работу на месте, выбери страны. Сейчас вакансии есть здесь:")} {Object.values(LANDS).map(L).join(', ')}.</p><button type="button" className="jb-green" onClick={() => up({ a: reach(a, { lands: Object.keys(LANDS) }) })}>{_t("Показать все эти страны")}</button></div>}
            {f && filters.length > 0 && <div className="jb-qr jb-fl" role="group" aria-label={_t("Показать только")}>{filters.map(([k, w]) => <button key={k} type="button" aria-pressed={fl.includes(k)} onClick={() => { track('jobs', `only-${k}`); setFl(fl.includes(k) ? fl.filter((x) => x !== k) : [...fl, k]); }}>{w}</button>)}</div>}
            {f && picks.length > 0 && !shown.length && <p className="jb-note">{_t("С такими условиями вместе сегодня ничего нет. Убери одно из них.")}</p>}
            {(!bare || a.how.length > 1) && wait}
            {f && scope === 'home' && picks.length > 0 && <p className="jb-count">{_tj("Для тебя · {0}", shown.length)}</p>}
            <AgentCard she={sister} state={state} m={m} open={() => go({ v: 'agent' })} />
            {f && picks.length > 0 && !m.morning && <Morning m={m} up={up} state={state} update={update} picks={picks} />}
            {f && ring()}
            {f && !picks.length && !nearNo && !bare && <p className="jb-note">{handOnly && !onSite ? _t("Работа руками бывает на месте. Открой анкету и выбери «Только моя страна».") : _t("По этим ответам сегодня пусто. Добавь ещё одну профессию или язык в анкете, а завтра появятся новые вакансии.")}</p>}
            {f && !a.langs.includes('en') && picks.some((j) => j.l === 'en') && <p className="tb-tiny">{_t("Удалённая работа почти вся на английском. Кнопка «Перевести и объяснить» есть в каждой вакансии.")}</p>}
            {m.morning && <Morning m={m} up={up} state={state} update={update} picks={picks} />}
            {f && onSite && !bare && <div className="jb-ver"><b>{_t("Рядом есть и компании по твоей профессии")}</b><p>{_t("Вакансии там не объявлены, но можно спросить.")}</p><button type="button" className="tb-wh" onClick={() => { track('jobs', 'firms'); setSide('firms'); setTimeout(show, 0); }}>{_t("Посмотреть компании рядом")}</button></div>}
            <div className="tb-list">
              {hid.length > 0 && <button type="button" className="tb-row" onClick={() => go({ v: 'hid', l: hid })}><span>{_tj("Скрыли вакансий: {0}", hid.length)}</span><em>{_t("почему ›")}</em></button>}
              <button type="button" className="tb-row" onClick={() => go({ v: 'check' })}><i className="tb-ri"><Li k="paste" /></i><span>{sister ? _t("Нашла сама?") : _t("Нашёл сам?")}<small>{_t("Вставь текст, проверим на харам и обман")}</small></span><em>›</em></button>
            </div>
            </>}
          </>
        )}
        {tab === 'free' && a && (
          <>
            <h1 className="tb-h1">{_t("Фриланс")}<button type="button" className="link-btn jb-edit" onClick={() => go({ v: 'form' })}>{_t("Анкета")}</button></h1>
            <p className="jb-under">{_t("Заказы и контракты, где бы ты ни жил.")}</p>
            {wait ?? (askList(a).includes('set=remote') ? null : <div className="jb-note"><p>{_t("В анкете не выбраны удалённая работа и фриланс.")}</p><button type="button" className="jb-green" onClick={() => up({ a: { ...a, how: [...a.how, 'free'] } })}>{_t("Искать заказы")}</button></div>)}
            {ru && !a.langs.includes('en') && ex}
            {f && list(free, 'free')}
            {f && askList(a).includes('set=remote') && !free.length && <p className="jb-note">{handOnly ? _t("Для работы руками удалённых заказов почти не бывает. Предложи свои услуги своим: брат или сестра рядом могут искать мастера.") : _t("Под твои навыки заказов сегодня нет. Завтра появятся новые.")}</p>}
            <p className="jb-note"><b>{_t("Не плати, чтобы получить заказ.")}</b> {_t("Просят перевод, код из СМС или фото паспорта до договора? Это обман.")}</p>
            <button type="button" className="tb-wh" onClick={() => (cloudMe() ? setSvc(true) : go({ v: 'main', tab: 'own' }))}>{_t("Предложить услуги своим")}</button>
            {ru && a.langs.includes('en') && ex}
          </>
        )}
        {tab === 'own' && (cloudMe() ? <SeekBoard sister={sister} only={['job', 'biz']} /> : (
          <><h1 className="tb-h1">{_t("Свои")}</h1><p className="jb-under">{_t("Братья и сёстры ищут работников, работу и мастеров. Отвечают через чат приложения, телефон никто не видит.")}</p>
            {state ? <p className="jb-note">{_t("Чтобы видеть своих, создай круг или войди в общий: вкладка «Круг».")}</p> : <a className="tb-gold" href="/app/?go=svc&s=jobs">{_t("Открыть в приложении")}</a>}</>
        ))}
        {tab === 'mine' && (
          <>
            <h1 className="tb-h1">{_t("Моё")}</h1>
            <div className="jb-seg" role="tablist" aria-label={_t("Моё")}>{([['apps', m.apps.length ? _tj("Отклики {0}", m.apps.length) : _t("Отклики")], ['saved', m.saved.length ? _tj("Закладки {0}", m.saved.length) : _t("Закладки")], ['cv', _t("Резюме")]] as ['apps' | 'saved' | 'cv', string][]).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={seg === k} onClick={() => setSeg(k)}>{t}</button>)}</div>
            {seg === 'apps' && ja && ja.apps.length > 0 && <><div className="tb-lbl">{_t("Через помощника")}</div><AgentList ja={ja} open={openJobChat} remind={(j) => (j.s === 'site' ? openJobChat() : go({ v: 'letter', ad: adFrom(j), remind: true }))} /></>}
            {seg === 'apps' && !(ja?.apps.length && !own.length) && <Apps m={{ ...m, apps: own }} up={(p) => up(p.apps ? { ...p, apps: [...p.apps, ...m.apps.filter((x) => !own.includes(x))] } : p)} go={go} similar={similar} note={<TalkNote m={m} state={state} update={update} />} />}
            {seg === 'saved' && (m.saved.length ? m.saved.map(card) : <p className="jb-note">{_t("Здесь пока пусто. Нажми на закладку у вакансии.")}</p>)}
            {seg === 'cv' && (
              <>
                <div className="tb-list">
                  <button type="button" className="tb-row" onClick={() => go({ v: 'cv' })}><i className="tb-ri"><Li k="doc" /></i><span>{_t("Резюме")}<small>{m.cv ? _t("Готово, можно поправить") : _t("Расскажи о себе своими словами, соберём")}</small></span><em>›</em></button>
                  <button type="button" className="tb-row" onClick={() => go({ v: 'data' })}><i className="tb-ri"><Li k="pen" /></i><span>{_t("Мои данные для отклика")}<small>{_t("Имя, почта, телефон: заполни один раз")}</small></span><em>›</em></button>
                  <button type="button" className="tb-row" onClick={() => go({ v: 'check' })}><i className="tb-ri"><Li k="paste" /></i><span>{_t("Проверить вакансию")}<small>{_t("Вставь текст из LinkedIn или Telegram")}</small></span><em>›</em></button>
                  <button type="button" className="tb-row" onClick={() => go({ v: 'form' })}><i className="tb-ri"><Li k="search" /></i><span>{_t("Анкета")}<small>{a ? a.cats.map((c) => L(CAT[c].n)).join(', ') || a.words : ''}</small></span><em>›</em></button>
                </div>
                {m.letters.length > 0 && <><div className="tb-lbl">{_t("Мои письма")}</div>{m.letters.map((x) => <details key={x.at} className="tb-card jb-det"><summary>{[x.t, x.c].filter(Boolean).join(' · ')}</summary><p className="jb-letter">{x.text}</p><Copy text={x.text} /></details>)}</>}
              </>
            )}
            <p className="tb-tiny">{_t("Отклики, закладки, письма и резюме хранятся на этом телефоне.")}</p>
          </>
        )}
        {(tab === 'pick' || tab === 'free') && <p className="tb-tiny jb-src">{_t("Площадки:")} {SHOWN.map((s, i) => <span key={s.n}>{i > 0 && ', '}<a href={s.home} target="_blank" rel="noopener">{s.n}</a></span>)}. {_t("Скрываем алкоголь, азартные игры, работу с процентами и обман. О намазе и хиджабе пишем, только если это сказано в объявлении.")}</p>}
        {svc && <SeekAdd side="help" kind="job" young={false} city="" sister={sister} onClose={() => setSvc(false)} onDone={() => { setSvc(false); go({ v: 'main', tab: 'own' }); }} />}
      </>
    );
  }
  return (
    <div ref={top} className={`${onExit ? 'page ' : ''}tb jb`}>
      {(onExit || st.length > 1) && <button type="button" className="link-btn pro-back tb-back" onClick={pop}>{st.length > 1 || chatGo ? _t("← Назад") : back}</button>}
      {body}
      {!onExit && cur.v === 'form' && <p className="tb-tiny"><a href={`${pre()}/services`}>{_t("Все сервисы")}</a></p>}
    </div>
  );
}
