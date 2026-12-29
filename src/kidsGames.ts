// «Детские игры» (27.12.2026): closed for now, access by nick. The server says who may enter and gives the key of the game
// (supabase/kids-games.sql); on the site the game itself lies encrypted (public/games-data, the repository is public).
import { gunzip } from './gunzip';
import { useEffect, useState } from 'react';
import { authMe } from './auth';
import type { AvatarPick } from './avatar';
import { cloudMe, meRpc } from './cloud';
import { adminCall } from './isAdmin';
import LIST from './gamesList.json';
import { LANG } from './i18n';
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

/* A game lies in parts (gamesList.json, made by games-3d/app/kit_games.mjs): 'page' and 'm1' are enough for its first screen,
   the rest it asks for itself while the child plays. The parts stay on the device, so the next time nothing is downloaded. */
type Part = { file: string; size: number };
const FIRST = ['page', 'm1'];
const partOf = (id: GameId, name: string): Part | undefined => (LIST[id] as Record<string, Part>)[name];
const STORE = 'lm-games'; // public/sw.js keeps it (KEEP)
const store = async (): Promise<Cache | null> => { try { return await caches.open(STORE); } catch { return null; } };

type Load = { got: number; ons: Set<() => void>; bytes: Promise<Uint8Array> };
const loads = new Map<string, Load>();

/** One download for all who ask for the same file: the early one and the tap on «Играть». */
function download(p: Part): Load {
  const had = loads.get(p.file);
  if (had) return had;
  const l: Load = { got: 0, ons: new Set(), bytes: Promise.resolve(new Uint8Array()) };
  const tell = (n: number) => { l.got = n; l.ons.forEach((f) => f()); };
  l.bytes = (async () => {
    const url = `/games-data/${p.file}`;
    const c = await store();
    const kept = await c?.match(url).then((r) => r?.arrayBuffer()).catch(() => undefined);
    if (kept?.byteLength === p.size) { tell(p.size); return new Uint8Array(kept); }
    const r = await fetch(url);
    if (!r.ok || !r.body) throw new Error(String(r.status));
    const all = new Uint8Array(p.size); let n = 0;
    for (const rd = r.body.getReader(); ;) {
      const { done, value } = await rd.read();
      if (done) break;
      if (n + value.length > p.size) throw new Error('size');
      all.set(value, n); n += value.length; tell(n);
    }
    if (n !== p.size) throw new Error('size');
    await c?.put(url, new Response(all)).catch(() => { /* no room: the next time it is downloaded again */ });
    return all;
  })();
  loads.set(p.file, l);
  const free = () => { loads.delete(p.file); };
  l.bytes.then(free, free);
  return l;
}

async function open(all: Uint8Array, key: string): Promise<Uint8Array> {
  const raw = Uint8Array.from(atob(key), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  return gunzip(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, k, all.subarray(12))));
}

async function getParts(id: GameId, names: string[], key: string, on?: (part: number) => void): Promise<Uint8Array[]> {
  const ps = names.map((n) => { const p = partOf(id, n); if (!p) throw new Error(n); return p; });
  const ls = ps.map(download); const size = ps.reduce((a, p) => a + p.size, 0);
  const tell = () => on?.(ls.reduce((a, l) => a + l.got, 0) / size);
  ls.forEach((l) => l.ons.add(tell)); tell();
  try { return await Promise.all(ls.map(async (l) => open(await l.bytes, key))); } finally { ls.forEach((l) => l.ons.delete(tell)); }
}

/** The page of the games is open: the first screen of the game is downloaded before the tap (not when the person saves traffic),
 *  and the parts of older versions leave the device. */
export async function warmGame(id: GameId): Promise<void> {
  const c = await store();
  if (!c) return;
  const mine = new Set(Object.values(LIST).flatMap((g) => Object.values(g as Record<string, Part>).map((p) => `/games-data/${p.file}`)));
  for (const r of await c.keys()) if (!mine.has(new URL(r.url).pathname)) await c.delete(r);
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  await Promise.all(FIRST.map((n) => { const p = partOf(id, n); return p && download(p).bytes; }));
}

/** On a test link (its own address, so its own empty storage) the city is already built: what comes after it can be looked at at once. */
function testCity(): void {
  if (!location.hostname.includes('-git-')) return;
  try {
    const old = JSON.parse(localStorage.getItem('lm_city_1') || '{}');
    if (old.fn && old.qb && old.lb && old.ob && old.pb && old.rd && old.et) return;
    // rd: on test links the wall of 30 lanterns behaves as on the 12th day of Ramadan, with a few lanterns lit; et: the first episode is open before its Friday.
    localStorage.setItem('lm_city_1', JSON.stringify({ ...old, p: ['base', 'walls', 'portal', 'drum', 'dome', 'm1', 'm2'], z: 1, done: 1, c: 1, cs: 1, g: 1, gs: 1, b: 1, bs: 1, m: 1, ms: 1, fn: 1, qv: 1, qb: 1, qs: 1, lb: 1, ls: 1, ob: 1, os: 1, pb: 1, ps: 1, et: 1, rd: 12, rl: old.rl || { y: 'demo', m: 1915 } }));
  } catch { /* the game starts from the beginning */ }
}

/** Opens a game; the answer is the address of its page for the frame. `on` gets the share downloaded, 0–1. */
export async function loadGame(id: GameId, key: string, on: (part: number) => void): Promise<string> {
  if (id === 'city') testCity();
  const [page, ...first] = await getParts(id, FIRST, key, on);
  const ready = new Map(FIRST.slice(1).map((n, i) => [n, first[i]]));
  // The game (a frame of the same origin) takes its parts here.
  (window as unknown as { lmGamePack: (n: string, on?: (part: number) => void) => Promise<ArrayBuffer> }).lmGamePack = async (n, tell) => {
    const b = ready.get(n) ?? (await getParts(id, [n], key, tell))[0];
    ready.delete(n);
    return (b.byteLength === b.buffer.byteLength ? b : b.slice()).buffer as ArrayBuffer;
  };
  // The game is written in Russian; in the English app its texts and voice pass through src/gameEn.js.
  const en = LANG === 'en' ? `<script>${(await import('./gameEn.js?raw')).default}</script>` : '';
  // LM_HOST: the game shows its «back» on the first screen too and tells this page to close it.
  return URL.createObjectURL(new Blob([`<!doctype html><script>window.LM_HOST=1</script>${en}`, page as BlobPart], { type: 'text/html;charset=utf-8' }));
}
