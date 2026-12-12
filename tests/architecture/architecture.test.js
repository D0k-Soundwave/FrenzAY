// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-013, PLT-014, PLT-016, PLT-017, PLT-019, NFR-006, NFR-008.
// The rules that keep the app runnable by opening index.html from a folder:
// classic scripts only, nothing fetched, nothing loaded from the network,
// third-party code only as plain files in the vendor folder and never at
// start-up. These checks pass on an empty tree and bite as files are added.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { readdirSync, readFileSync, statSync, existsSync } = require('node:fs');

function walk(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = dir + '/' + name;
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}

// Lines of code with comments and the contents of string literals blanked,
// so that prose or message text mentioning a pattern does not trip a rule.
function codeLines(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') out += '\n'; i++; }
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      out += c;
      i++;
      while (i < n && src[i] !== c) {
        if (src[i] === '\\') i++;
        if (src[i] === '\n') out += '\n';
        i++;
      }
      out += c;
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out.split('\n');
}

const appScripts = walk('src', ['.js']);

const FORBIDDEN = [
  [/^\s*import\s*[\w{*'"]/, 'ES module import (classic scripts only: PLT-014)'],
  [/^\s*export\s+(default|function|const|let|var|class|\{|\*)/, 'ES module export (attach to App instead: PLT-014)'],
  [/\bimport\s*\(/, 'dynamic import() is refused from a folder (load on first use by script tag: PLT-014)'],
  [/\brequire\s*\(/, 'require() does not exist in the browser'],
  [/\bfetch\s*\(/, 'fetch() (no fetch of local files, no network calls: PLT-014, NFR-006)'],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest (no network calls: NFR-006)'],
  [/\bWebSocket\b|\bEventSource\b|\bsendBeacon\b/, 'network call (NFR-006)'],
  [/\bimportScripts\s*\(/, 'importScripts() of a file is refused from a folder (start workers from in-app text)'],
  [/\bWebAssembly\b/, 'WebAssembly needs an accepted decision record first'],
];

describe('app scripts are classic scripts that run from a folder', () => {
  it('use no modules, no fetch and no network calls', () => {
    const bad = [];
    for (const file of appScripts) {
      codeLines(readFileSync(file, 'utf8')).forEach((line, i) => {
        for (const [re, why] of FORBIDDEN) if (re.test(line)) bad.push(`${file}:${i + 1}: ${why}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('run in strict mode', () => {
    const bad = appScripts.filter((file) => !/^\s*['"]use strict['"];/m.test(readFileSync(file, 'utf8')));
    expect(bad).toEqual([]);
  });

  it('never hold a web address to load from', () => {
    // A web address inside a string is still a load waiting to happen.
    const bad = [];
    for (const file of appScripts) {
      if (file === 'src/identity.js') continue; // holds the site address as plain data
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        if (/['"`](https?:)?\/\/[a-z0-9]/i.test(line) && !/www\.w3\.org\/(2000\/svg|1999\/xhtml|1999\/xlink|1998\/Math)/.test(line)) {
          bad.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(bad).toEqual([]);
  });
});

describe('third-party files (PLT-019)', () => {
  it('live only in the vendor folder, as plain files', () => {
    // Anything under src must be ours: no copied-in packages.
    const strays = walk('src', ['.min.js', '.mjs', '.wasm', '.ts']).concat(
      existsSync('src/node_modules') ? ['src/node_modules'] : []);
    expect(strays).toEqual([]);
  });

  it('every vendor entry is listed in the notices file', () => {
    if (!existsSync('vendor')) return;
    const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
    const missing = readdirSync('vendor').filter((name) => !notices.includes(name));
    expect(missing).toEqual([]);
  });
});

describe('index.html', () => {
  const page = existsSync('index.html') ? readFileSync('index.html', 'utf8') : null;
  const tags = (re) => (page ? Array.from(page.matchAll(re), (m) => m[0]) : []);
  const attr = (tag, name) => {
    const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
    return m ? (m[2] !== undefined ? m[2] : m[3]) : null;
  };

  it.skipIf(!page)('loads only classic deferred script files, by relative path', () => {
    const bad = [];
    for (const tag of tags(/<script\b[^>]*>/gi)) {
      const src = attr(tag, 'src');
      if (src === null) bad.push(`inline script: ${tag}`);
      else if (/^([a-z]+:)?\/\//i.test(src) || src.startsWith('/')) bad.push(`not a relative path: ${src}`);
      else if (!existsSync(src.split(/[?#]/)[0])) bad.push(`file does not exist: ${src}`);
      if (/\btype\s*=\s*["']?module/i.test(tag)) bad.push(`module script: ${tag}`);
      if (!/\bdefer\b/i.test(tag)) bad.push(`script without defer: ${tag}`);
    }
    expect(bad).toEqual([]);
  });

  it.skipIf(!page)('loads no script twice', () => {
    const srcs = tags(/<script\b[^>]*>/gi).map((t) => attr(t, 'src')).filter(Boolean);
    expect(srcs.filter((s, i) => srcs.indexOf(s) !== i)).toEqual([]);
  });

  it.skipIf(!page)('loads nothing from the vendor folder at start-up (NFR-008, PLT-019)', () => {
    const refs = tags(/<(script|link)\b[^>]*>/gi).map((t) => attr(t, 'src') || attr(t, 'href') || '');
    expect(refs.filter((r) => /(^|\/)vendor\//.test(r))).toEqual([]);
  });

  it.skipIf(!page)('refers to nothing on the network', () => {
    const bad = [];
    for (const tag of tags(/<(link|img|audio|video|source|iframe|object|embed)\b[^>]*>/gi)) {
      const ref = attr(tag, 'href') || attr(tag, 'src');
      if (ref && (/^([a-z]+:)?\/\//i.test(ref) || ref.startsWith('/'))) bad.push(ref);
    }
    expect(bad).toEqual([]);
  });

  it.skipIf(!page)('has no inline event handlers', () => {
    expect(tags(/<[a-z][^>]*\son[a-z]+\s*=/gi)).toEqual([]);
  });
});
