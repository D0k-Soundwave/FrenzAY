// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, ENG-008. One song, one format (docs/design/foundation.md
// section 1): a tracker cell may name a song sound (`sound`: { id } of a
// sound of the song's one id space, or its Lite version; FMT-033: no part
// names), played exactly as the planner
// plays a part note with that sound: its own lanes where the sound is an
// instrument of lanes, cents vibrato, every buzz way (the free ratio and the
// one-shot buzz included) and Lite versions, on the 128K and the Pentagon.
// For each case a block of cells naming the sound and the same song's block
// of parts holding the note play the same frames, every register of every
// frame, with one allowance: a channel at level 0 has its two mixer bits off
// in a block of parts and on in a block of cells, which the chip never
// plays; for an instrument (which a part note plays as cells) its tone
// period at level 0 too (docs/02-architecture.md, "A cell naming a song sound"). The project file
// holds such a cell from layout 14; every other song is written as before.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const F = App.formats;
const MACHINES = ['ZX128', 'PENTAGON'];
const NAME = { ZX128: '128K', PENTAGON: 'Pentagon' };
const ROWS = 16;
const clone = (x) => JSON.parse(JSON.stringify(x));

// The sounds of the cases, each as a part keeps it (docs/02-architecture.md, "A part's sound").
const LITE = { volume: 'CB|A', fade: 1 };
const SOUNDS = {
  plain: { volume: 'FEDCBA98|7', fade: 2, noise: { period: 3, frames: [0, 1] } },
  vibrato: { volume: 'DDDD|C', fade: 3, vibrato: { cents: 25, hz: 6, from: 3 } },
  freeRatio: { volume: 'F', buzz: { shape: 10, ratio: 2.37, free: true, tone: true }, lite: LITE },
  oneShot: { volume: 'F', buzz: { shape: 9, seconds: 0.3, restarts: [{ at: 6 }] }, lite: LITE },
  // A buzz at the note: at some notes its whole-number period is out of
  // tune and the planner plays its Lite version for the whole note.
  atNote: { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'DC|B', fade: 2, vibrato: { cents: 10, hz: 5, from: 2 } } },
  glide: { volume: 'EDC|B', fade: 2, glide: 4 }
};
// An instrument of lanes (SND-027): level, pitch, hiss and a buzz restarted
// by its lanes, named by a palette `instrument` sound.
const LANE_SAMPLE = {
  name: 'lanes',
  envelope: { shape: 10, followsNote: true },
  lanes: {
    volume: { steps: [{ volume: 15 }, { volume: 13 }, { volume: 11, slide: -1 }], loop: 2 },
    pitch: { steps: [0, 4, -4], loop: 1 },
    switches: { steps: [{ tone: true, buzz: true, restart: true }, { tone: true, buzz: true }, { tone: true, noise: true }], loop: 1 },
    noise: { steps: [0, 0, 5], loop: 2 }
  }
};

// A song of one block of ROWS steps at speed 3, played once, on `machine`.
function blank(machine) {
  const s = core.createSong({ rows: ROWS, target: { machine } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// The block of parts: `parts` as Simple writes them; the palette holds a
// tone for each of SOUNDS and the instrument of lanes.
function withPalette(s) {
  s.samples.push(core.instrumentForm.toStored(clone(LANE_SAMPLE)));
  s.palette = { name: '', sounds: Object.keys(SOUNDS).map((id) => ({ id, name: id, kind: 'tone', sound: clone(SOUNDS[id]) }))
    .concat([{ id: 'lanes', name: 'lanes', kind: 'instrument', sample: s.samples.length - 1 }]) };
  return s;
}
function partsSong(machine, parts, partSounds) {
  const s = withPalette(blank(machine));
  if (partSounds) s.partSounds = clone(partSounds);
  s.patterns[0].parts = clone(parts);
  // Its sounds as the song stores them: the written lane form (FMT-032).
  return App.core.soundForm.songAtClock(s);
}
// The block of cells: `cells` is { channel: { row: cell } }. A part's own
// sound is a sound of the song like any other (FMT-033): the cells name it
// by its id, so the song holds it in its sounds under that id.
function cellsSong(machine, cells, partSounds) {
  const s = withPalette(blank(machine));
  if (partSounds) {
    s.partSounds = clone(partSounds);
    Object.keys(partSounds).forEach((k) => s.palette.sounds.push({ id: partSounds[k].id, name: partSounds[k].name, kind: 'tone', sound: clone(partSounds[k].sound) }));
  }
  Object.keys(cells).forEach((c) => Object.keys(cells[c]).forEach((row) => { App.core.positionCells(s.patterns[0])[c][row] = clone(cells[c][row]); }));
  return App.core.soundForm.songAtClock(s);
}
// Every register of a frame, a silent channel's mixer bits aside: at level
// 0 a block of parts writes them off and a block of cells leaves them on.
// `tone`: a silent channel's tone period aside too, for an instrument a
// part note plays as cells (the planner keeps the last tone period at level
// 0, the cells write their own); the chip plays neither.
function asHeard(r, tone) {
  const x = Array.from(r);
  for (let c = 0; c < 3; c++) {
    if ((x[8 + c] & 0x1f) !== 0) continue;
    x[7] &= ~(9 << c);
    if (tone) { x[2 * c] = 0; x[2 * c + 1] = 0; }
  }
  return x.join(',');
}
// Both songs played: the first frame that differs, or null; and whether channel c sounds at all.
function compare(a, b, c, tone) {
  expect(core.validateSong(heldSong(a)).errors).toEqual([]);
  expect(core.validateSong(heldSong(b)).errors).toEqual([]);
  const x = core.sequenceSong(heldSong(a));
  const y = core.sequenceSong(heldSong(b));
  expect(y.frames.length).toBe(x.frames.length);
  expect(y.loopFrame).toBe(x.loopFrame);
  const p = x.frames.map((r) => asHeard(r, tone));
  const q = y.frames.map((r) => asHeard(r, tone));
  const at = p.findIndex((v, i) => v !== q[i]);
  const sounds = x.frames.filter((r) => (r[8 + c] & 0x1f) !== 0).length;
  return { differs: at === -1 ? null : { frame: at, parts: p[at], cells: q[at] }, sounds, frames: y.frames };
}
const tune = (sound, note, extra) => ({ tune: [Object.assign({ row: 2, length: 6, note, sound }, extra || {})] });
const cell = (sound, note, extra) => ({ 0: { 2: Object.assign({ note, sound }, extra || {}), 8: { note: 'release' } } });

// The note at which the planner plays `atNote` as its Lite version on this machine.
function outOfTuneNote(machine) {
  for (let note = 48; note < 96; note++) {
    const s = partsSong(machine, tune('atNote', note));
    const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
    if (plan.report.decisions.some((d) => d.what === 'out-of-tune')) return note;
  }
  throw new Error('no note out of tune');
}

describe('a cell naming a song sound plays exactly as the planner plays a part note with that sound', () => {
  for (const machine of MACHINES) {
    const on = ' (' + NAME[machine] + ')';
    const cases = [
      ['a plain sound (its levels, fade and hiss)', 'plain', 62],
      ['a sound with cents vibrato', 'vibrato', 69],
      ['a buzz at a free ratio', 'freeRatio', 57],
      ['a one-shot buzz, struck again partway', 'oneShot', 60]
    ];
    for (const [what, id, note] of cases) {
      it(what + ', named from the palette' + on, () => {
        const r = compare(partsSong(machine, tune(id, note)), cellsSong(machine, cell({ id: id }, note)), 0);
        expect(r.sounds > 0).toBe(true);
        expect(r.differs).toBe(null);
      });
    }
    it('a part\'s own sound, named by its id' + on, () => {
      const own = { bass: { id: 'mine', name: 'mine', sound: clone(SOUNDS.vibrato) } };
      const parts = { bass: [{ row: 2, length: 6, note: 45 }] };
      const s = partsSong(machine, parts, own);
      const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
      const c = plan.sources[core.rowStarts(s, 0, core.songPace(s))[2]].indexOf('bass:0');
      expect(c >= 0).toBe(true);
      const r = compare(s, cellsSong(machine, { [c]: { 2: { note: 45, sound: { id: 'mine' } }, 8: { note: 'release' } } }, own), c);
      expect(r.sounds > 0).toBe(true);
      expect(r.differs).toBe(null);
    });
    it('a note the planner plays as its sound\'s Lite version (its buzz out of tune), and the Lite version named' + on, () => {
      const note = outOfTuneNote(machine);
      const parts = partsSong(machine, tune('atNote', note));
      const a = compare(parts, cellsSong(machine, cell({ id: 'atNote' }, note)), 0);
      expect(a.sounds > 0).toBe(true);
      expect(a.differs).toBe(null);
      const b = compare(parts, cellsSong(machine, cell({ id: 'atNote', lite: true }, note)), 0);
      expect(b.differs).toBe(null);
      // No buzz is heard: the Lite version is tone only.
      expect(a.frames.some((r) => (r[8] & 0x10) !== 0)).toBe(false);
    });
    it('a Lite version named, where another part holds the one buzz: the Bass keeps it, the Tune plays its Lite version' + on, () => {
      const own = { tune: { id: 't', name: 't', sound: clone(SOUNDS.freeRatio) }, bass: { id: 'b', name: 'b', sound: { volume: 'F', buzz: { shape: 8, ratio: 2, free: true }, lite: LITE } } };
      const parts = { tune: [{ row: 2, length: 6, note: 64 }], bass: [{ row: 0, length: 16, note: 40 }] };
      const s = partsSong(machine, parts, own);
      const plan = App.allocator.plan(core.blockPlan(s, 0, core.songPace(s)));
      const f = core.rowStarts(s, 0, core.songPace(s))[2];
      const ct = plan.sources[f].indexOf('tune:0');
      const cb = plan.sources[f].indexOf('bass:0');
      expect(ct >= 0 && cb >= 0).toBe(true);
      const cells = { [ct]: { 2: { note: 64, sound: { id: 't', lite: true } }, 8: { note: 'release' } }, [cb]: { 0: { note: 40, sound: { id: 'b' } } } };
      const r = compare(s, cellsSong(machine, cells, own), ct);
      expect(r.sounds > 0).toBe(true);
      expect(r.differs).toBe(null);
      expect(r.frames.some((x) => (x[8 + cb] & 0x10) !== 0)).toBe(true);
    });
    it('an instrument of lanes, named from the palette' + on, () => {
      const r = compare(partsSong(machine, tune('lanes', 55)), cellsSong(machine, cell({ id: 'lanes' }, 55, { volume: 15 })), 0, true);
      expect(r.sounds > 0).toBe(true);
      expect(r.differs).toBe(null);
    });
    it('a column of notes naming sounds plays as a part of those notes: a glide from the note before, a softer note, a note without a note-off' + on, () => {
      const parts = { tune: [{ row: 1, length: 3, note: 60, sound: 'glide' }, { row: 5, length: 2, note: 67, sound: 'glide', loudness: 9 }, { row: 9, length: 7, note: 64, sound: 'vibrato' }] };
      const cells = { 0: { 1: { note: 60, sound: { id: 'glide' } }, 4: { note: 'release' }, 5: { note: 67, sound: { id: 'glide' }, volume: 9 }, 7: { note: 'release' }, 9: { note: 64, sound: { id: 'vibrato' }, volume: 15 } } };
      const r = compare(partsSong(machine, parts), cellsSong(machine, cells), 0);
      expect(r.sounds > 0).toBe(true);
      expect(r.differs).toBe(null);
    });
  }
});

describe('the song model checks a cell naming a sound (validateSong)', () => {
  const errs = (c, rows) => core.validateSong(cellsSong('ZX128', { 0: Object.assign({ 2: c }, rows || {}) })).errors;
  it('takes a palette tone, a palette instrument, a kit drum and a Lite version that exists, each by its id', () => {
    expect(errs({ note: 60, sound: { id: 'plain' } })).toEqual([]);
    expect(errs({ note: 60, sound: { id: 'lanes' }, volume: 9 })).toEqual([]);
    expect(errs({ note: 60, sound: { id: 'snare' } })).toEqual([]);
    expect(errs({ note: 60, sound: { id: 'freeRatio', lite: true } })).toEqual([]);
    expect(errs({ note: 60, sound: { id: 'plain' }, effects: [{ type: 'speed', frames: 4 }] })).toEqual([]);
  });
  it('refuses a sound without a note, of an unknown shape, named by its part or place, not in the song, a palette drum, or a Lite version the sound lacks', () => {
    expect(errs({ sound: { id: 'plain' } }).length).toBe(1);
    expect(errs({ note: 'off', sound: { id: 'plain' } }).length).toBe(1);
    expect(errs({ note: 60, sound: 'plain' }).length).toBe(1);
    expect(errs({ note: 60, sound: { id: 'plain', part: 'tune' } }).length).toBe(1);
    expect(errs({ note: 60, sound: { part: 'drums' } }).length).toBe(1);
    expect(errs({ note: 60, sound: { part: 'tune' } }).length).toBe(1);
    expect(errs({ note: 60, sound: { part: 'counter' } }).length).toBe(1);
    expect(errs({ note: 60, sound: { palette: 'plain' } }).length).toBe(1);
    expect(errs({ note: 60, sound: { id: 0 } }).length).toBe(1);
    expect(errs({ note: 60, sound: { id: 'snare', lite: true } }).length).toBe(1);
    expect(errs({ note: 60, sound: { id: 'nothing' } }).length).toBe(1);
    expect(errs({ note: 60, sound: { id: 'plain', lite: true } }).length).toBe(1);
    expect(errs({ note: 60, sound: { id: 'lanes', lite: true } }).length).toBe(1);
    expect(errs({ note: 60, sound: { id: 'plain', lite: false } }).length).toBe(1);
    const s = cellsSong('ZX128', { 0: { 2: { note: 60, sound: { id: 'thud' } } } });
    s.palette.sounds.push({ id: 'thud', name: 'thud', kind: 'drum', drum: core.soundForm.storedDrumAt({ role: 'kick', frames: [{ hz: 100, noise: null, level: 15 }] }, s.target.clock) });
    expect(core.validateSong(heldSong(s)).errors.length).toBe(1);
  });
  // An ornament is the note's own (FMT-038): taken beside a sound (tests/unit/core/cell-ornaments.test.js).
  it('refuses beside a sound what the sound decides: an instrument, buzz, base noise, the keep-slide mark, effects other than a speed', () => {
    expect(errs({ note: 60, sound: { id: 'plain' }, ornament: 0 })).toEqual([]);
    for (const extra of [{ sample: 0 }, { envelope: 'off' }, { noise: 3 }, { keepSlide: true }, { effects: [{ type: 'vibrato', frames: 1, depth: 9 }] }]) {
      expect(errs(Object.assign({ note: 60, sound: { id: 'plain' } }, extra)).length, JSON.stringify(extra)).toBe(1);
    }
  });
  it('a part note\'s own cells never name a sound (the note names its own)', () => {
    const s = partsSong('ZX128', tune('plain', 60, { cells: [{ at: 1, sound: { id: 'plain' } }] }));
    expect(core.validateSong(heldSong(s)).errors.length).toBe(1);
  });
});

describe('layout 14: the project file holds a cell naming a sound', () => {
  it('is written in layout 14, keeps the sounds its cells name in the lane form, and opens playing the same frames', () => {
    const s = cellsSong('ZX128', { 0: { 2: { note: 60, sound: { id: 'vibrato' } }, 8: { note: 'release' } }, 2: { 0: { note: 40, sound: { id: 'plain' } } } });
    expect(core.PROJECT_VERSION).toBe(23);
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    const file = JSON.parse(w.text);
    expect(file.version).toBe(core.PROJECT_VERSION);
    const kept = file.song.palette.sounds.filter((e) => e.id === 'plain')[0];
    expect(core.soundForm.settingsOf(kept.sound)).toEqual(SOUNDS.plain);
    expect(typeof kept.sound.lanes).toBe('object');
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].channels['1A'][2]).toEqual({ note: 60, sound: { id: 'vibrato' } });
    expect(core.sequenceSong(back.song).frames.map(asHeard)).toEqual(core.sequenceSong(heldSong(s)).frames.map(asHeard));
  });
  it('a song without one is written in its layout as before', () => {
    const s = cellsSong('ZX128', { 0: { 2: { note: 60, sample: 0 } } });
    expect(JSON.parse(core.writeProject(s).text).version).toBe(core.PROJECT_VERSION);
    expect(JSON.parse(core.writeProject(core.createSong({ rows: 4 })).text).version).toBe(core.PROJECT_VERSION);
  });
  it('an app that reads up to layout 13 refuses it as newer (the version check)', () => {
    const file = JSON.parse(core.writeProject(cellsSong('ZX128', { 0: { 2: { note: 60, sound: { id: 'plain' } } } })).text);
    file.version = core.PROJECT_VERSION + 1;
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.version).toBe(core.PROJECT_VERSION + 1);
  });
});

describe('what you hear is what exports: a song with such cells is written from its frames', () => {
  it('goes through the fitter for the compact form and PT3, never cell for cell', () => {
    const s = cellsSong('ZX128', { 0: { 2: { note: 60, sound: { id: 'plain' } } } });
    expect(F.compactNeedsFit(s)).toBe(true);
    expect(core.hasSoundCells(s)).toBe(true);
    expect(core.pt3Findings(s).some((f) => f.id === 'sounds' && f.kind === 'written' && f.block === 0)).toBe(true);
    const plain = cellsSong('ZX128', { 0: { 2: { note: 60, sample: 0 } } });
    expect(core.hasSoundCells(plain)).toBe(false);
    expect(F.compactNeedsFit(plain)).toBe(false);
  });
});
