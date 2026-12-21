// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-002, FMT-008. Spec: docs/04-file-formats.md, "YM". The YM reader
// and writer beyond the main YM test: exact bytes, every version read, files
// saved by a real program, Atari effects left out, damaged files, and round
// trips through the whole chain.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { randomFrames, rng } = require('../../helpers/frames.js');
load('src/formats/psg.js');
load('src/formats/pt3.js');
const App = load('src/formats/ym.js');
const { isYM, importYM, exportYM, readYM, writeYM, isLha, unwrapLha, wrapLh0, readPSG, importPT3 } = App.formats;
const { sequenceSong } = App.core;

const NO = 0xff;
const ascii = (text) => Array.from(text, (c) => c.charCodeAt(0));
const be32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const be16 = (v) => [(v >> 8) & 255, v & 255];
const asLists = (frames) => frames.map((f) => Array.from(f));
// A frame with registers 0, 8 and 13 as given and the rest 0.
const f = (r0, r8, shape = NO) => [r0, 0, 0, 0, 0, 0, 0, 0, r8, 0, 0, 0, 0, shape];
// Register data as a YM5/YM6 file holds it: 16 values a frame, all of
// register 0 first, then all of register 1, and so on.
const interleave = (frames, width = 16) => {
  const out = [];
  for (let r = 0; r < width; r++) for (const fr of frames) out.push(fr[r] === undefined ? 0 : fr[r]);
  return out;
};
// A YM5 or YM6 file put together by hand from the layout in docs/04.
const ym5 = (frames, o = {}) => Uint8Array.from([
  ...ascii(o.id || 'YM5!'), ...ascii('LeOnArD!'),
  ...be32(o.count === undefined ? frames.length : o.count), ...be32(o.attributes === undefined ? 1 : o.attributes),
  ...be16((o.drums || []).length), ...be32(o.clock || 2000000), ...be16(o.rate || 50), ...be32(o.loop || 0),
  ...be16((o.extra || []).length), ...(o.extra || []),
  ...(o.drums || []).flatMap((d) => [...be32(d.length), ...d]),
  ...ascii(o.title || ''), 0, ...ascii(o.author || ''), 0, ...ascii(o.comment || ''), 0,
  ...(o.data || interleave(frames)),
  ...(o.noEnd ? [] : ascii('End!')),
]);

describe('writing', () => {
  it('writes the header, three texts, the registers register by register, and End!, exactly', () => {
    const bytes = writeYM([f(10, 15, 8), f(20, 12)], { lha: false, clock: 1773400, rate: 50, loopFrame: 1, title: 'Ti', author: 'Au', comment: 'Co' });
    expect(Array.from(bytes)).toEqual([
      ...ascii('YM5!'), ...ascii('LeOnArD!'),
      0, 0, 0, 2,                       // frames
      0, 0, 0, 1,                       // attributes: interleaved
      0, 0,                             // digidrums
      0x00, 0x1b, 0x0f, 0x58,           // clock 1,773,400
      0, 50,                            // rate
      0, 0, 0, 1,                       // loop frame
      0, 0,                             // additional data
      ...ascii('Ti'), 0, ...ascii('Au'), 0, ...ascii('Co'), 0,
      10, 20,                           // register 0, both frames
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,      // registers 1 to 7
      15, 12,                           // register 8
      0, 0, 0, 0, 0, 0, 0, 0,           // registers 9 to 12
      8, 0xff,                          // register 13: written on frame 0 only
      0, 0, 0, 0,                       // registers 14 and 15: not used
      ...ascii('End!'),
    ]);
  });

  it('with nothing asked for: YM5, the 128K clock, 50 a second, no loop, empty texts, in an archive', () => {
    const bytes = writeYM([f(1, 2)]);
    expect(isLha(bytes)).toBe(true);
    const inner = unwrapLha(bytes);
    expect(inner).toMatchObject({ ok: true, method: '-lh5-', level: 0, filename: 'song.ym', warnings: [] });
    expect(Array.from(inner.data)).toEqual(Array.from(writeYM([f(1, 2)], { lha: false })));
    expect(Array.from(inner.data.slice(0, 37))).toEqual([
      ...ascii('YM5!'), ...ascii('LeOnArD!'), 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0x00, 0x1b, 0x0f, 0x58, 0, 50, 0, 0, 0, 0, 0, 0,
      0, 0, 0,                          // three empty texts: nothing is put into a song that was not asked for
    ]);
  });

  it('the archive can be given another name for the file inside', () => {
    expect(unwrapLha(writeYM([f(1, 2)], { filename: 'tune.ym' })).filename).toBe('tune.ym');
  });

  it('writes YM6 when asked, with the same contents', () => {
    const five = writeYM([f(1, 2), f(3, 4)], { lha: false });
    const six = writeYM([f(1, 2), f(3, 4)], { lha: false, version: 'YM6!' });
    expect(String.fromCharCode(...six.slice(0, 4))).toBe('YM6!');
    expect(Array.from(six.slice(4))).toEqual(Array.from(five.slice(4)));
  });

  it('can write frame by frame instead of register by register, and says so in the header', () => {
    const bytes = writeYM([f(10, 15, 8), f(20, 12)], { lha: false, interleaved: false });
    expect(Array.from(bytes.slice(16, 20))).toEqual([0, 0, 0, 0]);
    expect(Array.from(bytes.slice(37, 37 + 32))).toEqual([
      10, 0, 0, 0, 0, 0, 0, 0, 15, 0, 0, 0, 0, 8, 0, 0,
      20, 0, 0, 0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 0xff, 0, 0,
    ]);
    expect(asLists(readYM(bytes).frames)).toEqual([f(10, 15, 8), f(20, 12)]);
  });

  it('gives the same bytes for the same frames every time, and does not change what it is given', () => {
    const frames = [f(1, 2), f(3, 4)];
    const copy = JSON.stringify(frames);
    expect(Array.from(writeYM(frames))).toEqual(Array.from(writeYM(frames)));
    expect(Array.from(writeYM(frames))).toEqual(Array.from(writeYM(frames.map((x) => Uint8Array.from(x)))));
    expect(JSON.stringify(frames)).toBe(copy);
  });

  it('texts hold plain letters only: other characters become "?", and it says so', () => {
    const r = exportYM([f(1, 2)], { lha: false, title: 'Café ♫', author: 'A\u0000B' });
    expect(r.ok).toBe(true);
    expect(r.warnings.length).toBe(1);
    expect(readYM(r.bytes)).toMatchObject({ title: 'Caf? ?', author: 'A?B' });
    expect(exportYM([f(1, 2)], { lha: false, title: 'Plain title' }).warnings).toEqual([]);
  });

  it('an empty list of frames is a file with no frames', () => {
    const bytes = writeYM([], { lha: false });
    expect(bytes.length).toBe(34 + 3 + 4);
    expect(readYM(bytes).frames).toEqual([]);
  });

  it('refuses what a YM file cannot hold, without throwing; writeYM throws', () => {
    expect(exportYM([[1, 2, 3]])).toEqual({ ok: false, error: 'Frame 0 does not hold 14 register values.' });
    expect(exportYM('frames').ok).toBe(false);
    expect(exportYM(null).ok).toBe(false);
    expect(exportYM([f(1, 2)], { version: 'YM3!' }).error).toContain('YM5! or YM6!');
    expect(exportYM([f(1, 2)], { loopFrame: 1 }).error).toContain('loop');
    expect(exportYM([f(1, 2)], { loopFrame: -1 }).ok).toBe(false);
    expect(exportYM([f(1, 2)], { clock: 0 }).ok).toBe(false);
    expect(exportYM([f(1, 2)], { clock: 2 ** 32 }).ok).toBe(false);
    expect(exportYM([f(1, 2)], { rate: 0 }).ok).toBe(false);
    expect(exportYM([f(1, 2)], { rate: 65536 }).ok).toBe(false);
    expect(exportYM([f(1, 2)], { rate: 50.5 }).ok).toBe(false);
    expect(() => writeYM([[1, 2, 3]])).toThrow('14 register values');
    expect(exportYM([f(1, 2)])).toMatchObject({ ok: true, warnings: [] });
    expect(exportYM([], { loopFrame: 0 }).ok).toBe(true);
  });
});

describe('reading files saved by a real program', () => {
  // The five fixture songs as a reference player saved them (tests/fixtures/ym/),
  // and the same songs recorded as register streams at the same time.
  const names = readdirSync('tests/fixtures/ym').filter((x) => x.endsWith('.ref.ym')).map((x) => x.replace('.ref.ym', ''));

  it('there are five', () => {
    expect(names.sort()).toEqual(['effects', 'envelope-bass', 'noise-drums', 'ornaments', 'tones']);
  });

  it.each(names)('%s.ref.ym: every register of every frame is what the register-stream recording holds', (name) => {
    const r = importYM(readFileSync(`tests/fixtures/ym/${name}.ref.ym`));
    expect(r.ok).toBe(true);
    const recorded = readPSG(readFileSync(`tests/golden/fixtures/${name}.psg`));
    expect(r.frames.length).toBe(recorded.length);
    expect(asLists(r.frames)).toEqual(asLists(recorded));
  });

  it.each(names)('%s.ref.ym: version, clock, rate, texts and wrapping are read', (name) => {
    const r = importYM(readFileSync(`tests/fixtures/ym/${name}.ref.ym`));
    const song = require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')));
    expect(r).toMatchObject({
      version: 'YM6!', clock: 1773400, rate: 50, loopFrame: 0, interleaved: true,
      title: song.title, author: song.author,
      wrapped: { method: '-lh5-', filename: 'Ay_Emul.ym' },
      effects: { digidrums: 0, frames: 0 },
      warnings: [],
    });
    expect(r.comment.length).toBeGreaterThan(0);
    expect(isYM(readFileSync(`tests/fixtures/ym/${name}.ref.ym`))).toBe(true);
  });

  it.each(names)('%s: written again by the app and read back, it is the same music', (name) => {
    const r = importYM(readFileSync(`tests/fixtures/ym/${name}.ref.ym`));
    const again = importYM(writeYM(r.frames, { version: r.version, clock: r.clock, rate: r.rate, loopFrame: r.loopFrame, title: r.title, author: r.author, comment: r.comment }));
    expect(asLists(again.frames)).toEqual(asLists(r.frames));
    expect(again).toMatchObject({ version: 'YM6!', clock: 1773400, rate: 50, title: r.title, author: r.author, comment: r.comment });
    // And unwrapped, the app's file is byte for byte the one the program made.
    const theirs = unwrapLha(readFileSync(`tests/fixtures/ym/${name}.ref.ym`)).data;
    const ours = writeYM(r.frames, { lha: false, version: r.version, clock: r.clock, rate: r.rate, loopFrame: r.loopFrame, title: r.title, author: r.author, comment: r.comment });
    expect(Array.from(ours)).toEqual(Array.from(theirs));
  });
});

describe('reading YM5 and YM6', () => {
  const frames = [f(10, 15, 8), f(20, 12), f(30, 9, 0)];

  it('reads a file assembled by hand from the layout', () => {
    const r = importYM(ym5(frames, { clock: 1750000, rate: 48, loop: 2, title: 'T', author: 'A', comment: 'C' }));
    expect(r).toMatchObject({ ok: true, version: 'YM5!', clock: 1750000, rate: 48, loopFrame: 2, title: 'T', author: 'A', comment: 'C',
      interleaved: true, wrapped: null, clockAssumed: false, warnings: [] });
    expect(asLists(r.frames)).toEqual(frames);
    expect(r.frames[0] instanceof Uint8Array).toBe(true);
    expect(importYM(ym5(frames, { id: 'YM6!' })).version).toBe('YM6!');
  });

  it('reads register data stored frame by frame', () => {
    const data = frames.flatMap((fr) => [...fr, 0, 0]);
    const r = importYM(ym5(frames, { attributes: 0, data }));
    expect(r.interleaved).toBe(false);
    expect(asLists(r.frames)).toEqual(frames);
  });

  it('skips additional header data and digidrum samples, and says the samples were left out', () => {
    const r = importYM(ym5(frames, { extra: [1, 2, 3, 4, 5], drums: [[9, 9, 9], [], [7, 7, 7, 7, 7, 7]], title: 'After drums' }));
    expect(r.ok).toBe(true);
    expect(r.title).toBe('After drums');
    expect(asLists(r.frames)).toEqual(frames);
    expect(r.effects.digidrums).toBe(3);
    expect(r.warnings.length).toBe(1);
    expect(r.warnings[0]).toBe('The file holds 3 sampled drum sounds, which the chip cannot play by itself. They are left out.');
    const one = importYM(ym5(frames, { drums: [[9, 9, 9]] }));
    expect(one.warnings).toEqual(['The file holds 1 sampled drum sound, which the chip cannot play by itself. It is left out.']);
  });

  it('leaves out the Atari timer effects: the spare bits and registers 14 and 15 are dropped, and it says how many frames', () => {
    const odd = [
      [0x11, 0x3f, 0x22, 0x52, 0x33, 0xf1, 0x9f, 0x38, 0x4f, 0x10, 0xf5, 1, 2, 0x18, 0x21, 0x04],   // effect bits everywhere
      [0x11, 0x0f, 0x22, 0x02, 0x33, 0x01, 0x1f, 0x38, 0x0f, 0x10, 0x15, 1, 2, 0xff, 0, 0],         // none
      [0x11, 0x0f, 0x22, 0x02, 0x33, 0x01, 0x1f, 0x38, 0x0f, 0x10, 0x15, 1, 2, 0xff, 0, 9],         // register 15 only
    ];
    const r = importYM(ym5(odd, { data: interleave(odd) }));
    expect(asLists(r.frames)).toEqual([
      [0x11, 0x0f, 0x22, 0x02, 0x33, 0x01, 0x1f, 0x38, 0x0f, 0x10, 0x15, 1, 2, 0x08],
      [0x11, 0x0f, 0x22, 0x02, 0x33, 0x01, 0x1f, 0x38, 0x0f, 0x10, 0x15, 1, 2, 0xff],
      [0x11, 0x0f, 0x22, 0x02, 0x33, 0x01, 0x1f, 0x38, 0x0f, 0x10, 0x15, 1, 2, 0xff],
    ]);
    expect(r.effects.frames).toBe(2);
    expect(r.warnings.length).toBe(1);
    expect(r.warnings[0]).toBe('2 frames carry effects made with the Atari ST\'s timers, which are not chip registers. They are left out.');
    const one = importYM(ym5(odd.slice(1), { data: interleave(odd.slice(1)) }));
    expect(one.warnings).toEqual(['1 frame carries effects made with the Atari ST\'s timers, which are not chip registers. They are left out.']);
  });

  it('the envelope shape: 0xFF means "not written"; anything else is a shape, 0 to 15', () => {
    const shapes = [0xff, 0, 15, 0x0e, 0xfe].map((s) => f(1, 16, s));
    const r = importYM(ym5(shapes));
    expect(r.frames.map((x) => x[13])).toEqual([0xff, 0, 15, 14, 14]);
    expect(r.effects.frames).toBe(1);                              // 0xFE has spare bits set
  });

  it('a loop frame past the end, or a file without End!, is repaired and reported', () => {
    const late = importYM(ym5(frames, { loop: 3 }));
    expect(late.loopFrame).toBe(0);
    expect(late.warnings[0]).toContain('loop');
    const open = importYM(ym5(frames, { noEnd: true }));
    expect(asLists(open.frames)).toEqual(frames);
    expect(open.warnings[0]).toContain('End!');
  });

  it('a clock or rate of 0 is not believed: the usual values are used, and it says so', () => {
    const b = ym5(frames);
    b.set([0, 0, 0, 0, 0, 0], 22);
    const r = importYM(b);
    expect(r).toMatchObject({ clock: 2000000, rate: 50, clockAssumed: true });
    expect(r.warnings.length).toBe(1);
  });

  it('refuses a file that says it has more frames than it holds, or lacks its check text', () => {
    expect(importYM(ym5(frames, { count: 4 })).ok).toBe(false);
    expect(importYM(ym5(frames, { count: 0x7fffffff })).error).toContain('cut short');
    const b = ym5(frames);
    b[5] = 0x45;
    expect(importYM(b).error).toContain('LeOnArD!');
  });
});

describe('reading the older versions', () => {
  const frames = [f(10, 15, 8), f(20, 12), f(30, 9, 0)];
  const old = (id, tail = []) => Uint8Array.from([...ascii(id), ...interleave(frames, 14), ...tail]);

  it('YM3! and YM2!: 14 registers a frame, register by register, nothing else', () => {
    for (const id of ['YM3!', 'YM2!']) {
      const r = importYM(old(id));
      expect(r.ok, id).toBe(true);
      expect(r.version).toBe(id);
      expect(asLists(r.frames)).toEqual(frames);
      expect(r).toMatchObject({ loopFrame: 0, title: '', author: '', comment: '', interleaved: true });
    }
  });

  it('they do not say which chip clock or rate: the Atari ST\'s 2 MHz and 50 a second are assumed, and it says so', () => {
    const r = importYM(old('YM3!'));
    expect(r).toMatchObject({ clock: 2000000, rate: 50, clockAssumed: true });
    expect(r.warnings.length).toBe(1);
    expect(r.warnings[0]).toBe('The file does not say which chip clock or player rate it was made for. The Atari ST\'s 2,000,000 Hz and 50 frames a second are assumed.');
  });

  it('YM3b: the same with a loop frame in its last four bytes', () => {
    const r = importYM(old('YM3b', be32(2)));
    expect(r.version).toBe('YM3b');
    expect(r.loopFrame).toBe(2);
    expect(asLists(r.frames)).toEqual(frames);
    expect(importYM(old('YM3b', be32(9))).loopFrame).toBe(0);     // past the end: repaired
  });

  it('a YM3 whose length is not a whole number of frames is read as far as whole frames go, and says so', () => {
    const r = importYM(Uint8Array.from([...old('YM3!'), 1, 2, 3]));
    expect(r.ok).toBe(true);
    expect(r.frames.length).toBe(3);
    expect(r.warnings.some((w) => w.includes('3 byte'))).toBe(true);
  });

  it('YM4!: like YM5 but with no clock, rate or additional data in the header', () => {
    const bytes = Uint8Array.from([
      ...ascii('YM4!'), ...ascii('LeOnArD!'), ...be32(3), ...be32(1), ...be16(1), ...be32(1),
      ...be32(2), 5, 6,                                             // one digidrum
      ...ascii('Name'), 0, ...ascii('Who'), 0, ...ascii('Note'), 0,
      ...interleave(frames), ...ascii('End!'),
    ]);
    const r = importYM(bytes);
    expect(r).toMatchObject({ ok: true, version: 'YM4!', loopFrame: 1, title: 'Name', author: 'Who', comment: 'Note', clock: 2000000, rate: 50, clockAssumed: true });
    expect(asLists(r.frames)).toEqual(frames);
    expect(r.effects.digidrums).toBe(1);
    // The layout of YM4 is from the published description only; no file of
    // that version has been seen. So it must add up exactly or be refused.
    const wrong = Uint8Array.from([...bytes.slice(0, bytes.length - 4), 0, 0, ...ascii('End!')]);
    expect(importYM(wrong).ok).toBe(false);
    expect(importYM(wrong).error).toContain('YM4');
  });
});

describe('wrapping', () => {
  const frames = randomFrames(40, 11);

  it('reads a file in an archive and says how it was wrapped', () => {
    const r = importYM(writeYM(frames));
    expect(r.wrapped).toEqual({ method: '-lh5-', filename: 'song.ym' });
    expect(asLists(r.frames)).toEqual(asLists(frames));
  });

  it('a compressed archive is what is written unless the bare file is asked for; a stored archive is not offered', () => {
    const bare = writeYM(frames, { lha: false });
    expect(isLha(bare)).toBe(false);
    expect(String.fromCharCode(...bare.slice(0, 4))).toBe('YM5!');
    for (const options of [{}, { lha: true }, { lha: 'stored' }, { lha: '-lh0-' }]) {
      const inner = unwrapLha(writeYM(frames, options));
      expect(inner.method).toBe('-lh5-');
      expect(Array.from(inner.data)).toEqual(Array.from(bare));
    }
  });

  it('a stored archive made elsewhere is still read', () => {
    const r = importYM(wrapLh0('old.ym', writeYM(frames, { lha: false })));
    expect(r.wrapped).toEqual({ method: '-lh0-', filename: 'old.ym' });
    expect(asLists(r.frames)).toEqual(asLists(frames));
  });

  it('an archive that holds something else, or is damaged, is refused with the reason', () => {
    expect(importYM(wrapLh0('readme.txt', Uint8Array.from(ascii('hello there, this is not music')))).error).toContain('not a YM');
    const b = Uint8Array.from(writeYM(frames));
    b[b.length - 20] ^= 0x40;
    expect(importYM(b).ok).toBe(false);
  });

  it('isYM knows a YM file, wrapped or not, and nothing else', () => {
    expect(isYM(writeYM(frames))).toBe(true);
    expect(isYM(writeYM(frames, { lha: false }))).toBe(true);
    expect(isYM(Uint8Array.from([...ascii('YM3!'), 1, 2]))).toBe(true);
    expect(isYM(wrapLh0('readme.txt', Uint8Array.from(ascii('hello there, this is not music'))))).toBe(false);
    expect(isYM(Uint8Array.from(ascii('YM7!xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx')))).toBe(false);
    expect(isYM(new Uint8Array(3))).toBe(false);
    expect(isYM(null)).toBe(false);
    expect(isYM('YM5!LeOnArD!')).toBe(false);
  });
});

describe('damaged files', () => {
  const good = writeYM(randomFrames(30, 5), { lha: false, title: 'Title', author: 'Author', comment: 'Comment' });

  it('a file cut short at any point is refused or repaired, never a crash', () => {
    for (let n = 0; n < good.length; n++) {
      const r = importYM(good.slice(0, n));
      expect(typeof r.ok, `cut at ${n}`).toBe('boolean');
      if (r.ok) expect(r.frames.every((x) => x.length === 14)).toBe(true);
    }
    const wrapped = writeYM(randomFrames(30, 5));
    for (let n = 0; n < wrapped.length; n += 7) expect(typeof importYM(wrapped.slice(0, n)).ok).toBe('boolean');
  });

  it('500 files with random bytes changed are each refused or give whole frames', () => {
    const random = rng(77);
    for (let i = 0; i < 500; i++) {
      const b = Uint8Array.from(good);
      const changes = 1 + Math.floor(random() * 4);
      for (let c = 0; c < changes; c++) b[Math.floor(random() * b.length)] = Math.floor(random() * 256);
      const r = importYM(b);
      expect(typeof r.ok).toBe('boolean');
      if (r.ok) {
        expect(r.frames.every((x) => x instanceof Uint8Array && x.length === 14)).toBe(true);
        expect(r.loopFrame < Math.max(1, r.frames.length)).toBe(true);
        for (const x of r.frames) {
          expect(x[1] <= 15 && x[3] <= 15 && x[5] <= 15 && x[6] <= 31 && x[8] <= 31 && x[9] <= 31 && x[10] <= 31).toBe(true);
          expect(x[13] === 0xff || x[13] <= 15).toBe(true);
        }
      }
    }
  });

  it('anything that is not a YM file is refused with a reason, without throwing', () => {
    for (const bad of [null, undefined, 'YM5!', 42, {}, [], new Uint8Array(0), new Uint8Array(200), Uint8Array.from(ascii('PSG\u001a'))]) {
      const r = importYM(bad);
      expect(r.ok).toBe(false);
      expect(typeof r.error).toBe('string');
    }
  });
});

describe('round trips', () => {
  it('every register of every frame survives, whatever the options, including which frames write the envelope shape', () => {
    const frames = randomFrames(300, 9);
    for (const version of ['YM5!', 'YM6!']) {
      for (const lha of [true, false]) {
        for (const interleaved of [true, false]) {
          const r = importYM(writeYM(frames, { version, lha, interleaved, clock: 1750000, rate: 48, loopFrame: 299, title: 'A', author: 'B', comment: 'C' }));
          expect(r).toMatchObject({ ok: true, version, interleaved, clock: 1750000, rate: 48, loopFrame: 299, title: 'A', author: 'B', comment: 'C', warnings: [] });
          expect(asLists(r.frames)).toEqual(asLists(frames));
        }
      }
    }
  });

  it('a second trip gives the same bytes', () => {
    const frames = randomFrames(60, 2);
    const once = writeYM(frames, { title: 'x' });
    const r = readYM(once);
    expect(Array.from(writeYM(r.frames, { title: r.title, clock: r.clock, rate: r.rate, loopFrame: r.loopFrame }))).toEqual(Array.from(once));
  });

  it('a real PT3 song: imported, sequenced, written as YM and read back, every frame is the same', () => {
    const song = importPT3(readFileSync('tests/golden/pt3/moonlight.pt3')).song;
    const played = sequenceSong(song);
    const bytes = writeYM(played.frames, { clock: song.target.clock, rate: song.target.rate, loopFrame: played.loop.carried ? played.loopFrame : 0, title: song.title, author: song.author });
    const r = importYM(bytes);
    expect(r.frames.length).toBe(played.frames.length);
    expect(asLists(r.frames)).toEqual(asLists(played.frames));
    expect(r).toMatchObject({ clock: 1773400, rate: 50, loopFrame: played.loopFrame, title: song.title, author: song.author });
  });

  it('a held note costs 16 bytes a frame unwrapped: the format stores every register of every frame', () => {
    const frames = Array.from({ length: 100 }, () => f(10, 15));
    expect(writeYM(frames, { lha: false }).length).toBe(34 + 3 + 100 * 16 + 4);
  });
});
