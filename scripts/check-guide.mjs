// Марьям and Юсуф must know every new thing the moment it is on the site (27.12.2026, Ильгиз). Two checks before the build:
//  1. every «button» named in what they know (api/_appguide.js, api/_svcguide.js, api/_whatsnew.js) exists in the app:
//     a renamed or removed button is caught here, not by a person who cannot find it;
//  2. when a change adds or removes words people see, their knowledge must change too. Nothing for them to know
//     (a typo, an error text, a repair)? Say so in the commit message on its own line: «Guide: nothing new».
// Rooms of the team (Штаб) do not count. On Vercel only a warning: two approved changes together must not stop a release.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { APP_GUIDE, CLOSED, SUGGEST } from '../api/_appguide.js';
import { NEWS } from '../api/_whatsnew.js';

const KNOW = ['api/_appguide.js', 'api/_svcguide.js', 'api/_whatsnew.js'];
/** Examples and quotations in the guides that are not on any screen. */
const NOT_SCREENS = ['сформирована', 'цели-мечты', 'это платно?', 'будет ли платным', 'успей', 'Собрать вещи', '10 слов после Иши', '1 страница после Фаджра', 'куда дать', 'запиши идею', 'Транскрипция: вкл/выкл', 'Я недавно принял(а) ислам', 'знак халяль / есть сертификат', 'Одна поездка, один путь: от намерения до возвращения'];
const HQ = /^(Admin|Agent|Hq|Hakim|Khabar|Khazin|Kutubi|Muallim|MyTasks|NeedYou|Nk[A-Z]|NikahGrow|Owner|Rashid|Safir|Task|Team|Desk\.|DeskFiles|SvcSpecs)/;

export const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The «names» in a text; whole sentences (examples of speech, hadith) are not names of buttons. */
export const names = (t) => [...new Set([...t.matchAll(/«([^«»]+)»/g)].map((m) => m[1]))].filter((x) => x.length <= 60 && !/[.…]\s/.test(x) && !x.includes('\n'));
/** The words people see in a source file. */
export const words = (src) => new Set([...src.matchAll(/_tj?\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]));
/** Is this file a screen of the people (not of the team)? */
export const peoples = (f) => /^src\/.*\.tsx?$/.test(f) && f !== 'src/en.ts' && !HQ.test(f.split('/').pop());

function missing() {
  let hay = '';
  for (const d of ['src', 'landing', 'public']) for (const f of readdirSync(d, { recursive: true })) if (/\.(tsx?|m?js|html)$/.test(f) && f !== 'en.ts') hay += ` ${norm(readFileSync(`${d}/${f}`, 'utf8'))} `;
  const skip = new Set(NOT_SCREENS.map(norm));
  const svc = readFileSync('api/_svcguide.js', 'utf8').replace(/^\s*\/\/.*$/gm, '');
  return names([APP_GUIDE, CLOSED, SUGGEST, svc, ...NEWS.map((n) => n.t)].join('\n')).filter((x) => norm(x) && !skip.has(norm(x)) && !hay.includes(norm(x)));
}

const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }); } catch { return null; } };

/** New and removed words on the people's screens since main, when their knowledge did not change. */
function forgotten() {
  const base = git('merge-base', `origin/${process.env.GITHUB_BASE_REF || 'main'}`, 'HEAD')?.trim();
  if (!base) return null;
  const files = [...(git('diff', '--name-only', '--no-renames', base) || '').split('\n'), ...(git('ls-files', '--others', '--exclude-standard') || '').split('\n')].filter(Boolean);
  if (files.some((f) => KNOW.includes(f))) return [];
  if (process.env.GUIDE_OK || /^guide: nothing new/im.test(git('log', `${base}..HEAD`, '--format=%B') || '')) return [];
  const was = new Set(), is = new Set();
  for (const f of files.filter(peoples)) {
    words(git('show', `${base}:${f}`) || '').forEach((w) => was.add(w));
    let now = ''; try { now = readFileSync(f, 'utf8'); } catch { /* the file is gone */ }
    words(now).forEach((w) => is.add(w));
  }
  return [...[...is].filter((w) => !was.has(w)).map((w) => `+ ${w}`), ...[...was].filter((w) => !is.has(w)).map((w) => `- ${w}`)];
}

if (process.argv[1]?.endsWith('check-guide.mjs')) {
  const bad = [];
  const m = missing();
  if (m.length) bad.push(`Марьям and Юсуф name buttons that are not in the app:\n${m.map((x) => `  «${x}»`).join('\n')}\nCorrect them in ${KNOW.join(', ')} (an example of speech goes into NOT_SCREENS in scripts/check-guide.mjs).`);
  const wrong = NEWS.filter((n, i) => !/^\d{4}-\d\d-\d\d$/.test(n.at) || !n.t || (n.who && !['sisters', 'closed'].includes(n.who)) || (i && n.at > NEWS[i - 1].at));
  if (wrong.length) bad.push(`api/_whatsnew.js: newest first, with a date and a known «who»:\n${wrong.map((n) => `  ${n.at} ${n.t}`).join('\n')}`);
  const f = process.env.VERCEL ? null : forgotten();
  if (f?.length) bad.push(`The words on the screens changed, but Марьям and Юсуф do not know about it:\n${f.slice(0, 12).map((x) => `  ${x.slice(0, 110)}`).join('\n')}${f.length > 12 ? `\n  … and ${f.length - 12} more` : ''}\nAdd one line on top of NEWS in api/_whatsnew.js (what it is, the exact taps, who sees it) and correct the section in api/_appguide.js or api/_svcguide.js.\nNothing for them to know? Put a line «Guide: nothing new» into the commit message (before the commit: GUIDE_OK=1 npm run build).`);
  if (bad.length) {
    console.error(`check-guide:\n${bad.join('\n\n')}`);
    if (!process.env.VERCEL) process.exit(1);
  } else console.log(`check-guide: ok, ${NEWS.length} news${f === null ? ' (the comparison with main was skipped)' : ''}`);
}
