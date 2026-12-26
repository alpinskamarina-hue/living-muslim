import { useCallback, useEffect, useState } from 'react';
import { deskFile, deskFilesOn, deskVoice, ideaPing } from '../desk';
import { IDEA_ST, ideaAdd, ideaGet, ideaSay, ideaSeen, ideaSet, ideasGet, openIdea, setOpenIdea, type Idea, type IdeaMsg, type IdeaRow, type IdeaSt } from '../ideas';
import { DeskDoc, DeskPhoto, DeskVoice, Picked } from './DeskFiles';
import { Ic } from './LIcon';
import { ProgBar } from './Prog';
import { clockOf, useRecorder } from './recorder';
import { BIG, Clip, dkey, Mic, RecLine, stamp, Talk, tooBig } from './Talk';

// «Идеи» of Ильгиз and a person of the team (26.12.2026, supabase/desk-ideas.sql): the list, a new idea, one idea with its talk.

const dateText = (d: string, year = false) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const late = (x: { due: string | null; st: IdeaSt }) => Boolean(x.due && x.due < dkey(Date.now()) && (x.st === 'talk' || x.st === 'go'));
const St = ({ st }: { st: IdeaSt }) => <i className={`dsk-tag ${IDEA_ST[st][1]}`}>{IDEA_ST[st][0]}</i>;
const Who = ({ own, name }: { own: boolean; name: string }) => <i className={`dsk-av${own ? ' o' : ''}`} aria-hidden="true">{own ? 'И' : name.slice(0, 1).toUpperCase()}</i>;
const nAns = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'ответ' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'ответа' : 'ответов'}`;

function Mats({ top }: { top: IdeaRow['top'] }) {
  return <>{top.map((x) => { const m = { ...x, idea: true }; return x.att.k === 'voice' ? <div key={x.id} className="idea-v"><DeskVoice m={m} /></div> : x.att.k === 'photo' ? <DeskPhoto key={x.id} m={m} /> : <DeskDoc key={x.id} m={m} />; })}</>;
}

/** A new idea: words, voice, photos and documents, a date. What did not go stays in the form. */
function NewIdea({ member, onDone, onClose }: { member: string | null; onDone: (id: number) => void; onClose: () => void }) {
  const [t, setT] = useState('');
  const [body, setBody] = useState('');
  const [due, setDue] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [voices, setVoices] = useState<{ blob: Blob; sec: number; bars: number[] }[]>([]);
  const [can, setCan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState<{ t: string; f: number } | null>(null);
  const [err, setErr] = useState('');
  const [made, setMade] = useState(0); // the idea is saved already, only its files are left
  useEffect(() => { void deskFilesOn().then(setCan); }, []);
  const rec = useRecorder((blob, sec, bars) => setVoices((x) => [...x, { blob, sec, bars }].slice(0, 3)), 1200);
  const add = (l: FileList | null) => {
    const all = [...(l ?? [])], big = all.filter(tooBig), ok = all.filter((f) => !big.includes(f));
    setErr(big.length ? BIG(big) : files.length + ok.length > 8 ? 'К одной идее сразу можно приложить 8 файлов.' : '');
    setFiles((x) => [...x, ...ok].slice(0, 8));
  };
  const has = Boolean(t.trim() || body.trim() || voices.length || files.length);
  const save = async () => {
    if (busy || !has) return;
    setBusy(true); setErr('');
    let id = made;
    if (!id) {
      // no name: the first words, or what it is made of
      const name = t.trim() || body.trim().split('\n')[0].slice(0, 80) || (voices.length ? 'Идея голосом' : files[0].name.slice(0, 80));
      const r = await ideaAdd(member, name, body, due);
      if (!r?.id) { setBusy(false); setErr(r?.error === 'many' ? 'Сегодня идей уже очень много. Продолжи завтра.' : 'Не сохранилось. Проверь связь и попробуй ещё раз.'); return; }
      id = r.id; setMade(id);
    }
    const n = voices.length + files.length;
    let k = 0, e = '', vs = voices, fs = files;
    const prog = () => { const label = n > 1 ? `Загружаю ${k + 1} из ${n}` : 'Загружаю материал'; setUp({ t: label, f: 0 }); return { up: (f: number) => setUp({ t: label, f }) }; };
    for (const v of voices) { e = await deskVoice({ idea: id, top: true }, v.blob, v.sec, v.bars, prog()); if (e) break; k++; vs = vs.slice(1); setVoices(vs); }
    if (!e) for (const f of files) { e = await deskFile({ idea: id, top: true }, f, '', prog()); if (e) { e = `${f.name}: ${e}`; break; } k++; fs = fs.slice(1); setFiles(fs); }
    setUp(null); setBusy(false);
    if (e) { setErr(`Идея сохранена, но материал не загрузился. ${e}`); return; }
    void ideaPing(id);
    onDone(id);
  };
  return (
    <section className="dsk-card idea-new">
      <h3>Новая идея<button type="button" className="dsk-x" aria-label="Закрыть" disabled={busy} onClick={() => { if (made) { void ideaPing(made); onDone(made); } else if (!has || confirm('Закрыть без сохранения?')) onClose(); }}>✕</button></h3>
      <input value={t} maxLength={200} autoFocus disabled={Boolean(made)} placeholder="Идея в двух словах" aria-label="Название идеи" onChange={(e) => setT(e.target.value)} />
      {rec.rec ? <RecLine rec={rec} what="приложить" /> : <textarea value={body} rows={3} maxLength={4000} disabled={Boolean(made)} placeholder="Расскажи подробнее: текстом, голосом или приложи материал" aria-label="Подробнее" onChange={(e) => setBody(e.target.value)} />}
      {voices.length > 0 && <div className="dsk-picked">{voices.map((v, i) => <span key={i}><Ic e="mic" /><b>Голосовое, {clockOf(v.sec)}</b><button type="button" aria-label="Удалить запись" disabled={busy} onClick={() => setVoices((x) => x.filter((_, j) => j !== i))}>✕</button></span>)}</div>}
      {files.length > 0 && <Picked files={files} drop={(i) => { if (!busy) setFiles((x) => x.filter((_, j) => j !== i)); }} />}
      {up && <ProgBar frac={up.f} left={up.t} />}
      <div className="idea-foot">
        {can && !rec.rec && <Clip off={busy} add={add} />}
        {can && rec.supported && !rec.rec?.locked && <Mic rec={rec} off={busy || voices.length > 2} />}
        {rec.rec?.locked && <><button type="button" className="dsk-btn" onClick={() => rec.stop(true)}>Отменить</button><button type="button" className="dsk-btn n" onClick={() => rec.stop(false)}>Приложить запись</button></>}
        {!rec.rec && <><label className="idea-date">Выполнить к <input type="date" value={due} disabled={Boolean(made)} min={dkey(Date.now())} onChange={(e) => setDue(e.target.value)} /></label>
          <button type="button" className="dsk-btn n big" disabled={busy || !has} onClick={() => void save()}>{busy ? '…' : made ? 'Загрузить ещё раз' : 'Добавить идею'}</button></>}
      </div>
      {rec.msg && <p className="hqx-err">{rec.msg}</p>}
      {err && <p className="hqx-err">{err}</p>}
    </section>
  );
}

function IdeaPage({ id, sup, name, back, onNews }: { id: number; sup: boolean; name: string; back: () => void; onNews: () => void }) {
  const [x, setX] = useState<Idea | null | undefined>(undefined);
  const [net, setNet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ t: string; body: string } | null>(null);
  const [day, setDay] = useState<string | null>(null); // the date being changed
  const load = useCallback(async () => {
    try {
      const i = await ideaGet(id);
      setX(i && { ...i, msgs: i.msgs.map((m) => ({ ...m, idea: true })) }); setNet(false);
      if (i) { await ideaSeen(id); onNews(); }
    } catch { setNet(true); }
  }, [id, onNews]);
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 15000); return () => clearInterval(t); }, [load]);
  const Back = <button type="button" className="dsk-btn" onClick={back}>‹ Все идеи</button>;
  if (x === undefined) return <>{Back}<p className="tiny">{net ? 'Нет связи. Попробую ещё раз сам.' : 'Загружаю…'}</p></>;
  if (!x) return <>{Back}<p className="tiny">Этой идеи уже нет.</p></>;
  const set = async (act: IdeaSt | 'due' | 'edit', v?: Record<string, unknown>) => {
    setBusy(true);
    const ok = await ideaSet(id, act, v);
    setBusy(false);
    if (!ok) alert('Не сохранилось. Обнови страницу и попробуй ещё раз.');
    else { setEdit(null); setDay(null); }
    await load();
  };
  const del = async () => {
    if (!confirm(`Удалить идею «${x.t}» вместе с обсуждением и файлами? Вернуть её будет нельзя.`)) return;
    if (await ideaSet(id, 'del')) back(); else alert('Не получилось удалить.');
  };
  const mine = x.own === sup, who = x.own ? 'Ильгиз' : name;
  const Btn = ({ st, cls = '', t }: { st: IdeaSt; cls?: string; t: string }) => (x.st === st ? null : <button type="button" className={`dsk-btn ${cls}`} disabled={busy} onClick={() => void set(st)}>{t}</button>);
  return (
    <>
      {Back}
      <div className="idea-2">
        <section className="dsk-card idea-one">
          <div className="idea-h"><Who own={x.own} name={name} /><small>{who} · {stamp(x.created)}</small><St st={x.st} /></div>
          {edit ? <div className="dsk-add"><input value={edit.t} maxLength={200} aria-label="Название идеи" onChange={(e) => setEdit({ ...edit, t: e.target.value })} /><textarea value={edit.body} rows={4} maxLength={4000} aria-label="Подробнее" onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
            <span><button type="button" className="dsk-btn n" disabled={busy || !edit.t.trim()} onClick={() => void set('edit', edit)}>Сохранить</button><button type="button" className="dsk-btn" onClick={() => setEdit(null)}>Отмена</button></span></div>
            : <><h2>{x.t}</h2>{x.body && x.body !== x.t && <p>{x.body}</p>}</>}
          <Mats top={x.top} />
          {!edit && (mine || sup) && <span className="idea-ed">{mine && <button type="button" className="link-btn" onClick={() => setEdit({ t: x.t, body: x.body })}>Изменить</button>}<button type="button" className="link-btn" onClick={() => void del()}>Удалить</button></span>}
          <h3 className="idea-talk">Обсуждение</h3>
          <Talk msgs={x.msgs} sup={sup} name={name} to={{ idea: id }} idea reload={load} say={(t, re) => ideaSay(id, t, re)} ph="Ответить по этой идее…"
            empty="Здесь обсуждаете только эту идею: словами, голосом, можно приложить фото и документы."
            line={(m) => ((m as IdeaMsg).k === 'sys' ? <p className="idea-sys">{m.own ? 'Ильгиз' : name}: {m.body} · {stamp(m.created)}</p> : null)} />
        </section>
        <div className="dsk-col idea-side">
          <section className="dsk-card"><h3>Решение</h3>
            {sup ? <><Btn st="go" cls="g big" t={x.st === 'done' ? 'Вернуть в работу' : '✓ Берём в работу'} />
              <p className="tiny">{x.st === 'go' ? `Идея стоит в задачах: ${name}.` : x.st === 'done' ? 'Идея выполнена.' : `Идея сама станет задачей: ${name}${x.due ? ', с этим сроком' : ''}.`}</p>
              <span className="dsk-btns"><Btn st="later" t="Отложить" /><Btn st="done" t="Готово" />{x.st !== 'talk' && <Btn st="talk" t="Снова обсудить" />}</span></>
              : x.st === 'go' ? <><p className="tiny">Ильгиз взял идею в работу. Она стоит в твоих задачах.</p><Btn st="done" cls="g" t="✓ Готово" /></>
                : <p className="tiny">{x.st === 'talk' ? 'Обсуждаете. Берёт идею в работу Ильгиз.' : x.st === 'later' ? 'Ильгиз отложил идею. Обсуждать её можно дальше.' : 'Идея выполнена.'}</p>}
          </section>
          <section className="dsk-card"><h3>К какому числу</h3>
            {day === null ? <div className={`idea-due${late(x) ? ' late' : ''}`}><Ic e="due" /><b>{x.due ? dateText(x.due, true) : 'Без срока'}</b><button type="button" className="link-btn" onClick={() => setDay(x.due ?? '')}>{x.due ? 'изменить' : 'поставить'}</button></div>
              : <div className="dsk-add"><input type="date" value={day} autoFocus min={dkey(Date.now())} aria-label="Срок" onChange={(e) => setDay(e.target.value)} />
                <span><button type="button" className="dsk-btn n" disabled={busy || !day || day === x.due} onClick={() => void set('due', { due: day })}>Сохранить</button>{x.due && <button type="button" className="dsk-btn" disabled={busy} onClick={() => void set('due', { due: null })}>Убрать срок</button>}<button type="button" className="dsk-btn" onClick={() => setDay(null)}>Отмена</button></span></div>}
            <p className="tiny">{late(x) ? 'Срок прошёл. ' : ''}Срок можете менять вы оба. За день до него придёт напоминание.</p>
          </section>
        </div>
      </div>
    </>
  );
}

/** member: whose room (the owner); null: my own (a person of the team). */
export function Ideas({ member, name, onNews }: { member: string | null; name: string; onNews: () => void }) {
  const sup = member !== null;
  const [list, setList] = useState<IdeaRow[] | null>(null);
  const [net, setNet] = useState(false);
  const [cur, setCur] = useState(openIdea);
  const [add, setAdd] = useState(false);
  const [f, setF] = useState<IdeaSt | ''>('');
  const load = useCallback(async () => { try { setList((await ideasGet(member)) ?? []); setNet(false); } catch { setNet(true); } }, [member]);
  const open = (id: number) => { setCur(id); setOpenIdea(id); window.scrollTo(0, 0); };
  useEffect(() => {
    if (cur) return undefined;
    void load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 20000);
    return () => clearInterval(t);
  }, [load, cur]);
  useEffect(() => () => setOpenIdea(0), []); // leaving the tab closes the idea
  if (cur) return <IdeaPage key={cur} id={cur} sup={sup} name={name} back={() => open(0)} onNews={onNews} />;
  const n = (st: IdeaSt) => (list ?? []).filter((x) => x.st === st).length;
  const shown = (list ?? []).filter((x) => !f || x.st === f);
  return (
    <>
      <div className="idea-bar">
        <div className="hqx-chips">{([['', 'Все'], ...Object.entries(IDEA_ST).map(([k, v]) => [k, v[0]])] as [IdeaSt | '', string][]).map(([k, l]) => { const c = k ? n(k) : (list ?? []).length; return <button key={k} type="button" className={`hqx-chip${f === k ? ' on' : ''}`} aria-pressed={f === k} onClick={() => setF(k)}>{l}{c > 0 ? ` · ${c}` : ''}</button>; })}</div>
        {!add && <button type="button" className="dsk-btn n big" onClick={() => setAdd(true)}>+ Идея</button>}
      </div>
      {add && <NewIdea member={member} onClose={() => setAdd(false)} onDone={() => { setAdd(false); setF(''); void load(); }} />}
      {net && <p className="tiny">Нет связи. Попробую ещё раз сам.</p>}
      {!list ? !net && <p className="tiny">Загружаю…</p> : !shown.length && !add && <section className="dsk-card"><p>{f ? 'Таких идей нет.' : 'Идей пока нет.'}</p>{!f && <p className="tiny">Добавляете вы оба: словами, голосом или файлом. Потом каждую обсуждаете отдельно.</p>}</section>}
      <div className="idea-list">{shown.map((x) => (
        <article key={x.id} className={`dsk-card idea-c${x.new ? ' new' : ''}`} onClick={(e) => { if (!(e.target as Element).closest('button, .dsk-wave, .dsk-view')) open(x.id); }}>
          <div className="idea-h"><Who own={x.own} name={name} /><small>{x.own ? 'Ильгиз' : name} · {stamp(x.created)}</small>{x.new && <em className="dsk-n">новое</em>}<St st={x.st} /></div>
          <button type="button" className="idea-t" onClick={() => open(x.id)}>{x.t}</button>
          {x.body && x.body !== x.t && <p className="idea-p">{x.body}</p>}
          <Mats top={x.top.slice(0, 2)} />
          <div className="idea-m">{x.due && <span className={late(x) ? 'late' : 'due'}><Ic e="due" /> {late(x) ? 'срок был' : 'до'} {dateText(x.due)}</span>}<span><Ic e="chat" /> {x.n ? nAns(x.n) : 'ответов нет'}</span>{x.top.length > 2 && <span>ещё материалов: {x.top.length - 2}</span>}</div>
        </article>))}
      </div>
    </>
  );
}
