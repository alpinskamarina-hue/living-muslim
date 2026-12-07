// «Хаким учится» (07.12.2026, макет /mnt/project-files/hakim/learn/mockup.png утверждён). The owner's marks of alarms
// and Hakim's rules live in hakim_settings.s (learn_marks, learn_rules, learn_props) and are saved through
// lm_admin_hakim_set; the rules work in every round of checks (api/_hakim.js hakimRound, api/_hakim_learn.js).
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type RuleDo = 'mute' | 'yellow' | 'note';
export interface HkRule { id: string; t: string; on?: boolean; at?: string; src?: 'owner' | 'claude'; from?: string; k?: string; m?: string; do?: RuleDo }
export interface HkMark { id: number; k: string; opened: string; title: string; v: 'ok' | 'false'; why?: string; rule?: string; at: string }
export interface HkLearn { learn_rules?: HkRule[]; learn_marks?: HkMark[]; learn_props?: Record<string, 'yes' | 'no'> }
export interface HkKnow { at: string; t: string }
export interface HkProp { id: string; at: string; t: string; k: string; m?: string; do: RuleDo; why?: string }

export const REASONS: [string, string][] = [
  ['robots', 'Это роботы, а не люди'],
  ['stale', 'Старые вкладки после выкладки'],
  ['phone', 'Один телефон, плохая связь'],
  ['foreign', 'Это не наш файл (шрифты, реклама)'],
];
export const DO_RU: Record<RuleDo, string> = { mute: 'не тревожить', yellow: 'только жёлтое', note: 'знание для ответов' };

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

/** Read the freshest settings, change them, save only the learn keys (other keys stay as they are). */
export async function learnSave(change: (s: HkLearn) => Partial<HkLearn>): Promise<HkLearn> {
  const s = (await rpc<HkLearn>('lm_admin_hakim_set', { p_settings: {} })) || {};
  return rpc<HkLearn>('lm_admin_hakim_set', { p_settings: change(s) });
}

const newId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The owner's «Правильно» / «Ложная тревога» on an alarm; with a rule when he pressed «Запомнить». */
export function markAlarm(i: { id: number; k: string; opened: string; title: string }, v: 'ok' | 'false', why = '', rule?: Omit<HkRule, 'id'>) {
  return learnSave((s) => {
    const marks = (s.learn_marks ?? []).filter((m) => m.id !== i.id);
    const out: Partial<HkLearn> = {};
    let ruleId: string | undefined;
    if (rule) {
      ruleId = newId();
      out.learn_rules = [...(s.learn_rules ?? []), { ...rule, id: ruleId, on: true, at: new Date().toISOString(), src: 'owner' as const, from: i.title.slice(0, 120) }].slice(-40);
    }
    out.learn_marks = [...marks, { id: i.id, k: i.k, opened: i.opened, title: i.title.slice(0, 160), v, why: why.slice(0, 200), rule: ruleId, at: new Date().toISOString() }].slice(-150);
    return out;
  });
}

export const rulesSave = (rules: HkRule[]) => learnSave(() => ({ learn_rules: rules.slice(-40) }));

export function addRule(rule: Omit<HkRule, 'id'>) {
  return learnSave((s) => ({ learn_rules: [...(s.learn_rules ?? []), { ...rule, id: newId(), on: true, at: new Date().toISOString() }].slice(-40) }));
}

/** Claude's proposed rule: «Принять» adds it (src claude), «Не надо» only remembers the answer. */
export function answerProp(p: HkProp, yes: boolean) {
  return learnSave((s) => ({
    learn_props: { ...(s.learn_props ?? {}), [p.id]: yes ? 'yes' : 'no' },
    ...(yes && !(s.learn_rules ?? []).some((r) => r.id === p.id) ? { learn_rules: [...(s.learn_rules ?? []), { id: p.id, t: p.t, k: p.k, m: p.m || '', do: p.do, on: true, at: new Date().toISOString(), src: 'claude' as const, from: p.why || '' }].slice(-40) } : {}),
  }));
}

async function ask<T>(learn: Record<string, unknown>): Promise<T> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'hakim', learn }) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

/** Hakim proposes a rule from a false alarm (inc + why) or from the owner's own words (free). */
export const proposeRule = (p: { inc?: Record<string, unknown>; why?: string; free?: string }) => ask<{ rule: Omit<HkRule, 'id'> }>(p).then((r) => r.rule);

/** Claude's lessons and proposed rules (they live in the code, api/_hakim_learn.js). */
export const learnKnow = () => ask<{ know: HkKnow[]; props: HkProp[] }>({ get: true });

/** Run a round of checks now, so a new rule closes the alarm at once (only on the main site, where the secret is). */
export async function recheck() {
  const t = await accessToken();
  await fetch('/api/push-tick?hakim=check', { method: 'POST', headers: { Authorization: `Bearer ${t}` } }).catch(() => null);
}
