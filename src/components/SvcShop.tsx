// One look for every service (30.12.2026, Ильгиз: «везде единый стандарт», as «Город света» of GameShop.tsx): a wide picture
// on the shelf and a page as in an app store: the cover, «Открыть» and «Поделиться», true facts, real screens.
import { useState, type ReactNode } from 'react';
import { LANG, _t, nw } from '../i18n';
import { avgText, ratingsN, type SvcStat } from '../svcReviews';
import { numText, roundText, type SvcPeople } from '../svcPeople';
import { track } from '../usage';
import { Why } from './SvcPeople';
import { SvcIcon } from './SvcIcon';
import { ShareBtn, type ShareSpec } from './SvcShare';
import { IcT } from './LIcon';
import { SHOP } from '../svcShop';

const people = (n: number) => nw(LANG, n, ['человек', 'человека', 'человек'], ['person', 'people']).replace(/^\S+\s/, '');

export interface ShelfCard { id: string; title: string; pitch: string; tag?: string }
/** The row of wide pictures of a shelf: swiped sideways; a tap opens the page, the button the service. */
export function SvcCovers({ items, onOpen, onGo }: { items: ShelfCard[]; onOpen: (id: string) => void; onGo: (id: string) => void }) {
  return (
    <div className="sh-row">
      {items.map((x) => (
        <div key={x.id} className="gsh-ban" role="button" tabIndex={0} aria-label={x.title} onClick={() => onOpen(x.id)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(x.id); }}>
          <img src={`/svc-page/${x.id}.webp`} alt="" loading="lazy" style={{ objectPosition: SHOP[x.id].pos }} />
          {x.tag && <i>{x.tag}</i>}
          <div><span><b>{x.title}</b><small>{x.pitch}</small></span>
            <button type="button" onClick={(e) => { e.stopPropagation(); onGo(x.id); }}>{x.id === 'games' ? _t("Играть") : _t("Открыть")}</button></div>
        </div>
      ))}
    </div>
  );
}

/** The top of a service's page, down to «Как выглядит внутри». */
export function SvcTop({ id, ic, title, back, onBack, pitch, status, s, p, onGo, spec, cta }: { id: string; ic: string; title: string; back: string; onBack: () => void; pitch: string; status: string; s?: SvcStat; p: SvcPeople; onGo: () => void; spec?: ShareSpec; cta?: ReactNode }) {
  const h = SHOP[id], n = p.people[id], c = p.circle[id];
  const [why, setWhy] = useState(false);
  const askWhy = () => { track('store', 'people_why'); setWhy(true); };
  const facts: { k: string; a: string; b: string; c: string; go?: () => void }[] = [
    ...(n ? [{ k: 'n', a: _t("Пользуются"), b: roundText(n), c: people(n), go: askWhy }] : []),
    ...(s?.avg ? [{ k: 'rate', a: _t("Оценка"), b: `${avgText(s.avg)} ★`, c: ratingsN(s.n), go: () => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' }) }] : []),
    ...(c ? [{ k: 'circle', a: _t("В твоём круге"), b: numText(c), c: _t("пользуются"), go: askWhy }] : []),
    ...h.facts().map(([a, b, c]) => ({ k: a, a, b, c })),
  ].slice(0, 3);
  return (
    <>
      <div className="gsh-cover"><img src={`/svc-page/${id}.webp`} alt="" style={{ objectPosition: h.pos }} /><button type="button" onClick={onBack}><IcT t={back} /></button></div>
      <div className="gsh-head"><SvcIcon k={ic} size={76} /><div><h1>{title}</h1><p>{pitch}</p><small>{status}</small></div></div>
      <div className="svs-cta gsh-cta">
        {cta ?? <button type="button" className="svs-b1" onClick={onGo}>{_t("Открыть")}</button>}
        {spec && <ShareBtn spec={spec} label={_t("Поделиться")} cls="svs-b3" />}
      </div>
      <div className="sp-facts">{facts.map((x) => { const b = <><small>{x.a}</small><b>{x.b}</b><small>{x.c}</small></>; return x.go ? <button key={x.k} type="button" data-f={x.k} onClick={x.go}>{b}</button> : <div key={x.k}>{b}</div>; })}</div>
      {why && <Why ic={ic} onClose={() => setWhy(false)} />}
      {h.shots && <><div className="pgl">{_t("Как выглядит внутри")}</div>
      <div className="gsh-shots" role="group" aria-label={_t("Как выглядит внутри")} tabIndex={0}>
        {[...h.shots].map((x) => <img key={x} src={`/svc-page/${id}-${x}-${LANG === 'en' && !h.ru ? 'en' : 'ru'}.webp`} alt="" loading="lazy" width={560} height={1120} />)}
      </div></>}
    </>
  );
}
