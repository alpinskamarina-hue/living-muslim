// «Идёт сейчас» в Штабе (09.12.2026, шаг 3 прогресса, макет /mnt/project-files/progress-bars): jobs that run in this
// browser (Кутуби раскладывает книги пачками) register here, so the pill in the Штаб header shows them even after the
// owner leaves the room. Server jobs (Сафир снимает ролик, Claude пишет код) are read from the loaded data instead.
import { useEffect, useState } from 'react';

export interface HqRun { id: string; agent: string; t: string; sub?: string; n?: number; of?: number; at: number }
const runs = new Map<string, HqRun>();
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());

export function runSet(r: Omit<HqRun, 'at'> & { at?: number }) {
  runs.set(r.id, { ...r, at: r.at ?? runs.get(r.id)?.at ?? Date.now() });
  ping();
}
export function runEnd(id: string) { if (runs.delete(id)) ping(); }
export const runList = () => [...runs.values()];

export function useRuns(): HqRun[] {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return runList();
}
