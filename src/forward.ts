// Forwarding between circles and personal chats, as in WhatsApp (27.12.2026, Ильгиз). The copy is made in the database
// (supabase/chat-forward.sql); until that file is run nothing about forwarding is shown.
import { useEffect, useState } from 'react';
import { _t } from './i18n';
import { isCloud, meRpc, serverHas } from './cloud';
import { dmErr, type Msg } from './chat';

export const FWD_CHATS = 5, FWD_MSGS = 30, FWD_MANY = 5;

let readyP: Promise<boolean> | null = null;
const KEY = 'lm.fwd.ok';
const known = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
export function fwdReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  if (known()) return Promise.resolve(true);
  readyP ??= serverHas('lm_chat_forward', { p_uid: null, p_token: null, p_ids: null, p_codes: null, p_words: null }).then((ok) => {
    if (ok) try { sessionStorage.setItem(KEY, '1'); } catch { /* */ }
    return ok;
  });
  return readyP;
}
export function useFwdReady(): boolean {
  const [on, setOn] = useState(known);
  useEffect(() => { let live = true; if (!on) void fwdReady().then((ok) => { if (live && ok) setOn(true); }); return () => { live = false; }; }, [on]);
  return on;
}

/** Requests for dua, polls, prayer marks, calls and live location stay where they are; so does what has expired. */
export function canFwd(m: Msg): boolean {
  if (m.deleted || m.pending || m.failed || m.kind === 'event') return false;
  if (m.ref?.t === 'loc' && m.ref.lv) return false;
  if (m.kind === 'voice') return m.voice;
  if (m.kind === 'photo' || m.kind === 'file') return Boolean(m.file?.ok);
  return true;
}

export interface FwdRes { done: string[]; bad: Record<string, string>; error?: string }
export async function forward(ids: number[], codes: string[], words: string): Promise<FwdRes> {
  const none = { done: [], bad: {} };
  try {
    const r = await meRpc<Partial<FwdRes> | null>('lm_chat_forward', { p_ids: ids, p_codes: codes, p_words: words.trim() });
    return r ? { ...none, ...r } : { ...none, error: 'net' };
  } catch { return { ...none, error: 'net' }; }
}
export function fwdErr(e: string): string {
  switch (e) {
    case 'gone': return _t("Одно из сообщений уже удалено. Выбери ещё раз.");
    case 'old': return _t("Голосовое или файл уже удалены по сроку, переслать их нельзя.");
    case 'kind': return _t("Просьбы о дуа, опросы и отметки пересылать нельзя.");
    case 'many': return _t("Это пересылали много раз, поэтому отправить можно только в один чат.");
    case 'much': return _t("За один раз можно до 30 сообщений и до 5 чатов.");
    case 'slow': return _t("Слишком много пересылок подряд. Подожди минуту.");
    case 'big': return _t("Вместе это слишком большие файлы. Выбери меньше чатов или сообщений.");
    case 'day': return _t("На сегодня лимит файлов и голосовых исчерпан.");
    case 'closed': return _t("Эту запись показали только своему кругу, дальше она не уходит.");
    case 'sister': return _t("Сестра попросила не пересылать это братьям.");
    case 'sister_me': return _t("У тебя стоит галочка «не пересылать братьям», а в этом чате есть братья.");
    case 'voice_off': return _t("В этом круге голосовые выключены.");
    case 'auth': return _t("Этот чат для тебя закрыт.");
    case 'open_wait': return _t("В открытом круге новичок сначала немного ждёт.");
    case 'open_links': return _t("В этом открытом круге ссылки пока нельзя.");
    case 'net': return _t("Нет связи. Попробуй ещё раз");
    default: return dmErr(e) || _t("В этот чат сейчас отправить нельзя.");
  }
}

/** A sister's switches: what of hers is not passed on to brothers. */
export interface FwdHide { sister: boolean; media: boolean; voice: boolean; text: boolean }
let hide: FwdHide | null = null;
const EV = 'lm-fwd-hide';
export async function fwdHideSet(p: Partial<Pick<FwdHide, 'media' | 'voice' | 'text'>> | null): Promise<boolean> {
  const was = hide, put = (h: FwdHide | null) => { hide = h; window.dispatchEvent(new Event(EV)); };
  if (p && was) put({ ...was, ...p }); // the tick stands at once, and goes back if it was not saved
  const r = await meRpc<FwdHide | null>('lm_fwd_hide', { p }).catch(() => null);
  if (r) put(r); else if (p) put(was);
  return Boolean(r);
}
/** Null while loading, and always for brothers when `sister` is false. */
export function useFwdHide(sister: boolean): FwdHide | null {
  const on = useFwdReady() && sister;
  const [h, setH] = useState(hide);
  useEffect(() => {
    if (!on) return;
    const f = () => setH(hide);
    window.addEventListener(EV, f);
    void fwdHideSet(null);
    return () => window.removeEventListener(EV, f);
  }, [on]);
  return on ? h : null;
}
