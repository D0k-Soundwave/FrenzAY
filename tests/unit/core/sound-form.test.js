// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, ENG-011, ENG-016. The one sound form (src/core/sound-form.js):
// a sound as the lanes the chip plays, its settings kept as labels; the
// sequencer plays a run of such notes from the lanes, with no planner call,
// frame for frame as the frames fixture recorded them (tests/helpers/sound-frames.js);
// a lane worked out from a pitch in Hz is written again when the machine
// changes; a vibrato is kept as its setting and worked out per note at the
// machine's frame rate.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const S = require('../../helpers/sound-frames.js');

const groups = S.groups();
const App = require('../../helpers/plan-guard.js').app();
const core = App.core;
const F = core.soundForm;
const CLOCK_128 = core.machines.chipClock('ZX128');
const CLOCK_PENTAGON = core.machines.chipClock('PENTAGON');
const lib = App.presets.library.sounds;
const tones = groups.filter((g) => g.kind === 'tone' && g.lengths.length > 3);

describe('the lane form of a sound', () => {
  it('writes the volume line as a lane with its loop, and the fade as the release', () => {
    const f = F.fromSettings({ volume: 'FDB|98', fade: 3 }, CLOCK_128).form;
    expect(f.lanes).toEqual({ volume: { steps: [15, 13, 11, 9, 8], loop: 3 } });
    expect(f.release).toBe(3);
    expect(F.fromSettings({ volume: 'FC' }, CLOCK_128).form.lanes.volume).toEqual({ steps: [15, 12], hold: true });
    expect(F.fromSettings({ volume: 'F' }, CLOCK_128).form.release).toBe(undefined);
  });
  it('writes a chord pattern as semitone steps looping with it, and a slide as cents', () => {
    const f = F.fromSettings({ volume: 'F', arp: { steps: [0, 4, 7], speed: 2 }, slide: { cents: -50, frames: 2 } }, CLOCK_128).form;
    expect(f.lanes.pitch).toEqual({ steps: [{ cents: -50 }, { cents: -25 }, { semitones: 4 }, { semitones: 4 }, { semitones: 7 }, { semitones: 7 }, {}, {}], loop: 2 });
  });
  it('writes the tone off, the hiss and the level alone on their frames, then holds', () => {
    const f = F.fromSettings({ volume: 'F', noise: { period: 5, frames: [0, 1] }, toneOff: { frames: [0] }, levelOnly: { frames: [2] } }, CLOCK_128).form;
    expect(f.lanes.switches).toEqual({ steps: [{ noise: true }, { tone: true, noise: true }, { levelOnly: true }, { tone: true }], hold: true });
    expect(f.lanes.noise).toEqual({ steps: [5], hold: true });
  });
  it('writes a fixed pitch in periods of the chip clock', () => {
    const f = F.fromSettings({ volume: 'F', hz: 440 }, CLOCK_128).form;
    expect(f.lanes.pitch).toEqual({ steps: [{ fixedPeriod: core.periodForFrequency(440, CLOCK_128) }], hold: true });
  });
  it('keeps the settings as labels, and writes the lanes again from them for another clock', () => {
    const settings = { volume: 'F', hz: 440 };
    const f = F.fromSettings(settings, CLOCK_128).form;
    expect(f.labels).toEqual({ settings });
    const p = F.rewrite(f, CLOCK_PENTAGON);
    expect(p.lanes.pitch.steps[0].fixedPeriod).toBe(core.periodForFrequency(440, CLOCK_PENTAGON));
    expect(p.lanes.pitch.steps[0].fixedPeriod === f.lanes.pitch.steps[0].fixedPeriod).toBe(false);
  });
  it('names the settings it cannot hold exactly yet, which still play by the planner', () => {
    expect(F.fromSettings({ volume: 'F', glide: 2 }, CLOCK_128).cannot).toEqual(['glide']);
    expect(F.fromSettings({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'F', glide: 2 } }, CLOCK_128).cannot).toEqual(['glide']);
    expect(F.fromSettings({ volume: 'F', ranges: [{ from: 60, sound: { volume: 'F', move: { note: { shape: 'up', by: 2 } } } }] }, CLOCK_128).cannot).toEqual(['move']);
  });
  it('gives a valid form for every library and part sound it holds, on both machines', () => {
    const bad = [];
    let held = 0;
    tones.forEach((g) => [CLOCK_128, CLOCK_PENTAGON].forEach((clock) => {
      const r = F.fromSettings(g.sound, clock);
      if (!r.form) return;
      held++;
      const e = F.errors(r.form);
      if (e.length) bad.push(g.key + ': ' + e[0].at + ' ' + e[0].why);
    }));
    expect(held > 0).toBe(true);
    expect(bad).toEqual([]);
  });
  it('refuses a form that is not one', () => {
    const why = (f) => F.errors(f).map((e) => e.at + ' ' + e.why);
    const labels = { settings: { volume: 'F' } };
    expect(why({ lanes: { volume: { steps: [15], hold: true } }, labels })).toEqual([]);
    expect(why({ lanes: {}, labels })).toEqual(['.lanes.volume is needed']);
    expect(why({ lanes: { volume: { steps: [16], hold: true } }, labels })).toEqual(['.lanes.volume.steps[0] must be a level 0 to 15']);
    expect(why({ lanes: { volume: { steps: [15], loop: 1 } }, labels })).toEqual(['.lanes.volume.loop must point at one of its steps, or the lane must hold']);
    expect(why({ lanes: { volume: { steps: [15], hold: true }, pitch: { steps: [{ fixedPeriod: 9, cents: 1 }], hold: true } }, labels })).toEqual(['.lanes.pitch.steps[0] a fixed period stands alone']);
    expect(why({ lanes: { volume: { steps: [15], hold: true }, echo: { steps: [0], hold: true } }, labels })).toEqual(['.lanes.echo is not a lane']);
    expect(why({ lanes: { volume: { steps: [15], hold: true } }, release: 0, labels })).toEqual(['.release must be 1 to 255 frames a step, or left out']);
    expect(why({ lanes: { volume: { steps: [15], hold: true } } })).toEqual(['.labels must hold the settings the sound was made with']);
  });
});

describe('the sequencer plays the lane form by one path', () => {
  const held = tones.filter((g) => F.fromSettings(g.sound, CLOCK_128).form);
  it('holds all of the library but the sound with a glide', () => {
    // 304 of 305 [M: 19 December 2026; 211 before the buzz and the gate, 266
    // before the vibrato]; the glide from the note before waits for the cells.
    expect(held.length).toBe(304);
    expect(tones.filter((g) => !F.fromSettings(g.sound, CLOCK_128).form).map((g) => F.fromSettings(g.sound, CLOCK_128).cannot)).toEqual([['glide']]);
  });
  it('plays every one of them with no call to the planner, frame for frame as the fixture', () => {
    const fixture = S.read();
    const real = core.soundRunFrames;
    let calls = 0;
    core.soundRunFrames = function () { calls++; return real.apply(this, arguments); };
    const bad = [];
    try {
      S.MACHINES.forEach((machine, mi) => held.forEach((g) => g.lengths.forEach((n) => {
        const got = S.play(S.caseOf(g, n), machine);
        const want = S.expand(fixture.groups[g.key][mi], n);
        if (got.join(';') !== want.join(';') && bad.length < 5) bad.push(g.key + ' ' + n + ' ' + machine);
      })));
    } finally { core.soundRunFrames = real; }
    expect(calls).toBe(0);
    expect(bad).toEqual([]);
  });
  it('a fixed pitch follows the machine: the song moved to the Pentagon plays the Pentagon\'s periods', () => {
    const g = tones.find((x) => x.key === 'library metallicHit note ' + x.note && x.lengths.length > 3);
    expect(!!g && !!F.fromSettings(g.sound, CLOCK_128).form).toBe(true);
    const song128 = S.songOf(S.caseOf(g, 48), 'ZX128');
    const on128 = core.sequenceSong(heldSong(song128)).frames.map((r) => S.heard(r));
    // The machine changed as the app changes it (its clock, its tempo kept).
    const song = core.onMachine(song128, 'PENTAGON');
    const moved = core.sequenceSong(heldSong(song)).frames.map((r) => S.heard(r));
    // The same moved song by the planner's path, as before the lane form.
    const of = F.of;
    let byPlanner;
    F.of = () => null;
    try { byPlanner = core.sequenceSong(heldSong(song)).frames.map((r) => S.heard(r)); } finally { F.of = of; }
    expect(moved).toEqual(byPlanner);
    const tone = (x) => Number(x[0].split(',')[0]);
    expect(tone(moved)).toBe(core.periodForFrequency(lib.metallicHit.sound.hz, CLOCK_PENTAGON));
    expect(tone(on128)).toBe(core.periodForFrequency(lib.metallicHit.sound.hz, CLOCK_128));
    expect(tone(moved) === tone(on128)).toBe(false);
  });
});

// Whether the way of `sound` a note plays (its range's) has a Lite version.
function liteAt(sound, note) {
  let w = sound;
  (sound.ranges || []).forEach((r) => { if (note >= r.from) w = r.sound; });
  return !!w.lite;
}
// The song's frames by the lanes and by the planner (the lane form held back).
function byBoth(song) {
  const real = core.soundRunFrames;
  let calls = 0;
  core.soundRunFrames = function () { calls++; return real.apply(this, arguments); };
  let raw;
  try { raw = core.sequenceSong(heldSong(song)).frames; } finally { core.soundRunFrames = real; }
  const lanes = raw.map(S.heard).join(';');
  const of = F.of;
  let planner;
  F.of = () => null;
  try { planner = core.sequenceSong(heldSong(song)).frames.map(S.heard).join(';'); } finally { F.of = of; }
  return { calls, same: lanes === planner, buzz: raw.some((r) => (r[8] & 0x10) !== 0) };
}
// The buzz, its Lite version and the gate in the lanes (FMT-032): the
// sequencer plays them from the lanes with no planner call, frame for frame
// as the planner played them, for every buzz and gate sound of the library
// and made-up sounds holding the buzz settings the library does not use.
describe('the buzz, its Lite version and the gate in the lanes', () => {
  it('writes the buzz frames as a lane: its frames from `from` to `until`, the shape, the tone under it and its restarts', () => {
    const f = F.fromSettings(lib.buzzPluckBass.sound, CLOCK_128).form;
    expect(f.lanes.buzz).toEqual({ steps: [{ shape: 8, restart: true }, { shape: 8 }, { shape: 8 }, { shape: 8 }, { shape: 8 }, { shape: 8 }, {}], hold: true });
    expect(f.buzz).toEqual({ shape: 8, outOfTuneLite: true });
    expect(f.lite.lanes.volume.steps.length).toBe(11);
    const r = F.fromSettings({ volume: 'F', buzz: { shape: 8, from: 1, tone: true, toneOff: { frames: [2] }, restarts: [{ at: 3, shape: 10 }] }, lite: { volume: 'F' } }, CLOCK_128).form;
    expect(r.lanes.buzz).toEqual({ steps: [{}, { shape: 8, tone: true, restart: true }, { shape: 8 }, { shape: 10, tone: true, restart: true }, { shape: 10, tone: true }], hold: true });
  });
  it('writes the drift as periods added, looping with it, and a buzz in seconds as a fixed period of the clock', () => {
    const d = F.fromSettings(lib.drone.sound, CLOCK_128).form;
    expect(d.lanes.buzz.loop).toBe(1);
    expect(d.lanes.buzz.steps.length).toBe(51);
    expect(d.lanes.buzz.steps[0]).toEqual({ shape: 10, restart: true, add: 1 });
    expect(d.lanes.buzz.steps[25]).toEqual({ shape: 10, add: -1 });
    expect(d.buzz).toEqual({ shape: 10, endLow: true, outOfTuneLite: true });
    const s = F.fromSettings(lib.reverseSwell.sound, CLOCK_128).form;
    expect(s.buzz.fixedPeriod).toBe(Math.round(CLOCK_128 * 2 / 256));
    expect(F.rewrite(s, CLOCK_PENTAGON).buzz.fixedPeriod).toBe(Math.round(CLOCK_PENTAGON * 2 / 256));
  });
  it('marks a gate\'s silent frames mute, looping with the gate, the volume lane left whole for the release', () => {
    const f = F.fromSettings(lib.thinLead.sound, CLOCK_128).form;
    expect(f.lanes.switches).toEqual({ steps: [{ tone: true }, { tone: true, mute: true }], loop: 0 });
    expect(f.lanes.volume).toEqual({ steps: [15, 15, 14, 14, 14], loop: 4 });
  });
  it('refuses a buzz frame or a buzz that is not one', () => {
    const why = (f) => F.errors(f).map((e) => e.at + ' ' + e.why);
    const labels = { settings: { volume: 'F' } };
    const lanes = (buzz) => ({ volume: { steps: [15], hold: true }, buzz: { steps: buzz, hold: true } });
    expect(why({ lanes: lanes([{ shape: 8, restart: true }, {}]), buzz: { shape: 8 }, lite: { lanes: { volume: { steps: [9], hold: true } } }, labels })).toEqual([]);
    expect(why({ lanes: lanes([{ tone: true }]), buzz: { shape: 8 }, labels })).toEqual(['.lanes.buzz.steps[0] a buzz frame has its shape, 0 to 15 ({} where the buzz is off)']);
    expect(why({ lanes: lanes([{ shape: 8 }]), labels })).toEqual(['.buzz a buzz lane and the buzz go together']);
    expect(why({ lanes: lanes([{ shape: 8 }]), buzz: { shape: 8, by: 2 }, labels })).toEqual(['.buzz.by is not a field of a buzz']);
    expect(why({ lanes: lanes([{ shape: 8 }]), buzz: { shape: 8 }, lite: { lanes: { volume: { steps: [9], hold: true } }, buzz: { shape: 8 } }, labels }))
      .toEqual(['.lite.buzz is not a field of a Lite version', '.lite.buzz a buzz lane and the buzz go together']);
  });

  // Every sound of the library with a buzz or a gate that the lanes hold, and
  // made-up sounds with the buzz settings the library does not use.
  const MADE_UP = {
    restartsShape: { volume: 'FEDC|B', fade: 2, buzz: { shape: 8, from: 1, tone: true, toneOff: { frames: [2, 3] }, restarts: [{ at: 4, shape: 10 }, { at: 9 }] }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    atNoteArp: { volume: 'F', arp: { steps: [0, 4, 7], speed: 2 }, buzz: { shape: 10, atNote: true, tone: true }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    freeRatio: { volume: 'F', buzz: { shape: 8, free: true, ratio: 1.37, detune: 3 }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    formant: { volume: 'F', buzz: { shape: 8, gate: 900 }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    formantSlow: { volume: 'F', buzz: { shape: 10, gate: 1500, gateSweep: 0.2, tone: true }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    gatedBuzz: { volume: 'FFFF|F', fade: 3, gate: { on: 2, off: 1 }, noise: { period: 4, frames: [0, 1, 2, 3, 4, 5] }, buzz: { shape: 8, from: 3, until: 12 }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    hzBuzz: { volume: 'F', hz: 220, buzz: { shape: 8, endLow: true }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    oneShotSeconds: { volume: 'F', buzz: { shape: 0, seconds: 0.3, strikeAgain: false, tone: true }, lite: { volume: 'FEDDCC|C', fade: 2 } }
  };
  // (those with a vibrato are swept with the vibrato, below)
  const buzzOrGate = (s) => { const t = JSON.stringify(s); return (t.indexOf('"buzz"') !== -1 || t.indexOf('"gate"') !== -1) && t.indexOf('"vibrato"') === -1; };
  const cases = Object.keys(lib).filter((id) => buzzOrGate(lib[id].sound) && F.fromSettings(lib[id].sound, CLOCK_128).form)
    .map((id) => ({ id, sound: lib[id].sound, range: lib[id].range || [48, 72] }))
    .concat(Object.keys(MADE_UP).map((id) => ({ id, sound: MADE_UP[id], range: [36, 72] })));
  function songOf(machine, sound, cells, rows) {
    const s = core.createSong({ rows, target: { machine } });
    s.speed = 1;
    core.setPlaysOnce(s, true);
    s.palette = { name: '', sounds: [{ id: 's', name: 's', kind: 'tone', sound: JSON.parse(JSON.stringify(sound)) }] };
    const list = core.positionCells(s.patterns[0])[0];
    cells.forEach(([row, cell]) => { list[row] = cell; });
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  }
  it('holds 55 such sounds of the library and every made-up one, each valid on both machines', () => {
    // 52 buzz sounds without a vibrato and 3 gated sounds [M: 19 December 2026].
    expect(cases.length).toBe(55 + Object.keys(MADE_UP).length);
    const bad = [];
    cases.forEach((c) => {
      expect(core.soundErrors(c.sound)).toEqual([]);
      [CLOCK_128, CLOCK_PENTAGON].forEach((clock) => {
        const r = F.fromSettings(c.sound, clock);
        const e = r.form ? F.errors(r.form) : [{ at: '', why: 'not held: ' + r.cannot.join(', ') }];
        if (e.length) bad.push(c.id + ': ' + e[0].at + ' ' + e[0].why);
      });
    });
    expect(bad).toEqual([]);
  });
  it('plays each at every note of its range, held 7, 40 and 133 frames, and as its Lite version, frame for frame as the planner, with no planner call', () => {
    const bad = [];
    let calls = 0;
    let buzzed = 0;
    let n = 0;
    S.MACHINES.forEach((machine) => cases.forEach((c) => {
      const hasLite = !!c.sound.lite;
      for (let note = c.range[0]; note <= c.range[1]; note++) {
        [7, 40, 133].forEach((len) => [false, true].forEach((lite) => {
          if (lite && !hasLite) return;
          const song = songOf(machine, c.sound, [[0, { note, sound: lite ? { id: 's', lite: true } : { id: 's' } }], [len, { note: 'release' }]], len + 80);
          // (a way of a range with no Lite version of its own has none to name)
          if (lite && core.validateSong(heldSong(song)).errors.length) return;
          const r = byBoth(song);
          n++;
          calls += r.calls;
          if (r.buzz) buzzed++;
          if (!r.same && bad.length < 5) bad.push(machine + ' ' + c.id + ' note ' + note + ' held ' + len + (lite ? ' (Lite)' : ''));
        }));
      }
    }));
    expect(bad).toEqual([]);
    expect(calls).toBe(0);
    // The check is not of silence: most cases play the buzz.
    expect(buzzed > n / 3).toBe(true);
  });
  it('plays runs of notes (another note, another volume, a note-off and a note after it) as the planner', () => {
    const bad = [];
    S.MACHINES.forEach((machine) => cases.forEach((c) => {
      const mid = Math.floor((c.range[0] + c.range[1]) / 2);
      [[3, 9], [12, 20], [30, 31]].forEach(([b, off]) => {
        const song = songOf(machine, c.sound, [[0, { note: mid, sound: { id: 's' } }], [b, { note: Math.min(c.range[1], mid + 5), sound: { id: 's' }, volume: 9 }],
          [off, { note: 'release' }], [off + 2, { note: Math.max(c.range[0], mid - 3), sound: c.sound.lite ? { id: 's', lite: true } : { id: 's' } }], [off + 60, { note: 'release' }]], off + 120);
        if (core.validateSong(heldSong(song)).errors.length) return;
        const r = byBoth(song);
        if ((!r.same || r.calls) && bad.length < 5) bad.push(machine + ' ' + c.id + ' run ' + b + ', ' + off);
      });
    }));
    expect(bad).toEqual([]);
  });
  it('a buzz in seconds follows the machine: the song moved to the Pentagon plays the Pentagon\'s buzz period, as the planner does', () => {
    const song128 = songOf('ZX128', lib.reverseSwell.sound, [[0, { note: 60, sound: { id: 's' } }], [100, { note: 'release' }]], 120);
    const period = (song) => { const x = core.sequenceSong(heldSong(song)).frames[5]; return x[11] | (x[12] << 8); };
    const song = core.onMachine(song128, 'PENTAGON');
    const r = byBoth(song);
    expect(r.same).toBe(true);
    expect(r.calls).toBe(0);
    expect(period(song128)).toBe(Math.round(CLOCK_128 * 2 / 256));
    expect(period(song)).toBe(Math.round(CLOCK_PENTAGON * 2 / 256));
  });
  it('a buzz by the note follows the machine too: a song moved to the Pentagon plays as the planner plays it there', () => {
    ['bassBuzz2', 'drone', 'buzzSweep'].forEach((id) => {
      const song = core.onMachine(songOf('ZX128', lib[id].sound, [[0, { note: 48, sound: { id: 's' } }], [67, { note: 'release' }]], 120), 'PENTAGON');
      const r = byBoth(song);
      expect(r.same && r.calls === 0 && r.buzz).toBe(true);
    });
  });
});

// The vibrato in the lanes (FMT-032; D0k, 19 December 2026): kept as its
// setting, width in cents and speed in Hz from its start, and worked out per
// note at the machine's frame rate, so every frame plays as the planner
// played it on the 128K and the Pentagon, and the speed is the same in Hz on both.
describe('the vibrato, kept as its setting and worked out per note', () => {
  const hasVibrato = (s) => JSON.stringify(s).indexOf('"vibrato"') !== -1;
  // Made-up sounds for what the library does not use together: a vibrato
  // with a slide and a late start, under a buzz at the written note and in
  // its Lite version, with a formant gate, in a range, and at a fixed pitch
  // (which it leaves alone).
  const MADE_UP = {
    vibSlide: { volume: 'FEDC|B', fade: 2, slide: { cents: -50, frames: 4 }, vibrato: { cents: 25, hz: 6.3, from: 3 } },
    vibAtNote: { volume: 'F', arp: { steps: [0, 12], speed: 1 }, vibrato: { cents: 15, hz: 5, from: 0 }, buzz: { shape: 10, atNote: true, tone: true }, lite: { volume: 'FEDDCC|C', fade: 2, vibrato: { cents: 20, hz: 4.5, from: 2 } } },
    vibGate: { volume: 'F', vibrato: { cents: 30, hz: 7, from: 1 }, buzz: { shape: 8, gate: 900 }, lite: { volume: 'FEDDCC|C', fade: 2 } },
    vibRanges: { volume: 'FC', vibrato: { cents: 10, hz: 5.5, from: 0 }, ranges: [{ from: 60, sound: { volume: 'F', vibrato: { cents: 40, hz: 3, from: 5 } } }] },
    vibHz: { volume: 'F', hz: 330, vibrato: { cents: 20, hz: 5, from: 0 } }
  };
  const cases = Object.keys(lib).filter((id) => hasVibrato(lib[id].sound) && F.fromSettings(lib[id].sound, CLOCK_128).form)
    .map((id) => ({ id, sound: lib[id].sound, range: lib[id].range || [48, 72] }))
    .concat(Object.keys(MADE_UP).map((id) => ({ id, sound: MADE_UP[id], range: [40, 72] })));
  function songOf(machine, sound, cells, rows, speed) {
    const s = core.createSong({ rows, target: { machine } });
    s.speed = speed || 1;
    core.setPlaysOnce(s, true);
    s.palette = { name: '', sounds: [{ id: 's', name: 's', kind: 'tone', sound: JSON.parse(JSON.stringify(sound)) }] };
    const list = core.positionCells(s.patterns[0])[0];
    cells.forEach(([row, cell]) => { list[row] = cell; });
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  }
  it('keeps the vibrato as its setting on the sound, its range and its Lite version, valid on both machines', () => {
    const f = F.fromSettings(lib.sawLead.sound, CLOCK_128).form;
    expect(f.vibrato).toEqual({ cents: 15, hz: 6, from: 10 });
    expect(f.lite.vibrato).toEqual({ cents: 15, hz: 6, from: 10 });
    // Nothing of it is written into the pitch lane: it is the same on every clock.
    expect(F.fromSettings(lib.vibratoLead.sound, CLOCK_128).form.lanes.pitch).toBe(undefined);
    expect(F.rewrite(f, CLOCK_PENTAGON).vibrato).toEqual(f.vibrato);
    expect(F.fromSettings(MADE_UP.vibRanges, CLOCK_128).form.ranges[0].sound.vibrato).toEqual({ cents: 40, hz: 3, from: 5 });
    // 36 of the library's 37 vibrato sounds (the 37th has a glide) [M: 19 December 2026], every made-up one.
    expect(cases.length).toBe(36 + Object.keys(MADE_UP).length);
    const bad = [];
    cases.forEach((c) => {
      expect(core.soundErrors(c.sound)).toEqual([]);
      [CLOCK_128, CLOCK_PENTAGON].forEach((clock) => {
        const r = F.fromSettings(c.sound, clock);
        const e = r.form ? F.errors(r.form) : [{ at: '', why: 'not held: ' + r.cannot.join(', ') }];
        if (e.length) bad.push(c.id + ': ' + e[0].at + ' ' + e[0].why);
      });
    });
    expect(bad).toEqual([]);
  });
  it('refuses a vibrato that is not one', () => {
    const why = (f) => F.errors(f).map((e) => e.at + ' ' + e.why);
    const labels = { settings: { volume: 'F' } };
    const lanes = { volume: { steps: [15], hold: true } };
    expect(why({ lanes, vibrato: { cents: 10, hz: 5, from: 0 }, labels })).toEqual([]);
    const said = ['.vibrato must be { cents, hz, from }: its width, its speed and the frame it starts on'];
    expect(why({ lanes, vibrato: { cents: 10, hz: 5 }, labels })).toEqual(said);
    expect(why({ lanes, vibrato: { cents: 10, hz: 5, from: 0, depth: 2 }, labels })).toEqual(said);
    expect(why({ lanes, vibrato: { cents: 'wide', hz: 5, from: 0 }, labels })).toEqual(said);
  });
  it('works out its cents at the frame rate given: a sine of its width at its speed, 0 before its start', () => {
    const v = { cents: 20, hz: 5, from: 4 };
    expect(F.vibratoCents(v, 3, 50)).toBe(0);
    expect(F.vibratoCents(v, 4, 50)).toBe(0);
    expect(F.vibratoCents(v, 4 + 2.5, 50)).toBeCloseTo(20, 9);
    expect(F.vibratoCents(null, 9, 50)).toBe(0);
  });
  it('plays each at every note of its range, held 7, 40, 133 and 267 frames (the longest note of the test songs and starters), and as its Lite version, frame for frame as the planner, with no planner call', () => {
    const bad = [];
    let calls = 0;
    let n = 0;
    let moving = 0;
    S.MACHINES.forEach((machine) => cases.forEach((c) => {
      for (let note = c.range[0]; note <= c.range[1]; note++) {
        [7, 40, 133, 267].forEach((len) => [false, true].forEach((lite) => {
          if (lite && !c.sound.lite) return;
          // The longest note at every third note, the others at every note.
          if (len === 267 && (note - c.range[0]) % 3) return;
          // (267 frames at speed 3: 89 rows)
          const sp = len === 267 ? 3 : 1;
          const song = songOf(machine, c.sound, [[0, { note, sound: lite ? { id: 's', lite: true } : { id: 's' } }], [len / sp, { note: 'release' }]], len / sp + 80, sp);
          if (lite && !liteAt(c.sound, note)) return;
          expect(core.validateSong(heldSong(song)).errors).toEqual([]);
          const r = byBoth(song);
          n++;
          calls += r.calls;
          if (!r.same && bad.length < 5) bad.push(machine + ' ' + c.id + ' note ' + note + ' held ' + len + (lite ? ' (Lite)' : ''));
          if (len === 133 && !lite && note === c.range[0]) {
            const tones = new Set(core.sequenceSong(heldSong(song)).frames.slice(0, 120).map((x) => x[0] | (x[1] << 8)));
            if (tones.size > 2) moving++;
          }
        }));
      }
    }));
    expect(bad).toEqual([]);
    expect(calls).toBe(0);
    // The check is not of a still pitch: the vibrato moves the tone.
    expect(moving > cases.length).toBe(true);
    expect(n > 4000).toBe(true);
  });
  it('plays runs of notes, drums\' turns and a note started again after a drum as the planner', () => {
    const bad = [];
    const kits = Object.keys(App.presets.kits);
    S.MACHINES.forEach((machine) => cases.forEach((c, ci) => {
      const mid = Math.floor((c.range[0] + c.range[1]) / 2);
      const song = songOf(machine, c.sound, [[0, { note: mid, sound: { id: 's' } }], [17, { note: Math.min(c.range[1], mid + 5), sound: { id: 's' }, volume: 9 }],
        [30, { hit: { id: 'snare', level: 2 } }], [45, { hit: { id: 'kick', carryOn: true } }], [60, { hit: { id: 'hat', whole: true } }],
        [80, { note: 'release' }], [82, { note: Math.max(c.range[0], mid - 3), sound: liteAt(c.sound, Math.max(c.range[0], mid - 3)) ? { id: 's', lite: true } : { id: 's' } }], [140, { note: 'release' }]], 220);
      song.partSounds = { drums: core.kitCopy(App.presets.kits[kits[ci % kits.length]], song.target.clock) };
      expect(core.validateSong(heldSong(song)).errors).toEqual([]);
      const r = byBoth(song);
      if ((!r.same || r.calls) && bad.length < 5) bad.push(machine + ' ' + c.id);
    }));
    expect(bad).toEqual([]);
  });
  it('a vibrato follows the machine: the song moved to the Pentagon plays the vibrato at the Pentagon\'s frame rate, as the planner does', () => {
    const note = 60;
    const song128 = songOf('ZX128', lib.vibratoLead.sound, [[0, { note, sound: { id: 's' } }], [200, { note: 'release' }]], 240);
    const song = core.onMachine(song128, 'PENTAGON');
    const r = byBoth(song);
    expect(r.same).toBe(true);
    expect(r.calls).toBe(0);
    const tone = (sg, f) => { const x = core.sequenceSong(heldSong(sg)).frames[f]; return x[0] | (x[1] << 8); };
    const rate = (m) => core.frameRate(core.plannedMachine(m));
    expect(rate('PENTAGON') === rate('ZX128')).toBe(false);
    const want = (clock, m, f) => core.periodForFrequency(core.noteToFrequency(note + F.vibratoCents(lib.vibratoLead.sound.vibrato, f, rate(m)) / 100), clock);
    let differs = 0;
    for (let f = 0; f < 200; f++) {
      expect(tone(song, f)).toBe(want(CLOCK_PENTAGON, 'PENTAGON', f));
      expect(tone(song128, f)).toBe(want(CLOCK_128, 'ZX128', f));
      if (want(CLOCK_PENTAGON, 'PENTAGON', f) !== want(CLOCK_PENTAGON, 'ZX128', f)) differs++;
    }
    // At the 128K's rate the Pentagon would play other periods on many frames.
    expect(differs > 50).toBe(true);
  });
});

// The turn rules in the lanes (FMT-032; layout 14): a run of notes with
// drums' turns (hits at their levels, whole, carryOn, a kit drum named as a
// note's sound, a note an instrument plays) plays from the lanes, by the
// sequencer's own turn rules, frame for frame as the planner played it.
describe('drums\' turns in a run played from the lanes', () => {
  const kits = Object.keys(App.presets.kits);
  const held = Object.keys(lib).filter((id) => F.fromSettings(lib[id].sound, CLOCK_128).form);
  // Every third sound the lanes hold, and every one with a buzz.
  const picked = held.filter((id, i) => i % 3 === 0 || JSON.stringify(lib[id].sound).indexOf('"buzz"') !== -1);
  const SAMPLE = {
    name: 'lanes',
    envelope: { shape: 10, followsNote: true },
    lanes: {
      volume: { steps: [{ volume: 15 }, { volume: 13 }, { volume: 11, slide: -1 }], loop: 2 },
      pitch: { steps: [0, 4, -4], loop: 1 },
      switches: { steps: [{ tone: true, buzz: true, restart: true }, { tone: true, buzz: true }, { tone: true, noise: true }], loop: 1 },
      noise: { steps: [0, 0, 5], loop: 2 }
    }
  };
  function songOf(machine, kit, sound, cells, speed) {
    const s = core.createSong({ rows: 64, target: { machine } });
    s.speed = speed;
    core.setPlaysOnce(s, true);
    s.samples.push(JSON.parse(JSON.stringify(SAMPLE)));
    s.partSounds = { drums: core.kitCopy(App.presets.kits[kit], s.target.clock) };
    s.palette = { name: '', sounds: [{ id: 's', name: 's', kind: 'tone', sound: JSON.parse(JSON.stringify(sound)) }, { id: 'i', name: 'i', kind: 'instrument', sample: 1 }] };
    const list = core.positionCells(s.patterns[0])[0];
    cells.forEach(([row, cell]) => { list[row] = cell; });
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  }
  const DRUMS = ['kick', 'snare', 'hat', 'clap', 'crash', 'openHat', 'lowTom', 'rim', 'noiseSnare', 'metal'];
  const RULES = [{}, { whole: true }, { carryOn: true }, { whole: true, carryOn: true }];
  it('plays hits of every kit, at every level and under every rule, between notes, Lite versions and an instrument\'s note, as the planner, with no planner call', () => {
    const bad = [];
    let n = 0;
    let calls = 0;
    S.MACHINES.forEach((machine) => picked.forEach((id, si) => {
      const e = lib[id];
      const r = e.range || [48, 72];
      const mid = Math.floor((r[0] + r[1]) / 2);
      const ref = (lite) => (lite && e.sound.lite ? { id: 's', lite: true } : { id: 's' });
      for (let v = 0; v < 6; v++) {
        const d1 = DRUMS[(si + v) % DRUMS.length];
        const d2 = DRUMS[(si + 3 * v + 1) % DRUMS.length];
        const r1 = RULES[v % 4];
        const r2 = RULES[(v + si) % 4];
        const song = songOf(machine, kits[si % kits.length], e.sound, [
          [0, { note: mid, sound: ref(false) }],
          [2 + v, { hit: Object.assign({ id: d1, level: 1 + (v % 3) }, r1) }],
          [9 + v, { hit: Object.assign({ id: d2 }, r2) }],
          [14, { note: Math.min(r[1], mid + 2), sound: ref(v % 2 === 1 && liteAt(e.sound, Math.min(r[1], mid + 2))), volume: 11, hit: Object.assign({ id: d1 }, r2) }],
          [20, { note: 'release' }],
          [22, { hit: { id: d2, level: 3 } }],
          [26, { note: mid, sound: { id: d1 } }],
          [30, { note: Math.max(r[0], mid - 4), sound: ref(false) }],
          [31, { hit: Object.assign({ id: 'hat' }, r1) }],
          [33, { note: 60, sound: { id: 'i' }, volume: 13, hit: { id: d1 } }],
          [38, { note: mid, sound: ref(false) }],
          [44, { note: 'release' }]
        ], 1 + (v % 3));
        expect(core.validateSong(heldSong(song)).errors).toEqual([]);
        const x = byBoth(song);
        n++;
        calls += x.calls;
        if (!x.same && bad.length < 5) bad.push(machine + ' ' + id + ' case ' + v);
      }
    }));
    expect(n).toBe(S.MACHINES.length * picked.length * 6);
    expect(bad).toEqual([]);
    expect(calls).toBe(0);
  });
});

// One loudness scaling, read in one place. A cell naming a
// sound plays at the chip levels the song's own volume table gives, as an
// instrument at the same volume does.
describe('one loudness scaling', () => {
  // A PT3 file of version 3 (the older volume table), assembled from the
  // layout in docs/specs/pt3-spec.md sections 2 to 5; it shares no code with the app.
  function pt3() {
    const out = new Array(0xc9).fill(0x20);
    const text = (s, at) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
    text('ProTracker 3.', 0); text('3', 0x0d); text(' compilation of ', 0x0e);
    text(' by ', 0x3e);
    out[0x62] = 0x20; out[0x63] = 1; out[0x64] = 3; out[0x65] = 1; out[0x66] = 0;
    for (let i = 0x67; i < 0xc9; i++) out[i] = 0;
    out.push(0, 0xff);
    const word = (at, v) => { out[at] = v & 0xff; out[at + 1] = v >> 8; };
    word(0x67, out.length);
    const table = out.length;
    for (let i = 0; i < 6; i++) out.push(0);
    [0, 1, 2].forEach((c) => { word(table + c * 2, out.length); out.push(0xb1, 1, 0xd0, 0x00); });
    word(0x69 + 2, out.length); out.push(0, 1, 0x01, 0x8f, 0, 0);
    return Uint8Array.from(out);
  }
  // A song imported with the older table, a cell naming `sound` at volume 6:
  // channel A's level registers on the sound's first frames.
  function levelsPlayed(sound, count) {
    if (!App.formats || !App.formats.importPT3) require('../../helpers/harness.js').load('src/formats/pt3.js');
    const song = App.formats.importPT3(pt3()).song;
    song.palette = { name: '', sounds: [{ id: 'k', name: 'k', kind: 'tone', sound }] };
    const p = song.patterns[0];
    p.rows = 16;
    const cells = core.positionCells(p);
    for (let r = 0; r < 16; r++) for (let c = 0; c < 3; c++) cells[c][r] = null;
    song.speed = 1;
    cells[0][0] = { note: 60, sound: { id: 'k' }, volume: 6 };
    expect(core.validateSong(heldSong(song)).errors).toEqual([]);
    return { table: song.volumeTable.levels, got: core.sequenceSong(heldSong(song)).frames.slice(0, count).map((r) => r[8]) };
  }
  it('a vibrato sound, and a sound the planner still plays (a glide), read the same table', () => {
    const levels = [15, 14, 13, 12, 11, 10, 9];
    const r = levelsPlayed({ volume: 'FEDCBA9', vibrato: { cents: 10, hz: 5, from: 0 } }, levels.length);
    expect(r.got).toEqual(levels.map((l) => r.table[6][l]));
    const g = levelsPlayed({ volume: 'FEDCBA9', glide: 3 }, levels.length);
    expect(g.got).toEqual(levels.map((l) => g.table[6][l]));
  });
  it('a sound\'s note at volume 6 plays the levels of the imported table, as an instrument does', () => {
    if (!App.formats || !App.formats.importPT3) require('../../helpers/harness.js').load('src/formats/pt3.js');
    const song = App.formats.importPT3(pt3()).song;
    expect(!!song.volumeTable).toBe(true);
    const table = song.volumeTable.levels;
    // A sound whose level steps down from 15 to 9, and the same levels as an instrument's lines.
    const levels = [15, 14, 13, 12, 11, 10, 9];
    song.palette = { name: '', sounds: [{ id: 'k', name: 'k', kind: 'tone', sound: { volume: levels.map((l) => l.toString(16).toUpperCase()).join('') } }] };
    const p = song.patterns[0];
    p.rows = 16;
    const cells = core.positionCells(p);
    for (let c = 0; c < 3; c++) cells[c].length = 0;
    for (let r = 0; r < 16; r++) for (let c = 0; c < 3; c++) cells[c][r] = null;
    song.speed = 1;
    cells[0][0] = { note: 60, sound: { id: 'k' }, volume: 6 };
    expect(core.validateSong(heldSong(song)).errors).toEqual([]);
    const got = core.sequenceSong(heldSong(song)).frames.slice(0, levels.length).map((r) => r[8]);
    expect(got).toEqual(levels.map((l) => table[6][l]));
    // The table differs from the plain rule at these levels, so the test tells them apart.
    expect(levels.some((l) => table[6][l] !== Math.round(6 * l / 15))).toBe(true);
  });
});

describe('the written form: a run written once, labels not repeating the lanes', () => {
  const W = (settings) => F.write(F.fromSettings(settings, CLOCK_128).form);
  it('writes the volume, switches and noise lanes as text, a run of equal steps once with its count', () => {
    const w = W({ volume: 'FEDC000000000000000000000000|0', noise: { period: 31, frames: [0] }, fade: 2 });
    expect(w.lanes.volume).toBe('FEDC0(24)|0');
    expect(w.lanes.switches).toBe('31');
    expect(w.lanes.noise).toBe('V');
    // A short run is written step by step, where that is no longer.
    expect(W({ volume: 'FFFF|0' }).lanes.volume).toBe('FFFF|0');
  });
  it('writes the pitch and buzz steps as short words, a run once as [count, step]', () => {
    const w = W({ volume: 'F', slide: { cents: -100, frames: 4 }, pitch: [12, 0], buzz: { shape: 10, tone: true, from: 2 } });
    expect(w.lanes.pitch).toEqual(['12 -100c', '-75c', '-50c', '-25c', 0]);
    expect(w.lanes.buzz).toEqual(['-', '-', 'Atr', 'At']);
    expect(W({ volume: '|F', arp: { steps: [0, 12], speed: 12 } }).lanes.pitch).toEqual(['|', [12, 0], [12, 12]]);
    const drift = W({ volume: 'F', buzz: { shape: 10, drift: { by: 2, every: 30 } } });
    expect(drift.lanes.buzz).toEqual(['Ar+2', '|', [29, 'A+2'], [30, 'A-2'], 'A+2']);
    const fixed = W({ volume: 'F', hz: 440 });
    expect(fixed.lanes.pitch).toEqual([F.fromSettings({ volume: 'F', hz: 440 }, CLOCK_128).form.lanes.pitch.steps[0].fixedPeriod + 'p']);
  });
  it('writes a label "=" only where the lanes give it exactly', () => {
    const w = W({ volume: 'FEDCBA9|8', fade: 12, noise: { period: 3, frames: [0, 1] }, slide: { cents: -60, frames: 3 } });
    expect(w.labels.settings).toEqual({ volume: '=', fade: 12, noise: '=', slide: '=' });
    // A chord pattern of two frames a step is not what the lane reads as one frame a step: kept.
    const kept = W({ volume: '|F', arp: { steps: [0, 7], speed: 2 } });
    expect(kept.labels.settings.arp).toEqual({ steps: [0, 7], speed: 2 });
    // A value no longer than "=" is kept as it is.
    expect(W({ volume: 'F', fade: 2 }).labels.settings).toEqual({ volume: 'F', fade: 2 });
  });
  it('writes a range that is the Lite version, lanes and labels, as "lite"', () => {
    const lite = { volume: 'FEDD|D', fade: 2 };
    const w = W({ volume: 'F', buzz: { shape: 8 }, lite: lite, ranges: [{ from: 62, sound: lite }] });
    expect(w.ranges).toEqual([{ from: 62, sound: 'lite' }]);
    expect(w.labels.settings.ranges).toEqual([{ from: 62, sound: 'lite' }]);
  });
  it('reads every library and part sound back as it was written, field for field', () => {
    const all = Object.keys(lib).filter((id) => lib[id].form).map((id) => [id, lib[id].form]);
    ['partSounds', 'earlierPartSounds'].forEach((set) => ['tune', 'chords', 'bass'].forEach((p) => all.push([set + '.' + p, App.presets[set][p].form])));
    expect(all.length).toBe(304);
    const bad = all.filter((x) => JSON.stringify(F.read(F.write(x[1]))) !== JSON.stringify(x[1])).map((x) => x[0]);
    expect(bad).toEqual([]);
    // And the written form is shorter than the form as it is held, for each.
    const longer = all.filter((x) => JSON.stringify(F.write(x[1])).length >= JSON.stringify(x[1]).length).map((x) => x[0]);
    expect(longer).toEqual([]);
  });
  it('refuses a written form it cannot read, saying where', () => {
    const no = (w) => { try { F.read(w); return null; } catch (e) { return e instanceof RangeError ? e.message : 'not a RangeError'; } };
    const labels = { settings: { volume: 'F' } };
    expect(no({ lanes: { volume: 'F(x)' }, labels: labels })).toContain('.lanes.volume has a run without its count');
    expect(no({ lanes: { volume: 'F|E|D' }, labels: labels })).toContain('has two bars');
    expect(no({ lanes: { volume: 'FG' }, labels: labels })).toContain('has a step it cannot hold: G');
    expect(no({ lanes: { volume: 'F|' }, labels: labels })).toContain('has its bar after its last step');
    expect(no({ lanes: { volume: 'F(70000)' }, labels: labels })).toContain('is longer than 65535 steps');
    expect(no({ lanes: { volume: 'F', pitch: ['12x'] }, labels: labels })).toContain('cannot hold');
    expect(no({ lanes: { volume: 'F', pitch: 'F' }, labels: labels })).toContain('must be written as a list');
    expect(no({ lanes: { volume: 'F', buzz: ['Z'] }, buzz: { shape: 8 }, labels: labels })).toContain('cannot hold');
    expect(no({ lanes: { volume: 'F' }, labels: { settings: { volume: 'F', slide: '=' } } })).toContain('.labels.settings.slide is not held by its lanes');
    expect(no({ lanes: { volume: 'F' }, ranges: [{ from: 60, sound: 'lite' }], labels: labels })).toContain('names a Lite version it does not have');
    expect(no('F')).toContain('must be an object');
  });
});
