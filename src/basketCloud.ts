// «Корзина», step 3: the family list in the cloud (supabase/basket.sql). The phone keeps its own copy and a queue of
// changes; each sync sends the queue and takes the whole list back. The last change to arrive wins, line by line.
import { accessToken, authMe } from './auth';
import type { AppState, BasketListItem, BasketState } from './types';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

/** 'nosql' = basket.sql not run yet; 'signin' = needs sign-in; 'nocode' = no list with that code; 'full' = 8 people already. */
export type ShareErr = 'nosql' | 'signin' | 'net' | 'nocode' | 'full';
export interface ShareInfo { id: string; code: string; members: { name: string; me?: boolean }[]; items: BasketListItem[] }

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  if (!t) throw new Error('signin');
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (r.status === 404) throw new Error('nosql');
  if (r.status === 401 || r.status === 403) throw new Error('signin');
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const m = String(j?.message ?? '');
    throw new Error(m.includes('nocode') ? 'nocode' : m.includes('full') ? 'full' : 'net');
  }
  const txt = await r.text();
  return (txt ? JSON.parse(txt) : null) as T;
}
const why = (e: unknown): ShareErr => { const m = (e as Error)?.message; return (['nosql', 'signin', 'nocode', 'full'] as string[]).includes(m) ? (m as ShareErr) : 'net'; };

const clean = (x: unknown): BasketListItem | null => {
  const o = x as Partial<BasketListItem> | null;
  if (!o || typeof o.id !== 'string' || typeof o.name !== 'string') return null;
  return {
    id: o.id, name: o.name.slice(0, 60), qty: Math.max(1, Math.min(99, Number(o.qty) || 1)),
    ...(o.got ? { got: true } : {}), ...(o.by ? { by: String(o.by).slice(0, 40) } : {}), ...(o.bu ? { bu: String(o.bu) } : {}),
    ...(o.gotBy ? { gotBy: String(o.gotBy).slice(0, 40) } : {}), ...(o.at ? { at: Number(o.at) } : {}),
  };
};
const info = (j: { id: string; code: string; members?: ShareInfo['members']; items?: unknown[] } | null): ShareInfo | null =>
  j ? { id: j.id, code: j.code, members: Array.isArray(j.members) ? j.members : [], items: (j.items ?? []).map(clean).filter((x): x is BasketListItem => Boolean(x)) } : null;

export const shareSignedIn = () => Boolean(authMe());
export const myUid = () => authMe()?.id ?? '';
/** The name others see next to my lines. */
export const myName = (s: AppState) => (s.settings.name || authMe()?.name || '').trim().slice(0, 40);
export const shareLink = (code: string) => `${location.origin}/app/?basket=${encodeURIComponent(code)}`;

export async function shareCreate(name: string, items: BasketListItem[]): Promise<ShareInfo | { err: ShareErr }> {
  try { return info(await call('lm_basket_create', { p_name: name, p_items: items })) ?? { err: 'net' }; } catch (e) { return { err: why(e) }; }
}
export async function shareJoin(code: string, name: string, items: BasketListItem[]): Promise<ShareInfo | { err: ShareErr }> {
  try { return info(await call('lm_basket_join', { p_code: code, p_name: name, p_items: items })) ?? { err: 'net' }; } catch (e) { return { err: why(e) }; }
}
/** null = I am no longer in a list (someone removed it). */
export async function shareSync(put: BasketListItem[], del: string[]): Promise<ShareInfo | null | { err: ShareErr }> {
  try { return info(await call('lm_basket_sync', { p_put: put, p_del: del })); } catch (e) { return { err: why(e) }; }
}
export async function shareLeave(): Promise<boolean> {
  try { await call('lm_basket_leave'); return true; } catch { return false; }
}

/**
 * Records what changed in the list for the next sync: who added a line, who bought it, when.
 * Called by patchBasket for every change of a shared list.
 */
export function trackList(prev: BasketState, next: BasketState, me: { name: string; uid: string }): BasketState {
  if (!next.shared || prev.list === next.list) return next;
  const now = Date.now();
  const old = new Map(prev.list.map((x) => [x.id, x]));
  const put = new Set(next.qPut ?? []), del = new Set(next.qDel ?? []);
  const list = next.list.map((x) => {
    const o = old.get(x.id);
    if (o && o.name === x.name && o.qty === x.qty && Boolean(o.got) === Boolean(x.got)) return x;
    put.add(x.id); del.delete(x.id);
    const y: BasketListItem = { ...x, at: now };
    if (!o && !y.by) { y.by = me.name; y.bu = me.uid; }
    if (y.got && !o?.got) y.gotBy = me.name;
    if (!y.got) delete y.gotBy;
    return y;
  });
  const ids = new Set(list.map((x) => x.id));
  for (const o of prev.list) if (!ids.has(o.id)) { del.add(o.id); put.delete(o.id); }
  return { ...next, list, qPut: [...put], qDel: [...del] };
}

/** The server's list with my changes that are still on the way laid over it. */
export function mergeShared(b: BasketState, got: ShareInfo, sentPut: string[], sentDel: string[], sentAt: number): Partial<BasketState> {
  const at = (id: string) => b.list.find((x) => x.id === id)?.at ?? 0;
  const qPut = (b.qPut ?? []).filter((id) => !sentPut.includes(id) || at(id) > sentAt);
  const qDel = (b.qDel ?? []).filter((id) => !sentDel.includes(id));
  const mine = new Map(b.list.filter((x) => qPut.includes(x.id)).map((x) => [x.id, x]));
  const list = got.items.filter((x) => !qDel.includes(x.id)).map((x) => mine.get(x.id) ?? x);
  for (const [id, x] of mine) if (!list.some((y) => y.id === id)) list.push(x);
  return { list, qPut, qDel, shared: { id: got.id, code: got.code, members: got.members, at: Date.now() } };
}
