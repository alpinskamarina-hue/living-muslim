// «Сухур и ифтар на почту» on /ramadan and /ramadan-2027/<city> (30.12.2026, mockup /mnt/project-files/comeback approved):
// the timetable a week before Ramadan, then two short letters, and nothing else. Sent by api/_letters.js.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Settings } from '../types';
import { authMe, mailMe } from '../auth';
import { CITIES, CITY } from '../cities';
import { LANG, _t, _tj } from '../i18n';
import { mailOffered, mailRamadan, ramWant, ramWanted } from '../mailRemind';
import { ramadanDates } from '../ramadanCity';
import { track } from '../usage';
import { EmailSheet } from './EmailSheet';

const near = (lat?: number, lng?: number): string => {
  if (lat === undefined || lng === undefined) return '';
  let best = '', km = 40; // further away the times are already another city's
  for (const c of CITIES) { const y = (c.lat - lat) * 111, x = (c.lng - lng) * 111 * Math.cos(lat * Math.PI / 180), d = Math.hypot(x, y); if (d < km) { km = d; best = c.slug; } }
  return best;
};

export function RamadanMail({ s, slug }: { s: Settings; slug?: string }) {
  const city = slug ?? near(s.lat, s.lng), c = CITY[city];
  const [st, setSt] = useState<'' | 'ask' | 'busy' | 'fail' | 'on'>('');
  const d = ramadanDates();
  const now = Date.now(), day = 864e5;
  const open = Boolean(d) && now < d!.start.getTime() + 18 * day; // after that only two letters are left, no timetable
  const save = async (k: string) => { setSt('busy'); const ok = await mailRamadan(k, s); setSt(ok ? 'on' : 'fail'); if (ok) track('push', 'ram_yes'); };
  useEffect(() => {
    if (!open || !mailOffered() || !authMe()) return;
    const w = ramWanted();
    if (w !== null) { void save(w); return; }
    let live = true;
    void mailMe().then((m) => { if (live && m && typeof m.ram === 'string' && m.ram === city) setSt((v) => v || 'on'); });
    return () => { live = false; };
  }, [city]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open || !mailOffered()) return null;
  const from = new Date(d!.start.getTime() - 7 * day);
  const when = new Intl.DateTimeFormat(LANG === 'en' ? 'en-GB' : 'ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(from);
  const go = () => { track('push', 'ram_open'); if (authMe()) { void save(city); return; } ramWant(city); setSt('ask'); };
  const head = c ? _tj("Сухур и ифтар {0} на почту", LANG === 'en' ? c.en : c.inRu) : _t("Сухур и ифтар на почту");
  return (
    <div className="rs-card rmm">
      {st === 'on' ? <div role="status">
        <b className="rs-t">{_t("Готово!")}</b>
        <p className="rs-sub">{now < from.getTime() ? _tj("Расписание придёт {0} на {1}.", when, authMe()?.email ?? '') : _tj("Расписание придёт в ближайшие два дня на {0}.", authMe()?.email ?? '')}</p>
      </div> : <>
        <b className="rs-t">{head}</b>
        <p className="rs-sub">{_t("За неделю до Рамадана пришлём расписание. Потом два коротких письма: перед последними десятью ночами и на Ид. Больше ничего.")}</p>
        {st === 'fail' && <p className="em-err" role="alert">{_t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.")}</p>}
        <button type="button" className="pri-btn" disabled={st === 'busy'} onClick={go}>{st === 'busy' ? _t("Включаю…") : _t("Прислать на почту")}</button>
        <p className="tiny">{_t("Бесплатно. Отписаться можно в любом письме.")}</p>
      </>}
      {st === 'ask' && createPortal(<div className="hp-ask"><EmailSheet why="remind" name={authMe()?.name || ''} head={_t("На какую почту прислать?")}
        text={_t("Три письма о Рамадане. Без пароля: пришлём код, и твой путь тоже сохранится. Отписаться можно в каждом письме.")}
        onClose={(r) => { ramWanted(); if (r?.signedIn) void save(city); else setSt(''); }} /></div>, document.querySelector('.hp') ?? document.body)}
    </div>
  );
}
