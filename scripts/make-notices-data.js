// SPDX-License-Identifier: GPL-3.0-or-later
// Makes the About screen's notices (docs/design/about.md section 2, roadmap
// M7.4) from THIRD_PARTY_NOTICES.md: src/ui/notices-data.js, which sets
// App.ui.notices = { components, thanks }.
//
// components: one for each row of the first table whose status is "In use",
// in the table's order: { name, author, licence, files, texts }. files: the
// paths the row names in backticks (a folder ending in / stands for every
// file inside it). texts: [{ file, text }], the licence texts among those
// files that are the row's own: a licence file (LICENSE, LICENCE, COPYING,
// OFL, ISC or MIT at the start of its name) is the row's when the kind of
// licence its words are (MIT, ISC or SIL OFL) is one the row names; a source
// file of ours named by the row (a port) gives the licence it quotes,
// indented, in its opening comment.
// thanks: the courtesy credits, as plain lines.
//
// Change THIRD_PARTY_NOTICES.md and run this again:
//   node scripts/make-notices-data.js
// tests/licence/notices-data.test.js fails when the data is stale.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SOURCE = path.join(ROOT, 'THIRD_PARTY_NOTICES.md');
const OUT_REL = 'src/ui/notices-data.js';
const OUT = path.join(ROOT, OUT_REL);

function splitRow(line) {
  const s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const out = [];
  let cur = '';
  let tick = false;
  for (const c of s) {
    if (c === '`') tick = !tick;
    if (c === '|' && !tick) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  out.push(cur.trim());
  return out;
}

const plain = (text) => text.replace(/`/g, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').trim();

// The rows of the first table: { name, author, licence, use, status }.
function rows(text) {
  const out = [];
  let head = null;
  for (const line of text.split(/\r?\n/)) {
    if (!/^\|/.test(line)) { if (head && out.length) break; continue; }
    const c = splitRow(line);
    if (/^[-: ]+$/.test(c[0])) continue;
    if (!head) { head = c.map((x) => x.toLowerCase()); continue; }
    const at = (name) => c[head.indexOf(name)] || '';
    out.push({ name: plain(at('component')), author: at('author'), licence: at('licence'), use: at('use'), status: plain(at('status')) });
  }
  return out;
}

// The kinds of licence a text is, or a row names.
function kindsOf(text) {
  const k = [];
  if (/\bMIT\b|Permission is hereby granted/.test(text)) k.push('MIT');
  if (/\bISC\b|Permission to use, copy, modify, and\/or distribute/.test(text)) k.push('ISC');
  if (/\bOFL\b|SIL Open Font License/i.test(text)) k.push('OFL');
  if (/\bLGPL\b|GNU Lesser General Public License/i.test(text)) k.push('LGPL');
  return k;
}
function licenceKind(text) {
  if (/^\s*GNU LESSER GENERAL PUBLIC LICENSE/.test(text)) return 'LGPL';
  if (/SIL Open Font License/i.test(text)) return 'OFL';
  if (/Permission to use, copy, modify, and\/or distribute/.test(text)) return 'ISC';
  if (/Permission is hereby granted/.test(text)) return 'MIT';
  return null;
}
const LICENCE_FILE = /^(LICEN[CS]E|COPYING|OFL|ISC|MIT)/i;

function filesIn(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return [rel];
  if (!fs.statSync(full).isDirectory()) return [rel];
  const out = [];
  for (const name of fs.readdirSync(full).sort()) out.push(...filesIn(rel.replace(/\/?$/, '/') + name));
  return out;
}

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

// The licence a source file quotes in its opening comment, indented: the
// lines "//   ..." and the empty comment lines between them.
function quotedLicence(rel) {
  const lines = [];
  for (const line of read(rel).split('\n')) {
    if (!/^\/\//.test(line)) break;
    lines.push(line);
  }
  const first = lines.findIndex((l) => /^\/\/ {3}\S/.test(l));
  if (first < 0) return '';
  const out = [];
  for (let i = first; i < lines.length; i++) {
    if (/^\/\/ {3}/.test(lines[i])) out.push(lines[i].replace(/^\/\/ {3}/, ''));
    else if (/^\/\/\s*$/.test(lines[i]) && i + 1 < lines.length && /^\/\/ {3}\S/.test(lines[i + 1])) out.push('');
    else break;
  }
  return out.join('\n') + '\n';
}

function component(row) {
  const named = (row.use.match(/`[^`]+`/g) || []).map((x) => x.slice(1, -1)).filter((x) => x.includes('/'));
  const files = [];
  named.forEach((rel) => filesIn(rel).forEach((f) => { if (!files.includes(f)) files.push(f); }));
  const kinds = kindsOf(row.licence + ' ' + row.use);
  const texts = [];
  files.forEach((f) => {
    const base = path.posix.basename(f);
    // a text in LICENSES/ named by the row is the row's when it is a kind
    // the row names (the LGPL of the ported ZXTune decoders)
    if ((f.startsWith('vendor/') && LICENCE_FILE.test(base)) || f.startsWith('LICENSES/')) {
      const text = read(f);
      if (kinds.includes(licenceKind(text))) texts.push({ file: f, text: text });
    } else if (f.startsWith('src/') && /\.js$/.test(f) && fs.existsSync(path.join(ROOT, f))) {
      const text = quotedLicence(f);
      if (text && kinds.includes(licenceKind(text))) texts.push({ file: f, text: text });
    }
  });
  return {
    name: row.name,
    author: plain(row.author.replace(/\s*\(https?:[^)]*\)/g, '')),
    licence: plain(row.licence),
    files: files,
    texts: texts
  };
}

// The courtesy credits: the list under that heading, as plain lines.
function thanks(text) {
  const out = [];
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^## /.test(line)) { inside = /^## Courtesy credits/.test(line); continue; }
    if (inside && /^- /.test(line)) out.push(plain(line.slice(2)));
  }
  return out;
}

function build(text) {
  const data = {
    components: rows(text).filter((r) => r.status === 'In use').map(component),
    thanks: thanks(text)
  };
  const out = '// SPDX-License-Identifier: GPL-3.0-or-later\n' +
    '// The About screen\'s notices: each component the app ships, with its licence\n' +
    '// texts, and the courtesy credits. Made from THIRD_PARTY_NOTICES.md by\n' +
    '// scripts/make-notices-data.js: change the words there, never only here.\n' +
    "'use strict';\n" +
    '(function () {\n  var App = window.App = window.App || {};\n  var ui = App.ui = App.ui || {};\n' +
    '  ui.notices = ' + JSON.stringify(data, null, 1).replace(/\n/g, '\n  ') + ';\n})();\n';
  return { text: out, data: data };
}

if (require.main === module) {
  const built = build(fs.readFileSync(SOURCE, 'utf8'));
  fs.writeFileSync(OUT, built.text);
  console.log('notices: ' + built.data.components.length + ' components, ' +
    built.data.components.reduce((n, c) => n + c.texts.length, 0) + ' licence texts, ' + built.data.thanks.length + ' credits');
}

module.exports = { build, rows, SOURCE, OUT, OUT_REL };
// REUSE-IgnoreEnd
