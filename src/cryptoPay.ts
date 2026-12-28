// Оплата криптой через NOWPayments (06.12.2026, макет утверждён: /mnt/project-files/crypto-pay/mockup.png).
// No automatic charges: a person pays a period ahead; the server gives Pro as a row in pro_grants (supabase/crypto-pay.sql),
// which the app already reads through myFounder() → founderPro() (src/founders.ts). The server is api/_crypto.js.
import { cloudMe, meRpc } from './cloud';
import { myFounder, founderPro, cachedFounder } from './founders';
import { _t } from './i18n';

export type PayPlan = 'month' | 'year' | 'family';
/** What is bought with crypto: Pro, a founder's level or a one-time sadaqa (both next to the card, supabase/crypto-more.sql). */
/** monthly: «Каждый месяц криптой» (supabase/crypto-monthly.sql): the first payment makes the monthly row; sub: the next
 *  month of an existing one; coin: the coin chosen last time (shown first). */
interface Monthly { monthly?: boolean; sub?: string; coin?: string }
export type CryptoOrder =
  | ({ kind: 'pro'; plan: PayPlan } & Monthly)
  | { kind: 'founder'; tier: string; name: string; email: string; country: string; wall: string; eur: number; title: string }
  | ({ kind: 'sadaqa'; skind: 'gift' | 'support'; eur: number; sign: 'secret' | 'nick'; wall: string; title: string } & Monthly)
  /** A premium service of «Сервисы» (supabase/store-pay.sql): svc = a META id, 'all' or 'family'; plan m|y|q (q = 3 months).
  *  done: the heading after the payment, when «{title} открыт» does not fit; cardSoon: the row «Картой · скоро» under the coins. */
  | { kind: 'svc'; svc: string; plan: 'm' | 'y' | 'q' | '5'; eur: number; title: string; done?: string; cardSoon?: boolean };
export interface Coin { code: string; name: string; note: string; tk: string; net: string; amount: number | null }
export interface Coins { demo: boolean; plan: PayPlan; eur: number; top: Coin[]; other: string[] }
export interface Payment {
  id: string; no?: string; demo?: boolean; kind?: CryptoOrder['kind']; plan: string; eur: number; pay_currency: string; pay_amount: number; pay_address: string;
  extra?: string | null; expires?: string | null; status: string; actually_paid?: number | null; until?: string | null; created?: string;
  monthly?: boolean; sub?: string | null;
  /** kind svc: until when the service is open now. */
  svc?: string; svc_until?: string | null;
}

export const PLAN_NAME: Record<PayPlan, string> = { month: _t("Pro на месяц"), year: _t("Pro на год"), family: _t("Family на год") };
export const PLAN_EUR: Record<PayPlan, number> = { month: 3.99, year: 29.99, family: 44.99 };

export const NOTE: Record<string, string> = {
  fee1: _t("Комиссия сети ≈ $1 · рекомендуем"),
  feehi: _t("Комиссия сети выше, $3–10"),
  slow: _t("Подтверждение до 30 минут"),
};

export const orderEur = (o: CryptoOrder) => (o.kind === 'pro' ? PLAN_EUR[o.plan] : o.eur);
export const orderTitle = (o: CryptoOrder) => (o.kind === 'pro' ? PLAN_NAME[o.plan] : o.title);

export async function payCoins(o: CryptoOrder): Promise<Coins | null> {
  try {
    const r = await fetch(`/api/invest?op=crypto-coins&${o.kind === 'pro' ? `plan=${o.plan}` : `eur=${o.eur}`}`);
    return r.ok ? ((await r.json()) as Coins) : null;
  } catch { return null; }
}

export async function payStart(o: CryptoOrder, coin: string, lang: string, email = ''): Promise<Payment | { error: string }> {
  const me = cloudMe();
  if (!me) return { error: 'auth' };
  const { kind } = o;
  const what = o.kind === 'pro' ? { plan: o.plan, email } : o.kind === 'svc' ? { svc: o.svc, plan: o.plan, email } : o.kind === 'founder' ? { tier: o.tier, name: o.name, email: o.email, country: o.country, wall: o.wall } : { skind: o.skind, eur: o.eur, sign: o.sign, wall: o.wall, email };
  const m = o.kind === 'founder' || o.kind === 'svc' ? {} : { monthly: Boolean(o.monthly || o.sub), sub: o.sub };
  try {
    const r = await fetch('/api/invest?op=crypto-new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, ...what, ...m, coin, lang, uid: me.uid, token: me.token }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) return j as Payment;
    return { error: j.error || 'net' };
  } catch { return { error: 'net' }; }
}

/** Asks the server to check with NOWPayments (it saves the status, and on «finished» gives Pro). */
export async function payCheck(id: string): Promise<Payment | null> {
  const me = cloudMe();
  if (!me) return null;
  try {
    const r = await fetch('/api/invest?op=crypto-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, uid: me.uid, token: me.token }) });
    if (r.ok) return (await r.json()) as Payment;
  } catch { /* falls back to the database below */ }
  return meRpc<Payment | null>('lm_crypto_get', { p_id: id }).catch(() => null);
}

/** After a payment: refresh what the server gave me, so planInfo() sees the new end date at once. */
export const payRefresh = () => myFounder();

/** Demo mode on test links: the three steps pass by themselves in ~40 seconds; nothing is charged, no Pro given. */
export function demoStatus(p: Payment): Payment {
  const t = Number(p.id.slice(5)) || Date.now();
  const s = (Date.now() - t) / 1000;
  return { ...p, status: s < 15 ? 'waiting' : s < 35 ? 'confirming' : 'finished', actually_paid: s < 15 ? null : p.pay_amount, until: s < 35 ? null : new Date(Date.now() + (p.plan === 'month' || /:m$/.test(p.plan) ? 30 : /:q$/.test(p.plan) ? 91 : 365) * 86400000).toISOString() };
}

export type Step = 'wait' | 'net' | 'done' | 'part' | 'gone';
export function stepOf(status: string): Step {
  if (status === 'finished') return 'done';
  if (status === 'partially_paid') return 'part';
  if (status === 'expired' || status === 'failed' || status === 'refunded') return 'gone';
  if (status === 'confirming' || status === 'confirmed' || status === 'sending') return 'net';
  return 'wait';
}

/** A link that opens Trust Wallet with the address and amount filled in (only the coins it understands this way). */
const TW: Record<string, [number, string?]> = {
  usdttrc20: [195, 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'], trx: [195],
  usdterc20: [60, '0xdAC17F958D2ee523a2206206994597C13D831ec7'], eth: [60],
  usdtbsc: [20000714, '0x55d398326f99059fF775485246999027B3197955'], bnbbsc: [20000714],
  btc: [0], ltc: [2], sol: [501], ton: [607],
};
export function walletLink(p: Payment): string | null {
  const w = TW[p.pay_currency];
  if (!w || p.demo) return null;
  const q = new URLSearchParams({ coin: String(w[0]), address: p.pay_address, amount: String(p.pay_amount) });
  if (w[1]) q.set('token_id', w[1]);
  return `https://link.trustwallet.com/send?${q}`;
}

export const coinLabel = (code: string) => {
  const m = /^(usdt|usdc)(trc20|erc20|bsc|sol|matic|ton|arb|op)?$/.exec(code);
  if (m) return `${m[1].toUpperCase()}${m[2] ? ` · ${({ trc20: 'Tron', erc20: 'Ethereum', bsc: 'BNB Chain', sol: 'Solana', matic: 'Polygon', ton: 'TON', arb: 'Arbitrum', op: 'Optimism' } as Record<string, string>)[m[2]]}` : ''}`;
  return code.toUpperCase();
};
export const netOf = (code: string) => {
  if (code.endsWith('trc20') || code === 'trx') return 'Tron (TRC20)';
  if (code.endsWith('erc20') || code === 'eth') return 'Ethereum (ERC20)';
  if (code.endsWith('bsc')) return 'BNB Smart Chain (BEP20)';
  if (code === 'btc') return 'Bitcoin';
  return '';
};

// «Помощник за 3 дня до конца»: Pro I paid for (or got) ends within 3 days; once a day, nothing renews by itself.
const RENEW = 'lm.renew.d';
export function renewDue(now = Date.now()): { until: Date } | null {
  const fp = founderPro(now);
  if (!fp.on || fp.forever || !fp.until) return null;
  if (cachedFounder()?.tier) return null; // founders get their own letters
  const left = fp.until.getTime() - now;
  if (left <= 0 || left > 3 * 86400000) return null;
  const day = new Date(now).toISOString().slice(0, 10);
  try { if (localStorage.getItem(RENEW) === day) return null; } catch { /* */ }
  return { until: fp.until };
}
export function renewShown(now = Date.now()) { try { localStorage.setItem(RENEW, new Date(now).toISOString().slice(0, 10)); } catch { /* */ } }

// ===== «Каждый месяц криптой» (06.12.2026, supabase/crypto-monthly.sql) =====
export interface CryptoSub {
  id: string; kind: 'pro' | 'sadaqa'; plan: 'month' | 'gift' | 'support'; eur: number; sign: 'secret' | 'nick'; wall: string; coin: string;
  status: 'new' | 'active' | 'stopped'; created: string; next_due: string | null; last_paid: string | null; months: number; reminded: number; stopped: string | null;
}
export const SUB_NAME: Record<CryptoSub['plan'], string> = { month: _t("Pro · месяц"), gift: _t("Подари Pro"), support: _t("Поддержка проекта") };
export const mySubs = () => meRpc<CryptoSub[] | null>('lm_crypto_subs').catch(() => null);
export const subGet = (id: string) => meRpc<CryptoSub | null>('lm_crypto_sub_get', { p_id: id }).catch(() => null);
export const subStop = (id: string) => meRpc<boolean>('lm_crypto_sub_stop', { p_id: id }).catch(() => false);
/** The order that pays the next month of a monthly one (the server takes the amount from its row). */
export function subOrder(s: CryptoSub): CryptoOrder {
  if (s.kind === 'pro') return { kind: 'pro', plan: 'month', sub: s.id, coin: s.coin };
  return { kind: 'sadaqa', skind: s.plan === 'gift' ? 'gift' : 'support', eur: Number(s.eur), sign: s.sign, wall: s.wall, title: SUB_NAME[s.plan], sub: s.id, coin: s.coin };
}
// A link from the monthly letter or push (/app/?go=cpay&s=<id>): kept until the app shows the payment.
const CPAY = 'lm.cpay';
export function takeCpay(): string | null { try { const v = sessionStorage.getItem(CPAY); sessionStorage.removeItem(CPAY); return v; } catch { return null; } }
export function keepCpay(id: string) { try { sessionStorage.setItem(CPAY, id); } catch { /* */ } }
