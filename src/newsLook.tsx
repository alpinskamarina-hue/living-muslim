// How a news card of Хабар looks (06.12, the card editor in «Штаб» → Хабар → «Поправить» → «Сам»): headline size, colour,
// cover, the small label and the space between paragraphs. Stored in khabar_items.look and carried in the post card.
// The text is plain with a small markdown: **bold**, *italic*, lines «- » (list), «1. » (numbered), [text](https://…).
// The same rules render it on the open site (api/_news.js richHtml).
import { useEffect, useState, type ReactNode } from 'react';
import { useNear } from './near';
import { postPhoto } from './posts';

export type LookSize = 's' | 'm' | 'l';
export type LookColor = 'tag' | 'gr' | 'hj' | 'hu' | 'li' | 'nt';
export type LookCover = 'icon' | 'photo' | 'none';
export type LookLabel = 'tag' | 'urgent' | 'good' | 'official';
export type LookSpace = 'tight' | 'normal' | 'loose';
export interface NewsLook { size?: LookSize; color?: LookColor; cover?: LookCover; icon?: string; label?: LookLabel; space?: LookSpace }

export const LOOK_COLORS: [LookColor, string, string][] = [
  ['tag', 'По разделу', 'By section'], ['gr', 'Зелёный', 'Green'], ['hj', 'Золото', 'Gold'], ['hu', 'Терракот', 'Terracotta'], ['li', 'Светлый', 'Light'], ['nt', 'Ночь', 'Night'],
];
export const LOOK_ICONS = ['🌙', '🕋', '🕌', '📖', '🤲', '☪️', '🌍', '✨'];
export const LOOK_LABEL: Record<LookLabel, [string, string]> = { tag: ['Раздел', 'Section'], urgent: ['Срочно', 'Urgent'], good: ['Хорошая новость', 'Good news'], official: ['Официально', 'Official'] };
const SIZES: LookSize[] = ['s', 'm', 'l'];
const COLORS = LOOK_COLORS.map((c) => c[0]);

/** Only known values pass (the look comes from the database and from the model). */
export function cleanLook(x: unknown): NewsLook {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const out: NewsLook = {};
  if (SIZES.includes(o.size as LookSize)) out.size = o.size as LookSize;
  if (COLORS.includes(o.color as LookColor)) out.color = o.color as LookColor;
  if (['icon', 'photo', 'none'].includes(o.cover as string)) out.cover = o.cover as LookCover;
  if (typeof o.icon === 'string' && LOOK_ICONS.includes(o.icon)) out.icon = o.icon;
  if (typeof o.label === 'string' && o.label in LOOK_LABEL) out.label = o.label as LookLabel;
  if (['tight', 'normal', 'loose'].includes(o.space as string)) out.space = o.space as LookSpace;
  return out;
}

/** Classes of the headline card (Posts.tsx .ps-news, the editor's preview). */
export const lookClass = (l: NewsLook | null | undefined, tagCls: string) =>
  `ps-news t-${l?.color && l.color !== 'tag' ? `x${l.color}` : tagCls} sz-${l?.size ?? 'm'}${l?.cover === 'photo' ? ' ph' : ''}`;

/** The label above the headline. */
export const lookLabel = (l: NewsLook | null | undefined, tag: string, en: boolean) =>
  !l?.label || l.label === 'tag' ? tag : LOOK_LABEL[l.label][en ? 1 : 0];

// ---------- the text ----------
function inline(s: string, k: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\n]+)\*|\[([^\]]{1,80})\]\((https:\/\/[^\s)]{4,300})\)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<b key={`${k}b${i}`}>{m[1]}</b>);
    else if (m[2]) out.push(<i key={`${k}i${i}`}>{m[2]}</i>);
    else out.push(<a key={`${k}a${i}`} href={m[4]} target="_blank" rel="noopener noreferrer">{m[3]}</a>);
    last = re.lastIndex; i += 1;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
type Block = { t: 'p'; s: string } | { t: 'ul' | 'ol'; items: string[] };
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const ul = line.match(/^[-•]\s+(.+)$/), ol = line.match(/^\d{1,2}[.)]\s+(.+)$/);
    const last = out[out.length - 1];
    if (ul) { if (last?.t === 'ul') last.items.push(ul[1]); else out.push({ t: 'ul', items: [ul[1]] }); }
    else if (ol) { if (last?.t === 'ol') last.items.push(ol[1]); else out.push({ t: 'ol', items: [ol[1]] }); }
    else out.push({ t: 'p', s: line });
  }
  return out;
}
/** The text of a news item: each line its own paragraph (they no longer stick together), lists, bold, links. */
export function RichText({ text, space, cls = '' }: { text: string; space?: LookSpace; cls?: string }) {
  return (
    <div className={`nrt sp-${space ?? 'normal'} ${cls}`}>
      {blocks(text).map((b, i) => b.t === 'p' ? <p key={i}>{inline(b.s, `${i}`)}</p>
        : b.t === 'ul' ? <ul key={i}>{b.items.map((x, j) => <li key={j}>{inline(x, `${i}.${j}`)}</li>)}</ul>
          : <ol key={i}>{b.items.map((x, j) => <li key={j}>{inline(x, `${i}.${j}`)}</li>)}</ol>)}
    </div>
  );
}
/** Markdown marks out, for places that show plain text (push, the list of the circle). */
export const plainText = (s: string) => String(s || '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^\s*(?:[-•]|\d{1,2}[.)])\s+/gm, '');

/** The headline card: colour, size, label, icon or the owner's own photo. */
export function NewsHead({ look, tagCls, small, title, photo, postId }: { look?: NewsLook | null; tagCls: string; small: string; title: string; photo?: string | null; postId?: number }) {
  const [src, setSrc] = useState<string | null>(photo ?? null);
  const [ref, near] = useNear<HTMLDivElement>();
  useEffect(() => { setSrc(photo ?? null); }, [photo]);
  useEffect(() => {
    let on = true;
    if (near && look?.cover === 'photo' && !photo && postId) postPhoto(postId).then((s) => { if (on) setSrc(s); });
    return () => { on = false; };
  }, [look?.cover, photo, postId, near]);
  const ph = look?.cover === 'photo' && src;
  return (
    <div ref={ref} className={lookClass(look, tagCls)} style={ph ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.08), rgba(0,0,0,.72)), url(${src})` } : undefined}>
      <small>{small}</small>
      <b>{title}</b>
      {(look?.cover ?? 'none') === 'icon' && <span className="ps-nic" aria-hidden="true">{look?.icon || '🌙'}</span>}
    </div>
  );
}
