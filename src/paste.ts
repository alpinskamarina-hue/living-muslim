// Cmd+V / Ctrl+V of a picture or a file into a field where one writes (01.01.2027, Ильгиз: a screenshot did not go into a message).
import { useEffect, useRef } from 'react';

/** The files of a paste. Words copied from Word or Excel bring their own picture along: those stay words. */
export function pastedFiles(d: DataTransfer | null): File[] {
  if (!d?.files.length || (d.getData('text/plain').trim() && d.types.includes('text/html'))) return [];
  return [...d.files];
}

/** Files pasted while the chat is open, also when the field is not tapped yet; another field or an open window keeps its own paste. */
export function usePasteFiles(field: React.RefObject<HTMLElement>, on: boolean, take: (f: File[]) => void) {
  const now = useRef({ on, take }); now.current = { on, take };
  useEffect(() => {
    const p = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null, el = field.current;
      if (!now.current.on || !el || e.defaultPrevented) return;
      if (t !== el && (t?.closest?.('input, textarea, [contenteditable]') || !el.offsetParent || document.querySelector('[role="dialog"], .dim'))) return;
      const f = pastedFiles(e.clipboardData);
      if (f.length) { e.preventDefault(); now.current.take(f); }
    };
    document.addEventListener('paste', p);
    return () => document.removeEventListener('paste', p);
  }, [field]);
}
