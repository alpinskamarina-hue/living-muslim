// How the circle behaves on people's phones, for Хаким (29.12.2026, supabase/circle-watch.sql → lm_cw_hit; report: Штаб → Хаким → «Круг»).
// Only numbers: how many times a chat was opened, lost its connection, a message did not go at once, a call broke. Nothing about
// who, which chat, when or on what phone. Only on living-muslim.app and not from robots, like src/errlog.ts.
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

/** open: a chat was opened · lost: its connection was lost, twice in a row and with internet on the phone · unsent: a message did not go at once · later: it went after all ·
 *  call: a call began (or a talk of a circle was entered) · broke: it broke or did not connect */
export type CircleHit = 'open' | 'lost' | 'unsent' | 'later' | 'call' | 'broke';

let on: boolean | null = null;
const people = () => (on ??= /(^|\.)living-muslim\.app$/.test(location.hostname) && navigator.webdriver !== true && !/bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent));

let sum: Partial<Record<CircleHit, number>> = {};
let timer = 0;
function flush() {
  clearTimeout(timer); timer = 0;
  if (!Object.keys(sum).length) return;
  if (navigator.onLine === false) { timer = window.setTimeout(flush, 60000); return; } // a phone without internet tells it later
  const p = sum; sum = {};
  fetch(`${SB}/rest/v1/rpc/lm_cw_hit`, { method: 'POST', keepalive: true, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p }) })
    .then((r) => { if (r.status === 404) on = false; }) // circle-watch.sql not run yet
    .catch(() => { (Object.keys(p) as CircleHit[]).forEach((k) => { sum[k] = (sum[k] ?? 0) + p[k]!; }); timer ||= window.setTimeout(flush, 60000); });
}
export function circleHit(k: CircleHit) {
  if (!people()) return;
  sum[k] = (sum[k] ?? 0) + 1;
  timer ||= window.setTimeout(flush, 20000);
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && Object.keys(sum).length) flush(); });
