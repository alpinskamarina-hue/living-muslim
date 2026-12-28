// Own posts in Сафир (26.12.2026, mockup /mnt/project-files/safir-own-post): «Пишу сам», an own reel, stories. The rules
// shared by the page (src/safir.ts, components/SafirOwn.tsx) and the server (api/_safir.js). No model writes or changes them.
// An own post: src 'own', script.own = who wrote it, script.text = one text for every network, script.net[p].text = the text
// of one network, script.link '' = no link, script.story = ['ig', 'fb'] also as a story, script.only = only the story.
import { thLen, TH_MAX } from './safirThreads.js';

export const isOwn = (d) => Boolean(d?.script?.own);
/** Where the link may lead: the same addresses as LINKS in api/_safir.js. */
export const OWN_LINKS = [
  ['/', 'Приложение'], ['/prayer', 'Время намаза'], ['/quran', 'Коран'], ['/azkar', 'Азкары'], ['/new', 'Новый путь'], ['/umrah', 'Умра'], ['/ramadan', 'Рамадан'],
  ['/halal', 'Халяль-сканер'], ['/qibla', 'Кибла'], ['/zakat', 'Закят'], ['/mosques', 'Мечети рядом'], ['/courses', 'Курсы'], ['/news', 'Новости'], ['/blog', 'Блог'],
];
export const OWN_MAX = { tg: 4000, ig: 2200, fb: 5000, th: TH_MAX, yt: 4500 };
export const OWN_VIDEO_MB = 300;
export const STORY_NETS = ['ig', 'fb'];

/** Our links get the network they stand in (?src=s12&n=tg): then «на сайт» is counted for each network. */
export const withNet = (t, p, html = false) => String(t || '').replace(/(\?src=s\d+)(?![\d&])/g, `$1${html ? '&amp;' : '&'}n=${p}`);

/** The page the link leads to; '' = no link. */
export const ownLink = (d) => String(d.script?.link ?? d.link ?? '');
const HAS_LINK = /living-muslim\.app/i;
/** His words for one network, as written. */
export function ownRaw(d, p) {
  const s = d.script || {};
  const own = p === 'yt' ? s.net?.yt?.desc : s.net?.[p]?.text;
  return String(own || s.text || '').trim();
}
/** What goes out to a network: his words, and the link if he chose one. */
export function ownText(d, p, link) {
  const t = ownRaw(d, p);
  if (!ownLink(d) || HAS_LINK.test(t)) return t;
  return [t, p === 'ig' ? '👉 Ссылка в профиле' : `👉 ${link}`].filter(Boolean).join('\n\n');
}
/** The title of a Short: his own one, else the first sentence. YouTube takes no < and >. */
export function ownTitle(d) {
  const own = d.script?.net?.yt?.title;
  const first = String(own || d.script?.text || d.topic || '').trim().split('\n')[0];
  const s = own ? first : (first.match(/^[\s\S]*?[.!?…](?=\s|$)/)?.[0] || first);
  const t = s.replace(/[<>]/g, '').replace(/[.\s]+$/, '').trim();
  return (t.length > 90 ? `${t.slice(0, 89).replace(/\s+\S*$/, '')}…` : t) || 'Living Muslim';
}
/** The name of the post in the week: its first line. */
export function ownTopic(text, fallback = 'Без текста') {
  const t = String(text || '').trim().split('\n')[0].trim();
  return (t.length > 110 ? `${t.slice(0, 109).replace(/\s+\S*$/, '')}…` : t) || fallback;
}
/** The length as the network counts it. */
export const ownLen = (t, p) => (p === 'th' ? thLen(t) : String(t || '').length);

const mb = (n) => Math.round(Number(n || 0) / 1048576);
/** Why a video cannot go to a network («» = it can). m: {len, w, h, size}; an unknown length or size is not a reason. */
export function videoNo(m, p) {
  if (!m) return '';
  const { len = 0, w = 0, h = 0, size = 0 } = m;
  const tall = !w || !h || h / w >= 1.6;
  if (size > OWN_VIDEO_MB * 1048576) return `${mb(size)} МБ, можно до ${OWN_VIDEO_MB}`;
  if (p === 'ig') return len && len < 3 ? 'короче 3 секунд' : len > 900 ? 'длиннее 15 минут' : '';
  if (p === 'fb') return len && len < 3 ? 'короче 3 секунд' : len > 90.5 ? 'длиннее 90 секунд' : !tall ? 'нужно вертикальное 9:16' : w && w < 540 ? 'качество ниже 540×960' : '';
  if (p === 'yt') return len > 180.5 ? 'длиннее 3 минут' : w > h ? 'нужно вертикальное' : '';
  if (p === 'th') return len > 300 ? 'длиннее 5 минут' : '';
  if (p === 'igs' || p === 'fbs') return len && len < 3 ? 'короче 3 секунд' : len > 60.5 ? 'длиннее 60 секунд' : p === 'fbs' && !tall ? 'нужно вертикальное 9:16' : p === 'fbs' && w && w < 540 ? 'качество ниже 540×960' : '';
  return '';
}
/** Everything that stops a post in one network, in words; [] = ready. */
export function ownProblems(d, p, link = '') {
  const out = [];
  const reel = d.kind === 'reel';
  const pics = (d.script?.album || []).length;
  if (reel) { if (!d.media?.video) out.push('нет видео'); const no = videoNo(d.media, p); if (no) out.push(no); }
  else {
    if (p === 'yt') out.push('нужно видео');
    if (p === 'ig' && !pics) out.push('нужно фото');
    if (!pics && !ownRaw(d, p)) out.push('нет текста');
  }
  const n = ownLen(ownText(d, p, link), p);
  if (n > OWN_MAX[p]) out.push(`${n} из ${OWN_MAX[p]} знаков`);
  if (p === 'ig' && (ownText(d, p, link).match(/#[^\s#]+/g) || []).length > 30) out.push('больше 30 хэштегов');
  return out;
}
/** What has to go out: the networks and the stories (pub keys «igs», «fbs»). */
export function outKeys(d) {
  const s = d.script || {};
  return [...(s.only ? [] : d.plats || []), ...(Array.isArray(s.story) ? s.story : []).filter((p) => STORY_NETS.includes(p)).map((p) => `${p}s`)];
}
