// «Как выглядит внутри»: the row of screens and the same screen in full (30.12.2026, Ильгиз: «надо нажимать, чтобы она вовсю
// выходила» and «приблизить»). A swipe goes to the next one, two fingers or a double tap bring it closer, ✕ or «Back» close it.
import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { createPortal } from 'react-dom';
import { _t } from '../i18n';
import { useLayer } from '../layer';

export function ShotRow({ srcs, label }: { srcs: string[]; label: string }) {
  const [at, setAt] = useState(-1);
  const row = useRef<HTMLDivElement>(null), last = useRef(0);
  if (at >= 0) last.current = at;
  const close = () => { setAt(-1); (row.current?.children[last.current] as HTMLElement | undefined)?.focus(); };
  return (
    <>
      <div className="gsh-shots" role="group" aria-label={label} ref={row}>
        {srcs.map((x, i) => <button key={x} type="button" aria-label={_t("Кадр {0} из {1}: во весь экран", i + 1, srcs.length)} onClick={() => setAt(i)}><img src={x} alt="" loading="lazy" width={780} height={1560} /></button>)}
      </div>
      {at >= 0 && createPortal(<Full srcs={srcs} at={at} label={label} go={setAt} onClose={close} />, document.body)}
    </>
  );
}

const MAX = 4;
function Full({ srcs, at, label, go, onClose }: { srcs: string[]; at: number; label: string; go: (i: number) => void; onClose: () => void }) {
  useLayer(true, onClose);
  const box = useRef<HTMLDivElement>(null), img = useRef<HTMLImageElement>(null), x = useRef<HTMLButtonElement>(null);
  const v = useRef({ s: 1, x: 0, y: 0 }), [near, setNear] = useState(false);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef({ x0: 0, y0: 0, moved: false, two: false, tap: 0, tx: 0, ty: 0 });

  const draw = (soft = false, dx = 0) => {
    const i = img.current, b = box.current; if (!i || !b) return;
    const c = v.current;
    if (c.s <= 1.01) { c.s = 1; c.x = 0; c.y = 0; } // never dragged off the screen
    const mx = Math.max(0, (i.offsetWidth * c.s - b.clientWidth) / 2), my = Math.max(0, (i.offsetHeight * c.s - b.clientHeight) / 2);
    c.x = Math.min(mx, Math.max(-mx, c.x)); c.y = Math.min(my, Math.max(-my, c.y));
    i.style.transition = soft ? 'transform .2s ease-out' : 'none';
    i.style.transform = `translate(${c.x + dx}px, ${c.y}px) scale(${c.s})`;
    setNear(c.s > 1);
  };
  /** closer or further, the point under the fingers stays where it is */
  const zoom = (s: number, px: number, py: number, soft = false) => {
    const r = box.current!.getBoundingClientRect(), c = v.current, n = Math.min(MAX, Math.max(1, s)), k = n / c.s;
    const ox = px - r.left - r.width / 2, oy = py - r.top - r.height / 2;
    c.x = ox - (ox - c.x) * k; c.y = oy - (oy - c.y) * k; c.s = n; draw(soft);
  };
  const step = (d: number) => { const n = at + d; if (n < 0 || n >= srcs.length) return draw(true); go(n); };

  useEffect(() => { v.current = { s: 1, x: 0, y: 0 }; draw(); for (const d of [1, -1]) if (srcs[at + d]) new Image().src = srcs[at + d]; }, [at]);
  useEffect(() => { x.current?.focus(); }, []);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); history.back(); }
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Tab') { // the page under it is not reachable while it is open
      const l = [...box.current!.parentElement!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], i = l.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault(); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length]?.focus();
    }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e), b = box.current!;
    const w = (e: WheelEvent) => { e.preventDefault(); zoom(v.current.s * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); };
    const r = () => draw();
    window.addEventListener('keydown', k, true); b.addEventListener('wheel', w, { passive: false }); window.addEventListener('resize', r);
    return () => { window.removeEventListener('keydown', k, true); b.removeEventListener('wheel', w); window.removeEventListener('resize', r); };
  }, []);

  const down = (e: PE) => {
    box.current!.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 1) Object.assign(g.current, { x0: e.clientX, y0: e.clientY, moved: false, two: false }); else g.current.two = true;
  };
  const move = (e: PE) => {
    const p = pts.current.get(e.pointerId); if (!p) return;
    const was = [...pts.current.values()].map((q) => ({ ...q })), c = v.current, st = g.current;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()], far = (q: { x: number; y: number }[]) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) || 1;
      c.x += dx / 2; c.y += dy / 2; zoom(c.s * far([a, b]) / far(was), (a.x + b.x) / 2, (a.y + b.y) / 2); return;
    }
    if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 8) st.moved = true;
    if (c.s > 1) { c.x += dx; c.y += dy; draw(); } else if (!st.two && st.moved) draw(false, e.clientX - st.x0);
  };
  const up = (e: PE) => {
    if (!pts.current.delete(e.pointerId) || pts.current.size) return;
    const st = g.current, dx = e.clientX - st.x0;
    if (st.two || e.type === 'pointercancel') return draw(true);
    if (st.moved) { if (v.current.s === 1) { if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - st.y0)) step(dx < 0 ? 1 : -1); else draw(true); } return; }
    if (e.timeStamp - st.tap < 320 && Math.hypot(e.clientX - st.tx, e.clientY - st.ty) < 40) { st.tap = 0; if (v.current.s > 1) { v.current.s = 1; draw(true); } else zoom(2.5, e.clientX, e.clientY, true); }
    else Object.assign(st, { tap: e.timeStamp, tx: e.clientX, ty: e.clientY });
  };

  return (
    <div className="gsh-full" role="dialog" aria-modal="true" aria-label={label}>
      <div className={`gsh-fn${near ? ' near' : ''}`}>
        <button type="button" aria-label={_t("Предыдущий кадр")} disabled={at === 0} onClick={() => step(-1)}>‹</button>
        <button type="button" aria-label={_t("Следующий кадр")} disabled={at === srcs.length - 1} onClick={() => step(1)}>›</button>
        <p aria-live="polite"><b>{at + 1} / {srcs.length}</b><small>{_t("Приблизить: два касания")}</small></p>
        <button type="button" className="gsh-fx" ref={x} aria-label={_t("Закрыть")} onClick={() => history.back()}>✕</button>
      </div>
      <div className="gsh-fbox" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <img ref={img} src={srcs[at]} alt="" draggable={false} width={780} height={1560} />
      </div>
    </div>
  );
}
