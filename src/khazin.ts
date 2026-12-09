// «Хазин», казначей (06.12.2026): data of «Штаб» → Хазин (supabase/khazin.sql) and his server actions
// (api/ask.js op 'khazin' → api/_khazin.js). He never moves money: a refund is the owner's own click in NOWPayments.
import { accessToken } from './auth';
import type { KzAlert, KzFin, KzLim } from './kzcalc';
export type { KzAlert, KzFin, KzLim };

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type KzAct = 'pro' | 'askpay' | 'refund' | 'ok';
export interface KzPay {
  id: string; no: string; plan: string; eur: number; status: string;
  pay_currency: string | null; pay_amount: number | null; actually_paid: number | null; outcome_amount: number | null; outcome_currency: string | null;
  created: string; updated: string; paid: string | null; until: string | null; email: string; lang: string; np_id: string | null; country: string;
  kz_act: KzAct | null; kz_at: string | null; kz_checked: string | null; reminded: string | null; nick: string | null; name: string | null;
}
export interface KzRenew { id: string; plan: string; until: string; email: string; reminded: string | null; nick: string | null; name: string | null }
export interface KzLog { id: number; at: string; kind: string; text: string; pay: string | null }
export interface KzRules { grace?: 'ask' | 'self'; remind?: 'self' | 'ask' | 'tell'; digest?: 'day' | 'mon' | 'pay'; push?: boolean }
export interface KhazinState {
  hired: boolean; rules: KzRules; st: { last?: string; error?: string | null; seen?: number; digest_day?: string };
  pays: KzPay[]; renew: KzRenew[]; log: KzLog[];
  /** Limits and warnings about the spending (khazin-all.sql), for «Решить». */
  alerts?: KzAlert[];
}
export const KZ_RULES: Required<KzRules> = { grace: 'ask', remind: 'self', digest: 'mon', push: true };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}

export async function khazinOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; detail?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'khazin', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export async function khazinLoad(days = 400): Promise<KhazinState | null> {
  const [s, a] = await Promise.all([rpc<KhazinState | null>('lm_khazin_state', { p_days: days }), rpc<KzAlert[] | null>('lm_kz_alerts').catch(() => null)]);
  return s ? { ...s, alerts: a ?? [] } : s;
}
// «Все финансы» (08.12.2026, supabase/khazin-all.sql)
export const kzFin = () => rpc<KzFin | null>('lm_kz_fin');
export const kzSvcSave = (p: Record<string, unknown>) => rpc<{ ok?: boolean; error?: string }>('lm_kz_svc_save', { p });
export const kzSvcDel = (k: string) => rpc<boolean>('lm_kz_svc_del', { p_k: k });
export const kzEntryAdd = (p: Record<string, unknown>) => rpc<{ ok?: boolean; error?: string; mark?: string | null }>('lm_kz_entry_add', { p });
export const kzEntryDel = (id: number) => rpc<boolean>('lm_kz_entry_del', { p_id: id });
export const kzEntryPic = (id: number) => rpc<string | null>('lm_kz_entry_pic', { p_id: id });
export const kzLimits = (p: Record<string, unknown>) => rpc<KzLim>('lm_kz_limits', { p });
import type { BudState } from './kzbudget';
export const kzBud = () => rpc<BudState | null>('lm_kz_bud');
export const kzBudSet = (p: Record<string, unknown>) => rpc<Record<string, unknown>>('lm_kz_bud_set', { p });
export const kzAlertDone = (id: number) => rpc<boolean>('lm_kz_alert_done', { p_id: id });
export const khazinHire = (on: boolean) => rpc<boolean>('lm_khazin_hire', { p_on: on });
export const khazinRules = (r: KzRules) => rpc<KzRules>('lm_khazin_rules', { p_rules: r });
export const khazinAct = (id: string, act: KzAct | 'back') => rpc<unknown>('lm_khazin_act', { p_id: id, p_act: act });
/** «Каждый месяц криптой» (crypto-monthly.sql): who pays monthly, who is late. */
export interface KzSub { id: string; kind: 'pro' | 'sadaqa'; plan: string; eur: number; coin: string; status: 'active' | 'stopped' | 'new'; created: string; next_due: string | null; last_paid: string | null; months: number; reminded: number; stopped: string | null; nick: string | null; name: string | null }
export const khazinSubs = () => rpc<KzSub[] | null>('lm_admin_crypto_subs').catch(() => null);
export const khazinSeen = (id: number) => rpc<boolean>('lm_khazin_seen', { p_log: id });

export const PLAN_NAME: Record<string, string> = { month: 'Pro · месяц', year: 'Pro · год', family: 'Семья · год', gift: 'Садака · Подари Pro', support: 'Поддержка проекта', f100: 'Основатель', f250: 'Основатель · Ансар', f500: 'Основатель · Мухсин', f1000: 'Основатель · Партнёр' };
export const PAY_ST: Record<string, [string, 'ok' | 'w' | 'x' | 'n']> = {
  finished: ['оплачено', 'ok'], waiting: ['ждём перевод', 'w'], confirming: ['сеть подтверждает', 'w'], confirmed: ['сеть подтверждает', 'w'], sending: ['идёт тебе', 'w'],
  partially_paid: ['недоплата', 'x'], expired: ['не заплатил', 'n'], failed: ['ошибка', 'x'], refunded: ['возврат', 'n'],
};
const WAIT = new Set(['waiting', 'confirming', 'confirmed', 'sending']);
export const coin = (c: string | null) => String(c || '').toUpperCase().replace(/^USDT(TRC20|ERC20|BSC|SOL)$/, 'USDT $1').replace(/^USDT BSC$/, 'USDT BEP20');
export const isPaid = (p: KzPay) => p.status === 'finished' || (p.kz_act === 'pro' && !!p.until);
/** How much is missing, in euro (as api/_khazin.js shortEur). */
export function shortEur(p: KzPay) {
  const need = Number(p.pay_amount) || 0, got = Number(p.actually_paid) || 0;
  if (!need || got >= need) return 0;
  return Math.round(((need - got) / need) * Number(p.eur) * 100) / 100;
}

/** Underpayments that wait for the owner. */
export const kzPartial = (s: KhazinState | null) => (s?.pays ?? []).filter((p) => p.status === 'partially_paid' && !p.kz_act && !p.until);
/** Renewals that wait for his «Напомнить» (rule remind = ask). */
export const kzRenewAsk = (s: KhazinState | null) => ((s?.rules.remind ?? KZ_RULES.remind) === 'ask' ? (s?.renew ?? []).filter((r) => !r.reminded && r.email) : []);
/** The newest digest he has not read yet. */
export const kzDigest = (s: KhazinState | null) => { const d = (s?.log ?? []).find((l) => l.kind === 'digest'); return d && d.id > (s?.st.seen ?? 0) ? d : null; };
export const kzWaiting = (s: KhazinState | null) => (s?.hired ? kzPartial(s).length + kzRenewAsk(s).length + (kzDigest(s) ? 1 : 0) + (s.alerts ?? []).length : 0);
export const kzInFlight = (s: KhazinState | null) => (s?.pays ?? []).filter((p) => WAIT.has(p.status) && Date.now() - Date.parse(p.created) < 2 * 86400000);

export interface MonthSum { key: string; n: number; eur: number; out: number; countries: number; list: KzPay[] }
export function byMonth(pays: KzPay[]): MonthSum[] {
  const m = new Map<string, KzPay[]>();
  for (const p of pays) {
    if (!isPaid(p)) continue;
    const k = (p.paid || p.created).slice(0, 7);
    m.set(k, [...(m.get(k) ?? []), p]);
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, list]) => ({
    key, list, n: list.length, eur: Math.round(list.reduce((s, p) => s + Number(p.eur), 0) * 100) / 100,
    out: Math.round(list.reduce((s, p) => s + Number(p.outcome_amount || 0), 0) * 100) / 100,
    countries: new Set(list.map((p) => p.country).filter(Boolean)).size,
  }));
}
export const monthName = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

/** The export for the accountant (Excel opens «;» CSV with a BOM). */
export function exportCsv(list: KzPay[], key: string) {
  const head = ['Дата оплаты', 'Чек', 'NOWPayments ID', 'Тариф', 'Цена EUR', 'Монета', 'Сумма к оплате', 'Получено', 'Выплачено тебе', 'Валюта выплаты', 'Страна покупателя', 'Статус', 'Решение', 'Pro до', 'Почта'];
  const rows = list.map((p) => [p.paid || p.created, p.no, p.np_id ?? '', PLAN_NAME[p.plan] ?? p.plan, p.eur, coin(p.pay_currency), p.pay_amount ?? '', p.actually_paid ?? '', p.outcome_amount ?? '', coin(p.outcome_currency), p.country || '', PAY_ST[p.status]?.[0] ?? p.status, p.kz_act === 'pro' ? 'Pro выдан при недоплате' : '', p.until ?? '', p.email]);
  const text = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  a.download = `living-muslim-kassa-${key}.csv`;
  a.click();
}

/** A printable report (the browser's «Сохранить как PDF»). */
export function exportPdf(m: MonthSum) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  const rows = m.list.map((p) => `<tr><td>${esc(new Date(p.paid || p.created).toLocaleDateString('ru-RU'))}</td><td>${esc(p.no)}</td><td>${esc(PLAN_NAME[p.plan] ?? p.plan)}</td><td>€${esc(p.eur)}</td><td>${esc(p.actually_paid ?? p.pay_amount)} ${esc(coin(p.pay_currency))}</td><td>${esc(p.outcome_amount ?? '')} ${esc(coin(p.outcome_currency))}</td><td>${esc(p.country || '—')}</td></tr>`).join('');
  const byC = Object.entries(m.list.reduce<Record<string, number>>((a, p) => { const c = p.country || '—'; a[c] = (a[c] ?? 0) + Number(p.eur); return a; }, {})).sort((a, b) => b[1] - a[1]);
  w.document.write(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Living Muslim · касса · ${esc(monthName(m.key))}</title>
<style>body{font-family:Arial,sans-serif;color:#222;margin:28px}h1{font-size:20px;margin:0 0 4px}p{margin:4px 0;font-size:13px}table{border-collapse:collapse;width:100%;margin-top:14px;font-size:12px}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left}th{background:#f4efe3}small{color:#777}</style></head><body>
<h1>Living Muslim · поступления за ${esc(monthName(m.key))}</h1>
<p>Оплаты тарифов криптовалютой через NOWPayments, выплаты на кошелёк владельца (USDT TRC20).</p>
<p><b>Оплат: ${m.n} · сумма по ценам: €${m.eur.toFixed(2)} · выплачено: ${m.out.toFixed(2)} USDT</b></p>
<p>По странам покупателей (для НДС ЕС): ${byC.map(([c, v]) => `${esc(c)} €${v.toFixed(2)}`).join(' · ')}</p>
<table><tr><th>Дата</th><th>Чек</th><th>Тариф</th><th>Цена</th><th>Получено</th><th>Выплачено</th><th>Страна</th></tr>${rows}</table>
<p style="margin-top:16px"><small>Собрал Хазин, ${esc(new Date().toLocaleString('ru-RU'))}. Страна определена по интернет-адресу покупателя в момент оплаты.</small></p>
<script>setTimeout(()=>print(),400)</script></body></html>`);
  w.document.close();
  return true;
}
