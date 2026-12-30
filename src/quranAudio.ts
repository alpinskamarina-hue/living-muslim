// Listening to the Quran: reciters and an ayah-by-ayah player (Nasim, 03.12).
// Audio is streamed from everyayah.com (one mp3 per ayah, recitations free for non-commercial use);
// we never copy it to our servers, and listening stays free for everyone.
import { soundHush } from './sounds';
import { useCallback, useEffect, useRef, useState } from 'react';
import { _t, isEn } from './i18n';
import { surahAyahs } from './goals';

export type RStyle = 'murattal' | 'mujawwad' | 'teacher' | 'translation';
export interface Reciter {
  id: string;
  /** everyayah.com/data/<f>/SSSAAA.mp3; for MP3Quran reciters the full server URL, files are SSS.mp3. */
  f: string;
  /** 'mq': MP3Quran, one file per surah (no ayah highlight or repeat). Missing: EveryAyah, one file per ayah. */
  src?: 'mq';
  /** Surahs this reciter has (MP3Quran); missing = all 114. */
  list?: number[];
  ru: string;
  en: string;
  c: string;
  ce: string;
  st: RStyle;
  rw: 'hafs' | 'warsh' | 'other';
  top?: boolean;
}

const SA = ['Саудовская Аравия', 'Saudi Arabia'];
const EG = ['Египет', 'Egypt'];
const MK = ['Мекка', 'Makkah'];
const MD = ['Медина', 'Madinah'];
const r = (id: string, f: string, ru: string, en: string, c: string[], st: RStyle = 'murattal', top = false, rw: 'hafs' | 'warsh' = 'hafs'): Reciter =>
  ({ id, f, ru, en, c: c[0], ce: c[1], st, rw, top });

/** Every folder checked on everyayah.com on 03.12.2026 (first, a middle and the last ayah answer 200). */
export const RECITERS: Reciter[] = [
  r('alafasy', 'Alafasy_64kbps', 'Мишари Рашид Афаси', 'Mishary Rashid Alafasy', ['Кувейт', 'Kuwait'], 'murattal', true),
  r('sudais', 'Abdurrahmaan_As-Sudais_64kbps', 'Абдуррахман ас-Судейс', 'Abdurrahman As-Sudais', MK, 'murattal', true),
  r('shuraim', 'Saood_ash-Shuraym_64kbps', 'Сауд аш-Шурейм', 'Saud Ash-Shuraim', MK, 'murattal', true),
  r('maher', 'Maher_AlMuaiqly_64kbps', 'Махер аль-Муайкли', 'Maher Al-Muaiqly', MK, 'murattal', true),
  r('dossary', 'Yasser_Ad-Dussary_128kbps', 'Ясир ад-Даусари', 'Yasser Al-Dosari', MK, 'murattal', true),
  r('husary', 'Husary_64kbps', 'Махмуд Халиль аль-Хусари', 'Mahmoud Khalil Al-Husary', EG, 'murattal', true),
  r('husary_mu', 'Husary_Muallim_128kbps', 'Аль-Хусари: обучающее чтение', 'Al-Husary: teaching recitation', EG, 'teacher', true),
  r('basit', 'Abdul_Basit_Murattal_64kbps', 'Абдульбасит Абдуссамад', 'Abdul Basit Abdus Samad', EG, 'murattal', true),
  r('basit_mj', 'Abdul_Basit_Mujawwad_128kbps', 'Абдульбасит Абдуссамад (муджаввад)', 'Abdul Basit (mujawwad)', EG, 'mujawwad', true),
  r('minshawi', 'Minshawy_Murattal_128kbps', 'Мухаммад Сиддик аль-Миншави', 'Muhammad Siddiq Al-Minshawi', EG, 'murattal', true),
  r('minshawi_mj', 'Minshawy_Mujawwad_64kbps', 'Аль-Миншави (муджаввад)', 'Al-Minshawi (mujawwad)', EG, 'mujawwad'),
  r('ghamdi', 'Ghamadi_40kbps', 'Саад аль-Гамиди', 'Saad Al-Ghamdi', SA, 'murattal', true),
  r('ajamy', 'Ahmed_ibn_Ali_al-Ajamy_64kbps_QuranExplorer.Com', 'Ахмад аль-Аджми', 'Ahmad Al-Ajmi', SA, 'murattal', true),
  r('qatami', 'Nasser_Alqatami_128kbps', 'Насер аль-Катами', 'Nasser Al-Qatami', SA, 'murattal', true),
  r('shatri', 'Abu_Bakr_Ash-Shaatree_64kbps', 'Абу Бакр аш-Шатри', 'Abu Bakr Ash-Shatri', SA, 'murattal', true),
  r('husary_mj', 'Husary_Mujawwad_64kbps', 'Аль-Хусари (муджаввад)', 'Al-Husary (mujawwad)', EG, 'mujawwad'),
  r('hudhaify', 'Hudhaify_64kbps', 'Али аль-Хузайфи', 'Ali Al-Hudhaify', MD),
  r('budair', 'Salah_Al_Budair_128kbps', 'Салах аль-Будайр', 'Salah Al-Budair', MD),
  r('qasim', 'Muhsin_Al_Qasim_192kbps', 'Мухсин аль-Касим', 'Muhsin Al-Qasim', MD),
  r('ayyoub', 'Muhammad_Ayyoub_64kbps', 'Мухаммад Айюб', 'Muhammad Ayyub', MD),
  r('akhdar', 'Ibrahim_Akhdar_32kbps', 'Ибрахим аль-Ахдар', 'Ibrahim Al-Akhdar', MD),
  r('juhany', 'Abdullaah_3awwaad_Al-Juhaynee_128kbps', 'Абдуллах аль-Джухани', 'Abdullah Al-Juhany', MK),
  r('jaber', 'Ali_Jaber_64kbps', 'Али Джабер', 'Ali Jaber', MK),
  r('basfar', 'Abdullah_Basfar_64kbps', 'Абдуллах Басфар', 'Abdullah Basfar', SA),
  r('matroud', 'Abdullah_Matroud_128kbps', 'Абдуллах аль-Матруд', 'Abdullah Al-Matroud', SA),
  r('qahtani', 'Khaalid_Abdullaah_al-Qahtaanee_192kbps', 'Халид аль-Кахтани', 'Khalid Al-Qahtani', SA),
  r('abbad', 'Fares_Abbad_64kbps', 'Фарес Аббад', 'Fares Abbad', SA),
  r('rifai', 'Hani_Rifai_64kbps', 'Хани ар-Рифаи', 'Hani Ar-Rifai', SA),
  r('alaqimy', 'Akram_AlAlaqimy_128kbps', 'Акрам аль-Алаками', 'Akram Al-Alaqimy', SA),
  r('bukhatir', 'Salaah_AbdulRahman_Bukhatir_128kbps', 'Салах Бухатир', 'Salah Bukhatir', ['ОАЭ', 'UAE']),
  r('tunaiji', 'khalefa_al_tunaiji_64kbps', 'Халифа ат-Тунайджи', 'Khalifa Al-Tunaiji', ['ОАЭ', 'UAE']),
  r('tablawi', 'Mohammad_al_Tablaway_64kbps', 'Мухаммад ат-Таблави', 'Muhammad At-Tablawi', EG, 'mujawwad'),
  r('mustafa', 'Mustafa_Ismail_48kbps', 'Мустафа Исмаил', 'Mustafa Ismail', EG, 'mujawwad'),
  r('banna', 'mahmoud_ali_al_banna_32kbps', 'Махмуд Али аль-Банна', 'Mahmoud Ali Al-Banna', EG, 'mujawwad'),
  r('jibreel', 'Muhammad_Jibreel_64kbps', 'Мухаммад Джибриль', 'Muhammad Jibreel', EG),
  r('neana', 'Ahmed_Neana_128kbps', 'Ахмад Наина', 'Ahmed Neana', EG),
  r('suesy', 'Ali_Hajjaj_AlSuesy_128kbps', 'Али Хаджадж ас-Суэйси', 'Ali Hajjaj As-Suesy', EG),
  r('abdulkareem', 'Muhammad_AbdulKareem_128kbps', 'Мухаммад Абдулькарим', 'Muhammad AbdulKareem', ['Судан', 'Sudan']),
  r('sahl', 'Sahl_Yassin_128kbps', 'Сахль Ясин', 'Sahl Yassin', SA),
  r('salamah', 'Yaser_Salamah_128kbps', 'Ясир Саляма', 'Yaser Salamah', ['Палестина', 'Palestine']),
  r('sowaid', 'Ayman_Sowaid_64kbps', 'Айман Сувейд', 'Ayman Suwayd', ['Сирия', 'Syria'], 'teacher'),
  r('alili', 'aziz_alili_128kbps', 'Азиз Алили', 'Aziz Alili', ['Македония', 'North Macedonia']),
  r('mansoori', 'Karim_Mansoori_40kbps', 'Карим Мансури', 'Karim Mansoori', ['Иран', 'Iran']),
  r('parhizgar', 'Parhizgar_48kbps', 'Шахрияр Пархизгар', 'Shahriar Parhizgar', ['Иран', 'Iran']),
  r('w_dosary', 'warsh/warsh_ibrahim_aldosary_128kbps', 'Ибрахим ад-Дусари (варш)', 'Ibrahim Al-Dosary (Warsh)', SA, 'murattal', false, 'warsh'),
  r('w_jazaery', 'warsh/warsh_yassin_al_jazaery_64kbps', 'Ясин аль-Джазаири (варш)', 'Yassin Al-Jazaery (Warsh)', ['Алжир', 'Algeria'], 'murattal', false, 'warsh'),
  r('w_basit', 'warsh/warsh_Abdul_Basit_128kbps', 'Абдульбасит Абдуссамад (варш)', 'Abdul Basit (Warsh)', EG, 'murattal', false, 'warsh'),
  r('en_walk', 'English/Sahih_Intnl_Ibrahim_Walk_192kbps', 'Перевод на английский (Ибрахим Уок)', 'English translation (Ibrahim Walk)', ['Sahih International', 'Sahih International'], 'translation'),
  r('ar_en', 'MultiLanguage/Basfar_Walk_192kbps', 'Арабский + английский перевод (Басфар, Уок)', 'Arabic + English (Basfar, Walk)', ['Sahih International', 'Sahih International'], 'translation'),
];

export const DEF_RECITER = 'alafasy';
export const reciterById = (id?: string) => RECITERS.find((x) => x.id === id) ?? RECITERS[0];
export const reciterName = (x: Reciter) => (isEn ? x.en : x.ru);
export const reciterPlace = (x: Reciter) => (isEn ? x.ce : x.c);
export const styleLabel = (st: RStyle) =>
  st === 'mujawwad' ? _t("муджаввад") : st === 'teacher' ? _t("для заучивания") : st === 'translation' ? _t("перевод") : _t("мураттал");
export const initials = (x: Reciter) => {
  const w = reciterName(x).replace(/\(.*\)|:.*/g, '').split(/[\s-]+/).filter((s) => s && /^[A-ZА-ЯЁ]/.test(s));
  return ((w[0]?.[0] ?? '') + (w[w.length - 1]?.[0] ?? '')).toUpperCase();
};

const pad = (n: number) => String(n).padStart(3, '0');
export const ayahUrl = (rc: Reciter, s: number, a: number) => `https://everyayah.com/data/${rc.f}/${pad(s)}${pad(a)}.mp3`;
export const surahUrl = (rc: Reciter, s: number) => `${rc.f}${pad(s)}.mp3`;
export const isWhole = (rc: Reciter) => rc.src === 'mq';
export const hasSurah = (rc: Reciter, s: number) => !rc.list || rc.list.includes(s);
const basmalaFirst = (rc: Reciter, s: number) => s !== 1 && s !== 9 && rc.st !== 'translation';

// ───── MP3Quran: 240+ reciters, whole surahs (mp3quran.net/api/v3) ─────
const MQ_KEY = 'lm.mq.' + (isEn ? 'en' : 'ru');
interface MqMoshaf { id: number; name: string; server: string; surah_list: string; surah_total: number }
interface MqReciter { id: number; name: string; moshaf: MqMoshaf[] }
function mqParse(rs: MqReciter[]): Reciter[] {
  const out: Reciter[] = [];
  for (const x of rs) {
    for (const m of x.moshaf) {
      if (!/^https:\/\//.test(m.server)) continue;
      const kind = m.name.replace(/^(Версия|Version)\s*:\s*/i, '');
      const st: RStyle = /нараспев|mujawwad|Mojawwad/i.test(kind) ? 'mujawwad' : /обучени|teach|Mo'?lim/i.test(kind) ? 'teacher' : 'murattal';
      const rw = /Хафс|Hafs/i.test(kind) ? 'hafs' : /Варш|Warsh/i.test(kind) ? 'warsh' : 'other';
      const riw = kind.split(' - ')[0].trim();
      const list = m.surah_total >= 114 ? undefined : m.surah_list.split(',').map(Number).filter(Boolean);
      const many = x.moshaf.length > 1;
      const name = x.name.trim() + (many && st !== 'murattal' ? ` (${styleLabel(st)})` : many && rw !== 'hafs' ? ` (${riw})` : '');
      out.push({ id: 'mq' + m.id, f: m.server.endsWith('/') ? m.server : m.server + '/', src: 'mq', list, ru: name, en: name, c: riw, ce: riw, st, rw });
    }
  }
  return out.sort((a, b) => a.ru.localeCompare(b.ru));
}
let mqMem: Promise<Reciter[]> | null = null;
/** The MP3Quran list, kept on the phone for a day. */
export function loadMq(): Promise<Reciter[]> {
  if (mqMem) return mqMem;
  let cached: { at: number; list: Reciter[] } | null = null;
  try { cached = JSON.parse(localStorage.getItem(MQ_KEY) || 'null'); } catch { /* storage blocked */ }
  if (cached && Date.now() - cached.at < 86400000 && cached.list?.length) return (mqMem = Promise.resolve(cached.list));
  mqMem = fetch(`https://mp3quran.net/api/v3/reciters?language=${isEn ? 'eng' : 'ru'}`)
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((j: { reciters: MqReciter[] }) => {
      const list = mqParse(j.reciters ?? []);
      try { localStorage.setItem(MQ_KEY, JSON.stringify({ at: Date.now(), list })); } catch { /* full */ }
      return list;
    })
    .catch((e) => { mqMem = null; if (cached?.list?.length) return cached.list; throw e; });
  return mqMem;
}

// ───── Offline: surahs saved on the phone (Cache Storage, kept by sw.js) ─────
export const AUDIO_CACHE = 'lm-quran-audio';
const DL_KEY = 'lm.qdl';
export interface DlItem { r: string; rc: Reciter; s: number; bytes: number; at: number }
const dlKey = (r: string, s: number) => `${r}:${s}`;
export function dlList(): Record<string, DlItem> {
  try { return JSON.parse(localStorage.getItem(DL_KEY) || '{}'); } catch { return {}; }
}
const dlSave = (m: Record<string, DlItem>) => { try { localStorage.setItem(DL_KEY, JSON.stringify(m)); } catch { /* full */ } };
export const isDl = (rc: Reciter, s: number) => !!dlList()[dlKey(rc.id, s)];
export const canDl = () => typeof caches !== 'undefined';
/** Every file a surah needs with this reciter. */
export function surahFiles(rc: Reciter, s: number): string[] {
  if (isWhole(rc)) return [surahUrl(rc, s)];
  const fs = Array.from({ length: surahAyahs(s) }, (_, i) => ayahUrl(rc, s, i + 1));
  return basmalaFirst(rc, s) ? [ayahUrl(rc, 1, 1), ...fs] : fs;
}
const busy = new Map<string, { stop: boolean }>();
export const dlBusy = (rc: Reciter, s: number) => busy.has(dlKey(rc.id, s));
/** Saves a surah on the phone; onProg gets 0..1. Resolves to false when cancelled or failed. */
export async function download(rc: Reciter, s: number, onProg: (p: number) => void): Promise<boolean> {
  const k = dlKey(rc.id, s);
  if (busy.has(k) || !canDl()) return false;
  const tok = { stop: false };
  busy.set(k, tok);
  try { await (navigator.storage as any)?.persist?.(); } catch { /* not offered */ }
  try {
    const c = await caches.open(AUDIO_CACHE);
    const files = surahFiles(rc, s);
    let done = 0, bytes = 0, i = 0;
    const one = async () => {
      while (i < files.length && !tok.stop) {
        const u = files[i++];
        let hit = await c.match(u);
        if (!hit) {
          const res = await fetch(u, { mode: 'cors' });
          if (!res.ok) throw new Error(String(res.status));
          await c.put(u, res.clone());
          hit = res;
        }
        bytes += Number(hit.headers.get('content-length')) || (await hit.clone().blob()).size;
        done += 1;
        onProg(done / files.length);
      }
    };
    await Promise.all(Array.from({ length: isWhole(rc) ? 1 : 4 }, one));
    if (tok.stop) return false;
    const m = dlList();
    m[k] = { r: rc.id, rc, s, bytes, at: Date.now() };
    dlSave(m);
    return true;
  } catch {
    return false;
  } finally {
    busy.delete(k);
  }
}
export const cancelDl = (rc: Reciter, s: number) => { const t = busy.get(dlKey(rc.id, s)); if (t) t.stop = true; };
/** Removes a saved surah; the shared basmala stays while another surah of the reciter needs it. */
export async function removeDl(it: Pick<DlItem, 'r' | 's' | 'rc'>) {
  const rc = it.rc;
  const m = dlList();
  delete m[dlKey(it.r, it.s)];
  dlSave(m);
  if (!canDl()) return;
  const c = await caches.open(AUDIO_CACHE);
  const others = Object.values(m).filter((x) => x.r === it.r);
  const keep = new Set(others.flatMap((x) => surahFiles(rc, x.s)));
  await Promise.all(surahFiles(rc, it.s).filter((u) => !keep.has(u)).map((u) => c.delete(u)));
}
/** The saved copy of a file as a blob: URL, or null. */
async function savedSrc(u: string): Promise<string | null> {
  if (!canDl()) return null;
  try {
    const hit = await caches.match(u, { cacheName: AUDIO_CACHE });
    return hit ? URL.createObjectURL(await hit.blob()) : null;
  } catch { return null; }
}
/** A tiny silent sound: playing it inside the tap keeps the sound allowed while the saved file is read. */
let SILENT = '';
function silent() {
  if (SILENT) return SILENT;
  const n = 800, b = new Uint8Array(44 + n), dv = new DataView(b.buffer);
  const w = (o: number, t: string) => [...t].forEach((ch, i) => dv.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true);
  b.fill(128, 44);
  let bin = ''; b.forEach((x) => { bin += String.fromCharCode(x); });
  return (SILENT = 'data:audio/wav;base64,' + btoa(bin));
}

export interface Repeat {
  from: number;
  to: number;
  /** Times each ayah is played. */
  each: number;
  /** Times the whole passage is played; 0 = endless. */
  loops: number;
  /** Silence after each ayah, as long as the ayah, to repeat after the reciter. */
  gap: boolean;
  /** Count the passage toward the «learn surahs» goal when it ends. */
  goal: boolean;
}

export type Sleep = 0 | 15 | 30 | 60 | 'end';

export interface PlayerView {
  surah: number;
  /** Whole-surah reciters: how far into the file, 0..1, and its length in seconds. */
  pos: number;
  dur: number;
  /** 0 = the basmala before the surah. */
  ayah: number;
  playing: boolean;
  loading: boolean;
  error: boolean;
  repeat: Repeat | null;
  sleep: Sleep;
}

interface Opts {
  reciter: Reciter;
  rate: number;
  names: (n: number) => string;
  /** Fires when a repeated passage has played to the end. */
  onPassage?: (s: number, rp: Repeat) => void;
}

/** One shared audio element for the Quran screen. */
let EL: HTMLAudioElement | null = null;
const el = () => (EL ??= Object.assign(new Audio(), { preload: 'auto' }));
let PRE: HTMLAudioElement | null = null;
let blobUrl = '';

export function useQuranPlayer(o: Opts) {
  const [v, setV] = useState<PlayerView>({ surah: 0, ayah: 0, pos: 0, dur: 0, playing: false, loading: false, error: false, repeat: null, sleep: 0 });
  useEffect(() => { if (!v.playing) return; soundHush('quran', true); return () => soundHush('quran', false); }, [v.playing]);
  const st = useRef(v);
  const opts = useRef(o);
  opts.current = o;
  const cnt = useRef({ each: 0, loops: 0, errs: 0 });
  const gapT = useRef<number>();
  const sleepT = useRef<number>();
  const loadN = useRef(0);
  const loadedRc = useRef('');
  const set = (p: Partial<PlayerView>) => { st.current = { ...st.current, ...p }; setV(st.current); };

  const load = useCallback((s: number, a: number, autoplay = true) => {
    const rc = opts.current.reciter;
    loadedRc.current = rc.id;
    const whole = isWhole(rc);
    const a2 = whole ? 1 : a === 0 && !basmalaFirst(rc, s) ? 1 : a;
    const e = el();
    window.clearTimeout(gapT.current);
    const url = whole ? surahUrl(rc, s) : a2 === 0 ? ayahUrl(rc, 1, 1) : ayahUrl(rc, s, a2);
    const n = ++loadN.current;
    set({ surah: s, ayah: a2, pos: 0, dur: 0, loading: true, error: false });
    const start = (src: string) => {
      if (n !== loadN.current) return;
      if (blobUrl && blobUrl !== src) { URL.revokeObjectURL(blobUrl); blobUrl = ''; }
      if (src.startsWith('blob:')) blobUrl = src;
      e.src = src;
      e.playbackRate = opts.current.rate;
      if (autoplay) e.play().then(() => set({ playing: true }), () => set({ playing: false, loading: false }));
    };
    if (isDl(rc, s)) {
      // Saved on the phone: keep the sound unlocked inside the tap, then switch to the saved file.
      if (autoplay) { e.src = silent(); void e.play().catch(() => {}); }
      void savedSrc(url).then((b) => start(b ?? url));
    } else start(url);
    // Warm up the next file so the gap between ayahs stays short.
    const nx = a2 + 1;
    if (!whole && nx <= surahAyahs(s) && !isDl(rc, s)) { PRE ??= new Audio(); PRE.preload = 'auto'; PRE.src = ayahUrl(rc, s, nx); }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: a2 === 0 || whole ? opts.current.names(s) : `${opts.current.names(s)} · ${a2}`,
          artist: reciterName(rc),
          album: _t("Коран"),
          artwork: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
        });
      } catch { /* old browser */ }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stop = useCallback(() => {
    window.clearTimeout(gapT.current);
    window.clearTimeout(sleepT.current);
    el().pause();
    set({ playing: false, loading: false, sleep: 0 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** The next surah this reciter has, or 0. */
  const nextSurah = (s: number, d = 1) => {
    const rc = opts.current.reciter;
    for (let x = s + d; x >= 1 && x <= 114; x += d) if (hasSurah(rc, x)) return x;
    return 0;
  };

  const next = useCallback((manual = false) => {
    const c = st.current;
    if (isWhole(opts.current.reciter)) {
      if (!manual && c.sleep === 'end') return stop();
      const ns = nextSurah(c.surah);
      return ns ? load(ns, 0) : stop();
    }
    const rp = c.repeat;
    const total = surahAyahs(c.surah);
    if (!manual && rp && c.ayah >= rp.from) {
      cnt.current.each += 1;
      if (cnt.current.each < rp.each) return load(c.surah, c.ayah);
    }
    cnt.current.each = 0;
    let a = c.ayah + 1;
    if (rp && a > rp.to) {
      cnt.current.loops += 1;
      if (rp.loops === 0 || cnt.current.loops < rp.loops) return load(c.surah, rp.from);
      cnt.current.loops = 0;
      el().pause();
      set({ playing: false, ayah: rp.to });
      opts.current.onPassage?.(c.surah, rp);
      return;
    }
    if (a > total) {
      if (c.sleep === 'end' || c.surah >= 114) return stop();
      return load(c.surah + 1, 0);
    }
    if (a < 1) a = 1;
    load(c.surah, a);
  }, [load, stop]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const e = el();
    const onEnd = () => {
      if (e.src === SILENT) return;
      const c = st.current;
      if (c.repeat?.gap && c.ayah > 0 && Number.isFinite(e.duration)) {
        gapT.current = window.setTimeout(() => next(), (e.duration * 1000) / (opts.current.rate || 1));
      } else next();
    };
    const onPlay = () => set({ playing: true });
    const onPause = () => { if (!e.ended && e.src !== SILENT) set({ playing: false }); };
    const onOk = () => { if (e.src === SILENT) return; cnt.current.errs = 0; set({ loading: false }); };
    let lastT = 0;
    const onTime = () => {
      if (!isWhole(opts.current.reciter) || !Number.isFinite(e.duration) || !e.duration) return;
      const now = Date.now();
      if (now - lastT < 900) return;
      lastT = now;
      set({ pos: e.currentTime / e.duration, dur: e.duration });
    };
    const onErr = () => {
      if (!st.current.surah || e.src === SILENT) return;
      cnt.current.errs += 1;
      if (cnt.current.errs >= 3 || isWhole(opts.current.reciter)) { el().pause(); set({ playing: false, loading: false, error: true }); return; }
      window.setTimeout(() => next(true), 800);
    };
    e.addEventListener('ended', onEnd);
    e.addEventListener('play', onPlay);
    e.addEventListener('pause', onPause);
    e.addEventListener('playing', onOk);
    e.addEventListener('timeupdate', onTime);
    e.addEventListener('error', onErr);
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      try {
        ms.setActionHandler('play', () => { void e.play(); });
        ms.setActionHandler('pause', () => e.pause());
        ms.setActionHandler('nexttrack', () => next(true));
        ms.setActionHandler('previoustrack', () => prevRef.current());
      } catch { /* unsupported action */ }
    }
    return () => {
      e.removeEventListener('ended', onEnd);
      e.removeEventListener('play', onPlay);
      e.removeEventListener('pause', onPause);
      e.removeEventListener('playing', onOk);
      e.removeEventListener('timeupdate', onTime);
      e.removeEventListener('error', onErr);
    };
  }, [next, load]);

  // Leaving the Quran screen stops the sound.
  useEffect(() => () => { window.clearTimeout(gapT.current); window.clearTimeout(sleepT.current); el().pause(); el().removeAttribute('src'); }, []);

  useEffect(() => { el().playbackRate = o.rate; }, [o.rate]);

  // A new reciter picks up from the same place (whole-surah reciters from the start of the surah).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const c = st.current;
    if (!c.surah || loadedRc.current === o.reciter.id) return;
    if (isWhole(o.reciter)) set({ repeat: null });
    if (hasSurah(o.reciter, c.surah)) load(c.surah, isWhole(o.reciter) ? 0 : c.ayah, c.playing);
    else { el().pause(); el().removeAttribute('src'); set({ playing: false, surah: 0, ayah: 0, repeat: null }); }
  }, [o.reciter.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const prev = () => {
    const c = st.current;
    const e = el();
    cnt.current.each = 0;
    if (isWhole(opts.current.reciter)) {
      // Like a music player: back to the start, or to the surah before when already near the start.
      if (e.currentTime > 5) { e.currentTime = 0; return; }
      const ps = nextSurah(c.surah, -1);
      return load(ps || c.surah, 0);
    }
    load(c.surah, Math.max(1, c.ayah - 1));
  };
  const prevRef = useRef(prev);
  prevRef.current = prev;

  return {
    v,
    /** Start a surah (from the basmala) or a given ayah. */
    play: (s: number, a = 0, rc?: Reciter) => { if (rc) opts.current = { ...opts.current, reciter: rc }; cnt.current = { each: 0, loops: 0, errs: 0 }; set({ repeat: st.current.surah === s ? st.current.repeat : null }); load(s, a); },
    toggle: () => {
      const e = el();
      if (!st.current.surah) return;
      if (st.current.error) { cnt.current.errs = 0; return load(st.current.surah, st.current.ayah); }
      // Paused in the silence after an ayah (repeat-after-the-reciter).
      if (e.ended && st.current.playing) { window.clearTimeout(gapT.current); set({ playing: false }); return; }
      if (e.paused) { if (e.ended || !e.src) load(st.current.surah, st.current.ayah); else void e.play(); } else { window.clearTimeout(gapT.current); e.pause(); }
    },
    next: () => next(true),
    prev,
    /** Whole-surah reciters: jump to a point, 0..1. */
    seek: (p: number) => { const e = el(); if (Number.isFinite(e.duration)) { e.currentTime = p * e.duration; set({ pos: p }); } },
    close: () => { stop(); el().removeAttribute('src'); set({ surah: 0, ayah: 0, repeat: null }); },
    setRepeat: (rp: Repeat | null) => {
      cnt.current = { each: 0, loops: 0, errs: 0 };
      set({ repeat: rp });
      if (rp) load(st.current.surah, rp.from);
    },
    setSleep: (s: Sleep) => {
      window.clearTimeout(sleepT.current);
      set({ sleep: s });
      if (typeof s === 'number' && s > 0) sleepT.current = window.setTimeout(() => { el().pause(); set({ sleep: 0 }); }, s * 60000);
    },
  };
}

/** Ten seconds of a reciter, to hear the voice before choosing. */
let PREVIEW: HTMLAudioElement | null = null;
let previewT: number | undefined;
export function previewReciter(rc: Reciter | null, onEnd: () => void) {
  window.clearTimeout(previewT);
  PREVIEW?.pause();
  if (!rc) return;
  el().pause();
  PREVIEW ??= new Audio();
  PREVIEW.src = isWhole(rc) ? surahUrl(rc, rc.list?.[0] ?? 1) : rc.st === 'translation' ? ayahUrl(rc, 1, 2) : ayahUrl(rc, 1, 1);
  PREVIEW.onended = onEnd;
  PREVIEW.onerror = onEnd;
  void PREVIEW.play().catch(onEnd);
  previewT = window.setTimeout(() => { PREVIEW?.pause(); onEnd(); }, 10000);
}
