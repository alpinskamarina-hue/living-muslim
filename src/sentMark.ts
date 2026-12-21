import { useState } from 'react';

/** «Отчёт для Claude»: remembers on this phone which reports were already copied/sent, so the card shows ✓ and is struck through. */
const KEY = 'lm.hk.sent';
type Map = Record<string, number>;
const read = (): Map => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') as Map; } catch { return {}; } };

export function useSent(id: string): [number | null, () => void] {
  const [at, setAt] = useState<number | null>(() => read()[id] || null);
  const mark = () => {
    const m = read(); const now = Date.now();
    for (const k of Object.keys(m)) if (now - m[k] > 30 * 86400000) delete m[k];
    m[id] = now;
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode */ }
    setAt(now);
  };
  return [at, mark];
}

export const sentTime = (at: number) => new Date(at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
}
