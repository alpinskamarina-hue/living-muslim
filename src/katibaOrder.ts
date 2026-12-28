// «Пост по новости на заказ» (14.12.2026, mockup /mnt/project-files/katiba-news-ask screens 4–5): the owner presses
// «Пост в круг · Катиба» on a news of Хабар or «Написать пост сейчас» on a task of Катиба, and she writes the draft at
// once instead of the next morning. The tasks of the team about the same news move to «Катиба написала черновик».
import { katibaOrder } from './components/AdminKatiba';
import { rashidLoad, rsTasksPatch, type RsTask } from './rashid';

export const KT_DRAFTED = 'Катиба написала черновик · ждёт «Опубликовать» у неё в комнате';

/** Ask Катиба for a post now; mark the open tasks of hers that `match` (or the one `id`). Returns a line for the owner. */
export async function orderPost(ask: string, src: 'khabar' | 'task', match: (x: RsTask) => boolean): Promise<string> {
  const r = await katibaOrder(ask, src);
  if (r.error || !r.id) return r.error === 'owner' ? 'Это может только владелец.' : 'Катиба сейчас не смогла написать, попробуй через минуту.';
  try {
    const s = await rashidLoad(1);
    const ids = (s?.tasks?.list || []).filter((x) => x.to === 'katiba' && (x.st === 'ok' || x.st === 'took') && match(x)).map((x) => x.id);
    if (ids.length) await rsTasksPatch(Object.fromEntries(ids.map((id) => [id, { st: 'took' as const, by: KT_DRAFTED }])));
  } catch { /* the draft is there anyway */ }
  return `Готово: черновик «${r.title || 'пост'}» у Катибы. Открой её комнату и нажми «Опубликовать».`;
}
