// «Модель под задачу» у помощников Штаба (08.12.2026, макет /mnt/project-files/model-routing/mockup.png утверждён).
// The catalog of tasks and the «Проба» live on the server (api/_models.js, api/ask.js op 'models'); the owner's choice is
// hakim_settings.s.models (supabase/model-routing.sql). Before that SQL is run the choice is saved through
// lm_admin_hakim_set (the same place, without the journal) and the money is shown per assistant only.
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type ModelKey = string; // 'haiku' | 'sonnet' | 'opus' | 'gw:<id>'
export interface Task { agent: string; name: string; about?: string; def: ModelKey; rec: ModelKey; people?: boolean; trial?: boolean; cache?: boolean; fixed?: string }
export interface Gw { k: ModelKey; name: string; ru: string; note: string }
export interface Catalog { tasks: Record<string, Task>; gw: Gw[]; price: Record<string, [number, number]> }
export interface TaskSpend { task: string; model: string; n: number; usd: number; fb: number; days: number }
export interface ModelsState { models: Record<string, ModelKey>; log: { at: string; what: string }[]; tasks: TaskSpend[]; src: Record<string, { usd: number; days: number }>; samples: Record<string, number>; v2: boolean }
export interface TrialRow { at: string; was_model: string; was: string; now: string; alike: number; ok: boolean; error?: string }
export interface Trial { rows: TrialRow[]; n: number; same?: number; say?: string; error?: string }

export const NAMES: Record<string, string> = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' };
/** Which sources of spending belong to an assistant (same as api/_pause.js); 'team' = the shared tasks. */
export const AGENT_SRC: Record<string, string[]> = { hakim: ['hakim', 'blog'], katiba: ['katiba'], amin: ['amin'], khabar: ['khabar'], bashir: ['bashir'], rashid: ['rashid'], muhtasib: ['muhtasib'], khadija: ['hq'], khazin: ['khazin'], team: ['learn'] };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (r.status === 404) throw Object.assign(new Error('nofn'), { nofn: true });
  if (!r.ok) throw new Error(String(r.status));
  const s = await r.text();
  return s ? (JSON.parse(s) as T) : null;
}
const nofn = (e: unknown) => Boolean((e as { nofn?: boolean })?.nofn);

async function ask<T>(body: Record<string, unknown>): Promise<T> {
  const t = await accessToken();
  if (!t) throw new Error('auth');
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'models', ...body }) });
  const j = (await r.json().catch(() => ({ error: 'net' }))) as T & { error?: string };
  if (!r.ok && !(j as unknown as Trial).rows) throw new Error(j.error || String(r.status));
  return j;
}

let cat: Promise<Catalog> | null = null;
export const modelsCatalog = () => (cat ??= ask<Catalog>({ act: 'catalog' }).catch((e) => { cat = null; throw e; }));

export async function modelsLoad(): Promise<ModelsState | null> {
  try {
    const r = await rpc<Omit<ModelsState, 'v2'>>('lm_admin_models');
    return r ? { models: r.models || {}, log: r.log || [], tasks: r.tasks || [], src: r.src || {}, samples: r.samples || {}, v2: true } : null;
  } catch (e) {
    if (!nofn(e)) throw e;
    const s = await rpc<Record<string, unknown>>('lm_admin_hakim_set', { p_settings: {} });
    if (!s) return null;
    const p = await rpc<{ week?: Record<string, number> }>('lm_admin_agent_pauses').catch(() => null);
    const src = Object.fromEntries(Object.entries(p?.week || {}).map(([k, v]) => [k, { usd: Number(v), days: 7 }]));
    return { models: (s.models as Record<string, string>) || {}, log: (s.models_log as ModelsState['log']) || [], tasks: [], src, samples: {}, v2: false };
  }
}

/** Set some tasks at once: { task: model | null } (null = как в коде). */
export async function modelsSet(patch: Record<string, ModelKey | null>, what: string, cur: ModelsState | null): Promise<void> {
  try {
    await rpc('lm_admin_models_set', { p: patch, p_what: what });
  } catch (e) {
    if (!nofn(e)) throw e;
    const models = { ...(cur?.models || {}) };
    for (const [k, v] of Object.entries(patch)) { if (v) models[k] = v; else delete models[k]; }
    const models_log = [{ at: new Date().toISOString(), what }, ...(cur?.log || [])].slice(0, 30);
    await rpc('lm_admin_hakim_set', { p_settings: { models, models_log } });
  }
}

export const modelsTrial = (task: string, model: ModelKey) => ask<Trial>({ act: 'trial', task, model });

/** The model in use for a task. */
export const current = (c: Catalog, s: ModelsState | null, task: string): ModelKey => s?.models?.[task] || c.tasks[task].def;
export const modelName = (c: Catalog, k: ModelKey) => NAMES[k] || c.gw.find((g) => g.k === k)?.name || k;

const per30 = (usd: number, days: number) => (usd / Math.max(1, Math.min(7, days || 7))) * 30;
/** Dollars a month of one task on its current model (from 7 days of lm_ai_task), or null before data. */
export function taskMonth(s: ModelsState | null, task: string): number | null {
  const rows = (s?.tasks || []).filter((r) => r.task === task);
  if (!rows.length) return null;
  const days = Math.max(...rows.map((r) => r.days));
  return per30(rows.reduce((a, r) => a + Number(r.usd), 0), days);
}
/** The same work on another model: by the price list (in and out move together for Claude). */
export function onModel(c: Catalog, usd: number, from: ModelKey, to: ModelKey): number {
  const a = c.price[from], b = c.price[to];
  if (!a || !b) return usd;
  return usd * ((b[0] + b[1] * 0.25) / (a[0] + a[1] * 0.25));
}
/** An assistant's month now (all its sources) and after the advice (tasks with data are recounted on the advised model). */
export function agentMonth(c: Catalog, s: ModelsState | null, agent: string): { now: number | null; after: number | null } {
  const srcs = AGENT_SRC[agent] || [];
  const nowSrc = srcs.reduce((a, k) => a + (s?.src?.[k] ? per30(Number(s.src[k].usd), s.src[k].days) : 0), 0);
  if (!srcs.some((k) => s?.src?.[k])) return { now: null, after: null };
  let save = 0;
  for (const [k, t] of Object.entries(c.tasks)) {
    if (t.agent !== agent) continue;
    const m = taskMonth(s, k);
    if (m == null) continue;
    const cur = current(c, s, k);
    save += m - onModel(c, m, cur, t.rec);
  }
  return { now: nowSrc, after: Math.max(0, nowSrc - save) };
}
export const usd = (v: number | null) => (v == null ? '—' : v >= 10 ? `$${Math.round(v)}` : `$${v.toFixed(v >= 1 ? 1 : 2).replace(/\.0$/, '')}`);
/** Misses of a cheap model in 7 days (Sonnet redid the work). */
export const misses = (s: ModelsState | null, task: string) => (s?.tasks || []).filter((r) => r.task === task).reduce((a, r) => a + Number(r.fb || 0), 0);
