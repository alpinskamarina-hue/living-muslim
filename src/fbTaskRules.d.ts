// Types of src/fbTaskRules.js (plain JS, shared with api/ask.js).
import type { FbItem } from './feedback';
import type { RsTask } from './rashid';
export const FB_FROM: string;
export function fbLink(id: number): string;
export function fbTaskOf(list: RsTask[] | null | undefined, id: number): RsTask | null;
export function fbTaskNew(x: Pick<FbItem, 'id' | 'title' | 'body'>, sec?: string, now?: number): RsTask;
export function fbShipped(items: FbItem[] | null | undefined, list: RsTask[] | null | undefined): FbItem[];
