// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-011, EXP-012, EXP-044, FMT-003, FMT-006, NFR-007. Every
// Spectrum export plays the one complete player (help text CB): the Save as
// dialog and Settings > Files offer no form or player choice. The writers
// keep a form option for the compact and stream reference code, which only
// tests reach; a form that cannot play a song is refused with the reason.
// The Files setting holds the files ticked for each machine, used by every
// export, Ctrl+E and the Share stage until changed; a song form kept by an
// older version is ignored.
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

describe('the words (help text CB)', () => {
  it('the one-player lines, and none of the form choice', () => {
    expect(t('export.form.one', { n: 1924 })).toBe(`Uses ${app}'s one player: 1,924 bytes, the same in every export for this machine.`);
    expect(t('export.form.one-set', { count: 3, n: 1924 })).toBe(`One copy of ${app}'s player for all 3 songs: 1,924 bytes.`);
    ['export.form', 'export.form-help', 'export.form-chosen', 'export.form-cannot', 'export.form.memory', 'export.asm.player', 'settings.song-form', 'settings.form-help']
      .forEach((id) => expect(t(id)).toBe('[' + id + ']'));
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
  it('the choice holds no form, and an old one is ignored', () => {
    const c = model.cleanChoice({ target: 'ZX128', files: ['tap'], form: 'stream', asm: { player: 'quickest', fade: true } });
    expect(c.form).toBe(undefined);
    expect(c.asm.player).toBe(undefined);
    expect(c.asm.fade).toBe(undefined);
    ['FORMS', 'formOf', 'formWord', 'setForm'].forEach((k) => expect(model[k]).toBe(undefined));
  });

  it('the .tap and .asm are made on the one player, whatever an old choice named', () => {
    const song = pt3('moonlight.pt3');
    const made = model.makeFiles(song, choice(['tap', 'asm'], { form: 'stream' }), { untitled: 'x' });
    expect(made.errors).toEqual([]);
    expect(made.game.form).toBe('mixed');
    const lines = texts(model.readyCheck(song, choice(['tap'], { form: 'stream' }), 'pro', { untitled: 'x' }));
    expect(lines.some((l) => l.indexOf(`Uses ${app}'s one player: `) === 0)).toBe(true);
    expect(lines.join(' ')).not.toContain('Stream');
  });

  it('a song the one player cannot hold is refused in one line with no offer', () => {
    const lines = model.readyCheck(lowNote(), choice(['tap']), 'pro', { untitled: 'x' });
    expect(lines.some((l) => l.offer)).toBe(false);
  });
});

describe('Settings > Files: the files for all work', () => {
  it('the setting as it starts: the files each machine ticks now, no song form', () => {
    const s = model.cleanFilesSetting(null);
    expect(s.songForm).toBe(undefined);
    expect(s.files).toEqual({ ZX128: ['project'], PENTAGON: ['project'], PC: ['project'] });
    // Anything unknown or unusable is put right, an old song form dropped.
    const odd = model.cleanFilesSetting({ songForm: 'stream', files: { ZX128: ['tap', 'nex', 'asm'], PC: ['tap', 'ym'], MSX: ['tap'] } });
    expect(odd.songForm).toBe(undefined);
    expect(odd.files).toEqual({ ZX128: ['tap', 'asm'], PENTAGON: ['project'], PC: ['ym'] });
  });

  it('the files ticked when the dialog opens are the setting\'s for the machine', () => {
    withSetting({ files: { ZX128: ['tap', 'asm'], PENTAGON: ['pt3'], PC: ['vgm'] } }, () => {
      expect(model.defaultChoice('ZX128').files).toEqual(['tap', 'asm']);
      expect(model.defaultChoice('PENTAGON').files).toEqual(['pt3']);
      expect(model.forTarget(model.defaultChoice('ZX128'), 'PC').files).toEqual(['vgm']);
    });
  });

  it('an old song form in the setting changes no export', () => {
    const song = pt3('moonlight.pt3');
    const plain = model.makeFiles(song, choice(['asm']), { untitled: 'x' });
    withSetting({ songForm: 'stream' }, () => {
      const made = model.makeFiles(song, choice(['asm']), { untitled: 'x' });
      expect(made.game.form).toBe(plain.game.form);
      expect(made.files.map((f) => f.bytes.length)).toEqual(plain.files.map((f) => f.bytes.length));
    });
  });
});
