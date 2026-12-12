// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-002, NFR-004 (roadmap M7.4). The REUSE records: every committed
// file states its licence, either in a header of its own or in REUSE.toml, and
// every licence named has its text in LICENSES/ and is used by something.
// This is a plain check of the same rule the REUSE lint enforces, so a file
// added without a licence fails here, in `npm test`, before the lint runs.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');

// The records are a small, fixed shape of TOML: [[annotations]] tables whose
// values are strings or lists of strings. Read exactly that, nothing more.
function readRecords(text) {
  const records = [];
  let cur = null;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    if (line === '[[annotations]]') { cur = {}; records.push(cur); continue; }
    const m = line.match(/^([A-Za-z-]+)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2];
    while (value.startsWith('[') && !value.includes(']') ) value += ' ' + lines[++i].trim();
    if (value.startsWith('[')) {
      while (!/\]\s*$/.test(value)) value += ' ' + lines[++i].trim();
      value = [...value.matchAll(/"([^"]*)"/g)].map((x) => x[1]);
    } else {
      value = value.replace(/^"|"$/g, '');
    }
    if (cur) cur[m[1]] = value;
  }
  return records;
}

// REUSE.toml globs: ** crosses folders, * stays inside one.
function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else re += '.+?^${}()|[]'.includes(c) || c === String.fromCharCode(92) ? String.fromCharCode(92) + c : c;
  }
  return new RegExp('^' + re + '$');
}

const files = spawnSync('git', ['ls-files'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
const records = readRecords(fs.readFileSync('REUSE.toml', 'utf8'));
const rules = records.map((r) => ({ ...r, res: [].concat(r.path).map(globToRegExp) }));
const ids = (expr) => String(expr).split(/\s+(?:AND|OR|WITH)\s+/).map((s) => s.replace(/[()]/g, '').trim()).filter(Boolean);

function headerIds(file) {
  let text;
  try { text = fs.readFileSync(file, 'latin1').slice(0, 2000); } catch { return []; }
  // REUSE-IgnoreStart
  const m = text.match(/SPDX-License-Identifier:[ \t]*([A-Za-z0-9.+-]+)/);
  // REUSE-IgnoreEnd
  return m ? [m[1]] : [];
}

describe('REUSE records', () => {
  it('REUSE.toml is read: there are records, each with a path', () => {
    expect(rules.length > 5).toBe(true);
    expect(rules.every((r) => r.path && r.res.length > 0)).toBe(true);
  });

  it('every committed file has a header of its own or a record naming its licence', () => {
    const uncovered = files.filter((f) => {
      if (f === 'REUSE.toml' || f.startsWith('LICENSES/')) return false;
      if (headerIds(f).length) return false;
      return !rules.some((r) => r['SPDX-License-Identifier'] && r.res.some((re) => re.test(f)));
    });
    expect(uncovered).toEqual([]);
  });

  it('third-party files keep their own licence by an override record', () => {
    const third = ['vendor/vexflow/vexflow-bravura.js', 'vendor/fonts/inter/OFL.txt', 'tests/vendor/z80.js',
      'docs/specs/test-songs/pt3/moonlight.pt3', 'tests/golden/pt3/moonlight.pt3'];
    for (const f of third) {
      const r = rules.find((x) => x.precedence === 'override' && x.res.some((re) => re.test(f)));
      expect(!!r).toBe(true);
    }
  });

  it('every licence named by a header or a record has its text in LICENSES/', () => {
    const named = new Set();
    for (const f of files) headerIds(f).forEach((i) => named.add(i));
    for (const r of rules) if (r['SPDX-License-Identifier']) ids(r['SPDX-License-Identifier']).forEach((i) => named.add(i));
    const missing = [...named].filter((i) => !fs.existsSync('LICENSES/' + i + '.txt'));
    expect(missing).toEqual([]);
  });

  it('every text in LICENSES/ is used by something', () => {
    const named = new Set();
    for (const f of files) headerIds(f).forEach((i) => named.add(i));
    for (const r of rules) if (r['SPDX-License-Identifier']) ids(r['SPDX-License-Identifier']).forEach((i) => named.add(i));
    const unused = fs.readdirSync('LICENSES').map((n) => n.replace(/\.txt$/, '')).filter((i) => !named.has(i));
    expect(unused).toEqual([]);
  });

  it('the matcher: ** crosses folders, * does not', () => {
    expect(globToRegExp('docs/**').test('docs/a/b.md')).toBe(true);
    expect(globToRegExp('tests/fixtures/**/README.md').test('tests/fixtures/lha/README.md')).toBe(true);
    expect(globToRegExp('tests/golden/pt3/*.pt3').test('tests/golden/pt3/x/y.pt3')).toBe(false);
    expect(globToRegExp('tests/golden/pt3/*.pt3').test('tests/golden/pt3/y.pt3')).toBe(true);
  });
});
