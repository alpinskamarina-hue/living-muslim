// «Кибла в <городе>» (SEO step 2, mockup approved 06.12.2026, /mnt/project-files/seo-cities/): /qibla/<city> shows the
// direction of the Kaaba from one city, the distance to Mecca and questions; the live compass stays on /qibla.
// The server writes the same into the page for search (api/_svc.js qcFaq).
import { useEffect } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { CITY, nearOf } from '../cities';
import { RM_PATH } from '../ramadanCity';
import { track } from '../usage';

const pre = () => (LANG === 'en' ? '/en' : '');
const KAABA = { lat: 21.4225, lng: 39.8262 };
function qiblaOf(lat: number, lng: number) {
  const r = Math.PI / 180, f1 = lat * r, f2 = KAABA.lat * r, dl = (KAABA.lng - lng) * r;
  const deg = Math.round(((Math.atan2(Math.sin(dl), Math.cos(f1) * Math.tan(f2) - Math.sin(f1) * Math.cos(dl)) / r) + 360) % 360);
  const a = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  return { deg, km: Math.round(2 * 6371 * Math.asin(Math.sqrt(a))) };
}
const DIRS = () => [_t("север"), _t("северо-северо-восток"), _t("северо-восток"), _t("восток-северо-восток"), _t("восток"), _t("восток-юго-восток"), _t("юго-восток"), _t("юго-юго-восток"), _t("юг"), _t("юго-юго-запад"), _t("юго-запад"), _t("запад-юго-запад"), _t("запад"), _t("запад-северо-запад"), _t("северо-запад"), _t("северо-северо-запад")];

export const isQiblaCity = (k?: string) => !!k && !!CITY[k];
export const qiblaLead = (k: string) => _tj("Направление на Каабу и расстояние до Мекки: {0}.", LANG === 'en' ? CITY[k].en : CITY[k].ru);

export function QiblaCityBody({ slug }: { slug: string }) {
  const c = CITY[slug];
  useEffect(() => { track('qibla', 'city'); }, []);
  const nameOf = (o: typeof c) => (LANG === 'en' ? o.en : o.ru);
  const inName = LANG === 'en' ? c.en : c.inRu;
  const { deg, km } = qiblaOf(c.lat, c.lng);
  const dir = DIRS()[Math.round(deg / 22.5) % 16];
  const kms = km.toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU');
  const faq: [string, string][] = [
    [_tj("В какую сторону кибла {0}?", inName), _tj("{0}° от севера по часовой стрелке, это {1}.", deg, dir)],
    [_tj("Сколько километров до Мекки, если ты {0}?", inName), _tj("Около {0} км по прямой (по дуге большого круга).", kms)],
    [_t("Как найти киблу без компаса?"), _tj("Встань лицом на север и повернись по часовой стрелке на {0}°. Или посмотри на михраб ближайшей мечети: он всегда к кибле.", deg)],
    [_t("Почему на карте линия кажется кривой?"), _t("Кибла считается по кратчайшему пути на шаре Земли, поэтому на плоской карте он выглядит дугой.")],
  ];
  const tip = { x: 100 + 70 * Math.sin((deg * Math.PI) / 180), y: 100 - 70 * Math.cos((deg * Math.PI) / 180) };
  return (
    <>
      <nav className="rmc-crumb" aria-label={_t("Навигация")}><a href={`${pre()}/qibla`}>{_t("Кибла")}</a> › <b>{nameOf(c)}</b></nav>
      <h1 className="rmc-h1">{_tj("Кибла {0}", inName)}</h1>
      <div className="h-card qc-card">
        <svg viewBox="0 0 200 200" className="qc-dial" role="img" aria-label={_tj("{0}° от севера", deg)}>
          <circle cx="100" cy="100" r="92" className="qc-ring" />
          <circle cx="100" cy="100" r="78" className="qc-face" />
          {[0, 90, 180, 270].map((a) => <text key={a} x={100 + 86 * Math.sin((a * Math.PI) / 180)} y={104 - 86 * Math.cos((a * Math.PI) / 180)} className="qc-n">{[_t("С"), _t("В"), _t("Ю"), _t("З")][a / 90]}</text>)}
          <line x1="100" y1="100" x2={tip.x} y2={tip.y} className="qc-arrow" />
          <circle cx="100" cy="100" r="5" className="qc-mid" />
          <text x={tip.x} y={tip.y + 7} className="qc-k">🕋</text>
        </svg>
        <div className="qc-two">
          <div><b>{deg}°</b><small>{_t("от севера по часовой")}</small></div>
          <div><b>{_tj("{0} км", kms)}</b><small>{_t("до Мекки")}</small></div>
        </div>
        <p className="qc-dir">{dir}</p>
      </div>
      <a className="pri-btn" href={`${pre()}/qibla`} onClick={() => track('qibla', 'city_compass')}>{_t("Открыть компас на телефоне")}</a>
      <h2 className="ct-h">{_t("Частые вопросы")}</h2>
      <div className="h-card ct-faq">{faq.map(([q, a]) => <div key={q}><b>{q}</b><p>{a}</p></div>)}</div>
      <h2 className="ct-h">{_t("Рядом")}</h2>
      <div className="ct-chips">{nearOf(c).map((o) => <a key={o.slug} href={`${pre()}/qibla/${o.slug}`}>{nameOf(o)}</a>)}</div>
      <h2 className="ct-h">{_tj("Ещё про {0}", nameOf(c))}</h2>
      <div className="ct-chips">
        <a href={`${pre()}/prayer/${c.slug}`}>{_tj("Время намаза {0} ›", inName)}</a>
        <a href={`${pre()}${RM_PATH}/${c.slug}`}>{_tj("Рамадан 2027 {0} ›", inName)}</a>
        <a href={`${pre()}/mosques`}>{_t("Мечети рядом")}</a>
      </div>
      <a className="link-btn ct-all" href={`${pre()}/prayer/cities`}>{_t("Все города")}</a>
    </>
  );
}
