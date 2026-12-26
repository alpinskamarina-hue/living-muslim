// «Пишу сам» in Сафир (26.12.2026, mockup /mnt/project-files/safir-own-post approved by Ильгиз): an own post with photos, an
// own reel or only a story, the same for Ильгиз and Карина. Three steps: what → how it looks in each network → when.
// Nothing is written or changed by a model; «Помощь Сафира» answers with a variant only when its button is pressed.
// Files go up at once (a video straight into our Blob store), the post is kept only by «Сохранить» or «Запланировать».
// Rules: src/safirOwn.js. Server: api/_safir_own.js. OwnView = an own post opened in the week.
import { useContext, useEffect, useRef, useState } from 'react';
import { TimePick } from './SafirTime';
import { SfMember, NetLook, PLAT_ICON, errText, fromLocal, hm, nStat, sfBestHour, toLocal, when } from './SafirPost';
import { OWN_LINKS, OWN_MAX, OWN_VIDEO_MB, STORY_NETS, ownLen, ownProblems, ownText, ownTitle, videoNo } from '../safirOwn.js';
import { SF_NET_NAME, ownOp, safirAct, safirOp, sfConn, sfLink, sfSmallPic, type SafirState, type SfItem, type SfPlat } from '../safir';

type Kind = 'pic' | 'reel' | 'story';
type Story = 'ig' | 'fb';
interface Pic { k: string; src: string; u: string; st: 'up' | 'ok' | 'err' }
interface Vid { src: string; u: string; st: 'up' | 'ok' | 'err'; prog: number; say: string; len: number; w: number; h: number; size: number; cover: string; coverU: string; coverT: number }
type Net = NonNullable<SfItem['script']['net']>;
const NETS: SfPlat[] = ['tg', 'ig', 'fb', 'th', 'yt'];
const REEL_NAME: Record<SfPlat, string> = { ig: 'Reels', fb: 'Reels', yt: 'Shorts', th: 'Threads', tg: 'Telegram' };
const TIMES = ['08:30', '12:30', '19:00', '21:00'];
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const key = () => Math.random().toString(36).slice(2);
const addDay = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dayName = (ymd: string, long = false) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', ...(long ? { month: 'long' } : {}), timeZone: 'UTC' }).replace(',', long ? ',' : '');
const today = () => toLocal(new Date().toISOString()).slice(0, 10);

/** The length and the size of a video, as far as this browser can open it (an iPhone HEVC file may stay closed in Chrome). */
function videoMeta(src: string): Promise<{ len: number; w: number; h: number }> {
  return new Promise((ok) => {
    const v = document.createElement('video');
    const end = (x: { len: number; w: number; h: number }) => { clearTimeout(t); v.removeAttribute('src'); ok(x); };
    const t = setTimeout(() => end({ len: 0, w: 0, h: 0 }), 12000);
    v.preload = 'metadata'; v.muted = true; v.playsInline = true;
    v.onloadedmetadata = () => end({ len: Number.isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : 0, w: v.videoWidth, h: v.videoHeight });
    v.onerror = () => end({ len: 0, w: 0, h: 0 });
    v.src = src;
  });
}
/** One frame of a video as a JPEG (data URL); '' when the browser cannot draw it. */
function frameOf(src: string, at: number): Promise<string> {
  return new Promise((ok) => {
    const v = document.createElement('video');
    const t = setTimeout(() => ok(''), 12000);
    const end = (x: string) => { clearTimeout(t); ok(x); };
    if (/^https:/.test(src)) v.crossOrigin = 'anonymous';
    v.preload = 'auto'; v.muted = true; v.playsInline = true;
    v.onloadeddata = () => { v.currentTime = Math.min(Math.max(0.05, at), Math.max(0.05, (v.duration || 1) - 0.05)); };
    v.onseeked = () => {
      try {
        const k = Math.min(1, 1080 / (v.videoWidth || 1080));
        const c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
        end(c.toDataURL('image/jpeg', 0.86));
      } catch { end(''); }
    };
    v.onerror = () => end('');
    v.src = src;
  });
}
const picUp = async (data: string) => { const r = await safirOp<{ u?: string }>({ act: 'pic_up', data, src: 'own' }).catch(() => ({ error: 'net', u: '' })); return r.u ? { u: r.u, err: '' } : { u: '', err: errText(r) }; };

/** Where it goes: a tile per network with a tick; what does not fit says why. */
export function Tiles({ nets, on, no, reel, toggle }: { nets: SfPlat[]; on: SfPlat[]; no: (p: SfPlat) => string; reel?: boolean; toggle: (p: SfPlat) => void }) {
  return <div className="own-tiles" style={{ gridTemplateColumns: `repeat(${Math.max(nets.length, 2)}, minmax(0, 1fr))` }}>{nets.map((p) => { const why = no(p); const y = on.includes(p); return (
    <button key={p} type="button" aria-pressed={y} disabled={Boolean(why)} aria-label={SF_NET_NAME[p]} onClick={() => toggle(p)}>
      <i className={`p-${p}`}>{PLAT_ICON[p]}</i><span>{reel ? REEL_NAME[p] : SF_NET_NAME[p]}</span>{why ? <small>{why}</small> : null}{y && <em aria-hidden>✓</em>}
    </button>); })}</div>;
}
/** The first question of «+ пост» (Ильгиз, 26.12.2026): where it goes — «Везде» or any networks. */
export function Where({ s, on, set, onNext }: { s: SafirState; on: SfPlat[]; set: (v: SfPlat[]) => void; onNext: () => void }) {
  const all = NETS.filter((p) => sfConn(s, p));
  const member = useContext(SfMember);
  const every = all.length > 0 && all.every((p) => on.includes(p));
  return <div className="sfo own-where"><p className="own-q">Куда публикуем?</p>
    <button type="button" className="own-all" aria-pressed={every} onClick={() => set(every ? [] : all)}><b>Везде</b><span>{all.map((p) => <i key={p} className={`p-${p}`}>{PLAT_ICON[p]}</i>)}</span><em aria-hidden>{every ? '✓' : ''}</em></button>
    <p className="tiny">или выбери одну, две, сколько нужно</p>
    <div className="own-list">{all.map((p) => <button key={p} type="button" aria-pressed={on.includes(p)} onClick={() => set(on.includes(p) ? on.filter((z) => z !== p) : NETS.filter((z) => z === p || on.includes(z)))}><i className={`p-${p}`}>{PLAT_ICON[p]}</i><b>{SF_NET_NAME[p]}</b><small>{p === 'yt' ? 'только видео' : p === 'ig' ? 'нужно фото или видео' : ''}</small><em aria-hidden>{on.includes(p) ? '✓' : ''}</em></button>)}</div>
    {!all.length && <p className="bs-warn">Ни одна сеть пока не подключена. {member ? 'Это делает Ильгиз.' : 'Это делается во вкладке «Комната».'}</p>}
    <div className="own-foot"><button type="button" className="p" disabled={!on.length} onClick={onNext}>{on.length ? 'Дальше' : 'Выбери сеть'}</button></div></div>;
}
/** What was chosen, in one line; opens for a change. */
export function WhereBar({ on, open, toggle, note }: { on: SfPlat[]; open: boolean; toggle: () => void; note?: string }) {
  return <><button type="button" className="own-card row own-link own-bar" aria-expanded={open} onClick={toggle}><span>{on.length ? on.map((p) => <i key={p} className={`p-${p}`}>{PLAT_ICON[p]}</i>) : null}<b>{on.length === 1 ? SF_NET_NAME[on[0]] : on.length ? `${on.length} ${on.length < 5 ? 'сети' : 'сетей'}` : 'Сети не выбраны'}</b></span><em>{open ? 'готово' : 'изменить ›'}</em></button>
    {note && <p className="tiny own-say" role="status">{note}</p>}</>;
}
const Sw = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className="own-sw" onClick={() => set(!on)}><i /></button>;

/** A story as the phone shows it. */
function StoryLook({ x, s }: { x: SfItem; s: SafirState }) {
  const pic = x.script.album?.[0]?.img || x.media.img;
  return <div className="own-story"><div className="own-story-b"><i /></div><small>{s.conn.ig?.name || 'livingmuslimapp'} · 24 ч</small>
    {x.kind === 'reel' ? <video src={x.media.video} poster={x.media.cover || undefined} controls playsInline preload="metadata" /> : pic ? <><img className="bg" src={pic} alt="" /><img src={pic} alt="" /></> : null}</div>;
}

export function OwnPost({ ymd, s, x, text0 = '', to: to0, onTo, switcher, onClose, onDone }: { ymd: string; s: SafirState; x?: SfItem; text0?: string; to?: SfPlat[]; onTo?: (v: SfPlat[]) => void; switcher?: JSX.Element; onClose: () => void; onDone: (id?: number) => void }) {
  const sc = x?.script || {};
  const best = sfBestHour(s) ?? 19;
  const star = TIMES.find((t) => Number(t.slice(0, 2)) === best) || '19:00';
  const [kind, setKind] = useState<Kind>(x ? (sc.only ? 'story' : x.kind === 'reel' ? 'reel' : 'pic') : to0?.join() === 'yt' ? 'reel' : 'pic');
  const [text, setText] = useState(sc.text || text0);
  const [net, setNet] = useState<Net>(sc.net || {});
  const [to, setToS] = useState<SfPlat[]>(() => (x ? x.plats : to0) || NETS.filter((p) => sfConn(s, p)));
  const setTo = (v: SfPlat[]) => { setToS(v); onTo?.(v); };
  const [pick, setPick] = useState(false);
  const [pics, setPics] = useState<Pic[]>(() => (sc.album || []).map((z) => ({ k: key(), src: z.img || z.u, u: z.u, st: 'ok' as const })));
  const [vid, setVid] = useState<Vid | null>(() => (x?.media.video ? { src: x.media.video, u: x.media.video, st: 'ok', prog: 1, say: '', len: x.media.len || 0, w: x.media.w || 0, h: x.media.h || 0, size: x.media.size || 0, cover: x.media.cover || '', coverU: x.media.cover || '', coverT: x.media.cover_t || 0 } : null));
  const [link, setLink] = useState(sc.link || '');
  const [links, setLinks] = useState(false);
  const [story, setStory] = useState<boolean | null>(x ? Boolean(sc.story?.length) : null); // null = as usual: on for a reel, off for photos
  const [sOff, setSOff] = useState<Story[] | null>(() => (sc.story?.length ? STORY_NETS.filter((p) => !sc.story!.includes(p)) : null)); // null = the networks he chose for the post
  const sOffNow = sOff ?? STORY_NETS.filter((p) => !to.includes(p));
  const [step, setStep] = useState<'what' | 'look' | 'when'>('what');
  const [tab, setTab] = useState<SfPlat>('tg');
  const [edit, setEdit] = useState(false);
  const [topic, setTopic] = useState(false);
  const [hint, setHint] = useState<{ text: string; say: string; how: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const start = x?.at && Date.parse(x.at) > Date.now() ? toLocal(x.at) : `${ymd}T${star}`;
  const [now, setNow] = useState(false);
  const [day, setDay] = useState(start.slice(0, 10));
  const [tm, setTm] = useState(start.slice(11, 16));
  const [split, setSplit] = useState(Boolean(Object.keys(sc.times || {}).length));
  const [times, setTimes] = useState<Partial<Record<SfPlat, string>>>(() => Object.fromEntries(Object.entries(sc.times || {}).map(([p, t]) => [p, toLocal(t as string)])));
  const [frame, setFrame] = useState<number | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const kept = useRef(new Set<string>(x?.media.video ? [x.media.video] : [])); // files that belong to a saved post
  const loose = useRef('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; abort.current?.abort(); if (loose.current && !kept.current.has(loose.current)) void ownOp({ act: 'own_drop', u: loose.current }); }; }, []);

  // ----- what goes out -----
  const isReel = kind === 'reel' || (kind === 'story' && Boolean(vid));
  const meta = vid ? { len: vid.len, w: vid.w, h: vid.h, size: vid.size } : null;
  const offered = NETS.filter((p) => sfConn(s, p) && (isReel || p !== 'yt'));
  const order = isReel ? (['ig', 'fb', 'yt', 'th', 'tg'] as SfPlat[]).filter((p) => offered.includes(p)) : offered;
  const no = (p: SfPlat) => (isReel ? (vid ? videoNo(meta, p) : '') : p === 'ig' && !pics.length ? 'нужно фото' : '');
  const sNo = (p: Story) => (!sfConn(s, p) ? 'не подключён' : isReel ? videoNo(meta, `${p}s`) : !pics.length ? 'нужно фото' : '');
  const sNets = STORY_NETS.filter((p) => !sOffNow.includes(p) && !sNo(p));
  const sOn = kind === 'story' || ((story ?? kind === 'reel') && sNets.length > 0);
  const nets = kind === 'story' ? sNets : order.filter((p) => to.includes(p) && !no(p));
  const storySw = (v: boolean) => { setStory(v); if (v && !sNets.length) setSOff([]); };
  const at = now ? new Date().toISOString() : fromLocal(`${day}T${tm}`);
  const draft: SfItem = {
    id: x?.id || 0, created: '', week: null, at, kind: isReel ? 'reel' : 'tg', plats: nets, topic: '', idea: '', src: 'own', link: '', model: '', dur: Math.round(vid?.len || 0), est: 0, cost: 0, status: 'script', err: '', edited: null, pub: {},
    script: { own: sc.own || 'я', link: kind === 'story' ? '' : link, text, net, story: sOn ? sNets : [], only: kind === 'story', times: {}, album: isReel ? [] : pics.map((p) => ({ u: p.src, img: p.src, how: 'raw' as const })) },
    media: isReel ? { video: vid?.src || '', cover: vid?.cover || '', len: vid?.len, w: vid?.w, h: vid?.h, size: vid?.size } : { img: pics[0]?.src || '' },
  };
  const url = sfLink(draft);
  const bad = kind === 'story' ? [] : nets.map((p) => [p, ownProblems(draft, p, url)] as const).filter(([, l]) => l.length);
  const has = isReel ? Boolean(vid) : kind === 'story' ? pics.length > 0 : Boolean(text.trim() || pics.length);
  const cur = nets.includes(tab as Story) ? tab : nets[0];
  const upN = pics.filter((p) => p.st === 'up').length + (isReel && vid?.st === 'up' ? 1 : 0);
  const broken = isReel ? vid?.st === 'err' : pics.some((p) => p.st === 'err');
  const go = (n: 'what' | 'look' | 'when') => { setStep(n); setSay(''); setHint(null); setEdit(false); setTopic(false); setTimeout(() => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30); };

  // ----- files -----
  const addPics = async (files: FileList | null) => {
    const list = [...(files || [])].slice(0, 10 - pics.length);
    if (!list.length) return;
    setSay((files?.length || 0) > list.length ? 'Можно до 10 фото, лишние не взял.' : '');
    for (const f of list) {
      const k = key();
      let src = '';
      try { src = await sfSmallPic(f); } catch { setSay(`Не открылось «${f.name}». Подходят JPG, PNG и WebP.`); continue; }
      setPics((l) => [...l, { k, src, u: '', st: 'up' }]);
      const r = await picUp(src);
      if (!alive.current) return;
      if (r.err) setSay(r.err);
      setPics((l) => l.map((z) => (z.k === k ? { ...z, u: r.u, st: r.u ? 'ok' : 'err' } : z)));
    }
  };
  const setCover = async (src: string, at0: number, data?: string) => {
    const pic = data || await frameOf(src, at0);
    if (!pic || !alive.current) return false;
    setVid((v) => (v && v.src === src ? { ...v, cover: pic, coverU: '', coverT: at0 } : v));
    const r = await picUp(pic);
    setVid((v) => (v && v.src === src && v.cover === pic ? { ...v, coverU: r.u } : v));
    return true;
  };
  const dropLoose = () => { if (loose.current && !kept.current.has(loose.current)) void ownOp({ act: 'own_drop', u: loose.current }); loose.current = ''; };
  const addVideo = async (f?: File | null) => {
    if (!f) return;
    setSay('');
    if (!/^video\//.test(f.type) && !/\.(mp4|mov|m4v)$/i.test(f.name)) { setSay('Это не видео. Подходят MP4 и MOV.'); return; }
    if (f.size > OWN_VIDEO_MB * 1048576) { setSay(`Видео ${Math.round(f.size / 1048576)} МБ, можно до ${OWN_VIDEO_MB}. Сохрани его в 1080p.`); return; }
    abort.current?.abort(); dropLoose();
    const src = URL.createObjectURL(f);
    const m = await videoMeta(src);
    if (!alive.current) return;
    setVid({ src, u: '', st: 'up', prog: 0, say: '', ...m, size: f.size, cover: '', coverU: '', coverT: 0 });
    if (m.w) void setCover(src, Math.min(1, m.len / 3));
    const put = (p: Partial<Vid>) => setVid((v) => (v && v.src === src ? { ...v, ...p } : v));
    const r = await ownOp<{ token?: string; path?: string; type?: string }>({ act: 'own_up', type: f.type, name: f.name.slice(-60), size: f.size }).catch(() => ({ error: 'net' }) as { error: string; token?: string; path?: string; type?: string });
    if (!r.token || !r.path) { put({ st: 'err', say: errText(r) }); return; }
    const ac = new AbortController(); abort.current = ac;
    try {
      const { put: up } = await import('@vercel/blob/client');
      const b = await up(r.path, f, { access: 'public', token: r.token, contentType: r.type, multipart: f.size > 20 * 1048576, abortSignal: ac.signal, onUploadProgress: (e) => put({ prog: e.percentage / 100 }) });
      if (!alive.current || ac.signal.aborted) { void ownOp({ act: 'own_drop', u: b.url }); return; }
      loose.current = b.url;
      put({ u: b.url, st: 'ok', prog: 1 });
    } catch (e) { if (!ac.signal.aborted) { console.error('own video', e); put({ st: 'err', say: 'Видео не загрузилось. Проверь интернет и нажми «Заменить».' }); } }
  };

  // ----- saving -----
  const send = async (goOut: boolean) => {
    if (busy) return;
    if (upN) { setSay('Файлы ещё загружаются, подожди немного.'); return; }
    setBusy(goOut ? 'go' : 'save'); setSay('');
    const r = await ownOp<{ ok?: boolean; id?: number }>({
      act: 'own_save', id: x?.id, kind: isReel ? 'reel' : 'tg', only: kind === 'story', text, net, plats: nets, story: sOn ? sNets : [], link: kind === 'story' ? '' : link,
      pics: isReel ? [] : pics.map((p) => p.u).filter(Boolean),
      media: isReel && vid ? { video: vid.u, cover: vid.coverU, cover_t: vid.coverT, len: vid.len, w: vid.w, h: vid.h, size: vid.size } : null,
      at, now: goOut && now, go: goOut, times: split && !now ? Object.fromEntries(nets.filter((p) => times[p]).map((p) => [p, fromLocal(times[p]!)])) : {},
    }).catch(() => ({ error: 'net' }) as { error: string; ok?: boolean; id?: number });
    setBusy('');
    if (!r.ok) { setSay(errText(r)); return; }
    if (vid?.u) kept.current.add(vid.u);
    onDone(r.id);
  };
  const help = async (how: 'err' | 'short' | 'net') => {
    setBusy(how); setSay(''); setHint(null);
    const r = await ownOp<{ text?: string; say?: string }>({ act: 'own_help', how, net: cur, text: ownText({ ...draft, script: { ...draft.script, link: '' } }, cur, '') }).catch(() => ({ error: 'net' }) as { error: string; text?: string; say?: string });
    setBusy('');
    if (r.error || !r.text) setSay(errText(r)); else setHint({ text: r.text, say: r.say || '', how });
  };
  const setNetText = (p: SfPlat, t: string) => setNet((n) => (p === 'yt' ? { ...n, yt: { ...(n.yt || {}), desc: t } } : { ...n, [p]: { ...(n[p] || {}), text: t } }));
  const netOwn = (p: SfPlat) => (p === 'yt' ? net.yt?.desc : net[p]?.text) || '';
  const takeHint = () => { if (!hint) return; if (hint.how === 'err' && !netOwn(cur)) setText(hint.text); else setNetText(cur, hint.text); setHint(null); };

  const head = (t: string) => <div className="kt-hd" ref={top}><b>{t}</b><button type="button" className="link-btn own-x" onClick={onClose} aria-label="Закрыть">×</button></div>;
  const status = say && <p className="tiny own-say" role="status">{say}</p>;
  const story2 = (p: Story) => { const w = sNo(p); return <button key={p} type="button" className="own-chip" aria-pressed={!sOffNow.includes(p) && !w} disabled={Boolean(w)} onClick={() => setSOff(sOffNow.includes(p) ? sOffNow.filter((z) => z !== p) : [...sOffNow, p])}>{PLAT_ICON[p]} {SF_NET_NAME[p]}{w ? ` · ${w}` : sOffNow.includes(p) ? '' : ' ✓'}</button>; };

  // ===== 1. what =====
  if (step === 'what') {
    const video = <>
      {vid ? <div className="own-vid">
        <div className="pv">{<video src={vid.src} poster={vid.cover || undefined} controls playsInline preload="metadata" />}{vid.len > 0 && <span>{mmss(vid.len)}</span>}</div>
        <div className="inf">
          <p className={`own-st ${vid.st}`} role="status">{vid.st === 'ok' ? '✓ Загружено' : vid.st === 'up' ? `Загружаю ${Math.round(vid.prog * 100)}%` : vid.say}{vid.st === 'up' && <i style={{ width: `${Math.round(vid.prog * 100)}%` }} />}</p>
          <p className="tiny">{vid.w ? `${vid.h / vid.w >= 1.6 ? 'Вертикальное 9:16' : vid.w > vid.h ? 'Горизонтальное' : 'Почти квадратное'}, ${Math.round(vid.len)} с, ${Math.max(1, Math.round(vid.size / 1048576))} МБ.` : 'Этот браузер не показывает такое видео, но сети его обычно принимают.'}
            {vid.w ? (order.every((p) => !videoNo(meta, p)) ? ' Подходит всем сетям.' : ` Не подходит: ${order.filter((p) => videoNo(meta, p)).map((p) => `${SF_NET_NAME[p]} (${videoNo(meta, p)})`).join(', ')}.`) : ''}</p>
          <div className="kt-chips">{vid.w > 0 && <button type="button" onClick={() => setFrame(frame === null ? vid.coverT : null)}>Обложка</button>}
            <label className="own-file">Заменить<input type="file" accept="video/mp4,video/quicktime,video/*" onChange={(e) => { void addVideo(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
          <p className="tiny">Звук и титры остаются твои.</p>
        </div>
      </div> : <label className="own-drop"><b>🎬 Выбрать видео</b><span>с телефона или компьютера · MP4 или MOV · до {OWN_VIDEO_MB} МБ</span><small>Лучше вертикальное 9:16, от 3 до 60 секунд: тогда подойдёт всем сетям и сторис</small>
        <input type="file" accept="video/mp4,video/quicktime,video/*" onChange={(e) => { void addVideo(e.target.files?.[0]); e.target.value = ''; }} /></label>}
      {vid && frame !== null && <Cover src={vid.src} len={vid.len} at={frame} onTake={async (t) => { if (await setCover(vid.src, t)) setFrame(null); else setSay('Не получилось взять кадр.'); }} />}
    </>;
    const photos = <><p className="tiny">{kind === 'story' ? 'Фото для сторис' : 'Фото (до 10, для Instagram обязательно)'}</p>
      <div className="own-pics">{(kind === 'story' ? pics.slice(0, 1) : pics).map((p, i) => <div key={p.k} className={p.st}><img src={p.src} alt={`Фото ${i + 1}`} />
        {i > 0 && <button type="button" className="mv" aria-label="Поставить раньше" onClick={() => setPics(pics.map((z, k) => (k === i - 1 ? p : k === i ? pics[i - 1] : z)))}>‹</button>}
        <button type="button" aria-label="Убрать фото" onClick={() => { setPics(pics.filter((z) => z.k !== p.k)); if (p.u && !(sc.album || []).some((z) => z.u === p.u)) void ownOp({ act: 'own_drop', u: p.u }); }}>×</button>{p.st === 'up' && <em>…</em>}{p.st === 'err' && <em>не ушло</em>}</div>)}
        {pics.length < (kind === 'story' ? 1 : 10) && <label>📷<span>добавить</span><input type="file" accept="image/*" multiple={kind !== 'story'} onChange={(e) => { void addPics(e.target.files); e.target.value = ''; }} /></label>}</div></>;
    const flip = (p: SfPlat) => setTo(to.includes(p) ? to.filter((z) => z !== p) : NETS.filter((z) => z === p || to.includes(z)));
    // a chosen network that does not take the post as it is now says why
    const left = to.filter((p) => sfConn(s, p) && !nets.includes(p)).map((p) => `${SF_NET_NAME[p]}: ${!order.includes(p) ? 'только видео' : no(p)}`);
    const where = <><WhereBar on={nets} open={pick} toggle={() => setPick(!pick)} note={pick ? '' : left.join(' · ')} />{pick && <Tiles nets={order} on={nets} no={no} reel={isReel} toggle={flip} />}</>;
    return <div className="kt-dr sf-addsheet sfo">
      {head(x ? 'Правка поста' : `Новый пост · ${dayName(ymd, true)}`)}
      {switcher}
      {!x && <div className="kt-chips own-kinds">{([['pic', 'Пост с фото'], ['reel', 'Свой рилс'], ['story', 'Только сторис']] as [Kind, string][]).map(([k, t]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setSay(''); }}>{t}</button>)}</div>}
      {kind !== 'story' && where}
      {kind === 'reel' && video}
      {kind === 'story' && <><p className="tiny">Видится 24 часа, потом исчезает. Видео до 60 секунд или одно фото, без кнопок-ссылок и стикеров.</p>
        {!pics.length && video}{!vid && photos}<p className="tiny">Куда</p><div className="own-chips">{STORY_NETS.map(story2)}</div></>}
      {kind !== 'story' && <>
        <p className="tiny">{kind === 'reel' ? 'Подпись' : 'Текст'}</p>
        <textarea className="own-text" aria-label={kind === 'reel' ? 'Подпись' : 'Текст'} value={text} rows={kind === 'reel' ? 4 : 8} maxLength={OWN_MAX.fb} onChange={(e) => setText(e.target.value)} placeholder={kind === 'reel' ? 'О чём ролик, одной-двумя фразами' : 'Пиши как есть: этот текст уйдёт во все сети. Потом можно поправить для каждой.'} />
        {(text.trim() || pics.length > 0) && <div className="own-cnt">{nets.map((p) => { const n = ownLen(ownText(draft, p, url), p); const w = ownProblems(draft, p, url)[0]; return <span key={p} className={w && !(isReel && !vid) ? 'no' : ''}>{w && !(isReel && !vid) ? '!' : '✓'} {SF_NET_NAME[p]}{p === 'th' || n > OWN_MAX[p] ? ` ${n} из ${OWN_MAX[p]}` : w && !(isReel && !vid) ? `: ${w}` : ''}</span>; })}</div>}
      </>}
      {kind === 'pic' && photos}
      {kind === 'reel' && <><div className="own-card row"><div><b>Ещё и в сторис</b><small>{vid && !sNets.length ? `${sNo('ig') || sNo('fb') || 'включи Instagram или Facebook'}` : sNets.map((p) => SF_NET_NAME[p]).join(' и ')}</small></div><Sw label="Ещё и в сторис" on={sOn} set={storySw} /></div></>}
      {kind !== 'story' && <><p className="tiny">Ссылка (можно пусто)</p>
        <button type="button" className="own-card row own-link" aria-expanded={links} onClick={() => setLinks(!links)}><span>{link ? OWN_LINKS.find(([p]) => p === link)?.[1] : 'Без ссылки'}</span><em>{links ? 'свернуть' : link ? 'сменить ›' : 'выбрать сервис ›'}</em></button>
        {links && <div className="kt-chips"><button type="button" aria-pressed={!link} onClick={() => { setLink(''); setLinks(false); }}>Без ссылки</button>{OWN_LINKS.map(([p, t]) => <button key={p} type="button" aria-pressed={link === p} onClick={() => { setLink(p); setLinks(false); }}>{t}</button>)}</div>}</>}
      {status}
      {!nets.length && (has || kind === 'story') && <p className="bs-warn">Выбери хотя бы одну сеть.</p>}
      <div className="own-foot"><button type="button" disabled={!has || !nets.length || !!busy || upN > 0 || broken} onClick={() => send(false)}>{busy === 'save' ? '…' : 'Сохранить'}</button>
        <button type="button" className="p" disabled={!has || !nets.length || !!busy} onClick={() => go('look')}>Дальше: посмотреть</button></div>
    </div>;
  }

  // ===== 2. how it looks =====
  if (step === 'look') {
    const probs = kind === 'story' ? [] : ownProblems(draft, cur, url);
    return <div className="kt-dr sf-addsheet sfo">
      {head('Как выйдет')}
      <div className="own-tabs" role="tablist">{nets.map((p) => <button key={p} type="button" role="tab" aria-selected={cur === p} onClick={() => { setTab(p); setEdit(false); setHint(null); setTopic(false); }}><i className={`p-${p}`}>{PLAT_ICON[p]}</i>{SF_NET_NAME[p]}{bad.some(([z]) => z === p) && <b>!</b>}</button>)}</div>
      {kind === 'story' ? <StoryLook x={draft} s={s} /> : <NetLook x={draft} p={cur} s={s} />}
      <p className={`own-ok${probs.length ? ' no' : ''}`} role="status">{kind === 'story' ? `✓ Сторис ${SF_NET_NAME[cur]} на 24 часа` : probs.length ? `Не выйдет в ${SF_NET_NAME[cur]}: ${probs.join(', ')}` : `✓ Всё по стандартам ${SF_NET_NAME[cur]}`}</p>
      {kind !== 'story' && <>
        <div className="kt-chips"><button type="button" aria-pressed={edit} onClick={() => setEdit(!edit)}>✎ Править только здесь</button>
          {cur === 'th' && <button type="button" aria-pressed={topic} onClick={() => setTopic(!topic)}>Тема: {net.th?.tag || 'нет'}</button>}
          {netOwn(cur) && <button type="button" onClick={() => { setNetText(cur, ''); setEdit(false); }}>↺ Вернуть общий текст</button>}</div>
        {topic && cur === 'th' && <input className="own-in" value={net.th?.tag || ''} maxLength={50} aria-label="Тема Threads" placeholder="Например: Семья" onChange={(e) => setNet({ ...net, th: { ...(net.th || {}), tag: e.target.value.replace(/^#/, '') } })} />}
        {edit && <>{cur === 'yt' && <input className="own-in" aria-label="Заголовок Shorts" maxLength={90} value={net.yt?.title ?? ownTitle(draft)} onChange={(e) => setNet({ ...net, yt: { ...(net.yt || {}), title: e.target.value } })} />}
          <textarea className="own-text" aria-label={`Текст для ${SF_NET_NAME[cur]}`} rows={7} maxLength={OWN_MAX.fb} value={netOwn(cur) || text} onChange={(e) => setNetText(cur, e.target.value)} />
          <p className="tiny">Меняется только {SF_NET_NAME[cur]}, остальные сети останутся с общим текстом.</p></>}
        <div className="own-card"><b>Помощь Сафира, если захочешь</b><small>Сам он твой текст не меняет. По кнопке: проверить ошибки, сократить, сделать версию для сети. Пара центов за просьбу.</small>
          <div className="kt-chips">{([['err', 'Ошибки'], ['short', 'Короче'], ['net', 'Для этой сети']] as const).map(([k, t]) => <button key={k} type="button" disabled={!!busy || !(netOwn(cur) || text).trim()} onClick={() => help(k)}>{busy === k ? 'Смотрю…' : t}</button>)}</div>
          {hint && <div className="own-hint"><small>{hint.say}</small><p>{hint.text}</p><div className="kt-chips"><button type="button" onClick={takeHint}>Взять</button><button type="button" onClick={() => setHint(null)}>Оставить моё</button></div></div>}</div>
      </>}
      {status}
      <div className="own-foot"><button type="button" onClick={() => go('what')}>Назад</button><button type="button" className="p" onClick={() => go('when')}>Дальше: когда</button></div>
    </div>;
  }

  // ===== 3. when =====
  const t0 = today();
  const days = Array.from({ length: 4 }, (_, k) => addDay(t0, k));
  const vals = split ? nets.map((p) => times[p] || `${day}T${tm}`) : [`${day}T${tm}`];
  const past = !now && vals.some((v) => Date.parse(fromLocal(v)) < Date.now() + 30e3);
  const whenT = now ? 'Сейчас' : new Set(vals).size > 1 ? 'У каждой сети своё время' : `${dayName(vals[0].slice(0, 10), true)}, ${vals[0].slice(11, 16)}`;
  return <div className="kt-dr sf-addsheet sfo">
    {head('Когда выйдет')}
    <div className="own-seg"><button type="button" aria-pressed={now} onClick={() => setNow(true)}>Сейчас</button><button type="button" aria-pressed={!now} onClick={() => setNow(false)}>По времени</button></div>
    {!now && <>
      <p className="tiny">День</p>
      <div className="kt-chips own-kinds">{days.map((d) => <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)}>{dayName(d)}</button>)}
        <label className={`own-file${days.includes(day) ? '' : ' on'}`}>{days.includes(day) ? 'дата…' : dayName(day)}<input type="date" min={t0} max={addDay(t0, 59)} value={day} onChange={(e) => { if (e.target.value) setDay(e.target.value); }} /></label></div>
      <p className="tiny">Время (Амстердам)</p>
      <div className="kt-chips own-kinds">{TIMES.map((t) => <button key={t} type="button" aria-pressed={tm === t} onClick={() => setTm(t)}>{t}{t === star ? ' ★' : ''}</button>)}<TimePick value={tm} on={!TIMES.includes(tm)} label="любое" onChange={setTm} /></div>
      {nets.length > 1 && <button type="button" className="own-card row own-link" aria-expanded={split} onClick={() => setSplit(!split)}><span>Своё время у каждой сети</span><em>{split ? 'одно на всех' : 'настроить ›'}</em></button>}
      {split && nets.map((p) => <label key={p} className="own-net"><i className={`p-${p}`}>{PLAT_ICON[p]}</i><span>{SF_NET_NAME[p]}</span><input type="datetime-local" value={times[p] || `${day}T${tm}`} onChange={(e) => { if (e.target.value) setTimes({ ...times, [p]: e.target.value }); }} /></label>)}
      {past && <p className="bs-warn">Это время уже прошло, выбери позже.</p>}
    </>}
    {kind !== 'story' && <div className="own-card"><div className="row"><div><b>Сторис на 24 часа</b><small>{isReel ? 'тот же ролик' : 'первое фото'}, вместе с постом</small></div><Sw label="Сторис на 24 часа" on={sOn} set={storySw} /></div>
      {(sOn || !sNets.length) && <div className="own-chips">{STORY_NETS.map(story2)}</div>}<small>До 60 секунд. Кнопку-ссылку и стикеры соцсети через наш кабинет ставить не дают.</small></div>}
    <div className="own-card"><b>{whenT}</b><span>{kind === 'story' ? `Сторис: ${nets.map((p) => SF_NET_NAME[p]).join(', ')}` : nets.map((p) => SF_NET_NAME[p]).join(', ')}{sOn && kind !== 'story' ? ' + сторис' : ''}</span>
      <small>{isReel ? `видео ${Math.round(vid?.len || 0)} с` : pics.length ? `${pics.length} фото` : 'без фото'} · текст твой, без ИИ · бесплатно</small></div>
    {bad.map(([p, l]) => <p key={p} className="bs-warn">{SF_NET_NAME[p]}: {l.join(', ')}. <button type="button" className="link-btn" onClick={() => { setTab(p); go('look'); }}>Поправить</button></p>)}
    {upN > 0 && <p className="tiny" role="status">{isReel ? `Видео ещё загружается: ${Math.round((vid?.prog || 0) * 100)}%` : 'Фото ещё загружаются…'}</p>}
    {broken && <p className="bs-warn">{isReel ? vid?.say : 'Не все фото загрузились: убери их и добавь ещё раз.'}</p>}
    <p className="own-ok">{now ? 'Выйдет в течение минуты. Видео сети обрабатывают ещё несколько минут.' : 'Пост выйдет сам. До выхода его можно поправить, перенести или отменить.'}</p>
    {status}
    <div className="own-foot"><button type="button" onClick={() => go('look')}>Назад</button><button type="button" className="p" disabled={!!busy || past || upN > 0 || broken || bad.length > 0 || !nets.length} onClick={() => send(true)}>{busy === 'go' ? '…' : now ? 'Опубликовать' : 'Запланировать'}</button></div>
  </div>;
}

function Cover({ src, len, at, onTake }: { src: string; len: number; at: number; onTake: (t: number) => Promise<void> }) {
  const v = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(at);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (v.current) v.current.currentTime = t; }, [t]);
  return <div className="own-card own-cover"><b>Обложка</b><video ref={v} src={src} muted playsInline preload="auto" />
    <input type="range" aria-label="Кадр" min={0} max={Math.max(0.5, len - 0.1)} step={0.1} value={t} onChange={(e) => setT(Number(e.target.value))} />
    <div className="kt-chips"><button type="button" disabled={busy} onClick={async () => { setBusy(true); await onTake(t); setBusy(false); }}>{busy ? '…' : `Взять кадр ${mmss(t)}`}</button></div>
    <small>Встанет в Instagram и Telegram. Facebook, YouTube и Threads выбирают кадр сами.</small></div>;
}

/** Who wrote a post, for the week and the statistics. */
export const byOf = (x: SfItem) => (x.script?.own ? `✎ ${x.script.own}` : '✦ Сафир');

/** An own post opened in the week: how it looks, where it stands, and what can be done with it. */
export function OwnView({ x, s, reload }: { x: SfItem; s: SafirState; reload: () => void }) {
  const only = Boolean(x.script.only);
  const nets = x.plats.length ? x.plats : (['tg'] as SfPlat[]);
  const [tab, setTab] = useState<SfPlat>(nets[0]);
  const cur = nets.includes(tab) ? tab : nets[0];
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const run = async (f: () => Promise<string | void>) => { setBusy(true); setSay(''); try { const r = await f(); if (r) setSay(r); } catch { setSay('Нет связи.'); } setBusy(false); reload(); };
  const now = () => run(async () => {
    if (x.status === 'sched') await safirAct(x.id, 'back');
    if (x.status === 'fail' || Object.keys(x.pub?.err || {}).length) await safirOp({ act: 'unerr', id: x.id, to: x.status === 'fail' ? (x.kind === 'reel' ? 'ready' : 'script') : undefined });
    const r = await safirAct(x.id, 'go', new Date().toISOString());
    return r?.r === 'ok' ? 'Отправляю: выйдет в течение минуты.' : 'Не получилось. Обнови страницу.';
  });
  if (edit) return <OwnPost ymd={x.at ? toLocal(x.at).slice(0, 10) : today()} s={s} x={x} onClose={() => setEdit(false)} onDone={() => { setEdit(false); reload(); }} />;
  const line = (p: SfPlat | 'igs' | 'fbs', name: string) => { const pub = x.pub?.[p]; const err = x.pub?.err?.[p]; const no = p === 'igs' || p === 'fbs' ? '' : sfConnNo(s, p); return (
    <div key={p} className="own-line"><i className={`p-${p.slice(0, 2)}`}>{PLAT_ICON[p.slice(0, 2) as SfPlat]}</i><span><b>{name}</b><small className={err && !pub?.id ? 'no' : ''}>{pub?.id ? `вышло ${hm(pub.at)}${nStat(pub.stats) ? ` · ${nStat(pub.stats)}` : ''}` : err ? `не вышло: ${err.m}` : no || (x.status === 'sched' ? `выйдет ${when(x.script.times?.[p.slice(0, 2) as SfPlat] || x.at)}` : x.status === 'out' ? 'не вышло' : 'готово')}</small></span>{pub?.url && <a href={pub.url} target="_blank" rel="noopener">Открыть</a>}</div>); };
  const editable = ['script', 'ready', 'sched', 'fail'].includes(x.status);
  return <div className="sfp-post sfo own-view">
    <p className="tiny">{byOf(x)} · {only ? 'сторис на 24 часа' : x.kind === 'reel' ? 'свой рилс' : 'свой пост'}, без ИИ{x.script.link ? ` · ссылка: ${OWN_LINKS.find(([p]) => p === x.script.link)?.[1] || x.script.link}` : ''}</p>
    {!only && nets.length > 1 && <div className="own-tabs" role="tablist">{nets.map((p) => <button key={p} type="button" role="tab" aria-selected={cur === p} onClick={() => setTab(p)}><i className={`p-${p}`}>{PLAT_ICON[p]}</i>{SF_NET_NAME[p]}</button>)}</div>}
    {only ? <StoryLook x={x} s={s} /> : <NetLook x={x} p={cur} s={s} />}
    <div className="own-card">{!only && x.plats.map((p) => line(p, SF_NET_NAME[p]))}{(x.script.story || []).map((p) => line(`${p}s` as 'igs' | 'fbs', `Сторис ${SF_NET_NAME[p]}`))}</div>
    {say && <p className="tiny own-say" role="status">{say}</p>}
    <div className="sfp-bar">
      {editable && <button type="button" className="p" disabled={busy} onClick={() => setEdit(true)}>✎ Править{x.status === 'sched' ? ' или перенести' : ' и запланировать'}</button>}
      {editable && <button type="button" disabled={busy} onClick={now}>{x.status === 'fail' ? 'Опубликовать ещё раз' : 'Сейчас'}</button>}
      {x.status === 'sched' && <button type="button" disabled={busy} onClick={() => run(async () => { await safirAct(x.id, 'back'); return 'Не выйдет, пока не запланируешь снова.'; })}>Отменить выход</button>}
      {x.status === 'out' && !x.media.gone && <button type="button" disabled={busy} onClick={() => run(async () => { const r = await safirOp({ act: 'dup', id: x.id }); return r.error ? errText(r) : 'Сделал копию на следующий день, она ждёт тебя.'; })}>⧉ Дублировать</button>}
      {editable && <button type="button" disabled={busy} onClick={() => { if (window.confirm('Убрать этот пост вместе с файлами?')) void run(async () => { const r = await ownOp({ act: 'own_del', id: x.id }); return r.error ? errText(r) : ''; }); }}>🗑 Убрать</button>}
    </div>
  </div>;
}
const sfConnNo = (s: SafirState, p: SfPlat) => (sfConn(s, p) ? '' : 'сеть не подключена');
