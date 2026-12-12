// SPDX-License-Identifier: GPL-3.0-or-later
// The listening page tool for the instruments taken from scene songs
// (scripts/listen-scene-instruments.js): a measuring tool only, nothing of
// it is shipped. Proves the grouping by sound puts two copies of one sample
// that differ only by a constant volume offset in one group, and keeps a
// bass and a hi-hat apart; that the score on sounds read once is How close
// itself; and that the songs are 4 bars at 125 a minute in C minor, with
// the fixed parts off the sound under test's channel.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/analysis/copy-sound.js');
load('src/engine/render.js');
load('src/presets/part-sounds.js');
const L = require('../../../scripts/listen-scene-instruments.js');
const A = App.analysis;

const line = (volume, extra) => Object.assign({ tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, extra || {});
// A tone that fades from `top` by one step every two frames, then holds.
function fading(top) {
  const frames = [];
  for (let i = 0; i < 12; i++) frames.push(line(top - Math.floor(i / 2)));
  return { name: '', loop: frames.length - 1, frames: frames };
}
const entry = (sample, kind, noteMost) => ({ sample: sample, ornament: null, envelope: null, kind: kind, noteMost: noteMost });
const heardOf = (e, type) => A.heard(L.recordingOf(App, L.noteFrames(App, e, L.compareNote(e, type))));

describe('scene instruments listening tool: one of each sound', () => {
  it('puts two copies of one sample a constant volume apart in one group', () => {
    const loud = { id: 'a', heard: heardOf(entry(fading(15), 'lead', 60)) };
    const quiet = { id: 'b', heard: heardOf(entry(fading(12), 'lead', 60)) };
    const score = A.closenessHeard(loud.heard, quiet.heard);
    console.log('    a sample against itself 3 volume steps quieter: ' + score);
    const groups = L.groupSounds(App, [loud, quiet], L.THRESHOLD);
    expect(groups.length).toBe(1);
    expect(groups[0].first.id).toBe('a');
    expect(groups[0].members.map((m) => m.item.id)).toEqual(['b']);
  });

  it('keeps a bass and a hi-hat apart, even when compared as one type', () => {
    const bass = { id: 'bass', heard: heardOf(entry(fading(15), 'bass', 36)) };
    const hatSample = { name: '', loop: 4, frames: [15, 11, 7, 3, 0].map((v) => line(v, { tone: false, noise: true })) };
    const hat = { id: 'hat', heard: heardOf(entry(hatSample, 'hat', 60)) };
    console.log('    a bass against a hi-hat: ' + A.closenessHeard(bass.heard, hat.heard));
    const groups = L.groupSounds(App, [bass, hat], L.THRESHOLDS[0]);
    expect(groups.length).toBe(2);
  });

  it('scores sounds read once as How close scores the recordings', () => {
    const a = L.recordingOf(App, L.noteFrames(App, entry(fading(15), 'lead', 60), 60));
    const b = L.recordingOf(App, L.noteFrames(App, entry(fading(15), 'lead', 62), 62));
    expect(A.closenessHeard(A.heard(a), A.heard(b))).toBe(A.closeness(a, b));
  });

  it('compares every drum and effect at C-4, so one drum at two pitches is one group, and plays it at its own note', () => {
    for (const type of ['kick', 'snare', 'hat', 'effect']) {
      expect(L.compareNote(entry(fading(15), type, 43), type)).toBe(60);
      expect(L.playNote(entry(fading(15), type, 43), type)).toBe(43);
    }
    expect(L.compareNote(entry(fading(15), 'bass', 43), 'bass')).toBe(36);
    expect(L.playNote(entry(fading(15), 'bass', 43), 'bass')).toBe(36);
    expect(L.playNote(entry(fading(15), 'lead', 43), 'lead')).toBe(60);
    // A tone kick played most at G-2 in one song and at C-4 in another.
    const kick = { name: '', loop: 7, frames: [15, 14, 12, 10, 8, 6, 3, 0].map((v, i) => line(v, { pitch: i * 40 })) };
    const low = { id: 'low', heard: heardOf(entry(kick, 'kick', 43)) };
    const high = { id: 'high', heard: heardOf(entry(kick, 'kick', 60)) };
    expect(L.groupSounds(App, [low, high], L.THRESHOLD).length).toBe(1);
  });

  it('never skips a pair the full score would group: the loudness bound is at least the score', () => {
    const items = [fading(15), fading(12), fading(9)].map((s, i) => heardOf(entry(s, 'lead', 60 + i)));
    for (const x of items) for (const y of items) expect(L.boundOf(x, y) >= A.closenessHeard(x, y)).toBe(true);
  });
});

describe('scene instruments listening tool: the songs', () => {
  const IN_C_MINOR = [0, 2, 3, 5, 7, 8, 10];
  it('is 4 bars of 16 rows at speed 6: 125 a minute on the 128K, about 8 seconds', () => {
    expect(L.ROWS).toBe(64);
    expect(L.SPEED).toBe(6);
    const fps = App.core.frameRate('ZX128');
    expect(Math.round(fps * 60 / (L.SPEED * 4))).toBe(125);
    expect(Math.round(L.ROWS * L.SPEED / fps)).toBe(8);
  });

  it('plays C minor: every note in its scale, the B natural only over the G chord', () => {
    const notes = L.BASSLINE.concat(L.MELODY, L.PAD);
    for (const n of notes) {
      const pc = n.note % 12;
      expect(IN_C_MINOR.indexOf(pc) >= 0 || (pc === 11 && n.row >= 48)).toBe(true);
    }
    expect(L.CHORDS.map((c) => c.name)).toEqual(['Cm', 'Ab', 'Fm', 'G']);
  });

  it('gives every type a song, the sound under test on channel A and the fixed parts on B and C', () => {
    load('src/allocator/planner.js');
    const e = entry(fading(15), 'lead', 60);
    for (const type of L.TYPES) {
      e.noteMost = 48;
      const frames = L.songFrames(App, e, type);
      expect(frames.length).toBe(L.ROWS * L.SPEED);
      const alone = L.testFrames(App, e, L.testNotes(e, type), L.ROWS, L.SPEED, L.ROWS * L.SPEED);
      frames.forEach((f, i) => {
        expect([f[0], f[1], f[8], f[7] & 0x09]).toEqual([alone[i][0], alone[i][1], alone[i][8], alone[i][7] & 0x09]);
      });
      // The fixed parts sound on B or C somewhere in every song.
      expect(frames.some((f) => (f[9] & 0x1f) > 0 || (f[10] & 0x1f) > 0)).toBe(true);
    }
  });

  it('gives the buzz registers to the sound under test when it uses the buzz', () => {
    const a = new Array(14).fill(1);
    const p = new Array(14).fill(2);
    a[7] = 0x36; p[7] = 0x09;
    const joined = L.joinFrame(a, p, true);
    expect([joined[11], joined[12], joined[13]]).toEqual([1, 1, 1]);
    expect(L.joinFrame(a, p, false)[13]).toBe(2);
    expect(joined[7]).toBe(0x00 | 0x00);
  });
});

describe('scene instruments listening tool: the page', () => {
  it('loads the app\'s song model, presets, planner and engine by relative path from the repo, in the app\'s order, then the songs and the list', () => {
    const path = require('node:path');
    const fs = require('node:fs');
    const out = path.join(__dirname, '..', '..', '..', 'capture-out', 'scene-instruments', 'listen');
    const html = L.page(App, out);
    const srcs = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
    expect(srcs[srcs.length - 1]).toBe('data.js');
    expect(srcs[srcs.length - 2]).toBe('../../../scripts/listen-songs.js');
    const app = srcs.slice(0, -2).map((s) => s.replace('../../../', ''));
    expect(app).toEqual(App.files.start.filter((f) => /^src\/(identity\.js|app\.js|(core|presets|allocator|engine)\/)/.test(f)));
    for (const s of srcs.slice(0, -1)) expect(fs.existsSync(path.join(out, s))).toBe(true);
    expect(app.indexOf('src/engine/ayumi.js') >= 0 && app.indexOf('src/allocator/planner.js') >= 0).toBe(true);
    expect(/<script src="[^"]*src\/ui\//.test(html)).toBe(false);
  });
});
