// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's game build complete (EXP-017, EXP-009, EXP-010,
// EXP-013; docs/specs/mixed-player-spec.md 6.1, 6.3, 7, 8, 14 and section
// 15): the song address (start + 15, read once by Start), events on any
// frame and inside calls (shared item bit 4), the music volume and fade,
// the .asm and the binary through the game export's writers, the scratch
// range the .asm names, the contended bound and the ready check's figures,
// run in the test-only Z80 core on the 128K and the Pentagon. Test 10
// (game-extras.md section 5 for this player), test 5 (a replayed run with
// another event value refused), test 14 (placement; the .asm by two
// assemblers equals the binary), test 15 (processor state and stack), and
// tests 1, 2 and 6 for the builds with each part; the zero-cost rule
// (design note 3.1) for the builds without them. The mixed form stays
// test-only: no export picks it unasked. REQ: EXP-017, EXP-009, EXP-010,
// EXP-013, EXP-008, EXP-011, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const MS = require('../helpers/mixed-songs.js');
const { songs, threePasses, loopRule, checkWrites, ORDER, gamePartBuilds } = MS;

const SHIPPED = G.shippedSongs();
const App = global.App;
load('src/ui/strings.js');
load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
load('src/formats/mixed.js');
load('src/players/index.js');
load('src/players/game-bin.js');
load('src/players/game-asm.js');
load('src/formats/game.js');
const F = App.formats;
const t = App.ui.t;

const ROOT = path.resolve(__dirname, '..', '..');
const MACHINES = { ZX128: '128k', PENTAGON: 'pentagon' };
const NO_WRITE = 0xff;
const START_REGS = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0];
const ALL = songs();
const song = (id) => SHIPPED.find(([x]) => x === id)[1];

// A song with event markers on its rows (game-extras.md 3): row 0 of every
// pattern, and row 5 one frame into the row (EXP-009, any frame).
function withEvents(s0) {
  const s = JSON.parse(JSON.stringify(s0));
  (s.patterns || []).forEach((p, i) => {
    p.events = [{ row: 0, value: 1 + (i % 250) }];
    if (p.rows > 5) p.events.push({ row: 5, value: 200, frame: 1 });
  });
  return s;
}

// The game block in the core: Start, then before each Play call what the
// game writes (Volume target, Fade speed), then Play. Gives each call's
// frame, writes, T and the block's Event, Event count and Volume now.
function runGame(r, model, count, control, onCall) {
  const m = z80.createMachine({ model });
  m.load(r.address, r.bin);
  if (r.apart) m.load(r.songAddress, r.songBin);
  m.call(r.entries.start);
  const out = { frames: [], calls: [], game: [], m };
  for (let i = 0; i < count; i++) {
    const c = control ? control(i) : null;
    if (c && c.target !== undefined) m.poke(r.entries.volumeTarget, c.target);
    if (c && c.speed !== undefined) m.poke(r.entries.fadeSpeed, c.speed);
    if (onCall) onCall(m, i);
    const x = m.call(r.entries.play);
    out.calls.push(x);
    out.frames.push(z80.snapshot(m.ay.regs, x.writes));
    out.game.push({ event: m.peek(r.entries.event), count: m.peek(r.entries.eventCount), volumeNow: m.peek(r.entries.volumeNow) });
  }
  return out;
}

// Every frame against the frames wanted, as many as wanted (the shared check).
const sameFrames = (actual, expected, what) => MS.sameFrames(actual, expected, what, true);

// The song frame each Play call plays: the song, then its loop twice more.
function songFrame(r, i) {
  const n = r.frames.length;
  return i < n ? i : r.loopFrame + ((i - n) % (n - r.loopFrame));
}

// What Event and Event count hold after each Play call, from the engine's
// list of events (game-extras.md 5, first point).
function expectedEvents(r, count) {
  const at = new Map(r.events.map((e) => [e.frame, e.value]));
  let ev = 0;
  let n = 0;
  const out = [];
  for (let i = 0; i < count; i++) {
    const v = at.get(songFrame(r, i));
    if (v !== undefined) { ev = v; n = (n + 1) & 0xff; }
    out.push({ event: ev, count: n });
  }
  return out;
}

// game-extras.md section 2: a volume lowered by 15 - Volume now, never
// below 0; with the buzz bit as it is while Volume now is above 0, else 0.
const lowered = (v, V) => (v & 16 ? (V > 0 ? v : 0) : Math.max(0, v + V - 15));
// Volume now after each call, by section 2's rule, written here from the
// rule and not from the player: one step towards the target every Fade
// speed frames, at once when it is 0; the count starts again at the target.
function expectedVolume(control, count) {
  let V = 15;
  let target = 15;
  let speed = 0;
  let counted = 0;
  const out = [];
  for (let i = 0; i < count; i++) {
    const c = control ? control(i) : null;
    if (c && c.target !== undefined) target = c.target;
    if (c && c.speed !== undefined) speed = c.speed;
    const to = Math.min(15, target);
    if (to === V) counted = 0;
    else if (speed === 0) V = to;
    else if (++counted >= speed) { counted = 0; V += to > V ? 1 : -1; }
    out.push(V);
  }
  return out;
}
function loweredFrames(frames, volumes) {
  return frames.map((f, i) => {
    const x = Uint8Array.from(f);
    for (let k = 8; k <= 10; k++) x[k] = lowered(f[k], volumes[i]);
    return x;
  });
}

// Test 2 with the fade (6.5 step 6): the writes before the rewrite in the
// order of 6.5; where Volume now moved, R8, R9 and R10 once more, then R7
// only, last.
function checkFadeWrites(calls, moved, what) {
  calls.forEach((w, i) => {
    let body = w;
    if (moved[i]) {
      const r7 = body.length && body[body.length - 1].reg === 7 ? 1 : 0;
      const tail = body.slice(body.length - r7 - 3, body.length - r7).map((x) => x.reg);
      if (tail.join() !== '8,9,10') throw new Error(`${what}: Play call ${i}: the rewrite is not R8, R9, R10 before R7`);
      body = body.slice(0, body.length - r7 - 3).concat(body.slice(body.length - r7));
    }
    let last = -1;
    for (const x of body) {
      const at = ORDER.indexOf(x.reg);
      if (at <= last) throw new Error(`${what}: Play call ${i} writes R${x.reg} out of order`);
      last = at;
    }
  });
}

describe('events (section 7, test 10): every song with event markers, Event and Event count after each Play call', () => {
  for (const [id, s0] of ALL) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: Small and Quick, every frame, every T, the loop three times`, () => {
        const s = withEvents(s0);
        for (const player of ['smallest', 'quickest']) {
          const r = F.buildGame(s, { target: machine, form: 'mixed', player, effects: false });
          expect(r.ok, id).toBe(true);
          expect(r.events).toBe(r.mixed.packed.events);
          if (!r.events) continue;
          const built = r.mixed;
          const count = built.loops ? built.frames.length + 2 * (built.frames.length - built.loopFrame) : built.frames.length;
          const want = built.loops ? threePasses(built.frames, built.loopFrame) : built.frames;
          const z = runGame(r, MACHINES[machine], count);
          sameFrames(z.frames, want, `${id} ${player}`);
          const mine = F.playMixed(r.mixed.packed, count, { quick: player === 'quickest' });
          const ev = expectedEvents(built, count);
          for (let i = 0; i < count; i++) {
            if (z.game[i].event !== ev[i].event || z.game[i].count !== ev[i].count) throw new Error(`${id} ${player}: Play call ${i}: Event ${z.game[i].event}, count ${z.game[i].count}, against ${ev[i].event}, ${ev[i].count}`);
            if (mine.game[i].event !== ev[i].event || mine.game[i].count !== ev[i].count) throw new Error(`${id} ${player}: the app's own player's events at call ${i}`);
            if (z.calls[i].tstates !== mine.times[i]) throw new Error(`${id} ${player}: Play call ${i} took ${z.calls[i].tstates} T, the model says ${mine.times[i]}`);
          }
          checkWrites(z.calls.map((c) => c.writes), loopRule(built.frames, built.loopFrame, START_REGS, built.loops), START_REGS, id);
          expect(r.slowestT).toBe(Math.max(...z.calls.map((c) => c.tstates)) + r.contendedT);
        }
      });
    }
  }
});

describe('events in the packer (tests 4 and 5): on any frame, replayed inside calls, refused with another value', () => {
  // A run of 12 frames repeated four times, every frame different.
  const runFrames = (n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const f = new Uint8Array(14);
      const k = i % 12;
      f[0] = 20 + k * 7;
      f[1] = 1;
      f[7] = 0x3e;
      f[8] = 15 - k;
      f[6] = k;
      f[13] = NO_WRITE;
      out.push(f);
    }
    return out;
  };
  const frames = runFrames(48);
  const playBoth = (packed, count, events) => {
    const mine = F.playMixed(packed, count, {});
    const player = F.mixedPlayer(packed, {});
    const r = { address: player.origin, bin: Uint8Array.from([...player.bytes, ...packed.data]), apart: false,
      entries: { start: player.start, play: player.play, volumeTarget: player.labels.volume_target, fadeSpeed: player.labels.fade_speed, event: player.labels.event, eventCount: player.labels.event_count, volumeNow: player.labels.volume_now } };
    const z = runGame(r, '128k', count);
    sameFrames(z.frames, mine.frames, 'the Z80');
    const at = new Map(events.map((e) => [e.frame, e.value]));
    let ev = 0;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const v = at.get(i % frames.length);
      if (v !== undefined) { ev = v; n = (n + 1) & 255; }
      expect([z.game[i].event, z.game[i].count], 'call ' + i).toEqual([ev, n]);
      expect([mine.game[i].event, mine.game[i].count]).toEqual([ev, n]);
      expect(mine.times[i]).toBe(z.calls[i].tstates);
    }
    return mine;
  };

  it('an event on a middle frame of the run, the same value each time: replayed by calls, counted each time it plays', () => {
    const events = [3, 15, 27, 39].map((frame) => ({ frame, value: 77 }));
    const plain = F.packMixed(frames, { loops: false });
    const packed = F.packMixed(frames, { loops: false, events });
    expect(packed.events).toBe(true);
    expect(packed.eventItems).toBe(1);          // stored once; the other three replayed
    expect(packed.calls).toBe(plain.calls);
    expect(F.mixedPlayer(packed, {}).defines.EVENTS).toBe(true);
    expect(F.mixedPlayer(plain, {}).defines.EVENTS).toBe(undefined);
    playBoth(packed, frames.length, events);
  });

  it('a replayed run with another event value is refused: the place stores its own event (test 5)', () => {
    const events = [{ frame: 3, value: 77 }, { frame: 15, value: 77 }, { frame: 27, value: 78 }, { frame: 39, value: 77 }];
    const packed = F.packMixed(frames, { loops: false, events });
    // The run holding 77 is never replayed over the frame that needs 78.
    expect(packed.eventItems).toBe(2);
    playBoth(packed, frames.length, events);
    // Each event value 1 and 255, and an event alone on a frame (a Wait cut, 7.1).
    const still = [];
    for (let i = 0; i < 30; i++) {
      const f = new Uint8Array(14);
      f[7] = 0x3f;
      f[13] = NO_WRITE;
      still.push(f);
    }
    const ends = [{ frame: 0, value: 1 }, { frame: 17, value: 255 }];
    const p2 = F.packMixed(still, { loops: false, events: ends });
    expect(p2.streams[3].bytes).toBe(2 + 1 + 2 + 1);  // event, Wait, event, Wait
    const m2 = F.playMixed(p2, still.length, {});
    expect([m2.game[16].count, m2.game[17].event, m2.game[17].count]).toEqual([1, 255, 2]);
  });

  it('refuses event markers outside the song, out of range or two on one frame', () => {
    expect(() => F.packMixed(frames, { events: [{ frame: 48, value: 1 }] })).toThrow();
    expect(() => F.packMixed(frames, { events: [{ frame: 1, value: 0 }] })).toThrow();
    expect(() => F.packMixed(frames, { events: [{ frame: 1, value: 256 }] })).toThrow();
    expect(() => F.packMixed(frames, { events: [{ frame: 1, value: 3 }, { frame: 1, value: 4 }] })).toThrow();
  });

  it('the .tap (program build) holds no event code and its data no event item (7.5)', () => {
    const s = withEvents(song('starter blues'));
    const tape = F.buildMixed(s, { target: 'ZX128', prog: true, events: true });
    expect(tape.packed.events).toBe(false);
    expect(tape.player.defines.EVENTS).toBe(undefined);
    const game = F.buildMixed(s, { target: 'ZX128', events: true });
    expect(game.packed.events).toBe(true);
  });
});

describe('the music volume and fade (section 8, test 10)', () => {
  // The songs for the core's every-level run: one with the buzz, one with
  // the volume item, the longest shipped one and a PT3 song.
  const PICK = ['shipped starter blues', 'shipped demo', 'fixture envelope-bass', 'pt3 ' + fs.readdirSync(path.join(ROOT, 'tests/golden/pt3')).filter((n) => n.endsWith('.pt3')).sort()[0]];

  for (const machine of Object.keys(MACHINES)) {
    it(`each Volume now from 0 to 15, every frame of every song (the app's own player), and of four in the core, Small and Quick, on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}`, () => {
      for (const [id, s] of ALL) {
        const r = F.buildGame(s, { target: machine, form: 'mixed', fade: true, effects: false });
        expect(r.ok, id).toBe(true);
        expect(r.fade).toBe(true);
        const built = r.mixed;
        const want0 = built.loops ? threePasses(built.frames, built.loopFrame) : built.frames;
        for (let V = 0; V < 16; V++) {
          const control = (i) => (i === 0 ? { target: V, speed: 0 } : null);
          const vols = expectedVolume(control, want0.length);
          const want = loweredFrames(want0, vols);
          const mine = F.playMixed(r.mixed.packed, want0.length, { fade: true, control });
          sameFrames(mine.frames, want, `${id} at Volume now ${V}, the app's own player`);
          if (!PICK.includes(id)) continue;
          for (const player of ['smallest', 'quickest']) {
            const rr = player === 'smallest' ? r : F.buildGame(s, { target: machine, form: 'mixed', fade: true, player, effects: false });
            const z = runGame(rr, MACHINES[machine], want0.length, control);
            sameFrames(z.frames, want, `${id} ${player} at Volume now ${V}`);
            const m2 = F.playMixed(rr.mixed.packed, want0.length, { fade: true, control, quick: player === 'quickest' });
            for (let i = 0; i < want0.length; i++) {
              if (z.calls[i].tstates !== m2.times[i]) throw new Error(`${id} ${player} V ${V}: Play call ${i} took ${z.calls[i].tstates} T, the model says ${m2.times[i]}`);
              if (z.game[i].volumeNow !== vols[i]) throw new Error(`${id}: Volume now ${z.game[i].volumeNow} at call ${i}, the rule says ${vols[i]}`);
            }
          }
        }
      }
    });
  }

  // From 15 to 0 and back at speeds 0, 1 and 3, a target above 15 taken as
  // 15, a target changed half way: Volume now frame by frame, every frame,
  // every T, and the exporter's bound never below a measured frame.
  const FADES = {
    'speed 0': (i) => (i === 0 ? { target: 0, speed: 0 } : i === 40 ? { target: 15 } : null),
    'speed 1': (i) => (i === 0 ? { target: 0, speed: 1 } : i === 40 ? { target: 15 } : null),
    'speed 3': (i) => (i === 0 ? { target: 0, speed: 3 } : i === 70 ? { target: 15 } : i === 140 ? { target: 7, speed: 2 } : i === 170 ? { target: 99, speed: 1 } : null),
  };
  for (const [id, s] of ALL) {
    it(`${id}: fades from 15 to 0 and back at speeds 0, 1 and 3, both machines, Small and Quick, every frame and T, the bound above each`, () => {
      for (const machine of Object.keys(MACHINES)) {
        for (const player of ['smallest', 'quickest']) {
          const r = F.buildGame(s, { target: machine, form: 'mixed', fade: true, player, effects: false });
          const built = r.mixed;
          const want0 = built.loops ? threePasses(built.frames, built.loopFrame) : built.frames;
          for (const [name, control] of Object.entries(FADES)) {
            const vols = expectedVolume(control, want0.length);
            const z = runGame(r, MACHINES[machine], want0.length, control);
            sameFrames(z.frames, loweredFrames(want0, vols), `${id} ${machine} ${player} ${name}`);
            const mine = F.playMixed(r.mixed.packed, want0.length, { fade: true, control, quick: player === 'quickest' });
            const moved = vols.map((v, i) => v !== (i ? vols[i - 1] : 15));
            for (let i = 0; i < want0.length; i++) {
              if (z.game[i].volumeNow !== vols[i]) throw new Error(`${id} ${name}: Volume now ${z.game[i].volumeNow} at call ${i}, the rule says ${vols[i]}`);
              if (z.calls[i].tstates !== mine.times[i]) throw new Error(`${id} ${name} ${player}: Play call ${i} took ${z.calls[i].tstates} T, the model says ${mine.times[i]}`);
              if (r.slowestT - r.contendedT < z.calls[i].tstates) throw new Error(`${id} ${name}: the bound ${r.slowestT} is below call ${i}'s ${z.calls[i].tstates} T`);
              if (JSON.stringify(z.calls[i].writes) !== JSON.stringify(mine.writes[i])) throw new Error(`${id} ${name}: Play call ${i}'s writes differ from the app's own player`);
            }
            // The song's End frame writes no rewrite (6.5: R7 last).
            if (!built.loops) moved[built.frames.length - 1] = false;
            checkFadeWrites(z.calls.map((c) => c.writes), moved, `${id} ${name}`);
          }
        }
      }
    });
  }

  it('Volume now still moves once a song without a loop has ended, and nothing is written then', () => {
    // A song that ends (4.5.5): 60 frames, the volumes moving, A's End read
    // in the call after the last.
    const frames = [];
    for (let i = 0; i < 60; i++) {
      const f = new Uint8Array(14);
      f[0] = 100 + i;
      f[7] = 0x38;
      f[8] = i % 16;
      f[9] = 15 - (i % 16);
      f[10] = i & 1 ? 16 : 9;
      f[13] = NO_WRITE;
      frames.push(f);
    }
    const packed = F.packMixed(frames, { loops: false });
    for (const quick of [false, true]) {
      const player = F.mixedPlayer(packed, { fade: true, quick });
      const r = { address: player.origin, bin: Uint8Array.from([...player.bytes, ...packed.data]), apart: false,
        entries: { start: player.start, play: player.play, volumeTarget: player.labels.volume_target, fadeSpeed: player.labels.fade_speed, event: player.labels.event, eventCount: player.labels.event_count, volumeNow: player.labels.volume_now } };
      const n = frames.length;
      const control = (i) => (i === 20 ? { target: 3, speed: 2 } : i === n + 2 ? { target: 0, speed: 1 } : null);
      const z = runGame(r, '128k', n + 30, control);
      const vols = expectedVolume(control, n + 30);
      sameFrames(z.frames.slice(0, n), loweredFrames(frames, vols.slice(0, n)), 'the frames');
      expect(z.calls[n].writes.map((x) => x.reg)).toEqual([8, 9, 10, 7]);
      for (let i = n + 1; i < n + 30; i++) expect(z.calls[i].writes).toEqual([]);
      const mine = F.playMixed(packed, n + 30, { fade: true, control, quick });
      for (let i = 0; i < n + 30; i++) {
        expect(mine.times[i], 'call ' + i).toBe(z.calls[i].tstates);
        expect(mine.game[i].volumeNow).toBe(z.game[i].volumeNow);
      }
      // Volume now does not move in the call that reads the End (it ends
      // at the R7 step, 6.5); it moves in every call after, to the target.
      expect(z.game[n].volumeNow).toBe(z.game[n - 1].volumeNow);
      expect(z.game[n + 29].volumeNow).toBe(0);
    }
  });

  it('every new byte and code path fails when broken on purpose (game-extras.md 5)', () => {
    const s = withEvents(song('starter blues'));
    const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', fade: true, effects: false });
    const built = F.buildMixed(s, { target: 'ZX128', events: true });
    const count = 400;
    const control = FADES['speed 1'];
    const vols = expectedVolume(control, count);
    const want = loweredFrames(built.frames.slice(0, count), vols);
    const ev = expectedEvents(built, count);
    const check = (rr) => {
      const z = runGame(rr, '128k', count, control);
      sameFrames(z.frames, want, 'frames');
      for (let i = 0; i < count; i++) if (z.game[i].event !== ev[i].event || z.game[i].count !== ev[i].count || z.game[i].volumeNow !== vols[i]) throw new Error('the block at call ' + i);
    };
    check(r);
    const L = r.playerBuild.labels;
    const broken = (at, bytes) => { const b = Uint8Array.from(r.bin); b.set(bytes, at - r.address); return Object.assign({}, r, { bin: b }); };
    const find = (from, pattern) => { for (let a = from; a < r.end; a++) if (pattern.every((x, k) => r.bin[a - r.address + k] === x)) return a; return -1; };
    // Event count not counted (inc (hl) made nop), the event's value not
    // stored (ld (event),a made three nops), the lowering's floor (sub 15
    // made sub 14), the fade's count (inc a made nop), the rewrite (ret at
    // its start), Start's Volume now (its 15 made 14).
    const evAt = r.address + 10;
    const storeEv = find(r.address + 15, [0x32, evAt & 255, evAt >> 8, 0x21]);
    const incCount = find(storeEv, [0x34]);
    const sub15 = find(L.lower, [0xd6, 15]);
    const incFade = find(L.fade, [0x3c]);
    for (const [what, at, bytes] of [['event count', incCount, [0]], ['event value', storeEv, [0, 0, 0]], ['lowering', sub15, [0xd6, 14]],
      ['fade count', incFade, [0]], ['rewrite', L.rewrite, [0xc9]]]) {
      expect(at > 0, what).toBe(true);
      expect(() => check(broken(at, bytes)), what).toThrow();
    }
  });

  it('the block (6.1): start + 0 to + 14 the same in every game export, with and without the parts; the song address at + 15 only where the song is apart', () => {
    const s = withEvents(song('starter blues'));
    for (const [events, fade, apart, player] of [[false, false, false, 'smallest'], [true, false, false, 'smallest'], [false, true, false, 'quickest'], [true, true, true, 'smallest'], [true, true, true, 'quickest']]) {
      const r = F.buildGame(events ? s : song('starter blues'), { target: 'PENTAGON', form: 'mixed', fade, player, songAddress: apart ? 50000 : undefined, effects: false });
      const L = r.playerBuild.labels;
      expect([L.game_start, L.game_play, L.game_stop, L.finished, L.event, L.event_count, L.volume_target, L.fade_speed, L.volume_now].map((a) => a - r.address)).toEqual([0, 3, 6, 9, 10, 11, 12, 13, 14]);
      expect([r.events, r.fade, r.apart]).toEqual([events, fade, apart]);
      expect(Array.from(r.bin.subarray(0, 9).filter((_, i) => i % 3 === 0))).toEqual([0xc3, 0xc3, 0xc3]);
      expect(Array.from(r.bin.subarray(9, 15))).toEqual([0, 0, 0, 15, 0, 15]);
      if (apart) {
        expect(L.song_address - r.address).toBe(15);
        expect(r.bin[15] | (r.bin[16] << 8)).toBe(50000);
      } else expect(L.song_address).toBe(undefined);
    }
  });
});

describe('placement and the .asm (test 14): three places each, two assemblers', () => {
  const tools = [['sjasmplus', z80.assemblerPath() && ((s) => z80.assemble(s).bytes)], ['pasmo', z80.pasmoPath() && z80.assemblePasmo]];
  const PLACES = [
    // [player, song (null: after the player), working memory]: one paged, one odd, one a multiple of 256
    [49152, null, 0xf000], [33333, 50001, 0xe0e7], [24576, 0xd000, 0x7f00],
  ];
  for (const [id, s0] of ALL.filter(([x]) => x.startsWith('shipped') || x.startsWith('fixture') || x === 'pt3 ' + 'moonlight.pt3')) {
    it(`${id}: the player, the song and the working memory at three places each, Small and Quick, with every part: the same frames, and the .asm by two assemblers is the binary`, () => {
      const s = withEvents(s0);
      let checked = 0;
      for (const machine of Object.keys(MACHINES)) {
        const built = F.buildMixed(s, { target: machine, events: true });
        const count = built.loops ? built.frames.length + 2 * (built.frames.length - built.loopFrame) : built.frames.length;
        const want = built.loops ? threePasses(built.frames, built.loopFrame) : built.frames;
        PLACES.forEach(([address, songAddress, work], k) => {
          for (const player of ['smallest', 'quickest']) {
            for (const fade of [false, true]) {
              const r = F.buildGame(k === 2 && !fade ? s0 : s, { target: machine, form: 'mixed', address, songAddress: songAddress === null ? undefined : songAddress, work, player, fade, effects: false });
              if (!r.ok && r.id === 'export.game.past-end') continue;
              expect(r.ok, `${id} at ${address}: ${r.id}`).toBe(true);
              expect([r.address, r.work, r.songAddress]).toEqual([address, work, songAddress]);
              const z = runGame(r, MACHINES[machine], count);
              sameFrames(z.frames, want, `${id} ${machine} at ${address}, song ${songAddress}, work ${work}, ${player}`);
              const mine = F.playMixed(r.mixed.packed, count, { quick: player === 'quickest', fade, songAddr: r.apart });
              for (let i = 0; i < count; i++) if (z.calls[i].tstates !== mine.times[i]) throw new Error(`${id} at ${address} ${player}: Play call ${i} took ${z.calls[i].tstates} T, the model says ${mine.times[i]}`);
              const text = F.writeGameAsm(r, { prefix: 'm_', title: 'Neon Harbour', t });
              for (const [tool, assemble] of tools) {
                if (!assemble) continue;
                const bytes = assemble(`        ORG ${address}\n` + text);
                expect(bytes.length, `${tool} ${player} ${address}`).toBe(r.bin.length);
                expect(bytes.findIndex((b, i) => b !== r.bin[i]), `${tool} ${player} ${address} fade ${fade}: first byte that differs`).toBe(-1);
                checked++;
              }
            }
          }
        });
      }
      if (z80.assemblerPath() && z80.pasmoPath()) expect(checked).toBeGreaterThan(20);
    });
  }

  it('the .asm names the scratch range and the working memory; the header holds the figures and nothing from the forbidden list', () => {
    const s = withEvents(song('demo'));
    for (const player of ['smallest', 'quickest']) {
      const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', fade: true, player, work: 50001, effects: false });
      const text = F.writeGameAsm(r, { prefix: 'music_', title: 'Neon Harbour', t });
      expect(text).toContain('\nmusic_work EQU 50001\n');
      expect(text).toContain(`\nmusic_scratch EQU music_work+${r.scratch.from - r.work}\nmusic_scratch_size EQU 9\n`);
      expect(r.scratch.size).toBe(9);
      expect(r.playerBuild.labels.SCRATCH).toBe(r.scratch.from);
      // The scratch bytes hold nothing between Play calls: filled with junk
      // before every call, the frames are the same.
      const built = F.buildMixed(s, { target: 'ZX128', events: true });
      const want = threePasses(built.frames, built.loopFrame);
      const z = runGame(r, '128k', want.length, null, (m, i) => { for (let a = r.scratch.from; a <= r.scratch.to; a++) m.poke(a, (i * 37 + a) & 255); });
      sameFrames(z.frames, want, 'scratch filled with junk ' + player);
      const head = text.split('\n').filter((l) => l.startsWith(';')).join('\n');
      expect(head).toContain(t('asm.registers', { n: r.stack }));
      expect(head).toContain(t('asm.work', { n: r.workSize, label: 'music_work' }));
      expect(head).toContain(t('asm.size', { n: r.bytes }));
      expect(head).toContain(t('asm.slowest', { p: (Math.ceil(r.slowest * 1000) / 10).toFixed(1) }));
      expect(head).toContain(t(player === 'quickest' ? 'work-same-low-byte' : 'asm.work-change'));
      const low = text.toLowerCase();
      for (const word of [App.identity.name.toLowerCase(), 'licen', 'gpl', 'bsd', 'copyright', 'http', 'www.', 'soundwave', 'generated', 'made with']) expect(low.includes(word), word).toBe(false);
    }
  });
});

describe('the ready check\'s figures and the contended bound (14 point 4)', () => {
  it('the figures are the build\'s: sizes, ranges, entries, parts, the slowest frame exact (bound with the fade), the scratch range', () => {
    const s = withEvents(song('starter drumAndBass'));
    for (const fade of [false, true]) {
      const out = F.exportGame(s, { target: 'ZX128', form: 'mixed', fade, name: 'x', t, effects: false });
      expect(out.ok).toBe(true);
      const r = out.game;
      const ids = out.notes.map((n) => n.id);
      const note = (id) => out.notes.find((n) => n.id === id);
      expect(note('fits').values).toEqual({ song: r.data.length, player: r.playerBuild.size });
      expect(note('range').values).toEqual({ from: r.address, to: r.end - 1, wfrom: r.work, wto: r.workEnd - 1 });
      expect(note('form-asked').values).toEqual({ form: 'mixed' });
      expect(ids.includes('events-in')).toBe(true);
      expect(ids.includes('fade-in')).toBe(fade);
      expect(note('scratch').values.from).toBe(r.scratch.from);
      expect(note('time').values.p).toBe((Math.ceil(r.slowest * 1000) / 10).toFixed(1));
      expect(Array.from(out.bin)).toEqual(Array.from(r.bin));
      expect(r.bytes).toBe(r.playerBuild.size + r.data.length);
      expect(r.workSize).toBe(r.playerBuild.labels.work_end - r.work);
      // The slowest frame: exact without the fade (the most a measured
      // call takes), a bound with it (never below a measured call).
      const built = F.buildMixed(s, { target: 'ZX128', events: true });
      const z = runGame(r, '128k', built.frames.length + 2 * (built.frames.length - built.loopFrame));
      const most = Math.max(...z.calls.map((c) => c.tstates));
      if (fade) expect(r.slowestT).toBeGreaterThan(most - 1);
      else expect(r.slowestT).toBe(most);
      expect(r.contendedT).toBe(0);
    }
  });

  it('on the 128K, the player, song or working memory in contended memory counts each T past the first held-up one as 2.5 times itself; the Pentagon none', () => {
    const s = song('starter drumAndBass');
    const free = App.core.machines.machine('ZX128').contendedFrom;
    for (const [where, opts] of [['player', { address: 24576 }], ['song', { songAddress: 30000 }], ['working memory', { work: 0x7000 }], ['none', {}]]) {
      const r = F.buildGame(s, Object.assign({ target: 'ZX128', form: 'mixed', fade: true, effects: false }, opts));
      const plain = r.slowestT - r.contendedT;
      const want = where === 'none' ? 0 : Math.ceil(Math.max(0, plain - free) * 1.5);
      expect(r.contendedT, where).toBe(want);
      if (where !== 'none') expect(r.warnings).toContain('slow-memory');
      const p = F.buildGame(s, Object.assign({ target: 'PENTAGON', form: 'mixed', fade: true, effects: false }, opts));
      expect(p.contendedT, where).toBe(0);
    }
    // No song's slowest frame reaches the first held-up T when Play is called
    // at the interrupt, so the waits are 0 on every placement above; with
    // the held-up T moved earlier (Play called later in the frame), the
    // bound counts the rest as 2.5 times itself.
    const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', address: 24576, effects: false });
    expect(r.slowestT - r.contendedT).toBeLessThan(free);
    const machines = App.core.machines;
    App.core.machines = Object.assign({}, machines, { machine: (id) => Object.assign({}, machines.machine(id), id === 'ZX128' ? { contendedFrom: 1000 } : {}) });
    try {
      const late = F.buildGame(s, { target: 'ZX128', form: 'mixed', address: 24576, effects: false });
      expect(late.contendedT).toBe(Math.ceil((r.slowestT - 1000) * 1.5));
      expect(late.slowestT).toBe(r.slowestT + late.contendedT);
      expect(F.buildGame(s, { target: 'ZX128', form: 'mixed', address: 40000, work: 50000, effects: false }).contendedT).toBe(0);
    } finally { App.core.machines = machines; }
  });

  it('refuses the ROM, past the end and overlaps; song sets, Player only, the bank build and effects are later parts', () => {
    const s = song('starter blues');
    expect(F.buildGame(s, { form: 'mixed', address: 100 }).id).toBe('export.game.rom');
    expect(F.buildGame(s, { form: 'mixed', address: 65000 }).id).toBe('export.game.past-end');
    expect(F.buildGame(s, { form: 'mixed', address: 32768, work: 32800 }).id).toBe('export.game.overlap');
    expect(F.buildGame(s, { form: 'mixed', address: 32768, songAddress: 32800 }).id).toBe('export.game.overlap');
    expect(F.buildGame(s, { form: 'mixed', what: 'player' }).values.reason).toBe('not-built');
  });
});

describe('the processor and the stack (test 15) for the builds with every part', () => {
  it('Start, Play and Stop keep the alternate registers, IX, IY and the interrupt state, never write port #7FFD, and use no more stack than the .asm header states', () => {
    const s = withEvents(song('demo'));
    for (const player of ['smallest', 'quickest']) {
      for (const [fade, songAddress] of [[true, 50000], [true, undefined], [false, 50000]]) {
        const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', fade, player, songAddress, effects: false });
        const m = z80.createMachine({ model: '128k' });
        m.load(r.address, r.bin);
        if (r.apart) m.load(r.songAddress, r.songBin);
        const keep = ['a_prime', 'b_prime', 'c_prime', 'd_prime', 'e_prime', 'h_prime', 'l_prime', 'ix', 'iy', 'i', 'iff1', 'iff2', 'imode'];
        let deepest = 0;
        const call = (at, i) => {
          for (let a = 0x5f00 - 40; a < 0x5f00; a++) m.poke(a, 0xa5);
          m.setRegisters({ a_prime: 1, b_prime: 2, c_prime: 3, d_prime: 4, e_prime: 5, h_prime: 6, l_prime: 7, ix: 0x1234, iy: 0x5c3a, iff1: i & 1, iff2: i & 1, imode: 1 });
          const before = m.state();
          m.call(at);
          const after = m.state();
          for (const k of keep) if (after[k] !== before[k]) throw new Error(`a call at ${at} changed ${k}`);
          let low = 0x5f00;
          for (let a = 0x5f00 - 40; a < 0x5f00 - 2; a++) if (m.peek(a) !== 0xa5) { low = a; break; }
          deepest = Math.max(deepest, 0x5f00 - Math.min(low, 0x5f00 - 2));
        };
        call(r.entries.start, 0);
        const built = F.buildMixed(s, { target: 'ZX128' });
        for (let i = 0; i < built.frames.length + 60; i++) {
          if (fade && i % 97 === 5) m.poke(r.entries.volumeTarget, (i >> 3) & 15);
          if (fade && i % 97 === 5) m.poke(r.entries.fadeSpeed, i % 3);
          call(r.entries.play, i);
        }
        call(r.entries.stop, 1);
        call(r.entries.play, 2);
        expect(m.pagings).toEqual([]);
        expect(deepest, `${player} fade ${fade}`).toBeLessThan(r.stack + 1);
        expect(r.stack).toBe(F.MIXED.STACK);
      }
    }
  });
});

describe('the zero-cost rule (design note 3.1): the program builds are byte for byte as before the game parts', () => {
  it('Small and Quick, every set of switches, with and without the song bar and the song apart, at two placements', () => {
    const before = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/mixed/program-players-before.json'), 'utf8'));
    const SW = ['LOOPS', 'NOTES', 'TABLE12', 'FORM6', 'VOLITEM', 'QUICK'];
    const PROGS = { prog: { PROG: true }, bar: { PROG: true, BAR: 41234 }, apart: { PROG: true, BAR: 41234, SONG_AT: 50000 } };
    const PLACES = [{ DEPTHA: 1, DEPTHB: 0, DEPTHC: 3, DEPTHS: 1 }, { ORIGIN: 33333, WORK: 0xd0e7, DEPTHA: 8, DEPTHB: 8, DEPTHC: 8, DEPTHS: 8 }];
    let n = 0;
    for (let mask = 0; mask < 64; mask++) {
      const sw = SW.filter((_, i) => mask & (1 << i));
      for (const pk of Object.keys(PROGS)) {
        PLACES.forEach((p, k) => {
          const d = Object.assign({}, p, PROGS[pk]);
          sw.forEach((x) => { d[x] = true; });
          const made = F.z80asm.assemble(App.players.sources.mixed, { defines: d });
          const size = made.labels.player_end - (d.ORIGIN || 0x8000);
          const key = (sw.join('+') || 'none') + ' ' + pk + ' @' + k;
          expect({ size, sha: crypto.createHash('sha256').update(Buffer.from(made.bytes.subarray(0, size))).digest('hex') }, key).toEqual(before[key]);
          n++;
        });
      }
    }
    expect(n).toBe(384);
  });

  it('a song without events packs to the same data with the events option as without it: every song of test 1, both machines', () => {
    let n = 0;
    for (const [id, s] of ALL) {
      for (const machine of Object.keys(MACHINES)) {
        const a = F.buildMixed(s, { target: machine });
        const b = F.buildMixed(s, { target: machine, events: true });
        if (b.events.length) continue;
        expect(Buffer.compare(Buffer.from(a.bytes), Buffer.from(b.bytes)), `${id} ${machine}`).toBe(0);
        n++;
      }
    }
    expect(n).toBeGreaterThan(2 * 12);
  });
});

describe('contended memory in the choice of way (14 point 4, NFR-005)', () => {
  const wayOf = (x) => [x.notePart, x.table12, x.form6, x.across].join(',');
  it('every song of test 1 on both machines, the block, song and working memory in contended memory: every way tried has no wait (no Play call reaches the first held-up T-state), so the way kept and its bytes are those chosen without the waits', () => {
    const free = F.GAME.CONTENTION_FREE;
    expect(free).toBe(14361);
    let n = 0;
    for (const [id, s] of ALL) {
      for (const machine of Object.keys(MACHINES)) {
        const placements = [{ address: 0x6000 }, { address: 0x6000, songAddress: 0xa000, fade: true }];
        for (const p of placements) {
          const r = F.buildGame(s, Object.assign({ target: machine, form: 'mixed', effects: false }, p));
          expect(r.ok, id).toBe(true);
          expect(r.warnings, id).toContain('slow-memory');
          expect(r.contendedT, `${id} ${machine}`).toBe(0);
          // The same choice made without the waits.
          const plain = F.buildMixed(s, { target: machine, events: true, fade: !!p.fade, songAddr: p.songAddress !== undefined });
          expect(wayOf(r.mixed), `${id} ${machine}`).toBe(wayOf(plain));
          expect(Buffer.compare(Buffer.from(r.data), Buffer.from(plain.packed.data)), `${id} ${machine}`).toBe(0);
          // Every way tried within the first held-up T-state, its waits 0 on the 128K.
          const z = F.buildMixed(s, { target: machine, events: true, fade: !!p.fade, songAddr: p.songAddress !== undefined,
            contended: (t, size) => F.gameContendedT(t, machine, [[p.address, p.address + size.player + size.data], [0x6000, 0x6000 + size.work]]) });
          for (const t of z.tries) {
            expect(t.contendedT).toBe(0);
            if (machine === 'ZX128') expect(t.slowest).toBeLessThan(free + 1);
          }
          expect(wayOf(z)).toBe(wayOf(plain));
          n++;
        }
      }
    }
    expect(n).toBe(ALL.length * 4);
  });

  it('a way whose waits take it over the limit is passed over for one within it, the waits and the limit both in the figure the choice uses', () => {
    const s = song('demo');
    const plain = F.buildMixed(s, { target: 'ZX128', events: true });
    const kept = wayOf(plain);
    expect(plain.tries.length).toBeGreaterThan(1);
    // Waits that put the way kept without them, and only it, over the limit.
    const sizeOf = (x) => x.player + ':' + (x.memory - x.player);
    const keptSize = sizeOf(plain.tries.find((t) => wayOf(t) === kept));
    const heavy = (t, z) => (sizeOf({ player: z.player, memory: z.player + z.data + z.work }) === keptSize ? plain.guide : 0);
    const r = F.buildMixed(s, { target: 'ZX128', events: true, contended: heavy });
    expect(wayOf(r)).not.toBe(kept);
    expect(r.contendedT).toBe(0);
    expect(r.slow).toBe(false);
    const within = r.tries.filter((t) => t.bound <= r.guide);
    for (const t of within) expect(r.memory).toBeLessThan(t.memory + 1);
    for (const t of r.tries) expect(t.bound).toBe(t.slowest + t.contendedT);
    // Every way over the limit: the smallest kept, marked slow by its waits.
    const all = F.buildMixed(s, { target: 'ZX128', events: true, contended: () => plain.guide });
    expect(wayOf(all)).toBe(kept);
    expect(all.slow).toBe(true);
    expect(all.contendedT).toBe(plain.guide);
    // The limit chosen: one below every way's slowest frame keeps the smallest, marked slow.
    const tight = F.buildMixed(s, { target: 'ZX128', events: true, slow: 0.01 });
    expect(tight.slow).toBe(true);
    const smallest = plain.tries.slice().sort((a, b) => a.memory - b.memory || a.file - b.file || a.slowest - b.slowest)[0];
    expect(tight.memory).toBe(smallest.memory);
  });
});

describe('the zero-cost rule (design note 3.1): the game builds with events, fade and the song address are byte for byte as recorded', () => {
  it('each of the 8 sets of game parts with each of the 64 sets of base switches, Small and Quick, at two placements: the same bytes as the source recorded', () => {
    const before = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/mixed/game-part-players-before.json'), 'utf8'));
    const now = gamePartBuilds();
    expect(Object.keys(now).length).toBe(1024);
    expect(Object.keys(before).sort()).toEqual(Object.keys(now).sort());
    for (const key of Object.keys(now)) expect(now[key], key).toEqual(before[key]);
    // The set without game parts is the game build the older record holds.
    const older = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/mixed/game-players-before.json'), 'utf8'));
    for (const key of Object.keys(older)) expect(now['none / ' + key], key).toEqual(older[key]);
  });
});
