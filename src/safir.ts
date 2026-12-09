// «Сафир · соцсети» (08.12.2026, mockup /mnt/project-files/safir approved): data of «Штаб» → Сафир
// (supabase/safir.sql) and his server actions (api/ask.js op 'safir' → api/_safir.js).
// Plan of the week → «Утвердить» (free) → script + storyboard (cents) → «Снимать» (paid video) → «Опубликовать».
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type SfPlat = 'ig' | 'yt' | 'tg';
export const SF_PLAT: Record<SfPlat, [string, string]> = { ig: ['Instagram', 'IG'], yt: ['YouTube Shorts', 'YT'], tg: ['Telegram', 'TG'] };
export const SF_PLATS = Object.keys(SF_PLAT) as SfPlat[];
/** The same keys and $ per second as api/_safir.js VIDEO. */
export const SF_VIDEO: Record<string, { n: string; s: number; durs?: number[]; min?: number; max?: number; note: string }> = {
  'google/veo-3.1-lite-generate-001': { n: 'Veo 3.1 Lite', s: 0.03, durs: [4, 6, 8], note: 'дёшево, до 8 секунд' },
  'bytedance/seedance-2.5-flash': { n: 'Seedance 2.5 Flash', s: 0.15, min: 4, max: 30, note: 'до 30 секунд одним куском' },
  'bytedance/seedance-2.5': { n: 'Seedance 2.5', s: 0.231, min: 4, max: 30, note: 'лучшее качество, до 30 секунд' },
};
export const SF_DEF_VIDEO = 'google/veo-3.1-lite-generate-001';
export function sfFitDur(model: string, dur: number): number {
  const m = SF_VIDEO[model] ?? SF_VIDEO[SF_DEF_VIDEO];
  const d = Math.round(Number(dur) || 8);
  if (m.durs) return m.durs.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
  return Math.max(m.min ?? 4, Math.min(m.max ?? 30, d));
}
export const sfEst = (model: string, dur: number) => +((SF_VIDEO[model] ?? SF_VIDEO[SF_DEF_VIDEO]).s * sfFitDur(model, dur)).toFixed(2);
export const SF_SRC: Record<string, string> = { khabar: 'Хабар', blog: 'блог', svc: 'сервис', ayah: 'аят', hadith: 'хадис', day: 'день' };

export type SfStatus = 'plan' | 'todo' | 'script' | 'shoot' | 'ready' | 'sched' | 'out' | 'skip' | 'fail';
export interface SfFrame { t: string; d: string; prompt: string; img: string; err?: string }
export interface SfSlide { d: string; prompt: string; img: string; err?: string }
export interface SfItem {
  id: number; created: string; week: string | null; at: string | null; kind: 'reel' | 'tg'; plats: SfPlat[];
  topic: string; idea: string; src: string; link: string; model: string; dur: number; est: number; cost: number; status: SfStatus;
  script: { fmt?: 'ig'; slides?: SfSlide[]; title?: string; hook?: string; caption?: string; caption_en?: string; tags?: string[]; frames?: SfFrame[]; video_prompt?: string; text?: string; html?: string; parts?: Partial<SfTgParts>; sura?: number; ayah?: number };
  media: { video?: string; cover?: string; img?: string; size?: number };
  pub: Partial<Record<SfPlat, { id?: string; url?: string; at?: string; privacy?: string }>> & { err?: Partial<Record<SfPlat, { n: number; m: string }>> };
  err: string; edited: string | null;
}
export interface SfCfg {
  hired?: boolean; off?: boolean; budget?: number; tg_chat?: string; plan_dow?: number; plan_hh?: number; reels?: number; tgs?: number; igs?: number;
  model?: string; dur?: number; tg_auto?: boolean; plats?: SfPlat[]; voice?: string[]; yt_private?: boolean;
  apps?: { yt?: { id: string; secret: boolean | string }; ig?: { id: string; secret: boolean | string } };
}
export interface SafirState {
  cfg: SfCfg;
  conn: { yt: { ok: boolean; name: string }; ig: { ok: boolean; name: string; exp?: string } };
  st: { plan_week?: string; plan_at?: string; plan_say?: string; error?: string | null; tg?: { ok: boolean; title?: string; bot?: string; err?: string; chat?: string; at?: string } };
  items: SfItem[];
  month: { usd: number; video: number; out: number; reels: number; tg: number };
  clicks: number; app: number; by: Record<string, number>;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export async function safirOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; detail?: string; text?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'safir', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export const safirLoad = (days = 14) => rpc<SafirState | null>('lm_safir_state', { p_days: days });
export const safirCfgSet = (c: Omit<SfCfg, 'apps'> & { disc?: SfPlat; apps?: Record<string, { id: string; secret: string }> }) => rpc<SfCfg>('lm_safir_cfg_set', { p_cfg: c });
export const safirAct = (id: number | null, act: 'plan_ok' | 'go' | 'skip' | 'back', at?: string) => rpc<{ r: string; n?: number }>('lm_safir_act', { p_id: id, p_act: act, p_at: at ?? null });
export const safirEdit = (id: number, patch: Record<string, unknown>) => rpc<SfItem | null>('lm_safir_edit', { p_id: id, p_patch: patch });

/** A post that goes only to Instagram (a carousel), kept as kind tg. */
export const sfIsIg = (x: Pick<SfItem, 'kind' | 'plats' | 'script'>) => x.kind === 'tg' && x.script?.fmt === 'ig';
/** The caption as Instagram gets it (api/_safir.js igCaption): Russian only, no links → «Ссылка в профиле», hashtags at the end. */
export function sfIgCaption(x: SfItem) {
  const sc = x.script || {};
  const noLinks = (t: string) => String(t || '').split('\n')
    .map((l) => (/(https?:\/\/|living-muslim\.app)/i.test(l) ? (/👉/.test(l) ? '👉 Ссылка в профиле' : l.replace(/(https?:\/\/)?\S*living-muslim\.app\S*/gi, '').trim()) : l))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
  let body = noLinks((x.kind === 'tg' && !sfIsIg(x) ? sc.caption || sc.text : sc.caption) || '');
  if (!/ссылка в профиле/i.test(body)) body += '\n\n👉 Ссылка в профиле';
  const all = (sc.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean);
  const tags = [...new Set(all)].slice(0, 30).map((t) => `#${t}`).join(' ');
  return { body: body.slice(0, 2200 - tags.length - 2), tags, nTags: new Set(all).size, len: body.length + (tags ? tags.length + 2 : 0) };
}
/** Its text and pictures are written already. */
export const sfHasDraft = (x: SfItem) => Boolean(x.kind === 'reel' ? x.script?.video_prompt : sfIsIg(x) ? x.script?.slides?.length : x.script?.text);

/** What waits for the owner in «Решить»: the plan to approve, reels to shoot, ready things to publish, failures. */
export function sfWaiting(s: SafirState | null) {
  if (!s?.cfg?.hired) return { plan: [] as SfItem[], shoot: [] as SfItem[], go: [] as SfItem[], fail: [] as SfItem[] };
  const it = s.items;
  return {
    plan: it.filter((x) => x.status === 'plan'),
    shoot: it.filter((x) => x.status === 'script' && x.kind === 'reel'),
    go: it.filter((x) => x.status === 'ready' || (x.status === 'script' && x.kind === 'tg')),
    fail: it.filter((x) => x.status === 'fail' && Date.parse(x.at || x.created) > Date.now() - 3 * 86400000),
  };
}

// ===== a channel post edited by hand (the same rules as tgParse in api/_safir.js) =====
interface SfTgParts { title?: string; ayah?: { ar: string; ru: string; name: string; ref: string }; quote?: string; paras: string[]; cta?: string }
const nb = (x?: string) => String(x || '').replace(/\s+/g, ' ').trim();
/** Text → parts: an empty line starts a new paragraph, the first short line is the title, the Arabic is the ayah, 👉 is the link. */
export function sfTgParse(text: string, hint: Partial<SfTgParts> = {}): SfTgParts {
  const t = String(text || '').replace(/\r/g, '').trim();
  const blocks = (/\n[ \t]*\n/.test(t) ? t.split(/\n[ \t]*\n+/) : t.split(/\n+/))
    .map((x) => x.split('\n').map((l) => l.trim()).filter(Boolean).join('\n')).filter(Boolean);
  const p: SfTgParts = { paras: [] };
  blocks.forEach((b, i) => {
    if (/^(https?:\/\/)?living-muslim\.app\S*$/.test(b)) return;
    const c = b.match(/^👉\s*([\s\S]*?)(?::?\s*(?:https?:\/\/)?living-muslim\.app\S*)?$/);
    if (c && !b.includes('\n')) { p.cta = c[1].replace(/:\s*$/, '').trim(); return; }
    if (/[؀-ۿ]/.test(b) && !/[а-яёa-z]/i.test(b) && !p.ayah) { p.ayah = { ar: b, ru: '', name: '', ref: '' }; return; }
    const m = b.match(/^«([\s\S]+)»\s*(?:\(сура ([^,]+), ([^)]+)\)|[—-]\s*сура ([^,\n]+), (.+))$/);
    if (m && p.ayah && !p.ayah.ru) { Object.assign(p.ayah, { ru: m[1].trim(), name: (m[2] || m[4]).trim(), ref: (m[3] || m[5]).trim() }); return; }
    if (hint.title && nb(b) === nb(hint.title) && !p.title) { p.title = b; return; }
    if (hint.quote && nb(b) === nb(hint.quote) && !p.quote) { p.quote = b; return; }
    if (i === 0 && !hint.title && !p.title && b.length <= 80 && !b.includes('\n') && !/[.!?…:,;]$/.test(b) && /[а-яё]/i.test(b)) { p.title = b; return; }
    p.paras.push(b);
  });
  if (p.ayah && !p.ayah.ru) { p.paras.unshift(p.ayah.ar); delete p.ayah; }
  return p;
}
const escT = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** How the edited text will look in the channel (Telegram HTML, as the server sends it). */
export function sfTgHtml(x: Pick<SfItem, 'id' | 'link'>, text: string, hint: Partial<SfTgParts> = {}) {
  const p = sfTgParse(text, hint);
  const url = `https://living-muslim.app${x.link && x.link !== '/' ? x.link : ''}?src=s${x.id}`;
  const H: string[] = [];
  if (p.title) H.push(`<b>${escT(p.title)}</b>`);
  if (p.ayah) H.push(`<b>${escT(p.ayah.ar)}</b>`, `<blockquote><i>«${escT(p.ayah.ru)}»</i>\n— сура ${escT(p.ayah.name)}, ${escT(p.ayah.ref)}</blockquote>`);
  if (p.quote) H.push(`<blockquote><i>${escT(p.quote)}</i></blockquote>`);
  for (const z of p.paras) H.push(escT(z).replace(/^(Что сделать сегодня:|Сегодня:|Совет:)/, '<b>$1</b>'));
  H.push(`👉 <a href="${escT(url)}" target="_blank" rel="noopener">${escT(p.cta || 'Открыть в приложении')}</a>`);
  return H.join('\n\n');
}
/** He changed the words by hand: the text no longer matches what Сафир wrote. */
export const sfTgEdited = (x: SfItem) => {
  const sc = x.script || {};
  const bare = (t?: string) => String(t || '').replace(/👉[^\n]*/g, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return Boolean(sc.text && sc.html && bare(sc.html) !== bare(sc.text));
};
