// SPDX-License-Identifier: GPL-3.0-or-later
// Our extended AY format family (foundation.md 2.2, ENG-016; ADR-0038;
// docs/format-reference.md 8.19): one shared base and a part for each
// machine. XAY is the base with the ZX Spectrum and Pentagon part; each
// later member is the same base with its own machine's part, named by one
// letter before AY. Nothing here names a machine: the letter is machine
// data (core/machines.js, formatLetter), so a member is added by adding
// its row.
//
// The base:
//   the file head, five bytes: the member's letter, 'A', 'Y', the version
//     (major and minor in its two halves: #15 is 1.5) and the file layout
//     byte (bit 0 tracks numbered, bit 1 the header without offsets, bit 2
//     a song set; bit 3 is kept for the machine byte and the others are 0:
//     compact-player-spec.md 15.1, 21.3). The head is never copied to the
//     machine: only the song data is;
//   the song data after it. From version 2.0 (FMT-042) the file is xay.js's:
//     the machine byte, the one player's song data unchanged and the song
//     section (writeXay, readXayFile). Before 2.0 it was the compact song
//     data (compact.js, player-build.js's exportXay, read by xay-read.js),
//     kept as the compact player's test reference.
// The machine part, from the machine's row: the chip clock the note
// table's periods are worked out for, and the frame rate the speed
// pattern is worked out for (the writer takes both from the row through
// the sequencer's tuning and tempo).
//
//   letterOf(machine)             -> the member's letter, or null
//   part(machine)                 -> { machine, letter, clock, frameRate }
//   members(letter)               -> the machine parts that share a letter
//   head(machine, version, layout) -> the five bytes (Uint8Array); a
//                                    machine of no member is a fault
//   read(bytes)                   -> { ok, letter, machines, parts, version,
//                                    layout: { numbered, counts, set,
//                                    and from 2.0 machineByte }, data }
//                                    or { ok: false, error }; never throws
//
// Pure: no page. Loaded with the exporters, before player-build.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;

  var A = 0x41;
  var Y = 0x59;
  var HEAD = 5;
  // The versions this app reads: 1.5 (#15), lane sounds and moves 1.8
  // (#18), the noise order 1.10 (#1A), events on any frame 1.16 (#1B, read
  // as one plain number from release 1 on: compact-player-spec.md 14.1.10
  // point 7). A file is given the lowest version whose reader plays
  // everything in it (15.1).
  // Version 2.0 (#20, FMT-042, xay.js): the machine byte, the one
  // player's song data unchanged, then the song section.
  var VERSIONS = Object.freeze([0x15, 0x18, 0x1a, 0x1b, 0x20]);
  // The layout bits this app reads (15.1): 0, 1 and 2 before 2.0. Bit 3
  // (the machine byte, 21.3) is written from 2.0 on, always set there and
  // alone; bits 6 and 7 (the effect channel, 16.4) are a game build's only.
  var LAYOUT_READ = 0x07;
  var LAYOUT_READ_2 = 0x08;

  function letterOf(machine) {
    var r = core.machines.machine(machine);
    return r ? r.formatLetter : null;
  }
  // A machine's part: its row's chip clock and frame rate.
  function part(machine) {
    var r = core.machines.machine(machine);
    if (!r) throw new RangeError('unknown machine: ' + machine);
    return { machine: r.id, letter: r.formatLetter, clock: r.chipClock, frameRate: core.frameRate(r.id) };
  }
  // The machine parts of a member, in the table's order; a machine that
  // plays as another is that other's part.
  function members(letter) {
    return core.machines.all().filter(function (r) { return r.formatLetter === letter && !r.as; }).map(function (r) { return part(r.id); });
  }

  function head(machine, version, layout) {
    var letter = letterOf(machine);
    if (!letter) throw new RangeError('no format of the family is made for ' + machine);
    return Uint8Array.from([letter.charCodeAt(0), A, Y, version, layout]);
  }

  function read(bytes) {
    var b = bytes;
    if (!b || typeof b.length !== 'number' || b.length < HEAD || b[1] !== A || b[2] !== Y) return { ok: false, error: 'not an .xay file' };
    var letter = String.fromCharCode(b[0]);
    var parts = /^[A-Z]$/.test(letter) ? members(letter) : [];
    if (!parts.length) return { ok: false, error: 'not an .xay file' };
    if (VERSIONS.indexOf(b[3]) === -1) return { ok: false, error: 'an .xay version this app does not read' };
    var two = b[3] >= 0x20;
    if (two ? b[4] !== LAYOUT_READ_2 : b[4] & ~LAYOUT_READ & 0xff) return { ok: false, error: 'an .xay layout this app does not read' };
    var layout = { numbered: !!(b[4] & 1), counts: !!(b[4] & 2), set: !!(b[4] & 4) };
    if (two) layout.machineByte = true;
    return {
      ok: true, letter: letter, machines: parts.map(function (p) { return p.machine; }), parts: parts, version: b[3],
      layout: layout, data: b.subarray(HEAD)
    };
  }

  formats.ayFamily = Object.freeze({ VERSIONS: VERSIONS, HEAD: HEAD, letterOf: letterOf, part: part, members: members, head: head, read: read });
  // The .xay reader is the family's (every member's head is read the same way).
  formats.readXay = read;
})();
