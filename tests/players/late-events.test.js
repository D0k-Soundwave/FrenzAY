// SPDX-License-Identifier: GPL-3.0-or-later
// Events on any frame (compact-player-spec.md 14.1, version 1.16): an event
// marker naming a later frame of its row fires on that frame, or on the
// row's last frame where the row is shorter (14.1.10 point 2). The compact
// form writes it as #F8 (value, frame); the player's countdown hands it on
// in the Play call that plays that frame, through Event (start + 10) and
// Event count (start + 11) exactly as #E8 does; the stream form's event item
// already belongs to any frame. Every case is run in the test-only Z80 core
// against the app's own sequence on the 128K and the Pentagon. The tests of
// 14.1.9, each named by its point (14, the song check and the project file,
// is tests/unit/core/late-events.test.js).
// REQ: EXP-009, EXP-008, EXP-011, EXP-016, FMT-006, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound, readTracks } = require('../helpers/compact-songs.js');
const { onTarget, fixture } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
load('src/core/effect-design.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
load('src/formats/spectrum.js');
const F = App.formats;
const core = App.core;
const { playsTap } = require('../helpers/player-runs.js');
const effectRuns = require('../helpers/effect-runs.js');

const MACHINES = ['ZX128', 'PENTAGON'];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const LATE = 0xf8;
const EVENT = 0xe8;
const NOTES = (log) => process.stdout.write('NOTE ' + log + '\n');

// ---- songs

// `count` patterns of `rows` rows at `speed`: notes on channels A, B and C
// so every row has something to play, the markers of pattern p from
// marks[p] ([{ row, value, frame? }]), positions and loop as given.
function eventSong(speed, marks, o) {
  const opts = o || {};
  const rows = opts.rows || 8;
  const count = marks.length;
  const lead = sound([{ volume: 15 }, { volume: 13 }, { volume: 11 }, { volume: 12 }], 1);
  const cells = [];
  for (let p = 0; p < count; p++) {
    const A = {}, B = {}, C = {};
    for (let r = 0; r < rows; r += 2) A[r] = { note: 60 + ((r + p) % 9), sample: 1 };
    B[1] = { note: 48 + p, sample: 1 };
    C[3 % rows] = { note: 72 - p, sample: 1 };
    cells.push(Object.assign({ A, B, C }, (opts.cells && opts.cells[p]) || {}));
  }
  const s = songWith(core, cells, { rows, speed, patterns: count, positions: opts.positions || cells.map((x, i) => i), loop: opts.loop || 0, samples: [lead] });
  marks.forEach((list, p) => { if (list.length) s.patterns[p].events = list; });
  if (opts.once) core.setPlaysOnce(s, true);
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return s;
}
// Every row of each of two patterns marked, its frame stepping through
// every frame of a row of `speed` (and past it, where `over`), values 1 up.
function everyFrame(speed, over) {
  let v = 0;
  const marks = [0, 1].map((p) => Array.from({ length: 8 }, (x, row) => {
    const frame = (row + 3 * p) % (speed + (over ? 2 : 0));
    v += 1;
    return frame ? { row, value: v, frame } : { row, value: v };
  }));
  return eventSong(speed, marks);
}
// A speed pattern of 6, 6, 6, 7 (17.1) on the machine: a tempo whose speeds
// are those four.
function sixSevenSong(machine) {
  const marks = [0, 1].map((p) => Array.from({ length: 32 }, (x, row) => {
    const frame = (row + p) % 7;
    return frame ? { row, value: 10 + row + 32 * p, frame } : { row, value: 10 + row + 32 * p };
  }));
  const s = onTarget(eventSong(6, marks, { rows: 32 }), machine);
  for (let bpm = 100; bpm < 200; bpm += 0.5) {
    const speeds = core.tempoSpeeds(s, bpm);
    if (speeds.length === 4 && speeds.slice().sort().join(',') === '6,6,6,7') {
      s.bpm = bpm;
      s.speed = speeds[0];
      return s;
    }
  }
  throw new Error('no tempo plays 6, 6, 6, 7 on the ' + machine);
}

// ---- the app's side

// The app's frames and events: the song, then its loop three more times
// (14.1.9 point 1), or the song alone where it ends or the loop does not
// settle.
function appRun(song) {
  const p = core.sequenceSong(song);
  if (p.playsOnce || !p.loop.settles) return { frames: p.frames, events: p.events };
  const again = p.frames.slice(p.loopFrame);
  const L = again.length;
  const loopEvents = p.events.filter((e) => e.frame >= p.loopFrame);
  let events = p.events.slice();
  for (let k = 1; k <= 3; k++) events = events.concat(loopEvents.map((e) => ({ frame: e.frame + k * L, value: e.value })));
  return { frames: p.frames.concat(again, again, again), events };
}

// After each Play call, Event and Event count and the chip's registers
// against the app's. step(m, i) is called before Play i (Start, Stop,
// Effect); expect(i) gives the app's [Event, count] after it, where given.
function checkRun(m, entries, app, what, o) {
  const opts = o || {};
  m.call(entries.start);
  let e = 0;
  let value = 0;
  let count = 0;
  const frames = opts.frames || app.frames.length;
  for (let i = 0; i < frames; i++) {
    m.call(entries.play);
    while (e < app.events.length && app.events[e].frame === i) { value = app.events[e].value; count = (count + 1) & 0xff; e++; }
    const got = [m.peek(entries.event), m.peek(entries.eventCount)];
    if (got[0] !== value || got[1] !== count) throw new Error(`${what}: after Play ${i}, Event ${got[0]} and count ${got[1]}; the app ${value} and ${count}`);
    if (!opts.soundOff) for (let k = 0; k < 13; k++) if (m.ay.regs[k] !== app.frames[i][k]) throw new Error(`${what}: frame ${i} R${k} is ${m.ay.regs[k]}, the app's ${app.frames[i][k]}`);
  }
  return e;
}
function machineAt(machine, address, bin) {
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(address, bin);
  return m;
}
const gameEntries = (r) => ({ start: r.address, play: r.address + 3, stop: r.address + 6, event: r.address + 10, eventCount: r.address + 11 });

// The game block for the song in the form asked for (it must hold it).
function gameOf(song, machine, form, extra) {
  const r = F.buildGame(onTarget(song, machine), Object.assign({ target: machine, address: 24576, form }, extra || {}));
  if (!r.ok) throw new Error(`the ${form} form refused the song on the ${machine}: ${r.id} ${JSON.stringify(r.values || {})} ${r.error || ''}`);
  expect(r.form).toBe(form);
  return r;
}
// The song played as a game plays it, in each form, on each machine.
function playsEvents(song, what, o) {
  const opts = o || {};
  for (const machine of MACHINES) {
    const on = opts.onMachine ? opts.onMachine(machine) : onTarget(song, machine);
    const app = appRun(on);
    for (const form of opts.forms || ['compact', 'stream']) {
      // A song the compact form refuses with its markers taken out too is
      // refused for something else: only the stream form is played (14.1.9
      // point 4: the rule, or the stream form with its reason).
      if (form === 'compact' && opts.compactIfHeld) {
        const bare = JSON.parse(JSON.stringify(on));
        bare.patterns.forEach((p) => { delete p.events; });
        const why = (x) => { const b = F.buildCompact(x, { target: machine }); return b.ok ? null : b.reason; };
        const without = why(bare);
        if (without !== null) { expect(why(on), `${what} on the ${machine}: refused as without its markers`).toBe(without); continue; }
      }
      const r = gameOf(on, machine, form);
      const fired = checkRun(machineAt(machine, r.address, r.bin), gameEntries(r), app, `${what}, ${form} on the ${machine}`);
      expect(fired, `${what}, ${form} on the ${machine}: every event fired`).toBe(app.events.length);
      if (form === 'compact' && opts.late !== false) {
        expect(readTracks(r.data).items.has(LATE), `${what} on the ${machine}: the data holds #F8`).toBe(true);
        expect(r.playerBuild.switches.includes('ITEM_LATEEV'), `${what} on the ${machine}: the player holds the countdown`).toBe(true);
      }
    }
  }
}

// A game build of the compact player with the song apart (15.10.2), for
// song data made by hand: the player at 26,000, the data at 34,000.
const PLAYER_AT = 26000;
const SONG_AT = 34000;
function apartBuild(data, extra) {
  const uses = F.compactUses(data);
  const sw = F.compactSwitches(uses, { game: true, events: true }).concat(F.compactItems(uses), extra || []);
  if (!sw.includes('SONG_ADDR')) sw.push('SONG_ADDR');
  return F.buildPlayer('compact', { game: true, events: true, switches: sw, origin: PLAYER_AT, work: 0xc000 });
}
function runApart(build, data, machine, app, what, o) {
  const m = machineAt(machine, PLAYER_AT, build.bytes);
  m.load(SONG_AT, data);
  m.poke(PLAYER_AT + build.labels.songAddress, SONG_AT & 0xff);
  m.poke(PLAYER_AT + build.labels.songAddress + 1, SONG_AT >> 8);
  const entries = { start: PLAYER_AT, play: PLAYER_AT + 3, event: PLAYER_AT + build.labels.event, eventCount: PLAYER_AT + build.labels.eventCount };
  return checkRun(m, entries, app, what, o);
}
// The compact data made with the items asked for (15.2), on the machine.
function dataWith(song, machine, items) {
  const b = F.buildCompact(onTarget(song, machine), Object.assign({ target: machine }, items));
  if (!b.ok) throw new Error('not held: ' + b.reason);
  return b;
}

// ---- 1. Player against app

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('1. player against app: every frame of rows at speeds 1, 2, 3, 6 and 7, and a speed pattern of 6, 6, 6, 7', () => {
  for (const speed of [1, 2, 3, 6, 7]) {
    it(`speed ${speed}: Event and Event count after every Play equal the app's, the song and three loop passes, compact and stream`, () => {
      playsEvents(everyFrame(speed), `speed ${speed}`, { late: speed > 1 });
    });
  }
  it('a speed pattern of 6, 6, 6, 7: a marker on frame 6 of a 6-frame row fires on its last frame', () => {
    playsEvents(null, '6, 6, 6, 7', { onMachine: sixSevenSong });
    // The exporter keeps the tempo as a speed item a row here (smaller with
    // the player's code counted, 17.2); the same song with its run of
    // speeds as one #ED item, played by a player with both parts.
    for (const machine of MACHINES) {
      const song = sixSevenSong(machine);
      const b = F.buildCompact(song, { target: machine, tempoForm: 'items' });
      expect(b.ok).toBe(true);
      const items = readTracks(b.data).items;
      expect(items.has(0xed) && items.has(LATE), 'the data holds #ED and #F8').toBe(true);
      const app = appRun(song);
      expect(runApart(apartBuild(b.data), b.data, machine, app, `#ED and #F8 on the ${machine}`)).toBe(app.events.length);
    }
  });
  it('a song of parts (the demo, played from its plan) with markers on later frames of its steps', () => {
    const demo = require('../helpers/foundation-guard.js').shippedSongs()[0][1];
    const s = JSON.parse(JSON.stringify(demo));
    let v = 0;
    s.patterns.forEach((p) => {
      p.events = [];
      for (let r = 0; r < p.rows; r += 3) { v += 1; p.events.push(r % 2 ? { row: r, value: (v % 255) + 1, frame: 1 + (r % 4) } : { row: r, value: (v % 255) + 1 }); }
    });
    expect(core.validateSong(s).ok).toBe(true);
    const heard = core.sequenceSong(s);
    expect(heard.events.length).toBeGreaterThan(0);
    playsEvents(s, 'the demo');
  });
});

// ---- 2. Unchanged songs

describe('2. unchanged songs: markers all on row starts', () => {
  it('every export of the recorded songs is byte for byte as before (tests/fixtures/row-start-events.json), and their players hold no #F8 code', () => {
    const H = require('../helpers/row-start-events.js');
    const G = require('../helpers/foundation-guard.js');
    const was = H.readRecord();
    expect(was).not.toBe(null);
    const now = H.measureAll();
    const diffs = G.differences(was.songs, now);
    expect(diffs, diffs.join('\n')).toEqual([]);
    for (const [name, song] of H.songs()) {
      for (const machine of MACHINES) {
        const r = F.buildGame(onTarget(song, machine), { target: machine, address: 24576, form: 'compact' });
        if (!r.ok) continue;
        expect(r.playerBuild.switches.includes('ITEM_LATEEV'), name).toBe(false);
        expect(readTracks(r.data).items.has(LATE), name).toBe(false);
      }
    }
  });
});

// ---- 3. Encodings

describe('3. encodings: each marker fires on its frame', () => {
  it('a later frame of a row inside a run of empty rows', () => {
    const s = eventSong(4, [[{ row: 9, value: 5, frame: 2 }, { row: 13, value: 6, frame: 3 }]], { rows: 16, cells: [{ A: { 2: null, 4: null, 6: null, 8: null, 10: null, 12: null, 14: null } }] });
    for (const machine of MACHINES) {
      const d = dataWith(s, machine, {}).data;
      const track = readTracks(d).tracks.find((t) => t.split(',').map(Number).includes(LATE));
      expect(track.split(',').map(Number).some((b) => b > 0x61 && b < 0x80), 'runs of empty rows around it').toBe(true);
    }
    playsEvents(s, 'inside a run of empty rows');
  });
  it('a row of a track shared by two patterns', () => {
    const same = { A: { 0: { note: 60, sample: 1 }, 4: { note: 64 } } };
    const s = eventSong(5, [[{ row: 2, value: 7, frame: 3 }], [{ row: 2, value: 7, frame: 3 }]], { cells: [Object.assign({}, same, { B: { 1: { note: 40, sample: 1 } } }), Object.assign({}, same, { B: { 1: { note: 43, sample: 1 } } })] });
    for (const machine of MACHINES) {
      const b = dataWith(s, machine, {});
      expect(b.report.tracks, 'channel A\'s track stored once').toBeLessThan(6);
    }
    playsEvents(s, 'a shared track');
  });
  it('a track played through a shifted copy (#EC) and a track that continues at another (#EB)', () => {
    const up = (cells, k) => { const o = {}; for (const [r, c] of Object.entries(cells)) o[r] = c && c.note !== undefined ? Object.assign({}, c, { note: c.note + k }) : c; return o; };
    const a = { 0: { note: 60, sample: 1 }, 2: { note: 62 }, 4: { note: 64 }, 6: { note: 65 } };
    const shifted = eventSong(6, [[{ row: 1, value: 3, frame: 4 }], [{ row: 1, value: 3, frame: 4 }]], { cells: [{ A: a }, { A: up(a, 2) }] });
    const ending = { 4: { note: 67, sample: 1 }, 5: { note: 69 }, 6: { note: 71 }, 7: { note: 72 } };
    const cont = eventSong(6, [[{ row: 5, value: 4, frame: 2 }], [{ row: 5, value: 4, frame: 2 }]],
      { cells: [{ A: Object.assign({ 0: { note: 50, sample: 1 }, 2: null }, ending) }, { A: Object.assign({ 0: { note: 53, sample: 1 }, 2: { note: 55 } }, ending) }] });
    for (const machine of MACHINES) {
      for (const [song, items, code, what] of [[shifted, { shifted: true }, 0xec, 'shifted copy'], [cont, { endings: true }, 0xeb, 'continue at']]) {
        const b = dataWith(song, machine, items);
        expect(readTracks(b.data).items.has(code), `${what}: the data holds it`).toBe(true);
        expect(readTracks(b.data).items.has(LATE), `${what}: and #F8`).toBe(true);
        const app = appRun(onTarget(song, machine));
        expect(runApart(apartBuild(b.data), b.data, machine, app, `${what} on the ${machine}`)).toBe(app.events.length);
      }
    }
  });
});

// ---- 4. Rows shorter than the marker's frame (14.1.10 point 2)

describe('4. a row shorter than the marker\'s frame fires on its last frame, the same in the app and the players', () => {
  it('made shorter by a speed item on the same row (in channel C)', () => {
    const s = eventSong(6, [[{ row: 2, value: 9, frame: 5 }, { row: 3, value: 8, frame: 4 }]], { cells: [{ C: { 2: { effects: [{ type: 'speed', frames: 2 }] }, 3: null } }] });
    const ev = core.sequenceSong(s).events;
    expect(ev.slice(0, 2)).toEqual([{ frame: 12 + 1, value: 9 }, { frame: 14 + 1, value: 8 }]);
    playsEvents(s, 'a speed item on the row', { compactIfHeld: true });
  });
  it('a track shared by two patterns played at different speeds', () => {
    const a = { A: { 0: { note: 60, sample: 1 }, 4: { note: 64 } } };
    const s = eventSong(6, [[{ row: 1, value: 2, frame: 4 }], [{ row: 1, value: 2, frame: 4 }]],
      { cells: [Object.assign({ B: { 0: { effects: [{ type: 'speed', frames: 6 }] }, 1: { note: 40, sample: 1 } } }, a),
        Object.assign({ B: { 0: { effects: [{ type: 'speed', frames: 2 }] }, 1: { note: 40, sample: 1 } } }, a)] });
    const ev = core.sequenceSong(s).events;
    expect(ev.slice(0, 2)).toEqual([{ frame: 6 + 4, value: 2 }, { frame: 48 + 2 + 1, value: 2 }]);
    for (const machine of MACHINES) expect(dataWith(s, machine, {}).report.tracks, 'channel A\'s track stored once').toBeLessThan(6);
    playsEvents(s, 'one track at two speeds');
  });
});

// ---- 6. The loop, 7. Start and Stop, 8. no loop

describe('6 to 8: the loop, Start and Stop, and a song with no loop', () => {
  it('6. a marker on the last row before the loop and on the loop\'s first row, three passes', () => {
    const s = eventSong(5, [[{ row: 7, value: 1, frame: 3 }], [{ row: 0, value: 2, frame: 2 }, { row: 7, value: 3, frame: 4 }]], { positions: [0, 1], loop: 1 });
    playsEvents(s, 'the loop');
  });
  it('7. Start called while a marker waits: it never fires; Stop called while one waits: it never fires', () => {
    const s = eventSong(6, [[{ row: 1, value: 9, frame: 3 }]]);
    for (const machine of MACHINES) {
      const r = gameOf(s, machine, 'compact');
      const e = gameEntries(r);
      const m = machineAt(machine, r.address, r.bin);
      m.call(e.start);
      for (let i = 0; i < 7; i++) m.call(e.play);       // row 1 has started: its marker waits 3 frames
      m.call(e.start);
      const counts = [];
      for (let i = 0; i < 12; i++) { m.call(e.play); counts.push(m.peek(e.eventCount)); }
      // After Start the song plays from its start: the marker fires on its
      // own frame, as the app gives it, and the one waiting never fires.
      const at = core.sequenceSong(onTarget(s, machine)).events[0].frame;
      expect(at).toBeGreaterThan(6);
      expect(counts, `on the ${machine}`).toEqual(counts.map((x, i) => (i >= at ? 1 : 0)));
      m.call(e.start);
      for (let i = 0; i < 7; i++) m.call(e.play);
      m.call(e.stop);
      for (let i = 0; i < 10; i++) m.call(e.play);
      expect([m.peek(e.event), m.peek(e.eventCount)], 'after Stop').toEqual([0, 0]);
    }
  });
  it('7. an effect playing on after Stop hands on no event', () => {
    const s = eventSong(6, [[{ row: 1, value: 9, frame: 3 }]]);
    const effects = [{ id: 'long', name: 'long', frames: Array.from({ length: 40 }, (x, k) => ({ volume: 15 - (k % 16), tone: 300 + k })) }];
    for (const machine of MACHINES) {
      const on = onTarget(s, machine);
      on.effects = effects;
      const r = F.buildGame(on, { target: machine, address: 32768, form: 'compact' });
      expect(r.ok).toBe(true);
      const m = machineAt(machine, r.address, r.bin);
      m.call(r.entries.start);
      for (let i = 0; i < 7; i++) m.call(r.entries.play);
      m.call(r.entries.effect, { registers: { a: 1 } });
      m.call(r.entries.stop);
      for (let i = 0; i < 20; i++) m.call(r.entries.play);
      expect(m.peek(r.entries.effectNow), 'the effect still plays').toBe(1);
      expect([m.peek(r.address + 10), m.peek(r.address + 11)]).toEqual([0, 0]);
    }
  });
  it('8. a song with no loop: a marker on a later frame of its last row', () => {
    const s = eventSong(5, [[{ row: 2, value: 4 }], [{ row: 7, value: 5, frame: 4 }]], { once: true });
    const ev = core.sequenceSong(s).events;
    expect(ev[ev.length - 1]).toEqual({ frame: 15 * 5 + 4, value: 5 });
    playsEvents(s, 'no loop');
  });
});

// ---- 9. Effects

describe('9. effects: the markers fire on the same frames with and without an effect playing', () => {
  it('an effect started on every eighth frame over the song', () => {
    const s = everyFrame(6);
    const effects = [{ id: 'blip', name: 'blip', frames: [0, 1, 2, 3, 4].map((k) => ({ volume: 14 - k, tone: 500 + 20 * k })) }];
    for (const machine of MACHINES) {
      const on = onTarget(s, machine);
      on.effects = effects;
      const r = F.buildGame(on, { target: machine, address: 32768, form: 'compact' });
      expect(r.ok).toBe(true);
      const app = appRun(onTarget(s, machine));
      const calls = {};
      for (let f = 0; f < 96; f += 8) calls[f] = [1];
      const got = [];
      effectRuns.run(r, on, calls, { bankLength: F.effectBank(effects).bytes.length, channel: r.effects.channel, frames: 96,
        afterPlay: (m) => got.push([m.peek(r.address + 10), m.peek(r.address + 11)]) });
      let e = 0, value = 0, count = 0;
      for (let i = 0; i < 96; i++) {
        while (e < app.events.length && app.events[e].frame === i) { value = app.events[e].value; count = (count + 1) & 0xff; e++; }
        expect(got[i], `after Play ${i} on the ${machine}`).toEqual([value, count]);
      }
    }
  });
});

// ---- 10. Program build

describe('10. the program build (.tap) skips #F8 with its two bytes: the sound is unchanged', () => {
  it('the .tap of songs with later-frame markers plays the app\'s frames, compact and stream', () => {
    for (const song of [everyFrame(6), everyFrame(3, true)]) {
      for (const machine of MACHINES) {
        const r = playsTap(onTarget(song, machine), machine, 'compact');
        expect(r.form).toBe('compact');
        playsTap(onTarget(song, machine), machine, 'stream');
      }
    }
  });
});

// ---- 11. Nesting

describe('11. nesting (15.11.5): larger builds play smaller builds\' data; a build without the countdown is never given #F8', () => {
  it('each earlier test song\'s data plays the same in a build with the countdown', () => {
    const H = require('../helpers/row-start-events.js');
    for (const name of ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects']) {
      const song = H.withEvents(fixture(name));
      for (const machine of MACHINES) {
        const b = dataWith(song, machine, {});
        const app = appRun(onTarget(song, machine));
        const plain = apartBuild(b.data);
        const more = apartBuild(b.data, ['ITEM_LATEEV']);
        expect(more.size, name).toBeGreaterThan(plain.size);
        expect(runApart(more, b.data, machine, app, `${name} on the ${machine}, with the countdown`)).toBe(app.events.length);
      }
    }
  });
  // The countdown item is the compact reference's (15.11.5, EXP-044): named here.
  it('the "Any song" build holds the countdown and plays the new test songs', () => {
    for (const machine of MACHINES) {
      for (const song of [everyFrame(6), everyFrame(2, true)]) {
        const on = onTarget(song, machine);
        const r = F.buildGame(on, { target: machine, address: 24576, what: 'player', playerFor: 'any', form: 'compact' });
        expect(r.ok).toBe(true);
        expect(r.playerBuild.switches.includes('ITEM_LATEEV')).toBe(true);
        const d = F.buildGame(on, { target: machine, address: 24576, what: 'data', form: 'compact' });
        expect(d.ok).toBe(true);
        expect(readTracks(d.data).items.has(LATE)).toBe(true);
        const app = appRun(on);
        expect(runApart(F.buildPlayer('compact', { game: true, events: true, switches: F.COMPACT_ANY_PARTS.slice(), origin: PLAYER_AT, work: 0xc000 }), d.data, machine, app, `Any song on the ${machine}`)).toBe(app.events.length);
      }
    }
  });
  it('the data says it needs the countdown, and a player without it is not given it', () => {
    const late = gameOf(everyFrame(6), 'ZX128', 'compact');
    expect(F.gameNeeds(late)).toContain('late-events');
    const plain = gameOf(eventSong(6, [[{ row: 1, value: 9 }]]), 'ZX128', 'compact');
    expect(F.gameNeeds(plain)).not.toContain('late-events');
    expect(F.gameNeeds(plain)).toContain('events');
  });
});

// ---- 12. Stream form

describe('12. the stream form: a marker inside a Wait and inside frames that would otherwise repeat', () => {
  it('fires on its frame', () => {
    const held = eventSong(7, [[{ row: 1, value: 3, frame: 5 }], [{ row: 1, value: 3, frame: 5 }]],
      { cells: [{ A: { 0: { note: 60, sample: 0 }, 2: null, 4: null, 6: null }, B: { 1: null }, C: { 3: null } }, { A: { 0: { note: 60, sample: 0 }, 2: null, 4: null, 6: null }, B: { 1: null }, C: { 3: null } }] });
    playsEvents(held, 'a held note (a Wait), the same twice (a Repeat)', { forms: ['stream'] });
    for (const machine of MACHINES) {
      const p = core.sequenceSong(onTarget(held, machine));
      const plain = F.packStream(p.frames, { loopFrame: p.loopFrame, loops: true });
      const marked = F.packStream(p.frames, { loopFrame: p.loopFrame, loops: true, events: p.events });
      const back = [];
      F.unpackStream(marked, p.frames.length, back);
      expect(back).toEqual(p.events.filter((e) => e.frame < p.frames.length));
      NOTES(`stream form on the ${machine}: ${F.streamBytes(plain).length} bytes without the markers, ${F.streamBytes(marked).length} with them`);
    }
  });
});

// ---- 13. Size and time; and the .xay file

describe('13. size and time, measured; the .xay file', () => {
  it('the countdown\'s code, its working memory and the slowest frame, the ready check\'s figure at or above every measured frame', () => {
    const song = everyFrame(6, true);
    for (const machine of MACHINES) {
      const r = gameOf(song, machine, 'compact');
      const sw = r.playerBuild.switches;
      const without = F.buildPlayer('compact', { game: true, events: true, switches: sw.filter((n) => n !== 'ITEM_LATEEV'), origin: 24576 });
      const withIt = F.buildPlayer('compact', { game: true, events: true, switches: sw, origin: 24576 });
      const code = withIt.size - without.size;
      const globals = F.compactLayout(sw.concat(['EVENTS']), 0xc000).globals - F.compactLayout(sw.filter((n) => n !== 'ITEM_LATEEV').concat(['EVENTS']), 0xc000).globals;
      expect(globals).toBe(2);
      const m = machineAt(machine, r.address, r.bin);
      const frames = appRun(onTarget(song, machine)).frames.length;
      const run = z80.playFrames(m, { start: r.address, play: r.address + 3, frames });
      expect(r.slowestT, 'the ready check\'s slowest frame').toBeGreaterThanOrEqual(run.longest);
      NOTES(`#F8 on the ${machine}: player code ${code} bytes more, working memory ${globals} bytes more (${without.workSize} -> ${withIt.workSize} as laid out at #C000), slowest frame measured ${run.longest} T, the ready check's ${r.slowestT} T`);
    }
  });
  it('the time model counts the countdown: every frame at or under the model, a song with a marker waiting on every frame', () => {
    for (const speed of [2, 7]) {
      for (const machine of MACHINES) {
        const song = everyFrame(speed, true);
        const r = gameOf(song, machine, 'compact');
        const count = appRun(onTarget(song, machine)).frames.length;
        const model = F.gameFrameTimes(r.playerBuild, r.data, count);
        const m = machineAt(machine, r.address, r.bin);
        const run = z80.playFrames(m, { start: r.address, play: r.address + 3, frames: count });
        let worstShort = 0;
        run.calls.forEach((c, i) => { worstShort = Math.max(worstShort, c.tstates - model[i]); });
        expect(worstShort, `speed ${speed} on the ${machine}: the most a frame ran over the model`).toBeLessThanOrEqual(F.GAME_MARGIN);
      }
    }
  });
  it('the .xay file of a song with #F8 is marked #1B and read back; the others keep their marks', () => {
    for (const machine of MACHINES) {
      const x = F.exportXay(onTarget(everyFrame(6), machine), { target: machine });
      expect(x.ok).toBe(true);
      expect(x.bytes[3]).toBe(0x1b);
      const back = F.readXay(x.bytes);
      expect(back.ok).toBe(true);
      const app = appRun(onTarget(everyFrame(6), machine));
      const got = [];
      const frames = F.playCompact(back.data, app.frames.length, (name, v) => { if (name === 'event') got.push(v); }, null, back.layout);
      for (let i = 0; i < app.frames.length; i++) for (let k = 0; k < 14; k++) if (frames[i][k] !== app.frames[i][k]) throw new Error(`.xay frame ${i} R${k}`);
      expect(got).toEqual(app.events);
      const plain = F.exportXay(onTarget(eventSong(6, [[{ row: 1, value: 9 }]]), machine), { target: machine });
      expect(plain.bytes[3]).toBe(0x15);
    }
  });
});

// The compact form's item: three bytes a marker off the row's first frame,
// two on it (14.1.2).
describe('the data (14.1.2)', () => {
  it('a marker off its row\'s first frame is #F8, its value and its frame, first on its row in channel A\'s track; one on it stays #E8', () => {
    const s = eventSong(6, [[{ row: 0, value: 1 }, { row: 2, value: 77, frame: 3 }]]);
    const d = dataWith(s, 'ZX128', {}).data;
    const at = Array.from(d).findIndex((b, i) => b === LATE && d[i + 1] === 77 && d[i + 2] === 3);
    expect(at).toBeGreaterThan(0);
    expect(Array.from(d).some((b, i) => b === EVENT && d[i + 1] === 1)).toBe(true);
    expect(Array.from(d).some((b, i) => b === LATE && d[i + 2] === 0)).toBe(false);
  });
  it('the player twin (formats.playCompact) treats a #F8 with a frame of 0, which is never written, as #E8 (14.1.2 point 3)', () => {
    const s = eventSong(6, [[{ row: 2, value: 77, frame: 3 }]]);
    const d = Uint8Array.from(dataWith(s, 'ZX128', {}).data);
    const at = Array.from(d).findIndex((b, i) => b === LATE && d[i + 1] === 77);
    d[at + 2] = 0;
    const got = [];
    F.playCompact(d, 40, (name, v) => { if (name === 'event') got.push(v); });
    expect(got[0]).toEqual({ frame: 12, value: 77 });
    const app = { frames: core.sequenceSong(onTarget(s, 'ZX128')).frames, events: [{ frame: 12, value: 77 }] };
    expect(runApart(apartBuild(d), d, 'ZX128', app, 'a frame of 0 in the Z80 player', { frames: 40 })).toBe(1);
  });
});
