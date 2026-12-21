// «Каналы» в Команде (14.12.2026, макет /mnt/project-files/channel-owners экран 1): every outside channel of
// Living Muslim, its owner among the assistants and what is open on it now (letters Амин passed on, waiting or in work).
import { CHANNELS, type Channel } from '../channels';
import { AGENTS, type AgentId } from '../hq';
import type { RsTask } from '../rashid';
import { tkWhen } from '../teamTasks';
import { TeamFace } from './TeamFace';

const nameOf = (id: string) => AGENTS.find((a) => a.id === id)?.name || id;

export function chanState(c: Channel, tasks: RsTask[], now = Date.now()) {
  const mine = tasks.filter((y) => y.chan === c.id);
  const open = mine.filter((y) => y.st === 'ok' || y.st === 'took');
  const stuck = open.filter((y) => now - Date.parse(y.sent || y.at) > 2 * 86400000);
  const last = mine[0];
  if (stuck.length) return { cls: 'no', t: `${Math.floor((now - Date.parse(stuck[0].sent || stuck[0].at)) / 86400000)} дн. без движения`, last };
  if (open.length) return { cls: 'w', t: open.some((y) => y.ans) ? 'в работе' : 'письмо ждёт ответа', last };
  return { cls: 'ok', t: last ? 'разобрано' : 'тихо', last };
}

export function TeamChannels({ tasks, openRoom }: { tasks: RsTask[]; openRoom: (id: AgentId) => void }) {
  const owners = [...new Set(CHANNELS.map((c) => c.owner))];
  const st = CHANNELS.map((c) => chanState(c, tasks));
  const n = (cls: string) => st.filter((x) => x.cls === cls).length;
  return <div className="chn">
    <p className="tiny chn-lead">У каждого канала свой хозяин. Амин отдаёт ему письма по каналу, хозяин отвечает сам и подсказывает соседям.</p>
    <div className="chn-kp"><div><b>{CHANNELS.length}</b><small>каналов</small></div><div className="w"><b>{n('w')}</b><small>ждут</small></div><div className="r"><b>{n('no')}</b><small>зависло</small></div><div><b>{owners.length}</b><small>хозяев</small></div></div>
    {owners.map((o) => <section key={o} className="chn-sec">
      <h4><TeamFace id={o} size={22} /> {nameOf(o)}</h4>
      {CHANNELS.filter((c) => c.owner === o).map((c) => { const s = chanState(c, tasks); return (
        <button key={c.id} type="button" className="chn-row" onClick={() => openRoom(c.owner)}>
          <span><b>{c.name}</b><small>{c.help.length ? `помогают ${c.help.map(nameOf).join(', ')}` : 'сам'}{s.last ? ` · письмо ${tkWhen(s.last.sent || s.last.at)}` : ''}</small></span>
          <em className={`chn-st ${s.cls}`}>{s.t}</em>
        </button>); })}
    </section>)}
  </div>;
}
