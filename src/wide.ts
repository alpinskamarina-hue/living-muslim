import { useEffect, useState } from 'react';

/** Screen size (07.12.2026, «Приложение на ноутбуке»): phone = tabs at the bottom (as always),
 *  tab = tablet, a narrow column of tabs on the left; desk = laptop, menu on the left and a useful column on the right.
 *  The breakpoints are the same as in styles.css («Ноутбук и планшет»). */
export type Wide = 'phone' | 'tab' | 'desk';
const TAB_Q = '(min-width: 700px)';
const DESK_Q = '(min-width: 1100px)';

export function wideNow(): Wide {
  if (typeof matchMedia !== 'function') return 'phone';
  return matchMedia(DESK_Q).matches ? 'desk' : matchMedia(TAB_Q).matches ? 'tab' : 'phone';
}

export function useWide(): Wide {
  const [w, setW] = useState<Wide>(wideNow);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const qs = [matchMedia(TAB_Q), matchMedia(DESK_Q)];
    const f = () => setW(wideNow());
    qs.forEach((q) => q.addEventListener?.('change', f));
    return () => qs.forEach((q) => q.removeEventListener?.('change', f));
  }, []);
  return w;
}
