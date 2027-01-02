import { picOf } from '../svcShop';
import '../chatFont';
import { openLabel, openSvc, svcInMsg, type SvcInMsg } from '../svcCard';
import { iStop, iType, typingLine, useIRecord, useTypers } from '../typing';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Ic, IcT, Rx } from './LIcon';
import { FounderMark } from './FounderBadge';
import { FirstMark } from './Rewards';
import { isVideo } from '../chatVideo';
import { shrinkStop, warmVideo } from '../media';
import { FILE_MAX, callsAi, canEdit, menOf, trReady, type ChatApi, type Msg, type MsgRef, type ReadState } from '../chat';
import { aiName } from '../assistant';
import { placeOf } from '../plansCloud';
import { setAskFor } from '../cweek';
import type { Member, Reacts } from '../circle';
import { askAnswers } from '../cweek';
import { currentCircle, blockUser, circlePeople, isDm, type CirclePerson } from '../cloud';
import { menCalls, menRef, menSplit } from '../mentions';
import { MenJump, MenPick, useMenPick } from './Mentions';
import { playVoice, unlock } from '../voicePlay';
import { HEARD_AT, markHeard, useHeard } from '../heard';
import { clockOf, useRecorder } from './recorder';
import { openArticle, openPostParam, openStory } from '../social';
import { useBlog } from '../blogFeed';
import { logError } from '../errlog';
import { ensureLive, useLoc, useLocReady } from '../location';
import { LiveMap, LocCard, LocSheet } from './Location';
import { prayerTimes } from '../prayer';
import { enablePush, currentSubscription, DEFAULT_PREFS } from '../push';
import type { AppState } from '../types';
import { plural } from '../dates';
import { _t, _tj, LANG, LOC, isEn } from '../i18n';
import { DAY_AYAHS } from '../ayahs';
import { Globe, TrText, WordsCtx } from './TrText';
import { chatLangs, fromLabel, inLabel, langName, offerOn, outLang, rememberSent, sentOriginal, setOutLang, translateOut, useTrSettings, voiceAuto } from '../translate';
import { isJoin, joinText } from '../circleInvite';
import { sexOf } from './Words';
import { openPerson, personOk, INTENTS, type IntentKind } from '../person';
import { useSec } from '../usage';
import { CallLine, isMissed } from './Calls';
import { RoomCard, RoomLine } from './Room';
import { LessonCard, LessonLine } from './Lesson';
import { RecCard } from './LessonRec';
import type { LessonLook } from '../lesson';
import type { SrvRoom } from '../room';
import { useLayer } from '../layer';
import { isSister } from '../sisters';
import { canFwd, fwdErr, FWD_MANY, FWD_MSGS, useFwdReady } from '../forward';
import { ForwardSheet, FwdHideSheet, FwdHint } from './Forward';
import { ProgBar, ProgRing, mb, useEta } from './Prog';
import { firstLink, linkParts, takeGoto } from '../chatMedia';
import { usePasteFiles } from '../paste';
import { LinkCard, useLinkOut } from './LinkPrev';
import { isOut } from '../outbox';
import { snapGet, snapPut } from '../snap';

type Names = Record<string, { name: string; avatarUrl: string; color: string } | undefined>;

/** "Send to Circle" from a blog article: /app/?blog=/blog/slug/&bt=Title, kept until it is sent or dismissed. */
function blogShare(): { u: string; h: string } | null {
  try { const x = JSON.parse(sessionStorage.getItem('lm.blogShare') || 'null'); return x && /^\/(en\/)?blog\/[a-z0-9-]+\/$/.test(x.u) ? { u: x.u, h: String(x.h || '').slice(0, 160) } : null; } catch { return null; }
}
function clearBlogShare() { try { sessionStorage.removeItem('lm.blogShare'); } catch { /* */ } }

interface Kept { text: string; ref: MsgRef | null; men?: CirclePerson[] }
/** Voice messages that did not go, by chat: they wait there also when another chat was open meanwhile. */
interface LostVoice { blob: Blob; sec: number; bars: number[]; ref: MsgRef | null }
const lostVoices = new Map<string, LostVoice>();
export interface Draft { text: string; ref: MsgRef | null; label?: string }

const NONE: CirclePerson[] = [];
const QUICK = [_t("🤲 Амин"), _t("✨ МашаАллах"), _t("💪 Я с тобой")];
const EMOJI = ['🤲', '❤️', '✨', '💪', '👍'];
const RX_NAME: Record<string, string> = { '🤲': _t("Амин"), '❤️': _t("Люблю ради Аллаха"), '✨': _t("МашаАллах"), '💪': _t("Я с тобой"), '👍': _t("Согласен") };
const PRAYER: Record<string, string> = { fajr: _t("Фаджр"), dhuhr: _t("Зухр"), asr: _t("Аср"), maghrib: _t("Магриб"), isha: _t("Иша") };

const hm = (iso: string) => new Date(iso).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
const dayKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function dayLabel(iso: string) {
  const d = new Date(iso), now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(now.toISOString())) return _t("Сегодня");
  if (dayKey(iso) === dayKey(y.toISOString())) return _t("Вчера");
  return d.toLocaleDateString(LOC, { day: 'numeric', month: 'long', weekday: 'short' });
}

/** The prayer that started less than 20 minutes ago, if any. */
function prayerNow(state: AppState): string {
  try {
    const t = prayerTimes(state.settings, new Date());
    const now = Date.now();
    for (const a of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) if (now >= t[a].getTime() && now - t[a].getTime() < 20 * 60000) return PRAYER[a];
  } catch { /* no place set */ }
  return '';
}

const ANCH = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
/** The prayer whose time it is now (from its start until the next one), or '' before Fajr / without a place. */
function prayerOfNow(state: AppState): string {
  try {
    const t = prayerTimes(state.settings, new Date());
    let cur = '';
    for (const a of ANCH) if (Date.now() >= t[a].getTime()) cur = a;
    return cur;
  } catch { return ''; }
}
/** Prayer periods of a day, for dividers in the chat: [start ms, anchor]. */
const periodCache = new Map<string, [number, string][]>();
function periodOf(state: AppState, iso: string): [number, string] | null {
  const d = new Date(iso);
  const k = `${dayKey(iso)}|${state.settings.lat}|${state.settings.lng}|${state.settings.method}`;
  let list = periodCache.get(k);
  if (!list) {
    try { const t = prayerTimes(state.settings, d); list = ANCH.map((a) => [t[a].getTime(), a] as [number, string]); } catch { list = []; }
    periodCache.set(k, list);
  }
  let got: [number, string] | null = null;
  for (const x of list) if (d.getTime() >= x[0]) got = x;
  return got;
}
const POLL_E = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];
export interface ChatAction { ic: string; label: string; run: () => void; c?: string }

/** One line for a message in quotes and previews. */
export function shortOf(m: Msg, n = 90) {
  if (m.kind === 'voice') return _t("🎙 Голосовое");
  if (m.ref?.t === 'call') return m.ref.k === 'done' || m.ref.k === 'declined' || m.ref.s ? _t("📞 Звонок") : _t("📞 Пропущенный звонок");
  if (m.ref?.t === 'room') return _t("📞 Разговор");
  if (m.ref?.t === 'lesson') return `🎓 ${m.body.replace(/^🎓 Урок:?\s*/, '').slice(0, n) || _t("Урок")}`;
  if (m.ref?.t === 'lrec') return `🎧 ${_t("Запись урока")}`;
  if (m.ref?.t === 'poll') return `📊 ${m.body.slice(0, n)}`;
  if (m.ref?.t === 'pr') return `✅ ${m.body.slice(0, n)}`;
  if (m.ref?.t === 'post') return `📣 ${m.body.slice(0, n)}`;
  if (m.ref?.t === 'blog') return `📖 ${(m.ref.h || m.body).slice(0, n)}`;
  if (m.ref?.t === 'story') return `◉ ${(m.ref.n || m.body).slice(0, n)}`;
  if (m.ref?.t === 'upost') return `📝 ${(m.ref.h || m.body).slice(0, n)}`;
  const svc = svcInMsg(m);
  if (svc) return [svc.card.n, svc.words || svc.card.h].filter(Boolean).join(' · ').slice(0, n);
  if (m.kind === 'photo') return _t("📷 Фото") + (m.body ? ` · ${m.body.slice(0, n)}` : '');
  if (m.kind === 'file' && m.file && isVideo(m.file)) return _t("🎬 Видео") + (m.body ? ` · ${m.body.slice(0, n)}` : '');
  if (m.kind === 'file') return `📄 ${m.file?.name || _t("Файл")}` + (m.body ? ` · ${m.body.slice(0, n)}` : '');
  return m.body.slice(0, n);
}
export const sizeOf = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} ${_t("МБ")}` : `${Math.max(1, Math.round(b / 1024))} ${_t("КБ")}`);
const iconOf = (name: string) => (/\.pdf$/i.test(name) ? '📕' : /\.(docx?|odt|rtf|txt)$/i.test(name) ? '📝' : /\.(xlsx?|csv|ods)$/i.test(name) ? '📊' : /\.(pptx?|key)$/i.test(name) ? '📽' : /\.(zip|rar|7z)$/i.test(name) ? '🗜' : /\.(mp3|m4a|ogg|wav)$/i.test(name) ? '🎵' : /\.(mp4|mov|webm)$/i.test(name) ? '🎬' : '📄');

function Photo({ m, chat, onOpen }: { m: Msg; chat: ChatApi; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState('');
  const box = useRef<HTMLSpanElement>(null);
  const f = m.file!;
  useEffect(() => {
    if (!f.ok || url) return;
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); chat.fileUrl(m.id).then(setUrl).catch(() => {}); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [m.id, f.ok]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f.ok) return <span className="cc-gone"><IcT t={_t("📷 Фото больше не доступно")} /></span>;
  const w = Math.min(230, f.w || 230), h = f.w && f.h ? Math.round((w * f.h) / f.w) : 170;
  return (
    <span ref={box} className="cc-photo" style={{ width: w, height: Math.min(320, h), backgroundImage: f.thumb ? `url(${f.thumb})` : undefined }} onClick={() => url && onOpen(url)}>
      {url && <img src={url} alt="" />}
    </span>
  );
}

/** A video: its first frame, one tap loads and opens it. */
function Video({ m, chat, onOpen }: { m: Msg; chat: ChatApi; onOpen: (url: string, video: string) => void }) {
  const [got, setGot] = useState<number | null>(null);
  const [bad, setBad] = useState(false);
  const f = m.file!;
  if (!f.ok) return <span className="cc-gone"><IcT t={_t("🎬 Видео больше не доступно")} /></span>;
  const open = async () => {
    if (got != null) return;
    setGot(0); setBad(false);
    const url = await chat.fileUrl(m.id, setGot, f.size * 1.35).catch(() => '');
    setGot(null);
    if (url) onOpen(url, f.name || 'video.mp4'); else setBad(true);
  };
  const w = Math.min(230, f.w || 230), h = f.w && f.h ? Math.round((w * f.h) / f.w) : 150;
  return (
    <button type="button" className="cc-photo cc-video" aria-label={_t("Открыть видео")} style={{ width: w, height: Math.max(90, Math.min(320, h)), backgroundImage: f.thumb ? `url(${f.thumb})` : undefined }} onClick={open}>
      {got != null ? <ProgRing frac={got} /> : <i aria-hidden="true">▶</i>}
      <em>{bad ? _t("Не загрузилось, нажми ещё раз") : sizeOf(f.size)}</em>
    </button>
  );
}

function FileCard({ m, chat }: { m: Msg; chat: ChatApi }) {
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<number | null>(null);
  const f = m.file!;
  if (!f.ok) return <span className="cc-gone"><Ic e="📄" cls="lead" />{f.name} · {_t("файл больше не доступен")}</span>;
  const open = async () => {
    if (busy) return;
    setBusy(true); setGot(0);
    const url = await chat.fileUrl(m.id, setGot, f.size * 1.02).catch(() => '');
    setBusy(false); setGot(null);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url; a.download = f.name || 'file'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  };
  return (
    <button type="button" className="cc-file" onClick={open}>
      <i>{iconOf(f.name)}</i>
      <span><b>{f.name || _t("Файл")}</b>{busy && got != null
        ? <ProgBar frac={got} left={_t("скачиваю {0} из {1}", mb(f.size * got), mb(f.size))} cls="cc-pg" />
        : <small>{sizeOf(f.size)} · {_t("скачать")}</small>}</span>
    </button>
  );
}

function Ava({ id, names }: { id: string; names: Names }) {
  const p = names[id];
  const open = personOk() ? () => openPerson(id) : undefined;
  return p?.avatarUrl ? <img className="cc-ava" src={p.avatarUrl} alt="" onClick={open} /> : <span className="cc-ava" style={{ background: p?.color || '#1f7a4d' }} onClick={open}>{(p?.name || '?').slice(0, 1).toUpperCase()}</span>;
}

/** Messages whose light has gone out since the app was opened: it does not come back when the chat is drawn again. */
const wasRead = new Set<number>();
/** The light on a new message of somebody else. It goes out by itself after the message was on the screen long enough to read it. */
function Fresh({ id, len }: { id: number; len: number }) {
  const [on, setOn] = useState(() => !wasRead.has(id));
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = el.current;
    if (!on || !box || typeof IntersectionObserver === 'undefined') return;
    let here = false, ms = 0;
    const need = Math.min(6000, 1500 + len * 30);
    // a long message never fits as a whole: half of the screen filled by it is enough
    const io = new IntersectionObserver((l) => { const e = l[l.length - 1]!; here = e.intersectionRatio > 0.6 || e.intersectionRect.height > window.innerHeight / 2; }, { threshold: [0, 0.2, 0.4, 0.61, 0.8, 1] });
    io.observe(box);
    const t = setInterval(() => {
      if (!here || document.hidden || (ms += 300) < need) return;
      wasRead.add(id); setOn(false);
    }, 300);
    return () => { io.disconnect(); clearInterval(t); };
  }, [on, id, len]);
  return <i ref={el} className={`cc-fresh${on ? '' : ' off'}`} aria-hidden="true" />;
}

/** Speed of voice messages, the same for all of them until the app is closed. */
let voiceRate = 1;
export function Voice({ m, chat, mine }: { m: Msg; chat: ChatApi; mine: boolean }) {
  const [state, setState] = useState<'idle' | 'load' | 'play'>('idle');
  const [pos, setPos] = useState(0);
  const a = useRef<HTMLAudioElement | null>(null);
  const [bad, setBad] = useState('');
  const [rate, setRate] = useState(voiceRate);
  const total = m.sec || 1;
  const heard = useHeard(m);
  useEffect(() => () => { const el = a.current; a.current = null; el?.pause(); }, []);
  const toggle = async () => {
    if (state === 'load') return;
    if (state === 'play') { a.current?.pause(); setState('idle'); return; }
    setBad('');
    // only one voice message plays at a time
    window.dispatchEvent(new CustomEvent('lm-voice', { detail: m.id }));
    if (a.current) { try { await a.current.play(); setState('play'); } catch { a.current = null; setState('idle'); } return; }
    setState('load');
    const el = new Audio();
    a.current = el;
    unlock(el); // inside the tap, before anything is awaited
    const alive = () => a.current === el;
    const blob = await chat.voiceBlob(m.id).catch(() => null);
    if (!alive()) return;
    const ok = blob ? await playVoice(el, blob, alive) : false;
    if (!alive()) return;
    if (!ok) {
      a.current = null; el.pause(); setState('idle');
      setBad(blob ? _t("Этот телефон не смог проиграть голосовое. Нажми «Расшифровать», чтобы прочитать его.") : _t("Не получилось загрузить голосовое. Проверь интернет и нажми ещё раз."));
      if (blob) logError(`voice: cannot play ${blob.type}`, 'CircleChat');
      return;
    }
    el.playbackRate = voiceRate;
    const done = () => { if (!mine) markHeard(m.id); };
    const at = () => { const f = Math.min(1, el.currentTime / (el.duration && isFinite(el.duration) ? el.duration : total)); setPos(f); if (f >= HEARD_AT) done(); };
    el.ontimeupdate = at;
    el.onended = () => { done(); setState('idle'); setPos(0); };
    if (el.ended) { done(); setState('idle'); setPos(0); return; }
    at();
    setState(el.paused ? 'idle' : 'play');
  };
  useEffect(() => {
    const stop = (e: Event) => { if ((e as CustomEvent).detail !== m.id && a.current && !a.current.paused) { a.current.pause(); setState('idle'); } };
    window.addEventListener('lm-voice', stop);
    return () => window.removeEventListener('lm-voice', stop);
  }, [m.id]);
  // a tap on the wave jumps there; before the first play there is nothing to jump in
  const seek = (e: React.MouseEvent<HTMLElement>) => {
    const el = a.current;
    if (!el || state === 'load') return;
    e.stopPropagation();
    const b = e.currentTarget.getBoundingClientRect(), f = Math.max(0, Math.min(0.99, (e.clientX - b.left) / b.width));
    el.currentTime = f * (el.duration && isFinite(el.duration) ? el.duration : total);
    setPos(f);
  };
  const faster = () => { voiceRate = voiceRate === 1 ? 1.5 : voiceRate === 1.5 ? 2 : 1; setRate(voiceRate); if (a.current) a.current.playbackRate = voiceRate; };
  const trOn = useTrReady();
  useTrSettings();
  const [tr, setTr] = useState<'' | 'load' | string>('');
  const [open, setOpen] = useState(false);
  // one tap «Расшифровать» also translates the text when it is in another language
  const [tapped, setTapped] = useState(false);
  const text = m.body;
  const vAuto = !mine && voiceAuto(chat.code);
  const doTr = async (auto = false) => {
    setTr('load');
    if (!auto) setTapped(true);
    const r = await (auto ? autoTranscribe(chat, m.id) : chat.transcribe(m.id));
    setTr(r.err ? (TR_ERR[r.err] ?? TR_ERR.busy)() : '');
    if (!r.err && !auto) { setOpen(true); if (!mine) markHeard(m.id); } // read instead of heard
  };
  // «Голосовые в текст»: voice messages of others from the last week are transcribed by themselves, one after another
  useEffect(() => {
    if (vAuto && trOn && m.voice && !text && tr === '' && (m.sec ?? 0) <= 180 && Date.now() - Date.parse(m.at) < 7 * 864e5) void doTr(true);
  }, [vAuto, trOn, m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m.voice && !text) return <span className="cc-gone"><IcT t={_t("🎙 Голосовое больше не доступно")} /></span>;
  const bars = m.bars?.length ? m.bars : Array.from({ length: 24 }, (_, i) => 3 + ((m.id * 7 + i * 13) % 6));
  const long = text.length > 140;
  return (
    <span className="cc-vwrap">
      {m.voice ? (
        <span className={`cc-voice${mine ? ' mine' : !heard ? ' new' : state === 'idle' ? ' heard' : ''}`}>
          <button type="button" className="cc-play" onClick={toggle} aria-label={state === 'play' ? _t("Пауза") : mine ? _t("Слушать") : heard ? _t("Слушать, уже прослушано") : _t("Слушать, ещё не прослушано")}>{state === 'play' ? '❚❚' : state === 'load' ? '…' : '▶'}</button>
          <span className="cc-wave" aria-hidden="true" onClick={seek}>{bars.map((b, i) => <i key={i} className={i / bars.length < pos ? 'on' : ''} style={{ height: `${4 + b * 2.2}px` }} />)}</span>
          <small>{clockOf(pos > 0 ? pos * total : m.sec || 0)}</small>
          {!mine && !heard && <i className="cc-vdot" aria-hidden="true" />}
          {state === 'play' && total >= 20 && <button type="button" className="cc-rate" onClick={faster} aria-label={_t("Скорость")}>{String(rate).replace('.', ',')}×</button>}
        </span>
      ) : <span className="cc-gone"><IcT t={_t("🎙 Голосовое удалено через 30 дней, текст остался")} /></span>}
      {bad && <span className="cc-tr none">{bad}</span>}
      {text ? (
        text === '…' ? <span className="cc-tr none">{_t("Слов не разобрать")}</span>
          : <><span className={`cc-tr${long && !open ? ' cut' : ''}`} onClick={long ? () => setOpen((o) => !o) : undefined}><TrText id={m.id} text={text} code={chat.code} mine={mine} cls="cc-tr-in" go={tapped || vAuto} /></span>{long && <button type="button" className="cc-tr-more" onClick={() => setOpen((o) => !o)}>{open ? _t("свернуть") : _t("читать дальше")}</button>}</>
      ) : trOn && m.voice && (
        tr === 'load' ? <span className="cc-tr-btn wait">{vAuto ? _t("Расшифровываю и перевожу…") : _t("Расшифровываю…")}</span>
          : <button type="button" className="cc-tr-btn" onClick={() => void doTr()}><span aria-hidden="true">{isEn ? 'Aa' : 'Аа'}</span> {tr || _t("Расшифровать")}</button>
      )}
    </span>
  );
}

/** Automatic transcriptions go one at a time, so a chat full of voice messages does not send them all at once. */
let trChain: Promise<unknown> = Promise.resolve();
function autoTranscribe(chat: ChatApi, id: number) {
  const p = trChain.then(() => chat.transcribe(id));
  trChain = p.catch(() => null);
  return p;
}

const TR_ERR: Record<string, () => string> = {
  limit: () => _t("На сегодня расшифровки закончились"),
  net: () => _t("Нет связи, нажми ещё раз"),
  busy: () => _t("Не получилось, нажми ещё раз"),
  nosql: () => _t("Расшифровка ещё не подключена"),
  nokey: () => _t("Расшифровка ещё не подключена"),
  auth: () => _t("Нет доступа к этому голосовому"),
  gone: () => _t("Голосовое удалено"),
};

let trCache: boolean | null = null;
function useTrReady() {
  const [ok, setOk] = useState(trCache ?? false);
  useEffect(() => { if (trCache == null) trReady().then((v) => { trCache = v; setOk(v); }); }, []);
  return ok;
}

/** An article sent into the chat: cover, title, «Читать статью»; opens inside the app (24.12.2026). */
function BlogRef({ m }: { m: Msg }) {
  const { list } = useBlog();
  const u = m.ref!.u!, a = list.find((x) => x.u === u);
  return (
    <button type="button" className="cc-blog cc-card" onClick={(e) => { e.stopPropagation(); openArticle(u, m.ref!.h || m.body); }}>
      <i aria-hidden="true" style={a ? { background: a.img ? `url("${a.img}") center/cover` : a.cover } : undefined}>{!a && '☾'}</i>
      <span><small>{_t("Блог Living Muslim")}{a && ` · ${_t("{0} мин", a.min)}`}</small><b>{m.ref!.h || m.body}</b><em>{_t("Читать статью")} ›</em></span>
    </button>
  );
}
/** A post or a news item sent into the chat. */
/** «Детские игры»: the owner opened them for this person (supabase/kids-games.sql). */
function GameRef() {
  return (
    <button type="button" className="cc-sira cc-game" onClick={(e) => { e.stopPropagation(); location.href = '/app/?go=games'; }}>
      <img src="/games-data/city.jpg" alt="" width={900} height={643} />
      <b>{_t("Город света")}</b><em>{_t("Открыть игру")}</em>
    </button>
  );
}

/** A service sent into the chat; opens on this very site. */
function SvcRef({ x }: { x: SvcInMsg }) {
  const c = x.card;
  return (
    <button type="button" className="cc-svc" onClick={(e) => { e.stopPropagation(); openSvc(x.svc.to); }}>
      {!x.svc.k && !c.o?.length && picOf(x.svc.s) && <img src={picOf(x.svc.s)} alt="" width={1200} height={630} />}
      <span className="cc-svc-hd"><small>☾ {c.n}</small><em>Living Muslim</em></span>
      {(c.h || c.o?.length) ? <span className="cc-svc-bd">
        {c.h && <b>{c.h}</b>}
        {c.o && c.o.length > 0 && <span className="cc-svc-o">{c.o.map((t) => { const i = t.lastIndexOf(' '); return <span key={t}><small>{t.slice(0, i)}</small><b>{t.slice(i + 1)}</b></span>; })}</span>}
        {c.a && <small>{c.a}</small>}
      </span> : null}
      <span className="cc-svc-go">{openLabel(x.svc.s, x.svc.k)} ›</span>
    </button>
  );
}

function PostRef({ m }: { m: Msg }) {
  return (
    <button type="button" className="cc-upost" onClick={(e) => { e.stopPropagation(); openPostParam(m.ref!.u!); }}>
      <small>{m.ref!.n || _t("Пост")}</small><b>{m.ref!.h || _t("Пост")}</b><em>{_t("Открыть пост")} ›</em>
    </button>
  );
}

/** «Сира»: the owner opened the closed section for this person (supabase/sira-nick.sql); one tap and they are inside. */
function SiraRef() {
  return (
    <button type="button" className="cc-sira" onClick={(e) => { e.stopPropagation(); location.href = `${LANG === 'en' ? '/en' : ''}/sira`; }}>
      <img src="/sira-data/s18.jpg" alt="" width={720} height={450} />
      <b>{_t("Сира")}</b><em>{_t("Открыть «Сиру»")}</em>
    </button>
  );
}

/** A story sent into the chat; it lives a day, then opening says so. */
function StoryRef({ m }: { m: Msg }) {
  return (
    <button type="button" className="cc-upost" onClick={(e) => { e.stopPropagation(); openStory(Number(m.ref!.u)); }}>
      <small>{m.ref!.n || _t("Сторис")}</small><b>{m.ref!.h || _t("Сторис")}</b><em>{_t("Смотреть сторис")} ›</em>
    </button>
  );
}

/** Somebody types or records right now: a bubble at the end of the chat. */
function TypingBubble({ code, topic, nm, two }: { code: string | undefined; topic?: string; nm: (id: string) => string; two: boolean }) {
  const l = useTypers(code, topic ?? '');
  if (!l.length) return null;
  const voice = l.every((x) => x.kind === 'v');
  return (
    <div className="cc-row cc-typing" role="status" aria-label={typingLine(l, two)}>
      <div className="cc-m">
        {!two && <b className="cc-who">{l.length > 2 ? typingLine(l) : l.map((x) => nm(x.uid)).join(', ')}</b>}
        {voice ? <span className="cc-typing-v"><Ic e="mic" />{_t("записывает голосовое…")}</span> : <TypingDots />}
      </div>
    </div>
  );
}
export const TypingDots = () => <i className="ty-dots" aria-hidden="true"><i /><i /><i /></i>;

/** Brings a message to the middle of the screen and marks it for a moment, loading older messages when it is not on the page yet. */
async function goToMsg(chat: ChatApi, id: number, flash: (t: string) => void, behavior: ScrollBehavior = 'smooth') {
  const ok = await chat.reach(id);
  // a frame later the older messages are on the page
  await new Promise((r) => setTimeout(r, 80));
  const el = document.querySelector<HTMLElement>(`.cc-list [data-mid="${id}"]`);
  if (!ok || !el) { flash(_t("Не получилось найти сообщение")); return; }
  // a message taller than the screen is read from its beginning
  el.scrollIntoView({ block: el.offsetHeight > window.innerHeight * 0.6 ? 'start' : 'center', behavior });
  el.classList.add('cc-flash'); setTimeout(() => el.classList.remove('cc-flash'), 1800);
}

/** Pinned messages under the chat's header: a tap goes to the message and offers the next pin. */
function PinBar({ chat, nm, flash }: { chat: ChatApi; nm: (id: string) => string; flash: (t: string) => void }) {
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const n = chat.pins.length, k = Math.min(i, n - 1), m = chat.pins[k];
  // under whatever is already stuck to the top: the chat's name, and the tabs of a business circle
  useLayoutEffect(() => {
    const put = () => { const h = [...document.querySelectorAll<HTMLElement>('.wa-head, .bw-tabs')].reduce((a, e) => a + (getComputedStyle(e).position === 'sticky' ? e.offsetHeight : 0), 0); if (box.current) box.current.style.top = `calc(${h}px)`; };
    put();
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
  }, []);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    await goToMsg(chat, m.id, flash);
    setBusy(false);
    setI((k + 1) % n);
  };
  return (
    <div className="cc-pin" ref={box}>
      <button type="button" className="cc-pin-go" onClick={() => void go()}>
        <i aria-hidden="true"><Ic e="📌" /></i>
        <span><b>{n > 1 ? _tj("Закреплено {0} из {1}", k + 1, n) : _t("Закреплено")} · {nm(m.uid)}</b>{busy ? _t("Ищу сообщение…") : shortOf(m, 120).replace(/\s+/g, ' ')}</span>
      </button>
      {chat.canPin && <button type="button" className="cc-pin-x" aria-label={_t("Открепить")} onClick={async () => { if (!confirm(_t("Открепить это сообщение для всех?"))) return; const ok = await chat.pin(m.id, false); setI(0); flash(ok ? _t("Откреплено") : _t("Не получилось. Попробуй ещё раз")); }}>✕</button>}
    </div>
  );
}

export function CircleChat({ chat: all, me, names, members, reacts, today, isOwner, state, update, draft, onDraftUsed, onAmin, title, topic, emptyNote, placeholder, actions, onUmrah, other, biz, notice, onPost, room, lesson }: {
  /** A voice conversation is going on in this circle right now. */
  room?: SrvRoom | null;
  /** «Учёба»: a lesson is on now */
  lesson?: { code: string; l: LessonLook['lesson'] };
  /** A line on top of the composer (the newcomer rules of an open circle). */
  notice?: import('react').ReactNode;
  onPost?: (id: number) => void;
  chat: ChatApi; me: string; names: Names; members: Member[]; reacts: Reacts; today: string; isOwner: boolean;
  state: AppState; update: (fn: (s: AppState) => AppState) => void;
  draft: Draft | null; onDraftUsed: () => void; onAmin: (asker: string) => void; title: string;
  /** A branch of the circle chat (an umrah trip): only its messages are shown and everything sent is tagged with it. */
  topic?: string; emptyNote?: string; placeholder?: string;
  /** In a chat of two: the other person's name until their profile loads. */
  other?: string;
  /** The circle's main screen: «＋» opens these actions, prayer quick buttons, ayah of the day. */
  actions?: ChatAction[];
  /** Opens the umrah trip someone was called to from the chat («Насим зовёт на умру»). */
  onUmrah?: (host: string) => void;
  /** A business circle: a message can become a task, a meeting or a decision; their cards open the tab. */
  biz?: { make: (k: 'task' | 'event' | 'dec', m: Msg) => void; open: (k: 'task' | 'event' | 'dec') => void };
}) {
  useSec(other ? 'dm' : 'chat');
  const main = Boolean(actions);
  const [plus, setPlus] = useState(false);
  const [locSheet, setLocSheet] = useState(false);
  const [liveMap, setLiveMap] = useState(false);
  const [unfold, setUnfold] = useState<number[]>([]);
  const chat = useTopic(all, topic);
  // what was being written stays in its chat until it is sent (29.12.2026)
  const dk = `draft.${chat.code ?? ''}${topic ? `.${topic}` : ''}`;
  const [kept] = useState(() => (chat.code ? snapGet<Kept>(dk) : null));
  const [text, setText] = useState(kept?.text ?? '');
  const [ref, setRef] = useState<MsgRef | null>(kept?.ref ?? null);
  // An article from the blog ("Send to Circle" on /blog): it goes as a card with the next message.
  const [blog, setBlog] = useState<{ u: string; h: string } | null>(() => blogShare());
  const [menu, setMenu] = useState<Msg | null>(null);
  const [opts, setOpts] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  // «Изменить»: my message is in the field instead of what I was writing; `own`: these are my words, it went out translated
  const [edit, setEdit] = useState<{ m: Msg; from: string; own: boolean } | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  // Late growth (dua replies, ayah card, web fonts, photos) happens after the jump to the bottom on open.
  // While I am at the bottom, follow it, so the last card never stays hidden under the «Сообщение» field.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const r = rootRef.current;
    if (!r || typeof ResizeObserver === 'undefined') return;
    const doc = document.documentElement;
    let stick = true;
    const onScroll = () => { stick = window.innerHeight + window.scrollY > doc.scrollHeight - 80; };
    const ro = new ResizeObserver(() => { if (stick) window.scrollTo(0, doc.scrollHeight); });
    ro.observe(r);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { ro.disconnect(); window.removeEventListener('scroll', onScroll); };
  }, []);
  // «Показать в чате» from «Медиа, ссылки и файлы»
  const live = useRef(chat); live.current = chat;
  useEffect(() => {
    if (!chat.loaded) return;
    const go = () => { const id = takeGoto(chat.code); if (id) void goToMsg(live.current, id, flash, 'auto'); };
    go();
    window.addEventListener('lm-chat-goto', go);
    return () => window.removeEventListener('lm-chat-goto', go);
  }, [chat.code, chat.loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const nm = (id: string) => (id === me ? _t("Ты") : names[id]?.name || other || _t("Участник"));
  const byId = new Map(chat.msgs.map((m) => [m.id, m]));
  // «@»: the people of the circle over the field, the one called is marked in the text (mentions.ts)
  const people = other ? NONE : circlePeople(chat.code);
  const picked = useRef<CirclePerson[]>(kept?.men ?? []);
  const dkNow = useRef(dk);
  useEffect(() => {
    if (dkNow.current !== dk) { // another chat in the same window
      dkNow.current = dk;
      const k = snapGet<Kept>(dk);
      setText(k?.text ?? ''); setRef(k?.ref ?? null); picked.current = k?.men ?? []; setEdit(null);
      return;
    }
    if (!chat.code || edit) return;
    if (text.trim() || ref) snapPut(dk, { text, ref, men: picked.current.map((p) => ({ ...p, avatarUrl: '' })) } satisfies Kept);
    else if (snapGet<Kept>(dk)?.text || snapGet<Kept>(dk)?.ref) snapPut(dk, { text: '', ref: null });
  }, [dk, text, ref]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { const e = ta.current; if (e && kept?.text) e.style.height = `${Math.min(110, e.scrollHeight)}px`; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const men = useMenPick(ta, text, setText, people, me, chat.msgs, chat.ai.ready && chat.ai.on && !topic ? aiName(state.settings) : '', (p) => { picked.current.push(p); });
  const withMen = (r: MsgRef | null, body: string): MsgRef | null => { const x = menRef(body, picked.current); return x ? { ...(r ?? {}), ...x } : r; };
  /** The words without the names of people: a member called Юсуф is not the assistant Юсуф. */
  const forAi = (body: string) => menSplit(body, menRef(body, picked.current), people).map((x) => (typeof x === 'string' ? x : '')).join('');
  /** A tap on a link opens it; not after a long press (the menu is open) and not while messages are being chosen. */
  const goLink = (e: React.MouseEvent) => { if (sel || press.current.held) e.preventDefault(); else e.stopPropagation(); };
  const linked = (t: string, k: string) => {
    const l = linkParts(t);
    return l.length === 1 && typeof l[0] === 'string' ? t : l.map((x, i) => (typeof x === 'string' ? x
      : <a key={`${k}.${i}`} className="cc-a" href={x.href} target="_blank" rel="noopener noreferrer" draggable={false} onClick={goLink}>{x.t}</a>));
  };
  const words = (t: string, id: number) => {
    const l = menSplit(t, byId.get(id)?.ref, people);
    return l.length === 1 && typeof l[0] === 'string' ? linked(t, '0') : l.map((x, i) => (typeof x === 'string' ? <Fragment key={i}>{linked(x, String(i))}</Fragment> : (
      <span key={i} role="button" tabIndex={0} className={`men${x.uid === me ? ' me' : ''}`} onClick={personOk() && !sel ? (e) => { if (press.current.held) return; e.stopPropagation(); openPerson(x.uid); } : undefined}>{x.t}</span>)));
  };
  const quiet = prayerNow(state);
  // «Поздоровайся первым»: under the newest «вступил», for the one who called (or the owner), until I write something
  const joinAt = chat.msgs.map((m) => isJoin(m) && !['made', 'left', 'own'].includes(String(m.ref?.k))).lastIndexOf(true);
  const newbie = chat.msgs[joinAt];
  const greet = newbie && newbie.uid !== me && (isOwner || newbie.ref?.to === me) && Date.now() - Date.parse(newbie.at) < 3 * 864e5
    && !chat.msgs.slice(joinAt + 1).some((m) => m.uid === me && !m.deleted) ? newbie.id : 0;

  useEffect(() => {
    if (!draft) return;
    setEdit(null); setText(draft.text); setRef(draft.ref);
    onDraftUsed();
    setTimeout(() => ta.current?.focus(), 50);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  // stay at the bottom when new messages come, unless I scrolled up to read
  const count = chat.msgs.length;
  const lastId = chat.msgs[count - 1]?.id;
  const first = useRef(true);
  useLayoutEffect(() => {
    const near = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 260;
    if (first.current || near || chat.msgs[count - 1]?.uid === me) window.scrollTo(0, document.documentElement.scrollHeight);
    if (count) first.current = false;
  }, [lastId]); // eslint-disable-line react-hooks/exhaustive-deps

  const [file, setFile] = useState<File | null>(null);
  // a photo/file/voice on its way up: a bubble with a ring or bar and «✕ Отменить»
  const [up, setUp] = useState<{ prep?: boolean; name: string; size: number; photo: boolean; voice?: number; cap: string; thumb?: string; frac: number; ac: AbortController } | null>(null);
  const upEta = useEta(up ? up.frac : null);
  const [view, setView] = useState('');
  const [film, setFilm] = useState(''); // the name of the video shown in `view`; '' = a photo
  const closeView = () => { setView(''); setFilm(''); };
  const fileIn = useRef<HTMLInputElement>(null);
  const pickKind = (photo: boolean, cam = false) => {
    setPlus(false);
    const el = fileIn.current;
    if (!el) return;
    el.accept = !photo ? '' : cam ? 'image/*' : 'image/*,video/*';
    if (cam) el.setAttribute('capture', 'environment'); else el.removeAttribute('capture');
    el.click();
  };
  const dropFile = () => { if (file) shrinkStop(file); setFile(null); };
  const waiting = useRef<File | null>(null); waiting.current = file;
  useEffect(() => () => { if (waiting.current) shrinkStop(waiting.current); }, []);
  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (file) shrinkStop(file);
    const pic = /^image\//.test(f.type);
    if (!pic && !isVideo(f) && f.size > FILE_MAX) { flash(_t("Файл больше 5 МБ. Отправь ссылку на него")); return; }
    setFile(f);
    if (isVideo(f)) void warmVideo(f, FILE_MAX); // gets smaller and goes up while the words are being written
    setTimeout(() => ta.current?.focus(), 50);
  };
  const [pickPic, setPickPic] = useState(''); // what was chosen or pasted is seen before it goes
  useEffect(() => {
    if (!file || !/^image\//.test(file.type)) { setPickPic(''); return; }
    const u = URL.createObjectURL(file);
    setPickPic(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const sendFile = async () => {
    if (!file) return;
    const f = file, cap = text, r = withMen(ref, text);
    const ac = new AbortController();
    let pv = '';
    setSending(true); setFile(null); setText(''); setRef(null);
    setUp({ name: f.name, size: f.size, photo: /^image\//.test(f.type), prep: isVideo(f), cap, frac: 0, ac });
    iStop(chat.code, topic);
    const e = await chat.sendFile(f, cap, r, { up: (x) => setUp((u) => (u && u.ac === ac ? { ...u, frac: x } : u)), prep: (x) => setUp((u) => (u && u.ac === ac && u.prep ? { ...u, frac: x } : u)), signal: ac.signal },
      (b, thumb) => { if (thumb && !isVideo(f)) pv = URL.createObjectURL(b); setUp((u) => (u && u.ac === ac ? { ...u, size: b.size, frac: 0, prep: false, thumb: pv || undefined } : u)); });
    setUp(null);
    if (pv) setTimeout(() => URL.revokeObjectURL(pv), 1000);
    setSending(false);
    if (!e) { iStop(chat.code, topic, true); picked.current = []; }
    if (e === 'cancel') { setFile(f); setText(cap); setRef(ref); flash(_t("Отправка отменена")); return; }
    if (e) {
      setFile(f); setText(cap); setRef(ref);
      flash(e === 'long' ? _t("Видео длиннее минуты. Обрежь его в галерее и отправь снова") : e === 'novideo' ? _t("Этот телефон не смог уменьшить видео. Отправь видео покороче или ссылку") : e === 'big' ? _t("Файл больше 5 МБ. Отправь ссылку на него") : e === 'type' ? _t("Такой тип файла нельзя отправить") : e === 'day' ? _t("На сегодня лимит файлов исчерпан (50 МБ)") : e === 'slow' ? _t("Слишком часто. Подожди минуту") : _t("Файл не отправился. Попробуй ещё раз"));
    }
  };
  const flash = (t: string) => { setNote(t); setTimeout(() => setNote(''), 2600); };
  // «Место»: one point or live sharing (location.sql)
  const locOk = useLocReady() && main;
  const liveMsg = chat.msgs.some((m) => m.ref?.t === 'loc' && m.ref.lv && new Date(m.ref.lv).getTime() > Date.now() && !m.deleted);
  const loc = useLoc(chat.code, locOk, liveMsg || liveMap);
  useEffect(() => { ensureLive(); }, []);
  const locDmWait = isDm(chat.code) && !chat.msgs.some((m) => m.uid !== me && m.kind !== 'event');
  const locTile = locOk && loc.data?.on !== false && !locDmWait;

  const myAi = aiName(state.settings);
  const [thinking, setThinking] = useState(false);
  const circleNow = () => members.map((m) => `${m.id === me ? 'the asker' : names[m.id]?.name || 'member'}: ${m.day === today ? `${m.prayers}/5 prayers, ${m.done}/${m.total} habits` : 'not marked today'}`).join('; ');
  // «Ответ на их языке»: my text goes out in the language the others write in, with a mark for them
  useTrSettings();
  const offer = offerOn(chat.code) && !topic;
  const langs = offer ? chatLangs(chat.msgs, me) : [];
  const saved = offer ? outLang(chat.code) : '';
  const outLangs = saved && !langs.includes(saved) ? [...langs, saved] : langs;
  const outTo = saved;
  const [outOpen, setOutOpen] = useState(false);
  const [prev, setPrev] = useState<{ src: string; to: string; text: string; err?: string } | null>(null);
  const outSrc = text.trim();
  const outNow = Boolean(!edit && outTo && outSrc && !file && !callsAi(forAi(outSrc), myAi));
  useEffect(() => {
    if (!outNow || !chat.code || (prev && prev.src === outSrc && prev.to === outTo)) return;
    const h = setTimeout(async () => {
      const r = await translateOut(outSrc, outTo, chat.code as string);
      setPrev({ src: outSrc, to: outTo, text: r.text || '', err: r.err });
    }, 700);
    return () => clearTimeout(h);
  }, [outSrc, outTo, outNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const prevNow = prev && prev.src === outSrc && prev.to === outTo ? prev : null;

  // a link to a service of ours has its own card (src/svcCard.ts)
  const linkOut = useLinkOut(text, !blog && !edit && !svcInMsg({ kind: 'text', body: text, ref: null, deleted: false }));

  const send = async (body = text, kind: 'text' | 'event' = 'text') => {
    const art = kind === 'text' && body === text ? blog : null;
    if (!body.trim() && !art) return;
    let r = ref;
    if (art) { r = { ...(r ?? {}), t: 'blog', u: art.u, h: art.h.slice(0, 160) }; if (!body.trim()) body = art.h; setBlog(null); clearBlogShare(); }
    let out = body;
    if (kind === 'text' && body === text && outNow && chat.code) {
      const src = body.trim();
      let tx = prevNow?.text || '';
      if (!tx) {
        setSending(true);
        const res = await translateOut(src, outTo, chat.code);
        setSending(false);
        tx = res.text || '';
        if (!tx) { flash(_t("Перевод не получился. Нажми ещё раз или выбери «Как есть»")); return; }
      }
      out = tx;
      r = { ...(r ?? {}), tl: LANG, tt: outTo };
      rememberSent(tx, src);
      setOutOpen(false);
    }
    const toAi = callsAi(forAi(body), myAi);
    if (kind === 'text') r = withMen(r, out);
    if (body === text && linkOut.none) r = { ...(r ?? {}), np: 1 };
    if (body === text) { setText(''); picked.current = []; }
    setRef(null);
    const ok = await chat.send(out, r, kind);
    iStop(chat.code, topic, ok);
    if (!ok || kind !== 'text' || topic || !chat.ai.ready || !toAi) return;
    if (!chat.ai.on) { flash(_t("Владелец круга выключил помощника в этом круге")); return; }
    setThinking(true);
    const res = await chat.askAi(body, { name: myAi, me: state.settings.me, lang: state.settings.lang, place: placeOf(state.settings), circle: circleNow() });
    setThinking(false);
    if (res.err) flash(res.err === 'limit' ? _t("На сегодня помощник в круге ответил уже 20 раз. Завтра снова") : res.err === 'off' ? _t("Владелец круга выключил помощника в этом круге") : _t("Помощник сейчас не ответил. Попробуй ещё раз"));
    if (res.dua) { setAskFor(chat.code, { t: res.dua, d: today }); flash(_t("Просьба о дуа записана в круге")); }
  };

  // a voice message that did not go stays here until it is sent or dropped: nobody records 15 minutes twice
  const [lostV, setLostNow] = useState<LostVoice | null>(() => lostVoices.get(dk) ?? null);
  useEffect(() => { setLostNow(lostVoices.get(dk) ?? null); }, [dk]);
  const setLostV = (v: LostVoice | null) => { if (v) lostVoices.set(dk, v); else lostVoices.delete(dk); setLostNow(v); };
  const sendVoice = async (blob: Blob, sec: number, bars: number[], r: MsgRef | null) => {
    setSending(true); setLostV(null);
    const ac = new AbortController();
    setUp({ name: '', size: blob.size, photo: false, voice: sec, cap: '', frac: 0, ac });
    const e = await chat.sendVoice(blob, sec, bars, r, { up: (x) => setUp((u) => (u && u.ac === ac ? { ...u, frac: x } : u)), signal: ac.signal });
    setUp(null);
    setSending(false);
    if (!e) { iStop(chat.code, topic, true); setRef(null); return; }
    setLostV({ blob, sec, bars, ref: r });
    flash(e === 'cancel' ? _t("Отправка отменена") : e === 'voice_off' ? _t("Владелец круга выключил голосовые") : e === 'big' ? _t("Слишком длинное голосовое") : e === 'day' ? _t("На сегодня лимит голосовых исчерпан") : _t("Голосовое не отправилось. Попробуй ещё раз"));
  };
  const recorder = useRecorder((blob, sec, bars) => sendVoice(blob, sec, bars, ref), chat.voiceMax);
  useIRecord(chat.code, topic, Boolean(recorder.rec));
  useEffect(() => () => iStop(chat.code, topic), [chat.code, topic]);
  // «Голосовое» after a call nobody answered (Calls.tsx): starts recording hands-free
  const recOf = useRef(recorder); recOf.current = recorder;
  useEffect(() => {
    const f = () => { const x = recOf.current; if (x.supported) { void x.start(); x.release(); } };
    window.addEventListener('lm-chat-voice', f);
    return () => window.removeEventListener('lm-chat-voice', f);
  }, []);
  // the finger must stay ours: without this Android takes a long press for its own menu and cuts the recording
  const micRef = useCallback((el: HTMLButtonElement | null) => { el?.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); }, []);

  /** What was being written before «Изменить» comes back from the draft. */
  const endEdit = () => {
    const k = snapGet<Kept>(dk);
    setEdit(null); setText(k?.text ?? ''); setRef(k?.ref ?? null); picked.current = k?.men ?? [];
  };
  useLayer(Boolean(edit), endEdit);
  const startEdit = (m: Msg) => {
    const mine = m.ref?.tt ? sentOriginal(m.body) : '', from = mine || m.body;
    dropFile(); setMenu(null); setRef(null); setText(from); setEdit({ m, from, own: Boolean(mine) });
    picked.current = people.filter((p) => !p.nick && m.ref?.mn?.includes(p.uid.slice(0, 8)));
    setTimeout(() => { const e = ta.current; e?.focus(); e?.setSelectionRange(from.length, from.length); }, 50);
  };
  useLayoutEffect(() => { const e = ta.current; if (e) { e.style.height = 'auto'; e.style.height = `${Math.min(110, e.scrollHeight)}px`; } }, [edit]);
  const editEmpty = Boolean(edit && edit.m.kind === 'text' && !text.trim());
  const saveEdit = async () => {
    if (!edit || sending || editEmpty) return;
    const src = text.trim();
    if (src === edit.from.trim()) { endEdit(); return; }
    setSending(true);
    let words = src;
    if (edit.own && src && chat.code) {
      words = (await translateOut(src, edit.m.ref!.tt!, chat.code)).text || '';
      if (!words) { setSending(false); flash(_t("Перевод не получился. Попробуй ещё раз")); return; }
      rememberSent(words, src);
    }
    const e = await chat.edit(edit.m.id, words, menRef(words, picked.current)?.mn);
    setSending(false);
    if (!e) { endEdit(); flash(_t("Сообщение изменено")); return; }
    flash(e === 'late' ? _t("Прошло больше 24 часов, изменить уже нельзя") : e === 'gone' ? _t("Сообщение уже удалено") : e === 'slow' ? _t("Слишком часто. Подожди минуту")
      : /^(dm_|open_)/.test(e) ? fwdErr(e) : _t("Не сохранилось. Проверь интернет и попробуй ещё раз."));
  };

  const replyTo = (m: Msg) => { if (edit) endEdit(); setRef({ r: m.id }); setMenu(null); setTimeout(() => ta.current?.focus(), 50); };

  // long press opens the menu
  const press = useRef<{ t?: number; x: number; y: number; held?: boolean }>({ x: 0, y: 0 });
  const holdProps = (m: Msg) => (sel ? { 'data-mid': m.id } : {
    'data-mid': m.id,
    onPointerDown: (e: React.PointerEvent) => { press.current = { x: e.clientX, y: e.clientY, t: window.setTimeout(() => { try { navigator.vibrate?.(12); } catch { /* */ } press.current.held = true; setMenu(m); }, 450) }; },
    onPointerMove: (e: React.PointerEvent) => { if (Math.abs(e.clientX - press.current.x) + Math.abs(e.clientY - press.current.y) > 12) clearTimeout(press.current.t); },
    onPointerUp: () => clearTimeout(press.current.t),
    onPointerCancel: () => clearTimeout(press.current.t),
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); press.current.held = true; setMenu(m); },
  });

  // a tap on the quote in a reply goes to the message it answers; a long press on it still opens the menu
  const [seek, setSeek] = useState(0); // the reply whose original is being looked for
  const goQuote = async (e: React.SyntheticEvent, m: Msg) => {
    e.stopPropagation();
    if (seek || press.current.held || !m.ref?.r) return;
    setSeek(m.id);
    await goToMsg(chat, m.ref.r, flash);
    setSeek(0);
  };

  // «Переслать» and «Выбрать несколько», as in WhatsApp
  const fwdOn = useFwdReady();
  const sister = isSister(state);
  const [sel, setSel] = useState<number[] | null>(null);
  usePasteFiles(ta, chat.filesOn && !edit && !sending && !sel, (l) => { pickFile(l[0]); if (l.length > 1) flash(_t("Вставлен первый файл: они отправляются по одному")); });
  const [fwd, setFwd] = useState<Msg[] | null>(null);
  const [ticks, setTicks] = useState(false);
  useLayer(Boolean(sel), () => setSel(null));
  useEffect(() => { setSel(null); setFwd(null); }, [chat.code]);
  const selected = sel ? chat.msgs.filter((m) => sel.includes(m.id) && canFwd(m)) : [];
  const selFlip = (id: number) => {
    const m = byId.get(id);
    if (!sel || !m) return;
    if (sel.includes(id)) setSel(sel.filter((x) => x !== id));
    else if (!canFwd(m)) flash(_t("Это сообщение переслать нельзя"));
    else if (selected.length >= FWD_MSGS) flash(_t("За один раз можно до 30 сообщений"));
    else setSel([...sel, id]);
  };
  const copySel = () => {
    const words = selected.map((m) => m.body).filter((b) => b && b !== '…').join('\n');
    if (!words) { flash(_t("В выбранном нет текста")); return; }
    navigator.clipboard?.writeText(words).catch(() => {});
    setSel(null); flash(_t("Скопировано"));
  };

  const chatPushOn = state.settings.reminders?.on && state.settings.reminders.chat !== false;
  const toggleChatPush = async () => {
    const r = state.settings.reminders;
    if (chatPushOn) { update((s) => ({ ...s, settings: { ...s.settings, reminders: { ...(s.settings.reminders ?? DEFAULT_PREFS), chat: false } } })); flash(_t("Уведомления о сообщениях выключены")); return; }
    const next = { ...(r ?? { ...DEFAULT_PREFS, prayers: [], tips: false, back: false, friday: false, since: new Date().toISOString() }), on: true, chat: true };
    if (!r?.on || !(await currentSubscription())) {
      const err = await enablePush(state.settings, next);
      if (err) { flash(err === 'ios-install' ? _t("На iPhone сначала добавь приложение на экран «Домой»") : err === 'denied' ? _t("Уведомления запрещены в настройках браузера") : _t("Этот браузер не умеет уведомления")); return; }
    }
    update((s) => ({ ...s, settings: { ...s.settings, reminders: next } }));
    flash(_t("Уведомления о сообщениях включены. Во время намаза они ждут"));
  };

  const reply = ref?.r ? byId.get(ref.r) : null;
  let lastDay = '';
  let lastPer = '';
  let newLine = false;
  let ayahShown = false;
  let roomDrawn = false;
  const nowP = main ? prayerOfNow(state) : '';
  const prayed = (p: string) => chat.msgs.some((m) => m.uid === me && m.ref?.t === 'pr' && m.ref.p === p && m.ref.d === today && !m.deleted);
  const sayPrayed = () => { if (nowP && !prayed(nowP)) chat.send(_t("помолился {0}", PRAYER[nowP]), { t: 'pr', p: nowP, d: today }, 'event'); };
  // «X, Y помолились Аср»: one line per prayer and day, shown where the latest one is.
  const prGroups = new Map<string, string[]>();
  const prLast = new Map<string, number>();
  for (const m of chat.msgs) if (m.kind === 'event' && m.ref?.t === 'pr' && !m.deleted) { const k = `${m.ref.d}|${m.ref.p}`; const l = prGroups.get(k) ?? []; if (!l.includes(m.uid)) l.push(m.uid); prGroups.set(k, l); prLast.set(k, m.id); }
  // Several trip events in a row («Юсуф едет», «назначил амира») fold into one line until tapped.
  const foldOf = new Map<number, number>(); // message id → first id of its run
  const foldN = new Map<number, number>(); // first id → run length
  {
    let run: number[] = [];
    let runDay = '';
    const flush = () => { if (run.length >= 2) { foldN.set(run[0], run.length); for (const id of run) foldOf.set(id, run[0]); } run = []; };
    for (const m of chat.msgs) {
      const plain = m.kind === 'event' && m.ref?.tr && !m.ref?.um && !m.ref?.t && !m.deleted;
      if (plain && (!run.length || dayKey(m.at) === runDay)) { if (!run.length) runDay = dayKey(m.at); run.push(m.id); }
      else { flush(); if (plain) { runDay = dayKey(m.at); run.push(m.id); } }
    }
    flush();
  }
  const ayah = DAY_AYAHS[Math.floor(Date.parse(today) / 86400000) % DAY_AYAHS.length];
  const ayahCard = main && ayah ? (
    <div key="ayah" className="cc-ayah">
      <small><IcT t={_t("📖 Аят дня")} /></small>
      <p lang="ar" dir="rtl">{ayah.ar}</p>
      <span>«{isEn ? ayah.en : ayah.ru}»</span>
      <small>{isEn ? `${ayah.ne} ${ayah.s}:${ayah.a}` : _t("Коран, {0} {1}:{2}", ayah.n, ayah.s, ayah.a)}</small>
    </div>
  ) : null;
  const quick: [string, () => void][] = main
    ? (nowP ? [[prayed(nowP) ? _t("✓ Ты помолился {0}", PRAYER[nowP]) : _t("✅ Помолился {0}", PRAYER[nowP]), sayPrayed]] : [])
    : QUICK.map((t) => [t, () => send(t)]);
  // the 📎 sheet, like WhatsApp: attachments first, then the circle's own things
  const sheet: ChatAction[] = main ? [
    ...(chat.filesOn ? [
      { ic: '📄', label: _t("Документ"), c: '#7f66ff', run: () => pickKind(false) },
      { ic: '📷', label: _t("Камера"), c: '#ff2e74', run: () => pickKind(true, true) },
      { ic: '🖼', label: _t("Галерея"), c: '#bf59cf', run: () => pickKind(true) },
    ] : []),
    ...(locTile ? [{ ic: '📍', label: _t("Место"), c: '#11553a', run: () => setLocSheet(true) }] : []),
    ...(actions ?? []),
    { ic: 'mosque-go', label: _t("Иду в мечеть"), c: '#1f7a4d', run: () => send(_t("📍 Иду в мечеть")) },
    ...(nowP && !prayed(nowP) ? [{ ic: 'prayed', label: _t("Помолился"), c: '#25a35a', run: sayPrayed }] : []),
  ] : [];

  return (
    <WordsCtx.Provider value={words}>
    <div className={`cc${sel ? ' fwd-on' : ''}`} ref={rootRef}>
      {sel && <div className="fwd-top"><button type="button" aria-label={_t("Отменить выбор")} onClick={() => setSel(null)}><Ic e="✕" /></button><b>{_t("Выбери сообщения")}</b></div>}
      <div className="cc-bar">
        <span>{main ? '' : _tj("{0}  {1} · видят только люди круга", members.length, plural(members.length, _t("участник"), _t("участника"), _t("участников")))}</span>
        <button type="button" className="cc-dots" aria-label={_t("Настройки чата")} onClick={() => setOpts((v) => !v)}>⋯</button>
      </div>
      {chat.pins.length > 0 && <PinBar chat={chat} nm={nm} flash={flash} />}
      {opts && (
        <div className="cc-opts">
          <button type="button" onClick={toggleChatPush}><IcT t={chatPushOn ? _t("🔔 Уведомления о сообщениях: вкл") : _t("🔕 Уведомления о сообщениях: выкл")} /></button>
          {isOwner && <button type="button" onClick={async () => { const on = !chat.voiceOn; if (await chat.setVoice(on)) flash(on ? _t("Голосовые включены") : _t("Теперь в круге только текст")); }}><IcT t={chat.voiceOn ? _t("🎙 Голосовые в круге: вкл") : _t("🎙 Голосовые в круге: выкл (только текст)")} /></button>}
          {isOwner && locOk && loc.data && <button type="button" onClick={async () => { const on = !loc.data!.on; if (await loc.setOn(on)) flash(on ? _t("Место в круге включено") : _t("Место в круге выключено")); }}><IcT t={loc.data.on ? _t("📍 Место в круге: вкл") : _t("📍 Место в круге: выкл")} /></button>}
          {isOwner && chat.ai.ready && <button type="button" onClick={async () => { const on = !chat.ai.on; if (await chat.setAi(on, chat.ai.all)) flash(on ? _t("Помощник в круге включён") : _t("Помощника в круге больше нет")); }}><IcT t={chat.ai.on ? _t("✨ Помощник в круге: вкл") : _t("✨ Помощник в круге: выкл")} /></button>}
          {isOwner && chat.ai.ready && chat.ai.on && <button type="button" onClick={async () => { const all = chat.ai.all === 'all' ? 'owner' : 'all'; if (await chat.setAi(true, all)) flash(all === 'all' ? _t("Напомнить всем может любой участник") : _t("Напомнить всем может только амир")); }}><IcT t={chat.ai.all === 'all' ? _t("📣 Напоминания всем: любой участник") : _t("📣 Напоминания всем: только амир")} /></button>}
          {chat.ai.ready && chat.ai.on && <small>{_tj("Напиши «@{0}», чтобы попросить помощника: напомнить тебе или всем, записать просьбу о дуа, рассказать итоги круга. Без «@» он переписку не читает.", myAi)}</small>}
          <small>{_tj("Долгое нажатие на сообщение: ответить, реакция, пожаловаться{0}.", (chat.editOn ? _t(", изменить своё") : '') + (isOwner ? _t(", удалить любое (ты владелец круга)") : _t(", удалить своё")))}</small>
        </div>
      )}
      {quiet && <div className="cc-quiet"><IcT t={_tj("🕌 Сейчас {0}. Уведомления придут после намаза", quiet)} /></div>}

      <div className="cc-list" onClickCapture={sel ? (e) => {
        // while choosing, a tap anywhere on a message only marks it
        const row = (e.target as HTMLElement).closest('.cc-list > *'), el = row?.matches('[data-mid]') ? row : row?.querySelector('[data-mid]');
        if (!row || row.classList.contains('cc-older')) return;
        e.preventDefault(); e.stopPropagation();
        if (el) selFlip(Number(el.getAttribute('data-mid')));
      } : undefined}>
        {chat.more && <button type="button" className="link-btn cc-older" onClick={() => chat.older()}>{_t("Показать раньше")}</button>}
        {chat.msgs.every(isJoin) && (
          <div className="cc-empty">
            <i><Ic e="💬" /></i>
            <b>{_t("Здесь пока тихо")}</b>
            <p>{_tj("Напиши братьям «Ассаляму алейкум» или ответь на просьбу о дуа. Сообщения видят только люди «{0}».", title)}</p>
          </div>
        )}
        {chat.msgs.map((m, i) => {
          const out: React.ReactNode[] = [];
          const dk = dayKey(m.at);
          if (dk !== lastDay) {
            lastDay = dk;
            const fri = new Date(m.at).getDay() === 5;
            out.push(<div key={`d${m.id}`} className="cc-day"><span>{dayLabel(m.at)}{fri ? _t(" · Джума мубарак 🕌") : ''}</span></div>);
            lastPer = '';
            if (dk === dayKey(new Date().toISOString()) && ayahCard) { out.push(ayahCard); ayahShown = true; }
          }
          if (main) {
            const per = periodOf(state, m.at);
            const pk = per ? `${dk}|${per[1]}` : '';
            if (per && pk !== lastPer) {
              lastPer = pk;
              out.push(<div key={`p${m.id}`} className="cc-per"><span>{PRAYER[per[1]]} · {hm(new Date(per[0]).toISOString())}</span></div>);
            }
          }
          if (!newLine && chat.seenAtOpen != null && m.id > chat.seenAtOpen && m.uid !== me && !m.pending) {
            newLine = true;
            const nNew = chat.msgs.filter((x) => x.id > (chat.seenAtOpen ?? 0) && x.uid !== me && !x.pending && !x.deleted).length;
            out.push(<div key={`n${m.id}`} className="cc-new"><span>{nNew > 0 ? `${nNew} ${plural(nNew, _t("непрочитанное сообщение"), _t("непрочитанных сообщения"), _t("непрочитанных сообщений"))}` : _t("Новые сообщения")}</span></div>);
          }
          const mine = m.uid === me;
          const rs = Object.entries(m.reacts || {});
          const groups = rs.reduce<Record<string, string[]>>((a, [u, e]) => { (a[e] ??= []).push(u); return a; }, {});

          if (room && !roomDrawn && Date.parse(m.at) > Date.parse(room.at)) { roomDrawn = true; out.push(<RoomCard key="room" r={room} title={title} />); }
          if (m.kind === 'event' && m.ref?.t === 'lesson') { out.push(<LessonLine key={m.id} m={m} />); return out; }
          if (m.kind === 'event' && m.ref?.t === 'lrec' && m.ref.l && chat.code) { out.push(<RecCard key={m.id} id={m.ref.l} code={chat.code} />); return out; }
          if (m.kind === 'event' && m.ref?.t === 'room') { out.push(<RoomLine key={m.id} m={m} nm={nm} />); return out; }
          if (m.kind === 'event' && m.ref?.t === 'call') {
            // missed calls in a row (of one day) are one line, at the place of the last one
            const run = (x?: Msg) => isMissed(x, me) && dayKey(x!.at) === dk;
            if (run(m) && run(chat.msgs[i + 1])) return out;
            let n = 1; if (run(m)) while (run(chat.msgs[i - n])) n++;
            out.push(<CallLine key={m.id} m={m} mine={mine} n={n} />);
            return out;
          }
          if (m.kind === 'event' && m.ref?.t === 'dua') {
            const ask = { t: m.body, d: m.ref.d || today };
            const got = askAnswers(reacts, m.uid, ask);
            const done = got.includes(me);
            out.push(
              <div key={m.id} className="cc-ev" {...holdProps(m)}>
                <p><Ic e="dua" cls="lead" /><b>{mine ? _t("Ты просишь дуа") : _t("{0} просит дуа", nm(m.uid))}</b></p>
                <q>{m.deleted ? _t("Просьба снята") : m.body}</q>
                {!m.deleted && (
                  <div className="cc-ev-row">
                    {mine ? <small>{got.length ? <IcT t={_t("🤲 Дуа сделали: {0}", got.map(nm).join(', '))} /> : _t("Пока никто не ответил")}</small> : (
                      <button type="button" className={done ? 'on' : ''} onClick={() => { if (!done) { onAmin(m.uid); chat.send(_t("🤲 Амин"), { r: m.id }); } }}>{done ? _t("✓ Ты сделал дуа") : <IcT t={_t("🤲 Амин")} />}{got.length ? ` · ${got.length}` : ''}</button>
                    )}
                    <button type="button" onClick={() => replyTo(m)}>{_t("Ответить")}</button>
                  </div>
                )}
              </div>,
            );
            return out;
          }
          if (m.kind === 'event' && m.ref?.t === 'pr') {
            const k = `${m.ref.d}|${m.ref.p}`;
            if (prLast.get(k) !== m.id) return out;
            const who = (prGroups.get(k) ?? []).map((u) => (u === me ? _t("Ты") : nm(u)));
            out.push(<div key={m.id} className="cc-sys cc-pr"><Ic e="✅" cls="lead" /><b>{who.join(', ')}</b> {who.length > 1 || who[0] === _t("Ты") ? _t("помолились {0}", PRAYER[m.ref.p || ''] || '') : _t("помолился {0}", PRAYER[m.ref.p || ''] || '')}</div>);
            return out;
          }
          if (m.kind === 'event' && m.ref?.t === 'poll') {
            const o = (m.ref.o ?? []).slice(0, 4);
            const votes = o.map((_, i) => rs.filter(([, e]) => e === POLL_E[i]).map(([u]) => u));
            const total = votes.reduce((n, v) => n + v.length, 0);
            const myV = POLL_E.indexOf(m.reacts?.[me] ?? '');
            out.push(
              <div key={m.id} className="cc-poll" {...holdProps(m)}>
                <p><Ic e="📊" cls="lead" /><b>{mine ? _t("Твой опрос") : _t("Опрос от {0}", nm(m.uid))}</b></p>
                <q>{m.deleted ? _t("Опрос удалён") : m.body}</q>
                {!m.deleted && o.map((t, i) => (
                  <button key={i} type="button" className={myV === i ? 'on' : ''} onClick={() => chat.react(m.id, POLL_E[i])}>
                    <i style={{ width: `${total ? (votes[i].length / total) * 100 : 0}%` }} />
                    <span>{myV === i ? '✓ ' : ''}{t}</span><em title={votes[i].map(nm).join(', ')}>{votes[i].length}</em>
                  </button>
                ))}
                {!m.deleted && <small>{total ? _tj("Голосов: {0}. Нажми ещё раз, чтобы снять свой", total) : _t("Пока никто не голосовал")}</small>}
              </div>,
            );
            return out;
          }
          if (isJoin(m)) {
            out.push(<div key={m.id} className={`cc-sys${m.ref?.k === 'nick' ? ' cc-joined' : ''}`}>{m.ref?.k === 'nick' && <Ic e="check" cls="lead" />}{joinText(m, mine, nm(m.uid), sexOf(state) || '', currentCircle()?.kind)} · {hm(m.at)}</div>);
            if (m.id === greet) out.push(
              <div key={`g${m.id}`} className="cc-greet">
                <b>{_tj("{0} теперь с вами. Поздоровайся первым:", nm(m.uid))}</b>
                <button type="button" className="pri-btn" onClick={() => chat.send(_t("Ассаляму алейкум, добро пожаловать!"))}>{_t("Ассаляму алейкум, добро пожаловать!")}</button>
              </div>,
            );
            return out;
          }
          if (m.kind === 'event' && m.ref?.t === 'in') {
            const k = (m.ref.k || 'job') as IntentKind;
            const im = INTENTS[k] ?? INTENTS.job;
            // «Подсказать» into a circle (10.12): the card is about someone else; the body already starts with that person's name
            const who = typeof m.ref.to === 'string' && m.ref.to !== m.uid ? m.ref.to : m.uid;
            const tipped = who !== m.uid;
            out.push(
              <div key={m.id} className={`cc-in-card i-${im.cls}`} {...holdProps(m)}>
                <span><Ic e={im.ic} cls="lead" />{tipped ? <><b>{mine ? _t("Ты") : nm(m.uid)}</b> {_t("подсказывает:")} </> : <><b>{mine ? _t("Ты") : nm(m.uid)}</b> </>}{m.body}</span>
                {(!mine || tipped) && <small>{_t("Знаешь, кто может помочь? Подскажи или напиши.")}</small>}
                <div className="cc-ev-row">
                  {personOk() && <button type="button" onClick={() => openPerson(who)}>{mine && !tipped ? _t("Мой профиль") : _t("Открыть профиль")}</button>}
                  {!mine && <button type="button" onClick={() => { setEdit(null); setText(`${nm(m.uid).split(' ')[0]}, `); setRef({ r: m.id }); setTimeout(() => ta.current?.focus(), 50); }}>{_t("Подсказать")}</button>}
                </div>
                <small className="cc-time">{hm(m.at)}</small>
              </div>,
            );
            return out;
          }
          if (m.kind === 'event' && m.ref?.t === 'post') {
            out.push(
              <div key={m.id} className="cc-post" {...holdProps(m)}>
                <b><Ic e="📣" cls="lead" />{mine ? _t("Твой новый пост") : _tj("Новый пост · {0}", nm(m.uid))}</b>
                <span>{m.body.replace(/\s+/g, ' ')}</span>
                {onPost && <button type="button" onClick={() => onPost(Number(m.ref?.p))}>{_t("Открыть пост")}</button>}
                <small className="cc-time">{hm(m.at)}</small>
              </div>,
            );
            return out;
          }
          if (m.kind === 'event' && m.ref?.t === 'bz') {
            const k = m.ref.k === 'e' ? 'event' : m.ref.k === 'd' ? 'dec' : 'task';
            out.push(
              <div key={m.id} className={`cc-bz b-${k}`} {...holdProps(m)}>
                <span><b>{mine ? _t("Ты") : nm(m.uid)}</b> · {m.body}</span>
                {biz && !m.deleted && <button type="button" onClick={() => biz.open(k)}>{k === 'task' ? _t("Дела ›") : k === 'event' ? _t("Календарь ›") : _t("План ›")}</button>}
                <small className="cc-time">{hm(m.at)}</small>
              </div>,
            );
            return out;
          }
          if (m.kind === 'event' && m.ref?.um) {
            // A call to an umrah trip: the person called gets a card with a button, the others a plain line.
            const forMe = m.ref.to === me;
            out.push(forMe && !m.deleted ? (
              <div key={m.id} className="cc-um" {...holdProps(m)}>
                <i aria-hidden="true"><Ic e="🕋" /></i>
                <span><small>{_tj("{0} зовёт тебя на умру", nm(m.uid))}</small><b>{/«(.+)»/.exec(m.body)?.[1] ?? _t("Умра")}</b></span>
                {onUmrah && <button type="button" onClick={() => onUmrah(m.ref!.um!)}>{_t("Открыть")}</button>}
              </div>
            ) : (
              <div key={m.id} className="cc-sys cc-trip">{mine ? _t("Ты") : nm(m.uid)}: {m.body}{onUmrah && !m.deleted && <> · <button type="button" className="link-btn" onClick={() => onUmrah(m.ref!.um!)}>{_t("поездка ›")}</button></>}</div>
            ));
            return out;
          }
          if (m.kind === 'event' && foldOf.has(m.id) && !unfold.includes(foldOf.get(m.id)!)) {
            const f = foldOf.get(m.id)!;
            if (f === m.id) out.push(<button key={m.id} type="button" className="cc-sys cc-trip cc-fold" onClick={() => setUnfold((u) => [...u, f])}><Ic e="🕋" cls="lead" />{_tj("{0} событий группы ›", foldN.get(f) ?? 0)}</button>);
            return out;
          }
          if (m.kind === 'event') {
            out.push(<div key={m.id} className={`cc-sys${m.ref?.tr ? ' cc-trip' : ''}`}>{m.ref?.tr ? '🕋' : '⚔️'} {m.ref?.tr ? names[m.uid]?.name || _t("Участник") : mine ? _t("Ты") : nm(m.uid)} {m.body}</div>);
            return out;
          }

          if (m.kind === 'ai') {
            const live = m.ref?.at && Object.prototype.hasOwnProperty.call(chat.ai.mine, m.id);
            const on = Boolean(chat.ai.mine[m.id]);
            const asker = m.uid === me;
            const at = m.ref?.at ? new Date(m.ref.at) : null;
            out.push(
              <div key={m.id} className="cc-row cc-ai-row">
                {sel && <i className={`fwd-ck${sel.includes(m.id) ? ' on' : ''}${canFwd(m) ? '' : ' no'}`} role="checkbox" aria-checked={sel.includes(m.id)} aria-label={_t("Выбрать сообщение")}>{sel.includes(m.id) && <Ic e="check" />}</i>}
                <div className="cc-ai" {...holdProps(m)}>
                  <b className="cc-ai-who"><i aria-hidden="true" />{m.ref?.n || _t("Помощник")} <small><Ic e="↩" cls="lead" />{asker ? _t("тебе") : nm(m.uid)}</small></b>
                  {m.deleted ? <span className="cc-gone">{_t("Сообщение удалено")}</span> : <span className="cc-t">{m.body}</span>}
                  {at && !m.deleted && (
                    <div className={`cc-ai-card${live ? '' : ' off'}`}>
                      <b><Ic e="⏰" cls="lead" />{at.toLocaleString(LOC, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{m.ref?.all ? _t(" · для всех") : ''}</b>
                      <span>{live ? m.ref?.rt : _t("Напоминание отменено или уже прошло")}</span>
                    </div>
                  )}
                  {live && at && at.getTime() > Date.now() && (
                    <div className="cc-ai-btns">
                      {on ? <button type="button" onClick={async () => { if (await chat.aiPing(m.id, 'notme')) flash(_t("Тебе не напомню")); }}>{_t("Не напоминать мне")}</button>
                        : <button type="button" className="on" onClick={async () => { if (await chat.aiPing(m.id, 'me')) flash(_t("Напомню и тебе")); }}>{m.ref?.all ? _t("Напоминать мне") : _t("Мне тоже")}</button>}
                      {(asker || isOwner) && <button type="button" onClick={async () => { if (!confirm(_t("Отменить это напоминание для всех, кому оно стоит?"))) return; if (await chat.aiPing(m.id, 'cancel')) flash(_t("Напоминание отменено")); }}>{_t("Отменить")}</button>}
                    </div>
                  )}
                  <small className="cc-time">{hm(m.at)}</small>
                </div>
              </div>,
            );
            return out;
          }
          const q = m.ref?.r ? byId.get(m.ref.r) : null;
          // the original is further up than what is loaded: the quote still shows, and a tap loads it
          const far = !q && !!m.ref?.r && chat.more && m.ref.r < (chat.msgs[0]?.id ?? 0);
          const card = m.kind === 'photo' || m.kind === 'file' || m.ref?.t === 'blog' || m.ref?.t === 'upost' || m.ref?.t === 'story' || m.ref?.t === 'svc';
          const svc = svcInMsg(m);
          const quickF = fwdOn && !sel && card && canFwd(m) ? <button type="button" className="fwd-go" aria-label={_t("Переслать")} onClick={() => setFwd([m])}><Ic e="forward" /></button> : null;
          out.push(
            <div key={m.id} className={`cc-row${mine ? ' mine' : ''}${quickF ? ' fwd-r' : ''}`}>
              {sel && <i className={`fwd-ck${sel.includes(m.id) ? ' on' : ''}${canFwd(m) ? '' : ' no'}`} role="checkbox" aria-checked={sel.includes(m.id)} aria-label={_t("Выбрать сообщение")}>{sel.includes(m.id) && <Ic e="check" />}</i>}
              {mine && quickF}
              {!mine && <Ava id={m.uid} names={names} />}
              <div className={`cc-m${mine ? ' mine' : ''}${m.failed ? ' failed' : ''}`} {...holdProps(m)} onClick={m.failed ? () => { if (!press.current.held) chat.retry(m); } : undefined}>
                {!mine && !m.deleted && m.kind !== 'voice' && chat.seenAtOpen != null && m.id > chat.seenAtOpen && <Fresh id={m.id} len={m.body.length} />}
                {!mine && <b className="cc-who" onClick={personOk() ? (e) => { e.stopPropagation(); openPerson(m.uid); } : undefined}>{nm(m.uid)}<FounderMark uid={m.uid} /><FirstMark uid={m.uid} /></b>}
                {!m.deleted && (m.fwd ?? 0) > 0 && <span className="fwd-lb"><Ic e="forward" cls="lead" />{(m.fwd ?? 0) >= FWD_MANY ? _t("Пересылали много раз") : _t("Переслано")}</span>}
                {(q || far) && (
                  <span className="cc-q cc-q-go" role="button" tabIndex={0} aria-label={_t("Перейти к исходному сообщению")} onClick={(e) => void goQuote(e, m)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { press.current.held = false; void goQuote(e, m); } }}>
                    <b>{q ? nm(q.uid) : _t("Ответ на сообщение выше")}</b>
                    {seek === m.id ? _t("Ищу сообщение…") : !q ? _t("Нажми, чтобы показать") : q.deleted ? _t("Сообщение удалено") : shortOf(q)}
                  </span>
                )}
                {!q && m.ref?.t === 'st' && m.ref.to && <span className="cc-q cc-st"><b>{m.ref.to === me ? _t("Ответ на твою сторис") : _t("Ответ на сторис: {0}", nm(m.ref.to))}</b>{[m.ref.n, m.ref.k].filter(Boolean).join(' ')}</span>}
                {m.deleted ? <span className="cc-gone">{_t("Сообщение удалено")}</span> : m.ref?.t === 'loc' ? <LocCard m={m} mine={mine} live={loc.data?.live ?? []} onMap={() => { setLiveMap(true); loc.reload(); }} />
                  : m.ref?.t === 'upost' && m.ref.u ? <><PostRef m={m} />{m.body && m.body !== m.ref.h && <TrText id={m.id} text={m.body} code={chat.code} mine={mine} tl={m.ref?.tl} tt={m.ref?.tt} />}</>
                  : m.ref?.t === 'story' && m.ref.u ? <><StoryRef m={m} />{m.body && m.body !== m.ref.h && <TrText id={m.id} text={m.body} code={chat.code} mine={mine} tl={m.ref?.tl} tt={m.ref?.tt} />}</>
                  : m.ref?.t === 'game' ? <><GameRef /><TrText id={m.id} text={m.body} code={chat.code} mine={mine} tl={m.ref?.tl} tt={m.ref?.tt} /></>
                  : m.ref?.t === 'sira' ? <><SiraRef /><TrText id={m.id} text={m.body} code={chat.code} mine={mine} tl={m.ref?.tl} tt={m.ref?.tt} /></>
                  : m.ref?.t === 'blog' && m.ref.u ? <><BlogRef m={m} />{m.body && m.body !== m.ref.h && <TrText id={m.id} text={m.body} code={chat.code} mine={mine} tl={m.ref?.tl} tt={m.ref?.tt} />}</>
                  : svc ? <><SvcRef x={svc} />{svc.words && <TrText id={m.id} text={svc.words} code={chat.code} mine={mine} tl={m.ref?.tl} tt={m.ref?.tt} />}</>
                  : m.kind === 'voice' ? <Voice m={m} chat={chat} mine={mine} />
                  : m.kind === 'photo' && m.file ? <><Photo m={m} chat={chat} onOpen={setView} />{m.body && <TrText id={m.id} text={m.body} code={chat.code} mine={mine} cls="cc-t cc-cap" />}</>
                  : m.kind === 'file' && m.file ? <>{isVideo(m.file) ? <Video m={m} chat={chat} onOpen={(u, n) => { setFilm(n); setView(u); }} /> : <FileCard m={m} chat={chat} />}{m.body && <TrText id={m.id} text={m.body} code={chat.code} mine={mine} cls="cc-t cc-cap" />}</>
                  : <>{m.kind === 'text' && !m.ref?.np && firstLink(m.body) && <LinkCard href={firstLink(m.body)} onClick={goLink} />}<TrText id={m.id} text={m.body} code={chat.code} mine={mine} tl={m.ref?.tl} tt={m.ref?.tt} /></>}
                <small className="cc-time">{m.failed ? <IcT t={_t("⚠ Не отправлено · нажми, чтобы повторить")} /> : <>{m.ed && !m.deleted ? `${_t("изменено")} · ` : ''}{hm(m.at)}{mine ? (m.pending ? <> <Ic e="clock" cls="rx" /></> : <> <Ticks s={chat.readOf(m)?.state ?? 'sent'} /></>) : ''}</>}</small>
              </div>
              {!mine && quickF}
              {rs.length > 0 && (
                <div className="cc-rs">
                  {Object.entries(groups).map(([e, us]) => <button key={e} type="button" data-e={e} className={us.includes(me) ? 'on' : ''} title={us.map(nm).join(', ')} onClick={() => chat.react(m.id, e)}><Rx e={e} /> {us.length}</button>)}
                </div>
              )}
            </div>,
          );
          return out;
        })}
        {!ayahShown && ayahCard}
        {room && !roomDrawn && <RoomCard r={room} title={title} />}
        {lesson?.l && <LessonCard l={lesson.l} code={lesson.code} title={title} />}
        {up && (
          <div className="cc-row mine cc-up">
            <div className="cc-m mine">
              {up.photo && up.thumb
                ? <span className="cc-photo cc-up-ph" style={{ width: 230, height: 170, backgroundImage: `url(${up.thumb})` }}><ProgRing frac={up.frac} onCancel={() => up.ac.abort()} /><em>{[_t("{0} из {1}", mb(up.size * up.frac), mb(up.size)), upEta].filter(Boolean).join(' · ')}</em></span>
                : <div className="cc-file cc-up-f"><i>{up.voice != null ? '🎤' : up.photo ? '📷' : iconOf(up.name)}</i><span>
                    <b>{up.voice != null ? _t("Голосовое {0}", `${Math.floor(up.voice / 60)}:${String(Math.round(up.voice % 60)).padStart(2, '0')}`) : up.name || _t("Файл")}</b>
                    <ProgBar frac={up.frac} left={[up.prep ? '' : _t("{0} из {1}", mb(up.size * up.frac), mb(up.size)), upEta].filter(Boolean).join(' · ')} cls="cc-pg" />
                  </span><button type="button" className="cc-up-x" onClick={() => up.ac.abort()} aria-label={_t("Отменить")}>✕</button></div>}
              {up.cap && <span className="cc-t cc-cap">{up.cap}</span>}
              <small className="cc-time">{up.prep ? _t("уменьшаю видео, не закрывай чат…") : up.frac >= 1 ? _t("сохраняю…") : up.photo && !up.thumb ? _t("сжимаю фото…") : _t("отправляется…")}</small>
            </div>
          </div>
        )}
        <TypingBubble code={chat.code} topic={topic} nm={nm} two={Boolean(other)} />
        <div ref={end} />
      </div>

      {thinking && <div className="cc-ai-wait"><i aria-hidden="true" />{_tj("{0} пишет…", myAi)}</div>}
      {(note || chat.error || recorder.msg) && <div className="cc-note" onClick={() => recorder.setMsg('')}>{note || recorder.msg || chat.error}</div>}

      {sel ? (
        <div className="cc-compose fwd-bar">
          <div>
            <b>{_tj("Выбрано: {0}", selected.length)}</b>
            <button type="button" className="fwd-cp" disabled={!selected.length} aria-label={_t("Копировать")} onClick={copySel}><Ic e="copy" /></button>
            <button type="button" className="fwd-send" disabled={!selected.length} onClick={() => setFwd(selected)}><Ic e="forward" />{_t("Переслать")}</button>
          </div>
        </div>
      ) : <div className="cc-compose">
        {!other && !men.open && <MenJump chat={chat} mine={(m) => m.uid !== me && !m.deleted && m.kind !== 'event' && m.kind !== 'ai' && menCalls(m.body, m.ref, people, me)} start={topic ? [] : menOf(chat.code)} go={(id) => goToMsg(chat, id, flash)} />}
        {notice}
        {(file || recorder.rec) && <FwdHint sister={sister} onOpen={() => setTicks(true)} />}
        {edit && (
          <div className="cc-reply cc-edit">
            <span><b><Ic e="✎" cls="lead" />{_t("Изменить сообщение")}</b>{shortOf(edit.m, 80)}</span>
            <button type="button" aria-label={_t("Не менять сообщение")} onClick={endEdit}><Ic e="✕" /></button>
          </div>
        )}
        {reply && (
          <div className="cc-reply">
            <span><b>{_tj("Ответ {0}", reply.uid === me ? _t("себе") : nm(reply.uid))}</b>{shortOf(reply, 80)}</span>
            <button type="button" aria-label={_t("Отменить ответ")} onClick={() => setRef(null)}><Ic e="✕" /></button>
          </div>
        )}
        {!reply && ref?.t === 'dua' && ref.to && (
          <div className="cc-reply">
            <span><b>{_t("Ответ на просьбу о дуа")}</b>{nm(ref.to)}</span>
            <button type="button" aria-label={_t("Отменить ответ")} onClick={() => setRef(null)}><Ic e="✕" /></button>
          </div>
        )}
        {lostV && !recorder.rec && !sending && (
          <div className="cc-reply cc-lost">
            <span><b>{_tj("Голосовое {0} не отправлено", clockOf(lostV.sec))}</b>{_t("Оно сохранено здесь, пока открыт чат")}</span>
            <button type="button" className="cc-lost-go" onClick={() => void sendVoice(lostV.blob, lostV.sec, lostV.bars, lostV.ref)}>{_t("Отправить")}</button>
            <button type="button" aria-label={_t("Удалить голосовое")} onClick={() => { if (confirm(_t("Удалить это голосовое?"))) setLostV(null); }}><Ic e="✕" /></button>
          </div>
        )}
          <>
            {!recorder.rec && <>
            {quick.length > 0 && !edit && <div className="cc-quick">{quick.map(([t, f]) => <button key={t} type="button" onClick={f}><IcT t={t} rx /></button>)}</div>}
            {file && (
              <div className="cc-reply cc-pick">
                {pickPic && <img src={pickPic} alt="" onError={() => setPickPic('')} />}
                <span><b><IcT t={/^image\//.test(file.type) ? _t("📷 Фото") : isVideo(file) ? _t("🎬 Видео") : `${iconOf(file.name)} ${_t("Файл")}`} /></b>{file.name} · {sizeOf(file.size)}</span>
                <button type="button" aria-label={_t("Убрать файл")} onClick={dropFile}><Ic e="✕" /></button>
              </div>
            )}
            <MenPick m={men} />
            {offer && outLangs.length > 0 && !file && !edit && (outOpen || outNow) && (
              <div className="tr-out">
                <div className="tr-out-h">
                  <b><Globe />{_t("Уйдёт так")}</b>
                  <span className="tr-chips">
                    {outLangs.map((k) => <button key={k} type="button" className={outTo === k ? 'on' : ''} aria-pressed={outTo === k} onClick={() => { setOutLang(chat.code as string, k); setOutOpen(true); }}>{langName(k)}</button>)}
                    <button type="button" className={!outTo ? 'on' : ''} aria-pressed={!outTo} onClick={() => { setOutLang(chat.code as string, ''); setOutOpen(false); }}>{_t("Как есть")}</button>
                  </span>
                </div>
                {outNow && (
                  <p className={`tr-out-t${prevNow?.text ? '' : ' wait'}`} dir="auto">
                    {prevNow?.text || (prevNow?.err ? _t("Перевод не получился, нажми «Отправить» ещё раз") : _t("Перевожу…"))}
                  </p>
                )}
                {outTo
                  ? <small>{members.length === 2 ? _tj("{0} увидит пометку «переведено {1}»", nm(members.find((x) => x.id !== me)?.id || ''), fromLabel(LANG)) : _tj("Все увидят пометку «переведено {0}»", fromLabel(LANG))}</small>
                  : <small>{_t("Выбери язык, и сообщение уйдёт переведённым. Пишешь как обычно")}</small>}
              </div>
            )}
            {linkOut.bar}
            {blog && !edit && (
              <div className="cc-blog-out">
                <span><small>{_t("Статья из блога уйдёт в круг")}</small><b>{blog.h}</b></span>
                <button type="button" aria-label={_t("Не отправлять статью")} onClick={() => { setBlog(null); clearBlogShare(); }}>✕</button>
              </div>
            )}
            </>}
            <div className={`cc-in${recorder.rec ? ' cc-rec' : ''}`}>
              {recorder.rec && <Fragment key="rec">
                <span className="cc-rec-t"><i className="cc-dot" /> <b>{clockOf(recorder.sec)}</b> <small>{_tj("до {0} мин", Math.round(chat.voiceMax / 60))}</small></span>
                {recorder.rec.locked ? <button type="button" className="link-btn" onClick={() => recorder.stop(true)}>{_t("Отменить")}</button> : <small className="cc-swipe">{_t("‹ влево, чтобы отменить")}</small>}
              </Fragment>}
              {!recorder.rec && <Fragment key="in">
              <input ref={fileIn} type="file" hidden onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
              {!main && chat.filesOn && !edit && <button type="button" className="cc-clip" disabled={sending} aria-label={_t("Прикрепить фото или файл")} onClick={() => fileIn.current?.click()}>{sending ? '…' : <Ic e="clip" />}</button>}
              <div className={main ? 'cc-field' : 'cc-field plain'}>
              <textarea ref={ta} rows={1} value={text} maxLength={edit && edit.m.kind !== 'text' ? 1000 : 2000} placeholder={file || (edit && edit.m.kind !== 'text') ? _t("Подпись, можно без неё") : ref ? _t("Ответ…") : placeholder ?? _t("Написать в круг…")}
                onChange={(e) => { setText(e.target.value); men.track(e); if (edit) { /* a correction is not «печатает…» */ } else if (e.target.value.trim()) iType(chat.code, topic, 't'); else iStop(chat.code, topic); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(110, e.target.scrollHeight)}px`; }}
                onSelect={men.track} onKeyDown={(e) => { if (men.key(e)) return; if (edit && e.key === 'Escape') { e.preventDefault(); endEdit(); return; } if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); if (edit) void saveEdit(); else if (file) sendFile(); else send(); } }} />
              {main && !edit && <button type="button" className="cc-plus" disabled={sending} aria-label={_t("Прикрепить и действия круга")} onClick={() => setPlus(true)}>{sending ? '…' : <ClipIcon />}</button>}
              {main && chat.filesOn && !text.trim() && !file && !edit && <button type="button" className="cc-cam" disabled={sending} aria-label={_t("Камера")} onClick={() => pickKind(true, true)}><CamIcon /></button>}
              </div>
              {offer && outLangs.length > 0 && !file && !edit && (
                <button type="button" className={`tr-out-btn${outTo ? ' on' : ''}`} aria-expanded={outOpen || outNow} aria-label={outTo ? _tj("Уйдёт {0}. Сменить язык", inLabel(outTo)) : _t("Ответить на их языке")} onClick={() => setOutOpen((o) => !o)}>
                  <Globe />{outTo && <b>{outTo.toUpperCase()}</b>}
                </button>
              )}
              </Fragment>}
              {recorder.rec?.locked ? (
                <button key="rs" type="button" className="cc-send" aria-label={_t("Отправить голосовое")} onClick={() => recorder.stop(false)}><Ic e="send" /></button>
              ) : edit ? (
                <button key="save" type="button" className="cc-send" disabled={editEmpty || sending} aria-label={_t("Сохранить")} onClick={() => void saveEdit()}><Ic e="check" /></button>
              ) : !recorder.rec && (file || text.trim() || blog || !recorder.supported || !chat.voiceOn) ? (
                <button key="send" type="button" className="cc-send" disabled={(!text.trim() && !file && !blog) || sending} aria-label={_t("Отправить")} onClick={() => { if (file) sendFile(); else send(); if (ta.current) ta.current.style.height = 'auto'; }}><Ic e="send" /></button>
              ) : (
                <button key="mic" ref={micRef} type="button" className={`cc-mic${recorder.rec ? ' big' : ''}`} disabled={sending} aria-label={_t("Удерживай, чтобы записать голосовое")}
                  onPointerDown={(e) => { e.preventDefault(); try { navigator.vibrate?.(12); } catch { /* */ } void recorder.start(e.clientX); }}
                  onContextMenu={(e) => e.preventDefault()}>{sending ? '…' : <Ic e="mic" />}</button>
              )}
            </div>
          </>
      </div>}
      {fwd && <ForwardSheet msgs={fwd} sister={sister} onClose={(sent) => { setFwd(null); if (sent) setSel(null); }} />}
      {ticks && <FwdHideSheet onClose={() => setTicks(false)} />}

      {plus && actions && (
        <>
          <div className="dim" onClick={() => setPlus(false)} />
          <div className="sheet cc-acts" role="dialog" aria-label={_t("Действия круга")}>
            <div className="cc-acts-g">
              {sheet.map((a) => <button key={a.label} type="button" onClick={() => { setPlus(false); a.run(); }}><span><Ic e={a.ic} /></span>{a.label}</button>)}
            </div>
            <button type="button" className="link-btn" onClick={() => setPlus(false)}>{_t("Закрыть")}</button>
          </div>
        </>
      )}
      {locSheet && chat.code && <LocSheet code={chat.code} send={(b, r) => chat.send(b, r)} onClose={() => setLocSheet(false)} flash={flash} />}
      {liveMap && chat.code && <LiveMap code={chat.code} me={me} names={names} live={loc.data?.live ?? []} onClose={() => setLiveMap(false)} flash={flash} />}
      {view && (
        <div className="cc-view" onClick={closeView}>
          {film ? <video src={view} controls autoPlay playsInline onClick={(e) => e.stopPropagation()} /> : <img src={view} alt="" />}
          <div className="cc-view-bar" onClick={(e) => e.stopPropagation()}>
            <a href={film && /^http/.test(view) ? `${view}&download=${encodeURIComponent(film)}` : view} download={film || 'photo'}>{_t("Скачать")}</a>
            <button type="button" onClick={closeView}>{_t("Закрыть")}</button>
          </div>
        </div>
      )}
      {menu && (
        <>
          <div className="dim" onClick={() => setMenu(null)} />
          {isOut(menu.id) ? (
            <div className="cc-menu" role="dialog" aria-label={_t("Сообщение")}>
              {menu.failed && <button type="button" onClick={() => { chat.retry(menu); setMenu(null); }}><Ic e="forward" cls="lead" />{_t("Отправить ещё раз")}</button>}
              <button type="button" onClick={() => { navigator.clipboard?.writeText(menu.body).catch(() => {}); setMenu(null); flash(_t("Скопировано")); }}><IcT t={_t("📋 Скопировать")} /></button>
              {menu.failed && <button type="button" className="danger-t" onClick={() => { chat.drop(menu); setMenu(null); }}><IcT t={_tj("🗑 Удалить{0}", '')} /></button>}
              <button type="button" className="link-btn" onClick={() => setMenu(null)}>{_t("Закрыть")}</button>
            </div>
          ) : <div className="cc-menu" role="dialog" aria-label={_t("Сообщение")}>
            {!menu.deleted && menu.kind !== 'event' && <div className="cc-emo">{EMOJI.map((e) => <button key={e} type="button" data-e={e} aria-label={RX_NAME[e] ?? e} className={menu.reacts?.[me] === e ? 'on' : ''} onClick={() => { chat.react(menu.id, e); setMenu(null); }}><Rx e={e} /></button>)}</div>}
            {menu.uid === me && !menu.deleted && (() => { const r = chat.readOf(menu); if (!r || !r.tot) return null; return <p className="cc-read">{r.by.length ? <><Ticks s={r.state} /> {_t("Прочитали:")} {r.by.map(nm).join(', ')}</> : <><Ticks s="sent" /> {_t("Ещё никто не прочитал")}</>}{r.by.length && r.by.length < r.tot ? <small>{_tj("Ещё не прочитали: {0}", r.tot - r.by.length)}</small> : null}</p>; })()}
            {biz && !menu.deleted && menu.kind !== 'event' && menu.body.trim() && menu.body !== '…' && <>
              <button type="button" className="cc-bzm" onClick={() => { biz.make('task', menu); setMenu(null); }}><IcT t={_t("📋 Сделать делом")} /></button>
              <button type="button" className="cc-bzm" onClick={() => { biz.make('event', menu); setMenu(null); }}><IcT t={_t("📅 Поставить в календарь")} /></button>
              <button type="button" className="cc-bzm" onClick={() => { biz.make('dec', menu); setMenu(null); }}><IcT t={_t("✅ Записать как решение")} /></button>
            </>}
            {chat.editOn && canEdit(menu, me) && <button type="button" onClick={() => startEdit(menu)}><Ic e="✎" cls="lead" />{_t("Изменить")}</button>}
            {!menu.deleted && <button type="button" onClick={() => replyTo(menu)}><IcT t={_t("↩️ Ответить")} /></button>}
            {fwdOn && canFwd(menu) && <>
              <button type="button" onClick={() => { setFwd([menu]); setMenu(null); }}><Ic e="forward" cls="lead" />{_t("Переслать")}</button>
              <button type="button" onClick={() => { setSel([menu.id]); setMenu(null); }}><Ic e="check" cls="lead" />{_t("Выбрать несколько")}</button>
            </>}
            {chat.canPin && !menu.deleted && !menu.pending && !menu.failed && (() => { const on = !chat.pins.some((p) => p.id === menu.id); return <button type="button" onClick={async () => { setMenu(null); const ok = await chat.pin(menu.id, on); flash(!ok ? _t("Не получилось. Попробуй ещё раз") : on ? _t("Закреплено сверху для всех в чате") : _t("Откреплено")); }}><IcT t={on ? _t("📌 Закрепить сверху") : _t("📌 Открепить")} /></button>; })()}
            {!menu.deleted && (menu.kind !== 'voice' || (menu.body && menu.body !== '…')) && <button type="button" onClick={() => { navigator.clipboard?.writeText(menu.body).catch(() => {}); setMenu(null); flash(_t("Скопировано")); }}><IcT t={_t("📋 Скопировать")} /></button>}
            {menu.uid !== me && !menu.deleted && <button type="button" onClick={async () => { const ok = await chat.report(menu.id, 'chat'); setMenu(null); flash(ok ? _t("Жалоба отправлена. Спасибо, разберёмся") : _t("Не получилось отправить жалобу")); }}><IcT t={_t("🚩 Пожаловаться")} /></button>}
            {menu.uid !== me && <button type="button" onClick={async () => { if (!confirm(_t("Скрыть все сообщения {0} и запретить ему приглашать тебя?", nm(menu.uid)))) return; const ok = await blockUser(menu.uid); setMenu(null); flash(ok ? _t("Его сообщения скрыты") : _t("Не получилось")); }}><IcT t={_t("🙈 Скрыть сообщения человека")} /></button>}
            {(menu.uid === me || isOwner) && !menu.deleted && <button type="button" className="danger-t" onClick={async () => { if (!confirm(_t("Удалить сообщение для всех?"))) return; const ok = await chat.remove(menu.id); setMenu(null); flash(ok ? _t("Удалено") : _t("Не получилось удалить")); }}><IcT t={_tj("🗑 Удалить{0}", menu.uid !== me ? _t(" (ты владелец круга)") : '')} /></button>}
            <button type="button" className="link-btn" onClick={() => setMenu(null)}>{_t("Закрыть")}</button>
          </div>}
        </>
      )}
    </div>
    </WordsCtx.Provider>
  );
}

/** WhatsApp-like ticks on my message: one = sent, nobody has read it yet; two grey = some have read it; two brass with a little star = everyone has (our own look, not blue). */
export function Ticks({ s }: { s: ReadState }) {
  const label = s === 'sent' ? _t("Отправлено, ещё не прочитано") : s === 'all' ? _t("Прочитали все") : _t("Прочитано");
  return (
    <svg className={`cc-tick t-${s}`} viewBox="0 0 19 11" width="19" height="11" role="img" aria-label={label}>
      <title>{label}</title>
      {s === 'sent' ? <path d="M3 5.6 6.2 8.8 13 2" /> : <><path d="M1 5.6 4.2 8.8 11 2" /><path d="M6.4 7.6 7.6 8.8 14.4 2" /></>}
      {s === 'all' && <path className="st" d="M16.4 6.2l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" />}
    </svg>
  );
}

/** Under a dua request on the circle screen: the last answers from the chat and a way to answer. */
export function DuaReplies({ list, names, me, onReply }: { list: Msg[]; names: Names; me: string; onReply: () => void }) {
  const nm = (id: string) => (id === me ? _t("Ты") : names[id]?.name || _t("Участник"));
  return (
    <div className="cc-dr">
      {list.slice(-2).map((m) => (
        <div key={m.id} className="cc-dr-m"><Ava id={m.uid} names={names} /><span><b>{nm(m.uid)}</b> {shortOf(m)}</span></div>
      ))}
      {list.length > 2 && <small className="tiny">{_tj("И ещё {0} в чате", list.length - 2)}</small>}
      <button type="button" className="link-btn cc-dr-btn" onClick={onReply}><Ic e="💬" cls="lead" />{list.length ? _t("Открыть в чате") : _t("Ответить в чате")}</button>
    </div>
  );
}

/** The circle chat seen through one branch: its messages only, and sends tagged with it. Without a topic, the branches are hidden. */
function useTopic(chat: ChatApi, topic?: string): ChatApi {
  return useMemo(() => {
    const tag = (r?: MsgRef | null): MsgRef | null => (topic ? { ...(r ?? {}), tr: topic } : r ?? null);
    const msgs = chat.msgs.filter((m) => (topic ? m.ref?.tr === topic : !m.ref?.tr));
    const out: ChatApi = {
      ...chat, msgs, pins: chat.pins.filter((m) => (topic ? m.ref?.tr === topic : !m.ref?.tr)),
      send: (b, r, k) => chat.send(b, tag(r), k),
      sendVoice: (bl, sec, bars, r, p) => chat.sendVoice(bl, sec, bars, tag(r), p),
      sendFile: (f, c, r, p, ready) => chat.sendFile(f, c, tag(r), p, ready),
    };
    return out;
  }, [chat, topic]);
}

/* Thin line icons in the composer, like WhatsApp: a slanted paper clip and an outline camera */
function ClipIcon() {
  return <svg className="cc-ico" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>;
}
function CamIcon() {
  return <svg className="cc-ico" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3.5" /></svg>;
}
