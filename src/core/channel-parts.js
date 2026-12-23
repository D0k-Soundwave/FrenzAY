// SPDX-License-Identifier: GPL-3.0-or-later
// Imported songs in Simple view (docs/design/imported-songs.md): a song whose
// music is in channel cells (a tracker file, or a song written in Pro's grid)
// is shown with one part for each channel that has notes, and Simple edits
// those cells directly. Nothing is fitted again, moved between channels or
// re-planned, so an unchanged song plays, saves and exports exactly as it
// did, and an edit changes only the cells it touches (section 2).
//
// A channel part's key is 'ch' and the channel's number ('ch0' is A). Its
// notes are read from the channel's own column: a note lasts until the
// channel's next note, a note off or the block's end (section 4.1).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var isNote = function (c) { return !!c && typeof c.note === 'number'; };
  var copyOf = function (v) { return JSON.parse(JSON.stringify(v)); };
  // What a note's cell carries with it when it moves: everything but a tempo
  // change, which stays on its step (section 4.9).
  var NOTE_FIELDS = ['note', 'sample', 'sound', 'ornament', 'volume', 'envelope', 'noise', 'placedAt', 'keepSlide'];
  // What a channel keeps from one cell to the next (the sequencer's applyCell).
  var CARRIED = ['sample', 'ornament', 'volume', 'envelope'];

  function keyOf(channel) { return 'ch' + channel; }
  function isChannelPart(key) { return typeof key === 'string' && /^ch\d+$/.test(key); }
  function channelOf(key) { return Number(String(key).slice(2)); }
  // The rows of channel n, read and put at its address (FMT-030).
  function cellsOf(pattern, n) { return core.songChips.cellsOfChannel(pattern, n); }
  function setCells(pattern, n, rows) { core.songChips.setCellsAt(pattern, core.songChips.addressOf(n), rows); }

  // True when the song's music is in channel cells: a cell holds a note and
  // no block has notes in Simple's parts. Songs made in Simple, and MIDI,
  // MOD and MusicXML imports, have part notes and are shown as before.
  function isCellSong(song) {
    if (!song || !Array.isArray(song.patterns)) return false;
    var cells = false;
    for (var p = 0; p < song.patterns.length; p++) {
      var pattern = song.patterns[p];
      if (core.hasPartNotes && core.hasPartNotes(pattern)) return false;
      if (!cells) cells = core.songChips.someCells(pattern, function (list) { return list.some(isNote); });
    }
    return cells;
  }

  // ---- what a sound is (section 4.5 and 5.2)

  // A sample's voice: whether it is a drum (and which), from its frames.
  // A drum dies away within a short time [A: 16 frames, a third of a second]
  // or is nearly all hiss [A: three heard frames in four]; a hiss with a
  // falling pitch is a snare, a short hiss a hi-hat [A: up to 4 frames], a
  // tone falling fast a kick.
  var SHORT = 16, HISS = 0.75, HAT = 4, SWEEP = 256;
  function drumOf(smp) {
    var sample = smp && core.instrumentForm.tableLines(smp);
    if (!sample || !Array.isArray(sample.frames) || !sample.frames.length) return null;
    var frames = sample.frames;
    var heard = frames.filter(function (f) { return f.volume > 0; });
    if (!heard.length) return null;
    var peak = Math.max.apply(null, heard.map(function (f) { return f.volume; }));
    var tail = frames.slice(sample.loop || 0).map(function (f) { return f.volume; });
    var dies = Math.max.apply(null, tail.length ? tail : [0]) <= Math.floor(peak / 3) && heard.length <= SHORT;
    var hiss = heard.filter(function (f) { return f.noise; }).length / heard.length;
    var sweep = Math.max.apply(null, frames.map(function (f) { return Math.abs(f.pitch || 0); }));
    if (hiss >= HISS || (dies && hiss >= 0.5)) return sweep >= SWEEP || heard.length > HAT ? 'snare' : 'hat';
    if (dies && sweep >= SWEEP) return 'kick';
    return null;
  }
  // An ornament that plays other notes of a chord: the fast chords of a
  // tracker song. One that only jumps octaves plays the same note, so it is
  // not a chord.
  function isArpeggio(orn) {
    if (!orn || !Array.isArray(orn.steps)) return false;
    var m = function (x) { return ((x % 12) + 12) % 12; };
    return orn.steps.some(function (x) { return m(x) !== m(orn.steps[0]); });
  }
  // The job one note does: 'drums', 'bass', 'chords' or 'lead'. A note with
  // the buzz on, or below C3 [A: 48, the foot of the usual tune range], is a
  // bass note.
  var LOW = 48;
  function roleOf(song, n) {
    if (n.drum) return 'drums';
    if (isArpeggio(song.ornaments[n.ornament || 0])) return 'chords';
    if ((n.envelope && n.envelope !== 'off') || n.note < LOW) return 'bass';
    return 'lead';
  }

  // ---- reading a block

  // The notes of each channel of block `patternIndex`, as Simple's parts:
  // { ch0: [{ row, length, note, sample, ornament, volume, envelope,
  //   drum, effect }], ... } for the channels that have notes in the song.
  // sample, ornament, volume and envelope are what the channel plays the
  // note with (carried from earlier cells; undefined where the block does
  // not set it).
  function notesOf(song, patternIndex) {
    var pattern = song.patterns[patternIndex];
    var out = {};
    partList(song).forEach(function (part) { out[part.key] = channelNotes(song, pattern, part.channel); });
    return out;
  }

  function channelNotes(song, pattern, channel) {
    var list = cellsOf(pattern, channel) || [];
    var state = {};
    var notes = [];
    var open = null;
    for (var r = 0; r < pattern.rows; r++) {
      var c = list[r];
      if (!c) continue;
      CARRIED.forEach(function (k) { if (c[k] !== undefined) state[k] = c[k]; });
      // An instrument named by id (FMT-033) is carried as its id.
      var named = core.cellInstrument(song, c);
      if (named !== undefined) state.sample = named;
      if (c.note === undefined) continue;
      if (open) { open.length = r - open.row; open = null; }
      if (core.isNoteEnd(c.note)) continue;
      var n = { row: r, length: pattern.rows - r, note: c.note };
      CARRIED.forEach(function (k) { if (state[k] !== undefined) n[k] = copyOf(state[k]); });
      n.drum = drumOf(core.instrumentOf(song, n.sample || 0));
      n.effect = effectOf(c);
      n.from = r;
      notes.push(n);
      open = n;
    }
    return notes;
  }

  // ---- the parts of the song (section 3)

  // One part for each channel that has notes anywhere in the song, named by
  // what it mostly plays: roles holds one job, or two where the channel
  // shares two (the second at least a quarter of its notes [A]), the bigger
  // share first (D0k's ruling, 6 December 2026). Parts that would get the
  // same name are numbered from 1; number is null otherwise.
  // -> [{ key, channel, roles, number, counts }]
  var JOINED = 0.25;
  var ROLE_ORDER = ['drums', 'bass', 'chords', 'lead'];
  function partList(song) {
    var channels = 0;
    song.patterns.forEach(function (p) { channels = Math.max(channels, core.songChips.cellAddresses(p).length); });
    var out = [];
    for (var ch = 0; ch < channels; ch++) {
      var counts = { drums: 0, bass: 0, chords: 0, lead: 0 };
      var total = 0;
      song.patterns.forEach(function (p) {
        if (!cellsOf(p, ch)) return;
        channelNotes(song, p, ch).forEach(function (n) { counts[roleOf(song, n)] += 1; total += 1; });
      });
      if (!total) continue;
      var ranked = ROLE_ORDER.slice().sort(function (a, b) { return counts[b] - counts[a] || ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b); });
      var roles = [ranked[0]];
      if (counts[ranked[1]] >= JOINED * total) roles.push(ranked[1]);
      out.push({ key: keyOf(ch), channel: ch, roles: roles, number: null, counts: counts });
    }
    var named = {};
    out.forEach(function (p) { var k = p.roles.join('+'); named[k] = (named[k] || 0) + 1; });
    var seen = {};
    out.forEach(function (p) {
      var k = p.roles.join('+');
      if (named[k] > 1) { seen[k] = (seen[k] || 0) + 1; p.number = seen[k]; }
    });
    return out;
  }

  // The parts with no note starting on `row` of the block, but `except`:
  // where a second note can go (section 4.4, D0k's ruling: every free part).
  function freeAt(song, patternIndex, row, except) {
    var pattern = song.patterns[patternIndex];
    return partList(song).filter(function (p) {
      if (p.key === except) return false;
      var c = (cellsOf(pattern, p.channel) || [])[row];
      return !isNote(c);
    }).map(function (p) { return p.key; });
  }

  // ---- writing a block back

  // Writes Simple's parts back into the block's cells. `parts` is notesOf's
  // answer, changed: a note may be moved (row, note), made longer or
  // shorter, deleted or added (a new note has no `from`). Every other cell
  // stays as it was, and every note that was there keeps the sound it
  // played with. A note never runs past the next note on its channel.
  // -> { ok: true } or { ok: false, why: 'taken', row, key, free } when two
  // notes of a part would start on one step (nothing is changed then).
  function apply(song, patternIndex, parts) {
    var pattern = song.patterns[patternIndex];
    var keys = Object.keys(parts).filter(isChannelPart);
    for (var i = 0; i < keys.length; i++) {
      var taken = clash(parts[keys[i]]);
      if (taken !== null) return { ok: false, why: 'taken', row: taken, key: keys[i], free: freeAt(song, patternIndex, taken, keys[i]) };
    }
    keys.forEach(function (key) {
      var ch = channelOf(key);
      var next = writeChannel(song, pattern, ch, parts[key]);
      if (next) setCells(pattern, ch, next);
    });
    return { ok: true };
  }

  function clash(list) {
    var at = {};
    for (var i = 0; i < list.length; i++) {
      var r = list[i].row;
      if (at[r]) return r;
      at[r] = true;
    }
    return null;
  }

  // A note end's fields (FMT-036): the end and a release's own fade.
  var END_FIELDS = ['note', 'release', 'releaseFrames'];
  // A cell without the fields named; 'effects' takes off every effect but a
  // tempo change. An empty cell is null.
  function strip(cell, fields) {
    if (!cell) return null;
    var out = {};
    Object.keys(cell).forEach(function (k) { if (k !== 'effects' && fields.indexOf(k) === -1) out[k] = cell[k]; });
    if (cell.effects) {
      var left = fields.indexOf('effects') !== -1 ? cell.effects.filter(function (e) { return e.type === 'speed'; }) : cell.effects;
      if (left.length) out.effects = left;
    }
    return Object.keys(out).length ? out : null;
  }
  // The part of a cell that is the note's own: its note fields and effects
  // other than a tempo change.
  function ownOf(cell) {
    var out = {};
    NOTE_FIELDS.forEach(function (k) { if (cell[k] !== undefined) out[k] = copyOf(cell[k]); });
    var fx = (cell.effects || []).filter(function (e) { return e.type !== 'speed'; });
    if (fx.length) out.effects = copyOf(fx);
    return out;
  }
  function merge(cell, own) {
    var out = cell ? copyOf(cell) : {};
    Object.keys(own).forEach(function (k) {
      if (k === 'effects') out.effects = own.effects.concat((out.effects || []).filter(function (e) { return e.type === 'speed'; }));
      else out[k] = own[k];
    });
    return out;
  }
  var same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

  // The channel's cells with the notes as `wanted`, or null when nothing changes.
  function writeChannel(song, pattern, ch, wanted) {
    var old = channelNotes(song, pattern, ch);
    var cells = cellsOf(pattern, ch).slice();
    var rows = pattern.rows;
    var byFrom = {};
    old.forEach(function (n) { byFrom[n.row] = n; });
    var list = wanted.map(function (n) { return n; }).sort(function (a, b) { return a.row - b.row; });
    var kept = {};
    list.forEach(function (n) { if (n.from !== undefined && byFrom[n.from]) kept[n.from] = n; });
    var unchanged = old.every(function (o) {
      var n = kept[o.row];
      return n && n.row === o.row && n.note === o.note && n.length === o.length;
    }) && list.length === old.length;
    if (unchanged) return null;

    // 1. Take every moved or deleted note out of its cell, keeping its own part.
    var owns = {};
    old.forEach(function (o) {
      var n = kept[o.row];
      if (n && n.row === o.row) return;
      owns[o.row] = ownOf(cells[o.row]);
      cells[o.row] = strip(cells[o.row], NOTE_FIELDS.concat(['effects']));
    });
    // 2. Put each note on its row: a kept note's own part, or a new note.
    list.forEach(function (n) {
      var orig = n.from !== undefined ? byFrom[n.from] : null;
      var cell = cells[n.row];
      if (orig && orig.row === n.row) {
        if (cell.note !== n.note) { cell = copyOf(cell); cell.note = n.note; }
      } else if (orig) {
        var own = owns[orig.row];
        own.note = n.note;
        cell = merge(cell, own);
      } else if (n.own) {
        // A copy of a note (the Pro roll's paste and duplicate): its cell's own part comes along.
        cell = merge(cell, Object.assign(copyOf(n.own), { note: n.note }));
      } else {
        cell = merge(cell, { note: n.note });
        if (n.sample !== undefined && n.pick) core.setCellInstrument(song, cell, n.sample);
        if (n.ornament !== undefined && n.pick) cell.ornament = n.ornament;
      }
      cells[n.row] = cell;
    });
    // 3. Note offs: one where a note ends before the next note and the
    // block's end, none inside a note.
    var spans = [];
    list.forEach(function (n, i) {
      var limit = i + 1 < list.length ? list[i + 1].row : rows;
      var end = Math.min(n.row + Math.max(1, n.length), limit);
      spans.push([n.row, end]);
    });
    for (var r = 0; r < rows; r++) {
      var c = cells[r];
      if (!c || !core.isNoteEnd(c.note)) continue;
      var inside = spans.some(function (s) { return r > s[0] && r < s[1]; });
      if (inside) cells[r] = strip(c, END_FIELDS);
    }
    spans.forEach(function (s, i) {
      var nextStart = i + 1 < list.length ? list[i + 1].row : rows;
      if (s[1] < nextStart && s[1] < rows) {
        var c = cells[s[1]];
        if (!c || c.note === undefined) cells[s[1]] = merge(c, { note: 'off' });
      }
    });
    // 4. Every note that was there plays with the sound it had.
    var probe = { rows: rows, channels: core.songChips.cellsFrom([]) };
    setCells(probe, ch, cells);
    var now = channelNotes(song, probe, ch);
    now.forEach(function (n) {
      var w = list.filter(function (x) { return x.row === n.row; })[0];
      var orig = w && w.from !== undefined ? byFrom[w.from] : null;
      if (!orig) return;
      CARRIED.forEach(function (k) {
        if (orig[k] !== undefined && !same(orig[k], n[k])) {
          cells[n.row] = copyOf(cells[n.row]);
          cells[n.row][k] = copyOf(orig[k]);
        }
      });
    });
    return cells;
  }

  // ---- effects (section 4.2)

  // A note's effect in plain words, as an id under 'imported.effect.': the
  // first effect on its cell that is not a tempo change, or null.
  var EFFECT_WORD = {
    portamento: 'glides', vibrato: 'wobbles', move: 'wobbles', onOff: 'cuts',
    envelopeSlide: 'buzz', buzzVibrato: 'buzz', buzzMove: 'buzz',
    samplePosition: 'starts', ornamentPosition: 'starts'
  };
  function effectOf(cell) {
    var fx = (cell.effects || []).filter(function (e) { return e.type !== 'speed'; })[0];
    if (!fx) return null;
    // A slide adds to the tone's period: a longer period is a lower note.
    if (fx.type === 'slide') return fx.step > 0 ? 'slides-down' : 'slides-up';
    return EFFECT_WORD[fx.type] || 'starts';
  }
  // Takes the effect off the note `index` of part `key` (its tempo change stays).
  function takeOffEffect(song, patternIndex, key, index) {
    var pattern = song.patterns[patternIndex];
    var n = channelNotes(song, pattern, channelOf(key))[index];
    if (!n) return false;
    var list = cellsOf(pattern, channelOf(key));
    var cell = list[n.row];
    var fx = (cell.effects || []).filter(function (e) { return e.type === 'speed'; });
    if (fx.length === (cell.effects || []).length) return false;
    var next = copyOf(cell);
    if (fx.length) next.effects = fx; else delete next.effects;
    list[n.row] = next;
    return true;
  }

  // ---- the song's own sounds (section 5.2)

  // One sound for each sample and ornament pair the song plays, under the
  // category the library would give it, numbered within its category in the
  // order first heard, with the part that plays it most.
  // -> [{ sample, ornament, category, drum, number, part, count }]
  function soundsOf(song) {
    var parts = partList(song);
    var found = {};
    var order = [];
    var seen = {};
    song.positions.forEach(function (pi) {
      if (seen[pi]) return;
      seen[pi] = true;
      parts.forEach(function (p) {
        channelNotes(song, song.patterns[pi], p.channel).forEach(function (n) {
          var k = (n.sample || 0) + '/' + (n.ornament || 0);
          var f = found[k];
          if (!f) {
            f = found[k] = { sample: n.sample || 0, ornament: n.ornament || 0, drum: n.drum, by: {}, roles: {} };
            order.push(k);
          }
          f.by[p.key] = (f.by[p.key] || 0) + 1;
          var role = roleOf(song, n);
          f.roles[role] = (f.roles[role] || 0) + 1;
        });
      });
    });
    var numbers = {};
    return order.map(function (k) {
      var f = found[k];
      var category = Object.keys(f.roles).sort(function (a, b) { return f.roles[b] - f.roles[a] || ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b); })[0];
      var part = Object.keys(f.by).sort(function (a, b) { return f.by[b] - f.by[a]; })[0];
      var count = Object.keys(f.by).reduce(function (s, x) { return s + f.by[x]; }, 0);
      // Drums are numbered by their drum ("Kick 2"), the rest by category ("Lead 1").
      var kind = category === 'drums' && f.drum ? f.drum : category;
      numbers[kind] = (numbers[kind] || 0) + 1;
      return { sample: f.sample, ornament: f.ornament, category: category, drum: category === 'drums' ? f.drum : null, number: numbers[kind], part: part, count: count };
    });
  }

  // ---- one column of a block (the Pro roll's notes over cells, interaction.md 1.2 and 1.3)

  // column: a channel's number, 'virtual' (core/virtual.js), or a column of
  // a channel { channel, column } (column 0 its line, 1 to 4 its spare
  // columns, core/columns.js: an over note's, FMT-037).
  var isSpare = function (column) { return !!column && typeof column === 'object' && column.column > 0; };
  function columnList(pattern, column) {
    if (column === 'virtual') return core.songChips.cellsAt(pattern, core.songChips.VIRTUAL);
    if (column && typeof column === 'object') return column.column > 0 ? core.columnList(pattern, column.channel, column.column) : cellsOf(pattern, column.channel);
    return cellsOf(pattern, column);
  }
  // The column's notes, as channelNotes's, each with `own`: what its cell is
  // made with (its note fields, the sound, ornament, volume and buzz the
  // channel was playing, its effects but a tempo change), so a copy of it
  // plays the same.
  function columnNotes(song, pattern, column) {
    var list = columnList(pattern, column);
    if (!list) return [];
    var probe = { rows: pattern.rows, channels: core.songChips.cellsFrom([list]) };
    return channelNotes(song, probe, 0).map(function (n) {
      var own = ownOf(list[n.row]);
      CARRIED.forEach(function (k) { if (own[k] === undefined && n[k] !== undefined) own[k] = copyOf(n[k]); });
      n.own = own;
      return n;
    });
  }
  // Writes the column's notes as `wanted` (columnNotes's answer, changed, as
  // apply's parts; a note with `own` and no `from` is a copy). -> false, and
  // nothing changed, when two notes would start on one row of the column.
  function writeColumn(song, pattern, column, wanted) {
    if (clash(wanted) !== null) return false;
    var list = columnList(pattern, column);
    if (!list) {
      if ((column !== 'virtual' && !isSpare(column)) || !wanted.length) return !wanted.length;
      list = [];
      for (var r = 0; r < pattern.rows; r++) list.push(null);
    }
    var next = writeChannel(song, { rows: pattern.rows, channels: core.songChips.cellsFrom([list]) }, 0, wanted);
    if (next) {
      // An off after silence stops nothing: taken away. On a channel an off before the block's
      // first note stays (it may stop a note held from the block before); the virtual channel's
      // notes end with their block, so there it goes too.
      var sounding = column === 'virtual' ? false : null;
      for (var i = 0; i < next.length; i++) {
        var c = next[i];
        if (!c || c.note === undefined) continue;
        if (core.isNoteEnd(c.note)) {
          if (sounding === false) next[i] = strip(c, END_FIELDS);
          sounding = false;
        } else sounding = true;
      }
      if (column === 'virtual') core.songChips.setCellsAt(pattern, core.songChips.VIRTUAL, next);
      else if (isSpare(column)) { core.ensureColumnList(song, pattern, column.channel, column.column); pattern.extra[core.songChips.addressOf(column.channel)][column.column - 1] = next; }
      else setCells(pattern, typeof column === 'object' ? column.channel : column, next);
    }
    if (column === 'virtual' && core.tidyVirtual) core.tidyVirtual(pattern);
    return true;
  }

  core.channelParts = Object.freeze({
    columnNotes: columnNotes, writeColumn: writeColumn,
    isCellSong: isCellSong, isChannelPart: isChannelPart, channelOf: channelOf, keyOf: keyOf,
    partList: partList, notesOf: notesOf, freeAt: freeAt, apply: apply,
    takeOffEffect: takeOffEffect, soundsOf: soundsOf, drumOf: drumOf
  });
})();
