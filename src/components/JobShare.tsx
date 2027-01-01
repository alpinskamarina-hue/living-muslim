// «Поделиться» one vacancy (Ильгиз, 01.01.2027): into one's own circles and chats, to everyone, WhatsApp, Telegram. The sheet is the one of all
// services (SvcShare.tsx). The link opens this very vacancy in «Работа» without signing in (sharedAd in src/jobsRules.js).
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { _t, _tj } from '../i18n';
import { CAT, SRC, type Job } from '../jobsRules';
import { track } from '../usage';
import { nameOf, pay, placeOf } from './JobCard';
import { ShareIc, SvcShare, type ShareSpec } from './SvcShare';

const specOf = (j: Job): ShareSpec => {
  const [name] = nameOf(j), p = pay(j), cat = j.cat.find((c) => CAT[c]), under = [placeOf(j), p].filter(Boolean).join(' · ');
  return { s: 'jobs', k: 'app', q: { v: j.id, ...(cat ? { w: cat } : {}), ...(j.u.length < 300 ? { u: j.u } : {}) }, sec: 'jobs', noPic: true, noName: true, kick: _t("Вакансия"), foot: _tj("Источник: {0}", SRC[j.s].n),
    body: <><b className="sv-pc-h">{name}</b><small>{under}</small></>, text: _tj("Вакансия: {0}. {1}.", name, under) };
};

export function JobShare({ j, cls }: { j: Job; cls: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={cls} onClick={() => { track('jobs', 'share_open'); setOpen(true); }}><ShareIc />{_t("Поделиться")}</button>
      {open && createPortal(<SvcShare spec={specOf(j)} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
