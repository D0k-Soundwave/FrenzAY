// SPDX-License-Identifier: GPL-3.0-or-later
// LHA archives (.lzh, and the wrapping of .ym files): our own reader and
// writer (FMT-002, FMT-008). Written from the published description of the
// format, set out in docs/04-file-formats.md, "LHA"; no third-party code.
//
// An archive is a list of members; each is a header followed by the
// member's data. This file reads the first member and writes archives of one.
//
//   wrapLh5(filename, data)  -> the bytes of an archive holding the data
//                               compressed (method -lh5-, header level 0)
//   wrapLh0(filename, data)  -> the same with the data as it is (method
//                               -lh0-); kept for reading tests and tools,
//                               not used for any file the app saves
//   packLh5(data, options)   -> the compressed data alone; options.dictionary:
//                               bytes placed in the window before the data
//                               (matches may reach back into them), never
//                               written out: the reader must be given the
//                               same bytes (the .xay song section, FMT-042)
//   unpackLh5(b, from, to, size, prefix)
//                            -> { data, ranOut } or { error }: size bytes
//                               read from b[from..to); prefix: the same
//                               bytes the packer was given as its dictionary
//   unwrapLha(bytes)         -> { ok: true, filename, data, method, level, warnings }
//                               or { ok: false, error }; never throws
//   isLha(bytes)             -> true or false
//   crc16(bytes)             -> the check value LHA stores for a member
//
// Reads methods -lh0- (stored) and -lh5- (compressed), header levels 0, 1
// and 2. The same input always gives the same archive, byte for byte.
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  // -lh5-: an 8,192-byte window, matches of 3 to 256 bytes.
  var WINDOW_BITS = 13;
  var WINDOW = 1 << WINDOW_BITS;
  var THRESHOLD = 3;
  var LONGEST_MATCH = 256;
  var CODES = 510;                  // 256 literal bytes + 254 match lengths (3 to 256)
  var CODE_COUNT_BITS = 9;
  var LENGTH_CODES = 19;            // the alphabet that describes the code lengths
  var LENGTH_COUNT_BITS = 5;
  var DISTANCE_CODES = WINDOW_BITS + 1;
  var DISTANCE_COUNT_BITS = 4;
  var LONGEST_CODE = 16;

  // The most a member may claim to hold. One code is at least one bit and
  // gives at most 256 bytes, so compressed data cannot grow by more than
  // 8 x 256 times; a header claiming more is damaged. The flat limit is
  // the same one the project file reader uses (an assumption: far above any
  // song; an hour of music as a register stream is about 3 MB).
  var MOST_GROWTH = 8 * 256;
  var MOST_BYTES = 64 * 1024 * 1024;

  // The longest name a level-0 header can carry: its size byte holds at
  // most 255, of which 22 are the fixed fields.
  var LONGEST_NAME = 255 - 22;

  // ------------------------------------------------------------------ check value

  // CRC-16 as LHA uses it: polynomial 0xA001 (bit-reversed 0x8005), start 0.
  var crcTable = null;
  function crc16(bytes) {
    var i;
    if (!crcTable) {
      crcTable = new Uint16Array(256);
      for (i = 0; i < 256; i++) {
        var r = i;
        for (var k = 0; k < 8; k++) r = (r & 1) ? (r >>> 1) ^ 0xa001 : r >>> 1;
        crcTable[i] = r;
      }
    }
    var crc = 0;
    for (i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return crc;
  }

  // ------------------------------------------------------------------ write

  // A name a level-0 header can hold on any system: plain printable
  // characters, no folders.
  function safeName(filename) {
    var name = String(filename === undefined || filename === null ? '' : filename);
    var out = '';
    for (var i = 0; i < name.length; i++) {
      var c = name.charCodeAt(i);
      out += (c < 0x20 || c > 0x7e || c === 0x2f || c === 0x5c || c === 0x3a) ? '_' : name.charAt(i);
    }
    if (out.length > LONGEST_NAME) out = out.slice(0, LONGEST_NAME);
    return out || 'file';
  }

  // An archive of one member: body is the data as stored in the archive,
  // size and crc are those of the data before packing.
  function wrap(method, filename, body, size, crc) {
    var name = safeName(filename);
    var headerSize = 22 + name.length;            // counted from the method field
    var out = new Uint8Array(2 + headerSize + body.length + 1);
    var at = 2;
    var put = function (v) { out[at++] = v & 0xff; };
    var put32 = function (v) { put(v); put(v >>> 8); put(v >>> 16); put(v >>> 24); };
    method.split('').forEach(function (ch) { put(ch.charCodeAt(0)); });
    put32(body.length);                           // size as stored
    put32(size);                                  // size when unpacked
    // Date and time: always 1 January 1980, 00:00, so that the same song
    // always gives the same file and nothing about the user's PC is recorded.
    put(0); put(0); put(0x21); put(0x00);
    put(0x20);                                    // attribute: an ordinary file
    put(0);                                       // header level 0
    put(name.length);
    for (var i = 0; i < name.length; i++) put(name.charCodeAt(i));
    put(crc); put(crc >>> 8);
    out[0] = headerSize;
    var sum = 0;
    for (i = 2; i < 2 + headerSize; i++) sum += out[i];
    out[1] = sum & 0xff;
    out.set(body, at);
    // The byte after the last member is 0: the end of the archive.
    return out;
  }

  function asBytes(data) {
    return data instanceof Uint8Array ? data : new Uint8Array(data || []);
  }

  function wrapLh0(filename, data) {
    var body = asBytes(data);
    return wrap('-lh0-', filename, body, body.length, crc16(body));
  }

  function wrapLh5(filename, data) {
    var body = asBytes(data);
    return wrap('-lh5-', filename, packLh5(body), body.length, crc16(body));
  }

  // ------------------------------------------------------------------ write: -lh5-
  //
  // The data becomes a list of codes: a byte as it is, or "the same as the
  // n bytes that began d bytes back" (3 to 256 bytes, up to 8,192 back).
  // The codes are written in blocks; each block starts with the tables of
  // code lengths its codes are written with, shortest codes for the
  // commonest values. The layout is set out in docs/04-file-formats.md.

  function BitWriter() { this.bytes = []; this.hold = 0; this.count = 0; }
  BitWriter.prototype.put = function (value, n) {
    for (var i = n - 1; i >= 0; i--) {
      this.hold = (this.hold << 1) | ((value >>> i) & 1);
      if (++this.count === 8) { this.bytes.push(this.hold); this.hold = 0; this.count = 0; }
    }
  };
  BitWriter.prototype.finish = function () {
    if (this.count) this.bytes.push((this.hold << (8 - this.count)) & 0xff);
    return Uint8Array.from(this.bytes);
  };

  // Code lengths for the given counts, none longer than 16 bits: the two
  // rarest are joined, again and again, and every value under a join gets
  // one bit longer. Equal counts are taken in the order they were made, so
  // the result does not depend on how the browser sorts.
  function codeLengths(counts) {
    var freq = Array.prototype.slice.call(counts);
    var byCount = function (a, b) { return a.f - b.f || a.made - b.made; };
    for (;;) {
      var lengths = [];
      var nodes = [];
      var s;
      for (s = 0; s < freq.length; s++) {
        lengths.push(0);
        if (freq[s] > 0) nodes.push({ f: freq[s], symbols: [s], made: s });
      }
      if (nodes.length === 1) { lengths[nodes[0].symbols[0]] = 1; return lengths; }
      var made = freq.length;
      while (nodes.length > 1) {
        nodes.sort(byCount);
        var a = nodes.shift();
        var b = nodes.shift();
        for (s = 0; s < a.symbols.length; s++) lengths[a.symbols[s]] += 1;
        for (s = 0; s < b.symbols.length; s++) lengths[b.symbols[s]] += 1;
        nodes.push({ f: a.f + b.f, symbols: a.symbols.concat(b.symbols), made: made++ });
      }
      var longest = 0;
      for (s = 0; s < lengths.length; s++) if (lengths[s] > longest) longest = lengths[s];
      if (longest <= LONGEST_CODE) return lengths;
      // Too long a code: make the counts more alike and try again.
      for (s = 0; s < freq.length; s++) freq[s] = freq[s] ? (freq[s] + 1) >> 1 : 0;
    }
  }

  // The codes themselves: in order of length, then of value, counting up.
  function codesFor(lengths) {
    var codes = [];
    var s;
    for (s = 0; s < lengths.length; s++) codes.push(0);
    var code = 0;
    for (var len = 1; len <= LONGEST_CODE; len++) {
      for (s = 0; s < lengths.length; s++) if (lengths[s] === len) codes[s] = code++;
      code <<= 1;
    }
    return codes;
  }

  function inUse(counts) {
    var list = [];
    for (var i = 0; i < counts.length; i++) if (counts[i]) list.push(i);
    return list;
  }

  // The data as a list of codes: a byte value (0 to 255) as it is, or a
  // match held as 256 + its length - 3 with its distance in a second list
  // (0 = the byte before). The longest match among the 64 most recent
  // places the next three bytes were seen.
  var MOST_TRIES = 64;
  // start: the first place coded (the places before it are the dictionary,
  // only searched).
  function findMatches(data, start) {
    var symbols = [];
    var distances = [];
    var heads = {};
    var add = function (i) {
      if (i + 2 >= data.length) return;
      var key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      if (heads[key]) heads[key].push(i);
      else heads[key] = [i];
    };
    var first = start || 0;
    for (var q = 0; q < first; q++) add(q);
    var i = first;
    while (i < data.length) {
      var best = 0;
      var from = 0;
      if (i + 2 < data.length) {
        var list = heads[(data[i] << 16) | (data[i + 1] << 8) | data[i + 2]];
        if (list) {
          for (var k = list.length - 1, tries = 0; k >= 0 && tries < MOST_TRIES; k--, tries++) {
            var j = list[k];
            if (i - j > WINDOW) break;
            var n = 0;
            while (n < LONGEST_MATCH && i + n < data.length && data[j + n] === data[i + n]) n += 1;
            if (n > best) { best = n; from = j; }
          }
        }
      }
      if (best >= THRESHOLD) {
        symbols.push(256 + best - THRESHOLD);
        distances.push(i - from - 1);
        for (var m = 0; m < best; m++) add(i + m);
        i += best;
      } else {
        symbols.push(data[i]);
        distances.push(0);
        add(i);
        i += 1;
      }
    }
    return { symbols: symbols, distances: distances };
  }

  // A distance is written as the number of bits it has, as a code, and
  // then its bits below the top one.
  function distanceBits(d) { return d === 0 ? 0 : 32 - Math.clz32(d); }

  // Writes a set of code lengths the way the length alphabet and the
  // distance codes are stored. -> true if only one value is in use (it
  // then takes no bits at all where it is used)
  function putSmallLengths(w, lengths, countBits, zeroRunAfter) {
    var used = inUse(lengths);
    if (used.length <= 1) { w.put(0, countBits); w.put(used.length ? used[0] : 0, countBits); return true; }
    var n = lengths.length;
    while (lengths[n - 1] === 0) n -= 1;
    w.put(n, countBits);
    var i = 0;
    while (i < n) {
      var len = lengths[i++];
      if (len < 7) w.put(len, 3);
      else { w.put(7, 3); for (var k = 7; k < len; k++) w.put(1, 1); w.put(0, 1); }
      if (i === zeroRunAfter) {
        var run = 0;
        while (run < 3 && i + run < lengths.length && lengths[i + run] === 0) run += 1;
        w.put(run, 2);
        i += run;
      }
    }
    return false;
  }

  // options are for testing the reader with forms the best packing does
  // not produce: { blockCodes: codes in a block (16,384 unless given),
  // lengthAlphabet: 19 code lengths to use for the length alphabet }, and
  // dictionary (above).
  function packLh5(input, options) {
    var data = asBytes(input);
    var o = options || {};
    var blockCodes = o.blockCodes >= 1 && o.blockCodes <= 65535 ? Math.floor(o.blockCodes) : 16384;
    var dict = o.dictionary ? asBytes(o.dictionary) : null;
    var found;
    if (dict && dict.length) {
      var all = new Uint8Array(dict.length + data.length);
      all.set(dict, 0);
      all.set(data, dict.length);
      found = findMatches(all, dict.length);
    } else {
      found = findMatches(data);
    }
    var w = new BitWriter();
    var i;
    for (var start = 0; start < found.symbols.length; start += blockCodes) {
      var end = Math.min(found.symbols.length, start + blockCodes);
      w.put(end - start, 16);

      var mainCount = [];
      var distCount = [];
      for (i = 0; i < CODES; i++) mainCount.push(0);
      for (i = 0; i < DISTANCE_CODES; i++) distCount.push(0);
      for (i = start; i < end; i++) {
        mainCount[found.symbols[i]] += 1;
        if (found.symbols[i] >= 256) distCount[distanceBits(found.distances[i])] += 1;
      }
      var mainUsed = inUse(mainCount);
      var mainSingle = mainUsed.length === 1;
      var mainLengths = codeLengths(mainCount);
      var mainCodes = codesFor(mainLengths);

      if (mainSingle) {
        // One value only: no length alphabet needed, and no bits per code.
        w.put(0, LENGTH_COUNT_BITS); w.put(0, LENGTH_COUNT_BITS);
        w.put(0, CODE_COUNT_BITS); w.put(mainUsed[0], CODE_COUNT_BITS);
      } else {
        // The main code lengths, as values of the length alphabet: 0 = one
        // zero length, 1 = 3 to 18 of them, 2 = 20 to 531, 3 and up = a
        // length of that value less 2.
        var n = CODES;
        while (mainLengths[n - 1] === 0) n -= 1;
        var items = [];
        for (i = 0; i < n;) {
          if (mainLengths[i] !== 0) { items.push({ s: mainLengths[i] + 2, bits: 0, extra: 0 }); i += 1; continue; }
          var run = 0;
          while (i + run < n && mainLengths[i + run] === 0) run += 1;
          i += run;
          while (run > 0) {
            if (run >= 20) { var take = Math.min(run, 531); items.push({ s: 2, extra: take - 20, bits: CODE_COUNT_BITS }); run -= take; }
            else if (run === 19) { items.push({ s: 0, bits: 0, extra: 0 }); run -= 1; }
            else if (run >= 3) { items.push({ s: 1, extra: run - 3, bits: 4 }); run = 0; }
            else { items.push({ s: 0, bits: 0, extra: 0 }); run -= 1; }
          }
        }
        var count = [];
        for (i = 0; i < LENGTH_CODES; i++) count.push(0);
        for (i = 0; i < items.length; i++) count[items[i].s] += 1;
        var lengths = o.lengthAlphabet || codeLengths(count);
        var single = putSmallLengths(w, lengths, LENGTH_COUNT_BITS, 3);
        var codes = codesFor(lengths);
        w.put(n, CODE_COUNT_BITS);
        for (i = 0; i < items.length; i++) {
          if (!single) w.put(codes[items[i].s], lengths[items[i].s]);
          if (items[i].bits) w.put(items[i].extra, items[i].bits);
        }
      }

      var distLengths = codeLengths(distCount);
      var distSingle = putSmallLengths(w, distLengths, DISTANCE_COUNT_BITS, -1);
      var distCodes = codesFor(distLengths);

      for (i = start; i < end; i++) {
        var symbol = found.symbols[i];
        if (!mainSingle) w.put(mainCodes[symbol], mainLengths[symbol]);
        if (symbol >= 256) {
          var d = found.distances[i];
          var bits = distanceBits(d);
          if (!distSingle) w.put(distCodes[bits], distLengths[bits]);
          if (bits > 1) w.put(d - (1 << (bits - 1)), bits - 1);
        }
      }
    }
    return w.finish();
  }

  // ------------------------------------------------------------------ read: headers

  function methodOf(b, at) {
    return String.fromCharCode(b[at + 2], b[at + 3], b[at + 4], b[at + 5], b[at + 6]);
  }

  function isLha(bytes) {
    if (!bytes || typeof bytes.length !== 'number' || typeof bytes === 'string' || bytes.length < 21) return false;
    var m = methodOf(bytes, 0);
    return /^-l[hz][0-9a-z]-$/.test(m) && bytes[20] <= 2;
  }

  function word(b, at) { return b[at] | (b[at + 1] << 8); }
  function dword(b, at) { return (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0; }

  function text(b, from, to) {
    var s = '';
    for (var i = from; i < to; i++) s += String.fromCharCode(b[i]);
    return s;
  }

  // The file's own name, without any folder it was stored under.
  function baseName(name) {
    var parts = name.split(/[\\/\xff]/);
    return parts[parts.length - 1];
  }

  // Reads the header at the start of b.
  // -> { method, level, packedSize, size, crc, filename, dataAt } or { error }
  function readHeader(b) {
    var level = b[20];
    var h = { method: methodOf(b, 0), level: level, packedSize: dword(b, 7), size: dword(b, 11), crc: 0, filename: '', dataAt: 0 };
    var cut = { error: 'The archive ends in the middle of its header.' };
    var next, at, end, sum, i;

    // Extra headers (levels 1 and 2): each is a type byte, its data and the
    // size of the one after it; that size counts all three parts.
    var readExtras = function (first, from) {
      var size = first;
      var pos = from;
      var total = 0;
      while (size !== 0) {
        if (size < 3 || pos + size > b.length) return -1;
        var type = b[pos];
        if (type === 0x01) h.filename = text(b, pos + 1, pos + size - 2);
        total += size;
        pos += size;
        size = word(b, pos - 2);
      }
      h.dataAt = pos;
      return total;
    };

    if (level === 0 || level === 1) {
      end = 2 + b[0];                             // the first byte counts from the method field
      if (b[0] < 22 || end > b.length) return cut;
      sum = 0;
      for (i = 2; i < end; i++) sum += b[i];
      if ((sum & 0xff) !== b[1]) return { error: 'The archive\'s header is damaged (its check value does not match).' };
      var nameLength = b[21];
      at = 22 + nameLength;
      if (at + 2 > end) return cut;
      h.filename = text(b, 22, at);
      h.crc = word(b, at);
      if (level === 0) {
        h.dataAt = end;
      } else {
        // Level 1: the last two bytes of the header give the size of the
        // first extra header, and the stored size counts the extras too.
        if (at + 5 > end) return cut;
        next = word(b, end - 2);
        var extras = readExtras(next, end);
        if (extras < 0 || extras > h.packedSize) return cut;
        h.packedSize -= extras;
      }
    } else if (level === 2) {
      // Level 2: the first two bytes are the size of the whole header.
      end = word(b, 0);
      if (end < 26 || end > b.length) return cut;
      h.crc = word(b, 21);
      next = word(b, 24);
      if (readExtras(next, 26) < 0 || h.dataAt > end) return cut;
      h.dataAt = end;
    } else {
      return { error: 'The archive uses a header form the app does not read (level ' + level + ').' };
    }
    h.filename = baseName(h.filename);
    return h;
  }

  // ------------------------------------------------------------------ read: -lh5-

  // Reads bits from the most significant end of each byte. Past the end of
  // the data it gives zeros and counts how far it went.
  function BitReader(bytes, from, to) {
    this.b = bytes;
    this.at = from;
    this.end = to;
    this.hold = 0;
    this.count = 0;
    this.over = 0;
  }
  BitReader.prototype.bit = function () {
    if (this.count === 0) {
      if (this.at < this.end) this.hold = this.b[this.at++];
      else { this.hold = 0; this.over += 1; }
      this.count = 8;
    }
    this.count -= 1;
    return (this.hold >> this.count) & 1;
  };
  BitReader.prototype.bits = function (n) {
    var v = 0;
    for (var i = 0; i < n; i++) v = (v << 1) | this.bit();
    return v;
  };

  // A set of codes from their lengths. Codes are given out in order of
  // length, and within a length in order of symbol, counting up from 0.
  // -> { single } when one symbol stands for everything (no bits read),
  //    or { counts, symbols } for reading a code a bit at a time,
  //    or null if the lengths do not make a usable set.
  function makeCodes(lengths, n) {
    var counts = new Uint16Array(LONGEST_CODE + 1);
    var i, used = 0;
    for (i = 0; i < n; i++) {
      if (lengths[i] > LONGEST_CODE) return null;
      if (lengths[i]) { counts[lengths[i]] += 1; used += 1; }
    }
    if (used === 0) return null;
    // More codes than the lengths leave room for cannot be told apart.
    var room = 1;
    for (i = 1; i <= LONGEST_CODE; i++) {
      room = room * 2 - counts[i];
      if (room < 0) return null;
    }
    var starts = new Uint16Array(LONGEST_CODE + 2);
    for (i = 1; i <= LONGEST_CODE; i++) starts[i + 1] = starts[i] + counts[i];
    var symbols = new Uint16Array(used);
    var fill = starts.slice();
    for (i = 0; i < n; i++) if (lengths[i]) symbols[fill[lengths[i]]++] = i;
    return { counts: counts, symbols: symbols };
  }

  // Reads one symbol. -> the symbol, or -1 if the bits match no code.
  function readSymbol(codes, reader) {
    if (codes.single !== undefined) return codes.single;
    var code = 0;
    var first = 0;
    var index = 0;
    for (var len = 1; len <= LONGEST_CODE; len++) {
      code |= reader.bit();
      var count = codes.counts[len];
      if (code - first < count) return codes.symbols[index + (code - first)];
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    return -1;
  }

  // The code lengths for the length alphabet and for the distances are
  // stored the same way: a count, then each length in 3 bits, where 7 means
  // "7 or more" and is followed by one 1 bit for each step above 7 and a 0.
  // In the length alphabet only, after the third length comes a 2-bit count
  // of lengths that are zero and left out.
  function readSmallCodes(reader, symbolCount, countBits, zeroRunAfter) {
    var n = reader.bits(countBits);
    if (n === 0) return { single: reader.bits(countBits) };
    if (n > symbolCount) return null;
    var lengths = new Uint8Array(symbolCount);
    var i = 0;
    while (i < n) {
      var len = reader.bits(3);
      if (len === 7) {
        while (reader.bit() === 1) {
          len += 1;
          if (len > LONGEST_CODE) return null;
        }
      }
      lengths[i++] = len;
      if (i === zeroRunAfter) {
        var skip = reader.bits(2);
        while (skip-- > 0 && i < symbolCount) lengths[i++] = 0;
      }
    }
    return makeCodes(lengths, symbolCount);
  }

  // The codes for literal bytes and match lengths. Their lengths are
  // themselves written with the length alphabet: 0 = one zero length,
  // 1 = 3 to 18 zero lengths (4 bits follow), 2 = 20 to 531 zero lengths
  // (9 bits follow), 3 and up = a length of that value less 2.
  function readMainCodes(reader, lengthCodes) {
    var n = reader.bits(CODE_COUNT_BITS);
    if (n === 0) return { single: reader.bits(CODE_COUNT_BITS) };
    if (n > CODES) return null;
    var lengths = new Uint8Array(CODES);
    var i = 0;
    while (i < n) {
      var c = readSymbol(lengthCodes, reader);
      if (c < 0) return null;
      if (c <= 2) {
        var run = c === 0 ? 1 : (c === 1 ? reader.bits(4) + 3 : reader.bits(CODE_COUNT_BITS) + 20);
        if (i + run > CODES) return null;
        i += run;                                 // those lengths stay zero
      } else {
        lengths[i++] = c - 2;
      }
    }
    return makeCodes(lengths, CODES);
  }

  // -> { data, ranOut } or { error }
  function unpackLh5(b, from, to, size, prefix) {
    var damaged = { error: 'The compressed data in the archive is damaged.' };
    var pre = prefix ? asBytes(prefix) : null;
    var start = pre ? pre.length : 0;
    var out = new Uint8Array(start + size);
    if (pre) out.set(pre, 0);
    var reader = new BitReader(b, from, to);
    var pos = start;
    size += start;
    while (pos < size) {
      // A block: how many codes it holds, then the three sets of codes.
      var left = reader.bits(16);
      // CHOICE: a count of 0 is read as 65,536, which is what counting down
      // through zero in 16 bits gives. No file seen so far uses it.
      if (left === 0) left = 65536;
      var lengthCodes = readSmallCodes(reader, LENGTH_CODES, LENGTH_COUNT_BITS, 3);
      if (!lengthCodes) return damaged;
      var mainCodes = readMainCodes(reader, lengthCodes);
      if (!mainCodes) return damaged;
      var distanceCodes = readSmallCodes(reader, DISTANCE_CODES, DISTANCE_COUNT_BITS, -1);
      if (!distanceCodes) return damaged;
      if (mainCodes.single !== undefined && mainCodes.single >= CODES) return damaged;
      if (distanceCodes.single !== undefined && distanceCodes.single >= DISTANCE_CODES) return damaged;

      while (left-- > 0 && pos < size) {
        var c = readSymbol(mainCodes, reader);
        if (c < 0) return damaged;
        if (c < 256) {
          out[pos++] = c;
        } else {
          var length = c - 256 + THRESHOLD;
          var d = readSymbol(distanceCodes, reader);
          if (d < 0) return damaged;
          // The distance code is the number of bits in the distance: the
          // top bit is implied and the rest follow.
          if (d > 1) d = (1 << (d - 1)) + reader.bits(d - 1);
          var src = pos - d - 1;
          for (var k = 0; k < length && pos < size; k++, src++) {
            // Before the start of the data the window holds spaces.
            out[pos++] = src < 0 ? 0x20 : out[src];
          }
        }
      }
    }
    // ranOut: bytes were needed past the end of the data. Sound data never
    // needs any, so the caller's check value will not match.
    return { data: start ? out.subarray(start) : out, ranOut: reader.over > 0 };
  }

  // ------------------------------------------------------------------ read

  function unwrapLha(input) {
    var b = input instanceof Uint8Array ? input : (input && typeof input.length === 'number' && typeof input !== 'string' ? new Uint8Array(input) : null);
    if (!b || !isLha(b)) return { ok: false, error: 'The file is not an LHA archive.' };

    var h = readHeader(b);
    if (h.error) return { ok: false, error: h.error };
    if (h.method === '-lhd-') return { ok: false, error: 'The archive holds a folder, not a file.' };
    if (h.method !== '-lh0-' && h.method !== '-lh5-') {
      return { ok: false, error: 'The archive is packed with a method the app does not read (' + h.method + ').' };
    }
    var end = h.dataAt + h.packedSize;
    if (end > b.length) return { ok: false, error: 'The archive is cut short: part of the file inside it is missing.' };
    if (h.size > MOST_BYTES || h.size > Math.max(1, h.packedSize) * MOST_GROWTH) {
      return { ok: false, error: 'The archive\'s header is damaged (the size it gives cannot be right).' };
    }

    var data;
    var ranOut = false;
    if (h.method === '-lh0-') {
      if (h.size !== h.packedSize) return { ok: false, error: 'The archive\'s header is damaged (the size it gives cannot be right).' };
      data = b.slice(h.dataAt, end);
    } else {
      var r = unpackLh5(b, h.dataAt, end, h.size);
      if (r.error) return { ok: false, error: r.error };
      data = r.data;
      ranOut = r.ranOut;
    }
    if (crc16(data) !== h.crc) {
      if (ranOut) return { ok: false, error: 'The compressed data in the archive ends too soon.' };
      return { ok: false, error: 'The file inside the archive is damaged (its check value does not match).' };
    }

    var warnings = [];
    // After the member comes either the end of the archive (a 0 byte, or
    // nothing) or another member.
    if (end < b.length && b[end] !== 0 && isLha(b.subarray(end))) {
      warnings.push('The archive holds more than one file; only the first, "' + h.filename + '", was read.');
    }
    return { ok: true, filename: h.filename, data: data, method: h.method, level: h.level, warnings: warnings };
  }

  formats.isLha = isLha;
  formats.wrapLh0 = wrapLh0;
  formats.wrapLh5 = wrapLh5;
  formats.packLh5 = packLh5;
  formats.unpackLh5 = unpackLh5;
  formats.unwrapLha = unwrapLha;
  formats.crc16 = crc16;
})();
