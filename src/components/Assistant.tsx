import { planRings, editPlan } from '../plans';
import { Ic } from './LIcon';
import { useEffect, useRef, useState } from 'react';
import type { AppState } from '../types';
import { type FbOut, bookGoal, pingWhen, runTool } from '../aiActions';
import { askingOn, errLineDue, fbRead, fbSeen, moodAsk, pulseAsks, pulseDue, pulseShown, secName, sendFeedback, setAsking, shotFrom, type Mood } from '../feedback';
import { freeNicks, localNick, openNick, takeNick } from '../nickPick';
import { track } from '../usage';
import { type Facts, type Step, type Task, mayNudge, newsOn, nextTask, nickNow, noteAsk, quietDay, ruleStep, saidNo, stepAnswer, stepDay, stepShown, stepState, syncSteps, taskMark, taskSkip } from '../steps';
import { adviseOn, EXPLAIN, openExplain, seekDue, seekNever, seekShown, type SeekNudge } from '../seekHelp';
import { INTENTS, modeOf, seekFound, setIntent, syncWishes } from '../person';
import { InstallSheet } from './InstallBanner';
import { cloudMe } from '../cloud';
import { canPrompt, promptInstall } from '../push';
import { readBook } from '../bookFile';
import { ATTACH_ACCEPT, type AiAttach, MAX_ATTACH, isBookLike, peekAskDoc, readAttachment, setAskDoc } from '../aiAttach';
import { isOwner, limitOf, openPro } from '../plan';
import { renewDue, renewShown } from '../cryptoPay';
import type { GoTo } from '../guide';
import { dayKey } from '../dates';
import { type AiConfig, type AiMsg, addDuePings, attsOf, aiName, ask, fold, getAiConfig, getMemory, getUnread, loadChat, onChat, onMemory, onUnread, answerTold, saveChat, setAiConfig, setMemory, setUnread } from '../assistant';
import { authMe, mailMe, mailSet } from '../auth';
import { mailRemind } from '../mailRemind';
import { askEmail } from '../emailAsk';
import { _t, _tj, LANG, LOC } from '../i18n';
import { hush, listen, speak, sttAvailable, ttsAvailable, type Listening } from '../speech';
import { meetWho } from '../meet';
import { EarsSwitch } from './Ears';
import { useOnb } from './Onboard';
import { FbReacts } from './FbReacts';
import { aiTopics, openLabel, splitOffer } from '../aiTopics';
import { SCREENS } from '../aiActions';
import { AI_COLORS, AI_FINISHES, AI_PEOPLE, AI_STYLES, Ai3D, AiFace, aiDefaultStyle, badgeUrl, photoToUrl, setAiPhoto, useAiPhoto } from '../aiLook';
import { useSec } from '../usage';
import { AiWork, she as fem, toolStep } from './Prog';
import { type Nudge, adviceFor, adviceGiven, currentSec, firstName as firstNameOf, greeting, onSection, quietToday, sectionLine, sectionShown } from '../aiNudge';
import { usePasteFiles } from '../paste';

interface Props {
  state: AppState;
  onClose: () => void;
  /** Profile → Аккаунт, to sign in by email. */
  onSignIn: () => void;
  /** A fresh summary of the person's data for the assistant, built at the moment of the question. */
  context?: (s: AppState) => string;
  /** Saves the state after the assistant acted (or puts the old one back on «Отменить»). */
  apply?: (s: AppState) => void;
  /** Opens a screen of the app (the chat closes). */
  onGo?: (t: GoTo) => void;
  /** Opened from the umrah section: umrah questions first, the trip in the summary. */
  topic?: 'umrah';
  /** Starts the live talk by voice over the app (components/LiveTalk.tsx); only where it is open for this person. */
  onVoice?: () => void;
  /** The live talk is on: the chat does not begin with advice of its own. */
  talking?: boolean;
  /** A question to send as soon as the chat opens («Спросить помощника про таваф»). */
  question?: string;
}

/** Opens the assistant from anywhere, optionally with a question already sent. */
export function askAssistant(q?: string) { window.dispatchEvent(new CustomEvent('lm:ai', { detail: q ?? '' })); }

const ERR: Record<string, () => string> = {
  limit: () => _t("На сегодня вопросы закончились. Завтра можно продолжить."),
  nokey: () => _t("Помощник ещё не подключён на сервере."),
  refused: () => _t("На это я не могу ответить. Попробуй спросить по-другому."),
  net: () => _t("Нет связи. Проверь интернет и попробуй ещё раз."),
  busy: () => _t("Не получилось ответить. Попробуй через минуту."),
};

/** Full-screen chat with the assistant. The conversation stays on this device. */
export function Assistant({ state, onClose, onSignIn, context, apply, onGo, topic, question, onVoice, talking = false }: Props) {
  useSec('assistant');
  const s = state.settings;
  const name = aiName(s) === _t("Помощник") && meetWho() ? _t("Марьям") : aiName(s);
  const [msgs, setMsgs] = useState<AiMsg[]>(loadChat);
  const unread0 = useRef(getUnread());
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // what the assistant has really done for this question (shown instead of three dots)
  const [work, setWork] = useState<{ steps: string[]; now: number }>({ steps: [], now: 0 });
  const [err, setErr] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const signed = Boolean(authMe());
  const [rec, setRec] = useState(false);
  const [saying, setSaying] = useState<number | null>(null);
  const mic = useRef<Listening | null>(null);
  const voiceLang = LANG === 'en' ? 'en-US' : 'ru-RU';
  // «Отменить» for the latest batch of actions: the message index and the state from before it.
  const [undo, setUndo] = useState<{ i: number; prev: AppState } | null>(null);
  const live = useRef(state);
  live.current = state;

  useEffect(() => { saveChat(msgs); end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  // The same conversation goes on on another device of this person: its new lines appear here (src/syncExtra.ts).
  const busyRef = useRef(busy); busyRef.current = busy;
  useEffect(() => {
    const f = (e: Event) => {
      if (busyRef.current || !(e as CustomEvent<string[]>).detail.includes('lm.ai.chat')) return;
      setMsgs((m) => { const had = new Map(m.map((x) => [`${x.at}${x.role}`, x])); return loadChat().map((x) => had.get(`${x.at}${x.role}`) ?? x); });
    };
    window.addEventListener('lm-extra', f);
    return () => window.removeEventListener('lm-extra', f);
  }, []);
  useEffect(() => () => { mic.current?.abort(); hush(); }, []);
  // Reminders she set: while the chat is open, a due one appears here as her message (closed: App puts it in and counts it unread).
  useEffect(() => {
    setUnread(0);
    const tick = () => setMsgs((m) => addDuePings(m, live.current.pings) ?? m);
    tick();
    const t = setInterval(tick, 20000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => onChat((m) => setMsgs((h) => [...h, ...m])), []);

  // News from the team about the person's message is read once the chat is open (24.12.2026, «Прочитано» in «Обращения»).
  const readSent = useRef(new Set<number>());
  useEffect(() => {
    const ids = msgs.flatMap((m) => (m.fb && !m.fb.read && !readSent.current.has(m.fb.id) ? [m.fb.id] : []));
    if (!ids.length || !signed) return;
    ids.forEach((id) => readSent.current.add(id));
    fbRead(ids).then(() => setMsgs((h) => h.map((x) => (x.fb && ids.includes(x.fb.id) ? { ...x, fb: { ...x.fb, read: true } } : x)))).catch(() => { /* tried again next time the chat opens */ });
  }, [msgs, signed]);

  const say = (i: number, t: string) => {
    if (saying === i) { hush(); setSaying(null); return; }
    setSaying(i);
    speak(t.replace(/[*#_`>]+/g, '').replace(/\n+/g, '. '), false, voiceLang).then(() => setSaying((x) => (x === i ? null : x)));
  };

  const startMic = () => {
    if (busy || rec) return;
    setErr(''); hush(); setSaying(null);
    if (!sttAvailable()) { setErr(_t("Здесь запись голоса не работает. Нажми микрофон на клавиатуре телефона и говори, текст появится в поле.")); return; }
    const before = text.trim();
    const l = listen(voiceLang, (t) => setText(before ? `${before} ${t}` : t), (t0, e) => {
      const t = before ? `${before} ${t0}`.trim() : t0;
      mic.current = null; setRec(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') { setErr(_t("Нет доступа к микрофону. Разреши его в настройках браузера для этого сайта.")); return; }
      if (e && !t) { setErr(_t("Не получилось распознать. Попробуй ещё раз или напиши.")); return; }
      // The text stays in the field: the person reads it, can add more and sends with ➤.
      setText((x) => (t || x).trim());
      setVoiced(Boolean(t));
    });
    if (!l) { setErr(_t("Не получилось включить микрофон.")); return; }
    mic.current = l; setRec(true);
    try { navigator.vibrate?.(10); } catch { /* */ }
  };
  const stopMic = () => mic.current?.stop();
  const cancelMic = () => { mic.current?.abort(); mic.current = null; setRec(false); setText(''); setVoiced(false); };
  const [voiced, setVoiced] = useState(false);
  // The field grows with the text (up to about half the screen), then scrolls inside.
  const field = useRef<HTMLTextAreaElement>(null);
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  useEffect(() => {
    const el = field.current; if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, Math.round(window.innerHeight * 0.42))}px`;
  }, [text]);

  // The section the chat was opened from (its guide goes with every question); advice asked on opening.
  const secAt = useRef(currentSec());
  const adviseNext = useRef(false);
  const send = async (q = text, voice = false, withAtt = false) => {
    const v = q.trim();
    const advise = adviseNext.current; adviseNext.current = false;
    const att = withAtt ? pending : [];
    if ((!v && !att.length) || busy || reading) return;
    const at = Date.now();
    const books = att.filter((x) => x.file).map((x) => x.file!);
    if (books.length) files.current.set(at, books);
    let hist: AiMsg[] = [...msgs, { role: 'user', content: v, at, ...(voice ? { voice: true } : {}), ...(att.length ? { atts: att.map((x) => x.a) } : {}) }];
    setMsgs(hist); setText(''); setVoiced(false); setErr(''); setBusy(true); setUndo(null);
    const female = isOwner() || s.me === 'f';
    const sent = fem(att.length ? (att.some((x) => x.a.kind === 'img') ? _t("Отправил вопрос с фото") : _t("Отправил вопрос с документом")) : _t("Получил вопрос"), female);
    let wsteps = [sent, _t("Думаю")];
    setWork({ steps: wsteps, now: 1 });
    if (att.length) setPending([]);
    let cur = live.current;
    let go: GoTo | undefined;
    // The data summary is built once per question: the tool rounds that follow must see the same system prompt,
    // or the model's earlier reasoning in this answer no longer matches it. Tool results tell it what changed.
    let ctx = '';
    try { ctx = context?.(cur) ?? ''; } catch { /* answer without it */ }
    for (let round = 0; round < 5; round++) {
      const r = await ask(hist.slice(-40), s, ctx, secAt.current, advise);
      // After actions the model may have nothing more to say: that is not a refusal.
      if ('error' in r && r.error === 'refused' && round > 0) break;
      if ('error' in r) {
        setBusy(false);
        if (r.error === 'signin') { setErr(_t("Чтобы говорить с помощником, войди по почте.")); return; }
        setErr(ERR[r.error]?.() ?? ERR.busy());
        return;
      }
      if (r.left !== undefined && r.left !== null) setLeft(r.left);
      if (!r.calls?.length || !apply) {
        hist = [...hist, { role: 'assistant', content: r.text, at: Date.now() }];
        setMsgs(hist);
        break;
      }
      // The assistant acts: carry out every call on a copy of the state, then save once.
      const before = cur;
      const today = dayKey(new Date());
      const acts: string[] = [];
      const drafts: { to: string; text: string }[] = [];
      let planned = false;
      const fbs: { k: number; fb: FbOut }[] = [];
      const labels: string[] = [];
      const results = r.calls.map((c, k) => {
        const out = runTool(cur, c, today);
        cur = out.s;
        if (out.go) go = out.go;
        if (out.draft) drafts.push(out.draft);
        if (out.fb) fbs.push({ k, fb: out.fb });
        if (out.done.ok && (c.name === 'add_plan' || c.name === 'update_plan')) planned = true;
        if (out.done.ok && out.done.line) acts.push(out.done.line);
        if (out.done.ok) labels.push(toolStep(c.name, out.done.line, female));
        return { type: 'tool_result', tool_use_id: c.id, content: out.done.result, ...(out.done.ok ? {} : { is_error: true }) } as { type: string; tool_use_id: string; content: string; is_error?: boolean };
      });
      // Messages for the team go out now (with the screenshot from this chat, the device and the last error).
      for (const { k, fb } of fbs) {
        const shot = fb.shot ? await shotFrom(hist) : '';
        const id = await sendFeedback({ kind: fb.kind, sec: fb.sec || secAt.current, title: fb.title, body: fb.body, anon: fb.anon, notify: fb.notify, shot });
        results[k] = id
          ? { ...results[k], content: `sent to the team, number ${id}${shot ? ', with the screenshot' : ''}; the phone model and the last error went with it` }
          : { ...results[k], content: 'error: not sent (no connection or the daily limit); ask them to try again later', is_error: true };
        if (!id) { const t = fb.kind === 'idea' ? _t("Идея передана команде: «{0}»", fb.title) : _t("Передано команде: «{0}»", fb.title); const j = acts.indexOf(t); if (j >= 0) acts.splice(j, 1); }
      }
      if (cur !== before) { apply(cur); setUndo({ i: hist.length, prev: before }); }
      // done actions become ticked steps, then the answer is written
      const doneNow = labels.filter((x, k, a) => a.indexOf(x) === k && !wsteps.includes(x));
      wsteps = [...wsteps.slice(0, -1), ...(wsteps.length > 2 ? [] : [fem(_t("Подумал"), female)]), ...doneNow, _t("Пишу ответ")];
      setWork({ steps: wsteps, now: wsteps.length - 1 });
      hist = [...hist,
        { role: 'assistant', content: r.text, at: Date.now(), raw: r.content, ...(acts.length ? { acts } : {}), ...(drafts.length ? { drafts } : {}), ...(planned ? { plans: true } : {}) },
        { role: 'user', content: '', at: Date.now(), raw: results, hidden: true }];
      setMsgs(hist);
      if (go) break;
    }
    setBusy(false);
    // Messages that just left the window go into the assistant's memory (in the background).
    if (s.aiMemory !== false) void fold(hist);
    if (go && onGo) setTimeout(() => onGo(go!), acts0(hist) ? 900 : 0);
  };
  const acts0 = (h: AiMsg[]) => h.some((m) => m.acts?.length);
  const undoNow = () => {
    if (!undo || !apply) return;
    apply(undo.prev);
    setMsgs((m) => m.map((x, i) => (i === undo.i ? { ...x, acts: x.acts?.map((a) => `↩ ${a}`) } : x)));
    setUndo(null);
  };

  // 📎 A photo (gallery or camera) or a document: it waits above the field and goes with the next question.
  // A PDF or TXT can also be put on the shelf in Книги from the chat («📚 На полку»); that file stays on this phone.
  const attIn = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ a: AiAttach; file?: File }[]>(() => { const d = peekAskDoc(); return d ? [{ a: d }] : []; });
  useEffect(() => { if (peekAskDoc()) { setAskDoc(null); setTimeout(() => field.current?.focus(), 300); } }, []);
  const [reading, setReading] = useState(false);
  const files = useRef(new Map<number, File[]>());
  const [adding, setAdding] = useState(false);
  const attach = async (list: File[]) => {
    if (!list.length) return;
    setErr('');
    const room = MAX_ATTACH - pending.length;
    if (room <= 0) { setErr(_t("Можно прикрепить до {0} фото и файлов за раз.", MAX_ATTACH)); return; }
    setReading(true);
    const got: { a: AiAttach; file?: File }[] = [];
    let why = '';
    for (const f of list.slice(0, room)) {
      try { got.push({ a: await readAttachment(f), ...(isBookLike(f) ? { file: f } : {}) }); }
      catch (e) { why ||= (e as Error).message; }
    }
    setPending((p) => [...p, ...got].slice(0, MAX_ATTACH));
    setReading(false);
    if (list.length > room) why = 'many';
    if (got.length) field.current?.focus();
    if (why) {
      setErr(why === 'many' ? _t("Можно прикрепить до {0} фото и файлов за раз.", MAX_ATTACH)
        : why === 'type' ? _t("Можно прикрепить фото или документ: PDF, Word (.docx), TXT.")
        : why === 'empty' ? _t("В этом PDF нет текста (похоже, это скан). Сфотографируй нужную страницу и прикрепи фото.")
        : why === 'big' ? _t("Файл слишком большой. Попробуй файл поменьше.")
        : _t("Не получилось открыть файл. Возможно, он защищён паролем или повреждён."));
    }
  };
  usePasteFiles(field, !busy && !reading && !rec, (l) => void attach(l));
  const toShelf = async (i: number, f: File) => {
    if (!apply) return;
    if ((live.current.books ?? []).length >= limitOf('books')) { setErr(_t("Полка в Книгах заполнена. Убери одну книгу или открой Pro.")); return; }
    setAdding(true);
    try {
      const b = await readBook(f);
      const cur = live.current;
      apply({ ...cur, books: [...(cur.books ?? []), b] });
      setUndo(null);
      const left = (files.current.get(msgs[i]?.at) ?? []).filter((x) => x !== f);
      if (left.length) files.current.set(msgs[i].at, left); else files.current.delete(msgs[i]?.at);
      setMsgs((m) => [...m,
        { role: 'assistant', content: _t("Книга «{0}» на полке в разделе Книги, страниц: {1}. Файл хранится только на этом телефоне.", b.title, b.pages), at: Date.now(), book: b.id }]);
    } catch {
      setErr(_t("Не получилось открыть файл. Возможно, он защищён паролем или повреждён."));
    }
    setAdding(false);
  };
  const goalFor = (i: number, id: string) => {
    const cur = live.current;
    const b = (cur.books ?? []).find((x) => x.id === id);
    if (!b || !apply) return;
    const g = bookGoal(cur, b, dayKey(new Date()));
    apply({ ...cur, goals: [...(cur.goals ?? []), g] });
    setMsgs((m) => m.map((x, k) => (k === i ? { ...x, acts: [...(x.acts ?? []), _t("Новая цель: {0}", g.title)] } : x)));
    setUndo({ i, prev: cur });
  };

  const clear = () => { if (s.aiMemory !== false) void fold(msgs, true); setMsgs([]); setErr(''); };
  const um = topic === 'umrah';
  const starters = um
    ? [_t("Что взять с собой на умру?"), _t("Как войти в ихрам в самолёте?"), _t("Что если нарушил запрет ихрама?"), _t("Дуа для тавафа"), _t("Что мне сделать для умры на этой неделе?")]
    : [_t("Что у меня сегодня?"), _t("Как идут мои цели?"), _t("Что ты умеешь?"), _t("Как не пропускать Фаджр?")];
  // A question from a rite page goes out at once (only signed in: otherwise the hello asks to sign in).
  const asked = useRef(false);
  useEffect(() => { if (question && signed && !asked.current) { asked.current = true; void send(question); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Opened in a section for the first time today: advice from the person's own data there, without being asked
  // (05.12.2026, Nasim: «открываешь помощника, а он уже тебе говорит, что лучше сделать»). Once per section a day, 4 a day.
  useEffect(() => {
    // Unread news from her (a reminder, «Спасибо, починили») comes first: no advice on top of it this time.
    if (talking || question || !signed || asked.current || um || s.aiData === false || unread0.current > 0) return;
    const a = adviceFor();
    if (!a) return;
    asked.current = true; adviceGiven(a.sec); adviseNext.current = true;
    void send(a.q);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`sess light-sess ai-sess ai-glow-${s.aiGlow || 'ring'}`}>
      <i className="ai-light" aria-hidden="true" />
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={onClose} aria-label={_t("Закрыть")}>✕</button>
        <AiFace s={s} size={40} className="ai-head-face" />
        <div className="ai-head"><b>{um ? _tj("{0} · Умра", name) : name}</b><small>{_t("Ответы ИИ, не фетва. Важное уточняй у имама")}</small></div>
        {signed && onVoice && meetWho() !== '' && <button type="button" className="ai-clear ai-voice" onClick={() => { hush(); setSaying(null); onVoice(); }} aria-label={_t("Разговор голосом")}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" /></svg></button>}
        {msgs.length > 0 && <button type="button" className="ai-clear" onClick={clear}>{_t("Очистить")}</button>}
      </div>

      <div className="ai-list" aria-live="polite">
        {msgs.length === 0 && (um ? (
          <div className="ai-hello">
            <p>{_t("Ас-саляму алейкум! Я {0}, помощник Living Muslim. Задай вопрос о намазе, привычках, Коране или о приложении.", name)}</p>
            {signed && <div className="ai-chips">{starters.map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</div>}
          </div>
        ) : (
          <>
            <div className="ai-row"><AiFace s={s} size={26} /><div className="ai-msg it">{s.me === 'f'
              ? _t("Ас-саляму алейкум! Я {0}. Здесь есть всё для жизни мусульманки, а я помогу этим пользоваться. С чего начнём?", name)
              : _t("Ас-саляму алейкум! Я {0}. Здесь есть всё для жизни мусульманина, а я помогу этим пользоваться. С чего начнём?", name)}</div></div>
            <div className="ai-topics">
              {aiTopics(s).map((t) => (
                <button key={t.title} type="button" disabled={!signed} onClick={() => send(t.ask)}>
                  <b><Ic e={t.ic} cls="lead" />{t.title}</b>{t.line} <em>«{t.ask}»</em>
                </button>
              ))}
            </div>
          </>
        ))}
        {msgs.map((m, i) => m.hidden ? null : m.role === 'user'
          ? (() => {
            const atts = attsOf(m);
            const imgs = atts.filter((a) => a.kind === 'img' && a.thumb);
            const shelf = files.current.get(m.at) ?? [];
            return (
            <div key={i} className={`ai-msg me${atts.length ? ' ai-has-att' : ''}`}>
              {imgs.length > 0 && <div className={`ai-att-imgs n${Math.min(imgs.length, 3)}`}>{imgs.map((a, k) => <img key={k} className="ai-att-img" src={a.thumb} alt={_t("Фото")} />)}</div>}
              {atts.filter((a) => a.kind === 'doc').map((a, k) => <span key={k} className="ai-att-doc">📄 {a.name}{a.pages ? ` · ${_t("{0} стр.", a.pages)}` : ''}</span>)}
              {m.voice && <span className="ai-vo" aria-label={_t("Голосом")}>🎙 </span>}{m.content}
              {atts.some((a) => a.cut) && <small className="ai-att-cut">{_t("Документ длинный: помощник прочитал начало, примерно 10 страниц.")}</small>}
              {apply && !busy && shelf.map((f, k) => (
                <button key={k} type="button" className="ai-att-shelf" disabled={adding} onClick={() => toShelf(i, f)}>{shelf.length > 1 ? _t("📚 На полку: {0}", f.name) : _t("📚 Положить на полку в Книги")}</button>
              ))}
            </div>);
          })()
          : (!m.content && !m.acts?.length && !m.drafts?.length) ? null
          : <div key={i} className="ai-row"><AiFace s={s} size={26} /><div className={`ai-msg it${m.content ? '' : ' ai-bare'}`}>
              {rich(splitOffer(m.content).text)}
              {(() => {
                // «Кстати, для этого есть …»: the assistant ends the answer with [[open:screen]] → a button, never a jump.
                const sc = splitOffer(m.content).screen;
                const g = sc ? SCREENS[sc] : undefined; const lb = sc ? openLabel(sc) : null;
                if (!g || !lb || m.off || !onGo) return null;
                const off = () => setMsgs((h) => h.map((x, k) => (k === i ? { ...x, off: true } : x)));
                return (
                  <div className="ai-offer">
                    <button type="button" className="go" onClick={() => { off(); onGo(g); }}>{lb}</button>
                    <button type="button" onClick={off}>{_t("Не сейчас")}</button>
                  </div>
                );
              })()}
              {(() => {
                // [[ask:…|…]] at the end of the last answer: one tap answers it.
                const asks = splitOffer(m.content).asks;
                if (!asks || i !== msgs.length - 1 || !signed || busy) return null;
                return <div className="ai-book-acts ai-asks">{asks.map((a) => <button key={a} type="button" onClick={() => send(a)}>{a}</button>)}</div>;
              })()}
              {m.fb && signed && <FbReacts fb={m.fb} onSave={(react, t) => setMsgs((h) => h.map((x, k) => (k === i && x.fb ? { ...x, fb: { ...x.fb, react, text: t || undefined } } : x)))} />}
              {m.ping && i === msgs.length - 1 && signed && !busy && (
                <div className="ai-book-acts">
                  <button type="button" onClick={() => send(_t("Сделано ✓"))}>{_t("Сделано ✓")}</button>
                  <button type="button" onClick={() => send(_t("Напомни ещё раз через час"))}>{_t("⏰ Через час")}</button>
                </div>
              )}
              {m.book && (live.current.books ?? []).some((b) => b.id === m.book) && (
                <div className="ai-book-acts">
                  <button type="button" onClick={() => onGo?.({ practice: 'books' })}>{_t("📖 Открыть в Книгах")}</button>
                  {!m.acts?.length && <button type="button" onClick={() => goalFor(i, m.book!)}>{_t("🎯 Сделать цель «Прочитать»")}</button>}
                </div>
              )}
              {m.acts?.length ? (
                <div className="ai-acts">
                  {m.acts.map((a, k) => <div key={k}>{a.startsWith('↩') ? a : `✓ ${a}`}</div>)}
                  {undo?.i === i && <button type="button" onClick={undoNow}>{_t("Отменить")}</button>}
                  {m.plans && onGo && <button type="button" onClick={() => onGo({ profile: 'plans' })}>{_t("Открыть Планы")}</button>}
                </div>
              ) : null}
              {m.drafts?.map((d, k) => (
                <div key={k} className="ai-draft">
                  {d.to && <small>{_t("Сообщение {0}", d.to)}</small>}
                  <p>{d.text}</p>
                  <div>
                    <button type="button" onClick={(e) => { const b = e.currentTarget; navigator.clipboard?.writeText(d.text).then(() => { b.textContent = _t("Скопировано ✓"); }).catch(() => {}); }}>{_t("Скопировать")}</button>
                    <a href={`https://wa.me/?text=${encodeURIComponent(d.text)}`} target="_blank" rel="noreferrer">{_t("Отправить в WhatsApp")}</a>
                  </div>
                </div>
              ))}
            </div>
            {ttsAvailable() && m.content && <button type="button" className={`ai-say${saying === i ? ' on' : ''}`} onClick={() => say(i, splitOffer(m.content).text)} aria-label={saying === i ? _t("Остановить") : _t("Прослушать")}>{saying === i ? '■' : '🔊'}</button>}</div>)}
        {busy && <div className="ai-row"><AiFace s={s} size={26} />{work.steps.length ? <AiWork steps={work.steps} now={work.now} typical={_t("обычно до 20 с")} /> : <div className="ai-msg it ai-typing" aria-label={_t("Пишет…")}><i /><i /><i /></div>}</div>}
        {err && <div className="ai-err">{err}{!signed && <button type="button" className="ghost-btn" onClick={onSignIn}>{_t("Войти по почте")}</button>}</div>}
        <div ref={end} />
      </div>

      {signed && um && msgs.length > 0 && !busy && <div className="ai-chips ai-um-chips">{starters.slice(0, 4).map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</div>}
      {signed && pending.length > 0 && (
        <div className="ai-pending">
          <div className="ai-pend-row">
            {pending.map((x, k) => (
              <div key={k} className="ai-pend-it" title={x.a.name}>
                {x.a.kind === 'img' ? <img src={x.a.thumb} alt="" /> : <span className="ai-pending-doc">📄<small>{x.a.name}</small></span>}
                <button type="button" onClick={() => setPending((p) => p.filter((_, j) => j !== k))} aria-label={_t("Убрать")}>✕</button>
              </div>
            ))}
            {pending.length < MAX_ATTACH && <button type="button" className="ai-pend-add" disabled={reading} onClick={() => attIn.current?.click()} aria-label={_t("Добавить ещё")}>{reading ? <i className="ai-clip-spin" /> : '＋'}</button>}
          </div>
          <small>{pending.length > 1 ? _t("{0} из {1}. Напиши вопрос или просто отправь", pending.length, MAX_ATTACH) : pending[0].a.kind === 'img' ? _t("Напиши вопрос или просто отправь") : pending[0].a.cut ? _t("Длинный: прочитаю начало") : _t("Напиши, что сделать с документом")}</small>
        </div>
      )}
      {signed ? (
        <form className={`ai-input${rec ? ' ai-rec' : ''}`} onSubmit={(e) => { e.preventDefault(); if (rec) stopMic(); else send(text, voiced, true); }}>
          {rec && <button type="button" className="ai-mic-x" onClick={cancelMic} aria-label={_t("Отменить запись")}>✕</button>}
          {!rec && <button type="button" className="ai-clip" disabled={busy || reading} onClick={() => attIn.current?.click()} aria-label={_t("Прикрепить фото или документ")} title={_t("Прикрепить фото или документ")}>
            {reading ? <i className="ai-clip-spin" /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5l-8.5 8.5a5 5 0 0 1-7-7L14 4.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4L15.5 7.6" /></svg>}
          </button>}
          <input ref={attIn} type="file" accept={ATTACH_ACCEPT} multiple hidden onChange={(e) => { void attach(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
          <textarea ref={field} value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000} readOnly={rec}
            enterKeyHint={touch ? 'enter' : 'send'}
            placeholder={rec ? _t("Говори, я слушаю… Нажми ■, когда закончишь") : pending.length ? (pending.some((x) => x.a.kind === 'img') ? _t("Например: сколько калорий?") : _t("Например: кратко перескажи")) : _t("Напиши или скажи вопрос…")}
            onKeyDown={(e) => {
              // On a phone Enter is a new line (long tasks are written in several lines); ➤ sends. On a computer Enter sends, Shift+Enter is a new line.
              if (e.key === 'Enter' && !e.shiftKey && !touch && !e.nativeEvent.isComposing) { e.preventDefault(); if (!rec) send(text, voiced, true); }
            }} />
          {rec
            ? <button key="stop" type="submit" className="ai-mic on" aria-label={_t("Остановить запись")}><i /></button>
            : text.trim() || pending.length
              ? <>
                  {voiced && text.trim() && <button key="more" type="button" className="ai-mic ai-mic-more" disabled={busy} onClick={startMic} aria-label={_t("Договорить")}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                  </button>}
                  <button key="send" type="submit" disabled={busy} aria-label={_t("Отправить")}>➤</button>
                </>
              : <button key="mic" type="button" className="ai-mic" disabled={busy} onClick={startMic} aria-label={_t("Сказать голосом")}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
                </button>}
        </form>
      ) : (
        <div className="ai-input ai-signin">
          <p>{_t("Помощник работает после входа по почте.")}</p>
          <button type="button" className="ghost-btn" onClick={onSignIn}>{_t("Войти по почте")}</button>
        </div>
      )}
      {left != null && left <= 5 && <p className="ai-left">{_t("Сегодня осталось вопросов: {0}", left)}</p>}
    </div>
  );
}

const STYLE_NAMES: Record<string, () => string> = {
  fes: () => _t("Звезда Феса"), zellige: () => _t("Зеллидж"), arch: () => _t("Арка"), rose: () => _t("Роза"),
  m1: () => _t("Брат"), m2: () => _t("Брат"), m3: () => _t("Брат"), m4: () => _t("Брат"),
  f1: () => _t("Сестра"), f2: () => _t("Сестра"), f3: () => _t("Сестра"), f4: () => _t("Сестра"),
};
const FINISH_NAMES: Record<string, () => string> = {
  medal: () => _t("Золотой медальон"), pearl: () => _t("Жемчужина"), halo: () => _t("Ореол"), glass: () => _t("Стекло"), night: () => _t("Ночная звезда"),
};
const COLOR_NAMES: Record<string, () => string> = {
  green: () => _t("Зелёный"), teal: () => _t("Бирюзовый"), blue: () => _t("Синий Шефшауэн"), terra: () => _t("Терракота"), purple: () => _t("Фиолетовый"), black: () => _t("Чёрный"),
};

function Seg<T extends string>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="ai-seg" role="radiogroup">
      {options.map(([v, label]) => <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onPick(v)}>{label}</button>)}
    </div>
  );
}

/** Profile → Мой помощник: for everyone the look, name and manner; for the owner also the place to teach it. */
export function AssistantSettings({ s, set, admin, onOpen }: { s: AppState['settings']; set: (p: Partial<AppState['settings']>) => void; admin: boolean; onOpen: () => void }) {
  const photo = useAiPhoto();
  const file = useRef<HTMLInputElement>(null);
  const [photoErr, setPhotoErr] = useState('');
  const style = s.aiStyle || aiDefaultStyle(s);
  const color = s.aiColor || 'green';
  const pick = async (f?: File) => {
    if (!f) return;
    setPhotoErr('');
    try { setAiPhoto(await photoToUrl(f)); set({ aiStyle: 'photo' }); }
    catch { setPhotoErr(_t("Не получилось открыть фото. Попробуй другое.")); }
  };
  return (
    <>
      <div className="ai-hero">
        <AiFace s={s} size={96} live />
        <b>{aiName(s)}</b>
        <small>{_t("Так он выглядит на кнопке и в чате")}</small>
      </div>

      <h4 className="ai-h">{_t("Аватар")}</h4>
      <div className="ai-avs">
        {[...AI_STYLES, ...AI_PEOPLE].map((k) => (
          <button key={k} type="button" aria-pressed={style === k} className={style === k ? 'on' : ''} onClick={() => set({ aiStyle: k })}>
            <Ai3D url={badgeUrl(k, color)} size={56} finish={s.aiFinish || 'medal'} /><small>{STYLE_NAMES[k]()}</small>
          </button>
        ))}
        <button type="button" aria-pressed={style === 'photo'} className={style === 'photo' ? 'on' : ''} onClick={() => (photo ? set({ aiStyle: 'photo' }) : file.current?.click())}>
          {photo ? <Ai3D url={photo} size={56} finish={s.aiFinish || 'medal'} /> : <span className="ai-ph">＋</span>}<small>{_t("Своё фото")}</small>
        </button>
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      {style === 'photo' && photo && (
        <div className="ai-photo-acts">
          <button type="button" className="link-btn" onClick={() => file.current?.click()}>{_t("Сменить фото")}</button>
          <button type="button" className="link-btn" onClick={() => { setAiPhoto(''); set({ aiStyle: 'fes' }); }}>{_t("Убрать фото")}</button>
        </div>
      )}
      {photoErr && <p className="tiny ai-err-t">{photoErr}</p>}
      <p className="tiny">{_t("Своё фото хранится только на этом телефоне и никуда не отправляется.")}</p>

      {style !== 'photo' && (
        <>
          <h4 className="ai-h">{_t("Цвет")}</h4>
          <div className="ai-colors">
            {Object.entries(AI_COLORS).map(([k, c]) => (
              <button key={k} type="button" aria-pressed={color === k} aria-label={COLOR_NAMES[k]()} title={COLOR_NAMES[k]()} className={color === k ? 'on' : ''} style={{ background: c[1] }} onClick={() => set({ aiColor: k })} />
            ))}
          </div>
        </>
      )}

      <h4 className="ai-h">{_t("Имя")}</h4>
      <input className="ai-name" value={s.aiName ?? ''} onChange={(e) => set({ aiName: e.target.value })} placeholder={_t("Помощник")} maxLength={30} aria-label={_t("Как назвать помощника")} />
      <p className="tiny">{_t("Пусто — будет просто «Помощник». Имя видно только тебе.")}</p>

      <h4 className="ai-h">{_t("Как он говорит")}</h4>
      <Seg value={s.aiYou || 'ty'} options={[['ty', _t("На «ты»")], ['vy', _t("На «вы»")]]} onPick={(v) => set({ aiYou: v })} />
      <Seg value={s.aiLen || 'short'} options={[['short', _t("Коротко")], ['long', _t("Подробно")]]} onPick={(v) => set({ aiLen: v })} />
      <Seg value={s.aiTone || 'warm'} options={[['soft', _t("Мягко")], ['warm', _t("Тепло")], ['direct', _t("По делу")]]} onPick={(v) => set({ aiTone: v })} />

      <h4 className="ai-h">{_t("Объём и блеск")}</h4>
      <div className="ai-finishes">
        {AI_FINISHES.map((k) => (
          <button key={k} type="button" aria-pressed={(s.aiFinish || 'medal') === k} className={(s.aiFinish || 'medal') === k ? 'on' : ''} onClick={() => set({ aiFinish: k })}>
            <Ai3D url={style === 'photo' && photo ? photo : badgeUrl(style === 'photo' ? 'fes' : style, color)} size={46} finish={k} /><small>{FINISH_NAMES[k]()}</small>
          </button>
        ))}
      </div>

      <h4 className="ai-h">{_t("Подсветка чата")}</h4>
      <div className="ai-glows">
        {([['ring', _t("Золотое кольцо")], ['aurora', _t("Сияние")], ['night', _t("Ночь в медресе")]] as const).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={(s.aiGlow || 'ring') === k} className={`ai-glow-pick g-${k}${(s.aiGlow || 'ring') === k ? ' on' : ''}`} onClick={() => set({ aiGlow: k })}>
            <i /><small>{label}</small>
          </button>
        ))}
      </div>

      <AiMemoryBox on={s.aiMemory !== false} set={(v) => set({ aiMemory: v })} />

      <h4 className="ai-h">{_t("Доступ к данным")}</h4>
      <label className="ai-switch">
        <span><b>{_t("Полный доступ к данным")}</b><small>{s.aiData !== false
          ? _t("Помощник видит всю твою историю во всех разделах за любой период и может ответить, что было месяц или год назад.")
          : _t("Выключено: помощник видит только короткую сводку за сегодня и последние дни.")}</small></span>
        <input type="checkbox" checked={s.aiData !== false} onChange={(e) => set({ aiData: e.target.checked })} />
      </label>
      {s.aiData !== false && <p className="tiny ai-data-list">{_t("Намазы и сунна · привычки · мухасаба · цели и шаги · планы, идеи, напоминания · здоровье: сон, вода, тренировки, пост, вес · питание · садака · азкары · Коран · курсы, языки, книги, тесты · Корзина · Рамадан · умра · поездки · «Хочу оставить» · семья · «Новый путь» · хутбы · мечеть")}</p>}
      <p className="tiny">{_t("Данные не копируются на сервер: помощник читает нужный кусок с телефона только когда ты спрашиваешь, и только для этого ответа. Дни без намаза в «Для сестёр» он не видит никогда.")}</p>

      <AskingSwitch />
      <label className="ai-switch">
        <span><b>{_t("Советовать по тому, что я ищу")}</b><small>{_t("Помощник видит «Что я сейчас ищу» и предлагает подходящий раздел. Выключишь, и он перестанет это видеть. О никахе он сам не заговорит ни на главном экране, ни в уведомлениях.")}</small></span>
        <input type="checkbox" checked={adviseOn(s)} onChange={(e) => set({ aiSeek: e.target.checked })} />
      </label>
      <EarsSwitch />

      <h4 className="ai-h">{_t("Кнопка")}</h4>
      <label className="ai-switch">
        <span><b>{_t("Кружок справа внизу")}</b><small>{_t("На всех вкладках, кроме открытого чата круга. В чате группы умры: над полем ввода")}</small></span>
        <input type="checkbox" checked={s.aiFab !== false} onChange={(e) => set({ aiFab: e.target.checked })} />
      </label>

      <button type="button" className="ghost-btn ai-open" onClick={onOpen}>{_t("Открыть чат")}</button>
      <p className="tiny">{_t("Переписку видишь только ты. Если ты вошёл в аккаунт, она одинакова на всех твоих устройствах. Чтобы ответить про твои цели, привычки и круги, вместе с вопросом на сервер уходит их краткая сводка. Переписка и сводка там не хранятся, для улучшения помощника мы считаем только темы и ошибки, без имён. Ответы готовит ИИ (Claude, Anthropic): это не фетва, важное уточняй у имама.")}</p>
      {admin && <AssistantTrain />}
    </>
  );
}

/** The round button at the bottom right, on every tab. It speaks first: a greeting (first time, and on a new person's
 *  first 3 days once a day) and one line the first time a section is opened (aiNudge.ts). */
export function AssistantFab({ state, onOpen, newbie = false, facts, onGo }: { state: AppState; onOpen: (q?: string) => void; newbie?: boolean; facts?: Facts; onGo?: (t: GoTo) => void }) {
  const s = state.settings;
  const onb = useOnb();
  const day = dayKey(new Date());
  const tipOf = () => { try { const x = JSON.parse(localStorage.getItem('lm.ai.tipd') || '{}'); return { d: String(x.d || ''), n: Number(x.n) || 0 }; } catch { return { d: '', n: 3 }; } };
  const first0 = (() => { try { return !localStorage.getItem('lm.ai.hint'); } catch { return false; } })();
  const [greet, setGreet] = useState(() => {
    if (first0) return true;
    const t = tipOf(); return newbie && t.n < 3 && t.d !== day;
  });
  // While the first-day card is on Today, it does the greeting: the bubble would cover it.
  const ready = onb === 'done' || onb === 'skip';
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [typing, setTyping] = useState(false);
  const seenGreet = () => {
    setGreet(false);
    try { localStorage.setItem('lm.ai.hint', '1'); const t = tipOf(); if (newbie && t.d !== day) localStorage.setItem('lm.ai.tipd', JSON.stringify({ d: day, n: t.n + 1 })); } catch { /* */ }
  };
  const show = (n: Nudge) => { setNudge(n); setTyping(true); };
  useEffect(() => { if (!typing) return; const t = setTimeout(() => setTyping(false), 1300); return () => clearTimeout(t); }, [typing, nudge]);
  // A: a moment after the app opens.
  useEffect(() => {
    if (!greet || !ready) return;
    const t = setTimeout(() => { show(greeting(s, newbie, first0)); seenGreet(); }, 2500);
    return () => clearTimeout(t);
  }, [greet, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // «За 3 дня до конца» (оплата криптой, 06.12.2026): Pro ends within 3 days; once a day; nothing renews by itself.
  useEffect(() => {
    if (!ready || s.aiFab === false) return;
    const t = setTimeout(() => {
      const r = renewDue();
      if (!r || nudgeNow.current) return;
      renewShown();
      const when = r.until.toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
      show({ key: 'renew', text: _t("Ассаляму алейкум! Твой Pro заканчивается {0}. Ничего само не спишется. Продлить?", when), yes: _t("Продлить"), ask: '', act: openPro });
    }, 6000);
    return () => clearTimeout(t);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // C: the first time a section is opened.
  const nudgeNow = useRef<Nudge | null>(null);
  nudgeNow.current = nudge;
  useEffect(() => onSection((sec) => {
    if (!ready || s.aiFab === false) return;
    const n = sectionLine(sec);
    if (!n) return;
    // Wait while a phrase or hadith card (Words.tsx) is on the screen, so the two do not cover each other.
    let tries = 0;
    const go = () => {
      if (document.querySelector('.wd') && tries++ < 12) { setTimeout(go, 1000); return; }
      if (nudgeNow.current && !nudgeNow.current.key.startsWith('sec:')) return;
      sectionShown(sec); show(n);
    };
    setTimeout(go, 1500);
  }), [ready, s.aiFab]);
  // «Всё ли получается?» (src/feedback.ts): a moment after the app opens or a section opens, when it is due and
  // nothing else is in the bubble. Rare: day 3, day 7, the second day in a service, then once a month.
  const askPulse = (sec: string) => {
    if (!ready || s.aiFab === false || nudgeNow.current) return;
    const p = pulseDue(sec, firstNameOf());
    if (!p) return;
    pulseShown(p);
    show({ key: `pulse:${p.key}`, text: p.text, yes: '', ask: '', pulse: { trig: p.trig, sec: p.sec } });
  };
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => askPulse(currentSec()), 9000);
    return () => clearTimeout(t);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onSection((sec) => { fbSeen(sec); setTimeout(() => askPulse(sec), 4000); }), [ready, s.aiFab]); // eslint-disable-line react-hooks/exhaustive-deps
  // When another bubble (the greeting, a section line) has just gone, ask a little later instead.
  useEffect(() => {
    if (nudge || !ready) return;
    const t = setTimeout(() => askPulse(currentSec()), 20000);
    return () => clearTimeout(t);
  }, [nudge, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // An error on the screen: a quiet «Похоже, что-то пошло не так. Рассказать мне?» (once a day).
  useEffect(() => {
    const f = () => {
      if (!ready || s.aiFab === false || (nudgeNow.current && !nudgeNow.current.key.startsWith('sec:'))) return;
      const sec = currentSec();
      if (!errLineDue(sec)) return;
      const where = sec ? secName(sec) : '';
      setTimeout(() => show({ key: 'err', text: _t("Похоже, что-то пошло не так. Рассказать мне?"), yes: _t("Да, расскажу"), ask: where ? _t("У меня что-то не сработало в разделе «{0}»", where) : _t("У меня что-то не сработало") }), 1500);
    };
    window.addEventListener('lm:err', f);
    return () => window.removeEventListener('lm:err', f);
  }, [ready, s.aiFab]); // eslint-disable-line react-hooks/exhaustive-deps
  // Забытые шаги (src/steps.ts, 07.12.2026): an answer from «Обращения» first, then a campaign the owner approved,
  // then the phone's own rule (account, city, nick, letters, install). One at a time, rarely, never in worship or a chat.
  const factsNow = useRef(facts);
  factsNow.current = facts;
  const [install, setInstall] = useState(false);
  const stepNudge = (k: Step, taskId: number | null, nick?: string): Nudge | null => {
    const n = firstNameOf();
    const she = s.me === 'f';
    const hi = (x: string) => (n ? `${n}, ${x.charAt(0).toLowerCase()}${x.slice(1)}` : x);
    const base = { key: `step:${k}`, ask: '', step: k, taskId };
    if (k === 'acct') return { ...base, text: _t("Ты с нами уже несколько дней, МашаАллах 🤍 Сейчас всё лежит только на этом телефоне: если он потеряется, путь пропадёт. Сохрани аккаунт, это 10 секунд и без пароля."), yes: _t("Сохранить аккаунт"), act: () => { void askEmail('profile'); } };
    if (k === 'city') return { ...base, text: hi(_t("Время намаза у тебя сейчас примерное: я не знаю твой город точно. Выберем город, чтобы время было точным?")), yes: _t("Выбрать город"), act: () => onGo?.({ profile: 'prayer' }) };
    if (k === 'nick') {
      const why = she ? _t("Сестра, в Круге сёстры общаются, ставят общие цели и делают дуа друг за друга. Но без ника тебя там не найти.") : s.me === 'm' ? _t("Брат, в Круге братья общаются, ставят общие цели и делают дуа друг за друга. Но без ника тебя там не найти.") : _t("В Круге общаются, ставят общие цели и делают дуа друг за друга. Но без ника тебя там не найти.");
      return { ...base, nick, text: nick ? `${why} ${she ? _t("Я уже подобрала: @{0}. Берём?", nick) : _t("Я уже подобрал: @{0}. Берём?", nick)}` : `${why} ${_t("Придумаем за минуту?")}`, yes: nick ? _t("Взять @{0}", nick) : _t("Придумать ник"), act: () => openNick('nudge') };
    }
    if (k === 'news') return { ...base, text: hi(_t("Хочешь раз в неделю короткое письмо: что нового в приложении и одна полезная мысль? Без спама, отписаться можно в один тап.")), yes: _t("Да, присылай"), act: () => { void mailRemind(true, s, dayKey(new Date()), 'nudge', true).then((ok) => { if (!ok) void mailSet({ news: true, why: 'nudge' }); }); } };
    if (k === 'install') return { ...base, text: hi(_t("Поставь Living Muslim на телефон как приложение: откроется в одно касание и не потеряется среди вкладок. Показать, как?")), yes: _t("Показать"), act: () => { if (canPrompt()) void promptInstall(); else setInstall(true); } };
    return null;
  };
  const taskNudge = (t: Task): Nudge => {
    const n = firstNameOf();
    const she = s.me === 'f';
    const topic = t.topic.replace(/[?？.!…\s]+$/u, '');
    const asked = topic ? (she ? _t("помнишь, ты спрашивала: «{0}»?", topic) : _t("помнишь, ты спрашивал: «{0}»?", topic)) : '';
    const lead = asked ? (n ? `${n}, ${asked}` : asked.charAt(0).toUpperCase() + asked.slice(1)) : (n ? `${n}, ` : '');
    const learned = she ? _t("Я узнала у команды:") : _t("Я узнал у команды:");
    const text = `${lead} ${learned} ${t.brief}`.trim();
    const go = t.go === 'me' ? { profile: 'me' } as GoTo : SCREENS[t.go];
    return { key: `task:${t.id}`, text, ask: '', task: t, yes: go ? _t("Открыть") : _t("Спасибо"), act: () => { if (go) onGo?.(go); } };
  };
  const seekNudge = (w: SeekNudge): Nudge => {
    const n = firstNameOf();
    const C = (x: string) => (n ? `${n}, ${x}` : x.charAt(0).toUpperCase() + x.slice(1));
    // «Умра», «Учёба», «Попутчик» by the name of the wish, the rest by what was chosen in it («Ищу работу»).
    const what = ['umrah', 'study', 'ride'].includes(w.wish.kind) ? INTENTS[w.wish.kind].label : modeOf(w.wish).label;
    const text = w.how === 'remind' ? `${C(_t("у тебя в профиле стоит «{0}».", what))} ${EXPLAIN[w.svc].line}`
      : C(w.over ? _t("срок желания «{0}» в твоём профиле вышел, и другие его уже не видят. Ещё ищешь?", what) : _t("желание «{0}» скоро скроется из твоего профиля: срок подходит к концу. Ещё ищешь?", what));
    return { key: `seek:${w.how}`, text, ask: '', yes: w.how === 'remind' ? _t("Показать, как это работает") : _t("Да, продлить"), seek: w };
  };
  const seekAns = async (a: 'go' | 'later' | 'found' | 'no') => {
    const w = nudge?.seek, me = cloudMe()?.uid;
    if (!w || !me) { setNudge(null); return; }
    const k = w.wish.kind;
    const last = (text: string) => { setNudge({ key: 'seek:done', text, yes: '', ask: '', done: true }); setTimeout(() => { if (nudgeNow.current?.done) setNudge(null); }, 4000); };
    const failed = () => { setNudge(null); onGo?.({ profile: 'seek' }); }; // the page shows what is wrong
    if (a === 'later') { setNudge(null); return; }
    if (a === 'go' && w.how === 'remind') { setNudge(null); openExplain(w.svc); return; }
    if (a === 'go') {
      const { mode, title, note, vis, side, scope } = w.wish;
      if (await setIntent(k, { mode, title, note, vis, side, scope, days: 60 }) === 'ok') last(_t("Готово, продлено на 60 дней. Пусть Аллах облегчит.")); else failed();
      return;
    }
    if (a === 'found') { const r = await seekFound(k, []); if (r?.ok) last(_t("Альхамдулиллях! Убираю это из твоего профиля.")); else failed(); return; }
    // «Мне это не нужно»: no more about this wish; «Убрать»: the wish itself goes.
    if (w.how === 'remind') { seekNever(me, k); setNudge(null); return; }
    if (await setIntent(k, null) === 'error') failed(); else last(_t("Готово, убрано из профиля."));
  };
  const tryStep = async (sec: string) => {
    if (!ready || s.aiFab === false || nudgeNow.current) return;
    const f = factsNow.current;
    if (!f) return;
    const news = await newsOn(mailMe);
    const nick = localNick() || (f.nick !== undefined ? f.nick : await nickNow());
    const st = stepState({ ...f, nick, news });
    void syncSteps(st);
    if (nudgeNow.current) return;
    const t = await nextTask();
    if (nudgeNow.current) return;
    if (t?.src === 'fb') {
      if (!mayNudge(sec, [], true)) return;
      // Told once (27.12 bug): the server gives an answer again until it is «done», and a person who read it in the chat
      // or closed the app without a tap on the bubble got one more copy at every opening.
      const nd = taskNudge(t);
      if (answerTold(t.id)) { taskMark(t.id, 'done'); return; }
      taskMark(t.id, 'shown');
      // The answer stays in the chat too, as the assistant's own message.
      saveChat([...loadChat(), { role: 'assistant', content: nd.text, at: Date.now() }]);
      show(nd); return;
    }
    if (!mayNudge(sec, pulseAsks(), false, 1)) return;
    // A free nick to offer at once; the person may have moved to another screen meanwhile, so the rules are checked again.
    const showStep = async (k: Step, id: number | null) => {
      const free = k === 'nick' ? (await freeNicks(state, 1))[0] : undefined;
      if (nudgeNow.current || !mayNudge(currentSec(), pulseAsks(), false, stepDay(k))) return;
      const nd = stepNudge(k, id, free);
      if (!nd) return;
      if (k === 'nick') track('nick', 'ask_nudge');
      void stepShown(k, id); show(nd);
    };
    if (t?.src === 'camp') {
      const k = t.step as Step;
      if (st[k] === true || saidNo(k)) { taskSkip(t.id); }
      else { await showStep(k, t.id); return; }
    }
    // «Что я сейчас ищу» (src/seekHelp.ts): the end of a wish or the service that fits it, then the phone's own rule.
    await syncWishes();
    const me = cloudMe()?.uid, w = seekDue(me, s);
    if (me && w) {
      if (nudgeNow.current || !mayNudge(currentSec(), pulseAsks(), false, 0)) return;
      seekShown(me, w); noteAsk(); show(seekNudge(w)); return;
    }
    const k = ruleStep(st);
    if (!k) return;
    await showStep(k, null);
  };
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => { void tryStep(currentSec()); }, 12000);
    return () => clearTimeout(t);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onSection((sec) => { setTimeout(() => { void tryStep(sec); }, 6000); }), [ready, s.aiFab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') void tryStep(currentSec()); }, 11 * 60000);
    return () => clearInterval(t);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepAns = (a: 'go' | 'later' | 'no' | 'x') => {
    const nd = nudge;
    if (!nd) return;
    setNudge(null);
    if (nd.task) { taskMark(nd.task.id, 'done'); if (a === 'go' && nd.act) nd.act(); return; }
    if (nd.step) { stepAnswer(nd.step, a); if (a === 'go' && nd.act) nd.act(); }
  };
  // «Взять @timur» right in the bubble; if it does not work out (just taken, no connection), the sheet opens with the field.
  const [taking, setTaking] = useState(false);
  const takeNow = async (nick: string) => {
    if (taking) return;
    setTaking(true);
    const r = await takeNick(nick, state, 'nudge');
    setTaking(false); setNudge(null);
    stepAnswer('nick', 'go');
    openNick('nudge', r === 'ok' ? 'done' : 'ask');
  };
  const [thanks, setThanks] = useState(false);
  const answerPulse = (m: Mood) => {
    const p = nudge?.pulse;
    if (!p) return;
    void sendFeedback({ kind: 'mood', mood: m, trig: p.trig, sec: p.sec });
    if (m === 'good') { setThanks(true); setTimeout(() => { setThanks(false); setNudge(null); }, 3500); return; }
    setNudge(null); onOpen(moodAsk(m, p.sec));
  };
  // A section line belongs to its screen: it goes when the person moves on.
  useEffect(() => onSection((sec) => { if (nudgeNow.current?.key.startsWith('sec:') && nudgeNow.current.key !== `sec:${sec}`) setNudge(null); }), []);
  // The bubble sits just above the round button, wherever the button is on this screen.
  const fabRef = useRef<HTMLButtonElement>(null);
  const [bottom, setBottom] = useState(150);
  useEffect(() => {
    if (!nudge) return;
    // Inside a full-screen section the round button is covered: then the bubble sits at the bottom, over the section.
    // The bubble itself is left out of the check, and once it has moved over the section it stays there: before
    // (05.12 bug) the bubble over the button counted as «not covered», so it jumped up and down every 0.4 s and
    // could not be tapped.
    let over = false;
    const f = () => {
      if (over) return;
      const b = fabRef.current; const r = b?.getBoundingClientRect();
      if (!b || !r || !r.height) return;
      const hit = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find((e) => !e.closest('.ai-nudge'));
      const covered = !hit || !(b === hit || b.contains(hit));
      if (covered) over = true;
      setBottom(covered ? -1 : Math.round(window.innerHeight - r.top + 10));
    };
    f(); const t = setInterval(f, 400);
    return () => clearInterval(t);
  }, [nudge]);
  // Hide while scrolling down (reading), come back on the first scroll up or at the top.
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const on = () => { const y = window.scrollY; if (y < 80 || y < last - 6) setAway(false); else if (y > last + 6) setAway(true); last = y; };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const [unread, setUn] = useState(getUnread);
  useEffect(() => onUnread(() => setUn(getUnread())), []);
  // In the umrah group chat the round button sits just above the message box.
  useEffect(() => {
    const b = document.body.style;
    const t = setInterval(() => {
      const c = document.body.classList.contains('um-on') ? document.querySelector('.um-app .cc-compose') : null;
      const v = c ? `${Math.round(window.innerHeight - c.getBoundingClientRect().top + 10)}px` : '';
      if (b.getPropertyValue('--um-cc') !== v) { if (v) b.setProperty('--um-cc', v); else b.removeProperty('--um-cc'); }
    }, 300);
    return () => { clearInterval(t); b.removeProperty('--um-cc'); };
  }, []);
  if (s.aiFab === false) return null;
  const name = aiName(s);
  const close = (quiet: boolean) => { if (nudge?.seek) { setNudge(null); quietDay(); return; } if (nudge?.step || nudge?.task) { stepAns('x'); return; } setNudge(null); if (quiet) quietToday(); };
  return (
    <>
      {nudge && (
        <div className={`ai-nudge${bottom < 0 ? ' over' : ''}`} role="dialog" aria-label={name} style={bottom < 0 ? undefined : { bottom }}>
          <div className="ai-nudge-who"><AiFace s={s} size={28} /><b>{name}</b><small>{_t("сейчас")}</small></div>
          <button type="button" className="ai-nudge-x" onClick={() => close(true)} aria-label={_t("Закрыть")}>✕</button>
          {typing ? <span className="ai-typing"><i /><i /><i /></span> : nudge.pulse ? (thanks ? <p>{s.me === 'f' ? _t("Альхамдулиллях, очень рада! Если что-то появится, просто напиши мне.") : _t("Альхамдулиллях, очень рад! Если что-то появится, просто напиши мне.")}</p> : <>
            <p>{nudge.text}</p>
            <div className="ai-pulse">
              <button type="button" onClick={() => answerPulse('good')}>😊 {_t("Всё нравится")}</button>
              <button type="button" onClick={() => answerPulse('small')}>🙂 {_t("Есть мелочи")}</button>
              <button type="button" onClick={() => answerPulse('bug')}>😕 {_t("Что-то не работает")}</button>
              <button type="button" onClick={() => answerPulse('idea')}>💡 {_t("Есть идея")}</button>
            </div>
            <button type="button" className="ai-pulse-never" onClick={() => { setAsking(false); setNudge(null); }}>{_t("Не спрашивай меня больше")}</button>
          </>) : nudge.done ? <p role="status">{nudge.text}</p> : nudge.seek ? <>
            <p>{nudge.text}</p>
            <div className="ai-nudge-bt seek">
              <button type="button" onClick={() => void seekAns('go')}>{nudge.yes}</button>
              {nudge.seek.how === 'remind' && <button type="button" onClick={() => void seekAns('later')}>{_t("Не сейчас")}</button>}
              <button type="button" onClick={() => void seekAns('found')}>{s.me === 'f' ? _t("Уже нашла") : _t("Уже нашёл")}</button>
              {nudge.seek.how === 'end' && <button type="button" onClick={() => void seekAns('no')}>{_t("Убрать")}</button>}
            </div>
            {nudge.seek.how === 'remind' && <button type="button" className="ai-pulse-never" onClick={() => void seekAns('no')}>{_t("Мне это не нужно")}</button>}
          </> : nudge.step || nudge.task ? <>
            <p>{nudge.text}</p>
            <div className={`ai-nudge-bt${nudge.nick ? ' three' : ''}`}>
              {nudge.nick
                ? <><button type="button" disabled={taking} onClick={() => void takeNow(nudge.nick!)}>{taking ? _t("Сохраняю…") : nudge.yes}</button><button type="button" onClick={() => stepAns('go')}>{_t("Придумать свой")}</button></>
                : <button type="button" onClick={() => stepAns('go')}>{nudge.yes}</button>}
              {nudge.step && <button type="button" onClick={() => stepAns('later')}>{_t("Не сейчас")}</button>}
            </div>
            {nudge.step && <button type="button" className="ai-pulse-never" onClick={() => stepAns('no')}>{_t("Мне это не нужно")}</button>}
          </> : <>
            <p>{nudge.text}</p>
            <div className="ai-nudge-bt">
              <button type="button" onClick={() => { setNudge(null); if (nudge.act) nudge.act(); else onOpen(nudge.ask || undefined); }}>{nudge.yes}</button>
              <button type="button" onClick={() => close(false)}>{nudge.key.startsWith('sec:') ? _t("Не сейчас") : _t("Позже")}</button>
            </div>
          </>}
        </div>
      )}
      {install && <InstallSheet onClose={() => setInstall(false)} />}
      <button ref={fabRef} type="button" className={`ai-fab${away && !nudge && !unread ? ' away' : ''}`} onClick={() => { setNudge(null); if (greet) seenGreet(); onOpen(); }} aria-label={_t("Открыть помощника: {0}", name)}>
        <AiFace s={s} size={50} live />
        {unread > 0 ? <i className="ai-unread">{unread > 9 ? '9+' : unread}</i> : nudge && <i className="ai-unread">1</i>}
      </button>
    </>
  );
}

/** Профиль → Помощник: «Иногда спрашивать, всё ли получается» (src/feedback.ts). */
function AskingSwitch() {
  const [on, setOn] = useState(askingOn);
  return (
    <>
      <h4 className="ai-h">{_t("Обратная связь")}</h4>
      <label className="ai-switch">
        <span><b>{_t("Иногда спрашивать, всё ли получается")}</b><small>{_t("Редко: на 3-й и 7-й день, когда осваиваешь новый сервис, потом раз в месяц. Не во время намаза, умры и чтения. Если что-то не работает или есть идея, просто напиши помощнику: он передаст команде.")}</small></span>
        <input type="checkbox" checked={on} onChange={(e) => { setAsking(e.target.checked); setOn(e.target.checked); }} />
      </label>
    </>
  );
}

/** Owner only: instructions (how to answer) and knowledge (what to know). Saved in Supabase, used from the next question. */
function AssistantTrain() {
  const [cfg, setCfg] = useState<AiConfig | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getAiConfig().then((c) => setCfg(c ?? { instructions: '', knowledge: '' }))
      .catch(() => { setCfg({ instructions: '', knowledge: '' }); setMsg(_t("Не получилось загрузить. Проверь, что assistant.sql запущен в Supabase.")); });
  }, []);
  if (!cfg) return <p className="tiny">{_t("Загружаю…")}</p>;
  const save = async () => {
    setBusy(true); setMsg('');
    try { const c = await setAiConfig(cfg); setCfg(c); setMsg(_t("Сохранено. Помощник учитывает это со следующего вопроса.")); }
    catch (e) { setMsg(_t("Не сохранилось: {0}", e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  };
  return (
    <div className="ai-train">
      <h4>{_t("Обучение помощника")}</h4>
      <p className="tiny">{_t("Видно только тебе как владельцу. Пиши обычными словами. Основные правила (не фетва, не выдумывать хадисы, бережно с людьми) работают всегда.")}</p>
      <label className="field">
        <span>{_t("Инструкции: как отвечать")}</span>
        <textarea rows={8} value={cfg.instructions} onChange={(e) => setCfg({ ...cfg, instructions: e.target.value })}
          placeholder={_t("Например: отвечай коротко, 3–5 предложений. Всегда предлагай один маленький шаг. Говори на «ты».")} />
      </label>
      <label className="field">
        <span>{_t("Знания: что он должен знать")}</span>
        <textarea rows={10} value={cfg.knowledge} onChange={(e) => setCfg({ ...cfg, knowledge: e.target.value })}
          placeholder={_t("Например: тарифы приложения, ответы на частые вопросы, проверенные тексты имама.")} />
      </label>
      <button type="button" className="ghost-btn" disabled={busy} onClick={save}>{busy ? _t("Сохраняю…") : _t("Сохранить")}</button>
      {cfg.updated_at && <p className="tiny">{_t("Последнее изменение: {0}", new Date(cfg.updated_at).toLocaleString())}</p>}
      {msg && <p className="tiny ai-note">{msg}</p>}
    </div>
  );
}

/** Profile → Мои напоминания: what the assistant (asked «напомни…») set; each one is a push at its minute. */
export function PingsPage({ state, update, onAsk, onRemind }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; onAsk: () => void; onRemind: () => void }) {
  const now = Date.now();
  const pings = [...(state.pings ?? [])].sort((a, b) => a.at - b.at);
  const soon = pings.filter((p) => p.at > now - 15 * 60000);
  const past = pings.filter((p) => p.at <= now - 15 * 60000).slice(-5).reverse();
  const dropPing = (id: string) => update((s) => ({ ...s, pings: (s.pings ?? []).filter((y) => y.id !== id) }));
  // Plans with ⏰ ring too; «Отменить» here turns off the ring, the plan stays.
  const rings = planRings(state).map((r) => ({ id: r.id, text: r.text, at: r.at, prayer: r.prayer, made: 0, plan: r.plan }));
  const all = [...soon.map((p) => ({ ...p, plan: '' })), ...rings].sort((a, b) => a.at - b.at);
  return (
    <>
      <button type="button" className="rmd-to" onClick={onRemind}><span><b>{_t("Куда и как часто напоминать")}</b><small>{_t("намаз, привычки, польза в пятницу, выбор частоты")}</small></span><em aria-hidden="true">›</em></button>
      {all.length === 0 ? <p className="tiny">{_t("Скажи помощнику «напомни…», например «напомни в пятницу после Джумы позвонить брату».")}</p> : (
        <div className="ai-ideas">
          {all.map((p) => (
            <div key={p.id} className="ai-idea ai-ping">
              <small>{p.plan ? '🗓' : '⏰'} {pingWhen(p)}{p.plan ? ` · ${_t("из Планов")}` : ''}</small>
              <p>{p.text}</p>
              <button type="button" className="link-btn" onClick={() => (p.plan ? update((s) => editPlan(s, p.plan, { remind: undefined })) : dropPing(p.id))}>{p.plan ? _t("Не напоминать") : _t("Отменить")}</button>
            </div>
          ))}
        </div>
      )}
      {all.length > 0 && !state.settings.reminders?.on && <p className="tiny ai-err-t">{_t("Уведомления на этом телефоне выключены, поэтому напоминание придёт только сюда. Включи их в Профиль → Напоминания.")}</p>}
      {past.length > 0 && (
        <div className="ai-ideas ai-pings-past">
          {past.map((p) => (
            <div key={p.id} className="ai-idea">
              <small>✓ {pingWhen(p)}</small>
              <p>{p.text}</p>
              <button type="button" className="link-btn" onClick={() => dropPing(p.id)}>{_t("Убрать")}</button>
            </div>
          ))}
        </div>
      )}
      <div className="ai-photo-acts">
        <button type="button" className="ghost-btn" onClick={onAsk}>{_t("Сказать помощнику")}</button>
      </div>
    </>
  );
}

/** Profile → Мои идеи: what the person or the assistant wrote down. */
export function IdeasPage({ state, update, onAsk }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; onAsk: () => void }) {
  const [t, setT] = useState('');
  const list = [...(state.ideas ?? [])].reverse();
  const add = () => { const v = t.trim(); if (!v) return; update((s) => ({ ...s, ideas: [...(s.ideas ?? []), { id: Math.random().toString(36).slice(2, 10), at: Date.now(), text: v.slice(0, 1000) }] })); setT(''); };
  return (
    <>
      <p className="tiny">{_t("Сюда попадает всё, что ты попросишь помощника записать. Можно добавить и самому.")}</p>
      <textarea className="ai-name ai-idea-in" rows={3} value={t} onChange={(e) => setT(e.target.value)} placeholder={_t("Идея, мысль, что не забыть…")} />
      <div className="ai-photo-acts">
        <button type="button" className="ghost-btn" disabled={!t.trim()} onClick={add}>{_t("Записать")}</button>
        <button type="button" className="link-btn" onClick={onAsk}>{_t("Сказать помощнику")}</button>
      </div>
      {list.length === 0 ? <p className="tiny">{_t("Пока пусто.")}</p> : (
        <div className="ai-ideas">
          {list.map((x) => (
            <div key={x.id} className="ai-idea">
              <small>{new Date(x.at).toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
              <p>{x.text}</p>
              <button type="button" className="link-btn" onClick={() => { if (confirm(_t("Удалить эту запись?"))) update((s) => ({ ...s, ideas: (s.ideas ?? []).filter((y) => y.id !== x.id) })); }}>{_t("Удалить")}</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** Профиль → Помощник → «Память»: what the assistant remembers about the person; they can read, fix or erase it. */
function AiMemoryBox({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  const [mem, setMem] = useState(getMemory);
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => onMemory(() => setMem(getMemory())), []);
  const lines = mem.text.split('\n').filter((l) => l.trim());
  return (
    <>
      <h4 className="ai-h">{_t("Память")}</h4>
      <label className="ai-switch">
        <span><b>{_t("Помнить меня между разговорами")}</b><small>{_t("Из старых сообщений помощник записывает главное: цели, трудности, что читаешь, как тебе удобнее")}</small></span>
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      </label>
      {draft !== null ? (
        <div className="ai-mem">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={8} maxLength={3000} aria-label={_t("Память помощника")} />
          <div className="ai-mem-acts">
            <button type="button" className="ghost-btn" onClick={() => { setMemory({ ...getMemory(), text: draft.trim() }); setDraft(null); }}>{_t("Сохранить")}</button>
            <button type="button" className="link-btn" onClick={() => setDraft(null)}>{_t("Отмена")}</button>
          </div>
        </div>
      ) : lines.length ? (
        <div className="ai-mem">
          <ul>{lines.map((l, i) => <li key={i}>{l.replace(/^[-•]\s*/, '')}</li>)}</ul>
          <div className="ai-mem-acts">
            <button type="button" className="link-btn" onClick={() => setDraft(mem.text)}>{_t("Исправить")}</button>
            <button type="button" className="link-btn" onClick={() => setMemory({ text: '', upto: getMemory().upto })}>{_t("Стереть память")}</button>
          </div>
        </div>
      ) : (
        <p className="tiny">{on ? _t("Пока пусто. Помощник начнёт записывать, когда разговор станет длинным или когда ты нажмёшь «Очистить» в чате.") : _t("Память выключена: помощник помнит только текущий разговор.")}</p>
      )}
      <p className="tiny">{_t("Память видишь только ты. Если ты вошёл в аккаунт, она одинакова на всех твоих устройствах, и она уходит к помощнику вместе с вопросом.")}</p>
    </>
  );
}

/** The chat shows **bold** as bold and «- » list lines as «• »; other Markdown marks (#, __) are dropped. */
function rich(t: string) {
  const clean = t.replace(/^#{1,6}\s+/gm, '').replace(/__(.+?)__/g, '$1').replace(/^(\s*)[*-]\s+/gm, '$1• ');
  return clean.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part.replace(/\*\*/g, '')));
}
