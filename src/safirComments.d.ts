// Types of src/safirComments.js (plain JS, shared with api/_safir_comments.js).
export type CmNet = 'ig' | 'fb' | 'th' | 'yt' | 'tg';
export type CmMode = 'draft' | 'auto' | 'own';
export interface CmCfg { mode: CmMode; spam: boolean; sign: boolean; now: boolean; eve: boolean }
export interface CmRow {
  k: string; net: CmNet; cid: string; parent: string; post: string; item_id: number | null; title: string; url: string; img: string; post_at: string | null;
  author: string; text: string; at: string; seen: string; status: 'wait' | 'done' | 'skip' | 'hidden' | 'deleted';
  kind: '' | 'simple' | 'question' | 'faith' | 'complaint' | 'personal' | 'spam'; sure: boolean; draft: string; tr: string; answer: string; ans_id: string; by: string; done_at: string | null; err: string;
}
export const CM_MAX: Record<CmNet, number>;
export const CM_CAN: Record<CmNet, { hide: boolean; del: boolean; text: string }>;
export const CM_MODES: CmMode[];
export const CM_HUMAN: string[];
export const CM_SIGN: string;
export function cmCfg(c?: Partial<CmCfg> | null): CmCfg;
export function cmReady(x: Pick<CmRow, 'status' | 'draft' | 'sure' | 'kind'>): boolean;
export function cmCanHide(x: Pick<CmRow, 'net' | 'parent'>): boolean;
export function cmLen(t: string, net: CmNet): number;
export function cmForeign(t: string): boolean;
