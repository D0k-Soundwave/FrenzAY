// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-009, SND-012, BGN-013, EXP-008, VCH-009. The starters and the
// songs re-voiced with the chip library: every style starter and every
// song's own sounds are chip library sounds; every starter plays a
// re-voiced kit, each drum of it a chip library drum as the planner plays
// it at its own note; the earlier kits stay for the songs that name them.
// Every piece still fits the chip: it exports to .xay and .tap on both
// machines, and the planner gives it at least the room it had before
// (tests/fixtures/revoice/room-before.json, measured on the build before).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export']);
const P = require('../../helpers/listening-pieces.js');
const presets = App.presets;
const lib = presets.library.sounds;
const CHIP_FAMILIES = ['lead', 'bass', 'pad', 'kick', 'snare', 'hat', 'effect'];
const BEFORE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'fixtures', 'revoice', 'room-before.json'), 'utf8')).pieces;
const MACHINES = ['ZX128', 'PENTAGON'];

const isChip = (id) => !!lib[id] && CHIP_FAMILIES.indexOf(lib[id].family) !== -1;
const songs = [presets.songs.demo, presets.songs.lesson].concat(presets.songs.examples);

describe('the starters and songs name chip library sounds', () => {
  it('every starter\'s Tune, Chords and Bass, Empty included', () => {
    presets.styles.list.forEach((s) => ['tune', 'chords', 'bass'].forEach((p) => expect(isChip(s.sounds[p]), s.id + ' ' + p + ' ' + s.sounds[p]).toBe(true)));
  });
  it('every song\'s own sounds', () => {
    songs.forEach((d) => Object.keys(d.sounds || {}).forEach((p) => expect(isChip(d.sounds[p]), d.id + ' ' + p).toBe(true)));
  });
  it('a starter\'s parts are the family of their role: a lead, a pad, a bass', () => {
    const fam = { tune: 'lead', chords: 'pad', bass: 'bass' };
    presets.styles.list.forEach((s) => ['tune', 'chords', 'bass'].forEach((p) => expect(lib[s.sounds[p]].family, s.id + ' ' + p).toBe(fam[p])));
  });
});

describe('the re-voiced kits', () => {
  const MACHINE = 'ZX128';
  const CLOCK = App.core.CLOCKS[MACHINE];
  // A library drum as kit frames: the planner's registers, a one-step hit (6 frames) at its own note.
  function asFrames(sound, note) {
    const f = App.allocator.plan({ machine: MACHINE, length: 50,
      parts: { tune: { sound: sound, loudness: 15, notes: [{ note: note, on: 0, off: 6 }] } } }).frames;
    const tot = [0, 1, 2].map((c) => f.reduce((a, r) => a + (r[8 + c] & 15), 0));
    const ch = tot.indexOf(Math.max.apply(null, tot));
    const out = f.slice(0, 48).map((r) => {
      const toneOn = (r[7] & (1 << ch)) === 0, noiseOn = (r[7] & (8 << ch)) === 0;
      const per = r[2 * ch] | ((r[2 * ch + 1] & 15) << 8);
      return { level: r[8 + ch] & 15, hz: toneOn && per > 0 ? Math.round(CLOCK / (16 * per) * 10) / 10 : null, noise: noiseOn ? (r[6] & 31) : null };
    });
    let end = out.length;
    while (end > 1 && out[end - 1].level === 0) end--;
    return JSON.stringify(out.slice(0, end));
  }
  const made = {};
  const framesOf = {};
  // The Synthwave kit's Open hat (D0k, 8 December 2026: its hiss swelled up
  // to full, too much hiss): the library drum's own pitch and hiss, its
  // levels the design's falling shape (synthwave-darkwave.md, C B A 9 8 7).
  const RULED = { 'synthwaveKit openHat': { from: 'hatHiss2', levels: 'CBA987' } };
  // A drum added to a kit by D0k's ruling (8 December 2026), not in its
  // earlier kit nor a chip library drum: the Lo-fi kit's Vinyl crackle, the
  // sound made for the style palettes' gaps (style-palettes.md 4) as the
  // kit's drum: one frame of quiet hiss with no tone as designed (level 3),
  // made audible by D0k's marks (8 December 2026): three frames of hiss
  // falling 8, 7, 6, no tone.
  const ADDED = { 'lofiKit crackle': { name: 'Vinyl crackle', role: 'hat', frames: [
    { level: 8, hz: null, noise: 1 }, { level: 7, hz: null, noise: 1 }, { level: 6, hz: null, noise: 1 }] },
    // The Darkwave kit's hat and crash (D0k, 9 December 2026; style-palettes.md
    // 3.9), not in its earlier kit: chip library drums frame for frame
    // (hatHiss6 and hatHiss8), as the next test finds them.
    'darkwaveKit hat': { name: 'Closed hat', role: 'hat', library: 'hatHiss6' },
    'darkwaveKit crash': { name: 'Crash', role: 'cymbal', library: 'hatHiss8' } };
  Object.keys(lib).forEach((id) => {
    const e = lib[id];
    if (['kick', 'snare', 'hat', 'effect'].indexOf(e.family) === -1 || e.sound.buzz) return;
    made[asFrames(e.sound, e.range[0] + 12)] = id;
    framesOf[id] = asFrames(e.sound, e.range[0] + 12);
  });

  it('Change kit offers eight re-voiced kits; the eight earlier kits stay, so a song that names one plays as before', () => {
    expect(presets.KITS.length).toBe(8);
    expect(presets.EARLIER_KITS).toEqual(['rock', 'chip', 'synthwave', 'darkwave', 'orchestra', 'hand', 'scifi', 'lofi']);
    presets.KITS.concat(presets.EARLIER_KITS).forEach((k) => expect(!!presets.kits[k], k).toBe(true));
    presets.KITS.forEach((k) => expect(presets.EARLIER_KITS.indexOf(k), k).toBe(-1));
  });
  it('every starter plays a re-voiced kit', () => {
    presets.styles.list.forEach((s) => expect(presets.KITS.indexOf(s.kit) !== -1, s.id + ' ' + s.kit).toBe(true));
  });
  it('a re-voiced kit has the drums of its earlier kit, by id, role and name', () => {
    presets.KITS.forEach((k, i) => {
      const was = presets.kits[presets.EARLIER_KITS[i]];
      const own = presets.kits[k].drums.filter((d) => !ADDED[k + ' ' + d.id]);
      expect(own.map((d) => [d.id, d.role, d.name]), k).toEqual(was.drums.map((d) => [d.id, d.role, d.name]));
      presets.kits[k].drums.filter((d) => ADDED[k + ' ' + d.id]).forEach((d) => {
        const a = ADDED[k + ' ' + d.id];
        expect([d.role, d.name], k + ' ' + d.id).toEqual([a.role, a.name]);
      });
      expect(presets.kits[k].main, k).toEqual(was.main);
    });
  });
  it('each of its drums is a chip library drum with no buzz, frame for frame as the planner plays it, and no kit has one twice', () => {
    presets.KITS.forEach((k) => {
      const seen = {};
      presets.kits[k].drums.forEach((d) => {
        const added = ADDED[k + ' ' + d.id];
        if (added && !added.library) {
          expect(d.frames, k + ' ' + d.id).toEqual(added.frames);
          return;
        }
        if (added) expect(made[JSON.stringify(d.frames)], k + ' ' + d.id).toBe(added.library);
        const ruled = RULED[k + ' ' + d.id];
        const id = ruled ? (JSON.stringify(JSON.parse(framesOf[ruled.from]).map((x, i) => Object.assign({}, x, { level: parseInt(ruled.levels[i], 16) }))) ===
          JSON.stringify(d.frames) ? ruled.from : null) : made[JSON.stringify(d.frames)];
        expect(!!id, k + ' ' + d.id).toBe(true);
        expect(seen[id], k + ' ' + d.id + ' and ' + seen[id]).toBe(undefined);
        seen[id] = d.id;
      });
    });
  });
});

describe('every piece still fits the chip', () => {
  const pieces = P.pieces(App);
  // Ten starter styles stay (the ten-styles ruling, 11 December 2026; was 33,
  // eighteen starters; 35, twenty starters, before Synthwave and Darkwave
  // were withdrawn on 10 December 2026).
  it('24 pieces: nine starters, the demo, the lesson\'s song and thirteen examples', () => {
    expect(pieces.length).toBe(24);
    pieces.forEach((p) => expect(!!BEFORE[p.id], p.id).toBe(true));
  });
  pieces.forEach((piece) => {
    it(piece.id + ': exports to .xay and .tap on both machines, and the planner gives it the room it had', () => {
      const song = P.songOf(App, piece);
      MACHINES.forEach((m) => {
        const x = App.formats.exportXay(song, { target: m });
        expect(!!(x && x.bytes && x.bytes.length), piece.id + ' .xay ' + m + ' ' + (x && x.error)).toBe(true);
        const t = App.formats.exportTap(song, { target: m });
        expect(!!(t && t.bytes && t.bytes.length), piece.id + ' .tap ' + m + ' ' + (t && t.error)).toBe(true);
      });
      const room = P.roomOf(App, song);
      const was = BEFORE[piece.id];
      expect(room.hits, piece.id + ' drum hits heard').toBeGreaterThanOrEqual(was.hits);
      expect(room.turnFrames, piece.id + ' frames given up to the drums').toBeLessThanOrEqual(was.turnFrames);
      expect(room.cuts, piece.id + ' drums cut short').toBeLessThanOrEqual(was.cuts);
    });
  });
});
