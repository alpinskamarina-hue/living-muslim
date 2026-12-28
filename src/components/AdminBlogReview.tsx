import { hqLoad, hqPeek } from '../hqCache';
import { useEffect, useRef, useState } from 'react';
import { useSent, sentTime, copyText } from '../sentMark';
import { accessToken } from '../auth';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { KatibaFace } from '../aiLook';
import { rashidLoad, scInspectOpen, type RsReview } from '../rashid';
import { ruleChecks } from '../articleRule.js';
import { TeamFace } from './TeamFace';
import { VoiceDesk, VoiceRec, loadVq, needsVoice, voiceFor, type Vq } from './AuthorVoice';

// Blog under the owner's control (06.12.2026). The SEO Geo project puts articles into blog/ru and blog/en; every
// article waits for him here («Для владельца» → Катиба → «Статьи блога»): read it in full, «Утвердить» (it goes out
// on its date at 08:00 Amsterdam) or «Поправить» (his words go to the authors). HakimBlog is the «Блог» box in
// «Хаким»: did it come out, Google, IndexNow (Bing), the AI search. Server: api/_blog.js, data: supabase/blog-approve.sql.

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const REPO = 'alpinskamarina-hue/living-muslim';
const SITE = 'https://living-muslim.app';

type Status = 'pending' | 'approved' | 'fix' | 'skip';
export interface Art {
  lang: 'ru' | 'en'; slug: string; path: string; sha: string; title: string; descr: string; date: string | null; pub: string | null; moved: boolean;
  pair: string; words: number; draft: boolean; status: Status; changed_after: boolean; decided: string | null; note: string;
  history: { at: string; act: string; note?: string }[]; first_seen: string; changed: string; live_at: string | null; indexnow_at: string | null;
  google: '' | 'yes' | 'no' | 'err'; google_note: string; google_at: string | null; sitemap_at: string | null; ai: '' | 'yes' | 'no' | 'err'; ai_note: string; ai_at: string | null;
}
export interface BlogData { today: string; state: { last_sync: string | null; deploy_at: string | null; deploy_why: string } | null; list: Art[] }

export async function loadBlog(): Promise<BlogData> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/lm_blog_admin`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  const d = await r.json();
  if (!d) throw new Error('owner');
  return d as BlogData;
}
async function op<T>(body: Record<string, unknown>): Promise<T & { error?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'blog', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

const day = (s: string | null) => (s ? new Date(`${s.slice(0, 10)}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' }) : 'без даты');
const shortDay = (s: string | null) => (s ? new Date(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'numeric' }) : '');
const addDays = (s: string, n: number) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const urlOf = (a: Art) => `${SITE}${a.lang === 'en' ? '/en/blog/' : '/blog/'}${a.slug}/`;
const minutes = (w: number) => Math.max(1, Math.round(w / 180));
const whenWord = (pub: string | null, today: string) => (!pub ? '' : pub === today ? 'сегодня' : pub === addDays(today, 1) ? 'завтра' : pub < today ? 'дата прошла' : day(pub));
const pairOf = (a: Art, list: Art[]) => list.find((x) => x.lang !== a.lang && (x.slug === a.pair || x.pair === a.slug)) || null;

/** RU first; an EN article with a RU pair is shown inside the RU card. */
function groups(list: Art[]) {
  const shown = list.filter((a) => !(a.lang === 'en' && pairOf(a, list)?.lang === 'ru'));
  return shown;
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
      if (e && !t0) { setErr('Не получилось распознать. Попробуй ещё раз или напиши.'); return; }
      if (t0) set(() => (before ? `${before} ${t0}` : t0).trim());
    });
    if (!l) { setErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  return { rec, err, start };
}

const ST: Record<Status, [string, string]> = { pending: ['Ждёт тебя', 'wait'], approved: ['Утверждена', 'ok'], fix: ['На правке', 'fix'], skip: ['Не публиковать', 'skip'] };

// ===== Hakim's quick check of a draft =====
interface Fm { title?: string; description?: string; answer?: string; faq?: unknown[]; sources?: unknown[]; image?: string; pair?: string; cover?: string; tag?: string; date?: string; updated?: string }
function checks(fm: Fm, pair: Art | null, live: boolean) {
  const d = String(fm.description || '').length;
  return [
    { ok: d >= 120 && d <= 170, t: `описание ${d} знаков` },
    // «Одно требование ко всем статьям» (28.12.2026); «Мнение автора» has its own box below
    ...ruleChecks({ ...fm }, { live }),
    { ok: (fm.faq?.length || 0) >= 2, t: `${fm.faq?.length || 0} вопр. FAQ` },
    { ok: Boolean(pair), t: pair ? `${pair.lang.toUpperCase()}-пара` : 'нет пары' },
    { ok: Boolean(fm.image), t: fm.image ? 'есть картинка' : 'нет картинки' },
  ];
}

const COVERS: Record<string, string> = { c1: 'linear-gradient(135deg,#0f5132,#1f7a4d)', c2: 'linear-gradient(135deg,#8a6420,#c9a14a)', c3: 'linear-gradient(135deg,#1d3d6b,#3c6aa6)', c4: 'linear-gradient(135deg,#8a3a22,#c06a45)', c5: 'linear-gradient(135deg,#4a2d6b,#7a55a6)', c6: 'linear-gradient(135deg,#0f5a5a,#2a8a86)' };

function Reader({ a, pair, onClose, onDone }: { a: Art; pair: Art | null; onClose: () => void; onDone: () => void }) {
  const [lang, setLang] = useState<Art>(a);
  const [doc, setDoc] = useState<{ fm: Fm; html: string } | null>(null);
  const [err, setErr] = useState('');
  const [fix, setFix] = useState(false);
  useEffect(() => {
    let off = false; setDoc(null); setErr('');
    Promise.all([op<{ fm: Fm; body: string }>({ act: 'get', lang: lang.lang, slug: lang.slug }), import('marked')]).then(([r, m]) => {
      if (off) return;
      if (r.error || !r.body) { setErr('Не получилось загрузить текст. Попробуй ещё раз.'); return; }
      const body = r.body.replace(/```(dua|video)\n([\s\S]*?)```/g, (_x, k: string, t: string) => (k === 'dua' ? `> 🤲 ${t.trim().split('\n').map((l) => l.replace(/^(\w+):\s*/, '')).join('  \n> ')}` : `> 🎬 Видео: ${t.trim().split('\n')[0]}`));
      setDoc({ fm: r.fm || {}, html: String(m.marked.parse(body, { async: false })) });
    }, () => !off && setErr('Нет связи.'));
    return () => { off = true; };
  }, [lang.lang, lang.slug]);
  const fm = doc?.fm || {};
  return (
    <div className="bl-reader">
      <div className="bl-rtop">
        <button type="button" className="link-btn" onClick={onClose}>‹ Назад</button>
        <span>Черновик · выход {day(a.pub)}, 08:00</span>
        {pair && <span className="kt-lang"><button type="button" className={lang.lang === a.lang ? 'on' : ''} onClick={() => setLang(a)}>{a.lang.toUpperCase()}</button><button type="button" className={lang.lang !== a.lang ? 'on' : ''} onClick={() => setLang(pair)}>{pair.lang.toUpperCase()}</button></span>}
      </div>
      {err && <p className="adm-note">{err}</p>}
      {!doc && !err && <p className="tiny">Загружаю статью…</p>}
      {doc && (
        <>
          <div className="bl-hk"><b>Хаким проверил</b>
            <div className="bl-chk">{checks(fm, lang.lang === a.lang ? pair : a, Boolean(lang.live_at)).map((c) => <span key={c.t} className={c.ok ? '' : 'warn'}>{c.ok ? '✓' : '⚠'} {c.t}</span>)}</div>
          </div>
          <article className="bl-art">
            <div className="bl-cover" style={{ background: fm.image ? `url('${fm.image.startsWith('/') ? SITE + fm.image : fm.image}') center/cover` : COVERS[fm.cover || 'c1'] || COVERS.c1 }}><span>{fm.tag}</span></div>
            <h2>{fm.title || lang.title}</h2>
            <p className="bl-descr">{fm.description}</p>
            {fm.answer && <div className="bl-short"><b>{lang.lang === 'en' ? 'In short:' : 'Коротко:'}</b> {fm.answer}</div>}
            <div className="bl-body" dangerouslySetInnerHTML={{ __html: doc.html }} />
            {Array.isArray(fm.faq) && fm.faq.length > 0 && (
              <div className="bl-faq"><h3>{lang.lang === 'en' ? 'FAQ' : 'Частые вопросы'}</h3>
                {(fm.faq as { q?: string; a?: string }[]).map((f, i) => <details key={i}><summary>{f.q}</summary><p>{f.a}</p></details>)}
              </div>
            )}
            {Array.isArray(fm.sources) && fm.sources.length > 0 && (
              <div className="bl-src"><h3>{lang.lang === 'en' ? 'Sources' : 'Источники'}</h3><ol>{(fm.sources as (string | { title?: string })[]).map((s, i) => <li key={i}>{typeof s === 'string' ? s : s.title}</li>)}</ol></div>
            )}
          </article>
          <a className="link-btn bl-gh" href={`https://github.com/${REPO}/blob/main/${lang.path}`} target="_blank" rel="noreferrer">Файл на GitHub ↗</a>
        </>
      )}
      <Actions a={a} pair={pair} fix={fix} setFix={setFix} onDone={() => { onDone(); }} />
    </div>
  );
}

/** What happens after «Поправить» / «Вернуть авторам» (08.12, Ильгиз запутался, когда статья вернётся). */
export const FIX_FLOW = 'Авторы проверяют правки 4 раза в день (утром, около 11:00, 15:00 и 19:00 по Амстердаму). Исправленная версия сама вернётся к тебе на «Утвердить», Рашид проверит её ещё раз.';
const FIX_CHIPS = ['Неточность в хадисе или аяте', 'Короче', 'Другой заголовок', 'Проще язык'];

// Рашид (SEO и GEO) reviews each article while it waits (api/_rashid.js → rashid_kv 'rev:<lang>:<slug>'). One load per page.
let rsReviews: Promise<Record<string, RsReview>> | null = null;
function useRsReview(a: Art) {
  const [r, setR] = useState<RsReview | null>(null);
  useEffect(() => {
    rsReviews ||= rashidLoad(1).then((s) => (s?.cfg?.hired ? s.reviews || {} : {})).catch(() => ({}));
    let on = true;
    rsReviews.then((m) => { if (on) setR(m[`${a.lang}:${a.slug}`] ?? null); });
    return () => { on = false; };
  }, [a.lang, a.slug]);
  return r;
}
const RS_ICON = { ok: '✓', warn: '!', bad: '✕' } as const;
/** «Рашид проверил»: score, checks and «Вернуть с замечаниями Рашида» (the points go to the authors like «Поправить»). */
export function RashidCheck({ r, old, busy, onFix }: { r: RsReview; old: boolean; busy: boolean; onFix?: () => void }) {
  const [open, setOpen] = useState(false);
  const cls = r.score >= 80 ? 'ok' : r.score >= 60 ? 'mid' : 'low';
  const shown = open ? r.checks : r.checks.filter((c) => c.st !== 'ok').slice(0, 3);
  return (
    <div className="rsd-check">
      <button type="button" className="rsd-check-h" onClick={() => setOpen((v) => !v)}>
        <TeamFace id="rashid" size={22} /><span><b>Рашид проверил</b><small>{old ? 'проверял прошлую версию' : r.summary}</small></span><i className={`rsd-score ${cls}`}>{r.score}</i>
      </button>
      {shown.map((c, i) => <p key={i} className={`rsd-ck ${c.st}`}><i>{RS_ICON[c.st]}</i>{c.t}</p>)}
      {!open && r.checks.length > shown.length && <button type="button" className="link-btn" onClick={() => setOpen(true)}>Все проверки ({r.checks.length})</button>}
      {onFix && r.fixes.length > 0 && <button type="button" className="ghost-btn rsd-fixbtn" disabled={busy} onClick={() => { if (confirm(`Вернуть статью авторам «SEO Geo» с замечаниями Рашида (${r.fixes.length})? Она не выйдет, пока не придёт исправленная.`)) onFix(); }}>Вернуть авторам с замечаниями Рашида ({r.fixes.length})</button>}
    </div>
  );
}
/** «Вернуть авторам» from Рашид's room: the same as «Поправить» (status «fix», the note goes to blog/_review.json). */
export const rashidNote = (r: RsReview) => `Замечания Рашида (SEO и GEO), по пунктам:\n${r.fixes.map((f, i) => `${i + 1}. ${f}`).join('\n')}`;
/** Рашид's notes for one article and, for its pair on the other language, Рашид's own review of the pair (08.12: the EN
 *  article used to get the RU points). raw: the server keeps the points as they are. */
async function rashidFixArgs(lang: string, slug: string, r: RsReview, pairSlug?: string) {
  rsReviews ||= rashidLoad(1).then((s) => (s?.cfg?.hired ? s.reviews || {} : {})).catch(() => ({}));
  const all = Object.values(await rsReviews);
  const p = all.find((x) => x.lang !== lang && (pairSlug ? x.slug === pairSlug : false));
  return { note: rashidNote(r), raw: true, pair_note: p && p.fixes.length ? rashidNote(p) : '' };
}
export const blogFix = async (lang: string, slug: string, r: RsReview, pairSlug?: string) =>
  op<{ r?: string; note?: string }>({ act: 'fix', lang, slug, ...(await rashidFixArgs(lang, slug, r, pairSlug)) });

function Actions({ a, pair, fix, setFix, onDone }: { a: Art; pair: Art | null; fix: boolean; setFix: (v: boolean) => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [move, setMove] = useState(false);
  const mic = useMic(setQ);
  const rs = useRsReview(a);
  // «Мнение автора» (17.12.2026): a new article waits for his words before «Утвердить»
  const [vq, setVq] = useState<Vq[] | null | undefined>(undefined);
  useEffect(() => { let on = true; loadVq().then((x) => on && setVq(x)); return () => { on = false; }; }, []);
  const ruA = a.lang === 'ru' ? a : pair?.lang === 'ru' ? pair : a;
  const myVoice = vq ? voiceFor(vq, ruA) || voiceFor(vq, a) : null;
  const waitVoice = vq !== undefined && vq !== null && needsVoice(a) && myVoice?.vst !== 'ok';
  const both = pair ? `${a.lang.toUpperCase()} + ${pair.lang.toUpperCase()}` : '';
  // 22.12: the voice is always reachable from the article — his words already there (re-record / fix), or optional for old articles
  const savedVoice = (v: Vq) => setVq((xs) => [v, ...(xs || []).filter((x) => x.id !== v.id)]);
  const voiceBox = vq && !waitVoice && (
    <details className="av-gate av-opt">
      <summary className="av-h"><KatibaFace size={18} /> {myVoice?.vst === 'ok' ? '✓ Твоё «Мнение автора» уже в статье. Открыть, перезаписать или поправить' : '🎤 Добавить своё мнение голосом (для этой статьи по желанию)'}</summary>
      <VoiceRec id={myVoice?.id || `a-${ruA.slug}`} q={myVoice?.q || ruA.title} hints={myVoice?.hints} slug={ruA.slug} lang={ruA.lang} v={myVoice} onSaved={savedVoice} />
    </details>
  );
  const go = async (act: string, extra: Record<string, unknown> = {}) => {
    setBusy(true); setMsg('');
    const r = await op<{ r?: string; note?: string; reply?: string; built?: string }>({ act, lang: a.lang, slug: a.slug, ...extra });
    setBusy(false);
    if (r.r !== 'ok') { setMsg(r.r === 'date' ? 'Выбери сегодняшний день или позже.' : r.r === 'voice' ? 'Сначала скажи своё мнение: без него новая статья не выходит.' : 'Не получилось. Проверь интернет и попробуй ещё раз.'); return; }
    if (act === 'fix') { setFix(false); setMsg(`${r.reply || 'Записала, Ильгиз 🌿'}\n${r.note}\n\nПередала авторам. Статья не выйдет, пока не придёт исправленная. Пришлю её тебе.`); setQ(''); }
    else if (act === 'approve') setMsg(r.built === 'rebuild' ? 'Утверждено. Дата уже наступила, сайт пересобирается: статья появится через 2–3 минуты.' : 'Утверждено. Статья выйдет в свой день в 08:00.');
    else setMsg('Готово.');
    onDone();
  };
  if (a.status === 'approved' && !a.changed_after) {
    return (
      <div className="bl-acts">
        {msg && <p className="tiny bl-msg">{msg}</p>}
        <p className="tiny">{a.live_at ? `Вышла ${shortDay(a.live_at)}.` : `Утверждена. Выйдет ${day(a.pub)} в 08:00.`}</p>
        {voiceBox}
        {waitVoice && (
          <div className="av-gate">
            <p className="av-h"><KatibaFace size={18} /> В статье нет твоих слов. Скажи мнение за 1–2 минуты, и после «Так оставить» блок «Мнение автора» появится в ней.</p>
            <VoiceRec id={myVoice?.id || `a-${ruA.slug}`} q={myVoice?.q || ruA.title} hints={myVoice?.hints} slug={ruA.slug} lang={ruA.lang} v={myVoice}
              onSaved={(v) => setVq((xs) => [v, ...(xs || []).filter((x) => x.id !== v.id)])} />
          </div>
        )}
        {rs && <RashidCheck r={rs} old={rs.sha !== a.sha} busy={busy} onFix={a.live_at || rs.sha !== a.sha ? undefined : async () => go('fix', await rashidFixArgs(a.lang, a.slug, rs, pair?.slug))} />}
        {!a.live_at && <button type="button" className="link-btn" disabled={busy} onClick={() => go('back')}>Вернуть в «Ждёт тебя»</button>}
      </div>
    );
  }
  if (a.status === 'skip') return <div className="bl-acts"><p className="tiny">Не публикуется.</p><button type="button" className="link-btn" disabled={busy} onClick={() => go('back')}>Вернуть</button></div>;
  return (
    <div className="bl-acts">
      {msg && <p className="tiny bl-msg">{msg}</p>}
      {a.status === 'fix' && !msg && <p className="tiny bl-msg">У авторов на исправлении{a.decided ? ` с ${shortDay(a.decided)}` : ''}. {FIX_FLOW}{'\n\n'}{a.note}</p>}
      {rs && <RashidCheck r={rs} old={rs.sha !== a.sha} busy={busy} onFix={a.status === 'fix' || rs.sha !== a.sha ? undefined : async () => go('fix', await rashidFixArgs(a.lang, a.slug, rs, pair?.slug))} />}
      {fix ? (
        <div className="kt-fix">
          <div className="kt-chips">
            {FIX_CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => setQ((x) => (x ? `${x}. ${c}` : c))}>{c}</button>)}
            <button type="button" disabled={busy} onClick={() => setMove((v) => !v)}>Перенести на другой день</button>
            <button type="button" className="warn" disabled={busy} onClick={() => { if (confirm('Не публиковать эту статью совсем?')) go('skip'); }}>Не публиковать совсем</button>
          </div>
          {move && <label className="kt-time">📅 <input type="date" min={new Date().toISOString().slice(0, 10)} onChange={(e) => e.target.value && go('move', { date: e.target.value })} /></label>}
          <form className={`hk-input kt-ask${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); if (q.trim()) go('fix', { note: q.trim() }); }}>
            <button type="button" className="hk-mic" aria-label={mic.rec ? 'Остановить запись' : 'Сказать голосом'} onClick={() => mic.start(q.trim())}>{mic.rec ? '■' : '🎤'}</button>
            <textarea value={q} rows={2} maxLength={1500} readOnly={mic.rec} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори… Нажми ■, когда закончишь' : 'Скажи, что поменять…'} />
            <button type="submit" className="hk-send" disabled={busy || !q.trim()} aria-label="Отправить">➤</button>
          </form>
          {busy && <p className="tiny">Записываю…</p>}
          {mic.err && <p className="tiny">{mic.err}</p>}
          <button type="button" className="link-btn" onClick={() => setFix(false)}>Свернуть</button>
        </div>
      ) : waitVoice ? (
        <div className="av-gate">
          <p className="av-h"><KatibaFace size={18} /> Ждёт твой голос. Скажи своё мнение за 1–2 минуты, и статью можно утверждать.</p>
          <VoiceRec id={myVoice?.id || `a-${ruA.slug}`} q={myVoice?.q || ruA.title} hints={myVoice?.hints} slug={ruA.slug} lang={ruA.lang} v={myVoice}
            onSaved={(v) => setVq((xs) => [v, ...(xs || []).filter((x) => x.id !== v.id)])} />
          <button type="button" className="link-btn" disabled={busy} onClick={() => setFix(true)}>Поправить статью</button>
        </div>
      ) : (
        <>{voiceBox}<div className="kt-acts">
          <button type="button" className="p" disabled={busy} onClick={() => go('approve')}>{a.changed_after ? 'Утвердить изменения' : `Утвердить${both ? ` ${both}` : ''}`}</button>
          <button type="button" disabled={busy} onClick={() => setFix(true)}>Поправить</button>
        </div></>
      )}
    </div>
  );
}

function Card({ a, list, today, open }: { a: Art; list: Art[]; today: string; open: () => void }) {
  const pair = pairOf(a, list);
  const [label, cls] = a.changed_after ? ['Изменена после утверждения', 'wait'] : a.status === 'approved' && a.live_at ? ['Вышла', 'ok'] : ST[a.status];
  return (
    <button type="button" className={`bl-card st-${a.status}`} onClick={open}>
      <span className="bl-row"><span className={`bl-st ${cls}`}>{label}</span><small>{a.live_at ? `вышла ${shortDay(a.live_at)}` : `выход: ${whenWord(a.pub, today)}${a.pub && a.pub > today ? '' : ''}, 08:00`}</small></span>
      <b>{a.title}</b>
      <span className="bl-d">{a.descr}</span>
      <small className="bl-lang">{a.lang === 'ru' ? '🇷🇺 RU' : '🇬🇧 EN'}{pair ? ` + ${pair.lang === 'ru' ? '🇷🇺 RU' : '🇬🇧 EN'} «${pair.title.slice(0, 40)}»` : ''} · {minutes(a.words)} мин чтения</small>
      {a.status === 'fix' && a.note && <small className="bl-note">«{a.note.split('\n')[0].replace(/^1\.\s*/, '')}»</small>}
    </button>
  );
}

/** «Штаб» → «Решить»: one article waiting for «Утвердить», with the same buttons as in Катиба → «Статьи блога». */
export function BlogDecision({ a, d, onDone, onOpen }: { a: Art; d: BlogData; onDone: () => void; onOpen: () => void }) {
  const [fix, setFix] = useState(false);
  const pair = pairOf(a, d.list);
  return (
    <div className="bl-dec">
      <Card a={a} list={d.list} today={d.today} open={onOpen} />
      <Actions a={a} pair={pair} fix={fix} setFix={setFix} onDone={onDone} />
    </div>
  );
}
/** «Выпустить» from «Нужно от тебя» (26.12.2026). → '' done, 'voice' = his «Мнение автора» is needed first, or an error. */
export async function blogApprove(a: Art): Promise<string> {
  const r = await op<{ r?: string }>({ act: 'approve', lang: a.lang, slug: a.slug }).catch(() => ({ error: 'net' }) as { r?: string; error?: string });
  return r.r === 'ok' ? '' : r.r || 'net';
}
export const blogWhen = (a: Art, today: string) => whenWord(a.pub, today);
export const blogMinutes = (a: Art) => minutes(a.words);
/** Articles that wait for the owner (RU first, an EN pair inside its RU card). */
export const blogWaiting = (d: BlogData) => groups(d.list).filter((a) => a.status === 'pending' || a.changed_after);

/** Катиба → «Статьи блога». */
export function BlogReview({ onCount }: { onCount?: (n: number) => void }) {
  const [d, setD] = useState<BlogData | null>(null);
  const [err, setErr] = useState('');
  const [openK, setOpenK] = useState<string | null>(null);
  const load = () => loadBlog().then((x) => { setD(x); setErr(''); onCount?.(x.list.filter((a) => a.status === 'pending').length); }, (e) => setErr(String(e.message)));
  useEffect(() => { load(); }, []);
  if (err === 'nosql') return <p className="adm-note">Чтобы заработало утверждение статей, нужно запустить в Supabase файл <b>supabase/blog-approve.sql</b>.</p>;
  if (err) return <p className="adm-note">Не загрузилось ({err}). Обнови страницу.</p>;
  if (!d) return <p className="tiny">Загружаю статьи…</p>;
  const list = d.list;
  const shown = groups(list);
  const opened = openK ? list.find((a) => `${a.lang}/${a.slug}` === openK) : null;
  if (opened) return <Reader a={opened} pair={pairOf(opened, list)} onClose={() => setOpenK(null)} onDone={load} />;
  const wait = shown.filter((a) => a.status === 'pending' || a.changed_after);
  const fix = shown.filter((a) => a.status === 'fix');
  const soon = shown.filter((a) => a.status === 'approved' && !a.live_at && !a.changed_after);
  const out = shown.filter((a) => a.status === 'approved' && a.live_at && !a.changed_after).sort((x, y) => String(y.live_at).localeCompare(String(x.live_at)));
  const skip = shown.filter((a) => a.status === 'skip');
  const sec = (t: string, xs: Art[]) => xs.length > 0 && <div className="kt-day"><h4>{t}</h4>{xs.map((a) => <Card key={`${a.lang}/${a.slug}`} a={a} list={list} today={d.today} open={() => setOpenK(`${a.lang}/${a.slug}`)} />)}</div>;
  return (
    <div className="bl">
      <div className="kt-sum">
        {wait.length ? <>Ждут тебя: <b>{wait.length}</b>. Без «Утвердить» статья не выходит, даже если дата наступила.</> : <>Новых статей пока нет. Как только авторы пришлют, я сразу напишу тебе.</>}
      </div>
      <VoiceDesk arts={list} />
      {sec('Ждут тебя', wait)}
      {sec('На правке у авторов', fix)}
      {sec('Утверждены, скоро выйдут', soon)}
      {sec('Вышли', out.slice(0, 8))}
      {skip.length > 0 && <details className="kt-old"><summary>Не публиковать ({skip.length})</summary>{skip.map((a) => <Card key={`${a.lang}/${a.slug}`} a={a} list={list} today={d.today} open={() => setOpenK(`${a.lang}/${a.slug}`)} />)}</details>}
      <p className="tiny"><KatibaFace size={16} /> Статьи пишет проект «Living Muslim SEO Geo». Твои правки он читает сам. Если ты не утвердил статью до 08:00 её дня, она ждёт тебя дальше.</p>
    </div>
  );
}

// ===== Хаким → Блог =====

const mark = (v: string, yes = '✓') => (v === 'yes' ? <span className="g">{yes}</span> : v === 'no' ? <span className="y">нет</span> : v === 'err' ? <span className="y">?</span> : <span className="n">—</span>);

const amsHM = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hour12: false });

function LateCard({ a, text }: { a: Art; text: string }) {
  const [at, mark] = useSent(`blog:${a.lang}/${a.slug}:${a.pub}`);
  const [fail, setFail] = useState(false);
  const send = async () => { if (await copyText(text)) { mark(); setFail(false); } else setFail(true); };
  return (
    <div className={`hk-inc${at ? ' hk-sent' : ''}`}>
      <b>«{a.title}» утверждена, но на сайте её нет.</b>
      <div className="hk-btns">
        {at
          ? <button type="button" className="ghost-btn hk-ok" onClick={send}>✓ Отправлено Claude · {sentTime(at)}</button>
          : <button type="button" className="ghost-btn" onClick={send}>Отчёт для Claude</button>}
      </div>
      {at && <p className="tiny">Отчёт скопирован. Вставь его в чат с Claude, если ещё не вставил. Нажми ещё раз, чтобы скопировать снова.</p>}
      {fail && <pre className="hk-raw">{text}</pre>}
    </div>
  );
}

export function HakimBlog() {
  const [d, setD] = useState<BlogData | null>(() => hqPeek<BlogData>('blog'));
  const [err, setErr] = useState('');
  useEffect(() => { hqLoad('blog', loadBlog).then(setD, (e) => setErr(String(e.message))); }, []);
  if (err === 'nosql') return <section className="adm-box hk-box"><b>Блог</b><p className="tiny">Нужно запустить blog-approve.sql в Supabase.</p></section>;
  if (!d) return null;
  const t = d.today;
  const ru = (xs: Art[]) => xs.find((x) => x.lang === 'ru') || xs[0];
  const todayA = ru(d.list.filter((a) => a.pub === t));
  const tmrA = ru(d.list.filter((a) => a.pub === addDays(t, 1)));
  const live = d.list.filter((a) => a.live_at).sort((x, y) => String(y.live_at).localeCompare(String(x.live_at)));
  const recent = live.filter((a) => Date.now() - Date.parse(a.live_at!) < 30 * 86400000);
  const lost = recent.filter((a) => a.google === 'no' && Date.now() - Date.parse(a.live_at!) >= 3 * 86400000);
  // Хаким checks the site from 08:00 (rebuild, retries until 12:00); before 09:15 a missing article is not an alarm yet
  const checked = (a: Art) => (a.pub! < t ? amsHM() >= '08:30' : amsHM() >= '09:15');
  const notOut = d.list.filter((a) => a.status === 'approved' && !a.live_at && a.pub && a.pub <= t && checked(a));
  const stLine = (a: Art | undefined, when: string) => {
    if (!a) return <>{when}: статьи нет.</>;
    if (a.live_at) return <>{when} <b>«{a.title}»</b> вышла {new Date(a.live_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })} ✓</>;
    if (a.status === 'approved') return <>{when}: «{a.title}» утверждена, {a.pub === t && amsHM() >= '08:00' ? 'проверяю, есть ли она на сайте' : 'выйдет в 08:00'}.</>;
    if (a.status === 'fix') return <>{when}: «{a.title}» <b>на правке у авторов</b>.</>;
    if (a.status === 'skip') return <>{when}: «{a.title}» ты решил не публиковать.</>;
    return <>{when}: «{a.title}» <b>ждёт твоего «Утвердить»</b>. Без него не выйдет.</>;
  };
  const report = (a: Art) => `Отчёт Хакима для Claude:\nЧто сломалось: утверждённая статья «${a.title}» (${a.lang}, ${a.path}) не появилась на сайте ${urlOf(a)}.\nДата выхода: ${a.pub}. Последняя пересборка: ${d.state?.deploy_at || 'не было'} (${d.state?.deploy_why || ''}).\nГде искать: scripts/blog.mjs (lm_blog_public, LEGACY_UNTIL), api/_blog.js (rebuild, BLOG_DEPLOY_HOOK), Vercel → Deployments → Build Logs.`;
  return (
    <section className="adm-box hk-box hk-blog">
      <b className="hk-bt">Блог</b>
      <div className="kt-sum">{stLine(todayA, 'Сегодня')}<br />{stLine(tmrA, 'Завтра')}</div>
      {notOut.map((a) => <LateCard key={a.slug + a.lang} a={a} text={report(a)} />)}
      {recent.length > 0 && (
        <table className="hk-tbl">
          <thead><tr><th>Статья</th><th>Вышла</th><th>Google</th><th>Bing*</th><th>ИИ</th></tr></thead>
          <tbody>
            {live.slice(0, 8).map((a) => (
              <tr key={a.lang + a.slug}><td>{a.title}{a.lang === 'en' ? ' (EN)' : ''}</td><td>{shortDay(a.live_at)}</td>
                <td title={a.google_note}>{a.google ? mark(a.google) : <span className="y">ждём</span>}</td>
                <td>{a.indexnow_at ? <span className="g">✓</span> : <span className="n">—</span>}</td>
                <td title={a.ai_note}>{mark(a.ai)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="tiny">* Bing: статья отправлена через IndexNow в момент выхода (через Bing ищут ChatGPT и Copilot). «ИИ» — раз в неделю я задаю вопрос статьи ИИ-поиску и смотрю, ссылается ли он на нас. Google за последние 30 дней: {recent.filter((a) => a.google === 'yes').length} из {recent.length}.</p>
      {lost.map((a) => (
        <div key={'g' + a.lang + a.slug} className="hk-inc">
          <b>«{a.title}» {Math.floor((Date.now() - Date.parse(a.live_at!)) / 86400000)} дн. нет в Google.</b>
          <p className="tiny">{a.sitemap_at ? 'Карту сайта отправил заново. ' : ''}Google не даёт роботам просить индексацию статей, эта кнопка только для тебя: она скопирует адрес и откроет Search Console.{a.google_note ? ` Google пишет: ${a.google_note}.` : ''}</p>
          <div className="hk-btns"><button type="button" className="pri-btn hk-pri" onClick={() => scInspectOpen(urlOf(a))}>Запросить в Google ↗</button></div>
        </div>
      ))}
    </section>
  );
}
