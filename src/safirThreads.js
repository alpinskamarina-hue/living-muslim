// Threads (26.12.2026): the rules of its text, shared by the page (src/safir.ts) and the server (api/_safir.js).
// A post holds 500 characters, where an emoji counts as its UTF-8 bytes; one topic instead of hashtags; links work.
export const TH_MAX = 500;
const enc = new TextEncoder();
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\u200d\ufe0f\u20e3]/u;
/** The length as Threads counts it. */
export const thLen = (t) => [...String(t || '')].reduce((n, c) => n + (EMOJI.test(c) ? enc.encode(c).length : 1), 0);
/** The one topic of a post: no «#», «.», «&», up to 50 characters. */
export const thTag = (t) => String(t || '').replace(/^#+/, '').replace(/[.&#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 50).trim();

const LINK_LINE = /living-muslim\.app/;
/** The mark of the network in our link (as withNet in src/safirOwn.js), before the text is cut to the limit. */
const netLink = (t) => String(t || '').replace(/(\?src=s\d+)(?![\d&])/g, '$1&n=th');
/** A line that ends at a whole sentence, else at a whole word with «…». */
function cutLine(t, max) {
  if (thLen(t) <= max) return t;
  let s = '';
  let n = 0;
  for (const c of t) { const k = thLen(c); if (n + k > max - 1) break; s += c; n += k; }
  const end = s.match(/^[\s\S]*[.!?…](?=\s|$)/)?.[0];
  if (end && end.length > s.length * 0.5) return end;
  const w = s.replace(/\s+\S*$/, '').replace(/[\s,;:–—-]+$/, '');
  return w ? `${w}…` : '';
}
/** The text fitted into the limit: whole paragraphs from the start, and the line with our link always stays last. */
export function thCut(text, max = TH_MAX) {
  const t = String(text || '').replace(/\n{3,}/g, '\n\n').trim();
  if (thLen(t) <= max) return t;
  const parts = t.split(/\n[ \t]*\n/);
  const links = parts.filter((p) => LINK_LINE.test(p));
  // the link may stand at the end of a long paragraph: then only the address itself is kept
  const last = links.length ? links[links.length - 1] : '';
  const tail = last && thLen(last) > 160 ? `👉 ${last.match(/\S*living-muslim\.app[^\s,;)»]*/)[0]}` : last;
  const room = max - (tail ? thLen(tail) + 2 : 0);
  const out = [];
  let n = 0;
  for (let p of parts) {
    if (p === tail) continue;
    if (p === last) p = p.replace(/(?:👉\s*)?\S*living-muslim\.app\S*/g, '').trim(); // the address goes to its own line
    const left = room - n - (out.length ? 2 : 0);
    if (thLen(p) <= left) { out.push(p); n += thLen(p) + (out.length > 1 ? 2 : 0); continue; }
    if (left > 60 || !out.length) { const c = cutLine(p, left); if (c) out.push(c); }
    break;
  }
  return [...out, tail].filter(Boolean).join('\n\n');
}
/**
 * What goes out to Threads: his own text (script.net.th.text), else the channel post or the caption, with the live link,
 * fitted into 500. d: an item of the plan, link: its full address, ig: an Instagram post.
 */
export function thText(d, link, ig = false) {
  const s = d.script || {};
  const own = s.net?.th?.text || '';
  // «Пишу сам» (src/safirOwn.js): his words, and a link only if he chose one
  if (s.own) {
    const t = String(own || s.text || '').trim();
    const full = (s.link ?? d.link) && !LINK_LINE.test(t) ? [t, `👉 ${netLink(link)}`].filter(Boolean).join('\n\n') : t;
    return { text: thCut(full), raw: thLen(full), tag: thTag(s.net?.th?.tag || ''), own: Boolean(own) };
  }
  let body;
  if (own) body = own;
  else if (d.kind === 'tg' && !ig) body = String(s.text || '').replace(/(^|\s)((?:https?:\/\/)?living-muslim\.app\S*)/g, (_m, a, u) => `${a}${/^https?:/.test(u) ? u : `https://${u}`}`);
  else body = [d.kind === 'reel' && s.title ? s.title : '', String(s.caption || '').replace(/\n*👉 Ссылка в профиле\s*$/, '')].filter(Boolean).join('\n\n');
  if (!LINK_LINE.test(body)) body += `\n\n👉 ${link}`;
  body = netLink(body);
  return { text: thCut(body), raw: thLen(body.trim()), tag: thTag(s.net?.th?.tag || (own ? '' : (s.tags || [])[0]) || ''), own: Boolean(own) };
}
