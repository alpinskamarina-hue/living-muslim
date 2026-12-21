// Сафир · a reel in scenes and «как в жизни» (14.12.2026, the mockup /mnt/project-files/safir-scenes).
// A reel of 12 s and more is shot scene by scene (a frame of the storyboard = a scene of 4–8 s): a bad scene is
// shot again alone, not the whole reel. The AI only films the mood; the real things are ours and are laid on top
// after the shooting: the logo in a corner, an end card, the names of things («Коран · сура Аль-Мульк») and the
// real screens of the app in a phone frame (a scene with a screen is not filmed at all).
// A copy of api/_safir_scenes.js for the client (tests/unit-safir-scenes.mjs checks that both give the same answers).
/* eslint-disable @typescript-eslint/no-explicit-any */

export const SITE = 'https://living-muslim.app';
export interface SfBrand { logo: 'tr' | 'tl' | 'off'; end: boolean; end_t: string }
export interface SfLabel { k: string; t: string }
export interface SfModel { n?: string; s: number; durs?: number[]; min?: number; max?: number }
export interface SfScene { n: number; dur: number; screen: string; ai: boolean; t?: string; d?: string; prompt?: string; move?: string; label?: SfLabel | null; img?: string; video?: string; prev?: string; st?: string; err?: string; cut?: number[]; off?: boolean; len?: number; ver?: number; from?: string; ask?: string }
/** Real screenshots of the app (public/safir-screens/<id>.png, 1080×2340 or alike), shown in a phone frame. */
export const SCREENS: { id: string; n: string; when: string; u?: string }[] = [
  { id: 'today', n: 'Сегодня', when: 'the main screen: prayer times of the day, habits, the next prayer' },
  { id: 'prayer', n: 'Время намаза', when: 'prayer times, the adhan, the next prayer' },
  { id: 'quran', n: 'Коран с переводом', when: 'reading or listening to the Quran with translation' },
  { id: 'azkar', n: 'Азкары', when: 'morning and evening adhkar, dhikr' },
  { id: 'halal', n: 'Сканер халяль', when: 'checking food in a shop by its barcode' },
  { id: 'zakat', n: 'Закят', when: 'counting zakat' },
  { id: 'qibla', n: 'Кибла', when: 'the direction of the qibla, mosques nearby' },
  { id: 'services', n: 'Сервисы', when: 'everything the app has, the list of services' },
];
const BASE = SCREENS.map((s) => ({ ...s }));
export const SCREEN_IDS = SCREENS.map((s) => s.id);
/** The library «📱 Экраны» (15.12.2026, safir_cfg.st.shots) joins the built-in screens, as api/_safir_scenes.js loadShots. */
export function loadShots(st: { shots?: { id: string; n: string; svc?: string; w?: string; u: string }[]; shots_hide?: string[] } | null | undefined) {
  const own = (st?.shots || []).filter((x) => x?.id && x.u);
  const hide = new Set(st?.shots_hide || []);
  const list = [...own.map((x) => ({ id: x.id, n: x.n, when: x.w || x.n, u: x.u })), ...BASE.filter((b) => !hide.has(b.id) && !own.some((x) => x.id === b.id))];
  SCREENS.splice(0, SCREENS.length, ...list);
  SCREEN_IDS.splice(0, SCREEN_IDS.length, ...list.map((s) => s.id));
}
export const screenOf = (id: any) => SCREENS.find((s) => s.id === id) || null;
export const screenUrl = (id: string) => screenOf(id)?.u || `${SITE}/safir-screens/${id}.png`;
export const screensText = () => SCREENS.map((s) => `${s.id} = ${s.when}`).join('; ');

export const END_DUR = 2;
/** Room → «Бренд»: the logo in a corner (tr | tl | off), the end card of 2 s with its words. */
export function brandOf(cfg: any): SfBrand {
  const b = cfg?.brand || {};
  return {
    logo: ['tr', 'tl', 'off'].includes(b.logo) ? b.logo : 'tr',
    end: b.end !== false,
    end_t: String(b.end_t ?? 'Бесплатно').replace(/\s+/g, ' ').trim().slice(0, 30),
  };
}
export const brandOn = (b: SfBrand | null) => Boolean(b && (b.logo !== 'off' || b.end));

/** «КОРАН · Сура Аль-Мульк» or {k, t} → {k, t}; the small word is capitals, at most 24 + 40 characters. */
export function labelOf(v: any): SfLabel | null {
  if (!v) return null;
  let k = '';
  let t = '';
  if (typeof v === 'object') { k = String(v.k || ''); t = String(v.t || ''); } else {
    const s = String(v).replace(/[{}\\]/g, '').trim();
    if (!s || /^(none|нет|-)$/i.test(s)) return null;
    const i = s.indexOf('·');
    if (i > 0) { k = s.slice(0, i); t = s.slice(i + 1); } else t = s;
  }
  k = k.replace(/[{}\\]/g, '').trim().toUpperCase().slice(0, 24);
  t = t.replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!t && k) { t = k.charAt(0) + k.slice(1).toLowerCase(); k = ''; }
  return t ? { k, t } : null;
}

/** Durations of the scenes: the reel split over the frames, each as the model can shoot it (Veo 4/6/8, Seedance 4–30). */
export function sceneDurs(m: SfModel | undefined, n: number, dur: number): number[] {
  if (!n) return [];
  const base = Math.max(1, Number(dur) || 8) / n;
  const ds = m?.durs;
  if (ds) return Array.from({ length: n }, () => ds.reduce((a, b) => (Math.abs(b - base) < Math.abs(a - base) ? b : a), ds[0]));
  return Array.from({ length: n }, () => Math.min(m?.max || 30, Math.max(m?.min || 4, Math.round(base))));
}
/** A reel is shot in scenes: 12 s and more by default, or as the owner chose; at least 2 frames. */
export const sceneOn = (d: any): boolean => d?.kind === 'reel' && (d.script?.frames || []).length >= 2 && (d.script?.scenes_on ?? Number(d.dur) >= 12) !== false;
/** The scenes with their durations and defaults; a scene with a screen is ours (no AI, no money). */
export function scenesOf(d: any, m: SfModel | undefined): SfScene[] {
  const fr = Array.isArray(d?.script?.frames) ? d.script.frames : [];
  const ds = sceneDurs(m, fr.length, d?.dur);
  return fr.map((f: any, i: number) => ({ ...f, n: i, dur: Number(f.dur) > 0 ? Number(f.dur) : ds[i], screen: screenOf(f.screen) ? f.screen : '', ai: !screenOf(f.screen) }));
}
/** Seconds that are filmed (paid) in a scene reel. */
export const sceneSecs = (d: any, m: SfModel | undefined, only?: number[]) => scenesOf(d, m).filter((s) => s.ai && !s.off && (only == null || only.includes(s.n))).reduce((a, s) => a + s.dur, 0);
/** The length a scene keeps after its cut [from the start, from the end]. */
export function keptOf(s: any) {
  const c = Array.isArray(s?.cut) ? s.cut : [0, 0];
  const a = Math.max(0, Number(c[0]) || 0);
  const b = Math.max(0, Number(c[1]) || 0);
  const len = Math.max(0.5, (Number(s?.len) || Number(s?.dur) || 0) - a - b);
  return { a, b, len: +len.toFixed(2) };
}
/** The windows of the scenes in the assembled reel: [{n, a, b}]. */
export function marksOf(scenes: any[]) {
  let t = 0;
  const out: { n: number; a: number; b: number }[] = [];
  for (const s of scenes) {
    if (s.off || (s.ai && !s.video)) continue;
    const { len } = keptOf(s);
    out.push({ n: s.n, a: +t.toFixed(2), b: +(t + len).toFixed(2) });
    t += len;
  }
  return out;
}
/** The names of things on screen [{a, b, k, t}]: by the windows of the scenes, or the frames spread over a one-shot reel. */
export function labelsOf(d: any, dur: number) {
  const fr = Array.isArray(d?.script?.frames) ? d.script.frames : [];
  const marks = Array.isArray(d?.media?.marks) && d.media.marks.length ? d.media.marks : fr.map((_f: any, i: number) => ({ n: i, a: (dur / fr.length) * i, b: (dur / fr.length) * (i + 1) }));
  return marks.map((w: { n: number; a: number; b: number }) => {
    const l = labelOf(fr[w.n]?.label);
    if (!l) return null;
    const a = Math.min(dur, w.a + 0.4);
    const b = Math.min(dur, Math.max(a + 1.2, w.b - 0.2));
    return b > a ? { a: +a.toFixed(2), b: +b.toFixed(2), ...l } : null;
  }).filter(Boolean).slice(0, 8) as { a: number; b: number; k: string; t: string }[];
}

// Words that mean a thing a viewer must recognise, or the app on a phone: the check before «Снимать».
const NAMED: [RegExp, string][] = [
  [/коран|мусхаф|сур[аыу]\b/i, 'Коран'], [/азкар|зикр|тасбих|чётк/i, 'азкары'], [/халял|халяль|штрихкод|упаковк/i, 'сканер халяль'],
  [/закят/i, 'закят'], [/мечет|минарет|харам|кааб/i, 'мечеть'], [/намаз|коврик|саджад/i, 'намаз'], [/кибл/i, 'кибла'],
];
const PHONE = /телефон|смартфон|экран|приложени/i;
/** [{ok, t}] — what Сафир checks before the paid shooting (it does not block, it tells what to add). */
export function checkOf(d: any, cfg: any, m: SfModel | undefined): { ok: boolean; t: string }[] {
  const b = brandOf(cfg);
  const out: { ok: boolean; t: string }[] = [];
  out.push(b.logo !== 'off' ? { ok: true, t: 'логотип в углу' } : { ok: false, t: 'логотип выключен (Комната → Бренд)' });
  out.push(b.end ? { ok: true, t: `концовка ${END_DUR} с: логотип, living-muslim.app${b.end_t ? `, «${b.end_t}»` : ''}` } : { ok: false, t: 'концовки с логотипом нет (Комната → Бренд)' });
  const sc = scenesOf(d, m);
  for (const s of sc) {
    if (s.off) continue;
    const txt = `${s.d || ''} ${s.t || ''}`;
    const named = NAMED.find(([re]) => re.test(txt));
    if (named && !labelOf(s.label)) out.push({ ok: false, t: `сцена ${s.n + 1}: ${named[1]} без подписи — добавь, чтобы было понятно, что это` });
    if (PHONE.test(txt) && !s.screen) out.push({ ok: false, t: `сцена ${s.n + 1}: экран телефона нарисует ИИ — лучше поставить настоящий экран приложения` });
  }
  const labelled = sc.filter((s) => labelOf(s.label)).length;
  if (labelled) out.push({ ok: true, t: `подписей у предметов: ${labelled}` });
  const screens = sc.filter((s) => s.screen && !s.off).length;
  if (screens) out.push({ ok: true, t: `настоящих экранов приложения: ${screens}` });
  return out;
}

/** The prompt of one scene for the video model (its first frame is the drawn frame of the storyboard). */
export function scenePrompt(d: any, s: any) {
  const style = String(d?.script?.video_prompt || '').slice(0, 500);
  return [
    `One shot of ${s.dur} seconds, vertical 9:16. ${s.move ? `Camera and motion: ${s.move}.` : 'Slow gentle camera movement, natural subtle motion.'}`,
    `What is seen: ${String(s.prompt || '').slice(0, 700)}`,
    style ? `The look of the whole reel: ${style}` : '',
    s.ask ? `The owner asks to change in this shot: ${String(s.ask).slice(0, 400)}` : '',
    'No text, no letters, no logos, no screens with interface: those are added later.',
  ].filter(Boolean).join('\n');
}
