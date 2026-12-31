// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-006, EXP-002, EXP-008, NFR-005. The .asm tile and its details
// row in the Export dialog's workings (docs/design/game-export.md sections
// 2, 5 and 6; wording from help text S.5): the .asm and its binary made at
// the address chosen, the address checks that hold the export back, the
// player choice, and the ready check's lines.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/export-model.js');
for (const f of ['src/formats/stream.js', 'src/formats/compact.js', 'src/players/index.js', 'src/players/game-bin.js',
  'src/players/game-asm.js', 'src/formats/game.js', 'src/ui/strings-export-en.js']) load(f);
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

// A song far too long for one block: many patterns of notes that never repeat.
function huge(count) {
  const s = createSong({ title: 'Long Road', rows: 64, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  let seed = 7;
  // The generator multiplied exactly (Math.imul) and read from its high
  // bits. Before, the product passed 2 ** 53 and lost its low bits, and the
  // low bits it read repeat every 16 values: the one complete player
  // (EXP-044) packs repeats, so that song took 18.5 KB there and fitted one
  // block. Now nothing repeats and the song is too big for one block.
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 16) % n; };
  s.patterns = [];
  s.positions = [];
  for (let p = 0; p < (count || 160); p++) {   // 160 (was 120): too big even from 16,384, the lowest address since 15.10.1
    const channels = [0, 1, 2].map(() => Array.from({ length: 64 }, () => ({ note: 36 + rnd(48), sample: 0, volume: 1 + rnd(15) })));
    s.patterns.push({ rows: 64, channels: App.core.songChips.cellsFrom(channels) });
    s.positions.push(p);
  }
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

const asm = (changes, files) => model.setAsm({ ...model.defaultChoice('ZX128'), files: files || ['asm'], own: true }, changes || {});
const texts = (song, choice, view) => model.readyCheck(song, choice, view || 'pro').map((l) => l.text);

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the .asm tile and its details row (section 2)', () => {
  it('starts with a binary, address 32,768, the working memory after the block, prefix music_ and the smallest player', () => {
    // Since M5.11 also the song address (empty: straight after the player), what to export and who the player is for (game-export.md 2),
    // and the memory bank with the part in main memory (help text AO); and the player for read-only memory, off.
    expect(model.defaultChoice().asm).toEqual({ binary: true, address: '32768', work: '', prefix: 'music_', player: 'smallest', fade: false,
      songAddress: '', what: 'both', playerFor: 'song', bank: 'none', stubAddress: '32768', romSafe: false });
  });

  it('is offered for the 128K and Pentagon, not for PC', () => {
    expect(model.usable('asm', 'ZX128')).toBe(true);
    expect(model.usable('asm', 'PENTAGON')).toBe(true);
    expect(model.usable('asm', 'PC')).toBe(false);
  });

  it('makes {name}.asm and {name}.bin, and only the .asm without the binary; the count says so', () => {
    const made = model.makeFiles(tune(), asm());
    expect(made.errors).toEqual([]);
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour.asm', 'Neon Harbour-128k.bin']);
    expect(model.fileCount(asm())).toBe(2);
    const one = model.makeFiles(tune(), asm({ binary: false }));
    expect(one.files.map((f) => f.name)).toEqual(['Neon Harbour.asm']);
    expect(model.fileCount(asm({ binary: false }))).toBe(1);
    expect(model.fileCount(asm({}, ['asm', 'tap', 'wav']))).toBe(4);
  });

  it('the details are remembered with the choice, and anything unknown is put right', () => {
    const c = model.cleanChoice({ target: 'ZX128', files: ['asm'], asm: { binary: false, address: '#9000', work: '#C000', prefix: 'tune', player: 'quickest' } });
    expect(c.asm).toEqual({ binary: false, address: '#9000', work: '#C000', prefix: 'tune', player: 'quickest', fade: false,
      songAddress: '', what: 'both', playerFor: 'song', bank: 'none', stubAddress: '32768', romSafe: false });
    expect(model.cleanChoice({ target: 'ZX128', files: ['asm'], asm: { player: 'fastest', binary: 'yes', address: 5, what: 'all', playerFor: 'me' } }).asm)
      .toEqual({ binary: true, address: '32768', work: '', prefix: 'music_', player: 'smallest', fade: false, songAddress: '', what: 'both', playerFor: 'song', bank: 'none', stubAddress: '32768', romSafe: false });
  });
});

describe('the binary at the address chosen (section 5)', () => {
  for (const typed of ['32768', '#8000', '$8000', '0x8000']) {
    it(`"${typed}" puts the three jumps at 32,768`, () => {
      const made = model.makeFiles(tune(), asm({ address: typed }));
      const bin = made.files.find((f) => f.id === 'bin').bytes;
      expect(bin[0]).toBe(0xc3);
      const target = bin[1] | (bin[2] << 8);
      expect(target).toBeGreaterThan(32768 + 9);
      expect(target).toBeLessThan(32768 + bin.length);
    });
  }

  it('another address moves the jumps with it, and the .asm is the same text', () => {
    const a = model.makeFiles(tune(), asm({ address: '40000' }));
    const b = model.makeFiles(tune(), asm({ address: '32768' }));
    const ja = a.files[1].bytes[1] | (a.files[1].bytes[2] << 8);
    const jb = b.files[1].bytes[1] | (b.files[1].bytes[2] << 8);
    expect(ja - jb).toBe(40000 - 32768);
    // The .asm has no ORG: only the working memory it names follows the address.
    const strip = (x) => new TextDecoder().decode(x.files[0].bytes).replace(/^music_work EQU \d+$/m, '').replace(/^; .*$/gm, '');
    expect(strip(a)).toBe(strip(b));
  });
});

describe('the address checks hold the export back (section 5, help text S.5)', () => {
  const blocked = (song, changes) => {
    const lines = model.readyCheck(song, asm(changes), 'pro');
    const b = lines.filter((l) => l.blocking);
    expect(b.length, JSON.stringify(lines)).toBe(1);
    expect(b[0].amber).toBe(true);
    expect(model.makeFiles(song, asm(changes)).files).toEqual([]);
    return b[0].text;
  };

  // These were "below 24,576" (too-low) and "past 61,440". Since 15.10.1
  // (D0k, 25 November 2026) any RAM address is allowed: only the ROM below
  // 16,384 and running past 65,535 are refused; the rest are amber warnings.
  it('in the ROM, below 16,384', () => {
    expect(blocked(tune(), { address: '16383' })).toBe(t('export.game.rom'));
    expect(t('export.game.rom')).toBe('That address is in the ROM, below 16,384. Choose 16,384 or higher.');
    expect(blocked(tune(), { address: '32768', songAddress: '100' })).toBe(t('export.game.rom'));
  });

  it('running past 65,535', () => {
    expect(blocked(tune(), { address: '65400' })).toBe(t('export.game.past-end'));
    // #F400: with repeated bars stored once (EXP-008, 2 December 2026) the
    // song and its working memory fit at #F000, ending at 65,512.
    expect(blocked(App.formats.importPT3(require('node:fs').readFileSync('tests/golden/pt3/moonlight.pt3')).song, { address: '#F400' }))
      .toBe(t('export.game.past-end'));
  });

  // The second case was the working memory at #8100 over a block at 32,768.
  // Since M5.9 the player is trimmed to the song and this block ends below
  // #8100, so the overlap is shown with the working memory just below a
  // block that starts inside it.
  it('a working memory over the player or the song', () => {
    expect(blocked(tune(), { address: '32768', work: '32768' })).toBe(t('export.game.overlap'));
    expect(blocked(tune(), { address: '32770', work: '32768' })).toBe(t('export.game.overlap'));
  });

  it('a working memory below the block, clear of it, is fine', () => {
    const choice = asm({ address: '40000', work: '#8000' });
    const lines = model.readyCheck(tune(), choice, 'pro');
    expect(lines.some((l) => l.blocking)).toBe(false);
    const g = App.formats.buildGame(tune(), { target: 'ZX128', address: 40000, work: 32768 });
    expect(lines.map((l) => l.text)).toContain(t('export.game.range', { from: 40000, to: g.end - 1, wfrom: 32768, wto: 32768 + g.workSize - 1 }));
  });

  it('any working memory address is taken, odd ones too, for either form (compact-player-spec.md 15.10.3)', () => {
    for (const form of ['compact', 'stream']) {
      const lines = model.readyCheck(tune(), { ...asm({ work: '48001' }), form }, 'pro');
      expect(lines.filter((l) => l.blocking), form).toEqual([]);
      const made = model.makeFiles(tune(), { ...asm({ work: '48001' }), form });
      expect(made.files.length, form).toBeGreaterThan(0);
      expect(made.game.work, form).toBe(48001);
    }
  });

  it('a song too big for one block', () => {
    // At 16,384, the lowest address there is now (it was 24,576, with 40,960 free).
    const text = blocked(huge(), { address: '16384' });
    expect(text).toMatch(/^Long Road is too big for one block in a game: it needs [\d,]+ bytes and 49,152 are free\. Save a \.tap instead, or shorten it\.$/);
    // Both ways the one player refuses: song data past 64 KB (160 patterns,
    // the player and the data counted) and a block and working memory past
    // the top of memory (100 patterns, under 64 KB of data).
    const need = (text) => Number(text.match(/needs ([\d,]+) bytes/)[1].replace(/,/g, ''));
    expect(need(text)).toBeGreaterThan(65536);
    const less = blocked(huge(100), { address: '16384' });
    expect(less).toMatch(/^Long Road is too big for one block in a game: it needs [\d,]+ bytes and 49,152 are free\. Save a \.tap instead, or shorten it\.$/);
    expect(need(less)).toBeGreaterThan(49152);
    expect(need(less)).toBeLessThan(65536);
  });

  // One packing way too big for one block is that way failing, not the
  // song (game-export.md section 5): the one player tries the other ways
  // and refuses only when every way fails, with the least any way needs.
  it('a packing way past 64 KB is skipped: 108 patterns builds, and its refusal from 16,384 counts what the song needs', () => {
    const song = huge(108);
    // At 108 patterns the raw tones on each channel's own sub-stream need
    // 66,088 bytes of data, the smallest way 54,877 (measured 31 December 2026).
    const made = App.formats.buildMixed(song, { target: 'ZX128', origin: 32768, work: 0xc000, events: true });
    expect(made.ok).toBe(true);
    expect(made.packed.data.length).toBe(54877);
    // Raw tones on each channel's own sub-stream was the way skipped; raw
    // tones across channels (62,226 bytes) was still tried.
    expect(made.tries.some((x) => !x.notePart && !x.across)).toBe(false);
    expect(made.tries.some((x) => !x.notePart && x.across)).toBe(true);
    const need = (text) => Number(text.match(/needs ([\d,]+) bytes/)[1].replace(/,/g, ''));
    const text = blocked(song, { address: '16384' });
    expect(text).toMatch(/^Long Road is too big for one block in a game: it needs [\d,]+ bytes and 49,152 are free\. Save a \.tap instead, or shorten it\.$/);
    expect(need(text)).toBeGreaterThan(49152);
    expect(need(text)).toBeLessThan(65536);
  });

  it('a song whose raw tones pass 64 KB but whose note part fits 49,152 bytes exports from 16,384', () => {
    // One phrase of 10 blocks played at 12 pitches: the note part plays it
    // as calls at a pitch, raw tones cannot, so the worst way is far over
    // 1.4 times the smallest and passes 64 KB while the smallest fits.
    const s = createSong({ title: 'Long Road', rows: 64, speed: 3 });
    s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
    let seed = 11;
    const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 16) % n; };
    const phrase = Array.from({ length: 10 }, () => [0, 1, 2].map(() => Array.from({ length: 64 }, () => ({ note: 36 + rnd(36), volume: 1 + rnd(15) }))));
    s.patterns = [];
    s.positions = [];
    for (let k = 0; k < 12; k++) {
      for (const block of phrase) {
        const channels = block.map((ch) => ch.map((c) => ({ note: c.note + k, sample: 0, volume: c.volume })));
        s.positions.push(s.patterns.length);
        s.patterns.push({ rows: 64, channels: App.core.songChips.cellsFrom(channels) });
      }
    }
    require('../../helpers/song-held.js').held(global.App.core, s);
    const made = App.formats.buildMixed(s, { target: 'ZX128', origin: 32768, work: 0xc000, events: true });
    expect(made.ok).toBe(true);
    const sizes = made.tries.map((x) => x.file);
    expect(Math.min(...sizes)).toBeLessThan(47000);
    // The raw-tone ways were tried and failed: none of them is in the list.
    expect(made.tries.every((x) => x.notePart)).toBe(true);
    const lines = model.readyCheck(s, asm({ address: '16384' }), 'pro');
    expect(lines.filter((l) => l.blocking), JSON.stringify(lines)).toEqual([]);
    const files = model.makeFiles(s, asm({ address: '16384' })).files;
    expect(files.length).toBeGreaterThan(0);
  });

  it('an address, working memory or prefix that cannot be read', () => {
    expect(blocked(tune(), { address: 'eighty' })).toBe(t('export.game.address-help'));
    expect(blocked(tune(), { work: 'lots' })).toBe(t('export.game.work-help'));
    expect(blocked(tune(), { prefix: '9lives' })).toBe(t('export.game.prefix-help'));
    expect(blocked(tune(), { prefix: 'much_too_long' })).toBe(t('export.game.prefix-help'));
  });
});

describe('help text S.5, final: the game export sentences by their own ids', () => {
  const WORDS = {
    'export.game.time': 'The slowest frame takes {p}% of a frame.',
    'export.game.address-help': 'Type the address as a number, such as 32768 or #8000.',
    'export.game.work-help': 'Any address, such as 48384 or #BD00. A multiple of 256 makes the player a little smaller. Leave it empty and the smallest place is chosen.',
    'export.game.prefix-help': 'A label prefix is 1 to 8 letters, digits or _, starting with a letter.',
    'export.game.quickest-fallback': 'The quickest player does not fit, so the {form} player is used.',
    'asm.song': 'Song: {song}',
    'asm.machine': 'Made for the {machine}: {rate} frames a second, sound chip at {clock} Hz.',
    'asm.start': '{label} (start + 0): call once before playing. Sets the song to the beginning and silences the chip.',
    'asm.play': '{label} (start + 3): call once every frame, from the interrupt routine or after HALT.',
    'asm.stop': '{label} (start + 6): silences the chip. Play can carry on afterwards.',
    'asm.finished': '{label} (start + 9, one byte): 0 while playing, not 0 after a song with no loop has ended.',
    'asm.registers': 'Play changes AF, BC, DE and HL only, and uses at most {n} bytes of stack.',
    'asm.work': 'Working memory: {n} bytes from {label}, outside this block.',
    'asm.size': 'Size: {n} bytes, player and song.',
    'asm.slowest': 'Slowest frame: {p}% of a frame.',
    'asm.work-change': 'To move the working memory, change this to any address clear of the player and the song.',
  };
  it('each worded as in help text S.5, and no stand-in id left', () => {
    for (const [id, words] of Object.entries(WORDS)) {
      expect(t(id), id).toBe(words);
      expect(App.ui.hasString('placeholder.' + id), id).toBe(false);
    }
    const { readFileSync } = require('node:fs');
    for (const f of ['src/formats/game.js', 'src/ui/export-model.js', 'src/ui/strings-export-en.js']) {
      expect(readFileSync(f, 'utf8').match(/placeholder\.(asm|export\.game)\./g), f).toBe(null);
    }
  });
});

describe('the ready check with .asm ticked (sections 5 and 6)', () => {
  it('says the size, where the block and the working memory go, how to call it, the player and the slowest frame', () => {
    const song = tune();
    const made = model.makeFiles(song, asm());
    const bin = made.files[1].bytes;
    const lines = texts(song, asm());
    const g = App.formats.buildGame(song, { target: 'ZX128' });
    // Straight after the block for the one complete player (EXP-044), as
    // for the stream form before (any byte); the next multiple of 256 was
    // the compact form's (compact-player-spec.md 15.10.3).
    expect(g.form).toBe('mixed');
    const work = 32768 + bin.length;
    expect(g.work).toBe(work);
    expect(lines).toContain(t('export.game.range', { from: 32768, to: 32768 + bin.length - 1, wfrom: work, wto: work + g.workSize - 1 }));
    expect(lines).toContain('Call music_start once, then music_play once every frame. music_stop silences it.');
    expect(lines.some((l) => /^Fits · /.test(l))).toBe(true);
    expect(lines.some((l) => /^The slowest frame takes \d+\.\d% of a frame\.$/.test(l))).toBe(true);
    // The one player's line (help text CB), with its size.
    expect(lines).toContain(t('export.form.one', { n: g.playerBuild.size.toLocaleString('en-GB') }));
    // Numbers of four or more digits with commas.
    expect(lines.join(' ')).toMatch(/32,768 to /);
  });

  it('the prefix typed names the entry points', () => {
    expect(texts(tune(), asm({ prefix: 'tune' }))).toContain('Call tunestart once, then tuneplay once every frame. tunestop silences it.');
  });

  // Retired with the switch (EXP-044; D0k's decision of 30 December 2026
  // removes the Smallest / Quickest choice, help text CB retires the lines
  // naming a form): "Quickest uses the stream player, as asked". Every .asm
  // plays the one complete player; no choice picks the stream player.

  // Retired for the same reason: "Quickest falls back to the quickest player
  // that fits when the stream will not, and says so (section 9)". There is
  // no quickest player to fall back from.

  // Retired for the same reason: "a fallback to the full compact player
  // names it compact (help text T)". No export falls back to a compact
  // player.

  it('in Simple view the details row is not used: the defaults are (section 9)', () => {
    const odd = asm({ address: '40000', work: '#F000', prefix: 'tune', player: 'quickest', binary: false });
    const lines = texts(tune(), odd, 'simple');
    expect(lines.some((l) => /^Player and song at 32,768 to /.test(l))).toBe(true);
    expect(lines.some((l) => /^Call music_start/.test(l))).toBe(true);
    expect(model.fileCount(model.forView(odd, 'simple'))).toBe(2);
    expect(model.forView(odd, 'simple').asm).toEqual(model.defaultChoice('ZX128').asm);
    expect(model.forView(odd, 'pro')).toEqual(odd);
  });

  it('with the working memory left empty, the ready check tells the address it will use (section 9)', () => {
    const seen = {};
    model.readyCheck(tune(), asm(), 'pro', { report: seen });
    const r = App.formats.buildGame(tune(), { target: 'ZX128', address: 32768 });
    expect(seen.asmWork).toBe(r.work);
    const typed = {};
    model.readyCheck(tune(), asm({ work: '#F000' }), 'pro', { report: typed });
    expect(typed.asmWork).toBe(0xf000);
    // 16,384 was refused before 15.10.1; the ROM below it still is.
    const none = {};
    model.readyCheck(tune(), asm({ address: '16383' }), 'pro', { report: none });
    expect(none.asmWork).toBe(null);
  });

  it('in Simple view the player lines are left out, as for .tap', () => {
    const lines = texts(tune(), asm(), 'simple');
    expect(lines.some((l) => /^Uses the /.test(l))).toBe(false);
    expect(lines.some((l) => /^Call music_start/.test(l))).toBe(true);
  });

  it('above 15% of a frame: the amber warning, and the export still allowed (a guideline, NFR-005)', () => {
    const line = model.sentence('asm', { id: 'slow', values: { p: '16.2' } }, 'pro');
    expect(line).toEqual({ text: 'The player can take 16.2% of a frame, more than the 15% a game usually allows. Choose "Quickest" if your game needs the time.', amber: true });
    expect(line.blocking).toBe(undefined);
  });
});

describe('the bank build in the .asm details row (help text AO)', () => {
  it('Memory bank starts at None, with the part in main memory at 32,768; anything unknown is put right', () => {
    const d = model.defaultChoice().asm;
    expect([d.bank, d.stubAddress]).toEqual(['none', '32768']);
    const c = model.cleanChoice({ target: 'ZX128', files: ['asm'], asm: { bank: '7', stubAddress: 5 } });
    expect([c.asm.bank, c.asm.stubAddress]).toEqual(['none', '32768']);
    expect(model.cleanChoice({ target: 'ZX128', files: ['asm'], asm: { bank: '6', stubAddress: '#7000' } }).asm.bank).toBe('6');
  });

  it('choosing bank 4 or 6 moves an Address left at 32,768 to 49,152, and None moves it back', () => {
    const four = asm({ bank: '4' });
    expect(four.asm.address).toBe('49152');
    expect(model.setAsm(four, { bank: 'none' }).asm.address).toBe('32768');
    const typed = model.setAsm(asm({ address: '50000' }), { bank: '6' });
    expect(typed.asm.address).toBe('50000');
    expect(model.setAsm(typed, { bank: 'none' }).asm.address).toBe('50000');
  });

  it('makes {song}-main and {song}-bank{n}, each .asm and .bin; the count says so', () => {
    const made = model.makeFiles(tune(), asm({ bank: '4' }));
    expect(made.errors).toEqual([]);
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour-main.asm', 'Neon Harbour-main-128k.bin', 'Neon Harbour-bank4.asm', 'Neon Harbour-bank4-128k.bin']);
    expect(model.fileCount(asm({ bank: '4' }))).toBe(4);
    const noBin = model.makeFiles(tune(), asm({ bank: '6', binary: false }));
    expect(noBin.files.map((f) => f.name)).toEqual(['Neon Harbour-main.asm', 'Neon Harbour-bank6.asm']);
    expect(model.fileCount(asm({ bank: '6', binary: false }))).toBe(2);
    // The part in main memory where it is asked for.
    const at = model.makeFiles(tune(), asm({ bank: '4', stubAddress: '30000' }));
    expect(at.game.stub.address).toBe(30000);
    expect(at.game.entries.play).toBe(30003);
    // Song data only has no bank.
    expect(model.makeFiles(tune(), asm({ bank: '4', what: 'data' })).files.map((f) => f.name)).toEqual(['Neon Harbour-song.asm', 'Neon Harbour-song-128k.bin']);
  });

  it('the ready check says how much main memory it frees', () => {
    const made = model.makeFiles(tune(), asm({ bank: '4' }));
    const g = made.game;
    const n = g.bytes + g.workEnd - g.work - g.stub.size;
    expect(texts(tune(), asm({ bank: '4' }))).toContain(t('export.bank.frees', { bytes: n.toLocaleString('en-GB') }));
  });

  it('what cannot be placed is said in AO\'s words and holds the export back', () => {
    const lines = (c) => model.readyCheck(tune(), c, 'pro');
    const range = lines(asm({ bank: '4', address: '40000' })).find((l) => l.text === t('bank-range'));
    expect(!!(range && range.amber && range.blocking)).toBe(true);
    const stub = lines(asm({ bank: '4', stubAddress: '49150' })).find((l) => l.text === t('bank-stub-range'));
    expect(!!(stub && stub.blocking)).toBe(true);
    const unread = lines(asm({ bank: '4', stubAddress: 'here' })).find((l) => l.text === t('export.game.address-help'));
    expect(!!(unread && unread.blocking)).toBe(true);
  });

  it('in Simple view the bank is not used: the defaults are', () => {
    expect(model.forView(asm({ bank: '4' }), 'simple').asm.bank).toBe('none');
  });
});
