// Шаг 5 «Журнал запусков» (20.12.2026, макет /mnt/project-files/team-runs/mockup.png): every minute push-tick writes how
// long each part ran and how it ended (lm_runs, supabase/team-runs.sql, 7 days). The same part failing 3 times in a row
// becomes Хаким's usual incident (key run:<part>, «не работает» in «Решить»); when it works again the incident closes
// with «Починилось в …», like the site's checks. Not a Vercel function (the «_»).
import { notify } from './_hakim.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) { const e = new Error(`${fn} ${r.status}`); e.status = r.status; throw e; }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Part of the minute → [name for the owner, the assistant it belongs to (pause), feminine]. The same as src/teamRuns.ts. */
export const RUN_PARTS = {
  push: ['Пуши о намазе и привычках', '', false], chat: ['Пуши чата', '', false], ai: ['Ответы ИИ в кругах', '', false],
  umrah: ['Пуши Умры', '', false], asks: ['Просьбы о дуа', '', false], seek: ['«Сейчас ищу»', '', false], nikah: ['Пуши Никаха', '', false],
  posts: ['Пуши постов', '', false], ga: ['Google Analytics', '', false],
  hakim: ['Хаким', 'hakim', false], blog: ['Блог', 'hakim', false], blogc: ['Комментарии блога', 'katiba', false], katiba: ['Марьям Катиба', 'katiba', true], amin: ['Амин', 'amin', false],
  khazin: ['Хазин', 'khazin', false], khabar: ['Хабар', 'khabar', false], bashir: ['Башир', 'bashir', false], safir: ['Сафир', 'safir', false],
  kutubi: ['Кутуби', 'kutubi', false], muhtasib: ['Мухтасиб', 'muhtasib', false], uposts: ['Посты «для всех»', 'muhtasib', false],
  khadija: ['Хадиджа', 'khadija', true], rashid: ['Рашид', 'rashid', false], links: ['Задачи между помощниками', '', false], prs: ['Карточки задач Claude', '', false], ship: ['Проверка после выкладки', '', false],
};
const TZ = 'Europe/Amsterdam';
const hm = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);

let missing = false;
/** Write this minute; open / close Хаким's incident for a part that broke / works again. → a short line for the log. */
export async function runsSave(secret, ms, parts) {
  if (missing || !secret) return 'off';
  let r;
  try { r = await rpc('lm_runs_add', { p_secret: secret, p_ms: Math.round(ms), p_parts: parts }); } catch (e) {
    if (e.status === 404) { missing = true; return 'no sql'; }
    throw e;
  }
  if (!r) return 'no secret';
  const inc = (op, k, title = '', level = '', info = null) => rpc('lm_hakim_incident', { p_secret: secret, p_op: op, p_k: k, p_title: title, p_level: level, p_info: info });
  const out = [];
  for (const name of r.streak || []) {
    const [ru, agent, she] = RUN_PARTS[name] || [name, '', false];
    const note = String(parts[name]?.[2] || '').replace(/^error:\s*/, '').slice(0, 140);
    const since = hm(new Date(Date.now() - 2 * 60000));
    const others = Object.entries(parts).filter(([k, v]) => k !== name && v[1]).length;
    const title = `${ru}: не работает 3 раза подряд · ${note || 'ошибка'}`;
    const info = {
      who: agent ? `${ru}: ${she ? 'её' : 'его'} работа стоит, остальные помощники работают` : 'эта часть сайта стоит, помощники работают',
      checked: `3 раза подряд с ${since}. Остальные части работают: ${others}.`,
      sample: note, todo: 'Отдай Claude или поставь паузу. Если ошибка уйдёт сама, карточка закроется.', run: name, agent,
    };
    const i = await inc('open', `run:${name}`, title, 'red', info).catch(() => null);
    if (i?.new) {
      const n = await notify(secret, 'Хаким · срочно', `${title}. 3 раза подряд.`, { agent: 'hakim', kind: 'break', url: '/hq' }).catch(() => 0);
      if (n) await inc('notified', `run:${name}`).catch(() => null);
    }
    out.push(`broke ${name}`);
  }
  for (const name of r.fixed || []) {
    const c = await inc('close', `run:${name}`).catch(() => null);
    if (c?.notified) {
      await notify(secret, 'Хаким', `Починилось в ${hm(new Date())}: ${c.title}.`, { agent: 'hakim', kind: 'fixed' }).catch(() => 0);
      await inc('closed_notified', `run:${name}`).catch(() => null);
    }
    out.push(`fixed ${name}`);
  }
  return out.join(', ') || 'ok';
}
