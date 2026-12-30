// «Штаб» → Наставник (30.12.2026): numbers of the mentor, no talks. The base: supabase/mentor.sql, lm_admin_mt().
import { khCall } from './khadija';
export const mtLoad = () => khCall('lm_admin_mt', {}) as Promise<MtData | null>;
export interface MtSum { from: string; to: string; n: number; plans: number; sad: number; q: number; bad: number; none: number; danger: number; dirs: { d: string; n: number }[] }
export interface MtMark { id: string; day: string; res: string; q: string; note: string; st: 'new' | 'task' | 'ready' | 'live' | 'no' }
export interface MtData { since: string | null; today: MtSum; yday: MtSum; week: MtSum; silent: string | null; probe: { at?: string; ok?: boolean | null; plan?: boolean; chat?: boolean; push?: boolean; err?: string } | null; marks: MtMark[] }
