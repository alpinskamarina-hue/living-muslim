// Photos and «Как правильно» for workout exercises. Frames are /app/wk/<g>-<file>.webp (g = m | f).
// Two frames crossfade (start → end of the move); holds and stretches have one frame.
import { LANG } from './i18n';
import type { AppState } from './types';
import { isSister } from './sisters';

const L = (ru: string, en: string) => (LANG === 'en' ? en : ru);

export type PicG = 'm' | 'f';

interface Pic {
  /** Frame files per brother / sister; one frame = a hold. */
  m?: string[];
  f: string[];
  /** Captions for the frames (same count as frames). */
  cap: string[];
  steps: string[];
  errs: string[];
  easy: string;
  hard: string;
}

const both = (a: string[]) => ({ m: a, f: a });

export const PICS: Record<string, Pic> = {
  shoulders: { ...both(['shoulders-0', 'shoulders-1']), cap: [L('Руки в стороны', 'Arms out'), L('Через верх', 'Up and over')],
    steps: [L('Встань ровно, руки в стороны', 'Stand tall, arms out to the sides'), L('Делай большие круги руками', 'Make big circles with your arms'), L('10 раз вперёд, 10 раз назад', '10 forward, 10 back')],
    errs: [L('Плечи поднимаются к ушам', 'Shoulders creep up to the ears'), L('Рывки вместо плавного круга', 'Jerking instead of a smooth circle')],
    easy: L('Маленькие круги плечами', 'Small shoulder circles'), hard: L('Круги шире и медленнее', 'Wider, slower circles') },
  torso: { ...both(['torso-0', 'torso-1']), cap: [L('Наклон в одну сторону', 'Bend one way'), L('В другую', 'Then the other')],
    steps: [L('Стопы на ширине плеч', 'Feet shoulder-width apart'), L('Рука скользит вдоль бедра вниз', 'One hand slides down the thigh'), L('Другая рука тянется через голову', 'The other arm reaches overhead')],
    errs: [L('Наклон вперёд вместо вбок', 'Leaning forward instead of sideways'), L('Таз уходит в сторону', 'Hips drift to the side')],
    easy: L('Наклон без руки над головой', 'Bend without the arm overhead'), hard: L('Задержка 3 сек в наклоне', 'Hold 3 s in the bend') },
  squat: { ...both(['squat-0', 'squat-1']), cap: [L('Встань ровно', 'Stand tall'), L('Присядь', 'Squat down')],
    steps: [L('Стопы на ширине плеч, носки чуть врозь', 'Feet shoulder-width, toes slightly out'), L('Таз назад, будто садишься на стул', 'Hips back as if sitting on a chair'), L('Вниз до параллели, вверх через пятки', 'Down to parallel, up through the heels')],
    errs: [L('Колени заваливаются внутрь', 'Knees cave inward'), L('Пятки отрываются от пола', 'Heels lift off the floor')],
    easy: L('Присед до стула', 'Squat to a chair'), hard: L('Пауза 2 сек внизу', '2 s pause at the bottom') },
  pushup: { ...both(['pushup-0', 'pushup-1']), cap: [L('Упор на руках', 'Arms straight'), L('Грудь к полу', 'Chest down')],
    steps: [L('Ладони под плечами', 'Hands under the shoulders'), L('Тело одной линией от головы до пяток', 'Body in one line, head to heels'), L('Локти назад под углом, грудь к полу', 'Elbows back at an angle, chest to the floor')],
    errs: [L('Таз провисает или торчит вверх', 'Hips sag or stick up'), L('Локти разведены в стороны', 'Elbows flared out wide')],
    easy: L('С колен или от стены', 'From the knees or a wall'), hard: L('Медленно вниз, 3 сек', 'Lower slowly, 3 s') },
  plank: { ...both(['pushup-0']), cap: [L('Держи', 'Hold')],
    steps: [L('Ладони под плечами, руки прямые', 'Hands under shoulders, arms straight'), L('Тело одной линией', 'Body in one straight line'), L('Живот подтянут, дыши ровно', 'Belly in, breathe evenly')],
    errs: [L('Поясница проваливается', 'Lower back sags'), L('Задерживаешь дыхание', 'Holding your breath')],
    easy: L('Планка с колен', 'Plank on the knees'), hard: L('Поднимай по очереди ногу', 'Lift one leg at a time') },
  hamstring: { ...both(['squat-0', 'fold']), cap: [L('Встань ровно', 'Stand tall'), L('Наклон к ногам', 'Fold forward')],
    steps: [L('Колени чуть согнуты', 'Knees slightly bent'), L('Наклоняйся от таза, спина длинная', 'Hinge at the hips, long back'), L('Тянись руками к голеням', 'Reach for your shins')],
    errs: [L('Прямые зажатые колени', 'Locked straight knees'), L('Тянешь рывками до боли', 'Bouncing into pain')],
    easy: L('Руки на бёдра', 'Hands on the thighs'), hard: L('Колени прямее, без боли', 'Straighter knees, no pain') },
  neck: { ...both(['neck-0', 'neck-1']), cap: [L('Наклон', 'Tilt'), L('Поворот', 'Turn')],
    steps: [L('Плечи опущены и расслаблены', 'Shoulders down and relaxed'), L('Ухо к плечу, медленно', 'Ear toward shoulder, slowly'), L('Поворот головы в обе стороны', 'Turn the head both ways')],
    errs: [L('Плечо поднимается к уху', 'Shoulder lifts to the ear'), L('Резкие круги головой', 'Fast head circles')],
    easy: L('Меньше амплитуда', 'Smaller range'), hard: L('Задержка 5 сек в каждую сторону', 'Hold 5 s each side') },
  catcow: { m: ['cow', 'cat'], f: ['cow', 'cat'], cap: [L('Прогиб', 'Arch'), L('Спина вверх', 'Round up')],
    steps: [L('Ладони под плечами, колени под тазом', 'Hands under shoulders, knees under hips'), L('Вдох: живот вниз, взгляд вперёд', 'Inhale: belly down, look ahead'), L('Выдох: спина вверх, подбородок к груди', 'Exhale: round up, chin to chest')],
    errs: [L('Двигаешься быстро, без дыхания', 'Moving fast without breathing'), L('Руки далеко впереди', 'Hands too far forward')],
    easy: L('Меньше прогиб вниз', 'Less arch down'), hard: L('Медленно, по 5 сек', 'Slowly, 5 s each') },
  child: { ...both(['child']), cap: [L('Расслабься', 'Relax')],
    steps: [L('Сядь на пятки', 'Sit back on your heels'), L('Лоб к полу, руки вперёд', 'Forehead down, arms forward'), L('Дыши в поясницу', 'Breathe into the lower back')],
    errs: [L('Таз не опускается к пяткам', 'Hips stay up off the heels'), L('Зажатые плечи', 'Tense shoulders')],
    easy: L('Подушка под таз', 'A cushion under the hips'), hard: L('Руки вытяни дальше', 'Reach the arms further') },
  twist: { ...both(['twist-0', 'twist-1']), cap: [L('Колени вверх', 'Knees up'), L('Колени в сторону', 'Knees to the side')],
    steps: [L('Лёжа, руки в стороны', 'Lie down, arms out'), L('Колени вместе опускай в сторону', 'Lower both knees to one side'), L('Плечи остаются на полу', 'Shoulders stay on the floor')],
    errs: [L('Плечо отрывается от пола', 'A shoulder lifts off the floor'), L('Давишь коленями до боли', 'Forcing the knees down')],
    easy: L('Подушка под колени', 'A cushion under the knees'), hard: L('Задержка 30 сек на сторону', 'Hold 30 s each side') },
  bridge: { ...both(['bridge-0', 'bridge-1']), cap: [L('Лёжа', 'Lie down'), L('Таз вверх', 'Hips up')],
    steps: [L('Стопы близко к тазу', 'Feet close to the hips'), L('Поднимай таз, сжимая ягодицы', 'Lift the hips, squeezing the glutes'), L('Плечи, таз и колени одной линией', 'Shoulders, hips and knees in a line')],
    errs: [L('Прогиб в пояснице', 'Arching the lower back'), L('Опора на шею', 'Pushing through the neck')],
    easy: L('Невысоко', 'Lift only a little'), hard: L('На одной ноге', 'On one leg') },
  chest: { ...both(['chest']), cap: [L('Держи', 'Hold')],
    steps: [L('Ладонь на стене на уровне плеча', 'Palm on the wall at shoulder height'), L('Корпус разворачивай от стены', 'Turn the body away from the wall'), L('По 30 сек на каждую руку', '30 s for each arm')],
    errs: [L('Плечо поднимается', 'The shoulder lifts'), L('Тянешь до боли', 'Stretching into pain')],
    easy: L('Рука ниже', 'Hand lower'), hard: L('Рука выше плеча', 'Hand above the shoulder') },
  superman: { ...both(['superman-0', 'superman-1']), cap: [L('Лёжа', 'Lie down'), L('Подними руки и ноги', 'Lift arms and legs')],
    steps: [L('Лёжа на животе, руки вперёд', 'Lie face down, arms forward'), L('Подними руки, грудь и ноги', 'Lift arms, chest and legs'), L('Держи 3 сек и опусти', 'Hold 3 s and lower')],
    errs: [L('Задираешь голову', 'Craning the head up'), L('Поднимаешь слишком высоко', 'Lifting too high')],
    easy: L('Только руки или только ноги', 'Arms only or legs only'), hard: L('Задержка 5 сек', 'Hold 5 s') },
  lunge: { ...both(['squat-0', 'lunge']), cap: [L('Встань ровно', 'Stand tall'), L('Выпад', 'Lunge')],
    steps: [L('Шаг вперёд или назад', 'Step forward or back'), L('Оба колена под 90°', 'Both knees at 90°'), L('Корпус прямо, оттолкнись и вернись', 'Torso upright, push back up')],
    errs: [L('Колено уходит за носок', 'Front knee past the toes'), L('Корпус заваливается вперёд', 'Leaning forward')],
    easy: L('Держись за стул', 'Hold a chair'), hard: L('Пауза внизу', 'Pause at the bottom') },
  climber: { ...both(['pushup-0', 'climber']), cap: [L('Упор', 'Plank'), L('Колено к груди', 'Knee to chest')],
    steps: [L('Упор на прямых руках', 'High plank, arms straight'), L('Колено к груди, затем другое', 'Knee to chest, then the other'), L('Таз на одном уровне', 'Keep the hips level')],
    errs: [L('Таз задирается вверх', 'Hips pop up'), L('Плечи уходят за ладони', 'Shoulders behind the hands')],
    easy: L('Медленно шагами', 'Slowly, step by step'), hard: L('Быстрее, в темпе бега', 'Faster, like running') },
  kneepush: { f: ['kneepush-0', 'kneepush-1'], cap: [L('Упор с колен', 'From the knees'), L('Грудь к полу', 'Chest down')],
    steps: [L('Колени на полу, ладони под плечами', 'Knees down, hands under shoulders'), L('Линия от колен до головы', 'A line from knees to head'), L('Грудь к полу и обратно', 'Chest to the floor and back')],
    errs: [L('Таз остаётся сзади', 'Hips stay back'), L('Голова опускается первой', 'Head drops first')],
    easy: L('От стены', 'Against a wall'), hard: L('Обычные отжимания', 'Full push-ups') },
  plankelbow: { f: ['plankelbow'], cap: [L('Держи', 'Hold')],
    steps: [L('Локти под плечами', 'Elbows under the shoulders'), L('Тело одной линией', 'Body in one line'), L('Живот подтянут, дыши', 'Belly in, keep breathing')],
    errs: [L('Поясница проваливается', 'Lower back sags'), L('Таз высоко вверху', 'Hips too high')],
    easy: L('С колен', 'On the knees'), hard: L('Дольше на 10 сек', '10 s longer') },
  calf: { f: ['squat-0', 'calf'], cap: [L('Встань ровно', 'Stand tall'), L('На носки', 'Up on toes')],
    steps: [L('Встань ровно', 'Stand tall'), L('Медленно поднимись на носки', 'Slowly rise onto the toes'), L('Медленно опустись', 'Lower slowly')],
    errs: [L('Падаешь вниз', 'Dropping down fast'), L('Вес на мизинцах', 'Weight on the little toes')],
    easy: L('Держись за стену', 'Hold a wall'), hard: L('На одной ноге', 'On one leg') },
  scap: { f: ['scap-0', 'scap-1'], cap: [L('Плечи свободно', 'Relaxed'), L('Сведи лопатки', 'Squeeze')],
    steps: [L('Локти согнуты у корпуса', 'Elbows bent by your sides'), L('Отведи локти назад', 'Draw the elbows back'), L('Сведи лопатки на 3 сек', 'Squeeze the shoulder blades 3 s')],
    errs: [L('Плечи поднимаются к ушам', 'Shoulders rise to the ears'), L('Прогиб в пояснице', 'Arching the lower back')],
    easy: L('Сидя', 'Sitting'), hard: L('Задержка 5 сек', 'Hold 5 s') },
  birddog: { f: ['birddog-0', 'birddog-1'], cap: [L('На четвереньках', 'All fours'), L('Рука и нога', 'Arm and leg')],
    steps: [L('Спина ровная, как стол', 'Back flat like a table'), L('Вытяни противоположные руку и ногу', 'Reach opposite arm and leg'), L('Вернись и смени сторону', 'Return and switch sides')],
    errs: [L('Таз заваливается вбок', 'Hips tip to the side'), L('Живот провисает', 'Belly sags')],
    easy: L('Только нога или только рука', 'Leg only or arm only'), hard: L('Задержка 5 сек', 'Hold 5 s') },
  breathlie: { f: ['breathlie'], cap: [L('Дыши', 'Breathe')],
    steps: [L('Лёжа, колени согнуты', 'Lie down, knees bent'), L('Ладонь на животе', 'A hand on the belly'), L('Вдох носом, длинный выдох', 'Breathe in through the nose, long out-breath')],
    errs: [L('Дышишь только грудью', 'Breathing only into the chest'), L('Торопишься', 'Rushing')],
    easy: L('Короче выдох', 'Shorter out-breath'), hard: L('Выдох на 6 счётов', 'Out-breath for 6 counts') },
  kneeschest: { f: ['kneeschest'], cap: [L('Обними колени', 'Hug the knees')],
    steps: [L('Лёжа на спине', 'Lie on your back'), L('Обними колени руками', 'Hug your knees'), L('Мягко покачайся', 'Rock gently')],
    errs: [L('Отрываешь голову', 'Lifting the head'), L('Тянешь колени силой', 'Pulling the knees hard')],
    easy: L('По одному колену', 'One knee at a time'), hard: L('Дольше и медленнее', 'Longer and slower') },
  butterfly: { f: ['butterfly'], cap: [L('Держи', 'Hold')],
    steps: [L('Сядь, стопы вместе', 'Sit, soles together'), L('Колени мягко вниз', 'Let the knees drop softly'), L('Спина прямая', 'Back straight')],
    errs: [L('Давишь на колени руками', 'Pushing the knees down'), L('Сутулишься', 'Slouching')],
    easy: L('Стопы дальше от себя', 'Feet further away'), hard: L('Наклон вперёд', 'Lean forward') },
  walk: { f: ['walk-0', 'walk-1'], cap: [L('Шаг', 'Step'), L('Другой', 'And again')],
    steps: [L('Иди спокойно на месте', 'Walk calmly in place'), L('Руки двигаются в такт', 'Arms swing in time'), L('Дыши ровно', 'Breathe evenly')],
    errs: [L('Сутулишься', 'Slouching'), L('Задерживаешь дыхание', 'Holding your breath')],
    easy: L('Держись за стул', 'Hold a chair'), hard: L('Колени выше', 'Knees higher') },
  hip: { f: ['hip-0', 'hip-1'], cap: [L('Таз влево', 'Hips left'), L('Таз вправо', 'Hips right')],
    steps: [L('Руки на поясе, колени мягкие', 'Hands on the waist, soft knees'), L('Плавные круги тазом', 'Slow hip circles'), L('В обе стороны', 'Both directions')],
    errs: [L('Двигаются плечи', 'Shoulders move'), L('Прямые зажатые колени', 'Locked knees')],
    easy: L('Меньше круг', 'Smaller circle'), hard: L('Медленнее', 'Slower') },
  chair: { f: ['chair-0', 'chair-1'], cap: [L('Встань', 'Stand'), L('К стулу', 'Toward the chair')],
    steps: [L('Стул сзади для опоры', 'A chair behind you'), L('Таз назад к стулу, неглубоко', 'Hips back toward the chair, not deep'), L('Встань через пятки', 'Stand up through the heels')],
    errs: [L('Плюхаешься на стул', 'Dropping onto the chair'), L('Колени внутрь', 'Knees cave in')],
    easy: L('Садись на стул', 'Sit down on the chair'), hard: L('Пауза над стулом', 'Pause above the chair') },
  arms: { f: ['arms-0', 'arms-1'], cap: [L('Выдох', 'Breathe out'), L('Вдох, руки вверх', 'Breathe in, arms up')],
    steps: [L('Сядь прямо', 'Sit up straight'), L('Вдох: руки вверх', 'Breathe in: arms up'), L('Выдох: руки вниз', 'Breathe out: arms down')],
    errs: [L('Плечи к ушам', 'Shoulders to the ears'), L('Прогиб в спине', 'Arching the back')],
    easy: L('Руки до плеч', 'Arms to shoulder height'), hard: L('Медленнее', 'Slower') },
  breathseat: { f: ['breathseat'], cap: [L('Дыши', 'Breathe')],
    steps: [L('Сядь удобно, спина прямая', 'Sit comfortably, back straight'), L('Руки на животе', 'Hands on the belly'), L('Длинный спокойный выдох', 'A long calm out-breath')],
    errs: [L('Сутулишься', 'Slouching'), L('Если кружится голова, остановись', 'If you feel dizzy, stop')],
    easy: L('Сидя на стуле', 'Sitting on a chair'), hard: L('Выдох на 6 счётов', 'Out-breath for 6 counts') },
  pelvictilt: { f: ['bridge-0'], cap: [L('Поясница к полу', 'Back to the floor')],
    steps: [L('Лёжа, колени согнуты', 'Lie down, knees bent'), L('Прижми поясницу к полу на выдохе', 'Press the lower back down on the out-breath'), L('Отпусти на вдохе', 'Release on the in-breath')],
    errs: [L('Отрываешь таз', 'Lifting the hips'), L('Задерживаешь дыхание', 'Holding your breath')],
    easy: L('Меньше движение', 'Smaller movement'), hard: L('Задержка 3 сек', 'Hold 3 s') },
};

/** Whose photos to show: saved choice, else the user's own. */
export function picG(s: AppState): PicG {
  try { const v = localStorage.getItem('lm.wkpicg'); if (v === 'm' || v === 'f') return v; } catch { /* */ }
  return isSister(s) ? 'f' : 'm';
}
export function setPicG(g: PicG) { try { localStorage.setItem('lm.wkpicg', g); } catch { /* */ } }

/** Frame URLs for one exercise; falls back to the other set when this one has none. */
export function frames(id: string | undefined, g: PicG): { urls: string[]; g: PicG } | null {
  const p = id ? PICS[id] : undefined;
  if (!p) return null;
  const list = g === 'm' ? p.m ?? null : p.f;
  const gg: PicG = list ? g : 'f';
  return { urls: (list ?? p.f).map((x) => `/app/wk/${gg}-${x}.webp`), g: gg };
}
export const hasBoth = (id?: string) => Boolean(id && PICS[id]?.m);
