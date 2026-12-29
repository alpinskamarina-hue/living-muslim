// «Город света» in «Сервисы» (29.12.2026, mockup games-3d/servis approved by Ильгиз): a wide picture on the shelf «Семья и дом» and a page
// as in an app store: the cover, «Играть» and «Поделиться», how many people play, pictures from the game.
import { LANG, _t, nw } from '../i18n';
import { track } from '../usage';
import { avgText, ratingsN, type SvcStat } from '../svcReviews';
import { numText, roundText, isNew, type SvcPeople } from '../svcPeople';

import { SvcIcon } from './SvcIcon';
import { ShareBtn } from './SvcShare';
import { gamesSpec } from './SvcSpecs';
import { IcT } from './LIcon';

const PIC = '/games-page/c_map_lit.webp';
const people = (n: number) => nw(LANG, n, ['человек', 'человека', 'человек'], ['person', 'people']).replace(/^\S+\s/, '');

/** «Играют N» or «Новое» on the wide picture of the shelf (SvcShop.tsx). */
export const gameTag = (p: SvcPeople) => (p.people.games ? _t("Играют {0}", numText(p.people.games)) : isNew('games') ? _t("Новое") : '');

/** The top of the page of the game, down to «Как выглядит игра». */
export function GameTop({ back, onBack, pitch, status, s, p, onPlay, onWhy, onRate }: { back: string; onBack: () => void; pitch: string; status: string; s?: SvcStat; p: SvcPeople; onPlay: () => void; onWhy: () => void; onRate: () => void }) {
  const n = p.people.games, l = LANG === 'en' ? 'en' : 'ru';
  const age = { k: 'age', a: _t("Возраст"), b: '6–9', c: _t("лет") };
  const facts = [
    n ? { k: 'n', a: _t("Играют"), b: roundText(n), c: people(n), go: onWhy } : { k: 'n', a: _t("Играют"), b: _t("Новое"), c: _t("считаем с 29.12"), go: onWhy },
    ...(s?.avg ? [{ k: 'rate', a: _t("Оценка"), b: `${avgText(s.avg)} ★`, c: ratingsN(s.n), go: onRate }, age] : [age, { k: 'lang', a: _t("Язык"), b: 'RU · EN', c: _t("с голосом") }]),
  ] as { k: string; a: string; b: string; c: string; go?: () => void }[];
  return (
    <>
      <div className="gsh-cover"><img src={PIC} alt="" width={780} height={1230} /><button type="button" onClick={onBack}><IcT t={back} /></button></div>
      <div className="gsh-head"><SvcIcon k="games" size={76} /><div><h1>{_t("Город света")}</h1><p>{pitch}</p><small>{status}</small></div></div>
      <div className="svs-cta gsh-cta">
        <button type="button" className="svs-b1" onClick={onPlay}>{_t("Играть")}</button>
        <ShareBtn spec={gamesSpec()} label={_t("Поделиться")} cls="svs-b3" />
      </div>
      <div className="sp-facts">
        {facts.map((x) => (x.go
          ? <button key={x.k} type="button" data-f={x.k} onClick={() => { if (x.k === 'n') track('store', 'people_why'); x.go!(); }}><small>{x.a}</small><b>{x.b}</b><small>{x.c}</small></button>
          : <div key={x.k} data-f={x.k}><small>{x.a}</small><b>{x.b}</b><small>{x.c}</small></div>))}
      </div>
      <div className="pgl">{_t("Как выглядит игра")}</div>
      <div className="gsh-shots" role="group" aria-label={_t("Как выглядит игра")} tabIndex={0}>
        {[`${l}-nur`, 'market', `${l}-tracks`, 'library', `${l}-bread`, 'pier'].map((x) => <img key={x} src={`/games-page/${x}.webp`} alt="" loading="lazy" width={560} height={1120} />)}
      </div>
    </>
  );
}
