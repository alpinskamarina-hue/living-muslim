// Posts from every person in «Лента» (06.12.2026): the line «Чем поделишься?», the «Новый пост» sheet and one post card.
// Data: src/userPosts.ts, supabase/user-posts.sql.
import { useEffect, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, LANG } from '../i18n';
import { NickLine } from './NickTake';
import { ProgBar } from './Prog';
import { myCircles, ensureMe, signupName, cloudMe, isDm } from '../cloud';
import { avatarUrl } from '../avatar';
import { RxRow, type Rx8 } from './Reactions';
import { useNear } from '../near';
import { shrinkPhoto } from '../posts';
import { upostAdd, upostHandOver, upostPhoto, upostReact, upostReport, upostSet, type UPost } from '../userPosts';

const MIXED_OK = new Set(['sisters', 'family']);

function when(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return _t("только что");
  if (m < 60) return _tj("{0} мин", m);
  if (m < 24 * 60) return _tj("{0} ч", Math.floor(m / 60));
  return new Date(iso).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short' });
}

function Face({ name, color, url, size = 34 }: { name: string; color: string | null; url: string; size?: number }) {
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

const ERR: Record<string, string> = {
  empty: _t("Напиши хотя бы пару слов."),
  long: _t("Не больше 1 000 знаков."),
  often: _t("Не больше 3 постов в день. Следующий можно завтра."),
  link: _t("В постах для всех ссылки и ники нельзя. Их можно в посте для своих кругов."),
  circles: _t("Выбери хотя бы один круг."),
  photo: _t("Фото не подошло. Попробуй другое (JPEG или PNG)."),
  auth: _t("Сначала войди в приложение."),
};

/** «Новый пост»: text up to 1000, one photo; «Мои круги» (at once) or «Все в Living Muslim» (Мухтасиб reads it in seconds; doubt → the owner). */
export function UPostCompose({ photoFirst, sister, onClose, onDone }: { photoFirst: boolean; sister: boolean; onClose: () => void; onDone: (status: string, id: number) => void }) {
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
  useEffect(() => {
    history.pushState({ lmUp: 1 }, '');
    const f = (e: Event) => { e.stopImmediatePropagation(); onClose(); };
    window.addEventListener('popstate', f, true);
    if (photoFirst) setTimeout(() => document.getElementById(fileId)?.click(), 150);
    return () => window.removeEventListener('popstate', f, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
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
            <i /><span><b>{_t("Все в Living Muslim")}</b><small>{_t("твои круги видят сразу, остальные после проверки Мухтасибом, обычно до минуты")}</small></span>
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
        {!circles.length && !all && <p className="up-hint">{_t("У тебя пока нет своих кругов. Выбери «Все в Living Muslim» или вступи в круг.")}</p>}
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

/** One post of a person. Where it comes from («из круга «Братья»» / «для всех»), my own: «На проверке», edit, delete. */
export function UPostCard({ p, onChange, onGone, onReply }: { p: UPost; onChange: (p: UPost) => void; onGone: () => void; onReply?: (code: string) => void }) {
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const src = p.in.length ? _tj("из круга «{0}»", p.in[0].title) : p.aud === 'all' ? _t("для всех") : _t("мои круги");
  const react = async (e: Rx8) => { const r = await upostReact(p.id, e); if (r) onChange(r); };
  const status = p.mine && p.aud === 'all'
    ? p.status === 'review' ? _t("⏳ Мухтасиб проверяет пост. Пока видят только твои круги.")
      : p.status === 'circles' ? _t("Команда оставила этот пост только для твоих кругов.") : ''
    : '';
  return (
    <article className="ps-card up-card" data-up={p.id}>
      <header className="ps-by">
        <Face name={p.by} color={p.color} url={p.avatar || p.pic ? avatarUrl(p.avatar ?? undefined, p.avatar?.c || p.color || '#2f7f7a', p.pic || '') : ''} />
        <span><b>{p.mine ? _t("Мой пост") : p.by || _t("Участник")}</b><small>{src} · {when(p.at)}{p.edited ? ` · ${_t("изменён")}` : ''}</small></span>
        {p.aud === 'all' && p.status === 'ok' && <em className="up-tag">{_t("для всех")}</em>}
        <button type="button" className="ps-more" aria-label={_t("Ещё")} onClick={() => setMenu((v) => !v)}>⋯</button>
      </header>
      {menu && (
        <div className="ps-menu">
          {p.mine ? <>
            <button type="button" onClick={() => { setMenu(false); setEdit(p.body); }}>{_t("Изменить текст")}</button>
            <button type="button" className="del" onClick={async () => { setMenu(false); if (!confirm(_t("Удалить пост?"))) return; if (await upostSet(p.id, 'del')) onGone(); }}>{_t("Удалить")}</button>
          </> : <button type="button" onClick={async () => { setMenu(false); if (!confirm(_t("Пожаловаться на пост? Команда посмотрит. После 3 жалоб пост скрывается."))) return; await upostReport(p.id); setNote(_t("Спасибо, жалоба отправлена.")); }}><Ic e="⚑" cls="lead" />{_t("Пожаловаться")}</button>}
        </div>
      )}
      {status && <p className="up-pend">{status}</p>}
      {edit !== null ? (
        <div className="ps-edit">
          <textarea value={edit} rows={4} maxLength={1000} onChange={(e) => setEdit(e.target.value)} />
          {p.aud === 'all' && p.status === 'ok' && <p className="tiny">{_t("После изменения пост снова проверит Мухтасиб, обычно до минуты.")}</p>}
          <div className="oc-row">
            <button type="button" className="ghost-btn" onClick={() => setEdit(null)}>{_t("Отмена")}</button>
            <button type="button" className="pri-btn" disabled={edit.trim().length < 2} onClick={async () => {
              if (await upostSet(p.id, 'edit', edit)) {
                const again = p.aud === 'all' && p.status === 'ok';
                onChange({ ...p, body: edit.trim(), edited: true, status: again ? 'review' : p.status }); setEdit(null);
                if (again) upostHandOver(p.id).then((ok) => { if (ok) onChange({ ...p, body: edit.trim(), edited: true, status: 'ok' }); });
              }
              else setNote(ERR.link);
            }}>{_t("Сохранить")}</button>
          </div>
        </div>
      ) : p.body && <p className="ps-body">{p.body}</p>}
      {p.photo && <Photo id={p.id} />}
      {note && <p className="ps-flag">{note}</p>}
      <RxRow kind="person" rx={p.rx} my={p.my} off={p.mine} onReact={react}>
        {!p.mine && onReply && p.in.length > 0 && <button type="button" onClick={() => onReply(p.in[0].code)}>{_t("Ответить")}</button>}
      </RxRow>
    </article>
  );
}
