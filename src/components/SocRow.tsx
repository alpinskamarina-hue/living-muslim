// The row under every post, news item and article (24.12.2026, Ильгиз): ♥ likes, comments, «Поделиться». Above it the Islamic
// answers, always in sight (26.12.2026: they were hidden behind a long press, which was a mistake). ♥ is a simple like and does
// not touch the word (supabase/world-share.sql; before it is run there is one reaction per person, as it was).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './LIcon';
import { _t, _tj, LANG } from '../i18n';
import { RX_BY, RxStrip, type Rx8, type RxKind } from './Reactions';
import { avatarUrl } from '../avatar';
import { openPerson, personOk } from '../person';
import { ccName, whoAnswered, type Answer } from '../world';
import type { RxMap } from '../social';

export const LIKE = '♥';
const nf = (n: number) => n.toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU');
/** What a post, a news item or an article knows about reactions. */
export interface RxState { rx: RxMap; my: string | null; w?: string | null; hm?: boolean }
interface Mine { rx: RxMap; w: string | null; hm: boolean; apart: boolean }
const mineOf = (s: RxState): Mine => ({ rx: s.rx, w: s.w !== undefined ? s.w : s.my === LIKE ? null : s.my, hm: s.hm ?? s.my === LIKE, apart: s.hm !== undefined });
/** The same as the server will answer: shown at once, before it does. */
function tapped(m: Mine, e: string): Mine {
  const rx = { ...m.rx }, add = (k: string, n: number) => { rx[k] = Math.max(0, (rx[k] ?? 0) + n); };
  let { w, hm } = m;
  if (e === LIKE) { add(LIKE, hm ? -1 : 1); hm = !hm; if (!m.apart && w) { add(w, -1); w = null; } }
  else { if (w) add(w, -1); if (w === e) w = null; else { add(e, 1); w = e; } if (!m.apart && hm) { add(LIKE, -1); hm = false; } }
  return { ...m, rx, w, hm };
}

export function SocRow({ s, kind, cmn, names, more, onWho, off, onReact, onTalk, onShare }: {
  s: RxState; kind: RxKind; cmn: number; /** who answered my post (the first two names) and how many more */ names?: string[] | null; more?: number; onWho?: () => void; off?: boolean;
  onReact: (e: string) => Promise<unknown>; onTalk?: () => void; onShare?: () => void;
}) {
  const [now, setNow] = useState<Mine | null>(null);
  const m = now ?? mineOf(s);
  const likes = m.rx[LIKE] ?? 0;
  const react = async (e: string) => { if (now) return; setNow(tapped(m, e)); try { await onReact(e); } finally { setNow(null); } };
  const line = names?.length ? (more ? _tj("{0} и ещё {1}", names.join(', '), nf(more)) : names.join(', ')) : '';
  return (
    <>
      <RxStrip kind={kind} rx={m.rx} my={m.w} off={off} onReact={(e) => void react(e)} />
      {line && (onWho ? <button type="button" className="soc-who" onClick={onWho}><Ic e="heart" cls="rx" /><span>{line}</span><b>{_t("Кто ответил")} ›</b></button> : <p className="soc-who"><Ic e="heart" cls="rx" />{line}</p>)}
      <div className="soc-row">
        <button type="button" className={`soc-like${m.hm ? ' on' : ''}`} disabled={off} aria-pressed={m.hm} aria-label={_t("Нравится")} onClick={() => void react(LIKE)}>
          <Ic e="heart" />{likes > 0 && <span>{nf(likes)}</span>}
        </button>
        {onTalk && <button type="button" className="soc-talk" aria-label={_t("Комментарии")} onClick={onTalk}><Ic e="speak" />{cmn > 0 && <span>{nf(cmn)}</span>}</button>}
        {onShare && <button type="button" className="soc-share" onClick={onShare}><Ic e="share" />{_t("Поделиться")}</button>}
      </div>
    </>
  );
}

/** «Кто ответил»: the author of a post sees the people, where they are from and what they said. */
export function WhoSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const [l, setL] = useState<Answer[] | null | undefined>(undefined);
  useEffect(() => { let on = true; void whoAnswered(id).then((x) => { if (on) setL(x); }); return () => { on = false; }; }, [id]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return createPortal(
    <div className="rx8-dim" onClick={onClose}>
      <div className="rx8-sheet soc-ans" role="dialog" aria-label={_t("Кто ответил")} onClick={(e) => e.stopPropagation()}>
        <i className="rx8-g" />
        <h3>{_t("Кто ответил")}</h3>
        {l === undefined && <p className="soc-note">{_t("Загружаю…")}</p>}
        {l === null && <p className="soc-note">{_t("Нет связи. Попробуй ещё раз")}</p>}
        {l?.length === 0 && <p className="soc-note">{_t("Пока никто не ответил.")}</p>}
        <div>
          {l?.map((a) => {
            const pic = a.avatar || a.pic ? avatarUrl(a.avatar ?? undefined, a.avatar?.c || a.color || '#2f7f7a', a.pic || '') : '', r = a.w ? RX_BY[a.w as Rx8] : null;
            const where = a.in ? _tj("круг «{0}»", a.in) : ccName(a.cc);
            return (
              <button key={a.uid} type="button" disabled={!personOk()} onClick={() => { onClose(); openPerson(a.uid); }}>
                {pic ? <img src={pic} alt="" /> : <i style={{ background: a.color || '#2f7f7a' }}>{(a.by || '?').trim().charAt(0).toUpperCase()}</i>}
                <span><b>{a.by || _t("Участник")}</b>{where && <small>{where}</small>}</span>
                {r && <em><Ic e={r.ic} cls="rx" />{_t(r.ru)}</em>}
                {a.h && <em className="h" aria-label={_t("Нравится")}><Ic e="heart" /></em>}
              </button>
            );
          })}
        </div>
      </div>
    </div>, document.body);
}
