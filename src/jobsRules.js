// «Работа» (mockup approved by Ильгиз 30.12.2026, /mnt/project-files/jobs/): the professions and the rules of what is shown.
// Shared by the server (api/_jobs.js), the screen (components/JobsPage.tsx) and the tests.
// THE RULES: hide what is plainly not allowed or a cheat, and always say why; mark what scholars or people see differently and
// never decide for them; about prayer, hijab and hours say only what the ad itself says. Pairs are [RU, EN].

export const JOBS_PATH = '/jobs';

/** The groups of the list «Что умеешь» (mockup approved 01.01.2027, /mnt/project-files/jobs/v2/). */
export const GROUPS = [['build', 'Стройка и ремонт', 'Building and repair'], ['metal', 'Завод и металл', 'Factory and metal'], ['move', 'Транспорт и склад', 'Transport and warehouse'], ['food', 'Кухня', 'Kitchen'], ['home', 'Дом, уход, дети', 'Home, care, children'], ['craft', 'Красота и шитьё', 'Beauty and sewing'], ['shop', 'Магазин и охрана', 'Shop and security'], ['land', 'Сад и ферма', 'Garden and farm'], ['desk', 'За компьютером и с людьми', 'At a computer and with people']];

/**
 * Professions. re: how an ad (English) or a person (Russian or English) names it; hand: work with the hands, looked for on
 * site; isco: the codes ISCO-08 of the state bases (Czechia), a beginning is enough; up: a wider one that also shows
 * these ads («Водитель, любой транспорт»). How Sweden, Norway, Belgium and Latvia name them: api/_jobwords.js.
 */
export const CATS = [
  { id: 'builder', g: 'build', hand: 1, n: ['Строитель, любая стройка', 'Builder, any site work'], isco: ['7111', '7119', '931'], re: /bricklay|construction (worker|labou?rer)|labou?rer|handyman|строител|стройк|разнорабоч|подсобник|отделочн/i },
  { id: 'plumber', g: 'build', hand: 1, n: ['Сантехник', 'Plumber'], isco: ['71261', '71262', '71263', '71264', '71265'], re: /plumb|pipe ?fitter|сантехник|водопровод|отоплен|труб[аыу]?(?![а-я])|трубопровод/i },
  { id: 'electrician', g: 'build', hand: 1, n: ['Электрик', 'Electrician'], isco: ['7411', '7412', '7413'], re: /electrician|электрик|электромонт|проводк/i },
  { id: 'carpenter', g: 'build', hand: 1, up: 'builder', n: ['Плотник', 'Carpenter'], isco: ['7115'], re: /carpenter|плотник/i },
  { id: 'mason', g: 'build', hand: 1, up: 'builder', n: ['Каменщик', 'Bricklayer'], isco: ['7112', '7113'], re: /bricklay|\bmason\b|stonemason|каменщик|кирпич|кладк/i },
  { id: 'tiler', g: 'build', hand: 1, up: 'builder', n: ['Плиточник, полы', 'Tiler, floors'], isco: ['7122'], re: /\btiler\b|floor (layer|fitter)|flooring|плиточник|плитк|укладк\S* пол|ламинат|паркет/i },
  { id: 'roofer', g: 'build', hand: 1, up: 'builder', n: ['Кровельщик', 'Roofer'], isco: ['7121'], re: /roofer|roofing|кровельщик|кровл|крыш[аиуе]/i },
  { id: 'plaster', g: 'build', hand: 1, up: 'builder', n: ['Штукатур, гипсокартон', 'Plasterer, drywall'], isco: ['7123', '7124'], re: /plasterer|drywall|dry ?lin|insulation (worker|installer)|штукатур|гипсокартон|утеплен/i },
  { id: 'concrete', g: 'build', hand: 1, up: 'builder', n: ['Бетонщик, арматурщик', 'Concrete worker'], isco: ['7114'], re: /concrete (worker|finisher)|steel fixer|rebar|formwork|бетонщик|арматурщик|опалубк/i },
  { id: 'painter', g: 'build', hand: 1, n: ['Маляр', 'Painter'], isco: ['7131', '7132'], re: /house painter|painter and|\bpainter\b|маляр|покраск|обои|обоев/i },
  { id: 'hvac', g: 'build', hand: 1, n: ['Вентиляция, кондиционеры', 'Ventilation, air conditioning'], isco: ['7127'], re: /\bhvac\b|air conditioning|refrigeration|ventilation (fitter|technician|installer)|кондиционер|вентиляц|холодильщик/i },
  { id: 'window', g: 'build', hand: 1, n: ['Окна, двери, стекло', 'Windows, doors, glass'], isco: ['7125'], re: /glazier|window (fitter|installer)|door (fitter|installer)|стекольщик|установ\S* (окон|двер)|монтаж\S* (окон|двер)/i },
  { id: 'digger', g: 'build', hand: 1, n: ['Экскаваторщик, крановщик', 'Excavator, crane operator'], isco: ['8342', '8343'], re: /excavator|crane (operator|driver)|bulldozer|heavy equipment|экскаватор|крановщик|бульдозер|спецтехник/i },

  { id: 'welder', g: 'metal', hand: 1, n: ['Сварщик', 'Welder'], isco: ['7212'], re: /welder|welding|сварщик|сварк|(^|[^а-я])варю/i },
  { id: 'fitter', g: 'metal', hand: 1, n: ['Слесарь, монтажник', 'Fitter, metalworker'], isco: ['7214', '7222', '7233', '71266'], re: /\bfitter\b|metalworker|millwright|maintenance (mechanic|technician)|слесарь(?!-сант)|монтажник|металлоконструкц|наладчик/i },
  { id: 'cnc', g: 'metal', hand: 1, n: ['Токарь, фрезеровщик, ЧПУ', 'Turner, CNC operator'], isco: ['7223', '7224'], re: /\bcnc\b|machinist|\bturner\b|milling|токар|фрезер|чпу|станочник/i },
  { id: 'sheet', g: 'metal', hand: 1, n: ['Жестянщик', 'Sheet-metal worker'], isco: ['7213', '71267'], re: /sheet[- ]metal|жестянщик|листов\S* металл/i },
  { id: 'joiner', g: 'metal', hand: 1, n: ['Столяр, мебельщик', 'Joiner, furniture maker'], isco: ['7522', '7523'], re: /joiner|cabinet ?maker|furniture (maker|assembler)|столяр|мебел/i },
  { id: 'assembler', g: 'metal', hand: 1, n: ['Сборщик на заводе', 'Assembler'], isco: ['821'], re: /assembler|assembly (worker|line|operator)|сборщик|сборк/i },
  { id: 'operator', g: 'metal', hand: 1, n: ['Оператор линии, рабочий завода', 'Machine operator, factory worker'], isco: ['81', '9329'], re: /(machine|production|line|process|plant) operator|factory worker|production worker|завод|фабрик|оператор (лини|станк|производств)|производств/i },

  { id: 'driver', g: 'move', hand: 1, n: ['Водитель, любой транспорт', 'Driver, any vehicle'], isco: ['8322', '8321'], re: /\bdriver\b|chauffeur|водител|шофер|шофёр|вожу/i },
  { id: 'truck', g: 'move', hand: 1, up: 'driver', n: ['Дальнобойщик, грузовик', 'Lorry driver'], isco: ['8332'], re: /(truck|lorry|hgv|cdl|long[- ]haul) driver|\bhgv\b|дальнобойщик|грузовик|категори\S* (с|c|се|ce)(?![а-яa-z])|\bфур[аыу]/i },
  { id: 'bus', g: 'move', hand: 1, up: 'driver', n: ['Водитель автобуса', 'Bus driver'], isco: ['8331'], re: /\bbus driver|tram driver|автобус|трамва/i },
  { id: 'courier', g: 'move', hand: 1, n: ['Курьер', 'Courier'], isco: ['9621', '9331', '4412'], re: /courier|delivery (driver|rider|person)|postman|курьер|доставк|почтальон/i },
  { id: 'warehouse', g: 'move', hand: 1, n: ['Склад, любая работа', 'Warehouse, any work'], isco: ['4321', '9333'], re: /warehouse|picker|stock ?keeper|склад|комплектовщик|кладовщик|грузчик/i },
  { id: 'forklift', g: 'move', hand: 1, up: 'warehouse', n: ['Водитель погрузчика', 'Forklift driver'], isco: ['8344'], re: /forklift|reach truck|погрузчик|карщик/i },
  { id: 'packer', g: 'move', hand: 1, up: 'warehouse', n: ['Упаковщик', 'Packer'], isco: ['9321', '8183'], re: /\bpacker\b|packaging (worker|operator)|упаковщик|упаковк|фасовщик/i },
  { id: 'mechanic', g: 'move', hand: 1, n: ['Автомеханик', 'Car mechanic'], isco: ['7231'], re: /(car|auto|vehicle|motor|truck|diesel) ?mechanic|^mechanic|car repair|автомеханик|автослесар|автосервис|автоэлектрик|шиномонтаж|ремонт\S* (авто|машин)/i },
  { id: 'body', g: 'move', hand: 1, n: ['Кузовной ремонт, автомаляр', 'Car body repair, car painter'], isco: [], re: /body ?shop|car (body|painter)|panel beater|кузов|автомаляр|рихтов/i },

  { id: 'cook', g: 'food', hand: 1, n: ['Повар', 'Cook'], isco: ['5120', '3434'], re: /\bcook\b|\bchef\b|повар|готовлю/i },
  { id: 'baker', g: 'food', hand: 1, n: ['Пекарь, кондитер', 'Baker, confectioner'], isco: ['7512'], re: /\bbaker\b|bakery|pastry|confection|пекар|кондитер|выпечк/i },
  { id: 'kitchen', g: 'food', hand: 1, n: ['Помощник на кухне', 'Kitchen helper'], isco: ['941'], re: /kitchen (help|assist|porter|hand|staff)|dishwasher|помощник\S* (на кухн|повар)|мойщи\S* посуд|посудомо|кухонн|(на|в) кухн/i },
  { id: 'waiter', g: 'food', hand: 1, n: ['Официант', 'Waiter'], isco: ['5131'], re: /\bwaiter|waitress|официант/i },
  { id: 'butcher', g: 'food', hand: 1, n: ['Мясник, обвальщик', 'Butcher'], isco: ['7511'], re: /butcher|meat cutter|мясник|обвальщик|разделк\S* мяс/i },
  { id: 'foodfab', g: 'food', hand: 1, n: ['Пищевое производство', 'Food production'], isco: ['816'], re: /food (production|processing|factory)|пищев\S* производств|(молочн|рыбн|консервн)\S* (завод|цех|комбинат)/i },

  { id: 'cleaner', g: 'home', hand: 1, n: ['Уборка', 'Cleaner'], isco: ['9112', '9111', '9122', '9123', '9129', '7133'], re: /\bcleaner\b|cleaning (lady|staff|operative)|janitor|уборщ|уборк|клинин/i },
  { id: 'maid', g: 'home', hand: 1, n: ['Горничная, домработница', 'Housekeeper, room attendant'], isco: ['9111', '5152', '5151'], re: /housekeep|chambermaid|room attendant|горничн|домработниц|экономк/i },
  { id: 'laundry', g: 'home', hand: 1, n: ['Прачечная, глажка', 'Laundry, ironing'], isco: ['8157', '9121'], re: /laundry|ironing|прачечн|глажк|гладильщ|химчистк/i },
  { id: 'carer', g: 'home', hand: 1, n: ['Сиделка, уход', 'Carer'], isco: ['532'], re: /caregiver|\bcarer\b|care (assistant|worker)|nursing assistant|сиделк|уход за|санитар/i },
  { id: 'nanny', g: 'home', hand: 1, n: ['Няня, воспитатель', 'Nanny, childcare'], isco: ['5311', '5312', '2342'], re: /nanny|childcare|kindergarten|babysit|нян|воспитател|детск\S* сад/i },
  { id: 'caretaker', g: 'home', hand: 1, n: ['Смотритель дома, дворник', 'Caretaker, yard keeper'], isco: ['5153', '9613', '9622'], re: /caretaker|concierge|street sweeper|дворник|смотритель|консьерж|мастер на час|мелк\S* ремонт/i },

  { id: 'tailor', g: 'craft', hand: 1, n: ['Швея, портной', 'Tailor'], isco: ['7531', '7532', '7533', '8153'], re: /tailor\b|seamstress|sewing|швея|швеи|портн|шить|шью/i },
  { id: 'hair', g: 'craft', hand: 1, n: ['Парикмахер, барбер', 'Hairdresser, barber'], isco: ['5141'], re: /hairdresser|hair stylist|\bbarber\b|парикмахер|барбер|стриж|стригу/i },
  { id: 'beauty', g: 'craft', hand: 1, n: ['Маникюр, косметолог', 'Nails, beautician'], isco: ['5142'], re: /beautician|nail (technician|artist)|manicur|make-?up artist|маникюр|косметолог|визажист|бров/i },
  { id: 'shoes', g: 'craft', hand: 1, n: ['Обувщик, кожа', 'Shoemaker, leather'], isco: ['7535', '7536', '8156'], re: /shoe ?maker|cobbler|leather (worker|craft)|обувщик|сапожник|кож\S* (издел|мастер)/i },

  { id: 'seller', g: 'shop', hand: 1, n: ['Продавец, кассир', 'Shop assistant, cashier'], isco: ['5223', '5230', '5221', '5222', '5211', '5212', '5249', '5246'], re: /shop assistant|store (associate|assistant)|cashier|retail (assistant|associate)|продавец|продавц|продавщиц|кассир/i },
  { id: 'shelf', g: 'shop', hand: 1, n: ['Выкладка товара', 'Shelf stacker'], isco: ['9334'], re: /shelf (stacker|filler)|merchandiser|выкладк|мерчендайз/i },
  { id: 'guard', g: 'shop', hand: 1, n: ['Охранник', 'Security guard'], isco: ['5414'], re: /security (guard|officer)|охранник|(^|[^а-я])охран[аеуы](?![а-я])|сторож/i },

  { id: 'gardener', g: 'land', hand: 1, n: ['Садовник, озеленение', 'Gardener, landscaping'], isco: ['6113', '9214'], re: /gardener|landscap(er|ing)|садовник|озеленен|ландшафт/i },
  { id: 'farm', g: 'land', hand: 1, n: ['Работа на ферме, урожай', 'Farm work, harvest'], isco: ['6111', '6112', '6114', '612', '613', '9211', '9212', '9213', '8341'], re: /farm ?(worker|hand|labou?rer)|harvest|greenhouse|tractor driver|ферм[аеуы]|сбор\S* (урожа|ягод|фрукт|овощ)|тепли[цч]|тракторист|доярк|животновод/i },
  { id: 'forest', g: 'land', hand: 1, n: ['Лес, вальщик', 'Forestry'], isco: ['621', '9215'], re: /forestry|lumberjack|logger|лесоруб|вальщик|лесник/i },

  { id: 'data', g: 'desk', n: ['Разметка данных для ИИ', 'Data labelling for AI'], re: /annotat|ads quality|quality rater|\brater\b|data label|ai train(er|ing)|разметк|асессор/i },
  { id: 'design', g: 'desk', n: ['Дизайн', 'Design'], no: /\b(chip|electronic|electrical|mechanical|cad|instructional|automotive|structural|circuit|civil|systems?|process|hardware) design/i, isco: ['2166', '2163', '3432'], re: /design(?!ated)|illustrat|\bui\b(?!.*lingu)|\bux\b|motion graphic|video edit|дизайн|иллюстрат|фигма|монтаж видео|график/i },
  { id: 'dev', g: 'desk', n: ['Программирование', 'Programming'], isco: ['251', '252', '351'], re: /develop(er|ment)(?!.*business)|software|engineer|programm|devops|frontend|backend|full.?stack|python|javascript|react|\bqa\b|data scien|machine learning|программ|разработ|сайт|тестировщ|верстк|вёрстк/i },
  { id: 'tester', g: 'desk', up: 'dev', n: ['Тестировщик', 'Software tester'], re: /\bqa\b|quality assurance|software test|test (engineer|automation)|тестировщ|тестирован/i },
  { id: 'video', g: 'desk', up: 'design', n: ['Монтаж видео', 'Video editing'], re: /video (edit|produc)|motion graphic|animator|видеомонтаж|монтаж видео|монтирую/i },
  { id: 'marketing', g: 'desk', n: ['Маркетинг', 'Marketing'], isco: ['2431', '2432'], re: /marketing|\bseo\b|social media|\bsmm\b|growth|brand|community manager|маркет|смм|реклам|таргет/i },
  { id: 'texts', g: 'desk', n: ['Тексты и переводы', 'Writing, translation'], isco: ['2641', '2642', '2643'], re: /writer|writing|editor\b|copywrit|content|translat|locali[sz]ation|linguist|transcri|interpreter|тексты|копирайт|перевод|редактор|журналист/i },
  { id: 'support', g: 'desk', n: ['Поддержка клиентов', 'Customer support'], isco: ['4222', '4225', '3512'], re: /customer (support|service|success|experience|care)|help ?desk|technical support|support (agent|specialist|representative)|call cent|поддержк|оператор|колл-центр|клиент/i },
  { id: 'admin', g: 'desk', n: ['Ассистент, офис', 'Assistant, office'], isco: ['411', '412', '3343', '4416'], re: /assistant|administrat|data entry|office manager|operations|project manage|recruit|human resources|\bhr\b|coordinator|ассистент|секретар|администрат|офис|менеджер проект|кадр/i },
  { id: 'hr', g: 'desk', up: 'admin', n: ['Кадры, подбор людей', 'HR, recruiting'], isco: ['2423', '3333'], re: /recruit|human resources|\bhr\b|talent acquisition|кадр|рекрут|подбор персонал/i },
  { id: 'engineer', g: 'desk', n: ['Инженер, чертежи', 'Engineer, drawings'], isco: ['214', '215', '311'], re: /(civil|structural|mechanical|electrical|process|industrial|construction|design|project) engineer|\bcad\b|autocad|draftsman|инженер|чертёж|чертеж|проектировщик/i },
  { id: 'sales', g: 'desk', n: ['Продажи', 'Sales'], isco: ['3322', '2433', '2434', '3321'], re: /\bsales\b|account (executive|manager)|business develop|продаж|продавец|продавц/i },
  { id: 'finance', g: 'desk', n: ['Бухгалтерия', 'Accounting'], isco: ['2411', '3313', '431', '2412'], re: /account(ant|ing)|bookkeep|finance|payroll|auditor|controller|бухгалт|финанс|аудит/i },
  { id: 'teach', g: 'desk', n: ['Преподавание', 'Teaching'], isco: ['231', '232', '233', '234', '235', '5312'], re: /teach|tutor|instructor|curriculum|lecturer|\bcoach\b|учител|препода|репетитор|обучен/i },
  { id: 'health', g: 'desk', n: ['Медицина', 'Health'], isco: ['221', '222', '226', '322', '321', '325', '2635'], re: /nurse|physician|medical|therap|clinical|pharmac|dentist|psycholog|врач|медсестр|медицин|фармац|психолог/i },
];
export const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));

/** `no` is taken out first. Not a lookbehind in `re`: an iPhone older than 16.4 would not open the whole app because of one. */
const has = (x, t) => x.re.test(x.no ? t.replace(x.no, ' ') : t);

/** What a person can do, from his own words or an ad's title: ids of CATS. */
export const catsOf = (t) => CATS.filter((c) => has(c, String(t || ''))).map((c) => c.id);
/** With the wider ones: an ad for a bus driver is also for «Водитель, любой транспорт». */
export const withUp = (l) => [...new Set(l.flatMap((c) => (CAT[c]?.up ? [c, CAT[c].up] : [c])))];
/** The professions of a code ISCO-08 («8332» → truck, driver). */
export const catsOfIsco = (code) => { const k = String(code || '').replace(/\D/g, '').replace(/^7126$/, '71261'); return k.length < 4 ? [] : withUp(CATS.filter((c) => c.isco?.some((x) => k.startsWith(x))).map((c) => c.id)); };
/** Found in the list «Что умеешь» by any word: «варю трубы» → welder, plumber. */
export const findCats = (q) => { const t = String(q || '').trim().toLowerCase(); if (!t) return []; const by = new Set(catsOf(t)); return CATS.filter((c) => by.has(c.id) || c.n.some((n) => n.toLowerCase().split(/[\s,]+/).some((w) => w.startsWith(t)))).map((c) => c.id); };

/** The categories of a remote ad: by its title first, by the platform's own category if the title says nothing. */
export function catsOfAd(title, extra = '') {
  const a = catsOf(title);
  // «Sales Engineer», «Marketing Designer»: at most two, the more exact one is enough
  return withUp((a.length ? a : catsOf(extra)).slice(0, 3));
}

/** Hidden, with the reason. w: where to look: 'job' = title, company and the first lines, 'all' = the whole text. */
export const HIDE = [
  { id: 'alcohol', n: ['алкоголь', 'alcohol'], w: 'job', re: /\b(brewery|breweries|winery|distiller(y|ies)|wine (bar|shop|estate|merchant)|whisk(e)?y|vodka|craft beer|beer (brand|company)|liquor|bartender|barista and bar|sommelier|nightclub|cocktail|bryggeri|vinbar|bartender|systembolaget|vinmonopolet|ølutsalg|nattklubb|brasseur|caviste|sommelier|boissons alcoolis\S*|alcoholic beverages?|spirits (brand|company|industry))\b|pivovar(?!sk\S{1,2}\.? (č|\d))|(^|[^s])vinař(?!ic)|\bbarman(?!i a příb)|palírn|lihovar(?!sk)|alkohol|alus darīt|bārmen|алкогол|пивовар|винодел|бармен|сомелье|ночн\S* клуб|кальянн/i },
  { id: 'gambling', n: ['азартные игры', 'gambling'], w: 'job', re: /\b(casino|kasino|i-?gaming|gambling|betting|sportsbook|poker|bookmaker|lottery|slot games?|prediction markets?)\b|\bherna\b|sázkov|hazard|kazino|azartsp|казино|букмекер|ставк\S* на спорт|азартн|лотере|покер/i },
  { id: 'adult', n: ['контент 18+ и «ИИ-подруги»', 'adult content and “AI companions”'], w: 'job', re: /\b(adult (content|entertainment|industry|industries|site|platform)|onlyfans|porn\w*|nsfw|escort|cam ?girls?|webcam model|erotic|ai (companion(ship|s)?|girlfriend)|striptease)\b|эротик|порно|вебкам|для взрослых 18|стриптиз|эскорт/i },
  { id: 'dating', n: ['приложение для знакомств', 'a dating app'], w: 'job', re: /\b(dating|hook-?up)[ -](apps?|sites?|platforms?|services?|company|industry)\b|сервис\S* знакомств|приложени\S* для знакомств|сайт\S* знакомств/i },
  { id: 'interest', n: ['кредиты под процент', 'loans with interest'], w: 'job', re: /\b(payday loans?|instant loans?|personal loans?|consumer (lending|credit|loans?)|mortgage (lender|broker|loan|advisor|officer|processor|underwriter)|loan (officer|processor|originat\w*|advisor|servicing)|lending (platform|company|marketplace|firm|solutions?)|digital lender|buy now,? pay later|bnpl|credit cards? (company|issuer|sales)|debt collect\w*|kreditt?rådgiv\w*|bolånerådgiv\w*|cr[ée]dits? (hypoth\S*|[àa] la consommation))\b|hypoték|hypotečn|úvěrov|(poskyt|prodej|nebankovní|rychl)\S* půjč|микрозайм|микрокредит|ипотечн|кредитн\S* (специалист|менеджер|эксперт|карт)|коллектор|займ/i },
  { id: 'pork', n: ['свинина', 'pork'], w: 'job', re: /\b(pork|bacon|pig (farm|slaughter)|hog farm|swine|grisfarm|grisuppfödning|svinegård|svinrøkter|griseproduktion|smågris\w*|slaktsvin\w*|suggor|porcher\w*|porcin\w*)\b|vepřín|prasat|prasnic|cūk(u|kop)|свинин|свиноферм|свинокомплекс/i },
  { id: 'tobacco', n: ['табак и вейпы', 'tobacco and vapes'], w: 'job', re: /\b(tobacco|cigarettes?|vape shop|vaping|e-?cigarettes?|cannabis|marijuana|dispensary|snus|tabac)\b|tabák|trafik[ay]\b|табак|сигарет|вейп|каннабис/i },
  { id: 'fake', n: ['накрутка и поддельные отзывы', 'boosting and fake reviews'], w: 'all', re: /\b(write|post|leave|create) (fake|positive) reviews\b|\bfake (reviews|accounts|followers)\b|\bbuy (followers|likes)\b|\b(like|subscribe|follow) (videos|channels|pages) (and|to) (earn|get paid)\b|накрут|фейков\S* отзыв|положительн\S* отзыв\S* (за|написа)|лайки за деньги|ставить лайки/i },
  { id: 'scam', n: ['признаки обмана', 'signs of a scam'], w: 'all', re: /\b(pay|send|transfer|deposit) (us )?(a |an |the )?(small |refundable |initial )?(registration|training|starter|processing|application|activation|security) (fee|deposit|kit)\b|\b(upfront|refundable) (deposit|payment|fee) (is |of |required|from (you|candidates))\b|\bcontact (us |me |our \w+ )?(on|via|through) (telegram|whatsapp) (only|to (start|apply))\b|\b(earn|make) \$?\d[\d,]* (a|per|every) (day|week) (from home|without|no experience)\b|\bpackage reshipping\b|\breceive (payments|money) (to|into|through) your (own |personal )?(bank )?account\b|предоплат|внести (залог|депозит)|оплатить (обучение|регистрац|стартов|страхов)|страхов\S* (взнос|депозит)|код из (смс|sms)|пришл\S* (код|паспорт|фото карт)|перевод\S* на (ваш\S*|свою|твою) карт|дроп(ы|пер| )|закладк/i },
];

/** Marked, never hidden (title: looked for only in the title and the company): people should ask someone who knows. */
export const DOUBT = [
  { id: 'insurance', n: ['Страхование: учёные говорят о нём по-разному', 'Insurance: scholars differ about it'], no: /(\b(health|medical|dental|life|vision|liability|social|travel)|,) insurance/gi, re: /\b(insurance|insurtech|assurances?|försäkring\w*|forsikring\w*)\b(?! (is|coverage|benefits?|plan|included|package|allowance|premiums? (paid|covered)))|pojišť|apdrošin|страхов(ан|ая комп)/i },
  { id: 'bank', n: ['Банк или финансы: спроси, есть ли в работе проценты', 'Bank or finance: ask whether the work involves interest'], re: /\b(bank|banks|banking|fintech|lending|lender|credit union|mortgage|bankrådgiv\w*|sparebank\w*|banque|banka|bankovní)\b|банк(?!ет)|финтех/i },
  { id: 'crypto', n: ['Криптовалюта и торговля: спроси знающего', 'Crypto and trading: ask someone who knows'], re: /\b(crypto\w*|web3|blockchain|defi|forex|day trading|trading (platform|firm)|memecoin)\b|крипт|форекс|трейд/i },
  { id: 'music', n: ['Музыка и развлечения: спроси знающего', 'Music and entertainment: ask someone who knows'], re: /\b(music (label|streaming|producer|industry|teacher|platform)|record label|film studio|festival)\b|музык|шоу-бизнес/i },
  { id: 'bar', title: 1, n: ['Кухня или зал: спроси, нужно ли работать с алкоголем и свининой', 'Kitchen or service: ask whether you would handle alcohol or pork'], re: /\b(pub|gastropub|bar|kock|kokk|restaurang\w*|restaurant\w*|servitör\w*|servitris\w*|servitør\w*|chef(?!\S* (d['’]|de (chantier|projet|service|cour)))|waiter|waitress|kökschef|kjøkkensjef|kjøkken\w*|köksbiträde|boucher\w*|cuisinier\w*|chef de partie|serveu\w*|slager|butcher)\b|kuchař|číšní|servírk|řezní|pavār|viesmīl|miesniek|повар|официант/i },
];

const plain = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/([a-zåäöøæа-я][.!?])([A-ZÅÄÖØÆА-Я][a-zåäöøæа-я])/g, '$1 $2').replace(/\s+/g, ' ').trim();
export { plain as jobText };

/** What the ad says by itself about prayer, headscarf and hours. Never a guess. */
export function saysOf(text) {
  const t = String(text || '');
  return {
    pray: /\b(prayer (room|break|time|space|facilit)|place to pray|time (off )?for prayers?|bönerum|bønnerom)\b|намаз|молельн|комнат\S* для молитв/i.test(t),
    hijab: /\b(hijab|headscar(f|ves)|head covering)\b|хиджаб|в платке/i.test(t),
    flex: /\b(flexible (working |work )?(hours|schedule|time|working)|flexi-?time|set your own (hours|schedule)|choose your own hours|own schedule|async(hronous)?(ly)?|flextid|fleksitid)\b|гибк\S* график|свободн\S* график/i.test(t),
    part: /\bpart[- ]time\b|\bdeltid\b|неполн\S* (день|занятость)|частичн\S* занятость/i.test(t),
  };
}

/** {hide: id | '', doubt: id[]} of one ad. `head` = title, company and category; `text` = the whole ad. */
export function judge(head, text) {
  const all = plain(text), job = `${head} ${all.slice(0, 420)}`;
  const h = HIDE.find((x) => x.re.test(x.w === 'all' ? `${head} ${all}` : job));
  return { hide: h ? h.id : '', doubt: DOUBT.filter((x) => has(x, x.title ? head : job)).map((x) => x.id) };
}
export const HIDE_N = Object.fromEntries(HIDE.map((x) => [x.id, x.n]));
export const DOUBT_N = Object.fromEntries(DOUBT.map((x) => [x.id, x.n]));

/** thin: gives the name of the job and a few facts, not the text. upd: its date is of the last change, not of the first day. */
/** The platforms, for the credits on the screen and for the server. where: remote work, or a country's own ads. */
export const SRC = {
  himalayas: { n: 'Himalayas', home: 'https://himalayas.app', where: 'remote' },
  jobicy: { n: 'Jobicy', home: 'https://jobicy.com', where: 'remote' },
  wwr: { n: 'We Work Remotely', home: 'https://weworkremotely.com', where: 'remote' },
  remoteok: { n: 'Remote OK', home: 'https://remoteok.com', where: 'remote' },
  fourday: { n: '4 Day Week', home: 'https://4dayweek.io', where: 'remote' },
  remotive: { n: 'Remotive', home: 'https://remotive.com', where: 'remote' },
  se: { n: 'Platsbanken', home: 'https://arbetsformedlingen.se/platsbanken', where: 'se' },
  be: { n: 'Le Forem', home: 'https://www.leforem.be/recherche-offres', where: 'be', thin: 1 },
  cz: { n: 'Úřad práce ČR', home: 'https://up.gov.cz/volna-mista-v-cr', where: 'cz', upd: 1 },
  lv: { n: 'NVA', home: 'https://cvvp.nva.gov.lv', where: 'lv', thin: 1, upd: 1 },
  // a company's own site, found by the nightly round of the helper (api/_jobsRound.js): its country is the person's own
  site: { n: 'Сайт компании', home: 'https://living-muslim.app', where: 'own', off: 1, thin: 1 },
  no: { n: 'arbeidsplassen.no', home: 'https://arbeidsplassen.nav.no', where: 'no', off: 1, thin: 1 },
};
/** The ones people see now; off: waits for a permanent key. */
export const SHOWN = Object.values(SRC).filter((x) => !x.off);
/** Countries with their own ads now. */
export const LANDS = { be: ['Бельгия', 'Belgium'], cz: ['Чехия', 'Czechia'], lv: ['Латвия', 'Latvia'], se: ['Швеция', 'Sweden'] };
/** Being connected: a person can ask to be told here when the ads come. */
export const SOON = { lt: ['Литва', 'Lithuania'], de: ['Германия', 'Germany'], nl: ['Нидерланды', 'Netherlands'], gb: ['Великобритания', 'United Kingdom'], no: ['Норвегия', 'Norway'], dk: ['Дания', 'Denmark'], fi: ['Финляндия', 'Finland'], fr: ['Франция', 'France'], pl: ['Польша', 'Poland'], at: ['Австрия', 'Austria'] };

/**
 * «Поделиться» one vacancy (01.01.2027): /jobs/app?v=<id>&w=<profession>&u=<its page at the platform>. The link carries only where to look; the
 * words come from our own lists, so nobody can make our page say something else. null: not such a link. q: the lists to look in.
 */
export function sharedAd(get) {
  const id = String(get('v') || ''), s = id.split(':')[0], w = String(get('w') || ''), u = String(get('u') || '');
  if (!Object.hasOwn(SRC, s) || SRC[s].off || !/^[a-z]+:[\w.~%/-]{1,200}$/.test(id)) return null;
  const cat = Object.hasOwn(CAT, w) ? w : '', where = SRC[s].where;
  const list = s === 'remotive' ? 'set=slow' : where === 'remote' ? 'set=remote' : where === 'lv' ? 'set=lv' : cat ? `set=${where}&cat=${cat}` : '';
  let url = '';
  try { const x = new URL(u), h = new URL(SRC[s].home).hostname.replace(/^www\./, ''); if (x.protocol === 'https:' && !x.username && (x.hostname === h || x.hostname.endsWith(`.${h}`))) url = x.href; } catch { /* without it */ }
  return { id, s, cat, url, q: [...(list ? [list] : []), ...(s === 'se' || s === 'be' ? [] : ['set=circle'])] };
}

export const landName = (c) => LANDS[c] || SOON[c] || [c, c];

/** Can a person from country `cc` (ISO 2) take a remote job with this place text? null = the ad does not say clearly. */
const EU = 'at be bg hr cy cz dk ee fi fr de gr hu ie it lv lt lu mt nl pl pt ro sk si es se';
const EUROPE = `${EU} gb no ch is ua rs al ba mk md tr`;
const NAMES = {
  nl: 'netherlands|holland', de: 'germany', gb: 'united kingdom|\\buk\\b|england|great britain', fr: 'france', be: 'belgium', es: 'spain', it: 'italy', pt: 'portugal', pl: 'poland', bg: 'bulgaria', ro: 'romania', se: 'sweden', no: 'norway', dk: 'denmark', fi: 'finland', at: 'austria', ch: 'switzerland', ie: 'ireland', cz: 'czech', gr: 'greece', hu: 'hungary', us: 'united states|\\busa?\\b|u\\.s\\.', ca: 'canada', tr: 'turk|türkiye', ae: 'emirates|\\buae\\b|dubai', sa: 'saudi', ru: 'russia', kz: 'kazakhstan', uz: 'uzbekistan', kg: 'kyrgyz', tj: 'tajikistan', az: 'azerbaijan', ge: 'georgia', am: 'armenia', by: 'belarus', ua: 'ukraine', eg: 'egypt', ma: 'morocco', id: 'indonesia', my: 'malaysia', pk: 'pakistan', in: '\\bindia\\b', bd: 'bangladesh', ng: 'nigeria', za: 'south africa', au: 'australia', jo: 'jordan', qa: 'qatar', kw: 'kuwait', dz: 'algeria', tn: 'tunisia', br: 'brazil',
};
const RE_N = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [k, new RegExp(v, 'i')]));
export function fits(place, cc) {
  const p = String(place || '').toLowerCase();
  if (!p || /worldwide|anywhere|global|all countries|any country/.test(p)) return true;
  if (!cc || cc === 'xx') return null;
  if (RE_N[cc]?.test(p)) return true;
  if (/\bemea\b/.test(p) && (EUROPE.includes(cc) || /^(ae|sa|eg|ma|jo|qa|kw|dz|tn|ng|za)$/.test(cc))) return true;
  if (/\beurope(?!an union)|\beu\b|european/.test(p)) return EUROPE.split(' ').includes(cc);
  if (/\basia\b|\bapac\b/.test(p) && /^(kz|uz|kg|tj|az|id|my|pk|in|bd|ae|sa|qa|kw|jo)$/.test(cc)) return true;
  if (/\bafrica\b/.test(p) && /^(eg|ma|dz|tn|ng|za)$/.test(cc)) return true;
  return false;
}
/** The countries of the form. */
export const HOMES = [['nl', 'Нидерланды', 'Netherlands'], ['de', 'Германия', 'Germany'], ['gb', 'Великобритания', 'United Kingdom'], ['se', 'Швеция', 'Sweden'], ['no', 'Норвегия', 'Norway'], ['bg', 'Болгария', 'Bulgaria'], ['fr', 'Франция', 'France'], ['be', 'Бельгия', 'Belgium'], ['es', 'Испания', 'Spain'], ['it', 'Италия', 'Italy'], ['pl', 'Польша', 'Poland'], ['at', 'Австрия', 'Austria'], ['dk', 'Дания', 'Denmark'], ['fi', 'Финляндия', 'Finland'], ['tr', 'Турция', 'Türkiye'], ['ru', 'Россия', 'Russia'], ['kz', 'Казахстан', 'Kazakhstan'], ['uz', 'Узбекистан', 'Uzbekistan'], ['kg', 'Киргизия', 'Kyrgyzstan'], ['tj', 'Таджикистан', 'Tajikistan'], ['az', 'Азербайджан', 'Azerbaijan'], ['ua', 'Украина', 'Ukraine'], ['ae', 'ОАЭ', 'UAE'], ['sa', 'Саудовская Аравия', 'Saudi Arabia'], ['eg', 'Египет', 'Egypt'], ['ma', 'Марокко', 'Morocco'], ['id', 'Индонезия', 'Indonesia'], ['my', 'Малайзия', 'Malaysia'], ['pk', 'Пакистан', 'Pakistan'], ['in', 'Индия', 'India'], ['us', 'США', 'USA'], ['ca', 'Канада', 'Canada'], ['xx', 'Другая страна', 'Another country']];

/** How to ask about prayer, in the language of the ad. */
export const ASK_PRAY = {
  en: 'I need about 10 minutes in the afternoon for prayer. Would that fit your schedule?',
  fr: "J'ai besoin d'environ 10 minutes l'après-midi pour la prière. Est-ce compatible avec vos horaires ?",
  cs: 'Odpoledne potřebuji asi 10 minut na modlitbu. Šlo by to s vaší pracovní dobou?',
  lt: 'Po pietų man reikia apie 10 minučių maldai. Ar tai derėtų su jūsų darbo grafiku?',
  lv: 'Pēcpusdienā man vajag apmēram 10 minūtes lūgšanai. Vai tas der jūsu darba grafikam?',
  sv: 'Jag behöver ungefär 10 minuter på eftermiddagen för bön. Går det ihop med ert schema?',
  no: 'Jeg trenger omtrent 10 minutter på ettermiddagen til bønn. Passer det med arbeidstiden deres?',
  ru: 'Мне нужно около 10 минут днём на молитву. Удобно ли это при вашем графике?',
};

/** The languages of the form, the most needed first; re: how a title asks for one («German to French Linguist»). */
export const LANGS = [
  ['ru', 'Русский', 'Russian', /\brussian\b|русск/i],
  ['en', 'Английский', 'English', /$^/],
  ['ar', 'Арабский', 'Arabic', /\barabic\b/i],
  ['tr', 'Турецкий', 'Turkish', /\bturkish\b/i],
  ['de', 'Немецкий', 'German', /\bgerman\b/i],
  ['nl', 'Нидерландский', 'Dutch', /\bdutch\b/i],
  ['fr', 'Французский', 'French', /\bfrench\b/i],
  ['es', 'Испанский', 'Spanish', /\bspanish\b/i],
  ['it', 'Итальянский', 'Italian', /\bitalian\b/i],
  ['pt', 'Португальский', 'Portuguese', /\bportuguese\b/i],
  ['pl', 'Польский', 'Polish', /\bpolish\b/i],
  ['cs', 'Чешский', 'Czech', /\bczech\b/i],
  ['sk', 'Словацкий', 'Slovak', /\bslovak\b/i],
  ['lt', 'Литовский', 'Lithuanian', /\blithuanian\b/i],
  ['lv', 'Латышский', 'Latvian', /\blatvian\b/i],
  ['et', 'Эстонский', 'Estonian', /\bestonian\b/i],
  ['sv', 'Шведский', 'Swedish', /\bswedish\b/i],
  ['no', 'Норвежский', 'Norwegian', /\bnorwegian\b/i],
  ['da', 'Датский', 'Danish', /\bdanish\b/i],
  ['fi', 'Финский', 'Finnish', /\bfinnish\b/i],
  ['uk', 'Украинский', 'Ukrainian', /\bukrainian\b/i],
  ['bg', 'Болгарский', 'Bulgarian', /\bbulgarian\b/i],
  ['ro', 'Румынский', 'Romanian', /\bromanian\b/i],
  ['el', 'Греческий', 'Greek', /\bgreek\b/i],
  ['hu', 'Венгерский', 'Hungarian', /\bhungarian\b/i],
  ['sr', 'Сербский', 'Serbian', /\bserbian\b/i],
  ['hr', 'Хорватский', 'Croatian', /\bcroatian\b/i],
  ['bs', 'Боснийский', 'Bosnian', /\bbosnian\b/i],
  ['sq', 'Албанский', 'Albanian', /\balbanian\b/i],
  ['uz', 'Узбекский', 'Uzbek', /\buzbek\b/i],
  ['kk', 'Казахский', 'Kazakh', /\bkazakh\b/i],
  ['ky', 'Киргизский', 'Kyrgyz', /\bkyrgyz\b/i],
  ['tg', 'Таджикский', 'Tajik', /\btajik\b/i],
  ['az', 'Азербайджанский', 'Azerbaijani', /\bazerbaijani\b/i],
  ['tk', 'Туркменский', 'Turkmen', /\bturkmen\b/i],
  ['tt', 'Татарский', 'Tatar', /\btatar\b/i],
  ['ba', 'Башкирский', 'Bashkir', /\bbashkir\b/i],
  ['ce', 'Чеченский', 'Chechen', /\bchechen\b/i],
  ['ka', 'Грузинский', 'Georgian', /\bgeorgian\b/i],
  ['hy', 'Армянский', 'Armenian', /\barmenian\b/i],
  ['fa', 'Персидский', 'Persian', /\b(persian|farsi)\b/i],
  ['ps', 'Пушту', 'Pashto', /\bpashto\b/i],
  ['ur', 'Урду', 'Urdu', /\burdu\b/i],
  ['hi', 'Хинди', 'Hindi', /\bhindi\b/i],
  ['bn', 'Бенгальский', 'Bengali', /\bbengali\b/i],
  ['id', 'Индонезийский', 'Indonesian', /\bindonesian\b/i],
  ['ms', 'Малайский', 'Malay', /\bmalay\b/i],
  ['he', 'Иврит', 'Hebrew', /\bhebrew\b/i],
  ['zh', 'Китайский', 'Chinese', /\b(chinese|mandarin|cantonese)\b/i],
  ['so', 'Сомалийский', 'Somali', /\bsomali\b/i],
];
const OTHER = /\b(japanese|korean|vietnamese|thai|bilingual)\b/i;
/** The title asks for a language that the person did not name, or knows only a little (`little`: ids of such languages). */
export const needsLang = (title, langs, little = []) => OTHER.test(title) || LANGS.some(([k, , , re]) => re.test(title) && (!langs.includes(k) || little.includes(k)));

// What the screen expects of each answer of the helper: s = text, l = list of texts, q = the questions of the rehearsal.
// A model sometimes gives a list as one text or leaves a field out; without this the whole page went blank (30.12.2026).
const SHAPES = { check: { title: 's', halal: 'v', halal_why: 's', scam: 'v', scam_why: 's', says: 'l', ask: 'l', skill: 's' }, tr: { title: 's', what: 's', need: 'l', give: 'l', how: 's' }, letter: { note: 's', letter: 's', gloss: 's' }, form: { note: 's', why: 's', exp: 's', letter: 's', gwhy: 's', gexp: 's', gloss: 's' }, ask: { note: 's', subject: 's', letter: 's', gloss: 's' }, cv: { cv: 's', miss: 'l' }, prep: { q: 'q' }, say: { good: 's', fix: 's', better: 's' } };
const MAIN = { check: 'halal_why', tr: 'what', letter: 'letter', form: 'why', ask: 'letter', cv: 'cv', prep: 'q', say: 'better' };
const text = (v) => (v == null ? '' : typeof v === 'string' ? v.trim() : typeof v === 'object' ? Object.values(v).map(text).filter(Boolean).join(': ') : String(v));
function rows(v) {
  if (Array.isArray(v)) return v;
  if (typeof v !== 'string') return v && typeof v === 'object' ? Object.values(v) : [];
  try { const j = JSON.parse(v); if (Array.isArray(j)) return j; } catch { /* plain text */ }
  return v.replace(/<\/?\w+>/g, '\n').split(/\n+/).map((x) => x.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, ''));
}
/** The answer in the shape the screen draws, or null if the main thing is missing. */
export function shapeOf(kind, o) {
  const f = SHAPES[kind];
  if (!f || !o || typeof o !== 'object') return null;
  const r = {};
  for (const [k, t] of Object.entries(f)) {
    if (t === 's') r[k] = text(o[k]);
    else if (t === 'v') r[k] = ['ok', 'ask', 'no'].includes(o[k]) ? o[k] : 'ask';
    else if (t === 'l') r[k] = [...new Set(rows(o[k]).map(text).filter(Boolean))];
    else r[k] = rows(o[k]).map((x) => (x && typeof x === 'object' ? { q: text(x.q), tr: text(x.tr), tip: text(x.tip) } : { q: text(x), tr: '', tip: '' })).filter((x) => x.q);
  }
  return r[MAIN[kind]].length ? r : null;
}

/** Papers and experience an ad names in its own words: [id, name, words]. The person ticks «Есть», nothing is checked. */
export const NEEDS = [
  ['exp', ['Опыт в этой работе', 'Experience in this work'], /\b(\d+\+? (years|ans|års|roky|let|rok)\b.{0,30}(experience|expérience|erfarenhet|praxe|praxí)|(experience|expérience|erfarenhet|praxe)\b.{0,30}\b\d+ ?(years|ans|år|roky|let|rok)|praxe (v oboru |v oblasti )?(je )?(nutn|podmínk|vyžad|požad)|(nutn|požadujeme|vyžadujeme)\S* praxe|erfarenhet krävs|experience (is )?required|minst \d+ års)|Expérience: /i],
  ['b', ['Права категории B', 'Driving licence B'], /Permis: [^.]*\bB\b|\bB-?körkort|körkort\S* (klass )?B\b|řidičsk\S+ (průkaz\S*|oprávnění).{0,20}\bB\b|ŘP (sk\S* )?B\b|(driving|driver['’]?s) licen[cs]e/i],
  ['ce', ['Права категории C, E или D', 'Driving licence C, E or D'], /Permis: [^.]*\b(C1?E?|D1?E?)\b|\b(CE?|D)-?körkort|řidičsk\S+ (průkaz\S*|oprávnění).{0,24}\b(C|D|E)\b|ŘP (sk\S* )?(C|D|E)\b|profesní průkaz/i],
  ['weld', ['Удостоверение сварщика', 'Welder’s certificate'], /svářečsk\S* (průkaz|oprávněn|zkouš|certifik)|svařovací průkaz|svarlicens|svetslicens|svetsarprövning|welding certificat|metināšanas sertifik/i],
  ['lift', ['Удостоверение на погрузчик', 'Forklift licence'], /(průkaz|oprávnění|osvědčení)[^.]{0,24}(VZV|vysokozdviž|manipulační|motorov\S* vozík)|truckkort|truckförarbevis|forklift licen/i],
  ['elec', ['Допуск электрика', 'Electrician’s certificate'], /vyhláš\S*[^.]{0,14}\b50\b|§ ?[5-8]\b|\b194\/2022|elektrikářsk\S* (průkaz|oprávn)/i],
  ['food', ['Медицинская книжка для работы с едой', 'Food handler’s health card'], /(zdravotní|potravinářsk\S*) průkaz/i],
  ['rec', ['Справка об отсутствии судимости', 'Clean criminal record certificate'], /(čist\S*|výpis\S*)[^.]{0,20}(trestní|rejstřík)|trestní bezúhonnost|utdrag ur (polisens )?belastningsregist|extrait de casier/i],
];
export const NEED_N = Object.fromEntries(NEEDS.map(([k, n]) => [k, n]));
export const needsOf = (text) => NEEDS.filter(([, , re]) => re.test(String(text || ''))).map(([k]) => k);

/** The countries whose own ads a person wants to see. */
export const landsOf = (a) => Object.keys(LANDS).filter((c) => a.how.includes('near') && a.lands.includes(c));
/** Does this ad fit the answers? The phone and the morning message (api/_jobsPush.js) ask the same. `words`: the person's own words for the title. */
export function suitsJob(j, a, words = []) {
  const cat = !a.cats.length && !words.length ? true : j.cat.some((c) => a.cats.includes(c)) || words.some((w) => j.t.toLowerCase().includes(w));
  if (!cat) return false;
  if (SRC[j.s]?.where !== 'remote') return landsOf(a).includes(SRC[j.s].where);
  if (needsLang(j.t, a.langs, a.langs.filter((l) => a.lv[l] === 1))) return false;
  if (j.ty === 'contract' ? !(a.how.includes('free') || a.how.includes('remote')) : !a.how.includes('remote')) return false;
  return fits(j.g, a.cc) !== false;
}
/** Which lists of the server answer these wishes. */
export function askLists(a) {
  const l = [], local = a.cats.filter((c) => CAT[c]?.hand || CAT[c]?.isco).slice(0, 6);
  if (a.how.includes('remote') || a.how.includes('free')) l.push('set=remote', 'set=slow');
  // Latvia is small: one list for all; the others are asked by profession
  for (const k of landsOf(a)) if (k === 'lv') l.push('set=lv'); else for (const c of local) l.push(`set=${k}&cat=${c}`);
  return l;
}

/** «Подходишь ли ты»: what of the person's wishes the ad meets. yes: it says so; ask: it does not say; need: it asks for what the person has not named. No percents. */
export function fitOf(j, a, have = []) {
  const out = [], put = (k, id, x) => out.push({ k, id, ...(x ? { x } : {}) }), local = SRC[j.s]?.where !== 'remote', land = SRC[j.s]?.where;
  const c = j.cat.find((x) => a.cats.includes(x));
  if (c) put('yes', 'cat', c);
  if (!local) put(fits(j.g, a.cc) ? 'yes' : 'ask', 'place');
  if (local && a.visa && a.cc !== land) put(j.f.abroad ? 'yes' : 'ask', 'abroad');
  if (local && a.house) put(j.f.house ? 'yes' : 'ask', 'house');
  const good = (l) => a.langs.includes(l) && a.lv[l] !== 1;
  if (j.lg?.length) for (const l of j.lg) put(good(l) ? 'yes' : 'need', 'lang', l);
  else if (local) put(good(j.l) || a.langs.includes(HOME_L[land]) ? 'yes' : 'ask', 'lang0', HOME_L[land]);
  else put(good(j.l) ? 'yes' : 'need', 'lang', j.l);
  for (const n of j.n || []) put(have.includes(n) ? 'yes' : 'need', 'paper', n);
  if (a.part) put(j.f.part || j.ty === 'part' ? 'yes' : j.ty === 'full' ? 'need' : 'ask', 'part');
  if (a.pray) put(j.f.pray || j.f.flex ? 'yes' : 'ask', j.f.flex && !j.f.pray ? 'flex' : 'pray');
  if (a.juma) put('ask', 'juma');
  if (a.hijab) put(j.f.hijab ? 'yes' : 'ask', 'hijab');
  const o = { yes: 0, ask: 1, need: 2 };
  return out.sort((x, y) => o[x.k] - o[y.k]);
}
const HOME_L = { be: 'fr', cz: 'cs', lv: 'lv', se: 'sv', no: 'no' };
