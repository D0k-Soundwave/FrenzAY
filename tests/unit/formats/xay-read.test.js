// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, FMT-016, EXP-017, EXP-009, EDT-020, NFR-011. The .xay
// reader, its structure (foundation.md 2.3; ADR-0038;
// compact-player-spec.md sections 2 to 9, 14, 15.2, 15.4, 15.9.1,
// 15.9.2, 17): a file read back into a song of cells.
//   Every recorded .xay (tests/golden/xay-record: every guard song,
//     lesson state and project-file fixture, and every guard song written
//     as labelled cells, on the 128K and the Pentagon) reads into a song
//     that plays every frame and fires every event as the file's own data
//     plays them, which the exporter checked equal to the song it was
//     written from.
//   Events on a row's first frame and later in the row (#E8, #F8), a song
//     that plays once, the tracks numbered and the header without offsets
//     read back the same.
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

describe('what is read later (parts 2b, 2c and 3a)', () => {
  it.todo('lane sounds, moves and the noise order read into the one sound form (part 2b)');
  it.todo('the release items (section 22) read back (part 2c, with part 3b)');
  it.todo('a song of cells: .xay -> song -> .xay gives the same bytes (once the .xay is written from the cells, part 3a)');
});
