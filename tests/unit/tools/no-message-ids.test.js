// SPDX-License-Identifier: GPL-3.0-or-later
// Committed files name dates, requirement ids and plain words, never the ids
// of the working notes that planned them (those notes are not part of the
// repository). This test fails if a working-note id, the three-letter prefix
// of either kind followed by a hyphen and a digit, appears in any file under
// src/, tests/, scripts/, shells/ or docs/ that is committed or about to be.
// Files git ignores or excludes on this machine are left out.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { spawnSync } = require('node:child_process');
const { readFileSync, existsSync } = require('node:fs');

const SCOPE = ['src/', 'tests/', 'scripts/', 'shells/', 'docs/'];
// Built from parts so this file does not match itself.
const ID = new RegExp('\\b(?:' + ['DS' + 'K', 'CO' + 'D'].join('|') + ')-\\d', 'g');

// Tracked files plus new files not yet added, leaving out ignored and
// locally excluded ones.
function listed() {
  const r = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('git ls-files failed: ' + r.stderr);
  return r.stdout.split('\0').filter(Boolean);
}

const inScope = (f) => SCOPE.some((d) => f.startsWith(d));

describe('no working-note ids in committed files', () => {
  const files = listed().filter(inScope).filter((f) => existsSync(f));

  it('finds the files to check', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.includes('tests/unit/tools/no-message-ids.test.js')).toBe(true);
  });

  it('the pattern catches an id and lets requirement ids through', () => {
    const sample = (s) => (s.match(ID) || []).length;
    expect(sample('see ' + 'DS' + 'K-493')).toBe(1);
    expect(sample('in ' + 'CO' + 'D-363')).toBe(1);
    expect(sample('EDT-020, UIX-016, NFR-009')).toBe(0);
  });

  it('no file under src, tests, scripts, shells or docs names one', () => {
    const found = [];
    for (const f of files) {
      const buf = readFileSync(f);
      if (buf.includes(0)) continue; // pictures and other binary files
      const lines = buf.toString('latin1').split('\n');
      lines.forEach((line, i) => {
        ID.lastIndex = 0;
        if (ID.test(line)) found.push(f + ':' + (i + 1));
      });
    }
    expect(found, found.slice(0, 20).join('\n')).toEqual([]);
  });
});
