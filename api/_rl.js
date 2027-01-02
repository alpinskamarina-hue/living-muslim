// Limits against robots (security audit 09.12.2026): «how many times per day / hour» for our own Vercel functions,
// counted in Supabase (supabase/rate-guard.sql → lm_rate_srv, called only with the server secret).
// A broken read or the SQL not run yet lets the call go: a limit must never stop the app by itself.
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

// Per signed-in person per day, unless said otherwise. Generous: a normal person never meets them.
export const LIMITS = {
  ai_tool: 150,   // tool rounds of the assistant (the phone reporting what it did) — not counted as questions
  khutba: 600,    // live khutba: one call per piece of the sermon
  link_card: 400, // previews of links in chats (each is kept on the phone for two weeks)
  translate: 600, // «Перевести» in chats
  remember: 60,   // the assistant's memory note
  food_text: 150, // food guessed from text
  food_plan: 6,   // «Питание»: week plans made by AI
  food_ai: 40,    // «Питание»: swaps, recipes, «из того, что есть», the Friday review
  coach_plan: 6,  // «Тренировки»: week plans made by AI
  jobs_ai: 30,    // «Работа»: checks, letters, CV, rehearsal
  jobs_mail: 60,  // «Работа»: the employer's address for a ready letter
  jobs_site: 40,  // «Работа», «Компании рядом»: reading the site of a company the person opened (api/_jobsSite.js)
  jobs_out: 20,   // «Работа», the helper: answers to employers who wrote first (api/_jobsAgent.js)
  jobs_out_all: 60, // and of everybody together: the free plan of Resend is 100 letters a day, in and out
  coach_ai: 40,   // «Тренировки»: the Friday review
  guest: 40,      // assistant on the landing, per IP (the page itself allows only a few questions)
};

/** The visitor's IP as Vercel sees it. */
export function ipOf(req) {
  return String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
}

/** true = may go, false = limit used up. */
export async function take(kind, who, limit = LIMITS[kind], day = true) {
  const secret = process.env.PUSH_SECRET;
  if (!secret || !who || !limit) return true;
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_rate_srv`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_secret: secret, p_kind: kind, p_who: String(who), p_limit: limit, p_day: day }),
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return true;
    return (await r.json()) !== false;
  } catch {
    return true;
  }
}
