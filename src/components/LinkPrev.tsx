// The card of a link in a chat bubble, and the same above the field while the message is being written (src/linkPrev.ts).
import { useEffect, useRef, useState } from 'react';
import { _t } from '../i18n';
import { prevNow, prevOf, type PrevCard } from '../linkPrev';
import { hostOf } from '../social';
import { firstLink } from '../chatMedia';
import { Ic } from './LIcon';

const Play = () => <u className="lkp-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M8 5v14l11-7z" /></svg></u>;
const Earth = () => <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" /></svg>;
/** youtu.be is YouTube too */
const siteOf = (u: string, c: PrevCard) => (c.v ? 'youtube.com' : hostOf(u));
const bg = (c: PrevCard) => (c.img ? { backgroundImage: `url("${c.img}")` } : undefined);

/** Asked for only when the message comes on the screen, so an old chat does not load all its links at once. */
export function LinkCard({ href, onClick }: { href: string; onClick: (e: React.MouseEvent) => void }) {
  const [c, setC] = useState<PrevCard | null>(() => prevNow(href) ?? null);
  const at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const now = prevNow(href);
    setC(now ?? null);
    const el = at.current;
    if (now !== undefined || !el) return;
    let on = true;
    const io = new IntersectionObserver((l) => {
      if (!l.some((x) => x.isIntersecting)) return;
      io.disconnect();
      void prevOf(href).then((x) => { if (on) setC(x); });
    }, { rootMargin: '0px 0px 200px 0px' });
    io.observe(el);
    return () => { on = false; io.disconnect(); };
  }, [href]);
  if (!c) return <span ref={at} className="lkp-at" />;
  const big = Boolean(c.big && c.img);
  return (
    <a className={`lkp${big ? '' : ' sm'}`} href={href} target="_blank" rel="noopener noreferrer" draggable={false} onClick={onClick}>
      {big ? <span className={`lkp-im${c.v ? ' v' : ''}`} style={bg(c)}>{c.v && <Play />}</span> : <i className="lkp-ic" style={bg(c)}>{!c.img && <Earth />}</i>}
      <span className="lkp-tx"><b dir="auto">{c.t}</b>{c.s && !c.v && <em dir="auto">{c.s}</em>}<small>{siteOf(href, c)}</small></span>
    </a>
  );
}

/** The preview of the message being written: found after a short pause in typing; ✕ sends the link without a card. */
export function useLinkOut(text: string, on: boolean) {
  const [off, setOff] = useState('');
  const [got, setGot] = useState<{ href: string; c: PrevCard } | null>(null);
  const href = on ? firstLink(text) : '';
  useEffect(() => {
    if (!text) setOff('');
    if (!href || href === off) return;
    let live = true;
    const h = setTimeout(() => { void prevOf(href).then((c) => { if (live && c) setGot({ href, c }); }); }, 700);
    return () => { live = false; clearTimeout(h); };
  }, [href, off, !text]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = got && got.href === href && href !== off ? got.c : null;
  return { /** this message goes without a card */ none: Boolean(href) && href === off, bar: c && (
    <div className="lkp-out">
      <i className="lkp-ic" style={bg(c)}>{!c.img && <Earth />}</i>
      <span><b dir="auto">{c.t}</b><small>{siteOf(href, c)}</small></span>
      <button type="button" aria-label={_t("Отправить без превью")} onClick={() => setOff(href)}><Ic e="✕" /></button>
    </div>
  ) };
}
