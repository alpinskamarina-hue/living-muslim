// «Польза за неделю» (08.12.2026, разбор команды, макет /mnt/project-files/team-boost/mockup.png экраны 7–8 утверждён):
// on Monday morning Хадиджа counts what each assistant did last week, what of it reached people and what it cost, and
// gives each a mark: «польза», «мало толку», «простаивает». Only numbers from the base (lm_team_week). Saved in
// rashid_kv 'use:<monday>' (8 weeks are shown), one line goes into her Monday morning digest.

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const nf = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU');
const usd = (n) => `$${(Number(n) || 0) < 1 ? (Number(n) || 0).toFixed(2) : (Number(n) || 0).toFixed(1)}`;
const NAME = { khabar: 'Хабар', hakim: 'Хаким', rashid: 'Рашид', katiba: 'Катиба', amin: 'Амин', bashir: 'Башир', muhtasib: 'Мухтасиб', khazin: 'Хазин', khadija: 'Хадиджа' };

/** The cost of one assistant: every src that starts with its id (khabar, khabar-deepen, rashid-geo…). */
const costOf = (cost, id) => Object.entries(cost || {}).filter(([k]) => k === id || k.startsWith(`${id}-`) || k.startsWith(`${id}_`) || k.startsWith(`${id}:`)).reduce((s, [, v]) => s + Number(v || 0), 0);

/** Marks from the numbers. A row: { id, mark: use|low|idle, line, usd, n: {…numbers for the 4-week view} }. */
export function marks(w) {
  const c = (id) => costOf(w.cost, id);
  const k = w.khabar || {}, t = w.katiba || {}, b = w.bashir || {}, a = w.amin || {}, m = w.muhtasib || {}, h = w.hakim || {}, z = w.khazin || {}, kh = w.khadija || {};
  const tasks = w.tasks || [];
  const from = Date.parse(`${w.from}T00:00:00Z`), to = Date.parse(`${w.to}T23:59:59Z`);
  const inWeek = (s) => { const x = Date.parse(s || 0); return x >= from && x <= to; };
  const rsSent = tasks.filter((x) => String(x.from || '').startsWith('week:') || x.from === 'rashid:auto' || x.from === 'geo').filter((x) => inWeek(x.at));
  const rsDone = rsSent.filter((x) => x.st === 'done');
  const rows = [
    { id: 'khabar', mark: k.published >= 3 && k.views >= 100 ? 'use' : k.published > 0 ? 'low' : 'idle',
      line: `${k.published || 0} новостей вышло${k.auto ? ` (${k.auto} сами)` : ''} · ${nf(k.views)} просмотров · ${nf(k.dua)} дуа`, n: { out: k.published || 0, views: k.views || 0, opens: k.opens || 0 } },
    { id: 'hakim', mark: (h.red || 0) + (h.yellow || 0) > 0 ? 'use' : 'use',
      line: (h.red || 0) + (h.yellow || 0) ? `поймал ${h.red || 0} поломок и ${h.yellow || 0} предупреждений · закрыто ${h.closed || 0}` : 'поломок не было, проверял каждые 15 минут', n: { out: (h.red || 0) + (h.yellow || 0), closed: h.closed || 0 } },
    { id: 'rashid', mark: rsDone.length ? 'use' : rsSent.length ? 'low' : 'idle',
      line: `${rsSent.length} задач команде, ${rsDone.length} сделаны`, n: { out: rsSent.length, done: rsDone.length } },
    { id: 'katiba', mark: t.published >= 5 && t.opens >= 20 ? 'use' : t.published > 0 ? 'low' : 'idle',
      line: `${t.published || 0} постов · ${nf(t.views)} просмотров · ${nf(t.opens)} открытий`, n: { out: t.published || 0, views: t.views || 0, opens: t.opens || 0 } },
    { id: 'amin', mark: a.people > 0 ? 'use' : a.letters > 0 ? 'low' : 'idle',
      line: `${a.letters || 0} писем, от людей ${a.people || 0}, отправлено ${a.sent || 0}`, n: { out: a.letters || 0, people: a.people || 0 } },
    { id: 'bashir', mark: b.done >= 3 ? 'use' : b.done > 0 || b.found > 0 ? 'low' : 'idle',
      line: `${b.found || 0} находок, ты ответил ${b.done || 0}${b.clicks ? ` · пришло ${b.clicks}` : ''}`, n: { out: b.found || 0, done: b.done || 0, clicks: b.clicks || 0 } },
    { id: 'muhtasib', mark: m.cases >= 3 ? 'use' : m.cases > 0 ? 'low' : 'idle',
      line: m.cases ? `${m.cases} случаев · сам ${m.self || 0} · ты решил ${m.decided || 0}` : 'случаев не было', n: { out: m.cases || 0 } },
    { id: 'khazin', mark: z.paid > 0 ? 'use' : z.payments > 0 ? 'low' : 'idle',
      line: z.payments ? `${z.payments} оплат, прошло ${z.paid} · €${nf(z.eur)}` : 'оплат не было', n: { out: z.paid || 0, eur: z.eur || 0 } },
    { id: 'khadija', mark: kh.items > 0 ? 'use' : 'idle',
      line: `собрала ${kh.items || 0} сообщений команды, ты открыл ${kh.seen || 0}`, n: { out: kh.items || 0, seen: kh.seen || 0 } },
  ];
  for (const r of rows) r.usd = +c(r.id).toFixed(2);
  return rows;
}

const MARK = { use: 'польза', low: 'мало толку', idle: 'простаивает' };

/** Count last week (Mon–Sun before monday) and save it. Returns the saved value. */
export async function teamUse(secret, monday) {
  const from = addDays(monday, -7), to = addDays(monday, -1);
  const w = await rpc('lm_team_week', { p_secret: secret, p_from: from, p_to: to });
  if (!w) return null;
  const rows = marks(w);
  const total = +Object.values(w.cost || {}).reduce((s, v) => s + Number(v || 0), 0).toFixed(2);
  const best = rows.filter((r) => r.mark === 'use' && r.id !== 'khadija' && r.id !== 'hakim').sort((x, y) => (y.n.views || y.n.out || 0) - (x.n.views || x.n.out || 0)).slice(0, 2).map((r) => NAME[r.id]);
  const idle = rows.filter((r) => r.mark === 'idle').map((r) => NAME[r.id]);
  const bash = rows.find((r) => r.id === 'bashir');
  const tip = bash && bash.n.out > 0 && bash.n.done === 0 ? `Башир: ${bash.n.out} находок и 0 ответов. Предлагаю ответить на 3 лучших или поставить его на паузу.` : '';
  const head = `Неделя ${from.slice(8)}.${from.slice(5, 7)}–${to.slice(8)}.${to.slice(5, 7)}. Команда стоила ${usd(total)}.${best.length ? ` Больше всего пользы от ${best.join(' и ')}.` : ''}${idle.length ? ` Простаивают: ${idle.join(', ')}.` : ''}${tip ? ` ${tip}` : ''}`;
  const v = { from, to, total, head, rows: rows.map((r) => ({ ...r, mark_t: MARK[r.mark] })), at: new Date().toISOString() };
  await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: `use:${monday}`, v }], p_st: {} });
  return v;
}
