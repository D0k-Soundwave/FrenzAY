// SPDX-License-Identifier: GPL-3.0-or-later
// The .xay file, version 2.0 (FMT-042, FMT-016; foundation.md 2.3; ADR-0038):
// a .xay holds every song detail. After the family's head (ay-family.js)
// and its machine byte, the file holds the one complete player's song data
// unchanged (exactly as Song data only gives it: a program loads it as it
// is, EXP-044), then the song section: everything the project file holds
// of the song (core.writeProject's song: Simple's parts, the palette, the
// kits, labels, names, title, author, comment, key, scale lock, time
// signature, rows a beat, tempo, positions as written, chips, events,
// effects and the rest), in the column form below, packed by the app's own
// LHA packer (lha.js) with the version's fixed reference in its window
// (xay-reference.js). Reopened, it is the same song in every view.
//
// The file (all numbers low byte first):
//   0  3  the member's letter, 'A', 'Y' (X for the Spectrum family)
//   3  1  the version, #20 (2.0)
//   4  1  the file layout byte, #08: bit 3, the machine byte follows
//   5  1  the machine byte: which member machine the song data was made
//         for, its place in the member's machine list (ay-family.js
//         members; X: 0 the 128K, 1 the Pentagon). It never locks the file
//         to that machine (FMT-042)
//   6  3  n, the length of the song data
//   9  n  the one player's song data
//   9+n 3 u, the length of the song section's column form unpacked
//  12+n 2 the column form's check value (formats.crc16, LHA's)
//  14+n   the column form packed (-lh5-, the reference in the window), to
//         the end of the file
//
// The column form: any JSON value, exact both ways (every key, its order,
// every array place). It knows no song field, so a field added to the song
// later goes through unchanged. A string table, a table of object shapes
// (key lists in order), then streams: every place in the value (its key
// path, array places folded) writes its tags and values to streams of its
// own, laid end to end in the order first used. Arrays of objects of one
// shape are written by column, whole-number columns as differences;
// arrays at least half empty (cell rows) as gaps and values.
//
//   writeXay(song, { target })  -> { ok, bytes, notes, machine, data,
//                                    section } or a refusal (the game
//                                    build's, as Song data only refuses)
//   readXayFile(bytes)          -> { ok: true, song, machine, version,
//                                    layout, data } or { ok: false, error }
//                                    (needsFeatureCode where readProject
//                                    says so); never throws
//   songSection.encode(value)   -> the column form (Uint8Array)
//   songSection.decode(bytes)   -> the value; throws on damaged bytes
//   songSection.pack(song)      -> the section's bytes (length, check, packed)
//   songSection.unpack(b, from) -> { ok, value } or { ok: false, error }
//
// Pure: no page. Loaded with the exporters, after game.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var VERSION = 0x20;
  var LAYOUT = 0x08;
  // The fixed part before the song data, and the section's own head.
  var FIXED = 9;
  var SECTION_HEAD = 5;

  // ------------------------------------------------------------ the column form
  var T = { NULL: 0, FALSE: 1, TRUE: 2, INT: 3, FLOAT: 4, STR: 5, ARR: 6, OBJ: 7, TABLE: 8, SPARSE: 9 };
  // Tags 16 to 255 are the whole numbers -16 to 223 themselves.
  var SMALL = 16;
  var SMALL_MIN = -16;
  var SMALL_MAX = 255 - SMALL + SMALL_MIN;
  // The most places an array may say it has (a damaged count is refused).
  var MOST_PLACES = 1 << 24;

  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  // A whole number the column form writes as one: any safe integer but -0
  // (kept as a float, so it comes back as -0), by the shared check.
  function wholeNumber(v) { return App.core.small.isInt(v, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) && !Object.is(v, -0); }
  function zig(n) { return n >= 0 ? n * 2 : -n * 2 - 1; }
  function unzig(z) { return z % 2 === 0 ? z / 2 : -(z + 1) / 2; }
  function putNum(arr, n) {
    while (n >= 128) { arr.push((n % 128) | 128); n = Math.floor(n / 128); }
    arr.push(n);
  }
  function sigOf(keys) { return keys.join('\u0000'); }

  function encode(root) {
    var streams = [];
    var byName = new Map();
    var S = function (name) {
      var s = byName.get(name);
      if (!s) { s = []; byName.set(name, s); streams.push(s); }
      return s;
    };
    var strings = new Map();
    var strList = [];
    var shapes = new Map();
    var shapeList = [];
    var str = function (s) {
      if (!strings.has(s)) { strings.set(s, strList.length); strList.push(s); }
      return strings.get(s);
    };
    var shape = function (keys) {
      var k = sigOf(keys);
      if (!shapes.has(k)) { shapes.set(k, shapeList.length); shapeList.push(keys.map(str)); }
      return shapes.get(k);
    };
    var f64 = new DataView(new ArrayBuffer(8));
    function value(v, path) {
      var t = S(path + '#t');
      var d = S(path);
      if (v === null || v === undefined) t.push(T.NULL);
      else if (v === false) t.push(T.FALSE);
      else if (v === true) t.push(T.TRUE);
      else if (typeof v === 'number') {
        if (wholeNumber(v) && v >= SMALL_MIN && v <= SMALL_MAX) t.push(v - SMALL_MIN + SMALL);
        else if (wholeNumber(v)) { t.push(T.INT); putNum(d, zig(v)); }
        else { t.push(T.FLOAT); f64.setFloat64(0, v, true); for (var b = 0; b < 8; b++) d.push(f64.getUint8(b)); }
      } else if (typeof v === 'string') { t.push(T.STR); putNum(d, str(v)); }
      else if (Array.isArray(v)) array(v, path, t);
      else {
        var keys = Object.keys(v);
        t.push(T.OBJ);
        putNum(t, shape(keys));
        for (var i = 0; i < keys.length; i++) value(v[keys[i]], path + '.' + keys[i]);
      }
    }
    function array(a, path, t) {
      var n = a.length;
      var el = path + '[]';
      if (n >= 2 && a.every(isObj)) {
        var keys = Object.keys(a[0]);
        var sig = sigOf(keys);
        if (a.every(function (o) { return sigOf(Object.keys(o)) === sig; })) {
          t.push(T.TABLE);
          putNum(t, n);
          putNum(t, shape(keys));
          keys.forEach(function (k) {
            var col = a.map(function (o) { return o[k]; });
            var p = el + '.' + k;
            if (col.every(wholeNumber)) {
              t.push(1);
              var dd = S(p + '#d');
              var prev = 0;
              col.forEach(function (x) { putNum(dd, zig(x - prev)); prev = x; });
            } else {
              t.push(0);
              col.forEach(function (x) { value(x, p); });
            }
          });
          return;
        }
      }
      var empty = a.filter(function (x) { return x === null; }).length;
      if (n >= 4 && empty * 2 >= n) {
        t.push(T.SPARSE);
        putNum(t, n);
        putNum(t, n - empty);
        var g = S(el + '#gap');
        var last = -1;
        a.forEach(function (x, i) { if (x !== null) { putNum(g, i - last - 1); last = i; value(x, el); } });
        return;
      }
      t.push(T.ARR);
      putNum(t, n);
      a.forEach(function (x) { value(x, el); });
    }
    value(root, '');
    var head = [];
    var utf = new TextEncoder();
    putNum(head, strList.length);
    strList.forEach(function (s) {
      var b = utf.encode(s);
      putNum(head, b.length);
      for (var i = 0; i < b.length; i++) head.push(b[i]);
    });
    putNum(head, shapeList.length);
    shapeList.forEach(function (keys) { putNum(head, keys.length); keys.forEach(function (k) { putNum(head, k); }); });
    putNum(head, streams.length);
    streams.forEach(function (s) { putNum(head, s.length); });
    var total = head.length;
    streams.forEach(function (s) { total += s.length; });
    var out = new Uint8Array(total);
    out.set(head, 0);
    var at = head.length;
    streams.forEach(function (s) { out.set(s, at); at += s.length; });
    return out;
  }

  function damaged() { throw new RangeError('The song section is damaged.'); }

  function decode(bytes) {
    var b = bytes;
    var p = 0;
    var num = function (s) {
      var n = 0;
      var m = 1;
      for (;;) {
        if (s.q >= s.end) damaged();
        var x = b[s.q++];
        n += (x & 127) * m;
        if (x < 128) return n;
        m *= 128;
        if (m > Number.MAX_SAFE_INTEGER) damaged();
      }
    };
    var top = { q: 0, end: b.length };
    var headNum = function () { top.q = p; var n = num(top); p = top.q; return n; };
    var utf = new TextDecoder('utf-8', { fatal: true });
    var strList = [];
    var i;
    var count = headNum();
    for (i = 0; i < count; i++) {
      var len = headNum();
      if (p + len > b.length) damaged();
      strList.push(utf.decode(b.subarray(p, p + len)));
      p += len;
    }
    var shapeList = [];
    count = headNum();
    for (i = 0; i < count; i++) {
      var keys = [];
      for (var j = headNum(); j > 0; j--) {
        var k = headNum();
        if (k >= strList.length) damaged();
        keys.push(strList[k]);
      }
      shapeList.push(keys);
    }
    var lengths = [];
    count = headNum();
    for (i = 0; i < count; i++) lengths.push(headNum());
    var at = p;
    var next = 0;
    var byName = new Map();
    var S = function (name) {
      var s = byName.get(name);
      if (!s) {
        if (next >= lengths.length) damaged();
        var l = lengths[next++];
        if (at + l > b.length) damaged();
        s = { q: at, end: at + l };
        byName.set(name, s);
        at += l;
      }
      return s;
    };
    var byte = function (s) { if (s.q >= s.end) damaged(); return b[s.q++]; };
    var places = function (s) { var n = num(s); if (n > MOST_PLACES) damaged(); return n; };
    var shapeOf = function (s) { var n = num(s); if (n >= shapeList.length) damaged(); return shapeList[n]; };
    var put = function (o, k, v) {
      // A key named __proto__ is kept as the song's own (as JSON.parse keeps it).
      if (k === '__proto__') Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
      else o[k] = v;
    };
    var f64 = new DataView(new ArrayBuffer(8));
    function value(path) {
      var t = S(path + '#t');
      var d = S(path);
      var tag = byte(t);
      if (tag >= SMALL) return tag - SMALL + SMALL_MIN;
      var n;
      var a;
      var el = path + '[]';
      switch (tag) {
        case T.NULL: return null;
        case T.FALSE: return false;
        case T.TRUE: return true;
        case T.INT: return unzig(num(d));
        case T.FLOAT:
          for (var x = 0; x < 8; x++) f64.setUint8(x, byte(d));
          return f64.getFloat64(0, true);
        case T.STR: {
          var si = num(d);
          if (si >= strList.length) damaged();
          return strList[si];
        }
        case T.OBJ: {
          var ks = shapeOf(t);
          var o = {};
          ks.forEach(function (k) { put(o, k, value(path + '.' + k)); });
          return o;
        }
        case T.ARR:
          n = places(t);
          a = [];
          for (var q = 0; q < n; q++) a.push(value(el));
          return a;
        case T.TABLE: {
          n = places(t);
          var cols = shapeOf(t);
          a = [];
          for (var r = 0; r < n; r++) a.push({});
          cols.forEach(function (k) {
            var mode = byte(t);
            var pk = el + '.' + k;
            var c;
            if (mode === 1) {
              var dd = S(pk + '#d');
              var prev = 0;
              for (c = 0; c < n; c++) { prev += unzig(num(dd)); put(a[c], k, prev); }
            } else if (mode === 0) {
              for (c = 0; c < n; c++) put(a[c], k, value(pk));
            } else damaged();
          });
          return a;
        }
        case T.SPARSE: {
          n = places(t);
          var filled = places(t);
          if (filled > n) damaged();
          var g = S(el + '#gap');
          a = new Array(n).fill(null);
          var w = -1;
          for (var f = 0; f < filled; f++) {
            w += num(g) + 1;
            if (w >= n) damaged();
            a[w] = value(el);
          }
          return a;
        }
        default: return damaged();
      }
    }
    return value('');
  }

  // ------------------------------------------------------------ the song section
  function reference() {
    var r = formats.xayReference && formats.xayReference[VERSION];
    if (!r) throw new Error('the .xay reference of version 2.0 is not loaded');
    return r.bytes;
  }
  function put24(out, at, n) { out[at] = n & 0xff; out[at + 1] = (n >>> 8) & 0xff; out[at + 2] = (n >>> 16) & 0xff; }
  function get24(b, at) { return b[at] | (b[at + 1] << 8) | (b[at + 2] << 16); }

  // The song as the project file saves it, or a refusal.
  function savedSong(song) {
    var w = App.core.writeProject(song);
    if (!w.ok) return w;
    return { ok: true, song: JSON.parse(w.text).song };
  }
  function pack(saved) {
    var form = encode(saved);
    if (form.length > 0xffffff) throw new RangeError('the song section is too large');
    var packed = formats.packLh5(form, { dictionary: reference() });
    var crc = formats.crc16(form);
    var out = new Uint8Array(SECTION_HEAD + packed.length);
    put24(out, 0, form.length);
    out[3] = crc & 0xff;
    out[4] = (crc >>> 8) & 0xff;
    out.set(packed, SECTION_HEAD);
    return out;
  }
  function unpack(b, from) {
    var bad = { ok: false, error: 'The song in the .xay file is damaged.' };
    if (from + SECTION_HEAD > b.length) return bad;
    var size = get24(b, from);
    var crc = b[from + 3] | (b[from + 4] << 8);
    var r = formats.unpackLh5(b, from + SECTION_HEAD, b.length, size, reference());
    if (r.error || r.ranOut || formats.crc16(r.data) !== crc) return bad;
    try {
      return { ok: true, value: decode(r.data) };
    } catch {
      return bad;
    }
  }

  // ------------------------------------------------------------ the file
  function machineByte(machine) {
    var fam = formats.ayFamily;
    var letter = fam.letterOf(machine);
    var row = App.core.machines.machine(machine);
    var id = row && row.as ? row.as : machine;
    var list = fam.members(letter).map(function (p) { return p.machine; });
    return list.indexOf(id);
  }

  function writeXay(song, options) {
    var o = options || {};
    var target = o.target || song.target.machine;
    var fam = formats.ayFamily;
    if (!fam.letterOf(target)) return formats.machineRefusal ? formats.machineRefusal() : { ok: false, error: 'No .xay is made for this machine.' };
    var saved = savedSong(song);
    if (!saved.ok) return saved;
    // The one player's song data, as Song data only gives it (the files that
    // loop for ever hold the song to its loop end).
    var built = formats.buildGame(App.core.loopCut(song), { target: target, what: 'data' });
    if (!built.ok) return built;
    var data = built.data;
    if (data.length > 0xffffff) return { ok: false, id: 'export.game.past-end', values: {} };
    var section = pack(saved.song);
    var head = fam.head(target, VERSION, LAYOUT);
    var bytes = new Uint8Array(FIXED + data.length + section.length);
    bytes.set(head, 0);
    bytes[5] = machineByte(target);
    put24(bytes, 6, data.length);
    bytes.set(data, FIXED);
    bytes.set(section, FIXED + data.length);
    return { ok: true, bytes: bytes, notes: [], machine: fam.members(fam.letterOf(target))[bytes[5]].machine, data: data, section: section };
  }

  function readXayFile(bytes) {
    var fam = formats.ayFamily;
    var head = fam.read(bytes);
    if (!head.ok) return head;
    if (head.version !== VERSION) return { ok: false, error: 'an .xay version this app does not read' };
    var b = bytes;
    if (b.length < FIXED) return { ok: false, error: 'The .xay file is too short.' };
    if (b[5] >= head.parts.length) return { ok: false, error: 'The .xay file names a machine this app does not know.' };
    var n = get24(b, 6);
    if (FIXED + n > b.length) return { ok: false, error: 'The .xay file is too short.' };
    var sec = unpack(b, FIXED + n);
    if (!sec.ok) return sec;
    var core = App.core;
    var r = core.readProject(JSON.stringify({ mark: core.PROJECT_MARK, version: core.PROJECT_LATEST, savedWith: '', song: sec.value }));
    if (!r.ok) return r;
    return { ok: true, song: r.song, machine: head.parts[b[5]].machine, version: head.version, layout: head.layout, data: b.subarray(FIXED, FIXED + n) };
  }

  formats.XAY_VERSION = VERSION;
  formats.songSection = Object.freeze({ encode: encode, decode: decode, pack: pack, unpack: unpack, saved: savedSong });
  formats.writeXay = writeXay;
  formats.readXayFile = readXayFile;
})();
