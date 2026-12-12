// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, EXP-008, LIC-006. A song holds only the instruments chosen
// for it, never the whole library (D0k, 5 December 2026): a new song starts
// with only its starter's sounds, and no export or project file holds a
// library sound the song does not use. Shown two ways: the library ids a
// song's project file names are exactly the sounds its parts use, and every
// file made of it is the same byte for byte with the library emptied.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/ui/my-sounds-model.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/ui/start-model.js');
const App = load('src/ui/export-model.js');
const core = App.core;
const presets = App.presets;
const lib = presets.library;
const sm = App.ui.soundsModel;
const start = App.ui.startModel;
const exp = App.ui.exportModel;

const PARTS = ['tune', 'chords', 'bass'];
const idsIn = (text) => Object.keys(lib.sounds).filter((id) => text.indexOf('"' + id + '"') !== -1).sort();
// The library sounds a song's parts hold.
function partIds(song) {
  const out = [];
  PARTS.forEach((p) => { const v = song.partSounds && song.partSounds[p]; if (v && typeof v === 'object' && lib.sounds[v.id]) out.push(v.id); });
  return Array.from(new Set(out)).sort();
}

describe('a new song starts with only its starter\'s sounds', () => {
  it('every style starter: its project file names only the sounds of its three parts', () => {
    presets.styles.list.forEach((style) => {
      const song = start.buildStarter(style.id);
      const made = core.writeProject(song);
      expect(made.ok, style.id).toBe(true);
      const text = made.text;
      expect(idsIn(text), style.id).toEqual(partIds(song));
      expect(Object.keys(song.partSounds || {}).every((k) => PARTS.includes(k) || k === 'drums'), style.id).toBe(true);
      // Its own sounds, and no more than one a part.
      expect(partIds(song).length <= 3, style.id).toBe(true);
    });
  });
});

describe('no export or project file holds a library sound the song does not use', () => {
  function songWithChip() {
    const song = start.buildStarter('metal');
    sm.useSound(song, 'tune', lib.sounds[lib.families.find((f) => f.id === 'lead').sounds[2]]);
    sm.useSound(song, 'bass', lib.sounds[lib.families.find((f) => f.id === 'bass').sounds[12]]);
    song.patterns = song.patterns.slice(0, 1);
    song.positions = [0];
    return song;
  }
  const FILES = ['tap', 'asm', 'pt3', 'xay', 'psg', 'ym', 'vgm'];
  const bytesOf = (made) => made.files.map((f) => f.name + ':' + Buffer.from(f.data instanceof Uint8Array ? f.data : String(f.data)).toString('base64'));
  it('the project file names only the sounds the parts use', () => {
    const song = songWithChip();
    const made = core.writeProject(song);
    expect(made.ok).toBe(true);
    expect(idsIn(made.text)).toEqual(partIds(song));
    expect(partIds(song).length).toBe(3);
  });
  it('every file is the same, byte for byte, with the library emptied', () => {
    const song = songWithChip();
    const choice = Object.assign(exp.defaultChoice(), { target: 'ZX128', files: FILES, own: true });
    const withLib = exp.makeFiles(JSON.parse(JSON.stringify(song)), choice, { untitled: 'Untitled song' });
    expect(withLib.errors).toEqual([]);
    expect(withLib.files.length > 0).toBe(true);
    const saved = presets.library;
    presets.library = { families: [], sounds: {} };
    let without;
    try { without = exp.makeFiles(JSON.parse(JSON.stringify(song)), choice, { untitled: 'Untitled song' }); } finally { presets.library = saved; }
    expect(bytesOf(without)).toEqual(bytesOf(withLib));
  });
});
