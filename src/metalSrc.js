// Whose prices stand behind the nisab. The link has to stand beside the number (the pages, api/_mcp.js, api/_svc.js).
// Russian: all from the Bank of Russia. English (31.12.2026, Ильгиз: a Russian source would look strange there): the metals from
// gold-api.com (its terms permit commercial use), the euro, pound and lira from the European Central Bank (free reuse, source
// quoted), dirham and riyal by their official peg to the dollar. The ECB has no rouble, tenge and sum: those stay with the Bank of Russia.
export const CBR_URL = 'https://www.cbr.ru/hd_base/metall/metall_base_new/';
const ECB = ['European Central Bank', 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'];
/** @type {(en: boolean, cur?: string) => { what: string, name: string, url: string }[]} */
export function metalSources(en, cur = 'EUR') {
  if (!en) return [{ what: 'Цены металлов и курсы валют', name: 'Банк России', url: CBR_URL }];
  const fx = ['EUR', 'GBP', 'TRY'].includes(cur) ? ECB : ['RUB', 'KZT', 'UZS'].includes(cur) ? ['Bank of Russia', 'https://www.cbr.ru/eng/currency_base/daily/'] : null;
  return [{ what: 'Gold and silver', name: 'gold-api.com', url: 'https://gold-api.com' }, ...(fx ? [{ what: 'Exchange rate', name: fx[0], url: fx[1] }] : [])];
}
