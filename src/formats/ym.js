// SPDX-License-Identifier: GPL-3.0-or-later
// YM register files (.ym): reading and writing (FMT-002, FMT-008). A YM file
// holds the chip's registers for every player frame, and usually comes
// wrapped in an LHA archive. Layout from docs/04-file-formats.md.
//
// Written: YM5! and YM6!, which carry the chip clock, the player rate, a
// loop frame and three texts:
//
//   0   "YM5!" or "YM6!"        4   "LeOnArD!"
//   12  frames (4)              16  attributes (4; bit 0 = stored register by register)
//   20  digidrums (2)           22  chip clock in Hz (4)
//   26  player rate in Hz (2)   28  loop frame (4)
//   32  size of additional data (2), then that data
//   then the digidrum samples (a 4-byte size and the data, each)
//   then title, author and comment, each ending in a zero byte
//   then 16 bytes a frame: registers 0 to 13 and two for Atari effects
//   then "End!"
//   All numbers are high byte first.
//
// Read as well: YM2!, YM3! and YM3b (a 4-byte mark, then 14 registers a
// frame stored register by register; YM3b ends with a 4-byte loop frame) and
// YM4! (as YM5 without the clock, rate and additional-data fields).
//
// In the app a frame is 14 values, R0 to R13, where R13 = 0xFF means "the
// envelope shape was not written on this frame". A YM file uses the same
// value for the same thing, so frames pass through unchanged.
//
// The effects some YM files carry (sampled drums and tricks done with the
// Atari ST's timers) are not chip registers and cannot be played by a
// Spectrum's chip. They are left out on reading, and the result says so.
//
//   importYM(bytes)            -> { ok: true, version, frames, clock, rate, loopFrame, title, author, comment,
//                                   interleaved, clockAssumed, wrapped, effects, warnings } or { ok: false, error }
//   exportYM(frames, options)  -> { ok: true, bytes, warnings } or { ok: false, error }
//   isYM(bytes)                -> true or false
//   readYM: the same as importYM. writeYM: gives the bytes, or throws.
//   options: { version, clock, rate, loopFrame, title, author, comment, interleaved, lha, filename }
//
// Pure: no page, no sound output. Loaded on first use, after lha.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var REGISTERS = App.core.frame.REGISTERS;
  var STORED = 16;                     // registers a frame in YM4 to YM6: 14 and two for effects
  var NO_WRITE = App.core.frame.NO_WRITE;   // "do not write the shape" (core/frame.js)
  var CHECK = 'LeOnArD!';
  var END = 'End!';
  var DEFAULT_RATE = 50;
  var DEFAULT_NAME = 'song.ym';
  // The bits of each register the chip has. Anything above them in a YM5 or
  // YM6 file is effect data.
  var MASK = [0xff, 0x0f, 0xff, 0x0f, 0xff, 0x0f, 0x1f, 0xff, 0x1f, 0x1f, 0x1f, 0xff, 0xff, 0x0f];

  var toBytes = App.core.small.toBytes;

  function textAt(b, at, length) {
    var s = '';
    for (var i = 0; i < length && at + i < b.length; i++) s += String.fromCharCode(b[at + i]);
    return s;
  }

  function be32(b, at) { return ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0; }
  function be16(b, at) { return (b[at] << 8) | b[at + 1]; }

  function versionOf(b) {
    if (!b || b.length < 4) return null;
    var id = textAt(b, 0, 4);
    return /^YM[2-6]!$/.test(id) || id === 'YM3b' ? id : null;
  }

  function isYM(input) {
    var b = toBytes(input);
    if (!b) return false;
    if (versionOf(b)) return true;
    if (!formats.isLha(b)) return false;
    var inner = formats.unwrapLha(b);
    return inner.ok && versionOf(inner.data) !== null;
  }

  // ------------------------------------------------------------------ read

  function importYM(input) {
    var b = toBytes(input);
    if (!b) return { ok: false, error: 'The file is not a YM register file.' };

    var wrapped = null;
    var warnings = [];
    if (!versionOf(b) && formats.isLha(b)) {
      var inner = formats.unwrapLha(b);
      if (!inner.ok) return { ok: false, error: inner.error };
      wrapped = { method: inner.method, filename: inner.filename };
      for (var w = 0; w < inner.warnings.length; w++) warnings.push(inner.warnings[w]);
      b = inner.data;
      if (!versionOf(b)) return { ok: false, error: 'The archive holds a file that is not a YM register file.' };
    }
    var version = versionOf(b);
    if (!version) return { ok: false, error: 'The file is not a YM register file.' };

    // A file that holds no clock was made on the Atari ST, where the
    // format comes from: its chip clock, from the machine table.
    var result = {
      ok: true, version: version, frames: [], clock: App.core.machines.chipClock('ATARI_ST'), rate: DEFAULT_RATE, loopFrame: 0,
      title: '', author: '', comment: '', interleaved: true, clockAssumed: true, wrapped: wrapped,
      effects: { digidrums: 0, frames: 0 }, warnings: warnings
    };
    var failed = version === 'YM2!' || version === 'YM3!' || version === 'YM3b' ? readOld(b, version, result) : readNew(b, version, result);
    if (failed) return { ok: false, error: failed };

    if (result.loopFrame >= Math.max(1, result.frames.length)) {
      warnings.push('The loop frame (' + result.loopFrame + ') is past the end of the music; it loops to its start.');
      result.loopFrame = 0;
    }
    if (result.effects.digidrums) {
      // ym.import.digidrums
      warnings.push(result.effects.digidrums === 1
        ? 'The file holds 1 sampled drum sound, which the chip cannot play by itself. It is left out.'
        : 'The file holds ' + result.effects.digidrums + ' sampled drum sounds, which the chip cannot play by itself. They are left out.');
    }
    if (result.effects.frames) {
      // ym.import.timer-effects
      warnings.push((result.effects.frames === 1 ? '1 frame carries' : result.effects.frames + ' frames carry') +
        ' effects made with the Atari ST\'s timers, which are not chip registers. They are left out.');
    }
    if (result.clockAssumed) {
      // ym.import.clock-assumed
      warnings.push('The file does not say which chip clock or player rate it was made for. The Atari ST\'s 2,000,000 Hz and 50 frames a second are assumed.');
    }
    return result;
  }

  // One frame from stored register values: the chip's own bits are kept, and
  // anything else counts as an effect.
  function frameFrom(get, width, result) {
    var f = new Uint8Array(REGISTERS);
    var effect = false;
    for (var r = 0; r < REGISTERS; r++) {
      var v = get(r);
      if (r === 13 && v === NO_WRITE) { f[r] = NO_WRITE; continue; }
      if (v & ~MASK[r] & 0xff) effect = true;
      f[r] = v & MASK[r];
    }
    for (r = REGISTERS; r < width; r++) if (get(r)) effect = true;
    if (effect) result.effects.frames += 1;
    return f;
  }

  // YM2!, YM3!, YM3b. Returns an error text, or nothing.
  function readOld(b, version, result) {
    var end = b.length;
    if (version === 'YM3b') {
      if (b.length < 8) return 'The YM file is cut short.';
      end = b.length - 4;
      result.loopFrame = be32(b, end);
    }
    var size = end - 4;
    var count = Math.floor(size / REGISTERS);
    var over = size - count * REGISTERS;
    if (over) result.warnings.push('The file ends with ' + over + ' byte(s) that do not make a whole frame; they are left out.');
    var add = function (i) {
      result.frames.push(frameFrom(function (r) { return b[4 + r * count + i]; }, REGISTERS, result));
    };
    for (var i = 0; i < count; i++) add(i);
    // These versions have no effect data: spare bits there are just noise.
    result.effects.frames = 0;
    return '';
  }

  // YM4!, YM5!, YM6!. Returns an error text, or nothing.
  function readNew(b, version, result) {
    var header = version === 'YM4!' ? 26 : 34;
    if (b.length < header) return 'The YM file is cut short.';
    if (textAt(b, 4, 8) !== CHECK) return 'The YM file is damaged: the text LeOnArD! is missing from its header.';
    var count = be32(b, 12);
    var attributes = be32(b, 16);
    var drums = be16(b, 20);
    var pos;
    if (version === 'YM4!') {
      result.loopFrame = be32(b, 22);
      pos = 26;
    } else {
      var clock = be32(b, 22);
      var rate = be16(b, 26);
      result.loopFrame = be32(b, 28);
      if (clock > 0 && rate > 0) {
        result.clock = clock;
        result.rate = rate;
        result.clockAssumed = false;
      }
      pos = 34 + be16(b, 32);
    }
    result.interleaved = (attributes & 1) === 1;

    for (var d = 0; d < drums; d++) {
      if (pos + 4 > b.length) return 'The YM file is cut short.';
      pos += 4 + be32(b, pos);
    }
    result.effects.digidrums = drums;

    var texts = [];
    for (var t = 0; t < 3; t++) {
      var s = '';
      while (pos < b.length && b[pos] !== 0) s += String.fromCharCode(b[pos++]);
      if (pos >= b.length) return 'The YM file is cut short.';
      pos += 1;
      texts.push(s);
    }
    result.title = texts[0];
    result.author = texts[1];
    result.comment = texts[2];

    var need = count * STORED;
    if (pos > b.length || need > b.length - pos) return 'The YM file is cut short: it says it holds ' + count + ' frames and does not.';
    var after = b.length - pos - need;
    var ended = after >= 4 && textAt(b, pos + need, 4) === END;
    if (version === 'YM4!' && !(ended && after === 4)) {
      // The YM4 layout is taken from the published description alone, so it
      // is trusted only when the file adds up exactly.
      return 'This YM4 file is not laid out as expected, so it cannot be read safely.';
    }
    if (!ended) result.warnings.push('The file does not end with End! where it should; the music is read all the same.');

    var interleaved = result.interleaved;
    var add = function (i) {
      result.frames.push(frameFrom(function (r) {
        return interleaved ? b[pos + r * count + i] : b[pos + i * STORED + r];
      }, STORED, result));
    };
    for (var i = 0; i < count; i++) add(i);
    return '';
  }

  // ------------------------------------------------------------------ write

  function whole(v, low, high) { return typeof v === 'number' && v === Math.floor(v) && v >= low && v <= high; }

  // frames: a list of register frames (14 values each).
  // Can a YM file hold this? (core/frame.js) It writes one chip and no
  // writes inside a frame.
  var HOLDS = Object.freeze({ chips: 1, extras: false });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  function exportYM(frames, options) {
    // The producer's whole result (core.sequenceSong): what this file
    // cannot hold is refused with the reason, then its first chip's frames.
    if (frames && !Array.isArray(frames) && Array.isArray(frames.chips)) {
      var held = holds(frames);
      if (!held.ok) return held;
      frames = frames.frames;
    }
    var o = options || {};
    if (!Array.isArray(frames)) return { ok: false, error: 'There are no register frames to write.' };
    for (var k = 0; k < frames.length; k++) {
      if (!frames[k] || frames[k].length !== REGISTERS) {
        return { ok: false, error: 'Frame ' + k + ' does not hold 14 register values.' };
      }
    }
    var version = o.version === undefined ? 'YM5!' : o.version;
    var clock = o.clock === undefined ? App.core.machines.clockOf() : o.clock;
    var rate = o.rate === undefined ? DEFAULT_RATE : o.rate;
    var loopFrame = o.loopFrame === undefined ? 0 : o.loopFrame;
    var interleaved = o.interleaved === undefined ? true : !!o.interleaved;
    if (version !== 'YM5!' && version !== 'YM6!') return { ok: false, error: 'A YM file is written as YM5! or YM6!.' };
    if (!whole(clock, 1, 0xffffffff)) return { ok: false, error: 'The chip clock must be a whole number of Hz, 1 to 4,294,967,295.' };
    if (!whole(rate, 1, 0xffff)) return { ok: false, error: 'The player rate must be a whole number of frames a second, 1 to 65,535.' };
    if (!whole(loopFrame, 0, Math.max(0, frames.length - 1))) return { ok: false, error: 'The loop frame must be one of the frames of the music.' };

    var warnings = [];
    var out = [];
    var put = function (v) { out.push(v & 0xff); };
    var put16 = function (v) { put(v >> 8); put(v); };
    var put32 = function (v) { put(v >>> 24); put(v >>> 16); put(v >>> 8); put(v); };
    var changed = false;
    var putText = function (text) {
      var s = text === undefined || text === null ? '' : String(text);
      for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        if (c >= 32 && c < 127) put(c);
        else { put(0x3f); changed = true; }
      }
      put(0);
    };

    for (var i = 0; i < 4; i++) put(version.charCodeAt(i));
    for (i = 0; i < CHECK.length; i++) put(CHECK.charCodeAt(i));
    put32(frames.length);
    put32(interleaved ? 1 : 0);
    put16(0);                           // no digidrums
    put32(clock);
    put16(rate);
    put32(loopFrame);
    put16(0);                           // no additional data
    putText(o.title);
    putText(o.author);
    putText(o.comment);
    if (changed) warnings.push('A YM file holds plain English letters only; other characters in the title, author or comment are written as "?".');
    // The same, as an id for the interface's own wording.
    var notes = changed ? [{ id: 'plain-letters', values: {} }] : [];

    var f;
    var r;
    if (interleaved) {
      for (r = 0; r < STORED; r++) for (f = 0; f < frames.length; f++) put(r < REGISTERS ? frames[f][r] : 0);
    } else {
      for (f = 0; f < frames.length; f++) for (r = 0; r < STORED; r++) put(r < REGISTERS ? frames[f][r] : 0);
    }
    for (i = 0; i < END.length; i++) put(END.charCodeAt(i));

    var bytes = Uint8Array.from(out);
    // A .ym file is normally a compressed archive, and that is what the
    // reference player was seen to open. (It refuses a stored archive, so
    // that form is not offered.)
    if (o.lha === undefined || o.lha) bytes = formats.wrapLh5(o.filename === undefined ? DEFAULT_NAME : o.filename, bytes);
    return { ok: true, bytes: bytes, warnings: warnings, notes: notes };
  }

  function writeYM(frames, options) {
    var r = exportYM(frames, options);
    if (!r.ok) throw new Error(r.error);
    return r.bytes;
  }

  formats.isYM = isYM;
  formats.importYM = importYM;
  formats.holds = formats.holds || {};
  formats.holds.ym = holds;
  formats.exportYM = exportYM;
  formats.readYM = importYM;
  formats.writeYM = writeYM;
})();
