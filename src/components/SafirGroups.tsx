// «Штаб» → Сафир → «👥 Группы» (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз).
// Сафир finds groups of Muslims in Facebook and Telegram by country and prepares a post about one of our services for each;
// Ильгиз publishes it himself. Five parts: Сегодня (the queue and the open post), Группы (the table by country), Наши
// продукты (the store: what we advertise), Что где было (group × service, so nothing is repeated), Итоги (who came).
import { useEffect, useState, type ReactNode } from 'react';
import { AiWork } from './Prog';
import { TeamFace } from './TeamFace';
import { errText } from './SafirPost';
import { META, FREE_NOW, PAY_ON, priceLabel } from '../svcStore';
import { grpCfg, grpLoad, grpOp, grpPost, grpSet, grpToday, type GrpState } from '../safirGroups';
import {
  CFG_DEF, COUNTRIES, DAY, PAUSED, PRODUCTS, adOn, countryName, dayKey, donePosts, flagOf, groupStop, inSeason, isFree, nextAt, pairStop, productOf, rankFor, roomToday,
  type GrpPost, type GrpRow,
} from '../safirGroupsRules.js';

type Sub = 'today' | 'list' | 'svc' | 'grid' | 'sum';
const nf = (n: number) => Number(n || 0).toLocaleString('ru-RU');
const dm = (t: string | number) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' }).replace('.', '');
const plural = (n: number, a: string, b: string, c: string) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
const svcN = (id: string) => productOf(id)?.n || id;
const price = (id: string) => (isFree(id) ? 'бесплатно' : `${priceLabel(META[id]?.price)}${PAY_ON ? '' : ', сейчас 0 €'}`);
const place = (g: GrpRow) => (g.country ? `${flagOf(g.country)} ${g.city || countryName(g.country)}` : `🌍 ${g.city || 'без страны'}`);
const opErr = (r: { error?: string; text?: string; detail?: string }) => r.text || (r.error === 'notoken' ? 'Поиск не подключён: на сервере нет ключа Treg.' : r.error === 'nosql' ? 'Таблица ещё не запущена в базе.' : r.error === 'search' ? `Поиск не ответил: ${r.detail || ''}` : r.error === 'noai' ? 'Нет связи с моделью. Попробуй через минуту.' : errText(r));
/** Our own screens come from this very site (the test link has them before living-muslim.app does). */
const picUrl = (u: string) => u.replace(/^https:\/\/living-muslim\.app(?=\/safir-screens\/)/, '');
const NET_ERR = 'Нет связи. Попробуй ещё раз.';

const Pf = ({ p }: { p: string }) => <i className={`sfg-pf sfg-${p}`} aria-label={p === 'fb' ? 'Facebook' : 'Telegram'}>{p === 'fb' ? 'f' : 'T'}</i>;

function Ads({ g }: { g: GrpRow }) {
  if (PAUSED.includes(g.country)) return <span className="sfg-tag sfg-gy">пауза</span>;
  if (g.status === 'new') return <span className="sfg-tag sfg-gy">новая, ждёт «Берём»</span>;
  if (g.ads === 'ok') return <span className="sfg-tag ok">админ разрешил</span>;
  if (g.ads === 'no') return <span className="sfg-tag no">{g.ads_why ? 'нельзя, есть в правилах' : 'админ отказал'}</span>;
  if (g.ads === 'wait') return <span className="sfg-tag ask">ждём ответ с {g.asked_at ? dm(g.asked_at) : 'сегодня'}</span>;
  return <span className="sfg-tag ok">публикуем сразу</span>;
}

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

interface Ctx { s: GrpState; reload: () => Promise<void>; write: (gid: number, svc?: string, not?: string) => Promise<void>; letter: (gid: number, again?: boolean) => Promise<void>; take: (gid: number) => Promise<void>; writeAll: (gids: number[]) => Promise<void>; busy: string; say: (t: string) => void; open: (k: string) => void }

function PostPane({ p, c }: { p: GrpPost; c: Ctx }) {
  const { s, reload } = c;
  const g = s.groups.find((x) => x.id === p.gid)!;
  const [fix, setFix] = useState(false);
  const [other, setOther] = useState(false);
  const [ru, setRu] = useState(false);
  const [ruTxt, setRuTxt] = useState(p.ru);
  const [wait, setWait] = useState('');
  const [copied, setCopied] = useState(false);
  const [noPic, setNoPic] = useState(false);
  useEffect(() => { setRuTxt(p.ru); }, [p.ru, p.text]);
  const last = donePosts(s.posts, g.id)[0];
  const act = async (a: 'done' | 'later') => {
    setWait(a);
    const r = await grpPost(p.id, a).catch(() => null);
    setWait('');
    if (r?.r !== 'ok') { c.say(NET_ERR); return; }
    c.say(a === 'done' ? `Отметил: «${svcN(p.svc)}» в «${g.name}». Следующий пост туда не раньше ${dm(Date.now() + (s.cfg.pause ?? CFG_DEF.pause) * DAY)}.` : 'Перенёс на завтра.');
    await reload();
  };
  const showRu = async () => {
    if (ru) { setRu(false); return; }
    if (!ruTxt) {
      setWait('ru');
      const r = await grpOp<{ ru?: string }>('grp_ru', { pid: p.id });
      setWait('');
      if (!r.ru) { c.say(opErr(r)); return; }
      setRuTxt(r.ru);
    }
    setRu(true);
  };
  const list = rankFor(g, s.posts, s.cfg).filter((x) => x !== p.svc);
  return (
    <div className="sfg-pane">
      <div className="sfg-gh"><Pf p={g.plat} /><b>{g.name}</b><Ads g={g} /></div>
      <div className="sfg-why"><b>Почему «{svcN(p.svc)}»:</b> {p.why} {last ? `Прошлый наш пост здесь был ${dm(last.done_at!)}.` : 'Это наш первый пост в этой группе.'}{p.day && p.day > dayKey(Date.now()) ? ` Публиковать с ${dm(p.day)}.` : ''}{g.ads === 'ask' && !last ? ' Перед публикацией загляни в правила группы: если реклама запрещена, нажми «Туда нельзя».' : ''}</div>
      {c.busy === `w${g.id}` ? <AiWork steps={['Выбрал сервис', 'Пишу пост для этой группы']} now={1} typical="обычно до 30 с" /> : (
        <div className="sfg-post">
          <div className="sfg-txt">{(ru ? ruTxt : p.text).split('\n').map((l, i) => (l.startsWith('👉') ? <p key={i} className="a">{l}</p> : l.trim() ? <p key={i}>{l}</p> : <br key={i} />))}</div>
          {p.shot && !noPic ? <div className="sfg-pic"><img src={picUrl(p.shot)} alt={`Экран «${svcN(p.svc)}»`} onError={() => setNoPic(true)} /><small>Наш настоящий экран{p.lang === 'en' ? ', на английском' : ''}</small></div>
            : <div className="sfg-pic none"><small>Экрана «{svcN(p.svc)}»{p.lang === 'en' ? ' на английском' : ''} пока нет. Можно без картинки{p.lang === 'ru' ? ' или добавить скрин во вкладке «📱 Экраны»' : ''}.</small></div>}
        </div>)}
      <div className="sfg-btns main">
        <button type="button" className="p" onClick={async () => { if (await copyOpen(p.text, g.url)) { setCopied(true); setTimeout(() => setCopied(false), 5000); } }}>{copied ? '✓ Скопировано, вставь в группе' : 'Скопировать и открыть группу'}</button>
        {p.shot && !noPic && <button type="button" onClick={() => void savePic(picUrl(p.shot), `living-muslim-${p.svc}${p.lang === 'en' ? '-en' : ''}.${p.shot.split('.').pop()?.slice(0, 4) || 'png'}`)}>Скачать картинку</button>}
        <button type="button" className="g" disabled={!!wait} onClick={() => void act('done')}>Опубликовал ✓</button>
      </div>
      <div className="sfg-btns">
        <button type="button" aria-pressed={fix} onClick={() => { setFix(!fix); setOther(false); }}>Поправить</button>
        <button type="button" aria-pressed={other} disabled={!!c.busy} onClick={() => { setOther(!other); setFix(false); }}>Другой сервис</button>
        {p.lang === 'en' && <button type="button" aria-pressed={ru} disabled={wait === 'ru'} onClick={() => void showRu()}>{wait === 'ru' ? 'Перевожу…' : ru ? 'Показать оригинал' : 'Перевод на русский'}</button>}
        <button type="button" disabled={!!wait} onClick={() => void act('later')}>Не сегодня</button>
        {g.ads === 'ask' && <button type="button" disabled={!!c.busy} onClick={() => { c.open(`l${g.id}`); if (!g.letter) void c.letter(g.id); }}>Спросить админа</button>}
        {g.ads === 'ask' && <button type="button" onClick={async () => { const r = await grpSet(g.id, { ads: 'no', ads_why: 'реклама запрещена' }).catch(() => null); if (!r) { c.say(NET_ERR); return; } c.say(`«${g.name}»: отметил, туда не пишем.`); await c.reload(); }}>Туда нельзя</button>}
      </div>
      {other && <div className="sfg-other"><small>Можно в этой группе сейчас:</small><div className="kt-chips">{list.map((id) => <button key={id} type="button" disabled={!!c.busy} onClick={() => { setOther(false); setRu(false); void c.write(g.id, id); }}>{productOf(id)?.ic} {svcN(id)}</button>)}{!list.length && <span className="tiny">Других подходящих сейчас нет.</span>}</div></div>}
      {fix && <FixBox text={p.text} ask={async (q) => { const r = await grpOp('grp_fix', { pid: p.id, ask: q }); if (r.error) return opErr(r); setRu(false); await reload(); return ''; }}
        byHand={async (t) => { const r = await grpPost(p.id, 'text', t); if (r?.r !== 'ok') return NET_ERR; setRu(false); await reload(); return ''; }} />}
    </div>
  );
}

function LetterPane({ g, c }: { g: GrpRow; c: Ctx }) {
  const [fix, setFix] = useState(false);
  const [ru, setRu] = useState(false);
  const [copied, setCopied] = useState(false);
  const set = async (patch: Parameters<typeof grpSet>[1], t: string) => {
    const r = await grpSet(g.id, patch).catch(() => null);
    if (!r) { c.say(NET_ERR); return false; }
    c.say(t); await c.reload(); return true;
  };
  const draft = c.s.posts.find((p) => p.gid === g.id && p.status === 'draft');
  // the post at once: the one that is ready, else a new one (a Russian group without a country first gets his yes)
  const go = async (ads: 'ok' | 'ask') => {
    if (!(await set({ ads }, `«${g.name}»: можно публиковать.`))) return;
    if (groupStop({ ...g, ads })) return;
    if (draft) c.open(`p${draft.id}`); else await c.write(g.id);
  };
  return (
    <div className="sfg-pane">
      <div className="sfg-gh"><Pf p={g.plat} /><b>{g.name}</b><Ads g={g} /></div>
      <div className="sfg-why"><b>Письмо админу, по желанию.</b> Пока ждём ответ, пост в эту группу не предлагаю. {g.plat === 'fb' ? 'Админа видно в группе: «Участники» → «Администраторы».' : 'Админа видно в списке участников группы.'}</div>
      {c.busy === `l${g.id}` ? <AiWork steps={['Смотрю, что за группа', 'Пишу письмо']} now={1} typical="обычно до 20 с" /> : g.letter
        ? <div className="sfg-post one"><div className="sfg-txt">{(ru ? g.letter_ru : g.letter).split('\n').map((l, i) => (l.trim() ? <p key={i}>{l}</p> : <br key={i} />))}</div></div>
        : <div className="sfg-btns"><button type="button" className="p" onClick={() => void c.letter(g.id)}>Написать письмо</button></div>}
      {g.letter && <div className="sfg-btns main">
        <button type="button" className="p" onClick={async () => { if (await copyOpen(g.letter, g.url)) { setCopied(true); setTimeout(() => setCopied(false), 5000); } }}>{copied ? '✓ Скопировано, вставь админу' : 'Скопировать и открыть'}</button>
        <button type="button" aria-pressed={fix} onClick={() => setFix(!fix)}>Поправить</button>
        {g.lang === 'en' && g.letter_ru && <button type="button" aria-pressed={ru} onClick={() => setRu(!ru)}>{ru ? 'Показать оригинал' : 'Перевод на русский'}</button>}
      </div>}
      <div className="sfg-btns">
        <button type="button" className="g" disabled={!!c.busy} onClick={() => void go('ok')}>Разрешил</button>
        <button type="button" disabled={!!c.busy} onClick={() => void go('ask')}>{g.ads === 'wait' ? 'Публикуем без ответа' : 'Публикуем без письма'}</button>
        <button type="button" onClick={() => void set({ ads: 'no' }, 'Отметил: туда не пишем.')}>Отказал</button>
        <button type="button" onClick={() => void set({ ads: 'wait' }, 'Напомню через 5 дней.')}>{g.ads === 'wait' ? 'Молчит, напомнить ещё через 5 дней' : 'Отправил, напомнить через 5 дней'}</button>
      </div>
      {fix && <FixBox text={g.letter} ask={async (q) => { const r = await grpOp('grp_fix', { gid: g.id, ask: q }); if (r.error) return opErr(r); setRu(false); await c.reload(); return ''; }}
        byHand={async (t) => { const r = await grpSet(g.id, { letter: t }); if (!r) return NET_ERR; await c.reload(); return ''; }} />}
    </div>
  );
}

/** A taken group without a post yet. */
function WritePane({ g, c }: { g: GrpRow; c: Ctx }) {
  return (
    <div className="sfg-pane">
      <div className="sfg-gh"><Pf p={g.plat} /><b>{g.name}</b><Ads g={g} /></div>
      {c.busy === `w${g.id}` ? <AiWork steps={['Выбрал сервис', 'Пишу пост для этой группы']} now={1} typical="обычно до 30 с" /> : <>
        <div className="sfg-why">{g.about ? `${g.about} ` : ''}Сафир выберет сервис для этой группы и напишет пост с ссылкой, останется скопировать.</div>
        <div className="sfg-btns main"><button type="button" className="p" disabled={!!c.busy} onClick={() => void c.write(g.id)}>Написать пост</button><a className="sfg-a" href={g.url} target="_blank" rel="noopener noreferrer">Открыть группу</a>
          {g.ads === 'ask' && <button type="button" disabled={!!c.busy} onClick={() => { c.open(`l${g.id}`); if (!g.letter) void c.letter(g.id); }}>Спросить админа</button>}</div></>}
    </div>
  );
}

function AskPane({ g, c }: { g: GrpRow; c: Ctx }) {
  const set = async (yes: boolean) => { const r = await grpSet(g.id, { ru_ok: yes }).catch(() => null); if (!r) { c.say(NET_ERR); return; } await c.reload(); if (yes) await c.write(g.id); else c.say('Хорошо, туда не пишем.'); };
  return (
    <div className="sfg-pane">
      <div className="sfg-gh"><Pf p={g.plat} /><b>{g.name}</b><Ads g={g} /></div>
      <div className="sfg-warn"><b>Писать ли туда?</b> Группа на русском и без страны, в ней может быть много людей из России. С 1 января 2027 реклама в Telegram там запрещена, в Facebook уже под запретом. Загляни в группу и реши.</div>
      <div className="sfg-btns main"><a className="sfg-a" href={g.url} target="_blank" rel="noopener noreferrer">Открыть группу</a><button type="button" className="g" onClick={() => void set(true)}>Можно писать</button><button type="button" onClick={() => void set(false)}>Не пишем</button></div>
    </div>
  );
}

function AddBox({ c }: { c: Ctx }) {
  const [u, setU] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!u.trim() || busy) return;
    setBusy(true); c.say('');
    const r = await grpOp<{ id?: number; name?: string; country?: string; paused?: boolean }>('grp_add', { url: u.trim() });
    setBusy(false);
    if (r.error) { c.say(opErr(r)); return; }
    setU(''); c.say(r.paused ? `Добавил «${r.name}». Это Россия: группа в списке, посты туда на паузе.` : `Добавил «${r.name}».`);
    await c.reload();
    if (!r.paused && r.id) await c.take(r.id);
  };
  return <form className="sfg-add" onSubmit={(e) => { e.preventDefault(); void go(); }}><input value={u} onChange={(e) => setU(e.target.value)} maxLength={300} placeholder="Вставь ссылку, Сафир разберёт её" aria-label="Ссылка на группу" inputMode="url" /><button type="submit" disabled={busy || !u.trim()}>{busy ? 'Смотрю…' : 'Добавить'}</button></form>;
}

function Today({ c, sel, find, finding }: { c: Ctx; sel: string; find: () => void; finding: boolean }) {
  const { s } = c;
  const t = grpToday(s);
  const keys = [...t.posts.map((p) => `p${p.id}`), ...t.write.map((g) => `w${g.id}`), ...t.ask.map((g) => `a${g.id}`), ...t.letters.map((g) => `l${g.id}`)];
  // the open one: what he pressed (also a post of a later day from the grid), else the first of the queue
  const own = s.posts.find((p) => `p${p.id}` === sel && p.status === 'draft');
  const cur = keys.includes(sel) || own || (sel[0] === 'l' && s.groups.some((g) => `l${g.id}` === sel && g.status === 'in' && g.ads !== 'ok' && g.ads !== 'no')) ? sel : keys[0] || '';
  const gOf = (id: number) => s.groups.find((g) => g.id === id);
  const take = async (g: GrpRow, yes: boolean) => {
    const r = await grpSet(g.id, { status: yes ? 'in' : 'no' }).catch(() => null);
    if (!r) { c.say(NET_ERR); return; }
    if (yes && g.ads !== 'no') { await c.take(g.id); return; }
    await c.reload();
    if (yes) c.say(`Взял «${g.name}» в список. По её правилам реклама запрещена, постов туда не будет.`);
  };
  const item = (k: string, g: GrpRow, sub: string) => (
    <button key={k} type="button" className={`sfg-it${cur === k ? ' on' : ''}`} aria-pressed={cur === k} onClick={() => c.open(k)}><Pf p={g.plat} /><span><b>{g.name}</b><small>{sub}</small></span></button>);
  const curP = cur[0] === 'p' ? s.posts.find((p) => `p${p.id}` === cur) : undefined;
  const curG = cur && cur[0] !== 'p' ? gOf(Number(cur.slice(1))) : undefined;
  const pane = curP && gOf(curP.gid) ? <PostPane key={cur} p={curP} c={c} /> : curG ? (cur[0] === 'a' ? <AskPane key={cur} g={curG} c={c} /> : cur[0] === 'w' ? <WritePane key={cur} g={curG} c={c} /> : <LetterPane key={cur} g={curG} c={c} />) : null;
  const ready = s.groups.filter((g) => !groupStop(g)).length;
  const max = s.cfg.day_max ?? CFG_DEF.day_max;
  const many = t.posts.length + s.posts.filter((p) => p.status === 'done' && dayKey(p.done_at!) === dayKey(Date.now())).length > max;
  const some = t.write.slice(0, roomToday(s.posts, s.cfg));
  return (
    <div className="sfg-cols">
      <div className="sfg-l">
        <div className="sfg-lab">Опубликовать сегодня</div>
        {t.posts.map((p) => { const g = gOf(p.gid)!; return item(`p${p.id}`, g, `${svcN(p.svc)} · ${isFree(p.svc) ? (p.lang === 'en' ? 'по-английски' : 'по-русски') : price(p.svc)}`); })}
        {!t.posts.length && <p className="sfg-no">{t.write.length ? 'Готовых постов пока нет, их можно написать ниже.' : ready ? 'На сегодня постов нет: у групп ещё идёт пауза.' : 'Нажми «Берём» у группы, и пост появится здесь.'}</p>}
        {many && <p className="sfg-no">Лучше публиковать не больше {max} в день, иначе Facebook может принять это за спам. Остальные посты подождут.</p>}
        {t.write.length > 0 && <><div className="sfg-lab">Пост ещё не написан · {t.write.length}</div>{t.write.map((g) => item(`w${g.id}`, g, c.busy === `w${g.id}` ? 'Сафир пишет…' : `${place(g)}, можно публиковать`))}
          {some.length > 1 && <button type="button" className="sfg-find" disabled={!!c.busy} onClick={() => void c.writeAll(some.map((g) => g.id))}>✍️ Написать {some.length} {plural(some.length, 'пост', 'поста', 'постов')} на сегодня</button>}</>}
        {t.ask.length > 0 && <><div className="sfg-lab">Нужно твоё решение</div>{t.ask.map((g) => item(`a${g.id}`, g, 'На русском, без страны: писать туда?'))}</>}
        {t.letters.length > 0 && <><div className="sfg-lab">Админ молчит</div>{t.letters.map((g) => item(`l${g.id}`, g, `Молчит с ${dm(g.asked_at || Date.now())}, напомнить или публиковать`))}</>}
        <div className="sfg-lab">Новые группы{t.fresh.length ? ` · ${t.fresh.length}` : ''}</div>
        {t.fresh.map((g) => <div key={g.id} className="sfg-it new"><Pf p={g.plat} /><span><a href={g.url} target="_blank" rel="noopener noreferrer"><b>{g.name}</b></a><small>{place(g)} · {g.lang === 'en' ? 'EN' : 'RU'}{g.people ? ` · ${nf(g.people)} чел.` : ''}</small>{g.about && <small>{g.about}</small>}{g.ads === 'no' && <small className="w">В правилах запрет рекламы</small>}</span><span className="yn"><button type="button" className="g" onClick={() => void take(g, true)}>Берём</button><button type="button" onClick={() => void take(g, false)}>Нет</button></span></div>)}
        {!t.fresh.length && <p className="sfg-no">Новых нет. Сафир ищет каждую ночь.</p>}
        <button type="button" className="sfg-find" disabled={finding} onClick={find}>{finding ? 'Ищу, около минуты…' : '🔎 Искать сейчас'}</button>
        {s.st.find_at && <p className="sfg-no">Последний поиск {dm(s.st.find_at)}: {s.st.find_err ? 'не получился' : s.st.find_say === 'full' ? 'не искал, сначала разбери новые' : `просмотрел ${nf(s.st.read || 0)}, подошло ${nf(s.st.found || 0)}`}.</p>}
        <div className="sfg-lab">Нашёл группу сам?</div>
        <AddBox c={c} />
      </div>
      <div className="sfg-r">{pane || <div className="sfg-empty"><TeamFace id="safir" size={46} /><b>{t.fresh.length ? 'Выбери новые группы' : s.groups.length ? 'На сегодня всё' : 'Начнём с поиска групп'}</b><p>{t.fresh.length ? 'Нажми «Берём», и я сразу напишу пост для этой группы. Название открывает группу, можно сначала посмотреть.' : s.groups.length ? 'Когда появится новый пост, он откроется здесь.' : 'Нажми «Искать сейчас»: я найду группы мусульман в твоих странах, а ты выберешь, какие берём.'}</p></div>}</div>
    </div>
  );
}

function GroupEdit({ g, c, onClose }: { g: GrpRow; c: Ctx; onClose: () => void }) {
  const [f, setF] = useState({ name: g.name, country: g.country, city: g.city, lang: g.lang, people: g.people == null ? '' : String(g.people), ads: g.ads });
  const [busy, setBusy] = useState(false);
  const paused = PAUSED.includes(f.country);
  const save = async (patch: Parameters<typeof grpSet>[1], t: string) => { setBusy(true); const r = await grpSet(g.id, patch).catch(() => null); setBusy(false); if (!r) { c.say(NET_ERR); return; } c.say(t); onClose(); await c.reload(); };
  return (
    <div className="sfg-edit">
      {g.about && <p className="tiny">{g.about}</p>}
      {g.ads_why && <p className="tiny">Из правил группы: «{g.ads_why}»</p>}
      <div className="sfg-f">
        <label>Название<input value={f.name} maxLength={160} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Страна<select value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}><option value="">Без страны</option>{COUNTRIES.map(([cc, n]) => <option key={cc} value={cc}>{n}</option>)}{f.country && !COUNTRIES.some((x) => x[0] === f.country) && <option value={f.country}>{countryName(f.country)}</option>}</select></label>
        <label>Город<input value={f.city} maxLength={60} placeholder="вся страна" onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
        <label>Язык<select value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value as 'ru' | 'en' })}><option value="ru">Русский</option><option value="en">Английский</option></select></label>
        <label>Людей<input value={f.people} inputMode="numeric" placeholder="впиши сам" onChange={(e) => setF({ ...f, people: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></label>
        <label>Реклама<select value={f.ads} disabled={g.status !== 'in' || paused} onChange={(e) => setF({ ...f, ads: e.target.value as GrpRow['ads'] })}><option value="ask">Публикуем сразу</option><option value="wait">Ждём ответ</option><option value="ok">Админ разрешил</option><option value="no">Нельзя</option></select></label>
      </div>
      <div className="sfg-btns">
        <button type="button" className="p" disabled={busy} onClick={() => void save({ name: f.name, country: f.country, city: f.city, lang: f.lang, people: (f.people || null) as unknown as number | null, ...(f.ads !== g.ads ? { ads: f.ads } : {}) }, 'Сохранил.')}>Сохранить</button>
        <a className="sfg-a" href={g.url} target="_blank" rel="noopener noreferrer">Открыть группу</a>
        <button type="button" disabled={busy} onClick={() => { if (confirm(`Убрать «${g.name}» из списка? Сафир больше не предложит её.`)) void save({ status: 'no' }, 'Убрал из списка.'); }}>Убрать</button>
      </div>
      <p className="tiny">Метка в ссылках этой группы: {g.label}</p>
    </div>
  );
}

function List({ c, setSub }: { c: Ctx; setSub: (x: Sub) => void }) {
  const { s } = c;
  const [cc, setCc] = useState('*');
  const [lang, setLang] = useState('');
  const [plat, setPlat] = useState('');
  const [open, setOpen] = useState(0);
  const [add, setAdd] = useState(false);
  const cfgCc = s.cfg.cc ?? CFG_DEF.cc;
  const have = [...new Set(s.groups.map((g) => g.country).filter((x) => x && !PAUSED.includes(x)))];
  const chips = [...cfgCc, ...have.filter((x) => !cfgCc.includes(x))];
  const cnt = (k: string) => s.groups.filter((g) => (k === '*' ? true : g.country === k)).length;
  const rows = s.groups.filter((g) => (cc === '*' || g.country === cc) && (!lang || g.lang === lang) && (!plat || g.plat === plat));
  const setCountries = async (l: string[], t: string) => { const r = await grpCfg({ cc: l }).catch(() => null); if (!r) { c.say(NET_ERR); return; } c.say(t); setAdd(false); await c.reload(); };
  const chip = (on: boolean, t: ReactNode, f: () => void, cls = '') => <button type="button" className={cls} aria-pressed={on} onClick={f}>{t}</button>;
  const doIt = (g: GrpRow): ReactNode => {
    const stop = groupStop(g);
    const d = s.posts.find((p) => p.gid === g.id && p.status === 'draft');
    if (stop === 'new') return <button type="button" onClick={() => setSub('today')}>Решить</button>;
    if (stop === 'ru_ask') return <button type="button" onClick={() => { c.open(`a${g.id}`); setSub('today'); }}>Решить</button>;
    if (stop === 'ads') return <button type="button" onClick={() => { c.open(`l${g.id}`); setSub('today'); if (!g.letter) void c.letter(g.id); }}>Письмо</button>;
    if (stop) return null;
    if (d) return <button type="button" className="p" onClick={() => { c.open(`p${d.id}`); setSub('today'); }}>{d.day && d.day > dayKey(Date.now()) ? `Пост на ${dm(d.day)}` : 'Пост готов'}</button>;
    return <button type="button" disabled={!!c.busy} onClick={() => { setSub('today'); void c.write(g.id); }}>Написать пост</button>;
  };
  return (
    <div className="sfg-in">
      <div className="sfg-chips">
        {chip(cc === '*', `Все · ${cnt('*')}`, () => setCc('*'))}
        {chips.map((x) => <span key={x}>{chip(cc === x, `${flagOf(x)} ${countryName(x)}${cnt(x) ? ` · ${cnt(x)}` : ''}`, () => setCc(x))}</span>)}
        {chip(cc === '', `🌍 Без страны${cnt('') ? ` · ${cnt('')}` : ''}`, () => setCc(''))}
        {PAUSED.map((x) => <span key={x}>{chip(cc === x, `${flagOf(x)} ${countryName(x)} · пауза${cnt(x) ? ` · ${cnt(x)}` : ''}`, () => setCc(x), 'off')}</span>)}
        {chip(add, '+ страна', () => setAdd(!add))}
      </div>
      {add && <div className="sfg-other"><small>В каких странах искать каждую ночь:</small><div className="kt-chips">{COUNTRIES.filter(([x]) => !PAUSED.includes(x)).map(([x, n]) => { const on = cfgCc.includes(x); return <button key={x} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => { if (on && cfgCc.length === 1) return; void setCountries(on ? cfgCc.filter((y) => y !== x) : [...cfgCc, x], on ? `${n}: больше не ищу.` : `${n}: добавил в поиск.`); }}>{flagOf(x)} {n}</button>; })}</div></div>}
      <div className="sfg-chips sm">
        {chip(!lang, 'Все языки', () => setLang(''))}{chip(lang === 'ru', 'По-русски', () => setLang('ru'))}{chip(lang === 'en', 'По-английски', () => setLang('en'))}<i />
        {chip(!plat, 'Facebook и Telegram', () => setPlat(''))}{chip(plat === 'fb', 'Facebook', () => setPlat('fb'))}{chip(plat === 'tg', 'Telegram', () => setPlat('tg'))}
      </div>
      {!rows.length ? <p className="hq-empty">Здесь пока пусто. Сафир ищет группы каждую ночь, а сейчас можно нажать «Искать сейчас» во вкладке «Сегодня».</p> : (
        <div className="sfg-tbl list" role="table">
          <div className="h" role="row"><span>Группа</span><span>Страна, город</span><span>Язык</span><span>Людей</span><span>Реклама</span><span>Последний наш пост</span><span /></div>
          {rows.map((g) => { const last = donePosts(s.posts, g.id)[0]; return (
            <div key={g.id} className={`rw${open === g.id ? ' open' : ''}`}>
              <div className="r" role="row">
                <button type="button" className="nm" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? 0 : g.id)}><Pf p={g.plat} /><b>{g.name}</b></button>
                <span data-l="Где">{place(g)}</span><span data-l="Язык">{g.lang.toUpperCase()}</span>
                <span data-l="Людей">{g.people ? nf(g.people) : <button type="button" className="sfg-lk" onClick={() => setOpen(g.id)}>впишешь сам</button>}</span>
                <span data-l="Реклама"><Ads g={g} /></span>
                <span data-l="Последний пост">{PAUSED.includes(g.country) || g.ads === 'no' ? 'не публикуем' : last ? `${dm(last.done_at!)} · ${svcN(last.svc)}` : 'ещё не было'}</span>
                <span className="sfg-btns s">{doIt(g)}</span>
              </div>
              {open === g.id && <GroupEdit key={`${g.id}${g.people}`} g={g} c={c} onClose={() => setOpen(0)} />}
            </div>); })}
        </div>)}
      <div className="sfg-warn"><b>🇷🇺 Почему Россия на паузе.</b> С 1 января 2027 реклама в Telegram там запрещена, в Facebook она уже под запретом. Штраф до 500 тысяч рублей, отвечают и рекламодатель, и тот, кто разместил, то есть под ударом и админ группы. Источник: <a href="https://www.interfax.ru/russia/1135469" target="_blank" rel="noopener noreferrer">Интерфакс, 14 декабря 2026</a>. Российские группы Сафир только собирает в список. В русских группах без страны он перед первым постом спросит тебя.</div>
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

function Grid({ c, setSub }: { c: Ctx; setSub: (x: Sub) => void }) {
  const { s } = c;
  const cfg = { ...CFG_DEF, ...s.cfg };
  const [all, setAll] = useState(false);
  const groups = s.groups.filter((g) => !groupStop(g));
  const used = new Set(s.posts.map((p) => p.svc));
  const cols = PRODUCTS.filter((p) => adOn(s.cfg, p.id) || used.has(p.id));
  const now = Date.now(), today = dayKey(now);
  const set = async (p: { pause?: number; again?: number; day_max?: number }) => { const r = await grpCfg(p).catch(() => null); if (!r) c.say(NET_ERR); else await c.reload(); };
  const cell = (g: GrpRow, id: string, next: string) => {
    const done = donePosts(s.posts, g.id).find((p) => p.svc === id);
    const dr = s.posts.find((p) => p.gid === g.id && p.svc === id && p.status === 'draft');
    if (dr) return <td key={id} className="c2"><button type="button" onClick={() => { c.open(`p${dr.id}`); setSub('today'); }}>{(dr.day || '') <= today ? 'сегодня' : dm(dr.day!)}</button></td>;
    const why = pairStop(g, id, s.posts, s.cfg, now);
    if (done && why === 'again') return <td key={id} className="c1" title={`Снова можно с ${dm(Date.parse(done.done_at!) + cfg.again * DAY)}`}>{dm(done.done_at!)} ✓</td>;
    if (why === 'nofit') return <td key={id} className="c3">не для них</td>;
    if (why === 'free') return <td key={id} className="c3" title="Первые два поста в новой группе только о бесплатном">позже</td>;
    if (why === 'off') return <td key={id} className="c3">выключен</td>;
    return <td key={id} className={next === id ? 'cn' : 'c0'}><button type="button" disabled={!!c.busy} aria-label={`Написать пост: ${svcN(id)}, ${g.name}`} onClick={() => { setSub('today'); void c.write(g.id, id); }}>{next === id ? 'следующий' : done ? dm(done.done_at!) : why === 'season' ? 'не сезон' : '·'}</button></td>;
  };
  return (
    <div className="sfg-in">
      <div className="sfg-set">
        <span>Пауза между постами в одной группе <Num v={cfg.pause} a={1} b={90} set={(n) => void set({ pause: n })} /> {plural(cfg.pause, 'день', 'дня', 'дней')}</span>
        <span>Тот же продукт снова через <Num v={cfg.again} a={10} b={360} set={(n) => void set({ again: Math.max(10, n) })} /> {plural(cfg.again, 'день', 'дня', 'дней')}</span>
        <span>Постов в день не больше <Num v={cfg.day_max} a={1} b={10} set={(n) => void set({ day_max: n })} /></span>
      </div>
      {!groups.length ? <p className="hq-empty">Таблица появится, когда возьмёшь первую группу.</p> : <>
        <div className="sfg-gridw"><table className="sfg-grid"><thead><tr><th>Группа</th><th>Можно с</th>{cols.map((p) => <th key={p.id}>{p.n}</th>)}</tr></thead>
          <tbody>{(all ? groups : groups.slice(0, 30)).map((g) => { const at = nextAt(g, s.posts, s.cfg); const draft = s.posts.some((p) => p.gid === g.id && p.status === 'draft'); const next = draft ? '' : rankFor(g, s.posts, s.cfg)[0] || ''; return (
            <tr key={g.id}><th scope="row"><Pf p={g.plat} /> {g.name}</th><td><b>{at > now && dayKey(at) > today ? dm(at) : 'сегодня'}</b></td>{cols.map((p) => cell(g, p.id, next))}</tr>); })}</tbody></table></div>
        {groups.length > 30 && !all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать все {groups.length}</button>}
        <p className="sfg-leg"><span className="sfg-tag c1">дата ✓</span> уже публиковали <span className="sfg-tag c2">сегодня</span> пост готов <span className="sfg-tag cn">следующий</span> выберет Сафир <span className="sfg-tag c3">не для них</span> не подходит группе. Точка: ещё не было. Нажми на клетку, и Сафир напишет пост для этой пары.</p></>}
    </div>
  );
}

/** One advice from the numbers, no model: the service that brings most people per post, and a country without it. */
export function advice(s: GrpState): { t: string; gid?: number; svc?: string } {
  const by: Record<string, { n: number; c: number }> = {};
  for (const p of s.posts) if (p.status === 'done') { const o = (by[p.svc] ??= { n: 0, c: 0 }); o.n++; o.c += p.clicks; }
  const top = Object.entries(by).filter(([, o]) => o.c > 0).sort((a, b) => b[1].c / b[1].n - a[1].c / a[1].n)[0];
  if (!top || Object.values(by).reduce((n, o) => n + o.n, 0) < 3) return { t: 'Пока мало постов, чтобы сравнивать. Совет появится после трёх.' };
  const [id, o] = top;
  const g = s.groups.find((x) => !groupStop(x) && !pairStop(x, id, s.posts, s.cfg) && !s.posts.some((p) => p.gid === x.id && p.status === 'draft'));
  return { t: `Лучше всего заходит «${svcN(id)}»: в среднем ${nf(Math.round(o.c / o.n))} ${plural(Math.round(o.c / o.n), 'переход', 'перехода', 'переходов')} с поста.${g ? ` Попробовать в «${g.name}»?` : ''}`, ...(g ? { gid: g.id, svc: id } : {}) };
}

function Summary({ c, setSub }: { c: Ctx; setSub: (x: Sub) => void }) {
  const { s } = c;
  const from = Date.now() - 30 * DAY;
  const done = s.posts.filter((p) => p.status === 'done');
  const month = done.filter((p) => Date.parse(p.done_at!) > from);
  const rows = s.groups.filter((g) => g.clicks > 0 || done.some((p) => p.gid === g.id)).sort((a, b) => b.clicks - a.clicks);
  const max = Math.max(1, ...rows.map((g) => g.clicks));
  const sum = (k: 'clicks' | 'opened') => rows.reduce((n, g) => n + g[k], 0);
  const a = advice(s);
  const back = async (p: GrpPost) => { const r = await grpPost(p.id, 'back').catch(() => null); c.say(r?.r === 'ok' ? 'Вернул в «Сегодня».' : r?.r === 'busy' ? 'В этой группе уже есть другой готовый пост.' : NET_ERR); if (r?.r === 'ok') await c.reload(); };
  return (
    <div className="sfg-in">
      <h3>За 30 дней</h3>
      <div className="sfg-kp"><div><b>{s.groups.filter((g) => g.status === 'in' && !PAUSED.includes(g.country) && g.ads !== 'no').length}</b>групп в работе</div><div><b>{month.length}</b>{plural(month.length, 'пост вышел', 'поста вышло', 'постов вышло')}</div><div><b>{nf(sum('clicks'))}</b>{plural(sum('clicks'), 'переход', 'перехода', 'переходов')}</div><div><b>{nf(sum('opened'))}</b>открыли приложение</div></div>
      {!rows.length ? <p className="hq-empty">Здесь появятся группы после первого поста: у каждой своя метка в ссылке, и видно, сколько людей пришло.</p> : (
        <table className="sfg-sum"><thead><tr><th>Группа</th><th>Переходы</th><th>Открыли приложение</th></tr></thead><tbody>{rows.map((g) => <tr key={g.id}><td>{g.name}</td><td><i style={{ width: `${Math.round((g.clicks / max) * 60)}%` }} />{nf(g.clicks)}</td><td>{nf(g.opened)}</td></tr>)}</tbody></table>)}
      <div className="sfg-why"><b>Совет Сафира:</b> {a.t}{a.gid && <> <button type="button" className="sfg-lk" disabled={!!c.busy} onClick={() => { setSub('today'); void c.write(a.gid!, a.svc); }}>Написать пост</button></>}</div>
      {month.length > 0 && <details className="sfg-det"><summary>Что вышло за 30 дней · {month.length}</summary>{month.sort((x, y) => Date.parse(y.done_at!) - Date.parse(x.done_at!)).map((p) => <div key={p.id}><span>{dm(p.done_at!)} · {svcN(p.svc)} · {s.groups.find((g) => g.id === p.gid)?.name || 'группа убрана'} · {nf(p.clicks)} {plural(p.clicks, 'переход', 'перехода', 'переходов')}</span>{Date.now() - Date.parse(p.done_at!) < 2 * DAY && <button type="button" className="sfg-lk" onClick={() => void back(p)}>Вернуть</button>}</div>)}</details>}
      <p className="tiny">Переходы: разные люди, которые открыли ссылку группы. «Открыли приложение»: из них зашли в само приложение, а не только на страницу сервиса.</p>
    </div>
  );
}

/** The state of «Группы»: loaded by the room, so that the tab can show its number. */
export function useGroups() {
  const [s, setS] = useState<GrpState | null>(null);
  const [err, setErr] = useState('');
  const reload = async () => { try { setS(await grpLoad()); setErr(''); } catch (e) { setErr(String((e as Error).message) === 'nosql' ? 'nosql' : 'net'); } };
  useEffect(() => { void reload(); }, []);
  return { s, err, reload, n: grpToday(s).n };
}

export function SafirGroups({ g }: { g: ReturnType<typeof useGroups> }) {
  const { s, err, reload } = g;
  const [sub, setSub] = useState<Sub>('today');
  const [sel, setSel] = useState('');
  const [busy, setBusy] = useState('');
  const [finding, setFinding] = useState(false);
  const [msg, setMsg] = useState('');
  if (err === 'nosql') return <p className="tiny hk-warn">«Группам» нужна своя таблица: запусти supabase/safir-groups.sql в Supabase.</p>;
  if (!s) return err ? <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={() => void reload()}>Ещё раз</button></p> : <p className="tiny">Загружаю…</p>;
  const open = (k: string) => { setSel(k); setMsg(''); setTimeout(() => { if (matchMedia('(max-width: 899px)').matches) document.querySelector('.sfg-r')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); };
  const c: Ctx = {
    s, reload, busy, say: setMsg, open,
    write: async (gid, svc, not) => {
      if (busy) return;
      const cur = s.posts.find((p) => p.gid === gid && p.status === 'draft');
      if (cur) setSel(`p${cur.id}`);
      setBusy(`w${gid}`); setMsg('Сафир пишет пост, до 30 секунд…');
      const r = await grpOp<{ id?: number; day?: string }>('grp_write', { gid, svc, not });
      if (r.error) { setBusy(''); setMsg(opErr(r)); return; }
      await reload(); setBusy(''); if (r.id) open(`p${r.id}`);
      setMsg(r.day ? `Пост готов. В этой группе ещё пауза, он появится в «Сегодня» ${dm(r.day)}.` : '');
    },
    // «Берём»: the post at once; a Russian group without a country asks him first
    take: async (gid) => {
      const g = await grpLoad().then((x) => x?.groups.find((y) => y.id === gid)).catch(() => undefined);
      await reload();
      if (!g) return;
      const stop = groupStop(g);
      if (stop === 'ru_ask') { open(`a${gid}`); return; }
      if (stop) return;
      open(`w${gid}`); await c.write(gid);
    },
    writeAll: async (gids) => {
      if (busy) return;
      let n = 0, bad = '';
      for (const gid of gids) {
        setBusy(`w${gid}`); setMsg(`Сафир пишет посты: ${n + 1} из ${gids.length}…`);
        const r = await grpOp<{ id?: number }>('grp_write', { gid });
        if (r.error) { bad = opErr(r); break; }
        n++; await reload();
      }
      setBusy(''); setMsg(bad || `Готово, постов: ${n}. Копируй и публикуй.`);
    },
    letter: async (gid, again) => {
      if (busy) return;
      setBusy(`l${gid}`);
      const r = await grpOp('grp_letter', { gid, again });
      if (r.error) setMsg(opErr(r));
      await reload(); setBusy('');
    },
  };
  const find = async () => {
    setFinding(true); setMsg('');
    const r = await grpOp<{ n?: number; ru?: number; read?: number; full?: number }>('grp_find');
    setFinding(false);
    setMsg(r.error ? opErr(r) : r.full ? `Сначала разбери новые группы, их уже ${r.full}.` : r.n ? `Нашёл новых: ${r.n}${r.ru ? `, и ещё ${r.ru} из России в список на паузе` : ''}.` : `Просмотрел ${r.read || 0}, подходящих новых нет. Следующий поиск возьмёт другие города.`);
    await reload();
  };
  const t = grpToday(s);
  const TABS: [Sub, string][] = [['today', 'Сегодня'], ['list', 'Группы'], ['svc', 'Наши продукты'], ['grid', 'Что где было'], ['sum', 'Итоги']];
  return (
    <div className="sfg">
      <div className="sfg-st" role="tablist">{TABS.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={sub === k} onClick={() => { setSub(k); setMsg(''); }}>{n}{k === 'today' && t.n > 0 && <b>{t.n}</b>}</button>)}</div>
      {msg && <p className="sfg-msg" role="status">{msg}</p>}
      {sub === 'today' && <Today c={c} sel={sel} find={() => void find()} finding={finding} />}
      {sub === 'list' && <List c={c} setSub={setSub} />}
      {sub === 'svc' && <Products c={c} />}
      {sub === 'grid' && <Grid c={c} setSub={setSub} />}
      {sub === 'sum' && <Summary c={c} setSub={setSub} />}
    </div>
  );
}
