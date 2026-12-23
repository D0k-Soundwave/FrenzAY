// SPDX-License-Identifier: GPL-3.0-or-later
// The time a frame of our player takes, by the time model of its twin
// (formats.playCompact's cost callback), and the reader of an address as
// typed. The game build (game.js) times its builds with it; the player
// search (player-build.js) uses it to keep the register writes in a loop
// only where the slowest frame stays within the game-safe limit, so the
// .tap Share makes needs it as the .asm does.
//
//   gameFrameTimes(key, data, count) -> the T-states of each frame, without
//                      the margin (key: a game build's key, or a trimmed build)
//   gameSlowest(key, data, frames)   -> the slowest frame of the song played
//                      twice through, with the margin
//   gameStreamSlowest(key)           -> the stream player's slowest frame
//   GAME_MARGIN, GAME_COST, GAME_TRIM_COST, GAME_PART_COST, GAME_STREAM_SLOWEST
//   parseAddress(text) -> a number, or null: decimal, #8000, $8000, 0x8000
//   isPrefix(text)     -> whether it is a label prefix the design allows
//
// Loaded on first use, with the Share stage and the Export dialog.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  // The T-states of each step the compact player's twin (playCompact's
  // cost callback) counts, fitted by least squares to the Z80 game build
  // run frame by frame in the test-only core on all 11 test songs, both
  // machines, each played twice through [M, 3 December 2026,
  // scripts/measure-game-time.js: 407,200 frames for the full player,
  // 285,952 for the lite one]. The fit is short of a measured frame by at
  // most 97 T (full) and 117 T (lite), inside MARGIN. MARGIN was set on 22
  // November 2026 at twice the fit's shortfall then, rounded up [C: 2 x 67
  // = 134 -> 150]; refitted after the player's savings of 3 December 2026
  // (slowest measured frame 10,351 -> 9,630 T full, 9,918 -> 9,196 T lite)
  // it is kept, not raised. tests/players/game-time.test.js checks every
  // frame of every test song is at or under the model.
  var COST = {
    compact: {
      channel: 421, due: 24, envelope: 30, 'envelope-offset': 185, 'envelope-slide': 19, 'envelope-slide-step': 64, frame: 140,
      'fx-e0': 32, 'fx-e1': 0, 'fx-e2': 33, 'fx-e3': 71, 'fx-e4': 114, 'fx-e5': 82, 'fx-e6': 0, 'glide-check': 105, 'glide-end': 61,
      item: 148, 'item-env': 57, 'item-env-off': 0, 'item-fx': 313, 'item-no-orn': 0, 'item-noise': 0, 'item-orn': 32,
      'item-sound': 0, 'item-spacing': 0, 'item-volume': 0, 'noise-off': 185, 'noise-offset': 303, 'offset-keep': 5, 'on-off': 42,
      'on-off-turn': 67, orn: 0, pattern: 573, 'pattern-loop': 30, period: 390, row: 72, 'row-empty': 189, 'row-end': 60,
      'row-note': 434, 'row-off': 346, 'row-skip': 0, shape: 81, 'size-1': 133, 'size-2': 157, 'size-4': 198, slide: 33,
      'slide-step': 140, sounding: 488, 'tone-keep': 0, 'tone-off': 0, 'volume-slide': 85
    },
    compactLite: {
      channel: 389, due: 24, envelope: 45, 'envelope-offset': 170, frame: 130, 'fx-e0': 169, item: 131, 'item-env': 61,
      'item-env-off': 32, 'item-fx': 169, 'item-no-orn': 0, 'item-noise': 0, 'item-orn': 54, 'item-sound': 0, 'item-spacing': 0,
      'item-volume': 30, 'noise-off': 170, 'noise-offset': 279, 'offset-keep': 0, orn: 0, pattern: 600, 'pattern-loop': 50,
      period: 450, row: 73, 'row-empty': 180, 'row-end': 54, 'row-note': 341, 'row-off': 322, 'row-skip': 0, shape: 64,
      'size-1': 119, 'size-2': 144, 'size-4': 187, slide: 60, 'slide-step': 60, sounding: 450, 'tone-keep': 1, 'tone-off': 21,
      'volume-slide': 85
    }
  };
  var MARGIN = 150;
  // What each switch of the player trimmed to the song (EXP-011) saves on
  // each step of the whole compact player's model, in T-states: fitted by
  // least squares, kept at 0 or above and rounded down, to the game build
  // run in the test-only core on every test song, whole, with each switch
  // the song allows alone, with all of them and with random sets of them, then
  // scaled by 0.88 so that the model falls short of a measured frame by at
  // most 82 T on 3,386,248 frames (it is over by at most 503 T) [M, 25
  // November 2026, scripts/measure-trim-time.js]. A trimmed build is timed
  // by the whole player's steps less these.
  // The XAY 1.5 items and parts (compact-player-spec.md 15), worked out from
  // the Z80's own timings of their straight-line code [C, 25 November 2026;
  // checked against measured frames by tests/players/xay.test.js]. Each
  // item: the compares before its own at the most (six not taken at 14 T and
  // its own taken at 19 T: 103 T) and its code: #E9 171 T, #EA 192 T, #EB
  // 63 T, #EC 90 T. Parts: a shifted copy's player adds 14 T to each note
  // and 42 T to each pattern start (14 a channel); numbered tracks add at
  // most 110 T to each channel's track start (330 a pattern).
  var XAY_COST = {
    items: { 'item-sound-n': 280, 'item-orn-n': 301, 'item-cont': 164, 'item-shift': 191,
      // The speed pattern (section 17) [C, 2 December 2026, from the Z80's
      // own timings]: #ED read, six compares before its own (17 T each, at
      // the most) and its own taken (17 T), then 149 T of code at the most
      // [C: 6 x 17 + 17 + 149 = 268]; at the end of a row with a pattern
      // running, the next speed taken, 148 T at the most.
      'item-speedpat': 268, 'speedpat-step': 148,
      // Lane sounds (section 18): each sounding channel on a lane sound
      // ('lanes', in place of a table line's 'size-' step) and each lane
      // present, fitted by least squares to the game build trimmed to 40
      // songs of random lane sounds and the worst case (three channels of
      // six 64-step lanes, a row every frame), 11,520 frames, then 'lanes'
      // raised by the most the fit fell short (331 T), so the model is never
      // below a measured frame; it is over by at most 290 T [M: 3 December
      // 2026, scripts/measure-lanes.js].
      lanes: 710, 'lane-volume': 258, 'lane-switches': 317, 'lane-pitch': 382, 'lane-noise': 335, 'lane-buzz': 331,
      'lane-shape': 296, 'lane-again': 0 },
    // An effect item passes each item part's compare first: 14 T (CP and a
    // JR not taken), 17 T where the jump is a JP (continue, shift).
    parts: { ITEM_SHIFT: { 'row-note': 14, pattern: 42, 'item-fx': 17 }, NUMBERED: { pattern: 330 },
      ITEM_SOUNDN: { 'item-fx': 14 }, ITEM_ORNN: { 'item-fx': 14 }, ITEM_CONT: { 'item-fx': 17 },
      // The speed pattern: its compare before each effect (17 T) and #E6
      // ending a pattern (17 T); each frame, whether a pattern runs, 29 T
      // at the most [C: LD A,(nn) 13 + OR A 4 + JR taken 12].
      ITEM_SPEEDPAT: { 'item-fx': 34, frame: 29 },
      // Lane sounds (section 18): on each sounding channel, the test for a
      // lane sound (CP n 7 T + JP not taken 10 T) and the lane offset added
      // and cleared (13 + 4 + 4 + 4 + 13 T); each frame, the shape written
      // kept for a restart, 45 T at the most
      // [C: 17 + 38 = 55; LD A,(nn) 13 + CP n 7 + JR not taken 7 + LD (nn),A 13 = 40, rounded up].
      ITEM_LANES: { sounding: 55, frame: 45 },
      // Moves (section 19), counted from the Z80 code [C: 3 December 2026,
      // compact.asm's moves, move_get, move_next and moves_off; the test
      // checks the model is never below a measured frame]:
      //   moves      each frame: the calls, the pushes and the add to the
      //              envelope period [C: 17 + 14 + 11 + 14 + 10 + 10 + 11 = 87]
      //   move-get   each channel looked at for a buzz move, none there
      //              [C: 4 + 7 + 17 + 41 + 7 + 4 + 4 + 12 = 96]
      //   move-note  each sounding channel's note move looked for, none there
      //              [C: 4 + 11 + 7 + 17 + 41 + 10 + 11 + 4 + 4 + 4 = 113]
      //   move-got   one found, more than none [C: 142 - 41 = 101]
      //   move-pair  each channel's two moves moved on, none there
      //              [C: 76 + 33 + 33 = 142]
      //   move-next  a move there, not yet at its next step [C: 83 - 33 = 50]
      //   move-turn  on to its next step, or held on its last [C: 154 - 83 = 71]
      //   move-loop  back to its loop step, more [C: 178 - 154 = 24]
      //   item-move  #EE read, its compares first [C: 276 + 124 = 400]
      //   item-move-stop  #EF [C: 74 + 124 + 17 = 215]
      //   moves-off  every move stopped at the loop back [C: 282]
      //   item-fx    an effect item passes #EE's and #EF's compares [C: 2 x 17]
      // The noise order (section 20) [C: 9 December 2026, from the Z80's
      // own timings]: each frame the highest rank cleared, LD (nn),A 13 T;
      // each channel with noise on, its rank looked up and compared, 74 T
      // at the most [C: 7 + 7 + 7 + 4 + 7 + 7 + 10 + 7 + 7 + 7 + 4].
      NOISEORD: { frame: 13, 'noise-offset': 74 },
      // Events on any frame (section 14.1.3) [C: 23 December 2026, from the
      // Z80's own timings of compact.asm's countdown, ev_fire and #F8]:
      //   event-wait  each Play with music, nothing waiting: LD HL,nn 10,
      //               LD A,(HL) 7, OR A 4, JR Z taken 12 [C: 33]
      //   event-count a marker waiting, counted down, not yet due: JR Z not
      //               taken 7 - 12, DEC (HL) 11, CALL Z not taken 10 [C: 16]
      //   event-fire  handed on: CALL Z taken 17 - 10, then INC L 4,
      //               LD A,(HL) 7, LD (nn),A 13, LD HL,nn 10, INC (HL) 11,
      //               RET 10 [C: 7 + 55 = 62]
      //   event-row   at each row's start, the row's length against the
      //               wait: LD HL,nn 10, DEC A 4, CP (HL) 7, JR NC taken 12 [C: 33]
      //   event-cut   the row shorter than the wait: JR NC not taken 7 - 12,
      //               LD (HL),A 7, OR A 4, CALL Z not taken 10 [C: 16]
      //   item-late-event  #F8 read: the item parts' compares before its
      //               own, at the most 4 x 14 + 5 x 17 = 141, its own taken
      //               (CP n 7, JR Z 12) and 81 T of code [C: 141 + 19 + 81 = 241]
      //   item-fx     an effect item passes #F8's compare [C: CP n 7 + JR not taken 7]
      ITEM_LATEEV: { 'event-wait': 33, 'event-count': 16, 'event-fire': 62, 'event-row': 33, 'event-cut': 16, 'item-late-event': 241, 'item-fx': 14 },
      ITEM_MOVES: { moves: 87, 'move-get': 96, 'move-note': 113, 'move-got': 101, 'move-pair': 142, 'move-next': 50,
        'move-turn': 71, 'move-loop': 24, 'item-move': 400, 'item-move-stop': 215, 'moves-off': 282, 'item-fx': 34 },
      // The register writes in a loop (15.6): a counter of 7 T and 16 T each
      // of 13 registers, the last jump not taken 5 T less [C: 7 + 13 x 16 - 5 = 210].
      LOOPREGS: { frame: 210 },
      // A player holding more than one layout (15.11): at each pattern start
      // the layout byte read and tested, and a jump, 36 T at the most, and
      // a jump after each of the three numbered tracks, 12 T each
      // [C: 13 + 4 + 7 + 12 = 36; 3 x 12 = 36; 72 a pattern].
      LAYOUTS: { pattern: 72 },
      // The song apart (15.10.2): its base read from memory, 10 T more at
      // each use of it and 6 T for its positions [C: 3 tracks x 10 + 6 = 36 a pattern].
      SONG_ADDR: { pattern: 36, 'item-sound-n': 10, 'item-orn-n': 10, 'item-cont': 10, 'item-shift': 10 } }
  };
  // The player state held in its own code (SELFSTATE, 15.6): each value
  // read from its holder is LD A,n (7 T) in place of LD A,(nn) (13 T), or
  // LD DE,nn (10 T) in place of LD DE,(nn) (20 T); writes cost the same.
  // Counted only where the read runs every time the model counts the step
  // (a lower bound on the saving, so the model stays an upper bound)
  // [C, 27 November 2026, from the Z80's own timings]: on each frame played
  // the base noise (6), the shape (6) and the envelope
  // offsets (10), where the build has them; on each sounding channel the
  // lowest note (10), the line's two bytes (6 each, b1 where the build reads
  // it), the mixer (6) and the sound's header (6, with two-byte lines); on
  // each pattern started the position (6) and the numbered tracks' table
  // (10, numbered tracks without layouts). A frame after the end runs none
  // of Play's reads: its step gives the frame's saving back. (Until 3
  // December 2026 the row due was held too, 6 T a frame; Play now takes one
  // path for a frame with a row and one without, and reads no such value.)
  function selfStateSaving(sw) {
    var has = function (n) { return sw.indexOf(n) !== -1; };
    var frame = (has('NO_NOISE') ? 0 : 6) + (has('NO_ENV') ? 0 : 6) + (has('NO_ENV') || has('NO_OFFSETS') ? 0 : 10);
    var sounding = 10 + 6 + 6 + (has('NO_VOLSLIDE') && has('NO_OFFSETS') ? 0 : 6) + (has('NO_LINE2') ? 0 : 6);
    var pattern = 6 + (has('NUMBERED') && !has('LAYOUTS') ? 10 : 0);
    return { frame: -frame, finished: frame, sounding: -sounding, pattern: -pattern };
  }
  var TRIM_COST = {
    NO_CHVOL: { frame: 10, 'item-env': 84, 'item-no-orn': 19, 'row-end': 10, shape: 4, sounding: 4 },
    NO_EITEMS: { 'item-orn': 8, 'item-sound': 15, 'item-spacing': 16, 'item-volume': 14, 'row-off': 5, 'size-1': 3 },
    NO_ENV: { 'envelope-offset': 116, frame: 65, 'item-spacing': 18, 'item-volume': 2, period: 4, 'row-note': 1, 'row-skip': 1, 'size-2': 12, 'size-4': 4, sounding: 46, 'tone-off': 2 },
    NO_ENVSLIDE: { channel: 1, 'envelope-offset': 1, frame: 31, 'item-env': 26, 'item-spacing': 3, 'row-note': 1, 'row-off': 9, shape: 3, 'size-1': 3, 'size-4': 3, slide: 7, 'tone-keep': 1 },
    NO_FX: { 'item-spacing': 1, 'item-volume': 4, 'row-empty': 23, 'row-note': 25, 'row-off': 9 },
    NO_GLIDE: { 'fx-e0': 11, 'item-fx': 3, 'item-noise': 5, 'item-spacing': 3, 'row-note': 65, slide: 35 },
    NO_LINE: { 'item-noise': 16, 'item-spacing': 3, 'tone-off': 2 },
    NO_LINE2: { envelope: 59, frame: 59, 'item-volume': 4, 'row-off': 2, sounding: 2 },
    NO_LINE4: { envelope: 48, 'fx-e0': 6, 'item-no-orn': 37, orn: 32, shape: 1, sounding: 79 },
    NO_LINESTEP: { 'fx-e5': 16, 'item-noise': 14, 'item-spacing': 3, shape: 1 },
    NO_NOISE: { envelope: 52, 'envelope-slide-step': 3, frame: 44, 'fx-e0': 40, 'fx-e1': 34, 'fx-e2': 21, 'fx-e6': 39, 'on-off': 12, slide: 4, sounding: 10 },
    NO_NOTEOFF: { 'item-env': 1, 'item-fx': 2, 'item-volume': 1, 'row-note': 6, slide: 14 },
    NO_OFFSETS: { channel: 1, envelope: 109, 'envelope-slide-step': 2, frame: 119, 'fx-e0': 9, 'item-spacing': 2, 'on-off': 39, 'row-off': 3, slide: 38, 'slide-step': 3, sounding: 113 },
    NO_ONOFF: { envelope: 2, 'envelope-offset': 1, frame: 58, 'fx-e0': 6, 'fx-e1': 4, 'fx-e5': 2, 'item-fx': 7, 'item-noise': 20, 'item-spacing': 5, 'noise-offset': 1, orn: 3, 'row-note': 11, 'row-off': 9, 'size-1': 2, 'size-2': 1, 'size-4': 3, slide: 1 },
    NO_ORN: { frame: 84, 'noise-offset': 2, 'pattern-loop': 7, 'size-1': 41, 'size-2': 30, sounding: 128 },
    NO_SLIDE: { 'envelope-offset': 3, 'item-fx': 1, 'item-volume': 1, 'noise-offset': 2, orn: 2, 'row-note': 1, 'size-1': 14, 'size-2': 3, 'size-4': 8, sounding: 46 },
    NO_SPEED: { 'item-noise': 14, shape: 1 },
    NO_STEP: { 'fx-e5': 1, 'item-noise': 12 },
    NO_VOLSLIDE: { envelope: 22, 'envelope-offset': 2, frame: 13, 'item-volume': 4, 'noise-offset': 4, shape: 2, 'size-1': 8, 'size-2': 16, 'size-4': 24, sounding: 39 }
  };
  // The stream player's slowest frame: the most any frame took on all 11
  // test songs and 60 streams of random frames, in the test-only core
  // [M, 22 November 2026: 1,822 T], plus MARGIN [C: 1,822 + 150 = 1,972].
  // Its work depends only on the item read, so this holds for any song.
  var STREAM_SLOWEST = 1822 + MARGIN;

  // What the optional parts of the game build add (docs/design/game-extras.md
  // section 4), measured in the test-only core on every frame of all 11 test
  // songs, both machines, with event markers added and the volume moving on
  // every frame [M, 24 November 2026].
  var PART_COST = {
    // Each effect item read in a build with events: one more compare and a
    // jump not taken [C: CP n 7 T + JR Z not taken 7 T = 14].
    fxDispatch: 14,
    // Each event marker read, beyond the item step: 0, since the item
    // step's cost already covers it [M: with 0, the model falls short of a
    // measured frame by at most 65 T (full) and 67 T (lite), as without events].
    event: 0,
    // The music volume and fade, on every frame: the most it added to a
    // frame, against the same frame without it [M: 542 T, full and lite].
    volume: { compact: 542, compactLite: 542 },
    // Sound effects (compact-player-spec.md 16.6), on every frame, as an
    // effect may play on any: the most a frame with an effect playing took
    // over this model's frame without the effects part, on all 11 test
    // songs, both machines, a 255-frame effect giving a new tone and hiss
    // period on every frame [M, 30 November 2026, scripts/measure-effects.js:
    // 791 T].
    effects: 791
  };
  // The stream player's slowest frame in each of its game builds: the most
  // any frame took on the test songs (events added, volume moving) and on
  // 60 streams of random frames with an event every fifth frame, plus MARGIN
  // [M, 24 November 2026: 1,822, 1,962, 2,656 and 2,670 T].
  var STREAM_SLOWEST_OF = { stream: STREAM_SLOWEST, streamEvents: 1962 + MARGIN, streamVolume: 2656 + MARGIN,
    streamEventsVolume: 2670 + MARGIN };
  function streamSlowest(key) { return STREAM_SLOWEST_OF[key]; }

  // The time model's T-states for each of `count` frames of compact data
  // (without MARGIN), for the game build `key` (a player's key, or the key
  // of one of its builds with the optional parts).
  // A trimmed build (formats.buildPlayer) may be given in place of the key:
  // it is timed by the model of the player it is trimmed from, which it
  // never takes longer than [M: tests/players/game-time.test.js].
  // compactFrameTimesSteps, compactSlowestSteps: the same work in steps
  // (formats.playCompactSteps), for a paced runner.
  function compactFrameTimes(key, data, count) { return App.core.runSteps(compactFrameTimesSteps(key, data, count)); }
  function* compactFrameTimesSteps(key, data, count) {
    var trimmed = typeof key === 'object' && key.switches;
    var build = typeof key === 'object' ? key : App.players && App.players.game && App.players.game[key];
    var player = build ? build.player : key;
    var cost = COST[player];
    if (trimmed) {
      // The whole player's steps, less what each switch saves on them.
      cost = {};
      Object.keys(COST.compact).forEach(function (k) { cost[k] = COST.compact[k]; });
      key.switches.forEach(function (s) {
        var save = TRIM_COST[s] || {};
        Object.keys(save).forEach(function (k) { cost[k] = (cost[k] || 0) - save[k]; });
      });
      // The XAY 1.5 parts: their items, and what a part adds to a step.
      Object.keys(XAY_COST.items).forEach(function (k) { cost[k] = XAY_COST.items[k]; });
      key.switches.forEach(function (s) {
        var add = XAY_COST.parts[s] || {};
        Object.keys(add).forEach(function (k) { cost[k] = (cost[k] || 0) + add[k]; });
      });
      if (key.switches.indexOf('SELFSTATE') !== -1) {
        var held = selfStateSaving(key.switches);
        Object.keys(held).forEach(function (k) { cost[k] = (cost[k] || 0) + held[k]; });
      }
    }
    var events = !!build && build.parts.indexOf('EVENTS') !== -1;
    var perFrame = build && build.parts.indexOf('VOLUME') !== -1 ? PART_COST.volume[player] : 0;
    if (build && build.parts.indexOf('EFFECTS') !== -1) perFrame += PART_COST.effects;
    var out = [];
    yield* formats.playCompactSteps(data, count, null, function (step) {
      if (step === 'frame') out.push(perFrame);
      if (!out.length) return;
      var t = cost[step] || 0;
      if (step === 'item-event') t += PART_COST.event;
      if (events && step === 'item-fx') t += PART_COST.fxDispatch;
      out[out.length - 1] += t;
    });
    return out;
  }

  // The slowest frame of compact data, by the time model, over the song
  // played twice through (so its loop is played too), with MARGIN.
  function compactSlowest(key, data, frames) { return App.core.runSteps(compactSlowestSteps(key, data, frames)); }
  function* compactSlowestSteps(key, data, frames) {
    var times = yield* compactFrameTimesSteps(key, data, frames * 2);
    var worst = 0;
    for (var i = 0; i < times.length; i++) if (times[i] > worst) worst = times[i];
    return worst + MARGIN;
  }

  // ---- input

  function parseAddress(text) {
    var s = String(text === undefined || text === null ? '' : text).trim();
    var m;
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    if ((m = s.match(/^(?:#|\$|0x)([0-9a-f]+)$/i))) return parseInt(m[1], 16);
    return null;
  }
  function isPrefix(text) { return /^[A-Za-z][A-Za-z0-9_]{0,7}$/.test(String(text)); }

  formats.GAME_MARGIN = MARGIN;
  formats.GAME_COST = COST;
  formats.GAME_TRIM_COST = TRIM_COST;
  formats.GAME_PART_COST = PART_COST;
  formats.GAME_STREAM_SLOWEST = STREAM_SLOWEST_OF;
  formats.gameFrameTimes = compactFrameTimes;
  formats.gameFrameTimesSteps = compactFrameTimesSteps;
  formats.gameSlowest = compactSlowest;
  formats.gameSlowestSteps = compactSlowestSteps;
  formats.gameStreamSlowest = streamSlowest;
  formats.parseAddress = parseAddress;
  formats.isPrefix = isPrefix;
})();
