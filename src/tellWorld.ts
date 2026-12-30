// Telling the world (30.12.2026, Ильгиз: services too, not only circles): what «Поделиться» of posts (ShareSheet.tsx) and
// of services (InShare.tsx) have in common. A service goes as a post with a link to it; the feed draws it as a card.
import { _t } from './i18n';
import { cloudMe, ensureMe, signupName } from './cloud';
import { upostNew } from './social';
import { upostHandOver } from './userPosts';
import { myCc } from './world';
import { svcOf, type SvcCard } from './svcCard';

/** Why the server did not take a post. mine = one of my own 3 posts a day, not a shared one. */
export function worldErr(r: string, mine: boolean): string {
  return r === 'often' ? mine ? _t("На сегодня хватит: свои посты миру можно показать до 3 раз в день.") : _t("На сегодня хватит: миру можно рассказать до 10 раз в день.")
    : r === 'muted' ? _t("Сейчас ты не можешь писать посты.") : r === 'talk' ? _t("Под этим постом уже есть ответы круга, они написаны только для своих. Для всех лучше написать новый пост.")
    : r === 'gone' ? _t("Этот пост удалён или закрыт для тебя.") : r === 'link' ? _t("В словах для всего мира ссылки и ники нельзя.") : r === 'share' ? _t("Этот пост нельзя переслать дальше.") : _t("Нет связи. Попробуй ещё раз");
}
/** The post is made: Мухтасиб reads it, then `say` tells how it ended. */
export function worldAfter(r: { id?: number; status?: string }, say: (t: string) => void, also?: () => void) {
  const show = () => { window.dispatchEvent(new Event('lm-uposts')); also?.(); };
  show();
  if (r.status === 'review' && r.id) void upostHandOver(r.id).then((v) => { show(); say(v === 'ok' ? _t("Готово. Твой пост видит весь мир.") : _t("Пост ждёт проверки командой. После неё его увидит весь мир.")); });
  else setTimeout(() => say(_t("Готово. Твой пост видит весь мир.")), 0);
}

const HOME = 'https://living-muslim.app';
/** The address of a service for everyone, or null: a family list, a circle, «Вместе» are for one's own people only.
 *  My place, my nick and the marks of a link never go to the world; `near` = the card was about my place. */
export function worldLink(link: string): { u: string; near: boolean } | null {
  const x = svcOf(link);
  if (!x || x.s === 'circle' || (x.s === 'basket' && x.k)) return null;
  const u = new URL(link), near = u.searchParams.has('lat');
  if (u.searchParams.has('tg')) return null;
  for (const k of ['r', 'f', 'by']) u.searchParams.delete(k);
  if (near) u.search = '';
  let out = HOME + u.pathname + u.search;
  if (out.length > 500) out = HOME + u.pathname; // the points of a chapter
  return out.length > 500 ? null : { u: out, near };
}
/** A service for the whole world. '' = the post is made, else why not. */
export async function tellSvc(c: SvcCard, foot: string, link: string, words: string, say: (t: string) => void): Promise<string> {
  const w = worldLink(link);
  if (!w) return _t("Нет связи. Попробуй ещё раз");
  if (!cloudMe()) await ensureMe(signupName()).catch(() => null);
  const t = w.near || !c.h ? c.n : c.h, s = w.near ? foot : c.a ?? '';
  const r = await upostNew(words.trim(), [], true, [], { link: { u: w.u, t: t.slice(0, 160), s: s.slice(0, 240) }, cc: myCc() || undefined });
  if (r.r !== 'ok') return worldErr(r.r, true);
  worldAfter(r, say);
  return '';
}
