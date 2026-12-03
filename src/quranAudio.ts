// Listening to the Quran: reciters and an ayah-by-ayah player (Nasim, 03.12).
// Audio is streamed from everyayah.com (one mp3 per ayah, recitations free for non-commercial use);
// we never copy it to our servers, and listening stays free for everyone.
import { useCallback, useEffect, useRef, useState } from 'react';
import { _t, isEn } from './i18n';
import { surahAyahs } from './goals';

export type RStyle = 'murattal' | 'mujawwad' | 'teacher' | 'translation';
export interface Reciter {
  id: string;
  /** everyayah.com/data/<f>/SSSAAA.mp3 */
  f: string;
  ru: string;
  en: string;
  c: string;
  ce: string;
  st: RStyle;
  rw: 'hafs' | 'warsh';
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

export function useQuranPlayer(o: Opts) {
  const [v, setV] = useState<PlayerView>({ surah: 0, ayah: 0, playing: false, loading: false, error: false, repeat: null, sleep: 0 });
  const st = useRef(v);
  const opts = useRef(o);
  opts.current = o;
  const cnt = useRef({ each: 0, loops: 0, errs: 0 });
  const gapT = useRef<number>();
  const sleepT = useRef<number>();
  const set = (p: Partial<PlayerView>) => { st.current = { ...st.current, ...p }; setV(st.current); };

  const hasBasmala = (s: number) => s !== 1 && s !== 9 && opts.current.reciter.st !== 'translation';

  const load = useCallback((s: number, a: number, autoplay = true) => {
    const rc = opts.current.reciter;
    const a2 = a === 0 && !hasBasmala(s) ? 1 : a;
    const e = el();
    window.clearTimeout(gapT.current);
    e.src = a2 === 0 ? ayahUrl(rc, 1, 1) : ayahUrl(rc, s, a2);
    e.playbackRate = opts.current.rate;
    set({ surah: s, ayah: a2, loading: true, error: false });
    if (autoplay) e.play().then(() => set({ playing: true }), () => set({ playing: false, loading: false }));
    // Warm up the next file so the gap between ayahs stays short.
    const nx = a2 + 1;
    if (nx <= surahAyahs(s)) { PRE ??= new Audio(); PRE.preload = 'auto'; PRE.src = ayahUrl(rc, s, nx); }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: a2 === 0 ? opts.current.names(s) : `${opts.current.names(s)} · ${a2}`,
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

  const next = useCallback((manual = false) => {
    const c = st.current;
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
  }, [load, stop]);

  useEffect(() => {
    const e = el();
    const onEnd = () => {
      const c = st.current;
      if (c.repeat?.gap && c.ayah > 0 && Number.isFinite(e.duration)) {
        gapT.current = window.setTimeout(() => next(), (e.duration * 1000) / (opts.current.rate || 1));
      } else next();
    };
    const onPlay = () => set({ playing: true });
    const onPause = () => { if (!e.ended) set({ playing: false }); };
    const onOk = () => { cnt.current.errs = 0; set({ loading: false }); };
    const onErr = () => {
      if (!st.current.surah) return;
      cnt.current.errs += 1;
      if (cnt.current.errs >= 3) { el().pause(); set({ playing: false, loading: false, error: true }); return; }
      window.setTimeout(() => next(true), 800);
    };
    e.addEventListener('ended', onEnd);
    e.addEventListener('play', onPlay);
    e.addEventListener('pause', onPause);
    e.addEventListener('playing', onOk);
    e.addEventListener('error', onErr);
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession;
      try {
        ms.setActionHandler('play', () => { void e.play(); });
        ms.setActionHandler('pause', () => e.pause());
        ms.setActionHandler('nexttrack', () => next(true));
        ms.setActionHandler('previoustrack', () => { const c = st.current; load(c.surah, Math.max(1, c.ayah - 1)); });
      } catch { /* unsupported action */ }
    }
    return () => {
      e.removeEventListener('ended', onEnd);
      e.removeEventListener('play', onPlay);
      e.removeEventListener('pause', onPause);
      e.removeEventListener('playing', onOk);
      e.removeEventListener('error', onErr);
    };
  }, [next, load]);

  // Leaving the Quran screen stops the sound.
  useEffect(() => () => { window.clearTimeout(gapT.current); window.clearTimeout(sleepT.current); el().pause(); el().removeAttribute('src'); }, []);

  useEffect(() => { el().playbackRate = o.rate; }, [o.rate]);

  // A new reciter picks up from the same ayah.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const c = st.current;
    if (c.surah) load(c.surah, c.ayah, c.playing);
  }, [o.reciter.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    v,
    /** Start a surah (from the basmala) or a given ayah. */
    play: (s: number, a = 0) => { cnt.current = { each: 0, loops: 0, errs: 0 }; set({ repeat: st.current.surah === s ? st.current.repeat : null }); load(s, a); },
    toggle: () => {
      const e = el();
      if (!st.current.surah) return;
      if (st.current.error) { cnt.current.errs = 0; return load(st.current.surah, st.current.ayah); }
      // Paused in the silence after an ayah (repeat-after-the-reciter).
      if (e.ended && st.current.playing) { window.clearTimeout(gapT.current); set({ playing: false }); return; }
      if (e.paused) { if (e.ended || !e.src) load(st.current.surah, st.current.ayah); else void e.play(); } else { window.clearTimeout(gapT.current); e.pause(); }
    },
    next: () => next(true),
    prev: () => { const c = st.current; cnt.current.each = 0; load(c.surah, Math.max(1, c.ayah - 1)); },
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
  PREVIEW.src = rc.st === 'translation' ? ayahUrl(rc, 1, 2) : ayahUrl(rc, 1, 1);
  PREVIEW.onended = onEnd;
  PREVIEW.onerror = onEnd;
  void PREVIEW.play().catch(onEnd);
  previewT = window.setTimeout(() => { PREVIEW?.pause(); onEnd(); }, 10000);
}
