// «Работа по миру» as a row: in «Чаты» for who joined, in «Найти круг» for everyone, on top of the filter «Работа» of the feed.
import { LANG, _t } from '../i18n';
import { openJobsCircle, useInJobs, useJobsPosts } from '../jobsCircle';
import { SvcIcon } from './SvcIcon';

const time = (at: string) => { const t = new Date(at), l = LANG === 'en' ? 'en-GB' : 'ru-RU'; return t.toDateString() === new Date().toDateString() ? t.toLocaleTimeString(l, { hour: '2-digit', minute: '2-digit' }) : t.toLocaleDateString(l, { day: 'numeric', month: 'short' }); };
/** mine: only for who joined. */
export function JobsCircleRow({ card, mine }: { card?: boolean; mine?: boolean }) {
  const joined = useInJobs(), on = !mine || joined, { d, fresh } = useJobsPosts(on);
  if (!on || !d?.posts.length) return null;
  const p = d.posts[0], t = (LANG === 'en' && p.card?.t_en) || p.card?.t || '', n = joined ? fresh : 0;
  return (
    <button type="button" className={`wa-row oc-pinrow lm-main${card ? ' lm-newscard' : ''}`} onClick={() => openJobsCircle()}>
      <span className="wa-av jc-av"><SvcIcon k="jobs" size={44} /></span>
      <span className="wa-rt">
        <span className="wa-l1"><b>{_t("Работа по миру")}</b><time className={n ? 'new' : ''}>{time(p.at)}</time></span>
        <span className="wa-l2"><span>{t}</span>{n > 0 && <em>{n}</em>}</span>
      </span>
    </button>
  );
}
