// SPDX-License-Identifier: GPL-3.0-or-later
// The pattern grid's rules, apart from the page: how a cell is written as
// text, where the cursor goes, which key is which note, and how a cell of
// the song is changed (EDT-002). The grid on screen (tracker.js) draws what
// these say.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var hex = ui.tracker.hex;
  var keyToNote = ui.tracker.keyToNote;
  var NOTE_MIN = ui.tracker.NOTE_MIN;
  var NOTE_MAX = ui.tracker.NOTE_MAX;
  var OCTAVE_MIN = ui.tracker.OCTAVE_MIN;
  var OCTAVE_MAX = ui.tracker.OCTAVE_MAX;
  // The parts of a cell, left to right (docs/design/pro-grid.md, section 1).
  var FIELDS = Object.freeze(['note', 'instrument', 'envelope', 'ornament', 'volume', 'effect']);
  var ALL_FIELDS = FIELDS;
  // Which button of the columns switch shows and hides each part. Notes
  // (the note and its instrument) are always shown.
  var GROUP_OF = Object.freeze({ note: 'notes', instrument: 'notes', envelope: 'effects', ornament: 'effects', volume: 'volumes', effect: 'effects' });
  // The parts that can be typed in: all six.
  var TYPED = Object.freeze(['note', 'instrument', 'envelope', 'ornament', 'volume', 'effect']);
  // The columns of the whole row, left to right (section 1): the envelope
  // period, the noise and the event marker (game-extras.md section 3).
  var WIDE = Object.freeze(['period', 'noise', 'event']);
  // The noise period's largest value (1F).
  var NOISE_MAX = 0x1f;
  // An event marker is 01 to FF (EXP-009).
  var EVENT_MAX = 0xff;
  // The mark for a value too large for its place, and for "there is more":
  // the inspector shows the whole of it.
  var MORE = '+';
  // An effect place that is not used: 4.yz, 5.yz, 6.yz, B.yz.
  var UNUSED = '.';

  // 60 is C-4 (middle C), 69 is A-4. 'off' is written R--. One namer for
  // every screen, in tracker-basics.js (the Note names setting).
  var noteName = ui.tracker.noteName;

  // n in hex in so many places, or the "too large" mark in every place.
  function fit(n, places) {
    var s = hex(n, places);
    places = ui.tracker.width(places);
    if (s.length <= places) return s;
    var marks = '';
    while (marks.length < places) marks += MORE;
    return marks;
  }

  // The moves' numbers (pro-grid.md section 6) and the effect each makes.
  var MOVE_NUMBERS = Object.freeze({ vibrato: '7', buzzVibrato: '8', move: 'c', buzzMove: 'd' });
  var MOVE_TYPES = Object.freeze({ '7': 'vibrato', '8': 'buzzVibrato', c: 'move', d: 'buzzMove' });

  // One effect as its four characters: the number, then x, y and z
  // (docs/design/pro-grid.md, section 2). '' for a kind with no number.
  function effectCode(e) {
    var size = Math.abs(e.step || 0);
    // Tone slides: a falling period is a rising pitch, so a step below zero
    // is "slide up". Envelope slides are named by the period itself.
    if (e.type === 'slide') return (e.step > 0 ? '2' : '1') + fit(e.delay, 1) + fit(size, 2);
    if (e.type === 'portamento') return '3' + fit(e.delay, 1) + fit(size, 2);
    if (e.type === 'samplePosition') return '4' + UNUSED + fit(e.line, 2);
    if (e.type === 'ornamentPosition') return '5' + UNUSED + fit(e.step, 2);
    if (e.type === 'onOff') return '6' + UNUSED + fit(e.on, 1) + fit(e.off, 1);
    if (e.type === 'envelopeSlide') return (e.step < 0 ? 'A' : '9') + fit(e.delay, 1) + fit(size, 2);
    if (e.type === 'speed') return 'B' + UNUSED + fit(e.frames, 2);
    // Moves (pro-grid.md section 6): x frames per step, yz the depth or the move.
    if (MOVE_NUMBERS[e.type]) return MOVE_NUMBERS[e.type].toUpperCase() + fit(e.frames, 1) + fit(e.type === 'move' || e.type === 'buzzMove' ? e.move : e.depth, 2);
    return '';
  }

  // The effect column: the first effect, and the "more" mark after it when
  // the cell holds others (an imported file can).
  function effectText(cell) {
    var effects = (cell && cell.effects) || [];
    if (!effects.length) return '';
    return effectCode(effects[0]) + (effects.length > 1 ? MORE : '');
  }

  // A cell as the six texts of the grid. '' means nothing there.
  //   instrument  the model's number plus one, so the first is 01, as the
  //               instrument list numbers them
  //   envelope    the shape, 1 to E; F for "off"
  //   ornament    0 to F; 0 is "none"; two characters, 00 to FE, in a song
  //               holding ornaments past F (FMT-039), every cell alike
  var placeOf = ui.tracker.placeOf, idAt = ui.tracker.idAt;
  // The places the ornament column takes for a song: one while every
  // ornament number fits one hex digit (0 to F, 16 numbers), else two
  // (core.SONG_LIMITS.ornaments, up to FE).
  var ONE_DIGIT = 16;
  function ornamentPlaces(song) { return song && Array.isArray(song.ornaments) && song.ornaments.length > ONE_DIGIT ? 2 : 1; }
  function cellText(cell, song) {
    if (!cell) return { note: '', instrument: '', envelope: '', ornament: '', volume: '', effect: '' };
    return {
      note: cell.note === undefined ? '' : noteName(cell.note),
      instrument: App.core.cellInstrument(song, cell) === undefined ? '' : hex(placeOf(song, App.core.cellInstrument(song, cell)) + 1, 2),
      envelope: cell.envelope === undefined ? '' : (cell.envelope === 'off' ? hex(15, 1) : hex(cell.envelope.shape, 1)),
      ornament: cell.ornament === undefined ? '' : fit(cell.ornament, ornamentPlaces(song)),
      volume: cell.volume === undefined ? '' : hex(cell.volume, 1),
      effect: effectText(cell)
    };
  }

  // A cell the grid draws for a block of parts (core.partCells.drawn,
  // every-view.md 2.3) as the six texts of the grid: a head's pitch (a
  // chord's lowest heard note, '*' in the ornament), R-- where a written end
  // leaves the channel silent, a drum hit as its short name (`drumText`, from
  // the word table), a rest piece's pitch (the '~' is the grid's mark beside
  // it), the sound's tag ('T1', 'P3' ...) or a song instrument's number, the
  // loudness (absent: F) and the note's effect with '+' where it has more.
  function drawnText(d, drumText, song) {
    if (!d) return cellText(null);
    if (d.role === 'tempo') return cellText({ effects: d.effects });
    if (d.role === 'off') return cellText({ note: 'off' });
    var cell = { effects: d.effects || [] };
    if (typeof d.note === 'number') cell.note = d.note;
    if (typeof d.sample === 'number') cell.sample = d.sample;
    if (d.envelope !== undefined) cell.envelope = d.envelope;
    if (d.ornament !== undefined) cell.ornament = d.ornament;
    if (typeof d.volume === 'number') cell.volume = d.volume;
    var text = cellText(cell, song);
    if (d.role === 'drum') text.note = drumText || '';
    if (d.tag) text.instrument = d.tag;
    if (d.chord) text.ornament = '*';
    return text;
  }

  // What is shown where a part is empty.
  var EMPTY = Object.freeze({ note: '···', instrument: '··', envelope: '·', ornament: '·', volume: '·', effect: '····', period: '····', noise: '··', event: '··' });

  // The two columns that belong to the whole row (section 4): the period of
  // the envelope that sounds on that row, and the noise period. Each is the
  // value of the last channel, in the order A, B, C, whose cell sets it;
  // when more than one channel sets it the "more" mark follows the value.
  // The event marker is the pattern's own, one a row.
  // Returns { period, noise, event }, '' where nothing sets it.
  // view (optional): { song, mode }. With mode 'note' a period that is a
  // note's buzz period for the song's tuning shows as that note's name (and
  // `cents` is how far, in whole cents, the buzz sounds from the note, for
  // the hover); any other period stays in numbers. `follow` is true when
  // the row's period follows its note. Without view the text is as it was.
  function rowText(pattern, row, view) {
    var period = '', noise = '', periods = 0, noises = 0, shape = 0, value = -1, follows = false;
    pattern.channels.forEach(function (list) {
      var cell = list[row];
      if (!cell) return;
      if (cell.envelope !== undefined && cell.envelope !== 'off') {
        period = hex(cell.envelope.period, 4); value = cell.envelope.period; shape = cell.envelope.shape; periods += 1;
        if (cell.envelope.follow !== undefined) follows = true;
      }
      if (cell.noise !== undefined) { noise = hex(cell.noise, 2); noises += 1; }
    });
    var cents = '';
    if (view && view.mode === 'note' && value >= 0) {
      var found = envNoteOf(view.song, shape, value);
      if (found) { period = noteName(found.note); cents = String(Math.round(found.cents)); }
    }
    var mark = eventAt(pattern, row);
    var out = { period: period + (periods > 1 ? MORE : ''), noise: noise + (noises > 1 ? MORE : ''), event: mark === null ? '' : hex(mark, 2) };
    if (view) { out.cents = cents; out.follow = follows; }
    return out;
  }

  // ---- the buzz period as a note (pro-grid.md section 1; the buzz-as-note rule of 3 December 2026)
  // The envelope period that makes a buzz of `shape` sound at `note` for the
  // song's tuning, an octave offset of `shift` up (negative: down): the
  // sequencer's own sum (core.buzzPeriodForNote), so what the grid says is
  // what plays.
  function envPeriodFor(song, shape, note, shift) {
    var lookup = App.core.songPeriodLookup(song);
    return App.core.buzzPeriodForNote(lookup(note), shape, Math.pow(2, -(shift || 0)));
  }

  // The note whose buzz period for `shape` is exactly `period`, with how
  // far the buzz sounds from that note's own tone in cents; where more than
  // one note shares the period (the top of the range) the nearest in tune.
  // null when no note has that period. The song's tuning decides.
  function envNoteOf(song, shape, period) {
    var lookup = App.core.songPeriodLookup(song), clock = song.target.clock;
    var best = null;
    for (var n = NOTE_MIN; n <= NOTE_MAX; n++) {
      var tone = lookup(n);
      if (App.core.buzzPeriodForNote(tone, shape) !== period) continue;
      var heard = clock / ((shape === 10 || shape === 14 ? 512 : 256) * period);
      var cents = 1200 * Math.log(heard / (clock / (16 * tone))) / Math.LN2;
      if (!best || Math.abs(cents) < Math.abs(best.cents)) best = { note: n, cents: cents };
    }
    return best;
  }

  // A note key typed in the period column: every cell of the row with an
  // envelope shape takes that note's buzz period for its own shape.
  // -> { changed } ({ changed: false, noShape: true } when no cell has a
  // shape), or null when the key is not a note key.
  function typeRowNote(song, pattern, row, key, octave) {
    var k = String(key).toLowerCase();
    var note = k.length === 1 ? keyToNote(k, octave, false) : null;
    if (note === null) return null;
    var any = false, changed = false;
    pattern.channels.forEach(function (list, c) {
      var cell = list[row];
      if (!cell || cell.envelope === undefined || cell.envelope === 'off') return;
      any = true;
      var env = { shape: cell.envelope.shape, period: envPeriodFor(song, cell.envelope.shape, note, 0) };
      // A following cell keeps following, from the note typed.
      if (cell.envelope.follow !== undefined && typeof cell.note === 'number') env.follow = Math.round((note - cell.note) / 12);
      if (editCell(pattern, c, row, { envelope: env })) changed = true;
    });
    return any ? { changed: changed } : { changed: false, noShape: true };
  }

  // The row's follow switch. On: each cell with a shape and a note keeps the
  // octave offset between its period and its own note's (0 when the period
  // is not near one), and from then on its period moves with its note.
  // Off: every cell of the row goes back to a plain period. Cells with a
  // shape but no note are left as they are.
  // -> { changed, on }
  function toggleFollow(song, pattern, row) {
    var cells = [];
    pattern.channels.forEach(function (list, c) {
      var cell = list[row];
      if (cell && cell.envelope !== undefined && cell.envelope !== 'off') cells.push([c, cell]);
    });
    if (!cells.length) return { changed: false, on: false };
    var on = !cells.some(function (pair) { return pair[1].envelope.follow !== undefined; });
    var changed = false;
    cells.forEach(function (pair) {
      var cell = pair[1], env = { shape: cell.envelope.shape, period: cell.envelope.period };
      if (on) {
        if (typeof cell.note !== 'number') return;
        // The octaves between the note and the buzz, kept when the period
        // is within half a semitone of that octave's period for the note.
        var base = envPeriodFor(song, env.shape, cell.note, 0);
        var octaves = env.period > 0 ? Math.round(Math.log(base / env.period) / Math.LN2) : 0;
        var near = envPeriodFor(song, env.shape, cell.note, octaves);
        env.follow = Math.abs(octaves) <= 4 && Math.abs(1200 * Math.log(near / env.period) / Math.LN2) <= 50 ? octaves : 0;
      }
      if (editCell(pattern, pair[0], row, { envelope: env })) changed = true;
    });
    return { changed: changed, on: on && changed };
  }

  // When a cell that follows its note gets a new note: the envelope patch
  // that moves the period with it, or null (the cell does not follow, or the
  // new note is not a note number).
  function followPatch(song, cell, note) {
    if (!cell || cell.envelope === undefined || cell.envelope === 'off' || cell.envelope.follow === undefined || typeof note !== 'number') return null;
    var e = cell.envelope;
    return { envelope: { shape: e.shape, period: envPeriodFor(song, e.shape, note, e.follow), follow: e.follow } };
  }

  // ---- event markers (EXP-009, game-extras.md section 3)
  // The song model keeps them on the pattern as [{ row, value }], at most
  // one a row; here they are kept in row order, and a pattern with none
  // holds no list, as a pattern that never had one.

  // The marker on a row, or null.
  function eventAt(pattern, row) {
    var list = pattern.events || [];
    for (var i = 0; i < list.length; i++) if (list[i].row === row) return list[i].value;
    return null;
  }

  // Puts a marker on a row (value 1 to 255) or takes it off (null).
  // frame (compact-player-spec.md 14.1): the frame of the row it fires on,
  // 0 for the row's first; left out, a marker already on the row keeps its
  // own. Returns true if anything changed.
  function setEvent(pattern, row, value, frame) {
    var was = (pattern.events || []).filter(function (e) { return e.row === row; })[0];
    var at = frame !== undefined ? frame : was && value !== null ? was.frame || 0 : 0;
    if (eventAt(pattern, row) === value && (value === null || (was.frame || 0) === at)) return false;
    var list = (pattern.events || []).filter(function (e) { return e.row !== row; });
    if (value !== null) list.push(at ? { row: row, value: value, frame: at } : { row: row, value: value });
    list.sort(function (a, b) { return a.row - b.row; });
    if (list.length) pattern.events = list;
    else delete pattern.events;
    return true;
  }

  // Moves every marker at or below `from` by `by` rows: down for 1, up for
  // -1, when the marker on `from` itself goes with the row taken out. A
  // marker moved past the end of the pattern is lost. Returns true if
  // anything changed.
  function shiftEvents(pattern, from, by) {
    if (!pattern.events) return false;
    var changed = false;
    var list = [];
    pattern.events.forEach(function (e) {
      if (e.row < from) { list.push(e); return; }
      changed = true;
      if (by < 0 && e.row === from) return;
      var row = e.row + by;
      if (row >= 0 && row < pattern.rows) list.push(App.core.eventMoved(e, row));
    });
    if (!changed) return false;
    if (list.length) pattern.events = list;
    else delete pattern.events;
    return true;
  }

  // Whether a list of channel numbers is every channel of the pattern: a
  // row put in or taken out there moves the markers with it.
  function everyChannel(pattern, channels) {
    for (var c = 0; c < pattern.channels.length; c++) if (channels.indexOf(c) === -1) return false;
    return true;
  }

  // The per-channel list of a row (pro-grid.md section 5): each channel
  // whose cell sets the envelope (a shape, not "off") or the noise, in the
  // order A, B, C, with its value as shown. The chip has one of each, so
  // the last listed is the one heard.
  // Returns { envelope: [{ channel, text }], noise: [{ channel, text }] }.
  function rowShared(pattern, row) {
    var out = { envelope: [], noise: [] };
    pattern.channels.forEach(function (list, c) {
      var cell = list[row];
      if (!cell) return;
      if (cell.envelope !== undefined && cell.envelope !== 'off') {
        out.envelope.push({ channel: c, text: hex(cell.envelope.shape, 1) + ' · ' + hex(cell.envelope.period, 4) });
      }
      if (cell.noise !== undefined) out.noise.push({ channel: c, text: hex(cell.noise, 2) });
    });
    return out;
  }

  // The envelope period a shape typed on this row takes (section 4): the
  // one shown in the row's own column, else the last one shown above it in
  // the pattern, else 0.
  function envelopePeriodAt(pattern, row) {
    for (var r = row; r >= 0; r--) {
      var period = null;
      pattern.channels.forEach(function (list) {
        var cell = list[r];
        if (cell && cell.envelope !== undefined && cell.envelope !== 'off') period = cell.envelope.period;
      });
      if (period !== null) return period;
    }
    return 0;
  }

  // 'bar' for the first row of a bar, 'beat' for the first row of any other
  // beat, '' otherwise.
  function rowKind(row, rowsPerBeat, beatsPerBar) {
    var perBeat = rowsPerBeat > 0 ? rowsPerBeat : 4;
    var perBar = perBeat * (beatsPerBar > 0 ? beatsPerBar : 4);
    if (row % perBar === 0) return 'bar';
    if (row % perBeat === 0) return 'beat';
    return '';
  }

  // The step range and the octave step are the basics' (tracker-basics.js), which load with the page.
  var STEP_MIN = ui.tracker.STEP_MIN;
  var STEP_MAX = ui.tracker.STEP_MAX;
  var octaveAfter = ui.tracker.octaveAfter;

  // The parts of a cell that are on screen with these column groups
  // ({ notes, volumes, effects }) switched on, left to right.
  function shownFields(columns) {
    return FIELDS.filter(function (field) { return GROUP_OF[field] === 'notes' || !columns || columns[GROUP_OF[field]] !== false; });
  }

  // The row's own two columns on screen: both with Effects on, else none.
  function shownWide(columns) {
    return !columns || columns.effects !== false ? WIDE.slice() : [];
  }

  // cursor: { row, channel, field }. size: { rows, channels }.
  // fields: the parts left and right walk through (all six if left out).
  // wide: the row's own columns that are shown ('period', 'noise'); they
  // sit left of channel A, and the cursor on them has channel 0. None if
  // left out.
  // Returns the cursor after a move; it stops at the edges.
  function moveCursor(cursor, move, size, page, fields, wide) {
    var FIELDS = fields || ALL_FIELDS;
    var WIDE_SHOWN = wide || [];
    var row = cursor.row, channel = cursor.channel;
    var lastRow = size.rows - 1, lastChannel = size.channels - 1;
    var jump = page || 16;
    var onWide = WIDE_SHOWN.indexOf(cursor.field);
    if (onWide !== -1) {
      // On the row's own columns: left and right walk them and on into
      // channel A; the next channel is channel A's first part.
      var name = cursor.field;
      if (move === 'left' && onWide > 0) name = WIDE_SHOWN[onWide - 1];
      else if ((move === 'right' && onWide === WIDE_SHOWN.length - 1) || move === 'nextChannel') name = FIELDS[0];
      else if (move === 'right') name = WIDE_SHOWN[onWide + 1];
      else if (move === 'up') row -= 1;
      else if (move === 'down') row += 1;
      else if (move === 'pageUp') row -= jump;
      else if (move === 'pageDown') row += jump;
      else if (move === 'home') row = 0;
      else if (move === 'end') row = lastRow;
      return { row: Math.max(0, Math.min(lastRow, row)), channel: 0, field: name };
    }
    var field = Math.max(0, FIELDS.indexOf(cursor.field));
    if (move === 'up') row -= 1;
    else if (move === 'down') row += 1;
    else if (move === 'pageUp') row -= jump;
    else if (move === 'pageDown') row += jump;
    else if (move === 'home') row = 0;
    else if (move === 'end') row = lastRow;
    else if (move === 'left') {
      if (field > 0) field -= 1;
      else if (channel > 0) { channel -= 1; field = FIELDS.length - 1; }
      else if (WIDE_SHOWN.length) return { row: row, channel: 0, field: WIDE_SHOWN[WIDE_SHOWN.length - 1] };
    } else if (move === 'right') {
      if (field < FIELDS.length - 1) field += 1;
      else if (channel < lastChannel) { channel += 1; field = 0; }
    } else if (move === 'nextChannel') {
      if (channel < lastChannel) channel += 1;
    } else if (move === 'prevChannel') {
      if (channel > 0) channel -= 1;
    }
    return {
      row: Math.max(0, Math.min(lastRow, row)),
      channel: Math.max(0, Math.min(lastChannel, channel)),
      field: FIELDS[field]
    };
  }

  // A key typed in one of the row's own columns (section 4). Changes the
  // pattern and returns { changed }, with noShape: true when a period was
  // typed on a row where no channel has an envelope shape (nothing is
  // stored then); null if the key means nothing there.
  //   period  every cell of the row with a shape takes the new period. The
  //           digit goes in at the right of the period shown, which moves
  //           up a place, as four places are typed one after another.
  //   noise   goes to every channel of the row that has a noise value; if
  //           none has, to the first, A to C, with a note; channel A if
  //           none. 00 to 1F: the low digit of the value shown moves up
  //           while that stays in range, else the digit alone.
  //   Delete  in the noise column takes the noise off every channel of the
  //           row; in the period column, the envelope (shape and period)
  //           off every channel that has one. 'off' sets no period and stays.
  //           In the event column, the row's marker.
  //   event   the row's marker, typed as the noise is: the low digit of the
  //           marker shown moves up, 01 to FF; 00 stores nothing.
  function typeRowWide(pattern, row, field, key) {
    var k = String(key).toLowerCase();
    var cells = pattern.channels.map(function (list) { return list[row]; });
    if (field === 'event') {
      if (k === 'delete') return { changed: setEvent(pattern, row, null) };
      var d = k.length === 1 ? '0123456789abcdef'.indexOf(k) : -1;
      if (d === -1) return null;
      var mark = ((((eventAt(pattern, row) || 0) & 0x0f) << 4) | d) & EVENT_MAX;
      return { changed: mark >= 1 ? setEvent(pattern, row, mark) : false };
    }
    if (k === 'delete') {
      var cleared = false;
      cells.forEach(function (cell, c) {
        if (!cell) return;
        if (field === 'noise' && cell.noise !== undefined) { editCell(pattern, c, row, { noise: null }); cleared = true; }
        if (field === 'period' && cell.envelope !== undefined && cell.envelope !== 'off') { editCell(pattern, c, row, { envelope: null }); cleared = true; }
      });
      return { changed: cleared };
    }
    var digit = k.length === 1 ? '0123456789abcdef'.indexOf(k) : -1;
    if (digit === -1) return null;
    if (field === 'period') {
      var shaped = [];
      var shown = 0;
      cells.forEach(function (cell, c) {
        if (cell && cell.envelope !== undefined && cell.envelope !== 'off') { shaped.push(c); shown = cell.envelope.period; }
      });
      if (!shaped.length) return { changed: false, noShape: true };
      var period = ((shown << 4) | digit) & 0xffff;
      var changed = false;
      shaped.forEach(function (c) {
        if (editCell(pattern, c, row, { envelope: { shape: cells[c].envelope.shape, period: period } })) changed = true;
      });
      return { changed: changed };
    }
    if (field === 'noise') {
      var old = 0;
      var noisy = [];
      var noted = -1;
      cells.forEach(function (cell, c) {
        if (!cell) return;
        if (cell.noise !== undefined) { old = cell.noise; noisy.push(c); }
        if (noted === -1 && cell.note !== undefined) noted = c;
      });
      var two = ((old & 0x0f) << 4) | digit;
      var value = two <= NOISE_MAX ? two : digit;
      var targets = noisy.length ? noisy : [noted === -1 ? 0 : noted];
      var put = false;
      targets.forEach(function (c) { if (editCell(pattern, c, row, { noise: value })) put = true; });
      return { changed: put };
    }
    return null;
  }

  // ---- typing an effect (section 2)
  // The thirteen numbers that can be typed, and which places each uses: x,
  // or only y and z (a dot is shown where x would be).
  var EFFECT_NUMBERS = '123456789abcd';
  var USES_X = '12379acd8';

  // An effect as its number and the values in its places: x (null where
  // not used) and yz, the two-place size; for on/off, y and z apart.
  function effectPlaces(e) {
    var size = Math.abs(e.step || 0);
    if (e.type === 'slide') return { n: e.step > 0 ? '2' : '1', x: e.delay, yz: size };
    if (e.type === 'portamento') return { n: '3', x: e.delay, yz: size };
    if (e.type === 'samplePosition') return { n: '4', x: null, yz: e.line };
    if (e.type === 'ornamentPosition') return { n: '5', x: null, yz: e.step };
    if (e.type === 'onOff') return { n: '6', x: null, y: e.on, z: e.off };
    if (e.type === 'envelopeSlide') return { n: e.step < 0 ? 'a' : '9', x: e.delay, yz: size };
    if (e.type === 'speed') return { n: 'b', x: null, yz: e.frames };
    if (MOVE_NUMBERS[e.type]) return { n: MOVE_NUMBERS[e.type], x: e.frames, yz: e.type === 'move' || e.type === 'buzzMove' ? e.move : e.depth };
    return null;
  }

  // The effect a number and its places make, or null if the song model
  // would refuse it (a speed of 0).
  function effectFrom(p) {
    if (p.n === '1') return { type: 'slide', delay: p.x, step: -p.yz };
    if (p.n === '2') return { type: 'slide', delay: p.x, step: p.yz };
    if (p.n === '3') return { type: 'portamento', delay: p.x, step: p.yz };
    if (p.n === '4') return { type: 'samplePosition', line: p.yz };
    if (p.n === '5') return { type: 'ornamentPosition', step: p.yz };
    if (p.n === '6') return { type: 'onOff', on: p.y, off: p.z };
    if (p.n === '9') return { type: 'envelopeSlide', delay: p.x, step: p.yz };
    if (p.n === 'a') return { type: 'envelopeSlide', delay: p.x, step: -p.yz };
    // A move: x is frames per step, never 0; yz a byte.
    if (MOVE_TYPES[p.n]) {
      if (!(p.x >= 1) || p.yz > 0xff) return null;
      var made = { type: MOVE_TYPES[p.n], frames: p.x };
      made[p.n === 'c' || p.n === 'd' ? 'move' : 'depth'] = p.yz;
      return made;
    }
    return p.yz >= 1 ? { type: 'speed', frames: p.yz } : null;
  }

  // A key typed in the effect part at one of its four places: 0 the
  // number, 1 x, 2 y, 3 z. The cell's first effect is typed over and any
  // others are kept (the inspector edits those).
  //   At the number: one of the nine (1 to 6, 9, A, B) makes that effect,
  //   keeping the digits shown in the places it uses; a place it uses that
  //   was not used before starts at 1 for x and 01 for yz. With no effect
  //   in the cell, every key is read as the number.
  //   At x, y or z: a hex digit goes into that place. Where a value is too
  //   large for its places (shown +), the place typed starts again from
  //   the digit typed.
  // Returns { patch, place }: the patch for editCell and the place the next
  // key goes to (after z, the number again); null if the key means nothing
  // there or would make an effect the song model refuses. limits
  // (optional): { moves }, how many moves the song's Moves list holds; a C
  // or D effect may name only one of them.
  function typeEffect(cell, place, key, limits) {
    var k = String(key).toLowerCase();
    if (k.length !== 1) return null;
    var effects = (cell && cell.effects) || [];
    var old = effects.length ? effectPlaces(effects[0]) : null;
    var at = old ? place : 0;
    if (at === 1 && USES_X.indexOf(old.n) === -1) at = 2;
    var p;
    if (at === 0) {
      if (EFFECT_NUMBERS.indexOf(k) === -1) return null;
      p = { n: k, x: null, yz: 1, y: 0, z: 1 };
      if (old) {
        p.x = old.x;
        if (old.n === '6') p.yz = old.y <= 15 && old.z <= 15 ? old.y * 16 + old.z : 1;
        else p.yz = old.yz;
        if (k === '6') {
          if (old.n === '6') { p.y = old.y; p.z = old.z; } else if (p.yz <= 0xff) { p.y = p.yz >> 4; p.z = p.yz & 0x0f; }
        }
      }
      if (USES_X.indexOf(k) === -1) p.x = null;
      else if (p.x === null) p.x = 1;
      // A value the new effect cannot hold starts again.
      if (USES_X.indexOf(k) === -1 && k !== '6' && p.yz > 0xff) p.yz = 1;
      if (MOVE_TYPES[k]) {
        if (!(p.x >= 1) || p.x > 16) p.x = 1;
        if (p.yz > 0xff || ((k === 'c' || k === 'd') && limits && p.yz > limits.moves)) p.yz = 1;
      }
    } else {
      var digit = '0123456789abcdef'.indexOf(k);
      if (digit === -1) return null;
      p = { n: old.n, x: old.x, yz: old.yz, y: old.y, z: old.z };
      if (at === 1) p.x = digit;
      else if (old.n === '6') { if (at === 2) p.y = digit; else p.z = digit; }
      else {
        var shown = p.yz <= 0xff ? p.yz : 0;
        p.yz = at === 2 ? (digit << 4) | (shown & 0x0f) : (shown & 0xf0) | digit;
      }
    }
    var made = effectFrom(p);
    if (!made || !movesHold(made, limits)) return null;
    var next = at === 0 ? (USES_X.indexOf(p.n) === -1 ? 2 : 1) : (at === 3 ? 0 : at + 1);
    return { patch: { effects: [made].concat(effects.slice(1)) }, place: next };
  }

  // ---- the effects in the inspector (help text C.7)
  // The thirteen effects as the inspector lists them: the help id and the code.
  var EFFECT_HELP = Object.freeze(['1xyz', '2xyz', '3xyz', '4.yz', '5.yz', '6.yz', '7xyz', '8xyz', '9xyz', 'Axyz', 'B.yz', 'Cxyz', 'Dxyz'].map(function (code) {
    return Object.freeze({ id: 'fx.' + code.charAt(0), code: code });
  }));

  // Which field of the effect each place is, its range, and the help id
  // that names it (help text C.7, fx.place.*). A size's range comes from
  // the song model: a step below zero may be one larger.
  function placeFields(e) {
    var size = function (negative) { return { min: 0, max: negative ? 32768 : 32767, digits: 4 }; };
    var byte = { min: 0, max: 255, digits: 2 };
    if (e.type === 'slide' || e.type === 'envelopeSlide') return { x: ['delay', byte, 'x'], yz: ['step', size(e.step < 0), 'yz-step'] };
    if (e.type === 'portamento') return { x: ['delay', byte, 'x'], yz: ['step', size(true), 'yz-step'] };
    if (e.type === 'samplePosition') return { yz: ['line', byte, 'yz-line'] };
    if (e.type === 'ornamentPosition') return { yz: ['step', byte, 'yz-orn'] };
    if (e.type === 'onOff') return { y: ['on', byte, 'y-on'], z: ['off', byte, 'z-off'] };
    if (e.type === 'speed') return { yz: ['frames', { min: 1, max: 255, digits: 2 }, 'yz-speed'] };
    // Moves (pro-grid.md section 6); the words are stand-ins.
    if (MOVE_NUMBERS[e.type]) {
      var many = e.type === 'move' || e.type === 'buzzMove';
      return { x: ['frames', { min: 1, max: 16, digits: 2 }, 'fx.place.x-frames'],
        yz: [many ? 'move' : 'depth', byte, many ? 'fx.place.yz-move' : 'fx.place.yz-depth'] };
    }
    return {};
  }

  // An effect with its help id, its four characters and each place's name
  // and full value and range:
  // { id, code, places: [{ place, label, value, min, max, digits }] }.
  function effectParts(e) {
    var fields = placeFields(e);
    var code = effectCode(e);
    return {
      id: 'fx.' + code.charAt(0),
      code: code,
      places: Object.keys(fields).map(function (place) {
        var f = fields[place], range = f[1];
        var label = f[2].indexOf('.') === -1 ? 'fx.place.' + f[2] : f[2];
        return { place: place, label: label, value: Math.abs(e[f[0]]), min: range.min, max: range.max, digits: range.digits };
      })
    };
  }

  // True unless a C or D effect names a move past the Moves list's length
  // (limits.moves; no limits: not checked).
  function movesHold(e, limits) {
    return !limits || (e.type !== 'move' && e.type !== 'buzzMove') || e.move <= limits.moves;
  }

  // The effect with one place set to a new value, the sign kept; null if
  // the effect has no such place or the value is outside its range, or
  // (limits, as typeEffect's) names a move the song does not hold.
  function effectWith(e, place, value, limits) {
    var f = placeFields(e)[place];
    if (!f || typeof value !== 'number' || Math.floor(value) !== value || value < f[1].min || value > f[1].max) return null;
    var out = {};
    for (var k in e) out[k] = e[k];
    out[f[0]] = (f[0] === 'step' && e.type !== 'portamento' && e.type !== 'ornamentPosition' && e.step < 0) ? (-value || 0) : value;
    return movesHold(out, limits) ? out : null;
  }

  // Changes one cell of a pattern. patch: { note, sample, volume, ... };
  // a value of null takes that field away. A cell left with nothing in it
  // becomes null, as the song model asks. Returns true if anything changed.
  // Given the song, an instrument (`sample` in the patch) goes in the form
  // the song names its instruments in, and Delete takes one named by id
  // (FMT-033, core.setCellInstrument).
  function editCell(pattern, channel, row, patch, song) {
    var list = pattern.channels[channel];
    var before = list[row];
    var cell = {};
    var k;
    if (before) for (k in before) cell[k] = before[k];
    var byId = !!song && patch && patch.sample !== undefined && (App.core.listsInstruments(song) || App.core.namesInstrumentById(song, cell));
    for (k in patch) {
      if (byId && k === 'sample') {
        if (patch[k] === null) App.core.clearCellInstrument(song, cell); else App.core.setCellInstrument(song, cell, patch[k]);
      } else if (patch[k] === null) delete cell[k];
      else if (patch[k] !== undefined) cell[k] = patch[k];
    }
    // Keep the slide belongs to a note number: it goes with the note.
    if (cell.keepSlide !== undefined && typeof cell.note !== 'number') delete cell.keepSlide;
    // A release's own fade belongs to the release (FMT-036): it goes with it.
    if (cell.note !== 'release') { delete cell.release; delete cell.releaseFrames; }
    var after = Object.keys(cell).length ? cell : null;
    if (JSON.stringify(after) === JSON.stringify(before || null)) return false;
    list[row] = after;
    return true;
  }

  // ---- hold for length (touch keyboard): press a key, hold, drag down
  // How many whole rows a drag of dy pixels covers, none for an upward drag.
  function holdLength(dy, rowHeight) {
    if (!(rowHeight > 0) || !(dy > 0)) return 0;
    return Math.floor(dy / rowHeight);
  }

  // The most rows a note at `row` can last: up to the next note in the
  // channel, or the end of the pattern.
  function holdLimit(pattern, channel, row) {
    var list = pattern.channels[channel];
    var r = row + 1;
    while (r < pattern.rows && !(list[r] && typeof list[r].note === 'number')) r++;
    return r - row;
  }

  // Makes the note at `row` last `length` rows: the note-off that ended it
  // moves to row + length. A note-off is not written over a note, and the
  // length stops at the pattern's end. Returns true if the pattern changed.
  function holdApply(pattern, channel, row, length, song) {
    var list = pattern.channels[channel];
    var before = JSON.stringify(list);
    var limit = holdLimit(pattern, channel, row);
    var r;
    for (r = row + 1; r < row + limit; r++) {
      if (list[r] && App.core.isNoteEnd(list[r].note)) editCell(pattern, channel, r, { note: null });
    }
    var to = row + Math.min(length, limit);
    if (length > 0 && to < pattern.rows && !(list[to] && typeof list[to].note === 'number')) {
      editCell(pattern, channel, to, { note: App.core.noteEndFor(list[row], song) });
    }
    return JSON.stringify(list) !== before;
  }

  // ---- recording into a channel (BGN-010, UIX-042: Record in Pro)
  // The notes a recording played (write-tools-model.js fromPlayed: [{ row, length, note }]) written into one grid
  // column of a pattern, one note at a time as a channel plays: a note starting on a row another starts on gives way
  // to the later one played; a note lasts until the next starts or its own length ends, where a note end is written
  // (holdApply). mode 'replace': the notes and note ends already in the column from span.from to span.to go first;
  // 'add': they stay, and a recorded note takes its row. o: { sample (the chosen instrument, or null), song }.
  // -> the number of notes written.
  function writeRecorded(pattern, channel, recorded, mode, span, o) {
    var list = pattern.channels[channel];
    if (!list) return 0;
    var song = o && o.song;
    if (mode === 'replace') {
      for (var r = Math.max(0, span.from); r <= Math.min(pattern.rows - 1, span.to); r++) {
        if (list[r] && (typeof list[r].note === 'number' || App.core.isNoteEnd(list[r].note))) editCell(pattern, channel, r, { note: null, sample: null }, song);
      }
    }
    var byRow = {};
    recorded.forEach(function (n) { if (n.row >= 0 && n.row < pattern.rows) byRow[n.row] = n; });
    var rows = Object.keys(byRow).map(Number).sort(function (a, b) { return a - b; });
    rows.forEach(function (row) {
      var patch = { note: byRow[row].note };
      if (o && o.sample !== null && o.sample !== undefined) patch.sample = o.sample;
      editCell(pattern, channel, row, patch, song);
    });
    rows.forEach(function (row) { holdApply(pattern, channel, row, byRow[row].length, song); });
    return rows.length;
  }

  // ---- copy, cut and paste (EDT-002)
  // A block is a small pattern: { rows, channels: [[cell or null, ...], ...] },
  // every channel `rows` long. It is plain data, so it can go to the
  // clipboard as text and come back.

  function copyOf(value) { return value === undefined || value === null ? null : JSON.parse(JSON.stringify(value)); }

  // The labels on the cells (core/labels.js) follow the grid's cells, in
  // the same step: to(c, row) gives where the cell at grid column c and
  // row is now ({ c, row }), null when it is gone, or undefined when it
  // stays. Labels of a column the grid does not show stay where they are.
  // A grid built without its columns (no song behind it) has no labels.
  function labelsFollow(view, to) {
    if (!view.labels || !view.columns) return;
    var L = App.core.labels;
    L.move(view, function (at) {
      var c = L.gridColumnOf(view, at.address, at.column);
      if (c < 0) return at;
      var now = to(c, at.row);
      if (now === undefined) return at;
      if (!now) return null;
      var place = L.gridPlace(view, now.c);
      return { address: place.address, column: place.column, row: now.row };
    });
  }

  // The rows and channels between two corners ({ row, channel } each),
  // whichever way round they are given.
  function span(a, b) {
    return {
      r0: Math.min(a.row, b.row), r1: Math.max(a.row, b.row),
      c0: Math.min(a.channel, b.channel), c1: Math.max(a.channel, b.channel)
    };
  }

  // Fade in or Fade out over the cells between two corners (EDT-023): in
  // each channel the volume steps from 1 up to 15 (in) or from 15 down to 1
  // (out) over the rows, one row after another. A volume is written only on
  // the rows where the level changes, and the rows between hold it; an
  // empty cell that gets a volume holds that alone, and a volume that the
  // ramp does not need is taken away, so a fade over an older fade replaces
  // it. One row is the loudest for in and the quietest for out. The
  // levels run 1 to 15 because 0 is not a volume the grid holds. Returns
  // how many cells changed; direction is 'in' or 'out', else nothing is done.
  var FADE_LOW = 1, FADE_HIGH = 15;
  function fadeBlock(pattern, a, b, direction) {
    if (direction !== 'in' && direction !== 'out') return 0;
    var s = span(a, b);
    var changed = 0;
    var rows = s.r1 - s.r0 + 1;
    for (var c = s.c0; c <= s.c1; c++) {
      var list = pattern.channels[c];
      var last = null;
      for (var r = s.r0; r <= s.r1; r++) {
        var t = rows === 1 ? 1 : (r - s.r0) / (rows - 1);
        var level = direction === 'in' ? Math.round(FADE_LOW + (FADE_HIGH - FADE_LOW) * t) : Math.round(FADE_HIGH - (FADE_HIGH - FADE_LOW) * t);
        if (rows === 1 && direction === 'out') level = FADE_LOW;
        var cell = list[r] || null;
        var had = cell && cell.volume !== undefined ? cell.volume : undefined;
        var want = level !== last ? level : undefined;
        last = level;
        if (had === want) continue;
        var next = copyOf(cell) || {};
        if (want === undefined) delete next.volume; else next.volume = want;
        list[r] = Object.keys(next).length ? next : null;
        changed += 1;
      }
    }
    return changed;
  }

  // Swaps two channels' cells for the whole pattern: the channel on the
  // left or right of the cursor's (EDT-023). Returns whether anything changed.
  function swapChannels(pattern, a, b) {
    var n = pattern.channels.length;
    if (a === b || a < 0 || b < 0 || a >= n || b >= n) return false;
    var one = JSON.stringify(pattern.channels[a]), two = JSON.stringify(pattern.channels[b]);
    if (one === two) return false;
    var keep = pattern.channels[a];
    pattern.channels[a] = pattern.channels[b];
    pattern.channels[b] = keep;
    labelsFollow(pattern, function (c, row) { return c === a ? { c: b, row: row } : c === b ? { c: a, row: row } : undefined; });
    return true;
  }

  // A copy of the cells between two corners of a pattern. Event markers
  // belong to the whole row and are copied as the noise is: a block that
  // covers channel A, the channel beside the row's own columns, carries
  // the markers of its rows as events: [{ row, value }], row counted from
  // the block's top; a block with none on its rows has no such list.
  // Given the song, a cell naming an instrument by id is copied naming it
  // by `sample`, so the block reads the same in any song (FMT-033).
  function copyBlock(pattern, a, b, song) {
    var s = span(a, b);
    var channels = [];
    for (var c = s.c0; c <= s.c1; c++) {
      var list = [];
      for (var r = s.r0; r <= s.r1; r++) {
        var one = copyOf(pattern.channels[c][r]);
        if (song && one && App.core.namesInstrumentById(song, one)) {
          var id = App.core.cellInstrument(song, one);
          App.core.clearCellInstrument(song, one);
          one.sample = id;
        }
        list.push(one);
      }
      channels.push(list);
    }
    var block = { rows: s.r1 - s.r0 + 1, channels: channels };
    if (s.c0 === 0) {
      var marks = (pattern.events || []).filter(function (e) { return e.row >= s.r0 && e.row <= s.r1; })
        .map(function (e) { return App.core.eventMoved(e, e.row - s.r0); });
      if (marks.length) block.events = marks;
    }
    return block;
  }

  // Fills the cells between the first and last chosen rows of each channel
  // with evenly spaced values (interaction.md 1.4, Ctrl+I): field 'volume'
  // the volumes, 'effect' the numbers of the first effect when both ends
  // have the same kind. even(a, b, n) gives n values from a to b. A channel
  // whose two ends do not both hold one is left alone. Returns how many
  // cells changed.
  function interpolateBlock(pattern, a, b, field, even) {
    var s = span(a, b);
    var changed = 0;
    var n = s.r1 - s.r0 + 1;
    if (n < 3) return 0;
    for (var c = s.c0; c <= s.c1; c++) {
      var list = pattern.channels[c];
      var top = list[s.r0], end = list[s.r1];
      if (field === 'volume') {
        if (!top || !end || typeof top.volume !== 'number' || typeof end.volume !== 'number') continue;
        var vols = even(top.volume, end.volume, n);
        for (var r = s.r0 + 1; r < s.r1; r++) {
          var v = Math.max(1, Math.min(15, vols[r - s.r0]));
          if (list[r] && list[r].volume === v) continue;
          list[r] = list[r] ? copyOf(list[r]) : {};
          list[r].volume = v;
          changed += 1;
        }
      } else {
        var f0 = top && top.effects && top.effects[0], f1 = end && end.effects && end.effects[0];
        if (!f0 || !f1 || f0.type !== f1.type) continue;
        var keys = Object.keys(f0).filter(function (k) { return k !== 'type' && typeof f0[k] === 'number' && typeof f1[k] === 'number'; });
        if (!keys.length) continue;
        var runs = {};
        keys.forEach(function (k) { runs[k] = even(f0[k], f1[k], n); });
        for (var q = s.r0 + 1; q < s.r1; q++) {
          var fx = { type: f0.type };
          Object.keys(f0).forEach(function (k) { if (k !== 'type') fx[k] = runs[k] ? runs[k][q - s.r0] : f0[k]; });
          var cell = list[q] ? copyOf(list[q]) : {};
          var effects = cell.effects ? cell.effects.slice() : [];
          if (JSON.stringify(effects[0]) === JSON.stringify(fx)) continue;
          effects[0] = fx;
          cell.effects = effects;
          list[q] = cell;
          changed += 1;
        }
      }
    }
    return changed;
  }

  // Empties the cells between two corners and, when they cover channel A,
  // takes the markers off their rows. Returns how many held something,
  // each marker counting as one.
  function clearBlock(pattern, a, b) {
    var s = span(a, b);
    var cleared = 0;
    for (var c = s.c0; c <= s.c1; c++) {
      for (var r = s.r0; r <= s.r1; r++) {
        if (pattern.channels[c][r]) { pattern.channels[c][r] = null; cleared += 1; }
      }
    }
    if (s.c0 === 0) {
      for (var m = s.r0; m <= s.r1; m++) if (setEvent(pattern, m, null)) cleared += 1;
    }
    labelsFollow(pattern, function (c, row) { return c >= s.c0 && c <= s.c1 && row >= s.r0 && row <= s.r1 ? null : undefined; });
    return cleared;
  }

  // Takes a row out of the channels given (a list of channel numbers) and
  // pulls everything below it up one; the last row is left empty. Across
  // every channel the event markers move up with the rows. Returns true if
  // anything changed.
  function deleteRow(pattern, channels, row) {
    var changed = everyChannel(pattern, channels) ? shiftEvents(pattern, row, -1) : false;
    channels.forEach(function (c) {
      var list = pattern.channels[c];
      for (var r = row; r < pattern.rows; r++) {
        var next = r + 1 < pattern.rows ? (list[r + 1] || null) : null;
        if ((list[r] || null) !== next) changed = true;
        list[r] = next;
      }
    });
    labelsFollow(pattern, function (c, r) {
      if (channels.indexOf(c) === -1 || r < row) return undefined;
      return r === row ? null : { c: c, row: r - 1 };
    });
    return changed;
  }

  // Puts an empty row into the channels given and pushes everything from
  // there down one; what was on the last row is lost. Across every channel
  // the event markers move down with the rows. Returns true if anything
  // changed.
  function insertRow(pattern, channels, row) {
    var changed = everyChannel(pattern, channels) ? shiftEvents(pattern, row, 1) : false;
    channels.forEach(function (c) {
      var list = pattern.channels[c];
      for (var r = pattern.rows - 1; r >= row; r--) {
        var next = r > row ? (list[r - 1] || null) : null;
        if ((list[r] || null) !== next) changed = true;
        list[r] = next;
      }
    });
    labelsFollow(pattern, function (c, r) {
      if (channels.indexOf(c) === -1 || r < row) return undefined;
      return r + 1 >= pattern.rows ? null : { c: c, row: r + 1 };
    });
    return changed;
  }

  // Writes a block into a pattern with its top left corner at `at`
  // ({ row, channel }), over what is there: an empty cell of the block
  // empties the cell it lands on (or, with merge, leaves it alone, and a
  // cell that holds something goes over it whole). It stops at the end of the pattern and at
  // the last channel. limits: { samples, ornaments, song }, how many the song has:
  // a cell that names one the song does not have (a block from another
  // song) loses that field; with `song`, an instrument is looked for by its
  // id in the song's list (FMT-033). Where a note was before a fix moved it
  // (placedAt) belongs to the place copied from and is not carried.
  // A block that carries event markers (copyBlock) puts them on the rows
  // it lands on, whichever channel it lands in, since a marker has no
  // channel; a row of the block with none takes the marker off the row it
  // lands on (with merge, leaves it). A block with no list leaves the
  // markers alone.
  // Returns { changed, rowsLeftOut, channelsLeftOut, dropped, noInstrument,
  // noOrnament }: dropped counts the fields lost, the last two the cells
  // that lost an instrument and the cells that lost an ornament.
  function pasteBlock(pattern, block, at, limits, merge) {
    var rows = Math.min(block.rows, pattern.rows - at.row);
    var channels = Math.min(block.channels.length, pattern.channels.length - at.channel);
    var result = { changed: false, rowsLeftOut: block.rows - rows, channelsLeftOut: block.channels.length - channels, dropped: 0, noInstrument: 0, noOrnament: 0 };
    var written = {};
    var hasSample = limits.song && App.core && App.core.instrumentPlace
      ? function (id) { return App.core.instrumentPlace(limits.song, id) !== -1; }
      : function (id) { return id < limits.samples; };
    for (var c = 0; c < channels; c++) {
      for (var r = 0; r < rows; r++) {
        var cell = copyOf(block.channels[c][r]);
        if (cell) {
          delete cell.placedAt;
          if (cell.sample !== undefined && !hasSample(cell.sample)) { delete cell.sample; result.dropped += 1; result.noInstrument += 1; }
          if (cell.ornament !== undefined && !(cell.ornament < limits.ornaments)) { delete cell.ornament; result.dropped += 1; result.noOrnament += 1; }
          // A block names its instruments by `sample`; pasted, the cell names it as the song does (FMT-033).
          if (cell.sample !== undefined && limits.song && App.core.setCellInstrument) App.core.setCellInstrument(limits.song, cell, cell.sample);
          if (!Object.keys(cell).length) cell = null;
        }
        var list = pattern.channels[at.channel + c];
        if (merge && !cell) continue;
        if (JSON.stringify(cell) !== JSON.stringify(list[at.row + r] || null)) {
          list[at.row + r] = cell;
          result.changed = true;
          (written[at.channel + c] = written[at.channel + c] || {})[at.row + r] = true;
        }
      }
    }
    if (Array.isArray(block.events)) {
      var marks = {};
      block.events.forEach(function (e) { marks[e.row] = e; });
      for (var m = 0; m < rows; m++) {
        var value = marks[m] === undefined ? null : marks[m].value;
        if (value === null && merge) continue;
        if (setEvent(pattern, at.row + m, value, value === null ? undefined : marks[m].frame || 0)) result.changed = true;
      }
    }
    // A cell written over loses its label: the label was the old cell's.
    labelsFollow(pattern, function (c, row) { return written[c] && written[c][row] ? null : undefined; });
    return result;
  }

  // ---- the sounds that travel with a paste (EDT-026, "Between projects")

  // The sounds and ornaments a block's cells use, as they stand in the song now, with the chip clock they
  // were written for: what the clipboard keeps beside the cells so another project can bring them.
  function soundsOfBlock(song, block) {
    var origin = { clock: song.target.clock, samples: {}, ornaments: {} };
    (block.channels || []).forEach(function (list) {
      (list || []).forEach(function (cell) {
        if (!cell) return;
        // Kept by the id the cell names (FMT-033), the copy without it.
        var named = App.core.cellInstrument(song, cell);
        var smp = named !== undefined ? App.core.instrumentOf(song, named) : undefined;
        if (smp) { origin.samples[named] = copyOf(smp); delete origin.samples[named].id; }
        if (cell.ornament !== undefined && song.ornaments && song.ornaments[cell.ornament]) origin.ornaments[cell.ornament] = copyOf(song.ornaments[cell.ornament]);
      });
    });
    return origin;
  }

  // Two sounds are the same when everything but their names (and an instrument's id) is.
  // An instrument is compared as stored (FMT-032), so one held as the editors hold it and the same one
  // held as stored are the same sound; its name and id do not count.
  function sameSound(a, b) { return soundKey(a) === soundKey(b); }
  function soundKey(s) {
    var IF = App.core && App.core.instrumentForm;
    var x = copyOf(s);
    if (IF && (x.frames !== undefined || x.lanes !== undefined)) x = IF.toStored(x);
    delete x.name;
    delete x.id;
    var out = {};
    Object.keys(x).sort().forEach(function (k) { out[k] = x[k]; });
    return JSON.stringify(out);
  }

  // Moves the sounds of a block written for another clock to this song's clock through the chip switch's
  // retune (CNV-001), the cells with them. Returns { block, samples, ornaments } or null where the retune is
  // not loaded; the cells and sounds are the same shape as given.
  function retuned(song, block, origin) {
    var sw = App.conversion && App.conversion.switchChip;
    if (!sw || !App.core || !App.core.createSong) return null;
    var most = function (o) { return Object.keys(o).reduce(function (m, k) { return Math.max(m, Number(k)); }, -1); };
    var scratch = App.core.createSong({ rows: block.rows, target: { clock: origin.clock, chips: Math.max(1, Math.ceil(block.channels.length / 3)) } });
    var fillS = scratch.samples[0];
    scratch.samples = [];
    for (var i = 0; i <= most(origin.samples); i++) scratch.samples.push(origin.samples[i] ? copyOf(origin.samples[i]) : copyOf(fillS));
    App.core.storeInstruments(scratch);
    var fillO = (scratch.ornaments || [])[0];
    if (scratch.ornaments && fillO) {
      scratch.ornaments = [];
      for (var j = 0; j <= most(origin.ornaments); j++) scratch.ornaments.push(origin.ornaments[j] ? copyOf(origin.ornaments[j]) : copyOf(fillO));
    }
    scratch.patterns[0].channels = App.core.songChips.cellsFrom(block.channels.map(function (list) { return copyOf(list); }));
    var res = sw(scratch, { clock: song.target.clock, retune: true });
    var out = { block: { rows: block.rows, channels: App.core.positionCells(res.song.patterns[0]), events: block.events }, samples: {}, ornaments: {}, report: res.report };
    Object.keys(origin.samples).forEach(function (k) { out.samples[k] = res.song.samples[k]; });
    Object.keys(origin.ornaments).forEach(function (k) { out.ornaments[k] = (res.song.ornaments || [])[k] || origin.ornaments[k]; });
    return out;
  }

  // Brings a block of cells from another project into this song, inside the edit that pastes it: the
  // sounds and ornaments its cells use are looked for in this song (an identical one is used, not added a
  // second time), else added at the end (an instrument under the lowest free id, FMT-033); the cells are
  // renumbered to them (an instrument by its id). A block written for another chip
  // clock is first moved to this song's clock through the retune. Returns { block, added, reused, left,
  // retuned } with the block to paste; a sound with no room left is counted in `left` and its cells lose it.
  function carryBlock(song, block, origin) {
    var o = { clock: origin.clock, samples: origin.samples || {}, ornaments: origin.ornaments || {} };
    var made = { block: block, samples: o.samples, ornaments: o.ornaments };
    var retunedBy = false;
    if (o.clock !== song.target.clock) {
      var r = retuned(song, block, o);
      if (r) { made = r; retunedBy = true; }
    }
    var res = { block: copyOf(made.block), added: 0, reused: 0, left: 0, retuned: retunedBy };
    var lim = App.core.SONG_LIMITS;
    song.ornaments = song.ornaments || [];
    var maps = { sample: {}, ornament: {} };
    function bring(kind, list, from, limit) {
      Object.keys(from).forEach(function (k) {
        var found = -1;
        for (var i = 0; i < list.length && found < 0; i++) if (sameSound(list[i], from[k])) found = i;
        if (found >= 0) { maps[kind][k] = kind === 'sample' ? App.core.instrumentIdAt(song, found) : found; res.reused += 1; return; }
        if (list.length >= limit) { maps[kind][k] = null; res.left += 1; return; }
        if (kind === 'sample') maps[kind][k] = App.core.instrumentAdd(song, from[k]);
        else { list.push(copyOf(from[k])); maps[kind][k] = list.length - 1; }
        res.added += 1;
      });
    }
    bring('sample', song.samples, made.samples, lim.samples);
    bring('ornament', song.ornaments, made.ornaments, lim.ornaments);
    res.block.channels.forEach(function (list) {
      (list || []).forEach(function (cell) {
        if (!cell) return;
        if (cell.sample !== undefined) { if (maps.sample[cell.sample] === undefined || maps.sample[cell.sample] === null) delete cell.sample; else cell.sample = maps.sample[cell.sample]; }
        if (cell.ornament !== undefined) { if (maps.ornament[cell.ornament] === undefined || maps.ornament[cell.ornament] === null) delete cell.ornament; else cell.ornament = maps.ornament[cell.ornament]; }
      });
    });
    return res;
  }

  // ---- drum hits and tracker cells (EDT-026, "Between kinds")

  var DRUM_NOTE = 60;
  var HIT_VOLUME = { 1: 10, 2: 13, 3: 15 };

  // A song sample that plays a kit drum: the drum's frames as tracker sample frames, each pitch a period
  // offset from the note the cells play (so it sounds at the drum's own pitch on this song's clock) and each
  // hiss pitch an offset from the cell's base noise 16.
  function drumSample(song, drum) {
    var period = App.core.songPeriodLookup(song);
    var base = period(DRUM_NOTE);
    var clock = song.target.clock;
    var frames = drum.frames.map(function (f) {
      var tone = typeof f.hz === 'number' && f.hz > 0;
      var noise = typeof f.noise === 'number';
      var p = tone ? Math.round(clock / (16 * f.hz)) - base : 0;
      return {
        tone: tone, noise: noise, env: false, volume: Math.max(0, Math.min(15, f.level)), pitch: Math.max(-4000, Math.min(4000, p)),
        noiseOffset: noise ? Math.max(-16, Math.min(15, f.noise - 16)) : 0, volumeSlide: 0
      };
    });
    // A drum ends: a silent last frame is where the sample stays.
    frames.push({ tone: false, noise: false, env: false, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    return { name: drum.name || drum.id, loop: frames.length - 1, frames: frames };
  }

  // Cells for drum hits ({ drum, step, level }, steps from the first): one channel, each hit a note on a
  // sample that plays that drum, found in the song (an identical one is used) or added to it. Changes the song
  // only by adding samples; call it inside the edit that pastes. kit: core.kitOf(song).
  function hitsBlock(song, hits, kit) {
    var made = {}, rows = 1;
    var list = [];
    hits.forEach(function (x) { rows = Math.max(rows, x.step + 1); });
    for (var i = 0; i < rows; i++) list.push(null);
    var added = 0;
    hits.forEach(function (x) {
      var id = App.core.resolveDrum(kit, x.drum);
      var drum = kit.drums.filter(function (d) { return d.id === id; })[0];
      if (!drum) return;
      if (made[id] === undefined) {
        var smp = drumSample(song, drum);
        var found = -1;
        // The cell names the instrument by its id (FMT-033); a new one takes the lowest free id.
        for (var k = 0; k < song.samples.length && found < 0; k++) if (sameSound(song.samples[k], smp)) found = App.core.instrumentIdAt(song, k);
        if (found < 0 && song.samples.length < App.core.SONG_LIMITS.samples) { found = App.core.instrumentAdd(song, smp); added += 1; }
        made[id] = found;
      }
      if (made[id] < 0) return;
      var cell = { note: DRUM_NOTE, sample: made[id], volume: HIT_VOLUME[x.level] || HIT_VOLUME[2] };
      if (drum.frames.some(function (f) { return typeof f.noise === 'number'; })) cell.noise = 16;
      list[x.step] = cell;
    });
    return { block: { rows: rows, channels: [list] }, added: added };
  }

  // The mark at the start of a block's text. Neutral on purpose (NFR-009):
  // it is how one window of the app knows another's rows.
  var BLOCK_KIND = 'pattern-block';
  var BLOCK_START = '{"kind":"' + BLOCK_KIND + '","version":1,';
  // The most a block can hold: the song model's largest pattern and three
  // chips of three channels.
  var BLOCK_MAX_ROWS = 256;
  var BLOCK_MAX_CHANNELS = 9;

  // from: where the block came from ({ token, origin }, soundsOfBlock), so another window can bring the sounds.
  function blockToText(block, from) {
    var marks = Array.isArray(block.events) ? ',"events":' + JSON.stringify(block.events) : '';
    var came = from && from.origin ? ',"from":' + JSON.stringify({ token: from.token, origin: from.origin }) : '';
    return BLOCK_START + '"rows":' + block.rows + ',"channels":' + JSON.stringify(block.channels) + marks + came + '}';
  }

  // Whether a block's event markers are ones the song model would take
  // (the song check's own rule, core.eventMarkerErrors): { row, value,
  // frame? }, a row of the block, one a row.
  function goodEvents(events, rows) {
    if (!Array.isArray(events)) return false;
    var seen = {};
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (App.core.eventMarkerErrors(e, rows).length || seen[e.row]) return false;
      seen[e.row] = true;
    }
    return true;
  }

  // The block a text holds, or null if the text is anything else: other
  // text from the clipboard, or a block with a cell the song model would
  // refuse. Never throws.
  function plainMap(m, most) {
    return !!m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length <= most &&
      Object.keys(m).every(function (k) { return /^[0-9]+$/.test(k) && Number(k) < 256 && m[k] && typeof m[k] === 'object'; });
  }

  function blockFromText(text) {
    if (typeof text !== 'string' || text.indexOf(BLOCK_START) !== 0) return null;
    var data;
    try { data = JSON.parse(text); } catch { return null; }
    if (!data || data.kind !== BLOCK_KIND || data.version !== 1) return null;
    var rows = data.rows, channels = data.channels;
    if (typeof rows !== 'number' || Math.floor(rows) !== rows || rows < 1 || rows > BLOCK_MAX_ROWS) return null;
    if (!Array.isArray(channels) || channels.length < 1 || channels.length > BLOCK_MAX_CHANNELS) return null;
    for (var c = 0; c < channels.length; c++) {
      if (!Array.isArray(channels[c]) || channels[c].length !== rows) return null;
      for (var r = 0; r < rows; r++) {
        if (channels[c][r] === undefined || App.core.cellErrors(channels[c][r]).length) return null;
      }
    }
    var block = { rows: rows, channels: channels };
    if (data.events !== undefined) {
      if (!goodEvents(data.events, rows)) return null;
      block.events = data.events;
    }
    // The sounds that came with the block: kept only where they are the right shape (the song model checks them
    // again before they are used).
    var f = data.from;
    if (f && typeof f === 'object' && f.origin && typeof f.origin === 'object' && Number.isInteger(f.origin.clock) && f.origin.clock > 0 &&
        plainMap(f.origin.samples, App.core.SONG_LIMITS.samples) && plainMap(f.origin.ornaments, App.core.SONG_LIMITS.ornaments)) {
      block.from = { token: typeof f.token === 'string' ? f.token : undefined, origin: { clock: f.origin.clock, samples: f.origin.samples, ornaments: f.origin.ornaments } };
    }
    return block;
  }

  // What a key typed at the cursor does to the cell: a patch for editCell,
  // or null if the key means nothing in that field.
  //   context: { octave, cell, samples: how many instruments the song has,
  //              ornaments: how many ornaments it has (1, the empty one,
  //              if left out), period: the envelope period a typed shape
  //              takes (envelopePeriodAt; 0 if left out),
  //              higher: true to enter a note an octave up (Shift) }
  function keyToPatch(field, key, context) {
    var k = String(key).toLowerCase();
    if (k === 'delete') {
      if (field === 'note') return { note: null };
      if (field === 'instrument') return { sample: null };
      if (field === 'envelope') return { envelope: null };
      if (field === 'ornament') return { ornament: null };
      if (field === 'volume') return { volume: null };
      // The first effect only, the one shown; the next then shows
      // (pro-grid.md section 5).
      if (field === 'effect') {
        var rest = ((context && context.cell && context.cell.effects) || []).slice(1);
        return { effects: rest.length ? rest : null };
      }
      return null;
    }
    if (k.length !== 1) return null;
    if (field === 'note') {
      if (k === 'a') return { note: 'off' };
      // K takes the note away and leaves the rest of the cell.
      if (k === 'k') return { note: null };
      var note = keyToNote(k, context.octave, context.higher);
      return note === null ? null : { note: note };
    }
    var digit = '0123456789abcdef'.indexOf(k);
    if (digit === -1) return null;
    if (field === 'volume') return digit >= 1 ? { volume: digit } : null;
    if (field === 'instrument') {
      // The number typed is the number shown: one more than the model's,
      // so 01 is the first instrument. Two digits typed one after the
      // other: the old low digit moves up.
      // It is the instrument's place in the list; the cell stores its id.
      var had = context.cell ? App.core.cellInstrument(context.song, context.cell) : undefined;
      var old = had !== undefined ? placeOf(context.song, had) + 1 : 0;
      var two = ((old & 0x0f) << 4) | digit;
      if (two >= 1 && two <= context.samples) return { sample: idAt(context.song, two - 1) };
      return digit >= 1 && digit <= context.samples ? { sample: idAt(context.song, digit - 1) } : null;
    }
    // Envelope: 1 to E is the shape, at the period of the row; F is "off";
    // 0 is not a shape.
    if (field === 'envelope') {
      if (digit === 15) return { envelope: 'off' };
      return digit >= 1 ? { envelope: { shape: digit, period: context.period || 0 } } : null;
    }
    // Ornament: 0 (none) to F, only one the song has. In a song holding
    // ornaments past F, two digits typed one after the other, as the
    // instrument's: the old low digit moves up (FMT-039).
    if (field === 'ornament') {
      var count = context.ornaments || 1;
      if (count > ONE_DIGIT) {
        var was = context.cell && typeof context.cell.ornament === 'number' ? context.cell.ornament : 0;
        var both = ((was & 0x0f) << 4) | digit;
        if (both < count) return { ornament: both };
      }
      return digit < count ? { ornament: digit } : null;
    }
    // The effect part is typed through typeEffect, which keeps its place.
    return null;
  }

  // A column's first note keeps its instrument (FMT-033): the string id to say when this patch would
  // take it from the cell at this row of the pattern (Delete in the instrument column), else null.
  function firstSoundKept(song, pattern, row, cell, patch) {
    if (!patch || patch.sample !== null || !cell || App.core.cellInstrument(song, cell) === undefined) return null;
    return App.core.isFirstNote(song, pattern, row, cell) ? 'tracker.first-sound-kept' : null;
  }

  // Why a key typed in a number column changed nothing, as { id, vars } for the status line, or null
  // when the key is not one a person meant (a letter in a column of digits is named too).
  // context: { samples, ornaments }.
  function refusal(field, key, context) {
    var k = String(key).toLowerCase();
    if (k.length !== 1 || ['instrument', 'envelope', 'ornament', 'volume'].indexOf(field) === -1) return null;
    var digit = '0123456789abcdef'.indexOf(k);
    if (digit === -1) return { id: 'tracker.refuse.digit', vars: {} };
    if (field === 'instrument' && digit === 0) return null;   // 0 can begin 01 to 0F
    if (field === 'volume') return { id: 'tracker.refuse.volume', vars: {} };
    if (field === 'envelope') return { id: 'tracker.refuse.shape', vars: {} };
    if (field === 'ornament') return { id: 'tracker.refuse.ornament', vars: { n: hex(Math.max(0, (context.ornaments || 1) - 1), (context.ornaments || 1) > ONE_DIGIT ? 2 : 1), count: String(Math.max(0, (context.ornaments || 1) - 1)) } };
    return { id: 'tracker.refuse.instrument', vars: { n: hex(context.samples || 0, 2), count: String(context.samples || 0) } };
  }

  // What an instrument is built from, for the list: 'buzz' if any line
  // lets the hardware envelope sound, 'noise' if it is noise with no tone,
  // 'drum' if it mixes noise and tone, else 'tone'.
  function instrumentType(sample) {
    var tone = false, noise = false, env = false;
    // A lane sound is read from its Switches lane (a sound with no such lane plays tone).
    var own = App.core.instrumentForm.soundLanes(sample);
    var sw = own ? (own.switches ? own.switches.steps : [{ tone: true }]) : App.core.instrumentForm.tableLines(sample).frames;
    (sw || []).forEach(function (f) {
      if (f.tone) tone = true;
      if (f.noise) noise = true;
      if (f.env || f.buzz) env = true;
    });
    if (env) return 'buzz';
    if (noise && !tone) return 'noise';
    if (noise) return 'drum';
    return 'tone';
  }

  // The instrument a channel of a pattern uses most, or null if none.
  // `song`: the song the pattern is of, for cells naming an instrument by id.
  function mostUsedSample(pattern, channel, song) {
    var counts = {};
    var best = null;
    (pattern.channels[channel] || []).forEach(function (cell) {
      var named = cell ? App.core.cellInstrument(song, cell) : undefined;
      if (named === undefined) return;
      counts[named] = (counts[named] || 0) + 1;
      if (best === null || counts[named] > counts[best]) best = named;
    });
    return best;
  }

  // The first channel (0, 1, 2...) whose cells use each instrument, across
  // the whole song: an instrument takes the colour of the part that uses it.
  function sampleChannels(song) {
    var first = {};
    song.patterns.forEach(function (pattern) {
      App.core.positionCells(pattern).forEach(function (list, channel) {
        list.forEach(function (cell) {
          var named = cell ? App.core.cellInstrument(song, cell) : undefined;
          if (named !== undefined && first[named] === undefined) first[named] = channel;
        });
      });
    });
    return first;
  }

  // The move a C or D effect plays: its entry in the song's Moves list (its
  // number counts from 1), or null for none, a stop or another effect.
  function moveOf(song, e) {
    if (!e || (e.type !== 'move' && e.type !== 'buzzMove') || !(e.move > 0)) return null;
    return (song && song.moves && song.moves[e.move - 1]) || null;
  }

  // Added to the object the start-up file made (tracker-basics.js).
  Object.assign(ui.tracker, {
    FIELDS: FIELDS,
    GROUP_OF: GROUP_OF,
    TYPED: TYPED,
    EMPTY: EMPTY,
    effectCode: effectCode,
    rowText: rowText,
    rowShared: rowShared,
    eventAt: eventAt,
    setEvent: setEvent,
    envelopePeriodAt: envelopePeriodAt,
    refusal: refusal,
    envPeriodFor: envPeriodFor,
    envNoteOf: envNoteOf,
    typeRowNote: typeRowNote,
    toggleFollow: toggleFollow,
    followPatch: followPatch,
    NOTE_MIN: NOTE_MIN,
    NOTE_MAX: NOTE_MAX,
    noteName: noteName,
    cellText: cellText,
    ornamentPlaces: ornamentPlaces,
    drawnText: drawnText,
    rowKind: rowKind,
    OCTAVE_MIN: OCTAVE_MIN,
    OCTAVE_MAX: OCTAVE_MAX,
    STEP_MIN: STEP_MIN,
    STEP_MAX: STEP_MAX,
    holdLength: holdLength,
    holdLimit: holdLimit,
    writeRecorded: writeRecorded,
    holdApply: holdApply,
    octaveAfter: octaveAfter,
    deleteRow: deleteRow,
    insertRow: insertRow,
    moveCursor: moveCursor,
    shownFields: shownFields,
    WIDE: WIDE,
    shownWide: shownWide,
    typeRowWide: typeRowWide,
    typeEffect: typeEffect,
    EFFECT_HELP: EFFECT_HELP,
    effectParts: effectParts,
    effectWith: effectWith,
    moveOf: moveOf,
    editCell: editCell,
    keyToPatch: keyToPatch,
    firstSoundKept: firstSoundKept,
    copyBlock: copyBlock,
    interpolateBlock: interpolateBlock,
    clearBlock: clearBlock,
    fadeBlock: fadeBlock,
    swapChannels: swapChannels,
    pasteBlock: pasteBlock,
    soundsOfBlock: soundsOfBlock,
    carryBlock: carryBlock,
    hitsBlock: hitsBlock,
    drumSample: drumSample,
    sameSound: sameSound,
    blockToText: blockToText,
    blockFromText: blockFromText,
    instrumentType: instrumentType,
    mostUsedSample: mostUsedSample,
    sampleChannels: sampleChannels,
    full: true
  });
})();
