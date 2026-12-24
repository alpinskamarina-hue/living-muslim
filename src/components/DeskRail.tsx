import { ANCHOR_LABEL, type AppState, type Anchor, type Habit } from '../types';
import { type DayTimes, windowState } from '../prayer';
import { hhmm } from '../dates';
import { AiFace } from '../aiLook';
import { _t, _tj } from '../i18n';

/** The useful column on the right of a laptop screen (07.12.2026): prayer times, «Сейчас» and the assistant.
 *  Only shown from 1100px; on a phone and a tablet the same things live in the Today header. */
export function DeskRail({ state, times, now, place, nextUp, onStart, onAsk }: {
  state: AppState; times: DayTimes; now: Date; place: string; nextUp?: Habit;
  onStart: () => void; onAsk: () => void;
}) {
  const ws = windowState(times, now);
  const rows: (Anchor | 'sunrise')[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const name = (a: Anchor | 'sunrise') => (a === 'sunrise' ? _t("Восход") : ANCHOR_LABEL[a].ru);
  const mins = ws.next ? Math.max(0, Math.round((times[ws.next].getTime() - now.getTime()) / 60000)) : 0;
  const left = mins >= 60 ? _tj("через {0} ч {1} мин", Math.floor(mins / 60), mins % 60) : _tj("через {0} мин", mins);
  const nowAnchor: Anchor = ws.current ?? 'fajr';
  return (
    <aside className="dk-rail" aria-label={_t("Полезная колонка")}>
      <section className="dk-card">
        <h3 className="dk-h">{_t("Время намаза")}<small>{place}</small></h3>
        {rows.map((a) => {
          const isNext = a !== 'sunrise' && a === ws.next;
          const isNow = a !== 'sunrise' && a === ws.current && !(a === 'fajr' && now >= times.sunrise); // Fajr ends at sunrise
          return (
            <div key={a} className={`dk-pr${isNext ? ' next' : ''}${isNow ? ' cur' : ''}`}>
              <span>{name(a)}</span><b>{hhmm(times[a])}</b>
              <i>{isNext ? left : isNow ? _t("сейчас") : ''}</i>
            </div>
          );
        })}
      </section>
      <section className="dk-card dk-now">
        <h3 className="dk-h">{_t("Сейчас")}</h3>
        <p className="dk-now-t">{nextUp ? nextUp.action : _tj("Время: {0}", ANCHOR_LABEL[nowAnchor].ru)}</p>
        <p className="dk-now-s">{nextUp ? [ANCHOR_LABEL[nextUp.anchor].after, nextUp.min].filter(Boolean).join(' · ') : ws.next ? _tj("Дальше {0} в {1}", ANCHOR_LABEL[ws.next].ru, hhmm(times[ws.next])) : _t("День подходит к концу")}</p>
        <button type="button" className="dk-btn" onClick={onStart}>{nextUp ? _t("Открыть день") : _t("Добавить привычку")}</button>
      </section>
      <section className="dk-card dk-ai">
        <h3 className="dk-h"><AiFace s={state.settings} size={26} />{_t("Помощник")}</h3>
        <p className="dk-ai-b">{_t("Спроси о намазе, привычках, целях или о чём угодно в приложении.")}</p>
        <button type="button" className="dk-ai-in" onClick={onAsk}>{_t("Спросить что-нибудь…")}</button>
      </section>
    </aside>
  );
}
