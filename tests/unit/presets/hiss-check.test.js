// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-010, SND-008, SND-015, EXP-008. Whole-note hiss in every shipped
// song (D0k, 8 December 2026): the demo song, the example songs and the
// starter tunes. In every block of each, on the 128K and the Pentagon, no
// note of a part with hiss has its hiss cut in and out; a song in which no
// note of a melodic part ever lost the noise plays every frame as it did
// before the rule (its frames pinned by a fingerprint taken before it); the
// clash report names every note that plays without its hiss, as the planner
// reports it; and a song the rule changes still exports exactly on both
// machines.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { xayFrames } = require('../../helpers/player-runs.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const { onTarget, appFrames, same } = require('../../helpers/golden-songs.js');
const { wholeNoteBreaks } = require('../../helpers/whole-note-hiss.js');
const core = App.core;
const S = App.ui.startModel;
const T = App.presets.starterTunes;
const F = App.formats;
const model = App.ui.exportModel;
const MACHINES = ['ZX128', 'PENTAGON'];

const songs = [['demo', S.buildSong(App.presets.songs.demo)]]
  .concat(App.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
  .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => T[k].map((d) => ['starter ' + d.id, S.buildStarterTune(d)])));
const songById = (id) => songs.find((x) => x[0] === id)[1];

// FNV-1a over every frame's 14 registers.
function fingerprint(frames) {
  let h = 0x811c9dc5;
  for (const fr of frames) for (let r = 0; r < 14; r++) { h ^= fr[r] & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}

// Measured before the rule (8 December 2026): the shipped songs in which no
// note of a melodic part lost the noise on any frame, on either machine.
const BEFORE = {
  'demo': { ZX128: 'f11f1919', PENTAGON: '217293af' },
  // With no harsh hiss (merge of 8 December 2026; was 103d5fc2 e86f78ea)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 26f33780 41b41dc4)
  'ode-to-joy': { ZX128: '4a04837f', PENTAGON: '62645e7a' },
  // With no harsh hiss (merge of 8 December 2026; was 86cf5d21 de8a4599)
  'irish-washerwoman': { ZX128: '7f3e00fd', PENTAGON: '584bfb19' },
  // With no harsh hiss (merge of 8 December 2026; was 69ed983f 32e44eda)
  'wiegenlied': { ZX128: '59e5552a', PENTAGON: 'c9ba1e03' },
  // With no harsh hiss (merge of 8 December 2026; was 9f2d1f07 15bd2bb7)
  'toccata': { ZX128: 'c7afcef', PENTAGON: 'acca373f' },
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 3c43cf9 e29b1ae5)
  'infernal-galop': { ZX128: 'e904afbd', PENTAGON: 'f14b5e0d' },
  'envelope-dance': { ZX128: 'c114e43d', PENTAGON: 'f05ca7bf' },
  'cold-city': { ZX128: '9d2ba5b4', PENTAGON: 'a2a5cd82' },
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 709425ba e2b7b981)
  'press-start': { ZX128: '62cf34ad', PENTAGON: '33d9acbc' },
  'boss-fight': { ZX128: 'fcdb3d0c', PENTAGON: '9e478d14' },
  // With no harsh hiss (merge of 8 December 2026; was 331a590b 3a2e0c88)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was b9710da6 402148d0)
  'starter reggaeSka': { ZX128: '70b88768', PENTAGON: '4ff21bb2' },
  // With no harsh hiss (merge of 8 December 2026; was 3ac841f c0f5ab8c)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 4429987d 3490c435)
  // Metal's lead the Overdriven guitar with its buzz, two octaves down (D0k, 10 December 2026) (was 19c9324f 9ea210df)
  // Section crash rings alone on the first beat (D0k, 10 December 2026; accentAlone, the Chords resting for it) (was 9e258993 bb379e7f)
  'starter metal': { ZX128: 'f2ac4158', PENTAGON: 'd9aae093' },
  // Using the scene's features (D0k, 9 December 2026; was c02d9b12 86f0e39f)
  'starter gameLoop': { ZX128: 'e9c8424e', PENTAGON: '2e7e3cd5' },
  'starter fourChordPop': { ZX128: 'b63dec03', PENTAGON: '3569382e' },
  // Using the scene's features (D0k, 9 December 2026; was 8eb64104 39127e51)
  'starter demoTune': { ZX128: '558234bb', PENTAGON: '1338a2c4' },
  // With no harsh hiss (merge of 8 December 2026; was 3719e81 364d1747)
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter folkTune': { ZX128: '98878f21', PENTAGON: '4b77e197' },
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter lullaby': { ZX128: '9b82d1f0', PENTAGON: '48b14df6' },
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 5791caa3 c135d420)
  // Withdrawn, D0k, 10 December 2026 (was 'starter darkwave': { ZX128: 'b67c0d3d', PENTAGON: '848d7232' })
  // With no harsh hiss (merge of 8 December 2026; was cc89c1f5 5351e6d5)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 925090f9 3d50246d)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was a3ff95c1 7a78b880)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 5f16e310 6e5d08b2)
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter trance': { ZX128: 'f42c7fc3', PENTAGON: '842df9f7' },
  // With no harsh hiss (merge of 8 December 2026; was d45e0bda 3b5c0e70)
  // Using the scene's features (D0k, 9 December 2026; was bc2ff422 2b65ff8c)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 2ccd8d72 570100d1)
  'starter drumAndBass': { ZX128: '2472fd6f', PENTAGON: '28ea57c4' },
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter baroque': { ZX128: '4285d6ce', PENTAGON: 'e9144beb' },
  // With no harsh hiss (merge of 8 December 2026; was e7856f3a eb606d99)
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter funk': { ZX128: 'a6ec2f5b', PENTAGON: 'ebed59bf' },
  // With no harsh hiss (merge of 8 December 2026; was 54fccf2e e4545a27)
  'starter blues': { ZX128: 'd27e5e83', PENTAGON: 'c0a42401' }
};
// Measured before the rule too: the songs in which some notes lost the
// noise, but each of them on every frame its sound asks for it (a pick or
// a breath of one frame, or a note under the drums from start to end), so
// they already played without hiss whole and the rule changes no frame.
const WHOLE_BEFORE = {
  // With no harsh hiss (merge of 8 December 2026; was cdc64b00 3128bf1b)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 10344b69 3394ffad)
  'deep-space': { ZX128: 'd9289e56', PENTAGON: 'aa5959cd' },
  // With no harsh hiss (merge of 8 December 2026; was abe8cab6 1f229613)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 37102cb9 50198726)
  'red-alert': { ZX128: 'a21ea2a1', PENTAGON: '1e23fd6a' },
  // With no harsh hiss (merge of 8 December 2026; was d334eae8 d08236bb)
  'level-1': { ZX128: '8aeb56a5', PENTAGON: '79a4fd64' },
  // With no harsh hiss (merge of 8 December 2026; was 47fa38da eb3132b1)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was b1aef62e e561e364)
  // Withdrawn, D0k, 10 December 2026 (was 'starter synthwave': { ZX128: 'f17cd7ec', PENTAGON: 'b67b1125' })
  // With no harsh hiss (merge of 8 December 2026; was 73c584e7 a977bfcb)
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter littleOrchestra': { ZX128: '386afcce', PENTAGON: 'dd0eef12' },
  // With no harsh hiss (merge of 8 December 2026; was 6cac3004 4223c9f5)
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was a846dbfd 30b585ee)
  'starter italoDisco': { ZX128: 'e3dfdf7d', PENTAGON: 'f9bd423a' },
  // With no harsh hiss (merge of 8 December 2026; was 9b5392b4 e4506446)
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter fanfare': { ZX128: '2c903785', PENTAGON: '84d67664' },
  // With no harsh hiss (merge of 8 December 2026; was ab9f9f07 3c93441)
  'starter lofiBeats': { ZX128: '8aaeca75', PENTAGON: '913c53e5' },
  // The four the rule changed until no harsh hiss gave each a sound of the
  // same job with none (merge of 8 December 2026): the rule changes no frame
  // of them now. Their frames before the rule were neon-drive 35f8505f
  // 69ce7d63, rockBand b8f2b529 a35dabf6, sciFi 2c9f99cd 9e71de26 and spooky
  // c6557f09 d21b7085, with the sounds they had then.
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 11379e8c f9dad240)
  'neon-drive': { ZX128: '9b72ffeb', PENTAGON: '6392c5ee' },
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was a6578a27 b6ef93ee)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 280eed69 b20b8d05)
  // Section crash rings alone on the first beat (D0k, 10 December 2026; accentAlone, the Chords resting for it) (was 517065d9 d3e79f92)
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter rockBand': { ZX128: '4949f575', PENTAGON: 'b920f292' },
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was a085492 7a95b958)
  'starter sciFi': { ZX128: '8bed5b3', PENTAGON: '861db9cd' }
  // Round bass and Ringing buzz bass end low (D0k, 9 December 2026) (was 787155b3 ae39414b)
  // Rewritten to its genre (genre-rewrites.md, 10 December 2026) (was 2d361c18 9d4780fd)
  // Taken out with the style (the ten-styles ruling, 11 December 2026), was: 'starter spooky': { ZX128: 'd668f27a', PENTAGON: '9beb573b' }
};
// No shipped song is changed by the rule now. The song it reaches, for the
// tests of the clash report and the exports: Rock band with the Tune and Bass
// it had before no harsh hiss (leadToneHiss1 and bassBuzz1, both
// still in the library), whose lead's hiss the rule cuts on notes under the
// drums.
// Rock band as it was before the genre rewrites (tests/fixtures), the song
// these tests were written for.
const rockDef = require('../../fixtures/rock-band-before-genre.js');
const REACHED = S.buildStarterTune(Object.assign({}, rockDef, { sounds: Object.assign({}, rockDef.sounds, { tune: 'leadToneHiss1', bass: 'bassBuzz1' }) }));
// Metal (a run of speeds, so each block starts at its own place in the
// run) with the same earlier lead and bass: the clash report plans each
// block at the pace it first plays at, as the song plays it. It was the new
// Rock band until that starter was taken out (the ten-styles ruling, 11
// December 2026).
const metalDef = ['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => T[k]).find((d) => d.id === 'metal');
const REACHED_NEW = S.buildStarterTune(Object.assign({}, metalDef, { sounds: Object.assign({}, metalDef.sounds, { tune: 'leadToneHiss1', bass: 'bassBuzz1' }) }));

// Each block the song plays, once for each pace it starts at: the input
// and the planner's answer.
function blockPlans(song) {
  const out = [];
  const real = core.planBlockFull;
  core.planBlockFull = function (s, pi, pace, listen) {
    const r = real(s, pi, pace, listen);
    out.push({ pi, input: core.blockPlan(s, pi, pace), r });
    return r;
  };
  try { core.sequenceSong(song); } finally { core.planBlockFull = real; }
  return out;
}

describe('whole-note hiss in every shipped song', () => {
  it('lists every shipped song: the demo, the thirteen examples and the 10 starter tunes', () => {
    // 24 since ten starter styles stay (the ten-styles ruling, 11 December 2026; was 33, and 35 before Synthwave and Darkwave were withdrawn).
    expect(songs.length).toBe(24);
    expect(Object.keys(BEFORE).length + Object.keys(WHOLE_BEFORE).length).toBe(24);
  });

  for (const [id, song] of songs) {
    it(`${id}: no note of a part with hiss has it cut in and out, on the 128K and the Pentagon`, () => {
      for (const machine of MACHINES) {
        blockPlans(onTarget(song, machine)).forEach((b) => {
          expect(wholeNoteBreaks(b.input, b.r), `${id} on the ${machine}, block ${b.pi}`).toEqual([]);
        });
      }
    });
  }

  for (const id of Object.keys(BEFORE)) {
    it(`${id}: no melodic note ever lost the noise, so every frame plays as before the rule on the 128K and the Pentagon`, () => {
      for (const machine of MACHINES) expect(fingerprint(core.sequenceSong(onTarget(songById(id), machine)).frames), `${id} on the ${machine}`).toBe(BEFORE[id][machine]);
    });
  }

  for (const id of Object.keys(WHOLE_BEFORE)) {
    it(`${id}: every note that lost the noise lost all of it already, so every frame plays as before the rule on the 128K and the Pentagon`, () => {
      for (const machine of MACHINES) expect(fingerprint(core.sequenceSong(onTarget(songById(id), machine)).frames), `${id} on the ${machine}`).toBe(WHOLE_BEFORE[id][machine]);
    });
  }

  it('Rock band with its earlier lead: the rule reaches it, on the 128K and the Pentagon: some note plays without its hiss, and none has it cut in and out', () => {
    expect(App.allocator.clashFixes(REACHED).fixes.some((f) => f.kind === 'no-hiss')).toBe(true);
    for (const machine of MACHINES) {
      blockPlans(onTarget(REACHED, machine)).forEach((b) => {
        expect(wholeNoteBreaks(b.input, b.r), `Rock band, earlier lead, on the ${machine}, block ${b.pi}`).toEqual([]);
      });
    }
  });

  it('the clash report names every note whose hiss the rule cut (a note whose every frame of hiss a drum took anyway is as it always was), one row a note, counted among the changes', () => {
    let named = 0;
    for (const [id, song] of songs.concat([['Rock band, earlier lead', REACHED], ['Metal, earlier lead', REACHED_NEW]])) {
      const want = [];
      const seen = {};
      blockPlans(song).forEach((b) => {
        if (seen[b.pi]) return;
        seen[b.pi] = true;
        b.r.report.decisions.filter((d) => d.what === 'no-hiss' && d.cut > 0).forEach((d) => want.push(b.pi + ' ' + d.part + ' ' + d.note));
      });
      const found = App.allocator.clashFixes(song);
      const rows = found.fixes.filter((f) => f.kind === 'no-hiss');
      expect(rows.map((f) => f.pattern + ' ' + f.part + ' ' + f.index).sort(), id).toEqual(want.sort());
      rows.forEach((f) => expect(typeof f.row === 'number' && typeof f.bar === 'number' && typeof f.key === 'string', id).toBe(true));
      expect(found.count, id).toBeGreaterThanOrEqual(rows.length);
      named += rows.length;
    }
    expect(named).toBeGreaterThan(0);
  });

  it('undoing a note played without its hiss tries the next gentlest fix, never the one undone, and the words say which', () => {
    const song = REACHED;
    const first = App.allocator.clashFixes(song).fixes.find((f) => f.kind === 'no-hiss');
    expect(first.which).toBe('hiss');
    expect(first.sound).toBe(core.partSoundOf(song, first.part).name);
    const again = App.allocator.clashFixes(song, { undone: { [first.key]: ['no-hiss'] } }).fixes;
    const mine = again.filter((f) => f.key === first.key || f.instead === first.key);
    expect(mine.length).toBeGreaterThan(0);
    mine.forEach((f) => expect(f.kind).not.toBe('no-hiss'));
  });

  // The starter tunes' exports on both machines are starter-tunes.test.js's.
  for (const id of ['Rock band, earlier lead']) {
    for (const machine of MACHINES) {
      it(`${id}: the rule changes its frames, and the .xay and the compact form still play every frame as the app on the ${machine}`, () => {
        const song = REACHED;
        const want = appFrames(model.songFor(song, machine));
        const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['xay'], own: true }), { untitled: 'Song' });
        expect(made.errors).toEqual([]);
        // The .xay 2.0 plays its song data on the one complete player (FMT-042).
        same(xayFrames(made.files[0].bytes, machine, want.length).frames, want, `${id} .xay on the ${machine}`);
        const c = F.buildCompact(song, { target: machine });
        expect(c.ok).toBe(true);
        same(c.frames, want, `${id} compact form on the ${machine}`);
      });
    }
  }
});
