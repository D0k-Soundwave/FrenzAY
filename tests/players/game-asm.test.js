// SPDX-License-Identifier: GPL-3.0-or-later
// The .asm export (docs/design/game-export.md section 4, FMT-006, EXP-004):
// plain Z80 assembler that common assemblers accept, every label prefixed,
// the header comment holding only what a user needs; and the proof that it
// is the binary: every test song's .asm, assembled by sjasmplus and by
// pasmo at an address, is byte for byte the block made for that address.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/ui/strings.js');
load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
load('src/formats/pt3.js');
load('src/formats/compact.js');
load('src/formats/stream.js');
load('src/players/index.js');
load('src/players/game-bin.js');
load('src/players/game-asm.js');
load('src/formats/game.js');
const { buildGame, writeGameAsm } = App.formats;
const t = App.ui.t;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));

const asmOf = (r, prefix, title) => writeGameAsm(r, { prefix, title: title === undefined ? 'Neon Harbour' : title, t });
const body = (text) => text.split('\n').filter((l) => !l.startsWith(';'));

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the .asm text: plain assembler (section 4)', () => {
  const r = buildGame(fixture('effects'), { target: 'ZX128' });
  const text = asmOf(r, 'music_');

  it('the song is made ready for a game', () => {
    expect(r.ok).toBe(true);
  });

  it('every number is decimal: no #, $ or 0x numbers, no binary', () => {
    for (const line of body(text)) {
      expect(/#[0-9a-f]|\$[0-9a-f]|\b0x[0-9a-f]|%[01]/i.test(line), line).toBe(false);
    }
  });

  it('no ORG, no macros, no repeats, no conditional assembly, no local labels; only EQU, DEFB and DEFW as directives', () => {
    for (const line of body(text)) {
      const w = line.trim().split(/\s+/)[0].toLowerCase();
      expect(['org', 'macro', 'endm', 'dup', 'edup', 'rept', 'if', 'ifdef', 'ifndef', 'else', 'endif', 'define', 'db', 'dw', 'ds',
        'include', 'module', 'struct'].includes(w), line).toBe(false);
      expect(/^\s*\./.test(line), line).toBe(false);
    }
    const directives = new Set(body(text).map((l) => (l.match(/\b(EQU|DEFB|DEFW|DEFS|DEFM)\b/) || [])[1]).filter(Boolean));
    // Section 4 allows EQU, DEFB and DEFW; the complete player's .asm uses
    // DEFW for the song's address at start + 15 (EXP-044).
    expect([...directives].sort()).toEqual(['DEFB', 'DEFW', 'EQU']);
  });

  it('every label begins with the prefix and ends with a colon; the four entry points and the working memory are named', () => {
    const labels = body(text).filter((l) => /^\S/.test(l) && l.trim());
    for (const l of labels) expect(/^music_[A-Za-z0-9_]+(:| EQU )/.test(l), l).toBe(true);
    // The complete player names the song by its address at start + 15 (EXP-044).
    for (const n of ['start', 'play', 'stop', 'finished', 'song_address']) expect(labels).toContain('music_' + n + ':');
    expect(labels).toContain('music_work EQU ' + r.work);
    // The entry points come first, three bytes apart, then the flag.
    const first = body(text).filter((l) => l.trim() && !/EQU/.test(l)).slice(0, 8);
    expect(first).toEqual(['music_start:', '        jp music_start_routine', 'music_play:', '        jp music_play_routine',
      'music_stop:', '        jp music_stop_routine', 'music_finished:', '        DEFB 0']);
  });

  it('another prefix renames every label', () => {
    const other = asmOf(r, 'tune');
    expect(other).not.toContain('music_');
    expect(other).toContain('tunestart:');
    expect(other.split('\n').length).toBe(text.split('\n').length);
  });

  it('the header says the song, machine, entry points, registers, stack, working memory, size and slowest frame; nothing else', () => {
    const head = text.split('\n').filter((l) => l.startsWith(';'));
    expect(head[0]).toBe('; Song: Neon Harbour');
    expect(head.join('\n')).toContain('50.02 frames a second');
    for (const n of ['music_start', 'music_play', 'music_stop', 'music_finished', 'music_work']) expect(head.join('\n')).toContain(n);
    expect(head.join('\n')).toContain('AF, BC, DE and HL');
    expect(head.join('\n')).toContain(r.stack + ' bytes of stack');
    expect(head.join('\n')).toContain(r.workSize + ' bytes');
    expect(head.join('\n')).toContain(String(r.bytes.toLocaleString('en-GB')));
    expect(head.join('\n')).toMatch(/Slowest frame: \d+\.\d% of a frame/);
    // Ten lines of header, the three on the music volume and fade (always in
    // the complete player, EXP-044) and the one comment on the working memory.
    expect(head.length).toBe(14);
    expect(text).not.toMatch(/\[placeholder|\[export/);
  });

  it('describes the five bytes after the finished flag for the parts that are in (help text U), and labels them', () => {
    const song = JSON.parse(JSON.stringify(fixture('tones')));
    song.patterns[0].events = [{ row: 0, value: 1 }];
    const lines = {
      events: ['; music_event (start + 10, one byte): the latest event marker, 0 until the first.',
        '; music_event_count (start + 11, one byte): goes up by one at every event marker.'],
      fade: ['; music_volume_target (start + 12, one byte): write the music volume wanted, 0 to 15.',
        '; music_fade_speed (start + 13, one byte): write the frames between volume steps; 0 jumps at once.',
        '; music_volume_now (start + 14, one byte): the music volume in use, 0 to 15.']
    };
    for (const [events, fade] of [[false, false], [true, false], [false, true], [true, true]]) {
      const g = buildGame(events ? song : fixture('tones'), { target: 'ZX128', fade });
      // The music volume and fade are always in the complete player (EXP-044);
      // the choice sets only the slowest frame's bound.
      expect([g.events, g.fade]).toEqual([events, true]);
      const made = asmOf(g, 'music_');
      const head = made.split('\n').filter((l) => l.startsWith(';'));
      expect(head.length).toBe(11 + (events ? 2 : 0) + 3);
      for (const l of lines.events) expect(head.includes(l)).toBe(events);
      for (const l of lines.fade) expect(head.includes(l)).toBe(true);
      // The five labels are in the text whatever the parts, at +10 to +14.
      for (const n of ['music_event:', 'music_event_count:', 'music_volume_target:', 'music_fade_speed:', 'music_volume_now:']) {
        expect(body(made).some((l) => l.startsWith(n))).toBe(true);
      }
    }
  });

  it('holds nothing from the forbidden list: no product name, credit, licence text, date or link (EXP-004)', () => {
    const name = App.identity.name;
    for (const [n, song] of SONGS.slice(0, 3)) {
      const made = asmOf(buildGame(song, { target: 'PENTAGON' }), 'music_', n).toLowerCase();
      for (const word of [name.toLowerCase(), App.identity.shortName ? App.identity.shortName.toLowerCase() : name.toLowerCase(),
        'licen', 'gpl', 'bsd', 'copyright', 'http', 'www.', '.com', '.team', 'soundwave', 'author', 'credit', 'generated', 'made with']) {
        expect(made.includes(word), n + ': ' + word).toBe(false);
      }
      // "(c)" is a register in the player's OUT (C),A; in the comments it is not allowed.
      expect(made.split('\n').filter((l) => l.startsWith(';')).join('\n')).not.toContain('(c)');
      expect(/\b(19|20)\d\d-\d\d-\d\d\b|\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(made), n).toBe(false);
    }
  });
});

describe('the .asm is the binary: two assemblers, every test song (section 7)', () => {
  const tools = [['sjasmplus', z80.assemblerPath() && ((s) => z80.assemble(s).bytes)], ['pasmo', z80.pasmoPath() && z80.assemblePasmo]];
  for (const [name, song] of SONGS) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      it(`${name} on the ${machine}: smallest and quickest, at two addresses`, () => {
        let checked = 0;
        for (const [player, address] of [['smallest', 32768], ['quickest', 25000 + 7], ['smallest', 40001]]) {
          const r = buildGame(song, { target: machine, address, player });
          if (!r.ok) { expect(r.id, name + ' ' + player).toBe('export.game-too-big'); continue; }
          expect(r.bin.length).toBe(r.bytes);
          const text = asmOf(r, 'm_', name);
          for (const [tool, assemble] of tools) {
            if (!assemble) continue;
            const bytes = assemble(`        ORG ${address}\n` + text);
            const diff = bytes.findIndex((b, i) => b !== r.bin[i]);
            expect(bytes.length, `${tool} ${player} ${address}`).toBe(r.bin.length);
            expect(diff, `${tool} ${player} ${address}: first byte that differs`).toBe(-1);
            checked++;
          }
        }
        if (z80.assemblerPath() && z80.pasmoPath()) expect(checked).toBeGreaterThan(1);
      });
    }
  }

  // The compact player's working memory is laid out for its address
  // (compact-player-spec.md 15.10.3): its text holds at any address with
  // the same low byte, and says so; the stream player's at any address.
  it('the compact form at an odd working memory: the text, with the address moved by 256, is the block made for that address', () => {
    const song = fixture('effects');
    const a = buildGame(song, { target: 'ZX128', address: 32768, form: 'compact', work: 50001 });
    const b = buildGame(song, { target: 'ZX128', address: 32768, form: 'compact', work: 50001 + 256 });
    expect([a.ok, b.ok, a.form]).toEqual([true, true, 'compact']);
    const text = asmOf(a, 'm_');
    // Since the machine mark (FMT-043, 29 December 2026) the machine EQU
    // stands above the working-memory comment, so the comment sits directly on
    // the work EQU (tests/players/machine-mark.test.js); 0 on the 128K.
    expect(text).toContain('m_machine EQU 0\n; ' + t('work-same-low-byte') + '\nm_work EQU 50001\n');
    const moved = text.replace('m_work EQU 50001', 'm_work EQU ' + (50001 + 256));
    let checked = 0;
    for (const [, assemble] of tools) {
      if (!assemble) continue;
      expect(Array.from(assemble('        ORG 32768\n' + moved))).toEqual(Array.from(b.bin));
      checked++;
    }
    if (z80.assemblerPath()) expect(checked).toBeGreaterThan(0);
    const stream = buildGame(song, { target: 'ZX128', address: 32768, form: 'stream', work: 50001 });
    expect(asmOf(stream, 'm_')).toContain('m_machine EQU 0\n; ' + t('asm.work-change') + '\nm_work EQU 50001\n');
  });

  // The complete player's .asm holds at any address (game-export.md section
  // 4: the header says the user may change the work EQU): every value made
  // from an address stays tied to its label. The text made for one place,
  // with only its work EQU, its ORG and (apart) its song EQU changed, is
  // the block made for the new place and plays the app's frames there. The
  // places cover a working memory whose low byte carries into the next page
  // (OUTB + 1 past 255) and one that does not.
  it('the complete player at other places: the .asm with its work EQU, ORG and song EQU changed is the block made there and plays the app', () => {
    const players = require('../helpers/player-runs.js');
    const { appFrames } = require('../helpers/golden-songs.js');
    const ran = [];
    for (const [name, song] of [['ornaments', fixture('ornaments')], [PT3[0], pt3(PT3[0])]]) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const first = buildGame(song, { target: machine, address: 32768 });
        expect([first.ok, first.form]).toEqual([true, 'mixed']);
        const text = asmOf(first, 'm_', name);
        expect(text).toContain('; ' + t('asm.work-change') + '\nm_work EQU ' + first.work + '\n');
        // No number in the player's text may stand for a byte of an address.
        expect(body(text).filter((l) => /\(OUTB|&\s*255|>>/.test(l))).toEqual([]);
        const want = appFrames(song, machine);
        for (const [address, work, songAt] of [[40003, 61664, null], [26000, 50001, null], [33000, 60000, 45000]]) {
          const b = buildGame(song, { target: machine, address, work, songAddress: songAt === null ? undefined : songAt });
          expect([b.ok, b.work], `${name} ${address} ${work}`).toEqual([true, work]);
          const source = songAt === null ? first : buildGame(song, { target: machine, address: 32768, songAddress: 52000 });
          let moved = asmOf(source, 'm_', name).replace('m_work EQU ' + source.work + '\n', 'm_work EQU ' + work + '\n');
          if (songAt !== null) moved = moved.replace('m_song EQU 52000\n', 'm_song EQU ' + songAt + '\n');
          expect(moved).toContain('m_work EQU ' + work + '\n');
          const outputs = [];
          if (z80.assemblerPath()) outputs.push(['sjasmplus', (s) => z80.assemble(s).bytes]);
          if (z80.pasmoPath()) outputs.push(['pasmo', z80.assemblePasmo]);
          for (const [tool, assemble] of outputs) {
            const bytes = Uint8Array.from(assemble(`        ORG ${address}\n` + moved));
            expect(bytes.length, `${tool} ${name} at ${address}, work ${work}`).toBe(b.bin.length);
            expect(bytes.findIndex((x, i) => x !== b.bin[i]), `${tool} ${name} at ${address}, work ${work}: first byte that differs`).toBe(-1);
            const m = z80.createMachine({ model: players.MODEL[machine] });
            m.load(address, bytes);
            if (songAt !== null) m.load(songAt, b.data);
            const got = z80.playFrames(m, { start: b.entries.start, play: b.entries.play, frames: want.length }).frames;
            players.same(got, want, `${tool} ${name} on the ${machine} at ${address}, work ${work}`);
            ran.push(tool);
          }
        }
      }
    }
    if (z80.assemblerPath()) expect(ran.filter((x) => x === 'sjasmplus').length).toBe(12);
  });

  // The builds with the optional parts (game-extras.md section 4): every
  // test song with event markers, each of the four builds of both forms.
  for (const [name, song0] of SONGS) {
    it(`${name} with event markers: every build with and without the parts, both forms`, () => {
      const song = JSON.parse(JSON.stringify(song0));
      song.patterns.forEach((p) => { p.events = [{ row: 0, value: 9 }, { row: Math.min(5, p.rows - 1), value: 200 }]; });
      let checked = 0;
      for (const [form, address] of [['compact', 32768 + 3], ['stream', 25000]]) {
        for (const [s, fade] of [[song0, false], [song0, true], [song, false], [song, true]]) {
          const r = buildGame(s, { target: 'ZX128', address, form, fade });
          if (!r.ok) continue;
          expect([r.events, r.fade]).toEqual([s === song, fade]);
          const text = asmOf(r, 'm_', name);
          for (const [tool, assemble] of tools) {
            if (!assemble) continue;
            const bytes = assemble(`        ORG ${address}\n` + text);
            expect(bytes.findIndex((b, i) => b !== r.bin[i]), `${tool} ${r.playerKey}: first byte that differs`).toBe(-1);
            expect(bytes.length).toBe(r.bin.length);
            checked++;
          }
        }
      }
      if (z80.assemblerPath() && z80.pasmoPath()) expect(checked).toBeGreaterThan(7);
    });
  }

  it('both assemblers are installed for this proof (build tools only)', () => {
    // A machine without both tools (GitHub has only sjasmplus): the app's own tests still run.
    if (!z80.haveAssembler('the two-assembler proof')) return;
    if (!z80.pasmoPath()) { console.log('NOTE: the two-assembler proof skipped: needs pasmo, which is not installed'); return; }
    expect(!!z80.assemblerPath()).toBe(true);
    expect(!!z80.pasmoPath()).toBe(true);
  });
});
