// The check of types takes a third of a build on Vercel, and there every minute costs money.
// A test link (preview) skips it: GitHub does the same check for free on every pull request (.github/workflows/types.yml).
// The site itself and every build on a computer still check, and stop on a mistake.
import { spawnSync } from 'node:child_process';

if (process.env.VERCEL === '1' && process.env.VERCEL_ENV === 'preview') {
  console.log('types: a test link, GitHub checks them on the pull request');
} else {
  process.exit(spawnSync('npx', ['tsc', '--noEmit'], { stdio: 'inherit' }).status ?? 1);
}
