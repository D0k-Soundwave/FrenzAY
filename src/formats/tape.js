// SPDX-License-Identifier: GPL-3.0-or-later
// The tape in another container (FMT-028): the finished .tap image
// written as a .tzx file, so that it loads on machines and emulators that
// take it. Nothing about the music, the player or the loader changes: the
// bytes that load are the bytes of the .tap.
// docs/specs/tape-files-spec.md (written from the published format
// descriptions only; clean room, docs/10-clean-room-process.md). The .csw
// of its section 3 is withdrawn and not written (D0k, 7 December 2026).
//
//   tapeBlocks(tap)          -> [Uint8Array]: each block's bytes (flag,
//                               data, checksum), in order; throws on a
//                               .tap that runs past its end
//   tzxFromTap(tap)          -> the .tzx (spec 2): the header, then one
//                               standard-speed block (ID 10 hex) for each
//                               .tap block, 1000 ms after each
//
// Nothing goes in that is not the tape: no text, archive or other blocks,
// and no name of ours.
//
// Pure: no page. Loaded on first use, with the .tap writer.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var PAUSE_MS = 1000;          // after every block, the last included (2.2)

  function tapeBlocks(tap) {
    var out = [];
    var at = 0;
    while (at < tap.length) {
      if (at + 2 > tap.length) throw new Error('The .tap ends inside a block length.');
      var n = tap[at] | (tap[at + 1] << 8);
      if (n < 1 || at + 2 + n > tap.length) throw new Error('A .tap block runs past the end of the file.');
      out.push(tap.subarray(at + 2, at + 2 + n));
      at += 2 + n;
    }
    return out;
  }

  // ---- .tzx (spec 2)

  function tzxFromTap(tap) {
    var blocks = tapeBlocks(tap);
    var n = 10;
    blocks.forEach(function (b) { n += 5 + b.length; });
    var out = new Uint8Array(n);
    // "ZXTape!", 1A hex, revision 1.20.
    var sig = 'ZXTape!';
    for (var i = 0; i < sig.length; i++) out[i] = sig.charCodeAt(i);
    out[7] = 0x1a;
    out[8] = 1;
    out[9] = 20;
    var at = 10;
    blocks.forEach(function (b) {
      out[at] = 0x10;
      out[at + 1] = PAUSE_MS & 0xff;
      out[at + 2] = PAUSE_MS >> 8;
      out[at + 3] = b.length & 0xff;
      out[at + 4] = b.length >> 8;
      out.set(b, at + 5);
      at += 5 + b.length;
    });
    return out;
  }

  formats.TAPE = Object.freeze({ PAUSE_MS: PAUSE_MS });
  formats.tapeBlocks = tapeBlocks;
  formats.tzxFromTap = tzxFromTap;
})();
