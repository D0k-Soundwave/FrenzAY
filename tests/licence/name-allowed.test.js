// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-009. The product name may change, so it lives in one identity file
// and in the few fixed-text files that file lists. This test fails if the
// name appears anywhere else in the app or its tooling, in any spelling or
// case, in a file's text or in a file or folder name.
// Scope: the app and its tooling. Planning documents are outside it; the
// rename tool rewrites them as an optional second step.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { readdirSync, readFileSync, statSync, existsSync } = require('node:fs');
const identity = require('../helpers/identity.js');

const IDENTITY_FILE = 'src/identity.js';
const SCAN_DIRS = ['src', 'tests', 'scripts', 'shells', '.github'];
const ROOT_DOCS = ['README.md', 'LICENSE.md', 'THIRD_PARTY_NOTICES.md'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'vendor', 'test-results', 'playwright-report']);
const TEXT = /\.(js|mjs|cjs|css|html|md|json|webmanifest|txt|yml|yaml|asm|svg)$|^\.git(ignore|attributes)$/;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Every word the identity file sets, matched in any case, with an optional
// hyphen, space or underscore where a lower-case letter meets a capital.
const words = [identity.name, identity.shortName, identity.packageName]
  .filter((w, i, all) => w && all.indexOf(w) === i);
const loose = (w) => w.split(/(?<=[a-z])(?=[A-Z])/).map(escape).join('[-_ ]?');
const anySpelling = () => new RegExp(words.map(loose).join('|'), 'gi');

const allowed = new Set([IDENTITY_FILE, ...identity.fixedTextFiles]);
const exactSpellings = new Set([identity.name, identity.shortName]);

function* walk(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = dir + '/' + name;
    if (statSync(p).isDirectory()) { yield { path: p, dir: true }; yield* walk(p); }
    else yield { path: p, dir: false };
  }
}

// The app and its tooling: the listed folders, plus the files at the top
// level other than loose documents.
function* scope() {
  for (const d of SCAN_DIRS) yield* walk(d);
  for (const name of readdirSync('.')) {
    if (statSync(name).isDirectory()) continue;
    if (name.endsWith('.md') && !ROOT_DOCS.includes(name)) continue;
    yield { path: name, dir: false };
  }
}

describe('product name (NFR-009)', () => {
  it('the identity file sets every field', () => {
    for (const key of ['name', 'shortName', 'packageName', 'fileExtension', 'webAddress']) {
      expect(typeof identity[key], key).toBe('string');
      expect(identity[key].length, key).toBeGreaterThan(0);
    }
    expect(identity.fileExtension.startsWith('.')).toBe(true);
    expect(identity.packageName).toBe(identity.packageName.toLowerCase());
    expect(Array.isArray(identity.fixedTextFiles)).toBe(true);
  });

  it('appears only in the identity file and the files it lists', () => {
    const bad = [];
    for (const entry of scope()) {
      if (anySpelling().test(entry.path)) bad.push(`${entry.path}: in the file or folder name`);
      if (entry.dir || allowed.has(entry.path) || !TEXT.test(entry.path.split('/').pop())) continue;
      readFileSync(entry.path, 'utf8').split('\n').forEach((line, i) => {
        for (const m of line.matchAll(anySpelling())) bad.push(`${entry.path}:${i + 1}: "${m[0]}"`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('is spelled exactly as the identity file has it wherever it is allowed', () => {
    const bad = [];
    for (const file of identity.fixedTextFiles) {
      if (!existsSync(file)) continue; // not every listed file exists yet
      const isPackageFile = /^package(-lock)?\.json$/.test(file);
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        // The identity file's other values (extension, web address, source
        // address) contain the name's letters and are written as set there.
        for (const v of [identity.sourceAddress, identity.webAddress, identity.fileExtension]) {
          if (v) line = line.split(v).join(' ');
        }
        for (const m of line.matchAll(anySpelling())) {
          const ok = exactSpellings.has(m[0]) || (isPackageFile && m[0] === identity.packageName);
          if (!ok) bad.push(`${file}:${i + 1}: "${m[0]}"`);
        }
      });
    }
    expect(bad).toEqual([]);
  });

  it('the package name in package.json is the one in the identity file', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.name).toBe(identity.packageName);
  });
});
