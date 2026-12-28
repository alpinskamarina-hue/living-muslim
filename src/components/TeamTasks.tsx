// «Задачи» of every assistant (a tab in its room) + the board of all tasks in «Команда» (08.12.2026, mockup
// /mnt/project-files/team-tasks approved by Ильгиз «Утверждаю»). The tasks are the same list as before (src/rashid.ts);
// what an assistant did by itself («Сам сделал») is read from the data each one already keeps, nothing new is checked.
import { useRef, useState, type ReactNode } from 'react';
import { TeamFace } from './TeamFace';
import { TaskAnswer } from './RashidInbox';
import { AskBlock } from './TaskAsk';
import { TaskHistory } from './TeamRuns';
import { orderPost } from '../katibaOrder';
import { rashidAccept } from '../rashidAccept';
import { RS_GEN, RS_TO, rsAnswerable, rsTaskRun, rsTaskShip, rsTasksAdd, rsTasksPatch, type RashidState, type RsTask, type RsTo } from '../rashid';
import { TK_AGENTS, TK_COL, tkAll, tkCol, tkCounts, tkDoneToday, tkFor, tkFrom, tkFromFace, tkHours, tkLive, tkLiveUrl, tkPath, tkPrevUrl, tkReady, tkShipping, tkShown, tkStuck, tkWhen, tkWhere, tkAsking, tkDue, tkMoveDue, tkScore, TK_DUE, tkKind, type TkCol, type TkCounts } from '../teamTasks';
import type { HakimState } from './AdminHakim';
import type { KatibaData } from './AdminKatiba';
import type { BlogData } from './AdminBlogReview';
import type { FbAdmin } from '../feedback';
import type { AminState } from '../amin';
import type { KhazinState } from '../khazin';
import type { KhabarState } from '../khabar';
import type { BashirState } from '../bashir';
import type { MhState } from '../muhtasib';
import type { KhState } from '../khadija';

/** What «Задачи» and the board read (the same data «Штаб» already loads). */
export interface TkData {
  hakim: HakimState | null; katiba: KatibaData | null; blog: BlogData | null; fb: FbAdmin | null; amin: AminState | null; khazin: KhazinState | null;
  khabar: KhabarState | null; bashir: BashirState | null; rashid: RashidState | null; mh: MhState | null; kh: KhState | null;
}

const SHE = new Set(['katiba', 'khadija']);
// Хаким's «Техзадачи» (09.12.2026, схема команды): only he passes work to Claude.
const HK_CLAUDE: Partial<RsTask> = { st: 'took', code: true, by: 'ты отдал Claude через Хакима' };
const HK_CLOSE: Partial<RsTask> = { st: 'done', by: 'закрыто без Claude' };
const HK_DUP: Partial<RsTask> = { st: 'done', by: 'дубль: такая задача уже есть' };
/** Хаким's technical tasks that wait for a decision: not given to Claude yet. */
export const hkTech = (xs: RsTask[]) => xs.filter((x) => x.to === 'hakim' && (x.st === 'ok' || x.st === 'took') && !x.code && !x.pr);
const ACCEPT = new Set<string>(['khabar', 'bashir', 'muhtasib']);
const NAME: Record<string, string> = { ...RS_TO, katiba: 'Марьям Катиба', khadija: 'Хадиджа', fb: 'Обращения', owner: 'Ты', blog: 'SEO Geo' };
const isTo = (id: string): id is RsTo => id in RS_TO;
const DAY = 86400000;
const n0 = (n: number) => n.toLocaleString('ru-RU');
const recent = (iso?: string | null, days = 2) => !!iso && Date.now() - Date.parse(iso) < days * DAY;

// ===== «Сам сделал»: own work by the schedule, from the data each one keeps =====

export interface SelfLine { t: string; at?: string; ok?: string }
export function selfDone(d: TkData, id: string): SelfLine[] {
  const out: SelfLine[] = [];
  if (id === 'hakim' && d.hakim) {
    const h = d.hakim;
    const runs = h.day.find((r) => r.k === 'site')?.runs;
    const red = h.open.filter((i) => i.level === 'red').length;
    if (runs) out.push({ t: `Проверил сайт и сервисы ${runs} раз за сутки`, ok: red ? `не работает ${red}` : 'всё работает', at: h.last[0]?.at });
    for (const r of h.reports.filter((r) => recent(r.at))) out.push({ t: r.kind === 'morning' ? 'Утренняя сводка для тебя и Claude' : r.kind === 'weekly' ? 'Недельная сводка' : `Сводка: ${r.kind}`, at: r.at, ok: '✓' });
    for (const i of h.incidents.filter((i) => recent(i.closed))) out.push({ t: `Сбой закрыт: ${i.title}`, at: i.closed!, ok: '✓' });
    if (h.today.errors) out.push({ t: `Ошибки у людей за сутки: ${h.today.errors}`, ok: 'разобрал' });
  }
  if (id === 'katiba') {
    for (const x of (d.katiba?.drafts ?? []).filter((x) => x.status === 'published' && recent(x.post?.at || x.at))) out.push({ t: `Пост в главном круге: «${x.body.replace(/\s+/g, ' ').slice(0, 60)}…»`, at: x.post?.at || x.at, ok: x.post ? `${x.post.views} просм.` : '✓' });
    const drafts = (d.katiba?.drafts ?? []).filter((x) => x.status === 'draft').length;
    if (drafts) out.push({ t: `Черновиков постов ждут тебя: ${drafts}` });
    for (const a of (d.blog?.list ?? []).filter((a) => recent(a.live_at))) out.push({ t: `Статья вышла: «${a.title}»`, at: a.live_at!, ok: '✓' });
  }
  if (id === 'fb' && d.fb) {
    const fresh = d.fb.items.filter((x) => recent(x.at, 1)).length;
    if (fresh) out.push({ t: `Принесли обращений от людей: ${fresh}` });
    for (const x of d.fb.items.filter((x) => x.delivered && recent(x.done_at))) out.push({ t: `Сообщили ответ: «${x.title || x.body.slice(0, 50)}»`, at: x.done_at!, ok: '✓' });
  }
  if (id === 'amin' && d.amin) {
    const a = d.amin;
    const got = a.mails.filter((m) => recent(m.at, 1));
    if (got.length) out.push({ t: `Разобрал писем: ${got.length}`, at: a.st.last, ok: a.st.block ? 'стоит' : '✓' });
    for (const m of a.mails.filter((m) => m.status === 'sent' && recent(m.decided))) out.push({ t: `Ответ ушёл: «${m.subject.slice(0, 50)}»`, at: m.decided!, ok: '✓' });
    if (a.st.block) out.push({ t: 'Zoho не пускает: нужен тариф Mail Lite', ok: 'стоит' });
  }
  if (id === 'khazin' && d.khazin?.hired) {
    for (const l of d.khazin.log.filter((l) => recent(l.at)).slice(0, 6)) out.push({ t: l.text, at: l.at, ok: '✓' });
    if (d.khazin.st.last) out.push({ t: `Проверил оплаты${d.khazin.st.seen ? `: ${d.khazin.st.seen}` : ''}`, at: d.khazin.st.last, ok: d.khazin.st.error ? 'ошибка' : '✓' });
  }
  if (id === 'khabar' && d.khabar?.cfg?.hired) {
    const k = d.khabar;
    if (k.day.read) out.push({ t: `Прочитал новостей ${n0(k.day.read)}, принёс тебе ${k.day.brought}`, at: k.st.last, ok: k.day.published ? `вышло ${k.day.published}` : '✓' });
    for (const x of k.items.filter((x) => x.status === 'published' && recent(x.at))) out.push({ t: `Новость вышла: «${x.body.replace(/\s+/g, ' ').slice(0, 55)}…»`, at: x.at!, ok: x.post ? `${x.post.views} просм.` : '✓' });
  }
  if (id === 'bashir' && d.bashir?.cfg?.hired) {
    const b = d.bashir;
    if (b.st.read && recent(b.st.last, 1)) out.push({ t: `Просмотрел обсуждений: ${n0(b.st.read)}`, at: b.st.last, ok: '✓' });
    if (b.week.found) out.push({ t: `За неделю нашёл ${b.week.found}, ответили ${b.week.done}, переходов ${b.week.clicks}` });
  }
  if (id === 'rashid' && d.rashid?.cfg?.hired) {
    const r = d.rashid;
    for (const day of r.days.filter((x) => recent(x.v?.at || x.at))) {
      const g = day.v?.gsc;
      out.push({ t: g ? `Утренний разбор: показов за неделю ${n0(g.week.impr)}, кликов ${g.week.clicks}` : 'Утренний разбор', at: day.v?.at || day.at, ok: '✓' });
      if (day.v?.bing) out.push({ t: `Bing Webmaster: страниц ${day.v.bing.pages_n}${day.v.bing.index != null ? `, в индексе ${day.v.bing.index}` : ''}`, at: day.v.bing.at, ok: '✓' });
    }
    for (const v of Object.values(r.reviews || {}).filter((v) => recent(v.at))) out.push({ t: `Проверил статью «${v.title}»`, at: v.at, ok: `${v.score}/100` });
    const yes = (r.urls.fresh || []).filter((u) => u.google === 'yes' && recent(u.checked, 1)).length;
    if (yes) out.push({ t: `Новых страниц в Google: ${yes}`, ok: '✓' });
  }
  if (id === 'muhtasib' && d.mh?.cfg?.hired) {
    const m = d.mh;
    if (m.day?.seen) out.push({ t: `Проверил ${m.day.seen}, сам решил ${m.day.auto}${m.day.hidden ? `, скрыл ${m.day.hidden}` : ''}`, at: m.st.last, ok: '✓' });
    for (const l of m.log.filter((l) => recent(l.created) && l.did).slice(0, 4)) out.push({ t: `${l.label}: ${l.did}`, at: l.created, ok: '✓' });
  }
  if (id === 'khadija' && d.kh) {
    for (const g of d.kh.digests.filter((g) => recent(g.at))) out.push({ t: `${g.slot === 'am' ? 'Утренняя' : 'Вечерняя'} сводка${g.data.total ? `: ${g.data.total} пунктов` : ''}`, at: g.at, ok: g.pushed ? 'пришла тебе' : '✓' });
    const urg = d.kh.items.filter((x) => x.sent && recent(x.at, 1)).length;
    if (urg) out.push({ t: `Срочное сразу тебе: ${urg}` });
  }
  return out.sort((a, b) => (b.at || '9').localeCompare(a.at || '9'));
}

function SelfDone({ d, id, limit }: { d: TkData; id: string; limit?: number }) {
  const [all, setAll] = useState(false);
  const xs = selfDone(d, id);
  if (!xs.length) return <p className="tiny">Пока ничего: своя работа по расписанию появится здесь.</p>;
  const day = (x: SelfLine) => (x.at ? (tkWhen(x.at).startsWith('вчера') ? 'вчера' : tkWhen(x.at).startsWith('сегодня') ? 'сегодня' : 'раньше') : 'сегодня');
  const shown = all || !limit ? xs : xs.slice(0, limit);
  const groups = ['сегодня', 'вчера', 'раньше'].map((g) => [g, shown.filter((x) => day(x) === g)] as const).filter(([, l]) => l.length);
  return (
    <>
      {groups.map(([g, l]) => (
        <div key={g}>
          {groups.length > 1 && <div className="tk-sub">{g}</div>}
          <div className="tk-self">
            {l.map((x, i) => (
              <p key={i}><em>{x.at ? tkWhen(x.at).replace(/^(сегодня|вчера) /, '') : ''}</em><span>{x.t}</span>{x.ok && <b className={x.ok === 'стоит' || x.ok === 'ошибка' || x.ok.startsWith('не работает') ? 'bad' : ''}>{x.ok === '✓' ? '✓' : x.ok}</b>}</p>
            ))}
          </div>
        </div>
      ))}
      {limit && xs.length > limit && <button type="button" className="link-btn" onClick={() => setAll(!all)}>{all ? 'Свернуть' : `Ещё ${xs.length - limit} ›`}</button>}
    </>
  );
}

// ===== one task =====

function Where({ x }: { x: RsTask }) {
  const w = tkWhere(x);
  return <p className={`tk-where ${w.tone}`}>{w.t}</p>;
}

/** The project where the owner writes Claude (the fallback of «Выложить» without the GitHub key). */
const CLAUDE_URL = 'https://claude.ai/code/project/chan_01XzS2uyH3DpmKDMQedTfh8L';
const shortUrl = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');

/** «Выложить» for one or more of Claude's pull requests. Без ключа GitHub: says how to do it by hand. */
async function ship(prs: number[], reload: () => void): Promise<string> {
  const r = await rsTaskShip(prs);
  reload();
  if (r.error === 'notoken') return 'notoken';
  if (r.error) return 'Не получилось выложить, попробуй ещё раз через минуту.';
  if (r.failed?.length) return `Не выложено: ${r.failed.map((f) => `#${f.n} (${f.why})`).join(', ')}.`;
  return '';
}

function ShipNote({ msg }: { msg: string }) {
  if (!msg) return null;
  if (msg === 'notoken') return <p className="tk-where me">Ключ GitHub для выкладки ещё не задан. Пока напиши Claude «выложи»: <a href={CLAUDE_URL} target="_blank" rel="noreferrer">открыть проект</a>.</p>;
  return <p className="tk-where bad">{msg}</p>;
}

/** What Claude did on a task, the test link and «Выложить» / «Есть замечание» (09.12.2026, mockup screens 2 and 4). */
export function PrBlock({ x, reload, full, mini }: { x: RsTask; reload: () => void; full?: boolean; mini?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState('');
  const pr = x.pr;
  if (!pr || pr.st === 'closed') return null;
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const doShip = async () => { setBusy(true); setMsg(await ship([pr.n], reload)); setBusy(false); };
  const sendNote = async () => {
    if (!note.trim()) return;
    setBusy(true);
    try { await rsTasksPatch({ [x.id]: { pr: { ...pr, note: note.trim().slice(0, 1000), note_at: new Date().toISOString() } } }); } catch { alert('Не сохранилось.'); }
    setBusy(false); setNoting(false); setNote(''); reload();
  };
  const live = tkLive(x);
  if (mini && !tkReady(x)) return null;
  const prev = tkPrevUrl(x);
  const did = pr.did || [];
  return (
    <div className="tk-pr" onClick={stop}>
      {did.length > 0 && !live && !mini && (
        <div className="tk-pr-did">
          <p><span className="tk-cl">C</span><b>Claude сделал</b>{pr.ready_at ? ` · ${tkWhen(pr.ready_at)}` : ''}</p>
          <ul>{(full ? did : did.slice(0, 3)).map((d, i) => <li key={i}>{d}</li>)}</ul>
        </div>
      )}
      {mini ? null : live ? <a className="tk-pr-link" href={tkLiveUrl(x)} target="_blank" rel="noreferrer">↗ {shortUrl(tkLiveUrl(x))}</a>
        : prev && pr.st === 'ready' ? <a className="tk-pr-link" href={prev} target="_blank" rel="noreferrer">↗ Открыть тестовую страницу{pr.path ? ` ${pr.path}` : ''}</a> : null}
      {full && <a className="tk-pr-gh" href={pr.url} target="_blank" rel="noreferrer">Что поменялось в коде (#{pr.n})</a>}
      {tkReady(x) && !noting && (
        <div className="kt-acts tk-acts">
          <button type="button" className="p" disabled={busy} onClick={() => void doShip()}>{busy ? 'Выкладываю…' : mini ? 'Выложить' : 'Выложить на сайт'}</button>
          {mini ? (prev ? <a className="tk-kb-open" href={prev} target="_blank" rel="noreferrer">Открыть ссылку</a> : null) : <button type="button" disabled={busy} onClick={() => setNoting(true)}>Есть замечание</button>}
        </div>
      )}
      {noting && (
        <div className="tk-new">
          <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Что поправить, словами" autoFocus />
          <div className="kt-acts tk-acts">
            <button type="button" className="p" disabled={busy || !note.trim()} onClick={() => void sendNote()}>Вернуть Claude</button>
            <button type="button" className="link-btn" onClick={() => setNoting(false)}>Отмена</button>
          </div>
        </div>
      )}
      <ShipNote msg={msg} />
    </div>
  );
}

function TaskCard({ x, showTo, onOpen, reload, mini }: { x: RsTask; showTo?: boolean; onOpen: () => void; reload: () => void; mini?: boolean }) {
  const f = tkFromFace(x.from);
  const col = tkCol(x);
  const ready = tkReady(x);
  const asking = tkAsking(x);
  const st = x.st === 'no' ? 'Не надо' : x.st === 'new' ? 'черновик' : tkLive(x) ? 'На сайте ✓' : asking ? 'Ждёт тебя' : ready ? 'Проверь' : tkShipping(x) ? 'Выкладывается' : TK_COL[col];
  const stc = tkStuck(x) ? 'bad' : tkLive(x) ? 'done' : ready || asking ? 'me' : col;
  return (
    <div role="button" tabIndex={0} className={`tk-card${mini ? ' tk-kb-card' : ''}${tkStuck(x) ? ' stuck' : ready || asking ? ' ready' : col === 'work' ? ' work' : ''}${col === 'done' ? ' done' : ''}`} onClick={onOpen} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(); } }}>
      <span className="tk-h">
        {showTo ? <>{isTo(x.to) && x.to !== 'owner' && x.to !== 'blog' ? <TeamFace id={x.to} size={22} /> : null}<b>{NAME[x.to] ?? x.to}</b><i>← {tkFrom(x.from).replace(/^ты, /, 'от тебя, ')}</i></>
          : <>{f && <TeamFace id={f} size={22} />}<i>от: {tkFrom(x.from)}</i></>}
        <i>· {col === 'done' ? tkWhen(x.pr?.live_at || x.done || x.ans_at || x.at) : tkFor(x)}</i>
        <DueChip x={x} />
        {!mini && <span className={`tk-st ${stc}`}>{st}</span>}
      </span>
      <span className="tk-t">{x.t}</span>
      {!showTo && !mini && x.why && !ready && <span className="tk-why">Зачем: {x.why}</span>}
      {x.ans && col !== 'done' && !x.pr && !mini && <span className="tk-ans"><b>{NAME[x.to]}:</b> {x.res || x.ans.split('\n').find((l) => l.trim())?.replace(/\*\*/g, '')}</span>}
      <AskBlock x={x} reload={reload} mini={mini} />
      <PrBlock x={x} reload={reload} mini={mini} />
      <Where x={x} />
    </div>
  );
}

/** «Готово = проверено» (20.12.2026): the date of an open task, green / gold / red. */
function DueChip({ x }: { x: RsTask }) {
  const d = tkDue(x);
  return d ? <span className={`tkd-chip ${d.tone}`}>{d.t}</span> : null;
}

/** On the open task: move the date, give it to another one (mockup screen 5 «Срок можно поменять»). */
function DueEdit({ x, reload }: { x: RsTask; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const save = async (p: Partial<RsTask>) => { setBusy(true); try { await rsTasksPatch({ [x.id]: p }); } catch { alert('Не сохранилось.'); } setBusy(false); reload(); };
  if ((x.st !== 'ok' && x.st !== 'took') || x.to === 'owner' || x.code || x.pr) return null;
  return (
    <div className="tkd-edit">
      <span>Хозяин: <b>{NAME[x.to] ?? x.to}</b> · {tkDue(x)?.t || 'срок не задан'}</span>
      <div className="kt-acts tk-acts">
        <button type="button" disabled={busy} onClick={() => void save(tkMoveDue(x, 1))}>+1 день</button>
        <button type="button" disabled={busy} onClick={() => void save(tkMoveDue(x, 3))}>+3 дня</button>
        <select aria-label="Отдать другому" disabled={busy} value="" onChange={(e) => { const to = e.target.value as RsTo; if (to) void save({ to, st: 'ok', took: undefined, ans: undefined, ans_at: undefined, res: undefined, proof: undefined, lad: 0, redo: undefined, by: `ты отдал от ${RS_GEN[x.to] ?? x.to}`, due: new Date(Date.now() + TK_DUE[tkKind({ ...x, to })] * 86400000).toISOString() }); }}>
          <option value="">Отдать другому…</option>
          {TK_AGENTS.filter((k) => k !== x.to).map((k) => <option key={k} value={k}>{NAME[k] ?? k}</option>)}
        </select>
      </div>
    </div>
  );
}

/** «Честный счёт недели» (mockup screen 6): only what the check confirmed. */
function WeekScore({ xs }: { xs: RsTask[] }) {
  const rows = tkScore(xs).filter((r) => r.ok || r.fail || r.late);
  if (!rows.length) return null;
  return (
    <div className="tkd-score">
      <div className="hq-sec"><span>Неделя · считается только проверенное</span></div>
      <table>
        <thead><tr><th /><th>проверено ✓</th><th>не подтв.</th><th>просрочено</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.to}><td>{isTo(r.to) && r.to !== 'blog' ? <TeamFace id={r.to} size={18} /> : null}{NAME[r.to] ?? r.to}</td><td className="g">{r.ok}</td><td className={r.fail ? 'b' : ''}>{r.fail}</td><td className={r.late ? 'b' : ''}>{r.late}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** «Готово к проверке» on top of the board: everything Claude made, one link, «Выложить все» (mockup screen 3). */
export function ReadyBlock({ xs, reload, open }: { xs: RsTask[]; reload: () => void; open: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!xs.length) return null;
  const prs = [...new Set(xs.map((x) => x.pr!.n))];
  const first = xs.find((x) => tkPrevUrl(x));
  const at = xs.map((x) => x.pr?.ready_at || '').sort().pop();
  const all = async () => { setBusy(true); setMsg(await ship(prs, reload)); setBusy(false); };
  return (
    <div className="tk-ready">
      <b>Готово к проверке · {xs.length}</b>
      <small>Claude сделал{at ? ` · тестовая ссылка готова ${tkWhen(at)}` : ''}</small>
      <ul>{xs.map((x) => <li key={x.id}><button type="button" className="link-btn" onClick={() => open(x.id)}>{x.t.length > 80 ? `${x.t.slice(0, 78)}…` : x.t}</button></li>)}</ul>
      <div className="kt-acts tk-acts">
        <button type="button" className="p" disabled={busy} onClick={() => void all()}>{busy ? 'Выкладываю…' : xs.length > 1 ? `Выложить все ${xs.length}` : 'Выложить'}</button>
        {first && <a href={tkPrevUrl(first)} target="_blank" rel="noreferrer">Открыть ссылку</a>}
      </div>
      <ShipNote msg={msg} />
    </div>
  );
}

/** «Написать пост сейчас» on a task of Катиба (14.12.2026): the draft now, not the next morning. */
function KatibaNow({ x }: { x: RsTask }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (msg) return <p className="tk-where ok">{msg} <a href="/app/?go=katiba">Открыть Катибу ›</a></p>;
  return <button type="button" className="ghost-btn" disabled={busy} onClick={async () => { setBusy(true); setMsg(await orderPost(`${x.t}${x.why ? ` (${x.why})` : ''}`, 'task', (y) => y.id === x.id).catch(() => 'Нет связи. Попробуй ещё раз.')); setBusy(false); }}>{busy ? 'Катиба пишет, около минуты…' : '✍ Написать пост сейчас'}</button>;
}

/** «Ждут твоего решения» on top of the board: every question on a task, answered right here (14.12.2026, screen 3). */
function AskTop({ xs, reload, open }: { xs: RsTask[]; reload: () => void; open: (id: string) => void }) {
  if (!xs.length) return null;
  return (
    <div className="tk-ready tka-top">
      <b>Ждут твоего решения · {xs.length}</b>
      <small>ответ кнопкой, Claude возьмёт в ближайшую проверку (каждый час, {tkHours()})</small>
      {xs.map((x) => (
        <div key={x.id} className="tka-row">
          <button type="button" className="link-btn" onClick={() => open(x.id)}>{isTo(x.to) && x.to !== 'owner' && x.to !== 'blog' ? <TeamFace id={x.to} size={20} /> : null}{x.t.length > 80 ? `${x.t.slice(0, 78)}…` : x.t}</button>
          <AskBlock x={x} reload={reload} mini />
        </div>
      ))}
    </div>
  );
}

/** A task opened: its whole path, the answer and the buttons that were there before. */
const NOTE_BY: Record<string, string> = { owner: 'ты', rashid: 'Рашид', hakim: 'Хаким', safir: 'Сафир', katiba: 'Катиба', khabar: 'Хабар', bashir: 'Башир', amin: 'Амин', claude: 'Claude' };
/** «Добавить замечание» (21.12.2026, issue #368): the owner or an assistant adds a note to an open task; Claude reads it in the review. */
function TaskNotes({ x, open, reload }: { x: RsTask; open: boolean; reload: () => void }) {
  const [adding, setAdding] = useState(false);
  const [t, setT] = useState('');
  const [busy, setBusy] = useState(false);
  const notes = x.notes || [];
  if (!notes.length && !open) return null;
  const save = async () => {
    if (!t.trim()) return;
    setBusy(true);
    try { await rsTasksPatch({ [x.id]: { notes: [...notes, { t: t.trim().slice(0, 1000), by: 'owner', at: new Date().toISOString() }].slice(-20) } }); setT(''); setAdding(false); } catch { alert('Не сохранилось.'); }
    setBusy(false); reload();
  };
  return (
    <>
      <div className="hq-sec"><span>Замечания</span>{notes.length > 0 && <i>{notes.length}</i>}</div>
      {notes.map((n, i) => <p key={i} className="tk-why tk-note"><b>{NOTE_BY[n.by] || n.by}</b> · {tkWhen(n.at)}<br />{n.t}</p>)}
      {open && !adding && <button type="button" className="link-btn" onClick={() => setAdding(true)}>+ Добавить замечание</button>}
      {adding && (
        <div className="tk-new">
          <textarea rows={3} maxLength={1000} value={t} onChange={(e) => setT(e.target.value)} placeholder="Что учесть, словами. Claude увидит на ближайшем разборе" autoFocus />
          <div className="kt-acts tk-acts">
            <button type="button" className="p" disabled={busy || !t.trim()} onClick={() => void save()}>{busy ? 'Сохраняю…' : 'Сохранить'}</button>
            <button type="button" className="link-btn" onClick={() => setAdding(false)}>Отмена</button>
          </div>
        </div>
      )}
    </>
  );
}

function TaskOpen({ x, back, reload }: { x: RsTask; back: () => void; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const set = async (p: Partial<RsTask>, parent?: Partial<RsTask>) => { setBusy(true); try { await rsTasksPatch({ [x.id]: p, ...(parent && x.parent ? { [x.parent]: parent } : {}) }); } catch { alert('Не сохранилось.'); } setBusy(false); reload(); back(); };
  const ask = async () => {
    setBusy(true);
    const r = await rsTaskRun(x.id, !!x.ans);
    setBusy(false);
    if (r.error === 'paused') alert(r.text || 'Помощник на паузе.');
    else if (r.error && r.error !== 'closed') alert('Сейчас не получилось ответить, попробуй ещё раз через минуту.');
    reload(); back();
  };
  const f = tkFromFace(x.from);
  const col = tkCol(x);
  const open = (x.st === 'ok' || x.st === 'took') && !tkShipping(x);
  return (
    <div className="tk-open">
      <button type="button" className="link-btn" onClick={back}>‹ Назад к задачам</button>
      <div className={`tk-card${tkStuck(x) ? ' stuck' : col === 'work' ? ' work' : ''}`}>
        <span className="tk-h">{f && <TeamFace id={f} size={22} />}<i>от: {tkFrom(x.from)}</i><span className={`tk-st ${tkStuck(x) ? 'bad' : col}`}>{TK_COL[col]}{open ? ` · ${tkFor(x)}` : ''}</span></span>
        <span className="tk-t big">{x.t}</span>
        {x.why && <span className="tk-why">Зачем: {x.why}</span>}
        {x.url && <a className="tk-why" href={x.url.startsWith('http') ? x.url : `https://living-muslim.app${x.url}`} target="_blank" rel="noreferrer">{x.url}</a>}
      </div>
      {x.ask && <AskBlock x={x} reload={reload} />}
      <DueEdit x={x} reload={reload} />
      <div className="hq-sec"><span>Путь задачи</span></div>
      <div className="tk-path">
        {tkPath(x).map((s, i) => (
          <p key={i} className={s.k}><b>{s.t}</b>{s.sub && <span> · {s.sub}</span>}<small>{s.at ? tkWhen(s.at) : s.k === 'next' ? 'дальше' : ''}</small></p>
        ))}
      </div>
      <TaskNotes x={x} open={open} reload={reload} />
      <TaskHistory x={x} />
      {x.pr && x.pr.st !== 'closed' && <><div className="hq-sec"><span>{tkLive(x) ? 'На сайте' : 'Работа Claude'}</span></div><PrBlock x={x} reload={reload} full /></>}
      {x.ans && <><div className="hq-sec"><span>Ответ</span></div><TaskAnswer x={x} /></>}
      {x.res && !x.ans && <p className="tiny">Итог: {x.res}</p>}
      {x.item && x.to === 'safir' && <a className="link-btn" href="/app/?go=safir">Открыть в комнате Сафира ›</a>}
      {open && x.to === 'katiba' && !x.pr && <KatibaNow x={x} />}
      {open && (
        <div className="kt-acts tk-acts">
          {x.to === 'hakim' && !x.code && !x.pr && <>
            <button type="button" className="p" disabled={busy} onClick={() => set(HK_CLAUDE, { by: 'Хаким передал Claude в ближайший разбор' })}>Отдать Claude</button>
            <button type="button" disabled={busy} onClick={() => set(HK_CLOSE, { st: 'done', by: 'Хаким закрыл без Claude' })}>Закрыто без Claude</button>
          </>}
          {ACCEPT.has(x.to) && !rsAnswerable(x) ? <>
            <button type="button" className="p" disabled={busy} onClick={async () => { try { await rashidAccept(x.to, x.t); await set({ st: 'done', by: 'ты принял, работает всегда', res: 'принято в навыки' }); } catch { alert('Не сохранилось.'); } }}>Принять</button>
          </> : x.code || x.pr || x.to === 'hakim' ? null : <button type="button" className="p" disabled={busy} onClick={() => set({ st: 'done', by: 'отметил ты' })}>Сделано ✓</button>}
          {ACCEPT.has(x.to) && /Принять/.test(x.by || '') && <button type="button" disabled={busy} onClick={async () => { try { await rashidAccept(x.to, x.t); await set({ st: 'done', by: 'ты принял, работает всегда', res: 'принято в навыки' }); } catch { alert('Не сохранилось.'); } }}>Принять</button>}
          {rsAnswerable(x) && !x.pr && <button type="button" disabled={busy} onClick={() => void ask()}>{busy ? 'Отвечает…' : x.to === 'hakim' && !x.ans ? 'Сам отвечу' : x.ans ? 'Спросить ещё раз' : 'Ответить сейчас'}</button>}
          <button type="button" className="link-btn" disabled={busy} onClick={() => set({ st: 'no', by: 'ты отменил' })}>Не надо</button>
        </div>
      )}
      {x.st === 'new' && <p className="tiny">Это черновик Рашида: отправь его у Рашида во вкладке «Сегодня».</p>}
    </div>
  );
}

function Seg({ c, on, set }: { c: TkCounts; on: TkCol; set: (k: TkCol) => void }) {
  return (
    <div className="tk-seg" role="tablist">
      {(['wait', 'work', 'check', 'done'] as TkCol[]).filter((k) => k !== 'check' || c.check > 0 || on === 'check').map((k) => (
        <button key={k} type="button" role="tab" aria-selected={on === k} onClick={() => set(k)}><b>{c[k]}</b>{TK_COL[k]}</button>
      ))}
    </div>
  );
}

const byCol = (xs: RsTask[], k: TkCol) => xs.filter((x) => tkShown(x) && tkCol(x) === k).sort((a, b) => (k === 'done' ? (b.done || b.at).localeCompare(a.done || a.at) : Number(tkStuck(b)) - Number(tkStuck(a)) || (b.sent || b.at).localeCompare(a.sent || a.at)));

/** The number on the tab «Задачи» of one assistant: waiting + in work. */
export function agentTaskCount(s: RashidState | null, id: string) {
  const c = tkCounts(tkAll(s).filter((x) => x.to === id));
  return c.wait + c.work;
}

/** Хаким's «Техзадачи»: what the team says needs code. He (or the owner) gives it to Claude, marks a duplicate or closes it. */
function HakimTech({ xs, all, open, reload }: { xs: RsTask[]; all: RsTask[]; open: (id: string) => void; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const toClaude = all.filter((x) => x.code && (x.st === 'ok' || x.st === 'took') && !tkLive(x)).length;
  const act = async (x: RsTask, p: Partial<RsTask>, parent: Partial<RsTask>) => {
    setBusy(x.id);
    try { await rsTasksPatch({ [x.id]: p, ...(x.parent ? { [x.parent]: parent } : {}) }); } catch { alert('Не сохранилось.'); }
    setBusy(''); reload();
  };
  return (
    <div className="tk-tech">
      <div className="hq-sec"><span>Техзадачи · только через Хакима</span><i>{xs.length}</i></div>
      <p className="tiny">Всё, где нужен код, сначала приходит сюда. Claude берёт только то, что отдал Хаким{toClaude ? ` (сейчас у Claude: ${toClaude})` : ''}.</p>
      {!xs.length && <p className="tiny">Техзадач без решения нет.</p>}
      {xs.map((x) => {
        const f = tkFromFace(x.from);
        return (
          <div key={x.id} className="tk-card work">
            <span className="tk-h">{f && <TeamFace id={f} size={22} />}<b>{tkFrom(x.from).replace(/: нужен код$/, '')}</b><i>→ Хаким · {tkFor(x)}</i></span>
            <button type="button" className="link-btn tk-t" onClick={() => open(x.id)}>{x.t}</button>
            {x.ans && <span className="tk-ans"><b>Хаким:</b> {x.res || x.ans.split('\n').find((l) => l.trim())?.replace(/\*\*/g, '')}</span>}
            <div className="kt-acts tk-acts">
              <button type="button" className="p" disabled={!!busy} onClick={() => void act(x, HK_CLAUDE, { by: 'Хаким передал Claude в ближайший разбор' })}>Отдать Claude</button>
              <button type="button" disabled={!!busy} onClick={() => void act(x, HK_DUP, { st: 'done', by: 'Хаким: такая задача уже есть' })}>Дубль</button>
              <button type="button" disabled={!!busy} onClick={() => void act(x, HK_CLOSE, { st: 'done', by: 'Хаким закрыл без Claude' })}>Закрыто без Claude</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}


// ===== Канбан / Список (10.12.2026, mockup /mnt/project-files/task-kanban approved by Ильгиз «Утверждаю») =====

type TkView = 'kb' | 'list';
const VIEW_KEY = 'lm_tk_view';
/** The chosen view, remembered on this device (the board and every room share it). Kanban by default. */
function useTkView(): [TkView, (v: TkView) => void] {
  const [v, setV] = useState<TkView>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'kb'; } catch { return 'kb'; } });
  return [v, (n: TkView) => { setV(n); try { localStorage.setItem(VIEW_KEY, n); } catch { /* */ } }];
}

function ViewToggle({ v, set }: { v: TkView; set: (v: TkView) => void }) {
  return (
    <div className="tk-view" role="tablist" aria-label="Вид задач">
      <button type="button" role="tab" aria-selected={v === 'kb'} onClick={() => set('kb')}>▦ Канбан</button>
      <button type="button" role="tab" aria-selected={v === 'list'} onClick={() => set('list')}>☰ Список</button>
    </div>
  );
}

interface KbCol { k: string; name: string; tone?: 'bad' | 'me' | 'ok'; n: number; xs: RsTask[]; empty: string; foot?: ReactNode }

/** Columns side by side on a wide screen; on a phone they swipe one by one, with buttons of the columns on top. */
function Kanban({ cols, card, start }: { cols: KbCol[]; card: (x: RsTask) => ReactNode; start?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const first = Math.max(0, cols.findIndex((c) => c.k === start));
  const [on, setOn] = useState(first);
  const go = (i: number) => { setOn(i); const el = box.current?.children[i] as HTMLElement | undefined; if (el && box.current) box.current.scrollTo({ left: el.offsetLeft - box.current.offsetLeft, behavior: 'smooth' }); };
  const onScroll = () => {
    const b = box.current;
    if (!b) return;
    const kids = [...b.children] as HTMLElement[];
    let best = 0;
    kids.forEach((el, i) => { if (Math.abs(el.offsetLeft - b.offsetLeft - b.scrollLeft) < Math.abs(kids[best].offsetLeft - b.offsetLeft - b.scrollLeft)) best = i; });
    if (best !== on) setOn(best);
  };
  return (
    <div className="tk-kb-wrap">
      <div className="tk-kb-chips" role="tablist">
        {cols.map((c, i) => <button key={c.k} type="button" role="tab" aria-selected={on === i} className={c.tone || ''} onClick={() => go(i)}>{c.name}<b>{c.n}</b></button>)}
      </div>
      <div className={`tk-kb tk-kb-${cols.length}`} ref={box} onScroll={onScroll}>
        {cols.map((c) => (
          <section key={c.k} className={`tk-kb-col ${c.tone || ''}`}>
            <header><b>{c.name}</b><em>{c.n}</em></header>
            {c.xs.map(card)}
            {!c.xs.length && <p className="tk-kb-empty">{c.empty}</p>}
            {c.foot}
          </section>
        ))}
      </div>
    </div>
  );
}

/** «Сделано» in a column: today open, the older ones (30 days) behind one line. */
function DoneFoot({ older, card, label }: { older: RsTask[]; card: (x: RsTask) => ReactNode; label: string }) {
  const [all, setAll] = useState(false);
  if (!older.length) return null;
  return <>{all && older.map(card)}<button type="button" className="link-btn tk-kb-more" onClick={() => setAll(!all)}>{all ? '▾' : '▸'} {label}: {older.length}</button></>;
}

/** The tab «Задачи» in the room of one assistant. */
export function AgentTasks({ id, d, reload }: { id: string; d: TkData; reload: () => void }) {
  const all = tkAll(d.rashid);
  // Хадиджа has no tasks of her own: she watches the stuck ones of the whole team.
  const mine = id === 'khadija' ? all.filter((x) => tkStuck(x)) : all.filter((x) => x.to === id);
  const c = tkCounts(mine);
  const [col, setCol] = useState<TkCol>(() => (mine.some((y) => tkReady(y) || tkAsking(y)) ? 'wait' : c.work ? 'work' : c.wait ? 'wait' : 'done'));
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useTkView();
  const x = open ? mine.find((y) => y.id === open) : null;
  if (x) return <TaskOpen x={x} back={() => setOpen(null)} reload={reload} />;
  const list = byCol(mine, col);
  const she = SHE.has(id);
  return (
    <div className="tk-room">
      {id === 'khadija' ? (
        <>
          <div className="hq-sec"><span>Слежу: срок прошёл</span><i>{mine.length}</i></div>
          {!mine.length && <p className="tiny">Ничего не просрочено, альхамдулиллях. Через сутки после срока спрошу хозяина, что мешает; через 2 дня принесу тебе одну карточку.</p>}
          {mine.map((y) => <TaskCard key={y.id} x={y} showTo onOpen={() => setOpen(y.id)} reload={reload} />)}
        </>
      ) : !isTo(id) ? null : (
        <>
          {id === 'hakim' && <HakimTech xs={hkTech(mine)} all={all} open={setOpen} reload={reload} />}
          <div className="tk-view-row"><ViewToggle v={view} set={setView} /></div>
          {view === 'kb' ? (() => {
            const done = byCol(mine, 'done');
            const today = done.filter(tkDoneToday);
            const shown = today.length ? today : done.slice(0, 3);
            const kcard = (y: RsTask) => <TaskCard key={y.id} x={y} mini onOpen={() => setOpen(y.id)} reload={reload} />;
            return <Kanban start={col} card={kcard} cols={[
              { k: 'wait', name: 'Ждёт', tone: 'me', n: c.wait, xs: byCol(mine, 'wait'), empty: 'Новых задач нет' },
              { k: 'work', name: 'В работе', n: c.work, xs: byCol(mine, 'work'), empty: 'Ничего не в работе' },
              { k: 'check', name: 'Проверяю', n: c.check, xs: byCol(mine, 'check'), empty: 'Нечего проверять' },
              { k: 'done', name: 'Готово ✓', tone: 'ok', n: c.done, xs: shown, empty: 'За 30 дней закрытых нет', foot: <DoneFoot older={done.filter((y) => !shown.includes(y))} card={kcard} label="Раньше, за 30 дней" /> },
            ]} />;
          })() : <>
            <Seg c={c} on={col} set={setCol} />
            {!list.length && <p className="tiny">{col === 'wait' ? 'Новых задач нет.' : col === 'work' ? 'Сейчас ничего не в работе.' : col === 'check' ? 'Проверять нечего.' : 'За 30 дней закрытых задач нет.'}</p>}
            {list.map((y) => <TaskCard key={y.id} x={y} onOpen={() => setOpen(y.id)} reload={reload} />)}
          </>}

        </>
      )}
      <div className="hq-sec"><span>{she ? 'Сама сделала' : 'Сам сделал'}</span><i>за сутки</i></div>
      <SelfDone d={d} id={id} limit={6} />
    </div>
  );
}

// ===== the board in «Команда» =====

const BOARD_FACES: string[] = ['khadija', ...TK_AGENTS];

/** «Доска задач»: all tasks of the team, a face filter, Зависло / Ждёт / В работе / Сделано сегодня. */
export function TeamBoard({ d, reload, openRoom }: { d: TkData; reload: () => void; openRoom: (id: string) => void }) {
  const all = tkAll(d.rashid);
  const [who, setWho] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [add, setAdd] = useState(false);
  const [doneAll, setDoneAll] = useState(false);
  const [view, setView] = useTkView();
  const x = open ? all.find((y) => y.id === open) : null;
  if (x) return <TaskOpen x={x} back={() => setOpen(null)} reload={reload} />;
  const xs = who === 'khadija' ? all.filter((y) => tkStuck(y)) : who ? all.filter((y) => y.to === who) : all;
  const c = tkCounts(xs);
  const stuck = xs.filter((y) => tkStuck(y));
  const wait = byCol(xs, 'wait').filter((y) => !tkStuck(y));
  const work = byCol(xs, 'work').filter((y) => !tkStuck(y));
  const check = byCol(xs, 'check').filter((y) => !tkStuck(y));
  const today = byCol(xs, 'done').filter(tkDoneToday);
  const older = byCol(xs, 'done').filter((y) => !tkDoneToday(y));
  const card = (y: RsTask) => <TaskCard key={y.id} x={y} showTo onOpen={() => setOpen(y.id)} reload={reload} />;
  const mcard = (y: RsTask) => <TaskCard key={y.id} x={y} showTo mini onOpen={() => setOpen(y.id)} reload={reload} />;
  const ready = xs.filter(tkReady);
  if (!d.rashid) return <p className="tiny">Доска задач загружается… Если долго пусто, проверь интернет.</p>;
  return (
    <div className="tk-board">
      <div className="tk-faces" role="tablist" aria-label="Чьи задачи">
        <button type="button" aria-selected={!who} onClick={() => setWho(null)}><span className="tk-all">Все</span>Все</button>
        {BOARD_FACES.map((id) => {
          const n = id === 'khadija' ? tkCounts(all).stuck : agentTaskCount(d.rashid, id);
          return <button key={id} type="button" aria-selected={who === id} onClick={() => setWho(who === id ? null : id)}><TeamFace id={id} size={36} />{n > 0 && <i>{n}</i>}{(NAME[id] || id).replace('Марьям ', '')}</button>;
        })}
      </div>
      <div className="tk-view-row"><ViewToggle v={view} set={setView} /></div>
      {view === 'list' && <div className="tk-kp">
        <div className="bad"><b>{c.stuck}</b><small>Просрочено</small></div>
        <div className="me"><b>{c.wait}</b><small>Ждёт</small></div>
        <div><b>{c.work + c.check}</b><small>В работе</small></div>
        <div className="ok"><b>{c.today}</b><small>Сделано сегодня</small></div>
      </div>}
      {!who && <WeekScore xs={all} />}
      <AskTop xs={xs.filter(tkAsking)} reload={reload} open={setOpen} />
      <ReadyBlock xs={ready} reload={reload} open={setOpen} />
      <button type="button" className="hq-add" onClick={() => setAdd(!add)}>{add ? '▴ Свернуть' : '+ Задача'}</button>
      {add && <NewTask to={who && isTo(who) && who !== 'owner' ? who : null} onDone={() => { setAdd(false); reload(); }} />}
      {who && who !== 'khadija' && <button type="button" className="link-btn" onClick={() => openRoom(who)}>Открыть комнату: {NAME[who]} ›</button>}
      {view === 'kb' && xs.length > 0 && <Kanban card={mcard} start={stuck.length ? 'stuck' : wait.length ? 'wait' : work.length ? 'work' : 'done'} cols={[
        { k: 'stuck', name: 'Просрочено', tone: 'bad', n: stuck.length, xs: stuck, empty: 'Ничего не просрочено', foot: stuck.length ? <p className="tk-kb-empty">Хадиджа один раз продлит на 2 дня, потом снимет сама</p> : null },
        { k: 'wait', name: 'Ждёт', tone: 'me', n: wait.length, xs: wait, empty: 'Новых задач нет' },
        { k: 'work', name: 'В работе', n: work.length, xs: work, empty: 'Ничего не в работе' },
        { k: 'check', name: 'Проверяю', n: check.length, xs: check, empty: 'Нечего проверять' },
        { k: 'done', name: 'Готово ✓', tone: 'ok', n: today.length, xs: today, empty: 'Сегодня пока ничего', foot: <DoneFoot older={older} card={mcard} label="Раньше, за 30 дней" /> },
      ]} />}
      {view === 'list' && stuck.length > 0 && <><div className="hq-sec tk-bad"><span>Просрочено</span><i>Хадиджа продлит один раз, потом снимет</i></div>{stuck.map(card)}</>}
      {view === 'list' && wait.length > 0 && <><div className="hq-sec"><span>Ждёт</span><i>{wait.length}</i></div>{wait.map(card)}</>}
      {view === 'list' && work.length > 0 && <><div className="hq-sec"><span>В работе</span><i>{work.length}</i></div>{work.map(card)}</>}
      {view === 'list' && check.length > 0 && <><div className="hq-sec"><span>Проверяю</span><i>{check.length}</i></div>{check.map(card)}</>}
      {view === 'list' && today.length > 0 && <><div className="hq-sec"><span>Готово сегодня</span><i>{today.length}</i></div>{today.map(card)}</>}
      {view === 'list' && older.length > 0 && <button type="button" className="link-btn" onClick={() => setDoneAll(!doneAll)}>{doneAll ? '▾' : '▸'} Сделано раньше, за 30 дней: {older.length}</button>}
      {view === 'list' && doneAll && older.map(card)}
      {!xs.length && <p className="tiny">{who ? `У ${RS_GEN[who as RsTo] ?? NAME[who]} задач нет.` : 'Задач пока нет.'}</p>}
    </div>
  );
}

/** «+ Задача» from the board: to whom (faces), what, why. The one it is for answers right away, as after «Поставить». */
function NewTask({ to: first, onDone }: { to: RsTo | null; onDone: () => void }) {
  const [to, setTo] = useState<RsTo | null>(first);
  const [t, setT] = useState('');
  const [why, setWhy] = useState('');
  const [st, setSt] = useState<'' | 'busy' | 'sent'>('');
  const [ans, setAns] = useState<{ x: RsTask; ans?: string; steps?: RsTask['steps']; code?: boolean; accept?: boolean; err?: string } | null>(null);
  const put = async () => {
    if (!to || !t.trim() || st) return;
    setSt('busy');
    let added: RsTask[] = [];
    try { added = await rsTasksAdd([{ to, t: t.trim(), why: why.trim() }], 'board'); } catch { alert('Не сохранилось.'); setSt(''); return; }
    if (!added.length) { alert('Такая задача уже есть.'); setSt(''); return; }
    const x = added[0];
    if (!rsAnswerable(x)) { setAns({ x }); setSt('sent'); return; }
    const r = await rsTaskRun(x.id);
    setAns({ x, ans: r.ans, steps: r.steps, code: r.code, accept: r.accept, err: r.error === 'paused' ? r.text : r.error ? 'Сразу ответить не получилось: ответит по «Ответить сейчас».' : undefined });
    setSt('sent');
  };
  if (st === 'busy' && to) return <p className="tk-where ok"><TeamFace id={to} size={20} /> Ушло. {RS_TO[to]} проверяет и отвечает… до минуты</p>;
  if (st === 'sent' && ans) return (
    <div className="tk-new">
      <p className="tk-where ok">✓ Задача у {RS_GEN[ans.x.to]}.</p>
      {ans.ans && <TaskAnswer x={{ to: ans.x.to, ans: ans.ans, steps: ans.steps, ans_at: new Date().toISOString(), code: ans.code, st: ans.code || ans.accept ? 'took' : 'done', by: ans.accept ? 'ответил, ждёт твоего «Принять»' : '' }} />}
      {ans.err && <p className="tiny">{ans.err}</p>}
      <button type="button" className="ghost-btn" onClick={onDone}>Готово</button>
    </div>
  );
  return (
    <div className="tk-new">
      <small>Кому</small>
      <div className="tk-faces small">{TK_AGENTS.map((id) => <button key={id} type="button" aria-selected={to === id} onClick={() => setTo(id)}><TeamFace id={id} size={32} />{RS_TO[id]}</button>)}</div>
      <small>Что сделать</small>
      <textarea rows={2} maxLength={1500} value={t} onChange={(e) => setT(e.target.value)} placeholder="Например: проверь, как нас видит Bing по «время намаза Амстердам»" />
      <small>Зачем (необязательно)</small>
      <input maxLength={800} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Чтобы помощник понял, что важно" />
      <button type="button" className="pri-btn" disabled={!to || !t.trim()} onClick={() => void put()}>Поставить{to ? `: ${RS_TO[to]}` : ''}</button>
    </div>
  );
}

// ===== «Кто чем занят» =====

/** What one is doing right now, in a few words. */
function nowLine(d: TkData, id: string, mine: RsTask[]): string {
  const work = mine.filter((x) => x.st === 'took').sort((a, b) => (b.took || b.at).localeCompare(a.took || a.at))[0];
  const wait = mine.filter((x) => x.st === 'ok')[0];
  const stuck = mine.find((x) => tkStuck(x));
  if (stuck) return `Стоит: ${tkWhere(stuck).t.replace(/^[⏱✋✓]\s*/, '')}`;
  if (work) return `Сейчас: ${work.t.length > 70 ? `${work.t.slice(0, 70)}…` : work.t}`;
  if (wait) return `Ждёт: ${wait.t.length > 70 ? `${wait.t.slice(0, 70)}…` : wait.t}`;
  if (id === 'amin' && d.amin?.st.block) return 'Стоит: нужен тариф Zoho Mail Lite';
  const s = selfDone(d, id)[0];
  return s ? `Свободен${SHE.has(id) ? 'а' : ''} · ${s.t}` : `Свободен${SHE.has(id) ? 'а' : ''}`;
}

export function WhoBusy({ d, openRoom }: { d: TkData; openRoom: (id: string) => void }) {
  const all = tkAll(d.rashid);
  return (
    <div className="tk-who">
      {BOARD_FACES.map((id) => {
        const mine = id === 'khadija' ? all.filter((x) => tkStuck(x)) : all.filter((x) => x.to === id);
        const c = tkCounts(mine);
        const self = selfDone(d, id).filter((x) => !x.at || tkWhen(x.at).startsWith('сегодня')).length;
        return (
          <button key={id} type="button" onClick={() => openRoom(id)}>
            <TeamFace id={id} size={36} />
            <span>
              <b>{NAME[id]}</b>
              <small>{nowLine(d, id, id === 'khadija' ? [] : mine)}</small>
              <span className="tk-pills">
                {(id === 'khadija' ? mine.length : c.stuck) > 0 && <em className="bad">зависло {id === 'khadija' ? mine.length : c.stuck}</em>}
                {id !== 'khadija' && c.wait > 0 && <em className="me">ждёт {c.wait}</em>}
                {id !== 'khadija' && c.work > 0 && <em className="work">в работе {c.work}</em>}
                {(c.today + self) > 0 && <em className="ok">сделано {c.today + self}</em>}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
