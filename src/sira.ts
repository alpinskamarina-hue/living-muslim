// «Сира» (27.12.2026): the closed section /sira. Who may enter is decided by the server (supabase/sira.sql): it gives the keys
// of the episodes only to the owner and to the people he added: by nick (supabase/sira-nick.sql), before 27.12 also by email. On the site the episodes lie encrypted (public/sira-data).
import { accessToken, authMe } from './auth';
import type { AvatarPick } from './avatar';
import { cloudMe, meRpc } from './cloud';
import { siraKnown } from './siraTile';
import LIST from './siraList.json';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const DATA = '/sira-data/';

export interface SiraMe { ok: boolean; owner?: boolean; keys?: Record<string, string> }
export interface SiraGuest { email: string; name: string; added: string; seen: string | null }
export interface SiraHit { uid: string; name: string; nick: string; color: string; avatar: AvatarPick; have: boolean }
export interface SiraPerson { uid: string; name: string; nick: string | null; color: string; avatar: AvatarPick; sent: string | null; seen: string | null }
export interface Episode { n: number; title: string; about: string; min: string; when: string }

export const EPISODES: Episode[] = [
  { n: 18, title: 'Ночь ухода', about: 'Мекка, полдень и ночь. Дом окружён, но путь уже открыт.', min: '4:39', when: 'Мекка' },
  { n: 19, title: 'Пещера Савр', about: 'Три ночи в горах, пока Мекка ищет.', min: '4:04', when: 'Гора Савр' },
  { n: 20, title: 'Дорога в Медину', about: 'Вдоль моря, через пустыню, к людям, которые ждут.', min: '5:34', when: 'Путь на север' },
];
export const still = (n: number) => `${DATA}s${n}.jpg`;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  if (!t) throw new Error('signin');
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}
/** The email first (it may be the owner's), then the profile of this device: whoever was added by nick enters without signing in. */
export async function siraMe(): Promise<SiraMe> {
  let m: SiraMe = { ok: false }; let err: unknown = null;
  if (authMe()) try { m = await rpc<SiraMe>('lm_sira_me'); } catch (e) { err = e; }
  if (!m.ok && cloudMe()) try { m = await meRpc<SiraMe>('lm_sira_open'); } catch (e) { err ??= e; }
  if (!m.ok && err) throw err;
  siraKnown(m.ok);
  return m;
}
export const siraFind = (q: string) => rpc<SiraHit[]>('lm_sira_find', { p_q: q });
export const siraInvite = (uid: string) => rpc<{ r: string; sent?: boolean }>('lm_sira_invite', { p_to: uid });
export const siraPeople = () => rpc<SiraPerson[] | null>('lm_sira_people');
export const siraDrop = (uid: string) => rpc<string>('lm_sira_drop', { p_to: uid });
export const siraList = () => rpc<SiraGuest[] | null>('lm_sira_list');
export const siraRemove = (email: string) => rpc<string>('lm_sira_remove', { p_email: email });

async function open(file: string, key: CryptoKey): Promise<ArrayBuffer> {
  const r = await fetch(DATA + file);
  if (!r.ok) throw new Error(String(r.status));
  const b = new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12));
}

/** Decrypts an episode in memory. Returns the address of its page for a frame; close() frees the memory. */
export async function openEpisode(n: number, key64: string): Promise<{ url: string; close: () => void }> {
  const f = (LIST as unknown as Record<string, { page: string; voice: string }>)[n]!;
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(key64), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
  const [page, voice] = await Promise.all([open(f.page, key), open(f.voice, key)]);
  const mp3 = URL.createObjectURL(new Blob([voice], { type: 'audio/mpeg' }));
  const files: Record<string, string> = { mp3 };
  for (const [k, v] of Object.entries(LIST.tex)) files[k] = location.origin + DATA + v;
  // The scene takes its files from window.SIRA; the end of the voice is told to the page around it.
  const head = `<script>window.SIRA=${JSON.stringify(files)};(function(A){window.Audio=function(u){var a=new A(u);a.addEventListener('ended',function(){parent.postMessage('sira-end',${JSON.stringify(location.origin)})});return a}})(Audio)</script>`;
  const html = new TextDecoder().decode(page).replace('<!--SIRA-->', () => head);
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  return { url, close: () => { URL.revokeObjectURL(url); URL.revokeObjectURL(mp3); } };
}

const K_DONE = 'lm.sira.done';
export const doneEps = (): number[] => { try { return JSON.parse(localStorage.getItem(K_DONE) || '[]'); } catch { return []; } };
export const markDone = (n: number): number[] => { const d = [...new Set([...doneEps(), n])]; try { localStorage.setItem(K_DONE, JSON.stringify(d)); } catch { /* */ } return d; };
