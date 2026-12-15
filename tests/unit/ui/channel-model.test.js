// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-027, UIX-024. The channel every roll shows comes from the planner for the block on screen: a
// part's channel is where the planner plays most of it, a note is marked where the planner plays most of
// it on another channel, the sides follow the song's spread, and a changed block (here a changed part
// order) gives a changed answer. Nothing is a fixed stand-in.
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
load('src/ui/strings-write-en.js');
const App = load('src/ui/start-model.js');
load('src/ui/channel-model.js');
const model = App.ui.channelModel;
const build = (id, order) => {
  const def = App.presets.songs.examples.filter((x) => x.id === id)[0];
  const song = App.ui.startModel.buildSong(def);
  if (order) song.planner = { order };
  return song;
};

describe('the channel model (UIX-027)', () => {
  it('names a channel with its letter and its side from the song\'s spread', () => {
    const song = build('neon-drive');
    expect(model.text(song, 0)).toBe('A · Left');
    expect(model.text(song, 1)).toBe('B · Right');
    expect(model.text(song, 2)).toBe('C · Centre');
    expect(model.spreadText(song)).toBe('Spread ACB · A left, C centre, B right');
    song.target.stereo = 'ABC';
    expect(model.text(song, 1)).toBe('B · Centre');
    expect(model.spreadText(song)).toBe('Spread ABC · A left, B centre, C right');
    song.target.stereo = 'MONO';
    expect(model.text(song, 2)).toBe('C · Centre');
  });

  it('takes each part\'s channel from the planner, and follows a changed part order', () => {
    const plain = model.forBlock(build('neon-drive'), 2);
    expect(plain.planned).toBe(true);
    expect(plain.part('tune')).toBe(0);
    const song = build('neon-drive', ['drums', 'bass', 'chords', 'tune']);
    const other = model.forBlock(song, 2);
    expect(other.part('chords')).not.toBe(plain.part('chords'));
  });

  it('marks a note the planner plays on another channel than its part\'s, and only such a note', () => {
    const song = build('neon-drive', ['drums', 'bass', 'chords', 'tune']);
    const m = model.forBlock(song, 2);
    const parts = song.patterns[2].parts;
    let marked = 0;
    ['tune', 'chords', 'bass'].forEach((part) => (parts[part] || []).forEach((n) => {
      const at = m.note(part, n.row, n.length);
      if (at >= 0) { marked++; expect(at).not.toBe(m.part(part)); }
    }));
    expect(marked).toBeGreaterThan(0);
    // The default order leaves this block's notes where their parts are.
    const quiet = model.forBlock(build('neon-drive'), 2);
    (build('neon-drive').patterns[2].parts.tune || []).forEach((n) => expect(quiet.note('tune', n.row, n.length)).toBe(-1));
  });

  it('answers the default layout where there is no planner, and marks nothing', () => {
    const song = build('neon-drive');
    const saved = App.allocator;
    App.allocator = undefined;
    const m = model.forBlock(song, 2);
    App.allocator = saved;
    expect(m.planned).toBe(false);
    expect([m.part('tune'), m.part('chords'), m.part('bass')]).toEqual([0, 1, 2]);
    expect(m.note('tune', 0, 4)).toBe(-1);
  });

  // A tester saw no notes in Pro's Tracker, Piano roll or Timeline on the demo song: they read only a block's
  // cells, and a song written in Simple's parts keeps its notes in its parts.
  it('gives a block written in parts as cells: each note on the channel the planner plays it on, the song unchanged', () => {
    const song = App.ui.startModel.buildSong(App.presets.songs.demo);
    const before = JSON.stringify(song);
    song.positions.forEach((pi) => {
      const p = song.patterns[pi];
      const shown = model.shownPattern(song, pi);
      expect(shown).not.toBe(p);
      expect(shown.rows).toBe(p.rows);
      const m = model.forBlock(song, pi);
      ['tune', 'bass'].forEach((part) => (p.parts[part] || []).forEach((n) => {
        const at = m.note(part, n.row, n.length);
        const c = at >= 0 ? at : m.part(part);
        const cell = shown.channels[c][n.row];
        expect(cell && typeof cell.note).toBe('number');
        if (cell.part === part) expect(cell.note).toBe(n.note);
      }));
      // a block's own cell is kept over a part's note (a tempo change keeps its effect)
      p.channels.forEach((list, c) => list.forEach((own, r) => {
        if (!own) return;
        for (const k of Object.keys(own)) expect(JSON.stringify(shown.channels[c][r][k])).toBe(JSON.stringify(own[k]));
      }));
    });
    expect(JSON.stringify(song)).toBe(before);
  });

  it("ends a note with a note off where the channel's next note starts later, and gives a block of cells back as it is", () => {
    const song = App.ui.startModel.buildSong(App.presets.songs.demo);
    const pi = song.positions[0];
    const tune = song.patterns[pi].parts.tune.slice().sort((x, y) => x.row - y.row);
    const first = tune[0];
    expect(tune[1].row - first.row).toBeGreaterThan(1);
    first.length = 1;
    const c = model.forBlock(song, pi).part('tune');
    const list = model.shownPattern(song, pi).channels[c];
    expect(list[first.row].note).toBe(first.note);
    expect(list[first.row + 1]).toEqual({ note: 'off', part: 'off' });
    // a note that runs into the next one gets no off
    expect(list[tune[1].row + tune[1].length] && list[tune[1].row + tune[1].length].note).not.toBe('off');
    const cells = App.core.createSong({ rows: 16 });
    cells.patterns[0].channels[0][0] = { note: 60, sample: 1 };
    expect(model.shownPattern(cells, 0)).toBe(cells.patterns[0]);
  });
});
