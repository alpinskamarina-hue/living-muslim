// «Биржи на русском» in «Фриланс» (02.01.2027, Ильгиз: recommend, do not ask for permission): the exchanges do not let others show their
// orders, so we copy nothing. An honest line about each and a link; an order found there is pasted here, checked and answered with help.
// The terms were read on 02.01.2027; prices change, so no exact sum stands here.
import { _t } from '../i18n';
import { track } from '../usage';

const EX: () => [string, string, string, string, 0 | 1][] = () => [
  ['fl', 'FL.ru', 'https://www.fl.ru/projects/', _t("Сайты, дизайн, тексты, видео. Заказы с пометкой «для всех» бесплатно, на остальные отклик платный."), 1],
  ['freelancekz', 'Freelance.kz', 'https://freelance.kz/ru/jobs/all?page=1', _t("Казахстан. Бесплатно, но заказов немного."), 1],
  ['quickwork', 'Quick Work', 'https://quickwork.kz/ru/frilance/', _t("Казахстан, нужен ИИН. Договор, выплата и налоги через их приложение."), 1],
  ['kwork', 'Kwork', 'https://kwork.ru/projects', _t("Мелкие заказы, есть бесплатные отклики каждый месяц, с оплаты берут комиссию. Берут исполнителями только граждан России с самозанятостью или ИП."), 1],
  ['freelanceru', 'Freelance.ru', 'https://freelance.ru/task', _t("Заказов много, но любой отклик платный. Сначала попробуй бесплатные."), 0],
];
/** «Работа» in the chat, for who lives in Kazakhstan and takes remote work or orders (02.01.2027, Ильгиз): a link under the newest morning, not their orders. */
export const kzFree = (a: { cc: string; how: string[]; langs: string[] } | null | undefined) => Boolean(a && a.cc === 'kz' && a.langs.includes('ru') && a.how.some((h) => h !== 'near'));
export const KzLine = () => <a className="jb-mini jc-kz" href="https://freelance.kz/ru/jobs/all?page=1" target="_blank" rel="noopener" onClick={() => track('jobs', 'ex-freelancekz-chat')}>{_t("Посмотри новые заказы на Freelance.kz ↗")}</a>;
export function Exchanges({ paste }: { paste: () => void }) {
  return (
    <>
      <div className="tb-lbl">{_t("Биржи на русском")}</div>
      <p className="jb-under jb-exu">{_t("Заказы смотри у них, а с откликом поможем здесь.")}</p>
      <div className="tb-card jb-rows">{EX().map(([k, n, u, t, ok]) => <div key={k} className="jb-row"><div><b>{n}</b>{!ok && <i className="jb-gd wk">{_t("Отклик платный")}</i>}<small>{t}</small></div><a className="jb-mini" href={u} target="_blank" rel="noopener" aria-label={`${_t("Открыть ↗")} ${n}`} onClick={() => track('jobs', `ex-${k}`)}>{_t("Открыть ↗")}</a></div>)}</div>
      <div className="jb-ver"><b>{_t("Нашёл там заказ?")}</b><p>{_t("Вставь его текст. Проверим на харам и обман и поможем написать отклик.")}</p><button type="button" className="jb-green" onClick={paste}>{_t("Вставить заказ")}</button></div>
    </>
  );
}
