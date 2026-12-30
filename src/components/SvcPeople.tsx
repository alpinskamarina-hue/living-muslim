// The line under a service in a list, the strip on its page, and «Откуда это число» (28.12.2026, src/svcPeople.ts, mockup services-reviews/people).
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LANG, _t, nw } from '../i18n';
import { track } from '../usage';
import { avgText, ratingsN, type SvcStat } from '../svcReviews';
import { labelOf, numText, roundText, type SvcPeople } from '../svcPeople';
import { SvcIcon } from './SvcIcon';

/** «★ 4,7 · пользуются 1 240», or one label, or nothing. */
export function SvcLine({ id, s, p }: { id: string; s?: SvcStat; p: SvcPeople }) {
  const l = labelOf(id, p);
  const n = l?.k === 'n' ? _t("пользуются {0}", numText(l.n!)) : '';
  return (
    <>
      {s?.avg ? <em className="rv-line">★ {avgText(s.avg)} <u>· {n || s.n}</u></em> : n ? <em className="rv-line"><u>{n}</u></em> : null}
      {l && l.k !== 'n' && <em className={`sp-tag ${l.k}`}>{l.k === 'circle' ? _t("В твоём круге: {0}", l.n!) : l.k === 'hot' ? _t("Популярно на неделе") : l.k === 'new' ? _t("Новое") : _t("Выбор команды")}</em>}
    </>
  );
}

/** Up to three facts under the buttons, as in the App Store. Fewer than two: no strip. */
export function SvcFacts({ id, ic, s, p, place, of }: { id: string; ic: string; s?: SvcStat; p: SvcPeople; /** 0 = not on the shelf */ place: number; of: number }) {
  const [why, setWhy] = useState(false);
  const cells: { k: string; a: string; b: string; c: string }[] = [];
  const n = p.people[id], c = p.circle[id];
  const rate = s?.avg ? { k: 'rate', a: _t("Оценка"), b: `${avgText(s.avg)} ★`, c: ratingsN(s.n) } : null;
  if (n) cells.push({ k: 'n', a: _t("Пользуются"), b: roundText(n), c: nw(LANG, n, ['человек', 'человека', 'человек'], ['person', 'people']).replace(/^\S+\s/, '') });
  if (n && rate) cells.push(rate);
  if (c) cells.push({ k: 'circle', a: _t("В твоём круге"), b: numText(c), c: _t("пользуются") });
  if (place) cells.push({ k: 'place', a: _t("Чаще всего"), b: _t("№ {0}", place), c: _t("из {0}", of) });
  if (p.hot.includes(id)) cells.push({ k: 'hot', a: _t("На этой неделе"), b: _t("Популярно"), c: _t("среди всех") });
  // the stars always have a place: with «будь первым» while there are none
  const stars = rate ?? { k: 'rate', a: _t("Оценка"), b: '★', c: s?.n ? ratingsN(s.n) : _t("будь первым") };
  const show = !cells.length ? [] : cells.includes(rate!) ? cells.slice(0, 3) : [...cells.slice(0, 2), stars];
  if (show.length < 2) return rate ? <button type="button" className="sp-rate" onClick={toReviews}>★ {avgText(s!.avg!)} · {ratingsN(s!.n)}</button> : null;
  return (
    <>
      <div className="sp-facts">
        {show.map((x) => (
          <button key={x.k} type="button" data-f={x.k} onClick={() => { if (x.k === 'rate') toReviews(); else { track('store', 'people_why'); setWhy(true); } }}>
            <small>{x.a}</small><b>{x.b}</b><small>{x.c}</small>
          </button>
        ))}
      </div>
      {why && <Why ic={ic} onClose={() => setWhy(false)} />}
    </>
  );
}
const toReviews = () => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' });

export function Why({ ic, onClose }: { ic: string; onClose: () => void }) {
  const one = (t: string, b: ReactNode) => <><b>{t}</b><p>{b}</p></>;
  return createPortal(
    <>
      <div className="dim rv-dim" onClick={onClose} />
      <div className="sheet rv-sheet sp-why" role="dialog" aria-label={_t("Откуда это число")}>
        <div className="grab" />
        <div className="svt-mh"><SvcIcon k={ic} size={44} /><span><b>{_t("Откуда это число")}</b></span></div>
        {one(_t("Пользуются"), _t("Столько людей хотя бы раз открыли сервис в приложении. Роботов не считаем. Число появляется от 50 человек."))}
        {one(_t("В твоём круге"), _t("Сколько людей из твоих закрытых кругов открывали сервис за 90 дней. Пишем, только если таких трое и больше. Имена не показываем никому."))}
        {one(_t("Чаще всего"), _t("Место среди всех сервисов за 30 дней."))}
        <button type="button" className="svs-b1 w" onClick={onClose}>{_t("Понятно")}</button>
      </div>
    </>, document.body);
}
