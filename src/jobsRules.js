// «Работа» (mockup approved by Ильгиз 30.12.2026, /mnt/project-files/jobs/): the professions and the rules of what is shown.
// Shared by the server (api/_jobs.js), the screen (components/JobsPage.tsx) and the tests.
// THE RULES: hide what is plainly not allowed or a cheat, and always say why; mark what scholars or people see differently and
// never decide for them; about prayer, hijab and hours say only what the ad itself says. Pairs are [RU, EN].

export const JOBS_PATH = '/jobs';

/**
 * Professions. re: how an ad (English) or a person (Russian or English) names it; hand: work with the hands, looked for near
 * home; se: the word for Platsbanken (Sweden); no: how a Norwegian title names it;
 * az: the words for Adzuna in nl, de, gb (any of them); azr: how a Dutch, German or British title names it.
 */
export const CATS = [
  { id: 'plumber', hand: 1, n: ['Сантехник', 'Plumber'], re: /plumb|pipe ?fitter|сантехник|водопровод|отоплен/i, se: 'rörmokare', no: /rørlegg/i, az: ['loodgieter installatiemonteur', 'klempner anlagenmechaniker installateur', 'plumber plumbing'], azr: /loodgiet|installatiemonteur|cv-monteur|klempner|anlagenmechaniker|sanitär|heizungs|plumb|gas engineer/i },
  { id: 'electrician', hand: 1, n: ['Электрик', 'Electrician'], re: /electrician|электрик|электромонт/i, se: 'elektriker', no: /elektriker|elektromontør|energimontør/i, az: ['elektricien elektromonteur', 'elektriker elektroniker elektroinstallateur', 'electrician'], azr: /elektricien|elektromonteur|elektrotechni|elektriker|elektronik|elektroinstall|elektromont|electrician/i },
  { id: 'builder', hand: 1, n: ['Строитель, плотник', 'Builder, carpenter'], re: /carpenter|bricklay|construction worker|joiner|roofer|строител|плотник|каменщик|отделочн|плиточник|кровельщик|стройк/i, se: 'snickare', no: /tømrer|snekker|murer|betong|flislegg|taktekk|anleggsarbeid|byggearbeid/i, az: ['timmerman metselaar bouwvakker stratenmaker', 'zimmerer maurer bauhelfer dachdecker fliesenleger', 'carpenter bricklayer joiner roofer labourer'], azr: /timmer|metsel|bouwvak|straten|dakdek|tegelzet|stukad|bouwmede|zimmer(er|mann)|maurer|bauhelfer|dachdecker|fliesen|tischler|trockenbau|bauarbeiter|carpent|bricklay|joiner|roofer|labourer|groundwork/i },
  { id: 'welder', hand: 1, n: ['Сварщик', 'Welder'], re: /welder|welding|сварщик|сварк/i, se: 'svetsare', no: /sveis/i, az: ['lasser', 'schweißer schweisser', 'welder'], azr: /\blasser|lasser\b|schwei(ß|ss)er|welder|fabricator/i },
  { id: 'painter', hand: 1, n: ['Маляр', 'Painter'], re: /house painter|painter and|\bpainter\b|маляр|штукатур/i, se: 'målare', no: /(^|[^a-zæøå])maler/i, az: ['schilder', 'maler lackierer', 'painter decorator'], azr: /schilder|\bmaler|lackierer|painter|decorator/i },
  { id: 'mechanic', hand: 1, n: ['Автомеханик', 'Mechanic'], re: /mechanic\b|car repair|механик|автослесар|автосервис|слесар/i, se: 'fordonsmekaniker', no: /mekaniker/i, az: ['automonteur autotechnicus', 'mechatroniker mechaniker', 'mechanic'], azr: /automonteur|autotechni|monteur.*(auto|truck)|kfz|mechatronik|mechaniker|mechanic|vehicle technician/i },
  { id: 'driver', hand: 1, n: ['Водитель', 'Driver'], re: /\bdriver\b|chauffeur|courier|водител|курьер|дальнобойщик|шофер|шофёр/i, se: 'lastbilsförare', no: /sjåfør|bussfører/i, az: ['chauffeur bezorger', 'fahrer kraftfahrer auslieferungsfahrer', 'driver courier'], azr: /chauffeur|bezorger|fahrer|driver|courier/i },
  { id: 'warehouse', hand: 1, n: ['Склад, завод', 'Warehouse, factory'], re: /warehouse|forklift|picker|factory worker|склад|грузчик|комплектовщик|завод|фабрик/i, se: 'lagerarbetare', no: /lager|truckfører|produksjonsmedarbeider/i, az: ['magazijnmedewerker orderpicker productiemedewerker heftruckchauffeur', 'lagerhelfer lagermitarbeiter kommissionierer staplerfahrer produktionshelfer', 'warehouse picker forklift'], azr: /magazijn|orderpick|productiemede|heftruck|logistiek mede|inpak|\blager|kommission|stapler|produktions(helfer|mitarbeiter)|warehouse|picker|packer|forklift|production operative/i },
  { id: 'cook', hand: 1, n: ['Повар, пекарь', 'Cook, baker'], re: /\bcook\b|\bchef\b|\bbaker\b|kitchen|повар|пекар|кондитер|кухн/i, se: 'kock', no: /kokk|baker|kjøkken/i, az: ['kok keukenhulp bakker', 'koch küchenhilfe bäcker', 'chef cook baker'], azr: /\bkok\b|keuken|bakker|\bk[oö]ch(in)?\b|küche|bäcker|konditor|\bchef\b(?! de)|\bcook\b|baker|kitchen/i },
  { id: 'cleaner', hand: 1, n: ['Уборка', 'Cleaner'], re: /\bcleaner\b|housekeep|janitor|уборщ|уборк|клинин|горничн/i, se: 'lokalvårdare', no: /renhold/i, az: ['schoonmaker schoonmaakmedewerker', 'reinigungskraft gebäudereiniger', 'cleaner housekeeper'], azr: /schoonma(ker|ak(ster|med|hulp))|interieurverzorg|glazenwass|reinig(ung|er)|putz(hilfe|kraft)|cleaner|cleaning|housekeep|janitor/i },
  { id: 'carer', hand: 1, n: ['Сиделка, уход', 'Carer'], re: /caregiver|\bcarer\b|care assistant|сиделк|уход за/i, se: 'undersköterska', no: /helsefagarbeider|pleieassistent|omsorg|pleiemedarbeider/i, az: ['verzorgende helpende zorghulp', 'pflegehelfer pflegehilfskraft altenpfleger betreuungskraft', 'carer care-assistant caregiver'], azr: /verzorgende|helpende|zorghulp|zorgmede|thuishulp|pflege|betreuungskraft|\bcarer|care (assistant|worker)|support worker|caregiver/i },
  { id: 'nanny', hand: 1, n: ['Няня, воспитатель', 'Nanny, childcare'], re: /nanny|childcare|kindergarten|babysit|нян|воспитател|детск\S* сад/i, se: 'barnskötare', no: /barnehage|barne- og ungdomsarbeider/i, az: ['pedagogisch kinderopvang gastouder', 'erzieher kinderpfleger kinderbetreuung', 'nanny nursery childminder'], azr: /pedagogisch|kinderopvang|gastouder|oppas|erzieher|kinderpfleg|kinderbetreu|nanny|nursery|childmind|childcare|early years/i },
  { id: 'tailor', hand: 1, n: ['Швея, портной', 'Tailor'], re: /tailor\b|seamstress|sewing|швея|швеи|портн|шить/i, se: 'sömmerska', no: /skredder|syer(ske)?\b/i, az: ['naaister kleermaker coupeuse', 'schneider näherin', 'tailor seamstress machinist'], azr: /naai(st|er)|kleermaker|coupeuse|änderungsschneider|maßschneider|\bschneider(in|ei)?\b|näher|tailor|seamstress|sewing/i },
  { id: 'data', n: ['Разметка данных для ИИ', 'Data labelling for AI'], re: /annotat|ads quality|quality rater|\brater\b|data label|ai train(er|ing)|разметк|асессор/i },
  { id: 'design', n: ['Дизайн', 'Design'], no: /\b(chip|electronic|electrical|mechanical|cad|instructional|automotive|structural|circuit|civil|systems?|process|hardware) design/i, re: /design(?!ated)|illustrat|\bui\b(?!.*lingu)|\bux\b|motion graphic|video edit|дизайн|иллюстрат|фигма|монтаж видео|график/i },
  { id: 'dev', n: ['Программирование', 'Programming'], re: /develop(er|ment)(?!.*business)|software|engineer|programm|devops|frontend|backend|full.?stack|python|javascript|react|\bqa\b|data scien|machine learning|программ|разработ|сайт|тестировщ|верстк|вёрстк/i },
  { id: 'marketing', n: ['Маркетинг', 'Marketing'], re: /marketing|\bseo\b|social media|\bsmm\b|growth|brand|community manager|маркет|смм|реклам|таргет/i },
  { id: 'texts', n: ['Тексты и переводы', 'Writing, translation'], re: /writer|writing|editor\b|copywrit|content|translat|locali[sz]ation|linguist|transcri|interpreter|тексты|копирайт|перевод|редактор|журналист/i },
  { id: 'support', n: ['Поддержка клиентов', 'Customer support'], re: /customer (support|service|success|experience|care)|help ?desk|technical support|support (agent|specialist|representative)|call cent|поддержк|оператор|колл-центр|клиент/i },
  { id: 'admin', n: ['Ассистент, офис', 'Assistant, office'], re: /assistant|administrat|data entry|office manager|operations|project manage|recruit|human resources|\bhr\b|coordinator|ассистент|секретар|администрат|офис|менеджер проект|кадр/i },
  { id: 'sales', n: ['Продажи', 'Sales'], re: /\bsales\b|account (executive|manager)|business develop|продаж|продавец|продавц/i },
  { id: 'finance', n: ['Бухгалтерия', 'Accounting'], re: /account(ant|ing)|bookkeep|finance|payroll|auditor|controller|бухгалт|финанс|аудит/i },
  { id: 'teach', n: ['Преподавание', 'Teaching'], re: /teach|tutor|instructor|curriculum|lecturer|\bcoach\b|учител|препода|репетитор|обучен/i },
  { id: 'health', n: ['Медицина', 'Health'], re: /nurse|physician|medical|therap|clinical|pharmac|dentist|psycholog|врач|медсестр|медицин|фармац|психолог/i },
];
export const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));

/** `no` is taken out first. Not a lookbehind in `re`: an iPhone older than 16.4 would not open the whole app because of one. */
const has = (x, t) => x.re.test(x.no ? t.replace(x.no, ' ') : t);

/** What a person can do, from his own words or an ad's title: ids of CATS. */
export const catsOf = (t) => CATS.filter((c) => has(c, String(t || ''))).map((c) => c.id);

/** The categories of a remote ad: by its title first, by the platform's own category if the title says nothing. */
export function catsOfAd(title, extra = '') {
  const a = catsOf(title);
  // «Sales Engineer», «Marketing Designer»: at most two, the more exact one is enough
  return (a.length ? a : catsOf(extra)).slice(0, 3);
}

/** Hidden, with the reason. w: where to look: 'job' = title, company and the first lines, 'all' = the whole text. */
export const HIDE = [
  { id: 'alcohol', n: ['алкоголь', 'alcohol'], w: 'job', re: /\b(brewery|breweries|winery|distiller(y|ies)|wine (bar|shop|estate|merchant)|whisk(e)?y|vodka|craft beer|beer (brand|company)|liquor|bartender|barista and bar|sommelier|nightclub|cocktail|bryggeri|vinbar|bartender|systembolaget|vinmonopolet|ølutsalg|nattklubb|alcoholic beverages?|spirits (brand|company|industry)|slijterij\w*|\w*brouwerij|wijn(bar|handel|winkel)|nachtclub|barkeeper|\w*brauerei|weingut|weinhandlung|spirituosen|diskothek|off-licence)\b|алкогол|пивовар|винодел|бармен|сомелье|ночн\S* клуб|кальянн/i },
  { id: 'gambling', n: ['азартные игры', 'gambling'], w: 'job', re: /\b(casino|kasino|i-?gaming|gambling|betting|sportsbook|poker|bookmaker|lottery|slot games?|prediction markets?|speelhal|speelautomaten\w*|kansspel\w*|loterij|spielothek|spielhalle|spielbank|wettbüro|sportwetten|lotterie\w*)\b|казино|букмекер|ставк\S* на спорт|азартн|лотере|покер/i },
  { id: 'adult', n: ['контент 18+ и «ИИ-подруги»', 'adult content and “AI companions”'], w: 'job', re: /\b(adult (content|entertainment|industry|industries|site|platform)|onlyfans|porn\w*|nsfw|escort|cam ?girls?|webcam model|erotic|ai (companion(ship|s)?|girlfriend)|striptease|erotiek|erotik\w*|se(x|ks)shop)\b|эротик|порно|вебкам|для взрослых 18|стриптиз|эскорт/i },
  { id: 'dating', n: ['приложение для знакомств', 'a dating app'], w: 'job', re: /\b(dating|hook-?up)[ -](apps?|sites?|platforms?|services?|company|industry)\b|сервис\S* знакомств|приложени\S* для знакомств|сайт\S* знакомств/i },
  { id: 'interest', n: ['кредиты под процент', 'loans with interest'], w: 'job', re: /\b(payday loans?|instant loans?|personal loans?|consumer (lending|credit|loans?)|mortgage (lender|broker|loan|advisor|officer|processor|underwriter)|loan (officer|processor|originat\w*|advisor|servicing)|lending (platform|company|marketplace|firm|solutions?)|digital lender|buy now,? pay later|bnpl|credit cards? (company|issuer|sales)|debt collect\w*|kreditt?rådgiv\w*|bolånerådgiv\w*|hypothe(ek|cair)\w*|incasso\w*|kreditvermittl\w*|kreditberat\w*|baufinanzierung\w*|inkasso\w*)\b|микрозайм|микрокредит|ипотечн|кредитн\S* (специалист|менеджер|эксперт|карт)|коллектор|займ/i },
  { id: 'pork', n: ['свинина', 'pork'], w: 'job', re: /\b(pork|bacon|pig (farm|slaughter)|hog farm|swine|grisfarm|grisuppfödning|svinegård|svinrøkter|griseproduktion|smågris\w*|slaktsvin\w*|suggor|varkens\w*|schweine\w*)\b|свинин|свиноферм|свинокомплекс/i },
  { id: 'tobacco', n: ['табак и вейпы', 'tobacco and vapes'], w: 'job', re: /\b(tobacco|cigarettes?|vape shop|vaping|e-?cigarettes?|cannabis|marijuana|dispensary|snus|tabak\w*|sigaretten|zigaretten|coffeeshop)\b|табак|сигарет|вейп|каннабис/i },
  { id: 'fake', n: ['накрутка и поддельные отзывы', 'boosting and fake reviews'], w: 'all', re: /\b(write|post|leave|create) (fake|positive) reviews\b|\bfake (reviews|accounts|followers)\b|\bbuy (followers|likes)\b|\b(like|subscribe|follow) (videos|channels|pages) (and|to) (earn|get paid)\b|накрут|фейков\S* отзыв|положительн\S* отзыв\S* (за|написа)|лайки за деньги|ставить лайки/i },
  { id: 'scam', n: ['признаки обмана', 'signs of a scam'], w: 'all', re: /\b(pay|send|transfer|deposit) (us )?(a |an |the )?(small |refundable |initial )?(registration|training|starter|processing|application|activation|security) (fee|deposit|kit)\b|\b(upfront|refundable) (deposit|payment|fee) (is |of |required|from (you|candidates))\b|\bcontact (us |me |our \w+ )?(on|via|through) (telegram|whatsapp) (only|to (start|apply))\b|\b(earn|make) \$?\d[\d,]* (a|per|every) (day|week) (from home|without|no experience)\b|\bpackage reshipping\b|\breceive (payments|money) (to|into|through) your (own |personal )?(bank )?account\b|предоплат|внести (залог|депозит)|оплатить (обучение|регистрац|стартов|страхов)|страхов\S* (взнос|депозит)|код из (смс|sms)|пришл\S* (код|паспорт|фото карт)|перевод\S* на (ваш\S*|свою|твою) карт|дроп(ы|пер| )|закладк/i },
];

/** Marked, never hidden (title: looked for only in the title and the company): people should ask someone who knows. */
export const DOUBT = [
  { id: 'insurance', n: ['Страхование: учёные говорят о нём по-разному', 'Insurance: scholars differ about it'], no: /(\b(health|medical|dental|life|vision|liability|social|travel)|,) insurance/gi, re: /\b(insurance|insurtech|försäkring\w*|forsikring\w*|verzekeringen?|verzekeraar|versicherungs\w*)\b(?! (is|coverage|benefits?|plan|included|package|allowance|premiums? (paid|covered)))|страхов(ан|ая комп)/i },
  { id: 'bank', n: ['Банк или финансы: спроси, есть ли в работе проценты', 'Bank or finance: ask whether the work involves interest'], re: /\b(bank|banks|banking|fintech|lending|lender|credit union|mortgage|bankrådgiv\w*|sparebank\w*|sparkasse|volksbank|bankberater\w*|bankkauf\w*)\b|банк(?!ет)|финтех/i },
  { id: 'crypto', n: ['Криптовалюта и торговля: спроси знающего', 'Crypto and trading: ask someone who knows'], re: /\b(crypto\w*|web3|blockchain|defi|forex|day trading|trading (platform|firm)|memecoin)\b|крипт|форекс|трейд/i },
  { id: 'music', n: ['Музыка и развлечения: спроси знающего', 'Music and entertainment: ask someone who knows'], re: /\b(music (label|streaming|producer|industry|teacher|platform)|record label|film studio|festival)\b|музык|шоу-бизнес/i },
  { id: 'bar', title: 1, n: ['Кухня или зал: спроси, нужно ли работать с алкоголем и свининой', 'Kitchen or service: ask whether you would handle alcohol or pork'], re: /\b(pub|gastropub|bar|kock|kokk|restaurang\w*|restaurant\w*|servitör\w*|servitris\w*|servitør\w*|chef|waiter|waitress|kökschef|kjøkkensjef|kjøkken\w*|köksbiträde|kok|keuken\w*|horeca\w*|koch|köchin|küchen\w*|kellner\w*|gastronomie|restaurantfach\w*)\b|повар|официант/i },
];

const plain = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/([a-zåäöøæа-я][.!?])([A-ZÅÄÖØÆА-Я][a-zåäöøæа-я])/g, '$1 $2').replace(/\s+/g, ' ').trim();
export { plain as jobText };

/** What the ad says by itself about prayer, headscarf and hours. Never a guess. */
export function saysOf(text) {
  const t = String(text || '');
  return {
    pray: /\b(prayer (room|break|time|space|facilit)|place to pray|time (off )?for prayers?|bönerum|bønnerom|gebedsruimte|gebetsraum)\b|намаз|молельн|комнат\S* для молитв/i.test(t),
    hijab: /\b(hijab|headscar(f|ves)|head covering|hoofddoek|kopftuch)\b|хиджаб|в платке/i.test(t),
    flex: /\b(flexible (working |work )?(hours|schedule|time|working)|flexi-?time|set your own (hours|schedule)|choose your own hours|own schedule|async(hronous)?(ly)?|flextid|fleksitid|flexibele (werktijden|uren)|flexible arbeitszeit\w*|gleitzeit)\b|гибк\S* график|свободн\S* график/i.test(t),
    part: /\bpart[- ]time\b|\bdeltid\b|\b(parttime|deeltijd|teilzeit|minijob)\b|неполн\S* (день|занятость)|частичн\S* занятость/i.test(t),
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

/** The platforms, for the credits on the screen and for the server. where: remote work, or a country's own ads. */
export const SRC = {
  himalayas: { n: 'Himalayas', home: 'https://himalayas.app', where: 'remote' },
  jobicy: { n: 'Jobicy', home: 'https://jobicy.com', where: 'remote' },
  wwr: { n: 'We Work Remotely', home: 'https://weworkremotely.com', where: 'remote' },
  remoteok: { n: 'Remote OK', home: 'https://remoteok.com', where: 'remote' },
  fourday: { n: '4 Day Week', home: 'https://4dayweek.io', where: 'remote' },
  remotive: { n: 'Remotive', home: 'https://remotive.com', where: 'remote' },
  se: { n: 'Platsbanken', home: 'https://arbetsformedlingen.se/platsbanken', where: 'se' },
  no: { n: 'arbeidsplassen.no', home: 'https://arbeidsplassen.nav.no', where: 'no' },
  az_nl: { n: 'Adzuna', home: 'https://www.adzuna.nl', where: 'nl' },
  az_de: { n: 'Adzuna', home: 'https://www.adzuna.de', where: 'de' },
  az_gb: { n: 'Adzuna', home: 'https://www.adzuna.co.uk', where: 'gb' },
};
/** Countries with their own ads now. */
export const LANDS = { nl: ['Нидерланды', 'Netherlands'], de: ['Германия', 'Germany'], gb: ['Великобритания', 'United Kingdom'], se: ['Швеция', 'Sweden'], no: ['Норвегия', 'Norway'] };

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
  sv: 'Jag behöver ungefär 10 minuter på eftermiddagen för bön. Går det ihop med ert schema?',
  no: 'Jeg trenger omtrent 10 minutter på ettermiddagen til bønn. Passer det med arbeidstiden deres?',
  nl: 'Ik heb ’s middags ongeveer 10 minuten nodig om te bidden. Past dat in het rooster?',
  de: 'Ich brauche nachmittags etwa 10 Minuten zum Beten. Passt das in den Arbeitsplan?',
  ru: 'Мне нужно около 10 минут днём на молитву. Удобно ли это при вашем графике?',
};

/** The languages of the form; re: how a title asks for one («German to French Linguist»). */
export const LANGS = [['ru', 'Русский', 'Russian', /\brussian\b|русск/i], ['en', 'Английский', 'English', /$^/], ['nl', 'Нидерландский', 'Dutch', /\bdutch\b/i], ['de', 'Немецкий', 'German', /\bgerman\b/i], ['fr', 'Французский', 'French', /\bfrench\b/i], ['es', 'Испанский', 'Spanish', /\bspanish\b/i], ['sv', 'Шведский', 'Swedish', /\bswedish\b/i], ['no', 'Норвежский', 'Norwegian', /\bnorwegian\b/i], ['tr', 'Турецкий', 'Turkish', /\bturkish\b/i], ['ar', 'Арабский', 'Arabic', /\barabic\b/i], ['uk', 'Украинский', 'Ukrainian', /\bukrainian\b/i], ['pl', 'Польский', 'Polish', /\bpolish\b/i], ['uz', 'Узбекский', 'Uzbek', /\buzbek\b/i], ['kk', 'Казахский', 'Kazakh', /\bkazakh\b/i], ['bg', 'Болгарский', 'Bulgarian', /\bbulgarian\b/i]];
const OTHER = /\b(japanese|korean|chinese|mandarin|cantonese|portuguese|italian|vietnamese|thai|hebrew|hindi|farsi|persian|indonesian|malay|czech|slovak|serbian|romanian|hungarian|greek|danish|finnish|croatian|bilingual)\b/i;
/** The title asks for a language that the person did not name. */
export const needsLang = (title, langs) => OTHER.test(title) || LANGS.some(([k, , , re]) => re.test(title) && !langs.includes(k));

// What the screen expects of each answer of the helper: s = text, l = list of texts, q = the questions of the rehearsal.
// A model sometimes gives a list as one text or leaves a field out; without this the whole page went blank (30.12.2026).
const SHAPES = { check: { title: 's', halal: 'v', halal_why: 's', scam: 'v', scam_why: 's', says: 'l', ask: 'l', skill: 's' }, tr: { title: 's', what: 's', need: 'l', give: 'l', how: 's' }, letter: { note: 's', letter: 's', gloss: 's' }, cv: { cv: 's', miss: 'l' }, prep: { q: 'q' }, say: { good: 's', fix: 's', better: 's' } };
const MAIN = { check: 'halal_why', tr: 'what', letter: 'letter', cv: 'cv', prep: 'q', say: 'better' };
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
