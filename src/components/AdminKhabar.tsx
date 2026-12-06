// «Штаб» → Хабар (06.12.2026, mockup /mnt/project-files/news-khabar approved): Living Muslim News.
// Hire, the news he brought (RU/EN, «что это значит для тебя», sources, dua) with «Опубликовать» / «Поправить» / «Убрать»,
// «Умма за день», what he left out by himself, sources and settings. Data: src/khabar.ts, server: api/_khabar.js.
import { useEffect, useRef, useState } from 'react';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { TeamFace } from './TeamFace';
import { KhabarEditor } from './KhabarEditor';
import { NewsHead, RichText, cleanLook, lookLabel } from '../newsLook';
import {
  KH_COUNTRIES_ON, KH_COUNTRY, KH_GROUP, KH_OFF, KH_SOURCES, KH_TAG, KH_UTOPIC, khHeld, khSrcOn, khTitle, khText, khWaiting, khabarAct, khabarCfgSet, khabarLoad, khabarOp, khabarPhoto,
  type KhCfg, type KhFeed, type KhItem, type KhUTopic, type KhUseCfg, type KhUseful, type KhabarState,
} from '../khabar';

const TZ = 'Europe/Amsterdam';
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `в ${hm(iso)}`;
  return new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' }) + `, ${hm(iso)}`;
};
const nf = (n: number) => Number(n || 0).toLocaleString('ru-RU');
const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };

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

const FIX_CHIPS = ['Крупнее заголовок', 'Больше воздуха', 'Разбей на абзацы', 'Списком', 'Короче', 'Проще словами', 'Убери «что это значит»', 'Добавь дуа за них', 'Без кнопки'];

function Fix({ x, onSaved }: { x: KhItem; onSaved: () => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ me: boolean; t: string }[]>([]);
  const mic = useMic(setQ);
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    setLines((l) => [...l, { me: true, t: text }]); setQ(''); setBusy(true);
    const r = await khabarOp<{ item?: unknown; reply?: string }>({ act: 'rewrite', id: x.id, ask: text });
    setBusy(false);
    if (r.item) { setLines((l) => [...l, { me: false, t: r.reply || 'Готово.' }]); onSaved(); }
    else setLines((l) => [...l, { me: false, t: r.error === 'model' ? 'Не получилось переписать, попробуй ещё раз.' : 'Не получилось: новость уже вышла или нет связи.' }]);
  };
  return (
    <div className="kt-fix">
      {lines.map((l, i) => <p key={i} className={l.me ? 'me' : 'her'}>{!l.me && <TeamFace id="khabar" size={20} />}{l.t}</p>)}
      {busy && <p className="her">Переписываю на двух языках…</p>}
      <div className="kt-chips">{FIX_CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}</div>
      <form className={`hk-input${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={600} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори…' : 'Что поправить? Например: убери про визу'} />
        {q.trim() ? <button type="submit" className="pri-btn" disabled={busy}>➤</button>
          : <button type="button" className={`hk-mic${mic.rec ? ' on' : ''}`} onClick={() => mic.start(q)} aria-label="Сказать голосом">{mic.rec ? <i /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </form>
      {mic.err && <p className="tiny hk-warn">{mic.err}</p>}
    </div>
  );
}

/** One news item (or «Умма за день») as the owner checks it: in «Решить» and in the room. */
export function NewsCard({ x, reload }: { x: KhItem; reload: () => void }) {
  const [en, setEn] = useState(false);
  const [fix, setFix] = useState(false);
  const [mode, setMode] = useState<'ask' | 'self'>('ask');
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const digest = x.kind === 'digest';
  const look = cleanLook(x.look);
  useEffect(() => {
    let on = true;
    if (x.has_photo && look.cover === 'photo') khabarPhoto(x.id).then((p) => { if (on && p) setPhoto(`data:${p.mime};base64,${p.b64}`); }).catch(() => {});
    else setPhoto(null);
    return () => { on = false; };
  }, [x.id, x.has_photo, look.cover]);
  const act = async (a: 'publish' | 'skip' | 'back' | 'unpublish') => {
    if (a === 'unpublish' && !confirm('Снять новость из главного круга? Она вернётся на проверку.')) return;
    setBusy(true);
    try {
      const r = await khabarAct(x.id, a);
      if (r?.r !== 'ok') alert('Не получилось. Обнови страницу.');
      else if (a === 'publish' && digest && !r.push) alert('Сводка выйдет без пуша: пуш новостей сегодня уже был или пуши выключены.');
    } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); setFix(false); reload();
  };
  const text = en && x.en ? x.en : x.body;
  const mean = en ? x.mean_en : x.mean;
  const [tagRu, , cls] = KH_TAG[x.tag] ?? KH_TAG.ummah;
  const nsrc = x.srcs.length;
  const future = digest && x.at && Date.parse(x.at) > Date.now() + 60000;
  return (
    <div className={`kt-dr kh-dr st-${x.status}`}>
      <div className="kt-hd">
        <span className={`kh-tag ${digest ? 'dg' : cls}`}>{digest ? 'Умма за день' : tagRu}</span>
        {x.u && <span className="kh-tag use">С пользой{x.u.country ? ` · ${KH_COUNTRY[x.u.country]?.[0] ?? x.u.country}` : ''}</span>}
        {x.status === 'held' && <span className="kh-tag hold">отложил</span>}
        <span className="kt-tm">{digest && x.at ? `выйдет в ${hm(x.at)}` : ago(x.created)}</span>
      </div>
      {x.status === 'held' && x.why && <p className="kh-why">Хабар отложил: {x.why}</p>}
      {x.en && <div className="kt-lang"><button type="button" className={!en ? 'on' : ''} onClick={() => setEn(false)}>RU</button><button type="button" className={en ? 'on' : ''} onClick={() => setEn(true)}>EN</button></div>}
      {!(fix && mode === 'self' && !digest) && <div className="kt-prev kh-prev">
        {digest ? <p><b>{khTitle(text)}</b>{'\n'}{khText(text)}</p> : <>
          <NewsHead look={look} tagCls={cls} small={lookLabel(look, en ? KH_TAG[x.tag]?.[1] ?? '' : tagRu, en)} title={khTitle(text)} photo={photo} />
          <RichText text={khText(text)} space={look.space} cls="kh-txt" />
        </>}
        {x.u && <UsefulBox u={x.u} en={en} />}
        {mean && <p className="kh-mean"><b>{en ? 'What it means for you:' : 'Что это значит для тебя:'}</b> {mean}</p>}
        {x.dua?.ar && !digest && <div className="kh-dua"><span lang="ar" dir="rtl">{x.dua.ar}</span><small>{en ? x.dua.en : x.dua.ru}</small></div>}
        {x.link && !/sadaqa/i.test(x.link.u) && <span className="kt-btnprev">{(en && x.link.l_en) || x.link.l} › <small>{x.link.u}</small></span>}
      </div>}
      {!digest && !(fix && mode === 'self') && (
        <div className="kh-srcs">
          {x.srcs.map((s, i) => <a key={i} href={s.u} target="_blank" rel="noopener noreferrer" title={host(s.u)}>{s.n} ↗</a>)}
          {nsrc >= 2 || x.official ? <span className="ok">✓ {x.official && nsrc < 2 ? 'официальный источник' : `${nsrc} источника`}</span> : <span className="one">1 источник: проверь по ссылке</span>}
        </div>
      )}
      {(x.status === 'draft' || x.status === 'held') && (
        <>
          {fix && !digest && (
            <div className="ke-mode">
              <button type="button" aria-pressed={mode === 'ask'} onClick={() => setMode('ask')}>Попросить Хабара</button>
              <button type="button" aria-pressed={mode === 'self'} onClick={() => setMode('self')}>Сам</button>
            </div>
          )}
          {fix && (mode === 'ask' || digest) && <Fix x={x} onSaved={reload} />}
          {fix && mode === 'self' && !digest && <KhabarEditor x={x} onSaved={reload} onClose={() => setFix(false)} />}
          <div className="kt-acts">
            <button type="button" className="p" disabled={busy} onClick={() => act('publish')}>{digest ? (future ? `Утвердить (выйдет в ${hm(x.at!)})` : 'Утвердить') : 'Опубликовать'}</button>
            <button type="button" disabled={busy} onClick={() => setFix((v) => !v)}>{fix ? 'Готово' : 'Поправить'}</button>
            <button type="button" disabled={busy} onClick={() => act('skip')}>Убрать</button>
          </div>
        </>
      )}
      {x.status === 'published' && (
        <div className="kt-done">
          <span>{x.at && Date.parse(x.at) > Date.now() ? `🕒 выйдет в ${hm(x.at)}` : `👁 ${nf(x.post?.views ?? 0)} · 🤲 ${nf(x.post?.dua ?? 0)} · ↗ ${nf(x.post?.opens ?? 0)}`}</span>
          <button type="button" className="link-btn" disabled={busy} onClick={() => act('unpublish')}>Снять</button>
        </div>
      )}
      {x.status === 'skipped' && <div className="kt-done"><span>Убрана</span><button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Вернуть</button></div>}
    </div>
  );
}

/** «Что делать» of a useful news item (the same look in the news circle: Posts.tsx). */
function UsefulBox({ u, en }: { u: KhUseful; en: boolean }) {
  const todo = en && u.todo_en?.length ? u.todo_en : u.todo;
  return (
    <div className="kh-use">
      <b>{en ? u.fact_en || u.fact : u.fact}</b>
      {todo.length > 0 && <><small>{en ? 'What to do' : 'Что делать'}</small><ol>{todo.map((t, i) => <li key={i}>{t}</li>)}</ol></>}
    </div>
  );
}

export interface KhCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Хабар that waits for the owner, for «Решить». */
export function khabarCards(s: KhabarState | null, reload: () => void): KhCard[] {
  return khWaiting(s).map((x) => ({
    key: `kh${x.id}`, tag: x.kind === 'digest' ? ['сводка', 'post'] : ['новость', 'post'], rank: x.kind === 'digest' ? 2 : x.tag === 'help' ? 3 : 4,
    node: <NewsCard x={x} reload={reload} />,
  }));
}
/** What he did by himself in the last day, for «Сделали сами». */
export function khabarDone(s: KhabarState | null): string[] {
  if (!s?.cfg?.hired || !s.day) return [];
  const off = Object.values(s.day.off || {}).reduce((a, b) => a + b, 0);
  return s.day.read ? [`Хабар прочитал новостей: ${s.day.read}${off ? `, отсеял ${off}` : ''}`] : [];
}

// ===== the room =====

function Hire({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire kh-hire">
        <TeamFace id="khabar" size={86} status="sleep" />
        <h3>Хабар</h3>
        <p>«Весть». Каждые 4 часа читает новостные ленты, отбирает то, что важно умме, и пишет коротко на RU и EN со ссылкой на источник. В главный круг новость уходит <b>только после твоего «Опубликовать»</b>.</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Что он делает</b>читает 12 лент (Al Jazeera, Anadolu, Arab News, 5Pillars, Islamnews, Ансар…) · объединяет одну новость из разных источников · пишет своими словами на двух языках · «что это значит для тебя» · дуа за людей в беде · вечером сводка «Умма за день»</div>
      <div className="amn-can"><b className="no">✕ Чего не делает</b>не публикует сам · не пишет мнений и политики · не берёт споры между течениями и фетвы · не копирует чужой текст и фото</div>
      <button type="button" className="pri-btn big-btn kh-btn" disabled={busy} onClick={async () => { setBusy(true); try { await khabarCfgSet({ hired: true }); await khabarOp({ act: 'run' }); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить khabar.sql в Supabase.' : 'Не получилось. Проверь интернет.'); } setBusy(false); }}>{busy ? 'Хабар читает ленты…' : 'Нанять Хабара'}</button>
      <p className="tiny">После найма он сразу прочитает ленты, первые новости появятся здесь и в «Решить» через минуту.</p>
    </div>
  );
}

function Sources({ s, reload }: { s: KhabarState; reload: () => void }) {
  const [feeds, setFeeds] = useState<KhFeed[] | null>(null);
  const [busy, setBusy] = useState(false);
  const cfg = s.cfg || {};
  const toggle = async (k: string, on: boolean) => { try { await khabarCfgSet({ src: { ...(cfg.src || {}), [k]: on } }); reload(); } catch { alert('Не сохранилось.'); } };
  const check = async () => { setBusy(true); const r = await khabarOp<{ feeds?: KhFeed[] }>({ act: 'check' }); setBusy(false); if (r.feeds) setFeeds(r.feeds); else alert('Не получилось проверить. Попробуй ещё раз.'); };
  const groups = ['en', 'ru', 'off', 'more'];
  return (
    <div className="kh-src">
      {groups.map((g) => (
        <div key={g}>
          <div className="hq-sec"><span>{KH_GROUP[g]}</span></div>
          {KH_SOURCES.filter((x) => x.g === g).map((x) => {
            const on = khSrcOn(cfg, x.k, x.g);
            const f = feeds?.find((y) => y.k === x.k);
            const err = s.st?.errors?.[x.k];
            return (
              <div key={x.k} className="kh-tog">
                <span>{x.n}<small>{f ? (f.items ? `✓ отвечает, новостей: ${f.items}` : `✕ ${f.error || 'не отвечает'}`) : on && err ? `в прошлый раз: ${err}` : ''}</small></span>
                <button type="button" className={`uo-sw${on ? ' on' : ''}`} aria-pressed={on} aria-label={x.n} onClick={() => toggle(x.k, !on)}><i /></button>
              </div>
            );
          })}
        </div>
      ))}
      <button type="button" className="ghost-btn" disabled={busy} onClick={check}>{busy ? 'Проверяю ленты…' : 'Проверить источники'}</button>
    </div>
  );
}

function Useful({ cfg, reload }: { cfg: KhCfg; reload: () => void }) {
  const u = cfg.useful || {};
  const set = async (p: KhUseCfg) => { try { await khabarCfgSet({ useful: { ...u, ...p } }); reload(); } catch { alert('Не сохранилось.'); } };
  const per = u.per ?? 2;
  const tOn = (t: KhUTopic) => (u.on && t in u.on ? u.on[t] !== false : !KH_UTOPIC[t][3]);
  const cs = u.countries?.length ? u.countries : KH_COUNTRIES_ON;
  const flip = (c: string) => { const next = cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]; if (next.length) set({ countries: next }); };
  return (
    <div className="kh-src">
      <p className="tiny">Кроме новостей уммы Хабар ищет практичные: то, с чем читатель может что-то сделать. У таких новостей есть блок «Что делать» и кнопка в нужный сервис. Даты только от официального источника или из двух СМИ.</p>
      <div className="hq-sec"><span>Темы</span></div>
      {(Object.keys(KH_UTOPIC) as KhUTopic[]).map((t) => {
        const on = tOn(t);
        return (
          <div key={t} className="kh-tog">
            <span>{KH_UTOPIC[t][0]}<small>{KH_UTOPIC[t][2]}</small></span>
            <button type="button" className={`uo-sw${on ? ' on' : ''}`} aria-pressed={on} aria-label={KH_UTOPIC[t][0]} onClick={() => set({ on: { ...(u.on || {}), [t]: !on } })}><i /></button>
          </div>
        );
      })}
      <div className="hq-sec"><span>Страны читателей</span><i>в первую очередь</i></div>
      <div className="kh-chips">
        {Object.entries(KH_COUNTRY).map(([c, [ru]]) => <button key={c} type="button" aria-pressed={cs.includes(c)} onClick={() => flip(c)}>{ru}</button>)}
      </div>
      <div className="hq-rule"><b>Сколько полезных в день, не больше</b><div className="hq-tri">{[0, 1, 2, 3].map((n) => <button key={n} type="button" aria-pressed={per === n} onClick={() => set({ per: n })}>{n ? n : 'Не надо'}</button>)}</div><small>Сверх обычных новостей. Каждая тоже ждёт твоего «Опубликовать».</small></div>
    </div>
  );
}

function Settings({ cfg, reload }: { cfg: KhCfg; reload: () => void }) {
  const set = async (p: KhCfg) => { try { await khabarCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const every = cfg.every ?? 4;
  const max = cfg.max ?? 6;
  return (
    <div className="hq-rules">
      <div className="hq-rule"><b>Как часто читать ленты</b><div className="hq-tri">{[2, 4, 6, 12].map((h) => <button key={h} type="button" aria-pressed={every === h} onClick={() => set({ every: h })}>{h} ч</button>)}</div><small>Ночью (23:00–06:00 по Амстердаму) не читает.</small></div>
      <div className="hq-rule"><b>Сколько новостей за раз, не больше</b><div className="hq-tri">{[3, 6, 10].map((n) => <button key={n} type="button" aria-pressed={max === n} onClick={() => set({ max: n })}>{n}</button>)}</div></div>
      <div className="hq-rule"><b>«Умма за день» в 19:30</b><div className="hq-tri"><button type="button" aria-pressed={cfg.digest !== false} onClick={() => set({ digest: true })}>Собирать</button><button type="button" aria-pressed={cfg.digest === false} onClick={() => set({ digest: false })}>Не надо</button></div><small>В 18:30 собирает сводку из вышедших за день новостей. Без твоего «Утвердить» не уходит.</small></div>
      <div className="hq-rule"><b>Пуши тебе о новых новостях</b><div className="hq-tri"><button type="button" aria-pressed={cfg.push !== false} onClick={() => set({ push: true })}>Да (08:00–22:00)</button><button type="button" aria-pressed={cfg.push === false} onClick={() => set({ push: false })}>Только в «Решить»</button></div><small>Людям пуш приходит только на «Умму за день», один раз в день.</small></div>
      <div className="hq-rule"><b>Хабар работает</b><div className="hq-tri"><button type="button" aria-pressed={!cfg.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(cfg.off)} onClick={() => set({ off: true })}>Пауза</button></div></div>
    </div>
  );
}

export function AdminKhabar({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<KhabarState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'news' | 'src' | 'use' | 'cfg'>('news');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [all, setAll] = useState(false);
  const reload = () => { khabarLoad(7).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Хабару нужна своя таблица: запусти supabase/khabar.sql в Supabase.</p>;
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={reload}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const run = async (act: 'run' | 'digest') => {
    setBusy(act); setMsg('');
    const r = await khabarOp<{ r?: string }>({ act });
    setBusy('');
    const t = String(r.r || '');
    setMsg(r.error ? 'Не получилось. Попробуй через минуту.'
      : act === 'digest' ? (t === 'few' ? 'Сегодня ещё нет вышедших новостей для сводки.' : t === 'have' ? 'Сводка на сегодня уже есть, она выше.' : 'Сводка готова, она выше.')
        : /saved 0|nothing/.test(t) ? 'Прочитал ленты: нового для уммы пока нет.' : `Готово: ${t.replace('read', 'прочитал').replace('saved', 'принёс')}.`);
    reload();
  };
  const wait = khWaiting(s);
  const held = khHeld(s);
  const done = s.items.filter((x) => x.status === 'published' || x.status === 'skipped').slice(0, all ? 60 : 6);
  const off = Object.entries(s.day?.off || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="kh-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'news'} onClick={() => setView('news')}>Новости</button>
        <button type="button" aria-pressed={view === 'src'} onClick={() => setView('src')}>Источники</button>
        <button type="button" aria-pressed={view === 'use'} onClick={() => setView('use')}>Полезные темы</button>
        <button type="button" aria-pressed={view === 'cfg'} onClick={() => setView('cfg')}>Настройки</button>
      </div>
      {view === 'src' && <Sources s={s} reload={reload} />}
      {view === 'use' && <Useful cfg={s.cfg} reload={reload} />}
      {view === 'cfg' && <Settings cfg={s.cfg} reload={reload} />}
      {view === 'news' && <>
        <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{s.st?.last ? `Читал ленты ${ago(s.st.last)}.` : 'Ещё не читал ленты.'}{s.st?.error ? ` Ошибка: ${s.st.error}` : ''}</p>
        <div className="kh-kv">
          <div><b>{nf(s.day?.read ?? 0)}</b>прочитал за сутки</div><div><b>{nf(s.day?.brought ?? 0)}</b>принёс тебе</div><div><b>{nf(s.day?.published ?? 0)}</b>в круге</div>
        </div>
        <div className="kh-kv">
          <div><b>{nf(s.week?.views ?? 0)}</b>прочитали за неделю</div><div><b>{nf(s.week?.dua ?? 0)}</b>сделали дуа</div><div><b>{nf(s.week?.opens ?? 0)}</b>нажали кнопку</div>
        </div>
        <div className="kh-run">
          <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('run')}>{busy === 'run' ? 'Читаю ленты…' : '↻ Искать сейчас'}</button>
          <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('digest')}>{busy === 'digest' ? 'Собираю…' : 'Собрать «Умму за день»'}</button>
        </div>
        {msg && <p className="tiny" role="status">{msg}</p>}
        <div className="hq-sec"><span>Ждут тебя · {wait.length}</span></div>
        {!wait.length && <p className="hq-empty">Новых новостей на проверку нет.</p>}
        {wait.map((x) => <NewsCard key={x.id} x={x} reload={reload} />)}
        {held.length > 0 && <>
          <div className="hq-sec"><span>Отложил сам · {held.length}</span><i>спорные темы</i></div>
          {held.map((x) => <NewsCard key={x.id} x={x} reload={reload} />)}
        </>}
        {off.length > 0 && <>
          <div className="hq-sec"><span>Отсеял сам за сутки · {off.reduce((a, [, n]) => a + n, 0)}</span></div>
          {off.map(([k, n]) => <div key={k} className="kh-off"><span>{KH_OFF[k] ?? k}</span><b>{n}</b></div>)}
        </>}
        {done.length > 0 && <>
          <div className="hq-sec"><span>Вышли и убранные</span></div>
          {done.map((x) => <NewsCard key={x.id} x={x} reload={reload} />)}
          {!all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать за неделю</button>}
        </>}
      </>}
    </div>
  );
}
