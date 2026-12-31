// AdminBashir: the room itself, downloaded only when it is opened (14.12.2026, faster «Штаб»).
// The cards for «Решить» and the shared parts stay in ./AdminBashir.tsx.
import { hqLoad, hqPeek } from '../hqCache';
import { useEffect, useState } from 'react';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import { BS_OFF, BS_PLAT, BS_PLATS, BS_TOPIC, bashirCfgSet, bashirLoad, bashirOp, bsAboutNew, bsPostsWait, bsWaiting, type BashirState, type BsCfg, type BsPlat } from '../bashir';
import { PlatSign, nf, ago, FindCard } from './AdminBashir';
import { BashirReddit } from './AdminBashirReddit';
import { BashirPlaces } from './AdminBashirPlaces';

const TZ = 'Europe/Amsterdam';
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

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
  const [s, setS] = useState<BashirState | null>(() => hqPeek<BashirState>('bashir'));
  const [err, setErr] = useState('');
  const [view, setView] = useState<'finds' | 'reddit' | 'places' | 'ask' | 'res' | 'where' | 'voice'>('finds');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [all, setAll] = useState(false);
  const reload = (force = true) => { hqLoad('bashir', () => bashirLoad(7), force).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Баширу нужна своя таблица: запусти supabase/bashir.sql в Supabase.</p>;
  if (err && !s) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={() => reload()}>Ещё раз</button></p>;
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
        <button type="button" aria-pressed={view === 'reddit'} onClick={() => setView('reddit')}>Reddit{bsAboutNew(s).length + bsPostsWait(s) > 0 && <em>{bsAboutNew(s).length + bsPostsWait(s)}</em>}</button>
        <button type="button" aria-pressed={view === 'places'} onClick={() => setView('places')}>Площадки</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'res'} onClick={() => setView('res')}>Итоги</button>
        <button type="button" aria-pressed={view === 'where'} onClick={() => setView('where')}>Где искать</button>
        <button type="button" aria-pressed={view === 'voice'} onClick={() => setView('voice')}>Голос</button>
      </div>
      {s.st?.error === 'notoken' && (
        <div className="bs-warn"><b>Баширу нужен ключ Treg.</b> Открой treg.to → Dashboard → API keys, создай ключ и добавь его в Vercel (проект living-muslim → Settings → Environment Variables) как <code>TREG_TOKEN</code>. Или пришли ключ Claude, он добавит сам.</div>
      )}
      {view === 'reddit' && <BashirReddit s={s} reload={reload} busy={busy} run={run} msg={msg} />}
      {view === 'places' && <BashirPlaces s={s} reload={reload} />}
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
        {wait.map((x) => <FindCard key={x.id} x={x} s={s} reload={reload} />)}
        {done.length > 0 && <>
          <div className="hq-sec"><span>Отвеченные и пропущенные</span></div>
          {done.map((x) => <FindCard key={x.id} x={x} s={s} reload={reload} />)}
          {!all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать за неделю</button>}
        </>}
      </>}
    </div>
  );
}
