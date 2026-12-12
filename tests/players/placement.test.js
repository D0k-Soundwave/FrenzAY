// SPDX-License-Identifier: GPL-3.0-or-later
// Player variants and placement, first half (docs/specs/compact-player-spec.md
// 15.6 and 15.10; docs/design/game-export.md sections 2 and 7): the register
// writes in a loop, a working memory sized to the build, and any RAM address
// with the ROM refused and the warnings, the stream and compact forms and the
// compact layout at every low byte. Every case is run in the test-only Z80
// core against the app's frames. The second half is placement-export.test.js.
// REQ: EXP-008, EXP-013, FMT-003, FMT-006, NFR-005.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { F, SONGS, fixture, pt3, appFrames, same, playGame } = require('../helpers/placement-cases.js');
describe('player variants (15.6)', () => {
  // 103 bytes smaller [M, 3 December 2026]: 127 on 26 November 2026, before
  // each write took its byte by OUTI (2 bytes a register less unrolled).
  it('the register writes in a loop: 103 bytes smaller, played as the app, and the time model covers it', () => {
    const song = pt3('moonlight.pt3');
    const built = F.buildCompact(song, { target: 'ZX128' });
    const u = F.compactUses(built.data);
    // The setting items the data uses are in the build, as the exporter builds it (17.3).
    const sw = F.compactSwitches(u, { game: true, events: u.events }).concat(F.compactItems(u));
    const plain = F.buildPlayer('compact', { game: true, switches: sw, origin: 32768, work: 0xc000 });
    const looped = F.buildPlayer('compact', { game: true, switches: sw.concat(['LOOPREGS']), origin: 32768, work: 0xc000 });
    expect(plain.size - looped.size).toBe(103);
    const m = z80.createMachine({ model: '128k' });
    m.load(32768, looped.bytes);
    m.load(32768 + looped.labels.song, built.data);
    const want = appFrames(song, 'ZX128');
    const run = z80.playFrames(m, { start: 32768, play: 32771, frames: want.length });
    same(run.frames, want, 'looped');
    const model = F.gameFrameTimes(Object.assign({}, looped, { form: {} }), built.data, want.length);
    run.calls.forEach((c, i) => expect(c.tstates - model[i], 'frame ' + i).toBeLessThan(F.GAME.MARGIN + 1));
  });

  it('the loop is used only where the slowest frame stays within 15% of a frame', () => {
    for (const [name, song] of SONGS) {
      const best = F.bestCompact(song, { target: 'ZX128', game: true });
      if (best.items.includes('loopRegs')) expect(best.slowestT, name).toBeLessThan(0.15 * 70908 + 1);
    }
  });

  it('a working memory as large as the build needs, and Start clears no more', () => {
    const size = (sw) => F.buildPlayer('compact', { game: true, switches: sw }).workSize;
    // At a multiple of 256 every build with stored volume rows fits its
    // tables beside the channels: two pages and the third channel's state.
    expect(size([])).toBe(512 + 42);
    expect(size(['NO_CHVOL'])).toBe(512 + 42);
    expect(size(['NO_CHVOL', 'NO_ORN'])).toBe(512 + 42);
    // Rows by rule (15.4) lay their 16 rows of 16 out with the rest. With
    // all 63 bytes of song-wide values it needed 43 bytes more [M]; with
    // only the values a game build keeps (42 here, 15.10.3, 27 November
    // 2026) channel A starts 13 bytes in and the rows fit around the
    // channels [M, 27 November 2026].
    expect(size(['VOLRULE'])).toBe(13 + 512 + 42);
    const song = fixture('tones');
    const g = F.exportGame(song, { target: 'ZX128', address: 32768, t: (id) => id });
    const after = g.game.workEnd;
    let changed = 0;
    playGame(g, 'ZX128', 50, { before: (m) => { for (let a = after; a < after + 64; a++) m.poke(a, 0x77); } });
    const m2 = z80.createMachine({ model: '128k' });
    m2.load(g.game.address, g.bin);
    for (let a = after; a < after + 64; a++) m2.poke(a, 0x77);
    z80.playFrames(m2, { start: g.game.address, play: g.game.address + 3, frames: 50 });
    for (let a = after; a < after + 64; a++) if (m2.peek(a) !== 0x77) changed++;
    expect(changed).toBe(0);
  });
});

describe('any RAM address (15.10.1)', () => {
  const t = (id) => id;
  it('the ROM is refused; 16,384 and up are used, with the warnings for the screen, the system variables, slow and paged memory', () => {
    expect(F.buildGame(fixture('tones'), { target: 'ZX128', address: 16383 }).id).toBe('export.game.rom');
    const at = (address, extra) => F.exportGame(fixture('tones'), Object.assign({ target: 'ZX128', address, t }, extra || {}));
    const ids = (g) => g.notes.map((n) => n.id).filter((id) => ['screen', 'system', 'slow-memory', 'paged'].includes(id));
    expect(ids(at(16384))).toEqual(['screen', 'slow-memory']);
    expect(ids(at(23300))).toEqual(['system', 'slow-memory']);
    expect(ids(at(32768))).toEqual([]);
    expect(ids(at(50000))).toEqual(['paged']);
    expect(at(32768, { songAddress: 20000 }).game.warnings).toEqual(['screen', 'slow-memory']);
  });

  for (const [name, song] of SONGS) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      it(`${name} on the ${machine}: at 16,384, 24,576, 40,000; the song apart at another address, and in bank 7 above the second screen`, () => {
        const want = appFrames(song, machine);
        let ran = 0;
        for (const [address, songAddress] of [[16384, null], [24576, null], [40000, null], [24576, 33000], [24576, 56064]]) {
          const g = F.exportGame(song, { target: machine, address, songAddress, t: (id) => id });
          if (!g.ok) { expect(['export.game-too-big', 'export.game.past-end', 'export.game.overlap'], name + ' ' + address).toContain(g.id); continue; }
          if (songAddress !== null) {
            expect(g.song).not.toBe(null);
            expect(g.bin.length).toBe(g.game.playerBuild.size);
            expect(g.notes.map((n) => n.id)).toContain('song-apart');
          }
          // Bank 7 is paged in by the program before it loads the song and calls Start.
          const run = playGame(g, machine, want.length, songAddress === 56064 ? { bank: 7 } : null);
          same(run.frames, want, name + ' at ' + address + (songAddress ? ', song at ' + songAddress : ''));
          ran++;
        }
        expect(ran).toBeGreaterThan(1);
      });
    }
  }

  // Working memory at any byte (15.10.3): the stream player reaches its
  // working memory by whole 16-bit addresses only, so one build serves
  // every address; left empty, it goes straight after the song, with no
  // gap. The compact player's layout is worked out for each address.
  it('the stream form: working memory straight after the song, and at an odd address chosen, played as the app on both machines', () => {
    const saved = [];
    for (const [name, song] of SONGS) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const want = appFrames(song, machine);
        const g = F.exportGame(song, { target: machine, address: 24576, form: 'stream', t: (id) => id });
        if (!g.ok) { expect(['export.game-too-big', 'export.game.past-end'], name).toContain(g.id); continue; }
        expect(g.game.work, name).toBe(24576 + g.bin.length);
        same(playGame(g, machine, want.length).frames, want, name + ' straight after');
        if (machine === 'ZX128') saved.push(name + ' ' + (Math.ceil(g.game.work / 256) * 256 - g.game.work));
        const odd = F.exportGame(song, { target: machine, address: 24576, form: 'stream', work: 60001, t: (id) => id });
        if (!odd.ok) { expect(['export.game-too-big', 'export.game.past-end', 'export.game.overlap'], name).toContain(odd.id); continue; }
        expect(odd.game.work).toBe(60001);
        same(playGame(odd, machine, want.length).frames, want, name + ' working memory at 60001');
      }
    }
    expect(saved.length).toBeGreaterThan(5);
    console.log('NOTE: stream form, bytes no longer left between the song and the working memory: ' + saved.join(', '));
  });

  it('the compact form: working memory laid out for any byte, straight after the song when left empty and at an odd address chosen, played as the app on both machines', () => {
    const saved = [];
    let compact = 0;
    for (const [name, song] of SONGS) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const g = F.exportGame(song, { target: machine, address: 24576, form: 'compact', t: (id) => id });
        if (!g.ok) continue;
        compact++;
        const want = appFrames(song, machine);
        const end = 24576 + g.bin.length;
        // Its first byte at or after the song's end, and the memory used
        // never ends later than the layout for the next multiple of 256.
        expect(g.game.work, name).toBeGreaterThanOrEqual(end);
        const paged = F.compactLayout(g.game.playerBuild.switches, Math.ceil(end / 256) * 256);
        expect(g.game.workEnd, name).toBeLessThanOrEqual(paged.end);
        same(playGame(g, machine, want.length).frames, want, name + ' straight after');
        if (machine === 'ZX128') saved.push(name + ' ' + (paged.end - g.game.workEnd));
        for (const work of [60001, 49152 + 215, 33000]) {
          const odd = F.exportGame(song, { target: machine, address: 24576, form: 'compact', work, t: (id) => id });
          if (!odd.ok) { expect(['export.game-too-big', 'export.game.past-end', 'export.game.overlap'], name).toContain(odd.id); continue; }
          expect(odd.game.work).toBe(work);
          expect(odd.game.form).toBe('compact');
          same(playGame(odd, machine, want.length).frames, want, name + ' working memory at ' + work);
        }
      }
    }
    expect(compact).toBeGreaterThan(5);
    console.log('NOTE: compact form, bytes of memory saved by its working memory laid out straight after the song: ' + saved.join(', '));
    // A song set takes any byte too.
    const two = [SONGS[0][1], SONGS[1][1]];
    expect(F.buildGameSet(two, { target: 'ZX128', address: 24576, work: 60001 }).ok).toBe(true);
  });

  it('the compact layout keeps what the code relies on, at every low byte', () => {
    for (const sw of [[], ['NO_CHVOL'], ['NO_ORN'], ['NO_CHVOL', 'NO_ORN'], ['VOLRULE'], ['VOLRULE', 'NO_ORN'], ['VOLRULE', 'NO_CHVOL', 'NO_ORN']]) {
      for (let low = 0; low < 256; low++) {
        const w = 0x9000 + low;
        const L = F.compactLayout(sw, w);
        const v = {};
        for (const [k, e] of Object.entries(L.defines)) if (typeof e === 'string') v[k] = w + Number(e.replace('WORK+', ''));
        const page = (a) => a >> 8;
        expect((v.W_CH & 0xff) <= 214).toBe(true);
        expect(page(v.W_REGS)).toBe(page(v.W_CH));
        // The song-wide values: as many bytes as the build keeps (15.10.3,
        // 27 November 2026; their places are checked in globals-layout).
        const spans = [[v.W_CH, 42], [v.W_CH + 256, 42], [v.W_CH + 512, 42], [v.W_REGS, 13], [v.W_SNDS, 64], [v.W_GLOB, L.globals]];
        if (!sw.includes('NO_CHVOL') || sw.includes('VOLRULE')) spans.push([v.W_ROWT, 32]);
        if (!sw.includes('NO_ORN')) spans.push([v.W_ORNS, 30]);
        // Rows by rule: 16 rows of 16 bytes in up to four runs, row k of a
        // run at its start plus 16 k; a row may cross a page (it is read
        // by a 16-bit add).
        if (sw.includes('VOLRULE')) {
          const K = [0, Number(L.defines.ROWS_K1), Number(L.defines.ROWS_K2), Number(L.defines.ROWS_K3), 16];
          const R = [v.W_RUN0, v.W_RUN1, v.W_RUN2, v.W_RUN3];
          let rows = 0;
          for (let r = 0; r < 4; r++) {
            const from = Math.min(K[r], 16);
            const upto = Math.min(K.slice(r + 1).find((k) => k > from) ?? 16, 16);
            for (let row = from; row < upto; row++) { spans.push([R[r] + 16 * (row - from), 16, 'row']); rows++; }
          }
          expect(rows, sw + ' ' + low).toBe(16);
        }
        for (const [a, n, row] of spans) {
          if (!row) expect(page(a), sw + ' ' + low).toBe(page(a + n - 1));
          expect(a >= w && a + n <= L.end, sw + ' ' + low).toBe(true);
        }
        for (let i = 0; i < spans.length; i++) {
          for (let j = i + 1; j < spans.length; j++) {
            const [a, n] = spans[i];
            const [b, m] = spans[j];
            expect(a + n <= b || b + m <= a, sw + ' ' + low + ' parts ' + i + ' and ' + j).toBe(true);
          }
        }
        expect(L.size).toBe(L.end - w);
      }
    }
  });
});
