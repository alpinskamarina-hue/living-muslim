// «Нужно от тебя» on top of «Штаб» (26.12.2026, макет /mnt/project-files/hq-clear утверждён Ильгизом) instead of «Решение
// дня»: one question in plain words per thing, what happens if he does not answer, one or two buttons. The three most
// important are open, the rest is folded. The full cards of the assistants live under «Посмотреть», nothing is lost.
// «Хадиджа решила сама»: what she decided instead of him, each with a way back, and her rules.
import { useState, type ReactNode } from 'react';
import { TeamFace } from './TeamFace';
import { agentOf, type AgentId } from '../hq';
import { CommentActs } from './HqBlogComment';
import type { BWait } from '../hqBlog';
import { blogApprove, blogMinutes, blogWaiting, blogWhen, type BlogData } from './AdminBlogReview';
import { safirAct, sfIsIg, type SafirState } from '../safir';
import { rsPropsNew, rsTasksPatch, RS_GEN, type RashidState, type RsTask } from '../rashid';
import { ownDone, tkAll, tkAskNo, tkAskOpts, tkReady } from '../teamTasks';
import { humOf, named } from '../plainRules.js';
import { incPlain } from '../incPlain';
import type { HakimState } from './AdminHakim';
import { rashidAccept } from '../rashidAccept';
import { needSnooze, needSnoozed, onePoints } from '../dayOne';
import { SELF_RULES, selfRows } from '../khSelf';
import { kzAlertDone, kzBudSet, type KhazinState, type KzAlert } from '../khazin';
import { BUD_NAME } from '../kzbudget';
import { pausedOf, whenRu, type PauseData } from '../teamPause';
import { stalePrepping } from './TeamShip';

export interface NeedCard { key: string; agent: AgentId; tag: [string, string]; rank: number; node: ReactNode }
export interface NeedData { blog: BlogData | null; bcm?: BWait[] | null; safir: SafirState | null; rashid: RashidState | null; khazin: KhazinState | null; pz: PauseData | null; hakim?: HakimState | null }
/** A button of the question. run → '' when it is done, or the words to show (then the full card opens). */
interface Act { t: string; run: () => Promise<string> }
export interface NeedLink { t: string; url: string; main?: boolean }
export interface Need {
  key: string; agent: AgentId; who: string; q: string; p?: string; /** people by name: who, what happened */ rows?: [string, string][]; no: string; min: number; pts: number; urgent: boolean; n: number;
  main?: Act; alt?: Act; /** a page to open, on a button */ link?: NeedLink; /** its own field and buttons instead of ours */ form?: (done: () => void) => ReactNode; /** nothing to decide now: shown, not counted */ idle?: boolean; /** the button that opens the full card(s) */ open: string; body: ReactNode;
}

const pl = (n: number, a: string, b: string, c: string) => { const m10 = n % 10, m100 = n % 100; return `${n} ${m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c}`; };
const one = (s: string) => s.replace(/\s+/g, ' ').trim();
const clip = (s: string, n: number) => { const t = one(s); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t; };
const usd = (v: number) => `$${v.toFixed(2).replace('.', ',')}`;

/** A long question of Claude → its last sentence with «?» is the title, the rest stays under it. */
export function askTitle(q: string): { q: string; p: string } {
  const t = one(q);
  if (t.length <= 110) return { q: t, p: '' };
  const parts = t.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)?.map((x) => x.trim()) ?? [t];
  const i = parts.map((x) => x.endsWith('?') && x.length <= 140).lastIndexOf(true);
  if (i < 0) return { q: clip(t, 110), p: t };
  return { q: parts[i], p: clip(parts.filter((_, j) => j !== i).join(' '), 220) };
}

const patch = async (id: string, p: Partial<RsTask>) => { try { await rsTasksPatch({ [id]: p }); return ''; } catch { return 'Не сохранилось. Проверь интернет.'; } };

type Def = Pick<Need, 'who' | 'q' | 'p' | 'no' | 'min' | 'main' | 'alt' | 'link' | 'idle' | 'form'> & { open?: string; w?: string };
/** Which cards make one question: the plan and the posts of Сафир together, all letters together; an article, a question
 *  of Claude and his own task each apart. */
function groupOf(k: string, agent: AgentId): string {
  if (k === 'sf-plan' || /^sf\d/.test(k)) return 'sf';
  if (/^kt\d/.test(k)) return 'kt';
  if (/^kzp/.test(k)) return 'kzp';
  if (/^kzr/.test(k)) return 'kzr';
  if (/^fb\d/.test(k)) return 'fb';
  if (/^am\d/.test(k)) return 'am';
  if (/^age/.test(k)) return 'age';
  if (/^mhdoc/.test(k)) return 'mhdoc';
  if (/^hd/.test(k)) return `hd-${agent}`;
  if (/^(ship|claude-|idle|inc|bl|bcm|kzd|kza|rs-)/.test(k)) return k;
  if (/^svr/.test(k)) return 'svr';
  return `${agent}${k.startsWith('up') ? '-up' : ''}`;
}

function describe(g: string, cs: NeedCard[], d: NeedData): Def {
  const n = cs.length;
  const c = cs[0];
  const a = agentOf(c.agent);
  const role = (r: string) => `${a.name} · ${r}`;
  if (g === 'sf') {
    const plan = (d.safir?.items ?? []).filter((x) => x.status === 'plan');
    const other = n - (cs.some((x) => x.key === 'sf-plan') ? 1 : 0);
    if (cs.some((x) => x.key === 'sf-plan') && plan.length) {
      const reel = plan.filter((x) => x.kind === 'reel').length, ig = plan.filter(sfIsIg).length, tg = plan.length - reel - ig;
      const at = plan.map((x) => x.at || '').filter(Boolean).sort();
      const dm = (s: string) => new Date(s).toLocaleDateString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short' }).replace('.', '').replace(' ', '\u00a0');
      const est = plan.reduce((s, x) => s + Number(x.est || 0), 0);
      return {
        who: role('соцсети'), q: `Одобрить посты на неделю${at.length ? ` ${dm(at[0])} – ${dm(at[at.length - 1])}` : ''}?`,
        p: `${[tg && `${tg} в Telegram`, ig && `${ig} в Instagram`, reel && pl(reel, 'ролик', 'ролика', 'роликов')].filter(Boolean).join(', ')}. Одобрить бесплатно${reel && est > 0 ? `, съёмка роликов ${usd(est)} по отдельной кнопке` : ''}.${other ? ` Внутри ещё ${pl(other, 'пост', 'поста', 'постов')} на твоё решение.` : ''}`,
        no: 'посты из плана не выйдут', min: 2,
        main: { t: 'Одобрить', run: async () => { try { await safirAct(null, 'plan_ok'); return ''; } catch { return 'Нет связи, попробуй ещё раз.'; } } }, open: 'Посмотреть',
      };
    }
    const reel = cs.filter((x) => x.tag[0] === 'ролик').length, fail = cs.filter((x) => x.tag[1] === 'u').length;
    return { who: role('соцсети'), q: fail === n ? `Что делать: не вышло ${pl(fail, 'пост', 'поста', 'постов')}?` : reel === n ? `Снимать ${pl(reel, 'ролик', 'ролика', 'роликов')}?` : `Опубликовать ${pl(n, 'пост', 'поста', 'постов')}?`, p: fail && fail < n ? `Не вышло: ${fail}.` : '', no: reel === n ? 'ролик не снимаем, деньги не тратим' : 'они не выйдут', min: 2, open: 'Посмотреть' };
  }
  if (g.startsWith('bcm')) {
    const x = d.bcm?.find((y) => `bcm${y.id}` === g);
    if (x) return {
      who: 'Марьям Катиба · блог', q: 'Показать комментарий под статьёй?', p: `«${x.title}»${x.lang === 'en' ? ' (на английском)' : ''}`, no: 'комментарий никто не увидит', min: 1, w: 'bcm',
      form: (done) => <CommentActs c={x} done={done} />,
    };
  }
  if (g.startsWith('bl')) {
    const art = d.blog && blogWaiting(d.blog).find((x) => `bl${x.lang}${x.slug}` === g);
    if (art && d.blog) {
      const w = blogWhen(art, d.blog.today);
      const rv = d.rashid?.reviews ? Object.values(d.rashid.reviews).find((r) => r.lang === art.lang && r.slug === art.slug && r.sha === art.sha) : null;
      const past = w === 'дата прошла';
      return {
        who: 'Катиба · блог', q: `Выпустить статью «${clip(art.title, 80)}»${w && !past ? `: ${w}` : past ? ' сейчас' : ''}?`,
        p: `${rv ? `Рашид проверил, ${rv.score} из 100. ` : ''}Читать ${pl(blogMinutes(art), 'минуту', 'минуты', 'минут')}.${art.changed_after ? ' Её изменили после твоего «Выпустить».' : ''}`,
        no: 'статья подождёт', min: blogMinutes(art), w: 'blog', open: 'Прочитать',
        main: { t: 'Выпустить', run: async () => { const e = await blogApprove(art); return !e ? '' : e === 'voice' ? 'Сначала нужно твоё «Мнение автора»: скажи его ниже, потом «Утвердить».' : 'Не получилось. Попробуй ещё раз.'; } },
      };
    }
  }
  if (g.startsWith('rs-q-')) {
    const x = tkAll(d.rashid).find((y) => `rs-q-${y.id}` === g);
    if (x?.ask) {
      const ask = x.ask, opts = tkAskOpts(x), h = humOf(x), t = h ?? askTitle(named(ask.q, tkAll(d.rashid)));
      const answer = (ans: string) => patch(x.id, { ask: { ...ask, ans, ans_at: new Date().toISOString() }, ...(tkAskNo(ans) ? { st: 'no', by: 'ты: не надо' } : { code: true }) });
      const short = opts.every((o) => o.length <= 26);
      return {
        who: `${ask.by || 'Claude'} · ${x.to === 'owner' ? 'вопрос' : x.to === 'blog' ? 'для авторов блога' : `для ${RS_GEN[x.to] ?? 'команды'}`}`, q: t.q, p: t.p || clip(named(x.t, tkAll(d.rashid)), 160), no: h?.no || 'ничего не делаем', min: 1, w: 'claude', open: opts.length > 2 || !short ? 'Другие ответы' : 'Подробнее',
        ...(short ? { main: { t: opts[0], run: () => answer(opts[0]) }, ...(opts[1] ? { alt: { t: opts[opts.length > 2 ? opts.length - 1 : 1], run: () => answer(opts[opts.length > 2 ? opts.length - 1 : 1]) } } : {}) } : {}),
      };
    }
  }
  if (g.startsWith('rs-o-')) {
    const x = tkAll(d.rashid).find((y) => `rs-o-${y.id}` === g);
    if (x) {
      // plain words (28.12.2026, api/_plain.js); in the first minutes, before they are written, names instead of ids
      const h = humOf(x), t = named(x.t, tkAll(d.rashid));
      const yes: Act = { t: h?.yes || 'Сделал', run: async () => { try { await rsTasksPatch(ownDone(x, h?.yes && h.yes !== 'Сделал' ? `ты: ${h.yes}` : 'ты сделал')); return ''; } catch { return 'Не сохранилось. Проверь интернет.'; } } };
      const nope: Act = { t: h?.nope || 'Не надо', run: () => patch(x.id, { st: 'no', by: h?.nope && h.nope !== 'Не надо' ? `ты: ${h.nope}` : 'ты: не нужно' }) };
      const swap = h?.first === 'nope';
      return {
        who: `${a.name} · ${h?.closes?.length ? 'нажать одну кнопку' : 'можешь только ты'}`, q: h?.q || clip(t, 80), p: h ? h.p : '', no: h?.no || 'дело подождёт здесь', min: h?.closes?.length ? 1 : 3, w: 'own', open: 'Подробнее',
        main: swap ? nope : yes, alt: swap ? yes : nope, ...(h?.link ? { link: { ...h.link, main: h.first === 'link' } } : {}),
      };
    }
  }
  if (g.startsWith('ship')) return { who: role('сайт'), q: 'Откатить сайт к прошлой версии?', p: 'После выкладки Хаким нашёл проблему.', no: 'проблема останется на сайте', min: 1 };
  if (g === 'claude-ready') {
    const xs = d.rashid ? tkAll(d.rashid).filter(tkReady) : [];
    const all = tkAll(d.rashid);
    return { who: 'Claude · готово к выкладке', q: xs.length > 1 ? `Выложить на сайт ${pl(xs.length, 'работу', 'работы', 'работ')} Claude?` : 'Выложить на сайт то, что сделал Claude?', p: `${xs.map((x) => `«${clip(named(x.t, all).replace(/[«»]/g, ''), xs.length > 1 ? 70 : 140)}»`).join(', ')}${xs.length ? '. ' : ''}Сначала посмотри тестовую ссылку.`, no: 'на сайте ничего не изменится', min: 3 };
  }
  if (g === 'claude-stale' && d.hakim?.settings?.stale_prs?.every(stalePrepping)) return { who: 'Claude · старая работа', q: 'Claude готовит старые заготовки', p: 'От тебя пока ничего не нужно: готовое вернётся сюда само.', no: '', min: 0, idle: true, open: 'Показать' };
  if (g === 'claude-stale') {
    const xs = d.hakim?.settings?.stale_prs?.filter((x) => !stalePrepping(x)) ?? [];
    const days = Math.max(0, ...xs.map((x) => Math.floor((Date.now() - Date.parse(x.at)) / 86400000) || 0));
    return { who: 'Claude · старая работа', q: xs.length > 1 ? `Нужны ли ещё ${pl(xs.length, 'старая заготовка', 'старые заготовки', 'старых заготовок')}?` : 'Нужна ли ещё старая заготовка?', p: `${xs.slice(0, 2).map((x) => `«${clip(named(x.t).replace(/[«»]/g, ''), 60)}»`).join(', ')}${xs.length > 2 ? ' и другие' : ''}. ${days > 7 ? `Самая старая ждёт ${pl(days, 'день', 'дня', 'дней')}.` : 'Ждут больше недели.'}`, no: 'они просто лежат', min: 2, open: 'Выбрать' };
  }
  if (g.startsWith('idle')) return { who: 'Хадиджа · команда', q: 'Выключить связь помощников, от которой нет пользы?', p: 'Пять задач подряд ничего не дали.', no: 'связь остаётся на паузе', min: 1 };
  const inc = g.startsWith('inc') ? d.hakim?.open.find((i) => `inc${i.id}` === g) : null;
  const ip = inc ? incPlain(inc) : null;
  if (ip) return { who: role(inc!.level === 'red' ? 'поломка' : 'сайт'), q: ip.q, p: ip.p, no: ip.no, min: 2, open: 'Подробнее', ...(ip.own ? { main: { t: 'Сделал', run: async () => { needSnooze(g); return ''; } } } : {}) };
  if (g.startsWith('inc')) return c.tag[1] === 'bug' ? { who: role('поломка'), q: 'Что-то не работает: посмотришь?', p: 'Хаким нашёл поломку и пишет, что именно.', no: 'Хаким проверяет дальше и напишет, когда починится', min: 2 } : { who: role('сайт'), q: 'Посмотреть, что заметил Хаким?', p: 'Сайт работает, это не срочно.', no: 'Хаким проверяет дальше', min: 1 };
  if (g === 'kt') return { who: 'Катиба · главный круг', q: `Опубликовать ${pl(n, 'пост', 'поста', 'постов')} в главном круге?`, no: n > 1 ? 'посты не выйдут' : 'пост не выйдет', min: n };
  if (g === 'katiba-up') return { who: 'Катиба · посты людей', q: `Пропустить ${pl(n, 'пост', 'поста', 'постов')} людей?`, no: 'посты останутся скрытыми', min: n };
  if (g === 'svr') {
    const bad = cs.filter((x) => x.tag[1] === 'bug').length;
    return { who: 'Мухтасиб · отзывы о сервисах', q: `Решить по отзывам людей: ${pl(n, 'отзыв', 'отзыва', 'отзывов')}?`, p: [n > bad && `ответов готово ${n - bad}`, bad && `спорных ${bad}`].filter(Boolean).join(', '), no: 'люди не увидят ответа, спорные останутся скрытыми', min: n };
  }
  if (g === 'am') return { who: role('почта'), q: `Ответить на ${pl(n, 'письмо', 'письма', 'писем')}?`, p: 'Черновики готовы, уйдут только по твоей кнопке.', no: 'ответ не уйдёт', min: n };
  if (g === 'kzp') return { who: role('деньги'), q: `Что делать с ${n > 1 ? `${n} недоплатами` : 'недоплатой'}?`, p: 'Человек заплатил меньше, Pro пока не выдан.', no: 'человек останется без Pro', min: n };
  if (g === 'kzr') return { who: role('деньги'), q: `Напомнить письмом о продлении: ${pl(n, 'человек', 'человека', 'человек')}?`, no: 'письмо не уйдёт, помощник в приложении напомнит', min: 1 };
  if (g.startsWith('kzd')) return { who: role('касса'), q: 'Посмотреть сводку по деньгам?', no: 'ничего не случится', min: 1 };
  if (g.startsWith('kza')) { const al = (d.khazin?.alerts ?? []).find((x) => `kza${x.id}` === g); return { who: role('деньги'), q: al ? clip(al.title, 110) : 'Посмотреть расходы?', p: al ? clip(al.text, 200) : '', no: 'останется как есть', min: 1, open: 'Решить' }; }
  if (g === 'khabar') return { who: role('новости'), q: `Опубликовать ${pl(n, 'новость', 'новости', 'новостей')}?`, no: 'новость не выйдет', min: n };
  if (g === 'bashir') return c.key.startsWith('rs-a-') ? { who: role('правило'), q: 'Сделать это правилом навсегда?', no: 'правила не будет', min: 1 } : { who: role('ответы людям'), q: `Ответить людям в сети: ${pl(n, 'вопрос', 'вопроса', 'вопросов')}?`, p: 'Ответы готовы, публикуешь ты сам.', no: 'ответа от нас там не будет', min: n * 2 };
  if (g.startsWith('rs-a-')) return { who: role('правило'), q: 'Сделать твою задачу правилом навсегда?', no: 'правила не будет', min: 1 };
  if (g === 'kutubi') return { who: role('книги'), q: `Куда поставить ${pl(n, 'книгу', 'книги', 'книг')}?`, no: 'книга не появится на полке', min: n };
  if (g === 'muallim') return { who: role('курсы'), q: n > 1 ? `Открыть людям ${pl(n, 'курс', 'курса', 'курсов')}?` : 'Открыть людям новый курс?', no: 'курс останется черновиком', min: 5 };
  if (g === 'mhdoc') return { who: 'Мухтасиб · гиды и учителя', q: n > 1 ? `Проверить ${pl(n, 'анкету', 'анкеты', 'анкет')} гидов и учителей?` : 'Проверить новую анкету: гид или учитель?', p: 'Посмотри документ и поставь «проверен» или откажи.', no: 'человек ждёт, значка у него нет', min: n * 2 };
  if (g === 'muhtasib') return { who: role('порядок'), q: `Что решить по ${n > 1 ? `${n} случаям` : 'одному случаю'}?`, p: 'Жалобы, анкеты, гиды и знаки халяль, где он не уверен сам.', no: 'люди ждут ответа', min: n };
  if (g === 'age') return { who: 'Никах · возраст 18+', q: `Решить по возрасту: ${pl(n, 'анкета', 'анкеты', 'анкет')}?`, no: 'анкета останется закрытой', min: n * 2 };
  if (g.startsWith('hd-')) return { who: role('правка поста'), q: n > 1 ? `Применить ${pl(n, 'правку', 'правки', 'правок')}?` : 'Применить правку к вышедшему посту?', no: 'пост останется как есть', min: n };
  if (g === 'fb') {
    const bug = cs.filter((x) => x.tag[1] === 'bug').length, idea = cs.filter((x) => x.tag[1] === 'idea').length;
    return { who: 'Обращения · пишут люди', q: `Что ответить людям: ${pl(n, 'обращение', 'обращения', 'обращений')}?`, p: [bug && `ошибок ${bug}`, idea && `идей ${idea}`, n - bug - idea > 0 && `вопросов ${n - bug - idea}`].filter(Boolean).join(', ').replace(/^./, (s) => s.toUpperCase()), no: 'люди ждут ответа', min: n };
  }
  if (g === 'rs-tasks') return { who: role('план недели'), q: 'Отправить команде задачи на неделю?', p: 'Рашид составил их по цифрам сайта.', no: 'команда их не начнёт', min: 2 };
  const pr = rsPropsNew(d.rashid).find((x) => `rs-${x.id}` === g);
  if (pr) {
    const q = pr.q || (one(pr.t).match(/^.{16,80}?(?=[.!?,;:]|$)/)?.[0] ?? clip(pr.t, 80));
    return { who: role('новое правило'), q: `${q.replace(/[.?!]+$/, '')}?`, p: clip(pr.why || pr.t, 200), no: 'останется как сейчас', min: 1, open: 'Решить' };
  }
  if (g.startsWith('rs-')) return { who: role('навык'), q: 'Включить Рашиду новый навык?', no: 'останется как сейчас', min: 1 };
  return { who: a.name, q: 'Нужно твоё решение', no: 'подождёт здесь', min: n };
}

/** The cards of the assistants → the questions, the most important first. extra: questions that are not cards. */
export function needsOf(cards: NeedCard[], d: NeedData, render: (c: NeedCard) => ReactNode, extra: Need[] = []): Need[] {
  const by = new Map<string, NeedCard[]>();
  for (const c of cards) { const g = groupOf(c.key, c.agent); if (!by.has(g)) by.set(g, []); by.get(g)!.push(c); }
  const out = [...by.entries()].map(([g, cs]): Need => {
    const { w, open, ...x } = describe(g, cs, d);
    const urgent = cs.some((c) => c.rank === 0);
    return { key: g, agent: cs[0].agent, ...x, open: open ?? 'Решить', n: cs.length, urgent, pts: onePoints(w ?? cs[0].agent, cs.length, cs.some((c) => c.rank <= 1)) + (urgent ? 100 : 0), body: <>{cs.map(x.form ? (c) => c.node : render)}</> };
  });
  return [...extra, ...out].sort((a, b) => b.pts - a.pts);
}
export const needsNow = (xs: Need[]) => xs.filter((x) => !x.idle && (x.urgent || !needSnoozed(x.key)));

function NeedBox({ x, reload, later }: { x: Need; reload: () => void; later: () => void }) {
  const [open, setOpen] = useState(!!x.idle);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [gone, setGone] = useState(false);
  const run = async (a: Act) => {
    setBusy(true); setMsg('');
    const e = await a.run();
    setBusy(false);
    if (e) { setMsg(e); setOpen(true); return; }
    setGone(true); reload();
  };
  if (gone) return <div className="need-box gone" role="status">✓ {x.q.replace(/[?:]+$/, '')}</div>;
  const show = <button type="button" className={x.main ? '' : 'p'} disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Свернуть' : x.open}</button>;
  return (
    <div className={`need-box${x.urgent ? ' urg' : ''}`} data-need={x.key}>
      <div className="need-who"><TeamFace id={x.agent} size={24} />{x.who}{x.urgent && <em>срочно</em>}</div>
      <h4>{x.q}</h4>
      {x.rows?.map(([a, b]) => <p key={a} className="need-row"><b>{a}</b>{b}</p>)}
      {x.p && <p>{x.p}</p>}
      {x.form && x.body}
      {x.no && <p className="need-no">Не ответишь: {x.no}</p>}
      {x.form ? <>{x.form(() => { setGone(true); reload(); })}<button type="button" className="need-more" onClick={later}>Отложить до завтра</button></> : <div className="need-b">
        {x.link && <a className={x.link.main ? 'p' : ''} href={x.link.url} target="_blank" rel="noreferrer">{x.link.t} ↗</a>}
        {x.main && <button type="button" className={x.link?.main ? '' : 'p'} disabled={busy} onClick={() => void run(x.main!)}>{busy ? '…' : x.main.t}</button>}
        {x.alt ? <button type="button" disabled={busy} onClick={() => void run(x.alt!)}>{x.alt.t}</button> : show}
      </div>}
      {x.alt && <button type="button" className="need-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Свернуть' : x.open}</button>}
      {msg && <p className="need-msg" role="status">{msg}</p>}
      {open && !x.form && <div className="need-body">{x.body}{!x.urgent && !x.idle && <button type="button" className="need-more" onClick={later}>Отложить до завтра</button>}</div>}
    </div>
  );
}

/** The head, the three most important questions, the fold with the rest. all = «показывать всё сразу» (Хадиджа → Правила). */
export function NeedYou({ needs, loading, all = false, reload, onHead }: { needs: Need[]; loading: boolean; all?: boolean; reload: () => void; onHead: () => void }) {
  const [fold, setFold] = useState(true);
  const [, tick] = useState(0);
  const now = needsNow(needs);
  const put = needs.filter((x) => !x.idle && !now.includes(x));
  const top = all ? now : now.slice(0, Math.max(3, now.filter((x) => x.urgent).length));
  const rest = now.slice(top.length);
  const min = Math.max(1, top.reduce((s, x) => s + x.min, 0));
  const box = (x: Need) => <NeedBox key={x.key} x={x} reload={reload} later={() => { needSnooze(x.key); tick((v) => v + 1); }} />;
  return (
    <>
      <button type="button" className="need-head" onClick={onHead}>
        <TeamFace id="khadija" size={46} />
        <span><b>{now.length ? `Нужно от тебя: ${now.length}` : 'Хадиджа'}</b><small>{now.length ? `${rest.length ? `Показываю ${top.length} самых важных, около ` : 'На всё около '}${pl(min, 'минуты', 'минут', 'минут')}` : 'Твоя помощница, следит за командой'}</small></span>
      </button>
      {!now.length && (
        <div className="need-empty"><TeamFace id="khadija" size={72} /><h4>{loading ? 'Смотрю, что нового…' : 'От тебя ничего не нужно'}</h4><p>Команда работает сама. Если что-то понадобится, я напишу.</p></div>
      )}
      {top.map(box)}
      {rest.length > 0 && <button type="button" className="need-fold" aria-expanded={!fold} onClick={() => setFold(!fold)}>{fold ? `Ещё ${rest.length}, не срочно ›` : 'Свернуть остальное'}</button>}
      {!fold && rest.map(box)}
      {needs.filter((x) => x.idle).map(box)}
      {put.length > 0 && <p className="need-put">Отложено до завтра: {put.length}</p>}
    </>
  );
}

// ===== «Хадиджа решила сама» =====

/** The daily budget of one assistant ran out: it goes on tomorrow by itself, not a question to him. */
export const budDay = (a: KzAlert) => { const k = String(a.key || '').split(':'); return k[0] === 'bud' && !!BUD_NAME[k[1]] && k[1] !== 'app' ? { agent: k[1], day: k[2], usd: Number(k[3]) || 0.5 } : null; };

interface Row { key: string; face: string; text: string; undo?: string; run?: () => Promise<unknown>; go?: () => void }
export function SelfDone({ d, hidden, reload, openRoom, onRules }: { d: NeedData; /** cards not shown because of a pause */ hidden: Partial<Record<AgentId, number>>; reload: () => void; openRoom: (id: AgentId) => void; onRules: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState('');
  const rows: Row[] = selfRows(d.rashid).map((r) => ({
    key: r.key, face: r.face, text: r.text, undo: r.undo,
    run: async () => { if (r.rule) await rashidAccept(r.task.to, r.task.t); await rsTasksPatch({ [r.key]: r.patch ?? {} }); },
  }));
  for (const id of Object.keys(d.pz?.pause ?? {}) as AgentId[]) {
    const p = pausedOf(d.pz, id);
    if (!p) continue;
    const tasks = tkAll(d.rashid).filter((x) => x.to === id && (x.st === 'ok' || x.st === 'took')).length;
    const cards = hidden[id] ?? 0;
    if (!tasks && !cards) continue;
    rows.push({ key: `pz${id}`, face: id, text: `${agentOf(id).name} на паузе${p.until ? ` до ${whenRu(p.until)}` : ''}: ${[tasks && pl(tasks, 'задача ждёт', 'задачи ждут', 'задач ждут'), cards && pl(cards, 'карточка скрыта', 'карточки скрыты', 'карточек скрыто')].filter(Boolean).join(', ')}`, undo: 'Открыть', go: () => openRoom(id) });
  }
  const day = new Date().toISOString().slice(0, 10);
  for (const a of d.khazin?.hired ? d.khazin.alerts ?? [] : []) {
    const b = budDay(a);
    if (b?.day !== day) continue;
    rows.push({ key: `kz${a.id}`, face: 'khazin', text: `${BUD_NAME[b.agent]}: бюджет на день кончился, работа продолжится завтра`, undo: `Дать ещё ${usd(b.usd)}`, run: async () => { await kzBudSet({ extra: { day: b.day, [b.agent]: b.usd } }); await kzAlertDone(a.id); } });
  }
  const act = async (r: Row) => { if (r.go) { r.go(); return; } setBusy(r.key); try { await r.run?.(); reload(); } catch { alert('Не сохранилось. Проверь интернет.'); } setBusy(''); };
  if (!open) return <button type="button" className="need-fold" aria-expanded={false} onClick={() => setOpen(true)}>Хадиджа решила сама: {rows.length} ›</button>;
  return (
    <section className="self-box">
      <button type="button" className="need-head" aria-expanded onClick={() => setOpen(false)}>
        <TeamFace id="khadija" size={40} />
        <span><b>Решила сама: {rows.length}</b><small>За сутки, от тебя ничего не нужно · свернуть</small></span>
      </button>
      {rows.length > 0 && <div className="self-list">{rows.map((r) => (
        <div key={r.key} className="self-row"><TeamFace id={r.face as AgentId} size={24} /><span>{r.text}</span><button type="button" disabled={!!busy} onClick={() => void act(r)}>{busy === r.key ? '…' : r.undo}</button></div>
      ))}</div>}
      <div className="hq-sec"><span>Правила</span></div>
      <ul className="self-rules">{SELF_RULES.map((t) => <li key={t}>{t}</li>)}</ul>
      <button type="button" className="need-more" onClick={onRules}>Настроить Хадиджу</button>
    </section>
  );
}
