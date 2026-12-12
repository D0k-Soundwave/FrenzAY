// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-007, BGN-003. The Write stage's words (help text X, settled
// 25 November 2026, and N.3 for the drum grid): every stand-in id of the
// slice 3 roll has become its help-text id, and the four help entries of X
// that had none are in the string table.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/strings-write-en.js');
const { t } = App.ui;

describe('help text X: the stand-ins are gone', () => {
  it('no placeholder.part, write, note, room, fit or key id is left', () => {
    const table = App.ui.stringIds('en');
    const left = table.filter((id) => /^placeholder\.(part|write|note|room|fit|key)\./.test(id));
    expect(left).toEqual([]);
  });

  it('each X id has its wording', () => {
    const words = {
      'part.tune': 'Tune', 'part.chords': 'Chords', 'part.bass': 'Bass', 'part.drums': 'Drums', 'part.chips': 'Parts',
      'write.tools': 'Tools', 'write.snap-step': 'Step', 'write.snap-beat': 'Beat', 'write.bars.one': '1 bar',
      'write.block-name': 'Block name', 'write.roll': 'Piano roll',
      'note.part': 'Part', 'note.sound': 'Sound', 'note.length': 'Length', 'note.steps.one': '1 step',
      'note.shorter': 'Shorter', 'note.longer': 'Longer', 'note.loudness': 'Loudness',
      'room.room': 'Room', 'room.trick': 'Room by a trick', 'room.none': 'No room',
      'room.always': 'Tune, Bass and Drums always have room', 'room.parts': 'Tune, Bass and Drums',
      'room.nothing-fits': 'Nothing close by makes room. Try a place without drums.',
      'fit.title': 'How it fits', 'fit.own': 'This chord has a voice to itself here.',
      'fit.heard': 'Every note you can place will be heard on the Spectrum.', 'key.choose': 'Choose a key',
    };
    for (const [id, text] of Object.entries(words)) expect(t(id), id).toBe(text);
    expect(t('part.editing', { part: 'Tune' })).toBe('Tune · editing');
    expect(t('write.bars', { n: 4 })).toBe('4 bars');
    expect(t('note.loudness-value', { n: 12 })).toBe('12 of 15');
    expect(t('room.for', { part: 'Chords' })).toBe('Room for Chords');
    expect(t('room.later', { n: 2 })).toBe('Start 2 steps later');
    expect(t('room.shorter.one')).toBe('Make it 1 step shorter');
    expect(t('fit.turns', { n: 3 })).toBe('Takes turns with the drums: the chord pauses for 3 drum hits.');
  });

  it('help text Y: no placeholder.drums id is left, and each Y id has its wording', () => {
    const table = App.ui.stringIds('en');
    expect(table.filter((id) => /^placeholder\.drums\./.test(id))).toEqual([]);
    const words = {
      'drums.beats': 'Beats',
      'drums.beats-hint': 'Click a beat to hear it · click it again to use it',
      'drums.level.1': 'soft', 'drums.level.2': 'normal', 'drums.level.3': 'strong',
      'drums.status': 'Click a box to add a hit · drag up or down for soft, normal or strong',
      'drums.editing.hint': 'Click the grid below the roll to add hits. Click a note in the roll to edit that part.',
      'drums.always': 'Drums always have room',
    };
    for (const [id, text] of Object.entries(words)) expect(t(id), id).toBe(text);
    expect(t('drums.hint', { kit: 'Rock kit' })).toBe('Rock kit · click a box to add a hit');
    expect(t('drums.box-level', { box: 'Kick, step 1', level: 'soft' })).toBe('Kick, step 1 · soft');
    expect(t('drums.editing.panel', { kit: 'Rock kit' })).toBe('Drums · Rock kit');
  });

  it('help text Z: no placeholder.chord or placeholder.fill id is left, and each Z id has its wording', () => {
    const table = App.ui.stringIds('en');
    expect(table.filter((id) => /^placeholder\.(chord|fill)\./.test(id))).toEqual([]);
    const words = {
      'chord.panel': 'Chord for this bar',
      'chord.empty': 'No chord',
      'chord.pads': 'Chords that fit the key',
      'chord.sets': 'Chord sets',
      'chord.sets-hint': 'Click a set to hear it · click it again to use it',
      'fill.bass': 'Bass line', 'fill.chords': 'Chord part',
      'fill.bass.octaves': 'High and low pulse',
      'fill.no-chords': 'Choose a chord for a bar first. Fill for me writes the Bass and the Chords from the chord track.',
      'fill.replace': 'Replace your own Bass and Chords notes in these bars?',
      'fill.replace-yes': 'Replace', 'fill.replace-no': 'Keep mine',
    };
    for (const [id, text] of Object.entries(words)) expect(t(id), id).toBe(text);
    // Help text BD: Fill for me rewrites at once, so the Update question and its two answers are gone.
    for (const id of ['chord.update', 'chord.update-yes', 'chord.update-no']) expect(table.includes(id), id).toBe(false);
    expect(t('chord.empty-label', { n: 2 })).toBe('Bar 2 · no chord yet');
    expect(t('fill.done', { n: 14 })).toBe('Fill for me wrote 14 notes for the Bass and the Chords.');
    expect(t('fill.left-out', { n: 4, m: 1 })).toBe('Fill for me wrote 4 notes for the Bass and the Chords. 1 chords had no room and were left out.');
    expect(t('chord.updated', { n: 6 })).toBe('Updated 6 notes for the new chord. Notes you changed are kept.');
  });

  it('help text AA: no placeholder.sounds id is left, and the ids lose only the prefix', () => {
    load('src/ui/strings-sounds-en.js');
    const table = App.ui.stringIds('en');
    expect(table.filter((id) => /^placeholder\.sounds\./.test(id))).toEqual([]);
    const words = { 'sounds.families': 'Families', 'sounds.family.chip': 'Chip classics', 'sounds.use-for': null, 'sounds.slider.punch': 'Punch' };
    for (const [id, text] of Object.entries(words)) {
      expect(table.includes(id), id).toBe(true);
      if (text) expect(t(id), id).toBe(text);
    }
  });

  it('the four help entries of X that had none: title and what it does', () => {
    const help = {
      'room.legend': ['Where this part has room', 'Plain places are free. Dotted places fit by sharing a voice. Hatched places have no room: the other parts use all three voices there.'],
      'room.why': ['Why there is no room', 'Names the parts using the three voices at that moment, and offers the changes that would make room.'],
      'room.fix': ['Make room', 'Moves or shortens the note you are placing so it fits. One undo puts it back.'],
      'room.fits': ['How it fits', 'Says which trick lets this note be heard, and which chord notes another part is already playing.'],
    };
    for (const [id, [title, what]] of Object.entries(help)) {
      expect(t('help.' + id + '.title'), id).toBe(title);
      expect(t('help.' + id + '.what'), id).toBe(what);
    }
  });
});
