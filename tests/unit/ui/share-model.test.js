// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015, BGN-016, BGN-020, EXP-004, EXP-008, NFR-008. The Share
// stage's workings without a page (docs/design/simple-build-plan.md slice 2,
// board desktop-26, help text N.6 and O.2): the .tap for the machine the
// song is made for with its size, the share of the machine's memory it
// takes, the "Get it onto your Spectrum" steps for that machine, the other
// formats offered, and the one-file choices the two Save buttons export.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/share-model.js');
const share = App.ui.shareModel;
const exportModel = App.ui.exportModel;
const { createSong } = App.core;
const t = App.ui.t;
const proWords = require('../../helpers/pro-words.js');

// A short song with two notes.
function tune(machine) {
  const s = createSong({ title: 'Neon Harbour', rows: 8, speed: 3, target: machine ? { machine } : undefined });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 67, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the Share stage loads on first use', () => {
  it('its files are a group of their own, after the Export dialog’s but the game build’s, and none is a start-up file', () => {
    const group = App.files.onDemand.share;
    for (const f of ['src/ui/strings-share-en.js', 'src/ui/share-model.js', 'src/ui/share.js', 'src/ui/share.css']) {
      expect(group, f).toContain(f);
      expect(App.files.start, f).not.toContain(f);
    }
    // Everything the Export dialog needs comes with it but the game build's
    // files, which More formats loads with the dialog (share-on-demand.test.js).
    // The .xay writer builds the one player's song data (FMT-042): a game file too.
    const game = ['src/players/game-bin.js', 'src/players/game-asm.js', 'src/allocator/effect-room.js', 'src/formats/effect-bank.js', 'src/formats/game.js', 'src/formats/xay-reference.js', 'src/formats/xay.js'];
    for (const f of App.files.onDemand.export) if (game.indexOf(f) === -1) expect(group, f).toContain(f);
    expect(group.indexOf('src/ui/strings-share-en.js')).toBeLessThan(group.indexOf('src/ui/share.js'));
    // Style sheets last: a test loads the scripts before them as scripts.
    const firstSheet = group.findIndex((f) => /\.css$/.test(f));
    expect(group.slice(firstSheet).every((f) => /\.css$/.test(f))).toBe(true);
  });
});

describe('Play on a Spectrum', () => {
  it('is for the machine the song is made for: 128K, or Pentagon', () => {
    expect(share.machineOf(tune())).toBe('ZX128');
    expect(share.machineOf(tune('ZX128'))).toBe('ZX128');
    expect(share.machineOf(tune('PENTAGON'))).toBe('PENTAGON');
  });

  it('the .tap and its size are the ones Export makes for that machine, named after the song', () => {
    for (const machine of ['ZX128', 'PENTAGON']) {
      const song = tune(machine);
      const facts = share.tapFacts(song, 'Untitled song');
      const made = exportModel.makeFiles(song, { target: machine, files: ['tap'] }, { untitled: 'Untitled song' });
      expect(facts.ok).toBe(true);
      expect(facts.name).toBe('Neon Harbour.tap');
      expect(facts.bytes).toBe(made.files[0].bytes.length);
    }
  });

  it('the one-file choices the Save buttons export: the .tap, and a WAV in 16 bits played once, both at the machine’s timing', () => {
    expect(share.choiceFor('tap', tune('PENTAGON'))).toEqual(exportModel.cleanChoice({ target: 'PENTAGON', files: ['tap'], own: true }));
    // One file per part (FMT-027): the stems, per part.
    expect(share.choiceFor('stems', tune())).toEqual(exportModel.cleanChoice({ target: 'ZX128', files: ['stems'], own: true }));
    const wav = share.choiceFor('wav', tune());
    expect(wav.target).toBe('ZX128');
    expect(wav.files).toEqual(['wav']);
    expect(wav.wav).toEqual({ bits: 16, times: 1, fade: false });
  });

  it('a song too long for the machine says why, in the Simple words, and has no size', () => {
    // As the Export dialog's own test does: the builder says the song is too long.
    const real = App.formats.buildSpectrum;
    App.formats.buildSpectrum = () => ({ ok: false, id: 'export.too-long', values: { n: 90000, max: 81920 }, error: 'too long' });
    try {
      const facts = share.tapFacts(tune(), 'Untitled song');
      expect(facts.ok).toBe(false);
      expect(facts.name).toBe('Neon Harbour.tap');
      expect(facts.text).toMatch(/^Neon Harbour is too long for a 128K: it needs 90,000 bytes and 81,920 are free\./);
      expect(facts.bytes).toBe(undefined);
    } finally {
      App.formats.buildSpectrum = real;
    }
  });

  it('the share of the machine’s memory: of 131,072 bytes, to the nearest whole percent; under 1% says so', () => {
    expect(share.MEMORY).toBe(131072);
    expect(share.memoryPercent(4812)).toBe(4);       // 3.67
    expect(share.memoryPercent(131072)).toBe(100);
    expect(share.memoryWords(4812, 'ZX128')).toBe('About 4% of a 128K Spectrum’s memory');
    expect(share.memoryWords(4812, 'PENTAGON')).toBe('About 4% of a Pentagon’s memory');
    expect(share.memoryWords(600, 'ZX128')).toBe('Less than 1% of a 128K Spectrum’s memory');
    expect(share.memoryWords(1311, 'PENTAGON')).toBe('About 1% of a Pentagon’s memory');
  });
});

describe('Get it onto your Spectrum (help text O.2)', () => {
  it('four SD card steps and three emulator steps, worded as share.onto.sd and share.onto.emulator', () => {
    const steps = share.steps('ZX128');
    expect(steps.sd).toEqual([
      'Save the file.',
      'Copy it to the SD card.',
      'Put the card in the Spectrum’s SD add-on and switch on.',
      'Choose the file from the list on screen. It loads and plays by itself.',
    ]);
    expect(steps.emulator).toEqual([
      'Save the file.',
      'Open your Spectrum emulator and set it to a 128K machine.',
      'Open the file from the emulator’s File menu. It loads and plays by itself.',
    ]);
  });

  it('for a Pentagon, the emulator is set to a Pentagon and the card goes in the Pentagon\'s SD card interface (help text V)', () => {
    const steps = share.steps('PENTAGON');
    const zx = share.steps('ZX128');
    expect(steps.emulator).toEqual([zx.emulator[0], 'Open your Spectrum emulator and set it to a Pentagon machine.', zx.emulator[2]]);
    expect(steps.sd).toEqual([zx.sd[0], zx.sd[1], 'Put the card in your Pentagon’s SD card interface and switch on.', zx.sd[3]]);
  });
});

describe('More formats', () => {
  it('shows every other file Export makes or will make, as the board names them; no .ay, .nex or MP3', () => {
    expect(share.MORE.map((id) => share.formatLabel(id))).toEqual(['.pt3', '.asm', '.psg', '.ym', '.vgm', 'WAV', 'MIDI']);
    for (const id of share.MORE) expect(exportModel.FILES.some((f) => f.id === id), id).toBe(true);
  });
});

describe('the words', () => {
  it('every sentence the stage shows is in the table', () => {
    const keys = ['share.title', 'share.size', 'share.bytes', 'share.save',
      'share.spectrum.body.ZX128', 'share.spectrum.body.PENTAGON', 'share.audio.body',
      'share.more.open', 'share.hint',
      'simple.share.spectrum', 'simple.share.hear', 'simple.share.audio', 'simple.share.mp3', 'simple.share.wav', 'simple.share.more',
      'share.onto.title', 'share.onto.sd', 'share.onto.emulator', 'export.yours', 'export.yours.body'];
    for (const k of keys) expect(App.ui.hasString(k), k).toBe(true);
    expect(t('share.title', { song: 'Neon Harbour' })).toBe('Share “Neon Harbour”');
    expect(t('share.bytes', { n: 4812 })).toBe('4,812 bytes');
    expect(t('share.save', { file: 'Neon Harbour.tap' })).toBe('Save Neon Harbour.tap');
  });

  it('the sentences the stage borrows from the Export dialog have Simple wording (help text V)', () => {
    // Save as's title in both views (import-export.md 12.2; mockups README ruling).
    expect(t('save.title', { song: 'Neon Harbour' }, 'simple')).toBe('Save as “Neon Harbour”');
    expect(t('save.title', { song: 'Neon Harbour' }, 'pro')).toBe('Save as “Neon Harbour”');
    expect(t('export.yours.body', null, 'simple')).toBe('The files contain only your song and ' + App.identity.name + '’s own player. No credit needed, no conditions.');
    expect(t('export.yours.body', null, 'pro')).toMatch(/^Exported files contain only your music/);
    expect(t('export.too-long', { song: 'Tune', n: 90000, max: 81920 }, 'simple')).toBe('Tune is too long to fit in a 128K. Shorten it, or save it as a sound file instead.');
    expect(t('export.too-long', { song: 'Tune', n: 90000, max: 81920 }, 'pro')).toMatch(/^Tune is too long for a 128K: it needs 90,000 bytes/);
  });

  // Share's third card, first (import-export.md 12.2 point 5, board SimpleShare):
  // Keep working on it later saves the project file, from the same code as Save as.
  it('Keep working on it later saves the project file alone, in the words of help text BJ', () => {
    const c = share.choiceFor('project', tune());
    expect(c.files).toEqual(['project']);
    const made = App.ui.exportModel.makeFiles(tune(), c, { untitled: 'Untitled song' });
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour' + App.identity.fileExtension]);
    expect(Array.from(made.files[0].bytes)).toEqual(Array.from(App.core.writeProject(tune()).bytes));
    expect(t('share.keep')).toBe('Keep working on it later');
    expect(t('share.keep.sub')).toBe('Saves a project file with everything in it.');
  });

  it('a .tap too long for a 128K is refused in Simple view\'s words', () => {
    const real = App.formats.buildSpectrum;
    App.formats.buildSpectrum = () => ({ ok: false, id: 'export.too-long', values: { n: 90000, max: 81920 }, error: 'too long' });
    App.ui.setView('simple');
    try {
      expect(share.tapFacts(tune(), 'Untitled song').text).toBe('Neon Harbour is too long to fit in a 128K. Shorten it, or save it as a sound file instead.');
    } finally { App.formats.buildSpectrum = real; App.ui.setView('pro'); }
  });

  it('nothing the stage says in Simple view uses a word Simple keeps for Pro, in any form (simple-mode.md 3)', () => {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../../src/ui/strings-share-en.js'), 'utf8');
    const keys = Array.from(src.matchAll(/^\s+'([a-z0-9.-]+)':/gm), (m) => m[1]);
    expect(keys.length > 20).toBe(true);
    // And the sentences it borrows from the Export dialog.
    keys.push('export.yours', 'export.yours.body', 'save.title', 'share.keep', 'share.keep.sub', 'save.tile.project', 'export.too-long', 'export.cannot');
    for (const k of keys) {
      const text = t(k, { song: 'Neon Harbour', n: 90000, max: 81920, file: 'Neon Harbour.tap', reason: '' }, 'simple');
      expect(proWords.found(text), k + ': ' + text).toEqual([]);
    }
  });

  it('the Pro-word check catches every form of a word: "Exported" fails it', () => {
    expect(proWords.found('Exported files contain only your music.')).toEqual(['Exported']);
    for (const w of ['Export', 'exports', 'exporting', 'exporter', 'exportable', 'Samples', 'sampled', 'sampling', 'Channels', 'rows', 'soloed', 'sound checks']) {
      expect(proWords.found('a ' + w + ' here'), w).toEqual([w]);
    }
    // Simple's own words, and words that only begin the same way, pass.
    for (const w of ['Step', 'Mute', 'note', 'Rowan', 'effective', 'Exp']) expect(proWords.found(w), w).toEqual([]);
    // The old check, the word alone, let "Exported" through.
    expect(/\bexport\b/i.test('Exported files')).toBe(false);
  });
});

describe('the song form of Settings cannot play the song: Share offers the nearest form in one click', () => {
  // A note below C-1, which the compact form cannot hold.
  function low() {
    const s = tune();
    s.patterns[0].channels['1A'][0] = { note: 21, sample: 0 };
    return s;
  }
  const withForm = (fn) => {
    exportModel.useFilesSetting({ songForm: 'compact' });
    try { return fn(); } finally { exportModel.useFilesSetting(null); share.useForm(null, undefined); }
  };

  it('the .tap check says why, and carries the nearest form as an offer', () => {
    withForm(() => {
      const facts = share.tapFacts(low(), 'Untitled song');
      expect(facts.ok).toBe(false);
      expect(facts.text).toBe(t('export.form-cannot', { form: 'Compact (XAY)', reason: t('export.reason.note-range'), nearest: 'Stream' }));
      expect(facts.offer).toEqual({ form: 'stream' });
    });
  });

  it('taking the offer makes the .tap in the nearest form, for that song only', () => {
    withForm(() => {
      const song = low();
      share.useForm(song, 'stream');
      expect(share.tapFacts(song, 'Untitled song').ok).toBe(true);
      expect(share.choiceFor('tap', song).form).toBe('stream');
      expect(share.choiceFor('tap', low()).form).toBe(undefined);
    });
  });
});
