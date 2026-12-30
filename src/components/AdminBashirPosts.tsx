// Башир · «Reddit» → «Посты»: the post of the week and the answers under his posts (30.12.2026, mockup
// /mnt/project-files/reddit/posts approved; the server is api/_bashir_post.js). The owner posts everything himself.
import { useState } from 'react';
import { bashirOp, bsNoAi, bsPostWait, type BashirState, type BsPost, type BsPosted, type BsPostReply } from '../bashir';
import { postUrl } from '../redditPlan.js';
import { ago } from './AdminBashir';

const ERR: Record<string, string> = { rules: 'Не получилось прочитать правила разделов. Попробуй позже.', url: 'Это не адрес поста. Открой пост и скопируй адрес целиком, в нём есть «/comments/».', none: 'Обнови страницу: здесь уже что-то изменилось.', notoken: 'Нужен ключ Treg.', nosecret: 'На сервере нет ключа.' };
const send = async (body: Record<string, unknown>) => {
  const r = await bashirOp<Record<string, unknown>>({ act: 'post', ...body });
  if (r.error) alert(ERR[r.error] ?? 'Не получилось. Попробуй ещё раз.');
  return r;
};
const put = async (t: string, url?: string) => {
  const cp = navigator.clipboard?.writeText(t); // while the page still has focus, then the new tab
  if (url) window.open(url, '_blank', 'noopener');
  try { if (!cp) throw new Error('noclip'); await cp; return true; } catch { prompt('Скопируй текст:', t); return false; }
};
export const NOAI = 'Здесь запрещены тексты, написанные ИИ. Напиши своими словами, мысли ниже только в помощь.';

function Draft({ p, s, reload }: { p: BsPost; s: BashirState; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<'' | 'fix' | 'new' | 'done'>('');
  const [t, setT] = useState('');
  const [copied, setCopied] = useState('');
  const go = async (what: string, body: Record<string, unknown>) => {
    setBusy(what);
    const r = await send(body);
    setBusy('');
    if (!r.error) { setOpen(''); setT(''); reload(); }
  };
  const holes = /\[[^\]]+\]/.test(p.body);
  const mark = (k: string) => { setCopied(k); setTimeout(() => setCopied(''), 4000); };
  const pick = (k: typeof open) => { setOpen((v) => (v === k ? '' : k)); setT(''); };
  if (bsNoAi(`r/${p.sub}`, s)) return <p className="bs-warn">В r/{p.sub} теперь запрещены тексты от ИИ. Этот пост туда нельзя. <button type="button" className="link-btn" disabled={Boolean(busy)} onClick={() => go('new', { v: 'new' })}>Написать другой</button></p>;
  return (
    <div className="kt-dr bs-dr bs-post">
      <div className="kt-hd bs-hd"><b className="bs-place">Пост недели · r/{p.sub}</b><span className="kt-tm">{ago(p.at)}</span></div>
      <div className="bs-rep"><div className="bs-rh"><span>Заголовок · EN</span></div><p><b>{p.title}</b></p></div>
      <div className="bs-rep"><div className="bs-rh"><span>Текст · EN</span></div><p>{p.body}</p></div>
      <p className="bs-ru"><b>По-русски:</b> {p.ru_title}{'\n'}{p.ru}</p>
      {holes && <p className="bs-warn">В квадратных скобках места, которые знаешь только ты. Заполни их перед публикацией.</p>}
      <p className="bs-warn"><b>Правила раздела:</b> {p.check || 'прочитай «Rules» перед публикацией.'} <a href={`https://www.reddit.com/r/${p.sub}/about/rules`} target="_blank" rel="noopener noreferrer">Все правила</a></p>
      <button type="button" className="pri-btn big-btn bs-btn" onClick={async () => { if (await put(p.body, `https://www.reddit.com/r/${p.sub}/submit?type=TEXT&title=${encodeURIComponent(p.title)}`)) mark('b'); }}>{copied === 'b' ? '✓ Текст скопирован, вставь в пост' : 'Скопировать и открыть Reddit'}</button>
      <button type="button" className="link-btn" onClick={async () => { if (await put(p.title)) mark('t'); }}>{copied === 't' ? '✓ Скопировано' : 'Скопировать заголовок отдельно'}</button>
      <div className="kt-acts">
        <button type="button" className="p" disabled={Boolean(busy)} onClick={() => pick('done')}>Опубликовал ✓</button>
        <button type="button" disabled={Boolean(busy)} onClick={() => pick('fix')}>Поправить</button>
        <button type="button" disabled={Boolean(busy)} onClick={() => pick('new')}>Другая тема</button>
      </div>
      {open === 'done' && <>
        <input className="bs-in" value={t} onChange={(e) => setT(e.target.value)} placeholder="Вставь адрес поста" inputMode="url" />
        <button type="button" className="pri-btn big-btn bs-btn" disabled={Boolean(busy) || !postUrl(t)} onClick={() => go('done', { v: 'done', id: p.id, url: t.trim() })}>Готово, следи за ответами</button>
        {t.trim() && !postUrl(t) && <p className="tiny">{ERR.url}</p>}
        <button type="button" className="link-btn" disabled={Boolean(busy)} onClick={() => go('done', { v: 'done', id: p.id })}>Адрес добавлю потом</button>
      </>}
      {(open === 'fix' || open === 'new') && <>
        <input className="bs-in" value={t} onChange={(e) => setT(e.target.value)} maxLength={400} placeholder={open === 'fix' ? 'Что изменить? Можно по-русски' : 'О чём? Или оставь пустым'} />
        <button type="button" className="pri-btn big-btn bs-btn" disabled={Boolean(busy) || (open === 'fix' && !t.trim())} onClick={() => go(open, { v: open, ask: t.trim() })}>{busy ? 'Пишу, обычно до 30 с…' : open === 'fix' ? 'Поправить' : 'Написать на другую тему'}</button>
      </>}
      <button type="button" className="link-btn" disabled={Boolean(busy)} onClick={() => go('skip', { v: 'skip' })}>Пропустить неделю</button>
    </div>
  );
}

function Answer({ p, x, s, reload }: { p: BsPosted; x: BsPostReply; s: BashirState; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const no = bsNoAi(p.url || `r/${p.sub}`, s);
  const mark = async (v: string) => { setBusy(true); await send({ v: 'reply', id: p.id, k: x.k, s: v }); setBusy(false); reload(); };
  return (
    <div className="bs-ans">
      <div className="kt-hd bs-hd"><b className="bs-place">u/{x.author}</b><span className="kt-tm">{ago(x.at)}</span></div>
      <p className="bs-q">{x.text}</p>
      <p className="bs-ru"><b>По-русски:</b> {x.ru}</p>
      {no ? <p className="bs-warn">{NOAI}</p> : <div className="bs-rep"><div className="bs-rh"><span>Ответ</span></div><p>{x.reply}</p></div>}
      <p className="bs-ru"><b>{no ? 'Мысли для ответа:' : 'Ответ по-русски:'}</b> {x.ru_reply || x.reply}</p>
      {no ? <a className="pri-btn big-btn bs-btn" href={x.url} target="_blank" rel="noopener noreferrer">Открыть на Reddit</a>
        : <button type="button" className="pri-btn big-btn bs-btn" onClick={async () => { if (await put(x.reply, x.url)) { setOk(true); setTimeout(() => setOk(false), 4000); } }}>{ok ? '✓ Скопировано, вставь в ответ' : 'Скопировать и открыть'}</button>}
      <div className="kt-acts">
        <button type="button" className="p" disabled={busy} onClick={() => mark('done')}>Я ответил ✓</button>
        <button type="button" disabled={busy} onClick={() => mark('skip')}>Не нужно</button>
      </div>
    </div>
  );
}

function Posted({ p, s, reload }: { p: BsPosted; s: BashirState; reload: () => void }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const wait = bsPostWait(p), live = Date.now() - Date.parse(p.at) < 7 * 86400000;
  return (
    <div className="kt-dr bs-dr bs-posted">
      <div className="kt-hd bs-hd"><b className="bs-place">r/{p.sub}</b><span className="kt-tm">{ago(p.at)}</span></div>
      <p className="bs-q"><b>{p.title}</b></p>
      {p.url ? <>
        <p className="tiny">{p.seen ? `▲ ${p.ups ?? 0} · ответов ${p.n ?? 0} · смотрел ${ago(p.seen)}` : live ? 'Первый раз посмотрю завтра.' : ''}{p.err ? ' В последний раз Reddit не ответил.' : ''}</p>
        <a className="link-btn" href={p.url} target="_blank" rel="noopener noreferrer">Открыть пост</a>
      </> : <>
        <input className="bs-in" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Вставь адрес поста, и я послежу за ответами" inputMode="url" />
        <button type="button" className="ghost-btn" disabled={busy || !postUrl(url)} onClick={async () => { setBusy(true); await send({ v: 'link', id: p.id, url: url.trim() }); setBusy(false); reload(); }}>Сохранить адрес</button>
      </>}
      {wait.map((x) => <Answer key={x.k} p={p} x={x} s={s} reload={reload} />)}
    </div>
  );
}

export function PostWeek({ s, reload }: { s: BashirState; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const d = s.st.post, posts = s.st.posts ?? [];
  const live = posts.some((p) => p.url && Date.now() - Date.parse(p.at) < 7 * 86400000);
  const write = async () => { setBusy('new'); await send({ v: 'new' }); setBusy(''); reload(); };
  const look = async () => {
    setBusy('look'); setMsg('');
    const r = await send({ v: 'look' });
    setBusy('');
    const t = String(r.r ?? '');
    if (!r.error) setMsg(t === 'posts: none' ? 'Только что смотрел.' : t === 'posts: error' ? 'Reddit не ответил. Попробуй позже.' : /new [1-9]/.test(t) ? 'Есть новые ответы.' : 'Новых ответов нет.');
    reload();
  };
  return <>
    {d ? <Draft key={d.id} p={d} s={s} reload={reload} /> : <div className="bs-card"><b>Пост недели</b><p>По воскресеньям пишу один полезный пост, без слов о приложении. Публикуешь ты. Правила раздела читаю каждый раз.</p>
      <button type="button" className="pri-btn big-btn bs-btn" disabled={Boolean(busy)} onClick={write}>{busy === 'new' ? 'Пишу, обычно до 30 с…' : 'Написать пост сейчас'}</button></div>}
    {posts.length > 0 && <div className="hq-sec"><span>Уже опубликовано</span></div>}
    {posts.map((p) => <Posted key={p.id} p={p} s={s} reload={reload} />)}
    {live && <button type="button" className="ghost-btn" disabled={Boolean(busy)} onClick={look}>{busy === 'look' ? 'Смотрю…' : '↻ Проверить ответы'}</button>}
    {msg && <p className="tiny" role="status">{msg}</p>}
  </>;
}
