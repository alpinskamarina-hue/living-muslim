import { useState } from 'react';
import { TeamFace } from './TeamFace';
import { hakimSet, type HakimState } from './AdminHakim';
import type { AgentId } from '../hq';
import type { RsTask } from '../rashid';
import { IDLE_N, LINK_KEEP, linkIdle, linkTone, linkUse, type LinkIdle } from '../linkUse';

// «Команда» → «Связи» (08.12.2026, макет /mnt/project-files/team-boost/mockup.png экран 6 утверждён): who gives whom a
// task by himself, each switch on or off. The server side is api/_link_task.js (the same keys) and api/_links.js
// (answers every 15 minutes without the owner). Settings: hakim_settings.s.links.

export const LINKS: { k: string; from: AgentId; to: AgentId; fromN: string; toN: string; when: string; off?: boolean }[] = [
  { k: 'amin_hakim', from: 'amin', to: 'hakim', fromN: 'Амин', toN: 'Хаким', when: 'письмо о поломке («не приходит код», «не открывается»)' },
  { k: 'fb_hakim', from: 'fb', to: 'hakim', fromN: 'Обращения', toN: 'Хаким', when: 'одна жалоба у 3+ людей за 3 часа' },
  { k: 'khazin_hakim', from: 'khazin', to: 'hakim', fromN: 'Хазин', toN: 'Хаким', when: 'оплата не прошла: проверить, не ошибка ли сайта' },
  { k: 'khabar_katiba', from: 'khabar', to: 'katiba', fromN: 'Хабар', toN: 'Катиба', when: 'вышла важная новость про Рамадан или умру: пост в круг' },
  { k: 'muhtasib_katiba', from: 'muhtasib', to: 'katiba', fromN: 'Мухтасиб', toN: 'Катиба', when: 'одно нарушение 5+ раз за неделю: пост-напоминание о правилах', off: true },
  { k: 'rashid_khabar', from: 'rashid', to: 'khabar', fromN: 'Рашид', toN: 'Хабар', when: 'тема, которую ищут, а у нас нет новости (из недельного отчёта)' },
  { k: 'bashir_rashid', from: 'bashir', to: 'rashid', fromN: 'Башир', toN: 'Рашид', when: 'частый вопрос людей в сети: идея статьи' },
  { k: 'khabar_safir', from: 'khabar', to: 'safir', fromN: 'Хабар', toN: 'Сафир', when: 'важная новость про Рамадан или умру: Сафир сам кладёт пост в план (правило в его комнате)' },
  { k: 'kutubi_katiba', from: 'kutubi', to: 'katiba', fromN: 'Кутуби', toN: 'Катиба', when: 'новая книга на полке «Для всех»: пост в круг' },
];
export type Links = Record<string, boolean>;
export const linkOn = (c: Links | undefined, k: string) => (c && k in c ? c[k] !== false : !LINKS.find((x) => x.k === k)?.off);

/** «Вхолостую» (шаг 6): switch the link off, or give it another week (the counter starts again). */
export async function linkIdleAnswer(st: HakimState | null, k: string, a: 'off' | 'week') {
  const idle: Record<string, LinkIdle> = { ...(st?.settings?.links_idle || {}) };
  if (a === 'off') { delete idle[k]; await hakimSet({ links: { ...(st?.settings?.links || {}), [k]: false }, links_idle: idle }); }
  else { idle[k] = { keep: new Date(Date.now() + 7 * 86400000).toISOString() }; await hakimSet({ links_idle: idle }); }
}

/** The card in «Решить» for a link that ran idle. */
export function LinkIdleCard({ st, k, reload }: { st: HakimState | null; k: string; reload: () => void }) {
  const l = LINKS.find((x) => x.k === k);
  const [busy, setBusy] = useState(false);
  if (!l) return null;
  const go = async (a: 'off' | 'week') => { setBusy(true); try { await linkIdleAnswer(st, k, a); } catch { alert('Не сохранилось.'); } setBusy(false); reload(); };
  return (
    <>
      <p className="tk-t"><b>{l.fromN} → {l.toN}: {IDLE_N} задач подряд, ни одна не дала результата</b></p>
      <p className="tiny">Связь на паузе: {l.fromN} работает дальше, просто не будит {l.toN === 'Катиба' ? 'Катибу' : l.toN}. Повод: {l.when}.</p>
      <div className="kt-acts">
        <button type="button" className="p" disabled={busy} onClick={() => void go('off')}>Выключить связь</button>
        <button type="button" disabled={busy} onClick={() => void go('week')}>Дать ещё неделю</button>
      </div>
    </>
  );
}

export function TeamLinks({ st, reload, tasks = [] }: { st: HakimState | null; reload: () => void; tasks?: RsTask[] }) {
  const [c, setC] = useState<Links>(st?.settings?.links ?? {});
  const use = linkUse(tasks, 14);
  const idle = st?.settings?.links_idle || {};
  const [busy, setBusy] = useState(false);
  const save = async (p: Links) => {
    const was = c; const next = { ...c, ...p }; setC(next); setBusy(true);
    try { await hakimSet({ links: next }); reload(); } catch { setC(was); alert('Не сохранилось. Проверь интернет.'); }
    setBusy(false);
  };
  if (!st) return <p className="tiny">Загружаю…</p>;
  return (
    <div className="lnk">
      <div className="hq-sec"><span>Кто кому ставит сам</span></div>
      {LINKS.map((l) => {
        const on = linkOn(c, l.k);
        return (
          <label key={l.k} className={`lnk-row${on ? '' : ' off'}`}>
            <TeamFace id={l.from} size={30} />
            <span className="lnk-ar">→</span>
            <TeamFace id={l.to} size={30} />
            <span className="lnk-t"><b>{l.fromN} → {l.toN}</b><small>{l.when}</small>
              {linkIdle(idle, l.k) && <small className="lnk-idle">на паузе: {IDLE_N} подряд без результата · ответь в «Решить»</small>}</span>
            {use[l.k] && <span className={`lnk-use ${linkTone(use[l.k])}`} title="за 14 дней: дала задач → вышло настоящих вещей">{use[l.k].n} → {use[l.k].out}{use[l.k].wait ? ` (+${use[l.k].wait})` : ''}</span>}
            <input type="checkbox" className="lnk-sw" checked={on} disabled={busy} onChange={(e) => save({ [l.k]: e.target.checked })} />
          </label>
        );
      })}
      <label className={`lnk-row lnk-ans${c.answer === false ? ' off' : ''}`}>
        <span className="lnk-t"><b>Отвечать на задачи без меня</b><small>каждые 15 минут, по одной задаче. Если выключить, ответ ждёт, пока ты откроешь Штаб.</small></span>
        <input type="checkbox" className="lnk-sw" checked={c.answer !== false} disabled={busy} onChange={(e) => save({ answer: e.target.checked })} />
      </label>
      <p className="tiny">Цифры: за 14 дней «дала задач → вышло». Вышло — только настоящая вещь: черновик в «Постах» Катибы, вышедший пост Сафира, страница в sitemap, PR на сайте. Ответ текстом не считается. {IDLE_N} подряд без результата → связь сама на паузу{LINK_KEEP.size ? ', кроме связей с Хакимом (они сторожат поломки)' : ''}.</p>
      <p className="tiny">Не больше 3 автозадач в день от одного помощника, один и тот же повод не чаще раза в неделю. Задачу, на которую нужен код, помощник честно передаёт Claude в утренний разбор.</p>
    </div>
  );
}
