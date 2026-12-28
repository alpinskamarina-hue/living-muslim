// «Халяль-сканер» (mockup approved 20.11): one barcode, one of four answers.
//   green  – a halal certificate / logo is known for this product (Open Food Facts label, or marked by the person);
//   red    – the ingredients name something forbidden (pork, blood, alcohol as an ingredient);
//   yellow – something whose source decides (gelatin, E471 and friends, meat without a certificate, rennet…);
//   clean  – nothing forbidden or doubtful in the list, but no certificate: we never call it «халяль».
// The word lists are a starting point for an imam to review before launch. Ingredient lists come in many languages
// (shops in the Netherlands, Germany, Turkey…), so the words are given in Russian, English, Dutch, German, French and Turkish,
// and Open Food Facts' own language-free ingredient and additive tags are checked as well.
// Only the barcode number leaves the phone.
import { LANG, _t } from './i18n';
import { authMe } from './auth';
import { histPull, histPush } from './halalCloud';

export type Verdict = 'green' | 'red' | 'yellow' | 'clean' | 'unknown';
export type Level = 'red' | 'yellow';

export interface HProduct {
  code: string;
  n: string;
  brand?: string;
  img?: string;
  ing?: string;
  /** language-free tags from the database, used together with the text */
  tags?: string;
  adds?: string[];
  cats?: string[];
  /** the database says the pack carries a halal label */
  label: boolean;
  /** read from a photo of the pack, not from the database */
  photo?: boolean;
  /** the ingredient list came from the shared base (read by another person from a photo) */
  shared?: boolean;
  /** people who marked the halal sign in the shared base, and whether the owner approved it */
  signs?: number;
  approved?: boolean;
  /** the open database itself had the halal label (before the shared base was added) */
  offLabel?: boolean;
  t: number;
}

export type Mz = 'hanafi' | 'shafi' | 'maliki' | 'hanbali';
export interface Opts { mz: Mz; sea: boolean; e471: boolean }

export interface Found { id: string; level: Level }
export interface Check { verdict: Verdict; found: Found[] }

// The rules themselves live in plain JavaScript, shared with the server's link previews.
import { RULES, checkProduct, norm, rx, OFF_FIELDS, fromOff } from './halalRules.js';
export { RULES, checkProduct };

/** One regexp that marks the flagged words in the ingredient text, with their level. */
export function marksOf(found: Found[], o: Opts): { re: RegExp; level: (s: string) => Level } | null {
  const rules = RULES.filter((r) => r.re && found.some((f) => f.id === r.id) && (!r.only || r.only(o)));
  if (!rules.length) return null;
  try {
    const re = new RegExp(`(${rules.map((r) => r.re).join('|')})`, 'gi');
    const level = (s: string): Level => (rules.some((r) => r.level === 'red' && rx(r.re!).test(norm(s))) ? 'red' : 'yellow');
    return { re, level };
  } catch { return null; }
}

export const ruleName = (id: string) => ({
  pork: _t("Свинина"), blood: _t("Кровь"), alcohol: _t("Алкоголь"), gelatin: _t("Желатин"), meat: _t("Мясо без сертификата"),
  fat: _t("Животный жир"), e471: _t("E471 и похожие"), carmine: _t("E120 (кармин)"), shellac: _t("E904 (шеллак)"), bone: _t("E542 (костный фосфат)"),
  cysteine: _t("E920 (L-цистеин)"), rennet: _t("Сычужный фермент"), flavour: _t("Экстракт на спирту"), sea: _t("Морепродукты"),
} as Record<string, string>)[id] ?? id;

export const ruleWhy = (id: string) => ({
  pork: _t("Всё из свиньи: мясо, сало, бекон, жир и желатин."),
  blood: _t("Кровь и продукты из неё запрещены."),
  alcohol: _t("Вино, пиво, ром, коньяк или спирт в составе."),
  gelatin: _t("Желатин бывает свиной, говяжий или рыбный. Говяжий халяль только при забое по шариату."),
  meat: _t("Неизвестно, как забито животное."),
  fat: _t("Неизвестно, от какого животного и как забито."),
  e471: _t("E471, E472, E422, E570 делают из растительного или животного жира. По составу не понять."),
  carmine: _t("Краситель из насекомых, мнения учёных расходятся."),
  shellac: _t("Покрытие из выделений насекомых, мнения учёных расходятся."),
  bone: _t("Делают из костей животных."),
  cysteine: _t("Бывает из перьев, волос или синтетический."),
  rennet: _t("Фермент из желудка телёнка: важно, как забито животное. Микробный фермент без вопросов."),
  flavour: _t("Ароматизатор или экстракт на спирту, мнения учёных расходятся."),
  sea: _t("Морепродукты кроме рыбы: в ханафитском мазхабе нельзя, в других можно."),
} as Record<string, string>)[id] ?? '';

// ---------- options, history and own marks on this phone ----------

const OPT = 'lm.halal.opts', HIST = 'lm.halal.hist', MINE = 'lm.halal.mine';
const read = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

/** The scanner's own madhab choice (four schools; only seafood differs here), first taken from the profile. */
export function optsOf(madhab: 'hanafi' | 'shafi'): Opts {
  const o = read<Partial<Opts>>(OPT, {});
  const mz: Mz = o.mz && ['hanafi', 'shafi', 'maliki', 'hanbali'].includes(o.mz) ? o.mz : madhab;
  return { mz, sea: mz === 'hanafi', e471: o.e471 ?? true };
}
export const setOpts = (o: Pick<Opts, 'mz' | 'e471'>) => write(OPT, { mz: o.mz, e471: o.e471 });

export interface Hist { code: string; n: string; v: Verdict; why: string; t: number; p?: HProduct }
export const history = (): Hist[] => read<Hist[]>(HIST, []);
export function addHistory(h: Hist) {
  const list = [h, ...history().filter((x) => x.code !== h.code || x.code === '')].slice(0, 60);
  write(HIST, list);
  if (h.code && authMe()) void histPush(h);
}

/** Signed in: brings the list from other phones here and sends this phone's checks there. */
export async function syncHistory(): Promise<boolean> {
  if (!authMe()) return false;
  const cloud = await histPull();
  if (!cloud) return false;
  const local = history();
  const have = new Set(cloud.map((c) => c.code));
  const VS: Verdict[] = ['green', 'red', 'yellow', 'clean', 'unknown'];
  const merged: Hist[] = [...local];
  for (const c of cloud) {
    const i = merged.findIndex((x) => x.code === c.code);
    const v = (VS.includes(c.v as Verdict) ? c.v : 'unknown') as Verdict;
    if (i < 0) merged.push({ code: c.code, n: c.n, v, why: c.why, t: c.t });
    else if (c.t > merged[i].t + 1000) merged[i] = { ...merged[i], n: c.n || merged[i].n, v, why: c.why, t: c.t };
  }
  merged.sort((a, b) => b.t - a.t);
  write(HIST, merged.slice(0, 60));
  for (const h of local.filter((x) => x.code && !have.has(x.code)).slice(0, 30)) await histPush(h);
  return true;
}
export const clearHistory = () => write(HIST, []);

/** Products the person marked «на упаковке знак халяль»: green on this phone. */
export const mineHalal = (code: string) => Boolean(read<Record<string, number>>(MINE, {})[code]);
export function setMineHalal(code: string, on: boolean) {
  const m = read<Record<string, number>>(MINE, {});
  if (on) m[code] = Date.now(); else delete m[code];
  write(MINE, m);
}

// ---------- finding the product ----------

export type HLookup = { ok: true; p: HProduct } | { ok: false; why: 'none' | 'net' };

export async function findProduct(code: string, signal?: AbortSignal): Promise<HLookup> {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`, { signal });
    if (r.status === 404) return { ok: false, why: 'none' };
    if (!r.ok) return { ok: false, why: 'net' };
    const j = await r.json();
    const p = j && j.status !== 0 ? fromOff(code, j.product, LANG, _t("Товар без названия")) : null;
    return p ? { ok: true, p } : { ok: false, why: 'none' };
  } catch {
    return { ok: false, why: 'net' };
  }
}

/** The ready letter to a producer about an ingredient whose source is unclear. */
export function letterText(p: HProduct, found: Found[]): { subject: string; body: string } {
  const what = found.filter((f) => f.level === 'yellow').map((f) => ruleName(f.id)).join(', ');
  return {
    subject: _t("Вопрос о составе: {0}", p.n),
    body: _t("Здравствуйте!\n\nЯ покупаю ваш продукт «{0}» (штрихкод {1}). Подскажите, пожалуйста, из чего сделаны: {2}? Растительного они происхождения или животного, и если животного, то от какого животного и есть ли халяль-сертификат?\n\nСпасибо!", p.n, p.code || "—", what || _t("ингредиенты")),
  };
}
