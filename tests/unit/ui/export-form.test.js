// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-011, EXP-012, EXP-044, FMT-003, FMT-006, NFR-007. Every
// Spectrum export plays the one complete player (help text CB): the Save as
// dialog and Settings > Files offer no form or player choice, and a form
// named in an old choice is ignored.
// The Files setting holds the files ticked for each machine, used by every
// export, Ctrl+E and the Share stage until changed; a song form kept by an
// older version is ignored.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { pt3 } = require('../../helpers/golden-songs.js');

const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const core = App.core;
const t = App.ui.t;
const app = App.identity.name;

// A song with a note below C-1, which a removed player could not hold (help text S.4).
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
