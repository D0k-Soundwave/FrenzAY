// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-010, EXP-004. The .musicxml tile of the Export dialog
// (docs/design/import-export.md 9): offered for every target, off by
// default, written uncompressed, its sentences worded, and its writer
// loaded the first time the tile is ticked. The writer itself is the
// engine's; here a stand-in with its documented shape stands for it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const { createSong } = App.core;
const { formats } = App;

const song = () => {
  const s = createSong({ title: 'Neon Harbour', rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
};

describe('the .musicxml tile', () => {
  it('is in the listening group beside WAV, ready, and offered on every target', () => {
    const f = model.FILES.find((x) => x.id === 'musicxml');
    expect(f.ext).toBe('.musicxml');
    expect(f.group).toBe('listen');
    expect(f.ready).toBe(true);
    for (const t of model.TARGETS) expect(model.usable('musicxml', t.id), t.id).toBe(true);
    const ids = model.FILES.map((x) => x.id);
    expect(ids.indexOf('musicxml')).toBeGreaterThan(ids.indexOf('wav'));
  });
  it('is shown in both views, and left unticked by default for every target', () => {
    expect(model.shown('musicxml', 'simple')).toBe(true);
    expect(model.shown('musicxml', 'pro')).toBe(true);
    for (const t of model.TARGETS) expect(model.defaultChoice(t.id).files.includes('musicxml'), t.id).toBe(false);
  });
  it('has the tile name from the string table', () => {
    expect(App.ui.t('export.fmt.musicxml')).toBe('Sheet music');
  });
  // NFR-007. Lane checks of 3 December 2026: before the writer had loaded,
  // the ready check showed "f.exportMusicXML is not a function".
  it('before its writer has loaded, the ready check leaves the score out and says which group to load, with no code words', () => {
    const keep = formats.exportMusicXML;
    delete formats.exportMusicXML;
    try {
      const seen = {};
      const lines = model.readyCheck(song(), { target: 'ZX128', files: ['musicxml'], wav: { bits: 16, loop: 'once' } }, 'pro', { report: seen });
      expect(seen.loading).toBe('musicxml');
      expect(lines.some((l) => l.amber)).toBe(false);
      expect(lines.map((l) => l.text).join(' ')).not.toContain('function');
    } finally { formats.exportMusicXML = keep; }
    // Once loaded: checked as any other file.
    formats.exportMusicXML = () => ({ ok: true, bytes: new Uint8Array(1), notes: [] });
    try {
      const after = {};
      model.readyCheck(song(), { target: 'ZX128', files: ['musicxml'], wav: { bits: 16, loop: 'once' } }, 'pro', { report: after });
      expect(after.loading).toBe(null);
    } finally { formats.exportMusicXML = keep; }
  });
  it('writes an uncompressed .musicxml named from the song, the writer given the song', () => {
    const keep = formats.exportMusicXML;
    let asked = null;
    formats.exportMusicXML = (s, o) => { asked = { title: s.title, packed: o && o.packed }; return { bytes: new TextEncoder().encode('<score-partwise/>'), notes: [] }; };
    const made = model.makeFiles(song(), model.cleanChoice({ target: 'PC', files: ['musicxml'] }), { untitled: 'Untitled song' });
    formats.exportMusicXML = keep;
    expect(made.errors).toEqual([]);
    expect(made.files.map((x) => x.name)).toEqual(['Neon Harbour.musicxml']);
    expect(asked.packed === true).toBe(false);
    expect(asked.title).toBe('Neon Harbour');
  });
  it('says what the writer says, one block or many, in words (a stand-in until the design words it)', () => {
    if (!App.ui.hasString('musicxml.export.cells-as-rests') && !App.ui.hasString('musicxml.export.cells-as-rests')) {
      App.ui.addStrings('en', { 'musicxml.export.cells-as-rests': { pro: '{n} blocks as rests', simple: '{n} blocks left empty' }, 'musicxml.export.cells-as-rests.one': { pro: '1 block as a rest', simple: '1 block left empty' } });
    }
    expect(model.sentence('musicxml', { id: 'cells-as-rests', values: { n: 3 } }, 'pro').text).toContain('3');
    expect(model.sentence('musicxml', { id: 'cells-as-rests', values: { n: 1 } }, 'pro').text).toContain('1 block');
  });
  it('the score\'s writer loads the first time the tile is ticked, and not for other files', async () => {
    const asked = [];
    const keepLoad = App.load;
    App.load = (g) => { asked.push(g); return Promise.resolve(); };
    const keep = formats.exportMusicXML;
    formats.exportMusicXML = () => ({ bytes: new TextEncoder().encode('<score-partwise/>'), notes: [] });
    const adapter = { appInfo: () => ({ folders: false }), saveFile: () => Promise.resolve({ ok: true }), chooseFolder: () => Promise.resolve(null) };
    const o = { untitled: 'Untitled song', view: 'pro', adapter, tell: () => {}, pause: () => Promise.resolve() };
    try {
      await model.run(song(), model.cleanChoice({ target: 'PC', files: ['musicxml'] }), o).catch(() => {});
      expect(asked).toContain('musicxml');
      asked.length = 0;
      await model.run(song(), model.cleanChoice({ target: 'PC', files: ['pt3'] }), o).catch(() => {});
      expect(asked).toEqual([]);
    } finally { App.load = keepLoad; formats.exportMusicXML = keep; }
  });
});
