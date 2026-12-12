// SPDX-License-Identifier: GPL-3.0-or-later
// Room for sound effects (VCH-011, roadmap M4.25), the planner's side: for
// each frame of each song in the project, the channel a sound effect may
// take with the least harm to the music at that moment, as data an export
// will carry so that, in a game, an effect started on any frame takes that
// channel and the music carries on around it. How the effect player uses it
// waits for its spec section. Pure: no page. Loaded on first use (the
// effects group).
//
//   App.allocator.effectRoom(song, { window }) ->
//     { songs: [{ frames, loopFrame, channels: Uint8Array (0 A, 1 B, 2 C
//       a frame), runs: [{ from, channel }] }], bytes: { runs, packed } }
//   App.allocator.effectRoomBytes(songRoom) -> Uint8Array: the runs
//   App.allocator.effectRoomFromBytes(bytes) -> Uint8Array: a channel a frame
//   App.allocator.EFFECT_ROOM -> the figures below
//
// How: each song is played as it plays everywhere (core.sequenceSong).
// The harm of taking a channel on a frame is what is heard there: the
// volume its note started at, held until the note ends (a fading tune is
// still the tune; the loudest it has been since it started, so a note that
// swells counts at its top), nothing on a frame where the channel is
// silent (a buzz counts as full, and is heard with tone and hiss shut, as
// the chip then plays the envelope itself; a fixed volume with neither
// tone nor hiss let through is silent), times whose it is (the planner's
// lanes; a block of cells counts as a part of the middle weight), halved
// for a voice doubling a part another channel plays that frame (Thicken's
// second layer, or the same note of the same part heard louder elsewhere). A channel is chosen for what it
// would lose over the next WINDOW frames (an effect started there runs
// into them), going round to the loop point at the end, and kept until
// another loses STICK less, so an effect does not jump between channels
// for nothing. Equal harm: B, then C, then A (B holds the Chords and takes
// turns with the Drums, planner-rules.md section 1). The one hiss and the
// one buzz are the chip's whichever channel is taken, so they do not
// choose it.
//
// The data: runs of one channel, two bytes each, the channel in the top
// two bits and the run's length less one in the other fourteen (a run
// longer than 16,384 frames is split), ended by 0xFF 0xFF (channel 3, which
// no run has). Or two bits a frame. Both sizes are given; the export keeps
// the smaller.
//
// Figures:
//   WINDOW 15 frames [A]: 0.3 s at 50.02 a second [C], about a game's
//     short effect (src/core/effect-design.js: 4 to 39 frames).
//   STICK 0.5 [A]: half a full channel's harm on one frame of the
//     Chords' weight.
//   DOUBLED 0.5 [A, ruled 29 November 2026]: a doubled voice's weight
//     is halved; taking it leaves the part playing.
//   WEIGHT tune 3, bass 2.5, a block of cells 2, drums 1.5, chords 1,
//     echo 1 [A, ruled 29 November 2026]: the Tune is what is missed most,
//     then the Bass (VCH-010's order of who keeps a channel: the Tune,
//     then the Bass and the beat); the Bass is spared before the Chords.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var allocator = App.allocator = App.allocator || {};
  var core = App.core;

  var WINDOW = 15;
  var STICK = 0.5;
  var WEIGHT = { tune: 3, bass: 2.5, drums: 1.5, chords: 1, echo: 1 };
  var CELLS = 2;
  var DOUBLED = 0.5;
  var ORDER = [1, 2, 0];
  var RUN_MOST = 16384;
  var END = 0xFF;

  function weightOf(lane) {
    if (!lane) return CELLS;
    var w = 0;
    lane.split('+').forEach(function (p) { w = Math.max(w, WEIGHT[p] === undefined ? CELLS : WEIGHT[p]); });
    return w;
  }

  function harmOf(frames, lanes, voices) {
    var n = frames.length;
    var harm = new Float64Array(n * 3);
    var held = [0, 0, 0];
    var before = [null, null, null];
    var beforeLane = [null, null, null];
    var heard = [0, 0, 0];
    for (var f = 0; f < n; f++) {
      var r = frames[f];
      var L = lanes && lanes[f] ? lanes[f] : null;
      var V = voices && voices[f] ? voices[f] : [null, null, null];
      var c;
      for (c = 0; c < 3; c++) {
        var v = r[8 + c];
        var level = v & 0x10 ? 15 : v & 0x0F;
        // On the envelope the channel is heard with tone and hiss shut: the
        // chip plays the envelope itself (a buzz).
        var open = !!(v & 0x10) || !(r[7] & (1 << c)) || !(r[7] & (8 << c));
        heard[c] = open ? level : 0;
      }
      for (c = 0; c < 3; c++) {
        var lane = L ? L[c] : null;
        var voice = V[c];
        // The level the note started at, held until it ends: a fading note
        // is still the part. A note goes on from the frame before when it
        // is one frame older there, in the same part.
        var goesOn = !!voice && voice.age !== null && !!before[c] && before[c].age !== null &&
          voice.age === before[c].age + 1 && lane === beforeLane[c];
        held[c] = goesOn ? Math.max(held[c], heard[c]) : heard[c];
        before[c] = voice;
        beforeLane[c] = lane;
        if (!heard[c]) continue;
        var weight = L ? (lane ? weightOf(lane) : 0) : CELLS;
        if (doubled(c, L, V, heard)) weight *= DOUBLED;
        harm[f * 3 + c] = held[c] / 15 * weight;
      }
    }
    return harm;
  }

  // A voice doubling a part another channel plays that frame: Thicken's
  // second layer, or the same part's same note on another channel heard
  // louder (as loud: the earlier channel keeps the part).
  function doubled(c, L, V, heard) {
    var voice = V[c];
    if (!voice) return false;
    var lane = L ? L[c] : null;
    for (var d = 0; d < 3; d++) {
      if (d === c || !heard[d] || !V[d] || V[d].layer || (L ? L[d] : null) !== lane) continue;
      if (voice.layer) return true;
      if (voice.note !== null && V[d].note === voice.note && (heard[d] > heard[c] || (heard[d] === heard[c] && d < c))) return true;
    }
    return false;
  }

  function songRoom(song, window) {
    var seq = core.sequenceSong(song);
    var n = seq.frames.length;
    var loop = Math.min(Math.max(0, seq.loopFrame || 0), Math.max(0, n - 1));
    var harm = harmOf(seq.frames, seq.lanes, seq.voices);
    var at = function (x) { return x < n ? x : loop + (x - n) % Math.max(1, n - loop); };
    // What each channel would lose over the window from each frame: a
    // running sum, the frame leaving the window taken off.
    var sum = [0, 0, 0];
    var k;
    var c;
    for (k = 0; k < window; k++) for (c = 0; c < 3; c++) sum[c] += harm[at(k) * 3 + c];
    var channels = new Uint8Array(n);
    var runs = [];
    var held = -1;
    for (var f = 0; f < n; f++) {
      var best = ORDER[0];
      ORDER.forEach(function (x) { if (sum[x] < sum[best]) best = x; });
      if (held < 0 || sum[held] - sum[best] > STICK) held = best;
      channels[f] = held;
      if (!runs.length || runs[runs.length - 1].channel !== held) runs.push({ from: f, channel: held });
      for (c = 0; c < 3; c++) sum[c] += harm[at(f + window) * 3 + c] - harm[f * 3 + c];
    }
    return { frames: n, loopFrame: loop, channels: channels, runs: runs };
  }

  function effectRoomBytes(s) {
    var out = [];
    s.runs.forEach(function (r, i) {
      var to = i + 1 < s.runs.length ? s.runs[i + 1].from : s.frames;
      for (var left = to - r.from; left > 0; left -= RUN_MOST) {
        var len = Math.min(RUN_MOST, left) - 1;
        out.push((r.channel << 6) | (len >> 8), len & 0xFF);
      }
    });
    out.push(END, END);
    return new Uint8Array(out);
  }

  function effectRoomFromBytes(bytes) {
    var out = [];
    for (var i = 0; i + 1 < bytes.length; i += 2) {
      if (bytes[i] === END && bytes[i + 1] === END) break;
      var channel = bytes[i] >> 6;
      var len = ((bytes[i] & 0x3F) << 8 | bytes[i + 1]) + 1;
      for (var k = 0; k < len; k++) out.push(channel);
    }
    return new Uint8Array(out);
  }

  function effectRoom(song, options) {
    var o = options || {};
    var window = typeof o.window === 'number' && o.window >= 1 ? Math.floor(o.window) : WINDOW;
    var songs = [];
    for (var i = 0; i < core.subsongCount(song); i++) songs.push(songRoom(core.subsongOf(song, i), window));
    return {
      songs: songs,
      bytes: {
        runs: songs.reduce(function (t, s) { return t + effectRoomBytes(s).length; }, 0),
        packed: songs.reduce(function (t, s) { return t + Math.ceil(s.frames / 4); }, 0)
      }
    };
  }

  allocator.effectRoom = effectRoom;
  allocator.effectRoomBytes = effectRoomBytes;
  allocator.effectRoomFromBytes = effectRoomFromBytes;
  allocator.EFFECT_ROOM = Object.freeze({ WINDOW: WINDOW, STICK: STICK, WEIGHT: Object.freeze(WEIGHT), CELLS: CELLS, DOUBLED: DOUBLED });
})();
