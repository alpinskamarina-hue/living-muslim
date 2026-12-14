// «Штаб» → Хабар (06.12.2026, mockup /mnt/project-files/news-khabar approved): Living Muslim News.
// Hire, the news he brought (RU/EN, «что это значит для тебя», sources, dua) with «Опубликовать» / «Поправить» / «Убрать»,
// «Умма за день», what he left out by himself, sources and settings. Data: src/khabar.ts, server: api/_khabar.js.
import { EditLesson, GoodExample } from './AgentLearn';
import { orderPost } from '../katibaOrder';
import { goesAt, markEdited, seoBad, trustLog, whyAsk, withRashid, type Trust } from '../trust';
import { Fragment, useEffect, useRef, useState } from 'react';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import { KhabarEditor } from './KhabarEditor';
import { NewsHead, RichText, cleanLook, lookLabel } from '../newsLook';
import { AiWork } from './Prog';
import {
  KH_COUNTRIES_ON, KH_COUNTRY, KH_GROUP, KH_OFF, KH_SOURCES, KH_TAG, KH_UTOPIC, khHeld, khSrcOn, khTitle, khText, khWaiting, khabarAct, khabarCfgSet, khabarLoad, khabarOp, khabarPhoto, khabarRemember,
  type KhCfg, type KhFeed, type KhItem, type KhRule, type KhUTopic, type KhUseCfg, type KhUseful, type KhabarState,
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

const MORE = 'Подробнее из источника';
const BY_RASHID = 'Исправь замечания Рашида';
/** Рашид has notes on this draft that are not fixed yet (his review, or his checklist without AI). */
const rashidOpen = (x: KhItem) => (x.meta?.rv ? x.meta.rv.st === 'back' || x.meta.rv.st === 'owner' : x.kind === 'news' && seoBad(x).length > 0);
const FIX_CHIPS = [MORE, 'Крупнее заголовок', 'Больше воздуха', 'Разбей на абзацы', 'Списком', 'Короче', 'Проще словами', 'Убери «что это значит»', 'Добавь дуа за них', 'Без кнопки'];

function Fix({ x, onSaved }: { x: KhItem; onSaved: () => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ me: boolean; t: string; rule?: string; kept?: 'yes' | 'no' }[]>([]);
  const mic = useMic(setQ);
  const title = khTitle(x.body);
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    setLines((l) => [...l, { me: true, t: text }]); setQ(''); setBusy(true);
    const r = await khabarOp<{ item?: unknown; reply?: string; rule?: string }>({ act: 'rewrite', id: x.id, ask: text, full: text === MORE });
    setBusy(false);
    if (r.item) { setLines((l) => [...l, { me: false, t: r.reply || 'Готово.', rule: r.rule || '' }]); onSaved(); }
    else setLines((l) => [...l, { me: false, t: r.error === 'model' ? 'Не получилось переписать, попробуй ещё раз.' : 'Не получилось: новость уже вышла или нет связи.' }]);
  };
  const keep = async (i: number, yes: boolean) => {
    const rule = lines[i].rule!;
    if (yes) { try { await khabarRemember(rule, title); } catch { alert('Не запомнилось. Попробуй ещё раз.'); return; } }
    setLines((l) => l.map((m, j) => (j === i ? { ...m, kept: yes ? 'yes' : 'no' } : m)));
  };
  const lastMine = [...lines].reverse().find((l) => l.me && l.t !== MORE)?.t;
  const rememberLast = async () => {
    if (!lastMine) return;
    try { await khabarRemember(lastMine, title); setLines((l) => [...l, { me: false, t: `Запомнил ✓ «${lastMine}». Правило видно в «Навыках».` }]); } catch { alert('Не запомнилось.'); }
  };
  return (
    <div className="kt-fix">
      {lines.map((l, i) => (
        <Fragment key={i}>
          <p className={l.me ? 'me' : 'her'}>{!l.me && <TeamFace id="khabar" size={20} />}{l.t}</p>
          {l.rule && !l.kept && (
            <div className="kh-keep">
              <span>Запомнить как правило для всех новостей? <b>«{l.rule}»</b></span>
              <div><button type="button" className="pri-btn" onClick={() => keep(i, true)}>Запомнить</button><button type="button" className="ghost-btn" onClick={() => keep(i, false)}>Только здесь</button></div>
            </div>
          )}
          {l.kept === 'yes' && <p className="her kh-kept">Запомнил ✓ Теперь так во всех новостях. Правило видно в «Навыках».</p>}
        </Fragment>
      ))}
      {busy && <AiWork steps={lines[lines.length - 1]?.t === MORE ? ['Получил просьбу', 'Открываю статью и пишу подробнее'] : ['Получил правку', 'Переписываю на двух языках']} now={1} typical="обычно до минуты" />}
      <div className="kt-chips">
        {rashidOpen(x) && <button type="button" className="ke-rs" disabled={busy} onClick={() => ask(BY_RASHID)}>✓ {BY_RASHID}</button>}
        {FIX_CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}
        {lastMine && <button type="button" disabled={busy} onClick={rememberLast}>＋ Запомнить последнее</button>}
      </div>
      <form className={`hk-input${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={600} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори…' : 'Что поправить? «Всегда…» — запомнит'} />
        {q.trim() ? <button type="submit" className="pri-btn" disabled={busy}>➤</button>
          : <button type="button" className={`hk-mic${mic.rec ? ' on' : ''}`} onClick={() => mic.start(q)} aria-label="Сказать голосом">{mic.rec ? <i /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </form>
      {mic.err && <p className="tiny hk-warn">{mic.err}</p>}
    </div>
  );
}

/** What Хабар did on this item: the article read whole (or only the teaser), the owner's rules applied. */
/**
 * «Проверка Рашида» on every news draft (08.12.2026). Рашид asked that each news gets his SEO/GEO check before it goes
 * out; Хабар had accepted it as a rule, but nothing did it. Now the same checklist runs on the draft itself (no AI,
 * nothing extra to wait for): the title, «Что это значит» (the short answer AI search quotes), a source with a link,
 * a link to a section of the app, the English version. Рашид's page check in Google follows after publishing.
 */
export function seoChecks(x: KhItem): { ok: boolean; t: string }[] {
  const title = khTitle(x.body).trim();
  const n = [...title].length;
  return [
    { ok: n >= 25 && n <= 90, t: n < 25 ? 'заголовок короткий' : n > 90 ? 'заголовок длинный (> 90)' : 'заголовок' },
    { ok: Boolean((x.mean && x.mean.length >= 40) || x.u?.fact), t: x.mean || x.u?.fact ? 'коротко «что значит»' : 'нет «что это значит»' },
    { ok: x.srcs.some((s) => /^https?:\/\//.test(s.u)), t: x.srcs.length ? 'источник со ссылкой' : 'нет источника' },
    { ok: Boolean(x.link?.u), t: x.link?.u ? 'ссылка на сервис' : 'нет ссылки на сервис' },
    { ok: Boolean(x.en && x.en.length > 40), t: x.en ? 'EN' : 'нет EN' },
  ];
}
function SeoNote({ x }: { x: KhItem }) {
  const c = seoChecks(x);
  const bad = c.filter((y) => !y.ok);
  return (
    <p className={`kh-seo${bad.length ? ' warn' : ''}`}>
      <b>Проверка Рашида:</b> {bad.length ? bad.map((y) => `⚠ ${y.t}`).join(' · ') : `✓ ${c.map((y) => y.t).join(' · ')}`}
    </p>
  );
}

/** «После Рашида» (08.12, api/_khabar_rv.js): what Рашид said about the draft and what he changed himself. */
export function RvNote({ x }: { x: KhItem }) {
  const rv = x.meta?.rv;
  if (!rv) return null;
  const t = new Date(rv.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
  const head = rv.st === 'ok' ? `Рашид ✓ одобрил · ${t}` : rv.st === 'back' ? `Рашид ↩ вернул · ${t} · Хабар правит, ${rv.n ?? 1} из 2`
    : rv.st === 'fixed' ? `Хабар поправил · ${t} · Рашид смотрит снова` : rv.st === 'owner' ? (rv.err ? 'Рашид не смог проверить · решай ты' : `Рашид вернул ${rv.n ?? 2} раза · решай ты`) : 'Рашид проверяет…';
  return (
    <div className={`krv-note${rv.st === 'ok' ? '' : rv.st === 'fixed' || rv.st === 'err' ? ' wait' : ' bad'}`}>
      <b>{head}</b>
      {(rv.checks ?? []).map((c, i) => <span key={i} className="krv-ck"><i className={c.ok ? 'y' : 'n'}>{c.ok ? '✓' : '✗'}</i>{c.t}</span>)}
      {(rv.notes ?? []).length > 0 && rv.st !== 'ok' && <span className="krv-notes">{rv.st === 'fixed' ? 'Замечания были: ' : 'Замечания: '}{(rv.notes ?? []).join(' · ')}</span>}
      {(rv.changed ?? []).map((c, i) => <span key={`c${i}`} className="krv-chg">Поправил {c.f}: <s>{c.from || '(пусто)'}</s> → <u>{c.to}</u></span>)}
    </div>
  );
}

function MetaNote({ x }: { x: KhItem }) {
  const m = x.meta;
  if (!m) return null;
  const w = (n: number) => (n >= 1000 ? `~${(Math.round(n / 100) * 100).toLocaleString('ru-RU')}` : String(n));
  return (
    <>
      {m.full && <p className="kh-mnote">📄 Прочитал статью целиком: {m.full.n}, {w(m.full.w)} слов.</p>}
      {!m.full && m.snip && <p className="kh-mnote snip">Только анонс из ленты: сайт источника не открылся. «{MORE}» попробует ещё раз.</p>}
      {!!m.rules?.length && <p className="kh-mnote">🧠 Применил правила: {m.rules.map((r) => r.t).join(' · ')}</p>}
    </>
  );
}

/** One news item (or «Умма за день») as the owner checks it: in «Решить» and in the room. */
/** «Пост в круг · Катиба» (14.12.2026): she writes a post about this news now, not the next morning. */
function KatibaOrder({ x }: { x: KhItem }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const title = String(x.body || '').split('\n').find((l) => l.trim())?.replace(/[*_#]/g, '').trim().slice(0, 160) || '';
  const go = async () => {
    setBusy(true);
    const link = x.srcs?.[0]?.u ? ` Источник: ${x.srcs[0].u}` : '';
    setMsg(await orderPost(`Пост в главный круг по новости Хабара: «${title}». Суть: ${String(x.body || '').slice(0, 500)}.${link} Напиши, что это значит для наших людей и куда нажать в приложении.`, 'khabar', (t) => t.t.includes(title.slice(0, 40))).catch(() => 'Нет связи. Попробуй ещё раз.'));
    setBusy(false);
  };
  return (
    <div className="kt-done kh-order">
      {msg ? <span>{msg} <a className="link-btn" href="/app/?go=katiba">Открыть Катибу ›</a></span>
        : <button type="button" className="ghost-btn" disabled={busy} onClick={() => void go()}>{busy ? 'Катиба пишет, около минуты…' : '✍ Пост в круг · Катиба'}</button>}
    </div>
  );
}

export function NewsCard({ x, reload, trust }: { x: KhItem; reload: () => void; trust?: Trust }) {
  const why = trust && (trust.lvl ?? 'ask') !== 'ask' && x.status === 'draft' ? whyAsk(x, trust) : '';
  const [before, setBefore] = useState<string | null>(null);
  const edited = () => { markEdited(x.id); if (before == null) setBefore(x.body); reload(); };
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
      else {
        if (a !== 'back') void trustLog(a, x);
        if (a === 'publish' && digest && !r.push) alert('Сводка выйдет без пуша: пуш новостей сегодня уже был или пуши выключены.');
      }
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
        <span className={`kh-tag ${digest ? 'dg' : cls}`}>{digest ? (String(x.body || '').startsWith('Главное за неделю') ? 'Главное за неделю' : 'Умма за день') : tagRu}</span>
        {x.u && <span className="kh-tag use">С пользой{x.u.country ? ` · ${KH_COUNTRY[x.u.country]?.[0] ?? x.u.country}` : ''}</span>}
        {x.status === 'held' && <span className="kh-tag hold">отложил</span>}
        <span className="kt-tm">{digest && x.at ? `выйдет в ${hm(x.at)}` : ago(x.created)}</span>
      </div>
      {x.status === 'held' && x.why && <p className="kh-why">Хабар отложил: {x.why}</p>}
      {why && <p className="kh-why kh-ask">{why}</p>}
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
      {!digest && !(fix && mode === 'self') && <MetaNote x={x} />}
      {!digest && !(fix && mode === 'self') && (x.status === 'draft' || x.status === 'held') && (x.meta?.rv ? <RvNote x={x} /> : <SeoNote x={x} />)}
      {!digest && x.status === 'draft' && !withRashid(x, trust) && x.meta?.rv?.st !== 'ok' && (x.meta?.rv || seoBad(x).length > 0) && (
        <button type="button" className="link-btn krv-send" disabled={busy} onClick={async () => {
          setBusy(true);
          const r = await khabarOp<{ reply?: string }>({ act: 'to_rashid', id: x.id }).catch(() => ({ error: 'net' } as { error: string; reply?: string }));
          setBusy(false);
          if ('error' in r && r.error) alert('Не получилось. Попробуй ещё раз.'); else { alert(r.reply || 'Отправил Рашиду.'); reload(); }
        }}>↻ Отправить Рашиду на проверку</button>
      )}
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
          {fix && (mode === 'ask' || digest) && <Fix x={x} onSaved={edited} />}
          {fix && mode === 'self' && !digest && <KhabarEditor x={x} onSaved={edited} onClose={() => setFix(false)} />}
          <div className="kt-acts">
            <button type="button" className="p" disabled={busy} onClick={() => act('publish')}>{digest ? (future ? `Утвердить (выйдет в ${hm(x.at!)})` : 'Утвердить') : 'Опубликовать'}</button>
            <button type="button" disabled={busy} onClick={() => setFix((v) => !v)}>{fix ? 'Готово' : 'Поправить'}</button>
            <button type="button" disabled={busy} onClick={() => act('skip')}>Убрать</button>
          </div>
        </>
      )}
      {before != null && !digest && before !== x.body && !fix && <EditLesson agent="khabar" before={before} after={x.body} onClose={() => setBefore(null)} />}
      {x.status === 'published' && (
        <div className="kt-done">
          <span>{x.at && Date.parse(x.at) > Date.now() ? `🕒 выйдет в ${hm(x.at)}` : `👁 ${nf(x.post?.views ?? 0)} · 🤲 ${nf(x.post?.dua ?? 0)} · ↗ ${nf(x.post?.opens ?? 0)}`}{!digest && (x.post?.views ?? 0) >= 100 && <GoodExample agent="khabar" text={x.body} stat={`${x.post?.views} просмотров, ${x.post?.dua ?? 0} дуа`} />}</span>
          <button type="button" className="link-btn" disabled={busy} onClick={() => act('unpublish')}>Снять</button>
        </div>
      )}
      {x.status === 'published' && !digest && <KatibaOrder x={x} />}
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
  const t = s?.cfg?.trust;
  // What goes out by itself is in «Выйдет само» (08.12), not here.
  // «После Рашида»: what is with Рашид now is not the owner's either (it shows in «Выйдет само» as «у Рашида»).
  return khWaiting(s).filter((x) => !goesAt(x, t) && !withRashid(x, t)).map((x) => ({
    key: `kh${x.id}`, tag: x.kind === 'digest' ? ['сводка', 'post'] : ['новость', 'post'], rank: x.kind === 'digest' ? 2 : x.tag === 'help' ? 3 : 4,
    node: <NewsCard x={x} reload={reload} trust={t} />,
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

function Skills({ s, reload }: { s: KhabarState; reload: () => void }) {
  const rules = s.cfg.rules ?? [];
  const [nu, setNu] = useState('');
  const [edit, setEdit] = useState<{ id: string; t: string } | null>(null);
  const save = async (next: KhRule[]) => { try { await khabarCfgSet({ rules: next }); reload(); } catch { alert('Не сохранилось.'); } };
  const add = async () => { const t = nu.trim(); if (!t) return; try { await khabarRemember(t, 'добавлено вручную'); setNu(''); reload(); } catch { alert('Не сохранилось.'); } };
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' }) : '');
  return (
    <div className="kh-skills">
      <div className="hq-sec"><span>Чему я научился от тебя · {rules.length}</span></div>
      {!rules.length && <p className="hq-empty">Пока ничего. Скажи Хабару в «Поправить», например: «всегда ставь флаг страны в начале заголовка», и он предложит запомнить.</p>}
      {rules.map((r) => (
        <div key={r.id} className={`kh-rule${r.on === false ? ' off' : ''}`}>
          {edit?.id === r.id ? (
            <form className="kh-rulef" onSubmit={(e) => { e.preventDefault(); const t = edit.t.trim(); if (t) void save(rules.map((x) => (x.id === r.id ? { ...x, t: t.slice(0, 240) } : x))); setEdit(null); }}>
              <textarea value={edit.t} rows={2} maxLength={240} onChange={(e) => setEdit({ id: r.id, t: e.target.value })} />
              <div><button type="submit" className="pri-btn">Сохранить</button><button type="button" className="link-btn" onClick={() => { if (confirm('Удалить это правило? Хабар перестанет так делать.')) void save(rules.filter((x) => x.id !== r.id)); setEdit(null); }}>Удалить</button></div>
            </form>
          ) : (
            <button type="button" className="kh-rulet" onClick={() => setEdit({ id: r.id, t: r.t })}>
              <b>{r.t}</b>
              <small>{[r.at ? `с ${day(r.at)}` : '', r.from ? (r.from === 'добавлено вручную' || r.from === 'от Рашида' ? r.from : `из правки «${r.from.slice(0, 30)}${r.from.length > 30 ? '…' : ''}»`) : '', `сработало ${s.st?.rule_n?.[r.id] ?? 0}`].filter(Boolean).join(' · ')}</small>
            </button>
          )}
          <button type="button" className={`uo-sw${r.on !== false ? ' on' : ''}`} aria-pressed={r.on !== false} aria-label="Включено" onClick={() => save(rules.map((x) => (x.id === r.id ? { ...x, on: x.on === false } : x)))}><i /></button>
        </div>
      ))}
      <form className="kh-ruleadd" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <input value={nu} maxLength={240} onChange={(e) => setNu(e.target.value)} placeholder="Новое правило: «пиши…», «не бери…»" />
        <button type="submit" className="pri-btn" disabled={!nu.trim() || rules.length >= 30}>Добавить</button>
      </form>
      <p className="tiny">Правила идут во все новые новости и в правки. Нажми на правило, чтобы изменить слова или удалить. До 30 правил.</p>
    </div>
  );
}

function Settings({ cfg, reload }: { cfg: KhCfg; reload: () => void }) {
  const set = async (p: KhCfg) => { try { await khabarCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const every = cfg.every ?? 4;
  const perDay = [2, 3, 4].includes(Number(cfg.per_day)) ? Number(cfg.per_day) : 3;
  return (
    <div className="hq-rules">
      <div className="hq-rule"><b>Длина пересказа</b><div className="hq-tri">{([['s', 'Коротко'], ['m', 'Обычно'], ['l', 'Подробно']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={(cfg.len ?? 'm') === k} onClick={() => set({ len: k })}>{t}</button>)}</div><small>Коротко: 1 абзац. Обычно: 2–3 абзаца. Подробно: до 4 абзацев и цифры списком.</small></div>
      <div className="hq-rule"><b>Открывать статью целиком</b><div className="hq-tri"><button type="button" aria-pressed={cfg.full !== false} onClick={() => set({ full: true })}>Да</button><button type="button" aria-pressed={cfg.full === false} onClick={() => set({ full: false })}>Только анонс</button></div><small>Для новостей, которые он берёт к тебе: пересказ из самой статьи, а не из анонса ленты.</small></div>
      <div className="hq-rule"><b>Официальные источники — всегда целиком</b><div className="hq-tri"><button type="button" aria-pressed={cfg.full_off !== false} onClick={() => set({ full_off: true })}>Да</button><button type="button" aria-pressed={cfg.full_off === false} onClick={() => set({ full_off: false })}>Нет</button></div><small>SPA, Минхадж, муфтияты. Чтение статей добавляет примерно $3–5 в месяц к ИИ Хабара.</small></div>
      <div className="hq-rule"><b>Как часто читать ленты</b><div className="hq-tri">{[2, 4, 6, 12].map((h) => <button key={h} type="button" aria-pressed={every === h} onClick={() => set({ every: h })}>{h} ч</button>)}</div><small>Ночью (23:00–06:00 по Амстердаму) не читает.</small></div>
      <div className="hq-rule"><b>Новостей в день</b><div className="hq-tri">{[2, 3, 4].map((n) => <button key={n} type="button" aria-pressed={perDay === n} onClick={() => set({ per_day: n })}>{n}</button>)}</div><small>Одна новость = русская и английская версии. Берёт только то, что касается мусульман напрямую, и к каждой пишет свой взгляд: что это значит для тебя. Сами выходят по одной, с 08:00 до 21:00, примерно через {perDay === 2 ? '5' : perDay === 4 ? '2,5' : '3,5'} ч: утром, днём и вечером.</small></div>
      <div className="hq-rule"><b>«Главное за неделю» в пятницу 19:30</b><div className="hq-tri"><button type="button" aria-pressed={cfg.digest !== false && cfg.week !== false} onClick={() => set({ digest: true, week: true })}>Собирать</button><button type="button" aria-pressed={cfg.digest === false || cfg.week === false} onClick={() => set({ week: false })}>Не надо</button></div><small>В пятницу в 18:30 собирает до 7 главных новостей недели и «Джума мубарак». Без твоего «Утвердить» не уходит.</small></div>
      <div className="hq-rule"><b>«Умма за день» каждый вечер</b><div className="hq-tri"><button type="button" aria-pressed={cfg.digest_daily === true} onClick={() => set({ digest: true, digest_daily: true })}>Собирать</button><button type="button" aria-pressed={cfg.digest_daily !== true} onClick={() => set({ digest_daily: false })}>Только неделя</button></div><small>При 2–3 новостях в день ежедневная сводка почти повторяет ленту, поэтому по умолчанию её нет.</small></div>
      <div className="hq-rule"><b>Пуши тебе о новых новостях</b><div className="hq-tri"><button type="button" aria-pressed={cfg.push !== false} onClick={() => set({ push: true })}>Да (08:00–22:00)</button><button type="button" aria-pressed={cfg.push === false} onClick={() => set({ push: false })}>Только в «Решить»</button></div><small>Людям пуш приходит только на сводку («Главное за неделю»), не чаще раза в день.</small></div>
      <div className="hq-rule"><b>Хабар работает</b><div className="hq-tri"><button type="button" aria-pressed={!cfg.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(cfg.off)} onClick={() => set({ off: true })}>Пауза</button></div></div>
    </div>
  );
}

export function AdminKhabar({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<KhabarState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'news' | 'ask' | 'skill' | 'src' | 'use' | 'cfg'>('news');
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
      : act === 'digest' ? (t === 'few' ? 'Пока мало вышедших новостей для сводки.' : t === 'have' ? 'Сводка на сегодня уже есть, она выше.' : 'Сводка готова, она выше.')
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
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'skill'} onClick={() => setView('skill')}>Навыки · {(s.cfg.rules ?? []).length}</button>
        <button type="button" aria-pressed={view === 'src'} onClick={() => setView('src')}>Источники</button>
        <button type="button" aria-pressed={view === 'use'} onClick={() => setView('use')}>Полезные темы</button>
        <button type="button" aria-pressed={view === 'cfg'} onClick={() => setView('cfg')}>Настройки</button>
      </div>
      {view === 'skill' && <><RashidInbox to="khabar" accept onAccept={reload} note="«Принять» добавит задачу в правила ниже, Хабар будет так делать в каждой новости." /><Skills s={s} reload={reload} /></>}
      {view === 'ask' && <AgentAsk agent="khabar" onRule={reload} />}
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
          <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('digest')}>{busy === 'digest' ? 'Собираю…' : 'Собрать сводку'}</button>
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
