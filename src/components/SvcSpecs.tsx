// What each service shares (wave 1): the card the friend sees, the message and the address. Used on the
// service pages (/prayer, /qibla, /zakat) and inside the app (Profile → Азан, Кибла, Садака → Закят).
// A person's own numbers (zakat amounts, test answers) never go into a card.
import type { Settings } from '../types';
import { ANCHORS, ANCHOR_LABEL } from '../types';
import type { DayTimes } from '../prayer';
import { hhmm } from '../dates';
import { LOC, _t, _tj } from '../i18n';
import type { ShareSpec } from './SvcShare';

const cityOf = (s: Settings) => String(s.place || '').split(',')[0].trim();
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };

/** Today's five prayer times for the person's place; the link carries the place so the preview shows them. */
export function prayerSpec(s: Settings, times: DayTimes): ShareSpec {
  const city = cityOf(s);
  const day = new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'long' }).format(new Date());
  const zone = tz();
  const q: Record<string, string> = zone ? { c: city.slice(0, 40), lat: s.lat.toFixed(2), lng: s.lng.toFixed(2), tz: zone, m: s.method, z: s.madhab } : {};
  return {
    s: 'prayer', q, sec: 'prayer', kick: _t("Время намаза"), foot: _t("Время для твоего города"),
    body: (
      <>
        <b className="sv-pc-h">{city ? `${city} · ${day}` : day}</b>
        <span className="sv-pc-times">
          {ANCHORS.map((a) => <span key={a}><small>{ANCHOR_LABEL[a].ru}</small><b>{hhmm(times[a])}</b></span>)}
        </span>
      </>
    ),
    text: city ? _tj("Время намаза в городе {0} на сегодня. Для своего города посмотри здесь:", city) : _t("Время намаза на сегодня. Для своего города посмотри здесь:"),
  };
}

export function qiblaSpec(): ShareSpec {
  return {
    s: 'qibla', sec: 'qibla', kick: _t("Кибла"), foot: _t("Кибла из любого места"),
    body: <><b className="sv-pc-h">{_t("Где кибла? Компас прямо в телефоне")}</b><small>{_t("Направление на Каабу и ближайшие мечети. Без входа.")}</small></>,
    text: _t("Кибла из любого места, компас прямо в телефоне:"),
  };
}

export function zakatSpec(): ShareSpec {
  return {
    s: 'zakat', sec: 'sadaqa', kick: _t("Закят"), foot: _t("Цифры не уходят с телефона"),
    body: <><b className="sv-pc-h">{_t("Посчитай свой закят за минуту")}</b><small>{_t("Нисаб по золоту или серебру. Твои суммы в карточку не попадают.")}</small></>,
    text: _t("Удобный калькулятор закята: нисаб по золоту или серебру, всё считает сам. Цифры остаются только на телефоне:"),
  };
}
