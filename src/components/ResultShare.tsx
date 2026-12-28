// «Поделиться» в момент результата (step 3 of the services' growth, mockup approved 05.12.2026,
// /mnt/project-files/services-result/). A soft card right under the result: what the friend will get, «Отправить»
// and «Не сейчас». Worship never shows my own numbers (a reminder and an invitation only, Nasim's rule) and still
// asks about the intention first; zakat never carries sums. At most once a day per service.
import { useEffect, useState, type ReactNode } from 'react';
import { _t, _tj } from '../i18n';
import { dayKey } from '../dates';
import { myRefName, refOn } from '../refLink';
import { track } from '../usage';
import { Niyyah, SvcShare, type ShareSpec } from './SvcShare';

export type ResTag = 'res' | 'wor' | 'sum' | 'circle';

const key = (id: string) => `lm.rs.${id}`;
const today = () => dayKey(new Date());
const shownToday = (id: string) => { try { return localStorage.getItem(key(id)) === today(); } catch { return false; } };
const markToday = (id: string) => { try { localStorage.setItem(key(id), today()); } catch { /* private mode */ } };

const TAG: Record<ResTag, string> = { res: 'можно показать результат', wor: 'поклонение: без моих цифр', sum: 'поклонение: без сумм', circle: 'поклонение: итог круга' };

export interface ResultShareProps {
  /** One card a day per this id (the service). */
  id: string;
  tag: ResTag;
  /** «Поделиться тренировкой». */
  title: string;
  /** One line under the title. */
  sub: string;
  /** The friend's card: a small caps line, a big line, a small line. */
  card: { kick: string; h: string; p: string };
  /** After «{name} советует: …». */
  adv: string;
  /** The main button. */
  btn?: string;
  spec: ShareSpec;
  /** One more button under the main one («Читать вместе»). */
  extra?: ReactNode;
  /** What stays when the card is gone for today (the old small button). */
  fallback?: ReactNode;
}

export function ResultShare({ id, tag, title, sub, card, adv, btn, spec, extra, fallback }: ResultShareProps) {
  const [gone, setGone] = useState(() => shownToday(id));
  const [open, setOpen] = useState<false | 'ny' | true>(false);
  // a result on a service page is also the moment for «Напомнить мне завтра» (ReturnTomorrow, step 4)
  useEffect(() => { window.dispatchEvent(new Event('lm:result')); }, []);
  if (gone && !open) return <>{fallback ?? null}</>;
  const name = refOn() ? myRefName().split(' ')[0] : '';
  const close = () => { markToday(id); setGone(true); };
  return (
    <>
      {!gone && (
        <div className={`rs-card rs-${tag}`}>
          <span className="rs-tag">{_t(TAG[tag])}</span>
          <b className="rs-t">{title}</b>
          <p className="rs-sub">{sub}</p>
          <div className="rs-prev" aria-hidden="true">
            <div className="rs-pv-bd"><small>Living Muslim · {card.kick}</small><b>{card.h}</b><span>{card.p}</span></div>
            <div className="rs-pv-ft">{name ? _tj("{0} советует: {1}", name, adv) : _tj("Бесплатно: {0}", adv)}</div>
          </div>
          <button type="button" className="pri-btn" onClick={() => { track(spec.sec, 'res_open'); setOpen(spec.niyyah ? 'ny' : true); }}>{btn ?? _t("Отправить")}</button>
          {extra}
          <button type="button" className="link-btn rs-no" onClick={() => { track(spec.sec, 'res_no'); close(); }}>{_t("Не сейчас")}</button>
        </div>
      )}
      {open === 'ny' && <Niyyah sec={spec.sec} onGo={() => setOpen(true)} onStop={() => setOpen(false)} />}
      {open === true && <SvcShare spec={spec} onClose={() => { setOpen(false); close(); }} />}
    </>
  );
}

/** Days in a row ending today in a set of day keys (0 when today is not done). */
export function streakOf(days: Record<string, unknown> | undefined, todayKey: string): number {
  if (!days) return 0;
  const d = new Date(`${todayKey}T12:00:00`);
  if (!days[todayKey]) return 0;
  let n = 0;
  while (days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
