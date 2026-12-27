import { useCallback, useEffect, useRef, useState } from 'react';
import { authMe, signOut } from '../auth';
import { doneEps, EPISODES, markDone, openEpisode, siraAdd, siraList, siraMe, siraRemove, still, type Episode, type SiraGuest, type SiraMe } from '../sira';
import { EmailSheet } from './EmailSheet';

const LINK = 'https://living-muslim.app/sira';
const keepBack = () => { try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: '/sira', at: Date.now() })); } catch { /* */ } };
const dropBack = () => { try { localStorage.removeItem('lm.halalBack'); } catch { /* */ } };
const Play = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" /></svg>;

type State = 'load' | 'out' | 'closed' | 'net' | SiraMe;

export function SiraApp() {
  // A reload in the middle of an episode opens the list: forget the old mark of the history.
  useState(() => { if (history.state?.sira) history.replaceState(null, ''); });
  const [st, setSt] = useState<State>(() => (authMe() ? 'load' : 'out'));
  const [ask, setAsk] = useState(false);
  const [ep, setEp] = useState<Episode | null>(null);
  const [done, setDone] = useState(doneEps);

  const check = useCallback(async () => {
    if (!authMe()) { setSt('out'); return; }
    setSt('load');
    try { const m = await siraMe(); setSt(m.ok ? m : 'closed'); }
    catch (e) { setSt((e as Error).message === 'signin' ? 'out' : 'net'); }
  }, []);
  useEffect(() => { void check(); }, [check]);

  const leave = async () => { await signOut(); setSt('out'); };

  if (typeof st === 'string') {
    return (<>
      <main className="sira-gate">
        <h1>Сира</h1>
        {st === 'load' && <p role="status">Открываю…</p>}
        {st === 'out' && <>
          <p>Путь Пророка Мухаммада ﷺ на живой карте. Раздел пока закрыт: войди с почтой, которой дали доступ.</p>
          <button type="button" className="sira-btn" onClick={() => { keepBack(); setAsk(true); }}>Войти</button>
        </>}
        {st === 'closed' && <>
          <p>Для почты <b>{authMe()?.email}</b> доступ пока не открыт. Напиши тому, кто тебя пригласил, или войди с другой почтой.</p>
          <button type="button" className="sira-btn" onClick={() => void leave()}>Войти с другой почтой</button>
        </>}
        {st === 'net' && <>
          <p>Не получилось открыть. Проверь интернет.</p>
          <button type="button" className="sira-btn" onClick={() => void check()}>Повторить</button>
        </>}
        <a className="sira-link" href="/app/">В приложение Living Muslim</a>
      </main>
      {ask && <EmailSheet why="svc" name={authMe()?.name || ''} head="Вход в «Сиру»" text="Введи почту, которой дали доступ. Пароль не нужен: пришлём код."
          onClose={(r) => { setAsk(false); dropBack(); if (r?.signedIn) void check(); }} />}
    </>);
  }

  const next = EPISODES.find((e) => !done.includes(e.n)) ?? EPISODES[0]!;
  return (
    <>
      <main className="sira-home" hidden={ep !== null}>
        <header className="sira-head">
          <div><h1>Сира</h1><p>Жизнь Пророка Мухаммада ﷺ</p></div>
          <a className="sira-link" href="/app/?go=services">Все сервисы</a>
        </header>
        <section className="sira-hero" style={{ backgroundImage: `url(${still(next.n)})` }}>
          <div>
            <small>Серия {next.n} · {next.min}</small>
            <h2>{next.title}</h2>
            <p>{next.about}</p>
            <button type="button" className="sira-btn" onClick={() => setEp(next)}><Play />{done.length === 0 ? 'Начать путь' : done.length < EPISODES.length ? 'Продолжить путь' : 'Пройти ещё раз'}</button>
          </div>
        </section>
        <section className="sira-part">
          <h2>Хиджра</h2>
          <p className="sira-sub">622 год. Из Мекки в Медину.</p>
          <ol className="sira-eps">
            {EPISODES.map((e) => (
              <li key={e.n}>
                <button type="button" onClick={() => setEp(e)}>
                  <img src={still(e.n)} alt="" width={720} height={450} />
                  <span><b>{e.n}. {e.title}</b><small>{e.when} · {e.min}{done.includes(e.n) ? ' · пройдена' : ''}</small></span>
                </button>
              </li>
            ))}
          </ol>
          <p className="sira-note">Это черновик: тексты ещё проверяет знающий человек. Остальные серии появятся здесь по мере готовности. Голоса созданы ИИ (ElevenLabs).</p>
        </section>
        {st.owner && <Guests />}
        <button type="button" className="sira-link" onClick={() => void leave()}>Выйти ({authMe()?.email})</button>
      </main>
      {ep && <Player key={ep.n} ep={ep} k={st.keys?.[ep.n]} onEnd={() => setDone(markDone(ep.n))} onNext={setEp} onClose={() => setEp(null)} />}
    </>
  );
}

function Player({ ep, k, onEnd, onNext, onClose }: { ep: Episode; k?: string; onEnd: () => void; onNext: (e: Episode) => void; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [err, setErr] = useState(false);
  const [over, setOver] = useState(false);
  const [again, setAgain] = useState(0);
  const x = useRef<HTMLButtonElement>(null);
  const end = useRef(onEnd); end.current = onEnd;
  const close = useRef(onClose); close.current = onClose;
  const next = EPISODES.find((e) => e.n === ep.n + 1);
  const leave = () => { if (history.state?.sira) history.back(); else close.current(); };

  useEffect(() => {
    let off = false; let free = () => {};
    setErr(false); setUrl('');
    if (!k) { setErr(true); return undefined; }
    openEpisode(ep.n, k).then((r) => { if (off) { r.close(); return; } free = r.close; setUrl(r.url); }).catch(() => { if (!off) setErr(true); });
    return () => { off = true; free(); };
  }, [ep.n, k, again]);
  useEffect(() => {
    x.current?.focus();
    const msg = (e: MessageEvent) => { if (e.origin === location.origin && e.data === 'sira-end') { setOver(true); end.current(); } };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); };
    // «Назад» on the phone closes the episode, not the whole section.
    if (history.state?.sira) history.replaceState({ sira: ep.n }, ''); else history.pushState({ sira: ep.n }, '');
    const pop = () => close.current();
    window.addEventListener('message', msg); window.addEventListener('keydown', key); window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('message', msg); window.removeEventListener('keydown', key); window.removeEventListener('popstate', pop);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="sira-play" role="dialog" aria-modal="true" aria-label={ep.title}>
      {url ? <iframe src={url} title={ep.title} allow="autoplay" />
        : <div className="sira-wait"><img src={still(ep.n)} alt="" /><p role="status">{err ? 'Серия не загрузилась. Проверь интернет.' : `Загружаю серию «${ep.title}»…`}</p>
          {err && <button type="button" className="sira-btn" onClick={() => setAgain((n) => n + 1)}>Повторить</button>}</div>}
      <button ref={x} type="button" className="sira-x" aria-label="Закрыть серию" onClick={leave}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      {over && (
        <div className="sira-over">
          <p>Серия {ep.n} пройдена</p>
          {next ? <button type="button" className="sira-btn" onClick={() => onNext(next)}><Play />{next.n}. {next.title}</button>
            : <button type="button" className="sira-btn" onClick={leave}>К списку серий</button>}
          <button type="button" className="sira-link" onClick={() => setOver(false)}>Остаться на карте</button>
        </div>
      )}
    </div>
  );
}

/** «Кто видит Сиру»: only for the owner. */
function Guests() {
  const [list, setList] = useState<SiraGuest[] | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ask, setAsk] = useState('');
  const load = () => siraList().then((l) => setList(l ?? [])).catch(() => setMsg('Список не загрузился. Обнови страницу.'));
  useEffect(() => { void load(); }, []);

  const add = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await siraAdd(email, name);
      if (r === 'ok') { setMsg(`Доступ открыт для ${email.trim().toLowerCase()}. Отправь приглашение кнопкой ниже.`); setEmail(''); setName(''); await load(); }
      else setMsg(r === 'email' ? 'Похоже, в почте опечатка.' : 'Не получилось добавить.');
    } catch { setMsg('Не получилось. Проверь интернет.'); }
    setBusy(false);
  };
  const remove = async (e: string) => {
    if (ask !== e) { setAsk(e); return; }
    setAsk('');
    try { await siraRemove(e); setMsg(`Доступ для ${e} закрыт.`); await load(); } catch { setMsg('Не получилось. Проверь интернет.'); }
  };
  const invite = async (g: SiraGuest) => {
    const text = `Ас-саляму алейкум! Открыл тебе доступ к «Сире», это путь Пророка ﷺ на живой карте: ${LINK}\nВойди с почтой ${g.email}, пароль не нужен.`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); setMsg('Приглашение скопировано, вставь его в любой чат.');
    } catch (e) { if ((e as Error).name !== 'AbortError') setMsg(text); }
  };
  return (
    <section className="sira-part sira-guests">
      <h2>Кто видит «Сиру»</h2>
      <p className="sira-sub">Этот блок видишь только ты. Добавь почту человека, и он сможет войти.</p>
      <form onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <label><small>Почта</small><input type="email" required maxLength={120} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label><small>Имя, чтобы не забыть</small><input maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button type="submit" className="sira-btn" disabled={busy}>{busy ? 'Добавляю…' : 'Открыть доступ'}</button>
      </form>
      {msg && <p className="sira-msg" role="status">{msg}</p>}
      {list && list.length === 0 && <p className="sira-note">Пока доступ только у тебя.</p>}
      <ul>
        {list?.map((g) => (
          <li key={g.email}>
            <span><b>{g.name || g.email}</b><small>{g.name ? `${g.email} · ` : ''}{g.seen ? `последний вход ${new Date(g.seen).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : 'входа ещё не было'}</small></span>
            <button type="button" className="sira-link" onClick={() => void invite(g)}>Пригласить</button>
            <button type="button" className="sira-link" onClick={() => void remove(g.email)}>{ask === g.email ? 'Точно закрыть?' : 'Закрыть доступ'}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
