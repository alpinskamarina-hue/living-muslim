// The font and size of messages in circles and personal chats (27.12.2026, Ильгиз). One choice for all chats, kept on this phone, seen only by the person.
// The look itself is in styles.css, «chat fonts»; this file puts --cf and --cs on <html>.
import { useSyncExternalStore } from 'react';
import { _t } from './i18n';

/** step: how many pixels bigger (or smaller) than the font's own usual size. */
export interface ChatFont { id: string; step: number }
export const STEP_MIN = -2, STEP_MAX = 6;

const SYS = '-apple-system, system-ui, "Segoe UI", Roboto, sans-serif';
const LOOK: Record<string, { fam: string; px: number }> = {
  wa: { fam: SYS, px: 16 },
  soft: { fam: '"LM Nunito", system-ui, sans-serif', px: 16.5 },
  round: { fam: '"LM Rubik", system-ui, sans-serif', px: 15.5 },
  modern: { fam: '"LM Onest", system-ui, sans-serif', px: 15.5 },
  book: { fam: '"LM Literata", Georgia, serif', px: 16 },
  old: { fam: 'var(--f-body)', px: 14.5 },
};
/** 'wa' is the phone's own font, the usual one for everybody. */
export const CHAT_FONTS = () => [
  { id: 'wa', name: _t("Как в WhatsApp") }, { id: 'soft', name: _t("Мягкий") }, { id: 'round', name: _t("Округлый") },
  { id: 'modern', name: _t("Современный") }, { id: 'book', name: _t("Книжный") }, { id: 'old', name: _t("Прежний") },
];

const KEY = 'lm.chatFont';
function read(): ChatFont {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<ChatFont> | null;
    return { id: j?.id && LOOK[j.id]?.px ? j.id : 'wa', step: Math.min(STEP_MAX, Math.max(STEP_MIN, Math.round(Number(j?.step) || 0))) };
  } catch { return { id: 'wa', step: 0 }; }
}

let cur = read();
const subs = new Set<() => void>();
function apply() {
  const st = document.documentElement.style, l = LOOK[cur.id];
  st.setProperty('--cf', l.fam);
  st.setProperty('--cs', `${l.px + cur.step}px`);
}
apply();
window.addEventListener('storage', (e) => { if (e.key === KEY) { cur = read(); apply(); subs.forEach((f) => f()); } });

export function setChatFont(f: ChatFont) {
  cur = f; apply();
  try { localStorage.setItem(KEY, JSON.stringify(f)); } catch { /* private mode: until the app is closed */ }
  subs.forEach((s) => s());
}
export const useChatFont = (): ChatFont => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur);
