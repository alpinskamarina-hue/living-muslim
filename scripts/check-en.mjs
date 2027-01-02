// No Russian in the English app: every phrase in _t("…") and _tj("…") must have its English in src/en.ts
// (a missing one is shown in Russian), with the same {0}, {1}… and no Russian letters in it.
// Runs in `npm run build`. On Vercel it only warns, like check-guide.mjs.
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';

const RU = /[А-Яа-яЁё]/;
const parse = (f) => ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const holes = (s) => (s.match(/\{\d+\}/g) || []).sort().join();

const EN = new Map();
const bad = [];
(function walk(n) {
  if (ts.isPropertyAssignment(n) && ts.isStringLiteralLike(n.name) && ts.isStringLiteralLike(n.initializer)) {
    const ru = n.name.text, en = n.initializer.text;
    EN.set(ru, en);
    if (RU.test(en)) bad.push(`src/en.ts: Russian letters in the English of «${ru}»`);
    if (holes(ru) !== holes(en)) bad.push(`src/en.ts: {0}, {1}… differ in «${ru}»`);
  }
  ts.forEachChild(n, walk);
})(parse('src/en.ts'));

for (const name of readdirSync('src', { recursive: true })) {
  const f = `src/${name}`;
  if (!/\.tsx?$/.test(f) || f === 'src/en.ts' || f.endsWith('.d.ts')) continue;
  const sf = parse(f);
  // The phrase itself, or both sides of `cond ? 'a' : 'b'`.
  const phrase = (a) => {
    if (ts.isParenthesizedExpression(a)) return phrase(a.expression);
    if (ts.isConditionalExpression(a)) return phrase(a.whenTrue).concat(phrase(a.whenFalse));
    return ts.isStringLiteralLike(a) ? [a] : [];
  };
  (function walk(n) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && /^_tj?$/.test(n.expression.text) && n.arguments[0]) {
      for (const a of phrase(n.arguments[0])) {
        const s = a.text.trim();
        if (RU.test(s) && !EN.has(s)) bad.push(`${f}:${sf.getLineAndCharacterOfPosition(a.getStart(sf)).line + 1} no English for «${s}»`);
      }
    }
    ts.forEachChild(n, walk);
  })(sf);
}

// «Сира»: the list of episodes is translated as a whole (src/sira.ts), and every open episode has its English in src/siraEn/<n>.json.
for (const [, t, a, w] of readFileSync('src/sira.ts', 'utf8').matchAll(/\{ n: \d+, title: '([^']+)', about: '([^']+)', min: '[^']+', when: '([^']+)' \}/g)) for (const s of [t, a, w]) if (!EN.has(s)) bad.push(`src/sira.ts: no English for «${s}»`);
for (const n of Object.keys(JSON.parse(readFileSync('src/siraOpen.json', 'utf8')))) {
  let j; try { j = JSON.parse(readFileSync(`src/siraEn/${n}.json`, 'utf8')); } catch { bad.push(`src/siraEn/${n}.json: the English of this episode of «Сира» is missing`); continue; }
  for (const s of [...Object.values(j.m), ...j.read]) if (RU.test(s)) bad.push(`src/siraEn/${n}.json: Russian letters in «${s}»`);
}

if (bad.length) {
  console.error(`check-en:\n${bad.slice(0, 40).map((x) => `  ${x.slice(0, 200)}`).join('\n')}${bad.length > 40 ? `\n  … and ${bad.length - 40} more` : ''}\nAdd the English to src/en.ts: "русский текст": "English text".`);
  if (!process.env.VERCEL) process.exit(1);
} else console.log(`check-en: ok, ${EN.size} phrases`);
