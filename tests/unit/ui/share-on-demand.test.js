// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-008, EXP-008, BGN-016. The Share stage loads only what its two
// Save buttons write (the .tap and the WAV): the game build's files (the
// game players and their text, the effect room, the .asm writer) wait for
// More formats or the Export dialog. The effect bank comes with Share: the
// one complete player serves every export, so Share's .tap of a song with
// effects needs it (EXP-044). Smallest first still picks
// between both song forms, so the .tap and the WAV are the same bytes with
// the Share files alone as with the whole Export group.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { runFile } = require('../../../scripts/app-loader.js');
const { readdirSync } = require('node:fs');

// Loaded as the Share stage loads it: the start-up files, then the share
// group up to its workings (the harness follows the group's own order).
const App = load('src/ui/share-model.js');
const { fixture, pt3, onTarget } = require('../../helpers/golden-songs.js');
const share = App.ui.shareModel;
const exportModel = App.ui.exportModel;

// The .xay writer builds the one complete player's song data (FMT-042), so it
// comes with the game files; Share makes no .xay.
const GAME = ['src/players/game-bin.js', 'src/players/game-asm.js', 'src/allocator/effect-room.js', 'src/formats/game.js', 'src/formats/xay-reference.js', 'src/formats/xay.js'];
// In Share for the complete player's .tap with effects (EXP-044).
const BANK = 'src/formats/effect-bank.js';
const TIME = 'src/formats/frame-time.js';
const groups = App.files.onDemand;
// What the Share files alone hold, read before More formats is pressed below.
const before = {
  exportGame: App.formats.exportGame, game: App.players.game, effectRoom: App.allocator ? App.allocator.effectRoom : undefined, effectBank: App.formats.effectBank,
  gameFrameTimes: App.formats.gameFrameTimes, address: App.formats.parseAddress && App.formats.parseAddress('#8000')
};

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the Share group leaves the game files to the Export dialog', () => {
  it('none of the game files is in the share group or at start-up; the export group still has every one', () => {
    for (const f of GAME) {
      expect(groups.share, f).not.toContain(f);
      expect(App.files.start, f).not.toContain(f);
      expect(groups.export, f).toContain(f);
    }
    expect(groups.share).toContain(BANK);
    expect(groups.export).toContain(BANK);
  });

  it('everything else the Export dialog loads comes with Share, so More formats adds only the game files', () => {
    const rest = groups.export.filter((f) => GAME.indexOf(f) === -1);
    for (const f of rest) expect(groups.share, f).toContain(f);
    expect(groups.export.filter((f) => groups.share.indexOf(f) === -1)).toEqual(GAME);
  });

  it('the frame time model is in both groups, before the player search uses it in Share and before the game writer in Export', () => {
    expect(groups.share).toContain(TIME);
    expect(groups.export).toContain(TIME);
    expect(groups.export.indexOf(TIME)).toBeLessThan(groups.export.indexOf('src/formats/game.js'));
    expect(App.files.start).not.toContain(TIME);
  });

  it('with the Share files alone the game writer is not there, and the time model and address reader are', () => {
    expect(before.exportGame).toBe(undefined);
    expect(before.game).toBe(undefined);
    expect(before.effectRoom).toBe(undefined);
    expect(typeof before.effectBank).toBe('function');
    expect(typeof before.gameFrameTimes).toBe('function');
    expect(before.address).toBe(32768);
  });
});

// Each Save button's file for a song: the .tap in each form Share can ask
// for (the smallest, or a form taken from an offer) and the WAV.
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'].map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));
function written() {
  const out = {};
  for (const [name, song] of SONGS) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      const s = onTarget(song, machine);
      for (const form of [undefined, 'compact', 'stream']) {
        share.useForm(s, form);
        const made = exportModel.makeFiles(s, share.choiceFor('tap', s), { untitled: 'Untitled song' });
        out[`${name} ${machine} tap ${form || 'smallest'}`] = made.files.length ? Array.from(made.files[0].bytes) : made.errors.map((e) => e.error);
      }
      share.useForm(null, undefined);
      if (name.endsWith('.pt3')) continue;
      const wav = exportModel.makeFiles(s, share.choiceFor('wav', s), { untitled: 'Untitled song' });
      out[`${name} ${machine} wav`] = wav.files.length ? Array.from(wav.files[0].bytes) : wav.errors.map((e) => e.error);
    }
  }
  return out;
}

describe('the two Save buttons write the same bytes with the Share files alone as with the whole Export group', () => {
  const alone = written();
  // More formats: the Export dialog's group brings the game files.
  for (const f of [TIME].concat(GAME)) runFile(f);
  const whole = written();

  it('every .tap made (each song, both machines, each form), and every one is a file', () => {
    const taps = Object.keys(whole).filter((k) => / tap /.test(k));
    expect(taps.length).toBe(SONGS.length * 2 * 3);
    for (const k of taps) {
      expect(typeof alone[k][0], k).toBe('number');
      expect(alone[k], k).toEqual(whole[k]);
    }
  });

  it('every WAV made', () => {
    const wavs = Object.keys(whole).filter((k) => / wav$/.test(k));
    expect(wavs.length).toBe(5 * 2);
    for (const k of wavs) {
      expect(typeof alone[k][0], k).toBe('number');
      expect(alone[k], k).toEqual(whole[k]);
    }
  });
});
