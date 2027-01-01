// SPDX-License-Identifier: GPL-3.0-or-later
// The bank build's .asm text and binaries (docs/specs/compact-player-spec.md
// 15.6, docs/design/game-export.md section 4, help text AO): two parts, the
// part for main memory (the stub the game calls) and the block for the
// bank, each plain assembler with no ORG that assembles to exactly its
// binary; the header says what the bank build needs of the game.
// REQ: EXP-004, EXP-008, EXP-013, FMT-006.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/ui/strings.js');
load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
load('src/formats/game.js');
const F = App.formats;
const t = App.ui.t;
const body = (text) => text.split('\n').filter((l) => !l.startsWith(';'));
const head = (text) => text.split('\n').filter((l) => l.startsWith(';')).map((l) => l.slice(2));
const tools = [['sjasmplus', z80.assemblerPath() && ((s) => z80.assemble(s).bytes)], ['pasmo', z80.pasmoPath() && z80.assemblePasmo]];

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the bank build exported (15.6, help text AO)', () => {
  const song = pt3('moonlight.pt3');
  const g = F.exportGame(song, { target: 'ZX128', bank: 4, stubAddress: 32768, prefix: 'music_', title: 'Moonlight', t });

  it('gives two parts: the part for main memory and the block for the bank, each with its binary', () => {
    expect(g.ok).toBe(true);
    expect(g.game.bank).toBe(4);
    expect(Array.from(g.bin)).toEqual(Array.from(g.game.stub.bytes));
    expect(g.bank.n).toBe(4);
    expect(Array.from(g.bank.bin)).toEqual(Array.from(g.game.bin));
    expect(g.bank.address).toBe(g.game.address);
    // binary: false leaves both binaries out.
    const noBin = F.exportGame(song, { target: 'ZX128', bank: 4, binary: false, t });
    expect([noBin.bin, noBin.bank.bin]).toEqual([null, null]);
  });

  it('the main part\'s header: the entry points, the stack, the stack line and bank_back; plain assembler, no ORG', () => {
    const text = new TextDecoder().decode(g.asm);
    const h = head(text);
    expect(h[0]).toBe('Song: Moonlight');
    expect(h).toContain(t('asm.start', { label: 'music_start' }));
    expect(h).toContain(t('asm.play', { label: 'music_play' }));
    expect(h).toContain(t('asm.bank-stack'));
    expect(h).toContain(t('asm.bank-back'));
    expect(h).toContain(t('asm.registers', { n: g.game.playerBuild.stack + 4 }));
    expect(h).toContain(t('bank.part', { bank: 4, from: g.game.address, to: g.game.workEnd - 1 }));
    expect(h).toContain(t('bank.size', { n: g.game.stub.size }));
    for (const line of body(text)) {
      const w = line.trim().split(/\s+/)[0].toLowerCase();
      expect(['org', 'if', 'ifdef', 'ifndef', 'endif', 'db', 'dw', 'define'].includes(w), line).toBe(false);
      expect(/#[0-9a-f]|\$[0-9a-f]|\b0x[0-9a-f]/i.test(line), line).toBe(false);
    }
    const labels = body(text).filter((l) => /^\S/.test(l) && l.trim());
    for (const l of labels) expect(/^music_[A-Za-z0-9_]+(:| EQU )/.test(l), l).toBe(true);
    for (const n of ['start', 'play', 'stop', 'finished', 'bank_back']) expect(labels).toContain('music_' + n + ':');
    expect(labels).toContain('music_player EQU ' + g.game.address);
  });

  it('the bank part\'s header says where it loads; its labels have their own prefix, so both parts assemble in one project', () => {
    const text = new TextDecoder().decode(g.bank.asm);
    const h = head(text);
    expect(h[0]).toBe('Song: Moonlight');
    expect(h).toContain(t('asm.work', { n: g.game.workSize, label: 'music_bank4_work' }));
    expect(h).toContain(t('bank.load', { bank: 4, address: g.game.address }));
    expect(h).toContain(t('asm.size', { n: g.game.bytes }));
    const labels = body(text).filter((l) => /^\S/.test(l) && l.trim());
    for (const l of labels) expect(/^music_bank4_[A-Za-z0-9_]+(:| EQU )/.test(l), l).toBe(true);
    expect(labels).toContain('music_bank4_work EQU ' + g.game.work);
  });

  it('each part assembles to its binary with two assemblers; the main part anywhere below 49,152', () => {
    const main = new TextDecoder().decode(g.asm);
    const bank = new TextDecoder().decode(g.bank.asm);
    const at = F.exportGame(song, { target: 'ZX128', bank: 4, stubAddress: 30001, prefix: 'music_', title: 'Moonlight', t });
    let checked = 0;
    for (const [tool, assemble] of tools) {
      if (!assemble) continue;
      expect(Array.from(assemble('        ORG 32768\n' + main)), tool + ' main').toEqual(Array.from(g.bin));
      expect(Array.from(assemble('        ORG 30001\n' + main)), tool + ' main moved').toEqual(Array.from(at.bin));
      expect(Array.from(assemble(`        ORG ${g.game.address}\n` + bank)), tool + ' bank').toEqual(Array.from(g.bank.bin));
      checked++;
    }
    if (z80.assemblerPath()) expect(checked).toBeGreaterThan(0);
  });

  it('every part the stub can have: events, the music volume, the song apart; bank 6', () => {
    const s = JSON.parse(JSON.stringify(fixture('effects')));
    s.patterns.forEach((p) => { p.events = [{ row: 0, value: 9 }]; });
    let checked = 0;
    const ways = [{ fade: true }, { songAddress: 40000 }, { fade: true, songAddress: 52000 }];
    for (const o of ways) {
      const x = F.exportGame(s, Object.assign({ target: 'ZX128', bank: 6, prefix: 'm_', t }, o));
      expect(x.ok, JSON.stringify(o)).toBe(true);
      for (const [tool, assemble] of tools) {
        if (!assemble) continue;
        expect(Array.from(assemble(`        ORG ${x.game.stub.address}\n` + new TextDecoder().decode(x.asm))), tool + ' main ' + JSON.stringify(o)).toEqual(Array.from(x.bin));
        // With the song apart, the block's song address (start + 15) is
        // the one the stub writes into it on every call, as the game does
        // for the ordinary .asm; the binary has it written in already.
        const bank = Array.from(assemble(`        ORG ${x.game.address}\n` + new TextDecoder().decode(x.bank.asm)));
        const want = Array.from(x.bank.bin);
        if (o.songAddress) { expect(want.slice(15, 17)).toEqual([o.songAddress & 255, o.songAddress >> 8]); bank[15] = want[15]; bank[16] = want[16]; }
        expect(bank, tool + ' bank ' + JSON.stringify(o)).toEqual(want);
        checked++;
      }
      if (o.songAddress) expect(Array.from(x.song)).toEqual(Array.from(x.game.songBin));
    }
    // sjasmplus assembles every way (pasmo too, where it is installed).
    if (z80.assemblerPath()) expect(checked).toBeGreaterThanOrEqual(ways.length);
  });

  it('with sound effects (16.2): the stub\'s Effect entry and its two bytes named in the header; both parts assemble to their binaries', () => {
    load('src/core/effect-design.js');
    load('src/allocator/effect-room.js');
    load('src/formats/effect-bank.js');
    const s = JSON.parse(JSON.stringify(fixture('tones')));
    s.effects = [{ id: 'a', name: 'a', frames: [{ volume: 15, tone: 300 }, { volume: 9, noise: 4 }] }];
    let checked = 0;
    for (const o of [{}, { fade: true, songAddress: 52000 }]) {
      const x = F.exportGame(s, Object.assign({ target: 'ZX128', bank: 4, prefix: 'm_', t }, o));
      expect(x.ok, JSON.stringify(o)).toBe(true);
      expect(x.game.entries.effect).toBe(x.game.stub.address + 18);
      const text = new TextDecoder().decode(x.asm);
      for (const label of ['m_effect:', 'm_effect_now:', 'm_effect_channel:']) expect(text.includes(label), label).toBe(true);
      expect(head(text).some((l) => l.includes('m_effect_now'))).toBe(true);
      for (const [tool, assemble] of tools) {
        if (!assemble) continue;
        expect(Array.from(assemble(`        ORG ${x.game.stub.address}\n` + text)), tool + ' main ' + JSON.stringify(o)).toEqual(Array.from(x.bin));
        const bank = Array.from(assemble(`        ORG ${x.game.address}\n` + new TextDecoder().decode(x.bank.asm)));
        const want = Array.from(x.bank.bin);
        if (o.songAddress) { bank[15] = want[15]; bank[16] = want[16]; }
        expect(bank, tool + ' bank ' + JSON.stringify(o)).toEqual(want);
        checked++;
      }
    }
    if (z80.assemblerPath()) expect(checked).toBeGreaterThan(1);
  });

  it('the ready check says how much main memory it frees: the bank\'s block and working memory, less the stub', () => {
    const frees = g.notes.find((n) => n.id === 'bank-frees');
    expect(frees.values.bytes).toBe(g.game.bytes + g.game.workEnd - g.game.work - g.game.stub.size);
    expect(g.notes.find((n) => n.id === 'entry').values.play).toBe('music_play');
  });

  it('the stack the header gives holds: the stub uses four bytes more than the player called directly (the interrupt state and its own return)', () => {
    const r = g.game;
    const deepest = (setup, entry) => {
      let low = 0xbff0;
      for (const fill of [0xaa, 0x55]) {
        const m = z80.createMachine({ model: '128k' });
        setup(m);
        for (let a = 0xbe00; a < 0xbff0; a++) m.poke(a, fill);
        m.call(entry, { stack: 0xbff0 });
        for (let i = 0; i < 30; i++) m.call(entry + 3, { stack: 0xbff0 });
        let d = 0xbff0;
        for (let a = 0xbe00; a < 0xbff0; a++) if (m.peek(a) !== fill) { d = a; break; }
        low = Math.min(low, d);
      }
      return 0xbff0 - low;
    };
    const direct = deepest((m) => { m.setPaging(4); m.load(r.address, r.bin); }, r.address);
    const stub = deepest((m) => { m.setPaging(0x10); m.poke(23388, 0x10); m.loadBank(4, r.address - 49152, r.bin); m.load(r.stub.address, r.stub.bytes); }, r.stub.address);
    console.log("NOTE: stack, player called directly " + direct + " bytes (its figure " + r.playerBuild.stack + "), through the stub " + stub);
    expect(stub - direct).toBe(4);
    expect(r.stack).toBe(r.playerBuild.stack + 4);
  });

  it('song data only has no bank: the bank is not used for it', () => {
    const d = F.exportGame(song, { target: 'ZX128', bank: 4, what: 'data', t });
    expect(d.ok).toBe(true);
    expect(d.bank).toBe(undefined);
  });
});
