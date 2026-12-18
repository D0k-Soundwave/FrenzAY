// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-002, NFR-008, SND-027, SND-028, EDT-021, EDT-022, UIX-025. The song
// features' code loads on first use (ruled 9 December 2026): sound lanes,
// moves, extra columns, the virtual channel and the scene features are the features group,
// loaded before the first plan of a song that uses them, on open and with
// every group whose screens or writers make or read them; start-up keeps
// only features.js. This file runs the app's files itself, without the
// group (the test harness loads it with the start-up files), then loads it:
// every shipped song plays the same frames either way, on the 128K and the
// Pentagon, and a song using the features is never played without it.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { runFile } = require('../../../scripts/app-loader.js');
const { readFileSync } = require('node:fs');
const { onTarget } = require('../../helpers/golden-songs.js');

runFile('src/identity.js');
runFile('src/app.js');
const App = global.App;
const files = App.files;
files.start.filter((f) => f !== 'src/start.js').forEach(runFile);
// What the shipped songs are made of (the start and lessons groups' song files).
files.onDemand.start.filter((f) => /^src\/(presets\/|ui\/(strings-sounds-en|sounds-model|strings-start-en|start-model)\.js$)/.test(f)).forEach(runFile);
runFile('src/presets/starter-tunes.js');
const core = App.core;
const S = App.ui.startModel;

const GROUP = ['src/core/sound-lanes.js', 'src/core/moves.js', 'src/core/columns.js', 'src/core/virtual.js', 'src/core/scene.js', 'src/allocator/scene-plan.js'];
const songs = [['demo', S.buildSong(App.presets.songs.demo)]]
  .concat(App.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
  .concat(App.presets.starterTunes.list.map((d) => ['starter ' + d.id, S.buildStarterTune(d)]));
const frames = (song, machine) => core.sequenceSong(onTarget(song, machine)).frames;
// The showcase starters use the scene's features by design (D0k, 9 December
// 2026): Game loop's on/off and tone slides (Demo tune and Drum and bass,
// the others, are not in the list yet).
const SHOWCASE = ['starter gameLoop'];
const without = {};

// A plain song's project file with a feature added to its song.
const plain = () => core.createSong({ rows: 16, target: { machine: 'ZX128' } });
function projectWith(change) {
  const file = core.writeProject(plain());
  expect(file.ok).toBe(true);
  const data = JSON.parse(file.text);
  change(data.song);
  return JSON.stringify(data);
}
const withMoves = (s) => { s.moves = [{ name: '', steps: [0, 2, 0, -2], loop: 0 }]; };

describe('the song features load on first use (ruled 9 December 2026)', () => {
  it('start-up holds features.js and none of the group; the page loads the same; the group\'s groups list it', () => {
    const page = readFileSync('index.html', 'utf8');
    expect(files.start.includes('src/core/features.js')).toBe(true);
    expect(page.includes('src/core/features.js')).toBe(true);
    GROUP.forEach((f) => {
      expect(files.start.includes(f)).toBe(false);
      expect(page.includes(f)).toBe(false);
    });
    expect(files.onDemand.features).toEqual(GROUP);
    expect(files.withFeatures).toEqual(['pro', 'timeline', 'menus', 'instrument', 'sounds', 'lessons', 'formats', 'figures', 'export', 'share']);
    // The first-open groups neither list the files nor bring the group.
    ['write', 'start', 'fixes'].forEach((g) => {
      expect(GROUP.filter((f) => files.onDemand[g].includes(f)), g).toEqual([]);
      expect(files.withFeatures.includes(g), g).toBe(false);
    });
  });

  it('a group whose screens or writers make or read them brings the features group, its tags added first; another does not', () => {
    const added = [];
    const doc = {
      head: { appendChild(el) { added.push(el.src || el.href); return el; } },
      createElement() { return { addEventListener() {} }; },
    };
    global.document = doc;
    try {
      App.load('beats');
      expect(added).toEqual(files.onDemand.beats);
      added.length = 0;
      App.load('pro');
      expect(added.slice(0, GROUP.length)).toEqual(GROUP);
      expect(added.slice(GROUP.length)).toEqual(files.onDemand.pro);
    } finally {
      delete global.document;
    }
  });

  it('without the group: no shipped song uses the features but the showcase starters, and each other plays on the 128K and the Pentagon', () => {
    expect(core.featureCodeLoaded()).toBe(false);
    expect(core.laneFrame).toBe(undefined);
    for (const [id, song] of songs) {
      expect(core.usesFeatureCode(song), id).toBe(SHOWCASE.includes(id));
      if (SHOWCASE.includes(id)) continue;
      without[id] = { ZX128: frames(song, 'ZX128'), PENTAGON: frames(song, 'PENTAGON') };
    }
    expect(Object.keys(without).length).toBe(songs.length - SHOWCASE.length);
  });

  it('without the group: a showcase starter is not played; it says so, naming the group', () => {
    for (const id of SHOWCASE) {
      const song = songs.find((x) => x[0] === id)[1];
      let said = '';
      try { frames(song, 'ZX128'); } catch (e) { said = e.message; }
      expect(said, id).toContain('features');
    }
  });

  it('without the group: a song using a feature is never checked, played or planned; it says so, naming the group', () => {
    const uses = [
      ['moves', withMoves],
      // The song in memory holds its channels by position; the file names them by address (FMT-030).
      ['a move effect', (s) => { s.patterns[0].channels[0][0] = { note: 48, sample: 1, ornament: 0, volume: 15, effects: [{ type: 'vibrato', frames: 2, depth: 8 }] }; },
        (s) => { s.patterns[0].channels['1A'][0] = { note: 48, sample: 1, ornament: 0, volume: 15, effects: [{ type: 'vibrato', frames: 2, depth: 8 }] }; }],
      ['a lane sound', (s) => { s.samples[1] = { name: '', lanes: {} }; }],
      ['extra columns', (s) => { s.extraColumns = [1, 0, 0]; }, (s) => { s.extraColumns = { '1A': 1, '1B': 0, '1C': 0 }; }],
      ['a virtual note', (s) => { s.patterns[0].virtual = [{ note: 48 }].concat(new Array(15).fill(null)); },
        (s) => { s.patterns[0].channels.v1 = [{ note: 48 }].concat(new Array(15).fill(null)); }],
      ['a note\'s own move', (s) => { s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 60, move: { note: { frames: 2, depth: 8 } } }] }; }],
      ['a tone slide in period steps', (s) => { s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 60, toneSlide: { delay: 1, step: 2 } }] }; }],
      ['a base noise', (s) => { s.patterns[0].parts = { bass: [{ row: 0, length: 4, note: 36, baseNoise: 3 }] }; }],
      ['a sound\'s buzz offsets', (s) => { s.partSounds = { tune: { id: 'mine', name: 'Mine', sound: { volume: 'FF', noiseBuzzOffsets: [{ by: 1 }, { by: 2 }] } } }; }]
    ];
    for (const [what, change, inFile] of uses) {
      const s = plain();
      change(s);
      expect(core.usesFeatureCode(s), what).toBe(true);
      expect(() => core.validateSong(s), what).toThrow(/features group/);
      expect(() => core.sequenceSong(s), what).toThrow(/features group/);
      const read = core.readProject(projectWith(inFile || change));
      expect(read.ok, what).toBe(false);
      expect(read.needsFeatureCode, what).toBe(true);
    }
    const input = { machine: 'ZX128', length: 8, parts: { tune: { sound: { volume: 'F' }, notes: [{ note: 60, on: 0, off: 8, move: { note: { frames: 2, depth: 8 } } }] } } };
    expect(core.planUsesFeatureCode(input)).toBe(true);
    expect(() => App.allocator.plan(input)).toThrow(/features group/);
    const scene = { machine: 'ZX128', length: 8, parts: { tune: { sound: { volume: 'F', toneOffsets: [{ by: 1, accumulates: true }] }, notes: [{ note: 60, on: 0, off: 8 }] } } };
    expect(core.planUsesFeatureCode(scene)).toBe(true);
    expect(() => App.allocator.plan(scene)).toThrow(/features group/);
    // A song without them reads at once, without asking for the group.
    expect(core.readProject(core.writeProject(plain()).text).ok).toBe(true);
  });

  it('opening a song that uses them loads the group first, then reads it', async () => {
    const asked = [];
    const load = App.load;
    App.load = (group) => { asked.push(group); files.onDemand[group].forEach(runFile); return Promise.resolve(); };
    try {
      const plainRead = await core.readProjectReady(core.writeProject(plain()).text);
      expect(plainRead.ok).toBe(true);
      expect(asked).toEqual([]);
      const read = await core.readProjectReady(projectWith(withMoves));
      expect(asked).toEqual(['features']);
      expect(read.ok).toBe(true);
      expect(read.song.moves.length).toBe(1);
    } finally {
      App.load = load;
    }
    expect(core.featureCodeLoaded()).toBe(true);
    expect(typeof core.laneFrame).toBe('function');
  });

  it('with the group: every shipped song plays every frame as it did without it, on the 128K and the Pentagon', () => {
    expect(core.featureCodeLoaded()).toBe(true);
    for (const [id, song] of songs) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        if (SHOWCASE.includes(id)) { expect(frames(song, machine).length > 0, id).toBe(true); continue; }
        expect(frames(song, machine), id + ' on the ' + machine).toEqual(without[id][machine]);
      }
    }
  });
});
