// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012. "Hear the PT3 version" (D0k, 8 December 2026; help text P,
// pt3.export.hear): where a PT3 is written, the ready check offers to play
// the file as written, read back by our PT3 reader, on the export's
// machine, before saving. The ready check and Save share one fit (it can
// take seconds: ADR-0034).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const { createSong, sequenceSong, CLOCKS } = App.core;
const { formats } = App;

// A short song of cells that still goes to the fitter (a noise order that changes
// frames: PT3 sets the noise in the order A, B, C), in the app's tuning. A song with parts is not offered PT3
// (EXP-012, D0k, 10 December 2026).
function tune() {
  const s = createSong({ title: 'Neon Harbour', rows: 8, speed: 3 });
  const f = (o) => ({ tone: true, noise: true, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0, ...o });
  s.samples = [{ name: '', loop: 0, frames: [f({ noiseOffset: 2 })] }, { name: '', loop: 0, frames: [f({ noiseOffset: 9 })] }];
  s.noiseOrder = 'CBA';
  [84, 86, 88, 89].forEach((note, i) => {
    s.patterns[0].channels[0][2 * i] = { note, sample: 0 };
    s.patterns[0].channels[1][2 * i] = { note: note - 5, sample: 1 };
  });
  return s;
}
const HEAR = { text: 'Hear the PT3 version', amber: false, hear: 'pt3', help: 'export.ready' };

describe('the ready check offers "Hear the PT3 version" where a PT3 is written', () => {
  it('the words, in both views, the last line of the check', () => {
    for (const view of ['pro', 'simple']) {
      const lines = model.readyCheck(tune(), model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), view);
      expect(lines[lines.length - 1]).toEqual(HEAR);
    }
    expect(App.ui.t('pt3.export.hear', null, 'simple')).toBe('Hear the PT3 version');
  });

  it('not where .pt3 is not ticked, nor where PT3 cannot play the song', () => {
    const none = model.readyCheck(tune(), model.cleanChoice({ target: 'ZX128', files: ['psg'] }), 'pro');
    expect(none.some((l) => l.hear)).toBe(false);
    const s = tune();
    s.target.rate = 100;
    const refused = model.readyCheck(s, model.cleanChoice({ target: 'ZX128', files: ['pt3', 'psg'] }), 'pro');
    expect(refused.some((l) => l.hear)).toBe(false);
    expect(model.pt3Version(s, 'ZX128')).toBe(null);
  });
});

describe('pt3Version: the file as written, as a song to play', () => {
  for (const target of ['ZX128', 'PENTAGON']) {
    it(`on the ${target}: the frames of the saved file read back, at the machine's clock`, () => {
      const s = tune();
      const made = model.makeFiles(s, model.cleanChoice({ target, files: ['pt3'] }), { untitled: 'Untitled song' });
      const bytes = made.files[0].bytes;
      const heard = model.pt3Version(s, target);
      expect(heard.target.clock).toBe(CLOCKS[target]);
      expect(heard.target.machine).toBe(target);
      // The frames played are the saved file's, as our reader plays them.
      const file = sequenceSong(formats.importPT3(bytes).song).frames;
      const got = sequenceSong(heard).frames;
      expect(got.length).toBe(file.length);
      expect(got.every((r, i) => r.every((v, k) => v === file[i][k]))).toBe(true);
      // And they are the song's, every frame (PT3's own tuning allowed, as reported).
      const app = sequenceSong(model.songFor(s, target)).frames;
      const r = formats.exportPT3(model.songFor(s, target));
      const allowed = r.tuning ? r.tuning.largestCents : 0;
      expect(formats.comparePT3Frames(app.slice(0, got.length), got, allowed).exact).toBe(got.length);
    });
  }

  it('the ready check, Save and Hear share one fit of the song', () => {
    const keep = formats.exportPT3;
    let calls = 0;
    formats.exportPT3 = function () { calls++; return keep.apply(this, arguments); };
    try {
      const s = tune();
      s.title = 'Shared fit';
      const choice = model.cleanChoice({ target: 'ZX128', files: ['pt3'] });
      model.readyCheck(s, choice, 'pro');
      model.makeFiles(s, choice, { untitled: 'Untitled song' });
      model.pt3Version(s, 'ZX128');
      expect(calls).toBe(1);
    } finally { formats.exportPT3 = keep; }
  });
});
