// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032. Every sound of the library and the part sounds is stored in
// the one sound form, the lane form, written once from its settings,
// and the lanes stored are the ones the sequencer plays: on the
// 128K exactly as stored, on the Pentagon as stored unless a lane is in
// periods of the clock (a fixed pitch, a buzz in seconds), which is written
// again from its labels for that clock. The sequencer plays a sound cell from
// core.soundForm.of(its settings, the song's clock), and the frames fixture
// (tests/unit/engine/sound-frames.test.js) holds what that plays, register
// for register, on both machines; so equal forms here mean the stored lanes
// play the fixture's frames.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/core/sound-form.js');
const App = load('src/presets/sound-library.js');
const core = App.core;
const lib = App.presets.library.sounds;
const clockOf = (machine) => core.createSong({ target: { machine: machine } }).target.clock;
const CLOCKS = { ZX128: clockOf('ZX128'), PENTAGON: clockOf('PENTAGON') };
// The one library sound kept as its settings: a glide from the note before,
// which the lane form does not hold; the planner plays it until the
// cross-part decisions are written into cells.
const KEPT = ['outrunLead'];
// The library sounds with a lane in periods of the clock [M: 19 December
// 2026, the converted library]: a buzz in seconds and a fixed pitch.
const BY_CLOCK = ['metallicHit', 'reverseSwell'];

const stored = [];
Object.keys(lib).sort().forEach((id) => stored.push({ what: 'library ' + id, id: id, form: lib[id].form, sound: lib[id].sound }));
['partSounds', 'earlierPartSounds'].forEach((set) => ['tune', 'chords', 'bass'].forEach((part) => {
  const e = App.presets[set][part];
  stored.push({ what: set + ' ' + part, id: e.id, form: e.form, sound: e.sound });
}));
const forms = stored.filter((x) => x.form);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hasClockLane = (form) => JSON.stringify(form).indexOf('"fixedPeriod"') !== -1;

describe('the library and the part sounds are stored in the lane form', () => {
  it('every sound but the glide is stored as a form', () => {
    expect(stored.filter((x) => !x.form).map((x) => x.id)).toEqual(KEPT);
    expect(forms.length).toBe(stored.length - KEPT.length);
    expect(forms.length).toBe(304);
  });
  it('the sound kept as its settings is kept because the lane form does not hold its glide', () => {
    KEPT.forEach((id) => expect(core.soundForm.fromSettings(lib[id].sound, CLOCKS.ZX128).cannot).toEqual(['glide']));
  });
  it('the preset files hold each form in the written form (a run once, labels read from the lanes)', () => {
    const rows = [];
    App.presets.chipLibrary.forEach((f) => f[1].forEach((g) => g[1].forEach((s) => rows.push([s[0], s[4]]))));
    // The chip library's rows as the file holds them (the other files' loaders put the form read in place of the written one).
    expect(rows.length).toBe(184);
    const chipRows = rows;
    expect(chipRows.filter((r) => typeof r[1].lanes.volume !== 'string').map((r) => r[0])).toEqual([]);
    // A chip library sound keeps its own settings before the level step only where undoing the step does not give them.
    const unlevelledKept = chipRows.filter((r) => r[1].labels.unlevelled);
    expect(unlevelledKept.length).toBe(29);
    unlevelledKept.forEach((r) => expect(Object.keys(r[1].labels.unlevelled).every((k) => k === 'volume' || k === 'lite'), r[0]).toBe(true));
  });
  it('every stored form passes the form\'s check', () => {
    const bad = forms.filter((x) => core.soundForm.errors(x.form).length).map((x) => x.what);
    expect(bad).toEqual([]);
  });
  it('a song is handed the settings the form was made with (its labels)', () => {
    const bad = forms.filter((x) => x.sound !== x.form.labels.settings).map((x) => x.what);
    expect(bad).toEqual([]);
  });
  it('a tuned style design keeps its design as settings (it never plays)', () => {
    const tuned = Object.keys(lib).filter((id) => lib[id].design);
    expect(tuned.length > 0).toBe(true);
    tuned.forEach((id) => expect(lib[id].design.lanes, id).toBe(undefined));
  });
  it('a chip library sound keeps the sound the import made before its level step as a label', () => {
    const chip = Object.keys(lib).filter((id) => lib[id].unlevelled);
    expect(chip.length).toBe(184);
    chip.forEach((id) => {
      const e = lib[id];
      expect(same(App.presets.shiftLevel(e.unlevelled, e.level), e.sound), id).toBe(true);
      if (!e.level) expect(e.form.labels.unlevelled, id).toBe(undefined);
    });
  });
});

describe('the stored lanes are the lanes that play', () => {
  it('on the 128K: each stored form is the one its labels give, and the one the sequencer plays', () => {
    const bad = forms.filter((x) => {
      const made = core.soundForm.fromSettings(x.form.labels.settings, CLOCKS.ZX128).form;
      const labels = Object.assign({}, x.form.labels);
      delete labels.unlevelled;
      const own = Object.assign({}, x.form, { labels: labels });
      return !same(made, own) || !same(core.soundForm.of(x.sound, CLOCKS.ZX128), own);
    }).map((x) => x.what);
    expect(bad).toEqual([]);
  });
  it('on the Pentagon: a form with no lane in periods of the clock plays as stored', () => {
    const plain = forms.filter((x) => !hasClockLane(x.form));
    const bad = plain.filter((x) => {
      const labels = Object.assign({}, x.form.labels);
      delete labels.unlevelled;
      return !same(core.soundForm.of(x.sound, CLOCKS.PENTAGON), Object.assign({}, x.form, { labels: labels }));
    }).map((x) => x.what);
    expect(bad).toEqual([]);
  });
  it('on the Pentagon: a lane in periods of the clock is written again from its labels, as the sequencer plays it', () => {
    const byClock = forms.filter((x) => hasClockLane(x.form));
    expect(byClock.map((x) => x.id).sort()).toEqual(BY_CLOCK);
    byClock.forEach((x) => {
      const again = core.soundForm.rewrite(x.form, CLOCKS.PENTAGON);
      expect(same(again, core.soundForm.of(x.sound, CLOCKS.PENTAGON)), x.what).toBe(true);
      expect(same(again.lanes, x.form.lanes) && same(again.buzz, x.form.buzz), x.what + ' differs on the Pentagon').toBe(false);
    });
  });
});
