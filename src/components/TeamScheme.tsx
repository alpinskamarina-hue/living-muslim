// «Команда» → «Схема» (09.12.2026, разбор команды, макет /mnt/project-files/team-structure/mockup.png экран 1 утверждён):
// who reports to whom. Хадиджа is the head of the staff (sees all 11, approves nothing herself), Хаким is the only way
// to Claude, Хазин sees the money of everyone; the two departments have no middle boss and work by «Связи».
// A tap on a face opens the room.
import { TeamFace } from './TeamFace';
import { LINKS, linkOn } from './TeamLinks';
import type { HakimState } from './AdminHakim';
import type { AgentId } from '../hq';

type Who = { id: AgentId; n: string; r?: string };
const PEOPLE: Who[] = [{ id: 'amin', n: 'Амин' }, { id: 'muhtasib', n: 'Мухтасиб' }, { id: 'fb', n: 'Обращения' }];
const GROWTH: Who[] = [{ id: 'katiba', n: 'Катиба' }, { id: 'khabar', n: 'Хабар' }, { id: 'rashid', n: 'Рашид' }, { id: 'safir', n: 'Сафир' }, { id: 'bashir', n: 'Башир' }, { id: 'kutubi', n: 'Кутуби' }];
export const SCHEME_RULES = [
  'Отчёты к тебе только через Хадиджу.',
  'Твои решения через неё: кнопкой или словом.',
  'Работа между помощниками напрямую, по «Связям».',
  'Всё техническое через Хакима.',
  'Деньги видит Хазин.',
];

export function TeamScheme({ openRoom, status, hakim, openLinks }: { openRoom: (id: AgentId) => void; status: (id: AgentId) => string; hakim: HakimState | null; openLinks: () => void }) {
  const face = (w: Who, size = 40) => (
    <button key={w.id} type="button" className="sc-face" onClick={() => openRoom(w.id)} title={status(w.id) || undefined}>
      <TeamFace id={w.id} size={size} />
      <b>{w.n}</b>
      {w.r && <small>{w.r}</small>}
    </button>
  );
  const on = LINKS.filter((l) => linkOn(hakim?.settings?.links, l.k));
  return (
    <div className="sc-tree">
      <div className="sc-top"><span className="sc-me">Ильгиз</span><small>утверждает только ты</small></div>
      <i className="sc-line" />
      <button type="button" className="sc-head" onClick={() => openRoom('khadija')}>
        <TeamFace id="khadija" size={46} />
        <span><b>Хадиджа · глава аппарата</b><small>видит всех 11, сама не утверждает</small>{status('khadija') && <small>{status('khadija')}</small>}</span>
      </button>
      <i className="sc-line" />
      <div className="sc-row2">
        <div className="sc-dep tech">
          <span className="sc-cap">Техника<small>единственный вход к Claude</small></span>
          <div className="sc-one">{face({ id: 'hakim', n: 'Хаким', r: 'техдиректор' })}<span className="sc-claude">→ Claude<small>разработчик</small></span></div>
        </div>
        <div className="sc-dep money">
          <span className="sc-cap">Финансы<small>бюджет всех, и Хакима</small></span>
          <div className="sc-one">{face({ id: 'khazin', n: 'Хазин', r: 'казначей' })}</div>
        </div>
      </div>
      <div className="sc-dep">
        <span className="sc-cap">Люди и порядок</span>
        <div className="sc-faces">{PEOPLE.map((w) => face(w, 36))}</div>
      </div>
      <div className="sc-dep">
        <span className="sc-cap">Контент и рост</span>
        <div className="sc-faces">{GROWTH.map((w) => face(w, 36))}</div>
      </div>
      <div className="hq-sec"><span>Пять правил</span></div>
      <ol className="sc-rules">{SCHEME_RULES.map((r) => <li key={r}>{r}</li>)}</ol>
      <div className="hq-sec"><span>Связи включены</span><i>{on.length} из {LINKS.length}</i></div>
      <div className="sc-links">
        {on.map((l) => <span key={l.k}><TeamFace id={l.from} size={20} />{l.fromN} → <TeamFace id={l.to} size={20} />{l.toN}</span>)}
        <button type="button" className="link-btn" onClick={openLinks}>Настроить связи ›</button>
      </div>
    </div>
  );
}
