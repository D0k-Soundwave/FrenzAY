// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-032. Check my song and the buzz that plays once
// (docs/specs/one-shot-buzz-spec.md 2.3 and 2.7): a one-shot buzz is
// counted at the level it really plays, the ramp's mean inside it and the
// level its shape holds after it, not as level 15 on every frame; a
// one-shot longer than the longest the song's machine plays is named.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/optimise/check.js');
load('src/optimise/balance.js');
const core = App.core;
const optimise = App.optimise;

const LITE = { volume: 'DCBA9|8' };
// One block of 16 rows, 3 frames a row (48 frames, about a second): the
// Tune, the Chords and the Bass each hold one note all through at full level.
function songWith(tuneSound, machine, name) {
  const s = core.createSong({ rows: 16, target: { machine: machine || 'ZX128' } });
  s.speed = 3;
  s.patterns[0].parts = { tune: [{ row: 0, length: 16, note: 60 }], chords: [{ row: 0, length: 16, note: 64 }], bass: [{ row: 0, length: 16, note: 36 }] };
  s.partSounds = { tune: { id: 'mine', name: name || 'Mine', sound: tuneSound }, chords: { id: 'pad', name: 'Pad', sound: { volume: 'F' } }, bass: { id: 'bass', name: 'Bass', sound: { volume: 'F' } } };
  require('../../helpers/song-held.js').held(global.App.core, s);
  const check = core.validateSong(heldSong(s));
  if (!check.ok) throw new Error('not a song: ' + check.errors[0]);
  return s;
}
const rules = (song) => optimise.checkSong(song).findings.map((f) => f.rule);

describe('Check my song counts a one-shot buzz at its real level (2.7)', () => {
  it('a "Falls once" note of about 1 s with a 0.2 s fall is not counted as level 15 after the fall: not too loud', () => {
    expect(rules(songWith({ volume: 'F', buzz: { shape: 9, seconds: 0.2 }, lite: LITE }))).not.toContain('too-loud');
  });
  it('a "Rises once, then holds" note holds the top after its rise: too loud, as a repeating buzz is', () => {
    expect(rules(songWith({ volume: 'F', buzz: { shape: 13, seconds: 0.2, strikeAgain: true }, lite: LITE }))).toContain('too-loud');
  });
  it('the levels heard: inside the fall the ramp\'s mean, after it 0', () => {
    const song = songWith({ volume: 'F', buzz: { shape: 9, seconds: 0.2 }, lite: LITE });
    const levels = optimise.heardLevels(song);
    // Channel A: the Tune.
    expect(levels[0][0] > 13 && levels[0][0] < 15).toBe(true);
    expect(levels[5][0] > 0 && levels[5][0] < levels[0][0]).toBe(true);
    expect(levels[20][0]).toBe(0);
    expect(levels[20][1]).toBe(15);
  });
});

describe('a one-shot longer than the song\'s machine plays is named (2.3)', () => {
  it('9.5 s on the 128K (longest 9.460 s): named; on the Pentagon (9.587 s): not', () => {
    const sound = { volume: 'F', buzz: { shape: 9, seconds: 9.5 }, lite: LITE };
    const f = optimise.checkSong(songWith(sound, 'ZX128', 'Long fall')).findings.filter((x) => x.rule === 'buzz-too-long');
    expect(f.length).toBe(1);
    expect(f[0].values.sound).toBe('Long fall');
    expect(f[0].part).toBe('tune');
    expect(optimise.checkSong(songWith(sound, 'PENTAGON', 'Long fall')).findings.some((x) => x.rule === 'buzz-too-long')).toBe(false);
  });
});
