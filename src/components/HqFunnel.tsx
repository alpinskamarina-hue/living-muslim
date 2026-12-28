import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { type Funnel, hqFunnel, type Way } from '../hqData';
import { PRODUCTS } from '../safirGroupsRules.js';
import { PAY_ON } from '../svcStore';

// Штаб → «Аналитика» → «Источники и сервисы» (23.12.2026, макет /mnt/project-files/analytics/mockup-istochniki.png).
// The way of a person from the link to the payment, by source and by service. Super-admin only, numbers only
// (supabase/funnel.sql: who is counted and how a source is decided).

const KIND: Record<string, [string, string]> = {
  fb: ['Группы Facebook', ''], tg: ['Группы Telegram', ''],
  threads: ['Threads', 'профиль и посты'], safir: ['Посты Сафира', 'Instagram, YouTube, Telegram-канал'], bashir: ['Ответы Башира', 'комментарии с ссылкой'],
  friends: ['Поделились друзья', 'кнопка «Поделиться»'], blog: ['Статьи блога', 'начали со статьи, в том числе из Google'], mail: ['Письма', 'первый заход был из письма'], search: ['Поиск', 'Google, Bing и другие, кроме статей'],
  social: ['Другие соцсети', 'без метки поста'], mark: ['Другие метки', 'ссылки с utm или src'], site: ['Другие сайты', 'перешли по ссылке'],
  none: ['Неизвестно', 'набрали адрес или без метки'],
};
const LIST: Record<string, string> = {
  fb: 'Какая группа сколько дала', tg: 'Какая группа сколько дала', safir: 'Какой пост сработал', bashir: 'Какой ответ сработал',
  threads: 'Какая ссылка', blog: 'Какая статья', mail: 'Какое письмо', search: 'Какой поиск', social: 'Какая соцсеть', mark: 'Какая метка', site: 'Какой сайт',
};
const MARK: Record<string, string> = {
  threads: 'Ссылка в профиле', 'mail-welcome': 'Письмо «Ты зарегистрирован»', 'mail-founder': 'Письмо основателю', 'mail-pro': 'Письмо «Pro заканчивается»',
  'mail-pay': 'Письмо «Пора оплатить месяц»', 'mail-receipt': 'Чек об оплате', 'mail-news': 'Рассылка',
};
/** Titles of the articles by their mark (blog:<slug>, blog:en/<slug>), from the lists the blog itself publishes. */
async function articles(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(['', 'en/'].map(async (l) => {
    try { const r = await fetch(`/${l}blog/list.json`); if (r.ok) ((await r.json()) as { u: string; t: string }[]).forEach((x) => { const s = x.u.split('/').filter(Boolean).pop(); if (s) out[(l + s).slice(0, 55)] = l ? `${x.t} (EN)` : x.t; }); } catch { /* the address is shown instead */ }
  }));
  return out;
}
const PERIOD: [number, string][] = [[7, '7 дней'], [30, '30 дней'], [0, 'Всё время']];
interface Product { id: string; n: string; kind: string }
const PROD = PRODUCTS as Product[];
const prod = (id: string) => PROD.find((p) => p.id === id);
const plural = (n: number, a: string, b: string, c: string) => { const x = n % 100, y = n % 10; return `${n} ${x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c}`; };
const people = (n: number) => plural(n, 'человек', 'человека', 'человек');
const groupsN = (n: number) => plural(n, 'группа', 'группы', 'групп');
const postsN = (n: number) => plural(n, 'пост', 'поста', 'постов');
const add = (a: Way, b: Way): Way => ({ c: a.c + b.c, o: a.o + b.o, a: a.a + b.a, t: a.t + b.t, y: a.y + b.y });
const ZERO: Way = { c: 0, o: 0, a: 0, t: 0, y: 0 };

function Row({ name, sub, w, tag, onOpen }: { name: string; sub?: string; w: Way; tag?: ReactNode; onOpen?: () => void }) {
  const body = <>
    <span className="hqx-fn-h"><span><b>{name}</b>{sub && <small>{sub}</small>}</span>{tag}{onOpen && <i aria-hidden="true">›</i>}</span>
    <span className="hqx-fn-4">
      <span><b>{w.c}</b>пришли</span><span><b>{w.o}</b>открыли</span><span><b>{w.a}</b>аккаунт</span><span className={w.y > 0 ? 'g' : ''}><b>{w.y}</b>оплатили</span>
    </span>
  </>;
  return onOpen ? <button type="button" className="hqx-fn-row" onClick={onOpen}>{body}</button> : <div className="hqx-fn-row">{body}</div>;
}

/** The step where most people of the step before are lost; with fewer than 10 people it says so instead of guessing. */
export function lostAt(w: Way): string {
  if (w.c < 10) return `Пока пришло мало людей (${w.c}), вывод делать рано.`;
  const s: [number, number, string][] = [
    [w.c, w.o, 'не открыли сервис'], [w.o, w.a, 'открыли сервис, но не создали аккаунт'], [w.a, w.y, 'создали аккаунт, но не оплатили'],
  ];
  const ok = s.filter(([a, b]) => a >= 5 && a > b);
  if (!PAY_ON && ok.length > 1) { const i = ok.findIndex((x) => x[2].endsWith('оплатили')); if (i >= 0) ok.splice(i, 1); }
  if (!ok.length) return 'Заметных потерь нет.';
  const [a, b, t] = ok.reduce((m, x) => ((x[0] - x[1]) / x[0] > (m[0] - m[1]) / m[0] ? x : m));
  return `${a - b} из ${a} ${t}.`;
}

function Steps({ w, trial }: { w: Way; trial: boolean }) {
  const rows: [string, number][] = [['Пришли', w.c], ['Открыли сервис', w.o], ['Есть аккаунт', w.a], ...(trial ? [['Начали пробу', w.t] as [string, number]] : []), ['Оплатили', w.y]];
  const max = Math.max(1, w.c);
  return <>
    <div className="hqx-st-card">{rows.map(([t, n]) => <div key={t} className="hqx-fn-st"><span>{t}</span><i><b style={{ width: `${n ? Math.max(3, (n / max) * 100) : 0}%` }} /></i><em>{n}</em></div>)}</div>
    <p className="hqx-note"><b>Где теряем:</b> {lostAt(w)}</p>
  </>;
}

const Tag = ({ id }: { id: string }) => (prod(id)?.kind === 'premium' ? <em className="hqx-fn-tag p">платный</em> : <em className="hqx-fn-tag">бесплатный</em>);

export function HqFunnel() {
  const [view, setView] = useState<'src' | 'svc'>('src');
  const [days, setDays] = useState(30);
  const [kind, setKind] = useState<'all' | 'free' | 'premium'>('all');
  const [open, setOpen] = useState<{ t: 'src' | 'svc'; id: string } | null>(null);
  const [d, setD] = useState<Funnel | null>(null);
  const [err, setErr] = useState('');
  const [art, setArt] = useState<Record<string, string>>({});
  useEffect(() => { void articles().then(setArt); }, []);
  useEffect(() => {
    let live = true;
    setErr('');
    hqFunnel(days).then((x) => { if (!live) return; if (!x) setErr('Нет доступа к этому экрану.'); setD(x); })
      .catch((e) => { if (live) setErr(String((e as Error).message) === '404' ? 'Этот экран ещё не включён в базе (funnel.sql).' : 'Не получилось загрузить. Попробуй ещё раз.'); });
    return () => { live = false; };
  }, [days]);
  const go = (x: typeof open) => { setOpen(x); window.scrollTo(0, 0); };

  const srcs = d ? Object.entries(d.src.reduce<Record<string, Way>>((m, r) => ({ ...m, [r.kind]: add(m[r.kind] ?? ZERO, r) }), {}))
    .sort((a, b) => (a[0] === 'none' ? 1 : b[0] === 'none' ? -1 : b[1].c - a[1].c)) : [];
  const subOf = (k: string) => ((k === 'fb' || k === 'tg') && d ? groupsN(Math.max(d.groups[k] ?? 0, d.src.filter((r) => r.kind === k).length)) : KIND[k]?.[1] ?? '');
  const nameOf = (k: string) => KIND[k]?.[0] ?? k;
  const period = (
    <div className="hqx-fn-seg">{PERIOD.map(([n, l]) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{l}</button>)}</div>
  );

  if (open && d) {
    const isSrc = open.t === 'src';
    const w = (isSrc ? srcs.find(([k]) => k === open.id)?.[1] : d.svc.find((s) => s.id === open.id)) ?? ZERO;
    const items = isSrc ? d.src.filter((r) => r.kind === open.id && r.key) : [];
    const cross = d.cross.filter((r) => (isSrc ? r.kind === open.id : r.id === open.id));
    return (
      <div className="hqx-body hqx-fn">
        <button type="button" className="hqx-fn-back" onClick={() => go(null)}><i aria-hidden="true">‹</i><b>{isSrc ? nameOf(open.id) : prod(open.id)?.n ?? open.id}</b>{!isSrc && <Tag id={open.id} />}</button>
        {period}
        <Steps w={w} trial={isSrc || prod(open.id)?.kind === 'premium'} />
        {isSrc && items.length > 0 && <>
          <div className="hqx-sec">{LIST[open.id] ?? 'Подробно'}</div>
          {items.map((r) => <Row key={r.key} name={r.name || MARK[r.key] || (r.kind === 'blog' && art[r.key]) || r.key} sub={r.posts != null ? postsN(r.posts) : r.name ? r.key : undefined} w={r} />)}
        </>}
        {cross.length > 0 && <>
          <div className="hqx-sec">{isSrc ? 'Какие сервисы открывали' : 'Откуда пришли'}</div>
          {cross.map((r) => <Row key={r.id + r.kind} name={isSrc ? prod(r.id)?.n ?? r.id : nameOf(r.kind)} tag={isSrc ? <Tag id={r.id} /> : undefined} w={r} />)}
        </>}
      </div>
    );
  }

  const svcs = d ? d.svc.filter((s) => s.c > 0 && (kind === 'all' || prod(s.id)?.kind === kind)) : [];
  const idle = d ? PROD.filter((p) => (kind === 'all' || p.kind === kind) && !d.svc.some((s) => s.id === p.id && s.c > 0)) : [];
  const best = (id: string) => {
    const s = d?.svc.find((x) => x.id === id);
    if (prod(id)?.kind === 'premium' && s && s.t > 0) return `проба: ${people(s.t)}`;
    const k = d?.cross.filter((r) => r.id === id && r.kind !== 'none')[0];
    return k ? `больше всего: ${nameOf(k.kind)}` : 'источник пока неизвестен';
  };
  return (
    <div className="hqx-body hqx-fn">
      <div className="hqx-fn-seg">
        <button type="button" aria-pressed={view === 'src'} onClick={() => setView('src')}>Откуда</button>
        <button type="button" aria-pressed={view === 'svc'} onClick={() => setView('svc')}>Сервисы</button>
      </div>
      {period}
      {view === 'svc' && <div className="hqx-fn-seg">{([['all', 'Все'], ['free', 'Бесплатные'], ['premium', 'Платные']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>}
      {err && <p className="hqx-note">{err}</p>}
      {!d ? (!err && <p className="tiny">Загружаю цифры…</p>) : view === 'src' ? <>
        <Row name="Всего" sub="все источники вместе" w={d.all} />
        {srcs.map(([k, w]) => <Row key={k} name={nameOf(k)} sub={subOf(k)} w={w} onOpen={() => go({ t: 'src', id: k })} />)}
        {!srcs.length && <p className="tiny">За этот срок никто не приходил.</p>}
        {(d.mail?.length ?? 0) > 0 && <div className="hqx-st-card"><b>Вернулись по письму</b><div className="hqx-st-kv">{d.mail!.map((m) => <Fragment key={m.key}><span>{MARK[m.key] ?? m.key}</span><em>{m.c}</em></Fragment>)}</div></div>}
        {d.paid > d.all.y && <p className="hqx-note">Всего оплатили {people(d.paid)}, у {d.paid - d.all.y} из них источник неизвестен.</p>}
      </> : <>
        {svcs.map((s) => <Row key={s.id} name={prod(s.id)?.n ?? s.id} sub={best(s.id)} w={s} tag={<Tag id={s.id} />} onOpen={() => go({ t: 'svc', id: s.id })} />)}
        {idle.length > 0 && <p className="tiny">Ещё никто не открывал: {idle.map((p) => p.n).join(', ')}.</p>}
      </>}
      {d && !PAY_ON && <p className="tiny">Оплата пока выключена, платные сервисы открыты всем бесплатно. Поэтому в «оплатили» будут нули.</p>}
      {d && <p className="tiny">Считаются только живые люди: роботы, тесты и твой телефон не входят. Страницы сервисов и метки на них считаются с 23 декабря, аккаунты с выхода этого экрана, поэтому более старые цифры неполные.</p>}
    </div>
  );
}
