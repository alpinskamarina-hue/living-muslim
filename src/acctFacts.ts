// Коротко об аккаунте (28.12.2026, макет /mnt/project-files/hq-users-more/mockup.png, supabase/hq-users-more.sql, /privacy §3).
// The phone tells the server about its own signed-in account, once a day: phone or computer, installed or not, language,
// brother or sister, reminders on or off. The server adds the country (never the city) and the kind of source from the
// first visit and does not keep the browser id. Never: sections, prayer, Quran, nikah, the cycle, messages.
import { accessToken, authMe } from './auth';
import { LANG } from './i18n';
import { mailOn } from './mailRemind';
import { isStandalone } from './push';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const LS = 'lm.acct.put';

export function deviceKind(ua = navigator.userAgent, touch = navigator.maxTouchPoints): 'ios' | 'android' | 'desktop' {
  if (/android/i.test(ua)) return 'android';
  // An iPad calls itself a Mac; a Mac has no touch screen.
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touch > 1) ? 'ios' : 'desktop';
}

export async function syncAcct(me: 'm' | 'f' | undefined, remind: boolean): Promise<void> {
  const u = authMe();
  if (!u) return;
  const device = deviceKind();
  const args = {
    p_vid: '', p_device: device, p_installed: isStandalone() ? true : device === 'desktop' ? null : false,
    p_lang: LANG, p_gender: me ?? '', p_remind: remind || mailOn(),
  };
  const key = [new Date().toISOString().slice(0, 10), u.id, ...Object.values(args)].join('|');
  try {
    if (localStorage.getItem(LS) === key) return;
    args.p_vid = localStorage.getItem('lm.vid') ?? '';
    const t = await accessToken();
    if (!t) return;
    const r = await fetch(`${SB}/rest/v1/rpc/lm_acct_put`, {
      method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    });
    if (r.ok) localStorage.setItem(LS, key);
  } catch { /* offline, or the SQL is not run yet: next time */ }
}
