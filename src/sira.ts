// «Сира» /sira. Closed from 27.12 to 29.12.2026, now open to everybody without signing in (Ильгиз). The episodes lie on the site encrypted
// (public/sira-data). The keys of the episodes that are out are public: src/siraOpen.json, one line per episode, added only with his
// «выложи». An episode that is not out yet has its key only in the database (supabase/sira.sql, sira-nick.sql): the owner and the
// people he invited by nick see it. VITE_SIRA_KEYS (Vercel, only for the test link) shows it there to everybody.
import { accessToken, authMe } from './auth';
import type { AvatarPick } from './avatar';
import { cloudMe, cloudRpc, meRpc } from './cloud';
import { gunzip } from './gunzip';
import { _t, isEn } from './i18n';
import { DATA, epFiles, landOf, picUrl, siraFiles, TEX, voiceOf } from './siraFiles';
import OPEN from './siraOpen.json';
import { PLACES, type PlaceId, type View } from './siraPlan';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export interface SiraMe { ok: boolean; /** the answer of the server is on the way */ wait?: boolean; owner?: boolean; keys: Record<string, string> }
export const OPEN_KEYS: Record<string, string> = { ...(OPEN as Record<string, string>), ...(JSON.parse((import.meta.env.VITE_SIRA_KEYS as string | undefined) || '{}') as Record<string, string>) };
export interface SiraGuest { email: string; name: string; added: string; seen: string | null }
export interface SiraHit { uid: string; name: string; nick: string; color: string; avatar: AvatarPick; have: boolean }
export interface SiraPerson { uid: string; name: string; nick: string | null; color: string; avatar: AvatarPick; sent: string | null; seen: string | null }
export interface Episode { n: number; title: string; about: string; min: string; when: string }

const LIST: Episode[] = [
  { n: 1, title: 'Аравия до ислама', about: 'Сухая долина, Замзам и Дом, который забыли почти все.', min: '5:02', when: 'Мекка' },
  { n: 2, title: 'Год Слона и рождение', about: 'Войско из Йемена, стаи птиц и тихий дом Амины.', min: '4:55', when: 'Йемен и Мекка' },
  { n: 3, title: 'Детство в пустыне', about: 'Халима, шатры Бану Саад и свет Джибриля.', min: '4:55', when: 'Земля Бану Саад' },
  { n: 4, title: 'Сирота', about: 'Дорога в Ясриб, аль-Абва и руки, которые его приняли.', min: '5:07', when: 'Мекка и Ясриб' },
  { n: 5, title: 'Юность и торговля', about: 'Стадо на холмах, караван в Шам и договор в защиту слабого.', min: '5:24', when: 'Мекка и Шам' },
  { n: 6, title: 'Хадиджа и Чёрный камень', about: 'Честный торговец, дом Хадиджи и ткань, за которую взялись все.', min: '5:41', when: 'Мекка' },
  { n: 7, title: '«Читай!»', about: 'Пещера Хира, первые пять аятов и слова Хадиджи.', min: '5:31', when: 'Гора Хира и Мекка' },
  { n: 8, title: 'Первые верующие', about: 'Жена, дети в доме, друг и юный пастух.', min: '6:43', when: 'Мекка' },
  { n: 9, title: 'Призыв с горы', about: 'Ас-Сафа, весь город у подножия и слова родного дяди.', min: '5:49', when: 'Мекка' },
  { n: 10, title: 'Биляль и семья Ясира', about: 'Полдень, раскалённые камни и одно слово: «Ахад».', min: '6:40', when: 'Мекка' },
  { n: 11, title: 'За море, к справедливому царю', about: 'Лодка в Абиссинию, послы с подарками и речь Джафара.', min: '7:25', when: 'Абиссиния' },
  { n: 12, title: 'Хамза и Умар', about: 'Два самых сильных человека Мекки и дуа за врага.', min: '6:52', when: 'Мекка' },
  { n: 13, title: 'Три года в ущелье', about: 'Договор против целого рода, голод и пятеро с совестью.', min: '6:34', when: 'Мекка' },
  { n: 14, title: 'Год скорби', about: 'Абу Талиб, Хадиджа и дочь, которая бежит к отцу.', min: '6:46', when: 'Мекка' },
  { n: 15, title: 'Таиф', about: 'Самый тяжёлый день и ответ ангелу гор.', min: '7:14', when: 'Таиф' },
  { n: 16, title: 'Исра и Мирадж', about: 'Одна ночь от Мекки до Иерусалима и выше небес. Подарок молитвы.', min: '7:32', when: 'Мекка и Иерусалим' },
  { n: 17, title: 'Люди из Ясриба', about: 'Десять лет среди шатров, шестеро у Акабы и клятва семидесяти.', min: '8:50', when: 'Мина и Ясриб' },
  { n: 18, title: 'Ночь ухода', about: 'Мекка, полдень и ночь. Дом окружён, но путь уже открыт.', min: '4:39', when: 'Мекка' },
  { n: 19, title: 'Пещера Савр', about: 'Три ночи в горах, пока Мекка ищет.', min: '4:04', when: 'Гора Савр' },
  { n: 20, title: 'Дорога в Медину', about: 'Вдоль моря, через пустыню, к людям, которые ждут.', min: '5:34', when: 'Путь на север' },
  { n: 21, title: 'Город выходит встречать', about: 'Куба, люди на крышах и дом, где поменялись этажами.', min: '4:27', when: 'Куба и Медина' },
  { n: 22, title: 'Мечеть и братство', about: 'Кирпичи, первый азан и погашенный светильник.', min: '5:54', when: 'Медина' },
  { n: 23, title: 'Договор города', about: 'Тоска по Мекке, сладкий колодец и слово, которое держат.', min: '4:34', when: 'Медина' },
  { n: 24, title: 'Кибла меняется', about: 'Взгляд в небо, аят посреди молитвы и новое направление.', min: '5:50', when: 'Медина' },
  { n: 25, title: 'Бадр', about: 'Триста с небольшим, долгая ночь дуа и помощь Аллаха.', min: '7:40', when: 'Долина Бадр' },
  { n: 26, title: 'Его семья', about: 'Фатима и Али, кольчуга вместо богатства и сто поминаний перед сном.', min: '7:44', when: 'Медина' },
  { n: 27, title: 'Ухуд', about: 'Гора, которая любит нас, пятьдесят лучников и слова «прости их».', min: '10:26', when: 'Гора Ухуд' },
  { n: 28, title: 'Тяжёлые вести', about: 'Дочери Саада, два ракаата Хубайба и дуа Умм Саламы.', min: '8:40', when: 'Медина и ар-Раджи' },
  { n: 29, title: 'Клевета и оправдание Аиши', about: 'Потерянное ожерелье, месяц слухов и аяты, которые всё решили.', min: '8:57', when: 'Медина' },
];
export const EPISODES: Episode[] = LIST.map((e) => ({ ...e, title: _t(e.title), about: _t(e.about), when: _t(e.when), min: (isEn && epFiles(e.n)?.minEn) || e.min }));
/** The episodes come out in parts, not in one row: «1–3 и 18–23». */
export const openRuns = (): string => {
  const runs: [number, number][] = [];
  for (const { n } of EPISODES) { const l = runs[runs.length - 1]; if (l && l[1] === n - 1) l[1] = n; else runs.push([n, n]); }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(isEn ? ' and ' : ' и ');
};
export const still = (n: number) => `${DATA}s${n}.jpg`;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  if (!t) throw new Error('signin');
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}
/** What the server adds to the open episodes: the rights of the owner and the keys of what is not out yet.
 * An open key wins: an episode recorded anew gets a new key here, the one in the database is of the old recording. */
export async function siraMe(): Promise<SiraMe> {
  let m: Partial<SiraMe> = { ok: false }; let err: unknown = null;
  if (authMe()) try { m = await rpc<SiraMe>('lm_sira_me'); } catch (e) { err = e; }
  if (!m.ok && cloudMe()) try { m = await meRpc<SiraMe>('lm_sira_open'); } catch (e) { err ??= e; }
  if (!m.ok && err) throw err;
  return { ok: true, owner: m.owner, keys: { ...m.keys, ...OPEN_KEYS } };
}
export const siraFind = (q: string) => rpc<SiraHit[]>('lm_sira_find', { p_q: q });
export const siraInvite = (uid: string) => rpc<{ r: string; sent?: boolean }>('lm_sira_invite', { p_to: uid });
export const siraPeople = () => rpc<SiraPerson[] | null>('lm_sira_people');
export const siraDrop = (uid: string) => rpc<string>('lm_sira_drop', { p_to: uid });
export const siraList = () => rpc<SiraGuest[] | null>('lm_sira_list');
export const siraRemove = (email: string) => rpc<string>('lm_sira_remove', { p_email: email });

export interface Walker { uid: string; name: string; nick: string | null; color: string; avatar: AvatarPick; n: number; at: string | null }
export interface SiraProg { ok: boolean; done?: number[]; host?: Walker | null; people?: Walker[] | null }
/** Keeps the finished episodes with the profile and says how far the others are (supabase/sira-app.sql): the owner sees the people
 *  he invited, they see him. Without the function on the server the app works the same, only on this phone. */
export async function siraProg(done: number[]): Promise<SiraProg> {
  const me = cloudMe(); if (!me && !authMe()) return { ok: false };
  return cloudRpc<SiraProg>('lm_sira_prog', { p_uid: me?.uid ?? null, p_token: me?.token ?? null, p_done: done }, (authMe() && (await accessToken())) || undefined);
}

const keyOf = (key64: string) => crypto.subtle.importKey('raw', Uint8Array.from(atob(key64), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
const unlock = async (b: Uint8Array, key: CryptoKey) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) as BufferSource }, key, b.subarray(12) as BufferSource));

/** The voice for the frame of an episode: the scene opens without it, «Слушать» waits for it. */
interface Voice { part: number; url: string; err: boolean; on: (() => void) | null; load: () => void }

// Goes first into the page of an episode. The scene makes its Audio from an empty address; the real one comes when the voice is here.
// Until then the button says how much is downloaded, after a failure it tries again. The end of the voice is told to the page around.
const HEAD = `(function(A){var V=parent.lmSiraVoice,a=null,b=null,t='';
function show(){if(V.url&&a&&!a.src)a.src=V.url;if(!b)return;b.disabled=!V.url&&!V.err;b.style.opacity=b.disabled?.75:'';b.textContent=V.url?t:V.err?${JSON.stringify(_t("Голос не загрузился. Повторить"))}:${JSON.stringify(_t("Загружаю голос,"))}+' '+Math.floor(V.part*100)+'%'}
window.Audio=function(){a=new A();a.addEventListener('ended',function(){parent.postMessage('sira-end',location.origin)});show();return a};
V.on=show;document.addEventListener('DOMContentLoaded',function(){b=document.getElementById('go');t=b.textContent;show()});
document.addEventListener('click',function(e){if(b&&b.contains(e.target)&&!V.url){e.stopImmediatePropagation();e.preventDefault();V.load()}},true)})(Audio)`;

// The English of an episode: src/siraEn/<n>.json, `m` by the Russian words, `read` the whole story. `tl`: the times of the
// English recording (voiceEn in siraList.json), the map and the subtitles go by them; without it the voice stays Russian under English subtitles. An episode without the file is shown in Russian.
interface SiraEn { m: Record<string, string>; read: string[]; tl?: object }
const EN_FILES = import.meta.glob<SiraEn>('./siraEn/*.json', { import: 'default' });
export const siraEn = async (n: number): Promise<SiraEn | null> => (isEn ? (await EN_FILES[`./siraEn/${n}.json`]?.()) ?? null : null);

/** The page of an episode in English: its words are string literals of the script (\\u0421…) and a few lines of the start screen. */
export function pageInEnglish(page: string, n: number, { m, tl }: SiraEn): string {
  const html = tl ? page.replace(/=\{S:\{.*?\},E:\{.*?\},SUB:\[\[.*?\]\],DUR:[\d.]+\}/s, () => `=${JSON.stringify(tl)}`) : page;
  const e = EPISODES.find((x) => x.n === n);
  const lit = html.replace(/"((?:[^"\\]|\\.)*)"|`(?:[^`\\]|\\.)*`/g, (all, body: string | undefined) => {
    if (body === undefined || !/\\u04|[А-Яа-яЁё]/i.test(body)) return all;
    try { const en = m[JSON.parse(`"${body.replace(/\\x([0-9a-f]{2})/gi, '\\u00$1').replace(/\\'/g, "'")}"`) as string]; return en === undefined ? all : JSON.stringify(en); } catch { return all; }
  });
  const out: [RegExp, string][] = [
    [/<html lang="ru"/, '<html lang="en"'], [/<title>[^<]*/, `<title>Sira, episode ${n}: ${e?.title ?? ''}`], [/<div id="st"><h1>[^<]*/, `<div id="st"><h1>${e?.title ?? ''}`],
    [/<p>Сира, серия[^<]*/, `<p>Sira, episode ${n} · ${e?.min ?? ''}. Best with headphones.${tl ? '' : ' The voice is in Russian, with English subtitles.'}`],
    [/"Место в серии"/, '"Position in the episode"'], [/>Слушать</, '>Listen<'], [/>Загружаю карту…</, '>Loading the map…<'],
    [/>Веди пальцем[^<]*/, '>Move your finger to look around. The voices are made by AI (ElevenLabs). The lights and the route are schematic, modern cities are removed. Images: Copernicus Sentinel; buildings: ESA WorldCover; terrain: Terrain Tiles.'],
  ];
  return out.reduce((h, [a, b]) => h.replace(a, () => b), lit);
}

/** Decrypts an episode in memory. Returns the address of its page for a frame; close() frees the memory. `on`: the share downloaded, 0 to 1. */
export async function openEpisode(n: number, key64: string, on?: (part: number) => void): Promise<{ url: string; close: () => void }> {
  const f = epFiles(n), land = landOf(n), key = await keyOf(key64);
  const [[page, ...pics], en] = await Promise.all([siraFiles([f.page, ...land.map((t) => TEX[t]!)], on), siraEn(n)]);
  let html = await unlock(page!, key);
  if (html[0] === 0x1f && html[1] === 0x8b) html = await gunzip(html);
  const urls: string[] = [], files: Record<string, string> = { mp3: '' };
  land.forEach((t, i) => { urls.push(files[t] = picUrl(pics[i]!)); });
  let off = false;
  const v: Voice = { part: 0, url: '', err: false, on: null, load() {
    v.err = false; v.on?.();
    siraFiles([voiceOf(n)], (x) => { v.part = x; v.on?.(); }).then(([b]) => unlock(b!, key)).then((mp3) => {
      if (off) return;
      urls.push(v.url = URL.createObjectURL(new Blob([mp3 as BlobPart], { type: 'audio/mpeg' }))); v.on?.();
    }).catch(() => { v.err = true; v.on?.(); });
  } };
  v.load();
  (window as unknown as { lmSiraVoice: Voice }).lmSiraVoice = v;
  const words = en ? pageInEnglish(new TextDecoder().decode(html), n, en) : new TextDecoder().decode(html);
  const head = `<script>window.SIRA=${JSON.stringify(files)};${HEAD}</script>`;
  const url = URL.createObjectURL(new Blob([words.replace('<!--SIRA-->', () => head)], { type: 'text/html;charset=utf-8' }));
  urls.push(url);
  return { url, close: () => { off = true; v.on = null; urls.forEach((u) => URL.revokeObjectURL(u)); } };
}

/** What stands after an episode: written in the kit (extras.mjs), on the site it lies encrypted with the key of the episode. */
export interface Question { id: string; t: string; opts: string[]; right: string; why: string; map?: View }
export interface Extra {
  ayah: { s: number; a: number; ar: string; ru: string; name: string; note: string };
  sure: [string, string, string][]; said: [string, string][];
  qs: Question[]; lesson: string; deed: string; read: string[];
}
const extras = new Map<number, Promise<Extra>>();
export function openExtra(n: number, key64: string): Promise<Extra> {
  const have = extras.get(n); if (have) return have;
  const p = (async () => {
    const [[b], en] = await Promise.all([siraFiles([epFiles(n).extra]), siraEn(n)]);
    const x = JSON.parse(new TextDecoder().decode(await unlock(b!, await keyOf(key64)))) as Extra;
    if (!en) return x;
    const t = (s: string) => en.m[s] ?? s;
    return {
      ayah: { ...x.ayah, ru: t(x.ayah.ru), name: t(x.ayah.name), note: t(x.ayah.note) },
      sure: x.sure.map(([a, s, u]) => [t(a), t(s), u] as [string, string, string]), said: x.said.map(([a, s]) => [t(a), t(s)] as [string, string]),
      qs: x.qs.map((q) => ({ ...q, t: t(q.t), opts: q.opts.map(t), right: t(q.right), why: t(q.why) })), lesson: t(x.lesson), deed: t(x.deed), read: en.read,
    };
  })();
  extras.set(n, p); p.catch(() => extras.delete(n));
  return p;
}
export const optName = (o: string) => PLACES[o as PlaceId]?.name ?? o;

function read<T>(k: string, d: T): T { try { return (JSON.parse(localStorage.getItem(k) || 'null') as T | null) ?? d; } catch { return d; } }
function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } }
const K_DONE = 'lm.sira.done', K_Q = 'lm.sira.q', K_DEED = 'lm.sira.deed';
export const doneEps = (): number[] => read(K_DONE, []);
export const addDone = (l: number[]): number[] => { const d = [...new Set([...doneEps(), ...l])].sort((a, b) => a - b); write(K_DONE, d); return d; };

/** Questions come back: a mistake tomorrow, a right answer in 3, 10 and 30 days. */
type Memo = Record<string, { ep: number; lv: number; due: number }>;
const DAY = 86400_000, GAP = [1, 3, 10, 30];
export const answered = (ep: number, id: string, right: boolean) => {
  const m = read<Memo>(K_Q, {}), lv = right ? Math.min((m[id]?.lv ?? 0) + 1, GAP.length - 1) : 0;
  m[id] = { ep, lv, due: Date.now() + GAP[lv]! * DAY }; write(K_Q, m); return GAP[lv]!;
};
export const dueQs = (): { id: string; ep: number }[] => Object.entries(read<Memo>(K_Q, {})).filter(([, v]) => v.due <= Date.now()).map(([id, v]) => ({ id, ep: v.ep }));

export interface Deed { ep: number; t: string; day: string; ok?: boolean }
const today = () => new Date().toLocaleDateString('sv');
export const deedNow = (): Deed | null => { const d = read<Deed | null>(K_DEED, null); return d && d.day === today() ? d : null; };
export const setDeed = (ep: number, t: string, ok = false): Deed => { const d = { ep, t, day: today(), ok }; write(K_DEED, d); return d; };
