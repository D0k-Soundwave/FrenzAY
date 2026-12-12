// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012. The PT3 fit out of the dialog's drawing (D0k, 9 December
// 2026): the export dialog is drawn without fitting PT3; the fit then runs
// in slices after the drawing (each a short stretch of work, the page
// painted between them), and while it runs past 2 s the ready check says
// so (help text P, pt3.export.working). The ready check, Save and "Hear
// the PT3 version" still share the one fit.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const { createSong } = App.core;
const { formats } = App;

// A short song of cells that still goes to the fitter (a noise order that changes
// frames: PT3 sets the noise in the order A, B, C), in the app's tuning. A song with parts is not offered PT3
// (EXP-012, D0k, 10 December 2026).
function tune(title) {
  const s = createSong({ title: title || 'Harbour lights', rows: 8, speed: 3 });
  const f = (o) => ({ tone: true, noise: true, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0, ...o });
  s.samples = [{ name: '', loop: 0, frames: [f({ noiseOffset: 2 })] }, { name: '', loop: 0, frames: [f({ noiseOffset: 9 })] }];
  s.noiseOrder = 'CBA';
  [84, 86, 88, 89].forEach((note, i) => {
    s.patterns[0].channels[0][2 * i] = { note, sample: 0 };
    s.patterns[0].channels[1][2 * i] = { note: note - 5, sample: 1 };
  });
  return s;
}
const CHOICE = () => model.cleanChoice({ target: 'ZX128', files: ['pt3'] });

// Counts the PT3 fits started (the whole fit and the one in slices).
function counting(fn) {
  const whole = formats.exportPT3;
  const steps = formats.exportPT3Steps;
  let n = 0;
  formats.exportPT3 = function () { n++; return whole.apply(this, arguments); };
  formats.exportPT3Steps = function () { n++; return steps.apply(this, arguments); };
  try { return fn(() => n); } finally { formats.exportPT3 = whole; formats.exportPT3Steps = steps; }
}

describe('the fit in slices', () => {
  it('formats.exportPT3Steps gives the same file as exportPT3, a step at a time', () => {
    const song = App.core.loopCut(model.songFor(tune(), 'ZX128'));
    const whole = formats.exportPT3(song);
    const gen = formats.exportPT3Steps(song);
    let steps = 0;
    let r = gen.next();
    while (!r.done) { steps++; r = gen.next(); }
    expect(steps >= 8).toBe(true);           // at least one step for each of the eight note placements (40 measured, 11 December 2026)
    expect(r.value.ok).toBe(true);
    expect(Array.from(r.value.bytes)).toEqual(Array.from(whole.bytes));
  });
});

describe('the dialog is drawn without fitting PT3', () => {
  it('while drawing, no fit runs: the tile is not off, the ready check has no PT3 lines, and the fit is waiting', () => {
    const song = tune('Drawn first');
    counting((count) => {
      const report = {};
      const drawn = model.whileDrawing(() => ({
        off: model.offFor('pt3', song, 'ZX128'),
        lines: model.readyCheck(song, CHOICE(), 'pro', { report })
      }));
      expect(count()).toBe(0);
      expect(drawn.off).toBe(null);
      expect(drawn.lines.some((l) => l.hear || /PT3/.test(l.text))).toBe(false);
      expect(report.pt3Working).toBe(true);
      expect(model.pt3Pending(song, 'ZX128')).toBe(true);
    });
  });

  it('the fit, run in slices after the drawing, is the one the ready check and Save then use', async () => {
    const song = tune('Sliced');
    await model.pt3Prepare(song, 'ZX128');
    expect(model.pt3Pending(song, 'ZX128')).toBe(false);
    counting((count) => {
      const report = {};
      const lines = model.whileDrawing(() => model.readyCheck(song, CHOICE(), 'pro', { report }));
      expect(lines[lines.length - 1].hear).toBe('pt3');
      expect(report.pt3Working).toBe(false);
      const made = model.makeFiles(song, CHOICE());
      expect(made.files.map((f) => f.id)).toEqual(['pt3']);
      expect(count()).toBe(0);
    });
  });

  it('Save while the fit is still in slices finishes that same fit, not a second one', () => {
    const song = tune('Saved early');
    counting((count) => {
      const waiting = model.pt3Prepare(song, 'ZX128');
      expect(count()).toBe(1);
      const made = model.makeFiles(song, CHOICE());
      expect(made.files.map((f) => f.id)).toEqual(['pt3']);
      expect(count()).toBe(1);
      return waiting;
    });
  });

  it('outside the drawing the model fits at once, as before', () => {
    const song = tune('At once');
    expect(model.pt3Pending(song, 'ZX128')).toBe(true);
    const lines = model.readyCheck(song, CHOICE(), 'pro');
    expect(lines[lines.length - 1].hear).toBe('pt3');
    expect(model.pt3Pending(song, 'ZX128')).toBe(false);
  });

  it('the words while it runs past 2 s (help text P)', () => {
    expect(App.ui.t('pt3.export.working', null, 'pro')).toBe('Working out the PT3 file...');
    expect(App.ui.t('pt3.export.working', null, 'simple')).toBe('Getting your PT3 file ready...');
    expect(model.PT3_WORKING_MS).toBe(2000);
  });
});
