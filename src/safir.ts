// «Сафир · соцсети» (08.12.2026, mockup /mnt/project-files/safir approved): data of «Штаб» → Сафир
// (supabase/safir.sql) and his server actions (api/ask.js op 'safir' → api/_safir.js).
// Plan of the week → «Утвердить» (free) → script + storyboard (cents) → «Снимать» (paid video) → «Опубликовать».
import type { CmCfg, CmRow } from './safirComments.js';
import type { FdCfg, FdRow } from './safirFind.js';
import { accessToken } from './auth';
import { loadShots } from './safirScenes';
import { TH_MAX, thLen, thText } from './safirThreads.js';
import { isOwn, ownProblems, ownText, ownTitle, withNet } from './safirOwn.js';
import { teamName } from './team';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type SfPlat = 'ig' | 'yt' | 'tg' | 'fb' | 'th';
export const SF_PLAT: Record<SfPlat, [string, string]> = { tg: ['Telegram', 'TG'], ig: ['Instagram', 'IG'], fb: ['Facebook', 'FB'], th: ['Threads', '@'], yt: ['YouTube Shorts', 'YT'] };
export const SF_PLATS = Object.keys(SF_PLAT) as SfPlat[];
/** The same keys and $ per second as api/_safir.js VIDEO. */
export const SF_VIDEO: Record<string, { n: string; s: number; durs?: number[]; min?: number; max?: number; note: string }> = {
  'google/veo-3.1-lite-generate-001': { n: 'Veo 3.1 Lite', s: 0.03, durs: [4, 6, 8], note: 'дёшево, до 8 секунд' },
  'bytedance/seedance-2.5-flash': { n: 'Seedance 2.5 Flash', s: 0.15, min: 4, max: 30, note: 'до 30 секунд одним куском' },
  'bytedance/seedance-2.5': { n: 'Seedance 2.5', s: 0.231, min: 4, max: 30, note: 'лучшее качество, до 30 секунд' },
};
export const SF_DEF_VIDEO = 'google/veo-3.1-lite-generate-001';
export function sfFitDur(model: string, dur: number): number {
  const m = SF_VIDEO[model] ?? SF_VIDEO[SF_DEF_VIDEO];
  const d = Math.round(Number(dur) || 8);
  if (m.durs) return m.durs.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
  return Math.max(m.min ?? 4, Math.min(m.max ?? 30, d));
}
export const sfEst = (model: string, dur: number) => +((SF_VIDEO[model] ?? SF_VIDEO[SF_DEF_VIDEO]).s * sfFitDur(model, dur)).toFixed(2);
/** The same list as api/_safir_mix.js SOUNDS (CC0: Freesound, Wikimedia Commons). Nature by default, the adhan only by the owner. */
const FS = 'https://cdn.freesound.org/previews';
export const SF_SOUND_GROUP: Record<string, string> = { nature: 'Природа', place: 'Места', home: 'Дом', weather: 'Погода', water: 'Вода', travel: 'Дорога', body: 'Человек', app: 'Приложение', move: 'Переходы' };
export interface SfFx { id: string; at: number }
export const SF_SOUNDS: { id: string; kind: 'nature' | 'adhan' | 'fx'; group?: string; name: string; icon: string; url: string; page: string; by: string; vol?: number }[] = [
  { id: 'sea', kind: 'nature', name: 'Море, волны', icon: '🌊', url: `${FS}/425/425632_3683160-hq.mp3`, page: 'https://freesound.org/people/molkko/sounds/425632/', by: 'molkko' },
  { id: 'sea_wind', kind: 'nature', name: 'Море и ветер', icon: '🌬', url: `${FS}/610/610292_13519256-hq.mp3`, page: 'https://freesound.org/people/aninaninanina/sounds/610292/', by: 'aninaninanina' },
  { id: 'brook', kind: 'nature', name: 'Ручей', icon: '💧', url: `${FS}/584/584269_5487341-hq.mp3`, page: 'https://freesound.org/people/SamsterBirdies/sounds/584269/', by: 'SamsterBirdies' },
  { id: 'rain', kind: 'nature', name: 'Дождь', icon: '🌧', url: `${FS}/188/188655_1178799-hq.mp3`, page: 'https://freesound.org/people/yzhamua/sounds/188655/', by: 'yzhamua' },
  { id: 'rain_birds', kind: 'nature', name: 'Дождь и птицы', icon: '🌦', url: `${FS}/521/521360_7241289-hq.mp3`, page: 'https://freesound.org/people/BurghRecords/sounds/521360/', by: 'BurghRecords' },
  { id: 'birds', kind: 'nature', name: 'Птицы утром', icon: '🐦', url: `${FS}/463/463903_7241289-hq.mp3`, page: 'https://freesound.org/people/BurghRecords/sounds/463903/', by: 'BurghRecords' },
  { id: 'city_morning', kind: 'nature', name: 'Утро в городе', icon: '🏙', url: `${FS}/342/342462_3840537-hq.mp3`, page: 'https://freesound.org/people/nick121087/sounds/342462/', by: 'nick121087' },
  { id: 'fountain', kind: 'nature', name: 'Фонтан во дворе', icon: '⛲', url: `${FS}/276/276279_4451798-hq.mp3`, page: 'https://freesound.org/people/blukotek/sounds/276279/', by: 'blukotek' },
  { id: 'wind', kind: 'nature', name: 'Ветер, пустыня', icon: '🏜', url: `${FS}/697/697217_7678208-hq.mp3`, page: 'https://freesound.org/people/dhallcomposer/sounds/697217/', by: 'dhallcomposer' },
  { id: 'crickets', kind: 'nature', name: 'Ночь, сверчки', icon: '🌙', url: `${FS}/245/245834_4205952-hq.mp3`, page: 'https://freesound.org/people/PhilllChabbb/sounds/245834/', by: 'PhilllChabbb' },
  { id: 'fire', kind: 'nature', name: 'Костёр', icon: '🔥', url: `${FS}/350/350757_2472895-hq.mp3`, page: 'https://freesound.org/people/aerror/sounds/350757/', by: 'aerror' },
  // 14.12.2026: the same new sounds as api/_safir_mix.js (CC0)
  { id: 'tap', kind: 'fx', group: 'app', name: "Нажатие кнопки", icon: '👆', url: `${FS}/253/253168_4404552-hq.mp3`, page: 'https://freesound.org/people/suntemple/sounds/253168/', by: "suntemple", vol: 0.6 },
  { id: 'tap_soft', kind: 'fx', group: 'app', name: "Мягкий клик", icon: '👆', url: `${FS}/528/528561_10360410-hq.mp3`, page: 'https://freesound.org/people/Jummit/sounds/528561/', by: "Jummit", vol: 0.6 },
  { id: 'swipe', kind: 'fx', group: 'app', name: "Свайп", icon: '👉', url: `${FS}/877/877976_19512113-hq.mp3`, page: 'https://freesound.org/people/Qvantor/sounds/877976/', by: "Qvantor", vol: 0.6 },
  { id: 'page', kind: 'fx', group: 'app', name: "Перелистывание страницы", icon: '📖', url: `${FS}/136/136778_2207512-hq.mp3`, page: 'https://freesound.org/people/davidbain/sounds/136778/', by: "davidbain", vol: 0.7 },
  { id: 'done', kind: 'fx', group: 'app', name: "Галочка «выполнено»", icon: '✅', url: `${FS}/625/625174_13251199-hq.mp3`, page: 'https://freesound.org/people/GabFitzgerald/sounds/625174/', by: "GabFitzgerald", vol: 0.6 },
  { id: 'chime', kind: 'fx', group: 'app', name: "Мягкое уведомление", icon: '🔔', url: `${FS}/380/380482_6512973-hq.mp3`, page: 'https://freesound.org/people/Jofae/sounds/380482/', by: "Jofae", vol: 0.6 },
  { id: 'notify', kind: 'fx', group: 'app', name: "Уведомление", icon: '🔔', url: `${FS}/235/235911_2391840-hq.mp3`, page: 'https://freesound.org/people/yfjesse/sounds/235911/', by: "yfjesse", vol: 0.6 },
  { id: 'pop', kind: 'fx', group: 'app', name: "Поп", icon: '💬', url: `${FS}/537/537061_7117640-hq.mp3`, page: 'https://freesound.org/people/ImAFoley/sounds/537061/', by: "ImAFoley", vol: 0.6 },
  { id: 'typing', kind: 'fx', group: 'app', name: "Печать на клавиатуре", icon: '⌨️', url: `${FS}/323/323432_4347097-hq.mp3`, page: 'https://freesound.org/people/Alivvie/sounds/323432/', by: "Alivvie", vol: 0.5 },
  { id: 'phone', kind: 'fx', group: 'app', name: "Тапы по экрану", icon: '📱', url: `${FS}/704/704862_2628405-hq.mp3`, page: 'https://freesound.org/people/jentlemen/sounds/704862/', by: "jentlemen", vol: 0.6 },
  { id: 'shutter', kind: 'fx', group: 'app', name: "Затвор камеры", icon: '📷', url: `${FS}/431/431588_2339776-hq.mp3`, page: 'https://freesound.org/people/pooky1/sounds/431588/', by: "pooky1", vol: 0.7 },
  { id: 'mouse', kind: 'fx', group: 'app', name: "Клик мыши", icon: '🖱', url: `${FS}/678/678248_7806746-hq.mp3`, page: 'https://freesound.org/people/Pixeliota/sounds/678248/', by: "Pixeliota", vol: 0.6 },
  { id: 'cash', kind: 'fx', group: 'app', name: "Касса", icon: '🧾', url: `${FS}/209/209578_2558531-hq.mp3`, page: 'https://freesound.org/people/Zott820/sounds/209578/', by: "Zott820", vol: 0.5 },
  { id: 'whoosh', kind: 'fx', group: 'move', name: "Вжух", icon: '💨', url: `${FS}/60/60013_71257-hq.mp3`, page: 'https://freesound.org/people/qubodup/sounds/60013/', by: "qubodup", vol: 0.6 },
  { id: 'whoosh2', kind: 'fx', group: 'move', name: "Быстрый вжух", icon: '💨', url: `${FS}/683/683101_6253486-hq.mp3`, page: 'https://freesound.org/people/florianreichelt/sounds/683101/', by: "florianreichelt", vol: 0.6 },
  { id: 'whoosh_soft', kind: 'fx', group: 'move', name: "Мягкий вжух", icon: '🌬', url: `${FS}/71/71852_1062668-hq.mp3`, page: 'https://freesound.org/people/ludvique/sounds/71852/', by: "ludvique", vol: 0.5 },
  { id: 'impact', kind: 'fx', group: 'move', name: "Удар в кадре", icon: '💥', url: `${FS}/177/177242_3277771-hq.mp3`, page: 'https://freesound.org/people/deleted_user_3277771/sounds/177242/', by: "deleted_user_3277771", vol: 0.5 },
  { id: 'clap', kind: 'fx', group: 'move', name: "Хлопок", icon: '👏', url: `${FS}/509/509526_8027050-hq.mp3`, page: 'https://freesound.org/people/synthnisse/sounds/509526/', by: "synthnisse", vol: 0.6 },
  { id: 'breath', kind: 'fx', group: 'body', name: "Глубокий вдох", icon: '😮‍💨', url: `${FS}/512/512741_2587400-hq.mp3`, page: 'https://freesound.org/people/exe2be/sounds/512741/', by: "exe2be", vol: 0.6 },
  { id: 'pour', kind: 'fx', group: 'home', name: "Чай наливается", icon: '🫖', url: `${FS}/658/658711_11755334-hq.mp3`, page: 'https://freesound.org/people/tlabrant1/sounds/658711/', by: "tlabrant1", vol: 0.6 },
  { id: 'cup', kind: 'fx', group: 'home', name: "Чашка о блюдце", icon: '☕', url: `${FS}/568/568758_485650-hq.mp3`, page: 'https://freesound.org/people/bowlingballout/sounds/568758/', by: "bowlingballout", vol: 0.7 },
  { id: 'steps', kind: 'fx', group: 'home', name: "Шаги в доме", icon: '👣', url: `${FS}/366/366111_6366356-hq.mp3`, page: 'https://freesound.org/people/WakuWakuWakuWaku/sounds/366111/', by: "WakuWakuWakuWaku", vol: 0.6 },
  { id: 'door', kind: 'fx', group: 'home', name: "Дверь закрылась", icon: '🚪', url: `${FS}/117/117614_1160789-hq.mp3`, page: 'https://freesound.org/people/soundmary/sounds/117614/', by: "soundmary", vol: 0.6 },
  { id: 'alarm', kind: 'fx', group: 'home', name: "Будильник", icon: '⏰', url: `${FS}/219/219244_4082826-hq.mp3`, page: 'https://freesound.org/people/ZyryTSounds/sounds/219244/', by: "ZyryTSounds", vol: 0.5 },
  { id: 'meow', kind: 'fx', group: 'home', name: "Мяуканье кошки", icon: '🐈', url: `${FS}/362/362652_5966858-hq.mp3`, page: 'https://freesound.org/people/TRNGLE/sounds/362652/', by: "TRNGLE", vol: 0.5 },
  { id: 'seatbelt', kind: 'fx', group: 'travel', name: "Сигнал в самолёте", icon: '✈️', url: `${FS}/670/670297_2247456-hq.mp3`, page: 'https://freesound.org/people/Kinoton/sounds/670297/', by: "Kinoton", vol: 0.6 },
  { id: 'heartbeat', kind: 'nature', group: 'body', name: "Сердцебиение", icon: '❤️', url: `${FS}/21/21409_106798-hq.mp3`, page: 'https://freesound.org/people/greyseraphim/sounds/21409/', by: "greyseraphim", vol: 0.3 },
  { id: 'clock', kind: 'nature', group: 'home', name: "Часы тикают", icon: '🕰', url: `${FS}/237/237210_4280150-hq.mp3`, page: 'https://freesound.org/people/Mortifreshman/sounds/237210/', by: "Mortifreshman", vol: 0.3 },
  { id: 'kettle', kind: 'nature', group: 'home', name: "Чайник закипает", icon: '🫖', url: `${FS}/239/239005_1149179-hq.mp3`, page: 'https://freesound.org/people/squashy555/sounds/239005/', by: "squashy555", vol: 0.25 },
  { id: 'writing', kind: 'nature', group: 'home', name: "Пишут на бумаге", icon: '✍️', url: `${FS}/234/234016_3735801-hq.mp3`, page: 'https://freesound.org/people/rivernile7/sounds/234016/', by: "rivernile7", vol: 0.3 },
  { id: 'stove', kind: 'nature', group: 'home', name: "Огонь в печи", icon: '🔥', url: `${FS}/532/532191_9735871-hq.mp3`, page: 'https://freesound.org/people/mcmikai/sounds/532191/', by: "mcmikai", vol: 0.25 },
  { id: 'purr', kind: 'nature', group: 'home', name: "Кошка мурлычет", icon: '🐈', url: `${FS}/260/260881_525245-hq.mp3`, page: 'https://freesound.org/people/Trautwein/sounds/260881/', by: "Trautwein", vol: 0.3 },
  { id: 'haram', kind: 'nature', group: 'place', name: "У Каабы, молитва толпы", icon: '🕋', url: `${FS}/588/588636_12244617-hq.mp3`, page: 'https://freesound.org/people/Urkki69/sounds/588636/', by: "Urkki69", vol: 0.3 },
  { id: 'cafe', kind: 'nature', group: 'place', name: "Кафе, разговоры", icon: '☕', url: `${FS}/482/482990_8972317-hq.mp3`, page: 'https://freesound.org/people/priesjensen/sounds/482990/', by: "priesjensen", vol: 0.2 },
  { id: 'street', kind: 'nature', group: 'place', name: "Городская улица", icon: '🏙', url: `${FS}/36/36734_43834-hq.mp3`, page: 'https://freesound.org/people/moxobna/sounds/36734/', by: "moxobna", vol: 0.2 },
  { id: 'night_city', kind: 'nature', group: 'place', name: "Ночной город", icon: '🌃', url: `${FS}/237/237329_3435865-hq.mp3`, page: 'https://freesound.org/people/Soundkrampf/sounds/237329/', by: "Soundkrampf", vol: 0.2 },
  { id: 'crowd', kind: 'nature', group: 'place', name: "Людный зал", icon: '👥', url: `${FS}/465/465699_9159316-hq.mp3`, page: 'https://freesound.org/people/Breviceps/sounds/465699/', by: "Breviceps", vol: 0.2 },
  { id: 'classroom', kind: 'nature', group: 'place', name: "Класс", icon: '🏫', url: `${FS}/258/258094_1218676-hq.mp3`, page: 'https://freesound.org/people/joedeshon/sounds/258094/', by: "joedeshon", vol: 0.2 },
  { id: 'office', kind: 'nature', group: 'place', name: "Офис", icon: '💼', url: `${FS}/108/108695_1779874-hq.mp3`, page: 'https://freesound.org/people/DiArchangeli/sounds/108695/', by: "DiArchangeli", vol: 0.2 },
  { id: 'playground', kind: 'nature', group: 'place', name: "Дети играют вдали", icon: '🧒', url: `${FS}/84/84359_57789-hq.mp3`, page: 'https://freesound.org/people/cognito%20perceptu/sounds/84359/', by: "cognito perceptu", vol: 0.2 },
  { id: 'harbor', kind: 'nature', group: 'place', name: "Гавань, чайки", icon: '⚓', url: `${FS}/208/208074_422852-hq.mp3`, page: 'https://freesound.org/people/Further_Roman/sounds/208074/', by: "Further_Roman", vol: 0.25 },
  { id: 'train', kind: 'nature', group: 'travel', name: "В поезде", icon: '🚆', url: `${FS}/347/347425_6331623-hq.mp3`, page: 'https://freesound.org/people/FloLogramm/sounds/347425/', by: "FloLogramm", vol: 0.25 },
  { id: 'plane', kind: 'nature', group: 'travel', name: "В самолёте", icon: '✈️', url: `${FS}/325/325845_5624770-hq.mp3`, page: 'https://freesound.org/people/Daveshu88/sounds/325845/', by: "Daveshu88", vol: 0.25 },
  { id: 'car', kind: 'nature', group: 'travel', name: "В машине", icon: '🚗', url: `${FS}/320/320228_3658619-hq.mp3`, page: 'https://freesound.org/people/Kukensius/sounds/320228/', by: "Kukensius", vol: 0.25 },
  { id: 'thunder', kind: 'nature', group: 'weather', name: "Гроза и дождь", icon: '⛈', url: `${FS}/237/237729_3839718-hq.mp3`, page: 'https://freesound.org/people/FlatHill/sounds/237729/', by: "FlatHill", vol: 0.25 },
  { id: 'wind_trees', kind: 'nature', group: 'weather', name: "Ветер в деревьях", icon: '🌳', url: `${FS}/538/538197_11335579-hq.mp3`, page: 'https://freesound.org/people/HighPeakEmma/sounds/538197/', by: "HighPeakEmma", vol: 0.25 },
  { id: 'tap_water', kind: 'nature', group: 'water', name: "Вода из крана", icon: '🚰', url: `${FS}/212/212177_140737-hq.mp3`, page: 'https://freesound.org/people/OwlStorm/sounds/212177/', by: "OwlStorm", vol: 0.25 },
  { id: 'wash', kind: 'nature', group: 'water', name: "Омовение рук", icon: '🤲', url: `${FS}/257/257960_3025911-hq.mp3`, page: 'https://freesound.org/people/FillSoko/sounds/257960/', by: "FillSoko", vol: 0.3 },
  { id: 'drip', kind: 'nature', group: 'water', name: "Капли воды", icon: '💧', url: `${FS}/177/177958_985466-hq.mp3`, page: 'https://freesound.org/people/Sclolex/sounds/177958/', by: "Sclolex", vol: 0.25 },
  { id: 'forest', kind: 'nature', group: 'nature', name: "Лес", icon: '🌲', url: `${FS}/385/385280_2341984-hq.mp3`, page: 'https://freesound.org/people/bajko/sounds/385280/', by: "bajko", vol: 0.25 },
  { id: 'adhan_minaret', kind: 'adhan', name: "Азан с минарета", icon: '🕌', url: `${FS}/677/677581_1934171-hq.mp3`, page: 'https://freesound.org/people/AugustSandberg/sounds/677581/', by: "AugustSandberg", vol: 0.6 },
  { id: 'adhan_evening', kind: 'adhan', name: "Вечерний азан вдали", icon: '🕌', url: `${FS}/520/520233_623488-hq.mp3`, page: 'https://freesound.org/people/blaukreuz/sounds/520233/', by: "blaukreuz", vol: 0.6 },
  { id: 'souk', kind: 'nature', group: 'place', name: "Восточный базар", icon: '🛍', url: `${FS}/520/520227_623488-hq.mp3`, page: 'https://freesound.org/people/blaukreuz/sounds/520227/', by: "blaukreuz", vol: 0.2 },
  { id: 'rain_inside', kind: 'nature', group: 'weather', name: "Дождь за окном", icon: '🌧', url: `${FS}/161/161705_1116512-hq.mp3`, page: 'https://freesound.org/people/allrealsound/sounds/161705/', by: "allrealsound", vol: 0.3 },
  { id: 'knock', kind: 'fx', group: 'home', name: "Стук в дверь", icon: '🚪', url: `${FS}/194/194365_3035766-hq.mp3`, page: 'https://freesound.org/people/Macif/sounds/194365/', by: "Macif", vol: 0.6 },
  { id: 'coins', kind: 'fx', group: 'app', name: "Монеты", icon: '🪙', url: `${FS}/17/17502_60285-hq.mp3`, page: 'https://freesound.org/people/Jace/sounds/17502/', by: "Jace", vol: 0.6 },
  { id: 'kids_laugh', kind: 'fx', group: 'body', name: "Детский смех", icon: '😊', url: `${FS}/371/371342_5302340-hq.mp3`, page: 'https://freesound.org/people/Iamgiorgio/sounds/371342/', by: "Iamgiorgio", vol: 0.5 },
  { id: 'paper', kind: 'fx', group: 'home', name: "Шорох бумаги", icon: '📄', url: `${FS}/181/181774_3153523-hq.mp3`, page: 'https://freesound.org/people/keweldog/sounds/181774/', by: "keweldog", vol: 0.5 },
  { id: 'book_close', kind: 'fx', group: 'home', name: "Книга закрылась", icon: '📕', url: `${FS}/399/399669_7386498-hq.mp3`, page: 'https://freesound.org/people/SoundsForHim/sounds/399669/', by: "SoundsForHim", vol: 0.6 },
  { id: 'correct', kind: 'fx', group: 'app', name: "Верный ответ", icon: '✨', url: `${FS}/335/335908_5865517-hq.mp3`, page: 'https://freesound.org/people/LittleRainySeasons/sounds/335908/', by: "LittleRainySeasons", vol: 0.5 },
  { id: 'sigh', kind: 'fx', group: 'body', name: "Вздох", icon: '😮‍💨', url: `${FS}/265/265249_4989900-hq.mp3`, page: 'https://freesound.org/people/wjtaylor/sounds/265249/', by: "wjtaylor", vol: 0.5 },
  { id: 'chirp', kind: 'fx', group: 'nature', name: "Одна птица", icon: '🐦', url: `${FS}/233/233255_2531187-hq.mp3`, page: 'https://freesound.org/people/alegemaate/sounds/233255/', by: "alegemaate", vol: 0.5 },
  { id: 'adhan', kind: 'adhan', name: 'Красивый азан', icon: '🕌', url: 'https://upload.wikimedia.org/wikipedia/commons/b/b0/Beautiful_adhan.ogg', page: 'https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg', by: 'Wikimedia Commons' },
  { id: 'adhan_cairo', kind: 'adhan', name: 'Азан в Каире', icon: '🕌', url: `${FS}/683/683120_8105512-hq.mp3`, page: 'https://freesound.org/people/AhmadAiuby/sounds/683120/', by: 'AhmadAiuby' },
  { id: 'adhan_tr', kind: 'adhan', name: 'Азан, Турция', icon: '🕌', url: `${FS}/639/639494_12946258-hq.mp3`, page: 'https://freesound.org/people/sonically_sound/sounds/639494/', by: 'sonically_sound' },
  { id: 'adhan_sea', kind: 'adhan', name: 'Азан у моря', icon: '🕌', url: `${FS}/555/555065_8105512-hq.mp3`, page: 'https://freesound.org/people/AhmadAiuby/sounds/555065/', by: 'AhmadAiuby' },
];
export const sfSound = (id?: string) => SF_SOUNDS.find((z) => z.id === id);
export const sfVol = (snd?: SfSound) => (snd?.vol && snd.vol > 0 ? Math.min(1, snd.vol) : sfSound(snd?.id)?.vol || (sfSound(snd?.id)?.kind === 'adhan' ? 0.6 : 0.25));
export const SF_SUB_STYLES: Record<SfSubStyle, string> = { calm: 'Спокойный', box: 'Плашка', title: 'Заголовок' };
export const SF_FONTS: Record<SfFont, [string, string]> = { manrope: ['Manrope', "'Manrope', system-ui, sans-serif"], lora: ['Lora', "'Lora', Georgia, serif"], rubik: ['Rubik', "'Rubik', system-ui, sans-serif"] };
export const SF_SRC: Record<string, string> = { khabar: 'Хабар', blog: 'блог', svc: 'сервис', ayah: 'аят', hadith: 'хадис', day: 'день', own: 'свой пост' };

export type SfStatus = 'plan' | 'todo' | 'script' | 'shoot' | 'ready' | 'sched' | 'out' | 'skip' | 'fail';
/** A frame of the storyboard = a scene of a reel shot in scenes (14.12.2026): its video, the old one (prev), its state. */
export interface SfFrame { t: string; d: string; prompt: string; img: string; err?: string; move?: string; label?: { k: string; t: string } | null; screen?: string;
  video?: string; prev?: string; st?: '' | 'todo' | 'job' | 'ok' | 'err'; dur?: number; len?: number; cut?: number[]; off?: boolean; ver?: number; from?: string; ask?: string; est?: number }
export interface SfSlide { d: string; prompt: string; img: string; err?: string; screen?: string; own?: boolean; u?: string; how?: SfHow; cap?: string; shot?: string }
/** «📷 Своя картинка» (15.12.2026): how a picture is shown — in a phone frame on the green of the brand, over the post's
 *  AI picture, or as it is. */
export type SfHow = 'phone' | 'ai' | 'raw';
export const SF_HOW: Record<SfHow, [string, string]> = { phone: ['В рамке телефона', 'на фоне бренда'], ai: ['ИИ-фон + экран', 'атмосфера + правда'], raw: ['Как есть', 'фото или скрин'] };
/** One picture of a post: u = the original, img = the card that goes out; ai = the AI picture of the post; auto = set by Сафир. */
export interface SfPic { u: string; img?: string; how: SfHow; cap?: string; ai?: boolean; shot?: string; auto?: boolean }
/** A screen of the library (safir_cfg.st.shots): uploaded by Ильгиз, taken by the robot, or one of the built-in eight. */
export interface SfShot { id: string; svc: string; n: string; w?: string; u: string; src: 'own' | 'robot' | 'base'; at?: string; wh?: [number, number]; personal?: boolean; photo?: boolean }
/** The groups of the library: the same list as api/_safir_pics.js SVC. */
export const SF_SVC: [string, string][] = [
  ['today', 'Сегодня'], ['prayer', 'Намаз и азан'], ['quran', 'Коран'], ['azkar', 'Азкары'], ['halal', 'Халяль-сканер'],
  ['zakat', 'Закят'], ['qibla', 'Кибла и мечети'], ['services', 'Сервисы'], ['circle', 'Круг'], ['umrah', 'Умра'],
  ['nikah', 'Никах'], ['food', 'Питание'], ['workout', 'Тренировки'], ['arabic', 'Арабский'], ['english', 'Английский'],
  ['books', 'Книги'], ['basket', 'Корзина'], ['ramadan', 'Рамадан'], ['goals', 'Цели и привычки'], ['safar', 'Сафар'],
  ['sadaqa', 'Садака'], ['courses', 'Курсы'], ['khutba', 'Хутба'], ['news', 'Новости'], ['other', 'Другое'],
];
export const sfSvcName = (id: string) => SF_SVC.find((x) => x[0] === id)?.[1] || 'Другое';
/** The built-in screens (public/safir-screens), the same as api/_safir_scenes.js BASE_SCREENS. */
const SF_BASE: [string, string, string][] = [['today', 'Сегодня', 'today'], ['prayer', 'Время намаза', 'prayer'], ['quran', 'Коран с переводом', 'quran'], ['azkar', 'Азкары', 'azkar'], ['halal', 'Сканер халяль', 'halal'], ['zakat', 'Закят', 'zakat'], ['qibla', 'Кибла', 'qibla'], ['services', 'Сервисы', 'services']];
/** The whole library: own and robot screens first, then the built-in ones that are not hidden. */
export function sfShots(s: Pick<SafirState, 'st'> | null): SfShot[] {
  const own = (s?.st?.shots || []).filter((x) => x?.id && x.u);
  const hide = new Set(s?.st?.shots_hide || []);
  return [...own, ...SF_BASE.filter(([id]) => !hide.has(id) && !own.some((x) => x.id === id)).map(([id, n, svc]) => ({ id, n, svc, u: `${SITE_URL}/safir-screens/${id}.png`, src: 'base' as const }))];
}
export const sfHidden = (s: Pick<SafirState, 'st'> | null) => SF_BASE.filter(([id]) => (s?.st?.shots_hide || []).includes(id)).map(([id, n, svc]) => ({ id, n, svc, u: `${SITE_URL}/safir-screens/${id}.png`, src: 'base' as const }));
/** The pictures of a post in the order they go out (the same as api/_safir_pics.js picsOf). */
export function sfPics(x: Pick<SfItem, 'kind' | 'script' | 'media'>): string[] {
  const sc = x.script || {};
  if (x.kind === 'tg' && sc.fmt === 'ig') { const sl = (sc.slides || []).map((z) => z.img).filter(Boolean); if (sl.length) return sl; }
  const al = (sc.album || []).map((z) => z.img || '').filter(Boolean);
  if (al.length) return al;
  return x.media?.img ? [x.media.img] : [];
}
/** The pictures of a post as the editor shows them: his own ones, the real screens and the AI ones, in order. */
export function sfPicList(x: SfItem): SfPic[] {
  const sc = x.script || {};
  if (x.kind === 'tg' && sc.fmt === 'ig') return (sc.slides || []).filter((z) => z.img).map((z) => (z.own ? { u: z.u || z.img, img: z.img, how: z.how || 'phone', cap: z.cap || '', shot: z.shot } : { u: z.img, img: z.img, how: 'raw' as const, ai: !z.screen, shot: z.screen, auto: Boolean(z.screen) }));
  if (sc.album?.length) return sc.album.map((z) => ({ ...z }));
  return x.media?.img ? [{ u: x.media.img, img: x.media.img, how: 'raw', ai: true }] : [];
}
/** A picture chosen on the phone or the computer → a JPEG of at most 1800 px (base64), small enough for one request. */
export async function sfSmallPic(f: Blob): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  } finally { URL.revokeObjectURL(url); }
}
/** Sound of a reel: id of SF_SOUNDS ('' = none), volume 0..1; own = chosen by the owner. */
export interface SfSound { id: string; vol?: number; own?: boolean }
export type SfSubStyle = 'calm' | 'box' | 'title';
export type SfFont = 'manrope' | 'lora' | 'rubik';
export interface SfLine { a: number; b: number; t: string }
export interface SfSubs { on: boolean; lang: 'ru' | 'en'; style: SfSubStyle; font: SfFont; lines: SfLine[]; own?: boolean }
/** The video being shot (api/_safir.js): started at `at`; `prev` = the studio refused a setting and it is shot again with
 *  its defaults; `last` = the last error of a download, tried again every minute. */
export interface SfJob { model?: string; at?: string; est?: number; prev?: string; last?: string; miss?: number }
/** The usual shooting time (2–10 min): the ≈ bar counts to 90% by 6 minutes, never further without the studio's answer. */
export const SF_SHOOT_TYPICAL = 6 * 60;
export interface SfItem {
  id: number; created: string; week: string | null; at: string | null; kind: 'reel' | 'tg'; plats: SfPlat[];
  topic: string; idea: string; src: string; link: string; model: string; dur: number; est: number; cost: number; status: SfStatus;
  script: { /** «Пишу сам» (26.12.2026, src/safirOwn.js): who wrote it, its link, the stories of it, only a story */ own?: string; link?: string; /** he chose the networks himself */ to?: boolean; story?: ('ig' | 'fb')[]; only?: boolean; /** «Доверие» (20.12.2026): when it went out by itself */ auto?: string; album?: SfPic[]; need?: string; wr?: number; fx?: SfFx[]; fx_own?: boolean; miss?: Partial<Record<'yt' | 'ig' | 'fb' | 'th', { seen?: string; due?: string; off?: boolean; done?: string }>>; fmt?: 'ig'; slides?: SfSlide[]; title?: string; hook?: string; caption?: string; caption_en?: string; tags?: string[]; frames?: SfFrame[]; scenes_on?: boolean; video_prompt?: string; text?: string; html?: string; parts?: Partial<SfTgParts>; sura?: number; ayah?: number;
    net?: { tg?: { text?: string }; ig?: { text?: string }; fb?: { text?: string; tags?: string[] }; th?: { text?: string; tag?: string }; yt?: { title?: string; desc?: string } }; times?: Partial<Record<SfPlat, string>>;
    sound?: SfSound; subs?: SfSubs };
  media: { video?: string; cover?: string; img?: string; size?: number; raw?: string; mix?: string; mix_at?: string; job?: SfJob | null; asm?: string; asm_err?: string; marks?: { n: number; a: number; b: number }[]; len?: number; w?: number; h?: number; cover_t?: number; gone?: boolean };
  pub: Partial<Record<SfPlat | 'igs' | 'fbs', { id?: string; url?: string; at?: string; privacy?: string; container?: string; stats?: { likes?: number; comments?: number; shares?: number; views?: number } }>> & { err?: Partial<Record<SfPlat | 'igs' | 'fbs', { n: number; m: string }>>; late?: string };
  err: string; edited: string | null;
}
export interface SfCfg {
  hired?: boolean; off?: boolean; budget?: number; tg_chat?: string; plan_dow?: number; plan_hh?: number; reels?: number; tgs?: number; igs?: number;
  model?: string; dur?: number; tg_auto?: boolean; plats?: SfPlat[]; voice?: string[]; yt_private?: boolean;
  subs_on?: boolean; subs_style?: SfSubStyle; subs_font?: SfFont;
  apps?: { yt?: { id: string; secret: boolean | string }; ig?: { id: string; secret: boolean | string }; fb?: { id: string; secret: boolean | string }; th?: { id: string; secret: boolean | string } }; fb_auto?: boolean; th_auto?: boolean;
  /** Хабар's important news (10.12.2026): news_auto false = only a task for the owner; news_slot 'next' = the next free hour today instead of tomorrow 08:30. */
  news_auto?: boolean; news_slot?: 'morning' | 'next';
  /** «Мои идеи для плана» (14.12.2026): his own ideas for the week's plan; every = each week again. */
  ideas?: SfIdea[];
  /** «Сценарист» (14.12.2026): Opus calls a day (ideas, script, a change), 20 by default. */
  wr_limit?: number;
  /** «Комментарии» (26.12.2026): who answers, the spam, the pushes; defaults in src/safirComments.js. */
  cm?: Partial<CmCfg>;
  /** «Ветки» (27.12.2026): topics, languages, answers a day; defaults in src/safirFind.js. */
  fd?: Partial<FdCfg>;
  /** «Бренд» (14.12.2026): the logo in a corner of every reel and the end card of 2 s. */
  brand?: { logo?: 'tr' | 'tl' | 'off'; end?: boolean; end_t?: string };
}
export interface SfIdea { id: string; t: string; every?: boolean; at?: string }
/** The plan item came from one of his ideas (st.ideas_used is written by the server when it plans). */
export const sfFromIdea = (s: SafirState, id: number) => Object.values(s.st?.ideas_used || {}).some((u) => u.ids?.includes(id));
/** The followers by day and the rights the Meta key lacks (statsTick in api/_safir.js). */
export interface SfAn { at?: string; f?: Record<string, Partial<Record<SfPlat, number>>>; need?: { ig?: boolean; fb?: boolean } }
/** A video scheduled in YouTube Studio or TikTok Studio, only to look at (api/_safir_ext.js); ok = YouTube shows it to everyone. */
export interface SfExt { id: string; net: 'yt' | 'tt'; lang: 'ru' | 'en'; t: string; k: string; at: string; url: string; ok?: boolean }
export interface SafirState {
  cfg: SfCfg;
  conn: { yt: { ok: boolean; name: string }; ig: { ok: boolean; name: string; exp?: string }; fb?: { ok: boolean; name: string; page?: string }; th?: { ok: boolean; name: string; exp?: string } };
  st: { ext?: SfExt[]; an?: SfAn; shots?: SfShot[]; shots_hide?: string[]; robot_at?: string; wr?: { d: string; n: number }; plan_week?: string; plan_at?: string; plan_say?: string; ideas_used?: Record<string, { week: string; ids: number[] }>; error?: string | null; tg?: { ok: boolean; title?: string; bot?: string; err?: string; chat?: string; at?: string } };
  items: SfItem[];
  month: { usd: number; video: number; out: number; reels: number; tg: number };
  clicks: number; app: number; by: Record<string, number>;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export async function safirOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; detail?: string; text?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'safir', ...body }) });
  const j = await r.json().catch(() => ({ error: 'net' }));
  // Vercel itself answers { error: { code, message } } when there are too many requests in a row
  if (j?.error && typeof j.error === 'object') return { error: 'net', text: r.status === 429 ? 'Слишком много запросов подряд. Подожди минуту и нажми ещё раз.' : 'Сервер не ответил. Попробуй ещё раз.' } as T & { error?: string; text?: string };
  return j;
}

export const safirLoad = (days = 14) => rpc<SafirState | null>('lm_safir_state', { p_days: days }).then((x) => { loadShots(x?.st); return x; });
export const safirCfgSet = (c: Omit<SfCfg, 'apps'> & { disc?: SfPlat; apps?: Record<string, { id: string; secret: string }> }) => rpc<SfCfg>('lm_safir_cfg_set', { p_cfg: c });
/** «Статистика»: what went out and who came by its links (supabase/safir-stats.sql); before that SQL — from the state of 60 days. */
export interface SfStats { items: SfItem[]; clicks: { u: string; r: string; n: number }[]; an: SfAn | null; short?: boolean }
export const safirStats = (days = 180): Promise<SfStats | null> => rpc<SfStats | null>('lm_safir_stats', { p_days: days }).catch(async (e) => {
  if (String((e as Error).message) !== 'nosql') throw e;
  const s = await rpc<SafirState | null>('lm_safir_state', { p_days: 60 });
  return s && { items: s.items.filter((x) => x.status === 'out'), clicks: Object.entries(s.by || {}).map(([u, n]) => ({ u, r: '', n })), an: s.st?.an || null, short: true };
});
/** «Комментарии» (supabase/safir-comments.sql, api/_safir_comments.js). */
export interface CmState { rows: CmRow[]; st: { cm?: { at?: string; net?: Partial<Record<SfPlat, { at?: string; need?: boolean; err?: string; blind?: number; maybe?: boolean }>> } | null; tg?: { ok: boolean; at?: string; chat?: number; title?: string; admin?: boolean } | null } }
export const cmList = () => rpc<CmState | null>('lm_safir_cm_list');
export const cmCount = () => rpc<number | null>('lm_safir_cm_n');
/** «Ветки» (supabase/safir-find.sql, api/_safir_find.js). */
export interface FdState { rows: FdRow[]; today: number; st: { at?: string; looked?: number; read?: number; n?: number; err?: string } | null }
export const fdList = () => rpc<FdState | null>('lm_safir_fd_list');
export const fdCount = () => rpc<number | null>('lm_safir_fd_n');
/** take, done, skip, back; signed as in «Комментарии». */
export const fdAct = (k: string, act: 'take' | 'done' | 'skip' | 'back', by: string, p: Record<string, unknown> = {}) => rpc<{ ok?: boolean; error?: string; by?: string } | null>('lm_safir_fd_act', { p_k: k, p_act: act, p: { ...p, by: teamName() || by } });
/** The acts of «Пишу сам» (api/_safir_own.js); a person of the team signs with the name from «Штаб». */
export const ownOp = <T = Record<string, unknown>>(body: Record<string, unknown>) => safirOp<T>({ ...body, by: teamName() });
export const safirAct = (id: number | null, act: 'plan_ok' | 'go' | 'skip' | 'back', at?: string | null) => rpc<{ r: string; n?: number }>('lm_safir_act', { p_id: id, p_act: act, p_at: at ?? null });
export const safirEdit = (id: number, patch: Record<string, unknown>) => rpc<SfItem | null>('lm_safir_edit', { p_id: id, p_patch: patch });

/** A post that goes only to Instagram (a carousel), kept as kind tg. */
export const sfIsIg = (x: Pick<SfItem, 'kind' | 'plats' | 'script'>) => x.kind === 'tg' && x.script?.fmt === 'ig';
/** The caption as Instagram gets it (api/_safir.js igCaption): Russian only, no links → «Ссылка в профиле», hashtags at the end. */
export function sfIgCaption(x: SfItem) {
  if (isOwn(x)) { const t = ownText(x, 'ig', ''); return { body: t, tags: '', nTags: (t.match(/#[^\s#]+/g) || []).length, len: t.length }; }
  const sc = x.script || {};
  const noLinks = (t: string) => String(t || '').split('\n')
    .map((l) => (/(https?:\/\/|living-muslim\.app)/i.test(l) ? (/👉/.test(l) ? '👉 Ссылка в профиле' : l.replace(/(https?:\/\/)?\S*living-muslim\.app\S*/gi, '').trim()) : l))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
  let body = noLinks((x.kind === 'tg' && !sfIsIg(x) ? sc.caption || sc.text : sc.caption) || '');
  if (!/ссылка в профиле/i.test(body)) body += '\n\n👉 Ссылка в профиле';
  const all = (sc.tags || []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean);
  const tags = [...new Set(all)].slice(0, 30).map((t) => `#${t}`).join(' ');
  return { body: body.slice(0, 2200 - tags.length - 2), tags, nTags: new Set(all).size, len: body.length + (tags ? tags.length + 2 : 0) };
}
/** Its text and pictures are written already. */
export const sfHasDraft = (x: SfItem) => isOwn(x) || Boolean(x.kind === 'reel' ? x.script?.video_prompt : sfIsIg(x) ? x.script?.slides?.length : x.script?.text);

/** What waits for the owner in «Решить»: the plan to approve, reels to shoot, ready things to publish, failures. */
/**
 * The time of a post came, but it still waits for the owner (not sent, no video): it does not go out by itself
 * (api/_safir.js lateTick). Same statuses and reasons as there.
 */
export function sfLate(x: SfItem): string {
  if (!['todo', 'script', 'ready', 'shoot', 'fail'].includes(x.status) || !x.at || Date.parse(x.at) > Date.now()) return '';
  return x.status === 'shoot' ? 'видео ещё снимается'
    : x.kind === 'reel' && !x.media?.video ? (x.status === 'fail' ? 'видео не снялось' : 'видео ещё не снято')
    : x.status === 'todo' ? 'текст ещё пишется' : x.status === 'fail' ? 'не вышло с ошибкой' : 'ждёт твоего «Опубликовать»';
}
/** Before «Опубликовать» the time is only a plan: nothing goes out until he sends it. */
export const sfSent = (x: SfItem) => x.status === 'sched' || x.status === 'out';

export function sfWaiting(s: SafirState | null) {
  if (!s?.cfg?.hired) return { plan: [] as SfItem[], shoot: [] as SfItem[], go: [] as SfItem[], fail: [] as SfItem[] };
  const it = s.items;
  return {
    plan: it.filter((x) => x.status === 'plan'),
    shoot: it.filter((x) => x.status === 'script' && x.kind === 'reel'),
    go: it.filter((x) => x.status === 'ready' || (x.status === 'script' && x.kind === 'tg')),
    fail: it.filter((x) => x.status === 'fail' && Date.parse(x.at || x.created) > Date.now() - 3 * 86400000),
  };
}

// ===== a channel post edited by hand (the same rules as tgParse in api/_safir.js) =====
interface SfTgParts { title?: string; ayah?: { ar: string; ru: string; name: string; ref: string }; quote?: string; paras: string[]; cta?: string }
const nb = (x?: string) => String(x || '').replace(/\s+/g, ' ').trim();
/** Text → parts: an empty line starts a new paragraph, the first short line is the title, the Arabic is the ayah, 👉 is the link. */
export function sfTgParse(text: string, hint: Partial<SfTgParts> = {}): SfTgParts {
  const t = String(text || '').replace(/\r/g, '').trim();
  const blocks = (/\n[ \t]*\n/.test(t) ? t.split(/\n[ \t]*\n+/) : t.split(/\n+/))
    .map((x) => x.split('\n').map((l) => l.trim()).filter(Boolean).join('\n')).filter(Boolean);
  const p: SfTgParts = { paras: [] };
  blocks.forEach((b, i) => {
    if (/^(https?:\/\/)?living-muslim\.app\S*$/.test(b)) return;
    const c = b.match(/^👉\s*([\s\S]*?)(?::?\s*(?:https?:\/\/)?living-muslim\.app\S*)?$/);
    if (c && !b.includes('\n')) { p.cta = c[1].replace(/:\s*$/, '').trim(); return; }
    if (/[؀-ۿ]/.test(b) && !/[а-яёa-z]/i.test(b) && !p.ayah) { p.ayah = { ar: b, ru: '', name: '', ref: '' }; return; }
    const m = b.match(/^«([\s\S]+)»\s*(?:\(сура ([^,]+), ([^)]+)\)|[—-]\s*сура ([^,\n]+), (.+))$/);
    if (m && p.ayah && !p.ayah.ru) { Object.assign(p.ayah, { ru: m[1].trim(), name: (m[2] || m[4]).trim(), ref: (m[3] || m[5]).trim() }); return; }
    if (hint.title && nb(b) === nb(hint.title) && !p.title) { p.title = b; return; }
    if (hint.quote && nb(b) === nb(hint.quote) && !p.quote) { p.quote = b; return; }
    if (i === 0 && !hint.title && !p.title && b.length <= 80 && !b.includes('\n') && !/[.!?…:,;]$/.test(b) && /[а-яё]/i.test(b)) { p.title = b; return; }
    p.paras.push(b);
  });
  if (p.ayah && !p.ayah.ru) { p.paras.unshift(p.ayah.ar); delete p.ayah; }
  return p;
}
const escT = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** How the edited text will look in the channel (Telegram HTML, as the server sends it). */
export function sfTgHtml(x: Pick<SfItem, 'id' | 'link'>, text: string, hint: Partial<SfTgParts> = {}) {
  const p = sfTgParse(text, hint);
  const url = `https://living-muslim.app${x.link && x.link !== '/' ? x.link : ''}?src=s${x.id}`;
  const H: string[] = [];
  if (p.title) H.push(`<b>${escT(p.title)}</b>`);
  if (p.ayah) H.push(`<b>${escT(p.ayah.ar)}</b>`, `<blockquote><i>«${escT(p.ayah.ru)}»</i>\n— сура ${escT(p.ayah.name)}, ${escT(p.ayah.ref)}</blockquote>`);
  if (p.quote) H.push(`<blockquote><i>${escT(p.quote)}</i></blockquote>`);
  for (const z of p.paras) H.push(escT(z).replace(/^(Что сделать сегодня:|Сегодня:|Совет:)/, '<b>$1</b>'));
  H.push(`👉 <a href="${escT(url)}" target="_blank" rel="noopener">${escT(p.cta || 'Открыть в приложении')}</a>`);
  return H.join('\n\n');
}
/** He changed the words by hand: the text no longer matches what Сафир wrote. */
export const sfTgEdited = (x: SfItem) => {
  const sc = x.script || {};
  const bare = (t?: string) => String(t || '').replace(/👉[^\n]*/g, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return Boolean(sc.text && sc.html && bare(sc.html) !== bare(sc.text));
};


// ===== every network has its own text, time and checks (09.12, mockup /mnt/project-files/safir-social) =====
const SITE_URL = 'https://living-muslim.app';
export const sfLink = (x: Pick<SfItem, 'id' | 'link'> & { script?: SfItem['script'] }) => { const l = x.script?.own ? x.script.link ?? '' : x.link; return `${SITE_URL}${l && l !== '/' ? l : ''}?src=s${x.id}`; };
/** The networks this item can go to (on or off): a reel — all five; an Instagram post — Instagram, Facebook, Threads; a channel post — Telegram, Instagram (with a picture), Facebook, Threads. */
export function sfNetsOf(x: SfItem): SfPlat[] {
  if (isOwn(x)) return (['tg', 'ig', 'fb', 'th', 'yt'] as SfPlat[]).filter((p) => x.plats.includes(p));
  if (x.kind === 'reel') return ['tg', 'ig', 'fb', 'th', 'yt'];
  if (sfIsIg(x)) return ['ig', 'fb', 'th'];
  return x.media?.img ? ['tg', 'ig', 'fb', 'th'] : ['tg', 'fb', 'th'];
}
/** The Facebook text (as api/_safir.js fbText): his own, else the channel post / the caption with the full link. */
export function sfFbText(x: SfItem): { body: string; tags: string; own: boolean } {
  if (isOwn(x)) return { body: ownText(x, 'fb', withNet(sfLink(x), 'fb')), tags: '', own: true };
  const s = x.script || {};
  const own = s.net?.fb?.text || '';
  const tags = (s.net?.fb?.tags || s.tags || []).slice(0, 3).map((t) => `#${String(t).replace(/^#/, '').replace(/\s+/g, '')}`).filter((t) => t.length > 1).join(' ');
  let body: string;
  if (own) body = own;
  else if (x.kind === 'tg' && !sfIsIg(x)) body = String(s.text || '').replace(/(^|\s)((?:https?:\/\/)?living-muslim\.app\S*)/g, (_m, a: string, u: string) => `${a}${/^https?:/.test(u) ? u : `https://${u}`}`);
  else body = [x.kind === 'reel' && s.title ? s.title : '', s.caption || '', `👉 ${sfLink(x)}`].filter(Boolean).join('\n\n');
  if (!/living-muslim\.app/.test(body)) body += `\n\n👉 ${sfLink(x)}`;
  return { body, tags: /#\S/.test(own) ? '' : tags, own: Boolean(own) };
}
/** The Threads text exactly as the server sends it (src/safirThreads.js): his own, else the channel post / the caption cut to 500. */
export const sfThText = (x: SfItem) => thText(x, sfLink(x), sfIsIg(x));
/** Is this network connected (a channel for Telegram, a sign-in or a token for the others)? */
export const sfConn = (s: SafirState, p: SfPlat) => (p === 'tg' ? Boolean(s.st?.tg?.ok || s.cfg.tg_chat) : Boolean(s.conn[p]?.ok));
export const sfYt = (x: SfItem) => (isOwn(x) ? { title: ownTitle(x), desc: ownText(x, 'yt', withNet(sfLink(x), 'yt')), own: true } : { title: x.script?.net?.yt?.title || x.script?.title || x.topic, desc: x.script?.net?.yt?.desc || x.script?.caption || '', own: Boolean(x.script?.net?.yt?.title) });
/** An own post in the channel: his words, the link as a word link (api/_safir.js ownHtml). */
export function sfOwnTg(x: SfItem) {
  const url = sfLink(x);
  const t = ownText(x, 'tg', url);
  const tail = `👉 ${url}`;
  const body = t.endsWith(tail) ? t.slice(0, -tail.length).trim() : t;
  return [escT(body), body !== t ? `👉 <a href="${escT(url)}" target="_blank" rel="noopener">Открыть в приложении</a>` : ''].filter(Boolean).join('\n\n');
}
const htmlLen = (h: string) => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').length;
const AR = /[؀-ۿ]/;
/** The checks of one network: [ok, words]. */
export function sfChecks(x: SfItem, p: SfPlat): [boolean, string][] {
  if (isOwn(x)) { const no = x.script.only || x.media?.gone ? [] : ownProblems(x, p, sfLink(x)); return no.length ? no.map((t) => [false, t] as [boolean, string]) : [[true, `Всё по стандартам ${SF_NET_NAME[p]}`]]; }
  const sc = x.script || {};
  if (p === 'tg') {
    if (x.kind === 'reel') return [[Boolean(x.media?.video), x.media?.video ? 'Видео есть' : 'Видео ещё не снято'], [true, 'Подпись под видео до 1024 знаков (длиннее — уйдёт без оформления)']];
    const n = htmlLen(sfTgHtml(x, sc.text || '', sc.parts));
    return [[Boolean(sc.text), sc.text ? 'Текст есть' : 'Текста нет'], [!x.media?.img || n <= 1024, x.media?.img ? `${n} из 1024 знаков под картинкой${n > 1024 ? ': уйдёт одним сообщением с картинкой сверху' : ''}` : `${n} из 4096 знаков`], [/👉/.test(sc.text || ''), 'Ссылка словами «👉 …»']];
  }
  if (p === 'ig') {
    const c = sfIgCaption(x);
    const first = c.body.split('\n')[0];
    const pic = x.kind === 'reel' ? Boolean(x.media?.video) : Boolean(sc.slides?.some((z) => z.img) || x.media?.img);
    return [[pic, pic ? (x.kind === 'reel' ? 'Видео 9:16 (Reels)' : 'Фото 4:5, 1080×1350 — обрежу и сожму сам') : 'Нет картинки: без неё Instagram не примет'], [c.len <= 2200, `Подпись ${c.len} из 2200`], [first.length <= 125, `Первая строка ${first.length} из 125 (до «ещё»)`], [!AR.test(first), AR.test(first) ? 'Первая строка по-арабски: крючок должен быть по-русски' : 'Крючок по-русски'], [c.nTags > 0 && c.nTags <= 30, `Хэштегов ${c.nTags} (1–30)`]];
  }
  if (p === 'fb') {
    const f = sfFbText(x);
    const first = f.body.split('\n')[0];
    const nt = f.tags ? f.tags.split(' ').length : (f.body.match(/#\S+/g) || []).length;
    return [[first.length <= 200, `Крючок ${first.length} из 200 знаков (до «Ещё»)`], [!AR.test(first), AR.test(first) ? 'Первая строка по-арабски: начни по-русски' : 'Начало по-русски'], [/living-muslim\.app/.test(f.body), 'Живая ссылка на приложение'], [nt <= 3, `Хэштегов ${nt} (1–3)`]];
  }
  if (p === 'th') {
    const t = sfThText(x);
    const first = t.text.split('\n')[0];
    const long = t.raw > TH_MAX;
    return [[!long, long ? `${t.raw} из ${TH_MAX} знаков: лишнее обрежется, лучше «Переписать»` : `${thLen(t.text)} из ${TH_MAX} знаков`], [!AR.test(first), AR.test(first) ? 'Первая строка по-арабски: начни по-русски' : 'Начало по-русски'], [/living-muslim\.app/.test(t.text), 'Живая ссылка на приложение'], [!/#\S/.test(t.text), t.tag ? `Тема: ${t.tag}` : 'Одна тема вместо хэштегов'], ...(x.kind === 'reel' ? [[Boolean(x.media?.video), x.media?.video ? 'Видео есть' : 'Видео ещё не снято'] as [boolean, string]] : [])];
  }
  const y = sfYt(x);
  return [[Boolean(x.media?.video), x.media?.video ? 'Вертикальное видео до 60 с' : 'Видео ещё не снято'], [y.title.length <= 60, `Заголовок ${y.title.length} из 60 (+ #Shorts)`]];
}
export const sfBad = (x: SfItem, p: SfPlat) => sfChecks(x, p).filter(([ok]) => !ok).length;

/** «Пропущенные площадки» (14.12.2026): reels that went out without a network that works now; Сафир uploads them himself. */
export const SF_NET_NAME: Record<string, string> = { tg: 'Telegram', ig: 'Instagram', fb: 'Facebook', th: 'Threads', yt: 'YouTube' };
export function sfMissed(s: SafirState): { x: SfItem; p: Exclude<SfPlat, 'tg'>; due: string }[] {
  const out: { x: SfItem; p: Exclude<SfPlat, 'tg'>; due: string }[] = [];
  for (const x of s.items) for (const [p, m] of Object.entries(x.script?.miss || {})) if (m && !m.done && !m.off) out.push({ x, p: p as Exclude<SfPlat, 'tg'>, due: m.due || '' });
  return out;
}
export const safirMiss = (id: number, net: string, what: 'off' | 'now') => safirOp({ act: 'miss', id, net, what });

// ===== «Сценарист» (14.12.2026, mockup /mnt/project-files/safir-writer): Opus writes, Сафир films =====
export type WrKind = 'reel' | 'reel30' | 'ig' | 'tg';
export interface WrIdea { title: string; logline: string; hook: string; why: string; power: number }
export interface WrBeat { t: string; label: string; shot: string; onscreen: string; sound: string; fx?: string; prompt: string; move?: string; name?: string; screen?: string }
export interface WrScript {
  title: string; logline: string; link: string; check: string;
  beats?: WrBeat[]; video_prompt?: string; sound?: string; caption?: string; caption_en?: string; tags?: string[];
  slides?: { d: string; prompt: string; screen?: string }[];
  sura?: number; ayah?: number; quote?: string; paras?: string[]; cta?: string; img_prompt?: string; screen?: string;
}
export interface WrVer { s: WrScript; ask: string; say: string; at: string }
export interface WrRow { id: number; created: string; kind: WrKind; topic: string; who: string; feel: string; ideas: WrIdea[]; pick: number | null; vers: WrVer[]; cur: number; vote: number; item_id: number | null; status: 'ideas' | 'script' | 'sent' | 'skip'; cost: number }
export const WR_KIND: Record<WrKind, string> = { reel: 'Ролик 8 с', reel30: 'Ролик 30 с', ig: 'Instagram-карусель', tg: 'Пост Telegram' };
export const WR_WHO: [string, string][] = [['all', 'все'], ['bro', 'братья'], ['sis', 'сёстры'], ['new', 'новые мусульмане']];
export const WR_FEEL: [string, string][] = [['warm', 'тепло'], ['chills', 'мурашки'], ['smile', 'улыбка'], ['push', 'вызов'], ['hope', 'надежда']];
export const WR_LIMIT = 20;
export const wrList = (days = 30) => rpc<WrRow[] | null>('lm_safir_wr_list', { p_days: days });
export const wrSet = (id: number, patch: { vote?: number; cur?: number; status?: 'skip' }) => rpc<WrRow | null>('lm_safir_wr_set', { p_id: id, p_patch: patch });
