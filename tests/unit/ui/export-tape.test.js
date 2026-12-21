// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-028, FMT-003. The .tzx tile (docs/design/import-export.md
// section 13): beside the .tap tile wherever it shows, off by default; the
// same tape as the .tap (same player, song and choices), with the .tap
// tile's details, ready check and reasons, said once; the file's own size
// in the ready check. The .csw tile is dropped (D0k, 7 December 2026).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const { createSong } = App.core;
const F = App.formats;
const t = App.ui.t;

function tune(title) {
  const s = createSong({ title: title === undefined ? 'Neon Harbour' : title, rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 67, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const choice = (target, files, extra) => model.cleanChoice(Object.assign({ target, files }, extra || {}));
const bytesOf = (made, id) => made.files.find((f) => f.id === id).bytes;
const kb = (n) => (n / 1024).toFixed(1);

describe('the .tzx tile', () => {
  it('sits beside the .tap tile in the Spectrum group, in both views, for the 128K and the Pentagon, never for PC; there is no .csw tile', () => {
    const spectrum = model.FILES.filter((f) => f.group === 'spectrum').map((f) => [f.id, f.ext, f.ready]);
    expect(spectrum).toEqual([['tap', '.tap', true], ['tzx', '.tzx', true], ['asm', '.asm', true]]);
    for (const view of ['pro', 'simple']) expect(model.shown('tzx', view), view).toBe(true);
    for (const target of ['ZX128', 'PENTAGON']) expect(model.usable('tzx', target), target).toBe(true);
    expect(model.usable('tzx', 'PC')).toBe(false);
    expect(model.FILES.some((f) => f.id === 'csw' || f.ext === '.csw')).toBe(false);
  });

  it('is off by default and remembered like the others; a remembered .csw is left out', () => {
    for (const target of ['ZX128', 'PENTAGON']) expect(model.defaultChoice(target).files.indexOf('tzx')).toBe(-1);
    const ticked = model.toggleFile(model.defaultChoice('ZX128'), 'tzx', true);
    expect(ticked.files).toEqual(['project', 'tzx']);
    // A remembered choice comes back as it was; on PC it is left out.
    expect(model.cleanChoice(JSON.parse(JSON.stringify(ticked))).files).toEqual(['project', 'tzx']);
    expect(model.forTarget(ticked, 'PC').files).toEqual(['project']);
    expect(model.forTarget(ticked, 'PENTAGON').files).toEqual(['project', 'tzx']);
    // A choice remembered while the .csw tile was there.
    expect(model.cleanChoice({ target: 'ZX128', files: ['project', 'tzx', 'csw'] }).files).toEqual(['project', 'tzx']);
  });

  it('writes the same tape as the .tap: the .tzx of its blocks; named as the song', () => {
    for (const target of ['ZX128', 'PENTAGON']) {
      const s = tune();
      const all = model.makeFiles(s, choice(target, ['tap', 'tzx']), { untitled: 'x' });
      expect(all.errors).toEqual([]);
      expect(all.files.map((f) => f.name)).toEqual(['Neon Harbour.tap', 'Neon Harbour.tzx']);
      const tap = bytesOf(all, 'tap');
      expect(Array.from(bytesOf(all, 'tzx'))).toEqual(Array.from(F.tzxFromTap(tap)));
      // Each alone: the same tape, its name the song's.
      const tapAlone = bytesOf(model.makeFiles(s, choice(target, ['tap']), { untitled: 'x' }), 'tap');
      expect(Array.from(tapAlone)).toEqual(Array.from(tap));
      expect(Array.from(bytesOf(model.makeFiles(s, choice(target, ['tzx']), { untitled: 'x' }), 'tzx'))).toEqual(Array.from(F.tzxFromTap(tap)));
    }
  });

  it('takes the .tap tile\'s details: an address typed for the .tap is the tape\'s in the .tzx, with only it ticked', () => {
    const s = tune();
    const tap = { address: '40000', songAddress: '' };
    const made = model.makeFiles(s, choice('ZX128', ['tap'], { tap }), { untitled: 'x' });
    expect(made.tapAddress).toBe(40000);
    const asTape = model.makeFiles(s, choice('ZX128', ['tzx'], { tap }), { untitled: 'x' });
    expect(asTape.tapAddress).toBe(40000);
    expect(Array.from(bytesOf(asTape, 'tzx'))).toEqual(Array.from(F.tzxFromTap(bytesOf(made, 'tap'))));
  });

  it('takes the .tap tile\'s ready check, said once, then the file\'s own size', () => {
    const s = tune();
    for (const view of ['pro', 'simple']) {
      const tapLines = model.readyCheck(s, choice('ZX128', ['tap']), view).map((l) => l.text);
      const made = model.makeFiles(s, choice('ZX128', ['tap', 'tzx']), { untitled: 'x' });
      const size = (id) => t('export.tape-size', { file: made.files.find((f) => f.id === id).name, kb: kb(bytesOf(made, id).length) }, view);
      // Alone: the .tap's lines, then its own size.
      expect(model.readyCheck(s, choice('ZX128', ['tzx']), view).map((l) => l.text), view).toEqual(tapLines.concat([size('tzx')]));
      // Both: the .tap's lines once, then the size.
      expect(model.readyCheck(s, choice('ZX128', ['tap', 'tzx']), view).map((l) => l.text), view).toEqual(tapLines.concat([size('tzx')]));
    }
  });

  it('takes the .tap tile\'s reasons: an address it refuses refuses the .tzx too, said once, and nothing is made', () => {
    const s = tune();
    const bad = { address: 'zz', songAddress: '' };
    const tapLines = model.readyCheck(s, choice('ZX128', ['tap'], { tap: bad }), 'pro');
    const refusal = tapLines.filter((l) => l.blocking);
    expect(refusal.length).toBe(1);
    for (const files of [['tzx'], ['tap', 'tzx']]) {
      const lines = model.readyCheck(s, choice('ZX128', files, { tap: bad }), 'pro');
      expect(lines.filter((l) => l.blocking).map((l) => l.text), files.join()).toEqual(refusal.map((l) => l.text));
      const made = model.makeFiles(s, choice('ZX128', files, { tap: bad }), { untitled: 'x' });
      expect(made.files, files.join()).toEqual([]);
      expect(made.errors.length, files.join()).toBe(1);
    }
  });

  it('counts one file', () => {
    expect(model.fileCount(choice('ZX128', ['project', 'tap', 'tzx']))).toBe(3);
  });

  it('has its words: stand-in id export.fmt.tzx, with hover help, until help text gives them; no .csw words', () => {
    for (const id of ['export.fmt.tzx', 'export.tape-size']) expect(App.ui.hasString(id), id).toBe(true);
    expect(App.ui.hasString('export.fmt.csw')).toBe(false);
  });
});
