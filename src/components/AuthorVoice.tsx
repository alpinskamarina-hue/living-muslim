import { useEffect, useRef, useState } from 'react';
import { accessToken } from '../auth';
import { TeamFace } from './TeamFace';

// The owner's own voice in blog articles (17.12.2026, mockup /mnt/project-files/author-voice approved by Ильгиз).
//   WeekQuestions — Рашид → «Вопросы»: the questions of the week, pick, add your own, «Отдать авторам».
//   VoiceDesk     — Катиба → «Статьи блога» → «Голос автора»: what waits for his words, one by one or all in a row.
//   VoiceRec      — one question or article: record 1–2 minutes (or type) → his tidied words → «Так оставить».
// Server: api/_voice.js (op 'blog', act vq_* / voice*), data: supabase/author-voice.sql. A new article (dated from
// VOICE_FROM) does not go to «Утвердить» without his words (Ильгиз 17.12: «Ждёт мой голос»).

export const VOICE_FROM = '2026-12-18';
export interface Vq {
  id: string; q: string; q_en: string; tag: string; src: string[]; gap: boolean; why: string; hints: string[]; n: number;
  st: 'new' | 'pick' | 'sent' | 'skip'; week: string | null; sent_at: string | null; slug: string; slug_en: string;
  audio: boolean; mime: string; secs: number; raw: string; ru: string; en: string; quotes_ru: string[]; quotes_en: string[];
  vst: '' | 'draft' | 'ok'; vat: string | null; at: string;
}
interface ArtLite { lang: 'ru' | 'en'; slug: string; title: string; date: string | null; pub: string | null; draft: boolean; pair: string; status: string }

async function op<T>(body: Record<string, unknown>): Promise<T & { error?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'blog', ...body }) });
  return r.json().catch(() => ({ error: r.status === 413 ? 'big' : 'net' }));
}
let cache: Promise<Vq[] | null> | null = null;
/** All questions and voices (null: author-voice.sql is not run yet). One load per screen; reset after a change. */
export const loadVq = (fresh = false) => {
  if (fresh || !cache) cache = op<{ list?: Vq[] }>({ act: 'vq_list' }).then((r) => (r.error === 'nosql' ? null : r.list || []), () => []);
  return cache;
};
export const voiceFor = (list: Vq[] | null, a: { lang: string; slug: string }) =>
  (list || []).find((v) => (a.lang === 'en' ? v.slug_en === a.slug : v.slug === a.slug) || v.id === `a-${a.slug}`) || null;
// every article file carries `draft: true` until «Утвердить», so the date alone decides (fix 20.12)
export const needsVoice = (a: { draft?: boolean; date: string | null; pub?: string | null }) => String(a.date || a.pub || '').slice(0, 10) >= VOICE_FROM;

const SRC: Record<string, [string, string]> = { paa: ['Google «Люди спрашивают»', 'g1'], gsc: ['Search Console', 'g4'], bing: ['Bing', 'g1'], geo: ['ИИ-поиск нас не называет', 'g2'], own: ['твой вопрос', 'g3'] };
const GENERIC_HINTS = ['Был ли у тебя такой случай? Как ты поступил?', 'Что братья и сёстры чаще всего делают не так?', 'Что бы ты посоветовал брату или сестре, кто только начинает?'];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const MAX_SEC = 180;

function pickMime() {
  const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return opts.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m)) || '';
}
const toB64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(b); });

/** His words with the quotes marked. */
function Words({ text, quotes }: { text: string; quotes: string[] }) {
  return (
    <div className="av-words">
      {text.split(/\n\s*\n/).filter(Boolean).map((p, i) => {
        const q = quotes.find((x) => p.includes(x));
        if (!q) return <p key={i}>{p}</p>;
        const [a, ...b] = p.split(q);
        return <p key={i}>{a}<mark>{q}</mark>{b.join(q)}</p>;
      })}
    </div>
  );
}

function Player({ id }: { id: string }) {
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  if (src) return <audio className="av-audio" controls autoPlay src={src} />;
  return <button type="button" className="link-btn" disabled={busy} onClick={async () => {
    setBusy(true);
    const r = await op<{ b64?: string; mime?: string }>({ act: 'voice_audio', id });
    setBusy(false);
    if (r.b64) setSrc(URL.createObjectURL(new Blob([Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0))], { type: r.mime || 'audio/webm' })));
  }}>{busy ? 'Загружаю…' : '▶ Послушать запись'}</button>;
}

/** One question or article: record (or type) → his tidied words → «Так оставить». */
export function VoiceRec({ id, q, hints, slug, lang, v, onSaved, next }: { id: string; q: string; hints?: string[]; slug?: string; lang?: string; v: Vq | null; onSaved: (v: Vq) => void; next?: () => void }) {
  const [mode, setMode] = useState<'idle' | 'rec' | 'send' | 'type' | 'edit'>('idle');
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);
  const started = useRef(0);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const send = async (body: Record<string, unknown>) => {
    setMode('send'); setErr('');
    const r = await op<{ v?: Vq; raw?: string }>({ act: 'voice', id, q, slug, lang, ...body });
    if (r.v) { setMode('idle'); onSaved(r.v); return; }
    setMode('idle');
    setErr(r.error === 'stt_off' ? 'Расшифровка голоса пока не включена (Vercel AI Gateway). Напиши текстом, а я скажу Хакиму.'
      : r.error === 'short' ? 'Слишком коротко. Скажи хотя бы пару предложений.'
        : r.error === 'unusable' ? 'Не расслышала мысль. Попробуй ещё раз, чуть ближе к микрофону.'
          : r.error === 'big' ? 'Запись слишком длинная. До 3 минут.'
            : r.error === 'nosql' ? 'Сначала нужно запустить в Supabase файл supabase/author-voice.sql.' : 'Не получилось. Проверь интернет и попробуй ещё раз.');
  };
  const start = async () => {
    setErr('');
    const mime = pickMime();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErr('Здесь запись не работает. Нажми «Написать текстом».'); return; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { setErr('Нет доступа к микрофону. Разреши его в настройках браузера.'); return; }
    const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
    chunks.current = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    r.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      if (timer.current) clearInterval(timer.current);
      const secs = Math.round((Date.now() - started.current) / 1000);
      const blob = new Blob(chunks.current, { type: r.mimeType || mime || 'audio/webm' });
      if (secs < 4 || blob.size < 2000) { setMode('idle'); setErr('Слишком коротко. Нажми и скажи 1–2 минуты.'); return; }
      await send({ audio: await toB64(blob), mime: blob.type, secs });
    };
    rec.current = r; started.current = Date.now(); setSec(0); setMode('rec');
    r.start(1000);
    timer.current = window.setInterval(() => {
      const s = Math.round((Date.now() - started.current) / 1000);
      setSec(s);
      if (s >= MAX_SEC) r.stop();
    }, 500);
  };
  const stop = () => rec.current?.state === 'recording' && rec.current.stop();

  const hs = hints && hints.length ? hints : GENERIC_HINTS;
  if (v && (v.vst === 'draft' || v.vst === 'ok') && mode !== 'rec' && mode !== 'send' && mode !== 'type') {
    return (
      <div className={`av-rec av-${v.vst}`}>
        {v.vst === 'ok' ? <p className="av-okline">✓ Твои слова в статье{v.secs ? ` · запись ${mmss(v.secs)}` : ''}</p> : <p className="av-h">Так встанет в статью:</p>}
        {mode === 'edit' ? (
          <>
            <textarea className="av-ta" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="av-row">
              <button type="button" className="ghost-btn" onClick={() => setMode('idle')}>Отмена</button>
              <button type="button" className="pri-btn" disabled={text.trim().length < 20} onClick={async () => {
                setMode('send');
                const r = await op<{ v?: Vq }>({ act: 'voice_edit', id, ru: text.trim() });
                setMode('idle');
                if (r.v) onSaved(r.v); else setErr('Не сохранилось. Попробуй ещё раз.');
              }}>Сохранить</button>
            </div>
          </>
        ) : <Words text={v.ru} quotes={v.quotes_ru} />}
        {mode !== 'edit' && v.quotes_ru.length > 0 && <p className="tiny">Выделенные фразы на сайте будут жирными. Английская версия сделана сама, с пометкой «перевод с русского».</p>}
        {v.en && mode !== 'edit' && <details className="av-en"><summary>EN-версия</summary><Words text={v.en} quotes={v.quotes_en} /></details>}
        {v.audio && mode !== 'edit' && <Player id={id} />}
        {err && <p className="tiny av-err">{err}</p>}
        {mode !== 'edit' && (
          <div className="av-row">
            <button type="button" className="ghost-btn" onClick={start}>Перезаписать</button>
            <button type="button" className="ghost-btn" onClick={() => { setText(v.ru); setMode('edit'); }}>Поправить текст</button>
            {v.vst === 'draft' && <button type="button" className="pri-btn" onClick={async () => { const r = await op<{ v?: Vq }>({ act: 'voice_ok', id }); if (r.v) { onSaved(r.v); next?.(); } else setErr('Не сохранилось.'); }}>Так оставить</button>}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="av-rec">
      <p className="av-h">О чём можно сказать:</p>
      <ol className="av-hints">{hs.map((h) => <li key={h}>{h}</li>)}</ol>
      {mode === 'type' ? (
        <>
          <textarea className="av-ta" rows={6} value={text} placeholder="Напиши своими словами, как другу…" onChange={(e) => setText(e.target.value)} />
          <div className="av-row">
            <button type="button" className="ghost-btn" onClick={() => setMode('idle')}>Голосом</button>
            <button type="button" className="pri-btn" disabled={text.trim().length < 20} onClick={() => send({ text: text.trim() })}>Готово</button>
          </div>
        </>
      ) : (
        <>
          <button type="button" className={`av-mic${mode === 'rec' ? ' on' : ''}`} disabled={mode === 'send'} onClick={mode === 'rec' ? stop : start} aria-label={mode === 'rec' ? 'Остановить запись' : 'Начать запись'}>
            {mode === 'rec' ? <span className="av-stop" /> : <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}
          </button>
          <p className="av-cap">{mode === 'rec' ? `Идёт запись · ${mmss(sec)} · нажми, когда закончишь` : mode === 'send' ? 'Расшифровываю и привожу в порядок… около 20 секунд' : 'Нажми и говори'}</p>
          {mode === 'idle' && <p className="tiny av-c">1–2 минуты, как другу. Ошибки и «эээ» уберём сами, слова останутся твои.</p>}
          {mode === 'idle' && <button type="button" className="link-btn av-c" onClick={() => setMode('type')}>Написать текстом</button>}
        </>
      )}
      {err && <p className="tiny av-err">{err}</p>}
    </div>
  );
}

/** Катиба → «Статьи блога» → «Голос автора»: questions sent to the authors and new articles without his words. */
export function VoiceDesk({ arts }: { arts: ArtLite[] }) {
  const [list, setList] = useState<Vq[] | null | undefined>(undefined);
  const [open, setOpen] = useState<string | null>(null);
  const [row, setRow] = useState(false);
  useEffect(() => { loadVq(true).then(setList); }, []);
  if (list === undefined) return null;
  if (list === null) return <p className="adm-note">Чтобы записывать голос для статей, нужно запустить в Supabase файл <b>supabase/author-voice.sql</b>.</p>;
  // RU first; an EN article with a RU pair goes with it
  const isPairEn = (a: ArtLite) => a.lang === 'en' && arts.some((x) => x.lang === 'ru' && (x.slug === a.pair || x.pair === a.slug));
  // waiting articles first, then the ones already on the site without his words (they get the block on the next build)
  const artItems = arts.filter((a) => (a.status === 'pending' || a.status === 'fix' || a.status === 'approved') && needsVoice(a) && !isPairEn(a)).filter((a) => voiceFor(list, a)?.vst !== 'ok')
    .sort((a, b) => Number(a.status === 'approved') - Number(b.status === 'approved'))
    .map((a) => ({ id: voiceFor(list, a)?.id || `a-${a.slug}`, q: voiceFor(list, a)?.q || a.title, hints: voiceFor(list, a)?.hints || [], slug: a.slug, lang: a.lang, kind: a.status === 'approved' ? 'Статья уже утверждена, но без твоих слов: добавь, и блок появится в ней' : 'Статья готова, не хватает только твоих слов' }));
  const qItems = list.filter((v) => v.st === 'sent' && v.vst !== 'ok' && !artItems.some((x) => x.id === v.id))
    .map((v) => ({ id: v.id, q: v.q, hints: v.hints, slug: undefined as string | undefined, lang: undefined as string | undefined, kind: v.slug ? 'Статья пишется' : 'Авторы ещё пишут статью: твои слова помогут им' }));
  const items = [...artItems, ...qItems];
  const done = list.filter((v) => v.vst === 'ok').slice(0, 5);
  const saved = (v: Vq) => { setList((xs) => [v, ...(xs || []).filter((x) => x.id !== v.id)]); cache = null; };
  const goNext = (id: string) => { if (!row) return; const i = items.findIndex((x) => x.id === id); setOpen(items[i + 1]?.id || null); if (!items[i + 1]) setRow(false); };
  return (
    <section className="av-desk">
      <div className="av-dh"><TeamFace id="katiba" size={26} /><div><b>Голос автора</b><small>{items.length ? `Ждут твоих слов: ${items.length}. Статья без них не выходит.` : 'Все статьи с твоими словами ✓'}</small></div></div>
      {items.length > 1 && !open && <button type="button" className="pri-btn av-all" onClick={() => { setRow(true); setOpen(items[0].id); }}>Записать все {items.length} подряд · ≈ {items.length * 2} мин</button>}
      {items.map((x, i) => (
        <div key={x.id} className={`av-item${open === x.id ? ' open' : ''}`}>
          <button type="button" className="av-ih" onClick={() => setOpen(open === x.id ? null : x.id)}>
            <span>{row && open === x.id ? `${i + 1} из ${items.length} · ` : ''}{x.kind}</span>
            <b>{x.q}</b>
          </button>
          {open === x.id && <VoiceRec id={x.id} q={x.q} hints={x.hints} slug={x.slug} lang={x.lang} v={list.find((v) => v.id === x.id) || null} onSaved={saved} next={() => goNext(x.id)} />}
        </div>
      ))}
      {done.length > 0 && <details className="av-done"><summary>Уже в статьях ({list.filter((v) => v.vst === 'ok').length})</summary>{done.map((v) => <p key={v.id} className="tiny">✓ {v.q}</p>)}</details>}
    </section>
  );
}

/** What goes to the authors for a question: article = the page to make better, '' = a new article; was = Рашид's own choice. */
interface PlanRow { id: string; article: string; title: string; was: string }
/** Рашид → «Вопросы»: the questions of the week. */
export function WeekQuestions({ run, busy }: { run: (what: string) => void; busy: string }) {
  const [list, setList] = useState<Vq[] | null | undefined>(undefined);
  const [own, setOwn] = useState('');
  const [msg, setMsg] = useState('');
  const [wait, setWait] = useState(false);
  const [plan, setPlan] = useState<PlanRow[] | null>(null);
  const reload = () => loadVq(true).then(setList);
  useEffect(() => { reload(); }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  if (list === undefined) return <p className="tiny">Загружаю…</p>;
  if (list === null) return <p className="tiny hk-warn">Нужно запустить в Supabase файл supabase/author-voice.sql.</p>;
  const fresh = list.filter((v) => v.st === 'new' || v.st === 'pick');
  const sent = list.filter((v) => v.st === 'sent');
  const better = list.filter((v) => v.st === 'skip' && v.src.includes('up'));
  const ups = new Set((plan || []).map((x) => x.article).filter(Boolean)).size;
  const news = (plan || []).filter((x) => !x.article).length;
  const picked = fresh.filter((v) => v.st === 'pick');
  const toggle = async (v: Vq) => {
    const st = v.st === 'pick' ? 'new' : 'pick';
    setPlan(null);
    setList((xs) => (xs || []).map((x) => (x.id === v.id ? { ...x, st } : x)));
    await op({ act: 'vq_set', id: v.id, st });
  };
  return (
    <div className="av-wq">
      <p className="tiny">Каждый понедельник в 08:10 я собираю 10–15 вопросов, которые мусульмане реально задают: Google «Люди также спрашивают», Search Console, Bing и вопросы ИИ-поиска, где нас не называют. 4 лучших отмечаю сам. Если статья на эту тему уже есть, авторы её усилят, если нет, напишут новую, а ты добавишь своё мнение голосом. Отметь нужные и нажми «Отдать авторам» внизу.</p>
      {!fresh.length && <p className="tiny">Новых вопросов пока нет. <button type="button" className="link-btn" disabled={!!busy} onClick={() => run('questions')}>{busy === 'questions' ? 'Ищу вопросы… около минуты' : 'Найти сейчас'}</button></p>}
      {fresh.map((v) => (
        <div key={v.id} className={`av-q${v.st === 'pick' ? ' on' : ''}`}>
          <button type="button" className="av-ck" aria-pressed={v.st === 'pick'} onClick={() => toggle(v)}>{v.st === 'pick' ? '✓' : ''}</button>
          <div>
            <b>{v.q}</b>
            <div className="av-meta">
              {v.tag && <span className="av-tag g0">{v.tag}</span>}
              {v.src.map((s) => SRC[s] && <span key={s} className={`av-tag ${SRC[s][1]}`}>{SRC[s][0]}</span>)}
              {v.n > 0 && <span className="av-tag g4">{v.n} показов</span>}
              {v.gap && <span className="av-gap">в сети нет хорошего ответа</span>}
            </div>
            {v.why && <small>{v.why}</small>}
          </div>
          <button type="button" className="av-x" aria-label="Убрать" onClick={async () => { setPlan(null); setList((xs) => (xs || []).filter((x) => x.id !== v.id)); await op({ act: 'vq_set', id: v.id, st: 'skip' }); }}>×</button>
        </div>
      ))}
      <form className="av-own" onSubmit={async (e) => {
        e.preventDefault(); if (own.trim().length < 6) return;
        setWait(true); const r = await op<{ v?: Vq }>({ act: 'vq_add', q: own.trim() }); setWait(false);
        if (r.v) { setOwn(''); setPlan(null); setList((xs) => [r.v!, ...(xs || [])]); } else setMsg('Не добавилось. Попробуй ещё раз.');
      }}>
        <input value={own} maxLength={300} placeholder="+ Добавить свой вопрос" onChange={(e) => setOwn(e.target.value)} />
        <button type="submit" className="ghost-btn" disabled={wait || own.trim().length < 6}>{wait ? '…' : 'Добавить'}</button>
      </form>
      {picked.length > 0 && !plan && <button type="button" className="pri-btn av-send" disabled={wait} onClick={async () => {
        setWait(true); setMsg(''); const r = await op<{ plan?: Omit<PlanRow, 'was'>[] }>({ act: 'vq_plan' }); setWait(false);
        if (r.plan) setPlan(r.plan.map((x) => ({ ...x, was: x.article }))); else setMsg('Не получилось сверить со статьями. Попробуй ещё раз.');
      }}>{wait ? 'Смотрю, какие статьи уже есть…' : `Отдать авторам · ${picked.length} ${picked.length === 1 ? 'вопрос' : picked.length < 5 ? 'вопроса' : 'вопросов'}`}</button>}
      {plan && (
        <div className="av-plan">
          <h4>Что получат авторы</h4>
          {plan.map((x) => (
            <div key={x.id} className="av-pl">
              <b>{list.find((v) => v.id === x.id)?.q}</b>
              {x.article ? <span>✏️ Усилить статью <a href={x.article} target="_blank" rel="noreferrer">«{x.title}»</a></span> : <span>📝 Новая статья, понадобится твой голос</span>}
              {x.was && <button type="button" className="link-btn" onClick={() => setPlan(plan.map((y) => (y.id === x.id ? { ...y, article: y.article ? '' : y.was } : y)))}>{x.article ? 'Лучше новая статья' : 'Лучше усилить готовую'}</button>}
            </div>
          ))}
          <div className="av-row">
            <button type="button" className="ghost-btn" disabled={wait} onClick={() => setPlan(null)}>Назад</button>
            <button type="button" className="pri-btn" disabled={wait} onClick={async () => {
              setWait(true); const r = await op<{ sent?: number; up?: number; fresh?: number }>({ act: 'vq_send', plan: plan.map(({ id, article }) => ({ id, article })) }); setWait(false);
              if (r.sent) { setPlan(null); setMsg(`Отдал авторам. Усилить статей: ${r.up || 0}, новых: ${r.fresh || 0}.${r.fresh ? ' Для новых Катиба попросит твой голос.' : ''}`); reload(); } else setMsg('Не получилось. Попробуй ещё раз.');
            }}>{wait ? 'Отдаю…' : `Отдать · усилить ${ups}, новых ${news}`}</button>
          </div>
        </div>
      )}
      {msg && <p className="tiny rsd-msg">{msg}</p>}
      {sent.length + better.length > 0 && (
        <div className="av-sent">
          <h4>У авторов</h4>
          {better.slice(0, 20).map((v) => <p key={v.id} className="tiny">✏️ {v.q} · усиливают готовую статью</p>)}
          {sent.slice(0, 20).map((v) => <p key={v.id} className="tiny">{v.slug ? '📝' : '⏳'} {v.q} · {v.vst === 'ok' ? 'твой голос есть ✓' : 'ждёт твой голос'}{v.slug ? ' · статья пришла' : ''}</p>)}
        </div>
      )}
    </div>
  );
}
