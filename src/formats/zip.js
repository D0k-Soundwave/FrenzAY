// SPDX-License-Identifier: GPL-3.0-or-later
// Zip archives, our own (roadmap M4.10: compressed MusicXML, .mxl, is a zip
// archive). Read: the central directory at the end of the file, each entry
// stored (method 0) or deflated (method 8, RFC 1951, our own inflate),
// checked against its CRC-32. Written: stored entries only, which every zip
// reader takes. From the published file layout (PKWARE APPNOTE, section
// 4.3) and RFC 1951. Pure: no page. Loaded on first use (the musicxml
// group).
//
//   App.formats.isZip(bytes) -> true for a file starting with a local header
//   App.formats.readZip(bytes) -> { ok: true, entries: [{ name, bytes }] }
//     or { ok: false, id }: zip.refuse.not-zip (no end record), .broken (an
//     entry's data cannot be read, or its CRC-32 is wrong), .method (packed
//     some way other than stored or deflated), .encrypted
//   App.formats.writeZip([{ name, bytes }]) -> Uint8Array, entries stored
//   App.formats.inflate(bytes) -> Uint8Array, or null for data that is not
//     a whole deflate stream
//   App.formats.crc32(bytes) -> the CRC-32 as an unsigned number
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var LOCAL = 0x04034b50;
  var CENTRAL = 0x02014b50;
  var END = 0x06054b50;

  var u16 = function (b, at) { return b[at] | (b[at + 1] << 8); };
  var u32 = function (b, at) { return (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0; };

  var TABLE = null;
  function crc32(bytes) {
    if (!TABLE) {
      TABLE = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  // ---- inflate (RFC 1951) ----------------------------------------------------

  var LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  // A Huffman code from its lengths: { counts, symbols } (canonical codes).
  function huffman(lengths) {
    var counts = new Uint16Array(16);
    var i;
    for (i = 0; i < lengths.length; i++) counts[lengths[i]]++;
    counts[0] = 0;
    var offs = new Uint16Array(16);
    for (i = 1; i < 16; i++) offs[i] = offs[i - 1] + counts[i - 1];
    var symbols = new Uint16Array(lengths.length);
    for (i = 0; i < lengths.length; i++) if (lengths[i]) symbols[offs[lengths[i]]++] = i;
    return { counts: counts, symbols: symbols };
  }

  function inflate(data) {
    var out = new Uint8Array(Math.max(1024, data.length * 4));
    var size = 0;
    var pos = 0;
    var bit = 0;
    var bits = 0;
    var broken = false;
    function need(n) {
      while (bits < n) {
        if (pos >= data.length) { broken = true; return false; }
        bit |= data[pos++] << bits;
        bits += 8;
      }
      return true;
    }
    function take(n) {
      if (!n) return 0;
      if (!need(n)) return 0;
      var v = bit & ((1 << n) - 1);
      bit >>>= n;
      bits -= n;
      return v;
    }
    function put(b) {
      if (size >= out.length) { var bigger = new Uint8Array(out.length * 2); bigger.set(out); out = bigger; }
      out[size++] = b;
    }
    function decode(h) {
      var code = 0;
      var first = 0;
      var index = 0;
      for (var len = 1; len < 16; len++) {
        code |= take(1);
        if (broken) return -1;
        var count = h.counts[len];
        if (code - count < first) return h.symbols[index + (code - first)];
        index += count;
        first += count;
        first <<= 1;
        code <<= 1;
      }
      broken = true;
      return -1;
    }
    var fixedLit = null;
    var fixedDist = null;
    var last = 0;
    while (!last && !broken) {
      last = take(1);
      var type = take(2);
      if (broken) break;
      if (type === 0) {
        bit = 0; bits = 0;
        if (pos + 4 > data.length) { broken = true; break; }
        var len = u16(data, pos);
        var nlen = u16(data, pos + 2);
        pos += 4;
        if ((len ^ 0xFFFF) !== nlen || pos + len > data.length) { broken = true; break; }
        for (var k = 0; k < len; k++) put(data[pos++]);
        continue;
      }
      var lit;
      var dist;
      if (type === 1) {
        if (!fixedLit) {
          var l = new Uint8Array(288);
          for (k = 0; k < 288; k++) l[k] = k < 144 ? 8 : k < 256 ? 9 : k < 280 ? 7 : 8;
          fixedLit = huffman(l);
          var d = new Uint8Array(30);
          for (k = 0; k < 30; k++) d[k] = 5;
          fixedDist = huffman(d);
        }
        lit = fixedLit;
        dist = fixedDist;
      } else if (type === 2) {
        var hlit = take(5) + 257;
        var hdist = take(5) + 1;
        var hclen = take(4) + 4;
        var codeLengths = new Uint8Array(19);
        for (k = 0; k < hclen; k++) codeLengths[CODE_ORDER[k]] = take(3);
        var lenCode = huffman(codeLengths);
        var lengths = new Uint8Array(hlit + hdist);
        for (k = 0; k < hlit + hdist && !broken;) {
          var sym = decode(lenCode);
          if (sym < 16) { lengths[k++] = sym; continue; }
          var repeat;
          var value = 0;
          if (sym === 16) { if (!k) { broken = true; break; } value = lengths[k - 1]; repeat = 3 + take(2); } else if (sym === 17) repeat = 3 + take(3); else repeat = 11 + take(7);
          if (k + repeat > hlit + hdist) { broken = true; break; }
          while (repeat--) lengths[k++] = value;
        }
        if (broken) break;
        lit = huffman(lengths.subarray(0, hlit));
        dist = huffman(lengths.subarray(hlit));
      } else { broken = true; break; }
      for (;;) {
        var s = decode(lit);
        if (broken) break;
        if (s < 256) { put(s); continue; }
        if (s === 256) break;
        s -= 257;
        if (s >= 29) { broken = true; break; }
        var length = LENGTH_BASE[s] + take(LENGTH_EXTRA[s]);
        var ds = decode(dist);
        if (broken || ds >= 30) { broken = true; break; }
        var back = DIST_BASE[ds] + take(DIST_EXTRA[ds]);
        if (back > size) { broken = true; break; }
        for (k = 0; k < length; k++) put(out[size - back]);
      }
    }
    return broken ? null : out.slice(0, size);
  }

  // ---- reading -----------------------------------------------------------------

  function isZip(b) { return !!b && b.length >= 4 && u32(b, 0) === LOCAL; }

  function text(b, from, len) {
    var bytes = b.subarray(from, from + len);
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function readZip(b) {
    if (!b || b.length < 22) return { ok: false, id: 'zip.refuse.not-zip' };
    // The end record: the last one, within the 65,535-byte comment's reach.
    var end = -1;
    for (var at = b.length - 22; at >= Math.max(0, b.length - 22 - 65535); at--) {
      if (u32(b, at) === END) { end = at; break; }
    }
    if (end < 0) return { ok: false, id: 'zip.refuse.not-zip' };
    var count = u16(b, end + 10);
    var dir = u32(b, end + 16);
    var entries = [];
    for (var i = 0; i < count; i++) {
      if (dir + 46 > b.length || u32(b, dir) !== CENTRAL) return { ok: false, id: 'zip.refuse.broken' };
      var flags = u16(b, dir + 8);
      var method = u16(b, dir + 10);
      var crc = u32(b, dir + 16);
      var packed = u32(b, dir + 20);
      var full = u32(b, dir + 24);
      var nameLen = u16(b, dir + 28);
      var extraLen = u16(b, dir + 30);
      var commentLen = u16(b, dir + 32);
      var local = u32(b, dir + 42);
      var name = text(b, dir + 46, nameLen);
      dir += 46 + nameLen + extraLen + commentLen;
      if (flags & 1) return { ok: false, id: 'zip.refuse.encrypted' };
      if (local + 30 > b.length || u32(b, local) !== LOCAL) return { ok: false, id: 'zip.refuse.broken' };
      var from = local + 30 + u16(b, local + 26) + u16(b, local + 28);
      if (from + packed > b.length) return { ok: false, id: 'zip.refuse.broken' };
      var raw = b.subarray(from, from + packed);
      var bytes;
      if (method === 0) bytes = raw.slice();
      else if (method === 8) bytes = inflate(raw);
      else return { ok: false, id: 'zip.refuse.method' };
      if (!bytes || bytes.length !== full || crc32(bytes) !== crc) return { ok: false, id: 'zip.refuse.broken' };
      if (name.charAt(name.length - 1) === '/') continue;
      entries.push({ name: name, bytes: bytes });
    }
    return { ok: true, entries: entries };
  }

  // ---- writing ---------------------------------------------------------------

  function utf8(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    return Uint8Array.from(unescape(encodeURIComponent(s)), function (c) { return c.charCodeAt(0); });
  }

  // Stored entries, dated 1 January 1980 (the format's first day), so the
  // same entries always give the same bytes. Names are UTF-8 (flag bit 11).
  function writeZip(list) {
    var parts = [];
    var central = [];
    var offset = 0;
    var le16 = function (a, v) { a.push(v & 0xFF, (v >> 8) & 0xFF); };
    var le32 = function (a, v) { a.push(v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF); };
    var DOS_DATE = (0 << 9) | (1 << 5) | 1;
    list.forEach(function (e) {
      var name = utf8(e.name);
      var crc = crc32(e.bytes);
      var head = [];
      le32(head, LOCAL); le16(head, 20); le16(head, 0x0800); le16(head, 0); le16(head, 0); le16(head, DOS_DATE);
      le32(head, crc); le32(head, e.bytes.length); le32(head, e.bytes.length); le16(head, name.length); le16(head, 0);
      var c = [];
      le32(c, CENTRAL); le16(c, 20); le16(c, 20); le16(c, 0x0800); le16(c, 0); le16(c, 0); le16(c, DOS_DATE);
      le32(c, crc); le32(c, e.bytes.length); le32(c, e.bytes.length); le16(c, name.length); le16(c, 0); le16(c, 0);
      le16(c, 0); le16(c, 0); le32(c, 0); le32(c, offset);
      parts.push(Uint8Array.from(head), name, e.bytes);
      central.push(Uint8Array.from(c), name);
      offset += head.length + name.length + e.bytes.length;
    });
    var dirSize = central.reduce(function (t, x) { return t + x.length; }, 0);
    var tail = [];
    le32(tail, END); le16(tail, 0); le16(tail, 0); le16(tail, list.length); le16(tail, list.length);
    le32(tail, dirSize); le32(tail, offset); le16(tail, 0);
    var all = parts.concat(central, [Uint8Array.from(tail)]);
    var out = new Uint8Array(all.reduce(function (t, x) { return t + x.length; }, 0));
    var p = 0;
    all.forEach(function (x) { out.set(x, p); p += x.length; });
    return out;
  }

  formats.isZip = isZip;
  formats.readZip = readZip;
  formats.writeZip = writeZip;
  formats.inflate = inflate;
  formats.crc32 = crc32;
})();
