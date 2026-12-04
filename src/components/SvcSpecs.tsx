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

// ───── Wave 2: Quran, azkar, khutba, courses, «Новый путь» ─────

/** A surah, or one ayah of it (the card shows the Arabic and the translation; the picture draws them too). */
export function quranSpec(n: number, name: string, a?: number, ar?: string, tr?: string): ShareSpec {
  const ref = a ? `${n}:${a}` : String(n);
  return {
    s: 'quran', k: a ? `${n}/${a}` : String(n), sec: 'quran', head: a ? _t("Поделиться аятом") : _t("Поделиться сурой"),
    kick: a ? `${_t("Коран")} · ${ref}` : `${_t("Коран")} · ${_tj("сура {0}", n)}`,
    foot: a ? _tj("Сура «{0}», аят {1}", name, a) : _tj("Сура «{0}»", name),
    body: (
      <>
        {ar && <b className="sv-pc-ar" lang="ar" dir="rtl">{ar.length > 220 ? `${ar.slice(0, 218)}…` : ar}</b>}
        {!ar && <b className="sv-pc-h">{name}</b>}
        {tr && <small>{tr.length > 200 ? `${tr.slice(0, 198)}…` : tr}</small>}
      </>
    ),
    text: a ? `${tr ? `«${tr.length > 160 ? `${tr.slice(0, 158)}…` : tr}» ` : ''}(${_tj("Коран {0}", ref)}). ${_t("Читать и слушать дальше:")}`
      : _tj("Сура «{0}» с переводом смыслов и чтецом:", name),
  };
}

export function quranHomeSpec(): ShareSpec {
  return {
    s: 'quran', sec: 'quran', kick: _t("Коран"), foot: _t("Читай и слушай бесплатно"),
    body: <><b className="sv-pc-h">{_t("Коран с переводом и 240 чтецами")}</b><small>{_t("114 сур, перевод смыслов и транскрипция. Без входа.")}</small></>,
    text: _t("Коран с переводом смыслов, транскрипцией и 240 чтецами, бесплатно:"),
  };
}

/** «Напомнить другу»: the morning or evening set. */
export function azkarSpec(part: 'm' | 'e'): ShareSpec {
  const t = part === 'm' ? _t("Утренние азкары") : _t("Вечерние азкары");
  return {
    s: 'azkar', q: { p: part }, sec: 'azkar', head: _t("Напомнить другу"), kick: _t("Азкары"), foot: _t("5 минут утром и вечером"),
    body: <><b className="sv-pc-h">{`${t} · ${_t("5 минут")}`}</b><small>{_t("С транскрипцией и переводом, счётчик нажатием. Без входа.")}</small></>,
    text: part === 'm' ? _t("Напоминаю про утренние азкары, тут всё по порядку со счётчиком:") : _t("Напоминаю про вечерние азкары, тут всё по порядку со счётчиком:"),
  };
}

export function khutbaSpec(): ShareSpec {
  return {
    s: 'khutba', sec: 'khutba', kick: _t("Перевод хутбы"), foot: _t("Понимай каждую джуму"),
    body: <><b className="sv-pc-h">{_t("Перевод хутбы прямо в мечети")}</b><small>{_t("Телефон слушает имама и показывает перевод текстом.")}</small></>,
    text: _t("Если не понимаешь хутбу на арабском: телефон слушает имама и показывает перевод текстом."),
  };
}

export function coursesSpec(): ShareSpec {
  return {
    s: 'courses', sec: 'videos', kick: _t("Курсы"), foot: _t("Первый урок без входа"),
    body: <><b className="sv-pc-h">{_t("Курсы по исламу и жизни")}</b><small>{_t("Короткие видеоуроки с заметками и тестами. Бесплатно.")}</small></>,
    text: _t("Бесплатные курсы: сира, история пророков, намаз, бизнес, здоровье. Короткие уроки с тестами:"),
  };
}

export function courseSpec(id: string, title: string, lessons?: number): ShareSpec {
  return {
    s: 'course', k: id, sec: 'videos', head: _t("Позвать друга на курс"), kick: _t("Курс"), foot: _t("Первый урок без входа"),
    body: <><b className="sv-pc-h">{title}</b><small>{lessons ? _tj("{0} уроков · с тестом в конце · бесплатно", lessons) : _t("Видеоуроки с тестом в конце · бесплатно")}</small></>,
    text: _tj("Давай пройдём курс «{0}» вместе? Первый урок открыт:", title),
  };
}

export function newPathSpec(): ShareSpec {
  return {
    s: 'new', sec: 'newpath', head: _t("Отправить тому, кто недавно пришёл в ислам"), kick: _t("Новый путь"), foot: _t("По одному шагу в день"),
    body: <><b className="sv-pc-h">{_t("Новый путь · 40 маленьких шагов")}</b><small>{_t("Для тех, кто недавно принял ислам. Спокойно и без спешки.")}</small></>,
    text: _t("Здесь спокойно и по шагу в день: шахада, чистота, омовение, первый намаз. Может пригодиться:"),
  };
}
