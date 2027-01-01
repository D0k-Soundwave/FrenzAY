// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-001, FMT-002, FMT-007, EXP-004, ENG-004, ENG-010, ENG-011. The
// Export dialog's workings without a page (docs/design/import-export.md 3):
// the targets and files offered, the default choice, the file names, the
// ready check, and each file made from the song through the same sequencer
// and renderer as playback, at the target's own rate and clock.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
const model = App.ui.exportModel;
const { createSong, sequenceSong, frameRate, CLOCKS } = App.core;
const { formats } = App;
const t = App.ui.t;

// A short song with two notes, in the app's tuning.
function tune(title) {
  const s = createSong({ title: title === undefined ? 'Neon Harbour' : title, rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 67, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

// The .asm tile's details row as it starts (game-export.md section 2).
// Since M5.11 with the song address, what to export and who the player is for (game-export.md 2).
const ASM = { binary: true, address: '32768', work: '', prefix: 'music_', songAddress: '', what: 'both', playerFor: 'song', bank: 'none', stubAddress: '32768', romSafe: false, steady: false };

// The last line of the ready check where a PT3 is written (help text P).
const HEAR = { text: 'Hear the PT3 version', amber: false, hear: 'pt3', help: 'export.ready' };

// A writer that refuses, standing in for any file that cannot be made.
// (A song PT3 cannot play exactly no longer gets this far: its tile is
// off and the ready check gives the reasons, help text AC.)
const refusing = (fn) => {
  const keep = formats.exportPSG;
  formats.exportPSG = () => ({ ok: false, error: 'The register log cannot be written.' });
  try { return fn(); } finally { formats.exportPSG = keep; }
};

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('what the dialog offers', () => {
  it('three targets: 128K (the default), Pentagon and PC; no Next', () => {
    expect(model.TARGETS.map((x) => x.id)).toEqual(['ZX128', 'PENTAGON', 'PC']);
    expect(model.defaultChoice().target).toBe('ZX128');
  });

  // Since help text AF (26 November 2026) the .xay tile is offered after
  // .pt3, in Pro view only (tests/unit/ui/export-xay.test.js); it is for the
  // Spectrum's player, so not for PC.
  // The Project file first, on every target (import-export.md 12.2).
  it('the Project file, then the files in their three groups; MP3 and MIDI not built and never shown, with no .ay and no .nex; .tap, .tzx, .asm and .xay only for the Spectrum', () => {
    expect(model.FILES.map((f) => [f.id, f.group, f.ready])).toEqual([
      ['project', 'project', true],
      // .tzx beside the .tap (FMT-028, import-export.md 13).
      ['tap', 'spectrum', true], ['tzx', 'spectrum', true], ['asm', 'spectrum', true],
      ['pt3', 'other', true], ['xay', 'other', true], ['psg', 'other', true], ['ym', 'other', true], ['vgm', 'other', true],
      ['wav', 'listen', true], ['stems', 'listen', true], ['musicxml', 'listen', true], ['mp3', 'listen', false], ['midi', 'listen', false],
    ]);
    for (const target of ['ZX128', 'PENTAGON']) {
      expect(model.FILES.filter((f) => model.usable(f.id, target)).map((f) => f.id)).toEqual(['project', 'tap', 'tzx', 'asm', 'pt3', 'xay', 'psg', 'ym', 'vgm', 'wav', 'stems', 'musicxml']);
    }
    expect(model.FILES.filter((f) => model.usable(f.id, 'PC')).map((f) => f.id)).toEqual(['project', 'pt3', 'psg', 'ym', 'vgm', 'wav', 'stems', 'musicxml']);
    // The tiles not built yet are left out until v2, in either view.
    for (const view of ['simple', 'pro']) {
      expect(model.shown('mp3', view)).toBe(false);
      expect(model.shown('midi', view)).toBe(false);
      expect(model.shown('wav', view)).toBe(true);
    }
  });

  // This test first read "fits PT3 exactly" on the 128K. That song is
  // written in PT3's own tuning there, 16 cents from the app's, and help
  // text AC (25 November 2026) gives such a song pt3.export.fits-tuned,
  // with the tuning line in the plain style. "Exactly" is kept for a song
  // with no difference: the same song on the Pentagon, whose PT3 note table
  // is its own tuning.
  it('a song of cells that PT3 plays exactly is offered as PT3, and the ready check says it fits (help text AC)', () => {
    // (A song with parts gets the fit's answer too, EXP-012 of 17 December 2026: the test below.)
    const s = tune();
    expect(model.offFor('pt3', s)).toBe(null);
    const made = model.makeFiles(s, model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), { untitled: 'Untitled song' });
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour.pt3']);
    const lines = model.readyCheck(s, model.cleanChoice({ target: 'PENTAGON', files: ['pt3'] }), 'pro').map((l) => l.text);
    expect(lines).toContain('This song fits PT3 exactly: every frame plays as in ' + App.identity.name + '.');
  });

  it('a song that fits PT3 in PT3\'s own tuning says fits-tuned with the cents, and the tuning line is plain, not amber (help text AC)', () => {
    const s = tune();
    // C6 to C7: there table 1, two up, is still the nearest PT3 tuning (the
    // smallest largest leftover, D0k, 8 December 2026; a lone C4, as before,
    // now finds a table with nothing left over: the older set of table 2).
    [84, 86, 88, 89].forEach((note, i) => { s.patterns[0].channels['1A'][2 * i] = { note, sample: 0 }; });
    const app = App.identity.name;
    const pro = model.readyCheck(s, model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), 'pro');
    expect(pro.slice(1)).toEqual([
      { text: 'Notes are written 2 semitones higher and the file names note table 1, so that it sounds the same in other players. Largest difference in pitch: 16 cents.', amber: false },
      { text: 'This song fits PT3: every note, sound and drum plays as in ' + app + ", in PT3's own tuning (up to 16 cents from " + app + "'s, as every PT3 plays on this machine).", amber: false },
      HEAR,
    ]);
    const simple = model.readyCheck(s, model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), 'simple').map((l) => l.text);
    expect(simple).toContain('The PT3 file plays the same notes and sounds, tuned the way PT3 files are.');
    expect(simple).not.toContain('The PT3 file sounds exactly the same.');
    // A song written cell by cell (no parts) is in PT3's tuning too: plain.
    const cells = model.readyCheck(tune(), model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), 'pro');
    expect(cells[1].amber).toBe(false);
    // Songs on the cells path say the same as fitted ones, so every written
    // PT3 says the same thing: fits-tuned here, in PT3's own tuning.
    expect(cells.slice(2)).toEqual([
      { text: 'This song fits PT3: every note, sound and drum plays as in ' + app + ", in PT3's own tuning (up to 16 cents from " + app + "'s, as every PT3 plays on this machine).", amber: false },
      HEAR,
    ]);
    expect(model.sentence('pt3', { id: 'tuning-unmoved', values: { t: 1, c: 4 } }, 'pro').amber).toBe(false);
    // Other sound sentences stay amber.
    expect(model.sentence('pt3', { id: 'volume-older', values: { v: 6 } }, 'pro').amber).toBe(true);
    expect(model.sentence('wav', { id: 'clipped', values: { n: 7 } }, 'pro').amber).toBe(true);
  });

  it('a song of cells still in its PT3 file\'s own table says it fits exactly, as a fitted song does (help text AC)', () => {
    const back = formats.parsePT3(formats.exportPT3(tune()).bytes);
    expect(formats.exportPT3(back).report.path).toBe('cells');
    const lines = model.readyCheck(back, model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), 'pro');
    expect(lines.slice(1)).toEqual([{ text: 'This song fits PT3 exactly: every frame plays as in ' + App.identity.name + '.', amber: false }, HEAR]);
    const simple = model.readyCheck(back, model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), 'simple').map((l) => l.text);
    expect(simple).toContain('The PT3 file sounds exactly the same.');
  });

  it('a song PT3 cannot play exactly: the tile is off, never ticked, nothing is written, and the ready check says why (help text AC)', () => {
    const s = tune();
    s.target.rate = 100;
    expect(model.offFor('pt3', s)).toBe('pt3.export.tile-off');
    expect(t('pt3.export.tile-off', null, 'simple')).toBe("Can't be saved as PT3. Why?");
    expect(t('pt3.export.tile-off', null, 'pro')).toBe("PT3 can't play this song exactly. The reasons are listed below.");
    for (const id of ['tap', 'asm', 'psg', 'ym', 'vgm', 'wav']) expect(model.offFor(id, s), id).toBe(null);
    const pc = model.cleanChoice({ target: 'PC', files: ['pt3', 'wav'], own: false });
    expect(model.forSong(pc, s)).toEqual({ ...pc, files: ['wav'] });
    expect(model.forSong(pc, tune())).toEqual(pc);
    // Ctrl+E with a remembered PT3 makes no PT3 of such a song.
    const made = model.makeFiles(s, model.forSong(model.cleanChoice({ target: 'ZX128', files: ['pt3', 'psg'] }), s), { untitled: 'Untitled song' });
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour.psg']);
    const pro = model.readyCheck(s, model.defaultChoice('ZX128'), 'pro');
    // .xay can be saved (help text AF, 26 November 2026), so the last line
    // names it with .tap and .asm (pt3.export.not-fit-next); until then it
    // named .tap and .asm only. A reason is marked, so that Simple view's
    // "Why?" can move the focus to the first.
    expect(pro.slice(1, 4)).toEqual([
      { text: "PT3 can't play this song exactly, so .pt3 is off:", amber: true },
      { text: 'The faster player rate needs more than one player call a frame.', amber: true, reason: true },
      { text: 'Save it as .xay, or as a .tap or .asm, which carry ' + App.identity.name + "'s own player and play it exactly.", amber: false },
    ]);
    expect(model.FILES.some((f) => f.id === 'xay' && f.ready)).toBe(true);
    const simple = model.readyCheck(s, model.defaultChoice('ZX128'), 'simple').map((l) => l.text);
    expect(simple.slice(1, 4)).toEqual(["This song uses things a PT3 file can't play, so it can't be saved as PT3.",
      "The faster player rate can't be played by PT3 players.", 'Save it for the Spectrum instead. It plays exactly the same there.']);
  });

  // EXP-012 (D0k, 17 December 2026): PT3 whenever the song fits PT3,
  // whichever view wrote it; the offer is the fit's answer (replacing "PT3
  // only for songs written for PT3" of 10 December 2026).
  it('a song with Simple parts is offered PT3 where its frames fit: the tile is on and the ready check says it fits', () => {
    const s = tune();
    s.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 60 }] };
    expect(model.offFor('pt3', s)).toBe(null);
    expect(model.pt3OfferFor(s).offered).toBe(true);
    const pc = model.cleanChoice({ target: 'PC', files: ['pt3', 'wav'], own: false });
    expect(model.forSong(pc, s)).toEqual(pc);
    const pro = model.readyCheck(s, model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), 'pro').map((l) => l.text);
    expect(pro.some((l) => /fits PT3/.test(l))).toBe(true);
    expect(pro.some((l) => /written for PT3/.test(l))).toBe(false);
    expect(model.cannotHold(model.cleanChoice({ target: 'ZX128', files: ['pt3'] }), s, 'pro')).toEqual([]);
  });

  it('the reasons name the part, and say "1 change" for one (help text AC, section T)', () => {
    const line = (values, view) => model.sentence('pt3', { id: 'reason.between-lines', values }, view).text;
    expect(line({ n: 2, part: 'bass' }, 'pro')).toBe("2 changes fall between lines (Bass), which PT3 can't place.");
    expect(line({ n: 1, part: 'drums' }, 'pro')).toBe("1 change falls between lines (Drums), which PT3 can't place.");
    expect(line({ n: 3, part: 'tune' }, 'simple')).toBe("Some Tune sounds change between steps, which PT3 can't do.");
    expect(model.sentence('pt3', { id: 'reason.samples', values: { n: 64, max: 31 } }, 'pro').text).toBe('It needs 64 samples; PT3 holds 31.');
    expect(model.sentence('pt3', { id: 'limit.chips', values: { n: 3 } }, 'pro').text).toBe('PT3 holds one chip; this song uses 3.');
  });

  it('never the nearest, never "not written for PT3": those words are gone (pt3-spec.md 16.4 step 9, EXP-012 of 17 December 2026)', () => {
    for (const id of ['pt3.export.nearest', 'pt3.export.not-written', 'pt3.reason.written-parts', 'pt3.reason.written-columns',
      'pt3.reason.written-moves', 'pt3.reason.written-lanes']) expect(App.ui.hasString(id), id).toBe(false);
  });

  // On first use only the Project file is ticked (import-export.md 12.2;
  // D0k, 5 December 2026), replacing .tap and WAV (PT3 and WAV for PC).
  it('only the Project file ticked at first, on every machine; WAV in 16 bits, once through (import-export.md 12.2)', () => {
    expect(model.defaultChoice()).toEqual({ target: 'ZX128', files: ['project'], wav: { bits: 16, times: 1, fade: false }, asm: ASM, own: false });
    expect(model.defaultChoice('PENTAGON').files).toEqual(['project']);
    expect(model.defaultChoice('PC')).toEqual({ target: 'PC', files: ['project'], wav: { bits: 16, times: 1, fade: false }, asm: ASM, own: false });
  });

  it('until a file is ticked or unticked, the files ticked follow the target; after that the user’s own are kept', () => {
    const first = model.defaultChoice();
    const pc = model.forTarget({ ...first, wav: { bits: 24, loop: 'once' } }, 'PC');
    expect(pc).toEqual({ target: 'PC', files: ['project'], wav: { bits: 24, times: 1, fade: false }, asm: ASM, own: false });
    expect(model.forTarget(pc, 'PENTAGON').files).toEqual(['project']);
    const own = model.toggleFile(model.toggleFile(model.toggleFile(first, 'tap', true), 'wav', true), 'ym', true);
    expect(own).toEqual({ target: 'ZX128', files: ['project', 'tap', 'ym', 'wav'], wav: first.wav, asm: ASM, own: true });
    expect(model.forTarget(own, 'PC').files).toEqual(['project', 'ym', 'wav']);
    expect(model.toggleFile(model.forTarget(own, 'PC'), 'wav', false).files).toEqual(['project', 'ym']);
    // A choice remembered from an export is the user's own.
    expect(model.cleanChoice({ target: 'PC', files: ['psg'] }).own).toBe(true);
  });

  it('a choice from an earlier export is kept, with anything it lacks or cannot use put right', () => {
    expect(model.cleanChoice({ target: 'PENTAGON', files: ['ym', 'mp3', 'nonsense'], wav: { bits: 24 } }))
      .toEqual({ target: 'PENTAGON', files: ['ym'], wav: { bits: 24, times: 1, fade: false }, asm: ASM, own: true });
    expect(model.cleanChoice({ target: 'PC', files: ['asm', 'pt3'] }).files).toEqual(['pt3']);
    expect(model.cleanChoice({ target: 'PC', files: ['tap', 'pt3'] }).files).toEqual(['pt3']);
    expect(model.cleanChoice({ target: 'NEXT' }).target).toBe('ZX128');
    expect(model.cleanChoice(null)).toEqual(model.defaultChoice());
  });
});

describe('the file names', () => {
  it('the song\'s name made safe for a file name; each file its own ending', () => {
    expect(model.fileName(tune('Neon Harbour'), 'pt3', 'Untitled song')).toBe('Neon Harbour.pt3');
    expect(model.fileName(tune('A/B: "C"?'), 'wav', 'Untitled song')).toBe('A B C.wav');
    expect(model.fileName(tune(''), 'vgm', 'Untitled song')).toBe('Untitled song.vgm');
  });
});

describe('the target sets the rate and the clock', () => {
  it('128K and PC: 50.02 frames a second and 1,773,400 Hz; Pentagon: 48.83 and 1,750,000 Hz', () => {
    expect(model.timing('ZX128')).toEqual({ machine: 'ZX128', rate: frameRate('ZX128'), clock: CLOCKS.ZX128 });
    expect(model.timing('PC')).toEqual({ machine: 'ZX128', rate: frameRate('ZX128'), clock: CLOCKS.ZX128 });
    expect(model.timing('PENTAGON')).toEqual({ machine: 'PENTAGON', rate: frameRate('PENTAGON'), clock: CLOCKS.PENTAGON });
  });

  it('the song is put on the target machine; the song itself is not changed', () => {
    const s = tune();
    const before = JSON.stringify(s);
    const p = model.songFor(s, 'PENTAGON');
    expect(p.target.machine).toBe('PENTAGON');
    expect(p.target.clock).toBe(CLOCKS.PENTAGON);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('the ready check (help text K and Q)', () => {
  it('the timing line first, at the real frame rate', () => {
    const lines = model.readyCheck(tune(), model.defaultChoice(), 'pro');
    expect(lines[0]).toEqual({ text: 'Plays at 50.02 Hz on 128K timing', amber: false });
    expect(model.readyCheck(tune(), { ...model.defaultChoice(), target: 'PENTAGON' }, 'pro')[0].text).toBe('Plays at 48.83 Hz on Pentagon timing');
    expect(model.readyCheck(tune(), { ...model.defaultChoice(), target: 'PC' }, 'pro')[0].text).toBe('Plays at 50.02 Hz on 128K timing');
  });

  // This test first had PT3's tuning line in amber. Help text AC (25
  // November 2026) makes the tuning difference part of fitting PT3, not a
  // warning, and asks for that line in the plain style; the words are
  // unchanged. Sentences about sound that does change stay amber: the
  // ready-check tests below and the PT3 tuning test above hold those.
  // It then had two lines. Since 25 November 2026 a song written on the
  // cells path also says that it fits (pt3.export.fits-tuned here, as its
  // tuning differs), as a fitted song does: a third, plain line. Since
  // 9 December 2026 a written PT3 ends the check with "Hear the PT3
  // version" (help text P; tests/unit/ui/export-pt3-hear.test.js): a fourth.
  it('then each sentence the chosen files will give, in the design\'s words; those about sound in amber', () => {
    const withPT3 = { ...model.defaultChoice(), files: ['pt3', 'wav'] };
    const lines = model.readyCheck(tune(), withPT3, 'pro');
    expect(lines.length).toBe(4);
    expect(lines[3]).toEqual(HEAR);
    expect(lines[1].amber).toBe(false);
    expect(lines[1].text).toMatch(/^Notes are written 2 semitones higher and the file names note table 1, so that it sounds the same in other players\. Largest difference in pitch: \d+ cents\.$/);
    expect(lines[2].amber).toBe(false);
    expect(lines[2].text).toMatch(/^This song fits PT3: every note, sound and drum plays as in .*, in PT3's own tuning \(up to \d+ cents from /);
    const simple = model.readyCheck(tune(), withPT3, 'simple');
    expect(simple[1]).toEqual({ text: 'The notes are stored a little differently in the PT3 file so that it sounds the same in other programs. You don’t need to do anything.', amber: false });
    expect(simple[2]).toEqual({ text: 'The PT3 file plays the same notes and sounds, tuned the way PT3 files are.', amber: false });
    // Without PT3 ticked, nothing about PT3.
    expect(model.readyCheck(tune(), { ...model.defaultChoice(), files: ['wav'] }, 'pro').length).toBe(1);
  });

  // This test had three lines and a 0.4 KB player. Since M5.9 (EXP-011)
  // the player is trimmed to the song: a fourth line says by how much
  // (a stand-in until worded), and the player is smaller.
  it('with .tap ticked: the size it needs on the Spectrum, then the one player and its size', () => {
    const lines = model.readyCheck(tune(), { ...model.defaultChoice(), files: ['tap'] }, 'pro');
    // Since the switch to the one complete player (EXP-044, help text CB)
    // the player line names the one player and its size; no form is chosen
    // and nothing is trimmed, so the trimmed line has gone (5 lines before).
    // Since the review of the Save as screen (help text CB) the player is said
    // once with its own size and the tape adds the bytes of its program, and
    // every line of a file starts with the file's ending.
    expect(lines.length).toBe(5);
    expect(lines[0].text).toBe('Plays at 50.02 Hz on 128K timing');
    // 2.0 KB since the switch: the one player in full (0.3 KB on the
    // stream player trimmed to this tune before).
    expect(lines[1].text).toMatch(/^\.tap: Fits · \d+\.\d KB song \+ 2\.0 KB player$/);
    const sp = App.formats.buildSpectrum(tune(), { target: 'ZX128' });
    expect(sp.form).toBe('mixed');
    expect(sp.trimmed).toBe(0);
    const own = sp.playerBuild.gameSize;
    expect(own).toBeLessThan(sp.playerBuild.size);
    expect(lines[2]).toEqual({ text: t('export.form.one', { n: own.toLocaleString('en-GB') }), amber: false });
    expect(lines[3]).toEqual({ text: '.tap: ' + t('export.form.one-tape', { m: sp.playerBuild.size - own }), amber: false });
    expect(lines[3].text).toMatch(/^\.tap: The tape adds \d+ bytes that start the music and wait for a key\.$/);
    expect(lines[2].text).toMatch(/^Uses .+'s one player: \d,\d{3} bytes, the same in every export for this machine\.$/);
    expect(lines[4].text).toMatch(/^\.tap: The file is packed and unpacks itself when it loads, once, before the music starts: [\d,]+ bytes smaller\.$/);
    expect(lines[1].help).toBe('export.fits');
    expect(lines[1].amber).toBe(false);
  });

  // The player here was the whole compact player (1.9 KB) and the loop line
  // the fourth. Since M5.9 it is trimmed to the song (1.8 KB), and the line
  // saying so comes before the loop's. Since the switch (EXP-044) it is the
  // one complete player, the same for every song: no trimmed line and no
  // savings line, and the one player's line in their place.
  it('a real PT3 song plays on the one player; a loop that does not settle is said in amber', () => {
    const { readFileSync } = require('node:fs');
    const song = App.formats.importPT3(readFileSync('tests/golden/pt3/proper_summer.pt3')).song;
    const lines = model.readyCheck(song, { ...model.defaultChoice(), target: 'PENTAGON', files: ['tap'] }, 'pro');
    expect(lines[0].text).toBe('Plays at 48.83 Hz on Pentagon timing');
    // 1.7 KB since M5.11 on the compact player; 2.0 KB since the switch.
    expect(lines[1].text).toMatch(/^\.tap: Fits · \d+\.\d KB song \+ 2\.0 KB player$/);
    const built = App.formats.buildSpectrum(song, { target: 'PENTAGON' }).playerBuild;
    expect(lines[2].text).toBe(t('export.form.one', { n: built.gameSize.toLocaleString('en-GB') }));
    expect(lines[3].text).toBe('.tap: ' + t('export.form.one-tape', { m: built.size - built.gameSize }));
    // Since M5.11 the .tap is packed where that makes it smaller: that line
    // comes before the loop's.
    expect(lines[4].text).toMatch(/^\.tap: The file is packed and unpacks itself when it loads, once, before the music starts: [\d,]+ bytes smaller\.$/);
    expect(lines.length).toBe(6);
    expect(lines[5]).toEqual({ text: '.tap: The loop does not settle; from the third time round it may sound slightly different from the app.', amber: true });
  });

  it('a song too long for the five memory banks: the .tap is not made, and export.too-long says why in amber', async () => {
    const real = formats.buildSpectrumSteps;
    formats.buildSpectrumSteps = () => ({ next: () => ({ done: true, value: { ok: false, id: 'export.too-long', values: { n: 90000, max: 81920 }, error: 'too long' } }), [Symbol.iterator]() { return this; } });
    try {
      const lines = model.readyCheck(tune(), { ...model.defaultChoice(), files: ['tap'] }, 'pro');
      expect(lines.length).toBe(2);
      expect(lines[1].amber).toBe(true);
      expect(lines[1].text).toMatch(/^Neon Harbour is too long for a 128K: it needs 90,000 bytes and 81,920 are free. Export PT3 or WAV instead, or shorten it.$/);
      const made = model.makeFiles(tune(), { ...model.defaultChoice(), files: ['tap', 'pt3'] }, { untitled: 'Untitled song' });
      expect(made.files.map((f) => f.id)).toEqual(['pt3']);
      expect(made.errors[0].id).toBe('tap');
      expect(made.errors[0].error).toMatch(/^Neon Harbour is too long for a 128K/);
    } finally { formats.buildSpectrumSteps = real; }
  });

  it('a .tap address below the floor: nothing is made, and export.tap.too-low names the floor with its thousands marked', () => {
    const made = model.makeFiles(tune(), { ...model.defaultChoice(), files: ['tap'], tap: { address: '24000', songAddress: '' } }, { untitled: 'Untitled song' });
    expect(made.files).toEqual([]);
    expect(made.errors[0].blocking).toBe(true);
    expect(made.errors[0].error).toBe("A .tap can't start below 24,064: BASIC and the loader need the memory under it.");
    const at = model.makeFiles(tune(), { ...model.defaultChoice(), files: ['tap'], tap: { address: '24064', songAddress: '' } }, { untitled: 'Untitled song' });
    expect(at.errors).toEqual([]);
  });

  it('a .xay made smaller by sounds started at a line says so in Pro, under a stand-in until worded', () => {
    expect(model.sentence('xay', { id: 'line-starts', values: { n: 18 } }, 'pro').text).toBe('18 notes start part-way through a longer sound, so their own sounds are not stored.');
    expect(model.sentence('xay', { id: 'line-starts', values: { n: 18 } }, 'simple')).toBe(null);
  });

  it('a .tap address not used because the stream needs the banks is said in amber, under a stand-in until worded', () => {
    const line = model.sentence('tap', { id: 'address-dropped', values: { addr: 24576 } }, 'pro');
    expect(line.amber).toBe(true);
    expect(line.text).toBe('This song is long enough to need the memory banks, so the player goes at 24,576, under them, not at the address you chose.');
  });

  // Retired with the switch (EXP-044, D0k's decision of 30 December 2026 removing
  // the player choice; help text CB retires the form lines): "a song the
  // lite player can play: the ready check says so (help text S.4)". No
  // export picks the lite compact player now, so no ready check names it.

  it('a .tap file is made with the song’s file name, and loads and plays', () => {
    const made = model.makeFiles(tune(), { ...model.defaultChoice(), files: ['tap'] }, { untitled: 'Untitled song' });
    expect(made.errors).toEqual([]);
    expect(made.files[0].name).toBe('Neon Harbour.tap');
    const z80 = require('../../helpers/z80-harness.js');
    const blocks = z80.readTap(made.files[0].bytes);
    expect(z80.readHeader(blocks[0]).name).toBe('Neon Harbo');
    // From the first frame Play writes: the one player's Start silences all
    // 14 registers first, a frame of its own in the core (EXP-044).
    const run = require('../../helpers/player-runs.js').fromFirstPlay(z80.runTap(made.files[0].bytes, { frames: 32 }));
    const want = sequenceSong(model.songFor(tune(), 'ZX128')).frames;
    for (let i = 0; i < 24; i++) expect(Array.from(run.frames[i])).toEqual(Array.from(want[i]));
  });


  it('a file that cannot be made says so, with the reason', () => {
    const lines = refusing(() => model.readyCheck(tune(), { ...model.defaultChoice(), files: ['psg'] }, 'pro'));
    expect(lines[1].amber).toBe(true);
    expect(lines[1].text).toMatch(/^Neon Harbour\.psg can’t be made: /);
  });

  it('every sentence a writer can give has words, in either view', () => {
    const notes = [['pt3', 'tuning', { n: 1, way: 'higher', t: 1, c: 3 }], ['pt3', 'tuning', { n: 2, way: 'lower', t: 2, c: 3 }],
      ['pt3', 'tuning-unmoved', { t: 1, c: 4 }], ['pt3', 'volume-older', { v: 6 }], ['pt3', 'volume-own', { v: 4 }],
      ['pt3', 'volume-other', { v: 6, set: 'newer' }], ['pt3', 'title-long', { max: 32 }], ['pt3', 'author-long', { max: 32 }],
      ['pt3', 'plain-letters', {}], ['ym', 'plain-letters', {}], ['vgm', 'text-character', {}], ['wav', 'clipped', { n: 1 }], ['wav', 'clipped', { n: 7 }]];
    for (const [file, id, values] of notes) for (const view of ['pro', 'simple']) {
      const line = model.sentence(file, { id, values }, view);
      // Not shown in Simple view (help text Q.6).
      if (file === 'vgm' && view === 'simple') { expect(line).toBe(null); continue; }
      expect(line.text, `${file} ${id} ${view}`).not.toMatch(/^\[|\{[a-z]+\}/);
    }
    expect(model.sentence('pt3', { id: 'tuning', values: { n: 2, way: 'lower', t: 2, c: 9 } }, 'pro').text)
      .toBe('Notes are written 2 semitones lower and the file names note table 2, so that it sounds the same in other players. Largest difference in pitch: 9 cents.');
    expect(model.sentence('vgm', { id: 'text-character', values: {} }, 'pro').amber).toBe(false);
  });
});

describe('making the files: what is exported is what you hear', () => {
  const s = tune();
  const choice = { target: 'ZX128', files: ['pt3', 'psg', 'ym', 'vgm', 'wav'], wav: { bits: 16, loop: 'once' } };
  const made = model.makeFiles(s, choice, { untitled: 'Untitled song' });
  const byName = Object.fromEntries(made.files.map((f) => [f.name, f]));
  const heard = sequenceSong(s);
  // The song once through to the end of its loop (ruled 3 December
  // 2026 on import-export.md 3): where its sound carries over the loop, the
  // frames end with the loop's second time through, which Once leaves out.
  const onceOf = (h) => (h.loop.carried ? h.loopFrame : h.frames.length);

  it('one file for each ticked file, named after the song', () => {
    expect(made.errors).toEqual([]);
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour.pt3', 'Neon Harbour.psg', 'Neon Harbour.ym', 'Neon Harbour.vgm', 'Neon Harbour.wav']);
  });

  it('PSG, YM and VGM read back as the frames the song plays', () => {
    expect(formats.readPSG(byName['Neon Harbour.psg'].bytes).map((f) => Array.from(f))).toEqual(heard.frames.map((f) => Array.from(f)));
    const ym = formats.importYM(byName['Neon Harbour.ym'].bytes);
    expect(ym.frames.map((f) => Array.from(f))).toEqual(heard.frames.map((f) => Array.from(f)));
    expect([ym.clock, ym.loopFrame, ym.wrapped && ym.wrapped.method]).toEqual([1773400, heard.loopFrame, '-lh5-']);
    const vgm = formats.importVGM(byName['Neon Harbour.vgm'].bytes, { rate: frameRate('ZX128') });
    expect(vgm.frames.map((f) => Array.from(f))).toEqual(heard.frames.map((f) => Array.from(f)));
    expect([vgm.clock, vgm.loopFrame]).toEqual([1773400, heard.loopFrame]);
  });

  it('the PT3 reads back as the song', () => {
    const back = formats.importPT3(byName['Neon Harbour.pt3'].bytes);
    expect(back.ok).toBe(true);
    expect(back.song.positions).toEqual(s.positions);
  });

  it('the WAV is stereo at 44,100 a second, the song once through at the real frame rate', () => {
    const wav = byName['Neon Harbour.wav'].bytes;
    const view = new DataView(wav.buffer, wav.byteOffset);
    expect([view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true)]).toEqual([2, 44100, 16]);
    const samples = view.getUint32(40, true) / 4;
    expect(samples).toBe(Math.round(onceOf(heard) * 44100 / frameRate('ZX128')));
  });

  it('24 bits, and "loop once more and fade out" plays the loop a second time', () => {
    const more = model.makeFiles(s, { target: 'ZX128', files: ['wav'], wav: { bits: 24, loop: 'fade' } }, {});
    const wav = more.files[0].bytes;
    const view = new DataView(wav.buffer, wav.byteOffset);
    expect(view.getUint16(34, true)).toBe(24);
    const loopFrames = heard.frames.length - heard.loopFrame;
    expect(view.getUint32(40, true) / 6).toBe(Math.round((onceOf(heard) + loopFrames) * 44100 / frameRate('ZX128')));
  });

  // import-export.md 3 (Loop: Once), as ruled 3 December 2026: "Once" is one
  // time through to the end of the loop, never the looped part again: the
  // length Restore your work states (core.playingSeconds). "Loop once more
  // and fade out" adds the loop once. Lane check: a two-note song gave
  // 15.4 s against 7.7 s, where what sounds at the loop carries over it.
  it('for a song whose sound carries over the loop: Once is the song once through, and the fade adds the loop once', () => {
    const c = tune();
    c.patterns[0].channels['1A'][0] = null;
    c.patterns[0].channels['1A'][4] = { note: 60, sample: 0 };
    const h = sequenceSong(c);
    expect(h.loop.carried).toBe(true);
    const seconds = App.core.playingSeconds(c);
    const samplesOf = (loop) => {
      const wav = model.makeFiles(c, { target: 'ZX128', files: ['wav'], wav: { bits: 16, loop } }, {}).files[0].bytes;
      return new DataView(wav.buffer, wav.byteOffset).getUint32(40, true) / 4;
    };
    expect(samplesOf('once')).toBe(Math.round(h.loopFrame * 44100 / frameRate('ZX128')));
    expect(Math.abs(samplesOf('once') / 44100 - seconds) < 0.001).toBe(true);
    // The second copy of the loop is already in the frames: once more is the frames as they are.
    expect(samplesOf('fade')).toBe(Math.round(h.frames.length * 44100 / frameRate('ZX128')));
  });

  it('a Pentagon export is at the Pentagon\'s rate and clock', () => {
    const p = model.makeFiles(s, { target: 'PENTAGON', files: ['vgm', 'wav'], wav: { bits: 16, loop: 'once' } }, {});
    const pHeard = sequenceSong(model.songFor(s, 'PENTAGON'));
    const vgm = formats.importVGM(p.files[0].bytes, { rate: frameRate('PENTAGON') });
    expect(vgm.clock).toBe(1750000);
    expect(vgm.frames.map((f) => Array.from(f))).toEqual(pHeard.frames.map((f) => Array.from(f)));
    const wav = p.files[1].bytes;
    expect(new DataView(wav.buffer, wav.byteOffset).getUint32(40, true) / 4).toBe(Math.round(onceOf(pHeard) * 44100 / frameRate('PENTAGON')));
  });

  it('a file that cannot be made is reported, and the others are still made', () => {
    const r = refusing(() => model.makeFiles(tune(), { target: 'ZX128', files: ['pt3', 'psg'], wav: { bits: 16, loop: 'once' } }, {}));
    expect(r.files.map((f) => f.name)).toEqual(['Neon Harbour.pt3']);
    expect(r.errors.map((e) => e.name)).toEqual(['Neon Harbour.psg']);
  });
});

describe('saving what was made', () => {
  const { fakeBrowser, fakeHandle } = require('../../helpers/fakes.js');
  const adapterWith = async (script) => {
    const b = fakeBrowser(script || {});
    const adapter = await App.platform.createAdapter({ window: b.window, document: b.document, localStorage: null, now: () => 0 });
    return { b, adapter };
  };
  const one = { files: [{ id: 'pt3', name: 'Tune.pt3', bytes: Uint8Array.from([1, 2]) }], notes: [], errors: [] };
  const two = { files: [one.files[0], { id: 'wav', name: 'Tune.wav', bytes: Uint8Array.from([3]) }], notes: [], errors: [] };

  it('one file: the save dialog where there is one, and the status bar names it', async () => {
    const handle = fakeHandle('Tune.pt3');
    const { adapter } = await adapterWith({ savePicker: async () => handle });
    const r = await model.saveFiles(adapter, one, 'pro');
    expect(handle.written.length).toBe(1);
    expect(r).toEqual({ ok: true, text: 'Saved Tune.pt3.' });
  });

  it('one file with no save dialog: a download', async () => {
    const { b, adapter } = await adapterWith();
    const r = await model.saveFiles(adapter, one, 'pro');
    expect(b.script.downloaded.name).toBe('Tune.pt3');
    expect(r.text).toBe('Sent Tune.pt3 to your downloads.');
  });

  it('several files: one download each, and one sentence for them all', async () => {
    const { b, adapter } = await adapterWith({ savePicker: async () => { throw new Error('must not ask'); } });
    const r = await model.saveFiles(adapter, two, 'pro');
    expect(b.log.filter((e) => e.click === 'a').map((e) => e.download)).toEqual(['Tune.pt3', 'Tune.wav']);
    expect(r.text).toBe('2 files sent to your downloads.');
    expect((await model.saveFiles(adapter, two, 'simple')).text).toBe('Your files were downloaded. Look in your Downloads folder.');
  });

  // Chromium drops downloads that come faster than about ten a second
  // (measured 4 December 2026; DOWNLOAD_GAP in export-model.js).
  it('several downloads are started at least 200 ms apart, and the status bar counts those started', async () => {
    const { adapter } = await adapterWith();
    const at = [];
    const origin = Date.now();
    const files = [0, 1, 2].map((i) => ({ id: 'psg', name: 'T' + i + '.psg', bytes: Uint8Array.from([i]) }));
    const save = adapter.saveFile;
    adapter.saveFile = (name, bytes, o) => { at.push(Date.now() - origin); return save(name, bytes, o); };
    const r = await model.saveFiles(adapter, { files, notes: [], errors: [] }, 'pro');
    expect(at.length).toBe(3);
    expect(at[1] - at[0] >= 195 && at[2] - at[1] >= 195, JSON.stringify(at)).toBe(true);
    expect(r.text).toBe('3 files sent to your downloads.');
  });

  it('a download the browser refuses is said by name, and the others are counted', async () => {
    const { adapter } = await adapterWith();
    const save = adapter.saveFile;
    adapter.saveFile = (name, bytes, o) => (name === 'Tune.pt3' ? Promise.resolve({ ok: false, error: 'Refused.' }) : save(name, bytes, o));
    const r = await model.saveFiles(adapter, two, 'pro');
    expect(r.ok).toBe(false);
    expect(r.text).toBe('Couldn’t save Tune.pt3: refused. Nothing else was changed. Sent Tune.wav to your downloads.');
  });

  // Help text S.5: the reason Stems cannot be split is beside the Export
  // button in the ready check; the status bar does not say it again.
  it('stems a song cannot be split into are not said again in the status bar', async () => {
    const { adapter } = await adapterWith();
    const made = { files: two.files, notes: [], errors: [{ id: 'stems', name: 'Tune.wav', error: 'Stems per part need a song written in parts.', whole: true, known: true }] };
    expect((await model.saveFiles(adapter, made, 'pro')).text).toBe('2 files sent to your downloads.');
  });

  it('a cancelled save dialog says nothing', async () => {
    const { adapter } = await adapterWith({ savePicker: async () => { const e = new Error('no'); e.name = 'AbortError'; throw e; } });
    expect(await model.saveFiles(adapter, one, 'pro')).toEqual({ ok: false, cancelled: true, text: '' });
  });

  it('a file that could not be made is said first; WAV clipping is said after the files are saved', async () => {
    const { adapter } = await adapterWith();
    const failed = { files: [], notes: [], errors: [{ id: 'pt3', name: 'Tune.pt3', error: 'PT3 always plays 50 times a second.' }] };
    expect((await model.saveFiles(adapter, failed, 'pro')).text).toBe('Couldn’t save Tune.pt3: PT3 always plays 50 times a second. Nothing else was changed.');
    const clipped = { files: [two.files[1]], notes: [{ id: 'wav', name: 'Tune.wav', note: { id: 'clipped', values: { n: 7 } } }], errors: [] };
    expect((await model.saveFiles(adapter, clipped, 'pro')).text)
      .toBe('Sent Tune.wav to your downloads. 7 samples were louder than the file can hold and are held at full level.');
  });
});

describe('help text S.2 replaces the stand-ins', () => {
  it('each sentence by its own id, and no placeholder left', () => {
    const ids = ['export.go.one', 'export.saved.one', 'export.downloaded.one', 'export.cannot', 'export.load-failed',
      'pt3.export.tuning.one', 'wav.export.clipped.one', 'pt3.export.title-long', 'pt3.export.author-long', 'pt3.export.plain-letters',
      'ym.export.plain-letters'];
    for (const id of ids) {
      expect(App.ui.hasString(id), id).toBe(true);
      expect(App.ui.hasString('placeholder.' + id), id).toBe(false);
    }
    expect(t('export.cannot', { file: 'a.pt3', reason: 'No.' }, 'simple')).toBe('That file can’t be made. No.');
    expect(t('export.load-failed', { reason: 'x' }, 'simple')).toBe('Something went wrong getting ready to save. Try again.');
    expect(model.sentence('pt3', { id: 'title-long', values: { max: 32 } }, 'simple').text).toBe('The song’s name is too long for this file, so it is cut short.');
  });
});

describe('help text S.3: the .tap sentences', () => {
  it('each by its own id, and no placeholder left', () => {
    const ids = ['export.form.one', 'export.form.one-set', 'export.banks', 'export.loop-unsettled', 'export.too-long'];
    for (const id of ids) {
      expect(App.ui.hasString(id), id).toBe(true);
      expect(App.ui.hasString('placeholder.' + id), id).toBe(false);
    }
    expect(model.sentence('tap', { id: 'banks', values: { n: 4 } }, 'pro').text)
      .toBe('Fills 4 memory banks, so load it from the 128K menu (Tape Loader), not from 48 BASIC.');
    // The lines naming a form are retired (help text CB).
    for (const id of ['export.form.compact', 'export.form.stream', 'export.form.stream-cannot', 'export.form.stream-big', 'export.form.asked']) expect(App.ui.hasString(id), id).toBe(false);
  });

  it('numbers of four or more digits are written with commas, in every sentence', () => {
    expect(model.sentence('tap', { id: 'form-one', values: { n: 11787 } }, 'pro').text)
      .toMatch(/ one player: 11,787 bytes, the same in every export for this machine\.$/);
    expect(t('export.too-long', { song: 'Tune', n: 1234567, max: 81920 }))
      .toBe('Tune is too long for a 128K: it needs 1,234,567 bytes and 81,920 are free. Export PT3 or WAV instead, or shorten it.');
    expect(model.sentence('wav', { id: 'clipped', values: { n: 12000 } }, 'pro').text).toMatch(/^12,000 samples/);
    // Text values (a name, a rate already written out) are left as given.
    expect(t('export.too-long', { song: '2026', n: 5000, max: 4096 })).toMatch(/^2026 is too long .* 5,000 bytes and 4,096 are free/);
  });

  it('Simple view does not show which player is used, the banks or the loop; the size and a refusal it does', () => {
    for (const id of ['form-one', 'banks', 'loop-unsettled']) {
      expect(model.sentence('tap', { id, values: { n: 2, reason: 'x', form: 'mixed' } }, 'simple'), id).toBe(null);
    }
    expect(model.sentence('tap', { id: 'fits', values: { song: 2048, player: 1024 } }, 'simple').text).toBe('Fits · 2.0 KB song + 1.0 KB player');
    // "Player only" (game-export.md 2): the player alone; stand-ins until worded.
    expect(model.sentence('asm', { id: 'fits-player', values: { player: 1434 } }, 'pro').text).toBe('Fits · 1.4 KB player');
    expect(model.sentence('asm', { id: 'range-player', values: { from: 24576, to: 26009, wfrom: 26010, wto: 26100 } }, 'pro').text)
      .toBe('Player at 24,576 to 26,009; working memory at 26,010 to 26,100.');
  });
});

describe('help text S.4: why a song cannot be held, the reason words', () => {
  const cannot = (reason, detail) => ': ' + model.reasonWords(reason, detail, 'pro');
  it('the three worded reasons, by id: no English from the code', () => {
    for (const id of ['export.reason.parts', 'export.reason.note-range', 'export.reason.differs']) {
      expect(App.ui.hasString(id), id).toBe(true);
    }
    expect(cannot('note-range')).toBe(': a note is outside C-1 to B-8');
    expect(cannot('differs')).toBe(': part of it would not play exactly the same');
  });

  it('the thirteen rarer reasons are worded too (S.4), and no stand-in is left', () => {
    for (const id of ['chips', 'no-sounds', 'positions', 'sound-long', 'sound-offset', 'sound-tone', 'ornament-long', 'shape', 'noise', 'effect', 'sounds', 'ornaments', 'volumes']) {
      expect(App.ui.hasString('export.reason.' + id), id).toBe(true);
      expect(App.ui.hasString('placeholder.export.reason.' + id), id).toBe(false);
    }
    expect(cannot('shape')).toMatch(/: an envelope shape is not one of 1 to E$/);
    expect(cannot('noise')).toMatch(/: a noise value is outside 00 to 1F$/);
    expect(cannot('sound-tone', { n: 0 })).toMatch(/: instrument 01 moves the pitch further than the chip can$/);
  });

  it('instruments are named as the Pro grid shows them, from 01 in hex; ornaments by their grid digit', () => {
    expect(cannot('sound-long', { n: 0 })).toMatch(/: instrument 01 is longer than 64 lines$/);
    expect(cannot('sound-long', { n: 9 })).toMatch(/: instrument 0A is longer than 64 lines$/);
    expect(cannot('sound-offset', { n: 30 })).toMatch(/: instrument 1F moves the noise or envelope by more than 16 in one line$/);
    expect(cannot('ornament-long', { n: 1 })).toMatch(/: ornament 1 is longer than 255 steps$/);
    expect(cannot('ornament-long', { n: 12 })).toMatch(/: ornament C is longer than 255 steps$/);
  });

  // Retired with the switch (EXP-044; help text CB retires
  // export.form.stream-cannot): "the .tap ready check gives the reason by
  // id". The one player holds every song the app plays, extra parts too, so
  // no .tap says why another player was used. The reasons' own words are
  // still checked above while the compact reference keeps them.
});

describe('while a WAV is being made (export.making)', () => {
  const { fakeBrowser } = require('../../helpers/fakes.js');
  const adapter = () => App.platform.createAdapter({ ...(() => { const b = fakeBrowser({}); return { window: b.window, document: b.document }; })(), localStorage: null, now: () => 0 });

  it('the status bar says so first, and the page is given a moment to show it before the work starts', async () => {
    const said = [];
    let paused = 0;
    const r = await model.run(tune(), { target: 'ZX128', files: ['psg', 'wav'], wav: { bits: 16, loop: 'once' } }, {
      untitled: 'Untitled song', view: 'pro', adapter: await adapter(),
      tell: (text) => said.push([text, paused]),
      pause: () => { paused += 1; return Promise.resolve(); },
    });
    expect(said).toEqual([['Making Neon Harbour.wav…', 0], ['2 files sent to your downloads.', 1]]);
    expect(r.ok).toBe(true);
    expect(t('export.making', { file: 'x.wav' }, 'simple')).toBe('Making your file…');
  });

  it('without a WAV there is nothing to wait for: no sentence first', async () => {
    const said = [];
    await model.run(tune(), { target: 'ZX128', files: ['psg'], wav: { bits: 16, loop: 'once' } }, {
      untitled: 'Untitled song', view: 'pro', adapter: await adapter(), tell: (text) => said.push(text), pause: () => Promise.resolve(),
    });
    expect(said).toEqual(['Sent Neon Harbour.psg to your downloads.']);
  });
});

describe('several files at once: one folder where the browser has a folder dialog', () => {
  const { fakeBrowser, fakeFolder, abort } = require('../../helpers/fakes.js');
  const two = { target: 'ZX128', files: ['psg', 'wav'], wav: { bits: 16, loop: 'once' } };
  async function exportWith(script, choice) {
    const b = fakeBrowser(script);
    const adapter = await App.platform.createAdapter({ window: b.window, document: b.document, localStorage: null, now: () => 0 });
    const said = [];
    const order = [];
    const r = await model.run(tune(), choice || two, {
      untitled: 'Untitled song', view: 'pro', adapter,
      tell: (text) => { said.push(text); order.push('said'); },
      pause: () => { order.push('pause'); return Promise.resolve(); },
    });
    return { r, said, order, b };
  }

  it('the folder is asked for first, at the click, before anything is made; every file goes into it', async () => {
    const folder = fakeFolder('Music');
    const order = [];
    const x = await exportWith({ folderPicker: async () => { order.push('folder'); return folder; } });
    expect(order).toEqual(['folder']);
    expect(x.order).toEqual(['said', 'pause', 'said']);
    expect(Object.keys(folder.files)).toEqual(['Neon Harbour.psg', 'Neon Harbour.wav']);
    expect(x.b.log.filter((e) => e.click === 'a')).toEqual([]);
    expect(x.said).toEqual(['Making Neon Harbour.wav…', 'Saved 2 files to Music.']);
    expect(x.r.ok).toBe(true);
  });

  it('closing the folder dialog cancels the export: nothing is made or said', async () => {
    const x = await exportWith({ folderPicker: async () => { throw abort(); } });
    expect(x.r).toEqual({ ok: false, cancelled: true, text: '' });
    expect(x.said).toEqual([]);
    expect(x.b.log.filter((e) => e.click === 'a')).toEqual([]);
  });

  it('with no folder dialog, or one the browser refuses, or a write that fails, every file is a download', async () => {
    for (const script of [{}, { folderPicker: async () => { const e = new Error('no gesture'); e.name = 'SecurityError'; throw e; } },
      { folderPicker: async () => fakeFolder('Music', { refuseWrite: true }) }]) {
      const x = await exportWith(script);
      expect(x.b.log.filter((e) => e.click === 'a').map((e) => e.download)).toEqual(['Neon Harbour.psg', 'Neon Harbour.wav']);
      expect(x.said[x.said.length - 1]).toBe('2 files sent to your downloads.');
    }
  });

  it('one file never asks for a folder', async () => {
    let asked = false;
    await exportWith({ folderPicker: async () => { asked = true; return fakeFolder('Music'); } }, { target: 'ZX128', files: ['psg'], wav: { bits: 16, loop: 'once' } });
    expect(asked).toBe(false);
  });
});

describe('section numbers (help text S.2)', () => {
  it('the dialog numbers the sections it shows: "How will it be used?" is not shown in this step', () => {
    expect(model.sections()).toEqual([{ id: 'where', title: '1 · Where will it play?' }, { id: 'files', title: '2 · Files' }]);
    expect(t('export.use', { n: 2 })).toBe('2 · How will it be used?');
    expect(App.ui.hasString('placeholder.export.files')).toBe(false);
  });
});

describe('the words of the dialog', () => {
  it('help text K and S', () => {
    expect(t('export.coming')).toBe('Coming later');
    expect(t('export.go', { n: 2 })).toBe('Save 2 files');
    expect(t('export.done', { n: 2, folder: 'Music' }, 'simple')).toBe('Your files are saved.');
    expect(t('export.downloaded', { n: 2 })).toBe('2 files sent to your downloads.');
    expect(t('export.failed', { file: 'a.pt3', reason: 'no' })).toBe('Couldn’t save a.pt3: no. Nothing else was changed.');
  });
});

describe('game extras in the Export dialog (docs/design/game-extras.md, help text U)', () => {
  const withEvents = () => { const s = tune(); s.patterns[0].events = [{ row: 2, value: 7 }]; return s; };
  const asmOnly = (fade) => model.setAsm({ ...model.defaultChoice(), files: ['asm'] }, { fade });

  it('"Music volume and fade" is no choice: the one player always has it (EXP-044)', () => {
    expect(model.defaultChoice().asm.fade).toBe(undefined);
    expect(asmOnly(true).asm.fade).toBe(undefined);
    expect(model.cleanChoice({ ...model.defaultChoice(), asm: { ...ASM, fade: true, player: 'quickest' } }).asm).toEqual(ASM);
    const simple = model.readyCheck(tune(), asmOnly(true), 'simple').map((l) => l.text);
    expect(simple.some((x) => x.startsWith('Music volume and fade: in'))).toBe(false);
    expect(App.ui.hasString('export.game.fade')).toBe(false);
  });

  it('the ready check says which optional parts are in', () => {
    const lines = (song, fade) => model.readyCheck(song, asmOnly(fade), 'pro').map((l) => l.text);
    const fadeIn = '.asm: Music volume and fade: in. The game writes start + 12 and + 13 and reads + 14.';
    const eventsIn = '.asm: Event markers: in. The game can read them at start + 10 and + 11.';
    // The one complete player (EXP-044) always holds the music volume and
    // fade, ticked or not, so the line is always there (it followed the tick
    // on the compact player).
    expect(lines(tune(), false).filter((x) => x === fadeIn || x === eventsIn)).toEqual([fadeIn]);
    expect(lines(tune(), true).filter((x) => x === fadeIn || x === eventsIn)).toEqual([fadeIn]);
    expect(lines(withEvents(), false).filter((x) => x === fadeIn || x === eventsIn)).toEqual([eventsIn, fadeIn]);
    expect(lines(withEvents(), true).filter((x) => x === fadeIn || x === eventsIn)).toEqual([eventsIn, fadeIn]);
  });

  // Steady chip timing (EXP-006, help text CA, board desktop-220): an .asm
  // setting, off unless ticked; it sets the steady bit of the player and the
  // .asm header says on or off in the design's words.
  it('Steady chip timing is off unless ticked, sets the steady bit, and the .asm header and ready check say so', () => {
    const steady = (v) => model.setAsm({ ...model.defaultChoice(), files: ['asm'] }, { steady: v });
    expect(model.defaultChoice().asm.steady).toBe(false);
    expect(steady(true).asm.steady).toBe(true);
    expect(model.cleanChoice({ ...steady(true) }).asm.steady).toBe(true);
    expect(model.cleanChoice({ ...model.defaultChoice(), asm: { ...ASM, steady: 'yes' } }).asm.steady).toBe(false);
    const header = (made) => Buffer.from(made.files.find((f) => f.id === 'asm').bytes).toString('latin1').split('\n').filter((l) => /Steady chip timing/.test(l));
    const off = model.makeFiles(tune(), steady(false));
    const on = model.makeFiles(tune(), steady(true));
    expect(off.errors).toEqual([]);
    expect(on.errors).toEqual([]);
    expect(header(off)).toEqual(['; ' + t('asm.steady-off')]);
    expect(header(on)).toEqual(['; ' + t('asm.steady')]);
    // The bit is the player's own (bit 4 of the flags byte, mixed.js), and only that moves the frame.
    expect(on.game.steady).toBe(true);
    expect(off.game.steady).toBe(false);
    const lines = (c) => model.readyCheck(tune(), c, 'pro').map((l) => l.text);
    expect(lines(steady(true))).toContain('.asm: ' + t('export.game.steady-in'));
    expect(lines(steady(false)).some((x) => /Steady chip timing/.test(x))).toBe(false);
    expect(lines(steady(true))).toContain('.asm: ' + t('export.game.steady-in'));
    expect(model.readyCheck(tune(), steady(true), 'simple').map((l) => l.text).some((x) => /Steady chip timing/.test(x))).toBe(false);
  });

  it('the ready check says the one player once, and every line of a file starts with its ending (help text CB)', () => {
    const c = { ...model.defaultChoice(), files: ['tap', 'asm'] };
    const lines = model.readyCheck(tune(), c, 'pro').map((l) => l.text);
    expect(lines.filter((x) => /one player/.test(x)).length).toBe(1);
    expect(lines.filter((x) => /The tape adds/.test(x)).length).toBe(1);
    const fits = lines.filter((x) => /Fits/.test(x));
    expect(fits.map((x) => x.slice(0, 5))).toEqual(['.tap:', '.asm:']);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('"Player in read-only memory" is off unless ticked, and ticked it leaves the state out of the player code', () => {
    const rom = (v) => model.setAsm({ ...model.defaultChoice(), files: ['asm'] }, { romSafe: v });
    expect(model.defaultChoice().asm.romSafe).toBe(false);
    expect(rom(true).asm.romSafe).toBe(true);
    expect(model.cleanChoice({ ...rom(true) }).asm.romSafe).toBe(true);
    expect(model.cleanChoice({ ...model.defaultChoice(), asm: { ...ASM, romSafe: 'yes' } }).asm.romSafe).toBe(false);
    const made = model.makeFiles(withEvents(), rom(true));
    expect(made.errors).toEqual([]);
    expect(made.game.playerBuild.switches || []).not.toContain('SELFSTATE');
    expect(made.game.items || []).not.toContain('selfState');
    expect(App.ui.t('export.rom-safe')).toBe('Player in read-only memory');
  });

  it('the .asm and binary made carry the parts asked for', () => {
    const made = model.makeFiles(withEvents(), model.setAsm({ ...model.defaultChoice(), files: ['asm'] }, {}));
    expect(made.game.events).toBe(true);
    const text = new TextDecoder().decode(made.files.find((f) => f.id === 'asm').bytes);
    expect(text).toContain('; music_volume_now (start + 14, one byte): the music volume in use, 0 to 15.');
  });

  it('a file that cannot hold event markers says so, once, in either view; the .tap and .asm say nothing of it', () => {
    const notKept = 'This file cannot hold event markers. They are kept only in the .asm and binary.';
    const count = (song, files, view) => model.readyCheck(song, { ...model.defaultChoice(), files }, view).filter((l) => l.text === notKept).length;
    expect(count(withEvents(), ['pt3', 'psg', 'ym', 'vgm'], 'pro')).toBe(1);
    expect(count(withEvents(), ['ym'], 'simple')).toBe(1);
    expect(count(tune(), ['pt3', 'psg', 'ym', 'vgm'], 'pro')).toBe(0);
    expect(count(withEvents(), ['tap', 'asm'], 'pro')).toBe(0);
    // WAV is made only at the end; its sentences are said then.
    const made = model.makeFiles(withEvents(), { ...model.defaultChoice(), files: ['wav'] });
    expect(made.notes.filter((n) => n.note.id === 'events-not-kept').map((n) => n.id)).toEqual(['wav']);
  });
});

// ---- Stems (FMT-027, roadmap M4.24): a WAV per part or per chip channel.
describe('stems: a WAV for each part or each channel', () => {
  const stems = (c) => ({ target: 'ZX128', files: ['stems'], wav: { bits: 16, loop: 'once' }, ...c });
  // A song of parts (Simple view): the Tune and the Bass.
  function parts() {
    const p = tune();
    App.core.positionCells(p.patterns[0]).forEach((ch) => ch.fill(null));
    p.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }], bass: [{ row: 0, length: 8, note: 40 }] };
    return p;
  }

  it('by part to start; Per channel is kept through every other change, and anything else is by part', () => {
    expect(model.defaultChoice().stems).toBe(undefined);
    const c = model.setStems(model.defaultChoice(), 'channel');
    expect(c.stems).toBe('channel');
    expect(model.setWav(model.toggleFile(model.forTarget(c, 'PC'), 'wav', false), { bits: 24 }).stems).toBe('channel');
    expect(model.setStems(c, 'part').stems).toBe(undefined);
    expect(model.cleanChoice({ ...c, stems: 'nonsense' }).stems).toBe(undefined);
  });

  it('per channel: {song}-a.wav, -b and -c, at the bits chosen, each as long as the whole WAV', () => {
    const made = model.makeFiles(tune(), stems({ stems: 'channel', wav: { bits: 24, loop: 'once' } }), {});
    expect(made.errors).toEqual([]);
    expect(made.files.map((f) => [f.id, f.name])).toEqual([['stems', 'Neon Harbour-a.wav'], ['stems', 'Neon Harbour-b.wav'], ['stems', 'Neon Harbour-c.wav']]);
    const whole = model.makeFiles(tune(), stems({ files: ['wav'], wav: { bits: 24, loop: 'once' } }), {}).files[0].bytes;
    for (const f of made.files) {
      const v = new DataView(f.bytes.buffer, f.bytes.byteOffset);
      expect(v.getUint16(34, true)).toBe(24);
      expect(f.bytes.length).toBe(whole.length);
    }
  });

  it('per part: one file for each part heard, {song}-tune.wav and so on', () => {
    const made = model.makeFiles(parts(), stems({}), {});
    expect(made.errors).toEqual([]);
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour-tune.wav', 'Neon Harbour-bass.wav']);
  });

  it('per part, a song of cells is refused with the reason', () => {
    const made = model.makeFiles(tune(), stems({}), {});
    expect(made.files).toEqual([]);
    expect(made.errors[0].error).toBe(t('export.stems.no-parts'));
  });

  it('Simple view makes stems per part: it has no Per channel choice', () => {
    expect(model.forView(stems({ stems: 'channel' }), 'simple').stems).toBe(undefined);
    expect(model.forView(stems({ stems: 'channel' }), 'pro').stems).toBe('channel');
  });

  it('like WAV, stems are made on Export, not in the ready check; several files are counted', () => {
    expect(model.readyCheck(parts(), stems({}), 'pro').filter((l) => !l.reason && !/PT3|.xay/.test(l.text)).length).toBe(1);
    expect(model.fileCount(stems({})) > 1).toBe(true);
  });

  it('the Export button counts only the stems that will be written: one a part heard, three a chip by channel, none refused', () => {
    // The Tune and the Bass are heard: two files, not four.
    expect(model.fileCount(stems({}), parts())).toBe(2);
    expect(model.fileCount(stems({ files: ['stems', 'pt3'] }), parts())).toBe(3);
    // Per channel: always the three channels.
    expect(model.fileCount(stems({ stems: 'channel' }), parts())).toBe(3);
    expect(model.fileCount(stems({ stems: 'channel' }), tune())).toBe(3);
    // A song of cells has no parts to split: no stem is written.
    expect(model.fileCount(stems({}), tune())).toBe(0);
    expect(model.fileCount(stems({ files: ['stems', 'wav'] }), tune())).toBe(1);
    // One part heard: one file.
    const one = parts();
    delete one.patterns[0].parts.bass;
    expect(model.fileCount(stems({}), one)).toBe(1);
  });

  it('stems that cannot be made by part say why in the ready check, before Export', () => {
    const lines = model.readyCheck(tune(), stems({}), 'pro');
    expect(lines.map((l) => l.text)).toContain(t('export.stems.no-parts'));
    expect(lines.find((l) => l.text === t('export.stems.no-parts')).amber).toBe(true);
    // A song of parts gives no such line.
    expect(model.readyCheck(parts(), stems({}), 'pro').filter((l) => !l.reason && !/PT3|.xay/.test(l.text)).length).toBe(1);
  });
});

describe('the ready check: buzz notes past the tuning limit', () => {
  // A saw buzz: C2 in tune; C4 a whole-number period 33 cents flat, so
  // that note plays the sound's Lite version, and the ready check says so
  // in one line, not amber (the export is not held up).
  const SAW = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'D' } };
  const song = (note) => {
    const s = tune();
    s.patterns[0].parts = { tune: [{ row: 0, length: 2, note }] };
    s.partSounds = { tune: { id: 'test-saw', name: 'Saw', sound: SAW } };
    return s;
  };
  const LINE = 'Notes this high play without the buzz, so they stay in tune.';
  it('says so once when a note plays its Lite for the tuning limit', () => {
    ['pro', 'simple'].forEach((view) => {
      const lines = model.readyCheck(song(60), model.cleanChoice({ target: 'ZX128', files: ['psg'] }), view);
      expect(lines.filter((l) => l.text === LINE)).toEqual([{ text: LINE, amber: false }]);
    });
  });
  it('says nothing when every buzz note is in tune', () => {
    const lines = model.readyCheck(song(36), model.cleanChoice({ target: 'ZX128', files: ['psg'] }), 'pro');
    expect(lines.some((l) => l.text === LINE)).toBe(false);
  });
});
