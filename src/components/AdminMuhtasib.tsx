// «Штаб» → Мухтасиб (07.12.2026, mockup /mnt/project-files/muhtasib approved): the moderator's room.
// Five queues (complaints, nikah profiles, guides and teachers, halal signs, posts), each case with the context, his
// note and the owner's one-tap decision; «Не согласен» of people; «Навыки» (his skills from the owner's decisions);
// «Журнал» (what he and the owner did, who cannot write now); settings (what he may do by himself).
// Data: src/muhtasib.ts, server: api/_muhtasib.js, base: supabase/muhtasib.sql.
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import {
  MH_ACT, MH_LABEL, MH_QUEUE, MH_QUEUES, MH_WHERE, mhActs, mhAppealAnswer, mhCfgSet, mhDecide, mhLoad, mhOp, mhPropText, mhPropsNew, mhUnmute, mhWaiting,
  type MhCfg, type MhItem, type MhQueue, type MhRule, type MhState,
} from '../muhtasib';

const TZ = 'Europe/Amsterdam';
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const when = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `в ${hm(iso)}`;
  return `${new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' })}, ${hm(iso)}`;
};
const dm = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'long' });
const G = (g?: string) => (g === 'f' ? 'сестра' : g === 'm' ? 'брат' : '');
const W: Record<string, string> = { author: 'автор', reporter: 'пожаловался', other: 'участник' };
const DID: Record<string, string> = { hidden: 'скрыл до твоего решения', passed: 'пропустил', held: 'не показываю, вернул на правку', released: 'снова показывает', closed: 'закрыл как ложную', confirmed: 'подтвердил' };
const NEEDS_NOTE = new Set(['fix', 'ask']);
const HARD = new Set(['ban', 'ban_del', 'fake', 'reject']);

/** One case as the owner decides it: in the room and in «Решить». */
export function MhCard({ x, reload, short = false }: { x: MhItem; reload: () => void; short?: boolean }) {
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ act: string; t: string } | null>(null);
  const [more, setMore] = useState(!short);
  const lab = MH_LABEL[x.label] ?? [x.label, 'look'];
  const acts = mhActs(x);
  const main = acts.includes(x.propose) ? x.propose : acts[0];
  const order = [main, ...acts.filter((a) => a !== main)];
  const go = async (act: string, t = '') => {
    if (HARD.has(act) && !confirm(`${MH_ACT[act]}? Человек получит объяснение и сможет нажать «Не согласен».`)) return;
    setBusy(act);
    try {
      const r = await mhDecide(x.id, act, t);
      if (r?.error) alert(r.error === 'gone' ? 'Этот случай уже решён.' : 'Не получилось. Обнови страницу.');
    } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(''); setNote(null); reload();
  };
  const press = (act: string) => (NEEDS_NOTE.has(act) ? setNote({ act, t: x.fix || '' }) : go(act));
  const c = x.ctx || {};
  return (
    <div className={`mh-card${x.sev === 'urgent' ? ' urg' : ''}`}>
      <div className="mh-hd">
        {x.sev === 'urgent' && <span className="hq-tag bug">срочно</span>}
        <span className={`hq-tag ${lab[1]}`}>{lab[0]}</span>
        <b>{MH_WHERE[x.src]}{c.circle ? ` «${c.circle}»` : ''}</b>
        <span className="mh-tm">{when(x.created)}</span>
      </div>
      {x.who && (x.src !== 'halal') && (
        <p className="mh-who">
          {x.src === 'nikah' || x.src === 'guide' || x.src === 'teach' ? 'Кто: ' : 'На кого: '}
          <b>{c.name || (x.who_nick ? `@${x.who_nick}` : 'без ника')}</b>{G(x.who_g) ? ` · ${G(x.who_g)}` : ''}
          {(x.reports ?? 0) > 1 ? ` · жалоб за месяц: ${x.reports}` : ''}
          {x.muted ? ` · сейчас не может писать до ${dm(x.muted)}` : ''}
        </p>
      )}
      {x.did && DID[x.did] && <p className="mh-did">Мухтасиб уже: {DID[x.did]}</p>}
      {c.around && c.around.length > 0 && more && (
        <div className="mh-ctx">
          <small>Переписка вокруг (имена скрыты от модели)</small>
          {c.around.map((m, i) => <p key={i} className={m.me ? 'bad' : ''}><b>{W[m.w] ?? 'участник'}{G(m.g) ? `, ${G(m.g)}` : ''}:</b> {m.t || '…'}</p>)}
        </div>
      )}
      {(!c.around || !c.around.length) && c.t && <p className="mh-t">«{c.t}»</p>}
      {c.reason && <p className="tiny">Причина жалобы: «{c.reason}»{(c.n ?? 0) > 1 ? ` · жалоб: ${c.n}` : ''}</p>}
      {c.links && c.links.length > 0 && <p className="tiny">Ссылки: {c.links.join(', ')}</p>}
      {x.src === 'nikah' && (
        <div className="mh-nk">
          {x.pic && <img src={x.pic} alt="" className={x.who_g === 'f' || c.g === 'f' ? 'blur' : ''} />}
          <span>{[c.data?.age ? `${c.data.age}` : '', c.data?.city || '', c.data?.country || ''].filter(Boolean).join(', ')}{(x.who_g === 'f' || c.g === 'f') && x.pic ? <small>Фото сестры показываю только размытым</small> : null}</span>
        </div>
      )}
      {x.src === 'halal' && <p className="mh-who"><b>{c.name || x.ref}</b> · штрихкод {x.ref}{c.signs ? ` · отметили ${c.signs}` : ''}{c.body ? ` · знак ${c.body}` : ''}</p>}
      {(x.src === 'guide' || x.src === 'teach') && (c.until || c.subjects?.length || c.ref_person) && (
        <p className="tiny">{[c.subjects?.length ? `Предметы: ${c.subjects.join(', ')}` : '', c.until ? `Документ до ${c.until}` : '', c.ref_person ? `Рекомендует: ${c.ref_person}` : ''].filter(Boolean).join(' · ')}</p>
      )}
      {c.checks && c.checks.length > 0 && (
        <ul className="mh-chk">
          {c.checks.map((k, i) => <li key={i} className={k.ok}><i>{k.ok === 'yes' ? '✓' : k.ok === 'no' ? '!' : '?'}</i>{k.t}</li>)}
        </ul>
      )}
      {c.bad && c.bad.length > 0 && <p className="tiny hk-warn">В составе: {c.bad.join(', ')}</p>}
      {x.note && <div className="mh-think"><TeamFace id="muhtasib" size={20} /><span><b>Мухтасиб:</b> {x.note}</span></div>}
      {short && c.around && c.around.length > 0 && !more && <button type="button" className="link-btn" onClick={() => setMore(true)}>Показать переписку</button>}
      {note ? (
        <form className="mh-note" onSubmit={(e) => { e.preventDefault(); void go(note.act, note.t.trim()); }}>
          <small>{note.act === 'fix' ? 'Что поправить (уйдёт человеку):' : 'Какой документ нужен (уйдёт человеку):'}</small>
          <textarea rows={2} maxLength={400} value={note.t} onChange={(e) => setNote({ ...note, t: e.target.value })} placeholder={note.act === 'fix' ? 'убери из текста телефон, вали получит его после «да»' : 'чёткое фото лицензии, где видно имя'} />
          <div><button type="submit" className="pri-btn" disabled={!!busy}>Отправить</button><button type="button" className="link-btn" onClick={() => setNote(null)}>Отмена</button></div>
        </form>
      ) : (
        <div className="mh-acts">
          {order.map((a, i) => (
            <button key={a} type="button" disabled={!!busy} className={i === 0 ? 'p' : HARD.has(a) ? 'r' : ''} onClick={() => press(a)}>{busy === a ? '…' : MH_ACT[a] ?? a}</button>
          ))}
          <button type="button" className="n" disabled={!!busy} onClick={() => go('later')}>Потом</button>
        </div>
      )}
      {!short && (x.src !== 'halal' && x.src !== 'guide' && x.src !== 'teach') && <p className="tiny">Человек получит вежливое объяснение и кнопку «Не согласен».{x.by_uid ? ' Тот, кто жаловался, получит ответ, что жалобу разобрали.' : ''}</p>}
    </div>
  );
}

export interface MhCardItem { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Мухтасиб that waits for the owner, for «Решить». */
export function muhtasibCards(s: MhState | null, reload: () => void): MhCardItem[] {
  const out: MhCardItem[] = mhWaiting(s).map((x) => ({
    key: `mh${x.id}`, tag: x.sev === 'urgent' ? ['срочно', 'bug'] : (MH_LABEL[x.label] ?? ['проверка', 'look']) as [string, string],
    rank: x.sev === 'urgent' ? 0 : x.src === 'nikah' || x.src === 'guide' || x.src === 'teach' ? 4 : 3,
    node: <MhCard x={x} reload={reload} short />,
  }));
  for (const a of s?.cfg?.hired ? s.appeals || [] : []) {
    out.push({ key: `mha${a.id}`, tag: ['не согласен', 'q'], rank: 3, node: <AppealCard a={a} reload={reload} /> });
  }
  return out;
}
/** What he did by himself in the last day, for «Сделали сами». */
export function muhtasibDone(s: MhState | null): string[] {
  const d = s?.cfg?.hired ? s.day : null;
  if (!d || !d.seen) return [];
  const parts = [`Мухтасиб проверил ${d.seen}`];
  if (d.auto) parts.push(`сам решил ${d.auto}`);
  if (d.hidden) parts.push(`скрыл ${d.hidden}`);
  return [parts.join(', ')];
}

function AppealCard({ a, reload }: { a: MhState['appeals'][number]; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [t, setT] = useState('');
  const answer = async (ok: boolean) => {
    setBusy(true);
    try { await mhAppealAnswer(a.id, ok, t.trim()); } catch { alert('Нет связи.'); }
    setBusy(false); reload();
  };
  return (
    <div className="mh-card">
      <div className="mh-hd"><span className="hq-tag q">не согласен</span><b>{a.nick ? `@${a.nick}` : 'человек'}{a.src ? ` · ${MH_WHERE[a.src]}` : ''}</b><span className="mh-tm">{when(a.at)}</span></div>
      <p className="tiny">Решение: {a.ru}</p>
      <p className="mh-t">«{a.appeal}»</p>
      <textarea className="mh-ans" rows={2} maxLength={400} value={t} onChange={(e) => setT(e.target.value)} placeholder="Ответ человеку, по желанию" />
      <div className="mh-acts">
        <button type="button" className="p" disabled={busy} onClick={() => answer(true)}>Согласен, отменить решение</button>
        <button type="button" disabled={busy} onClick={() => answer(false)}>Решение остаётся</button>
      </div>
    </div>
  );
}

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
      {sw('nikah', 'Пропускать чистые анкеты Никаха', 'анкету с контактами возвращает на правку сам; фейки и фото всегда к тебе')}
      {sw('halal', 'Подтверждать халяль-знак по базе', 'только чёткий знак известного сертификата и без спорного в составе')}
      <div className="hq-sec"><span>Только ты, всегда</span></div>
      <div className="mh-never">Блокировка и запрет писать · удаление · «проверен» у гида и учительницы · отказ анкете как фейку · любое решение о деньгах</div>
      <div className="hq-rule"><b>Лимит расходов в месяц</b><div className="hq-tri">{[10, 25, 50].map((n) => <button key={n} type="button" aria-pressed={limit === n} onClick={() => set({ limit: n })}>${n}</button>)}</div><small>Потрачено в этом месяце ${usd.toFixed(2)}. Дойдёт до лимита: перестанет звать Claude, срочные слова ловит кодом, Хадиджа скажет.</small></div>
      <div className="hq-rule"><b>Мухтасиб работает</b><div className="hq-tri"><button type="button" aria-pressed={!cfg.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(cfg.off)} onClick={() => set({ off: true })}>Пауза</button></div><small>На паузе очереди копятся в «Вручную», как раньше.</small></div>
    </div>
  );
}

export function AdminMuhtasib({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<MhState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'q' | 'ask' | 'skill' | 'log' | 'cfg'>('q');
  const [q, setQ] = useState<MhQueue | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const reload = () => { mhLoad(7).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Мухтасибу нужна своя таблица: запусти supabase/muhtasib.sql в Supabase.</p>;
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={reload}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const wait = mhWaiting(s);
  const by = (k: MhQueue) => wait.filter((x) => MH_QUEUE[x.src] === k);
  const dayBy = (k: MhQueue) => Object.entries(s.day?.by || {}).filter(([src]) => MH_QUEUE[src as keyof typeof MH_QUEUE] === k).reduce((t, [, n]) => t + Number(n || 0), 0);
  const shown = q ? by(q) : wait;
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
        <button type="button" aria-pressed={view === 'q'} onClick={() => setView('q')}>Очереди{wait.length ? ` · ${wait.length}` : ''}</button>
        <button type="button" aria-pressed={view === 'skill'} onClick={() => setView('skill')}>Навыки · {(s.cfg.rules ?? []).length}{mhPropsNew(s).length ? ' ✦' : ''}</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'log'} onClick={() => setView('log')}>Журнал</button>
        <button type="button" aria-pressed={view === 'cfg'} onClick={() => setView('cfg')}>Настройки</button>
      </div>
      {view === 'ask' && <AgentAsk agent="muhtasib" onRule={reload} />}
      {view === 'skill' && <Skills s={s} reload={reload} />}
      {view === 'log' && <Journal s={s} reload={reload} />}
      {view === 'cfg' && <Settings s={s} reload={reload} />}
      {view === 'q' && <>
        <div className="mh-health">
          <TeamFace id="muhtasib" size={30} />
          <span>За сутки проверил <b>{s.day?.seen ?? 0}</b>, сам решил {s.day?.auto ?? 0}, скрыл {s.day?.hidden ?? 0}. <b>Ждут тебя {wait.length}</b>{urgent ? `, срочных ${urgent}` : ', срочного нет'}.</span>
        </div>
        <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{s.st?.last ? `Смотрел ${when(s.st.last)}.` : 'Ещё не смотрел.'}{s.st?.err ? ` ${s.st.err}` : ''}</p>
        <div className="mh-qs">
          {MH_QUEUES.map((x) => {
            const n = by(x.k).length;
            return (
              <button key={x.k} type="button" className="mh-q" aria-pressed={q === x.k} onClick={() => setQ(q === x.k ? null : x.k)}>
                <span className="mh-qi">{x.ic}</span>
                <span className="mh-qt"><b>{x.t}</b><small>{dayBy(x.k) ? `за сутки ${dayBy(x.k)} · ` : ''}{x.s}</small></span>
                <em className={n ? '' : 'z'}>{n}</em>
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
        <div className="hq-sec"><span>{q ? MH_QUEUES.find((x) => x.k === q)?.t : 'Ждут тебя'} · {shown.length}</span>{q && <button type="button" className="link-btn" onClick={() => setQ(null)}>все</button>}</div>
        {!shown.length && <p className="hq-empty">Здесь пусто: ничего не ждёт твоего решения.</p>}
        {shown.map((x) => <MhCard key={x.id} x={x} reload={reload} />)}
        {auto.length > 0 && <>
          <div className="hq-sec"><span>Сделал сам за сутки · {auto.length}</span></div>
          <div className="mh-done">{auto.slice(0, 8).map((x) => <p key={x.id}>✓ {MH_WHERE[x.src]}: {DID[x.did] ?? (x.label === 'ok' ? 'чисто' : MH_LABEL[x.label]?.[0])}{x.t ? ` · «${x.t.slice(0, 60)}${x.t.length > 60 ? '…' : ''}»` : ''}</p>)}</div>
        </>}
      </>}
    </div>
  );
}
