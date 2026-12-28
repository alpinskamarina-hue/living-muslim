import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { authMe, signOut } from '../auth';
import { cloudMe } from '../cloud';
import { siraMe, type SiraMe } from '../sira';
import { siraMine } from '../siraTile';
import { SiraHome } from './SiraHome';

const EmailSheet = lazy(() => import('./EmailSheet').then((m) => ({ default: m.EmailSheet })));

// «Сира» (/sira): the door. Behind it the app itself, SiraHome.tsx (his mockup /mnt/project-files/sira/mockup.png).
const keepBack = () => { try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: '/sira', at: Date.now() })); } catch { /* */ } };
const dropBack = () => { try { localStorage.removeItem('lm.halalBack'); } catch { /* */ } };

type State = 'load' | 'out' | 'closed' | 'net' | SiraMe;
/** Let in before: the map is shown at once, the keys come with the answer of the server (`wait`). */
const GUESS: SiraMe = { ok: true, wait: true };

export function SiraApp() {
  // A reload in the middle of an episode opens the list: forget the old mark of the history.
  useState(() => { if (history.state?.sira) history.replaceState(null, ''); });
  const [st, setSt] = useState<State>(() => (!authMe() && !cloudMe() ? 'out' : siraMine() ? GUESS : 'load'));
  const [ask, setAsk] = useState(false);

  const check = useCallback(async () => {
    if (!authMe() && !cloudMe()) { setSt('out'); return; }
    setSt(siraMine() ? GUESS : 'load');
    try { const m = await siraMe(); setSt(m.ok ? m : authMe() ? 'closed' : 'out'); }
    catch (e) { setSt((e as Error).message === 'signin' ? 'out' : siraMine() ? { ok: true } : 'net'); }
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
      {ask && <Suspense fallback={null}><EmailSheet why="svc" name={authMe()?.name || ''} head="Вход в «Сиру»" text="Введи почту, с которой ты в Living Muslim. Пароль не нужен: пришлём код."
          onClose={(r) => { setAsk(false); dropBack(); if (r?.signedIn) void check(); }} /></Suspense>}
    </>);
  }

  return <SiraHome me={st} onCheck={() => void check()} onLeave={() => void leave()} />;
}
