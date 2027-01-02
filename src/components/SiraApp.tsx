import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { authMe, signOut } from '../auth';
import { cloudMe } from '../cloud';
import { EPISODES, OPEN_KEYS, siraMe, type SiraMe } from '../sira';
import { SiraHome } from './SiraHome';
import { _t, isEn } from '../i18n';

const EmailSheet = lazy(() => import('./EmailSheet').then((m) => ({ default: m.EmailSheet })));

// «Сира» (/sira): open to everybody at once, without signing in (29.12.2026). The app itself is SiraHome.tsx. Whoever has a profile is
// also asked about on the server: the owner gets the list of people, the invited ones see each other's path.
const keepBack = () => { try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: isEn ? '/en/sira' : '/sira', at: Date.now() })); } catch { /* */ } };
const dropBack = () => { try { localStorage.removeItem('lm.halalBack'); } catch { /* */ } };

const known = () => Boolean(authMe() || cloudMe());
const GUEST: SiraMe = { ok: true, keys: OPEN_KEYS };
/** Everything on the list is open: nobody waits for the server. */
const ALL = EPISODES.every((e) => e.n in OPEN_KEYS);

export function SiraApp() {
  // A reload in the middle of an episode opens the list: forget the old mark of the history.
  useState(() => { if (history.state?.sira) history.replaceState(null, ''); });
  const [me, setMe] = useState<SiraMe>(() => ({ ...GUEST, wait: !ALL && known() }));
  const [ask, setAsk] = useState(false);

  const check = useCallback(async () => {
    if (!known()) { setMe(GUEST); return; }
    if (!ALL) setMe((m) => ({ ...m, wait: true }));
    try { setMe(await siraMe()); } catch { setMe((m) => ({ ...m, wait: false })); }
  }, []);
  useEffect(() => { void check(); }, [check]);

  const leave = async () => { await signOut(); void check(); };

  return (<>
    <SiraHome me={me} onCheck={() => void check()} onLeave={() => void leave()} onEnter={() => { keepBack(); setAsk(true); }} />
    {ask && <Suspense fallback={null}><EmailSheet why="svc" name={authMe()?.name || ''} head={_t("Вход в «Сиру»")} text={_t("Введи почту, с которой ты в Living Muslim. Пароль не нужен: пришлём код.")}
      onClose={(r) => { setAsk(false); dropBack(); if (r?.signedIn) void check(); }} /></Suspense>}
  </>);
}
