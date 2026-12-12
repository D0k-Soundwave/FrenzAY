// SPDX-License-Identifier: LGPL-3.0-only
// Sound Tracker Pro compiled modules (.stp): ZXTune's decoder and player,
// ported to JavaScript (FMT-022, STP part). The import into a song is ours,
// in src/formats/stp.js; this file is the port and nothing else.
//
// Ported from ZXTune by Vitamin/CAIG,
// https://github.com/vitamin-caig/zxtune, commit 2dfd3aeb38fcf5f3de4342a0385732cac71bcb32
// (4 December 2026), licensed LGPL-3.0 (LICENSES/LGPL-3.0-only.txt):
//   src/formats/chiptune/aym/soundtrackerpro.h, soundtrackerpro_detail.h,
//   soundtrackerpro_compiled.cpp (the decoder)
//   src/module/players/aym/soundtrackerpro.cpp (the player)
//   with the parts of the shared code they use: the SoundTrackerPro note table
//   (src/module/players/aym/freq_tables.cpp), the channel and chip writers
//   (aym_base_track.cpp), the area checks (src/tools/range_checker.h) and the
//   pattern and command storage (src/module/players/track_builder.h).
// Changes from the original: written in JavaScript; the module is plain data;
// a failed check throws StpFail with the check that failed; the check that
// the tables of offsets do not overlap one another is left out; the player
// writes register frames (a chip state and the registers written each frame)
// for the whole song and its loop once more.
//
//   zxtune.stpCheck(bytes)     -> true or false (the decoder's quick check)
//   zxtune.stpParse(bytes)     -> the module as the decoder reads it; throws StpFail
//   zxtune.stpPlay(module)     -> { frames: [{ regs, written, position, row }], loopFrame }
//   zxtune.STP_TABLE           -> the SoundTrackerPro note table, 96 tone periods
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var zx = formats.zxtune = formats.zxtune || {};

  var MIN_SIZE = 200;
  var MAX_SIZE = 0x2800;
  var MIN_PATTERN_SIZE = 5;
  var MAX_PATTERN_SIZE = 64;
  var MAX_PATTERNS_COUNT = 32;
  var MAX_SAMPLES_COUNT = 15;
  var MAX_ORNAMENTS_COUNT = 16;
  var HEADER_SIZE = 10;
  var ID_SIZE = 53;
  var UNDEFINED = Infinity;
  var ID = 'KSA SOFTWARE COMPILATION OF ';

  var TABLE = Object.freeze([
    0x0ef8, 0x0e10, 0x0d60, 0x0c80, 0x0bd8, 0x0b28, 0x0a88, 0x09f0, 0x0960, 0x08e0, 0x0858, 0x07e0,
    0x077c, 0x0708, 0x06b0, 0x0640, 0x05ec, 0x0594, 0x0544, 0x04f8, 0x04b0, 0x0470, 0x042c, 0x03f0,
    0x03be, 0x0384, 0x0358, 0x0320, 0x02f6, 0x02ca, 0x02a2, 0x027c, 0x0258, 0x0238, 0x0216, 0x01f8,
    0x01df, 0x01c2, 0x01ac, 0x0190, 0x017b, 0x0165, 0x0151, 0x013e, 0x012c, 0x011c, 0x010b, 0x00fc,
    0x00ef, 0x00e1, 0x00d6, 0x00c8, 0x00bd, 0x00b2, 0x00a8, 0x009f, 0x0096, 0x008e, 0x0085, 0x007e,
    0x0077, 0x0070, 0x006b, 0x0064, 0x005e, 0x0059, 0x0054, 0x004f, 0x004b, 0x0047, 0x0042, 0x003f,
    0x003b, 0x0038, 0x0035, 0x0032, 0x002f, 0x002c, 0x002a, 0x0027, 0x0025, 0x0023, 0x0021, 0x001f,
    0x001d, 0x001c, 0x001a, 0x0019, 0x0017, 0x0016, 0x0015, 0x0013, 0x0012, 0x0011, 0x0010, 0x000f
  ]);

  // Commands of a cell (the player's CmdType).
  var ENVELOPE = 0, ORNAMENT = 1, GLISS = 2;

  function StpFail(why) { this.why = why; this.message = 'STP: ' + why; }
  function need(ok, why) { if (!ok) throw new StpFail(why); }
  var s8 = function (v) { return v >= 128 ? v - 256 : v; };
  var s16 = function (v) { return v >= 32768 ? v - 65536 : v; };

  // ------------------------------------------------------------ the checks

  function header(d) {
    var w = function (i) { return d[i] | (d[i + 1] << 8); };
    return { tempo: d[0], positions: w(1), patterns: w(3), ornaments: w(5), samples: w(7), fixes: d[9] };
  }
  function hasId(d) {
    if (d.length < HEADER_SIZE + ID_SIZE) return false;
    for (var i = 0; i < ID.length; i++) if (d[HEADER_SIZE + i] !== ID.charCodeAt(i)) return false;
    return true;
  }

  function Areas() { this.at = []; }
  Areas.prototype.add = function (key, addr) {
    while (this.at.length <= key) this.at.push(UNDEFINED);
    this.at[key] = addr;
  };
  Areas.prototype.address = function (key) { return key < this.at.length ? this.at[key] : UNDEFINED; };
  Areas.prototype.size = function (key) {
    var begin = this.address(key);
    if (begin === UNDEFINED) return 0;
    var res = UNDEFINED;
    for (var i = 0; i < this.at.length; i++) {
      var cur = this.at[i];
      if (cur === UNDEFINED || cur < begin || i === key) continue;
      var size = cur - begin;
      if (res === UNDEFINED || res > size) res = size;
    }
    return res;
  };
  var A_HEADER = 0, A_IDENTIFIER = 1, A_POSITIONS = 2, A_PATTERNS = 3, A_ORNAMENTS = 4, A_SAMPLES = 5, A_END = 6;

  function matchFormat(d) {
    return d.length >= MIN_SIZE && d[0] >= 3 && d[0] <= 0x0f && d[2] <= 0x26 && d[4] <= 0x27 && d[6] <= 0x27 && d[8] <= 0x27;
  }
  function checkHeader(h) {
    var inR = function (v, lo, hi) { return v >= lo && v <= hi; };
    return inR(h.tempo, 3, 15) && inR(h.positions, HEADER_SIZE, 0x2600) && inR(h.patterns, HEADER_SIZE, 0x2700) &&
      inR(h.ornaments, HEADER_SIZE, 0x2700) && inR(h.samples, HEADER_SIZE, 0x2700);
  }
  function maxSize(h) { return h.samples + MAX_SAMPLES_COUNT * 2; }

  function fastCheck(d) {
    if (d.length < HEADER_SIZE) return false;
    var h = header(d);
    if (!checkHeader(h)) return false;
    var size = Math.min(d.length, maxSize(h));
    var a = new Areas();
    a.add(A_HEADER, 0);
    if (HEADER_SIZE + ID_SIZE <= size && hasId(d)) a.add(A_IDENTIFIER, HEADER_SIZE);
    a.add(A_POSITIONS, h.positions);
    a.add(A_PATTERNS, h.patterns);
    a.add(A_ORNAMENTS, h.ornaments);
    a.add(A_SAMPLES, h.samples);
    a.add(A_END, size);
    if (!(a.size(A_HEADER) >= HEADER_SIZE && a.size(A_END) === UNDEFINED)) return false;
    var ss = a.size(A_SAMPLES);
    if (ss === UNDEFINED || a.address(A_SAMPLES) + ss !== a.address(A_END)) return false;
    if (a.size(A_ORNAMENTS) !== MAX_ORNAMENTS_COUNT * 2) return false;
    if (h.positions + 4 > d.length) return false;
    var count = d[h.positions];
    if (!count) return false;
    var ps = a.size(A_POSITIONS);
    if (ps === UNDEFINED) return false;
    var required = 4 + (count - 1) * 2;
    if (required > ps) return false;
    return (ps - required) % 2 === 0;
  }

  function asBytes(input) { return input instanceof Uint8Array ? input : new Uint8Array(input || []); }
  function container(b) { return b.length > MAX_SIZE ? b.subarray(0, MAX_SIZE) : b; }

  function check(input) {
    var d = container(asBytes(input));
    return matchFormat(d) && fastCheck(d);
  }

  // ------------------------------------------------------------ the decoder

  function Indices(min, max) { this.min = min; this.max = max; this.set = {}; }
  Indices.prototype.insert = function (v, what) {
    need(v >= this.min && v <= this.max, what + ' ' + v + ' is outside ' + this.min + ' to ' + this.max);
    this.set[v] = true;
  };
  Indices.prototype.items = function () { return Object.keys(this.set).map(Number).sort(function (x, y) { return x - y; }); };

  function newCell() { return { enabled: undefined, note: undefined, sample: undefined, ornament: undefined, volume: undefined, commands: [] }; }
  function addOrReplace(cell, type, p1, p2) {
    cell.commands = cell.commands.filter(function (c) { return c.type !== type; });
    cell.commands.push({ type: type, p1: p1, p2: p2 });
  }

  function parse(input) {
    var total = container(asBytes(input));
    need(matchFormat(total), 'the start of the file is not an STP header');
    need(fastCheck(total), 'the areas of the file do not fit together');
    var h = header(total);
    var d = total.length > maxSize(h) ? total.subarray(0, maxSize(h)) : total;
    var limit = d.length;
    var end = 0;
    var range = function (offset, size) {
      need(offset >= 0 && offset + size <= limit, 'a part lies past the end of the file');
      end = Math.max(end, offset + size);
    };
    var peek = function (offset) { need(offset >= 0 && offset < limit, 'a byte lies past the end of the file'); return d[offset]; };
    var word = function (offset) { range(offset, 2); return d[offset] | (d[offset + 1] << 8); };

    range(0, HEADER_SIZE);
    range(HEADER_SIZE, ID_SIZE);
    var id = hasId(d);
    var title = '';
    if (id) for (var t = HEADER_SIZE + ID.length; t < HEADER_SIZE + ID_SIZE; t++) title += d[t] >= 32 && d[t] < 127 ? String.fromCharCode(d[t]) : ' ';
    title = title.trim();
    var patternAt = function (index) {
      var at = h.patterns + index * 6;
      range(at, 6);
      return [word(at), word(at + 2), word(at + 4)];
    };
    var hdrSize = HEADER_SIZE + (id ? ID_SIZE : 0);
    var firstData = patternAt(0)[0];
    if (h.fixes !== 0) need(firstData === hdrSize, 'the first pattern is not after the header');
    else need(firstData >= hdrSize, 'the first pattern is inside the header');
    var unfix = firstData - hdrSize;

    var usedPatterns = new Indices(0, MAX_PATTERNS_COUNT - 1);
    var usedSamples = new Indices(0, MAX_SAMPLES_COUNT - 1);
    var usedOrnaments = new Indices(0, MAX_ORNAMENTS_COUNT - 1);
    usedSamples.insert(0, 'sample');
    usedOrnaments.insert(0, 'ornament');

    // ---- positions
    range(h.positions, 4);
    var length = d[h.positions];
    need(length !== 0, 'the song has no positions');
    range(h.positions, 4 + (length - 1) * 2);
    var positions = [];
    for (var p = 0; p < length; p++) {
      var po = d[h.positions + 2 + p * 2];
      need(po % 6 === 0, 'a position does not name a pattern');
      positions.push({ pattern: po / 6, transposition: s8(d[h.positions + 3 + p * 2]) });
      usedPatterns.insert(po / 6, 'pattern');
    }
    var loop = peek(h.positions + 1);

    // ---- patterns
    var patterns = {};
    var hasValid = false;
    usedPatterns.items().forEach(function (index) {
      var offs = patternAt(index);
      var chans = offs.map(function (o) {
        need(o >= hdrSize + unfix, 'a pattern lies inside the header');
        return { offset: o - unfix, period: 0, counter: 0 };
      });
      var starts = chans.map(function (c) { return c.offset; });
      var lines = [];
      var size = -1;
      var li = 0;
      for (; li < MAX_PATTERN_SIZE; ++li) {
        var skip = Math.min(chans[0].counter, chans[1].counter, chans[2].counter);
        if (skip) {
          chans.forEach(function (c) { c.counter -= skip; });
          li += skip;
        }
        if (!hasLine(chans)) { size = Math.max(li, MIN_PATTERN_SIZE); break; }
        lines[li] = parseLine(chans);
      }
      if (size < 0) size = lines.length;
      chans.forEach(function (c, k) {
        if (starts[k] < limit) range(starts[k], Math.min(limit, c.offset + 1) - starts[k]);
      });
      if (li >= MIN_PATTERN_SIZE) hasValid = true;
      patterns[index] = { size: size, lines: lines };
    });
    need(hasValid, 'no pattern has ' + MIN_PATTERN_SIZE + ' lines');

    function hasLine(chans) {
      for (var c = 0; c < 3; c++) {
        if (chans[c].counter) continue;
        if (chans[c].offset >= limit || (c === 0 && peek(chans[c].offset) === 0)) return false;
      }
      return true;
    }
    function parseLine(chans) {
      var cells = [null, null, null];
      for (var c = 0; c < 3; c++) {
        var st = chans[c];
        if (st.counter) { st.counter -= 1; continue; }
        cells[c] = parseChannel(st);
        st.counter = st.period;
      }
      return cells;
    }
    function parseChannel(st) {
      var cell = newCell();
      while (st.offset < limit) {
        var cmd = peek(st.offset++);
        if (cmd === 0) continue;
        else if (cmd <= 0x60) { cell.enabled = true; cell.note = cmd - 1; break; }
        else if (cmd <= 0x6f) { usedSamples.insert(cmd - 0x61, 'sample'); cell.sample = cmd - 0x61; }
        else if (cmd <= 0x7f) {
          usedOrnaments.insert(cmd - 0x70, 'ornament');
          cell.ornament = cmd - 0x70;
          addOrReplace(cell, ORNAMENT, cmd - 0x70, 0);
        } else if (cmd <= 0xbf) st.period = cmd - 0x80;
        else if (cmd <= 0xcf) {
          if (cmd !== 0xc0) addOrReplace(cell, ENVELOPE, cmd - 0xc0, peek(st.offset++));
          else addOrReplace(cell, ENVELOPE, 0, 0);
        } else if (cmd <= 0xdf) { cell.enabled = false; break; }
        else if (cmd <= 0xef) break;
        else if (cmd === 0xf0) addOrReplace(cell, GLISS, 0, s8(peek(st.offset++)));
        else cell.volume = cmd - 0xf1;
      }
      return cell;
    }

    // ---- samples and ornaments
    var objectAt = function (table, index) {
      var at = (word(table + index * 2) - unfix) & 0xffff;
      range(at, 2);
      return at;
    };
    var samples = {};
    usedSamples.items().forEach(function (index) {
      var at = objectAt(h.samples, index);
      var sz = s8(d[at + 1]) < 0 ? 0 : s8(d[at + 1]);
      range(at, 2 + Math.min(sz * 4, 256));
      var lines = [];
      for (var i = 0; i < sz; i++) {
        var o = at + 2 + (i % 64) * 4;
        lines.push({
          level: d[o] & 15,
          noise: (d[o + 1] & 62) >> 1,
          toneMask: (d[o] & 16) !== 0,
          noiseMask: (d[o] & 128) !== 0,
          envelopeMask: (d[o + 1] & 1) !== 0,
          vibrato: s16(d[o + 2] | (d[o + 3] << 8))
        });
      }
      var lp = s8(d[at]) < 0 ? sz : s8(d[at]);
      samples[index] = { lines: lines, loop: Math.min(lp, sz) };
    });
    range(h.samples, Math.min(MAX_SAMPLES_COUNT * 2, limit - h.samples));
    var ornaments = {};
    usedOrnaments.items().forEach(function (index) {
      var at = objectAt(h.ornaments, index);
      var sz = s8(d[at + 1]) < 0 ? 0 : s8(d[at + 1]);
      range(at, 2 + Math.min(sz, 256));
      var lines = [];
      for (var i = 0; i < sz; i++) lines.push(s8(d[at + 2 + (i & 0xff)]));
      var lp = s8(d[at]) < 0 ? sz : s8(d[at]);
      ornaments[index] = { lines: lines, loop: Math.min(lp, sz) };
    });
    need(end >= MIN_SIZE, 'the module is shorter than ' + MIN_SIZE + ' bytes');
    need(end + unfix <= 0x10000, 'the module runs past 64K');

    return { size: end, tempo: h.tempo, title: title, positions: positions, loop: loop, patterns: patterns, samples: samples, ornaments: ornaments };
  }

  // ------------------------------------------------------------ the player

  function newChannel() {
    return { enabled: false, envelope: false, volume: 0, note: 0, sample: 0, samplePos: 0, ornament: 0, ornamentPos: 0, tonSlide: 0, glissade: 0 };
  }
  var STUB_LINE = Object.freeze({ level: 0, noise: 0, toneMask: true, noiseMask: true, envelopeMask: true, vibrato: 0 });
  var STUB = Object.freeze({ lines: [], loop: 0 });

  function Writer() { this.regs = new Uint8Array(14); this.written = 1 << 7; }
  Writer.prototype.set = function (reg, v) { this.regs[reg] = v & 0xff; this.written |= 1 << reg; };

  // GetNewChannelState: exported for the import, which follows it.
  function applyCell(src, dst, w) {
    if (src.enabled !== undefined) dst.enabled = src.enabled;
    if (src.note !== undefined) { dst.note = src.note; dst.samplePos = 0; dst.ornamentPos = 0; dst.tonSlide = 0; }
    if (src.sample !== undefined) dst.sample = src.sample;
    if (src.volume !== undefined) dst.volume = src.volume;
    src.commands.forEach(function (cmd) {
      if (cmd.type === ENVELOPE) {
        if (cmd.p1) { w.set(13, cmd.p1); w.set(11, cmd.p2 & 0xff); w.set(12, cmd.p2 >> 8); }
        dst.envelope = true;
        dst.glissade = 0;
        dst.ornamentPos = 0;
      } else if (cmd.type === ORNAMENT) {
        dst.envelope = false;
        dst.glissade = 0;
        dst.ornament = cmd.p1;
      } else if (cmd.type === GLISS) dst.glissade = cmd.p2;
    });
  }

  function synthesize(mod, chans, transposition, w) {
    for (var c = 0; c < 3; c++) {
      var dst = chans[c];
      if (!dst.enabled) {
        w.set(8 + c, 0);
        w.regs[7] |= 9 << c;
        continue;
      }
      var smp = mod.samples[dst.sample] || STUB;
      var line = dst.samplePos < smp.lines.length ? smp.lines[dst.samplePos] : STUB_LINE;
      var orn = mod.ornaments[dst.ornament] || STUB;
      dst.tonSlide += dst.glissade;
      w.set(8 + c, Math.max(0, Math.min(15, line.level - dst.volume)));
      if (line.envelopeMask && dst.envelope) w.regs[8 + c] |= 0x10;
      var halftones = dst.note + transposition + (dst.envelope ? 0 : (dst.ornamentPos < orn.lines.length ? orn.lines[dst.ornamentPos] : 0));
      var i = Math.max(0, Math.min(halftones, TABLE.length - 1));
      var tone = (TABLE[i] + dst.tonSlide + line.vibrato) & 0xfff;
      w.set(c * 2, tone & 0xff);
      w.set(c * 2 + 1, tone >> 8);
      if (line.toneMask) w.regs[7] |= 1 << c;
      if (!line.noiseMask) w.set(6, line.noise & 31); else w.regs[7] |= 8 << c;
      if (!dst.envelope && ++dst.ornamentPos >= orn.lines.length) dst.ornamentPos = orn.loop;
      if (++dst.samplePos >= smp.lines.length) {
        if (smp.loop < dst.samplePos) dst.samplePos = smp.loop;
        else dst.enabled = false;
      }
    }
  }

  // The song played as the player plays it: once through and the loop once more.
  function play(mod, options) {
    var o = options || {};
    var chans = [newChannel(), newChannel(), newChannel()];
    var chip = new Uint8Array(14);
    var frames = [];
    var loopFrame = 0;
    var order = mod.positions.map(function (p, i) { return i; });
    var loop = Math.min(mod.loop, order.length - 1);
    order = order.concat(order.slice(loop));
    var most = o.most || 200000;
    for (var k = 0; k < order.length && frames.length < most; k++) {
      if (k === mod.positions.length) loopFrame = frames.length;
      var pos = mod.positions[order[k]];
      var pat = mod.patterns[pos.pattern];
      for (var row = 0; row < pat.size; row++) {
        for (var q = 0; q < mod.tempo; q++) {
          var w = new Writer();
          var cells = q === 0 ? pat.lines[row] : null;
          if (cells) for (var c = 0; c < 3; c++) if (cells[c]) applyCell(cells[c], chans[c], w);
          synthesize(mod, chans, pos.transposition, w);
          for (var r = 0; r < 14; r++) if (w.written & (1 << r)) chip[r] = w.regs[r];
          frames.push({ regs: chip.slice(), written: w.written, position: k, row: row });
        }
      }
    }
    return { frames: frames, loopFrame: loopFrame };
  }

  // The player's steps, for the import, which follows the channels row by row.
  zx.stpStep = Object.freeze({ newChannel: newChannel, applyCell: applyCell, synthesize: synthesize, Writer: Writer });
  zx.stpCheck = check;
  zx.stpParse = parse;
  zx.stpPlay = play;
  zx.StpFail = StpFail;
  zx.STP_TABLE = TABLE;
  zx.STP_COMMANDS = Object.freeze({ ENVELOPE: ENVELOPE, ORNAMENT: ORNAMENT, GLISS: GLISS });
})();
