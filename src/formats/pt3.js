// SPDX-License-Identifier: GPL-3.0-or-later
// PT3 (Pro Tracker 3.x, also written by Vortex Tracker II): import and export
// (FMT-001).
//
// Written from our own specification, docs/specs/pt3-spec.md, and from
// nothing else. No tracker or player code was read.
//
//   importPT3(bytes)  -> { ok: true, song, report } or { ok: false, error }
//   exportPT3(song, options) -> { ok: true, offered: true, bytes, warnings } or
//     { ok: false, offered: false, error, issues, reasons }
//   keepPT3(bytes, song) -> true where an imported PT3 file is kept, so the
//     song saved as PT3 comes back as that file (byte for byte unedited;
//     only the edited parts written again when edited)
//     options { bars: false } to write each block as one pattern and every
//     channel stream, byte for byte as before (no bar sharing, EXP-008); by
//     default repeated bars and streams are stored once where that makes
//     the file smaller
//   isPT3(bytes)      -> true or false
//   parsePT3 / writePT3: the same, giving the song or the bytes directly and
//   throwing if it cannot be done.
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;
  // A PT3 file's channels A, B and C are chip 1's, in the chip's order, as
  // the song accessors give them (an import reads them into 1A, 1B, 1C).
  var CHIP = core.songChips.addressesFor(1);

  var SIGNATURE_PT = 'ProTracker 3.';
  var SIGNATURE_VT = 'Vortex Tracker II 1.0 module: ';
  var HEADER_BYTES = 0xca;          // the header up to and including the first position byte
  var FIRST_NOTE = 24;              // PT3 note 0 is C-1, which is note 24 in the app (spec section 14)
  var NOTES = 96;
  var UNSET_SPACING = 256;          // lines an entry lasts when no spacing has ever been set (section 17.1, reading 14)
  var MAX_ROWS = 256;               // the most rows the song model holds in one pattern
  var WRITE_VERSION = 6;

  // The note tables are in pt3-tables.js, measured from a reference player
  // (specification section 18). Which of them a file means depends on the
  // table number and the version in its header.
  function tuningFor(tableNumber, version) {
    var t = formats.pt3NoteTable(tableNumber, version);
    var set = t.set === 'old' ? ', older set' : (t.set === 'new' ? ', newer set' : '');
    return {
      kind: 'table',
      name: 'PT3 note table ' + tableNumber + ' (' + t.name + set + ')',
      firstNote: FIRST_NOTE,
      periods: t.periods,
      source: { format: 'pt3', table: tableNumber, version: version }
    };
  }

  function sameList(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  var EFFECT_NUMBER = { slide: 1, portamento: 2, samplePosition: 3, ornamentPosition: 4, onOff: 5, envelopeSlide: 8, speed: 9 };

  function startsWith(bytes, text) {
    if (bytes.length < text.length) return false;
    for (var i = 0; i < text.length; i++) if (bytes[i] !== text.charCodeAt(i)) return false;
    return true;
  }

  function isPT3(bytes) {
    if (!bytes || typeof bytes.length !== 'number' || bytes.length < HEADER_BYTES) return false;
    return startsWith(bytes, SIGNATURE_PT) || startsWith(bytes, SIGNATURE_VT);
  }

  // ------------------------------------------------------------------ import

  function ImportError(message) { this.message = message; }

  function importPT3(input) {
    try {
      var bytes = input instanceof Uint8Array ? input : new Uint8Array(input || []);
      return readFile(bytes);
    } catch (e) {
      if (e instanceof ImportError) return { ok: false, error: e.message };
      return { ok: false, error: 'The PT3 file is damaged and could not be read.' };
    }
  }

  function readFile(b) {
    if (!isPT3(b)) throw new ImportError('The file is not a PT3 song.');
    var warnings = [];
    // Each sentence also as an id and its values, for the interface's own
    // wording (help text Q.1 where it exists).
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };
    var at = function (i) {
      if (i < 0 || i >= b.length) throw new ImportError('The PT3 file is damaged: it ends before its data does.');
      return b[i];
    };
    var word = function (i) { return at(i) | (at(i + 1) << 8); };
    var text = function (start, length) {
      var s = '';
      for (var i = 0; i < length; i++) {
        var c = b[start + i];
        s += c >= 32 && c < 127 ? String.fromCharCode(c) : '?';
      }
      return s.replace(/\s+$/, '');
    };

    // ---- header (section 2)
    var vortex = startsWith(b, SIGNATURE_VT);
    var versionChar = b[0x0d];
    var version = !vortex && versionChar >= 0x30 && versionChar <= 0x39 ? versionChar - 0x30 : 6;
    var tableNumber = b[0x63];
    var speed = b[0x64];
    var loopPosition = b[0x66];
    var patternTable = word(0x67);

    if (tableNumber > 3) throw new ImportError('The PT3 file is damaged: it names note table ' + tableNumber + '.');
    if (patternTable >= b.length) throw new ImportError('The PT3 file is damaged: its pattern table lies outside the file.');

    var positions = [];
    for (var p = 0xc9; ; p++) {
      var v = at(p);
      if (v === 0xff) break;
      positions.push(Math.floor(v / 3));
    }
    if (positions.length === 0) throw new ImportError('The PT3 file has no positions.');
    if (positions.length !== b[0x65]) {
      say('position-count', { n: b[0x65], list: positions.length }, 'The header says ' + b[0x65] + ' positions but the position list holds ' + positions.length + '; the list is used.');
    }
    if (loopPosition >= positions.length) {
      say('loop-past-end', { n: loopPosition }, 'The loop position (' + loopPosition + ') is past the end of the song; the song loops to its start.');
      loopPosition = 0;
    }
    if (speed < 1) {
      say('speed-zero', null, 'The file gives a speed of 0; 1 is used.');
      speed = 1;
    }

    // ---- samples (section 3). PT3 sample n becomes the song's sample n - 1.
    var samplePointers = [];
    for (var s = 0; s < 32; s++) samplePointers.push(word(0x69 + s * 2));
    var ornamentPointers = [];
    for (var o = 0; o < 16; o++) ornamentPointers.push(word(0xa9 + o * 2));

    var used = { sample: 1, ornament: 0 };   // the highest numbers the patterns refer to

    // ---- patterns (section 5)
    // A channel keeps its line spacing from one pattern to the next, and has
    // none until a stream first sets it (section 17.1). So what a stream
    // means can depend on what was played before it: the patterns are read
    // in the order the song plays them, each with the spacing carried in.
    var patternCount = Math.max.apply(null, positions) + 1;
    var patterns = new Array(patternCount);
    var relies = [];            // per file pattern: which channels use the spacing carried in
    var setsOf = [];            // per song pattern: the spacing each channel leaves behind (null = as carried in)
    var variants = {};          // file pattern + the spacing it relies on -> song pattern
    var carried = [0, 0, 0];    // 0 = not set yet
    var carriedAt = [];
    var unsetStreams = 0;
    var split = {};             // file patterns that became more than one song pattern
    var splitCount = 0;
    var variantKey = function (n) {
      return n + ':' + [0, 1, 2].map(function (c) { return relies[n][c] ? carried[c] : '-'; }).join(',');
    };
    var filePositions = positions;
    positions = filePositions.map(function (n) {
      carriedAt.push(carried.slice());
      var index;
      var read = null;
      if (!relies[n]) {
        read = readPattern(b, at, word, patternTable + 6 * n, version, used, say, n, carried);
        relies[n] = read.relies;
        index = n;
      } else if (variants[variantKey(n)] === undefined) {
        // The same pattern, reached with a different spacing: it plays
        // differently, so the song gets a second pattern for it.
        var again = { sample: used.sample, ornament: used.ornament };
        read = readPattern(b, at, word, patternTable + 6 * n, version, again, function () {}, n, carried);
        used.sample = Math.max(used.sample, again.sample);
        used.ornament = Math.max(used.ornament, again.ornament);
        if (again.portamento) used.portamento = true;
        if (again.sampleZero) used.sampleZero = true;
        index = patterns.length;
        if (!split[n]) { split[n] = true; splitCount++; }
      }
      if (read) {
        patterns[index] = read.pattern;
        setsOf[index] = read.sets;
        variants[variantKey(n)] = index;
        unsetStreams += read.unset;
      } else {
        index = variants[variantKey(n)];
      }
      for (var c = 0; c < 3; c++) if (setsOf[index][c] !== null) carried[c] = setsOf[index][c];
      return index;
    });
    for (var n = 0; n < patternCount; n++) {
      // A pattern the song never plays: read on its own.
      if (!patterns[n]) patterns[n] = readPattern(b, at, word, patternTable + 6 * n, version, used, say, n, [0, 0, 0]).pattern;
    }
    if (unsetStreams) {
      // pt3.import.unset-spacing
      say('unset-spacing', { n: unsetStreams }, (unsetStreams === 1 ? '1 channel ends' : unsetStreams + ' channels end') +
        ' a line before the file has set a line spacing. ' +
        'Other players stay silent on such a channel until a later pattern sets one, and the app does the same.');
    }
    if (splitCount) {
      // pt3.import.split-pattern
      say('split-pattern', { n: splitCount }, splitCount === 1
        ? '1 pattern plays two ways depending on what came before it, so it is kept as two patterns.'
        : splitCount + ' patterns play two ways depending on what came before them, so each is kept as two patterns.');
    }
    // Over the loop the spacing carries on too. If that changes what a
    // pattern means the second time round, the model cannot hold both.
    var loopDiffers = false;
    for (var i = loopPosition; i < positions.length && !loopDiffers; i++) {
      for (var c = 0; c < 3; c++) {
        if (relies[filePositions[i]][c] && carried[c] !== carriedAt[i][c]) loopDiffers = true;
        if (setsOf[positions[i]][c] !== null) carried[c] = setsOf[positions[i]][c];
      }
    }
    if (loopDiffers) {
      // pt3.import.loop-differs
      say('loop-differs', null, 'A channel carries a different line spacing into the loop than it had the first time, ' +
        'so other players change the song after it loops. The app keeps the first way.');
    }

    var sampleCount = used.sample;
    for (s = 1; s < 32; s++) if (samplePointers[s] !== 0 && s > sampleCount) sampleCount = s;
    var samples = [];
    for (s = 1; s <= sampleCount; s++) samples.push(readSample(at, word, samplePointers[s], s, say));
    if (used.misaligned) {
      say('misaligned', { n: used.misaligned }, used.misaligned + ' channel(s) of a pattern do not end on the same line as the pattern does; they are cut or filled to fit.');
    }
    if (used.sampleZero) {
      say('sample-zero', null, 'The song uses sample 0, which PT3 does not normally have; sample 1 is used in its place.');
    }

    var ornamentCount = used.ornament + 1;
    for (o = 1; o < 16; o++) if (ornamentPointers[o] !== 0 && o + 1 > ornamentCount) ornamentCount = o + 1;
    var ornaments = [{ name: '', loop: 0, steps: [0] }];
    if (ornamentPointers[0] !== 0) {
      var zero = readOrnament(at, ornamentPointers[0], 0, say);
      if (zero.steps.length !== 1 || zero.steps[0] !== 0) {
        say('ornament-zero', null, 'Ornament 0 in the file is not empty; the app always treats ornament 0 as "no ornament".');
      }
    }
    for (o = 1; o < ornamentCount; o++) ornaments.push(readOrnament(at, ornamentPointers[o], o, say));

    // ---- tuning (sections 8 and 14)
    // A PT3 file is written at the Pentagon's rate (EDT-020): the song is
    // set on the Pentagon, so it keeps its own speeds there and, on another
    // machine, the tempo it had there (core.onMachine). That marks only the
    // frame rate its speeds were set at: the chip clock, and so every note's
    // pitch, stays the reference machine's, as the import has always given.
    var machineClock = core.machines.clockOf();
    var tuning = tuningFor(tableNumber, version);

    // ---- volume table (sections 9 and 18.2). The newer one is the app's
    // own rule, so only the older one has to travel with the song.
    var volume = formats.pt3VolumeTable(version);
    if (version < 6 && used.portamento) {
      say('old-glide', { v: version }, 'The file was saved by Pro Tracker 3.' + version + ' and uses glides; older versions start a glide slightly differently.');
    }

    var song = {
      formatVersion: core.SONG_FORMAT_VERSION,
      title: text(0x1e, 32),
      author: text(0x42, 32),
      target: { machine: 'PENTAGON', chips: 1, chipType: ['AY'], clock: machineClock, rate: 50, stereo: core.DEFAULT_STEREO, stereoWidth: core.DEFAULT_STEREO_WIDTH },
      tuning: tuning,
      speed: speed,
      rowsPerBeat: 4,
      timeSignature: { beats: 4, unit: 4 },
      key: { fifths: 0, mode: 'major' },
      keyUnknown: true,                // a PT3 holds no key: shown as not set until one is chosen
      scaleLock: false,
      volumeTable: volume.set === 'old'
        ? { name: 'PT3 volume table, older (before 3.5)', levels: volume.table, source: { format: 'pt3', version: version } }
        : undefined,
      positions: positions,
      loopPosition: loopPosition,
      patterns: patterns,
      samples: samples,
      ornaments: ornaments,
      parts: [],
      kits: [],
      chordTrack: [],
      sections: [],
      sources: [],
      meta: {
        createdWith: vortex ? 'Vortex Tracker II' : 'Pro Tracker 3.' + version,
        profile: 'game-safe'
      }
    };

    // A PT3 channel starts on the first sample (pt3-spec.md, "Starting state"):
    // a channel whose first note does not name one has it named there, so every
    // column's first note names its sound (FMT-033).
    core.nameFirstNotes(song);
    // Every instrument in the song's one sounds list under an id of its own,
    // every cell naming its instrument by that id (FMT-033).
    core.listInstruments(song);
    // Every instrument held in the stored shape: its lanes and the editor it belongs to (FMT-032).
    core.storeInstruments(song);

    var check = core.validateSong(song);
    if (!check.ok) throw new ImportError('The PT3 file holds something the app cannot use: ' + check.errors[0]);

    return {
      ok: true,
      song: song,
      report: {
        savedBy: vortex ? 'Vortex Tracker II' : 'Pro Tracker 3.' + version,
        version: version,
        noteTable: tableNumber,
        // 'old' or 'new' for tables 0, 2 and 3, which have two sets of
        // values chosen by the version; 'both' for table 1, which has one.
        noteTableSet: formats.pt3NoteTable(tableNumber, version).set,
        volumeTableSet: volume.set,
        patterns: patterns.length,
        samples: samples.length,
        ornaments: ornaments.length - 1,
        // Channels whose data did not end on the pattern's last line: 0 in a
        // well-formed file that has been read correctly.
        misalignedChannels: used.misaligned || 0,
        // Channel streams that end a line before any line spacing has been
        // set (section 17.1): 0 in every file a tracker or the app writes.
        unsetSpacing: unsetStreams,
        // File patterns that play differently depending on the spacing
        // carried into them, and so became more than one song pattern.
        splitPatterns: splitCount,
        loopDiffers: loopDiffers,
        warnings: warnings,
        notes: notes
      }
    };
  }

  function readSample(at, word, pointer, number, say) {
    var silent = { tone: false, noise: false, env: false, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 };
    if (pointer === 0) return { name: '', loop: 0, frames: [silent] };   // a gap in the numbering
    var loop = at(pointer);
    var length = at(pointer + 1);
    var frames = [];
    for (var i = 0; i < length; i++) {
      var b0 = at(pointer + 2 + i * 4);
      var b1 = at(pointer + 3 + i * 4);
      var pitch = word(pointer + 4 + i * 4);
      if (pitch >= 0x8000) pitch -= 0x10000;
      var offset = (b0 >> 1) & 0x1f;
      if (offset >= 16) offset -= 32;
      var noise = (b1 & 0x80) === 0;
      var frame = {
        tone: (b1 & 0x10) === 0,
        noise: noise,
        env: (b0 & 0x01) === 0,
        volume: b1 & 0x0f,
        pitch: pitch,
        noiseOffset: noise ? offset : 0,
        volumeSlide: (b0 & 0x80) ? ((b0 & 0x40) ? 1 : -1) : 0
      };
      if (!noise && offset !== 0) frame.envOffset = offset;
      if (b1 & 0x40) frame.pitchAccumulates = true;
      if (b1 & 0x20) frame.offsetAccumulates = true;
      frames.push(frame);
    }
    if (frames.length === 0) {
      say('sample-empty', { n: number }, 'Sample ' + number + ' is empty in the file; a silent sample is used.');
      return { name: '', loop: 0, frames: [silent] };
    }
    if (loop >= frames.length) {
      say('sample-loop', { n: number }, 'Sample ' + number + ' loops to a line it does not have; it loops on its last line.');
      loop = frames.length - 1;
    }
    return { name: '', loop: loop, frames: frames };
  }

  function readOrnament(at, pointer, number, say) {
    if (pointer === 0) return { name: '', loop: 0, steps: [0] };
    var loop = at(pointer);
    var length = at(pointer + 1);
    var steps = [];
    for (var i = 0; i < length; i++) {
      var v = at(pointer + 2 + i);
      steps.push(v >= 128 ? v - 256 : v);
    }
    if (steps.length === 0) {
      say('ornament-empty', { n: number }, 'Ornament ' + number + ' is empty in the file; an empty ornament is used.');
      return { name: '', loop: 0, steps: [0] };
    }
    if (loop >= steps.length) {
      say('ornament-loop', { n: number }, 'Ornament ' + number + ' loops to a step it does not have; it loops on its last step.');
      loop = steps.length - 1;
    }
    return { name: '', loop: loop, steps: steps };
  }

  // Reads one pattern: three byte streams, one per channel (section 5).
  // carried: the line spacing each channel brings with it (0 = never set).
  // -> { pattern, relies: [3 x bool], sets: [3 x spacing or null], unset: count }
  function readPattern(b, at, word, record, version, used, say, number, carried) {
    var pointers = [word(record), word(record + 2), word(record + 4)];
    var channels = [];
    var rows = 0;
    var relies = [];
    var sets = [];
    var unset = 0;
    for (var c = 0; c < 3; c++) {
      // Channel A decides how long the pattern is. B and C should end on the
      // same line; if one does not, the file is unusual (or misread), and
      // the report says so.
      var lines = readChannel(at, pointers[c], MAX_ROWS, version, used, carried[c], c === 0 ? MAX_ROWS : rows);
      var waiting = lines.relies && carried[c] === 0;   // reported on its own, not as a misfit
      relies.push(lines.relies);
      sets.push(lines.sets);
      if (waiting) unset += 1;
      if (c > 0 && !waiting && (lines.length !== rows || lines.truncated)) {
        used.misaligned = (used.misaligned || 0) + 1;
      }
      if (c === 0) {
        rows = lines.length;
        if (lines.truncated && !waiting) say('pattern-long', { n: number, max: MAX_ROWS }, 'Pattern ' + number + ' is longer than ' + MAX_ROWS + ' rows; the rest is left out.');
        if (rows === 0) {
          say('pattern-empty', { n: number }, 'Pattern ' + number + ' is empty in the file; one empty row is used.');
          rows = 1;
          lines = [null];
        }
      }
      while (lines.length < rows) lines.push(null);
      channels.push(lines.slice(0, rows));
    }
    var pattern = { rows: rows, channels: {} };
    CHIP.forEach(function (a, n) { core.songChips.setCellsAt(pattern, a, channels[n]); });
    return { pattern: pattern, relies: relies, sets: sets, unset: unset };
  }

  // carried: the channel's line spacing on entry (0 = never set in the song).
  // The result also says whether a line ended before this stream set a
  // spacing (relies) and the last spacing it set on a line that starts
  // inside the first rowLimit rows (sets; null if none).
  function readChannel(at, pointer, maxRows, version, used, carried, rowLimit) {
    var out = [];
    var pos = pointer;
    var spacing = carried;
    var setHere = false;
    out.relies = false;
    out.sets = null;
    while (out.length < maxRows) {
      if (at(pos) === 0x00) return out;                 // end of the stream
      var cell = {};
      var markers = [];
      var ended = false;
      while (!ended) {
        var v = at(pos++);
        if (v >= 0x01 && v <= 0x09) {
          markers.push(v);
        } else if (v === 0x10) {
          cell.envelope = 'off';
          cell.sample = sampleIndex(at(pos++) >> 1, used);
        } else if (v >= 0x11 && v <= 0x1f) {
          cell.envelope = { shape: shapeOf(v & 0x0f), period: (at(pos) << 8) | at(pos + 1) };
          pos += 2;
          cell.sample = sampleIndex(at(pos++) >> 1, used);
        } else if (v >= 0x20 && v <= 0x3f) {
          cell.noise = v - 0x20;
        } else if (v >= 0x40 && v <= 0x4f) {
          cell.ornament = ornamentIndex(v & 0x0f, used);
        } else if (v >= 0x50 && v <= 0xaf) {
          cell.note = FIRST_NOTE + (v - 0x50);
          ended = true;
        } else if (v === 0xb0) {
          cell.envelope = 'off';
        } else if (v === 0xb1) {
          spacing = at(pos++);
          if (spacing < 1) spacing = 1;
          setHere = true;
          if (out.length < rowLimit) out.sets = spacing;
        } else if (v >= 0xb2 && v <= 0xbf) {
          cell.envelope = { shape: v - 0xb1, period: (at(pos) << 8) | at(pos + 1) };
          pos += 2;
        } else if (v === 0xc0) {
          cell.note = 'off';
          ended = true;
        } else if (v >= 0xc1 && v <= 0xcf) {
          cell.volume = v & 0x0f;
        } else if (v === 0xd0) {
          ended = true;
        } else if (v >= 0xd1 && v <= 0xef) {
          cell.sample = sampleIndex(v - 0xd0, used);
        } else if (v >= 0xf0) {
          cell.ornament = ornamentIndex(v & 0x0f, used);
          cell.sample = sampleIndex(at(pos++) >> 1, used);
          cell.envelope = 'off';
        }
        // 0x00 in the middle of a line, and 0x0a to 0x0f, are not used: skipped.
      }

      // The effects' parameters follow the line-ending byte, last marker
      // first; each effect takes effect in the order it is read (section 5).
      var effects = [];
      for (var m = markers.length - 1; m >= 0; m--) {
        var marker = markers[m];
        if (marker === 1) {
          var delay = at(pos);
          var step = signed16(at(pos + 1) | (at(pos + 2) << 8));
          pos += 3;
          // From version 7 a delay of 0 still slides, every frame.
          if (delay === 0 && version >= 7) delay = 1;
          effects.push({ type: 'slide', delay: delay, step: step });
        } else if (marker === 2) {
          effects.push({ type: 'portamento', delay: at(pos), step: Math.abs(signed16(at(pos + 3) | (at(pos + 4) << 8))) });
          pos += 5;
          used.portamento = true;
        } else if (marker === 3) {
          effects.push({ type: 'samplePosition', line: at(pos++) });
        } else if (marker === 4) {
          effects.push({ type: 'ornamentPosition', step: at(pos++) });
        } else if (marker === 5) {
          effects.push({ type: 'onOff', on: at(pos), off: at(pos + 1) });
          pos += 2;
        } else if (marker === 8) {
          effects.push({ type: 'envelopeSlide', delay: at(pos), step: signed16(at(pos + 1) | (at(pos + 2) << 8)) });
          pos += 3;
        } else if (marker === 9) {
          var frames = at(pos++);
          if (frames >= 1) effects.push({ type: 'speed', frames: frames });
        }
        // markers 6 and 7 have no effect and no parameters
      }
      if (effects.length) cell.effects = effects;

      if (!setHere) out.relies = true;
      var lasts = spacing === 0 ? UNSET_SPACING : spacing;
      out.push(Object.keys(cell).length ? cell : null);
      for (var gap = 1; gap < lasts && out.length < maxRows; gap++) out.push(null);
    }
    if (at(pos) !== 0x00) out.truncated = true;
    return out;
  }

  function signed16(v) { return v >= 0x8000 ? v - 0x10000 : v; }

  // Envelope shapes 1 to 14 are the ones the model holds. 15 behaves on the
  // chip exactly as 4 does, and 0 as 1.
  function shapeOf(n) {
    if (n === 15) return 4;
    if (n === 0) return 1;
    return n;
  }

  function sampleIndex(number, used) {
    if (number < 1) { used.sampleZero = true; return 0; }
    if (number > 31) number = 31;
    if (number > used.sample) used.sample = number;
    return number - 1;
  }

  function ornamentIndex(number, used) {
    if (number > used.ornament) used.ornament = number;
    return number;
  }

  // ------------------------------------------------------------------ export

  // PT3 for every song that fits it (EXP-012, D0k, 17 December 2026):
  // whether a song is offered PT3 is read from what its cells play, never
  // from the view that wrote it. An imported PT3 still in its own tables
  // comes back as the file it was (keptFile). A song of cells that PT3 can
  // hold as it is is written cell for cell. Any other song goes to the
  // fitter (pt3-fit.js, ADR-0016), which writes a file only when it plays
  // every frame exactly as the app does, and otherwise refuses with the
  // reasons (capacity, another player rate, more than one chip, a frame
  // that does not match). No approximated PT3 is ever written (pt3-spec.md
  // 16.4 step 9). Every result says whether PT3 is offered (core.pt3Offer):
  // offered where a file is given, not offered with the fit's reasons.
  // exportPT3Any is the same writer (kept for the tests and tools).
  function exportPT3(song, options) { return run(exportPT3Steps(song, options)); }
  function exportPT3Any(song, options) { return run(exportPT3AnySteps(song, options)); }
  function run(steps) {
    var r = steps.next();
    while (!r.done) r = steps.next();
    return r.value;
  }
  // The same in steps (a generator; the fitter yields after each placement
  // it tries), for the export dialog to run in slices (D0k, 9 December 2026).
  function* exportPT3Steps(song, options) {
    var r = yield* exportPT3AnySteps(song, options);
    var offer = core.pt3Offer(r);
    r.offered = offer.offered;
    if (!offer.offered) r.reasons = offer.reasons;
    return r;
  }
  // Between its stages it yields where the paced run's time would be up by the next part
  // (core.pacedDueAhead, UIX-023), so the fit of a long song is ended by time.
  function* exportPT3AnySteps(song, options) {
    var valid = song && typeof song === 'object' ? core.validateSong(song) : { ok: false, errors: ['there is no song'] };
    if (!valid.ok) {
      var why = 'The song is not valid: ' + valid.errors[0];
      return { ok: false, error: 'This song cannot be saved as PT3: ' + why, issues: [why] };
    }
    // PT3 keeps its own limits (FMT-039, FMT-040): a song holding more
    // instruments or ornaments than PT3, or a longer instrument or ornament,
    // is not offered as PT3, each limit named (pastLimits); it saves as .xay.
    var past = pastLimits(song);
    if (past.length) return formats.pt3Refused(past, { path: 'limits', fits: false });
    if (core.pacedDueAhead()) yield;
    // An instrument's own envelope is written as the envelope of each note
    // it starts on, as the song plays it (sequencer.js).
    song = core.withInstrumentEnvelopes(song);
    // A note keeping the slide (scene-features spec 0.2) is written as a
    // copy of its sound carrying the amount, where that plays every frame
    // the same (scene.js); otherwise the fitter follows the frames.
    if (core.keptSlidesAsSounds) song = core.keptSlidesAsSounds(song) || song;
    // A tempo played true (EDT-020) is written as PT3's speed effect on the
    // rows where the speed changes; where that cannot play the same, the
    // fitter decides from the frames.
    var plain = core.explicitSpeeds(song);
    if (core.pacedDueAhead()) yield;
    var bars = !(options && options.bars === false);
    var cells = plain ? yield* smallestCellsSteps(plain, bars) : null;
    if (cells) return cells;
    if (!formats.fitPT3Steps) return { ok: false, error: 'This song cannot be saved as PT3: the PT3 fitter is not loaded.', issues: [] };
    // splits and tails false: the rows alone, the samples as they are.
    return yield* formats.fitPT3Steps(song, { bars: bars, splits: options && options.splits, tails: options && options.tails });
  }

  // The limits PT3 holds that a song's own lists go past (FMT-039, FMT-040;
  // core.SONG_LIMITS holds the song's own): as the fitter's reasons, from
  // the same findings Pro's live marks show (core.pt3Findings). The
  // instruments counted as too long are the tables the user sets the length
  // of; a lane sound is the fitter's to decide from its frames, as before.
  //   -> [{ id: 'reason.samples' | 'reason.ornaments' | 'reason.sample-length'
  //         | 'reason.ornament-length', values: { n, max } }]
  function pastLimits(song) {
    var L = core.PT3_LIMITS;
    var out = [], long = 0, longOrnaments = 0;
    core.pt3Findings(song).forEach(function (f) {
      if (f.id === 'samples') out.push({ id: 'reason.samples', values: { n: f.values.n, max: f.values.max } });
      else if (f.id === 'ornaments') out.push({ id: 'reason.ornaments', values: { n: f.values.n, max: f.values.max } });
      else if (f.id === 'sample-length' && !core.isLaneSound(song.samples[f.sound])) long += 1;
      else if (f.id === 'ornament-length') longOrnaments += 1;
    });
    if (long) out.push({ id: 'reason.sample-length', values: { n: long, max: L.sampleLength } });
    if (longOrnaments) out.push({ id: 'reason.ornament-length', values: { n: longOrnaments, max: L.ornamentLength } });
    return out;
  }

  // The cells path with bar sharing (EXP-008, D0k, 2 December 2026): the
  // song as it is, and split at bar lines both ways (bars.js), each written
  // where PT3 holds it; the smallest file is kept, the song as it is on a
  // tie. A split plays every frame as the song (bars.js checks it), so the
  // file plays the same. report.bars: 'all' or 'repeats' where a split was
  // kept, else null.
  function* smallestCellsSteps(song, bars) {
    var best = exportCells(song, bars);
    if (!best) return null;
    // An imported PT3 still in its own note table and volume table is
    // written from the file it came from (keptFile), before any bar split.
    if (best.fromSource) {
      var kept = keptFile(song);
      if (kept) return kept;
    }
    delete best.fromSource;
    best.report.bars = null;
    if (!bars || !formats.splitBarsSteps) return best;
    var modes = ['repeats', 'all'];
    for (var i = 0; i < modes.length; i++) {
      var mode = modes[i];
      if (core.pacedDueAhead()) yield;
      var split = yield* formats.splitBarsSteps(song, mode);
      if (split && core.pacedDueAhead()) yield;
      var r = split ? exportCells(split, true) : null;
      if (r && r.bytes.length < best.bytes.length) { delete r.fromSource; r.report.bars = mode; best = r; }
    }
    return best;
  }

  // ---- an imported PT3 is not altered (EXP-012; pt3-spec.md 16.4 step 10)
  //
  // A PT3 file the user imports is kept, with the song it became
  // (keepPT3, called by the import once the song is final). Saved as PT3
  // while it still names that file's note table and volume table:
  //   - unedited, the file comes back byte for byte;
  //   - edited, it is the same file with only the edited patterns, samples
  //     and ornaments written again (and the header's title, author, speed,
  //     loop and positions where those were edited). Every other pattern
  //     stream, sample and ornament keeps its bytes. The file is read back
  //     and every pattern, as played, and every sample and ornament checked
  //     against the song; a pattern that reads differently (a stream that
  //     leans on the line spacing the pattern before leaves, section 17.1)
  //     is written again too.
  // Kept for this session only, the most recent KEPT_FILES files [A: the
  // imports a session holds open; each at most 65,535 bytes]. A song saved
  // in a project and opened again is written from its cells, as before.
  var KEPT_FILES = 16;
  var keptFiles = [];

  // The song as the writer meets it (exportPT3AnySteps), so a song and the
  // file's song are compared alike.
  function asWritten(song) {
    var s = core.withInstrumentEnvelopes(song);
    if (core.keptSlidesAsSounds) s = core.keptSlidesAsSounds(s) || s;
    return core.explicitSpeeds(s);
  }
  // What each part of a song is, as the bytes the writer gives it: the
  // three streams of each pattern, each sample, each ornament.
  function piecesOf(song) {
    var streams = function (p) {
      return CHIP.map(function (a) {
        var out = [];
        writeChannel(core.songChips.cellsAt(p, a), p.rows, function (v) { out.push(v & 0xff); }, 0);
        return out;
      });
    };
    var patterns = song.patterns.map(streams);
    return {
      patterns: patterns,
      patternKeys: patterns.map(function (p) { return p.map(function (x) { return x.join(','); }).join('|'); }),
      samples: song.samples.map(function (x) { return sampleBytes(x).join(','); }),
      ornaments: song.ornaments.map(function (x) { return ornamentBytes(x).join(','); }),
      positions: song.positions.join(','),
      title: song.title || '',
      author: song.author || '',
      speed: song.speed,
      loopPosition: core.loopOf(song).start.position
    };
  }
  function sameTables(a, b) {
    var x = a.tuning && a.tuning.source;
    var y = b.tuning && b.tuning.source;
    if (!x || !y || x.format !== 'pt3' || y.format !== 'pt3' || x.table !== y.table || x.version !== y.version) return false;
    if (!sameList(a.tuning.periods, b.tuning.periods)) return false;
    var la = a.volumeTable ? a.volumeTable.levels : null;
    var lb = b.volumeTable ? b.volumeTable.levels : null;
    if (!la || !lb) return !la && !lb;
    for (var v = 0; v < la.length; v++) if (!sameList(la[v], lb[v])) return false;
    return la.length === lb.length;
  }

  // Keeps an imported PT3 file and the song it became. -> true where kept.
  function keepPT3(bytes, song) {
    if (!isPT3(bytes) || !song || !Array.isArray(song.patterns)) return false;
    var copy = JSON.parse(JSON.stringify(song));
    var plain = asWritten(copy);
    if (!plain) return false;
    var entry = { bytes: Uint8Array.from(bytes), song: copy, pieces: piecesOf(plain), filePatterns: filePatternCount(bytes) };
    keptFiles = [entry].concat(keptFiles.filter(function (e) { return !sameBytes(e.bytes, entry.bytes); })).slice(0, KEPT_FILES);
    return true;
  }
  function sameBytes(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  // The patterns a file holds: the highest pattern its positions play.
  function filePatternCount(b) {
    var most = 0;
    for (var p = 0xc9; p < b.length && b[p] !== 0xff; p++) most = Math.max(most, Math.floor(b[p] / 3) + 1);
    return most;
  }

  // The kept file for this song, or null: the file kept whose note table
  // and volume table the song still has, and which shares the most parts
  // with it (the latest on a tie).
  function keptFile(song) {
    var mine = null;
    var best = null;
    keptFiles.forEach(function (e) {
      if (!sameTables(song, e.song)) return;
      if (!mine) mine = piecesOf(song);
      var score = 0;
      mine.patternKeys.forEach(function (k) { if (e.pieces.patternKeys.indexOf(k) !== -1) score++; });
      mine.samples.forEach(function (k, i) { if (e.pieces.samples[i] === k) score++; });
      mine.ornaments.forEach(function (k, i) { if (e.pieces.ornaments[i] === k) score++; });
      if (score > 0 && (!best || score > best.score)) best = { entry: e, score: score };
    });
    if (!best) return null;
    var e = best.entry;
    var was = e.pieces;
    var same = function (a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); };
    if (same(mine.patternKeys, was.patternKeys) && same(mine.samples, was.samples) && same(mine.ornaments, was.ornaments) &&
        mine.positions === was.positions && mine.title === was.title && mine.author === was.author &&
        mine.speed === was.speed && mine.loopPosition === was.loopPosition) {
      var whole = Uint8Array.from(e.bytes);
      return { ok: true, bytes: whole, files: [whole], warnings: [], notes: [], tuning: null, report: { path: 'kept', fits: true, kept: 'whole', bars: null } };
    }
    // Edited: the file with the edited parts written again. A stream that
    // reads differently in its new place is written again too, until the
    // file reads back as the song.
    var again = {};
    for (var tries = 0; tries <= song.patterns.length; tries++) {
      var made = splice(song, mine, e, again);
      if (!made) return null;
      var wrong = misread(made.bytes, song, mine);
      if (wrong === null) return null;
      if (!wrong.length) {
        var bytes = Uint8Array.from(made.bytes);
        return { ok: true, bytes: bytes, files: [bytes], warnings: made.warnings, notes: made.notes, tuning: null,
          report: { path: 'kept', fits: true, kept: 'edited', bars: null, written: made.written } };
      }
      var more = false;
      wrong.forEach(function (pi) { if (!again[pi]) { again[pi] = true; more = true; } });
      if (!more) return null;
    }
    return null;
  }

  // The kept file with the song's edits. `again`: song patterns to write
  // again even where a kept stream holds the same. -> { bytes (array),
  // warnings, notes, written: { patterns, samples, ornaments } } or null.
  function splice(song, mine, e, again) {
    var b = e.bytes;
    var was = e.pieces;
    var warnings = [];
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };
    var word = function (i) { return b[i] | (b[i + 1] << 8); };
    var posEnd = 0xc9;
    while (posEnd < b.length && b[posEnd] !== 0xff) posEnd++;
    if (posEnd >= b.length) return null;
    posEnd++;                                   // past the 0xff
    // The header, the new position list, then the file's own data as it
    // was, every pointer into it moved by `shift`.
    var out = Array.prototype.slice.call(b, 0, 0xc9);
    var text = function (at, value, length) {
      for (var i = 0; i < length; i++) {
        var c = i < value.length ? value.charCodeAt(i) : 32;
        out[at + i] = c >= 32 && c < 127 ? c : 0x3f;
      }
      return value.length > length;
    };
    if (mine.title !== was.title && text(0x1e, mine.title, 32)) say('title-long', { max: 32 }, 'The title is longer than 32 characters; PT3 keeps the first 32.');
    if (mine.author !== was.author && text(0x42, mine.author, 32)) say('author-long', { max: 32 }, 'The author is longer than 32 characters; PT3 keeps the first 32.');
    if ((mine.title !== was.title || mine.author !== was.author) && /[^\x20-\x7e]/.test(mine.title + mine.author)) {
      say('plain-letters', null, 'PT3 holds plain English letters only; other characters in the title or author are written as "?".');
    }
    out[0x64] = song.speed & 0xff;
    // PT3 always loops: a song with no loop point loops to its first position (core.loopOf).
    out[0x66] = core.loopOf(song).start.position & 0xff;
    if (mine.positions === was.positions && e.filePatterns === e.song.patterns.length) {
      for (var p = 0xc9; p < posEnd; p++) out.push(b[p]);
    } else {
      song.positions.forEach(function (x) { out.push((x * 3) & 0xff); });
      out.push(0xff);
      out[0x65] = song.positions.length & 0xff;
    }
    var shift = out.length - posEnd;
    var moved = function (ptr) { return ptr >= posEnd ? ptr + shift : ptr; };
    for (var i = posEnd; i < b.length; i++) out.push(b[i]);
    var setWord = function (at, v) { out[at] = v & 0xff; out[at + 1] = (v >> 8) & 0xff; };
    var written = { patterns: [], samples: [], ornaments: [] };

    // ---- patterns: each song pattern points at the kept streams of the
    // file pattern it equals, else at its streams written again.
    var oldTable = word(0x67);
    var filePatterns = Math.min(e.filePatterns, was.patternKeys.length);
    var streamOf = function (fi) { return [0, 1, 2].map(function (c) { return moved(word(oldTable + fi * 6 + c * 2)); }); };
    var tableAt;
    if (song.patterns.length <= e.filePatterns && oldTable + song.patterns.length * 6 <= b.length) tableAt = moved(oldTable);
    else {
      tableAt = out.length;
      for (i = 0; i < song.patterns.length * 6; i++) out.push(0);
      setWord(0x67, tableAt);
    }
    if (tableAt === moved(oldTable)) setWord(0x67, tableAt);
    mine.patternKeys.forEach(function (key, pi) {
      var fi = -1;
      if (!again[pi]) {
        if (pi < filePatterns && was.patternKeys[pi] === key) fi = pi;
        else for (var j = 0; j < filePatterns && fi < 0; j++) if (was.patternKeys[j] === key) fi = j;
      }
      var at;
      if (fi >= 0) at = streamOf(fi);
      else {
        written.patterns.push(pi);
        at = mine.patterns[pi].map(function (stream) {
          var start = out.length;
          stream.forEach(function (v) { out.push(v); });
          return start;
        });
      }
      for (var c = 0; c < 3; c++) setWord(tableAt + pi * 6 + c * 2, at[c]);
    });

    // ---- samples (the song's sample n is PT3 sample n + 1) and ornaments:
    // a pointer kept where the part is the same, else the part written again
    // at the end; a part the song no longer has points nowhere.
    var parts = function (list, was, pointersAt, first, count, bytesOf, into) {
      for (var n = 0; n < count; n++) {
        var slot = pointersAt + (n + first) * 2;
        if (n >= list.length) { setWord(slot, 0); continue; }
        if (was[n] === list[n]) { setWord(slot, moved(word(slot))); continue; }
        into.push(n);
        setWord(slot, out.length);
        bytesOf(n).forEach(function (v) { out.push(v); });
      }
    };
    parts(mine.samples, was.samples, 0x69, 1, 31, function (n) { return sampleBytes(song.samples[n]); }, written.samples);
    // A sample pointer 0 (the file's own gap) stays 0.
    setWord(0x69, moved(word(0x69)));
    parts(mine.ornaments, was.ornaments, 0xa9, 0, 16, function (n) { return ornamentBytes(song.ornaments[n]); }, written.ornaments);
    if (out.length > 65535) return null;
    return { bytes: out, warnings: warnings, notes: notes, written: written };
  }

  // Which song patterns the bytes read back differently, as played; [] when
  // the file reads back as the song, null when it cannot be read or its
  // samples, ornaments, speed or loop differ.
  function misread(bytes, song, mine) {
    var back = importPT3(Uint8Array.from(bytes));
    if (!back.ok) return null;
    // Read back, its cells name the instruments by id (FMT-033): compared as the writer meets them, by place.
    var got = piecesOf(core.instrumentsByPlace(back.song));
    if (back.song.speed !== song.speed || back.song.loopPosition !== core.loopOf(song).start.position) return null;
    if (back.song.positions.length !== song.positions.length) return null;
    for (var n = 0; n < mine.samples.length; n++) if (got.samples[n] !== mine.samples[n]) return null;
    for (n = 0; n < mine.ornaments.length; n++) if (got.ornaments[n] !== mine.ornaments[n]) return null;
    var wrong = [];
    song.positions.forEach(function (pi, i) {
      if (got.patternKeys[back.song.positions[i]] !== mine.patternKeys[pi] && wrong.indexOf(pi) === -1) wrong.push(pi);
    });
    return wrong;
  }

  // The present exporter: the song's own cells, samples and ornaments, or
  // null when the song needs the fitter.
  function exportCells(song, share) {
    if (song.patterns.some(core.hasPartNotes)) return null;
    // A PT3 channel has one column: extra columns go through the fitter,
    // which writes a PT3 only where it plays exactly (EDT-022, EXP-012).
    if (core.hasColumnNotes && core.hasColumnNotes(song)) return null;
    // So do cells naming a song sound (layout 14), which PT3's cells cannot name.
    if (core.hasSoundCells && core.hasSoundCells(song)) return null;
    // So do notes ending with a release (FMT-036), which PT3 has no item for.
    if (core.hasNoteReleases && core.hasNoteReleases(song)) return null;
    var compat = core.pt3Compatibility(song);
    if (!compat.compatible) return null;
    // A PT3 player sets the noise in the order A, B, C: a song whose own
    // noise order changes a frame goes to the fitter, which follows the frames.
    if (core.noiseOrderMatters(song)) return null;
    // A note still keeping the slide: PT3 clears it on every note, so the fitter.
    if (core.hasKeptSlides(song)) return null;
    // A lane sound is written as the table sound that plays every frame
    // the same (SND-027); the check above refuses one that has none.
    song = core.lanesAsTables(song);
    var warnings = [];
    // Each sentence also as an id and its values (help text Q.2 and Q.4).
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };

    // What a PT3 byte can hold and the model can exceed: the same cell
    // checks as Pro's live marks (core.pt3Findings).
    if (core.pt3Findings(song).some(function (f) { return f.id === 'note-high' || f.id === 'effect-value'; })) return null;

    // ---- which note table the file names, and how far the notes are moved
    // (spec section 16.1)
    var tableNumber = 1;
    var shift = 0;
    var tuningReport = null;
    var version = WRITE_VERSION;
    var fromSource = false;
    var source = song.tuning && song.tuning.kind === 'table' ? song.tuning.source : null;
    if (source && source.format === 'pt3' && source.table >= 0 && source.table <= 3 &&
        source.version === Math.floor(source.version) && source.version >= 0 && source.version <= 9 &&
        sameList(song.tuning.periods, formats.pt3NoteTable(source.table, source.version).periods)) {
      // The song came from a PT3 and still has that file's note table: it
      // is written with the file's own version, so the file names exactly
      // the table the song means, and its notes stay as they are.
      tableNumber = source.table;
      version = source.version;
      fromSource = true;
    } else {
      // The app's own tuning, or a table that has been changed: written as
      // the app's version, in the nearest table that version has.
      tuningReport = chooseTable(song);
      if (tuningReport) {
        tableNumber = tuningReport.table;
        shift = tuningReport.shift;
        version = tuningReport.version;
        sayTuning(say, tableNumber, shift, tuningReport.largestCents);
        sayFar(say, tuningReport);
      }
    }

    // The version written also decides the volume table a player uses. A
    // song from a PT3, written with its own version, keeps its table. Say
    // so only when the file will mean a different table from the song's:
    // in practice a song with the older table that has been retuned and
    // is therefore written as 3.6. (Channel volume 0 cannot be asked for
    // in a PT3 file, so that row is not compared.)
    var fileVolume = formats.pt3VolumeTable(version);
    var songLevels = song.volumeTable ? song.volumeTable.levels : formats.PT3_VOLUME_TABLES['new'];
    var sameVolume = true;
    for (var cv = 1; cv < 16 && sameVolume; cv++) sameVolume = sameList(songLevels[cv], fileVolume.table[cv]);
    if (!sameVolume) {
      var older = formats.PT3_VOLUME_TABLES['old'];
      var songIsOlder = true;
      for (cv = 1; cv < 16 && songIsOlder; cv++) songIsOlder = sameList(songLevels[cv], older[cv]);
      var tail = ' Quiet sounds may be one step louder or softer.';
      if (songIsOlder) {
        // pt3.export.volume-older
        say('volume-older', { v: version }, 'This song uses the older PT3 volume table, and the file is written as version 3.' + version +
          ', which uses the newer one.' + tail);
      } else if (!song.volumeTable) {
        // pt3.export.volume-own
        say('volume-own', { v: version }, 'This song uses the app\'s own volume rule, and a PT3 file of version 3.' + version +
          ' always uses the older PT3 table.' + tail);
      } else {
        // pt3.export.volume-other: a table that is neither of PT3's two.
        say('volume-other', { v: version, set: fileVolume.set === 'old' ? 'older' : 'newer' }, 'This song uses a volume table of its own, and a PT3 file of version 3.' + version +
          ' always uses the ' + (fileVolume.set === 'old' ? 'older' : 'newer') + ' PT3 table.' + tail);
      }
    }

    var out = writeSong(song, tableNumber, version, shift, say, share);
    // Too large for one file: the fitter says so (EXP-012).
    if (out.length > 65535) return null;
    var bytes = Uint8Array.from(out);
    var made = { ok: true, bytes: bytes, files: [bytes], warnings: warnings, notes: notes, tuning: tuningReport, report: { path: 'cells', fits: true } };
    // Still in the note table and volume table of the PT3 file it came from.
    if (fromSource && !notes.length) made.fromSource = true;
    return made;
  }

  // What the export says about the note table and shift it chose (section
  // 16.1): the notes moved, and the largest difference in pitch left.
  function sayTuning(say, tableNumber, shift, largestCents) {
    var cents = Math.round(largestCents);
    if (shift !== 0) {
      // pt3.export.tuning
      say('tuning', { n: Math.abs(shift), way: shift > 0 ? 'higher' : 'lower', t: tableNumber, c: cents }, 'Notes are written ' + Math.abs(shift) + ' semitone' + (Math.abs(shift) === 1 ? '' : 's') + ' ' +
        (shift > 0 ? 'higher' : 'lower') + ' and the file names note table ' + tableNumber +
        ', so that it sounds the same in other players. ' +
        'Largest difference in pitch: ' + cents + (cents === 1 ? ' cent.' : ' cents.'));
    } else if (cents > 0) {
      // pt3.export.tuning-unmoved
      say('tuning-unmoved', { t: tableNumber, c: cents }, 'The file names note table ' + tableNumber + ' and the notes are written as they are. ' +
        'PT3 players use that table\'s tuning. Largest difference in pitch: ' + cents + (cents === 1 ? ' cent.' : ' cents.'));
    }
  }

  // The bytes of a PT3 file holding `song` (cells, samples, ornaments,
  // positions, speed, title and author) under note table `tableNumber`, as
  // version 3.`version`, every note moved by `shift` semitones. `say` hears
  // what the header could not hold.
  function writeSong(song, tableNumber, version, shift, say, share) {
    var out = [];
    var put = function (v) { out.push(v & 0xff); };
    var putWord = function (v) { put(v); put(v >> 8); };
    var putText = function (text, length) {
      var cut = false;
      for (var i = 0; i < length; i++) {
        var c = i < text.length ? text.charCodeAt(i) : 32;
        put(c >= 32 && c < 127 ? c : 0x3f);
      }
      if (text.length > length) cut = true;
      return cut;
    };

    // ---- header (sections 2 and 10)
    putText(SIGNATURE_PT, 13);
    put(0x30 + version);
    putText(' compilation of ', 16);
    if (putText(song.title, 32)) say('title-long', { max: 32 }, 'The title is longer than 32 characters; PT3 keeps the first 32.');
    putText(' by ', 4);
    if (putText(song.author, 32)) say('author-long', { max: 32 }, 'The author is longer than 32 characters; PT3 keeps the first 32.');
    if (/[^\x20-\x7e]/.test(song.title + song.author)) say('plain-letters', null, 'PT3 holds plain English letters only; other characters in the title or author are written as "?".');
    put(0x20);
    put(tableNumber);
    put(song.speed);
    put(song.positions.length);
    // PT3 always loops: a song with no loop point loops to its first position (core.loopOf).
    put(core.loopOf(song).start.position);
    var patternTableAt = out.length;
    putWord(0);                                   // filled in below
    var samplePointersAt = out.length;
    for (var i = 0; i < 32; i++) putWord(0);
    var ornamentPointersAt = out.length;
    for (i = 0; i < 16; i++) putWord(0);
    song.positions.forEach(function (p) { put(p * 3); });
    put(0xff);

    var setWord = function (where, v) { out[where] = v & 0xff; out[where + 1] = (v >> 8) & 0xff; };

    // ---- pattern table, then the streams
    setWord(patternTableAt, out.length);
    var tableAt = out.length;
    for (i = 0; i < song.patterns.length * 3; i++) putWord(0);
    // A channel's stream written the same as one already written is not
    // written again: the pattern points at the first (bar sharing, EXP-008;
    // `share` false writes every stream, as before).
    var streamAt = {};
    song.patterns.forEach(function (pattern, pi) {
      for (var c = 0; c < 3; c++) {
        var stream = [];
        writeChannel(core.songChips.cellsAt(pattern, CHIP[c]), pattern.rows, function (v) { stream.push(v & 0xff); }, shift);
        var key = stream.join(',');
        if (!share || streamAt[key] === undefined) {
          streamAt[key] = out.length;
          stream.forEach(put);
        }
        setWord(tableAt + pi * 6 + c * 2, streamAt[key]);
      }
    });

    // ---- samples: the song's sample n is PT3 sample n + 1
    song.samples.forEach(function (sample, si) {
      setWord(samplePointersAt + (si + 1) * 2, out.length);
      sampleBytes(sample).forEach(put);
    });

    // ---- ornaments
    song.ornaments.forEach(function (ornament, oi) {
      setWord(ornamentPointersAt + oi * 2, out.length);
      ornamentBytes(ornament).forEach(put);
    });
    return out;
  }

  // One sample as PT3 bytes (section 3): its loop, its length, four bytes a
  // line; its lines read from its form (core.instrumentForm.linesOf).
  function sampleBytes(smp) {
    var sample = App.core.instrumentForm.linesOf(smp) || App.core.instrumentForm.tableLines(smp);
    var out = [sample.loop & 0xff, sample.frames.length & 0xff];
    sample.frames.forEach(function (f) {
      var offset = f.noise ? f.noiseOffset : (f.envOffset || 0);
      var b0 = ((offset & 0x1f) << 1) | (f.env ? 0 : 1);
      if (f.volumeSlide !== 0) b0 |= 0x80 | (f.volumeSlide > 0 ? 0x40 : 0);
      var b1 = (f.volume & 0x0f) | (f.tone ? 0 : 0x10) | (f.offsetAccumulates ? 0x20 : 0) |
        (f.pitchAccumulates ? 0x40 : 0) | (f.noise ? 0 : 0x80);
      out.push(b0 & 0xff, b1 & 0xff, f.pitch & 0xff, (f.pitch >> 8) & 0xff);
    });
    return out;
  }
  // One ornament as PT3 bytes (section 4): its loop, its length, a byte a step.
  function ornamentBytes(ornament) {
    var out = [ornament.loop & 0xff, ornament.steps.length & 0xff];
    ornament.steps.forEach(function (s) { out.push(s & 0xff); });
    return out;
  }

  // The note tables a file can name: the four tables in both sets
  // (specification section 8), the older set as version 3.3 and the newer
  // as 3.6 (D0k, 8 December 2026, replacing section 16.1's "the newer set,
  // as 3.6"). Table 1 is the same in both sets and is named once, as 3.6.
  // `sets`: the sets allowed ('new', 'old'); both when not given.
  var OLDER_VERSION = 3;
  function knownTables(sets) {
    var out = [];
    (sets || ['new', 'old']).forEach(function (set) {
      var version = set === 'old' ? OLDER_VERSION : WRITE_VERSION;
      [0, 1, 2, 3].forEach(function (number) {
        if (number === 1 && set === 'old') return;
        out.push({ number: number, version: version, set: set, periods: formats.pt3NoteTable(number, version).periods });
      });
    });
    return out;
  }

  // Further than this from the app's pitch, a note is named in the export's
  // warning (D0k, 8 December 2026; 50 cents [A], a quarter of a tone: half
  // way to the next note).
  var FAR_CENTS = 50;

  // For a song in the app's own tuning: the note table, set and
  // whole-semitone shift that together come closest to the app. The
  // distance is the largest, over every note the song uses, of the
  // difference in cents between the app's pitch for the note and the
  // table's pitch for the note moved by the shift; the smallest wins (D0k,
  // 8 December 2026, replacing section 16.1's average). On a tie: the
  // smaller average, then the smaller shift, then the newer set. Only
  // shifts that keep every note within C-1 to B-8 are considered; a song
  // that reaches here is already within that range (the compatibility
  // check), so "not moved" always fits and there is always an answer. A
  // song in the app's own volume rule or the newer volume table is
  // written in the newer set only: version 3.3 also means the older volume
  // table, which its cells' volumes would then play by. Returns null for a
  // song with no notes.
  //   -> { table, version, set, shift, averageCents, largestCents, notes, far }
  function chooseTable(song) {
    var period = core.songPeriodLookup(song);
    var seen = {};
    var notes = [];
    song.patterns.forEach(function (p) {
      core.songChips.forEachCells(p, function (ch) {
        ch.forEach(function (cell) {
          if (cell && typeof cell.note === 'number' && !seen[cell.note]) {
            seen[cell.note] = true;
            notes.push(cell.note);
          }
        });
      });
    });
    var levels = song.volumeTable ? song.volumeTable.levels : null;
    var older = formats.PT3_VOLUME_TABLES['old'];
    var olderVolume = !!levels;
    for (var cv = 1; cv < 16 && olderVolume; cv++) olderVolume = sameList(levels[cv], older[cv]);
    return chooseTableFor(notes, period, olderVolume ? null : ['new']);
  }

  // The same rule for a list of the app's notes (MIDI numbers) and the
  // app's period for each (period(note)); `sets` as knownTables. `far`:
  // the notes further than FAR_CENTS from the app's pitch, lowest first,
  // of those in `held` where given (the notes held 2 frames or more: a
  // one-frame pitch kick does not count towards the warning, D0k, 8
  // December 2026; the table is still chosen over every note); `farCents`
  // the largest distance among them.
  function chooseTableFor(notes, period, sets, held) {
    if (notes.length === 0) return null;
    var best = null;
    knownTables(sets).forEach(function (table) {
      for (var shift = -12; shift <= 12; shift++) {
        var total = 0;
        var largest = 0;
        var fits = true;
        for (var n = 0; n < notes.length && fits; n++) {
          fits = notes[n] + shift >= FIRST_NOTE && notes[n] + shift <= FIRST_NOTE + NOTES - 1;
        }
        if (!fits) continue;
        for (var i = 0; i < notes.length; i++) {
          var index = notes[i] + shift - FIRST_NOTE;
          // A larger period is a lower pitch; the size of the gap is what counts.
          var cents = Math.abs(1200 * Math.log(table.periods[index] / period(notes[i])) / Math.LN2);
          total += cents;
          if (cents > largest) largest = cents;
        }
        var average = total / notes.length;
        var better = best === null || largest < best.largestCents - 1e-9;
        if (!better && Math.abs(largest - best.largestCents) <= 1e-9) {
          if (average < best.averageCents - 1e-9) better = true;
          else if (Math.abs(average - best.averageCents) <= 1e-9) {
            better = Math.abs(shift) < Math.abs(best.shift) || (Math.abs(shift) === Math.abs(best.shift) && table.version > best.version);
          }
        }
        if (better) {
          best = { table: table.number, version: table.version, set: table.number === 1 ? 'both' : table.set, shift: shift,
            averageCents: average, largestCents: largest, notes: notes.length, periods: table.periods };
        }
      }
    });
    var away = function (m) { return Math.abs(1200 * Math.log(best.periods[m + best.shift - FIRST_NOTE] / period(m)) / Math.LN2); };
    var counted = held ? notes.filter(function (m) { return held.indexOf(m) >= 0; }) : notes;
    best.far = counted.filter(function (m) { return away(m) > FAR_CENTS; }).sort(function (a, b) { return a - b; });
    best.farCents = best.far.reduce(function (most, m) { return Math.max(most, away(m)); }, 0);
    delete best.periods;
    return best;
  }

  // The warning for notes still further than FAR_CENTS from the app's
  // pitch (D0k, 8 December 2026): PT3 is written all the same, the notes
  // are named, and .xay or .tap, which are exact, are recommended.
  // `c` is the largest distance among the notes named.
  function sayFar(say, chosen) {
    if (!chosen || !chosen.far || !chosen.far.length) return;
    var c = Math.round(chosen.farCents);
    var names = chosen.far.map(function (m) { return NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1); }).join(', ');
    say('tuning-far', { c: c, notes: chosen.far.slice() }, 'Some notes will be out of tune in other PT3 players: ' + names +
      ' (up to ' + c + ' cents). The PT3 file is still saved. For exact tuning, save as .xay or .tap.');
  }
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // One channel of a pattern as a PT3 byte stream (sections 5 and 10).
  function writeChannel(cells, rows, put, shift) {
    // The rows that need an entry: every row with a cell, and row 0 always,
    // since the stream must cover the pattern from its first line.
    var entries = [];
    for (var r = 0; r < rows; r++) if (cells[r] || r === 0) entries.push(r);
    var spacing = 0;   // nothing may be assumed: a player has no spacing until told (section 17.1)

    entries.forEach(function (row, index) {
      var cell = cells[row] || {};
      var lasts = (index + 1 < entries.length ? entries[index + 1] : rows) - row;
      var effects = cell.effects || [];

      // Every stream starts by setting its spacing, before anything else,
      // even when it is 1 (section 10).
      if (index === 0) {
        put(0xb1);
        put(lasts);
        spacing = lasts;
      }

      // The markers in the reverse of the order the effects take effect, so
      // a player reading last marker first meets the parameters in the
      // order they are written below (section 10).
      for (var e = effects.length - 1; e >= 0; e--) put(EFFECT_NUMBER[effects[e].type]);

      if (cell.envelope !== undefined) {
        if (cell.envelope === 'off') put(0xb0);
        else {
          put(0xb1 + cell.envelope.shape);
          put(cell.envelope.period >> 8);         // high byte first
          put(cell.envelope.period);
        }
      }
      if (cell.sample !== undefined) put(0xd0 + cell.sample + 1);
      if (cell.ornament !== undefined) put(0x40 + cell.ornament);
      if (cell.noise !== undefined) put(0x20 + cell.noise);
      if (cell.volume !== undefined) put(0xc0 + cell.volume);
      if (lasts !== spacing) {
        put(0xb1);
        put(lasts);
        spacing = lasts;
      }

      if (cell.note === 'off') put(0xc0);
      else if (typeof cell.note === 'number') put(0x50 + (cell.note + shift - FIRST_NOTE));
      else put(0xd0);

      effects.forEach(function (fx) {
        if (fx.type === 'slide' || fx.type === 'envelopeSlide') {
          put(fx.delay); put(fx.step); put(fx.step >> 8);
        } else if (fx.type === 'portamento') {
          put(fx.delay); put(0); put(0); put(Math.abs(fx.step)); put(Math.abs(fx.step) >> 8);
        } else if (fx.type === 'samplePosition') {
          put(fx.line);
        } else if (fx.type === 'ornamentPosition') {
          put(fx.step);
        } else if (fx.type === 'onOff') {
          put(fx.on); put(fx.off);
        } else if (fx.type === 'speed') {
          put(fx.frames);
        }
      });
    });
    put(0x00);
  }

  // The song from a PT3 file. Throws if it cannot be read.
  function parsePT3(bytes) {
    var r = importPT3(bytes);
    if (!r.ok) throw new Error(r.error);
    return r.song;
  }

  // A PT3 file from a song. Throws if the song cannot be held by PT3.
  function writePT3(song) {
    var r = exportPT3(song);
    if (!r.ok) throw new Error(r.error);
    return r.bytes;
  }

  formats.isPT3 = isPT3;
  formats.importPT3 = importPT3;
  formats.exportPT3 = exportPT3;
  formats.exportPT3Any = exportPT3Any;
  formats.exportPT3AnySteps = exportPT3AnySteps;
  formats.exportPT3Steps = exportPT3Steps;
  formats.keepPT3 = keepPT3;
  formats.parsePT3 = parsePT3;
  formats.writePT3 = writePT3;
  formats.PT3_FIRST_NOTE = FIRST_NOTE;
  // For the fitter (pt3-fit.js): the table rule of specification 16.1 for a
  // list of notes, and the writer for a song already in PT3's terms.
  formats.pt3ChooseTable = chooseTableFor;
  formats.pt3WriteSong = function (song, table, version, share) {
    var warnings = [];
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };
    return { bytes: Uint8Array.from(writeSong(song, table, version, 0, say, share !== false)), warnings: warnings, notes: notes };
  };
  // The tuning report as the cells path gives it, for the fitter:
  // -> { warnings, notes } (empty when nothing moved and nothing differs).
  formats.pt3TuningReport = function (table, shift, largestCents, chosen) {
    var warnings = [];
    var notes = [];
    var say = function (id, values, sentence) { warnings.push(sentence); notes.push({ id: id, values: values || {} }); };
    sayTuning(say, table, shift, largestCents);
    sayFar(say, chosen);
    return { warnings: warnings, notes: notes };
  };
})();
