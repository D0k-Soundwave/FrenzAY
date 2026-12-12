// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-011, SND-008, SND-015, VCH-010. Clash fixes (Simple slice 9,
// docs/design/clash-fixes.md): the planner's changes to notes the user
// wrote that can be heard as different, each listed with what, where and
// an undo; the gentlest fix first; undo moves on to the next gentlest, and
// to "Needs your choice" when none is left. The song keeps the notes as
// written: the fixes are worked out again from it, never saved.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/fixes.js');
const core = App.core;
const allocator = App.allocator;

const BUZZ_TUNE = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'CCCC|C', fade: 2 } };
const BUZZ_BASS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } };
const BUZZ_CHORDS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'DDDD|D', fade: 2 } };

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 16 });
  s.speed = 6;
  s.patterns[0].parts = parts;
  s.partSounds = {};
  Object.keys(opts.sounds || {}).forEach((p) => { s.partSounds[p] = { id: 'test-' + p, name: 'Test ' + p, sound: opts.sounds[p] }; });
  // The cases were written with the earlier part defaults and Rock kit: a
  // part with no sound given keeps them, as a song saved before the re-voice does.
  const was = App.presets.earlierPartSounds;
  ['tune', 'chords', 'bass'].forEach((p) => { if (!s.partSounds[p]) s.partSounds[p] = { id: was[p].id, name: was[p].name, sound: JSON.parse(JSON.stringify(was[p].sound)) }; });
  s.partSounds.drums = was.drums.kit;
  if (opts.ways) s.planner = { ways: opts.ways };
  return s;
}

const listed = (r) => r.fixes.map((f) => [f.part, f.kind]);

describe('what is listed (clash-fixes.md 1)', () => {
  it('a song with no clash lists nothing, and Check my song says so', () => {
    const s = songWith({
      tune: [{ row: 0, length: 4, note: 69 }, { row: 8, length: 4, note: 72 }],
      bass: [{ row: 0, length: 8, note: 45 }],
      chords: [{ row: 0, length: 8, note: 57 }, { row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
      drums: [0, 2, 4, 6, 8, 10, 12, 14].map((r) => ({ row: r, drum: 'hat' })).concat([{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }])
    });
    const r = allocator.clashFixes(s);
    expect(r.fixes).toEqual([]);
    expect(r.count).toBe(0);
    expect(r.choices).toBe(0);
  });

  it('a sound played as its Lite version for more than one step is listed, with the sound, the time and the buzz', () => {
    // The Bass keeps the buzz; the Tune loses it for the 4 steps both sound.
    const s = songWith({ tune: [{ row: 0, length: 8, note: 69 }], bass: [{ row: 4, length: 4, note: 33 }] }, { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } });
    const r = allocator.clashFixes(s);
    expect(listed(r)).toEqual([['tune', 'lite']]);
    const f = r.fixes[0];
    expect([f.pattern, f.index, f.row, f.bar, f.steps, f.which, f.sound]).toEqual([0, 0, 0, 1, 4, 'buzz', 'Test tune']);
    // A lighter version is shown as one row for the part, not counted in {n}.
    expect(r.count).toBe(0);
    expect(r.liteRows.map((x) => [x.kind, x.part, x.sound, x.which, x.notes, x.pattern, x.bar])).toEqual([['lite-row', 'tune', 'Test tune', 'buzz', 1, 0, 1]]);
  });

  it('lighter versions are one row per part and sound, however many notes, across the blocks; not counted in {n} (clash-fixes.md, end)', () => {
    const s = songWith({
      // B4 (71): C5 (72), where this test once played, is past the saw's
      // buzz tuning limit, so it plays its Lite without a clash.
      tune: [{ row: 0, length: 4, note: 69 }, { row: 8, length: 8, note: 71 }],
      bass: [{ row: 0, length: 16, note: 33 }]
    }, { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } });
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.patterns[1].name = 'Two';
    s.positions = [0, 1];
    const r = allocator.clashFixes(s);
    expect(r.fixes.filter((f) => f.kind === 'lite').length).toBe(4);
    expect(r.liteRows.length).toBe(1);
    expect([r.liteRows[0].part, r.liteRows[0].notes, r.liteRows[0].pattern, r.liteRows[0].row]).toEqual(['tune', 4, 0, 0]);
    expect(r.liteRows[0].keys.length).toBe(4);
    expect(r.count).toBe(0);
    expect(r.choices).toBe(0);
  });

  it('a lite row is counted apart from the other fixes, which keep their count', () => {
    const s = songWith({
      tune: [{ row: 0, length: 8, note: 69 }],
      bass: [{ row: 4, length: 12, note: 33 }],
      drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }]
    }, { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS }, ways: { hissOnBass: true } });
    const r = allocator.clashFixes(s);
    const others = r.fixes.filter((f) => f.kind !== 'lite' && f.kind !== 'choice').length;
    expect(others).toBeGreaterThan(0);
    expect(r.count).toBe(others);
    expect(r.liteRows.map((x) => x.part)).toEqual(['tune']);
  });

  it('Lite for one step or less is not listed', () => {
    const s = songWith({ tune: [{ row: 0, length: 8, note: 69 }], bass: [{ row: 7, length: 1, note: 33 }] }, { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } });
    expect(allocator.clashFixes(s).fixes).toEqual([]);
  });

  it('the ways that fit four parts are never listed: shared chord notes and drum turns', () => {
    const s = songWith({
      tune: [{ row: 0, length: 16, note: 72 }],
      chords: [{ row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }],
      drums: [{ row: 0, drum: 'snare' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'kick' }]
    });
    const plain = allocator.plan(core.blockPlan(s, 0, 6));
    const whats = plain.report.decisions.map((d) => d.what);
    expect(whats.indexOf('shared') !== -1 && whats.indexOf('turn') !== -1).toBe(true);
    expect(allocator.clashFixes(s).fixes).toEqual([]);
  });

  it('a drum that loses the hiss to a hit on an earlier step is moved one step, the gentlest fix', () => {
    // Hiss on top: the hi-hat goes over the Bass channel; the snare from
    // step 4 still holds the one hiss when the hi-hat hits on step 5.
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }, { ways: { hissOnBass: true } });
    const plain = allocator.plan(core.blockPlan(s, 0, 6));
    expect(plain.report.hits[1].heard).toBe(0);
    const r = allocator.clashFixes(s);
    expect(listed(r)).toEqual([['drums', 'moved']]);
    expect([r.fixes[0].index, r.fixes[0].row, r.fixes[0].direction, r.fixes[0].drum]).toEqual([1, 5, 'later', 'hat']);
    const fixed = allocator.plan(allocator.fixedBlockPlan(s, 0, 6));
    expect(fixed.report.hits[1].on).toBe(36);
    expect(fixed.report.hits[1].heard > 0).toBe(true);
  });

  it('two drums the user put on the same step are the kit playing, not a clash', () => {
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 4, drum: 'hat' }] }, { ways: { hissOnBass: true } });
    expect(allocator.plan(core.blockPlan(s, 0, 6)).report.hits[1].heard).toBe(0);
    expect(allocator.clashFixes(s).fixes).toEqual([]);
  });

  it('a chord the drums leave no room for is listed as left out', () => {
    const s = songWith({
      chords: [{ row: 2, length: 1, note: 60 }, { row: 2, length: 1, note: 64 }],
      drums: [{ row: 2, drum: 'crash' }]
    }, { ways: { drumsAttackOnly: false } });
    const r = allocator.clashFixes(s);
    expect(listed(r)).toEqual([['chords', 'left-out']]);
    expect([r.fixes[0].index, r.fixes[0].row]).toEqual([0, 2]);
  });
});

describe('undo and the next gentlest fix (clash-fixes.md 2 and 3)', () => {
  const tuneLite = () => songWith({ tune: [{ row: 0, length: 8, note: 69 }], bass: [{ row: 4, length: 4, note: 33 }] }, { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } });

  it('undoing Lite shortens the note by as little as fits: at most one step of Lite is left, never below half its length', () => {
    const s = tuneLite();
    const key = allocator.clashFixes(s).fixes[0].key;
    const r = allocator.clashFixes(s, { undone: { [key]: ['lite'] } });
    expect(listed(r)).toEqual([['tune', 'shortened']]);
    expect(r.fixes[0].steps).toBe(3);
    expect(r.fixes[0].key).toBe(key);
    const input = allocator.fixedBlockPlan(s, 0, 6, { undone: { [key]: ['lite'] } });
    expect(input.parts.tune.notes[0].off).toBe(30);
    expect(allocator.plan(input).report.decisions.filter((d) => d.what === 'lite').map((d) => d.frames)).toEqual([[24, 29]]);
  });

  it('a Tune or Bass note with no fix left is never left out: it needs the user\'s choice, with the room map\'s suggestions', () => {
    const s = tuneLite();
    const key = allocator.clashFixes(s).fixes[0].key;
    const undone = { [key]: ['lite', 'shortened'] };
    const r = allocator.clashFixes(s, { undone });
    expect(listed(r)).toEqual([['tune', 'choice']]);
    expect(r.count).toBe(0);
    expect(r.choices).toBe(1);
    expect(r.fixes[0].was).toBe('lite');
    expect(r.fixes[0].suggestions.some((x) => x.kind === 'shorter' && x.length === 5)).toBe(true);
    // As written: the Tune note keeps its whole length.
    expect(allocator.fixedBlockPlan(s, 0, 6, { undone }).parts.tune.notes[0].off).toBe(48);
  });

  it('a note shorter than half its length cannot fit: no shortening is offered as the fix', () => {
    // The Bass takes the buzz from step 1: shortening the Tune to half
    // still leaves it Lite for 3 steps.
    const s = songWith({ tune: [{ row: 0, length: 8, note: 69 }], bass: [{ row: 1, length: 7, note: 33 }] }, { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } });
    const key = allocator.clashFixes(s).fixes[0].key;
    const r = allocator.clashFixes(s, { undone: { [key]: ['lite'] } });
    expect(listed(r)).toEqual([['tune', 'choice']]);
  });

  it('Chords go Lite, then shorter, then a chord left out, then the user\'s choice', () => {
    const s = songWith({
      chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
      bass: [{ row: 4, length: 4, note: 33 }]
    }, { sounds: { chords: BUZZ_CHORDS, bass: BUZZ_BASS } });
    const first = allocator.clashFixes(s);
    expect(listed(first)).toEqual([['chords', 'lite']]);
    const key = first.fixes[0].key;
    const kinds = [];
    const undone = [];
    let r = first;
    for (let i = 0; i < 3; i++) {
      undone.push(r.fixes[0].kind);
      r = allocator.clashFixes(s, { undone: { [key]: undone.slice() } });
      kinds.push(r.fixes[0].kind);
    }
    expect(kinds).toEqual(['shortened', 'left-out', 'choice']);
    const out = allocator.fixedBlockPlan(s, 0, 6, { undone: { [key]: ['lite', 'shortened'] } });
    expect(out.parts.chords).toBe(undefined);
  });

  it('a moved drum undone is left silent; that undone too, it needs the user\'s choice', () => {
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }, { ways: { hissOnBass: true } });
    const key = allocator.clashFixes(s).fixes[0].key;
    const r1 = allocator.clashFixes(s, { undone: { [key]: ['moved'] } });
    expect(listed(r1)).toEqual([['drums', 'silenced']]);
    expect(allocator.fixedBlockPlan(s, 0, 6, { undone: { [key]: ['moved'] } }).parts.drums.hits[1].on).toBe(30);
    const r2 = allocator.clashFixes(s, { undone: { [key]: ['moved', 'silenced'] } });
    expect(listed(r2)).toEqual([['drums', 'choice']]);
    expect(r2.fixes[0].suggestions[0]).toEqual({ kind: 'later', steps: 1 });
  });

  it('a suggestion, made as an ordinary edit, fits the note', () => {
    const s = tuneLite();
    const key = allocator.clashFixes(s).fixes[0].key;
    const r = allocator.clashFixes(s, { undone: { [key]: ['lite', 'shortened'] } });
    const edited = allocator.applySuggestion(s, r.fixes[0], r.fixes[0].suggestions.find((x) => x.kind === 'shorter'));
    expect(edited.patterns[0].parts.tune[0].length).toBe(5);
    expect(allocator.clashFixes(edited).fixes).toEqual([]);
    expect(s.patterns[0].parts.tune[0].length).toBe(8);
  });
});

describe('step 7: the part that took the room is fixed instead (clash-fixes.md 2)', () => {
  // With the drums switched onto the Bass's channel (a Pro way), the kick
  // takes the whole of a one-step Bass note: nothing safe is left for the
  // Bass, so the kick is the one fixed.
  const kickOverBass = (o) => songWith(Object.assign({
    bass: [{ row: 4, length: 1, note: 45 }],
    drums: [{ row: 4, drum: 'kick' }]
  }, (o && o.parts) || {}), { ways: { drumsOnBass: true } });
  const heard = (input) => allocator.plan(input).report.suggestions.length === 0;

  it('a Bass note nothing safe can fit is kept as written; the drum that took its room moves one step instead', () => {
    const s = kickOverBass();
    expect(heard(core.blockPlan(s, 0, 6))).toBe(false);
    const r = allocator.clashFixes(s);
    expect(listed(r)).toEqual([['drums', 'moved']]);
    const f = r.fixes[0];
    expect([f.key, f.index, f.row, f.direction, f.drum, f.instead]).toEqual(['0:drums:0', 0, 4, 'later', 'kick', '0:bass:0']);
    expect(r.count).toBe(1);
    const input = allocator.fixedBlockPlan(s, 0, 6);
    // The Bass note as written; the kick a step later; the Bass is heard.
    expect([input.parts.bass.notes[0].on, input.parts.bass.notes[0].off]).toEqual([24, 30]);
    expect(input.parts.drums.hits[0].on).toBe(30);
    expect(heard(input)).toBe(true);
  });

  it('the part that took the room is shortened, never below half its length, then a chord of it left out, then the needs-a-choice row', () => {
    // The Chords hold the buzz from step 0; the Tune, from step 4, plays
    // Lite for 4 steps and cannot be shortened to fit. With Lite undone,
    // the Chords are the ones fixed.
    const s = songWith({
      // B3 and E4: C4 (60), where this test once played, is past the saw's
      // buzz tuning limit, so that chord note played its Lite.
      chords: [{ row: 0, length: 8, note: 59 }, { row: 0, length: 8, note: 64 }],
      tune: [{ row: 4, length: 8, note: 69 }]
    }, { sounds: { tune: BUZZ_TUNE, chords: BUZZ_CHORDS } });
    const tuneKey = allocator.clashFixes(s).fixes[0].key;
    expect(tuneKey).toBe('0:tune:0');
    const undone = { [tuneKey]: ['lite'] };
    const r1 = allocator.clashFixes(s, { undone });
    expect(listed(r1)).toEqual([['chords', 'shortened']]);
    expect([r1.fixes[0].key, r1.fixes[0].steps, r1.fixes[0].instead]).toEqual(['0:chords:r0', 3, tuneKey]);
    const in1 = allocator.fixedBlockPlan(s, 0, 6, { undone });
    expect(in1.parts.chords.chords[0].off).toBe(30);
    expect([in1.parts.tune.notes[0].on, in1.parts.tune.notes[0].off]).toEqual([24, 72]);
    undone['0:chords:r0'] = ['shortened'];
    const r2 = allocator.clashFixes(s, { undone });
    expect(listed(r2)).toEqual([['chords', 'left-out']]);
    expect(allocator.fixedBlockPlan(s, 0, 6, { undone }).parts.chords).toBe(undefined);
    undone['0:chords:r0'] = ['shortened', 'left-out'];
    const r3 = allocator.clashFixes(s, { undone });
    expect(listed(r3)).toEqual([['tune', 'choice']]);
    expect(allocator.fixedBlockPlan(s, 0, 6, { undone }).parts.tune.notes.length).toBe(1);
  });

  it('a fix of the other part undone, with nothing else left, the note needs the user\'s choice with the room map\'s suggestions', () => {
    const s = kickOverBass();
    const first = allocator.clashFixes(s).fixes[0];
    const r = allocator.clashFixes(s, { undone: { [first.key]: ['moved'] } });
    expect(listed(r)).toEqual([['bass', 'choice']]);
    expect(r.fixes[0].was).toBe('not-heard');
    expect(r.fixes[0].suggestions[0]).toEqual({ kind: 'later', steps: 1 });
    expect(r.choices).toBe(1);
    // Never left out: as written, the Bass note keeps its place.
    const input = allocator.fixedBlockPlan(s, 0, 6, { undone: { [first.key]: ['moved'] } });
    expect(input.parts.bass.notes.length).toBe(1);
    expect(input.parts.drums.hits[0].on).toBe(24);
  });

  it('no Tune or Bass note is ever left out, whatever is undone', () => {
    const s = kickOverBass();
    for (const undone of [{}, { '0:drums:0': ['moved'] }, { '0:drums:0': ['moved', 'silenced'], '0:bass:0': ['not-heard'] }]) {
      const input = allocator.fixedBlockPlan(s, 0, 6, { undone });
      expect(input.parts.bass.notes.length).toBe(1);
      expect(allocator.clashFixes(s, { undone }).fixes.some((x) => x.part === 'bass' && x.kind === 'left-out')).toBe(false);
    }
  });
});

describe('the song keeps what was written (clash-fixes.md 4)', () => {
  it('working out the fixes never changes the song, and Pro\'s plan is the plan of the notes as written', () => {
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }, { ways: { hissOnBass: true } });
    const before = JSON.stringify(s);
    allocator.clashFixes(s);
    allocator.fixedBlockPlan(s, 0, 6);
    expect(JSON.stringify(s)).toBe(before);
    expect(allocator.fixedBlockPlan(s, 0, 6, { off: true })).toEqual(core.blockPlan(s, 0, 6));
  });

  it('Simple\'s playback plays the fixes; with them off it plays the notes as written', () => {
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }, { ways: { hissOnBass: true } });
    const written = allocator.plan(core.blockPlan(s, 0, 6)).frames;
    const fixed = allocator.plan(allocator.fixedBlockPlan(s, 0, 6)).frames;
    core.planFixes = null;
    expect(core.planBlock(s, 0, 6)).toEqual(written);
    core.planFixes = {};
    expect(core.planBlock(s, 0, 6)).toEqual(fixed);
    core.planFixes = null;
  });

  it('a block used twice is listed once; the count is the whole song\'s', () => {
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }, { row: 5, drum: 'hat' }] }, { ways: { hissOnBass: true } });
    s.positions = [0, 0];
    expect(allocator.clashFixes(s).count).toBe(1);
    const lite = songWith({ tune: [{ row: 0, length: 8, note: 69 }], bass: [{ row: 4, length: 4, note: 33 }] }, { sounds: { tune: BUZZ_TUNE, bass: BUZZ_BASS } });
    lite.positions = [0, 0];
    expect(allocator.clashFixes(lite).liteRows[0].notes).toBe(1);
  });
});
