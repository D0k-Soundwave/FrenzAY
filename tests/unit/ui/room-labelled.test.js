// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-037, VCH-010, FMT-035, UIX-026, ARC-001. Only what can play is
// offered, from the edit-time plan (foundation 1.8): the room
// maps of the piano roll and the drum grid (ui.rollModel.roomMap,
// ui.drumModel.roomMap) read a labelled block (a block of parts written as
// labelled cells, core.planCells.place) by its edit-time plan: its written
// intent held as parts (core.planEdits.asParts), planned from the edits' own
// input. Per kind (note, chord, drum hit, roll, echo, trick), on the 128K and
// the Pentagon: every place offered, written there by Pro's edits on a
// labelled block (core.planEdits: a drawn note, a pasted chord note, hit or
// rolled hit) and played (core.sequenceSong), is heard; no place that would not
// play is offered (written there, nothing of the block's frames changes). A
// roll count is offered only where the step's frames play it, every quick hit
// heard (no roll of 4 at speed 2). The labelled block's map gives the answers a
// block of parts holding the same notes gives (the parts branch is unchanged
// and has its own tests); asking changes nothing.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { App, core, C, clone, pair } = require('../../helpers/plan-edits-check.js');

const roll = App.ui.rollModel;
const drums = App.ui.drumModel;
const pace = (s) => core.songPace(s);
const starts = (s) => core.rowStarts(s, 0, pace(s));
const play = (s) => C.play(clone(s));

// The pitch class a channel's tone plays in a frame, or null where the
// channel is silent or its tone is off.
function pitchClass(f, c, clock) {
  if ((f[8 + c] & 0x1f) === 0) return null;
  if ((f[7] >> c) & 1) return null;
  const period = f[2 * c] | ((f[2 * c + 1] & 0x0f) << 8);
  if (!period) return null;
  const note = Math.round(69 + 12 * Math.log2(clock / (16 * period) / 440));
  return ((note % 12) + 12) % 12;
}
// How many channel-frames of [from, to) sound pitch class pc.
function sounding(frames, from, to, pc, clock) {
  let n = 0;
  for (let i = from; i < to && i < frames.length; i++) for (let c = 0; c < 3; c++) if (pitchClass(frames[i], c, clock) === pc) n++;
  return n;
}
const sameFrames = (a, b) => JSON.stringify(C.textOf(a)) === JSON.stringify(C.textOf(b));
const framesDiffer = (a, b, from, to) => {
  const x = C.textOf(a), y = C.textOf(b);
  for (let i = from; i < to; i++) if (x[i] !== y[i]) return true;
  return false;
};

// A clip of one thing copied from a labelled block holding only it (Pro's
// copy, core.planEdits.copy): a magic paste of it (core.planEdits.paste) sends
// it to its own part and keeps what is already there, so the block then holds
// exactly one thing more, as the map asks.
function clipOf(machine, parts, rows, speed) {
  const src = pair(machine, parts, { speed }).labelled;
  return core.planEdits.copy(src, 0, { rows: [0, rows - 1], channels: [0, 2] });
}
function pasted(L, row, clip) {
  const X = clone(L);
  const r = core.planEdits.paste(X, 0, { channel: 0, row }, clip, { magic: true });
  expect(core.validateSong(X).errors).toEqual([]);
  return { X, r };
}

const busyDrums = [];
for (let row = 0; row < 16; row++) if (row < 10 || row > 11) busyDrums.push({ row, drum: 'kick' });
// A busy block at speed 2 (a kick on nearly every step: chords have no room),
// a band at speed 6 (drums take turns), and a block with a chord held under drums.
const BUSY = { tune: [{ row: 0, length: 16, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 45 }], drums: busyDrums };
const BAND = { tune: [{ row: 0, length: 4, note: 76, sound: 'plain' }, { row: 8, length: 4, note: 74, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 45 }], drums: [{ row: 4, drum: 'kick' }, { row: 12, drum: 'snare' }, { row: 9, drum: 'hat' }] };
const HELD = { tune: [{ row: 0, length: 16, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 45 }], chords: [{ row: 8, length: 8, note: 60 }, { row: 8, length: 8, note: 64 }] };
// A chord of three notes held under the Tune and the Bass: its E is the
// Tune's (shared), its C and G take turns on the one channel left (FMT-038).
const TURN = { tune: [{ row: 0, length: 16, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 45 }], chords: [{ row: 8, length: 8, note: 60 }, { row: 8, length: 8, note: 64 }, { row: 8, length: 8, note: 67 }] };
// An echoed Tune note (its Echo is with the cross-part decisions: a labelled
// block holds no Echo yet, so its map counts the room its cells really have).
const ECHO = { tune: [{ row: 0, length: 2, note: 76, sound: 'plain', moves: { echo: true } }, { row: 8, length: 2, note: 74, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 45 }], drums: [{ row: 4, drum: 'kick' }] };

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';

  describe('only what can play is offered in a labelled block: the map reads its edit-time plan' + on, () => {
    it('a labelled block gets the answers of the block of parts it was written from, at every place, and asking changes nothing' + on, () => {
      for (const [parts, speed] of [[BUSY, 2], [BAND, 6], [HELD, 6]]) {
        const pr = pair(m, parts, { speed });
        const before = JSON.stringify(pr.labelled);
        for (const len of [1, 3]) {
          const a = roll.roomMap(pr.parts, 0, 'chords', len);
          const b = roll.roomMap(pr.labelled, 0, 'chords', len);
          for (let row = 0; row < 16; row++) for (const note of [57, 60, 61, 64, 76]) {
            const x = a.at(row, note), y = b.at(row, note);
            expect([y.state, y.ways], 'chords row ' + row + ' note ' + note + ' length ' + len).toEqual([x.state, x.ways]);
          }
        }
        const da = drums.roomMap(pr.parts, 0);
        const db = drums.roomMap(pr.labelled, 0);
        for (const d of ['kick', 'snare', 'hat']) for (let step = 0; step < 16; step++) {
          const x = da.at(d, step), y = db.at(d, step);
          expect([y.state, y.ways], d + ' step ' + step).toEqual([x.state, x.ways]);
        }
        expect(JSON.stringify(pr.labelled)).toBe(before);
        expect(core.planEdits.isLabelled(pr.labelled, 0)).toBe(true);
      }
    });

    it('a note being moved is not counted against itself (its place in the intent\'s list)' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 4, note: 60 }], drums: [{ row: 0, drum: 'kick' }] }, { speed: 6 });
      const a = roll.roomMap(pr.parts, 0, 'chords', 4, { leave: { part: 'chords', index: 0 } });
      const b = roll.roomMap(pr.labelled, 0, 'chords', 4, { leave: { part: 'chords', index: 0 } });
      for (let row = 0; row < 16; row += 2) expect(b.at(row, 60).state, 'row ' + row).toBe(a.at(row, 60).state);
      expect(b.at(8, 60).state).toBe('room');
    });
  });

  describe('note: a Tune or Bass note drawn where it is offered is heard' + on, () => {
    it('the Tune and the Bass are offered every step (each keeps a channel), and a note drawn there (core.planEdits.write) is heard' + on, () => {
      for (const [parts, speed] of [[BUSY, 2], [BAND, 6]]) {
        const L = pair(m, parts, { speed }).labelled;
        const homes = core.partCells.homes(core.planEdits.asParts(L, 0), 0);
        const clock = L.target.clock;
        for (const [part, note] of [['tune', 73], ['bass', 37]]) {
          const map = roll.roomMap(L, 0, part, 2);
          for (let row = 0; row < 15; row++) {
            expect(map.at(row, note).state, part + ' row ' + row).toBe('room');
            const X = clone(L);
            const r = core.planEdits.write(X, 0, { kind: 'add', channel: homes[part], row, length: 2, note }, { lastPart: part });
            expect(r.landed && r.landed.part, part + ' row ' + row).toBe(part);
            expect(core.validateSong(X).errors).toEqual([]);
            const s = starts(X);
            expect(sounding(play(X), s[row], s[row + 2], note % 12, clock) > 0, part + ' heard at row ' + row).toBe(true);
          }
        }
      }
    });
  });

  describe('chord and trick: a Chords note pasted where it is offered is heard, and nowhere else is offered' + on, () => {
    it('room, room by taking turns with the drums, room by sharing a note, and no room: each as the written block plays it' + on, () => {
      const seen = {};
      for (const [parts, speed] of [[BUSY, 2], [BAND, 6]]) {
        const L = pair(m, parts, { speed }).labelled;
        const clock = L.target.clock;
        const was = play(L);
        for (const len of [1, 2]) {
          const map = roll.roomMap(L, 0, 'chords', len);
          for (const note of [61, 57]) {
            const clip = clipOf(m, { chords: [{ row: 0, length: len, note }] }, len, speed);
            for (let row = 0; row + len <= 16; row++) {
              const a = map.at(row, note);
              const label = 'speed ' + speed + ' length ' + len + ' note ' + note + ' row ' + row + ': ' + a.state + ' ' + a.ways.join(',');
              seen[a.state + ':' + a.ways.join(',')] = true;
              const { X } = pasted(L, row, clip);
              const now = play(X);
              const s = starts(X);
              if (a.state === 'none') {
                expect(sameFrames(now, was), label).toBe(true);
              } else if (a.ways.includes('shared')) {
                expect(sounding(now, s[row], s[row + len], note % 12, clock) > 0, label).toBe(true);
              } else {
                expect(sounding(now, s[row], s[row + len], note % 12, clock) > sounding(was, s[row], s[row + len], note % 12, clock), label).toBe(true);
              }
            }
          }
        }
      }
      // Every kind the map answers was met.
      for (const k of ['room:', 'none:', 'trick:turns', 'trick:shared']) expect(Object.keys(seen).some((x) => x.startsWith(k)), k).toBe(true);
    });
  });

  describe('chord in turn: a block holding a chord in turn (a note and an ornament) is offered as its block of parts is, and every place offered is heard (FMT-038)' + on, () => {
    it('the chord in turn plays every note, is an ornament of the song\'s list and no instrument, and the map gives the block of parts\' answers at every place' + on, () => {
      const pr = pair(m, TURN, { speed: 6 });
      const L = pr.labelled;
      const clock = L.target.clock;
      const s0 = starts(L);
      const was = play(L);
      for (const pc of [0, 4, 7]) expect(sounding(was, s0[8], was.length, pc, clock) > 0, 'chord pitch class ' + pc).toBe(true);
      expect(L.ornaments.length, 'the chord in turn is an ornament of the song\'s list').toBe(pr.parts.ornaments.length + 1);
      expect(L.samples.length, 'no instrument made').toBe(pr.parts.samples.length);
      const before = JSON.stringify(L);
      for (const len of [1, 3]) {
        const a = roll.roomMap(pr.parts, 0, 'chords', len);
        const b = roll.roomMap(L, 0, 'chords', len);
        for (let row = 0; row < 16; row++) for (const note of [57, 61, 62, 69]) {
          const x = a.at(row, note), y = b.at(row, note);
          expect([y.state, y.ways], 'chords row ' + row + ' note ' + note + ' length ' + len).toEqual([x.state, x.ways]);
        }
      }
      expect(JSON.stringify(L)).toBe(before);
    });

    it('a Chords note pasted into the block where it is offered is heard, and nowhere else is offered' + on, () => {
      const L = pair(m, TURN, { speed: 6 }).labelled;
      const clock = L.target.clock;
      const was = play(L);
      let offered = 0;
      for (const len of [1, 2]) {
        const map = roll.roomMap(L, 0, 'chords', len);
        const clip = clipOf(m, { chords: [{ row: 0, length: len, note: 62 }] }, len, 6);
        for (let row = 0; row + len <= 16; row++) {
          // A magic paste keeps what is there (core.partCells.paste): on the
          // chord's own start row it adds nothing, so that row asks the paste, not the map.
          if (row === 8) continue;
          const a = map.at(row, 62);
          const label = 'length ' + len + ' row ' + row + ': ' + a.state + ' ' + a.ways.join(',');
          const { X } = pasted(L, row, clip);
          const now = play(X);
          const s = starts(X);
          const to = row + len < s.length ? s[row + len] : now.length;
          if (a.state === 'none') {
            expect(sameFrames(now, was), label).toBe(true);
            continue;
          }
          offered++;
          expect(sounding(now, s[row], to, 2, clock) > 0, label).toBe(true);
          expect(X.ornaments.length <= core.PT3_LIMITS.ornaments, label).toBe(true);
        }
      }
      expect(offered > 0).toBe(true);
    });
  });

  describe('echo: a block written from parts holding an Echo is offered the room its cells have' + on, () => {
    it('the labelled block holds no Echo yet (written with the cross-part decisions), so its map counts none, and every chord place it offers is heard' + on, () => {
      const pr = pair(m, ECHO, { speed: 6 });
      const L = pr.labelled;
      expect(core.planCells.intent(L, 0).parts.tune.every((n) => n.moves === undefined)).toBe(true);
      const clock = L.target.clock;
      const was = play(L);
      const map = roll.roomMap(L, 0, 'chords', 2);
      const clip = clipOf(m, { chords: [{ row: 0, length: 2, note: 61 }] }, 2, 6);
      for (let row = 0; row < 15; row++) {
        const a = map.at(row, 61);
        const { X } = pasted(L, row, clip);
        const now = play(X);
        const s = starts(X);
        if (a.state === 'none') expect(sameFrames(now, was), 'row ' + row).toBe(true);
        else expect(sounding(now, s[row], s[row + 2], 1, clock) > 0, 'row ' + row + ' ' + a.state).toBe(true);
      }
    });

    it('Thicken\'s second layer is not offered in a labelled block: its cells do not play it yet' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 4, note: 72 }] }, { speed: 6, thicken: true });
      const a = roll.roomMap(pr.parts, 0, 'tune', 2);
      const b = roll.roomMap(pr.labelled, 0, 'tune', 2);
      expect([4, 8, 12].some((row) => a.at(row, 76).thick)).toBe(true);
      for (let row = 0; row < 16; row++) {
        expect(b.at(row, 76).state).toBe('room');
        expect(b.at(row, 76).thick, 'row ' + row).toBe(false);
      }
    });
  });

  describe('drum hit and trick: a hit pasted where a box is offered is heard, and no other box is offered' + on, () => {
    it('room, room by a trick and no room, as the written block plays it' + on, () => {
      const seen = {};
      for (const [parts, speed] of [[BUSY, 2], [BAND, 6], [HELD, 6]]) {
        const L = pair(m, parts, { speed }).labelled;
        const was = play(L);
        const map = drums.roomMap(L, 0);
        const taken = {};
        (parts.drums || []).forEach((h) => { taken[h.drum + ':' + h.row] = true; });
        for (const d of ['snare', 'hat']) {
          const clip = clipOf(m, { drums: [{ row: 0, drum: d }] }, 1, speed);
          for (let step = 0; step < 16; step++) {
            if (taken[d + ':' + step]) continue;
            const a = map.at(d, step);
            seen[a.state] = true;
            const label = 'speed ' + speed + ' ' + d + ' step ' + step + ': ' + a.state + ' ' + a.ways.join(',');
            const { X } = pasted(L, step, clip);
            const now = play(X);
            const s = starts(X);
            if (a.state === 'none') expect(sameFrames(now, was), label).toBe(true);
            else expect(framesDiffer(now, was, s[step], s[step + 1]), label).toBe(true);
          }
        }
      }
      for (const k of ['room', 'trick', 'none']) expect(!!seen[k], k).toBe(true);
    });
  });

  describe('roll: a roll count is offered only where the step\'s frames play it' + on, () => {
    it('every count offered, pasted and played, plays each of its quick hits; a count not offered plays nothing more than one offered' + on, () => {
      for (const [parts, speed] of [[BAND, 2], [BAND, 3], [BAND, 6], [BUSY, 2]]) {
        const L = pair(m, parts, { speed }).labelled;
        const map = drums.roomMap(L, 0);
        const taken = {};
        (parts.drums || []).forEach((h) => { taken[h.drum + ':' + h.row] = true; });
        const clips = [1, 2, 3, 4].map((n) => clipOf(m, { drums: [Object.assign({ row: 0, drum: 'snare' }, n > 1 ? { roll: n } : {})] }, 1, speed));
        for (const step of [0, 2, 5, 9, 13]) {
          if (taken['snare:' + step]) continue;
          const offered = map.rolls('snare', step);
          const label = 'speed ' + speed + ' step ' + step;
          if (map.at('snare', step).state === 'none') { expect(offered, label).toEqual([]); continue; }
          const played = clips.map((clip) => play(pasted(L, step, clip).X));
          const s = starts(L);
          const frames = s[step + 1] - s[step];
          // Only counts the step has a frame for.
          expect(offered.every((n) => n <= frames), label + ' offered ' + offered.join(',')).toBe(true);
          for (let n = 2; n <= 4; n++) {
            const at = core.rollFrames(frames, n);
            if (offered.includes(n)) {
              // Each quick hit starts the drum again: its frame differs from the single hit's.
              for (let k = 1; k < n; k++) expect(framesDiffer(played[n - 1], played[0], s[step] + at[k], s[step] + at[k] + 1), label + ' roll ' + n + ' hit ' + (k + 1)).toBe(true);
            } else {
              // Not offered: it plays as a count offered or a single hit, nothing more.
              const same = [1].concat(offered).some((k) => sameFrames(played[n - 1], played[k - 1]));
              expect(same, label + ' roll ' + n + ' not offered').toBe(true);
            }
          }
          if (frames >= 4) expect(offered, label).toEqual([2, 3, 4]);
          if (frames === 2) expect(offered, label).toEqual([2]);
        }
      }
    });
  });
}
