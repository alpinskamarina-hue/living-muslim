// «Исламский бизнес» (mockup /mnt/project-files/islamic-business/, 30.12.2026): «what to do if…» for a person who trades.
// One situation is one screen: what is said, what is allowed, what is not, what to do, whom to ask. Texts: src/business.js.
// Not fatwas: «Спроси учёного или юриста» stands in every card; where scholars differ both opinions are shown.
// It is a paid service (Ильгиз 30.12.2026), open to all for now; consultants are to come: nobody is named and no price is promised here.
// Sums, names and drafts stay on the phone. The counter gets only that the section was opened.
import { useEffect, useRef, useState } from 'react';
import type { AppState, Ping } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { CARD, CARDS, CLAIMS, DEAL, DOC, DOCS, GRADES, GROUPS, SAID, SRC, TILES, badTerm, bizZakat, docText, findBiz, lossShare, payments, type Dis, type Grade, type P2, type Step } from '../business';
import { ISO, METAL_SRC, NISAB_G, metal, type Metal } from '../metal';
import { LATER_PAID } from '../svcStore';
import { pushState } from '../push';
import { track } from '../usage';
import { ShareBtn, type ShareSpec } from './SvcShare';

const L = (x: P2) => x[LANG === 'en' ? 1 : 0];
const EN = LANG === 'en' ? 1 : 0;
const pre = () => (LANG === 'en' ? '/en' : '');
export const isBusiness = (k?: string) => !k || Object.prototype.hasOwnProperty.call(CARD, k);
export const businessLead = () => _t("Сделка вызывает вопрос? Что можно, чего нельзя и как исправить, с источниками.");

/** Line icons, 24×24. */
const P: Record<string, string> = {
  cash: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9v.5M18 14.500v.5', people: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19c0-3 2.500-5 6-5s6 2 6 5M16 6a2.500 2.500 0 1 1 0 5M17.500 14c2 .5 3.500 2 3.500 4.500',
  date: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4', hand: 'M3 13l4-3 5 1h4a1.500 1.500 0 0 1 0 3h-4M16 13l4-2a1.500 1.500 0 0 1 1 3l-7 5H7l-4-2M12 3v4M10 5h4', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', horn: 'M4 10v4h3l9 5V5l-9 5zM19 9c1.500 1.500 1.500 4.500 0 6',
  back: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2', link: 'M7 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM17 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 12h4', scale: 'M12 4v16M8 20h8M5 7h14M5 7l-3 6h6zM19 7l-3 6h6z', case: 'M3 8h18v11H3zM9 8V5h6v3M3 13h18',
  mosque: 'M4 20v-8c0-4 5-5 8-9 3 4 8 5 8 9v8zM10 20v-4a2 2 0 0 1 4 0v4', stop: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12', coin: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v8M9.500 10h5M9.500 14h5', chart: 'M4 4v16h16M8 15l4-5 3 3 5-7',
  chain: 'M10 14a4 4 0 0 1 0-6l2-2a4 4 0 0 1 6 6l-1 1M14 10a4 4 0 0 1 0 6l-2 2a4 4 0 0 1-6-6l1-1', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4', key: 'M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h9M18 12v3M21 12v2',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', heart: 'M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.500A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11z', chat: 'M4 5h16v11H10l-5 4v-4H4z', book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  save: 'M6 3h12v18l-6-5-6 5z', ask: 'M4 5h16v11H10l-5 4v-4H4zM10 9a2 2 0 1 1 2.500 2l-.5 1M12 13.500v.2',
};
const Li = ({ k, s = 22 }: { k: string; s?: number }) => <svg className="tb-li" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[k] ?? P.book} /></svg>;

// Everything a person writes here stays on this phone.
const rd = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : d; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
const K_SAVED = 'lm.biz.saved', K_ZAKAT = 'lm.biz.zakat', K_DOCS = 'lm.biz.docs', K_ASK = 'lm.biz.ask';
const readSaved = () => { const v = rd<unknown>(K_SAVED, []); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && isBusiness(x)) : []; };

type View = { v: 'home' | 'all' | 'claims' | 'saved' | 'deal' | 'zakat' | 'docs' | 'cons' } | { v: 'card' | 'doc'; s: string } | { v: 'ask'; s?: string };
/** «Проверить сделку» on the landing leads to /business/app?v=deal. */
const toDeal = () => /\/business\/app\/?$/.test(location.pathname) && new URLSearchParams(location.search).get('v') === 'deal';
const first = (k?: string): View[] => [{ v: 'home' }, ...(k && isBusiness(k) ? [{ v: 'card' as const, s: k }] : toDeal() ? [{ v: 'deal' as const }] : [])];

const Grd = ({ g }: { g: Grade }) => <span className={`tb-gd ${g === 'mixed' ? 'weak' : g === 'weak' ? 'not' : g}`}>{L(GRADES[g])}</span>;
const Said = ({ ids }: { ids: string[] }) => <>{ids.map((k) => { const x = SAID[k]; return <div key={k} className="tb-card"><p className="tb-q">{L(x.t)}</p>{x.g !== 'quran' && <Grd g={x.g} />}<small className="tb-r">{L(x.src)}</small></div>; })}</>;
const Steps = ({ l }: { l: Step[] }) => <div className="tb-card tb-st">{l.map(([ic, b, t]) => { const h = L(b); return <p key={b[0]}><Li k={ic} s={21} /><span><b>{h}{/[?!]$/.test(h) ? '' : '.'}</b> {L(t)}{/[.?!»”)]$/.test(L(t)) ? '' : '.'}</span></p>; })}</div>;
const Box = ({ c, t, l }: { c: 'yes' | 'no'; t: string; l: P2[] }) => <div className={`isb-box ${c}`}><b>{t}</b><ul>{l.map((x) => <li key={x[0]}>{L(x)}</li>)}</ul></div>;
const Opinions = ({ d }: { d: Dis }) => (
  <>
    <div className="tb-note"><b>{_t("Учёные расходятся")}</b><br />{L(d.q)}</div>
    {d.a.map((x) => <div key={x[0][0]} className="tb-card isb-op"><b>{L(x[0])}</b><p>{L(x[1])}</p><small>{L(x[2])}</small></div>)}
    <div className="isb-box yes"><b>{_t("В чём согласны")}</b><p>{L(d.all)}</p></div>
  </>
);
/** The words that stand in every card. */
const AskNote = ({ onAsk, t }: { onAsk?: () => void; t?: string }) => {
  const inner = <><Li k="ask" s={22} /><span><b>{_t("Спроси учёного или юриста")}</b><small>{t ?? _t("Это справка, а не фетва. Свой случай покажи тому, кто знает.")}</small></span>{onAsk && <em>›</em>}</>;
  return onAsk ? <button type="button" className="isb-ask" onClick={onAsk}>{inner}</button> : <div className="isb-ask">{inner}</div>;
};

/** Send a text the person wrote: the phone's own sheet, or the clipboard. */
function SendBtn({ text, label, cls = 'tb-gold', off }: { text: string; label: string; cls?: string; off?: boolean }) {
  const [ok, setOk] = useState('');
  const go = async () => {
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if ((e as Error)?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); setOk(_t("Скопировано ✓")); } catch { setOk(_t("Не получилось скопировать")); }
    setTimeout(() => setOk(''), 2500);
  };
  return <button type="button" className={cls} disabled={off} onClick={() => void go()} aria-live="polite">{ok || label}</button>;
}

const loc = () => (LANG === 'en' ? 'en-GB' : 'ru-RU');
const money = (v: number, cur: string) => `${(Math.round(v * 100) / 100).toLocaleString(loc(), { maximumFractionDigits: 2 })} ${cur}`;
const onlyNum = (v: string) => v.replace(/[^\d.,]/g, '').slice(0, 14);
const CURS = Object.keys(ISO).filter((c) => c !== (EN ? 'сум' : 'sum'));
const CurPick = ({ cur, set }: { cur: string; set: (c: string) => void }) => <select className="isb-cur" value={cur} aria-label={_t("Валюта")} onChange={(e) => set(e.target.value)}>{(CURS.includes(cur) ? CURS : [cur, ...CURS]).map((c) => <option key={c}>{c}</option>)}</select>;

type Upd = (f: (s: AppState) => AppState) => void;
type ZV = { goods?: string; cash?: string; owed?: string; debts?: string; minus?: boolean; basis?: 'gold' | 'silver'; cur?: string; price?: string };

function BizZakat({ state, update, onAsk }: { state?: AppState; update?: Upd; onAsk: () => void }) {
  const [z, setZ] = useState<ZV>(() => rd<ZV>(K_ZAKAT, {}));
  const set = (p: ZV) => setZ((o) => { const n = { ...o, ...p }; wr(K_ZAKAT, n); return n; });
  const cur = z.cur ?? state?.sadaqa?.cur ?? '€', basis = z.basis ?? state?.sadaqa?.zakat?.basis ?? (state?.settings.madhab === 'hanafi' ? 'silver' : 'gold'), minus = z.minus ?? true;
  const [live, setLive] = useState<Metal | null | undefined>(undefined);
  useEffect(() => { let on = true; void metal().then((m) => { if (on) setLive(m); }); return () => { on = false; }; }, []);
  const rate = live?.rates[ISO[cur] ?? cur] ?? 0, auto = live && rate ? live[basis] * rate : 0;
  const price = auto || parseFloat((z.price ?? '').replace(',', '.')) || 0, nisab = price * NISAB_G[basis];
  const r = bizZakat({ ...z, minus }, nisab), any = [z.goods, z.cash, z.owed].some((x) => parseFloat((x ?? '').replace(',', '.')) > 0);
  const [off, setOff] = useState(false);
  const mine = (state?.pings ?? []).filter((p) => p.id.startsWith('biz-zakat') && p.at > Date.now());
  const remind = () => {
    if (!update) return;
    if (mine.length) { setOff(false); update((s) => ({ ...s, pings: (s.pings ?? []).filter((p) => !p.id.startsWith('biz-zakat')) })); return; }
    const d = new Date(); d.setDate(d.getDate() + 354); d.setHours(10, 0, 0, 0); // a lunar year is 354 days
    const p: Ping = { id: `biz-zakat-${d.getTime()}`, text: _t("Прошёл лунный год: пора посчитать закят с бизнеса"), at: d.getTime(), made: Date.now() };
    update((s) => ({ ...s, pings: [...(s.pings ?? []).filter((x) => !x.id.startsWith('biz-zakat')), p] }));
    void pushState().then((x) => setOff(x !== 'on' || !state?.settings.reminders?.on));
  };
  const f = (k: 'goods' | 'cash' | 'owed' | 'debts', t: string) => <label className="isb-zr"><span>{t}</span><input inputMode="decimal" value={z[k] ?? ''} placeholder="0" onChange={(e) => set({ [k]: onlyNum(e.target.value) })} /></label>;
  return (
    <>
      <h1 className="tb-h1">{_t("Закят с бизнеса")}</h1>
      <div className="isb-due" aria-live="polite"><small>{_t("Закят к выплате")}</small><b>{any && nisab ? money(r.due, cur) : '—'}</b><small>{!any ? _t("Впиши суммы ниже") : !nisab ? _t("Нужна цена металла для нисаба") : r.over ? _tj("2,5% с {0}", money(r.total, cur)) : _tj("Всего {0}, это меньше нисаба", money(r.total, cur))}</small></div>
      <div className="isb-zk">
        {f('goods', _t("Товар по сегодняшней цене продажи"))}{f('cash', _t("Деньги в кассе и на счёте"))}{f('owed', _t("Тебе должны и точно вернут"))}{f('debts', _t("Твои долги к оплате сейчас"))}
        <div className="isb-zr"><span>{_t("Валюта")}</span><CurPick cur={cur} set={(c) => set({ cur: c })} /></div>
      </div>
      <button type="button" className="tb-row" role="switch" aria-checked={minus} onClick={() => set({ minus: !minus })}><span>{_t("Вычитать свои долги")}<small>{minus ? _t("Так считают ханафиты, маликиты и ханбалиты") : _t("Так считают шафииты")}</small></span><i className="tb-tg" /></button>
      <div className="isb-zk"><b>{_t("Не считают")}</b><p>{_t("Помещение, станки, машину, мебель: то, чем работаешь, а не продаёшь.")}</p></div>
      <div className="tb-lbl">{_t("Нисаб")}</div>
      <div className="tb-seg" role="group" aria-label={_t("Нисаб")}><button type="button" aria-pressed={basis === 'gold'} onClick={() => set({ basis: 'gold' })}>{_t("По золоту, 85 г")}</button><button type="button" aria-pressed={basis === 'silver'} onClick={() => set({ basis: 'silver' })}>{_t("По серебру, 595 г")}</button></div>
      {auto ? <p className="tb-tiny">{_tj("Сегодня это {0}. Закят платят, если всё вместе не меньше нисаба и с этого дня прошёл лунный год.", money(nisab, cur))} {_t("Цены металлов и курсы валют:")} <a href={METAL_SRC} style={{ color: 'var(--green-2)' }} target="_blank" rel="noopener noreferrer">{_t("Банк России")}</a></p>
        : live === undefined ? <p className="tb-tiny">{_t("Узнаём цену металла…")}</p> : <label className="isb-f"><span>{_tj("Цена за 1 грамм, {0}", cur)}</span><input inputMode="decimal" value={z.price ?? ''} onChange={(e) => set({ price: onlyNum(e.target.value) })} /></label>}
      {state && update && <button type="button" className={mine.length ? 'tb-wh' : 'tb-gold'} onClick={remind}>{mine.length ? _tj("Напомним {0} · отменить", new Date(mine[0].at).toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' })) : _t("Напомнить через лунный год")}</button>}
      {off && mine.length > 0 && <p className="tb-tiny">{_t("Уведомления на этом телефоне выключены.")} <a href="/app/?go=remind">{_t("Включить напоминания")}</a></p>}
      <p className="tb-tiny">{_t("Суммы остаются на этом телефоне.")}</p>
      <AskNote onAsk={onAsk} t={_t("О долгах клиентов и нисабе по серебру мнения разные.")} />
    </>
  );
}

function DocForm({ s, state, onAsk }: { s: string; state?: AppState; onAsk: () => void }) {
  const d = DOC[s];
  const [v, setV] = useState<Record<string, string>>(() => rd<Record<string, Record<string, string>>>(K_DOCS, {})[s] ?? {});
  const set = (k: string, x: string) => setV((o) => { const n = { ...o, [k]: x.slice(0, 300) }; wr(K_DOCS, { ...rd<Record<string, unknown>>(K_DOCS, {}), [s]: n }); return n; });
  const cur = v.cur || state?.sadaqa?.cur || '€', pa = parseFloat((v.pa ?? '').replace(',', '.')) || 0, wrong = badTerm(s, v.more), la = lossShare(v.ma, v.mb), over = pa > 100;
  const pay = payments(v.ma, v.mb, v.n), price = parseFloat((v.ma ?? '').replace(/\s/g, '').replace(',', '.')) || 0;
  const tooMuch = s === 'instal' && price > 0 && pay.rest === 0;
  const show = { ...v, when: v.when ? new Date(`${v.when}T12:00`).toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' }) : '' };
  const text = docText(s, show, EN, cur), stop = Boolean(wrong) || over || tooMuch;
  return (
    <>
      <h1 className="tb-h1">{L(d.t)}</h1>
      <p className="tb-tiny">{_t("Заполни, что знаешь. Пустое останется чертой, его можно вписать от руки.")}</p>
      {d.f.map(([k, t, kind]) => {
        const sum = kind === 'sum';
        return (
          <label key={k} className="isb-f"><span>{L(t)}{sum ? `, ${cur}` : ''}</span>
            {kind === 'free' || kind === 'text' ? <textarea rows={2} value={v[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
              : <input type={kind === 'date' ? 'date' : 'text'} inputMode={sum || kind === 'pct' ? 'decimal' : kind === 'int' ? 'numeric' : undefined} value={v[k] ?? ''} onChange={(e) => set(k, sum || kind === 'pct' ? onlyNum(e.target.value) : kind === 'int' ? e.target.value.replace(/\D/g, '').slice(0, 3) : e.target.value)} />}
          </label>
        );
      })}
      <div className="isb-f"><span>{_t("Валюта")}</span><CurPick cur={cur} set={(c) => set('cur', c)} /></div>
      {over && <div className="isb-box no" role="alert"><b>{_t("Доля больше 100%")}</b></div>}
      {tooMuch && <div className="isb-box no" role="alert"><b>{_t("Первый платёж не меньше всей цены")}</b><p>{_t("Тогда это не рассрочка. Проверь суммы.")}</p></div>}
      {wrong && <div className="isb-box no" role="alert"><b>{_t("Так писать нельзя")}</b><p>{L(wrong)}</p></div>}
      {s === 'partner' && la !== null && <div className="isb-box yes"><b>{_t("Убыток делится по вкладу")}</b><p>{_tj("{0}% и {1}%. Другой делёж убытка записать нельзя.", la, Math.round((100 - la) * 10) / 10)}</p></div>}
      {s === 'partner' && la !== null && pa > 0 && !over && pa !== la && <div className="tb-note"><b>{_t("Учёные расходятся")}</b><br />{_t("Прибыль не по вкладу допускают ханафиты и ханбалиты. Маликиты и шафииты делят её только по вкладу. Кто не работает, не берёт больше доли своего вклада.")}</div>}
      <div className="tb-lbl">{_t("Черновик")}</div>
      <pre className="isb-doc">{text}</pre>
      <div className="tb-r2"><SendBtn text={text} label={_t("Отправить партнёру")} off={stop} />
        <button type="button" className="tb-wh" onClick={() => { setV({}); const a = rd<Record<string, unknown>>(K_DOCS, {}); delete a[s]; wr(K_DOCS, a); }}>{_t("Очистить")}</button></div>
      <p className="tb-tiny">{_t("Черновик хранится только на этом телефоне.")}</p>
      <AskNote onAsk={onAsk} t={_t("Это черновик. До подписи покажи его юристу в своей стране.")} />
    </>
  );
}

/** «Подготовить вопрос»: the facts a scholar or a lawyer asks for anyway, as one text to send. */
function AskForm({ s }: { s?: string }) {
  const c = s ? CARD[s] : undefined;
  const [v, setV] = useState<Record<string, string>>(() => ({ ...rd<Record<string, string>>(K_ASK, {}), ...(c ? { q: L(c.ask) } : {}) }));
  const set = (k: string, x: string) => setV((o) => { const n = { ...o, [k]: x.slice(0, 1200) }; wr(K_ASK, n); return n; });
  const F: [string, string, string, number][] = [
    ['what', _t("Что происходит"), _t("Кто участвует, что продают или покупают"), 3], ['terms', _t("О чём договорились"), _t("Цена, срок, проценты, пеня, кто чем рискует"), 3],
    ['where', _t("Страна"), '', 1], ['q', _t("Мой вопрос"), '', 2],
  ];
  const text = [_t("Ассаляму алейкум! Прошу помочь разобраться со сделкой."), c ? _tj("Тема: {0}", L(c.t)) : '', ...F.filter(([k]) => v[k]?.trim()).map(([k, t]) => `${t}: ${v[k].trim()}`)].filter(Boolean).join('\n\n');
  return (
    <>
      <h1 className="tb-h1">{_t("Подготовить вопрос")}</h1>
      <p className="tb-tiny">{_t("Чем точнее вопрос, тем точнее ответ. Заполни и отправь учёному, имаму или юристу.")}</p>
      {F.map(([k, t, ph, rows]) => <label key={k} className="isb-f"><span>{t}</span>{rows > 1 ? <textarea rows={rows} value={v[k] ?? ''} placeholder={ph} onChange={(e) => set(k, e.target.value)} /> : <input value={v[k] ?? ''} onChange={(e) => set(k, e.target.value)} />}</label>)}
      <SendBtn text={text} label={_t("Отправить вопрос")} off={!v.what?.trim() || !v.q?.trim()} />
      <p className="tb-tiny">{_t("Мы этот текст не получаем: ты сам выбираешь, кому его отправить.")}</p>
    </>
  );
}

function Deal({ open, onAsk }: { open: (s: string) => void; onAsk: () => void }) {
  const [a, setA] = useState<Record<string, string>>({});
  const n = DEAL.filter((d) => a[d.id]).length, risks = DEAL.filter((d) => a[d.id] === d.bad || a[d.id] === 'dk'), done = n === DEAL.length;
  const res = useRef<HTMLDivElement>(null);
  useEffect(() => { if (done) res.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [done]);
  return (
    <>
      <h1 className="tb-h1">{_t("Проверка сделки")}<small>{_tj("{0} из {1}", n, DEAL.length)}</small></h1>
      {DEAL.map((d) => (
        <div key={d.id} className="tb-card isb-q5"><p>{L(d.q)}</p>
          <div className="tb-qr" role="group" aria-label={L(d.q)}>{([['yes', _t("Да")], ['no', _t("Нет")], ...(d.na ? [['na', L(d.na)]] : []), ['dk', _t("Не знаю")]] as [string, string][]).map(([v, t]) => <button key={v} type="button" className={v === d.bad || v === 'dk' ? 'bad' : ''} aria-pressed={a[d.id] === v} onClick={() => setA((x) => ({ ...x, [d.id]: v }))}>{t}</button>)}</div>
        </div>
      ))}
      <div ref={res} className="isb-res" aria-live="polite">
        {done && !risks.length && <div className="isb-box yes"><b>{_t("По этим вопросам помех не видно")}</b><p>{_t("Запишите условия и сверьте их ещё раз перед оплатой.")}</p></div>}
        {done && risks.length > 0 && <div className="tb-note"><b>{risks.length === 1 ? _t("Одно место стоит исправить") : _tj("Мест, которые стоит исправить: {0}", risks.length)}</b></div>}
        {done && risks.map((d) => (
          <section key={d.id}>
            <h2 className="tb-h2">{a[d.id] === 'dk' ? _tj("Сначала узнай: {0}", L(d.q)) : L(d.t)}</h2><p className="isb-p">{L(d.d)}</p>
            <Said ids={[d.say]} /><div className="tb-lbl">{_t("Как исправить")}</div><Steps l={d.fix} />
            {d.card && <button type="button" className="tb-row" onClick={() => open(d.card!)}><span>{L(CARD[d.card].t)}</span><em>›</em></button>}
          </section>
        ))}
        {done && <><AskNote onAsk={onAsk} /><button type="button" className="tb-wh" onClick={() => { setA({}); window.scrollTo(0, 0); }}>{_t("Проверить другую сделку")}</button></>}
      </div>
    </>
  );
}

export function BusinessApp({ back, onExit, state, update, onAsk, onMentor, k }: { back?: string; onExit?: () => void; state?: AppState; update?: Upd; onAsk?: (q?: string) => void; onMentor?: () => void; k?: string }) {
  const [st, setSt] = useState<View[]>(() => first(k));
  const cur = st[st.length - 1];
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState(readSaved);
  const ys = useRef<number[]>([]);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { track('business', 'home'); }, []);
  const show = () => { if (onExit) window.scrollTo(0, 0); else top.current?.scrollIntoView({ block: 'start' }); };
  const go = (v: View) => { ys.current.push(window.scrollY); setSt((l) => [...l, v]); setTimeout(show, 0); };
  const pop = () => { if (st.length < 2) { onExit?.(); return; } const y = ys.current.pop() ?? 0; setSt((l) => l.slice(0, -1)); setTimeout(() => window.scrollTo(0, y), 0); };
  const open = (s: string) => go({ v: 'card', s });
  const save = (s: string) => { const l = saved.includes(s) ? saved.filter((x) => x !== s) : [s, ...saved]; setSaved(l); wr(K_SAVED, l); };
  const row = (s: string) => <button key={s} type="button" className="tb-row" onClick={() => open(s)}><i className="tb-ri"><Li k={CARD[s].ic} s={20} /></i><span>{L(CARD[s].t)}</span><em>›</em></button>;
  const line = (t: string, e: string, v: View) => <button type="button" className="tb-row" onClick={() => go(v)}><span>{t}</span><em>{e ? `${e} ›` : '›'}</em></button>;
  const share = (s: string): ShareSpec => { const c = CARD[s], t = L(c.t); return { s: 'business', k: s, sec: 'business', noPic: true, noName: true, kick: _t("Исламский бизнес"), foot: t, body: <><b className="sv-pc-h">{t}</b><small>{L(SAID[c.say[0]].t)}</small></>, text: _tj("{0}: что можно по исламу, чего нельзя и как сделать правильно:", t) }; };
  const mentor = <><i className="tb-ri"><Li k="people" s={20} /></i><span>{_t("Наставник")}<small>{_t("Составит план на неделю и напомнит о делах")}</small></span><em>›</em></>;
  const tool = (x: string) => (x === 'zakat' ? line(_t("Закят с бизнеса"), _t("посчитать"), { v: 'zakat' }) : x === 'deal' ? line(_t("Проверить сделку"), _t("5 вопросов"), { v: 'deal' }) : x.startsWith('doc:') ? line(_t("Черновик договора"), L(DOC[x.slice(4)].t).toLowerCase(), { v: 'doc', s: x.slice(4) }) : row(x));

  let body: React.ReactNode;
  if (cur.v === 'home') {
    const f = q.trim(), r = f.length > 2 ? findBiz(f) : null;
    body = (
      <>
        <h1 className="tb-h1">{_t("Что решаешь?")}</h1>
        <input className="ct-find tb-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("«клиент не платит», «взять кредит»")} aria-label={_t("Найти ситуацию")} />
        {r ? (r.length ? <div className="tb-list">{r.map((c) => row(c.s))}</div> : <><p className="tb-tiny">{_t("Такой карточки пока нет. Попробуй другое слово или подготовь вопрос учёному.")}</p>{line(_t("Подготовить вопрос"), '', { v: 'ask' })}</>)
          : <div className="tb-tl">{TILES.map(([s, t]) => <button key={s} type="button" onClick={() => open(s)}><Li k={CARD[s].ic} s={27} /><b>{L(t ?? CARD[s].t)}</b></button>)}</div>}
        <button type="button" className="tb-sos isb-deal" onClick={() => go({ v: 'deal' })}><Li k="scale" /><span><b>{_t("Проверить сделку")}</b><small>{_t("5 вопросов, около минуты")}</small></span><em>›</em></button>
        <div className="tb-list">
          {line(_t("Все ситуации"), String(CARDS.length), { v: 'all' })}
          {line(_t("Закят с бизнеса"), _t("посчитать"), { v: 'zakat' })}
          {line(_t("Черновики договоров"), String(DOCS.length), { v: 'docs' })}
          {line(_t("Правда ли это хадис?"), '', { v: 'claims' })}
          {saved.length > 0 && line(_t("Сохранённое"), String(saved.length), { v: 'saved' })}
        </div>
        <div className="tb-lbl">{_t("Кто поможет")}</div>
        <div className="tb-list">
          <button type="button" className="tb-row" onClick={() => go({ v: 'cons' })}><i className="tb-ri"><Li k="chat" s={20} /></i><span>{_t("Консультанты")}<small>{_t("Платный разбор твоей сделки")}</small></span><em>{_t("скоро ›")}</em></button>
          {onMentor ? <button type="button" className="tb-row" onClick={onMentor}>{mentor}</button> : <a className="tb-row" href={`${pre()}/mentor`}>{mentor}</a>}
        </div>
        <p className="isb-paid">{LATER_PAID()}</p>
        <AskNote />
      </>
    );
  } else if (cur.v === 'all') {
    body = <><h1 className="tb-h1">{_t("Все ситуации")}</h1>{GROUPS.map(([g, ru, en]) => <section key={g}><div className="tb-lbl">{EN ? en : ru}</div><div className="tb-list">{CARDS.filter((c) => c.g === g).map((c) => row(c.s))}</div></section>)}</>;
  } else if (cur.v === 'saved') {
    body = <><h1 className="tb-h1">{_t("Сохранённое")}</h1>{saved.length ? <div className="tb-list">{saved.map(row)}</div> : <p className="tb-tiny">{_t("Здесь пока пусто.")}</p>}<p className="tb-tiny">{_t("Хранится только на этом телефоне, больше никто этого не видит.")}</p></>;
  } else if (cur.v === 'deal') {
    body = <Deal open={open} onAsk={() => go({ v: 'ask' })} />;
  } else if (cur.v === 'zakat') {
    body = <BizZakat state={state} update={update} onAsk={() => go({ v: 'ask', s: 'zakyat' })} />;
  } else if (cur.v === 'docs') {
    body = <><h1 className="tb-h1">{_t("Черновики договоров")}</h1><div className="tb-list">{DOCS.map((d) => <button key={d.s} type="button" className="tb-row" onClick={() => go({ v: 'doc', s: d.s })}><i className="tb-ri"><Li k={d.ic} s={20} /></i><span>{L(d.t)}<small>{L(d.l)}</small></span><em>›</em></button>)}</div><AskNote t={_t("Это черновик. До подписи покажи его юристу в своей стране.")} /></>;
  } else if (cur.v === 'doc') {
    const s = cur.s; body = <DocForm key={s} s={s} state={state} onAsk={() => go({ v: 'ask', s: DOC[s].card })} />;
  } else if (cur.v === 'ask') {
    body = <AskForm s={cur.s} />;
  } else if (cur.v === 'cons') {
    body = (
      <>
        <h1 className="tb-h1">{_t("Консультанты")}<small>{_t("скоро")}</small></h1>
        <div className="tb-card"><p className="isb-p">{_t("Знающий человек разберёт именно твою сделку. Эти консультации будут платными, цену увидишь до записи.")}</p></div>
        <p className="isb-p">{_t("Пока их нет, подготовь вопрос и отправь его учёному, имаму или юристу, которому доверяешь.")}</p>
        <button type="button" className="tb-gold" onClick={() => go({ v: 'ask' })}>{_t("Подготовить вопрос")}</button>
      </>
    );
  } else if (cur.v === 'claims') {
    body = <><h1 className="tb-h1">{_t("Правда ли это хадис?")}</h1>{CLAIMS.map((x) => <div key={x.t[0]} className="tb-card tb-v"><p>{L(x.t)}</p><Grd g={x.g} /><small>{L(x.d)}</small></div>)}<AskNote /></>;
  } else if (cur.v === 'card') {
    const c = CARD[cur.s], on = saved.includes(c.s);
    body = (
      <>
        <h1 className="tb-h1">{L(c.t)}<button type="button" className={`tb-save${on ? ' on' : ''}`} aria-pressed={on} aria-label={on ? _t("Убрать из сохранённого") : _t("Сохранить")} onClick={() => save(c.s)}><Li k="save" s={22} /></button></h1>
        <Said ids={c.say} />
        <Box c="yes" t={_t("Можно")} l={c.yes} /><Box c="no" t={_t("Нельзя")} l={c.no} />
        {c.note && <div className="tb-note"><b>{c.note[EN]}</b> {c.note[EN + 2]}</div>}
        {c.dis && <Opinions d={c.dis} />}
        <div className="tb-lbl">{_t("Что сделать")}</div><Steps l={c.do} />
        {c.go && <div className="tb-list">{c.go.map((x) => <div key={x}>{tool(x)}</div>)}</div>}
        {c.src.length > 0 && <p className="tb-tiny isb-src">{_t("Правила взяты отсюда:")} {c.src.map((x, n) => <span key={x}>{n > 0 && '; '}{SRC[x].u ? <a href={SRC[x].u} target="_blank" rel="noopener noreferrer">{L(SRC[x].t)}</a> : L(SRC[x].t)}</span>)}.</p>}
        <AskNote onAsk={() => go({ v: 'ask', s: c.s })} />
        <div className="tb-r2"><ShareBtn spec={share(c.s)} label={_t("Поделиться")} cls="tb-gold" />
          {onAsk ? <button type="button" className="tb-wh" onClick={() => onAsk(_tj("Открыта карточка «{0}» в «Исламском бизнесе». Помоги разобраться, что делать.", L(c.t)))}>{_t("Спросить помощника")}</button> : <a className="tb-wh" href={`${pre()}/ask`}>{_t("Спросить помощника")}</a>}</div>
      </>
    );
  }
  return (
    <div ref={top} className={`${onExit ? 'page ' : ''}tb isb${cur.v === 'zakat' ? ' dk' : ''}`}>
      {(onExit || st.length > 1) && <button type="button" className="link-btn pro-back tb-back" onClick={pop}>{st.length > 1 ? _t("← Назад") : back}</button>}
      {body}
    </div>
  );
}
