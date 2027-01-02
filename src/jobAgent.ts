// «Помощник ищет работу» on the phone (mockup approved 01.01.2027; supabase/jobs-agent.sql, api/_jobsAgent.js). The name, the address,
// the applications and the employers' answers are on the server, only for their owner; the experience, the phone and the CV stay on
// this phone and go along only with the request to write a letter.
import { useEffect, useState } from 'react';
import { accessToken } from './auth';
import { cloudMe, isCloud, meRpc, serverHas } from './cloud';
import { LANG, _t } from './i18n';
import { shapeOf, type Job } from './jobsRules';
import { readJobs, saveJobs, type Fail } from './jobs';
import { loadJobChat, type JMsg } from './jobsChat';

export type JaSt = 'wait' | 'talk' | 'no' | 'yes';
export interface JaApp { id: number; jid: string; job: Job; via: 'mail' | 'site'; st: JaSt; at: string; talk: string | null; /** the last answer */ mail: number | null }
export interface Ja { addr: string; name: string; today: number; apps: JaApp[] }
export interface JaInfo { kind: string; tell: string; where: string; zone: string; needs: string[]; opts: string[]; warn: string; fwd?: true }
export interface JaMail { id: number; app: number | null; dir: 'in' | 'out'; who: string; subj: string; body: string; files: string[]; info: JaInfo; at: string }
export const JA_HOST = 'jobs.living-muslim.app';
export const JA_DAY = 10;
export const addrOf = (j: Ja) => `${j.addr}@${JA_HOST}`;

const KEY = 'lm.ja';
let cur: Ja | null | undefined, of: string | undefined;
const subs = new Set<() => void>();
function kept(): Ja | null { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.uid === cloudMe()?.uid ? (v.j as Ja) : null; } catch { return null; } }
function put(j: Ja | null) {
  cur = j; of = cloudMe()?.uid;
  try { if (j) localStorage.setItem(KEY, JSON.stringify({ uid: of, j })); else localStorage.removeItem(KEY); } catch { /* full: only memory */ }
  // the vacancies are marked as answered in «Работа» too
  if (j) { const m = readJobs(), add = j.apps.filter((x) => x.job && !m.apps.some((y) => y.j.id === x.jid)); if (add.length) saveJobs({ ...m, apps: [...add.map((x) => ({ j: x.job, at: Date.parse(x.at), st: 'wait' as const, r: 1 as const, ...(x.via === 'mail' ? { m: 1 as const } : {}) })), ...m.apps].slice(0, 80) }); }
  subs.forEach((f) => f());
}
function now(): Ja | null { const me = cloudMe()?.uid; if (cur === undefined || of !== me) { of = me; cur = me ? kept() : null; } return cur; }
/** Is there a place on the server for the helper? */
export const agentReady = () => (isCloud ? serverHas('lm_ja', { p_uid: null, p_token: '' }) : Promise.resolve(false));
export async function loadAgent(): Promise<Ja | null | undefined> {
  if (!cloudMe() || !(await agentReady())) return undefined;
  const j = await meRpc<Ja | null>('lm_ja').catch(() => undefined);
  if (j !== undefined) put(j);
  return j;
}
/** The helper of this person; null: not switched on. `beat`: asked again when it changes. */
export function useAgent(beat: unknown = 0): Ja | null {
  const [, draw] = useState(0);
  useEffect(() => { const f = () => draw((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => { void loadAgent(); }, [beat]);
  return now();
}
type R = Ja & { error?: string };
async function write(fn: string, args: Record<string, unknown>): Promise<'' | 'limit' | 'net'> {
  const r = await meRpc<R>(fn, args).catch(() => null);
  if (!r || r.error) return r?.error === 'limit' ? 'limit' : 'net';
  put(r); void loadJobChat();
  return '';
}
const RU: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
export const latin = (s: string) => [...s.toLowerCase()].map((c) => RU[c] ?? c).join('').normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim();
export const setAgent = (name: string) => write('lm_ja_set', { p_base: latin(name).split(/\s+/)[0] ?? '', p_name: name.trim(), p_lang: LANG });
export const markSent = (j: Job, via: 'mail' | 'site') => write('lm_ja_app', { p_jid: j.id, p_job: { ...j, x: j.x.slice(0, 900) }, p_via: via, p_st: 'wait', p_talk: null });
export const markApp = (a: JaApp, st: JaSt, talk: number | null = null) => write('lm_ja_app', { p_jid: a.jid, p_job: null, p_via: a.via, p_st: st, p_talk: talk ? new Date(talk).toISOString() : null });
export async function dropAgent(): Promise<boolean> {
  const ok = await meRpc<boolean>('lm_ja_del').catch(() => false);
  if (ok) { put(null); try { localStorage.removeItem(DONE); localStorage.removeItem(QS); } catch { /* */ } void loadJobChat(); }
  return ok;
}
/** The chat was deleted, the helper with it. */
export const forgetAgent = () => put(null);
export const readMail = (id: number) => meRpc<JaMail[] | null>('lm_ja_mail', { p_id: id }).catch(() => null);

// Cards of the chat the person has dealt with on this phone, and the questions made for an interview.
const DONE = 'lm.jaDone', QS = 'lm.jaQ';
export const doneIds = (): number[] => { try { const v = JSON.parse(localStorage.getItem(DONE) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
export const setDone = (id: number) => { try { localStorage.setItem(DONE, JSON.stringify([id, ...doneIds()].slice(0, 200))); } catch { /* */ } };
export const qsOf = (app: number): string[] | null => { try { return JSON.parse(localStorage.getItem(QS) || '{}')[app] ?? null; } catch { return null; } };
export const saveQs = (app: number, l: string[]) => { try { localStorage.setItem(QS, JSON.stringify({ ...JSON.parse(localStorage.getItem(QS) || '{}'), [app]: l })); } catch { /* */ } };

// ===== the server part: POST /api/ask op 'jobs', kind 'ja_…' =====
async function ask(kind: string, body: Record<string, unknown> = {}): Promise<Record<string, unknown> | Fail | 'own'> {
  const t = await accessToken(), me = cloudMe();
  if (!t) return 'signin';
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'jobs', kind, lang: LANG, uid: me?.uid, tok: me?.token, ...body }) });
    if (r.status === 401) return 'signin';
    if (r.status === 429) return 'limit';
    const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    if (j?.error === 'short' || j?.error === 'own') return j.error;
    return r.ok && j ? j : 'net';
  } catch { return 'net'; }
}
let on: boolean | null = null;
/** Does the address take letters already? Until then the answers come to the person's own mail, and no letter names the address. */
export function useInbox(): boolean | null {
  const [v, set] = useState(on);
  useEffect(() => { if (on === null) void ask('ja_on').then((r) => { const y = typeof r === 'object' && r.on === true; if (typeof r === 'object') on = y; set(y); }); }, []);
  return v;
}
export async function pasteAnswer(text: string): Promise<'' | Fail> {
  const r = await ask('ja_paste', { text });
  if (typeof r === 'string') return r === 'own' ? 'net' : r;
  await loadJobChat(); void loadAgent();
  return '';
}
export async function draftAnswer(b: Record<string, unknown>): Promise<{ letter: string; gloss: string } | Fail> {
  const r = await ask('ja_draft', b);
  if (typeof r === 'string') return r === 'own' ? 'net' : r;
  return (shapeOf('letter', r.out) as { letter: string; gloss: string } | null) ?? 'net';
}
export async function sendAnswer(mail: number, text: string, files: { name: string; data: string }[]): Promise<'' | Fail | 'own'> {
  const r = await ask('ja_send', { mail, text, files });
  if (typeof r === 'string') return r;
  await loadJobChat(); void loadAgent();
  return '';
}

/** The line that asks the employer to answer to the helper's address, in the language of the letter. */
const BACK: Record<string, string> = { cs: 'Odpověď prosím pošlete na adresu {0}.', sv: 'Svara gärna till {0}.', no: 'Svar gjerne til {0}.', fr: 'Merci de me répondre à l’adresse {0}.', lv: 'Lūdzu, atbildiet uz adresi {0}.', lt: 'Prašau atsakyti adresu {0}.', nl: 'Graag ontvang ik uw antwoord op {0}.', de: 'Bitte antworten Sie an {0}.', uz: 'Javobni shu manzilga yuboring: {0}.', ru: 'Ответ, пожалуйста, пришлите на {0}.', en: 'Please send your answer to {0}.' };
/** The letter as it goes: the name, the phone and the address for the answer under it. */
export const closing = (s: string, o: { name: string; tel: string; l: string; addr?: string }) => {
  const x = s.replace(/\[name\]/gi, o.name).trimEnd(), d = (v: string) => v.replace(/\D/g, '');
  return [x, o.tel && !d(x).includes(d(o.tel)) ? `\n${o.tel}` : '', o.addr ? `\n\n${(BACK[o.l] ?? BACK.en).replace('{0}', o.addr)}` : ''].join('');
};

export const said = (b: JMsg['b'], jobName: string): string => ({
  sent: _t("Отклик отправлен"), reply: _t("Пришёл ответ"), answered: _t("Ответ ушёл"), near: _t("Компании рядом"), quiet: _t("7 дней без ответа"), eve: _t("Завтра разговор"), hour: _t("Скоро разговор"),
} as Record<string, string>)[b.k] + (jobName ? `: ${jobName}` : '');
