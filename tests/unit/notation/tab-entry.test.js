// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-014, NOT-015; roadmap M4.20. Spec: docs/design/tab-song-building.md
// sections 4 and 5. Writing in tab apart from the page: a slide typed after
// a fret makes the next note glide to its pitch (effect 3), kept until the
// next note is written; slides shown in the tab; the sound a tab part
// chooses for itself; Shift+1 to Shift+5 for the length of the notes typed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/notation/frets.js');
load('src/notation/tab.js');
load('src/notation/tab-chords.js');
const App = load('src/notation/tab-entry.js');
load('src/notation/entry.js');
const n = App.notation;

const guitar = { instrument: 'guitar', tuning: 'guitar', strings: [64, 59, 55, 50, 45, 40], names: ['e', 'B', 'G', 'D', 'A', 'E'], capo: 0, pins: {} };

// One 16-row block: channel A with notes on rows 0 and 4 (8 and 12 empty).
function song() {
  const cells = [];
  for (let r = 0; r < 16; r++) cells.push(null);
  cells[0] = { note: 57, sample: 0 };
  cells[4] = { note: 59, sample: 0 };
  const s = App.core.createSong({ rows: 16, speed: 6 });
  s.patterns[0].channels['1A'] = cells;
  return s;
}
const cellsA = (s) => s.patterns[0].channels['1A'];

describe('slides (NOT-014: / and \\ after a fret)', () => {
  it('a slide into the next note: it glides to its pitch, one step a frame over the slide\'s rows', () => {
    const s = song();
    expect(n.setTabSlide(s, { position: 0, row: 0 }, 0, true)).toBe(true);
    const glide = cellsA(s)[4].effects[0];
    expect(glide.type).toBe('portamento');
    expect(glide.delay).toBe(1);
    const period = App.core.songPeriodLookup(s);
    expect(glide.step).toBe(Math.ceil(Math.abs(period(59) - period(57)) / (n.SLIDE_ROWS * 6)));
    expect(n.tabSlides(s, 0)).toEqual({ 0: true });
    expect(App.core.validateSong(s).ok).toBe(true);
    // Again: nothing to change; off takes the glide out and leaves the note as it was.
    expect(n.setTabSlide(s, { position: 0, row: 0 }, 0, true)).toBe(false);
    expect(n.setTabSlide(s, { position: 0, row: 0 }, 0, false)).toBe(true);
    expect(cellsA(s)[4]).toEqual({ note: 59, sample: 0 });
    expect(n.tabSlides(s, 0)).toEqual({});
  });

  it('a note\'s other effects are kept beside the slide', () => {
    const s = song();
    cellsA(s)[4].effects = [{ type: 'slide', delay: 2, step: 3 }];
    n.setTabSlide(s, { position: 0, row: 0 }, 0, true);
    expect(cellsA(s)[4].effects.map((e) => e.type)).toEqual(['slide', 'portamento']);
    n.setTabSlide(s, { position: 0, row: 0 }, 0, false);
    expect(cellsA(s)[4].effects).toEqual([{ type: 'slide', delay: 2, step: 3 }]);
  });

  it('with no next note yet the slide is kept, shown, and given to the next note when it is written', () => {
    const s = song();
    expect(n.setTabSlide(s, { position: 0, row: 4 }, 0, true)).toBe(true);
    expect(s.tab.A.slides).toEqual({ 4: 1 });
    expect(n.tabSlides(s, 0)).toEqual({ 4: true });
    expect(n.settleSlides(s, 0)).toBe(false);
    cellsA(s)[8] = { note: 62, sample: 1 };
    expect(n.settleSlides(s, 0)).toBe(true);
    expect(cellsA(s)[8].effects[0].type).toBe('portamento');
    expect(s.tab.A.slides).toBe(undefined);
    expect(n.tabSlides(s, 0)).toEqual({ 4: true });
  });

  it('a kept slide whose note is gone is forgotten; one taken back off before its note is forgotten', () => {
    const s = song();
    n.setTabSlide(s, { position: 0, row: 4 }, 0, true);
    cellsA(s)[4] = null;
    expect(n.settleSlides(s, 0)).toBe(true);
    expect(s.tab.A.slides).toBe(undefined);
    const t = song();
    n.setTabSlide(t, { position: 0, row: 4 }, 0, true);
    expect(n.setTabSlide(t, { position: 0, row: 4 }, 0, false)).toBe(true);
    expect(t.tab.A.slides).toBe(undefined);
  });

  it('no note at the place: nothing changes', () => {
    const s = song();
    expect(n.setTabSlide(s, { position: 0, row: 2 }, 0, true)).toBe(false);
  });

  it('the tab marks the notes that slide', () => {
    const st = { id: 'A', kind: 'pitched', clef: 'treble', measures: [{ voices: [{ events: [
      { kind: 'note', row: 0, rows: 4, notes: [{ midi: 57 }] }, { kind: 'note', row: 4, rows: 4, notes: [{ midi: 59 }] }] }] }] };
    const frets = n.tabFrets(st, guitar, 16, null, null, { 0: true });
    expect(frets.map((f) => f.slide)).toEqual([true, false]);
  });
});

describe('the sound of a tab part (NOT-015)', () => {
  it('a guitar part plays Clean guitar and a bass part Bass guitar (fingered), unless it plays one the instrument offers', () => {
    expect(n.TAB_SOUNDS.guitar).toEqual(['cleanGuitar', 'overdrivenGuitar', 'nylonGuitar', 'steelGuitar']);
    expect(n.TAB_SOUNDS.bass).toEqual(['bassFingered', 'bassPicked']);
    const s = song();
    expect(n.tabSoundFor(s, 'tune', 'guitar')).toBe('cleanGuitar');
    expect(n.tabSoundFor(s, 'bass', 'bass')).toBe('bassFingered');
    s.partSounds = { tune: { id: 'nylonGuitar', name: 'Nylon guitar', sound: { volume: 'F' } } };
    expect(n.tabSoundFor(s, 'tune', 'guitar')).toBe('nylonGuitar');
    expect(n.tabSoundFor(s, 'tune', 'bass')).toBe('bassFingered');
    expect(n.tabSoundFor(s, 'A', 'guitar')).toBe(null);
  });

  it('the part is given the sound, whole, so it plays without the library', () => {
    const s = song();
    const entry = { id: 'cleanGuitar', name: 'Clean guitar', sound: { volume: 'FEDC|C', fade: 3 } };
    expect(n.setTabSound(s, 'tune', entry)).toBe(true);
    // Held as its written lane form at the song's clock, its settings as labels (FMT-032).
    expect(App.core.partSoundsOf(s).tune).toEqual({ id: 'cleanGuitar', name: 'Clean guitar', sound: App.core.soundForm.store({ volume: 'FEDC|C', fade: 3 }, s.target.clock) });
    expect(App.core.soundForm.settingsOf(App.core.partSoundsOf(s).tune.sound)).toEqual({ volume: 'FEDC|C', fade: 3 });
    expect(App.core.partSoundsOf(s).tune.sound).not.toBe(entry.sound);
    expect(n.setTabSound(s, 'tune', entry)).toBe(false);
    expect(n.setTabSound(s, 'A', entry)).toBe(false);
  });
});

describe('note lengths while writing (NOT-014)', () => {
  it('Shift+1 to Shift+5 are whole to 16th; the digits alone are frets', () => {
    expect(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].map((c) => n.lengthForKey(c, true))).toEqual(['whole', 'half', 'quarter', 'eighth', '16th']);
    expect(n.lengthForKey('Digit3', false)).toBe(null);
    expect(n.lengthForKey('Digit6', true)).toBe(null);
  });
});
