// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-004, EXP-005, LIC-005. Exports may embed only our 0BSD player binaries, and nothing else.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pt3 } = require('../helpers/golden-songs.js');

const manifestPath = 'src/players/players.json';
const hasPlayers = existsSync(manifestPath);

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe.skipIf(!hasPlayers)('player manifest (active from M5)', () => {
  const manifest = hasPlayers ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { players: [] };

  it('every player declares 0BSD and lists its sources', () => {
    for (const p of manifest.players) {
      expect(p.licence).toBe('0BSD');
      expect(p.sources.length).toBeGreaterThan(0);
      for (const s of p.sources) {
        const head = readFileSync(join('src/players', s), 'utf8').slice(0, 300);
        expect(head).toMatch(/SPDX-License-Identifier:\s*0BSD/);
      }
    }
  });

  it('every player has a clean-room spec and log entry', () => {
    const log = existsSync('docs/specs/CLEAN_ROOM_LOG.md') ? readFileSync('docs/specs/CLEAN_ROOM_LOG.md', 'utf8') : '';
    for (const p of manifest.players) {
      expect(existsSync(join('docs/specs', p.spec))).toBe(true);
      expect(log).toContain(p.name);
    }
  });
});

describe.skipIf(!hasPlayers)('exported files (active from M5)', () => {
  it('contain no licence text, URLs or watermark strings', async () => {
    for (const f of ['src/formats/stream.js', 'src/formats/compact.js', 'src/players/index.js', 'src/players/stream-bin.js',
      'src/players/compact-bin.js', 'src/players/compact-lite-bin.js', 'src/players/banks-bin.js', 'src/formats/spectrum.js']) load(f);
    const { exportTap } = load('src/formats/tap.js').formats;
    const { createSong } = load('src/core/song.js').core;
    for (const target of ['ZX128', 'PENTAGON']) {
      const { bytes } = exportTap(createSong({ title: 'x' }), { target });
      const text = new TextDecoder('latin1').decode(bytes);
      for (const s of ['GPL', 'License', 'Licence', 'http', 'Copyright', '(c)']) expect(text).not.toContain(s);
    }
  });

  // The .tzx (FMT-028, tape-files-spec.md 2.3): the .tap's blocks and the
  // format's own header, nothing else; no name of ours.
  it('a .tzx of the .tap: only the format header and the tape, no licence text or product name', () => {
    const App = load('src/formats/tape.js');
    const name = App.identity.name;
    for (const target of ['ZX128', 'PENTAGON']) {
      const tap = App.formats.exportTap(App.core.createSong({ title: 'x' }), { target, name: 'x' }).bytes;
      const tzx = App.formats.tzxFromTap(tap);
      expect(tzx.length).toBe(10 + tap.length + 3 * App.formats.tapeBlocks(tap).length);
      const text = new TextDecoder('latin1').decode(tzx);
      for (const s of ['GPL', 'BSD', 'License', 'Licence', 'http', 'www.', 'Copyright', '(c)', name]) expect(text, s).not.toContain(s);
    }
  });

  // Every player a .tap can carry: the stream player, the full and lite
  // compact players, and the bank loader with a stream in memory banks. The
  // whole file holds no licence text, product name or watermark, and its
  // code block is our player and the song's data, nothing else; the bank
  // blocks are the stream's segments.
  it('a .tap with each player and with memory banks: no licence text, product name or watermark; only our player and the data', () => {
    for (const f of ['src/ui/strings.js', 'src/identity.js', 'src/formats/pt3.js', 'src/formats/stream.js', 'src/formats/compact.js',
      'src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js', 'src/players/compact-lite-bin.js',
      'src/players/banks-bin.js', 'src/formats/spectrum.js']) load(f);
    const App = load('src/formats/tap.js');
    const z80 = require('../helpers/z80-harness.js');
    const { readFileSync } = require('node:fs');
    const name = App.identity.name;
        const fixture = (file) => require('../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/' + file + '.song.json', 'utf8')));
    // A stream long enough for memory banks: notes that never repeat.
    const long = App.core.createSong({ title: 'x', rows: 64, speed: 1 });
    let seed = 3;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let p = 1; p < 40; p++) long.patterns.push(JSON.parse(JSON.stringify(long.patterns[0])));
    long.positions = Array.from({ length: 40 }, (_, i) => i);
    long.patterns.forEach((pat) => App.core.positionCells(pat).forEach((list) => {
      for (let r = 0; r < 64; r++) list[r] = { note: 24 + rnd(90), volume: 1 + rnd(15), noise: rnd(32) };
    }));
    long.parts = [{ id: 'p1', name: 'x', priority: 0 }];
    require('../helpers/song-held.js').held(App.core, long);
    // Every case on the complete player (every export's, EXP-044), then on
    // the earlier player it was written for, named (test-only forms).
    const cases = [['stream', fixture('tones'), null, 'stream'], ['full', pt3('proper_summer.pt3'), 'full', 'compact'], ['lite', pt3('moonlight.pt3'), 'lite', 'compact'],
      ['banks', long, null, 'stream']].flatMap(([w, song, player, form]) => [[w + ' complete', song, null, undefined], [w, song, player, form]]);
    const seen = [];
    const whole = {};
    for (const [what, song, player, form] of cases) {
      for (const target of ['ZX128', 'PENTAGON']) {
        const r = App.formats.exportTap(song, { target, name: 'x', form });
        expect(r.ok, what).toBe(true);
        expect(r.spectrum.player, what).toBe(player);
        expect(r.spectrum.form, what).toBe(form || 'mixed');
        const text = new TextDecoder('latin1').decode(r.bytes);
        for (const s of ['GPL', 'BSD', 'License', 'Licence', 'http', 'www.', 'Copyright', '(c)', name]) expect(text, what + ' ' + s).not.toContain(s);
        const blocks = z80.readTap(r.bytes);
        const sp = r.spectrum;
        // The player in the file was the prebuilt one; since M5.9 (EXP-011)
        // it is that player trimmed to the song, assembled in the app from
        // the same source. It must still be only our player.
        const p = sp.playerBuild;
        const ptext = Buffer.from(p.bytes).toString('latin1');
        for (const s of ['GPL', 'BSD', 'icence', 'icense', 'http', 'opyright', name]) expect(ptext, what + ' player ' + s).not.toContain(s);
        // Never larger than before (compact-player-spec.md 15.8 test 3):
        // XAY 1.5's items may add to the player only where the whole, player
        // and data, comes out smaller than the prebuilt player and plain data.
        // The complete player is one player, the same size for every song on a
        // machine (EXP-044); the earlier players are trimmed, never larger.
        if (sp.form === 'mixed') {
          const k = target + (sp.banks.length ? ' banked' : '');
          if (whole[k] === undefined) whole[k] = p.size;
          expect(p.size, what).toBe(whole[k]);
        } else {
          const plain = sp.form === 'compact' ? App.formats.buildCompact(song, { target }).data.length : sp.bytes - p.size;
          expect(sp.bytes, what).toBeLessThan(App.players[sp.playerKey].size + plain + 1);
        }
        // A packed code block (since M5.11, compact-player-spec.md 15.5) is looked at unpacked; the
        // unpacker after it is checked for text with the rest of the file.
        // The blocks: the BASIC loader, the code with the screen packed at its
        // end (EXP-015), then any banks; the screen a block of its own only
        // where its packed bytes would pass #C000 after the code's unpacker.
        const inCode = r.packed ? r.packed.screen : 0;
        if (!inCode) {
          const top = r.packed && r.packed.main ? r.packed.usr + r.packed.unpacker : sp.origin + sp.code.length;
          expect(top + App.formats.packBytes(blocks[5].data).length, what + ': no room for the screen in the code').toBeGreaterThan(0xc000);
          expect(z80.readHeader(blocks[4]).param1, what).toBe(16384);
        }
        const screenBytes = inCode ? App.formats.unpackBytes(blocks[3].data.subarray(blocks[3].data.length - inCode)).bytes : blocks[5].data;
        expect(screenBytes.length, what).toBe(6912);
        const screenText = Buffer.from(screenBytes).toString('latin1');
        for (const s of ['GPL', 'BSD', 'License', 'Licence', 'http', 'www.', 'Copyright', '(c)', name]) expect(screenText, what + ' screen ' + s).not.toContain(s);
        // After the player and the song's data the code holds the song bar (bar.asm, our own) and nothing else.
        expect(r.bar.made, what).toBe(true);
        expect(sp.code.length + sp.banks.reduce((n, b) => n + b.bytes.length, 0), what).toBe(sp.bytes + r.bar.size);   // sp.bytes counts the banks too
        const block = blocks[3].data;
        // (not packed: the code as it is, then the unpacker and the packed screen)
        const code = r.packed && r.packed.main ? App.formats.unpackBytes(block.subarray(0, r.packed.packed)).bytes : inCode ? block.subarray(0, block.length - inCode - r.packed.unpacker) : block;
        if (r.packed && r.packed.main) {
          const ctext = Buffer.from(code).toString('latin1') + Buffer.from(block.subarray(r.packed.packed)).toString('latin1');
          for (const s of ['GPL', 'BSD', 'License', 'Licence', 'http', 'www.', 'Copyright', '(c)', name]) expect(ctext, what + ' unpacked ' + s).not.toContain(s);
        }
        // The bank loader (with its table and the gap up to the player) comes first for a banked stream:
        // the prebuilt one, or, with its bank blocks packed (15.5), the same source with PACKED, assembled in the app.
        const start = sp.banks.length ? code.length - sp.code.length : 0;
        const banksPacked = !!(r.packed && r.packed.banks);
        if (sp.banks.length) {
          const loader = banksPacked
            ? App.formats.z80asm.assemble(App.players.sources.banks, { defines: { PACKED: true, ORIGIN: App.players.banks.origin, PLAYER: sp.origin } }).bytes
            : App.players.bytesOf(App.players.banks);
          expect(Array.from(code.subarray(0, loader.length)), what).toEqual(Array.from(loader));
          seen.push('banks');
        }
        expect(Array.from(code.subarray(start, start + p.size)), what).toEqual(Array.from(p.bytes));
        expect(Array.from(code.subarray(start)), what).toEqual(Array.from(sp.code));
        // Each bank block is the stream's bytes, packed or as they are.
        sp.banks.forEach((b, i) => {
          const d = blocks[(inCode ? 4 : 6) + i].data;
          const bytes = d.length < b.bytes.length ? App.formats.unpackBytes(d).bytes : d;
          expect(Array.from(bytes), what).toEqual(Array.from(b.bytes));
          const btext = Buffer.from(bytes).toString('latin1');
          for (const s of ['GPL', 'BSD', 'License', 'Licence', 'http', 'www.', 'Copyright', '(c)', name]) expect(btext, what + ' bank ' + s).not.toContain(s);
        });
        if (sp.banks.length) expect(banksPacked, what + ': the bank blocks packed').toBe(true);
        expect(blocks.length, what).toBe((inCode ? 4 : 6) + sp.banks.length);
        seen.push(sp.playerKey || sp.form);
      }
    }
    expect([...new Set(seen)].sort()).toEqual(['banks', 'compact', 'compactLite', 'mixed', 'stream']);
  });

  // The .asm and its binary (FMT-006, EXP-004, EXP-005): our player and the
  // song's data only. The .asm's comments say only what a user needs
  // (docs/design/game-export.md section 4); OUT (C),A is the player's own
  // instruction, so "(c)" is looked for in the comments.
  it('the .asm and .bin contain no licence text, URLs, product name or watermark strings', () => {
    for (const f of ['src/ui/strings.js', 'src/identity.js', 'src/ui/strings-en.js', 'src/ui/strings-export-en.js', 'src/formats/stream.js',
      'src/formats/compact.js', 'src/players/index.js', 'src/players/game-bin.js', 'src/players/game-asm.js']) load(f);
    const App = load('src/formats/game.js');
    const { createSong } = App.core;
    const name = App.identity.name;
    const song = createSong({ title: 'x', rows: 8 });
    song.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }]; global.App.core.storeInstruments(song);
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    const cp = JSON.parse(require('node:fs').readFileSync('tests/fixtures/mixed/complete-player.json', 'utf8'));
    for (const target of ['ZX128', 'PENTAGON']) {
      // The complete player (EXP-044), then the earlier players by name (test-only forms).
      for (const [player, form] of [['smallest', undefined], ['smallest', 'compact'], ['quickest', 'stream']]) {
        const g = App.formats.exportGame(song, { target, player, form, title: 'x', t: App.ui.t });
        expect(g.ok).toBe(true);
        expect(g.game.form).toBe(form || 'mixed');
        const bin = new TextDecoder('latin1').decode(g.bin);
        const asm = new TextDecoder().decode(g.asm);
        for (const s of ['GPL', 'BSD', 'License', 'Licence', 'http', 'Copyright', '(c)', name]) expect(bin).not.toContain(s);
        for (const s of ['GPL', 'BSD', 'licen', 'http', 'www', 'copyright', 'permission', 'warrant', name.toLowerCase(), 'soundwave']) {
          expect(asm.toLowerCase()).not.toContain(s);
        }
        const comments = asm.split('\n').filter((l) => l.startsWith(';')).join('\n');
        expect(comments.toLowerCase()).not.toContain('(c)');
        // Nothing but the player and the data: the binary is the placed player followed by the song.
        // (The player was the prebuilt game build; since M5.9 it is that
        // build trimmed to the song, never larger.)
        expect(g.bin.length).toBe(g.game.playerBuild.size + g.game.data.length);
        expect(Array.from(g.bin.subarray(0, g.game.playerBuild.size))).toEqual(Array.from(g.game.playerBuild.bytes));
        if (g.game.form === 'mixed') expect(g.game.playerBuild.size).toBe(cp.builds['game #8000 #F000'].size);
        else expect(g.game.playerBuild.size).toBeLessThan(App.players.game[g.game.playerKey].size + 1);
      }
    }
  });
});
// REUSE-IgnoreEnd
