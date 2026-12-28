// «Корзина», step 2: a price tag photo and a till receipt read by /api/food-photo, and checking the receipt against the basket.
// Photos are never saved: they go to the server once and are dropped after the answer.
import { accessToken } from './auth';
import { LANG } from './i18n';
import type { BasketDeal, BasketItem } from './types';
import { lineTotal, r2 } from './basket';

type Fail = 'signin' | 'limit' | 'net' | 'busy' | 'nokey' | 'image';
export type PriceResult = { ok: true; name: string; price: number; old: number; deal?: BasketDeal; pct: number } | { ok: false; why: 'unreadable'; reason: string } | { ok: false; why: Fail };
export interface ReceiptLine { name: string; qty: number; amount: number }
export type ReceiptResult = { ok: true; shop: string; total: number; lines: ReceiptLine[] } | { ok: false; why: 'unreadable'; reason: string } | { ok: false; why: Fail };

async function ask(task: 'price' | 'receipt', data: string): Promise<{ ok: true; j: Record<string, unknown> } | { ok: false; why: Fail }> {
  const t = await accessToken();
  if (!t) return { ok: false, why: 'signin' };
  try {
    const r = await fetch('/api/food-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({ image: data, type: 'image/jpeg', lang: LANG, task }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) return { ok: false, why: 'signin' };
    if (r.status === 429) return { ok: false, why: 'limit' };
    if (r.status === 503 && j.error === 'nokey') return { ok: false, why: 'nokey' };
    if (r.status === 400) return { ok: false, why: 'image' };
    if (!r.ok) return { ok: false, why: 'busy' };
    return { ok: true, j };
  } catch { return { ok: false, why: 'net' }; }
}

export async function readPrice(data: string): Promise<PriceResult> {
  const a = await ask('price', data);
  if (!a.ok) return a;
  const j = a.j;
  if (!j.ok) return { ok: false, why: 'unreadable', reason: String(j.why || '') };
  const deal = ['2for1', '3for2', '2nd50', 'pct'].includes(String(j.deal)) ? (j.deal as BasketDeal) : undefined;
  return { ok: true, name: String(j.name || ''), price: Number(j.price) || 0, old: Number(j.old) || 0, deal, pct: Number(j.pct) || 0 };
}

export async function readReceipt(data: string): Promise<ReceiptResult> {
  const a = await ask('receipt', data);
  if (!a.ok) return a;
  const j = a.j;
  if (!j.ok || !Array.isArray(j.lines)) return { ok: false, why: 'unreadable', reason: String(j.why || '') };
  return { ok: true, shop: String(j.shop || ''), total: Number(j.total) || 0, lines: (j.lines as ReceiptLine[]).map((l) => ({ name: String(l.name), qty: Number(l.qty) || 1, amount: Number(l.amount) || 0 })) };
}

/**
 * Receipt vs basket by amounts (names differ by language and shop abbreviations): each basket line takes one receipt
 * line of the same amount. A discount on the receipt counts against the line just above it. What is left over on
 * either side is shown. Two receipt lines with the same name and amount where the basket has one look like a double scan.
 */
export function compare(items: BasketItem[], lines: ReceiptLine[], total: number) {
  // Fold discount lines (negative) into the line above.
  const rows: { name: string; amount: number; used: boolean }[] = [];
  for (const l of lines) {
    if (l.amount < 0 && rows.length) rows[rows.length - 1].amount = r2(rows[rows.length - 1].amount + l.amount);
    else rows.push({ name: l.name, amount: r2(l.amount), used: false });
  }
  const near = (a: number, b: number) => Math.abs(a - b) < 0.015;
  const missing: BasketItem[] = [];
  for (const it of items) {
    const want = lineTotal(it), full = r2(it.price * it.qty);
    // The line itself, or the same line before its deal (when the receipt shows the deal elsewhere), or one line per piece.
    let hit = rows.find((r) => !r.used && (near(r.amount, want) || near(r.amount, full)));
    if (hit) { hit.used = true; continue; }
    const each = rows.filter((r) => !r.used && near(r.amount, it.price)).slice(0, it.qty);
    if (it.qty > 1 && each.length === it.qty) { each.forEach((r) => { r.used = true; }); continue; }
    missing.push(it);
  }
  const extra = rows.filter((r) => !r.used && r.amount > 0);
  const twice = extra.filter((r) => rows.some((o) => o !== r && o.used && o.name.trim().toLowerCase() === r.name.trim().toLowerCase() && near(o.amount, r.amount)));
  const basket = r2(items.reduce((a, x) => a + lineTotal(x), 0));
  const paid = total > 0 ? total : r2(rows.reduce((a, r) => a + r.amount, 0));
  return { basket, paid, diff: r2(paid - basket), extra: extra.filter((r) => !twice.includes(r)), twice, missing };
}
