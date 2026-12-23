// «Штаб» → Сафир → «👥 Группы» (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз).
// Rebuilt the same evening (mockup /mnt/project-files/safir-groups/v2, «Утверждаю»): two screens instead of five tabs.
// 1. the countries with their groups and the people who came; 2. a group: the product, the post, «Скопировать и открыть
// группу», «Опубликовал?», what was here. Сафир finds the groups every night; Ильгиз publishes himself.
import { hqLoad, hqPeek } from '../hqCache';
import { useEffect, useState } from 'react';
import { AiWork } from './Prog';
import { TeamFace } from './TeamFace';
import { errText } from './SafirPost';
import { META, FREE_NOW, PAY_ON, priceLabel } from '../svcStore';
import { grpCfg, grpLoad, grpOp, grpPost, grpSet, grpToday, reviewDue, reviewNote, reviewOf, type GrpState } from '../safirGroups';
import {
  CFG_DEF, COUNTRIES, DAY, PAUSED, PRODUCTS, adOn, countryName, donePosts, flagOf, groupStop, inSeason, nextAt, pairStop, productOf, rankFor,
  type GrpPost, type GrpRow,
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
}

/** The posts he copied and did not mark yet: kept on the device, so the question waits also after a reload. */
const ASKK = 'lm.grpCopied';
const copied = (): number[] => { try { const l = JSON.parse(localStorage.getItem(ASKK) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const setCopied = (id: number, on: boolean) => { try { localStorage.setItem(ASKK, JSON.stringify([...copied().filter((x) => x !== id), ...(on ? [id] : [])].slice(-30))); } catch { /* private mode */ } };

const draftOf = (s: GrpState, gid: number) => s.posts.find((p) => p.gid === gid && p.status === 'draft');
const NEW_DAYS = 3;
const isNew = (s: GrpState, g: GrpRow) => Date.now() - Date.parse(g.created) < NEW_DAYS * DAY && !s.posts.some((p) => p.gid === g.id);

// ---------- one group: the product, the post, «Опубликовал?», what was here ----------
const FEW = { free: 5, premium: 3 };
/** The products as buttons: the best for this group first, those already here are green with the date. */
function Picker({ g, c, cur }: { g: GrpRow; c: Ctx; cur: string }) {
  const { s } = c;
  const [all, setAll] = useState('');
  const best = rankFor(g, s.posts, { ...s.cfg, free_first: 0 });
  const done = donePosts(s.posts, g.id);
  const row = (kind: 'free' | 'premium') => {
    const l = PRODUCTS.filter((p) => p.kind === kind).map((p) => ({ p, why: pairStop(g, p.id, s.posts, { ...s.cfg, free_first: 0 }) }))
      .filter(({ p, why }) => why === '' || why === 'again' || p.id === cur)
      .sort((a, b) => Number(b.p.id === cur) - Number(a.p.id === cur) || Number(a.why === 'again') - Number(b.why === 'again') || best.indexOf(a.p.id) - best.indexOf(b.p.id));
    if (!l.length) return null;
    const show = all === kind ? l : l.filter((x, i) => i < FEW[kind] || x.why === 'again');
    return (
      <div className="sfg-pick"><small>{kind === 'free' ? 'Бесплатные' : `Платные${PAY_ON ? '' : ', сейчас 0 €'}`}</small>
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
      {ask && p && <div className="sfg-ask">
        {fail ? <><div><b>Что случилось?</b></div><button type="button" onClick={async () => { forget(); if (await c.set(g, { ads: 'no', ads_why: 'реклама запрещена' })) c.say('Понял, эту группу больше не предлагаю.'); }}>Там нельзя рекламу</button><button type="button" onClick={forget}>Попробую позже</button></>
          : <><div><b>Опубликовал в этой группе?</b><small>Отметь, и я начну считать переходы</small></div><button type="button" className="g" disabled={wait} onClick={() => void publish()}>Да, опубликовал</button><button type="button" disabled={wait} onClick={() => void publish(true)}>На рассмотрении</button><button type="button" onClick={() => setFail(true)}>Не получилось</button></>}
      </div>}
      {rev && <div className="sfg-ask wait">
        {fail ? <><div><b>Почему отклонили?</b></div><button type="button" disabled={wait} onClick={() => void refused(true)}>Там нельзя рекламу</button><button type="button" disabled={wait} onClick={() => void refused(false)}>Попробую другой пост</button></>
          : <><div><b>{rev.clicks > 0 ? `Похоже, пост вышел: уже ${nf(rev.clicks)} ${plural(rev.clicks, 'переход', 'перехода', 'переходов')}` : 'Админ рассматривает пост'}</b><small>{productOf(rev.svc)?.ic} {svcN(rev.svc)}, отправлен {dm(rev.done_at!)}</small></div>
            <button type="button" className="g" disabled={wait} onClick={async () => { if (await c.set(g, { note: '' })) c.say('Отлично, отметил: пост вышел.'); }}>Пост вышел</button><button type="button" onClick={() => setFail(true)}>Отклонили</button></>}
      </div>}
      {stop === 'ru' && <div className="sfg-warn">Группа из России, она на паузе: посты туда не готовим.</div>}
      {stop === 'ads_no' && <div className="sfg-warn">В этой группе {g.ads_why ? `реклама запрещена: «${g.ads_why}»` : 'админ отказал'}. <button type="button" className="sfg-lk" onClick={() => void c.set(g, { ads: 'ask' })}>Всё-таки можно</button></div>}
      {stop === 'ru_no' && <div className="sfg-warn">Ты решил не писать в эту группу. <button type="button" className="sfg-lk" onClick={() => void c.set(g, { ru_ok: true })}>Всё-таки пишем</button></div>}
      {stop === 'ru_ask' && <div className="sfg-warn"><b>Писать ли туда?</b> Группа на русском и без страны, в ней может быть много людей из России. С 1 января 2027 реклама в Telegram там запрещена, в Facebook уже под запретом. Загляни в группу и реши.
        <div className="sfg-btns"><button type="button" className="p" onClick={() => void c.set(g, { ru_ok: true })}>Можно писать</button><button type="button" onClick={() => void c.set(g, { ru_ok: false })}>Не пишем</button></div></div>}
      {stop === 'ads' && <div className="sfg-warn"><b>Ждём ответ админа</b>{g.asked_at ? ` с ${dm(g.asked_at)}` : ''}.
        <div className="sfg-btns"><button type="button" className="g" onClick={() => void c.set(g, { ads: 'ok' })}>Разрешил</button><button type="button" onClick={() => void c.set(g, { ads: 'no' })}>Отказал</button><button type="button" onClick={() => void c.set(g, { ads: 'ask' })}>Публикуем без ответа</button></div></div>}
      {!stop && !rev && <>
        <Picker g={g} c={c} cur={p?.svc || ''} />
        {writing ? <AiWork steps={['Смотрю, кто в этой группе', 'Пишу пост']} now={1} typical="обычно до 30 с" />
          : p ? <PostBox key={p.id} p={p} g={g} c={c} onCopy={() => { setCopied(p.id, true); setAsk(true); setFail(false); }} />
            : <div className="sfg-empty"><TeamFace id="safir" size={46} />{best ? <><b>Выбери продукт, и я напишу пост</b><p>Для этой группы советую «{svcN(best)}».</p><div className="sfg-btns"><button type="button" className="p" disabled={!!c.busy} onClick={() => void c.write(g, best)}>Написать про «{svcN(best)}»</button></div></> : <b>Все подходящие продукты здесь уже были</b>}</div>}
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
    c.say(r.paused ? `Добавил «${r.name}». Это Россия: группа в списке, посты туда на паузе.` : `Добавил «${r.name}».`);
  };
  return <form className="sfg-add" onSubmit={(e) => { e.preventDefault(); void go(); }}><input value={u} onChange={(e) => setU(e.target.value)} maxLength={300} placeholder="Ссылка на группу" aria-label="Ссылка на группу" inputMode="url" /><button type="submit" disabled={busy || !u.trim()}>{busy ? 'Смотрю…' : 'Добавить'}</button></form>;
}

function Home({ c, cc, setCc, open, find, finding, settings }: { c: Ctx; cc: string; setCc: (x: string) => void; open: (g: GrpRow) => void; find: () => void; finding: boolean; settings: () => void }) {
  const { s } = c;
  const [add, setAdd] = useState(false);
  const cfgCc = s.cfg.cc ?? CFG_DEF.cc;
  const of = (x: string) => s.groups.filter((g) => g.country === x);
  const tiles = tilesOf(s);
  const wrote = (gs: GrpRow[]) => gs.some((g) => s.posts.some((p) => p.gid === g.id && p.status === 'done'));
  const setCountries = async (l: string[], t: string) => { const r = await grpCfg({ cc: l }).catch(() => null); if (!r) { c.say(NET_ERR); return; } c.say(t); await c.reload(); };
  const asked = copied();
  // what to do first: copied and not marked, a post that is ready, the rest by how good the group is
  const w = (g: GrpRow) => { const d = draftOf(s, g.id); const st = groupStop(g); const rv = reviewOf(s, g); return st && st !== 'ru_ask' ? -1 : rv ? (reviewDue(rv) ? 3 : 1) : d && asked.includes(d.id) ? 3 : d ? 2 : g.clicks ? 1 : 0; };
  const rows = of(cc).sort((a, b) => w(b) - w(a) || b.clicks - a.clicks || b.rank - a.rank);
  const paused = PAUSED.includes(cc);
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
    if (last) return `Прошлый пост: ${productOf(last.svc)?.ic || ''} ${svcN(last.svc)}, ${dm(last.done_at!)}`;
    return `${g.about ? `${g.about.replace(/\.$/, '')}. ` : ''}Ещё не публиковали`;
  };
  return (
    <div className="sfg-in">
      <div className="sfg-top"><h3>Группы по странам</h3><span><button type="button" className="sfg-lk" disabled={finding} onClick={find}>{finding ? 'Ищу, около минуты…' : '🔎 Найти ещё группы'}</button><button type="button" className="sfg-lk" onClick={settings}>⚙ Настройки</button></span></div>
      {month > 0 && <p className="sfg-no">За 30 дней: {month} {plural(month, 'пост', 'поста', 'постов')}, {nf(sum('clicks'))} {plural(sum('clicks'), 'переход', 'перехода', 'переходов')}, открыли приложение {nf(sum('opened'))}.{adv.svc || adv.top ? ` ${adv.t}` : ''}</p>}
      <div className="sfg-cc">
        {tiles.map((x) => { const l = of(x), n = l.reduce((k, g) => k + g.clicks, 0); return (
          <button key={x || '-'} type="button" aria-pressed={cc === x && !add} onClick={() => { setCc(x); setAdd(false); }}><i>{x ? flagOf(x) : '🌍'}</i><b>{x === 'GB' ? 'Британия' : x ? countryName(x) : 'Без страны'}</b>
            <small>{l.length ? `${l.length} ${plural(l.length, 'группа', 'группы', 'групп')}` : 'пока нет групп'}</small><small>{PAUSED.includes(x) ? 'на паузе' : n ? `${nf(n)} ${plural(n, 'переход', 'перехода', 'переходов')}` : l.length ? (wrote(l) ? '0 переходов' : 'ещё не писали') : 'ищу каждую ночь'}</small></button>); })}
        <button type="button" className="add" aria-pressed={add} onClick={() => setAdd(!add)}><i>＋</i><b>Добавить</b><small>страну или свою ссылку</small></button>
      </div>
      {add && <div className="sfg-other"><small>Нашёл группу сам? Вставь ссылку, Сафир разберёт её:</small><AddBox c={c} added={(id, x) => { setAdd(false); setCc(x); const g = id ? { id } as GrpRow : null; if (g) open(g); }} />
        <small>В каких странах искать каждую ночь:</small><div className="kt-chips">{COUNTRIES.filter(([x]) => !PAUSED.includes(x)).map(([x, n]) => { const on = cfgCc.includes(x); return <button key={x} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => { if (on && cfgCc.length === 1) return; void setCountries(on ? cfgCc.filter((y) => y !== x) : [...cfgCc, x], on ? `${n}: больше не ищу.` : `${n}: добавил, поищу этой ночью.`); }}>{flagOf(x)} {n}</button>; })}</div></div>}
      {!add && paused && <div className="sfg-warn">Россия на паузе: группы собираем в список, посты туда не готовим.</div>}
      {!add && <div className="sfg-gl">{rows.map((g) => {
        const stop = groupStop(g), d = draftOf(s, g.id), rv = reviewOf(s, g);
        return (
          <div key={g.id} className={`sfg-g${stop && stop !== 'ru_ask' ? ' off' : ''}`}>
            <button type="button" className="nm" onClick={() => open(g)}><Pf p={g.plat} /><span><b>{g.name}</b>{isNew(s, g) && <em>новая</em>}<small>{line(g)}</small><small>{[g.city, g.people ? `${nf(g.people)} чел.` : '', g.lang === 'en' ? 'по-английски' : 'по-русски'].filter(Boolean).join(' · ')}</small></span></button>
            {(g.clicks > 0 || donePosts(s.posts, g.id).length > 0) && <span className="n"><b>{nf(g.clicks)}</b>{plural(g.clicks, 'переход', 'перехода', 'переходов')}</span>}
            {(!stop || stop === 'ru_ask') && <button type="button" className={`go${rv ? (reviewDue(rv) ? ' ready' : ' wait') : d ? ' ready' : ''}`} onClick={() => open(g)}>{rv ? (reviewDue(rv) ? 'Проверить' : 'Рассматривают') : d && asked.includes(d.id) ? 'Отметить' : d ? 'Пост готов' : 'Выбрать пост'}</button>}
          </div>); })}
        {!rows.length && <p className="hq-empty">{s.groups.length ? 'Здесь пока нет групп. Сафир ищет каждую ночь.' : 'Групп пока нет. Нажми «Найти ещё группы», и Сафир поищет прямо сейчас.'}</p>}</div>}
      {s.st.find_at && <p className="sfg-no">Сафир ищет новые группы каждую ночь. Последний поиск {dm(s.st.find_at)}: {s.st.find_err ? 'не получился' : `просмотрел ${nf(s.st.read || 0)}, подошло ${nf(s.st.found || 0)}`}.</p>}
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
            <span data-l="Цена"><span className={`sfg-tag ${p.kind === 'free' ? 'ok' : 'ask'}`}>{p.kind === 'free' ? 'бесплатно' : priceLabel(META[p.id]?.price)}</span>{p.kind !== 'free' && !PAY_ON && <small>{FREE_NOW()}</small>}</span>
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

/** The countries on the screen: with groups first, then those Сафир searches, Russia last. */
export function tilesOf(s: GrpState): string[] {
  const n = (x: string) => s.groups.filter((g) => g.country === x).length;
  const have = [...new Set(s.groups.map((g) => g.country))].filter((x) => x && !PAUSED.includes(x)).sort((a, b) => n(b) - n(a));
  return [...have, ...(n('') ? [''] : []), ...(s.cfg.cc ?? CFG_DEF.cc).filter((x) => !have.includes(x)), ...PAUSED.filter((x) => n(x))];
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
  const [set, setSet] = useState(false);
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
  };
  const find = async () => {
    setFinding(true); setMsg('');
    const r = await grpOp<{ n?: number; ru?: number; read?: number }>('grp_find').catch(() => ({ error: 'net', text: NET_ERR, n: 0, ru: 0, read: 0 }));
    setFinding(false);
    setMsg(r.error ? opErr(r) : r.n ? `Нашёл новых: ${r.n}${r.ru ? `, и ещё ${r.ru} из России в список на паузе` : ''}. Они уже стоят в своих странах с пометкой «новая».` : `Просмотрел ${r.read || 0}, подходящих новых нет. Следующий поиск возьмёт другие города.`);
    await reload();
  };
  return (
    <div className="sfg">
      {msg && <p className="sfg-msg" role="status">{msg}</p>}
      {set ? <Settings c={c} back={() => { setSet(false); setMsg(''); }} />
        : cur ? <Group key={cur.id} g={cur} c={c} back={() => { setCc(cur.country); setGid(0); top(); }} />
          : <Home c={c} cc={cc !== null && tiles.includes(cc) ? cc : tiles[0] ?? ''} setCc={setCc} open={(x) => { setGid(x.id); setMsg(''); top(); }} find={() => void find()} finding={finding} settings={() => { setSet(true); setMsg(''); top(); }} />}
    </div>
  );
}
