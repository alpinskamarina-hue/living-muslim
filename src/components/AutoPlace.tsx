import { useEffect, useRef, useState } from 'react';
import { checkPlace, skipFar, type PlaceResult, type Spot } from '../autoPlace';
import { _t } from '../i18n';
import { Ic } from './LIcon';
import type { AppState } from '../types';

type Update = (fn: (s: AppState) => AppState) => void;
/** Today listens to this and shows «Время намаза: город» in the header for a few seconds. */
export const PLACED_EVENT = 'lm:placed';
/** The Profile switch fires this when it is turned on, so the check runs right away. */
export const CHECK_EVENT = 'lm:place-check';

/**
 * Runs the quiet place check on open and whenever the app comes back to the screen.
 * Renders only the «далеко от дома» offer; nothing on Today itself.
 */
export function PlaceWatch({ state, update, today, onSafar }: { state: AppState; update: Update; today: string; onSafar: (spot: Spot) => void }) {
  const ref = useRef({ state, today });
  ref.current = { state, today };
  const [far, setFar] = useState<Extract<PlaceResult, { kind: 'far' }> | null>(null);

  useEffect(() => {
    let busy = false;
    const run = async (force = false) => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const r = await checkPlace(ref.current.state, ref.current.today, force);
        if (!r) return;
        if (r.kind === 'far') { setFar(r); return; }
        const { name, lat, lng } = r.spot;
        if (r.kind === 'home') update((s) => ({ ...s, settings: { ...s.settings, place: name, lat, lng, ...(r.by ? { placeBy: r.by } : {}) } }));
        else update((s) => (s.trip ? { ...s, trip: { ...s.trip, place: name, lat, lng } } : s));
        window.dispatchEvent(new CustomEvent(PLACED_EVENT, { detail: name }));
      } finally { busy = false; }
    };
    const t = setTimeout(() => run(), 1200);
    const vis = () => { if (document.visibilityState === 'visible') run(); };
    const now = () => run(true);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener(CHECK_EVENT, now);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener(CHECK_EVENT, now); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!far) return null;
  const { spot } = far;
  const liveHere = () => {
    update((s) => ({ ...s, settings: { ...s.settings, place: spot.name, lat: spot.lat, lng: spot.lng, placeBy: 'phone' } }));
    window.dispatchEvent(new CustomEvent(PLACED_EVENT, { detail: spot.name }));
    setFar(null);
  };
  return (
    <div className="place-ask" role="dialog" aria-label={_t("Ты далеко от дома")}>
      <div className="pa-top">
        <Ic e="pin" cls="lead" />
        <div>
          <b>{_t("Ты в {0} км от дома", far.km)}</b>
          <small>{_t("Сейчас: {0}. Дом: {1}.", spot.name, far.home)}</small>
        </div>
      </div>
      <p className="tiny">{_t("В поездке включи «Сафар»: время намаза будет по этому месту, а дом останется прежним.")}</p>
      <div className="pa-btns">
        <button type="button" className="pri-btn" onClick={() => { setFar(null); onSafar(spot); }}>{_t("Включить «Сафар»")}</button>
        <button type="button" className="ghost-btn" onClick={liveHere}>{_t("Я теперь живу здесь")}</button>
        <button type="button" className="link-btn" onClick={() => { skipFar(spot); setFar(null); }}>{_t("Не сейчас")}</button>
      </div>
    </div>
  );
}
