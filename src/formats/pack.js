// SPDX-License-Identifier: GPL-3.0-or-later
// Our own packing for .tap code blocks (docs/specs/compact-player-spec.md
// 15.5): a list of tokens the unpacker (src/players/unpack.asm) turns back
// into the bytes, once, before the music starts.
//   #00 to #7F  copy the next token + 1 bytes (1 to 128) as they are
//   #80 to #BF  the near copy: copy token - #7D bytes (3 to 66) from that far
//               back in what has been written; the distance minus 1 follows
//               in one byte (1 to 256)
//   #C0 to #FE  the far copy: copy token - #BD bytes (3 to 65); the distance
//               minus 1 follows, low byte first (1 to 32,768)
//   #FF         the end
// A copy may overlap what it writes. The tokens are chosen by an exact
// shortest-path search: a near copy costs two bytes and a far one three,
// so what matters at each place is the longest earlier match within 256
// bytes and the longest within the whole window, both found in full (no
// search is cut short).
//
//   formats.packBytes(bytes)   -> Uint8Array, the packed form
//   formats.packBytesSteps(bytes) the same as steps for a paced run (UIX-023)
//   formats.unpackBytes(packed) -> { bytes, ahead }: the bytes, and how far
//     the writing ever ran ahead of the reading (for unpacking in place)
//   formats.packMargin(packed, length) -> the bytes the packed form must end
//     past the end of the unpacked bytes, for unpacking in place
//
// Pure: no page. Loaded on first use, with the exporters.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var MIN = 3;
  var MAX_NEAR = 66;
  var MAX_FAR = 65;
  var MAX_COPY = MAX_NEAR;
  var MAX_LIT = 128;
  var NEAR = 256;
  var WINDOW = 32768;

  // The longest earlier match at each place (up to MAX_COPY), and one
  // distance that gives it; the same within NEAR bytes (nearLen, nearDist).
  function* matches(d) {
    var n = d.length;
    var len = new Int32Array(n);
    var dist = new Int32Array(n);
    var nearLen = new Int32Array(n);
    var nearDist = new Int32Array(n);
    var head = new Map();
    var prev = new Int32Array(n).fill(-1);
    for (var i = 0; i + MIN <= n; i++) {
      if ((i & 255) === 0 && i && App.core.pacedDueAhead()) yield;
      var key = d[i] | (d[i + 1] << 8) | (d[i + 2] << 16);
      var j = head.has(key) ? head.get(key) : -1;
      while (j >= 0 && i - j <= WINDOW) {
        var l = 0;
        while (l < MAX_COPY && i + l < n && d[j + l] === d[i + l]) l++;
        if (i - j <= NEAR && l > nearLen[i]) { nearLen[i] = l; nearDist[i] = i - j; }
        if (l > len[i]) { len[i] = l; dist[i] = i - j; if (l === MAX_COPY) break; }
        j = prev[j];
      }
      prev[i] = head.has(key) ? head.get(key) : -1;
      head.set(key, i);
    }
    return { len: len, dist: dist, nearLen: nearLen, nearDist: nearDist };
  }

  function packBytes(input) { return App.core.runSteps(packBytesSteps(input)); }
  // The same as steps (UIX-023): yields where the paced run's time would be up by the next part
  // (core.pacedDueAhead); the same bytes as packBytes.
  function* packBytesSteps(input) {
    var d = Uint8Array.from(input);
    var n = d.length;
    var m = yield* matches(d);
    // cost[i]: the fewest bytes for d[i..]; how[i]: positive = literals,
    // negative = a copy of that length; far[i]: the copy is a far one.
    var cost = new Float64Array(n + 1);
    var how = new Int32Array(n + 1);
    var far = new Uint8Array(n + 1);
    for (var i = n - 1; i >= 0; i--) {
      if ((i & 255) === 0 && App.core.pacedDueAhead()) yield;
      var best = Infinity;
      var pick = 0;
      for (var L = 1; L <= MAX_LIT && i + L <= n; L++) {
        var c = 1 + L + cost[i + L];
        if (c < best) { best = c; pick = L; }
      }
      var isFar = 0;
      for (var C = MIN; C <= m.len[i]; C++) {
        var near = C <= m.nearLen[i];
        if (!near && C > MAX_FAR) break;
        var c2 = (near ? 2 : 3) + cost[i + C];
        if (c2 < best) { best = c2; pick = -C; isFar = near ? 0 : 1; }
      }
      cost[i] = best;
      how[i] = pick;
      far[i] = isFar;
    }
    var out = [];
    for (i = 0; i < n;) {
      if (how[i] > 0) {
        out.push(how[i] - 1);
        for (var k = 0; k < how[i]; k++) out.push(d[i + k]);
        i += how[i];
      } else {
        var cl = -how[i];
        if (far[i]) {
          var dd = m.dist[i] - 1;
          out.push(cl + 0xbd, dd & 0xff, (dd >> 8) & 0xff);
        } else {
          out.push(cl + 0x7d, m.nearDist[i] - 1);
        }
        i += cl;
      }
    }
    out.push(0xff);
    return Uint8Array.from(out);
  }

  function unpackBytes(packed) {
    var out = [];
    var i = 0;
    var ahead = 0;
    for (;;) {
      if (i >= packed.length) throw new RangeError('the packed bytes end without their end token');
      var t = packed[i++];
      if (t === 0xff) break;
      if (t < 0x80) {
        for (var k = 0; k <= t; k++) out.push(packed[i++]);
      } else if (t < 0xc0) {
        var len = t - 0x7d;
        var dist = packed[i] + 1;
        i += 1;
        if (dist > out.length) throw new RangeError('a copy reaches back before the start');
        for (k = 0; k < len; k++) out.push(out[out.length - dist]);
      } else {
        len = t - 0xbd;
        dist = (packed[i] | (packed[i + 1] << 8)) + 1;
        i += 2;
        if (dist > out.length) throw new RangeError('a copy reaches back before the start');
        for (k = 0; k < len; k++) out.push(out[out.length - dist]);
      }
      ahead = Math.max(ahead, out.length - i);
    }
    return { bytes: Uint8Array.from(out), ahead: ahead };
  }

  // Unpacking in place: the packed bytes are loaded so that they end `margin`
  // bytes past the end of the unpacked bytes; the writing then never
  // reaches a packed byte not yet read.
  function packMargin(packed, length) {
    var r = unpackBytes(packed);
    return Math.max(0, r.ahead + packed.length - length);
  }

  formats.PACK = Object.freeze({ MIN: MIN, MAX_COPY: MAX_COPY, MAX_NEAR: MAX_NEAR, MAX_FAR: MAX_FAR, MAX_LIT: MAX_LIT, NEAR: NEAR, WINDOW: WINDOW });
  formats.packBytes = packBytes;
  formats.packBytesSteps = packBytesSteps;
  formats.unpackBytes = unpackBytes;
  formats.packMargin = packMargin;
})();
