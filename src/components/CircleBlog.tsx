// «Living Muslim Блог» in «Круг» (22.12.2026, Ильгиз): the card of an article in «Лента», the filter «Блог»,
// the pinned row next to Living Muslim News, and the article itself opened over the app. Data: src/blogFeed.ts.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './LIcon';
import { _t, _tj, LANG } from '../i18n';
import { type BlogItem, type BlogApi } from '../blogFeed';
import { useNear } from '../near';

const NAME = LANG === 'en' ? 'Living Muslim Blog' : 'Living Muslim Блог';

function dayOf(d: string) {
  const day = new Date(`${d}T12:00:00`);
  const n = Math.round((new Date(new Date().toDateString()).getTime() - new Date(day.toDateString()).getTime()) / 86400000);
  if (n === 0) return _t("сегодня");
  if (n === 1) return _t("вчера");
  return day.toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short' });
}
/** The picture of an article; the photo is asked for only when it gets close to the screen. */
function Cover({ a, cls, children }: { a: BlogItem; cls: string; children?: ReactNode }) {
  const [ref, near] = useNear<HTMLSpanElement>();
  return <span ref={ref} className={cls} style={{ background: !a.img ? a.cover : near ? `url("${a.img}") center/cover` : 'var(--surface-2)' }}>{children}</span>;
}

function Mark({ size = 38 }: { size?: number }) {
  return (
    <span className="cb-mark" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6.5C10 5 7 4.6 3.5 5v13c3.5-.4 6.5 0 8.5 1.5 2-1.5 5-1.9 8.5-1.5V5C17 4.6 14 5 12 6.5zM12 6.5v13" /></svg>
    </span>
  );
}

const share = (a: BlogItem) => {
  const url = location.origin + a.u;
  if (navigator.share) navigator.share({ title: a.t, url }).catch(() => {});
  else navigator.clipboard?.writeText(`${a.t}\n${url}`).then(() => alert(_t("Ссылка на статью скопирована.")), () => {});
};

/** The phone's «Back» closes the overlay (one history step per overlay; the article page itself adds none, scripts/blog.mjs). */
function useOverlayBack(open: boolean, close: () => void) {
  const fn = useRef(close); fn.current = close;
  useEffect(() => {
    if (!open) return;
    history.pushState({ lmBlog: 1 }, '');
    const f = (e: Event) => { e.stopImmediatePropagation(); fn.current(); };
    window.addEventListener('popstate', f, true);
    return () => window.removeEventListener('popstate', f, true);
  }, [open]);
}

type Reading = { a: BlogItem; talk?: boolean };

/** The article page of the site over the app; it hides its own header and footer in here (class inapp in scripts/blog.mjs). */
function Reader({ r }: { r: Reading }) {
  const [ready, setReady] = useState(false);
  return createPortal(
    <div className="cb-read" role="dialog" aria-label={r.a.t}>
      <div className="wa-ibar">
        <button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button>
        <b>{NAME}</b>
        <button type="button" className="cb-share" onClick={() => share(r.a)}>{_t("Поделиться")}</button>
      </div>
      {!ready && <p className="tiny oc-pad">{_t("Загружаю…")}</p>}
      <iframe title={r.a.t} src={`${r.a.u}${r.talk ? '#comments' : ''}`} onLoad={() => setReady(true)} />
    </div>, document.body);
}

export function BlogCard({ a, onRead }: { a: BlogItem; onRead: (r: Reading) => void }) {
  return (
    <article className="ps-card cb-card">
      <header className="ps-by">
        <Mark />
        <span><b>{NAME}</b><small>{dayOf(a.d)} · {_tj("читать {0} мин", a.min)}</small></span>
      </header>
      <button type="button" className="cb-open" onClick={() => onRead({ a })}>
        <Cover a={a} cls="cb-cov">{a.tag && <em>{a.tag}</em>}</Cover>
        <b>{a.t}</b>
        <span className="cb-s">{a.s}</span>
      </button>
      <button type="button" className="ps-link cb-go" onClick={() => onRead({ a })}><span>{_t("Читать статью")}</span><span>›</span></button>
      <div className="ps-rx">
        <button type="button" onClick={() => onRead({ a, talk: true })}>{_t("Обсудить")}</button>
        <button type="button" onClick={() => share(a)}>{_t("Поделиться")}</button>
      </div>
    </article>
  );
}

/** The newest article large, the rest as a list. */
function BlogItems({ list, onRead }: { list: BlogItem[]; onRead: (r: Reading) => void }) {
  if (!list.length) return <p className="tiny oc-pad ps-empty">{_t("Скоро здесь появятся статьи.")}</p>;
  return (
    <div className="ps-feed">
      <BlogCard a={list[0]} onRead={onRead} />
      {list.slice(1).map((a) => (
        <button key={a.u} type="button" className="ps-card cb-li" onClick={() => onRead({ a })}>
          <Cover a={a} cls="cb-th" />
          <span>{a.tag && <em>{a.tag}</em>}<b>{a.t}</b><small>{dayOf(a.d)} · {_tj("{0} мин", a.min)}</small></span>
        </button>
      ))}
    </div>
  );
}

/** Opens articles from a place: read(…) and the node to render. */
export function useReader() {
  const [r, read] = useState<Reading | null>(null);
  useOverlayBack(Boolean(r), () => read(null));
  return { read, node: r ? <Reader r={r} /> : null };
}

/** The filter «Блог» of the feed. */
export function BlogFeed({ api, onRead }: { api: BlogApi; onRead: (r: Reading) => void }) {
  return <BlogItems list={api.list} onRead={onRead} />;
}

/** The row «Living Muslim Блог» right after Living Muslim News; opens the list of articles over the page. */
export function BlogRow({ api, card }: { api: BlogApi; card?: boolean }) {
  const [open, setOpen] = useState(false);
  const [r, setR] = useState<Reading | null>(null);
  // one listener for both layers: «Back» closes the article first, then the list
  const top = useRef<() => void>(() => {});
  top.current = () => (r ? setR(null) : setOpen(false));
  useEffect(() => {
    if (!open) return;
    history.pushState({ lmBlog: 1 }, '');
    const f = (e: Event) => { e.stopImmediatePropagation(); top.current(); };
    window.addEventListener('popstate', f, true);
    return () => window.removeEventListener('popstate', f, true);
  }, [open]);
  const { list, see } = api;
  useEffect(() => { if (open) see(); }, [open, see]);
  const read = (x: Reading) => { history.pushState({ lmBlog: 2 }, ''); setR(x); };
  const last = list[0];
  if (!last) return null;
  return (
    <>
      <button type="button" className={`wa-row oc-pinrow lm-main${card ? ' lm-newscard' : ''}`} onClick={() => setOpen(true)} aria-label={_tj("{0}, закреплён", NAME)}>
        <span className="wa-av oc-cav"><Mark size={44} /></span>
        <span className="wa-rt">
          <span className="wa-l1"><b>{NAME}</b><em className="lm-pin" aria-hidden="true"><Ic e="📌" /></em><time className={api.fresh ? 'new' : ''}>{dayOf(last.d)}</time></span>
          <span className="wa-l2"><span>{last.t}</span>{api.fresh > 0 && <em>{api.fresh}</em>}</span>
        </span>
      </button>
      {open && createPortal(
        <div className="lm-newsov">
          <div className="page oc-page">
            <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button><b>{NAME}</b></div>
            <p className="oc-sub">{_t("Статьи о намазе, Коране, Рамадане и жизни мусульманина. Коротко, по делу и с источниками.")}</p>
            <BlogItems list={list} onRead={read} />
          </div>
        </div>, document.body)}
      {r && <Reader r={r} />}
    </>
  );
}
