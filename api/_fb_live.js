// «Обращения» close by themselves when the fix is on the site (27.12.2026, просьба Ильгиза): the message becomes
// «Починили ✓» and the person's assistant tells them once (lm_fb_news), without the owner pressing anything.
//
// How the cron knows what a pull request fixes, any of:
//   <!-- lm-fb 12, 15 -->            a hidden line in the description
//   … (обращение №12)                in the title
//   Обращение №12: …                 at the start of a line of the description
// Another mention in the text («как в обращении №8») closes nothing. Only merged pull requests whose commit the running
// site contains count. The database remembers the pull request (ship_pr), so «Вернуть» is not undone by the same fix.
// Not a Vercel function (the «_»). SQL: supabase/feedback-live.sql.
import { ghJson, isLive, rpc } from './_task_pr.js';

const NUMS = '№\\s*\\d+(?:\\s*(?:,|и)\\s*№?\\s*\\d+)*';
const TITLE = new RegExp(`обращени[а-яё]*\\s*(${NUMS})`, 'giu');
const LINE = new RegExp(`^[ \\t*_#>-]*обращени[ея]\\s*(${NUMS})`, 'gimu');
const HIDDEN = /<!--\s*lm-fb\s+([\d\s,№]+?)\s*-->/g;

/** The numbers of the messages a pull request fixes. */
export function prFeedback(title, body) {
  const out = new Set();
  const take = (s, re) => { for (const m of String(s || '').matchAll(re)) for (const n of m[1].match(/\d+/g) || []) if (Number(n) > 0 && n.length < 10) out.add(Number(n)); };
  take(title, TITLE);
  take(body, HIDDEN);
  take(body, LINE);
  return [...out];
}

/** Every 5 minutes. Returns a short line for the cron log. */
export async function fbLiveCron(secret, mm) {
  if (mm % 5 !== 3) return 'skip';
  const prs = await ghJson('pulls?state=closed&base=main&sort=updated&direction=desc&per_page=30');
  if (!prs) return 'github no answer';
  const sha = new Map(); // pull request → its commit on main
  const items = [];
  for (const p of prs) {
    if (!p.merged_at) continue;
    for (const id of prFeedback(p.title, p.body)) { items.push({ id, pr: p.number }); sha.set(p.number, p.merge_commit_sha); }
  }
  if (!items.length) return 'nothing';
  const wait = (await rpc('lm_fb_live', { p_secret: secret, p_items: items, p_go: false })) || [];
  if (!wait.length) return 'no change';
  const live = new Set();
  for (const n of new Set(wait.map((x) => x.pr))) if (await isLive(sha.get(n)).catch(() => false)) live.add(n);
  const go = wait.filter((x) => live.has(x.pr));
  if (!go.length) return `waiting ${wait.length}`;
  const done = (await rpc('lm_fb_live', { p_secret: secret, p_items: go, p_go: true })) || [];
  return `closed ${done.map((x) => `№${x.id}`).join(' ') || 0}`;
}
