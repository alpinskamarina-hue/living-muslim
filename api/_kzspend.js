// «Хазин ведёт все финансы» (08.12.2026): a paid call outside Claude (Treg of Рашид and Башир) goes to kz_spend
// (supabase/khazin-all.sql), so Хазин sees who spent what and how much Treg has left. Never throws.
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export async function kzSpend(k, who, usd) {
  const secret = process.env.PUSH_SECRET;
  if (!secret || !(usd > 0)) return;
  await fetch(`${SB}/rest/v1/rpc/lm_kz_spend_add`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_secret: secret, p_k: k, p_who: who, p_usd: Number(Number(usd).toFixed(6)) }), signal: AbortSignal.timeout(3000),
  }).catch(() => null);
}
