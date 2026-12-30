export const RD_DAYS: number;
export function rdPhase(cfg: { rd?: { start?: string; n?: number } } | null | undefined, now?: number): { on: boolean; day: number; end: string | null };
export function aboutUs(text: string): 'yes' | 'maybe' | 'no';
export function ownPage(url: string, own?: string[]): boolean;
export function ownMark(url: string): string;
