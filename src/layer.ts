// Overlays closed by the phone's «Back» (24.12.2026): an article, a post with comments, «Поделиться», «Новый пост», a photo.
// One listener for all of them, added before the screens': the overlay on top closes first and nothing under it moves.
import { useEffect, useRef } from 'react';

interface Layer { close: () => void }
const stack: Layer[] = [];
let skip = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    if (skip > 0) { skip--; e.stopImmediatePropagation(); return; }
    // a person's profile stands above these overlays and closes itself (components/Person.tsx)
    if (!stack.length || document.body.classList.contains('pp-on')) return;
    e.stopImmediatePropagation();
    stack.pop()!.close();
  }, true);
}

/** While `open`, «Back» calls close(). Close it from the page with history.back(). */
export function useLayer(open: boolean, close: () => void) {
  const fn = useRef(close); fn.current = close;
  useEffect(() => {
    if (!open) return;
    const l: Layer = { close: () => fn.current() };
    stack.push(l);
    history.pushState({ lmLayer: stack.length }, '');
    return () => {
      const i = stack.indexOf(l);
      if (i < 0) return; // closed by «Back»
      stack.splice(i, 1);
      skip++; history.back(); // the page dropped it itself: take its step back too
    };
  }, [open]);
}
