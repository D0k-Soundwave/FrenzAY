// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-020 (CNV-006 withdrawn). Copy a whole song is taken out of the app:
// no Start card, no command, no dialog, nothing that loads it at start-up or
// on first use. Its analysis code (src/conversion/copy-song.js), its unit
// tests and its measuring scripts stay in the repository, switched off.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { readFileSync, readdirSync, existsSync, statSync } = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');

function filesUnder(dir) {
  const out = [];
  for (const name of readdirSync(path.join(ROOT, dir))) {
    const rel = dir + '/' + name;
    if (statSync(path.join(ROOT, rel)).isDirectory()) out.push(...filesUnder(rel));
    else out.push(rel);
  }
  return out;
}

// The kept, switched-off files: the analysis and the words of its report.
const KEPT = ['src/conversion/copy-song.js', 'src/ui/strings-copysong-en.js'];

describe('Copy a whole song is out of the app (NOT-020)', () => {
  it('index.html loads none of it', () => {
    const html = read('index.html');
    expect(/copy-song|copysong/i.test(html)).toBe(false);
  });

  it('no load group loads it on first use', () => {
    const app = read('src/app.js');
    expect(/copy-song|copysong|copySong/i.test(app)).toBe(false);
  });

  it('no app file starts it, shows it or offers it', () => {
    const bad = [];
    for (const f of filesUnder('src').concat(['src/start.js'])) {
      if (KEPT.includes(f) || f.endsWith('registry-data.js') || !/\.(js|css|html)$/.test(f)) continue;
      const text = read(f);
      if (/copySong|showCopySong|start\.copysong|copysong\.dialog|\bcopysong[.-]/.test(text)) bad.push(f);
    }
    expect(bad).toEqual([]);
  });

  it('the dialog, its model and its styles are gone', () => {
    for (const f of ['src/ui/copy-song.js', 'src/ui/copy-song-model.js', 'src/ui/copy-song.css', 'src/ui/strings-copysong-dialog-en.js'])
      expect(existsSync(path.join(ROOT, f)), f).toBe(false);
  });

  it('its browser tests are gone (a test may still check that the Start card is absent)', () => {
    const specs = filesUnder('tests/e2e').filter((f) => /copy-song/.test(f) || /start-copysong-go|dialog.copysong|copysong-[a-z]|copySong/.test(read(f)));
    expect(specs).toEqual([]);
  });

  it('the analysis, its unit tests and its measuring scripts are kept', () => {
    for (const f of ['src/conversion/copy-song.js', 'tests/unit/conversion/copy-song.test.js', 'scripts/benchmark-copy-song.js'])
      expect(existsSync(path.join(ROOT, f)), f).toBe(true);
  });
});
