import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { DESK_MAX, deskFile, deskFilesOn, deskReact, deskReOn, deskVoice, type DeskMsg, type DeskTo } from '../desk';
import type { Prog } from '../cloud';
import { DeskDoc, DeskPhoto, DeskVoice, Picked } from './DeskFiles';
import { Ic } from './LIcon';
import { ProgBar } from './Prog';
import { clockOf, useRecorder } from './recorder';

// The talk of the owner and a person of the team: messages and the field to write in. The chat of the room (Desk.tsx)
// and each idea (Ideas.tsx) use the same one: words, smiles, voice, photos, documents, an answer to one message.

export const TZ = 'Europe/Amsterdam';
export const dkey = (t: string | number) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
export const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
export const stamp = (iso: string) => (dkey(iso) === dkey(Date.now()) ? hm(iso) : new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));

const QUICK = ['👍', '❤️', '🤲', '😂', '🔥', '😮'];
const SMILES = ['😊', '😀', '😂', '🤣', '😅', '😉', '😍', '🥰', '😘', '😎', '🤔', '🤗', '😇', '🙃', '😌', '😴', '😮', '😳', '😢', '😭', '😔', '😬', '😡', '🥳', '👍', '👎', '👌', '👏', '🙌', '💪', '🤝', '✌️', '👋', '☝️', '🤲', '🙏', '❤️', '💚', '✨', '🔥', '⭐', '🎉', '💡', '✅', '❌', '⏰', '📌', '🌙', '🕌', '📖', '🌹', '☕'];

export const BIG = (l: File[]) => `Больше 10 МБ, не прикрепил: ${l.map((f) => f.name).join(', ')}. Положи в облако и пришли ссылку.`;
/** Photos are made smaller before they go, so only other files are checked here. */
export const tooBig = (f: File) => f.size > DESK_MAX && !/^image\//.test(f.type);

export function Clip({ off, add }: { off: boolean; add: (l: FileList | null) => void }) {
  const pick = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={pick} type="file" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <button type="button" className="dsk-btn ic" disabled={off} aria-label="Прикрепить документ или фото" title="Документ или фото" onClick={() => pick.current?.click()}><Ic e="clip" /></button>
    </>
  );
}

type Rec = ReturnType<typeof useRecorder>;
export function Mic({ rec, off }: { rec: Rec; off: boolean }) {
  return (
    <button type="button" className={`dsk-btn ic mic${rec.rec ? ' on' : ''}`} disabled={off} aria-label="Записать голосовое" title="Нажми или удерживай, чтобы записать голосовое"
      onPointerDown={(e) => { if (e.button) return; e.preventDefault(); void rec.start(e.clientX); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) void rec.start().then(() => rec.release(true)); } }} onContextMenu={(e) => e.preventDefault()}><Ic e="mic" /></button>
  );
}
export function RecLine({ rec, what = 'отправить' }: { rec: Rec; what?: string }) {
  return <p className="dsk-rec" role="status"><i /><b>{clockOf(rec.sec)}</b> {rec.rec?.locked ? 'Идёт запись, говори' : `Отпусти, чтобы ${what}. Влево: отменить`}</p>;
}

/** What stands in a quote: the words, or what kind of file it was. */
const short = (m: DeskMsg) => (m.att?.k === 'voice' ? `Голосовое, ${clockOf(m.att.sec ?? 0)}` : m.body).slice(0, 140);

interface BubbleProps { m: DeskMsg; mine: boolean; sup: boolean; name: string; q?: DeskMsg; n: number; on: boolean; can: boolean; tap: () => void; reply: () => void; react: (e: string) => void; go: (id: number) => void; first?: number; head?: ReactNode; under?: ReactNode }
function Bubble({ m, mine, sup, name, q, n, on, can, tap, reply, react, go, first, head, under }: BubbleProps) {
  const smiles = [m.rx?.o && { e: m.rx.o, own: true }, m.rx?.m && { e: m.rx.m, own: false }].filter(Boolean) as { e: string; own: boolean }[];
  const my = sup ? m.rx?.o : m.rx?.m;
  return (
    <div className={`dsk-bw${mine ? ' me' : ''}`} data-m={m.id}>
      <div className={`dsk-b${mine ? ' me' : ''}${m.kind === 'ask' ? ' ask' : ''}${on ? ' on' : ''}`} onClick={(e) => { if (can && !(e.target as Element).closest('button, a, textarea, input, .dsk-wave, .dsk-view') && !window.getSelection()?.toString()) tap(); }}>
        {head}
        {m.re && <button type="button" className="dsk-q" onClick={() => go(m.re!)}><b>{q ? (q.own ? 'Ильгиз' : name) : 'Ответ'}</b>{q ? short(q) : 'на раннее сообщение'}</button>}
        {m.att?.k === 'voice' ? <DeskVoice m={m} /> : m.att?.k === 'photo' ? <DeskPhoto m={m} /> : m.att ? <DeskDoc m={m} /> : null}
        {m.att ? m.att.cap && <p>{m.att.cap}</p> : <p>{m.body}</p>}
        {under}
        <small>{stamp(m.created)}{mine && m.seen ? ' · прочитано' : ''}{can && <button type="button" className="dsk-re" aria-expanded={on} onClick={tap}>Ответить</button>}</small>
      </div>
      {smiles.length > 0 && <span className="dsk-rx">{smiles.map((x) => <button key={String(x.own)} type="button" disabled={x.own !== sup || !can} title={x.own ? 'Ильгиз' : name} aria-label={`${x.e}: ${x.own ? 'Ильгиз' : name}`} onClick={() => react(x.e)}>{x.e}</button>)}</span>}
      {n > 0 && first && <button type="button" className="dsk-ns" onClick={() => go(first)}>↳ {n} {n === 1 ? 'ответ' : n < 5 ? 'ответа' : 'ответов'}</button>}
      {on && <div className="dsk-act">
        {QUICK.map((e) => <button key={e} type="button" className={my === e ? 'on' : ''} aria-label={`Смайлик ${e}`} aria-pressed={my === e} onClick={() => react(e)}>{e}</button>)}
        <button type="button" className="dsk-btn n" onClick={reply}><Ic e="reply" /> Ответить</button>
      </div>}
    </div>
  );
}

export interface TalkProps {
  msgs: DeskMsg[]; sup: boolean; /** the person of the team */ name: string; to: DeskTo;
  say: (t: string, re: number | null) => Promise<boolean>; reload: () => Promise<void> | void;
  empty: ReactNode; ph: string; idea?: boolean;
  head?: (m: DeskMsg) => ReactNode; under?: (m: DeskMsg) => ReactNode; line?: (m: DeskMsg) => ReactNode;
  /** above the field, e.g. «К посту» */ top?: ReactNode; onSent?: () => void;
  /** one more button by «Отправить»: gets the words, true when they went */ more?: (b: { t: string; busy: boolean; run: (f: (t: string) => Promise<boolean>) => void }) => ReactNode;
}
/** Messages and the field; the page around it says whose talk it is. Drop and paste of files work on the whole block. */
export function Talk({ msgs, sup, name, to, say, reload, empty, ph, idea, head, under, line, top, onSent, more }: TalkProps) {
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [up, setUp] = useState<{ t: string; f: number } | null>(null);
  const [over, setOver] = useState(false);
  const [can, setCan] = useState(false);
  const [canRe, setCanRe] = useState(false);
  const [act, setAct] = useState(0);
  const [re, setRe] = useState(0);
  const [smile, setSmile] = useState(false);
  const last = msgs[msgs.length - 1]?.id;
  useEffect(() => { void deskFilesOn().then(setCan); void deskReOn().then(setCanRe); }, []);
  const by = new Map(msgs.map((m) => [m.id, m]));
  const cite = re ? by.get(re) : undefined;
  // a recording that did not go stays here, so nobody has to say it twice
  const [kept, setKept] = useState<{ blob: Blob; sec: number; bars: number[] } | null>(null);
  const sent = () => { setRe(0); setAct(0); setSmile(false); onSent?.(); };
  const voice = async (blob: Blob, sec: number, bars: number[]) => {
    const prog = (f: number) => setUp({ t: 'Отправляю голосовое', f });
    setBusy(true); setErr(''); setKept(null); prog(0);
    const e = await deskVoice({ ...to, re: re || null }, blob, sec, bars, { up: prog } as Prog);
    setBusy(false); setUp(null);
    if (e) { setErr(e); setKept({ blob, sec, bars }); return; }
    setRe(0); setAct(0); await reload();
  };
  const rec = useRecorder((b, s, w) => void voice(b, s, w), 1200);
  const add = (l: FileList | null | undefined) => {
    const all = [...(l ?? [])];
    if (!all.length) return;
    const big = all.filter(tooBig);
    setErr(big.length ? BIG(big) : files.length + all.length - big.length > 10 ? 'За один раз можно отправить 10 файлов.' : '');
    setFiles((x) => [...x, ...all.filter((f) => !big.includes(f))].slice(0, 10));
  };
  const sendFiles = async () => {
    if (busy || !files.length) return;
    setBusy(true); setErr('');
    let left = files, e = '';
    for (const [i, f] of files.entries()) {
      const label = files.length > 1 ? `Отправляю ${i + 1} из ${files.length}` : 'Отправляю файл';
      setUp({ t: label, f: 0 });
      e = await deskFile(i ? { ...to, ...('member' in to ? { ref: null } : {}) } : { ...to, re: re || null }, f, i ? '' : t.trim(), { up: (x) => setUp({ t: label, f: x }) });
      if (e) { e = files.length > 1 ? `${f.name}: ${e}` : e; break; }
      if (!i) { setT(''); sent(); }
      left = left.slice(1); setFiles(left);
    }
    setBusy(false); setUp(null); setErr(e);
    await reload();
  };
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [last]);
  const run = async (f: (t: string) => Promise<boolean>) => {
    const b = t.trim();
    if (!b || busy) return;
    setBusy(true); setErr('');
    const ok = await f(b);
    setBusy(false);
    if (!ok) { setErr('Не отправилось. Проверь связь и попробуй ещё раз.'); return; }
    setT(''); sent(); await reload();
  };
  const go = (id: number) => {
    const el = box.current?.querySelector<HTMLElement>(`[data-m="${id}"]`);
    if (!el || !box.current) return;
    box.current.scrollTo({ top: el.offsetTop - box.current.offsetTop - 30, behavior: 'smooth' });
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  };
  const react = async (id: number, e: string) => { setAct(0); if (!(await deskReact(id, e, idea))) setErr('Смайлик не поставился. Обнови страницу.'); await reload(); };
  const put = (e: string) => {
    const el = ta.current, a = el?.selectionStart ?? t.length, b = el?.selectionEnd ?? a;
    if (t.length + e.length > 2000) return;
    setT(t.slice(0, a) + e + t.slice(b));
    requestAnimationFrame(() => { if (el) el.selectionStart = el.selectionEnd = a + e.length; });
  };
  return (
    <div className={`dsk-talk${over ? ' over' : ''}`} onDragOver={(e) => { if (can && !busy && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={(e) => { if (!can) return; e.preventDefault(); setOver(false); if (!busy) add(e.dataTransfer.files); }}>
      <div className="dsk-msgs" ref={box}>
        {!msgs.length && <p className="tiny">{empty}</p>}
        {msgs.map((m) => {
          const l = line?.(m);
          if (l) return <Fragment key={m.id}>{l}</Fragment>;
          const rs = msgs.filter((x) => x.re === m.id);
          return <Bubble key={m.id} m={m} mine={m.own === sup} sup={sup} name={name} q={m.re ? by.get(m.re) : undefined} n={rs.length} first={rs[0]?.id} on={act === m.id} can={canRe} go={go}
            tap={() => setAct(act === m.id ? 0 : m.id)} reply={() => { setRe(m.id); setAct(0); setTimeout(() => ta.current?.focus(), 30); }} react={(e) => void react(m.id, e)} head={head?.(m)} under={under?.(m)} />;
        })}
      </div>
      {top}
      {cite && <div className="dsk-cite"><span><b>Ответ: {cite.own ? 'Ильгиз' : name}</b>{short(cite)}</span><button type="button" aria-label="Не отвечать на это сообщение" onClick={() => setRe(0)}>✕</button></div>}
      {files.length > 0 && !up && <Picked files={files} drop={(i) => setFiles((x) => x.filter((_, j) => j !== i))} />}
      {up && <ProgBar frac={up.f} left={up.t} />}
      <form className="dsk-in" onSubmit={(e) => { e.preventDefault(); void (files.length ? sendFiles() : run((b) => say(b, re || null))); }}>
        {rec.rec ? <RecLine rec={rec} />
          : <textarea ref={ta} value={t} rows={2} maxLength={files.length ? 1000 : 2000} placeholder={files.length ? 'Подпись, можно без неё' : ph} onChange={(e) => setT(e.target.value)}
            onPaste={(e) => { if (can && !busy && e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files); } }} />}
        {smile && !rec.rec && <div className="dsk-smiles">{SMILES.map((e) => <button key={e} type="button" aria-label={`Вставить ${e}`} onClick={() => put(e)}>{e}</button>)}</div>}
        <span>
          {!rec.rec && <button type="button" className={`dsk-btn ic${smile ? ' sel' : ''}`} aria-label="Смайлики" title="Смайлики" aria-expanded={smile} onClick={() => setSmile(!smile)}>😊</button>}
          {can && !rec.rec && <Clip off={busy} add={add} />}
          {can && rec.supported && !rec.rec?.locked && <Mic key="mic" rec={rec} off={busy} />}
          {rec.rec ? rec.rec.locked && <><button type="button" className="dsk-btn" onClick={() => rec.stop(true)}>Отменить</button><button type="button" className="dsk-btn n" onClick={() => rec.stop(false)}>Отправить голосовое</button></>
            : <>{!files.length && more?.({ t, busy, run: (f) => void run(f) })}
              <button type="submit" className="dsk-btn n" disabled={busy || (!t.trim() && !files.length)}>{busy ? '…' : 'Отправить'}</button></>}
        </span>
      </form>
      {rec.msg && <p className="hqx-err">{rec.msg}</p>}
      {kept && !busy && <span className="dsk-btns"><button type="button" className="dsk-btn n" onClick={() => void voice(kept.blob, kept.sec, kept.bars)}>Отправить голосовое ещё раз</button><button type="button" className="dsk-btn" onClick={() => { setKept(null); setErr(''); }}>Удалить запись</button></span>}
      {err && <p className="hqx-err">{err}</p>}
    </div>
  );
}
