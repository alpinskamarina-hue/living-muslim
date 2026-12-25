// Errors in people's browsers for «Хаким» («Для владельца» → Хаким, supabase/hakim.sql → rpc lm_err).
// Only the message, the page path, where in the code (file:line) and the browser family; no names, no content,
// at most 5 different errors per page load. Only on living-muslim.app, so test links and other sites add nothing.
import { assetFailed, isOwnAsset, reloading, STALE_MSG, staleReload } from './stale';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

const seen = new Set<string>();
// Noise that is not ours: extensions, aborted loads, the browser's own warnings.
// «Java object is gone»: an Android in-app browser (WebView of Facebook, Instagram, Telegram) dropped its own bridge object, not our code (23.12).
// «window.webkit.messageHandlers»: the same on iPhone, a script an in-app browser adds to the page; the app never uses it (25.12).
const SKIP = /ResizeObserver loop|Java object is gone|webkit\.messageHandlers|Script error\.?$|extension:\/\/|^AbortError|The user aborted|Load failed$|NotAllowedError|play\(\) request was interrupted|cancelled$/i;

export function browser(): string {
  const u = navigator.userAgent;
  const os = /iphone|ipad|ipod/i.test(u) ? 'iOS' : /android/i.test(u) ? 'Android' : /windows/i.test(u) ? 'Windows' : /mac os/i.test(u) ? 'Mac' : /linux/i.test(u) ? 'Linux' : '';
  const b = /SamsungBrowser/i.test(u) ? 'Samsung' : /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'другой';
  const pwa = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true ? ' · иконка' : '';
  return `${b} ${os}${pwa}`.trim();
}

function vid(): string { try { return localStorage.getItem('lm.vid') ?? ''; } catch { return ''; } }

// The last errors on this phone (any site): they go with a complaint the person sends through the assistant,
// and an error makes the assistant offer «Похоже, что-то пошло не так. Рассказать мне?» (src/feedback.ts).
const recent: { at: number; msg: string; path: string }[] = [];
export const recentErrors = (mins = 30) => recent.filter((e) => e.at > Date.now() - mins * 60000);
let toServer = false;

function send(msg: string, src: string) {
  msg = String(msg || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  // The page is reloading to the new release (src/stale.ts): what the old page says on the way out is not an error.
  if (reloading()) return;
  if (!msg || SKIP.test(msg) || SKIP.test(src)) return;
  recent.push({ at: Date.now(), msg, path: location.pathname.slice(0, 80) });
  if (recent.length > 5) recent.shift();
  try { window.dispatchEvent(new CustomEvent('lm:err', { detail: msg })); } catch { /* */ }
  if (!toServer) return;
  const key = `${msg}|${src}`;
  if (seen.has(key) || seen.size >= 5) return;
  seen.add(key);
  const path = location.pathname.replace(/\/[A-Za-z0-9]{6,}$/, '/…').slice(0, 120);
  fetch(`${SB}/rest/v1/rpc/lm_err`, {
    method: 'POST', keepalive: true,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_vid: vid(), p_path: path, p_msg: msg, p_src: src.slice(0, 200), p_ua: browser() }),
  }).catch(() => { /* never break the page */ });
}

const where = (file?: string, line?: number) => (file ? `${file.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '')}${line ? `:${line}` : ''}` : '');

let leaving = false;

export function startErrorLog() {
  ['pagehide', 'beforeunload'].forEach((t) => window.addEventListener(t, () => { leaving = true; }));
  window.addEventListener('pageshow', () => { leaving = false; });
  // Robots and automated browsers (search engines rendering pages, SEO tools) are not people: nothing to the server.
  const robot = navigator.webdriver === true || /bot|crawl|spider|slurp|headless|lighthouse|preview|google-inspectiontool|chrome-lighthouse/i.test(navigator.userAgent);
  toServer = !robot && /(^|\.)living-muslim\.app$/.test(location.hostname);
  window.addEventListener('error', (e) => {
    // A failed <img>/<script> load has no message: report scripts and styles only (a missing piece of the app).
    if (!e.message && e.target && (e.target as HTMLElement).tagName) {
      const t = e.target as HTMLScriptElement & HTMLLinkElement;
      if (t.tagName !== 'SCRIPT' && t.tagName !== 'LINK') return;
      const url = t.src || t.href || '';
      // The page is leaving (a reload, another page): Safari reports every unfinished load as failed.
      if (leaving) return;
      // <link rel="modulepreload"> is a script too; only rel="stylesheet" is a file of styles.
      const css = t.tagName === 'LINK' && /stylesheet/i.test(t.rel) || /\.css(\?|$)/.test(url);
      if (isOwnAsset(url)) {
        // Gone after a new release → reload (stale.ts); still there → a cut load, not an error; no answer → one
        // line per page about the connection instead of one per file.
        void assetFailed(url).then((r) => {
          if (r === 'offline' && !leaving) send('Нет связи с сайтом: файлы приложения не загрузились', 'сеть телефона');
        });
        return;
      }
      // Google fonts, Analytics and other outside files: the page works without them (system fonts), and
      // blockers and robots cut them all the time (07.12: 75 «errors» an hour from robots on /en/* pages).
      if (!isOwnAsset(url) && /^https?:/.test(url) && !url.startsWith(location.origin)) return;
      send(`Не загрузился файл ${css ? 'стилей' : 'скрипта'}`, where(url));
      return;
    }
    send(e.message, where(e.filename, e.lineno));
  }, true);
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { message?: string; stack?: string } | string | undefined;
    const msg = typeof r === 'string' ? r : r?.message || '';
    if (STALE_MSG.test(msg) && staleReload()) return;
    // The person chose «Не сейчас» in the consent sheet (cloud.ts ensureId): their choice, not an error (08.12).
    if (msg === 'consent') return;
    const at = typeof r === 'object' && r?.stack ? /\((https?:[^)]+)\)|at (https?:\S+)/.exec(r.stack) : null;
    send(msg ? `Promise: ${msg}` : '', at ? where(at[1] || at[2]) : '');
  });
}

/** An error the app noticed itself (a phone that can't play a voice message): the same rules as above. */
export function logError(msg: string, src: string) { send(msg, src); }
