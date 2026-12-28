type P = [string, string];
export const NAMAZ_PATH: string;
export const NAMAZ_PATH_EN: string;
export const WUDU: [P, P][];
export const WUDU_DUA: { ar: string; tr: P; m: P; src: P };
export const WUDU_BREAK: P;
export interface Step { id: string; f: string; t: P; d: P; dw?: P; ar?: string; tr?: P; m?: P; n?: number; dua?: string; read?: boolean }
export const STEPS: Step[];
export const PLANS: Record<2 | 3 | 4, { names: P; rows: P[] }>;
export const LOUD: P;
export const RAKAHS: [string, string, number, string][];
export const RAKAHS_EN: Record<string, string>;
export const READ: { id: string; t: P; to: string; ar: string; tr: P; m: P }[];
export const MADHAB: [P, P, P][];
export const MADHAB_NOTE: P;
export const MISTAKES: P[];
export const FAQ: [P, P][];
