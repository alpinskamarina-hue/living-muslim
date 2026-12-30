// The nisab by today's price: used by «Закят» (components/Zakat.tsx) and the zakat of «Исламский бизнес» (components/BusinessPage.tsx).
/** Grams of gold and silver that make the nisab. */
export const NISAB_G = { gold: 85, silver: 595 };

// Today's gold and silver price (SEO step 2.3, 06.12.2026): api/hit?svc=metal gives USD per gram and rates.
export type Metal = { at: string; gold: number; silver: number; rates: Record<string, number> };
let metalP: Promise<Metal | null> | null = null;
export const metal = () => (metalP ??= fetch('/api/hit?svc=metal').then((r) => (r.ok ? r.json() : null)).catch(() => null));
export const ISO: Record<string, string> = { '€': 'EUR', '$': 'USD', '₽': 'RUB', '£': 'GBP', '₸': 'KZT', 'сум': 'UZS', 'sum': 'UZS', '₺': 'TRY', AED: 'AED', SAR: 'SAR' };
