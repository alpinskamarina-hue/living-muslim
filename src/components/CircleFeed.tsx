// «Лента» of «Круг» (06.12, Ильгиз): stories on top, «Кто что ищет» as one line, then the posts of the main circle:
// news of Хабар (Living Muslim News) and posts of Living Muslim (Марьям Катиба and the team), newest first.
// The data is the same as before (supabase/posts.sql, katiba.sql, khabar.sql); only the place changed.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { IcT } from './LIcon';
import { _t, _tj } from '../i18n';
import { usePosts, postSeen, markPostSeen, type Post } from '../posts';
import { PostFeed } from './Posts';
import { useSec } from '../usage';
import { upostHandOver, useUPostsReady, useUPosts } from '../userPosts';
import { ComposeBar, UPostCompose, UPostCard } from './UserPosts';
import { IntentsFeed } from './Person';
import { intentsFeed, type FeedItem } from '../person';
import { cloudMe, ensureMe } from '../cloud';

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

type Only = 'all' | 'news' | 'team' | 'people' | 'seek';

export function CircleFeed({ api, postsOn, newsOnly, strip, personOn, openOn, onSeekers, onTogether, me, sister, onReply }: {
  api: FeedApi; postsOn: boolean; newsOnly: boolean; strip: ReactNode; personOn: boolean; openOn: boolean;
  onSeekers: () => void; onTogether: () => void;
  me?: { name: string; color: string; avatarUrl: string }; sister: boolean; onReply: (code: string) => void;
}) {
  useSec('feed');
  const [only, setOnly] = useState<Only>(newsOnly ? 'news' : 'all');
  // posts of every person (06.12, supabase/user-posts.sql)
  const upOn = useUPostsReady();
  const ups = useUPosts(upOn);
  const [compose, setCompose] = useState<null | { photo: boolean }>(null);
  // «Кто что ищет» is a filter of the feed now (06.12, Ильгиз: the line on top took room); the number = new in 24 h
  const [seek, setSeek] = useState<FeedItem[] | null>(null);
  useEffect(() => { if (personOn) intentsFeed().then(setSeek); }, [personOn]);
  const seekNew = (seek ?? []).filter((x) => Date.now() - Date.parse(x.updated) < 86400000).length;
  const [sent, setSent] = useState('');
  const people = (ups.list ?? []).map((p) => ({ key: `u${p.id}`, at: p.at, node: <UPostCard key={`u${p.id}`} p={p} onChange={ups.patch} onGone={() => ups.drop(p.id)} onReply={onReply} /> }));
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
      {postsOn && (hasNews || people.length > 0 || personOn || only !== 'all') && (
        <div className="wa-filt cf-only">
          <button type="button" aria-pressed={only === 'all'} onClick={() => setOnly('all')}>{_t("Всё")}</button>
          {(hasNews || only === 'news') && <button type="button" aria-pressed={only === 'news'} onClick={() => setOnly('news')}>{_t("Новости")}</button>}
          {upOn && <button type="button" aria-pressed={only === 'people'} onClick={() => setOnly('people')}>{_t("Люди")}</button>}
          {personOn && <button type="button" className="cf-seekf" aria-pressed={only === 'seek'} onClick={() => setOnly('seek')}>{_t("Ищут")}{seekNew > 0 && <em>{seekNew}</em>}</button>}
          <button type="button" aria-pressed={only === 'team'} onClick={() => setOnly('team')}>Living Muslim</button>
        </div>
      )}
      {only === 'seek' ? <IntentsFeed items={seek} /> : only === 'people' ? (
        <div className="ps-feed">
          {ups.list === null && <p className="tiny oc-pad">{_t("Загружаю…")}</p>}
          {ups.list && !people.length && <p className="tiny oc-pad ps-empty">{_t("Пока никто не поделился. Будь первым: нажми «Чем поделишься?».")}</p>}
          {people.map((r) => r.node)}
        </div>
      ) : postsOn ? <PostFeed code={null} api={api} place={only === 'all' ? undefined : (only as 'news' | 'team')} seenKey={only === 'news' ? 'news' : 'common'} empty={empty} extra={only === 'all' ? people : undefined} />
        : <p className="tiny oc-pad">{_t("Лента появится, когда заработают посты.")}</p>}
      {compose && <UPostCompose photoFirst={compose.photo} sister={sister} onClose={() => setCompose(null)}
        onDone={(st, id) => {
          ups.load();
          if (st === 'ok') { setSent(_t("Пост опубликован для всех.")); setTimeout(() => setSent(''), 6000); return; }
          if (st !== 'review') { setSent(_t("Пост опубликован в твоих кругах.")); setTimeout(() => setSent(''), 6000); return; }
          // «Все в Living Muslim»: Мухтасиб reads it now; clean → for everyone in seconds
          setSent(_t("Пост опубликован в твоих кругах. Мухтасиб проверяет его для всех…"));
          upostHandOver(id).then((ok) => { ups.load(); setSent(ok ? _t("Пост опубликован для всех.") : _t("Пост опубликован в твоих кругах. Для всех он появится после проверки командой.")); setTimeout(() => setSent(''), 6000); });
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
