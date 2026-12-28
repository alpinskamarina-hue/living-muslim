// «Ветки» (27.12.2026, mockup /mnt/project-files/safir-threads-find approved by Ильгиз): the rules shared by the page
// (src/components/SafirFind.tsx) and the server (api/_safir_find.js). Plain JS, types in safirFind.d.ts.
import { thLen, TH_MAX } from './safirThreads.js';
import { PRODUCTS, linkOf, productOf } from './safirGroupsRules.js';

/** What he looks for: the words of a person who asks, not of a preacher (checked on the live search 27.12.2026). */
export const FD_TOPICS = {
  namaz: { n: 'Намаз', q: { ru: ['подскажите приложение время намаза', 'хочу начать читать намаз подскажите', 'как не пропускать фаджр посоветуйте', 'как научиться читать намаз с чего начать'], en: ['prayer times app recommendation', 'struggling to pray fajr any tips', 'how do I learn to pray salah'] } },
  new: { n: 'Новые мусульмане', q: { ru: ['приняла ислам с чего начать подскажите', 'недавно принял ислам посоветуйте', 'хочу принять ислам вопрос'], en: ['new revert need advice muslim', 'just took my shahada where do I start', 'muslim reverts any advice for a beginner'] } },
  umrah: { n: 'Умра', q: { ru: ['еду в умру впервые что взять', 'первая умра посоветуйте', 'умра самостоятельно подскажите'], en: ['first umrah any tips', 'going for umrah what should I pack', 'umrah for the first time advice'] } },
  ramadan: { n: 'Рамадан', q: { ru: ['как подготовиться к Рамадану посоветуйте', 'первый Рамадан советы подскажите'], en: ['how do you prepare for Ramadan', 'first Ramadan any advice'] } },
  halal: { n: 'Халяль', q: { ru: ['подскажите халяль или нет состав', 'как проверить халяль продукты в магазине'], en: ['is this halal ingredients how do you check', 'halal scanner app recommendation'] } },
  quran: { n: 'Коран', q: { ru: ['хочу научиться читать Коран подскажите', 'посоветуйте приложение Коран', 'как выучить суру посоветуйте'], en: ['want to learn to read Quran any advice', 'Quran app recommendation', 'how do you memorize surah tips'] } },
  habits: { n: 'Привычки', q: { ru: ['как не бросить намаз и быть постоянным', 'мусульмане как бросить вредную привычку'], en: ['muslim how to stay consistent with deen', 'muslim how to build good habits advice'] } },
  nikah: { n: 'Никах', off: true, q: { ru: ['где познакомиться для никаха посоветуйте'], en: ['how to find a spouse halal way advice'] } },
};
export const FD_TOPIC_KEYS = Object.keys(FD_TOPICS);
export const FD_LANGS = ['ru', 'en'];
export const FD_WHY = [['off', 'Не по теме'], ['old', 'Старая'], ['dispute', 'Спор'], ['ad', 'Реклама']];
/** The rules with their defaults (cfg.fd). day = answers a day, link = with a link not more than 1 of N. */
export function fdCfg(c) {
  const list = (v, ok, def) => (Array.isArray(v) ? v.filter((x) => ok.includes(x)) : def);
  const num = (v, lo, hi, def) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : def);
  return {
    auto: c?.auto !== false, day: num(c?.day, 1, 10, 7), link: num(c?.link, 2, 5, 3),
    topics: list(c?.topics, FD_TOPIC_KEYS, FD_TOPIC_KEYS.filter((k) => !FD_TOPICS[k].off)),
    langs: list(c?.langs, FD_LANGS, FD_LANGS),
    own: (Array.isArray(c?.own) ? c.own : []).map((x) => fdOwn(x)).filter(Boolean).slice(0, 5),
  };
}
/** His own topic goes into a search query: words only. */
export const fdOwn = (t) => String(t || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/(^|\s)-+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Any address of a thread → {k, user, url}, or null. Post by post, without the words of the title. */
export function fdUrl(raw) {
  const m = /^https:\/\/(?:www\.)?threads\.(?:com|net)\/@([A-Za-z0-9._]{1,40})\/(?:post|video)\/([A-Za-z0-9_-]{9,14})(?:[/?#]|$)/.exec(String(raw || ''));
  return m ? { k: m[2], user: m[1].toLowerCase(), url: `https://www.threads.com/@${m[1]}/post/${m[2]}` } : null;
}
/** When it was written: the code of a post holds the time (checked against the real dates 27.12.2026). */
export function fdTime(k) {
  let n = 0n;
  for (const c of String(k).slice(0, 11)) { const i = ABC.indexOf(c); if (i < 0) return 0; n = n * 64n + BigInt(i); }
  return Number((n >> 23n) + 1314220021721n);
}

/** Services an answer may name: only those with their own page (its visits are counted). */
export const FD_SVC = PRODUCTS.filter((p) => p.path && !p.path.startsWith('/app/') && p.id !== 'tests');
/** The mark in the link → visits.utm. With a hyphen, so it is never taken for a post (s12) or for Башир (b…). */
export const fdMark = (code) => `v-${code}`;
export const fdLink = (x) => (productOf(x.svc) ? linkOf(x.svc, x.lang, fdMark(x.code)).replace('https://', '') : '');
/** The whole text that is copied. */
export const fdText = (reply, pitch, link) => [String(reply || '').trim(), ...(link ? [[String(pitch || '').trim(), link].filter(Boolean).join('\n')] : [])].filter(Boolean).join('\n\n');
export const fdLen = thLen;
export const FD_MAX = TH_MAX;
/** May one more answer have the link: not more than 1 of N, the first may. */
export const fdLinkOk = (all, linked, every) => linked + 1 <= Math.ceil((all + 1) / every);
