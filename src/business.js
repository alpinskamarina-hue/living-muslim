// «Исламский бизнес» (mockup /mnt/project-files/islamic-business/, 30.12.2026): «what to do if…» for a person who trades.
// One situation is one screen: what is said, what is allowed, what is not, what to do, whom to ask. Pairs are [RU, EN].
// Not fatwas: every rule has its source, and where scholars differ both opinions stand side by side.
// Hadiths were checked in fawazahmed0/hadith-api, ayahs in Kuliev's translation, resolutions on iifa-aifi.org, AAOIFI 21 in its own PDF.
// Read by the app (components/BusinessPage.tsx), the server (api/_svc.js) and the assistants (api/_svcguide.js).
export const BIZ_PATH = '/business';

export const GRADES = {
  quran: ['Коран', 'Quran'], ok: ['Достоверный', 'Authentic'], good: ['Хороший', 'Good'],
  mixed: ['Оценки расходятся', 'Graded differently'], weak: ['Слабый', 'Weak'], not: ['Не хадис', 'Not a hadith'],
};

/** What is said: the ayah or the hadith, its place, its grade. */
export const SAID = {
  riba: { t: ['«Аллах дозволил торговлю и запретил лихоимство»', '“Allah has permitted trade and forbidden usury”'], src: ['Коран, 2:275', 'Quran 2:275'], g: 'quran' },
  rest: { t: ['«Бойтесь Аллаха и не берите оставшуюся часть лихвы, если только вы являетесь верующими»', '“Fear Allah and give up what remains of usury, if you are believers”'], src: ['Коран, 2:278', 'Quran 2:278'], g: 'quran' },
  capital: { t: ['«Вам останется ваш первоначальный капитал. Вы не поступите несправедливо, и с вами не поступят несправедливо»', '“You may have your principal: you do no wrong, and no wrong is done to you”'], src: ['Коран, 2:279', 'Quran 2:279'], g: 'quran' },
  delay: { t: ['«Если должник находится в трудном положении, то дайте ему отсрочку, пока его положение не улучшится»', '“If the debtor is in hardship, give him time until it is easy for him”'], src: ['Коран, 2:280', 'Quran 2:280'], g: 'quran' },
  write: { t: ['«Если вы заключаете договор о долге на определенный срок, то записывайте его»', '“When you contract a debt for a set term, write it down”'], src: ['Коран, 2:282', 'Quran 2:282'], g: 'quran' },
  consent: { t: ['«Не пожирайте своего имущества между собой незаконно, а только путем торговли по обоюдному вашему согласию»', '“Do not consume one another’s wealth unjustly, but only through trade by mutual consent”'], src: ['Коран, 4:29', 'Quran 4:29'], g: 'quran' },
  oblig: { t: ['«О те, которые уверовали! Будьте верны обязательствам»', '“O you who believe, fulfil your contracts”'], src: ['Коран, 5:1', 'Quran 5:1'], g: 'quran' },
  partners: { t: ['«Многие партнеры поступают несправедливо по отношению друг к другу, кроме тех, которые уверовали и совершают праведные деяния»', '“Many partners wrong one another, except those who believe and do righteous deeds”'], src: ['Коран, 38:24', 'Quran 38:24'], g: 'quran' },
  recon: { t: ['«Верующие — братья. Посему примиряйте братьев и бойтесь Аллаха»', '“The believers are brothers, so make peace between your brothers and fear Allah”'], src: ['Коран, 49:10', 'Quran 49:10'], g: 'quran' },
  hire: { t: ['«Лучшим из тех, кого ты наймешь, будет тот, кто силен и заслуживает доверия»', '“The best one you can hire is the strong and the trustworthy”'], src: ['Коран, 28:26', 'Quran 28:26'], g: 'quran' },
  juma: { t: ['«Когда призывают на намаз в пятничный день, то устремляйтесь к поминанию Аллаха и оставьте торговлю»', '“When the call is made for the Friday prayer, hasten to the remembrance of Allah and leave trade”'], src: ['Коран, 62:9', 'Quran 62:9'], g: 'quran' },
  men: { t: ['«Мужи, которых ни торговля, ни купля-продажа не отвлекают от поминания Аллаха, совершения намаза и выплаты закята»', '“Men whom neither trade nor sale distracts from remembering Allah, praying and giving zakat”'], src: ['Коран, 24:37', 'Quran 24:37'], g: 'quran' },
  judges: { t: ['«Не пожирайте незаконно между собой своего имущества и не подкупайте судей»', '“Do not consume one another’s wealth unjustly, nor use it to bribe those in authority”'], src: ['Коран, 2:188', 'Quran 2:188'], g: 'quran' },
  spend: { t: ['«О те, которые уверовали! Делайте пожертвования из приобретенных вами благ»', '“O you who believe, give of the good things you have earned”'], src: ['Коран, 2:267', 'Quran 2:267'], g: 'quran' },
  gamble: { t: ['«Опьяняющие напитки, азартные игры… являются скверной из деяний дьявола. Сторонитесь же ее»', '“Intoxicants, gambling… are an abomination of the devil’s work, so keep away from it”'], src: ['Коран, 5:90', 'Quran 5:90'], g: 'quran' },
  curse: { t: ['Посланник Аллаха ﷺ проклял того, кто берёт рибу, того, кто её платит, того, кто её записывает, и двух свидетелей', 'The Messenger of Allah ﷺ cursed the one who takes riba, the one who pays it, the one who records it and its two witnesses'], src: ['Муслим 1598', 'Muslim 1598'], g: 'ok' },
  nothave: { t: ['«Не продавай того, чего у тебя нет»', '“Do not sell what you do not have”'], src: ['Абу Дауд 3503', 'Abu Dawud 3503'], g: 'ok' },
  salam: { t: ['«Если кто-либо торгует способом „салям“, то пусть делает это известной мерой, известным весом и до известного срока»', '“Whoever pays in advance, let it be for a known measure, a known weight and a known term”'], src: ['аль-Бухари 2240', 'al-Bukhari 2240'], g: 'ok' },
  gharar: { t: ['Посланник Аллаха ﷺ запретил сделку, в которой есть неизвестность', 'The Messenger of Allah ﷺ forbade a sale that carries uncertainty'], src: ['Муслим 1513', 'Muslim 1513'], g: 'ok' },
  cheat: { t: ['«Кто обманывает, тот не из нас»', '“Whoever deceives is not one of us”'], src: ['Муслим 102', 'Muslim 102'], g: 'ok' },
  truth: { t: ['«Если оба они были правдивы и разъясняли, сделка их будет благословенной»', '“If both speak the truth and make things clear, their deal is blessed”'], src: ['аль-Бухари 2079', 'al-Bukhari 2079'], g: 'ok' },
  defect: { t: ['Мусульманину не дозволено продать брату товар с недостатком, не указав на него', 'It is not permitted for a Muslim to sell his brother goods with a defect without pointing it out'], src: ['Ибн Маджа 2246', 'Ibn Majah 2246'], g: 'ok' },
  najash: { t: ['Пророк ﷺ запретил наджаш: набивать цену, не собираясь покупать', 'The Prophet ﷺ forbade najash: raising the price with no intention to buy'], src: ['аль-Бухари 2142', 'al-Bukhari 2142'], g: 'ok' },
  oath: { t: ['Клятва помогает продать товар, но лишает торговлю благодати', 'An oath helps to sell the goods but takes the blessing away'], src: ['аль-Бухари 2087', 'al-Bukhari 2087'], g: 'ok' },
  iqala: { t: ['Кто согласится отменить сделку с мусульманином, тому Аллах простит его промах в Судный день', 'Whoever agrees to cancel a deal with a Muslim, Allah will forgive his slip on the Day of Resurrection'], src: ['Абу Дауд 3460', 'Abu Dawud 3460'], g: 'mixed' },
  mercy: { t: ['«Да помилует Аллах человека, который проявляет великодушие, продавая, покупая и требуя возврата»', '“May Allah have mercy on a person who is easy-going when he sells, buys and asks for his due”'], src: ['аль-Бухари 2076', 'al-Bukhari 2076'], g: 'ok' },
  rich: { t: ['«Если тот, кому есть чем заплатить, тянет с долгом, это несправедливость»', '“Delay in paying a debt by one who is able to pay is injustice”'], src: ['аль-Бухари 2287', 'al-Bukhari 2287'], g: 'ok' },
  forgive: { t: ['Купец прощал тем, кому трудно было вернуть долг, и Аллах простил его', 'A merchant used to forgive debtors in hardship, and Allah forgave him'], src: ['аль-Бухари 2078', 'al-Bukhari 2078'], g: 'ok' },
  best: { t: ['Лучшие из вас те, кто лучше всех возвращает долг', 'The best of you are those who are best in repaying'], src: ['аль-Бухари 2305', 'al-Bukhari 2305'], g: 'ok' },
  terms: { t: ['«Мусульмане держатся своих условий»', '“Muslims keep to their conditions”'], src: ['Абу Дауд 3594', 'Abu Dawud 3594'], g: 'good' },
  peace: { t: ['«Примирение между мусульманами дозволено, кроме такого, что делает дозволенное запретным или запретное дозволенным»', '“Reconciliation is allowed among Muslims, except one that makes the lawful unlawful or the unlawful lawful”'], src: ['ат-Тирмизи 1352', 'at-Tirmidhi 1352'], g: 'ok' },
  sweat: { t: ['«Отдайте работнику его плату, пока не высох его пот»', '“Give the worker his wages before his sweat dries”'], src: ['Ибн Маджа 2443', 'Ibn Majah 2443'], g: 'ok' },
  unpaid: { t: ['Аллах сказал, что будет противником тому, кто нанял работника, получил от него всё сполна и не заплатил', 'Allah said He will be against the one who hired a worker, took the full work from him and did not pay'], src: ['аль-Бухари 2227', 'al-Bukhari 2227'], g: 'ok' },
  bribe: { t: ['Посланник Аллаха ﷺ проклял дающего взятку и берущего её', 'The Messenger of Allah ﷺ cursed the one who gives a bribe and the one who takes it'], src: ['ат-Тирмизи 1337', 'at-Tirmidhi 1337'], g: 'ok' },
  gift: { t: ['Сборщику закята, который оставил себе «подарок», Пророк ﷺ сказал: почему он не остался в доме отца и матери, чтобы посмотреть, подарят ли ему что-нибудь?', 'Of a zakat collector who kept a “gift” the Prophet ﷺ said: why did he not stay at his parents’ house to see whether he would be given anything?'], src: ['аль-Бухари 2597', 'al-Bukhari 2597'], g: 'ok' },
  doubt: { t: ['«Кто остерегается сомнительного, тот оберегает свою религию и честь»', '“Whoever keeps away from doubtful things protects his religion and his honour”'], src: ['Муслим 1599', 'Muslim 1599'], g: 'ok' },
};

/** Whose rules they are. `u`: the page where the text itself stands. */
export const SRC = {
  f1: { t: ['Международная академия фикха, решение 1 (1/2)', 'International Islamic Fiqh Academy, resolution 1 (1/2)'], u: 'https://iifa-aifi.org/en/32192.html' },
  f9: { t: ['Международная академия фикха, решение 9 (9/2)', 'International Islamic Fiqh Academy, resolution 9 (9/2)'], u: 'https://iifa-aifi.org/en/33031.html' },
  f10: { t: ['Международная академия фикха, решение 10 (10/2)', 'International Islamic Fiqh Academy, resolution 10 (10/2)'], u: 'https://iifa-aifi.org/en/32234.html' },
  f28: { t: ['Международная академия фикха, решение 28 (3/4)', 'International Islamic Fiqh Academy, resolution 28 (3/4)'], u: 'https://iifa-aifi.org/en/32294.html' },
  f30: { t: ['Международная академия фикха, решение 30 (5/4)', 'International Islamic Fiqh Academy, resolution 30 (5/4)'], u: 'https://iifa-aifi.org/en/32300.html' },
  f51: { t: ['Международная академия фикха, решение 51 (2/6)', 'International Islamic Fiqh Academy, resolution 51 (2/6)'], u: 'https://iifa-aifi.org/en/32398.html' },
  f63: { t: ['Международная академия фикха, решение 63 (1/7)', 'International Islamic Fiqh Academy, resolution 63 (1/7)'], u: 'https://iifa-aifi.org/en/32438.html' },
  f65: { t: ['Международная академия фикха, решение 65 (3/7)', 'International Islamic Fiqh Academy, resolution 65 (3/7)'], u: 'https://iifa-aifi.org/en/32445.html' },
  f72: { t: ['Международная академия фикха, решение 72 (3/8)', 'International Islamic Fiqh Academy, resolution 72 (3/8)'], u: 'https://iifa-aifi.org/en/32466.html' },
  f109: { t: ['Международная академия фикха, решение 109 (3/12)', 'International Islamic Fiqh Academy, resolution 109 (3/12)'], u: 'https://iifa-aifi.org/en/32587.html' },
  f110: { t: ['Международная академия фикха, решение 110 (4/12)', 'International Islamic Fiqh Academy, resolution 110 (4/12)'], u: 'https://iifa-aifi.org/en/32590.html' },
  f237: { t: ['Международная академия фикха, решение 237 (8/24)', 'International Islamic Fiqh Academy, resolution 237 (8/24)'], u: 'https://iifa-aifi.org/en/5980.html' },
  a12: { t: ['ААОИФИ, шариатский стандарт 12', 'AAOIFI, Shari’ah Standard 12'] },
  a13: { t: ['ААОИФИ, шариатский стандарт 13', 'AAOIFI, Shari’ah Standard 13'] },
  a21: { t: ['ААОИФИ, шариатский стандарт 21', 'AAOIFI, Shari’ah Standard 21'] },
  ecfr: { t: ['Европейский совет по фетвам и исследованиям, решение 6/7', 'European Council for Fatwa and Research, resolution 6/7'] },
  brok: { t: ['Обзор мнений о комиссии: IslamQA.org, ханафитский фикх', 'Review of the opinions on commission: IslamQA.org, Hanafi fiqh'], u: 'https://islamqa.org/hanafi/daruliftaa/7919/fiqh-of-charging-commissions' },
  both: { t: ['О плате посреднику с двух сторон: IslamQA.info 183100', 'On a broker paid by both sides: IslamQA.info 183100'], u: 'https://islamqa.info/en/answers/183100' },
  right: { t: ['О том, кого вынуждают платить за своё право: IslamQA.info 72268', 'On one who is forced to pay for his own right: IslamQA.info 72268'], u: 'https://islamqa.info/en/answers/72268' },
  fri: { t: ['О торговле во время джума-намаза: IslamQA.info 360665', 'On trade at the time of Jumu’ah: IslamQA.info 360665'], u: 'https://islamqa.info/en/answers/360665' },
};

export const GROUPS = [['money', 'Деньги', 'Money'], ['sell', 'Продажи', 'Sales'], ['people', 'Люди', 'People'], ['own', 'Вложения и имущество', 'Investments and property']];

/** s slug · g group · ic icon · t title · w words people search with · say · yes / no · src · dis opinions · do [icon, bold, text] · ask what to ask a scholar or lawyer · go tools */
export const CARDS = [
  { s: 'kredit', g: 'money', ic: 'cash', t: ['Беру кредит на бизнес', 'Taking a business loan'], w: 'кредит займ банк процент риба ипотека взять деньги нужны деньги loan bank interest riba finance',
    say: ['riba', 'rest', 'curse'],
    yes: [['Взять в долг и вернуть ровно столько, сколько взял', 'Borrow and repay exactly what you took'], ['Привлечь человека, который делит с тобой и прибыль, и убыток', 'Bring in someone who shares both profit and loss with you'], ['Купить нужное в рассрочку, когда продавец сам владеет товаром и цена названа сразу', 'Buy what you need in instalments when the seller owns the goods and the price is fixed at once']],
    no: [['Любая прибавка к долгу по условию: процент с первого дня или за отсрочку', 'Any agreed increase on a loan: interest from the first day or for more time'], ['Договор «без процента», где за просрочку растёт сумма', 'An “interest-free” contract where the sum grows if you are late']],
    src: ['f10', 'f51'],
    do: [['pen', ['Посчитай, сколько нужно', 'Count what you need'], ['Часто хватает меньшей суммы или аренды вместо покупки', 'Often a smaller sum, or renting instead of buying, is enough']], ['people', ['Поищи партнёра или инвестора', 'Look for a partner or an investor'], ['Доля в прибыли вместо процента', 'A share of the profit instead of interest']], ['book', ['Узнай об исламском финансировании в своей стране', 'Find Islamic finance in your country'], ['Спроси, кто проверяет договор на соответствие шариату', 'Ask who reviews the contract for Shari’ah compliance']]],
    ask: ['Другого выхода я не вижу. Что мне делать в моём положении?', 'I see no other way. What should I do in my situation?'], go: ['investor'] },
  { s: 'investor', g: 'money', ic: 'people', t: ['Ищу инвестора', 'Looking for an investor'], w: 'инвестор вложения мудараба доля прибыль деньги стартап нужны деньги investor mudaraba equity startup funding',
    say: ['oblig', 'partners'],
    yes: [['Инвестор даёт деньги, ты работаешь, прибыль делите в долях: например, 60 на 40', 'The investor gives money, you work, and you split the profit in shares, for example 60 to 40'], ['Долю прибыли назначаете какую угодно, если оба согласны', 'The share of profit can be any, as long as both agree'], ['Записать, на что можно тратить деньги и когда ты отчитываешься', 'Write down what the money may be spent on and when you report']],
    no: [['Обещать инвестору твёрдую сумму или процент от вложенного', 'Promising the investor a fixed sum or a percentage of the money invested'], ['Гарантировать возврат всех денег, если дело не пойдёт', 'Guaranteeing the money back if the business fails']],
    src: ['f30', 'a13'],
    note: ['Кто несёт убыток?', 'Who bears the loss?', 'При таком договоре денежный убыток несёт инвестор, а ты теряешь свой труд. Но если убыток случился по твоей вине или ты нарушил условия, отвечаешь ты.', 'In this contract the investor bears the money loss and you lose your work. But if the loss came from your fault or you broke the terms, you are responsible.'],
    do: [['pen', ['Запиши доли прибыли', 'Write the profit shares'], ['В процентах от прибыли, а не в евро', 'As a percentage of profit, not as a sum']], ['date', ['Договорись об отчётах', 'Agree on reports'], ['Раз в месяц: доход, расход, остаток', 'Once a month: income, costs, balance']], ['shield', ['Раздели счета', 'Keep accounts apart'], ['Деньги дела отдельно от своих', 'The business money apart from your own']]],
    ask: ['Инвестор просит гарантию. Какую можно дать?', 'The investor asks for a guarantee. Which one may I give?'], go: ['doc:investor'] },
  { s: 'rassrochka', g: 'money', ic: 'date', t: ['Продаю в рассрочку', 'Selling in instalments'], w: 'рассрочка отсрочка платёж пеня штраф просрочка частями instalments installment deferred penalty',
    say: ['riba', 'write'],
    yes: [['Цена в рассрочку выше, чем при оплате сразу, если до сделки выбрали одну цену и срок', 'A higher price for instalments than for cash, if one price and term are chosen before the deal'], ['Взять товар в залог, пока не выплатят', 'Taking the goods as a pledge until it is paid'], ['Договориться, что при неуплате остаток платится сразу', 'Agreeing that on non-payment the rest falls due at once']],
    no: [['Пеня за просрочку: это риба, даже если она записана в договоре', 'A penalty for late payment: it is riba even if the contract says so'], ['Писать процент отдельной строкой сверх цены', 'Writing interest as a separate line on top of the price']],
    src: ['f51'],
    do: [['pen', ['Запиши цену и даты', 'Write the price and dates'], ['Одна сумма, понятные дни оплаты', 'One sum, clear payment days']], ['shield', ['Попроси залог или поручителя', 'Ask for a pledge or a guarantor'], ['Это защита вместо пени', 'This protects you instead of a penalty']], ['heart', ['Клиенту трудно?', 'The client is struggling?'], ['Дай отсрочку (Коран, 2:280)', 'Give more time (Quran 2:280)']]],
    ask: ['Подходит ли мой договор рассрочки?', 'Is my instalment contract sound?'], go: ['doc:instal'] },
  { s: 'dolg', g: 'money', ic: 'hand', t: ['Даю или беру в долг', 'Lending or borrowing'], w: 'долг занять одолжить займ расписка вернуть карз debt lend borrow qard receipt',
    say: ['capital', 'write', 'best'],
    yes: [['Вернуть больше по своей воле, если об этом не договаривались заранее', 'Repaying more of your own will, if it was not agreed in advance'], ['Попросить расписку, свидетелей или залог', 'Asking for a receipt, witnesses or a pledge']],
    no: [['Условие вернуть больше, чем взято', 'A condition to repay more than was taken'], ['Дать в долг с условием выгоды для себя: скидки, услуги, заказа', 'Lending on condition of a benefit for yourself: a discount, a service, an order']],
    src: ['f10'],
    note: ['Вернуть лучше, чем взял', 'Repaying better than you took', 'Пророк ﷺ вернул верблюда лучше того, что брал, и сказал, что лучшие те, кто лучше возвращает. Это подарок, а не условие.', 'The Prophet ﷺ returned a better camel than the one he took and said the best are those who repay best. It is a gift, not a condition.'],
    do: [['pen', ['Запиши сумму, валюту и дату', 'Write the sum, currency and date'], ['Даже между братьями', 'Even between brothers']], ['people', ['Позови свидетелей', 'Bring witnesses'], ['Так велит аят 2:282', 'As ayah 2:282 tells']], ['heart', ['Читай дуа о долге', 'Say the dua for debt'], ['«Аллахумма-кфини би-халялика ‘ан харамик, ва агнини би-фадлика ‘амман сивак» (ат-Тирмизи 3563, хороший)', '“Allahumma-kfini bi-halalika ‘an haramik, wa aghnini bi-fadlika ‘amman siwak” (at-Tirmidhi 3563, good)']]],
    ask: ['Валюта сильно изменилась. Сколько возвращать?', 'The currency has changed a lot. How much should be repaid?'], go: ['doc:loan'] },
  { s: 'ne-platit', g: 'money', ic: 'clock', t: ['Клиент не платит', 'A client does not pay'], w: 'не платит должник просрочка взыскать суд пеня клиент деньги долг debtor unpaid late client collect court',
    say: ['delay', 'rich', 'forgive'],
    yes: [['Напоминать и требовать своё, вежливо и твёрдо', 'Reminding and asking for your due, politely and firmly'], ['Обратиться в суд, если человек может заплатить и тянет', 'Going to court if the person can pay and delays'], ['Простить часть или всё', 'Forgiving part of it or all of it']],
    no: [['Брать за просрочку дополнительные деньги себе', 'Taking extra money for yourself for the delay'], ['Давить на того, у кого правда нет', 'Pressing someone who truly has nothing']],
    src: ['f51', 'f109'],
    do: [['chat', ['Узнай, не может или не хочет', 'Find out: cannot or will not'], ['От этого зависит всё остальное', 'Everything else depends on this']], ['date', ['Предложи новый график', 'Offer a new schedule'], ['Сумма та же, даты другие, письменно', 'The same sum, other dates, in writing']], ['shield', ['На будущее', 'For the future'], ['Предоплата, залог или поручитель', 'Prepayment, a pledge or a guarantor']]],
    ask: ['Можно ли взыскать с должника мои расходы на суд?', 'May I recover my court costs from the debtor?'] },

  { s: 'net-tovara', g: 'sell', ic: 'box', t: ['Продаю то, чего ещё нет', 'Selling what I do not have yet'], w: 'предзаказ дропшиппинг нет в наличии маркетплейс под заказ салям истисна предоплата dropshipping preorder stock salam istisna marketplace',
    say: ['nothave', 'salam'],
    yes: [['Сначала купить и получить товар, потом продать', 'Buy and receive the goods first, then sell'], ['Салям: вся оплата сразу, точные вид, мера и срок', 'Salam: full payment at once, exact kind, measure and term'], ['Изготовить на заказ: вид, количество и срок описаны, платить можно частями', 'Making to order: the kind, quantity and term are described, payment may be in parts'], ['Работать посредником за известную плату', 'Acting as an agent for a known fee']],
    no: [['Продать от своего имени конкретную вещь, которой ты ещё не владеешь', 'Selling in your own name a specific item you do not own yet'], ['Перепродать товар, пока не получил его', 'Reselling goods before you have received them']],
    src: ['f65'],
    do: [['box', ['Сначала купи', 'Buy first'], ['Хотя бы небольшую партию', 'Even a small batch']], ['people', ['Или стань посредником', 'Or become an agent'], ['Скажи клиенту, что ищешь товар для него за плату', 'Tell the client you find the goods for them for a fee']], ['pen', ['Или оформи заказ точно', 'Or write the order exactly'], ['Размер, материал, срок, цена', 'Size, material, term, price']]],
    ask: ['Я продаю через маркетплейс со склада поставщика. Как оформить это правильно?', 'I sell on a marketplace from a supplier’s stock. How do I arrange it properly?'], go: ['deal'] },
  { s: 'defekt', g: 'sell', ic: 'eye', t: ['У товара есть недостаток', 'The goods have a defect'], w: 'брак дефект недостаток царапина бу подержанный скрыть обман defect used damaged hide flaw',
    say: ['defect', 'cheat', 'truth'],
    yes: [['Продать с недостатком, если покупатель о нём знает и согласен', 'Selling with the defect if the buyer knows and agrees'], ['Сделать скидку за недостаток', 'Giving a discount for the defect']],
    no: [['Промолчать и ждать, что покупатель не заметит', 'Staying silent and hoping the buyer will not notice'], ['Положить хорошее сверху, а плохое вниз', 'Putting the good on top and the bad below']],
    src: [],
    do: [['eye', ['Скажи о недостатке первым', 'Name the defect first'], ['До оплаты, простыми словами', 'Before payment, in plain words']], ['pen', ['Сфотографируй и запиши', 'Photograph it and write it down'], ['В объявлении и в чеке', 'In the listing and on the receipt']], ['back', ['Узнал позже?', 'Found out later?'], ['Напиши покупателю сам и предложи возврат или скидку', 'Write to the buyer yourself and offer a return or a discount']]],
    ask: ['Продаю «как есть», без гарантии. Достаточно ли этого?', 'I sell “as is”, with no guarantee. Is that enough?'] },
  { s: 'reklama', g: 'sell', ic: 'horn', t: ['Реклама и скидки', 'Advertising and discounts'], w: 'реклама скидка акция отзывы накрутка маркетинг клятва цена advertising discount fake reviews marketing',
    say: ['najash', 'truth', 'oath'],
    yes: [['Хвалить то, что в товаре правда есть', 'Praising what the goods really have'], ['Настоящая скидка от цены, по которой ты правда продавал', 'A real discount from a price you really sold at']],
    no: [['Выдуманная старая цена и «осталось 2 штуки», когда это не так', 'An invented old price and “only 2 left” when it is not so'], ['Купленные отзывы и подставные покупатели', 'Bought reviews and planted buyers'], ['Клятвы ради продажи', 'Swearing oaths to make a sale']],
    src: [],
    note: ['Почему отзывы?', 'Why reviews?', 'В хадисе сказано о тех, кто набивает цену на торгах. Подставной отзыв похож на это: человека подталкивают купить обманом.', 'The hadith speaks of those who bid up a price. A planted review is like that: a person is pushed to buy by deceit.'],
    do: [['eye', ['Проверь каждое слово', 'Check every word'], ['Можешь ли ты это показать?', 'Can you show it?']], ['chat', ['Проси отзывы у настоящих клиентов', 'Ask real clients for reviews'], ['И не удаляй честные плохие', 'And do not delete honest bad ones']], ['date', ['Пиши срок скидки', 'Write the end of the discount'], ['И держись его', 'And keep to it']]],
    ask: ['Подходит ли картинка или сюжет для моей рекламы?', 'Is this picture or story suitable for my advert?'] },
  { s: 'vozvrat', g: 'sell', ic: 'back', t: ['Возврат товара', 'Returning goods'], w: 'возврат вернуть обмен отмена передумал задаток аванс депозит return refund cancel deposit',
    say: ['iqala', 'mercy'],
    yes: [['Принять товар назад, даже если не обязан: это великодушие', 'Taking goods back even when you do not have to: it is generosity'], ['Договориться заранее о днях на возврат', 'Agreeing on the days for a return in advance']],
    no: [['Отказать в возврате, если скрыл недостаток', 'Refusing a return when you hid a defect'], ['Придумывать новые условия после продажи', 'Inventing new conditions after the sale']],
    src: ['f72'],
    dis: { q: ['Покупатель передумал. Можно ли оставить себе задаток?', 'The buyer changed their mind. May the seller keep the deposit?'], a: [[['Мнение 1. Можно', 'Opinion 1. Allowed'], ['Если срок для решения назван заранее. При покупке задаток входит в цену.', 'If a time to decide is named in advance. If the sale goes through, the deposit counts towards the price.'], ['Ханбалиты; Международная академия фикха, решение 72', 'Hanbalis; International Islamic Fiqh Academy, resolution 72']], [['Мнение 2. Нельзя', 'Opinion 2. Not allowed'], ['Продавец берёт деньги, ничего не отдав взамен.', 'The seller takes money and gives nothing for it.'], ['Большинство других мазхабов', 'Most of the other schools']]], all: ['Условие о задатке называют до оплаты, а не после.', 'The condition about the deposit is named before payment, not after.'] },
    do: [['pen', ['Напиши правила возврата', 'Write your return rules'], ['На сайте, в чеке, в сообщении', 'On the site, the receipt, in the message']], ['book', ['Проверь закон', 'Check the law'], ['Во многих странах у покупателя есть срок на возврат', 'In many countries buyers have a legal time to return']], ['heart', ['Иди навстречу', 'Be generous'], ['Довольный человек вернётся', 'A satisfied person comes back']]],
    ask: ['Какой срок на возврат я обязан дать по закону?', 'What return period must I give by law?'] },
  { s: 'posrednik', g: 'sell', ic: 'link', t: ['Посредник и комиссия', 'Agents and commission'], w: 'посредник комиссия брокер риелтор агент процент с продажи партнёрка broker agent commission affiliate percentage',
    say: ['consent', 'truth'],
    yes: [['Брать плату за то, что свёл покупателя с продавцом', 'Taking a fee for bringing buyer and seller together'], ['Твёрдая сумма, известная заранее', 'A fixed sum known in advance'], ['Плата с двух сторон, если это не вредит тому, кто тебя нанял', 'A fee from both sides, if it does not harm the one who hired you']],
    no: [['Представлять одного и тайно договариваться с другим о цене', 'Acting for one side and secretly arranging the price with the other'], ['Помогать продать запретное', 'Helping to sell what is forbidden']],
    src: ['brok', 'both'],
    dis: { q: ['Можно ли брать процент с продажи, а не твёрдую сумму?', 'May the fee be a percentage of the sale, not a fixed sum?'], a: [[['Мнение 1. Можно', 'Opinion 1. Allowed'], ['Процент известен, а сумма станет ясной в день продажи, и спора не будет.', 'The percentage is known, and the sum becomes clear on the day of sale, so there is no dispute.'], ['Многие современные учёные', 'Many contemporary scholars']], [['Мнение 2. Нужна точная сумма', 'Opinion 2. An exact sum is needed'], ['В начале неизвестно, сколько получит посредник.', 'At the start it is not known how much the agent will get.'], ['Часть ранних факихов', 'Some of the early jurists']]], all: ['Плата за посредничество дозволена, если само дело дозволено и условия известны.', 'A fee for mediation is allowed if the deal itself is lawful and the terms are known.'] },
    do: [['pen', ['Назови плату заранее', 'Name your fee in advance'], ['Кто платит, сколько и когда', 'Who pays, how much and when']], ['eye', ['Скажи, кого ты представляешь', 'Say whom you represent'], ['Чтобы никто не думал, что ты на его стороне', 'So that nobody assumes you are on their side']], ['shield', ['Проверь товар', 'Check the goods'], ['Ты отвечаешь за то, что советуешь', 'You answer for what you recommend']]],
    ask: ['Мне платят и продавец, и покупатель. Кому и что я должен сказать?', 'Both the seller and the buyer pay me. Whom should I tell what?'] },

  { s: 'partner', g: 'people', ic: 'people', t: ['Открываю с партнёром', 'Starting with a partner'], w: 'партнёр партнерство мушарака доля вклад прибыль убыток друг брат открываю partner musharaka share profit loss',
    say: ['partners', 'oblig'],
    yes: [['Делить прибыль в процентах, о которых договорились до начала', 'Sharing profit in percentages agreed before you start'], ['Вносить разные суммы', 'Putting in different sums'], ['Одному работать больше, если это записано', 'One working more than the other, if it is written down']],
    no: [['Обещать партнёру твёрдую сумму каждый месяц вместо доли', 'Promising a partner a fixed sum every month instead of a share'], ['Делить убыток не по вкладам', 'Sharing a loss in any way other than by contribution']],
    src: ['a12'],
    dis: { q: ['Можно ли делить прибыль не так, как вклады?', 'May profit be shared differently from the contributions?'], a: [[['Мнение 1. Можно по договорённости', 'Opinion 1. By agreement'], ['Например, вклады 60 и 40, а прибыль пополам. Кто не работает, не берёт больше доли своего вклада.', 'For example, contributions of 60 and 40 and an equal split. One who does not work takes no more than the share of his contribution.'], ['Ханафиты и ханбалиты; ААОИФИ, стандарт 12', 'Hanafis and Hanbalis; AAOIFI, Standard 12']], [['Мнение 2. Только по вкладам', 'Opinion 2. Only by contribution'], ['Прибыль идёт за деньгами так же, как убыток.', 'Profit follows the money just as loss does.'], ['Маликиты и шафииты', 'Malikis and Shafi’is']]], all: ['Убыток делится по вкладам.', 'Loss is shared by contribution.'] },
    do: [['pen', ['Запиши доли до первого евро', 'Write the shares before the first euro'], ['Вклад, работа, прибыль', 'Money, work, profit']], ['chat', ['Реши, как вы расстанетесь', 'Decide how you would part'], ['Кто выкупает долю и по какой цене', 'Who buys out the share and at what price']], ['date', ['Встречайтесь раз в месяц', 'Meet once a month'], ['Смотрите цифры вместе', 'Look at the numbers together']]],
    ask: ['Партнёр вносит не деньги, а труд или оборудование. Как считать его вклад?', 'My partner brings work or equipment, not money. How do we count it?'], go: ['doc:partner'] },
  { s: 'spor', g: 'people', ic: 'scale', t: ['Спор с партнёром', 'A dispute with a partner'], w: 'спор конфликт ссора партнёр разойтись раздел обида суд dispute conflict split partner court mediation',
    say: ['recon', 'peace', 'terms'],
    yes: [['Уступить часть своего ради мира', 'Giving up part of your due for the sake of peace'], ['Позвать третьего, которому верят оба', 'Calling a third person whom both trust'], ['Пойти в суд, если права не вернуть иначе', 'Going to court if there is no other way to your right']],
    no: [['Забрать общие деньги самому', 'Taking the common money by yourself'], ['Рассказывать о партнёре другим', 'Talking about your partner to others']],
    src: [],
    do: [['book', ['Открой договор', 'Open the contract'], ['Что вы записали об этом?', 'What did you write about this?']], ['pen', ['Сверьте цифры', 'Compare the numbers'], ['Половина споров исчезает на этом шаге', 'Many disputes end at this step']], ['people', ['Назначьте посредника', 'Name a mediator'], ['И заранее согласитесь с его решением', 'And agree in advance to accept the decision']]],
    ask: ['Как честно разделить дело, если доли не записаны?', 'How do we divide the business fairly if the shares were never written?'] },
  { s: 'nanimayu', g: 'people', ic: 'case', t: ['Нанимаю людей', 'Hiring people'], w: 'сотрудник работник зарплата нанять увольнение персонал оклад нанимаю employee salary wage hire staff',
    say: ['hire', 'sweat', 'unpaid'],
    yes: [['Твёрдая зарплата, известная до начала работы', 'A fixed wage known before work begins'], ['Премия за результат сверх зарплаты', 'A bonus for results on top of the wage']],
    no: [['Начать работу, не назвав плату', 'Starting work without naming the pay'], ['Задерживать зарплату, когда деньги есть', 'Holding back wages when you have the money'], ['Давать работу сверх сил и не помогать', 'Giving work beyond a person’s strength and not helping']],
    src: [],
    note: ['О силах работника', 'On a worker’s strength', 'Пророк ﷺ сказал о тех, кто под твоим началом: не поручайте им непосильного, а если поручили, помогите им (аль-Бухари 30).', 'The Prophet ﷺ said of those under your charge: do not give them what is beyond them, and if you do, help them (al-Bukhari 30).'],
    do: [['pen', ['Запиши плату, часы и обязанности', 'Write the pay, hours and duties'], ['И оформи человека по закону', 'And employ the person legally']], ['date', ['Назначь день зарплаты', 'Set a payday'], ['И не сдвигай его', 'And do not move it']], ['heart', ['Дай время на намаз', 'Give time for prayer'], ['Это несколько минут', 'It takes a few minutes']]],
    ask: ['Можно ли вычесть из зарплаты ущерб?', 'May I deduct damage from wages?'] },
  { s: 'namaz-rabota', g: 'people', ic: 'mosque', t: ['Намаз и джума на работе', 'Prayer and Jumu’ah at work'], w: 'намаз джума пятница работа перерыв магазин закрыть онлайн prayer jumuah friday work break shop close',
    say: ['juma', 'men'],
    yes: [['Работать до призыва и после намаза: «разойдитесь по земле, ищите милость Аллаха» (Коран, 62:10)', 'Working before the call and after the prayer: “disperse through the land and seek the bounty of Allah” (Quran 62:10)'], ['Оставить за прилавком того, на ком джума не обязательна', 'Leaving at the counter someone who is not obliged to attend Jumu’ah']],
    no: [['Торговать после призыва на джуму тому, кто обязан на неё идти', 'Trading after the call to Jumu’ah for one who is obliged to attend'], ['Откладывать намаз, пока не выйдет время', 'Putting off a prayer until its time is over']],
    src: ['fri'],
    note: ['А если сделка уже была?', 'And if a deal was made?', 'Учёные согласны, что торговать в это время нельзя. А вот действительна ли сама сделка, мазхабы отвечают по-разному: спроси учёного.', 'Scholars agree that trading at that time is not allowed. Whether the deal itself is valid is answered differently by the schools: ask a scholar.'],
    do: [['clock', ['Поставь перерыв в расписание', 'Put a break in the schedule'], ['Для себя и для работников', 'For yourself and your staff']], ['horn', ['Повесь табличку', 'Hang a sign'], ['«Вернёмся после джума-намаза»', '“Back after the Friday prayer”']], ['mosque', ['Найди место для намаза', 'Find a place to pray'], ['Чистый угол и коврик', 'A clean corner and a mat']]],
    ask: ['Мой интернет-магазин принимает заказы сам. Останавливать ли его на джуму?', 'My online shop takes orders by itself. Should I pause it for Jumu’ah?'] },
  { s: 'vzyatka', g: 'people', ic: 'stop', t: ['Просят взятку или «откат»', 'Asked for a bribe or a kickback'], w: 'взятка откат подарок чиновник тендер коррупция благодарность bribe kickback gift official tender corruption',
    say: ['bribe', 'judges', 'gift'],
    yes: [['Отказаться и потерять заказ', 'Refusing and losing the order'], ['Платить официальный сбор за срочность, по чеку', 'Paying an official fee for speed, with a receipt']],
    no: [['Дать деньги, чтобы получить чужое или обойти других', 'Paying to get what is not yours or to get ahead of others'], ['«Откат» тому, кто решает за компанию', 'A kickback to the one who decides for a company'], ['Подарок чиновнику ради решения', 'A gift to an official for a decision']],
    src: ['right'],
    note: ['А если без этого не отдают моё?', 'And if they withhold what is mine?', 'Многие учёные говорят: если своё законное право иначе не получить, грех на том, кто берёт. Это крайний случай, и по закону это всё равно может быть преступлением. Сначала спроси учёного и юриста.', 'Many scholars say: if there is no other way to your own lawful right, the sin is on the taker. This is an extreme case, and by law it may still be a crime. Ask a scholar and a lawyer first.'],
    do: [['chat', ['Попроси требование письменно', 'Ask for the demand in writing'], ['Часто на этом всё заканчивается', 'Often it ends there']], ['shield', ['Сохрани переписку', 'Keep the messages'], ['И узнай, куда жаловаться в твоей стране', 'And find out where to complain in your country']], ['heart', ['Помни, от кого удел', 'Remember who provides'], ['Удел даёт Аллах, а не тот, кто просит «откат»', 'Provision comes from Allah, not from the one who asks for a kickback']]],
    ask: ['Без оплаты мне не выдают мой же документ. Что делать?', 'They will not give me my own document without payment. What do I do?'] },

  { s: 'zakyat', g: 'own', ic: 'coin', t: ['Закят с бизнеса', 'Zakat on a business'], w: 'закят товар склад нисаб 2,5 посчитать магазин zakat stock inventory nisab goods',
    say: ['spend', 'men'],
    yes: [['Считать товар по сегодняшней цене продажи', 'Counting stock at today’s selling price'], ['Прибавить деньги в кассе и на счёте', 'Adding the cash in the till and in the bank'], ['Прибавить долги клиентов, которые точно вернут', 'Adding what clients owe and will surely pay']],
    no: [['Считать закят с помещения, станков, машины и мебели: ими ты работаешь, а не торгуешь', 'Counting zakat on premises, machines, vehicles and furniture: you work with them, you do not trade them'], ['Забывать товар, который лежит на складе', 'Forgetting the goods in the warehouse']],
    src: ['f1'],
    dis: { q: ['Можно ли вычесть свои долги?', 'May I deduct my own debts?'], a: [[['Мнение 1. Да', 'Opinion 1. Yes'], ['Вычитают долги, которые пора платить сейчас.', 'Debts that are due now are deducted.'], ['Ханафиты, маликиты, ханбалиты', 'Hanafis, Malikis, Hanbalis']], [['Мнение 2. Нет', 'Opinion 2. No'], ['Долг не уменьшает закят.', 'A debt does not reduce zakat.'], ['Более сильное мнение шафиитов', 'The stronger Shafi’i view']]], all: ['Долг, срок которого уже пришёл, лучше отдать до подсчёта.', 'A debt that is already due is best paid before you count.'] },
    do: [['date', ['Выбери день в лунном году', 'Choose a day in the lunar year'], ['И считай каждый год в него', 'And count on it every year']], ['box', ['Пересчитай товар', 'Count the stock'], ['По цене, за которую продаёшь сегодня', 'At the price you sell at today']], ['coin', ['Отдай 2,5%', 'Give 2.5%'], ['Если всё вместе не меньше нисаба', 'If the total is not below the nisab']]],
    ask: ['Клиент должен мне давно, и я не знаю, вернёт ли. Платить ли закят?', 'A client has owed me for long and may not pay. Do I owe zakat on it?'], go: ['zakat'] },
  { s: 'akcii', g: 'own', ic: 'chart', t: ['Покупаю акции', 'Buying shares'], w: 'акции биржа инвестиции фонд etf дивиденды брокер shares stocks fund dividends invest',
    say: ['riba', 'doubt'],
    yes: [['Акции компании, у которой и дело дозволенное, и нет процентных сделок', 'Shares of a company whose business is lawful and which has no interest dealings']],
    no: [['Акции компании, чьё главное дело запретно: ростовщичество, алкоголь, азартные игры', 'Shares of a company whose main business is forbidden: usury, alcohol, gambling'], ['Покупать акции на деньги, взятые под процент', 'Buying shares with money borrowed on interest']],
    src: ['f63', 'a21', 'f28'],
    dis: { q: ['Компания занята дозволенным, но берёт кредиты под процент. Можно ли купить её акции?', 'The company does lawful work but borrows on interest. May its shares be bought?'], a: [[['Мнение 1. В основе нельзя', 'Opinion 1. In principle no'], ['Даже если главное дело дозволено, а риба бывает лишь иногда.', 'Even if the main business is lawful and riba happens only at times.'], ['Международная академия фикха, решение 63 (1/7)', 'International Islamic Fiqh Academy, resolution 63 (1/7)']], [['Мнение 2. Можно с условиями', 'Opinion 2. Allowed with conditions'], ['Долг под процент не больше 30% рыночной стоимости, вклады под процент тоже не больше 30%, запретный доход не больше 5%, и свою часть этого дохода отдают.', 'Interest-bearing debt up to 30% of market value, interest-bearing deposits up to 30% too, forbidden income up to 5%, and your part of that income is given away.'], ['ААОИФИ, шариатский стандарт 21', 'AAOIFI, Shari’ah Standard 21']]], all: ['Нельзя, если главное дело компании запретно.', 'Not allowed if the company’s main business is forbidden.'] },
    do: [['eye', ['Узнай, чем живёт компания', 'Find out what the company lives on'], ['Открой её годовой отчёт', 'Open its annual report']], ['pen', ['Посмотри долги и вклады', 'Look at its debts and deposits'], ['Или найди список, который проверяют учёные', 'Or find a list reviewed by scholars']], ['coin', ['Не забудь о закяте', 'Remember zakat'], ['Кто торгует акциями, считает 2,5% с рыночной цены', 'One who trades shares counts 2.5% of the market price']]],
    ask: ['Какому из двух мнений мне следовать?', 'Which of the two opinions should I follow?'] },
  { s: 'kripta', g: 'own', ic: 'chain', t: ['Криптовалюта', 'Cryptocurrency'], w: 'крипта биткоин криптовалюта токен майнинг трейдинг фьючерс crypto bitcoin token trading mining',
    say: ['gharar', 'gamble', 'doubt'],
    yes: [['Подождать и сначала разобраться: спешить с этим незачем', 'Waiting and understanding it first: there is no need to hurry']],
    no: [['Торговать с плечом под процент', 'Trading with borrowed money on interest'], ['Вкладывать в то, чего не понимаешь, в надежде быстро разбогатеть', 'Putting money into what you do not understand, hoping to get rich fast'], ['Звать других туда, где платят за новых участников', 'Inviting others into schemes that pay for new members']],
    src: ['f237', 'f10'],
    dis: { q: ['Можно ли покупать криптовалюту?', 'May cryptocurrency be bought?'], a: [[['Общего решения пока нет', 'There is no collective ruling yet'], ['Академия рассмотрела вопрос в 2019 году и не вынесла решения. Нужно изучить, что это такое: товар, польза или вложение, и настоящая ли это ценность.', 'The Academy looked at it in 2019 and issued no ruling. It must first be studied what it is: goods, a benefit or an investment, and whether it is a real value.'], ['Международная академия фикха, решение 237 (8/24)', 'International Islamic Fiqh Academy, resolution 237 (8/24)']], [['Отдельные учёные отвечают по-разному', 'Individual scholars answer differently'], ['Одни запрещают из-за неизвестности и резких скачков цены, другие разрешают с условиями.', 'Some forbid it because of uncertainty and sharp price swings, others allow it with conditions.'], ['Спроси того, кому доверяешь', 'Ask the one you trust']]], all: ['Академия отметила большие риски и нестабильность цены.', 'The Academy noted large risks and unstable prices.'] },
    do: [['clock', ['Не спеши', 'Do not hurry'], ['«Только сегодня» говорят и мошенники', '“Only today” is what fraudsters say too']], ['shield', ['Не вкладывай чужое и последнее', 'Do not put in others’ money or your last'], ['Цена может упасть до нуля', 'The price can fall to zero']], ['chat', ['Спроси учёного о своём случае', 'Ask a scholar about your case'], ['Назови монету и что ты с ней делаешь', 'Name the coin and what you do with it']]],
    ask: ['Мне платят за работу криптовалютой. Можно ли брать?', 'I am paid for work in cryptocurrency. May I take it?'] },
  { s: 'strahovka', g: 'own', ic: 'shield', t: ['Страхование', 'Insurance'], w: 'страховка страхование такафул машина груз обязательное insurance takaful car cargo liability',
    say: ['gharar', 'riba'],
    yes: [['Такафул: люди складываются и помогают тому, у кого беда', 'Takaful: people pool money and help the one in trouble'], ['Кооперативное страхование, где взносы идут на взаимную помощь', 'Cooperative insurance, where contributions go to mutual help']],
    no: [['Обычное коммерческое страхование в основе: в нём много неизвестности', 'Ordinary commercial insurance in principle: it carries great uncertainty']],
    src: ['f9', 'ecfr'],
    dis: { q: ['А если закон требует страховку или такафула рядом нет?', 'What if the law requires insurance or there is no takaful nearby?'], a: [[['Правило', 'The rule'], ['Коммерческое страхование запретно, вместо него кооперативное.', 'Commercial insurance is forbidden; cooperative insurance takes its place.'], ['Международная академия фикха, решение 9 (9/2)', 'International Islamic Fiqh Academy, resolution 9 (9/2)']], [['Для тех, кому деться некуда', 'For those with no other way'], ['Можно, если этого требует закон или без страховки будет большая тягость, а такафула нет.', 'Allowed if the law requires it or life without it is a severe hardship and there is no takaful.'], ['Европейский совет по фетвам и исследованиям, решение 6/7', 'European Council for Fatwa and Research, resolution 6/7']]], all: ['Взаимная помощь дозволена и похвальна.', 'Mutual help is allowed and praised.'] },
    do: [['eye', ['Поищи такафул в своей стране', 'Look for takaful in your country'], ['Для машины, груза, здоровья', 'For a car, cargo, health']], ['pen', ['Раздели обязательное и лишнее', 'Separate the required from the extra'], ['Что требует закон, а что предлагает продавец', 'What the law requires and what the seller offers']], ['chat', ['Спроси о своём виде страховки', 'Ask about your kind of insurance'], ['У каждой страны своё положение', 'Each country has its own situation']]],
    ask: ['Нужна ли мне именно эта страховка и чем её можно заменить?', 'Do I need this insurance, and what can replace it?'] },
  { s: 'arenda', g: 'own', ic: 'key', t: ['Аренда и лизинг', 'Renting and leasing'], w: 'аренда лизинг выкуп оборудование машина помещение сдаю снимаю rent lease leasing equipment buyout',
    say: ['oblig', 'terms'],
    yes: [['Сдавать и снимать за известную плату на известный срок', 'Letting and renting for a known price and term'], ['Аренда, после которой вещь продают или дарят отдельным договором', 'A lease after which the item is sold or given by a separate contract']],
    no: [['Лизинг, где аренда сама превращается в покупку без нового договора', 'Leasing where the rent turns into a sale by itself, without a new contract'], ['Переложить на арендатора гибель вещи не по его вине', 'Making the tenant pay for the loss of the item when it is not their fault'], ['Сдавать помещение ради запретного', 'Letting premises for something forbidden']],
    src: ['f110'],
    do: [['book', ['Прочитай договор лизинга', 'Read the leasing contract'], ['Кто хозяин, кто чинит, кто платит при поломке', 'Who owns, who repairs, who pays if it breaks']], ['pen', ['Проси отдельный договор выкупа', 'Ask for a separate purchase contract'], ['Он вступает в силу после аренды', 'It takes effect after the lease']], ['clock', ['Проверь пеню', 'Check the penalty'], ['Нет ли процента за просрочку?', 'Is there interest for being late?']]],
    ask: ['Подходит ли мой договор лизинга?', 'Is my leasing contract acceptable?'] },
];
export const CARD = Object.fromEntries(CARDS.map((c) => [c.s, c]));
export const TILES = [['kredit', ['Нужны деньги на бизнес', 'I need money for my business']], ['rassrochka', null], ['partner', null], ['net-tovara', null], ['nanimayu', null], ['akcii', ['Акции', 'Shares']]];

/** «Правда ли это?»: words about trade that go round, each with its honest mark. */
export const CLAIMS = [
  { t: ['«Кто обманывает, тот не из нас»', '“Whoever deceives is not one of us”'], g: 'ok', d: ['Муслим 102. Сказано продавцу, у которого мокрое зерно лежало под сухим.', 'Muslim 102. Said to a seller whose wet grain lay under the dry.'] },
  { t: ['«Отдайте работнику его плату, пока не высох его пот»', '“Give the worker his wages before his sweat dries”'], g: 'ok', d: ['Ибн Маджа 2443.', 'Ibn Majah 2443.'] },
  { t: ['«Никто не ел ничего лучше той еды, что заработал своими руками»', '“No one has ever eaten better food than what he earned with his own hands”'], g: 'ok', d: ['аль-Бухари 2072. Дальше сказано, что так жил пророк Дауд, мир ему.', 'al-Bukhari 2072. It goes on to say that the prophet Dawud, peace be upon him, lived so.'] },
  { t: ['«Я третий для двух партнёров, пока один не предаст другого»', '“I am the third of two partners as long as neither betrays the other”'], g: 'mixed', d: ['Абу Дауд 3383. Аль-Албани и аль-Арнаут назвали его слабым, Зубайр Али Заи назвал цепочку хорошей.', 'Abu Dawud 3383. Al-Albani and al-Arnaut graded it weak, Zubair Ali Zai graded its chain good.'] },
  { t: ['«Правдивый торговец будет с пророками, правдивейшими и мучениками»', '“The truthful merchant will be with the prophets, the truthful and the martyrs”'], g: 'mixed', d: ['ат-Тирмизи 1209. Аль-Албани и Ахмад Шакир назвали его слабым, Башшар Аввад назвал хорошим.', 'at-Tirmidhi 1209. Al-Albani and Ahmad Shakir graded it weak, Bashar Awad graded it good.'] },
  { t: ['«Благодать в трёх вещах: продажа с отсрочкой…»', '“There is blessing in three things: a sale with deferred payment…”'], g: 'weak', d: ['Ибн Маджа 2289. Рассрочка дозволена, но по другим доводам.', 'Ibn Majah 2289. Instalments are allowed, but on other grounds.'] },
  { t: ['«За милостыню награда в десять раз, а за данное в долг в восемнадцать»', '“Charity brings a tenfold reward and a loan eighteenfold”'], g: 'weak', d: ['Ибн Маджа 2431. Помогать в долг хорошо, но это число не подтверждено.', 'Ibn Majah 2431. Lending to help is good, but this number is not confirmed.'] },
  { t: ['«Пусть на нашем рынке торгует лишь тот, кто разбирается в религии»', '“Let no one sell in our market except one who understands the religion”'], g: 'not', d: ['Это слова Умара ибн аль-Хаттаба, да будет доволен им Аллах (ат-Тирмизи 487).', 'These are the words of Umar ibn al-Khattab, may Allah be pleased with him (at-Tirmidhi 487).'] },
];

/** «Проверить сделку»: five questions. `bad` is the answer that needs work; every risk has its card, its words and its ways out. */
export const DEAL = [
  { id: 'lawful', q: ['Товар или услуга дозволены?', 'Are the goods or service lawful?'], bad: 'no', t: ['Само дело под вопросом', 'The business itself is in question'], d: ['Если запретно то, что продают, договор этого не исправит.', 'If what is sold is forbidden, no contract can fix it.'], say: 'doubt', fix: [['stop', ['Не подписывай сейчас', 'Do not sign now'], ['Сначала узнай точно, что входит в сделку', 'First find out exactly what the deal includes']], ['box', ['Убери запретную часть', 'Take the forbidden part out'], ['Иногда мешает один товар из многих', 'Sometimes it is one item out of many']], ['chat', ['Спроси учёного', 'Ask a scholar'], ['Если не знаешь, дозволено ли это', 'If you do not know whether it is lawful']]] },
  { id: 'interest', q: ['Есть процент или пеня за просрочку?', 'Is there interest or a late penalty?'], bad: 'yes', t: ['В сделке есть риба', 'There is riba in the deal'], d: ['Прибавка к долгу по условию запретна, даже если обе стороны согласны.', 'An agreed increase on a debt is forbidden even if both sides consent.'], say: 'riba', card: 'rassrochka', fix: [['pen', ['Назови одну цену', 'Name one price'], ['Она может быть выше, но больше не растёт', 'It may be higher, but it does not grow']], ['shield', ['Замени пеню залогом', 'Replace the penalty with a pledge'], ['Или попроси поручителя', 'Or ask for a guarantor']], ['people', ['Замени кредит партнёрством', 'Replace the loan with a partnership'], ['Доля в прибыли вместо процента', 'A share of profit instead of interest']]] },
  { id: 'clear', q: ['Цена, срок и качество известны обоим?', 'Do both sides know the price, term and quality?'], bad: 'no', t: ['В сделке есть неизвестность', 'There is uncertainty in the deal'], d: ['Когда важное не названо, один из двоих потом чувствует обман.', 'When something important is not named, one of the two later feels cheated.'], say: 'gharar', fix: [['pen', ['Запиши цену и срок', 'Write the price and term'], ['Цифрами, а не «примерно»', 'In figures, not “about”']], ['eye', ['Покажи образец', 'Show a sample'], ['Или фото и описание', 'Or photos and a description']], ['chat', ['Прочитайте условия вместе', 'Read the terms together'], ['Пусть каждый скажет, как понял', 'Let each say how they understood them']]] },
  { id: 'defect', q: ['О недостатках сказано прямо?', 'Have the defects been stated openly?'], bad: 'no', t: ['Покупатель знает не всё', 'The buyer does not know everything'], d: ['О недостатке говорят до оплаты.', 'A defect is named before payment.'], say: 'defect', card: 'defekt', fix: [['eye', ['Скажи о недостатке', 'Name the defect'], ['Прямо, до оплаты', 'Openly, before payment']], ['pen', ['Запиши его в договор', 'Write it into the contract'], ['Чтобы потом не спорить', 'So that there is no dispute later']], ['coin', ['Сделай скидку', 'Give a discount'], ['Если товар стоит меньше', 'If the goods are worth less']]] },
  { id: 'own', q: ['Товар уже у тебя?', 'Do you already have the goods?'], bad: 'no', t: ['Ты продаёшь то, чего у тебя пока нет', 'You are selling what you do not have yet'], d: ['Это можно исправить тремя способами.', 'There are three ways to fix it.'], say: 'nothave', card: 'net-tovara', na: ['Это услуга', 'It is a service'], fix: [['box', ['Сначала купи', 'Buy first'], ['Потом продавай', 'Then sell']], ['people', ['Стань посредником', 'Become an agent'], ['За оговорённую плату', 'For an agreed fee']], ['date', ['Салям', 'Salam'], ['Полная предоплата, точные мера и срок (аль-Бухари 2240)', 'Full prepayment, exact measure and term (al-Bukhari 2240)']]] },
];

/** The drafts of contracts. f: the fields [id, label, kind, example]; body makes the text; bad: words that must not get in. */
export const DOCS = [
  { s: 'partner', ic: 'people', t: ['Партнёрство', 'Partnership'], l: ['Двое вкладывают и работают', 'Two people invest and work'], card: 'partner',
    f: [['a', ['Первый партнёр', 'First partner'], 'name'], ['b', ['Второй партнёр', 'Second partner'], 'name'], ['what', ['Общее дело', 'The business'], 'text'], ['ma', ['Вклад первого', 'First partner’s contribution'], 'sum'], ['mb', ['Вклад второго', 'Second partner’s contribution'], 'sum'], ['pa', ['Доля прибыли первого, %', 'First partner’s profit share, %'], 'pct'], ['more', ['Своё условие', 'Your own condition'], 'free']] },
  { s: 'investor', ic: 'coin', t: ['Инвестор', 'Investor'], l: ['Один даёт деньги, другой работает', 'One gives money, the other works'], card: 'investor',
    f: [['a', ['Инвестор', 'Investor'], 'name'], ['b', ['Кто работает', 'Who works'], 'name'], ['what', ['На что идут деньги', 'What the money is for'], 'text'], ['ma', ['Сумма вложения', 'Sum invested'], 'sum'], ['pa', ['Доля прибыли инвестора, %', 'Investor’s profit share, %'], 'pct'], ['more', ['Своё условие', 'Your own condition'], 'free']] },
  { s: 'instal', ic: 'date', t: ['Рассрочка', 'Instalments'], l: ['Продажа с оплатой частями', 'A sale paid in parts'], card: 'rassrochka',
    f: [['a', ['Продавец', 'Seller'], 'name'], ['b', ['Покупатель', 'Buyer'], 'name'], ['what', ['Товар и его недостатки', 'The goods and their defects'], 'text'], ['ma', ['Вся цена', 'Full price'], 'sum'], ['mb', ['Первый платёж', 'First payment'], 'sum'], ['n', ['Сколько месяцев платить остаток', 'Months to pay the rest'], 'int'], ['more', ['Своё условие', 'Your own condition'], 'free']] },
  { s: 'loan', ic: 'hand', t: ['Заём без процента', 'Interest-free loan'], l: ['Вернуть ровно столько, сколько взял', 'Repay exactly what was taken'], card: 'dolg',
    f: [['a', ['Кто даёт', 'Lender'], 'name'], ['b', ['Кто берёт', 'Borrower'], 'name'], ['ma', ['Сумма', 'Sum'], 'sum'], ['when', ['Вернуть до', 'Repay by'], 'date'], ['wit', ['Свидетели', 'Witnesses'], 'text'], ['more', ['Своё условие', 'Your own condition'], 'free']] },
];
export const DOC = Object.fromEntries(DOCS.map((d) => [d.s, d]));

/** The app catches dangerous words in «Своё условие». Returns the reason or null. It warns, it does not judge. */
export function badTerm(s, x) {
  const l = ` ${String(x || '').toLowerCase().replace(/ё/g, 'е')} `;
  if (!l.trim()) return null;
  if (/(^|[^а-я])(без|нет|никак\S*) (пен|штраф|процент|неустой)|no (penalt|interest|late)|without (penalt|interest)|interest-free/.test(l) && !/\d/.test(l)) return null;
  if (/пен[яиюей]|неустой|штраф|просроч|penalt|late fee|overdue/.test(l) && s !== 'partner') return ['Похоже на пеню за просрочку. Прибавка к долгу за опоздание: это риба. Вместо неё можно взять залог или поручителя.', 'This looks like a late penalty. An increase on a debt for being late is riba. A pledge or a guarantor can take its place.'];
  if ((s === 'loan' || s === 'instal') && /процент|\d\s*%|interest|больше, чем|сверху|верн[её]т больше/.test(l)) return ['Похоже на процент. К долгу нельзя прибавлять по условию.', 'This looks like interest. Nothing may be added to a debt by condition.'];
  if ((s === 'partner' || s === 'investor') && /гарант|в любом случае|guarant/.test(l)) return ['Похоже на гарантию вложенного. В партнёрстве никто не обещает вернуть чужой вклад, если убыток случился не по его вине.', 'This looks like a guarantee of the capital. In a partnership nobody promises to return another’s contribution if the loss was not their fault.'];
  if ((s === 'partner' || s === 'investor') && /кажд\S+ (месяц|недел|год)|ежемесячн|every (month|week|year)|per month|monthly/.test(l) && /\d|фикс|тверд|fixed/.test(l)) return ['Похоже на твёрдую сумму вместо доли. Партнёр получает долю прибыли, а не обещанную сумму.', 'This looks like a fixed sum instead of a share. A partner receives a share of the profit, not a promised sum.'];
  return null;
}

const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const money = (n, cur) => `${(Math.round(n * 100) / 100).toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} ${cur}`;
/** Percent of the first contribution (the loss goes by it). */
export const lossShare = (ma, mb) => { const a = num(ma), b = num(mb); return a + b > 0 ? Math.round((a / (a + b)) * 1000) / 10 : null; };
/** The equal payments of the rest; the last one takes the cents. */
export const payments = (price, firstPay, months) => { const rest = Math.max(0, num(price) - num(firstPay)), n = Math.max(1, Math.min(120, Math.floor(num(months)) || 1)); const p = Math.floor((rest / n) * 100) / 100; return { rest, n, each: p, last: Math.round((rest - p * (n - 1)) * 100) / 100 }; };

/** The text of a draft. v: values by field, i: 0 ru / 1 en. */
export function docText(s, v, i = 0, cur = '€') {
  const E = i === 1, x = (k) => String(v[k] ?? '').trim() || '__________', m = (k) => (num(v[k]) ? money(num(v[k]), cur) : `__________ ${cur}`);
  const pa = Math.min(100, num(v.pa)), P = pa ? `${pa}%` : '____%', Q = pa ? `${Math.round((100 - pa) * 10) / 10}%` : '____%';
  const more = String(v.more ?? '').trim();
  let h, l;
  if (s === 'partner') {
    const la = lossShare(v.ma, v.mb), A = la === null ? '____%' : `${la}%`, B = la === null ? '____%' : `${Math.round((100 - la) * 10) / 10}%`;
    h = E ? 'PARTNERSHIP AGREEMENT' : 'ДОГОВОР О ПАРТНЁРСТВЕ';
    l = E ? [`Partners: ${x('a')} and ${x('b')}.`, `Common business: ${x('what')}.`, `Contributions: ${x('a')} ${m('ma')}, ${x('b')} ${m('mb')}.`, `Net profit is shared: ${x('a')} ${P}, ${x('b')} ${Q}. Nobody is promised a fixed sum.`, `Loss is borne by contribution: ${x('a')} ${A}, ${x('b')} ${B}.`, 'Each partner may see all accounts at any time. The accounts are read together once a month.', 'Large spending and debts only with the consent of both.', 'One who leaves gives one month’s notice; the share is valued at the price of that day.', 'Disputes are first resolved with a mediator whom both trust, then by law.']
      : [`Партнёры: ${x('a')} и ${x('b')}.`, `Общее дело: ${x('what')}.`, `Вклады: ${x('a')} ${m('ma')}, ${x('b')} ${m('mb')}.`, `Чистая прибыль делится так: ${x('a')} ${P}, ${x('b')} ${Q}. Твёрдая сумма никому не обещана.`, `Убыток делится по вкладам: ${x('a')} ${A}, ${x('b')} ${B}.`, 'Каждый партнёр в любой день видит все счета. Раз в месяц их смотрят вместе.', 'Крупные траты и долги только с согласия обоих.', 'Кто выходит, предупреждает за месяц; долю оценивают по цене этого дня.', 'Споры сначала решают с посредником, которому верят оба, потом по закону.'];
  } else if (s === 'investor') {
    h = E ? 'INVESTMENT AGREEMENT (MUDARABA)' : 'ДОГОВОР С ИНВЕСТОРОМ (МУДАРАБА)';
    l = E ? [`Investor: ${x('a')}. Manager: ${x('b')}.`, `The investor gives ${m('ma')} for: ${x('what')}.`, `Net profit is shared: investor ${P}, manager ${Q}. Nobody is promised a fixed sum.`, 'The investor bears a money loss, unless the manager was negligent or broke these terms.', 'The money is kept apart from the manager’s own and spent only on what is named above.', 'The manager reports income, costs and the balance once a month.', 'At the end the costs are paid first, then the capital is returned, then the profit is shared.', 'Disputes are first resolved with a mediator whom both trust, then by law.']
      : [`Инвестор: ${x('a')}. Работает: ${x('b')}.`, `Инвестор даёт ${m('ma')} на дело: ${x('what')}.`, `Чистая прибыль делится так: инвестору ${P}, тому, кто работает, ${Q}. Твёрдая сумма никому не обещана.`, 'Денежный убыток несёт инвестор, если тот, кто работает, не был небрежен и не нарушил эти условия.', 'Деньги дела хранятся отдельно от своих и тратятся только на то, что названо выше.', 'Раз в месяц тот, кто работает, показывает доход, расход и остаток.', 'В конце сначала оплачивают расходы, потом возвращают вложенное, потом делят прибыль.', 'Споры сначала решают с посредником, которому верят оба, потом по закону.'];
  } else if (s === 'instal') {
    const p = payments(v.ma, v.mb, v.n), ok = num(v.ma) > 0 && num(v.n) > 0;
    h = E ? 'SALE IN INSTALMENTS' : 'ПРОДАЖА В РАССРОЧКУ';
    l = E ? [`Seller: ${x('a')}. Buyer: ${x('b')}.`, `Goods and their defects: ${x('what')}.`, `The full price is ${m('ma')}. It is final and does not grow.`, `First payment: ${num(v.mb) ? m('mb') : 'none'}.`, ok ? `The rest, ${money(p.rest, cur)}, is paid over ${p.n} months at ${money(p.each, cur)}${p.last !== p.each ? `, the last payment is ${money(p.last, cur)}` : ''}.` : 'The rest is paid over ____ months.', 'There is no penalty or interest for late payment.', 'The goods pass to the buyer on the day of sale. They may be given as a pledge until fully paid.', 'If the buyer is in hardship, the parties agree new dates for the same sum.']
      : [`Продавец: ${x('a')}. Покупатель: ${x('b')}.`, `Товар и его недостатки: ${x('what')}.`, `Вся цена: ${m('ma')}. Она окончательная и не растёт.`, `Первый платёж: ${num(v.mb) ? m('mb') : 'нет'}.`, ok ? `Остаток ${money(p.rest, cur)} платится за ${p.n} мес. по ${money(p.each, cur)}${p.last !== p.each ? `, последний платёж ${money(p.last, cur)}` : ''}.` : 'Остаток платится за ____ мес.', 'Пени и процента за просрочку нет.', 'Товар переходит к покупателю в день продажи. До полной оплаты он может быть в залоге.', 'Если покупателю трудно, стороны назначают новые даты на ту же сумму.'];
  } else {
    h = E ? 'INTEREST-FREE LOAN' : 'ЗАЁМ БЕЗ ПРОЦЕНТА';
    l = E ? [`Lender: ${x('a')}. Borrower: ${x('b')}.`, `Sum: ${m('ma')}.`, `Repay by: ${x('when')}.`, 'Exactly the same sum is repaid, with no interest, penalty or gift by condition.', 'If the borrower is in hardship, the lender gives more time.', `Witnesses: ${x('wit')}.`]
      : [`Даёт: ${x('a')}. Берёт: ${x('b')}.`, `Сумма: ${m('ma')}.`, `Вернуть до: ${x('when')}.`, 'Возвращается ровно та же сумма: без процента, пени и подарков по условию.', 'Если тому, кто взял, трудно, ему дают отсрочку.', `Свидетели: ${x('wit')}.`];
  }
  if (more && !badTerm(s, more)) l.push(more);
  return `${h}\n\n${l.map((t, n) => `${n + 1}. ${t}`).join('\n')}\n\n${E ? 'Date: ____________   Signatures: ____________ / ____________\n\nThis is a draft from Living Muslim. Show it to a lawyer in your country before you sign.' : 'Дата: ____________   Подписи: ____________ / ____________\n\nЭто черновик из Living Muslim. До подписи покажи его юристу в своей стране.'}`;
}

/** Zakat on a business: everything that is counted, minus the debts due now (if the person follows that opinion). */
export function bizZakat({ goods, cash, owed, debts, minus = true }, nisab) {
  const total = Math.max(0, num(goods) + num(cash) + num(owed) - (minus ? num(debts) : 0));
  return { total, due: nisab > 0 && total >= nisab ? total * 0.025 : 0, over: nisab > 0 && total >= nisab };
}

/** Search in a person's own words: «клиент не платит», «взять кредит». */
export function findBiz(q) {
  const low = (s) => s.toLowerCase().replace(/ё/g, 'е');
  const ws = low(q).split(/[^a-zа-я0-9]+/).filter((w) => w.length > 2 && !/^(как|что|для|при|мне|можно|нельзя|ли|the|how|can|for|with|делать)$/.test(w)).map((w) => (w.length > 4 ? w.replace(/[аяоеиыуюьй]+$/, '') : w));
  if (!ws.length) return [];
  const n = (c) => { const x = low(`${c.t[0]} ${c.t[1]} ${c.w}`); return ws.filter((w) => x.includes(w)).length; };
  const l = CARDS.map((c) => [c, n(c)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  return l.filter((x) => x[1] === l[0][1]).map((x) => x[0]);
}
