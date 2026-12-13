// SPDX-License-Identifier: GPL-3.0-or-later
// PSG register streams (.psg): reading and writing (FMT-002). A PSG file is
// the plainest record of a tune there is: for each player frame, the chip
// registers that changed. Layout from docs/04-file-formats.md:
//
//   header  "PSG", 0x1A, then zeros to 16 bytes
//   body    register, value   a register write (register 0 to 13)
//           0xFF              end of this frame
//           0xFE n            n x 4 further frames with nothing changed
//           0xFD              end of the music
//
// Some programs put the frame mark at the START of each frame instead. Such
// a file begins with 0xFF, which a file marked the other way has no reason
// to do, so that is how it is told apart: then every mark (and each of the
// n x 4 of a 0xFE) starts a frame, and the writes after it belong to that
// frame. Either way the reader gives the same frames, with no empty frame in
// front and none lost at the end.
//
// In the app a frame is 14 values, R0 to R13, where R13 = 0xFF means "the
// envelope shape was not written on this frame" (so the envelope is not
// restarted). A PSG file holds that naturally: register 13 is simply
// written or not.
//
//   importPSG(bytes)   -> { ok: true, frames, frameMarks: 'end' or 'start', warnings } or { ok: false, error }
//   exportPSG(frames)  -> { ok: true, bytes, warnings } or { ok: false, error }
//   isPSG(bytes)       -> true or false
//   readPSG / writePSG: the same, giving the frames or the bytes directly and
//   throwing if it cannot be done.
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var HEADER_BYTES = 16;
  var END_OF_FRAME = 0xff;
  var SKIP = 0xfe;
  var END_OF_MUSIC = 0xfd;
  var NO_WRITE = App.core.frame.NO_WRITE;   // "do not write the shape" (core/frame.js)
  var REGISTERS = App.core.frame.REGISTERS;
  // The most frames a file may come to: 64 MB of register data, the same
  // flat limit the VGM and LHA readers use. A "skip" mark makes up to
  // 1,020 frames from two bytes, so without a limit a small damaged file
  // could ask for more than the page can hold.
  var MOST_FRAMES = Math.floor(64 * 1024 * 1024 / REGISTERS);
  var TOO_LONG = 'The PSG file is longer than the app can hold (more than ' + MOST_FRAMES + ' frames).';

  function isPSG(bytes) {
    return !!bytes && typeof bytes.length === 'number' && bytes.length >= HEADER_BYTES &&
      bytes[0] === 0x50 && bytes[1] === 0x53 && bytes[2] === 0x47 && bytes[3] === 0x1a;
  }

  // ------------------------------------------------------------------ read

  function importPSG(input) {
    var b = input instanceof Uint8Array ? input : (input && typeof input.length === 'number' && typeof input !== 'string' ? new Uint8Array(input) : null);
    if (!b || !isPSG(b)) return { ok: false, error: 'The file is not a PSG register stream.' };

    var warnings = [];
    var frames = [];
    var state = new Uint8Array(13);      // registers 0 to 12 keep their values from frame to frame
    var shape = NO_WRITE;                // register 13, if written on the frame being read
    var pending = false;                 // writes read since the last end of frame
    var ignored = 0;
    var ended = false;
    var tooLong = false;
    // Marks at the start of frames: the file begins with one.
    var marksStart = b.length > HEADER_BYTES && b[HEADER_BYTES] === END_OF_FRAME;
    var open = false;                    // marks at the start: a frame has been started and not yet stored

    var endFrame = function () {
      if (frames.length >= MOST_FRAMES) { tooLong = true; return; }
      var f = new Uint8Array(REGISTERS);
      f.set(state);
      f[13] = shape;
      frames.push(f);
      shape = NO_WRITE;
      pending = false;
    };

    var i = HEADER_BYTES;
    while (i < b.length && !tooLong) {
      var v = b[i++];
      if (v === END_OF_FRAME) {
        if (!marksStart) endFrame();
        else { if (open) endFrame(); open = true; }
      } else if (v === END_OF_MUSIC) {
        ended = true;
        break;
      } else if (v === SKIP) {
        if (i >= b.length) { warnings.push('The file ends in the middle of a "skip frames" mark; it is left out.'); break; }
        var count = b[i++] * 4;
        // Writes read since the last end of frame take effect on the first
        // of the skipped frames.
        // (Marks at the start: each of them starts a frame, so what follows
        // the skip lands on the last one.)
        for (var n = 0; n < count && !tooLong; n++) {
          if (!marksStart) endFrame();
          else { if (open) endFrame(); open = true; }
        }
      } else {
        if (i >= b.length) { warnings.push('The file ends in the middle of a register write; it is left out.'); break; }
        var value = b[i++];
        if (v < 13) { state[v] = value; pending = true; }
        else if (v === 13) { shape = value; pending = true; }
        else ignored += 1;               // registers 14 and up are the chip's ports, not sound
      }
    }
    // Writes after the last end-of-frame mark make one more frame. With
    // marks at the start, the last frame started is still to be stored.
    if (marksStart ? open : pending) endFrame();
    if (tooLong) return { ok: false, error: TOO_LONG };

    if (ignored) warnings.push(ignored + ' write(s) to registers above 13 (the chip\'s ports, not sound) were left out.');
    if (!ended && frames.length === 0) warnings.push('The file holds no frames.');
    return { ok: true, frames: frames, frameMarks: marksStart ? 'start' : 'end', warnings: warnings };
  }

  function readPSG(bytes) {
    var r = importPSG(bytes);
    if (!r.ok) throw new Error(r.error);
    return r.frames;
  }

  // ------------------------------------------------------------------ write

  // frames: a list of register frames (14 values each).
  // Can a PSG file hold this? (core/frame.js) It writes one chip and no
  // writes inside a frame.
  var HOLDS = Object.freeze({ chips: 1, extras: false });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  function exportPSG(frames) {
    // The producer's whole result (core.sequenceSong): what this file
    // cannot hold is refused with the reason, then its first chip's frames.
    if (frames && !Array.isArray(frames) && Array.isArray(frames.chips)) {
      var held = holds(frames);
      if (!held.ok) return held;
      frames = frames.frames;
    }
    if (!Array.isArray(frames)) return { ok: false, error: 'There are no register frames to write.' };
    if (frames.length > MOST_FRAMES) return { ok: false, error: 'The music is too long for the app to write (more than ' + MOST_FRAMES + ' frames).' };
    for (var k = 0; k < frames.length; k++) {
      if (!frames[k] || frames[k].length !== REGISTERS) {
        return { ok: false, error: 'Frame ' + k + ' does not hold 14 register values.' };
      }
    }

    var out = [0x50, 0x53, 0x47, 0x1a];
    while (out.length < HEADER_BYTES) out.push(0);

    var state = null;
    for (var f = 0; f < frames.length; f++) {
      var frame = frames[f];
      for (var r = 0; r < 13; r++) {
        // The first frame writes every register, so the tune does not depend
        // on what the chip held before; later frames write only what changed.
        if (state === null || state[r] !== (frame[r] & 0xff)) {
          out.push(r);
          out.push(frame[r] & 0xff);
        }
      }
      // The envelope shape is written whenever the frame asks for it, even
      // with the same value, because writing it restarts the envelope.
      if (frame[13] !== NO_WRITE) {
        out.push(13);
        out.push(frame[13] & 0xff);
      }
      out.push(END_OF_FRAME);
      if (state === null) state = new Uint8Array(13);
      for (r = 0; r < 13; r++) state[r] = frame[r] & 0xff;
    }
    out.push(END_OF_MUSIC);
    return { ok: true, bytes: Uint8Array.from(out), warnings: [] };
  }

  function writePSG(frames) {
    var r = exportPSG(frames);
    if (!r.ok) throw new Error(r.error);
    return r.bytes;
  }

  formats.PSG_MOST_FRAMES = MOST_FRAMES;
  formats.isPSG = isPSG;
  formats.importPSG = importPSG;
  formats.holds = formats.holds || {};
  formats.holds.psg = holds;
  formats.exportPSG = exportPSG;
  formats.readPSG = readPSG;
  formats.writePSG = writePSG;
})();
