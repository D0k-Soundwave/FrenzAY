// SPDX-License-Identifier: GPL-3.0-or-later
// Player variants and placement, second half (docs/specs/compact-player-spec.md
// 15.10 and 15.8 test 7; docs/design/game-export.md sections 2 and 7): rows by
// rule laid out for each address, the song apart refused where it overlaps, the
// player only and the song data only, the .tap, and the search sizing the working
// memory where it is put. The first half is placement.test.js.
// REQ: EXP-008, EXP-013, FMT-003, FMT-006, NFR-005.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { F, SONGS, fixture, pt3, onTarget, appFrames, same, playGame } = require('../helpers/placement-cases.js');
const { firstPlayIndex } = require('../helpers/player-runs.js');
describe('any RAM address (15.10.1), rows by rule and the song apart', () => {
  it('rows by rule laid out for each address: never more memory than the fixed layout, and the song played as the app at several addresses', () => {
    for (let low = 0; low < 256; low++) {
      const w = 0x9000 + low;
      const fixedEnd = Math.ceil(w / 256) * 256 + 512 + 0xf0;
      const L = F.compactLayout(['VOLRULE'], w);
      expect(L.end, 'low byte ' + low).toBeLessThan(fixedEnd);
      expect(L.from).toBeGreaterThanOrEqual(w);
    }
    const ruled = SONGS.filter(([, song]) => {
      const g = F.exportGame(song, { target: 'ZX128', address: 24576, form: 'compact', t: (id) => id });
      return g.ok && g.game.playerBuild.switches.includes('VOLRULE');
    });
    expect(ruled.length).toBeGreaterThan(0);
    const fell = [];
    for (const [name, song] of ruled) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const want = appFrames(song, machine);
        for (const work of [undefined, 60001, 49152 + 215, 33000, 40960]) {
          const g = F.exportGame(song, { target: machine, address: 24576, form: 'compact', work, t: (id) => id });
          if (!g.ok) { expect(['export.game-too-big', 'export.game.past-end', 'export.game.overlap'], name).toContain(g.id); continue; }
          if (!g.game.playerBuild.switches.includes('VOLRULE')) continue;
          same(playGame(g, machine, want.length).frames, want, name + ' rows by rule, working memory at ' + work);
          if (machine === 'ZX128') fell.push(name + ' at ' + (work ?? 'after') + ': ' + (g.game.workEnd - g.game.work));
        }
      }
    }
    expect(fell.length).toBeGreaterThan(0);
    console.log('NOTE: rows by rule, working memory size by address: ' + fell.join(', '));
  });

  it('a song apart overlapping the player or the working memory is refused', () => {
    const r = F.buildGame(pt3('moonlight.pt3'), { target: 'ZX128', address: 32768, songAddress: 33000 });
    expect(r.ok).toBe(false);
    expect(r.id).toBe('export.game.overlap');
  });
});

describe('player only and song data only (game-export.md section 2)', () => {
  const t = (id) => id;
  it('"These songs": the player alone, then the song data alone loaded elsewhere, its address written at start + 15: the app\'s frames', () => {
    for (const [name, song] of SONGS.slice(5)) {
      const want = appFrames(song, 'ZX128');
      const pl = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'player', t });
      const data = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'data', t });
      expect(pl.ok && data.ok, name).toBe(true);
      expect(pl.song).toBe(null);
      expect(pl.notes.map((n) => n.id)).toContain('player-only');
      expect(data.notes.map((n) => n.id)).toEqual(expect_ids(data));
      for (const at of [45000, 56064]) {
        const m = z80.createMachine({ model: '128k' });
        if (at >= 49152) m.setPaging(7);
        m.load(30000, pl.bin);
        m.load(at, data.bin);
        m.poke(30000 + 15, at & 0xff);
        m.poke(30000 + 16, at >> 8);
        same(z80.playFrames(m, { start: 30000, play: 30003, frames: want.length }).frames, want, name + ' song at ' + at);
      }
    }
  });
  function expect_ids(g) { return ['data-only', 'needs'].concat(g.game.warnings); }

  // Lane check of 3 December 2026: with "Player only" the ready check still
  // said "Player and song at ..." and "Fits · 0.0 KB song + 1.4 KB player".
  it('"Player only": the size and the place said are of the player alone, with no song in either', () => {
    const [name, song] = SONGS[5];
    const pl = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'player', t });
    const ids = pl.notes.map((n) => n.id);
    expect(ids, name).not.toContain('fits');
    expect(ids, name).not.toContain('range');
    const fits = pl.notes.find((n) => n.id === 'fits-player');
    const range = pl.notes.find((n) => n.id === 'range-player');
    expect(Object.keys(fits.values)).toEqual(['player']);
    expect(fits.values.player).toBe(pl.game.playerBuild.size);
    expect([range.values.from, range.values.to]).toEqual([30000, 30000 + pl.bin.length - 1]);
    expect(typeof range.values.wfrom).toBe('number');
  });

  // Every export's song data is the complete player's (EXP-044).
  it('"Any song": one player plays the song data of every test song held in the complete player\'s form', () => {
    const any = F.exportGame(fixture('tones'), { target: 'ZX128', address: 30000, what: 'player', playerFor: 'any', t });
    expect(any.ok).toBe(true);
    let played = 0;
    for (const [name, song] of SONGS) {
      const data = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'data', t });
      if (!data.ok || data.game.form !== 'mixed') continue;
      const want = appFrames(song, 'ZX128');
      const m = z80.createMachine({ model: '128k' });
      m.load(30000, any.bin);
      m.load(42000, data.bin);
      m.poke(30015, 42000 & 0xff);
      m.poke(30016, 42000 >> 8);
      same(z80.playFrames(m, { start: 30000, play: 30003, frames: want.length }).frames, want, 'any player, ' + name);
      played++;
    }
    expect(played).toBeGreaterThan(5);
  });

  it('the player alone lists its parts in the .asm header and the ready check; the song data alone lists what it needs (game-export.md 2, help text AK)', () => {
    // The trimmed player's parts are the compact reference's (EXP-044): named here.
    const words = (list) => list.map((x) => x === 'fade' ? 'export.group.volume' : 'export.feature.' + x).join(', ');
    for (const [name, song] of SONGS.slice(5, 8)) {
      const p = F.exportGame(song, { target: 'ZX128', address: 30000, what: 'player', t, fade: true, form: 'compact' });
      expect(p.ok, name).toBe(true);
      const parts = p.notes.find((n) => n.id === 'player-parts').values.features;
      expect(parts, name).toEqual(F.playerFeatures(p.game.playerBuild).concat(['fade']));
      const head = new TextDecoder().decode(p.asm).split(/\n/).filter((l) => l.startsWith(';'));
      expect(head, name).toContain('; export.player-parts');
      const d = F.exportGame(song, { target: 'ZX128', what: 'data', t, form: 'compact' });
      const needs = d.notes.find((n) => n.id === 'needs').values.features;
      const dataHead = new TextDecoder().decode(d.asm).split(/\n/).filter((l) => l.startsWith(';'));
      expect(dataHead, name).toContain('; export.needs');
      // In words: every part by its header name.
      const said = [];
      F.exportGame(song, { target: 'ZX128', what: 'data', form: 'compact', t: (id, v) => { said.push([id, v]); return id; } });
      expect(said.find((x) => x[0] === 'export.needs')[1].features, name).toBe(words(needs));
    }
  });

  it('the song data names the parts its player needs: the complete player\'s own parts, the stream player for the stream form, else the parts its build keeps', () => {
    const needs = (g) => g.notes.find((n) => n.id === 'needs').values.features;
    let compact = 0;
    for (const [name, song] of SONGS) {
      // The complete player (EXP-044) holds every part: the note names only
      // its own parts the data uses (the events, the music volume and fade),
      // never a trimmed player's.
      const mixed = F.exportGame(song, { target: 'ZX128', what: 'data', t });
      expect(mixed.game.form, name).toBe('mixed');
      expect(needs(mixed), name).toEqual([].concat(mixed.game.events ? ['events'] : [], ['fade']));
      // The compact reference, named, keeps its own build's parts.
      const g = F.exportGame(song, { target: 'ZX128', what: 'data', t, form: 'compact' });
      if (!g.ok) continue;
      if (g.game.form === 'stream') { expect(needs(g), name).toEqual(['stream-player']); continue; }
      compact++;
      const sw = g.game.playerBuild.switches;
      expect(needs(g).includes('effects'), name).toBe(!sw.includes('NO_FX'));
      expect(needs(g).includes('noise'), name).toBe(!sw.includes('NO_NOISE'));
    }
    expect(compact).toBeGreaterThan(3);
    // A song with sound effects for a game names them (help text,
    // export.feature.sound-effects), between the events and the fade.
    const ping = { id: 'ping', name: 'ping', frames: [0, 1, 2, 3].map((k) => ({ volume: 15 - 3 * k, tone: 300 + 20 * k })) };
    for (const [name, song] of SONGS.slice(0, 3)) {
      const fx = F.exportGame(Object.assign({}, song, { effects: [ping] }), { target: 'ZX128', what: 'data', t });
      expect(fx.ok, name).toBe(true);
      expect(needs(fx), name).toEqual([].concat(fx.game.events ? ['events'] : [], ['sound-effects', 'fade']));
      const said = [];
      F.exportGame(Object.assign({}, song, { effects: [ping] }), { target: 'ZX128', what: 'data', t: (id, v) => { said.push([id, v]); return id; } });
      expect(said.find((x) => x[0] === 'export.needs')[1].features, name).toContain('export.feature.sound-effects');
    }
  });
});

describe('the .tap placed in Pro (15.10.4)', () => {
  it('the player at an address chosen, and the song apart as a second block: played as the app', () => {
    for (const [name, song] of SONGS.slice(5, 8)) {
      for (const [tapAddress, songAddress] of [[28000, null], [26000, 41000]]) {
        const r = F.exportTap(song, { target: 'ZX128', name: 'x', tapAddress, songAddress });
        expect(r.ok, name).toBe(true);
        const want = appFrames(song, 'ZX128');
        const run = z80.runTap(r.bytes, { model: '128k', frames: want.length + 20 });
        // From the complete player's first Play (player-runs.js, EXP-044).
        const first = firstPlayIndex(run);
        same(run.frames.slice(first, first + want.length), want, name + ' tap at ' + tapAddress);
        // Packed, each block loads where it unpacks in place (ADR-0025).
        // The code and the song load; the screen comes packed in the code
        // (EXP-015), so nothing loads to 16,384.
        expect(r.packed && r.packed.screen, name + ': the screen packed in the code').toBeGreaterThan(0);
        expect(run.loads.filter((l) => l.screen || l.address === 16384)).toEqual([]);
        if (songAddress) expect(run.loads.map((l) => l.address)).toEqual(r.packed.main ? [r.packed.load, r.packed.songLoad] : [26000, songAddress]);
      }
    }
  });

  it('nothing loads below the floor: at the floor the .tap loads and plays, one byte below it is refused (export.tap.too-low)', () => {
    const [name, song] = SONGS[5];
    const want = appFrames(song, 'ZX128');
    for (const [loads, opts] of [[1, (a) => ({ tapAddress: a })], [2, (a) => ({ tapAddress: a, songAddress: 41000 })], [2, (a) => ({ tapAddress: 30000, songAddress: a })]]) {
      const floor = F.tapFloor(loads);
      // The floor as worked out in the figures register: the loader as
      // written, its variables, edit line and work space, then the stack.
      const loader = F.tapBasicLoader(65535, 65535, loads).length;
      expect(floor, 'floor for ' + loads).toBe(Math.ceil((23755 + loader + 1 + 15 + 34 + 21 + 50 + 3 + 14) / 256) * 256);
      expect(floor).toBe(24064);
      const at = F.exportTap(song, Object.assign({ target: 'ZX128', name: 'x', pack: false }, opts(floor)));
      expect(at.ok, name + ' at the floor').toBe(true);
      const run = z80.runTap(at.bytes, { model: '128k', frames: want.length + 20 });
      let first = 0;
      while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
      same(run.frames.slice(first, first + want.length), want, name + ' at the floor');
      const below = F.exportTap(song, Object.assign({ target: 'ZX128', name: 'x' }, opts(floor - 1)));
      expect(below.ok).toBe(false);
      expect(below.id).toBe('export.tap.too-low');
      expect(below.values).toEqual({ addr: floor });
    }
    // The ROM's own rule, which the test machine now keeps: a CLEAR at the
    // end of the work space plus 50 is refused; one higher is taken.
    const tapOf = (clear) => F.buildTap([F.tapBlock(0, F.tapHeader({ type: 0, name: 'x', length: 30, param1: 10, param2: 30 })), F.tapBlock(0xff, F.tapBasicLoader(clear, 30000, 1))]);
    const limit = 23755 + 30 + 1 + 5 + 50;
    expect(() => z80.runTap(tapOf(limit), { model: '128k', frames: 1 })).toThrow('RAMTOP no good');
    expect(() => z80.runTap(tapOf(limit + 1), { model: '128k', frames: 1 })).not.toThrow('RAMTOP no good');
  });

  it('the song apart: both blocks packed where that makes the .tap smaller, one unpacker run, and the frames the same', () => {
    let packed = 0;
    for (const [name, song] of SONGS.slice(5, 11)) {
      const r = F.exportTap(song, { target: 'ZX128', name: 'x', tapAddress: 26000, songAddress: 41000 });
      const plain = F.exportTap(song, { target: 'ZX128', name: 'x', tapAddress: 26000, songAddress: 41000, pack: false });
      expect(r.bytes.length, name).toBeLessThan(plain.bytes.length + 1);
      if (!r.packed) continue;
      packed++;
      expect(r.packed.songLoad, name).toBeGreaterThan(41000 - 1);
      const want = appFrames(song, 'ZX128');
      const run = z80.runTap(r.bytes, { model: '128k', frames: want.length + 20 });
      const first = firstPlayIndex(run);
      same(run.frames.slice(first, first + want.length), want, name + ' packed, song apart');
      console.log('NOTE: .tap with the song apart, ' + name + ': ' + plain.bytes.length + ' bytes, packed ' + r.bytes.length);
    }
    expect(packed).toBeGreaterThan(3);
  });
});

describe('the search sizes the working memory where it is put (15.7, 15.10.3)', () => {
  it('a working-memory address chosen is the one the search lays out: never more memory than the default search placed there, less where the layout differs, and played as the app', () => {
    let less = 0;
    for (const [name, song] of SONGS) {
      for (const work of [49367, 60001]) {
        const r = F.buildGame(song, { target: 'ZX128', work, form: 'compact' });
        if (!r.ok) continue;
        // The search run at the default place (a multiple of 256), its
        // choice then laid out at the address chosen.
        const d = F.bestCompact(onTarget(song, 'ZX128'), { target: 'ZX128', game: true, volume: false });
        const there = F.buildPlayer('compact', { game: true, events: r.events, volume: false, switches: d.player.switches, origin: r.address, work });
        const chosen = r.bytes + r.workSize;
        const placed = there.size + d.built.data.length + there.workSize;
        expect(chosen, name + ' at ' + work).toBeLessThanOrEqual(placed);
        if (chosen < placed) less++;
        expect(r.work).toBe(work);
      }
    }
    expect(less).toBeGreaterThan(0);
    // One played through: envelope-bass, where the search at 49,367 keeps rows by rule.
    const song = fixture('envelope-bass');
    const r = F.buildGame(song, { target: 'ZX128', work: 49367, form: 'compact' });
    expect(r.items).toContain('rule');
    const m = z80.createMachine({ model: '128k' });
    m.load(r.address, r.bin);
    m.call(r.entries.start, { stack: 0xbff0 });
    const want = appFrames(song, 'ZX128');
    const out = [];
    for (let i = 0; i < want.length; i++) { const c = m.call(r.entries.play, { stack: 0xbff0 }); out.push(z80.snapshot(m.ay.regs, c.writes)); }
    same(out, want, 'envelope-bass, working memory at 49,367');
  });
});
