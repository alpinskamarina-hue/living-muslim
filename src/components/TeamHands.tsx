// «Руки» в Команде (20.12.2026, макет /mnt/project-files/team-hands экраны 2–4): what each assistant of the first
// wave does by itself (green, can be undone), what it prepares for the owner's button (yellow), what it never does
// (grey); a switch on every hand; the journal of steps with «Откатить» for 24 hours. Also the «Применить» card of
// «Решить» and the steps under a task.
import { useEffect, useState } from 'react';
import { AGENTS } from '../hq';
import { HANDS, NEVER, HAND_AGENTS, handOn, handsLoad, handsOp, canUndo, actTime, undoLabel, type HandAgent, type HandsState, type TeamAct, type HandsCfg } from '../hands';
import { TeamFace } from './TeamFace';

const nameOf = (id: string) => AGENTS.find((a) => a.id === id)?.name || id;

function Switch({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`hnd-sw${on ? ' on' : ''}`} onClick={() => set(!on)}><i /></button>;
}

function JournalRow({ a, reload }: { a: TeamAct; reload: () => void }) {
  const [ask, setAsk] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const undo = async () => {
    setBusy(true);
    const r = await handsOp({ act: 'undo', id: a.id, why });
    setBusy(false);
    if (r.error) { setErr(r.error === 'late' ? 'Прошло больше 24 часов.' : r.text || 'Откатить не получилось.'); return; }
    setAsk(false); reload();
  };
  const st = a.status === 'wait' ? 'ждёт тебя' : a.status === 'undone' ? 'откачено тобой' : a.status === 'applied' ? 'применено' : a.status === 'manual' ? 'вставить вручную' : a.status === 'no' ? 'не надо' : a.status === 'fail' ? 'ошибка' : '';
  return (
    <div className={`hnd-row ${a.status}`}>
      <div className="hnd-row-t">
        <TeamFace id={a.agent} size={20} />
        <span><b>{actTime(a.at)} · {a.title}</b>{a.note && <small>{a.note}</small>}</span>
        {canUndo(a) && !ask ? <button type="button" className="hnd-undo" onClick={() => setAsk(true)}>{undoLabel(a.kind)}</button> : st && <em>{st}</em>}
      </div>
      {ask && (
        <div className="hnd-ask">
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Почему? Станет уроком помощнику (можно пусто)" maxLength={300} />
          <button type="button" className="hnd-p" disabled={busy} onClick={() => void undo()}>{busy ? 'Минуту…' : undoLabel(a.kind)}</button>
          <button type="button" className="link-btn" onClick={() => setAsk(false)}>Отмена</button>
          {err && <small className="hnd-err">{err}</small>}
        </div>
      )}
    </div>
  );
}

export function TeamHands({ openRoom }: { openRoom?: (id: HandAgent) => void }) {
  const [s, setS] = useState<HandsState | null>(null);
  const [miss, setMiss] = useState(false);
  const [who, setWho] = useState<HandAgent>('safir');
  const [week, setWeek] = useState(false);
  const load = () => handsLoad(7).then((x) => { setS(x); setMiss(!x); }).catch((e) => { if (String(e?.message) === 'nosql') setMiss(true); });
  useEffect(() => { void load(); }, []);
  const cfg: HandsCfg = s?.cfg || {};
  const set = async (patch: HandsCfg) => {
    const next = { off: { ...cfg.off, ...patch.off }, tool: { ...cfg.tool, ...patch.tool } };
    setS((p) => (p ? { ...p, cfg: next } : p));
    const r = await handsOp({ act: 'set', cfg: next });
    if (r.cfg) setS((p) => (p ? { ...p, cfg: r.cfg as HandsCfg } : p));
  };
  const hands = HANDS[who];
  const allOn = !cfg.off?.[who];
  const day = Date.now() - 86400000;
  const list = (s?.list || []).filter((a) => week || Date.parse(a.at) > day);
  const sec = (risk: 'auto' | 'wait' | 'read') => hands.filter((h) => h.risk === risk);
  return (
    <div className="hnd">
      <p className="tiny hnd-lead">Помощники решают задачу шагами: посмотрел → сделал своими руками → проверил → итог. До 4 шагов и до $0,10 на задачу. Всё, что видят люди, ждёт твою кнопку.</p>
      {miss && <p className="hq-note">Журнал ещё не включён: нужен один SQL (team-hands.sql). Пока он не запущен, помощники отвечают как раньше.</p>}
      <div className="hnd-who">
        {HAND_AGENTS.map((a) => <button key={a} type="button" className={a === who ? 'on' : ''} onClick={() => setWho(a)}><TeamFace id={a} size={26} /><small>{nameOf(a)}</small></button>)}
      </div>
      <section className="hnd-card">
        <div className="hnd-card-h">
          <TeamFace id={who} size={34} />
          <span><b>{nameOf(who)}</b><small>{hands.length} рук · до 4 шагов на задачу</small></span>
          <Switch on={allOn} label="Все руки" set={(v) => void set({ off: { [who]: !v } })} />
        </div>
        {sec('read').length > 0 && <>
          <h5 className="hnd-h g">Смотрит сам</h5>
          {sec('read').map((h) => <div key={h.name} className="hnd-hand g"><span>{h.ru}</span><small>только смотрит</small></div>)}
        </>}
        {sec('auto').length > 0 && <>
          <h5 className="hnd-h g">Делает сам, можно откатить</h5>
          {sec('auto').map((h) => <div key={h.name} className="hnd-hand g"><span>{h.ru}</span><Switch on={allOn && handOn(cfg, who, h.name)} label={h.ru} set={(v) => void set({ tool: { [`${who}.${h.name}`]: v } })} /></div>)}
        </>}
        {sec('wait').length > 0 && <>
          <h5 className="hnd-h y">Готовит, ты нажимаешь</h5>
          {sec('wait').map((h) => <div key={h.name} className="hnd-hand y"><span>{h.ru}<small>«было / стало» в «Решить», кнопка «Применить»</small></span><Switch on={allOn && handOn(cfg, who, h.name)} label={h.ru} set={(v) => void set({ tool: { [`${who}.${h.name}`]: v } })} /></div>)}
        </>}
        <h5 className="hnd-h n">Не может</h5>
        <div className="hnd-hand n"><span>{NEVER[who].join(', ')}</span></div>
        {openRoom && <button type="button" className="link-btn" onClick={() => openRoom(who)}>Комната {nameOf(who)} ›</button>}
      </section>
      <section className="hnd-card">
        <div className="hnd-tabs"><button type="button" className={week ? '' : 'on'} onClick={() => setWeek(false)}>Сегодня</button><button type="button" className={week ? 'on' : ''} onClick={() => setWeek(true)}>Неделя</button></div>
        {!list.length && <p className="tiny">{s ? 'Пока шагов нет. Они появятся, когда помощник возьмёт задачу.' : 'Загружаю…'}</p>}
        {list.map((a) => <JournalRow key={a.id} a={a} reload={() => void load()} />)}
        <p className="tiny hnd-learn">Если откатил и написал почему, помощник получает это как урок в «Обучение»: в следующий раз сделает иначе.</p>
      </section>
    </div>
  );
}
