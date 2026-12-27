// «Детские игры» (27.12.2026): closed for now, access by nick. The server says who may enter and gives the key of the game
// (supabase/kids-games.sql); on the site the game itself lies encrypted (public/games-data, the repository is public).
import { useEffect, useState } from 'react';
import { authMe } from './auth';
import type { AvatarPick } from './avatar';
import { cloudMe, meRpc } from './cloud';
import { adminCall } from './isAdmin';
import LIST from './gamesList.json';
import { payMode } from './svcStore';

/** 27.12.2026 (Ильгиз): the plaque «платно» hangs already, the payment itself waits for his word (closed beta, those invited play for free).
 *  To switch it on: true here, and run supabase/kids-games-pay.sql in full right after the release (until then lm_games_open gives every key). */
export const GAMES_PAY_ON = false;
/** On this device the paid flow can be tried with ?store=pay. */
export const gamesPay = (): boolean => GAMES_PAY_ON || payMode();

/** paid / until: the subscription (supabase/kids-games-pay.sql). Without it the keys are only of the free games ('city-free': the mosque). */
export interface GamesMe { ok: boolean; owner?: boolean; paid?: boolean; until?: string | null; keys?: Record<string, string> }
export interface GamesHit { uid: string; name: string; nick: string; color: string; avatar: AvatarPick; have: boolean }
export interface GamesPerson { uid: string; name: string; nick: string | null; color: string; avatar: AvatarPick; sent: string | null; seen: string | null }

// ---- the tile in «Сервисы»: only the answer is remembered, it opens nothing by itself ----
const K = 'lm.games.me';
const AGAIN = 12 * 3600_000;
type Known = { u: string; ok: boolean; at: number };
const whoAmI = () => authMe()?.id || cloudMe()?.uid || '';
function known(): Known | null {
  const me = whoAmI();
  if (!me) return null;
  try { const k = JSON.parse(localStorage.getItem(K) || 'null') as Known | null; return k && k.u === me ? k : null; } catch { return null; }
}
function remember(ok: boolean) {
  const me = whoAmI();
  if (me) try { localStorage.setItem(K, JSON.stringify({ u: me, ok, at: Date.now() })); } catch { /* full */ }
}
export const gamesMine = (): boolean => known()?.ok === true;

/** The email first (it may be the owner's), then the profile of this device. */
async function ask(peek: boolean): Promise<GamesMe> {
  let m: GamesMe = { ok: false }; let err: unknown = null;
  if (authMe()) try { m = (await adminCall<GamesMe>('lm_games_me', {})) ?? m; } catch (e) { err = e; }
  if (!m.ok && cloudMe()) try { m = await meRpc<GamesMe>('lm_games_open', { p_peek: peek }); } catch (e) { err ??= e; }
  if (!m.ok && err) throw err;
  remember(m.ok);
  return m;
}
export const gamesMe = () => ask(false);

/** Asks the server at most twice a day and draws the screen again when the answer changed. */
export function useGames(): void {
  const [, draw] = useState(0);
  useEffect(() => {
    const k = known();
    if (!whoAmI() || (k && Date.now() - k.at < AGAIN)) return;
    ask(true).then((m) => { if (m.ok !== (k?.ok ?? false)) draw((n) => n + 1); }).catch(() => { /* next time */ });
  }, []);
}

// ---- who sees the games (the owner only) ----
export const gamesFind = (q: string) => adminCall<GamesHit[]>('lm_games_find', { p_q: q });
export const gamesInvite = (uid: string) => adminCall<{ r: string; sent?: boolean }>('lm_games_invite', { p_to: uid });
export const gamesPeople = () => adminCall<GamesPerson[]>('lm_games_people', {});
export const gamesDrop = (uid: string) => adminCall<string>('lm_games_drop', { p_to: uid });

// ---- the game itself ----
export type GameId = keyof typeof LIST;

async function gunzip(z: Uint8Array): Promise<Uint8Array> {
  if ('DecompressionStream' in window) return new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js'); // Safari before 16.4
  return gunzipSync(z);
}

/** Downloads and opens a game; the answer is the address of its page for the frame. `on` gets the share downloaded, 0–1. */
export async function loadGame(id: GameId, key: string, on: (part: number) => void): Promise<string> {
  const { file, size } = LIST[id];
  const r = await fetch(`/games-data/${file}`);
  if (!r.ok || !r.body) throw new Error(String(r.status));
  const all = new Uint8Array(size); let n = 0;
  for (const rd = r.body.getReader(); ;) {
    const { done, value } = await rd.read();
    if (done) break;
    if (n + value.length > size) throw new Error('size');
    all.set(value, n); n += value.length; on(n / size);
  }
  if (n !== size) throw new Error('size');
  const raw = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const z = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, k, all.subarray(12)));
  // LM_HOST: the game shows its «back» on the first screen too and tells this page to close it.
  return URL.createObjectURL(new Blob(['<!doctype html><script>window.LM_HOST=1</script>', await gunzip(z)], { type: 'text/html;charset=utf-8' }));
}
