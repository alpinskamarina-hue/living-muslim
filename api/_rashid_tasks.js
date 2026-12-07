// Tasks of Рашид reach the one they are for (07.12.2026, mockup /mnt/project-files/rashid/tasks approved by Ильгиз).
// The list lives in rashid_kv 'tasks' (supabase/rashid.sql, no new SQL): new = his draft → the owner's «Отправить» → ok
// («Ждёт») → took («Взял») → done. Not a Vercel function (the «_»); small on purpose, api/hit.js and api/_hakim.js use it.
//   hakim — in Хаким's room; the morning digest for Claude carries them (api/_hakim.js claudeDigest) and marks «Взял».
//   blog  — GET /api/hit?rashid=blog → the workflow blog-review puts them into blog/_review.json «tasks» for «SEO Geo».
//   khabar, bashir — «Принять» in their rooms or in «Решить» turns them into a rule (src/rashidAccept.ts).
//   owner — «Решить»: Сделал / Позже / Не нужно.
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Sent tasks for one of the team; take = mark «Ждёт» ones as «Взял» with a note where they went. */
export async function rashidTasksFor(secret, to, { take = '', doneDays = 0 } = {}) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 });
  if (!view?.cfg?.hired) return [];
  const list = view?.tasks?.list || [];
  const now = Date.now();
  const mine = list.filter((x) => x.to === to && (x.st === 'ok' || x.st === 'took' || (doneDays && x.st === 'done' && now - Date.parse(x.done || x.at) < doneDays * 86400000)));
  if (take && mine.some((x) => x.st === 'ok')) {
    const iso = new Date().toISOString();
    const next = list.map((x) => (x.to === to && x.st === 'ok' ? { ...x, st: 'took', took: iso, by: take } : x));
    await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: 'tasks', v: { list: next } }], p_st: {} }).catch(() => null);
  }
  return mine;
}

/** GET /api/hit?rashid=blog: tasks for the authors of «SEO Geo» (public like blog/_review.json, no names of people). */
export async function rashidBlogTasks(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const list = await rashidTasksFor(process.env.PUSH_SECRET, 'blog', { take: 'авторы «SEO Geo» получили в blog/_review.json', doneDays: 14 });
    const tasks = list.map((x) => ({ id: x.id, from: 'Рашид (SEO и GEO)', task: x.t, why: x.why || '', status: x.st === 'done' ? 'done' : 'todo', sent: x.sent || x.at, result: x.res || '' }));
    return res.status(200).json({ tasks });
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e).slice(0, 120) });
  }
}
