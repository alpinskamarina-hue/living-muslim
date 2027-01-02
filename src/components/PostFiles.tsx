// What a post carries (24.12.2026, supabase/post-social.sql): photos, a video, a voice message, documents, a link with
// a picture, a poll, a shared article or post. Data: src/social.ts.
import { useEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, LANG, own } from '../i18n';
import { useNear } from '../near';
import { mb, ProgBar } from './Prog';
import { playVoice, unlock } from '../voicePlay';
import { fileBlob, fileUrl, hostOf, openArticle, openPost, openStory, openView, toast, upostVote, type PostFile, type PostLink, type PostPoll, type PostShare } from '../social';
import { postPhoto } from '../posts';
import { storyPhoto } from '../stories';
import { minutes, useBlogItem } from '../world';
import { plural } from '../dates';
import type { UPost } from '../userPosts';
import { nameOf, openLabel, openSvc, svcOf } from '../svcCard';
import { picOf } from '../svcShop';

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function useFile(id: number | null | undefined) {
  const [u, setU] = useState('');
  useEffect(() => { if (!id) return; let on = true; void fileUrl(id).then((x) => { if (on) setU(x); }); return () => { on = false; }; }, [id]);
  return u;
}
const failed = () => toast(_t("Не получилось загрузить. Проверь интернет и нажми ещё раз."));

function Tile({ f, more, onOpen }: { f: PostFile; more: number; onOpen: () => void }) {
  const [ref, near] = useNear<HTMLButtonElement>();
  const u = useFile(near ? f.id : null);
  return (
    <button ref={ref} type="button" className="soc-ph" aria-label={_t("Открыть фото")} onClick={onOpen}>
      {u ? <img src={u} alt="" /> : <i />}
      {more > 0 && <em>+{more}</em>}
    </button>
  );
}
/** One photo whole, more of them as a grid of up to four; a tap opens them full screen. */
function Photos({ list }: { list: PostFile[] }) {
  const show = list.slice(0, 4);
  const open = async (i: number) => { const us = await Promise.all(list.map((f) => fileUrl(f.id))); if (us.some(Boolean)) openView(us.filter(Boolean), i); else failed(); };
  const one = list.length === 1 ? list[0] : null;
  return (
    <div className={`soc-phs n${show.length}`} style={one?.w && one.h ? { aspectRatio: `${Math.max(0.8, Math.min(1.9, one.w / one.h))}` } : undefined}>
      {show.map((f, i) => <Tile key={f.id} f={f} more={i === 3 ? list.length - 4 : 0} onOpen={() => void open(i)} />)}
    </div>
  );
}

function Film({ f }: { f: PostFile }) {
  const [u, setU] = useState('');
  const [got, setGot] = useState<number | null>(null);
  const play = async () => {
    if (got != null) return;
    setGot(0);
    const x = await fileUrl(f.id, setGot, f.size);
    setGot(null);
    if (x) setU(x); else failed();
  };
  const ratio = { aspectRatio: `${f.w && f.h ? Math.max(0.8, Math.min(1.9, f.w / f.h)) : 1.6}` };
  if (u) return <video className="soc-film" style={ratio} src={u} poster={f.thumb} controls autoPlay playsInline onError={() => { setU(''); failed(); }} />;
  return (
    <button type="button" className="soc-film" style={ratio} aria-label={_t("Смотреть видео")} onClick={() => void play()}>
      {f.thumb && <img src={f.thumb} alt="" />}
      <i className="soc-play"><Ic e="play" /></i>
      <em>{got != null ? `${Math.round(got * 100)}%` : f.sec ? clock(f.sec) : mb(f.size)}</em>
    </button>
  );
}

/** A voice message: src = my own recording in «Новый пост». */
export function VoiceLine({ id, sec, bars, src }: { id: number; sec: number; bars?: number[]; src?: Blob }) {
  const [state, setState] = useState<'idle' | 'load' | 'play'>('idle');
  const [pos, setPos] = useState(0);
  const a = useRef<HTMLAudioElement | null>(null);
  const key = `post${id}`;
  useEffect(() => {
    // one voice at a time, together with the voices of the chats
    const stop = (e: Event) => { if ((e as CustomEvent).detail !== key && a.current && !a.current.paused) { a.current.pause(); setState('idle'); } };
    window.addEventListener('lm-voice', stop);
    return () => { window.removeEventListener('lm-voice', stop); const el = a.current; a.current = null; el?.pause(); };
  }, [key]);
  const toggle = async () => {
    if (state === 'load') return;
    if (state === 'play') { a.current?.pause(); setState('idle'); return; }
    window.dispatchEvent(new CustomEvent('lm-voice', { detail: key }));
    if (a.current) { try { await a.current.play(); setState('play'); } catch { a.current = null; setState('idle'); } return; }
    setState('load');
    const el = new Audio();
    a.current = el;
    unlock(el); // inside the tap, before anything is awaited
    const alive = () => a.current === el;
    const blob = src ?? await fileBlob(id);
    if (!alive()) return;
    const ok = blob ? await playVoice(el, blob, alive) : false;
    if (!alive()) return;
    if (!ok) { a.current = null; el.pause(); setState('idle'); if (blob) toast(_t("Этот телефон не смог проиграть голосовое.")); else failed(); return; }
    el.ontimeupdate = () => setPos(Math.min(1, el.currentTime / (isFinite(el.duration) && el.duration ? el.duration : sec || 1)));
    el.onended = () => { setState('idle'); setPos(0); };
    setState(el.paused ? 'idle' : 'play');
  };
  const wave = bars?.length ? bars : Array.from({ length: 28 }, (_, i) => 3 + ((i * 7) % 6));
  return (
    <div className="soc-voice">
      <button type="button" aria-label={state === 'play' ? _t("Пауза") : _t("Слушать")} onClick={() => void toggle()}><Ic e={state === 'play' ? 'pause' : state === 'load' ? 'clock' : 'play'} /></button>
      <span aria-hidden="true">{wave.map((b, i) => <i key={i} className={i / wave.length < pos ? 'on' : ''} style={{ height: `${18 + b * 9}%` }} />)}</span>
      <small>{clock(pos ? pos * sec : sec)}</small>
    </div>
  );
}

function DocRow({ f }: { f: PostFile }) {
  const [got, setGot] = useState<number | null>(null);
  const open = async () => {
    if (got != null) return;
    setGot(0);
    const u = await fileUrl(f.id, setGot, f.size);
    setGot(null);
    if (!u) { failed(); return; }
    const a = document.createElement('a');
    a.href = u; a.download = f.name || 'file'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  };
  return (
    <button type="button" className="soc-doc" onClick={() => void open()}>
      <Ic e="doc" /><span><b>{f.name || _t("Документ")}</b>{got != null ? <ProgBar frac={got} left={_t("скачиваю")} /> : <small>{mb(f.size)} · {_t("открыть")}</small>}</span>
    </button>
  );
}

/** A service of ours told to the world: its picture and a button that opens it here (30.12.2026). */
function SvcTold({ l, x }: { l: PostLink; x: NonNullable<ReturnType<typeof svcOf>> }) {
  const pic = picOf(x.s), t = own(l.t), s = own(l.s);
  return (
    <button type="button" className="soc-svc" onClick={() => openSvc(x.to)}>
      {pic && <img src={pic} alt="" width={1200} height={630} loading="lazy" />}
      <span><small>☾ {nameOf(x.s)}</small>{t && t !== nameOf(x.s) && <b dir="auto">{t}</b>}{s && <em dir="auto">{s}</em>}</span>
      <strong>{openLabel(x.s, x.k)} ›</strong>
    </button>
  );
}

export function LinkCard({ l, pic }: { l: PostLink; pic?: string }) {
  return (
    <a className="soc-link" href={l.u} target="_blank" rel="noopener noreferrer nofollow">
      {pic && <img src={pic} alt="" />}
      <span><small>{hostOf(l.u)}</small><b>{l.t || l.u}</b>{l.s && <em>{l.s}</em>}</span>
    </a>
  );
}
function LinkOf({ l, f }: { l: PostLink; f?: PostFile }) { const [ref, near] = useNear<HTMLDivElement>(); return <div ref={ref}><LinkCard l={l} pic={useFile(near ? f?.id : null)} /></div>; }

function Poll({ q, id, onVote }: { q: PostPoll; id: number; onVote: (p: UPost) => void }) {
  const [busy, setBusy] = useState(false);
  const vote = async (o: number) => { if (busy) return; setBusy(true); const r = await upostVote(id, o); setBusy(false); if (r) onVote(r); else failed(); };
  return (
    <div className="soc-poll">
      {q.o.map((t, i) => {
        const pc = q.n ? Math.round(((q.n[i] ?? 0) / Math.max(1, q.tot)) * 100) : null;
        return (
          <button key={i} type="button" className={q.my === i ? 'on' : ''} aria-pressed={q.my === i} disabled={busy} onClick={() => void vote(i)}>
            {pc != null && <i style={{ width: `${pc}%` }} />}
            <b>{t}</b>{pc != null && <em>{pc}%</em>}
          </button>
        );
      })}
      <small>{q.tot ? _tj("Голосов: {0}", q.tot) : _t("Пока никто не голосовал")}{q.my == null && !q.n ? ` · ${_t("проценты видны после ответа")}` : ''}</small>
    </div>
  );
}

/** «Этой статьёй поделились ещё 4 человека»; more = besides the one on the screen. */
export function alsoShared(k: PostShare['k'], n: number, more = false, news = false) {
  const who = LANG === 'en' ? (n === 1 ? 'person' : 'people') : plural(n, 'человек', 'человека', 'человек');
  if (LANG === 'en') return `${n} ${more ? 'more ' : ''}${who} shared this ${k === 's' ? 'story' : k === 'b' ? 'article' : news ? 'news' : 'post'}`;
  return `${k === 's' ? 'Этой сторис' : k === 'b' ? 'Этой статьёй' : news ? 'Этой новостью' : 'Этим постом'} ${plural(n, 'поделился', 'поделились', 'поделились')}${more ? ' ещё' : ''} ${n} ${who}`;
}

/** What a story without words is. */
export const storyKind = (k?: string) => (k === 'photo' ? _t("Фото") : k === 'video' ? _t("Видео") : _t("Сторис"));

/** A shared article, story or post inside a post. */
export function SharedCard({ s, also }: { s: PostShare; /** how many more people told the world about it */ also?: number | null }) {
  const [ref, near] = useNear<HTMLButtonElement>();
  const file = useFile(s.k === 'u' && near ? s.file : null);
  const art = useBlogItem(s.k === 'b' && near ? s.u : null);
  const [ph, setPh] = useState('');
  useEffect(() => { if (s.k !== 'p' || !s.photo || !s.id || !near) return; let on = true; void postPhoto(s.id).then((u) => { if (on && u) setPh(u); }, () => {}); return () => { on = false; }; }, [s.k, s.photo, s.id, near]);
  useEffect(() => { if (s.k !== 's' || s.sk !== 'photo' || !s.id || !near) return; let on = true; void storyPhoto(s.id).then((u) => { if (on && u) setPh(u); }); return () => { on = false; }; }, [s.k, s.sk, s.id, near]);
  const pic = file || ph;
  if (s.gone) return <p className="soc-gone">{s.k === 's' ? _t("Эта сторис уже исчезла или закрыта для тебя.") : _t("Этот пост удалён или закрыт для тебя.")}</p>;
  const blog = s.k === 'b', story = s.k === 's';
  const by = blog ? (LANG === 'en' ? 'Living Muslim Blog' : 'Living Muslim Блог') : story ? _t("Сторис · {0}", s.by || _t("Участник")) : s.k === 'u' ? _t("Пост · {0}", s.by || _t("Участник")) : s.byk === 'khabar' ? 'Living Muslim News' : 'Living Muslim';
  const news = s.k === 'p' && s.byk === 'khabar';
  return (
    <>
      <button ref={ref} type="button" className={`soc-shared${blog ? ' art' : ''}`} onClick={() => (blog ? openArticle(s.u!, s.h || '') : story ? openStory(s.id!) : openPost(s.k as 'u' | 'p', s.id!))}>
        {blog && <i style={{ background: art ? (art.img ? `url("${art.img}") center/cover` : art.cover) : 'var(--surface-2)' }} />}
        {pic && <img src={pic} alt="" />}
        <span><small>{by}{art ? ` · ${_tj("{0} мин", art.min)}` : ''}</small><b>{(LANG === 'en' && s.h_en) || s.h || (story ? storyKind(s.sk) : _t("Пост"))}</b><em>{story ? _t("Смотреть сторис") : blog || s.art ? _t("Читать статью") : _t("Открыть пост")} ›</em></span>
      </button>
      {(also ?? 0) > 0 && <p className="soc-also">{alsoShared(s.k, also!, true, news)}</p>}
    </>
  );
}

/** The cover, the title and the beginning of a person's article; open = the whole text. */
export function ArticleView({ p, t, b, open, onOpen }: { p: UPost; t: string; b: string; open: boolean; onOpen?: () => void }) {
  const [ref, near] = useNear<HTMLDivElement>();
  const f = p.files?.find((x) => x.kind === 'photo'), u = useFile(near ? f?.id : null);
  const cover = f && <span className="soc-cov">{u && <img src={u} alt="" />}</span>;
  if (open) return <div ref={ref} className="soc-art open">{cover}<h2 dir="auto">{t}</h2><p className="ps-body" dir="auto">{b}</p></div>;
  return (
    <div ref={ref}>
      <button type="button" className="soc-art" onClick={onOpen}>
        {cover}<b dir="auto">{t}</b><span dir="auto">{b.replace(/\s+/g, ' ').slice(0, 260)}</span>
        <em>{_tj("читать {0} мин", minutes(p.len ?? p.body.length))} ›</em>
      </button>
    </div>
  );
}

/** Everything attached to a post, in the order people look at it. */
export function PostExtras({ p, onChange, noCover }: { p: UPost; onChange: (p: UPost) => void; /** the first photo is already shown as the cover of an article */ noCover?: boolean }) {
  const fs = p.files ?? [];
  const svc = p.link ? svcOf(p.link.u) : null;
  const of = (k: PostFile['kind']) => fs.filter((f) => f.kind === k);
  const photos = of('photo').slice(noCover ? 1 : 0);
  return (
    <>
      {photos.length > 0 && <Photos list={photos} />}
      {of('video').map((f) => <Film key={f.id} f={f} />)}
      {of('voice').map((f) => <VoiceLine key={f.id} id={f.id} sec={f.sec ?? 0} bars={f.bars} />)}
      {p.poll && <Poll q={p.poll} id={p.id} onVote={onChange} />}
      {of('doc').map((f) => <DocRow key={f.id} f={f} />)}
      {p.link && (svc ? <SvcTold l={p.link} x={svc} /> : <LinkOf l={p.link} f={of('link')[0]} />)}
      {p.sh && <SharedCard s={p.sh} also={p.shn} />}
    </>
  );
}
