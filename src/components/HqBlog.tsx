import { useEffect, useState } from 'react';
import { artStats, artUrl, blogArts, blogHide, blogShow, blogStats, type Art, type ArtStats, type BComment, type BlogRow, type BlogStats, type Lang } from '../hqBlog';
import { CommentActs, CommentText } from './HqBlogComment';
import { Bars } from './HqStats';

// Штаб → «Аналитика» → «Блог» (01.01.2027, макет /mnt/project-files/blog-comments утверждён Ильгизом): how many opened and
// read every article, where they came from, what they wrote. Numbers: supabase/blog-views.sql.

const PERIOD: [number, string][] = [[7, '7 дней'], [30, '30 дней'], [0, 'Всё время']];
const SRC: Record<string, string> = {
  google: 'Google', yandex: 'Яндекс', search: 'Другой поиск', ai: 'ChatGPT и другие ИИ', friends: 'Поделились друзья', threads: 'Threads', telegram: 'Telegram', instagram: 'Instagram',
  facebook: 'Facebook', whatsapp: 'WhatsApp', youtube: 'YouTube', vk: 'ВКонтакте', mail: 'Письма', safir: 'Посты Сафира', own: 'С нашего сайта и из приложения', none: 'Неизвестно',
};
const srcName = (k: string) => SRC[k] ?? (k.startsWith('m:') ? `Метка ${k.slice(2)}` : k);
const errText = (e: unknown) => (String((e as Error).message) === '404' ? 'Этот экран ещё не включён в базе (blog-views.sql).' : 'Не получилось загрузить. Попробуй ещё раз.');
const dayRu = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const Period = ({ days, set }: { days: number; set: (n: number) => void }) => (
  <div className="hqx-fn-seg">{PERIOD.map(([n, l]) => <button key={n} type="button" aria-pressed={days === n} onClick={() => set(n)}>{l}</button>)}</div>
);
const Foot = ({ since }: { since?: string | null }) => <p className="tiny">Роботы, тестовые ссылки и твой телефон не считаются.{since ? ` Просмотры есть с ${dayRu(since)}; «дочитали» и точный счёт каждой статьи начались в январе 2027.` : ''}</p>;

function Article({ a, days, setDays, back }: { a: Pick<Art, 'lang' | 'slug' | 't'> & { d?: string }; days: number; setDays: (n: number) => void; back: () => void }) {
  const [d, setD] = useState<ArtStats | null>(null);
  const [err, setErr] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setErr('');
    artStats(days, a).then((x) => { if (live) { setD(x); if (!x) setErr('Нет доступа к этому экрану.'); } }).catch((e) => { if (live) setErr(errText(e)); });
    return () => { live = false; };
  }, [days, a.lang, a.slug, n]);
  const again = () => setN((x) => x + 1);
  const flip = async (c: BComment) => { const e = await (c.status === 'ok' ? blogHide(c) : blogShow(c, '')); if (e) setErr(e); else again(); };
  const max = Math.max(1, ...(d?.series ?? []).map((x) => x.n));
  return (
    <div className="hqx-body hqx-fn hqb">
      <button type="button" className="hqx-fn-back" onClick={back}><i aria-hidden="true">‹</i><b>{a.t}</b></button>
      <p className="tiny">{a.d ? `Вышла ${dayRu(a.d)} · ` : ''}{a.lang === 'en' ? 'English · ' : ''}<a href={artUrl(a.lang, a.slug)} target="_blank" rel="noreferrer">открыть статью ↗</a></p>
      <Period days={days} set={setDays} />
      {err && <p className="hqx-note">{err}</p>}
      {!d ? !err && <p className="tiny">Загружаю…</p> : <>
        <div className="hqb-3">
          <div className="hqx-st-tile"><span>Открыли</span><b>{d.o}</b></div><div className="hqx-st-tile"><span>Дочитали</span><b>{d.r}</b></div><div className="hqx-st-tile"><span>В приложение</span><b>{d.a}</b></div>
        </div>
        <div className="hqx-st-card"><b>По дням</b>
          <div className="hqx-st-chart" role="img" aria-label="Сколько открыли по дням">{d.series.map((x) => <div key={x.d} title={`${dayRu(x.d)}: ${x.n}`}><i style={{ height: `${(x.n / max) * 100}%` }} /></div>)}</div>
          {d.series.length <= 14 ? <div className="hqx-st-lbl">{d.series.map((x) => <span key={x.d}>{new Date(`${x.d}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short' })}</span>)}</div>
            : <div className="hqx-st-ends"><span>{dayRu(d.series[0].d)}</span><span>больше всего за день: {max}</span><span>сегодня</span></div>}
        </div>
        <div className="hqx-st-card"><b>Откуда пришли</b><Bars rows={d.src} name={srcName} tone="v" /></div>
        <div className="hqx-sec">Комментарии: {d.comments.filter((c) => !c.team).length}</div>
        {!d.comments.length && <p className="tiny">Пока никто не написал.</p>}
        {d.comments.map((c) => (
          <div key={c.id} className="hqx-st-card">
            <CommentText c={c} tag={c.status === 'wait' ? 'ждёт тебя' : c.status === 'no' ? 'скрыт' : c.team ? 'твой ответ' : 'виден всем'} />
            {c.status === 'wait' ? <CommentActs c={c} done={again} /> : <button type="button" className="need-more" onClick={() => void flip(c)}>{c.status === 'ok' ? 'Скрыть' : 'Показать'}</button>}
          </div>
        ))}
        <Foot />
      </>}
    </div>
  );
}

export function HqBlog() {
  const [days, setDays] = useState(30);
  const [lang, setLang] = useState<'all' | Lang>('all');
  const [d, setD] = useState<BlogStats | null>(null);
  const [arts, setArts] = useState<Art[]>([]);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<(Pick<Art, 'lang' | 'slug' | 't'> & { d?: string }) | null>(null);
  useEffect(() => { void blogArts().then(setArts); }, []);
  useEffect(() => {
    if (open) return;
    let live = true;
    setErr('');
    blogStats(days).then((x) => { if (live) { setD(x); if (!x) setErr('Нет доступа к этому экрану.'); } }).catch((e) => { if (live) setErr(errText(e)); });
    return () => { live = false; };
  }, [days, open]);
  const go = (x: typeof open) => { setOpen(x); window.scrollTo(0, 0); };
  if (open) return <Article a={open} days={days} setDays={setDays} back={() => go(null)} />;

  const zero = { o: 0, r: 0, c: 0, w: 0 };
  const row = (a: { lang: Lang; slug: string }): Omit<BlogRow, 'lang' | 'slug'> => d?.rows.find((x) => x.lang === a.lang && x.slug === a.slug) ?? zero;
  // An address that is not an article now (a mistake in a link) is shown only when somebody wrote there.
  const gone = arts.length ? (d?.rows ?? []).filter((x) => x.c + x.w > 0 && !arts.some((a) => a.lang === x.lang && a.slug === x.slug)).map((x) => ({ lang: x.lang, slug: x.slug, t: x.slug })) : [];
  const list = [...arts, ...gone].filter((a) => lang === 'all' || a.lang === lang).map((a) => ({ a, n: row(a) })).sort((x, y) => y.n.w - x.n.w || y.n.o - x.n.o || y.n.c - x.n.c);
  return (
    <div className="hqx-body hqx-fn hqb">
      <Period days={days} set={setDays} />
      {err && <p className="hqx-note">{err}</p>}
      {!d ? !err && <p className="tiny">Загружаю цифры…</p> : <>
        <div className="hqb-3">
          <div className="hqx-st-tile"><span>Читатели</span><b>{d.readers}</b></div><div className="hqx-st-tile"><span>Дочитали</span><b>{d.read}</b></div><div className="hqx-st-tile"><span>Написали</span><b>{d.wrote}</b></div>
        </div>
        <div className="hqx-fn-seg">{([['all', 'Все'], ['ru', 'Русские'], ['en', 'English']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)}>{l}</button>)}</div>
        {list.map(({ a, n }) => (
          <button key={a.lang + a.slug} type="button" className="hqx-fn-row" onClick={() => go(a)}>
            <span className="hqx-fn-h"><span><b>{a.t}</b></span>{n.w > 0 && <em className="hqx-fn-tag p">новый</em>}<i aria-hidden="true">›</i></span>
            <span className="hqb-n">{n.o ? <><span>открыли <b>{n.o}</b></span><span>дочитали <b>{n.r}</b></span></> : <span>пока никто не открыл</span>}{n.c > 0 && <span>💬 <b>{n.c}</b></span>}</span>
          </button>
        ))}
        {!arts.length && <p className="tiny">Список статей не загрузился. Обнови страницу.</p>}
        <Foot since={d.since} />
      </>}
    </div>
  );
}
