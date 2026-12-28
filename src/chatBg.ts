// Backgrounds of personal chats and circles (27.12.2026, Ильгиз): eight Islamic styles, each with a day and an evening picture (src/cbg/*.webp)
// and its own bubble colours (styles.css, «chat backgrounds»). Only the person sees it; the choice lives on this phone.
import { useSyncExternalStore } from 'react';
import { _t } from './i18n';

/** dim: 0..100, how much darker the person made the picture. id '' is the usual background. */
export interface ChatBg { id: string; dim: number }
interface Saved { all?: ChatBg; chats?: Record<string, ChatBg> }

export const CHAT_BGS = () => [
  { id: '', name: _t("Обычный") }, { id: 'maroc', name: _t("Марокканский") }, { id: 'medina', name: _t("Мединский") },
  { id: 'osman', name: _t("Османский") }, { id: 'andal', name: _t("Андалусский") }, { id: 'persia', name: _t("Персидский") },
  { id: 'mamluk', name: _t("Мамлюкский") }, { id: 'mughal', name: _t("Могольский") }, { id: 'desert', name: _t("Пустыня") },
];
const IDS = new Set(['', 'maroc', 'medina', 'osman', 'andal', 'persia', 'mamluk', 'mughal', 'desert']);

const KEY = 'lm.chatBg';
const NONE: ChatBg = { id: '', dim: 0 };
const clean = (b: unknown): ChatBg | undefined => {
  const x = b as Partial<ChatBg> | null | undefined;
  if (!x || typeof x.id !== 'string' || !IDS.has(x.id)) return undefined;
  return { id: x.id, dim: Math.min(100, Math.max(0, Number(x.dim) || 0)) };
};
function read(): Saved {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || '{}') as Saved | null;
    const chats: Record<string, ChatBg> = {};
    for (const [c, b] of Object.entries(j?.chats ?? {})) { const v = clean(b); if (v) chats[c] = v; }
    return { all: clean(j?.all), chats };
  } catch { return {}; }
}

let saved = read();
/** What is being tried on in the open chat, not kept yet. */
let trying: { code: string; bg: ChatBg } | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) { saved = read(); tell(); } });

export const savedBg = (code: string): ChatBg => saved.chats?.[code] ?? saved.all ?? NONE;
export function tryBg(code: string, bg: ChatBg | null) { trying = bg && { code, bg }; tell(); }
export function keepBg(code: string, bg: ChatBg, everywhere: boolean) {
  saved = everywhere ? { all: bg } : { ...saved, chats: { ...saved.chats, [code]: bg } };
  trying = null;
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode: until the app is closed */ }
  tell();
}
/** The background of a chat, personal or a circle's; no code means the usual one. */
export function useChatBg(code: string | undefined): ChatBg {
  return useSyncExternalStore(sub, () => (!code ? NONE : trying?.code === code ? trying.bg : savedBg(code)));
}
