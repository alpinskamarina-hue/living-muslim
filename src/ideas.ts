// «Идеи» of «Штаб» (26.12.2026, Ильгиз; макет /mnt/project-files/karina-hq/idei/maket.png утверждён): the owner and a person
// of the team add ideas, talk about each one, set a date. Base: supabase/desk-ideas.sql.
import { useCallback, useEffect, useState } from 'react';
import { adminCall } from './isAdmin';
import { ideaPing, type DeskAtt, type DeskMsg } from './desk';

export type IdeaSt = 'talk' | 'go' | 'later' | 'done';
export const IDEA_ST: Record<IdeaSt, [string, string]> = { talk: ['Обсуждаем', 'y'], go: ['Берём', 'g'], later: ['Отложили', ''], done: ['Готово', 'b'] };
export interface IdeaRow { id: number; own: boolean; t: string; body: string; due: string | null; st: IdeaSt; created: string; new: boolean; n: number; top: { id: number; att: DeskAtt }[] }
export interface IdeaMsg extends DeskMsg { k: 'msg' | 'sys' }
export interface Idea extends Omit<IdeaRow, 'new' | 'n'> { member: string; task: boolean; msgs: IdeaMsg[] }
type Res = { id?: number; msg?: number; error?: string } | null;

export const ideasGet = (member: string | null) => adminCall<IdeaRow[] | null>('lm_ideas', { p_member: member });
export const ideaGet = (id: number) => adminCall<Idea | null>('lm_idea_get', { p_id: id });
export const ideaSeen = (id: number) => adminCall<boolean>('lm_idea_seen', { p_id: id }).catch(() => false);
export const ideaAdd = (member: string | null, t: string, body: string, due: string) => adminCall<Res>('lm_idea_add', { p_member: member, p_t: t, p_body: body, p_due: due || null }).catch(() => null);
export async function ideaSay(id: number, body: string, re: number | null): Promise<boolean> {
  const r = await adminCall<Res>('lm_idea_say', { p_id: id, p_body: body, p_re: re }).catch(() => null);
  if (r?.id) void ideaPing(id, r.id);
  return Boolean(r?.id);
}
export async function ideaSet(id: number, act: IdeaSt | 'due' | 'edit' | 'del', v: Record<string, unknown> = {}): Promise<boolean> {
  const r = await adminCall<Res>('lm_idea_set', { p_id: id, p_act: act, p_v: v }).catch(() => null);
  if (r?.msg) void ideaPing(id, r.msg);
  return Boolean(r?.id);
}

/** How many ideas have something new, by person. null: not known, or the base has no desk-ideas.sql yet (no tab then). */
export function useIdeaNews(on: boolean) {
  const [n, setN] = useState<Record<string, number> | null>(null);
  const load = useCallback(() => { void adminCall<Record<string, number> | null>('lm_ideas_new', {}).then(setN).catch(() => {}); }, []);
  useEffect(() => {
    if (!on) return undefined;
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 20000);
    return () => clearInterval(t);
  }, [on, load]);
  return { n, load };
}

// The open idea survives a reload of the page and comes from a push (/hq?v=ideas&idea=5).
const KEY = 'lm.hqIdea';
export const openIdea = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch { return 0; } };
export const setOpenIdea = (id: number) => { try { if (id) sessionStorage.setItem(KEY, String(id)); else sessionStorage.removeItem(KEY); } catch { /* */ } };
/** A push link: remembers its idea, takes it out of the address. */
export function ideaFromUrl(): number {
  const u = new URL(location.href), id = Number(u.searchParams.get('idea')) || 0;
  if (id) { setOpenIdea(id); u.searchParams.delete('idea'); history.replaceState(null, '', u.toString()); }
  return id;
}
