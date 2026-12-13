// «Книги» → «С пересказом ИИ»: asks the server (api/ask.js, op 'book') to retell one chapter.
// Only the text of that chapter leaves the phone; the result is kept in the book's entry in the state.
import type { AppState, BookDiagram, BookMeta, ChapterAi } from './types';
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

// ───── The Books mini-app (13.12.2026): map, quiz, check, simpler, ask — the same op 'book' with a kind ─────
export type BookAnswer<T> = T | { error: RetellError };
async function bookCall<T>(body: Record<string, unknown>): Promise<BookAnswer<T>> {
  const t = await accessToken().catch(() => null);
  if (!t) return { error: 'signin' };
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'book', lang: LANG, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) return { error: 'signin' };
    if (r.status === 429) return { error: 'limit' };
    if (r.status === 400) return { error: 'empty' };
    if (r.status === 503 && j.error === 'nokey') return { error: 'nokey' };
    if (!r.ok) return { error: 'busy' };
    if (j.refused) return { error: 'refused' };
    return j as T;
  } catch { return { error: 'net' }; }
}
export const isErr = <T,>(r: BookAnswer<T>): r is { error: RetellError } => typeof r === 'object' && r !== null && 'error' in r;

/** «Карта книги» + «Книга за 10 минут»: the contents and a short sample of the first chapters. */
export async function bookMap(b: BookMeta, you?: string): Promise<BookAnswer<{ brief: string; diagram?: BookDiagram }>> {
  const ch = b.chapters ?? [];
  const samples: { t: string; text: string }[] = [];
  const idx = ch.length <= 10 ? ch.map((_, i) => i) : [0, 1, 2, ...Array.from({ length: 7 }, (_, k) => Math.min(ch.length - 1, 3 + Math.round((k * (ch.length - 4)) / 6)))];
  for (const i of [...new Set(idx)]) {
    try { const { text } = await chapterText(b, i, 4000); samples.push({ t: ch[i].t, text: text.replace(/\[стр\. \d+\]/g, '').slice(0, i === 0 ? 2500 : 1200) }); } catch { /* skip */ }
  }
  return bookCall({ kind: 'map', title: b.title, author: b.author, genre: b.genre ?? 'self', you: you ?? '', chapters: ch.map((c) => c.t), samples });
}

/** 3 questions and one step to apply, from the retelling when there is one, else from the chapter's text. */
export async function bookQuiz(b: BookMeta, i: number, you?: string): Promise<BookAnswer<{ qs: { q: string; opts: string[]; ok: number }[]; apply?: string }>> {
  const text = await chapterSource(b, i);
  if (!text) return { error: 'empty' };
  return bookCall({ kind: 'quiz', title: b.title, chapter: b.chapters?.[i]?.t ?? '', genre: b.genre ?? 'self', you: you ?? '', text });
}
/** The reader's own retelling against the chapter. */
export async function bookCheck(b: BookMeta, i: number, said: string, you?: string): Promise<BookAnswer<{ say: string; missed: string[]; score: number }>> {
  const text = await chapterSource(b, i);
  if (!text) return { error: 'empty' };
  return bookCall({ kind: 'check', title: b.title, chapter: b.chapters?.[i]?.t ?? '', genre: b.genre ?? 'self', you: you ?? '', text, said });
}
/** What the AI already wrote about the chapter (cheap), or up to 28k of its text. */
async function chapterSource(b: BookMeta, i: number): Promise<string> {
  const a = b.ai?.[i];
  if (a?.retell) return `${a.main ? `${a.main}\n\n` : ''}${a.retell}\n\n${a.points.map((p) => `- ${p}`).join('\n')}`;
  try { const { text } = await chapterText(b, i, 28000); return text.replace(/\[стр\. \d+\]/g, '').slice(0, 28000); } catch { return ''; }
}
/** A selected passage explained simpler (+ one card from it). */
export const bookSimpler = (b: BookMeta, sel: string, around?: string, you?: string) =>
  bookCall<{ text: string; card?: { q: string; a: string } }>({ kind: 'simpler', title: b.title, sel, around, you: you ?? '' });

export type AskSource = { book: string; ch?: number; p?: number; t: string };
export type AskMsg = { role: 'user' | 'assistant'; text: string; sources?: AskSource[]; at: number };
/** A question over one book or the whole shelf: contents, retold chapters and notes go as the material. */
export function bookAsk(books: BookMeta[], q: string, msgs: AskMsg[], you?: string) {
  const mat = books.map((b) => ({
    id: b.id, title: b.title, author: b.author, genre: b.genre,
    chapters: (b.chapters ?? []).map((c, i) => ({ i, t: c.t, p: c.p, main: b.ai?.[i]?.main, points: b.ai?.[i]?.points })),
    notes: (b.notes ?? []).map((n) => ({ p: n.page, t: n.text })),
  }));
  return bookCall<{ text: string; sources: AskSource[] }>({ kind: 'ask', q, you: you ?? '', books: mat, msgs: msgs.slice(-8).map((m) => ({ role: m.role, text: m.text })) });
}

// ───── Cards the reader made from a passage are reviewed with the chapter cards (key «m:N») ─────
export function dueCardsAll(b: BookMeta, today: string): DueCard[] {
  const out = dueCards(b, today);
  (b.myCards ?? []).forEach((c, n) => {
    const key = `m:${n}`;
    const st = b.cardsDue?.[key];
    if (!st || st.due <= today) out.push({ key, ch: -1, q: c.q, a: c.a, box: st?.box ?? 0 });
  });
  return out.sort((x, y) => x.box - y.box);
}
export const cardCountAll = (b: BookMeta) => cardCount(b) + (b.myCards?.length ?? 0);
