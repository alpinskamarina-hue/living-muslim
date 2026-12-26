// «💬 Комментарии» in Сафир (26.12.2026, mockup /mnt/project-files/safir-comments approved by Ильгиз): the comments of five
// networks in one list, the same for Ильгиз and Карина. A card → the answer Сафир prepared, edited right here → «Ответить».
// Nothing goes out without a button, unless «Простое сам» is chosen in «⚙ Правила». Server: api/_safir_comments.js.
import { useContext, useEffect, useState } from 'react';
import { SfMember, PLAT_ICON, errText, when } from './SafirPost';
import { SF_NET_NAME, cmCount, cmList, ownOp, safirCfgSet, sfConn, type CmState, type SafirState } from '../safir';
import { CM_CAN, CM_MAX, cmCanHide, cmCfg, cmLen, cmReady, type CmCfg, type CmMode, type CmNet, type CmRow } from '../safirComments.js';

const NETS: CmNet[] = ['ig', 'fb', 'yt', 'th', 'tg'];
type Tab = 'wait' | 'done' | 'hidden';
const TABS: [Tab, string][] = [['wait', 'Ждут ответа'], ['done', 'Отвечены'], ['hidden', 'Скрытые']];
const inTab = (x: CmRow, t: Tab) => (t === 'wait' ? x.status === 'wait' : t === 'done' ? x.status === 'done' || x.status === 'skip' : x.status === 'hidden' || x.status === 'deleted');

/** How many comments wait, for the button of the tab; nothing before the SQL. */
export function useCmCount(): [number, (n: number) => void] {
  const [n, setN] = useState(0);
  useEffect(() => { cmCount().then((x) => setN(x || 0)).catch(() => {}); }, []);
  return [n, setN];
}
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? 'сейчас' : m < 60 ? `${m} мин` : m < 1440 ? `${Math.floor(m / 60)} ч` : when(iso);
};
const nameOf = (x: CmRow) => x.author || 'Имя не показано';
const account = (s: SafirState, p: CmNet) => (p === 'ig' ? `@${s.conn.ig.name}` : p === 'th' ? `@${s.conn.th?.name || ''}` : p === 'fb' ? s.conn.fb?.name || 'Living Muslim' : p === 'yt' ? s.conn.yt.name || 'Living Muslim' : 'Living Muslim');

function Tag({ x, member }: { x: CmRow; member: boolean }) {
  if (x.status !== 'wait') return null;
  if (cmReady(x)) return <span className="sfc-tag ok">✦ ответ Сафира готов</span>;
  if (x.kind === 'faith') return <span className="sfc-tag w">{member ? 'вопрос о религии: Сафир не отвечает' : 'вопрос о религии: только ты'}</span>;
  if (x.kind === 'complaint') return <span className="sfc-tag w">жалоба или спор: реши сам{member ? 'а' : ''}</span>;
  if (x.kind === 'personal') return <span className="sfc-tag w">личное: ответь сам{member ? 'а' : ''}</span>;
  if (x.kind === 'spam') return <span className="sfc-tag">похоже на спам{cmCanHide(x) ? ': скрыть?' : ''}</span>;
  if (x.draft) return <span className="sfc-tag w">✦ есть черновик, проверь</span>;
  return null;
}
function Said({ x }: { x: CmRow }) {
  const who = x.by === 'net' || !x.by ? 'ответили в самой сети' : x.by === 'Карина' ? 'ответила Карина' : `ответил ${x.by}`;
  return <div className="sfc-said"><p>{x.answer}</p><small>✓ в {SF_NET_NAME[x.net]} · {who}{x.done_at ? `, ${when(x.done_at)}` : ''}</small></div>;
}
function Body({ x }: { x: CmRow }) {
  return <>
    <span className="h"><i className={`p-${x.net}`}>{PLAT_ICON[x.net]}</i><b>{nameOf(x)}</b><time dateTime={x.at}>{ago(x.at)}</time></span>
    <span className="t">{x.text}</span>
    {x.tr && <small>Перевод: {x.tr}</small>}
    <small>{x.parent ? 'ответ в обсуждении поста' : 'под постом'} «{x.title}»</small>
  </>;
}

function One({ x, s, close, changed }: { x: CmRow; s: SafirState; close: () => void; changed: (p: Partial<CmRow>) => void }) {
  const member = useContext(SfMember);
  const [text, setText] = useState(x.draft);
  const [mine, setMine] = useState(!x.draft);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState(x.err);
  const len = cmLen(text, x.net), over = len > CM_MAX[x.net];
  const act = async (a: string, more: Record<string, unknown> = {}) => {
    setBusy(a + String(more.how || '')); setSay('');
    const r = await ownOp<{ ok?: boolean; row?: CmRow }>({ act: a, k: x.k, ...more }).catch(() => ({ error: 'net' }) as { error: string; text?: string; row?: CmRow });
    setBusy('');
    if (r.error) { setSay(errText(r)); if (r.row) changed(r.row); }
    return r;
  };
  const reply = async () => { const r = await act('cm_send', { text }); if (!r.error) changed(r.row ?? { status: 'done', answer: text }); };
  const draft = async (how: string) => { const r = await act('cm_draft', { how, text }); if (!r.error && r.text) { setText(r.text); setMine(false); } else if (r.error === 'faith') changed({ kind: 'faith', draft: '', sure: false }); };
  const move = async (a: string, p: Partial<CmRow>, ask = '') => { if (ask && !window.confirm(ask)) return; const r = await act(a); if (!r.error) { changed(p); close(); } };
  const wait = x.status === 'wait', faith = x.kind === 'faith';
  return (
    <div className="sfo sfc">
      <div className="kt-hd"><button type="button" className="link-btn" onClick={close}>‹ {nameOf(x)}</button><button type="button" className="link-btn own-x" aria-label="Закрыть" onClick={close}>×</button></div>
      <div className="own-card row sfc-post">{x.img && <img src={x.img} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}<span><b>{x.title || 'Пост'}</b><small>{SF_NET_NAME[x.net]}{x.post_at ? ` · вышел ${when(x.post_at)}` : ''}</small></span>{x.url && <a href={x.url} target="_blank" rel="noopener noreferrer">открыть ›</a>}</div>
      <div className={`own-card sfc-c n-${x.net}`}><Body x={x} /></div>
      {wait && <>
        {faith && <p className="own-ok no">{member ? 'Вопрос о религии. Сафир на такие не отвечает: спроси Ильгиза, если не уверена.' : 'Вопрос о религии. Сафир на такие никогда не пишет, ответ только твой.'}</p>}
        <label className="sfc-lab" htmlFor="sfc-a">{x.draft && !mine ? '✦ Сафир предлагает (можно править прямо здесь)' : 'Твой ответ'}</label>
        <textarea id="sfc-a" className="own-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Напиши ответ" />
        {over && <p className="own-say">{len} из {CM_MAX[x.net]} знаков: сократи.</p>}
        {!faith && x.kind !== 'spam' && <div className="own-chips">
          {text.trim() ? ([['short', 'Короче'], ['warm', 'Теплее'], ['other', 'Другой вариант']] as const).map(([h, n]) => <button key={h} type="button" className="own-chip" disabled={!!busy} onClick={() => draft(h)}>{busy === `cm_draft${h}` ? 'Пишу…' : n}</button>)
            : <button type="button" className="own-chip" disabled={!!busy} onClick={() => draft('new')}>{busy ? 'Пишу…' : '✦ Пусть Сафир предложит'}</button>}
          {text.trim() && !mine && <button type="button" className="own-chip" onClick={() => { setText(''); setMine(true); }}>✎ Напишу сам{member ? 'а' : ''}</button>}
        </div>}
        <div className="own-foot"><button type="button" className="p" disabled={!!busy || !text.trim() || over} onClick={reply}>{busy === 'cm_send' ? 'Отправляю…' : `Ответить от ${account(s, x.net)}`}</button></div>
      </>}
      {x.status === 'done' && <Said x={x} />}
      {x.status === 'skip' && <p className="own-ok">Оставили без ответа{x.by ? ` (${x.by})` : ''}.</p>}
      {x.status === 'hidden' && <p className="own-ok no">Скрыт{x.by && x.by !== 'net' ? ` (${x.by})` : ' в самой сети'}: другие люди его не видят.</p>}
      {x.status === 'deleted' && <p className="own-ok no">Удалён{x.by ? ` (${x.by})` : ''}.</p>}
      {say && <p className="own-say" role="alert">{say}</p>}
      {x.status !== 'deleted' && <div className="own-foot">
        {wait && <button type="button" disabled={!!busy} onClick={() => move('cm_skip', { status: 'skip' })}>Без ответа</button>}
        {x.status === 'skip' && <button type="button" disabled={!!busy} onClick={() => move('cm_back', { status: 'wait' })}>Вернуть в список</button>}
        {cmCanHide(x) && (x.status === 'hidden' ? <button type="button" disabled={!!busy} onClick={() => move('cm_show', { status: x.answer ? 'done' : 'wait' })}>Показать снова</button> : <button type="button" disabled={!!busy} onClick={() => move('cm_hide', { status: 'hidden' })}>Скрыть</button>)}
        {CM_CAN[x.net].del && <button type="button" disabled={!!busy} onClick={() => move('cm_del', { status: 'deleted' }, `Удалить комментарий в ${SF_NET_NAME[x.net]} навсегда? Вернуть его будет нельзя.`)}>Удалить</button>}
      </div>}
      {wait && <p className="own-card">Ильгиз и Карина видят один список. Если один уже ответил, второй это видит, и дважды ответ не уйдёт.</p>}
    </div>
  );
}

const MODES: [CmMode, string, string][] = [
  ['draft', 'Сафир готовит, вы нажимаете', 'Каждый ответ уходит только после кнопки Ильгиза или Карины.'],
  ['auto', 'Простое сам, остальное вам', 'На благодарность, «аминь» и «где скачать» отвечает сам. Всё остальное ждёт вас.'],
  ['own', 'Только мы', 'Сафир ничего не пишет, просто собирает комментарии.'],
];
/** What a network still needs: words for the badge, or '' when it works. */
function netNeed(s: SafirState, st: CmState['st'], p: CmNet): string {
  if (p === 'tg') return st.tg?.ok ? '' : st.tg?.chat ? 'сделай бота админом группы' : 'создать группу один раз';
  const n = st.cm?.net?.[p];
  if (!sfConn(s, p)) return 'сеть не подключена';
  if (n?.need) return p === 'ig' ? 'новый ключ Meta' : p === 'fb' ? 'тот же новый ключ Meta' : 'одно нажатие «Подключить»';
  return '';
}
function Rules({ s, st, reload, load, close, toRoom }: { s: SafirState; st: CmState['st']; reload: () => void; load: () => void; close: () => void; toRoom: () => void }) {
  const member = useContext(SfMember);
  const [c, setC] = useState<CmCfg>(() => cmCfg(s.cfg.cm));
  const [say, setSay] = useState('');
  const [busy, setBusy] = useState(false);
  const set = async (p: Partial<CmCfg>) => { const was = c, next = { ...c, ...p }; setC(next); setSay(''); try { await safirCfgSet({ cm: next }); reload(); } catch { setC(was); setSay('Не сохранилось, проверь интернет.'); } };
  const sw = (k: 'spam' | 'sign' | 'now' | 'eve', label: string) => <div className="own-card row"><span id={`sfc-${k}`}>{label}</span><button type="button" className="own-sw" role="switch" aria-checked={c[k]} aria-labelledby={`sfc-${k}`} onClick={() => set({ [k]: !c[k] })}><i /></button></div>;
  const group = async () => { setBusy(true); setSay(''); const r = await ownOp({ act: 'cm_tg' }).catch(() => ({ error: 'net' })); setBusy(false); if (r.error) setSay(errText(r)); load(); };
  return (
    <div className="sfo sfc">
      <div className="kt-hd"><b>⚙ Правила ответов</b><button type="button" className="link-btn own-x" aria-label="Закрыть" onClick={close}>×</button></div>
      <p className="sfc-lab">Кто отвечает</p>
      <div className="own-list" role="radiogroup" aria-label="Кто отвечает">{MODES.map(([k, n, t]) => <button key={k} type="button" role="radio" aria-checked={c.mode === k} aria-pressed={c.mode === k} onClick={() => set({ mode: k })}><em>{c.mode === k ? '✓' : ''}</em><small><b>{n}</b>{t}</small></button>)}</div>
      <p className="sfc-lab">Никогда не отвечает сам</p>
      <div className="own-card sfc-never"><span>🕌 вопросы о религии и фетвы</span><span>😠 жалобы, споры, оскорбления</span><span>🔒 личное: здоровье, семья, деньги</span><span>❓ всё, в чём не уверен</span></div>
      <p className="sfc-lab">Спам и подпись</p>
      {sw('spam', 'Скрывать явный спам самому')}
      {sw('sign', 'Подпись «Сафир, ИИ-помощник», когда отвечает сам')}
      <p className="sfc-lab">Уведомления</p>
      {sw('now', 'Новый вопрос: пуш сразу (с 8 до 22)')}
      {sw('eve', 'Остальное: одним пушем вечером')}
      {say && <p className="own-say" role="alert">{say}</p>}
      <p className="sfc-lab">Что умеет каждая сеть</p>
      {(['ig', 'fb', 'th', 'yt', 'tg'] as CmNet[]).map((p) => {
        const need = netNeed(s, st, p), n = p === 'tg' ? undefined : st.cm?.net?.[p];
        const ok = !need && (p === 'tg' || Boolean(n?.at && !n.err && !n.maybe && !n.blind));
        return <div key={p} className="own-card sfc-net"><i className={`p-${p}`}>{PLAT_ICON[p]}</i><span><b>{SF_NET_NAME[p]}</b><small>{CM_CAN[p].text}{p === 'tg' && need ? ' Комментарии появятся, когда к каналу привязана группа, где наш бот админ.' : ''}</small>
          <span className={`sfc-tag${ok ? ' ok' : need ? ' w' : ''}`}>{ok ? '✓ работает' : need || (n?.err ? 'сеть ответила ошибкой' : n?.maybe ? 'проверим на первом комментарии' : n?.blind ? 'текст не приходит' : 'ещё не проверяли')}</span>
          {!need && n?.err && <small>{n.err}</small>}
          {Boolean(n?.blind) && <small>{SF_NET_NAME[p]} считает комментариев: {n?.blind}, но их текст не отдаёт. Скорее всего, приложение Meta ещё не опубликовано.</small>}
          {need && p !== 'tg' && !member && <button type="button" className="link-btn" onClick={toRoom}>Подключить в «Комнате» ›</button>}
          {p === 'tg' && need && !member && <>
            <small>1. В Telegram: канал → «Изменить» → «Обсуждение» → «Создать группу».<br />2. В группе: «Администраторы» → добавь @Living_muslim_bot с правом удалять сообщения. Если бот спросит про книги, нажми «Нет».<br />3. Вернись сюда и нажми «Проверить».</small>
            <button type="button" className="own-chip" disabled={busy} onClick={group}>{busy ? 'Проверяю…' : 'Проверить'}</button></>}
          {need && member && <small>Подключает Ильгиз.</small>}
        </span></div>;
      })}
      <p className="own-card">Личных сообщений и ответов на сторис здесь нет: это отдельный шаг и другие права.</p>
      <p className="own-ok">Новые комментарии проверяем раз в 5 минут</p>
    </div>
  );
}

export function SafirComments({ s, reload, onCount, toRoom }: { s: SafirState; reload: () => void; onCount: (n: number) => void; toRoom: () => void }) {
  const member = useContext(SfMember);
  const [d, setD] = useState<CmState | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('wait');
  const [net, setNet] = useState<CmNet | ''>('');
  const [open, setOpen] = useState('');
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const load = () => cmList().then((x) => { if (x) { setD(x); setErr(''); } }).catch((e) => setErr(String((e as Error).message) === 'nosql' ? 'nosql' : 'net'));
  useEffect(() => { void load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);
  const rows = d?.rows;
  useEffect(() => { if (rows) onCount(rows.filter((x) => x.status === 'wait' && x.kind !== 'spam').length); }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">{member ? 'Комментарии скоро появятся: Ильгиз ещё не включил их.' : 'Комментариям нужна своя таблица: запусти supabase/safir-comments.sql в Supabase.'}</p>;
  if (err && !d) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={load}>Ещё раз</button></p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const changed = (k: string) => (p: Partial<CmRow>) => setD((o) => o && { ...o, rows: o.rows.map((x) => (x.k === k ? { ...x, ...p } : x)) });
  if (rules) return <Rules s={s} st={d.st} reload={reload} load={load} close={() => setRules(false)} toRoom={toRoom} />;
  const cur = d.rows.find((x) => x.k === open);
  if (cur) return <One key={cur.k} x={cur} s={s} close={() => setOpen('')} changed={changed(cur.k)} />;
  const inT = d.rows.filter((x) => inTab(x, tab));
  const list = inT.filter((x) => !net || x.net === net);
  const ready = tab === 'wait' ? list.filter(cmReady) : [];
  const needs = NETS.filter((p) => netNeed(s, d.st, p));
  const sendAll = async () => {
    setSay('');
    let n = 0; const bad: string[] = [];
    for (const x of ready) { // one after another, exactly the texts shown on the cards
      setBusy(`${n + bad.length + 1} из ${ready.length}`);
      const r = await ownOp<{ row?: CmRow }>({ act: 'cm_send', k: x.k, text: x.draft }).catch(() => ({ error: 'net' }) as { error: string; row?: CmRow });
      if (r.error) bad.push(`${nameOf(x)}: ${errText(r)}`); else n++;
      if (r.row) changed(x.k)(r.row);
    }
    setBusy(''); setSay([n ? `Отправлено ответов: ${n}.` : '', ...bad].filter(Boolean).join(' '));
    void load();
  };
  const run = async () => { setBusy('run'); setSay(''); const r = await ownOp({ act: 'cm_run' }).catch(() => ({ error: 'net' })); setBusy(''); if (r.error) setSay(errText(r)); void load(); };
  return (
    <div className="sfo sfc">
      <div className="kt-hd"><b>💬 Комментарии</b><button type="button" className="link-btn own-x sfc-rules" onClick={() => setRules(true)}>⚙ Правила</button></div>
      <div className="kt-chips">{TABS.map(([k, n]) => { const c = d.rows.filter((x) => inTab(x, k)).length; return <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{n}{k === 'wait' && c ? ` ${c}` : ''}</button>; })}</div>
      <div className="kt-chips sfc-nets"><button type="button" aria-pressed={!net} onClick={() => setNet('')}>Все сети</button>{NETS.map((p) => { const c = inT.filter((x) => x.net === p).length; return <button key={p} type="button" aria-pressed={net === p} aria-label={`${SF_NET_NAME[p]}: ${c}`} onClick={() => setNet(net === p ? '' : p)}><i className={`p-${p}`}>{PLAT_ICON[p]}</i>{c || ''}</button>; })}</div>
      {needs.length > 0 && <button type="button" className="own-card row own-link" onClick={() => setRules(true)}><span>Комментарии ещё не приходят: {needs.map((p) => SF_NET_NAME[p]).join(', ')}</span><em>{member ? 'почему ›' : 'подключить ›'}</em></button>}
      {list.map((x) => (
        <button key={x.k} type="button" className={`own-card sfc-c n-${x.net}`} onClick={() => setOpen(x.k)}>
          <Body x={x} />
          <Tag x={x} member={member} />
          {cmReady(x) && <span className="sfc-draft">{x.draft}</span>}
          {x.status === 'done' && <Said x={x} />}
          {x.status === 'skip' && <small>без ответа{x.by ? ` · ${x.by}` : ''}</small>}
          {x.status === 'deleted' && <small>удалён{x.by ? ` · ${x.by}` : ''}</small>}
          {x.status === 'wait' && x.err && <small className="own-say">{x.err}</small>}
        </button>
      ))}
      {!list.length && <p className="hq-empty">{tab === 'wait' ? 'Все ответы даны. Новые комментарии появятся здесь сами.' : tab === 'done' ? 'Отвеченных пока нет.' : 'Скрытых нет.'}</p>}
      {say && <p className="own-ok" role="status">{say}</p>}
      {ready.length > 0 && <div className="own-foot"><button type="button" className="p" disabled={!!busy} onClick={sendAll}>{busy && busy !== 'run' ? `Отправляю ${busy}…` : `Отправить готовые ответы (${ready.length})`}</button></div>}
      <p className="tiny">{d.st.cm?.at ? `Проверено ${when(d.st.cm.at)}. ` : ''}<button type="button" className="link-btn" disabled={!!busy} onClick={run}>{busy === 'run' ? 'Проверяю…' : 'Проверить сейчас'}</button></p>
    </div>
  );
}
