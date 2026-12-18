// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-006, NOT-007, NOT-009, NOT-013; roadmap M4.18, M4.19. Spec:
// docs/15-notation-and-tab.md section 4. The tab of a staff apart from the
// page: the tunings offered, each staff's setting and its defaults, capo,
// strings chosen by hand, notes out of reach shown an octave nearer and
// listed, the places a note can be played, and the note a string and fret
// give.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/notation/frets.js');
load('src/notation/drum-sound.js');
const App = load('src/notation/tab.js');
const n = App.notation;
load('src/notation/tab-chords.js');

const ev = (row, rows, midi, more) => Object.assign({ kind: 'note', row, rows, notes: [{ midi }] }, more || {});
const rest = (row, rows) => ({ kind: 'rest', row, rows, notes: [] });
const staff = (id, clef, measures) => ({ id, kind: 'pitched', clef, measures: measures.map((events) => ({ voices: [{ events }] })) });

describe('the tunings (NOT-006)', () => {
  it('guitar and bass presets, each string\'s open note highest first, with its name', () => {
    const ids = n.TAB_TUNINGS.map((t) => t.id);
    expect(ids).toEqual(['guitar', 'guitar-drop-d', 'guitar-dadgad', 'guitar-open-g', 'guitar-7', 'bass4', 'bass5']);
    const by = (id) => n.TAB_TUNINGS.filter((t) => t.id === id)[0];
    expect(by('guitar').strings).toEqual([64, 59, 55, 50, 45, 40]);
    expect(by('guitar').names).toEqual(['e', 'B', 'G', 'D', 'A', 'E']);
    expect(by('guitar-drop-d').strings).toEqual([64, 59, 55, 50, 45, 38]);
    expect(by('guitar-dadgad').strings).toEqual([62, 57, 55, 50, 45, 38]);
    expect(by('guitar-open-g').strings).toEqual([62, 59, 55, 50, 43, 38]);
    expect(by('guitar-7').strings).toEqual([64, 59, 55, 50, 45, 40, 35]);
    expect(by('bass4').strings).toEqual([43, 38, 33, 28]);
    expect(by('bass4').names).toEqual(['G', 'D', 'A', 'E']);
    expect(by('bass5').strings).toEqual([43, 38, 33, 28, 23]);
    n.TAB_TUNINGS.forEach((t) => expect(['guitar', 'bass']).toContain(t.instrument));
    expect(n.TAB_TUNINGS[0].strings).toEqual(n.TUNINGS.guitar);
  });

  it('a custom tuning\'s string names come from its notes', () => {
    expect(n.stringNames([62, 57, 50, 45])).toEqual(['d', 'A', 'D', 'A']);
    expect(n.stringNames([66, 61])).toEqual(['F#', 'C#']);
    expect(n.stringNames([64, 59, 55, 50, 45, 38])).toEqual(['E', 'B', 'G', 'D', 'A', 'D']);
  });
});

describe('each staff\'s tab setting', () => {
  const song = () => ({});

  it('by default a guitar in standard tuning, a bass-clef staff a 4-string bass, drums none; no capo', () => {
    const a = n.tabSetting(song(), { id: 'A', kind: 'pitched', clef: 'treble' });
    expect(a).toEqual({ instrument: 'guitar', tuning: 'guitar', strings: [64, 59, 55, 50, 45, 40], names: ['e', 'B', 'G', 'D', 'A', 'E'], capo: 0, pins: {} });
    expect(n.tabSetting(song(), { id: 'B', kind: 'pitched', clef: 'bass' }).tuning).toBe('bass4');
    expect(n.tabSetting(song(), { id: 'drums', kind: 'percussion', clef: 'percussion' })).toBe(null);
  });

  it('the song\'s own choice wins; none gives no tab; a custom tuning keeps its strings', () => {
    const s = { tab: { A: { instrument: 'bass', tuning: 'bass5', capo: 2 }, B: { instrument: 'none' }, C: { instrument: 'guitar', tuning: 'custom', strings: [62, 57, 50] } } };
    const a = n.tabSetting(s, { id: 'A', kind: 'pitched', clef: 'treble' });
    expect([a.instrument, a.tuning, a.strings.length, a.capo]).toEqual(['bass', 'bass5', 5, 2]);
    expect(n.tabSetting(s, { id: 'B', kind: 'pitched', clef: 'treble' })).toBe(null);
    const c = n.tabSetting(s, { id: 'C', kind: 'pitched', clef: 'treble' });
    expect([c.tuning, c.strings, c.names]).toEqual(['custom', [62, 57, 50], ['d', 'A', 'D']]);
  });

  it('setTab changes one staff\'s setting in the song; choosing an instrument takes its first tuning; capo is kept within 0 to 12', () => {
    const s = {};
    expect(n.setTab(s, 'A', { instrument: 'bass' })).toBe(true);
    expect(s.tab.A).toEqual({ instrument: 'bass', tuning: 'bass4', capo: 0 });
    expect(n.setTab(s, 'A', { tuning: 'bass5' })).toBe(true);
    expect(s.tab.A.tuning).toBe('bass5');
    expect(n.setTab(s, 'A', { capo: 3 })).toBe(true);
    expect(s.tab.A.capo).toBe(3);
    expect(n.setTab(s, 'A', { capo: 3 })).toBe(false);
    expect(n.setTab(s, 'A', { capo: 30 })).toBe(true);
    expect(s.tab.A.capo).toBe(12);
    expect(n.setTab(s, 'A', { tuning: 'guitar' })).toBe(false);   // not a bass tuning
    expect(n.setTab(s, 'A', { tuning: 'custom', strings: [40, 35, 30, 25] })).toBe(true);
    expect(s.tab.A.strings).toEqual([40, 35, 30, 25]);
    expect(n.setTab(s, 'A', { pin: { step: 8, string: 2 } })).toBe(true);
    expect(s.tab.A.pins).toEqual({ 8: 2 });
    expect(n.setTab(s, 'A', { pin: { step: 8, string: null } })).toBe(true);
    expect(s.tab.A.pins).toEqual({});
  });
});

describe('the frets of a staff (NOT-006, NOT-009)', () => {
  const guitar = { instrument: 'guitar', tuning: 'guitar', strings: [64, 59, 55, 50, 45, 40], names: [], capo: 0, pins: {} };

  it('each note a string and fret that keep the hand still, across bars; rests and tied-on notes take none of their own', () => {
    const st = staff('A', 'treble', [
      [ev(0, 4, 69), ev(4, 4, 72), rest(8, 4), ev(12, 4, 76, { tieToNext: true })],
      [ev(0, 4, 76, { tieFromPrevious: true }), ev(4, 12, 74)]
    ]);
    const out = n.tabFrets(st, guitar, 16);
    expect(out.map((x) => [x.measure, x.row, x.step, x.string, x.fret, x.tied])).toEqual([
      [0, 0, 0, 1, 5, false], [0, 4, 4, 1, 8, false], [0, 12, 12, 1, 12, false],
      [1, 0, 16, 1, 12, true], [1, 4, 20, 1, 10, false]
    ]);
    expect(out.every((x) => x.shift === 0)).toBe(true);
  });

  it('the highest note of a chord is the one fretted', () => {
    const st = staff('A', 'treble', [[{ kind: 'note', row: 0, rows: 4, notes: [{ midi: 60 }, { midi: 64 }] }]]);
    expect(n.tabFrets(st, guitar, 16)[0]).toEqual(Object.assign({}, n.tabFrets(st, guitar, 16)[0], { midi: 64, string: 1, fret: 0 }));
  });

  it('a capo raises every string; frets count from it and stop 24 frets from the nut', () => {
    const st = staff('A', 'treble', [[ev(0, 4, 69), ev(4, 4, 88), ev(8, 4, 90)]]);
    const out = n.tabFrets(st, Object.assign({}, guitar, { capo: 2 }), 16);
    expect(out.map((x) => [x.string, x.fret, x.shift])).toEqual([[1, 3, 0], [1, 22, 0], [3, 21, -12]]);
  });

  it('a string chosen by hand is kept and the notes after it go on from it; one that cannot reach the note is passed over', () => {
    const st = staff('A', 'treble', [[ev(0, 4, 69), ev(4, 4, 72), ev(8, 4, 74)]]);
    const out = n.tabFrets(st, Object.assign({}, guitar, { pins: { 4: 2 } }), 16);
    expect(out.map((x) => [x.string, x.fret, x.pinned])).toEqual([[1, 5, false], [2, 13, true], [2, 15, false]]);
    const far = n.tabFrets(st, Object.assign({}, guitar, { pins: { 4: 6 } }), 16);
    expect(far.map((x) => [x.string, x.fret, x.pinned])).toEqual([[1, 5, false], [1, 8, false], [1, 10, false]]);
  });

  it('a note out of reach is shown an octave (or more) nearer, marked by how far it moved; the song is not touched', () => {
    const st = staff('A', 'treble', [[ev(0, 4, 30), ev(4, 4, 100)]]);
    const out = n.tabFrets(st, guitar, 16);
    expect(out.map((x) => [x.midi, x.shift, x.string, x.fret])).toEqual([[30, 12, 6, 2], [100, -12, 1, 24]]);
    expect(st.measures[0].voices[0].events[0].notes[0].midi).toBe(30);
    expect(n.tabOutOfRange(out)).toEqual([{ step: 0, measure: 0, midi: 30, shift: 12 }, { step: 4, measure: 0, midi: 100, shift: -12 }]);
  });
});

describe('where a note can be played, and the note a string and fret give (NOT-006, NOT-007)', () => {
  const guitar = n.tabSetting({}, { id: 'A', kind: 'pitched', clef: 'treble' });

  it('every string that reaches the note, highest string first', () => {
    expect(n.tabChoices(74, guitar)).toEqual([{ string: 1, fret: 10 }, { string: 2, fret: 15 }, { string: 3, fret: 19 }, { string: 4, fret: 24 }]);
    expect(n.tabChoices(30, guitar)).toEqual([]);
    expect(n.tabChoices(74, Object.assign({}, guitar, { capo: 5 }))).toEqual([{ string: 1, fret: 5 }, { string: 2, fret: 10 }, { string: 3, fret: 14 }, { string: 4, fret: 19 }]);
  });

  it('a string and fret give the open note plus the capo plus the fret; nothing past the neck', () => {
    expect(n.fretNote(guitar, 1, 10)).toBe(74);
    expect(n.fretNote(Object.assign({}, guitar, { capo: 2 }), 6, 0)).toBe(42);
    expect(n.fretNote(guitar, 7, 0)).toBe(null);
    expect(n.fretNote(guitar, 1, 25)).toBe(null);
    expect(n.fretNote(Object.assign({}, guitar, { capo: 2 }), 1, 23)).toBe(null);
  });

  it('two digits typed quickly make one fret when it is on the neck', () => {
    expect(n.joinFret(1, 2, 24)).toBe(12);
    expect(n.joinFret(2, 4, 24)).toBe(24);
    expect(n.joinFret(2, 5, 24)).toBe(null);
    expect(n.joinFret(3, 1, 24)).toBe(null);
    expect(n.joinFret(0, 5, 24)).toBe(null);
    expect(n.joinFret(1, 2, 10)).toBe(null);
  });
});

describe("each staff's Show and the default for drums and hiss (NOT-006)", () => {
  // A song whose channel A plays a tone sound and channel B a hiss sound
  // (noise only), channel C a drum (noise and tone).
  function song() {
    const tone = { name: 'Lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15 }] };
    const hiss = { name: 'Hat', loop: 0, frames: [{ tone: false, noise: true, env: false, volume: 15 }] };
    const drum = { name: 'Snare', loop: 0, frames: [{ tone: true, noise: true, env: false, volume: 15 }] };
    const col = (sample) => [{ note: 60, sample }, null, { note: 62, sample }, null];
    return { samples: [tone, tone, hiss, drum], positions: [0], patterns: [{ rows: 4, channels: App.core.songChips.cellsFrom([col(1), col(2), col(3)]) }] };
  }

  it('Show is both unless the staff says tab; Chords play as Strum unless it says power', () => {
    expect(n.tabOptions({}, 'A')).toEqual({ show: 'both', chords: 'strum', strum: 2 });
    expect(n.tabOptions({ tab: { A: { instrument: 'guitar', show: 'tab', chords: 'power' } } }, 'A')).toEqual({ show: 'tab', chords: 'power', strum: 2 });
  });

  it("setTab keeps each staff's Show and chord setting in the song, with the instrument shown", () => {
    const s = {};
    expect(n.setTab(s, 'B', { instrument: 'bass', show: 'tab' })).toBe(true);
    expect(s.tab.B).toEqual({ instrument: 'bass', tuning: 'bass4', capo: 0, show: 'tab' });
    expect(n.setTab(s, 'B', { show: 'tab' })).toBe(false);
    expect(n.setTab(s, 'B', { show: 'both' })).toBe(true);
    expect(n.tabOptions(s, 'B').show).toBe('both');
    expect(n.setTab(s, 'A', { show: 'everything' })).toBe(false);
    expect(n.setTab(s, 'A', { instrument: 'guitar', chords: 'power' })).toBe(true);
    expect(s.tab.A.chords).toBe('power');
    expect(n.setTab(s, 'A', { chords: 'spread' })).toBe(false);
  });

  it('a channel whose sound is a drum kit gets no tab, whatever its lines hold and whatever the song chose', () => {
    const s = song();
    s.samples[1] = Object.assign({}, s.samples[1], { name: 'Rock kit' });
    expect(n.tabSetting(s, { id: 'A', kind: 'pitched', clef: 'treble' })).toBe(null);
    s.tab = { A: { instrument: 'guitar' } };
    expect(n.tabSetting(s, { id: 'A', kind: 'pitched', clef: 'treble' })).toBe(null);
  });

  it("a channel whose main sound is a drum or hiss gets no tab by default; the song's own choice still wins", () => {
    const s = song();
    expect(n.tabSetting(s, { id: 'A', kind: 'pitched', clef: 'treble' }).instrument).toBe('guitar');
    expect(n.tabSetting(s, { id: 'B', kind: 'pitched', clef: 'treble' })).toBe(null);
    expect(n.tabSetting(s, { id: 'C', kind: 'pitched', clef: 'treble' })).toBe(null);
    s.tab = { B: { instrument: 'guitar' } };
    expect(n.tabSetting(s, { id: 'B', kind: 'pitched', clef: 'treble' }).instrument).toBe('guitar');
  });
});
