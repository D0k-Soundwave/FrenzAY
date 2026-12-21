// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, FMT-029, ENG-008, ENG-016. A kit drum in the one sound form
// (layout 18; docs/04-file-formats.md, "A kit drum"): its levels, its tone and
// noise switches, its pitch as a fixed period of the chip clock with the
// pitch in Hz kept as its label, and its noise period, in the lanes and the
// written form every sound uses. The preset kits, the starters' own drums
// and a song's copy of its kit are stored so; the planner and the
// sequencer's turns read the lanes; the fixed pitch is written again from
// its label when the machine changes. The frames fixture
// (tests/unit/engine/sound-frames.test.js) holds every kit drum's frames
// from before, on both machines.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const SF = core.soundForm;
const clone = (x) => JSON.parse(JSON.stringify(x));
const C128 = core.machines.chipClock('ZX128');
const CPEN = core.machines.chipClock('PENTAGON');

// A drum as made: a tone falling then off, noise on its first two frames.
const MADE = [
  { level: 15, hz: 200, noise: 4 },
  { level: 13, hz: 150, noise: 4 },
  { level: 11, hz: 150, noise: null },
  { level: 9, hz: null, noise: null },
  { level: 7, hz: 120, noise: null },
  { level: 5, hz: null, noise: 9 }
];

function kitSong(machine, kitId) {
  const s = core.createSong({ rows: 32, target: { machine: machine } });
  s.speed = 3;
  core.setPlaysOnce(s, true);
  s.partSounds = { drums: core.kitCopy(App.presets.kits[kitId || 'rockKit'], s.target.clock) };
  s.patterns[0].parts = { drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare' }, { row: 8, drum: 'hat' }, { row: 12, drum: 'lowTom', level: 3 }, { row: 16, drum: 'rim', level: 1 }] };
  return s;
}
const played = (s) => JSON.stringify(core.sequenceSong(s).chips);

describe('a drum in the lane form', () => {
  it('holds its levels, switches, fixed pitch and noise, each lane ending where its steps stop changing', () => {
    const f = SF.drumForm(MADE, C128);
    const p = (hz) => core.periodForFrequency(hz, C128);
    expect(f.lanes.volume).toEqual({ steps: [15, 13, 11, 9, 7, 5], hold: true });
    expect(f.lanes.switches).toEqual({ steps: [{ tone: true, noise: true }, { tone: true, noise: true }, { tone: true }, {}, { tone: true }, { noise: true }], hold: true });
    // A frame with the tone off holds the pitch before it; the lane holds its last.
    expect(f.lanes.pitch).toEqual({ steps: [{ fixedPeriod: p(200) }, { fixedPeriod: p(150) }, { fixedPeriod: p(150) }, { fixedPeriod: p(150) }, { fixedPeriod: p(120) }], hold: true });
    expect(f.lanes.noise).toEqual({ steps: [4, 4, 4, 4, 4, 9], hold: true });
    expect(f.labels).toEqual({ hz: [200, 150, 150, 120] });
    expect(SF.drumErrors(f, C128)).toEqual([]);
  });
  it('plays, frame by frame, the level, the tone period at the clock and the noise period the drum was made with', () => {
    [C128, CPEN].forEach((clock) => {
      const got = SF.drumPlayed(SF.drumForm(MADE, clock));
      expect(got).toEqual(MADE.map((x) => ({ level: x.level, tone: x.hz === null ? null : core.periodForFrequency(x.hz, clock), noise: x.noise })));
    });
  });
  it('reads back as it was made, and its written form reads back field for field', () => {
    const f = SF.drumForm(MADE, C128);
    expect(SF.drumFramesOf(f)).toEqual(MADE);
    const w = SF.write(f);
    expect(typeof w.lanes.volume).toBe('string');
    expect(SF.read(w)).toEqual(f);
    // A run of equal pitches in Hz is written once with its count.
    const held = SF.drumForm([1, 2, 3, 4, 5, 6].map(() => ({ level: 12, hz: 786.1, noise: 0 })), C128);
    expect(SF.write(held).labels.hz).toEqual([[6, 786.1]]);
    expect(SF.read(SF.write(held))).toEqual(held);
  });
  it('a drum with no tone has no pitch lane and no labels; one with neither tone nor noise on every frame is silent there', () => {
    const f = SF.drumForm([{ level: 12, hz: null, noise: 1 }, { level: 6, hz: null, noise: 1 }], C128);
    expect(Object.keys(f)).toEqual(['lanes']);
    expect(Object.keys(f.lanes).sort()).toEqual(['noise', 'switches', 'volume']);
    const quiet = SF.drumPlayed(SF.drumForm([{ level: 9, hz: null, noise: null }], C128));
    expect(quiet).toEqual([{ level: 9, tone: null, noise: null }]);
  });
  it('the check names what is wrong', () => {
    const f = SF.drumForm(MADE, C128);
    const bad = (change) => { const x = clone(f); change(x); return SF.drumErrors(x, C128).map((e) => e.at + ' ' + e.why).join('; '); };
    expect(bad((x) => { x.lanes.volume = { steps: [15, 9], loop: 0 }; })).toContain('.lanes.volume');
    expect(bad((x) => { x.lanes.volume.steps[0] = 16; })).toContain('.lanes.volume.steps[0]');
    expect(bad((x) => { x.lanes.switches.steps[3] = { levelOnly: true }; })).toContain('.lanes.switches.steps[3]');
    expect(bad((x) => { x.lanes.pitch.steps[0] = { semitones: 2 }; })).toContain('.lanes.pitch');
    expect(bad((x) => { x.labels.hz.pop(); })).toContain('.labels.hz');
    expect(bad((x) => { x.release = 2; })).toContain('.release');
    expect(bad((x) => { x.lanes.buzz = { steps: [{}], hold: true }; })).toContain('buzz');
    // Lanes that are not the ones its labels write at the clock.
    expect(bad((x) => { x.lanes.pitch.steps[0].fixedPeriod += 1; })).toContain('labels write');
    expect(SF.drumErrors(f, CPEN).map((e) => e.why).join()).toContain('labels write');
  });
});

describe('the kits, stored in the lane form', () => {
  const all = [];
  Object.keys(App.presets.kits).sort().forEach((k) => App.presets.kits[k].drums.forEach((d) => all.push({ kit: k, d: d })));
  it('every drum of every kit is held as its written form at the 128K\'s clock, with no frames stored', () => {
    expect(all.length).toBe(129);
    all.forEach(({ kit, d }) => {
      expect(typeof d.sound.lanes.volume, kit + ' ' + d.id).toBe('string');
      expect(SF.storedDrumErrors(d.sound, C128), kit + ' ' + d.id).toEqual([]);
      expect(SF.formOf(d.sound), kit + ' ' + d.id).toEqual(d.form);
      expect(d.frames.length, kit + ' ' + d.id).toBe(d.form.lanes.volume.steps.length);
    });
  });
  it('the starters\' own drums are stored so too, and a song given one holds it at its own clock', () => {
    const own = [];
    ['list', 'awaiting', 'awaiting3', 'awaiting4'].forEach((g) => App.presets.starterTunes[g].forEach((t) => (t.own && t.own.drums || []).forEach((d) => own.push(d))));
    expect(own.length).toBe(1);
    own.forEach((d) => {
      expect(Object.keys(d).sort()).toEqual(['id', 'name', 'role', 'sound']);
      expect(SF.storedDrumErrors(d.sound, C128)).toEqual([]);
    });
  });
  it('on the Pentagon a kit is written again at its clock: its fixed pitches move, its levels and noise do not', () => {
    let moved = 0;
    all.forEach(({ kit, d }) => {
      const v = SF.drumView(d, CPEN);
      expect(SF.storedDrumErrors(v.sound, CPEN), kit + ' ' + d.id).toEqual([]);
      expect(v.frames, kit + ' ' + d.id).toEqual(d.frames);
      expect(v.form.lanes.volume, kit + ' ' + d.id).toEqual(d.form.lanes.volume);
      if (JSON.stringify(v.form) !== JSON.stringify(d.form)) moved++;
    });
    // Those with a tone whose period differs at the two clocks (a high pitch can round to the same).
    const differ = (d) => d.frames.some((f) => f.hz !== null && core.periodForFrequency(f.hz, C128) !== core.periodForFrequency(f.hz, CPEN));
    expect(moved).toBe(all.filter(({ d }) => differ(d)).length);
    expect(moved).toBeGreaterThan(50);
  });
});

describe('a song holds its kit in the lane form', () => {
  it('the song check takes the written form at the song\'s clock and refuses frames, damage and another clock\'s lanes', () => {
    const s = kitSong('ZX128');
    expect(core.validateSong(s).errors).toEqual([]);
    const old = clone(s);
    old.partSounds.drums.kit.drums[0] = { id: 'kick', name: 'Kick', role: 'kick', frames: clone(App.presets.kits.rockKit.drums[0].frames) };
    expect(core.validateSong(old).errors.join()).toContain('partSounds.drums.kit.drums[0]');
    const other = clone(s);
    other.target = core.createSong({ target: { machine: 'PENTAGON' } }).target;
    expect(core.validateSong(other).errors.join()).toContain('partSounds.drums.kit.drums[0].sound');
  });
  it('is saved and opened as it is held, in layout 23 (18 brought the kit drums\' form)', () => {
    const s = kitSong('PENTAGON');
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    const file = JSON.parse(w.text);
    expect(file.version).toBe(23);
    // Its drums are held in the song's sounds list, the kit a row of song.kits (FMT-033, layout 21).
    expect(file.song.partSounds).toBe(undefined);
    expect(core.partSoundsOf(file.song).drums).toEqual(s.partSounds.drums);
    const back = core.readProject(w.text);
    expect(back.ok).toBe(true);
    expect(played(back.song)).toBe(played(s));
  });
  it('the machine switched: the kit is written again from its labels, and plays as a song made on that machine', () => {
    ['ZX128', 'PENTAGON'].forEach((from) => {
      const to = from === 'ZX128' ? 'PENTAGON' : 'ZX128';
      const s = kitSong(from);
      s.target = core.createSong({ target: { machine: to } }).target;
      SF.songAtClock(s);
      expect(core.validateSong(s).errors).toEqual([]);
      expect(played(s)).toBe(played(kitSong(to)));
    });
  });
  it('the sequencer plays a song\'s drums from its stored lanes', () => {
    const s = kitSong('ZX128');
    const was = played(s);
    // A changed level in the stored lanes is heard: the lanes, not the label, play.
    const loud = clone(s);
    const kick = loud.partSounds.drums.kit.drums[0];
    const f = SF.read(kick.sound);
    f.lanes.volume.steps[0] = Math.max(1, f.lanes.volume.steps[0] - 6);
    kick.sound = SF.write(f);
    const real = core.validateSong;
    core.validateSong = () => ({ ok: true, errors: [] });
    let got;
    try { got = played(loud); } finally { core.validateSong = real; }
    expect(got === was).toBe(false);
  });
  it('a song with no copy of its kit plays the preset kit at its own clock', () => {
    ['ZX128', 'PENTAGON'].forEach((m) => {
      const s = kitSong(m);
      const named = clone(s);
      named.partSounds = { drums: 'rockKit' };
      expect(played(named)).toBe(played(s));
    });
  });
});
