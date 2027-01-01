// AdminKatiba: the room itself, downloaded only when it is opened (14.12.2026, faster «Штаб»).
// The cards for «Решить» and the shared parts stay in ./AdminKatiba.tsx.
import { useEffect, useState } from 'react';
import { KatibaFace } from '../aiLook';
import { BlogReview } from './AdminBlogReview';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import { HqJobsCircle } from './HqJobsCircle';
import { type KatibaData, dayOf, useMic, op, hm, type Kind, type Cfg, call, nf, DraftCard } from './AdminKatiba';

type Data = KatibaData;
const DEF_TIMES = ['09:00', '13:30', '19:30'];
const dayName = (day: string) => {
  const today = dayOf(new Date());
  const tomorrow = dayOf(new Date(Date.now() + 86400000));
  const yest = dayOf(new Date(Date.now() - 86400000));
  if (day === today) return 'Сегодня';
  if (day === tomorrow) return 'Завтра';
  if (day === yest) return 'Вчера';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
};

function NewPost({ onDone }: { onDone: () => void }) {
  const [q, setQ] = useState('');
  const [when, setWhen] = useState<'now' | 'day' | 'evening'>('evening');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const mic = useMic(setQ);
  const go = async () => {
    if (!q.trim() || busy) return;
    setBusy(true); setMsg('');
    const r = await op<{ id?: number; at?: string }>({ act: 'new', ask: q.trim(), when });
    setBusy(false);
    if (r.id) { setQ(''); setMsg(`Черновик готов на ${hm(r.at!)}. Он ниже, посмотри и нажми «Опубликовать».`); onDone(); }
    else setMsg('Не получилось написать, попробуй ещё раз.');
  };
  return (
    <div className="kt-new">
      <b>Написать пост</b>
      <p className="tiny">Скажи, о чём. Катиба напишет на русском и английском, с картинкой и кнопкой.</p>
      <form className={`hk-input kt-ask${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); go(); }}>
        <button type="button" className="hk-mic" aria-label={mic.rec ? 'Остановить запись' : 'Сказать голосом'} onClick={() => mic.start(q.trim())}>{mic.rec ? '■' : '🎤'}</button>
        <textarea value={q} rows={2} maxLength={600} readOnly={mic.rec} onChange={(e) => setQ(e.target.value)} placeholder="Например: в никахе теперь можно поделиться анкетой" />
        <button type="submit" className="hk-send" disabled={busy || !q.trim()} aria-label="Написать">➤</button>
      </form>
      <div className="kt-chips">
        {([['now', 'Сразу'], ['day', 'Днём'], ['evening', 'Вечером']] as const).map(([k, l]) => <button key={k} type="button" className={when === k ? 'on' : ''} onClick={() => setWhen(k)}>{l}</button>)}
      </div>
      {busy && <p className="tiny">Пишу…</p>}
      {(msg || mic.err) && <p className="tiny">{msg || mic.err}</p>}
    </div>
  );
}

const TOPICS: [Kind, string][] = [['new', 'Что нового (вчерашние выкладки)'], ['svc', 'Сервис дня'], ['life', 'Жизнь проекта (новички, страны)'], ['ayah', 'Аят или хадис дня'], ['day', 'Особые дни (Джума, Рамадан)']];

function Setup({ cfg, onSave }: { cfg: Cfg; onSave: (c: Cfg) => void }) {
  const n = cfg.n ?? 3;
  const times = cfg.times?.length === 3 ? cfg.times : DEF_TIMES;
  const topics = { new: true, svc: true, life: true, ayah: false, day: true, ...(cfg.topics || {}) };
  const Sw = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
    <button type="button" className={`uo-sw${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} onClick={() => set(!on)}><i /></button>
  );
  return (
    <div className="kt-set">
      <div className="kt-sw"><span>Черновики каждое утро (07:30)</span><Sw on={!cfg.off} set={(v) => onSave({ off: !v })} label="Черновики каждое утро" /></div>
      <div className="kt-sw"><span>Постов в день</span><span className="kt-seg">{[1, 2, 3].map((x) => <button key={x} type="button" className={n === x ? 'on' : ''} onClick={() => onSave({ n: x })}>{x}</button>)}</span></div>
      <div className="kt-sw"><span>Время (Амстердам)</span>
        <span className="kt-times">{times.map((t, i) => <input key={i} type="time" value={t} onChange={(e) => { if (!e.target.value) return; const x = [...times]; x[i] = e.target.value; onSave({ times: x }); }} />)}</span>
      </div>
      <div className="kt-sw"><span>Английская версия (люди видят свой язык)</span><Sw on={cfg.en !== false} set={(v) => onSave({ en: v })} label="Английская версия" /></div>
      <div className="kt-sw"><span>Пуш людям на главный пост (не чаще 1 в день)</span><Sw on={cfg.push !== false} set={(v) => onSave({ push: v })} label="Пуш на главный пост" /></div>
      <b className="kt-sub">О чём писать</b>
      {TOPICS.map(([k, l]) => <div key={k} className="kt-sw"><span>{l}</span><Sw on={topics[k] !== false} set={(v) => onSave({ topics: { ...topics, [k]: v } })} label={l} /></div>)}
      <b className="kt-sub">Если не ответил до 12:00</b>
      <div className="kt-sw"><span>{cfg.auto ? 'Катиба публикует сама в своё время' : 'Не публиковать, ждать тебя'}</span>
        <span className="kt-seg"><button type="button" className={!cfg.auto ? 'on' : ''} onClick={() => onSave({ auto: false })}>Не публиковать</button><button type="button" className={cfg.auto ? 'on' : ''} onClick={() => onSave({ auto: true })}>Сама</button></span>
      </div>
      <p className="tiny">Катиба никогда не пишет о ценах, поломках, данных людей и не даёт фетв.</p>
    </div>
  );
}

export function AdminKatiba() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'drafts' | 'blog' | 'stats' | 'set' | 'ask' | 'jobs'>(() => { try { const v = sessionStorage.getItem('lm.ktView'); sessionStorage.removeItem('lm.ktView'); if (v === 'blog' || v === 'jobs') return v; } catch { /* */ } return 'drafts'; });
  const [blogN, setBlogN] = useState(0);
  const [making, setMaking] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => call<Data | null>('lm_katiba_list', { p_days: 3 }).then((x) => { if (x) setD(x); else setErr('owner'); }, (e) => setErr(String(e.message)));
  useEffect(() => { load(); const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000); return () => clearInterval(t); }, []);
  if (err === 'nosql') return <div className="kt"><p className="adm-note">Чтобы Катиба заработала, нужно запустить в Supabase файл <b>supabase/katiba.sql</b>.</p></div>;
  if (err) return <div className="kt"><p className="adm-note">Не загрузилось ({err}). Обнови страницу.</p></div>;
  if (!d) return <div className="kt"><p className="tiny">Загружаю…</p></div>;
  const today = dayOf(new Date());
  const drafts = d.drafts.filter((x) => x.day >= today || x.status === 'draft');
  const old = d.drafts.filter((x) => x.day < today && x.status !== 'draft');
  const days = [...new Set(drafts.map((x) => x.day))].sort((a, b) => (a < b ? 1 : -1));
  const waiting = d.drafts.filter((x) => x.status === 'draft' && x.day === today).length;
  const out = d.drafts.filter((x) => x.status === 'published' && x.day === today).length;
  const saveCfg = async (c: Cfg) => { try { const cfg = await call<Cfg>('lm_katiba_cfg_set', { p_cfg: c }); setD({ ...d, cfg }); } catch { alert('Не сохранилось.'); } };
  const morning = async () => {
    setMaking(true); setMsg('');
    const r = await op<{ r?: string }>({ act: 'morning' });
    setMaking(false);
    setMsg(r.r?.startsWith('saved') ? 'Готово, черновики ниже.' : r.r === 'have' ? 'Черновики на сегодня уже есть.' : r.r === 'off' ? 'Утренние черновики выключены в настройках.' : r.error === 'nosecret' ? 'Это работает только на основном сайте.' : 'Не получилось, попробуй ещё раз.');
    load();
  };
  return (
    <div className="kt">
      <div className="kt-top">
        <KatibaFace size={44} />
        <div><b>Марьям Катиба</b><small>ведёт главный круг Living Muslim</small></div>
      </div>
      <RashidInbox to="katiba" note="Что Катибе нужно поменять в коде её работы, Claude берёт утром и присылает тестовую ссылку." />
      <div className="seg kt-tabs">
        <button type="button" aria-pressed={view === 'drafts'} onClick={() => setView('drafts')}>Черновики{waiting ? ` · ${waiting}` : ''}</button>
        <button type="button" aria-pressed={view === 'blog'} onClick={() => setView('blog')}>Статьи блога{blogN ? ` · ${blogN}` : ''}</button>
        <button type="button" aria-pressed={view === 'jobs'} onClick={() => setView('jobs')}>Работа по миру</button>
        <button type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>Как зашли</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'set'} onClick={() => setView('set')}>Настройки</button>
      </div>
      {view === 'ask' && <AgentAsk agent="katiba" />}
      <div hidden={view !== 'blog'}><BlogReview onCount={setBlogN} /></div>
      {view === 'blog' ? null : view === 'jobs' ? <HqJobsCircle /> : view === 'set' ? <Setup cfg={d.cfg || {}} onSave={saveCfg} /> : view === 'stats' ? (
        <div className="kt-stats">
          <p className="tiny">Посты главного круга за 30 дней. 👁 видели (пост был на экране), ↗ нажали кнопку, 🤲 реакции. Твой телефон и роботы не считаются.</p>
          {!d.posts.length && <p className="tiny">Постов пока нет.</p>}
          {d.posts.map((p) => (
            <div key={p.id} className="kt-st">
              <span>{p.byk === 'katiba' ? <KatibaFace size={18} /> : '☪'} <b>{p.title}</b><small>{new Date(p.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}, {hm(p.at)}</small></span>
              <em>👁 {nf(p.views)} · ↗ {nf(p.opens)} · 🤲 {nf(p.rx)}</em>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="kt-sum">
            {waiting ? <>Ждут тебя: <b>{waiting}</b>{out ? `, вышло сегодня: ${out}` : ''}. Нажми «Опубликовать» или «Поправить».</> : out ? <>Сегодня вышло: <b>{out}</b>. МашаАллах.</> : <>Черновиков на сегодня пока нет. Катиба готовит их в 07:30.</>}
          </div>
          {!d.drafts.some((x) => x.day === today && x.src === 'auto') && (
            <button type="button" className="ghost-btn kt-make" disabled={making} onClick={morning}>{making ? 'Пишу черновики… около минуты' : 'Собрать черновики на сегодня сейчас'}</button>
          )}
          {msg && <p className="tiny">{msg}</p>}
          <NewPost onDone={load} />
          {days.map((day) => (
            <div key={day} className="kt-day">
              <h4>{dayName(day)}</h4>
              {drafts.filter((x) => x.day === day).map((x) => <DraftCard key={x.id} d={x} reload={load} />)}
            </div>
          ))}
          {old.length > 0 && <details className="kt-old"><summary>Раньше ({old.length})</summary>{old.map((x) => <DraftCard key={x.id} d={x} reload={load} />)}</details>}
        </>
      )}
    </div>
  );
}
