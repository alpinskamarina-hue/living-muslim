// Overlays of the feed, opened from anywhere by the events of src/social.ts (24.12.2026): a post with its comments,
// «Поделиться», an article, photos full screen, a short note at the bottom. Mounted once in App.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './LIcon';
import { _t, _tj } from '../i18n';
import { avatarUrl } from '../avatar';
import { openPerson, personOk } from '../person';
import { useLayer } from '../layer';
import { cmSeen } from '../cmNew';
import { postsGet, type Post } from '../posts';
import { cloudMe, cloudRpc } from '../cloud';
import { savedGender } from '../openCircles';
import type { UPost } from '../userPosts';
import { openPostParam, socAdd, socChanged, socHandOver, socOpen, socReady, socSet, useSocReady, type SocComment, type SocEvent, type SocKind, type SocPost } from '../social';
import { UPostCard, Face, when } from './UserPosts';
import { canShare, PostCard } from './Posts';
import { ShareSheet } from './ShareSheet';
import { Reader } from './CircleBlog';

const StoryOne = lazy(() => import('./Stories').then((m) => ({ default: m.StoryOne })));

const ADD_ERR: Record<string, string> = {
  empty: _t("Напиши пару слов."),
  long: _t("Не больше 1 000 знаков."),
  often: _t("Слишком много комментариев подряд. Попробуй через час."),
  link: _t("Под этим постом ссылки и ники нельзя: его видят все."),
  off: _t("Комментарии к этому посту выключены."),
  gone: _t("Этот пост удалён или закрыт для тебя."),
  muted: _t("Сейчас ты не можешь писать комментарии."),
  auth: _t("Сначала войди в приложение."),
};

/** Before post-social.sql is run: the post alone, found in the feeds. */
async function findPost(k: SocKind, id: number): Promise<SocPost | null | undefined> {
  if (await socReady()) return socOpen(k, id);
  if (k === 'p') { const l = await postsGet(null, null, 60); if (!l) return undefined; const post = l.posts.find((p) => p.id === id); return post ? { post, can: false, boss: l.can, cms: [] } : null; }
  const me = cloudMe();
  const l = await cloudRpc<{ posts: UPost[] } | null>('lm_upost_feed', { p_uid: me?.uid ?? null, p_token: me?.token ?? null, p_gender: savedGender(), p_limit: 100 }).catch(() => undefined);
  if (l === undefined) return undefined;
  const post = l?.posts.find((p) => p.id === id);
  return post ? { post, can: false, boss: false, cms: [] } : null;
}

function Comment({ c, sub, onReply, onDone }: { c: SocComment; sub?: boolean; onReply: (c: SocComment) => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [lk, setLk] = useState({ n: c.n, my: c.my });
  useEffect(() => { setLk({ n: c.n, my: c.my }); }, [c.n, c.my]);
  if (c.del) return <div className="soc-c gone"><p>{_t("Комментарий удалён")}</p></div>;
  const who = !c.mine && personOk() ? () => openPerson(c.uid) : undefined;
  const like = async () => { setLk((x) => ({ n: x.n + (x.my ? -1 : 1), my: !x.my })); if (!(await socSet(c.id, 'like'))) setLk({ n: c.n, my: c.my }); };
  return (
    <div className={`soc-c${sub ? ' sub' : ''}`} data-cm={c.id}>
      <span className="soc-face" onClick={who}><Face name={c.by} color={c.color} size={sub ? 28 : 32} url={c.avatar || c.pic ? avatarUrl(c.avatar ?? undefined, c.avatar?.c || c.color || '#2f7f7a', c.pic || '') : ''} /></span>
      <div>
        <b onClick={who}>{c.by || _t("Участник")} <small>{when(c.at)}</small></b>
        <p>{sub && c.to && <em>{c.to}, </em>}{c.body}</p>
        {c.wait && <small className="soc-wait">{_t("Мухтасиб проверяет. Пока видишь только ты.")}</small>}
        {note && <small className="soc-wait">{note}</small>}
        <span className="soc-acts">
          {!c.wait && <button type="button" onClick={() => onReply(c)}>{_t("Ответить")}</button>}
          {!c.mine && !note && <button type="button" onClick={async () => { if (!confirm(_t("Пожаловаться на комментарий? Команда посмотрит."))) return; setNote((await socSet(c.id, 'report')) ? _t("Спасибо, жалоба отправлена.") : _t("Нет связи. Попробуй ещё раз")); }}>{_t("Пожаловаться")}</button>}
          {c.can && <button type="button" onClick={async () => { if (!confirm(_t("Удалить комментарий?"))) return; if (await socSet(c.id, 'del')) onDone(); else setNote(_t("Нет связи. Попробуй ещё раз")); }}>{_t("Удалить")}</button>}
        </span>
      </div>
      {!c.wait && <button type="button" className={`soc-cl${lk.my ? ' on' : ''}`} aria-pressed={lk.my} aria-label={_t("Нравится")} onClick={() => void like()}><Ic e="heart" />{lk.n > 0 && <span>{lk.n}</span>}</button>}
    </div>
  );
}

function PostView({ k, id, write, onClose }: { k: SocKind; id: number; write?: boolean; onClose: () => void }) {
  useLayer(true, onClose);
  const soc = useSocReady();
  const [d, setD] = useState<SocPost | null | undefined>(undefined);
  const [bad, setBad] = useState(false);
  const [text, setText] = useState('');
  const [to, setTo] = useState<SocComment | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const ta = useRef<HTMLTextAreaElement>(null);
  const load = useCallback(async () => {
    const r = await findPost(k, id);
    setBad(r === undefined);
    if (r === undefined) return; // no connection: keep what is on the screen
    setD(r);
    if (r) socChanged(k, id, r.post);
    const code = k === 'p' ? (r?.post as Post | undefined)?.code : null;
    if (code) void cmSeen(code, id, Math.max(0, ...r!.cms.map((c) => c.id)));
  }, [k, id]);
  useEffect(() => {
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { if (write && d) ta.current?.focus(); }, [write, Boolean(d)]); // eslint-disable-line react-hooks/exhaustive-deps
  const post = d?.post;
  const change = (p: UPost | Post) => { setD((x) => (x ? { ...x, post: p } : x)); socChanged(k, id, p); };
  const send = async () => {
    const b = text.trim();
    if (!b || busy) return;
    setBusy(true); setMsg('');
    const r = await socAdd(k, id, b, to?.id ?? null);
    if (r.r !== 'ok') { setBusy(false); setMsg(ADD_ERR[r.r] ?? _t("Не отправилось. Проверь интернет и попробуй ещё раз.")); return; }
    setText(''); setTo(null);
    if (ta.current) ta.current.style.height = '';
    await load();
    setBusy(false);
    setTimeout(() => document.querySelector(`[data-cm="${r.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
    if (r.status === 'review' && r.id) { await socHandOver(r.id); await load(); }
  };
  const reply = (c: SocComment) => { setTo(c); ta.current?.focus(); };
  const cms = d?.cms ?? [];
  const ids = new Set(cms.map((c) => c.id));
  const tops = cms.filter((c) => !c.parent || !ids.has(c.parent));
  const by = post && k === 'u' ? (post as UPost).by : '';
  return createPortal(
    <div className="soc-view" role="dialog" aria-label={_t("Комментарии")}>
      <div className="wa-ibar soc-bar">
        <button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button>
        <span><b>{post && k === 'u' && (post as UPost).art ? _t("Статья") : soc ? _t("Комментарии") : _t("Пост")}</b>{by && <small>{post && (post as UPost).art ? by : _t("пост · {0}", by)}</small>}</span>
      </div>
      <div className="soc-scroll"><div className="soc-col">
        {d === undefined && (bad ? <p className="soc-note">{_t("Нет связи.")} <button type="button" className="link-btn" onClick={() => void load()}>{_t("Повторить")}</button></p> : <p className="tiny oc-pad">{_t("Загружаю…")}</p>)}
        {d === null && <p className="soc-note">{_t("Этот пост удалён или закрыт для тебя.")}</p>}
        {post && (k === 'u'
          ? <UPostCard p={post as UPost} onChange={change} onGone={() => { socChanged(k, id, null); history.back(); }} talk={() => ta.current?.focus()} />
          : <PostCard p={post as Post} boss={Boolean(d?.boss)} react={Boolean(cloudMe()) || !(post as Post).code} share={canShare(post as Post)} onChange={(p) => (p ? change(p) : void load())} talk={() => ta.current?.focus()} />)}
        {tops.map((c) => (
          <div key={c.id} className="soc-th">
            <Comment c={c} onReply={reply} onDone={() => void load()} />
            {cms.filter((x) => x.parent === c.id).map((x) => <Comment key={x.id} c={x} sub onReply={reply} onDone={() => void load()} />)}
          </div>
        ))}
        {soc && d?.can && !cms.length && <p className="soc-note">{_t("Пока нет комментариев. Напиши первым.")}</p>}
        {soc && d && !d.can && <p className="soc-note">{k === 'u' ? _t("Автор выключил комментарии к этому посту.") : _t("Комментировать могут участники круга.")}</p>}
      </div></div>
      {soc && d?.can && (
        <div className="soc-in"><div className="soc-col">
          {to && <p className="soc-re"><span>{_tj("Ответ · {0}", to.by)}</span><button type="button" aria-label={_t("Отмена")} onClick={() => setTo(null)}><Ic e="✕" /></button></p>}
          {msg && <p className="uo-msg" role="status">{msg}</p>}
          <div className="soc-in-r">
            <textarea ref={ta} rows={1} maxLength={1000} value={text} placeholder={_t("Написать комментарий…")} aria-label={_t("Написать комментарий…")}
              onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(130, e.target.scrollHeight + 2)}px`; }} />
            <button type="button" aria-label={_t("Отправить")} disabled={busy || !text.trim()} onClick={() => void send()}><Ic e="send" /></button>
          </div>
        </div></div>
      )}
    </div>, document.body);
}

/** Photos full screen: swipe left and right. */
function Viewer({ urls, i, onClose }: { urls: string[]; i: number; onClose: () => void }) {
  useLayer(true, onClose);
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(i);
  useEffect(() => { const b = box.current; if (b) b.scrollLeft = i * b.clientWidth; }, [i]);
  const go = (n: number) => { const b = box.current; if (b) b.scrollTo({ left: Math.max(0, Math.min(urls.length - 1, n)) * b.clientWidth, behavior: 'smooth' }); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') history.back(); else if (e.key === 'ArrowRight') go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });
  return createPortal(
    <div className="soc-full" role="dialog" aria-label={_t("Фото")}>
      <div ref={box} className="soc-full-in" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{urls.map((u) => <div key={u}><img src={u} alt="" /></div>)}</div>
      <button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button>
      {urls.length > 1 && <span>{at + 1} / {urls.length}</span>}
    </div>, document.body);
}

type Open = Exclude<SocEvent, { a: 'toast' }> & { key: number };
export function SocialHost() {
  const [list, setList] = useState<Open[]>([]);
  const [note, setNote] = useState('');
  const n = useRef(0);
  useEffect(() => {
    let t = 0;
    const f = (e: Event) => {
      const d = (e as CustomEvent<SocEvent>).detail;
      e.preventDefault(); // tells say() that somebody heard it
      if (d.a === 'toast') { setNote(d.t); clearTimeout(t); t = window.setTimeout(() => setNote(''), 4500); return; }
      setNote(''); // a hint must not lie over the buttons of a sheet
      setList((l) => [...l, { ...d, key: ++n.current }]);
    };
    window.addEventListener('lm-soc', f);
    // a link to a post: a notification, a messenger
    try {
      const u = new URL(location.href);
      if (openPostParam(u.searchParams.get('post'))) { u.searchParams.delete('post'); history.replaceState(history.state, '', u.toString()); }
    } catch { /* */ }
    return () => { window.removeEventListener('lm-soc', f); clearTimeout(t); };
  }, []);
  // a profile opened from a comment stands above these overlays (styles.css body.soc-on .pp)
  const deep = list.some((x) => x.a === 'post');
  useEffect(() => { document.body.classList.toggle('soc-on', deep); return () => document.body.classList.remove('soc-on'); }, [deep]);
  const close = (key: number) => setList((l) => l.filter((x) => x.key !== key));
  return (
    <>
      {list.map((x) => (x.a === 'post' ? <PostView key={x.key} k={x.k} id={x.id} write={x.write} onClose={() => close(x.key)} />
        : x.a === 'share' ? createPortal(<ShareSheet it={x.it} onClose={() => { close(x.key); x.it.onClose?.(); }} />, document.body, String(x.key))
          : x.a === 'story' ? createPortal(<Suspense fallback={null}><StoryOne id={x.id} onClose={() => close(x.key)} /></Suspense>, document.body, String(x.key))
          : x.a === 'view' ? <Viewer key={x.key} urls={x.urls} i={x.i} onClose={() => close(x.key)} />
            : <Article key={x.key} u={x.u} h={x.h} talk={x.talk} onClose={() => close(x.key)} />))}
      {note && createPortal(<p className="soc-toast" role="status">{note}</p>, document.body)}
    </>
  );
}
function Article({ u, h, talk, onClose }: { u: string; h: string; talk?: boolean; onClose: () => void }) {
  useLayer(true, onClose);
  return <Reader r={{ a: { u, t: h, s: '', d: '', tag: '', img: '', cover: 'linear-gradient(135deg, #0f5132, #1f7a4d)', min: 0 }, talk }} />;
}
