// Stories in circles: live 24 hours, seen only by the circles the author chose; replies go to the circle chat.
// Server: supabase/stories.sql. Until it is run, storiesReady() is false and the strip stays as it was.
// «Общий сторис» (25.12, supabase/stories-public.sql): a first tick sends it to everybody in Living Muslim (a sister's to sisters);
// people outside my circles only give the quick answers. Until that SQL is run, pubReady() is false and nothing changes.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isCloud, meRpc, meRpcProg, serverHas } from './cloud';
import { picBlob, picUrl } from './pic';
import { b64Blob, picDrop, picKeep } from './picCache';
import { mediaFits, mediaForget, mediaReady, mediaUp, mediaUrl } from './media';
import { shrinkVideo } from './chatVideo';
import type { AppState } from './types';
import { journey } from './gamify';
import { progress, progressLabel } from './goals';
import { addDays, plural } from './dates';
import { DAY_AYAHS } from './ayahs';
import { _t, LANG } from './i18n';

export type StoryKind = 'ach' | 'photo' | 'video' | 'text' | 'ayah';
export type StoryBg = 'green' | 'night' | 'dawn' | 'sand';
/** What a card shows: icon, title, small line, background; ar: Arabic of an ayah. */
export interface StoryCard { ic?: string; t?: string; s?: string; bg?: StoryBg; ar?: string; /** video length, seconds */ sec?: number }
/** A photo or a short video for a story, made on the phone (StoryCamera or the gallery). */
export interface StoryMedia { kind: 'photo' | 'video'; blob: Blob; mime: string; url: string; w: number; h: number; thumb: string; sec?: number }
export interface Story {
  id: number; uid: string; kind: StoryKind; body: string; card: StoryCard;
  w: number | null; h: number | null; thumb: string | null; at: string;
  /** The circles I see it in (for my own: all its circles). */
  in: string[];
  photo: boolean; seen: boolean; react: string | null; views: number | null;
  name: string; color: string; avatar: Record<string, string> | null; pic: string; gender: string;
  /** in the common story (stories-public.sql) */
  pub?: boolean;
  /** mine only: taken out of the common one after a complaint, until it is checked */
  pub_hidden?: boolean | null;
  /** how many quick answers it has */
  answers?: number;
}
export interface Viewer { uid: string; name: string; color: string; avatar: Record<string, string> | null; pic: string; react: string | null; at: string; /** from my circles (else a new person) */ circle?: boolean }

/** Quick answers: no hearts or likes, only words of the deen. */
export const STORY_REACTS = [
  { e: '🤲', ru: 'Амин' },
  { e: '✨', ru: 'МашаАллах' },
  { e: '🤍', ru: 'БаракАллах' },
];
export const reactText = (r: { e: string; ru: string }) => `${r.e} ${_t(r.ru)}`;

let readyP: Promise<boolean> | null = null;
export function storiesReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.stories.ok') === '1') return Promise.resolve(true); } catch { /* */ }
  readyP ??= serverHas('lm_story_feed', { p_uid: null, p_token: null }).then((ok) => {
    if (ok) try { sessionStorage.setItem('lm.stories.ok', '1'); } catch { /* */ }
    return ok;
  });
  return readyP;
}

let pubP: Promise<boolean> | null = null;
/** The common story is on the server (stories-public.sql). */
export function pubReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  pubP ??= serverHas('lm_story_unpub', { p_uid: null, p_token: null, p_id: 0 });
  return pubP;
}
export function usePubReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { let on = true; pubReady().then((x) => { if (on) setOk(x); }); return () => { on = false; }; }, []);
  return ok;
}

export interface StoriesApi {
  ready: boolean;
  list: Story[];
  reload: () => Promise<void>;
  add: (kind: StoryKind, body: string, card: StoryCard, circles: string[], photo?: { blob: Blob; w: number; h: number; thumb: string; mime?: string }, up?: (f: number) => void, pub?: boolean) => Promise<string>;
  seen: (id: number, react?: string) => void;
  viewers: (id: number) => Promise<Viewer[]>;
  remove: (id: number) => Promise<boolean>;
  /** take my story out of the common one */
  unpub: (id: number) => Promise<boolean>;
  report: (id: number, reason: string) => Promise<boolean>;
  photoUrl: (id: number) => Promise<string>;
}

const photos = new Map<number, string>();
const toB64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(b); });

/** The photo or video of a story, as a link for the page; '' = gone or no connection. */
export async function storyPhoto(id: number): Promise<string> {
  const c = photos.get(id);
  if (c) return c;
  // a story lives one day, so does its copy
  let path = '';
  const b = await picKeep('story', id, async () => {
    const r = await meRpc<{ mime: string; b64?: string; path?: string } | null>('lm_story_photo', { p_id: id }).catch(() => null);
    path = r?.path ?? '';
    return r?.b64 ? b64Blob(r.b64, r.mime) : null;
  }, 86400000);
  if (path) return mediaUrl(path).catch(() => ''); // a video plays while it loads
  if (!b) return '';
  const url = URL.createObjectURL(b);
  photos.set(id, url);
  return url;
}

let kept: Story[] = [];
/** All live stories I can see. Refreshed every 60 s while the page is visible. */
export function useStories(): StoriesApi {
  // back from a chat: the strip stands there at once, a fresh list follows
  const [ready, setReady] = useState(() => { try { return isCloud && sessionStorage.getItem('lm.stories.ok') === '1'; } catch { return false; } });
  const [list, setList] = useState<Story[]>(kept);
  useEffect(() => { kept = list; }, [list]);
  const alive = useRef(true);
  const reload = useCallback(async () => {
    const r = await meRpc<Story[] | null>('lm_story_feed').catch(() => null);
    if (r && alive.current) setList(r.map((s) => ({ ...s, card: s.card ?? {} })));
  }, []);
  useEffect(() => {
    alive.current = true;
    let t: number | undefined;
    storiesReady().then((ok) => {
      if (!ok || !alive.current) return;
      setReady(true);
      const tick = async () => {
        if (document.visibilityState === 'visible') await reload();
        if (alive.current) t = window.setTimeout(tick, 60000);
      };
      tick();
    });
    // it was shown to more people from «Поделиться»
    const f = () => { void reload(); };
    window.addEventListener('lm-stories', f);
    return () => { alive.current = false; clearTimeout(t); window.removeEventListener('lm-stories', f); };
  }, [reload]);

  const add: StoriesApi['add'] = async (kind, body, card0, circles, photo, up, pub) => {
    // the server reads «also in the common story» from the card, so older phones and files keep working
    const card = pub ? { ...card0, pub: true } : card0;
    try {
      if (kind === 'video' && photo && mediaFits(photo.blob) && (await mediaReady())) {
        const u = await mediaUp(photo.blob, up);
        if (u.r !== 'ok') return u.r === 'often' ? 'day' : u.r === 'size' ? 'big' : u.r;
        const r = await meRpc<{ id?: number; error?: string }>('lm_story_video', { p_path: u.path, p_body: body, p_card: card, p_circles: circles, p_w: photo.w, p_h: photo.h, p_thumb: photo.thumb });
        if (!r?.error || r.error === 'file') mediaForget(photo.blob);
        if (r?.error) return r.error;
        await reload();
        return '';
      }
      const args: Record<string, unknown> = { p_kind: kind, p_body: body, p_card: card, p_circles: circles };
      if (photo) Object.assign(args, { p_mime: (photo.mime || 'image/jpeg').split(';')[0], p_b64: await toB64(photo.blob), p_w: photo.w, p_h: photo.h, p_thumb: photo.thumb });
      const r = photo ? await meRpcProg<{ id?: number; error?: string }>('lm_story_add', args, { up }) : await meRpc<{ id?: number; error?: string }>('lm_story_add', args);
      if (r?.error) return r.error;
      await reload();
      return '';
    } catch { return 'error'; }
  };
  const seen = (id: number, react?: string) => {
    setList((l) => l.map((s) => (s.id === id ? { ...s, seen: true, react: react === undefined ? s.react : s.react === react ? null : react } : s)));
    meRpc('lm_story_seen', { p_id: id, p_react: react ?? null }).catch(() => null);
  };
  const viewers = async (id: number) => (await meRpc<Viewer[] | null>('lm_story_viewers', { p_id: id }).catch(() => null)) ?? [];
  const remove = async (id: number) => {
    const ok = await meRpc<boolean>('lm_story_delete', { p_id: id }).catch(() => false);
    if (ok) { setList((l) => l.filter((s) => s.id !== id)); picDrop('story', [id]); }
    reload();
    return ok;
  };
  const unpub = async (id: number) => {
    const ok = await meRpc<boolean>('lm_story_unpub', { p_id: id }).catch(() => false);
    if (ok) setList((l) => l.map((s) => (s.id === id ? { ...s, pub: false } : s)));
    reload();
    return ok;
  };
  const report = async (id: number, reason: string) => meRpc<boolean>('lm_story_report', { p_id: id, p_reason: reason }).catch(() => false);
  return { ready, list, reload, add, seen, viewers, remove, unpub, report, photoUrl: storyPhoto };
}

/** Stories grouped by author: me first, then my circles (something new first), then the common story of others
 * (new first, then fresh ones and those with more answers, as a small «Instagram» order). */
export interface StoryGroup {
  uid: string; name: string; color: string; avatar: Record<string, string> | null; pic: string; stories: Story[]; unseen: boolean; last: number;
  /** we share a circle (green ring); else only the common story (gold ring) */
  circle: boolean; answers: number;
}
export function groupStories(list: Story[], me: string | null): StoryGroup[] {
  const m = new Map<string, StoryGroup>();
  for (const s of list) {
    const g = m.get(s.uid) ?? { uid: s.uid, name: s.name, color: s.color, avatar: s.avatar, pic: s.pic, stories: [], unseen: false, last: 0, circle: false, answers: 0 };
    g.stories.push(s);
    if (!s.seen) g.unseen = true;
    if (s.in.length > 0) g.circle = true;
    g.answers += s.answers ?? 0;
    g.last = Math.max(g.last, Date.parse(s.at));
    m.set(s.uid, g);
  }
  // a fresh story counts most; each answer is worth about an hour
  const score = (g: StoryGroup) => g.last / 3600000 + Math.min(g.answers, 24);
  return [...m.values()].sort((a, b) => (a.uid === me ? -1 : b.uid === me ? 1
    : Number(b.circle) - Number(a.circle) || Number(b.unseen) - Number(a.unseen) || (a.circle ? b.last - a.last : score(b) - score(a))));
}

/** Photos for a story: up to 1280 px, WebP or JPEG ~80%, and a tiny preview. */
export async function shrinkStoryPhoto(f: File): Promise<StoryMedia> {
  const url = URL.createObjectURL(f);
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const draw = (max: number) => {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d')!;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  };
  const big = draw(1280);
  const blob = await picBlob(big, 0.8);
  const thumb = picUrl(draw(40), 0.6);
  return { kind: 'photo' as const, mime: blob.type, blob, thumb, w: big.width, h: big.height, url };
}

/** Longest story video, seconds; the server takes up to ~5 MB. */
export const VIDEO_SEC = 30;
export const VIDEO_MAX = 5_000_000;

/** A video up to 30 s from the gallery or the camera: the phone makes it smaller, as in chats and posts. */
export async function storyVideoFile(f: File, onProg?: (x: number) => void): Promise<StoryMedia | 'long' | 'big' | 'bad'> {
  const s = await shrinkVideo(f, VIDEO_MAX, onProg, undefined, VIDEO_SEC);
  if (s === 'long') return 'long';
  if (typeof s !== 'string') return { kind: 'video', blob: s.blob, mime: s.blob.type, url: URL.createObjectURL(s.blob), w: s.w, h: s.h, thumb: s.thumb, sec: Math.max(1, Math.round(s.sec)) };
  // this phone cannot make it smaller: a short one goes as it is
  if (f.size > VIDEO_MAX) return 'big';
  const url = URL.createObjectURL(f);
  try {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('video')); setTimeout(() => rej(new Error('timeout')), 8000); });
    if (Number.isFinite(v.duration) && v.duration > VIDEO_SEC + 1) return 'long';
    return { kind: 'video', blob: f, mime: f.type || 'video/mp4', url, w: v.videoWidth, h: v.videoHeight, thumb: frameThumb(v), sec: Math.round(v.duration || 0) };
  } catch { return 'bad'; }
}

/** A 40 px JPEG of what a video (or the camera) shows now. */
export function frameThumb(v: HTMLVideoElement): string {
  try {
    const k = 40 / Math.max(v.videoWidth || 40, v.videoHeight || 40);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((v.videoWidth || 40) * k)); c.height = Math.max(1, Math.round((v.videoHeight || 40) * k));
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } catch { return ''; }
}

const fajrStreak = (s: AppState, today: string) => {
  let d = s.prayers[today]?.fajr ? today : addDays(today, -1), n = 0;
  while (s.prayers[d]?.fajr === 'ontime' && n < 400) { n++; d = addDays(d, -1); }
  return n;
};
const days = (n: number) => `${n} ${plural(n, _t('день'), _t('дня'), _t('дней'))}`;

/** Ready-made cards from what the person already did in the app (nothing to type). */
export function achievements(s: AppState, today: string): StoryCard[] {
  const out: StoryCard[] = [];
  const pr = s.prayers[today] ?? {};
  const marked = Object.keys(pr).length;
  if (marked >= 5) out.push({ ic: '🕌', t: _t('Все 5 намазов сегодня'), s: _t('альхамдулиллях') });
  const fs = fajrStreak(s, today);
  if (fs >= 2) out.push({ ic: '🌅', t: _t('{0} Фаджр вовремя', days(fs)), s: _t('серия') });
  const j = journey(s, today);
  if (j.streak >= 2) out.push({ ic: '🌿', t: _t('{0} подряд в свете', days(j.streak)), s: _t('серия') });
  const week = addDays(today, -7);
  for (const g of s.goals ?? []) {
    if (g.status === 'done' && (g.doneAt ?? '') >= week) out.push({ ic: '🏆', t: _t('Цель достигнута: {0}', g.title), s: _t('цель') });
  }
  for (const g of s.goals ?? []) {
    if (g.status !== 'active') continue;
    const p = progress(s, g, today);
    if (p.pct >= 10 && p.pct < 100) out.push({ ic: g.source === 'quran' ? '📖' : '🎯', t: g.title, s: progressLabel(s, g, today) });
  }
  if (s.azkar?.m?.includes(today)) out.push({ ic: '☀️', t: _t('Утренние азкары прочитаны'), s: _t('сегодня') });
  if (s.azkar?.e?.includes(today)) out.push({ ic: '🌙', t: _t('Вечерние азкары прочитаны'), s: _t('сегодня') });
  return out.slice(0, 8).map((c) => ({ ...c, bg: 'green' }));
}

/** An ayah card; n picks one of the day ayahs (0 = today's). */
export function ayahCard(today: string, n = 0): StoryCard {
  const base = Math.floor(Date.parse(today) / 86400000);
  const a = DAY_AYAHS[(((base + n) % DAY_AYAHS.length) + DAY_AYAHS.length) % DAY_AYAHS.length];
  return { ic: '📖', ar: a.ar, t: LANG === 'en' ? a.en : a.ru, s: `${a.n} ${a.s}:${a.a}`, bg: 'night' };
}

export function agoOf(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return _t('только что');
  if (m < 60) return _t('{0} мин назад', m);
  return _t('{0} ч назад', Math.floor(m / 60));
}
