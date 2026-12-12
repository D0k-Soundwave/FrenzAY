// SPDX-License-Identifier: GPL-3.0-or-later
// Larger players always play smaller players' data
// (docs/specs/compact-player-spec.md 15.11, EXP-011 amended): the smallest
// player is still chosen for each file, but every build whose parts hold
// another build's parts plays that build's song data frame for frame the
// same, and the "Any song" build plays every song data of the form. A
// player that holds more than one layout tells them apart by the mark in
// the song data itself (the high bit of the note count, then one layout
// byte). Each case is played in the test-only Z80 core against the app's
// frames, on both machines.
//
// How much is played: the "Any song" build and the build with every part
// play each song once through every position; each build with one part
// added plays the first 700 frames, which cover Start and the first
// pattern starts, where the layouts are read. The per-song trimmed players
// are played whole by trimmed.test.js and xay.test.js. REQ: EXP-008,
// EXP-011, EXP-012, FMT-003, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');
const { onTarget, same, fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const MACHINES = ['ZX128', 'PENTAGON'];
const SHORT = 700;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();

// Two patterns whose channel B ends the same, with channel volumes: every
// layout and item has something to do in it.
function layered() {
  const end = {};
  for (let r = 8; r < 32; r += 2) end[r] = { note: 40 + (r % 7), sample: 0, volume: 15 - (r % 9) };
  return songWith(core, [{ A: { 0: { note: 60, sample: 0, volume: 9 } }, B: Object.assign({ 0: { note: 45, sample: 0 }, 3: { note: 47 } }, end) },
    { A: { 0: { note: 64, sample: 0 } }, B: Object.assign({ 1: { note: 49, sample: 0 }, 5: { note: 51 } }, end) }],
  { rows: 32, patterns: 2, positions: [0, 1, 0] });
}
// 40 sounds, each different (#E9 for 32 up).
function manySounds() {
  const samples = [];
  for (let k = 0; k < 40; k++) samples.push(sound([{ volume: 15 - (k % 8), pitch: k + 1 }]));
  const cells = {};
  for (let k = 0; k < 40; k++) cells[k] = { note: 48 + (k % 12), sample: k + 1 };
  return songWith(core, { A: cells, B: { 0: { note: 60, sample: 3 }, 20: { note: 62, sample: 39 } } }, { rows: 48, samples });
}
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]), [['layered', layered()], ['40 sounds', manySounds()]]);

// Each layout the data can have: the plain one, each layout item alone,
// and all of them.
const LAYOUTS = { plain: { rule: false, form: {} }, numbered: { rule: false, form: { numbered: true } }, counts: { rule: false, form: { counts: true } },
  rule: { rule: true, form: {} }, all: { rule: true, form: { numbered: true, counts: true } } };

function appFrames(song) {
  const p = core.sequenceSong(song);
  if (!p.loop.settles) return { frames: p.frames, once: p.frames.length };
  const again = p.frames.slice(p.loopFrame);
  return { frames: p.frames.concat(again, again), once: p.frames.length };
}
// A game build with the song apart at 26,000, the song data at 34,000 and
// the working memory at 49,152: Start, then Play once a frame.
const PLAYER_AT = 26000;
const SONG_AT = 34000;
function playApart(build, data, machine, frames) {
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(PLAYER_AT, build.bytes);
  m.load(SONG_AT, data);
  m.poke(PLAYER_AT + build.labels.songAddress, SONG_AT & 0xff);
  m.poke(PLAYER_AT + build.labels.songAddress + 1, SONG_AT >> 8);
  return z80.playFrames(m, { start: PLAYER_AT, play: PLAYER_AT + 3, frames }).frames;
}
function gameBuild(switches, events) {
  const sw = switches.slice();
  if (!sw.includes('SONG_ADDR')) sw.push('SONG_ADDR');
  return F.buildPlayer('compact', { game: true, events, switches: sw, origin: PLAYER_AT, work: 0xc000 });
}

// Every part a song's data may lack, each as a change to what the data uses.
const EFFECTS = [0xe0, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6];
const FLAGS = ['noiseItems', 'noise', 'envelope', 'offsets', 'ornaments', 'line4', 'line2', 'volumeSlides', 'channelVolumes', 'spacing',
  'noteOff', 'events', 'soundsN', 'ornamentsN', 'continues', 'shifted', 'rule', 'numbered', 'counts'];
function withPart(uses, part) {
  const u = JSON.parse(JSON.stringify(uses));
  if (typeof part === 'number') { if (!u.effects.includes(part)) u.effects.push(part); u.effects.sort((a, b) => a - b); } else u[part] = true;
  return u;
}
function lacks(uses, part) { return typeof part === 'number' ? !uses.effects.includes(part) : !uses[part]; }

describe('the data says how it is laid out (15.11 point 3)', () => {
  it('the plain layout is unmarked and byte for byte as before; a layout item sets the note count\'s high bit and one layout byte follows', () => {
    const song = layered();
    const plain = F.buildCompact(song, { target: 'ZX128', rule: false, form: {} });
    expect(plain.data[4] & 0x80).toBe(0);
    for (const [name, opts] of Object.entries(LAYOUTS)) {
      const b = F.buildCompact(song, Object.assign({ target: 'ZX128' }, opts));
      expect(b.ok, name).toBe(true);
      const marked = !!(b.report.form.numbered || b.report.form.counts);
      expect(!!(b.data[4] & 0x80), name).toBe(marked);
      if (marked) {
        expect(b.data[5], name).toBe((b.report.form.numbered ? 1 : 0) | (b.report.form.counts ? 2 : 0));
        expect(b.data[4] & 0x7f, name).toBe(plain.data[4]);
      }
    }
  });

  it('the reference player reads the layout from the data alone, with nothing said beside it', () => {
    for (const [name, song] of SONGS) {
      for (const [lname, opts] of Object.entries(LAYOUTS)) {
        const b = F.buildCompact(song, Object.assign({ target: 'ZX128' }, opts));
        if (!b.ok) continue;
        same(F.playCompact(b.data, b.frames.length), b.frames, name + ' ' + lname);
        const u = F.compactUses(b.data);
        expect({ numbered: u.numbered, counts: u.counts, rule: u.rule }, name + ' ' + lname)
          .toEqual({ numbered: b.report.form.numbered, counts: b.report.form.counts, rule: b.report.rule });
      }
    }
  });

  it('a player that holds more than one layout is built to tell them apart; a player for one layout is not', () => {
    const song = layered();
    const plainUses = F.compactUses(F.buildCompact(song, { target: 'ZX128', rule: false, form: {} }).data);
    const numUses = F.compactUses(F.buildCompact(song, { target: 'ZX128', rule: false, form: { numbered: true } }).data);
    expect(F.compactSwitchesFor([plainUses], { game: true })).not.toContain('LAYOUTS');
    expect(F.compactSwitchesFor([numUses], { game: true })).not.toContain('LAYOUTS');
    const both = F.compactSwitchesFor([plainUses, numUses], { game: true });
    expect(both).toContain('LAYOUTS');
    expect(both).toContain('NUMBERED');
  });
});

describe('every larger build plays the smaller build\'s data (15.11 points 2 and 5)', () => {
  for (const [name, song] of SONGS) {
    for (const machine of MACHINES) {
      it(`${name} on the ${machine}: its data, taken out of the file, played by each build with one part added`, () => {
        const s = onTarget(song, machine);
        const best = F.bestCompact(s, { target: machine, game: true });
        expect(best.ok, name).toBe(true);
        const data = best.built.data;
        const uses = F.compactUses(data);
        const app = appFrames(s);
        const n = Math.min(SHORT, app.frames.length);
        const want = app.frames.slice(0, n);
        let added = 0;
        for (const part of EFFECTS.concat(FLAGS)) {
          if (!lacks(uses, part)) continue;
          const bigger = withPart(uses, part);
          const sw = F.compactSwitchesFor([uses, bigger], { game: true, events: bigger.events });
          const build = gameBuild(sw, bigger.events);
          same(playApart(build, data, machine, n), want, `${name} with ${typeof part === 'number' ? '#' + part.toString(16) : part} added`);
          added++;
        }
        expect(added, name).toBeGreaterThan(0);
      });
    }
  }
});

describe('"Any song" plays every song data of the form (15.11 point 2)', () => {
  const any = F.buildPlayer('compact', { game: true, events: true, switches: F.COMPACT_ANY_PARTS, origin: PLAYER_AT, work: 0xc000 });

  it('the "Any song" build holds every part and every layout', () => {
    for (const n of ['SONG_ADDR', 'ITEM_SOUNDN', 'ITEM_ORNN', 'ITEM_CONT', 'ITEM_SHIFT', 'VOLRULE', 'NUMBERED', 'COUNTS', 'LAYOUTS']) {
      expect(F.COMPACT_ANY_PARTS, n).toContain(n);
    }
    expect(any.switches.filter((x) => x.indexOf('NO_') === 0)).toEqual([]);
  });

  for (const [name, song] of SONGS) {
    for (const machine of MACHINES) {
      it(`${name} on the ${machine}: the exported data, and the data in every layout, once through every position`, () => {
        const s = onTarget(song, machine);
        const app = appFrames(s);
        const want = app.frames.slice(0, app.once);
        const best = F.bestCompact(s, { target: machine, game: true });
        same(playApart(any, best.built.data, machine, want.length), want, name + ' as exported');
        for (const [lname, opts] of Object.entries(LAYOUTS)) {
          const b = F.buildCompact(s, Object.assign({ target: machine, endings: true, shifted: true }, opts));
          if (!b.ok) continue;
          same(playApart(any, b.data, machine, want.length), want, name + ' ' + lname);
        }
      });
    }
  }
});

describe('song data exported alone may use the layout items now (15.11)', () => {
  const t = (id) => id;
  it('the data alone is the data the song\'s own export carries, layout items included, and its needs name them', () => {
    for (const [name, song] of SONGS) {
      const own = F.exportGame(song, { target: 'ZX128', address: 30000, t });
      const alone = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'data', t });
      if (!own.ok || own.game.form !== 'compact') continue;
      expect(alone.game.form, name).toBe('compact');
      const needs = alone.notes.find((x) => x.id === 'needs').values.features;
      const u = F.compactUses(alone.bin);
      expect(needs.includes('volume-rule'), name).toBe(u.rule);
      expect(needs.includes('numbered-tracks'), name).toBe(u.numbered);
      expect(needs.includes('header-counts'), name).toBe(u.counts);
    }
  });
});
