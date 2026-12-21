// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-012. The scene's features, job 4 (scene-features spec 2
// and 3; pt3-spec.md section 6): a Simple song's note whose sound starts at
// a later frame (`soundFrom`) or whose chord pattern does (`patternFrom`)
// goes out to PT3 as the sample position (effect 3) or the ornament
// position (effect 4) with the note's own value (ruled 9 December 2026),
// on the sample and ornament the sound's other notes play where they have
// one, every frame as the app.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3-fit.js');
const { core, formats } = App;

// On the Pentagon PT3's table 2 is the machine's own tuning: every period exact.
function song(tuneSound, notes, speed) {
  const s = core.createSong({ rows: 16, target: { machine: 'PENTAGON' } });
  s.speed = speed || 4;
  s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: tuneSound } };
  s.patterns[0].parts = { tune: notes };
  require('../../helpers/song-held.js').held(global.App.core, s);
  expect(core.validateSong(s).ok).toBe(true);
  return s;
}
const written = (s) => {
  const r = formats.fitPT3(s);
  expect(r.ok).toBe(true);
  const back = formats.importPT3(r.bytes).song;
  const want = core.sequenceSong(s).frames;
  const got = core.sequenceSong(back).frames;
  expect(formats.comparePT3Frames(want, got, r.tuning ? r.tuning.largestCents : 0).exact).toBe(want.length);
  const cells = back.patterns.flatMap((p) => App.core.positionCells(p).flat()).filter((c) => c && c.note !== undefined && c.note !== 'off');
  return { r, back, cells };
};
const effects = (cells, type) => cells.flatMap((c) => (c.effects || []).filter((fx) => fx.type === type));

describe('a sound or chord pattern started later goes out to PT3 as effects 3 and 4 (ruled 9 December 2026)', () => {
  it('soundFrom as the sample position with the note\'s own line, on a sample the sound\'s note from its start plays', () => {
    const sound = { volume: 'F9D3B7E2|5C' };
    const { cells } = written(song(sound, [{ row: 0, length: 8, note: 60 }, { row: 8, length: 8, note: 62, soundFrom: 3 }], 1));
    expect(effects(cells, 'samplePosition')).toEqual([{ type: 'samplePosition', line: 3 }]);
    const at = cells.filter((c) => (c.effects || []).some((fx) => fx.type === 'samplePosition'))[0];
    expect(at.note).toBe(cells[0].note + 2);
    // The lines before the note's line are the sound's own: the sample is one the first note plays too.
    expect(cells.some((c) => c.note === cells[0].note && !c.effects && c.sample === at.sample)).toBe(true);
  });

  it('with no note playing the sound from its start, still effect 3 with the note\'s own line, every frame as the app', () => {
    const { cells } = written(song({ volume: 'FED|CBA' }, [{ row: 0, length: 8, note: 60, soundFrom: 2 }, { row: 8, length: 8, note: 64, soundFrom: 5 }]));
    expect(effects(cells, 'samplePosition')).toEqual([{ type: 'samplePosition', line: 2 }, { type: 'samplePosition', line: 5 }]);
  });

  it('patternFrom as the ornament position with the note\'s own step, on the ornament the sound\'s note from its start plays', () => {
    const sound = { volume: 'F', arp: { steps: [0, 4, 7, 12], speed: 1 } };
    const { cells } = written(song(sound, [{ row: 0, length: 4, note: 60 }, { row: 4, length: 4, note: 62, patternFrom: 2 }, { row: 8, length: 8, note: 64 }]));
    expect(effects(cells, 'ornamentPosition')).toEqual([{ type: 'ornamentPosition', step: 2 }]);
    const at = cells.filter((c) => (c.effects || []).some((fx) => fx.type === 'ornamentPosition'))[0];
    expect(at.ornament).toBe(cells[0].ornament);
  });

  it('a song with neither is written as before: no position effects', () => {
    const { cells } = written(song({ volume: 'FED|CBA', arp: { steps: [0, 4, 7], speed: 1 } }, [{ row: 0, length: 8, note: 60 }, { row: 8, length: 8, note: 64 }]));
    expect(effects(cells, 'samplePosition')).toEqual([]);
    expect(effects(cells, 'ornamentPosition')).toEqual([]);
  });
});
