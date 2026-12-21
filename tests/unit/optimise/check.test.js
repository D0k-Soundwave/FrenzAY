// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-004, BGN-003; roadmap M6.3. The sound quality check
// (docs/08-sound-optimisation.md, "Sound quality check"): each rule finds
// its case in a song made to cause it, gives its one-click fix, and the fix
// clears it. Safe fixes (levels only, never a note or its timing) are the
// ones Check my song makes by itself; the rest are listed. A song of parts
// has its noise and buzz shared by the planner, whose fixes are the clash
// list's own (docs/design/clash-fixes.md); a song of cells is checked frame
// by frame from what each channel needs of the one noise and one envelope.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js'].forEach((f) => load(f));
load('src/allocator/planner.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/engine/render.js');
load('src/optimise/balance.js');
const App = load('src/optimise/check.js');
const core = App.core;
const opt = App.optimise;
const CLOCK = core.CLOCKS.ZX128;

// Instruments: 0 a plain tone; 1 tone and noise, noise offset 0; 2 noise
// offset 5; 3 the envelope.
const line = (o) => Object.assign({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o);
function cellSong(rows) {
  const s = core.createSong({ title: 'Cells', rows: rows || 16, speed: 3 });
  s.samples = [
    { name: '', loop: 0, frames: [line({})] },
    { name: '', loop: 0, frames: [line({ noise: true })] },
    { name: '', loop: 0, frames: [line({ noise: true, noiseOffset: 5 })] },
    { name: '', loop: 0, frames: [line({ env: true })] }
  ];
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const put = (s, ch, row, cell) => { App.core.positionCells(s.patterns[0])[ch][row] = cell; };
function partSong(parts, rows) {
  const s = core.createSong({ title: 'Parts', rows: rows || 32, speed: 3 });
  App.core.positionCells(s.patterns[0]).forEach((ch) => ch.fill(null));
  s.patterns[0].parts = parts;
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const rules = (r) => r.findings.map((f) => f.rule);
const find = (r, rule) => r.findings.find((f) => f.rule === rule);
// The error in cents of a note in the app's tuning, from the chip's rule.
function err(note) {
  const f = 440 * Math.pow(2, (note - 69) / 12);
  const p = Math.round(CLOCK / (16 * f));
  return 1200 * Math.log2(CLOCK / (16 * p) / f);
}

describe('out of tune: a note more than 15 cents from its pitch (OPT-004)', () => {
  it('a high Tune note is found with its error, and Octave down moves it where it is in tune', () => {
    // C8 (108) has a period of 26 on the 128K [C: 1,773,400 / (16 x 4,186) = 26.5].
    expect(Math.abs(err(108))).toBeGreaterThan(15);
    expect(Math.abs(err(96))).toBeLessThan(15);
    const s = partSong({ tune: [{ row: 0, length: 4, note: 72 }, { row: 4, length: 4, note: 108 }, { row: 8, length: 4, note: 108 }] });
    const r = opt.checkSong(heldSong(s));
    const f = find(r, 'out-of-tune');
    expect(f).toMatchObject({ part: 'tune', pattern: 0, row: 4, severity: 'fix', fix: 'octave-down', safe: false });
    expect(f.values).toEqual({ cents: Math.round(Math.abs(err(108))), n: 2 });
    expect(rules(r).filter((x) => x === 'out-of-tune').length).toBe(1);
    const fixed = opt.applyCheckFix(s, f);
    expect(fixed.patterns[0].parts.tune.map((n) => n.note)).toEqual([72, 96, 96]);
    expect(rules(opt.checkSong(fixed))).not.toContain('out-of-tune');
    expect(s.patterns[0].parts.tune[1].note).toBe(108);
  });

  it('a song of cells is checked channel by channel', () => {
    const s = cellSong();
    put(s, 1, 0, { note: 110, sample: 0 });
    const f = find(opt.checkSong(heldSong(s)), 'out-of-tune');
    expect(f).toMatchObject({ part: 'b', pattern: 0, row: 0, fix: 'octave-down' });
    expect(opt.applyCheckFix(s, f).patterns[0].channels['1B'][0].note).toBe(98);
  });
});

describe('two channels need different noise periods in one frame (cells)', () => {
  it('is found for the two channels, and Re-time moves the later note to where the clash ends', () => {
    const s = cellSong();
    put(s, 0, 0, { note: 60, sample: 1 });
    put(s, 0, 2, { note: 'off' });
    put(s, 1, 0, { note: 64, sample: 2 });
    const r = opt.checkSong(heldSong(s));
    const f = find(r, 'noise-clash');
    expect(f).toMatchObject({ part: 'b', channels: ['a', 'b'], pattern: 0, row: 0, severity: 'fix', fix: 'retime', safe: false });
    // Rows 0 and 1 at 3 frames a row [C: 6 frames].
    expect(f.values).toEqual({ frames: 6 });
    const fixed = opt.applyCheckFix(s, f);
    expect(fixed.patterns[0].channels['1B'][0]).toBe(null);
    expect(fixed.patterns[0].channels['1B'][2]).toEqual({ note: 64, sample: 2 });
    expect(rules(opt.checkSong(fixed))).not.toContain('noise-clash');
  });

  it('the same noise period on both is no clash; with nowhere to move the note there is no fix button', () => {
    const same = cellSong();
    put(same, 0, 0, { note: 60, sample: 1 });
    put(same, 1, 0, { note: 64, sample: 1 });
    expect(rules(opt.checkSong(same))).not.toContain('noise-clash');
    const stuck = cellSong();
    put(stuck, 0, 0, { note: 60, sample: 1 });
    put(stuck, 1, 0, { note: 64, sample: 2 });
    expect(find(opt.checkSong(stuck), 'noise-clash').fix).toBe(null);
  });
});

describe('two channels need the envelope differently in one frame (cells)', () => {
  it('is found, and the software envelope plays the later note from its own volume', () => {
    const s = cellSong();
    put(s, 0, 0, { note: 36, sample: 3, envelope: { period: 100, shape: 8 } });
    put(s, 1, 0, { note: 43, sample: 3, envelope: { period: 200, shape: 8 } });
    const f = find(opt.checkSong(heldSong(s)), 'envelope-clash');
    expect(f).toMatchObject({ part: 'b', channels: ['a', 'b'], severity: 'fix', fix: 'soft-envelope', safe: false });
    const fixed = opt.applyCheckFix(s, f);
    expect(fixed.patterns[0].channels['1B'][0].envelope).toBe('off');
    expect(rules(opt.checkSong(fixed))).not.toContain('envelope-clash');
  });

  it('two channels on the same envelope are no clash', () => {
    const s = cellSong();
    put(s, 0, 0, { note: 36, sample: 3, envelope: { period: 100, shape: 8 } });
    put(s, 1, 0, { note: 48, sample: 3, envelope: { period: 100, shape: 8 } });
    expect(rules(opt.checkSong(heldSong(s)))).not.toContain('envelope-clash');
  });
});

describe('levels: too loud, and a part much quieter than the others', () => {
  it('all three channels at full level for a beat or more is too loud; Balance turns two down and is a safe fix', () => {
    const s = cellSong();
    [0, 1, 2].forEach((c) => put(s, c, 0, { note: 48 + c * 7, sample: 0 }));
    const f = find(opt.checkSong(heldSong(s)), 'too-loud');
    expect(f).toMatchObject({ pattern: 0, row: 0, severity: 'better', fix: 'balance', safe: true });
    const fixed = opt.applyCheckFix(s, f);
    expect(fixed.patterns[0].channels['1A'][0].volume).toBe(undefined);
    expect(fixed.patterns[0].channels['1B'][0].volume).toBe(13);
    expect(fixed.patterns[0].channels['1C'][0].volume).toBe(13);
    expect(rules(opt.checkSong(fixed))).not.toContain('too-loud');
  });

  it('full level for less than a beat is not too loud', () => {
    const s = cellSong();
    [0, 1, 2].forEach((c) => { put(s, c, 0, { note: 48 + c * 7, sample: 0 }); put(s, c, 3, { note: 'off' }); });
    expect(rules(opt.checkSong(heldSong(s)))).not.toContain('too-loud');
  });

  it('in a song of parts, Balance turns the Chords and the Bass of the block down two levels, the Tune kept', () => {
    const s = partSong({ tune: [{ row: 0, length: 8, note: 72 }], chords: [{ row: 0, length: 8, note: 60 }], bass: [{ row: 0, length: 8, note: 36, loudness: 12 }] });
    const fixed = opt.applyCheckFix(s, { rule: 'too-loud', fix: 'balance', pattern: 0, row: 0 });
    const p = fixed.patterns[0].parts;
    expect([p.tune[0].loudness, p.chords[0].loudness, p.bass[0].loudness]).toEqual([undefined, 13, 10]);
  });

  it('a part 10 dB or more under the loudest is much quieter; Rebalance brings it to two levels under, a safe fix', () => {
    // Level 8 is 18 dB under level 15 on the AY [C: 20 x log10(0.1266 / 1)].
    const s = cellSong();
    put(s, 0, 0, { note: 60, sample: 0 });
    put(s, 1, 0, { note: 64, sample: 0, volume: 8 });
    put(s, 0, 2, { note: 'off' });
    const f = find(opt.checkSong(heldSong(s)), 'quiet-part');
    expect(f).toMatchObject({ part: 'b', severity: 'better', fix: 'rebalance', safe: true });
    expect(f.values.db).toBe(18);
    const fixed = opt.applyCheckFix(s, f);
    expect(fixed.patterns[0].channels['1B'][0].volume).toBe(13);
    expect(rules(opt.checkSong(fixed))).not.toContain('quiet-part');
  });

  it('a part is measured as the loudness balance measures it: its RMS over the frames it sounds, so a sound that fades away is quieter than one held', () => {
    // Channel A plays a note that dies away in eight frames and then is
    // silent while it is held; B holds full level. Measured over the frames
    // each sounds, A is far quieter, though both start at full level.
    const s = cellSong(32);
    s.samples.push({ name: 'fades', loop: 8, frames: [15, 13, 11, 9, 7, 5, 3, 1, 0].map((v) => line({ volume: v })) });
    put(s, 0, 0, { note: 60, sample: 4, volume: 12 });
    put(s, 1, 0, { note: 64, sample: 0 });
    const m = Object.fromEntries(opt.partLoudness(heldSong(s)).parts.map((p) => [p.part, p.db]));
    const f = find(opt.checkSong(heldSong(s)), 'quiet-part');
    expect(f).toMatchObject({ part: 'a', fix: 'rebalance', safe: true });
    expect(f.values.db).toBe(Math.round(m.B - m.A));
    console.log('NOTE: a note fading away measured ' + (m.B - m.A).toFixed(1) + ' dB under one held at full level');
    const fixed = opt.applyCheckFix(s, f, { levelsOnly: true });
    expect(fixed.patterns[0].channels['1A'][0].volume > 12).toBe(true);
  });

  it('Rebalance, chosen by hand, also puts the Bass in the centre; made by Check my song by itself it changes levels only', () => {
    const s = cellSong();
    s.target.stereo = 'ACB';
    put(s, 0, 0, { note: 60, sample: 0 });
    put(s, 1, 0, { note: 36, sample: 0, volume: 8 });
    const f = find(opt.checkSong(heldSong(s)), 'quiet-part');
    expect(f).toMatchObject({ part: 'b', fix: 'rebalance' });
    const byHand = opt.applyCheckFix(s, f);
    expect(byHand.target.stereo).toBe('ABC');
    expect(byHand.patterns[0].channels['1B'][0].volume).toBe(13);
    const auto = opt.applySafeFixes(s);
    expect(auto.applied.map((x) => x.rule)).toContain('quiet-part');
    expect(auto.song.target.stereo).toBe('ACB');
    expect(auto.song.patterns[0].channels['1B'][0].volume).toBe(13);
  });

  it('a part 4 levels down (8.6 dB) is not much quieter', () => {
    const s = cellSong();
    put(s, 0, 0, { note: 60, sample: 0 });
    put(s, 1, 0, { note: 64, sample: 0, volume: 11 });
    expect(rules(opt.checkSong(heldSong(s)))).not.toContain('quiet-part');
  });
});

describe('ideas: a fast arpeggio, and room for an echo', () => {
  it('a sound whose arpeggio steps every frame is an idea; Slow down sets 2 frames a step', () => {
    const arp = App.presets.library.sounds.majorArpeggio;
    const s = partSong({ tune: [{ row: 0, length: 8, note: 60 }] });
    s.partSounds = { tune: { id: arp.id, name: arp.name, sound: JSON.parse(JSON.stringify(arp.sound)) } };
    const f = find(opt.checkSong(heldSong(s)), 'fast-arp');
    expect(f).toMatchObject({ part: 'tune', severity: 'idea', fix: 'slow-down', safe: false });
    expect(f.values).toEqual({ n: 1 });
    const fixed = opt.applyCheckFix(s, f);
    expect(App.core.soundForm.settingsOf(App.core.partSoundsOf(fixed).tune.sound).arp.speed).toBe(2);
    expect(rules(opt.checkSong(fixed))).not.toContain('fast-arp');
    expect(core.validateSong(heldSong(fixed)).ok).toBe(true);
  });

  it('the Chords playing a chord a note a frame is how the chip plays chords, not a fast arpeggio', () => {
    const s = partSong({ chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }] });
    expect(rules(opt.checkSong(heldSong(s)))).not.toContain('fast-arp');
  });

  it('a bar or more of rest after a Tune phrase is room for an echo; Add echo writes a soft copy a beat later', () => {
    const s = partSong({ tune: [{ row: 0, length: 2, note: 72 }, { row: 2, length: 4, note: 74 }] }, 32);
    const f = find(opt.checkSong(heldSong(s)), 'echo-room');
    expect(f).toMatchObject({ part: 'tune', pattern: 0, row: 6, severity: 'idea', fix: 'add-echo', safe: false });
    const fixed = opt.applyCheckFix(s, f);
    expect(fixed.patterns[0].parts.tune[2]).toEqual({ row: 6, length: 4, note: 74, loudness: 9 });
    expect(rules(opt.checkSong(fixed))).not.toContain('echo-room');
    expect(core.validateSong(heldSong(fixed)).ok).toBe(true);
  });

  it('a rest shorter than a bar is no room for an echo', () => {
    const s = partSong({ tune: [{ row: 0, length: 4, note: 72 }, { row: 16, length: 16, note: 74 }] }, 32);
    expect(rules(opt.checkSong(heldSong(s)))).not.toContain('echo-room');
  });
});

describe('Check my song: the safe fixes made, the rest listed', () => {
  it('applySafeFixes makes only the safe fixes, in one new song, and says which', () => {
    const s = cellSong();
    [0, 1, 2].forEach((c) => put(s, c, 0, { note: 48 + c * 7, sample: 0 }));
    put(s, 0, 4, { note: 110, sample: 0 });
    const before = JSON.stringify(s);
    const r = opt.applySafeFixes(s);
    expect(r.applied.map((f) => f.rule)).toEqual(['too-loud']);
    expect(JSON.stringify(s)).toBe(before);
    const after = opt.checkSong(r.song);
    expect(rules(after)).toContain('out-of-tune');
    expect(rules(after)).not.toContain('too-loud');
  });

  it('a clean song has nothing to look at; counts are by severity', () => {
    const s = partSong({ tune: [{ row: 0, length: 16, note: 72 }, { row: 16, length: 16, note: 74 }], bass: [{ row: 0, length: 32, note: 36 }] });
    const r = opt.checkSong(heldSong(s));
    expect(r.findings).toEqual([]);
    expect(r.counts).toEqual({ fix: 0, better: 0, idea: 0 });
  });

  it('every finding has a stable key, the same when the song is checked again', () => {
    const s = cellSong();
    put(s, 0, 0, { note: 60, sample: 1 });
    put(s, 1, 0, { note: 110, sample: 2 });
    const a = opt.checkSong(heldSong(s)).findings.map((f) => f.key);
    expect(a.length).toBeGreaterThan(1);
    expect(new Set(a).size).toBe(a.length);
    expect(opt.checkSong(heldSong(s)).findings.map((f) => f.key)).toEqual(a);
  });
});

describe('the songs the app ships', () => {
  it('the demo, the lesson and every example song have nothing that sounds wrong', () => {
    const songs = App.presets.songs;
    const all = [songs.demo, songs.lesson].concat(songs.examples);
    for (const def of all) {
      const r = opt.checkSong(App.ui.startModel.buildSong(def));
      expect([def.id, r.counts.fix]).toEqual([def.id, 0]);
    }
  });
});

describe('levels in a song of parts', () => {
  it('a Bass written soft is much quieter; Rebalance raises its notes and the finding goes', () => {
    const s = partSong({ tune: [{ row: 0, length: 16, note: 72 }, { row: 16, length: 16, note: 74 }], bass: [{ row: 0, length: 32, note: 36, loudness: 5 }] });
    const f = find(opt.checkSong(heldSong(s)), 'quiet-part');
    expect(f).toMatchObject({ part: 'bass', fix: 'rebalance', safe: true });
    const fixed = opt.applySafeFixes(s);
    expect(fixed.applied.map((x) => x.rule)).toEqual(['quiet-part']);
    expect(fixed.song.patterns[0].parts.bass[0].loudness).toBeGreaterThan(5);
    expect(rules(opt.checkSong(fixed.song))).not.toContain('quiet-part');
  });

  it('a safe fix that leaves its own finding standing is made again on what is measured, so the list never hands back what was fixed', () => {
    // A tune with a very high note and a Bass written soft: the first raise,
    // worked out on the chip's table, stops a hair short of the 10 dB line.
    const s = partSong({ tune: [{ row: 0, length: 16, note: 72 }, { row: 16, length: 16, note: 108 }], bass: [{ row: 0, length: 32, note: 36, loudness: 5 }] });
    const fixed = opt.applySafeFixes(s);
    expect(fixed.applied.map((x) => x.rule)).toEqual(['quiet-part']);
    expect(fixed.findings.map((x) => x.rule)).not.toContain('quiet-part');
    expect(rules(opt.checkSong(fixed.song))).not.toContain('quiet-part');
  });
});

describe('tab notes out of reach (NOT-009)', () => {
  it('a note no string reaches is found where it is, as an idea with no fix; a note in reach is not', () => {
    ['src/notation/index.js', 'src/notation/rhythm.js', 'src/notation/pitch.js', 'src/notation/frets.js', 'src/notation/drum-sound.js', 'src/notation/tab.js',
      'src/notation/tab-chords.js', 'src/notation/tab-entry.js', 'src/notation/score.js', 'src/notation/draw-model.js'].forEach((f) => load(f));
    const s = partSong({ tune: [{ row: 0, length: 4, note: 72 }, { row: 8, length: 4, note: 21 }] });
    const r = opt.checkSong(heldSong(s));
    const f = r.findings.filter((x) => x.rule === 'tab-reach');
    expect(f.length).toBe(1);
    expect(f[0]).toMatchObject({ severity: 'idea', part: 'tune', pattern: 0, row: 8, fix: null, safe: false });
    const ok = opt.checkSong(partSong({ tune: [{ row: 0, length: 4, note: 72 }] }));
    expect(rules(ok)).not.toContain('tab-reach');
  });
});
