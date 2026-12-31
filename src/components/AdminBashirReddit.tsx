// Башир · «Reddit» (30.12.2026, mockup /mnt/project-files/reddit approved): replies with a translation and the 21 days of
// plain help, who talks about us, and where the founder's story may go. Nothing is posted by the app (src/redditPlan.js).
import { useState } from 'react';
import { BS_PLAT, bashirOp, bsAboutMark, bsAboutNew, bsNoAi, bsPostsWait, bsWaiting, type BashirState, type BsAbout, type BsKind, type BsStory } from '../bashir';
import { RD_DAYS, ownMark, rdPhase } from '../redditPlan.js';
import { rsTasksAdd, type RsTo } from '../rashid';
import { PostWeek } from './AdminBashirPosts';
import { FindCard, PlatSign, ago } from './AdminBashir';

const KIND: Record<BsKind, [string, string]> = { question: ['вопрос', 'q'], praise: ['хвалят', 'ok'], complaint: ['жалоба', 'bad'], idea: ['идея', 'q'], link: ['ссылка на нас', 'ok'] };
const dm = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); return true; } catch { prompt('Скопируй текст:', t); return false; } };

function Copy({ t, label }: { t: string; label: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="ghost-btn" onClick={async () => { if (await copy(t)) { setOk(true); setTimeout(() => setOk(false), 3000); } }}>{ok ? '✓ Скопировано' : label}</button>;
}

function AboutCard({ x, s, reload }: { x: BsAbout; s: BashirState; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const st = s.cfg.about?.[x.k];
  const no = bsNoAi(x, s); // no text by AI there: he answers in his own words
  const [n, c] = KIND[x.kind] ?? KIND.link;
  const mark = async (v: 'done' | 'skip' | null, own?: string) => {
    setBusy(true);
    try { await bsAboutMark(s, x.k, v, own); reload(); } catch { alert('Не сохранилось. Попробуй ещё раз.'); }
    setBusy(false);
  };
  // A complaint or an idea is for Хаким, a page that names us is for Рашид.
  const to: RsTo | null = x.kind === 'complaint' || x.kind === 'idea' ? 'hakim' : x.kind === 'link' ? 'rashid' : null;
  const give = async () => {
    if (!to) return;
    setBusy(true);
    const t = x.kind === 'link' ? `О нас написали на ${x.place}: проверь, верно ли там всё и есть ли ссылка на сайт` : `${x.kind === 'idea' ? 'Идея' : 'Жалоба'} от человека (${x.place}): ${x.ru}`;
    try { const a = await rsTasksAdd([{ to, t, why: 'Башир нашёл упоминание Living Muslim', url: x.url }], 'bashir'); setNote(a.length ? '✓ Задача поставлена' : 'Такая задача уже есть'); } catch { setNote('Не получилось поставить задачу.'); }
    setBusy(false);
  };
  return (
    <div className="kt-dr bs-dr bs-ab">
      <div className="kt-hd bs-hd"><PlatSign p={x.plat} /><b className="bs-place">{x.place || BS_PLAT[x.plat]?.[0]}</b><span className={`kh-tag bs-k ${c}`}>{n}</span><span className="kt-tm">{ago(x.posted || x.at)}</span></div>
      <p className="bs-ru">{x.ru}</p>
      <p className="bs-q">{x.text}</p>
      {!st && x.reply && <>
        {no ? <p className="bs-warn"><b>Здесь нельзя тексты от ИИ.</b> Ответь своими словами.</p> : <div className="bs-rep"><div className="bs-rh"><span>Ответ от основателя</span></div><p>{x.reply}</p></div>}
        {!no && x.ru_reply && <p className="bs-ru"><b>Ответ по-русски:</b> {x.ru_reply}</p>}
      </>}
      <div className="bs-row">
        <a className="ghost-btn" href={x.url} target="_blank" rel="noopener noreferrer">Открыть</a>
        {!st && x.reply && !no && <Copy t={x.reply} label="Скопировать ответ" />}
        {!st && to && !note && <button type="button" className="ghost-btn" disabled={busy} onClick={give}>{to === 'hakim' ? 'Отдать Хакиму' : 'Отдать Рашиду'}</button>}
      </div>
      {note && <p className="tiny" role="status">{note}</p>}
      {!st ? (
        <div className="kt-acts">
          <button type="button" className="p" disabled={busy} onClick={() => mark('done')}>{x.reply ? 'Я ответил ✓' : 'Прочитал ✓'}</button>
          <button type="button" disabled={busy} onClick={() => mark('skip')}>Не нужно</button>
          <button type="button" disabled={busy} onClick={() => mark('skip', ownMark(x.url))}>Это мы</button>
        </div>
      ) : <div className="kt-done"><span>{st === 'done' ? '✓ Готово' : 'Убрано'}</span><button type="button" className="link-btn" disabled={busy} onClick={() => mark(null)}>Вернуть</button></div>}
    </div>
  );
}

function About({ s, reload }: { s: BashirState; reload: () => void }) {
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const fresh = bsAboutNew(s), list = all ? s.st.about ?? [] : fresh;
  const run = async () => {
    setBusy(true); setMsg('');
    const r = await bashirOp<{ r?: string }>({ act: 'about' });
    setBusy(false);
    const t = String(r.r || '');
    setMsg(/^about: new [1-9]/.test(t) ? 'Нашёл новое.' : t === 'about later' ? 'Только что искал. Попробуй через 5 минут.' : /^about: /.test(t) ? 'Поискал: нового нет.' : t === 'no treg token' ? 'Нужен ключ Treg.' : 'Не получилось. Попробуй позже.');
    reload();
  };
  return <>
    <p className="tiny">Раз в день ищу «Living Muslim» и living-muslim.app на Reddit, X, YouTube и сайтах. {s.st.about_at ? `Искал ${ago(s.st.about_at)}.` : 'Ещё не искал.'}{s.st.about_err ? ' В последний раз поиск не ответил.' : ''}</p>
    <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={run}>{busy ? 'Ищу…' : '↻ Искать упоминания'}</button></div>
    {msg && <p className="tiny" role="status">{msg}</p>}
    <div className="kh-chips"><button type="button" aria-pressed={!all} onClick={() => setAll(false)}>Новые {fresh.length}</button><button type="button" aria-pressed={all} onClick={() => setAll(true)}>Все {(s.st.about ?? []).length}</button></div>
    {!list.length && <p className="hq-empty">{all ? 'Пока никого не нашёл.' : 'Новых упоминаний нет.'}</p>}
    {list.map((x) => <AboutCard key={x.k} x={x} s={s} reload={reload} />)}
    <p className="tiny">О жалобе пишу сразу, как нашёл. Когда отвечаешь о своём приложении, прямо говори, что ты основатель: так просят правила Reddit.</p>
  </>;
}

const MOD_EN = `Assalamu alaikum! I am the founder of Living Muslim, a free app without ads: habits around the five prayers, prayer times, Quran and adhkar. May I share one post about it in your community, saying openly that I made it? If it does not fit your rules, no problem at all, I will not post. JazakAllahu khairan.`;
const MOD_RU = 'Ассаляму алейкум! Я основатель Living Muslim, бесплатного приложения без рекламы: привычки вокруг пяти намазов, время намаза, Коран и азкары. Можно ли опубликовать у вас один пост о нём, открыто сказав, что это моё приложение? Если это не подходит под ваши правила, ничего страшного, публиковать не буду. ДжазакАллаху хайран.';

function Posts({ s, reload }: { s: BashirState; reload: () => void }) {
  const ph = rdPhase(s.cfg);
  const [story, setStory] = useState<BsStory | undefined>(s.st.story);
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [mod, setMod] = useState(false);
  const write = async () => {
    setBusy(true);
    const r = await bashirOp<{ story?: BsStory }>({ act: 'story', ask: ask.trim() });
    setBusy(false);
    if (r.story) { setStory(r.story); setAsk(''); reload(); } else alert('Не получилось написать. Попробуй ещё раз.');
  };
  const holes = /\[[^\]]+\]/.test(story?.body ?? '');
  return <>
    <PostWeek s={s} reload={reload} />
    <div className="bs-card"><b>Рассказ основателя</b><p>{ph.on ? (ph.end ? `Откроется ${dm(ph.end)}. До этого только помогаем людям.` : `Откроется через ${RD_DAYS} день после твоего первого ответа на Reddit.`) : 'Черновик на английском с переводом. Публикуешь ты.'}</p></div>
    {!ph.on && <>
      {story && <>
        <div className="bs-rep"><div className="bs-rh"><span>Черновик · EN</span></div><p><b>{story.title}</b></p><p>{story.body}</p></div>
        <p className="bs-ru"><b>По-русски:</b> {story.ru}</p>
        {holes && <p className="bs-warn">В квадратных скобках места, которые знаешь только ты. Заполни их перед публикацией.</p>}
        <div className="bs-row"><Copy t={story.title} label="Скопировать заголовок" /><Copy t={story.body} label="Скопировать текст" /></div>
        <input className="bs-in" value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={400} placeholder="Что изменить? Можно по-русски" />
      </>}
      <button type="button" className="pri-btn big-btn bs-btn" disabled={busy || (Boolean(story) && !ask.trim())} onClick={write}>{busy ? 'Пишу, обычно до 30 с…' : story ? 'Переписать' : 'Написать черновик'}</button>
    </>}
    <div className="hq-sec"><span>Где можно рассказать о приложении</span></div>
    <div className="bs-card"><b>Твой профиль Reddit</b><p>Можно, это твоя страница.</p></div>
    <div className="bs-card"><b>Разделы о своих проектах</b><p>Перед постом открой «Rules» раздела: у каждого они свои.</p></div>
    <div className="bs-card"><b>r/MuslimLounge</b><p>Только с разрешения модераторов.</p>
      <button type="button" className="link-btn" onClick={() => setMod((v) => !v)}>{mod ? 'Скрыть письмо' : 'Письмо модераторам'}</button>
      {mod && <><p>{MOD_EN}</p><p className="bs-ru"><b>По-русски:</b> {MOD_RU}</p><div className="bs-row"><Copy t={MOD_EN} label="Скопировать" /><a className="ghost-btn" href="https://www.reddit.com/message/compose?to=r/MuslimLounge" target="_blank" rel="noopener noreferrer">Написать им</a></div></>}
    </div>
    <div className="bs-card"><b>r/converts</b><p>Нельзя: реклама и тексты от ИИ запрещены. То же в r/islam.</p></div>
    <p className="tiny">Правила прочитаны 30.12.2026, их могут менять. Один текст в один раздел: одинаковые посты Reddit считает спамом.</p>
  </>;
}

export function BashirReddit({ s, reload, busy, run, msg }: { s: BashirState; reload: () => void; busy: boolean; run: () => void; msg: string }) {
  const [tab, setTab] = useState<'reply' | 'about' | 'posts'>('reply');
  const ph = rdPhase(s.cfg), n = s.cfg.rd?.n ?? 0;
  const wait = bsWaiting(s).filter((x) => x.plat === 'reddit');
  const about = bsAboutNew(s).length, posts = bsPostsWait(s);
  return (
    <div className="bs-rd">
      <div className="kh-chips">
        <button type="button" aria-pressed={tab === 'reply'} onClick={() => setTab('reply')}>Ответы{wait.length ? ` ${wait.length}` : ''}</button>
        <button type="button" aria-pressed={tab === 'about'} onClick={() => setTab('about')}>О нас{about ? ` ${about}` : ''}</button>
        <button type="button" aria-pressed={tab === 'posts'} onClick={() => setTab('posts')}>Посты{posts ? ` ${posts}` : ''}</button>
      </div>
      {tab === 'reply' && <>
        <div className="bs-card">
          {ph.on ? <>
            <b>{ph.day ? `Знакомимся с Reddit: день ${ph.day} из ${RD_DAYS}` : `Первые ${RD_DAYS} день: знакомимся с Reddit`}</b>
            <div className="bs-prog"><i style={{ width: `${(ph.day / RD_DAYS) * 100}%` }} /></div>
            <p>{ph.end ? `Отвечено ${n}. До ${dm(ph.end)} только помогаем, без ссылок и без рассказов о приложении.` : 'Счёт начнётся с твоего первого ответа. Только помогаем, без ссылок и без рассказов о приложении.'}</p>
          </> : <><b>Знакомство с Reddit закончено</b><p>Отвечено {n}. Теперь можно опубликовать рассказ основателя: вкладка «Посты».</p></>}
        </div>
        {!wait.length && <p className="hq-empty">Новых вопросов с Reddit нет.</p>}
        {wait.map((x) => <FindCard key={x.id} x={x} s={s} reload={reload} />)}
        <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={run}>{busy ? 'Ищу…' : '↻ Искать ещё'}</button></div>
        {msg && <p className="tiny" role="status">{msg}</p>}
      </>}
      {tab === 'about' && <About s={s} reload={reload} />}
      {tab === 'posts' && <Posts s={s} reload={reload} />}
    </div>
  );
}
