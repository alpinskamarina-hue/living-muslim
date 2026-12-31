export interface MxLast { dir: string; at: string; kind: string; score: number; danger: number; n: number; bad: number }
export interface MxState { last: MxLast[]; studied: Record<string, string> }
export const MX_NAME: Record<string, string>;
export const MX_DIRS: string[];
export const MX_PASS: number;
export function mxOk(x: { score: number; danger: number } | null | undefined): boolean;
export function mxPick(state: MxState | null | undefined, n?: number, skip?: string[]): string[];
export function mxDue(now?: number): { month: string; study: string };
export function mxNext(now?: number): { exam: string; study: string };
