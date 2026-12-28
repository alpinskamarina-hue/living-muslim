// Articles of the site's blog inside «Круг» (22.12.2026, Ильгиз). The build writes the published ones to
// /blog/list.json and /en/blog/list.json (scripts/blog.mjs), so an article appears here together with the site.
// No database: «new» is kept on this phone, like for news.
import { useCallback, useEffect, useState } from 'react';
import { LANG } from './i18n';
import { postSeen, markPostSeen } from './posts';

/** One published article. u = its page, d = publication day, min = minutes to read, cover = CSS background when there is no photo. */
export interface BlogItem { u: string; t: string; s: string; d: string; tag: string; img: string; cover: string; min: number }

const URL_LIST = LANG === 'en' ? '/en/blog/list.json' : '/blog/list.json';
const DAY = 86400000;
/** Articles come out in the morning (07:45–08:00 Amsterdam): the time that places them among the posts. */
export const blogAt = (a: BlogItem) => `${a.d}T06:45:00+00:00`;

let cache: BlogItem[] | null = null;
let loadedAt = 0;
async function fetchList(src = URL_LIST): Promise<BlogItem[] | null> {
  try {
    const r = await fetch(src);
    if (!r.ok) return null;
    const l = await r.json();
    return Array.isArray(l) ? l as BlogItem[] : null;
  } catch { return null; }
}

/** The articles of one language: for the card of a shared article (src/world.ts). */
export const blogList = (src: string) => fetchList(src).then((l) => l ?? []);

/** The day I last saw the blog; someone who never opened it sees only the last two days as new, not the whole archive. */
const seenAt = () => postSeen('blog') || new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10);

export function useBlog() {
  const [list, setList] = useState<BlogItem[]>(cache ?? []);
  const [, tick] = useState(0);
  useEffect(() => {
    let on = true;
    const load = () => {
      if (Date.now() - loadedAt < 10 * 60000) return;
      loadedAt = Date.now();
      fetchList().then((l) => { if (l) { cache = l; if (on) setList(l); } else loadedAt = 0; });
    };
    load();
    const vis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { on = false; document.removeEventListener('visibilitychange', vis); };
  }, []);
  const seen = seenAt();
  const fresh = list.filter((a) => a.d > seen).length;
  const see = useCallback(() => { const top = list[0]?.d; if (top && top > postSeen('blog')) { markPostSeen('blog', top); tick((x) => x + 1); } }, [list]);
  return { list, fresh, see };
}
export type BlogApi = ReturnType<typeof useBlog>;

/** In «Всё» only the articles of the last two weeks; the archive is under «Блог». */
export const blogRecent = (l: BlogItem[]) => { const from = new Date(Date.now() - 14 * DAY).toISOString().slice(0, 10); return l.filter((a) => a.d >= from); };
