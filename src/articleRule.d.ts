// Types of src/articleRule.js (plain JS, shared with api/_rashid.js and api/_voice.js).
export const ARTICLE_RULE: string[];
export function ruleText(): string;
export interface RuleCheck { k: 'answer' | 'voice' | 'sources' | 'date'; ok: boolean; t: string }
export function ruleChecks(fm: Record<string, unknown> | null | undefined, o?: { voice?: boolean; live?: boolean }): RuleCheck[];
