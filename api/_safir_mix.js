// Сафир: the sound and the captions of a reel (09.12.2026, mockup /mnt/project-files/safir-sound).
// The video model shoots without sound; here ffmpeg lays a quiet sound of nature (or an adhan the owner chose) under it
// and burns in short captions in the language of the reel. The raw video stays, so a new sound or new captions cost nothing.
// Only CC0 recordings (no attribution needed, any use). The adhan of the app (Aaqib Azeez) is CC BY-SA: not used here.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile, access, copyFile, chmod } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { END_DUR } from './_safir_scenes.js';
import path from 'node:path';

const FS = 'https://cdn.freesound.org/previews';
/** kind nature: Сафир picks it by the scene. kind adhan: only the owner puts it, on a scene with a mosque or the time of prayer. */
export const SOUNDS = [
  { id: 'sea', kind: 'nature', name: 'Море, волны', url: `${FS}/425/425632_3683160-hq.mp3`, page: 'https://freesound.org/people/molkko/sounds/425632/', by: 'molkko', when: 'sea, shore, beach, waves' },
  { id: 'sea_wind', kind: 'nature', name: 'Море и ветер', url: `${FS}/610/610292_13519256-hq.mp3`, page: 'https://freesound.org/people/aninaninanina/sounds/610292/', by: 'aninaninanina', when: 'windy coast, open sea, horizon' },
  { id: 'brook', kind: 'nature', name: 'Ручей', url: `${FS}/584/584269_5487341-hq.mp3`, page: 'https://freesound.org/people/SamsterBirdies/sounds/584269/', by: 'SamsterBirdies', when: 'stream, river, wudu water, hands in water, garden water' },
  { id: 'rain', kind: 'nature', name: 'Дождь', url: `${FS}/188/188655_1178799-hq.mp3`, page: 'https://freesound.org/people/yzhamua/sounds/188655/', by: 'yzhamua', when: 'rain, window with drops, umbrella, grey day' },
  { id: 'rain_birds', kind: 'nature', name: 'Дождь и птицы', url: `${FS}/521/521360_7241289-hq.mp3`, page: 'https://freesound.org/people/BurghRecords/sounds/521360/', by: 'BurghRecords', when: 'light rain in a garden or forest, after rain' },
  { id: 'birds', kind: 'nature', name: 'Птицы утром', url: `${FS}/463/463903_7241289-hq.mp3`, page: 'https://freesound.org/people/BurghRecords/sounds/463903/', by: 'BurghRecords', when: 'morning, dawn, Fajr, garden, trees, nature' },
  { id: 'city_morning', kind: 'nature', name: 'Утро в городе, птицы', url: `${FS}/342/342462_3840537-hq.mp3`, page: 'https://freesound.org/people/nick121087/sounds/342462/', by: 'nick121087', when: 'window over a city at dawn, balcony, rooftops' },
  { id: 'fountain', kind: 'nature', name: 'Фонтан во дворе', url: `${FS}/276/276279_4451798-hq.mp3`, page: 'https://freesound.org/people/blukotek/sounds/276279/', by: 'blukotek', when: 'courtyard of a mosque, fountain, ablution place, tiles' },
  { id: 'wind', kind: 'nature', name: 'Тихий ветер, пустыня', url: `${FS}/697/697217_7678208-hq.mp3`, page: 'https://freesound.org/people/dhallcomposer/sounds/697217/', by: 'dhallcomposer', when: 'desert, dunes, open plain, journey, umrah road' },
  { id: 'crickets', kind: 'nature', name: 'Ночь, сверчки', url: `${FS}/245/245834_4205952-hq.mp3`, page: 'https://freesound.org/people/PhilllChabbb/sounds/245834/', by: 'PhilllChabbb', when: 'night, Isha, tahajjud, stars, quiet evening outside' },
  { id: 'fire', kind: 'nature', name: 'Огонь, костёр', url: `${FS}/350/350757_2472895-hq.mp3`, page: 'https://freesound.org/people/aerror/sounds/350757/', by: 'aerror', when: 'fire, fireplace, tea on fire, winter evening' },
  // 14.12.2026: places, home, weather, travel (beds) and short sounds at a second (fx) — all CC0, checked on Freesound
  { id: 'tap', kind: 'fx', group: 'app', name: "Нажатие кнопки", url: `${FS}/253/253168_4404552-hq.mp3`, page: 'https://freesound.org/people/suntemple/sounds/253168/', by: "suntemple", when: "a tap on a button of the app, choosing", vol: 0.6 },
  { id: 'tap_soft', kind: 'fx', group: 'app', name: "Мягкий клик", url: `${FS}/528/528561_10360410-hq.mp3`, page: 'https://freesound.org/people/Jummit/sounds/528561/', by: "Jummit", when: "a soft tap, ticking a habit, a gentle choice", vol: 0.6 },
  { id: 'swipe', kind: 'fx', group: 'app', name: "Свайп", url: `${FS}/877/877976_19512113-hq.mp3`, page: 'https://freesound.org/people/Qvantor/sounds/877976/', by: "Qvantor", when: "a swipe on the phone, the next screen, a card slides", vol: 0.6 },
  { id: 'page', kind: 'fx', group: 'app', name: "Перелистывание страницы", url: `${FS}/136/136778_2207512-hq.mp3`, page: 'https://freesound.org/people/davidbain/sounds/136778/', by: "davidbain", when: "turning a page of the Quran or a book, a new chapter", vol: 0.7 },
  { id: 'done', kind: 'fx', group: 'app', name: "Галочка «выполнено»", url: `${FS}/625/625174_13251199-hq.mp3`, page: 'https://freesound.org/people/GabFitzgerald/sounds/625174/', by: "GabFitzgerald", when: "a habit marked done, a goal reached, success", vol: 0.6 },
  { id: 'chime', kind: 'fx', group: 'app', name: "Мягкое уведомление", url: `${FS}/380/380482_6512973-hq.mp3`, page: 'https://freesound.org/people/Jofae/sounds/380482/', by: "Jofae", when: "a notification of the app, a reminder of the prayer", vol: 0.6 },
  { id: 'notify', kind: 'fx', group: 'app', name: "Уведомление", url: `${FS}/235/235911_2391840-hq.mp3`, page: 'https://freesound.org/people/yfjesse/sounds/235911/', by: "yfjesse", when: "a message arrives, a reminder pops up", vol: 0.6 },
  { id: 'pop', kind: 'fx', group: 'app', name: "Поп", url: `${FS}/537/537061_7117640-hq.mp3`, page: 'https://freesound.org/people/ImAFoley/sounds/537061/', by: "ImAFoley", when: "a message bubble, a sticker, something appears", vol: 0.6 },
  { id: 'typing', kind: 'fx', group: 'app', name: "Печать на клавиатуре", url: `${FS}/323/323432_4347097-hq.mp3`, page: 'https://freesound.org/people/Alivvie/sounds/323432/', by: "Alivvie", when: "typing a message, writing a plan, a search", vol: 0.5 },
  { id: 'phone', kind: 'fx', group: 'app', name: "Тапы по экрану", url: `${FS}/704/704862_2628405-hq.mp3`, page: 'https://freesound.org/people/jentlemen/sounds/704862/', by: "jentlemen", when: "fingers tapping a phone screen", vol: 0.6 },
  { id: 'shutter', kind: 'fx', group: 'app', name: "Затвор камеры", url: `${FS}/431/431588_2339776-hq.mp3`, page: 'https://freesound.org/people/pooky1/sounds/431588/', by: "pooky1", when: "a photo is taken, the halal scanner, a moment kept", vol: 0.7 },
  { id: 'mouse', kind: 'fx', group: 'app', name: "Клик мыши", url: `${FS}/678/678248_7806746-hq.mp3`, page: 'https://freesound.org/people/Pixeliota/sounds/678248/', by: "Pixeliota", when: "a click on a computer, the website", vol: 0.6 },
  { id: 'cash', kind: 'fx', group: 'app', name: "Касса", url: `${FS}/209/209578_2558531-hq.mp3`, page: 'https://freesound.org/people/Zott820/sounds/209578/', by: "Zott820", when: "a purchase, the shopping basket, sadaqa counted", vol: 0.5 },
  { id: 'whoosh', kind: 'fx', group: 'move', name: "Вжух", url: `${FS}/60/60013_71257-hq.mp3`, page: 'https://freesound.org/people/qubodup/sounds/60013/', by: "qubodup", when: "a fast transition between scenes, a title flies in", vol: 0.6 },
  { id: 'whoosh2', kind: 'fx', group: 'move', name: "Быстрый вжух", url: `${FS}/683/683101_6253486-hq.mp3`, page: 'https://freesound.org/people/florianreichelt/sounds/683101/', by: "florianreichelt", when: "a quick move, a swipe of the camera", vol: 0.6 },
  { id: 'whoosh_soft', kind: 'fx', group: 'move', name: "Мягкий вжух", url: `${FS}/71/71852_1062668-hq.mp3`, page: 'https://freesound.org/people/ludvique/sounds/71852/', by: "ludvique", when: "a soft transition, text appears gently", vol: 0.5 },
  { id: 'impact', kind: 'fx', group: 'move', name: "Удар в кадре", url: `${FS}/177/177242_3277771-hq.mp3`, page: 'https://freesound.org/people/deleted_user_3277771/sounds/177242/', by: "deleted_user_3277771", when: "a strong turn, the key moment, a big title (sparingly)", vol: 0.5 },
  { id: 'clap', kind: 'fx', group: 'move', name: "Хлопок", url: `${FS}/509/509526_8027050-hq.mp3`, page: 'https://freesound.org/people/synthnisse/sounds/509526/', by: "synthnisse", when: "one clap, «start», an idea", vol: 0.6 },
  { id: 'breath', kind: 'fx', group: 'body', name: "Глубокий вдох", url: `${FS}/512/512741_2587400-hq.mp3`, page: 'https://freesound.org/people/exe2be/sounds/512741/', by: "exe2be", when: "a deep breath before something hard, calm", vol: 0.6 },
  { id: 'pour', kind: 'fx', group: 'home', name: "Чай наливается", url: `${FS}/658/658711_11755334-hq.mp3`, page: 'https://freesound.org/people/tlabrant1/sounds/658711/', by: "tlabrant1", when: "tea poured into a cup, a family evening", vol: 0.6 },
  { id: 'cup', kind: 'fx', group: 'home', name: "Чашка о блюдце", url: `${FS}/568/568758_485650-hq.mp3`, page: 'https://freesound.org/people/bowlingballout/sounds/568758/', by: "bowlingballout", when: "a cup set down on a saucer", vol: 0.7 },
  { id: 'steps', kind: 'fx', group: 'home', name: "Шаги в доме", url: `${FS}/366/366111_6366356-hq.mp3`, page: 'https://freesound.org/people/WakuWakuWakuWaku/sounds/366111/', by: "WakuWakuWakuWaku", when: "steps in a quiet house, going to pray", vol: 0.6 },
  { id: 'door', kind: 'fx', group: 'home', name: "Дверь закрылась", url: `${FS}/117/117614_1160789-hq.mp3`, page: 'https://freesound.org/people/soundmary/sounds/117614/', by: "soundmary", when: "a door closes, coming home, leaving for the mosque", vol: 0.6 },
  { id: 'alarm', kind: 'fx', group: 'home', name: "Будильник", url: `${FS}/219/219244_4082826-hq.mp3`, page: 'https://freesound.org/people/ZyryTSounds/sounds/219244/', by: "ZyryTSounds", when: "an alarm clock rings, waking for Fajr", vol: 0.5 },
  { id: 'meow', kind: 'fx', group: 'home', name: "Мяуканье кошки", url: `${FS}/362/362652_5966858-hq.mp3`, page: 'https://freesound.org/people/TRNGLE/sounds/362652/', by: "TRNGLE", when: "a cat meows (cats are loved in Islam)", vol: 0.5 },
  { id: 'seatbelt', kind: 'fx', group: 'travel', name: "Сигнал в самолёте", url: `${FS}/670/670297_2247456-hq.mp3`, page: 'https://freesound.org/people/Kinoton/sounds/670297/', by: "Kinoton", when: "the seatbelt sign in a plane, the journey to Umrah begins", vol: 0.6 },
  { id: 'heartbeat', kind: 'nature', group: 'body', name: "Сердцебиение", url: `${FS}/21/21409_106798-hq.mp3`, page: 'https://freesound.org/people/greyseraphim/sounds/21409/', by: "greyseraphim", when: "a heartbeat, tension, a moment of truth", vol: 0.3 },
  { id: 'clock', kind: 'nature', group: 'home', name: "Часы тикают", url: `${FS}/237/237210_4280150-hq.mp3`, page: 'https://freesound.org/people/Mortifreshman/sounds/237210/', by: "Mortifreshman", when: "a clock ticking, time running, the last third of the night", vol: 0.3 },
  { id: 'kettle', kind: 'nature', group: 'home', name: "Чайник закипает", url: `${FS}/239/239005_1149179-hq.mp3`, page: 'https://freesound.org/people/squashy555/sounds/239005/', by: "squashy555", when: "a kettle boiling in the kitchen, morning at home", vol: 0.25 },
  { id: 'writing', kind: 'nature', group: 'home', name: "Пишут на бумаге", url: `${FS}/234/234016_3735801-hq.mp3`, page: 'https://freesound.org/people/rivernile7/sounds/234016/', by: "rivernile7", when: "a pen writing on paper, a plan, a journal, studying", vol: 0.3 },
  { id: 'stove', kind: 'nature', group: 'home', name: "Огонь в печи", url: `${FS}/532/532191_9735871-hq.mp3`, page: 'https://freesound.org/people/mcmikai/sounds/532191/', by: "mcmikai", when: "fire in a stove, a warm winter home", vol: 0.25 },
  { id: 'purr', kind: 'nature', group: 'home', name: "Кошка мурлычет", url: `${FS}/260/260881_525245-hq.mp3`, page: 'https://freesound.org/people/Trautwein/sounds/260881/', by: "Trautwein", when: "a cat purring on a lap, calm at home", vol: 0.3 },
  { id: 'haram', kind: 'nature', group: 'place', name: "У Каабы, молитва толпы", url: `${FS}/588/588636_12244617-hq.mp3`, page: 'https://freesound.org/people/Urkki69/sounds/588636/', by: "Urkki69", when: "the Haram in Mecca near the Kaaba, crowds praying, Umrah", vol: 0.3 },
  { id: 'cafe', kind: 'nature', group: 'place', name: "Кафе, разговоры", url: `${FS}/482/482990_8972317-hq.mp3`, page: 'https://freesound.org/people/priesjensen/sounds/482990/', by: "priesjensen", when: "people talking in a cafe, meeting a brother", vol: 0.2 },
  { id: 'street', kind: 'nature', group: 'place', name: "Городская улица", url: `${FS}/36/36734_43834-hq.mp3`, page: 'https://freesound.org/people/moxobna/sounds/36734/', by: "moxobna", when: "a city street by day, life outside", vol: 0.2 },
  { id: 'night_city', kind: 'nature', group: 'place', name: "Ночной город", url: `${FS}/237/237329_3435865-hq.mp3`, page: 'https://freesound.org/people/Soundkrampf/sounds/237329/', by: "Soundkrampf", when: "a city at night, Isha, walking home", vol: 0.2 },
  { id: 'crowd', kind: 'nature', group: 'place', name: "Людный зал", url: `${FS}/465/465699_9159316-hq.mp3`, page: 'https://freesound.org/people/Breviceps/sounds/465699/', by: "Breviceps", when: "a busy room, a gathering, a lecture before it starts", vol: 0.2 },
  { id: 'classroom', kind: 'nature', group: 'place', name: "Класс", url: `${FS}/258/258094_1218676-hq.mp3`, page: 'https://freesound.org/people/joedeshon/sounds/258094/', by: "joedeshon", when: "a classroom, students, learning", vol: 0.2 },
  { id: 'office', kind: 'nature', group: 'place', name: "Офис", url: `${FS}/108/108695_1779874-hq.mp3`, page: 'https://freesound.org/people/DiArchangeli/sounds/108695/', by: "DiArchangeli", when: "an office, work, a busy day", vol: 0.2 },
  { id: 'playground', kind: 'nature', group: 'place', name: "Дети играют вдали", url: `${FS}/84/84359_57789-hq.mp3`, page: 'https://freesound.org/people/cognito%20perceptu/sounds/84359/', by: "cognito perceptu", when: "children playing in the distance, a park, family", vol: 0.2 },
  { id: 'harbor', kind: 'nature', group: 'place', name: "Гавань, чайки", url: `${FS}/208/208074_422852-hq.mp3`, page: 'https://freesound.org/people/Further_Roman/sounds/208074/', by: "Further_Roman", when: "a harbour with seagulls, the sea in a town", vol: 0.25 },
  { id: 'train', kind: 'nature', group: 'travel', name: "В поезде", url: `${FS}/347/347425_6331623-hq.mp3`, page: 'https://freesound.org/people/FloLogramm/sounds/347425/', by: "FloLogramm", when: "inside a train, a journey", vol: 0.25 },
  { id: 'plane', kind: 'nature', group: 'travel', name: "В самолёте", url: `${FS}/325/325845_5624770-hq.mp3`, page: 'https://freesound.org/people/Daveshu88/sounds/325845/', by: "Daveshu88", when: "inside a plane cabin, flying to Umrah", vol: 0.25 },
  { id: 'car', kind: 'nature', group: 'travel', name: "В машине", url: `${FS}/320/320228_3658619-hq.mp3`, page: 'https://freesound.org/people/Kukensius/sounds/320228/', by: "Kukensius", when: "inside a car driving, a road trip", vol: 0.25 },
  { id: 'thunder', kind: 'nature', group: 'weather', name: "Гроза и дождь", url: `${FS}/237/237729_3839718-hq.mp3`, page: 'https://freesound.org/people/FlatHill/sounds/237729/', by: "FlatHill", when: "a storm with rain and thunder, dua in the rain", vol: 0.25 },
  { id: 'wind_trees', kind: 'nature', group: 'weather', name: "Ветер в деревьях", url: `${FS}/538/538197_11335579-hq.mp3`, page: 'https://freesound.org/people/HighPeakEmma/sounds/538197/', by: "HighPeakEmma", when: "wind in the trees, autumn, a park", vol: 0.25 },
  { id: 'tap_water', kind: 'nature', group: 'water', name: "Вода из крана", url: `${FS}/212/212177_140737-hq.mp3`, page: 'https://freesound.org/people/OwlStorm/sounds/212177/', by: "OwlStorm", when: "water running from a tap, wudu at home", vol: 0.25 },
  { id: 'wash', kind: 'nature', group: 'water', name: "Омовение рук", url: `${FS}/257/257960_3025911-hq.mp3`, page: 'https://freesound.org/people/FillSoko/sounds/257960/', by: "FillSoko", when: "washing hands, wudu", vol: 0.3 },
  { id: 'drip', kind: 'nature', group: 'water', name: "Капли воды", url: `${FS}/177/177958_985466-hq.mp3`, page: 'https://freesound.org/people/Sclolex/sounds/177958/', by: "Sclolex", when: "water dripping, a quiet cave, patience", vol: 0.25 },
  { id: 'forest', kind: 'nature', group: 'nature', name: "Лес", url: `${FS}/385/385280_2341984-hq.mp3`, page: 'https://freesound.org/people/bajko/sounds/385280/', by: "bajko", when: "a forest with birds, a walk, reflection on creation", vol: 0.25 },
  { id: 'adhan_minaret', kind: 'adhan', name: "Азан с минарета", url: `${FS}/677/677581_1934171-hq.mp3`, page: 'https://freesound.org/people/AugustSandberg/sounds/677581/', by: "AugustSandberg", vol: 0.6 },
  { id: 'adhan_evening', kind: 'adhan', name: "Вечерний азан вдали", url: `${FS}/520/520233_623488-hq.mp3`, page: 'https://freesound.org/people/blaukreuz/sounds/520233/', by: "blaukreuz", vol: 0.6 },
  { id: 'souk', kind: 'nature', group: 'place', name: "Восточный базар", url: `${FS}/520/520227_623488-hq.mp3`, page: 'https://freesound.org/people/blaukreuz/sounds/520227/', by: "blaukreuz", when: "a souk, an old market in a Muslim city", vol: 0.2 },
  { id: 'rain_inside', kind: 'nature', group: 'weather', name: "Дождь за окном", url: `${FS}/161/161705_1116512-hq.mp3`, page: 'https://freesound.org/people/allrealsound/sounds/161705/', by: "allrealsound", when: "rain heard from inside, cosy, dua when it rains", vol: 0.3 },
  { id: 'knock', kind: 'fx', group: 'home', name: "Стук в дверь", url: `${FS}/194/194365_3035766-hq.mp3`, page: 'https://freesound.org/people/Macif/sounds/194365/', by: "Macif", when: "a knock on the door, a guest, a neighbour", vol: 0.6 },
  { id: 'coins', kind: 'fx', group: 'app', name: "Монеты", url: `${FS}/17/17502_60285-hq.mp3`, page: 'https://freesound.org/people/Jace/sounds/17502/', by: "Jace", when: "coins dropped, sadaqa, zakat, a box for charity", vol: 0.6 },
  { id: 'kids_laugh', kind: 'fx', group: 'body', name: "Детский смех", url: `${FS}/371/371342_5302340-hq.mp3`, page: 'https://freesound.org/people/Iamgiorgio/sounds/371342/', by: "Iamgiorgio", when: "children laugh, joy in the family (never shown close)", vol: 0.5 },
  { id: 'paper', kind: 'fx', group: 'home', name: "Шорох бумаги", url: `${FS}/181/181774_3153523-hq.mp3`, page: 'https://freesound.org/people/keweldog/sounds/181774/', by: "keweldog", when: "rustling paper, a list, a note", vol: 0.5 },
  { id: 'book_close', kind: 'fx', group: 'home', name: "Книга закрылась", url: `${FS}/399/399669_7386498-hq.mp3`, page: 'https://freesound.org/people/SoundsForHim/sounds/399669/', by: "SoundsForHim", when: "a book closes, the end of a lesson", vol: 0.6 },
  { id: 'correct', kind: 'fx', group: 'app', name: "Верный ответ", url: `${FS}/335/335908_5865517-hq.mp3`, page: 'https://freesound.org/people/LittleRainySeasons/sounds/335908/', by: "LittleRainySeasons", when: "a right answer in a test, a level done", vol: 0.5 },
  { id: 'sigh', kind: 'fx', group: 'body', name: "Вздох", url: `${FS}/265/265249_4989900-hq.mp3`, page: 'https://freesound.org/people/wjtaylor/sounds/265249/', by: "wjtaylor", when: "a sigh, tiredness, relief", vol: 0.5 },
  { id: 'chirp', kind: 'fx', group: 'nature', name: "Одна птица", url: `${FS}/233/233255_2531187-hq.mp3`, page: 'https://freesound.org/people/alegemaate/sounds/233255/', by: "alegemaate", when: "one bird chirps, morning comes, a pause", vol: 0.5 },
  { id: 'adhan', kind: 'adhan', name: 'Красивый азан', url: 'https://upload.wikimedia.org/wikipedia/commons/b/b0/Beautiful_adhan.ogg', page: 'https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg', by: 'Adam-synagda, Wikimedia Commons' },
  { id: 'adhan_cairo', kind: 'adhan', name: 'Азан в Каире, парк аль-Азхар', url: `${FS}/683/683120_8105512-hq.mp3`, page: 'https://freesound.org/people/AhmadAiuby/sounds/683120/', by: 'AhmadAiuby' },
  { id: 'adhan_tr', kind: 'adhan', name: 'Азан, Турция', url: `${FS}/639/639494_12946258-hq.mp3`, page: 'https://freesound.org/people/sonically_sound/sounds/639494/', by: 'sonically_sound' },
  { id: 'adhan_sea', kind: 'adhan', name: 'Азан у моря, Кусейр', url: `${FS}/555/555065_8105512-hq.mp3`, page: 'https://freesound.org/people/AhmadAiuby/sounds/555065/', by: 'AhmadAiuby' },
];
/** kind nature = a bed under the whole reel (nature, places, home, weather); kind fx = a short sound at one second (14.12.2026). */
export const NATURE = SOUNDS.filter((s) => s.kind === 'nature').map((s) => s.id);
export const FX = SOUNDS.filter((s) => s.kind === 'fx').map((s) => s.id);
/** For the prompts: «id = when» of the beds and of the short sounds. */
export const bedsText = () => SOUNDS.filter((x) => x.kind === 'nature').map((x) => `${x.id} = ${x.when}`).join('; ');
export const fxText = () => SOUNDS.filter((x) => x.kind === 'fx').map((x) => `${x.id} = ${x.when}`).join('; ');
export const soundOf = (id) => SOUNDS.find((s) => s.id === id) || null;
/** Background about 25 %, the adhan about 60 % (mockup). */
export const volOf = (snd) => { const s = soundOf(snd?.id); const v = Number(snd?.vol); return Number.isFinite(v) && v > 0 ? Math.min(1, v) : s?.vol || (s?.kind === 'adhan' ? 0.6 : 0.25); };

// ---------- captions (ASS for libass: ffmpeg-static has no drawtext) ----------
export const FONTS = { manrope: { file: 'Manrope-ExtraBold.ttf', name: 'Manrope ExtraBold', bold: 0, italic: 0 }, lora: { file: 'Lora-SemiBoldItalic.ttf', name: 'Lora SemiBold', bold: 0, italic: -1 }, rubik: { file: 'Rubik-Bold.ttf', name: 'Rubik', bold: -1, italic: 0 } };
export const STYLES = ['calm', 'box', 'title'];
const assText = (t) => String(t || '').replace(/[{}\\]/g, '').replace(/\s*\n\s*/g, '\\N').trim();
const ts = (s) => { const x = Math.max(0, s); const h = Math.floor(x / 3600); const m = Math.floor((x % 3600) / 60); const sec = (x % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${sec}`; };
/** Lines of the captions [{a, b, t}] in seconds, fitted into the video: in order, each at least 1.5 s, the last until the end. */
export function fitLines(lines, dur) {
  const ls = (Array.isArray(lines) ? lines : []).map((l) => ({ a: Number(l.a) || 0, b: Number(l.b) || 0, t: String(l.t || '').trim().slice(0, 84) })).filter((l) => l.t).slice(0, 6);
  if (!ls.length) return [];
  const step = dur / ls.length;
  return ls.map((l, i) => {
    let a = l.b > l.a && l.a >= 0 && l.a < dur ? l.a : i * step;
    let b = l.b > l.a ? Math.min(l.b, dur) : (i + 1) * step;
    if (b - a < 1.5) b = Math.min(dur, a + 1.5);
    if (i === ls.length - 1 && dur - b < 1) b = dur;
    a = +a.toFixed(2); b = +b.toFixed(2);
    return { a, b, t: l.t };
  }).filter((l) => l.b > l.a);
}
export function assOf(subs, dur, W = 720, H = 1280, { labels = [], end = null } = {}) {
  const f = FONTS[subs?.font] || FONTS.manrope;
  const st = STYLES.includes(subs?.style) ? subs.style : 'box';
  const k = H / 1280;
  // colours are &HAABBGGRR
  const S = {
    calm: { size: 54, fore: '&H00FFFFFF', out: '&H00201810', back: '&H96000000', border: 1, outline: 2.5, shadow: 2, align: 2, mv: 230 },
    box: { size: 48, fore: '&H001C212B', out: '&H14F0F8FF', back: '&H14F0F8FF', border: 3, outline: 10, shadow: 0, align: 2, mv: 240 },
    title: { size: 66, fore: '&H00FFFFFF', out: '&H00201810', back: '&H80000000', border: 1, outline: 1.5, shadow: 3, align: 8, mv: 170 },
  }[st];
  const lines = subs?.on ? fitLines(subs?.lines, dur) : [];
  const lab = (Array.isArray(labels) ? labels : []).filter((l) => l && l.t && l.b > l.a);
  const fl = FONTS.manrope;
  // the name of a thing (bottom left, above the captions): a parchment box, the small word in garnet
  const labEv = lab.map((l) => `Dialogue: 1,${ts(l.a)},${ts(l.b)},L,,0,0,0,,{\\fad(200,200)}${l.k ? `{\\c&H431D7A&\\fs${Math.round(22 * k)}}${assText(l.k)}\\N{\\c&H2B211C&\\fs${Math.round(34 * k)}}` : ''}${assText(l.t)}`);
  // the end card: the words under the logo (the logo itself is laid by ffmpeg)
  const endEv = end ? [
    `Dialogue: 2,${ts(end.a)},${ts(end.b)},E,,0,0,0,,{\\an5\\pos(${Math.round(W / 2)},${Math.round(H * 0.56)})\\fad(250,0)}Living Muslim`,
    `Dialogue: 2,${ts(end.a)},${ts(end.b)},E,,0,0,0,,{\\an5\\pos(${Math.round(W / 2)},${Math.round(H * 0.61)})\\fs${Math.round(30 * k)}\\fad(250,0)}living-muslim.app`,
    ...(end.t ? [`Dialogue: 2,${ts(end.a)},${ts(end.b)},B,,0,0,0,,{\\an5\\pos(${Math.round(W / 2)},${Math.round(H * 0.67)})\\fad(250,0)}${assText(end.t)}`] : []),
  ] : [];
  return { lines, n: lines.length + lab.length + endEv.length, text: `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: S,${f.name},${Math.round(S.size * k)},${S.fore},${S.fore},${S.out},${S.back},${f.bold},${f.italic},0,0,100,100,0,0,${S.border},${S.outline},${S.shadow},${S.align},${Math.round(64 * k)},${Math.round(64 * k)},${Math.round(S.mv * k)},1
Style: L,${fl.name},${Math.round(34 * k)},&H002B211C,&H002B211C,&H0AF0FAFF,&H0AF0FAFF,0,0,0,0,100,100,0,0,3,9,0,1,${Math.round(40 * k)},${Math.round(40 * k)},${Math.round(440 * k)},1
Style: E,${fl.name},${Math.round(56 * k)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
Style: B,${fl.name},${Math.round(30 * k)},&H001C212B,&H001C212B,&H007AC2F2,&H007AC2F2,0,0,0,0,100,100,0,0,3,10,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${[...lines.map((l) => `Dialogue: 0,${ts(l.a)},${ts(l.b)},S,,0,0,0,,{\\fad(250,250)}${assText(l.t)}`), ...labEv, ...endEv].join('\n')}
` };
}

// ---------- ffmpeg ----------
export const FONT_DIR = path.join(process.cwd(), 'api', '_safir_fonts');
export async function ffmpegBin() {
  // vercel.json ships node_modules/ffmpeg-static/ffmpeg with api/push-tick.js only (80 MB), not with every function
  for (const p of [process.env.FFMPEG_PATH, path.join(process.cwd(), 'node_modules', 'ffmpeg-static', 'ffmpeg')].filter(Boolean)) {
    try { await access(p, constants.X_OK); return p; } catch { /* not executable? */ }
    try {
      await access(p);
      // the bundle can lose the executable bit: a copy in /tmp
      const t = path.join(tmpdir(), 'ffmpeg');
      try { await access(t, constants.X_OK); return t; } catch { await copyFile(p, t); await chmod(t, 0o755); return t; }
    } catch { /* next */ }
  }
  throw new Error('mix: no ffmpeg');
}
export function run(bin, args, ms = 240000) {
  return new Promise((ok, bad) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('mix: timeout')); }, ms);
    p.on('close', (c) => { clearTimeout(t); c === 0 ? ok(err) : bad(new Error(`mix: ffmpeg ${c} ${err.split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300)}`)); });
    p.on('error', (e) => { clearTimeout(t); bad(e); });
  });
}
export async function probe(bin, file) {
  const out = await new Promise((ok) => { const p = spawn(bin, ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] }); let e = ''; p.stderr.on('data', (d) => { e += d; }); p.on('close', () => ok(e)); });
  const m = out.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const v = out.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  return { dur: m ? (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]) : 0, w: v ? +v[1] : 720, h: v ? +v[2] : 1280 };
}
async function fetchBuf(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'LivingMuslim/1.0 (+https://living-muslim.app)' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`mix: sound ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/** Does this item need a mix at all: a sound, short sounds, captions, names of things, the logo or the end card. */
export const wantsMix = (sc, brand = null, labels = []) => Boolean(soundOf(sc?.sound?.id) || fxOf(sc).length || (sc?.subs?.on && (sc.subs.lines || []).some((l) => String(l?.t || '').trim())) || (labels || []).length || (brand && (brand.logo !== 'off' || brand.end)));
export const LOGO = path.join(FONT_DIR, 'logo.png');
/** Short sounds at a second of the reel (14.12.2026: a tap, a page, a whoosh): script.fx [{id, at, vol?}], at most 8. */
export const FX_MAX = 8;
export function fxOf(sc, dur = 600) {
  return (Array.isArray(sc?.fx) ? sc.fx : []).map((f) => ({ id: String(f?.id || ''), at: Math.max(0, Number(f?.at) || 0), vol: Number(f?.vol) || 0 }))
    .filter((f) => soundOf(f.id)?.kind === 'fx' && f.at < dur).sort((a, b) => a.at - b.at).slice(0, FX_MAX);
}

/**
 * raw video (Buffer) + script.sound + script.subs → mp4 Buffer (H.264 + AAC).
 * getSound(url) can be swapped in tests; by default the recording is fetched from its CC0 source.
 */
export async function mixVideo(raw, { sound, subs, fx, brand = null, labels = [] } = {}, { getSound = fetchBuf } = {}) {
  const bin = await ffmpegBin();
  const dir = await mkdtemp(path.join(tmpdir(), 'safir-'));
  try {
    const vin = path.join(dir, 'in.mp4');
    await writeFile(vin, raw);
    const { dur, w: w0, h: h0 } = await probe(bin, vin);
    if (!dur) throw new Error('mix: no video');
    // even sizes for H.264; the end card of the brand makes the reel 2 s longer
    const w = w0 - (w0 % 2);
    const h = h0 - (h0 % 2);
    const logo = brand && brand.logo !== 'off';
    const endD = brand?.end ? END_DUR : 0;
    const total = dur + endD;
    const args = ['-hide_banner', '-y', '-i', vin];
    let nIn = 1;
    const logoIn = (logo || endD) ? nIn++ : -1;
    if (logoIn > 0) args.push('-loop', '1', '-framerate', '30', '-t', total.toFixed(2), '-i', LOGO);
    const s = soundOf(sound?.id);
    let af = null;
    if (s) {
      const ain = path.join(dir, 'snd');
      await writeFile(ain, await getSound(s.url));
      if (s.kind === 'nature') args.push('-stream_loop', '-1');
      args.push('-i', ain);
      const sIn = nIn++;
      const v = volOf(sound).toFixed(2);
      const outAt = Math.max(0, total - (s.kind === 'adhan' ? 1.5 : 1)).toFixed(2);
      // the adhan starts at its first word (silence cut), the nature sound fades in; both fade out at the end
      af = `[${sIn}:a]${s.kind === 'adhan' ? 'silenceremove=start_periods=1:start_threshold=-38dB:start_silence=0.1,' : ''}aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:${total.toFixed(2)},asetpts=N/SR/TB,volume=${v},afade=t=in:d=${s.kind === 'adhan' ? 0.3 : 1},afade=t=out:st=${outAt}:d=${s.kind === 'adhan' ? 1.5 : 1}[a]`;
    }
    // short sounds on top, each at its second (a tap, a page, a whoosh): at most 4 s each, louder than the bed
    const shots = fxOf({ fx }, dur - 0.1);
    if (shots.length) {
      const legs = [];
      let k = nIn;
      if (af) { af = af.replace(/\[a\]$/, '[bed]'); legs.push('[bed]'); }
      for (const [i, f] of shots.entries()) {
        const z = soundOf(f.id);
        const fin = path.join(dir, `fx${i}`);
        await writeFile(fin, await getSound(z.url));
        args.push('-i', fin);
        const ms = Math.round(f.at * 1000);
        const vol = (f.vol > 0 ? Math.min(1, f.vol) : z.vol || 0.7).toFixed(2);
        af = `${af ? `${af};` : ''}[${k}:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:4,asetpts=N/SR/TB,volume=${vol},afade=t=out:st=3.6:d=0.4,adelay=${ms}|${ms}[f${i}]`;
        legs.push(`[f${i}]`);
        k++;
        nIn++;
      }
      af += `;${legs.join('')}amix=inputs=${legs.length}:duration=longest:normalize=0,apad,atrim=0:${total.toFixed(2)}[a]`;
    }
    const ass = assOf(subs, dur, w, h, { labels, end: endD ? { a: dur, b: total, t: brand.end_t } : null });
    // the picture: the reel (+ the logo in a corner) → (+ the end card: the logo big on green) → the words on top
    const vs = [`[0:v]scale=${w}:${h},setsar=1,fps=30,format=yuv420p[v0]`];
    let cur = '[v0]';
    if (logo && endD) vs.push(`[${logoIn}:v]split=2[lgA][lgB]`);
    const lgA = logo && endD ? '[lgA]' : `[${logoIn}:v]`;
    const lgB = logo && endD ? '[lgB]' : `[${logoIn}:v]`;
    if (logo) {
      const lw = Math.round(w * 0.1) - (Math.round(w * 0.1) % 2);
      const m = Math.round(w * 0.035);
      vs.push(`${lgA}scale=${lw}:${lw},format=rgba,colorchannelmixer=aa=0.92[lg]`, `${cur}[lg]overlay=${brand.logo === 'tl' ? m : `W-w-${m}`}:${m}:shortest=1[v1]`);
      cur = '[v1]';
    }
    if (endD) {
      const ew = Math.round(w * 0.26) - (Math.round(w * 0.26) % 2);
      vs.push(`color=c=0x1e4d3a:s=${w}x${h}:r=30:d=${endD.toFixed(2)},format=yuv420p[ec]`, `${lgB}trim=0:${endD.toFixed(2)},setpts=PTS-STARTPTS,scale=${ew}:${ew}[lb]`,
        `[ec][lb]overlay=(W-w)/2:H*0.36:shortest=1,format=yuv420p,setsar=1[e1]`, `${cur}[e1]concat=n=2:v=1:a=0[v2]`);
      cur = '[v2]';
    }
    if (ass.n) {
      const af2 = path.join(dir, 'subs.ass');
      await writeFile(af2, ass.text);
      vs.push(`${cur}ass=${af2}:fontsdir=${FONT_DIR}[v]`);
    } else vs.push(`${cur}null[v]`);
    const vf = vs.join(';');
    const filters = [vf, af].filter(Boolean);
    args.push('-filter_complex', filters.join(';'));
    args.push('-map', '[v]');
    if (af) args.push('-map', '[a]');
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p');
    if (af) args.push('-c:a', 'aac', '-b:a', '128k');
    args.push('-t', total.toFixed(2), '-movflags', '+faststart', path.join(dir, 'out.mp4'));
    await run(bin, args);
    return await readFile(path.join(dir, 'out.mp4'));
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

// ---------- a reel in scenes (14.12.2026) ----------
/** A real screenshot of the app in a phone frame on the green of the brand: a still 720×1280 PNG. */
export async function screenCard(shot, W = 720, H = 1280) {
  const sharp = (await import('sharp')).default;
  // the phone has the shape of the screenshot (no part of the screen is cut), at most 84 % of the height
  const meta = await sharp(shot).metadata();
  const ratio = meta.width && meta.height ? meta.height / meta.width : 2.16;
  const b = Math.round(W * 0.022);
  let pw = Math.round(W * 0.7);
  let ph = Math.round((pw - b * 2) * ratio + b * 2);
  if (ph > H * 0.84) { ph = Math.round(H * 0.84); pw = Math.round((ph - b * 2) / ratio + b * 2); }
  const sw = pw - b * 2;
  const sh = ph - b * 2;
  const r = Math.round(W * 0.07);
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#1e4d3a"/><stop offset="1" stop-color="#2e6b4a"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect x="${(W - pw) / 2 + 6}" y="${(H - ph) / 2 + 14}" width="${pw}" height="${ph}" rx="${r}" fill="#000" opacity=".28"/><rect x="${(W - pw) / 2}" y="${(H - ph) / 2}" width="${pw}" height="${ph}" rx="${r}" fill="#111"/></svg>`);
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}"><rect width="${sw}" height="${sh}" rx="${r - b}" fill="#fff"/></svg>`);
  const scr = await sharp(shot).resize(sw, sh, { fit: 'cover', position: 'top' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  return sharp(bg).composite([{ input: scr, left: Math.round((W - pw) / 2) + b, top: Math.round((H - ph) / 2) + b }]).png().toBuffer();
}
/** A picture (PNG/JPEG of any size) → JPEG 720×1280 for the first frame of a scene. */
export async function frameJpeg(img, W = 720, H = 1280) {
  const sharp = (await import('sharp')).default;
  return sharp(img).resize(W, H, { fit: 'cover' }).jpeg({ quality: 88 }).toBuffer();
}
/** The last frame of a video (JPEG): the first frame of the next shot, so the light and the table stay the same. */
export async function lastFrame(video) {
  const bin = await ffmpegBin();
  const dir = await mkdtemp(path.join(tmpdir(), 'safir-lf-'));
  try {
    const vin = path.join(dir, 'in.mp4');
    await writeFile(vin, video);
    await run(bin, ['-hide_banner', '-y', '-sseof', '-0.15', '-i', vin, '-frames:v', '1', '-q:v', '3', path.join(dir, 'last.jpg')], 60000);
    return await readFile(path.join(dir, 'last.jpg'));
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
/**
 * The scenes → one raw video (H.264, 720×1280, 30 fps, no sound): parts [{video: Buffer, cut: [a, b]} | {still: PNG, len}].
 * A still (a screen of the app) moves slowly (a soft push-in), so it looks filmed.
 */
export async function assembleScenes(parts, W = 720, H = 1280) {
  if (!parts.length) throw new Error('scenes: none');
  const bin = await ffmpegBin();
  const dir = await mkdtemp(path.join(tmpdir(), 'safir-sc-'));
  try {
    const args = ['-hide_banner', '-y'];
    const fs = [];
    for (const [i, p] of parts.entries()) {
      if (p.video) {
        const f = path.join(dir, `s${i}.mp4`);
        await writeFile(f, p.video);
        const { dur } = await probe(bin, f);
        const a = Math.max(0, Number(p.cut?.[0]) || 0);
        const e = Math.max(a + 0.5, (dur || 4) - Math.max(0, Number(p.cut?.[1]) || 0));
        args.push('-i', f);
        fs.push(`[${i}:v]trim=start=${a.toFixed(2)}:end=${e.toFixed(2)},setpts=PTS-STARTPTS,scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30,format=yuv420p[p${i}]`);
      } else {
        const f = path.join(dir, `s${i}.png`);
        await writeFile(f, p.still);
        const len = Math.max(1, Number(p.len) || 4);
        const n = Math.round(len * 30);
        args.push('-loop', '1', '-framerate', '30', '-t', len.toFixed(2), '-i', f);
        fs.push(`[${i}:v]scale=${W * 2}:${H * 2},zoompan=z='1+0.05*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=30,setsar=1,format=yuv420p[p${i}]`);
      }
    }
    fs.push(`${parts.map((_, i) => `[p${i}]`).join('')}concat=n=${parts.length}:v=1:a=0[v]`);
    args.push('-filter_complex', fs.join(';'), '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(dir, 'out.mp4'));
    await run(bin, args);
    return await readFile(path.join(dir, 'out.mp4'));
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
