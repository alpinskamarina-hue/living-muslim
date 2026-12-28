import { useEffect, useRef, useState } from 'react';
import type { Anchor, AppState } from '../types';
import { ANCHORS, ANCHOR_LABEL } from '../types';
import { addDays, fromKey } from '../dates';
import { _t, _tj, LOC } from '../i18n';
import { track } from '../usage';
import { IcT } from './LIcon';
import {
  RAWATIB, RAWATIB_RAK, type SunnahGroup, type SunnahItem, SUNNAH, rawatibRak, rawatibStreak, setSunnahPref, sunnahDone,
  sunnahLine, sunnahPrefs, sunnahShown, toggleSunnah,
} from '../sunnah';

type Update = (fn: (s: AppState) => AppState) => void;

function Chip({ it, on, onTap }: { it: SunnahItem; on: boolean; onTap: () => void }) {
  return (
    <button type="button" className={`sn${on ? ' on' : ''}`} aria-pressed={on} onClick={onTap}>
      <i aria-hidden="true" />{it.label()}{it.sub && !on ? <small>{it.sub()}</small> : null}
    </button>
  );
}

/** Tapping a sunnah chip: marks or clears it; a mark shows a short line for 2 seconds. */
export function useSunnahTap(state: AppState, update: Update, day: string) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const tap = (it: SunnahItem) => {
    const marking = !sunnahDone(state, day, it.id);
    update((s) => toggleSunnah(s, day, it.id));
    window.clearTimeout(timer.current);
    if (marking) {
      track('sunnah', 'sunnah');
      setMsg(sunnahLine(toggleSunnah(state, day, it.id), day, it));
      timer.current = window.setTimeout(() => setMsg(null), 2000);
    } else setMsg(null);
  };
  return { msg, tap };
}

/** «СУННА [2 до] [Духа]» under a prayer on Today. */
export function SunnahRow({ state, day, at, onTap }: { state: AppState; day: string; at: Anchor; onTap: (it: SunnahItem) => void }) {
  if (!sunnahPrefs(state).today) return null;
  const list = sunnahShown(state, at);
  if (!list.length) return null;
  return (
    <div className="sn-row" role="group" aria-label={_t("Сунна")}>
      <span className="sn-l">{_t("сунна")}</span>
      {list.map((it) => <Chip key={it.id} it={it} on={sunnahDone(state, day, it.id)} onTap={() => onTap(it)} />)}
    </div>
  );
}

export function SunnahToast({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <div className="sn-toast" role="status">{msg}</div>;
}

const NOTE: Partial<Record<Anchor, () => string>> = {
  isha: () => _t("витр до Фаджра"),
};

const GROUPS: { g: SunnahGroup; t: () => string; s: () => string }[] = [
  { g: 'rawatib', t: () => _t("Раватиб, 12 ракаатов"), s: () => _t("2 до Фаджра · 4 до и 2 после Зухра · 2 после Магриба · 2 после Иша") },
  { g: 'duha', t: () => _t("Духа"), s: () => _t("После Фаджра, когда солнце поднимется, до Зухра. 2–8 ракаатов") },
  { g: 'witr', t: () => _t("Витр"), s: () => _t("У ханафитов ваджиб, у остальных сунна") },
  { g: 'tahajjud', t: () => _t("Тахаджуд"), s: () => _t("Ночью, лучше в последней трети") },
  { g: 'extra', t: () => _t("Дополнительные"), s: () => _t("4 до Асра, 4 до Иша (не муаккада)") },
  { g: 'today', t: () => _t("Показывать на «Сегодня»"), s: () => _t("Маленькие отметки под намазом") },
];

const ROWS: { k: string; t: () => string; ids: string[] }[] = [
  { k: 'rawatib', t: () => _t("Раватиб"), ids: RAWATIB.map((x) => x.id) },
  { k: 'witr', t: () => _t("Витр"), ids: ['witr'] },
  { k: 'duha', t: () => _t("Духа"), ids: ['duha'] },
  { k: 'tahajjud', t: () => _t("Тахаджуд"), ids: ['tahajjud'] },
  { k: 'extra', t: () => _t("Доп."), ids: ['asr_b', 'isha_b'] },
];

/** Practice → «Сунна-намазы»: today by prayer, the week, what to mark. */
export function SunnahPage({ state, update, today, onExit }: { state: AppState; update: Update; today: string; onExit: () => void }) {
  const sn = useSunnahTap(state, update, today);
  const prefs = sunnahPrefs(state);
  const rak = rawatibRak(state, today);
  const streak = rawatibStreak(state, today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const weekRak = week.reduce((n, d) => n + rawatibRak(state, d), 0);
  const rows = ROWS.filter((r) => prefs[r.k as SunnahGroup]);
  const cell = (d: string, ids: string[]) => {
    const n = ids.filter((id) => sunnahDone(state, d, id)).length;
    return n === ids.length ? 'f' : n ? 'p' : '';
  };
  const dow = (d: string) => fromKey(d).toLocaleDateString(LOC, { weekday: 'short' }).replace('.', '');
  return (
    <div className="page snx">
      <button type="button" className="link-btn pro-back" onClick={onExit}><IcT t={_t("← Развитие")} /></button>
      <h1 className="page-h">{_t("Сунна-намазы")}</h1>
      <p className="page-sub">{_t("Раватиб вокруг фардов, духа, витр и тахаджуд. Для себя, без оценок.")}</p>
      <div className="snx-card snx-hd">
        <span className="snx-q">{_t("«Тому, кто совершает двенадцать ракаатов днём и ночью, Аллах построит дом в Раю»")}</span>
        <small>{_t("Умм Хабиба, Муслим, 728")}</small>
      </div>
      {prefs.rawatib && (
        <div className="snx-card">
          <div className="snx-big"><b>{_tj("{0} из {1}", rak, RAWATIB_RAK)}</b><span>{_t("ракаатов раватиб сегодня")}</span></div>
          <div className="sn-prog"><i style={{ width: `${Math.round((rak / RAWATIB_RAK) * 100)}%` }} /></div>
          {streak > 0 && <span className="snx-streak">{_t("Серия: {0} дн. все 12", streak)}</span>}
        </div>
      )}
      <div className="snx-card">
        {ANCHORS.map((a) => {
          const list = sunnahShown(state, a);
          if (!list.length) return null;
          return (
            <div key={a} className="snx-r">
              <span><b>{ANCHOR_LABEL[a].ru}</b>{NOTE[a] && list.some((x) => x.at === a && x.g !== 'rawatib' && x.g !== 'extra') && <small>{NOTE[a]!()}</small>}</span>
              <div className="snx-chips">{list.map((it) => <Chip key={it.id} it={it} on={sunnahDone(state, today, it.id)} onTap={() => sn.tap(it)} />)}</div>
            </div>
          );
        })}
        {!SUNNAH.some((x) => prefs[x.g]) && <p className="tiny">{_t("Ничего не выбрано. Включи ниже, что хочешь отмечать.")}</p>}
      </div>

      {rows.length > 0 && <>
        <h3 className="snx-h">{_t("Неделя")}</h3>
        <div className="snx-card">
          <div className="snx-wk">
            <span />{week.map((d) => <span key={d} className="h">{dow(d)}</span>)}
            {rows.map((r) => [
              <span key={r.k} className="n">{r.t()}</span>,
              ...week.map((d) => <i key={r.k + d} className={`${cell(d, r.ids)}${d === today ? ' t' : ''}`} />),
            ])}
          </div>
          <p className="tiny" style={{ margin: '10px 0 0' }}>
            {_t("Полная клетка: всё сделано, светлая: часть.")}{prefs.rawatib ? ' ' + _t("За неделю {0} из {1} ракаатов раватиб.", weekRak, RAWATIB_RAK * 7) : ''}
          </p>
        </div>
      </>}

      <h3 className="snx-h">{_t("Что отмечать")}</h3>
      <div className="nk-grp">
        {GROUPS.map((x) => (
          <label key={x.g} className="nk-r"><span>{x.t()}<small>{x.s()}</small></span>
            <span className="switch"><input type="checkbox" checked={prefs[x.g]} onChange={(e) => update((s) => setSunnahPref(s, x.g, e.target.checked))} /><span /></span></label>
        ))}
      </div>
      <p className="tiny">{_t("Число ракаатов по мазхабам немного различается. Отмечай так, как молишься сам, детали уточняй у своего имама.")}</p>
      <SunnahToast msg={sn.msg} />
    </div>
  );
}

/** Line under «Сунна-намазы» in Practice. */
export function sunnahSub(state: AppState, today: string): string {
  const p = sunnahPrefs(state);
  if (p.rawatib) {
    const r = rawatibRak(state, today), n = rawatibStreak(state, today);
    return _t("{0} из {1} ракаатов сегодня", r, RAWATIB_RAK) + (n > 1 ? _t(" · серия {0}", n) : '');
  }
  const done = sunnahShown(state).filter((x) => sunnahDone(state, today, x.id)).length;
  return done ? _t("Сегодня отмечено: {0}", done) : _t("Раватиб, духа, витр, тахаджуд");
}
