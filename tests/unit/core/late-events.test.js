// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-009, FMT-029. Events on any frame (compact-player-spec.md 14.1,
// version 1.16): an event marker may name a later frame of its row
// (`events[i].frame`, 1 to 255, left out for 0), and the sequencer fires it
// on that frame, or on the row's last frame where the row is shorter
// (14.1.10 point 2, as a late cell). One event a row, as before. The song
// check takes the field, the project file holds it at the layout after 23
// (14.1.10 point 4) while a song without it stays at 23, byte for byte, and
// the edits that move or copy a marker keep its frame. Here: the song model,
// the sequencer, the project file and the edits; the players and the exports
// are in tests/players/late-events.test.js.
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const { songWith } = require('../../helpers/compact-songs.js');

const App = load('src/core/project.js');
load('src/ui/tracker-model.js');
load('src/ui/pattern-ops.js');
const core = App.core;
const T = App.ui.tracker;
const P = App.ui.patternOps;

// One pattern of 8 rows at speed `speed`, a note on row 0 of channel A.
function song8(speed, events, extra) {
  const s = songWith(core, Object.assign({ A: { 0: { note: 60, sample: 0 } } }, extra || {}), { rows: 8, speed });
  s.patterns[0].events = events;
  return s;
}
const fired = (s) => core.sequenceSong(s).events;

describe('the song check (14.1.10 points 3 and 4)', () => {
  it('takes a frame of 1 to 255 on a marker, and a marker without one as before', () => {
    expect(core.validateSong(song8(6, [{ row: 1, value: 9, frame: 3 }])).ok).toBe(true);
    expect(core.validateSong(song8(6, [{ row: 1, value: 9, frame: 255 }])).ok).toBe(true);
    expect(core.validateSong(song8(6, [{ row: 1, value: 9 }])).ok).toBe(true);
  });
  it('refuses a frame of 0 (it is left out), above 255, not whole, or not a number, and still one marker a row', () => {
    for (const frame of [0, 256, 1.5, -1, '3', null]) {
      const r = core.validateSong(song8(6, [{ row: 1, value: 9, frame }]));
      expect(r.ok, String(frame)).toBe(false);
      expect(r.errors.join(' '), String(frame)).toContain('events[0].frame');
    }
    const two = core.validateSong(song8(6, [{ row: 1, value: 9, frame: 2 }, { row: 1, value: 8, frame: 4 }]));
    expect(two.ok).toBe(false);
    expect(two.errors.join(' ')).toContain('has an event marker already');
    const odd = core.validateSong(song8(6, [{ row: 1, value: 9, at: 2 }]));
    expect(odd.ok).toBe(false);
    expect(odd.errors.join(' ')).toContain('unknown field at');
  });
});

describe('the sequencer fires a marker on its frame (14.1.1, 14.1.10 point 2)', () => {
  it('a marker with no frame fires on the frame its row starts, as before', () => {
    expect(fired(song8(6, [{ row: 0, value: 1 }, { row: 5, value: 2 }]))).toEqual([{ frame: 0, value: 1 }, { frame: 30, value: 2 }]);
  });
  it('a later frame fires that many frames after the row starts, at speeds 1, 2, 3, 6 and 7, on every frame of the row', () => {
    for (const speed of [1, 2, 3, 6, 7]) {
      for (let f = 1; f < speed; f++) {
        expect(fired(song8(speed, [{ row: 2, value: 7, frame: f }])), `speed ${speed} frame ${f}`).toEqual([{ frame: 2 * speed + f, value: 7 }]);
      }
    }
  });
  it('a row shorter than the frame fires on its last frame', () => {
    expect(fired(song8(3, [{ row: 2, value: 7, frame: 9 }]))).toEqual([{ frame: 6 + 2, value: 7 }]);
    expect(fired(song8(1, [{ row: 4, value: 7, frame: 200 }]))).toEqual([{ frame: 4, value: 7 }]);
  });
  it('a speed item on the row itself sets the row\'s length first, in any channel (the row lasts its new speed)', () => {
    const shorter = song8(6, [{ row: 2, value: 7, frame: 5 }], { C: { 2: { effects: [{ type: 'speed', frames: 2 }] } } });
    expect(fired(shorter)[0]).toEqual({ frame: 12 + 1, value: 7 });
    const longer = song8(2, [{ row: 2, value: 7, frame: 5 }], { B: { 2: { effects: [{ type: 'speed', frames: 9 }] } } });
    expect(fired(longer)[0]).toEqual({ frame: 4 + 5, value: 7 });
  });
  it('the loop plays the marker on its frame each time round', () => {
    const s = song8(4, [{ row: 7, value: 3, frame: 2 }, { row: 0, value: 4, frame: 3 }]);
    s.positions = [0, 0];
    s.loopPosition = 1;
    expect(fired(s)).toEqual([{ frame: 3, value: 4 }, { frame: 30, value: 3 }, { frame: 35, value: 4 }, { frame: 62, value: 3 }]);
  });
});

describe('the project file (14.1.10 point 4, FMT-029)', () => {
  it('a song with no marker on a later frame is written at layout 23, byte for byte as before', () => {
    const s = song8(6, [{ row: 1, value: 9 }]);
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    expect(JSON.parse(w.text).version).toBe(23);
    expect(core.PROJECT_VERSION).toBe(23);
  });
  it('a song with one is written at layout 24 and read back exactly', () => {
    const s = song8(6, [{ row: 1, value: 9, frame: 4 }]);
    const w = core.writeProject(s);
    expect(JSON.parse(w.text).version).toBe(24);
    expect(core.PROJECT_LATEST).toBe(24);
    const r = core.readProject(w.text);
    expect(r.ok).toBe(true);
    expect(r.version).toBe(24);
    expect(r.song.patterns[0].events).toEqual([{ row: 1, value: 9, frame: 4 }]);
    expect(fired(r.song)).toEqual(fired(s));
  });
  it('the stored layout 24 file (tests/fixtures/event-frames/layout-24.json) opens, fires each marker on its frame and saves again the same', () => {
    const text = require('node:fs').readFileSync('tests/fixtures/event-frames/layout-24.json', 'utf8').trim();
    const r = core.readProject(text);
    expect(r.ok).toBe(true);
    expect(r.version).toBe(24);
    // Speed 6: row 0's marker on frame 0, row 2's on its frame 3, row 5's
    // (frame 9) on the row's last frame, 5.
    expect(fired(r.song).slice(0, 3)).toEqual([{ frame: 0, value: 1 }, { frame: 15, value: 2 }, { frame: 35, value: 3 }]);
    const again = JSON.parse(core.writeProject(r.song).text);
    again.savedWith = '';
    expect(JSON.stringify(again)).toBe(text);
  });
  it('layout 23 files open as before; a layout above 24 is from a newer app; below 23 from before release 1', () => {
    const s = song8(6, [{ row: 1, value: 9 }]);
    const file = JSON.parse(core.writeProject(s).text);
    expect(core.readProject(JSON.stringify(file)).ok).toBe(true);
    const newer = core.readProject(JSON.stringify(Object.assign({}, file, { version: 25 })));
    expect(newer.ok).toBe(false);
    expect(newer.error).toContain('newer version');
    const older = core.readProject(JSON.stringify(Object.assign({}, file, { version: 22 })));
    expect(older.ok).toBe(false);
    expect(older.beforeRelease).toBe(true);
  });
});

describe('the edits that move or copy a marker keep its frame (existing editing keeps working)', () => {
  it('a marker given a new value keeps its frame; one taken off and put back has none', () => {
    const p = song8(6, [{ row: 1, value: 9, frame: 4 }]).patterns[0];
    expect(T.setEvent(p, 1, 12)).toBe(true);
    expect(p.events).toEqual([{ row: 1, value: 12, frame: 4 }]);
    T.setEvent(p, 1, null);
    T.setEvent(p, 1, 12);
    expect(p.events).toEqual([{ row: 1, value: 12 }]);
  });
  it('rows put in or taken out move a marker with its frame', () => {
    const s = song8(6, [{ row: 1, value: 9, frame: 4 }, { row: 5, value: 3 }]);
    T.deleteRow(gridOf(s.patterns[0]), [0, 1, 2], 0);
    expect(s.patterns[0].events).toEqual([{ row: 0, value: 9, frame: 4 }, { row: 4, value: 3 }]);
    T.insertRow(gridOf(s.patterns[0]), [0, 1, 2], 0);
    expect(s.patterns[0].events).toEqual([{ row: 1, value: 9, frame: 4 }, { row: 5, value: 3 }]);
  });
  it('a block copied and pasted carries its markers\' frames, and its text form too', () => {
    const s = song8(6, [{ row: 1, value: 9, frame: 4 }]);
    const block = T.copyBlock(gridOf(s.patterns[0]), { channel: 0, row: 0 }, { channel: 2, row: 3 }, s);
    expect(block.events).toEqual([{ row: 1, value: 9, frame: 4 }]);
    const back = T.blockFromText(T.blockToText(block));
    expect(back).not.toBe(null);
    expect(back.events).toEqual([{ row: 1, value: 9, frame: 4 }]);
    const t = song8(6, [{ row: 3, value: 2 }]);
    T.pasteBlock(gridOf(t.patterns[0]), back, { channel: 0, row: 2 }, { samples: t.samples.length, ornaments: t.ornaments.length, song: t });
    expect(t.patterns[0].events).toEqual([{ row: 3, value: 9, frame: 4 }]);
    expect(core.validateSong(t).ok).toBe(true);
    expect(T.blockFromText(T.blockToText({ rows: 4, channels: block.channels, events: [{ row: 1, value: 9, frame: 0 }] }))).toBe(null);
    expect(T.blockFromText(T.blockToText({ rows: 4, channels: block.channels, events: [{ row: 1, value: 9, frame: 256 }] }))).toBe(null);
  });
  it('doubling, halving and shortening a block keep each marker\'s frame', () => {
    const s = song8(6, [{ row: 2, value: 9, frame: 4 }, { row: 6, value: 3, frame: 1 }]);
    expect(P.double(s, 0)).toBe(true);
    expect(s.patterns[0].events).toEqual([{ row: 4, value: 9, frame: 4 }, { row: 12, value: 3, frame: 1 }]);
    expect(P.halve(s, 0)).toBe(true);
    expect(s.patterns[0].events).toEqual([{ row: 2, value: 9, frame: 4 }, { row: 6, value: 3, frame: 1 }]);
    expect(P.setLength(s, 0, 4)).toBe(true);
    expect(s.patterns[0].events).toEqual([{ row: 2, value: 9, frame: 4 }]);
  });
  it('the song cut at its loop end keeps each marker\'s frame (core.loopCut)', () => {
    const s = song8(6, [{ row: 2, value: 9, frame: 4 }, { row: 6, value: 3 }]);
    s.positions = [0, 0];
    s.loopPosition = 0;
    s.loopEnd = { position: 1, row: 4 };
    const check = core.validateSong(s);
    if (!check.ok) throw new Error(check.errors[0]);
    const cut = core.loopCut(s);
    const all = cut.patterns.flatMap((p) => p.events || []);
    expect(all.some((e) => e.value === 9 && e.frame === 4)).toBe(true);
    expect(fired(cut).slice(0, 3)).toEqual(fired(s).slice(0, 3));
  });
});
