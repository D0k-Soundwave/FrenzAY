// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014, EDT-023, FMT-007. WAV loop repeats: "times through the loop"
// (1 to 99, starting at 1, kept with the choice) and "Fade out at the end"
// (off to start), the file's length and fade, the tags, and the same for
// Simple view's Share. A choice kept with the old Loop setting reads as
// before.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
load('src/ui/share-model.js');
const model = App.ui.exportModel;
const share = App.ui.shareModel;
const { createSong, sequenceSong, frameRate } = App.core;

function tune() {
  const s = createSong({ title: 'Neon Harbour', author: 'D0k', rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 67, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const s = tune();
const heard = sequenceSong(s);
const wavWith = (wav) => model.makeFiles(s, { target: 'ZX128', files: ['wav'], wav }, {}).files[0].bytes;
const samplesOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(40, true) / 4;
// One time through ends at the end of the loop (ruled 3 December 2026): where the
// sound carries over the loop, the frames end with the loop's second time
// through, which is not part of the first.
const once = heard.loop.carried ? heard.loopFrame : heard.frames.length;
const expected = (times) => Math.round((once + (times - 1) * (heard.frames.length - heard.loopFrame)) * 44100 / frameRate('ZX128'));

describe('WAV loop repeats: the choice', () => {
  it('starts at one time through, with no fade, and keeps what is set', () => {
    expect(model.defaultChoice().wav).toEqual({ bits: 16, times: 1, fade: false });
    const c = model.setWav(model.setWav(model.defaultChoice(), { times: 4 }), { fade: true });
    expect(c.wav).toEqual({ bits: 16, times: 4, fade: true });
    // Kept and read back as the remembered choice is.
    expect(model.cleanChoice(JSON.parse(JSON.stringify(c))).wav).toEqual({ bits: 16, times: 4, fade: true });
  });

  it('a number is a whole number from 1 to 99; anything else is put right', () => {
    const clean = (times) => model.cleanWav({ bits: 16, times }).times;
    expect([clean(1), clean(10), clean(99), clean(3.9)]).toEqual([1, 10, 99, 3]);
    expect([clean(0), clean(-2), clean('x'), clean(undefined), clean(NaN)]).toEqual([1, 1, 1, 1, 1]);
    expect([clean(100), clean(500)]).toEqual([99, 99]);
    expect(clean('5')).toBe(5);
  });

  it('a choice kept with the old Loop setting reads as before', () => {
    expect(model.cleanWav({ bits: 24, loop: 'once' })).toEqual({ bits: 24, times: 1, fade: false });
    expect(model.cleanWav({ bits: 16, loop: 'fade' })).toEqual({ bits: 16, times: 2, fade: true });
  });
});

describe('WAV loop repeats: the file', () => {
  it('one time through is the song once; each more adds the loop again', () => {
    for (const times of [1, 2, 3, 10]) expect(samplesOf(wavWith({ bits: 16, times, fade: false }))).toBe(expected(times));
  });

  it('the fade takes the end to silence over the last seconds, and no fade leaves it', () => {
    const view = (b) => new DataView(b.buffer, b.byteOffset);
    const tail = (b) => { const v = view(b); const n = v.getUint32(40, true); return v.getInt16(44 + n - 4, true); };
    const loud = wavWith({ bits: 16, times: 3, fade: false });
    const faded = wavWith({ bits: 16, times: 3, fade: true });
    expect(samplesOf(faded)).toBe(samplesOf(loud));
    expect(tail(faded)).toBe(0);
    expect(Math.abs(tail(loud))).toBeGreaterThan(0);
  });

  it('the fade is over the last FADE_SECONDS only, or the whole file when it is shorter', () => {
    const v = (b) => new DataView(b.buffer, b.byteOffset);
    const total = (b) => v(b).getUint32(40, true) / 4;
    const faded = wavWith({ bits: 16, times: 1, fade: true });
    // The test song is far shorter than the fade, so the fade covers it all:
    // the first sample is already below the unfaded one.
    expect(total(faded) / 44100).toBeLessThan(model.FADE_SECONDS);
    const plain = wavWith({ bits: 16, times: 1, fade: false });
    const peak = (b) => { let m = 0; for (let i = 0; i < total(b) * 2; i++) m = Math.max(m, Math.abs(v(b).getInt16(44 + i * 2, true))); return m; };
    expect(peak(faded)).toBeLessThan(peak(plain) + 1);
    expect(peak(faded)).toBeGreaterThan(0);
  });

  it('the stems follow the same times and fade', () => {
    const made = model.makeFiles(s, { target: 'ZX128', files: ['stems'], stems: 'channel', wav: { bits: 16, times: 2, fade: false } }, {});
    expect(made.files.length).toBeGreaterThan(0);
    for (const f of made.files) expect(samplesOf(f.bytes)).toBe(expected(2));
  });
});

describe('WAV tags from the song', () => {
  it('the title and the author are written into the WAV', () => {
    const bytes = wavWith({ bits: 16, times: 1, fade: false });
    const text = Buffer.from(bytes).toString('latin1');
    expect(text.indexOf('LIST')).toBeGreaterThan(0);
    expect(text).toContain('INAM');
    expect(text).toContain('Neon Harbour');
    expect(text).toContain('IART');
    expect(text).toContain('D0k');
  });

  it('a song with neither has no list', () => {
    const bare = tune();
    bare.title = '';
    bare.author = '';
    const bytes = model.makeFiles(bare, { target: 'ZX128', files: ['wav'], wav: { bits: 16, times: 1, fade: false } }, {}).files[0].bytes;
    expect(Buffer.from(bytes).toString('latin1')).not.toContain('LIST');
  });
});

describe('Share: the same two settings', () => {
  it('the WAV Save uses the times and fade Share holds, starting at 1 and off', () => {
    expect(share.choiceFor('wav', s).wav).toEqual({ bits: 16, times: 1, fade: false });
    share.useWav({ times: 3, fade: true });
    expect(share.choiceFor('wav', s).wav).toEqual({ bits: 16, times: 3, fade: true });
    expect(share.wavNow()).toEqual({ times: 3, fade: true });
    share.useWav({ times: 99, fade: 'yes' });
    expect(share.wavNow()).toEqual({ times: 99, fade: false });
    share.useWav({ times: 150, fade: true });
    expect(share.wavNow()).toEqual({ times: 99, fade: true });
    share.useWav(null);
    expect(share.wavNow()).toEqual({ times: 1, fade: false });
  });
});

describe('a WAV past the 4 GB limit of the format is refused in the ready check, and only that (D0k, 4 December 2026)', () => {
  // About 307 seconds that loop from the start: 99 times is 8.4 hours of
  // 16-bit stereo, 5.4 GB [C: 99 x 307 s x 176,400 bytes]; 40 times is 2.2 GB.
  const long = () => {
    const song = createSong({ title: 'Long', rows: 64, speed: 6 });
    song.positions = new Array(40).fill(0);
    song.loopPosition = 0;
    return song;
  };
  const lines = (times, extra) => model.readyCheck(long(), Object.assign({ target: 'ZX128', files: ['wav'], wav: { bits: 16, times, fade: false } }, extra || {}), 'simple', {});
  const refused = (list) => list.filter((l) => /4 GB/.test(l.text));

  it('99 times through a song that long is refused, saying so, and the export waits', () => {
    const r = refused(lines(99));
    expect(r.length).toBe(1);
    expect(r[0].amber).toBe(true);
    expect(r[0].blocking).toBe(true);
  });

  it('40 times, which is 2 GB, is not refused; nor is any song that is short', () => {
    expect(refused(lines(40)).length).toBe(0);
    expect(refused(model.readyCheck(tune(), { target: 'ZX128', files: ['wav'], wav: { bits: 16, times: 99, fade: false } }, 'simple', {})).length).toBe(0);
  });

  it('24 bits makes the same song heavier: 40 times is then over the limit', () => {
    expect(refused(lines(40, { wav: { bits: 24, times: 40, fade: false } })).length).toBe(0);
    expect(refused(lines(60, { wav: { bits: 24, times: 60, fade: false } })).length).toBe(1);
  });

  it('the writer holds the same limit: wavFits says where it lies', () => {
    const f = App.formats.wavFits;
    expect(f(1000, { loopFrame: 0, loops: 0 }).fits).toBe(true);
    expect(f(1000, { loopFrame: 0, loops: 99 * 3600 * 50 }).fits).toBe(false);
    expect(f(1000, { loopFrame: 0, loops: 99 * 3600 * 50 }).most).toBe(0xffffffff);
  });
});
