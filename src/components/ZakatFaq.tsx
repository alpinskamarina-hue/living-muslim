// /zakat page: worked example and questions under the calculator (approved reference-pages mockup, 06.12).
// The same text is in the server noscript + FAQPage (api/_svc.js T.zakat) so people and search see one answer.
import { LANG } from '../i18n';

const RU = {
  how: 'Как считается закят', ex: 'Пример', faq: 'Частые вопросы',
  exT: 'У тебя 6 000 € на счетах и 1 200 € в золоте, долг к оплате 500 €. Итого 6 700 €. Если это больше нисаба и лежит год, закят = 6 700 × 2,5% = 167,50 €.',
  steps: ['Сложи деньги, золото, серебро, товар и вложения.', 'Вычти долги, которые надо платить сейчас.', 'Сравни с нисабом (85 г золота или 595 г серебра).', 'Если больше нисаба и прошёл лунный год, отдай 2,5%.'],
  q: [['Что такое нисаб?', 'Минимум, с которого платят закят: стоимость 85 г золота или 595 г серебра. Ханафиты и многие современные советы считают по серебру, остальные чаще по золоту.'],
    ['Сколько платить закята?', '2,5% (одна сороковая) от денег, золота, серебра, товара и вложений, если сумма была не меньше нисаба целый лунный год (354 дня).'],
    ['С чего не платят закят?', 'С жилья, машины для себя, одежды, мебели и вещей для работы. Долги к оплате сейчас вычитают.'],
    ['Кому отдать закят?', 'Восьми категориям из Корана (9:60): бедным, нуждающимся, сборщикам закята, тем, чьи сердца привлекают, на освобождение невольников, должникам, на пути Аллаха и путникам.'],
    ['Когда платить закят?', 'Когда прошёл лунный год с того дня, как имущество достигло нисаба. Многие платят в Рамадан, но срок считается от твоей даты.']],
};
const EN: typeof RU = {
  how: 'How zakat is calculated', ex: 'Example', faq: 'Questions',
  exT: 'You have €6,000 in the bank and €1,200 in gold, and a debt of €500 due now. That is €6,700. If it is above the nisab and was held for a year, zakat = 6,700 × 2.5% = €167.50.',
  steps: ['Add up money, gold, silver, trade goods and investments.', 'Subtract debts that are due now.', 'Compare with the nisab (85 g of gold or 595 g of silver).', 'If it is above the nisab and a lunar year has passed, give 2.5%.'],
  q: [['What is the nisab?', 'The minimum from which zakat is paid: the value of 85 g of gold or 595 g of silver. Hanafis and many modern councils use silver, most others gold.'],
    ['How much zakat do I pay?', '2.5% (one fortieth) of money, gold, silver, trade goods and investments, if the total stayed at or above the nisab for a whole lunar year (354 days).'],
    ['What is zakat not paid on?', 'Your home, a car for personal use, clothes, furniture and tools for work. Debts due now are subtracted.'],
    ['Who receives zakat?', 'The eight groups in the Quran (9:60): the poor, the needy, zakat collectors, those whose hearts are being won, freeing slaves, debtors, in the way of Allah and travellers.'],
    ['When do I pay zakat?', 'When a lunar year has passed since your wealth reached the nisab. Many pay in Ramadan, but the date is counted from yours.']],
};

export function ZakatFaq() {
  const t = LANG === 'en' ? EN : RU;
  return (
    <div className="zk-faq">
      <h2>{t.how}</h2>
      <div className="h-card ct-faq">
        <ol className="zk-steps">{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <div><b>{t.ex}</b><p>{t.exT}</p></div>
      </div>
      <h2>{t.faq}</h2>
      <div className="h-card ct-faq">{t.q.map(([q, a]) => <div key={q}><b>{q}</b><p>{a}</p></div>)}</div>
    </div>
  );
}
