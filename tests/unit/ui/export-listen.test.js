// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-009, VCH-010, EXP-001. Mute and solo per part (the Arrange stage): playing and the WAV obey
// them, as the song is heard; every other file is made from the song as written and never mutes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const core = App.core;

function band() {
  const s = core.createSong({ title: 'Band', rows: 16 });
  s.speed = 6;
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 16, note: 76 }],
    bass: [{ row: 0, length: 16, note: 45 }],
    chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }],
    drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }],
  };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const choice = (files) => model.cleanChoice({ target: 'ZX128', files, own: true, wav: { bits: 16, loop: 'once' } });
const bytesOf = (made, id) => made.files.find((f) => f.id === id).bytes;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

describe('mute and solo per part in the files made', () => {
  it('the WAV plays the part muted; the PSG and the YM are the song as written', () => {
    const s = band();
    const listen = { mute: ['tune'], solo: [], giveRoom: false };
    const plain = model.makeFiles(s, choice(['wav', 'psg', 'ym']), { untitled: 'x' });
    const muted = model.makeFiles(s, choice(['wav', 'psg', 'ym']), { untitled: 'x', listen });
    expect(plain.errors).toEqual([]);
    expect(muted.errors).toEqual([]);
    expect(same(bytesOf(muted, 'wav'), bytesOf(plain, 'wav'))).toBe(false);
    expect(same(bytesOf(muted, 'psg'), bytesOf(plain, 'psg'))).toBe(true);
    expect(same(bytesOf(muted, 'ym'), bytesOf(plain, 'ym'))).toBe(true);
  });

  it('nothing muted or soloed makes the same WAV as no setting at all', () => {
    const s = band();
    const plain = model.makeFiles(s, choice(['wav']), { untitled: 'x' });
    const none = model.makeFiles(s, choice(['wav']), { untitled: 'x', listen: { mute: [], solo: [], giveRoom: true } });
    expect(same(bytesOf(none, 'wav'), bytesOf(plain, 'wav'))).toBe(true);
  });
});

// The WAV and the stems made in render threads (src/engine/threads.js), so
// the page is not held while they are made: the same files, byte for byte,
// with mute and solo obeyed as before.
describe('the WAV and the stems made in render threads', () => {
  const { fakeWindow } = require('../../helpers/fake-threads.js');
  const stems = (files, by, wav) => model.cleanChoice({ target: 'ZX128', files, own: true, stems: by, wav: wav || { bits: 16, loop: 'once' } });

  it('makeFilesAsync makes what makeFiles makes, with the WAV and every stem made in threads', async () => {
    const s = band();
    for (const c of [stems(['wav', 'stems', 'psg'], undefined), stems(['stems'], 'channel', { bits: 24, loop: 'fade' }), choice(['psg'])]) {
      for (const listen of [undefined, { mute: ['tune'], solo: [], giveRoom: false }]) {
        const f = fakeWindow({ cpus: 8 });
        const got = await model.makeFilesAsync(s, c, { untitled: 'x', listen, window: f.window });
        const want = model.makeFiles(s, c, { untitled: 'x', listen });
        expect(got).toEqual(want);
        const threaded = c.files.includes('wav') || c.files.includes('stems');
        expect(f.started.length > 0, c.files.join()).toBe(threaded);
      }
    }
  });

  it('where no thread will start the page makes them; a refusal (stems of a song of cells) is the same', async () => {
    const s = band();
    const c = stems(['wav', 'stems'], undefined);
    const f = fakeWindow({ refuse: ['blob', 'data'] });
    expect(await model.makeFilesAsync(s, c, { untitled: 'x', window: f.window })).toEqual(model.makeFiles(s, c, { untitled: 'x' }));
    const cells = core.createSong({ title: 'Cells', rows: 8, speed: 3 });
    cells.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
    cells.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    require('../../helpers/song-held.js').held(core, cells);
    const g = fakeWindow({ cpus: 4 });
    const got = await model.makeFilesAsync(cells, c, { untitled: 'x', window: g.window });
    expect(got).toEqual(model.makeFiles(cells, c, { untitled: 'x' }));
    expect(got.errors.length).toBe(1);
  });
});
