// Posts: the feed of a circle (or of the common circle), one post card, the «Новый пост» sheet and the pinned bar
// over a circle's chat. Server side: supabase/posts.sql.
import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Ic, IcT } from './LIcon';
import { _t, _tj, LANG, own } from '../i18n';
import { ensureMe, signupName, cloudMe } from '../cloud';
import { postAdd, postHit, postSaw, postPhoto, postReact, postReport, postSet, shrinkPhoto, usePosts, markPostSeen, placeOfPost, staleJobs, type PostPlace, writersGet, writersSet, type Post, type PostCardPic, type PostWriters, type WritersMode } from '../posts';
import { useCmNew } from '../cmNew';
import { KatibaFace } from '../aiLook';
import { RxRow, type RxKind } from './Reactions';
import { SocRow } from './SocRow';
import { openPost, openShare, useShareAll, useSocChanges, useSocReady, type ShareItem } from '../social';
import { TeamFace } from './TeamFace';
import { useLayer } from '../layer';
import { Rows, useNear, useSaw } from '../near';
import { openJobsCircle } from '../jobsCircle';
import { SvcIcon } from './SvcIcon';
import { NewsHead, RichText, cleanLook, lookLabel } from '../newsLook';

const JobsPost = lazy(() => import('./CircleJobs').then((m) => ({ default: m.JobsPost })));

/** Which 3 reactions fit the post: news of people in trouble (a dua or «Помощь») = sad, «Умма» without a dua = neutral, mosques/umrah/culture/science = good, «Умма за день», the team, an amir in a circle. */
const rxKind = (p: Post): RxKind => {
  const n = p.byk === 'khabar' ? p.card?.news : null;
  if (n) return n.kind === 'digest' ? 'digest' : n.tag === 'help' || n.dua?.ar ? 'sad' : n.tag === 'ummah' ? 'news' : 'good';
  return 'team';
};

function when(iso: string) {
  const d = new Date(iso), now = new Date();
  const loc = LANG === 'en' ? 'en-GB' : 'ru-RU';
  const hm = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  const day = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (day === 0) return _tj("сегодня, {0}", hm);
  if (day === 1) return _tj("вчера, {0}", hm);
  if (day === -1) return _tj("завтра, {0}", hm);
  return d.toLocaleDateString(loc, { day: 'numeric', month: 'short' }) + `, ${hm}`;
}

function Photo({ id }: { id: number }) {
  const [src, setSrc] = useState<string | null>(null);
  const [ref, near] = useNear<HTMLSpanElement>();
  useEffect(() => { if (!near) return; let on = true; postPhoto(id).then((s) => { if (on) setSrc(s); }); return () => { on = false; }; }, [id, near]);
  return src ? <img className="ps-img" src={src} alt="" loading="lazy" /> : <span ref={ref} className="ps-img ps-img0" />;
}

const go = (u: string) => { if (u.startsWith('/')) location.href = u; else window.open(u, '_blank', 'noopener'); };

/** The text of a post in the app's language: Katiba writes in Russian and English. */
export const postText = (p: Post) => (LANG === 'en' && p.en ? p.en : own(p.body));

/** The picture block of Katiba's posts (no photo to load: drawn from a word, a line and an emoji). */
export function PostPic({ c }: { c: PostCardPic }) {
  const en = LANG === 'en';
  return (
    <div className={`ps-pic t-${c.tone || 'green'}`} aria-hidden="true">
      {c.ic && <span className="ps-pic-ic">{c.ic}</span>}
      <b>{(en && c.t_en) || c.t}</b>
      {(c.s || c.s_en) && <small>{(en && c.s_en) || c.s}</small>}
    </div>
  );
}

const NEWS_TAG: Record<string, [string, string]> = {
  ummah: [_t("Умма"), 'um'], umrah: [_t("Умра и хадж"), 'hj'], help: [_t("Помощь"), 'hu'], mosque: [_t("Мечети"), 'ms'], culture: [_t("Культура"), 'cu'], science: [_t("Наука"), 'sc'],
};

/** A news post of Хабар (supabase/khabar.sql): the headline card, what it means, the dua and the sources. */
function NewsParts({ p, head }: { p: Post; head?: boolean }) {
  const n = p.card?.news;
  if (!n) return null;
  const en = LANG === 'en';
  const digest = n.kind === 'digest';
  const [tag, cls] = digest ? [_t("Умма за день"), 'dg'] : NEWS_TAG[n.tag] ?? NEWS_TAG.ummah;
  const mean = en ? n.mean_en : n.mean;
  if (head) {
    if (digest) return null;
    const look = n.look ? cleanLook(n.look) : null;
    return <NewsHead look={look} tagCls={cls} postId={p.photo ? p.id : undefined} small={`Living Muslim News · ${lookLabel(look, tag, en)}${n.u ? ` · ${_t("с пользой")}` : ''}`} title={(en && n.t_en) || n.t} />;
  }
  const todo = (en && n.u?.todo_en?.length ? n.u.todo_en : n.u?.todo) ?? [];
  return (
    <>
      {n.u?.fact && (
        <div className="kh-use">
          <b>{(en && n.u.fact_en) || n.u.fact}</b>
          {todo.length > 0 && <><small>{_t("Что делать")}</small><ol>{todo.map((t, i) => <li key={i}>{t}</li>)}</ol></>}
        </div>
      )}
      {mean && <p className="ps-mean"><b>{_t("Что это значит для тебя:")}</b> {mean}</p>}
      {n.dua?.ar && <div className="ps-dua"><span lang="ar" dir="rtl">{n.dua.ar}</span><small>{(en ? n.dua.en : n.dua.ru) || ''}</small></div>}
      {!!n.src?.length && (
        <div className="ps-srcs">
          <span>{_t("Источники:")}</span>
          {n.src.slice(0, 4).map((s, i) => <a key={i} href={s.u} target="_blank" rel="noopener noreferrer">{s.n} ↗</a>)}
        </div>
      )}
    </>
  );
}

/** A post of the team, a news item, or a post of a circle that everyone may see; the rest stays in its circle. */
export const canShare = (p: Post) => !p.code || p.vis === 'public';
/** What goes out by «Поделиться». */
export function postShareItem(p: Post): ShareItem {
  const n = p.byk === 'khabar' ? p.card?.news : null, en = LANG === 'en';
  const h = (n && ((en && n.t_en) || n.t)) || postText(p).split('\n')[0].replace(/\s+/g, ' ').trim();
  return { k: 'p', id: p.id, from: n ? 'Living Muslim News' : p.byk === 'jobs' ? _t("Работа по миру") : p.code ? _t("Пост · {0}", p.by || _t("Участник")) : 'Living Muslim', h, pic: p.photo ? () => postPhoto(p.id) : undefined,
    url: p.nid ? `${location.origin}${en ? '/en' : ''}/news/${p.nid}` : `${location.origin}/app/?post=p${p.id}` };
}

/** talk = the comments of this post are already on the screen (SocialHost.tsx): 💬 goes to the field. */
export function PostCard({ p, boss, react, onChange, share, guest, talk }: {
  p: Post; boss: boolean; react: boolean; onChange: (p?: Post) => void; share?: boolean; guest?: boolean; talk?: () => void;
}) {
  const cmNew = useCmNew();
  const fresh = p.code && !talk && !guest ? cmNew[p.code]?.[p.id] ?? 0 : 0;
  const soc = useSocReady() && p.cmn !== undefined && !guest;
  useSocChanges('p', (id, x) => { if (id === p.id && !talk && !guest) onChange((x as Post) ?? undefined); });
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const team = p.role === 'team';
  // a member the amir lets write (supabase/post-writers.sql): changes and deletes only his own posts
  const own = !boss && p.mine && p.role === 'member';
  // «Видели»: a post of the common circle that really stood on the screen, once per person (28.12.2026, Ильгиз)
  const el = useRef<HTMLElement>(null);
  useSaw(el, team && !boss && !guest && !p.later && !p.hidden, () => postSaw(p.id));
  const kat = team && p.byk === 'katiba';
  const kh = team && p.byk === 'khabar';
  const jobs = team && p.byk === 'jobs' && p.card?.jobs?.rows.length;
  const digest = kh && p.card?.news?.kind === 'digest';
  const text = postText(p);
  // A news post shows its headline on the card; the text is what follows. «Умма за день» keeps its title line.
  const nl = kat || digest ? text.indexOf('\n') : -1;
  const shown = kh && !digest ? (text.indexOf('\n') > 0 ? text.slice(text.indexOf('\n') + 1) : text) : text;
  const linkL = p.link ? (LANG === 'en' && (p.link as { l_en?: string }).l_en) || p.link.l : '';
  const doReact = async (e: string) => { if (!cloudMe()) await ensureMe(signupName()); const r = await postReact(p.id, e); if (r) onChange(r); };
  const act = async (a: 'pin' | 'unpin' | 'del' | 'edit') => {
    setMenu(false);
    if (a === 'del' && !confirm(_t("Удалить пост? Его не будет и в чате."))) return;
    if (a === 'edit') { setEdit(p.body); return; }
    if (await postSet(p.id, a)) onChange();
  };
  const [reported, setReported] = useState(false);
  const report = async () => { setMenu(false); if (!confirm(_t("Пожаловаться на пост? Команда посмотрит. После 3 жалоб пост скрывается."))) return; await postReport(p.id); setReported(true); };
  const all = useShareAll();
  const doShare = share && (!p.code || all) && !p.later && !p.hidden ? () => openShare(postShareItem(p)) : undefined;
  return (
    <article ref={el} className={`ps-card${p.pinned ? ' pin' : ''}${p.hidden ? ' off' : ''}`} data-id={p.id}>
      <header className="ps-by">
        {jobs ? <button type="button" className="jcx-face" aria-label={_t("Открыть круг «Работа по миру»")} onClick={() => (guest || talk ? location.assign('/app/?go=jobscircle') : openJobsCircle())}><SvcIcon k="jobs" size={38} /></button> : kh ? <TeamFace id="khabar" size={38} /> : kat ? <KatibaFace size={38} /> : <i className={team ? 'team' : ''}>{team ? '☪' : (p.by || '?').trim().charAt(0).toUpperCase()}</i>}
        <span>
          <b>{jobs ? _t("Работа по миру") : kh ? <>{_t("Хабар")} <em className="kt-ok" aria-label={_t("команда")}>✓</em></> : kat ? <>{_t("Марьям Катиба")} <em className="kt-ok" aria-label={_t("команда")}>✓</em></> : team ? _t("Команда Living Muslim") : `${p.by || _t("Участник")}${p.role === 'owner' ? ` · ${_t("амир")}` : p.role === 'helper' ? ` · ${_t("помощник")}` : ''}`}</b>
          <small>
            {jobs ? `${_t("Марьям Катиба")} · ` : ''}{kat && `${_t("команда Living Muslim")} · `}{kh && `${_t("новости уммы")} · `}{when(p.at)}
            {!team && !guest && (p.vis === 'public' ? ` · 🌍 ${_t("видят все")}` : ` · 👥 ${_t("только участникам")}`)}
            {team && boss && p.who !== 'all' && ` · ${p.who === 'brothers' ? _t("только братьям") : _t("только сёстрам")}`}
            {p.edited && ` · ${_t("изменён")}`}
          </small>
        </span>
        {p.pinned && <em className="ps-pinb"><Ic e="📌" cls="lead" />{team ? ` ${_t("Закреплено")}` : ''}</em>}
        {!guest && (boss || own || !p.mine) && <button type="button" className="ps-more" aria-label={_t("Ещё")} onClick={() => setMenu((v) => !v)}>⋯</button>}
      </header>
      {boss && p.later && <p className="ps-flag">🕒 {_tj("Выйдет {0}", when(p.at))}</p>}
      {boss && p.hidden && <p className="ps-flag"><Ic e="⚑" cls="lead" />{_t("Скрыт после жалоб. Решение в админке → «Открытые круги».")}</p>}
      {menu && (
        <div className="ps-menu">
          {boss || own ? <>
            {boss && <button type="button" onClick={() => act(p.pinned ? 'unpin' : 'pin')}><IcT t={p.pinned ? _t("Открепить") : _t("📌 Закрепить сверху")} /></button>}
            <button type="button" onClick={() => act('edit')}>{_t("Изменить текст")}</button>
            <button type="button" className="del" onClick={() => act('del')}>{_t("Удалить")}</button>
          </> : <button type="button" onClick={report}><Ic e="⚑" cls="lead" />{_t("Пожаловаться")}</button>}
        </div>
      )}
      {edit !== null ? (
        <div className="ps-edit">
          <textarea value={edit} rows={4} maxLength={2000} onChange={(e) => setEdit(e.target.value)} />
          <div className="oc-row">
            <button type="button" className="ghost-btn" onClick={() => setEdit(null)}>{_t("Отмена")}</button>
            <button type="button" className="pri-btn" disabled={edit.trim().length < 2} onClick={async () => { const ok = await postSet(p.id, 'edit', edit); if (ok) { setEdit(null); onChange(); } else alert(own ? _t("Не сохранилось. Проверь интернет. В открытом круге ссылки можно через 3 дня после вступления.") : _t("Не сохранилось. В открытом посте ссылки можно только кругам с галочкой.")); }}>{_t("Сохранить")}</button>
          </div>
        </div>
      ) : jobs ? <Suspense fallback={<PostPic c={p.card!} />}><JobsPost p={p} alone={Boolean(guest || talk)} /></Suspense> : nl > 0 ? <p className="ps-body"><b className="ps-title">{text.slice(0, nl)}</b>{text.slice(nl + 1)}</p> : kh ? <><NewsParts p={p} head />{digest ? <p className="ps-body">{shown}</p> : <RichText text={shown} space={cleanLook(p.card?.news?.look).space} cls="ps-body" />}<NewsParts p={p} /></> : <p className="ps-body">{text}</p>}
      {p.card && !kh && !jobs && <PostPic c={p.card} />}
      {p.photo && !(kh && p.card?.news?.look?.cover === 'photo') && <Photo id={p.id} />}
      {/* Хабар: no «Садака» button until there are verified funds (06.12, Ильгиз). */}
      {p.link && !(kh && /sadaqa/i.test(p.link.u)) && <button type="button" className={`ps-link${kat || kh ? ' kt' : ''}`} onClick={() => { if (team) postHit([p.id], 'o'); go(p.link!.u); }}><span>{linkL}</span><span>›</span></button>}
      {(kat || kh || jobs) && boss && <p className="ps-flag">👁 {_tj("видели {0} · открыли {1}", p.views ?? 0, p.opens ?? 0)}</p>}
      {reported && <p className="ps-flag">{_t("Спасибо, жалоба отправлена.")}</p>}
      {soc ? <SocRow s={p} kind={rxKind(p)} cmn={Math.max(p.cmn ?? 0, fresh)} fresh={fresh} off={!react} onReact={doReact} onTalk={talk ?? (() => openPost('p', p.id))} onShare={doShare} />
        : <RxRow kind={rxKind(p)} rx={p.rx} my={p.my} off={!react} onReact={doReact}>
          {doShare && <button type="button" onClick={doShare}>{_t("Поделиться")}</button>}
        </RxRow>}
    </article>
  );
}

const ERR: Record<string, string> = {
  empty: _t("Напиши хотя бы пару слов."),
  often: _t("Сегодня от тебя уже 3 поста. Следующий можно завтра."),
  link: _t("Ссылки в постах «видят все» можно только кругам с галочкой. Ссылка должна начинаться с https://"),
  text: _t("Смешанный круг: в постах только текст, без фото."),
  photo: _t("Фото не подошло. Попробуй другое (JPEG или PNG)."),
  later: _t("Отложить можно не больше чем на 30 дней."),
  auth: _t("Сейчас посты в этом круге тебе не открыты. Их открывает амир."),
  new: _t("В открытом круге писать посты можно через сутки после вступления."),
  new3: _t("Фото и ссылки в открытом круге можно через 3 дня после вступления."),
};

/** «Новый пост». team = the common circle (who, push, later); open = the circle is in «Найти круг» (public or members); lead = the amir or a helper: only they pin. */
export function PostComposer({ code, team, open, lead, onClose, onDone }: { code: string | null; team?: boolean; open?: boolean; lead?: boolean; onClose: () => void; onDone: () => void }) {
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<{ mime: string; b64: string; url: string } | null>(null);
  const [linkOn, setLinkOn] = useState(false);
  const [ll, setLl] = useState('');
  const [lu, setLu] = useState('');
  const [vis, setVis] = useState<'public' | 'members'>(open ? 'public' : 'members');
  const [who, setWho] = useState<'all' | 'brothers' | 'sisters'>('all');
  const [pin, setPin] = useState(false);
  const [push, setPush] = useState(false);
  const [laterOn, setLaterOn] = useState(false);
  const [later, setLater] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const send = async () => {
    if (busy) return;
    setBusy(true); setMsg('');
    const r = await postAdd(code, {
      body, photo: photo ? { mime: photo.mime, b64: photo.b64 } : null, link: linkOn && lu.trim() ? { l: ll.trim(), u: lu.trim() } : null,
      vis, who, pin, push: team && push, at: team && laterOn && later ? new Date(later).toISOString() : null,
    });
    setBusy(false);
    if (r.r === 'ok') { if (team && push && !r.push) alert(_t("Пост вышел. Пуш сегодня уже был, этот пост без пуша.")); onDone(); return; }
    setMsg(ERR[r.r] ?? _t("Не получилось отправить. Проверь интернет."));
  };
  const Sw = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
    <button type="button" className={`uo-sw${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} onClick={() => set(!on)}><i /></button>
  );
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet ps-sheet" role="dialog" aria-label={team ? _t("Пост от Living Muslim") : _t("Новый пост")}>
        <div className="sheet-head"><h3>{team ? _t("Пост от Living Muslim") : _t("Новый пост")}</h3><button type="button" className="link-btn" onClick={onClose}><Ic e="✕" /></button></div>
        <textarea className="ps-ta" rows={5} maxLength={2000} value={body} autoFocus onChange={(e) => setBody(e.target.value)}
          placeholder={team ? _t("Например: Ассаляму алейкум! Начинаем «10 дней Зуль-хиджи»…") : _t("Например: Сбор в субботу после Фаджра, потом завтрак")} />
        {photo && <div className="ps-prev"><img src={photo.url} alt="" /><button type="button" className="link-btn" onClick={() => setPhoto(null)}>{_t("Убрать фото")}</button></div>}
        <div className="ps-chips">
          <button type="button" aria-pressed={Boolean(photo)} onClick={() => file.current?.click()}><Ic e="📷" cls="lead" />{_t("Фото")}</button>
          <button type="button" aria-pressed={linkOn} onClick={() => setLinkOn((v) => !v)}><Ic e="🔗" cls="lead" />{_t("Кнопка-ссылка")}</button>
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPhoto(await shrinkPhoto(f)); }} />
        {linkOn && (
          <div className="ps-linkf">
            <input value={ll} maxLength={40} placeholder={_t("Текст кнопки, например: Открыть курс")} onChange={(e) => setLl(e.target.value)} />
            <input value={lu} maxLength={300} placeholder={_t("Ссылка: /app/?course=… или https://…")} onChange={(e) => setLu(e.target.value)} />
          </div>
        )}
        {team && <>
          <div className="oc-lbl ps-lbl">{_t("Кому показать")}</div>
          <div className="ps-chips">
            {([['all', _t("Всем")], ['brothers', _t("Только братьям")], ['sisters', _t("Только сёстрам")]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={who === k} onClick={() => setWho(k)}>{l}</button>)}
          </div>
        </>}
        {!team && open && <>
          <div className="oc-lbl ps-lbl">{_t("Кто увидит")}</div>
          <div className="ps-chips">
            <button type="button" aria-pressed={vis === 'public'} onClick={() => setVis('public')}><Ic e="🌍" cls="lead" />{_t("Все в «Найти круг»")}</button>
            <button type="button" aria-pressed={vis === 'members'} onClick={() => setVis('members')}><Ic e="👥" cls="lead" />{_t("Только участники")}</button>
          </div>
        </>}
        {(team || lead) && <div className="ps-opt"><span><Ic e="📌" cls="lead" />{_t("Закрепить сверху")}<small>{_t("Старый закреплённый пост уйдёт в ленту")}</small></span><Sw on={pin} set={setPin} label={_t("Закрепить сверху")} /></div>}
        {team && <>
          <div className="ps-opt"><span><Ic e="🔔" cls="lead" />{_t("Пуш всем")}<small>{_t("Не чаще 1 раза в день, чтобы люди не отключали уведомления")}</small></span><Sw on={push} set={setPush} label={_t("Пуш всем")} /></div>
          <div className="ps-opt"><span>🕒 {_t("Отложить")}<small>{_t("Например, на завтра после Фаджра")}</small></span><Sw on={laterOn} set={setLaterOn} label={_t("Отложить")} /></div>
          {laterOn && <input className="ps-when" type="datetime-local" value={later} onChange={(e) => setLater(e.target.value)} />}
        </>}
        {!team && <p className="tiny">{lead ? _t("Участники увидят карточку «📣 Новый пост» в чате. Не больше 3 постов в день.") : _t("Пост увидят только участники круга. В чате появится карточка «📣 Новый пост». Не больше 3 постов в день.")}</p>}
        {msg && <p className="uo-msg" role="status">{msg}</p>}
        <button type="button" className="pri-btn big-btn" disabled={busy || body.trim().length < 2} onClick={send}>{busy ? _t("Отправляю…") : _t("Опубликовать")}</button>
      </div>
    </>
  );
}

/** «Кто пишет посты»: the owner of a circle opens «Посты» to chosen people or to everybody (29.12.2026, Ильгиз). */
function WritersRow({ code }: { code: string }) {
  const [w, setW] = useState<PostWriters | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { let on = true; void writersGet(code).then((r) => { if (on) setW(r); }); return () => { on = false; }; }, [code]);
  if (!w?.members.length) return null;
  const names = [_t("Ты"), ...w.members.filter((m) => m.helper || (w.mode === 'some' && w.uids.includes(m.uid))).map((m) => m.name.split(' ')[0] || _t("Участник"))];
  const who = w.mode === 'all' ? _t("Все участники") : names.length === 1 ? _t("Только ты") : names.length > 4 ? _t("Ты и ещё {0}", names.length - 1)
    : `${names.slice(0, -1).join(', ')} ${_t("и")} ${names[names.length - 1]}`;
  return (
    <>
      <button type="button" className="ps-who" onClick={() => setOpen(true)}>
        <i><Ic e="✎" /></i><span><small>{_t("Кто пишет посты")}</small><b>{who}</b></span><em>{_t("Изменить")} ›</em>
      </button>
      {open && <WritersSheet code={code} w={w} onClose={() => setOpen(false)} onSaved={(r) => { setW(r); setOpen(false); }} />}
    </>
  );
}

function WritersSheet({ code, w, onClose, onSaved }: { code: string; w: PostWriters; onClose: () => void; onSaved: (w: PostWriters) => void }) {
  useLayer(true, onClose);
  const [mode, setMode] = useState<WritersMode>(w.mode);
  const [uids, setUids] = useState<string[]>(w.uids);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const people = w.members.filter((m) => !m.helper);
  const none = mode === 'some' && !people.some((m) => uids.includes(m.uid));
  const save = async () => {
    if (busy) return;
    setBusy(true); setMsg('');
    const r = await writersSet(code, mode, uids);
    setBusy(false);
    if (r) onSaved(r); else setMsg(_t("Не сохранилось. Проверь интернет и попробуй ещё раз."));
  };
  const opt = (m: WritersMode, t: string, s: string) => (
    <button type="button" role="radio" aria-checked={mode === m} className="ps-wo" onClick={() => setMode(m)}><u /><span><b>{t}</b><small>{s}</small></span></button>
  );
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet ps-sheet" role="dialog" aria-label={_t("Кто может писать посты")}>
        <div className="sheet-head"><h3>{_t("Кто может писать посты")}</h3><button type="button" className="link-btn" aria-label={_t("Закрыть")} onClick={onClose}><Ic e="✕" /></button></div>
        <div className="ps-wos" role="radiogroup" aria-label={_t("Кто может писать посты")}>
          {opt('boss', _t("Только я и помощники"), _t("Больше никто"))}
          {people.length > 0 && opt('some', _t("Выбранные участники"), _t("Отметь, кому открыть"))}
          {mode === 'some' && people.length > 0 && (
            <div className="ps-wp">{people.map((m) => {
              const on = uids.includes(m.uid);
              return (
                <button key={m.uid} type="button" role="switch" aria-checked={on} onClick={() => setUids((l) => (on ? l.filter((x) => x !== m.uid) : [...l, m.uid]))}>
                  <i style={{ background: m.color || '#2f7f7a' }}>{(m.name || '?').trim().charAt(0).toUpperCase()}</i><b>{m.name || _t("Участник")}</b><span className={`uo-sw${on ? ' on' : ''}`} aria-hidden="true"><i /></span>
                </button>
              );
            })}</div>
          )}
          {opt('all', _t("Все участники"), _t("И те, кто вступит позже"))}
        </div>
        <p className="tiny">{_t("Читать, ставить реакции и комментировать по-прежнему могут все в круге. Закрепляют посты и удаляют чужие только амир и помощники.")}</p>
        {msg && <p className="uo-msg" role="status">{msg}</p>}
        <button type="button" className="pri-btn big-btn" disabled={busy || none} onClick={save}>{busy ? _t("Сохраняю…") : _t("Сохранить")}</button>
      </div>
    </>
  );
}

/** A whole feed: the common circle (code null) or one of my circles. */
/** place (only for the common feed, code null): 'news' = Хабар's posts only (the circle «Living Muslim News»), 'team' = all the others. */
export function PostFeed({ code, open, empty, seenKey, api, place, extra, only }: { code: string | null; open?: boolean; empty?: string; seenKey: string; api?: ReturnType<typeof usePosts>; place?: PostPlace; extra?: { key: string; at: string; node: ReactNode }[]; only?: (p: Post) => boolean }) {
  const own = usePosts(!api, code);
  const { d, load, patch } = api ?? own;
  const [compose, setCompose] = useState(false);
  const team = code === null;
  const list = useMemo(() => {
    const l = d && (team && place ? d.posts.filter((p) => placeOfPost(p) === place) : d.posts)?.filter((p) => !staleJobs(p));
    return l && only ? l.filter(only) : l;
  }, [d, team, place, only]);
  useEffect(() => { const top = list?.filter((p) => !p.later).map((p) => p.at).sort().pop(); if (top) markPostSeen(seenKey, top); }, [list, seenKey]);
  return (
    <div className="ps-feed">
      {/* in «Всё» only «Чем поделишься?» stands: the owner writes for Living Muslim from its own filter (26.12.2026, Ильгиз) */}
      {(d?.can || d?.write) && (!team || place === 'team') && <button type="button" className="ps-new" onClick={() => setCompose(true)}>＋ {team ? _t("Пост от Living Muslim") : _t("Новый пост")}</button>}
      {d?.owner && code && <WritersRow key={code} code={code} />}
      {!d && <p className="tiny oc-pad">{_t("Загружаю…")}</p>}
      {list && !list.length && !extra?.length && empty !== '' && <p className="tiny oc-pad ps-empty">{empty ?? _t("Постов пока нет.")}</p>}
      {d && list && (() => {
        // posts of people (src/userPosts.ts) go between the team's by time; pinned posts of the team stay on top
        const card = (p: Post) => ({ key: `t${p.id}`, at: p.pinned ? '9' : p.at, node: <PostCard key={p.id} p={p} boss={d.can} react onChange={(x) => (x ? patch(x) : load())} share={canShare(p)} /> });
        const rows = extra?.length ? [...list.map(card), ...extra].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)) : list.map(card);
        // a circle's own feed is drawn whole: a link from the chat scrolls to its post
        return team ? <Rows key={place ?? 'all'} rows={rows} /> : rows.map((r) => <Fragment key={r.key}>{r.node}</Fragment>);
      })()}
      {compose && <PostComposer code={code} team={team} open={open && d?.can} lead={d?.can} onClose={() => setCompose(false)} onDone={() => { setCompose(false); load(); }} />}
    </div>
  );
}

/** The pinned post as a strip over a circle's chat. */
export function PinBar({ post, onOpen }: { post: Post; onOpen: () => void }) {
  return (
    <button type="button" className="ps-pinbar" onClick={onOpen}>
      <i><Ic e="📌" /></i><span><b>{_t("Закреплённый пост")}</b>{postText(post).replace(/\s+/g, ' ')}</span><em>›</em>
    </button>
  );
}
