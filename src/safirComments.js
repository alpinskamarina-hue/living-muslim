// «Комментарии» (26.12.2026): the rules shared by the page (src/components/SafirComments.tsx) and the server
// (api/_safir_comments.js). Plain JS, types in safirComments.d.ts.

/** Signs one answer may have in each network. */
export const CM_MAX = { ig: 1000, fb: 2000, th: 500, yt: 2000, tg: 2000 };
/** What the API of each network lets us do with a comment of another person. */
export const CM_CAN = {
  ig: { hide: true, del: true, text: 'Читать, отвечать, скрывать, удалять.' },
  fb: { hide: true, del: true, text: 'Читать, отвечать, скрывать, удалять.' },
  th: { hide: true, del: false, text: 'Читать, отвечать, скрывать. Удалять чужие нельзя.' },
  yt: { hide: true, del: false, text: 'Читать, отвечать, скрывать. До 200 ответов в день.' },
  tg: { hide: false, del: true, text: 'Читать, отвечать, удалять.' },
};
export const CM_MODES = ['draft', 'auto', 'own'];
/** The rules with their defaults (cfg.cm). */
export const cmCfg = (c) => ({
  mode: CM_MODES.includes(c?.mode) ? c.mode : 'draft', spam: c?.spam === true, sign: c?.sign !== false, now: c?.now !== false, eve: c?.eve !== false,
});
/** These kinds are never answered without a person, whatever the mode. */
export const CM_HUMAN = ['faith', 'complaint', 'personal'];
/** Сафир's text is ready to go out by «Отправить готовые»: he is sure, and it is not one of the kinds above. */
export const cmReady = (x) => x.status === 'wait' && Boolean(x.draft) && Boolean(x.sure) && ['simple', 'question'].includes(x.kind);
/** Threads hides only a direct answer to our post. */
export const cmCanHide = (x) => CM_CAN[x.net].hide && !(x.net === 'th' && x.parent);
export const cmLen = (t, net) => (net === 'th' ? [...String(t)].reduce((a, c) => a + (/\p{Extended_Pictographic}/u.test(c) ? new TextEncoder().encode(c).length : 1), 0) : [...String(t)].length);
export const CM_SIGN = 'Сафир, ИИ-помощник';
/** An address in a text that is not ours, or somebody's @name: such a draft of a model is never used. */
export function cmForeign(t) {
  const s = String(t || '');
  if (/(^|[\s(])@[\p{L}\d_.]{2,}/u.test(s)) return true;
  const urls = s.match(/(?:https?:\/\/)?(?:[\p{L}\d-]+\.)+(?:[a-z]{2,}|рф|рус|онлайн|сайт)(?![\p{L}\d])(?:\/\S*)?/giu) || [];
  return urls.some((u) => !/^(?:https?:\/\/)?(?:www\.)?living-muslim\.app(?:[/?#]|$)/i.test(u));
}
