// The row under every post, news item and article (24.12.2026, Ильгиз): ♥ likes, comments, «Поделиться».
// A tap likes, holding the finger on ♥ opens the 8 reactions (Reactions.tsx). One reaction per person, as before.
import { useRef, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, LANG } from '../i18n';
import { RX8, RX_BY, RxSheet, type Rx8 } from './Reactions';
import { toast, type RxMap } from '../social';

export const LIKE = '♥';
const nf = (n: number) => n.toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU');
const HINT = 'lm.rxHint';

export function SocRow({ rx, my, cmn, names, off, onReact, onTalk, onShare }: {
  rx: RxMap; my: string | null; cmn: number; /** who liked my post (the first two names) */ names?: string[] | null; off?: boolean;
  onReact: (e: string) => void; onTalk?: () => void; onShare?: () => void;
}) {
  const [sheet, setSheet] = useState(false);
  const t = useRef<{ id?: number; long: boolean }>({ long: false });
  const total = Object.values(rx).reduce<number>((a, n) => a + (n ?? 0), 0);
  const given = RX8.filter((r) => (rx[r.e] ?? 0) > 0);
  const rest = names ? total - (my ? 1 : 0) - names.length : 0;
  const open = () => { t.current.long = true; try { navigator.vibrate?.(12); } catch { /* */ } setSheet(true); };
  const end = () => clearTimeout(t.current.id);
  const tap = () => {
    if (t.current.long) { t.current.long = false; return; } // the finger was held: the reactions are open
    onReact(my || LIKE); // the same again takes it back
    if (!my) try { if (!localStorage.getItem(HINT)) { localStorage.setItem(HINT, '1'); toast(_t("Держи палец на сердечке: там «МашаАллах», «Амин» и другие ответы.")); } } catch { /* */ }
  };
  return (
    <>
      {names && names.length > 0 && <p className="soc-who"><Ic e="heart" cls="rx" />{rest > 0 ? _tj("{0} и ещё {1}", names.join(', '), nf(rest)) : names.join(', ')}</p>}
      {given.length > 0 && <p className="soc-given">{given.map((r) => <span key={r.e}><Ic e={r.ic} cls="rx" />{_t(r.ru)} {nf(rx[r.e]!)}</span>)}</p>}
      <div className="soc-row">
        <button type="button" className={`soc-like${my ? ' on' : ''}`} disabled={off} aria-pressed={Boolean(my)} aria-label={_t("Нравится")}
          onPointerDown={() => { t.current.long = false; end(); t.current.id = window.setTimeout(open, 450); }} onPointerUp={end} onPointerLeave={end} onPointerCancel={end}
          onContextMenu={(e) => { e.preventDefault(); end(); if (!t.current.long) open(); }} onClick={tap}>
          <Ic e={my && my !== LIKE ? RX_BY[my as Rx8]?.ic ?? 'heart' : 'heart'} />{total > 0 && <span>{nf(total)}</span>}
        </button>
        {onTalk && <button type="button" className="soc-talk" aria-label={_t("Комментарии")} onClick={onTalk}><Ic e="speak" />{cmn > 0 && <span>{nf(cmn)}</span>}</button>}
        {onShare && <button type="button" className="soc-share" onClick={onShare}><Ic e="share" />{_t("Поделиться")}</button>}
      </div>
      {sheet && <RxSheet my={my} onPick={(e) => { setSheet(false); t.current.long = false; onReact(e); }} onClose={() => { setSheet(false); t.current.long = false; }} />}
    </>
  );
}
