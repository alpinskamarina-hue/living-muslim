import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { _t } from '../i18n';
import { gamesDrop, gamesFind, gamesInvite, gamesMe, gamesPeople, loadGame, type GamesHit, type GamesMe, type GamesPerson } from '../kidsGames';
import { useLayer } from '../layer';
import { track } from '../usage';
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

/** «Детские игры» in «Сервисы» (27.12.2026): the list of games, for now one, «Город света». */
export function KidsGames({ back, onExit }: { back: string; onExit: () => void }) {
  const [me, setMe] = useState<GamesMe | 'err' | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [err, setErr] = useState(false);
  const [url, setUrl] = useState('');
  const [on, setOn] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; gamesMe().then(setMe).catch(() => setMe('err')); return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const key = me && me !== 'err' ? me.keys?.city : undefined;
  const play = async () => {
    if (part !== null || !key) return;
    track('games', 'play_city');
    if (url) { setOn(true); return; }
    setErr(false); setPart(0);
    try {
      const u = await loadGame('city', key, (p) => { if (alive.current) setPart(p); });
      if (!alive.current) { URL.revokeObjectURL(u); return; }
      setUrl(u); setOn(true);
    } catch { if (alive.current) setErr(true); }
    if (alive.current) setPart(null);
  };
  return (
    <div className="page kgm">
      <button type="button" className="link-btn pro-back" onClick={onExit}>{back}</button>
      <h1>{_t("Детские игры")}</h1>
      {me === 'err' && <p className="kgm-note" role="alert">{_t("Не удалось проверить доступ. Проверь интернет.")}</p>}
      {me && me !== 'err' && !me.ok && <p className="kgm-note">{_t("Детские игры пока открыты только по приглашению.")}</p>}
      {me && me !== 'err' && me.ok && (<>
        <article className="kgm-card">
          <img src="/games-data/city.jpg" alt="" width={900} height={643} />
          <div>
            <h2>{_t("Город света")}</h2>
            <p>{_t("Собери мечеть, оживи сад, построй мост и открой рынок. 6–9 лет, без рекламы.")}</p>
            <button type="button" className="kgm-play" disabled={part !== null || !key} onClick={() => void play()}>
              {part !== null && <i style={{ width: `${Math.round(part * 100)}%` }} />}
              <span>{part === null ? _t("Играть") : part < 1 ? `${_t("Загружаю город…")} ${Math.round(part * 100)}%` : _t("Почти готово…")}</span>
            </button>
            {err && <p className="kgm-err" role="alert">{_t("Игра не загрузилась. Проверь интернет и попробуй ещё раз.")}</p>}
          </div>
        </article>
        <p className="kgm-note">{_t("Игра сохраняется на этом телефоне. Новые игры появятся здесь.")}</p>
        {me.owner && <Guests />}
      </>)}
      {on && url && <Playing url={url} onClose={() => setOn(false)} />}
    </div>
  );
}
