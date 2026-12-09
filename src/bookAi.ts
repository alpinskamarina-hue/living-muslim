// «Книги» → «С пересказом ИИ»: asks the server (api/ask.js, op 'book') to retell one chapter.
// Only the text of that chapter leaves the phone; the result is kept in the book's entry in the state.
import type { AppState, BookMeta, ChapterAi } from './types';
import { accessToken } from './auth';
import { chapterText } from './bookFile';
import { addDays, dayKey } from './dates';
import { LANG } from './i18n';

export type RetellError = 'signin' | 'limit' | 'month' | 'empty' | 'nokey' | 'busy' | 'net' | 'refused' | 'missing';

export async function retellChapter(b: BookMeta, i: number, you?: string, onStep?: (n: number, words?: number) => void): Promise<{ ai?: ChapterAi; error?: RetellError }> {
  let text: string, cut: boolean;
  onStep?.(0);
  try { ({ text, cut } = await chapterText(b, i)); } catch { return { error: 'missing' }; }
  onStep?.(1, text.split(/\s+/).length);
  if (text.replace(/\[стр\. \d+\]/g, '').trim().length < 300) return { error: 'empty' };
  const t = await accessToken();
  if (!t) return { error: 'signin' };
  try {
    const r = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({ op: 'book', title: b.title, chapter: b.chapters?.[i]?.t ?? '', genre: b.genre ?? 'self', lang: LANG, you: you ?? '', text, cut }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) return { error: 'signin' };
    if (r.status === 429) return { error: 'limit' };
    if (r.status === 400 && j.error === 'empty') return { error: 'empty' };
    if (r.status === 503 && j.error === 'nokey') return { error: 'nokey' };
    if (!r.ok) return { error: 'busy' };
    if (j.refused || !j.retell) return { error: 'refused' };
    return { ai: {
      retell: j.retell, main: j.main || '', points: j.points || [], quotes: j.quotes || [], at: dayKey(new Date()),
      ...(j.cut ? { cut: true } : {}), ...(j.cards?.length ? { cards: j.cards } : {}), ...(j.diagram ? { diagram: j.diagram } : {}),
    } };
  } catch { return { error: 'net' }; }
}

// ───── Monthly limit on retellings (Free 3 · Pro 30; the owner has none) ─────
export const monthKey = (d = new Date()) => dayKey(d).slice(0, 7);
export const usedThisMonth = (s: AppState) => (s.bookAiMonth?.m === monthKey() ? s.bookAiMonth.n : 0);
export const countRetell = (s: AppState): AppState => ({ ...s, bookAiMonth: { m: monthKey(), n: usedThisMonth(s) + 1 } });

// ───── Flashcards: a simple Leitner box ─────
const GAPS = [1, 2, 4, 7, 15, 30];
export interface DueCard { key: string; ch: number; q: string; a: string; box: number }
/** Cards of the book due today (new ones too), hardest first; one chapter only with ch. */
export function dueCards(b: BookMeta, today: string, ch?: number): DueCard[] {
  const out: DueCard[] = [];
  for (const [k, ai] of Object.entries(b.ai ?? {})) {
    const i = Number(k);
    if (ch != null && i !== ch) continue;
    (ai.cards ?? []).forEach((c, n) => {
      const key = `${i}:${n}`;
      const st = b.cardsDue?.[key];
      if (!st || st.due <= today) out.push({ key, ch: i, q: c.q, a: c.a, box: st?.box ?? 0 });
    });
  }
  return out.sort((x, y) => x.box - y.box || x.ch - y.ch);
}
export const cardCount = (b: BookMeta) => Object.values(b.ai ?? {}).reduce((n, a) => n + (a.cards?.length ?? 0), 0);
/** «Помню» moves the card to a longer gap, «Не помню» brings it back tomorrow. */
export function gradeCard(b: BookMeta, key: string, ok: boolean, today: string): BookMeta {
  const box = ok ? Math.min(GAPS.length - 1, (b.cardsDue?.[key]?.box ?? 0) + 1) : 0;
  return { ...b, cardsDue: { ...(b.cardsDue ?? {}), [key]: { box, due: addDays(today, ok ? GAPS[box] : 1) } } };
}
