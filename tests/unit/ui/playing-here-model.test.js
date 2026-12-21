// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-025. What is playing here: the readout's lines for a row, from the
// state the sequencer carries there. The screens themselves (the tab, the
// tablet sheet, the phone sheet) are proved in the browser specs.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
load('src/core/state-here.js');
load('src/ui/strings-here-en.js');
load('src/ui/playing-here-model.js');
const { core, ui } = App;
const model = ui.playingHereModel;

const empty = (rows) => ({ rows, channels: App.core.songChips.cellsFrom([new Array(rows).fill(null), new Array(rows).fill(null), new Array(rows).fill(null)]) });

// Channel A: sound 2 (named "Lead") with ornament 1 and volume 6 at row 0, a
// portamento on row 4 to a note, a new note on row 10. Channel C: noise 8 and
// speed 4 on row 6, a buzz on row 8. Channel B: volume 9 on row 2, 4 on row 3.
function song() {
  const s = core.createSong({ rows: 16, speed: 6 });
  s.samples[0].name = 'Plain';
  s.samples.push({
    name: 'Lead', loop: 0,
    frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }]
  });
  s.samples.push({
    name: 'Snare', loop: 0,
    frames: [{ tone: false, noise: true, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }]
  });
  s.ornaments.push({ name: 'Arp', loop: 0, steps: [0, 4, 7] });
  const p = empty(16);
  p.channels['1A'][0] = { note: 60, sample: 1, ornament: 1, volume: 6 };
  p.channels['1A'][4] = { note: 67, effects: [{ type: 'portamento', delay: 1, step: 4 }] };
  p.channels['1A'][10] = { note: 64 };
  p.channels['1B'][2] = { note: 48, sample: 0, volume: 9 };
  p.channels['1B'][3] = { volume: 4 };
  p.channels['1C'][6] = { note: 40, sample: 2, noise: 8, effects: [{ type: 'speed', frames: 4 }] };
  p.channels['1C'][8] = { note: 40, envelope: { shape: 12, period: 212 } };
  s.patterns = [p];
  s.positions = [0];
  s.loopPosition = 0;
  require('../../helpers/song-held.js').held(global.App.core, s);
  expect(core.validateSong(s).errors).toEqual([]);
  return s;
}
const read = (s, row, channel) => model.read(s, { position: 0, row, channel: channel === undefined ? 0 : channel });
const find = (c, kind) => c.lines.concat(c.extras).filter((l) => l.kind === kind)[0];

describe('the readout for a row', () => {
  it('says where it is, and has a card for every channel with the cursor marked', () => {
    const r = read(song(), 5, 1);
    expect(r.where).toEqual({ position: 0, pattern: 0, row: 5 });
    expect(r.channels.length).toBe(3);
    expect(r.channels.map((c) => c.cursor)).toEqual([false, true, false]);
  });

  it('shows the cursor channel\'s note, and no other channel\'s', () => {
    const r = read(song(), 5, 0);
    expect(!!find(r.channels[0], 'note')).toBe(true);
    expect(find(r.channels[1], 'note')).toBe(undefined);
    expect(find(r.channels[0], 'note').from).toEqual({ position: 0, row: 4 });
  });

  it('gives the sound with its line, the ornament with its step, and the row each was named on', () => {
    const a = read(song(), 8, 0).channels[0];
    const sound = find(a, 'sound');
    expect(sound.value).toBe('02 Lead');
    expect(sound.sub).toBe('line 00');                       // a one-line sound, held on its line
    expect(sound.from).toEqual({ position: 0, row: 0 });
    const ornament = find(a, 'ornament');
    expect(ornament.value).toBe('1');
    expect(ornament.sub).toMatch(/^step /);
    expect(ornament.from).toEqual({ position: 0, row: 0 });
    expect(find(a, 'volume').value).toBe('6');
  });

  it('a note restarts the ornament and says so on its own row; a glide it ends is not shown', () => {
    const s = song();
    const onRow = find(read(s, 10, 0).channels[0], 'ornament');
    expect(onRow.sub).toBe('step 00, new note');
    expect(find(read(s, 10, 0).channels[0], 'glide')).toBe(undefined);
    const gliding = find(read(s, 5, 0).channels[0], 'glide');
    expect(!!gliding).toBe(true);
    expect(gliding.from).toEqual({ position: 0, row: 4 });
    expect(gliding.sub).toMatch(/^to /);
  });

  it('hides defaults: no ornament 0, no glide, no buzz, volume F never named', () => {
    const c = read(song(), 1, 2).channels[2];
    expect(find(c, 'ornament')).toBe(undefined);
    expect(find(c, 'glide')).toBe(undefined);
    expect(find(c, 'buzz')).toBe(undefined);
    expect(find(c, 'volume')).toBe(undefined);
  });

  it('shows a volume just changed with what it was and the row it was from', () => {
    const v = find(read(song(), 3, 1).channels[1], 'volume');
    expect(v.value).toBe('4');
    expect(v.sub).toBe('was 9 from 02');
    expect(v.from).toEqual({ position: 0, row: 3 });
    const later = find(read(song(), 5, 1).channels[1], 'volume');
    expect(later.sub).toBe('');
  });

  it('the whole chip: speed, the buzz period and the noise, each with its row', () => {
    const early = read(song(), 3);
    expect(early.chip.speed.value).toBe('06');
    expect(early.chip.speed.from).toEqual({ position: 0, row: 0 });
    expect(early.chip.buzz).toBe(null);
    expect(early.chip.noise).toBe(null);
    const r = read(song(), 9, 2);
    expect(r.chip.speed.value).toBe('04');
    expect(r.chip.speed.from).toEqual({ position: 0, row: 6 });
    expect(r.chip.noise.value).toBe('08');
    expect(r.chip.noise.from).toEqual({ position: 0, row: 6 });
    expect(r.chip.buzz.value).toBe('00D4');
    expect(r.chip.buzz.from).toEqual({ position: 0, row: 8 });
    const buzz = find(r.channels[2], 'buzz');
    expect(buzz.value).toBe('shape C');
    expect(buzz.sub).toBe('period 00D4');
  });

  it('a sound with noise shows the chip\'s one noise on its channel', () => {
    const c = read(song(), 7, 2).channels[2];
    const n = find(c, 'noise');
    expect(n.value).toBe('08');
    expect(n.sub).toBe('the chip’s one noise');
    expect(find(read(song(), 7, 0).channels[0], 'noise')).toBe(undefined);
  });

  it('says there is nothing in force when no lanes, moves or on/off switches run, and lists an on/off that does', () => {
    expect(read(song(), 5).none).toBe(true);
    const s = song();
    s.patterns[0].channels['1B'][5] = { effects: [{ type: 'onOff', on: 2, off: 3 }] };
    const r = read(s, 6, 1);
    expect(r.none).toBe(false);
    expect(find(r.channels[1], 'onoff').value).toBe('on 2, off 3 frames');
  });

  it('is nothing for a row the song never reaches', () => {
    expect(model.read(song(), { position: 3, row: 0, channel: 0 })).toBe(null);
  });
});
