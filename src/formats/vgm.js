// SPDX-License-Identifier: GPL-3.0-or-later
// VGM files (.vgm): writing, and reading the AY/YM part (FMT-002). A VGM
// file is a list of chip writes and waits, timed in samples of 1/44,100 s,
// for any of some forty sound chips. Layout from docs/04-file-formats.md,
// "VGM", which follows the published description of the format, version
// 1.70, and of its GD3 tag, version 1.00; no third-party code.
//
// Written: version 1.70, a 256-byte header, one AY/YM chip:
//
//   0x00  "Vgm "                    0x04  file length less 4
//   0x08  version, 0x00000170       0x14  where the GD3 tag is, less 0x14 (0 = none)
//   0x18  samples in the whole file 0x1C  where the loop starts, less 0x1C (0 = none)
//   0x20  samples in the loop       0x24  player rate in Hz
//   0x34  where the data starts, less 0x34
//   0x74  chip clock in Hz          0x78  chip type: 0x00 AY8910, 0x10 YM2149
//   0x79  chip flags: 0x01
//   everything else 0. All numbers are low byte first.
//
//   data  0xA0 register value   a write to the chip
//         0x63                  wait 882 samples (1/50 s)
//         0x62                  wait 735 samples (1/60 s)
//         0x61 low high         wait that many samples
//         0x7n                  wait n + 1 samples
//         0x66                  end of the music
//
// In the app a frame is 14 values, R0 to R13, where R13 = 0xFF means "the
// envelope shape was not written on this frame".
//
//   exportVGM(frames, options) -> { ok: true, bytes, warnings } or { ok: false, error }
//     options: { clock, rate, loopFrame, chipType, title, author, game, system, date, converter, notes }
//   importVGM(bytes, options)  -> { ok: true, version, frames, second, clock, rate, rateAssumed, rateFromWaits,
//                                   chipType, loopFrame, title, author, game, system, date,
//                                   converter, notes, otherChips, crowded, warnings }
//                                 or { ok: false, error }; never throws
//     options: { rate } to read the file as that many frames a second
//   isVGM(bytes)               -> true or false
//   readVGM / writeVGM: the same, giving the frames or the bytes directly
//   and throwing if it cannot be done.
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var REGISTERS = App.core.frame.REGISTERS;
  var NO_WRITE = App.core.frame.NO_WRITE;   // "do not write the shape" (core/frame.js)
  var SAMPLE_RATE = 44100;             // the format's time base
  var HEADER_BYTES = 0x100;
  var VERSION = 0x170;
  var DEFAULT_CLOCK = 1773400;         // the ZX Spectrum 128K's
  var DEFAULT_RATE = 50;
  // The chip type byte (0x78) is the chip row's vgmType (core/chips.js):
  // 0x00 AY8910 for AY, 0x10 YM2149 for YM.
  var SECOND_CHIP = 0x40000000;        // in the clock field: there are two such chips
  var WAIT_50 = 882;
  var WAIT_60 = 735;
  // The most frames a file may come to. The same flat limit as the other
  // readers: 64 MB of register frames [A]. At 14 bytes a frame that is
  // 4,793,490 frames, more than 26 hours at 50 a second.
  var MOST_FRAMES = Math.floor(64 * 1024 * 1024 / REGISTERS);

  var toBytes = App.core.small.toBytes;

  function le32(b, at) { return (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0; }

  // The live chip a file's chip type byte names, by its family (the high
  // four bits: 0x00 the AY8910 family, 0x10 the YM2149 family); the
  // reference chip for any other.
  function chipOfType(type) {
    var live = App.core.chips.live();
    for (var i = 0; i < live.length; i++) if ((live[i].vgmType & 0xf0) === (type & 0xf0)) return live[i].id;
    return App.core.chips.reference().id;
  }

  function isVGM(input) {
    var b = toBytes(input);
    return !!b && b.length >= 0x40 && b[0] === 0x56 && b[1] === 0x67 && b[2] === 0x6d && b[3] === 0x20;
  }

  // ------------------------------------------------------------------ write

  // The GD3 tag's eleven texts, in the order the tag holds them.
  var TEXTS = ['title', '', 'game', '', 'system', '', 'author', '', 'date', 'converter', 'notes'];

  // frames: a list of register frames (14 values each).
  // Can a VGM file (as this app writes it) hold this? (core/frame.js) It writes one chip and no
  // writes inside a frame.
  var HOLDS = Object.freeze({ chips: 1, extras: false });
  function holds(heard) { return App.core.frame.canHold(HOLDS, heard); }

  function exportVGM(frames, options) {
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
    var clock = o.clock === undefined ? DEFAULT_CLOCK : o.clock;
    var rate = o.rate === undefined ? DEFAULT_RATE : o.rate;
    var loopFrame = o.loopFrame === undefined ? null : o.loopFrame;
    var chipType = o.chipType === undefined ? App.core.chips.reference().id : o.chipType;
    if (typeof clock !== 'number' || clock !== Math.floor(clock) || clock < 1 || clock >= SECOND_CHIP) {
      return { ok: false, error: 'The chip clock must be a whole number of Hz, 1 to 1,073,741,823.' };
    }
    // A frame must be at least one sample long and fit one wait command.
    if (typeof rate !== 'number' || !(rate >= 1) || !(rate <= SAMPLE_RATE)) {
      return { ok: false, error: 'The player rate must be 1 to 44,100 frames a second.' };
    }
    if (loopFrame !== null && !(typeof loopFrame === 'number' && loopFrame === Math.floor(loopFrame) && loopFrame >= 0 && loopFrame < frames.length)) {
      return { ok: false, error: 'The loop frame must be one of the frames of the music.' };
    }
    if (!App.core.chips.playable(chipType)) return { ok: false, error: 'The chip type must be AY or YM.' };
    if (frames.length > MOST_FRAMES) return { ok: false, error: 'The music is too long for the app to write (more than ' + MOST_FRAMES + ' frames).' };

    var warnings = [];
    var out = [];
    var i;
    for (i = 0; i < HEADER_BYTES; i++) out.push(0);
    var put = function (v) { out.push(v & 0xff); };
    var set32 = function (at, v) { out[at] = v & 0xff; out[at + 1] = (v >>> 8) & 0xff; out[at + 2] = (v >>> 16) & 0xff; out[at + 3] = (v >>> 24) & 0xff; };

    // Frame f starts at sample round(f x 44,100 / rate): whole samples, and
    // the rounding never adds up, so a long song does not drift.
    var startOf = function (f) { return Math.round(f * SAMPLE_RATE / rate); };
    var state = null;
    var loopAt = 0;
    for (var f = 0; f < frames.length; f++) {
      var frame = frames[f];
      var looping = f === loopFrame;
      if (looping) loopAt = out.length;
      for (var r = 0; r < 13; r++) {
        // The first frame writes every register, so the tune does not depend
        // on what the chip held before. So does the frame the loop returns
        // to: the chip then holds whatever the end of the song left. Other
        // frames write only what changed.
        if (state === null || looping || state[r] !== (frame[r] & 0xff)) {
          put(0xa0); put(r); put(frame[r]);
        }
      }
      // The envelope shape is written whenever the frame asks for it, even
      // with the same value, because writing it restarts the envelope.
      if (frame[13] !== NO_WRITE) { put(0xa0); put(13); put(frame[13]); }
      if (state === null) state = new Uint8Array(13);
      for (r = 0; r < 13; r++) state[r] = frame[r] & 0xff;

      var wait = startOf(f + 1) - startOf(f);
      if (wait === WAIT_50) put(0x63);
      else if (wait === WAIT_60) put(0x62);
      else if (wait >= 1 && wait <= 16) put(0x70 + wait - 1);
      else if (wait > 0) { put(0x61); put(wait); put(wait >> 8); }
    }
    put(0x66);

    // The GD3 tag: only if a text was given. Nothing is put into a song
    // that was not asked for.
    var any = false;
    var removed = false;
    var texts = TEXTS.map(function (key) {
      var s = key && o[key] !== undefined && o[key] !== null ? String(o[key]) : '';
      // A zero ends a text in the tag, so one inside a text cannot be kept.
      if (s.indexOf('\u0000') >= 0) { s = s.split('\u0000').join(''); removed = true; }
      if (s) any = true;
      return s;
    });
    // vgm.export.text-character
    if (removed) warnings.push('A text held a character that a VGM file cannot hold. It is left out.');
    // The same, as an id (help text Q.6, vgm.export.text-character).
    var notes = removed ? [{ id: 'text-character', values: {} }] : [];
    var gd3At = 0;
    if (any) {
      gd3At = out.length;
      put(0x47); put(0x64); put(0x33); put(0x20);       // "Gd3 "
      put(0x00); put(0x01); put(0x00); put(0x00);       // version 1.00
      var sizeAt = out.length;
      put(0); put(0); put(0); put(0);
      for (i = 0; i < texts.length; i++) {
        for (var c = 0; c < texts[i].length; c++) { var u = texts[i].charCodeAt(c); put(u); put(u >> 8); }
        put(0); put(0);
      }
      set32(sizeAt, out.length - sizeAt - 4);
    }

    var total = startOf(frames.length);
    out[0] = 0x56; out[1] = 0x67; out[2] = 0x6d; out[3] = 0x20;      // "Vgm "
    set32(0x04, out.length - 4);
    set32(0x08, VERSION);
    if (gd3At) set32(0x14, gd3At - 0x14);
    set32(0x18, total);
    if (loopFrame !== null) {
      set32(0x1c, loopAt - 0x1c);
      set32(0x20, total - startOf(loopFrame));
    }
    // The rate field holds whole Hz; the waits carry the exact rate.
    set32(0x24, Math.round(rate));
    set32(0x34, HEADER_BYTES - 0x34);
    set32(0x74, clock);
    out[0x78] = App.core.chips.chip(chipType).vgmType;
    out[0x79] = 0x01;
    return { ok: true, bytes: Uint8Array.from(out), warnings: warnings, notes: notes };
  }

  function writeVGM(frames, options) {
    var r = exportVGM(frames, options);
    if (!r.ok) throw new Error(r.error);
    return r.bytes;
  }

  // ------------------------------------------------------------------ read

  // How many bytes follow each command, from the published list. -1: the
  // list gives no length, so reading cannot go on past one.
  function operands(command, version) {
    if (command < 0x30) return -1;
    if (command <= 0x3f) return 1;
    if (command <= 0x4e) return version >= 0x161 ? 2 : 1;       // one byte until 1.60, two from 1.61
    if (command <= 0x50) return 1;
    if (command <= 0x5f) return 2;
    if (command === 0x61) return 2;
    if (command === 0x62 || command === 0x63 || command === 0x66) return 0;
    if (command === 0x64) return 3;
    if (command < 0x70) return -1;                              // 0x60, 0x65, 0x69 to 0x6F; 0x67 and 0x68 are read apart
    if (command <= 0x8f) return 0;
    if (command === 0x90 || command === 0x91 || command === 0x95) return 4;
    if (command === 0x92) return 5;
    if (command === 0x93) return 10;
    if (command === 0x94) return 1;
    if (command < 0xa0) return -1;
    if (command <= 0xbf) return 2;
    if (command <= 0xdf) return 3;
    return 4;
  }

  function hex(v) { return '0x' + (v < 16 ? '0' : '') + v.toString(16).toUpperCase(); }

  function readTag(b, at, result) {
    if (at + 12 > b.length || b[at] !== 0x47 || b[at + 1] !== 0x64 || b[at + 2] !== 0x33 || b[at + 3] !== 0x20) return false;
    var end = Math.min(b.length, at + 12 + le32(b, at + 8));
    var pos = at + 12;
    var texts = [];
    while (texts.length < TEXTS.length && pos + 1 < end) {
      var s = '';
      while (pos + 1 < end) {
        var u = b[pos] | (b[pos + 1] << 8);
        pos += 2;
        if (u === 0) break;
        s += String.fromCharCode(u);
      }
      texts.push(s);
    }
    while (texts.length < TEXTS.length) texts.push('');
    // Each of the first four texts comes twice: in English, then in Japanese.
    result.title = texts[0] || texts[1];
    result.game = texts[2] || texts[3];
    result.system = texts[4] || texts[5];
    result.author = texts[6] || texts[7];
    result.date = texts[8];
    result.converter = texts[9];
    result.notes = texts[10];
    return true;
  }

  function importVGM(input, options) {
    var b = toBytes(input);
    if (b && b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b) {
      // vgm.refuse.vgz
      return { ok: false, error: 'This is a compressed VGM file (.vgz), which the app does not read yet.' };
    }
    if (!b || !isVGM(b)) return { ok: false, error: 'The file is not a VGM file.' };
    var o = options || {};

    var version = le32(b, 0x08);
    // Before 1.50 the data always starts at 0x40. A header shorter than
    // the full 256 bytes simply lacks the later fields: they count as 0.
    var dataAt = version >= 0x150 && le32(b, 0x34) ? 0x34 + le32(b, 0x34) : 0x40;
    // vgm.refuse.bad-header
    if (dataAt < 0x40 || dataAt > b.length) return { ok: false, error: 'The VGM file\'s header is damaged: the music does not start inside the file.' };
    var field32 = function (at) { return at + 4 <= dataAt ? le32(b, at) : 0; };
    var field8 = function (at) { return at < dataAt ? b[at] : 0; };

    var clockField = version >= 0x151 ? field32(0x74) : 0;
    var clock = clockField & (SECOND_CHIP - 1);
    // vgm.refuse.no-ay
    if (!clock) return { ok: false, error: 'This VGM file holds music for other sound chips, not for the AY or YM.' };
    var two = (clockField & SECOND_CHIP) !== 0;
    var type = field8(0x78);

    var warnings = [];
    var result = {
      ok: true,
      version: (version >>> 8).toString(16) + '.' + ('0' + (version & 0xff).toString(16)).slice(-2),
      frames: [], second: null, clock: clock, rate: DEFAULT_RATE, rateAssumed: false, rateFromWaits: false,
      chipType: chipOfType(type), loopFrame: null,
      title: '', author: '', game: '', system: '', date: '', converter: '', notes: '',
      otherChips: false, crowded: 0, warnings: warnings
    };

    // Where the commands end: at the tag, or at the end the header gives.
    var end = b.length;
    var eof = le32(b, 0x04) + 4;
    if (eof > dataAt && eof < end) end = eof;
    var gd3 = le32(b, 0x14) ? 0x14 + le32(b, 0x14) : 0;
    if (gd3 && readTag(b, gd3, result) && gd3 >= dataAt && gd3 < end) end = gd3;
    var loopAt = le32(b, 0x1c) ? 0x1c + le32(b, 0x1c) : 0;

    // First pass: the writes with the sample each falls on, and the waits.
    var writes = [];                    // sample, chip, register, value: four numbers a write
    var waits = {};                     // length of wait -> how often
    var t = 0;
    var loopSample = -1;
    var ended = false;
    var others = 0;
    var ports = 0;
    var stopped = '';
    var pos = dataAt;
    var waitCount = 0;
    var frameAt = { 0: 0 };             // sample a wait ends on -> how many waits came before it
    var addWait = function (n) { if (n > 0) { t += n; waits[n] = (waits[n] || 0) + 1; waitCount += 1; frameAt[t] = waitCount; } };
    while (pos < end) {
      if (pos === loopAt) loopSample = t;
      var command = b[pos];
      if (command === 0x66) { ended = true; break; }
      if (command === 0x67) {
        // A block of data for another chip: 0x67 0x66, a type, a 4-byte size.
        // vgm.import.cut-short
        if (pos + 7 > end) { stopped = 'The file ends in the middle of a command. Everything before it is read.'; break; }
        pos += 7 + (le32(b, pos + 3) & 0x7fffffff);
        others += 1;
        continue;
      }
      if (command === 0x68) { pos += 12; others += 1; continue; }
      var n = operands(command, version);
      if (n < 0) {
        // vgm.import.unknown-command
        stopped = 'The file holds a command the app does not know (' + hex(command) + '). Everything before it is read.';
        break;
      }
      // vgm.import.cut-short
      if (pos + 1 + n > end) { stopped = 'The file ends in the middle of a command. Everything before it is read.'; break; }
      if (command === 0xa0) {
        var register = b[pos + 1] & 0x7f;
        if (register < REGISTERS) writes.push(t, b[pos + 1] >> 7, register, b[pos + 2]);
        else ports += 1;
      } else if (command === 0x61) addWait(b[pos + 1] | (b[pos + 2] << 8));
      else if (command === 0x62) addWait(WAIT_60);
      else if (command === 0x63) addWait(WAIT_50);
      else if (command >= 0x70 && command <= 0x7f) addWait((command & 0x0f) + 1);
      else if (command >= 0x80 && command <= 0x8f) { addWait(command & 0x0f); others += 1; }
      else if (command !== 0x64) others += 1;
      pos += 1 + n;
    }
    if (pos === loopAt && loopSample < 0 && loopAt) loopSample = t;

    // How many frames a second. The header says; if it does not, the waits
    // do: a file whose waits are all sixtieths of a second is played at 60.
    var rate = o.rate;
    if (!(typeof rate === 'number' && rate >= 1 && rate <= SAMPLE_RATE)) {
      rate = le32(b, 0x24);
      if (!(rate >= 1 && rate <= SAMPLE_RATE)) {
        var sixtieths = true;
        var some = false;
        for (var w in waits) { some = true; if (Number(w) % WAIT_60 !== 0 || Number(w) % WAIT_50 === 0) sixtieths = false; }
        rate = some && sixtieths ? 60 : DEFAULT_RATE;
        result.rateAssumed = true;
      }
    }
    // A machine's real frame rate is not a whole number (50.0212 a second
    // on a 128K, 48.828 on a Pentagon; ENG-011), and the header has room
    // only for whole Hz. A file written at such a rate shows it in its
    // waits: one wait a frame, each one of two lengths a sample apart (881
    // and 882 at 50.0212), where a whole rate that divides 44,100 gives one
    // length. Then each wait is a frame, and the rate is what the waits add
    // up to. Not used when the caller says the rate.
    var lengths = Object.keys(waits).map(Number).sort(function (x, y) { return x - y; });
    var byWaits = o.rate === undefined && !result.rateAssumed && lengths.length === 2 && lengths[1] === lengths[0] + 1 &&
      Math.round(SAMPLE_RATE * waitCount / t) === rate;
    if (byWaits) {
      rate = SAMPLE_RATE * waitCount / t;
      result.rateFromWaits = true;
    }
    result.rate = rate;
    var perFrame = SAMPLE_RATE / rate;
    // A write within half a sample of a frame's start belongs to that frame.
    // By waits: a write belongs to the frame whose wait follows it.
    var frameOf = byWaits ? function (sample) { return frameAt[sample]; } :
      function (sample) { return Math.floor((sample + 0.5) / perFrame); };
    var count = byWaits ? waitCount : Math.round(t / perFrame);
    if (writes.length) count = Math.max(count, frameOf(writes[writes.length - 4]) + 1);
    // vgm.refuse.too-long
    if (count > MOST_FRAMES) return { ok: false, error: 'The VGM file is longer than the app can hold (more than ' + MOST_FRAMES + ' frames).' };

    // Second pass: the frames. A register keeps its value until written.
    var chips = two ? 2 : 1;
    var lists = [[], []];
    var state = [new Uint8Array(13), new Uint8Array(13)];
    var shape = [NO_WRITE, NO_WRITE];
    var written = [{}, {}];
    var crowded = 0;
    var strays = 0;
    var at = 0;
    for (var f = 0; f < count; f++) {
      while (at < writes.length && frameOf(writes[at]) <= f) {
        var chip = writes[at + 1];
        var reg = writes[at + 2];
        if (chip >= chips) strays += 1;
        else {
          if (written[chip][reg]) crowded += 1;
          written[chip][reg] = true;
          // The shape has four bits; kept to them, so that a written 0xFF
          // is not taken for "not written".
          if (reg === 13) shape[chip] = writes[at + 3] & 0x0f;
          else state[chip][reg] = writes[at + 3];
        }
        at += 4;
      }
      for (var ch = 0; ch < chips; ch++) {
        var frame = new Uint8Array(REGISTERS);
        frame.set(state[ch]);
        frame[13] = shape[ch];
        lists[ch].push(frame);
        shape[ch] = NO_WRITE;
        written[ch] = {};
      }
    }
    result.frames = lists[0];
    if (two) result.second = lists[1];
    result.crowded = crowded;
    result.otherChips = others > 0;
    if (loopSample >= 0 && count > 0) result.loopFrame = Math.min(count - 1, frameOf(loopSample));

    if (stopped) warnings.push(stopped);
    // vgm.import.no-end-mark
    else if (!ended) warnings.push('The file does not end with an end mark. The music is read all the same.');
    if (result.rateAssumed) {
      // vgm.import.rate-assumed
      warnings.push('The file does not say how many frames a second it was made for. ' + rate + ' is assumed.');
    }
    if (crowded) {
      // vgm.import.same-frame-writes
      warnings.push((crowded === 1 ? '1 chip write is' : crowded + ' chip writes are') +
        ' followed by another to the same register within one frame. Only the last in each frame is kept.');
    }
    // vgm.import.other-chips
    if (others) warnings.push('The file also holds music for other sound chips. Only the AY or YM part is read.');
    if (ports + strays) {
      // vgm.import.stray-writes
      warnings.push(ports + strays === 1
        ? '1 write is not to a sound register of a chip the file has. It is left out.'
        : (ports + strays) + ' writes are not to a sound register of a chip the file has. They are left out.');
    }
    return result;
  }

  function readVGM(bytes, options) {
    var r = importVGM(bytes, options);
    if (!r.ok) throw new Error(r.error);
    return r.frames;
  }

  formats.isVGM = isVGM;
  formats.importVGM = importVGM;
  formats.holds = formats.holds || {};
  formats.holds.vgm = holds;
  formats.exportVGM = exportVGM;
  formats.readVGM = readVGM;
  formats.writeVGM = writeVGM;
})();
