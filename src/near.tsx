// Long lists of «Лента» (24.12.2026): cards come ten at a time, and a picture is loaded when it gets close to the screen.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';

const hasIO = typeof IntersectionObserver !== 'undefined';

/** near turns true (and stays so) when the element is about two screens away. */
export function useNear<T extends Element>(): [React.RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(!hasIO);
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setNear(true); }, { rootMargin: '1200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

const STEP = 10;
/** The first ten rows, then ten more each time the end of the list gets close. Give it a new key to start over. */
export function Rows({ rows }: { rows: { key: string; node: ReactNode }[] }) {
  const [n, setN] = useState(hasIO ? STEP : Infinity);
  const end = useRef<HTMLDivElement>(null);
  const more = n < rows.length;
  useEffect(() => {
    const el = end.current;
    if (!more || !el) return;
    // a new observer after every step: it reports at once, so a tall screen gets as many steps as it needs
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setN((x) => x + STEP); }, { rootMargin: '1500px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, n]);
  return <>{rows.slice(0, n).map((r) => <Fragment key={r.key}>{r.node}</Fragment>)}{more && <div ref={end} className="feed-more" aria-hidden="true" />}</>;
}
