// Шаг 6 «Счётчик пользы связей» (20.12.2026, макет /mnt/project-files/team-links/mockup.png, «Утверждаю» Ильгиза).
// A task one assistant gave another by itself (a «связь», api/_link_task.js) counts as useful only when a real thing came
// out of it: a draft in Катиба's «Посты» (x.made), a post of Сафир that went out in every network, a page in sitemap,
// a pull request on the site. A text answer does not count. The same logic is in src/linkUse.ts.
// 5 resolved tasks of one link in a row with nothing out → the link pauses by itself (hakim_settings.s.links_idle) and
// Хадиджа asks: switch it off or give it another week. Links to Хаким (letters, complaints, payments) only count: they
// are the watch on breakages and never pause by themselves.
const DAY = 86400000;
export const LINK_KEEP = new Set(['amin_hakim', 'fb_hakim', 'khazin_hakim']);
export const IDLE_N = 5;

/** The link of a task (khabar_katiba…) or ''. */
export const linkOf = (x) => String(x?.link || '').split(':')[0];

/** 'open' (not finished) | 'wait' (a post in the plan, not out yet) | 'out' (a real thing came out) | 'none'. */
export function linkOut(x, now = Date.now()) {
  if (!x || x.st === 'ok' || x.st === 'took' || x.st === 'new') return 'open';
  if (x.made) return 'out';
  if (x.pr?.st === 'live') return 'out';
  if (x.proof?.st === 'ok' && x.proof.note !== 'ответ есть') return 'out';
  if (x.st === 'done' && x.item && (!x.proof || x.proof.st === 'wait')) return now - Date.parse(x.done || x.at || 0) < 3 * DAY ? 'wait' : 'none';
  return 'none';
}

/** Per link over `days`: { k: { n, out, wait, open } }. */
export function linkUse(list, days = 14, now = Date.now()) {
  const out = {};
  for (const x of list || []) {
    const k = linkOf(x);
    if (!k || now - Date.parse(x.sent || x.at || 0) > days * DAY) continue;
    const u = (out[k] ||= { n: 0, out: 0, wait: 0, open: 0 });
    u.n++;
    const o = linkOut(x, now);
    if (o === 'out') u.out++; else if (o === 'wait') u.wait++; else if (o === 'open') u.open++;
  }
  return out;
}

/** Is the link paused because it ran idle? idle = hakim_settings.s.links_idle. */
export const linkIdle = (idle, k) => !!idle?.[k] && !idle[k].keep;

/**
 * Links that just ran idle: the last IDLE_N resolved tasks (newest first, after a «дать ещё неделю») all 'none'.
 * → [k]. Never the watch links (LINK_KEEP), never one already paused, never one in its extra week.
 */
export function linksToPause(list, idle = {}, now = Date.now()) {
  const by = {};
  for (const x of list || []) { const k = linkOf(x); if (k) (by[k] ||= []).push(x); }
  const res = [];
  for (const [k, xs] of Object.entries(by)) {
    if (LINK_KEEP.has(k)) continue;
    const e = idle[k];
    if (e && !e.keep) continue;
    if (e?.keep && Date.parse(e.keep) > now) continue;
    const from = e?.keep ? Date.parse(e.keep) - 7 * DAY : 0;
    const done = xs.filter((x) => Date.parse(x.sent || x.at || 0) > from).map((x) => ({ x, o: linkOut(x, now) })).filter((z) => z.o !== 'open' && z.o !== 'wait')
      .sort((a, b) => String(b.x.sent || b.x.at).localeCompare(String(a.x.sent || a.x.at)));
    if (done.length >= IDLE_N && done.slice(0, IDLE_N).every((z) => z.o === 'none')) res.push(k);
  }
  return res;
}
