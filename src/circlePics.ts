// The collection of circle pictures (28.12.2026): public/app/circle-pics/<id>.webp, 320 px, one bright object on its own colour.
// Which three are offered for a name is decided here, on the phone, at once: by the words of the name, then by the kind of the circle.
import type { CircleKind } from './cloud';

export type PicGroup = 'faith' | 'home' | 'sport' | 'study' | 'biz' | 'food' | 'road' | 'nature' | 'her';
/** id, group, what is on it (ru, en), beginnings of words it fits. `word!` fits only the whole word. */
type Row = [string, PicGroup, string, string, string];

const ROWS: Row[] = [
  // faith
  ['mosque', 'faith', 'Мечеть', 'Mosque', 'мечет джум халак хутб намаз ислам мусульман имам джамаат тарав жамагат mosque masjid jumu islam muslim halaqa salah pray imam'],
  ['book', 'faith', 'Коран на подставке', 'Quran on a stand', 'коран кур\'ан хифз хафиз сур! суры аят таджвид тафсир хатм сунн хадис медрес акыд фикх ислам quran koran hifz hafiz surah ayah tajweed tajwid tafsir khatm sunnah hadith madras'],
  ['moon', 'faith', 'Полумесяц', 'Crescent', 'рамадан рамазан пост! ифтар сухур тахаджуд ночн луна лун! месяц ураза ramadan fasting iftar suhoor tahajjud night moon'],
  ['lantern', 'faith', 'Фонарь', 'Lantern', 'рамадан рамазан ифтар нур! свет фонар иша! ураза праздник ramadan iftar noor nur light lantern isha eid'],
  ['beads', 'faith', 'Чётки', 'Prayer beads', 'зикр азкар дуа! тасбих четк дуа dhikr zikr azkar dua! duas tasbih beads'],
  ['rug', 'faith', 'Коврик для намаза', 'Prayer rug', 'намаз фаджр молитв салят тахаджуд ракаат джамаат новы ислам prayer pray salah fajr tahajjud rug new'],
  ['kaaba', 'faith', 'Кааба', 'Kaaba', 'умр хадж мекк кааб паломн umrah hajj mecca makkah kaaba pilgrim'],
  ['door', 'faith', 'Резная дверь', 'Carved door', 'медин марок андалус двор! дверь начал новы гост медрес istanbul medina madinah morocc door welcome new beginning guest'],
  ['dates', 'faith', 'Финики', 'Dates', 'финик ифтар рамадан рамазан сунн медин пост! dates iftar ramadan fasting sunnah'],
  ['tents', 'faith', 'Палатки Мины', 'Tents of Mina', 'хадж мина! арафат паломн hajj mina arafat pilgrim'],
  ['ihram', 'faith', 'Ихрам и сандалии', 'Ihram and sandals', 'ихрам умр хадж паломн ihram umrah hajj'],
  ['water', 'faith', 'Кувшин с водой', 'Jug of water', 'вода воды воду замзам садак колод пить здоров water zamzam sadaqa well! drink'],
  // home
  ['house', 'home', 'Дом', 'House', 'дом! дома домаш домик наш! сем родн жиль сосед квартир ремонт home house family neighb flat'],
  ['tree', 'home', 'Большое дерево', 'Big tree', 'сем род! родн родств дерев корни бабуш дедуш предк поколен клан family tree roots grand relativ olive'],
  ['tea', 'home', 'Чай', 'Tea', 'чай чая чаек чаю посидел вечер гост встреч дастархан беседа разговор узбек казах кавказ турец tea evening guest meet chat'],
  ['sofa', 'home', 'Диван', 'Sofa', 'диван дом! сосед посидел мебел отдых уют интерьер общаг sofa couch relax cozy furniture roommat'],
  ['toys', 'home', 'Игрушки', 'Toys', 'дет ребен ребят малыш мам! мамы мамоч садик игруш игр сын дочк родител отец отцы папа! папы kids children child baby mom mum toys play parent dad father son daughter'],
  ['swing', 'home', 'Качели', 'Swing', 'дет детств двор площад качел родител внук сад! playground swing childhood yard kids grand'],
  ['key', 'home', 'Ключ', 'Key', 'ключ квартир недвиж аренд секрет риелт жиль ипотек key flat estate rent secret'],
  ['clock', 'home', 'Будильник', 'Alarm clock', 'утр подъем фаджр дисциплин режим время рано привыч распоряд morning early fajr disciplin time habit wake'],
  ['heart', 'home', 'Сердце', 'Heart', 'любов люби сердц муж! жена жены супруг пара! пары никах близк родн поддерж добр благотвор love heart husband wife couple marri nikah close support charit kind'],
  ['gift', 'home', 'Подарок', 'Gift', 'подар праздник день рожд ид! ураза курбан сюрприз свадьб никах gift present eid party surprise wedding birthday'],
  ['winter', 'home', 'Зимний домик', 'Winter cottage', 'зим снег дача дачн север сибир декабр январ winter snow cottage north'],
  // sport
  ['ball', 'sport', 'Футбольный мяч', 'Football', 'футбол мяч матч команд лига спорт football soccer match league team'],
  ['goal', 'sport', 'Ворота', 'Goal', 'футбол ворот гол! голы матч чемпион стадион football soccer goal stadium champion'],
  ['boots', 'sport', 'Бутсы', 'Football boots', 'футбол бутс тренир спорт football soccer boots training'],
  ['dumbbells', 'sport', 'Гантели', 'Dumbbells', 'трениров зал! качал фитнес спорт сила силов здоров жим gym fitness workout sport strength training muscle'],
  ['sneaker', 'sport', 'Кроссовок', 'Running shoe', 'бег! бега бегу бегов бежим пробеж марафон спорт трениров шаги ходьб зож run running jog marathon sport steps walk'],
  ['bike', 'sport', 'Велосипед', 'Bicycle', 'вело вел! катан спорт прогул bike cycl bicycle ride'],
  ['basketball', 'sport', 'Баскетбольный мяч', 'Basketball', 'баскет спорт команд basket sport team'],
  ['swim', 'sport', 'Плавание', 'Swimming', 'плава бассейн спорт swim pool sport'],
  ['boxing', 'sport', 'Боксёрские перчатки', 'Boxing gloves', 'бокс борьб единобор мма! спорт дзюдо самбо боец бойц карате box fight mma! wrestl judo sport karate'],
  ['target', 'sport', 'Мишень', 'Target', 'цель цели лук! стрельб стрел мишен план результ goal target archery aim shoot focus'],
  ['tennis', 'sport', 'Теннис', 'Tennis', 'теннис падел бадминтон спорт ракет tennis padel badminton sport'],
  // study
  ['cap', 'study', 'Шапка выпускника', 'Graduation cap', 'учеб учи универ институт студент выпуск школ класс курс экзам диплом образован академ егэ stud univers school class graduat course exam degree academ college'],
  ['pencils', 'study', 'Карандаши', 'Pencils', 'школ учеб рисов класс дет творч художн урок дизайн school draw art! class design lesson creativ kids'],
  ['lamp', 'study', 'Книги и лампа', 'Books and a lamp', 'книг чтен читат читаем учеб библиот урок знан литерат read book study library knowledge lesson'],
  ['globe', 'study', 'Глобус', 'Globe', 'язык английск англ географ мир! мира страны перевод международ турецк немецк language english world geograph international translat german french'],
  ['ink', 'study', 'Перо и чернила', 'Quill and ink', 'араб калиграф каллиграф пис! письм писат поэз стих истор журнал текст arabic calligraph writ poet histor journal'],
  ['flask', 'study', 'Колба', 'Flask', 'наук хими биолог лаборат физик исследов медиц scien chemi biolog lab! physic research'],
  ['headphones', 'study', 'Наушники', 'Headphones', 'нашид аудио слуша подкаст лекц музык nasheed audio listen podcast lectur'],
  ['mic', 'study', 'Микрофон', 'Microphone', 'подкаст голос эфир радио выступ ораторск речь лекц нашид podcast voice radio speak speech lectur nasheed'],
  ['puzzle', 'study', 'Пазл', 'Puzzle', 'пазл игр логик вместе команд задач математ шахмат puzzle game logic together team math chess'],
  // business
  ['car', 'biz', 'Автомойка', 'Car wash', 'мойк автомойк авто машин такси сервис шиномонтаж детейл водител car wash auto! taxi garage driver detail'],
  ['briefcase', 'biz', 'Портфель', 'Briefcase', 'бизнес работ офис дело! дела деловы партнер компан карьер коллег фирм business work office partner compan career colleague'],
  ['shop', 'biz', 'Магазин', 'Shop', 'магазин лавк торгов продаж кафе рынок бизнес ozon вайлдб маркетплейс товар shop store sale market cafe business trade'],
  ['growth', 'biz', 'Рост', 'Growth', 'рост! роста маркет инвест финанс прибыл развит стартап бизнес продаж прогресс growth marketing invest financ profit progress startup business sales'],
  ['scales', 'biz', 'Весы', 'Scales', 'юрист право! закон адвокат баланс справедл бухгалт law! lawyer legal balance justice account'],
  ['tools', 'biz', 'Инструменты', 'Tools', 'ремонт мастер строит инструмент сантех электр слесар мебел repair build tool master craft handyman plumb'],
  ['truck', 'biz', 'Грузовик', 'Truck', 'доставк груз логист перевоз переезд склад дальнобой фура транспорт deliver truck logist cargo moving transport'],
  ['sewing', 'biz', 'Швейная машинка', 'Sewing machine', 'шить швей ателье одежд ткан мода! моды рукодел хиджаб бренд sew tailor cloth fabric fashion hijab brand'],
  ['scissors', 'biz', 'Ножницы и расчёска', 'Scissors and comb', 'барбер парикмах стриж салон красот волос barber hair salon beaut'],
  ['crane', 'biz', 'Стройка', 'Construction', 'строй строит стройк бетон прораб недвиж архитект construct build estate architect'],
  ['laptop', 'biz', 'Ноутбук', 'Laptop', 'айти код! кодинг программ онлайн сайт фриланс разработ компьют ноутбук удаленк coding code! program online site freelanc develop comput software remote'],
  ['phone', 'biz', 'Телефон', 'Phone', 'приложен телефон связь смм! блог соцсет чат! канал app! apps phone smm! blog social chat'],
  ['camera', 'biz', 'Фотоаппарат', 'Camera', 'фото видео съемк камер контент блог медиа кино photo video film camera content blog media'],
  ['rocket', 'biz', 'Ракета', 'Rocket', 'стартап запуск проект космос развит ракет startup launch project space rocket develop'],
  ['bulb', 'biz', 'Лампочка', 'Light bulb', 'иде! идея идеи стартап проект мысл мозг креатив изобрет idea startup project think brain creativ innovat'],
  ['flag', 'biz', 'Флаг на вершине', 'Flag on a peak', 'цель цели вершин побед лидер развит команд достиж успех goal peak win leader team achiev success top!'],
  ['coins', 'biz', 'Копилка', 'Savings', 'садак деньг копил копим бюджет фонд сбор! сборы закят финанс накоп помощ благотвор sadaqa money saving budget fund zakat financ charit'],
  ['health', 'biz', 'Стетоскоп', 'Stethoscope', 'врач медиц доктор здоров медсестр больниц клиник хиджам аптек doctor medic health nurse hospital clinic hijama pharm'],
  // food
  ['plov', 'food', 'Плов', 'Plov', 'плов узбек обед ужин еда! еды казан кухн вкусн plov pilaf rice dinner lunch food uzbek kitchen'],
  ['coffee', 'food', 'Кофе', 'Coffee', 'кофе кофей кафе утр завтрак встреч coffee cafe morning breakfast meet'],
  ['bread', 'food', 'Лепёшка', 'Flatbread', 'хлеб лепешк пекарн выпеч тандыр завтрак bread bak breakfast'],
  ['cake', 'food', 'Торт', 'Cake', 'торт десерт кондитер сладк сладост рожд выпеч cake dessert sweet birthday bak pastry'],
  ['pot', 'food', 'Кастрюля', 'Cooking pot', 'готов рецепт кухн суп! супы обед повар кулинар cook recipe kitchen soup lunch chef'],
  ['burger', 'food', 'Бургер', 'Burger', 'бургер фастфуд еда! халяль перекус burger fast food halal snack'],
  ['honey', 'food', 'Мёд', 'Honey', 'мед! меда пасек пчел здоров натур honey bee health natural'],
  ['fruit', 'food', 'Фрукты', 'Fruit', 'фрукт овощ питан правильн похуд зож диет витамин ферм здоров fruit vegetab nutrition diet health vitamin farm weight'],
  ['grill', 'food', 'Шашлык', 'Grill', 'шашлык мангал пикник барбек мясо мяса курбан природ grill bbq picnic meat kebab'],
  ['icecream', 'food', 'Мороженое', 'Ice cream', 'морож лето! летн каникул сладк ice cream summer holiday sweet'],
  // road
  ['trip', 'road', 'Чемодан', 'Suitcase', 'умр поезд путешеств отпуск хадж чемодан тур! туры дорог trip travel vacation umrah hajj tour suitcase journey'],
  ['plane', 'road', 'Самолёт', 'Plane', 'умр самолет полет путешеств поезд отпуск билет эмигр переезд дубай турци trip travel flight fly plane umrah vacation abroad dubai turkey'],
  ['compass', 'road', 'Компас', 'Compass', 'компас кибл путь! пути путешеств направл поход навигац сафар compass qibla way! path travel direction hike safar'],
  ['bus', 'road', 'Автобус', 'Bus', 'автобус экскурс поезд группа тур! туры зиярат bus excursion tour trip group ziyar'],
  ['backpack', 'road', 'Рюкзак', 'Backpack', 'поход рюкзак турист горы! гор! приключ hike hiking backpack trek adventure mountain'],
  ['camp', 'road', 'Палатка в лесу', 'Tent', 'поход палатк лагер природ кемпинг лес! camp tent nature scout'],
  ['fire', 'road', 'Костёр', 'Campfire', 'костер огонь поход посидел вечер мотивац друз fire campfire evening motivation friends'],
  ['fishing', 'road', 'Удочка', 'Fishing rod', 'рыбал рыба! рыбу озер река! fish lake river'],
  ['moto', 'road', 'Мотоцикл', 'Motorbike', 'мото байк moto biker'],
  ['bridge', 'road', 'Мост', 'Bridge', 'мост дружб связь босни встреч примир bridge friend connect bosnia'],
  ['boat', 'road', 'Парусник', 'Sailing boat', 'лодк море! моря корабл парус яхт boat sea sail ship yacht'],
  ['city', 'road', 'Город', 'City', 'город москв питер казан! казань дубай амстердам лондон берлин земляк city town moscow london dubai berlin amsterdam york'],
  // nature
  ['sunrise', 'nature', 'Рассвет в горах', 'Sunrise in the mountains', 'фаджр рассвет утр горы! гор! кавказ дагестан чечн новы жизн sunrise dawn fajr morning mountain new life caucas'],
  ['palm', 'nature', 'Пальма', 'Palm tree', 'пальм медин оазис юг! пустын отдых егип palm oasis desert south egypt'],
  ['forest', 'nature', 'Лес', 'Forest', 'лес! леса лесн природ прогул эколог forest nature walk wood'],
  ['wave', 'nature', 'Волна', 'Wave', 'море! моря морс океан волна пляж серф отдых sea ocean wave beach surf'],
  ['garden', 'nature', 'Лейка с цветами', 'Watering can with flowers', 'сад! сада садов огород дача дачн цвет весна рай! garden flower spring plant jannah'],
  ['sprout', 'nature', 'Росток', 'Sprout', 'привыч новы начал рост! росток ферм посад огород развит habit new begin grow farm plant start'],
  ['sunflower', 'nature', 'Подсолнух', 'Sunflower', 'подсолн лето! летн солн радост позитив sunflower summer sun! sunny joy happy'],
  ['tulip', 'nature', 'Тюльпаны', 'Tulips', 'тюльпан весна цвет сестр подруг дев турци tulip spring flower sister girl'],
  ['roses', 'nature', 'Розы', 'Roses', 'роз! розы роза цвет букет свадьб никах сестр флорист rose flower wedding bouquet sister florist'],
  ['plant', 'nature', 'Комнатный цветок', 'House plant', 'растен цвет дом! комнатн зелен plant green home'],
  // hers
  ['cup', 'her', 'Чашка с цветами', 'Flowered teacup', 'подруг сестр чаепит посидел девич встреч sister girlfriend ladies tea meet'],
  ['scarves', 'her', 'Платки', 'Scarves', 'хиджаб платок платки сестр одежд мода! моды скромн hijab scarf scarves sister modest fashion cloth'],
  ['perfume', 'her', 'Духи', 'Perfume', 'духи! парфюм аромат миск уход красот perfume attar musk scent beaut'],
  ['yarn', 'her', 'Пряжа', 'Yarn', 'вяза рукодел пряж хобби бабуш творч knit crochet yarn craft hobby handmade'],
  ['bag', 'her', 'Сумка', 'Handbag', 'сумк шопинг стиль! мода! моды покуп подруг bag shopping style fashion'],
];

export interface LibPic { id: string; g: PicGroup; ru: string; en: string }
interface Full extends LibPic { stems: { s: string; whole: boolean }[] }
const LIB: Full[] = ROWS.map(([id, g, ru, en, w]) => ({ id, g, ru, en, stems: w.split(' ').map((x) => ({ s: norm(x.replace('!', '')), whole: x.endsWith('!') })) }));
export const PICS: LibPic[] = LIB;
export const libPic = (pic: string) => PICS.find((p) => `lib:${p.id}` === pic);

function norm(t: string) { return t.toLowerCase().replace(/ё/g, 'е').replace(/['’`]/g, ''); }
const wordsOf = (t: string) => norm(t).split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1);

/** Pictures that fit the words, the closest first. A word counts by its longest beginning only: «садака» is not «сад». */
function byWords(words: string[]): string[] {
  const score = new Map<string, number>();
  for (const w of words) {
    const hits = LIB.map((p) => ({ p, n: Math.max(0, ...p.stems.filter((x) => (x.whole ? w === x.s : w.startsWith(x.s))).map((x) => x.s.length)) })).filter((x) => x.n > 1);
    const best = Math.max(0, ...hits.map((x) => x.n));
    for (const { p, n } of hits) if (n >= best - 1) score.set(p.id, (score.get(p.id) ?? 0) + n);
  }
  return [...score].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

const BY_KIND: Record<CircleKind, string[]> = {
  family: ['house', 'tree', 'tea', 'heart', 'garden', 'plov', 'swing', 'winter'],
  brothers: ['sunrise', 'tea', 'ball', 'fire', 'compass', 'dumbbells', 'flag', 'mosque'],
  sisters: ['tulip', 'cup', 'roses', 'scarves', 'moon', 'perfume', 'garden', 'heart'],
  friends: ['fire', 'tea', 'puzzle', 'camp', 'bridge', 'coffee', 'boat', 'ball'],
  study: ['lamp', 'cap', 'ink', 'book', 'pencils', 'globe'],
  masjid: ['mosque', 'lantern', 'rug', 'book', 'moon', 'door'],
  umrah: ['kaaba', 'trip', 'plane', 'ihram', 'tents', 'dates'],
  biz: ['briefcase', 'growth', 'shop', 'flag', 'coins', 'bulb'],
  startup: ['rocket', 'bulb', 'laptop', 'growth', 'target', 'puzzle'],
  work: ['briefcase', 'laptop', 'coffee', 'flag'],
  other: ['sprout', 'target', 'moon', 'sunflower', 'compass', 'key', 'wave', 'heart'],
};

/** n pictures for a circle: by the words of its own name, then for its kind. Pictures my other circles already have go last. */
export function suggestPics(kind: CircleKind, own: string, taken: string[] = [], n = 3): string[] {
  const all = [...new Set([...byWords(wordsOf(own)), ...(BY_KIND[kind] ?? BY_KIND.other)])].map((id) => `lib:${id}`);
  const free = all.filter((x) => !taken.includes(x));
  return [...free, ...all.filter((x) => taken.includes(x))].slice(0, n);
}

/** Search in the collection: a word may be half typed («маш» finds the car). */
export function searchPics(q: string): LibPic[] {
  const ws = wordsOf(q);
  if (!ws.length) return PICS;
  return LIB.filter((p) => ws.every((w) => p.stems.some((x) => (x.whole ? x.s.startsWith(w) : w.startsWith(x.s) || x.s.startsWith(w))) || wordsOf(`${p.ru} ${p.en}`).some((x) => x.startsWith(w))));
}
