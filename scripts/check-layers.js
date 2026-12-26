#!/usr/bin/env node
/* Checks the layer rules of docs/redesign/08-architecture-and-growth.md
   ("Keeping the lines in place") by reading the import lines under web/src.
   No dependency: imports are found with a regular expression, which is
   enough for this codebase's one-import-per-statement style.

   Exceptions that exist today are listed by name below, so the check passes
   on day one; each later step removes one. An exception that no longer
   matches anything is reported too, so the list cannot go stale. */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
/** Another source folder can be given, to try the rules on a small example tree. Exceptions are then not checked for staleness. */
const custom = process.argv[2];
const src = custom ? path.resolve(custom) : path.join(root, 'web', 'src');

/** Which top folders each layer may import from. Files directly in web/src (App.svelte, main.ts) may import anything. */
const MAY_USE = {
  core: ['core'],
  platform: ['platform', 'core'],
  kit: ['kit'],
  state: ['state', 'core', 'kit', 'platform'],
  workspaces: ['workspaces', 'core', 'kit', 'state', 'platform'],
  shell: ['shell', 'core', 'kit', 'state', 'workspaces', 'platform'],
  learn: ['learn', 'core', 'kit', 'platform'],
  // The home page shows the saved song and how far Learn has got, so it may read both.
  home: ['home', 'core', 'kit', 'state', 'workspaces', 'platform', 'learn'],
  // The private metrics page (TASK-012): it reads the numbers and follows night mode.
  metrics: ['metrics', 'core', 'kit', 'state', 'platform'],
  dev: null, // developer pages may use anything
};

/** Packages a layer may import (besides type-only imports, which are always allowed). */
const PACKAGES = {
  core: [],
  platform: ['@strudel/core', '@strudel/mini', '@strudel/tonal', '@strudel/webaudio', 'superdough', 'acorn'],
  kit: ['svelte'],
};

const BROWSER = /\b(window|document|navigator|indexedDB|localStorage|sessionStorage|BroadcastChannel|location|history)\b/;

/** Known exceptions, by file (relative to web/src) and rule. Remove a line when its step lands. */
const EXCEPTIONS = [
  // None. Studio and Learn share the session (core/session.ts) and the Strudel engine.
];

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|svelte)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Removes comments, so a word in a comment is not taken for code. Strings that contain // are kept. */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

function layerOf(file) {
  const rel = path.relative(src, file).split(path.sep);
  return rel.length > 1 ? rel[0] : null;
}

const problems = [];
const used = new Set();

function report(file, rule, detail, message) {
  const rel = path.relative(src, file).split(path.sep).join('/');
  const ex = EXCEPTIONS.find((x) => x.file === rel && x.rule === rule && x.detail === detail);
  if (ex) {
    used.add(ex);
    return;
  }
  problems.push(`${rel}: ${message}`);
}

const files = walk(src);
for (const file of files) {
  const layer = layerOf(file);
  if (!layer || !(layer in MAY_USE)) continue;
  const allowed = MAY_USE[layer];
  const raw = fs.readFileSync(file, 'utf8');
  const code = stripComments(raw);

  const imports = [...code.matchAll(/^\s*(import|export)\s+(type\s+)?([^;]*?)\s+from\s+['"]([^'"]+)['"]/gm)]
    .map((m) => ({ typeOnly: !!m[2], spec: m[4] }))
    .concat([...code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => ({ typeOnly: false, spec: m[1], dynamic: true })))
    .concat([...code.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)].map((m) => ({ typeOnly: false, spec: m[1] })));

  for (const imp of imports) {
    if (imp.spec.startsWith('.')) {
      if (!allowed) continue;
      const target = path.resolve(path.dirname(file), imp.spec);
      const to = layerOf(target);
      if (to && !allowed.includes(to)) report(file, 'import', to, `${layer} may not import from ${to} (${imp.spec})`);
      if (!to) report(file, 'import', 'root', `${layer} may not import from the app root (${imp.spec})`);
    } else if (!imp.typeOnly && layer in PACKAGES) {
      // Only packages listed in PACKAGES may be imported as values.
      if (imp.dynamic && /typeof\s+import\(|import\(['"][^'"]+['"]\)\./.test(code)) continue;
      const pkg = imp.spec.startsWith('@') ? imp.spec.split('/').slice(0, 2).join('/') : imp.spec.split('/')[0];
      if (!PACKAGES[layer].includes(pkg)) report(file, 'package', pkg, `${layer} may not import the package "${pkg}" as a value`);
    }
  }

  // Words inside quotes (import paths, labels) cannot reach the browser, so they are left out of this test.
  const names = code.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''");
  if (layer === 'core' && BROWSER.test(names)) {
    const word = names.match(BROWSER)[1];
    report(file, 'browser', word, `core names the browser ("${word}"); that belongs in web/src/platform`);
  }
}

for (const ex of custom ? [] : EXCEPTIONS) {
  if (!used.has(ex)) problems.push(`stale exception: ${ex.file} ${ex.rule} ${ex.detail} no longer matches; remove it from scripts/check-layers.js`);
}

if (problems.length) {
  console.error(`FAIL: layer rules (${problems.length})`);
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}
console.log(`PASS: layer rules hold; files=${files.length}; exceptions=${EXCEPTIONS.length}`);
