// Types of src/kzservices.js (plain JS, shared with api/_khazin.js, api/_amin.js and scripts/check-services.mjs).
export const SERVICES: { k: string; rev: number; name: string; why: string; kind: string; usd?: number; cur: string; next?: string; since?: string; mail: string; auto?: boolean; off?: boolean; note: string; env?: string[]; hosts?: string[]; re: RegExp }[];
export const NOT_PAID: { env: Record<string, string>; hosts: Record<string, string> };
export function forRegister(): Record<string, unknown>[];
export function unknownBill(m: { subject?: string; gist?: string; from_name?: string; from_addr?: string }, rows?: { name: string }[]): { name: string; key: string } | null;
