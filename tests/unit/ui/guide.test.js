// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-021. The "How songs work" guide: seven pages in BGN-021's order, every page's words and every example's
// caption in the string table, every example made into a song the editor can open, the 48-bar plan's bars, the rulings
// of the design side (full topic names, no row numbers, "many songs", "Often,"), the lessons' Read more names, and
// command search finding each page by its title and by a word from its text.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/presets/starter-tunes.js');
load('src/ui/start-model.js');
load('src/ui/strings-guide-en.js');
load('src/ui/guide-data.js');
load('src/ui/strings-palette-en.js');
load('src/ui/palette-model.js');
load('src/presets/lessons.js');
const App = load('src/ui/guide-model.js');
const ui = App.ui;
const M = ui.guideModel;

const ORDER = ['notes', 'rhythm', 'chords', 'bass', 'melody', 'structure', 'channels'];
const TITLES = ['Notes and scales', 'Rhythm and beats', 'Chords and how they fit together', 'Bass lines', 'Writing a melody',
  'Song structure: intro, verse, chorus and the rest', 'Getting more from three channels'];

function bars(song) { return song.positions.reduce((n, i) => n + song.patterns[i].rows / (song.rowsPerBeat * song.timeSignature.beats), 0); }

describe('the guide\'s pages', () => {
  it('are seven, in BGN-021\'s order, titled by the full topic names', () => {
    expect(M.pages().map((p) => p.topic)).toEqual(ORDER);
    expect(ORDER.map((id) => M.titleOf(id))).toEqual(TITLES);
  });
  it('have every line and caption in the string table, with no gaps and no stray marks', () => {
    for (const p of M.pages()) {
      for (const b of p.blocks) {
        const ids = b.p ? [b.p] : b.l || [];
        for (const id of ids) {
          const text = M.wordsOf(p.topic, id);
          expect(text.charAt(0), p.topic + '.' + id).not.toBe('[');
          expect(text.split('**').length % 2, p.topic + '.' + id).toBe(1);
        }
        for (const id of b.ex || []) expect(ui.t(M.example(id).caption).charAt(0), id).not.toBe('[');
      }
      expect(p.blocks.some((b) => b.ex && b.ex.length), p.topic).toBe(true);
    }
  });
  it('carry the design side\'s rulings: no row numbers, many songs, Often, the tempo feel and the pre-chorus', () => {
    const all = ORDER.map((id) => M.searchText(id)).join(' ');
    expect(all).not.toMatch(/\brows? \d/);
    expect(all).not.toContain('hundreds');
    expect(all).toContain('four chords that many songs use');
    expect(all).toContain('roughly 120 feels like walking briskly. roughly 80 feels calm.');
    expect(all).toContain('often, a step of one semitone leans hardest.');
    expect(all).toContain('often, after a big jump');
    expect(all).toContain('pre-chorus');
    expect(all).not.toContain('outro ');
  });
  it('use only plain ASCII', () => {
    for (const id of ORDER) expect(M.searchText(id)).toMatch(/^[\x20-\x7e]*$/);
  });
});

describe('the guide\'s examples', () => {
  const ids = ui.guideData.examples.map((e) => e.id);
  it('are 4 + 4 + 4 + 5 + 4 + 4 + 4 of them, each once', () => {
    expect(ids.length).toBe(29);
    expect(new Set(ids).size).toBe(29);
    for (const p of M.pages()) expect(p.blocks.filter((b) => b.ex).reduce((n, b) => n + b.ex.length, 0), p.topic).toBe(ids.filter((i) => i.indexOf(p.topic + '.') === 0).length);
  });
  it('each makes a song with notes or hits in it', () => {
    for (const id of ids) {
      const song = M.build(id);
      expect(song.title.length, id).toBeGreaterThan(0);
      expect(song.patterns.length, id).toBeGreaterThan(0);
      const sounds = song.patterns.some((p) => Object.keys(p.parts || {}).some((k) => (p.parts[k] || []).length));
      expect(sounds, id).toBe(true);
      song.positions.forEach((i) => expect(!!song.patterns[i], id).toBe(true));
    }
  });
  it('the scales and the octave are written as the design gives them', () => {
    const notes = (id) => M.build(id).patterns[0].parts.tune.map((n) => [n.row, n.note, n.length]);
    expect(notes('notes.a')).toEqual([[0, 60, 2], [2, 62, 2], [4, 64, 2], [6, 65, 2], [8, 67, 2], [10, 69, 2], [12, 71, 2], [14, 72, 2]]);
    expect(notes('notes.b')[0]).toEqual([0, 57, 2]);
    expect(notes('notes.d')).toEqual([[0, 60, 8], [8, 72, 8]]);
  });
  it('the 48-bar plan has seven sections of 48 bars; the bridge and intro are blocks of their own', () => {
    const song = M.build('structure.a');
    expect(song.positions.length).toBe(7);
    expect(bars(song)).toBe(48);
    expect(song.patterns.map((p) => p.name)).toEqual(['Intro', 'A', 'B', 'Bridge']);
    expect(song.patterns[0].parts.tune).toBe(undefined);
    expect(song.patterns[0].parts.drums).toBe(undefined);
    expect(song.patterns[3].parts.drums).toBe(undefined);
    expect(song.patterns[3].parts.tune.length).toBeGreaterThan(0);
  });
  it('the last two bars of the second chorus lose the Bass and Drums in the take-away plan', () => {
    const song = M.build('structure.d');
    expect(bars(song)).toBe(48);
    const taken = song.patterns[4];
    const late = (list) => (list || []).filter((n) => n.row >= 96);
    expect(late(taken.parts.bass).length).toBe(0);
    expect(late(taken.parts.drums).length).toBe(0);
    expect(late(taken.parts.tune).length).toBeGreaterThan(0);
    expect(taken.parts.bass.length).toBeGreaterThan(0);
  });
  it('an excerpt is the bars named: Blues is 12 steps a bar', () => {
    const song = M.build('rhythm.d');
    expect(song.patterns[0].rows).toBe(24);
    expect(song.rowsPerBeat).toBe(3);
    expect(M.build('bass.e').patterns[0].rows).toBe(80);
    expect(M.build('chords.b').patterns.map((p) => p.name)).toEqual(['A', 'B']);
  });
});

describe('the lessons\' Read more names and links', () => {
  const lessons = ui.guideData && load('src/presets/lessons.js').presets.lessons;
  it('every lesson topic is a page; the first lesson reads Notes and scales; the Pro lessons have none', () => {
    lessons.simple.forEach((l) => expect(ORDER.indexOf(l.guide), l.id).not.toBe(-1));
    expect(lessons.simple[0].id).toBe('fourChordPop');
    expect(lessons.simple[0].guide).toBe('notes');
    lessons.pro.forEach((l) => expect(l.guide, l.id).toBe(undefined));
  });
});

describe('command search finds the guide\'s pages', () => {
  const entries = M.pages().map((p) => ({ id: 'guide-' + p.topic, label: M.titleOf(p.topic), words: M.searchText(p.topic), group: 'help' }));
  it('by each title', () => {
    for (const p of M.pages()) {
      const rows = ui.paletteModel.search(entries, M.titleOf(p.topic), []);
      expect(rows.map((r) => r.entry.id), p.topic).toContain('guide-' + p.topic);
    }
  });
  it('by a word from the text that only that page has', () => {
    const probe = { notes: 'pentatonic', rhythm: 'shuffle', chords: 'progression', bass: 'walking', melody: 'hum', structure: 'breakdown', channels: 'hiss' };
    for (const p of M.pages()) {
      const rows = ui.paletteModel.search(entries, probe[p.topic], []);
      expect(rows.map((r) => r.entry.id), p.topic).toContain('guide-' + p.topic);
    }
  });
});
