// Posts from every person in «Лента» (06.12.2026): the line «Чем поделишься?», the «Новый пост» sheet and one post card.
// Data: src/userPosts.ts, supabase/user-posts.sql.
import { useEffect, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, LANG } from '../i18n';
import { NickLine } from './NickTake';
import { ProgBar } from './Prog';
import { myCircles, ensureMe, signupName, cloudMe, isDm } from '../cloud';
import { avatarUrl } from '../avatar';
import { SocRow, WhoSheet } from './SocRow';
import { ArticleView, PostExtras } from './PostFiles';
import { PostCompose } from './PostCompose';
import { fileUrl, openPost, openShare, socOpen, useShareAll, useSocChanges, useSocReady, type ShareItem } from '../social';
import { useLayer } from '../layer';
import { openPerson, personOk } from '../person';
import { RxRow, rxAbout } from './Reactions';
import { plural } from '../dates';
import { fromLabel } from '../translate';
import { ART_MAX, ART_MIN, ccName, postSeenBy, upostArticle, usePostTr } from '../world';
import { useNear } from '../near';
import { shrinkPhoto } from '../posts';
import { upostAdd, upostHandOver, upostPhoto, upostReact, upostReport, upostSet, type UPost } from '../userPosts';

export const MIXED_OK = new Set(['sisters', 'family']);

export function when(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return _t("только что");
  if (m < 60) return _tj("{0} мин", m);
  if (m < 24 * 60) return _tj("{0} ч", Math.floor(m / 60));
  return new Date(iso).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short' });
}

export function Face({ name, color, url, size = 34 }: { name: string; color: string | null; url: string; size?: number }) {
  return url ? <img className="up-face" src={url} alt="" style={{ width: size, height: size }} />
    : <i className="up-face" style={{ width: size, height: size, background: color || '#2f7f7a' }}>{(name || '?').trim().charAt(0).toUpperCase()}</i>;
}

/** The line under the stories: my face, «Чем поделишься?», a photo button. */
export function ComposeBar({ me, sister, onOpen }: { me: { name: string; color: string; avatarUrl: string } | undefined; sister: boolean; onOpen: (photo: boolean) => void }) {
  return (
    <div className="up-bar">
      <Face name={me?.name || _t("Я")} color={me?.color || '#11553a'} url={me?.avatarUrl || ''} />
      <button type="button" className="up-bar-t" onClick={() => onOpen(false)}>{sister ? _t("Чем поделишься с сёстрами?") : _t("Чем поделишься?")}</button>
      <button type="button" className="up-bar-ph" aria-label={_t("Пост с фото")} onClick={() => onOpen(true)}><Ic e="camera" /></button>
    </div>
  );
}

export const ERR: Record<string, string> = {
  empty: _t("Напиши хотя бы пару слов."),
  long: _t("Не больше 1 000 знаков."),
  often: _t("Не больше 3 постов в день. Следующий можно завтра."),
  link: _t("В постах для всех ссылки и ники нельзя. Их можно в посте для своих кругов."),
  circles: _t("Выбери хотя бы один круг."),
  photo: _t("Фото не подошло. Попробуй другое (JPEG или PNG)."),
  auth: _t("Сначала войди в приложение."),
};

type ComposeProps = { photoFirst: boolean; sister: boolean; onClose: () => void; onDone: (status: string, id: number) => void };
/** «Новый пост» with attachments (PostCompose.tsx) once post-social.sql is run, with one photo before that. */
export function UPostCompose(p: ComposeProps) { const [rich] = useState(useSocReady()); return rich ? <PostCompose {...p} /> : <OldCompose {...p} />; }

/** «Новый пост»: text up to 1000, one photo; «Мои круги» (at once) or «Всему миру» (Мухтасиб reads it in seconds; doubt → the owner). */
function OldCompose({ photoFirst, sister, onClose, onDone }: ComposeProps) {
  const circles = myCircles().filter((c) => !isDm(c.code));
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<{ mime: string; b64: string; url: string } | null>(null);
  const [all, setAll] = useState(false);
  const [pick, setPick] = useState<Record<string, boolean>>(() => Object.fromEntries(circles.map((c) => [c.code, true])));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const fileId = 'up-file';
  useLayer(true, onClose);
  useEffect(() => { if (photoFirst) setTimeout(() => document.getElementById(fileId)?.click(), 150); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // a sister's photo goes only to sisters' and family circles unless she ticks another herself
  const okFor = (code: string) => !(sister && photo) || MIXED_OK.has(circles.find((c) => c.code === code)?.kind ?? '');
  const on = (code: string) => (touched[code] ? !!pick[code] : !!pick[code] && okFor(code));
  const chosen = circles.filter((c) => on(c.code)).map((c) => c.code);
  const send = async () => {
    if (busy) return;
    setBusy(true); setMsg('');
    if (!cloudMe()) await ensureMe(signupName());
    setUp(null);
    const r = await upostAdd(body.trim(), chosen, all, photo ? { mime: photo.mime, b64: photo.b64 } : null, photo ? setUp : undefined);
    setBusy(false); setUp(null);
    if (r.r === 'ok') { onDone(r.status || 'live', r.id ?? 0); history.back(); return; }
    setMsg(ERR[r.r] ?? _t("Не получилось. Проверь интернет и попробуй ещё раз."));
  };
  const ready = (body.trim().length >= 2 || !!photo) && (chosen.length > 0 || all);
  return (
    <div className="up-new" role="dialog" aria-label={_t("Новый пост")}>
      <div className="up-hd">
        <button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button>
        <b>{_t("Новый пост")}</b>
        <button type="button" className="up-go" disabled={!ready || busy} onClick={send}>{busy ? (up != null && up < 1 ? _t("Отправляю… {0}%", Math.round(up * 100)) : _t("Отправляю…")) : _t("Опубликовать")}</button>
      </div>
      {busy && up != null && photo && <ProgBar frac={up} left={_t("фото уходит на сервер")} cls="up-pg" />}
      <div className="up-body">
        <textarea className="up-ta" rows={6} maxLength={1000} value={body} autoFocus={!photoFirst} onChange={(e) => setBody(e.target.value)}
          placeholder={_t("Поделись: что получилось, что ищешь, совет, радость…")} />
        {photo && <div className="up-prev"><img src={photo.url} alt="" /><button type="button" onClick={() => setPhoto(null)} aria-label={_t("Убрать фото")}><Ic e="✕" /></button></div>}
        <div className="up-att">
          <label className="up-chip" htmlFor={fileId}><Ic e="camera" cls="lead" />{photo ? _t("Другое фото") : _t("Фото")}</label>
          <span className="up-count">{body.length} / 1000</span>
        </div>
        <input id={fileId} type="file" accept="image/*" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (!f) return;
          const p = await shrinkPhoto(f);
          if (p) setPhoto(p); else setMsg(ERR.photo);
        }} />
        <NickLine where="post" />
        <p className="up-lbl">{_t("Кому показать")}</p>
        <div className="up-aud">
          <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>
            <i /><span><b>{_t("Мои круги")}</b><small>{_t("видят сразу")}</small></span>
          </button>
          <button type="button" aria-pressed={all} onClick={() => setAll(true)}>
            <i /><span><b>{_t("Всему миру")}</b><small>{_t("твои круги видят сразу, остальные после проверки Мухтасибом, обычно до минуты")}</small></span>
          </button>
        </div>
        {circles.length > 0 && (
          <div className="up-cks">
            {circles.map((c) => (
              <label key={c.code} className="st-ck">
                <input type="checkbox" checked={on(c.code)} onChange={(e) => { setPick({ ...pick, [c.code]: e.target.checked }); setTouched({ ...touched, [c.code]: true }); }} />
                <span>{c.title}</span>
                {!okFor(c.code) && <small className="st-lock">{_t("фото сестёр сюда не идёт само")}</small>}
              </label>
            ))}
          </div>
        )}
        {!circles.length && !all && <p className="up-hint">{_t("У тебя пока нет своих кругов. Выбери «Всему миру» или вступи в круг.")}</p>}
        {sister && photo && all && <p className="up-hint">{_t("Пост сестры с фото для всех увидят только сёстры.")}</p>}
        <p className="up-hint">{_t("До 3 постов в день. Без рекламы и фетв. В постах для всех без ссылок и ников.")}</p>
        {msg && <p className="uo-msg" role="status">{msg}</p>}
      </div>
    </div>
  );
}

function Photo({ id }: { id: number }) {
  const [src, setSrc] = useState<string | null>(null);
  const [ref, near] = useNear<HTMLSpanElement>();
  useEffect(() => { if (!near) return; let on = true; upostPhoto(id).then((s) => { if (on) setSrc(s); }); return () => { on = false; }; }, [id, near]);
  return src ? <img className="ps-img" src={src} alt="" loading="lazy" /> : <span ref={ref} className="ps-img ps-img0" />;
}

/** What goes out by «Поделиться». A post written for circles goes only to them; its author may open it further (wide). null = nowhere to share it. */
export function upostShareItem(p: UPost, wide = false): ShareItem | null {
  const open = p.aud === 'all' && p.status === 'ok';
  const own = wide && p.mine && p.aud === 'circles' && !p.hidden;
  if (!open && !own && !p.in.length) return null;
  // someone's «look at this» without a word of their own: the article itself goes on, not the post around it
  if (open && p.sh && !p.sh.gone && p.sh.k === 'b' && p.sh.u && !p.body.trim()) return { k: 'b', u: p.sh.u, from: LANG === 'en' ? 'Living Muslim Blog' : 'Living Muslim Блог', h: p.sh.h || '', url: location.origin + p.sh.u };
  const ph = p.files?.find((f) => f.kind === 'photo');
  return { k: 'u', id: p.id, from: p.art ? _t("Статья · {0}", p.by || _t("Участник")) : _t("Пост · {0}", p.by || _t("Участник")), h: p.t || p.body.replace(/\s+/g, ' ').trim(), pic: p.photo ? () => upostPhoto(p.id) : ph ? () => fileUrl(ph.id) : undefined,
    mine: p.mine && open, own: own || undefined, priv: own || undefined, only: open || own ? undefined : p.in.map((c) => c.code), url: own ? null : `${location.origin}/app/?post=u${p.id}` };
}

/** Changing my post; an article is fetched whole first, the feed has only its beginning. */
function EditPost({ p, onClose, onChange, onFail }: { p: UPost; onClose: () => void; onChange: (p: UPost) => void; onFail: (t: string) => void }) {
  const [d, setD] = useState<{ t: string; b: string } | null>(p.cut ? null : { t: p.t ?? '', b: p.body });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!p.cut) return; let on = true; void socOpen('u', p.id).then((r) => { if (!on) return; const x = r?.post as UPost | undefined; if (x) setD({ t: x.t ?? '', b: x.body }); else { onClose(); onFail(_t("Нет связи. Попробуй ещё раз")); } }); return () => { on = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <p className="tiny oc-pad">{_t("Загружаю…")}</p>;
  const again = p.aud === 'all' && p.status === 'ok';
  const save = async () => {
    setBusy(true);
    const ok = p.art ? await upostArticle(p.id, d.t, d.b) : await upostSet(p.id, 'edit', d.b);
    setBusy(false);
    if (!ok) { onFail(ERR.link); return; }
    const b = d.b.trim(), now: UPost = { ...p, ...(p.art ? { t: d.t.trim() } : {}), body: b, len: b.length, cut: false, edited: true, status: again ? 'review' : p.status };
    onChange(now); onClose();
    if (again) void upostHandOver(p.id).then((r) => { if (r === 'ok') onChange({ ...now, status: 'ok' }); });
  };
  return (
    <div className="ps-edit">
      {p.art && <input className="up-title" value={d.t} maxLength={160} aria-label={_t("Заголовок")} onChange={(e) => setD({ ...d, t: e.target.value })} />}
      <textarea value={d.b} rows={p.art ? 12 : 4} maxLength={p.art ? ART_MAX : 1000} onChange={(e) => setD({ ...d, b: e.target.value })} />
      {again && <p className="tiny">{_t("После изменения пост снова проверит Мухтасиб, обычно до минуты.")}</p>}
      <div className="oc-row">
        <button type="button" className="ghost-btn" onClick={onClose}>{_t("Отмена")}</button>
        <button type="button" className="pri-btn" disabled={busy || d.b.trim().length < (p.art ? ART_MIN : 2) || Boolean(p.art && d.t.trim().length < 2)} onClick={() => void save()}>{_t("Сохранить")}</button>
      </div>
    </div>
  );
}

/** One post of a person. Where it comes from (the author's country / «из круга «Братья»»), my own: «На проверке», how many saw it, edit, delete.
 *  talk = the comments of this post are already on the screen (SocialHost.tsx): 💬 goes to the field, an article is open whole. */
export function UPostCard({ p, onChange, onGone, onReply, talk }: { p: UPost; onChange: (p: UPost) => void; onGone: () => void; onReply?: (code: string) => void; talk?: () => void }) {
  const soc = useSocReady() && p.cmn !== undefined;
  useSocChanges('u', (id, x) => { if (id !== p.id || talk) return; if (x) onChange(x as UPost); else onGone(); });
  const shareIt = upostShareItem(p, useShareAll());
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState(false);
  const [note, setNote] = useState('');
  const [who, setWho] = useState(false);
  const [orig, setOrig] = useState(false);
  const [ref, near] = useNear<HTMLElement>();
  const world = p.aud === 'all' && p.status === 'ok';
  // seen = more than half of it (or of the screen) stood in sight for a second
  useEffect(() => {
    const el = ref.current;
    if (!el || !world || p.mine || typeof IntersectionObserver === 'undefined') return;
    let t = 0;
    const io = new IntersectionObserver(([e]) => {
      clearTimeout(t);
      if (e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= innerHeight / 2)) t = window.setTimeout(() => { postSeenBy(p.id); io.disconnect(); }, 1000);
    }, { threshold: [0, 0.25, 0.5, 0.75] });
    io.observe(el);
    return () => { clearTimeout(t); io.disconnect(); };
  }, [p.id, p.mine, world, ref]);
  const whole = Boolean(talk) || !p.art;
  const tr = usePostTr(p, near, !whole);
  const src = p.aud === 'all' ? ccName(p.cc) : p.in.length ? _tj("из круга «{0}»", p.in[0].title) : _t("мои круги");
  const react = async (e: string) => { const r = await upostReact(p.id, e); if (r) onChange(r); };
  const status = p.mine && p.aud === 'all'
    ? p.status === 'review' ? (p.circles?.length ? _t("⏳ Мухтасиб проверяет пост. Пока видят только твои круги.") : _t("⏳ Мухтасиб проверяет пост. Пока видишь только ты."))
      : p.status === 'circles' ? _t("Команда оставила этот пост только для твоих кругов.") : ''
    : '';
  const t = tr && !orig ? tr.t : p.t ?? '', b = tr && !orig ? tr.b : p.body;
  return (
    <article ref={ref} className="ps-card up-card" data-up={p.id}>
      <header className="ps-by">
        <span className="soc-face" onClick={!p.mine && personOk() ? () => openPerson(p.uid) : undefined}><Face name={p.by} color={p.color} url={p.avatar || p.pic ? avatarUrl(p.avatar ?? undefined, p.avatar?.c || p.color || '#2f7f7a', p.pic || '') : ''} /></span>
        <span><b>{p.mine ? _t("Мой пост") : p.by || _t("Участник")}</b><small>{src && `${src} · `}{when(p.at)}{p.edited ? ` · ${_t("изменён")}` : ''}</small></span>
        {(p.art || world) && <em className="up-tag">{p.art ? _t("Статья") : _t("Мир")}</em>}
        <button type="button" className="ps-more" aria-label={_t("Ещё")} onClick={() => setMenu((v) => !v)}>⋯</button>
      </header>
      {menu && (
        <div className="ps-menu">
          {p.mine ? <>
            <button type="button" onClick={() => { setMenu(false); setEdit(true); }}>{p.art ? _t("Изменить статью") : _t("Изменить текст")}</button>
            <button type="button" className="del" onClick={async () => { setMenu(false); if (!confirm(_t("Удалить пост?"))) return; if (await upostSet(p.id, 'del')) onGone(); }}>{_t("Удалить")}</button>
          </> : <button type="button" onClick={async () => { setMenu(false); if (!confirm(_t("Пожаловаться на пост? Команда посмотрит. После 3 жалоб пост скрывается."))) return; await upostReport(p.id); setNote(_t("Спасибо, жалоба отправлена.")); }}><Ic e="⚑" cls="lead" />{_t("Пожаловаться")}</button>}
        </div>
      )}
      {status && <p className="up-pend">{status}</p>}
      {edit ? <EditPost p={p} onClose={() => setEdit(false)} onChange={onChange} onFail={setNote} />
        : p.art ? <ArticleView p={p} t={t} b={b} open={whole} onOpen={() => openPost('u', p.id)} />
          : p.body && <p className="ps-body" dir="auto">{b}</p>}
      {tr && !edit && <p className="soc-tr">{fromLabel(tr.lang) ? _tj("Переведено {0}", fromLabel(tr.lang)) : _t("Переведено")} · <button type="button" onClick={() => setOrig(!orig)}>{orig ? _t("перевод") : _t("оригинал")}</button></p>}
      {p.photo && <Photo id={p.id} />}
      <PostExtras p={p} onChange={onChange} noCover={p.art} />
      {note && <p className="ps-flag">{note}</p>}
      {world && p.mine && (p.views ?? 0) > 0 && <p className="soc-seen">{seenLine(p.views!, p.ans ?? 0)}</p>}
      {soc ? <SocRow s={p} kind={p.art || p.sh?.k === 'b' ? 'article' : rxAbout(p.body)} cmn={p.cmn ?? 0} names={p.lk} more={Math.max(0, (p.rn ?? p.lk?.length ?? 0) - (p.lk?.length ?? 0))} onWho={p.rn ? () => setWho(true) : undefined}
        onReact={react} onTalk={p.cm === false ? undefined : talk ?? (() => openPost('u', p.id))} onShare={shareIt ? () => openShare(shareIt) : undefined} />
        : <RxRow kind="person" rx={p.rx} my={p.my} off={p.mine} onReact={react}>
          {!p.mine && onReply && p.in.length > 0 && <button type="button" onClick={() => onReply(p.in[0].code)}>{_t("Ответить")}</button>}
          {shareIt && <button type="button" onClick={() => openShare(shareIt)}>{_t("Поделиться")}</button>}
        </RxRow>}
      {who && <WhoSheet id={p.id} onClose={() => setWho(false)} />}
    </article>
  );
}

/** «Твой пост увидели 120 человек, 34 ответили» — only for the author. */
function seenLine(n: number, a: number): string {
  if (LANG === 'en') return `${n} ${n === 1 ? 'person' : 'people'} saw your post${a ? `, ${a} answered` : ''}`;
  return `Твой пост ${plural(n, 'увидел', 'увидели', 'увидели')} ${n} ${plural(n, 'человек', 'человека', 'человек')}${a ? `, ${a} ${plural(a, 'ответил', 'ответили', 'ответили')}` : ''}`;
}
