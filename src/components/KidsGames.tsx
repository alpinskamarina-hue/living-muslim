import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { authMe } from '../auth';
import type { CryptoOrder } from '../cryptoPay';
import { _t, _tj, LANG, LOC } from '../i18n';
import { gamesDrop, gamesFind, gamesInvite, gamesMe, gamesPay, gamesPeople, loadGame, warmGame, type GameId, type GamesHit, type GamesMe, type GamesPerson } from '../kidsGames';
import { useLayer } from '../layer';
import PRICES from '../storePrices.json';
import { track } from '../usage';
import { CryptoPay, NoPay } from './CryptoPay';
import { useCryptoOk } from '../region';
import { Ava } from './Nick';

/** The game over the whole screen, with no menu of the app around it: a child cannot wander off into other sections. */
function Playing({ url, onClose }: { url: string; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useLayer(true, onClose);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => { if (e.data === 'lm-game-exit' && e.source === frame.current?.contentWindow) history.back(); };
    window.addEventListener('message', onMsg);
    document.documentElement.classList.add('kgm-on');
    return () => { window.removeEventListener('message', onMsg); document.documentElement.classList.remove('kgm-on'); };
  }, []);
  return createPortal(<div className="kgm-full" role="dialog" aria-modal="true" aria-label={_t("Город света")}><iframe ref={frame} src={url} title={_t("Город света")} allow="autoplay" /></div>, document.body);
}

const lastSeen = (d: string | null) => (d ? `последний вход ${new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : 'входа ещё не было');
const nickOf = (p: { name: string; nick: string | null }) => (p.nick ? `@${p.nick}` : p.name);

/** «Кто видит игры»: only for the owner, so in Russian only. A tap on the person opens the games and writes to their «Личные». */
function Guests() {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ q: string; l: GamesHit[] } | null>(null);
  const [people, setPeople] = useState<GamesPerson[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [ask, setAsk] = useState('');
  const n = q.trim().replace(/^@/, '').toLowerCase();
  const load = () => gamesPeople().then((l) => setPeople(l ?? [])).catch(() => setMsg('Список не загрузился. Проверь интернет.'));
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!/^[a-z0-9_.]{2,20}$/.test(n)) { setHits(null); return undefined; }
    let on = true;
    const t = setTimeout(() => { gamesFind(n).then((l) => { if (on) setHits({ q: n, l: l ?? [] }); }).catch(() => { if (on) setMsg('Поиск не ответил. Проверь интернет.'); }); }, 280);
    return () => { on = false; clearTimeout(t); };
  }, [n]);
  const give = async (p: { uid: string; name: string; nick: string | null }) => {
    if (busy) return;
    setBusy(p.uid); setMsg('');
    try {
      const a = await gamesInvite(p.uid);
      if (a?.r === 'ok') {
        setMsg(a.sent ? `Готово: ${nickOf(p)} видит «Детские игры», приглашение уже в личных сообщениях.` : `Доступ для ${nickOf(p)} открыт, но сообщение не ушло: настройки человека не разрешают писать в личные. Скажи, что игра лежит в «Сервисах».`);
        setQ(''); setHits(null); await load();
      } else setMsg('Не получилось добавить этого человека.');
    } catch { setMsg('Не получилось. Проверь интернет.'); }
    setBusy('');
  };
  const drop = async (p: GamesPerson) => {
    if (ask !== p.uid) { setAsk(p.uid); return; }
    setAsk('');
    try { await gamesDrop(p.uid); setMsg(`Доступ для ${nickOf(p)} закрыт.`); await load(); } catch { setMsg('Не получилось. Проверь интернет.'); }
  };
  return (
    <section className="kgm-who">
      <h2>Кто видит игры</h2>
      <p>Этот блок видишь только ты. Начни вводить ник и нажми на человека: приглашение сразу придёт в личные сообщения.</p>
      <label><small>Ник в Living Muslim</small>
        <input type="search" maxLength={21} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="@ник" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {hits && hits.q === n && (hits.l.length ? (
        <ul className="kgm-hits">
          {hits.l.map((h) => (
            <li key={h.uid}><Ava pick={h.avatar} color={h.color} name={h.name} size={42} /><span><b>{h.name || 'Без имени'}</b><small>@{h.nick}</small></span>
              <button type="button" disabled={busy !== ''} onClick={() => void give(h)}>{busy === h.uid ? 'Отправляю…' : h.have ? 'Ещё раз' : 'Пригласить'}</button></li>
          ))}
        </ul>
      ) : <p>Такого ника не нашлось. Возможно, человек скрыл себя из поиска.</p>)}
      {msg && <p className="kgm-msg" role="status">{msg}</p>}
      {people.length > 0 && <h3>Уже видят</h3>}
      <ul className="kgm-people">
        {people.map((p) => (
          <li key={p.uid}><Ava pick={p.avatar} color={p.color} name={p.name} size={42} /><span><b>{p.name || 'Без имени'}</b><small>{p.nick ? `@${p.nick} · ` : ''}{lastSeen(p.seen)}</small></span>
            <button type="button" onClick={() => void drop(p)}>{ask === p.uid ? 'Точно закрыть?' : 'Закрыть'}</button></li>
        ))}
      </ul>
    </section>
  );
}

type Term = 'm' | 'y';
const PRICE = PRICES.games;
/** How much cheaper the year is than twelve months, in whole percent. */
const YEAR_OFF = Math.round((1 - PRICE.y / (PRICE.m * 12)) * 100);
const money = (n: number) => `€${n.toFixed(2).replace('.', LANG === 'en' ? '.' : ',')}`;
const dayOf = (d: string) => new Date(d).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });

/** «Детские игры» in «Сервисы» (27.12.2026): the list of games, for now one, «Город света». One subscription opens every game;
 *  the mosque of «Город света» is free. The price is only here, on the page of the adult: inside the game there is none. */
export function KidsGames({ back, onExit }: { back: string; onExit: () => void }) {
  const [me, setMe] = useState<GamesMe | 'err' | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [err, setErr] = useState(false);
  const [game, setGame] = useState<{ id: GameId; url: string } | null>(null);
  const [on, setOn] = useState(false);
  const [term, setTerm] = useState<Term>('y');
  const [pay, setPay] = useState(false);
  const cryptoOk = useCryptoOk();
  const [asGuest, setAsGuest] = useState(false); // the owner looks at the page as those he invited see it
  const [demo, setDemo] = useState(false); // a test link: the payment went through, but nothing was charged or opened
  const alive = useRef(true);
  // The child played on another device meanwhile: an open game holds the older city in its memory and would write it back. It opens anew.
  const [again, setAgain] = useState(false);
  useEffect(() => {
    const f = (e: Event) => {
      if (!(e as CustomEvent<string[]>).detail.includes('lm_city_1')) return;
      const v = localStorage.getItem('lm_city_1');
      setAgain(true);
      setTimeout(() => { try { if (v) localStorage.setItem('lm_city_1', v); } catch { /* full */ } setAgain(false); }, 150);
    };
    window.addEventListener('lm-extra', f);
    return () => window.removeEventListener('lm-extra', f);
  }, []);
  const load = () => gamesMe().then((m) => { if (alive.current) setMe(m); }).catch(() => { if (alive.current) setMe('err'); });
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (game) URL.revokeObjectURL(game.url); }, [game]);

  const m = me && me !== 'err' && me.ok ? me : null;
  const beta = !gamesPay(); // the plaque without the payment
  const owner = Boolean(m?.owner) && !asGuest;
  const paid = asGuest ? Boolean(m?.paid) || demo : Boolean(m?.paid || m?.keys?.city);
  const id: GameId = owner || paid ? 'city' : 'city-free';
  const key = m?.keys?.[id];
  useEffect(() => { if (key) warmGame(id).catch(() => { /* «Играть» asks again */ }); }, [id, key]);
  const play = async () => {
    if (part !== null || !key) return;
    track('games', id === 'city' ? 'play_city' : 'try_city');
    if (game?.id === id) { setOn(true); return; }
    setErr(false); setPart(0);
    try {
      const url = await loadGame(id, key, (x) => { if (alive.current) setPart(Math.floor(x * 100) / 100); });
      if (!alive.current) { URL.revokeObjectURL(url); return; }
      setGame({ id, url }); setOn(true);
    } catch { if (alive.current) setErr(true); }
    if (alive.current) setPart(null);
  };
  const openPay = () => { track('games', `pay_${term}`); setPay(true); };
  const order: CryptoOrder = {
    kind: 'svc', svc: 'games', plan: term, eur: PRICE[term], cardSoon: true, done: _t("Детские игры открыты"),
    title: term === 'y' ? _t("Детские игры, год") : _t("Детские игры, месяц"),
  };
  const playBtn = (text: string, cls = '') => (
    <button type="button" className={`kgm-play${cls}`} disabled={part !== null || !key} onClick={() => void play()}>
      {part !== null && <i style={{ width: `${Math.round(part * 100)}%` }} />}
      <span>{part === null ? text : part < 1 ? `${_t("Загружаю город…")} ${Math.round(part * 100)}%` : _t("Почти готово…")}</span>
    </button>
  );
  const terms = (
    <div className="kgm-terms" role="group" aria-label={_t("Срок подписки")}>
      <button type="button" aria-pressed={term === 'm'} onClick={() => setTerm('m')}><small>{_t("Месяц")}</small><b>{money(PRICE.m)}</b></button>
      <button type="button" aria-pressed={term === 'y'} onClick={() => setTerm('y')}><small>{_t("Год")} <em>−{YEAR_OFF}%</em></small><b>{money(PRICE.y)}</b></button>
    </div>
  );
  return (
    <div className="page kgm">
      <button type="button" className="link-btn pro-back" onClick={onExit}>{back}</button>
      <h1>{_t("Детские игры")}</h1>
      {me === null && <p className="kgm-note">{_t("Открываю…")}</p>}
      {me === 'err' && <p className="kgm-note" role="alert">{_t("Не удалось проверить доступ. Проверь интернет.")}</p>}
      {me && me !== 'err' && !me.ok && <p className="kgm-note">{_t("Детские игры пока открыты только по приглашению.")}</p>}
      {m && (<>
        <article className="kgm-card">
          <div className="kgm-pic"><img src="/games-data/city.jpg" alt="" width={900} height={643} />
            {(beta || !owner) && <span className={paid && !beta ? 'ok' : ''}>{paid && !beta ? _t("Подписка открыта") : _t("По подписке")}</span>}</div>
          <div>
            <h2>{_t("Город света")}</h2>
            <p>{_t("Собери мечеть, оживи сад, построй мост и открой рынок. 6–9 лет, без рекламы.")}</p>
            {beta ? (<>
              <div className="kgm-free"><b>{_t("Это платная игра")}</b><span>{_tj("Подписка на все игры: {0} в месяц или {1} в год. Пока идёт закрытая бета, для приглашённых игра открыта бесплатно. Оплату включим позже.", money(PRICE.m), money(PRICE.y))}</span></div>
              {playBtn(_t("Играть"), ' gap')}
            </>) : owner || paid ? playBtn(_t("Играть")) : (<>
              <div className="kgm-free"><b>{_t("Мечеть бесплатно, дальше платно")}</b><span>{_t("Попробуйте с ребёнком. Подписка откроет сад, мост, рынок и все новые игры.")}</span></div>
              {cryptoOk && <>{terms}
              <button type="button" className="kgm-play" onClick={openPay}><span>{_t("Оплатить криптовалютой")}</span></button></>}
              {cryptoOk === false && <NoPay />}
              {playBtn(_t("Попробовать бесплатно"), ' line')}
              {cryptoOk && <p className="kgm-soon">{_t("Скоро можно будет оплатить и картой.")}</p>}
            </>)}
            {err && <p className="kgm-err" role="alert">{_t("Игра не загрузилась. Проверь интернет и попробуй ещё раз.")}</p>}
          </div>
        </article>
        {!beta && !owner && !paid && <p className="kgm-note">{_t("Один платёж открывает игры на месяц или на год. Сам он не повторяется. Внутри игры ребёнок не видит ни цен, ни кнопок оплаты.")}</p>}
        {!beta && !owner && !paid && !authMe() && <p className="kgm-note">{_t("Перед оплатой войди по почте, чтобы подписка сохранилась за тобой.")} <a href="/app/?go=me">{_t("Войти по почте")}</a></p>}
        {!beta && !owner && paid && (<>
          <p className="kgm-ok" role="status">{m.until ? _tj("Все игры открыты до {0}, новые тоже.", dayOf(m.until)) : _t("Все игры открыты, новые тоже.")}</p>
          {cryptoOk && m.until && <details className="kgm-more"><summary>{_t("Продлить подписку")}</summary>{terms}<button type="button" className="kgm-play" onClick={openPay}><span>{_t("Оплатить криптовалютой")}</span></button><p>{_t("Новый срок прибавится к оплаченному.")}</p></details>}
          <p className="kgm-note">{_t("Подписка привязана к твоему профилю. На другом телефоне войди со своей почтой, и игры откроются там.")}</p>
        </>)}
        <p className="kgm-note">{_t("Игра сохраняется сама, а после входа в аккаунт она одинакова на всех твоих устройствах. Новые игры появятся здесь.")}</p>
        {m.owner && !beta && (
          <p className="kgm-note kgm-own">{asGuest ? 'Сейчас ты видишь страницу глазами приглашённого.' : 'Ты играешь бесплатно. Приглашённые видят цену и кнопку оплаты.'}
            <button type="button" onClick={() => { setAsGuest(!asGuest); setDemo(false); setErr(false); window.scrollTo(0, 0); }}>{asGuest ? 'Вернуть мой вид' : 'Посмотреть, как видят они'}</button></p>
        )}
        {owner && <Guests />}
      </>)}
      {pay && <CryptoPay order={order} onClose={() => setPay(false)} onPaid={() => { track('games', `paid_${term}`); void load(); }} onDemo={() => setDemo(true)} />}
      {on && game && !again && <Playing url={game.url} onClose={() => setOn(false)} />}
    </div>
  );
}
