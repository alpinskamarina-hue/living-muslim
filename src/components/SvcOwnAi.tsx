// On a service's own page, a person signed in to Living Muslim talks to their own assistant (05.12.2026, Nasim:
// «если человек уже зарегистрирован, помощник везде должен быть одинаковый»): the same Марьям or Юсуф as in the app,
// the same chat, memory, data and actions, plus the guide of this service. A visitor not signed in gets the general
// assistant of the public pages (public/guest-ai.js), which goes away the moment they sign in here.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useAppState } from '../store';
import { dayKey } from '../dates';
import { prayerTimes } from '../prayer';
import { here } from '../safar';
import type { AppState } from '../types';
import type { DayTimes } from '../prayer';
import { buildContext } from '../aiContext';
import { setCurrentSec } from '../aiNudge';

const Assistant = lazy(() => import('./Assistant').then((m) => ({ default: m.Assistant })));
const AssistantFab = lazy(() => import('./Assistant').then((m) => ({ default: m.AssistantFab })));

/** Takes the general assistant of the public pages off the page. */
function guestOff() {
  try {
    (window as unknown as { __lmOwnAi?: boolean }).__lmOwnAi = true;
    document.querySelectorAll('.lmg-fab, .lmg-nudge, .lmg-shade, .lmg-sheet, script[data-lm-ai]').forEach((e) => e.remove());
  } catch { /* */ }
}

export function SvcOwnAi({ sec, state, update, today, times }: {
  sec: string; state: AppState; update: (fn: (s: AppState) => AppState) => void; today: string; times: DayTimes;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    guestOff();
    // The assistant knows which service this is (aiNudge currentSec → its guide and advice).
    setCurrentSec(sec);
  }, [sec]);
  return (
    <Suspense fallback={null}>
      {!open && <AssistantFab s={state.settings} onOpen={(x) => { setQ(x ?? ''); setOpen(true); }} />}
      {open && (
        <Assistant
          state={state}
          question={q}
          onClose={() => { setOpen(false); setQ(''); }}
          onSignIn={() => setOpen(false)}
          context={(st) => buildContext(st, today, new Date(), times)}
          apply={(st) => update(() => st)}
          // Other screens of the app live in the app itself.
          onGo={() => { location.href = '/app/'; }}
        />
      )}
    </Suspense>
  );
}

/** For a page that keeps no app state of its own (the halal scanner): the same, with the app's state read here. */
export function SvcOwnAiAlone({ sec }: { sec: string }) {
  const [state, update] = useAppState();
  const today = dayKey(new Date());
  const times = useMemo(() => prayerTimes({ ...here(state, today), offsets: state.settings.offsets }, new Date()), [today]); // eslint-disable-line react-hooks/exhaustive-deps
  return <SvcOwnAi sec={sec} state={state} update={update} today={today} times={times} />;
}
