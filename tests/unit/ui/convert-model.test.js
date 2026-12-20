// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-022, FMT-010, FMT-011, FMT-016, CNV-001. The Pro Convert stage's workings (boards desktop-47 to 49): the
// import report kept in the song in three groups, the chip and clock choice for the release 1 machines and what
// it changes, and the samples of a MOD import with the swap of one chip sound for another.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { demoMod } = require('../../helpers/mod-bytes.js');

load('src/analysis/copy-sound.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/formats/mod.js');
load('src/conversion/index.js');
load('src/conversion/midi-song.js');
load('src/conversion/mod-song.js');
load('src/conversion/chip-switch.js');
load('src/ui/strings-midi-en.js');
load('src/ui/strings-mod-en.js');
load('src/ui/strings-sounds-en.js');
load('src/ui/strings-mysounds-en.js');
load('src/ui/strings-convert-en.js');
load('src/ui/sounds-model.js');
load('src/ui/my-sounds-model.js');
load('src/ui/tracker-model.js');
load('src/ui/convert-model.js');
const App = load('src/ui/song-files.js');
const { core, ui, formats, presets } = App;
const model = ui.convertModel;

function importDemo() {
  const read = formats.importMOD(new Uint8Array(demoMod()), { title: 'x' });
  expect(read.ok).toBe(true);
  const song = read.song;
  song.importReport = ui.importReportOf('mod', 'sunset-groove.mod', read);
  return { song, read };
}

describe('the import report notes carry their group (the readers\' interface)', () => {
  it('sorts the ids into what came in, what was changed and what was left out', () => {
    const g = core.small.reportGroup;
    expect(['tempo', 'tempo-changes', 'mod-mapped'].map(g)).toEqual(['in', 'in', 'in']);
    expect(['octave', 'quantised', 'merged', 'cut', 'balanced', 'range-down', 'range-up', 'approx', 'sample-zero'].map(g).every((x) => x === 'changed')).toBe(true);
    expect(['chord-notes', 'drums-left-out', 'meter-changes', 'mod-dropped', 'together'].map(g).every((x) => x === 'left-out')).toBe(true);
  });
  it('every note a MOD import reports has one of the three groups', () => {
    const { read } = importDemo();
    expect(read.report.notes.length).toBeGreaterThan(0);
    read.report.notes.forEach((n) => expect(['in', 'changed', 'left-out']).toContain(n.group));
  });
});

describe('the report kept in the song', () => {
  it('holds the file, its kind, the lines in three groups and the samples, and the song is still valid', () => {
    const { song } = importDemo();
    const r = song.importReport;
    expect(r.file).toBe('sunset-groove.mod');
    expect(r.format).toBe('MOD');
    expect(r.channels).toBe(3);
    expect(r.lines.length).toBeGreaterThan(1);
    expect(r.lines[0].group).toBe('in');
    expect(r.samples.map((s) => s.name)).toEqual(['bassline', 'snare', 'lead']);
    expect(core.validateSong(song)).toEqual({ ok: true, errors: [] });
  });
  it('is saved in the project file and read back whole', () => {
    const { song } = importDemo();
    const saved = core.writeProject(song);
    const back = core.readProject(saved.text || saved);
    expect(back.ok).toBe(true);
    expect(back.song.importReport).toEqual(song.importReport);
  });
  it('is refused when it is not of the right shape', () => {
    const { song } = importDemo();
    const bad = JSON.parse(JSON.stringify(song));
    bad.importReport.lines[0].group = 'elsewhere';
    expect(core.validateSong(bad).ok).toBe(false);
    const bad2 = JSON.parse(JSON.stringify(song));
    bad2.importReport.samples[0].part = 'kazoo';
    expect(core.validateSong(bad2).ok).toBe(false);
  });
  it('shows in the three groups, in Pro words, with a count each', () => {
    const { song } = importDemo();
    const groups = model.groups(song.importReport);
    expect(groups.map((g) => g.id)).toEqual(['in', 'changed', 'left-out']);
    expect(groups[0].lines[0]).toMatch(/^Tune: /);
    expect(groups.reduce((n, g) => n + g.lines.length, 0)).toBe(song.importReport.lines.length);
    expect(model.fromLine(song.importReport)).toEqual({ file: 'sunset-groove.mod', kind: 'MOD, 3 channels' });
  });
  it('a song with no import has no report and no samples', () => {
    const song = core.createSong({ rows: 16 });
    expect(model.fromLine(song.importReport)).toBe(null);
    expect(model.groups(song.importReport).every((g) => g.lines.length === 0)).toBe(true);
    expect(model.sampleRows(song)).toEqual([]);
  });
});

describe('the chip and the clock (release 1 machines only)', () => {
  it('offers the 128K and the Pentagon clocks and no Atari ST', () => {
    const list = model.clocks();
    expect(list.map((c) => c.machine).sort()).toEqual(['PENTAGON', 'ZX128']);
    expect(list.every((c) => /^\d\.\d+ MHz$/.test(c.mhz))).toBe(true);
    expect(list.map((c) => c.mhz).join(' ')).not.toMatch(/\b2 MHz\b/);
  });
  it('says what a switch to YM changes, and nothing for the chip the song has now', () => {
    const song = core.createSong({ rows: 16 });
    const same = { chip: song.target.chipType[0], machine: song.target.machine, retune: true };
    expect(model.chipPlan(song, same, model.chipResult(song, same)).changes).toBe(false);
    const ym = { chip: 'YM', machine: song.target.machine, retune: true };
    const plan = model.chipPlan(song, ym, model.chipResult(song, ym));
    expect(plan.changes).toBe(true);
    expect(plan.items[0]).toEqual({ kind: 'change', id: 'convert.chip.change.chip', values: { from: 'AY-3-8912', to: 'YM2149' } });
  });
  it('a clock change lists the clock, and the retune line only while notes are kept in tune', () => {
    const song = core.createSong({ rows: 16 });
    const other = model.clocks().filter((c) => c.machine !== song.target.machine)[0].machine;
    const on = model.chipPlan(song, { chip: 'AY', machine: other, retune: true }, model.chipResult(song, { chip: 'AY', machine: other, retune: true }));
    expect(on.items.map((i) => i.id)).toEqual(['convert.chip.change.clock', 'convert.chip.change.retuned']);
    const off = model.chipPlan(song, { chip: 'AY', machine: other, retune: false }, model.chipResult(song, { chip: 'AY', machine: other, retune: false }));
    expect(off.items.map((i) => i.id)).toEqual(['convert.chip.change.clock']);
    expect(Math.abs(off.pitch)).toBeGreaterThan(0);
  });
  it('the trial song is made for the machine picked, and the song given is not changed', () => {
    const song = core.createSong({ rows: 16 });
    const before = JSON.stringify(song);
    const result = model.chipResult(song, { chip: 'YM', machine: 'PENTAGON', retune: true });
    expect(result.song.target.machine).toBe('PENTAGON');
    expect(result.song.target.chipType[0]).toBe('YM');
    expect(JSON.stringify(song)).toBe(before);
  });
});

describe('the samples of a MOD import', () => {
  it('one row for each sample the song plays, with the part, the chip sound and where it came from', () => {
    const { song } = importDemo();
    const rows = model.sampleRows(song);
    expect(rows.map((r) => r.name)).toEqual(['bassline', 'snare', 'lead']);
    const snare = rows.filter((r) => r.name === 'snare')[0];
    expect(snare.part).toBe('drums');
    expect(snare.soundName.length).toBeGreaterThan(0);
    const bass = rows.filter((r) => r.name === 'bassline')[0];
    expect(['tune', 'chords', 'bass']).toContain(bass.part);
    expect(bass.soundName).toMatch(/^Fitted to /);
    expect(bass.from).toBe('file');
  });
  it('keeps a preview of each sample that draws and plays', () => {
    const { song } = importDemo();
    const row = model.sampleRows(song)[0];
    const bytes = model.pcmBytes(row);
    expect(bytes.length).toBe(4000);   // 8,000 a second x 0.5 s [C]
    expect(model.peaks(row, 40).length).toBe(40);
    expect(Math.max.apply(null, Array.from(bytes))).toBeGreaterThan(20);
  });
  it('a drum sample is offered kit drums first, and My sounds has none for it', () => {
    const { song } = importDemo();
    const snare = model.sampleRows(song).filter((r) => r.part === 'drums')[0];
    const kit = core.kitOf(song);
    const closest = model.candidates(song, snare, 'closest', '', []);
    expect(closest.length).toBe(kit.drums.length);
    expect(closest[0].now).toBe(true);
    expect(closest.every((c) => c.drum && !c.entry)).toBe(true);
    expect(model.candidates(song, snare, 'mine', '', [{ id: 'mine-1', name: 'X', sound: presets.library.sounds.violin.sound }])).toEqual([]);
    expect(model.candidates(song, snare, 'closest', 'kick', []).every((c) => /kick/i.test(c.name))).toBe(true);
  });
  it('a melodic sample is offered library sounds, My sounds in their own tab, and no match score', () => {
    const { song } = importDemo();
    const bass = model.sampleRows(song).filter((r) => r.part !== 'drums')[0];
    const library = model.candidates(song, bass, 'library', '', []);
    expect(library.length).toBeGreaterThan(50);
    const closest = model.candidates(song, bass, 'closest', '', []);
    expect(closest.length).toBeGreaterThan(0);
    expect(closest.length).toBeLessThan(library.length);
    expect(closest.every((c) => c.percent === undefined)).toBe(true);
    const mine = model.candidates(song, bass, 'mine', '', [{ id: 'mine-1', name: 'Rubber', sound: presets.library.sounds.violin.sound }]);
    expect(mine.map((c) => c.name)).toEqual(['Rubber']);
  });
  it('swapping a melodic sample changes its part\'s sound, in a song that stays valid', () => {
    const { song } = importDemo();
    const bass = model.sampleRows(song).filter((r) => r.part !== 'drums')[0];
    const pick = model.candidates(song, bass, 'library', 'violin', [])[0];
    expect(model.swap(song, bass, pick)).toBe(true);
    expect(core.partSoundsOf(song)[bass.part].id).toBe(pick.id);
    expect(model.sampleRows(song).filter((r) => r.part === bass.part)[0].soundName).toBe(pick.name);
    expect(core.validateSong(song).ok).toBe(true);
  });
  it('swapping a drum sample changes every hit of that drum, and nothing else', () => {
    const { song } = importDemo();
    const snare = model.sampleRows(song).filter((r) => r.part === 'drums')[0];
    const hits = () => [].concat(...song.patterns.map((p) => (p.parts && p.parts.drums) || []));
    const before = hits();
    expect(before.length).toBeGreaterThan(0);
    const other = model.candidates(song, snare, 'closest', '', []).filter((c) => !c.now && c.drum !== snare.drum)[0];
    expect(model.swap(song, snare, other)).toBe(true);
    expect(hits().length).toBe(before.length);
    expect(hits().every((h) => h.drum === other.drum)).toBe(true);
    expect(model.sampleRows(song).filter((r) => r.part === 'drums')[0].soundName).toBe(other.name);
    expect(core.validateSong(song).ok).toBe(true);
  });
});
