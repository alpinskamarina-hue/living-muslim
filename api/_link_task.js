// «Связи» (08.12.2026): an assistant gives another a task by itself on one of the occasions (api/_links.js answers them).
// Light on purpose (no model, no answering code), so any assistant's module can import it.
import { teamTaskAdd } from './_rashid_tasks.js';
import { svcRpc, svcUse } from './_svc_owner.js';
import { linkIdle } from './_link_use.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** The occasions. off: off by default. The same list is in src/teamLinks.ts. */
export const LINKS = {
  amin_hakim: { from: 'amin', to: 'hakim' },
  fb_hakim: { from: 'fb', to: 'hakim' },
  khazin_hakim: { from: 'khazin', to: 'hakim' },
  khabar_katiba: { from: 'khabar', to: 'katiba' },
  muhtasib_katiba: { from: 'muhtasib', to: 'katiba', off: true },
  rashid_khabar: { from: 'rashid', to: 'khabar' },
  bashir_rashid: { from: 'bashir', to: 'rashid' },
  khabar_safir: { from: 'khabar', to: 'safir' },
  kutubi_katiba: { from: 'kutubi', to: 'katiba' },
};
export const PER_DAY = 3;

let cfgCache = null;
export async function links(secret) {
  if (cfgCache && Date.now() - cfgCache.at < 60000) return cfgCache.v;
  svcUse(secret);
  const s = await svcRpc('lm_admin_hakim_set', { p_settings: {} }).catch(() => null);
  cfgCache = { at: Date.now(), v: s?.links || {}, idle: s?.links_idle || {} };
  return cfgCache.v;
}
/** «Вхолостую» (шаг 6, api/_link_use.js): links paused by themselves, hakim_settings.s.links_idle. */
export async function linksIdle(secret) {
  await links(secret).catch(() => ({}));
  return cfgCache?.idle || {};
}
export const linksReset = () => { cfgCache = null; };
export const linkOn = (cfg, k) => (k in (cfg || {}) ? cfg[k] !== false : !LINKS[k]?.off);

/**
 * May the occasion k give a task now? The switch in «Связи», at most PER_DAY a day from one assistant, and the same
 * occasion (key) not twice in 7 days. Returns { to, from, link } or null.
 */
export async function linkCheck(secret, k, { t = '', key = '' }) {
  const L = LINKS[k];
  if (!L || !secret) return null;
  const cfg = await links(secret).catch(() => ({}));
  if (!linkOn(cfg, k)) return null;
  if (linkIdle(cfgCache?.idle, k)) return null;
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
  const list = view?.tasks?.list || [];
  const from = `${L.from}:auto`;
  const today = new Date().toISOString().slice(0, 10);
  if (list.filter((y) => y.from === from && String(y.sent || y.at || '').slice(0, 10) === today).length >= PER_DAY) return null;
  const link = `${k}:${key || t.slice(0, 60)}`;
  if (list.some((y) => y.link === link && Date.now() - Date.parse(y.at || 0) < 7 * 86400000)) return null;
  return { to: L.to, from, link };
}

/**
 * An assistant gives a task by itself on one of the occasions. key: the same occasion is not given twice in 7 days.
 * extra: more fields of the task (e.g. a task already done by the assistant: st 'done', res, item). Returns true when added.
 */
export async function linkTask(secret, k, { t, why = '', key = '', extra = null }) {
  const c = await linkCheck(secret, k, { t, key });
  if (!c) return false;
  return teamTaskAdd(secret, { to: c.to, from: c.from, t, why, link: c.link, extra });
}
