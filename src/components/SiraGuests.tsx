import { useEffect, useState } from 'react';
import { siraDrop, siraFind, siraInvite, siraList, siraPeople, siraRemove, type SiraGuest, type SiraHit, type SiraPerson } from '../sira';
import { Ava } from './Nick';

const LINK = 'https://living-muslim.app/sira';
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
        setMsg(a.sent ? `Готово: приглашение для ${who} уже в личных сообщениях.` : `${who} в списке, но сообщение не ушло: настройки человека не разрешают писать в личные. Отправь ссылку сам: ${LINK}`);
        setQ(''); setHits(null); await load();
      } else setMsg(a.r === 'me' ? 'Сначала открой приложение Living Muslim с этой же почтой, чтобы появился твой профиль.' : 'Не получилось добавить этого человека.');
    } catch { setMsg('Не получилось. Проверь интернет.'); }
    setBusy('');
  };
  const drop = async (p: SiraPerson) => {
    if (ask !== p.uid) { setAsk(p.uid); return; }
    setAsk('');
    try { await siraDrop(p.uid); setMsg(`${p.nick ? `@${p.nick}` : p.name} больше не в списке.`); await load(); } catch { setMsg('Не получилось. Проверь интернет.'); }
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
            <button type="button" className="sira-link" onClick={() => void drop(p)}>{ask === p.uid ? 'Точно убрать?' : 'Убрать из списка'}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** «Пригласить лично»: only for the owner. The section itself is open to everybody (29.12.2026); the invited people are seen in «Вместе»
 *  and get the episodes that are not out yet. An email added before 27.12 stays in the list until the owner removes it. */
export function Guests() {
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
      <h2>Пригласить лично</h2>
      <p className="sira-sub">Этот блок видишь только ты. «Сира» открыта всем, а кого пригласишь по нику, тот получит сообщение в личные, и ты увидишь его путь выше.</p>
      <ByNick />
      {old.length > 0 && (<>
        <h3>Добавлены раньше по почте</h3>
        <ul>
          {old.map((g) => (
            <li key={g.email}>
              <span><b>{g.name || g.email}</b><small>{g.name ? `${g.email} · ` : ''}{lastSeen(g.seen)}</small></span>
              <button type="button" className="sira-link" onClick={() => void remove(g.email)}>{ask === g.email ? 'Точно убрать?' : 'Убрать из списка'}</button>
            </li>
          ))}
        </ul>
      </>)}
    </section>
  );
}
