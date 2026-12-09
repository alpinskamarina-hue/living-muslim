// «Штаб» → Башир · маркетолог (06.12.2026, mockup /mnt/project-files/bashir approved).
// Hire (topics and places), the finds with a reply in Ильгиз's voice: «Скопировать и открыть пост», «Я ответил»,
// «Поправить» (words or voice; a general wish is remembered as a rule), «Пропустить». The room: results of the week,
// where to look (places, Telegram channels, hours) and the voice rules. Data: src/bashir.ts, server: api/_bashir.js.
// He never posts: the owner posts every reply himself from his own account.
import { useEffect, useRef, useState } from 'react';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import { AiWork } from './Prog';
import {
  BS_OFF, BS_PLAT, BS_PLATS, BS_TOPIC, bashirAct, bashirCfgSet, bashirEdit, bashirLoad, bashirOp, bsMode, bsText, bsWaiting,
  type BashirState, type BsCfg, type BsItem, type BsPlat,
} from '../bashir';

const TZ = 'Europe/Amsterdam';
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const ago = (iso: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `${Math.round(m / 60)} ч назад`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'вчера' : `${d} дн назад`;
};
const nf = (n: number) => Number(n || 0).toLocaleString('ru-RU');
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function PlatSign({ p }: { p: BsPlat }) {
  return <span className={`bs-pl p-${p}`} aria-hidden="true">{BS_PLAT[p]?.[2] ?? '•'}</span>;
}

function useMic(set: (f: (x: string) => string) => void) {
  const mic = useRef<Listening | null>(null);
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => () => mic.current?.abort(), []);
  const start = (before: string) => {
    if (rec) { mic.current?.stop(); return; }
    setErr(''); hush();
    if (!sttAvailable()) { setErr('Здесь запись голоса не работает. Нажми микрофон на клавиатуре телефона.'); return; }
    const l = listen('ru-RU', (t) => set(() => (before ? `${before} ${t}` : t)), (t0, e) => {
      mic.current = null; setRec(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') { setErr('Нет доступа к микрофону. Разреши его в настройках браузера.'); return; }
      if (t0) set(() => (before ? `${before} ${t0}` : t0).trim());
    });
    if (!l) { setErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  return { rec, err, start };
}

const FIX_CHIPS = ['Короче', 'Теплее', 'Проще словами', 'По-русски', 'По-английски', 'Без смайликов', 'Добавь дуа', 'Убери ссылку'];

function Fix({ x, onSaved }: { x: BsItem; onSaved: () => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ me: boolean; t: string; mem?: boolean }[]>([]);
  const mic = useMic(setQ);
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    setLines((l) => [...l, { me: true, t: text }]); setQ(''); setBusy(true);
    const r = await bashirOp<{ item?: unknown; say?: string; remembered?: string }>({ act: 'fix', id: x.id, ask: text });
    setBusy(false);
    if (r.item) {
      setLines((l) => [...l, { me: false, t: r.say || 'Готово.' }, ...(r.remembered ? [{ me: false, t: `Запомнил: «${r.remembered}». Это правило во вкладке «Голос», его можно убрать.`, mem: true }] : [])]);
      onSaved();
    } else setLines((l) => [...l, { me: false, t: r.error === 'model' ? 'Не получилось переписать, попробуй ещё раз.' : 'Не получилось: ответ уже отмечен или нет связи.' }]);
  };
  return (
    <div className="kt-fix">
      {lines.map((l, i) => <p key={i} className={`${l.me ? 'me' : 'her'}${l.mem ? ' bs-mem' : ''}`}>{!l.me && !l.mem && <TeamFace id="bashir" size={20} />}{l.mem ? `✓ ${l.t}` : l.t}</p>)}
      {busy && <AiWork steps={['Получил правку', 'Переписываю']} now={1} typical="обычно до 30 с" />}
      <div className="kt-chips">{FIX_CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}</div>
      <form className={`hk-input${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={600} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори…' : 'Напиши или скажи, что изменить…'} />
        {q.trim() ? <button type="submit" className="pri-btn" disabled={busy}>➤</button>
          : <button type="button" className={`hk-mic${mic.rec ? ' on' : ''}`} onClick={() => mic.start(q)} aria-label="Сказать голосом">{mic.rec ? <i /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </form>
      {mic.err && <p className="tiny hk-warn">{mic.err}</p>}
    </div>
  );
}

const MODES: [BsItem['mode'], string][] = [['none', 'Без ссылки'], ['end', 'Ссылка в конце'], ['profile', 'Только в профиле']];

/** One find as the owner checks it: in «Решить» and in the room. */
export function FindCard({ x, reload, full = false }: { x: BsItem; reload: () => void; full?: boolean }) {
  const [mode, setMode] = useState<BsItem['mode']>(() => bsMode(x));
  const [fix, setFix] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(full);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setMode(bsMode(x)); }, [x.id, x.mode, x.link_line, x.link_ok]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (a: 'done' | 'skip' | 'back') => {
    setBusy(true);
    try { const r = await bashirAct(x.id, a, mode); if (r?.r !== 'ok') alert('Не получилось. Обнови страницу.'); } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); setFix(false); reload();
  };
  const pickMode = async (m: BsItem['mode']) => { setMode(m); if (x.status === 'draft') bashirEdit(x.id, { mode: m }).catch(() => {}); };
  const copyOpen = async () => {
    const text = bsText(x, mode);
    // Start the copy while the page still has focus, then open the post in the same click.
    const cp = navigator.clipboard?.writeText(text);
    window.open(x.url, '_blank', 'noopener');
    try { if (!cp) throw new Error('noclip'); await cp; setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { prompt('Скопируй ответ:', text); }
  };
  const [t1] = BS_TOPIC[x.topic] ?? [''];
  const body = x.title ? `${x.title}${x.body ? `\n${x.body}` : ''}` : x.body;
  const st = [x.stats?.score != null && `▲ ${nf(x.stats.score)}`, x.stats?.likes != null && x.stats.likes > 0 && `♥ ${nf(x.stats.likes)}`, x.stats?.comments != null && `💬 ${nf(x.stats.comments)}`].filter(Boolean).join(' · ');
  return (
    <div className={`kt-dr bs-dr st-${x.status}`}>
      <div className="kt-hd bs-hd">
        <PlatSign p={x.plat} /><b className="bs-place">{x.place || BS_PLAT[x.plat]?.[0]}</b>
        {t1 && <span className="kh-tag bs-t">{t1}</span>}
        <span className="kt-tm">{ago(x.posted || x.created)}</span>
      </div>
      <button type="button" className={`bs-orig${open ? ' open' : ''}`} onClick={() => setOpen((v) => !v)}>
        {x.author && <small>{x.author}{st ? ` · ${st}` : ''}</small>}
        <span>{body}</span>
      </button>
      {x.why && <p className="bs-why">Почему: {x.why}</p>}
      {x.status === 'draft' && <>
        {!x.link_ok && <p className="bs-warn"><b>Правила площадки:</b> {x.rules || 'ссылки здесь удаляют.'} Башир советует ответ <b>без ссылки</b>.</p>}
        <div className="bs-modes" role="group" aria-label="Ссылка">
          {MODES.map(([m, t]) => <button key={m} type="button" aria-pressed={mode === m} disabled={m === 'end' && !x.link_line} onClick={() => pickMode(m)}>{t}</button>)}
        </div>
      </>}
      <div className="bs-rep">
        <div className="bs-rh"><span>Ответ · {x.lang === 'en' ? 'EN' : 'RU'}</span><small>голос Ильгиза · {words(bsText(x, mode))} слов</small></div>
        <p>{x.reply}</p>
        {mode === 'end' && x.link_line && <p className="bs-link">{x.link_line}</p>}
      </div>
      {x.status === 'draft' && mode === 'none' && x.link_line && <p className="tiny">Ответ без ссылки: польза сразу, а кто заглянет в твой профиль, увидит Living Muslim.</p>}
      {x.status === 'draft' && mode === 'profile' && <p className="tiny">Ссылку поставь в описание своего профиля на этой площадке, в ответе её не будет.</p>}
      {x.status === 'draft' && (
        <>
          <button type="button" className="pri-btn big-btn bs-btn" onClick={copyOpen}>{copied ? '✓ Скопировано, вставь в ответ' : 'Скопировать и открыть пост'}</button>
          {fix && <Fix x={x} onSaved={reload} />}
          <div className="kt-acts">
            <button type="button" className="p" disabled={busy} onClick={() => act('done')}>Я ответил ✓</button>
            <button type="button" disabled={busy} onClick={() => setFix((v) => !v)}>{fix ? 'Готово' : 'Поправить'}</button>
            <button type="button" disabled={busy} onClick={() => act('skip')}>Пропустить</button>
          </div>
        </>
      )}
      {x.status === 'done' && <div className="kt-done"><span>✓ Ответил {ago(x.done_at)}{x.mode === 'end' ? ` · со ссылкой · переходов ${nf(x.clicks)}` : ''}</span><button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Вернуть</button></div>}
      {x.status === 'skipped' && <div className="kt-done"><span>Пропущено</span><button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Вернуть</button></div>}
    </div>
  );
}

export interface BsCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Башир that waits for the owner, for «Решить». */
export function bashirCards(s: BashirState | null, reload: () => void): BsCard[] {
  return bsWaiting(s).map((x) => ({ key: `bs${x.id}`, tag: [BS_PLAT[x.plat]?.[0].split(' ')[0] ?? 'ответ', 'q'], rank: 5, node: <FindCard x={x} reload={reload} /> }));
}
/** What he did by himself, for «Сделали сами». */
export function bashirDone(s: BashirState | null): string[] {
  if (!s?.cfg?.hired || !s.week) return [];
  return s.st?.last && Date.parse(s.st.last) > Date.now() - 86400000 && s.st.read ? [`Башир просмотрел обсуждений: ${s.st.read}`] : [];
}

// ===== the room =====

const topicOn = (c: BsCfg, t: string) => (c.topics && t in c.topics ? c.topics[t] !== false : !BS_TOPIC[t][1]);
const platOn = (c: BsCfg, p: BsPlat) => (c.plats && p in c.plats ? c.plats[p] !== false : true);

function Where({ cfg, set, hire }: { cfg: BsCfg; set: (p: BsCfg) => Promise<void>; hire?: boolean }) {
  const [ch, setCh] = useState('');
  const tg = cfg.tg ?? [];
  const at = cfg.at?.length ? cfg.at : [9, 18];
  const addCh = () => { const v = ch.trim().replace(/^https?:\/\/t\.me\//, '').replace(/^@/, '').split(/[/?\s]/)[0]; if (v && !tg.includes(v)) void set({ tg: [...tg, v].slice(0, 8) }); setCh(''); };
  return (
    <div className="kh-src">
      <div className="hq-sec"><span>Темы</span><i>{Object.keys(BS_TOPIC).filter((t) => topicOn(cfg, t)).length} выбрано</i></div>
      <div className="kh-chips">{Object.entries(BS_TOPIC).map(([t, [n]]) => <button key={t} type="button" aria-pressed={topicOn(cfg, t)} onClick={() => set({ topics: { ...(cfg.topics || {}), [t]: !topicOn(cfg, t) } })}>{topicOn(cfg, t) ? '✓ ' : '+ '}{n}</button>)}</div>
      <div className="hq-sec"><span>Где искать</span></div>
      {BS_PLATS.map((p) => (
        <div key={p} className="kh-tog">
          <span className="bs-tl"><PlatSign p={p} /><span>{BS_PLAT[p][0]}<small>{p === 'telegram' && tg.length ? tg.map((x) => `@${x}`).join(', ') : BS_PLAT[p][1]}</small></span></span>
          <button type="button" className={`uo-sw${platOn(cfg, p) ? ' on' : ''}`} aria-pressed={platOn(cfg, p)} aria-label={BS_PLAT[p][0]} onClick={() => set({ plats: { ...(cfg.plats || {}), [p]: !platOn(cfg, p) } })}><i /></button>
        </div>
      ))}
      <div className="kh-tog bs-soon"><span className="bs-tl"><span className="bs-pl p-ig" aria-hidden="true">◎</span><span>Instagram, TikTok<small>по хэштегам, позже</small></span></span><span className="tiny">скоро</span></div>
      {!hire && <>
        <div className="hq-sec"><span>Каналы Telegram</span><i>{tg.length} из 8</i></div>
        <p className="tiny">Общего поиска по Telegram нет, поэтому Башир смотрит только эти открытые каналы.</p>
        {tg.map((x) => <div key={x} className="kh-off"><span>@{x}</span><button type="button" className="link-btn" onClick={() => set({ tg: tg.filter((y) => y !== x) })}>Убрать</button></div>)}
        <form className="bs-add" onSubmit={(e) => { e.preventDefault(); addCh(); }}>
          <input value={ch} onChange={(e) => setCh(e.target.value)} placeholder="@канал или ссылка t.me/…" maxLength={80} />
          <button type="submit" className="ghost-btn" disabled={!ch.trim()}>Добавить</button>
        </form>
        <div className="hq-rule"><b>Когда искать (по Амстердаму)</b><div className="hq-tri">{[7, 9, 13, 18, 21].map((h) => <button key={h} type="button" aria-pressed={at.includes(h)} onClick={() => { const n = at.includes(h) ? at.filter((x) => x !== h) : [...at, h].sort((a, b) => a - b); if (n.length) void set({ at: n }); }}>{h}:00</button>)}</div><small>Каждый поиск стоит около $0.02 в Treg.</small></div>
        <div className="hq-rule"><b>Находок за раз, не больше</b><div className="hq-tri">{[5, 10, 15].map((n) => <button key={n} type="button" aria-pressed={(cfg.max ?? 10) === n} onClick={() => set({ max: n })}>{n}</button>)}</div></div>
        <div className="hq-rule"><b>Пуш тебе о новых находках</b><div className="hq-tri"><button type="button" aria-pressed={cfg.push !== false} onClick={() => set({ push: true })}>Да (08:00–22:00)</button><button type="button" aria-pressed={cfg.push === false} onClick={() => set({ push: false })}>Только в «Решить»</button></div></div>
        <div className="hq-rule"><b>Башир работает</b><div className="hq-tri"><button type="button" aria-pressed={!cfg.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(cfg.off)} onClick={() => set({ off: true })}>Пауза</button></div></div>
      </>}
    </div>
  );
}

function Voice({ s, set }: { s: BashirState; set: (p: BsCfg) => Promise<void> }) {
  const [v, setV] = useState('');
  const voice = s.cfg.voice ?? [];
  return (
    <div className="kh-src">
      <p className="tiny">Башир пишет как ты: учится на твоих последних ответах ({nf(s.examples)}) и на этих правилах. Когда ты просишь «в X без смайликов», он сам предлагает запомнить.</p>
      <div className="bs-rule">Обращаться «брат / сестра» · коротко, до 80 слов · сначала польза, потом ссылка · без фетв и споров о мазхабах · ссылка отдельной фразой и честно: «я делаю приложение»</div>
      <div className="hq-sec"><span>Твои правила</span><i>{voice.length}</i></div>
      {!voice.length && <p className="hq-empty">Пока нет. Добавь или скажи в «Поправить».</p>}
      {voice.map((x) => <div key={x} className="kh-off"><span>{x}</span><button type="button" className="link-btn" onClick={() => set({ voice: voice.filter((y) => y !== x) })}>Убрать</button></div>)}
      <form className="bs-add" onSubmit={(e) => { e.preventDefault(); const t = v.trim(); if (t && !voice.includes(t)) void set({ voice: [...voice, t].slice(-20) }); setV(''); }}>
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Например: не начинай с «Ассаламу алейкум»" maxLength={160} />
        <button type="submit" className="ghost-btn" disabled={!v.trim()}>Добавить</button>
      </form>
    </div>
  );
}

function Results({ s }: { s: BashirState }) {
  const w = s.week;
  const by = BS_PLATS.map((p) => [p, w.by?.[p]?.done ?? 0, w.by?.[p]?.clicks ?? 0] as const).filter(([, d, c]) => d || c);
  const top = Math.max(1, ...by.map(([, d, c]) => Math.max(d, c)));
  const off = Object.entries(w.off || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="bs-res">
      <div className="hq-sec"><span>За 7 дней</span></div>
      <div className="kh-kv"><div><b>{nf(w.found)}</b>просмотрел</div><div><b>{nf(w.brought)}</b>предложил</div><div><b>{nf(w.done)}</b>ты ответил</div></div>
      <div className="kh-kv"><div><b>{nf(w.links)}</b>со ссылкой</div><div><b>{nf(w.clicks)}</b>переходов</div><div><b>{nf(w.app)}</b>открыли приложение</div></div>
      {by.length > 0 && <>
        <div className="hq-sec"><span>Где лучше всего</span><i>ответы · переходы</i></div>
        <div className="bs-bars">{by.map(([p, d, c]) => <div key={p}><PlatSign p={p} /><span>{BS_PLAT[p][0].split(' ')[0]}</span><i style={{ width: `${Math.max(6, (Math.max(d, c) / top) * 110)}px` }} /><b>{d} · {c}</b></div>)}</div>
      </>}
      {off.length > 0 && <>
        <div className="hq-sec"><span>Отсеял сам · {off.reduce((a, [, n]) => a + n, 0)}</span></div>
        {off.map(([k, n]) => <div key={k} className="kh-off"><span>{BS_OFF[k] ?? k}</span><b>{n}</b></div>)}
      </>}
      <div className="hq-sec"><span>Расходы</span></div>
      <div className="kh-off"><span>Поиск в Treg за неделю</span><b>${(s.st?.week?.usd ?? 0).toFixed(2)}</b></div>
      <p className="tiny">Ответы пишет Claude: это видно у Хазина в расходах («Башир (маркетолог)»).</p>
    </div>
  );
}

function Hire({ onDone }: { onDone: () => void }) {
  const [cfg, setCfg] = useState<BsCfg>({});
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire bs-hire">
        <h3>Башир</h3>
        <p>«Вестник благой вести». Ищет, где люди спрашивают про ислам, и готовит ответ твоим голосом. Решаешь ты.</p>
      </div>
      <Where cfg={cfg} hire set={async (p) => setCfg((c) => ({ ...c, ...p }))} />
      <div className="amn-can"><b className="no">✕ Чего не делает</b>не публикует сам и не заходит в твои аккаунты · не пишет в личку · не ставит ссылку, где её запрещают · не спорит о мазхабах, фетвах и политике</div>
      <button type="button" className="pri-btn big-btn bs-btn" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await bashirCfgSet({ ...cfg, hired: true }); await bashirOp({ act: 'run' }); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить bashir.sql в Supabase.' : 'Не получилось. Проверь интернет.'); }
        setBusy(false);
      }}>{busy ? 'Башир ищет…' : 'Нанять Башира'}</button>
      <p className="tiny">Ищет в 9:00 и 18:00, до 10 находок за раз. После найма сразу сделает первый поиск.</p>
    </div>
  );
}

export function AdminBashir({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<BashirState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'finds' | 'ask' | 'res' | 'where' | 'voice'>('finds');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [all, setAll] = useState(false);
  const reload = () => { bashirLoad(7).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Баширу нужна своя таблица: запусти supabase/bashir.sql в Supabase.</p>;
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={reload}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const set = async (p: BsCfg) => { try { await bashirCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const run = async () => {
    setBusy(true); setMsg('');
    const r = await bashirOp<{ r?: string }>({ act: 'run' });
    setBusy(false);
    const t = String(r.r || '');
    setMsg(r.error ? 'Не получилось. Попробуй через минуту.' : t === 'no treg token' ? 'Нужен ключ Treg, см. выше.' : /nothing|saved 0/.test(t) ? 'Поискал: нового пока нет.' : `Готово: ${t.replace('read', 'просмотрел').replace('saved', 'принёс')}.`);
    reload();
  };
  const wait = bsWaiting(s);
  const done = s.items.filter((x) => x.status !== 'draft').slice(0, all ? 60 : 6);
  const at = (s.cfg.at?.length ? s.cfg.at : [9, 18]).map((h) => `${h}:00`).join(' и ');
  return (
    <div className="kh-room bs-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'finds'} onClick={() => setView('finds')}>Находки</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'res'} onClick={() => setView('res')}>Итоги</button>
        <button type="button" aria-pressed={view === 'where'} onClick={() => setView('where')}>Где искать</button>
        <button type="button" aria-pressed={view === 'voice'} onClick={() => setView('voice')}>Голос</button>
      </div>
      {s.st?.error === 'notoken' && (
        <div className="bs-warn"><b>Баширу нужен ключ Treg.</b> Открой treg.to → Dashboard → API keys, создай ключ и добавь его в Vercel (проект living-muslim → Settings → Environment Variables) как <code>TREG_TOKEN</code>. Или пришли ключ Claude, он добавит сам.</div>
      )}
      {view === 'ask' && <AgentAsk agent="bashir" onRule={reload} />}
      {view === 'res' && <Results s={s} />}
      {view === 'where' && <Where cfg={s.cfg} set={set} />}
      {view === 'voice' && <><RashidInbox to="bashir" accept onAccept={reload} note="«Принять» добавит задачу в твои правила ниже, Башир будет так делать всегда." /><Voice s={s} set={set} /></>}
      {view === 'finds' && <>
        <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{s.st?.last ? `Искал ${ago(s.st.last)}${s.st.last ? ` (в ${hm(s.st.last)})` : ''}, просмотрел ${nf(s.st.read ?? 0)}.` : 'Ещё не искал.'} Ищет в {at}.{s.st?.error && s.st.error !== 'notoken' ? ` Ошибка: ${s.st.error}` : ''}</p>
        <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={run}>{busy ? 'Ищу…' : '↻ Искать сейчас'}</button></div>
        <p className="tiny">За неделю: найдено {s.week.found}, ты ответил {s.week.done}. После 3 пропусков одной темы без ответа Башир перестаёт её искать.</p>
        {(s.st?.stopped ?? []).length > 0 && (
          <div className="bs-stopped">
            <b>Не ищу сейчас:</b> {(s.st?.stopped ?? []).map((t) => BS_TOPIC[t]?.[0] ?? t).join(', ')}. За 2 недели ты пропустил их 3 раза и ни разу не ответил.
            <button type="button" className="link-btn" onClick={() => set({ keep: [...(s.cfg.keep ?? []), ...(s.st?.stopped ?? [])] })}>Искать всё равно</button>
          </div>
        )}
        {msg && <p className="tiny" role="status">{msg}</p>}
        <div className="hq-sec"><span>Ждут ответа · {wait.length}</span><i>на каждый около минуты</i></div>
        {!wait.length && <p className="hq-empty">Новых вопросов нет.</p>}
        {wait.map((x) => <FindCard key={x.id} x={x} reload={reload} />)}
        {done.length > 0 && <>
          <div className="hq-sec"><span>Отвеченные и пропущенные</span></div>
          {done.map((x) => <FindCard key={x.id} x={x} reload={reload} />)}
          {!all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать за неделю</button>}
        </>}
      </>}
    </div>
  );
}
