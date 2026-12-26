import { hereText, type Here } from '../hqHere';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { hqLoad, hqPeek } from '../hqCache';
import { ownerPushCheck, ownerPushOn } from '../push';
import { DESK_MAX, deskAnswer, deskFile, deskFilesOn, deskGet, deskPushCall, deskSay, deskSeen, deskTask, deskVoice, nkDecide, nkDesk, type DeskAsk, type DeskMsg, type DeskRef, type DeskState, type NkDesk, type NkItem } from '../desk';
import { MH_LABEL } from '../muhtasib';
import { safirAct, safirLoad, type SafirState, type SfItem } from '../safir';
import { teamJournal, type LogRow } from '../team';
import { AgentAsk } from './AgentAsk';
import { DeskDoc, DeskPhoto, DeskVoice, Picked } from './DeskFiles';
import { Ic } from './LIcon';
import { ProgBar } from './Prog';
import { clockOf, useRecorder } from './recorder';
import { TeamFace } from './TeamFace';

// The work of a person of the team in «Штаб» (26.12.2026, Карина: соцсети и Никах; макет
// /mnt/project-files/karina-hq/mockup.png утверждён): «Мой день», «Соцсети» (the same room of Сафир the owner has),
// «Никах» with Мухтасиб, the chat with Ильгиз. And the owner's side: «Команда» → the person → «Чат и дела».
// Who may do what is decided in supabase/karina-hq.sql, not here.

const AdminSafir = lazy(() => import('./AdminSafir').then((m) => ({ default: m.AdminSafir })));
const TZ = 'Europe/Amsterdam';
const dkey = (t: string | number) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const stamp = (iso: string) => (dkey(iso) === dkey(Date.now()) ? hm(iso) : new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
const dueText = (d: string) => (d === dkey(Date.now()) ? 'сегодня' : `до ${new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}`);

/** The room, asked again every 20 s while the page is on the screen. null data + err: not loaded. */
export function useDesk(member: string | null, on = true) {
  const [d, setD] = useState<DeskState | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try { const x = await deskGet(member); setD(x); setErr(x ? '' : 'none'); } catch (e) { setErr(/^404/.test(String((e as Error).message)) ? 'nosql' : 'net'); }
  }, [member]);
  useEffect(() => {
    if (!on) return undefined;
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 20000);
    return () => clearInterval(t);
  }, [load, on]);
  return { d, err, load };
}
export type Desk = ReturnType<typeof useDesk>;

// ===== the chat =====

function Bubble({ m, sup, reload }: { m: DeskMsg; sup: boolean; reload: () => void }) {
  const mine = m.own === sup;
  return (
    <div className={`dsk-b${mine ? ' me' : ''}${m.kind === 'ask' ? ' ask' : ''}`}>
      {m.ref && <span className="dsk-ref">{m.ref.k === 'safir' ? 'Пост' : 'Никах'} · {m.ref.t || `№ ${m.ref.id}`}</span>}
      {m.kind === 'ask' && <span className="dsk-ref q">Вопрос на решение</span>}
      {m.att?.k === 'voice' ? <DeskVoice m={m} /> : m.att?.k === 'photo' ? <DeskPhoto m={m} /> : m.att ? <DeskDoc m={m} /> : null}
      {m.att ? m.att.cap && <p>{m.att.cap}</p> : <p>{m.body}</p>}
      {m.kind === 'ask' && (m.ans ? <p className="dsk-ans"><b>{m.ans === 'yes' ? 'Да' : m.ans === 'no' ? 'Нет' : 'Ответ'}</b>{m.ans_text ? `${m.ans === 'text' ? ': ' : '. '}${m.ans_text}` : ''}</p>
        : sup ? <Answer id={m.id} onDone={reload} /> : <small className="dsk-wait">ждёт ответа Ильгиза</small>)}
      <small>{stamp(m.created)}{mine && m.seen ? ' · прочитано' : ''}</small>
    </div>
  );
}

/** «Да», «Нет», «Написать» under a question of a person. */
export function Answer({ id, onDone }: { id: number; onDone: () => void }) {
  const [write, setWrite] = useState(false);
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (a: 'yes' | 'no' | 'text') => {
    setBusy(true);
    const ok = await deskAnswer(id, a, t.trim());
    setBusy(false);
    if (!ok) { alert('Не получилось ответить. Обнови страницу.'); return; }
    onDone();
  };
  return (
    <div className="dsk-ansb">
      {write && <textarea value={t} rows={2} maxLength={2000} autoFocus placeholder="Твой ответ" onChange={(e) => setT(e.target.value)} />}
      <span>
        <button type="button" className="dsk-btn g" disabled={busy} onClick={() => send('yes')}>Да</button>
        <button type="button" className="dsk-btn" disabled={busy} onClick={() => send('no')}>Нет</button>
        {write ? <button type="button" className="dsk-btn n" disabled={busy || !t.trim()} onClick={() => send('text')}>Отправить ответ</button> : <button type="button" className="dsk-btn" onClick={() => setWrite(true)}>Написать</button>}
      </span>
    </div>
  );
}

/** The dot of a person who is in the Штаб now: green, or yellow when nobody touched the page for 5 minutes. */
export function Dot({ h }: { h?: Here | null }) {
  return h && h.st !== 'off' ? <i className={`hq-dot ${h.st}`} role="img" aria-label={h.st === 'on' ? 'сейчас в Штабе' : 'не у экрана'} /> : null;
}

export function DeskChat({ desk, member, refTo, clearRef, owner }: { desk: Desk; member: string | null; owner?: Here | null; refTo?: DeskRef | null; clearRef?: () => void }) {
  const sup = member !== null;
  const { d, load } = desk;
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [up, setUp] = useState<{ t: string; f: number } | null>(null);
  const [over, setOver] = useState(false);
  const [can, setCan] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const last = d?.msgs[d.msgs.length - 1]?.id;
  useEffect(() => { void deskFilesOn().then(setCan); }, []);
  // a recording that did not go stays here, so nobody has to say it twice
  const [kept, setKept] = useState<{ blob: Blob; sec: number; bars: number[] } | null>(null);
  const voice = async (blob: Blob, sec: number, bars: number[]) => {
    setBusy(true); setErr(''); setKept(null); setUp({ t: 'Отправляю голосовое', f: 0 });
    const e = await deskVoice(member, blob, sec, bars, { up: (f) => setUp({ t: 'Отправляю голосовое', f }) });
    setBusy(false); setUp(null);
    if (e) { setErr(e); setKept({ blob, sec, bars }); return; }
    await load();
  };
  const rec = useRecorder((b, s, w) => void voice(b, s, w), 1200);
  const add = (l: FileList | null | undefined) => {
    const all = [...(l ?? [])];
    if (!all.length) return;
    // photos are made smaller before they go, so only other files are checked here
    const big = all.filter((f) => f.size > DESK_MAX && !/^image\//.test(f.type));
    setErr(big.length ? `Больше 10 МБ, не прикрепил: ${big.map((f) => f.name).join(', ')}. Положи в облако и пришли ссылку.` : files.length + all.length - big.length > 10 ? 'За один раз можно отправить 10 файлов.' : '');
    setFiles((x) => [...x, ...all.filter((f) => !big.includes(f))].slice(0, 10));
  };
  const sendFiles = async () => {
    if (busy || !files.length) return;
    setBusy(true); setErr('');
    let left = files, e = '';
    for (const [i, f] of files.entries()) {
      const label = files.length > 1 ? `Отправляю ${i + 1} из ${files.length}` : 'Отправляю файл';
      setUp({ t: label, f: 0 });
      e = await deskFile(member, f, i ? '' : t.trim(), i ? null : refTo ?? null, { up: (x) => setUp({ t: label, f: x }) });
      if (e) { e = files.length > 1 ? `${f.name}: ${e}` : e; break; }
      if (!i) { setT(''); clearRef?.(); }
      left = left.slice(1); setFiles(left);
    }
    setBusy(false); setUp(null); setErr(e);
    await load();
  };
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [last]);
  useEffect(() => { if (d?.unread) void deskSeen(member).then(load); }, [d?.unread, last]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (as: 'msg' | 'ask' | 'task') => {
    const b = t.trim();
    if (!b || busy) return;
    setBusy(true); setErr('');
    const ok = as === 'task' ? Boolean((await deskTask(member, 'add', { t: b.slice(0, 400) }))?.id) && (await deskSay(member, `Задача: ${b}`)) : await deskSay(member, b, as, refTo ?? null);
    setBusy(false);
    if (!ok) { setErr('Не отправилось. Проверь связь и попробуй ещё раз.'); return; }
    setT(''); clearRef?.(); await load();
  };
  if (!d) return <p className="tiny">Загружаю…</p>;
  const who = sup ? d.name || 'сотрудник' : 'Ильгиз';
  return (
    <section className={`dsk-card dsk-chat${over ? ' over' : ''}`} onDragOver={(e) => { if (can && !busy && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={(e) => { if (!can) return; e.preventDefault(); setOver(false); if (!busy) add(e.dataTransfer.files); }}>
      {!sup && owner ? <div className="dsk-own"><span className="hqx-av">И<Dot h={owner} /></span><span><b>Ильгиз</b><small className={`hq-st ${owner.st}`}>{hereText(owner)}</small></span></div>
        : <h3>{sup ? `Чат: Ильгиз и ${who}` : 'Чат с Ильгизом'}</h3>}
      <div className="dsk-msgs" ref={box}>
        {!d.msgs.length && <p className="tiny">Здесь вы пишете друг другу. {sup ? 'Можно отправить голосовое, документ или фото, а любое сообщение сразу сделать задачей.' : 'Можно отправить голосовое, документ или фото. Если нужно решение Ильгиза, нажми «Спросить»: вопрос придёт ему отдельно с кнопками «Да» и «Нет».'}</p>}
        {d.msgs.map((m) => <Bubble key={m.id} m={m} sup={sup} reload={load} />)}
      </div>
      {refTo && <p className="dsk-refto">{refTo.k === 'safir' ? 'К посту' : 'К анкете'}: {refTo.t || refTo.id} <button type="button" className="link-btn" onClick={clearRef}>убрать</button></p>}
      {files.length > 0 && !up && <Picked files={files} drop={(i) => setFiles((x) => x.filter((_, j) => j !== i))} />}
      {up && <ProgBar frac={up.f} left={up.t} />}
      <form className="dsk-in" onSubmit={(e) => { e.preventDefault(); void (files.length ? sendFiles() : send('msg')); }}>
        {rec.rec ? <p className="dsk-rec" role="status"><i /><b>{clockOf(rec.sec)}</b> {rec.rec.locked ? 'Идёт запись, говори' : 'Отпусти, чтобы отправить. Влево: отменить'}</p>
          : <textarea value={t} rows={2} maxLength={files.length ? 1000 : 2000} placeholder={files.length ? 'Подпись, можно без неё' : sup ? `Написать: ${who}…` : 'Написать Ильгизу…'} onChange={(e) => setT(e.target.value)}
            onPaste={(e) => { if (can && !busy && e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files); } }} />}
        <span>
          {can && !rec.rec && <><input ref={pick} type="file" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
            <button type="button" className="dsk-btn ic" disabled={busy} aria-label="Прикрепить документ или фото" title="Документ или фото" onClick={() => pick.current?.click()}><Ic e="clip" /></button></>}
          {can && rec.supported && !rec.rec?.locked && <button key="mic" type="button" className={`dsk-btn ic mic${rec.rec ? ' on' : ''}`} disabled={busy} aria-label="Записать голосовое" title="Нажми или удерживай, чтобы записать голосовое"
            onPointerDown={(e) => { if (e.button) return; e.preventDefault(); void rec.start(e.clientX); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) void rec.start().then(() => rec.release(true)); } }} onContextMenu={(e) => e.preventDefault()}><Ic e="mic" /></button>}
          {rec.rec ? rec.rec.locked && <><button type="button" className="dsk-btn" onClick={() => rec.stop(true)}>Отменить</button><button type="button" className="dsk-btn n" onClick={() => rec.stop(false)}>Отправить голосовое</button></>
            : <>{!files.length && (sup ? <button type="button" className="dsk-btn" disabled={busy || !t.trim()} onClick={() => send('task')}>+ Задача</button> : <button type="button" className="dsk-btn y" disabled={busy || !t.trim()} onClick={() => send('ask')}>Спросить: да или нет</button>)}
              <button type="submit" className="dsk-btn n" disabled={busy || (!t.trim() && !files.length)}>{busy ? '…' : 'Отправить'}</button></>}
        </span>
      </form>
      {rec.msg && <p className="hqx-err">{rec.msg}</p>}
      {kept && !busy && <span className="dsk-btns"><button type="button" className="dsk-btn n" onClick={() => void voice(kept.blob, kept.sec, kept.bars)}>Отправить голосовое ещё раз</button><button type="button" className="dsk-btn" onClick={() => { setKept(null); setErr(''); }}>Удалить запись</button></span>}
      {err && <p className="hqx-err">{err}</p>}
    </section>
  );
}

// ===== tasks =====

export function DeskTasks({ desk, member, title }: { desk: Desk; member: string | null; title: string }) {
  const sup = member !== null;
  const [add, setAdd] = useState(false);
  const [t, setT] = useState('');
  const [due, setDue] = useState('');
  const { d, load } = desk;
  if (!d) return null;
  const act = async (a: 'done' | 'undone' | 'del', id: number) => { if (!(await deskTask(member, a, { id }))?.id) alert('Не получилось. Обнови страницу.'); await load(); };
  const save = async () => { if (!(await deskTask(member, 'add', { t, due }))?.id) { alert('Не сохранилось.'); return; } setT(''); setDue(''); setAdd(false); await load(); };
  return (
    <section className="dsk-card">
      <h3>{title}<em>ставите вы оба</em></h3>
      {!d.tasks.length && <p className="tiny">Задач пока нет.</p>}
      {d.tasks.map((x) => (
        <div key={x.id} className={`dsk-row${x.done ? ' done' : ''}`}>
          <label><input type="checkbox" checked={Boolean(x.done)} onChange={() => act(x.done ? 'undone' : 'done', x.id)} /><span>{x.t}</span></label>
          <small>{x.done ? `готово ${stamp(x.done)}` : `${x.own === sup ? 'моя' : sup ? 'своя' : 'от Ильгиза'}${x.due ? ` · ${dueText(x.due)}` : ''}`}</small>
          {(sup || !x.own) && <button type="button" className="dsk-x" aria-label="Удалить задачу" onClick={() => act('del', x.id)}>✕</button>}
        </div>
      ))}
      {add ? <div className="dsk-add">
        <input value={t} maxLength={400} autoFocus placeholder="Что сделать" onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && t.trim()) void save(); }} />
        <span><label>Срок <input type="date" value={due} min={dkey(Date.now())} onChange={(e) => setDue(e.target.value)} /></label>
          <button type="button" className="dsk-btn n" disabled={!t.trim()} onClick={save}>Добавить</button><button type="button" className="dsk-btn" onClick={() => setAdd(false)}>Отмена</button></span>
      </div> : <button type="button" className="dsk-btn" onClick={() => setAdd(true)}>+ Задача</button>}
    </section>
  );
}

// ===== «Спросить Ильгиза» =====

export function AskOwner({ refs, refTo, onSent, label = 'Спросить Ильгиза' }: { refs?: SfItem[]; refTo?: DeskRef; onSent?: () => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState('');
  const [pick, setPick] = useState('');
  const [st, setSt] = useState<'' | 'busy' | 'ok' | 'err'>('');
  const send = async () => {
    const x = refs?.find((r) => String(r.id) === pick);
    setSt('busy');
    const ok = await deskSay(null, t, 'ask', refTo ?? (x ? { k: 'safir', id: String(x.id), t: x.topic } : null));
    setSt(ok ? 'ok' : 'err');
    if (ok) { setT(''); setPick(''); setOpen(false); onSent?.(); }
  };
  if (!open) return <span className="dsk-asko"><button type="button" className="dsk-btn y" onClick={() => { setOpen(true); setSt(''); }}>{label}</button>{st === 'ok' && <small role="status">Вопрос у Ильгиза. Ответ придёт в раздел «Ильгиз».</small>}</span>;
  return (
    <div className="dsk-askf">
      {refs && refs.length > 0 && <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="О каком посте вопрос">
        <option value="">Вопрос не про пост</option>{refs.map((x) => <option key={x.id} value={x.id}>{x.topic.slice(0, 80) || `Пост ${x.id}`}</option>)}
      </select>}
      <textarea value={t} rows={2} maxLength={2000} autoFocus placeholder="О чём спросить? Он ответит «Да», «Нет» или словами." onChange={(e) => setT(e.target.value)} />
      <span><button type="button" className="dsk-btn n" disabled={!t.trim() || st === 'busy'} onClick={send}>{st === 'busy' ? '…' : 'Отправить'}</button><button type="button" className="dsk-btn" onClick={() => setOpen(false)}>Отмена</button></span>
      {st === 'err' && <p className="hqx-err">Не отправилось. Попробуй ещё раз.</p>}
    </div>
  );
}

/** «Включить пуши» for a person of the team: the answers and messages of Ильгиз come to this phone. */
function DeskPush() {
  const [st, setSt] = useState<'on' | 'off' | 'denied' | 'no' | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { ownerPushCheck(deskPushCall).then(setSt).catch(() => setSt(null)); }, []);
  if (st !== 'off' && st !== 'denied') return null;
  return (
    <div className="dsk-card gold">
      <b>Сообщения Ильгиза не приходят на это устройство</b>
      {st === 'denied' ? <p className="tiny">Уведомления для living-muslim.app запрещены в браузере. Разреши их в его настройках и открой Штаб снова.</p>
        : <button type="button" className="dsk-btn n" onClick={async () => { const e = await ownerPushOn(deskPushCall).catch(() => 'Не получилось, попробуй ещё раз.'); if (e) setMsg(e); else setSt('on'); }}>Включить пуши здесь</button>}
      {msg && <p className="tiny">{msg}</p>}
    </div>
  );
}

export function MyChat({ desk, owner }: { desk: Desk; owner?: Here | null }) {
  return <div className="hqx-body dsk"><DeskPush /><div className="dsk-2 chat"><DeskChat desk={desk} member={null} owner={owner} /><DeskTasks desk={desk} member={null} title="Мои задачи" /></div></div>;
}

// ===== «Мой день» =====

const ST: Record<string, [string, string]> = { plan: ['идея', 'v'], todo: ['пишется', 'v'], script: ['черновик', 'y'], shoot: ['снимается', 'v'], ready: ['готов', 'y'], sched: ['стоит', 'b'], out: ['вышел', 'g'], fail: ['ошибка', 'r'] };

function useSafir(on: boolean): SafirState | null {
  const [s, setS] = useState<SafirState | null>(() => hqPeek<SafirState>('safir'));
  useEffect(() => { if (on) hqLoad('safir', () => safirLoad(14)).then(setS).catch(() => {}); }, [on]);
  return s;
}

export function MyDay({ name, desk, safir, nikah, go, extra }: { name: string; desk: Desk; safir: boolean; nikah: boolean; go: (tab: string) => void; extra?: ReactNode }) {
  const s = useSafir(safir);
  const [nk, setNk] = useState<NkDesk | null>(null);
  useEffect(() => { if (nikah) nkDesk().then(setNk).catch(() => {}); }, [nikah]);
  const today = dkey(Date.now());
  const posts = (s?.items ?? []).filter((x) => x.at && x.status !== 'skip' && dkey(x.at) === today).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!));
  const news = (desk.d?.msgs ?? []).filter((m) => (m.own && !m.seen) || (!m.own && m.ans && !m.ans_seen));
  const asTask = async (m: DeskMsg) => { if (!(await deskTask(null, 'add', { t: m.body.slice(0, 400) }))?.id) { alert('Не сохранилось.'); return; } await deskSeen(null); await desk.load(); };
  return (
    <div className="hqx-body dsk">
      <div className="dsk-hello"><h2>Ассаляму алейкум{name ? `, ${name}` : ''}</h2>
        {safir && <button type="button" className="dsk-btn n big" onClick={() => { try { sessionStorage.setItem('lm.sfNew', '1'); } catch { /* */ } go('safir'); }}>+ Новый пост</button>}</div>
      {news.slice(-3).map((m) => (
        <div key={m.id} className="dsk-card gold">
          <h3>{m.own ? 'Ильгиз написал' : 'Ильгиз ответил'}<em>{stamp(m.own ? m.created : m.ans_at!)}</em></h3>
          {m.own ? m.att?.k === 'voice' ? <DeskVoice m={m} /> : <p>{m.body}</p> : <p><small>{m.body}</small><br /><b>{m.ans === 'yes' ? 'Да' : m.ans === 'no' ? 'Нет' : ''}</b>{m.ans !== 'text' && m.ans_text ? '. ' : ''}{m.ans_text}</p>}
          <span className="dsk-btns"><button type="button" className="dsk-btn" onClick={() => go('chat')}>{m.own ? 'Ответить' : 'Открыть чат'}</button>{m.own && m.att?.k !== 'voice' && <button type="button" className="dsk-btn" onClick={() => asTask(m)}>Взять в задачи</button>}</span>
        </div>
      ))}
      <div className="dsk-2">
        {safir && <section className="dsk-card">
          <h3><TeamFace id="safir" size={26} />Соцсети сегодня{posts.length > 0 && <i className="dsk-tag b">{posts.length}</i>}</h3>
          {!s ? <p className="tiny">Загружаю…</p> : !posts.length ? <p className="tiny">На сегодня постов нет.</p> : posts.map((x) => (
            <div key={x.id} className="dsk-row"><time>{new Date(x.at!).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })}</time><span>{x.topic}</span><i className={`dsk-tag ${(ST[x.status] ?? ST.plan)[1]}`}>{(ST[x.status] ?? ST.plan)[0]}</i></div>
          ))}
          {posts.length > 0 && <p className="tiny">Время по Амстердаму.</p>}
          <button type="button" className="dsk-btn" onClick={() => go('safir')}>Открыть кабинет Сафира</button>
        </section>}
        {nikah && <section className="dsk-card">
          <h3><TeamFace id="muhtasib" size={26} />Никах{nk && nk.items.length > 0 && <i className="dsk-tag r">ждут {nk.items.length}</i>}</h3>
          {!nk ? <p className="tiny">Загружаю…</p> : !nk.items.length ? <p className="tiny">Сейчас ничего не ждёт решения.</p> : nk.items.slice(0, 4).map((x) => (
            <div key={x.id} className="dsk-row"><span>{x.src === 'nikah' ? `Анкета № ${x.id}` : `Жалоба № ${x.id}`}: {(MH_LABEL[x.label] ?? [x.label])[0]}</span><button type="button" className="dsk-btn" onClick={() => go('nikah')}>Решить</button></div>
          ))}
          <button type="button" className="dsk-btn" onClick={() => go('nikah')}>Открыть Никах</button>
        </section>}
        {desk.d && <DeskTasks desk={desk} member={null} title="Мои задачи" />}
      </div>
      {extra}
    </div>
  );
}

// ===== «Соцсети»: the room of Сафир, the same as the owner's =====

export function MySafir({ desk }: { desk: Desk }) {
  const s = useSafir(true);
  const refs = (s?.items ?? []).filter((x) => ['script', 'ready', 'sched', 'plan'].includes(x.status)).slice(0, 40);
  return (
    <div className="hqx-body dsk">
      <div className="hq hq-room r-safir">
        <div className="hq-room-h"><TeamFace id="safir" size={40} /><span className="hq-t"><b>Сафир</b><small>соцсети: пишешь и публикуешь здесь, входить в сами соцсети не нужно</small></span></div>
        <AskOwner refs={refs} onSent={desk.load} />
        <Suspense fallback={<p className="tiny">Загружаю…</p>}><AdminSafir member /></Suspense>
      </div>
    </div>
  );
}

// ===== «Никах» with Мухтасиб =====

function NkCard({ x, reload, onAsk }: { x: NkItem; reload: () => void; onAsk: () => void }) {
  const [fix, setFix] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lab = MH_LABEL[x.label] ?? [x.label, 'look'];
  const go = async (act: 'ok' | 'fix' | 'warn' | 'restore', note = '') => {
    setBusy(true);
    const r = await nkDecide(x.id, act, note).catch(() => null);
    setBusy(false);
    if (r?.error || !r) alert(r?.error === 'gone' ? 'Этот случай уже решён.' : r?.error === 'changed' ? 'Человек изменил анкету. Мухтасиб прочитает её заново.' : r?.error === 'own' ? 'Это решает только Ильгиз.' : 'Не получилось. Обнови страницу.');
    reload();
  };
  return (
    <section className="dsk-card">
      <h3>{x.src === 'nikah' ? 'Анкета' : 'Жалоба'} № {x.id}<i className="dsk-tag y">{lab[0]}</i></h3>
      <div className="dsk-nk">{x.pic && <img src={x.pic} alt="Размытое фото" />}<small>{[x.g === 'f' ? 'Сестра' : x.g === 'm' ? 'Брат' : '', x.age, x.country].filter(Boolean).join(', ')}{x.src === 'nikah' ? '. Имя и контакты скрыты.' : ''}</small></div>
      {x.t && <p>«{x.t}»</p>}
      {x.reason && <p><b>Жалоба:</b> {x.reason}</p>}
      {x.note && <p><b>Мухтасиб:</b> {x.note}</p>}
      {fix !== null && <textarea value={fix} rows={3} maxLength={400} autoFocus aria-label="Что поправить" placeholder="Что человеку поправить в анкете" onChange={(e) => setFix(e.target.value)} />}
      <span className="dsk-btns">
        {x.src === 'nikah' ? fix === null ? <><button type="button" className="dsk-btn g" disabled={busy} onClick={() => go('ok')}>Одобрить</button><button type="button" className="dsk-btn" disabled={busy} onClick={() => setFix(x.fix || '')}>На правку</button></>
          : <><button type="button" className="dsk-btn n" disabled={busy || !fix.trim()} onClick={() => go('fix', fix.trim())}>Отправить на правку</button><button type="button" className="dsk-btn" onClick={() => setFix(null)}>Отмена</button></>
          : <><button type="button" className="dsk-btn g" disabled={busy} onClick={() => go('warn')}>{x.did === 'hidden' ? 'Верно, скрыть и предупредить' : 'Верно, предупредить'}</button><button type="button" className="dsk-btn" disabled={busy} onClick={() => go('restore')}>Нарушения нет</button></>}
      </span>
      <AskOwner refTo={{ k: 'nikah', id: String(x.id), t: `${x.src === 'nikah' ? 'анкета' : 'жалоба'} № ${x.id}` }} onSent={onAsk} />
    </section>
  );
}

export function MyNikah({ desk }: { desk: Desk }) {
  const [d, setD] = useState<NkDesk | null>(null);
  const [err, setErr] = useState(false);
  const load = () => { nkDesk().then((x) => { setD(x); setErr(!x); }).catch(() => setErr(true)); };
  useEffect(load, []);
  if (err && !d) return <div className="hqx-body"><p className="tiny">Не загрузилось. <button type="button" className="link-btn" onClick={load}>Ещё раз</button></p></div>;
  if (!d) return <p className="tiny hqx-pad">Загружаю…</p>;
  return (
    <div className="hqx-body dsk">
      <div className="dsk-hello"><h2><TeamFace id="muhtasib" size={36} /> Никах · Мухтасиб</h2></div>
      <div className="dsk-nums">{([['Анкет видно', d.shown, `сёстры ${d.shown_f}, братья ${d.shown_m}`], ['Новых за неделю', d.new7, ''], ['Одобрено за неделю', d.ok7, ''], ['На правке за неделю', d.fix7, ''], ['Жалоб за неделю', d.rep7, '']] as [string, number, string][]).map(([t, n, s]) => <div key={t}><b>{n}</b><span>{t}</span>{s && <small>{s}</small>}</div>)}</div>
      <div className="dsk-2">
        <div className="dsk-col">
          {!d.items.length && <section className="dsk-card"><h3>Сейчас ничего не ждёт</h3><p className="tiny">Мухтасиб проверяет анкеты сам. Сюда приходит то, в чём он сомневается.</p></section>}
          {d.items.map((x) => <NkCard key={x.id} x={x} reload={load} onAsk={desk.load} />)}
          <section className="dsk-card red"><h3>Сразу Ильгизу{d.own > 0 && <i className="dsk-tag r">сейчас {d.own}</i>}</h3><p className="tiny">Фейк, возраст меньше 18, угрозы, деньги, блокировка и удаление человека.</p></section>
        </div>
        <section className="dsk-card"><h3>Чат с Мухтасибом</h3>
          <AgentAsk agent="muhtasib" box="desk" chips={['Что сейчас ждёт решения?', 'Почему анкеты возвращают на правку?', 'Сколько анкет за неделю?']} hint="Спроси Мухтасиба про анкеты и жалобы. Имён и контактов он здесь не видит." /></section>
      </div>
    </div>
  );
}

// ===== the owner's side =====

/** Questions of the team in «Решить». */
export function DeskAsks({ asks, reload }: { asks: DeskAsk[]; reload: () => void }) {
  return <>{asks.map((a) => (
    <div key={a.id} className="hq-dec dsk-inask">
      <div className="hq-dec-h"><span className="dsk-av">{(a.name || '?').charAt(0).toUpperCase()}</span><b>{a.name} спрашивает</b><span className="hq-tag q">{stamp(a.created)}</span></div>
      {a.ref && <span className="dsk-ref">{a.ref.k === 'safir' ? 'Пост' : 'Никах'} · {a.ref.t || a.ref.id}</span>}
      <p>{a.body}</p>
      <Answer id={a.id} onDone={reload} />
    </div>
  ))}</>;
}

/** «Команда» → the person → «Чат и дела». */
export function MemberDesk({ email }: { email: string }) {
  const desk = useDesk(email);
  const [log, setLog] = useState<LogRow[] | null>(null);
  const [s, setS] = useState<SafirState | null>(() => hqPeek<SafirState>('safir'));
  const [refTo, setRef] = useState<DeskRef | null>(null);
  const loadLog = () => {
    teamJournal(500).then((x) => setLog((x ?? []).filter((r) => r.actor === email && ['safir', 'nikah', 'desk'].includes(r.kind)))).catch(() => setLog([]));
    hqLoad('safir', () => safirLoad(14), true).then(setS).catch(() => {});
  };
  useEffect(loadLog, [email]); // eslint-disable-line react-hooks/exhaustive-deps
  if (desk.err === 'nosql') return <p className="tiny">Чат и задачи появятся, когда запустим supabase/karina-hq.sql.</p>;
  const today = (log ?? []).filter((r) => dkey(r.at) === dkey(Date.now()));
  const week = (log ?? []).filter((r) => Date.parse(r.at) > Date.now() - 7 * 86400000);
  const idOf = (r: LogRow) => Number(/^#(\d+)/.exec(r.target)?.[1] || 0);
  const pub = new Set(week.filter((r) => r.kind === 'safir' && r.what.startsWith('публикация: ')).map(idOf));
  const undo = async (id: number) => { const r = await safirAct(id, 'back').catch(() => null); if (r?.r !== 'ok') alert('Не получилось: пост уже вышел или снят.'); loadLog(); };
  return (
    <div className="dsk-2 chat">
      <DeskChat desk={desk} member={email} refTo={refTo} clearRef={() => setRef(null)} />
      <div className="dsk-col">
        <section className="dsk-card">
          <h3>Сделано сегодня</h3>
          {!log ? <p className="tiny">Загружаю…</p> : !today.length ? <p className="tiny">Сегодня записей ещё нет.</p> : today.slice(0, 12).map((r) => {
            const id = r.kind === 'safir' ? idOf(r) : 0;
            const x = id ? s?.items.find((i) => i.id === id) : undefined;
            const topic = x?.topic || r.target.replace(/^#\d+ ?/, '');
            return (
              <div key={r.id} className="dsk-row log"><time>{hm(r.at)}</time><span>{r.what}{topic ? <><br /><small>{topic}</small></> : r.target ? ` ${r.target}` : ''}</span>
                {id > 0 && <button type="button" className="dsk-btn" onClick={() => setRef({ k: 'safir', id: String(id), t: topic })}>Написать</button>}
                {x?.status === 'sched' && r.what.startsWith('публикация: ') && <button type="button" className="dsk-btn r" onClick={() => undo(id)}>Снять</button>}
              </div>);
          })}
        </section>
        <DeskTasks desk={desk} member={email} title="Задачи" />
        <section className="dsk-card"><h3>За неделю</h3>
          {([['Постов на публикацию', pub.size], ['Решений по Никаху', week.filter((r) => r.kind === 'nikah').length], ['Вопросов тебе', (desk.d?.msgs ?? []).filter((m) => m.kind === 'ask' && Date.parse(m.created) > Date.now() - 7 * 86400000).length]] as [string, number][]).map(([t, n]) => <div key={t} className="dsk-row"><span>{t}</span><b>{n}</b></div>)}
        </section>
      </div>
    </div>
  );
}
