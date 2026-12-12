// SPDX-License-Identifier: LGPL-3.0-only
// SQ-Tracker compiled modules (.sqt): ZXTune's decoder and player, ported to
// JavaScript (FMT-014, SQT part). The import into a song is ours, in
// src/formats/sqt.js; this file is the port and nothing else.
//
// Ported from ZXTune by Vitamin/CAIG,
// https://github.com/vitamin-caig/zxtune, commit 2dfd3aeb38fcf5f3de4342a0385732cac71bcb32
// (4 December 2026), licensed LGPL-3.0 (LICENSES/LGPL-3.0-only.txt):
//   src/formats/chiptune/aym/sqtracker.h, sqtracker_compiled.cpp (the decoder)
//   src/module/players/aym/sqtracker.cpp (the player)
//   with the parts of the shared code they use: the SQTracker note table
//   (src/module/players/aym/freq_tables.cpp), the channel and chip writers
//   (aym_base_track.cpp), the area checks (src/tools/range_checker.h) and the
//   pattern and command storage (src/module/players/track_builder.h).
// Changes from the original: written in JavaScript; the module is plain data;
// a failed check throws SqtFail with the check that failed; the player writes
// register frames (a chip state and the registers written each frame) for the
// whole song and its loop once more.
//
//   zxtune.sqtCheck(bytes)     -> true or false (the decoder's quick check)
//   zxtune.sqtParse(bytes)     -> the module as the decoder reads it; throws SqtFail
//   zxtune.sqtPlay(module)     -> { frames: [{ regs, written, position, row }], loopFrame }
//   zxtune.SQT_TABLE           -> the SQTracker note table, 96 tone periods
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var zx = formats.zxtune = formats.zxtune || {};

  var MIN_MODULE_SIZE = 256;
  var MAX_MODULE_SIZE = 0x3600;
  var MIN_PATTERN_SIZE = 11;
  var MAX_PATTERN_SIZE = 64;
  var MAX_PATTERNS_COUNT = 99;
  var MAX_SAMPLES_COUNT = 26;
  var MAX_ORNAMENTS_COUNT = 26;
  var SAMPLE_SIZE = 32;
  var ORNAMENT_SIZE = 32;
  var HEADER_SIZE = 12;
  var POS_ENTRY_SIZE = 7;
  var POS_CHANNEL_SIZE = 2;
  var SAMPLE_BYTES = 98;
  var ORNAMENT_BYTES = 34;
  var LOOP_POSITION_OFFSET = 10;   // offsetof(RawHeader, LoopPositionOffset)
  var UNDEFINED = Infinity;         // AreaController::Undefined
  var WRAP = 18446744073709551616;  // size_t arithmetic below 0

  var TABLE = Object.freeze([
    0xd5d, 0xc9c, 0xbe7, 0xb3c, 0xa9b, 0xa02, 0x973, 0x8eb, 0x86b, 0x7f2, 0x780, 0x714,
    0x6ae, 0x64e, 0x5f4, 0x59e, 0x54f, 0x501, 0x4b9, 0x475, 0x435, 0x3f9, 0x3c0, 0x38a,
    0x357, 0x327, 0x2fa, 0x2cf, 0x2a7, 0x281, 0x25d, 0x23b, 0x21b, 0x1fc, 0x1e0, 0x1c5,
    0x1ac, 0x194, 0x17d, 0x168, 0x153, 0x140, 0x12e, 0x11d, 0x10d, 0x0fe, 0x0f0, 0x0e2,
    0x0d6, 0x0ca, 0x0be, 0x0b4, 0x0aa, 0x0a0, 0x097, 0x08f, 0x087, 0x07f, 0x078, 0x071,
    0x06b, 0x065, 0x05f, 0x05a, 0x055, 0x050, 0x04c, 0x047, 0x043, 0x040, 0x03c, 0x039,
    0x035, 0x032, 0x030, 0x02d, 0x02a, 0x028, 0x026, 0x024, 0x022, 0x020, 0x01e, 0x01c,
    0x01b, 0x019, 0x018, 0x016, 0x015, 0x014, 0x013, 0x012, 0x011, 0x010, 0x00f, 0x00e
  ]);

  // Commands of a cell (the player's CmdType).
  var TEMPO_ADDON = 0, ENVELOPE = 1, GLISS = 2, ATTENUATION = 3, GLOBAL_ATTENUATION = 4,
    ATTENUATION_ADDON = 5, GLOBAL_ATTENUATION_ADDON = 6;

  function SqtFail(why) { this.why = why; this.message = 'SQT: ' + why; }
  function need(ok, why) { if (!ok) throw new SqtFail(why); }
  var sizeT = function (v) { return v < 0 ? v + WRAP : v; };
  var s8 = function (v) { return v >= 128 ? v - 256 : v; };

  // ------------------------------------------------------------ the checks

  function inRanges(v, ranges) {
    for (var i = 0; i < ranges.length; i++) if (v >= ranges[i][0] && v <= ranges[i][1]) return true;
    return false;
  }

  // The decoder's FORMAT pattern, at least MIN_MODULE_SIZE bytes.
  function matchFormat(d) {
    if (d.length < MIN_MODULE_SIZE) return false;
    var off = [[0x00, 0x00], [0x60, 0xfb]];
    return inRanges(d[1], [[0x01, 0x30]]) && inRanges(d[3], off) && inRanges(d[5], off) && inRanges(d[7], off) &&
      inRanges(d[9], [[0x01, 0x2d], [0x61, 0xff]]) && inRanges(d[11], [[0x01, 0x30], [0x61, 0xff]]) &&
      inRanges(d[13], off) && inRanges(d[15], [[0x00, 0x01], [0x60, 0xfc]]);
  }

  // AreaController.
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

  var A_HEADER = 0, A_SAMPLES_OFFSETS = 1, A_ORNAMENTS_OFFSETS = 2, A_PATTERNS_OFFSETS = 3, A_SAMPLES = 4,
    A_ORNAMENTS = 5, A_POSITIONS = 7, A_LOOPED_POSITION = 8, A_END = 9;

  function header(d) {
    var w = function (i) { return d[i] | (d[i + 1] << 8); };
    return { size: w(0), samples: w(2), ornaments: w(4), patterns: w(6), positions: w(8), loopPosition: w(10) };
  }

  function makeAreas(d, delta, size) {
    var h = header(d);
    var a = new Areas();
    var word = function (i) { return i + 1 < d.length ? d[i] | (d[i + 1] << 8) : null; };
    a.add(A_HEADER, 0);
    var sample1AddrOffset = sizeT(h.samples + 2 - delta);
    a.add(A_SAMPLES_OFFSETS, sample1AddrOffset);
    var ornament1AddrOffset = sizeT(h.ornaments + 2 - delta);
    if (h.ornaments !== h.patterns) a.add(A_ORNAMENTS_OFFSETS, ornament1AddrOffset);
    a.add(A_PATTERNS_OFFSETS, sizeT(h.patterns + 2 - delta));
    a.add(A_POSITIONS, sizeT(h.positions - delta));
    if (h.positions !== h.loopPosition) a.add(A_LOOPED_POSITION, sizeT(h.loopPosition - delta));
    a.add(A_END, size);
    if (!checkHeader(a)) return a;
    if (offsetsFit(a, A_SAMPLES_OFFSETS)) {
      var s1 = word(sample1AddrOffset);
      if (s1 !== null) a.add(A_SAMPLES, sizeT(s1 - delta));
    }
    if (offsetsFit(a, A_ORNAMENTS_OFFSETS)) {
      var o1 = word(ornament1AddrOffset);
      if (o1 !== null) a.add(A_ORNAMENTS, sizeT(o1 - delta));
    }
    return a;
  }
  function checkHeader(a) { return a.size(A_HEADER) === HEADER_SIZE && a.size(A_END) === UNDEFINED; }
  function offsetsFit(a, key) { var s = a.size(key); return s !== UNDEFINED && s >= 2; }

  function fastCheckAreas(a) {
    if (!checkHeader(a)) return false;
    var s = a.size(A_SAMPLES);
    if (!(s !== UNDEFINED && s >= SAMPLE_BYTES)) return false;
    if (a.address(A_ORNAMENTS_OFFSETS) !== UNDEFINED) {
      if (!offsetsFit(a, A_ORNAMENTS_OFFSETS)) return false;
      var os = a.size(A_ORNAMENTS);
      if (!(os !== UNDEFINED && os >= ORNAMENT_BYTES)) return false;
    }
    var ps = a.size(A_PATTERNS_OFFSETS);
    if (!(ps !== UNDEFINED && ps >= 2)) return false;
    if (a.address(A_LOOPED_POSITION) !== UNDEFINED) {
      var base = a.size(A_POSITIONS);
      if (base === UNDEFINED || base % POS_ENTRY_SIZE !== 0) return false;
      var rest = a.size(A_LOOPED_POSITION);
      return rest !== UNDEFINED && rest >= POS_ENTRY_SIZE + POS_CHANNEL_SIZE;
    }
    var only = a.size(A_POSITIONS);
    return only !== UNDEFINED && only >= POS_ENTRY_SIZE + POS_CHANNEL_SIZE;
  }

  function fastCheck(d) {
    if (d.length < HEADER_SIZE) return false;
    var h = header(d);
    if (h.samples < LOOP_POSITION_OFFSET || h.samples >= h.ornaments || h.ornaments > h.patterns ||
        h.patterns >= h.positions || h.positions > h.loopPosition) return false;
    return fastCheckAreas(makeAreas(d, h.samples - LOOP_POSITION_OFFSET, d.length));
  }

  function asBytes(input) { return input instanceof Uint8Array ? input : new Uint8Array(input || []); }
  function container(b) { return b.length > MAX_MODULE_SIZE ? b.subarray(0, MAX_MODULE_SIZE) : b; }

  function check(input) {
    var d = container(asBytes(input));
    return matchFormat(d) && fastCheck(d);
  }

  // ------------------------------------------------------------ the decoder

  // Indices: a set of numbers from min to max, read in rising order.
  function Indices(min, max) { this.min = min; this.max = max; this.set = {}; }
  Indices.prototype.insert = function (v, what) {
    need(v >= this.min && v <= this.max, what + ' ' + v + ' is outside ' + this.min + ' to ' + this.max);
    this.set[v] = true;
  };
  Indices.prototype.items = function () { return Object.keys(this.set).map(Number).sort(function (x, y) { return x - y; }); };
  Indices.prototype.empty = function () { return this.items().length === 0; };

  // A cell of a raw (one channel) pattern line: the fields the decoder sets.
  function newCell() { return { enabled: undefined, note: undefined, sample: undefined, ornament: undefined, commands: [] }; }
  function addOrUpdate(cell, type, p1, p2) {
    for (var i = 0; i < cell.commands.length; i++) {
      if (cell.commands[i].type === type) { cell.commands[i].p1 = p1; cell.commands[i].p2 = p2; return; }
    }
    cell.commands.push({ type: type, p1: p1, p2: p2 });
  }

  function parse(input) {
    var d = container(asBytes(input));
    need(matchFormat(d), 'the start of the file is not an SQT header');
    need(fastCheck(d), 'the areas of the file do not fit together');
    var h = header(d);
    var limit = d.length;
    var total = 0;
    var fixed = null;
    var range = function (offset, size) {
      need(offset + size <= limit, 'a part lies past the end of the file');
      total = Math.max(total, offset + size);
    };
    var peek = function (offset) { need(offset >= 0 && offset < limit, 'a byte lies past the end of the file'); return d[offset]; };
    var word = function (offset) { range(offset, 2); return d[offset] | (d[offset + 1] << 8); };

    need(h.samples >= LOOP_POSITION_OFFSET, 'the samples table is before the header end');
    var delta = h.samples - LOOP_POSITION_OFFSET;
    range(0, HEADER_SIZE);

    var usedPatterns = new Indices(1, MAX_PATTERNS_COUNT);
    var usedSamples = new Indices(1, MAX_SAMPLES_COUNT);
    var usedOrnaments = new Indices(1, MAX_ORNAMENTS_COUNT);

    // ---- positions
    var loopPositionOffset = sizeT(h.loopPosition - delta);
    var posOffset = sizeT(h.positions - delta);
    var positions = [];
    var loop = 0;
    for (var pos = 0; ; pos++) {
      if (posOffset === loopPositionOffset) loop = pos;
      if (posOffset + POS_ENTRY_SIZE <= limit) {
        range(posOffset, POS_ENTRY_SIZE);
        var e = d.subarray(posOffset, posOffset + POS_ENTRY_SIZE);
        if ((e[0] & 127) === 0 || (e[2] & 127) === 0 || (e[4] & 127) === 0) break;
        var channel = function (p, t) {
          var tr = t >> 4;
          return { pattern: p & 127, transposition: tr < 9 ? tr : -(tr - 9) - 1, attenuation: t & 15, effects: (p & 128) !== 0 };
        };
        positions.push({ tempo: e[6], channels: [channel(e[4], e[5]), channel(e[2], e[3]), channel(e[0], e[1])] });
        posOffset += POS_ENTRY_SIZE;
      } else {
        range(posOffset, POS_CHANNEL_SIZE);
        need((d[posOffset] & 127) === 0, 'the positions list does not end');
        range(posOffset, Math.min(POS_ENTRY_SIZE, limit - posOffset));
        break;
      }
    }
    positions.forEach(function (p) { p.channels.forEach(function (c) { usedPatterns.insert(c.pattern, 'pattern'); }); });
    need(!usedPatterns.empty(), 'the song has no positions');

    // ---- patterns: one channel each
    var patterns = {};
    var patternOffset = function (index) {
      var entry = h.patterns + index * 2;
      need(entry >= delta, 'a pattern address is before the module');
      var addr = word(entry - delta);
      need(addr >= delta, 'a pattern lies before the module');
      return addr - delta;
    };
    usedPatterns.items().forEach(function (index) {
      var start = patternOffset(index);
      var patSize = peek(start);
      need(patSize >= MIN_PATTERN_SIZE && patSize <= MAX_PATTERN_SIZE, 'pattern ' + index + ' has ' + patSize + ' lines');
      var lines = [];
      var st = { counter: 0, cursor: start + 1, lastNote: 0, lastNoteStart: 0, repeat: false };
      var cellAt = function (row) { var c = newCell(); lines[row] = { tempo: 0, cell: c }; return lines[row]; };
      for (var li = 0; li < patSize; li++) {
        if (st.counter) {
          st.counter -= 1;
          if (st.repeat) parseNote(st.lastNoteStart, cellAt(li));
        } else {
          parseLine(st, cellAt(li));
        }
      }
      patterns[index] = { size: patSize, lines: lines };
      if (start < limit) {
        var stop = Math.min(limit, st.cursor);
        range(start, stop - start);
        fixed = fixed ? [Math.min(fixed[0], start), Math.max(fixed[1], stop)] : [start, stop];
      }
    });

    function setSample(line, s) { usedSamples.insert(s, 'sample'); line.cell.enabled = true; line.cell.sample = s; }

    function parseLine(st, line) {
      st.repeat = false;
      var cmd = peek(st.cursor++);
      if (cmd <= 0x5f) {
        st.lastNote = cmd;
        st.lastNoteStart = st.cursor - 1;
        line.cell.note = cmd;
        st.cursor = parseNoteParameters(st.cursor, line);
      } else if (cmd <= 0x6e) {
        parseEffect(cmd - 0x60, peek(st.cursor++), line);
      } else if (cmd === 0x6f) {
        line.cell.enabled = false;
      } else if (cmd <= 0x7f) {
        line.cell.enabled = false;
        parseEffect(cmd - 0x6f, peek(st.cursor++), line);
      } else if (cmd <= 0x9f) {
        need(st.lastNoteStart !== 0, 'a note repeats before any note');
        var addon = cmd & 15;
        // uint_t arithmetic: a note below 0 wraps to a very large one
        st.lastNote = (cmd & 16) ? (st.lastNote - addon) >>> 0 : (st.lastNote + addon) >>> 0;
        line.cell.note = st.lastNote;
        parseNote(st.lastNoteStart, line);
      } else if (cmd <= 0xbf) {
        st.counter = cmd & 15;
        if (cmd & 16) {
          st.repeat = st.repeat || st.counter !== 0;
          parseNote(st.lastNoteStart, line);
        }
      } else {
        st.lastNoteStart = st.cursor - 1;
        setSample(line, cmd & 31);
      }
    }
    function parseNote(cursor, line) {
      var cmd = peek(cursor);
      if (cmd < 0x80) parseNoteParameters(cursor + 1, line);
      else setSample(line, cmd & 31);
    }
    function parseNoteParameters(start, line) {
      var cursor = start;
      var cmd = peek(cursor++);
      if (cmd & 128) {
        var sample = (cmd >> 1) & 31;
        if (sample) setSample(line, sample);
        if (cmd & 64) {
          var param = peek(cursor++);
          var ornament = (param >> 4) | ((cmd & 1) << 4);
          if (ornament) { usedOrnaments.insert(ornament, 'ornament'); line.cell.ornament = ornament; }
          var effect = param & 15;
          if (effect) parseEffect(effect, peek(cursor++), line);
        }
      } else {
        parseEffect(cmd, peek(cursor++), line);
      }
      return cursor;
    }
    function parseEffect(code, param, line) {
      var c = line.cell;
      switch ((code - 1) >>> 0) {
        case 0: addOrUpdate(c, ATTENUATION, param & 15, 0); break;
        case 1: addOrUpdate(c, ATTENUATION_ADDON, 0, s8(param)); break;
        case 2: addOrUpdate(c, GLOBAL_ATTENUATION, param, 0); break;
        case 3: addOrUpdate(c, GLOBAL_ATTENUATION_ADDON, 0, s8(param)); break;
        case 4: line.tempo = (param & 31) ? param & 31 : 32; break;
        case 5: c.commands.push({ type: TEMPO_ADDON, p1: param, p2: 0 }); break;
        case 6: addOrUpdate(c, GLISS, 0, -param); break;
        case 7: addOrUpdate(c, GLISS, 0, param); break;
        default: addOrUpdate(c, ENVELOPE, ((code - 1) >>> 0) & 15, param); break;
      }
    }

    // ---- samples and ornaments
    need(!usedSamples.empty(), 'the song uses no sample');
    var samples = {};
    usedSamples.items().forEach(function (index) {
      var entry = h.samples + index * 2;
      need(entry >= delta, 'a sample address is before the module');
      var addr = word(entry - delta);
      need(addr >= delta, 'a sample lies before the module');
      var at = addr - delta;
      range(at, SAMPLE_BYTES);
      var lines = [];
      for (var i = 0; i < SAMPLE_SIZE; i++) {
        var vn = d[at + 2 + i * 3], fl = d[at + 3 + i * 3], dl = d[at + 4 + i * 3];
        var dev = dl | ((fl & 15) << 8);
        lines.push({
          level: vn & 15,
          noise: ((vn & 240) >> 3) | ((fl & 128) >> 7),
          enableNoise: (fl & 32) !== 0,
          enableTone: (fl & 64) !== 0,
          toneDeviation: (fl & 16) ? dev : -dev
        });
      }
      var lp = Math.min(d[at], SAMPLE_SIZE);
      samples[index] = { lines: lines, loop: lp, loopLimit: Math.min(lp + d[at + 1], SAMPLE_SIZE) };
    });
    var ornaments = {};
    usedOrnaments.items().forEach(function (index) {
      var entry = h.ornaments + index * 2;
      need(entry >= delta, 'an ornament address is before the module');
      var addr = word(entry - delta);
      need(addr >= delta, 'an ornament lies before the module');
      var at = addr - delta;
      range(at, ORNAMENT_BYTES);
      var lines = [];
      for (var i = 0; i < ORNAMENT_SIZE; i++) lines.push(s8(d[at + 2 + i]));
      var lp = Math.min(d[at], ORNAMENT_SIZE);
      ornaments[index] = { lines: lines, loop: lp, loopLimit: Math.min(lp + d[at + 1], ORNAMENT_SIZE) };
    });
    need(total >= MIN_MODULE_SIZE, 'the module is shorter than ' + MIN_MODULE_SIZE + ' bytes');

    return { size: total, positions: positions, loop: loop, patterns: patterns, samples: samples, ornaments: ornaments };
  }

  // ------------------------------------------------------------ the player

  // The flat pattern of one position (ModuleData::ConvertPattern): its
  // size is channel C's; each line holds the tempo when it changes and
  // the cells of A, B and C as the player reads them.
  function flatPattern(mod, attrs) {
    var raw = [0, 1, 2].map(function (c) { return mod.patterns[attrs.channels[c].pattern]; });
    var size = raw[2].size;
    var tempo = attrs.tempo;
    var helperTempo = 0;
    var rows = [];
    for (var row = 0; row < size; row++) {
      var out = { tempo: 0, cells: [null, null, null] };
      for (var idx = 0; idx < 3; idx++) {
        var chan = 2 - idx;
        var line = raw[chan].lines[row];
        if (!line) continue;
        var fx = attrs.channels[chan].effects;
        var newTempo = fx ? line.tempo : 0;
        if (newTempo) tempo = newTempo;
        var src = line.cell;
        var dst = { enabled: src.enabled, note: src.note, sample: src.sample, ornament: src.ornament, commands: [] };
        var addon = 0;
        src.commands.forEach(function (cmd) {
          if (cmd.type === TEMPO_ADDON) { if (fx) addon += cmd.p1; return; }
          if (!fx && (cmd.type === ATTENUATION || cmd.type === GLOBAL_ATTENUATION ||
              cmd.type === ATTENUATION_ADDON || cmd.type === GLOBAL_ATTENUATION_ADDON)) return;
          dst.commands.push({ type: cmd.type, p1: cmd.p1, p2: cmd.p2 });
        });
        out.cells[chan] = dst;
        if (addon) tempo = (tempo + addon) & 31;
      }
      var real = tempo !== 0 ? tempo : 32;
      if (real !== helperTempo) out.tempo = helperTempo = real;
      rows.push(out);
    }
    return { size: size, rows: rows };
  }

  function newChannel() {
    return { note: 0, attenuation: 0, transposition: 0, sample: null, sampleTick: 0, samplePos: 0,
      ornament: null, ornamentTick: 0, ornamentPos: 0, envelope: false, sliding: 0, glissade: 0 };
  }
  var STUB_LINE = Object.freeze({ level: 0, noise: 0, enableNoise: false, enableTone: false, toneDeviation: 0 });
  var STUB_SAMPLE = Object.freeze({ lines: [], loop: 0, loopLimit: 0 });
  var STUB_ORNAMENT = Object.freeze({ lines: [], loop: 0, loopLimit: 0 });

  // One frame's register writes (AYM::TrackBuilder): mixer starts at 0.
  function Writer() { this.regs = new Uint8Array(14); this.written = 1 << 7; }
  Writer.prototype.set = function (reg, v) { this.regs[reg] = v & 0xff; this.written |= 1 << reg; };
  Writer.prototype.tone = function (chan, halftones, offset) {
    var i = Math.max(0, Math.min(halftones, TABLE.length - 1));
    var tone = (TABLE[i] + offset) & 0xfff;
    this.set(chan * 2, tone & 0xff);
    this.set(chan * 2 + 1, tone >> 8);
  };
  Writer.prototype.level = function (chan, level) { this.set(8 + chan, Math.max(0, Math.min(15, level))); };
  Writer.prototype.envelopeOn = function (chan) { this.regs[8 + chan] |= 0x10; };
  Writer.prototype.toneOff = function (chan) { this.regs[7] |= 1 << chan; };
  Writer.prototype.noiseOff = function (chan) { this.regs[7] |= 8 << chan; };

  // The channel states the player keeps, and one row's reading of them
  // (GetNewChannelState): exported for the import, which follows them.
  function applyRow(mod, chans, rowData, position, row, w) {
    if (row === 0) {
      var attrs = mod.positions[position];
      for (var c = 0; c < 3; c++) {
        chans[c].attenuation = attrs.channels[c].attenuation;
        chans[c].transposition = attrs.channels[c].transposition;
      }
    }
    for (var idx = 0; idx < 3; idx++) {
      var chan = 2 - idx;
      var src = rowData.cells[chan];
      if (!src) continue;
      var dst = chans[chan];
      if (src.enabled === false) { dst.sample = null; dst.ornament = null; }
      if (src.note !== undefined) dst.note = src.note;
      if (src.sample !== undefined) {
        dst.sample = mod.samples[src.sample] || STUB_SAMPLE;
        dst.sampleTick = 32;
        dst.samplePos = 0;
        dst.ornament = null;
        dst.envelope = false;
        dst.glissade = 0;
      }
      if (src.ornament !== undefined) {
        dst.ornament = mod.ornaments[src.ornament] || STUB_ORNAMENT;
        dst.ornamentTick = 32;
        dst.ornamentPos = 0;
      }
      src.commands.forEach(function (cmd) {
        switch (cmd.type) {
          case ENVELOPE:
            w.set(13, cmd.p1);
            w.set(11, cmd.p2 & 0xff);
            w.set(12, cmd.p2 >> 8);
            dst.envelope = true;
            break;
          case GLISS: dst.glissade = cmd.p2; dst.sliding = 0; break;
          case ATTENUATION: dst.attenuation = cmd.p1; break;
          case GLOBAL_ATTENUATION: chans.forEach(function (x) { x.attenuation = cmd.p1; }); break;
          case ATTENUATION_ADDON: dst.attenuation = (dst.attenuation + cmd.p2) & 15; break;
          case GLOBAL_ATTENUATION_ADDON: chans.forEach(function (x) { x.attenuation = (x.attenuation + cmd.p2) & 15; }); break;
          default: break;
        }
      });
    }
  }

  function lineOf(sample, pos) { return pos < sample.lines.length ? sample.lines[pos] : STUB_LINE; }
  function stepOf(orn, pos) { return pos < orn.lines.length ? orn.lines[pos] : 0; }

  // SynthesizeChannel, for C, B and A in that order.
  function synthesize(chans, w) {
    for (var idx = 0; idx < 3; idx++) {
      var chan = 2 - idx;
      var dst = chans[chan];
      if (!dst.sample) {
        w.level(chan, 0);
        w.noiseOff(chan);
        w.toneOff(chan);
        continue;
      }
      var line = lineOf(dst.sample, dst.samplePos++);
      w.level(chan, line.level - dst.attenuation);
      if (line.level === 0 && dst.envelope) w.envelopeOn(chan);
      if (line.enableNoise) w.set(6, line.noise & 31); else w.noiseOff(chan);
      if (!line.enableTone) w.toneOff(chan);
      var note = dst.note;
      if (dst.ornament) {
        var orn = dst.ornament;
        note += stepOf(orn, dst.ornamentPos++);
        dst.ornamentTick = (dst.ornamentTick - 1) >>> 0;
        if (!dst.ornamentTick) {
          if (orn.loop !== 32) {
            dst.ornamentPos = orn.loop;
            dst.ornamentTick = (orn.loopLimit - dst.ornamentPos) >>> 0;
          } else {
            dst.ornamentPos = dst.sample.loop;
            dst.ornamentTick = (dst.sample.loopLimit - dst.ornamentPos) >>> 0;
          }
        }
      }
      note += dst.transposition;
      // uint_t note to int_t: a wrapped note is far below 0, held at 0
      if (note >= 0x80000000) note -= 0x100000000;
      w.tone(chan, note, line.toneDeviation + (dst.glissade !== 0 ? dst.sliding : 0));
      dst.sampleTick = (dst.sampleTick - 1) >>> 0;
      if (!dst.sampleTick) {
        dst.samplePos = dst.sample.loop;
        dst.sampleTick = (dst.sample.loopLimit - dst.samplePos) >>> 0;
        if (dst.samplePos === 32) { dst.sample = null; dst.ornament = null; }
      }
      dst.sliding += dst.glissade;
    }
  }

  // The song played as the player plays it: once through and the loop
  // once more. Each frame: regs (the chip's registers after the frame's
  // writes; 13 is the shape last written), written (a bit for each
  // register written this frame), the position and row it plays.
  function play(mod, options) {
    var o = options || {};
    var flats = mod.positions.map(function (p) { return flatPattern(mod, p); });
    var chans = [newChannel(), newChannel(), newChannel()];
    var chip = new Uint8Array(14);
    var frames = [];
    var loopFrame = 0;
    var tempo = 32;
    var order = mod.positions.map(function (p, i) { return i; });
    var loop = Math.min(mod.loop, order.length - 1);
    order = order.concat(order.slice(loop));
    var most = o.most || 200000;
    for (var k = 0; k < order.length && frames.length < most; k++) {
      var position = order[k];
      if (k === mod.positions.length) loopFrame = frames.length;
      var flat = flats[position];
      for (var row = 0; row < flat.size; row++) {
        var rowData = flat.rows[row];
        if (rowData.tempo) tempo = rowData.tempo;
        for (var q = 0; q < tempo; q++) {
          var w = new Writer();
          if (q === 0) applyRow(mod, chans, rowData, position, row, w);
          synthesize(chans, w);
          for (var r = 0; r < 14; r++) if (w.written & (1 << r)) chip[r] = w.regs[r];
          frames.push({ regs: chip.slice(), written: w.written, position: k, row: row });
        }
      }
    }
    return { frames: frames, loopFrame: loopFrame };
  }

  zx.sqtCheck = check;
  zx.sqtParse = parse;
  zx.sqtPlay = play;
  zx.sqtFlatPattern = flatPattern;
  // The player's steps, for the import, which follows the channels row by row.
  zx.sqtStep = Object.freeze({ newChannel: newChannel, applyRow: applyRow, synthesize: synthesize, Writer: Writer });
  zx.SqtFail = SqtFail;
  zx.SQT_TABLE = TABLE;
  zx.SQT_COMMANDS = Object.freeze({ TEMPO_ADDON: TEMPO_ADDON, ENVELOPE: ENVELOPE, GLISS: GLISS, ATTENUATION: ATTENUATION,
    GLOBAL_ATTENUATION: GLOBAL_ATTENUATION, ATTENUATION_ADDON: ATTENUATION_ADDON, GLOBAL_ATTENUATION_ADDON: GLOBAL_ATTENUATION_ADDON });
})();
