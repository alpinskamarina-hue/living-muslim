// «Медиа, ссылки и файлы» of a personal chat (27.12.2026): the strip in the person's profile, the page with three tabs, one photo on the whole screen.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, LOC } from '../i18n';
import { cloudMe, type CircleRef } from '../cloud';
import { chatFileUrl, type Msg } from '../chat';
import { isVideo } from '../chatVideo';
import { chatMedia, linksOf, openMedia, showInChat, smallPic, useMediaReady, type MediaAsk, type MediaKind, type MediaRes } from '../chatMedia';
import { canFwd, useFwdReady } from '../forward';
import { useLayer } from '../layer';
import { isSister } from '../sisters';
import type { AppState } from '../types';
import { track } from '../usage';
import { sizeOf } from './CircleChat';
import { ForwardSheet } from './Forward';
import { ProgBar, ProgRing, mb } from './Prog';

const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** «На этой неделе», then months. */
function groupOf(iso: string): string {
  const d = new Date(iso), now = new Date();
  if (day0(d) >= day0(now) - ((now.getDay() + 6) % 7) * 86400000) return _t("На этой неделе");
  const m = d.toLocaleDateString(LOC, { month: 'long' });
  return m[0].toUpperCase() + m.slice(1) + (d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`);
}
function dateOf(iso: string): string {
  const d = new Date(iso), days = Math.round((day0(new Date()) - day0(d)) / 86400000);
  return days <= 0 ? _t("сегодня") : days === 1 ? _t("вчера") : d.toLocaleDateString(LOC, { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
function grouped(rows: Msg[]): [string, Msg[]][] {
  const out: [string, Msg[]][] = [];
  for (const m of rows) { const g = groupOf(m.at); if (out[out.length - 1]?.[0] === g) out[out.length - 1][1].push(m); else out.push([g, [m]]); }
  return out;
}

/** One square: the blurred preview at once, the photo itself when it comes into view. */
function Tile({ m, onOpen }: { m: Msg; onOpen: () => void }) {
  const [src, setSrc] = useState('');
  const box = useRef<HTMLButtonElement>(null);
  const f = m.file!, film = isVideo(f);
  useEffect(() => {
    if (!f.ok || film || !box.current) return;
    let live = true, seen = false;
    const io = new IntersectionObserver((es) => {
      seen = es[es.length - 1].isIntersecting;
      if (seen) void smallPic(m.id, () => live && seen).then((u) => { if (live && u) { setSrc(u); io.disconnect(); } });
    }, { rootMargin: '150px' });
    io.observe(box.current);
    return () => { live = false; io.disconnect(); };
  }, [m.id, f.ok, film]);
  return (
    <button ref={box} type="button" className={`cm-tile${f.ok ? '' : ' gone'}`} aria-label={`${film ? _t("Видео") : _t("Фото")}, ${dateOf(m.at)}`} style={f.thumb ? { backgroundImage: `url(${f.thumb})` } : undefined} onClick={onOpen}>
      {src && <img src={src} alt="" />}
      {film && <i aria-hidden="true">▶</i>}
    </button>
  );
}

/** In the profile: the latest photos and the way to the rest. Nothing until something has been sent. */
export function MediaStrip({ chat, name }: { chat: CircleRef; name: string }) {
  const on = useMediaReady();
  const [r, setR] = useState<MediaRes | null>(null);
  useEffect(() => { if (!on) return; let live = true; void chatMedia(chat.code, 'media').then((x) => { if (live) setR(x); }); return () => { live = false; }; }, [on, chat.code]);
  const all = r ? r.n.media + r.n.links + r.n.files : 0;
  if (!r || !all) return null;
  const open = () => openMedia({ chat, name });
  return (
    <div className="pp-sec">
      <button type="button" className="cm-more" onClick={open}><h4>{_t("Медиа, ссылки и файлы")}</h4><span>{all} ›</span></button>
      {r.rows.length > 0 && <div className="cm-strip">{r.rows.slice(0, 4).map((m) => <Tile key={m.id} m={m} onOpen={open} />)}</div>}
    </div>
  );
}

/** Mounted once in the app: the page opens over the chat or over the profile. */
export function ChatMediaHost({ state }: { state: AppState }) {
  const [ask, setAsk] = useState<MediaAsk | null>(null);
  useEffect(() => {
    const open = (e: Event) => { setAsk((e as CustomEvent<MediaAsk>).detail); track('dm', 'media'); };
    window.addEventListener('lm-chat-media', open);
    return () => window.removeEventListener('lm-chat-media', open);
  }, []);
  return ask && <MediaPage key={ask.chat.code} ask={ask} sister={isSister(state)} onClose={() => setAsk(null)} />;
}

const NONE: Record<MediaKind, () => string> = {
  media: () => _t("Здесь появятся фото и видео из этого чата."),
  links: () => _t("Здесь появятся ссылки из этого чата."),
  files: () => _t("Здесь появятся документы из этого чата."),
};

function MediaPage({ ask, sister, onClose }: { ask: MediaAsk; sister: boolean; onClose: () => void }) {
  const { chat, name } = ask;
  useLayer(true, onClose);
  const [tab, setTab] = useState<MediaKind>('media');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [n, setN] = useState<MediaRes['n'] | null>(null);
  const [res, setRes] = useState<{ key: string; rows: Msg[]; more: boolean; found: number } | null>(null);
  const [bad, setBad] = useState(false);
  const [view, setView] = useState(-1);
  const [again, setAgain] = useState(0);
  const key = `${tab}|${q}`;
  const cur = res?.key === key ? res : null;
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), typed.trim() ? 300 : 0); return () => clearTimeout(t); }, [typed]);
  useEffect(() => {
    let live = true;
    setBad(false);
    void chatMedia(chat.code, tab, 0, q).then((r) => {
      if (!live) return;
      if (!r) { setBad(true); return; }
      setN(r.n); setRes({ key: `${tab}|${q}`, rows: r.rows, more: r.more, found: r.found });
    });
    return () => { live = false; };
  }, [chat.code, tab, q, again]);
  const loading = useRef(false);
  const more = useCallback(async () => {
    if (loading.current || !cur?.more) return;
    loading.current = true;
    const r = await chatMedia(chat.code, tab, cur.rows[cur.rows.length - 1].id, q);
    loading.current = false;
    if (r) setRes((x) => (x?.key === key ? { ...x, rows: [...x.rows, ...r.rows.filter((m) => m.id < x.rows[x.rows.length - 1].id)], more: r.more } : x));
  }, [cur, chat.code, tab, q, key]);
  const body = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cur?.more || !end.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) void more(); }, { root: body.current, rootMargin: '600px' });
    io.observe(end.current);
    return () => io.disconnect();
  }, [cur, more]);
  const pick = (k: MediaKind) => { if (k === tab) return; setTab(k); setTyped(''); setQ(''); body.current?.scrollTo(0, 0); };
  const me = cloudMe()?.uid;
  const who = (m: Msg) => (m.uid === me ? _t("Ты") : name || _t("Участник"));
  const tabs: [MediaKind, string][] = [['media', _t("Медиа")], ['links', _t("Ссылки")], ['files', _t("Файлы")]];
  return (
    <div className="pp cm-page" role="dialog" aria-modal="true" aria-label={_t("Медиа, ссылки и файлы")}>
      <div className="cm-top">
        <div className="cm-hd">
          <button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button>
          <span><b>{name}</b><small>{_t("Медиа, ссылки и файлы")}</small></span>
        </div>
        <div className="cm-tabs" role="tablist">
          {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={k === tab} onClick={() => pick(k)}>{l}{n && <i>{n[k]}</i>}</button>)}
        </div>
        {tab !== 'media' && (typed || (n && n[tab] > 0)) && (
          <input className="cm-find" type="search" maxLength={60} value={typed} placeholder={tab === 'links' ? _t("Найти по сайту или словам") : _t("Найти по названию")} aria-label={tab === 'links' ? _t("Найти по сайту или словам") : _t("Найти по названию")} onChange={(e) => setTyped(e.target.value)} />
        )}
      </div>
      <div className="cm-body" ref={body}>
        {bad ? <p className="cm-none">{_t("Нет связи. Попробуй ещё раз")} <button type="button" className="link-btn" onClick={() => setAgain((x) => x + 1)}>{_t("Повторить")}</button></p>
          : !cur ? <p className="cm-none">{_t("Загружаю…")}</p>
            : !cur.rows.length ? <p className="cm-none">{q ? _t("Ничего не нашлось.") : NONE[tab]()}</p>
              : <>
                {q && <h4>{_tj("Нашлось: {0}", cur.found)}</h4>}
                {(q ? [['', cur.rows] as [string, Msg[]]] : grouped(cur.rows)).map(([g, rows]) => (
                  <section key={g || 'q'}>
                    {g && <h4>{g}</h4>}
                    {tab === 'media' ? <div className="cm-grid">{rows.map((m) => <Tile key={m.id} m={m} onOpen={() => setView(cur.rows.indexOf(m))} />)}</div>
                      : rows.map((m) => (tab === 'files' ? <FileRow key={m.id} m={m} q={q} who={who(m)} onChat={() => void showInChat(chat, m.id)} />
                        : linksOf(m).map((l, i) => (
                          <div key={`${m.id}.${i}`} className="cm-row">
                            <a href={l.href} target="_blank" rel="noopener noreferrer">
                              <i className="cm-ic"><LinkIcon /></i>
                              <span><b><Mark t={l.title} q={q} /></b><small><u><Mark t={l.host} q={q} /></u> · {who(m)} · {dateOf(m.at)}</small></span>
                            </a>
                            <ToChat onClick={() => void showInChat(chat, m.id)} />
                          </div>
                        ))))}
                  </section>
                ))}
                <div ref={end} className="cm-end">{cur.more && _t("Загружаю…")}</div>
                {!cur.more && !q && tab !== 'links' && <p className="cm-keep">{_t("Фото, видео и файлы хранятся 90 дней. Нужное сохрани себе на телефон.")}</p>}
              </>}
      </div>
      {view >= 0 && cur && <Viewer rows={cur.rows} at={view} setAt={setView} who={who} sister={sister} more={() => void more()} onChat={(id) => void showInChat(chat, id)} />}
    </div>
  );
}

function ToChat({ onClick }: { onClick: () => void }) {
  return <button type="button" className="cm-go" aria-label={_t("Показать в чате")} title={_t("Показать в чате")} onClick={onClick}><Ic e="chat" /></button>;
}

/** The words that were looked for, marked in the text. */
function Mark({ t, q }: { t: string; q: string }): ReactNode {
  const i = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return i < 0 ? t : <>{t.slice(0, i)}<mark>{t.slice(i, i + q.length)}</mark>{t.slice(i + q.length)}</>;
}

function save(url: string, name: string) {
  const a = document.createElement('a');
  a.href = /^http/.test(url) ? `${url}&download=${encodeURIComponent(name)}` : url; // from the storage: ask it to send the video as a file
  a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}

function FileRow({ m, q, who, onChat }: { m: Msg; q: string; who: string; onChat: () => void }) {
  const [got, setGot] = useState<number | null>(null);
  const [bad, setBad] = useState(false);
  const f = m.file!;
  const ext = /\.([a-z0-9]{1,5})$/i.exec(f.name)?.[1].toUpperCase() ?? '';
  const kind = /^PDF$/.test(ext) ? 'pdf' : /^(XLSX?|CSV|ODS)$/.test(ext) ? 'xls' : /^(DOCX?|ODT|RTF|TXT)$/.test(ext) ? 'doc' : '';
  const open = async () => {
    if (got != null || !f.ok) return;
    setGot(0); setBad(false);
    const url = await chatFileUrl(m.id, setGot, f.size * 1.35).catch(() => '');
    setGot(null);
    if (url) save(url, f.name || 'file'); else setBad(true);
  };
  return (
    <div className={`cm-row${f.ok ? '' : ' gone'}`}>
      <button type="button" className="cm-file" aria-disabled={!f.ok} onClick={() => void open()}>
        <i className={`cm-ic ${kind}`}>{ext.slice(0, 4) || <Ic e="doc" />}</i>
        <span><b><Mark t={f.name || _t("Файл")} q={q} /></b>
          {got != null ? <ProgBar frac={got} left={_t("скачиваю {0} из {1}", mb(f.size * got), mb(f.size))} cls="cc-pg" />
            : <small>{bad ? _t("Не загрузилось, нажми ещё раз") : <>{f.ok ? sizeOf(f.size) : _t("файл больше не доступен")} · {who} · {dateOf(m.at)}</>}</small>}</span>
      </button>
      <ToChat onClick={onChat} />
    </div>
  );
}

/** One photo or video on the whole screen; a swipe (or the arrow keys) goes to the next one. */
function Viewer({ rows, at, setAt, who, sister, more, onChat }: { rows: Msg[]; at: number; setAt: (i: number) => void; who: (m: Msg) => string; sister: boolean; more: () => void; onChat: (id: number) => void }) {
  useLayer(true, () => setAt(-1));
  const fwdOn = useFwdReady();
  const [fwd, setFwd] = useState(false);
  const [got, setGot] = useState<{ id: number; url: string; frac: number; bad: boolean }>({ id: 0, url: '', frac: 0, bad: false });
  const x0 = useRef<number | null>(null);
  const m = rows[at], f = m.file!, film = isVideo(f);
  const url = got.id === m.id ? got.url : '';
  useEffect(() => {
    if (at >= rows.length - 5) more();
    if (!f.ok) return;
    let live = true;
    const set = (p: { url?: string; frac?: number; bad?: boolean }) => { if (live) setGot({ id: m.id, url: '', frac: 0, bad: false, ...p }); };
    set({});
    void chatFileUrl(m.id, (frac) => set({ frac }), f.size * 1.35).catch(() => '').then((u) => set(u ? { url: u } : { bad: true }));
    return () => { live = false; };
  }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d: number) => { if (rows[at + d]) setAt(at + d); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (fwd) return; if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape') history.back(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="cmv" role="dialog" aria-modal="true" aria-label={film ? _t("Видео") : _t("Фото")}>
      <div className="cm-hd">
        <button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button>
        <span><b>{who(m)}</b><small>{dateOf(m.at)}, {new Date(m.at).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' })}</small></span>
      </div>
      <div className="cmv-in"
        onPointerDown={(e) => { x0.current = e.isPrimary ? e.clientX : null; }}
        onPointerUp={(e) => { const d = x0.current === null ? 0 : e.clientX - x0.current; x0.current = null; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); }}
        onPointerCancel={() => { x0.current = null; }}>
        {url ? (film ? <video key={m.id} src={url} controls autoPlay playsInline /> : <img src={url} alt="" draggable={false} />)
          : <>{f.thumb && <img className="blur" src={f.thumb} alt="" draggable={false} style={f.w && f.h ? { aspectRatio: `${f.w} / ${f.h}` } : undefined} />}
            {!f.ok ? <p>{film ? _t("Видео хранилось 90 дней и больше не доступно") : _t("Фото хранилось 90 дней и больше не доступно")}</p>
              : got.id === m.id && got.bad ? <p>{_t("Нет связи. Попробуй ещё раз")}</p> : <ProgRing frac={got.id === m.id ? got.frac : 0} />}</>}
      </div>
      {m.body && <p className="cmv-cap">{m.body}</p>}
      <div className="cmv-bar">
        <button type="button" onClick={() => onChat(m.id)}><Ic e="chat" />{_t("Показать в чате")}</button>
        {fwdOn && canFwd(m) && <button type="button" onClick={() => setFwd(true)}><Ic e="forward" />{_t("Переслать")}</button>}
        {f.ok && <button type="button" disabled={!url} onClick={() => save(url, f.name || (film ? 'video.mp4' : 'photo.jpg'))}><DownIcon />{_t("Скачать")}</button>}
      </div>
      {fwd && <ForwardSheet msgs={[m]} sister={sister} onClose={() => setFwd(false)} />}
    </div>
  );
}

function LinkIcon() {
  return <svg className="li" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13.5a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1.200 1.200M14 10.500a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1.200-1.200" /></svg>;
}
function DownIcon() {
  return <svg className="li" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.500l5 5 5-5M4.500 20h15" /></svg>;
}
