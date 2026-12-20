// «Одно решение в день» (20.12.2026, шаг 4 плана «Почему буксуют помощники Штаба», макет /mnt/project-files/team-one
// утверждён Ильгизом). Instead of a list of 35 in «Решить» and in two digests, Хадиджа brings one decision a day: the
// group of cards with the most points (money, people waiting, the date, how many wait in it). The same weights are in
// api/_khadija.js ONE_W, so the 08:00 push names the same group the screen shows first. No model, no SQL.
export const ONE_W: Record<string, number> = { khazin: 30, fb: 25, amin: 22, muhtasib: 20, safir: 18, hakim: 15, bashir: 15, khabar: 12, katiba: 12, muallim: 10, rashid: 8, kutubi: 6 };
export const ONE_WHY: Record<string, string> = {
  khazin: 'это деньги', fb: 'люди ждут ответа', amin: 'письмо ждёт ответа', muhtasib: 'люди ждут решения', safir: 'ролики и посты к сроку',
  hakim: 'сайт или сервис', bashir: 'ответы от твоего имени', khabar: 'новость устаревает', katiba: 'пост в главный круг', muallim: 'курс ждёт публикации',
  rashid: 'шаги недели', kutubi: 'книги на полку',
};
/** Points of one group: the weight of the assistant, +20 when something in it is urgent (rank ≤ 1), +5 for each more card (≤ 20). */
export const onePoints = (agent: string, n: number, urgent = false) => (ONE_W[agent] ?? 5) + (urgent ? 20 : 0) + Math.min(20, 5 * Math.max(0, n - 1));

export interface OneCardLike { key: string; agent: string; rank: number }
export interface OneGroup<C extends OneCardLike> { agent: string; cards: C[]; pts: number; urgent: boolean }

const SNOOZE = 'lm_one_snooze';
type Snooze = Record<string, { day: string; n: number }>;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
function readSnooze(): Snooze { try { return JSON.parse(localStorage.getItem(SNOOZE) || '{}') as Snooze; } catch { return {}; } }
/** «Не сегодня»: the group is put off until tomorrow; how many times in a row it was put off. */
export function oneSnooze(agent: string): number {
  const s = readSnooze();
  const n = (s[agent]?.n || 0) + 1;
  s[agent] = { day: today(), n };
  try { localStorage.setItem(SNOOZE, JSON.stringify(s)); } catch { /* private mode */ }
  return n;
}
export const oneSnoozed = (agent: string, s = readSnooze()) => s[agent]?.day === today();
export const oneSnoozeN = (agent: string, s = readSnooze()) => s[agent]?.n || 0;

/** The groups by points, the snoozed ones (today) at the end. Urgent single cards (rank 0) are not here: they stay on top. */
export function oneGroups<C extends OneCardLike>(cards: C[], s: Snooze = readSnooze()): OneGroup<C>[] {
  const by = new Map<string, C[]>();
  for (const c of cards) { if (c.rank === 0) continue; if (!by.has(c.agent)) by.set(c.agent, []); by.get(c.agent)!.push(c); }
  return [...by.entries()].map(([agent, cs]) => { const urgent = cs.some((c) => c.rank <= 1); return { agent, cards: cs, urgent, pts: onePoints(agent, cs.length, urgent) }; })
    .sort((a, b) => Number(oneSnoozed(a.agent, s)) - Number(oneSnoozed(b.agent, s)) || b.pts - a.pts);
}
