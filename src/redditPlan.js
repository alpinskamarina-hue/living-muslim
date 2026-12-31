// The start on Reddit (30.12.2026, mockup /mnt/project-files/reddit approved; «Стратегия» 3.2 and 3.3): for 21 days from the
// first reply on Reddit the owner only helps, without links and without a word about the app; then the founder's story opens.
// cfg.rd = { start: 'YYYY-MM-DD', n: how many replies }. Shared by the server (api/_bashir.js) and the room (AdminBashirReddit.tsx).
export const RD_DAYS = 21;
const DAY = 86400000;
/** on: still in the 21 days (also before the first reply); day 0 = not begun; end = the day after which the story opens. */
export function rdPhase(cfg, now = Date.now()) {
  const t = Date.parse(`${cfg?.rd?.start || ''}T00:00:00Z`);
  if (!Number.isFinite(t)) return { on: true, day: 0, end: null };
  const day = Math.max(1, Math.floor((now - t) / DAY) + 1);
  return { on: day <= RD_DAYS, day: Math.min(day, RD_DAYS), end: new Date(t + RD_DAYS * DAY).toISOString().slice(0, 10) };
}

/** Is this text about our app? «A living Muslim» is an ordinary phrase, so the bare name is only a candidate («maybe»). */
export function aboutUs(text) {
  const s = String(text || '');
  if (/living-muslim\.app|livingmuslimapp/i.test(s)) return 'yes';
  return /\bLiving Muslim\b/.test(s) && /\bapps?\b|приложени/i.test(s) ? 'maybe' : 'no';
}
/** Our own pages: not a mention. own: what the owner marked «Это мы». */
export function ownPage(url, own = []) {
  const u = String(url || '').toLowerCase();
  if (/\/\/([a-z0-9-]+\.)*living-muslim\.(app|vercel\.app)([/?#]|$)|living-muslim\.vercel\.app|livingmuslimapp|t\.me\/(s\/)?living_muslim|61597538844398/.test(u)) return true;
  return own.some((x) => x && u.includes(String(x).toLowerCase()));
}
/** What to remember when he says «Это мы»: the account in the address (/@name/, /user/name/), else the page itself. */
export function ownMark(url) {
  try {
    const x = new URL(url);
    const m = x.pathname.match(/^\/(@[^/]+|user\/[^/]+|u\/[^/]+)/) || (/(^|\.)(x|twitter)\.com$/.test(x.host) ? x.pathname.match(/^\/([^/]+)/) : null);
    return `${x.host.replace(/^www\./, '')}${m ? `/${m[1]}/` : x.pathname}`.toLowerCase();
  } catch { return ''; }
}

// ---------- subreddits that forbid text written by AI (rules read 30.12.2026) ----------
// r/islam and r/converts say «No AI-generated text». There Башир shows no text of his own: the owner says his opinion by
// voice (api/_bashir_voice.js), and a translation is named openly by SAID_LINE. Nothing here helps AI text to pass as a person's.
const AI_BAN = ['islam', 'converts']; // the rest is learned from the rules (st.subs, api/_bashir_post.js)
export const subOf = (s) => (String(s || '').match(/(?:^|\/)r\/([A-Za-z0-9_]{2,30})/)?.[1] || '').toLowerCase();
export const aiBanned = (rules) => /\bno (use of )?(ai|chatgpt|llm)\b|\b(ai|chatgpt|llm)[- ]?(generated|written|assisted|content|posts?|slop|text)\b|artificial intelligence|\bchatgpt\b/i.test(String(rules || ''));
/** place: «r/islam» or an address on Reddit. */
export function noAi(place, subs) {
  const n = subOf(place);
  return Boolean(n) && (AI_BAN.includes(n) || subs?.[n]?.ai === true);
}
/** The address of his own post: https://www.reddit.com/r/<sub>/comments/<id>/, or ''. */
export function postUrl(s) {
  const m = String(s || '').trim().match(/^https?:\/\/(?:www\.|old\.|new\.|m\.)?reddit\.com\/r\/([A-Za-z0-9_]{2,30})\/comments\/([a-z0-9]{4,12})(?:[/?#]|$)/i);
  return m ? `https://www.reddit.com/r/${m[1]}/comments/${m[2].toLowerCase()}/` : '';
}
export const SAID_LINE = 'I said this in Russian and used a translator.';
