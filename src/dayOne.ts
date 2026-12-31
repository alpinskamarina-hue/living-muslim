// What matters first for the owner (20.12.2026 «Одно решение в день», 26.12.2026 «Нужно от тебя», макет
// /mnt/project-files/hq-clear). The same weights are in api/_khadija.js ONE_W, so the 08:00 push asks the same question
// the screen shows first. blog = an article, claude = a question of Claude, own = a task only he can do. No model, no SQL.
export const ONE_W: Record<string, number> = { khazin: 30, fb: 25, amin: 22, muhtasib: 20, safir: 18, hakim: 15, bashir: 15, khabar: 12, katiba: 12, muallim: 10, rashid: 8, mentor: 9, kutubi: 6, blog: 14, claude: 13, own: 7 };
/** Points of one question: its weight, +20 when something in it is urgent (rank ≤ 1), +5 for each more card (≤ 20). */
export const onePoints = (k: string, n: number, urgent = false) => (ONE_W[k] ?? 5) + (urgent ? 20 : 0) + Math.min(20, 5 * Math.max(0, n - 1));

const SNOOZE = 'lm_need_snooze';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
function read(): Record<string, string> { try { return JSON.parse(localStorage.getItem(SNOOZE) || '{}') as Record<string, string>; } catch { return {}; } }
/** «Отложить до завтра»: only on this device, the question comes back the next day. */
export function needSnooze(key: string) {
  const d = today();
  const s = Object.fromEntries(Object.entries(read()).filter(([, v]) => v === d));
  try { localStorage.setItem(SNOOZE, JSON.stringify({ ...s, [key]: d })); } catch { /* private mode */ }
}
export const needSnoozed = (key: string) => read()[key] === today();
