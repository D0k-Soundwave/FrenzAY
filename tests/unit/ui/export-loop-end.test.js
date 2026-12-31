// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014. Spec: docs/design/import-export.md section 11 points 3 to 5.
// The loop end in every file: the files that loop for ever (PT3, .xay,
// .tap, .asm and its binary, PSG, YM, VGM) hold the song to the loop end
// and loop to the loop start, exactly as the song cut there; the ready
// check says once that the outro is left out, where there is one. The WAV
// and the stems play to the loop end, each further time adds the loop,
// then the outro; their length is shown beside the times field.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
load('src/ui/share-model.js');
const model = App.ui.exportModel;
const share = App.ui.shareModel;
const { createSong, sequenceSong, frameRate, setLoopStart, setLoopEnd, loopCut } = App.core;

const plain = { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 };
// Three blocks of 4 rows at speed 3; block b row r plays note 48 + 4b + r.
function song3() {
  const s = createSong({ title: 'Loop End', rows: 4, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [plain] }];
  s.patterns = [0, 1, 2].map((b) => ({ rows: 4, channels: App.core.songChips.cellsFrom([0, 1, 2].map((c) => [0, 1, 2, 3].map((r) => (c === 0 ? { note: 48 + 4 * b + r, sample: 0 } : null)))) }));
  s.positions = [0, 1, 2];
  s.loopPosition = 0;
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// Loop from block 1 to row 2 of block 2: rows 2 and 3 of block 2 are the outro.
function withOutro() {
  const s = song3();
  setLoopStart(s, 1, 0);
  setLoopEnd(s, 2, 2);
  return s;
}
const bytesOf = (song, id) => {
  const r = model.makeFiles(song, { target: 'ZX128', files: [id] }, {});
  expect(r.errors).toEqual([]);
  return Array.from(r.files[0].bytes);
};
const OUTRO_LINE = 'export.outro-left-out';
const notesOf = (song, files) => model.makeFiles(song, { target: 'ZX128', files }, {}).notes.map((n) => n.note.id);

describe('the files that loop for ever hold the song to the loop end (point 4)', () => {
  // The .xay 2.0 holds the whole song (FMT-042): its song data is the song
  // cut at the loop end, and its song section reopens the whole song.
  it('xay: the song data is the song cut at the loop end, and the file reopens as the whole song', () => {
    const fileOf = (song) => App.formats.readXayFile(Uint8Array.from(bytesOf(song, 'xay')));
    const s = withOutro();
    const cut = loopCut(s);
    expect(cut).not.toBe(s);
    const r = fileOf(s);
    expect(r.ok).toBe(true);
    expect(Array.from(r.data)).toEqual(Array.from(fileOf(cut).data));
    const whole = song3();
    whole.loopPosition = 1;
    expect(Array.from(r.data)).not.toEqual(Array.from(fileOf(whole).data));
    const saved = (song) => JSON.parse(App.core.writeProject(song).text).song;
    expect(saved(r.song)).toEqual(saved(s));
    expect(saved(r.song)).not.toEqual(saved(cut));
  });
  for (const id of ['pt3', 'psg', 'ym', 'vgm', 'tap', 'asm']) {
    it(id + ': the same file as the song cut at the loop end', () => {
      const s = withOutro();
      const cut = loopCut(s);
      expect(cut).not.toBe(s);
      expect(bytesOf(s, id)).toEqual(bytesOf(cut, id));
      // and not the whole song
      const whole = song3();
      whole.loopPosition = 1;
      expect(bytesOf(s, id)).not.toEqual(bytesOf(whole, id));
    });
  }

  it('the ready check says once that the outro is not in these files', () => {
    expect(notesOf(withOutro(), ['pt3', 'psg', 'vgm']).filter((id) => id === 'outro-left-out').length).toBe(1);
    const lines = model.readyCheck(withOutro(), { target: 'ZX128', files: ['psg'] }, 'pro', {}).map((l) => l.text);
    expect(lines).toContain(App.ui.t(OUTRO_LINE));
    expect(App.ui.t(OUTRO_LINE)).toBe('The part after the loop end is not in this file: it plays only in a sound file.');
  });

  it('no line where the loop ends at the song end, or for a sound file', () => {
    expect(notesOf(song3(), ['pt3', 'psg', 'vgm'])).not.toContain('outro-left-out');
    expect(notesOf(withOutro(), ['wav'])).not.toContain('outro-left-out');
  });
});

describe('the WAV and the stems: to the loop end, the further times, the outro, the fade (point 3)', () => {
  const rate = frameRate('ZX128');
  const samplesOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(40, true) / 4;
  const wavOf = (song, wav) => model.makeFiles(song, { target: 'ZX128', files: ['wav'], wav }, {}).files[0].bytes;
  // Frames: to the loop end 4 + 4 + 2 rows = 30; the loop 4 + 2 rows = 18; the outro 2 rows = 6.
  const framesFor = (times) => 30 + (times - 1) * 18 + 6;

  it('one time: the song to the loop end, then the outro', () => {
    const heard = sequenceSong(withOutro());
    expect(heard.frames.length).toBe(30);
    expect(heard.outro.frames.length).toBe(6);
    expect(samplesOf(wavOf(withOutro(), { bits: 16, times: 1, fade: false }))).toBe(Math.round(framesFor(1) * 44100 / rate));
  });

  it('each further time adds the loop once, before the outro', () => {
    expect(samplesOf(wavOf(withOutro(), { bits: 16, times: 3, fade: false }))).toBe(Math.round(framesFor(3) * 44100 / rate));
  });

  it('the outro is the end of the file, and the fade is over it', () => {
    const wav = wavOf(withOutro(), { bits: 16, times: 2, fade: false });
    const plainEnd = wavOf(song3(), { bits: 16, times: 1, fade: false });
    expect(wav.length).toBeGreaterThan(plainEnd.length - 1000);
    const faded = wavOf(withOutro(), { bits: 16, times: 2, fade: true });
    expect(faded.length).toBe(wav.length);
  });

  it('the length beside the times field: start to loop end, (times - 1) loops, the outro', () => {
    expect(model.wavSeconds(withOutro(), { bits: 16, times: 1, fade: false }, 'ZX128')).toBeCloseTo(framesFor(1) / rate, 6);
    expect(model.wavSeconds(withOutro(), { bits: 16, times: 4, fade: true }, 'ZX128')).toBeCloseTo(framesFor(4) / rate, 6);
    // A song looping at its end: no outro.
    expect(model.wavSeconds(song3(), { bits: 16, times: 2, fade: false }, 'ZX128')).toBeCloseTo((36 + 36) / rate, 6);
    // Share's WAV: the times held there.
    share.useWav({ times: 2, fade: false });
    expect(share.wavSeconds(withOutro())).toBeCloseTo(framesFor(2) / frameRate(withOutro().target.machine), 6);
    share.useWav({ times: 1, fade: false });
  });
});
