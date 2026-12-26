// «Публикации» → «Неделя» → «+ пост» (17.12.2026, mockup /mnt/project-files/safir-post-tools approved by Ильгиз).
// The window is in two parts: on the left the post itself (format, time, idea, draft, screen, «Поставить»), on the right
// the tools of Сафир that already know the slot: ✦ Сценарист (ideas and the script for this day, hour and network,
// without the topics already in the week), 📱 Экраны (real screens that fit, free), 💬 Спросить (Сафир about this post),
// 📈 Сила (a score and what to raise, free). On a phone the tools are buttons at the bottom, each opens a sheet.
// Server: the same acts as the Writer (wr_ideas / wr_script / wr_fix with ctx, wr_send with shot) and 'add' for the quick way.
import { useState } from 'react';
import { AiWork } from './Prog';
import { AgentAsk } from './AgentAsk';
import { TeamFace } from './TeamFace';
import { errText, fromLocal, sfBestHour, toLocal } from './SafirPost';
import { NET, QUICK, Script, wrErr } from './SafirWriter';
import { svcOfPost } from './SafirPics';
import { OwnPost, Tiles, Where, WhereBar } from './SafirOwn';
import { TimePick } from './SafirTime';
import {
  WR_LIMIT, safirOp, sfShots, wrSet,
  type SafirState, type SfItem, sfConn, type SfPlat, type SfShot, type WrKind, type WrRow, type WrScript,
} from '../safir';

const DAY = 86400000;
const TIMES = ['07:30', '08:30', '12:30', '19:00'];
const BEST: Record<WrKind, string> = { tg: '08:30', ig: '12:30', reel: '19:00', reel30: '19:00' };
const dkey = (t: number | string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
const dayName = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', timeZone: 'Europe/Amsterdam' });
type Tab = 'wr' | 'shots' | 'ask' | 'power';
const TABS: [Tab, string, string][] = [['wr', '✦', 'Сценарист'], ['shots', '📱', 'Экраны'], ['ask', '💬', 'Спросить'], ['power', '📈', 'Сила']];

/** The screen the post will show: the one he picked, or the one the model put in the script. */
export function screenIn(kind: WrKind, v: WrScript | null, shot: string): string {
  if (shot) return shot === 'none' ? '' : shot;
  if (!v) return '';
  if (kind === 'tg') return v.screen && v.screen !== 'none' ? v.screen : '';
  const list = kind === 'ig' ? v.slides || [] : v.beats || [];
  return list.find((x) => x.screen && x.screen !== 'none')?.screen || '';
}

/** The text of the post as one string (for «Спросить» and the checks). */
export function textOf(kind: WrKind, v: WrScript | null): string {
  if (!v) return '';
  if (kind === 'tg') return [v.title, v.quote, ...(v.paras || []), v.cta].filter(Boolean).join('\n');
  if (kind === 'ig') return [v.title, ...(v.slides || []).map((x, i) => `Слайд ${i + 1}: ${x.d}`), v.caption, (v.tags || []).map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n');
  return [v.title, ...(v.beats || []).map((b) => `${b.t}: ${b.shot}${b.onscreen ? ` (на экране: ${b.onscreen})` : ''}`), v.caption, (v.tags || []).map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n');
}

export interface Check { id: string; st: 'ok' | 'mid' | 'no'; t: string; w: number; fix?: { l: string; ask?: string; time?: string; tab?: Tab } }
/** «📈 Сила»: plain checks of the draft (free, no model). The score is the share of the weights that pass. */
export function powerOf(kind: WrKind, v: WrScript | null, o: { screen: string; tm: string; best: number | null; week: string[] }): { score: number; list: Check[] } {
  if (!v) return { score: 0, list: [] };
  const reel = kind === 'reel' || kind === 'reel30';
  const first = (kind === 'tg' ? v.paras?.[0] : kind === 'ig' ? v.slides?.[0]?.d : v.beats?.[0]?.onscreen || v.beats?.[0]?.shot) || '';
  const end = (kind === 'tg' ? [...(v.paras || [])].pop() : v.caption) || '';
  const all = textOf(kind, v);
  const hook = first.length > 0 && first.length <= 140 && /[?!0-9]|ты|тебе|знаком/i.test(first);
  const list: Check[] = [];
  list.push(hook ? { id: 'hook', st: 'ok', t: 'Крючок в первой строке', w: 25 }
    : { id: 'hook', st: first.length > 140 ? 'no' : 'mid', t: first.length > 140 ? 'Первая строка длинная, крючок теряется' : 'Первая строка не цепляет: нет вопроса, цифры или обращения', w: 25, fix: { l: 'Усилить', ask: 'сильнее крючок в первой строке: короткий вопрос, цифра или обращение к читателю' } });
  list.push(o.screen ? { id: 'screen', st: 'ok', t: 'Настоящий экран сервиса', w: 15 }
    : { id: 'screen', st: v.link && v.link !== '/' ? 'no' : 'mid', t: v.link && v.link !== '/' ? 'Пост про сервис, а настоящего экрана нет' : 'Нет настоящего экрана (можно, если пост не про сервис)', w: 15, fix: { l: 'Подобрать', tab: 'shots' } });
  const cta = Boolean(v.cta) || /living-muslim\.app|ссылк|👉/i.test(all);
  list.push(cta ? { id: 'cta', st: 'ok', t: 'Есть призыв и ссылка', w: 15 }
    : { id: 'cta', st: 'no', t: 'Нет призыва к действию', w: 15, fix: { l: 'Добавить', ask: 'добавь в конце короткий призыв к действию со ссылкой на нужную страницу living-muslim.app' } });
  list.push(/\?/.test(end) ? { id: 'q', st: 'ok', t: 'Вопрос читателям в конце', w: 10 }
    : { id: 'q', st: 'no', t: 'Нет вопроса читателям в конце', w: 10, fix: { l: 'Добавить', ask: 'добавь в самом конце простой вопрос читателям, чтобы им захотелось ответить в комментариях' } });
  if (kind === 'tg') {
    const n = all.length;
    list.push(n <= 1300 ? { id: 'len', st: 'ok', t: `Длина хорошая (${n} знаков)`, w: 10 }
      : { id: 'len', st: 'mid', t: `Длинно для канала (${n} знаков)`, w: 10, fix: { l: 'Короче', ask: 'короче: оставь самое сильное, до 900 знаков' } });
  } else {
    const n = (v.tags || []).length;
    list.push(n >= 3 && n <= 12 ? { id: 'tags', st: 'ok', t: `Хэштеги (${n})`, w: 10 }
      : { id: 'tags', st: 'mid', t: n ? `Хэштегов ${n}, лучше 5–10` : 'Нет хэштегов', w: 10, fix: { l: 'Поправить', ask: 'поставь 6–8 точных хэштегов: 2 широких, остальные узкие по теме' } });
  }
  list.push(v.check ? { id: 'rules', st: 'ok', t: `Правила Сафира${reel ? ' (без лиц, без музыки)' : ' (аят и хадис из базы, без лиц)'}`, w: 15 }
    : { id: 'rules', st: 'mid', t: 'Сценарист не отметил проверку правил', w: 15, fix: { l: 'Проверить', ask: 'проверь пост по правилам Сафира и исправь, что нарушает' } });
  if (o.best !== null) {
    const h = Number(o.tm.slice(0, 2));
    const near = Math.abs(h - o.best) <= 1;
    const bt = `${String(o.best).padStart(2, '0')}:${o.best === 8 ? '30' : '00'}`;
    list.push(near ? { id: 'time', st: 'ok', t: 'Время совпадает с лучшим часом твоих постов', w: 10 }
      : { id: 'time', st: 'mid', t: `Твои посты лучше заходят около ${String(o.best).padStart(2, '0')}:00`, w: 10, fix: { l: bt, time: bt } });
  }
  const t = (v.title || '').toLowerCase().split(/[^а-яёa-z]+/).filter((x) => x.length > 4);
  const twin = o.week.find((w) => t.filter((x) => w.toLowerCase().includes(x.slice(0, -1))).length >= 2);
  if (twin) list.push({ id: 'twin', st: 'mid', t: `Похоже на пост недели: «${twin}»`, w: 10, fix: { l: 'Другой угол', ask: `сделай другой угол, чтобы не повторять пост этой недели «${twin}»` } });
  const tot = list.reduce((n, c) => n + c.w, 0);
  const got = list.reduce((n, c) => n + (c.st === 'ok' ? c.w : c.st === 'mid' ? c.w / 2 : 0), 0);
  return { score: Math.round((100 * got) / (tot || 1)), list };
}

/** The networks that take a kind of post (NETS_OF in api/_safir.js). */
const FMT: Record<WrKind, SfPlat[]> = { tg: ['tg', 'ig', 'fb', 'th'], ig: ['ig', 'fb', 'th'], reel: ['ig', 'yt', 'fb', 'th', 'tg'], reel30: ['ig', 'yt', 'fb', 'th', 'tg'] };
/** The text a page of the Штаб asked to put into the new post («Пост в соцсети» of «Рост Никаха»); read once. */
const given = () => { try { const t = sessionStorage.getItem('lm.sfText') ?? ''; if (t) setTimeout(() => sessionStorage.removeItem('lm.sfText'), 0); return t; } catch { return ''; } };
export function NewPost({ ymd, s, onClose, onDone }: { ymd: string; s: SafirState; onClose: () => void; onDone: (id?: number) => void }) {
  // «Пишу сам» (26.12.2026): the last choice is remembered on this device
  const [text0] = useState(given);
  const [mine, setMineS] = useState(() => { if (text0) return true; try { return localStorage.getItem('lm.sfMine') === '1'; } catch { return false; } });
  const setMine = (v: boolean) => { setMineS(v); try { localStorage.setItem('lm.sfMine', v ? '1' : '0'); } catch { /* private mode */ } };
  // «Куда публикуем?» comes first (Ильгиз, 26.12.2026); the kinds of posts and the texts follow the networks he chose
  const [to, setTo] = useState<SfPlat[]>([]);
  const [asked, setAsked] = useState(false);
  const [pick, setPick] = useState(false);
  const [kind, setKind] = useState<WrKind>('tg');
  const [tm, setTm] = useState(BEST.tg);
  const [own, setOwn] = useState(false);
  const [wish, setWish] = useState(text0);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [row, setRow] = useState<WrRow | null>(null);
  const [tab, setTab] = useState<Tab>('wr');
  const [sheet, setSheet] = useState(false);
  const [shot, setShot] = useState('');
  const [how, setHow] = useState<'phone' | 'raw'>('phone');
  const [ask, setAsk] = useState('');
  const [more, setMore] = useState(false);
  const at = fromLocal(`${ymd}T${tm}`);
  const past = Date.parse(at) < Date.now() + 5 * 60e3;
  const title = new Date(`${ymd}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const short = new Date(`${ymd}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  const fits0 = (k: WrKind) => FMT[k].filter((p) => to.includes(p) && sfConn(s, p));
  const nets = fits0(kind);
  const out = to.filter((p) => !nets.includes(p));
  const kinds: [WrKind, string][] = ([['tg', 'Пост'], ...(to.includes('ig') ? [['ig', 'Карусель'] as [WrKind, string]] : []), ['reel', 'Ролик 8 с'], ['reel30', 'Ролик 30 с']] as [WrKind, string][]).filter(([k]) => fits0(k).length > 0);
  // the week around the day: what is already planned (the Writer must not repeat it)
  const t0 = Date.parse(`${ymd}T12:00:00Z`);
  const week = s.items.filter((x) => x.at && x.status !== 'skip' && Math.abs(Date.parse(x.at) - t0) < 4 * DAY).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!));
  const ctx = `Slot: ${title} (${ymd}), ${tm} Amsterdam. Networks: ${nets.map((p) => NET[p]).join(', ') || 'none connected yet'}.
${week.length ? `Already planned around this day:\n${week.map((x: SfItem) => `- ${dayName(x.at!)} ${toLocal(x.at).slice(11, 16)} · ${x.kind === 'reel' ? 'reel' : 'post'} · ${x.topic}`).join('\n')}` : 'Nothing else planned around this day.'}`;
  const v = row?.vers?.[row.cur]?.s || null;
  const rk = row?.kind || kind;
  const scr = screenIn(rk, v, shot);
  const shots = sfShots(s);
  const scrOf = (id: string): SfShot | undefined => shots.find((z) => z.id === id);
  const svc = svcOfPost({ link: v?.link || '', topic: `${v?.title || ''} ${wish}` });
  const pw = powerOf(rk, v, { screen: scr, tm, best: sfBestHour(s), week: week.map((x) => x.topic) });
  const used = s.st?.wr;
  const left = (Number(s.cfg.wr_limit) || WR_LIMIT) - (used?.d === dkey(Date.now()) ? used.n : 0);

  const pickKind = (k: WrKind) => {
    if (k === kind) return;
    setKind(k); if (!own) setTm(BEST[k]);
    // the script was written for another format: start again (it stays in «✦ Сценарист» → «Мои сценарии»)
    if (row) { setRow(null); setShot(''); setSay('Формат другой, поэтому сценарий начнём заново. Прошлый остался во вкладке «✦ Сценарист».'); }
  };
  const call = async (what: string, body: Record<string, unknown>) => {
    setBusy(what); setSay('');
    const x = await safirOp<{ ok?: boolean; row?: WrRow }>({ ...body, ctx });
    setBusy('');
    if (x.error || !x.row) { setSay(wrErr(x)); return null; }
    setRow(x.row);
    return x.row;
  };
  const ideas = () => call('ideas', row ? { act: 'wr_ideas', id: row.id } : { act: 'wr_ideas', kind, topic: wish.trim(), who: 'all', feel: '' });
  const take = async (i: number) => { if (row && await call(`s${i}`, { act: 'wr_script', id: row.id, pick: i })) setMore(false); };
  const fix = (a: string) => { if (row && v && a.trim()) { setAsk(''); setTab('wr'); call('fix', { act: 'wr_fix', id: row.id, ask: a.trim(), from: row.cur }); } };
  const pickV = async (i: number) => { if (!row) return; setRow({ ...row, cur: i }); await wrSet(row.id, { cur: i }).catch(() => null); };
  // the quick way of before: one call, Сафир writes the draft himself
  const quick = async (mine: boolean) => {
    if (busy || past || !nets.length || (mine && wish.trim().length < 3)) return;
    setBusy('add'); setSay('');
    const r = await safirOp<{ ok?: boolean; id?: number }>({ act: 'add', at, kind: kind === 'reel30' ? 'reel' : kind, wish: mine ? wish.trim() : '', plats: nets });
    setBusy('');
    if (r.error) { setSay(r.error === 'time' ? 'Это время уже прошло, выбери другое.' : errText(r)); return; }
    onDone(r.id);
  };
  const put = async () => {
    if (!row || !v || busy || past || !nets.length) return;
    setBusy('send'); setSay('');
    const x = await safirOp<{ ok?: boolean; item?: number }>({ act: 'wr_send', id: row.id, v: row.cur, at, plats: nets, to: true, shot });
    if (x.error || !x.item) { setBusy(''); setSay(wrErr(x)); return; }
    // «как есть»: the screen without the phone frame (the album of the post)
    const z = scr ? scrOf(scr) : undefined;
    if (rk === 'tg' && how === 'raw' && z) await safirOp({ act: 'album', id: x.item, pics: [{ u: z.u, how: 'raw', shot: z.id }] }).catch(() => null);
    setBusy('');
    onDone(x.item);
  };
  const open = (t: Tab) => { setTab(t); setSheet(true); };

  const wr = <>
    <p className="tiny snp-ctx">Знает: {title}, {tm} · {nets.map((p) => NET[p]).join(' + ') || 'сети не подключены'}{week.length ? ` · рядом в неделе: ${week.slice(0, 4).map((x) => `${dayName(x.at!)} «${x.topic}»`).join(', ')}, поэтому не повторяет` : ''}</p>
    {!row && <>
      <p className="tiny">{wish.trim() ? `Тема: «${wish.trim()}»` : 'Тема пустая: Сценарист предложит сам, что зайдёт в этот день.'}</p>
      <button type="button" className="p snp-go" disabled={!!busy || left <= 0} onClick={ideas}>✦ 5 идей под этот день</button>
    </>}
    {busy === 'ideas' && <AiWork steps={['Смотрю неделю', 'Отбрасываю слабое', 'Пишу 5 идей']} now={1} typical="обычно 30–60 с" />}
    {row && v && <button type="button" className="link-btn" onClick={() => setMore(!more)}>{more ? 'Скрыть идеи' : `Другие идеи (${row.ideas.length - 1})`}</button>}
    {row && (!v || more) && row.ideas.map((x, i) => <div key={i} className={`snp-idea${row.pick === i && v ? ' on' : ''}`}>
      {row.pick === i && v ? <span className="sf-k sf-mine">в посте ✓</span> : x.power >= 5 ? <span className="sf-k sf-mine">сильнее всех</span> : null}
      <b>«{x.title}»</b><p>{x.logline}</p><p className="wr-hk">Крючок: {x.hook}</p>
      {!(row.pick === i && v) && <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => take(i)}>{busy === `s${i}` ? 'Пишу пост, около минуты…' : 'Взять'}</button>}
    </div>)}
    {row && (!v || more) && <button type="button" className="ghost-btn" disabled={!!busy || left <= 0} onClick={ideas}>{busy === 'ideas' ? 'Придумываю ещё…' : '↻ Ещё 5 идей'}</button>}
    {busy.startsWith('s') && <AiWork steps={['Строю драматургию', 'Пишу пост', 'Проверяю правила']} now={1} typical="обычно около минуты" />}
    {v && <>
      <p className="tiny">Доработать то, что в посте</p>
      <div className="kt-chips">{QUICK.slice(0, 7).map((q) => <button key={q} type="button" disabled={!!busy} onClick={() => fix(q)}>{q}</button>)}</div>
      <textarea rows={2} maxLength={800} value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Напиши, что поменять…" />
      <div className="kt-acts"><button type="button" disabled={!!busy || ask.trim().length < 2} onClick={() => fix(ask)}>✎ Доработать</button>
        <button type="button" disabled={!!busy} onClick={() => row && call('fix', { act: 'wr_fix', id: row.id, ask: '', from: row.cur })}>↻ Другой вариант</button></div>
      {busy === 'fix' && <AiWork steps={['Перечитываю пост', 'Переписываю']} now={1} typical="обычно около минуты" />}
      {row && row.vers.length > 1 && <div className="wr-ver">{row.vers.map((_, i) => <button key={i} type="button" aria-pressed={row.cur === i} onClick={() => pickV(i)}>v{i + 1}</button>)}<span className="tiny">можно вернуться к любой версии</span></div>}
      {row?.vers[row.cur]?.say && <p className="wr-ai">{row.vers[row.cur].say}</p>}
    </>}
    <p className="tiny">Opus 5.5, 2–6 центов за просьбу · сегодня осталось {Math.max(0, left)} из {Number(s.cfg.wr_limit) || WR_LIMIT}</p>
  </>;

  const fits = shots.filter((z) => svc && z.svc === svc);
  const rest = shots.filter((z) => !(svc && z.svc === svc));
  const shotsTab = <>
    <p className="tiny">{v ? (scr ? `В посте: ${scrOf(scr)?.n || scr}${shot ? '' : ' (выбрал Сценарист)'}` : 'В посте пока нет настоящего экрана.') : 'Выбери экран сейчас, он встанет в пост, который напишет Сценарист.'}</p>
    <div className="snp-shots">{[...fits, ...rest].slice(0, 24).map((z) => <button key={z.id} type="button" className={`snp-sh${scr === z.id ? ' on' : ''}`} onClick={() => setShot(scr === z.id && shot ? '' : z.id)}>
      {fits.includes(z) && <span className="snp-fit">подходит</span>}<img src={z.u} alt="" loading="lazy" /><span>{z.n}{scr === z.id ? ' ✓' : ''}</span></button>)}</div>
    <div className="kt-chips"><button type="button" aria-pressed={shot === 'none'} onClick={() => setShot(shot === 'none' ? '' : 'none')}>Без экрана</button>{shot && shot !== 'none' && <button type="button" onClick={() => setShot('')}>Как решил Сценарист</button>}</div>
    {rk === 'tg' && <><p className="tiny">Как показать</p>
      <div className="kt-chips"><button type="button" aria-pressed={how === 'phone'} onClick={() => setHow('phone')}>в рамке телефона ★</button><button type="button" aria-pressed={how === 'raw'} onClick={() => setHow('raw')}>как есть</button></div></>}
    <p className="tiny">Бесплатно. «подходит» = экран того сервиса, о котором пост. Загрузить свои экраны — во вкладке «📱 Экраны» наверху, свою картинку — у готового поста («📷 Своя картинка»).</p>
  </>;

  const askTab = <AgentAsk agent="safir" box={`np${ymd}`} ctx={`${ctx}\nFormat: ${rk}. ${v ? `The draft now:\n${textOf(rk, v)}\nScreen: ${scr ? scrOf(scr)?.n || scr : 'none'}` : `No draft yet. His idea: ${wish.trim() || 'none'}`}`}
    hint="Спроси Сафира про этот пост: он видит черновик, неделю и цифры вышедших постов. Около 1 цента."
    chips={['Какое время лучше для этой темы?', 'Понятно ли это новичку?', 'Что убрать, чтобы было сильнее?', 'Какие хэштеги поставить?']} />;

  const powerTab = !v ? <p className="tiny">Сила считается, когда в посте есть текст от Сценариста. «Придумай сам» проверяется у готового поста в неделе.</p> : <>
    <div className="snp-score"><div className="snp-ring" style={{ background: `conic-gradient(${pw.score >= 80 ? 'var(--green-2)' : pw.score >= 60 ? '#b58322' : '#c2416e'} 0 ${pw.score}%, var(--line) ${pw.score}% 100%)` }}><i>{pw.score}</i></div>
      <p className="tiny">{pw.score >= 85 ? 'Сильный пост.' : `Что поднимет его выше: ${pw.list.filter((c) => c.st !== 'ok').length}.`} Проверка бесплатная, «исправить» = правка Сценариста (центы).</p></div>
    {pw.list.map((c) => <div key={c.id} className="snp-ck"><span className={`snp-s ${c.st}`}>{c.st === 'ok' ? '✓' : c.st === 'mid' ? '!' : '✕'}</span><span>{c.t}</span>
      {c.st !== 'ok' && c.fix && <button type="button" className="snp-fx" disabled={!!busy} onClick={() => { if (c.fix!.time) { setOwn(true); setTm(c.fix!.time); } else if (c.fix!.tab) setTab(c.fix!.tab); else if (c.fix!.ask) fix(c.fix!.ask); }}>{c.fix.l}</button>}</div>)}
  </>;
  const bad = pw.list.filter((c) => c.st !== 'ok').length;
  const sw = <div className="own-seg"><button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>✦ С Сафиром</button><button type="button" aria-pressed={mine} onClick={() => setMine(true)}>✎ Пишу сам</button></div>;
  // a kind that none of the chosen networks takes gives way to the first that fits
  const choose = (v: SfPlat[]) => { setTo(v); if (v.length && !FMT[kind].some((p) => v.includes(p))) pickKind(v.join() === 'yt' ? 'reel' : 'tg'); if (kind === 'ig' && !v.includes('ig')) pickKind('tg'); };
  if (!asked) return <div className="kt-dr sf-addsheet"><div className="kt-hd"><TeamFace id="safir" size={22} /><b>Новый пост · {title}</b><button type="button" className="link-btn" onClick={onClose} aria-label="Закрыть">×</button></div>
    <Where s={s} on={to} set={choose} onNext={() => { setAsked(true); setTimeout(() => document.querySelector('.sf-addsheet')?.scrollIntoView({ block: 'start' }), 30); }} /></div>;
  if (mine) return <OwnPost ymd={ymd} s={s} text0={text0} to={to} onTo={choose} switcher={sw} onClose={onClose} onDone={onDone} />;

  return (
    <div className="kt-dr sf-addsheet snp">
      <div className="kt-hd"><TeamFace id="safir" size={22} /><b>Новый пост · {title}</b><button type="button" className="link-btn" onClick={onClose} aria-label="Закрыть">×</button></div>
      {sw}
      <div className="snp-cols">
        <div className="snp-left">
          <div className="sfo"><WhereBar on={nets} open={pick} toggle={() => setPick(!pick)} note={!pick && out.length ? `${out.map((p) => NET[p]).join(', ')}: ${kind === 'ig' ? 'карусель туда не встаёт' : 'нужен ролик'}` : ''} />
            {pick && <Tiles nets={(['tg', 'ig', 'fb', 'th', 'yt'] as SfPlat[]).filter((p) => sfConn(s, p))} on={to} no={() => ''} toggle={(p) => { const v = to.includes(p) ? to.filter((z) => z !== p) : [...to, p]; if (v.length) choose(v); }} />}</div>
          <p className="tiny">Что это</p>
          <div className="kt-chips">{kinds.map(([k, t]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => pickKind(k)}>{t}</button>)}</div>
          <p className="tiny">Время (Амстердам)</p>
          <div className="kt-chips">{TIMES.map((t) => <button key={t} type="button" aria-pressed={!own && tm === t} onClick={() => { setOwn(false); setTm(t); }}>{t}{t === BEST[kind] ? ' ★' : ''}</button>)}
            <TimePick value={tm} on={own || !TIMES.includes(tm)} onChange={(t) => { setOwn(true); setTm(t); }} /></div>
          {past && <p className="bs-warn">Это время уже прошло, выбери позже.</p>}
          <p className="tiny">Твоя идея (можно пусто)</p>
          <textarea value={wish} rows={2} maxLength={600} onChange={(e) => setWish(e.target.value)} placeholder="Например: как не пропускать Фаджр зимой" />
          {v ? <>
            <p className="tiny">Черновик поста</p>
            <div className="snp-draft"><span className="snp-src">из Сценариста{row?.pick != null ? ` · идея ${row.pick + 1}` : ''}{row && row.vers.length > 1 ? ` · v${row.cur + 1}` : ''}</span>
              <Script k={rk} s={v} />
              {scr && scrOf(scr) && <div className="snp-att"><img src={scrOf(scr)!.u} alt="" className={rk === 'tg' && how === 'raw' ? 'raw' : ''} /><small>📱 Настоящий экран «{scrOf(scr)!.n}»<br />{rk === 'tg' && how === 'raw' ? 'как есть' : 'в рамке телефона'} · <button type="button" className="link-btn" onClick={() => open('shots')}>сменить</button></small></div>}
            </div>
            <p className="tiny">Сила поста: <b className={pw.score >= 80 ? 'snp-good' : ''}>{pw.score} из 100</b>{bad ? <> · {bad} подсказ{bad === 1 ? 'ка' : bad < 5 ? 'ки' : 'ок'} во вкладке <button type="button" className="link-btn" onClick={() => open('power')}>«📈 Сила»</button></> : ''}</p>
            {!nets.length && <p className="bs-warn">Для этого формата ни одна сеть не подключена.</p>}
            {busy === 'send' && <AiWork steps={['Кладу в неделю', 'Рисую картинки по раскадровке']} now={1} typical="обычно до минуты" />}
            {say && <p className="tiny" role="status">{say}</p>}
            <div className="kt-acts"><button type="button" className="p" disabled={!!busy || past || !nets.length} onClick={put}>Поставить в {short}, {tm}</button></div>
            <p className="tiny">Выйдет в: {nets.map((p) => NET[p]).join(', ') || '—'}. Сценарий сохранён и во вкладке «✦ Сценарист».{rk === 'reel' || rk === 'reel30' ? ' Ролик снимается только по кнопке «Снимать» (платно).' : ''}</p>
          </> : <>
            {busy === 'add' && <AiWork steps={['Придумываю', 'Пишу черновик']} now={1} typical={kind === 'tg' || kind === 'ig' ? 'обычно до 30 с' : 'обычно до минуты'} />}
            {say && <p className="tiny" role="status">{say}</p>}
            <p className="tiny snp-hint">Чтобы пост был сильнее, открой ✦ Сценарист: 5 идей под этот день, потом пост с проверкой «📈 Сила».</p>
            <div className="kt-acts">
              <button type="button" className="p" disabled={!!busy || left <= 0} onClick={() => { open('wr'); if (!row) ideas(); }}>✦ Сценарист: 5 идей</button>
              <button type="button" disabled={!!busy || past || wish.trim().length < 3} onClick={() => quick(true)}>Быстро по моей идее</button>
              <button type="button" disabled={!!busy || past} onClick={() => quick(false)}>Придумай сам</button>
            </div>
          </>}
        </div>
        <div className={`snp-right${sheet ? ' open' : ''}`}>
          <div className="snp-tabs">{TABS.map(([k, i, t]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{i} {t}{k === 'power' && v && bad ? <b>{bad}</b> : null}</button>)}
            <button type="button" className="link-btn snp-x" onClick={() => setSheet(false)} aria-label="Свернуть">×</button></div>
          <div className="snp-body">{tab === 'wr' ? wr : tab === 'shots' ? shotsTab : tab === 'ask' ? askTab : powerTab}</div>
        </div>
      </div>
      <div className="snp-dock">{TABS.map(([k, i, t]) => <button key={k} type="button" className={sheet && tab === k ? 'on' : ''} onClick={() => open(k)}><span>{i}</span>{t}{k === 'power' && v ? ` ${pw.score}` : ''}</button>)}</div>
      {sheet && <div className="snp-shade" onClick={() => setSheet(false)} />}
    </div>
  );
}
