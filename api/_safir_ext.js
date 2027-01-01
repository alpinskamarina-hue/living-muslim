// «YouTube и TikTok» in the week of Сафир (01.01.2027, mockup habits-app/mockups/safir-yt-tt approved): videos that are
// scheduled in YouTube Studio and TikTok Studio, only to look at. Сафир never publishes, moves or cancels them.
// Kept in safir_cfg.st.ext (no SQL of its own). Ops of api/ask.js 'safir': ext_set {add, del} (the owner), ext_chk.
import { video } from './_ytdata.js';

const DAY = 86400e3;
export const EXT_KEEP = 60; // days after the release
export const EXT_MAX = 300;
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const HOSTS = { yt: /^https:\/\/(youtu\.be|(www\.)?youtube\.com)\//, tt: /^https:\/\/(www\.)?tiktok\.com\// };
export const ytId = (url) => String(url || '').match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{11})/)?.[1] || '';

/** One mark as it is kept, or null when it is not complete. */
export function extClean(x) {
  const net = x?.net === 'yt' || x?.net === 'tt' ? x.net : '';
  const at = Date.parse(x?.at || '');
  const t = clip(x?.t, 120);
  if (!net || !Number.isFinite(at) || !t) return null;
  const url = HOSTS[net].test(String(x.url || '')) ? String(x.url).slice(0, 200) : '';
  const iso = new Date(at).toISOString();
  const lang = x.lang === 'en' ? 'en' : 'ru';
  return { id: clip(x.id, 40) || (net === 'yt' && ytId(url)) || `${net}-${lang}-${iso.slice(0, 16)}`, net, lang, t, k: clip(x.k, 24), at: iso, url, ...(x.ok ? { ok: true } : {}) };
}
/** The list after adding (the same id = corrected) and removing; old ones fall out. */
export function extMerge(list, add = [], del = [], now = Date.now()) {
  const m = new Map((Array.isArray(list) ? list : []).map((x) => [x.id, x]));
  for (const x of (Array.isArray(add) ? add : []).slice(0, 100)) { const c = extClean(x); if (c) m.set(c.id, c); }
  for (const id of Array.isArray(del) ? del : []) m.delete(String(id));
  return [...m.values()].filter((x) => Date.parse(x.at) > now - EXT_KEEP * DAY).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-EXT_MAX);
}
/** YouTube videos whose time has come and nobody has seen public yet. */
export const extDue = (list, now = Date.now()) => (Array.isArray(list) ? list : []).filter((x) => x.net === 'yt' && !x.ok && ytId(x.url) && Date.parse(x.at) < now - 2 * 60e3);

export async function extAct(b, { who, read, save, look = video }) {
  const list = (await read()) || [];
  if (b.act === 'ext_set') {
    if (who !== 'owner') return { error: 'owner' };
    const next = extMerge(list, b.add, b.del);
    await save(next);
    return { ok: true, ext: next };
  }
  if (b.act === 'ext_chk') {
    const seen = [];
    await Promise.all(extDue(list).slice(0, 8).map(async (x) => { if (await look(ytId(x.url)).then(() => true).catch(() => false)) seen.push(x.id); }));
    if (!seen.length) return { ok: true, ext: list };
    // read again: a mark added while YouTube answered must stay
    const next = ((await read()) || list).map((x) => (seen.includes(x.id) ? { ...x, ok: true } : x));
    await save(next);
    return { ok: true, ext: next };
  }
  return { error: 'act' };
}
