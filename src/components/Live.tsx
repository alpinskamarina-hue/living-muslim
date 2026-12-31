// A picture from a camera or a shared screen, in circles (Meet.tsx) and in private calls (Calls.tsx).
import { useEffect, useRef, useState } from 'react';

/** A live picture. It appears with its first frame, so there is never a black square instead of a face. */
export function Live({ st, cls = '' }: { st: MediaStream; cls?: string }) {
  const el = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const v = el.current; if (!v) return;
    setOn(false);
    v.muted = true; v.srcObject = st; void v.play().catch(() => {});
    return () => { v.srcObject = null; };
  }, [st]);
  return <video ref={el} className={`vmeet-v ${cls}${on ? ' on' : ''}`} muted playsInline autoPlay onLoadedData={() => setOn(true)} onResize={() => setOn(true)} />;
}
