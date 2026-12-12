// SPDX-License-Identifier: GPL-3.0-or-later
// The rename tool (NFR-009). Changes the product name in one step: it rewrites
// the identity file and the fixed-text files that file lists, and nothing
// else needs to change. Planning documents are an optional second step.
//
//   node scripts/rename.js --name NewName [--short New] [--package newname]
//                          [--ext .newname] [--web newname.example.org]
//                          [--docs] [--dry-run]
//
// --docs     also rewrite the planning documents under docs/
// --dry-run  show what would change and write nothing
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const IDENTITY_FILE = 'src/identity.js';
const DOC_TEXT = /\.(md|html|txt|py|json|css|js|svg)$/;
const FIELDS = ['name', 'shortName', 'packageName', 'fileExtension', 'webAddress'];

function readIdentity(root) {
  const src = fs.readFileSync(path.join(root, IDENTITY_FILE), 'utf8');
  const sandbox = {};
  new Function('window', src)(sandbox);
  return sandbox.App.identity;
}

function parseArgs(argv) {
  const out = { docs: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--docs') out.docs = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (['--name', '--short', '--package', '--ext', '--web'].includes(a)) {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      out[a.slice(2)] = argv[++i];
    } else throw new Error(`unknown option: ${a}`);
  }
  return out;
}

// Works out the new identity from the old one and the options given.
function nextIdentity(old, opts) {
  if (!opts.name || !/^[A-Za-z][A-Za-z0-9 _-]*$/.test(opts.name)) {
    throw new Error('--name is required: letters, digits, spaces, hyphens and underscores, starting with a letter');
  }
  const compact = opts.name.replace(/[^A-Za-z0-9]/g, '');
  const next = {
    name: opts.name,
    shortName: opts.short || opts.name,
    packageName: opts.package || compact.toLowerCase(),
    fileExtension: opts.ext || '.' + compact,
    webAddress: opts.web || old.webAddress.split(old.name).join(compact),
  };
  if (!next.fileExtension.startsWith('.')) next.fileExtension = '.' + next.fileExtension;
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(next.packageName)) {
    throw new Error('package name must be lower case letters, digits, dots, hyphens or underscores');
  }
  return next;
}

// Ordered old -> new pairs, longest old text first so that a longer value
// (the web address) is replaced before a shorter one it contains (the name).
function replacementPairs(old, next) {
  const pairs = [
    [old.webAddress, next.webAddress],
    [old.fileExtension, next.fileExtension],
    [old.name, next.name],
    [old.shortName, next.shortName],
    [old.packageName, next.packageName],
  ].filter(([a, b], i, all) => a && a !== b && all.findIndex((p) => p[0] === a) === i);
  if (pairs.length === 0) return pairs;
  // Values that stay as they are (the extension, web address, package name and
  // source address) are matched too, so a changed name inside them is not
  // rewritten.
  const kept = [old.webAddress, old.fileExtension, old.packageName, old.sourceAddress]
    .filter((v) => v && !pairs.some((p) => p[0] === v));
  for (const v of kept) pairs.push([v, v]);
  return pairs.sort((x, y) => y[0].length - x[0].length);
}

// Replaces every old value in one pass, so a new value is never re-replaced.
function renameText(text, pairs) {
  if (pairs.length === 0) return text;
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const map = new Map(pairs);
  const re = new RegExp(pairs.map(([a]) => escape(a)).join('|'), 'g');
  return text.replace(re, (m) => map.get(m));
}

// Rewrites the identity file's own text: the five values, and the old
// extension is added to oldFileExtensions so files saved earlier still show
// in file pickers.
function renameIdentitySource(src, old, next) {
  let out = src;
  for (const key of FIELDS) {
    const re = new RegExp(`(\\b${key}:\\s*')[^']*(')`);
    if (!re.test(out)) throw new Error(`identity file: cannot find ${key}`);
    out = out.replace(re, (m, a, b) => a + next[key] + b);
  }
  // The sound file's extension, where the identity file has one, follows
  // the project file's (its mark inside is neutral and stays).
  out = out.replace(/(\bsoundFileExtension:\s*')[^']*(')/, (m, a, b) => a + next.fileExtension + 'sounds' + b);
  if (old.fileExtension !== next.fileExtension) {
    const olds = Array.from(new Set([...(old.oldFileExtensions || []), old.fileExtension]))
      .filter((e) => e !== next.fileExtension);
    const re = /(\boldFileExtensions:\s*Object\.freeze\(\[)[^\]]*(\]\))/;
    if (!re.test(out)) throw new Error('identity file: cannot find oldFileExtensions');
    out = out.replace(re, (m, a, b) => a + olds.map((e) => `'${e}'`).join(', ') + b);
  }
  return out;
}

function* walkDocs(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) yield* walkDocs(p);
    else if (DOC_TEXT.test(name)) yield p;
  }
}

function main(argv) {
  const opts = parseArgs(argv);
  const old = readIdentity(ROOT);
  const next = nextIdentity(old, opts);
  const pairs = replacementPairs(old, next);
  const changed = [];

  const write = (rel, text) => {
    changed.push(rel);
    if (!opts.dryRun) fs.writeFileSync(path.join(ROOT, rel), text);
  };

  const idSrc = fs.readFileSync(path.join(ROOT, IDENTITY_FILE), 'utf8');
  const idNext = renameIdentitySource(idSrc, old, next);
  if (idNext !== idSrc) write(IDENTITY_FILE, idNext);

  const files = [...old.fixedTextFiles];
  if (opts.docs && fs.existsSync(path.join(ROOT, 'docs'))) {
    for (const p of walkDocs(path.join(ROOT, 'docs'))) files.push(path.relative(ROOT, p).split(path.sep).join('/'));
  }
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const text = fs.readFileSync(abs, 'utf8');
    const out = renameText(text, pairs);
    if (out !== text) write(rel, out);
  }

  console.log(`${opts.dryRun ? 'Would change' : 'Changed'} ${changed.length} file(s):`);
  for (const f of changed) console.log('  ' + f);
  for (const [a, b] of pairs) console.log(`  ${a} -> ${b}`);
  if (!opts.docs) console.log('Planning documents were left alone. Add --docs to rewrite them too.');
  console.log('Now run: npm test');
}

module.exports = { parseArgs, nextIdentity, replacementPairs, renameText, renameIdentitySource };

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (e) { console.error('rename: ' + e.message); process.exit(1); }
}
