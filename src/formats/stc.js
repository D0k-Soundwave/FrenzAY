// SPDX-License-Identifier: GPL-3.0-or-later
// STC (compiled Sound Tracker modules): import only (FMT-014, STC part).
//
// Written from our own specification, docs/specs/stc-spec.md, and from
// nothing else. No player, tracker or importer code was read.
//
//   importSTC(bytes)          -> { ok: true, song, report } or { ok: false, error }
//   isSTC(bytes)              -> true or false (by the file's shape: STC has no mark)
//   stcCheck(bytes, readings) -> { clean, problems: [{ what, ... }] }
//   stcReadings               -> the readings kept for the specification's open points
//   stcParse(bytes, readings) -> the file's parts as STC holds them (for tools)
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;
  // The file's channels A, B and C are chip 1's, in the chip's order, as the
  // song accessors give them (an import reads them into 1A, 1B, 1C).
  var CHIP = core.songChips.addressesFor(1);

  var FIRST_NOTE = 24;      // STC note 0 is C-1 (spec section 7), which is note 24 in the app, as for PT3
  var SAMPLE_BYTES = 99;    // spec section 4
  var ORNAMENT_BYTES = 33;  // spec section 5
  var LINES = 32;
  var HEADER_BYTES = 27;    // spec section 3
  var MAX_ROWS = 256;

  // The Sound Tracker note table, published by avray.ru, "STC File Format
  // (Sound Tracker)", updated 7 December 2015 (spec section 7, [P]). Notes
  // 0 to 95; the periods are played as they are, nothing is retuned.
  var NOTE_TABLE = Object.freeze([
    0xef8, 0xe10, 0xd60, 0xc80, 0xbd8, 0xb28, 0xa88, 0x9f0, 0x960, 0x8e0, 0x858, 0x7e0,
    0x77c, 0x708, 0x6b0, 0x640, 0x5ec, 0x594, 0x544, 0x4f8, 0x4b0, 0x470, 0x42c, 0x3f0,
    0x3be, 0x384, 0x358, 0x320, 0x2f6, 0x2ca, 0x2a2, 0x27c, 0x258, 0x238, 0x216, 0x1f8,
    0x1df, 0x1c2, 0x1ac, 0x190, 0x17b, 0x165, 0x151, 0x13e, 0x12c, 0x11c, 0x10b, 0x0fc,
    0x0ef, 0x0e1, 0x0d6, 0x0c8, 0x0bd, 0x0b2, 0x0a8, 0x09f, 0x096, 0x08e, 0x085, 0x07e,
    0x077, 0x070, 0x06b, 0x064, 0x05e, 0x059, 0x054, 0x04f, 0x04b, 0x047, 0x042, 0x03f,
    0x03b, 0x038, 0x035, 0x032, 0x02f, 0x02c, 0x02a, 0x027, 0x025, 0x023, 0x021, 0x01f,
    0x01d, 0x01c, 0x01a, 0x019, 0x017, 0x016, 0x015, 0x013, 0x012, 0x011, 0x010, 0x00f
  ]);

  // The specification's open points (sections 2, 6 and 7, marked [A] to
  // verify), each with the reading kept. Section 8.1 settles them by
  // parsing real files; the other choice of each is what stcCheck can try.
  //   byteOrder:      'low-first' | 'high-first'          (section 2)
  //   addresses:      'offsets' | 'load-address'          (section 2: subtract a load address if offsets do not fit)
  //   positionCount:  'less-one' | 'count'                (section 6)
  //   positionOrder:  'pattern-first' | 'transposition-first' (section 6)
  //   patternEnd:     'ff' | 'first-data'                 (section 6: table ended by 255, or by the first channel data)
  //   skipBytes:      'a1-e0' | 'a1-fe'                   (section 7: which bytes set the rows to skip)
  //   skipCarry:      'pattern' | 'carried'               (section 7: the skip starts at 0 in each pattern, or carries on)
  var READINGS = Object.freeze({
    byteOrder: 'low-first',
    addresses: 'offsets',
    positionCount: 'less-one',
    positionOrder: 'pattern-first',
    patternEnd: 'ff',
    skipBytes: 'a1-e0',
    skipCarry: 'pattern'
  });

  function ReadError(what, message, extra) {
    this.what = what;
    this.message = message;
    if (extra) for (var k in extra) this[k] = extra[k];
  }

  // ------------------------------------------------------------------ parse

  // The file's parts as STC holds them, under the readings given. Problems
  // that leave the file unreadable throw a ReadError; the rest are listed
  // in `problems` (each { what, ... }).
  function parse(input, readings) {
    var b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    var r = Object.assign({}, READINGS, readings || {});
    var problems = [];
    var base = 0;    // the load address subtracted from every pointer
    var at = function (i) {
      var j = i - base;
      if (j < 0 || j >= b.length) throw new ReadError('outside', 'The STC file is damaged: it points past its end.', { at: i });
      return b[j];
    };
    var word = r.byteOrder === 'high-first'
      ? function (i) { return (at(i) << 8) | at(i + 1); }
      : function (i) { return at(i) | (at(i + 1) << 8); };

    if (b.length < HEADER_BYTES + SAMPLE_BYTES) throw new ReadError('short', 'The file is too short to be an STC song.');
    var delay = b[0];
    var positionsAt = word(1);
    var ornamentsAt = word(3);
    var patternsAt = word(5);
    var inside = function (p) { return p - base >= 0 && p - base < b.length; };
    if (!(inside(positionsAt) && inside(ornamentsAt) && inside(patternsAt))) {
      if (r.addresses === 'load-address') {
        // The pointers as addresses: the load address that puts the
        // positions list straight after a whole number of samples.
        base = -1;
        for (var n = 1; n <= 16 && base < 0; n++) {
          var tryBase = positionsAt - (HEADER_BYTES + n * SAMPLE_BYTES);
          if (tryBase > 0 && ornamentsAt - tryBase < b.length && patternsAt - tryBase < b.length &&
              ornamentsAt >= tryBase && patternsAt >= tryBase) base = tryBase;
        }
        if (base < 0) throw new ReadError('outside', 'The STC file is damaged: its parts lie outside the file.');
        problems.push({ what: 'load-address', base: base });
      } else {
        throw new ReadError('outside', 'The STC file is damaged: its parts lie outside the file.');
      }
    }
    var text = '';
    for (var t = 7; t < 25; t++) text += b[t] >= 32 && b[t] < 127 ? String.fromCharCode(b[t]) : ' ';
    text = text.replace(/\s+$/, '');

    // ---- samples: from byte 27 to the positions list (section 4)
    var samples = {};
    var sampleEnd = positionsAt - base;
    if (sampleEnd < HEADER_BYTES + SAMPLE_BYTES) throw new ReadError('outside', 'The STC file is damaged: it has no samples.');
    if ((sampleEnd - HEADER_BYTES) % SAMPLE_BYTES !== 0) problems.push({ what: 'sample-area', bytes: sampleEnd - HEADER_BYTES });
    for (var s = HEADER_BYTES; s + SAMPLE_BYTES <= sampleEnd; s += SAMPLE_BYTES) {
      var number = b[s];
      var lines = [];
      for (var l = 0; l < LINES; l++) lines.push([b[s + 1 + l * 3], b[s + 2 + l * 3], b[s + 3 + l * 3]]);
      if (number > 15) problems.push({ what: 'sample-number', number: number });
      if (samples[number]) problems.push({ what: 'sample-twice', number: number });
      samples[number] = { number: number, lines: lines, repeat: b[s + 97], length: b[s + 98] };
    }

    // ---- positions (section 6)
    var listed = at(positionsAt);
    var count = r.positionCount === 'count' ? listed : listed + 1;
    if (count < 1) throw new ReadError('no-positions', 'The STC file has no positions.');
    var positions = [];
    for (var p = 0; p < count; p++) {
      var first = at(positionsAt + 1 + p * 2);
      var second = at(positionsAt + 2 + p * 2);
      var pattern = r.positionOrder === 'transposition-first' ? second : first;
      var shift = r.positionOrder === 'transposition-first' ? first : second;
      positions.push({ pattern: pattern, transposition: shift >= 128 ? shift - 256 : shift });
    }
    // Under the kept reading the ornaments start straight after the list.
    if (positionsAt + 1 + count * 2 !== ornamentsAt) problems.push({ what: 'positions-length', end: positionsAt + 1 + count * 2, ornaments: ornamentsAt });

    // ---- ornaments: from their offset to the pattern table (section 5)
    var ornaments = {};
    var ornamentEnd = patternsAt;
    if ((ornamentEnd - ornamentsAt) % ORNAMENT_BYTES !== 0) problems.push({ what: 'ornament-area', bytes: ornamentEnd - ornamentsAt });
    for (var o = ornamentsAt; o + ORNAMENT_BYTES <= ornamentEnd; o += ORNAMENT_BYTES) {
      var on = at(o);
      var steps = [];
      for (var i = 0; i < LINES; i++) { var v = at(o + 1 + i); steps.push(v >= 128 ? v - 256 : v); }
      if (on > 15) problems.push({ what: 'ornament-number', number: on });
      ornaments[on] = { number: on, steps: steps };
    }

    // ---- pattern table (section 6)
    var patterns = {};
    var firstData = Infinity;
    var e = patternsAt;
    for (;;) {
      if (r.patternEnd === 'first-data' && e >= firstData) break;
      var pn = at(e);
      if (pn === 255 && r.patternEnd === 'ff') break;
      var ptrs = [word(e + 1), word(e + 3), word(e + 5)];
      patterns[pn] = ptrs;
      ptrs.forEach(function (q) { if (q < firstData) firstData = q; });
      e += 7;
      if (e - base >= b.length) throw new ReadError('outside', 'The STC file is damaged: its pattern table has no end.');
    }

    positions.forEach(function (pos, index) {
      if (!patterns[pos.pattern]) {
        throw new ReadError('pattern-missing', 'The STC file is damaged: position ' + (index + 1) + ' names pattern ' + pos.pattern + ', which it does not have.', { pattern: pos.pattern });
      }
    });

    // ---- channel data (section 7), read in the order the song plays,
    // so a skip that carries on from one pattern to the next can be read.
    var skipTop = r.skipBytes === 'a1-fe' ? 0xfe : 0xe0;
    var carried = [0, 0, 0];
    var read = {};
    var streams = {};
    var order = positions.map(function (pos) { return pos.pattern; });
    Object.keys(patterns).forEach(function (k) { if (order.indexOf(+k) < 0) order.push(+k); });
    order.forEach(function (pnum) {
      var key = r.skipCarry === 'carried' ? pnum + ':' + carried.join(',') : String(pnum);
      if (read[key]) { if (r.skipCarry === 'carried') carried = read[key].leaves.slice(); return; }
      var channels = [];
      var leaves = [];
      for (var c = 0; c < 3; c++) {
        var ch = readChannel(at, patterns[pnum][c], r.skipCarry === 'carried' ? carried[c] : 0, skipTop, problems, pnum, c);
        channels.push(ch.rows);
        leaves.push(ch.skip);
      }
      var lengths = channels.map(function (rows) { return rows.length; });
      if (lengths[1] !== lengths[0] || lengths[2] !== lengths[0]) problems.push({ what: 'misaligned', pattern: pnum, rows: lengths });
      read[key] = { channels: channels, leaves: leaves };
      if (!streams[pnum]) streams[pnum] = read[key];
      if (r.skipCarry === 'carried') carried = leaves.slice();
    });

    // Samples and ornaments the channels choose that the file does not hold.
    Object.keys(streams).forEach(function (k) {
      streams[k].channels.forEach(function (rows) {
        rows.forEach(function (row) {
          if (row.sample !== undefined && !samples[row.sample]) problems.push({ what: 'sample-missing', number: row.sample, pattern: +k });
          if (row.ornament !== undefined && row.ornament !== 0 && !ornaments[row.ornament]) problems.push({ what: 'ornament-missing', number: row.ornament, pattern: +k });
        });
      });
    });

    return {
      delay: delay, text: text, base: base,
      samples: samples, ornaments: ornaments, positions: positions,
      patternTable: patterns, patterns: streams, problems: problems, readings: r
    };
  }

  // One channel's bytes, row by row, to its end byte (0xFF). Each row:
  // { note: 0..95 | 'rest' | undefined, sample, ornament, envelope:
  //   { shape, period } | 'off' }; ornament 0 is no ornament. `skip` is
  // the rows left empty after each row, as last set.
  function readChannel(at, pointer, skip, skipTop, problems, pattern, channel) {
    var rows = [];
    var pos = pointer;
    var row = {};
    for (;;) {
      var v = at(pos++);
      var ends = false;
      if (v === 0xff) break;
      if (v <= 0x5f) { row.note = v; ends = true; }
      else if (v <= 0x6f) row.sample = v - 0x60;
      else if (v <= 0x7f) { row.ornament = v - 0x70; row.envelope = 'off'; }
      else if (v === 0x80) { row.note = 'rest'; ends = true; }
      else if (v === 0x81) ends = true;
      else if (v === 0x82) { row.ornament = 0; row.envelope = 'off'; }
      else if (v <= 0x8e) { row.envelope = { shape: v - 0x80, period: at(pos++) }; row.ornament = 0; }
      else if (v >= 0xa1 && v <= skipTop) skip = v - 0xa1;
      else problems.push({ what: 'unused-byte', value: v, pattern: pattern, channel: channel });
      if (ends) {
        rows.push(row);
        for (var k = 0; k < skip; k++) rows.push({});
        row = {};
        if (rows.length > MAX_ROWS * 4) throw new ReadError('runaway', 'The STC file is damaged: a channel does not end.');
      }
    }
    if (Object.keys(row).length) problems.push({ what: 'unfinished-row', pattern: pattern, channel: channel });
    return { rows: rows, skip: skip };
  }

  // The parse, as the specification's section 8.1 test counts it: clean
  // when every offset is inside the file, every pattern is found, every
  // channel ends at 0xFF, and nothing else is out of place.
  function check(bytes, readings) {
    try {
      var parsed = parse(bytes, readings);
      return { clean: parsed.problems.length === 0, problems: parsed.problems };
    } catch (e) {
      if (e instanceof ReadError) return { clean: false, problems: [{ what: e.what, message: e.message }] };
      throw e;
    }
  }

  function isSTC(bytes) {
    if (!bytes || typeof bytes.length !== 'number' || bytes.length < HEADER_BYTES + SAMPLE_BYTES) return false;
    try {
      var parsed = parse(bytes, READINGS);
      return parsed.delay > 0 && Object.keys(parsed.samples).length > 0;
    } catch {
      return false;
    }
  }

  // ------------------------------------------------------------------ import

  // A sample's lines in the order a note plays them (section 4, the
  // reading kept until the black-box comparison of 8.2): all 32 lines, then
  // from line (repeat position - 1) for the repeat length, again and again,
  // wrapping to line 0 past line 32. A repeat position of 0 (or a repeat of
  // no lines) ends in silence. -> { order: [line index or -1 for silence], loop }
  function playOrder(repeat, length) {
    var order = [];
    for (var i = 0; i < LINES; i++) order.push(i);
    if (repeat === 0 || length === 0) { order.push(-1); return { order: order, loop: LINES }; }
    var n = Math.min(length, LINES);
    for (var k = 0; k < n; k++) order.push((repeat - 1 + k) % LINES);
    return { order: order, loop: LINES };
  }

  function frameOf(bytes) {
    var shift = ((bytes[0] & 0xf0) << 4) | bytes[2];
    var noise = (bytes[1] & 0x80) === 0;
    var period = bytes[1] & 0x1f;
    return {
      tone: (bytes[1] & 0x40) === 0,
      noise: noise,
      // In STC the envelope is the channel's, not the line's: while it is
      // on, every line lets it through.
      env: true,
      volume: bytes[0] & 0x0f,
      // CHOICE (section 4, [A] to verify by 8.2): bit 5 set adds the shift
      // to the tone period, clear takes it away.
      pitch: (bytes[1] & 0x20) ? shift : -shift,
      // The chip's noise period is the song's base noise (never set by an
      // STC song, so 0) plus this offset, kept to five bits: 16 to 31 are
      // written as -16 to -1 and reach the chip as themselves.
      noiseOffset: noise ? (period >= 16 ? period - 32 : period) : 0,
      volumeSlide: 0
    };
  }

  var SILENT = Object.freeze({ tone: false, noise: false, env: false, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 });

  function sampleFrom(stc) {
    var play = playOrder(stc.repeat, stc.length);
    return {
      name: '',
      loop: play.loop,
      frames: play.order.map(function (i) { return i < 0 ? Object.assign({}, SILENT) : frameOf(stc.lines[i]); })
    };
  }

  // An ornament steps with the sample's lines and repeats with the
  // sample's repeat (section 5), so it is unrolled the same way.
  function ornamentFrom(stc, sample) {
    var play = playOrder(sample.repeat, sample.length);
    return {
      name: '',
      loop: play.loop,
      steps: play.order.map(function (i) { return i < 0 ? 0 : stc.steps[i]; })
    };
  }

  function importSTC(input) {
    try {
      return readSong(input instanceof Uint8Array ? input : new Uint8Array(input || []));
    } catch (e) {
      if (e instanceof ReadError) return { ok: false, error: e.message };
      return { ok: false, error: 'The STC file is damaged and could not be read.' };
    }
  }

  function readSong(b) {
    var parsed = parse(b, READINGS);
    var warnings = [];
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };

    // ---- samples: STC sample n is the song's sample n - 1 (no sample 0, A)
    var numbers = Object.keys(parsed.samples).map(Number).filter(function (n) { return n >= 1 && n <= 31; });
    var used = {};
    Object.keys(parsed.patterns).forEach(function (k) {
      parsed.patterns[k].channels.forEach(function (rows) {
        rows.forEach(function (row) { if (row.sample !== undefined) used[row.sample] = true; });
      });
    });
    if (used[0]) say('sample-zero', null, 'The song chooses sample 0, which STC does not have; sample 1 is used in its place.');
    var top = Math.max.apply(null, [1].concat(numbers, Object.keys(used).map(Number)));
    var samples = [];
    for (var n = 1; n <= Math.min(top, 31); n++) {
      samples.push(parsed.samples[n] ? sampleFrom(parsed.samples[n]) : { name: '', loop: 0, frames: [Object.assign({}, SILENT)] });
    }
    var sampleIndex = function (number) { return Math.max(0, Math.min(number, 31) - 1); };

    // ---- ornaments: one for each ornament and sample repeat used together
    var ornaments = [{ name: '', loop: 0, steps: [0] }];
    var ornamentNumbers = [0];     // the STC ornament each song ornament was made from
    var ornamentKeys = {};
    var ornamentFor = function (number, sampleNumber) {
      var orn = parsed.ornaments[number];
      if (!number || !orn || orn.steps.every(function (s) { return s === 0; })) return 0;
      var smp = parsed.samples[sampleNumber] || { repeat: 0, length: 0 };
      var key = number + ':' + smp.repeat + ':' + smp.length;
      if (ornamentKeys[key] === undefined) {
        ornamentKeys[key] = ornaments.length;
        ornaments.push(ornamentFrom(orn, smp));
        ornamentNumbers.push(number);
      }
      return ornamentKeys[key];
    };

    // ---- patterns: one for each pattern and transposition (section 6).
    // A sample or ornament chosen stays chosen into the next patterns, so a
    // channel that plays a note before choosing one depends on what was
    // played before it: such a pattern becomes one song pattern for each
    // choice it is reached with, read in the order the song plays.
    var patterns = [];
    var variants = {};
    var misaligned = 0;
    var outOfRange = 0;
    var tooLong = 0;
    var noSample = 0;
    var state = [{ sample: undefined, ornament: 0 }, { sample: undefined, ornament: 0 }, { sample: undefined, ornament: 0 }];
    var keyFor = function (pos, relies, entry) {
      return pos.pattern + ':' + pos.transposition + ':' + [0, 1, 2].map(function (c) {
        return (relies[c].sample ? entry[c].sample : '-') + '/' + (relies[c].ornament ? entry[c].ornament : '-');
      }).join(',');
    };
    var entries = [];
    var positions = parsed.positions.map(function (pos) {
      var streams = parsed.patterns[pos.pattern].channels;
      var relies = streams.map(reliesOn);
      var key = keyFor(pos, relies, state);
      entries.push({ key: key, relies: relies, pos: pos });
      if (variants[key] === undefined) {
        variants[key] = { index: patterns.length };
        var built = buildPattern(streams, pos.transposition, state, sampleIndex, ornamentFor);
        misaligned += built.misaligned;
        outOfRange += built.outOfRange;
        tooLong += built.tooLong;
        noSample += built.noSample;
        variants[key].exits = built.exits;
        patterns.push(built.pattern);
      }
      state = variants[key].exits.map(function (x, c) {
        return { sample: x.sample !== undefined ? x.sample : state[c].sample, ornament: x.ornament !== undefined ? x.ornament : state[c].ornament };
      });
      return variants[key].index;
    });
    // The song plays again from its start with what the end left chosen;
    // if that changes what the first pattern means, the model keeps the
    // first way.
    var loopDiffers = keyFor(entries[0].pos, entries[0].relies, state) !== entries[0].key;
    if (loopDiffers) say('loop-differs', null, 'A channel carries a different sample or ornament into the start of the song when it plays again; the app keeps the first way.');
    if (noSample) say('no-sample', { n: noSample }, noSample + ' note(s) play before the song chooses a sample; sample 1 is used.');
    if (misaligned) say('misaligned', { n: misaligned }, misaligned + ' channel(s) of a pattern do not end on the same row as the pattern does; they are cut or filled to fit.');
    if (outOfRange) say('note-range', { n: outOfRange }, outOfRange + ' note(s) moved past the ends of the note table; they are held to its ends.');
    if (tooLong) say('pattern-long', { n: tooLong, max: MAX_ROWS }, tooLong + ' pattern(s) are longer than ' + MAX_ROWS + ' rows; the rest is left out.');
    if (ornaments.length > 16) say('ornaments-many', { n: ornaments.length - 1 }, 'The song needs ' + (ornaments.length - 1) + ' ornaments in the app, one for each ornament and sample repeat used together.');

    var speed = parsed.delay;
    if (speed < 1) {
      say('speed-zero', null, 'The file gives a delay of 0; 1 is used.');
      speed = 1;
    }
    // stc-spec.md section 8.2: the sample repeat, the pitch shift's
    // direction and the envelope are readings until the black-box comparison.
    say('approx', null, 'This song may sound slightly different from the original.');

    var title = /^SONG BY ST COMPILE/i.test(parsed.text) ? '' : parsed.text;
    var song = {
      formatVersion: core.SONG_FORMAT_VERSION,
      title: title,
      author: '',
      // An STC file does not say which machine it is for: the reference machine is assumed.
      target: { machine: core.machines.listed()[0].id, chips: 1, chipType: ['AY'], clock: core.machines.listed()[0].chipClock, rate: 50, stereo: core.DEFAULT_STEREO, stereoWidth: core.DEFAULT_STEREO_WIDTH },
      tuning: {
        kind: 'table',
        name: 'Sound Tracker note table',
        firstNote: FIRST_NOTE,
        periods: NOTE_TABLE.slice(),
        source: { format: 'stc' }
      },
      speed: speed,
      rowsPerBeat: 4,
      timeSignature: { beats: 4, unit: 4 },
      key: { fifths: 0, mode: 'major' },
      keyUnknown: true,                // an STC holds no key: shown as not set until one is chosen
      scaleLock: false,
      positions: positions,
      loopPosition: 0,
      patterns: patterns,
      samples: samples,
      ornaments: ornaments,
      parts: [],
      kits: [],
      chordTrack: [],
      sections: [],
      sources: [],
      meta: { createdWith: 'Sound Tracker', profile: 'game-safe' }
    };
    // Every instrument in the song's one sounds list under an id of its own,
    // every cell naming its instrument by that id (FMT-033).
    core.listInstruments(song);
    // Every instrument held in the stored shape: its lanes and the editor it belongs to (FMT-032).
    core.storeInstruments(song);
    var valid = core.validateSong(song);
    if (!valid.ok) throw new ReadError('invalid', 'The STC file holds something the app cannot use: ' + valid.errors[0]);

    return {
      ok: true,
      song: song,
      report: {
        savedBy: 'Sound Tracker',
        patterns: patterns.length,
        samples: numbers.length,
        ornaments: ornaments.length - 1,
        // For each song ornament, the STC ornament it was made from.
        ornamentNumbers: ornamentNumbers,
        misalignedChannels: misaligned,
        loopDiffers: loopDiffers,
        problems: parsed.problems,
        warnings: warnings,
        notes: notes
      }
    };
  }

  // Whether a channel plays a note before it chooses a sample, and before
  // it chooses an ornament (then it uses what was chosen before it).
  function reliesOn(stream) {
    var out = { sample: false, ornament: false };
    var sample = false;
    var ornament = false;
    for (var r = 0; r < stream.length; r++) {
      var row = stream[r];
      if (row.sample !== undefined) sample = true;
      if (row.ornament !== undefined) ornament = true;
      if (typeof row.note === 'number') {
        if (!sample) out.sample = true;
        if (!ornament) out.ornament = true;
      }
      if (sample && ornament) break;
    }
    return out;
  }

  // One STC pattern at one transposition, as a song pattern, with the
  // sample and ornament each channel has chosen on entry. Channel A decides
  // the length; B and C are cut or filled to it. A cell names the sample and
  // ornament on a note when they change, and always on a channel's first
  // note, so the song pattern means the same wherever it is played.
  // -> { pattern, exits: [3 x { sample, ornament } chosen here, else undefined], ... }
  function buildPattern(streams, transposition, entry, sampleIndex, ornamentFor) {
    var rows = Math.max(1, Math.min(streams[0].length, MAX_ROWS));
    var misaligned = 0;
    var outOfRange = 0;
    var noSample = 0;
    var tooLong = streams[0].length > MAX_ROWS ? 1 : 0;
    var exits = [];
    var channels = streams.map(function (stream, c) {
      if (c > 0 && stream.length !== streams[0].length) misaligned += 1;
      var sampleNumber = entry[c].sample;
      var ornamentNumber = entry[c].ornament;
      var exit = {};
      var shown = { sample: undefined, ornament: undefined };
      var cells = [];
      // The whole stream sets what the channel leaves chosen, even past
      // the rows the pattern keeps.
      stream.forEach(function (row) {
        if (row.sample !== undefined) exit.sample = row.sample;
        if (row.ornament !== undefined) exit.ornament = row.ornament;
      });
      exits.push(exit);
      for (var r = 0; r < rows; r++) {
        var row = stream[r];
        if (!row) { cells.push(null); continue; }
        var cell = {};
        if (row.sample !== undefined) sampleNumber = row.sample;
        if (row.ornament !== undefined) ornamentNumber = row.ornament;
        if (row.envelope !== undefined) cell.envelope = row.envelope;
        if (row.note === 'rest') cell.note = 'off';
        else if (typeof row.note === 'number') {
          var note = row.note + transposition;
          if (note < 0 || note > 95) { outOfRange += 1; note = Math.max(0, Math.min(95, note)); }
          if (sampleNumber === undefined) noSample += 1;
          var si = sampleIndex(sampleNumber === undefined ? 1 : sampleNumber);
          if (shown.sample !== si) cell.sample = shown.sample = si;
          var orn = ornamentFor(ornamentNumber, sampleNumber);
          if (shown.ornament !== orn) cell.ornament = shown.ornament = orn;
          cell.note = FIRST_NOTE + note;
        }
        cells.push(Object.keys(cell).length ? cell : null);
      }
      return cells;
    });
    var pattern = { rows: rows, channels: {} };
    CHIP.forEach(function (a, n) { core.songChips.setCellsAt(pattern, a, channels[n]); });
    return { pattern: pattern, exits: exits, misaligned: misaligned, outOfRange: outOfRange, tooLong: tooLong, noSample: noSample };
  }

  formats.importSTC = importSTC;
  formats.isSTC = isSTC;
  formats.stcCheck = check;
  formats.stcParse = function (bytes, readings) { return parse(bytes, readings); };
  formats.stcReadings = READINGS;
  formats.stcNoteTable = NOTE_TABLE;
})();
