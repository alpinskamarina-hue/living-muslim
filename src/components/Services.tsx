// The «Сервисы» tab (mockup approved 04.12.2026): every everyday tool as a tile, by group, each with ↗ to send it
// to a friend (the friend opens it at living-muslim.app/… without signing in). «Развитие» keeps what makes you grow.
// The screens themselves are the same ones as before: Practice opens them (sadaqa, basket, food, workouts, umrah),
// App opens the full-screen ones (qibla, safar, halal, khutba, Ramadan, assistant).
import { useRef, useState, type ReactNode } from 'react';
import type { AppState } from '../types';
import { ANCHORS, ANCHOR_LABEL } from '../types';
import type { DayTimes } from '../prayer';
import { hhmm } from '../dates';
import { LANG, _t, _tj, durL, isEn, nw } from '../i18n';
import { PIcon } from './PIcon';
import { SvcIcon } from './SvcIcon';
import { Hint } from './Guide';
import { IcT } from './LIcon';
import { ShareBtn, SvcShare, Niyyah, ShareIc, type ShareSpec } from './SvcShare';
import { arabicSpec, englishSpec, foodSpec, halalSpec, khutbaSpec, mosquesSpec, newPathSpec, prayerSpec, qiblaSpec, ramadanSpec, servicesSpec, nikahSpec, umrahSpec, workoutSpec, zakatSpec } from './SvcSpecs';
import { ramadanDay, ramadanMonth } from '../ramadan';
import { umrahReady } from '../umrah/path';
import { openPath } from './NewPath';
import { pathNow } from '../newpath';
import { history as halalHistory } from '../halal';
import { basketOf } from '../basket';
import { sadaqaOf, sadaqaStreak } from './Sadaqa';
import { track } from '../usage';

export type SvcMode = 'sadaqa' | 'basket' | 'food' | 'health' | 'umrah' | 'langs';

interface Props {
  state: AppState;
  today: string;
  times?: DayTimes;
  avatar?: ReactNode;
  /** Umrah ahead: its tile goes first (it used to be a tab of its own). */
  umPinned?: boolean;
  umBadge?: number;
  onMode: (m: SvcMode, ref?: string) => void;
  onSafar: () => void;
  onHalal?: () => void;
  onKhutba?: () => void;
  onRamadan: () => void;
  onQibla?: (t?: 'qibla' | 'mosques') => void;
  onAsk?: () => void;
  /** Umrah when it lives in its own full screen (a trip ahead). */
  onUmrah?: () => void;
}

type Tile = { id: string; ic: string; title: string; sub: string; open: () => void; spec?: () => ShareSpec; badge?: number; live?: string };

// «Частые» (06.12.2026, вариант Б): the 4 services opened most in the last 30 days (own pins first), by device.
const USE = 'lm.svc.use';
const PIN = 'lm.svc.pin';
const START = ['prayer', 'qibla', 'mosques', 'halal'];
const rd = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
function noteUse(id: string) {
  const u = rd<Record<string, number[]>>(USE, {});
  const now = Date.now();
  u[id] = [...(u[id] ?? []).filter((t) => now - t < 30 * 864e5), now].slice(-40);
  wr(USE, u);
}
function useScore(): Record<string, number> {
  const u = rd<Record<string, number[]>>(USE, {});
  const now = Date.now();
  return Object.fromEntries(Object.entries(u).map(([k, v]) => [k, (Array.isArray(v) ? v : []).filter((t) => now - t < 30 * 864e5).length]));
}

export function Services({ state, today, times, avatar, umPinned, umBadge, onMode, onSafar, onHalal, onKhutba, onRamadan, onQibla, onAsk, onUmrah }: Props) {
  const [q, setQ] = useState('');
  const [prayer, setPrayer] = useState(false);
  const [pins, setPins] = useState<string[]>(() => rd<string[]>(PIN, []).filter((x) => typeof x === 'string'));
  const [menu, setMenu] = useState<Tile | null>(null);
  const [share, setShare] = useState<false | 'ny' | true>(false);
  const [edit, setEdit] = useState(false);
  const held = useRef(false);
  const press = useRef<{ t?: number; x: number; y: number }>({ x: 0, y: 0 });
  const s = state.settings;
  const rm = ramadanMonth(today);
  const rDay = ramadanDay(today);
  const days = (n: number) => nw(LANG, n, ['день', 'дня', 'дней'], ['day', 'days']);
  const rSpec = () => ramadanSpec(s, { state: rm.state, daysTo: rm.daysTo, day: rDay, suhoor: times?.fajr ?? new Date(), iftar: times?.maghrib ?? new Date() });
  const go = (id: string, f: () => void) => () => { if (held.current) { held.current = false; return; } track('services', `open_${id}`); noteUse(id); window.scrollTo(0, 0); f(); };
  const savePins = (p: string[]) => { setPins(p); wr(PIN, p); };
  const togglePin = (id: string) => savePins(pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id].slice(-4));
  // the next prayer, for the live line under «Время намаза»
  const nextPrayer = () => {
    if (!times) return '';
    const now = Date.now();
    const a = ANCHORS.find((x) => times[x].getTime() > now);
    return a ? _tj("{0} через {1}", _t(ANCHOR_LABEL[a].ru), durL(LANG, times[a].getTime() - now)) : _tj("Фаджр в {0}", hhmm(times.fajr));
  };

  if (prayer && times) return (
    <div className="page">
      <button type="button" className="link-btn pro-back" onClick={() => setPrayer(false)}><IcT t={_t("← Сервисы")} /></button>
      <div className="svt-hrow"><h1 className="page-h">{_t("Время намаза")}</h1><ShareBtn spec={prayerSpec(s, times)} label={_t("Поделиться")} cls="svt-chip" /></div>
      <p className="page-sub">{String(s.place || '').split(',')[0]}</p>
      <div className="svt-times">
        {ANCHORS.map((a) => <div key={a}><span>{ANCHOR_LABEL[a].ru}</span><b>{hhmm(times[a])}</b></div>)}
      </div>
      <p className="tiny">{_t("Способ расчёта, мазхаб и поправку минут под свою мечеть можно поменять в Профиле → Намазы. Там же азан.")}</p>
    </div>
  );

  const sq = sadaqaOf(state); const sqN = sadaqaStreak(sq, today);
  const b = basketOf(state); const bN = b.list.filter((x) => !x.got).length;
  const hN = halalHistory().length;
  const um: Tile = { id: 'umrah', ic: 'kaaba', title: _t("Умра"), sub: state.umrah?.prep?.length || state.umrah?.ready ? _t("Готовность {0}%", umrahReady(state)) : _t("Полная, с группой и счётчиком"), open: go('umrah', () => (umPinned && onUmrah ? onUmrah() : onMode('umrah'))), spec: umrahSpec, badge: umBadge || undefined };
  const langSub = (l: 'ar' | 'en') => {
    const c = l === 'ar' ? state.courseAr : state.course;
    const n = (state.langs?.decks[l] ?? []).filter((x) => x.due <= today).length;
    return c ? (n ? _tj("День {0} из 30 · {1} к повтору", c.day + 1, n) : _tj("День {0} из 30", c.day + 1)) : _t("С нуля, 10 минут в день");
  };
  const all: Record<string, Tile> = {};
  const add = (t: Tile | false | undefined) => { if (t) all[t.id] = t; };
  if (times) add({ id: 'prayer', ic: 'clock', title: _t("Время намаза"), sub: _t("На сегодня, для твоего города"), live: nextPrayer(), open: go('prayer', () => setPrayer(true)), spec: () => prayerSpec(s, times) });
  if (onQibla) {
    add({ id: 'qibla', ic: 'compass', title: _t("Кибла"), sub: _t("Направление на Каабу"), open: go('qibla', () => onQibla('qibla')), spec: qiblaSpec });
    add({ id: 'mosques', ic: 'mosque', title: _t("Мечети рядом"), sub: _t("Карта, рейтинг, часы"), open: go('mosques', () => onQibla('mosques')), spec: mosquesSpec });
  }
  add(um);
  add({ id: 'safar', ic: 'compass', title: _t("Сафар"), sub: state.trip ? _tj("Поездка: {0}", state.trip.place) : _t("Поездка, сокращённые намазы"), open: go('safar', onSafar) });
  // «Арабский» и «Английский» (05.12.2026): the same «Языки» screen, opened on that language.
  add({ id: 'arabic', ic: 'lang', title: _t("Арабский"), sub: langSub('ar'), open: go('arabic', () => onMode('langs', 'ar')), spec: arabicSpec });
  if (!isEn) add({ id: 'english', ic: 'lang', title: _t("Английский"), sub: langSub('en'), open: go('english', () => onMode('langs', 'en')), spec: englishSpec });
  if (onKhutba) add({ id: 'khutba', ic: 'mic', title: _t("Перевод хутбы"), sub: _t("Живой текст в мечети"), open: go('khutba', onKhutba), spec: khutbaSpec });
  add({ id: 'new', ic: 'sunrise', title: _t("Новый путь"), sub: state.newpath?.on ? _tj("День {0} из 40", pathNow(state, today).day) : _t("Для новых мусульман"), open: go('new', () => openPath({ v: 'list' })), spec: newPathSpec });
  if (onHalal) add({ id: 'halal', ic: 'scan', title: _t("Халяль-сканер"), sub: hN ? _tj("Проверено: {0}", hN) : _t("Штрихкод в магазине"), open: go('halal', onHalal), spec: halalSpec });
  add({ id: 'basket', ic: 'cart', title: _t("Корзина"), sub: b.trip ? _t("Идёт поход в магазин") : bN ? _tj("В списке {0}", bN) : _t("Покупки с бюджетом"), open: go('basket', () => onMode('basket')) });
  add({ id: 'food', ic: 'apple', title: _t("Питание"), sub: _t("Фото еды и калории"), open: go('food', () => onMode('food')), spec: foodSpec });
  add({ id: 'workout', ic: 'dumbbell', title: _t("Здоровье"), sub: _t("Тренировки, сон, вода"), open: go('workout', () => onMode('health')), spec: workoutSpec });
  add({ id: 'sadaqa', ic: 'heart', title: _t("Садака"), sub: sqN ? _tj("Серия {0}", days(sqN)) : _t("Каждый день понемногу"), open: go('sadaqa', () => onMode('sadaqa')) });
  add({ id: 'zakat', ic: 'scale', title: _t("Закят"), sub: _t("Посчитать за минуту"), open: go('zakat', () => onMode('sadaqa', 'zakat')), spec: zakatSpec });
  add({ id: 'ramadan', ic: 'moon', title: _t("Рамадан"), sub: rDay ? _tj("День {0}", rDay) : rm.state === 'next' ? _tj("Через {0}", days(rm.daysTo)) : _t("Пост, хатм, ночи"), open: go('ramadan', onRamadan), spec: rSpec });
  add({ id: 'nikah', ic: 'rings', title: _t("Никах"), sub: _t("Через вали и своих людей"), open: go('nikah', () => { location.href = `${LANG === 'en' ? '/en' : ''}/nikah`; }), spec: nikahSpec });

  // «Частые»: own pins, then the most opened in 30 days; a newcomer gets «Начни с этого».
  const score = useScore();
  const used = Object.keys(all).filter((id) => (score[id] ?? 0) > 0).sort((x, y) => (score[y] ?? 0) - (score[x] ?? 0));
  const fresh = !pins.some((id) => all[id]) && !used.length && !umPinned;
  const top = [...new Set([...(umPinned ? ['umrah'] : []), ...pins, ...used, ...START, ...Object.keys(all)])].filter((id) => all[id]).slice(0, 4);
  const GROUPS: [string, string[]][] = [
    [_t("Намаз и дорога"), ['prayer', 'qibla', 'mosques', 'umrah', 'safar']],
    [_t("Учёба"), ['arabic', 'english', 'khutba', 'new']],
    [_t("Дом и здоровье"), ['halal', 'basket', 'food', 'workout']],
    [_t("Добро и семья"), ['sadaqa', 'zakat', 'ramadan', 'nikah']],
  ];
  const groups: [string, Tile[]][] = GROUPS.map(([n, ids]) => [n, ids.filter((id) => all[id] && !top.includes(id)).map((id) => all[id])]);
  const needle = q.trim().toLowerCase();
  const fit = (t: Tile) => !needle || `${t.title} ${t.sub}`.toLowerCase().includes(needle);
  const shown = groups.filter(([, ts]) => ts.length);
  const found = Object.values(all).filter(fit);

  const hold = (t: Tile) => ({
    onPointerDown: (e: React.PointerEvent) => { held.current = false; press.current = { x: e.clientX, y: e.clientY, t: window.setTimeout(() => { held.current = true; try { navigator.vibrate?.(12); } catch { /* */ } track('services', 'hold'); setMenu(t); }, 450) }; },
    onPointerMove: (e: React.PointerEvent) => { if (Math.abs(e.clientX - press.current.x) + Math.abs(e.clientY - press.current.y) > 12) clearTimeout(press.current.t); },
    onPointerUp: () => clearTimeout(press.current.t),
    onPointerCancel: () => clearTimeout(press.current.t),
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); clearTimeout(press.current.t); held.current = false; setMenu(t); },
  });

  const big = (t: Tile) => (
    <button key={t.id} type="button" className="svt-big" onClick={t.open} {...hold(t)}>
      <span className="svt-ic"><SvcIcon k={t.id === 'workout' ? 'health' : t.id === 'new' ? 'newpath' : t.id} size={42} />{t.badge ? <u>{t.badge}</u> : null}</span>
      <b>{t.title}</b>
      <small>{t.live || t.sub}</small>
    </button>
  );
  const small = (t: Tile) => (
    <button key={t.id} type="button" className="svt-sm" onClick={t.open} {...hold(t)} title={t.sub}>
      <span className="svt-ic"><SvcIcon k={t.id === 'workout' ? 'health' : t.id === 'new' ? 'newpath' : t.id} size={52} />{t.badge ? <u>{t.badge}</u> : null}</span>
      <span>{t.title}</span>
    </button>
  );
  const ik = (id: string) => (id === 'workout' ? 'health' : id === 'new' ? 'newpath' : id);

  return (
    <div className="page svt-page">
      <div className="svt-hrow"><h1 className="page-h">{_t("Сервисы")}</h1>{avatar}</div>
      <Hint id="services" />
      <input className="svt-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти сервис")} aria-label={_t("Найти сервис")} />

      {needle ? (
        found.length ? <div className="svt-icons">{found.map(small)}</div> : <p className="tiny">{_t("Ничего не нашлось. Попробуй другое слово.")}</p>
      ) : (
        <>
          {(rDay || rm.state === 'next') && (
            <button type="button" className="svt-strip" onClick={go('ramadan', onRamadan)}>
              <PIcon k="moon" />
              <span>{rDay ? _tj("Рамадан · день {0} из {1}", rDay, rm.days.length) : _tj("До Рамадана {0}", <b key="d">{days(rm.daysTo)}</b>)}</span><em>›</em>
            </button>
          )}
          {state.trip && (
            <button type="button" className="pseason" onClick={go('safar', onSafar)}>
              <PIcon k="compass" />
              <span><b>{_tj("Ты в поездке: {0}", state.trip.place)}</b><small>{_t("Сокращённые намазы, кибла, дуа путника")}</small></span><em>›</em>
            </button>
          )}
          <div className="pgl svt-lbl"><span>{fresh ? _t("Начни с этого") : _t("Частые")}</span><button type="button" className="link-btn" onClick={() => setEdit(true)}>{_t("Изменить")}</button></div>
          <div className="svt-grid">{top.map((id) => big(all[id]))}</div>
          {shown.map(([name, ts]) => (
            <div key={name}>
              <div className="pgl">{name}</div>
              <div className="svt-icons">{ts.map(small)}</div>
            </div>
          ))}
          <div className="svt-allshare"><ShareBtn spec={servicesSpec()} label={_t("Отправить все сервисы другу")} cls="link-btn svt-alll" /></div>
        </>
      )}

      {menu && !share && <>
        <div className="dim" onClick={() => setMenu(null)} />
        <div className="sheet svt-menu" role="dialog" aria-label={menu.title}>
          <div className="grab" />
          <div className="svt-mh"><SvcIcon k={ik(menu.id)} size={44} /><span><b>{menu.title}</b><small>{menu.sub}</small></span></div>
          {menu.spec && <button type="button" className="svt-row" onClick={() => { const sp = menu.spec!(); track(sp.sec, 'share_open'); setShare(sp.niyyah ? 'ny' : true); }}><ShareIc />{_t("Отправить другу")}</button>}
          <button type="button" className="svt-row" onClick={() => { togglePin(menu.id); setMenu(null); }}>{pins.includes(menu.id) ? _t("Убрать из «Частых»") : _t("Закрепить в «Частых»")}</button>
          <button type="button" className="svt-row" onClick={() => { const t = menu; setMenu(null); held.current = false; t.open(); }}>{_t("Открыть")}</button>
          {menu.spec && <p className="tiny">{_t("Друг откроет сервис без входа.")}</p>}
        </div>
      </>}
      {menu && menu.spec && share === 'ny' && <Niyyah sec={menu.spec().sec} onGo={() => setShare(true)} onStop={() => { setShare(false); setMenu(null); }} />}
      {menu && menu.spec && share === true && <SvcShare spec={menu.spec()} onClose={() => { setShare(false); setMenu(null); }} />}

      {edit && <>
        <div className="dim" onClick={() => setEdit(false)} />
        <div className="sheet svt-menu" role="dialog" aria-label={_t("Частые")}>
          <div className="grab" />
          <div className="sheet-head"><h3>{_t("Твои частые")}</h3><button type="button" className="link-btn" onClick={() => setEdit(false)}>{_t("Готово")}</button></div>
          <p className="tiny">{_t("Отметь до 4 сервисов, они будут сверху. Остальные места займут те, что ты открываешь чаще.")}</p>
          <div className="svt-icons">
            {Object.values(all).map((t) => (
              <button key={t.id} type="button" className={`svt-sm${pins.includes(t.id) ? ' on' : ''}`} aria-pressed={pins.includes(t.id)} onClick={() => togglePin(t.id)}>
                <span className="svt-ic"><SvcIcon k={ik(t.id)} size={52} />{pins.includes(t.id) ? <i className="svt-ok">✓</i> : null}</span>
                <span>{t.title}</span>
              </button>
            ))}
          </div>
          {pins.length > 0 && <button type="button" className="link-btn" onClick={() => savePins([])}>{_t("Сбросить, пусть подбираются сами")}</button>}
        </div>
      </>}
    </div>
  );
}
