// The number on the app's icon (29.12.2026): unread messages and invitations. While the app is closed, public/sw.js adds
// to it with every notification; an open app says the true number. Android shows a dot by itself and ignores this.
const parts: Record<string, number> = {};
const n = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
function say() {
  const sum = Object.values(parts).reduce((a, x) => a + x, 0);
  try { (sum ? n.setAppBadge?.(sum) : n.clearAppBadge?.())?.catch(() => {}); } catch { /* */ }
  try { n.serviceWorker?.controller?.postMessage({ type: 'lm-badge', n: sum }); } catch { /* */ }
}
export function setBadge(part: 'chat' | 'inv', count: number) { parts[part] = count; say(); }
// Back in the app: the number counted by the service worker gives way to the true one.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(say, 4000); });
