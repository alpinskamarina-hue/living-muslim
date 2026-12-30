// «Медицина Пророка ﷺ» (mockup approved by Ильгиз 30.12.2026, /mnt/project-files/tibb/): a family's «what to do if…».
// One situation is one screen: when to see a doctor, what the Prophet ﷺ said, what to do now, the duas. Texts: src/tibb.js.
// The same component inside the app («Сервисы») and on /tibb; the server writes the words into the page (api/_svc.js tibbText).
// What a person opened here is about health: the counter gets only that the section was opened, never which card.
import { useEffect, useRef, useState } from 'react';
import type { AppState, Ping } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { CARD, CARDS, CLAIMS, GRADES, GROUPS, REM, REMS, SAID, SOS, TDUA, TILES, findTibb, under1, type Ans, type Grade, type P2, type TDua } from '../tibb';
import { hasVoice, hush, speak, ttsAvailable } from '../speech';
import { prayerTimes } from '../prayer';
import { pushState } from '../push';
import { track } from '../usage';
import { ShareBtn, type ShareSpec } from './SvcShare';

const L = (x: P2) => x[LANG === 'en' ? 1 : 0];
const pre = () => (LANG === 'en' ? '/en' : '');
export const isTibb = (k?: string) => !k || !!CARD[k] || !!REM[k];
export const tibbLead = (k?: string) => (k && REM[k] ? _t("Что сказано в сунне, как применяют и кому нельзя.") : _t("Дома кто-то заболел: когда к врачу, что советовал Пророк ﷺ и какую дуа читать."));

/** Line icons, 24×24. */
const P: Record<string, string> = {
  fever: 'M10 4a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v7', cough: 'M4 9h9a3 3 0 1 0-3-3M4 13h13a3 3 0 1 1-3 3M4 17h5', air: 'M4 9h9a3 3 0 1 0-3-3M4 13h13a3 3 0 1 1-3 3M4 17h5',
  belly: 'M9 3v5c0 3-4 4-4 8a5 5 0 0 0 9 2c1-2 4-1 5-4 1-4-3-6-6-4V3', head: 'M12 3a7 7 0 0 0-7 7l-1 4h2v3h4v4h7v-6a7 7 0 0 0-5-12zM12 8l-2 3h4l-2 3', sleep: 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z',
  baby: 'M12 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM9.500 11v.5M14.500 11v.5M9.500 14c1.500 1.400 3.500 1.400 5 0', eyeo: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  heart: 'M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.500A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11z', phone: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4c0 1-1 2-2 2C10 21 3 13 3 6c0-1 1-2 2-2z', play: 'M8 5l11 7-11 7z', stopp: 'M7 7h10v10H7z',
  save: 'M6 3h12v18l-6-5-6 5z', bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4', drop: 'M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z', ear: 'M7 10a5 5 0 0 1 10 0c0 4-4 5-4 8a3 3 0 0 1-6 0M10 10a2 2 0 0 1 4 0c0 2-2 2-2 4',
  fall: 'M9 3l6 0 0 6 6 0 0 6-6 0 0 6-6 0 0-6-6 0 0-6 6 0z', ice: 'M12 3v18M4 7.500l16 9M20 7.500l-16 9', warm: 'M7 4c2 3-2 5 0 8M12 4c2 3-2 5 0 8M17 4c2 3-2 5 0 8M4 17h16M6 20h12', stop: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12',
  jar: 'M8 3h8v3H8zM7 6h10l1 3v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9zM6 13h12', book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14', bowl: 'M3 11h18c0 5-4 9-9 9s-9-4-9-9zM9 4c1 2-1 2 0 4M14 4c1 2-1 2 0 4',
  body: 'M12 3a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM5 11h14M12 10v5M12 15l-3 6M12 15l3 6', oil: 'M10 3h4v4l3 4v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8l3-4zM7 14h10', tired: 'M3 8h15v8H3zM21 11v2M6 11v2', beads: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 15v6M10 18h4',
  mom: 'M10 3a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM10 9c-3 0-4 3-4 6v6h6v-3c3 0 5-1.500 5-4s-3-4-7-5z', tear: 'M4 9c2-2 4-2 6 0M14 9c2-2 4-2 6 0M16 12s2 3 2 5a2 2 0 0 1-4 0c0-2 2-5 2-5zM7 19c1-1.500 3-1.500 4 0', chat: 'M4 5h16v11H10l-5 4v-4H4z', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  visit: 'M5 21V8l7-5 7 5v13zM12 9v6M9 12h6', seed: 'M8 5c3 1 3 5 0 7-3-2-3-6 0-7zM17 8c2 2 1 5-2 6-1-3 0-6 2-6zM10 14c3 0 5 3 3 6-3 0-5-3-3-6z', date: 'M12 6c4 0 6 3 6 8s-3 7-6 7-6-2-6-7 2-8 6-8zM12 6V3M12 10v7', twig: 'M5 21L17 7M13 11l-1-5M10 15l-5-1M17 7l3-3M17 7l3 1', root: 'M12 3v6c0 4-6 4-6 11M12 9c0 5 6 4 6 11M12 11v10',
  cup: 'M6 5h12l-2 12a4 4 0 0 1-8 0zM4 21h16',
};
const Li = ({ k, s = 22 }: { k: string; s?: number }) => <svg className="tb-li" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[k] ?? P.heart} /></svg>;

// Saved cards: on this phone only, they speak about somebody's health.
const KEY = 'lm.tibb.saved';
const readSaved = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && (CARD[x] || REM[x])) : []; } catch { return []; } };

type View = { v: 'home' | 'all' | 'kit' | 'claims' | 'saved' | 'sos' } | { v: 'ask' | 'card'; s: string } | { v: 'rem'; s: string } | { v: 'dua'; l: string[]; i: number };
const first = (k?: string): View[] => [{ v: 'home' }, ...(k && CARD[k] ? [CARD[k].ask ? { v: 'ask' as const, s: k } : { v: 'card' as const, s: k }] : k && REM[k] ? [{ v: 'rem' as const, s: k }] : [])];

const Grade = ({ g, dis }: { g: Grade; dis?: boolean }) => <span className={`tb-gd ${dis ? 'weak' : g}`}>{dis ? _t("Учёные расходятся") : L(GRADES[g])}</span>;
const Call = () => <a className="tb-call" href="tel:112"><Li k="phone" s={18} />{_t("Позвонить 112")}</a>;
const Abroad = () => <p className="tb-tiny">{_t("112 работает в Европе, России и многих других странах. Если у тебя другой номер, звони по нему.")}</p>;

function Said({ ids }: { ids: string[] }) {
  return <>{ids.map((k) => { const x = SAID[k]; return <div key={k} className="tb-card"><p className="tb-q">{L(x.t)}</p>{x.g !== 'quran' && <Grade g={x.g} />}<small className="tb-r">{L(x.src)}</small></div>; })}</>;
}

/** One dua: large Arabic, the sound of the phone, a counter by taps. */
function Dua({ d, i, of, next }: { d: TDua; i: number; of: number; next?: () => void }) {
  const [n, setN] = useState(0);
  const [voice, setVoice] = useState<boolean | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!ttsAvailable()) { setVoice(false); return undefined; }
    const check = () => setVoice(hasVoice('ar'));
    check();
    try { speechSynthesis.addEventListener('voiceschanged', check); } catch { /* */ }
    return () => { try { speechSynthesis.removeEventListener('voiceschanged', check); } catch { /* */ } hush(); };
  }, []);
  const play = () => { if (on) { hush(); setOn(false); return; } setOn(true); void speak(d.ar.replace(/\([^)]*\)/g, ''), true, 'ar-SA').finally(() => setOn(false)); };
  const tap = () => { const x = n >= d.n ? 1 : n + 1; setN(x); try { navigator.vibrate?.(x === d.n ? [40, 60, 40] : 12); } catch { /* */ } };
  const sp: ShareSpec = { s: 'tibb', sec: 'tibb', noPic: true, noName: true, kick: _t("Дуа"), body: <p className="ar-txt sm" dir="rtl">{d.ar}</p>, foot: L(d.t), text: `${L(d.t)}: ${L(d.tr)} ${L(d.m)} (${L(d.src)})` };
  return (
    <>
      <h1 className="tb-h1">{L(d.t)}<small>{_tj("{0} из {1}", i + 1, of)}</small></h1>
      <div className="tb-dcard">
        <p className={`ar-txt tb-ar${d.ar.length > 180 ? ' sm' : ''}`} lang="ar" dir="rtl">{d.ar}</p>
        <p className="tb-tr">{L(d.tr)}</p><p className="tb-me">{L(d.m)}</p>
        <small><Grade g={d.g} /> {L(d.src)}</small>
      </div>
      <div className="tb-cnt">
        {voice ? <button type="button" className="tb-pl" onClick={play} aria-label={on ? _t("Остановить") : _t("Послушать произношение")}><Li k={on ? 'stopp' : 'play'} s={24} /></button> : <span className="tb-pl0" />}
        <button type="button" className="tb-ring" style={{ '--p': `${Math.round((n / d.n) * 100)}%` } as React.CSSProperties} onClick={tap} aria-label={_t("Прочитано")}><b>{n}</b><small>{_tj("из {0}", d.n)}</small></button>
        <ShareBtn spec={sp} label=" " cls="tb-pl" aria={_t("Поделиться")} />
      </div>
      <p className="tb-hint">{L(d.how)}. {_t("Нажимай на круг.")}</p>
      {n >= d.n && next && <button type="button" className="tb-gold" onClick={next}>{_t("Следующая дуа")}</button>}
    </>
  );
}

/** «Напомнить 3 дня после Магриба»: three ordinary reminders of the app. The words say nothing about who is ill. */
function Remind({ state, update }: { state: AppState; update: (f: (s: AppState) => AppState) => void }) {
  const mine = (state.pings ?? []).filter((p) => p.id.startsWith('tibb-') && p.at > Date.now());
  const [off, setOff] = useState(false);
  const flip = () => {
    if (mine.length) { setOff(false); update((s) => ({ ...s, pings: (s.pings ?? []).filter((p) => !p.id.startsWith('tibb-')) })); return; }
    const l: Ping[] = [];
    for (let k = 0; l.length < 3 && k < 5; k++) {
      const d = new Date(); d.setDate(d.getDate() + k); d.setHours(12, 0, 0, 0);
      const at = prayerTimes(state.settings, d).maghrib.getTime() + 15 * 60000;
      if (at > Date.now()) l.push({ id: `tibb-${at}`, text: _t("Время дуа за больного"), at, prayer: 'maghrib', made: Date.now() });
    }
    update((s) => ({ ...s, pings: [...(s.pings ?? []).filter((p) => !p.id.startsWith('tibb-')), ...l] }));
    void pushState().then((x) => setOff(x !== 'on' || !state.settings.reminders?.on));
  };
  return (
    <>
      <button type="button" className="tb-row tb-rem" role="switch" aria-checked={mine.length > 0} onClick={flip}><Li k="bell" s={19} /><span>{_t("Напомнить 3 дня после Магриба")}</span><i className="tb-tg" /></button>
      {off && mine.length > 0 && <p className="tb-tiny">{_t("Уведомления на этом телефоне выключены.")} <a href="/app/?go=remind">{_t("Включить напоминания")}</a></p>}
    </>
  );
}

export function TibbApp({ back, onExit, state, update, onAsk, k }: { back?: string; onExit?: () => void; state?: AppState; update?: (f: (s: AppState) => AppState) => void; onAsk?: (q?: string) => void; k?: string }) {
  const [st, setSt] = useState<View[]>(() => first(k));
  const cur = st[st.length - 1];
  const [who, setWho] = useState<'kid' | 'adult'>(() => (k && CARD[k] && GROUPS.find((g) => g[0] === CARD[k].g)?.[3]) || 'kid');
  const [q, setQ] = useState('');
  const [ans, setAns] = useState<Ans>({});
  const [saved, setSaved] = useState(readSaved);
  const ys = useRef<number[]>([]);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { track('tibb', 'home'); }, []);
  const show = () => { if (onExit) window.scrollTo(0, 0); else top.current?.scrollIntoView({ block: 'start' }); };
  const go = (v: View) => { ys.current.push(window.scrollY); setSt((l) => [...l, v]); setTimeout(show, 0); };
  const swap = (v: View) => { setSt((l) => [...l.slice(0, -1), v]); setTimeout(show, 0); };
  const pop = () => { hush(); if (st.length < 2) { onExit?.(); return; } const y = ys.current.pop() ?? 0; setSt((l) => l.slice(0, -1)); setTimeout(() => window.scrollTo(0, y), 0); };
  const open = (s: string) => { setAns({}); go(CARD[s].ask ? { v: 'ask', s } : { v: 'card', s }); };
  const save = (s: string) => { const l = saved.includes(s) ? saved.filter((x) => x !== s) : [s, ...saved]; setSaved(l); try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* full */ } };
  const saveBtn = (s: string) => <button type="button" className={`tb-save${saved.includes(s) ? ' on' : ''}`} aria-pressed={saved.includes(s)} aria-label={saved.includes(s) ? _t("Убрать из сохранённого") : _t("Сохранить")} onClick={() => save(s)}><Li k="save" s={22} /></button>;
  const share = (s: string): ShareSpec => {
    const c = CARD[s], r = REM[s], t = L((c ?? r).t), one = L(SAID[(c ?? r).say[0]].t);
    return { s: 'tibb', k: s, sec: 'tibb', noPic: true, noName: true, kick: _t("Медицина Пророка ﷺ"), foot: t, body: <><b className="sv-pc-h">{t}</b><small>{one}</small></>, text: _tj("{0}: когда к врачу, что советовал Пророк ﷺ и что сделать дома:", t) };
  };
  const row = (s: string) => { const c = CARD[s], r = REM[s]; return <button key={s} type="button" className="tb-row" onClick={() => (c ? open(s) : go({ v: 'rem', s }))}><i className="tb-ri"><Li k={(c ?? r).ic} s={20} /></i><span>{L((c ?? r).t)}{r && <small>{L(r.l)}</small>}</span><em>›</em></button>; };
  const duaRow = (l: string[]) => <button type="button" className="tb-row" onClick={() => go({ v: 'dua', l, i: 0 })}><i className="tb-ri"><Li k="heart" s={20} /></i><span>{_t("Дуа")}<small>{l.map((x) => L(TDUA[x].t)).join(' · ')}</small></span><em>{l.length} ›</em></button>;
  const kitTabs = (on: 'kit' | 'claims') => <div className="tb-seg" role="group"><button type="button" aria-pressed={on === 'kit'} onClick={() => swap({ v: 'kit' })}>{_t("Средства")}</button><button type="button" aria-pressed={on === 'claims'} onClick={() => swap({ v: 'claims' })}>{_t("Правда ли это?")}</button></div>;

  let body: React.ReactNode;
  if (cur.v === 'home') {
    const f = q.trim(), r = f.length > 2 ? findTibb(f, LANG === 'en' ? 1 : 0) : null;
    body = (
      <>
        <h1 className="tb-h1">{_t("Что случилось?")}</h1>
        <div className="tb-seg" role="group" aria-label={_t("Кому нужна помощь")}>
          <button type="button" aria-pressed={who === 'kid'} onClick={() => setWho('kid')}>{_t("У ребёнка")}</button>
          <button type="button" aria-pressed={who === 'adult'} onClick={() => setWho('adult')}>{_t("У взрослого")}</button>
        </div>
        <input className="ct-find tb-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("«болит живот», «не спит», «кашель»")} aria-label={_t("Найти ситуацию")} />
        {r ? (r.cards.length + r.rems.length ? <div className="tb-list">{r.cards.map((c) => row(c.s))}{r.rems.map((x) => row(x.s))}</div> : <p className="tb-tiny">{_t("Такой карточки пока нет. Попробуй другое слово, а если тревожно, звони врачу.")}</p>)
          : <div className="tb-tl">{TILES[who].map((s) => <button key={s} type="button" onClick={() => open(s)}><Li k={CARD[s].ic} s={27} /><b>{L(CARD[s].t)}</b></button>)}</div>}
        <div className="tb-list">
          <button type="button" className="tb-row" onClick={() => go({ v: 'all' })}><span>{_t("Все ситуации")}</span><em>{CARDS.length} ›</em></button>
          <button type="button" className="tb-row" onClick={() => go({ v: 'kit' })}><span>{_t("Аптечка сунны")}</span><em>{_tj("{0} средств ›", REMS.length)}</em></button>
          {saved.length > 0 && <button type="button" className="tb-row" onClick={() => go({ v: 'saved' })}><span>{_t("Сохранённое")}</span><em>{saved.length} ›</em></button>}
        </div>
        <button type="button" className="tb-sos" onClick={() => go({ v: 'sos' })}><Li k="phone" /><span><b>{_t("Очень плохо прямо сейчас?")}</b><small>{_t("Признаки, при которых звонят 112")}</small></span><em>›</em></button>
        <p className="tb-tiny">{_t("Это справочник, он не ставит диагноз и не заменяет врача. Лекарства, которые назначил врач, не отменяй.")}</p>
      </>
    );
  } else if (cur.v === 'all') {
    body = <><h1 className="tb-h1">{_t("Все ситуации")}</h1>{GROUPS.map(([g, ru, en]) => <section key={g}><div className="tb-lbl">{LANG === 'en' ? en : ru}</div><div className="tb-list">{CARDS.filter((c) => c.g === g).map((c) => row(c.s))}</div></section>)}</>;
  } else if (cur.v === 'saved') {
    body = <><h1 className="tb-h1">{_t("Сохранённое")}</h1>{saved.length ? <div className="tb-list">{saved.map(row)}</div> : <p className="tb-tiny">{_t("Здесь пока пусто.")}</p>}<p className="tb-tiny">{_t("Хранится только на этом телефоне, больше никто этого не видит.")}</p></>;
  } else if (cur.v === 'sos') {
    body = (
      <>
        <div className="tb-red"><b>{_t("Звони 112, если")}</b><ul>{SOS.map((x) => <li key={x[0]}>{L(x)}</li>)}</ul><Call /><Abroad /></div>
        <p className="tb-tiny">{_t("Пока едет скорая: не оставляй человека одного, не давай еду и питьё, если трудно глотать или дышать.")}</p>
        <div className="tb-list">{duaRow(['rabb', 'hard'])}</div>
      </>
    );
  } else if (cur.v === 'ask') {
    const c = CARD[cur.s], asks = c.ask!, dg = c.danger?.(ans) ?? null, done = asks.every((a) => ans[a.id]);
    body = (
      <>
        <p className="tb-kick">{L(c.t)}</p>
        {asks.map((a) => <div key={a.id}><h2 className="tb-h2">{L(a.q)}</h2><div className="tb-qr" role="group" aria-label={L(a.q)}>{a.o.map(([v, ru, en]) => <button key={v} type="button" aria-pressed={ans[a.id] === v} onClick={() => setAns((x) => ({ ...x, [a.id]: v }))}>{LANG === 'en' ? en : ru}</button>)}</div></div>)}
        {dg ? (
          <div className={`tb-red${dg.l === 'today' ? ' soft' : ''}`} role="alert"><b>{L(dg.t)}</b><p>{L(dg.d)}</p>
            {dg.l === 'now' && <><Call /><Abroad /></>}
            {under1(ans) && <p className="tb-tiny">{_t("Мёд до года нельзя.")}</p>}
          </div>
        ) : null}
        {dg && <div className="tb-list">{duaRow(c.duas)}</div>}
        {dg?.l !== 'now' && <button type="button" className="tb-gold" disabled={!done} onClick={() => swap({ v: 'card', s: cur.s })}>{_t("Показать, что делать")}</button>}
        {!done && !dg && <button type="button" className="link-btn tb-skip" onClick={() => { setAns({}); swap({ v: 'card', s: cur.s }); }}>{_t("Пропустить вопросы")}</button>}
      </>
    );
  } else if (cur.v === 'card') {
    const c = CARD[cur.s], u1 = under1(ans), age = c.ask?.find((a) => a.id === 'age')?.o.find((o) => o[0] === ans.age);
    body = (
      <>
        <h1 className="tb-h1">{L(c.t)}{age && <small>{(LANG === 'en' ? age[2] : age[1]).toLowerCase()}</small>}{saveBtn(c.s)}</h1>
        <div className="tb-red sm">
          {c.red && <><b>{_t("Срочно к врачу или 112, если")}</b><p>{L(c.red)}.</p></>}
          <b>{_t("Покажись врачу, если")}</b><p>{L(c.doc)}.</p>
          {c.red && <a href="tel:112" className="tb-tel">{_t("Позвонить 112")}</a>}
        </div>
        <div className="tb-lbl">{c.say.every((x) => SAID[x].g === 'quran') ? _t("Что сказано в Коране") : _t("Коран и сунна")}</div><Said ids={c.say} />
        <div className="tb-lbl">{_t("Что сделать сейчас")}</div>
        <div className="tb-card tb-st">{c.do.filter((x) => !(u1 && x[3])).map(([ic, b, t]) => <p key={b[0]}><Li k={ic} s={21} /><span><b>{L(b)}:</b> {L(t)}</span></p>)}{u1 && c.g === 'kid' && <p><Li k="stop" s={21} /><span><b>{_t("Мёд до года нельзя.")}</b> {_t("Даже каплю.")}</span></p>}</div>
        {c.note && <div className="tb-note"><b>{L(c.note[0])}</b> {L(c.note[1])}</div>}
        <div className="tb-list">{duaRow(c.duas)}{c.rem.filter((r) => !(u1 && r === 'med')).map(row)}</div>
        <div className="tb-r2"><ShareBtn spec={share(c.s)} label={_t("Поделиться")} cls="tb-gold" />
          {onAsk ? <button type="button" className="tb-wh" onClick={() => onAsk(_tj("Открыта карточка «{0}» в «Медицине Пророка ﷺ». Помоги разобраться, что делать.", L(c.t)))}>{_t("Спросить помощника")}</button> : <a className="tb-wh" href={`${pre()}/ask`}>{_t("Спросить помощника")}</a>}</div>
        <p className="tb-tiny">{_t("Это справочник, он не ставит диагноз и не заменяет врача. Лекарства, которые назначил врач, не отменяй.")}</p>
      </>
    );
  } else if (cur.v === 'kit') {
    body = <><h1 className="tb-h1">{_t("Аптечка сунны")}</h1>{kitTabs('kit')}<div className="tb-list">{REMS.map((r) => row(r.s))}</div><p className="tb-tiny">{_t("У каждого средства сначала написано, кому нельзя.")}</p></>;
  } else if (cur.v === 'claims') {
    body = <><h1 className="tb-h1">{_t("Аптечка сунны")}</h1>{kitTabs('claims')}{CLAIMS.map((x) => <div key={x.t[0]} className="tb-card tb-v"><p>{L(x.t)}</p><Grade g={x.g} dis={x.dis} /><small>{L(x.d)}</small></div>)}</>;
  } else if (cur.v === 'rem') {
    const r = REM[cur.s];
    body = (
      <>
        <h1 className="tb-h1"><i className="tb-ri"><Li k={r.ic} s={24} /></i>{L(r.t)}{saveBtn(r.s)}</h1>
        <div className="tb-red sm"><b>{_t("Кому нельзя и о чём помнить")}</b><p>{L(r.no)}</p></div>
        <div className="tb-lbl">{_t("Что сказано")}</div><Said ids={r.say} />
        <div className="tb-lbl">{_t("Как применяют дома")}</div>
        <div className="tb-card tb-st">{r.use.map((x) => <p key={x[0]}><span><b>{LANG === 'en' ? x[1] : x[0]}:</b> {LANG === 'en' ? x[3] : x[2]}</span></p>)}</div>
        {r.note && <div className="tb-note">{L(r.note)}</div>}
        <div className="tb-r2"><ShareBtn spec={share(r.s)} label={_t("Поделиться")} cls="tb-gold" /></div>
      </>
    );
  } else if (cur.v === 'dua') {
    const { l, i } = cur;
    body = (
      <>
        <Dua key={l[i]} d={TDUA[l[i]]} i={i} of={l.length} next={i + 1 < l.length ? () => swap({ v: 'dua', l, i: i + 1 }) : undefined} />
        <div className="tb-list">{l.map((x, n) => n !== i && <button key={x} type="button" className="tb-row" onClick={() => swap({ v: 'dua', l, i: n })}><span>{L(TDUA[x].t)}</span><em>{L(TDUA[x].src)} ›</em></button>)}
          {state && update && <Remind state={state} update={update} />}</div>
      </>
    );
  }
  return (
    <div ref={top} className={`${onExit ? 'page ' : ''}tb${cur.v === 'dua' ? ' dk' : ''}`}>
      {(onExit || st.length > 1) && <button type="button" className="link-btn pro-back tb-back" onClick={pop}>{st.length > 1 ? _t("← Назад") : back}</button>}
      {body}
    </div>
  );
}
