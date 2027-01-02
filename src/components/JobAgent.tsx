// «Помощник ищет работу»: Юсуф (for sisters Марьям) in the chat «Работа» (mockup approved 01.01.2027, /mnt/project-files/jobs/agent/).
// Here: switching on and «О тебе» (inside «Работа»), the letter, the answer, the whole correspondence, «Мои отклики» (over the chat).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppState } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { SRC, type Job } from '../jobsRules';
import { failText, help, mailLinks, mailOf, readJobs, saveJobs, subjectOf, type Fail, type JobsMine } from '../jobs';
import { JA_DAY, addrOf, agentReady, closing, draftAnswer, dropAgent, markApp, markSent, pasteAnswer, readMail, sendAnswer, setAgent, setDone, useAgent, useInbox, type Ja, type JaApp, type JaMail } from '../jobAgent';
import { keepLetter, letterFor, useNear } from '../jobsRound';
import { NearPage } from './JobRound';
import { loadJobChat, openJobChat, openJobs, type JobsGo } from '../jobsChat';
import { setJobChat } from '../jobsChatSet';
import { isIOS } from '../push';
import { nickGate } from '../nickPick';
import { copyText } from '../sentMark';
import { signInUrl, authMe } from '../auth';
import { openSignIn } from '../emailAsk';
import { shrink } from '../foodphoto';
import { useLayer } from '../layer';
import { track } from '../usage';
import { Chips, Li, Oops, Say2 } from './JobBits';
import { langName, nameOf, placeOf } from './JobCard';
import { FreeNow } from './FreeNow';

export const helper = (she: boolean) => (she ? _t("Марьям") : _t("Юсуф"));
export const seeks = (she: boolean) => (she ? _t("Марьям ищет работу за тебя") : _t("Юсуф ищет работу за тебя"));
export const HelperFace = ({ she, size }: { she: boolean; size: number }) => <img className="ja-face" src={`/ai-${she ? 'maryam' : 'yusuf'}.svg`} width={size} height={size} alt="" />;
const loc = LANG === 'en' ? 'en-GB' : 'ru-RU';
const jobLine = (j: Job) => [nameOf(j)[0], j.c || placeOf(j)].filter(Boolean).join(', ');
const clock = (at: string | number, zone?: string) => new Date(at).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', ...(zone ? { timeZone: zone } : {}) });
const dayOf = (at: string | number, zone?: string) => { const s = new Date(at).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', ...(zone ? { timeZone: zone } : {}) }); return s[0].toUpperCase() + s.slice(1); };
/** The interview: its day and hour there, and what o'clock it is here when that differs. */
export function TalkTime({ at, zone }: { at: string; zone?: string }) {
  let z = zone; try { clock(at, z); } catch { z = undefined; }
  const same = !z || (clock(at, z) === clock(at) && dayOf(at, z) === dayOf(at));
  return <><b>{dayOf(at, z)}, {clock(at, z)}</b>{!same && <strong>{dayOf(at, z) === dayOf(at) ? _tj("{0} там, у тебя это {1}", clock(at, z), clock(at)) : _tj("{0} там, у тебя это {1}, {2}", clock(at, z), dayOf(at).toLowerCase(), clock(at))}</strong>}</>;
}

// ───── inside «Работа»: the card, switching on, «О тебе» ─────
/** In «Подборка»: nobody sees it where the server has no helper yet. */
export function AgentCard({ she, state, m, open }: { she: boolean; state?: AppState; m: JobsMine; open: () => void }) {
  const [ready, setReady] = useState(false), ja = useAgent();
  useEffect(() => { void agentReady().then(setReady); }, []);
  if (!ready || !m.a?.cats.length) return null;
  const inner = <><HelperFace she={she} size={46} /><span><b>{seeks(she)}</b><small>{ja ? _t("Открыть чат «Работа»") : _t("Выбирает вакансии, пишет письма, пересказывает ответы")}</small></span><em aria-hidden="true">›</em></>;
  return state ? <button type="button" className="ja-card" onClick={() => (ja ? openJobChat() : open())}>{inner}</button> : <a className="ja-card" href="/app/?go=jobs">{inner}</a>;
}

export function AgentView({ she, m, up, picks, toCv }: { she: boolean; m: JobsMine; up: (p: Partial<JobsMine>) => void; picks: Job[]; toCv: () => void }) {
  const ja = useAgent(), inbox = useInbox();
  const [step, setStep] = useState<'intro' | 'me'>(() => (ja || m.tel !== undefined ? 'me' : 'intro'));
  const [yes, setYes] = useState(Boolean(ja)), [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  const name = (m.name ?? '').trim();
  const save = async () => {
    setBusy(true); setErr(false);
    // the chat first: the helper lives in it
    const chat = m.chat || (await setJobChat(true, { ...m, morning: true }, picks)), e = chat ? await setAgent(name) : 'net';
    setBusy(false);
    if (e) { setErr(true); return; }
    track('jobs', 'agent-on'); up({ morning: true, chat: true }); await loadJobChat(); openJobChat();
  };
  if (step === 'intro') {
    return (
      <>
        <div className="ja-hi"><HelperFace she={she} size={66} /><h1 className="tb-h1">{seeks(she)}</h1></div>
        <ul className="tb-card ja-can">{[_t("Каждое утро выбирает вакансии под тебя"), _t("Пишет работодателю на его языке"), _t("Пересказывает ответ на твоём языке"), _t("Помогает ответить и готовит к разговору")].map((x) => <li key={x}>{x}</li>)}</ul>
        <div className="jb-ver"><b>{_t("Без твоего «да» не уйдёт ни одно письмо")}</b><p>{_t("Ты видишь перевод каждого письма до отправки.")}</p></div>
        <FreeNow />
        {authMe() ? <button type="button" className="tb-gold" onClick={() => setStep('me')}>{she ? _t("Включить Марьям") : _t("Включить Юсуфа")}</button>
          : <><a className="tb-gold" href={signInUrl} onClick={openSignIn}>{_t("Войти и включить")}</a><p className="tb-tiny">{_t("Вход нужен, чтобы письма и ответы видел только ты.")}</p></>}
      </>
    );
  }
  return (
    <>
      <h1 className="tb-h1">{_t("О тебе")}</h1>
      <div className="tb-card ja-me">
        <label className="jb-name">{_t("Имя и фамилия латиницей")}<input type="text" autoComplete="name" maxLength={60} placeholder="Timur Karimov" value={m.name ?? ''} onChange={(e) => up({ name: e.target.value })} /></label>
        <label className="jb-name">{_t("Телефон")}<input type="tel" autoComplete="tel" maxLength={30} placeholder="+420 …" value={m.tel ?? ''} onChange={(e) => up({ tel: e.target.value })} /></label>
        <p className="tb-tiny">{_t("Работодатели часто звонят, поэтому телефон будет в письме. Можно не писать.")}</p>
      </div>
      <div className="tb-lbl">{_t("Твой опыт")}</div>
      <Say2 rows={5} v={m.me} set={(me) => up({ me })} ph={_t("Например: сварщик, 6 лет, полуавтомат, читаю чертежи. Можно сказать голосом")} label={_t("Твой опыт")} />
      <button type="button" className="tb-wh" onClick={toCv}>{m.cv ? _t("Резюме готово, посмотреть") : _t("Добавить резюме")}</button>
      <div className="jb-ask ja-addr"><Li k="doc" s={22} /><span><b>{_t("Твой адрес для ответов")}</b>{ja && <small>{addrOf(ja)}</small>}
        <small>{inbox ? _t("Письма уходят с твоей почты, а ответить просим на этот адрес. Твою личную почту мы не читаем.") : _t("Письма уходят с твоей почты, и ответ пока придёт туда же. Вставишь его в чат, и помощник перескажет. Твою личную почту мы не читаем.")}</small></span></div>
      <label className="tb-card jb-morn ja-yes"><div><b>{_t("Писать от моего имени")}</b><small>{_t("Только после моего «да» на каждое письмо")}</small></div><input type="checkbox" className="ja-ck" checked={yes} onChange={() => setYes(!yes)} /></label>
      <button type="button" className="tb-gold" disabled={busy || !yes || name.length < 2 || m.me.trim().length < 15} onClick={() => { if (nickGate('job', '', () => void save())) void save(); }}>{busy ? _t("Сохраняю…") : _t("Готово")}</button>
      {err && <p className="jb-note" role="alert">{failText('net')}</p>}
      <p className="tb-tiny">{_t("Опыт, телефон и резюме хранятся на этом телефоне. На сервере будут имя, адрес, отклики и ответы работодателей: их видишь только ты и можешь удалить в любой день.")} <a href="/privacy" target="_blank" rel="noopener">{_t("Подробнее")}</a></p>
    </>
  );
}

// ───── over the chat ─────
export type AV = { v: 'letter'; j: Job; remind?: boolean; msg?: number; /** the companies of one morning, one after another */ l?: Job[] } | { v: 'reply'; mail: number; want: string; msg: number } | { v: 'mail'; mail: number } | { v: 'apps' } | { v: 'paste' } | { v: 'near' };

function Page({ title, back, children }: { title: string; back: () => void; children: ReactNode }) {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return <div className="page tb jb ja"><div className="jb-top ja-top"><button type="button" className="jb-x1" aria-label={_t("Назад")} onClick={back}><Li k="back" s={22} /></button><h2>{title}</h2></div>{children}</div>;
}
export function AgentOver({ x, ja, she, close, go, run }: { x: AV; ja: Ja; she: boolean; close: () => void; go: (v: AV) => void; /** the switch of the morning */ run: { on: boolean; flip: () => void; busy: boolean } }) {
  useLayer(true, close);
  const k = x.v === 'letter' ? x.j.id : x.v === 'reply' || x.v === 'mail' ? x.mail : x.v;
  if (x.v === 'letter') return <Letter key={k} j={x.j} remind={x.remind} msg={x.msg} l={x.l} ja={ja} she={she} close={close} next={(j) => go({ ...x, j })} />;
  if (x.v === 'reply') return <Reply key={k} x={x} ja={ja} she={she} close={close} />;
  if (x.v === 'mail') return <Thread key={k} id={x.mail} ja={ja} close={close} />;
  if (x.v === 'paste') return <Paste close={close} />;
  if (x.v === 'near') return <Page title={_t("Поиск каждый день")} back={close}><NearPage ja={ja} she={she} close={close} form={() => { close(); setTimeout(() => openJobs({ v: 'form' }), 90); }} /></Page>;
  return <AgentApps ja={ja} she={she} close={close} go={go} run={run} />;
}

/** «По-русски» and the original side by side; only the original when it is the person's own language. */
function Two({ gloss, text, l }: { gloss: string; text: string; l: string }) {
  const [orig, setOrig] = useState(false), one = !gloss.trim();
  return (
    <>
      {!one && <div className="jb-seg" role="tablist" aria-label={_t("Язык письма")}>{([[false, LANG === 'en' ? 'In English' : _t("По-русски")], [true, l ? _tj("Оригинал, {0}", LANG === 'en' ? langName(l) : langName(l).toLowerCase()) : _t("Оригинал")]] as [boolean, string][]).map(([v, t]) => <button key={t} type="button" role="tab" aria-selected={orig === v} onClick={() => setOrig(v)}>{t}</button>)}</div>}
      <div className="tb-card jb-letter" lang={one || orig ? l || undefined : LANG}>{one || orig ? text : gloss}</div>
    </>
  );
}
/** «Исправить» in ordinary words. */
function Fix({ busy, fix }: { busy: boolean; fix: (s: string) => void }) {
  const [v, setV] = useState('');
  return <div className="ja-fix"><Say2 rows={1} v={v} set={setV} ph={_t("Исправить: «добавь, что готов к ночным сменам»")} label={_t("Что исправить")} />{v.trim().length > 2 && <button type="button" className="tb-wh" disabled={busy} onClick={() => { fix(v.trim()); setV(''); }}>{_t("Исправить")}</button>}</div>;
}
const Asked = ({ t, yes, no, busy, she }: { t: string; yes: () => void; no: () => void; busy: boolean; she: boolean }) => <div className="jb-note jb-sure" role="status"><p>{t}</p><div className="jb-qr"><button type="button" disabled={busy} onClick={yes}>{she ? _t("Да, отправила") : _t("Да, отправил")}</button><button type="button" onClick={no}>{_t("Ещё нет")}</button></div></div>;

function Letter({ j, remind, msg, l, ja, she, close, next }: { j: Job; remind?: boolean; msg?: number; l?: Job[]; ja: Ja; she: boolean; close: () => void; next: (j: Job) => void }) {
  const [m] = useState(readJobs), inbox = useInbox();
  const nr = l ? l.findIndex((x) => x.id === j.id) : -1, then = l?.slice(nr + 1).find((x) => !ja.apps.some((y) => y.jid === x.id));
  const old = remind ? undefined : m.letters.find((x) => x.full && x.t === j.t && x.c === j.c);
  const [out, setOut] = useState<{ letter: string; gloss: string } | Fail | null>(old ? { letter: old.text, gloss: old.gl ?? '' } : null);
  const [busy, setBusy] = useState(false), [to, setTo] = useState<{ mail: string } | Fail | null>(j.ml ? null : { mail: j.to ?? '' }), [again, setAgain] = useState(0);
  const [opened, setOpened] = useState(false), [err, setErr] = useState(''), [copied, setCopied] = useState<boolean | null>(null);
  const ok = out && typeof out === 'object' ? out : null;
  const make = async (fix = '') => {
    setBusy(true); track('jobs', remind ? 'agent-remind' : fix ? 'agent-fix' : 'agent-letter');
    const r = !remind && !fix ? await letterFor(j, ja.name) : await help('letter', { ad: { id: j.id, t: j.t, c: j.c, x: j.x, l: j.l }, me: [m.me, m.cv, `My name: ${ja.name}`].filter(Boolean).join('\n'), langs: m.a?.langs, mood: remind ? 'remind' : '', full: true, fix, prev: fix && ok ? ok.letter : undefined });
    setBusy(false);
    if (typeof r !== 'object') { if (ok) setErr(failText(r)); else setOut(r); return; }
    setErr(''); setOut(r); setOpened(false);
    if (!remind) keepLetter(j, r);
  };
  useEffect(() => { if (!old) void make(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ok && then && ja.today + 1 < JA_DAY) void letterFor(then, ja.name); }, [Boolean(ok), then?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!j.ml) return undefined; let off = false; void mailOf(j.ml).then((x) => { if (!off) setTo(x); }); return () => { off = true; }; }, [j.ml, again]);
  const known = ja.apps.some((x) => x.jid === j.id), full = !known && ja.today >= JA_DAY, mail = to && typeof to === 'object' ? to.mail : '';
  const end = { name: ja.name, tel: (m.tel ?? '').trim(), addr: inbox ? addrOf(ja) : undefined };
  const text = ok ? closing(ok.letter, { ...end, l: j.l }) : '', gloss = ok?.gloss.trim() ? closing(ok.gloss, { ...end, l: LANG }) : '';
  const url = j.u.replace(/^https:\/\/mpsv\.gov\.cz\/(?:ru\/|en\/)?/, 'https://up.gov.cz/');
  const k = mail && ok ? mailLinks(mail, subjectOf(j.l, j.t, j.g, remind), text, navigator.userAgent, isIOS()) : null;
  const yes = async () => {
    setBusy(true); const e = known ? '' : await markSent(j, mail ? 'mail' : 'site'); setBusy(false);
    if (e) { setErr(e === 'limit' ? _tj("Сегодня уже {0} откликов. Завтра можно снова.", JA_DAY) : failText('net')); return; }
    if (msg && !l) setDone(msg);
    if (then) next(then); else close();
  };
  const skip = () => { const y = readJobs(); saveJobs({ ...y, gone: [j.id, ...y.gone].slice(0, 300) }); track('jobs', 'round-skip'); if (then) next(then); else close(); };
  const open = () => { setOpened(true); if (k?.long) void copyText(text); };
  return (
    <Page title={remind ? _t("Напомнить о себе") : l && l.length > 1 ? _tj("Письмо {0} из {1}", nr + 1, l.length) : _t("Письмо")} back={close}>
      <div className="tb-card jb-to"><p><span>{_t("Вакансия")}</span><b>{jobLine(j)}</b></p><p><span>{_t("Кому")}</span><b>{mail || (to === null ? _t("Открываю адрес…") : typeof to === 'string' ? _t("Адрес не открылся") : SRC[j.s].n)}</b></p>{j.s === 'site' && <a href={j.u} target="_blank" rel="noopener nofollow">{_t("Открыть вакансию на их сайте ↗")}</a>}</div>
      {!ok && typeof out !== 'string' && <p className="jb-wait" role="status">{_tj("{0} пишет письмо…", helper(she))}</p>}
      {typeof out === 'string' && <><Oops f={out} />{out !== 'signin' && <button type="button" className="tb-wh" disabled={busy} onClick={() => void make()}>{_t("Попробовать ещё раз")}</button>}</>}
      {typeof to === 'string' && <><Oops f={to} /><button type="button" className="tb-wh" onClick={() => { setTo(null); setAgain(again + 1); }}>{_t("Попробовать ещё раз")}</button></>}
      {ok && (
        <>
          <Two gloss={gloss} text={text} l={j.l} />
          <Fix busy={busy} fix={(s) => void make(s)} />
          {busy && <p className="tb-tiny" role="status">{_t("Пишу…")}</p>}
          {err && <p className="jb-note" role="alert">{err}</p>}
          {opened && <Asked t={mail ? _t("Письмо открылось в твоей почте. Оно ушло?") : _t("Отклик на сайте отправлен?")} yes={() => void yes()} no={() => setOpened(false)} busy={busy} she={she} />}
          {full ? <p className="jb-note">{_tj("Сегодня уже {0} откликов. Завтра можно снова.", JA_DAY)}</p> : busy ? null : k ? (
            <>
              <a className="tb-gold" href={k.gmail} {...(k.gmail.startsWith('https:') ? { target: '_blank', rel: 'noopener' } : {})} onClick={open}>{_t("Да, отправить")}</a>
              <a className="tb-wh" href={k.other} onClick={open}>{_t("Открыть в другой почте")}</a>
              {k.long && <p className="jb-note">{_t("Письмо длинное и само в почту не поместится. Мы скопируем текст: вставь его в открывшееся письмо.")}</p>}
              <p className="tb-tiny">{_t("Откроется Gmail с готовым письмом, останется нажать «Отправить» там.")} {inbox ? _t("Ответ попросим прислать на твой адрес у помощника.") : _t("Ответ придёт на твою почту. Вставь его в чат, и помощник перескажет.")}</p>
            </>
          ) : to && typeof to === 'object' && (
            <>
              <div className="jb-ver ask"><b>{_t("Здесь почты нет")}</b><p>{_t("Отклик принимают только на их сайте. Письмо готово, вставь его там.")}</p></div>
              <a className="tb-gold" href={url} target="_blank" rel="noopener" onClick={() => { setOpened(true); void copyText(text).then((y) => setCopied(Boolean(y))); }}>{_t("Скопировать и открыть сайт ↗")}</a>
              {copied === false && <p className="jb-note" role="alert">{_t("Скопировать не получилось. Открой «Оригинал» и скопируй текст оттуда.")}</p>}
            </>
          )}
          {l && !busy && <button type="button" className="tb-wh" onClick={skip}>{_t("Пропустить эту компанию")}</button>}
          {!remind && <p className="tb-tiny">{_tj("Сегодня отправлено {0} из {1}.", ja.today, JA_DAY)}</p>}
        </>
      )}
    </Page>
  );
}

function Reply({ x, ja, she, close }: { x: { mail: number; want: string; msg: number }; ja: Ja; she: boolean; close: () => void }) {
  const inbox = useInbox(), [m] = useState(readJobs);
  const [l, setL] = useState<JaMail[] | null | undefined>(undefined), [want, setWant] = useState(x.want), [own, setOwn] = useState('');
  const [out, setOut] = useState<{ letter: string; gloss: string } | Fail | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [opened, setOpened] = useState(false), [self, setSelf] = useState(false);
  const [files, setFiles] = useState<{ name: string; data: string }[]>([]), inp = useRef<HTMLInputElement>(null);
  const ok = out && typeof out === 'object' ? out : null, it = l?.find((y) => y.id === x.mail);
  const make = async (w: string, prev = '', n = files.length) => {
    setBusy(true); setErr('');
    const r = await draftAnswer({ mail: x.mail, want: w, prev, files: n, me: [m.me, m.cv].filter(Boolean).join('\n'), name: ja.name });
    setBusy(false);
    if (typeof r === 'object') { setOut(r); setOpened(false); } else if (ok) setErr(failText(r)); else setOut(r);
  };
  useEffect(() => { void readMail(x.mail).then(setL); if (x.want) void make(x.want); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async (f: File | undefined) => {
    if (!f) return;
    try {
      const pdf = f.type === 'application/pdf', data = pdf ? await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(f); }) : (await shrink(f, 1800)).data;
      if (!data || [...files.map((y) => y.data), data].reduce((n, y) => n + y.length, 0) > 4e6) { setErr(_t("Файлы слишком большие. Вместе можно до 3 МБ.")); return; }
      const z = [...files, { name: `${f.name.replace(/\.\w+$/, '').slice(0, 50) || 'file'}.${pdf ? 'pdf' : 'jpg'}`, data }]; setFiles(z); setErr('');
      if (ok) void make(LANG === 'en' ? 'Say that the document is attached' : 'Скажи, что документ приложен', ok.letter, z.length);
    } catch { setErr(_t("Этот файл не открылся. Подойдёт фото или PDF.")); }
  };
  const byHand = self || !inbox || Boolean(it && (it.info?.fwd || !it.who));
  const fin = () => { setDone(x.msg); close(); };
  const send = async () => {
    setBusy(true); setErr(''); track('jobs', 'agent-reply');
    const e = await sendAnswer(x.mail, ok!.letter, files); setBusy(false);
    if (e === 'own') setSelf(true); else if (e) setErr(failText(e)); else fin();
  };
  return (
    <Page title={_t("Ответ работодателю")} back={close}>
      {l === null && <p className="jb-note" role="alert">{failText('net')}</p>}
      {!want && <><Say2 rows={3} v={own} set={setOwn} ph={_t("Скажи своими словами, что ответить")} label={_t("Что ответить")} /><button type="button" className="tb-gold" disabled={own.trim().length < 3} onClick={() => { setWant(own.trim()); void make(own.trim()); }}>{_t("Написать ответ")}</button></>}
      {want && !ok && typeof out !== 'string' && <p className="jb-wait" role="status">{_tj("{0} пишет письмо…", helper(she))}</p>}
      {typeof out === 'string' && <><Oops f={out} />{out !== 'signin' && <button type="button" className="tb-wh" disabled={busy} onClick={() => void make(want)}>{_t("Попробовать ещё раз")}</button>}</>}
      {ok && it && (
        <>
          <p className="jb-under">{_t("Вот что отвечу:")}</p>
          <Two gloss={ok.gloss} text={ok.letter} l="" />
          <Fix busy={busy} fix={(s) => void make(s, ok.letter)} />
          {busy && <p className="tb-tiny" role="status">{_t("Минуту…")}</p>}
          {files.length > 0 && <div className="ja-files">{files.map((f, i) => <p key={f.name + String(i)}><span>{f.name}</span><button type="button" className="link-btn" disabled={busy} aria-label={_tj("Убрать: {0}", f.name)} onClick={() => { const z = files.filter((_, n) => n !== i); setFiles(z); if (!z.length) void make(want, '', 0); }}>{_t("Убрать")}</button></p>)}</div>}
          {err && <p className="jb-note" role="alert">{err}</p>}
          {byHand ? (
            <>
              <p className="jb-note">{_t("Этот ответ пришёл на твою почту, поэтому ответить нужно оттуда: скопируй текст и нажми «Ответить» в том письме.")}{it.info?.needs?.length > 0 && <> {_t("Документ прикрепи там же.")}</>}</p>
              {opened && <Asked t={_t("Ответ отправлен?")} yes={fin} no={() => setOpened(false)} busy={busy} she={she} />}
              <button type="button" className="tb-gold" disabled={busy} onClick={() => { void copyText(ok.letter).then((y) => { if (y) setOpened(true); else setErr(_t("Скопировать не получилось. Открой «Оригинал» и скопируй текст оттуда.")); }); }}>{opened ? _t("Скопировано ✓") : _t("Скопировать ответ")}</button>
            </>
          ) : (
            <>
              {files.length < 3 && <button type="button" className="tb-wh" disabled={busy} onClick={() => inp.current?.click()}>{_t("Приложить фото или PDF")}</button>}
              <input ref={inp} type="file" accept="image/*,application/pdf" hidden aria-label={_t("Приложить фото или PDF")} onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ''; }} />
              <button type="button" className="tb-gold" disabled={busy} onClick={() => void send()}>{_t("Да, отправить")}</button>
              <p className="tb-tiny">{_tj("Уйдёт с твоего адреса {0} на {1}.", addrOf(ja), it.who)}</p>
            </>
          )}
        </>
      )}
    </Page>
  );
}

function Thread({ id, ja, close }: { id: number; ja: Ja; close: () => void }) {
  const [l, setL] = useState<JaMail[] | null | undefined>(undefined);
  useEffect(() => { void readMail(id).then(setL); }, [id]);
  return (
    <Page title={_t("Переписка")} back={close}>
      {l === undefined && <p className="jb-wait" role="status">{_t("Открываю…")}</p>}
      {l === null && <p className="jb-note" role="alert">{failText('net')}</p>}
      {l?.map((x) => <div key={x.id} className={`tb-card ja-mail ${x.dir}`}><p className="tb-tiny">{x.dir === 'in' ? x.who || _t("Работодатель") : addrOf(ja)} · {new Date(x.at).toLocaleString(loc, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>{x.subj && <b>{x.subj}</b>}<div className="jb-letter">{x.body}</div>
        {x.files.length > 0 && <p className="tb-tiny">{x.dir === 'in' ? _tj("К письму приложено: {0}. Сами файлы мы не храним, попроси прислать их на твою почту.", x.files.join(', ')) : _tj("Приложено: {0}", x.files.join(', '))}</p>}</div>)}
    </Page>
  );
}

function Paste({ close }: { close: () => void }) {
  const [v, setV] = useState(''), [busy, setBusy] = useState(false), [f, setF] = useState<Fail | ''>('');
  return (
    <Page title={_t("Ответ пришёл на мою почту")} back={close}>
      <p className="jb-under">{_t("Вставь текст письма целиком. Помощник перескажет его в чате и подскажет, что ответить.")}</p>
      <div className="jb-say"><textarea rows={9} maxLength={20000} value={v} placeholder={_t("Вставь сюда письмо работодателя")} aria-label={_t("Письмо работодателя")} onChange={(e) => setV(e.target.value)} /></div>
      <button type="button" className="tb-gold" disabled={busy || v.trim().length < 15} onClick={async () => { setBusy(true); const e = await pasteAnswer(v); setBusy(false); setF(e); if (!e) close(); }}>{busy ? _t("Читаю…") : _t("Пересказать")}</button>
      {f && <Oops f={f} />}
    </Page>
  );
}

const two = (x: number) => String(x).padStart(2, '0');
/** «Мои отклики». In the chat with the switch and deleting; in «Работа» → «Моё» only the list. */
export function AgentList({ ja, open, remind, jump = openJobs }: { ja: Ja; open: (mail: number) => void; remind: (j: Job) => void; jump?: (x: JobsGo) => void }) {
  const [at, setAt] = useState(0), [when, setWhen] = useState(''), [err, setErr] = useState(false);
  const S: Record<JaApp['st'], [string, string]> = { talk: ['', _t("Зовут")], wait: ['wk', _t("Ждём")], no: ['no', _t("Отказ")], yes: ['', _t("Берут")] };
  const set = async (x: JaApp, st: JaApp['st'], talk: number | null = null) => { setErr(false); if (await markApp(x, st, talk)) setErr(true); };
  const sub = (x: JaApp) => (x.st === 'talk' && x.talk ? _tj("Разговор: {0}, {1}", dayOf(x.talk).toLowerCase(), clock(x.talk)) : x.via === 'site' ? _tj("Отклик на сайте: {0}", new Date(x.at).toLocaleDateString(loc, { day: 'numeric', month: 'long' })) : _tj("Отправлено: {0}", new Date(x.at).toLocaleDateString(loc, { day: 'numeric', month: 'long' })));
  const rank = { talk: 0, yes: 1, wait: 2, no: 3 }, l = [...ja.apps].sort((x, y) => rank[x.st] - rank[y.st] || Date.parse(y.at) - Date.parse(x.at));
  return (
    <div className="tb-card ja-apps">
      {!l.length && <p>{_t("Здесь будет всё, что отправлено, и кто ответил.")}</p>}
      {l.map((x) => (
        <div key={x.id}>
          <button type="button" aria-expanded={at === x.id} onClick={() => { setAt(at === x.id ? 0 : x.id); const d = new Date(x.talk ?? Date.now() + 864e5); setWhen(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${x.talk ? `${two(d.getHours())}:${two(d.getMinutes())}` : '10:00'}`); }}><span><b>{jobLine(x.job)}</b><small>{sub(x)}</small></span><i className={`jb-gd ${S[x.st][0]}`}>{S[x.st][1]}</i></button>
          {at === x.id && (
            <div className="ja-app">
              <Chips label={_t("Что ответили")} l={[['wait', _t("Ждём ответ")], ['talk', _t("Зовут на разговор")], ['yes', _t("Берут на работу")], ['no', _t("Отказ")]]} on={(k) => x.st === k} tap={(k) => void set(x, k as JaApp['st'])} />
              {x.st === 'talk' && <div className="jb-when"><label>{_t("Когда разговор, по твоему времени")}<input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label><button type="button" className="jb-green" disabled={!(Date.parse(when) > Date.now())} onClick={() => void set(x, 'talk', Date.parse(when))}>{_t("Сохранить и напомнить")}</button></div>}
              <div className="jb-qr">{x.mail && <button type="button" onClick={() => open(x.mail!)}>{_t("Переписка")}</button>}{x.st === 'wait' && <button type="button" onClick={() => remind(x.job)}>{_t("Напомнить о себе")}</button>}{x.st === 'talk' && <button type="button" onClick={() => jump({ v: 'prep', ad: adOf(x.job) })}>{_t("Потренироваться")}</button>}{x.job.s === 'site' ? <a href={x.job.u} target="_blank" rel="noopener nofollow">{_t("Вакансия ↗")}</a> : <button type="button" onClick={() => jump({ v: 'ad', j: x.job })}>{_t("Вакансия")}</button>}</div>
            </div>
          )}
        </div>
      ))}
      {err && <p className="jb-note" role="alert">{failText('net')}</p>}
    </div>
  );
}
export const adOf = (j: Job) => ({ id: j.id, t: j.t, c: j.c, x: j.x, l: j.l, j });
function AgentApps({ ja, she, close, go, run }: { ja: Ja; she: boolean; close: () => void; go: (v: AV) => void; run: { on: boolean; flip: () => void; busy: boolean } }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(false), [won, setWon] = useState(false), near = useNear(1);
  const jump = (x: JobsGo) => { close(); setTimeout(() => openJobs(x), 90); }; // first the page over the chat closes, with its step of «Back»
  const drop = async () => {
    if (!confirm(_t("Удалить адрес, отклики и всю переписку? Вернуть их будет нельзя."))) return;
    setBusy(true); const ok = await dropAgent(); setBusy(false); if (ok) close(); else setErr(true);
  };
  return (
    <Page title={_t("Мои отклики")} back={close}>
      <AgentList ja={ja} jump={jump} open={(mail) => go({ v: 'mail', mail })} remind={(j) => go({ v: 'letter', j, remind: true })} />
      <button type="button" className="tb-wh" onClick={() => go({ v: 'paste' })}>{_t("Ответ пришёл на мою почту")}</button>
      {near !== undefined && <button type="button" className="tb-wh" onClick={() => go({ v: 'near' })}>{near?.near ? _t("Компании рядом: поиск каждый день") : _t("Искать и по компаниям рядом")}</button>}
      <div className="tb-card jb-morn"><div><b>{_tj("{0} ищет каждое утро", helper(she))}</b><small>{she ? _t("Выключи, если уже нашла работу") : _t("Выключи, если уже нашёл работу")}</small></div><button type="button" role="switch" className="jb-sw" aria-checked={run.on} aria-label={_tj("{0} ищет каждое утро", helper(she))} disabled={run.busy} onClick={run.flip}><i /></button></div>
      <div className="jb-ask"><Li k="ask" s={22} /><span><b>{_tj("Не больше {0} откликов в день", JA_DAY)}</b><small>{_t("Это защита: если слать всем подряд, письма попадут в спам.")}</small></span></div>
      <button type="button" className="tb-wh" onClick={() => jump({ v: 'agent' })}>{_t("О тебе: имя, телефон, опыт")}</button>
      {won ? <p className="jb-note" role="status"><b>{_t("Альхамдулиллях!")}</b> {_t("Пусть Аллах даст в этой работе баракат. Утренний поиск остановлен. Адрес и переписку можно удалить.")}</p>
        : <button type="button" className="tb-wh" disabled={run.busy} onClick={() => { track('jobs', 'agent-won'); if (run.on) run.flip(); setWon(true); }}>{she ? _t("Я нашла работу") : _t("Я нашёл работу")}</button>}
      <button type="button" className="tb-wh ja-red" disabled={busy} onClick={() => void drop()}>{_t("Удалить адрес и переписку")}</button>
      {err && <p className="jb-note" role="alert">{failText('net')}</p>}
      <p className="tb-tiny">{_t("Письма работодателей храним не дольше 180 дней.")}</p>
    </Page>
  );
}
