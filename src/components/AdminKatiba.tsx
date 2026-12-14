import { EditLesson, GoodExample } from './AgentLearn';
import { useEffect, useRef, useState } from 'react';
import { accessToken } from '../auth';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { KatibaFace } from '../aiLook';
import { PostPic } from './Posts';
import type { PostCardPic } from '../posts';
import { BlogReview } from './AdminBlogReview';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import { AiWork } from './Prog';

// «Для владельца» → Катиба (05.12.2026): «Марьям Катиба», the owner's Марьям who leads the main circle «Living Muslim».
// Every morning at 07:30 Amsterdam she prepares 2–3 drafts (api/_katiba.js); here the owner presses «Опубликовать»,
// «Поправить» (by voice or chips; she rewrites both languages) or «Не надо», sees how the posts did, and sets her up.
// Data: supabase/katiba.sql. Nothing goes out without him unless he switches on «Если не ответил до 12:00 → сама».

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';

type Kind = 'new' | 'svc' | 'life' | 'ayah' | 'day' | 'own';
interface Link { l: string; l_en?: string; u: string }
export interface Draft {
  id: number; day: string; at: string; kind: Kind; body: string; en: string; link: Link | null; card: PostCardPic | null;
  who: 'all' | 'brothers' | 'sisters'; push: boolean; pin: boolean; status: 'draft' | 'published' | 'skipped'; src: 'auto' | 'owner'; topic: string;
  post: { at: string; views: number; opens: number; rx: number; pushed: boolean } | null;
}
interface PostStat { id: number; at: string; title: string; views: number; opens: number; rx: number; byk: string | null }
export interface Cfg { n?: number; times?: string[]; en?: boolean; push?: boolean; auto?: boolean; off?: boolean; topics?: Partial<Record<Kind, boolean>>; stop?: string | null; stop_ids?: number[] }
export interface KatibaData { cfg: Cfg; drafts: Draft[]; posts: PostStat[] }
type Data = KatibaData;
/** Drafts, posts and settings (for «Штаб»). */
export const katibaLoad = () => call<KatibaData | null>('lm_katiba_list', { p_days: 3 });
export const katibaCfgSet = (c: Cfg) => call<Cfg>('lm_katiba_cfg_set', { p_cfg: c });
export const katibaDay = (d: Date) => dayOf(d);

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
/** «Пост по новости на заказ» (14.12.2026): Катиба writes one draft now (about a minute). src: khabar | task. */
export const katibaOrder = (ask: string, src: 'khabar' | 'task') => op<{ id?: number; at?: string; title?: string }>({ act: 'new', ask: ask.slice(0, 900), when: 'day', src });
async function op<T>(body: Record<string, unknown>): Promise<T & { error?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'katiba', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

const KIND: Record<Kind, [string, string]> = {
  new: ['Новое', 'new'], svc: ['Сервис дня', 'svc'], life: ['Жизнь проекта', 'life'], ayah: ['Аят и хадис', 'ayah'], day: ['Особый день', 'day'], own: ['Твой пост', 'own'],
};
const DEF_TIMES = ['09:00', '13:30', '19:30'];
const hm = (iso: string) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const dayOf = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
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
/** «2026-12-06» + «13:30» in Amsterdam → ISO (same as api/_katiba.js atAmsterdam). */
function atAms(day: string, t: string) {
  const [h, m] = t.split(':').map(Number);
  const guess = new Date(`${day}T${String(h).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00Z`);
  const [gh, gm] = hm(guess.toISOString()).split(':').map(Number);
  let off = gh * 60 + gm - (h * 60 + (m || 0));
  if (off > 720) off -= 1440; if (off < -720) off += 1440;
  return new Date(guess.getTime() - off * 60000).toISOString();
}
const nf = (n: number) => n.toLocaleString('ru-RU');

/** Voice into a text field, as with Хаким. */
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
      if (e && !t0) { setErr('Не получилось распознать. Попробуй ещё раз или напиши.'); return; }
      if (t0) set(() => (before ? `${before} ${t0}` : t0).trim());
    });
    if (!l) { setErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  return { rec, err, start };
}

function Preview({ d, en }: { d: Draft; en: boolean }) {
  const text = en && d.en ? d.en : d.body;
  const i = text.indexOf('\n');
  return (
    <div className="kt-prev">
      {i > 0 ? <p><b>{text.slice(0, i)}</b>{'\n'}{text.slice(i + 1)}</p> : <p>{text}</p>}
      {d.card && <PostPic c={{ ...d.card, t: en && d.card.t_en ? d.card.t_en : d.card.t, s: en && d.card.s_en ? d.card.s_en : d.card.s }} />}
      {d.link && <span className="kt-btnprev">{(en && d.link.l_en) || d.link.l} › <small>{d.link.u}</small></span>}
    </div>
  );
}

const CHIPS = ['Короче', 'Теплее', 'Другая картинка', 'Другая кнопка', 'Добавь хадис'];

function Fix({ d, onSaved, onClose }: { d: Draft; onSaved: (d?: Draft) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ me: boolean; t: string }[]>([]);
  const [manual, setManual] = useState(false);
  const [ru, setRu] = useState(d.body);
  const [en, setEn] = useState(d.en);
  const mic = useMic(setQ);
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    setLines((x) => [...x, { me: true, t: text }]); setQ(''); setBusy(true);
    const r = await op<{ draft?: Draft; reply?: string }>({ act: 'rewrite', id: d.id, ask: text });
    setBusy(false);
    if (r.draft) { setLines((x) => [...x, { me: false, t: r.reply || 'Готово.' }]); onSaved(); }
    else setLines((x) => [...x, { me: false, t: r.error === 'model' ? 'Не получилось переписать, попробуй ещё раз.' : 'Не получилось: черновик уже вышел или нет связи.' }]);
  };
  const patch = async (p: Record<string, unknown>) => { try { await call('lm_katiba_edit', { p_id: d.id, p_patch: p }); onSaved(); } catch { alert('Не сохранилось. Проверь интернет.'); } };
  const time = hm(d.at);
  return (
    <div className="kt-fix">
      {lines.map((l, i) => <p key={i} className={l.me ? 'me' : 'her'}>{!l.me && <KatibaFace size={20} />}{l.t}</p>)}
      {busy && <AiWork steps={['Получила правку', 'Переписываю на двух языках']} now={1} typical="обычно до минуты" />}
      <div className="kt-chips">
        {CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}
      </div>
      <div className="kt-chips">
        {(['all', 'sisters', 'brothers'] as const).map((w) => (
          <button key={w} type="button" className={d.who === w ? 'on' : ''} onClick={() => patch({ who: w })}>{w === 'all' ? 'Всем' : w === 'sisters' ? 'Только сёстрам' : 'Только братьям'}</button>
        ))}
        <button type="button" className={d.pin ? 'on' : ''} onClick={() => patch({ pin: !d.pin })}>📌 Закрепить</button>
        <button type="button" className={d.push ? 'on' : ''} onClick={() => patch({ push: !d.push })}>🔔 Пуш</button>
        <label className="kt-time">🕒 <input type="time" value={time} onChange={(e) => e.target.value && patch({ at: atAms(d.day, e.target.value) })} /></label>
      </div>
      {manual ? (
        <div className="kt-manual">
          <small>Русский (первая строка — заголовок)</small>
          <textarea rows={4} value={ru} maxLength={2000} onChange={(e) => setRu(e.target.value)} />
          <small>English</small>
          <textarea rows={4} value={en} maxLength={2000} onChange={(e) => setEn(e.target.value)} />
          <div className="kt-row">
            <button type="button" className="ghost-btn" onClick={() => setManual(false)}>Отмена</button>
            <button type="button" className="pri-btn" disabled={ru.trim().length < 2} onClick={async () => { await patch({ body: ru.trim(), en: en.trim() }); setManual(false); }}>Сохранить</button>
          </div>
        </div>
      ) : <button type="button" className="link-btn kt-manbtn" onClick={() => setManual(true)}>✎ Изменить текст самому</button>}
      <form className={`hk-input kt-ask${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <button type="button" className="hk-mic" aria-label={mic.rec ? 'Остановить запись' : 'Сказать голосом'} onClick={() => mic.start(q.trim())}>{mic.rec ? '■' : '🎤'}</button>
        <textarea value={q} rows={1} maxLength={600} readOnly={mic.rec} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори… Нажми ■, когда закончишь' : 'Скажи, что поменять…'} />
        <button type="submit" className="hk-send" disabled={busy || !q.trim()} aria-label="Отправить">➤</button>
      </form>
      {mic.err && <p className="tiny">{mic.err}</p>}
      <button type="button" className="link-btn" onClick={onClose}>Свернуть</button>
    </div>
  );
}

export function DraftCard({ d, reload }: { d: Draft; reload: () => void }) {
  const [en, setEn] = useState(false);
  const [fix, setFix] = useState(false);
  const [busy, setBusy] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const act = async (a: 'publish' | 'now' | 'skip' | 'back' | 'unpublish') => {
    if (a === 'unpublish' && !confirm('Снять пост из главного круга? Он вернётся в черновики.')) return;
    setBusy(true);
    try {
      const r = await call<{ r: string; push?: boolean }>('lm_katiba_act', { p_id: d.id, p_act: a });
      if (r?.r !== 'ok') alert('Не получилось. Обнови страницу.');
      else if ((a === 'publish' || a === 'now') && d.push && !r.push) alert('Пост выйдет без пуша: пуш сегодня уже был.');
    } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); setFix(false); reload();
  };
  const future = Date.parse(d.at) > Date.now() + 60000;
  const [k, cls] = KIND[d.kind] ?? KIND.new;
  return (
    <div className={`kt-dr st-${d.status}`}>
      <div className="kt-hd">
        <span className={`kt-tag ${cls}`}>{k}</span>
        {/^по (новости|задаче)/.test(d.topic || '') && <span className="kt-tag kt-src">📰 {d.topic}</span>}
        {d.who !== 'all' && <span className="kt-tag who">{d.who === 'sisters' ? 'сёстрам' : 'братьям'}</span>}
        {d.pin && <span className="kt-flag">📌</span>}
        {d.push && <span className="kt-flag">🔔</span>}
        <span className="kt-tm">{d.status === 'published' && d.post ? `вышел ${hm(d.post.at)}` : hm(d.at)}</span>
      </div>
      {d.en && <div className="kt-lang"><button type="button" className={!en ? 'on' : ''} onClick={() => setEn(false)}>RU</button><button type="button" className={en ? 'on' : ''} onClick={() => setEn(true)}>EN</button></div>}
      <Preview d={d} en={en} />
      {d.status === 'draft' && (fix ? <Fix d={d} onSaved={() => { if (before == null) setBefore(d.body); reload(); }} onClose={() => setFix(false)} /> : (
        <div className="kt-acts">
          <button type="button" className="p" disabled={busy} onClick={() => act('publish')}>{future ? `Опубликовать в ${hm(d.at)}` : 'Опубликовать'}</button>
          <button type="button" disabled={busy} onClick={() => setFix(true)}>Поправить</button>
          <button type="button" disabled={busy} onClick={() => act('skip')}>Не надо</button>
        </div>
      ))}
      {d.status === 'draft' && fix && <div className="kt-acts"><button type="button" className="p" disabled={busy} onClick={() => act(future ? 'publish' : 'now')}>{future ? `Опубликовать в ${hm(d.at)}` : 'Опубликовать'}</button>{future && <button type="button" disabled={busy} onClick={() => act('now')}>Сейчас</button>}</div>}
      {before != null && before !== d.body && <EditLesson agent="katiba" before={before} after={d.body} onClose={() => setBefore(null)} />}
      {d.status === 'published' && (
        <div className="kt-done">
          <span>{d.post && Date.parse(d.post.at) > Date.now() ? `🕒 выйдет в ${hm(d.post.at)}` : `👁 ${nf(d.post?.views ?? 0)} · ↗ ${nf(d.post?.opens ?? 0)} · 🤲 ${nf(d.post?.rx ?? 0)}`}{(d.post?.views ?? 0) >= 60 && <GoodExample agent="katiba" text={d.body} stat={`${d.post?.views} просмотров, ${d.post?.opens ?? 0} открытий`} />}</span>
          <button type="button" className="link-btn" disabled={busy} onClick={() => act('unpublish')}>Снять</button>
        </div>
      )}
      {d.status === 'skipped' && <div className="kt-done"><span>Не надо</span><button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Вернуть</button></div>}
    </div>
  );
}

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
  const [view, setView] = useState<'drafts' | 'blog' | 'stats' | 'set' | 'ask'>(() => { try { const v = sessionStorage.getItem('lm.ktView'); sessionStorage.removeItem('lm.ktView'); if (v === 'blog') return 'blog'; } catch { /* */ } return 'drafts'; });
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
        <button type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>Как зашли</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'set'} onClick={() => setView('set')}>Настройки</button>
      </div>
      {view === 'ask' && <AgentAsk agent="katiba" />}
      <div hidden={view !== 'blog'}><BlogReview onCount={setBlogN} /></div>
      {view === 'blog' ? null : view === 'set' ? <Setup cfg={d.cfg || {}} onSave={saveCfg} /> : view === 'stats' ? (
        <div className="kt-stats">
          <p className="tiny">Посты главного круга за 30 дней. 👁 видели, ↗ нажали кнопку, 🤲 реакции. Твой телефон не считается.</p>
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
