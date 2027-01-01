// «Работа», an application by letter (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs/mail/): the address the employer
// left in the ad for applications. It is often the work address of a person, so (GDPR, legitimate interest, only for what it was published for):
// - the open list of ads holds it only sealed (`ml` of a Job): robots that collect addresses get nothing, and we store no list of them;
// - it is opened for one ad at a time, for a signed-in person who has a letter ready (/api/ask op jobs, kind mail; limit jobs_mail);
// - it stops opening 30 days after the ad closes; names and phones are never taken;
// - an employer who asks is in STOP from then on (the privacy page says where to write). We send nothing to it ourselves:
//   the first letter always leaves from the person's own mail; the helper (api/_jobsAgent.js) only answers who wrote to the person's address here.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const DAY = 864e5;
/** sha256 (first 16 hex digits) of a lower-case address, or of «@host», whose owner asked not to be written to from here. */
const STOP = new Set([]);
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
// a test link may have no secret: the ads are open data, so a fixed word is enough there
const key = () => { const s = process.env.PUSH_SECRET || (process.env.VERCEL_ENV === 'production' ? '' : 'test link'); return s ? createHash('sha256').update(`jobs-mail:${s}`).digest() : null; };

/** The first good address in a field of an ad, or ''. Strict: it goes into a mailto: link. */
export function mailIn(v) {
  const m = String(v || '').slice(0, 300).split(/[\s,;]+/).map((x) => x.replace(/^mailto:/i, '').replace(/[.<>()]+$|^[<(]+/g, '')).find((x) => x.length < 90 && /^[a-z0-9][a-z0-9._+-]*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(x)) || '';
  return m && !/no-?reply/i.test(m) && !STOP.has(sha(m.toLowerCase())) && !STOP.has(sha(m.toLowerCase().replace(/^.*@/, '@'))) ? m : '';
}
/** address, the last second of the ad → what the list of ads may hold. */
export function seal(mail, ex, now = Date.now()) {
  const m = mailIn(mail), k = key();
  if (!m || !k) return '';
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv), till = Math.floor(((ex > 0 ? ex * 1000 : now + 30 * DAY) + 30 * DAY) / 1000);
  return Buffer.concat([iv, c.update(`${till}|${m}`, 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
}
/** The address, or '' when it is not ours, too old or its owner asked to stop. */
export function unseal(t, now = Date.now()) {
  const k = key();
  try {
    const b = Buffer.from(String(t || '').slice(0, 400), 'base64url'), d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(-16));
    const [till, m] = Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8').split('|');
    return Number(till) * 1000 > now ? mailIn(m) : '';
  } catch { return ''; }
}
