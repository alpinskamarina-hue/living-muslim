// «Корзина»: a shopping trip with a budget. Budget bar, items with − and +, deals, voice or manual entry, a warning with
// what to put back, the total with rounding up for sadaqa, a list made in advance and the month's spending.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ic } from './LIcon';
import type { AppState, BasketItem, BasketState, BasketTrip, Goal } from '../types';
import {
  basketOf, patchBasket, lineTotal, lineFull, tripSums, DEALS, dealLabel, CATS, OTHER, catOf, guessCat, catIc,
  parseSaid, toPutBack, roundUps, monthSum, monthTrips, prevYm, money, r2, MARKET_DUA,
} from '../basket';
import { sadaqaOf } from './Sadaqa';
import { listen, sttAvailable, type Listening } from '../speech';
import { _t, _tj, isEn, LOC } from '../i18n';
import { track } from '../usage';
import { uid } from '../store';
import { shrink } from '../foodphoto';
import { readPrice, readReceipt, compare, type ReceiptResult } from '../basketAi';
import { makeDetector, validCode } from '../barcode';
import { checkProduct, findProduct, mineHalal, optsOf, type HProduct } from '../halal';
import { sharedOf } from '../halalCloud';
import { shareCreate, shareJoin, shareSync, shareLeave, shareLink, shareSignedIn, mergeShared, myName, myUid, type ShareErr, type ShareInfo } from '../basketCloud';
import { signInUrl } from '../auth';
import { openSignIn } from '../emailAsk';

interface Props { state: AppState; update: (fn: (s: AppState) => AppState) => void; today: string; onExit: () => void; joinCode?: string; /** On its own page (/basket): no ✕. */ page?: boolean }

const BUDGETS = [20, 30, 50, 100];
const MONTHS_RU = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monShort = (ym: string) => (isEn ? MONTHS_EN : MONTHS_RU)[Number(ym.slice(5, 7)) - 1];
const monLong = (ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString(LOC, { month: 'long', year: 'numeric' });
const numIn = (v: string) => { const n = Number(v.replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : NaN; };
const key = (name: string) => name.trim().toLowerCase();
/** A list line «Финики» is covered by «Финики Medjool» in the basket. */
const covers = (listName: string, itemName: string) => { const l = key(listName), i = key(itemName); return Boolean(l) && (i === l || i.startsWith(l + ' ')); };

/** The trip as a message for WhatsApp or Telegram: what was bought, the total against the budget, discounts and sadaqa. */
function tripText(t: BasketTrip, cur: string, sadaqa?: number) {
  const sums = tripSums(t.items);
  const total = t.total ?? sums.total, saved = t.saved ?? sums.saved;
  const day = new Date(t.at ?? Date.parse(t.date)).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
  const lines = t.items.map((it) => `• ${it.name}${it.qty > 1 ? ` ×${it.qty}` : ''} — ${money(lineTotal(it), cur)}${it.deal ? ` (${dealLabel(it)})` : ''}`);
  const sq = sadaqa ?? t.sadaqa ?? 0;
  return [
    `🛒 ${_t("Покупки")} · ${t.shop || _t("магазин")} · ${day}`,
    ...lines,
    '',
    total <= t.budget ? _tj("Итого {0} из бюджета {1} ✓", money(total, cur), money(t.budget, cur)) : _tj("Итого {0}, бюджет {1}", money(total, cur), money(t.budget, cur)),
    ...(saved > 0 ? [_tj("Скидки сэкономили {0}", money(saved, cur))] : []),
    ...(sq > 0 ? [_tj("Садака округлением {0} 🤲", money(sq, cur))] : []),
    '',
    _tj("Считаю покупки в Living Muslim: {0}", `${location.origin}/app/`),
  ].join('\n');
}
/** Share sheet on the phone, or copy when there is none. */
async function shareText(text: string): Promise<'shared' | 'copied' | 'cancel'> {
  try { if (navigator.share) { await navigator.share({ text }); return 'shared'; } } catch { return 'cancel'; }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'cancel'; }
}
function ShareTrip({ trip, cur, sadaqa, cls = 'ghost-btn' }: { trip: BasketTrip; cur: string; sadaqa?: number; cls?: string }) {
  const [st, setSt] = useState<'' | 'shared' | 'copied'>('');
  const go = async () => {
    track('basket', 'share_trip');
    const r = await shareText(tripText(trip, cur, sadaqa));
    if (r !== 'cancel') { setSt(r); setTimeout(() => setSt(''), 2500); }
  };
  return <button type="button" className={`${cls} bk-share-trip`} disabled={!trip.items.length} onClick={() => void go()}><Ic e="📤" cls="lead" />{st === 'copied' ? _t("Скопировано, вставьте в чат") : st === 'shared' ? _t("Отправлено") : _t("Поделиться покупками")}</button>;
}

type Draft = { id?: string; name: string; price: string; qty: number; deal?: BasketItem['deal']; pct: string; cat?: string; planned?: boolean; listId?: string; code?: string; hv?: BasketItem['hv']; old?: number; img?: string };
const emptyDraft = (): Draft => ({ name: '', price: '', qty: 1, pct: '', planned: false });

export function Basket({ state, update, today, onExit, joinCode, page }: Props) {
  const b = basketOf(state);
  const [tab, setTab] = useState<'trip' | 'list' | 'month'>(joinCode ? 'list' : 'trip');
  const set = (fn: (x: BasketState) => Partial<BasketState>) => update((s) => patchBasket(s, fn));
  const sync = useShareSync(state, update);

  return (
    <div className="sess light-sess bk">
      <div className="sess-top">
        {!page && <button type="button" className="icon-btn" onClick={onExit} aria-label={_t("Выйти")}><Ic e="✕" /></button>}
        <div><b>{_t("Корзина")}</b><small>{b.trip ? _tj("{0} · бюджет {1}", b.trip.shop || _t("Магазин"), money(b.trip.budget, b.cur)) : _t("Покупки с бюджетом: всегда видно, сколько выйдет на кассе")}</small></div>
      </div>
      <div className="seg">
        {([['trip', b.trip ? _t("Поход") : _t("В магазин")], ['list', b.list.filter((x) => !x.got).length ? _tj("Список · {0}", b.list.filter((x) => !x.got).length) : _t("Список")], ['month', _t("Месяц")]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div className="h-wrap">
        {tab === 'trip' && (b.trip ? <Trip b={b} trip={b.trip} set={set} update={update} today={today} madhab={state.settings.madhab} /> : <Start b={b} set={set} today={today} />)}
        {tab === 'list' && <ListTab b={b} set={set} state={state} update={update} sync={sync} joinCode={joinCode} />}
        {tab === 'month' && <Month b={b} set={set} today={today} state={state} update={update} />}
      </div>
    </div>
  );
}

// ---------- start ----------
function Start({ b, set, today }: { b: BasketState; set: (fn: (x: BasketState) => Partial<BasketState>) => void; today: string }) {
  const [budget, setBudget] = useState(b.budget);
  const [own, setOwn] = useState(BUDGETS.includes(b.budget) ? '' : String(b.budget));
  const [shop, setShop] = useState(b.shops[0] ?? '');
  const open = b.list.filter((x) => !x.got);
  const est = r2(open.reduce((a, x) => a + (b.prices[key(x.name)] ?? 0) * x.qty, 0));
  const last = b.history[0];
  const go = () => {
    const bud = own ? numIn(own) : budget;
    if (!(bud > 0)) return;
    track('basket', 'start');
    const sh = shop.trim().slice(0, 40);
    set((x) => ({
      budget: bud,
      shops: sh ? [sh, ...x.shops.filter((v) => v !== sh)].slice(0, 6) : x.shops,
      trip: { id: uid(), date: today, shop: sh, budget: bud, items: [] },
    }));
  };
  // Right after «Завершить поход»: the result and a way to send it to the family.
  const fresh = last && last.at && Date.now() - last.at < 3 * 3600e3 ? last : null;
  return (
    <>
      {fresh && (
        <div className="h-card bk-done">
          <div className="meal-h"><span><b>{_t("Поход завершён ✓")}</b><small>{_tj("{0}: {1} из {2}{3}", fresh.shop || _t("магазин"), money(fresh.total ?? 0, b.cur), money(fresh.budget, b.cur), fresh.sadaqa ? _tj(" · садака {0}", money(fresh.sadaqa, b.cur)) : '')}</small></span></div>
          <ShareTrip trip={fresh} cur={b.cur} cls="pri-btn" />
        </div>
      )}
      <div className="h-card">
        <small>{_t("Бюджет на этот раз")}</small>
        <b className="h-big sm">{money(own ? numIn(own) || 0 : budget, b.cur)}</b>
        <div className="choices">
          {BUDGETS.map((v) => <button key={v} type="button" aria-pressed={!own && budget === v} onClick={() => { setBudget(v); setOwn(''); }}>{money(v, b.cur).replace('.00', '')}</button>)}
          <input className="bk-own" type="number" inputMode="decimal" min="1" placeholder={_t("своя")} value={own} onChange={(e) => setOwn(e.target.value)} aria-label={_t("Своя сумма")} />
        </div>
      </div>
      <div className="h-card">
        <label className="field bk-field">{_t("Магазин")}
          <input value={shop} maxLength={40} onChange={(e) => setShop(e.target.value)} placeholder={_t("Например, Lidl у дома")} />
        </label>
        {b.shops.length > 0 && <div className="choices">{b.shops.map((v) => <button key={v} type="button" aria-pressed={shop === v} onClick={() => setShop(v)}>{v}</button>)}</div>}
        <div className="meal-h bk-sw"><span><b>{_t("Дуа при входе на рынок")}</b><small>{_t("Показать в начале похода")}</small></span>
          <label className="switch"><input type="checkbox" checked={b.dua} onChange={(e) => set(() => ({ dua: e.target.checked }))} /><span /></label>
        </div>
        {open.length > 0 && (
          <div className="meal-h bk-sw"><span><b>{_tj("Взять из списка: {0}", open.length)}</b><small>{est > 0 ? _tj("примерно {0} по прошлым ценам", money(est, b.cur)) : _t("товары будут под рукой в корзине")}</small></span>
            <label className="switch"><input type="checkbox" checked={b.useList} onChange={(e) => set(() => ({ useList: e.target.checked }))} /><span /></label>
          </div>
        )}
        <div className="meal-h bk-sw"><span><b>{_t("Валюта")}</b></span>
          <select value={b.cur} onChange={(e) => set(() => ({ cur: e.target.value }))}>
            {['€', '$', '£', '₽', '₸', _t("сум"), '₺', 'AED', 'SAR', 'zł', 'лв'].map((c) => <option key={c} value={c}>{isEn && c === 'лв' ? 'BGN' : c}</option>)}
          </select>
        </div>
      </div>
      <button type="button" className="pri-btn bk-big" onClick={go}><Ic e="🛒" cls="lead" />{_t("Начать покупки")}</button>
      {last && !fresh && <p className="tiny bk-c">{_tj("Прошлый раз: {0}, {1} из {2}", last.shop || _t("магазин"), money(last.total ?? 0, b.cur), money(last.budget, b.cur))}</p>}
    </>
  );
}

// ---------- the trip ----------
function Trip({ b, trip, set, update, today, madhab }: { b: BasketState; trip: BasketTrip; set: (fn: (x: BasketState) => Partial<BasketState>) => void; update: Props['update']; today: string; madhab: 'hanafi' | 'shafi' }) {
  const sums = tripSums(trip.items);
  const left = r2(trip.budget - sums.total);
  const pct = sums.total / Math.max(0.01, trip.budget);
  const level = pct > 1 ? 'over' : pct >= 0.9 ? 'warn' : '';
  const [draft, setDraft] = useState<Draft | null>(null);
  const [overOpen, setOverOpen] = useState(false);
  const [finish, setFinish] = useState(false);
  const [duaOpen, setDuaOpen] = useState(() => b.dua && trip.items.length === 0);
  const [editBud, setEditBud] = useState<string | null>(null);
  const [voice, setVoice] = useState<{ text: string; l: Listening | null } | null>(null);
  const [busy, setBusy] = useState<{ what: 'price' | 'code'; img?: string; err?: string } | null>(null);
  const [scan, setScan] = useState(false);
  const camIn = useRef<HTMLInputElement>(null);
  const wasOver = useRef(pct > 1);
  // Crossing the budget opens the sheet once; it opens again only after going back under and over again.
  useEffect(() => {
    if (pct > 1 && !wasOver.current) setOverOpen(true);
    wasOver.current = pct > 1;
  }, [pct]);

  const setTrip = (fn: (t: BasketTrip) => Partial<BasketTrip>) => set((x) => (x.trip ? { trip: { ...x.trip, ...fn(x.trip) } } : {}));
  const setQty = (id: string, d: number) => setTrip((t) => ({ items: t.items.map((it) => (it.id === id ? { ...it, qty: Math.max(1, it.qty + d) } : it)) }));
  const remove = (ids: string[]) => setTrip((t) => ({ items: t.items.filter((it) => !ids.includes(it.id)) }));
  const listLeft = b.useList ? b.list.filter((x) => !x.got && !trip.items.some((it) => it.planned && covers(x.name, it.name))) : [];

  const save = (d: Draft) => {
    const price = numIn(d.price);
    if (!d.name.trim() || !(price >= 0) || Number.isNaN(price)) return;
    const it: BasketItem = {
      id: d.id ?? uid(), name: d.name.trim().slice(0, 60), price: r2(price), qty: Math.max(1, d.qty),
      ...(d.deal ? { deal: d.deal } : {}), ...(d.deal === 'pct' ? { pct: Math.min(90, Math.max(1, numIn(d.pct) || 0)) } : {}),
      ...(d.cat ? { cat: d.cat } : {}), ...(d.code ? { code: d.code } : {}), ...(d.hv ? { hv: d.hv } : {}), ...(d.planned || b.list.some((l) => !l.got && covers(l.name, d.name)) ? { planned: true } : {}),
    };
    if (!d.id) track('basket', 'item');
    setTrip((t) => ({ items: d.id ? t.items.map((x) => (x.id === d.id ? it : x)) : [...t.items, it] }));
    setDraft(null);
  };

  const startVoice = () => {
    const lang = isEn ? 'en-GB' : 'ru-RU';
    const l = listen(lang, (t) => setVoice((v) => (v ? { ...v, text: t } : v)), (t) => {
      setVoice(null);
      if (!t) return;
      const p = parseSaid(t);
      const known = b.prices[key(p.name)];
      setDraft({ ...emptyDraft(), name: p.name, price: p.price !== undefined ? String(p.price) : known ? String(known) : '', qty: p.qty });
    });
    setVoice({ text: '', l });
  };

  const onPriceFile = async (f?: File) => {
    if (!f) return;
    setBusy({ what: 'price' });
    let data = '', url = '';
    try { ({ data, url } = await shrink(f, 1024)); } catch { setBusy({ what: 'price', err: _t("Не получилось открыть фото") }); return; }
    setBusy({ what: 'price', img: url });
    const r = await readPrice(data);
    if (!r.ok) { setBusy({ what: 'price', img: url, err: r.why === 'unreadable' ? r.reason || _t("Цену на фото не видно") : failText(r.why) }); return; }
    setBusy(null);
    track('basket', 'price');
    setDraft({ ...emptyDraft(), name: r.name, price: String(r.price), deal: r.deal, pct: r.pct ? String(r.pct) : '', old: r.old > r.price ? r.old : undefined, img: url });
  };
  const onCode = async (code: string) => {
    setScan(false);
    setBusy({ what: 'code' });
    const ac = new AbortController();
    const t = window.setTimeout(() => ac.abort(), 10000);
    const [r, sh] = await Promise.all([findProduct(code, ac.signal), sharedOf(code, ac.signal).catch(() => null)]);
    window.clearTimeout(t);
    let p: HProduct | null = r.ok ? r.p : null;
    if (sh) {
      if (!p && (sh.name || sh.ingredients)) p = { code, n: sh.name || _t("Товар без названия"), ing: sh.ingredients || undefined, label: false, t: Date.now() };
      if (p && !p.ing && sh.ingredients) p = { ...p, ing: sh.ingredients };
      if (p && sh.ok === true && sh.signs > 0) p = { ...p, label: true };
    }
    setBusy(null);
    track('basket', 'scan');
    const price = b.prices[code] ?? (p ? b.prices[key(p.n)] : undefined);
    if (!p) { setDraft({ ...emptyDraft(), code, hv: 'unknown', price: price ? String(price) : '' }); return; }
    const c = checkProduct(p, optsOf(madhab), mineHalal(code));
    setDraft({ ...emptyDraft(), name: p.n.slice(0, 60), code, hv: c.verdict, price: price ? String(price) : '' });
  };

  const fromList = (x: BasketState['list'][number]) => {
    const known = b.prices[key(x.name)];
    setDraft({ ...emptyDraft(), name: x.name, qty: x.qty, price: known ? String(known) : '', planned: true, listId: x.id });
  };

  if (finish) return <Finish b={b} trip={trip} set={set} update={update} today={today} onBack={() => setFinish(false)} />;

  return (
    <>
      {duaOpen && (
        <div className="bk-dua">
          <div className="bk-dua-h"><b>{_t("Дуа при входе на рынок")}</b><button type="button" className="icon-btn" onClick={() => setDuaOpen(false)} aria-label={_t("Закрыть")}><Ic e="✕" /></button></div>
          <p className="bk-ar" lang="ar" dir="rtl">{MARKET_DUA.ar}</p>
          <small className="bk-trl">{MARKET_DUA.tr}</small>
          <small>{_t("«Нет божества, кроме Аллаха, Единого, нет у Него сотоварища. Ему принадлежит власть и Ему хвала. Он оживляет и умерщвляет, и Он Живой, не умирает. В Его руке благо, и Он над всем мощен». ат-Тирмизи, 3428; Ибн Маджа, 2235")}</small>
        </div>
      )}

      <button type="button" className={`bk-bud ${level}`} onClick={() => (level === 'over' ? setOverOpen(true) : setEditBud(String(trip.budget)))}>
        <small>{level === 'over' ? _t("Бюджет превышен") : _tj("Потрачено из {0}", money(trip.budget, b.cur))}</small>
        <b>{money(sums.total, b.cur)} <span>{left >= 0 ? _tj("осталось {0}", money(left, b.cur)) : _tj("на {0} больше", money(-left, b.cur))}</span></b>
        <i className="bk-bar"><i style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }} /></i>
        <span className="bk-bud-r"><span>{sums.saved > 0 ? _tj("Скидки сэкономили {0}", money(sums.saved, b.cur)) : _t("Нажми, чтобы изменить бюджет")}</span><span>{Math.round(pct * 100)}%</span></span>
      </button>
      {level === 'warn' && <p className="tiny bk-c bk-warn">{_tj("Почти у лимита: осталось {0}", money(left, b.cur))}</p>}

      {editBud !== null && (
        <div className="task-add">
          <input type="number" inputMode="decimal" autoFocus value={editBud} onChange={(e) => setEditBud(e.target.value)} aria-label={_t("Бюджет")} />
          <button type="button" className="pri-btn" onClick={() => { const v = numIn(editBud); if (v > 0) setTrip(() => ({ budget: v })); setEditBud(null); }}>OK</button>
        </div>
      )}

      {listLeft.length > 0 && (
        <div className="bk-from">
          <small>{_tj("Из списка, осталось {0}:", listLeft.length)}</small>
          <div className="choices">{listLeft.map((x) => <button key={x.id} type="button" onClick={() => fromList(x)}>＋ {x.name}{x.qty > 1 ? ` ×${x.qty}` : ''}</button>)}</div>
        </div>
      )}

      {trip.items.length === 0 ? (
        <div className="bk-empty"><Ic e="🛒" /><b>{_t("Корзина пока пуста")}</b><small>{_t("Добавляй товар, как только кладёшь его в корзину: голосом или вручную")}</small></div>
      ) : (
        <div className="bk-items">
          {trip.items.map((it) => {
            const dl = dealLabel(it);
            return (
              <div key={it.id} className="bk-it">
                <span className="bk-e"><Ic e={catIc(it)} /></span>
                <button type="button" className="bk-t" onClick={() => setDraft({ id: it.id, name: it.name, price: String(it.price), qty: it.qty, deal: it.deal, pct: it.pct ? String(it.pct) : '', cat: it.cat, planned: it.planned })}>
                  <b>{it.name}</b>
                  <small>{money(it.price, b.cur)}{dl && <em className="bk-tag">{dl}</em>}{it.planned && <em className="bk-tag ok">{_t("из списка")}</em>}{it.hv && <HvTag v={it.hv} />}</small>
                </button>
                <span className="bk-q">
                  <button type="button" onClick={() => (it.qty > 1 ? setQty(it.id, -1) : remove([it.id]))} aria-label={it.qty > 1 ? _t("Меньше") : _t("Убрать")}>{it.qty > 1 ? '−' : <Ic e="🗑" />}</button>
                  <b>{it.qty}</b>
                  <button type="button" onClick={() => setQty(it.id, 1)} aria-label={_t("Больше")}>+</button>
                </span>
                <span className="bk-pr">{money(lineTotal(it), b.cur)}{lineFull(it) > lineTotal(it) && <s>{money(lineFull(it), b.cur)}</s>}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="bsk-add">
        <button type="button" className="on" onClick={() => camIn.current?.click()}><Ic e="📷" /><span>{_t("Ценник")}</span></button>
        {sttAvailable() && <button type="button" onClick={startVoice}><Ic e="🎙" /><span>{_t("Голосом")}</span></button>}
        <button type="button" onClick={() => setScan(true)}><Ic e="▦" /><span>{_t("Штрихкод")}</span></button>
        <button type="button" onClick={() => setDraft(emptyDraft())}><Ic e="⌨" /><span>{_t("Вручную")}</span></button>
      </div>
      <input ref={camIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPriceFile(e.target.files?.[0]); e.target.value = ''; }} />

      {trip.items.length > 0 && <button type="button" className="gold-btn bk-big" onClick={() => setFinish(true)}>{_tj("К кассе · {0}", money(sums.total, b.cur))}</button>}
      <button type="button" className="link-btn bk-c" onClick={() => { if (!trip.items.length || confirmCancel()) set(() => ({ trip: null })); }}>{_t("Отменить поход")}</button>

      {voice && (
        <Sheet onClose={() => { voice.l?.abort(); setVoice(null); }}>
          <div className="bk-voice">
            <span className="bk-mic"><Ic e="🎙" /></span>
            <b>{voice.text || _t("Говори: «молоко 1,49, две штуки»")}</b>
            <small>{_t("Название, цена и сколько штук")}</small>
            <button type="button" className="pri-btn" onClick={() => voice.l?.stop()}>{_t("Готово")}</button>
          </div>
        </Sheet>
      )}

      {busy && (
        <Sheet onClose={() => setBusy(null)}>
          <div className="bk-voice">
            {busy.img ? <img className="bk-shot" src={busy.img} alt="" /> : <span className="bk-mic"><Ic e={busy.what === 'price' ? '📷' : '▦'} /></span>}
            <b>{busy.err ? busy.err : busy.what === 'price' ? _t("Читаю ценник…") : _t("Ищу товар…")}</b>
            {busy.err && (
              <div className="bk-btns">
                <button type="button" className="ghost-btn" onClick={() => { setBusy(null); camIn.current?.click(); }}>{_t("Ещё фото")}</button>
                <button type="button" className="pri-btn" onClick={() => { setBusy(null); setDraft(emptyDraft()); }}>{_t("Ввести вручную")}</button>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {scan && <ScanSheet onCode={onCode} onClose={() => setScan(false)} />}

      {draft && <ItemSheet draft={draft} cur={b.cur} onChange={setDraft} onSave={save} onClose={() => setDraft(null)} onDelete={draft.id ? () => { remove([draft.id!]); setDraft(null); } : undefined} />}

      {overOpen && level === 'over' && <OverSheet trip={trip} cur={b.cur} onKeep={() => setOverOpen(false)} onRemove={(ids) => { remove(ids); setOverOpen(false); }} />}
    </>
  );
}

const failText = (why: 'signin' | 'limit' | 'net' | 'busy' | 'nokey' | 'image') => ({
  signin: _t("Чтобы ИИ читал фото, войди в аккаунт: Профиль → Войти"),
  limit: _t("Фото на сегодня закончились. Завтра будет снова"),
  net: _t("Нет связи. Проверь интернет и попробуй ещё раз"),
  busy: _t("ИИ сейчас занят. Попробуй через минуту"),
  nokey: _t("ИИ пока не подключён"),
  image: _t("Не получилось отправить фото"),
})[why];

const HV: Record<NonNullable<BasketItem['hv']>, { t: () => string; c: string; line: () => string }> = {
  green: { t: () => _t("халяль"), c: 'ok', line: () => _t("Есть знак или сертификат халяль") },
  clean: { t: () => _t("без запрещённого"), c: 'ok', line: () => _t("В составе не нашли запрещённого (знака халяль нет)") },
  yellow: { t: () => _t("проверь состав"), c: '', line: () => _t("В составе есть сомнительное. Подробно: Сервисы → Халяль-сканер") },
  red: { t: () => _t("есть запрещённое"), c: 'bad', line: () => _t("В составе есть запрещённое. Подробно: Сервисы → Халяль-сканер") },
  unknown: { t: () => _t("состава нет"), c: 'grey', line: () => _t("Товара нет в базе, состав не проверен") },
};
function HvTag({ v }: { v: NonNullable<BasketItem['hv']> }) { return <em className={`bk-tag ${HV[v].c}`}>{HV[v].t()}</em>; }
function HvLine({ v }: { v: NonNullable<BasketItem['hv']> }) { return <div className={`bk-hv ${HV[v].c}`}><Ic e="☪" cls="lead" />{HV[v].line()}</div>; }

/** The camera with the barcode reader (the same reader as the Halal scanner), plus typing the number by hand. */
function ScanSheet({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [typed, setTyped] = useState('');
  useEffect(() => {
    let live = true, timer = 0, stream: MediaStream | null = null;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setErr(_t("Камера недоступна. Введи номер под штрихкодом")); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (!live) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current!;
        v.srcObject = stream; await v.play().catch(() => undefined);
        const detect = await makeDetector();
        let seen = '';
        const tick = async () => {
          if (!live) return;
          const code = await detect(v).catch(() => null);
          if (!live) return;
          if (code && code === seen) { live = false; if (navigator.vibrate) try { navigator.vibrate(40); } catch { /* */ } onCode(code); return; }
          seen = code ?? '';
          timer = window.setTimeout(tick, 180);
        };
        tick();
      } catch (e) {
        setErr((e as Error)?.name === 'NotAllowedError' ? _t("Нет доступа к камере. Разреши его в настройках браузера или введи номер") : _t("Камера недоступна. Введи номер под штрихкодом"));
      }
    })();
    return () => { live = false; window.clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const digits = typed.replace(/\D/g, '');
  return (
    <Sheet onClose={onClose}>
      <b className="bk-sh-h">{_t("Наведи камеру на штрихкод")}</b>
      {err ? <p className="tiny">{err}</p> : <div className="bk-cam"><video ref={video} playsInline muted /><i /></div>}
      <div className="task-add">
        <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={_t("или номер: 8710398…")} aria-label={_t("Номер штрихкода")} />
        <button type="button" className="pri-btn" disabled={!validCode(digits)} onClick={() => onCode(digits)}>OK</button>
      </div>
      <small className="bk-lbl">{_t("Покажем, есть ли в составе запрещённое, по той же базе, что и Халяль-сканер")}</small>
    </Sheet>
  );
}

// A confirm without the browser dialog: a second tap within 3 s.
let cancelAt = 0;
function confirmCancel() {
  const now = Date.now();
  if (now - cancelAt < 3000) return true;
  cancelAt = now;
  return false;
}

function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="bk-dim" onClick={onClose}>
      <div className="bk-sheet" onClick={(e) => e.stopPropagation()} role="dialog">
        <i className="bk-grab" />
        {children}
      </div>
    </div>
  );
}

function ItemSheet({ draft: d, cur, onChange, onSave, onClose, onDelete }: { draft: Draft; cur: string; onChange: (d: Draft) => void; onSave: (d: Draft) => void; onClose: () => void; onDelete?: () => void }) {
  const price = numIn(d.price);
  const ok = d.name.trim() && price >= 0 && d.price !== '';
  const pv: BasketItem = { id: '', name: d.name, price: ok ? price : 0, qty: d.qty, deal: d.deal, pct: numIn(d.pct) || 0 };
  const cat = d.cat ?? guessCat(d.name);
  return (
    <Sheet onClose={onClose}>
      <b className="bk-sh-h">{d.id ? _t("Изменить товар") : d.img ? _t("ИИ прочитал ценник, проверь") : d.code ? _tj("Штрихкод {0}", d.code) : _t("Добавить товар")}</b>
      {d.hv && <HvLine v={d.hv} />}
      {d.old ? <small className="bk-lbl">{_tj("Было {0}, сейчас со скидкой", money(d.old, cur))}</small> : null}
      <label className="field bk-field">{_t("Название")}
        <input autoFocus={!d.name && !d.code} value={d.name} maxLength={60} onChange={(e) => onChange({ ...d, name: e.target.value })} placeholder={_t("Молоко 1 л")} />
      </label>
      <div className="bk-row2">
        <label className="field bk-field">{_tj("Цена за штуку, {0}", cur)}
          <input autoFocus={Boolean(d.name) && !d.price} type="number" inputMode="decimal" min="0" step="0.01" value={d.price} onChange={(e) => onChange({ ...d, price: e.target.value })} placeholder="1.49" />
        </label>
        <div className="field bk-field">{_t("Штук")}
          <span className="bk-q big">
            <button type="button" onClick={() => onChange({ ...d, qty: Math.max(1, d.qty - 1) })} aria-label={_t("Меньше")}>−</button>
            <b>{d.qty}</b>
            <button type="button" onClick={() => onChange({ ...d, qty: d.qty + 1 })} aria-label={_t("Больше")}>+</button>
          </span>
        </div>
      </div>
      <small className="bk-lbl">{_t("Акция")}</small>
      <div className="choices">
        {DEALS.map((x) => <button key={x.k ?? 'none'} type="button" aria-pressed={d.deal === x.k} onClick={() => onChange({ ...d, deal: x.k })}>{x.t()}</button>)}
        {d.deal === 'pct' && <input className="bk-own" type="number" inputMode="numeric" min="1" max="90" value={d.pct} onChange={(e) => onChange({ ...d, pct: e.target.value })} placeholder="30" aria-label={_t("Скидка %")} />}
      </div>
      <small className="bk-lbl">{_t("Категория")}</small>
      <div className="choices bk-cats">
        {[...CATS, OTHER].map((c) => <button key={c.k} type="button" aria-pressed={cat === c.k} onClick={() => onChange({ ...d, cat: c.k })}><Ic e={c.ic} cls="lead" />{c.t()}</button>)}
      </div>
      {ok && (
        <div className="bk-sum"><span>{d.qty > 1 ? _tj("За {0} шт. выйдет", d.qty) : _t("Выйдет")}</span><b>{money(lineTotal(pv), cur)}{lineFull(pv) > lineTotal(pv) && <s>{money(lineFull(pv), cur)}</s>}</b></div>
      )}
      <div className="bk-btns">
        {onDelete ? <button type="button" className="ghost-btn" onClick={onDelete}>{_t("Убрать")}</button> : <button type="button" className="ghost-btn" onClick={onClose}>{_t("Отмена")}</button>}
        <button type="button" className="pri-btn" disabled={!ok} onClick={() => onSave(d)}>{d.id ? _t("Сохранить") : ok ? _tj("Добавить · {0}", money(lineTotal(pv), cur)) : _t("Добавить")}</button>
      </div>
    </Sheet>
  );
}

function OverSheet({ trip, cur, onKeep, onRemove }: { trip: BasketTrip; cur: string; onKeep: () => void; onRemove: (ids: string[]) => void }) {
  const sums = tripSums(trip.items);
  const suggest = toPutBack(trip.items, trip.budget);
  const [pick, setPick] = useState<string[]>(suggest);
  const order = [...trip.items].reverse().sort((a, b) => Number(Boolean(a.planned)) - Number(Boolean(b.planned)));
  const after = r2(sums.total - trip.items.filter((x) => pick.includes(x.id)).reduce((a, x) => a + lineTotal(x), 0));
  return (
    <Sheet onClose={onKeep}>
      <div className="bk-bud over">
        <small>{_t("Бюджет превышен")}</small>
        <b>{money(sums.total, cur)} <span>{_tj("на {0} больше", money(sums.total - trip.budget, cur))}</span></b>
      </div>
      <b className="bk-sh-h">{_t("Что можно отложить, чтобы уложиться:")}</b>
      <div className="bk-items bk-scroll">
        {order.map((it) => (
          <label key={it.id} className="bk-it">
            <span className="bk-e"><Ic e={catIc(it)} /></span>
            <span className="bk-t"><b>{it.name}{it.qty > 1 ? ` ×${it.qty}` : ''}</b><small>{it.planned ? _t("из списка") : _t("не из списка")}</small></span>
            <span className="bk-pr">{money(lineTotal(it), cur)}</span>
            <input type="checkbox" checked={pick.includes(it.id)} onChange={(e) => setPick((p) => (e.target.checked ? [...p, it.id] : p.filter((x) => x !== it.id)))} />
          </label>
        ))}
      </div>
      <div className="bk-sum"><span>{pick.length ? _t("Если убрать отмеченное") : _t("Сейчас")}</span><b className={after <= trip.budget ? 'ok' : 'bad'}>{money(after, cur)}{after <= trip.budget ? _t(" ✓ уложились") : ''}</b></div>
      <div className="bk-btns">
        <button type="button" className="ghost-btn" onClick={onKeep}>{_t("Оставить всё")}</button>
        <button type="button" className="pri-btn" disabled={!pick.length} onClick={() => onRemove(pick)}>{_t("Убрать отмеченное")}</button>
      </div>
    </Sheet>
  );
}

// ---------- finish ----------
function Finish({ b, trip, set, update, today, onBack }: { b: BasketState; trip: BasketTrip; set: (fn: (x: BasketState) => Partial<BasketState>) => void; update: Props['update']; today: string; onBack: () => void }) {
  const sums = tripSums(trip.items);
  const ups = roundUps(sums.total);
  const [sq, setSq] = useState<number>(ups[0] ?? 0);
  const listLeft = b.useList ? b.list.filter((x) => !x.got && !trip.items.some((it) => it.planned && covers(x.name, it.name))) : [];
  const done = () => {
    track('basket', 'finish');
    const fin: BasketTrip = { ...trip, total: sums.total, saved: sums.saved, ...(sq > 0 ? { sadaqa: sq } : {}), at: Date.now() };
    update((s) => {
      let x = patchBasket(s, (bb) => {
        const prices = { ...bb.prices };
        for (const it of trip.items) { prices[key(it.name)] = it.price; if (it.code) prices[it.code] = it.price; }
        const got = trip.items.filter((it) => it.planned);
        return {
          trip: null,
          history: [fin, ...bb.history].slice(0, 400),
          prices: Object.fromEntries(Object.entries(prices).slice(-300)),
          // A shared list keeps the bought lines ticked, so the family sees «куплено» and who bought it.
          list: bb.shared
            ? bb.list.map((l) => (!l.got && got.some((it) => covers(l.name, it.name)) ? { ...l, got: true } : l))
            : bb.list.filter((l) => !l.got && !got.some((it) => covers(l.name, it.name))),
        };
      });
      if (sq > 0) {
        const q = sadaqaOf(x);
        const d = q.days[today] ?? {};
        x = { ...x, sadaqa: { ...q, days: { ...q.days, [today]: { ...d, money: true, amt: r2((d.amt ?? 0) + sq) } } } };
      }
      return x;
    });
  };
  const ok = sums.total <= trip.budget;
  const recIn = useRef<HTMLInputElement>(null);
  const [rec, setRec] = useState<{ img: string; r?: ReceiptResult; err?: string } | null>(null);
  const onReceipt = async (f?: File) => {
    if (!f) return;
    let data = '', url = '';
    try { ({ data, url } = await shrink(f, 1600)); } catch { setRec({ img: '', err: _t("Не получилось открыть фото") }); return; }
    setRec({ img: url });
    const r = await readReceipt(data);
    track('basket', 'receipt');
    if (!r.ok) setRec({ img: url, err: r.why === 'unreadable' ? r.reason || _t("Чек на фото не читается") : failText(r.why) });
    else setRec({ img: url, r });
  };
  const cmp = rec?.r?.ok ? compare(trip.items, rec.r.lines, rec.r.total) : null;
  return (
    <>
      <button type="button" className="link-btn pro-back" onClick={onBack}>{_t("← К корзине")}</button>
      <div className={`bk-bud ${ok ? '' : 'over'}`}>
        <small>{_t("К оплате на кассе")}</small>
        <b>{money(sums.total, b.cur)} <span>{_tj("из {0}", money(trip.budget, b.cur))}</span></b>
        <i className="bk-bar"><i style={{ width: `${Math.min(100, Math.round((sums.total / trip.budget) * 100))}%` }} /></i>
        <span className="bk-bud-r"><span>{sums.saved > 0 ? _tj("Скидки −{0}", money(sums.saved, b.cur)) : _tj("Товаров: {0}", trip.items.reduce((a, x) => a + x.qty, 0))}</span><span>{ok ? _t("Уложились ✓") : _tj("Больше на {0}", money(sums.total - trip.budget, b.cur))}</span></span>
      </div>
      {ups.length > 0 && (
        <div className="bk-sad">
          <b><Ic e="🤲" cls="lead" />{_t("Округлить в садаку?")}</b>
          <small>{_tj("{0} → {1}. Разница {2} запишется в Садаку за сегодня.", money(sums.total, b.cur), money(r2(sums.total + (sq || ups[0])), b.cur), money(sq || ups[0], b.cur))}</small>
          <div className="choices">
            {ups.map((v) => <button key={v} type="button" aria-pressed={sq === v} onClick={() => setSq(v)}>{_tj("до {0} · {1}", money(r2(sums.total + v), b.cur).replace('.00', ''), money(v, b.cur))}</button>)}
            <button type="button" aria-pressed={sq === 0} onClick={() => setSq(0)}>{_t("нет")}</button>
          </div>
          <small className="src">{_t("«Садака не уменьшает имущества». Муслим, 2588")}</small>
        </div>
      )}
      <div className="h-card bk-rec">
        <div className="meal-h"><span><b><Ic e="🧾" cls="lead" />{_t("Сверить с чеком")}</b><small>{_t("Фото чека: найдём, если что-то пробили дважды или не по той цене. Одно фото из дневных 10")}</small></span></div>
        {!rec && <button type="button" className="ghost-btn" onClick={() => recIn.current?.click()}>{_t("Сфотографировать чек")}</button>}
        {rec && !rec.r && !rec.err && <small>{_t("Читаю чек…")}</small>}
        {rec?.err && <><small className="bk-bad">{rec.err}</small><button type="button" className="ghost-btn" onClick={() => recIn.current?.click()}>{_t("Ещё фото")}</button></>}
        {cmp && (
          <>
            <div className="bk-sum"><span>{_tj("По чеку {0}, в корзине {1}", money(cmp.paid, b.cur), money(cmp.basket, b.cur))}</span>
              <b className={Math.abs(cmp.diff) < 0.02 ? 'ok' : 'bad'}>{Math.abs(cmp.diff) < 0.02 ? _t("✓ совпало") : cmp.diff > 0 ? _tj("+{0}", money(cmp.diff, b.cur)) : _tj("−{0}", money(-cmp.diff, b.cur))}</b></div>
            {cmp.twice.length > 0 && <div className="bk-hv bad"><Ic e="⚠" cls="lead" />{_tj("Похоже, пробили дважды: {0}", cmp.twice.map((r) => `${r.name} ${money(r.amount, b.cur)}`).join(', '))}</div>}
            {cmp.extra.length > 0 && <small>{_tj("Есть в чеке, нет в корзине: {0}", cmp.extra.map((r) => `${r.name} ${money(r.amount, b.cur)}`).join(', '))}</small>}
            {cmp.missing.length > 0 && <small>{_tj("В корзине, но в чеке другая сумма или нет: {0}", cmp.missing.map((it) => `${it.name} ${money(lineTotal(it), b.cur)}`).join(', '))}</small>}
            {!cmp.twice.length && !cmp.extra.length && !cmp.missing.length && <small className="bk-good">{_t("Все строки чека совпали с корзиной")}</small>}
          </>
        )}
        <input ref={recIn} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onReceipt(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {listLeft.length > 0 && <p className="tiny">{_tj("Не купили из списка: {0}. Они останутся в списке на следующий раз.", listLeft.map((x) => x.name).join(', '))}</p>}
      <ShareTrip trip={{ ...trip, total: sums.total, saved: sums.saved }} cur={b.cur} sadaqa={sq} />
      <button type="button" className="pri-btn bk-big" onClick={done}>{_t("Завершить поход")}</button>
    </>
  );
}

// ---------- family list in the cloud ----------
type Sync = { busy: boolean; err: ShareErr | null; now: () => void; apply: (got: ShareInfo) => void; drop: () => void };
/** Keeps a shared list in step with the cloud: at once, every 15 s while open, and soon after each change of mine. */
function useShareSync(state: AppState, update: Props['update']): Sync {
  const b = basketOf(state);
  const shared = Boolean(b.shared);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ShareErr | null>(null);
  const flying = useRef(false);
  const cur = useRef(state);
  cur.current = state;
  const run = async () => {
    const bb = basketOf(cur.current);
    if (flying.current || !bb.shared) return;
    flying.current = true; setBusy(true);
    const sentPut = bb.qPut ?? [], sentDel = bb.qDel ?? [], sentAt = Date.now();
    const r = await shareSync(bb.list.filter((x) => sentPut.includes(x.id)), sentDel);
    flying.current = false; setBusy(false);
    if (r && 'err' in r) { setErr(r.err); return; }
    setErr(null);
    // Straight into the state, not through patchBasket: lines from the cloud are not my changes.
    update((s) => {
      const x = basketOf(s);
      if (!x.shared) return s;
      if (r === null) return { ...s, basket: { ...x, shared: undefined, qPut: [], qDel: [] } };
      return { ...s, basket: { ...x, ...mergeShared(x, r, sentPut, sentDel, sentAt) } };
    });
  };
  useEffect(() => {
    if (!shared) return;
    void run();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void run(); }, 15000);
    const vis = () => { if (document.visibilityState === 'visible') void run(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [shared]); // eslint-disable-line react-hooks/exhaustive-deps
  const pending = (b.qPut?.length ?? 0) + (b.qDel?.length ?? 0);
  useEffect(() => {
    if (!shared || !pending) return;
    const t = setTimeout(() => void run(), 700);
    return () => clearTimeout(t);
  }, [shared, pending, b.list]); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = (got: ShareInfo) => update((s) => { const x = basketOf(s); return { ...s, basket: { ...x, ...mergeShared({ ...x, qPut: [], qDel: [] }, got, [], [], 0) } }; });
  const drop = () => update((s) => { const x = basketOf(s); return { ...s, basket: { ...x, shared: undefined, qPut: [], qDel: [], list: x.list.filter((l) => !l.got) } }; });
  return { busy, err, now: () => void run(), apply, drop };
}

const shareErr = (e: ShareErr) => ({
  nosql: _t("Общий список заработает после обновления сервера. Пока список хранится только на этом телефоне."),
  signin: _t("Нужно войти, чтобы список был общим."),
  net: _t("Нет связи с сервером. Попробуй ещё раз."),
  nocode: _t("Списка с таким кодом нет. Проверь код."),
  full: _t("В этом списке уже 8 человек."),
}[e]);
const ago = (at?: number) => {
  if (!at) return '';
  const m = Math.floor((Date.now() - at) / 60000);
  return m < 1 ? _t("обновлено только что") : m < 60 ? _tj("обновлено {0} мин назад", m) : _t("обновлено давно");
};
/** «вы и Амина», «вы, Амина и Юсуф». */
const whoIn = (ms: { name: string; me?: boolean }[]) => {
  const others = ms.filter((m) => !m.me).map((m) => m.name || _t("без имени"));
  if (!others.length) return _t("пока только вы");
  return others.length === 1 ? _tj("вы и {0}", others[0]) : _tj("вы, {0} и {1}", others.slice(0, -1).join(', '), others[others.length - 1]);
};

function ShareCard({ b, state, sync, joinCode }: { b: BasketState; state: AppState; sync: Sync; joinCode?: string }) {
  const [join, setJoin] = useState<string | null>(joinCode && !b.shared ? joinCode.toUpperCase() : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ShareErr | null>(null);
  const [copied, setCopied] = useState(false);
  const [leave, setLeave] = useState(false);
  const me = myName(state);
  const seed = () => { const now = Date.now(), u = myUid(); return b.list.map((x) => ({ ...x, by: x.by ?? me, bu: x.bu ?? u, at: x.at ?? now })); };
  const go = async (code?: string) => {
    setBusy(true); setErr(null);
    const r = code ? await shareJoin(code, me, seed()) : await shareCreate(me, seed());
    setBusy(false);
    if ('err' in r) { setErr(r.err); return; }
    track('basket', code ? 'share_join' : 'share_make');
    sync.apply(r); setJoin(null);
  };
  const invite = async (code: string) => {
    const url = shareLink(code);
    const text = _tj("Наш общий список покупок в Living Muslim. Открой ссылку или введи код {0} в «Корзине».", code);
    track('basket', 'share_invite');
    try { if (navigator.share) { await navigator.share({ title: _t("Общий список покупок"), text, url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* */ }
  };
  const errLine = (e: ShareErr | null) => e && <small className="bk-share-err">{shareErr(e)}{e === 'signin' && <> <a href={signInUrl} onClick={openSignIn}>{_t("Войти")}</a></>}</small>;

  if (b.shared) {
    const sh = b.shared;
    return (
      <div className="bk-share on">
        <div className="bk-share-h">
          <Ic e="👥" cls="lead" />
          <span><b>{_tj("Общий: {0}", whoIn(sh.members))}</b><small>{sync.busy ? _t("обновляю…") : ago(sh.at)}</small></span>
          <button type="button" className="ghost-btn" onClick={() => void invite(sh.code)}>{copied ? _t("Скопировано") : _t("Пригласить")}</button>
        </div>
        <small className="bk-share-code">{_tj("Код списка: {0}", sh.code)}</small>
        {errLine(sync.err ?? err)}
        {leave
          ? <span className="bk-share-row"><small>{_t("Список останется у остальных, а у вас его строки останутся на телефоне.")}</small><button type="button" className="link-btn danger" onClick={() => { setBusy(true); void shareLeave().then((ok) => { setBusy(false); if (ok) { sync.drop(); setLeave(false); track('basket', 'share_leave'); } else setErr('net'); }); }}>{_t("Выйти из списка")}</button></span>
          : <button type="button" className="link-btn bk-share-leave" onClick={() => setLeave(true)}>{_t("Выйти из общего списка")}</button>}
      </div>
    );
  }
  if (join !== null) {
    return (
      <div className="bk-share">
        <div className="bk-share-h"><Ic e="👥" cls="lead" /><span><b>{joinCode ? _t("Вас пригласили в общий список") : _t("Присоединиться к списку")}</b><small>{_t("Муж и жена (или вся семья) видят один список. Ваши строки тоже попадут в него.")}</small></span></div>
        <div className="task-add">
          <input value={join} onChange={(e) => setJoin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder={_t("Код, например K7MX2Q")} aria-label={_t("Код списка")} autoCapitalize="characters" />
          <button type="button" className="pri-btn" disabled={busy || join.length !== 6 || !shareSignedIn()} onClick={() => void go(join)}>{busy ? '…' : _t("Войти в список")}</button>
        </div>
        {!shareSignedIn() ? errLine('signin') : errLine(err)}
        <button type="button" className="link-btn" onClick={() => { setJoin(null); setErr(null); }}>{_t("Отмена")}</button>
      </div>
    );
  }
  return (
    <div className="bk-share">
      <div className="bk-share-h">
        <Ic e="👥" cls="lead" />
        <span><b>{_t("Общий список для семьи")}</b><small>{_t("Муж и жена видят одно и то же: кто что добавил и что уже куплено.")}</small></span>
      </div>
      <span className="bk-share-row">
        <button type="button" className="pri-btn" disabled={busy || !shareSignedIn()} onClick={() => void go()}>{busy ? '…' : _t("Сделать общим")}</button>
        <button type="button" className="ghost-btn" onClick={() => setJoin('')}>{_t("У меня есть код")}</button>
      </span>
      {!shareSignedIn() ? errLine('signin') : errLine(err)}
    </div>
  );
}

// ---------- list ----------
function ListTab({ b, set, state, sync, joinCode }: { b: BasketState; set: (fn: (x: BasketState) => Partial<BasketState>) => void; state: AppState; update: Props['update']; sync: Sync; joinCode?: string }) {
  const [txt, setTxt] = useState('');
  const [voice, setVoice] = useState<Listening | null>(null);
  const uidMe = myUid();
  const add = (raw: string) => {
    const parts = raw.split(/[,;\n]| и | and /).map((x) => x.trim()).filter(Boolean);
    if (!parts.length) return;
    const items = parts.map((p) => { const r = parseSaid(p); return { id: uid(), name: (r.name || p).slice(0, 60), qty: r.qty > 1 ? r.qty : r.price && Number.isInteger(r.price) && r.price <= 20 ? r.price : 1 }; });
    set((x) => ({ list: [...x.list, ...items].slice(0, 120) }));
    setTxt('');
  };
  const sayIt = () => {
    if (voice) { voice.stop(); return; }
    const l = listen(isEn ? 'en-GB' : 'ru-RU', (t) => setTxt(t), (t) => { setVoice(null); if (t) add(t); });
    setVoice(l);
  };
  const open = b.list.filter((x) => !x.got), got = b.list.filter((x) => x.got);
  const est = r2(open.reduce((a, x) => a + (b.prices[key(x.name)] ?? 0) * x.qty, 0));
  const flip = (id: string) => set((x) => ({ list: x.list.map((l) => (l.id === id ? { ...l, got: !l.got } : l)) }));
  const qty = (id: string, d: number) => set((x) => ({ list: x.list.map((l) => (l.id === id ? { ...l, qty: Math.max(1, l.qty + d) } : l)) }));
  const many = Boolean(b.shared && b.shared.members.length > 1);
  const row = (x: BasketState['list'][number]) => {
    const p = b.prices[key(x.name)];
    const mine = !x.bu || x.bu === uidMe;
    return (
      <div key={x.id} className={`bk-it${x.got ? ' got' : ''}`}>
        <input type="checkbox" checked={Boolean(x.got)} onChange={() => flip(x.id)} aria-label={_t("Куплено")} />
        <span className="bk-t"><b>{x.name}{x.qty > 1 && x.got ? ` × ${x.qty}` : ''}</b><small>
          {x.got && x.gotBy && many ? _tj("куплено · {0}", x.gotBy) : p ? _tj("примерно {0}", money(p * x.qty, b.cur)) : _t("цены ещё нет")}
        </small></span>
        {!x.got && <span className="bk-q"><button type="button" onClick={() => (x.qty > 1 ? qty(x.id, -1) : set((y) => ({ list: y.list.filter((l) => l.id !== x.id) })))} aria-label={_t("Меньше")}>{x.qty > 1 ? '−' : <Ic e="🗑" />}</button><b>{x.qty}</b><button type="button" onClick={() => qty(x.id, 1)} aria-label={_t("Больше")}>+</button></span>}
        {many && <i className={`bk-who${mine ? ' me' : ''}`} title={mine ? _t("Добавили вы") : _tj("Добавил(а) {0}", x.by || '')}>{mine ? (isEn ? 'Me' : 'Я') : (x.by || '?').slice(0, 1).toUpperCase()}</i>}
      </div>
    );
  };
  return (
    <>
      <ShareCard b={b} state={state} sync={sync} joinCode={joinCode} />
      <p className="tiny">{_t("Составь список дома. В магазине товары из него будут под рукой, а некупленное останется на следующий раз.")}</p>
      <div className="task-add">
        <input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add(txt)} placeholder={_t("молоко 2, хлеб, финики")} />
        {sttAvailable() && <button type="button" className={`ghost-btn bk-mic-btn${voice ? ' on' : ''}`} onClick={sayIt} aria-label={_t("Голосом")}><Ic e="🎙" /></button>}
        <button type="button" className="pri-btn" onClick={() => add(txt)}>{_t("Добавить")}</button>
      </div>
      {voice && <p className="tiny bk-c">{_t("Слушаю… перечисли через «и» или паузу, потом нажми микрофон")}</p>}
      {open.length === 0 && got.length === 0 ? (
        <div className="bk-empty"><Ic e="📋" /><b>{_t("Список пуст")}</b><small>{_t("Можно писать через запятую: «молоко 2, хлеб, лук»")}</small></div>
      ) : (
        <div className="bk-items">{open.map(row)}{got.map(row)}</div>
      )}
      {open.length > 0 && <div className="bk-sum"><span>{_t("Примерно по списку")}</span><b>{est > 0 ? money(est, b.cur) : '—'}</b></div>}
      {got.length > 0 && <button type="button" className="link-btn bk-c" onClick={() => set((x) => ({ list: x.list.filter((l) => !l.got) }))}>{b.shared ? _tj("Убрать купленное у всех ({0})", got.length) : _tj("Убрать купленное ({0})", got.length)}</button>}
    </>
  );
}

// ---------- month ----------
function Month({ b, set, today, state, update }: { b: BasketState; set: (fn: (x: BasketState) => Partial<BasketState>) => void; today: string; state: AppState; update: Props['update'] }) {
  const ym = today.slice(0, 7);
  const goal = (state.goals ?? []).find((g) => g.source === 'basket' && g.status !== 'done');
  const setLimit = (v: number | undefined) => update((s) => {
    const x = patchBasket(s, () => ({ monthLimit: v }));
    return v && goal ? { ...x, goals: (x.goals ?? []).map((g) => (g.id === goal.id ? { ...g, target: v, unit: b.cur } : g)) } : x;
  });
  const makeGoal = () => {
    if (!b.monthLimit) return;
    track('basket', 'goal');
    const g: Goal = {
      id: uid(), title: _t("Продукты в рамках бюджета"), source: 'basket', identity: _t("Я тот, кто тратит с умом и без лишнего"), niyya: '',
      target: b.monthLimit, unit: b.cur, start: 0, manual: 0, habitIds: [], status: 'active', createdAt: today,
    };
    update((s) => ({ ...s, goals: [...(s.goals ?? []), g] }));
  };
  const [lim, setLim] = useState<string | null>(null);
  const m = monthSum(b, ym);
  const prev = monthSum(b, prevYm(ym));
  const months = [3, 2, 1, 0].map((k) => { const y = prevYm(ym, k); return { y, v: monthSum(b, y).total }; });
  const max = Math.max(1, ...months.map((x) => x.v));
  const trips = monthTrips(b, ym);
  const diff = r2(m.total - prev.total);
  const top = m.cats[0];
  if (!b.history.length) return (
    <div className="bk-empty"><Ic e="📊" /><b>{_t("Здесь будет итог месяца")}</b><small>{_t("Сколько ушло на продукты, на что больше всего, спонтанные покупки и садака с округлений. Заверши первый поход, и цифры появятся.")}</small></div>
  );
  return (
    <>
      <div className="h-card">
        <small>{_tj("На продукты за {0}", monLong(ym))}</small>
        <b className="h-big sm">{money(m.total, b.cur)}</b>
        <small>{_tj("Походов: {0}", m.trips)}{prev.total > 0 && <em className={diff <= 0 ? 'bk-good' : 'bk-bad'}>{diff <= 0 ? _tj(" · −{0} к прошлому месяцу", money(-diff, b.cur)) : _tj(" · +{0} к прошлому месяцу", money(diff, b.cur))}</em>}</small>
        {b.monthLimit ? (
          <>
            <i className={`bk-bar line${m.total > b.monthLimit ? ' over' : ''}`}><i style={{ width: `${Math.min(100, Math.round((m.total / b.monthLimit) * 100))}%` }} /></i>
            <small>{m.total <= b.monthLimit ? _tj("Лимит {0}: осталось {1}", money(b.monthLimit, b.cur), money(b.monthLimit - m.total, b.cur)) : _tj("Лимит {0} превышен на {1}", money(b.monthLimit, b.cur), money(m.total - b.monthLimit, b.cur))}</small>
          </>
        ) : null}
        {lim === null
          ? <button type="button" className="link-btn" onClick={() => setLim(b.monthLimit ? String(b.monthLimit) : '')}><Ic e="🎯" cls="lead" />{b.monthLimit ? _t("Изменить лимит на месяц") : _t("Поставить лимит на месяц")}</button>
          : (
            <div className="task-add">
              <input type="number" inputMode="decimal" autoFocus value={lim} onChange={(e) => setLim(e.target.value)} placeholder="400" aria-label={_t("Лимит на месяц")} />
              <button type="button" className="pri-btn" onClick={() => { const v = numIn(lim); setLimit(v > 0 ? v : undefined); setLim(null); }}>OK</button>
            </div>
          )}
        {b.monthLimit && lim === null ? (goal
          ? <small className="bk-goal-on"><Ic e="🎯" cls="lead" />{goal.status === 'later' ? _t("Цель в «Целях» отложена") : _t("Цель в «Целях»: прогресс виден там каждый день")}</small>
          : <button type="button" className="ghost-btn bk-goal-btn" onClick={makeGoal}><Ic e="🎯" cls="lead" />{_tj("Цель: тратить на продукты до {0}", money(b.monthLimit, b.cur))}</button>) : null}
      </div>

      <div className="bk-bars">
        {months.map((x) => <div key={x.y} className={x.y === ym ? 'now' : ''}><i style={{ height: `${Math.max(4, Math.round((x.v / max) * 86))}px` }} /><b>{x.v ? money(x.v, b.cur).replace(/\.\d\d/, '') : ''}</b><span>{monShort(x.y)}</span></div>)}
      </div>

      {m.cats.length > 0 && (
        <div className="h-card">
          <b>{_t("Куда ушло")}</b>
          {m.cats.map(([k, v]) => (
            <div key={k} className="bk-cat"><Ic e={catOf(k).ic} /><span>{catOf(k).t()}</span><i className="bk-bar line"><i style={{ width: `${Math.round((v / Math.max(1, m.cats[0][1])) * 100)}%` }} /></i><b>{money(v, b.cur)}</b></div>
          ))}
        </div>
      )}

      {m.total > 0 && (
        <div className="bk-tip">
          <Ic e="💡" cls="lead" />
          {m.spont > 0
            ? _tj("Не из списка в этом месяце: {0} ({1}% всех трат). Список дома помогает тратить меньше.", money(m.spont, b.cur), Math.round((m.spont / m.total) * 100))
            : top ? _tj("Больше всего ушло на «{0}»: {1}.", catOf(top[0]).t(), money(top[1], b.cur)) : null}
        </div>
      )}

      <div className="h-card">
        <div className="meal-h"><span>{_t("Сэкономили на скидках")}</span><b>{money(m.saved, b.cur)}</b></div>
        <div className="meal-h"><span><Ic e="🤲" cls="lead" />{_t("Садака округлениями")}</span><b>{money(m.sadaqa, b.cur)}</b></div>
      </div>

      {trips.length > 0 && (
        <div className="h-card">
          <b>{_t("Походы")}</b>
          {trips.map((t) => (
            <div key={t.id} className="meal-h bk-trip"><span>{new Date(t.at ?? Date.parse(t.date)).toLocaleDateString(LOC, { day: 'numeric', month: 'short' })} · {t.shop || _t("магазин")}</span><b className={(t.total ?? 0) > t.budget ? 'bk-bad' : ''}>{money(t.total ?? 0, b.cur)}</b></div>
          ))}
        </div>
      )}
    </>
  );
}
