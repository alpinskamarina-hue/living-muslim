// «О сервисе» under a service page (07.12.2026): what it is, how it works and questions, for people and for search.
// The same words go into the server noscript + FAQPage (api/_svc.js aboutText), from src/svcAbout.js.
import { LANG } from '../i18n';
import { ABOUT, aboutKey } from '../svcAbout';

export function SvcAbout({ s, k }: { s: string; k?: string }) {
  const key = aboutKey(s, k);
  if (!key) return null;
  const t = ABOUT[key][LANG === 'en' ? 'en' : 'ru'];
  const faq = LANG === 'en' ? 'Questions' : 'Частые вопросы';
  return (
    <section className="zk-faq sa-about">
      <h2>{t.h}</h2>
      <div className="h-card ct-faq">
        {t.p.map((x) => <p key={x}>{x}</p>)}
        <div><b>{t.how}</b><ol className="zk-steps">{t.steps.map((x) => <li key={x}>{x}</li>)}</ol></div>
      </div>
      <h2>{faq}</h2>
      <div className="h-card ct-faq">{t.q.map(([q, a]) => <div key={q}><h3>{q}</h3><p>{a}</p></div>)}</div>
    </section>
  );
}
