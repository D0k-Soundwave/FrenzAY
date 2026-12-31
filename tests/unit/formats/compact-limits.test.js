// SPDX-License-Identifier: GPL-3.0-or-later
// A fault in the compact exporter ends in a clear failure, never a hang
// (compact-player-spec.md section 11): the song falls back to the stream
// form, and the reason says the exporter stopped on a fault. The test breaks
// the "note below C-1" check on purpose, in a copy of the exporter run in
// a child process with a time limit, so a hang fails this test instead of
// stopping the run. The .tap is asked of the compact reference by name
// (test-only form: every export plays the complete player, EXP-044).
// REQ: EXP-001, FMT-003.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const LIMIT_MS = 60000;   // [A: far more than the 1 to 2 s the build takes on this song]

// Runs the exporter with the note check moved three notes down, on a song
// with a note below C-1; prints what buildCompact and buildSpectrum gave.
const CHILD = `
const fs = require('fs');
process.chdir(${JSON.stringify(ROOT)});
const { load } = require('./tests/helpers/harness.js');
const { songWith } = require('./tests/helpers/compact-songs.js');
const App = load('src/formats/pt3.js');
for (const f of ['src/formats/stream.js', 'src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js',
  'src/players/compact-lite-bin.js']) load(f);
let src = fs.readFileSync('src/formats/compact.js', 'utf8');
const broken = src.replace('c.note < NOTE_BASE ||', 'c.note < NOTE_BASE - 3 ||');
if (broken === src) throw new Error('the check to break was not found');
new Function('window', broken)(window);
load('src/formats/spectrum.js');
const song = songWith(App.core, { A: { 0: { note: 22 } } });
const c = App.formats.buildCompact(song, { target: 'ZX128' });
const s = App.formats.buildSpectrum(song, { target: 'ZX128', form: 'compact' });
console.log('CHILD ' + JSON.stringify({ ok: c.ok, fault: c.fault, reasonId: c.reasonId, reason: c.reason, form: s.form, why: s.why }));
`;

describe('a fault in the compact exporter (section 11)', () => {
  it('with the note check broken on purpose, it ends in a clear failure, never a hang', () => {
    const r = spawnSync(process.execPath, ['-e', CHILD], { encoding: 'utf8', timeout: LIMIT_MS });
    expect(r.error && r.error.code, 'the exporter did not finish within ' + LIMIT_MS + ' ms').toBe(undefined);
    const line = (r.stdout || '').split(/\r?\n/).find((l) => l.startsWith('CHILD '));
    expect(typeof line, r.stderr).toBe('string');
    const got = JSON.parse(line.slice(6));
    expect(got.ok).toBe(false);
    expect(got.fault).toBe(true);
    expect(got.reasonId).toBe('differs');
    expect(got.reason).toMatch(/^the exporter stopped on a fault: /);
    // The export still works: the stream form plays every song exactly.
    expect(got.form).toBe('stream');
    expect(got.why).toBe('compact-cannot');
  });
});
