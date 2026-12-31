// A new paid service must be under the eye of Хазин the day it appears (31.12.2026, Ильгиз). The build stops when the
// server or the app uses a key or an API address that no line of src/kzservices.js owns. The rule: CLAUDE.md.
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SERVICES, NOT_PAID } from '../src/kzservices.js';

// names of the environment that are settings, not keys of a service
const SETTINGS = /^(VERCEL|VERCEL_(ENV|GIT_.*|URL)|NODE_ENV|CI|BASE_URL|DEV|PROD|MODE|SINGLE|TG_CHAT_ID|INVEST_NOTIFY|FFMPEG_PATH|GUIDE_OK|PAYLOAD|GITHUB_BASE_REF|(AW|BLOG|SAFIR|SHOTS|LM)_(CHANNEL|STRICT|WAIT|OUT|PREVIEW|VOICES_FILE|TEST_HOST|ONLY|SITE|DIST|DB)|LM_.*)$/;
/** The names of the environment a source reads. */
export const envs = (src) => [...new Set([
  ...[...src.matchAll(/(?:process\.env|import\.meta\.env|\benv)\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]),
  ...[...src.matchAll(/(?:process\.env|\benv)\[\s*['"`]([A-Z][A-Z0-9_]+)['"`]\s*\]/g)].map((m) => m[1]),
  ...[...src.matchAll(/\{([^{}]+)\}\s*=\s*process\.env/g)].flatMap((m) => m[1].split(',').map((x) => x.split(/[:=]/)[0].trim())).filter((x) => /^[A-Z][A-Z0-9_]+$/.test(x)),
])];
/** API addresses in a source: api.…, …api…, graph.…, rtc.… (news sites and links are not services). */
export const hosts = (src) => [...new Set([...src.matchAll(/(?:https|wss):\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/g)].map((m) => m[1]))].filter((h) => /^(graph|rtc)\.|api|gateway/.test(h));

export function unknown(files) {
  const okEnv = new Set([...SERVICES.flatMap((s) => s.env || []), ...Object.keys(NOT_PAID.env)]);
  const okHost = new Set([...SERVICES.flatMap((s) => s.hosts || []), ...Object.keys(NOT_PAID.hosts)]);
  const bad = [];
  for (const [f, src] of files) {
    for (const e of envs(src)) if (!okEnv.has(e) && !SETTINGS.test(e)) bad.push(`${f}: key ${e}`);
    for (const h of hosts(src)) if (!okHost.has(h)) bad.push(`${f}: address ${h}`);
  }
  return bad;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const files = ['api', 'src'].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.(m?js|tsx?)$/.test(f) && !/\.d\.ts$/.test(f)).map((f) => [`${d}/${f}`, readFileSync(`${d}/${f}`, 'utf8')]));
  const keys = SERVICES.map((s) => s.k);
  const twice = keys.filter((k, i) => keys.indexOf(k) !== i);
  const bad = [...unknown(files), ...twice.map((k) => `src/kzservices.js: ${k} is there twice`)];
  if (bad.length) {
    console.error(`check-services: Хазин does not know these services:\n  ${bad.join('\n  ')}\nAdd a line to SERVICES in src/kzservices.js (price, next charge, mail) or, if it is free for good, to NOT_PAID with the reason. The rule: CLAUDE.md, «A new service goes to Хазин».`);
    process.exit(1);
  }
  console.log(`check-services: ${SERVICES.length} services, ${files.length} files ok`);
}
