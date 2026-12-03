// «Книги» → «С пересказом ИИ»: asks the server (api/ask.js, op 'book') to retell one chapter.
// Only the text of that chapter leaves the phone; the result is kept in the book's entry in the state.
import type { BookMeta, ChapterAi } from './types';
import { accessToken } from './auth';
import { chapterText } from './bookFile';
import { dayKey } from './dates';
import { LANG } from './i18n';

export type RetellError = 'signin' | 'limit' | 'empty' | 'nokey' | 'busy' | 'net' | 'refused' | 'missing';

export async function retellChapter(b: BookMeta, i: number, you?: string): Promise<{ ai?: ChapterAi; error?: RetellError }> {
  let text: string, cut: boolean;
  try { ({ text, cut } = await chapterText(b, i)); } catch { return { error: 'missing' }; }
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
    return { ai: { retell: j.retell, main: j.main || '', points: j.points || [], quotes: j.quotes || [], at: dayKey(new Date()), ...(j.cut ? { cut: true } : {}) } };
  } catch { return { error: 'net' }; }
}
