// «Лента» of «Круг» (06.12, Ильгиз): stories on top, «Кто что ищет» as one line, then the posts of the main circle:
// news of Хабар (Living Muslim News) and posts of Living Muslim (Марьям Катиба and the team), newest first.
// The data is the same as before (supabase/posts.sql, katiba.sql, khabar.sql); only the place changed.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { IcT } from './LIcon';
import { _t, _tj } from '../i18n';
import { usePosts, postSeen, markPostSeen, type Post } from '../posts';
import { PostFeed } from './Posts';
import { Rows } from '../near';
import { useSec } from '../usage';
import { upostHandOver, useUPostsReady, useUPosts } from '../userPosts';
import { ComposeBar, UPostCompose, UPostCard } from './UserPosts';
import { IntentsFeed } from './Person';
import { SeekBoard, seekNewCount } from './SeekBoard';
import { intentsFeed, seekReady, seekFeed, openPerson, type FeedItem, type SeekFeed, type Scope } from '../person';
import { cloudMe, ensureMe } from '../cloud';
import { blogAt, blogRecent, type BlogApi } from '../blogFeed';
import { BlogCard, BlogFeed, useReader } from './CircleBlog';
import { useBlogSoc } from '../social';

const live = (p: Post) => !p.later && !p.hidden;
const isNews = (p: Post) => p.byk === 'khabar';

/** Posts of the main circle and how many are new for me (news and Living Muslim each keep their own «seen»). */
export function useFeedPosts(on: boolean) {
  const api = usePosts(on, null, null, 60);
  const posts = api.d?.posts ?? [];
  const sn = postSeen('news'), sc = postSeen('common');
  const fresh = posts.filter((p) => live(p) && p.at > (isNews(p) ? sn : sc)).length;
  return { ...api, fresh };
}
export type FeedApi = ReturnType<typeof useFeedPosts>;

type Only = 'all' | 'news' | 'blog' | 'team' | 'people' | 'seek';

export function CircleFeed({ api, blog, postsOn, newsOnly, strip, personOn, openOn, onSeekers, onTogether, me, sister, onReply }: {
  api: FeedApi; blog: BlogApi; postsOn: boolean; newsOnly: boolean; strip: ReactNode; personOn: boolean; openOn: boolean;
  onSeekers: () => void; onTogether: () => void;
  me?: { name: string; color: string; avatarUrl: string }; sister: boolean; onReply: (code: string) => void;
}) {
  useSec('feed');
  // ?seek=1 (a tip link) lands on «Ищут»; &p=<uid> opens that person
  const [seekGo] = useState(() => { try { const g = sessionStorage.getItem('lm.seekGo'); sessionStorage.removeItem('lm.seekGo'); return g || ''; } catch { return ''; } });
  const [only, setOnly] = useState<Only>(seekGo ? 'seek' : newsOnly ? 'news' : 'all');
  // posts of every person (06.12, supabase/user-posts.sql)
  const upOn = useUPostsReady();
  const ups = useUPosts(upOn);
  const [compose, setCompose] = useState<null | { photo: boolean }>(null);
  // «Кто что ищет» is a filter of the feed now (06.12, Ильгиз: the line on top took room); the number = new in 24 h
  const [seek, setSeek] = useState<FeedItem[] | null>(null);
  // v2 board (supabase/seek.sql): one request feeds both the badge and the board; the old list stays until that SQL is run
  const [board, setBoard] = useState<SeekFeed | null | undefined>(undefined);
  useEffect(() => {
    if (!personOn) return;
    seekReady().then((ok) => {
      if (!ok) { setBoard(null); intentsFeed().then(setSeek); return; }
      let sc: Scope = 'circles'; try { const s = localStorage.getItem('lm.seekScope'); if (s === 'city' || s === 'all') sc = s; } catch { /* */ }
      seekFeed(sc).then((d) => { setBoard(d ?? null); if (!d) intentsFeed().then(setSeek); });
    });
  }, [personOn]);
  useEffect(() => { if (seekGo && seekGo !== '1' && personOn) setTimeout(() => openPerson(seekGo), 400); }, [seekGo, personOn]);
  const seekNew = board ? seekNewCount(board) : (seek ?? []).filter((x) => Date.now() - Date.parse(x.updated) < 86400000).length;
  const [sent, setSent] = useState('');
  const [seekTick, setSeekTick] = useState(0);
  const people = (ups.list ?? []).map((p) => ({ key: `u${p.id}`, at: p.at, node: <UPostCard key={`u${p.id}`} p={p} onChange={ups.patch} onGone={() => ups.drop(p.id)} onReply={onReply} /> }));
  // articles of the site's blog stand among the posts by their day (22.12, Ильгиз)
  const reader = useReader();
  const recent = blogRecent(blog.list);
  const blogSoc = useBlogSoc(recent.map((a) => a.u));
  const articles = recent.map((a) => ({ key: `b${a.u}`, at: blogAt(a), node: <BlogCard key={`b${a.u}`} a={a} onRead={reader.read} soc={blogSoc} /> }));
  const { see } = blog;
  useEffect(() => { if (only === 'blog' || (only === 'all' && postsOn && api.d)) see(); }, [only, postsOn, api.d, see]);
  const posts = api.d?.posts ?? [];
  const hasNews = posts.some(isNews);
  // what is on the screen counts as seen, for both places
  useEffect(() => {
    const top = (f: (p: Post) => boolean) => posts.filter((p) => live(p) && f(p)).map((p) => p.at).sort().pop();
    const n = top(isNews), c = top((p) => !isNews(p));
    if (n && only !== 'team') markPostSeen('news', n);
    if (c && only !== 'news') markPostSeen('common', c);
  }, [posts, only]);
  const empty = useMemo(() => (only === 'news' ? _t("Скоро здесь появятся первые новости уммы.") : _t("Здесь будут новости уммы и посты Living Muslim.")), [only]);
  return (
    <div className="cf-feed">
      {strip}
      {upOn && <ComposeBar me={me} sister={sister} onOpen={async (photo) => { if (!cloudMe()) await ensureMe('').catch(() => null); setCompose({ photo }); }} />}
      {sent && <p className="up-sent" role="status">{sent}</p>}
      {(postsOn || blog.list.length > 0) && (hasNews || blog.list.length > 0 || people.length > 0 || personOn || only !== 'all') && (
        <div className="wa-filt cf-only">
          <button type="button" aria-pressed={only === 'all'} onClick={() => setOnly('all')}>{_t("Всё")}</button>
          {(hasNews || only === 'news') && <button type="button" aria-pressed={only === 'news'} onClick={() => setOnly('news')}>{_t("Новости")}</button>}
          {blog.list.length > 0 && <button type="button" aria-pressed={only === 'blog'} onClick={() => setOnly('blog')}>{_t("Блог")}</button>}
          {upOn && <button type="button" aria-pressed={only === 'people'} onClick={() => setOnly('people')}>{_t("Люди")}</button>}
          {personOn && <button type="button" className="cf-seekf" aria-pressed={only === 'seek'} onClick={() => { setOnly('seek'); setSeekTick((x) => x + 1); }}>{_t("Ищут")}{seekNew > 0 && <em>{seekNew}</em>}</button>}
          <button type="button" aria-pressed={only === 'team'} onClick={() => setOnly('team')}>Living Muslim</button>
        </div>
      )}
      {only === 'seek' ? (board ? <SeekBoard key={seekTick} initial={board} sister={sister} onData={setBoard} /> : <IntentsFeed items={seek} />) : only === 'people' ? (
        <div className="ps-feed">
          {ups.list === null && <p className="tiny oc-pad">{_t("Загружаю…")}</p>}
          {ups.list && !people.length && <p className="tiny oc-pad ps-empty">{_t("Пока никто не поделился. Будь первым: нажми «Чем поделишься?».")}</p>}
          <Rows rows={people} />
        </div>
      ) : only === 'blog' ? <BlogFeed api={blog} onRead={reader.read} /> : postsOn ? <PostFeed code={null} api={api} place={only === 'all' ? undefined : (only as 'news' | 'team')} seenKey={only === 'news' ? 'news' : 'common'} empty={empty} extra={only === 'all' ? [...people, ...articles] : undefined} />
        : <p className="tiny oc-pad">{_t("Лента появится, когда заработают посты.")}</p>}
      {reader.node}
      {compose && <UPostCompose photoFirst={compose.photo} sister={sister} onClose={() => setCompose(null)}
        onDone={(st, id) => {
          ups.load();
          if (st === 'ok') { setSent(_t("Пост опубликован для всех.")); setTimeout(() => setSent(''), 6000); return; }
          if (st !== 'review') { setSent(_t("Пост опубликован в твоих кругах.")); setTimeout(() => setSent(''), 6000); return; }
          // «Все в Living Muslim»: Мухтасиб reads it now; clean → for everyone in seconds
          setSent(_t("Пост опубликован в твоих кругах. Мухтасиб проверяет его для всех…"));
          upostHandOver(id).then((r) => { ups.load(); setSent(r === 'ok' ? _t("Пост опубликован для всех.") : r === 'later' ? _t("Пост опубликован в твоих кругах. Видео Мухтасиб смотрит до пары минут, потом пост увидят все.") : _t("Пост опубликован в твоих кругах. Для всех он появится после проверки командой.")); setTimeout(() => setSent(''), 6000); });
        }} />}
      {openOn && (
        <button type="button" className="cf-together" onClick={onTogether}>
          <IcT t={_t("☪ Общий круг: хатм месяца и просьбы о дуа")} /><em>›</em>
        </button>
      )}
      {posts.length >= 60 && <p className="tiny oc-pad">{_tj("Показаны последние {0}", 60)}</p>}
    </div>
  );
}
