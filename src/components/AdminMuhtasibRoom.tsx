// AdminMuhtasib: the room itself, downloaded only when it is opened (14.12.2026, faster «Штаб»).
// The cards for «Решить» and the shared parts stay in ./AdminMuhtasib.tsx.
import { hqLoad, hqPeek } from '../hqCache';
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { teamList } from '../team';
import { nkList, nkQuests, type NkList, type NkWho } from '../nkDesk';
import { NkProfiles, NkQuests } from './NkProfiles';
import { NkAge } from './NkAge';
import { NkReport, NkWhoRules } from './NkReport';
import { RashidInbox } from './RashidInbox';
import type { HqScreens } from '../hq';
import { mhKept, type MhGuideRow, type MhKept, MH_LABEL, MH_QUEUE, MH_QUEUES, MH_WHERE, mhCfgSet, mhDecide, mhLoad, mhNikah, mhOp, mhPropText, mhPropsNew, mhUnmute, mhWaiting, nkRulesOf, NK_RULES, type MhCfg, type MhFresh, type MhItem, type MhNk, type MhNkRow, type MhQueue, type MhRule, type MhState, type NkRules } from '../muhtasib';
import { TZ, dm, DID, when, AppealCard, FreshCard, MhCard } from './AdminMuhtasib';

// ===== the room =====

function Hire({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire mh-hire">
        <TeamFace id="muhtasib" size={86} status="sleep" />
        <h3>Мухтасиб</h3>
        <p>Так в истории называли человека, который следил за честностью на рынке и порядком в городе. Каждые 5 минут он смотрит жалобы, анкеты Никаха, гидов и учителей, халяль-знаки и новые посты. <b>Наказывает только ты</b>, одним тапом.</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Что он делает сам</b>читает переписку вокруг жалобы · скрывает спам, грубость и мошенничество до твоего решения · закрывает явно ложные жалобы · пропускает чистые анкеты Никаха, анкету с контактами возвращает на правку · подтверждает халяль-знак известного сертификата · срочное (угроза, ребёнок, сбор денег) сразу через Хадиджу</div>
      <div className="amn-can"><b className="no">✕ Только ты</b>блок и запрет писать · удаление · «проверен» у гида и учительницы · отказ анкете как фейку · любые решения о деньгах</div>
      <button type="button" className="pri-btn big-btn mh-btn" disabled={busy} onClick={async () => { setBusy(true); try { await mhCfgSet({ hired: true }); await mhOp({ act: 'run' }); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить muhtasib.sql в Supabase.' : 'Не получилось. Проверь интернет.'); } setBusy(false); }}>{busy ? 'Мухтасиб смотрит очереди…' : 'Нанять Мухтасиба'}</button>
      <p className="tiny">После найма он сразу посмотрит новые жалобы и анкеты. Старые посты не трогает, только новые.</p>
    </div>
  );
}

function Skills({ s, reload }: { s: MhState; reload: () => void }) {
  const rules = s.cfg.rules ?? [];
  const props = mhPropsNew(s);
  const [nu, setNu] = useState('');
  const [edit, setEdit] = useState<{ id: string; t: string } | null>(null);
  const save = async (c: MhCfg) => { try { await mhCfgSet(c); reload(); } catch { alert('Не сохранилось.'); } };
  const add = (t: string, from = 'добавлено вручную') => save({ rules: [...rules, { id: `r${Date.now().toString(36)}`, t: t.slice(0, 240), on: true, at: new Date().toISOString(), from }] });
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' }) : '');
  return (
    <div className="kh-skills">
      {props.length > 0 && <>
        <div className="hq-sec"><span>Предлагает запомнить · {props.length}</span><i>после 3 твоих одинаковых решений</i></div>
        {props.map((p) => (
          <div key={p.id} className="mh-prop">
            <b>{mhPropText(p)}</b>
            <div><button type="button" className="pri-btn" onClick={() => add(mhPropText(p), p.id)}>Да</button><button type="button" className="ghost-btn" onClick={() => save({ props_no: [...(s.cfg.props_no || []), p.id] })}>Нет</button></div>
          </div>
        ))}
      </>}
      <div className="hq-sec"><span>Чему научился от тебя · {rules.length}</span></div>
      {!rules.length && <p className="hq-empty">Пока ничего. Когда ты трижды решишь одинаково, он предложит правило. Можно добавить и самому, например: «спор о мазхабе — не нарушение».</p>}
      {rules.map((r: MhRule) => (
        <div key={r.id} className={`kh-rule${r.on === false ? ' off' : ''}`}>
          {edit?.id === r.id ? (
            <form className="kh-rulef" onSubmit={(e) => { e.preventDefault(); const t = edit.t.trim(); if (t) void save({ rules: rules.map((x) => (x.id === r.id ? { ...x, t: t.slice(0, 240) } : x)) }); setEdit(null); }}>
              <textarea value={edit.t} rows={2} maxLength={240} onChange={(e) => setEdit({ id: r.id, t: e.target.value })} />
              <div><button type="submit" className="pri-btn">Сохранить</button><button type="button" className="link-btn" onClick={() => { if (confirm('Удалить это правило?')) void save({ rules: rules.filter((x) => x.id !== r.id) }); setEdit(null); }}>Удалить</button></div>
            </form>
          ) : (
            <button type="button" className="kh-rulet" onClick={() => setEdit({ id: r.id, t: r.t })}>
              <b>{r.t}</b>
              <small>{[r.at ? `с ${day(r.at)}` : '', r.from && r.from !== 'добавлено вручную' ? 'из твоих решений' : r.from || ''].filter(Boolean).join(' · ')}</small>
            </button>
          )}
          <button type="button" className={`uo-sw${r.on !== false ? ' on' : ''}`} aria-pressed={r.on !== false} aria-label="Включено" onClick={() => save({ rules: rules.map((x) => (x.id === r.id ? { ...x, on: x.on === false } : x)) })}><i /></button>
        </div>
      ))}
      <form className="kh-ruleadd" onSubmit={(e) => { e.preventDefault(); const t = nu.trim(); if (t) { void add(t); setNu(''); } }}>
        <input value={nu} maxLength={240} onChange={(e) => setNu(e.target.value)} placeholder="Новое правило: «…не нарушение», «…сразу скрывать»" />
        <button type="submit" className="pri-btn" disabled={!nu.trim() || rules.length >= 30}>Добавить</button>
      </form>
      <p className="tiny">Правила он учитывает в каждой новой проверке. Нажми на правило, чтобы изменить или удалить. До 30 правил.</p>
    </div>
  );
}

const SRC_DONE: Record<string, string> = { warn: 'предупреждение', mute7: '7 дней без права писать', ban: 'блок', ban_del: 'блок и удалено', del: 'удалено', restore: 'вернул', false: 'ложная жалоба', ok: 'показана', fix: 'на правку', fake: 'фейк', verify: 'проверен', reject: 'отказ', ask: 'попросил документ', sign_ok: 'знак настоящий', sign_no: 'не знак' };
function Journal({ s, reload }: { s: MhState; reload: () => void }) {
  const [all, setAll] = useState(false);
  const list = s.log.slice(0, all ? 200 : 25);
  return (
    <div>
      {s.mutes.length > 0 && <>
        <div className="hq-sec"><span>Сейчас не могут писать · {s.mutes.length}</span></div>
        {s.mutes.map((m) => (
          <div key={m.uid} className="mh-log">
            <span><b>{m.nick ? `@${m.nick}` : 'без ника'}</b> · {new Date(m.until).getFullYear() > 3000 ? 'блок' : `до ${dm(m.until)}`} · {MH_LABEL[m.why]?.[0] ?? m.why}</span>
            <button type="button" className="link-btn" onClick={async () => { if (!confirm('Снять ограничение? Человек получит сообщение.')) return; try { await mhUnmute(m.uid); } catch { alert('Нет связи.'); } reload(); }}>Снять</button>
          </div>
        ))}
      </>}
      <div className="hq-sec"><span>Журнал за 7 дней · {s.log.length}</span></div>
      {!list.length && <p className="hq-empty">Пока пусто.</p>}
      {list.map((x) => (
        <div key={x.id} className="mh-log">
          <span>
            <b>{MH_WHERE[x.src]}</b> · {MH_LABEL[x.label]?.[0] ?? x.label}
            {x.decision ? ` · ты: ${SRC_DONE[x.decision.replace(/→.*/, '')] ?? x.decision}${x.decision.includes('appeal_ok') ? ' (отменено после «Не согласен»)' : ''}` : x.did ? ` · сам: ${DID[x.did] ?? x.did}` : ''}
            {x.t ? <small>«{x.t}»</small> : null}
          </span>
          <em>{when(x.decided || x.created)}</em>
        </div>
      ))}
      {s.log.length > 25 && !all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать всё</button>}
    </div>
  );
}

function Settings({ s, reload }: { s: MhState; reload: () => void }) {
  const cfg = s.cfg;
  const a = { spam: true, nikah: true, halal: true, falsep: true, ...(cfg.auto || {}) };
  const set = async (p: MhCfg) => { try { await mhCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const sw = (k: keyof typeof a, t: string, sub: string) => (
    <div className="mh-sw">
      <span><b>{t}</b><small>{sub}</small></span>
      <button type="button" className={`uo-sw${a[k] ? ' on' : ''}`} aria-pressed={a[k]} aria-label={t} onClick={() => set({ auto: { ...a, [k]: !a[k] } })}><i /></button>
    </div>
  );
  const limit = cfg.limit || 25;
  const usd = s.st?.spent?.usd ?? 0;
  return (
    <div className="hq-rules">
      <div className="hq-sec"><span>Сам, без тебя</span></div>
      {sw('spam', 'Скрывать спам, грубость и мошенничество', 'до твоего решения; ты видишь это в «Решить» и в журнале')}
      {sw('falsep', 'Закрывать явно ложные жалобы', 'спор о мазхабе, мнение, шутка между друзьями')}
      {sw('nikah', 'Утверждать анкеты Никаха сам', 'по правилам во вкладке «Анкеты»; фейк, ребёнок и спорное всегда к тебе')}
      {sw('halal', 'Подтверждать халяль-знак по базе', 'только чёткий знак известного сертификата и без спорного в составе')}
      <div className="hq-sec"><span>Только ты, всегда</span></div>
      <div className="mh-never">Блокировка и запрет писать · удаление · «проверен» у гида и учительницы · отказ анкете как фейку · любое решение о деньгах</div>
      <div className="hq-rule"><b>Лимит расходов в месяц</b><div className="hq-tri">{[10, 25, 50].map((n) => <button key={n} type="button" aria-pressed={limit === n} onClick={() => set({ limit: n })}>${n}</button>)}</div><small>Потрачено в этом месяце ${usd.toFixed(2)}. Дойдёт до лимита: перестанет звать Claude, срочные слова ловит кодом, Хадиджа скажет.</small></div>
      <div className="hq-rule"><b>Мухтасиб работает</b><div className="hq-tri"><button type="button" aria-pressed={!cfg.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(cfg.off)} onClick={() => set({ off: true })}>Пауза</button></div><small>На паузе очереди копятся в «Вручную», как раньше.</small></div>
    </div>
  );
}

// ===== «Анкеты»: Мухтасиб утверждает анкеты никаха (10.12.2026, mockup /mnt/project-files/nikah-muhtasib screens 3–4) =====
const NK_TAG = (r: MhNkRow): [string, string] => {
  if (r.status === 'wait') return ['у тебя', 'bug'];
  const d = r.decision?.replace(/→.*/, '') ?? '';
  if (d === 'fake' || r.label === 'fake' && d) return ['не показывать', 'bug'];
  if (d === 'ok' || r.did === 'approved') return [d ? 'одобрил ты' : 'одобрил', 'post'];
  if (d === 'fix' || r.did === 'held') return [d ? 'на правку (ты)' : 'на правке', 'look'];
  if (r.rechk) return ['перечитал', 'post'];
  return [MH_LABEL[r.label]?.[0] ?? r.label, 'look'];
};
function NkRow({ r, onDone }: { r: MhNkRow; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const tag = NK_TAG(r);
  const who = `${r.g === 'f' ? 'Сестра' : r.g === 'm' ? 'Брат' : 'Анкета'}${r.name ? ` «${r.name}»` : ''}${r.age ? `, ${r.age}` : ''}${r.city ? ` · ${r.city}` : ''}`;
  const change = async (act: string) => {
    if (act === 'fake' && !confirm('Не показывать анкету? Человек получит объяснение и сможет нажать «Не согласен».')) return;
    setBusy(true);
    try {
      const x = await mhDecide(r.id, act, act === 'fix' ? r.fix : '');
      if (x?.error === 'changed') alert('Анкету уже изменили после проверки. Мухтасиб проверит новую версию сам.');
      else if (x?.error) alert('Не получилось. Обнови страницу.');
    } catch { alert('Нет связи.'); }
    setBusy(false); setOpen(false); onDone();
  };
  return (
    <div className="mh-nkrow">
      <button type="button" className="mh-nkrow-h" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className={`mh-nkav ${r.g === 'f' ? 'f' : 'm'}`} aria-hidden="true" />
        <span className="mh-nkrow-t"><b>{who}</b> <span className={`hq-tag ${tag[1]}`}>{tag[0]}</span><small>{r.note}</small></span>
        <em>{when(r.created)}</em>
      </button>
      {open && (
        <div className="mh-nkrow-b">
          {r.t && <p className="mh-t">«{r.t}»</p>}
          {r.fix && <p className="tiny">Что поправить: {r.fix}</p>}
          {r.status === 'wait' ? <p className="tiny">Эта анкета ждёт тебя во вкладке «Очереди» и в «Решить» у Хадиджи.</p> : (
            <>
              <p className="tiny">Не так решил? Поменяй. Если ты трижды решишь одинаково, Мухтасиб предложит это как правило в «Навыках».</p>
              <div className="mh-acts">
                <button type="button" disabled={busy} onClick={() => change('ok')}>Одобрить</button>
                <button type="button" disabled={busy} onClick={() => change('fix')}>Вернуть на правку</button>
                <button type="button" disabled={busy} className="r" onClick={() => change('fake')}>Не показывать</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
function NkRuleList({ k, title, sub, cls, rules, save }: { k: keyof NkRules; title: string; sub: string; cls: string; rules: NkRules; save: (r: NkRules) => void }) {
  const [edit, setEdit] = useState<{ i: number; t: string } | null>(null);
  const [nu, setNu] = useState('');
  const list = rules[k];
  const put = (l: string[]) => save({ ...rules, [k]: l });
  return (
    <div className={`mh-nkr ${cls}`}>
      <div className="mh-nkr-h"><b>{title}</b><small>{sub}</small></div>
      <ul>
        {list.map((t, i) => (
          <li key={i}>
            {edit?.i === i ? (
              <form onSubmit={(e) => { e.preventDefault(); const v = edit.t.trim(); put(v ? list.map((x, j) => (j === i ? v.slice(0, 200) : x)) : list.filter((_, j) => j !== i)); setEdit(null); }}>
                <textarea rows={2} maxLength={200} value={edit.t} onChange={(e) => setEdit({ i, t: e.target.value })} autoFocus />
                <div><button type="submit" className="pri-btn">Сохранить</button><button type="button" className="link-btn" onClick={() => { put(list.filter((_, j) => j !== i)); setEdit(null); }}>Удалить</button><button type="button" className="link-btn" onClick={() => setEdit(null)}>Отмена</button></div>
              </form>
            ) : <button type="button" onClick={() => setEdit({ i, t })}>{t}</button>}
          </li>
        ))}
      </ul>
      <form className="mh-nkr-add" onSubmit={(e) => { e.preventDefault(); const v = nu.trim(); if (v && list.length < 20) { put([...list, v.slice(0, 200)]); setNu(''); } }}>
        <input value={nu} maxLength={200} onChange={(e) => setNu(e.target.value)} placeholder="Добавить пункт" />
        <button type="submit" className="ghost-btn" disabled={!nu.trim() || list.length >= 20}>+</button>
      </form>
    </div>
  );
}
function NikahDesk({ s, reload }: { s: MhState; reload: () => void }) {
  const [d, setD] = useState<MhNk | null>(null);
  const [err, setErr] = useState('');
  const [part, setPart] = useState<'all' | 'list' | 'quest' | 'age' | 'rep' | 'rules'>('list');
  // supabase/nikah-desk2.sql: all profiles, questions, the report, «кто решает». Before it only the old two parts.
  const [nk, setNk] = useState<NkList | null>(null);
  const [team, setTeam] = useState('');
  const [quests, setQuests] = useState(0);
  const loadNk = (first = false) => { nkList().then((x) => { setNk(x); if (first && x) setPart('all'); }).catch(() => {}); nkQuests().then((l) => setQuests((l ?? []).filter((x) => x.st === 'wait' && (x.kind === 'owner' || x.kind === 'fiqh')).length)).catch(() => {}); };
  useEffect(() => { loadNk(true); teamList().then((l) => setTeam((l ?? []).filter((m) => m.active && m.role !== 'super' && m.perms?.nikahdesk === 'do').map((m) => m.name || m.email).join(', '))).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const load = () => { mhNikah(7).then((x) => { setD(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  const rules = nkRulesOf(s.cfg);
  const mode = s.cfg.nk_mode || (s.cfg.auto?.nikah === false ? 'ask' : 'report');
  const set = async (c: MhCfg) => { try { await mhCfgSet(c); reload(); } catch { alert('Не сохранилось.'); } };
  const done = () => { load(); reload(); if (nk) loadNk(); };
  const who = async (w: NkWho) => { setNk((x) => x && { ...x, who: w }); await set({ nk_who: w }); loadNk(); };
  if (err === 'nosql') return <p className="tiny hk-warn">Нужен новый SQL: запусти supabase/nikah-mh.sql в Supabase. До этого анкеты показываются сразу, как раньше.</p>;
  return (
    <div className="mh-nk-desk">
      <div className="hk-tabs mh-nk-tabs">
        {nk && <button type="button" aria-pressed={part === 'all'} onClick={() => setPart('all')}>Анкеты · {nk.total}</button>}
        <button type="button" aria-pressed={part === 'list'} onClick={() => setPart('list')}>{nk ? 'Проверки' : 'Анкеты'}</button>
        {nk && <button type="button" aria-pressed={part === 'quest'} onClick={() => setPart('quest')}>Вопросы{quests ? ` · ${quests}` : ''}</button>}
        {nk && <button type="button" aria-pressed={part === 'age'} onClick={() => setPart('age')}>Возраст</button>}
        {nk && <button type="button" aria-pressed={part === 'rep'} onClick={() => setPart('rep')}>Отчёт</button>}
        <button type="button" aria-pressed={part === 'rules'} onClick={() => setPart('rules')}>{nk ? 'Правила' : 'Правила анкет'}</button>
      </div>
      {part === 'all' ? <div className="dsk"><NkProfiles onChange={done} /></div> : part === 'quest' ? <div className="dsk"><NkQuests onChange={loadNk} /></div> : part === 'age' ? <div className="dsk"><NkAge onChange={reload} /></div> : part === 'rep' ? <NkReport onChange={done} /> : part === 'rules' ? (
        <>
          <p className="tiny">Мухтасиб решает только по этому списку. Нажми на пункт, чтобы изменить или удалить.</p>
          <NkRuleList k="yes" cls="g" title="Можно, одобряю сам" sub={`${rules.yes.length} пунктов`} rules={rules} save={(r) => set({ nk_rules: r })} />
          <NkRuleList k="no" cls="y" title="Нельзя, возвращаю на правку" sub="человеку пишу, что именно поправить" rules={rules} save={(r) => set({ nk_rules: r })} />
          <NkRuleList k="owner" cls="r" title="Отдаю Ильгизу" sub="через «Решить» у Хадиджи" rules={rules} save={(r) => set({ nk_rules: r })} />
          {nk && <><div className="hq-sec"><span>Кто что решает</span></div><NkWhoRules who={nk.who} name={team} save={who} />
            <label className="hq-check"><input type="checkbox" checked={mode !== 'silent'} onChange={(e) => set({ nk_mode: e.target.checked ? 'report' : 'silent' })} /> Строка «одобрил N» в сводке Хадиджи</label></>}
          {!nk && <div className="hq-rule"><b>Как решает</b>
            <div className="hq-tri">
              <button type="button" aria-pressed={mode === 'ask'} onClick={() => set({ nk_mode: 'ask', auto: { ...(s.cfg.auto || {}), nikah: false } })}>Всегда спрашивать</button>
              <button type="button" aria-pressed={mode === 'report'} onClick={() => set({ nk_mode: 'report', auto: { ...(s.cfg.auto || {}), nikah: true } })}>Сам + отчёт</button>
              <button type="button" aria-pressed={mode === 'silent'} onClick={() => set({ nk_mode: 'silent', auto: { ...(s.cfg.auto || {}), nikah: true } })}>Сам молча</button>
            </div>
            <small>{mode === 'ask' ? 'Каждую анкету одобряешь ты, Мухтасиб только советует.' : mode === 'report' ? 'Чистые одобряет и возвращает на правку сам, в сводке Хадиджи строка «одобрил N».' : 'Сам, без строки в сводке. Спорное всё равно приходит тебе.'}</small>
          </div>}
          {JSON.stringify(rules) !== JSON.stringify(NK_RULES) && <button type="button" className="link-btn" onClick={() => { if (confirm('Вернуть правила, с которых начинали?')) void set({ nk_rules: NK_RULES }); }}>Вернуть начальные правила</button>}
        </>
      ) : !d ? <p className="tiny">{err ? 'Нет связи.' : 'Загружаю…'}</p> : (
        <>
          {(s.cfg.off || !s.cfg.hired) && (
            <div className="mh-nk-warn">
              <b>{s.cfg.off ? 'Мухтасиб на паузе' : 'Мухтасиб не нанят'}: новые анкеты ждут и их никто не видит.</b>
              {s.cfg.off && <button type="button" className="pri-btn" onClick={() => set({ off: false })}>Включить</button>}
            </div>
          )}
          <div className="mh-nk-kv">
            <div><b>{d.ok}</b>одобрил сам</div>
            <div><b>{d.fix}</b>на правке</div>
            <div className={d.owner ? 'r' : ''}><b>{d.owner}</b>у тебя</div>
            <div><b>{d.queue}</b>ждут</div>
          </div>
          <p className="tiny">За 7 дней{d.avg_min != null ? ` · средняя проверка ${Math.max(1, d.avg_min)} мин` : ''} · показано анкет {d.shown}{d.rechk ? ` · перечитает старых: ${d.rechk}` : ''}</p>
          <div className="hq-sec"><span>Последние · {d.list.length}</span></div>
          {!d.list.length && <p className="hq-empty">Пока ни одной анкеты после включения проверки.</p>}
          {d.list.map((r) => <NkRow key={r.id} r={r} onDone={done} />)}
        </>
      )}
    </div>
  );
}

// ===== inside a tile (02.01.2027, Ильгиз: «когда я нажимаю одно из, там внутри всё должно храниться») =====
const KEPT_GONE: Record<string, string> = { gone: 'заявку убрали', again: 'прислали новую' };
const GUIDE_ST: Record<MhGuideRow['status'], [string, string]> = { ok: ['✓ проверен', 'post'], pending: ['на проверке', 'look'], no: ['отказано', 'bug'] };
function QueuePage({ q, wait, fresh, reload, back, screens, nikah }: { q: MhQueue; wait: MhItem[]; fresh: MhFresh[]; reload: () => void; back: () => void; screens: HqScreens; nikah: React.ReactNode }) {
  const x = MH_QUEUES.find((y) => y.k === q)!;
  const [kept, setKept] = useState<MhKept | null | undefined>(undefined);
  const [all, setAll] = useState(false);
  const n = wait.length + fresh.length;
  useEffect(() => { let on = true; void mhKept(q).then((r) => { if (on) setKept(r); }); return () => { on = false; }; }, [q, n]);
  const log = kept?.log ?? [];
  const above = [...wait.map((w) => w.who ?? ''), ...fresh.map((f) => f.uid)];
  const guides = (kept?.guides ?? []).filter((g) => !above.includes(g.uid));
  return (
    <div className="mh-in">
      <div className="hq-room-h"><button type="button" className="hq-back" onClick={back} aria-label="Назад к очередям">‹</button><span className="hq-t"><b>{x.t}</b><small>{x.s}</small></span></div>
      <div className="hq-sec"><span>Ждут тебя · {n}</span></div>
      {!n && <p className="hq-empty">Ничего не ждёт твоего решения.</p>}
      {fresh.map((f) => <FreshCard key={f.src + f.uid} x={f} reload={reload} />)}
      {wait.map((w) => <MhCard key={w.id} x={w} reload={reload} />)}
      {q === 'guides' && <>
        <div className="hq-sec"><span>Учителя</span></div>
        <div key={n}>{screens.teach(above)}</div>
        <div className="hq-sec"><span>Гиды · {guides.length}</span></div>
        {!guides.length && <p className="hq-empty">Гидов пока нет.</p>}
        {guides.map((g) => (
          <div key={g.uid} className="mh-log"><span><b>{g.name || 'Без имени'}{g.nick ? ` @${g.nick}` : ''}</b> <span className={`hq-tag ${GUIDE_ST[g.status][1]}`}>{GUIDE_ST[g.status][0]}</span>
            <small>{[g.kind === 'mentor' ? 'наставник онлайн' : 'гид на месте', g.place === 'makkah' ? 'Мекка' : g.place === 'madinah' ? 'Медина' : '', g.lic_until ? `лицензия до ${g.lic_until}` : '', g.paused ? 'на паузе' : ''].filter(Boolean).join(' · ')}</small></span><em>{when(g.decided || g.created)}</em></div>
        ))}
      </>}
      {q === 'posts' && <><div className="hq-sec"><span>Открытые круги и посты</span></div>{screens.open()}</>}
      {q === 'nikah' && nikah}
      <div className="hq-sec"><span>Уже решено · {log.length}</span><i>хранится полгода</i></div>
      {kept === undefined && <p className="tiny">Загружаю…</p>}
      {kept === null && <p className="tiny hk-warn">Чтобы видеть решённое, запусти supabase/teachers-desk.sql в Supabase.</p>}
      {kept && !log.length && <p className="hq-empty">Пока пусто.</p>}
      {log.slice(0, all ? 200 : 15).map((r) => {
        const d = r.decision?.replace(/→.*/, '') ?? '';
        return (
          <div key={r.id} className="mh-log"><span>
            <b>{r.name || (r.nick ? `@${r.nick}` : MH_WHERE[r.src])}</b>{r.name || r.nick ? ` · ${MH_WHERE[r.src]}` : ''} · {d ? KEPT_GONE[d] ?? `ты: ${SRC_DONE[d] ?? d}` : `сам: ${DID[r.did] ?? (r.label === 'ok' ? 'чисто' : MH_LABEL[r.label]?.[0] ?? r.label)}`}
            {r.t ? <small>«{r.t}»</small> : r.note ? <small>{r.note}</small> : null}
          </span><em>{when(r.decided || r.created)}</em></div>
        );
      })}
      {log.length > 15 && !all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать всё</button>}
    </div>
  );
}

export function AdminMuhtasib({ onChange, screens }: { onChange?: () => void; screens: HqScreens }) {
  const [s, setS] = useState<MhState | null>(() => hqPeek<MhState>('mh'));
  const [err, setErr] = useState('');
  const [view, setView] = useState<'q' | 'nk' | 'ask' | 'skill' | 'log' | 'cfg'>(() => { try { if (sessionStorage.getItem('lm.mhTab') === 'nk') { sessionStorage.removeItem('lm.mhTab'); return 'nk'; } } catch { /* */ } return 'q'; });
  const [q, setQ] = useState<MhQueue | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const reload = (force = true) => { hqLoad('mh', () => mhLoad(7), force).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Мухтасибу нужна своя таблица: запусти supabase/muhtasib.sql в Supabase.</p>;
  if (err && !s) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={() => reload()}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const wait = mhWaiting(s);
  const fresh = s.fresh ?? [];
  const open = (k: MhQueue | null) => { setQ(k); window.scrollTo(0, 0); };
  const by = (k: MhQueue) => wait.filter((x) => MH_QUEUE[x.src] === k);
  const dayBy = (k: MhQueue) => Object.entries(s.day?.by || {}).filter(([src]) => MH_QUEUE[src as keyof typeof MH_QUEUE] === k).reduce((t, [, n]) => t + Number(n || 0), 0);
  const auto = s.log.filter((x) => x.status === 'auto' && Date.now() - Date.parse(x.created) < 86400000);
  const run = async () => {
    setBusy(true); setMsg('');
    const r = await mhOp<{ r?: string }>({ act: 'run' });
    setBusy(false);
    const t = String(r.r || '');
    setMsg(r.error ? 'Не получилось. Попробуй через минуту.' : /nothing new|saved 0/.test(t) || !/saved/.test(t) ? 'Посмотрел: нового нет.' : `Готово: ${t.replace('saved', 'новых случаев').replace(/cases \d+, /, '').replace(/pushed \d+,? ?/, '')}`);
    reload();
  };
  const urgent = wait.filter((x) => x.sev === 'urgent').length;
  return (
    <div className="kh-room mh-room">
      <RashidInbox to="muhtasib" accept note="После «Принять» задача становится правилом Мухтасиба во вкладке «Навыки»." onAccept={reload} />
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'q'} onClick={() => { setView('q'); setQ(null); }}>Очереди{wait.length + fresh.length ? ` · ${wait.length + fresh.length}` : ''}</button>
        <button type="button" aria-pressed={view === 'nk'} onClick={() => setView('nk')}>Анкеты</button>
        <button type="button" aria-pressed={view === 'skill'} onClick={() => setView('skill')}>Навыки · {(s.cfg.rules ?? []).length}{mhPropsNew(s).length ? ' ✦' : ''}</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'log'} onClick={() => setView('log')}>Журнал</button>
        <button type="button" aria-pressed={view === 'cfg'} onClick={() => setView('cfg')}>Настройки</button>
      </div>
      {view === 'ask' && <AgentAsk agent="muhtasib" onRule={reload} />}
      {view === 'nk' && <NikahDesk s={s} reload={reload} />}
      {view === 'skill' && <Skills s={s} reload={reload} />}
      {view === 'log' && <Journal s={s} reload={reload} />}
      {view === 'cfg' && <Settings s={s} reload={reload} />}
      {view === 'q' && q && <QueuePage key={q} q={q} wait={by(q)} fresh={q === 'guides' ? fresh : []} reload={reload} back={() => { open(null); reload(); }} screens={screens} nikah={<NikahDesk s={s} reload={reload} />} />}
      {view === 'q' && !q && <>
        <div className="mh-health">
          <TeamFace id="muhtasib" size={30} />
          <span>За сутки проверил <b>{s.day?.seen ?? 0}</b>, сам решил {s.day?.auto ?? 0}, скрыл {s.day?.hidden ?? 0}. <b>Ждут тебя {wait.length + fresh.length}</b>{urgent ? `, срочных ${urgent}` : ', срочного нет'}.</span>
        </div>
        <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{s.st?.last ? `Смотрел ${when(s.st.last)}.` : 'Ещё не смотрел.'}{s.st?.err ? ` ${s.st.err}` : ''}</p>
        <div className="mh-qs">
          {MH_QUEUES.map((x) => {
            const n = by(x.k).length + (x.k === 'guides' ? fresh.length : 0);
            return (
              <button key={x.k} type="button" className="mh-q" onClick={() => open(x.k)}>
                <span className="mh-qi">{x.ic}</span>
                <span className="mh-qt"><b>{x.t}</b><small>{dayBy(x.k) ? `за сутки ${dayBy(x.k)} · ` : ''}{x.s}</small></span>
                <em className={n ? '' : 'z'}>{n}</em><i className="mh-go" aria-hidden="true">›</i>
              </button>
            );
          })}
        </div>
        <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={run}>{busy ? 'Смотрю очереди…' : '↻ Проверить сейчас'}</button></div>
        {msg && <p className="tiny" role="status">{msg}</p>}
        {s.appeals.length > 0 && <>
          <div className="hq-sec"><span>«Не согласен» · {s.appeals.length}</span><i>читает человек</i></div>
          {s.appeals.map((a) => <AppealCard key={a.id} a={a} reload={reload} />)}
        </>}
        <div className="hq-sec"><span>Ждут тебя · {wait.length + fresh.length}</span></div>
        {!(wait.length + fresh.length) && <p className="hq-empty">Здесь пусто: ничего не ждёт твоего решения.</p>}
        {fresh.map((f) => <FreshCard key={f.src + f.uid} x={f} reload={reload} />)}
        {wait.map((x) => <MhCard key={x.id} x={x} reload={reload} />)}
        {auto.length > 0 && <>
          <div className="hq-sec"><span>Сделал сам за сутки · {auto.length}</span></div>
          <div className="mh-done">{auto.slice(0, 8).map((x) => <p key={x.id}>✓ {MH_WHERE[x.src]}: {DID[x.did] ?? (x.label === 'ok' ? 'чисто' : MH_LABEL[x.label]?.[0])}{x.t ? ` · «${x.t.slice(0, 60)}${x.t.length > 60 ? '…' : ''}»` : ''}</p>)}</div>
        </>}
      </>}
    </div>
  );
}
