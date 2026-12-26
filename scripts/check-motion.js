// Every time and curve on screen comes from the motion set (docs/redesign/10, E1):
// --t-* and --ease-* in web/src/kit/tokens.css, or T and EASE in web/src/kit/motion.ts.
// This fails when a screen writes its own.
const { readdirSync, readFileSync, statSync } = require('node:fs');
const { join, relative, sep } = require('node:path');

const ROOT = 'web/src';
const OWNERS = new Set(['kit/tokens.css', 'kit/motion.ts']);
const RULES = [
  [/(?<![\w-])\d+(?:\.\d+)?m?s\b(?![\w-])/g, 'a time in ms or s', /\.(svelte|css)$/],
  [/duration:\s*[1-9]/g, 'a numeric duration', /\.(svelte|ts)$/],
  [/\bms\(\s*\d/g, 'ms() with a number', /\.(svelte|ts)$/],
  [/cubic-bezier\(|easing:\s*'(ease|linear)/g, 'a curve', /\.(svelte|ts|css)$/],
];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else yield p;
  }
}

const problems = [];
for (const file of files(ROOT)) {
  const rel = relative(ROOT, file).split(sep).join('/');
  if (OWNERS.has(rel)) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const [re, what, only] of RULES) {
      if (!only.test(rel)) continue;
      // CSS times live in style blocks and style attributes; skip plain words like "16 steps".
      if (what === 'a time in ms or s' && !/(transition|animation|delay|duration)/.test(line)) continue;
      re.lastIndex = 0;
      if (re.test(line)) problems.push(`${rel}:${i + 1}: ${what}: ${line.trim()}`);
    }
  });
}

if (problems.length) {
  console.error(`FAIL: ${problems.length} hand-written motion value(s); use the motion set instead`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log('PASS: motion set only');
