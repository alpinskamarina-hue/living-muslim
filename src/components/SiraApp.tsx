import { useCallback, useEffect, useRef, useState } from 'react';
import { authMe, signOut } from '../auth';
import { cloudMe } from '../cloud';
import { doneEps, EPISODES, markDone, openEpisode, siraDrop, siraFind, siraInvite, siraList, siraMe, siraPeople, siraRemove, still, type Episode, type SiraGuest, type SiraHit, type SiraMe, type SiraPerson } from '../sira';
import { EmailSheet } from './EmailSheet';
import { Ava } from './Nick';

const LINK = 'https://living-muslim.app/sira';
const keepBack = () => { try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: '/sira', at: Date.now() })); } catch { /* */ } };
const dropBack = () => { try { localStorage.removeItem('lm.halalBack'); } catch { /* */ } };
const Play = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" /></svg>;

type State = 'load' | 'out' | 'closed' | 'net' | SiraMe;

export function SiraApp() {
  // A reload in the middle of an episode opens the list: forget the old mark of the history.
  useState(() => { if (history.state?.sira) history.replaceState(null, ''); });
  const [st, setSt] = useState<State>(() => (authMe() || cloudMe() ? 'load' : 'out'));
  const [ask, setAsk] = useState(false);
  const [ep, setEp] = useState<Episode | null>(null);
  const [done, setDone] = useState(doneEps);

  const check = useCallback(async () => {
    if (!authMe() && !cloudMe()) { setSt('out'); return; }
    setSt('load');
    try { const m = await siraMe(); setSt(m.ok ? m : authMe() ? 'closed' : 'out'); }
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
          <p>Путь Пророка Мухаммада ﷺ на живой карте. Раздел пока закрыт, его видят только приглашённые. Если тебя пригласили, войди в свой профиль Living Muslim.</p>
          <button type="button" className="sira-btn" onClick={() => { keepBack(); setAsk(true); }}>Войти</button>
        </>}
        {st === 'closed' && <>
          <p>Для твоего профиля доступ пока не открыт. Напиши тому, кто тебя пригласил, или войди в другой профиль.</p>
          <button type="button" className="sira-btn" onClick={() => void leave()}>Войти в другой профиль</button>
        </>}
        {st === 'net' && <>
          <p>Не получилось открыть. Проверь интернет.</p>
          <button type="button" className="sira-btn" onClick={() => void check()}>Повторить</button>
        </>}
        <a className="sira-link" href="/app/">В приложение Living Muslim</a>
      </main>
      {ask && <EmailSheet why="svc" name={authMe()?.name || ''} head="Вход в «Сиру»" text="Введи почту, с которой ты в Living Muslim. Пароль не нужен: пришлём код."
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
        {authMe() && <button type="button" className="sira-link" onClick={() => void leave()}>Выйти ({authMe()?.email})</button>}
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

const lastSeen = (d: string | null) => (d ? `последний вход ${new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : 'входа ещё не было');

/** Access by nick: a tap on the person opens «Сира» for them and sends the invitation to their «Личные». */
function ByNick() {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ q: string; l: SiraHit[] } | null>(null);
  const [people, setPeople] = useState<SiraPerson[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [ask, setAsk] = useState('');
  const n = q.trim().replace(/^@/, '').toLowerCase();
  const load = () => siraPeople().then((l) => setPeople(l ?? [])).catch(() => setMsg('Список не загрузился. Обнови страницу.'));
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!/^[a-z0-9_.]{2,20}$/.test(n)) { setHits(null); return undefined; }
    let on = true;
    const t = setTimeout(() => { siraFind(n).then((l) => { if (on) setHits({ q: n, l }); }).catch(() => { if (on) setMsg('Поиск не ответил. Проверь интернет.'); }); }, 280);
    return () => { on = false; clearTimeout(t); };
  }, [n]);

  const give = async (p: { uid: string; name: string; nick: string | null }) => {
    if (busy) return;
    const who = p.nick ? `@${p.nick}` : p.name;
    setBusy(p.uid); setMsg('');
    try {
      const a = await siraInvite(p.uid);
      if (a.r === 'ok') {
        setMsg(a.sent ? `Готово: ${who} видит «Сиру», приглашение уже в личных сообщениях.` : `Доступ для ${who} открыт, но сообщение не ушло: настройки человека не разрешают писать в личные. Отправь ссылку сам: ${LINK}`);
        setQ(''); setHits(null); await load();
      } else setMsg(a.r === 'me' ? 'Сначала открой приложение Living Muslim с этой же почтой, чтобы появился твой профиль.' : 'Не получилось добавить этого человека.');
    } catch { setMsg('Не получилось. Проверь интернет.'); }
    setBusy('');
  };
  const drop = async (p: SiraPerson) => {
    if (ask !== p.uid) { setAsk(p.uid); return; }
    setAsk('');
    try { await siraDrop(p.uid); setMsg(`Доступ для ${p.nick ? `@${p.nick}` : p.name} закрыт.`); await load(); } catch { setMsg('Не получилось. Проверь интернет.'); }
  };
  return (
    <>
      <label className="sira-nick"><small>Ник в Living Muslim</small>
        <input type="search" maxLength={21} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="@ник" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {hits && hits.q === n && (hits.l.length ? (
        <ul className="sira-hits">
          {hits.l.map((h) => (
            <li key={h.uid}><button type="button" disabled={busy !== ''} onClick={() => void give(h)}>
              <Ava pick={h.avatar} color={h.color} name={h.name} size={42} />
              <span><b>{h.name || 'Без имени'}</b><small>@{h.nick}</small></span>
              <em>{busy === h.uid ? 'Отправляю…' : h.have ? 'Отправить ещё раз' : 'Пригласить'}</em>
            </button></li>
          ))}
        </ul>
      ) : <p className="sira-note">Такого ника не нашлось. Возможно, человек скрыл себя из поиска.</p>)}
      {msg && <p className="sira-msg" role="status">{msg}</p>}
      <ul className="sira-people">
        {people.map((p) => (
          <li key={p.uid}>
            <Ava pick={p.avatar} color={p.color} name={p.name} size={42} />
            <span><b>{p.name || 'Без имени'}</b><small>{p.nick ? `@${p.nick} · ` : ''}{lastSeen(p.seen)}</small></span>
            <button type="button" className="sira-link" disabled={busy !== ''} onClick={() => void give(p)}>Отправить ещё раз</button>
            <button type="button" className="sira-link" onClick={() => void drop(p)}>{ask === p.uid ? 'Точно закрыть?' : 'Закрыть доступ'}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** «Кто видит Сиру»: only for the owner. Access is given by nick only (27.12.2026); an email added before that stays in the list
 *  until the owner closes it. */
function Guests() {
  const [old, setOld] = useState<SiraGuest[]>([]);
  const [ask, setAsk] = useState('');
  useEffect(() => { siraList().then((l) => setOld(l ?? [])).catch(() => { /* the main list says when the net is gone */ }); }, []);
  const remove = async (e: string) => {
    if (ask !== e) { setAsk(e); return; }
    setAsk('');
    if (await siraRemove(e).catch(() => '') === 'ok') setOld((l) => l.filter((x) => x.email !== e));
  };
  return (
    <section className="sira-part sira-guests">
      <h2>Кто видит «Сиру»</h2>
      <p className="sira-sub">Этот блок видишь только ты. Начни вводить ник и нажми на человека: приглашение сразу придёт ему в личные сообщения.</p>
      <ByNick />
      {old.length > 0 && (<>
        <h3>Добавлены раньше по почте</h3>
        <ul>
          {old.map((g) => (
            <li key={g.email}>
              <span><b>{g.name || g.email}</b><small>{g.name ? `${g.email} · ` : ''}{lastSeen(g.seen)}</small></span>
              <button type="button" className="sira-link" onClick={() => void remove(g.email)}>{ask === g.email ? 'Точно закрыть?' : 'Закрыть доступ'}</button>
            </li>
          ))}
        </ul>
      </>)}
    </section>
  );
}
