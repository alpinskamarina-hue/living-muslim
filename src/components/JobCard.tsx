// One ad in short: its name, place and pay in the person's language and what fits (JobsPage.tsx, JobChat.tsx).
import { LANG, _t, _tj } from '../i18n';
import { CAT, LANGS, SRC, fitOf, landName, type Job, type P2 } from '../jobsRules';
import { asksLang, here, type Answers } from '../jobs';

export const L = (x: P2) => x[LANG === 'en' ? 1 : 0];
const CUR: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', SEK: 'kr', NOK: 'kr', PLN: 'zł', CZK: 'Kč', RUB: '₽' };
export const fmt = (n: number) => n.toLocaleString(LANG === 'en' ? 'en-US' : 'ru-RU').replace(/\u00a0/g, ' ');
export function pay(j: Job): string {
  if (!j.sal) return j.salt || '';
  const { a, b, cur, per } = j.sal, c = CUR[cur] ?? cur, x = a && b && a !== b ? `${fmt(a)}–${fmt(b)}` : a && !b && !isLocal(j) ? fmt(a) : a ? (b ? fmt(a) : _tj("от {0}", fmt(a))) : _tj("до {0}", fmt(b));
  return `${x} ${c}${per ? ` ${{ hour: _t("в час"), day: _t("в день"), month: _t("в месяц"), year: _t("в год") }[per]}` : ''}`;
}
export const isLocal = (j: { s: string }) => SRC[j.s].where !== 'remote';
export const placeOf = (j: Job) => {
  const l = j.g.split(', ');
  return [isLocal(j) ? [j.g, SRC[j.s].where !== 'own' && L(landName(SRC[j.s].where))].filter(Boolean).join(', ') : _t("Удалённо"), !isLocal(j) && (!j.g || /worldwide|anywhere/i.test(j.g) ? _t("любая страна") : l.length > 3 ? _tj("{0} стран", l.length) : j.g),
    j.ty === 'contract' ? _t("заказ или контракт") : j.ty === 'part' ? _t("неполный день") : ''].filter(Boolean).join(' · ');
};
/** A Swedish or Norwegian ad is named by its profession in the person's language, the original stands under it. */
export const nameOf = (j: Job, want?: string[]): [string, string] => { const c = CAT[want?.find((x) => j.cat.includes(x)) ?? j.cat[0]]; return j.l !== 'en' && c ? [L(c.n), j.t] : [j.t, '']; };
export const langName = (k: string) => { const l = LANGS.find((x) => x[0] === k); return l ? (LANG === 'en' ? l[2] : l[1]) : k; };

/** short: only what fits and who is taken (the chat). */
export function JobTags({ j, a, have, sister, short, mail, way }: { j: Job; a: Answers | null; have: string[]; sister?: boolean; short?: boolean; /** «Отклик здесь»: the letter goes from us */ mail?: boolean; /** and the others say «Отклик на сайте» */ way?: boolean }) {
  const fit = a ? fitOf(j, a, have) : [];
  return (
    <span className="jb-tags">
      {way && !here(j) && <i className="jb-gd wk">{_t("Отклик на сайте")}</i>}
      {(way || mail) && here(j) && <i className="jb-gd">{_t("Отклик здесь")}</i>}
      {fit.length > 0 && <i className="jb-gd">{_tj("Подходит: {0} из {1}", fit.filter((x) => x.k === 'yes').length, fit.length)}</i>}
      {j.f.abroad && <i className="jb-gd">{_t("Берут не из ЕС")}</i>}
      {j.f.house && <i className="jb-gd">{_t("Есть жильё")}</i>}
      {asksLang(j, a) && <i className="jb-gd wk">{_tj("Нужен язык: {0}", langName(asksLang(j, a)).toLowerCase())}</i>}
      {j.f.pray && <i className="jb-gd">{_t("Есть где помолиться")}</i>}
      {j.f.hijab && sister && <i className="jb-gd">{_t("Можно в хиджабе")}</i>}
      {!short && j.f.flex && <i className="jb-gd">{_t("Гибкий график")}</i>}
      {!short && j.d.length > 0 && <i className="jb-gd wk">{_t("Есть вопрос")}</i>}
      {!short && a?.pray && !j.f.pray && !j.f.flex && <i className="jb-gd wk">{_t("О намазе не сказано")}</i>}
    </span>
  );
}
