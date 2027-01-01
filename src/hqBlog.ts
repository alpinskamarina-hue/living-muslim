// The blog for «Штаб» (01.01.2027, макет /mnt/project-files/blog-comments утверждён Ильгизом): comments that wait for him and
// readers of every article. Server side: supabase/blog-views.sql (rights are checked there), titles from the lists of the blog.
import { hqRpc as rpc } from './hqData';

export type Lang = 'ru' | 'en';
export interface Art { lang: Lang; slug: string; u: string; t: string; d: string }
export interface BComment { id: number; slug: string; lang: Lang; name: string; body: string; parent: number | null; status: 'wait' | 'ok' | 'no'; at: string; team?: boolean }
export interface BWait extends BComment { title: string }
export interface BlogRow { lang: Lang; slug: string; /** opened, read to the end, comments, of them waiting */ o: number; r: number; c: number; w: number }
export interface BlogStats { since: string | null; readers: number; read: number; wrote: number; rows: BlogRow[] }
export interface ArtStats { o: number; r: number; a: number; series: { d: string; n: number }[]; src: { k: string; n: number }[]; comments: BComment[] }

export const artUrl = (lang: string, slug: string) => `${lang === 'en' ? '/en' : ''}/blog/${slug}/`;

let arts: Promise<Art[]> | null = null;
/** Every published article, newest first, as the blog itself lists them. */
export function blogArts(): Promise<Art[]> {
  arts ??= Promise.all((['ru', 'en'] as const).map(async (lang) => {
    const r = await fetch(`${lang === 'en' ? '/en' : ''}/blog/list.json`);
    if (!r.ok) throw new Error(String(r.status));
    return ((await r.json()) as { u: string; t: string; d: string }[]).map((x): Art => ({ lang, slug: x.u.split('/').filter(Boolean).pop() ?? '', u: x.u, t: x.t, d: x.d }));
  })).then((x) => x.flat()).catch(() => { arts = null; return []; });
  return arts;
}

/** Comments that wait for «Показать», oldest first, with the title of the article. */
export async function blogWaitLoad(): Promise<BWait[]> {
  const l = ((await rpc<BComment[]>('lm_blog_comments_admin')) ?? []).filter((x) => x.status === 'wait');
  if (!l.length) return [];
  const a = await blogArts();
  return l.sort((x, y) => x.id - y.id).map((x) => ({ ...x, title: a.find((y) => y.lang === x.lang && y.slug === x.slug)?.t ?? x.slug }));
}

/** Show it, with his answer under it when there is one. → '' or what went wrong. */
export async function blogShow(c: BComment, answer: string): Promise<string> {
  try {
    const ok = answer.trim()
      ? await rpc<boolean>('lm_blog_comment_answer', { p_id: c.id, p_name: c.lang === 'en' ? 'Ilgiz' : 'Ильгиз', p_body: answer.trim() })
      : await rpc<boolean>('lm_blog_comment_set', { p_id: c.id, p_status: 'ok' });
    return ok ? '' : 'Этого комментария уже нет.';
  } catch (e) {
    return (e as Error).message === '404' ? 'Ответ отсюда ещё не включён в базе (blog-views.sql).' : 'Не сохранилось. Проверь интернет.';
  }
}
export async function blogHide(c: BComment): Promise<string> {
  try { return (await rpc<boolean>('lm_blog_comment_set', { p_id: c.id, p_status: 'no' })) ? '' : 'Этого комментария уже нет.'; } catch { return 'Не сохранилось. Проверь интернет.'; }
}

export const blogStats = (days: number) => rpc<BlogStats>('lm_hq_blog', { p_days: days });
export const artStats = (days: number, a: { lang: Lang; slug: string }) => rpc<ArtStats>('lm_hq_blog', { p_days: days, p_lang: a.lang, p_slug: a.slug });
