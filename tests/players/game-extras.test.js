// SPDX-License-Identifier: GPL-3.0-or-later
// Event markers, music volume and fade in the game build of both players
// (docs/design/game-extras.md, compact-player-spec.md v1.4 section 14,
// stream-player-spec.md v1.6 section 13), run in the test-only Z80 core
// against the app's own sequence. Section 5 of game-extras.md lists what
// is tested here: events, the volume rule, the fade, the layout, and every
// new byte and code path shown to fail when broken on purpose.
// REQ: EXP-009, EXP-010, EXP-008, FMT-006.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/pt3.js');
load('src/formats/compact.js');
load('src/formats/stream.js');
load('src/players/index.js');
load('src/players/game-bin.js');
load('src/players/game-asm.js');
load('src/formats/game.js');
const { buildGame } = App.formats;
const core = App.core;
const players = App.players;
const game = players.game;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const PLAYERS = ['stream', 'compact', 'compactLite'];
const SUFFIX = ['', 'Events', 'Volume', 'EventsVolume'];
const ALL = PLAYERS.flatMap((p) => SUFFIX.map((s) => p + s));

// Each pattern given event markers on rows 0, 3 and every fifth row.
function withEvents(song) {
  const s = JSON.parse(JSON.stringify(song));
  let v = 0;
  s.patterns.forEach((p) => {
    p.events = [];
    for (let r = 0; r < p.rows; r++) if (r === 0 || r === 3 || r % 5 === 0) p.events.push({ row: r, value: (v++ % 255) + 1 });
  });
  return s;
}
const onTarget = (song, machine) => {
  const s = JSON.parse(JSON.stringify(song));
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  return s;
};

// The app's frames and events: the song once and its loop twice more (or
// as far as the sequencer goes, for a loop that does not settle).
function appPlay(song) {
  const p = core.sequenceSong(song);
  if (!p.loop.settles) return { frames: p.frames, events: p.events };
  const again = p.frames.slice(p.loopFrame);
  const loopLength = again.length;
  const loopEvents = p.events.filter((e) => e.frame >= p.loopFrame);
  const events = p.events.concat(loopEvents.map((e) => ({ frame: e.frame + loopLength, value: e.value })),
    loopEvents.map((e) => ({ frame: e.frame + 2 * loopLength, value: e.value })));
  return { frames: p.frames.concat(again, again), events };
}

// The block buildGame made, in a machine.
function machineFor(r) {
  const m = z80.createMachine({ model: MODEL[r.target] });
  m.load(r.address, r.bin);
  return m;
}
// The test songs, each as the form asked for, or null where it cannot be held.
function made(song, machine, form, fade) {
  const r = buildGame(onTarget(song, machine), { target: machine, address: 24576, form, fade });
  return r.ok ? r : null;
}
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));

// The rule of section 2.
const lower = (v, now) => ((v & 0x10) ? (now === 0 ? 0 : v) : Math.max(0, v - (15 - now)));
// Volume now, one Play call on (section 2, the players' reading: the count
// starts again whenever Volume now is at the target).
function fadeStep(s) {
  const target = Math.min(15, s.target);
  if (target === s.now) { s.count = 0; return; }
  if (s.speed === 0) { s.now = target; return; }
  s.count += 1;
  if (s.count < s.speed) return;
  s.count = 0;
  s.now += target > s.now ? 1 : -1;
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the five bytes after the finished flag (section 1)', () => {
  for (const key of ALL) {
    it(`${key}: start + 10 to + 14 are Event, Event count, Volume target, Fade speed and Volume now, with Start's values`, () => {
      const p = game[key];
      expect(p.labels.finished).toBe(9);
      expect([p.labels.event, p.labels.eventCount, p.labels.volumeTarget, p.labels.fadeSpeed, p.labels.volumeNow]).toEqual([10, 11, 12, 13, 14]);
      const bytes = players.bytesOf(p);
      expect([0, 3, 6].map((i) => bytes[i])).toEqual([0xc3, 0xc3, 0xc3]);
      expect([1, 4, 7].map((i) => bytes[i] | (bytes[i + 1] << 8))).toEqual([p.labels.start, p.labels.play, p.labels.stop].map((x) => x + p.origin));
      expect(Array.from(bytes.subarray(9, 15))).toEqual([0, 0, 0, 15, 0, 15]);
      expect(p.parts).toEqual(SUFFIX[ALL.indexOf(key) % 4] === '' ? [] : SUFFIX[ALL.indexOf(key) % 4] === 'Events' ? ['EVENTS']
        : SUFFIX[ALL.indexOf(key) % 4] === 'Volume' ? ['VOLUME'] : ['EVENTS', 'VOLUME']);
    });
  }

  it('Start puts back Start\'s values in a build with each part, after a game has changed them', () => {
    for (const fade of [false, true]) {
      const r = made(withEvents(fixture('tones')), 'ZX128', 'compact', fade);
      const m = machineFor(r);
      m.call(r.address);
      for (let i = 0; i < 40; i++) m.call(r.address + 3);
      for (let a = 10; a <= 14; a++) m.poke(r.address + a, 7);
      m.call(r.address);
      const after = [10, 11, 12, 13, 14].map((a) => m.peek(r.address + a));
      expect(after.slice(0, 2), 'Event and Event count').toEqual([0, 0]);
      expect(after.slice(2), 'the volume bytes').toEqual(fade ? [15, 0, 15] : [7, 7, 7]);
    }
  });

  it('a part left out leaves its bytes doing nothing: Event stays 0, and writing the volume changes no sound', () => {
    const song = fixture('envelope-bass');
    for (const form of ['compact', 'stream']) {
      const r = made(song, 'ZX128', form, false);
      expect(r.events || r.fade).toBe(false);
      const want = appPlay(onTarget(song, 'ZX128')).frames;
      const m = machineFor(r);
      m.call(r.address);
      m.poke(r.address + 12, 0);
      m.poke(r.address + 13, 0);
      for (let i = 0; i < want.length; i++) {
        m.call(r.address + 3);
        for (let k = 8; k <= 10; k++) if (m.ay.regs[k] !== want[i][k]) throw new Error(`${form} frame ${i} R${k}`);
      }
      expect([m.peek(r.address + 10), m.peek(r.address + 14)]).toEqual([0, 15]);
    }
  });
});

describe('event markers: Event and Event count after each Play equal the app\'s sequence (section 5)', () => {
  for (const [name, song0] of SONGS) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      for (const form of ['compact', 'stream']) {
        it(`${name} on the ${machine}, the ${form} player`, () => {
          const song = withEvents(song0);
          const r = made(song, machine, form, false);
          if (!r) return;     // a song this form cannot hold (the other test covers it)
          expect(r.events).toBe(true);
          expect(r.playerKey.endsWith('Events')).toBe(true);
          const app = appPlay(onTarget(song, machine));
          const m = machineFor(r);
          m.call(r.address);
          let e = 0;
          let value = 0;
          let count = 0;
          for (let i = 0; i < app.frames.length; i++) {
            m.call(r.address + 3);
            while (e < app.events.length && app.events[e].frame === i) { value = app.events[e].value; count = (count + 1) & 0xff; e++; }
            if (m.peek(r.address + 10) !== value || m.peek(r.address + 11) !== count) {
              throw new Error(`frame ${i}: Event ${m.peek(r.address + 10)}, count ${m.peek(r.address + 11)}; the app: ${value}, ${count}`);
            }
            for (let k = 0; k < 13; k++) if (m.ay.regs[k] !== app.frames[i][k]) throw new Error(`frame ${i} R${k}: the sound changed`);
          }
          expect(e).toBe(app.events.length);
        });
      }
    }
  }

  it('the count goes from 255 back to 0', () => {
    const s = core.createSong({ rows: 64, speed: 1 });
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    s.patterns[0].events = Array.from({ length: 64 }, (x, row) => ({ row, value: 1 + row }));
    s.positions = [0, 0, 0, 0, 0];
    for (const form of ['compact', 'stream']) {
      const r = made(s, 'ZX128', form, false);
      const m = machineFor(r);
      m.call(r.address);
      const counts = [];
      for (let i = 0; i < 260; i++) { m.call(r.address + 3); counts.push(m.peek(r.address + 11)); }
      expect(counts.slice(253, 258), form).toEqual([254, 255, 0, 1, 2]);
    }
  });

  it('a song with no event markers gets the build without the event code, and one with them the build with it', () => {
    for (const form of ['compact', 'stream']) {
      expect(made(fixture('tones'), 'ZX128', form, false).playerKey.includes('Events')).toBe(false);
      expect(made(withEvents(fixture('tones')), 'ZX128', form, false).playerKey.includes('Events')).toBe(true);
    }
  });
});

// Runs a song's block with Volume now chosen for each frame by `nowAt(i)`
// (written to Volume target with Fade speed 0 just before that Play), and
// checks every register the chip holds after it against the app's frame
// under the rule.
function checkVolumes(r, frames, nowAt) {
  const m = machineFor(r);
  m.call(r.address);
  for (let i = 0; i < frames.length; i++) {
    const now = nowAt(i);
    m.poke(r.address + 12, now);
    m.poke(r.address + 13, 0);
    const c = m.call(r.address + 3);
    if (m.peek(r.address + 14) !== now) throw new Error(`frame ${i}: Volume now ${m.peek(r.address + 14)}, not ${now}`);
    // Within a frame the registers are written in rising order, each once,
    // R13 last (stream-player-spec.md 5.2 point 2).
    const order = c.writes.map((w) => w.reg);
    for (let k = 1; k < order.length; k++) {
      if (order[k] <= order[k - 1]) throw new Error(`frame ${i} at Volume now ${now}: registers written in the order ${order.join(', ')}`);
    }
    for (let k = 0; k < 13; k++) {
      const want = k >= 8 && k <= 10 ? lower(frames[i][k], now) : frames[i][k];
      if (m.ay.regs[k] !== want) throw new Error(`frame ${i} R${k} at Volume now ${now}: ${m.ay.regs[k]}, not ${want}`);
    }
  }
}

describe('the music volume: the volumes written follow the rule of section 2', () => {
  // Every Volume now on every frame of the five fixture songs, both forms.
  for (const name of FIXTURES) {
    for (const form of ['compact', 'stream']) {
      it(`${name}, the ${form} player: each Volume now from 0 to 15, every frame`, () => {
        const r = made(fixture(name), 'ZX128', form, true);
        expect(r.fade).toBe(true);
        const frames = appPlay(onTarget(fixture(name), 'ZX128')).frames;
        for (let now = 0; now <= 15; now++) checkVolumes(r, frames, () => now);
      });
    }
  }
  // The longer songs: Volume now changed on every frame, so each frame is
  // checked at one volume and every volume on many frames, with R8 to R10
  // written again by the stream player each time.
  for (const [name, song] of SONGS.slice(FIXTURES.length)) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      for (const form of ['compact', 'stream']) {
        it(`${name} on the ${machine}, the ${form} player: Volume now changing every frame`, () => {
          const r = made(song, machine, form, true);
          if (!r) return;
          const frames = appPlay(onTarget(song, machine)).frames;
          checkVolumes(r, frames, (i) => (i * 7 + (i >> 4)) % 16);
        });
      }
    }
  }

  it('a channel on the envelope is written as it is above 0 and as 0 at 0', () => {
    const r = made(fixture('envelope-bass'), 'ZX128', 'compact', true);
    const frames = appPlay(onTarget(fixture('envelope-bass'), 'ZX128')).frames;
    expect(frames.some((f) => (f[8] | f[9] | f[10]) & 0x10)).toBe(true);
    checkVolumes(r, frames, (i) => (i % 3 === 0 ? 0 : 1));
  });
});

describe('the fade: Volume now follows the rule frame by frame (section 5)', () => {
  for (const form of ['compact', 'stream']) {
    for (const speed of [0, 1, 3]) {
      it(`the ${form} player, from 15 to 0 and back at speed ${speed}`, () => {
        const song = fixture('tones');
        const r = made(song, 'ZX128', form, true);
        const frames = appPlay(onTarget(song, 'ZX128')).frames;
        const m = machineFor(r);
        m.call(r.address);
        const s = { now: 15, target: 0, speed, count: 0 };
        m.poke(r.address + 12, 0);
        m.poke(r.address + 13, speed);
        const nows = [];
        for (let i = 0; i < 120; i++) {
          if (i === 60) { s.target = 15; m.poke(r.address + 12, 15); }
          fadeStep(s);
          m.call(r.address + 3);
          nows.push(m.peek(r.address + 14));
          if (m.peek(r.address + 14) !== s.now) throw new Error(`frame ${i}: Volume now ${m.peek(r.address + 14)}, not ${s.now}`);
          const f = frames[i % frames.length];
          for (let k = 8; k <= 10; k++) if (m.ay.regs[k] !== lower(f[k], s.now)) throw new Error(`frame ${i} R${k}`);
        }
        // 15 steps of `speed` frames each way [C: 3 x 15 = 45 at speed 3].
        expect(nows[speed === 0 ? 0 : 15 * speed - 1]).toBe(0);
        expect(nows[speed === 0 ? 60 : 60 + 15 * speed - 1]).toBe(15);
        if (speed > 0) expect(nows[15 * speed - 2]).toBe(1);
      });
    }
  }

  it('a target above 15 is taken as 15, and the song\'s end, events and position are not moved by the volume', () => {
    const song = withEvents(fixture('tones'));
    for (const form of ['compact', 'stream']) {
      const plain = made(song, 'ZX128', form, false);
      const r = made(song, 'ZX128', form, true);
      const a = machineFor(plain);
      const b = machineFor(r);
      a.call(plain.address);
      b.call(r.address);
      b.poke(r.address + 12, 200);
      for (let i = 0; i < 300; i++) {
        if (i === 100) { b.poke(r.address + 12, 0); b.poke(r.address + 13, 2); }
        a.call(plain.address + 3);
        b.call(r.address + 3);
        expect(b.peek(r.address + 14) <= 15).toBe(true);
        for (const at of [9, 10, 11]) if (a.peek(plain.address + at) !== b.peek(r.address + at)) throw new Error(`${form} frame ${i} +${at}`);
        for (let k = 0; k < 8; k++) if (a.ay.regs[k] !== b.ay.regs[k]) throw new Error(`${form} frame ${i} R${k}`);
      }
    }
  });
});

// ---- every new byte and code path, broken on purpose

// The game build of a player with its source changed: `from` replaced by
// `to` (which must be found once), placed for the song as r is.
function broken(r, from, to) {
  const g = game[r.playerKey];
  const file = g.player === 'stream' ? 'stream.asm' : 'compact.asm';
  const src = readFileSync('src/players/' + file, 'utf8');
  if (src.split(from).length !== 2) throw new Error('not found once: ' + from);
  const defines = ['GAME'].concat(g.player === 'compactLite' ? ['NO_GLIDE', 'NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_ENVSLIDE'] : [], g.parts);
  const head = defines.map((n) => '        define  ' + n + '\n').join('') + `        define  ORIGIN ${r.address}\n        define  WORK ${r.work}\n`;
  const code = z80.assemble(head + src.replace(from, to), { includeDir: require('node:path').resolve('src/players') });
  const m = z80.createMachine({ model: MODEL[r.target] });
  m.load(r.address, code.bytes.subarray(0, code.labels.song - r.address));
  m.load(code.labels.song, r.data);
  return m;
}
// True if the events of a run of m differ from the app's.
function eventsDiffer(m, r, app) {
  m.call(r.address);
  let e = 0;
  let value = 0;
  let count = 0;
  for (let i = 0; i < Math.min(app.frames.length, 400); i++) {
    m.call(r.address + 3);
    while (e < app.events.length && app.events[e].frame === i) { value = app.events[e].value; count = (count + 1) & 0xff; e++; }
    if (m.peek(r.address + 10) !== value || m.peek(r.address + 11) !== count) return true;
  }
  return false;
}
// True if the volumes or Volume now of a run of m differ from the rule,
// with the fade of `plan` (frame -> [target, speed] to write, or null).
function volumesDiffer(m, r, frames, plan) {
  m.call(r.address);
  const s = { now: 15, target: 15, speed: 0, count: 0 };
  for (let i = 0; i < Math.min(frames.length, 300); i++) {
    const w = plan(i);
    if (w) { m.poke(r.address + 12, w[0]); m.poke(r.address + 13, w[1]); s.target = w[0]; s.speed = w[1]; }
    fadeStep(s);
    m.call(r.address + 3);
    if (m.peek(r.address + 14) !== s.now) return true;
    for (let k = 8; k <= 10; k++) if (m.ay.regs[k] !== lower(frames[i][k], s.now)) return true;
  }
  return false;
}

describe('every new byte and code path fails its test when broken on purpose (section 5)', () => {
  const evSong = withEvents(fixture('tones'));
  const app = appPlay(onTarget(evSong, 'ZX128'));
  const volSong = fixture('envelope-bass');
  const volFrames = appPlay(onTarget(volSong, 'ZX128')).frames;
  const fadePlan = (i) => (i === 0 ? [0, 1] : i === 40 ? [15, 3] : i === 120 ? [6, 0] : i === 160 ? [0, 0] : i === 200 ? [12, 2] : null);
  const cases = [
    // [form, what, from, to, check]
    ['compact', 'Event not stored', '        ld      (event),a\n        ld      a,(event_count)\n        inc     a\n        ld      (event_count),a\n        jp      .item',
      '        nop\n        ld      a,(event_count)\n        inc     a\n        ld      (event_count),a\n        jp      .item', 'events'],
    ['compact', 'Event count not counted', '        ld      a,(event_count)\n        inc     a\n        ld      (event_count),a\n        jp      .item',
      '        ld      a,(event_count)\n        nop\n        ld      (event_count),a\n        jp      .item', 'events'],
    ['stream', 'Event not stored', '        ld      (event),a\n        ld      a,(event_count)', '        nop\n        ld      a,(event_count)', 'events'],
    ['stream', 'Event count not counted', '        ld      a,(event_count)\n        inc     a\n        ld      (event_count),a\n        jp      .item',
      '        ld      a,(event_count)\n        nop\n        ld      (event_count),a\n        jp      .item', 'events'],
    ['compact', 'no floor at 0', '        sub     15\n        jr      nc,.put\n        xor     a', '        sub     15\n        jr      .put\n        xor     a', 'volume'],
    ['compact', 'the envelope not silenced at 0', '        ld      a,c\n        jr      nz,.put\n        xor     a', '        ld      a,c\n        jr      .put\n        xor     a', 'volume'],
    ['compact', 'the fade going the wrong way', '        jr      c,.down\n        inc     (hl)\n        ret\n.down:\n        dec     (hl)\n        ret',
      '        jr      nc,.down\n        inc     (hl)\n        ret\n.down:\n        dec     (hl)\n        ret', 'volume'],
    ['compact', 'Fade speed not counted', '        inc     a\n        ld      (fade_count),a\n        cp      c\n        ret     c',
      '        inc     a\n        ld      (fade_count),a\n        cp      c\n        nop', 'volume'],
    ['compact', 'no jump at speed 0', '.jump:\n        ld      (hl),b\n        ret', '.jump:\n        nop\n        ret', 'volume'],
    ['compact', 'the target not held to 15', '        cp      16\n        jr      c,.target\n        ld      a,15', '        cp      16\n        jr      .target\n        ld      a,15', 'target'],
    ['stream', 'no floor at 0', '        sub     15\n        jr      nc,.write\n        xor     a', '        sub     15\n        jr      .write\n        xor     a', 'volume'],
    ['stream', 'the envelope not silenced at 0', '        ld      a,b\n        jr      nz,.write\n        xor     a', '        ld      a,b\n        jr      .write\n        xor     a', 'volume'],
    ['stream', 'R8 to R10 not written again when Volume now changes', '        jr      z,.skip                 ; not marked', '        jr      .skip                 ; not marked', 'volume'],
    ['stream', 'R8 to R10 not written again on a Wait when Volume now changes', '        ret     z\n        jp      rewrite', '        ret     z\n        ret', 'volume'],
    ['stream', 'the stream\'s value not kept', '        ld      (hl),a                  ; the stream\'s value kept', '        nop', 'volume'],
    ['stream', 'the fade going the wrong way', '        jr      c,.down\n        inc     (hl)                    ; A, the target, is above 0',
      '        jr      nc,.down\n        inc     (hl)                    ; A, the target, is above 0', 'volume'],
    ['stream', 'Fade speed not counted', '        cp      c\n        jr      nc,.step', '        cp      c\n        jr      .step', 'volume'],
    ['stream', 'Start not setting Volume now', '        ld      (volume_now),a\n        endif\n        call    select_segment',
      '        nop\n        nop\n        nop\n        endif\n        call    select_segment', 'start'],
  ];
  for (const [form, what, from, to, check] of cases) {
    it(`the ${form} player with ${what} is caught`, () => {
      if (!z80.haveAssembler('the broken-on-purpose player tests')) return;
      if (check === 'events') {
        const r = made(evSong, 'ZX128', form, false);
        expect(eventsDiffer(machineFor(r), r, app), 'as built').toBe(false);
        expect(eventsDiffer(broken(r, from, to), r, app), 'broken').toBe(true);
        return;
      }
      const r = made(volSong, 'ZX128', form, true);
      if (check === 'start') {
        // A game that set the volume bytes to 3, then called Start again:
        // Start must put back 15, 0 and 15.
        const run = (m) => {
          m.call(r.address);
          for (const at of [12, 13, 14]) m.poke(r.address + at, 3);
          m.call(r.address);
          return [12, 13, 14].map((at) => m.peek(r.address + at)).join(',') !== '15,0,15';
        };
        expect(run(machineFor(r)), 'as built').toBe(false);
        expect(run(broken(r, from, to)), 'broken').toBe(true);
        return;
      }
      const plan = check === 'target' ? (i) => (i === 0 ? [16, 0] : i === 50 ? [200, 0] : null) : fadePlan;
      // The fade's own reading of a target above 15 (as 15) is part of the rule.
      expect(volumesDiffer(machineFor(r), r, volFrames, plan), 'as built').toBe(false);
      expect(volumesDiffer(broken(r, from, to), r, volFrames, plan), 'broken').toBe(true);
    });
  }
});

describe('the stack each game build uses is no more than its .asm header states (game-export.md section 3)', () => {
  it('Start, Play and Stop, every test song, both forms, with and without the music volume, the volume moving every frame', () => {
    const most = {};
    for (const [name, song] of SONGS) {
      for (const form of ['compact', 'stream']) {
        for (const fade of [false, true]) {
          const r = made(song, 'ZX128', form, fade);
          if (!r) continue;
          const m = machineFor(r);
          let low = 0;
          const step = m.step;
          m.step = (i) => { const used = step(i); low = Math.min(low, m.cpu.getState().sp); return used; };
          const deepest = (addr) => { low = 0xfff0; m.call(addr, { stack: 0xfff0 }); return 0xfff0 - low; };
          let used = deepest(r.address);
          for (let i = 0; i < 300; i++) {
            if (fade) { m.poke(r.address + 12, (i * 7) % 16); m.poke(r.address + 13, i % 3); }
            used = Math.max(used, deepest(r.address + 3));
          }
          used = Math.max(used, deepest(r.address + 6));
          expect(used, name + ' ' + form + (fade ? ' with volume' : '')).toBeLessThan(r.stack + 1);
          most[r.playerKey] = Math.max(most[r.playerKey] || 0, used);
        }
      }
    }
    console.log('NOTE: deepest stack, return address counted: ' + JSON.stringify(most));
  });
});

// Stop the same in every build (D0k, 20 December 2026; compact-player-spec section 4 table,
// game-export.md section 3): Stop ends the music until the next Start, in builds without
// effects too. Play after Stop writes nothing; the finished flag is set; Start plays the song
// from its beginning again. (Builds with effects: effects.test.js and effect-sets.test.js.)
describe('Stop ends the music until Start, in every game build', () => {
  it('Play after Stop writes nothing and the flag is set; after Start the song plays from its beginning', () => {
    const covered = new Set();
    for (const [name, song] of SONGS) {
      for (const form of ['compact', 'stream']) {
        for (const fade of [false, true]) {
          const r = made(song, 'ZX128', form, fade);
          if (!r) continue;
          covered.add(r.playerKey);
          const fresh = machineFor(r);
          fresh.call(r.address);
          const first = [];
          for (let i = 0; i < 12; i++) first.push(fresh.call(r.address + 3).writes);
          const m = machineFor(r);
          m.call(r.address);
          for (let i = 0; i < 10; i++) m.call(r.address + 3);
          m.call(r.address + 6);
          const label = name + ' ' + form + (fade ? ' with volume' : '') + ' (' + r.playerKey + ')';
          expect(m.peek(r.address + 9), label + ': the finished flag after Stop').not.toBe(0);
          for (let i = 0; i < 5; i++) expect(m.call(r.address + 3).writes, label + ': Play after Stop').toEqual([]);
          m.call(r.address);
          expect(m.peek(r.address + 9), label + ': the finished flag after Start').toBe(0);
          for (let i = 0; i < 12; i++) expect(m.call(r.address + 3).writes, label + ': frame ' + i + ' after Start').toEqual(first[i]);
        }
      }
    }
    for (const kind of ['stream', 'compact', 'compactLite']) {
      expect([...covered].some((k) => k.startsWith(kind) && (kind !== 'compact' || !k.startsWith('compactLite'))), kind + ' covered').toBe(true);
    }
  });
});
