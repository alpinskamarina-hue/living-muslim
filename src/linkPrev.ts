// A preview of a link in a chat (30.12.2026, Ильгиз: «как в WhatsApp»): the picture, the title and the site of the page.
// Our server opens the page (api/_linkCard.js, op 'link_card' with chat: true), so the site never sees the phone of the reader.
// What was found stays on the phone for two weeks (cache lm-links, kept by public/sw.js, cleared on sign-out in src/picCache.ts).
import { cloudMe } from './cloud';

export interface PrevCard { t: string; s: string; img: string; /** a wide picture stands above the words, another beside them */ big?: boolean; /** a video: ▶ on the picture */ v?: boolean }

const STORE = 'lm-links', TTL = 14 * 864e5, MAX = 200;
const have = new Map<string, PrevCard | null>();
const asked = new Map<string, Promise<PrevCard | null>>();
const store = async (): Promise<Cache | null> => { try { return await caches.open(STORE); } catch { return null; } };
const keyOf = (u: string) => `/__lp?u=${encodeURIComponent(u)}`;

/** Already known: a card, null = the page gives nothing, undefined = not asked yet. */
export const prevNow = (u: string) => have.get(u);

let busy = 0;
const wait: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (busy >= 3) await new Promise<void>((r) => wait.push(r));
  busy++;
  try { return await fn(); } finally { busy--; wait.shift()?.(); }
}

async function load(u: string): Promise<PrevCard | null> {
  const c = await store();
  const old = await c?.match(keyOf(u)).then((r) => r?.json() as Promise<{ at: number; c: PrevCard }> | undefined).catch(() => undefined);
  if (old && Date.now() - old.at < TTL) { have.set(u, old.c); return old.c; }
  const me = cloudMe();
  if (!me) return null;
  try {
    const r = await slot(() => fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'link_card', chat: true, u, uid: me.uid, tok: me.token }), signal: AbortSignal.timeout(15000) }));
    const j = r.ok ? ((await r.json()) as Partial<PrevCard> & { error?: string }) : null;
    if (!j) return null; // no connection to us or the limit: asked again next time
    const card = j.t ? { t: j.t, s: j.s || '', img: j.img || '', big: j.big, v: j.v } : null;
    have.set(u, card);
    if (card && c && cloudMe()?.uid === me.uid) {
      await c.put(keyOf(u), new Response(JSON.stringify({ at: Date.now(), c: card }))).catch(() => {});
      const all = await c.keys().catch(() => []);
      for (const k of all.slice(0, Math.max(0, all.length - MAX))) await c.delete(k).catch(() => {});
    }
    return card;
  } catch { return null; }
}
export function prevOf(u: string): Promise<PrevCard | null> {
  const n = have.get(u);
  if (n !== undefined) return Promise.resolve(n);
  let p = asked.get(u);
  if (!p) { p = load(u).finally(() => asked.delete(u)); asked.set(u, p); }
  return p;
}
