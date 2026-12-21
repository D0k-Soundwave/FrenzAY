// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012, PLT-008. Spec: docs/design/import-export.md 12.2 (one Save),
// help text BJ, boards SaveAsDesktop and SaveCannot (mockups README, "One
// Open, one Save"). Save as is the Export dialog with the Project file tile
// first; on first use only the Project file is ticked; a ticked type that
// cannot hold the song blocks Save until one of the two offers is taken.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const { createSong } = App.core;
const t = App.ui.t;

function tune(title) {
  const s = createSong({ title: title === undefined ? 'Neon Harbour' : title, rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 67, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// A song PT3 cannot hold: another player rate (the fit's reason).
function notPT3() {
  const s = tune();
  s.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 60 }] };
  s.target.rate = 100;
  return s;
}

describe('the Project file tile', () => {
  it('comes first, in a group of its own, with the project ending from the identity file, on every target', () => {
    const first = model.FILES[0];
    expect(first.id).toBe('project');
    expect(first.group).toBe('project');
    expect(first.ext).toBe(App.identity.fileExtension);
    for (const target of ['ZX128', 'PENTAGON', 'PC']) expect(model.usable('project', target), target).toBe(true);
    expect(model.shown('project', 'simple')).toBe(true);
  });
  it('on first use only the Project file is ticked, on every target (D0k, 5 December 2026)', () => {
    for (const target of ['ZX128', 'PENTAGON', 'PC']) expect(model.defaultChoice(target).files, target).toEqual(['project']);
    expect(model.fileCount(model.defaultChoice())).toBe(1);
  });
  it('writes the project file byte for byte as the project writer does, named after the song', () => {
    const s = tune();
    const made = model.makeFiles(s, model.cleanChoice({ target: 'ZX128', files: ['project', 'psg'] }), { untitled: 'Untitled song' });
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour' + App.identity.fileExtension, 'Neon Harbour.psg']);
    expect(Array.from(made.files[0].bytes)).toEqual(Array.from(App.core.writeProject(s).bytes));
    expect(made.errors).toEqual([]);
  });
  it('the ready check says nothing more for the project file than for the others', () => {
    const lines = model.readyCheck(tune(), model.defaultChoice(), 'pro', { untitled: 'x' });
    expect(lines.length).toBe(1);
  });
});

describe('a ticked type that cannot hold the song (save.cannot)', () => {
  it('stays ticked, and the choice says which type and why, with the two offers', () => {
    const s = notPT3();
    const c = model.cleanChoice({ target: 'ZX128', files: ['pt3'] });
    const pro = model.cannotHold(c, s, 'pro');
    expect(pro.length).toBe(1);
    expect(pro[0].id).toBe('pt3');
    // The first reason PT3 gives, running on after the colon.
    const first = model.offWords('pt3', s, 'ZX128', 'pro').filter((l) => l.reason)[0].text;
    expect(pro[0].text).toBe(t('save.cannot', { type: 'PT3', reason: first.charAt(0).toLowerCase() + first.slice(1) }));
    // The fit's own reason (EXP-012, 17 December 2026; was "it is written with Simple's parts").
    expect(pro[0].text.indexOf("PT3 can't hold this song any more: the faster player rate")).toBe(0);
    expect(pro[0].offers.map((o) => o.text)).toEqual(['Save a project file as well', 'Save as .xay instead']);
    // Simple view has no .xay: the nearest there is the .tap.
    const simple = model.cannotHold(c, s, 'simple');
    expect(simple[0].offers[1].text).toBe('Save as .tap instead');
    expect(model.cannotHold(c, tune(), 'pro')).toEqual([]);
    expect(model.cannotHold(model.cleanChoice({ target: 'ZX128', files: ['psg'] }), s, 'pro')).toEqual([]);
  });
  it('taking an offer unticks the type and ticks the project file or the nearest type', () => {
    const s = notPT3();
    const c = model.cleanChoice({ target: 'ZX128', files: ['pt3', 'wav'] });
    const [first] = model.cannotHold(c, s, 'pro');
    expect(model.takeOffer(c, first.offers[0]).files).toEqual(['project', 'wav']);
    expect(model.takeOffer(c, first.offers[1]).files).toEqual(['xay', 'wav']);
    expect(model.cannotHold(model.takeOffer(c, first.offers[1]), s, 'pro')).toEqual([]);
  });
  it('the words are help text BJ', () => {
    expect(t('save.cannot', { type: 'PT3', reason: 'why' })).toBe("PT3 can't hold this song any more: why");
    expect(t('save.cannot.offer.project')).toBe('Save a project file as well');
    expect(t('save.cannot.offer.type', { type: '.xay' })).toBe('Save as .xay instead');
    expect(t('save.tile.project')).toBe('Project file');
    expect(t('save.tile.project.sub')).toBe('Keeps everything. Open it again to carry on.');
    expect(t('save.button.one')).toBe('Save');
    expect(t('save.button.many', { n: 2 })).toBe('Save 2 files');
    expect(t('save.title', { song: 'Neon Harbour' })).toBe('Save as “Neon Harbour”');
  });
});
