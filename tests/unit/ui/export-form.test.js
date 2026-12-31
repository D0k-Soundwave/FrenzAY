// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-011, EXP-012, FMT-003, FMT-006, NFR-007. The user's
// choice of form always wins (docs/design/import-export.md 3.1, help text
// AG, D0k 26 November 2026): Form · Smallest / Compact (XAY) / Stream on
// the .tap and .asm details rows in Pro view; a form chosen is used even
// when it is larger, and the ready check says how much larger; a form that
// cannot play the song exactly is never swapped silently: the ready check
// says why and offers the nearest form that can, picked with one click.
// The Files setting (Settings > Files): the Spectrum song form and the
// files ticked for each machine, used by every export, Ctrl+E and the
// Share stage until changed; the choice in the dialog wins for that export.
// Smallest stays the default.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { pt3 } = require('../../helpers/golden-songs.js');

const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const F = App.formats;
const core = App.core;
const t = App.ui.t;
const app = App.identity.name;

// A song the compact form cannot hold: a note below C-1 (help text S.4, note-range).
function lowNote() {
  const s = core.createSong({ title: 'Low', rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 21, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 60, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const choice = (files, extra) => model.cleanChoice(Object.assign({ target: 'ZX128', files, own: true }, extra || {}));
const texts = (lines) => lines.map((l) => l.text);
const ids = (notes) => notes.map((n) => n.id);
const other = (form) => (form === 'compact' ? 'stream' : 'compact');
// The default export plays the one complete player (EXP-044), so the smaller
// of the two forms a user may ask for is read from the sizes the writer gives.
const smaller = (sizes) => (sizes.compact <= sizes.stream ? 'compact' : 'stream');
const withSetting = (setting, fn) => {
  model.useFilesSetting(setting);
  try { return fn(); } finally { model.useFilesSetting(null); }
};

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the words (help text AG)', () => {
  it('the Form row, the two ready-check lines and the setting, as the help text has them', () => {
    expect(t('export.form')).toBe('Form · Smallest / Compact (XAY) / Stream');
    expect(t('export.form-chosen', { form: 'Stream', n: 120 })).toBe('Saved in the Stream form, as you chose: 120 bytes larger than the smallest.');
    expect(t('export.form-cannot', { form: 'Compact (XAY)', reason: 'a note is outside C-1 to B-8', nearest: 'Stream' }))
      .toBe('The Compact (XAY) form can\'t play this song exactly: a note is outside C-1 to B-8. Use Stream instead?');
    expect(t('export.form-help')).toBe(`Smallest lets ${app} pick whichever form makes the file smallest. Choose a form to always use that one.`);
  });
});

describe('the form asked for, in the writers', () => {
  const song = pt3('moonlight.pt3');
  it('the .tap: the form asked for is used even when larger, and says by how much; the smallest form asked for says "as asked"', () => {
    const sizes = F.exportTap(song, { target: 'ZX128', form: 'compact' }).spectrum.sizes;
    const smallest = smaller(sizes);
    const larger = F.exportTap(song, { target: 'ZX128', form: other(smallest) });
    expect(larger.ok).toBe(true);
    expect(larger.form).toBe(other(smallest));
    const note = larger.notes.find((n) => n.id === 'form-chosen');
    expect(note.values).toEqual({ form: other(smallest), n: sizes[other(smallest)] - sizes[smallest] });
    const same = F.exportTap(song, { target: 'ZX128', form: smallest });
    expect(same.form).toBe(smallest);
    expect(ids(same.notes)).not.toContain('form-chosen');
    expect(ids(same.notes)).toContain('form-asked');
  });

  it('the .asm: the same, by player and song together', () => {
    const plain = F.exportGame(song, { target: 'ZX128', address: 30000, form: 'compact', t: (id) => id });
    const smallest = smaller(plain.game.sizes);
    const larger = F.exportGame(song, { target: 'ZX128', address: 30000, form: other(smallest), t: (id) => id });
    expect(larger.ok).toBe(true);
    expect(larger.game.form).toBe(other(smallest));
    const note = larger.notes.find((n) => n.id === 'form-chosen');
    expect(note.values.form).toBe(other(smallest));
    expect(note.values.n).toBe(larger.game.sizes[other(smallest)] - larger.game.sizes[smallest]);
    expect(note.values.n).toBeGreaterThan(0);
  });

  it('a form that cannot play the song exactly is refused with the reason and the nearest form, never swapped silently', () => {
    const tap = F.exportTap(lowNote(), { target: 'ZX128', form: 'compact' });
    expect(tap.ok).toBe(false);
    expect(tap.id).toBe('export.form-cannot');
    expect(tap.values).toEqual({ form: 'compact', nearest: 'stream', reason: 'note-range', detail: {} });
    const asm = F.exportGame(lowNote(), { target: 'ZX128', address: 30000, form: 'compact', t: (id) => id });
    expect(asm.ok).toBe(false);
    expect(asm.id).toBe('export.form-cannot');
    expect(asm.values.nearest).toBe('stream');
    expect(asm.values.reason).toBe('note-range');
  });
});

describe('the choice in the dialog', () => {
  it('the choice keeps a form asked for, and nothing else; Smallest is the default', () => {
    expect(model.cleanChoice({ target: 'ZX128', files: ['tap'], form: 'stream' }).form).toBe('stream');
    expect(model.cleanChoice({ target: 'ZX128', files: ['tap'], form: 'compact' }).form).toBe('compact');
    expect(model.cleanChoice({ target: 'ZX128', files: ['tap'], form: 'smallest' }).form).toBe('smallest');
    expect(model.cleanChoice({ target: 'ZX128', files: ['tap'], form: 'quickest' }).form).toBe(undefined);
    expect(model.formOf(model.defaultChoice())).toBe('smallest');
    expect(model.formOf(model.setForm(model.defaultChoice(), 'stream'))).toBe('stream');
    expect(model.FORMS).toEqual(['smallest', 'compact', 'stream']);
  });

  it('the .tap and .asm are made in the form chosen, and the ready check says how much larger', () => {
    const song = pt3('moonlight.pt3');
    const smallest = smaller(F.exportTap(song, { target: 'ZX128', form: 'compact' }).spectrum.sizes);
    const made = model.makeFiles(song, choice(['tap', 'asm'], { form: other(smallest) }), { untitled: 'x' });
    expect(made.errors).toEqual([]);
    expect(made.game.form).toBe(other(smallest));
    const lines = texts(model.readyCheck(song, choice(['tap'], { form: other(smallest) }), 'pro', { untitled: 'x' }));
    const word = model.formWord(other(smallest));
    expect(lines.some((l) => l.indexOf(`Saved in the ${word} form, as you chose: `) === 0)).toBe(true);
  });

  it('a form that cannot play the song: the ready check says why and offers the nearest, one click away', () => {
    const lines = model.readyCheck(lowNote(), choice(['tap'], { form: 'compact' }), 'pro', { untitled: 'x' });
    const line = lines.find((l) => l.offer);
    expect(line.text).toBe(t('export.form-cannot', { form: 'Compact (XAY)', reason: t('export.reason.note-range'), nearest: 'Stream' }));
    expect(line.amber).toBe(true);
    expect(line.offer).toEqual({ form: 'stream' });
    // The one click: the choice takes the nearest form, and the line goes.
    const fixed = model.setForm(choice(['tap'], { form: 'compact' }), line.offer.form);
    expect(model.readyCheck(lowNote(), fixed, 'pro', { untitled: 'x' }).some((l) => l.offer)).toBe(false);
  });
});

describe('Settings > Files: the form and the files for all work', () => {
  it('the setting as it starts: Smallest, and the files each machine ticks now', () => {
    const s = model.cleanFilesSetting(null);
    expect(s.songForm).toBe('smallest');
    expect(s.files).toEqual({ ZX128: ['project'], PENTAGON: ['project'], PC: ['project'] });
    // Anything unknown or unusable is put right.
    const odd = model.cleanFilesSetting({ songForm: 'fast', files: { ZX128: ['tap', 'nex', 'asm'], PC: ['tap', 'ym'], MSX: ['tap'] } });
    expect(odd.songForm).toBe('smallest');
    expect(odd.files).toEqual({ ZX128: ['tap', 'asm'], PENTAGON: ['project'], PC: ['ym'] });
  });

  it('the files ticked when the dialog opens are the setting\'s for the machine', () => {
    withSetting({ songForm: 'smallest', files: { ZX128: ['tap', 'asm'], PENTAGON: ['pt3'], PC: ['vgm'] } }, () => {
      expect(model.defaultChoice('ZX128').files).toEqual(['tap', 'asm']);
      expect(model.defaultChoice('PENTAGON').files).toEqual(['pt3']);
      expect(model.forTarget(model.defaultChoice('ZX128'), 'PC').files).toEqual(['vgm']);
    });
  });

  it('the song form set is used by every export, and the dialog\'s choice wins for its export', () => {
    const song = pt3('moonlight.pt3');
    const smallest = F.exportTap(song, { target: 'ZX128' }).form;
    withSetting({ songForm: other(smallest) }, () => {
      expect(model.formOf(model.defaultChoice())).toBe(other(smallest));
      const made = model.makeFiles(song, choice(['asm']), { untitled: 'x' });
      expect(made.game.form).toBe(other(smallest));
      const asked = model.makeFiles(song, choice(['asm'], { form: 'smallest' }), { untitled: 'x' });
      expect(asked.game.form).toBe(smallest);
    });
  });

  it('Simple view (the Share stage, and the dialog without the Form row) uses the setting', () => {
    const song = pt3('moonlight.pt3');
    const smallest = F.exportTap(song, { target: 'ZX128' }).form;
    withSetting({ songForm: other(smallest) }, () => {
      const c = model.forView(model.cleanChoice({ target: 'ZX128', files: ['tap'], own: true }), 'simple');
      const made = model.makeFiles(song, c, { untitled: 'x' });
      expect(made.errors).toEqual([]);
      const lines = texts(model.readyCheck(song, c, 'simple', { untitled: 'x' }));
      expect(lines.join(' ')).not.toContain('Compact (XAY)');
    });
  });
});
