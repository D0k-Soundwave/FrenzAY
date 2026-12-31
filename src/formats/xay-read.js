// SPDX-License-Identifier: GPL-3.0-or-later
// The .xay reader: a file of our AY format family read back into a song of
// cells (ENG-016, FMT-016; foundation.md 2.3; ADR-0038). Written from
// docs/specs/compact-player-spec.md (sections 2 to 9, 14, 15.2, 15.4,
// 15.9.1, 15.9.2, 17 to 22) and the app's own song model, and from nothing
// else.
// The .xay is the song from the cells (EXP-017): no player reads this
// file, so nothing here is measured as memory while playing.
//
//   readXaySong(bytes) -> { ok: true, song, machine, version, layout }
//                         or { ok: false, error }
//     A file of version 2.0 or later is read by xay.js (readXayFile): the
//     whole song from its song section. The reading below is of the
//     compact song data before 2.0, the compact player's test reference.
//     bytes  the whole file (the family head, then the song data)
//     song   a song of cells, every column's first note naming its sound,
//            every instrument in the one sounds list in the stored shape
//            (the importers' finish: core.nameFirstNotes,
//            listInstruments, storeInstruments)
//     machine  the member's machine the song is for. The file names no
//            machine of its member (the machine byte, 21.3, is kept for
//            later): the note table's clock says which machine's tuning
//            it holds, and the speed patterns' runs say whose frame rate
//            makes them whole tempos with no longer block than the
//            song's own; where neither tells (a PT3 note table and plain
//            speeds), the member's first. The frames are the same on
//            either: only the time a frame takes differs
//     error  a plain sentence; a damaged file (too short, a wrong mark, an
//            unknown version or layout bit, an offset past the end, a
//            track that never ends) never throws
//
// What is read (the structure):
//   the positions, the loop position (#FF: the song plays once) and the
//     patterns, each pattern as long as its channel A track (section 4);
//     tracks numbered (15.9.1) and the header without offsets (15.9.2);
//   each track's rows (5.1): notes, note off, empty rows, runs of empty
//     rows and spacing; "continue at" and the shifted copy (15.2);
//   each row's settings as the cell's fields (5.2): sound, ornament,
//     channel volume, envelope on or off, base noise, and the effects
//     (slide, glide, sound line, ornament step, on and off, envelope
//     slide, speed);
//   speeds: a speed item as a speed of its own, a speed pattern (17.1) as
//     the tempo whose run of speeds it is, on the machine, from the speed
//     it starts at (the stored tempo run);
//   events: #E8 and #F8 (sections 14, 14.1) as the pattern's event markers,
//     the frame within the row kept;
//   the note table as the song's tuning: the machine's own (and its
//     detune) where it holds that, else a PT3 note table it matches, else
//     the table as stored, held at its ends (as the sequencer holds a note
//     pushed past a table's end);
//   the volume rows (section 9; 15.4 worked out by rule) as each cell's
//     channel volume, and the song's volume table where the rows are not
//     the app's own rule;
//   the sounds by their numbers, into the one sounds list in the one sound
//     form (FMT-032; the importers' finish holds each as stored): a sound of
//     stored lines (section 6) as its lines, a lane sound (18) as its lanes,
//     each lane's steps, loop or hold and keep as stored;
//   the ornaments (section 7) by their numbers, up to 255 of up to 255
//     steps (FMT-039, FMT-040);
//   moves (19): #EE as the cell's move effect on the note or the buzz with
//     its frames a step; a curve that is the built-in vibrato's for a
//     depth as that vibrato (7xyz, 8xyz), any other as a move of the song's
//     Moves list (Cxyz, Dxyz), numbered in the order the file stores them
//     (the order they are first used); #EF as a stop (move 0);
//   the noise order (20) as the song's, the default (0) as none;
//   release (22): #F0 to #F3 as the cell's note end `release`, #F1 with its
//     own frames a step (`release`), #F2 and #F3 with their whole fade
//     (`releaseFrames`), #F0 with the step the release table (the second
//     layout byte's bit 5, 21.2) gives the sound the channel plays there,
//     held on the cell as its own (an instrument holds no release); a
//     table step of 0 leaves the release with none, which cuts as a note
//     off does.
// Not read yet (each refused with its reason): every item this version
// does not know and the second layout byte's bits kept for later (21.2,
// 21.3). FMT-040's long instruments wait
// for the spec's layout bit (a sound holds 64 lines here). Refused for good: a song set (15.9.3) and an
// effect bank (16): a game's bundles are the mixed form's.
//
// Pure: no page. Loaded with the exporters, after compact.js and
// ay-family.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;

  // A fault in the file: caught below and given as its sentence.
  function Damaged(error) { this.error = error; }
  var DAMAGED = 'a damaged .xay file';
  // An .xay song is one chip: its three channels' addresses (FMT-030).
  var CHIP = core.songChips.addressesFor(1);

  function readXaySong(bytes) {
    var head = formats.ayFamily.read(bytes);
    if (!head.ok) return { ok: false, error: head.error };
    // Version 2.0 and later (FMT-042): the song section holds the whole
    // song (xay.js); the song data before it is not read back.
    if (head.version >= 0x20) {
      if (!formats.readXayFile) return { ok: false, error: 'an .xay version this app does not read' };
      return formats.readXayFile(bytes);
    }
    if (head.layout.set) return { ok: false, error: 'an .xay song set, which belongs to a game build, not to one song' };
    try {
      return songOf(head);
    } catch (e) {
      if (e instanceof Damaged) return { ok: false, error: e.error };
      return { ok: false, error: DAMAGED };
    }
  }

  function songOf(head) {
    var C = formats.COMPACT;
    var I = C.ITEMS;
    var d = head.data;
    var n = d.length;
    var get = function (at) {
      if (!(at >= 0 && at < n)) throw new Damaged(DAMAGED);
      return d[at];
    };
    var word = function (at) { return get(at) | (get(at + 1) << 8); };
    var s8 = function (v) { return v > 127 ? v - 256 : v; };
    var s16 = function (v) { return v > 32767 ? v - 65536 : v; };
    var within = function (at) { if (!(at >= 0 && at <= n)) throw new Damaged(DAMAGED); return at; };

    if (n < C.HEADER) throw new Damaged(DAMAGED);
    var T = C.tablesOf(d);
    // The head's layout bits and the data's own mark say the same (15.11 point 3).
    if (T.numbered !== head.layout.numbered || T.counts !== head.layout.counts) throw new Damaged(DAMAGED);
    if (T.effects) throw new Damaged('an .xay with a game\'s sound effects, which belongs to a game build, not to one song');
    // The noise order (section 20): the header's last byte, an index of the
    // six orders; 0, the default, is never written.
    // The second layout byte (21.2): bit 5 the release table (section 22);
    // bits 0 and 1 the effect channel, which a song without effects leaves
    // 0; bits 2 to 4 and 7 are kept for later items, 6 is 0.
    if (T.second) {
      if (T.second & ~I.RELEASE_TABLE & 0xff & ~3) throw new Damaged('an .xay layout this app does not read');
      if (T.second & 3) throw new Damaged(DAMAGED);
    }
    var noiseOrder = 0;
    if (T.marked && (get(5) & I.NOISE_ORDER)) {
      noiseOrder = get(T.noiseOrderAt);
      if (noiseOrder >= C.NOISE_ORDERS.length) throw new Damaged(DAMAGED);
    }
    if (T.second & I.RELEASE_TABLE) {
      get(T.header - 1);
      if (T.releaseTable < T.header) throw new Damaged(DAMAGED);
    }
    [T.header, T.patternTable, T.soundTable, T.ornamentTable, T.noteTable].forEach(within);
    if (T.numbered) within(T.trackTable);
    if (T.volumeRows) within(T.volumeRows);

    var positionCount = get(1);
    if (!positionCount) throw new Damaged(DAMAGED);
    var loop = get(2);
    if (loop !== 0xff && loop >= positionCount) throw new Damaged(DAMAGED);
    var lowest = s8(get(3));
    var noteCount = T.noteCount;
    if (!noteCount) throw new Damaged(DAMAGED);
    var dataPositions = [];
    for (var i = 0; i < positionCount; i++) dataPositions.push(get(T.header + i));

    // What the tracks name, gathered as they are read and turned into the
    // song's own numbers once every track is read.
    var soundsNamed = [0];
    var ornamentsNamed = [];
    // Each move started (#EE): its effect, made once its curve is read.
    var movesNamed = [];
    var volumeCells = [];
    var runs = [];
    var name = function (list, v) { if (list.indexOf(v) === -1) list.push(v); };
    var limit = 4 * n + 64;

    // One channel's track from `start`: its cells and events, `rows` long
    // for channel B or C (the pattern's length), as long as it is for A.
    function readTrack(start, rows) {
      var cells = [];
      var events = {};
      // The rows released at their sound's length (#F0), which the release
      // table gives once the sound each plays is known.
      var bySound = [];
      var p = start;
      var spacing = 0;
      var shift = 0;
      var row = 0;
      var steps = 0;
      for (;;) {
        if (rows !== null && row >= rows) break;
        if (get(p) === I.END) break;
        var cell = {};
        var effects = [];
        var event = null;
        for (;;) {
          if (++steps > limit) throw new Damaged(DAMAGED);
          var b = get(p);
          if (b < 0x80 || (b >= I.RELEASE && b <= I.RELEASE_LONG)) break;
          if (b === I.END) throw new Damaged(DAMAGED);
          if (b === I.EVENT || b === I.LATE_EVENT) {
            if (event) throw new Damaged(DAMAGED);
            event = { value: get(p + 1) };
            if (!event.value) throw new Damaged(DAMAGED);
            // A frame of 0 is the row's first frame (14.1.2 point 3).
            if (b === I.LATE_EVENT && get(p + 2)) event.frame = get(p + 2);
            p += b === I.EVENT ? 2 : 3;
          } else if (b === I.SOUND_N) { cell.sample = get(p + 1); name(soundsNamed, cell.sample); p += 2; }
          else if (b === I.ORNAMENT_N) {
            var on = get(p + 1);
            if (!on) throw new Damaged(DAMAGED);
            cell.ornament = on; name(ornamentsNamed, on - 1); p += 2;
          } else if (b === I.CONTINUE) p = word(p + 1);
          else if (b === I.SHIFTED) { shift = s8(get(p + 1)); p = word(p + 2); }
          else if (b === I.SPEED_PATTERN) {
            var count = get(p + 1);
            if (count < 1) throw new Damaged(DAMAGED);
            var run = [];
            for (var k = 0; k < count; k++) run.push(get(p + 2 + k));
            if (run.some(function (v) { return !v; })) throw new Damaged(DAMAGED);
            var fx = { type: 'speed', frames: run[0] };
            runs.push({ effect: fx, run: run });
            effects.push(fx);
            p += 2 + count;
          } else if (b === I.MOVE) {
            // Bits 0-3 frames a step less 1, bit 4 the buzz; the curve's entry.
            var how = get(p + 1);
            if (how & 0xe0) throw new Damaged(DAMAGED);
            var mfx = { type: how & 0x10 ? 'buzzMove' : 'move', frames: (how & 0x0f) + 1 };
            movesNamed.push({ effect: mfx, entry: get(p + 2) });
            effects.push(mfx);
            p += 3;
          } else if (b === I.MOVE_STOP) {
            var target = get(p + 1);
            if (target > 1) throw new Damaged(DAMAGED);
            effects.push({ type: target ? 'buzzMove' : 'move', frames: 1, move: 0 });
            p += 2;
          }
          else if (b >= I.SLIDE) {
            if (C.EXTRA[b] === undefined) throw new Damaged('an .xay item this app does not read');
            var v1 = get(p + 1);
            if (b === I.SLIDE) effects.push({ type: 'slide', delay: v1, step: s16(word(p + 2)) });
            else if (b === I.GLIDE) effects.push({ type: 'portamento', delay: v1, step: word(p + 2) });
            else if (b === I.SOUND_LINE) effects.push({ type: 'samplePosition', line: v1 });
            else if (b === I.ORNAMENT_STEP) effects.push({ type: 'ornamentPosition', step: v1 });
            else if (b === I.ON_OFF) effects.push({ type: 'onOff', on: v1, off: get(p + 2) });
            else if (b === I.ENV_SLIDE) effects.push({ type: 'envelopeSlide', delay: v1, step: s16(word(p + 2)) });
            else if (b === I.SPEED) { if (!v1) throw new Damaged(DAMAGED); effects.push({ type: 'speed', frames: v1 }); }
            else if (b === I.NOISE) { if (v1 > 31) throw new Damaged(DAMAGED); cell.noise = v1; }
            else throw new Damaged('an .xay item this app does not read');
            p += C.itemSize(d, p);
          } else if (b < I.NO_ORNAMENT) { cell.sample = b - I.SOUND; name(soundsNamed, cell.sample); p += 1; }
          else if (b < I.VOLUME) {
            // #A0 no ornament: the song's ornament 0; entry e: ornament e + 1.
            cell.ornament = b - I.NO_ORNAMENT;
            if (cell.ornament) name(ornamentsNamed, cell.ornament - 1);
            p += 1;
          } else if (b < I.SPACING) { cell.volume = b - I.VOLUME; volumeCells.push(cell); p += 1; }
          else if (b < I.ENV_OFF) { spacing = b - I.SPACING; p += 1; }
          else if (b === I.ENV_OFF) { cell.envelope = 'off'; p += 1; }
          else if (b <= 0xde) { cell.envelope = { shape: b - I.ENV_OFF, period: word(p + 1) }; p += 3; }
          else throw new Damaged('an .xay item this app does not read');
        }
        var item = get(p);
        p += 1;
        var length;
        if (item < I.NOTE_OFF) {
          var note = s8((item + shift) & 0xff);
          if (note < 0 || note > 95) throw new Damaged(DAMAGED);
          cell.note = note + C.NOTE_BASE;
          length = 1 + spacing;
        } else if (item === I.NOTE_OFF) { cell.note = 'off'; length = 1 + spacing; }
        else if (item >= I.RELEASE) {
          // A release (22.1) as the cell's note end: its own frames a step
          // (#F1), its whole fade (#F2, #F3), or its sound's (#F0).
          cell.note = 'release';
          if (item === I.RELEASE) bySound.push(row);
          else if (item === I.RELEASE_STEP) {
            var step = get(p);
            if (step < 1 || step > 15) throw new Damaged(DAMAGED);
            cell.release = step;
            p += 1;
          } else if (item === I.RELEASE_FADE) {
            if (!get(p)) throw new Damaged(DAMAGED);
            cell.releaseFrames = get(p);
            p += 1;
          } else {
            if (word(p) < 256) throw new Damaged(DAMAGED);
            cell.releaseFrames = word(p);
            p += 2;
          }
          length = 1 + spacing;
        } else length = item - I.NOTE_OFF;
        if (effects.length) cell.effects = effects;
        if (Object.keys(cell).length) cells[row] = cell;
        if (event) events[row] = event;
        row += length;
        if (rows === null && row > 256) throw new Damaged('an .xay pattern longer than 256 rows');
      }
      return { cells: cells, events: events, bySound: bySound, rows: rows === null ? Math.min(row, 256) : rows };
    }

    // The patterns the positions play, each read once.
    var patternOf = {};
    var patterns = [];
    // Each pattern's three channel lists, and its rows released at their
    // sound's length (#F0) on each channel.
    var listsOf = [];
    var bySoundRows = [];
    var positions = dataPositions.map(function (dp) {
      if (patternOf[dp] !== undefined) return patternOf[dp];
      var a = readTrack(T.track(dp, 0), null);
      if (!a.rows) throw new Damaged(DAMAGED);
      var tracks = [a, readTrack(T.track(dp, 1), a.rows), readTrack(T.track(dp, 2), a.rows)];
      var lists = tracks.map(function (t) {
        var list = [];
        for (var r = 0; r < a.rows; r++) list.push(t.cells[r] || null);
        return list;
      });
      var pattern = { rows: a.rows, channels: {} };
      CHIP.forEach(function (ad, n) { core.songChips.setCellsAt(pattern, ad, lists[n]); });
      listsOf.push(lists);
      bySoundRows.push(tracks.map(function (t) { return t.bySound.filter(function (r) { return r < a.rows; }); }));
      var events = [];
      for (var r = 0; r < a.rows; r++) {
        var e = null;
        tracks.forEach(function (t) {
          if (!t.events[r]) return;
          if (e) throw new Damaged(DAMAGED);
          e = Object.assign({ row: r }, t.events[r]);
        });
        if (e) events.push(e);
      }
      if (events.length) pattern.events = events;
      patternOf[dp] = patterns.length;
      patterns.push(pattern);
      return patterns.length - 1;
    });

    // The note table (section 8) as the song's tuning, and the machine.
    var periods = [];
    for (i = 0; i < noteCount; i++) periods.push(word(T.noteTable + 2 * i));
    var firstMidi = lowest + C.NOTE_BASE;
    var tuned = tuningOf(head.parts, firstMidi, periods);
    var machine = tuned.machine || head.parts[0].machine;

    if (!get(0)) throw new Damaged(DAMAGED);
    var song = core.createSong({ target: { machine: machine }, rows: 1, speed: get(0) });
    delete song.palette;
    song.tuning = tuned.tuning;
    // The clock the note table is worked out for (a song may keep another
    // machine's clock: the sequencer's tuning reads the song's own).
    if (tuned.clock) song.target.clock = tuned.clock;
    song.positions = positions;
    if (loop === 0xff) delete song.loopPosition; else song.loopPosition = loop;
    song.patterns = patterns;

    // The volume rows (section 9), or the rows by rule (15.4): each cell's
    // channel volume, and the song's table where the rows are not the app's.
    var volumes = volumesOf(T, volumeCells, word, get);
    volumeCells.forEach(function (c) { c.volume = volumes.of[c.volume]; });
    if (volumes.table) song.volumeTable = volumes.table;

    // The sounds (section 6) and ornaments (section 7) by their numbers.
    var mostSound = Math.max.apply(null, soundsNamed);
    if (mostSound >= T.sounds) throw new Damaged(DAMAGED);
    var at = { get: get, word: word, s8: s8, s16: s16 };
    song.samples = [];
    for (i = 0; i <= mostSound; i++) song.samples.push(soundAt(word(T.soundTable + 2 * i), at));
    // The moves (19.1): each curve read from its entry once; a vibrato's
    // as its depth, the others as the song's Moves list, in entry order.
    var curves = {};
    movesNamed.forEach(function (mv) {
      if (mv.entry >= T.sounds) throw new Damaged(DAMAGED);
      if (!curves[mv.entry]) curves[mv.entry] = moveAt(word(T.soundTable + 2 * mv.entry), at);
    });
    var listed = Object.keys(curves).map(Number).sort(function (x, y) { return x - y; }).filter(function (e) { return !curves[e].depth; });
    if (listed.length > core.MOST_MOVES) throw new Damaged(DAMAGED);
    if (listed.length) song.moves = listed.map(function (e) { return curves[e].move; });
    movesNamed.forEach(function (mv) {
      var c = curves[mv.entry];
      if (c.depth) {
        mv.effect.type = mv.effect.type === 'buzzMove' ? 'buzzVibrato' : 'vibrato';
        mv.effect.depth = c.depth;
      } else mv.effect.move = listed.indexOf(mv.entry) + 1;
    });
    if (noiseOrder) song.noiseOrder = C.NOISE_ORDERS[noiseOrder];
    var mostOrnament = ornamentsNamed.length ? Math.max.apply(null, ornamentsNamed) : -1;
    if (mostOrnament >= T.ornaments) throw new Damaged(DAMAGED);
    song.ornaments = [{ name: '', loop: 0, steps: [0] }];
    for (i = 0; i <= mostOrnament; i++) song.ornaments.push(ornament(word(T.ornamentTable + 2 * i), get, s8));

    // The speed patterns (17.1) as the tempo whose run they are. A song
    // fitted into shorter blocks than it was made in keeps the runs of its
    // first blocks (core.blockLength's `tempoBlocks`): where a run fits
    // only a longer block, the song keeps that length.
    // The member's machine is the one whose frame rate makes every run a
    // whole number of beats a minute (the tempo the song was made with),
    // the note table's machine first.
    // A run that needs no longer block than the song's own is the better
    // reading; ties go to the earlier machine.
    var tempos = null;
    if (runs.length) {
      var best = -1;
      var order = [machine].concat(head.parts.map(function (p) { return p.machine; }).filter(function (m) { return m !== machine; }));
      order.forEach(function (m) {
        song.target.machine = m;
        var there = temposOf(song, runs);
        var score = (whole(there) ? 2 : 0) + (song.tempoBlocks ? 0 : 1);
        if (score > best) { best = score; machine = m; tempos = there; }
      });
      song.target.machine = machine;
      tempos = temposOf(song, runs);
    }
    runs.forEach(function (r, k) { Object.assign(r.effect, tempos[k]); });

    // The release table (22.1): one byte a sound, bits 0-3 frames a step
    // (0: #F0 cuts, as a note off does), bits 4-7 kept at 0.
    if (T.second & I.RELEASE_TABLE) {
      var steps = [];
      for (i = 0; i < T.sounds; i++) {
        steps.push(get(T.releaseTable + i));
        if (steps[i] & 0xf0) throw new Damaged(DAMAGED);
      }
      song.positions = releasedBySound(song, listsOf, bySoundRows, steps, loop);
    } else if (bySoundRows.some(function (p) { return p.some(function (l) { return l.length; }); })) throw new Damaged(DAMAGED);

    core.nameFirstNotes(song);
    core.listInstruments(song);
    core.storeInstruments(song);
    var check = core.validateSong(song);
    if (!check.ok) throw new Damaged(DAMAGED);
    return { ok: true, song: song, machine: machine, version: head.version, layout: head.layout };
  }

  // The rows released at their sound's length (#F0) given that length as
  // their own (an instrument holds no release, so the cell carries it, the
  // frames the same; 0 leaves the release with none, which cuts). A
  // channel's sound carries on from row to row and pattern to pattern, so
  // the positions are played in order, then from the loop once more (the
  // sounds the loop starts with are those the song ends with). A pattern
  // played under different sounds is held once for each; a position whose
  // lengths differ the second time through is refused. -> the positions,
  // each naming the pattern held for its lengths. Changes the song's
  // patterns.
  function releasedBySound(song, listsOf, bySoundRows, steps, loop) {
    var positions = song.positions;
    var playing = [0, 0, 0];
    var heard = [];
    var pass = function (from, again) {
      for (var q = from; q < positions.length; q++) {
        var pi = positions[q];
        var got = listsOf[pi].map(function (list, k) {
          var rows = bySoundRows[pi][k];
          var mine = [];
          for (var r = 0, j = 0; r < list.length; r++) {
            if (list[r] && list[r].sample !== undefined) playing[k] = list[r].sample;
            if (rows[j] !== r) continue;
            if (playing[k] >= steps.length) throw new Damaged(DAMAGED);
            mine.push(steps[playing[k]]);
            j++;
          }
          return mine;
        });
        var key = JSON.stringify(got);
        if (!again) heard[q] = { key: key, got: got };
        else if (heard[q].key !== key) throw new Damaged('an .xay whose sounds release differently the second time through its loop');
      }
    };
    pass(0, false);
    if (loop !== 0xff) pass(loop, true);
    var held = {};
    var used = {};
    return positions.map(function (pi, q) {
      var id = pi + ' ' + heard[q].key;
      if (held[id] !== undefined) return held[id];
      var at = pi;
      if (used[pi]) { at = song.patterns.length; song.patterns.push(JSON.parse(JSON.stringify(song.patterns[pi]))); }
      used[pi] = true;
      var pattern = song.patterns[at];
      var lists = CHIP.map(function (ad) { return core.songChips.cellsAt(pattern, ad); });
      heard[q].got.forEach(function (mine, k) {
        bySoundRows[pi][k].forEach(function (r, j) {
          if (mine[j]) lists[k][r].release = mine[j]; else delete lists[k][r].release;
        });
      });
      held[id] = at;
      return at;
    });
  }

  // A sound at `at`: its stored lines (section 6) as the app's lines, or
  // a lane sound (18) as its lanes.
  function soundAt(at, r) {
    if ((r.get(at) & 0xc0) === 0xc0) return { name: '', lanes: lanesAt(at, r).lanes };
    return lineSound(at, r.get, r.word, r.s8, r.s16);
  }

  // A lane sound's lanes (18.1, 18.2), as sound-lanes.js holds them:
  // -> { mask, lanes }. Each present lane in mask order: its count, keep
  // (pitch, noise and buzz only) and hold, its loop step unless it holds,
  // then its steps.
  var KEEPS = { pitch: true, noise: true, buzz: true };
  var SWITCHES = ['tone', 'noise', 'buzz', 'restart'];
  function lanesAt(at, r) {
    var get = r.get;
    var mask = get(at) & 0x3f;
    var lanes = {};
    var p = at + 1;
    core.LANES.forEach(function (name, i) {
      if (!(mask & (1 << i))) return;
      var b = get(p++);
      var count = (b & 0x3f) + 1;
      var lane = { steps: [] };
      if (b & 0x80) lane.hold = true;
      else {
        lane.loop = get(p++);
        if (lane.loop >= count) throw new Damaged(DAMAGED);
      }
      if (b & 0x40) {
        if (!KEEPS[name]) throw new Damaged(DAMAGED);
        lane.keep = true;
      }
      for (var k = 0; k < count; k++) {
        var v;
        if (name === 'volume') {
          // Bits 0-3 the volume, bits 4-5 the slide (1 down, 2 up), 6-7 0.
          v = get(p++);
          var slide = (v >> 4) & 3;
          if ((v & 0xc0) || slide === 3) throw new Damaged(DAMAGED);
          lane.steps.push(slide ? { volume: v & 0x0f, slide: slide === 1 ? -1 : 1 } : { volume: v & 0x0f });
        } else if (name === 'switches') {
          // Two steps a byte, the first in bits 0-3; an odd count's last
          // byte has bits 4-7 0.
          var two = get(p + (k >> 1));
          var nib = k & 1 ? two >> 4 : two & 0x0f;
          if (k === count - 1 && !(k & 1) && (two >> 4)) throw new Damaged(DAMAGED);
          var sw = {};
          SWITCHES.forEach(function (s, bit) { if (nib & (1 << bit)) sw[s] = true; });
          lane.steps.push(sw);
        } else if (name === 'pitch') { lane.steps.push(r.s16(r.word(p))); p += 2; }
        else if (name === 'shape') {
          v = get(p++);
          if (v !== 0xff && v > 15) throw new Damaged(DAMAGED);
          lane.steps.push(v === 0xff ? null : v);
        } else {
          v = r.s8(get(p++));
          if (name === 'noise' && (v < -16 || v > 15)) throw new Damaged(DAMAGED);
          lane.steps.push(v);
        }
      }
      if (name === 'switches') p += (count + 1) >> 1;
      lanes[name] = lane;
    });
    return { mask: mask, lanes: lanes };
  }

  // A move's curve (19.1): a lane sound of one pitch lane with no keep.
  // -> { depth } where it is the built-in vibrato's curve for a depth
  // (core.vibratoCurve: its step 4 is the depth), else { move } as the
  // song's Moves list holds one.
  function moveAt(at, r) {
    if ((r.get(at) & 0xc0) !== 0xc0) throw new Damaged(DAMAGED);
    var got = lanesAt(at, r);
    var lane = got.lanes.pitch;
    if (got.mask !== 0x04 || lane.keep) throw new Damaged(DAMAGED);
    var depth = lane.steps.length === 16 && lane.loop === 0 ? lane.steps[4] : 0;
    if (depth >= 1 && depth <= 255 && core.vibratoCurve(depth).steps.every(function (v, i) { return v === lane.steps[i]; })) return { depth: depth };
    var move = { name: '', steps: lane.steps };
    if (lane.hold) move.hold = true; else move.loop = lane.loop;
    return { move: move };
  }

  // A sound as stored lines (section 6): its frames as the app's lines.
  function lineSound(at, get, word, s8, s16) {
    var h = get(at);
    var size = [1, 2, 4][h >> 6];
    var count = (h & 0x3f) + 1;
    var loop = get(at + 1);
    if (loop >= count) throw new Damaged(DAMAGED);
    var frames = [];
    for (var i = 0; i < count; i++) {
      var line = at + 2 + i * size;
      var b0 = get(line);
      var b1 = size > 1 ? get(line + 1) : 0;
      var off = b1 & 0x1f;
      if (off > 15) off -= 32;
      var noise = !!(b0 & 0x20);
      var vs = (b1 >> 6) & 3;
      if (vs === 3) throw new Damaged(DAMAGED);
      var f = {
        tone: !!(b0 & 0x10), noise: noise, env: !!(b0 & 0x40), volume: b0 & 0x0f,
        pitch: size === 4 ? s16(word(line + 2)) : 0,
        noiseOffset: noise ? off : 0, volumeSlide: vs === 1 ? -1 : vs === 2 ? 1 : 0
      };
      if (!noise && off) f.envOffset = off;
      if (b1 & 0x20) f.offsetAccumulates = true;
      if (size === 4 && (b0 & 0x80)) f.pitchAccumulates = true;
      frames.push(f);
    }
    return { name: '', loop: loop, frames: frames };
  }

  // An ornament (section 7): its steps and loop step.
  function ornament(at, get, s8) {
    var count = get(at);
    var loop = get(at + 1);
    if (!count || loop >= count) throw new Damaged(DAMAGED);
    var steps = [];
    for (var i = 0; i < count; i++) steps.push(s8(get(at + 2 + i)));
    return { name: '', loop: loop, steps: steps };
  }

  // The note table as a tuning: the machine's own where every stored period
  // is the machine's at some detune (0 first), on the member's machines in
  // their order; else a PT3 note table that holds every stored period; else
  // the stored table, held at its ends. -> { tuning, machine (or null) }.
  function tuningOf(parts, firstMidi, periods) {
    var holds = function (lookup) { return periods.every(function (p, i) { return lookup(firstMidi + i) === p; }); };
    var detunes = [0];
    for (var c = 1; c <= 50; c++) detunes.push(c, -c);
    for (var k = 0; k < detunes.length; k++) {
      for (var m = 0; m < parts.length; m++) {
        var tuning = detunes[k] ? { kind: 'machine', detune: detunes[k] } : { kind: 'machine' };
        if (holds(core.songPeriodLookup({ tuning: tuning, target: { clock: parts[m].clock } }))) return { tuning: tuning, machine: parts[m].machine, clock: parts[m].clock };
      }
    }
    var tables = formats.PT3_NOTE_TABLES || {};
    var names = Object.keys(tables);
    for (var t = 0; t < names.length; t++) {
      var pt = tables[names[t]];
      if (pt.length === 96 && holds(function (note) { return pt[note - 24]; })) {
        return { tuning: { kind: 'table', name: '', firstNote: 24, periods: pt.slice() }, machine: null };
      }
    }
    if (periods.length > 96) throw new Damaged(DAMAGED);
    // 96 periods from MIDI 24, or from the stored first note where the
    // table starts lower or reaches past MIDI 119.
    var first = firstMidi < 24 ? firstMidi : firstMidi + periods.length > 120 ? firstMidi + periods.length - 96 : 24;
    if (first < 0) throw new Damaged(DAMAGED);
    var full = [];
    for (var i = 0; i < 96; i++) {
      var at = Math.max(0, Math.min(periods.length - 1, first + i - firstMidi));
      if (!(periods[at] >= 1 && periods[at] <= 4095)) throw new Damaged(DAMAGED);
      full.push(periods[at]);
    }
    return { tuning: { kind: 'table', name: '', firstNote: first, periods: full }, machine: null };
  }

  // The channel volume each stored volume row is (section 9; by rule, 15.4,
  // the row number is the volume): -> { of: [row -> volume], table (the
  // song's volume table where the rows are not the app's own rule) }.
  function volumesOf(T, cells, word, get) {
    var rowsNamed = [0];
    cells.forEach(function (c) { if (rowsNamed.indexOf(c.volume) === -1) rowsNamed.push(c.volume); });
    var of = [];
    if (!T.volumeRows) {
      for (var v = 0; v < 16; v++) of[v] = v;
      return { of: of, table: null };
    }
    var rows = {};
    rowsNamed.forEach(function (r) {
      var row = [];
      for (var l = 0; l < 16; l++) row.push(get(T.volumeRows + 16 * r + l));
      if (row.some(function (x) { return x > 15; })) throw new Damaged(DAMAGED);
      rows[r] = row;
    });
    var appRule = [];
    for (v = 0; v < 16; v++) { var line = []; for (var l = 0; l < 16; l++) line.push(core.scaleVolume(v, l)); appRule.push(line); }
    var candidates = [{ levels: appRule, table: null }];
    var pt3 = formats.PT3_VOLUME_TABLES || {};
    Object.keys(pt3).forEach(function (k) { candidates.push({ levels: pt3[k], table: { name: '', levels: pt3[k].map(function (r) { return r.slice(); }) } }); });
    var same = function (a, b) { return a.every(function (x, i) { return x === b[i]; }); };
    for (var c = 0; c < candidates.length; c++) {
      var lv = candidates[c].levels;
      var found = rowsNamed.every(function (r) {
        var at = r === 0 ? (same(rows[0], lv[15]) ? 15 : -1) : lv.findIndex(function (x, vv) { return vv !== 15 && same(rows[r], x); });
        of[r] = at;
        return at >= 0;
      });
      if (found) return { of: of, table: candidates[c].table };
    }
    // Rows of no table the app knows: row 0 is the starting volume 15
    // (section 9), the others the volumes 0 up, the rest by the app's rule.
    var levels = appRule.map(function (r) { return r.slice(); });
    rowsNamed.forEach(function (r) { of[r] = r === 0 ? 15 : r - 1; levels[of[r]] = rows[r]; });
    return { of: of, table: { name: '', levels: levels } };
  }

  // Each run's tempo on the song's machine. A song fitted into shorter
  // blocks than it was made in keeps the runs of its first blocks
  // (core.blockLength's `tempoBlocks`): where a run fits only a longer
  // block, the song keeps that length.
  function temposOf(song, runs) {
    delete song.tempoBlocks;
    var tempos = runs.map(function (r) { return tempoOfRun(song, r.run); });
    var missed = runs.filter(function (r, k) { return tempos[k].bpm === undefined; });
    if (!missed.length) return tempos;
    var gcd = function (a, b) { while (b) { var t = a % b; a = b; b = t; } return a; };
    song.tempoBlocks = missed.reduce(function (l, r) { return l / gcd(l, r.run.length) * r.run.length; }, core.blockLength(song) || 1);
    var again = runs.map(function (r) { return tempoOfRun(song, r.run); });
    if (again.every(function (t) { return t.bpm !== undefined; })) return again;
    delete song.tempoBlocks;
    return tempos;
  }
  function whole(tempos) { return tempos.every(function (t) { return t.bpm !== undefined && t.bpm === Math.round(t.bpm); }); }

  // The tempo whose run of speeds (core.tempoSpeeds) a speed pattern holds,
  // started where the pattern starts (17.1, written from `at`): a whole
  // number of beats a minute where one gives that run, else to a tenth, a
  // hundredth, else the run's own. -> { bpm, at } or {} where none does.
  function tempoOfRun(song, run) {
    var mean = run.reduce(function (a, b) { return a + b; }, 0) / run.length;
    var guess = core.rateOf(song) * 60 / (mean * core.small.rowsPerBeat(song));
    var atOf = function (bpm) {
      var speeds = core.tempoSpeeds(song, bpm);
      if (speeds.length !== run.length) return -1;
      for (var at = 0; at < speeds.length; at++) {
        var ok = true;
        for (var i = 0; i < run.length && ok; i++) ok = speeds[(at + i) % speeds.length] === run[i];
        if (ok) return at;
      }
      return -1;
    };
    var tries = [];
    [1, 10, 100].forEach(function (scale) {
      var mid = Math.round(guess * scale);
      for (var k = 0; k <= 3; k++) { tries.push((mid + k) / scale); if (k) tries.push((mid - k) / scale); }
    });
    tries.push(guess);
    for (var t = 0; t < tries.length; t++) {
      if (!(tries[t] > 0)) continue;
      var at = atOf(tries[t]);
      if (at >= 0) return at ? { bpm: tries[t], at: at } : { bpm: tries[t] };
    }
    return {};
  }

  formats.readXaySong = readXaySong;
})();
