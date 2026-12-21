import { EditLesson, GoodExample } from './AgentLearn';
import { useEffect, useRef, useState } from 'react';
import { accessToken } from '../auth';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { KatibaFace } from '../aiLook';
import { PostPic } from './Posts';
import type { PostCardPic } from '../posts';
import { AiWork } from './Prog';

// «Для владельца» → Катиба (05.12.2026): «Марьям Катиба», the owner's Марьям who leads the main circle «Living Muslim».
// Every morning at 07:30 Amsterdam she prepares 2–3 drafts (api/_katiba.js); here the owner presses «Опубликовать»,
// «Поправить» (by voice or chips; she rewrites both languages) or «Не надо», sees how the posts did, and sets her up.
// Data: supabase/katiba.sql. Nothing goes out without him unless he switches on «Если не ответил до 12:00 → сама».

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';

export type Kind = 'new' | 'svc' | 'life' | 'ayah' | 'day' | 'own';
interface Link { l: string; l_en?: string; u: string }
export interface Draft {
  id: number; day: string; at: string; kind: Kind; body: string; en: string; link: Link | null; card: PostCardPic | null;
  who: 'all' | 'brothers' | 'sisters'; push: boolean; pin: boolean; status: 'draft' | 'published' | 'skipped'; src: 'auto' | 'owner' | 'link'; topic: string;
  post: { at: string; views: number; opens: number; rx: number; pushed: boolean } | null;
}
interface PostStat { id: number; at: string; title: string; views: number; opens: number; rx: number; byk: string | null }
export interface Cfg { n?: number; times?: string[]; en?: boolean; push?: boolean; auto?: boolean; off?: boolean; topics?: Partial<Record<Kind, boolean>>; stop?: string | null; stop_ids?: number[] }
export interface KatibaData { cfg: Cfg; drafts: Draft[]; posts: PostStat[] }
/** Drafts, posts and settings (for «Штаб»). */
export const katibaLoad = () => call<KatibaData | null>('lm_katiba_list', { p_days: 3 });
export const katibaCfgSet = (c: Cfg) => call<Cfg>('lm_katiba_cfg_set', { p_cfg: c });
export const katibaDay = (d: Date) => dayOf(d);

export async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
/** «Пост по новости на заказ» (14.12.2026): Катиба writes one draft now (about a minute). src: khabar | task. */
export const katibaOrder = (ask: string, src: 'khabar' | 'task') => op<{ id?: number; at?: string; title?: string }>({ act: 'new', ask: ask.slice(0, 900), when: 'day', src });
export async function op<T>(body: Record<string, unknown>): Promise<T & { error?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'katiba', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

const KIND: Record<Kind, [string, string]> = {
  new: ['Новое', 'new'], svc: ['Сервис дня', 'svc'], life: ['Жизнь проекта', 'life'], ayah: ['Аят и хадис', 'ayah'], day: ['Особый день', 'day'], own: ['Твой пост', 'own'],
};
export const hm = (iso: string) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
export const dayOf = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
/** «2026-12-06» + «13:30» in Amsterdam → ISO (same as api/_katiba.js atAmsterdam). */
function atAms(day: string, t: string) {
  const [h, m] = t.split(':').map(Number);
  const guess = new Date(`${day}T${String(h).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00Z`);
  const [gh, gm] = hm(guess.toISOString()).split(':').map(Number);
  let off = gh * 60 + gm - (h * 60 + (m || 0));
  if (off > 720) off -= 1440; if (off < -720) off += 1440;
  return new Date(guess.getTime() - off * 60000).toISOString();
}
export const nf = (n: number) => n.toLocaleString('ru-RU');

/** Voice into a text field, as with Хаким. */
export function useMic(set: (f: (x: string) => string) => void) {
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
