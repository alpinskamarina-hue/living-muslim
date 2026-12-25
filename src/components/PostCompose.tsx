// «Новый пост» with attachments (24.12.2026, Ильгиз; supabase/post-social.sql): up to 10 photos, a video up to a minute,
// a voice message up to 3 minutes, documents, a link with a picture, a poll. Files go up on «Опубликовать», one by one
// (a video as soon as it is chosen, src/media.ts);
// what is already up is not sent again when the connection breaks.
import { useEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import { _t } from '../i18n';
import { NickLine } from './NickTake';
import { mb, ProgBar } from './Prog';
import { cloudMe, ensureMe, isDm, myCircles, signupName } from '../cloud';
import { shrinkPhoto } from '../posts';
import { b64Blob } from '../picCache';
import { picUrl } from '../pic';
import { CHAT_VIDEO_SEC, isVideo, shrinkVideo } from '../chatVideo';
import { mediaDrop, mediaFits, mediaReady, mediaUp } from '../media';
import { fileUp, linkCard, upostNew, type FileKind, type PostLink } from '../social';
import { useLayer } from '../layer';
import { useRecorder } from './CircleChat';
import { ERR, MIXED_OK } from './UserPosts';
import { clock, LinkCard, VoiceLine } from './PostFiles';

const MAX = 5 * 1024 * 1024;
const DOCS: Record<string, string> = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
interface Att { key: number; kind: FileKind; blob: Blob; name: string; url: string; sec?: number; bars?: number[]; w?: number; h?: number; thumb?: string; /** already on the server */ id?: number }
let keys = 0;

const POST_ERR: Record<string, string> = {
  file: _t("Одно из вложений не подошло. Убери его и попробуй ещё раз."),
  size: _t("Файл больше 5 МБ. Отправь ссылку на него"),
  poll: _t("Для опроса напиши вопрос в тексте поста и хотя бы 2 ответа."),
  share: _t("Этот пост нельзя переслать дальше."),
  slow: _t("Сервер не успел принять файл. Нажми «Опубликовать» ещё раз, отправка продолжится с того же места."),
  muted: _t("Сейчас ты не можешь писать посты."),
};

const sizeOfPic = (url: string) => new Promise<{ w: number; h: number }>((res) => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ w: 0, h: 0 }); i.src = url; });
/** A still of the video and its length: the feed shows it before the video is loaded. */
function still(url: string): Promise<{ thumb?: string; sec?: number }> {
  return new Promise((res) => {
    const v = document.createElement('video');
    const done = (r: { thumb?: string; sec?: number }) => { clearTimeout(t); v.removeAttribute('src'); v.load(); res(r); };
    const t = setTimeout(() => done({}), 6000);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onerror = () => done({});
    v.onloadeddata = () => { v.currentTime = Math.min(0.4, (v.duration || 1) / 2); };
    v.onseeked = () => {
      const sec = isFinite(v.duration) ? v.duration : undefined;
      for (const side of [420, 300, 200]) {
        const k = Math.min(1, side / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        try { c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height); const thumb = picUrl(c, 0.6); if (thumb.length < 19500) { done({ thumb, sec }); return; } } catch { break; }
      }
      done({ sec });
    };
    v.src = url;
  });
}

export function PostCompose({ photoFirst, sister, onClose, onDone }: { photoFirst: boolean; sister: boolean; onClose: () => void; onDone: (status: string, id: number) => void }) {
  useLayer(true, onClose);
  const circles = myCircles().filter((c) => !isDm(c.code));
  const [body, setBody] = useState('');
  const [atts, setAtts] = useState<Att[]>([]);
  const [link, setLink] = useState<{ on: boolean; u: string; busy?: boolean; card?: PostLink; pic?: Att }>({ on: false, u: '' });
  const [poll, setPoll] = useState<string[] | null>(null);
  const [cm, setCm] = useState(true);
  const [all, setAll] = useState(false);
  const [pick, setPick] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState<{ f: number; t: string } | null>(null);
  const [prep, setPrep] = useState<number | null>(null);
  const [early, setEarly] = useState<{ blob: Blob; f: number } | null>(null); // the video goes up while the post is being written
  const [msg, setMsg] = useState('');
  const photoIn = useRef<HTMLInputElement>(null), videoIn = useRef<HTMLInputElement>(null), docIn = useRef<HTMLInputElement>(null);
  const cancel = useRef<AbortController | null>(null);
  useEffect(() => { if (photoFirst) setTimeout(() => photoIn.current?.click(), 150); return () => cancel.current?.abort(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const live = useRef(atts); live.current = atts;
  const sending = useRef(false); sending.current = busy;
  useEffect(() => () => live.current.forEach((a) => { URL.revokeObjectURL(a.url); if (a.kind === 'video' && !sending.current) mediaDrop(a.blob); }), []);
  const of = (k: FileKind) => atts.filter((a) => a.kind === k);
  const add = (a: Omit<Att, 'key'>) => setAtts((l) => [...l, { ...a, key: ++keys }]);
  const drop = (key: number) => { atts.forEach((a) => { if (a.key === key && a.kind === 'video') mediaDrop(a.blob); }); setAtts((l) => l.filter((a) => a.key !== key)); };
  const recorder = useRecorder((blob, sec, bars) => add({ kind: 'voice', blob, name: '', url: URL.createObjectURL(blob), sec: Math.round(sec), bars }), 180);

  const addPhotos = async (fs: File[]) => {
    setMsg('');
    const room = 10 - of('photo').length;
    if (fs.length > room) setMsg(_t("В один пост помещается до 10 фото. Взял первые."));
    for (const f of fs.slice(0, room)) {
      const p = await shrinkPhoto(f);
      if (!p) { setMsg(ERR.photo); continue; }
      const s = await sizeOfPic(p.url), blob = b64Blob(p.b64, p.mime);
      add({ kind: 'photo', blob, name: '', url: URL.createObjectURL(blob), ...s });
    }
  };
  const addVideo = async (f: File) => {
    setMsg(''); setPrep(0);
    const ac = new AbortController(); cancel.current = ac;
    const v = await shrinkVideo(f, MAX, setPrep, ac.signal);
    setPrep(null);
    if (ac.signal.aborted || v === 'cancel') return;
    if (v === 'long') { setMsg(_t("Видео длиннее минуты. Обрежь его в галерее и отправь снова")); return; }
    let blob: Blob = f, name = f.name, w: number | undefined, h: number | undefined, thumb: string | undefined;
    if (v === 'novideo') { if (f.size > MAX || !/^video\/(mp4|webm|quicktime)$/.test(f.type)) { setMsg(_t("Этот телефон не смог уменьшить видео. Отправь видео покороче или ссылку")); return; } }
    else { blob = v.blob; name = v.name; w = v.w; h = v.h; thumb = v.thumb; }
    const url = URL.createObjectURL(blob), s = await still(url);
    if (s.sec && s.sec > CHAT_VIDEO_SEC + 2) { URL.revokeObjectURL(url); setMsg(_t("Видео длиннее минуты. Обрежь его в галерее и отправь снова")); return; }
    if (ac.signal.aborted) { URL.revokeObjectURL(url); return; }
    add({ kind: 'video', blob, name, url, w, h, thumb: s.thumb || thumb, sec: s.sec });
    if (cloudMe() && mediaFits(blob) && (await mediaReady()) && live.current.some((a) => a.blob === blob)) {
      await mediaUp(blob, (f) => setEarly({ blob, f }));
      setEarly((e) => (e?.blob === blob ? null : e));
    }
  };
  const addDoc = (f: File) => {
    const mime = DOCS[(/\.([a-z]+)$/i.exec(f.name)?.[1] ?? '').toLowerCase()];
    setMsg(!mime ? _t("Подходят только PDF и Word.") : f.size > MAX ? POST_ERR.size : '');
    if (mime && f.size <= MAX) add({ kind: 'doc', blob: new Blob([f], { type: mime }), name: f.name, url: '' });
  };
  const addLink = async () => {
    let u = link.u.trim();
    if (!u || link.busy) return;
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    try { if (!new URL(u).hostname.includes('.')) throw new Error('host'); } catch { setMsg(_t("Это не похоже на ссылку. Пример: https://living-muslim.app")); return; }
    setMsg(''); setLink({ ...link, u, busy: true });
    if (!cloudMe()) await ensureMe(signupName()).catch(() => null);
    const c = await linkCard(u);
    let pic: Att | undefined;
    if (c.img) try {
      const b = await (await fetch(c.img)).blob(), p = await shrinkPhoto(new File([b], 'l', { type: b.type }));
      if (p) { const blob = b64Blob(p.b64, p.mime); if (blob.size < 400000) pic = { key: ++keys, kind: 'link', blob, name: '', url: URL.createObjectURL(blob) }; }
    } catch { /* the card goes without a picture */ }
    setLink({ on: true, u, card: { u, t: c.t, s: c.s }, pic });
  };

  // a sister's face or voice goes only to sisters' and family circles unless she ticks another herself
  const own = atts.some((a) => a.kind === 'photo' || a.kind === 'video' || a.kind === 'voice');
  const okFor = (code: string) => !(sister && own) || MIXED_OK.has(circles.find((c) => c.code === code)?.kind ?? '');
  const on = (code: string) => pick[code] ?? okFor(code);
  const chosen = circles.filter((c) => on(c.code)).map((c) => c.code);
  const answers = (poll ?? []).map((x) => x.trim()).filter(Boolean);
  const files = [...of('photo'), ...of('video'), ...of('voice'), ...of('doc'), ...(link.card && link.pic ? [link.pic] : [])];
  const has = body.trim().length >= 2 || files.length > 0 || Boolean(link.card);
  const ready = (poll ? body.trim().length >= 2 && answers.length >= 2 : has) && (chosen.length > 0 || all) && prep == null && !recorder.rec;

  const send = async () => {
    if (busy) return;
    setBusy(true); setMsg('');
    if (!cloudMe()) await ensureMe(signupName()).catch(() => null);
    const total = files.reduce((s, a) => s + a.blob.size, 0) || 1;
    let gone = 0;
    const ids: number[] = [];
    for (const a of files) {
      if (!a.id) {
        const r = await fileUp({ kind: a.kind, mime: a.blob.type.split(';')[0], name: a.name, sec: a.sec, w: a.w || undefined, h: a.h || undefined, bars: a.bars, thumb: a.kind === 'video' ? a.thumb : undefined }, a.blob,
          (f) => setUp({ f: (gone + f * a.blob.size) / total, t: _t("вложения уходят на сервер") }));
        if (r.r !== 'ok' || !r.id) { setBusy(false); setUp(null); setMsg(r.r === 'often' ? _t("На сегодня вложений достаточно. Остальное можно завтра.") : POST_ERR[r.r] ?? ERR[r.r] ?? _t("Не получилось. Проверь интернет и попробуй ещё раз.")); return; }
        a.id = r.id; // kept on the object: a second try skips it
      }
      gone += a.blob.size;
      ids.push(a.id);
    }
    const r = await upostNew(body.trim(), chosen, all, ids, { link: link.card ?? undefined, poll: poll ? answers : undefined, ...(cm ? {} : { cm: false as const }) });
    setBusy(false); setUp(null);
    if (r.r === 'ok') { onDone(r.status || 'live', r.id ?? 0); history.back(); return; }
    if (r.r === 'file') files.forEach((a) => { a.id = undefined; }); // the server let them go: send them again
    setMsg(POST_ERR[r.r] ?? ERR[r.r] ?? _t("Не получилось. Проверь интернет и попробуй ещё раз."));
  };

  const tile = (ic: string, name: string, sub: string, run: () => void, off = false) => (
    <button type="button" className="soc-tile" disabled={off || busy} onClick={run}><Ic e={ic} /><b>{name}</b><small>{sub}</small></button>
  );
  const x = (label: string, run: () => void) => <button type="button" className="soc-x" aria-label={label} disabled={busy} onClick={run}><Ic e="✕" /></button>;
  const photos = of('photo');
  return (
    <div className="up-new" role="dialog" aria-label={_t("Новый пост")}>
      <div className="up-hd">
        <button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button>
        <b>{_t("Новый пост")}</b>
        <button type="button" className="up-go" disabled={!ready || busy} onClick={() => void send()}>{busy ? _t("Отправляю…") : _t("Опубликовать")}</button>
      </div>
      {up && <ProgBar frac={up.f} left={up.t} cls="up-pg" />}
      <div className="up-body soc-new">
        <textarea className="up-ta" rows={5} maxLength={1000} value={body} autoFocus={!photoFirst} onChange={(e) => setBody(e.target.value)}
          placeholder={poll ? _t("Напиши вопрос для опроса") : _t("Поделись: что получилось, что ищешь, совет, радость…")} />
        <span className="up-count">{body.length} / 1000</span>
        {photos.length > 0 && (
          <div className="soc-thumbs">
            {photos.map((a) => <span key={a.key}><img src={a.url} alt="" />{x(_t("Убрать фото"), () => drop(a.key))}</span>)}
            {photos.length < 10 && <button type="button" aria-label={_t("Добавить фото")} disabled={busy} onClick={() => photoIn.current?.click()}>+</button>}
          </div>
        )}
        {prep != null && <ProgBar frac={prep} left={_t("уменьшаю видео")} />}
        {of('video').map((a) => <div key={a.key} className="soc-att"><video src={a.url} controls playsInline preload="metadata" />{x(_t("Убрать видео"), () => drop(a.key))}{!up && early?.blob === a.blob && <ProgBar frac={early.f} left={_t("видео уже отправляется, пиши дальше")} />}</div>)}
        {recorder.rec && (
          <div className="soc-rec"><i className="cc-dot" /><b>{clock(recorder.sec)}</b><small>{_t("до 3 минут")}</small>
            <button type="button" onClick={() => recorder.stop(true)}>{_t("Отменить")}</button>
            <button type="button" className="p" onClick={() => recorder.stop(false)}>{_t("Готово")}</button></div>
        )}
        {recorder.msg && <p className="uo-msg" role="status">{recorder.msg}</p>}
        {of('voice').map((a) => <div key={a.key} className="soc-att"><VoiceLine id={-a.key} src={a.blob} sec={a.sec ?? 0} bars={a.bars} />{x(_t("Убрать голосовое"), () => drop(a.key))}</div>)}
        {of('doc').map((a) => <div key={a.key} className="soc-doc"><Ic e="doc" /><span><b>{a.name}</b><small>{mb(a.blob.size)}</small></span>{x(_t("Убрать документ"), () => drop(a.key))}</div>)}
        {link.on && (link.card
          ? <div className="soc-att"><LinkCard l={link.card} pic={link.pic?.url} />{x(_t("Убрать ссылку"), () => setLink({ on: false, u: '' }))}</div>
          : <div className="soc-lf"><input value={link.u} autoFocus type="url" inputMode="url" maxLength={500} placeholder="https://…" aria-label={_t("Ссылка")} onChange={(e) => setLink({ ...link, u: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void addLink(); } }} />
            <button type="button" className="pri-btn" disabled={!link.u.trim() || link.busy} onClick={() => void addLink()}>{link.busy ? _t("Смотрю…") : _t("Добавить")}</button>{x(_t("Убрать ссылку"), () => setLink({ on: false, u: '' }))}</div>)}
        {poll && (
          <div className="soc-pf">
            <div><b>{_t("Ответы опроса")}</b>{x(_t("Убрать опрос"), () => setPoll(null))}</div>
            {poll.map((v, i) => <input key={i} value={v} maxLength={80} placeholder={_t("Ответ {0}", i + 1)} aria-label={_t("Ответ {0}", i + 1)} onChange={(e) => setPoll(poll.map((y, j) => (j === i ? e.target.value : y)))} />)}
            {poll.length < 6 && <button type="button" className="link-btn" onClick={() => setPoll([...poll, ''])}>{_t("Ещё ответ")}</button>}
          </div>
        )}
        <p className="up-lbl">{_t("Добавить в пост")}</p>
        <div className="soc-tiles">
          {tile('gallery', _t("Фото"), _t("до 10 штук"), () => photoIn.current?.click(), photos.length >= 10)}
          {tile('video', _t("Видео"), _t("до 1 минуты"), () => videoIn.current?.click(), of('video').length > 0 || prep != null)}
          {tile('mic', _t("Голос"), _t("до 3 минут"), () => { void recorder.start(); recorder.release(); }, of('voice').length > 0 || Boolean(recorder.rec) || !recorder.supported)}
          {tile('doc', _t("Документ"), 'PDF, Word', () => docIn.current?.click(), of('doc').length >= 3)}
          {tile('link', _t("Ссылка"), _t("с картинкой"), () => setLink({ on: true, u: '' }), link.on)}
          {tile('poll', _t("Опрос"), _t("до 6 ответов"), () => setPoll(['', '']), Boolean(poll))}
        </div>
        <input ref={photoIn} id="up-file" type="file" accept="image/*" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; void addPhotos(fs.filter((f) => !isVideo(f))); }} />
        <input ref={videoIn} id="up-video" type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addVideo(f); }} />
        <input ref={docIn} id="up-doc" type="file" accept=".pdf,.doc,.docx" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) addDoc(f); }} />
        <NickLine where="post" />
        <p className="up-lbl">{_t("Кому показать")}</p>
        <div className="up-aud">
          <button type="button" aria-pressed={!all} onClick={() => setAll(false)}><i /><span><b>{_t("Мои круги")}</b><small>{_t("видят сразу")}</small></span></button>
          <button type="button" aria-pressed={all} onClick={() => setAll(true)}><i /><span><b>{_t("Все в Living Muslim")}</b><small>{_t("твои круги видят сразу, остальные после проверки Мухтасибом, обычно до минуты")}</small></span></button>
        </div>
        {circles.length > 0 && (
          <div className="up-cks">
            {circles.map((c) => (
              <label key={c.code} className="st-ck">
                <input type="checkbox" checked={on(c.code)} onChange={(e) => setPick({ ...pick, [c.code]: e.target.checked })} />
                <span>{c.title}</span>
                {!okFor(c.code) && <small className="st-lock">{_t("фото, видео и голос сестёр сюда не идут сами")}</small>}
              </label>
            ))}
          </div>
        )}
        {!circles.length && !all && <p className="up-hint">{_t("У тебя пока нет своих кругов. Выбери «Все в Living Muslim» или вступи в круг.")}</p>}
        {sister && own && all && <p className="up-hint">{_t("Пост сестры с фото, видео или голосом для всех увидят только сёстры.")}</p>}
        <div className="ps-opt soc-cmo"><span><b>{_t("Комментарии")}</b><small>{_t("можно выключить для этого поста")}</small></span>
          <button type="button" className={`uo-sw${cm ? ' on' : ''}`} aria-pressed={cm} aria-label={_t("Комментарии")} onClick={() => setCm(!cm)}><i /></button></div>
        <p className="up-hint">{_t("До 3 постов в день. Без рекламы и фетв. В тексте постов для всех без ссылок и ников, ссылку добавь кнопкой «Ссылка».")}</p>
      </div>
      {msg && <p className="uo-msg soc-err" role="status">{msg}</p>}
    </div>
  );
}
