#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

function fail(message) {
  throw new Error(message);
}

let entryCount = 0;

function isSensitiveName(name) {
  const lower = name.toLowerCase();
  const blockedNames = new Set([
    '.git', '.github', 'docs', 'tests', 'scripts', 'node_modules',
    'test-results', 'playwright-report', 'agents.md', 'readme.md',
    'package.json', 'package-lock.json', 'vite.config.mts', 'vitest.config.mts',
    'playwright.config.js', '.env', '.dev.vars'
  ]);
  return blockedNames.has(lower) ||
    /^\.env(?:\.|$)/i.test(name) ||
    /^\.dev\.vars(?:\.|$)/i.test(name) ||
    /\.(?:key|pem|p12|pfx|secret|credentials)$/i.test(name);
}

function walk(directory, relative = '') {
  const entries = fs.readdirSync(directory, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
  const files = [];
  for (const entry of entries) {
    entryCount += 1;
    const nextRelative = relative ? path.join(relative, entry.name) : entry.name;
    const nextPath = path.join(directory, entry.name);
    if (isSensitiveName(entry.name)) fail(`blocked public asset path: ${nextRelative}`);
    const stat = fs.lstatSync(nextPath);
    if (stat.isSymbolicLink()) fail(`symlink is not allowed under public assets: ${nextRelative}`);
    if (stat.isDirectory()) files.push(...walk(nextPath, nextRelative));
    else if (stat.isFile()) files.push({path: nextRelative.replace(/\\/g, '/'), bytes: stat.size});
    else fail(`unsupported filesystem entry under public assets: ${nextRelative}`);
  }
  return files;
}

try {
  if (!fs.existsSync(path.resolve(root, 'dist'))) fail('dist/ does not exist: run npm run build first');
  const roots = ['./dist'];
  for (const dir of roots) {
    entryCount = 0;
    const publicRoot = path.resolve(root, dir);
    if (fs.realpathSync(publicRoot) !== publicRoot) fail(`${dir} resolves unexpectedly`);
    const files = walk(publicRoot);
    const bytes = files.reduce((total, file) => total + file.bytes, 0);
    console.log(`PASS: public boundary valid; root=${dir.slice(2)}; files=${files.length}; entries=${entryCount}; bytes=${bytes}`);
    if (process.argv.includes('--list')) files.forEach((file) => console.log(file.path));
  }
} catch (error) {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
}
