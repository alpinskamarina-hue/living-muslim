import { type ComponentType, lazy, Suspense } from 'react';
import { reloading, STALE_MSG, staleReload } from './stale';

/** A screen that is downloaded the first time it is opened, with a quiet placeholder meanwhile. */
export function lazyNamed<P extends object>(load: () => Promise<ComponentType<P>>) {
  // A screen from a release that is no longer on the server: wait on the placeholder while the page reloads.
  const C = lazy(async () => {
    try {
      const c = await load();
      if (c || !reloading()) return { default: c };
    } catch (e) {
      if (!reloading() && !(STALE_MSG.test(String((e as Error)?.message)) && staleReload())) throw e;
    }
    return new Promise<never>(() => {});
  });
  return function Lazy(props: P) {
    return <Suspense fallback={<div className="lazy-wait" aria-busy="true"><i /></div>}><C {...(props as any)} /></Suspense>;
  };
}
