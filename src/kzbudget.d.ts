// Types of src/kzbudget.js (plain JS, shared with api/_budget.js).
export interface BudState {
  day: string; src: Record<string, number>; src7: Record<string, number>; days7: number; treg: Record<string, number>; treg7: Record<string, number>;
  task: Record<string, number>; task7: Record<string, number>; safir: { week?: string; media?: number; planned?: number };
  rules: { lim?: Record<string, unknown>; bud?: BudRulesIn; push?: boolean } | null; st: { shares?: Record<string, number>; shares_at?: string; month?: { m: string; spent: number; at: string } } | null; hired: boolean;
}
export interface BudRulesIn {
  on?: boolean; auto?: boolean; plan_first?: boolean; out?: 'ask' | 'wait' | 'tell'; m80?: boolean; m100?: 'stop' | 'tell'; app?: 'tell' | 'limit'; vid_week?: number;
  shares?: Record<string, number>; own?: Record<string, boolean>; take?: Record<string, 'yes' | 'plan' | 'no'>; add?: Record<string, number>; extra?: Record<string, number | string>;
}
export interface BudRules extends Required<Pick<BudRulesIn, 'on' | 'auto' | 'plan_first' | 'out' | 'm80' | 'm100' | 'app' | 'vid_week'>>, BudRulesIn { team_day: number; app_day: number; month: number }
export interface BudRow { a: string; name: string; role: string; share: number; spent: number; plan: number; extra: number; treg: number; hold: number; over: number; guard: boolean; take: 'yes' | 'plan' | 'no'; own: boolean }
export interface BudView {
  R: BudRules; rows: BudRow[]; shares: Record<string, number>; sumShares: number; reserve: number; reserveLeft: number; team: number; app: number;
  month: { m: string; cap: number; spent: number | null; pct: number | null };
  vid: { week: string | null; spent: number; planned: number; cap: number };
}
export interface BudStop { why: 'share' | 'month' | 'app'; a: string; share?: number; spent: number; cap?: number; extra?: boolean; reserve?: number; block: boolean; ask?: boolean }
export const BUD_SRC: Record<string, string[]>;
export const BUD_NAME: Record<string, string>;
export const BUD_ROLE: Record<string, string>;
export const BUD_GUARDS: Set<string>;
export const SHARE_DEF: Record<string, number>;
export const BUD_DEF: BudRulesIn;
export function budKeyOf(src: string): string | null;
export function isExtra(task: string | null | undefined): boolean;
export function taskKey(task: string): string | null;
export function budRules(S: BudState | null): BudRules;
export function autoShares(S: BudState): Record<string, number> | null;
export function sharesOf(S: BudState): Record<string, number>;
export function extraOf(S: BudState, a: string, now?: Date): number;
export function spentOf(S: BudState, a: string): number;
export function planHold(S: BudState, a: string): number;
export function budView(S: BudState, now?: Date): BudView;
export function budDecide(S: BudState, src: string, task?: string | null, now?: Date): BudStop | null;
export function askMore(share: number): number;
export function budUsd(v: number): string;
