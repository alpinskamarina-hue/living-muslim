// «Хадиджа решила сама» (26.12.2026, макет /mnt/project-files/hq-clear утверждён Ильгизом): what she decided on the tasks
// of the team instead of a card to him. The decisions are made on the server (api/_task_check.js ladderPass, field kd);
// here only the lines for the screen and how to turn one back.
import { RS_GEN, RS_TO, type RashidState, type RsTask } from './rashid';
import { tkAll } from './teamTasks';
import { humOf, named } from './plainRules.js';

const DAY = 86400000;
export interface SelfRow { key: string; face: string; text: string; undo: string; task: RsTask; patch?: Partial<RsTask>; rule?: boolean }
const short = (s: string, n = 90) => { const t = s.replace(/\s+/g, ' ').replace(/«/g, '„').replace(/»/g, '“').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const name = (x: RsTask) => (x.to === 'blog' ? 'Авторы блога' : RS_TO[x.to] ?? x.to);

/** Her decisions of the last 24 hours, the newest first; the ones he turned back are gone (kd is cleared). */
export function selfRows(s: RashidState | null, now = Date.now()): SelfRow[] {
  const list = tkAll(s);
  return list.filter((x) => x.kd && now - Date.parse(x.kd.at) < DAY).sort((a, b) => b.kd!.at.localeCompare(a.kd!.at)).map((x): SelfRow => {
    const face = x.to === 'blog' ? 'katiba' : x.to;
    const base = { key: x.id, face, task: x };
    if (x.kd!.k === 'tidy') return { ...base, face: 'khadija', text: `Закрыла уже сделанное: «${short(humOf(x)?.q ?? named(x.t, list))}»`, undo: 'Вернуть мне', patch: { st: 'ok', own: true, done: undefined, by: undefined, kd: undefined } };
    if (x.kd!.k === 'ext') return { ...base, text: `${name(x)}: «${short(x.t)}» опаздывает, дала ещё 2 дня`, undo: 'Снять', patch: { st: 'no', by: 'ты снял', kd: undefined } };
    if (x.kd!.k === 'drop') return { ...base, text: `${name(x)}: «${short(x.t)}» не сделано за два срока, сняла`, undo: 'Вернуть', patch: { st: x.kd!.was?.st === 'took' ? 'took' : 'ok', by: 'ты вернул', done: undefined, lad: 0, ext: undefined, kd: undefined, due: new Date(now + 2 * DAY).toISOString() } };
    if (x.kd!.k === 'give') return { ...base, text: `«${short(x.t)}»: отдала Хакиму, это не твоя работа`, undo: 'Вернуть мне', patch: { to: 'owner', st: 'ok', own: true, kd: undefined } };
    return { ...base, text: `Совет для ${RS_GEN[x.to] ?? name(x)}: «${short(x.t)}» учтён один раз`, undo: 'Сделать правилом', rule: true, patch: { kd: undefined, by: 'ты принял, работает всегда', res: 'принято в навыки' } };
  });
}
export const SELF_RULES = [
  'Задача опоздала: продлеваю один раз на 2 дня. Опять не сделана: снимаю и пишу тебе в вечернем итоге. Задачи, которые поставил ты сам, не снимаю.',
  'Просьбу закрыть задачи, которые уже закрыты, тебе не показываю, убираю сама.',
  'Помощник на паузе: его карточки не показываю, задачи ждут вместе с ним. Срочное показываю всегда.',
  'Советы помощников друг другу решаю сама: они учитываются один раз, правилом навсегда становятся только по твоей кнопке.',
  'Кончился бюджет помощника на день: он продолжит завтра.',
  'Тебе приношу только деньги, публикации, вход под твоим паролем и выбор, который меняет планы.',
];
