import { useState } from 'react';
import { TeamFace } from './TeamFace';
import { agentOf, type AgentId } from '../hq';
import {
  GUARDS, GUARD_SPANS, MAX_GUARD_MS, PAUSABLE, SPANS, STOPS, pauseAutoSet, pauseLine, pauseSet, pausedOf, switchOnState, acc, usd, weekUsd, whenRu,
  type PauseData, type PauseEntry,
} from '../teamPause';

// «Штаб» → «Команда»: пауза и выключение помощников (07.12.2026, макет /mnt/project-files/team-pause/mockup.png).
// PauseSheet = screens 2–3 (срок, что остановится, предупреждение для Хакима/Мухтасиба/Хадиджи), PauseBand = screen 4
// (полоса в комнате), PausePanel = screen 5 (вся команда, автопауза, журнал). Logic: src/teamPause.ts, api/_pause.js.

const nowIso = () => new Date().toISOString();
const nameOf = (id: string) => { try { return agentOf(id as AgentId).name; } catch { return id; } };

/** The small button on a row of «Команда»: ❚❚ (pause) or ▶ (switch on). */
export function PauseKey({ id, d, onPause, onDone }: { id: AgentId; d: PauseData | null; onPause: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  if (!d || !PAUSABLE.has(id)) return null;
  const p = pausedOf(d, id);
  if (!p) return <button type="button" className="tpz-key" onClick={onPause} aria-label={`Пауза: ${nameOf(id)}`}>❚❚</button>;
  return (
    <button type="button" className="tpz-key on" disabled={busy} aria-label={`Включить: ${nameOf(id)}`}
      onClick={() => { setBusy(true); pauseSet(id, switchOnState(p), `Включил ${acc(id, nameOf(id))}`, d).then(onDone).catch(() => alertSoft()).finally(() => setBusy(false)); }}>▶</button>
  );
}

function alertSoft() { try { window.alert('Не получилось, попробуй ещё раз'); } catch { /* */ } }

/** Bottom sheet: how long, what stops, what stays, «Выключить совсем». */
export function PauseSheet({ id, d, onClose, onDone }: { id: AgentId; d: PauseData | null; onClose: () => void; onDone: () => void }) {
  const guard = GUARDS.has(id);
  const spans = SPANS.filter((s) => !guard || GUARD_SPANS.includes(s.k));
  const [k, setK] = useState(guard ? '1d' : '7d');
  const [date, setDate] = useState(() => { const t = new Date(Date.now() + 3 * 86400000); return t.toISOString().slice(0, 10); });
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState('');
  const a = agentOf(id);
  const span = spans.find((s) => s.k === k) ?? spans[0];
  let until: string | null = null;
  if (span.k === 'date') { const t = new Date(`${date}T09:00:00`); until = Number.isNaN(t.getTime()) ? null : t.toISOString(); }
  else if (span.ms) until = new Date(Date.now() + span.ms).toISOString();
  const tooLong = guard && (!until || Date.parse(until) - Date.now() > MAX_GUARD_MS + 60000);
  const badDate = span.k === 'date' && (!until || Date.parse(until) < Date.now() + 30 * 60000);
  const w = weekUsd(d, id);
  const stops = STOPS[id];
  const go = (state: PauseEntry, what: string) => {
    setBusy(true); setErr('');
    pauseSet(id, state, what, d).then(() => { onDone(); onClose(); }).catch(() => setErr('Не получилось сохранить, попробуй ещё раз')).finally(() => setBusy(false));
  };
  const pause = () => go({ mode: 'pause', until, at: nowIso(), by: 'owner' }, `Поставил ${acc(id, a.name)} на паузу ${until ? `до ${whenRu(until)}` : 'до включения'}`);
  const off = () => { if (guard && !sure) { setSure(true); return; } go({ mode: 'off', until: null, at: nowIso(), by: 'owner' }, `Выключил ${acc(id, a.name)}`); };
  return (
    <div className="tpz-wrap" role="dialog" aria-modal="true" aria-label={`${a.name} на паузу`}>
      <button type="button" className="tpz-shade" aria-label="Закрыть" onClick={onClose} />
      <div className="tpz-sheet">
        <i className="tpz-grab" />
        <div className="tpz-head"><TeamFace id={id} size={44} /><span><b>{a.name} на паузу</b><small>{a.role}</small></span></div>
        {guard && (
          <p className="tpz-warn"><b>Осторожно: {id === 'hakim' ? 'без него никто не следит, работает ли сайт.' : id === 'muhtasib' ? 'без него жалобы никто не смотрит.' : 'без неё сводок не будет.'}</b><br />
            {id === 'muhtasib' ? 'Новые жалобы, анкеты Никаха, гиды и халяль ждут тебя во «Вручную». ' : id === 'khadija' ? 'Помощники будут писать тебе напрямую, каждый сам. ' : 'Сломанное ты увидишь только сам или от людей. '}
            Поэтому пауза не дольше 7 дней.</p>
        )}
        <div className="tpz-sec">На сколько</div>
        <div className="tpz-chips">
          {spans.filter((s) => s.k !== 'open').map((s) => <button key={s.k} type="button" aria-pressed={k === s.k} onClick={() => setK(s.k)}>{s.t}</button>)}
        </div>
        {!guard && <div className="tpz-chips one"><button type="button" aria-pressed={k === 'open'} onClick={() => setK('open')}>До включения (пока сам не нажмёшь ▶)</button></div>}
        {span.k === 'date' && <label className="tpz-date">До <input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} /> в 09:00</label>}
        {stops && (
          <div className="tpz-stop">
            <span className="x">Остановится:</span> {stops[0]}.<br />
            <span className="k">Останется:</span> {stops[1]}. Ничего не удаляется.
            {w > 0 && <small>ИИ за 7 дней: {usd(w)} → на паузе $0.</small>}
          </div>
        )}
        <p className="tiny">{until ? <>Вернётся сам <b>{whenRu(until)}</b>. {Date.parse(until) - Date.now() > 26 * 3600000 ? 'За сутки до этого Хадиджа спросит, продлить ли.' : 'Хадиджа скажет, когда вернётся.'}</> : 'Сам не вернётся: включишь кнопкой ▶.'}</p>
        {err && <p className="tpz-err">{err}</p>}
        <button type="button" className="tpz-btn a" disabled={busy || tooLong || badDate} onClick={pause}>❚❚ {guard ? 'Всё равно поставить' : 'Поставить на паузу'}{span.on ? ` ${span.on}` : ''}</button>
        {tooLong && <p className="tiny">Здесь пауза не дольше 7 дней.</p>}
        <button type="button" className="tpz-btn r" disabled={busy} onClick={off}>{sure ? `Да, выключить ${a.name} совсем` : 'Выключить совсем'}</button>
        {sure && <p className="tiny">Выключенный не вернётся сам. Хадиджа раз в неделю напомнит.</p>}
        <button type="button" className="tpz-btn o" onClick={onClose}>Не надо</button>
      </div>
    </div>
  );
}

/** Screen 4: the band on top of a paused assistant's room. */
export function PauseBand({ id, d, onDone, onPause }: { id: AgentId; d: PauseData | null; onDone: () => void; onPause: () => void }) {
  const [busy, setBusy] = useState(false);
  const p = pausedOf(d, id);
  if (!p || !d) return null;
  const a = agentOf(id);
  const act = (state: PauseEntry | null, what: string) => { setBusy(true); pauseSet(id, state, what, d).then(onDone).catch(alertSoft).finally(() => setBusy(false)); };
  const plusWeek = () => {
    const base = p.until && Date.parse(p.until) > Date.now() ? Date.parse(p.until) : Date.now();
    let until = new Date(base + 7 * 86400000).toISOString();
    if (GUARDS.has(id) && Date.parse(until) - Date.now() > MAX_GUARD_MS) until = new Date(Date.now() + MAX_GUARD_MS).toISOString();
    act({ ...p, mode: 'pause', until, warned: undefined, at: p.at || nowIso() }, `Продлил паузу: ${a.name}, до ${whenRu(until)}`);
  };
  return (
    <div className={`tpz-band${p.mode === 'off' ? ' off' : ''}`}>
      <b>{p.mode === 'off' ? '○ ' : '❚❚ '}{a.name}: {pauseLine(p)}</b>
      <small>{p.by === 'auto' ? 'поставил автоматически' : 'поставил ты'}, {whenRu(p.at)} · не работает и не тратит</small>
      <div className="tpz-acts">
        <button type="button" className="p" disabled={busy} onClick={() => act(switchOnState(p), `Включил ${acc(id, a.name)}`)}>▶ Включить сейчас</button>
        {p.mode === 'pause' && <button type="button" disabled={busy} onClick={plusWeek}>+ неделя</button>}
        {p.mode === 'pause' ? <button type="button" className="n" disabled={busy} onClick={onPause}>Изменить</button> : null}
      </div>
    </div>
  );
}

/** Screen 1 top line: who works, who sleeps, and what the model cost this week. */
export function PauseSummary({ d, ids }: { d: PauseData | null; ids: AgentId[] }) {
  if (!d) return null;
  const ps = ids.map((i) => pausedOf(d, i));
  const off = ps.filter((p) => p?.mode === 'off').length;
  const paused = ps.filter((p) => p && p.mode !== 'off').length;
  const week = Object.values(d.week || {}).reduce((s, x) => s + Number(x || 0), 0);
  return (
    <div className="tpz-sum">
      Работают <b>{ids.length - off - paused}</b> · на паузе <b>{paused}</b> · выключен{off === 1 ? '' : 'о'} <b>{off}</b>
      {d.v2 && week > 0 && <><br />ИИ за 7 дней: <b>{usd(week)}</b></>}
    </div>
  );
}

/** Screen 5: the whole team at once, the automatic rules, the log. */
export function PausePanel({ d, ids, onDone }: { d: PauseData | null; ids: AgentId[]; onDone: () => void }) {
  const [k, setK] = useState<'1d' | '7d' | 'open'>('7d');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!d) return null;
  const awake = ids.filter((i) => PAUSABLE.has(i) && !pausedOf(d, i));
  const sleeping = ids.filter((i) => pausedOf(d, i)?.mode === 'pause');
  const all = async () => {
    setBusy(true); setMsg('');
    // one by one: the data each call merges into grows (fallback before the SQL)
    let cur = d;
    try {
      for (const i of awake) {
        if (i === 'hakim') continue; // Хаким keeps watching the site unless paused by hand
        const until = k === 'open' ? null : new Date(Date.now() + (k === '1d' ? 1 : 7) * 86400000).toISOString();
        const st: PauseEntry = { mode: 'pause', until, at: nowIso(), by: 'owner', why: 'all' };
        await pauseSet(i, st, `Пауза всей команде: ${agentOf(i).name}`, cur);
        cur = { ...cur, pause: { ...cur.pause, [i]: st }, log: [{ at: st.at, agent: i, what: `Пауза всей команде: ${agentOf(i).name}`, by: 'owner' }, ...cur.log] };
      }
      onDone();
    } catch { setMsg('Не всех получилось, попробуй ещё раз'); } finally { setBusy(false); }
  };
  const wakeAll = async () => {
    setBusy(true); setMsg('');
    let cur = d;
    try {
      for (const i of sleeping) {
        await pauseSet(i, switchOnState(cur.pause[i]), `Включил ${acc(i, agentOf(i).name)}`, cur);
        const pause = { ...cur.pause }; delete pause[i]; cur = { ...cur, pause };
      }
      onDone();
    } catch { setMsg('Не всех получилось, попробуй ещё раз'); } finally { setBusy(false); }
  };
  const money = d.auto.money !== false;
  const cap = Number(d.auto.cap || 0);
  const setAuto = (p: { money?: boolean; cap?: number }) => { setBusy(true); pauseAutoSet(p, d).then(onDone).catch(alertSoft).finally(() => setBusy(false)); };
  return (
    <div className="tpz-panel">
      <div className="hq-sec"><span>Вся команда</span></div>
      <div className="tpz-stop"><b>❚❚ Пауза всей команде</b><br />Все разом, например в отпуск или когда кончаются деньги на ИИ. Хаким остаётся следить за сайтом, если не поставишь его отдельно.</div>
      <div className="tpz-chips">
        {([['1d', '1 день'], ['7d', 'Неделя'], ['open', 'До включения']] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={k === v} onClick={() => setK(v)}>{t}</button>)}
      </div>
      <button type="button" className="tpz-btn a" disabled={busy || awake.filter((i) => i !== 'hakim').length === 0} onClick={all}>Поставить всех на паузу</button>
      {sleeping.length > 1 && <button type="button" className="tpz-btn o" disabled={busy} onClick={wakeAll}>▶ Включить всех на паузе ({sleeping.length})</button>}
      {msg && <p className="tpz-err">{msg}</p>}
      <div className="hq-sec"><span>Автоматически</span></div>
      <label className="tpz-sw"><span>Пауза, если кончились деньги на ИИ<small>Ставит всех, кроме Хакима и Хадиджи, и сразу пишет тебе. Включишь после пополнения.</small></span>
        <input type="checkbox" checked={money} disabled={busy} onChange={(e) => setAuto({ money: e.target.checked })} /></label>
      <label className="tpz-sw"><span>Предел расходов помощника в день<small>{cap > 0 ? `Больше $${cap} за день → пауза до утра, сообщение от Хадиджи.` : 'Выключено.'}</small></span>
        <select value={String(cap)} disabled={busy} onChange={(e) => setAuto({ cap: Number(e.target.value) })}>
          <option value="0">нет</option><option value="0.5">$0,50</option><option value="1">$1</option><option value="2">$2</option><option value="5">$5</option>
        </select></label>
      <div className="hq-sec"><span>Журнал пауз</span>{!d.v2 && <i>полный журнал после запуска SQL</i>}</div>
      {d.log.length === 0 && <p className="tiny">Пока ни одной паузы.</p>}
      {d.log.slice(0, 12).map((l, i) => (
        <div key={i} className="tpz-log">{l.what}<small>{whenRu(l.at)}{l.by === 'auto' ? ' · сам' : ''}</small></div>
      ))}
    </div>
  );
}
