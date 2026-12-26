// «Штаб» → Сафир → «👥 Группы» (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз).
// Rebuilt the same evening (mockup /mnt/project-files/safir-groups/v2, «Утверждаю»): two screens instead of five tabs.
// 1. the countries with their groups and the people who came; 2. a group: the product, the post, «Скопировать и открыть
// группу», «Опубликовал?», what was here. Сафир finds the groups every night; Ильгиз publishes himself.
import { hqLoad, hqPeek } from '../hqCache';
import { useEffect, useState } from 'react';
import { AiWork } from './Prog';
import { TeamFace } from './TeamFace';
import { errText } from './SafirPost';
import PRICES from '../storePrices.json';
import { META, FREE_NOW, PAY_ON, priceLabel } from '../svcStore';
import { grpCfg, grpLoad, grpOp, grpPost, grpSet, grpToday, reviewDue, reviewNote, reviewOf, type GrpRule, type GrpState } from '../safirGroups';
import {
  CFG_DEF, COUNTRIES, DAY, PRODUCTS, adOn, calmFor, countryName, donePosts, flagOf, groupStop, inSeason, joinPost, nextAt, onPause, pairStop, productOf, rankFor, TPL_VARS, tplKey, tplMay, tplVar,
  type GrpPost, type GrpRow, type TplVar,
} from '../safirGroupsRules.js';

const nf = (n: number) => Number(n || 0).toLocaleString('ru-RU');
const dm = (t: string | number) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' }).replace('.', '');
const plural = (n: number, a: string, b: string, c: string) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
const svcN = (id: string) => productOf(id)?.n || id;
const opErr = (r: { error?: string; text?: string; detail?: string }) => r.text || (r.error === 'notoken' ? 'Поиск не подключён: на сервере нет ключа Treg.' : r.error === 'nosql' ? 'Таблица ещё не запущена в базе.' : r.error === 'search' ? `Поиск не ответил: ${r.detail || ''}` : r.error === 'noai' ? 'Нет связи с моделью. Попробуй через минуту.' : errText(r));
/** Our own screens come from this very site (the test link has them before living-muslim.app does). */
const picUrl = (u: string) => u.replace(/^https:\/\/living-muslim\.app(?=\/safir-screens\/)/, '');
const NET_ERR = 'Нет связи. Попробуй ещё раз.';

const Pf = ({ p }: { p: string }) => <i className={`sfg-pf sfg-${p}`} aria-label={p === 'fb' ? 'Facebook' : 'Telegram'}>{p === 'fb' ? 'f' : 'T'}</i>;

/** The copy starts while the page has the focus, then the group opens in the same tap (as in Башир). */
async function copyOpen(text: string, url: string): Promise<boolean> {
  const cp = navigator.clipboard?.writeText(text);
  window.open(url, '_blank', 'noopener');
  try { if (!cp) throw new Error('noclip'); await cp; return true; } catch { prompt('Скопируй текст:', text); return false; }
}
async function savePic(url: string, name: string) {
  try {
    const b = await fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch { window.open(url, '_blank', 'noopener'); }
}

const CHIPS = ['Короче', 'Теплее', 'Проще словами', 'Без смайликов', 'Другое начало', 'Другой вопрос в конце'];
/** «Поправить»: in words (Сафир rewrites) or by hand. */
function FixBox({ text, ask, byHand }: { text: string; ask: (q: string) => Promise<string>; byHand: (t: string) => Promise<string> }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const [own, setOwn] = useState<string | null>(null);
  const run = async (w: string) => {
    if (!w.trim() || busy) return;
    setBusy(true); setSay('');
    const e = await ask(w.trim()).catch(() => NET_ERR);
    setBusy(false); setSay(e || 'Готово, переписал.'); if (!e) setQ('');
  };
  if (own !== null) return (
    <div className="kt-fix">
      <textarea className="sfg-own" value={own} rows={12} maxLength={5500} onChange={(e) => setOwn(e.target.value)} aria-label="Текст" />
      <div className="sfg-btns"><button type="button" className="p" disabled={!own.trim()} onClick={async () => { const e = await byHand(own).catch(() => NET_ERR); if (e) setSay(e); else { setOwn(null); setSay('Сохранил твой текст.'); } }}>Сохранить</button><button type="button" onClick={() => setOwn(null)}>Отмена</button></div>
      {say && <p className="tiny" role="status">{say}</p>}
    </div>
  );
  return (
    <div className="kt-fix">
      {busy && <AiWork steps={['Получил правку', 'Переписываю']} now={1} typical="обычно до 30 с" />}
      {say && <p className="her" role="status"><TeamFace id="safir" size={20} />{say}</p>}
      <div className="kt-chips">{CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => void run(c)}>{c}</button>)}<button type="button" disabled={busy} onClick={() => { setSay(''); setOwn(text); }}>✎ Править руками</button></div>
      <form className="hk-input" onSubmit={(e) => { e.preventDefault(); void run(q); }}>
        <textarea value={q} rows={1} maxLength={600} onChange={(e) => setQ(e.target.value)} placeholder="Что изменить…" />
        <button type="submit" className="pri-btn" disabled={busy || !q.trim()} aria-label="Отправить">➤</button>
      </form>
    </div>
  );
}

interface Ctx {
  s: GrpState; reload: () => Promise<void>; busy: string; say: (t: string) => void;
  set: (g: GrpRow, patch: Parameters<typeof grpSet>[1]) => Promise<boolean>;
  write: (g: GrpRow, svc?: string) => Promise<void>; letter: (g: GrpRow, again?: boolean) => Promise<void>;
  check: (g?: GrpRow) => Promise<void>; vote: (g: GrpRow, good: boolean, tags: string[], text: string) => Promise<boolean>;
}

/** The posts he copied and did not mark yet: kept on the device, so the question waits also after a reload. */
const ASKK = 'lm.grpCopied';
const copied = (): number[] => { try { const l = JSON.parse(localStorage.getItem(ASKK) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const setCopied = (id: number, on: boolean) => { try { localStorage.setItem(ASKK, JSON.stringify([...copied().filter((x) => x !== id), ...(on ? [id] : [])].slice(-30))); } catch { /* private mode */ } };

const draftOf = (s: GrpState, gid: number) => s.posts.find((p) => p.gid === gid && p.status === 'draft');
const NEW_DAYS = 3;
const isNew = (s: GrpState, g: GrpRow) => Date.now() - Date.parse(g.created) < NEW_DAYS * DAY && !s.posts.some((p) => p.gid === g.id);

// ---------- the ready posts: every service once, then only copy (Ильгиз 26.12.2026) ----------
const VAR_N: Record<string, string> = { ru: 'Русский', calm: 'Русский для России', en: 'Английский' };
const VAR_T: Record<string, string> = { ru: 'Для русскоязычных групп в Европе, Казахстане и других странах.', calm: 'Для групп России и русских групп без страны: спокойный рассказ без призывов, только о бесплатном.', en: 'Для англоязычных групп.' };
const tplOf = (s: GrpState, svc: string, v: TplVar) => s.st[tplKey(svc, v) as `tpl:${string}`];
const whole = (words: string, svc: string, v: TplVar, label: string) => joinPost(words, svc, { lang: v.startsWith('en') ? 'en' : 'ru', calm: v.endsWith('calm'), label }, (PRICES as Record<string, { m?: number; once?: number }>)[svc]);
function Ready({ c, back }: { c: Ctx; back: () => void }) {
  const { s } = c;
  const [v, setV] = useState<TplVar>('ru');
  const [openId, setOpenId] = useState('');
  const [mode, setMode] = useState<'' | 'fix' | 'ru'>('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState<string[]>([]);
  const [left, setLeft] = useState(0);
  const list = PRODUCTS.filter((p) => adOn(s.cfg, p.id) && tplMay(p.id, v));
  const none = list.filter((p) => p.kind === 'free' && !tplOf(s, p.id, v));
  const make = async (svc: string, again = false) => {
    setBusy((b) => [...b, svc]);
    const r = await grpOp('grp_tpl', { svc, v, again }).catch(() => ({ error: 'net', text: NET_ERR }));
    setBusy((b) => b.filter((x) => x !== svc));
    if (r.error) { c.say(opErr(r)); return false; }
    await c.reload(); return true;
  };
  /** Three at a time; stops at the first failure, the button stays for the rest. */
  const all = async () => {
    const q = none.map((p) => p.id); let bad = false;
    c.say(''); setLeft(q.length);
    await Promise.all([0, 1, 2].map(async () => { while (q.length && !bad) { const x = q.shift()!; if (await make(x)) setLeft((n) => n - 1); else bad = true; } }));
    setLeft(0);
  };
  const copy = async (svc: string, t: string) => { try { await navigator.clipboard.writeText(t); setOk(svc); setTimeout(() => setOk(''), 4000); } catch { prompt('Скопируй текст:', t); } };
  const toRu = async (svc: string) => {
    if (mode === 'ru') { setMode(''); return; }
    if (!tplOf(s, svc, v)?.ru) { setBusy((b) => [...b, svc]); const r = await grpOp<{ ru?: string }>('grp_ru', { svc }).catch(() => ({ error: 'net', text: NET_ERR, ru: '' })); setBusy((b) => b.filter((x) => x !== svc)); if (!r.ru) { c.say(opErr(r)); return; } await c.reload(); }
    setMode('ru');
  };
  const part = (kind: 'free' | 'premium') => {
    const l = list.filter((p) => p.kind === kind);
    if (!l.length) return null;
    return <><h3>{kind === 'free' ? 'Бесплатные' : `Платные${PAY_ON ? '' : ', сейчас бесплатно'}`}</h3><div className="sfg-gl">{l.map((p) => {
      const t = tplOf(s, p.id, v), on = openId === p.id && !!t, w = busy.includes(p.id), full = t ? whole(t.t, p.id, v, 'groups') : '';
      return (
        <div key={p.id} className="sfg-rd">
          <div className="sfg-g">
            <button type="button" className="nm" aria-expanded={on} disabled={!t} onClick={() => { setOpenId(on ? '' : p.id); setMode(''); }}><i className="ic">{p.ic}</i><span><b>{p.n}</b><small>{t ? `${t.t.split('\n').filter((x) => x.trim())[1] || t.t}`.slice(0, 90) + '…' : w ? 'Пишу, обычно до 30 с…' : 'Ещё не написан'}</small></span></button>
            {t ? <button type="button" className="go ready" onClick={() => void copy(p.id, full)}>{ok === p.id ? '✓ Скопировано' : 'Скопировать'}</button> : <button type="button" className="go" disabled={w || left > 0} onClick={() => void make(p.id)}>{w ? 'Пишу…' : 'Написать'}</button>}
          </div>
          {on && <div className="sfg-other">
            <div className="sfg-post one"><div className="sfg-txt">{(mode === 'ru' ? t.ru || '' : full).split('\n').map((x, i) => (x.trim() ? <p key={i} className={x.startsWith('👉') ? 'a' : undefined}>{x}</p> : <br key={i} />))}</div></div>
            <div className="sfg-btns"><button type="button" aria-pressed={mode === 'fix'} onClick={() => setMode(mode === 'fix' ? '' : 'fix')}>Поправить</button><button type="button" disabled={w} onClick={() => { setMode(''); void make(p.id, true); }}>{w ? 'Подожди…' : 'Написать заново'}</button>{v === 'en' && <button type="button" aria-pressed={mode === 'ru'} disabled={w} onClick={() => void toRu(p.id)}>{mode === 'ru' ? 'Оригинал' : 'По-русски'}</button>}</div>
            {mode === 'fix' && <FixBox text={t.t} ask={async (q) => { const r = await grpOp('grp_fix', { svc: p.id, v, ask: q }); if (r.error) return opErr(r); await c.reload(); return ''; }}
              byHand={async (x) => { const r = await grpOp('grp_tpl', { svc: p.id, v, text: x }); if (r.error) return opErr(r); await c.reload(); return ''; }} />}
          </div>}
        </div>); })}</div></>;
  };
  return (
    <div className="sfg-in">
      <button type="button" className="sfg-back" onClick={back}>‹ К странам</button>
      <h3>Готовые посты</h3>
      <p className="sfg-no">Каждый пост написан один раз и хранится здесь. В карточке группы он появляется сразу, со ссылкой этой группы: по ней видно, откуда пришли люди. Если копируешь отсюда, все переходы попадут в общую метку «groups».</p>
      <div className="sfg-chips">{TPL_VARS.map((x) => <button key={x} type="button" aria-pressed={v === x} disabled={left > 0} onClick={() => { setV(x); setOpenId(''); setMode(''); }}>{VAR_N[x]} · {PRODUCTS.filter((p) => adOn(s.cfg, p.id) && tplMay(p.id, x) && tplOf(s, p.id, x)).length}</button>)}</div>
      <p className="sfg-no">{VAR_T[v]}</p>
      {left > 0 ? <AiWork steps={['Пишу и сохраняю', `Осталось: ${left}`]} now={1} typical="обычно до 3 минут на все" />
        : none.length > 0 && <div className="sfg-vote"><div><b>Не написано бесплатных: {none.length}</b><small>Сафир напишет их один раз и сохранит</small></div><button type="button" className="g" disabled={busy.length > 0} onClick={() => void all()}>Написать все</button></div>}
      {part('free')}{part('premium')}
    </div>
  );
}

// ---------- one group: the product, the post, «Опубликовал?», what was here ----------
const FEW = { free: 5, premium: 3 };
/** The products as buttons: the best for this group first, those already here are green with the date. */
function Picker({ g, c, cur }: { g: GrpRow; c: Ctx; cur: string }) {
  const { s } = c;
  const [all, setAll] = useState('');
  const best = rankFor(g, s.posts, { ...s.cfg, free_first: 0 });
  const done = donePosts(s.posts, g.id);
  const at = (id: string) => { const i = best.indexOf(id); return i < 0 ? 99 : i; };
  const row = (kind: 'free' | 'premium') => {
    const l = PRODUCTS.filter((p) => p.kind === kind).map((p) => ({ p, why: pairStop(g, p.id, s.posts, { ...s.cfg, free_first: 0 }) }))
      .filter(({ p, why }) => why === '' || why === 'again' || p.id === cur || (why === 'nofit' && kind === 'free')) // every free one may be chosen (Ильгиз 23.12.2026)
      .sort((a, b) => Number(b.p.id === cur) - Number(a.p.id === cur) || Number(a.why === 'again') - Number(b.why === 'again') || at(a.p.id) - at(b.p.id));
    if (!l.length) return null;
    const show = all === kind ? l : l.filter((x, i) => i < FEW[kind] || x.why === 'again');
    return (
      <div className="sfg-pick"><small>{kind === 'free' ? 'Бесплатные' : `Платные${PAY_ON ? '' : ', сейчас бесплатно'}`}</small>
        <div>{show.map(({ p, why }) => {
          const was = why === 'again' ? done.find((x) => x.svc === p.id) : undefined;
          return <button key={p.id} type="button" className={was ? 'was' : ''} aria-pressed={p.id === cur} disabled={!!c.busy || !!was} title={was ? `Здесь уже был, снова можно с ${dm(Date.parse(was.done_at!) + (s.cfg.again ?? CFG_DEF.again) * DAY)}` : undefined} onClick={() => { if (p.id !== cur) void c.write(g, p.id); }}>{p.ic} {p.n}{was ? ` ✓ ${dm(was.done_at!)}` : ''}</button>;
        })}{show.length < l.length && <button type="button" className="more" onClick={() => setAll(kind)}>ещё {l.length - show.length}</button>}</div></div>);
  };
  return <>{row('free')}{row('premium')}</>;
}

function PostBox({ p, g, c, onCopy }: { p: GrpPost; g: GrpRow; c: Ctx; onCopy: () => void }) {
  const [fix, setFix] = useState(false);
  const [ru, setRu] = useState(false);
  const [ruTxt, setRuTxt] = useState(p.ru);
  const [wait, setWait] = useState(false);
  const [ok, setOk] = useState(false);
  const [noPic, setNoPic] = useState(false);
  useEffect(() => { setRuTxt(p.ru); setRu(false); }, [p.ru, p.text]);
  const showRu = async () => {
    if (ru) { setRu(false); return; }
    if (!ruTxt) {
      setWait(true);
      const r = await grpOp<{ ru?: string }>('grp_ru', { pid: p.id }).catch(() => ({ error: 'net', text: NET_ERR, ru: '' }));
      setWait(false);
      if (!r.ru) { c.say(opErr(r)); return; }
      setRuTxt(r.ru);
    }
    setRu(true);
  };
  const pic = p.shot && !noPic;
  // he changed the words here: they may become the ready text for the other groups too
  const words = c.s.st[tplKey(p.svc, tplVar(g)) as `tpl:${string}`]?.t;
  const own = words !== undefined && p.text !== whole(words, p.svc, tplVar(g), g.label);
  const keep = async () => { setWait(true); const r = await grpOp('grp_tpl', { pid: p.id }).catch(() => ({ error: 'net', text: NET_ERR })); setWait(false); if (r.error) { c.say(opErr(r)); return; } c.say(`Сохранил. Теперь это готовый пост про «${svcN(p.svc)}» для всех таких групп.`); await c.reload(); };
  return (
    <>
      <div className={`sfg-post${pic ? '' : ' one'}`}>
        <div className="sfg-txt">{(ru ? ruTxt : p.text).split('\n').map((l, i) => (l.startsWith('👉') ? <p key={i} className="a">{l}</p> : l.trim() ? <p key={i}>{l}</p> : <br key={i} />))}</div>
        {pic && <div className="sfg-pic"><img src={picUrl(p.shot)} alt={`Экран «${svcN(p.svc)}»`} onError={() => setNoPic(true)} /></div>}
      </div>
      <div className="sfg-btns main">
        <button type="button" className="p big" onClick={async () => { onCopy(); if (await copyOpen(p.text, g.url)) { setOk(true); setTimeout(() => setOk(false), 5000); } }}>{ok ? '✓ Скопировано, вставь в группе' : 'Скопировать и открыть группу'}</button>
        {pic && <button type="button" onClick={() => void savePic(picUrl(p.shot), `living-muslim-${p.svc}${p.lang === 'en' ? '-en' : ''}.${p.shot.split('.').pop()?.slice(0, 4) || 'png'}`)}>Скачать картинку</button>}
        <button type="button" aria-pressed={fix} onClick={() => setFix(!fix)}>Поправить</button>
        {p.lang === 'en' && <button type="button" aria-pressed={ru} disabled={wait} onClick={() => void showRu()}>{wait ? 'Перевожу…' : ru ? 'Оригинал' : 'По-русски'}</button>}
      </div>
      {own && <p className="sfg-no">Этот текст отличается от сохранённого. <button type="button" className="sfg-lk" disabled={wait} onClick={() => void keep()}>Сохранить его для всех групп</button></p>}
      {fix && <FixBox text={p.text} ask={async (q) => { const r = await grpOp('grp_fix', { pid: p.id, ask: q }); if (r.error) return opErr(r); await c.reload(); return ''; }}
        byHand={async (t) => { const r = await grpPost(p.id, 'text', t); if (r?.r !== 'ok') return NET_ERR; await c.reload(); return ''; }} />}
    </>
  );
}

/** «Спросить админа»: only when he wants to; while he waits for the answer no post is offered. */
function LetterBox({ g, c, onClose }: { g: GrpRow; c: Ctx; onClose: () => void }) {
  const [fix, setFix] = useState(false);
  const [ru, setRu] = useState(false);
  const [ok, setOk] = useState(false);
  return (
    <div className="sfg-other">
      <small>Письмо админу. {g.plat === 'fb' ? 'Его видно в группе: «Участники», затем «Администраторы».' : 'Его видно в списке участников группы.'}</small>
      {c.busy === `l${g.id}` ? <AiWork steps={['Смотрю, что за группа', 'Пишу письмо']} now={1} typical="обычно до 20 с" /> : g.letter
        ? <div className="sfg-post one"><div className="sfg-txt">{(ru ? g.letter_ru : g.letter).split('\n').map((l, i) => (l.trim() ? <p key={i}>{l}</p> : <br key={i} />))}</div></div>
        : <div className="sfg-btns"><button type="button" className="p" onClick={() => void c.letter(g)}>Написать письмо</button></div>}
      {g.letter && <div className="sfg-btns">
        <button type="button" className="p" onClick={async () => { if (await copyOpen(g.letter, g.url)) { setOk(true); setTimeout(() => setOk(false), 5000); } }}>{ok ? '✓ Скопировано' : 'Скопировать и открыть'}</button>
        {g.ads !== 'wait' && <button type="button" onClick={async () => { if (await c.set(g, { ads: 'wait' })) { c.say('Жду ответ вместе с тобой. Напомню через 5 дней.'); onClose(); } }}>Отправил, жду ответ</button>}
        <button type="button" aria-pressed={fix} onClick={() => setFix(!fix)}>Поправить</button>
        {g.lang === 'en' && g.letter_ru && <button type="button" aria-pressed={ru} onClick={() => setRu(!ru)}>{ru ? 'Оригинал' : 'По-русски'}</button>}
      </div>}
      {fix && <FixBox text={g.letter} ask={async (q) => { const r = await grpOp('grp_fix', { gid: g.id, ask: q }); if (r.error) return opErr(r); setRu(false); await c.reload(); return ''; }}
        byHand={async (t) => { if (!(await c.set(g, { letter: t }))) return NET_ERR; return ''; }} />}
    </div>
  );
}

function GroupEdit({ g, c, onClose }: { g: GrpRow; c: Ctx; onClose: () => void }) {
  const [f, setF] = useState({ name: g.name, country: g.country, city: g.city, lang: g.lang, people: g.people == null ? '' : String(g.people) });
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); const ok = await c.set(g, { name: f.name, country: f.country, city: f.city, lang: f.lang, people: (f.people || null) as unknown as number | null }); setBusy(false); if (ok) { c.say('Сохранил.'); onClose(); } };
  return (
    <div className="sfg-other">
      <div className="sfg-f">
        <label>Название<input value={f.name} maxLength={160} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Страна<select value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}><option value="">Без страны</option>{COUNTRIES.map(([cc, n]) => <option key={cc} value={cc}>{n}</option>)}{f.country && !COUNTRIES.some((x) => x[0] === f.country) && <option value={f.country}>{countryName(f.country)}</option>}</select></label>
        <label>Город<input value={f.city} maxLength={60} placeholder="вся страна" onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
        <label>Язык постов<select value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value as 'ru' | 'en' })}><option value="ru">Русский</option><option value="en">Английский</option></select></label>
        <label>Людей<input value={f.people} inputMode="numeric" placeholder="впиши сам" onChange={(e) => setF({ ...f, people: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></label>
      </div>
      <div className="sfg-btns"><button type="button" className="p" disabled={busy} onClick={() => void save()}>Сохранить</button><button type="button" onClick={onClose}>Отмена</button></div>
    </div>
  );
}

// ---------- does the group fit: what Сафир saw there and what Ильгиз thinks ----------
const WHY_NO = ['Другой язык', 'Не та страна', 'Одна реклама', 'Мёртвая', 'Не о мусульманах'];
const WHY_YES = ['Наш язык', 'Живое общение', 'Нужные люди', 'Хорошая страна'];
function Fit({ g, c }: { g: GrpRow; c: Ctx }) {
  const k = c.s.st.chk?.[g.k], ex = c.s.st.ex?.find((x) => x.k === g.k);
  const [form, setForm] = useState<'' | 'yes' | 'no'>('');
  const [tags, setTags] = useState<string[]>([]);
  const [t, setT] = useState('');
  const [again, setAgain] = useState(false);
  const busy = c.busy === `v${g.id}`;
  const start = (x: 'yes' | 'no') => { setForm(x); setTags([]); setT(''); };
  const send = async (good: boolean, plain = false) => { if (await c.vote(g, good, plain ? [] : tags, plain ? '' : t.trim())) { setForm(''); setAgain(false); } };
  const live = k ? [k.people ? `${nf(k.people)} ${plural(k.people, 'человек', 'человека', 'человек')}` : '', k.day ? `${nf(k.day)} ${plural(k.day, 'пост', 'поста', 'постов')} за сутки` : k.month != null ? `${nf(k.month)} ${plural(k.month, 'пост', 'поста', 'постов')} за месяц` : ''].filter(Boolean).join(', ') : '';
  const line = (ok: boolean, a: string, b: string) => (b ? <div><i>{ok ? '✅' : '⚠️'}</i><span>{a}</span><b>{b}</b></div> : null);
  return (
    <>
      {c.busy === `k${g.id}` ? <AiWork steps={['Открываю группу', 'Смотрю, кто там и о чём пишут']} now={1} typical="обычно до 40 с" />
        : k ? <div className={`sfg-chk${k.bad ? ' bad' : ''}`}>
          {k.bad && <p><b>Советую убрать:</b> {k.bad}</p>}
          {line(true, 'Страна', g.country ? [g.city, countryName(g.country)].filter(Boolean).join(', ') : 'не привязана к стране')}
          {line(/русск|англ/i.test(k.speak), 'Язык', k.speak)}{line(!/почти не пишут/.test(k.bad), 'Живая ли', live)}{line(!k.bad || /почти не пишут/.test(k.bad), 'О чём пишут', k.topic)}{line(false, 'Правила', k.care)}
          {!k.open && <small>Группа закрытая: посты видны только участникам, сужу по описанию и правилам.</small>}
        </div>
          : <p className="sfg-no">Эту группу Сафир ещё не открывал. <button type="button" className="sfg-lk" disabled={!!c.busy} onClick={() => void c.check(g)}>Открыть и проверить</button></p>}
      {ex && !again ? <p className="sfg-no">{ex.good ? '👍 Ты отметил: подходит' : '👎 Ты отметил: не подходит'}, {dm(ex.at)}. <button type="button" className="sfg-lk" onClick={() => setAgain(true)}>Изменить</button></p>
        : busy ? <AiWork steps={['Читаю твой отзыв', 'Записываю правило']} now={1} typical="обычно до 15 с" />
          : !form ? <div className="sfg-vote"><div><b>Эта группа подходит?</b><small>Твой ответ учит Сафира</small></div><button type="button" className="g" onClick={() => start('yes')}>👍 Подходит</button><button type="button" onClick={() => start('no')}>👎 Не подходит</button></div>
            : <div className={`sfg-vote form${form === 'no' ? ' no' : ''}`}>
              <b>{form === 'no' ? 'Почему не подходит?' : 'Чем она хороша?'}</b>
              <div className="sfg-tags">{(form === 'no' ? WHY_NO : WHY_YES).map((x) => <button key={x} type="button" aria-pressed={tags.includes(x)} onClick={() => setTags(tags.includes(x) ? tags.filter((y) => y !== x) : [...tags, x])}>{x}</button>)}</div>
              <textarea className="sfg-own" rows={2} maxLength={500} value={t} onChange={(e) => setT(e.target.value)} aria-label="Комментарий для Сафира" placeholder={form === 'no' ? 'Напиши своими словами, например: одни турфирмы, по-английски никто не пишет' : 'Напиши своими словами, например: живут в одном городе, спокойно общаются'} />
              <div className="sfg-btns"><button type="button" className="p" disabled={!tags.length && !t.trim()} onClick={() => void send(form === 'yes')}>{form === 'no' ? 'Убрать и запомнить' : 'Запомнить'}</button><button type="button" onClick={() => void send(form === 'yes', true)}>{form === 'no' ? 'Просто убрать' : 'Без комментария'}</button><button type="button" onClick={() => setForm('')}>Отмена</button></div>
            </div>}
    </>
  );
}

/** A rule in words: right after his comment («Сафир понял так») and in the list. */
function RuleEdit({ x, c, done }: { x: GrpRule | null; c: Ctx; done: (r?: GrpRule) => void }) {
  const [t, setT] = useState(x?.t || '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await grpOp<{ rule?: GrpRule }>('grp_rule', { id: x?.id || '', text: t.trim() }).catch(() => ({ error: 'net', text: NET_ERR, rule: undefined }));
    setBusy(false);
    if (r.error) { c.say(opErr(r)); return; }
    await c.reload(); done(r.rule);
  };
  return <div className="sfg-re"><textarea className="sfg-own" rows={2} maxLength={200} value={t} onChange={(e) => setT(e.target.value)} aria-label="Правило" placeholder="Например: больше групп для сестёр" /><div className="sfg-btns"><button type="button" className="p" disabled={busy || !t.trim()} onClick={() => void save()}>{busy ? 'Записываю…' : 'Сохранить'}</button><button type="button" disabled={busy} onClick={() => done()}>Отмена</button></div></div>;
}
function Lesson({ x, c, close, set }: { x: GrpRule; c: Ctx; close: () => void; set: (r: GrpRule) => void }) {
  const [ed, setEd] = useState(false);
  return (
    <div className="sfg-les" role="status"><b>Сафир понял так:</b>
      {ed ? <RuleEdit x={x} c={c} done={(r) => { setEd(false); if (r) set(r); }} /> : <><p>{x.t}</p><div className="sfg-btns"><button type="button" className="g" onClick={() => { close(); if (!x.good) void c.check(); }}>Верно</button><button type="button" onClick={() => setEd(true)}>Поправить</button></div>
        {!x.good && <small>После «Верно» перепроверю по этому правилу группы, которые уже в списке.</small>}</>}
    </div>
  );
}
function Rules({ c, back }: { c: Ctx; back: () => void }) {
  const [ed, setEd] = useState<string | null>(null);
  const l = [...(c.s.st.rules || [])].reverse();
  const ex = c.s.st.ex || [], yes = ex.filter((x) => x.good).length;
  const away = async (x: GrpRule) => { if (!confirm(`Убрать правило «${x.t}»?`)) return; const r = await grpOp('grp_rule', { id: x.id }).catch(() => ({ error: 'net', text: NET_ERR })); if (r.error) c.say(opErr(r)); else { c.say('Убрал правило.'); await c.reload(); } };
  return (
    <div className="sfg-in">
      <button type="button" className="sfg-back" onClick={back}>‹ К странам</button>
      <div className="sfg-top"><h3>Чему научился Сафир</h3><span><button type="button" className="sfg-lk" onClick={() => setEd('')}>＋ Добавить правило</button></span></div>
      {ed === '' && <RuleEdit x={null} c={c} done={(r) => { setEd(null); if (r) c.say('Запомнил. Учту в следующем поиске.'); }} />}
      <div className="sfg-gl">
        {l.map((x) => (ed === x.id ? <RuleEdit key={x.id} x={x} c={c} done={() => setEd(null)} /> : <div key={x.id} className="sfg-rule"><i>{x.good ? '👍' : '👎'}</i><div>{x.t}<small>{x.from ? `из отзыва о «${x.from}», ` : 'ты написал сам, '}{dm(x.at)}</small></div><button type="button" className="sfg-lk" onClick={() => setEd(x.id)}>Поправить</button><button type="button" className="sfg-lk" onClick={() => void away(x)}>Убрать</button></div>))}
        {['Пишут не по-русски и не по-английски', 'Одна реклама: турфирмы, магазины, услуги', 'Почти никто не пишет', 'Политика, вражда, крайние взгляды'].map((x) => <div key={x} className="sfg-rule"><i>👎</i><div>{x}<small>не беру, стоит с самого начала</small></div></div>)}
      </div>
      <p className="sfg-no">Сафир читает эти правила перед каждым поиском{ex.length ? `, вместе с твоими отзывами: подходит ${yes}, не подходит ${ex.length - yes}` : ''}.</p>
      <div className="sfg-btns"><button type="button" disabled={!!c.busy} onClick={() => void c.check()}>Перепроверить все группы</button></div>
    </div>
  );
}

function Group({ g, c, back }: { g: GrpRow; c: Ctx; back: () => void }) {
  const { s } = c;
  const p = draftOf(s, g.id);
  const [more, setMore] = useState<'' | 'edit' | 'letter'>('');
  const [ask, setAsk] = useState(() => !!p && copied().includes(p.id));
  const [fail, setFail] = useState(false);
  const [wait, setWait] = useState(false);
  useEffect(() => { setAsk(!!p && copied().includes(p.id)); setFail(false); }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = groupStop(g);
  const done = donePosts(s.posts, g.id);
  const next = nextAt(g, s.posts, s.cfg);
  const rev = reviewOf(s, g);
  const writing = c.busy === `w${g.id}`;
  const best = !p ? rankFor(g, s.posts, s.cfg)[0] : '';
  const forget = () => { if (p) setCopied(p.id, false); setAsk(false); setFail(false); };
  const publish = async (review = false) => {
    if (!p) return;
    setWait(true);
    // the note first: if the second call fails, the post is still a draft and the question stays
    if (review && !(await c.set(g, { note: reviewNote(p.id) }))) { setWait(false); return; }
    const r = await grpPost(p.id, 'done').catch(() => null);
    setWait(false);
    if (r?.r !== 'ok') { c.say(NET_ERR); return; }
    setCopied(p.id, false);
    c.say(review ? 'Отметил: админ рассматривает. Переходы уже считаю, когда появятся, подскажу.' : `Отметил «${svcN(p.svc)}». Переходы появятся здесь и рядом с группой.`);
    await c.reload();
  };
  const refused = async (never: boolean) => {
    if (!rev) return;
    setWait(true);
    const r = await grpPost(rev.id, 'back').catch(() => null);
    if (r?.r === 'ok' && await c.set(g, { note: '', ...(never ? { ads: 'no' as const, ads_why: 'реклама запрещена' } : {}) })) c.say(never ? 'Понял, эту группу больше не предлагаю.' : 'Вернул пост. Можно поправить текст или выбрать другой продукт.');
    else c.say(NET_ERR);
    setWait(false); setFail(false);
  };
  const undo = async (x: GrpPost) => { const r = await grpPost(x.id, 'back').catch(() => null); c.say(r?.r === 'ok' ? 'Вернул пост.' : r?.r === 'busy' ? 'В этой группе уже есть другой готовый пост.' : NET_ERR); if (r?.r === 'ok') await c.reload(); };
  const open = <a className="sfg-lk" href={g.url} target="_blank" rel="noopener noreferrer">Открыть группу ↗</a>;
  return (
    <div className="sfg-pane">
      <button type="button" className="sfg-back" onClick={back}>‹ {g.country ? countryName(g.country) : 'Без страны'}</button>
      <div className="sfg-gh"><Pf p={g.plat} /><b>{g.name}</b>{open}</div>
      {!ask && !rev && stop !== 'ru' && <Fit g={g} c={c} />}
      {ask && p && <div className="sfg-ask">
        {fail ? <><div><b>Что случилось?</b></div><button type="button" onClick={async () => { forget(); if (await c.set(g, { ads: 'no', ads_why: 'реклама запрещена' })) c.say('Понял, эту группу больше не предлагаю.'); }}>Там нельзя рекламу</button><button type="button" onClick={forget}>Попробую позже</button></>
          : <><div><b>Опубликовал в этой группе?</b><small>Отметь, и я начну считать переходы</small></div><button type="button" className="g" disabled={wait} onClick={() => void publish()}>Да, опубликовал</button><button type="button" disabled={wait} onClick={() => void publish(true)}>На рассмотрении</button><button type="button" onClick={() => setFail(true)}>Не получилось</button></>}
      </div>}
      {rev && <div className="sfg-ask wait">
        {fail ? <><div><b>Почему отклонили?</b></div><button type="button" disabled={wait} onClick={() => void refused(true)}>Там нельзя рекламу</button><button type="button" disabled={wait} onClick={() => void refused(false)}>Попробую другой пост</button></>
          : <><div><b>{rev.clicks > 0 ? `Похоже, пост вышел: уже ${nf(rev.clicks)} ${plural(rev.clicks, 'переход', 'перехода', 'переходов')}` : 'Админ рассматривает пост'}</b><small>{productOf(rev.svc)?.ic} {svcN(rev.svc)}, отправлен {dm(rev.done_at!)}</small></div>
            <button type="button" className="g" disabled={wait} onClick={async () => { if (await c.set(g, { note: '' })) c.say('Отлично, отметил: пост вышел.'); }}>Пост вышел</button><button type="button" onClick={() => setFail(true)}>Отклонили</button></>}
      </div>}
      {stop === 'ru' && <div className="sfg-warn">Telegram-группа из России: посты туда не готовим, реклама в Telegram там под запретом с 1 января 2027.</div>}
      {stop === 'ads_no' && <div className="sfg-warn">В этой группе {g.ads_why ? `реклама запрещена: «${g.ads_why}»` : 'админ отказал'}. <button type="button" className="sfg-lk" onClick={() => void c.set(g, { ads: 'ask' })}>Всё-таки можно</button></div>}
      {stop === 'ru_no' && <div className="sfg-warn">Ты решил не писать в эту группу. <button type="button" className="sfg-lk" onClick={() => void c.set(g, { ru_ok: true })}>Всё-таки пишем</button></div>}
      {stop === 'ru_ask' && <div className="sfg-warn"><b>Писать ли туда?</b> Группа на русском и без страны, в ней может быть много людей из России. С 1 января 2027 реклама в Telegram там запрещена. Загляни в группу и реши.
        <div className="sfg-btns"><button type="button" className="p" onClick={() => void c.set(g, { ru_ok: true })}>Можно писать</button><button type="button" onClick={() => void c.set(g, { ru_ok: false })}>Не пишем</button></div></div>}
      {stop === 'ads' && <div className="sfg-warn"><b>Ждём ответ админа</b>{g.asked_at ? ` с ${dm(g.asked_at)}` : ''}.
        <div className="sfg-btns"><button type="button" className="g" onClick={() => void c.set(g, { ads: 'ok' })}>Разрешил</button><button type="button" onClick={() => void c.set(g, { ads: 'no' })}>Отказал</button><button type="button" onClick={() => void c.set(g, { ads: 'ask' })}>Публикуем без ответа</button></div></div>}
      {!stop && !rev && <>
        {calmFor(g) && <p className="sfg-no">{g.country ? 'Группа из России' : 'Группа на русском, в ней могут быть люди из России'}: пишу только о бесплатном, спокойно, без призывов. Реклама в Facebook там запрещена.{!g.country && <> <button type="button" className="sfg-lk" onClick={() => void c.set(g, { ru_ok: true })}>Она не из России</button></>}</p>}
        <Picker g={g} c={c} cur={p?.svc || ''} />
        {writing ? <AiWork steps={['Беру готовый пост', 'Если его ещё нет, пишу и сохраняю']} now={1} typical="готовый сразу, новый до 30 с" />
          : p ? <PostBox key={p.id} p={p} g={g} c={c} onCopy={() => { setCopied(p.id, true); setAsk(true); setFail(false); }} />
            : <div className="sfg-empty"><TeamFace id="safir" size={46} />{best ? <><b>Выбери продукт, и здесь будет готовый пост</b><p>Для этой группы советую «{svcN(best)}».</p><div className="sfg-btns"><button type="button" className="p" disabled={!!c.busy} onClick={() => void c.write(g, best)}>Пост про «{svcN(best)}»</button></div></> : <b>Все подходящие продукты здесь уже были</b>}</div>}
        {next > Date.now() && done[0] && <p className="sfg-no">Прошлый пост здесь был {dm(done[0].done_at!)}. Следующий лучше с {dm(next)}, чтобы не надоесть людям.</p>}
        {p && !done.length && g.ads === 'ask' && <p className="sfg-no">Первый раз загляни в правила группы: в некоторых реклама запрещена.</p>}
      </>}
      {done.length > 0 && <div className="sfg-hist"><h3>Что здесь уже было</h3>
        <table className="sfg-sum"><thead><tr><th>Дата</th><th>Продукт</th><th>Переходы</th></tr></thead><tbody>{done.map((x) => <tr key={x.id}><td>{dm(x.done_at!)}</td><td>{productOf(x.svc)?.ic} {svcN(x.svc)}{x.id === rev?.id ? <small className="sfg-rv">на рассмотрении</small> : Date.now() - Date.parse(x.done_at!) < 2 * DAY && !p && <> <button type="button" className="sfg-lk" onClick={() => void undo(x)}>Вернуть</button></>}</td><td><b>{nf(x.clicks)}</b></td></tr>)}</tbody></table>
        <p className="sfg-no">За 30 дней по ссылкам этой группы пришло {nf(g.clicks)}, открыли само приложение {nf(g.opened)}.</p></div>}
      <div className="sfg-btns s sfg-more">
        {!stop && !rev && g.ads === 'ask' && <button type="button" aria-pressed={more === 'letter'} disabled={!!c.busy && c.busy !== `l${g.id}`} onClick={() => { if (more === 'letter') { setMore(''); return; } setMore('letter'); if (!g.letter) void c.letter(g); }}>Спросить админа</button>}
        <button type="button" aria-pressed={more === 'edit'} onClick={() => setMore(more === 'edit' ? '' : 'edit')}>Изменить данные</button>
        <button type="button" onClick={async () => { if (confirm(`Скрыть «${g.name}»? Сафир больше не предложит эту группу.`) && await c.set(g, { status: 'no' })) { back(); c.say(`Скрыл «${g.name}».`); } }}>Скрыть группу</button>
      </div>
      {more === 'letter' && <LetterBox g={g} c={c} onClose={() => setMore('')} />}
      {more === 'edit' && <GroupEdit g={g} c={c} onClose={() => setMore('')} />}
    </div>
  );
}

// ---------- the countries and their groups ----------
function AddBox({ c, added }: { c: Ctx; added: (id: number, cc: string) => void }) {
  const [u, setU] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!u.trim() || busy) return;
    setBusy(true); c.say('');
    const r = await grpOp<{ id?: number; name?: string; country?: string; paused?: boolean }>('grp_add', { url: u.trim() });
    setBusy(false);
    if (r.error) { c.say(opErr(r)); return; }
    setU('');
    await c.reload();
    added(r.paused ? 0 : r.id || 0, r.country || '');
    c.say(r.paused ? `Добавил «${r.name}». Это Telegram-группа России: она в списке, посты туда не готовим.` : `Добавил «${r.name}».`);
  };
  return <form className="sfg-add" onSubmit={(e) => { e.preventDefault(); void go(); }}><input value={u} onChange={(e) => setU(e.target.value)} maxLength={300} placeholder="Ссылка на группу" aria-label="Ссылка на группу" inputMode="url" /><button type="submit" disabled={busy || !u.trim()}>{busy ? 'Смотрю…' : 'Добавить'}</button></form>;
}

function Home({ c, cc, setCc, open, find, finding, settings, rules, ready }: { c: Ctx; cc: string; setCc: (x: string) => void; open: (g: GrpRow) => void; find: () => void; finding: boolean; settings: () => void; rules: () => void; ready: () => void }) {
  const { s } = c;
  const [add, setAdd] = useState(false);
  const cfgCc = s.cfg.cc ?? CFG_DEF.cc;
  const of = (x: string) => s.groups.filter((g) => g.country === x);
  const tiles = tilesOf(s);
  const wrote = (gs: GrpRow[]) => gs.some((g) => s.posts.some((p) => p.gid === g.id && p.status === 'done'));
  const setCountries = async (l: string[], t: string) => { const r = await grpCfg({ cc: l }).catch(() => null); if (!r) { c.say(NET_ERR); return; } c.say(t); await c.reload(); };
  const top = topOf(s);
  const star = async (x: string) => { const on = !top.includes(x); const r = await grpOp('grp_top', { cc: x, on }).catch(() => ({ error: 'net', text: NET_ERR })); if (r.error) { c.say(opErr(r)); return; } c.say(on ? `${countryName(x)} теперь в приоритете: здесь ищу в первую очередь.` : `${countryName(x)}: ищу в обычном порядке.`); await c.reload(); };
  const blind = s.groups.filter((g) => !onPause(g) && !s.st.chk?.[g.k]).length;
  const asked = copied();
  // what to do first: copied and not marked, a post that is ready, the rest by how good the group is
  const bad = (g: GrpRow) => s.st.chk?.[g.k]?.bad || '';
  const w = (g: GrpRow) => { if (bad(g) && !reviewOf(s, g)) return -1; const d = draftOf(s, g.id); const st = groupStop(g); const rv = reviewOf(s, g); return st && st !== 'ru_ask' ? -1 : rv ? (reviewDue(rv) ? 3 : 1) : d && asked.includes(d.id) ? 3 : d ? 2 : g.clicks ? 1 : 0; };
  const rows = of(cc).sort((a, b) => w(b) - w(a) || b.clicks - a.clicks || b.rank - a.rank);
  const noCc = cc === 'RU' ? s.groups.filter((g) => !g.country && g.lang === 'ru').length : 0;
  const month = s.posts.filter((p) => p.status === 'done' && Date.parse(p.done_at!) > Date.now() - 30 * DAY && !s.groups.some((g) => reviewOf(s, g)?.id === p.id)).length;
  const sum = (k: 'clicks' | 'opened') => s.groups.reduce((n, g) => n + g[k], 0);
  const adv = advice(s);
  const line = (g: GrpRow) => {
    const stop = groupStop(g), last = donePosts(s.posts, g.id)[0], d = draftOf(s, g.id);
    if (stop === 'ads_no') return 'Реклама там запрещена';
    if (stop === 'ads') return `Ждём ответ админа${g.asked_at ? ` с ${dm(g.asked_at)}` : ''}`;
    if (stop === 'ru_no') return 'Туда не пишем';
    if (d && asked.includes(d.id)) return `Пост про «${svcN(d.svc)}» скопирован. Опубликовал?`;
    const rv = reviewOf(s, g);
    if (rv) return `${productOf(rv.svc)?.ic || ''} ${svcN(rv.svc)}: ${rv.clicks > 0 ? 'похоже, пост вышел' : `админ рассматривает с ${dm(rv.done_at!)}`}`;
    if (bad(g)) return `Советую убрать: ${bad(g)}`;
    if (last) return `Прошлый пост: ${productOf(last.svc)?.ic || ''} ${svcN(last.svc)}, ${dm(last.done_at!)}`;
    return `${g.about ? `${g.about.replace(/\.$/, '')}. ` : ''}Ещё не публиковали`;
  };
  return (
    <div className="sfg-in">
      <div className="sfg-top"><h3>Группы по странам</h3><span><button type="button" className="sfg-lk" disabled={finding} onClick={find}>{finding ? 'Ищу, около минуты…' : '🔎 Найти ещё группы'}</button><button type="button" className="sfg-lk" onClick={ready}>📋 Готовые посты</button><button type="button" className="sfg-lk" onClick={rules}>🎓 Правила поиска</button><button type="button" className="sfg-lk" onClick={settings}>⚙ Настройки</button></span></div>
      {month > 0 && <p className="sfg-no">За 30 дней: {month} {plural(month, 'пост', 'поста', 'постов')}, {nf(sum('clicks'))} {plural(sum('clicks'), 'переход', 'перехода', 'переходов')}, открыли приложение {nf(sum('opened'))}.{adv.svc || adv.top ? ` ${adv.t}` : ''}</p>}
      <div className="sfg-cc">
        {tiles.map((x) => { const l = of(x), n = l.reduce((k, g) => k + g.clicks, 0); return (
          <button key={x || '-'} type="button" aria-pressed={cc === x && !add} onClick={() => { setCc(x); setAdd(false); }}><i>{x ? flagOf(x) : '🌍'}{top.includes(x) && <span aria-label="приоритет"> ⭐</span>}</i><b>{x === 'GB' ? 'Британия' : x ? countryName(x) : 'Без страны'}</b>
            <small>{l.length ? `${l.length} ${plural(l.length, 'группа', 'группы', 'групп')}` : 'пока нет групп'}</small><small>{n ? `${nf(n)} ${plural(n, 'переход', 'перехода', 'переходов')}` : l.length ? (wrote(l) ? '0 переходов' : 'ещё не писали') : 'ищу 2 раза в день'}</small></button>); })}
        <button type="button" className="add" aria-pressed={add} onClick={() => setAdd(!add)}><i>＋</i><b>Добавить</b><small>страну или свою ссылку</small></button>
      </div>
      {c.busy === 'k0' ? <AiWork steps={['Открываю каждую группу', 'Проверяю по правилам']} now={1} typical="обычно до минуты" />
        : blind > 0 && <div className="sfg-vote"><div><b>{blind} {plural(blind, 'группа ещё не проверена', 'группы ещё не проверены', 'групп ещё не проверены')}</b><small>Сафир откроет их и скажет, какие не подходят</small></div><button type="button" disabled={!!c.busy} onClick={() => void c.check()}>Проверить сейчас</button></div>}
      {!add && !!cc && cfgCc.includes(cc) && <div className="sfg-star"><button type="button" aria-pressed={top.includes(cc)} onClick={() => void star(cc)}>{top.includes(cc) ? '⭐ В приоритете' : '☆ Сделать приоритетной'}</button><small>{top.includes(cc) ? 'Сафир ищет здесь в первую очередь' : top.length ? `Сейчас в приоритете: ${top.map(countryName).join(', ')}` : 'В приоритетных странах Сафир ищет в первую очередь'}</small></div>}
      {add && <div className="sfg-other"><small>Нашёл группу сам? Вставь ссылку, Сафир разберёт её:</small><AddBox c={c} added={(id, x) => { setAdd(false); setCc(x); const g = id ? { id } as GrpRow : null; if (g) open(g); }} />
        <small>В каких странах искать:</small><div className="kt-chips">{COUNTRIES.map(([x, n]) => { const on = cfgCc.includes(x); return <button key={x} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => { if (on && cfgCc.length === 1) return; void setCountries(on ? cfgCc.filter((y) => y !== x) : [...cfgCc, x], on ? `${n}: больше не ищу.` : `${n}: добавил, поищу в следующий раз.`); }}>{flagOf(x)} {n}</button>; })}</div></div>}
      {!add && cc === 'RU' && <div className="sfg-warn">Сюда пишем только в Facebook и только о бесплатных сервисах: спокойный рассказ без призывов и цен, потому что реклама в Facebook в России запрещена.{noCc > 0 && <> Ещё {noCc} {plural(noCc, 'группа', 'группы', 'групп')} на русском без страны. <button type="button" className="sfg-lk" onClick={() => setCc('')}>Показать</button></>}</div>}
      {!add && <div className="sfg-gl">{rows.map((g) => {
        const stop = groupStop(g), d = draftOf(s, g.id), rv = reviewOf(s, g);
        return (
          <div key={g.id} className={`sfg-g${stop && stop !== 'ru_ask' ? ' off' : ''}`}>
            <button type="button" className="nm" onClick={() => open(g)}><Pf p={g.plat} /><span><b>{g.name}</b>{bad(g) ? <em className="no">не подходит?</em> : isNew(s, g) && <em>новая</em>}<small>{line(g)}</small><small>{[g.city, g.people ? `${nf(g.people)} чел.` : '', spoken(s, g)].filter(Boolean).join(' · ')}</small></span></button>
            {(g.clicks > 0 || donePosts(s.posts, g.id).length > 0) && <span className="n"><b>{nf(g.clicks)}</b>{plural(g.clicks, 'переход', 'перехода', 'переходов')}</span>}
            {(!stop || stop === 'ru_ask') && <button type="button" className={`go${bad(g) && !rv ? ' wait' : rv ? (reviewDue(rv) ? ' ready' : ' wait') : d ? ' ready' : ''}`} onClick={() => open(g)}>{bad(g) && !rv ? 'Посмотреть' : rv ? (reviewDue(rv) ? 'Проверить' : 'Рассматривают') : d && asked.includes(d.id) ? 'Отметить' : d ? 'Пост готов' : 'Выбрать пост'}</button>}
          </div>); })}
        {!rows.length && <p className="hq-empty">{s.groups.length ? 'Здесь пока нет групп. Сафир ищет дважды в день.' : 'Групп пока нет. Нажми «Найти ещё группы», и Сафир поищет прямо сейчас.'}</p>}</div>}
      {s.st.find_at && <p className="sfg-no">Сафир ищет новые группы дважды в день. Последний поиск {dm(s.st.find_at)}: {s.st.find_err ? 'не получился' : `просмотрел ${nf(s.st.read || 0)}, подошло ${nf(s.st.found || 0)}`}.</p>}
    </div>
  );
}

function Products({ c }: { c: Ctx }) {
  const { s } = c;
  const [k, setK] = useState<'' | 'free' | 'premium'>('');
  const n = (x: string) => PRODUCTS.filter((p) => p.kind === x).length;
  const toggle = async (id: string, on: boolean) => { const r = await grpCfg({ svc: { [id]: on } }).catch(() => null); if (!r) { c.say(NET_ERR); return; } c.say(on ? `«${svcN(id)}»: рекламируем.` : `«${svcN(id)}»: больше не предлагаю.`); await c.reload(); };
  return (
    <div className="sfg-in">
      <div className="sfg-chips">{([['', `Все · ${PRODUCTS.length}`], ['free', `Бесплатные · ${n('free')}`], ['premium', `Платные · ${n('premium')}`]] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={k === v} onClick={() => setK(v)}>{t}</button>)}</div>
      <div className="sfg-tbl prod" role="table">
        <div className="h" role="row"><span>Продукт</span><span>Цена</span><span>Кому подходит</span><span>Где особенно полезен</span><span>Страница</span><span>Был в группах</span><span>Рекламируем</span></div>
        {PRODUCTS.filter((p) => !k || p.kind === k).map((p) => { const on = adOn(s.cfg, p.id); const was = new Set(s.posts.filter((x) => x.status === 'done' && x.svc === p.id).map((x) => x.gid)).size; return (
          <div key={p.id} className={`rw${on ? '' : ' sfg-dim'}`}><div className="r" role="row">
            <span className="nm"><b>{p.ic} {p.n}</b></span>
            <span data-l="Цена"><span className={`sfg-tag ${p.kind === 'free' ? 'ok' : 'ask'}`}>{p.kind === 'free' ? 'бесплатно' : PAY_ON ? priceLabel(META[p.id]?.price) : FREE_NOW()}</span></span>
            <span data-l="Кому">{p.who}</span><span data-l="Где">{p.where}{!inSeason(p.id) && <small>сейчас не сезон</small>}</span>
            <span data-l="Страница">{p.path ? <a href={`https://living-muslim.app${p.path}`} target="_blank" rel="noopener noreferrer">{p.path}</a> : <small>своей нет, ведём на /services</small>}</span>
            <span data-l="Был в группах">{was}</span>
            <span data-l="Рекламируем"><button type="button" role="switch" aria-checked={on} aria-label={`Рекламировать «${p.n}»`} className="sfg-sw" onClick={() => void toggle(p.id, !on)}><i /></button></span>
          </div></div>); })}
      </div>
      <p className="tiny">Список и цены берутся из магазина «Сервисы».</p>
    </div>
  );
}

function Num({ v, set, a, b }: { v: number; set: (n: number) => void; a: number; b: number }) {
  return <span className="sfg-num"><button type="button" aria-label="Меньше" disabled={v <= a} onClick={() => set(v - (v > 30 ? 10 : 1))}>−</button><b>{v}</b><button type="button" aria-label="Больше" disabled={v >= b} onClick={() => set(v + (v >= 30 ? 10 : 1))}>+</button></span>;
}


function Settings({ c, back }: { c: Ctx; back: () => void }) {
  const cfg = { ...CFG_DEF, ...c.s.cfg };
  const set = async (p: { pause?: number; again?: number; day_max?: number }) => { const r = await grpCfg(p).catch(() => null); if (!r) c.say(NET_ERR); else await c.reload(); };
  return (
    <div className="sfg-in">
      <button type="button" className="sfg-back" onClick={back}>‹ К странам</button>
      <h3>Настройки</h3>
      <div className="sfg-set">
        <span>Пауза между постами в одной группе <Num v={cfg.pause} a={1} b={90} set={(n) => void set({ pause: n })} /> {plural(cfg.pause, 'день', 'дня', 'дней')}</span>
        <span>Тот же продукт снова через <Num v={cfg.again} a={10} b={360} set={(n) => void set({ again: Math.max(10, n) })} /> {plural(cfg.again, 'день', 'дня', 'дней')}</span>
        <span>Сафир сам готовит утром до <Num v={cfg.day_max} a={1} b={10} set={(n) => void set({ day_max: n })} /> {plural(cfg.day_max, 'поста', 'постов', 'постов')}</span>
      </div>
      <h3>Наши продукты</h3>
      <Products c={c} />
    </div>
  );
}

/** The countries on the screen: his ⭐ ones first, then with groups, then those Сафир searches. */
const topOf = (s: GrpState) => (s.st.top || []).filter((x) => (s.cfg.cc ?? CFG_DEF.cc).includes(x));
export function tilesOf(s: GrpState): string[] {
  const top = topOf(s), up = (l: string[]) => [...l.filter((x) => top.includes(x)), ...l.filter((x) => !top.includes(x))];
  return up(tilesIn(s));
}
function tilesIn(s: GrpState): string[] {
  const n = (x: string) => s.groups.filter((g) => g.country === x).length;
  const have = [...new Set(s.groups.map((g) => g.country))].filter(Boolean).sort((a, b) => n(b) - n(a));
  return [...have, ...(n('') ? [''] : []), ...(s.cfg.cc ?? CFG_DEF.cc).filter((x) => !have.includes(x))];
}

/** One advice from the numbers, no model: the service that brings most people per post, and a country without it. */
export function advice(s: GrpState): { t: string; gid?: number; svc?: string; top?: string } {
  const by: Record<string, { n: number; c: number }> = {};
  for (const p of s.posts) if (p.status === 'done') { const o = (by[p.svc] ??= { n: 0, c: 0 }); o.n++; o.c += p.clicks; }
  const top = Object.entries(by).filter(([, o]) => o.c > 0).sort((a, b) => b[1].c / b[1].n - a[1].c / a[1].n)[0];
  if (!top || Object.values(by).reduce((n, o) => n + o.n, 0) < 3) return { t: 'Пока мало постов, чтобы сравнивать. Совет появится после трёх.' };
  const [id, o] = top;
  const g = s.groups.find((x) => !groupStop(x) && !pairStop(x, id, s.posts, s.cfg) && !s.posts.some((p) => p.gid === x.id && p.status === 'draft'));
  return { t: `Лучше всего заходит «${svcN(id)}»: в среднем ${nf(Math.round(o.c / o.n))} ${plural(Math.round(o.c / o.n), 'переход', 'перехода', 'переходов')} с поста.${g ? ` Попробовать в «${g.name}»?` : ''}`, top: id, ...(g ? { gid: g.id, svc: id } : {}) };
}

/** The language of the group as Сафир saw it: he may have opened it and found neither Russian nor English. */
export function spoken(s: GrpState, g: GrpState['groups'][number]) {
  const l = s.st.chk?.[g.k]?.speak;
  if (l && /, пост на русском$/.test(l)) return `язык: ${l}`;
  return l && !/русск|англ/i.test(l) ? `язык: ${l}` : g.lang === 'en' ? 'по-английски' : 'по-русски';
}

/** The state of «Группы»: loaded by the room, so that the tab can show its number. */
export function useGroups() {
  const [s, setS] = useState<GrpState | null>(() => hqPeek<GrpState>('grp'));
  const [err, setErr] = useState('');
  const reload = async (force = true) => { try { setS(await hqLoad('grp', grpLoad, force)); setErr(''); } catch (e) { setErr(String((e as Error).message) === 'nosql' ? 'nosql' : 'net'); } };
  useEffect(() => { void reload(false); }, []);
  return { s, err, reload, n: grpToday(s).n };
}

const CCK = 'lm.grpCc';
export function SafirGroups({ g }: { g: ReturnType<typeof useGroups> }) {
  const { s, err, reload } = g;
  const [gid, setGid] = useState(0);
  const [set, setSet] = useState<'' | 'set' | 'rules' | 'ready'>('');
  const [les, setLes] = useState<GrpRule | null>(null);
  const [cc, setCcRaw] = useState<string | null>(() => { try { return sessionStorage.getItem(CCK); } catch { return null; } });
  const [busy, setBusy] = useState('');
  const [finding, setFinding] = useState(false);
  const [msg, setMsg] = useState('');
  if (err === 'nosql') return <p className="tiny hk-warn">«Группам» нужна своя таблица: запусти supabase/safir-groups.sql в Supabase.</p>;
  if (!s) return err ? <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={() => void reload()}>Ещё раз</button></p> : <p className="tiny">Загружаю…</p>;
  const setCc = (x: string) => { setCcRaw(x); setMsg(''); try { sessionStorage.setItem(CCK, x); } catch { /* private mode */ } };
  const top = () => setTimeout(() => document.querySelector('.sfg')?.scrollIntoView({ block: 'start' }), 30);
  const tiles = tilesOf(s);
  const cur = s.groups.find((x) => x.id === gid);
  const c: Ctx = {
    s, reload, busy, say: setMsg,
    // a found group becomes his with the first touch (the base keeps posts only of groups with the status in)
    set: async (x, patch) => {
      const r = await grpSet(x.id, { ...(x.status === 'new' ? { status: 'in' as const } : {}), ...patch }).catch(() => null);
      if (!r) { setMsg(NET_ERR); return false; }
      setMsg(''); await reload(); return true;
    },
    write: async (x, svc) => {
      if (busy) return;
      setBusy(`w${x.id}`); setMsg('');
      if (x.status === 'new' && !(await grpSet(x.id, { status: 'in' }).catch(() => null))) { setBusy(''); setMsg(NET_ERR); return; }
      const r = await grpOp<{ id?: number }>('grp_write', { gid: x.id, svc }).catch(() => ({ error: 'net', text: NET_ERR }));
      if (r.error) setMsg(opErr(r));
      await reload(); setBusy('');
    },
    letter: async (x, again) => {
      if (busy) return;
      setBusy(`l${x.id}`);
      const r = await grpOp('grp_letter', { gid: x.id, again }).catch(() => ({ error: 'net', text: NET_ERR }));
      if (r.error) setMsg(opErr(r));
      await reload(); setBusy('');
    },
    check: async (x) => {
      if (busy) return;
      setBusy(`k${x?.id || 0}`); setMsg('');
      const r = await grpOp<{ n?: number; bad?: number; shut?: number; fix?: { id: number; patch: Parameters<typeof grpSet>[1] }[] }>('grp_check', { gid: x?.id || 0 }).catch(() => ({ error: 'net', text: NET_ERR, n: 0, bad: 0, shut: 0, fix: [] }));
      for (const f of r.fix || []) await grpSet(f.id, f.patch).catch(() => null);
      await reload(); setBusy('');
      setMsg(r.error ? opErr(r) : x ? (r.bad ? 'Проверил: советую убрать.' : r.n ? 'Проверил: группа подходит.' : 'Группа сейчас не открывается. Попробуй позже.')
        : `Проверил ${r.n || 0} ${plural(r.n || 0, 'группу', 'группы', 'групп')}. ${r.bad ? `Не подходят: ${r.bad}. Они помечены «не подходит?», решать тебе.` : 'Все подходят.'}${r.shut ? ` Не открылись: ${r.shut}.` : ''}`);
    },
    vote: async (x, good, tags, text) => {
      if (busy) return false;
      setBusy(`v${x.id}`); setMsg('');
      const r = await grpOp<{ rule?: GrpRule | null }>('grp_vote', { gid: x.id, good, tags, text }).catch(() => ({ error: 'net', text: NET_ERR, rule: null }));
      if (r.error) { setBusy(''); setMsg(opErr(r)); return false; }
      const hid = good || !!(await grpSet(x.id, { status: 'no' }).catch(() => null));
      if (!good && hid) { setCc(x.country); setGid(0); top(); }
      setBusy(''); setLes(r.rule || null);
      setMsg(!hid ? NET_ERR : good ? 'Запомнил: такие группы подходят.' : `Убрал «${x.name}».`);
      await reload(); return true;
    },
  };
  const find = async () => {
    setFinding(true); setMsg('');
    const r = await grpOp<{ n?: number; ru?: number; read?: number }>('grp_find').catch(() => ({ error: 'net', text: NET_ERR, n: 0, ru: 0, read: 0 }));
    setFinding(false);
    setMsg(r.error ? opErr(r) : r.n ? `Нашёл новых: ${r.n}${r.ru ? `, и ещё ${r.ru} из Telegram России, туда не пишем` : ''}. Они уже стоят в своих странах с пометкой «новая».` : `Просмотрел ${r.read || 0}, подходящих новых нет. Следующий поиск возьмёт другие города.`);
    await reload();
  };
  return (
    <div className="sfg">
      {msg && <p className="sfg-msg" role="status">{msg}</p>}
      {les && <Lesson key={les.id} x={les} c={c} close={() => { setLes(null); setMsg(''); }} set={setLes} />}
      {set === 'rules' ? <Rules c={c} back={() => { setSet(''); setMsg(''); }} />
        : set === 'ready' ? <Ready c={c} back={() => { setSet(''); setMsg(''); }} />
        : set ? <Settings c={c} back={() => { setSet(''); setMsg(''); }} />
        : cur ? <Group key={cur.id} g={cur} c={c} back={() => { setCc(cur.country); setGid(0); top(); }} />
          : <Home c={c} cc={cc !== null && tiles.includes(cc) ? cc : tiles[0] ?? ''} setCc={setCc} open={(x) => { setGid(x.id); setMsg(''); top(); }} find={() => void find()} finding={finding} settings={() => { setSet('set'); setMsg(''); top(); }} rules={() => { setSet('rules'); setMsg(''); top(); }} ready={() => { setSet('ready'); setMsg(''); top(); }} />}
    </div>
  );
}
