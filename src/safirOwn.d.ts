// Types of src/safirOwn.js (plain JS, shared with api/_safir.js).
type Net = 'ig' | 'yt' | 'tg' | 'fb' | 'th';
interface Own { kind: string; topic?: string; link?: string; plats?: string[]; script?: object; media?: object }
export interface OwnVideo { len?: number; w?: number; h?: number; size?: number }
export function isOwn(d: { script?: object } | null | undefined): boolean;
export const OWN_LINKS: [string, string][];
export const OWN_MAX: Record<Net, number>;
export const OWN_VIDEO_MB: number;
export const STORY_NETS: ('ig' | 'fb')[];
export function withNet(t: string, p: string, html?: boolean): string;
export function ownLink(d: Own): string;
export function ownRaw(d: Own, p: Net): string;
export function ownText(d: Own, p: Net, link: string): string;
export function ownTitle(d: Own): string;
export function ownTopic(text: string, fallback?: string): string;
export function ownLen(t: string, p: Net): number;
export function videoNo(m: OwnVideo | null | undefined, p: Net | 'igs' | 'fbs'): string;
export function ownProblems(d: Own, p: Net, link?: string): string[];
export function outKeys(d: Own): string[];
