// SPDX-License-Identifier: GPL-3.0-or-later
// The compact form (EXP-008, FMT-003): a song stored the way a tracker
// stores it, as small as we can make it, for the compact Z80 player.
// Written from docs/specs/compact-player-spec.md version 1.4 and the
// sequencer's rules (src/core/sequencer.js, docs/specs/pt3-spec.md), and
// from nothing else.
//
//   buildCompact(song, options) -> { ok: true, data, report, frames }
//                                  or { ok: false, reason, reasonId, reasonValues, reasons, fault }
//     fault: true when the exporter stopped on a fault of its own rather
//     than a reason in the song; it never hangs
//     reasonId names the wording (export.reason.<id>); reason and reasons
//     are plain English, for developer reports only
//     options  { target: a machine id of the table } (default: the song's own machine),
//              { spacing: false, runs: false } to write tracks without
//              spacing or runs of empty rows (for the tests)
//     data     the song data (Uint8Array), to be placed after the player
//     report   { bytes, parts: { header, positions, patterns, sounds,
//                ornaments, notes, volumes, tracks }, loopCarried, loopSettles,
//                positions, patterns, tracks, sounds, ornaments, notes, volumeRows,
//                events (how many event markers the frames matched hold) }
//     frames   the frames the data plays, as the player plays them, for
//              the song once and its loop twice more
//   playCompact(data, count, hook) -> count frames: the player's rules, run
//     in the app (the reference the Z80 player is tested against, and the
//     check the exporter makes before it keeps this form). hook(name, value)
//     is told each note-table entry looked up ('note', index), each
//     track as it starts ('track', its state) and each effect item read
//     ('effect', its first byte, #E0 to #E7) and each event marker played
//     ('event', { frame, value }: the item #E8, section 14, on the frame
//     its row starts, or #F8's on the frame it names, 14.1).
//   buildCompactSteps(song, options, kept), playCompactSteps(data, count,
//     hook, cost, layout): the same work in steps (generators, as the PT3
//     export's are), each giving the page back between its pieces of work
//     where a paced runner runs it (App.analysis.runPaced); buildCompact
//     and playCompact run them straight through.
//     options.played  { song, result }: the song as the sequencer plays
//       it, where the caller has just played that very song object; the
//       build takes those frames instead of playing it again
//     kept  an object the caller keeps for one song (the export search's
//       kept builds, player-build.js): the song's first stage (the song on
//       the machine, fitted, its tempo written, and played) is worked out
//       once and kept there, read only, for every build of that song
//
// The exporter keeps this form only if playCompact gives exactly the frames
// the sequencer gives (section 11, point 1: the song "fits"); otherwise the
// reason is given and the stream form is used.
//
// Numbers in the player are 8 and 16 bits wide, as on the Z80: a running
// total wraps where the sequencer's would grow without end. Where that makes
// a difference to the sound, the check above finds it.
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var NOTE_BASE = 24;          // compact note 0 is MIDI 24 (C-1), so 0 to 95 reach MIDI 119
  var START_NOTE = -3;         // the sequencer's starting note, MIDI 21, as a compact note
  var NO_WRITE = App.core.frame.NO_WRITE;   // "do not write the shape" (core/frame.js)
  // An instrument's lines, read from its form (core.instrumentForm.linesOf).
  var linesOf = function (smp) { return App.core.instrumentForm.linesOf(smp); };
  // The one chip's channels this form holds, in the chip's order (1A, 1B, 1C),
  // as the song accessors give them.
  var CHIP = App.core.songChips.addressesFor(1);
  var HEADER = 15;
  // The note count's high bit: a layout byte follows (15.11 point 3). The
  // note table holds at most 99 notes (MIDI 21 to 119), so the bit is spare.
  var LAYOUT_MARK = 0x80;
  // The layout byte's sound effect bits (section 16).
  var EFFECT_BANK = 0x08;
  var EFFECT_LISTS = 0x10;
  var EFFECT_BITS = 0x20;
  // The layout byte's bit 2: the song names a noise order (section 20,
  // version 1.10), in the byte just before its positions: the index of one
  // of the six orders of A, B, C, each channel's rank in it below.
  var NOISE_ORDER = 0x04;
  var NOISE_ORDERS = ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'];
  // The layout byte's bits 6 and 7 both set: a second layout byte follows
  // it (section 21.2), the rest of the header one byte later. Its bit 5:
  // the release table (section 22), whose 2-byte offset is the header's
  // last added bytes; bits 0 and 1 the effect channel then.
  var SECOND_LAYOUT = 0xc0;
  var RELEASE_TABLE = 0x20;
  var NOISE_RANKS = NOISE_ORDERS.map(function (o) { return [o.indexOf('A'), o.indexOf('B'), o.indexOf('C')]; });
  var MOST_SOUNDS = 32;        // by #80 to #9F
  var MOST_SOUNDS_N = 256;     // version 1.5, with #E9
  var MOST_ORNAMENTS_N = App.core.SONG_LIMITS.ornaments;  // version 1.5, with #EA: every ornament a song holds (FMT-039)
  var MOST_ORNAMENTS = 15;
  var MOST_VOLUMES = 16;
  var MOST_RUN = 31;
  var MOST_SPACING = 15;

  // Setting items (section 5.2).
  var SOUND = 0x80;
  var NO_ORNAMENT = 0xa0;
  var VOLUME = 0xb0;
  var SPACING = 0xc0;
  var ENV_OFF = 0xd0;
  var SLIDE = 0xe0;
  var GLIDE = 0xe1;
  var SOUND_LINE = 0xe2;
  var ORNAMENT_STEP = 0xe3;
  var ON_OFF = 0xe4;
  var ENV_SLIDE = 0xe5;
  var SPEED = 0xe6;
  var NOISE = 0xe7;
  var EVENT = 0xe8;            // version 1.4: an event marker and its value
  // Version 1.16 (section 14.1): an event marker later in its row, its
  // value and the frame of the row it fires on (1 to 255).
  var LATE_EVENT = 0xf8;
  // Version 1.5 (section 15.2).
  var SOUND_N = 0xe9;          // sound 32 to 255
  var ORNAMENT_N = 0xea;       // ornament 16 to 255
  var CONTINUE = 0xeb;         // the rest of the track is at an offset
  var SHIFTED = 0xec;          // the track is another, its notes moved
  // Version 1.7 (section 17): the speed pattern, true tempo (EDT-020).
  var SPEED_PATTERN = 0xed;    // count n (2 to 64), then n speeds
  // Version 1.8 (section 18): a lane sound's first byte has bits 6-7 set,
  // bits 0-5 the lanes present; the cost step each lane's work counts as.
  var LANE_SOUND = 0xc0;
  var LANE_STEPS = ['lane-volume', 'lane-switches', 'lane-pitch', 'lane-noise', 'lane-buzz', 'lane-shape'];
  // Version 1.8 (section 19): moves, each stored as a lane sound of one
  // pitch lane (mask #04) in the sound table.
  var MOVE = 0xee;             // frames per step - 1 and the target (bit 4: buzz); the sound table entry
  var MOVE_STOP = 0xef;        // the target: 0 the note, 1 the buzz
  var MOVE_MASK = 0x04;
  // Row items (section 5.1).
  var NOTE_OFF = 0x60;
  var EMPTY = 0x61;
  var END = 0xff;
  // Version 1.11 (section 22): release the note, each a row item.
  var RELEASE = 0xf0;          // at its sound's release length (the release table)
  var RELEASE_STEP = 0xf1;     // frames a step, 1 to 15
  var RELEASE_FADE = 0xf2;     // silent this many frames later, 1 to 255
  var RELEASE_LONG = 0xf3;     // as #F2, 256 to 65,535 frames, low byte first

  // Extra bytes after each setting item from #E0.
  var EXTRA = { 0xe0: 3, 0xe1: 3, 0xe2: 1, 0xe3: 1, 0xe4: 2, 0xe5: 3, 0xe6: 1, 0xe7: 1, 0xe8: 1, 0xe9: 1, 0xea: 1, 0xeb: 2, 0xec: 3, 0xee: 2, 0xef: 1, 0xf8: 2 };
  // The bytes of a setting item from #E0 at `at`, its first byte counted:
  // the speed pattern's are its count's, after the count (17.1).
  function itemSize(d, at) { return d[at] === SPEED_PATTERN ? 2 + d[at + 1] : 1 + EXTRA[d[at]]; }

  var s8 = function (v) { v &= 0xff; return v > 127 ? v - 256 : v; };
  var s16 = function (v) { v &= 0xffff; return v > 32767 ? v - 65536 : v; };
  var word = function (b, at) { return b[at] | (b[at + 1] << 8); };

  // ------------------------------------------------------------------ the player's rules

  // A channel's state, as the player keeps it.
  function newChannel() {
    return {
      track: 0, skip: 0, spacing: 0,
      note: START_NOTE, sounding: false, sound: 0, ornament: -1, soundPos: 0, ornamentPos: 0,
      volumeRow: 0, envelopeOn: false, volumeOffset: 0, noiseOffset: 0, envOffset: 0, toneTotal: 0,
      slideAmount: 0, slideCounter: 0, slideDelay: 0, slideStep: 0, slideToTarget: false,
      slideDistance: 0, targetNote: 0, previousNote: START_NOTE, previousSlide: 0,
      onOffCounter: 0, onTime: 0, offTime: 0, tone: 0, lanePos: [0, 0, 0, 0, 0, 0],
      // the moves on the note and the buzz (section 19): { at (the lane's
      // first byte), frames, pos, count }, or null
      moveNote: null, moveBuzz: null
    };
  }

  // Where each table of the song data starts, for the layout the data has
  // (version 1.5, section 15): numbered (15.9.1: the pattern table holds
  // track numbers and a track table follows), counts (15.9.2: the header
  // holds counts, not offsets). volumeRows 0: the rows are worked out by
  // rule (15.4). The data says which (15.11 point 3): the high bit of the
  // note count is set when a layout byte follows the note count (bit 0
  // tracks numbered, bit 1 the header without offsets, as the .xay file's
  // layout byte); the plain layout is unmarked. `layout`, when given, is
  // read in place of the layout byte (a misreading on purpose, for tests).
  function layoutOf(d) {
    var marked = (d[4] & LAYOUT_MARK) !== 0;
    return { marked: marked, numbered: marked && (d[5] & 1) !== 0, counts: marked && (d[5] & 2) !== 0 };
  }
  // Sound effects (version 1.6, section 16): the layout byte's bit 3 says
  // the song carries an effect bank, whose offset (two bytes) follows the
  // header; bit 4 that it has channel lists, whose offset, length in frames
  // and loop frame (two bytes each) follow that; bit 5 that the lists are
  // two bits a frame (else runs); bits 6 and 7 the channel for every effect
  // when there are no lists. Offsets count from the song's first byte.
  // -> null, or { flags, size (the bytes after the header), bank, lists,
  // frames, loop, bits, channel }.
  function effectDataOf(d, marked) {
    var f = marked ? d[5] : 0;
    if (!(f & EFFECT_BANK)) return null;
    // Bits 6 and 7 at 3 mark a second layout byte, whose bits 0 and 1
    // are then the channel (21.2).
    var channel = (f >> 6) & 3;
    if (channel === 3) channel = d[6] & 3;
    return { flags: f, size: f & EFFECT_LISTS ? 8 : 2, channel: channel, bits: !!(f & EFFECT_BITS), lists: !!(f & EFFECT_LISTS) };
  }
  function tablesOf(d, layout) {
    var mark = layoutOf(d);
    var l = layout || mark;
    var t = { numbered: !!l.numbered, counts: !!l.counts, marked: mark.marked };
    // The second layout byte (21.2), or 0.
    var second = mark.marked && (d[5] & SECOND_LAYOUT) === SECOND_LAYOUT;
    t.second = second ? d[6] : 0;
    var m = mark.marked ? (second ? 2 : 1) : 0;
    var fx = effectDataOf(d, mark.marked);
    // The noise order's byte (section 20) comes after the effect bytes,
    // then the release table's offset (section 22) ends the header.
    var nord = mark.marked && (d[5] & NOISE_ORDER) ? 1 : 0;
    var rel = t.second & RELEASE_TABLE ? 2 : 0;
    var ext = (fx ? fx.size : 0) + nord + rel;
    t.noteCount = d[4] & ~LAYOUT_MARK & 0xff;
    if (t.counts) {
      t.header = (t.numbered ? 10 : 9) + m;
      var p = 5 + m;
      t.effectsAt = t.header;
      t.header += ext;
      var s = p + (t.numbered ? 2 : 1);
      var at = t.header + d[1];
      t.patternTable = at;
      if (t.numbered) { at += 3 * d[p]; t.trackTable = at; at += 2 * d[p + 1]; } else at += 6 * d[p];
      t.soundTable = at; at += 2 * d[s];
      t.ornamentTable = at; at += 2 * d[s + 1];
      t.noteTable = at; at += 2 * t.noteCount;
      t.volumeRows = d[s + 2] ? at : 0;
      t.sounds = d[s];
      t.ornaments = d[s + 1];
    } else {
      t.header = HEADER + m;
      var o = 5 + m;
      t.effectsAt = t.header;
      t.header += ext;
      if (t.numbered) { t.patternTable = t.header + d[1]; t.trackTable = word(d, o); } else t.patternTable = word(d, o);
      t.soundTable = word(d, o + 2);
      t.ornamentTable = word(d, o + 4);
      t.noteTable = word(d, o + 6);
      t.volumeRows = word(d, o + 8);
      t.sounds = (t.ornamentTable - t.soundTable) / 2;
      t.ornaments = (t.noteTable - t.ornamentTable) / 2;
    }
    if (fx) {
      var e = t.effectsAt;
      fx.bankAt = word(d, e);
      if (fx.lists) { fx.listsAt = word(d, e + 2); fx.frames = word(d, e + 4); fx.loop = word(d, e + 6); }
      t.effects = fx;
    } else t.effects = null;
    t.noiseOrderAt = nord ? t.header - 1 - rel : -1;
    t.noiseOrder = nord ? d[t.noiseOrderAt] : 0;
    // The release table (22.1): one byte a sound, in sound-table order.
    t.releaseTable = rel ? word(d, t.header - 2) : 0;
    // The track of channel k in pattern p.
    t.track = function (p, k) {
      return t.numbered ? word(d, t.trackTable + 2 * d[t.patternTable + 3 * p + k]) : word(d, t.patternTable + 6 * p + 2 * k);
    };
    return t;
  }

  // The frames a step of playCompactSteps plays before it gives the page back:
  // 2,048 frames take about 3 ms of the page's time alone and about 9 ms
  // with the time model's costs counted [M: 22 December 2026, Node v24 on the
  // development PC, the 85-block test song: 195,072 frames in 301 ms
  // counted, 1.5 us a frame alone], well inside the 50 ms a paced runner
  // works before it hands the page back (analysis/dsp.js CHUNK_MS), so the
  // runner, not this count, sets how long the page waits.
  var STRETCH = 2048;
  function playCompact(data, count, hook, cost, layout) { return App.core.runSteps(playCompactSteps(data, count, hook, cost, layout)); }
  function* playCompactSteps(data, count, hook, cost, layout) {
    var d = data;
    var c = cost || function () {};
    var T = tablesOf(d, layout);
    var positionCount = d[1];
    var loopPosition = d[2];
    var lowest = s8(d[3]);
    var noteCount = T.noteCount;
    var soundTable = T.soundTable;
    var ornamentTable = T.ornamentTable;
    var noteTable = T.noteTable;
    var volumeRows = T.volumeRows;
    var HEAD = T.header;

    var chans = [newChannel(), newChannel(), newChannel()];
    // Each channel's rank in the song's noise order (section 20); the
    // channel of the highest rank with noise on in a frame sets the noise.
    var ranks = NOISE_RANKS[T.noiseOrder] || NOISE_RANKS[0];
    var noiseRank = -1;
    // Rows by rule: a channel starts on the row of channel volume 15.
    if (!volumeRows) chans.forEach(function (ch) { ch.volumeRow = 15; });
    var chip = {
      speed: d[0], rowCounter: 1, position: -1, finished: false, speedPattern: -1, speedNext: 0,
      baseNoise: 0, frameNoise: 0, envPeriod: 0, envSlideAmount: 0, envSlideCounter: 0,
      envSlideDelay: 0, envSlideStep: 0, shape: NO_WRITE, lastShape: 0,
      // An event marker later in its row (14.1.3): the frames still to wait
      // (0: none waits) and the value it hands on.
      wait: 0, pending: 0
    };
    var regs = new Uint8Array(14);
    regs[7] = 0x3f;

    function soundAt(n) { return word(d, soundTable + 2 * n); }
    function ornamentAt(n) { return n < 0 ? -1 : word(d, ornamentTable + 2 * n); }
    function soundLength(at) { return (d[at] & 0x3f) + 1; }
    function ornamentLength(at) { return at < 0 ? 1 : d[at]; }
    function period(note) {
      var i = note - lowest;
      c('period');
      if (i < 0) { i = 0; c('period-low'); }
      if (i > noteCount - 1) { i = noteCount - 1; c('period-high'); }
      if (hook) hook('note', i);
      return word(d, noteTable + 2 * i);
    }

    function startPattern() {
      c('pattern');
      chip.position += 1;
      if (chip.position >= positionCount) {
        if (loopPosition === 0xff) return false;
        chip.position = loopPosition;
        c('pattern-loop');
        // Back at the loop, every move stops (19.3 point 4).
        c('moves-off');
        chans.forEach(function (ch) { ch.moveNote = null; ch.moveBuzz = null; });
      }
      var pat = d[HEAD + chip.position];
      for (var k = 0; k < 3; k++) {
        var ch = chans[k];
        ch.track = T.track(pat, k);
        ch.skip = 0;
        ch.spacing = 0;
        ch.shift = 0;
        if (hook) hook('track', { channel: k, track: ch.track, sound: ch.sound, ornament: ch.ornament, volume: ch.volumeRow, envelopeOn: ch.envelopeOn });
      }
      chip.baseNoise = 0;
      return true;
    }

    // A move's step this frame, and the move moved on by a frame (19.3).
    function moveStep(mv) {
      var h = d[mv.at];
      return s16(word(d, mv.at + (h & 0x80 ? 1 : 2) + 2 * mv.pos));
    }
    function moveNext(mv) {
      c('move-next');
      mv.count += 1;
      if (mv.count < mv.frames) return;
      c('move-turn');
      mv.count = 0;
      var h = d[mv.at];
      if (mv.pos < (h & 0x3f)) mv.pos += 1;
      else if (!(h & 0x80)) { mv.pos = d[mv.at + 1]; c('move-loop'); }
    }

    function clearNote(ch) {
      ch.soundPos = 0; ch.ornamentPos = 0; ch.volumeOffset = 0; ch.noiseOffset = 0; ch.envOffset = 0;
      ch.toneTotal = 0; ch.slideAmount = 0; ch.slideCounter = 0; ch.onOffCounter = 0;
      ch.lanePos = [0, 0, 0, 0, 0, 0];
    }

    // A lane sound at `s` (version 1.8, section 18): each present lane's
    // step this frame, its position moved on (18.3), made into one line:
    // { b0, b1, pitch } as a four-byte line's, and `off`, the offset the
    // line moves the noise (noise on) or the buzz period by. Its buzz shape
    // and restart are applied here, on a channel whose buzz is on.
    function playLanes(ch, s) {
      var mask = d[s] & 0x3f;
      var at = s + 1;
      var vol = 0x0f, sw = 1, pitch = 0, noise = 0, buzz = 0, shape = NO_WRITE;
      var keeps = [false, false, false, false, false, false];
      for (var i = 0; i < 6; i++) {
        if (!(mask & (1 << i))) continue;
        c(LANE_STEPS[i]);
        var h = d[at++];
        var last = h & 0x3f;
        var keep = !!(h & 0x40);
        var hold = !!(h & 0x80);
        var loop = hold ? 0 : d[at++];
        var p = ch.lanePos[i];
        var step = -1;
        var zero = false;
        if (p > last) {
          if (hold) { step = last; zero = keep; c('lane-again'); } else p = loop;
        }
        if (step < 0) { step = p; ch.lanePos[i] = p < last ? p + 1 : (hold ? last + 1 : loop); }
        keeps[i] = keep;
        var n = last + 1;
        if (i === 0) { vol = d[at + step]; at += n; }
        else if (i === 1) { var two = d[at + (step >> 1)]; sw = step & 1 ? two >> 4 : two & 0x0f; at += (n + 1) >> 1; }
        else if (i === 2) { pitch = zero ? 0 : s16(word(d, at + 2 * step)); at += 2 * n; }
        else if (i === 3) { noise = zero ? 0 : s8(d[at + step]); at += n; }
        else if (i === 4) { buzz = zero ? 0 : s8(d[at + step]); at += n; }
        else { shape = d[at + step]; at += n; }
      }
      var noiseOn = (sw & 2) !== 0;
      if (ch.envelopeOn) {
        if (shape !== NO_WRITE) chip.shape = shape;
        else if ((sw & 8) && chip.shape === NO_WRITE) chip.shape = chip.lastShape;
      }
      return {
        b0: (vol & 0x0f) | ((sw & 7) << 4) | (keeps[2] ? 0x80 : 0),
        b1: (((vol >> 4) & 3) << 6) | ((noiseOn ? keeps[3] : keeps[4]) ? 0x20 : 0),
        pitch: pitch,
        off: noiseOn ? noise : buzz
      };
    }

    function effect(ch, at) {
      var b = d[at];
      var v1 = d[at + 1];
      var w = word(d, at + 2);
      c('fx-' + b.toString(16));
      switch (b) {
        case SLIDE:
          ch.slideDelay = v1; ch.slideStep = s16(w); ch.slideCounter = v1; ch.slideToTarget = false; ch.onOffCounter = 0;
          break;
        case GLIDE:
          ch.slideDelay = v1; ch.slideCounter = v1;
          ch.targetNote = ch.note;
          ch.note = ch.previousNote;
          ch.slideDistance = s16(period(ch.targetNote) - period(ch.previousNote));
          ch.slideAmount = ch.previousSlide;
          ch.slideStep = (ch.slideDistance - ch.slideAmount) < 0 ? s16(-w) : s16(w);
          ch.slideToTarget = true;
          ch.onOffCounter = 0;
          break;
        case SOUND_LINE:
          ch.soundPos = Math.min(v1, soundLength(soundAt(ch.sound)) - 1);
          break;
        case ORNAMENT_STEP:
          ch.ornamentPos = Math.min(v1, ornamentLength(ornamentAt(ch.ornament)) - 1);
          break;
        case ON_OFF:
          ch.onTime = v1; ch.offTime = d[at + 2]; ch.onOffCounter = v1; ch.slideCounter = 0; ch.slideAmount = 0;
          break;
        case ENV_SLIDE:
          chip.envSlideDelay = v1; chip.envSlideStep = s16(w); chip.envSlideCounter = v1;
          break;
        case SPEED:
          // A speed ends a speed pattern (17.1, rule 3).
          chip.speed = v1;
          chip.speedPattern = -1;
          break;
        default:
          throw new Error('not an effect item: ' + b);
      }
    }

    // Reads one row of channel k. Gives false if the song has ended.
    function readRow(k) {
      var ch = chans[k];
      c('row');
      if (ch.skip > 0) { ch.skip -= 1; c('row-skip'); return true; }
      var p = ch.track;
      if (d[p] === END) {
        c('row-end');
        if (k !== 0) return true;
        if (!startPattern()) return false;
        p = ch.track;
      }
      var effects = -1;
      for (;;) {
        if (!(p >= 0 && p < d.length)) throw new RangeError('the data is read outside itself, at ' + p + ' of ' + d.length);
        var b = d[p];
        if (b < 0x80) break;
        c('item');
        if (b === EVENT) {
          // Not a channel setting and not an effect: handed on as it is read,
          // on the frame its row starts (section 14).
          c('item-event');
          if (hook) hook('event', { frame: n, value: d[p + 1] });
          p += 2;
          continue;
        }
        if (b === LATE_EVENT) {
          // Later in the row (14.1.3 point 1): it waits that many frames. A
          // frame of 0, never written, is taken as #E8 (14.1.2 point 3).
          c('item-late-event');
          if (d[p + 2] === 0) { if (hook) hook('event', { frame: n, value: d[p + 1] }); } else { chip.pending = d[p + 1]; chip.wait = d[p + 2]; }
          p += 3;
          continue;
        }
        // Version 1.8 (section 19.2): a move starts or stops from this row.
        if (b === MOVE) {
          c('item-move');
          var mv = { at: soundAt(d[p + 2]) + 1, frames: (d[p + 1] & 0x0f) + 1, pos: 0, count: 0 };
          if (d[p + 1] & 0x10) ch.moveBuzz = mv; else ch.moveNote = mv;
          p += 3;
          continue;
        }
        if (b === MOVE_STOP) {
          c('item-move-stop');
          if (d[p + 1]) ch.moveBuzz = null; else ch.moveNote = null;
          p += 2;
          continue;
        }
        // Version 1.5 (section 15.2).
        if (b === SOUND_N) { ch.sound = d[p + 1]; c('item-sound-n'); p += 2; continue; }
        if (b === ORNAMENT_N) { ch.ornament = d[p + 1] - 1; ch.ornamentPos = 0; c('item-orn-n'); p += 2; continue; }
        if (b === CONTINUE) { p = word(d, p + 1); c('item-cont'); continue; }
        if (b === SHIFTED) { ch.shift = s8(d[p + 1]); p = word(d, p + 2); c('item-shift'); continue; }
        // The speed pattern (17.1): this row takes the first speed, each
        // row after the next, round again after the last.
        if (b === SPEED_PATTERN) {
          c('item-speedpat');
          chip.speedPattern = p + 1;
          chip.speed = d[p + 2];
          chip.speedNext = 1;
          p += 2 + d[p + 1];
          continue;
        }
        if (b >= 0xe0) {
          c(b === NOISE ? 'item-noise' : 'item-fx');
          if (hook) hook('effect', b);
          if (b !== NOISE && effects < 0) effects = p;
          if (b === NOISE) chip.baseNoise = d[p + 1];
          p += 1 + EXTRA[b];
          continue;
        }
        if (b < NO_ORNAMENT) { ch.sound = b - SOUND; c('item-sound'); }
        else if (b < VOLUME) { ch.ornament = b === NO_ORNAMENT ? -1 : b - NO_ORNAMENT - 1; ch.ornamentPos = 0; c(b === NO_ORNAMENT ? 'item-no-orn' : 'item-orn'); }
        else if (b < SPACING) { ch.volumeRow = b - VOLUME; c('item-volume'); }
        else if (b < ENV_OFF) { ch.spacing = b - SPACING; c('item-spacing'); }
        else if (b === ENV_OFF) { ch.envelopeOn = false; ch.ornamentPos = 0; c('item-env-off'); }
        else {
          c('item-env');
          chip.envPeriod = word(d, p + 1);
          ch.envelopeOn = true;
          chip.shape = b - ENV_OFF;
          chip.envSlideAmount = 0;
          chip.envSlideCounter = 0;
          ch.ornamentPos = 0;
          p += 2;
        }
        p += 1;
      }
      var row = d[p];
      c(row < NOTE_OFF ? 'row-note' : row === NOTE_OFF ? 'row-off' : 'row-empty');
      if (row < NOTE_OFF) {
        ch.previousNote = ch.note;
        ch.previousSlide = ch.slideAmount;
        clearNote(ch);
        ch.note = s8(row + (ch.shift || 0));
        ch.sounding = true;
        ch.skip = ch.spacing;
      } else if (row === NOTE_OFF) {
        clearNote(ch);
        ch.sounding = false;
        ch.skip = ch.spacing;
      } else {
        ch.skip = row - EMPTY;
      }
      if (effects >= 0) {
        for (var q = effects; q < p;) {
          var e = d[q];
          if (e !== NOISE) effect(ch, q);
          q += 1 + EXTRA[e];
        }
      }
      ch.track = p + 1;
      return true;
    }

    function playChannel(k) {
      var ch = chans[k];
      var envelopeAdd = 0;
      var toneOn = true;
      var noiseOn = true;
      var volume = 0;
      c('channel');
      if (ch.sounding) {
        c('sounding');
        var s = soundAt(ch.sound);
        var lane = (d[s] & 0xc0) === 0xc0 ? playLanes(ch, s) : null;
        var len = soundLength(s);
        var size = [1, 2, 4][d[s] >> 6];
        var o = ornamentAt(ch.ornament);
        var olen = ornamentLength(o);
        if (!lane && ch.soundPos >= len) ch.soundPos = d[s + 1];
        if (ch.ornamentPos >= olen) ch.ornamentPos = o < 0 ? 0 : d[o + 1];
        var line = s + 2 + ch.soundPos * size;
        var b0 = lane ? lane.b0 : d[line];
        var b1 = lane ? lane.b1 : size > 1 ? d[line + 1] : 0;
        var pitch = lane ? lane.pitch : size > 2 ? s16(word(d, line + 2)) : 0;
        var orn = o < 0 ? 0 : s8(d[o + 2 + ch.ornamentPos]);
        c(lane ? 'lanes' : 'size-' + size);
        if (o >= 0) c('orn');
        if (b0 & 0x80) c('tone-keep');

        var toneSum = s16(pitch + ch.toneTotal);
        if (b0 & 0x80) ch.toneTotal = toneSum;
        // A move on the note is added last (19.3 point 2).
        var noteMove = 0;
        c('move-note');
        if (ch.moveNote) { c('move-got'); noteMove = moveStep(ch.moveNote); }
        ch.tone = (period(ch.note + orn) + toneSum + ch.slideAmount + noteMove) & 0xfff;

        if (ch.slideCounter > 0) {
          c('slide');
          ch.slideCounter -= 1;
          if (ch.slideCounter === 0) {
            c('slide-step');
            if (ch.slideToTarget) c('glide-check');
            ch.slideAmount = s16(ch.slideAmount + ch.slideStep);
            ch.slideCounter = ch.slideDelay;
            if (ch.slideToTarget &&
                ((ch.slideStep < 0 && ch.slideAmount <= ch.slideDistance) ||
                 (ch.slideStep >= 0 && ch.slideAmount >= ch.slideDistance))) {
              ch.note = ch.targetNote;
              ch.slideAmount = 0;
              ch.slideCounter = 0;
              c('glide-end');
            }
          }
        }

        var slide = b1 >> 6;
        if (slide) {
          c('volume-slide');
          ch.volumeOffset += slide === 1 ? -1 : 1;
          if (ch.volumeOffset > 15) ch.volumeOffset = 15;
          if (ch.volumeOffset < -15) ch.volumeOffset = -15;
        }
        var lv = (b0 & 0x0f) + ch.volumeOffset;
        if (lv < 0) lv = 0;
        if (lv > 15) lv = 15;
        volume = volumeRows ? d[volumeRows + 16 * ch.volumeRow + lv] : Math.floor((ch.volumeRow * lv + 7) / 15);
        if ((b0 & 0x40) && ch.envelopeOn) { volume |= 0x10; c('envelope'); }
        if (b1 & 0x20) c('offset-keep');

        var offset = (b1 & 0x10) ? (b1 & 0x1f) - 32 : (b1 & 0x1f);
        if (lane) offset = s8(offset + lane.off);
        c(b0 & 0x20 ? 'noise-offset' : 'envelope-offset');
        if (b0 & 0x20) {
          var ns = s8(offset + ch.noiseOffset);
          if (b1 & 0x20) ch.noiseOffset = ns;
          if (ranks[k] >= noiseRank) { chip.frameNoise = ns; noiseRank = ranks[k]; }
        } else {
          var es = s16(offset + ch.envOffset);
          if (b1 & 0x20) ch.envOffset = es;
          envelopeAdd = es;
        }
        toneOn = !!(b0 & 0x10);
        noiseOn = !!(b0 & 0x20);

        if (!lane) {
          ch.soundPos += 1;
          if (ch.soundPos >= len) ch.soundPos = d[s + 1];
        }
        ch.ornamentPos += 1;
        if (ch.ornamentPos >= olen) ch.ornamentPos = o < 0 ? 0 : d[o + 1];
      }
      if (ch.onOffCounter > 0) {
        c('on-off');
        ch.onOffCounter -= 1;
        if (ch.onOffCounter === 0) {
          c('on-off-turn');
          ch.sounding = !ch.sounding;
          ch.onOffCounter = ch.sounding ? ch.onTime : ch.offTime;
        }
      }
      regs[k * 2] = ch.tone & 0xff;
      regs[k * 2 + 1] = (ch.tone >> 8) & 0x0f;
      regs[8 + k] = volume;
      if (!toneOn) { regs[7] |= 1 << k; c('tone-off'); }
      if (!noiseOn) { regs[7] |= 1 << (k + 3); c('noise-off'); }
      return envelopeAdd;
    }

    var out = [];
    startPattern();
    for (var n = 0; n < count; n++) {
      if (n && n % STRETCH === 0) yield;
      c('frame');
      if (chip.finished) {
        c('finished');
        var silent = Uint8Array.from(regs);
        silent[13] = NO_WRITE;
        out.push(silent);
        continue;
      }
      // The countdown (14.1.3 point 2), before the rows are read: a marker
      // waiting fires in the Play call that plays its frame.
      c('event-wait');
      if (chip.wait > 0) {
        c('event-count');
        chip.wait -= 1;
        if (chip.wait === 0) { c('event-fire'); if (hook) hook('event', { frame: n, value: chip.pending }); }
      }
      chip.rowCounter -= 1;
      var due = chip.rowCounter === 0;
      if (due) c('due');
      regs[7] = 0;
      var envTotal = 0;
      var ended = false;
      noiseRank = -1;
      for (var k = 0; k < 3 && !ended; k++) {
        if (due && !readRow(k)) { ended = true; break; }
        envTotal += playChannel(k);
      }
      if (ended) {
        chip.finished = true;
        regs[7] = 0x3f; regs[8] = 0; regs[9] = 0; regs[10] = 0;
        var f = Uint8Array.from(regs);
        f[13] = NO_WRITE;
        out.push(f);
        continue;
      }
      if (due) {
        chip.rowCounter = chip.speed;
        // A row shorter than its marker's frame: the marker fires on the
        // row's last frame at the latest (14.1.10 point 2); on this one
        // where the row lasts a frame.
        c('event-row');
        if (chip.wait > chip.rowCounter - 1) {
          c('event-cut');
          chip.wait = chip.rowCounter - 1;
          if (chip.wait === 0) { c('event-fire'); if (hook) hook('event', { frame: n, value: chip.pending }); }
        }
        if (chip.speedPattern >= 0) {
          c('speedpat-step');
          chip.speed = d[chip.speedPattern + 1 + chip.speedNext];
          chip.speedNext = (chip.speedNext + 1) % d[chip.speedPattern];
        }
      }
      // Moves (19.3): the buzz move's step from the last of A, B and C with
      // one, then every move moves on, sounding or not.
      // The steps count only in a player with the move code (frame-time.js).
      var buzzMove = 0;
      c('moves');
      for (var m = 2; m >= 0; m--) {
        c('move-get');
        if (chans[m].moveBuzz) { c('move-got'); buzzMove = moveStep(chans[m].moveBuzz); break; }
      }
      chans.forEach(function (ch) {
        c('move-pair');
        if (ch.moveNote) moveNext(ch.moveNote);
        if (ch.moveBuzz) moveNext(ch.moveBuzz);
      });
      var env = (chip.envPeriod + envTotal + chip.envSlideAmount + buzzMove) & 0xffff;
      regs[11] = env & 0xff;
      regs[12] = env >> 8;
      regs[6] = (chip.baseNoise + chip.frameNoise) & 0x1f;
      if (chip.envSlideCounter > 0) {
        c('envelope-slide');
        chip.envSlideCounter -= 1;
        if (chip.envSlideCounter === 0) {
          c('envelope-slide-step');
          chip.envSlideCounter = chip.envSlideDelay;
          chip.envSlideAmount = s16(chip.envSlideAmount + chip.envSlideStep);
        }
      }
      if (chip.shape !== NO_WRITE) { c('shape'); chip.lastShape = chip.shape; }
      regs[13] = chip.shape;
      chip.shape = NO_WRITE;
      out.push(Uint8Array.from(regs));
    }
    return out;
  }

  // ------------------------------------------------------------------ building the data

  function isEmptyCell(c) {
    return !c || (c.note === undefined && c.sample === undefined && c.ornament === undefined && c.volume === undefined &&
      c.envelope === undefined && c.noise === undefined && !(c.effects && c.effects.length));
  }

  // A reason the form cannot hold a song: its id (the wording is
  // export.reason.<id>, help text S.4, or a stand-in), the values its
  // sentence takes, and plain English for developer reports.
  function why(id, values, text) { return { id: id, values: values, text: text }; }
  function refused(first, all) {
    return { ok: false, reason: first.text, reasonId: first.id, reasonValues: first.values, reasons: (all || []).map(function (x) { return x.text; }) };
  }

  // Section 11, point 1, for what can be told from the song without playing it.
  function reasonsItDoesNotFit(song, positions) {
    var r = [];
    if (song.target.chips !== 1) r.push(why('chips', {}, 'it uses more than one chip'));
    if (song.parts && song.parts.length) r.push(why('parts', {}, 'it has extra parts, which this form cannot hold'));
    if (!song.samples.length) r.push(why('no-sounds', {}, 'it has no instruments'));
    if (positions.length > 255) r.push(why('positions', {}, 'it has more than 255 positions'));
    var effectTypes = { slide: 1, portamento: 1, samplePosition: 1, ornamentPosition: 1, onOff: 1, envelopeSlide: 1, speed: 1,
      vibrato: 1, buzzVibrato: 1, move: 1, buzzMove: 1 };
    song.samples.forEach(function (s, i) {
      // A lane sound's lanes always fit section 18's bytes.
      if (App.core.isLaneSound(s)) return;
      var t = linesOf(s);
      if (!t) { r.push(why('sound-long', { n: i }, 'instrument ' + i + ' is longer than 64 lines')); return; }
      t.frames.forEach(function (l) {
        var off = l.noise ? (l.noiseOffset || 0) : (l.envOffset || 0);
        if (off < -16 || off > 15) r.push(why('sound-offset', { n: i }, 'instrument ' + i + ' moves the noise or envelope by more than 16 in one line'));
        if ((l.pitch || 0) < -32768 || (l.pitch || 0) > 32767) r.push(why('sound-tone', { n: i }, 'instrument ' + i + ' has a tone offset outside 16 bits'));
      });
    });
    song.ornaments.forEach(function (o, i) { if (o.steps.length > 255) r.push(why('ornament-long', { n: i }, 'ornament ' + i + ' is longer than 255 steps')); });
    var seen = {};
    positions.forEach(function (p) {
      if (seen[p]) return;
      seen[p] = true;
      App.core.songChips.forEachCells(song.patterns[p], function (list) {
        list.forEach(function (c) {
          if (!c) return;
          if (typeof c.note === 'number' && (c.note < NOTE_BASE || c.note > NOTE_BASE + 95)) r.push(why('note-range', {}, 'a note is below C-1 or above B-8'));
          if (c.envelope && c.envelope !== 'off' && (c.envelope.shape < 1 || c.envelope.shape > 14)) r.push(why('shape', {}, 'an envelope shape is 0 or 15'));
          if (c.noise !== undefined && (c.noise < 0 || c.noise > 31)) r.push(why('noise', {}, 'a noise value is outside 0 to 31'));
          (c.effects || []).forEach(function (fx) { if (!effectTypes[fx.type]) r.push(why('effect', { type: fx.type }, 'an effect this form does not hold: ' + fx.type)); });
        });
      });
    });
    return r.filter(function (x, i) { return r.findIndex(function (y) { return y.text === x.text; }) === i; });
  }

  // The song's tone period for each MIDI note from `first`, as the sequencer has them.
  function fullNoteTable(song) {
    var lookup = App.core.songPeriodLookup(song);
    var first = song.tuning && song.tuning.kind === 'table' ? song.tuning.firstNote : App.core.NOTE_MIN;
    var last = song.tuning && song.tuning.kind === 'table' ? first + song.tuning.periods.length - 1 : App.core.NOTE_MAX;
    var periods = [];
    for (var n = first; n <= last; n++) periods.push(lookup(n));
    return { first: first, periods: periods };
  }

  function volumeRowOf(song, v) {
    var row = [];
    for (var l = 0; l < 16; l++) row.push(song.volumeTable ? song.volumeTable.levels[v][l] : App.core.scaleVolume(v, l));
    return row;
  }

  // A lane sound as stored (section 18): the first byte, bits 6-7 set and
  // the lanes present in bits 0-5, then each present lane: its count, keep
  // and hold byte, its loop step unless it holds, and its steps. A lane
  // equal to its default is left out (18.4).
  function laneBytes(lanes) {
    var mask = 0;
    var body = [];
    App.core.LANES.forEach(function (name, i) {
      var lane = lanes[name];
      if (!lane || App.core.laneIsDefault(name, lane)) return;
      mask |= 1 << i;
      var st = lane.steps;
      body.push((st.length - 1) | (lane.keep ? 0x40 : 0) | (lane.hold ? 0x80 : 0));
      if (!lane.hold) body.push(lane.loop);
      if (name === 'volume') st.forEach(function (v) { body.push((v.volume & 0x0f) | ((v.slide < 0 ? 1 : v.slide > 0 ? 2 : 0) << 4)); });
      else if (name === 'switches') {
        var nib = function (v) { return v ? (v.tone ? 1 : 0) | (v.noise ? 2 : 0) | (v.buzz ? 4 : 0) | (v.restart ? 8 : 0) : 0; };
        for (var k = 0; k < st.length; k += 2) body.push(nib(st[k]) | (nib(st[k + 1]) << 4));
      } else if (name === 'pitch') st.forEach(function (v) { body.push(v & 0xff, (v >> 8) & 0xff); });
      else if (name === 'shape') st.forEach(function (v) { body.push(v === null ? NO_WRITE : v); });
      else st.forEach(function (v) { body.push(v & 0xff); });
    });
    return [LANE_SOUND | mask].concat(body);
  }

  // One sound as stored (section 6): the smallest line size that holds it;
  // a lane sound in the form chosen for it (laneForms), by default its lanes.
  function soundBytes(smp) {
    if (App.core.isLaneSound(smp)) return laneBytes(App.core.instrumentForm.soundLanes(smp));
    var s = linesOf(smp) || App.core.instrumentForm.tableLines(smp);
    var size = 1;
    s.frames.forEach(function (l) {
      var off = l.noise ? (l.noiseOffset || 0) : (l.envOffset || 0);
      if (off || l.offsetAccumulates || l.volumeSlide) size = Math.max(size, 2);
      if (l.pitch || l.pitchAccumulates) size = 4;
    });
    var out = [(s.frames.length - 1) | ((size === 1 ? 0 : size === 2 ? 1 : 2) << 6), s.loop];
    s.frames.forEach(function (l) {
      var b0 = (l.volume & 15) | (l.tone ? 0x10 : 0) | (l.noise ? 0x20 : 0) | (l.env ? 0x40 : 0) |
        (size === 4 && l.pitchAccumulates ? 0x80 : 0);
      out.push(b0);
      if (size > 1) {
        var off = l.noise ? (l.noiseOffset || 0) : (l.envOffset || 0);
        var vs = l.volumeSlide < 0 ? 1 : l.volumeSlide > 0 ? 2 : 0;
        out.push((off & 0x1f) | (l.offsetAccumulates ? 0x20 : 0) | (vs << 6));
      }
      if (size === 4) out.push(l.pitch & 0xff, (l.pitch >> 8) & 0xff);
    });
    return out;
  }

  function ornamentBytes(o) {
    return [o.steps.length, o.loop].concat(o.steps.map(function (s) { return s & 0xff; }));
  }
  function isEmptyOrnament(o) { return o.steps.every(function (s) { return s === 0; }); }

  // The settings and the row item of one cell, in the player's order:
  // envelope, sound, ornament, noise, volume, then the effects. `last`
  // holds what the channel is known to have (undefined where it is not
  // known), so that a setting that would change nothing is left out:
  // the sound or volume it already has; the ornament it already has, or
  // "envelope off" when it is already off, on a row with a note or a note
  // off (which puts the ornament back to its first step anyway).
  function cellParts(c, maps, last) {
    var set = [];
    var fx = [];
    var row = 'empty';
    if (c) {
      var noted = c.note !== undefined;
      if (c.envelope !== undefined) {
        if (c.envelope === 'off') {
          if (!(noted && last.envelopeOn === false)) set.push(ENV_OFF);
          last.envelopeOn = false;
        } else {
          set.push(ENV_OFF + c.envelope.shape, c.envelope.period & 0xff, (c.envelope.period >> 8) & 0xff);
          last.envelopeOn = true;
        }
      }
      if (c.sample !== undefined) {
        var sn = maps.sound[c.sample];
        // Sounds 32 to 255 by #E9 (version 1.5, section 15.2).
        if (sn !== last.sound) { if (sn < MOST_SOUNDS) set.push(SOUND + sn); else set.push(SOUND_N, sn); }
        last.sound = sn;
      }
      if (c.ornament !== undefined) {
        var on = maps.ornament[c.ornament];
        // Ornaments 16 to 255 (entries 15 up) by #EA.
        if (!(noted && on === last.ornament)) {
          if (on < 0) set.push(NO_ORNAMENT);
          else if (on < MOST_ORNAMENTS) set.push(NO_ORNAMENT + 1 + on);
          else set.push(ORNAMENT_N, on + 1);
        }
        last.ornament = on;
      }
      if (c.noise !== undefined) set.push(NOISE, c.noise);
      // A tempo played true (17.2): its run of speeds as one speed pattern
      // item, or a plain speed where the run is one speed.
      (c.effects || []).forEach(function (e) {
        if (e.type !== 'speed' || typeof e.bpm !== 'number') return;
        // Put back mid-run at the loop (17.1 rule 3): the run from speed
        // `at`, so the first pass plays on unchanged.
        var run = maps.speeds(e.bpm);
        var from = (e.at || 0) % run.length;
        if (run.length > 1) set.push.apply(set, [SPEED_PATTERN, run.length].concat(run.slice(from), run.slice(0, from)));
      });
      if (c.volume !== undefined) {
        var vr = maps.volume[c.volume];
        if (vr !== last.volume) set.push(VOLUME + vr);
        last.volume = vr;
      }
      // Moves (19.2): started or stopped as the row is read.
      (c.effects || []).forEach(function (e) {
        var key = moveKey(e);
        if (key === undefined) return;
        var target = App.core.MOVE_EFFECTS[e.type] === 'buzz' ? 1 : 0;
        if (key === null) set.push(MOVE_STOP, target);
        else set.push(MOVE, ((e.frames - 1) & 0x0f) | (target << 4), maps.move[key]);
      });
      (c.effects || []).forEach(function (e) {
        switch (e.type) {
          case 'slide': fx.push(SLIDE, e.delay, e.step & 0xff, (e.step >> 8) & 0xff); break;
          case 'portamento': {
            var st = Math.abs(e.step);
            fx.push(GLIDE, e.delay, st & 0xff, (st >> 8) & 0xff);
            break;
          }
          case 'samplePosition': fx.push(SOUND_LINE, e.line); break;
          case 'ornamentPosition': fx.push(ORNAMENT_STEP, e.step); break;
          case 'onOff': fx.push(ON_OFF, e.on, e.off); break;
          case 'envelopeSlide': fx.push(ENV_SLIDE, e.delay, e.step & 0xff, (e.step >> 8) & 0xff); break;
          case 'speed':
            if (typeof e.bpm !== 'number') fx.push(SPEED, e.frames);
            else if (maps.speeds(e.bpm).length === 1) fx.push(SPEED, maps.speeds(e.bpm)[0]);
            break;
          default: break;
        }
      });
      if (c.note === 'off') row = 'off';
      else if (typeof c.note === 'number') row = c.note - NOTE_BASE;
    }
    var bytes = set.concat(fx);
    return { bytes: bytes, row: row, empty: bytes.length === 0 && row === 'empty' };
  }

  // The curve a move effect plays, as a key: 'v' and the depth for a
  // vibrato, 'm' and its number for a move of the list; null for a stop,
  // undefined for another effect.
  function moveKey(e) {
    if (!App.core.MOVE_EFFECTS || App.core.MOVE_EFFECTS[e.type] === undefined) return undefined;
    var vibrato = e.type === 'vibrato' || e.type === 'buzzVibrato';
    var n = vibrato ? e.depth : e.move;
    return n > 0 ? (vibrato ? 'v' : 'm') + n : null;
  }
  // A move as stored (19.1): a lane sound holding only its pitch lane.
  function moveBytes(m) {
    var out = [LANE_SOUND | MOVE_MASK, (m.steps.length - 1) | (m.hold ? 0x80 : 0)];
    if (!m.hold) out.push(m.loop);
    m.steps.forEach(function (v) { out.push(v & 0xff, (v >> 8) & 0xff); });
    return out;
  }

  // One channel's part of one pattern, written the shortest way (section
  // 11, point 5): spacing and runs of empty rows chosen by trying every
  // choice, row by row from the end (a shortest-path search).
  // `entry`: what the channel is known to have whenever this track starts
  // (a field left out where it is not known). events (channel A only): the
  // event marker of each row that has one, { value, frame }; it is written
  // first on its row, #E8 and its value for the row's first frame (section
  // 14), else #F8, its value and its frame (14.1.2), and the row always has
  // a row item of its own.
  function encodeTrack(cells, rows, isA, maps, entry, how, events) {
    var runs = !how || how.runs !== false;
    var spaced = !how || how.spacing !== false;
    var e0 = entry || {};
    var last = { sound: e0.sound, volume: e0.volume, ornament: e0.ornament, envelopeOn: e0.envelopeOn };
    var parts = [];
    for (var i = 0; i < rows; i++) parts.push(cellParts(cells[i], maps, last));
    if (isA && events) {
      for (i = 0; i < rows; i++) {
        if (events[i] === undefined) continue;
        var ev = events[i];
        parts[i].bytes = (ev.frame ? [LATE_EVENT, ev.value, ev.frame] : [EVENT, ev.value]).concat(parts[i].bytes);
        parts[i].empty = false;
      }
    }
    var end = rows;
    if (!isA) while (end > 0 && parts[end - 1].empty) end--;

    // emptyRun[i]: how many empty rows start at i (within the stored rows).
    var emptyRun = new Array(rows + 1).fill(0);
    for (i = rows - 1; i >= 0; i--) emptyRun[i] = parts[i].empty ? emptyRun[i + 1] + 1 : 0;

    var INF = 1e9;
    // cost[i][s]: the bytes for rows i onwards with spacing s in force.
    var cost = [];
    var pick = [];
    for (i = 0; i <= rows; i++) { cost.push(new Array(16).fill(i >= end ? 0 : INF)); pick.push(new Array(16).fill(null)); }
    for (i = end - 1; i >= 0; i--) {
      for (var s = 0; s <= MOST_SPACING; s++) {
        var best = INF;
        var choice = null;
        var p = parts[i];
        if (p.empty) {
          var most = Math.min(emptyRun[i], runs ? MOST_RUN : 1, end - i);
          for (var k = 1; k <= most; k++) {
            var c1 = 1 + cost[i + k][s];
            if (c1 < best) { best = c1; choice = { kind: 'run', count: k, spacing: s }; }
          }
        }
        for (var x = 0; x <= (spaced ? MOST_SPACING : 0); x++) {
          var change = x !== s ? 1 : 0;
          var next;
          if (p.row === 'empty') {
            if (p.empty && x === s) continue;   // the plain empty row is the run of one above
            next = i + 1;
          } else {
            // The x rows after a note or a note off are empty by themselves.
            var avail = emptyRun[i + 1] !== undefined ? emptyRun[i + 1] : 0;
            if (i + 1 + x > end) {
              if (isA) continue;
              if (avail < end - i - 1) continue;
            } else if (avail < x) continue;
            next = Math.min(i + 1 + x, end);
          }
          var c2 = change + p.bytes.length + 1 + cost[next][x];
          if (c2 < best) { best = c2; choice = { kind: 'row', spacing: x, change: change, next: next }; }
        }
        cost[i][s] = best;
        pick[i][s] = choice;
      }
    }
    var out = [];
    // Where each read of a row starts, and the spacing then in force: the
    // places another track may continue into (version 1.5, #EB).
    var rowStarts = [];
    var sp = 0;
    i = 0;
    while (i < end) {
      rowStarts.push({ at: out.length, spacing: sp });
      var ch = pick[i][sp];
      if (!ch || !((ch.kind === 'run' ? i + ch.count : ch.next) > i)) throw new RangeError('the track writer does not move on at row ' + i);
      if (ch.kind === 'run') {
        out.push(ch.count === 1 ? EMPTY : 0x60 + ch.count);
        i += ch.count;
        continue;
      }
      if (ch.change) out.push(SPACING + ch.spacing);
      sp = ch.spacing;
      var pp = parts[i];
      for (var b = 0; b < pp.bytes.length; b++) out.push(pp.bytes[b]);
      out.push(pp.row === 'empty' ? EMPTY : pp.row === 'off' ? NOTE_OFF : pp.row);
      i = ch.next;
    }
    rowStarts.push({ at: out.length, spacing: sp });
    out.push(END);
    out.rowStarts = rowStarts;
    return out;
  }

  // Which songs' instruments and ornaments are played, and whether the
  // first instrument is played before any channel chooses one.
  function usage(song, positions) {
    var sounds = [];
    var ornaments = [];
    var volumes = [15];
    var moves = [];
    var addOnce = function (list, v) { if (list.indexOf(v) === -1) list.push(v); };
    var chosen = [false, false, false];
    var uses = {};
    positions.forEach(function (p) {
      var pat = song.patterns[p];
      for (var r = 0; r < pat.rows; r++) {
        for (var k = 0; k < 3; k++) {
          var c = App.core.songChips.cellsAt(pat, CHIP[k])[r];
          if (!c) continue;
          if (c.sample !== undefined) { chosen[k] = true; addOnce(sounds, c.sample); uses[c.sample] = (uses[c.sample] || 0) + 1; }
          else if (!chosen[k] && (c.note !== undefined || (c.effects && c.effects.length))) addOnce(sounds, 0);
          if (c.ornament !== undefined && !isEmptyOrnament(song.ornaments[c.ornament])) addOnce(ornaments, c.ornament);
          if (c.volume !== undefined) addOnce(volumes, c.volume);
          (c.effects || []).forEach(function (e) { var key = moveKey(e); if (key) addOnce(moves, key); });
        }
      }
    });
    if (!sounds.length) sounds.push(0);
    // Instrument 0 is the starting one, so it keeps the number 0.
    if (sounds.indexOf(0) > 0) { sounds.splice(sounds.indexOf(0), 1); sounds.unshift(0); }
    // Over 32 sounds (version 1.5): the most used take the one-byte numbers
    // 0 to 31, so fewer need #E9. Within 32 the order is as before.
    if (sounds.length > 32) {
      var rest = sounds.slice(1).sort(function (a, b) { return (uses[b] || 0) - (uses[a] || 0) || sounds.indexOf(a) - sounds.indexOf(b); });
      sounds = [sounds[0]].concat(rest);
    }
    volumes = [15].concat(volumes.slice(1).sort(function (a, b) { return a - b; }));
    return { sounds: sounds, ornaments: ornaments, volumes: volumes, moves: moves };
  }

  // Lays the parts out (section 2). Gives the data and the size of each part.
  // Version 1.5 (section 15): parts.form { numbered (15.9.1), counts
  // (15.9.2) }; parts.rule: no volume rows stored, they are worked out by
  // rule (15.4); a track may carry link { pos, track, at }: its bytes at pos
  // and pos + 1 are the offset of byte `at` of track `track` (#EB, #EC).
  function layout(parts) {
    var form = parts.form || {};
    var positions = parts.positions;
    var patterns = parts.patterns;
    var sounds = parts.sounds;
    var ornaments = parts.ornaments;
    var notes = parts.notes;
    var volumes = parts.rule ? [] : parts.volumes;
    var tracks = parts.tracks;
    // Sound effects (section 16): the bank, and the channel lists where
    // there are any, stored after everything else, their offsets after
    // the header.
    var fx = parts.effects || null;
    var lists = fx && fx.lists ? fx.lists : null;
    // A layout item marks the data (15.11 point 3): the note count's high
    // bit, then the layout byte after the note count.
    // A noise order (section 20) is marked by bit 2, its byte last.
    var order = parts.noiseOrder || 0;
    var marked = !!(form.numbered || form.counts || fx || order);
    var m = marked ? 1 : 0;
    var effectsAt = (form.counts ? (form.numbered ? 10 : 9) : HEADER) + m;
    var head = effectsAt + (fx ? (lists ? 8 : 2) : 0) + (order ? 1 : 0);
    var at = head + positions.length;
    var patternTable = at; at += (form.numbered ? 3 : 6) * patterns.length;
    var trackTable = at; if (form.numbered) at += 2 * tracks.length;
    var soundTable = at; at += 2 * sounds.length;
    var ornamentTable = at; at += 2 * ornaments.length;
    var noteTable = at; at += 2 * notes.length;
    var volumeRows = at; at += 16 * volumes.length;
    var trackAt = [];
    tracks.forEach(function (t) { trackAt.push(at); at += t.length; });
    var soundAt = [];
    sounds.forEach(function (s) { soundAt.push(at); at += s.length; });
    var ornamentAt = [];
    ornaments.forEach(function (o) { ornamentAt.push(at); at += o.length; });
    var listsAt = at; if (lists) at += lists.bytes.length;
    var bankAt = at; if (fx) at += fx.bank.length;
    if (notes.length > 127) throw new RangeError('more notes than the note count holds');
    var d = new Uint8Array(at);
    var put16 = function (o, v) { d[o] = v & 0xff; d[o + 1] = (v >> 8) & 0xff; };
    d[0] = parts.speed;
    d[1] = positions.length;
    d[2] = parts.loop;
    d[3] = parts.lowest & 0xff;
    d[4] = notes.length | (marked ? LAYOUT_MARK : 0);
    if (marked) d[5] = (form.numbered ? 1 : 0) | (form.counts ? 2 : 0);
    if (order) { d[5] |= NOISE_ORDER; d[head - 1] = order; }
    if (fx) {
      d[5] |= EFFECT_BANK | ((fx.channel === undefined ? 2 : fx.channel) << 6);
      put16(effectsAt, bankAt);
      d.set(fx.bank, bankAt);
      if (lists) {
        d[5] |= EFFECT_LISTS | (lists.bits ? EFFECT_BITS : 0);
        put16(effectsAt + 2, listsAt);
        put16(effectsAt + 4, lists.frames);
        put16(effectsAt + 6, lists.loop);
        d.set(lists.bytes, listsAt);
      }
    }
    var f = 5 + m;
    if (form.counts) {
      var s = f + (form.numbered ? 2 : 1);
      d[f] = patterns.length;
      if (form.numbered) d[f + 1] = tracks.length;
      d[s] = sounds.length;
      d[s + 1] = ornaments.length;
      d[s + 2] = volumes.length;
    } else {
      put16(f, form.numbered ? trackTable : patternTable); put16(f + 2, soundTable); put16(f + 4, ornamentTable); put16(f + 6, noteTable);
      put16(f + 8, parts.rule ? 0 : volumeRows);
    }
    positions.forEach(function (p, i) { d[head + i] = p; });
    patterns.forEach(function (tr, i) {
      for (var k = 0; k < 3; k++) {
        if (form.numbered) d[patternTable + 3 * i + k] = tr[k];
        else put16(patternTable + 6 * i + 2 * k, trackAt[tr[k]]);
      }
    });
    if (form.numbered) tracks.forEach(function (t, i) { put16(trackTable + 2 * i, trackAt[i]); });
    sounds.forEach(function (x, i) { put16(soundTable + 2 * i, soundAt[i]); d.set(x, soundAt[i]); });
    ornaments.forEach(function (o, i) { put16(ornamentTable + 2 * i, ornamentAt[i]); d.set(o, ornamentAt[i]); });
    notes.forEach(function (p, i) { put16(noteTable + 2 * i, p); });
    volumes.forEach(function (row, i) { d.set(row, volumeRows + 16 * i); });
    tracks.forEach(function (t, i) {
      d.set(t, trackAt[i]);
      if (t.link) put16(trackAt[i] + t.link.pos, trackAt[t.link.track] + t.link.at);
    });
    var sum = function (list) { return list.reduce(function (n, x) { return n + x.length; }, 0); };
    return {
      data: d,
      trackAt: trackAt,
      sizes: {
        header: head, positions: positions.length, patterns: (form.numbered ? 3 : 6) * patterns.length + (form.numbered ? 2 * tracks.length : 0),
        sounds: 2 * sounds.length + sum(sounds), ornaments: 2 * ornaments.length + sum(ornaments),
        notes: 2 * notes.length, volumes: 16 * volumes.length, tracks: sum(tracks),
        effectBank: fx ? fx.bank.length : 0, effectLists: lists ? lists.bytes.length : 0, effectHeader: head - effectsAt - (order ? 1 : 0),
        noiseOrder: order ? 1 : 0
      }
    };
  }

  // Sounds started at a line (#E2, asked for the .xay file): a sound that
  // is a later part of another (the same lines from line k on, looping at
  // the same place) is played as the other started at line k, so it need
  // not be stored. Every note on such a sound names the longer one and
  // gets a start-at-line effect; a note whose sound comes from an earlier
  // pattern cannot be told here, which the frame check after this catches.
  // -> { song, notes } or null when no sound is a later part of another.
  function lineStartsOf(song) {
    var loops = song.samples.map(function (smp) { return App.core.isLaneSound(smp) ? null : linesOf(smp).loop; });
    var lines = song.samples.map(function (smp) { return App.core.isLaneSound(smp) ? null : linesOf(smp).frames.map(function (l) { return JSON.stringify(l); }); });
    var to = {};
    var any = false;
    song.samples.forEach(function (b, j) {
      if (!lines[j]) return;
      for (var a = 0; a < song.samples.length; a++) {
        if (a === j || !lines[a]) continue;
        var k = lines[a].length - lines[j].length;
        if (k <= 0 || k > 255 || loops[j] !== loops[a] - k) continue;
        var same = true;
        for (var i = 0; i < lines[j].length && same; i++) same = lines[j][i] === lines[a][k + i];
        if (same) { to[j] = { sound: a, line: k }; any = true; return; }
      }
    });
    if (!any) return null;
    // Only a sound whose stored bytes are more than its notes' start-at-line
    // items (two bytes a note) is worth it.
    var uses = {};
    song.patterns.forEach(function (pat) {
      App.core.songChips.forEachCells(pat, function (list) {
        var now = null;
        list.forEach(function (c) {
          if (!c) return;
          if (c.sample !== undefined) now = c.sample;
          if (now !== null && typeof c.note === 'number') uses[now] = (uses[now] || 0) + 1;
        });
      });
    });
    Object.keys(to).forEach(function (j) { if (soundBytes(song.samples[j]).length <= 2 * (uses[j] || 0)) delete to[j]; });
    // A chain (b in a, a in c) ends at a sound that is in no other.
    Object.keys(to).forEach(function (j) {
      var t = to[j];
      var guard = 0;
      while (to[t.sound] && guard++ < song.samples.length) t = { sound: to[t.sound].sound, line: t.line + to[t.sound].line };
      to[j] = t.line <= 255 && !to[t.sound] ? t : null;
    });
    var out = JSON.parse(JSON.stringify(song));
    var notes = 0;
    out.patterns.forEach(function (pat) {
      App.core.songChips.forEachCells(pat, function (list) {
        var now = null;
        list.forEach(function (c) {
          if (!c) return;
          if (c.sample !== undefined) now = c.sample;
          var t = now !== null ? to[now] : null;
          if (!t) return;
          if (c.sample !== undefined || typeof c.note === 'number') c.sample = t.sound;
          if (typeof c.note !== 'number') return;
          var fx = c.effects = c.effects || [];
          var at = fx.findIndex(function (e) { return e.type === 'samplePosition'; });
          if (at >= 0) fx[at].line += t.line;
          else fx.push({ type: 'samplePosition', line: t.line });
          notes++;
        });
      });
    });
    return notes ? { song: out, notes: notes } : null;
  }
  function sameFrames(a, b) {
    if (a.frames.length !== b.frames.length || a.loopFrame !== b.loopFrame || a.loop.carried !== b.loop.carried || a.loop.settles !== b.loop.settles) return false;
    for (var i = 0; i < a.frames.length; i++) if (!sameFrame(a.frames[i], b.frames[i])) return false;
    return true;
  }

  function sameFrame(a, b) {
    for (var r = 0; r < 14; r++) if (a[r] !== b[r]) return false;
    return true;
  }

  // A fault in the work below (data read outside itself, a writer that does
  // not move on, anything thrown) ends in a refusal, never a hang: the song
  // then goes in the stream form, which plays every song exactly.
  // The bytes of player code a lane sound takes (18.4), counted against the
  // bytes lane sounds save over their tables when choosing which to store:
  // the whole game build with and without ITEM_LANES, 1,902 and 2,359 bytes
  // [M: 3 December 2026, the app's assembler; 397 bytes where the build
  // leaves out the buzz, noise, offsets, tone offsets and volume slides;
  // tests/players/lanes.test.js checks the figure].
  var LANES_CODE = 457;

  // Section 18.4: each lane sound the song uses whose frames a table sound
  // holds (no shape or restart step, a repeat within 64 lines) is stored as
  // that table where the table is no larger; where lane sounds are left,
  // and every one of them has a table, they are tables too unless their
  // lanes save more than the player's lane code costs. -> the song, lane
  // sounds stored as tables written as tables (a copy where any is).
  function laneForms(song, used) {
    var list = used.filter(function (n) { return App.core.isLaneSound(song.samples[n]); });
    if (!list.length) return song;
    var tables = {};
    var lanesLeft = [];
    var saved = 0;
    var all = true;
    list.forEach(function (n) {
      var lanes = App.core.instrumentForm.soundLanes(song.samples[n]);
      var t = App.core.lanesToTable(lanes);
      var lb = laneBytes(lanes).length;
      if (!t) { lanesLeft.push(n); all = false; return; }
      var tb = soundBytes({ frames: t.frames, loop: t.loop }).length;
      if (tb <= lb) tables[n] = t;
      else { lanesLeft.push(n); saved += tb - lb; tables[n] = t; }
    });
    var asTable = function (n) { return !!tables[n] && (lanesLeft.indexOf(n) === -1 || (all && saved <= LANES_CODE)); };
    if (!list.some(asTable)) return song;
    var out = JSON.parse(JSON.stringify(song));
    list.forEach(function (n) {
      if (!asTable(n)) return;
      out.samples[n] = App.core.instrumentForm.withLines(out.samples[n], tables[n].frames, tables[n].loop);
    });
    return out;
  }

  // The bytes of player code the speed pattern item takes (17.2.4), counted
  // against its data when choosing between the two ways a tempo is written
  // [M: 3 December 2026, the game build with and without ITEM_SPEEDPAT,
  // tests/players/speed-pattern.test.js; 75 on 2 December 2026, before
  // Play's one path for a frame with a row made its jump to the end a JP
  // in every build].
  var SPEEDPAT_CODE = 74;

  // A tempo played true is written one of two ways (section 17.2): as speed
  // pattern items ('items') or as #E6 on each row where the speed changes
  // ('plain'). Both are built and the shorter kept, the player code the
  // item needs counted; a song whose tempos are all whole numbers of frames
  // a step is written as plain speeds, byte for byte as before (17.4.1).
  // Can the compact player (.xay and its builds) hold this?
  // (core/frame.js) One chip, once a frame. Its reasons are its own
  // reason ids ('chips', as reasonsItDoesNotFit gives, and 'extras').
  var HOLDS = Object.freeze({ chips: 1, extras: false, reasons: { chips: 'chips', extras: 'extras' } });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  // kept (optional): where the song's first stages are kept for the builds
  // to come (buildSteps); left out, they are kept for this call's own
  // builds only.
  function buildCompact(song, options, kept) { return App.core.runSteps(buildCompactSteps(song, options, kept)); }
  function* buildCompactSteps(song, options, kept) {
    try {
      var o = options || {};
      var stages = kept || {};
      // The song on the machine chosen, its tempo kept (EDT-020): a song of
      // plain speeds moved to another frame rate plays tempos there.
      song = App.core.onMachine(song, o.target || song.target.machine);
      if (o.tempoForm || !App.core.usesTempo(song)) return yield* buildSteps(song, o, stages, 'song');
      var plain = yield* buildSteps(song, Object.assign({}, o, { tempoForm: 'plain' }), stages, 'song');
      if (!runsTempo(song)) return plain;
      var items = yield* buildSteps(song, Object.assign({}, o, { tempoForm: 'items' }), stages, 'song');
      var cost = items.ok ? items.data.length + (compactUses(items.data).speedPattern ? SPEEDPAT_CODE : 0) : Infinity;
      var chosen = !plain.ok || cost < plain.data.length ? items : plain;
      if (!chosen.ok) return chosen;
      // What the tempo costs (17.2.5): the bytes over the same song at the
      // first speed of each tempo, the player code for #ED counted.
      var machine = o.target || song.target.machine;
      var whole = stages[machine + ' whole song'];
      if (!whole) {
        whole = JSON.parse(JSON.stringify(song));
        delete whole.bpm;
        whole.speed = App.core.paceLength(App.core.songPace(song));
        whole.patterns.forEach(function (p) { App.core.songChips.forEachCells(p, function (l) { l.forEach(function (c) { if (c && c.effects) c.effects.forEach(function (e) { delete e.bpm; }); }); }); });
        stages[machine + ' whole song'] = whole;
      }
      var base = yield* buildSteps(whole, o, stages, 'whole');
      chosen.report.tempoCost = base.ok ? Math.max(0, (chosen === items ? cost : plain.data.length) - base.data.length) : null;
      return chosen;
    } catch (e) {
      return Object.assign(refused(why('differs', {}, 'the exporter stopped on a fault: ' + (e && e.message || e))), { fault: true });
    }
  }

  // The bar lines of `from` (each block's, from its first row) as rows
  // counted through its positions once, where `s` plays as many rows; else
  // null (bars.js then takes each block's own).
  function barLinesOf(from, s) {
    var count = function (x) { return x.positions.reduce(function (n, p) { return n + x.patterns[p].rows; }, 0); };
    if (count(from) !== count(s)) return null;
    var bar = formats.barRows(from);
    var lines = [];
    var g = 0;
    from.positions.forEach(function (p) {
      for (var r = 0; r < from.patterns[p].rows; r++, g++) if (r % bar === 0) lines.push(g);
    });
    return lines;
  }

  // True if a tempo of the song takes more than one speed on its machine.
  function runsTempo(song) {
    var runs = function (bpm) { return typeof bpm === 'number' && App.core.tempoSpeeds(song, bpm).length > 1; };
    if (runs(song.bpm)) return true;
    return song.patterns.some(function (p) {
      return App.core.songChips.someCells(p, function (list) {
        return list.some(function (c) { return !!(c && c.effects && c.effects.some(function (e) { return e.type === 'speed' && runs(e.bpm); })); });
      });
    });
  }

  // The song of cells `s` with its tempo as speed pattern items: the song's
  // own tempo as a tempo change on its first row. A song of cells fitted
  // from a song with parts has plain speeds; its tempo is put back on its
  // first row from the song it was fitted from (`from`), where that song
  // has one tempo and no other change. -> the song, or null.
  function tempoItems(s, from) {
    var t = JSON.parse(JSON.stringify(s));
    var first = t.patterns[t.positions[0]];
    if (!first || !first.rows) return null;
    var speedOn = function (row) { return App.core.songChips.someCells(first, function (l) { return !!(l[row] && l[row].effects && l[row].effects.some(function (e) { return e.type === 'speed'; })); }); };
    var put = function (bpm) {
      var cell = App.core.songChips.cellsAt(first, CHIP[0])[0] || {};
      cell.effects = (cell.effects || []).concat([{ type: 'speed', frames: App.core.tempoSpeeds(t, bpm)[0], bpm: bpm }]);
      App.core.songChips.cellsAt(first, CHIP[0])[0] = cell;
      t.speed = App.core.tempoSpeeds(t, bpm)[0];
    };
    if (App.core.usesTempo(t)) {
      if (typeof t.bpm === 'number' && !speedOn(0)) put(t.bpm);
      delete t.bpm;
      return loopTempo(t);
    }
    if (typeof from.bpm !== 'number') return null;
    var changes = from.patterns.some(function (p) {
      return App.core.songChips.someCells(p, function (l) { return l.some(function (c) { return !!(c && c.effects && c.effects.some(function (e) { return e.type === 'speed'; })); }); });
    });
    if (changes) return null;
    t.patterns.forEach(function (p) {
      App.core.songChips.forEachCells(p, function (l) {
        l.forEach(function (c, r) {
          if (!c || !c.effects) return;
          var kept = c.effects.filter(function (e) { return e.type !== 'speed'; });
          if (kept.length) c.effects = kept; else delete c.effects;
          if (!Object.keys(c).length) l[r] = null;
        });
      });
    });
    put(from.bpm);
    return t;
  }

  // The song `t` (tempos as speed effects) with the tempo in force at the
  // loop position written on that position's first row where the song ends
  // on another (17.1 rule 3): the player keeps the speed it ends with, the
  // sequencer puts the tempo back. A block the loop goes to that is also
  // played elsewhere is copied first, so only the loop's row carries it.
  // The song `t` (tempos as speed effects, written from `s`) with its
  // loop's positions written twice, the loop going to the copy, whose
  // first row starts the tempo run at the place `s` reaches there the
  // second time through; null where there is no loop to copy.
  function loopRunTwice(t, s) {
    var core = App.core;
    if (!(s.loopPosition >= 0) || s.loopPosition >= s.positions.length) return null;
    var pace = core.songPace(s);
    var atLoop = null;
    for (var i = 0; i < s.positions.length; i++) {
      if (i === s.loopPosition) atLoop = pace;
      pace = core.blockPace(s, s.positions[i], pace).end;
    }
    var second = core.loopPace(s, pace, atLoop);
    var out = JSON.parse(JSON.stringify(t));
    var copied = out.positions.slice(out.loopPosition);
    var firstCopy = JSON.parse(JSON.stringify(out.patterns[copied[0]]));
    if (!firstCopy.rows) return null;
    App.core.songChips.forEachCells(firstCopy, function (list) {
      var c = list[0];
      if (!c || !c.effects) return;
      var kept = c.effects.filter(function (e) { return e.type !== 'speed'; });
      if (kept.length) c.effects = kept; else delete c.effects;
      if (!Object.keys(c).length) list[0] = null;
    });
    var cell = core.songChips.cellsAt(firstCopy, CHIP[0])[0] || {};
    cell.effects = (cell.effects || []).concat([core.paceEffect(second)]);
    core.songChips.cellsAt(firstCopy, CHIP[0])[0] = cell;
    out.patterns.push(firstCopy);
    copied[0] = out.patterns.length - 1;
    out.loopPosition = out.positions.length;
    out.positions = out.positions.concat(copied);
    return out;
  }

  function loopTempo(t) {
    var core = App.core;
    var pace = core.songPace(t);
    var atLoop = null;
    // The loop's start: the first position for a song with no loop point (core.loopOf).
    var loopAt = core.loopOf(t).start.position;
    for (var i = 0; i < t.positions.length; i++) {
      if (i === loopAt) atLoop = pace;
      pace = core.blockPace(t, t.positions[i], pace).end;
    }
    if (core.loopPace(t, pace, atLoop) === pace) return t;
    var pi = t.positions[loopAt];
    var p = t.patterns[pi];
    if (!p.rows || core.songChips.someCells(p, function (l) { return !!(l[0] && l[0].effects && l[0].effects.some(function (e) { return e.type === 'speed'; })); })) return t;
    if (t.positions.some(function (x, n) { return x === pi && n !== loopAt; })) {
      p = JSON.parse(JSON.stringify(p));
      t.patterns.push(p);
      t.positions[loopAt] = t.patterns.length - 1;
    }
    var cell = core.songChips.cellsAt(p, CHIP[0])[0] || {};
    cell.effects = (cell.effects || []).concat([core.paceEffect(atLoop)]);
    core.songChips.cellsAt(p, CHIP[0])[0] = cell;
    return t;
  }

  // A refusal given again: a copy, so no two builds hand out the same one.
  function refusedAgain(r) { return Object.assign({}, r); }

  // The song's first stage, the same for every build of it on one machine
  // (EXP-008: the search builds the song's data many times): the song on
  // the machine's clock, its instruments' envelopes and kept slides
  // written, and, for a song with notes in its parts, the song of cells
  // the planner's frames are written as. -> { s, unfitted, fitted, played
  // (s as the sequencer plays it, filled in when first asked for) } or
  // { refusal }. Read only once made: every build of the song starts here.
  // o.played: the frames of the song the caller has just played, handed to
  // the fit where the song fitted is that very object.
  function* firstStage(song, machine, o) {
    // The note table is the sequencer's for the target chosen (section 8):
    // the song is played with that machine's clock.
    var s = song;
    var clock = App.core.machines.chipClock(machine);
    if (clock === null) clock = undefined;
    if (machine !== song.target.machine || song.target.clock !== clock) {
      s = JSON.parse(JSON.stringify(song));
      s.target.machine = machine;
      s.target.clock = clock;
      // Its stored sounds written at the new clock (FMT-032).
      App.core.soundForm.songAtClock(s);
      // Its tempo kept (EDT-020); nothing changes on the same machine.
      App.core.keepTempo(s, song.target.machine);
    }
    // An instrument's own envelope is written as the envelope of each note
    // it starts on, tuned for the machine chosen (sequencer.js).
    s = App.core.withInstrumentEnvelopes(s);
    // A note keeping the slide (scene-features spec 0.2) is held as a copy
    // of its sound carrying the amount, where that plays every frame the
    // same (scene.js); otherwise the frame check below refuses the song.
    if (App.core.keptSlidesAsSounds) s = App.core.keptSlidesAsSounds(s) || s;
    // A song with notes in a block's parts plays the whole-song planner's
    // frames: they are first written as a song of cells that plays every
    // register of every frame the same (compact-fit.js, ADR-0023), and that
    // song is stored. Without the fitter loaded, the check below refuses it.
    var fitted = null;
    var unfitted = s;
    var played = null;
    if (formats.fitCompactSongSteps && formats.compactNeedsFit(s)) {
      var fit = yield* formats.fitCompactSongSteps(s, o.played && o.played.song === s ? o.played.result : null);
      if (!fit.ok) return { refusal: refused(why(fit.reasonId, fit.reasonValues, fit.reason)) };
      s = fit.song;
      // The fit's check played the song of cells as the fit made it: those
      // frames are the song's only where nothing is set on it here.
      var asMade = true;
      if (App.core.playsOnce(unfitted) && !App.core.playsOnce(s)) { App.core.setPlaysOnce(s, true); asMade = false; }  // a song with no loop point keeps none
      // The song of cells may hold other blocks: it keeps the tempo runs
      // fitted to the song's own blocks (EDT-020, section 17.2.1).
      // Only a song with a tempo reads it (core/tempo.js blockLength); a
      // song of plain speeds plays the same with it set.
      if (!(s.tempoBlocks > 0)) { s.tempoBlocks = App.core.blockLength(unfitted); if (App.core.usesTempo(s)) asMade = false; }
      fitted = fit.report;
      if (asMade && fit.played) played = fit.played;
    }
    return { s: s, unfitted: unfitted, fitted: fitted, played: played };
  }
  // The first stage's song as the sequencer plays it: the frames the
  // caller has just played of this very song object where it hands them
  // (options.played), else played here, once, and kept on the stage.
  function playedOf(first, o) {
    if (!first.played) first.played = o.played && o.played.song === first.s ? o.played.result : App.core.sequenceSong(first.s);
    return first.played;
  }
  // The song with its tempo written the way asked (section 17.2), and that
  // song as played: -> { s, played } or { refusal }. The song so written
  // must play every frame as before.
  function* tempoStage(first, o) {
    var s = first.s;
    if (!o.tempoForm) return { s: s, played: playedOf(first, o) };
    var asked = o.tempoForm === 'items' ? tempoItems(s, first.unfitted) : App.core.explicitSpeeds(s);
    if (!asked) return { refusal: refused(why('differs', {}, 'its tempo cannot be written ' + (o.tempoForm === 'items' ? 'as one speed pattern' : 'as plain speeds'))) };
    if (asked === s) return { s: s, played: playedOf(first, o) };
    var playedS = playedOf(first, o);
    yield;
    var playedAsked = App.core.sequenceSong(asked);
    yield;
    if (!sameFrames(playedAsked, playedS)) {
      // A tempo run that goes on over the loop at another place than the
      // loop's first row starts it (17.1 rule 3): the loop's positions
      // written twice, the copy's first row starting the run where the
      // song's second time through the loop does (section 11).
      var twice = o.tempoForm === 'items' && playedS.loop.carried ? loopRunTwice(asked, s) : null;
      var playedT = twice ? App.core.sequenceSong(twice) : null;
      if (playedT && !playedT.loop.carried && playedT.loopFrame === playedS.loopFrame && playedT.loop.settles === playedS.loop.settles &&
        sameFrames(playedT, { frames: playedS.frames, loopFrame: playedT.loopFrame, loop: playedT.loop })) { asked = twice; playedAsked = playedT; }
      else return { refusal: refused(why('differs', {}, 'its tempo written ' + (o.tempoForm === 'items' ? 'as one speed pattern' : 'as plain speeds') + ' would not play the same')) };
    }
    return { s: asked, played: playedAsked };
  }

  // One build of the song's data, in steps. stages: where the song's first
  // stages are kept (by the machine, which song of the caller's it is, and
  // the tempo form), so the builds that follow start from them.
  function* buildSteps(song, options, stages, which) {
    var o = options || {};
    var machine = o.target || song.target.machine;
    var st = stages || {};
    var firstKey = machine + ' ' + which;
    var stage = st[firstKey];
    if (!stage) {
      stage = yield* firstStage(song, machine, o);
      st[firstKey] = stage;
      yield;
    }
    if (stage.refusal) return refusedAgain(stage.refusal);
    var tempoKey = firstKey + ' tempo ' + (o.tempoForm || '');
    var tempo = st[tempoKey];
    if (!tempo) {
      tempo = yield* tempoStage(stage, o);
      st[tempoKey] = tempo;
      yield;
    }
    if (tempo.refusal) return refusedAgain(tempo.refusal);
    var s = tempo.s;
    var played = tempo.played;
    var fitted = stage.fitted;
    var unfitted = stage.unfitted;
    // What the compact player cannot hold is refused with the reason
    // (core/frame.js); the song's own chip count is refused above.
    var held = holds(played);
    if (!held.ok) return refused(why(held.id, {}, held.error));
    // Sounds started at a line where asked (the .xay file): kept only
    // where the song then plays every frame the same.
    var lineStarts = 0;
    if (o.lineStarts) {
      var ls = lineStartsOf(s);
      if (ls && sameFrames(App.core.sequenceSong(ls.song), played)) { s = ls.song; lineStarts = ls.notes; }
      yield;
    }
    // Bar sharing where asked (EXP-008, D0k, 2 December 2026): the song
    // written as patterns cut at bar lines ('all', or 'repeats': only
    // beside bars played elsewhere), so a bar played again is stored once.
    // The bar lines are the song's own: for a song of cells fitted from a
    // song with parts, those of that song. bars.js gives a split only where
    // it plays every frame and event the same; otherwise the song is kept.
    var bars = null;
    if (o.bars && formats.splitBarsPlayed) {
      // The split is checked against the song as played here, and comes
      // back with its own frames: neither song is played again.
      var split = formats.splitBarsPlayed(s, o.bars, { barLines: barLinesOf(fitted ? unfitted : s, s), played: played });
      if (split) { s = split.song; bars = o.bars; played = split.played; }
      yield;
    }
    var positions = s.positions.slice();
    // A song set to play once ends: the header's loop position is #FF, which the player reads as the end (section 4).
    var loop = played.playsOnce ? 0xff : s.loopPosition;
    if (played.loop.carried) {
      // The loop played a second time sounds different from the first: the
      // loop's positions are written twice and the loop goes to the second
      // copy, as the sequencer plays it (section 11).
      positions = positions.concat(s.positions.slice(s.loopPosition));
      loop = s.positions.length;
      // Moves stop at the loop back (19.3 point 4), which the sequencer
      // does before its second time through the loop. Going into the copy
      // is not a loop back for the player, so the copy's first row stops
      // them, on a pattern of its own.
      if (App.core.usesMoves(s)) {
        s = JSON.parse(JSON.stringify(s));
        var first = JSON.parse(JSON.stringify(s.patterns[positions[loop]]));
        CHIP.forEach(function (a) {
          var list = App.core.songChips.cellsAt(first, a);
          var cell = list[0] || {};
          cell.effects = [{ type: 'move', frames: 1, move: 0 }, { type: 'buzzMove', frames: 1, move: 0 }].concat(cell.effects || []);
          list[0] = cell;
        });
        s.patterns.push(first);
        positions[loop] = s.patterns.length - 1;
      }
    }
    var reasons = reasonsItDoesNotFit(s, positions);
    if (reasons.length) return refused(reasons[0], reasons);
    // The song's noise order (section 20), written only where it changes a
    // frame; the player then sets the noise in that order.
    var noiseOrder = s.noiseOrder && App.core.noiseOrderMatters(s) ? NOISE_ORDERS.indexOf(s.noiseOrder) : 0;

    var use = usage(s, positions);
    // Version 1.5 holds up to 256 sounds and 255 ornaments (#E9, #EA).
    if (use.sounds.length > MOST_SOUNDS_N) return refused(why('sounds', {}, 'it uses more than 256 instruments'));
    if (use.ornaments.length > MOST_ORNAMENTS_N) return refused(why('ornaments', {}, 'it uses more than 255 ornaments'));
    if (use.volumes.length > MOST_VOLUMES) return refused(why('volumes', {}, 'it uses more than 16 channel volumes'));
    // The version 1.5 items asked for (section 15; each only where it pays,
    // which the caller decides): form { numbered, counts }, rule (volume
    // rows worked out), endings (#EB), shifted (#EC).
    var form = { numbered: !!(o.form && o.form.numbered), counts: !!(o.form && o.form.counts) };
    var ruleRow = function (v) { var r = []; for (var l = 0; l < 16; l++) r.push(Math.floor((v * l + 7) / 15)); return r; };
    var rule = !!o.rule && use.volumes.every(function (v) { return volumeRowOf(s, v).join(',') === ruleRow(v).join(','); });

    // Lane sounds stored smallest first (18.4). A table plays as its lanes
    // except where a sound is changed in the middle of a note (a table
    // goes on from its line, lanes from their steps): the tables are kept
    // only where the song then plays every frame the same.
    var tabled = laneForms(s, use.sounds);
    if (tabled !== s) {
      if (sameFrames(App.core.sequenceSong(tabled), played)) s = tabled;
      yield;
    }

    // Identical sounds and ornaments are stored once.
    var maps = { sound: {}, ornament: {}, volume: {}, speeds: function (bpm) { return App.core.tempoSpeeds(s, bpm); } };
    var soundList = [];
    use.sounds.forEach(function (n) {
      var b = soundBytes(s.samples[n]);
      var key = b.join(',');
      var at = soundList.findIndex(function (x) { return x.key === key; });
      if (at < 0) { at = soundList.length; soundList.push({ key: key, bytes: b }); }
      maps.sound[n] = at;
    });
    // Moves (19.1): after the song's sounds, each curve once; a move no
    // row uses is not stored; a vibrato is its curve.
    maps.move = {};
    use.moves.forEach(function (key) {
      var n = Number(key.slice(1));
      var b = moveBytes(key.charAt(0) === 'v' ? App.core.vibratoCurve(n) : s.moves[n - 1]);
      var k = b.join(',');
      var at = soundList.findIndex(function (x) { return x.key === k; });
      if (at < 0) { at = soundList.length; soundList.push({ key: k, bytes: b, move: true }); }
      maps.move[key] = at;
    });
    if (soundList.length > MOST_SOUNDS_N) return refused(why('sounds', {}, 'it uses more than 256 instruments'));
    var ornamentList = [];
    s.ornaments.forEach(function (orn, n) { if (isEmptyOrnament(orn)) maps.ornament[n] = -1; });
    use.ornaments.forEach(function (n) {
      var b = ornamentBytes(s.ornaments[n]);
      var key = b.join(',');
      var at = ornamentList.findIndex(function (x) { return x.key === key; });
      if (at < 0) { at = ornamentList.length; ornamentList.push({ key: key, bytes: b }); }
      maps.ornament[n] = at;
    });
    // Rows by rule: a channel volume item names the channel volume itself.
    use.volumes.forEach(function (v, i) { maps.volume[v] = rule ? v : i; });

    // Tracks and patterns, each stored once. `entries` gives, for a song
    // pattern and channel, what the channel is known to have when it starts.
    function encodeAll(entries) {
      var trackList = [];
      var trackIndex = {};
      var patternList = [];
      var patternIndex = {};
      var patternOf = {};
      var trackOfCell = {};
      positions.forEach(function (p) {
        if (patternOf[p] !== undefined) return;
        var pat = s.patterns[p];
        var triple = [];
        var marks = null;
        (pat.events || []).forEach(function (e) { (marks = marks || {})[e.row] = { value: e.value, frame: e.frame || 0 }; });
        for (var k = 0; k < 3; k++) {
          var t = encodeTrack(App.core.songChips.cellsAt(pat, CHIP[k]), pat.rows, k === 0, maps, entries && entries[p + ',' + k], o, k === 0 ? marks : null);
          var key = t.join(',');
          if (trackIndex[key] === undefined) { trackIndex[key] = trackList.length; trackList.push(t); }
          triple.push(trackIndex[key]);
          trackOfCell[p + ',' + k] = trackIndex[key];
        }
        var pk = triple.join(',');
        if (patternIndex[pk] === undefined) { patternIndex[pk] = patternList.length; patternList.push(triple); }
        patternOf[p] = patternIndex[pk];
      });
      var shared = shareTracks(trackList, { shifted: !!o.shifted, endings: !!o.endings });
      return { trackList: trackList, patternList: patternList, patternOf: patternOf, trackOfCell: trackOfCell, shared: shared };
    }

    var full = fullNoteTable(s);
    var volumes = use.volumes.map(function (v) { return volumeRowOf(s, v); });
    function partsOf(enc) {
      return {
        // The header's speed is the first row's (17.1, rule 4).
        speed: App.core.paceLength(App.core.songPace(s)),
        loop: loop,
        positions: positions.map(function (p) { return enc.patternOf[p]; }),
        patterns: enc.patternList,
        sounds: soundList.map(function (x) { return x.bytes; }),
        ornaments: ornamentList.map(function (x) { return x.bytes; }),
        volumes: volumes,
        tracks: enc.trackList,
        lowest: full.first - NOTE_BASE,
        notes: full.periods,
        form: form,
        rule: rule,
        effects: o.effects || null,
        noiseOrder: noiseOrder
      };
    }

    // The frames to match: the song once and its loop twice more (or, when
    // the loop does not settle, as far as the sequencer's frames go).
    var want = played.frames.slice();
    var loopFrame = played.loopFrame;
    if (played.loop.settles && !played.playsOnce) {
      var again = played.frames.slice(loopFrame);
      want = want.concat(again, again);
    }

    // First with every note of the song's table and nothing known of the
    // channels when each track starts. Playing that through finds which
    // notes are reached (section 8) and what each channel has whenever each
    // of its tracks starts; a setting that would change nothing there is
    // then left out (section 11, point 5).
    yield;
    var enc = encodeAll(null);
    // The layouts' own limits: a track number holds up to 256 tracks, a
    // count byte up to 255. Past them the layout is not used.
    if (form.numbered && enc.trackList.length > 256) form.numbered = false;
    if (form.counts && [enc.patternList.length, form.numbered ? enc.trackList.length : 0, soundList.length, ornamentList.length].some(function (n) { return n > 255; })) form.counts = false;
    var parts = partsOf(enc);
    var firstLayout = layout(parts);
    var lo = Infinity;
    var hi = -Infinity;
    var seen = {};
    yield;
    yield* playCompactSteps(firstLayout.data, want.length, function (name, v) {
      if (name === 'note') { if (v < lo) lo = v; if (v > hi) hi = v; return; }
      var key = v.track + ',' + v.channel;
      var known = { sound: v.sound, ornament: v.ornament, volume: v.volume, envelopeOn: v.envelopeOn };
      var had = seen[key];
      if (!had) { seen[key] = known; return; }
      Object.keys(known).forEach(function (f) { if (had[f] !== known[f]) had[f] = undefined; });
    });
    if (lo === Infinity) { lo = 0; hi = 0; }
    var entries = {};
    Object.keys(enc.trackOfCell).forEach(function (pk) {
      var k = Number(pk.split(',')[1]);
      var known = seen[firstLayout.trackAt[enc.trackOfCell[pk]] + ',' + k];
      // A track this channel never starts in play has nothing known.
      if (known) entries[pk] = known;
    });
    yield;
    enc = encodeAll(entries);
    parts = partsOf(enc);
    parts.notes = full.periods.slice(lo, hi + 1);
    parts.lowest = full.first - NOTE_BASE + lo;
    if (parts.lowest < -128 || parts.lowest > 127) return refused(why('note-range', {}, 'its notes reach outside the note table'));
    var built = layout(parts);
    var effects = {};
    var fired = [];
    yield;
    var frames = yield* playCompactSteps(built.data, want.length, function (name, v) {
      if (name === 'effect') effects[v] = true;
      if (name === 'event') fired.push(v);
    });
    yield;
    for (var i = 0; i < want.length; i++) {
      if (!sameFrame(frames[i], want[i])) {
        return Object.assign(refused(why('differs', {}, 'it needs something this form cannot hold (frame ' + i + ' would differ)')), { frame: i });
      }
    }
    // The events must fire as the sequencer gives them, over the same frames.
    var wantEvents = played.events.slice();
    if (played.loop.settles && !played.playsOnce) {
      var loopEvents = played.events.filter(function (e) { return e.frame >= loopFrame; });
      var loopLength = played.frames.length - loopFrame;
      [1, 2].forEach(function (k) {
        loopEvents.forEach(function (e) { wantEvents.push({ frame: e.frame + k * loopLength, value: e.value }); });
      });
    }
    wantEvents = wantEvents.filter(function (e) { return e.frame < want.length; });
    var sameEvents = fired.length === wantEvents.length && fired.every(function (e, j) {
      return e.frame === wantEvents[j].frame && e.value === wantEvents[j].value;
    });
    if (!sameEvents) return refused(why('differs', {}, 'its event markers would not fire on their frames'));
    return {
      ok: true,
      data: built.data,
      frames: frames,
      report: {
        bytes: built.data.length,
        parts: built.sizes,
        // A noise order written (version 1.10, section 20).
        noiseOrder: noiseOrder > 0,
        // Lane sounds stored as lanes (version 1.8, section 18).
        lanes: soundList.some(function (x) { return !x.move && (x.bytes[0] & LANE_SOUND) === LANE_SOUND; }),
        // Moves (section 19), and the frames where two channels have a
        // buzz move, the last winning (19.3 point 2: the exporter warns).
        moves: use.moves.length > 0 || App.core.usesMoves(s),
        buzzMovesShared: played.buzzMovesShared || 0,
        loopCarried: played.loop.carried,
        loopSettles: played.loop.settles,
        positions: parts.positions.length,
        patterns: enc.patternList.length,
        tracks: enc.trackList.length,
        sounds: soundList.length,
        ornaments: ornamentList.length,
        notes: parts.notes.length,
        volumeRows: parts.volumes.length,
        events: fired.length,
        // The effect items the song plays (#E0 to #E7), for choosing the
        // full or the lite player (10.4).
        effects: Object.keys(effects).map(Number).sort(function (a, b) { return a - b; }),
        target: machine,
        // Version 1.5 (section 15): the layout of the data (the .xay
        // file's layout byte, 15.1) and the items it holds.
        form: { numbered: form.numbered, counts: form.counts },
        layoutByte: (form.numbered ? 1 : 0) | (form.counts ? 2 : 0),
        rule: rule,
        shared: enc.shared,
        // Bar sharing used: 'all', 'repeats' or null.
        bars: bars,
        // Notes that start a longer sound at a line in place of their own.
        lineStarts: lineStarts,
        // For a song with parts: how the planner's frames were written as
        // cells (compact-fit.js); null for a song of cells.
        fitted: fitted
      }
    };
  }

  // Tracks stored as other tracks (version 1.5, section 15.2): a track that
  // is another with every note moved by the same number of semitones
  // becomes a shifted copy (#EC: shift, offset), when asked (shifted); a
  // track whose rows from some point on are another track's last rows, read
  // with the same spacing in force, keeps its first rows and continues into
  // the other (#EB: offset), when asked (endings). A shifted copy never
  // points at another, and a track continued into never continues itself,
  // so no reading goes round in a ring. Each change is made only where it
  // saves bytes. The track's offset bytes are written by layout (link).
  // -> { shifted: how many, continued: how many, saved: bytes }.
  function itemStarts(t) {
    var out = [];
    for (var p = 0; p < t.length;) {
      var b = t[p];
      var len = b === END || b < 0x80 ? 1 : (b > ENV_OFF && b <= 0xde) ? 3 : b >= SLIDE ? itemSize(t, p) : 1;
      out.push({ at: p, len: len, note: b < NOTE_OFF });
      if (b === END) break;
      p += len;
    }
    return out;
  }
  function shiftBetween(a, b) {
    if (a.length !== b.length) return null;
    var k = null;
    var items = itemStarts(a);
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.note) {
        if (b[it.at] >= NOTE_OFF) return null;
        var d = b[it.at] - a[it.at];
        if (k === null) k = d; else if (d !== k) return null;
        continue;
      }
      for (var j = 0; j < it.len; j++) if (a[it.at + j] !== b[it.at + j]) return null;
    }
    return k ? k : null;
  }
  function shareTracks(list, how) {
    var out = { shifted: 0, continued: 0, saved: 0 };
    var shifted = {};
    var base = {};
    if (how.shifted) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].length <= 4 || base[i]) continue;
        for (var j = 0; j < list.length; j++) {
          if (j === i || shifted[j]) continue;
          var k = shiftBetween(list[j], list[i]);
          if (k === null) continue;
          out.saved += list[i].length - 4;
          var t = [SHIFTED, k & 0xff, 0, 0];
          t.link = { pos: 2, track: j, at: 0 };
          list[i] = t;
          shifted[i] = true;
          base[j] = true;
          out.shifted++;
          break;
        }
      }
    }
    if (how.endings) {
      var cands = [];
      for (var x = 0; x < list.length; x++) {
        if (shifted[x]) continue;
        var X = list[x];
        for (var y = 0; y < list.length; y++) {
          if (y === x || shifted[y]) continue;
          var Y = list[y];
          var n = 0;
          while (n < X.length && n < Y.length && X[X.length - 1 - n] === Y[Y.length - 1 - n]) n++;
          // The earliest row start of X inside the common end, with a row
          // start of Y at the same distance from its end and the same spacing.
          var rows = X.rowStarts || [];
          for (var r = 0; r < rows.length; r++) {
            var from = rows[r].at;
            var len = X.length - from;
            if (len > n || len - 3 <= 0) continue;
            var at = Y.length - len;
            var yr = (Y.rowStarts || []).find(function (q) { return q.at === at; });
            if (!yr || yr.spacing !== rows[r].spacing) continue;
            cands.push({ x: x, y: y, from: from, at: at, save: len - 3 });
            break;
          }
        }
      }
      cands.sort(function (a, b) { return b.save - a.save || a.x - b.x || a.y - b.y; });
      var source = {};
      var target = {};
      cands.forEach(function (c) {
        if (source[c.x] || target[c.x] || source[c.y]) return;
        var t = list[c.x].slice(0, c.from).concat([CONTINUE, 0, 0]);
        t.link = { pos: c.from + 1, track: c.y, at: c.at };
        t.rowStarts = [];
        list[c.x] = t;
        source[c.x] = true;
        target[c.y] = true;
        out.continued++;
        out.saved += c.save;
      });
    }
    return out;
  }

  // What a song's data uses, read from the data itself, for the player
  // trimmed to the song (EXP-011, M5.9): -> { effects: the effect items
  // (#E0 to #E6) in its tracks, noiseItems (#E7), events (#E8), noise (#E7
  // or a sound line with noise), envelope (an envelope item, a line with
  // the envelope bit, or a line moving the envelope period), offsets (a
  // line moving the noise or envelope period), ornaments (#A1 to #AF),
  // line4, line2 (a sound stored with four-byte or two-byte lines),
  // volumeSlides, channelVolumes (#B0 to #BF), spacing (#C0 to #CF),
  // noteOff (#60), lateEvents (#F8, section 14.1) }.
  function compactUses(data) {
    var d = data;
    var u = { effects: [], noiseItems: false, events: false, noise: false, envelope: false, offsets: false, ornaments: false,
      line4: false, line2: false, volumeSlides: false, channelVolumes: false, spacing: false, noteOff: false,
      soundsN: false, ornamentsN: false, continues: false, shifted: false, rule: false, numbered: false, counts: false, speedPattern: false,
      lanes: false, moves: false, noiseOrder: false, lateEvents: false };
    // Sound table entries a move item names, and those a sound item names
    // (sound 0 is every channel's at Start): an entry only moves use needs
    // no lane code (section 19.1).
    var moveEntries = {};
    var soundRefs = { 0: true };
    // The layout is read from the data itself (15.11 point 3); a second
    // argument, given by older callers, is not needed.
    var T = tablesOf(d);
    u.numbered = T.numbered;
    u.counts = T.counts;
    u.effectData = T.effects;
    u.rule = !T.volumeRows;
    u.noiseOrder = T.marked && (d[5] & NOISE_ORDER) !== 0;
    var positions = d[1];
    var soundTable = T.soundTable;
    var ornamentTable = T.ornamentTable;
    var seen = {};
    for (var i = 0; i < positions; i++) {
      var pat = d[T.header + i];
      for (var k = 0; k < 3; k++) {
        var at = T.track(pat, k);
        if (seen[at]) continue;
        seen[at] = true;
        for (var guard = 0; guard < d.length; guard++) {
          var b = d[at];
          if (b === END) break;
          // A continue or a shifted copy ends what this track holds itself.
          if (b === CONTINUE) { u.continues = true; break; }
          if (b === SHIFTED) { u.shifted = true; break; }
          if (b === MOVE) { u.moves = true; moveEntries[d[at + 2]] = true; if (d[at + 1] & 0x10) u.envelope = true; }
          if (b === MOVE_STOP) u.moves = true;
          if (b >= SOUND && b < NO_ORNAMENT) soundRefs[b - SOUND] = true;
          if (b === SOUND_N) soundRefs[d[at + 1]] = true;
          if (b === SOUND_N) u.soundsN = true;
          else if (b === ORNAMENT_N) { u.ornamentsN = true; u.ornaments = true; }
          else if (b === NOTE_OFF) u.noteOff = true;
          else if (b >= 0xa1 && b < VOLUME) u.ornaments = true;
          else if (b >= VOLUME && b < SPACING) u.channelVolumes = true;
          else if (b >= SPACING && b < ENV_OFF) u.spacing = true;
          else if (b >= ENV_OFF && b <= 0xde) u.envelope = true;
          else if (b === NOISE) { u.noiseItems = true; u.noise = true; }
          else if (b === EVENT) u.events = true;
          else if (b === LATE_EVENT) u.lateEvents = true;
          else if (b >= SLIDE && b <= SPEED && u.effects.indexOf(b) === -1) u.effects.push(b);
          else if (b === SPEED_PATTERN) u.speedPattern = true;
          if (b > ENV_OFF && b <= 0xde) at += 3;
          else if (b >= SLIDE && (EXTRA[b] !== undefined || b === SPEED_PATTERN)) at += itemSize(d, at);
          else at += 1;
        }
      }
    }
    for (var s = soundTable; s < ornamentTable; s += 2) {
      var sa = word(d, s);
      var entry = (s - soundTable) / 2;
      if ((d[sa] & LANE_SOUND) === LANE_SOUND) { if (!moveEntries[entry] || soundRefs[entry]) laneUses(d, sa, u); continue; }
      var lines = (d[sa] & 0x3f) + 1;
      var size = [1, 2, 4, 0][d[sa] >> 6];
      if (size === 2) u.line2 = true;
      if (size === 4) u.line4 = true;
      for (var l = 0; l < lines; l++) {
        var b0 = d[sa + 2 + l * size];
        var b1 = size > 1 ? d[sa + 3 + l * size] : 0;
        if (b0 & 0x20) u.noise = true;
        if (b0 & 0x40) u.envelope = true;
        if (b1 & 0x1f) { u.offsets = true; if (!(b0 & 0x20)) u.envelope = true; }
        if (b1 & 0xc0) u.volumeSlides = true;
      }
    }
    u.effects.sort(function (a, c) { return a - c; });
    return u;
  }

  // What a lane sound at `sa` needs of the player (section 18): the lane
  // code, and the parts of the line code its steps use.
  function laneUses(d, sa, u) {
    u.lanes = true;
    var mask = d[sa] & 0x3f;
    var at = sa + 1;
    for (var i = 0; i < 6; i++) {
      if (!(mask & (1 << i))) continue;
      var h = d[at++];
      var n = (h & 0x3f) + 1;
      if (!(h & 0x80)) at++;
      var size = i === 1 ? (n + 1) >> 1 : i === 2 ? 2 * n : n;
      for (var k = 0; k < n; k++) {
        if (i === 0 && (d[at + k] & 0x30)) u.volumeSlides = true;
        if (i === 1) {
          var nib = k & 1 ? d[at + (k >> 1)] >> 4 : d[at + (k >> 1)] & 0x0f;
          if (nib & 2) u.noise = true;
          if (nib & 12) u.envelope = true;
        }
      }
      if (i === 2) u.line4 = true;
      if (i === 3) u.offsets = true;
      if (i === 4) { u.offsets = true; u.envelope = true; }
      if (i === 5) u.envelope = true;
      at += size;
    }
  }

  // A song set's data (compact-player-spec.md 15.9.3) with what its songs
  // have in common stored once: tracks, sounds and ornaments with the same
  // bytes, and volume rows that are the same, are kept once and every
  // song's tables point at them. Each song keeps its header, positions,
  // pattern table and its sound, ornament and note tables (the player finds
  // the end of the sound and ornament tables at the start of the next, so
  // each song's three stay together). Every offset counts from the set's
  // first byte. datas: each song's data in the plain layout (no layout
  // item, no continue or shifted copy, whose offsets point inside it).
  // -> { ok, set, offsets: [each song's header], sizes: { apart (each song
  // whole, as before), shared } } or { ok: false } where a song cannot be
  // taken apart this way.
  function trackEnd(d, at) {
    for (var guard = 0; at < d.length && guard < d.length; guard++) {
      var b = d[at];
      if (b === END) return at + 1;
      if (b === CONTINUE || b === SHIFTED) return -1;
      if (b > ENV_OFF && b <= 0xde) at += 3;
      else if (b >= SLIDE && (EXTRA[b] !== undefined || b === SPEED_PATTERN)) at += itemSize(d, at);
      else at += 1;
    }
    return -1;
  }
  function shareSet(datas) {
    var parsed = [];
    for (var i = 0; i < datas.length; i++) {
      var d = datas[i];
      // The plain layout, marked only for sound effects (section 16): the
      // effect bank is the set's, laid out by the caller; the channel
      // lists are the song's own, kept as a piece.
      if ((d[4] & LAYOUT_MARK) && (d[5] & 3)) return { ok: false };
      var T = tablesOf(d);
      if (!T.volumeRows) return { ok: false };
      var patterns = (T.soundTable - T.patternTable) / 6;
      var p = { d: d, T: T, positions: d.subarray(T.header, T.header + d[1]), patterns: [], sounds: [], ornaments: [], rows: null, lists: null };
      var starts = [];
      if (T.effects && T.effects.lists) {
        p.lists = d.subarray(T.effects.listsAt, Math.max(T.effects.listsAt, Math.min(T.effects.bankAt, d.length)));
        starts.push(T.effects.listsAt);
      }
      if (T.effects) starts.push(T.effects.bankAt);
      for (var k = 0; k < patterns * 3; k++) {
        var at = word(d, T.patternTable + 2 * k);
        var end = trackEnd(d, at);
        if (end < 0) return { ok: false };
        p.patterns.push(d.subarray(at, end));
        starts.push(at);
      }
      for (var s = 0; s < T.sounds; s++) {
        var sa = word(d, T.soundTable + 2 * s);
        var kind = d[sa] >> 6;
        if (kind === 3) return { ok: false };
        p.sounds.push(d.subarray(sa, sa + 2 + ((d[sa] & 0x3f) + 1) * [1, 2, 4][kind]));
        starts.push(sa);
      }
      for (var o = 0; o < T.ornaments; o++) {
        var oa = word(d, T.ornamentTable + 2 * o);
        p.ornaments.push(d.subarray(oa, oa + 2 + d[oa]));
        starts.push(oa);
      }
      var rowsEnd = Math.min.apply(null, starts.concat([d.length]));
      p.rows = d.subarray(T.volumeRows, rowsEnd);
      parsed.push(p);
    }
    // The pool: each distinct piece once, in the order first met.
    var pool = [];
    var keyOf = function (bytes) { return Array.prototype.join.call(bytes, ','); };
    var index = {};
    var put = function (bytes) {
      var key = keyOf(bytes);
      if (index[key] === undefined) { index[key] = pool.length; pool.push(bytes); }
      return index[key];
    };
    parsed.forEach(function (p) {
      p.trackIds = p.patterns.map(put);
      p.soundIds = p.sounds.map(put);
      p.ornamentIds = p.ornaments.map(put);
      p.rowsId = put(p.rows);
      if (p.lists) p.listsId = put(p.lists);
    });
    var head = 1 + 2 * datas.length;
    var at2 = head;
    parsed.forEach(function (p) {
      p.at = at2;
      // Header, positions, pattern table, then the three tables.
      at2 += p.T.header + p.positions.length + 6 * (p.patterns.length / 3) + 2 * (p.sounds.length + p.ornaments.length + p.T.noteCount);
    });
    var poolAt = [];
    pool.forEach(function (bytes) { poolAt.push(at2); at2 += bytes.length; });
    var out = new Uint8Array(at2);
    var put16 = function (o2, v) { out[o2] = v & 0xff; out[o2 + 1] = (v >> 8) & 0xff; };
    out[0] = datas.length;
    parsed.forEach(function (p, n) {
      put16(1 + 2 * n, p.at);
      var x = p.at;
      var mk = p.T.marked ? 1 : 0;
      out.set(p.d.subarray(0, 5 + mk), x);
      var pos = x + p.T.header;
      out.set(p.positions, pos);
      var pat = pos + p.positions.length;
      var snd = pat + 2 * p.patterns.length;
      var orn = snd + 2 * p.sounds.length;
      var notes = orn + 2 * p.ornaments.length;
      put16(x + 5 + mk, pat); put16(x + 7 + mk, snd); put16(x + 9 + mk, orn); put16(x + 11 + mk, notes); put16(x + 13 + mk, poolAt[p.rowsId]);
      // The noise order's byte, last in the header (section 20).
      if (p.T.marked && (p.d[5] & NOISE_ORDER)) out[x + p.T.header - 1] = p.d[p.T.header - 1];
      if (p.T.effects) {
        var e = p.T.effectsAt;
        if (p.lists) { put16(x + e + 2, poolAt[p.listsId]); out.set(p.d.subarray(e + 4, e + 8), x + e + 4); }
      }
      p.trackIds.forEach(function (id, k) { put16(pat + 2 * k, poolAt[id]); });
      p.soundIds.forEach(function (id, k) { put16(snd + 2 * k, poolAt[id]); });
      p.ornamentIds.forEach(function (id, k) { put16(orn + 2 * k, poolAt[id]); });
      out.set(p.d.subarray(p.T.noteTable, p.T.noteTable + 2 * p.T.noteCount), notes);
    });
    pool.forEach(function (bytes, k) { out.set(bytes, poolAt[k]); });
    var apart = head + datas.reduce(function (n, d) { return n + d.length; }, 0);
    return { ok: true, set: out, offsets: parsed.map(function (p) { return p.at; }), sizes: { apart: apart, shared: out.length } };
  }

  // The item bytes, the extra bytes after each and where each table of a
  // song's data starts, and the six noise orders by their stored index
  // (section 20): the one description of the form, which the player
  // above, the writer and the .xay reader (xay-read.js) all read.
  var ITEMS = Object.freeze({
    SOUND: SOUND, NO_ORNAMENT: NO_ORNAMENT, VOLUME: VOLUME, SPACING: SPACING, ENV_OFF: ENV_OFF,
    SLIDE: SLIDE, GLIDE: GLIDE, SOUND_LINE: SOUND_LINE, ORNAMENT_STEP: ORNAMENT_STEP, ON_OFF: ON_OFF,
    ENV_SLIDE: ENV_SLIDE, SPEED: SPEED, NOISE: NOISE, EVENT: EVENT, LATE_EVENT: LATE_EVENT,
    SOUND_N: SOUND_N, ORNAMENT_N: ORNAMENT_N, CONTINUE: CONTINUE, SHIFTED: SHIFTED, SPEED_PATTERN: SPEED_PATTERN,
    MOVE: MOVE, MOVE_STOP: MOVE_STOP, LANE_SOUND: LANE_SOUND, NOTE_OFF: NOTE_OFF, EMPTY: EMPTY, END: END,
    RELEASE: RELEASE, RELEASE_STEP: RELEASE_STEP, RELEASE_FADE: RELEASE_FADE, RELEASE_LONG: RELEASE_LONG,
    NOISE_ORDER: NOISE_ORDER, LAYOUT_MARK: LAYOUT_MARK, SECOND_LAYOUT: SECOND_LAYOUT, RELEASE_TABLE: RELEASE_TABLE
  });
  formats.COMPACT = Object.freeze({
    NOTE_BASE: NOTE_BASE, START_NOTE: START_NOTE, HEADER: HEADER, STRETCH: STRETCH,
    ITEMS: ITEMS, EXTRA: Object.freeze(Object.assign({}, EXTRA)), tablesOf: tablesOf, itemSize: itemSize,
    NOISE_ORDERS: Object.freeze(NOISE_ORDERS.slice())
  });
  formats.compactUses = compactUses;
  // The song's own note table, every note the engine plays (the mixed form takes it too, mixed-player-spec.md 5.1 point 4).
  formats.fullNoteTable = fullNoteTable;
  formats.shareCompactSet = shareSet;
  formats.holds = formats.holds || {};
  formats.holds.compact = holds;
  formats.buildCompact = buildCompact;
  formats.buildCompactSteps = buildCompactSteps;
  formats.compactLineStarts = lineStartsOf;
  formats.playCompact = playCompact;
  formats.playCompactSteps = playCompactSteps;
  formats.compactInternals = { LANES_CODE: LANES_CODE, encodeTrack: encodeTrack, soundBytes: soundBytes, usage: usage, cellParts: cellParts, isEmptyCell: isEmptyCell };
})();
