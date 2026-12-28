import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import type { AgentId } from '../hq';
import {
  NAMES, agentMonth, current, misses, modelName, modelsCatalog, modelsLoad, modelsSet, modelsTrial, onModel, taskMonth, usd,
  type Catalog, type ModelKey, type ModelsState, type Trial,
} from '../teamModels';

// «Модель под задачу» (08.12.2026, макет /mnt/project-files/model-routing/mockup.png утверждён):
// AgentModel = экраны 1, 2 и 4 (вкладка «Модель» в комнате помощника, «Другая модель…», «Проба»),
// TeamModels = экран 3 («Команда → Модели и расходы», «Принять все советы»). Logic: src/teamModels.ts, api/_models.js.

const NAME: Record<string, string> = { khadija: 'Хадиджа', hakim: 'Хаким', katiba: 'Катиба', amin: 'Амин', khabar: 'Хабар', bashir: 'Башир', rashid: 'Рашид', muhtasib: 'Мухтасиб', khazin: 'Хазин', kutubi: 'Кутуби', muallim: 'Муаллим', team: 'Вся команда' };
const ORDER = ['rashid', 'khabar', 'amin', 'hakim', 'khadija', 'katiba', 'bashir', 'muhtasib', 'khazin', 'kutubi', 'muallim', 'team'];
/** Until a week of counting by task: the plan's estimate per assistant (08.12.2026, /mnt/project-files/model-routing/plan.md). */
const PLAN: Record<string, number> = { rashid: 0.6, khabar: 0.75, amin: 0.45, muhtasib: 0.6 };
const BASE = ['haiku', 'sonnet', 'opus'];
const ASK = ['khadija', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'muhtasib', 'kutubi', 'muallim'];

function useModels() {
  const [c, setC] = useState<Catalog | null>(null);
  const [s, setS] = useState<ModelsState | null>(null);
  const [err, setErr] = useState('');
  const load = () => modelsLoad().then(setS).catch(() => setErr('Не получилось загрузить. Обнови страницу.'));
  useEffect(() => { modelsCatalog().then(setC).catch(() => setErr('Не получилось загрузить список задач.')); void load(); }, []);
  return { c, s, err, reload: load };
}

function month(c: Catalog, s: ModelsState | null, agent: string) {
  const m = agentMonth(c, s, agent);
  const anyTask = (s?.tasks || []).some((r) => c.tasks[r.task]?.agent === agent);
  if (m.now != null && !anyTask && PLAN[agent]) {
    // tasks already moved to the advice: no saving left to show
    const left = Object.entries(c.tasks).filter(([, t]) => t.agent === agent && t.rec !== t.def).some(([k, t]) => current(c, s, k) !== t.rec);
    return { now: m.now, after: left ? m.now * PLAN[agent] : m.now, plan: left };
  }
  return { ...m, plan: false };
}

/** Screen 1 (+2, +4): the room's tab «Модель». */
export function AgentModel({ id }: { id: AgentId }) {
  const { c, s, err, reload } = useModels();
  if (err) return <p className="tiny">{err}</p>;
  if (!c) return <p className="tiny">Загружаю…</p>;
  // «Спросить» is one task for seven assistants: shown in each of their rooms (one choice for all)
  const keys = [...Object.keys(c.tasks).filter((k) => c.tasks[k].agent === id), ...(ASK.includes(id) && c.tasks['agent.ask'] ? ['agent.ask'] : [])];
  if (!keys.length) return <p className="tm-note">Этот помощник работает кодом, без ИИ. Платить нечего.</p>;
  const m = month(c, s, id);
  return (
    <div className="tm">
      <div className="tm-sum">
        <small>{NAME[id]} сейчас тратит</small>
        <b>{m.now == null ? 'ещё не считали' : `≈ ${usd(m.now)} в месяц${m.after != null && m.after < m.now - 0.05 ? ` → ≈ ${usd(m.after)}` : ''}`}</b>
        <small>{m.after != null && m.now != null && m.after < m.now - 0.05 ? (m.plan ? 'если принять советы ниже (оценка по плану, через неделю будет точнее)' : 'если принять советы ниже') : 'по последним 7 дням'}</small>
      </div>
      <div className="hq-sec"><span>Задачи {NAME[id] ? `· ${NAME[id]}` : ''}</span><i>цена в месяц</i></div>
      {keys.map((k) => <TaskRow key={k} k={k} c={c} s={s} onDone={reload} />)}
      <p className="tm-note">Если дешёвая модель ошиблась (пустой или битый ответ), задача сама повторяется на обычной модели, а промах считается здесь.</p>
    </div>
  );
}

function TaskRow({ k, c, s, onDone }: { k: string; c: Catalog; s: ModelsState | null; onDone: () => void }) {
  const t = c.tasks[k];
  const cur = current(c, s, k);
  const [busy, setBusy] = useState(false);
  const [want, setWant] = useState<ModelKey | null>(null);
  const [other, setOther] = useState(false);
  const mo = taskMonth(s, k);
  const fb = misses(s, k);
  const rank = (x: ModelKey) => (x === 'haiku' ? 1 : x === 'opus' ? 3 : x === 'sonnet' ? 2 : 0);
  const set = (m: ModelKey | null, what: string) => {
    setBusy(true);
    modelsSet({ [k]: m && m !== t.def ? m : null }, what, s).then(() => { setWant(null); setOther(false); onDone(); }).catch(() => alertSoft()).finally(() => setBusy(false));
  };
  const tap = (m: ModelKey) => {
    if (m === cur || t.fixed) return;
    // cheaper than now: first the side-by-side trial (screen 4), unless there is nothing to try on
    if (rank(m) < rank(cur) || m.startsWith('gw:')) { setWant(m); return; }
    set(m, `${t.name}: ${modelName(c, m)}`);
  };
  return (
    <div className="tm-task">
      <div className="tm-t"><b>{t.name}</b><small>{mo == null ? '' : `${usd(mo)}${t.rec !== cur && !t.fixed ? ` → ${usd(onModel(c, mo, cur, t.rec))}` : ''}`}</small></div>
      {t.about && <div className="tm-d">{t.about}</div>}
      {t.fixed ? <div className="tm-d">{t.fixed}</div> : (
        <div className="tm-seg" role="radiogroup" aria-label={`Модель: ${t.name}`}>
          {BASE.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={cur === m} className={`${cur === m ? 'on' : ''}${t.rec === m ? ' rec' : ''}`} disabled={busy} onClick={() => tap(m)}>{NAMES[m]}</button>
          ))}
        </div>
      )}
      <div className="tm-chips">
        {cur.startsWith('gw:') && <span className="tm-chip">{modelName(c, cur)} · AI Gateway, не хранит</span>}
        {t.people ? <span className="tm-chip">личные данные: только Claude</span> : <span className="tm-chip">данные не хранятся дольше 30 дн.</span>}
        <span className="tm-chip">не обучается на них</span>
        {t.rec !== cur && !t.fixed && <span className="tm-chip w">совет: {NAMES[t.rec]}</span>}
        {fb > 0 && <span className="tm-chip w">промахов за неделю: {fb}</span>}
        {t.cache && <span className="tm-chip g">кеш подсказки</span>}
      </div>
      {!t.fixed && !t.people && !want && <button type="button" className="link-btn tm-other" onClick={() => setOther(true)}>Другая модель…</button>}
      {want && <TrialBox k={k} c={c} s={s} to={want} from={cur} busy={busy} onSet={() => set(want, `${t.name}: ${modelName(c, want)}${want.startsWith('gw:') ? ' (AI Gateway, без хранения)' : ''}`)} onCancel={() => setWant(null)} />}
      {other && <OtherSheet k={k} c={c} cur={cur} onPick={(m) => { setOther(false); if (m !== cur) setWant(m); }} onClose={() => setOther(false)} />}
      {s?.models?.[k] && <button type="button" className="link-btn tm-back" disabled={busy} onClick={() => set(null, `${t.name}: как было (${NAMES[t.def]})`)}>Вернуть как было ({NAMES[t.def]})</button>}
    </div>
  );
}

/** Screen 4: the last 5 real tasks on both models, then «Перевести» or «Оставить». */
function TrialBox({ k, c, s, to, from, busy, onSet, onCancel }: { k: string; c: Catalog; s: ModelsState | null; to: ModelKey; from: ModelKey; busy: boolean; onSet: () => void; onCancel: () => void }) {
  const t = c.tasks[k];
  const [tr, setTr] = useState<Trial | null>(null);
  const [run, setRun] = useState(false);
  const [i, setI] = useState(0);
  const has = t.trial && (s?.samples?.[k] ?? (s?.v2 ? 0 : -1)) !== 0;
  const go = () => { setRun(true); modelsTrial(k, to).then(setTr).catch((e) => setTr({ rows: [], n: 0, error: String(e?.message || e) })).finally(() => setRun(false)); };
  const row = tr?.rows[i];
  return (
    <div className="tm-trial">
      <b>{modelName(c, from)} → {modelName(c, to)}</b>
      {!tr && (has
        ? <p className="tm-note">Сначала проба: помощник прогонит 5 последних реальных задач на {modelName(c, to)}, ты увидишь ответы рядом. Стоит несколько центов.</p>
        : <p className="tm-note">{t.trial ? 'Примеров для пробы ещё нет: помощник сохраняет 5 последних задач, проба появится после его следующей работы.' : 'Для этой задачи проба не нужна или примеров не хранится.'} Можно перевести сразу: при ошибке задача сама повторится на {NAMES[t.def]}.</p>)}
      {tr?.error && <p className="tm-note">Проба не получилась: {tr.error === 'owner' ? 'нужен вход владельца' : tr.error}.</p>}
      {tr?.say && <p className="tm-note">{tr.say}</p>}
      {tr && tr.n > 0 && (
        <>
          <div className="tm-box"><b>Похоже {tr.same} из {tr.n}</b><span className="tm-note">«Похоже» = совпадает больше 70% слов. Это подсказка: смотри сами ответы.</span></div>
          {row && (
            <>
              <div className="hq-sec"><span>Пример {i + 1} из {tr.n}</span><i>{row.alike}% похоже</i></div>
              <div className="tm-cmp">
                <div><b>Было ({NAMES[row.was_model] || row.was_model})</b><p>{pretty(row.was) || '—'}</p></div>
                <div><b>{modelName(c, to)} (проба)</b><p>{row.error ? `ошибка: ${row.error}` : pretty(row.now) || 'пустой ответ'}</p></div>
              </div>
              {tr.n > 1 && <div className="tm-pager">{tr.rows.map((r, j) => <button key={j} type="button" aria-pressed={i === j} onClick={() => setI(j)}>{j + 1}{r.ok && r.alike >= 70 ? ' ✓' : ''}</button>)}</div>}
            </>
          )}
        </>
      )}
      <div className="tm-row">
        {has && !tr && <button type="button" className="tm-btn" disabled={run} onClick={go}>{run ? 'Прогоняю 5 задач…' : 'Проба на 5 примерах'}</button>}
        <button type="button" className={has && !tr ? 'tm-btn o' : 'tm-btn'} disabled={busy || run} onClick={onSet}>Перевести на {modelName(c, to)}</button>
        <button type="button" className="tm-btn o" disabled={busy} onClick={onCancel}>Оставить {modelName(c, from)}</button>
      </div>
    </div>
  );
}

/** Screen 2: «Другая модель» only with zero data retention; the others are grey. */
function OtherSheet({ k, c, cur, onPick, onClose }: { k: string; c: Catalog; cur: ModelKey; onPick: (m: ModelKey) => void; onClose: () => void }) {
  const t = c.tasks[k];
  const p = (m: ModelKey) => c.price[m] ? `$${c.price[m][0]} / $${c.price[m][1]}` : '';
  return (
    <div className="tm-dim" onClick={onClose}>
      <div className="tm-sheet" role="dialog" aria-label={`Модель для «${t.name}»`} onClick={(e) => e.stopPropagation()}>
        <div className="tm-grab" />
        <b>Модель для «{t.name}»</b>
        <p className="tm-note">Цена за 1 млн токенов: вход / выход. Чужие модели идут через AI Gateway с запретом хранить данные. При любой ошибке задачу сделает Claude.</p>
        <button type="button" className={`tm-m${cur === 'haiku' ? ' on' : ''}`} onClick={() => onPick('haiku')}><span><b>Claude Haiku 5.5</b><small>{p('haiku')}</small></span><span className="tm-chips"><span className="tm-chip">напрямую Anthropic</span><span className="tm-chip">русский: хорошо</span>{t.rec === 'haiku' && <span className="tm-chip">совет</span>}</span></button>
        {c.gw.map((g) => (
          <button key={g.k} type="button" className={`tm-m${cur === g.k ? ' on' : ''}`} onClick={() => onPick(g.k)}><span><b>{g.name}</b><small>{p(g.k)}</small></span><span className="tm-chips"><span className="tm-chip">Gateway · не хранит</span><span className={`tm-chip${g.ru === 'хорошо' ? '' : ' w'}`}>русский: {g.ru}</span><span className="tm-chip g">{g.note}</span></span></button>
        ))}
        <div className="tm-m off"><span><b>DeepSeek, Qwen и др.</b><small>дёшево</small></span><span className="tm-chips"><span className="tm-chip r">нет договора «не хранить» · нельзя</span></span></div>
        <p className="tm-note">Письма, жалобы и анкеты с именами людей уходят только в Claude: для таких задач этого окна нет.</p>
        <button type="button" className="tm-btn" onClick={onClose}>Оставить {modelName(c, cur)}</button>
      </div>
    </div>
  );
}

/** Screen 3: «Команда → Модели и расходы». */
export function TeamModels({ openRoom }: { openRoom: (id: AgentId) => void }) {
  const { c, s, err, reload } = useModels();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  if (err) return <p className="tiny">{err}</p>;
  if (!c) return <p className="tiny">Загружаю…</p>;
  const rows = ORDER.map((a) => ({ a, ...month(c, s, a) })).filter((r) => r.now != null || Object.values(c.tasks).some((t) => t.agent === r.a));
  const now = rows.reduce((x, r) => x + (r.now || 0), 0);
  const after = rows.reduce((x, r) => x + (r.after ?? r.now ?? 0), 0);
  const todo = Object.entries(c.tasks).filter(([k, t]) => !t.fixed && t.rec !== current(c, s, k));
  const line = (a: string) => {
    const ts = Object.entries(c.tasks).filter(([k, t]) => t.agent === a || (k === 'agent.ask' && ASK.includes(a)));
    const moved = ts.filter(([k, t]) => t.rec !== t.def && current(c, s, k) === t.rec).map(([, t]) => t.name.toLowerCase());
    const adv = ts.filter(([k, t]) => t.rec !== current(c, s, k)).map(([, t]) => `${t.name.toLowerCase()} → ${NAMES[t.rec]}`);
    if (adv.length) return adv.join(', ');
    if (moved.length) return `уже: ${moved.join(', ')} → Haiku`;
    const used = [...new Set(ts.map(([k]) => NAMES[current(c, s, k)] || modelName(c, current(c, s, k))))];
    return used.length ? `${used.join(', ')}, без изменений` : 'без ИИ';
  };
  const acceptAll = () => {
    setBusy(true);
    modelsSet(Object.fromEntries(todo.map(([k, t]) => [k, t.rec === t.def ? null : t.rec])), `Принял все советы: ${todo.map(([, t]) => t.name).join(', ')}`, s)
      .then(() => { setDone(`Готово: ${todo.length} ${todo.length === 1 ? 'задача' : 'задач'} на советах. Промахи и экономию покажу здесь через неделю.`); reload(); })
      .catch(() => alertSoft()).finally(() => setBusy(false));
  };
  return (
    <div className="tm">
      <div className="tm-sum">
        <small>Команда в месяц (по последним 7 дням)</small>
        <b>≈ {usd(now)}{after < now - 0.05 ? ` → ≈ ${usd(after)}` : ''}</b>
        <small>{after < now - 0.05 ? `экономия ≈ ${usd(now - after)} в месяц, около ${Math.round((100 * (now - after)) / Math.max(now, 0.01))}%` : 'советы приняты; цифры за 7 дней ещё по старым моделям, экономия будет видна здесь через неделю'}</small>
      </div>
      <table className="tm-tbl"><tbody>
        {rows.map((r) => (
          <tr key={r.a} onClick={() => r.a !== 'team' && openRoom(r.a as AgentId)}>
            <td>{r.a === 'team' ? <span className="tm-ico">📚</span> : <TeamFace id={r.a as AgentId} size={24} />} {NAME[r.a]}</td>
            <td>{line(r.a)}</td>
            <td className="num">{r.after != null && r.now != null && r.after < r.now - 0.05 ? <><s>{usd(r.now)}</s> {usd(r.after)}</> : usd(r.now)}</td>
          </tr>
        ))}
      </tbody></table>
      <p className="tm-note">Юсуф и Марьям в приложении не здесь: они говорят с людьми, на них не экономим. Тексты для людей остаются на Sonnet.{!s?.v2 ? ' Точные цифры по каждой задаче появятся после запуска SQL и недели работы.' : ''}</p>
      {done && <p className="tm-ok">{done}</p>}
      {todo.length > 0 && <button type="button" className="tm-btn g tm-all" disabled={busy} onClick={acceptAll}>{busy ? 'Сохраняю…' : `Принять все советы (${todo.length})`}</button>}
      {todo.length > 0 && <p className="tm-note">Без пробы: при промахе задачу сразу переделает Sonnet. Пробу можно сделать по каждой задаче в комнате помощника → «Модель».</p>}
      {(s?.log?.length ?? 0) > 0 && (
        <>
          <div className="hq-sec"><span>Журнал</span></div>
          {s!.log.slice(0, 8).map((l, i) => <p key={i} className="tm-log">{new Date(l.at).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {l.what}</p>)}
        </>
      )}
    </div>
  );
}

/** A tool answer is JSON: show it as «key: value» lines. */
function pretty(t: string): string {
  try {
    const j = JSON.parse(t) as unknown;
    const line = (k: string, v: unknown): string => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`;
    if (j && typeof j === 'object' && !Array.isArray(j)) return Object.entries(j as Record<string, unknown>).map(([k, v]) => line(k, v)).join('\n');
  } catch { /* plain text */ }
  return t;
}

function alertSoft() { try { window.alert('Не получилось, попробуй ещё раз'); } catch { /* */ } }
