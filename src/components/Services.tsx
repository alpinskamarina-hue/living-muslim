// The «Сервисы» tab (mockup approved 04.12.2026): every everyday tool as a tile, by group, each with ↗ to send it
// to a friend (the friend opens it at living-muslim.app/… without signing in). «Развитие» keeps what makes you grow.
// The screens themselves are the same ones as before: Practice opens them (sadaqa, basket, food, workouts, umrah),
// App opens the full-screen ones (qibla, safar, halal, khutba, Ramadan, assistant).
import { useState, type ReactNode } from 'react';
import type { AppState } from '../types';
import { ANCHORS, ANCHOR_LABEL } from '../types';
import type { DayTimes } from '../prayer';
import { hhmm } from '../dates';
import { LANG, _t, _tj, isEn, nw } from '../i18n';
import { PIcon } from './PIcon';
import { Hint } from './Guide';
import { IcT } from './LIcon';
import { ShareBtn, type ShareSpec } from './SvcShare';
import { arabicSpec, englishSpec, askSpec, foodSpec, halalSpec, khutbaSpec, mosquesSpec, newPathSpec, prayerSpec, qiblaSpec, ramadanSpec, servicesSpec, nikahSpec, umrahSpec, workoutSpec, zakatSpec } from './SvcSpecs';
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

type Tile = { id: string; ic: string; title: string; sub: string; open: () => void; spec?: () => ShareSpec; badge?: number };

export function Services({ state, today, times, avatar, umPinned, umBadge, onMode, onSafar, onHalal, onKhutba, onRamadan, onQibla, onAsk, onUmrah }: Props) {
  const [q, setQ] = useState('');
  const [prayer, setPrayer] = useState(false);
  const s = state.settings;
  const rm = ramadanMonth(today);
  const rDay = ramadanDay(today);
  const days = (n: number) => nw(LANG, n, ['день', 'дня', 'дней'], ['day', 'days']);
  const rSpec = () => ramadanSpec(s, { state: rm.state, daysTo: rm.daysTo, day: rDay, suhoor: times?.fajr ?? new Date(), iftar: times?.maghrib ?? new Date() });
  const go = (id: string, f: () => void) => () => { track('services', `open_${id}`); window.scrollTo(0, 0); f(); };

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
  const groups: [string, Tile[]][] = [
    [_t("Намаз и дорога"), [
      ...(times ? [{ id: 'prayer', ic: 'clock', title: _t("Время намаза"), sub: _t("На сегодня, для твоего города"), open: go('prayer', () => setPrayer(true)), spec: () => prayerSpec(s, times) }] : []),
      ...(onQibla ? [{ id: 'qibla', ic: 'compass', title: _t("Кибла"), sub: _t("Направление на Каабу"), open: go('qibla', () => onQibla('qibla')), spec: qiblaSpec },
        { id: 'mosques', ic: 'mosque', title: _t("Мечети рядом"), sub: _t("Карта, рейтинг, часы"), open: go('mosques', () => onQibla('mosques')), spec: mosquesSpec }] : []),
      ...(umPinned ? [] : [um]),
      { id: 'safar', ic: 'compass', title: _t("Сафар"), sub: state.trip ? _tj("Поездка: {0}", state.trip.place) : _t("Поездка, сокращённые намазы"), open: go('safar', onSafar) },
    ]],
    // «Арабский» и «Английский» (05.12.2026): the same «Языки» screen, opened on that language.
    [_t("Учёба"), [
      { id: 'arabic', ic: 'lang', title: _t("Арабский"), sub: langSub('ar'), open: go('arabic', () => onMode('langs', 'ar')), spec: arabicSpec },
      ...(isEn ? [] : [{ id: 'english', ic: 'lang', title: _t("Английский"), sub: langSub('en'), open: go('english', () => onMode('langs', 'en')), spec: englishSpec }]),
    ]],
    [_t("Халяль и дом"), [
      ...(onHalal ? [{ id: 'halal', ic: 'scan', title: _t("Халяль-сканер"), sub: hN ? _tj("Проверено: {0}", hN) : _t("Штрихкод в магазине"), open: go('halal', onHalal), spec: halalSpec }] : []),
      { id: 'basket', ic: 'cart', title: _t("Корзина"), sub: b.trip ? _t("Идёт поход в магазин") : bN ? _tj("В списке {0}", bN) : _t("Покупки с бюджетом"), open: go('basket', () => onMode('basket')) },
      { id: 'food', ic: 'apple', title: _t("Питание"), sub: _t("Фото еды и калории"), open: go('food', () => onMode('food')), spec: foodSpec },
      { id: 'workout', ic: 'dumbbell', title: _t("Здоровье"), sub: _t("Тренировки, сон, вода"), open: go('workout', () => onMode('health')), spec: workoutSpec },
    ]],
    [_t("Деньги и добро"), [
      { id: 'sadaqa', ic: 'heart', title: _t("Садака"), sub: sqN ? _tj("Серия {0}", days(sqN)) : _t("Каждый день понемногу"), open: go('sadaqa', () => onMode('sadaqa')) },
      { id: 'zakat', ic: 'scale', title: _t("Закят"), sub: _t("Посчитать за минуту"), open: go('zakat', () => onMode('sadaqa', 'zakat')), spec: zakatSpec },
    ]],
    [_t("Слушать и спросить"), [
      ...(onKhutba ? [{ id: 'khutba', ic: 'mic', title: _t("Перевод хутбы"), sub: _t("Живой текст в мечети"), open: go('khutba', onKhutba), spec: khutbaSpec }] : []),
      ...(onAsk ? [{ id: 'ask', ic: 'chat', title: _t("Помощник"), sub: _t("Вопросы о намазе, Коране, привычках"), open: go('ask', onAsk), spec: askSpec }] : []),
    ]],
    [_t("Особые дни"), [
      { id: 'ramadan', ic: 'moon', title: _t("Рамадан"), sub: rDay ? _tj("День {0}", rDay) : rm.state === 'next' ? _tj("Через {0}", days(rm.daysTo)) : _t("Пост, хатм, ночи"), open: go('ramadan', onRamadan), spec: rSpec },
      { id: 'new', ic: 'sunrise', title: _t("Новый путь"), sub: state.newpath?.on ? _tj("День {0} из 40", pathNow(state, today).day) : _t("Для новых мусульман"), open: go('new', () => openPath({ v: 'list' })), spec: newPathSpec },
    ]],
    [_t("Семья"), [
      { id: 'nikah', ic: 'rings', title: _t("Никах"), sub: _t("Через вали и своих людей"), open: go('nikah', () => { location.href = `${LANG === 'en' ? '/en' : ''}/nikah`; }), spec: nikahSpec },
    ]],
  ];
  const needle = q.trim().toLowerCase();
  const fit = (t: Tile) => !needle || `${t.title} ${t.sub}`.toLowerCase().includes(needle);
  const shown = groups.map(([n, ts]) => [n, ts.filter(fit)] as [string, Tile[]]).filter(([, ts]) => ts.length);

  const tile = (t: Tile, pin?: boolean) => (
    <div key={t.id} className={`svt${pin ? ' pin' : ''}`}>
      <button type="button" className="svt-open" onClick={t.open}>
        <PIcon k={t.ic} badge={t.badge} />
        <b>{t.title}</b>
        <small>{t.sub}</small>
      </button>
      {t.spec && <ShareBtn spec={t.spec()} label="" cls="svt-sh" aria={_tj("Поделиться: {0}", t.title)} />}
    </div>
  );

  return (
    <div className="page svt-page">
      <div className="svt-hrow"><h1 className="page-h">{_t("Сервисы")}</h1>{avatar}</div>
      <p className="page-sub">{_t("Инструменты на каждый день. Стрелкой можно отправить другу.")}</p>
      <Hint id="services" />
      <input className="svt-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти сервис")} aria-label={_t("Найти сервис")} />

      {!needle && (rDay || rm.state === 'next') && (
        <button type="button" className="svt-ban" onClick={go('ramadan', onRamadan)}>
          <span><small>{rDay ? _t("РАМАДАН") : _t("ДО РАМАДАНА")}</small><b>{rDay ? _tj("День {0} из {1}", rDay, rm.days.length) : days(rm.daysTo)}</b><small>{_t("Сухур и ифтар для твоего города")}</small></span>
          <PIcon k="moon" />
        </button>
      )}
      {!needle && state.trip && (
        <button type="button" className="pseason" onClick={go('safar', onSafar)}>
          <PIcon k="compass" />
          <span><b>{_tj("Ты в поездке: {0}", state.trip.place)}</b><small>{_t("Сокращённые намазы, кибла, дуа путника")}</small></span><em>›</em>
        </button>
      )}
      {umPinned && fit(um) && <div className="svt-grid svt-one">{tile(um, true)}</div>}

      {shown.map(([name, ts]) => (
        <div key={name}>
          <div className="pgl">{name}</div>
          <div className="svt-grid">{ts.map((t) => tile(t))}</div>
        </div>
      ))}
      {!shown.length && !(umPinned && fit(um)) && <p className="tiny">{_t("Ничего не нашлось. Попробуй другое слово.")}</p>}

      {!needle && (
        <div className="svt-all">
          <b>{_t("Поделиться всеми сразу")}</b>
          <small>{_t("Ссылка на страницу со всеми сервисами: друг откроет их без входа.")}</small>
          <ShareBtn spec={servicesSpec()} label={_t("Отправить другу")} ghost />
        </div>
      )}
    </div>
  );
}
