// The thin line of «Наставник» inside a service (30.12.2026, экран 4 макета): what is there today and what comes next. Nothing when it
// does not lead this service today. A tap opens the Mentor; on a page of a service outside the app it goes there by the address.
import type { AppState } from '../types';
import { _tj, _t } from '../i18n';
import { stripOf } from '../mentor';

export function openMentor() { if (window.dispatchEvent(new CustomEvent('lm-mentor-open', { cancelable: true }))) location.href = '/app/?go=mentor'; }
export function MentorStrip({ state, dir, today }: { state: AppState; dir: string; today: string }) {
  const x = stripOf(state.mentor, dir, today);
  if (!x) return null;
  return (
    <button type="button" className="mn-strip" onClick={openMentor}>
      <span className="mn-av" aria-hidden="true">ن</span>
      <span><b>{x.all ? _tj("Сделано: {0}", x.now) : _tj("Сегодня: {0}", x.now)}</b><small>{x.next || _t("Наставник ведёт твой план")}</small></span>
      <i aria-hidden="true">›</i>
    </button>
  );
}
