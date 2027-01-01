// «Работа по миру» as a row: in «Чаты» for who joined, in «Найти круг» for everyone, on top of the filter «Работа» of the feed.
import { LANG, _t } from '../i18n';
import { openJobsCircle, useInJobs, useJobsGroup, useJobsPosts } from '../jobsCircle';
import { SvcIcon } from './SvcIcon';

const time = (at: string) => { const t = new Date(at), l = LANG === 'en' ? 'en-GB' : 'ru-RU'; return t.toDateString() === new Date().toDateString() ? t.toLocaleTimeString(l, { hour: '2-digit', minute: '2-digit' }) : t.toLocaleDateString(l, { day: 'numeric', month: 'short' }); };
/** mine: only for who joined. */
export function JobsCircleRow({ card, mine }: { card?: boolean; mine?: boolean }) {
  const joined = useInJobs(), on = !mine || joined, { d, fresh } = useJobsPosts(on), g = useJobsGroup(on);
  if (!on || !d?.posts.length) return null;
  // what came last: a digest or, for who joined, a message of the chat; «Без звука» leaves the chat out of the number
  const p = d.posts[0], l = joined && g?.last && Date.parse(g.last.at) > Date.parse(p.at) ? g.last : null, n = joined ? fresh + (g && !g.mute ? g.new : 0) : 0;
  const t = l ? `${l.mine ? _t("Ты") : l.by || _t("Участник")}: ${l.body}` : (LANG === 'en' && p.card?.t_en) || p.card?.t || '';
  return (
    <button type="button" className={`wa-row oc-pinrow lm-main${card ? ' lm-newscard' : ''}`} onClick={() => openJobsCircle(l && g?.new ? -1 : 0)}>
      <span className="wa-av jc-av"><SvcIcon k="jobs" size={44} /></span>
      <span className="wa-rt">
        <span className="wa-l1"><b>{_t("Работа по миру")}</b><time className={n ? 'new' : ''}>{time(l?.at ?? p.at)}</time></span>
        <span className="wa-l2"><span>{t}</span>{n > 0 && <em>{n > 99 ? '99+' : n}</em>}</span>
      </span>
    </button>
  );
}
