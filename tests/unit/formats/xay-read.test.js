// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, FMT-016, EXP-017, EXP-009, EDT-020, EDT-021, SND-027,
// FMT-032, FMT-036, FMT-039, FMT-040, NFR-011. The .xay
// reader, its structure (foundation.md 2.3; ADR-0038;
// compact-player-spec.md sections 2 to 9, 14, 15.2, 15.4, 15.9.1,
// 15.9.2, 17 to 22): a file read back into a song of cells.
//   Every recorded .xay (tests/golden/xay-record: every guard song,
//     lesson state and project-file fixture, and every guard song written
//     as labelled cells, on the 128K and the Pentagon) reads into a song
//     that plays every frame and fires every event as the file's own data
//     plays them, which the exporter checked equal to the song it was
//     written from.
//   Events on a row's first frame and later in the row (#E8, #F8), a song
//     that plays once, the tracks numbered and the header without offsets
//     read back the same.
//   Lane sounds (18) as lanes in the one sound form, moves (19) as the
//     song's moves and vibratos, the noise order (20) as the song's, and
//     ornaments past 15 and up to 255 steps (FMT-039, FMT-040) read back
//     playing every frame as the song they were written from.
//   Release (22): #F1, #F2, #F3 and #F0 with the release table (the
//     second layout byte, 21.2) read back as the cells' release, playing
//     every frame as the song they were made from, on both machines; a
//     pattern played under two sounds held once for each.
//   A song set and a damaged file give a plain sentence, never a throw.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const R = require('../../helpers/xay-record.js');
const { songWith, sound } = require('../../helpers/compact-songs.js');

const App = load('src/formats/game.js');
load('src/formats/xay-read.js');
const F = App.formats;
const core = App.core;
const fam = F.ayFamily;

// The song's frames and events as the sequencer plays them, once and the
// loop twice more (as the exporter compares them).
function played(song) {
  const p = core.sequenceSong(song);
  let frames = p.frames.slice();
  let events = p.events.map((e) => [e.frame, e.value]);
  if (p.loop.settles && !p.playsOnce) {
    const again = p.frames.slice(p.loopFrame);
    const length = p.frames.length - p.loopFrame;
    const loopEvents = p.events.filter((e) => e.frame >= p.loopFrame);
    frames = frames.concat(again, again);
    [1, 2].forEach((k) => loopEvents.forEach((e) => events.push([e.frame + k * length, e.value])));
  }
  events = events.filter((e) => e[0] < frames.length);
  return { frames, events };
}
// The first frame where the read song and the file's data differ, or ''.
function differs(bytes, song) {
  const want = played(song);
  const fired = [];
  const theirs = F.playCompact(bytes.subarray(fam.HEAD), want.frames.length, (n, v) => { if (n === 'event') fired.push([v.frame, v.value]); });
  if (theirs.length !== want.frames.length) return 'length ' + want.frames.length + ' against ' + theirs.length;
  for (let i = 0; i < want.frames.length; i++) {
    for (let r = 0; r < 14; r++) if (want.frames[i][r] !== theirs[i][r]) return 'frame ' + i + ' register ' + r;
  }
  if (JSON.stringify(want.events) !== JSON.stringify(fired)) return 'events ' + JSON.stringify(want.events.slice(0, 4)) + ' against ' + JSON.stringify(fired.slice(0, 4));
  return '';
}

describe('every recorded .xay reads back into a song that plays as the file does', () => {
  const records = [['songs', R.readSongs()], ['songs of cells', R.readCells()]];
  for (const [what, rec] of records) {
    it(what + ': every song, both machines, frame for frame and event for event', () => {
      expect(!!rec).toBe(true);
      const wrong = [];
      let read = 0;
      Object.keys(rec.songs).forEach((id) => R.MACHINES.forEach((m) => {
        const bytes = R.bytesOf(rec, rec.songs[id][m]);
        const r = F.readXaySong(bytes);
        if (!r.ok) { wrong.push(id + ' ' + m + ': ' + r.error); return; }
        if (r.machine !== 'ZX128' && r.machine !== 'PENTAGON') wrong.push(id + ' ' + m + ': machine ' + r.machine);
        if (!core.validateSong(r.song).ok) wrong.push(id + ' ' + m + ': not a valid song');
        const d = differs(bytes, r.song);
        if (d) wrong.push(id + ' ' + m + ': ' + d);
        read++;
      }));
      expect(wrong.join('\n')).toBe('');
      expect(read).toBe(Object.keys(rec.songs).length * R.MACHINES.length);
    });
  }
  it('a song tuned to its machine reads back on that machine, with the tempo it was made with', () => {
    const rec = R.readSongs();
    for (const m of R.MACHINES) {
      const r = F.readXaySong(R.bytesOf(rec, rec.songs['shipped wiegenlied'][m]));
      expect(r.ok, m).toBe(true);
      expect(r.machine, m).toBe(m);
      expect(r.song.tuning, m).toEqual({ kind: 'machine' });
      expect(r.song.target.clock, m).toBe(core.machines.clockOf(m));
      const tempos = [];
      r.song.patterns.forEach((p) => core.songChips.forEachCells(p, (l) => l.forEach((c) => (c && c.effects || []).forEach((e) => { if (e.type === 'speed' && e.bpm !== undefined) tempos.push(e.bpm); }))));
      expect(tempos.length > 0, m).toBe(true);
      tempos.forEach((b) => expect(Number.isInteger(b), m + ' ' + b).toBe(true));
    }
  });
});

describe('the structure, item by item', () => {
  const tune = () => songWith(core, { A: { 0: { note: 48, sample: 1 }, 4: { note: 52, volume: 9 }, 8: { note: 'off' }, 12: { note: 60, ornament: 1 } }, B: { 0: { note: 36, sample: 1, envelope: { shape: 10, period: 300 } }, 8: { envelope: 'off', noise: 7 } } },
    { rows: 16, samples: [sound([{ volume: 15 }, { volume: 12 }, { volume: 9 }], 2)], ornaments: [{ name: '', loop: 0, steps: [0, 4, 7] }] });

  it('notes, note off, sound, volume, ornament, envelope and noise, both machines', () => {
    for (const m of R.MACHINES) {
      const x = F.exportXay(tune(), { target: m });
      expect(x.ok, m).toBe(true);
      const r = F.readXaySong(x.bytes);
      expect(r.ok, m + ' ' + r.error).toBe(true);
      expect(r.machine).toBe(m);
      expect(differs(x.bytes, r.song), m).toBe('');
      const [a, b] = core.positionCells(r.song.patterns[r.song.positions[0]]);
      expect(a[0].note).toBe(48);
      expect(a[4].note).toBe(52);
      expect(a[4].volume).toBe(9);
      expect(a[8].note).toBe('off');
      expect(a[12].note).toBe(60);
      expect(r.song.ornaments[a[12].ornament].steps).toEqual([0, 4, 7]);
      expect(b[0].envelope).toEqual({ shape: 10, period: 300 });
      expect(b[8].envelope).toBe('off');
      expect(b[8].noise).toBe(7);
    }
  });
  it('events on a row\'s first frame and later in the row', () => {
    const s = tune();
    s.patterns[0].events = [{ row: 0, value: 5 }, { row: 4, value: 7, frame: 2 }];
    for (const m of R.MACHINES) {
      const x = F.exportXay(s, { target: m });
      expect(x.ok, m).toBe(true);
      const r = F.readXaySong(x.bytes);
      expect(r.ok, m).toBe(true);
      expect(r.song.patterns[r.song.positions[0]].events).toEqual([{ row: 0, value: 5 }, { row: 4, value: 7, frame: 2 }]);
      expect(differs(x.bytes, r.song), m).toBe('');
    }
  });
  it('a song that plays once, and a loop part-way', () => {
    const once = tune();
    core.setPlaysOnce(once, true);
    const r = F.readXaySong(F.exportXay(once, { target: 'ZX128' }).bytes);
    expect(r.ok).toBe(true);
    expect(core.playsOnce(r.song)).toBe(true);
    const looped = songWith(core, [{ A: { 0: { note: 48, sample: 1 } } }, { A: { 0: { note: 55 } } }], { patterns: 2, positions: [0, 1], loop: 1, samples: [sound([{ volume: 15 }])] });
    const x = F.exportXay(looped, { target: 'PENTAGON' });
    const back = F.readXaySong(x.bytes);
    expect(back.ok).toBe(true);
    expect(back.song.positions.length).toBe(2);
    expect(back.song.loopPosition).toBe(1);
    expect(differs(x.bytes, back.song)).toBe('');
  });
  it('the tracks numbered and the header without offsets (15.9.1, 15.9.2)', () => {
    const forms = [{ numbered: true }, { counts: true }, { numbered: true, counts: true }];
    for (const form of forms) {
      const b = F.buildCompact(tune(), { target: 'ZX128', form });
      expect(b.ok, JSON.stringify(form)).toBe(true);
      const layout = (form.numbered ? 1 : 0) | (form.counts ? 2 : 0);
      const bytes = new Uint8Array(fam.HEAD + b.data.length);
      bytes.set(fam.head('ZX128', 0x15, layout));
      bytes.set(b.data, fam.HEAD);
      const r = F.readXaySong(bytes);
      expect(r.ok, JSON.stringify(form) + ' ' + r.error).toBe(true);
      expect(differs(bytes, r.song), JSON.stringify(form)).toBe('');
    }
  });
});

describe('a refused or damaged file gives a plain sentence, never a throw', () => {
  const good = F.exportXay(songWith(core, { A: { 0: { note: 48, sample: 1 }, 4: { note: 52 } } }, { rows: 8, samples: [sound([{ volume: 15 }])] }), { target: 'ZX128' }).bytes;
  const changed = (fn) => { const b = Uint8Array.from(good); fn(b); return b; };
  const word = (b, at) => b[at] | (b[at + 1] << 8);
  const cases = [
    ['nothing', new Uint8Array(0)],
    ['the head only', good.subarray(0, 5)],
    ['too short a header', good.subarray(0, 12)],
    ['a wrong mark', changed((b) => { b[0] = 0x51; })],
    ['an unknown version', changed((b) => { b[3] = 0x16; })],
    ['an unknown layout bit', changed((b) => { b[4] = 0x08; })],
    ['the layout bits and the data disagree', changed((b) => { b[4] = 0x01; })],
    ['cut in half', good.subarray(0, Math.floor(good.length / 2))],
    ['an offset past the end', changed((b) => { b[5 + 5] = 0xff; b[5 + 6] = 0xff; })],
    ['a loop past the last position', changed((b) => { b[5 + 2] = 9; })],
    ['a speed of 0', changed((b) => { b[5] = 0; })],
    ['a track that never ends', changed((b) => {
      const t = word(b, 5 + word(b, 5 + 5));
      b[5 + t] = 0xeb; b[5 + t + 1] = t & 0xff; b[5 + t + 2] = t >> 8;
    })],
    ['an item this app does not read', changed((b) => { b[5 + word(b, 5 + word(b, 5 + 5))] = 0xfd; })]
  ];
  for (const [what, bytes] of cases) {
    it(what, () => {
      let r;
      expect(() => { r = F.readXaySong(bytes); }).not.toThrow();
      expect(r.ok).toBe(false);
      expect(typeof r.error).toBe('string');
      expect(r.error.length > 0).toBe(true);
    });
  }
  it('a song set is refused with its reason (a game build\'s, not one song\'s)', () => {
    const r = F.readXaySong(changed((b) => { b[4] = 0x04; }));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('song set');
  });
  it('the good file reads', () => {
    expect(F.readXaySong(good).ok).toBe(true);
  });
});

describe('lane sounds, moves and the noise order (sections 18, 19, 20)', () => {
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const vol = (list, slides) => list.map((v, i) => (slides && slides[i] ? { volume: v, slide: slides[i] } : { volume: v }));
  const onMachine = (song, m) => { const s = copy(song); s.target.machine = m; s.target.clock = core.machines.clockOf(m); return s; };
  // The song written to its machine's .xay and read back: the read song
  // plays every frame as the file's data does and as the song it was
  // written from. -> the reading, per machine.
  function readBack(song, what) {
    const out = {};
    for (const m of R.MACHINES) {
      const s = onMachine(song, m);
      const x = F.exportXay(s, { target: m });
      expect(x.ok, what + ' ' + m + ' ' + x.error).toBe(true);
      const r = F.readXaySong(x.bytes);
      expect(r.ok, what + ' ' + m + ': ' + r.error).toBe(true);
      expect(core.validateSong(r.song).ok, what + ' ' + m).toBe(true);
      expect(differs(x.bytes, r.song), what + ' ' + m + ', against the file').toBe('');
      const want = played(s).frames;
      const got = played(r.song).frames;
      expect(got.length, what + ' ' + m).toBe(want.length);
      let first = '';
      for (let i = 0; i < want.length && !first; i++) for (let k = 0; k < 14; k++) if (want[i][k] !== got[i][k]) { first = 'frame ' + i + ' register ' + k; break; }
      expect(first, what + ' ' + m + ', against the song').toBe('');
      out[m] = { song: s, read: r.song, bytes: x.bytes };
    }
    return out;
  }
  // The instrument a cell plays, read back: the sound its first note names.
  const soundOf = (song, cell) => core.instrumentOf(song, core.cellInstrument(song, cell));

  // Two patterns of 16 rows looping on the first: notes on all three
  // channels, a buzz on A, noise on B, a note off and a sound changed under
  // a held note (lanes go on from their steps).
  function laneSong(lanes) {
    const env = { shape: 8, period: 280 };
    return songWith(core, [
      { A: { 0: { note: 48, sample: 1, envelope: env }, 6: { note: 50 }, 11: { note: 'off' }, 12: { note: 52, envelope: env } },
        B: { 0: { note: 60, sample: 1, noise: 5 }, 5: { note: 62 }, 9: { sample: 2 }, 13: { note: 65, sample: 1 } },
        C: { 2: { note: 72, sample: 2 }, 7: { note: 74, sample: 1 }, 14: { note: 76, sample: 1 } } },
      { A: { 0: { note: 47 }, 8: { note: 45, envelope: env } }, B: { 0: { note: 59 }, 10: { note: 57, noise: 9 } }, C: { 3: { note: 71 }, 11: { sample: 2 } } }
    ], { patterns: 2, positions: [0, 1], loop: 0, speed: 3,
      samples: [{ name: 'lanes', lanes }, { name: 'other', lanes: { volume: { steps: vol([14, 10, 6]), hold: true }, shape: { steps: [null, 9], hold: true } } }] });
  }
  // A shape step keeps a sound in lanes (18.4: no table holds it).
  const SHAPE = { steps: [null, null, null, null, null, 12, null], loop: 0 };
  const ALONE = {
    volume: { steps: vol([15, 13, 11, 9, 7], [0, -1, 0, 1, 0]), loop: 1 },
    switches: { steps: [{ tone: true }, { tone: true, noise: true }, { noise: true }, { tone: true, buzz: true }, { buzz: true, restart: true }], loop: 2 },
    pitch: { steps: [0, 3, -3, 300, -2000], loop: 1 },
    noise: { steps: [0, 5, -7, 15, -16], loop: 0 },
    buzz: { steps: [0, 40, -100, 127, -128], loop: 3 },
    shape: { steps: [null, 10, null, 14, 8], loop: 1 }
  };
  // The lanes the read song's sound holds, as sound-lanes.js holds them.
  const lanesOf = (song, cell) => core.instrumentForm.soundLanes(soundOf(song, cell));

  it('each lane alone, both machines: read back as the same lanes, every frame the same', () => {
    for (const name of core.LANES) {
      const lanes = { [name]: ALONE[name] };
      if (name !== 'shape') lanes.shape = SHAPE;
      const r = readBack(laneSong(lanes), name + ' alone');
      for (const m of R.MACHINES) {
        const a = core.positionCells(r[m].read.patterns[r[m].read.positions[0]])[0];
        expect(core.instrumentForm.editorOf(soundOf(r[m].read, a[0])), name + ' ' + m).toBe('lanes');
        expect(lanesOf(r[m].read, a[0]), name + ' ' + m).toEqual(lanes);
      }
    }
  });

  it('every lane together, its own length, loop and hold; keep on and off; odd and even switch counts', () => {
    const cases = [
      ['all six', {
        volume: { steps: vol([15, 12, 9], [0, -1, 0]), hold: true },
        switches: { steps: [{ tone: true, buzz: true }, { tone: true, noise: true, buzz: true }, { noise: true }, { tone: true }], loop: 1 },
        pitch: { steps: [0, 7, -7, 2, 5, -1], loop: 2 },
        noise: { steps: [1, -1], hold: true },
        buzz: { steps: [3, -3, 10, -10, 0, 5, 9], loop: 0 },
        shape: { steps: [null, 10, null, null, 14], hold: true }
      }],
      ['keep, looping', { switches: { steps: [{ tone: true, noise: true }, { tone: true, buzz: true }, { tone: true }], loop: 0 }, pitch: { steps: [5, -2, 9], loop: 1, keep: true }, noise: { steps: [1, 2], loop: 0, keep: true }, buzz: { steps: [-4, 6, 3], loop: 2, keep: true }, shape: SHAPE }],
      ['keep, held', { switches: { steps: [{ tone: true, noise: true }, { tone: true, buzz: true }, { tone: true }], loop: 0 }, pitch: { steps: [5, -2, 9], hold: true, keep: true }, noise: { steps: [1, 2], hold: true, keep: true }, buzz: { steps: [-4, 6, 3], hold: true, keep: true }, shape: SHAPE }]
    ];
    for (const n of [1, 2, 7, 64]) {
      const steps = [];
      for (let i = 0; i < n; i++) steps.push(Object.assign({}, i % 3 !== 1 ? { tone: true } : {}, i % 2 ? { noise: true } : {}, i % 4 === 0 ? { buzz: true } : {}));
      cases.push([n + ' switches', { switches: { steps, loop: n > 1 ? n - 2 : 0 }, volume: { steps: vol([15, 14, 13, 12, 11]), loop: 0 }, shape: SHAPE }]);
    }
    for (const [what, lanes] of cases) {
      const r = readBack(laneSong(lanes), what);
      for (const m of R.MACHINES) {
        const a = core.positionCells(r[m].read.patterns[r[m].read.positions[0]])[0];
        expect(lanesOf(r[m].read, a[0]), what + ' ' + m).toEqual(lanes);
      }
    }
  });

  it('a lane sound the exporter wrote as a table (18.4) reads back as a line sound playing every frame the same', () => {
    const song = laneSong({ volume: { steps: vol([15, 12, 9, 6]), loop: 2 } });
    song.samples[2] = core.instrumentForm.toStored(sound([{ volume: 14 }, { volume: 10 }], 1));
    song.patterns.forEach((p) => core.positionCells(p).forEach((l) => l.forEach((c, r) => { if (c && c.sample !== undefined && c.note === undefined) l[r] = null; })));
    const r = readBack(song, 'as a table');
    for (const m of R.MACHINES) {
      const a = core.positionCells(r[m].read.patterns[r[m].read.positions[0]])[0];
      expect(core.instrumentForm.editorOf(soundOf(r[m].read, a[0])), m).toBe('table');
    }
  });

  // Moves: two patterns, the buzz on A and C, noise on B; table sounds.
  const MOVES = [
    { name: 'rise', steps: [0, 4, 9, 15, 22], loop: 2 },
    { name: 'drop', steps: [3, -6, -20, -45], hold: true },
    { name: 'wide', steps: [600, -600, 1200, -32768, 32767, 0], loop: 0 }
  ];
  const fx = (type, frames, n) => ({ type, frames, [type === 'move' || type === 'buzzMove' ? 'move' : 'depth']: n });
  function moveSong(add, o) {
    const opts = o || {};
    const env = { shape: 8, period: 280 };
    const env2 = { shape: 10, period: 90 };
    const s = songWith(core, [
      { A: { 0: { note: 36, sample: 1, envelope: env }, 6: { note: 38 }, 11: { note: 'off' }, 12: { note: 40, envelope: env } },
        B: { 0: { note: 60, sample: 2, noise: 5 }, 5: { note: 62 }, 13: { note: 65 } },
        C: { 2: { note: 48, sample: 1, envelope: env2 }, 7: { note: 50 }, 14: { note: 52 } } },
      { A: { 0: { note: 35 }, 8: { note: 33, envelope: env } }, B: { 0: { note: 59 }, 10: { note: 57, noise: 9 } }, C: { 3: { note: 47 } } }
    ], { patterns: 2, positions: opts.positions || [0, 1], loop: opts.loop || 0, speed: 2,
      samples: [sound([{ volume: 15, env: true }, { volume: 14, env: true, pitch: 2 }, { volume: 13, env: true }], 1), sound([{ volume: 15 }, { volume: 12 }, { volume: 10, noise: true, noiseOffset: 1 }], 0)] });
    s.moves = copy(opts.moves || MOVES);
    for (const [p, ch, row, effect] of add) {
      const list = core.positionCells(s.patterns[p])['ABC'.indexOf(ch)];
      const cell = list[row] || {};
      cell.effects = (cell.effects || []).concat([effect]);
      list[row] = cell;
    }
    expect(core.validateSong(s).ok).toBe(true);
    return s;
  }
  // Every move effect of the read song's patterns, [pattern, channel, row,
  // effect]; `first`: only those of its first positions, the loop's copy
  // the exporter adds where moves play into the loop left out (its first
  // row stops every move: 19.3 point 4).
  function movesOf(song, first) {
    const out = [];
    const seen = new Set();
    song.positions.slice(0, first || song.positions.length).forEach((i) => {
      if (seen.has(i)) return;
      seen.add(i);
      core.positionCells(song.patterns[i]).forEach((l, k) => l.forEach((c, r) => (c && c.effects || []).forEach((e) => {
        if (core.MOVE_EFFECTS[e.type] !== undefined) out.push([i, 'ABC'[k], r, e]);
      })));
    });
    return out;
  }
  // The curve an effect plays: its steps and its loop or hold.
  const curve = (song, e) => { const c = core.moveCurve(song, e); return c && { steps: c.steps, loop: c.loop, hold: c.hold }; };

  it('each of the four effects on the note and the buzz: a vibrato as its depth, a move as the song\'s move, every frame the same', () => {
    const cases = [
      [[0, 'A', 0, fx('vibrato', 1, 30)]], [[0, 'B', 1, fx('vibrato', 2, 255)]], [[0, 'A', 0, fx('buzzVibrato', 2, 20)]],
      [[0, 'C', 2, fx('buzzVibrato', 1, 7)]], [[0, 'B', 1, fx('move', 3, 1)]], [[0, 'C', 4, fx('move', 1, 3)]],
      [[0, 'A', 2, fx('buzzMove', 1, 2)]], [[1, 'C', 0, fx('buzzMove', 16, 1)]]
    ];
    for (const add of cases) {
      const what = JSON.stringify(add[0]);
      const r = readBack(moveSong(add), what);
      for (const m of R.MACHINES) {
        const got = movesOf(r[m].read, r[m].song.positions.length);
        expect(got.length, what + ' ' + m).toBe(1);
        const [want] = add;
        const e = got[0][3];
        expect([got[0][1], got[0][2]], what + ' ' + m).toEqual([want[1], want[2]]);
        expect(e.type, what + ' ' + m).toBe(want[3].type);
        expect(e.frames, what + ' ' + m).toBe(want[3].frames);
        expect(curve(r[m].read, e), what + ' ' + m).toEqual(curve(r[m].song, want[3]));
        if (want[3].depth !== undefined) expect(e.depth, what + ' ' + m).toBe(want[3].depth);
      }
    }
  });

  it('loop and hold, replacement and stop, two channels with buzz moves, and moves at the song\'s loop', () => {
    const cases = [
      [[[0, 'A', 0, fx('move', 1, 1)], [0, 'A', 3, fx('vibrato', 1, 12)], [0, 'A', 6, fx('move', 2, 2)], [0, 'A', 9, fx('move', 1, 0)], [0, 'B', 2, fx('buzzMove', 1, 3)]], {}],
      [[[0, 'B', 0, fx('move', 1, 0)], [0, 'B', 1, fx('buzzMove', 1, 0)]], {}],
      [[[0, 'A', 0, fx('buzzMove', 1, 1)], [0, 'B', 1, fx('buzzMove', 2, 2)], [0, 'C', 2, fx('buzzVibrato', 1, 40)]], {}],
      [[[1, 'A', 4, fx('move', 1, 1)], [1, 'C', 5, fx('buzzMove', 1, 3)]], {}],
      [[[0, 'B', 3, fx('vibrato', 2, 30)], [1, 'A', 1, fx('buzzVibrato', 1, 9)]], { positions: [0, 1, 1], loop: 1 }]
    ];
    for (const [add, o] of cases) {
      const what = JSON.stringify(add);
      const r = readBack(moveSong(add, o), what);
      for (const m of R.MACHINES) {
        // A move the song names, each once, in the order the file stores
        // them (the order they are first used); none other.
        const named = [];
        movesOf(r[m].read).forEach(([, , , e]) => { if (e.move > 0 && named.indexOf(e.move) === -1) named.push(e.move); });
        expect((r[m].read.moves || []).length, what + ' ' + m).toBe(named.length);
      }
    }
  });

  it('a move no row uses is not in the file, so not read; a song with no move reads with no moves list', () => {
    const r = readBack(moveSong([[0, 'A', 0, fx('move', 1, 3)]]), 'one of three');
    for (const m of R.MACHINES) {
      expect(r[m].read.moves, m).toEqual([Object.assign({}, MOVES[2], { name: '' })]);
      expect(movesOf(r[m].read)[0][3].move, m).toBe(1);
    }
    const plain = readBack(moveSong([]), 'none');
    for (const m of R.MACHINES) expect(plain[m].read.moves, m).toBe(undefined);
  });

  // Noise order: three hiss sounds with their own noise periods.
  const hiss = (lines) => sound(lines.map((l) => Object.assign({ tone: false, noise: true }, l)), 0);
  function noiseSong(order) {
    const s = songWith(core, [
      { A: { 0: { note: 48, sample: 1 }, 6: { note: 'off' }, 10: { note: 50, sample: 1 } }, B: { 2: { note: 55, sample: 3 }, 12: { note: 'off' } },
        C: { 0: { note: 60, sample: 2 }, 4: { note: 'off' }, 8: { note: 62, sample: 2 } } },
      { A: { 0: { note: 47, sample: 3 } }, B: { 3: { note: 57, sample: 1 }, 9: { note: 'off' } }, C: { 1: { note: 59, sample: 2 }, 7: { note: 60, sample: 1 } } }
    ], { patterns: 2, positions: [0, 1], loop: 1, speed: 2,
      samples: [hiss([{ noiseOffset: 5 }]), hiss([{ noiseOffset: 9, volume: 12 }, { noiseOffset: 9, volume: 10 }]),
        hiss([{ noiseOffset: 1, offsetAccumulates: true }, { noiseOffset: 2, offsetAccumulates: true }])] });
    if (order !== undefined) s.noiseOrder = order;
    return s;
  }

  it('each of the five other noise orders reads back as the song\'s; the default order (never written) reads as none', () => {
    for (const order of ['ACB', 'BAC', 'BCA', 'CAB', 'CBA']) {
      const r = readBack(noiseSong(order), order);
      for (const m of R.MACHINES) expect(r[m].read.noiseOrder, order + ' ' + m).toBe(order);
    }
    const plain = readBack(noiseSong('ABC'), 'ABC');
    for (const m of R.MACHINES) expect(plain[m].read.noiseOrder, m).toBe(undefined);
  });

  it('lane sounds, moves and a noise order in one song, with the tracks numbered and the header without offsets', () => {
    const s = moveSong([[0, 'A', 0, fx('vibrato', 1, 30)], [0, 'C', 2, fx('buzzMove', 1, 2)]]);
    // A and C play the lane sound's noise beside B's, so the order counts.
    s.samples[1] = core.instrumentForm.toStored({ name: 'lanes', lanes: { volume: ALONE.volume, noise: ALONE.noise, switches: { steps: [{ noise: true, buzz: true }, { tone: true, noise: true, buzz: true }], loop: 0 }, shape: SHAPE } });
    s.noiseOrder = 'CBA';
    expect(core.noiseOrderMatters(s)).toBe(true);
    const r = readBack(s, 'together');
    for (const m of R.MACHINES) expect(r[m].read.noiseOrder, m).toBe('CBA');
    for (const form of [{ numbered: true }, { counts: true }, { numbered: true, counts: true }]) {
      const b = F.buildCompact(onMachine(s, 'PENTAGON'), { target: 'PENTAGON', form });
      expect(b.ok, JSON.stringify(form)).toBe(true);
      const bytes = new Uint8Array(fam.HEAD + b.data.length);
      bytes.set(fam.head('PENTAGON', 0x1a, (form.numbered ? 1 : 0) | (form.counts ? 2 : 0)));
      bytes.set(b.data, fam.HEAD);
      const r = F.readXaySong(bytes);
      expect(r.ok, JSON.stringify(form) + ' ' + r.error).toBe(true);
      expect(r.song.noiseOrder).toBe('CBA');
      expect(differs(bytes, r.song), JSON.stringify(form)).toBe('');
    }
  });

  it('ornaments past 15 (by #EA) and an ornament of 255 steps read back (FMT-039, FMT-040)', () => {
    const ornaments = [];
    for (let i = 1; i <= 20; i++) ornaments.push({ name: '', loop: 0, steps: [0, i, -i] });
    const long = [];
    for (let i = 0; i < 255; i++) long.push((i * 5) % 25 - 12);
    ornaments.push({ name: '', loop: 100, steps: long });
    const cells = { A: {}, B: {}, C: {} };
    for (let r = 0; r < 21; r++) cells['ABC'[r % 3]][r] = { note: 48 + (r % 7), sample: 1, ornament: r + 1 };
    cells.A[24] = { note: 50, sample: 1, ornament: 21 };
    const song = songWith(core, cells, { rows: 64, speed: 1, samples: [sound([{ volume: 15 }], 0)], ornaments });
    const r = readBack(song, 'ornaments');
    for (const m of R.MACHINES) {
      const read = r[m].read;
      const a = core.positionCells(read.patterns[read.positions[0]])[0];
      expect(read.ornaments[a[24].ornament], m).toEqual({ name: '', loop: 100, steps: long });
      expect(read.ornaments.length, m).toBe(22);
    }
  });

  describe('a damaged lane sound, move or noise order gives a plain sentence, never a throw', () => {
    const lanes = laneSong({ volume: ALONE.volume, shape: SHAPE });
    const moved = moveSong([[0, 'A', 0, fx('move', 1, 1)]]);
    const ordered = noiseSong('CBA');
    const fileOf = (s) => F.exportXay(onMachine(s, 'ZX128'), { target: 'ZX128' }).bytes;
    const word = (b, at) => b[at] | (b[at + 1] << 8);
    // The song data's tables (compact.js's own description of the form).
    const dataAt = fam.HEAD;
    const T = (b) => F.COMPACT.tablesOf(b.subarray(dataAt));
    // The first lane sound in the sound table: the song's sound 1 (the
    // first used). Its bytes: the mask, the volume lane's count and loop,
    // its five steps, the shape lane's count and loop, its seven steps.
    const laneAt = (b) => {
      for (let i = 0; i < T(b).sounds; i++) { const at = dataAt + word(b, dataAt + T(b).soundTable + 2 * i); if ((b[at] & 0xc0) === 0xc0) return at; }
      throw new Error('no lane sound');
    };
    // The first such item on the first pattern's channel A track (the
    // move is on its first row, after the buzz and the sound).
    const itemAt = (b, item) => { for (let i = dataAt + T(b).track(b[dataAt + T(b).header], 0); i < b.length; i++) if (b[i] === item) return i; throw new Error('no item'); };
    const changed = (bytes, fn) => { const b = Uint8Array.from(bytes); fn(b); return b; };
    const cases = [
      // The volume lane's first step with slide 3 (no such slide).
      ['a volume step with an unknown slide', changed(fileOf(lanes), (b) => { const at = laneAt(b); b[at + 3] |= 0x30; })],
      ['a lane loop past its last step', changed(fileOf(lanes), (b) => { const at = laneAt(b); b[at + 2] = 9; })],
      ['a keep mark on the volume lane', changed(fileOf(lanes), (b) => { const at = laneAt(b); b[at + 1] |= 0x40; })],
      ['a buzz shape past 15', changed(fileOf(lanes), (b) => { const at = laneAt(b); b[at + 15] = 0x10; })],
      ['a move whose entry is no pitch lane', changed(fileOf(moved), (b) => { const at = itemAt(b, 0xee); b[at + 2] = 0; })],
      ['a move with unknown bits', changed(fileOf(moved), (b) => { const at = itemAt(b, 0xee); b[at + 1] |= 0x20; })],
      ['a move entry past the sound table', changed(fileOf(moved), (b) => { const at = itemAt(b, 0xee); b[at + 2] = 200; })],
      ['a noise order past the six', changed(fileOf(ordered), (b) => { b[dataAt + T(b).header - 1] = 6; })]
    ];
    for (const [what, bytes] of cases) {
      it(what, () => {
        let r;
        expect(() => { r = F.readXaySong(bytes); }).not.toThrow();
        expect(r.ok, what).toBe(false);
        expect(typeof r.error).toBe('string');
        expect(r.error.length > 0).toBe(true);
      });
    }
    it('the good files read', () => {
      for (const s of [lanes, moved, ordered]) expect(F.readXaySong(fileOf(s)).ok).toBe(true);
    });
  });
});

describe('release after the note ends (section 22)', () => {
  const C = F.COMPACT;
  const I = C.ITEMS;
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const word = (d, at) => d[at] | (d[at + 1] << 8);
  const onMachine = (song, m) => { const s = copy(song); s.target.machine = m; s.target.clock = core.machines.clockOf(m); return s; };

  // The .xay a song with releases is, made without a writer for them (the
  // writer's part comes later): the song written by today's writer with
  // each release as a note off (the plain layout, one byte a row item),
  // then each of those note offs given the release's own bytes (#F1 with
  // its frames a step, #F2 or #F3 with its whole fade; with o.viaTable,
  // every release without a whole fade as #F0) and every offset moved to
  // match. o.table { [instrument]: frames a step } adds the release table
  // and the second layout byte (21.2) that marks it. o.edit(data, places)
  // changes the data before the head goes on (places: where each release
  // item is). -> the file's bytes.
  function releaseFile(song, m, o) {
    o = o || {};
    const plain = copy(song);
    for (const p of plain.patterns) for (const list of core.positionCells(p)) for (const c of list) {
      if (c && c.note === 'release') { c.note = 'off'; delete c.release; delete c.releaseFrames; }
    }
    const built = F.buildCompact(plain, { target: m });
    expect(built.ok, 'the song without its releases is written').toBe(true);
    const d = built.data;
    expect(d[4] & I.LAYOUT_MARK, 'the plain layout').toBe(0);
    const patternTable = word(d, 5);
    const soundTable = word(d, 7);
    const ornamentTable = word(d, 9);
    const noteTable = word(d, 11);
    const bytesOf = (c) => {
      if (c.releaseFrames) return c.releaseFrames < 256 ? [I.RELEASE_FADE, c.releaseFrames] : [I.RELEASE_LONG, c.releaseFrames & 255, c.releaseFrames >> 8];
      if (o.viaTable || !c.release) return [I.RELEASE];
      return [I.RELEASE_STEP, c.release];
    };
    // Each note off that is a release, by its place in the data; each
    // instrument by the sound number the data gives it.
    const edits = new Map();
    const soundOf = {};
    const playing = [0, 0, 0];
    song.positions.forEach((pi, q) => {
      const pattern = song.patterns[pi];
      const lists = core.positionCells(pattern);
      const dp = d[C.HEADER + q];
      for (let k = 0; k < 3; k++) {
        let p = word(d, patternTable + 6 * dp + 2 * k);
        let spacing = 0;
        let row = 0;
        let named = -1;
        for (;;) {
          if (k && row >= pattern.rows) break;
          const b = d[p];
          if (b === I.END) break;
          if (b >= 0x80) {
            if (b === I.CONTINUE || b === I.SHIFTED) throw new Error('releaseFile: the plain layout has no continue or shifted copy');
            if (b < I.NO_ORNAMENT) named = b - I.SOUND;
            else if (b === I.SOUND_N) named = d[p + 1];
            else if (b >= I.SPACING && b < I.ENV_OFF) spacing = b - I.SPACING;
            p += b > I.ENV_OFF && b < I.SLIDE ? 3 : b >= I.SLIDE ? C.itemSize(d, p) : 1;
            continue;
          }
          const cell = lists[k][row];
          if (named >= 0) playing[k] = named;
          if (cell && cell.sample !== undefined) soundOf[cell.sample] = playing[k];
          named = -1;
          if (b === I.NOTE_OFF && cell && cell.note === 'release') {
            const put = bytesOf(cell);
            if (edits.has(p) && edits.get(p).join() !== put.join()) throw new Error('releaseFile: one track holds two kinds of release at ' + p);
            edits.set(p, put);
          }
          row += b <= I.NOTE_OFF ? 1 + spacing : b - I.NOTE_OFF;
          p += 1;
        }
      }
    });
    // The second layout byte, then the release table's offset at the
    // header's end (21.2), each put in before that byte.
    const inserts = new Map();
    if (o.table) inserts.set(5, [I.SECOND_LAYOUT, I.RELEASE_TABLE]).set(C.HEADER, [0, 0]);
    const grown = (x) => {
      let at = x;
      for (const [e, add] of inserts) if (e <= x) at += add.length;
      for (const [e, put] of edits) if (e < x) at += put.length - 1;
      return at;
    };
    const out = [];
    for (let x = 0; x < d.length; x++) {
      if (inserts.has(x)) out.push(...inserts.get(x));
      out.push(...(edits.has(x) ? edits.get(x) : [d[x]]));
    }
    const put16 = (at, v) => { out[at] = v & 255; out[at + 1] = v >> 8; };
    const places = [5, 7, 9, 11].concat(word(d, 13) ? [13] : []);
    for (let at = patternTable; at < noteTable; at += 2) places.push(at);
    expect(ornamentTable <= noteTable).toBe(true);
    for (const at of places) put16(grown(at), grown(word(d, at)));
    if (o.table) {
      out[4] |= I.LAYOUT_MARK;
      put16(C.HEADER + 2, out.length);
      for (let n = 0; n < (ornamentTable - soundTable) / 2; n++) {
        const inst = Object.keys(soundOf).find((s) => soundOf[s] === n);
        out.push(inst !== undefined && o.table[inst] ? o.table[inst] : 0);
      }
    }
    const data = Uint8Array.from(out);
    if (o.edit) o.edit(data, Array.from(edits.keys()).map(grown));
    const bytes = new Uint8Array(fam.HEAD + data.length);
    bytes.set(fam.head(m, 0x1b, 0));
    bytes.set(data, fam.HEAD);
    return bytes;
  }
  // The file read back on each machine: a valid song that plays every
  // frame as the song the file was made from. -> the read song, per machine.
  function readBack(song, what, o) {
    const out = {};
    for (const m of R.MACHINES) {
      const s = onMachine(song, m);
      const r = F.readXaySong(releaseFile(s, m, o));
      expect(r.ok, what + ' ' + m + ': ' + r.error).toBe(true);
      expect(core.validateSong(r.song).ok, what + ' ' + m).toBe(true);
      const want = played(s).frames;
      const got = played(r.song).frames;
      expect(got.length, what + ' ' + m).toBe(want.length);
      let first = '';
      for (let i = 0; i < want.length && !first; i++) for (let k = 0; k < 14; k++) if (want[i][k] !== got[i][k]) { first = 'frame ' + i + ' register ' + k; break; }
      expect(first, what + ' ' + m).toBe('');
      out[m] = r.song;
    }
    return out;
  }
  // The release cells of the read song, each pattern once in play order:
  // [channel, row, cell].
  const releasesOf = (song) => {
    const out = [];
    Array.from(new Set(song.positions)).forEach((pi) => core.positionCells(song.patterns[pi]).forEach((list, k) => list.forEach((c, r) => {
      if (c && c.note === 'release') out.push([k, r, Object.fromEntries(['release', 'releaseFrames'].filter((f) => c[f] !== undefined).map((f) => [f, c[f]]))]);
    })));
    return out;
  };
  // A slow sound to fade (level 15, held), a second sound, notes on all
  // three channels each ended by `ends` (one a channel), a note after each
  // end on A.
  const fading = sound([{ volume: 15 }, { volume: 14 }, { volume: 13 }], 2);
  const buzzy = sound([{ volume: 12, noise: true, noiseOffset: 3 }, { volume: 11 }], 1);
  function releaseSong(ends) {
    return songWith(core, {
      A: { 0: { note: 48, sample: 1 }, 3: ends[0], 8: { note: 50 }, 10: ends[3] || { note: 'off' } },
      B: { 0: { note: 55, sample: 2 }, 5: ends[1] },
      C: { 1: { note: 60, sample: 1 }, 2: ends[2] }
    }, { rows: 32, samples: [fading, buzzy] });
  }

  it('#F1: the note\'s own frames a step, 1 to 15, both machines', () => {
    const ends = [{ note: 'release', release: 1 }, { note: 'release', release: 3 }, { note: 'release', release: 15 }, { note: 'release', release: 2 }];
    const back = readBack(releaseSong(ends), '#F1');
    for (const m of R.MACHINES) {
      expect(releasesOf(back[m])).toEqual([[0, 3, { release: 1 }], [0, 10, { release: 2 }], [1, 5, { release: 3 }], [2, 2, { release: 15 }]]);
    }
  });
  it('#F2 and #F3: a whole fade of 1 to 255 frames, and 256 to 65,535, both machines', () => {
    for (const lengths of [[1, 2, 14, 15], [16, 37, 255, 256], [1000, 65535, 256, 255]]) {
      const ends = lengths.map((n) => ({ note: 'release', releaseFrames: n }));
      const back = readBack(releaseSong(ends), '#F2, #F3 ' + lengths);
      for (const m of R.MACHINES) {
        expect(releasesOf(back[m])).toEqual([[0, 3, { releaseFrames: lengths[0] }], [0, 10, { releaseFrames: lengths[3] }], [1, 5, { releaseFrames: lengths[1] }], [2, 2, { releaseFrames: lengths[2] }]]);
      }
    }
  });
  it('#F0: the release table\'s frames a step for the sound playing (21.2 bit 5), 0 a cut, both machines', () => {
    // Sound 1 releases at 4 frames a step; sound 2 has none, so its
    // release cuts as a note off does.
    const ends = [{ note: 'release', release: 4 }, { note: 'release' }, { note: 'release', release: 4 }, { note: 'release', releaseFrames: 40 }];
    const back = readBack(releaseSong(ends), '#F0', { table: { 1: 4 }, viaTable: true });
    for (const m of R.MACHINES) {
      expect(releasesOf(back[m])).toEqual([[0, 3, { release: 4 }], [0, 10, { releaseFrames: 40 }], [1, 5, {}], [2, 2, { release: 4 }]]);
    }
  });
  it('#F0 after the sound is changed under the held note, and a release of every kind together', () => {
    // A's note changes to sound 2 on row 2, under the note (no note with
    // it), and is released on row 3 at sound 2's frames a step.
    const mixed = (ends) => {
      const s = releaseSong(ends);
      core.positionCells(s.patterns[0])[0][2] = { sample: 2 };
      return s;
    };
    readBack(mixed([{ note: 'release', release: 6 }, { note: 'release', release: 9 }, { note: 'release', releaseFrames: 300 }, { note: 'release', release: 9 }]), 'mixed', { table: { 2: 9 } });
    const back = readBack(mixed([{ note: 'release', release: 9 }, { note: 'release', release: 9 }, { note: 'release', releaseFrames: 300 }, { note: 'release', release: 9 }]), 'by table', { table: { 1: 5, 2: 9 }, viaTable: true });
    for (const m of R.MACHINES) {
      expect(releasesOf(back[m])).toEqual([[0, 3, { release: 9 }], [0, 10, { release: 9 }], [1, 5, { release: 9 }], [2, 2, { releaseFrames: 300 }]]);
    }
  });
  it('#F0 in a pattern played under two sounds: the pattern held once for each, and at the loop', () => {
    // Pattern 1 releases its note before naming a sound: after pattern 0
    // the channel plays sound 1, after pattern 2 sound 2.
    const make = (second) => {
      const s = songWith(core, [
        { A: { 0: { note: 48, sample: 1 } } },
        { A: { 0: { note: 50 }, 4: { note: 'release', release: 3 } } },
        { A: { 0: { note: 52, sample: 2 } } },
        { A: { 0: { note: 50 }, 4: { note: 'release', release: second } } }
      ], { rows: 8, patterns: 4, positions: [0, 1, 2, 3], loop: 0, samples: [fading, buzzy] });
      return s;
    };
    const back = readBack(make(7), 'two sounds', { table: { 1: 3, 2: 7 }, viaTable: true });
    for (const m of R.MACHINES) expect(releasesOf(back[m])).toEqual([[0, 4, { release: 3 }], [0, 4, { release: 7 }]]);
    // A file sharing the one pattern between both places.
    for (const m of R.MACHINES) {
      const s = onMachine(make(7), m);
      const shared = copy(s);
      shared.positions = [0, 1, 2, 1];
      shared.patterns.length = 3;
      const r = F.readXaySong(releaseFile(shared, m, { table: { 1: 3, 2: 7 }, viaTable: true }));
      expect(r.ok, m + ' ' + r.error).toBe(true);
      expect(r.song.patterns.length, m).toBe(4);
      expect(releasesOf(r.song)).toEqual([[0, 4, { release: 3 }], [0, 4, { release: 7 }]]);
      const want = played(s).frames;
      const got = played(r.song).frames;
      expect(JSON.stringify(got), m).toBe(JSON.stringify(want));
    }
    // The first time through, pattern 1's release follows sound 1's step;
    // from the loop (position 1), sound 2's: no song of cells plays that,
    // so it is refused. (The writer plays a loop's part once more to
    // settle it, positions 0, 1, 2, 1, 2 looping on the fourth, which the
    // reader reads as two patterns; the file here loops straight back.)
    const looped = songWith(core, [
      { A: { 0: { note: 48, sample: 1 } } },
      { A: { 0: { note: 50 }, 4: { note: 'release' } } },
      { A: { 0: { note: 52, sample: 2 } } }
    ], { rows: 8, patterns: 3, positions: [0, 1, 2], loop: 1, samples: [fading, buzzy] });
    const straight = (d) => { d[1] = 3; d[2] = 1; };
    const r = F.readXaySong(releaseFile(looped, 'ZX128', { table: { 1: 3, 2: 7 }, viaTable: true, edit: straight }));
    expect(r.ok).toBe(false);
    expect(r.error).toContain('loop');
  });
  it('a song with no release reads as before (no table, no second layout byte)', () => {
    const s = releaseSong([{ note: 'off' }, { note: 'off' }, { note: 'off' }]);
    const x = F.exportXay(s, { target: 'ZX128' });
    expect(x.ok).toBe(true);
    const plain = releaseFile(s, 'ZX128');
    expect(Array.from(plain.subarray(fam.HEAD))).toEqual(Array.from(F.buildCompact(s, { target: 'ZX128' }).data));
    const r = F.readXaySong(x.bytes);
    expect(r.ok).toBe(true);
    expect(releasesOf(r.song)).toEqual([]);
    expect(differs(x.bytes, r.song)).toBe('');
  });

  describe('a damaged release gives a plain sentence, never a throw', () => {
    const song = releaseSong([{ note: 'release', release: 4 }, { note: 'release', releaseFrames: 40 }, { note: 'release', releaseFrames: 400 }]);
    const at = (d, places, item) => { const p = places.find((x) => d[x] === item); expect(p !== undefined, 'a release item #' + item.toString(16)).toBe(true); return p; };
    const tableFile = (edit) => releaseFile(song, 'ZX128', { table: { 1: 4 }, viaTable: true, edit });
    const stepFile = (edit) => releaseFile(song, 'ZX128', { edit });
    const cases = [
      ['#F1 of 0 frames a step', stepFile((d, ps) => { d[at(d, ps, I.RELEASE_STEP) + 1] = 0; })],
      ['#F1 with bits 4-7 set', stepFile((d, ps) => { d[at(d, ps, I.RELEASE_STEP) + 1] = 0x14; })],
      ['#F2 of 0 frames', stepFile((d, ps) => { d[at(d, ps, I.RELEASE_FADE) + 1] = 0; })],
      ['#F3 of fewer than 256 frames', stepFile((d, ps) => { const p = at(d, ps, I.RELEASE_LONG); d[p + 1] = 255; d[p + 2] = 0; })],
      ['#F0 with no release table', stepFile((d, ps) => { const p = at(d, ps, I.RELEASE_STEP); d[p] = I.RELEASE; d[p + 1] = I.EMPTY; })],
      ['a release table byte with bits 4-7 set', tableFile((d) => { d[d.length - 1] |= 0x10; })],
      ['a release table past the end', tableFile((d) => { d[C.HEADER + 2] = 0xff; d[C.HEADER + 3] = 0xff; })],
      ['a second layout byte with a bit kept for later', tableFile((d) => { d[6] |= 0x04; })],
      ['a second layout byte naming an effect channel with no effects', tableFile((d) => { d[6] |= 0x01; })]
    ];
    for (const [what, bytes] of cases) {
      it(what, () => {
        let r;
        expect(() => { r = F.readXaySong(bytes); }).not.toThrow();
        expect(r.ok, what).toBe(false);
        expect(typeof r.error).toBe('string');
        expect(r.error.length > 0).toBe(true);
      });
    }
    it('the good files read', () => {
      expect(F.readXaySong(tableFile()).ok).toBe(true);
      expect(F.readXaySong(stepFile()).ok).toBe(true);
    });
  });
});

describe('what is read later (part 3a)', () => {
  it.todo('a song of cells: .xay -> song -> .xay gives the same bytes (once the .xay is written from the cells, part 3a)');
});
