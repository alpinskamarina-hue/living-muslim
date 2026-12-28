// «Поделиться анкетой никаха» (mockup approved 05.12.2026): one link per profile, living-muslim.app/nikah/a/<code>.
// The page by the link shows no name, no contact and the photo only if the person chose «Видно».
// Server: supabase/nikah-share.sql.
import { useEffect, useState } from 'react';
import { isCloud, meRpc, serverHas } from './cloud';
import { LANG, _t } from './i18n';
import { track } from './usage';
import { saveNikah, type NkData, type NkMine } from './nikah';
import type { NkMine2 } from './nikahOpen';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export interface NkShareStats { code: string; opens: number; likes: number; joins: number }
export type NkPeek = { state: 'ok'; uid: string; gender: 'm' | 'f'; data: NkData; about: string; wali: boolean; pic: string | null } | { state: 'closed' | 'none' };

let readyP: Promise<boolean> | null = null;
/** true once nikah-share.sql is in the base. */
export function nikahShareReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  readyP ??= serverHas('lm_nikah_share_stats', { p_uid: null, p_token: '' });
  return readyP;
}
export function useNikahShareReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { void nikahShareReady().then(setOk); }, []);
  return ok;
}

export const shareUrl = (code: string) => `https://living-muslim.app${LANG === 'en' ? '/en' : ''}/nikah/a/${code}`;
export const shareLink = () => meRpc<string>('lm_nikah_share_link').catch(() => '');
export const shareClose = () => meRpc<boolean>('lm_nikah_share_close').catch(() => false);
export const shareStats = () => meRpc<NkShareStats | null>('lm_nikah_share_stats').catch(() => null);
export const shareLike = (code: string) => meRpc<string>('lm_nikah_share_like', { p_code: code }).catch(() => 'error');
export const shareJoin = (code: string) => meRpc<boolean>('lm_nikah_share_join', { p_code: code }).catch(() => false);

/** The card by the link, without signing in. count: a person opened it (once per browser). */
export async function sharePeek(code: string, count: boolean): Promise<NkPeek | 'net'> {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_nikah_share_peek`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code, p_count: count }) });
    if (!r.ok) return 'net';
    const j = await r.json();
    return j && typeof j.state === 'string' ? j : 'net';
  } catch { return 'net'; }
}

// Who came by a link: lm.nk.came = the code (to count «заполнил анкету» once the profile exists),
// lm.nk.from = the code whose «Интересна» was pressed before signing in or before one's own profile existed.
export const CAME = 'lm.nk.came', FROM = 'lm.nk.from';
export const getK = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
export const setK = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* */ } };

/** Save the profile with everything v2 keeps (so «Скрыть» or circles never reset the photo, the wali choice or the contact). */
export function saveFull(mine: NkMine, m2: NkMine2 | null, patch: Partial<NkMine>) {
  return saveNikah({ ...mine, ...patch, shared: mine.shared.map((s) => s.uid), ...(m2 ? { self_wali: m2.self_wali, open: m2.open, photo: m2.photo, contact: m2.contact } : {}) } as Parameters<typeof saveNikah>[0]);
}

/** After a profile is saved: count «пришёл по ссылке и заполнил» and send the «Интересна» pressed before. */
export function useCameByLink(mine: NkMine | null): string {
  const [msg, setMsg] = useState('');
  const ready = useNikahShareReady();
  useEffect(() => {
    if (!ready || !mine?.data.age) return;
    const came = getK(CAME), from = getK(FROM);
    if (came) { setK(CAME, ''); void shareJoin(came); }
    if (from) {
      setK(FROM, '');
      void shareLike(from).then((r) => {
        if (r === 'ok') { track('nikah', 'share_like'); setMsg(_t("Твой интерес по ссылке отправлен. Ответ увидишь здесь, в «Мой никах».")); }
        else if (r === 'age') { setK(FROM, from); setMsg(_t("Интерес по ссылке отправим, когда подтвердишь, что тебе есть 18.")); }
        else if (r === 'check') { setK(FROM, from); setMsg(_t("Интерес по ссылке отправим, когда твою анкету одобрят. Обычно это до 10 минут.")); }
        else if (r === 'limit') setMsg(_t("На сегодня хватит: не больше 10 в день."));
        else if (r === 'poly') setMsg(_t("Эта анкета не подходит по ответу о второй жене."));
      });
    }
  }, [ready, mine?.data.age]); // eslint-disable-line react-hooks/exhaustive-deps
  return msg;
}

