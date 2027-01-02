// «Компании рядом» in «Работа» (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs/country/): what to look for on the map
// by profession, and what to say there in the language of the country. Pure data, tested by tests/unit-jobs.mjs.
// THE RULE of Google: names, addresses and phones of places are shown live and never kept, sent to our server or to the AI.
// Only the id of a place may stay on the phone. So the letter and the phrase never name the company. One exception, 02.01.2027: the
// address of the site of the company a person has just opened goes to our server for one reading of that site, and is not kept.

/** The places of a trade. n: [RU, EN] on the button, q: the search in English, Russian, Dutch and German. */
export const KINDS = {
  weld: { n: ['Сварка', 'Welding'], q: ['welding company', 'сварочные работы', 'lasbedrijf', 'Schweißerei'] },
  metal: { n: ['Металл', 'Metalwork'], q: ['metal fabrication company', 'металлоконструкции', 'metaalbedrijf', 'Metallbau'] },
  ship: { n: ['Верфи', 'Shipyards'], q: ['shipyard', 'судоремонтный завод', 'scheepswerf', 'Werft'] },
  car: { n: ['Автосервис', 'Car repair'], q: ['car repair shop', 'автосервис', 'autogarage', 'Autowerkstatt'] },
  body: { n: ['Кузовной ремонт', 'Body shops'], q: ['auto body shop', 'кузовной ремонт', 'autoschadeherstel', 'Karosseriebau'] },
  build: { n: ['Стройка', 'Building firms'], q: ['construction company', 'строительная компания', 'bouwbedrijf', 'Bauunternehmen'] },
  pipe: { n: ['Сантехника', 'Plumbing'], q: ['plumbing company', 'сантехнические услуги', 'loodgietersbedrijf', 'Sanitär Heizung Betrieb'] },
  electro: { n: ['Электрика', 'Electrical'], q: ['electrical contractor', 'электромонтажные работы', 'elektrotechnisch installatiebedrijf', 'Elektriker Betrieb'] },
  wood: { n: ['Мебель и дерево', 'Furniture, wood'], q: ['carpentry workshop', 'мебельный цех', 'timmerbedrijf', 'Tischlerei'] },
  paint: { n: ['Малярные работы', 'Painting'], q: ['painting contractor', 'малярные работы', 'schildersbedrijf', 'Malerbetrieb'] },
  roof: { n: ['Кровля', 'Roofing'], q: ['roofing contractor', 'кровельные работы', 'dakdekkersbedrijf', 'Dachdecker'] },
  finish: { n: ['Отделка', 'Renovation'], q: ['renovation contractor', 'ремонт и отделка', 'afbouwbedrijf', 'Renovierung Firma'] },
  tile: { n: ['Плитка и полы', 'Tiles, floors'], q: ['tile contractor', 'укладка плитки', 'tegelzetbedrijf', 'Fliesenleger'] },
  hvac: { n: ['Вентиляция', 'Ventilation'], q: ['HVAC contractor', 'вентиляция', 'airco ventilatie installatiebedrijf', 'Lüftung Klimatechnik'] },
  glass: { n: ['Окна и двери', 'Windows, doors'], q: ['window manufacturer', 'производство окон', 'kozijnenbedrijf', 'Fensterbau'] },
  dig: { n: ['Земляные работы', 'Earthworks'], q: ['excavating contractor', 'спецтехника', 'grondverzet bedrijf', 'Tiefbau'] },
  plant: { n: ['Заводы', 'Factories'], q: ['manufacturer factory', 'завод', 'fabriek productiebedrijf', 'Fabrik Produktion'] },
  cargo: { n: ['Перевозки', 'Transport'], q: ['trucking company', 'грузоперевозки', 'transportbedrijf', 'Spedition'] },
  bus: { n: ['Автобусы', 'Buses'], q: ['bus company', 'автобусный парк', 'touringcarbedrijf', 'Busunternehmen'] },
  taxi: { n: ['Такси', 'Taxi'], q: ['taxi company', 'такси компания', 'taxibedrijf', 'Taxiunternehmen'] },
  post: { n: ['Доставка', 'Delivery'], q: ['courier service', 'служба доставки', 'koeriersbedrijf', 'Kurierdienst'] },
  store: { n: ['Склады', 'Warehouses'], q: ['logistics warehouse', 'логистический склад', 'logistiek magazijn', 'Logistikzentrum'] },
  halal: { n: ['Халяль-кафе', 'Halal restaurants'], q: ['halal restaurant', 'халяль кафе', 'halal restaurant', 'Halal Restaurant'] },
  feed: { n: ['Столовые', 'Canteens, catering'], q: ['catering company', 'столовая', 'cateringbedrijf', 'Catering Kantine'] },
  bake: { n: ['Пекарни', 'Bakeries'], q: ['bakery', 'пекарня', 'bakkerij', 'Bäckerei'] },
  meat: { n: ['Халяль-мясо', 'Halal butchers'], q: ['halal butcher', 'халяль мясо', 'halal slagerij', 'Halal Metzgerei'] },
  food: { n: ['Продукты: цеха', 'Food production'], q: ['food manufacturer', 'производство продуктов питания', 'voedselproducent', 'Lebensmittelhersteller'] },
  hotel: { n: ['Гостиницы', 'Hotels'], q: ['hotel', 'гостиница', 'hotel', 'Hotel'] },
  clean: { n: ['Клининг', 'Cleaning firms'], q: ['cleaning company', 'клининговая компания', 'schoonmaakbedrijf', 'Gebäudereinigung'] },
  wash: { n: ['Прачечные', 'Laundries'], q: ['laundry service', 'прачечная химчистка', 'wasserij', 'Wäscherei'] },
  care: { n: ['Уход', 'Care homes'], q: ['home care service nursing home', 'пансионат для пожилых', 'thuiszorg', 'Pflegedienst'] },
  kids: { n: ['Детские сады', 'Nurseries'], q: ['kindergarten day care', 'детский сад', 'kinderopvang', 'Kita Kindergarten'] },
  house: { n: ['Управление домами', 'Property care'], q: ['property management company', 'управление недвижимостью', 'vastgoedbeheer', 'Hausverwaltung'] },
  sew: { n: ['Ателье', 'Tailors'], q: ['tailor sewing workshop', 'ателье', 'kleermaker naaiatelier', 'Änderungsschneiderei'] },
  hair: { n: ['Парикмахерские', 'Hairdressers'], q: ['barber shop hairdresser', 'парикмахерская барбершоп', 'kapper', 'Friseur'] },
  nail: { n: ['Салоны красоты', 'Beauty salons'], q: ['beauty salon', 'салон красоты', 'schoonheidssalon', 'Kosmetikstudio'] },
  shoe: { n: ['Ремонт обуви', 'Shoe repair'], q: ['shoe repair shop', 'ремонт обуви', 'schoenmaker', 'Schuhmacher'] },
  hshop: { n: ['Халяль-магазины', 'Halal shops'], q: ['halal grocery store', 'халяль магазин', 'halal supermarkt', 'Halal Supermarkt'] },
  shop: { n: ['Магазины', 'Shops'], q: ['supermarket', 'супермаркет', 'supermarkt', 'Supermarkt'] },
  guard: { n: ['Охрана', 'Security firms'], q: ['security guard service', 'охрана', 'beveiligingsbedrijf', 'Sicherheitsdienst'] },
  green: { n: ['Озеленение', 'Landscaping'], q: ['landscaping company', 'ландшафтный дизайн', 'hoveniersbedrijf', 'Gartenbau Landschaftsbau'] },
  farm: { n: ['Фермы и теплицы', 'Farms, greenhouses'], q: ['farm greenhouse', 'теплица', 'kwekerij kas', 'Gärtnerei Bauernhof'] },
  wood2: { n: ['Лес и пилорамы', 'Forestry, sawmills'], q: ['sawmill forestry', 'пиломатериалы', 'houtzagerij bosbouw', 'Sägewerk Forstbetrieb'] },
  soft: { n: ['ИТ-компании', 'IT companies'], q: ['software company', 'разработка программного обеспечения', 'softwarebedrijf', 'Softwareunternehmen'] },
  art: { n: ['Дизайн-студии', 'Design studios'], q: ['graphic design studio', 'дизайн студия', 'grafisch ontwerpbureau', 'Designagentur'] },
  ads: { n: ['Реклама', 'Marketing agencies'], q: ['marketing agency', 'рекламное агентство', 'marketingbureau', 'Werbeagentur'] },
  lang: { n: ['Бюро переводов', 'Translation offices'], q: ['translation agency', 'бюро переводов', 'vertaalbureau', 'Übersetzungsbüro'] },
  call: { n: ['Колл-центры', 'Call centres'], q: ['call center', 'колл-центр', 'callcenter klantenservice', 'Callcenter'] },
  books: { n: ['Бухгалтерии', 'Accountants'], q: ['accounting firm', 'бухгалтерские услуги', 'administratiekantoor', 'Steuerberater Buchhaltung'] },
  learn: { n: ['Школы и курсы', 'Schools, courses'], q: ['education center school', 'учебный центр', 'opleidingscentrum school', 'Bildungszentrum Schule'] },
  clinic: { n: ['Клиники', 'Clinics'], q: ['medical clinic', 'клиника медицинский центр', 'kliniek zorgcentrum', 'Klinik Arztpraxis'] },
  plan: { n: ['Проектные бюро', 'Engineering firms'], q: ['engineering office', 'проектное бюро', 'ingenieursbureau', 'Ingenieurbüro'] },
  office: { n: ['Агентства по работе', 'Job agencies'], q: ['employment agency', 'кадровое агентство', 'uitzendbureau', 'Zeitarbeit Personalvermittlung'] },
};
/** Profession (CATS in jobsRules.js) → its places, the closest first. «Агентства по работе» come last for everyone. */
export const KINDS_OF = {
  builder: 'build finish', plumber: 'pipe hvac build', electrician: 'electro build', carpenter: 'wood build', mason: 'build', tiler: 'tile finish', roofer: 'roof build', plaster: 'finish build', concrete: 'build dig', painter: 'paint finish', hvac: 'hvac pipe', window: 'glass build', digger: 'dig build',
  welder: 'weld metal ship car', fitter: 'metal plant', cnc: 'metal plant', sheet: 'metal hvac', joiner: 'wood', assembler: 'plant wood', operator: 'plant food',
  driver: 'cargo taxi post', truck: 'cargo store', bus: 'bus', courier: 'post', warehouse: 'store cargo', forklift: 'store plant', packer: 'store food', mechanic: 'car body', body: 'body car',
  cook: 'halal feed bake', baker: 'bake', kitchen: 'halal feed', waiter: 'halal', butcher: 'meat food', foodfab: 'food bake',
  cleaner: 'clean hotel', maid: 'hotel clean', laundry: 'wash hotel', carer: 'care clinic', nanny: 'kids', caretaker: 'house clean', tailor: 'sew', hair: 'hair', beauty: 'nail hair', shoes: 'shoe sew',
  seller: 'hshop shop', shelf: 'shop hshop', guard: 'guard', gardener: 'green', farm: 'farm', forest: 'wood2',
  data: 'soft', design: 'art ads', dev: 'soft', tester: 'soft', video: 'art ads', marketing: 'ads', texts: 'lang ads', support: 'call', admin: 'books office', hr: 'office', engineer: 'plan build', sales: 'ads call', finance: 'books', teach: 'learn kids', health: 'clinic care',
};
export function kindsOf(cats) {
  const l = [...new Set((cats || []).flatMap((c) => (KINDS_OF[c] ? KINDS_OF[c].split(' ') : [])))].slice(0, 7);
  return l.length ? [...new Set([...l, 'office'])] : ['office'];
}

/** Languages a letter may be written in, by country, the usual one first. English is added for everyone. */
const TALK = { nl: 'nl', de: 'de', gb: 'en', se: 'sv', no: 'no', bg: 'bg', fr: 'fr', be: 'nl fr', es: 'es', it: 'it', pl: 'pl', at: 'de', dk: 'da', fi: 'fi', tr: 'tr', ru: 'ru', kz: 'ru kk', uz: 'uz ru', kg: 'ru ky', tj: 'ru tg', az: 'az ru', ua: 'uk', ae: 'en ar', sa: 'ar', eg: 'ar', ma: 'fr ar', id: 'id', my: 'ms', pk: 'en ur', in: 'en hi', us: 'en', ca: 'en fr', cz: 'cs', lv: 'lv', xx: 'en' };
export const talkOf = (cc) => [...new Set([...(TALK[cc] || 'en').split(' '), 'en'])];
/** The search words: Dutch, German or Russian where people speak it, English elsewhere. */
export const queryOf = (k, cc) => { const q = KINDS[k].q, t = talkOf(cc); return cc === 'nl' ? q[2] : t[0] === 'de' ? q[3] : t.includes('ru') ? q[1] : q[0]; };

/** What to say on the phone: I look for work in this trade and have experience, do you need people? And how companies call the page with jobs. */
export const SAY = {
  nl: ['Goedemiddag, ik zoek werk en heb ervaring in dit vak. Zoekt u op dit moment mensen?', 'Werken bij', 'Vacatures'],
  de: ['Guten Tag, ich suche Arbeit und habe Erfahrung in diesem Beruf. Suchen Sie gerade Leute?', 'Karriere', 'Jobs'],
  en: ['Good afternoon, I am looking for work and have experience in this trade. Are you looking for people at the moment?', 'Careers', 'Jobs'],
  fr: ['Bonjour, je cherche du travail et j’ai de l’expérience dans ce métier. Recrutez-vous en ce moment ?', 'Recrutement', 'Nous rejoindre'],
  es: ['Buenas tardes, busco trabajo y tengo experiencia en este oficio. ¿Necesitan gente en este momento?', 'Trabaja con nosotros', 'Empleo'],
  it: ['Buongiorno, cerco lavoro e ho esperienza in questo mestiere. Cercate personale in questo momento?', 'Lavora con noi', 'Carriere'],
  pl: ['Dzień dobry, szukam pracy i mam doświadczenie w tym zawodzie. Czy szukają Państwo teraz ludzi?', 'Kariera', 'Praca'],
  cs: ['Dobrý den, hledám práci a mám v tomto oboru zkušenosti. Hledáte teď někoho?', 'Kariéra', 'Volná místa'],
  lv: ['Labdien, es meklēju darbu, un man ir pieredze šajā arodā. Vai jums pašlaik vajag darbiniekus?', 'Vakances', 'Karjera'],
  sv: ['Hej, jag söker arbete och har erfarenhet av yrket. Söker ni folk just nu?', 'Jobba hos oss', 'Lediga jobb'],
  no: ['Hei, jeg søker jobb og har erfaring i dette faget. Trenger dere folk nå?', 'Ledige stillinger', 'Karriere'],
  da: ['Goddag, jeg søger arbejde og har erfaring i faget. Mangler I folk i øjeblikket?', 'Ledige stillinger', 'Job'],
  fi: ['Hyvää päivää, etsin työtä ja minulla on kokemusta tältä alalta. Tarvitsetteko tällä hetkellä työntekijöitä?', 'Avoimet työpaikat', 'Meille töihin'],
  bg: ['Добър ден, търся работа и имам опит в тази професия. Търсите ли хора в момента?', 'Кариери', 'Работа при нас'],
  tr: ['İyi günler, iş arıyorum ve bu meslekte deneyimim var. Şu anda eleman arıyor musunuz?', 'Kariyer', 'İnsan Kaynakları'],
  ru: ['Добрый день, ищу работу, есть опыт в этом деле. Вам сейчас нужны люди?', 'Вакансии', 'Карьера'],
  uk: ['Добрий день, шукаю роботу, маю досвід у цій справі. Вам зараз потрібні люди?', 'Вакансії', 'Кар’єра'],
  uz: ['Assalomu alaykum, men ish qidiryapman, shu sohada tajribam bor. Sizga hozir ishchi kerakmi?', 'Vakansiyalar', 'Bo‘sh ish o‘rinlari'],
  az: ['Salam, iş axtarıram, bu sahədə təcrübəm var. Hazırda işçi axtarırsınız?', 'Vakansiyalar', 'Karyera'],
  ar: ['السلام عليكم، أبحث عن عمل ولدي خبرة في هذه المهنة. هل تحتاجون إلى موظفين الآن؟', 'وظائف', 'انضم إلينا'],
  id: ['Assalamu’alaikum, saya mencari pekerjaan dan berpengalaman di bidang ini. Apakah saat ini ada lowongan?', 'Karier', 'Lowongan'],
  ms: ['Assalamualaikum, saya mencari kerja dan berpengalaman dalam bidang ini. Adakah kekosongan sekarang?', 'Kerjaya', 'Jawatan Kosong'],
};
export const sayOf = (cc) => { const l = talkOf(cc).find((x) => SAY[x]); return { l, t: SAY[l][0], w: SAY[l].slice(1) }; };

/** The state site with vacancies, where we cannot show them ourselves: [name, address]. */
export const STATE_SITE = { nl: ['werk.nl', 'https://www.werk.nl'], de: ['arbeitsagentur.de', 'https://www.arbeitsagentur.de/jobsuche/'], gb: ['gov.uk/find-a-job', 'https://www.gov.uk/find-a-job'], no: ['arbeidsplassen.nav.no', 'https://arbeidsplassen.nav.no'], fr: ['francetravail.fr', 'https://www.francetravail.fr'], dk: ['jobnet.dk', 'https://job.jobnet.dk'], tr: ['iskur.gov.tr', 'https://www.iskur.gov.tr'], ru: ['trudvsem.ru', 'https://trudvsem.ru'], kz: ['enbek.kz', 'https://www.enbek.kz'], uz: ['osonish.uz', 'https://osonish.uz'], us: ['usajobs.gov', 'https://www.usajobs.gov'], ca: ['jobbank.gc.ca', 'https://www.jobbank.gc.ca'] };

export const FIRMS_DAY = 10; // letters a day: more would be spam
export const SEARCH_DAY = 25, CARD_DAY = 25; // requests to Google a day from one phone: they cost money above the free part
