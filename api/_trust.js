// «Доверие» (08.12.2026, разбор команды, макет /mnt/project-files/team-boost/mockup.png утверждён): what Хабар may
// publish by himself. The owner picks the level in the room («Правила» → «Доверие»): ask (every news waits for him),
// rashid (08.12: out 10 minutes after Рашид approved it, api/_khabar_rv.js), hour (out by itself an hour after it came,
// unless he stopped it), now (at once). Some news always wait for him (the exceptions). The same rules are in src/trust.ts (what «Решить» shows as «Выйдет само»).
const amsDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

export const WAR_RE = /войн|воен|обстрел|удар[аы]? по|погиб|убит|жертв|теракт|взрыв|бомб|ракет|оккупац|геноцид|политик|выбор[ыа]|президент|парламент|санкц|\bwar\b|military|airstrike|strike[sd]? on|killed|dead\b|death toll|terror|bomb|missile|occupation|genocide|election|president|parliament|sanction/i;
export const ASK_DEFAULT = { help: true, war: true, one: true, seo: true, digest: true };

const title = (b) => { const s = String(b || ''); const i = s.indexOf('\n'); return (i < 0 ? s : s.slice(0, i)).trim(); };
/** Рашид's check of a draft (the same as src/components/AdminKhabar.tsx seoChecks): the list of what is wrong. */
export function seoBad(x) {
  const n = [...title(x.body)].length;
  const bad = [];
  if (n < 25 || n > 90) bad.push('заголовок');
  if (!((x.mean && x.mean.length >= 40) || x.u?.fact)) bad.push('что значит');
  if (!(x.srcs || []).some((s) => /^https?:\/\//.test(s.u || ''))) bad.push('источник');
  if (!x.link?.u) bad.push('ссылка');
  if (!(x.en && x.en.length > 40)) bad.push('EN');
  return bad;
}

/** The owner sent this news to Рашид himself (09.12: «Исправь замечания Рашида» or «Отправить Рашиду»): Рашид decides,
 *  and once he approves it goes out by itself, at any level but «Всегда спрашивать». */
export const sentRv = (x) => x.kind === 'news' && Boolean(x.meta?.rv?.sent);

/** What always waits for the owner, at any level (help and money, war and politics, the digest). '' = nothing. */
export function whyOwner(x, trust) {
  if (sentRv(x)) return '';
  const ask = { ...ASK_DEFAULT, ...(trust?.ask || {}) };
  if (x.kind === 'digest') return ask.digest ? 'сводку всегда спрашиваю' : '';
  if (ask.help && (x.tag === 'help' || /sadaqa|donat|сбор/i.test(`${x.link?.u || ''} ${title(x.body)}`))) return 'про помощь и деньги спрашиваю тебя';
  if (ask.war && WAR_RE.test(`${x.body} ${x.mean || ''}`)) return 'войны и политику спрашиваю тебя';
  return '';
}

/** «После Рашида»: Рашид did not let it through (returned it 2 times, or could not check it). */
export function rvOwner(x) {
  const rv = x.meta?.rv;
  if (rv?.st !== 'owner') return '';
  return rv.err ? 'Рашид не смог проверить' : `Рашид вернул ${rv.n || 2} раза: ${(rv.notes || []).join('; ')}`;
}

/** Why a draft must wait for the owner ('' = it may go out by itself, or it is with Рашид). */
export function whyAsk(x, trust) {
  const o = whyOwner(x, trust);
  if (o) return o;
  if (sentRv(x)) return rvOwner(x);
  if (trust?.lvl === 'rashid') return x.kind === 'digest' ? '' : rvOwner(x);
  const ask = { ...ASK_DEFAULT, ...(trust?.ask || {}) };
  if (x.kind === 'digest') return '';
  if (ask.one && (x.srcs || []).length < 2 && !x.official) return 'один источник';
  if (ask.seo && seoBad(x).length) return `проверка Рашида: ${seoBad(x).join(', ')}`;
  return '';
}

/** When a draft goes out by itself (ms), or 0 if it waits (for the owner, or for Рашид). */
export function goesAt(x, trust, day) {
  const lvl = trust?.lvl || 'ask';
  if (lvl === 'ask' || trust?.stop === day || (trust?.stop_ids || []).includes(x.id) || whyAsk(x, trust)) return 0;
  const made = Date.parse(x.created) || Date.now();
  if ((lvl === 'rashid' || sentRv(x)) && x.kind !== 'digest') {
    const rv = x.meta?.rv;
    return rv?.st === 'ok' ? (Date.parse(rv.at) || made) + 10 * 60000 : 0;
  }
  const at = lvl === 'now' ? made : made + 3600000;
  if (x.kind === 'digest' && x.at) return Math.max(at, Date.parse(x.at) - 5 * 60000);
  return at;
}

/** Every 5 minutes from khabarCron: publish what may go out by itself. */
export async function trustCron(secret) {
  const d = await rpc('lm_khabar_trust_data', { p_secret: secret }).catch(() => null);
  if (!d) return 'trust: no sql';
  const cfg = d.cfg || {};
  const tr = cfg.trust || {};
  if (!cfg.hired || cfg.off || (tr.lvl || 'ask') === 'ask') return 'trust: ask';
  const day = amsDay();
  const now = Date.now();
  const ids = (d.drafts || []).filter((x) => { const t = goesAt(x, tr, day); return t && t <= now; }).map((x) => x.id).slice(0, 4);
  if (!ids.length) return 'trust: none';
  const n = await rpc('lm_khabar_auto', { p_secret: secret, p_ids: ids });
  return `trust: out ${n}`;
}
