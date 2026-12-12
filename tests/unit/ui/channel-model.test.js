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
});
