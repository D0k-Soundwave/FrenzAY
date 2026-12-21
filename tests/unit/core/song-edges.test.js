// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-001, EDT-005, FMT-016, NFR-009, ENG-010. The song model beyond the
// main song test: defaults, every kind of fault, the optional lists, tuning
// tables, and each PT3 limit.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { checkSongShape } = require('../../helpers/song-shape.js');
const identity = require('../../helpers/identity.js');
const App = load('src/core/song.js');
const { createSong, validateSong, stereoOf, pt3Compatibility, CLOCKS, NOTE_MIN, NOTE_MAX, PT3_LIMITS } = App.core;

const FIXTURES = 'tests/golden/fixtures';
const fixture = (name) => require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(`${FIXTURES}/${name}.song.json`, 'utf8')));
const fixtureNames = readdirSync(FIXTURES).filter((f) => f.endsWith('.song.json')).map((f) => f.replace('.song.json', ''));
const plainFrame = () => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
// A valid song changed in one way; true if validateSong then rejects it. A new song holds its
// instruments stored (FMT-032, layout 23): an instrument's lines are its lanes.
const rejects = (change) => { const s = createSong(); change(s); return !validateSong(s).ok; };
// The errors of a new song changed in one way: a fault in an instrument is named at its place.
const faultsOf = (change) => { const s = createSong(); change(s); return validateSong(s).errors; };
const lanesOf = (s) => s.samples[0].lanes;

describe('the stereo width is part of the song (ENG-004)', () => {
  it('a new song is at full width, and a width can be asked for', () => {
    expect(createSong().target.stereoWidth).toBe(1);
    expect(createSong({ target: { stereoWidth: 0.4 } }).target.stereoWidth).toBe(0.4);
    expect(createSong({ target: { stereoWidth: 0 } }).target.stereoWidth).toBe(0);
    expect(validateSong(createSong({ target: { stereoWidth: 0.4 } })).ok).toBe(true);
  });

  it('only a number from 0 to 1 is a width', () => {
    for (const w of [-0.1, 1.01, '1', null, NaN, [1]]) expect(rejects((s) => { s.target.stereoWidth = w; }), String(w)).toBe(true);
    for (const w of [0, 0.5, 1]) expect(rejects((s) => { s.target.stereoWidth = w; }), String(w)).toBe(false);
  });

  it('a song saved without a width is still a song, and is at full width', () => {
    const s = createSong({ target: { stereo: 'ABC' } });
    delete s.target.stereoWidth;
    expect(validateSong(s, { firstNotes: false }).ok).toBe(true);
    expect(stereoOf(s)).toEqual({ stereo: 'ABC', stereoWidth: 1 });
    expect(stereoOf(createSong({ target: { stereoWidth: 0.25 } }))).toEqual({ stereo: 'ACB', stereoWidth: 0.25 });
  });
});

describe('createSong defaults', () => {
  it('a new song is for the 128K, the reference machine', () => {
    const s = createSong();
    expect(s.target).toEqual({ machine: 'ZX128', chips: 1, chipType: ['AY'], clock: 1773400, rate: 50, stereo: 'ACB', stereoWidth: 1 });
    expect(s.title).toBe('');
    expect(s.author).toBe('');
    expect(s.tuning).toEqual({ kind: 'machine' });
    expect(s.loopPosition).toBe(0);
    expect(s.positions).toEqual([0]);
  });

  it('starts with one empty 64-row pattern, a plain sample and the empty ornament', () => {
    const s = createSong();
    expect(s.patterns.length).toBe(1);
    expect(s.patterns[0].rows).toBe(64);
    expect(App.core.positionCells(s.patterns[0]).length).toBe(3);
    for (const ch of App.core.positionCells(s.patterns[0])) expect(ch).toEqual(Array(64).fill(null));
    // Held as stored (FMT-032, layout 23): the plain sample's lanes and the editor it belongs to.
    expect(s.samples.map((x) => App.core.instrumentForm.editable(x))).toEqual([{ name: '', loop: 0, frames: [plainFrame()] }]);
    expect(s.samples[0].labels).toEqual({ editor: 'table' });
    expect(s.samples[0].frames).toBe(undefined);
    expect(s.ornaments).toEqual([{ name: '', loop: 0, steps: [0] }]);
  });

  it('has the timing and key the notation view needs, and the lists Simple view needs', () => {
    const s = createSong();
    expect(s.rowsPerBeat).toBe(4);
    expect(s.timeSignature).toEqual({ beats: 4, unit: 4 });
    expect(s.key).toEqual({ fifths: 0, mode: 'major' });
    // Off in the song model, which is Pro view's new song; a new song in
    // Simple view starts locked (simple-model.test.js, ui.newSong).
    expect(s.scaleLock).toBe(false);
    for (const name of ['parts', 'kits', 'chordTrack', 'sections', 'sources']) expect(s[name]).toEqual([]);
  });

  it('takes the machine clock and chip count from the machine', () => {
    expect(createSong({ target: { machine: 'PENTAGON' } }).target).toMatchObject({ clock: CLOCKS.PENTAGON, chips: 1 });
    const next = createSong({ target: { machine: 'NEXT' } });
    expect(next.target).toMatchObject({ clock: CLOCKS.ZX128, chips: 3, chipType: ['AY', 'AY', 'AY'] });
    expect(App.core.positionCells(next.patterns[0]).length).toBe(9);
  });

  it('takes the options it is given', () => {
    const s = createSong({ title: 'Sunrise', author: 'Me', speed: 3, rows: 16, profile: 'showcase',
      target: { chipType: 'YM', stereo: 'MONO' } });
    expect(s).toMatchObject({ title: 'Sunrise', author: 'Me', speed: 3 });
    expect(s.patterns[0].rows).toBe(16);
    expect(s.meta.profile).toBe('showcase');
    expect(s.target).toMatchObject({ chipType: ['YM'], stereo: 'MONO' });
    expect(createSong({ target: { machine: 'NEXT', chipType: ['AY', 'YM', 'AY'] } }).target.chipType).toEqual(['AY', 'YM', 'AY']);
  });

  it('refuses options that cannot make a valid song', () => {
    expect(() => createSong({ target: { machine: 'C64' } })).toThrow(RangeError);
    expect(() => createSong({ target: { chips: 5 } })).toThrow(RangeError);
    expect(() => createSong({ rows: 0 })).toThrow(RangeError);
    expect(() => createSong({ speed: 0 })).toThrow(RangeError);
    expect(() => createSong({ target: { stereo: 'SURROUND' } })).toThrow(RangeError);
    expect(() => createSong({ target: { chips: 2, chipType: ['AY'] } })).toThrow(RangeError);
    expect(() => createSong({ profile: 'loud' })).toThrow(RangeError);
  });

  it('says what made it, read from the identity file', () => {
    expect(createSong().meta.createdWith).toBe(`${identity.name} ${App.version}`);
    // The model's own code never holds the name.
    expect(readFileSync('src/core/song.js', 'utf8').toLowerCase()).not.toContain(identity.name.toLowerCase());
  });

  it('gives a separate song each time', () => {
    const a = createSong();
    const b = createSong();
    a.patterns[0].channels['1A'][0] = { note: 60 };
    a.samples[0].lanes.volume.steps[0] = 3;
    expect(b.patterns[0].channels['1A'][0]).toBe(null);
    expect(b.samples[0].lanes.volume.steps[0]).toBe(15);
  });

  it('is plain data: it survives being saved as text and read back', () => {
    const s = createSong({ title: 'Round trip', target: { machine: 'NEXT' } });
    const back = JSON.parse(JSON.stringify(s));
    expect(back).toEqual(s);
    expect(validateSong(back, { firstNotes: false }).ok).toBe(true);
  });

  it('passes the independent shape check written from the architecture document', () => {
    expect(checkSongShape(createSong())).toEqual([]);
    expect(checkSongShape(createSong({ target: { machine: 'NEXT' } }))).toEqual([]);
  });
});

describe('validateSong', () => {
  it.each(fixtureNames)('accepts the fixture song %s', (name) => {
    expect(validateSong(fixture(name))).toEqual({ ok: true, errors: [] });
  });

  it('never throws, whatever it is given', () => {
    for (const junk of [null, undefined, 42, 'song', [], {}, { patterns: 7 }, { target: null, patterns: [null], samples: [3], ornaments: ['x'] },
      { patterns: [{ rows: 2, channels: [[{ effects: [null] }, 5], 'x', null] }] }]) {
      const r = validateSong(junk);
      expect(r.ok).toBe(false);
      expect(r.errors.length).toBeGreaterThan(0);
      expect(r.errors.every((e) => typeof e === 'string')).toBe(true);
    }
  });

  it('says where the fault is', () => {
    const s = createSong();
    s.patterns[0].channels['1B'][5] = { note: 60, sample: 4 };
    expect(validateSong(s).errors).toEqual(['patterns[0].channels.1B[5].sample: there is no sample 4']);
  });

  it('rejects each kind of fault in the song itself', () => {
    expect(rejects((s) => { s.formatVersion = 2; })).toBe(true);
    expect(rejects((s) => { s.title = 5; })).toBe(true);
    expect(rejects((s) => { delete s.target; })).toBe(true);
    expect(rejects((s) => { s.target.machine = 'C64'; })).toBe(true);
    expect(rejects((s) => { s.target.chips = 2; })).toBe(true);           // chipType and channels no longer match
    expect(rejects((s) => { s.target.chipType = ['SID']; })).toBe(true);
    expect(rejects((s) => { s.target.clock = 0; })).toBe(true);
    expect(rejects((s) => { s.target.rate = 50.5; })).toBe(true);
    expect(rejects((s) => { s.speed = 256; })).toBe(true);
    expect(rejects((s) => { s.positions = [1]; })).toBe(true);
    expect(rejects((s) => { s.loopPosition = 1; })).toBe(true);
    expect(rejects((s) => { s.patterns = []; })).toBe(true);
    expect(rejects((s) => { s.patterns[0].rows = 63; })).toBe(true);      // channels no longer match
    expect(rejects((s) => { delete s.patterns[0].channels['1C']; })).toBe(true);
    expect(rejects((s) => { s.patterns[0].name = 7; })).toBe(true);
    expect(rejects((s) => { s.meta.profile = 'loud'; })).toBe(true);
    expect(rejects((s) => { delete s.meta; })).toBe(true);
    expect(rejects((s) => { s.rowsPerBeat = 0; })).toBe(true);
    expect(rejects((s) => { s.timeSignature = { beats: 4, unit: 3 }; })).toBe(true);
    expect(rejects((s) => { s.key = { fifths: 8, mode: 'major' }; })).toBe(true);
    expect(rejects((s) => { s.key = { fifths: 0, mode: 'dorian' }; })).toBe(true);
    expect(rejects((s) => { s.scaleLock = 'yes'; })).toBe(true);
  });

  it('rejects each kind of fault in a cell', () => {
    const cell = (c) => (s) => { s.patterns[0].channels['1A'][0] = c; };
    expect(rejects(cell({}))).toBe(true);
    expect(rejects(cell(7))).toBe(true);
    expect(rejects(cell({ note: NOTE_MIN - 1 }))).toBe(true);
    expect(rejects(cell({ note: NOTE_MAX + 1 }))).toBe(true);
    expect(rejects(cell({ note: 60.5 }))).toBe(true);
    expect(rejects(cell({ note: 'rest' }))).toBe(true);
    expect(rejects(cell({ sample: 1 }))).toBe(true);
    expect(rejects(cell({ ornament: 1 }))).toBe(true);
    expect(rejects(cell({ volume: 0 }))).toBe(true);
    expect(rejects(cell({ volume: 16 }))).toBe(true);
    expect(rejects(cell({ noise: 32 }))).toBe(true);
    expect(rejects(cell({ placedAt: 64 }))).toBe(true);
    expect(rejects(cell({ envelope: 'on' }))).toBe(true);
    expect(rejects(cell({ envelope: { shape: 0, period: 10 } }))).toBe(true);
    expect(rejects(cell({ envelope: { shape: 15, period: 10 } }))).toBe(true);
    expect(rejects(cell({ envelope: { shape: 8, period: 70000 } }))).toBe(true);
    expect(rejects(cell({ effects: [] }))).toBe(true);
    expect(rejects(cell({ effects: [{ type: 'wobble' }] }))).toBe(true);
    expect(rejects(cell({ effects: [{ type: 'toString' }] }))).toBe(true);
    expect(rejects(cell({ effects: [{ type: 'speed' }] }))).toBe(true);
    expect(rejects(cell({ effects: [{ type: 'speed', frames: 3, extra: 1 }] }))).toBe(true);
    expect(rejects(cell({ effects: [{ type: 'slide', delay: 1, step: 0.5 }] }))).toBe(true);
    expect(rejects(cell({ colour: 'red' }))).toBe(true);
  });

  it('accepts every kind of good cell, at the edges of each range', () => {
    const s = createSong();
    const ch = s.patterns[0].channels['1A'];
    ch[0] = { note: NOTE_MIN, sample: 0, ornament: 0, volume: 1, noise: 0, envelope: { shape: 1, period: 0 } };
    ch[1] = { note: NOTE_MAX, volume: 15, noise: 31, envelope: { shape: 14, period: 65535 }, placedAt: 63 };
    ch[2] = { note: 'off' };
    ch[3] = { envelope: 'off' };
    ch[4] = { effects: [{ type: 'slide', delay: 1, step: -4 }, { type: 'portamento', delay: 1, step: 12 },
      { type: 'samplePosition', line: 4 }, { type: 'ornamentPosition', step: 2 }, { type: 'onOff', on: 3, off: 2 },
      { type: 'envelopeSlide', delay: 2, step: 3 }, { type: 'speed', frames: 3 }] };
    expect(validateSong(s).errors).toEqual([]);
  });

  it('rejects each kind of fault in a sample or an ornament', () => {
    // An instrument's lines are held as its lanes (FMT-032): each fault a table line could hold is
    // a fault in a lane step, named at its place.
    const at = (change, where) => {
      const e = faultsOf(change);
      expect(e.some((x) => x.indexOf(where) === 0), where + ' in: ' + e.join('; ')).toBe(true);
    };
    at((s) => { lanesOf(s).volume.steps = []; }, 'samples[0].lanes.volume.steps');
    at((s) => { lanesOf(s).volume.loop = 1; }, 'samples[0].lanes.volume.loop');
    at((s) => { s.samples[0].name = null; }, 'samples[0].name');
    at((s) => { lanesOf(s).switches.steps[0] = { tone: 1 }; }, 'samples[0].lanes.switches.steps[0]');
    at((s) => { lanesOf(s).volume.steps[0] = 16; }, 'samples[0].lanes.volume.steps[0]');
    at((s) => { lanesOf(s).noise.steps[0] = { offset: 16 }; }, 'samples[0].lanes.noise.steps[0]');
    at((s) => { lanesOf(s).buzz.steps[0] = { offset: -17 }; }, 'samples[0].lanes.buzz.steps[0]');
    at((s) => { lanesOf(s).volume.steps[0] = { level: 15, slide: 2 }; }, 'samples[0].lanes.volume.steps[0]');
    at((s) => { lanesOf(s).pitch.steps[0] = { keep: 1 }; }, 'samples[0].lanes.pitch.steps[0]');
    at((s) => { lanesOf(s).switches.steps[0].loud = true; }, 'samples[0].lanes.switches.steps[0]');
    at((s) => { delete lanesOf(s).pitch; }, 'samples[0].lanes');
    at((s) => { s.samples[0].frames = []; }, 'samples[0].frames');
    at((s) => { s.samples[0].loop = 0; }, 'samples[0].loop');
    // An instrument as the editors hold it (a table's frames and loop, a lane sound's lanes) is not
    // a song's: memory and the file hold every instrument stored.
    at((s) => { s.samples[0] = App.core.instrumentForm.fromStored(s.samples[0]); }, 'samples[0]: must be held as stored');
    at((s) => { s.samples[0] = { name: 'Lanes', lanes: { volume: { steps: [{ volume: 9 }], hold: true } } }; }, 'samples[0]: must be held as stored');
    expect(rejects((s) => { s.samples[0].range = { low: 70, high: 60 }; })).toBe(true);
    expect(rejects((s) => { s.samples[0].usesBuzz = 'yes'; })).toBe(true);
    expect(rejects((s) => { s.ornaments = []; })).toBe(true);
    expect(rejects((s) => { s.ornaments[0] = { name: '', loop: 0, steps: [0, 1] }; })).toBe(true);
    expect(rejects((s) => { s.ornaments.push({ name: 'x', loop: 3, steps: [0, 4, 7] }); })).toBe(true);
    expect(rejects((s) => { s.ornaments.push({ name: 'x', loop: 0, steps: [] }); })).toBe(true);
    expect(rejects((s) => { s.ornaments.push({ name: 'x', loop: 0, steps: [0.5] }); })).toBe(true);
  });

  it('accepts the library details and the PT3 round-trip fields on a sample', () => {
    const s = createSong();
    s.samples[0] = App.core.instrumentForm.toStored({
      name: 'Bass', loop: 0, family: 'bass', range: { low: 28, high: 60 }, liteId: 'bass-lite',
      usesBuzz: true, usesNoise: false, fixedPitch: false, meta: { simple: { punch: 5 } },
      frames: [{ ...plainFrame(), envOffset: -3, pitchAccumulates: true, offsetAccumulates: false }],
    });
    expect(validateSong(s).errors).toEqual([]);
  });

  it('checks the optional lists: parts, kits, chord track, sections, sources', () => {
    const s = createSong();
    s.positions = [0, 0, 0];
    // A kit's drums are sounds of the song's sounds list, the kit's id their label (FMT-033, layout 21).
    s.kits = [{ id: 'kit1', name: 'Kit' }];
    s.palette = { name: '', sounds: [{ id: '#1', name: 'Kick', kind: 'instrument', kit: 'kit1', sample: 0 }] };
    s.parts = [{ id: 'lead', name: 'Lead', priority: 3, colour: 'part-1' }, { id: 'drums', name: 'Drums', priority: 2, kitId: 'kit1' }];
    s.chordTrack = [{ bar: 0, chord: 'C' }, { bar: 2, chord: 'Am' }];
    s.sections = [{ name: 'Intro', from: 0, to: 1 }, { name: 'Verse', from: 2, to: 2 }];
    s.sources = [{ file: 'tune.mid', method: 'midi' }];
    expect(validateSong(s).errors).toEqual([]);

    const broken = (change) => { const c = JSON.parse(JSON.stringify(s)); change(c); return !validateSong(c).ok; };
    expect(broken((c) => { c.parts[1].id = 'lead'; })).toBe(true);                 // id used twice
    expect(broken((c) => { c.parts[1].kitId = 'nope'; })).toBe(true);              // no such kit
    expect(broken((c) => { c.parts[0].priority = -1; })).toBe(true);
    expect(broken((c) => { c.parts = 'lead'; })).toBe(true);
    expect(broken((c) => { c.palette.sounds[0].sample = 3; })).toBe(true);         // no such sample (the kit's drum, FMT-033)
    expect(broken((c) => { c.kits.push({ id: 'kit1', name: 'Again' }); })).toBe(true);
    expect(broken((c) => { c.chordTrack[0].chord = ''; })).toBe(true);
    expect(broken((c) => { c.chordTrack[0].bar = -1; })).toBe(true);
    expect(broken((c) => { c.sections[0].to = 3; })).toBe(true);                   // past the last position
    expect(broken((c) => { c.sections[1] = { name: 'Back', from: 2, to: 1 }; })).toBe(true);
    expect(broken((c) => { c.sources[0] = { file: 'x' }; })).toBe(true);
  });

  it('a song may carry its own note table, as an imported song does', () => {
    const s = createSong();
    s.tuning = { kind: 'table', name: 'Imported table 1', firstNote: 24, periods: Array.from({ length: 96 }, (_, i) => Math.max(1, 3832 >> Math.floor(i / 12))) };
    expect(validateSong(s).errors).toEqual([]);
    const bad = (change) => { const c = JSON.parse(JSON.stringify(s)); change(c); return !validateSong(c).ok; };
    expect(bad((c) => { c.tuning.periods.pop(); })).toBe(true);
    expect(bad((c) => { c.tuning.periods[5] = 0; })).toBe(true);
    expect(bad((c) => { c.tuning.periods[5] = 5000; })).toBe(true);
    expect(bad((c) => { delete c.tuning.name; })).toBe(true);
    expect(bad((c) => { c.tuning.kind = 'magic'; })).toBe(true);
    expect(bad((c) => { c.tuning = 'machine'; })).toBe(true);
  });

  it('agrees with the independent shape check on damaged fixture songs', () => {
    const damage = [
      (s) => { s.speed = 0; }, (s) => { s.positions = [9]; }, (s) => { s.samples[0].loop = 99; },
      (s) => { s.patterns[0].channels['1A'][0] = { note: 300 }; }, (s) => { s.ornaments[0].steps = [1]; },
      (s) => { s.patterns[0].channels['1C'].push(null); }, (s) => { s.target.stereo = 'WIDE'; }, (s) => { s.target.stereoWidth = 1.5; },
    ];
    for (const name of fixtureNames) {
      for (const change of damage) {
        const s = fixture(name);
        change(s);
        expect(validateSong(s).ok, name).toBe(false);
        expect(checkSongShape(s).length > 0, name).toBe(true);
      }
    }
  });
});

describe('effect numbers are held to what each effect can mean', () => {
  const withEffect = (fx) => {
    const s = createSong({ rows: 4 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, effects: [fx] };
    return validateSong(s);
  };

  it('accepts each effect at both ends of its range', () => {
    const good = [
      { type: 'slide', delay: 0, step: -32768 }, { type: 'slide', delay: 255, step: 32767 },
      { type: 'portamento', delay: 0, step: -32768 }, { type: 'portamento', delay: 255, step: 32768 },
      { type: 'samplePosition', line: 0 }, { type: 'samplePosition', line: 255 },
      { type: 'ornamentPosition', step: 0 }, { type: 'ornamentPosition', step: 255 },
      { type: 'onOff', on: 0, off: 0 }, { type: 'onOff', on: 255, off: 255 },
      { type: 'envelopeSlide', delay: 0, step: -32768 }, { type: 'envelopeSlide', delay: 255, step: 32767 },
      { type: 'speed', frames: 1 }, { type: 'speed', frames: 255 },
    ];
    for (const fx of good) expect(withEffect(fx).errors, JSON.stringify(fx)).toEqual([]);
  });

  it('refuses a number outside the range, and says which', () => {
    const bad = [
      [{ type: 'speed', frames: 0 }, 'frames'], [{ type: 'speed', frames: -3 }, 'frames'], [{ type: 'speed', frames: 256 }, 'frames'],
      [{ type: 'speed', frames: 65535 }, 'frames'],
      [{ type: 'slide', delay: -1, step: 1 }, 'delay'], [{ type: 'slide', delay: 256, step: 1 }, 'delay'],
      [{ type: 'slide', delay: 1, step: 32768 }, 'step'], [{ type: 'slide', delay: 1, step: -32769 }, 'step'],
      [{ type: 'portamento', delay: 256, step: 1 }, 'delay'], [{ type: 'portamento', delay: 1, step: 32769 }, 'step'],
      [{ type: 'samplePosition', line: -1 }, 'line'], [{ type: 'samplePosition', line: 256 }, 'line'],
      [{ type: 'ornamentPosition', step: -1 }, 'step'], [{ type: 'ornamentPosition', step: 256 }, 'step'],
      [{ type: 'onOff', on: -1, off: 1 }, 'on'], [{ type: 'onOff', on: 1, off: 256 }, 'off'],
      [{ type: 'envelopeSlide', delay: -1, step: 1 }, 'delay'], [{ type: 'envelopeSlide', delay: 1, step: 40000 }, 'step'],
      [{ type: 'speed', frames: 1.5 }, 'frames'],
    ];
    for (const [fx, field] of bad) {
      const r = withEffect(fx);
      expect(r.ok, JSON.stringify(fx)).toBe(false);
      expect(r.errors[0], JSON.stringify(fx)).toContain('.effects[0].' + field);
    }
  });

  it('the ranges are made public, for the screens that type effects', () => {
    expect(App.core.EFFECT_RANGES.speed.frames).toEqual([1, 255]);
    expect(App.core.EFFECT_RANGES.slide).toEqual({ delay: [0, 255], step: [-32768, 32767] });
  });
});

describe('pt3Compatibility (EDT-005)', () => {
  // A new song changed in one way, its instruments held stored again (song-held.js), as PT3 sees it.
  const issuesFor = (change) => { const s = createSong(); change(s); require('../../helpers/song-held.js').held(App.core, s); App.core.nameFirstNotes(s); return pt3Compatibility(s); };
  const pattern = (rows) => ({ rows, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => Array(rows).fill(null))) });

  it.each(fixtureNames)('the fixture song %s can be held by PT3', (name) => {
    expect(pt3Compatibility(fixture(name))).toEqual({ compatible: true, issues: [] });
  });

  it('flags each thing PT3 cannot hold, once, in a plain sentence', () => {
    const one = (r, word) => {
      expect(r.compatible).toBe(false);
      expect(r.issues.length, r.issues.join(' | ')).toBe(1);
      expect(r.issues[0]).toMatch(word);
    };
    one(pt3Compatibility(createSong({ target: { machine: 'PENTAGON', rate: 100 } })), /rate/i);
    one(issuesFor((s) => { s.patterns = Array.from({ length: PT3_LIMITS.patterns + 1 }, () => pattern(4)); }), /patterns/);
    one(issuesFor((s) => { s.positions = Array(PT3_LIMITS.positions + 1).fill(0); }), /positions/);
    one(issuesFor((s) => { s.samples = Array.from({ length: PT3_LIMITS.samples + 1 }, () => ({ name: '', loop: 0, frames: [plainFrame()] })); }), /samples/);
    one(issuesFor((s) => { for (let i = 0; i < PT3_LIMITS.ornaments; i++) s.ornaments.push({ name: '', loop: 0, steps: [0, 7] }); }), /ornaments/);
    one(issuesFor((s) => { s.samples[0] = App.core.instrumentForm.withLines(s.samples[0], Array.from({ length: PT3_LIMITS.sampleLength + 1 }, plainFrame), 0); }), /Sample 0/);
    one(issuesFor((s) => { s.ornaments.push({ name: '', loop: 0, steps: Array(PT3_LIMITS.ornamentLength + 1).fill(0) }); }), /Ornament 1/);
    one(issuesFor((s) => { s.patterns[0] = pattern(PT3_LIMITS.rows + 1); }), /rows/);
    one(issuesFor((s) => { s.patterns[0].channels['1A'][0] = { note: 21 }; }), /lowest note/);
    one(issuesFor((s) => { s.parts = [{ id: 'a', name: 'A', priority: 1 }]; }), /parts/);
  });

  it('accepts a song exactly at each limit', () => {
    const r = issuesFor((s) => {
      s.patterns = Array.from({ length: PT3_LIMITS.patterns }, () => pattern(PT3_LIMITS.rows));
      s.positions = Array(PT3_LIMITS.positions).fill(0);
      s.samples = Array.from({ length: PT3_LIMITS.samples }, () => ({ name: '', loop: 0, frames: Array.from({ length: PT3_LIMITS.sampleLength }, plainFrame) }));
      for (let i = 1; i < PT3_LIMITS.ornaments; i++) s.ornaments.push({ name: '', loop: 0, steps: Array(PT3_LIMITS.ornamentLength).fill(0) });
      s.patterns[0].channels['1A'][0] = { note: PT3_LIMITS.noteMin };
      s.patterns[0].channels['1A'][1] = { note: PT3_LIMITS.noteMax };
      s.speed = 255;
    });
    expect(r).toEqual({ compatible: true, issues: [] });
  });

  it('reports several problems together', () => {
    const r = pt3Compatibility(createSong({ target: { machine: 'NEXT', rate: 100 } }));
    expect(r.issues.length).toBe(2);
  });

  it('an invalid song is not compatible, and says why, without throwing', () => {
    const r = pt3Compatibility({ nonsense: true });
    expect(r.compatible).toBe(false);
    expect(r.issues[0]).toMatch(/not valid/);
  });

  it('the limits are the ones in the PT3 specification, and cannot be changed by accident', () => {
    expect(PT3_LIMITS).toMatchObject({ chips: 1, rate: 50, patterns: 85, positions: 255, samples: 31, ornaments: 16,
      sampleLength: 64, ornamentLength: 64, rows: 100, noteMin: 24, noteMax: 119 });
    expect(Object.isFrozen(PT3_LIMITS)).toBe(true);
    expect([NOTE_MIN, NOTE_MAX]).toEqual([21, 119]);
  });
});

describe('cellErrors: one cell checked on its own', () => {
  const { cellErrors } = App.core;
  it('finds nothing wrong with an empty row or a good cell', () => {
    expect(cellErrors(null)).toEqual([]);
    expect(cellErrors({ note: 60, sample: 3, ornament: 2, volume: 15, envelope: { shape: 8, period: 300 }, effects: [{ type: 'slide', delay: 1, step: -4 }] })).toEqual([]);
    expect(cellErrors({ note: 'off' })).toEqual([]);
  });
  it('says what is wrong, as validateSong would', () => {
    expect(cellErrors({ note: 500 }).length).toBe(1);
    expect(cellErrors({}).length).toBe(1);
    expect(cellErrors({ nite: 60 }).length).toBe(1);
    expect(cellErrors({ volume: 0 }).length).toBe(1);
    expect(cellErrors('C-4').length).toBe(1);
    expect(cellErrors([]).length).toBe(1);
    expect(cellErrors(undefined).length).toBe(1);
  });
  it('checks against the limits given, and only those', () => {
    expect(cellErrors({ sample: 3 }, { samples: 3 })).toEqual(['cell.sample: there is no sample 3']);
    expect(cellErrors({ sample: 2 }, { samples: 3 })).toEqual([]);
    expect(cellErrors({ ornament: 4 }, { ornaments: 2 }).length).toBe(1);
    expect(cellErrors({ note: 60, placedAt: 20 }, { rows: 16 }).length).toBe(1);
    expect(cellErrors({ note: 60, placedAt: 20 })).toEqual([]);
  });
});

describe('event markers on a pattern (EXP-009)', () => {
  it('a pattern may list rows with a value 1 to 255, each row once', () => {
    expect(rejects((s) => { s.patterns[0].events = [{ row: 0, value: 1 }, { row: 63, value: 255 }]; })).toBe(false);
    expect(rejects((s) => { s.patterns[0].events = []; })).toBe(false);
    for (const bad of [{ row: 0, value: 0 }, { row: 0, value: 256 }, { row: 64, value: 1 }, { row: -1, value: 1 }, { row: 0 }, { row: 0, value: 1, x: 1 }, 5]) {
      expect(rejects((s) => { s.patterns[0].events = [bad]; }), JSON.stringify(bad)).toBe(true);
    }
    expect(rejects((s) => { s.patterns[0].events = [{ row: 3, value: 1 }, { row: 3, value: 2 }]; })).toBe(true);
    expect(rejects((s) => { s.patterns[0].events = { row: 3, value: 1 }; })).toBe(true);
  });
});
