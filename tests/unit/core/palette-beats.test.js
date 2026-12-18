// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-034. The palette holds ready-made beats beside its sounds: chosen beats and the options are
// saved in the project with the palette; a set-up file carries the beats unless "Keep beats in set-ups"
// is off; loading a set-up with beats replaces them and one without leaves them; emptying the palette
// takes sounds and beats out; a song using none of it is written as before.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js'].forEach((f) => load(f));
const App = load('src/ui/start-model.js');
const core = App.core;
const song = () => core.createSong({ rows: 32 });
const drum = (id) => ({ id: 'drum-' + id, name: 'Big ' + id, kind: 'drum', drum: { role: id, frames: [{ level: 15, hz: null, noise: 8 }] } });

describe('beats in the palette', () => {
  it('adds and removes beats by id, in the order chosen, each once', () => {
    const s = song();
    expect(core.paletteBeats(s)).toEqual([]);
    expect(core.paletteBeatAdd(s, 'rock-2')).toBe(true);
    expect(core.paletteBeatAdd(s, 'boom-bap')).toBe(true);
    expect(core.paletteBeatAdd(s, 'rock-2')).toBe(false);
    expect(core.paletteBeats(s)).toEqual(['rock-2', 'boom-bap']);
    expect(core.paletteBeatRemove(s, 'rock-2')).toBe(true);
    expect(core.paletteBeatRemove(s, 'rock-2')).toBe(false);
    expect(core.paletteBeats(s)).toEqual(['boom-bap']);
    core.paletteBeatRemove(s, 'boom-bap');
    expect(s.palette.beats).toBe(undefined);
  });
  it('is saved with the project, and a song holding beats is written in layout 12', () => {
    const s = song();
    expect(core.hasOwnSounds(s)).toBe(false);
    core.paletteBeatAdd(s, 'rock-2');
    expect(core.hasOwnSounds(s)).toBe(true);
    expect(core.ownSoundErrors(s)).toEqual([]);
    core.setPaletteOption(s, 'suit', true);
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    expect(JSON.parse(w.text).version).toBe(core.PROJECT_VERSION);
    const r = core.readProject(w.text);
    expect(r.ok).toBe(true);
    expect(core.paletteBeats(r.song)).toEqual(['rock-2']);
    expect(core.paletteOption(r.song, 'suit')).toBe(true);
  });
  it('refuses a palette whose beats are not a list of ids', () => {
    const s = song();
    s.palette = { name: '', sounds: [], beats: 'rock-2' };
    expect(core.ownSoundErrors(s).length > 0).toBe(true);
    s.palette.beats = ['a', 'a'];
    expect(core.ownSoundErrors(s).length > 0).toBe(true);
    s.palette.beats = [''];
    expect(core.ownSoundErrors(s).length > 0).toBe(true);
    s.palette.beats = ['a'];
    s.palette.suit = false;
    expect(core.ownSoundErrors(s).length > 0).toBe(true);
    s.palette.suit = true;
    s.palette.keep = true;
    expect(core.ownSoundErrors(s).length > 0).toBe(true);
    s.palette.keep = false;
    expect(core.ownSoundErrors(s)).toEqual([]);
  });
});

describe('the palette options', () => {
  it('suits the tempo only when chosen, and keeps beats in set-ups unless turned off', () => {
    const s = song();
    expect(core.paletteOption(s, 'suit')).toBe(false);
    expect(core.paletteOption(s, 'keep')).toBe(true);
    core.setPaletteOption(s, 'suit', true);
    core.setPaletteOption(s, 'keep', false);
    expect(core.paletteOption(s, 'suit')).toBe(true);
    expect(core.paletteOption(s, 'keep')).toBe(false);
    core.setPaletteOption(s, 'suit', false);
    core.setPaletteOption(s, 'keep', true);
    expect(s.palette.suit).toBe(undefined);
    expect(s.palette.keep).toBe(undefined);
  });
});

describe('set-ups with and without beats', () => {
  it('writes the chosen beats into a set-up and reads them back', () => {
    const s = song();
    core.paletteAdd(s, drum('snare'));
    core.paletteBeatAdd(s, 'rock-2');
    core.paletteBeatAdd(s, 'trap');
    const file = core.paletteFile.write(s, 'Mine');
    const r = core.paletteFile.read(file.bytes);
    expect(r.ok).toBe(true);
    expect(r.beats).toEqual(['rock-2', 'trap']);
    expect(r.sounds.length).toBe(1);
  });
  it('leaves the beats out when "Keep beats in set-ups" is off', () => {
    const s = song();
    core.paletteAdd(s, drum('snare'));
    core.paletteBeatAdd(s, 'rock-2');
    core.setPaletteOption(s, 'keep', false);
    const r = core.paletteFile.read(core.paletteFile.write(s, 'Mine').bytes);
    expect(r.ok).toBe(true);
    expect(r.beats).toBe(undefined);
  });
  it('writes a set-up with no beats exactly as before', () => {
    const s = song();
    core.paletteAdd(s, drum('snare'));
    const text = core.paletteFile.write(s, 'Mine').text;
    expect(text.indexOf('beats')).toBe(-1);
  });
  it('loads beats from a set-up that has them and keeps the beats of a song when the set-up has none', () => {
    const from = song();
    core.paletteAdd(from, drum('snare'));
    core.paletteBeatAdd(from, 'trap');
    const withBeats = core.paletteFile.read(core.paletteFile.write(from, 'A').bytes);
    const into = song();
    core.paletteBeatAdd(into, 'rock-2');
    core.paletteLoad(into, withBeats.sounds, withBeats.name, withBeats.beats);
    expect(core.paletteBeats(into)).toEqual(['trap']);
    const plain = song();
    core.paletteAdd(plain, drum('kick'));
    const without = core.paletteFile.read(core.paletteFile.write(plain, 'B').bytes);
    core.paletteLoad(into, without.sounds, without.name, without.beats);
    expect(core.paletteBeats(into)).toEqual(['trap']);
  });
  it('refuses a set-up whose beats are not ids', () => {
    const text = JSON.stringify({ mark: core.paletteFile.MARK, version: 1, name: 'x', sounds: [], beats: [3] });
    expect(core.paletteFile.read(text).ok).toBe(false);
  });
});

describe('emptying the palette', () => {
  it('takes every sound and beat out, a sound a note plays staying in the song', () => {
    const s = song();
    s.patterns[0].parts = { drums: [{ row: 0, drum: 'kick', sound: 'drum-kick' }] };
    core.paletteAdd(s, drum('kick'));
    core.paletteAdd(s, drum('snare'));
    core.paletteBeatAdd(s, 'rock-2');
    core.paletteEmpty(s);
    expect(core.paletteOf(s).length).toBe(0);
    expect(core.paletteBeats(s)).toEqual([]);
    expect(core.paletteEntry(s, 'drum-kick').out).toBe(true);
    expect(core.paletteEntry(s, 'drum-snare')).toBe(null);
    expect(core.ownSoundErrors(s)).toEqual([]);
  });
});
