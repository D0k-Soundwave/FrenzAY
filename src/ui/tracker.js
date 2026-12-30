// SPDX-License-Identifier: GPL-3.0-or-later
// The pattern grid on screen (EDT-002): rows down, one column per channel,
// each cell a note, an instrument, an envelope shape, an ornament, a volume
// and an effect, and to the left of channel A the three columns that belong
// to the whole row: the envelope period, the noise and the event marker
// (docs/design/pro-grid.md, game-extras.md section 3). It draws what
// tracker-model.js says and sends
// every change through the store.
//
// For screen readers it is a grid: rows, row headers, column headers and
// cells, with the cursor's cell as the active one.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // Both are made at start-up (tracker-basics.js): the mixer and the
  // inspector use them before Pro's grid is loaded.
  var PART_OF_CHANNEL = ui.PART_OF_CHANNEL;
  var channelLetter = ui.channelLetter;

  // The grid works on the pattern with each channel's extra columns beside
  // it (EDT-022, core.gridView): a grid channel number is a place in
  // core.gridColumns. Changes are made on the view and put back.
  // The virtual channel (UIX-025, core/virtual.js) is a column of the grid
  // in the Classic layout, and in any layout once the song has notes on it.
  var virtualOn = false;
  // A contextmenu event a finger's long press sent (Chrome: pointerType; Firefox: mozInputSource 5).
  function byTouch(e) {
    if (e.pointerType) return e.pointerType !== 'mouse';
    if (e.mozInputSource === 5) return true;
    return !!(e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents);
  }

  function showsVirtual(state) {
    return state.proLayout === 'classic' || (!!App.core.hasVirtualNotes && App.core.hasVirtualNotes(state.song));
  }
  // The grid's channels left to right: chip order, or As heard (each
  // channel with its extra columns, by the song's spread); the virtual
  // channel last. A list of grid column numbers.
  function visualOrder(state, columns) {
    var all = columns.map(function (c, i) { return i; });
    if (state.proLayout === 'classic' || state.gridOrder !== 'heard' || !App.core.heardOrder) return all;
    var heard = App.core.heardOrder(state.song);
    var out = [];
    heard.forEach(function (ch) { columns.forEach(function (c, i) { if (!c.virtual && c.channel === ch) out.push(i); }); });
    columns.forEach(function (c, i) { if (out.indexOf(i) === -1) out.push(i); });
    return out;
  }
  // Every edit of the grid keeps a column's first note naming its sound
  // (FMT-033): one the edit left without it is given the instrument it played.
  function inView(song, p, change) {
    return App.core.keepFirstSounds(song, function () {
      var view = App.core.gridView(song, p, { virtual: virtualOn });
      var out = change(view);
      view.commit();
      return out;
    });
  }
  // What an edit of one grid cell changes, for undo: the cell, or with
  // extra columns the pattern (the store names a cell by its chip channel).
  function cellWhat(song, w) { return App.core.hasExtraColumns(song) || virtualOn ? { patterns: [w.pattern] } : w; }
  // The cut cells of a pattern (core.columnCuts plays the whole song),
  // worked out once for each change to the song and kept.
  var cutsKept = { song: null, revision: -1, pattern: -1, cuts: null };
  function gridCuts(store) {
    var song = store.state.song;
    var p = store.patternIndex();
    var rev = store.revision ? store.revision() : -2;
    if (!App.core.hasExtraColumns(song)) return {};
    if (cutsKept.song !== song || cutsKept.revision !== rev || cutsKept.pattern !== p || rev === -2) {
      cutsKept = { song: song, revision: rev, pattern: p, cuts: App.core.columnCuts(song, p) };
    }
    return cutsKept.cuts;
  }
  function gridPattern(store) {
    virtualOn = store.state.view === 'pro' && showsVirtual(store.state);
    return App.core.gridView(store.state.song, store.patternIndex(), { virtual: virtualOn });
  }
  // The room of the pattern on screen (core.virtualRoom plays the whole
  // song): which channel sounds on each row, where the virtual channel is
  // open and where each of its notes lands. Worked out again on every
  // change to the song (UIX-024) and kept until the next. While a song-wide
  // edit is still being written in slices (store.pending) the song is part
  // old, part new, so the room of the pattern on screen is kept as it was
  // and worked out once when the edit is written whole (the store's
  // 'settled'; one-format.md 5.4).
  var roomKept = { song: null, revision: -1, pattern: -1, room: null };
  function roomHeld(store) {
    var song = store.state.song;
    return !!(store.pending && store.pending()) && roomKept.song === song && roomKept.pattern === store.patternIndex() && roomKept.revision !== -2;
  }
  function roomStale(store) {
    return !!App.core.virtualRoom && roomKept.revision !== (store.revision ? store.revision() : -2);
  }
  function gridRoom(store) {
    var song = store.state.song;
    var p = store.patternIndex();
    var rev = store.revision ? store.revision() : -2;
    if (!App.core.virtualRoom) return null;
    if (roomHeld(store)) return roomKept.room;
    if (roomKept.song !== song || roomKept.revision !== rev || roomKept.pattern !== p || rev === -2) {
      var room;
      try { room = App.core.virtualRoom(song, p); } catch { room = null; }
      roomKept = { song: song, revision: rev, pattern: p, room: room };
    }
    return roomKept.room;
  }
  // Why row r of the virtual channel stands as it does (its hover help and
  // the room message), from the room of the pattern on screen.
  function virtualWhyOf(song, room, r) {
    var row = room.rows[r];
    var names = function (list) { return list.map(function (c) { return channelLetter(song, c); }).join(', '); };
    var sounding = [];
    row.sounding.forEach(function (on, c) { if (on) sounding.push(c); });
    var vars = { row: ui.tracker.hex(r, 2), free: names(row.free), sounding: names(sounding), ch: row.lands !== null && row.lands !== undefined ? channelLetter(song, row.lands) : '' };
    if (row.note && row.lands !== null) return ui.t(sounding.length ? 'grid.virtual.why.lands' : 'grid.virtual.why.lands-free', vars);
    if (row.note) return ui.t('grid.virtual.why.blocked-note', vars);
    return ui.t(row.open ? 'grid.virtual.why.open' : 'grid.virtual.why.blocked', vars);
  }
  // The one room check before a note is written on the grid (UIX-023): a
  // place on the virtual channel with no room takes no note. Gives the room
  // message for grid column c at row r, or null where the note may go. The
  // tracker's Write and Pro's recording both ask it.
  function virtualRefusal(store, c, r) {
    var place = gridPattern(store).columns;
    place = place && place[c];
    if (!place || !place.virtual) return null;
    var room = gridRoom(store);
    return room && room.rows[r] && !room.rows[r].open ? virtualWhyOf(store.state.song, room, r) : null;
  }
  // The name of grid column c: A, A2, B ...
  function gridName(song, c) {
    var col = App.core.gridColumns(song)[c];
    if (!col && c >= App.core.gridColumns(song).length) return ui.t('grid.virtual.letter');
    if (!col) return channelLetter(song, c);
    return col.column ? channelLetter(song, col.channel) + (col.column + 1) : channelLetter(song, col.channel);
  }
  // The chip channel grid column c plays on.
  // The colour of a column's sounds: the channel's own for column 0; an
  // extra column takes the colour the same channel has on the next chips,
  // so a cut is drawn in a colour of its own.
  function columnColour(channel, column) { return (channel + 3 * column) % 9; }
  // The virtual channel's notes are heard on channel A when tried alone.
  function realChannel(song, c) { var col = App.core.gridColumns(song)[c]; return col ? col.channel : 0; }
  // A note typed with the typed-note switch on Play over (FMT-037; the app
  // setting typedNote): typed on a channel's line, it goes into the lowest-
  // numbered spare column free on its row (core.overNotes.typedColumn, a
  // column added where none is free and fewer than four exist), naming the
  // sound the line has in force there when it names none; one undo step.
  // Typed in a spare column, or the virtual channel, it goes where it is
  // typed, as always. where: { pattern, channel (a grid column), row }.
  // -> null where the switch does not take it (the caller writes it as
  // always), else { ok: true, column: the grid column written } or
  // { ok: false, status } (refused: nothing changed).
  function typeOver(store, where, patch, label) {
    var song = store.state.song;
    var col = App.core.gridColumns(song)[where.channel];
    if (store.state.typedNote !== 'over' || typeof patch.note !== 'number' || !col || col.column !== 0) return null;
    var out = null;
    var model = ui.tracker;
    store.edit(function (s) {
      var to = App.core.overNotes.typedColumn(s, where.pattern, col.channel, where.row, 'over');
      if (!to.ok) { out = { ok: false, status: to.status }; return false; }
      var own = Object.assign({}, patch);
      if (own.sample === undefined && own.sound === undefined) {
        var carried = App.core.overNotes.carried(s, where.pattern, col.channel, where.row);
        if (carried.sample !== undefined) own.sample = carried.sample;
      }
      var gi = App.core.gridIndexOf(s, col.channel, to.column);
      out = { ok: true, column: gi };
      return inView(s, where.pattern, function (v) { return model.editCell(v, gi, where.row, own, s); });
    }, null, label);
    return out;
  }

  // Moves notes higher or lower (EDT-009): the chosen block if rows are
  // chosen, otherwise the note under the cursor. by: steps, above zero for
  // higher; unit: 'note' or 'octave'. One undo step. Notes that would leave
  // the range stay where they are and the status bar says how many.
  // Returns what App.core.transpose returns, or null with edit mode off.
  function transposeChosen(store, by, unit) {
    var state = store.state;
    if (!state.editMode) return null;
    var p = store.patternIndex();
    var a = state.anchor || { row: state.row, channel: state.channel };
    var where = { pattern: p, channels: [a.channel, state.channel], rows: [a.row, state.row] };
    var what = state.anchor ? { patterns: [p] } : cellWhat(state.song, { pattern: p, channel: state.channel, row: state.row });
    var result = null;
    var hex = ui.tracker.hex;
    var r0 = Math.min(a.row, state.row), r1 = Math.max(a.row, state.row);
    var label = state.anchor && r0 !== r1 ? { id: 'history.step.move-notes', vars: { from: hex(r0, 2), to: hex(r1, 2) } }
      : { id: 'history.step.move-note', vars: { row: hex(r0, 2) } };
    store.edit(function (song) {
      if (!App.core.hasExtraColumns(song)) { result = App.core.transpose(song, where, { by: by, unit: unit }); return result.moved > 0; }
      // with extra columns the grid's channels are the view's
      return inView(song, p, function (view) {
        var one = {};
        Object.keys(song).forEach(function (k) { one[k] = song[k]; });
        one.patterns = song.patterns.slice();
        one.patterns[p] = view;
        result = App.core.transpose(one, where, { by: by, unit: unit });
        return result.moved > 0;
      });
    }, what, label);
    var out = result.outOfRange.length;
    store.set({ notice: out === 0 ? '' : ui.t(out === 1 ? 'transpose.report.one' : 'edit.transpose.report', { n: out }) });
    return result;
  }

  // ---- Fade in, Fade out and Swap channels (EDT-023)

  // Fade in or out over the chosen rows, or over the cell under the cursor
  // when none are chosen: the volumes step over them, as one undo step.
  // Returns how many cells changed, or null with edit mode off.
  // anywhere: Simple view, where the notes are written with no edit mode and the same rows are chosen.
  function fadeChosen(store, direction, anywhere) {
    var state = store.state;
    if (!state.editMode && !anywhere) return null;
    var corners = chosenCorners(state);
    var p = store.patternIndex();
    var r0 = Math.min(corners[0].row, corners[1].row), r1 = Math.max(corners[0].row, corners[1].row);
    var n = 0;
    store.edit(function (song) {
      n = inView(song, p, function (v) { return ui.tracker.fadeBlock(v, corners[0], corners[1], direction); });
      return n > 0;
    }, { patterns: [p] }, { id: 'history.step.fade-' + direction, vars: { from: ui.tracker.hex(r0, 2), to: ui.tracker.hex(r1, 2) } });
    return n;
  }

  // The cursor's channel swapped with its neighbour, side -1 for the left
  // and 1 for the right, for the whole pattern, as one undo step; the
  // cursor goes with its channel.
  function swapChosen(store, side, anywhere) {
    var state = store.state;
    if (!state.editMode && !anywhere) return false;
    var p = store.patternIndex();
    var a = state.channel, b = a + side;
    // No channel left of the first: nothing to swap, and no name to ask for.
    if (a < 0 || b < 0) return false;
    var did = false;
    store.edit(function (song) { did = inView(song, p, function (v) { return ui.tracker.swapChannels(v, a, b); }); return did; }, { patterns: [p] },
      { id: 'history.step.swap-channels', vars: { a: gridName(state.song, a), b: gridName(state.song, b) } });
    if (did) store.set({ channel: b, anchor: null });
    return did;
  }

  // A row added or taken out in the cursor's channel (Insert, Backspace), by = 1 or -1, as one undo step.
  function shiftRow(store, by, anywhere) {
    var state = store.state;
    if (!state.editMode && !anywhere) return;
    var p = store.patternIndex(), at = state.row, one = [state.channel];
    store.edit(function (song) { return inView(song, p, function (v) { return by > 0 ? ui.tracker.insertRow(v, one, at) : ui.tracker.deleteRow(v, one, at); }); }, { patterns: [p] });
  }

  // The chosen cells filled evenly between the first and last (Ctrl+I); the volume or the effect column.
  function interpolateChosen(store, anywhere) {
    var state = store.state;
    if ((!state.editMode && !anywhere) || !state.anchor) return;
    var span = chosenCorners(state), which = state.field === 'effect' ? 'effect' : 'volume';
    var p = store.patternIndex();
    store.edit(function (song) { return inView(song, p, function (v) { return ui.tracker.interpolateBlock(v, span[0], span[1], which, ui.interact.interpolate) > 0; }); }, { patterns: [p] });
  }

  // ---- copy, cut and paste for the chosen rows (EDT-002)

  // The two corners of what is chosen: the block, or the cursor's own cell.
  function chosenCorners(state) {
    var cursor = { row: state.row, channel: state.channel };
    return [state.anchor || cursor, cursor];
  }

  // A copy of the chosen block, or of the cell under the cursor when no
  // rows are chosen. Changes nothing, so it works with edit mode off.
  function copyChosen(store) {
    var corners = chosenCorners(store.state);
    return ui.tracker.copyBlock(gridPattern(store), corners[0], corners[1], store.state.song);
  }

  // Copies the chosen block and empties it, as one undo step. Returns the
  // block, or null with edit mode off.
  function cutChosen(store) {
    var state = store.state;
    if (!state.editMode) return null;
    var corners = chosenCorners(state);
    var block = ui.tracker.copyBlock(gridPattern(store), corners[0], corners[1], state.song);
    var p = store.patternIndex();
    // A cut that takes an event marker changes the pattern, not one cell.
    var what = state.anchor || block.events ? { patterns: [p] } : cellWhat(state.song, { pattern: p, channel: state.channel, row: state.row });
    store.edit(function (song) { return inView(song, p, function (v) { return ui.tracker.clearBlock(v, corners[0], corners[1]) > 0; }); }, what);
    return block;
  }

  // What the status bar says after a paste: nothing when all of it went in
  // as copied; otherwise one sentence, the most important that applies,
  // followed by the number of others. They are gathered below in the
  // design's order of importance (help text Q.7).
  function pasteNotice(result, block, view, carried) {
    var said = [];
    function say(key, values) { said.push(ui.t(key, values, view)); }
    if (result.rowsLeftOut) say('paste.cut-short', { n: block.rows - result.rowsLeftOut, m: block.rows });
    if (result.channelsLeftOut) {
      say('paste.cut-short.channels', { n: block.channels.length - result.channelsLeftOut, m: block.channels.length });
    }
    if (result.noInstrument === 1) say('paste.no-instrument.one');
    else if (result.noInstrument) say('paste.no-instrument', { n: result.noInstrument });
    if (result.noOrnament === 1) say('paste.no-ornament.one');
    else if (result.noOrnament) say('paste.no-ornament', { n: result.noOrnament });
    if (carried && carried.left) say('paste.sounds-left', { n: carried.left });
    if (carried && carried.retuned) say('paste.retuned');
    if (said.length < 2) return said[0] || '';
    return ui.t('paste.more', { sentence: said[0], k: said.length - 1 }, view);
  }

  // Writes a block as one undo step. With no rows chosen its top left
  // corner goes at the cursor. With rows chosen it goes at the top row of
  // the chosen block, in the block's first channel, whichever corner of
  // the block the cursor is on. The status bar says when some of it did
  // not fit or had to be left out. Returns what the model's pasteBlock
  // returns, or null if there is nothing to paste or edit mode is off.
  // options: { merge: true } for paste and merge, where an empty copied
  // cell leaves the cell it lands on alone.
  function pasteAtCursor(store, block, options) {
    var state = store.state;
    if (!block || !state.editMode) return null;
    var p = store.patternIndex();
    var corners = chosenCorners(state);
    var at = {
      row: Math.min(corners[0].row, corners[1].row),
      channel: Math.min(corners[0].channel, corners[1].channel)
    };
    // A block from another project brings its sounds, and is retuned when it was written for another chip
    // clock (EDT-026, 'Between projects'); the retune loads on first use.
    var from = options && options.from;
    var foreign = !!(from && from.origin && (from.token === undefined || !store.projectToken || from.token !== store.projectToken()));
    if (foreign && from.origin.clock !== state.song.target.clock && !(App.conversion && App.conversion.switchChip) && App.load) {
      App.load('conversion').then(function () { pasteAtCursor(store, block, options); }, function () { pasteAtCursor(store, block, { merge: options.merge }); });
      return null;
    }
    var result = null, carried = null;
    store.edit(function (song) {
      var use = block;
      if (block.hits) {
        var kit;
        try { kit = App.core.kitOf(song); } catch { kit = null; }
        if (kit) {
          var made = ui.tracker.hitsBlock(song, block.hits, kit);
          use = made.block;
          carried = { added: made.added, left: 0, retuned: false };
        }
      } else if (foreign) {
        // Tried on a copy first: sounds from another file that the song model would refuse are left behind.
        var trial = JSON.parse(JSON.stringify(song));
        ui.tracker.carryBlock(trial, block, from.origin);
        if (App.core.validateSong(trial).ok) { carried = ui.tracker.carryBlock(song, block, from.origin); use = carried.block; }
      }
      result = inView(song, p, function (v) { return ui.tracker.pasteBlock(v, use, at, { samples: song.samples.length, ornaments: song.ornaments.length, song: song }, !!(options && options.merge)); });
      return result.changed || !!(carried && carried.added);
    // Sounds added to the song change more than the pattern: the step then holds the whole song.
    }, foreign || block.hits ? undefined : { patterns: [p] });
    store.set({ notice: pasteNotice(result, block, state.view, carried) });
    return result;
  }

  // Returns the grid's element. It keeps itself up to date from the store.
  // hooks: { onNote(cell, channel, place), onPlayPattern(), onStop() }: the sound
  // of a note just typed, Enter to play the pattern from the cursor, and
  // the key that stops it. Any may be left out.
  function createTracker(doc, store, hooks) {
    var hook = hooks || {};
    var h = ui.h, t = ui.t, model = ui.tracker;
    var grid = h(doc, 'div', { class: 'tracker', role: 'grid', tabindex: '0', 'data-help': 'tracker.pattern' });
    var rows = [];        // rows[r] = { el, wide: { period, noise, event }, cells: [{ el, fields: { note, ... } }] }
    var cursorCell = null;
    var cursorField = null;
    var chosen = [];      // the cells drawn as the chosen block
    var playingRow = null;
    // A hand scroll while the song plays pauses Follow (UIX-015).
    ui.onHandScroll(grid, function () { ui.pauseFollow(store); });
    // Where the next key goes in the effect part: 0 the number, 1 x, 2 y,
    // 3 z (pro-grid.md 2). Back to the number whenever the cursor moves.
    var effectPlace = 0;

    function cellId(row, channel) { return 'cell-' + row + '-' + channel; }

    // A block of parts (every-view.md 2.3): the grid's main channels draw the cells the block would hold
    // if it were written as a tracker song of what is heard (core.partCells.drawn); worked out again with
    // every drawing, never stored.
    var drawnView = null;
    function drawnFor(song, pi) {
      var P = App.core.partCells;
      drawnView = P && P.drawn && App.core.blockKind(song, pi) === 'parts' ? P.drawn(song, pi) : null;
      return drawnView;
    }
    function drawnCell(place, r) {
      if (!drawnView || !place || place.virtual || place.column) return undefined;
      var col = drawnView.channels[place.channel];
      return col ? col[r] || null : undefined;
    }
    function drumShort(drum) { return drum ? t('every-view.drum-short.' + drum) : ''; }
    // The inspector's list of what starts on a drawn cell, in the cell's hover.
    function drawnHover(d) {
      var one = function (x) {
        var what = x.role === 'drum' ? drumShort(x.drum) : (typeof x.note === 'number' ? model.noteName(x.note) : '');
        return t('every-view.cell.' + x.role, { part: x.part ? t('every-view.part.' + x.part) : '', note: what, frames: x.frames || 0 });
      };
      var list = [one(d)].concat((d.also || []).map(one));
      return list.length > 1 ? t('every-view.cell.then', { first: list[0], then: list.slice(1).join(t('every-view.cell.and')) }) : list[0];
    }
    // The ornament column keeps one width down the grid: two characters in a song holding
    // ornaments past F (FMT-039), an empty place and a chord's mark included.
    function ornamentWidth(parts) {
      var places = model.ornamentPlaces(store.state.song);
      parts.fields.ornament.style.minWidth = places > 1 ? ui.tracker.width(places) + 'ch' : '';
    }
    function fillCell(parts, cell, d) {
      if (d !== undefined) { fillDrawn(parts, d); return; }
      if (parts.el.classList.contains('drawn')) {
        parts.el.classList.remove('drawn');
        parts.el.removeAttribute('data-role');
        parts.el.removeAttribute('data-part');
        ui.setTip(parts.el, null);
        parts.fields.note.removeAttribute('data-mark');
      }
      var text = model.cellText(cell, store.state.song);
      model.FIELDS.forEach(function (field) {
        var span = parts.fields[field];
        span.textContent = text[field] || model.EMPTY[field];
        span.classList.toggle('empty', !text[field]);
      });
      ornamentWidth(parts);
      // A cell on an instrument of the palette shows its number in the sound's colour, with a dot (SND-034).
      var cellInst = cell ? App.core.cellInstrument(store.state.song, cell) : undefined;
      var own = typeof cellInst === 'number' ? ui.proPalette && ui.proPalette.entryFor(store.state.song, cellInst) : null;
      parts.fields.instrument.classList.toggle('cell-own-sound', !!own);
      if (own) parts.fields.instrument.style.setProperty('--sound', ui.soundPalette.colourOf(own)); else parts.fields.instrument.style.setProperty('--sound', '');
      // Effects 7, 8, C and D are shown in the move colour (sound-lanes.md 8.7).
      parts.fields.effect.classList.toggle('move', !!cell && Array.isArray(cell.effects) && cell.effects.some(function (e) { return !!e && App.core.MOVE_EFFECTS[e.type] !== undefined; }));
    }

    // A drawn cell of a block of parts: read from the heard notes; the stored main-channel cells such a
    // block never plays are not drawn (every-view.md 4.9).
    function fillDrawn(parts, d) {
      var text = model.drawnText(d, d ? drumShort(d.drum) : '', store.state.song);
      model.FIELDS.forEach(function (field) {
        var span = parts.fields[field];
        span.textContent = text[field] || model.EMPTY[field];
        span.classList.toggle('empty', !text[field]);
      });
      ornamentWidth(parts);
      parts.fields.instrument.classList.remove('cell-own-sound');
      parts.fields.instrument.style.setProperty('--sound', '');
      parts.fields.effect.classList.toggle('move', !!d && (d.effects || []).some(function (e) { return !!e && App.core.MOVE_EFFECTS[e.type] !== undefined; }));
      parts.el.classList.add('drawn');
      if (d) {
        parts.el.setAttribute('data-role', d.role);
        if (d.part) parts.el.setAttribute('data-part', d.part); else parts.el.removeAttribute('data-part');
        ui.setTip(parts.el, drawnHover(d));
      } else {
        parts.el.removeAttribute('data-role');
        parts.el.removeAttribute('data-part');
        ui.setTip(parts.el, null);
      }
      if (d && d.role === 'rest') parts.fields.note.setAttribute('data-mark', '~'); else parts.fields.note.removeAttribute('data-mark');
    }

    // The row's own columns: the envelope period, the noise and the event
    // marker.
    function fillWide(wide, pattern, r) {
      var text = model.rowText(pattern, r, { song: store.state.song, mode: store.state.envPeriod });
      // A block of parts: the base noise of a note starting on the row (2.3), the main channels' stored
      // cells being unheard there.
      if (drawnView) {
        var nz = drawnView.noise[r];
        text.noise = nz === null || nz === undefined ? '' : model.hex(nz, 2);
      }
      model.WIDE.forEach(function (name) {
        wide[name].textContent = text[name] || model.EMPTY[name];
        wide[name].classList.toggle('empty', !text[name]);
      });
      // The period as a note says how far the buzz is from it, on hover; a
      // following period carries the mark (key =).
      wide.period.classList.toggle('follows', !!text.follow);
      var tip = text.cents !== '' ? t('grid.env-note', { cents: text.cents }) : '';
      if (text.follow) tip = (tip ? tip + ' ' : '') + t('grid.follow');
      ui.setTip(wide.period, tip || null);
    }

    function head(song, pattern) {
      var cells = [
        h(doc, 'div', { class: 'tracker-corner', role: 'columnheader' }),
        h(doc, 'div', { class: 'tracker-wide-head', role: 'columnheader', 'aria-label': t('tracker.head.row-wide') }, [
          h(doc, 'span', { class: 'w w-period', 'data-help': 'tracker.row.env-period', title: t('tracker.head.env-period.label'), text: t('tracker.head.env-period') }),
          h(doc, 'span', { class: 'w w-noise', 'data-help': 'tracker.row.noise', title: t('tracker.head.noise.label'), text: t('tracker.head.noise') }),
          h(doc, 'span', { class: 'w w-event', 'data-help': 'grid.event', title: t('tracker.head.event.label'), text: t('tracker.head.event') })
        ])
      ];
      var sides = App.core.channelSides ? App.core.channelSides(song) : [];
      var room = gridRoom(store);
      pattern.channels.forEach(function (list, gc) {
        // gc: the grid column; channel: the chip channel it plays on, and
        // column: 0 for the channel's own, 1 to 3 for its extra columns.
        var place = pattern.columns ? pattern.columns[gc] : { channel: gc, column: 0 };
        if (place.virtual) { cells.push(placed(virtualHead(song, pattern, gc, room), gc)); return; }
        var channel = place.channel;
        var letter = channelLetter(song, channel);
        if (place.column) { cells.push(placed(extraHead(song, pattern, gc, place, letter, room), gc)); return; }
        var most = model.mostUsedSample(pattern, gc, song);
        var sample = most === null ? null : App.core.instrumentOf(song, most);
        var sub = sample ? (sample.name || t('unnamed-instrument', { nn: model.hex(model.placeOf(song, most) + 1, 2) })) : '';
        cells.push(placed(ui.setTip(h(doc, 'div', {
          class: 'tracker-ch', role: 'columnheader', 'data-help': 'tracker.channel-head', 'data-channel': gc, 'data-bracket': letter,
          'data-side': sides[channel] || '',
          style: '--part: var(--part-' + PART_OF_CHANNEL[channel % 9] + ')',
          on: {
            contextmenu: function (e) { e.preventDefault(); e.stopPropagation(); openColumnMenu(e.currentTarget, place); },
            // An instrument dragged from the list onto a channel: that channel is chosen
            // and the notes typed there use the instrument.
            dragover: function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'application/x-instrument') !== -1) e.preventDefault(); },
            drop: function (e) {
              var n = e.dataTransfer ? parseInt(e.dataTransfer.getData('application/x-instrument'), 10) : NaN;
              if (isNaN(n) || !App.core.instrumentOf(store.state.song, n)) return;
              e.preventDefault();
              store.set({ channel: gc, instrument: n, notice: t('drop-instrument', { ch: letter, nn: model.hex(model.placeOf(store.state.song, n) + 1, 2) }) });
            },
            // The same, from the instruments list's own drag (frame.js projectList).
            'instrument-drop': function (e) {
              var n = e.detail ? e.detail.sample : NaN;
              if (typeof n !== 'number' || !App.core.instrumentOf(store.state.song, n)) return;
              store.set({ channel: gc, instrument: n, notice: t('drop-instrument', { ch: letter, nn: model.hex(model.placeOf(store.state.song, n) + 1, 2) }) });
            }
          }
        }, [
          h(doc, 'span', { class: 'tracker-ch-name', text: t('tracker.channel', { ch: letter }) }),
          // Where the channel is heard, from the song's spread (UIX-025).
          sides[channel] ? h(doc, 'span', { class: 'tracker-ch-side', text: t('grid.side', { side: t('grid.side.' + sides[channel]) }) }) : null,
          h(doc, 'span', { class: 'tracker-ch-sub', text: sub }),
          // The same mute and solo as the mixer dock's strips (EDT-004).
          h(doc, 'span', { class: 'tracker-ch-buttons' }, [listenButton('mute', channel, letter), listenButton('solo', channel, letter)]),
          roomBar(song, pattern, room, channel, letter)
        ]), sub || null), gc));
      });
      var headRow = h(doc, 'div', { class: 'tracker-head', role: 'row' }, cells);
      // The time column's heading, in the room left of the row numbers (UIX-030).
      headRow.setAttribute('data-time-head', t('timecol.title'));
      longPressMenus(headRow);
      return headRow;
    }

    // ---- extra columns (EDT-022, pro-grid.md section 7, boards desktop-54
    // and tablet-34): the head of an extra column, with its own mute and
    // solo, and the menu of a channel's head (right-click or long-press).
    function columnListening() {
      var c = store.state.partListening && store.state.partListening.columns;
      return { mute: c && c.mute ? c.mute : [], solo: c && c.solo ? c.solo : [] };
    }
    function toggleColumn(kind, key) {
      var pl = store.state.partListening;
      var c = columnListening();
      var list = c[kind].slice();
      var i = list.indexOf(key);
      if (i === -1) list.push(key); else list.splice(i, 1);
      var next = {};
      Object.keys(pl).forEach(function (k) { next[k] = pl[k]; });
      next.columns = kind === 'mute' ? { mute: list, solo: c.solo } : { mute: c.mute, solo: list };
      store.set({ partListening: next });
    }
    var columnButtons = [];
    function columnButton(kind, key, name) {
      var label = t('grid.column.' + kind, { col: name });
      var b = h(doc, 'button', {
        class: 'icon-button sm listen-' + kind, type: 'button', 'data-help': 'grid.column.' + kind,
        'aria-pressed': String(columnListening()[kind].indexOf(key) !== -1), 'aria-label': label, title: label,
        on: { click: function () { toggleColumn(kind, key); } }
      }, [ui.icon(doc, kind, 14)]);
      columnButtons.push({ button: b, kind: kind, key: key });
      return b;
    }
    // The grid column's place left to right (Order, UIX-025): only the
    // order on screen changes, never the song.
    var order = [];
    function placed(el, gc) {
      var at = order.indexOf(gc);
      if (at > 0 || (at === 0 && order.length)) el.style.order = String(at + 1);
      return el;
    }
    // The room bar under a channel's head (pro-grid.md 8.3): one mark a
    // row: free, the channel's own note, an extra column's, or the virtual
    // channel's; the hover says which.
    function roomBar(song, pattern, room, channel, letter) {
      if (!room) return null;
      var bar = h(doc, 'div', { class: 'tracker-room', role: 'img', 'aria-label': t('grid.room.label', { ch: letter }), 'data-channel': channel });
      for (var r = 0; r < pattern.rows; r++) {
        var row = room.rows[r] || { sounding: [], extra: [] };
        var kind = row.sounding[channel] ? (row.extra[channel] ? 'extra' : 'own') : (row.on === channel ? 'virtual' : 'free');
        bar.appendChild(h(doc, 'span', { class: 'room-mark ' + kind, 'data-kind': kind, title: t('grid.room.' + kind, { row: model.hex(r, 2), ch: letter }) }));
      }
      return bar;
    }
    // The virtual channel's head (pro-grid.md 8.4): its name, how many rows
    // are open and blocked, and its room bar.
    function virtualHead(song, pattern, gc, room) {
      var most = model.mostUsedSample(pattern, gc, song);
      var sample = most === null ? null : App.core.instrumentOf(song, most);
      var sub = sample ? (sample.name || t('unnamed-instrument', { nn: model.hex(model.placeOf(song, most) + 1, 2) })) : '';
      var bar = null;
      if (room) {
        bar = h(doc, 'div', { class: 'tracker-room', role: 'img', 'aria-label': t('grid.room.label', { ch: t('grid.virtual.letter') }), 'data-channel': 'virtual' });
        for (var r = 0; r < pattern.rows; r++) {
          var row = room.rows[r];
          var kind = row.note && row.lands !== null ? 'virtual' : (row.open ? 'free' : 'blocked');
          bar.appendChild(h(doc, 'span', { class: 'room-mark ' + kind, 'data-kind': kind, title: virtualWhyOf(song, room, r) }));
        }
      }
      return h(doc, 'div', {
        class: 'tracker-ch tracker-ch-virtual', role: 'columnheader', 'data-help': 'tracker.channel-head.virtual', 'data-channel': gc, 'data-virtual': 'true',
        style: '--part: var(--part-4)'
      }, [
        h(doc, 'span', { class: 'tracker-ch-name', text: t('grid.virtual.name') }),
        h(doc, 'span', { class: 'tracker-ch-sub', text: sub }),
        room ? h(doc, 'span', { class: 'tracker-ch-count', text: t('grid.virtual.count', { open: room.open, blocked: room.blocked }) }) : null,
        // Mute and solo of the virtual channel, as on the boards and the
        // Timeline's D track: what is heard, never the song.
        h(doc, 'span', { class: 'tracker-ch-buttons' }, [virtualButton('mute'), virtualButton('solo')]),
        bar
      ]);
    }
    // Why a virtual place is open or blocked, and where its note lands.
    function extraHead(song, pattern, gc, place, letter, room) {
      var name = letter + (place.column + 1);
      var most = model.mostUsedSample(pattern, gc, song);
      var sample = most === null ? null : App.core.instrumentOf(song, most);
      var sub = sample ? (sample.name || t('unnamed-instrument', { nn: model.hex(model.placeOf(song, most) + 1, 2) })) : '';
      var key = App.core.columnKey(place.channel, place.column);
      return h(doc, 'div', {
        class: 'tracker-ch tracker-ch-extra', role: 'columnheader', 'data-help': 'grid.column.head', 'data-channel': gc, 'data-column': place.column, 'data-bracket': letter,
        style: '--part: var(--part-' + PART_OF_CHANNEL[place.channel % 9] + ')',
        on: { contextmenu: function (e) { e.preventDefault(); e.stopPropagation(); openColumnMenu(e.currentTarget, place); } }
      }, [
        h(doc, 'span', { class: 'tracker-ch-name', text: t('grid.column.header', { col: name }) }),
        h(doc, 'span', { class: 'tracker-ch-sub', text: sub }),
        h(doc, 'span', { class: 'tracker-ch-buttons' }, [columnButton('mute', key, name), columnButton('solo', key, name)]),
        roomBar(song, pattern, room, place.channel, letter)
      ]);
    }
    // A long press on a head opens its menu, as a right-click does (the
    // tablet board): the same time and slop as the cell menu (pro-touch.js).
    function longPressMenus(headRow) {
      var win = doc.defaultView;
      var press = null;
      var end = function () { if (press && press.timer) win.clearTimeout(press.timer); press = null; };
      headRow.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' || e.button > 0) return;
        var el = e.target.closest ? e.target.closest('.tracker-ch') : null;
        if (!el || (e.target.closest && e.target.closest('button'))) return;
        end();
        var mine = { x: e.clientX, y: e.clientY, timer: 0 };
        mine.timer = win.setTimeout(function () {
          mine.timer = 0;
          var gc = Number(el.getAttribute('data-channel'));
          openColumnMenu(el, App.core.gridColumns(store.state.song)[gc], true);
        }, 500);
        press = mine;
      });
      headRow.addEventListener('pointermove', function (e) { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > ui.TOUCH_SLOP) end(); });
      headRow.addEventListener('pointerup', end);
      headRow.addEventListener('pointercancel', end);
    }
    var columnMenu = null;
    function openColumnMenu(anchor, place, touch) {
      if (!ui.popover || !anchor || !place) return;
      if (columnMenu && columnMenu.isOpen()) columnMenu.close(false);
      var song = store.state.song;
      var letter = channelLetter(song, place.channel);
      var name = place.column ? letter + (place.column + 1) : letter;
      var count = App.core.extraCount(song, place.channel);
      var room = App.core.MOST_EXTRA_COLUMNS - count;
      var key = App.core.columnKey(place.channel, place.column);
      columnMenu = ui.popover(anchor, {
        role: 'menu', label: t('grid.column.menu.title', { col: name, ch: letter }), cls: 'menu-list column-menu',
        build: function (close) {
          var item = function (id, vars, act, why, check) {
            var attrs = { class: 'menu-item', type: 'button', role: check === undefined ? 'menuitem' : 'menuitemcheckbox', 'data-help': id };
            if (check !== undefined) attrs['aria-checked'] = String(check);
            if (why) { attrs['aria-disabled'] = 'true'; attrs.title = t(why, { ch: letter }); }
            attrs.on = { click: function () { if (why) { store.set({ notice: t(why, { ch: letter }) }); return; } close(false); act(); } };
            var kids = [h(doc, 'span', { class: 'menu-label', text: t(id, vars) })];
            if (why) kids.push(h(doc, 'span', { class: 'menu-why', text: t(why, { ch: letter }) }));
            return h(doc, 'button', attrs, kids);
          };
          var list = [
            h(doc, 'div', { class: 'menu-title', text: t(touch ? 'grid.column.menu.title.touch' : 'grid.column.menu.title', { col: name, ch: letter }) }),
            item('grid.column.add', { ch: letter }, function () { addColumn(place.channel); }, room > 0 ? null : 'grid.column.add.full'),
            item('grid.column.remove', {}, function () { removeColumn(place); }, place.column ? null : 'grid.column.remove.own')
          ];
          if (place.column) {
            list.push(h(doc, 'div', { class: 'menu-sep', role: 'separator' }));
            list.push(item('grid.column.mute', { col: name }, function () { toggleColumn('mute', key); }, null, columnListening().mute.indexOf(key) !== -1));
            list.push(item('grid.column.solo', { col: name }, function () { toggleColumn('solo', key); }, null, columnListening().solo.indexOf(key) !== -1));
          }
          list.push(h(doc, 'div', { class: 'menu-sep', role: 'separator' }));
          list.push(h(doc, 'div', { class: 'menu-note', text: t('grid.column.more', { n: room, ch: letter }) }));
          return list;
        }
      });
      var first = columnMenu.el.querySelector('.menu-item:not([aria-disabled])');
      if (first) first.focus();
    }
    function addColumn(channel) {
      var letter = channelLetter(store.state.song, channel);
      store.edit(function (song) { return App.core.addColumn(song, channel); }, null, { id: 'history.step.add-column', vars: { ch: letter } });
    }
    function removeColumn(place) {
      var song = store.state.song;
      var name = channelLetter(song, place.channel) + (place.column + 1);
      var cols = App.core.gridColumns(song);
      var at = cols.findIndex(function (c) { return c.channel === place.channel && c.column === place.column; });
      store.edit(function (s) { return App.core.removeColumn(s, place.channel, place.column); }, null, { id: 'history.step.remove-column', vars: { col: name } });
      if (store.state.channel >= at && store.state.channel > 0) store.set({ channel: Math.min(store.state.channel - (store.state.channel > at ? 1 : 0), App.core.gridColumns(store.state.song).length - 1), anchor: null });
    }

    // Mute and solo on a channel head: what is heard while working, never
    // the song (mixer-model.js).
    var listenButtons = [];
    function listenButton(kind, channel, letter) {
      var label = t('tracker.' + kind, { ch: letter });
      var b = h(doc, 'button', {
        class: 'icon-button sm listen-' + kind, type: 'button', 'data-help': 'mixer.' + kind,
        'aria-pressed': String(!!store.state.listening[kind][channel]), 'aria-label': label, title: label,
        on: { click: function () { store.set({ listening: ui.mixerModel.toggleListening(store.state.listening, kind, channel) }); } }
      }, [ui.icon(doc, kind, 14)]);
      listenButtons.push({ button: b, kind: kind, channel: channel });
      return b;
    }
    function virtualButton(kind) {
      var letter = t('grid.virtual.letter');
      var label = t('tracker.' + kind, { ch: letter });
      var b = h(doc, 'button', {
        class: 'icon-button sm listen-' + kind, type: 'button', 'data-help': 'mixer.' + kind, 'data-virtual': 'true',
        'aria-pressed': String(store.state.virtualListening === kind), 'aria-label': label, title: label,
        on: { click: function () { store.set({ virtualListening: store.state.virtualListening === kind ? 'none' : kind }); } }
      }, [ui.icon(doc, kind, 14)]);
      listenButtons.push({ button: b, kind: kind, virtual: true });
      return b;
    }
    function showListening() {
      var l = store.state.listening;
      listenButtons.forEach(function (x) {
        x.button.setAttribute('aria-pressed', String(x.virtual ? store.state.virtualListening === x.kind : !!l[x.kind][x.channel]));
      });
      var c = columnListening();
      columnButtons.forEach(function (x) { x.button.setAttribute('aria-pressed', String(c[x.kind].indexOf(x.key) !== -1)); });
    }

    // The time column down the rows, with a line at every whole second, and the thin bars: one beside each
    // channel, then noise and buzz, running down for as long as each sound is heard (UIX-030). The times are
    // the song's real ones (core.songTimes): its tempo, its changes of speed and its machine's frame rate.
    function drawTimes(song) {
      if (!ui.timeModel || !App.core.songTimes) return;
      var position = store.state.position;
      var times = App.core.songTimes(song);
      var tt = ui.timeModel.trackerTimes(song, times, position);
      var first = tt.lanes.filter(function (l) { return l.channel !== undefined; });
      var side = tt.lanes.filter(function (l) { return l.channel === undefined; });
      rows.forEach(function (x, r) {
        var info = tt.rows[r];
        if (!info) return;
        // The time is drawn from the row's own attribute, so the row keeps just its cells.
        x.el.setAttribute('data-time', App.core.formatTime(info.time, 2));
        x.el.setAttribute('data-second', String(info.second));
        if (info.line) x.el.classList.add('time-line');
        side.forEach(function (lane) {
          if (lane.boxes.some(function (b) { return r >= b.row && r < b.row + b.length; })) x.el.classList.add('heat-' + lane.key);
        });
      });
      first.forEach(function (lane) {
        var colour = 'var(--part-' + (ui.PART_OF_CHANNEL ? ui.PART_OF_CHANNEL[lane.channel % 9] : lane.channel + 1) + ')';
        lane.boxes.forEach(function (b) {
          for (var r = b.row; r < b.row + b.length && r < rows.length; r++) {
            rows[r].cells.forEach(function (cell) {
              if (cell.el.getAttribute('data-channel') === String(lane.channel)) { cell.el.classList.add('sounding'); cell.el.style.setProperty('--sound-colour', colour); }
            });
          }
        });
      });
    }

    function render() {
      playBox = null;
      listenButtons = [];
      columnButtons = [];
      var state = store.state, song = state.song, pattern = gridPattern(store);
      var beats = song.timeSignature ? song.timeSignature.beats : 4;
      // The rows drawn last time: a row drawn the same again stays on the page (ui.fillSame, below).
      var was = rows;
      rows = [];
      cursorCell = null;
      cursorField = null;
      chosen = [];
      playingRow = null;
      grid.setAttribute('aria-label', t('write.pattern', { pattern: model.hex(store.patternIndex(), 2) }));
      grid.setAttribute('aria-rowcount', pattern.rows);
      grid.style.setProperty('--channels', pattern.channels.length);
      grid.classList.toggle('has-extra', pattern.channels.length > App.core.songChips.channelCount(song));
      // The cells a column to the left cuts (pro-grid.md 7): hatched over
      // the frames lost, in the cutting column's colour; a row lost whole
      // in dim text.
      var cuts = gridCuts(store);
      drawnFor(song, store.patternIndex());
      order = visualOrder(state, pattern.columns || pattern.channels.map(function (l, i) { return { channel: i, column: 0 }; }));
      grid.classList.toggle('has-virtual', !!(pattern.columns && pattern.columns.some(function (c) { return c.virtual; })));
      grid.classList.toggle('classic', state.proLayout === 'classic');
      grid.setAttribute('data-ia-view', state.proLayout === 'classic' ? 'classic' : 'tracker');
      var headEl = head(song, pattern);
      var room = gridRoom(store);
      var loopMarks = ui.loopPlaces ? ui.loopPlaces.marks(song, store.state.position) : { start: null, end: null };
      for (var r = 0; r < pattern.rows; r++) {
        var kind = model.rowKind(r, song.rowsPerBeat, beats);
        var rowEl = h(doc, 'div', { class: 'tracker-row' + (kind ? ' ' + kind : ''), role: 'row', 'data-row': r });
        // The loop's start and end marked on the row numbers; right-click
        // a row number to set them there (EXP-014). Not by touch: a finger
        // sets the loop from the Pro bar's More (docs/14-responsive-ui.md section 2).
        var numEl = h(doc, 'span', {
          class: 'tracker-num' + (loopMarks.start === r ? ' loop-start' : '') + (loopMarks.end === r ? ' loop-end' : ''), role: 'rowheader', 'data-help': 'tracker.row-number',
          'aria-label': t('tracker.row', { row: model.hex(r, 2) }), text: model.hex(r, 2)
        });
        (function (el, row) {
          // A click sets the place the song plays from (interaction.md 1.6); a double click plays from
          // this row (section 2).
          el.addEventListener('click', function (e) {
            if (e.button) return;
            e.stopPropagation();
            ui.interact.setPlace(store.state.position, row);
          });
          el.addEventListener('dblclick', function (e) {
            e.preventDefault(); e.stopPropagation();
            ui.interact.playFrom(store.state.position, row);
          });
          el.addEventListener('contextmenu', function (e) {
            e.preventDefault(); e.stopPropagation();
            if (byTouch(e)) return;
            if (ui.loopPlaces) ui.loopPlaces.openMenu(el, store, store.state.position, row);
          });
        })(numEl, r);
        rowEl.appendChild(numEl);
        var wide = {
          period: h(doc, 'span', { class: 'w w-period', 'data-field': 'period', 'data-help': 'tracker.period' }),
          noise: h(doc, 'span', { class: 'w w-noise', 'data-field': 'noise', 'data-help': 'tracker.row.noise' }),
          event: h(doc, 'span', { class: 'w w-event', 'data-field': 'event', 'data-help': 'grid.event' })
        };
        wide.el = h(doc, 'div', { class: 'tracker-wide', role: 'gridcell', id: 'wide-' + r, 'data-row': r }, [wide.period, wide.noise, wide.event]);
        rowEl.appendChild(wide.el);
        fillWide(wide, pattern, r);
        var cells = [];
        for (var c = 0; c < pattern.channels.length; c++) {
          var parts = { fields: {} };
          parts.el = h(doc, 'div', { class: 'tracker-cell', role: 'gridcell', id: cellId(r, c), 'data-row': r, 'data-channel': c, 'data-ia-item': r + '-' + c });
          for (var f = 0; f < model.FIELDS.length; f++) {
            var field = model.FIELDS[f];
            parts.fields[field] = h(doc, 'span', { class: 'f f-' + field, 'data-field': field, 'data-help': 'tracker.cell.' + field });
            parts.el.appendChild(parts.fields[field]);
          }
          var place = pattern.columns ? pattern.columns[c] : { channel: c, column: 0 };
          placed(parts.el, c);
          if (place.virtual) {
            virtualCell(parts, room, r);
            fillCell(parts, pattern.channels[c][r]);
            rowEl.appendChild(parts.el);
            cells.push(parts);
            continue;
          }
          parts.fields.instrument.style.color = 'var(--part-' + PART_OF_CHANNEL[place.channel % 9] + ')';
          if (place.column) {
            parts.el.classList.add('extra-column');
            parts.el.style.setProperty('--part', 'var(--part-' + PART_OF_CHANNEL[place.channel % 9] + ')');
            parts.fields.instrument.style.color = 'var(--part-' + PART_OF_CHANNEL[columnColour(place.channel, place.column)] + ')';
          }
          var cut = (cuts[App.core.columnKey(place.channel, place.column)] || {})[r];
          if (cut) {
            parts.el.classList.add('cut');
            if (cut.lost >= cut.frames) parts.el.classList.add('cut-whole');
            parts.el.style.setProperty('--cut-share', (100 * Math.min(1, cut.lost / cut.frames)).toFixed(1) + '%');
            parts.el.style.setProperty('--cut-colour', 'var(--part-' + PART_OF_CHANNEL[columnColour(place.channel, cut.by)] + ')');
            parts.el.setAttribute('data-cut-by', App.core.columnName(place.channel, cut.by));
          }
          // A note stored in a main channel of a block of parts is not heard (every-view.md 4.9). Until the
          // grid writes to the parts (build job 6) a note typed there is still shown where it was typed,
          // marked unheard, as the rolls outline it, so typing never looks lost.
          var dc = drawnCell(place, r);
          var stored = pattern.channels[c][r];
          var unheard = dc !== undefined && !!stored && stored.note !== undefined;
          fillCell(parts, stored, unheard ? undefined : dc);
          parts.el.classList.toggle('unheard', unheard);
          rowEl.appendChild(parts.el);
          cells.push(parts);
        }
        rows.push({ el: rowEl, wide: wide, cells: cells });
      }
      drawTimes(song);
      // Only what changed goes in again (UIX-024): a row the same as the one
      // on the page keeps its element, so the browser lays out only the rest.
      // The head always goes in new (its buttons are the ones just made); a
      // row's own listeners depend on its place only.
      var onPage = ui.fillSame(grid, [headEl].concat(rows.map(function (x) { return x.el; })), 1);
      rows = rows.map(function (x, r) {
        if (onPage[r + 1] === x.el) return x;
        if (was[r] && was[r].el === onPage[r + 1]) return was[r];
        grid.replaceChild(x.el, onPage[r + 1]);
        return x;
      });
      showColumns();
      showOneChannel();
      showCursor(false);
      showBlock();
      // The music moved into this pattern: its playing row in sight now, not a row later (UIX-028).
      showPlayhead(true);
    }

    // On a phone, one channel at a time (UIX-013, docs/14 section 2): the
    // cursor's column shows, the others are set aside until it moves there.
    // The row's own columns (Env, Ns, Ev) are one more place, the Row tab
    // after the channels: on it they show alone, on a channel they are set aside.
    function showOneChannel() {
      var one = store.state.layoutClass === 'phone';
      var onRow = one && model.WIDE.indexOf(store.state.field) !== -1;
      var at = onRow ? -1 : store.state.channel;
      grid.classList.toggle('one-channel', one);
      grid.classList.toggle('on-row', onRow);
      var all = grid.querySelectorAll('.tracker-cell, .tracker-ch');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('off', one && Number(all[i].getAttribute('data-channel')) !== at);
    }

    // A cell of the virtual channel (pro-grid.md 8.4): open or blocked,
    // and where its note lands ("-> B"); the hover, or a tap, says why.
    function virtualCell(parts, room, r) {
      parts.el.classList.add('virtual-cell');
      if (!room || !room.rows[r]) return;
      var song = store.state.song, row = room.rows[r];
      var text, kind;
      if (row.note && row.lands !== null) { kind = 'lands'; text = t('grid.virtual.lands', { ch: channelLetter(song, row.lands) }); }
      else if (row.note || !row.open) { kind = 'blocked'; text = t('grid.virtual.no-room'); }
      else { kind = 'open'; text = row.note ? '' : t('grid.virtual.free', { ch: channelLetter(song, row.free[0]) }); }
      parts.el.classList.add('virtual-' + kind);
      parts.el.setAttribute('data-place', kind);
      if (row.lands !== null && row.lands !== undefined) parts.el.setAttribute('data-lands', channelLetter(song, row.lands));
      var why = virtualWhyOf(song, room, r);
      ui.setTip(parts.el, why);
      parts.el.appendChild(h(doc, 'span', { class: 'f-lands', 'aria-hidden': 'true', text: text }));
      parts.el.addEventListener('pointerup', function (e) { if (e.pointerType === 'touch' || e.pointerType === 'pen') store.set({ notice: why }); });
    }

    // The chosen block: from where the choice began to the cursor.
    function showBlock() {
      var state = store.state;
      chosen.forEach(function (el) { el.classList.remove('selected'); el.removeAttribute('aria-selected'); });
      chosen = [];
      if (!state.anchor) return;
      var r0 = Math.min(state.anchor.row, state.row), r1 = Math.max(state.anchor.row, state.row);
      var c0 = Math.min(state.anchor.channel, state.channel), c1 = Math.max(state.anchor.channel, state.channel);
      for (var r = r0; r <= r1 && r < rows.length; r++) {
        for (var c = c0; c <= c1 && c < rows[r].cells.length; c++) {
          var el = rows[r].cells[c].el;
          el.classList.add('selected');
          el.setAttribute('aria-selected', 'true');
          chosen.push(el);
        }
      }
    }

    // The row sounding now, if the pattern on screen is the one playing.
    var playBox = null;
    function showPlayhead(scroll) {
      var state = store.state;
      if (playingRow) playingRow.classList.remove('playing');
      playingRow = null;
      if (state.playRow === null || state.playPosition !== state.position || !rows[state.playRow]) return;
      playingRow = rows[state.playRow].el;
      playingRow.classList.add('playing');
      // The page turns when the row leaves it, the row a quarter of the way down, so the rows ahead are in sight (as the
      // rolls do), not row by row at the bottom edge (follow gap 6b).
      // A grid out of sight (another display mode on show) has nothing to scroll: measuring it would only make the
      // browser work the page's style out again on every row played (NFR-011).
      // The box the grid scrolls in is found once a drawing (render), not on every row played: finding it reads the
      // style of every box above the row (NFR-011).
      if (!(scroll && state.playing && ui.following(state) && !ui.hiddenTree(playingRow))) return;
      if (!playBox || !playBox.contains(playingRow)) playBox = ui.scrollParent(playingRow);
      if (!ui.keepItemInView(playingRow, playBox) && playingRow.scrollIntoView) playingRow.scrollIntoView({ block: 'nearest' });
    }

    // The columns switch: Volumes is the volume; Effects is the envelope
    // shape, the ornament, the effect and the row's own two columns. Notes
    // (the note and its instrument) are always shown. A cursor left on a
    // part that has just been hidden goes to the note.
    function showColumns() {
      var columns = store.state.columns;
      grid.classList.toggle('hide-volumes', !columns.volumes);
      grid.classList.toggle('hide-effects', !columns.effects);
      var shown = model.shownFields(columns).concat(model.shownWide(columns));
      if (shown.indexOf(store.state.field) === -1) store.set({ field: 'note' });
    }

    function showCursor(scroll) {
      var state = store.state;
      if (cursorCell) cursorCell.classList.remove('cursor');
      if (cursorField) cursorField.classList.remove('at');
      var row = rows[state.row];
      if (!row) return;
      if (model.WIDE.indexOf(state.field) !== -1) {
        // On one of the row's own two columns.
        cursorCell = row.wide.el;
        cursorField = row.wide[state.field];
      } else {
        var parts = row.cells[state.channel];
        cursorCell = parts.el;
        cursorField = parts.fields[state.field];
      }
      cursorCell.classList.add('cursor');
      cursorField.classList.add('at');
      showPlace();
      grid.setAttribute('aria-activedescendant', cursorCell.id);
      if (scroll && cursorCell.scrollIntoView) {
        // While the song plays and the view follows it, the cursor moving or a note typed does not pause
        // following and the rows do not jump away from the playing line: only the columns move (UIX-028).
        var keepRows = state.playing && state.playRow !== null && ui.following(state);
        var top = keepRows ? grid.scrollTop : 0;
        cursorCell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (keepRows && grid.scrollTop !== top) grid.scrollTop = top;
      }
    }

    // The place marked in the effect part under the cursor.
    function showPlace() {
      if (cursorField && store.state.field === 'effect') {
        cursorField.style.setProperty('--place', effectPlace);
        cursorField.setAttribute('data-place', effectPlace);
      }
    }

    var MOVES = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      PageUp: 'pageUp', PageDown: 'pageDown', Home: 'home', End: 'end'
    };

    // extend: keep (or begin) a chosen block, as Shift does.
    function move(name, extend) {
      var state = store.state, pattern = gridPattern(store);
      var beats = state.song.timeSignature ? state.song.timeSignature.beats : 4;
      var page = (state.song.rowsPerBeat || 4) * beats;
      // In As heard order left and right follow the columns as drawn.
      var seen = visualOrder(state, pattern.columns || []);
      var at = { row: state.row, channel: seen.length ? Math.max(0, seen.indexOf(state.channel)) : state.channel, field: state.field };
      var next = model.moveCursor(at, name, { rows: pattern.rows, channels: pattern.channels.length }, page, model.shownFields(state.columns), model.shownWide(state.columns));
      if (seen.length) next.channel = seen[next.channel];
      next.anchor = extend ? (state.anchor || { row: state.row, channel: state.channel }) : null;
      store.set(next);
    }

    // One undo step that may change many cells of the pattern on screen.
    function editPattern(change) {
      var p = store.patternIndex();
      store.edit(function (song) { return inView(song, p, change); }, { patterns: [p] });
    }
    function allChannels(pattern) { return pattern.channels.map(function (list, c) { return c; }); }

    // Copy, cut and paste by key need the clipboard, which a page is given
    // only inside the browser's own Copy, Cut and Paste. Ctrl+C, Ctrl+X,
    // Ctrl+V, Ctrl+Insert and Shift+Delete start those by themselves in
    // every browser measured [M: Chrome 157, Edge 157, Brave 157, Chromium
    // 158 and Firefox 159, 16 November 2026, tests/e2e/keys-proof.spec.js].
    // (Shift+Insert, once Paste here, adds a row in every channel since the
    // interaction standard, 1.4.)

    function moveUnder(state) {
      var cell = (gridPattern(store).channels[state.channel] || [])[state.row];
      var fx = cell && cell.effects && cell.effects[0];
      return fx && (fx.type === 'move' || fx.type === 'buzzMove') && fx.move > 0 && (store.state.song.moves || [])[fx.move - 1] ? fx.move : 0;
    }
    // Enter plays the pattern from the cursor until another key is pressed.
    var untilKey = false;

    grid.addEventListener('keydown', function (event) {
      var state = store.state, pattern = gridPattern(store);
      var key = event.key, code = event.code || '';
      if (key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta' || key === 'AltGraph') return;
      var ctrl = event.ctrlKey, alt = event.altKey, shift = event.shiftKey;
      if (event.metaKey) return;
      function done() { event.preventDefault(); }

      // The key after Enter stops the music and does nothing else.
      if (untilKey) {
        untilKey = false;
        if (state.playing) {
          if (hook.onStop) hook.onStop();
          done();
          event.stopPropagation();
          return;
        }
      }

      // Fade in and Fade out have no key of their own: the key the user
      // gives them (Settings) arrives as these two codes. Ctrl+Shift with
      // left or right swaps the channel with its neighbour.
      if (code === 'FadeIn' || code === 'FadeOut') { done(); fadeChosen(store, code === 'FadeIn' ? 'in' : 'out'); return; }
      if (ctrl && shift && !alt && (key === 'ArrowLeft' || key === 'ArrowRight')) { done(); swapChosen(store, key === 'ArrowLeft' ? -1 : 1); return; }

      // Notes higher or lower (EDT-009): Alt with up or down, with Shift
      // an octave; the number pad's + and -, with Ctrl an octave.
      var by = 0, unit = 'note';
      if (alt && !ctrl && (key === 'ArrowUp' || key === 'ArrowDown')) { by = key === 'ArrowUp' ? 1 : -1; unit = shift ? 'octave' : 'note'; }
      else if (!alt && !shift && (code === 'NumpadAdd' || code === 'NumpadSubtract')) { by = code === 'NumpadAdd' ? 1 : -1; unit = ctrl ? 'octave' : 'note'; }
      if (by) {
        done();
        // The row's own two columns hold no notes: nothing moves from there
        // (pro-grid.md 4).
        if (model.WIDE.indexOf(state.field) !== -1) return;
        var alone = !state.anchor;
        var moved = transposeChosen(store, by, unit);
        // One note moved on its own is heard, as a typed note is.
        if (moved && moved.moved === 1 && alone && hook.onNote && ui.interact.hearing()) hook.onNote(gridPattern(store).channels[state.channel][state.row], state.channel, { position: state.position, row: state.row });
        return;
      }

      if (ctrl && alt) {
        // Paste and merge. A page is not handed the clipboard for this key,
        // so it uses the rows last copied, cut or pasted in this window.
        if (!shift && code === 'KeyV') {
          done();
          if (!kept) { if (state.editMode) store.set({ notice: t('paste.merge-none', null, state.view) }); return; }
          pasteAtCursor(store, kept, { merge: true });
        }
        return;
      }
      if (alt) return;

      if (ctrl) {
        if ((key === 'ArrowUp' || key === 'ArrowDown') && (shift || state.anchor)) {
          // On the chosen cells a semitone, with Shift an octave (interaction.md 1.4).
          done();
          if (model.WIDE.indexOf(state.field) !== -1) return;
          transposeChosen(store, key === 'ArrowUp' ? 1 : -1, shift ? 'octave' : 'note');
          return;
        }
        if (shift) return;
        var every = allChannels(pattern);
        if (key === 'ArrowRight' || key === 'ArrowLeft') { move(key === 'ArrowRight' ? 'nextChannel' : 'prevChannel'); done(); return; }
        if (key === 'ArrowUp' || key === 'ArrowDown') {
          store.set({ step: Math.max(model.STEP_MIN, Math.min(model.STEP_MAX, state.step + (key === 'ArrowUp' ? 1 : -1))) });
          done();
          return;
        }
        if (code === 'KeyA') {
          store.set({ anchor: { row: 0, channel: 0 }, row: pattern.rows - 1, channel: pattern.channels.length - 1 });
          done();
          return;
        }
        if (code === 'KeyI') {
          // Interpolate: the chosen cells filled evenly between the first and last (1.4).
          done();
          if (!state.editMode || !state.anchor) return;
          var span = chosenCorners(state);
          var which = state.field === 'effect' ? 'effect' : 'volume';
          editPattern(function (p) { return model.interpolateBlock(p, span[0], span[1], which, ui.interact.interpolate) > 0; });
          return;
        }
        if (key === 'Delete' || key === 'Backspace') {
          done();
          if (!state.editMode) return;
          var row = state.row;
          if (key === 'Delete') editPattern(function (p) { return model.clearBlock(p, { row: row, channel: 0 }, { row: row, channel: every.length - 1 }) > 0; });
          else editPattern(function (p) { return model.deleteRow(p, every, row); });
        }
        // Ctrl+C, Ctrl+X, Ctrl+V and Ctrl+Insert are left to the browser,
        // which turns them into Copy, Cut and Paste (below).
        return;
      }

      if (shift) {
        if (key === 'PageUp' || key === 'PageDown') { store.set({ octave: model.octaveAfter(state.octave, key === 'PageUp' ? 1 : -1) }); done(); return; }
        // Shift+Delete is Cut, by the browser. Shift+Insert and
        // Shift+Backspace add and take out a row in every channel
        // (interaction.md 1.4).
        if (key === 'Delete') return;
        if (key === 'Insert' || key === 'Backspace') {
          done();
          if (!state.editMode) return;
          var all = allChannels(pattern), here = state.row;
          editPattern(function (p) { return key === 'Insert' ? model.insertRow(p, all, here) : model.deleteRow(p, all, here); });
          return;
        }
      }

      // The number pad's 1 to 8 choose the octave. With Num Lock off those
      // keys are arrows, Home and End, and move the cursor as such.
      if (!shift && event.location === 3 && /^[1-8]$/.test(key)) { store.set({ octave: Number(key) }); done(); return; }

      if (MOVES[key]) { move(MOVES[key], shift); done(); return; }
      if (key === 'Enter') {
        done();
        // On a move effect's own column Enter opens the move for editing (the status line says so).
        var onMove = state.field === 'effect' && !shift && hook.onEditMove && moveUnder(state);
        if (onMove) { hook.onEditMove(onMove); return; }
        if (hook.onPlayPattern) { untilKey = true; hook.onPlayPattern(); }
        return;
      }
      if (key === 'Escape') {
        // Let go of the chosen rows; with none chosen, stop the music
        // (interaction.md 5: a choice takes Esc before Stop).
        if (state.anchor) { store.set({ anchor: null }); done(); }
        else if (state.playing) { if (hook.onStop) hook.onStop(); done(); }
        return;
      }
      if (key === 'Tab') {
        // Tab goes to the next channel; from the last one (or the first,
        // going back) it leaves the grid, so the keyboard is never trapped.
        var last = pattern.channels.length - 1;
        if (shift ? state.channel === 0 : state.channel === last) return;
        move(shift ? 'prevChannel' : 'nextChannel');
        done();
        return;
      }
      if (!shift && (key === 'Insert' || key === 'Backspace')) {
        done();
        if (!state.editMode) return;
        var at = state.row, one = [state.channel];
        editPattern(function (p) { return key === 'Insert' ? model.insertRow(p, one, at) : model.deleteRow(p, one, at); });
        return;
      }
      if (!shift && key === 'Delete' && state.anchor) {
        // Delete with rows chosen empties them all, as one undo step.
        done();
        if (!state.editMode) return;
        var corners = chosenCorners(state);
        editPattern(function (p) { return model.clearBlock(p, corners[0], corners[1]) > 0; });
        return;
      }

      if (model.WIDE.indexOf(state.field) !== -1) {
        // The row's own two columns: a hex digit, or Delete (pro-grid.md 4).
        var asNote = state.field === 'period' && store.state.envPeriod === 'note';
        if (state.field === 'period' && key === '=' && !shift) {
          // The follow switch of the row.
          done();
          if (!state.editMode) return;
          editPattern(function (p) { return model.toggleFollow(state.song, p, state.row).changed; });
          return;
        }
        // In note names the period column takes the piano keys, as the note column does.
        if (asNote ? (key === 'Delete' ? false : !(model.keyToNote(model.plainKey(key, code), state.octave, shift) !== null)) : (shift || !/^([0-9a-f]|Delete)$/i.test(key))) {
          // A key this column does not take says so (B6): digits belong to Numbers display, notes to Notes display.
          if (state.field === 'period' && key.length === 1 && !ctrl && !alt && !event.metaKey && state.editMode) {
            store.set({ notice: t(asNote ? (/^[0-9a-f]$/i.test(key) ? 'tracker.period.notes' : 'tracker.period.notes-other') : 'tracker.period.digits', null, store.state.view) });
          }
          return;
        }
        done();
        if (!state.editMode) return;
        var wideField = state.field, wideRow = state.row, noShape = false;
        editPattern(function (p) {
          var result = asNote && key !== 'Delete' ? model.typeRowNote(state.song, p, wideRow, model.plainKey(key, code), state.octave + (shift ? 1 : 0)) : model.typeRowWide(p, wideRow, wideField, key);
          noShape = !!(result && result.noShape);
          return !!(result && result.changed);
        });
        if (noShape) store.set({ notice: t('tracker.row.period-no-shape', null, store.state.view) });
        return;
      }

      var cell = pattern.channels[state.channel][state.row];
      if (state.field === 'effect' && key !== 'Delete') {
        // The effect part: a key at a time into its four places (pro-grid.md 2).
        if (shift || !state.editMode) return;
        var typedFx = model.typeEffect(cell, effectPlace, key, { moves: (store.state.song.moves || []).length });
        if (!typedFx) return;
        done();
        var fxAt = { pattern: store.patternIndex(), channel: state.channel, row: state.row };
        store.edit(function (song) { return inView(song, fxAt.pattern, function (v) { return model.editCell(v, fxAt.channel, fxAt.row, typedFx.patch); }); }, cellWhat(state.song, fxAt));
        effectPlace = typedFx.place;
        showPlace();
        return;
      }
      if (state.field === 'effect') { effectPlace = 0; showPlace(); }
      // Shift with a note key is that note an octave higher. The key is read
      // by its place for the keys whose character Shift changes.
      var typed = state.field === 'note' ? model.plainKey(key, code) : key;
      var higher = shift && state.field === 'note';
      if (shift && !higher) return;
      // What a note does here is the one input path's answer (interact.js): Try out only sounds the note keys, so
      // ideas can be tried safely; Write writes; while Simple records, the recorder takes them.
      var does = ui.interact.noteDoes(state, 'tracker');
      if (does !== 'write') {
        var tried = does === 'sound' && state.field === 'note' && typed.length === 1 ? model.keyToNote(typed, state.octave, higher) : null;
        if (tried !== null && soundNote(state, tried)) done();
        return;
      }
      var patch = model.keyToPatch(state.field, typed, {
        octave: state.octave, cell: cell, song: state.song, samples: state.song.samples.length, ornaments: state.song.ornaments.length,
        period: state.field === 'envelope' ? model.envelopePeriodAt(pattern, state.row) : 0, higher: higher
      });
      if (!patch) {
        // A number that names nothing is said, not left silent (B8).
        var why = state.editMode && !ctrl && !alt && !event.metaKey && !shift ? model.refusal(state.field, typed, { samples: state.song.samples.length, ornaments: state.song.ornaments.length }) : null;
        if (why) store.set({ notice: t(why.id, why.vars, store.state.view) });
        return;
      }
      writePatch(state, pattern, cell, patch, done);
    });

    // A note heard, not written: the chosen instrument's. -> true when there was somewhere to hear it.
    function soundNote(state, note) {
      if (!hook.onNote) return false;
      hook.onNote(state.instrument === null ? { note: note } : { note: note, sample: state.instrument }, realChannel(state.song, state.channel), { position: state.position, row: state.row });
      return true;
    }
    // A cell change typed at the cursor, written as the song stands: the instrument, what Alt+click took and a
    // following buzz period go with a note; it is heard, and the cursor moves on by Step. done: called once the
    // change is taken (the key's default is stopped then).
    function writePatch(state, pattern, cell, patch, done) {
      // A column's first note keeps its instrument: Delete there chooses nothing and says so.
      var holds = model.firstSoundKept(state.song, store.patternIndex(), state.row, cell, patch);
      if (holds) { store.set({ notice: t(holds, {}, store.state.view) }); return; }
      done();
      // A note takes the chosen instrument with it, as trackers do.
      if (typeof patch.note === 'number' && state.instrument !== null) patch.sample = state.instrument;
      // What Alt+click took (interaction.md 1.10): its volume and effect go with the notes to come
      // while its sound is still the one chosen.
      var took = state.picked;
      if (typeof patch.note === 'number' && took && took.sample === state.instrument) {
        if (took.volume !== undefined && (cell || {}).volume === undefined) patch.volume = took.volume;
        if (took.effects && !((cell || {}).effects && cell.effects.length)) patch.effects = took.effects.slice();
      }
      // A buzz period that follows its note moves with it.
      if (typeof patch.note === 'number') {
        var follows = model.followPatch(state.song, cell, patch.note);
        if (follows) patch.envelope = follows.envelope;
      }
      var where = { pattern: store.patternIndex(), channel: state.channel, row: state.row };
      // A place on the virtual channel with no room takes no note (UIX-023).
      if (typeof patch.note === 'number') {
        var refused = virtualRefusal(store, where.channel, where.row);
        if (refused) { store.set({ notice: refused }); return; }
      }
      var label = typeof patch.note === 'number' ? { id: 'history.step.add-notes', vars: { pattern: model.hex(where.pattern, 2) } } : undefined;
      // The typed-note switch on Play over: the note goes into a free spare column of the channel (FMT-037).
      var over = typeOver(store, where, patch, label);
      if (over && !over.ok) { store.set({ notice: t(over.status, { ch: ui.channelLetter(state.song, App.core.gridColumns(state.song)[where.channel].channel) }, store.state.view) }); return; }
      var heardAt = over ? over.column : where.channel;
      if (!over) store.edit(function (song) { return inView(song, where.pattern, function (v) { return model.editCell(v, where.channel, where.row, patch, song); }); }, cellWhat(state.song, where), label);
      // Every note typed is heard (sound first), as it now stands in the song.
      if (typeof patch.note === 'number' && hook.onNote && ui.interact.hearing()) hook.onNote(gridPattern(store).channels[heardAt][where.row], realChannel(store.state.song, heardAt), { position: store.state.position, row: where.row });
      if (state.field === 'note' && patch.note !== null && state.step > 0) {
        store.set({ row: Math.min(pattern.rows - 1, state.row + state.step) });
      }
    }
    // A note with no focus of its own (a MIDI keyboard), while the grid has the focus or had it last: Write writes it
    // in the note column at the cursor as its key would, Try out sounds it.
    function takeNote(note, does) {
      var state = store.state;
      if (does !== 'write') { soundNote(state, note); return; }
      if (state.field !== 'note') store.set({ field: 'note' });
      state = store.state;
      var pattern = gridPattern(store);
      writePatch(state, pattern, pattern.channels[state.channel][state.row], { note: note }, function () {});
    }
    ui.interact.takeNotes({ screen: 'tracker', element: grid, on: takeNote });

    // The browser's Copy, Cut and Paste arrive as these three events,
    // however they were asked for: by key or from the browser's menu. The
    // block goes to the clipboard as text, so it can be pasted into another
    // window of the app; a copy is also kept here, for a browser that hands
    // the page an empty clipboard, and for paste and merge.
    // They are listened for on the page and acted on when the grid is where
    // the keyboard is: Firefox sends them to the page's body, not to the
    // grid, when no text is selected [M: Firefox 159, 15 November 2026].
    var kept = null;
    function mine() { return doc.activeElement === grid; }
    var sharedAt = 0;   // the shared clipboard's count when this grid last put a block there
    var keptFrom = null;   // where the kept block came from: { token, origin }, the sounds its cells use (EDT-026)
    function share(block) {
      keptFrom = { token: store.projectToken ? store.projectToken() : undefined, origin: model.soundsOfBlock(store.state.song, block) };
      sharedAt = ui.interact.put('cells', { block: block, notes: ui.interact.notesOfBlock(block), from: keptFrom }, 'tracker').serial;
    }
    // Notes copied in another view since this grid's last copy, as a block of one channel.
    function fromOtherView() {
      var c = ui.interact.latest();
      if (!c || c.serial <= sharedAt || c.from === 'tracker') return null;
      // Drum hits from the drum boxes: one channel of cells that play the kit's drums, made at the paste.
      if (c.kind === 'drums' && c.data && c.data.hits && c.data.hits.length) {
        var span = c.data.hits.reduce(function (m, x) { return Math.max(m, x.step + 1); }, 1);
        return { rows: span, channels: [new Array(span).fill(null)], hits: c.data.hits };
      }
      var notes = ui.interact.notesOf(c);
      return notes && notes.length ? ui.interact.blockOfNotes(notes) : null;
    }
    function toClipboard(event, block) {
      if (!block) return;
      kept = block;
      share(block);
      if (event.clipboardData) event.clipboardData.setData('text/plain', model.blockToText(block, keptFrom));
      event.preventDefault();
    }
    doc.addEventListener('copy', function (event) { if (mine()) toClipboard(event, copyChosen(store)); });
    doc.addEventListener('cut', function (event) { if (mine()) toClipboard(event, cutChosen(store)); });
    doc.addEventListener('paste', function (event) {
      if (!mine()) return;
      var text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
      event.preventDefault();
      // Notes copied in another view come first (paste between views,
      // interaction.md 1.3). Other text on the clipboard is not rows: say
      // so and change nothing.
      var other = fromOtherView();
      var block = other || (text ? model.blockFromText(text) : kept);
      if (other) sharedAt = ui.interact.latest().serial;
      if (!block) { if (text && store.state.editMode) store.set({ notice: t('paste.not-rows', null, store.state.view) }); return; }
      var from = other ? null : (block.from || (block === kept ? keptFrom : null));
      keptFrom = from;
      kept = block;
      pasteAtCursor(store, block, { from: from });
    });

    // Copy and Paste for the cell menu (long-press on a tablet, right-click),
    // which has no browser Copy or Paste to start: the same block is kept
    // here and put on the clipboard where the browser allows it.
    grid.copyChosen = function () {
      var block = copyChosen(store);
      if (!block) return;
      kept = block;
      share(block);
      var nav = doc.defaultView && doc.defaultView.navigator;
      try { if (nav && nav.clipboard) nav.clipboard.writeText(model.blockToText(block, keptFrom)).catch(function () {}); } catch { /* kept here regardless */ }
    };
    grid.fadeChosen = function (direction) { fadeChosen(store, direction); };
    grid.swapChosen = function (side) { swapChosen(store, side); };
    // What a menu's Paste puts in: notes copied in another view since this grid's last copy come first
    // (the shared clipboard, interaction.md 1.3), else the block kept here.
    function pasteSource() {
      var other = fromOtherView();
      if (other) { sharedAt = ui.interact.latest().serial; kept = other; keptFrom = null; }
      return kept;
    }
    grid.pasteKept = function (merge) { var block = pasteSource(); if (block) pasteAtCursor(store, block, { merge: !!merge, from: keptFrom }); };
    grid.canPaste = function () { return !!(kept || fromOtherView()) && store.state.editMode; };
    // The cell menu's commands (interaction.md section 2: a cell), each the same as its key; all
    // but Copy need edit mode, as the keys do.
    grid.cellCommands = function () {
      var state = store.state;
      var on = !!state.editMode;
      var corners = chosenCorners(state);
      var edit = function (fn) { return on ? fn : null; };
      return {
        insertRow: edit(function () { var at = store.state.row, one = [store.state.channel]; editPattern(function (p) { return model.insertRow(p, one, at); }); }),
        deleteRow: edit(function () { var at = store.state.row, one = [store.state.channel]; editPattern(function (p) { return model.deleteRow(p, one, at); }); }),
        interpolate: on && state.anchor && corners[0].row !== corners[1].row ? function () {
          var which = store.state.field === 'effect' ? 'effect' : 'volume';
          editPattern(function (p) { return model.interpolateBlock(p, corners[0], corners[1], which, ui.interact.interpolate) > 0; });
        } : null,
        transpose: edit(function (by, unit) { transposeChosen(store, by, unit); }),
        clear: edit(function () { editPattern(function (p) { return model.clearBlock(p, corners[0], corners[1]) > 0; }); }),
        cut: edit(function () { var block = cutChosen(store); if (block) { kept = block; share(block); } }),
        copy: function () { grid.copyChosen(); },
        paste: grid.canPaste() ? function () { grid.pasteKept(); } : null,
        magicPaste: grid.canPaste() ? function () { grid.pasteKept(true); } : null,
        duplicate: edit(function () { ui.interact.command('duplicate', store.state.proLayout === 'classic' ? 'classic' : 'tracker'); }),
        remove: edit(function () { editPattern(function (p) { return model.clearBlock(p, corners[0], corners[1]) > 0; }); })
      };
    };

    // A drag over the cells chooses the block between where it started and
    // where it is (interaction.md 1.1).
    var pressedAt = null;
    grid.addEventListener('mousemove', function (event) {
      if (!pressedAt || !(event.buttons & 1)) { pressedAt = null; return; }
      var over = event.target.closest ? event.target.closest('.tracker-cell') : null;
      if (!over) return;
      var r = Number(over.getAttribute('data-row')), c = Number(over.getAttribute('data-channel'));
      var s = store.state;
      if (r === s.row && c === s.channel) return;
      store.set({ anchor: { row: pressedAt.row, channel: pressedAt.channel }, row: r, channel: c });
    });
    doc.addEventListener('mouseup', function () { pressedAt = null; });

    // ---- the shared layer (interact.js): the rule-by-view table's probe and Duplicate.
    // The grid's own keys above do the rest (Ctrl+A, Esc, Delete, the clipboard, Ctrl+Up/Down).
    function trackerAdapter() {
      return {
        root: grid, axis: 'y', tracker: true,
        // The chosen block's rows, for Play the choice (1.6); none while no block is chosen.
        span: function () {
          var s = store.state;
          if (!s.anchor) return null;
          var k = chosenCorners(s);
          return { fromPosition: s.position, fromRow: Math.min(k[0].row, k[1].row), toPosition: s.position, toRow: Math.max(k[0].row, k[1].row) };
        },
        // A box by finger: the block of cells from the first touched to the last.
        choose: function (ids) {
          if (!ids.length) { store.set({ anchor: null }); return; }
          var rc = ids.map(function (id) { var x = id.split('-'); return { row: Number(x[0]), channel: Number(x[1]) }; });
          var rows = rc.map(function (x) { return x.row; }), chs = rc.map(function (x) { return x.channel; });
          store.set({ anchor: { row: Math.min.apply(null, rows), channel: Math.min.apply(null, chs) }, row: Math.max.apply(null, rows), channel: Math.max.apply(null, chs) });
        },
        // The Menu key or Shift+F10: the menu of the cell at the cursor (1.5).
        openMenu: function () {
          var el = doc.getElementById(cellId(store.state.row, store.state.channel));
          if (!el || !grid.openCellMenu) return false;
          grid.openCellMenu(el);
          return true;
        },
        probe: function () {
          var s = store.state, p = gridPattern(store), items = [];
          p.channels.forEach(function (list, c) {
            list.forEach(function (cell, r) { if (cell && typeof cell.note === 'number') items.push({ id: r + '-' + c, t: r, p: cell.note, len: 1, c: c }); });
          });
          items.sort(function (a, b) { return a.t - b.t || a.c - b.c; });
          var k = chosenCorners(s);
          var r0 = Math.min(k[0].row, k[1].row), r1 = Math.max(k[0].row, k[1].row), c0 = Math.min(k[0].channel, k[1].channel), c1 = Math.max(k[0].channel, k[1].channel);
          var cellEl = doc.getElementById(cellId(0, 0));
          return {
            axis: 'y', unit: 1, step: cellEl ? cellEl.getBoundingClientRect().height : 20, items: items,
            chosen: items.filter(function (i) { return i.t >= r0 && i.t <= r1 && i.c >= c0 && i.c <= c1; }).map(function (i) { return i.id; })
          };
        },
        // A copy of the chosen cells straight below them (1.3, Ctrl+Shift+D).
        duplicate: function () {
          var s = store.state;
          if (!s.editMode) return false;
          var k = chosenCorners(s);
          var block = copyChosen(store);
          var below = Math.max(k[0].row, k[1].row) + 1;
          if (!block || below >= gridPattern(store).rows) return false;
          var p = store.patternIndex();
          store.edit(function (song) {
            return inView(song, p, function (v) { return ui.tracker.pasteBlock(v, block, { row: below, channel: Math.min(k[0].channel, k[1].channel) }, { samples: song.samples.length, ornaments: song.ornaments.length, song: song }).changed; });
          }, { patterns: [p] });
          return true;
        }
      };
    }
    ui.interact.register('tracker', trackerAdapter());
    ui.interact.register('classic', trackerAdapter());
    grid.setAttribute('data-ia-view', store.state.proLayout === 'classic' ? 'classic' : 'tracker');

    // ---- zoom (interaction.md 1.7): the rows taller or shorter, time running down the grid. One zoom
    // for both layouts; each has its own name, so its buttons and keys go with the layout shown.
    var rowZoom = 1;
    var zoomWin = doc.defaultView;
    function baseRow() {
      var from = grid.parentElement || grid;
      var v = zoomWin ? parseFloat(zoomWin.getComputedStyle(from).getPropertyValue('--row-tracker')) : NaN;
      return v > 0 ? v : 20;
    }
    function headHeight() { var hd = grid.querySelector('.tracker-head'); return hd ? hd.getBoundingClientRect().height : 0; }
    function applyRowZoom() {
      if (Math.abs(rowZoom - 1) < 1e-6) grid.style.removeProperty('--row-tracker');
      else grid.style.setProperty('--row-tracker', (baseRow() * rowZoom).toFixed(2) + 'px');
    }
    function zoomFor() {
      return {
        scroller: grid, axis: 'y', min: 0.25, max: 4,
        get: function () { return rowZoom; },
        set: function (z) { rowZoom = z; applyRowZoom(); },
        lead: headHeight,
        // The whole pattern in view.
        fitZoom: function () { return (grid.clientHeight - headHeight()) / Math.max(1, gridPattern(store).rows * baseRow()); }
      };
    }
    var zoomGroups = {};
    ['classic', 'tracker'].forEach(function (name) {
      ui.interact.attachZoom(name, zoomFor());
      zoomGroups[name] = ui.interact.zoomTools(doc, name, { cls: 'grid-zoom' });
    });
    function zoomName() { return store.state.proLayout === 'classic' ? 'classic' : 'tracker'; }
    grid.setAttribute('data-ia-zoomable', zoomName());
    // The tool row shows the buttons of the layout shown (frame.js places them).
    grid.zoomTools = zoomGroups;
    grid.showZoom = function (state) {
      var mode = state.displayMode || 'tracker';
      var name = zoomName();
      grid.setAttribute('data-ia-zoomable', name);
      Object.keys(zoomGroups).forEach(function (n) { zoomGroups[n].hidden = !(mode === 'tracker' && state.proLayout !== 'timeline' && n === name); });
    };

    // ---- moving and copying a chosen block of cells by dragging it (interaction.md 1.2)
    // A drag that starts inside the chosen block (made with Shift, a drag over the
    // cells or Ctrl+A) moves it, snapped to rows and channels; with Ctrl held it
    // copies; Esc cancels; one undo step. A drag that starts anywhere else chooses
    // a block, as before (1.1). Edit mode off: the block stays where it is.
    var blockPress = null;     // the press inside the block, until it moves or lets go
    var blockDrag = null;      // the drag going on: { session, from, to, corners, size }
    var dropMarks = [];
    function blockCorners() {
      var k = chosenCorners(store.state);
      return { r0: Math.min(k[0].row, k[1].row), r1: Math.max(k[0].row, k[1].row), c0: Math.min(k[0].channel, k[1].channel), c1: Math.max(k[0].channel, k[1].channel) };
    }
    function insideBlock(at) {
      if (!store.state.anchor) return false;
      var b = blockCorners();
      return at.row >= b.r0 && at.row <= b.r1 && at.channel >= b.c0 && at.channel <= b.c1;
    }
    function cellUnder(event) {
      var el = doc.elementFromPoint ? doc.elementFromPoint(event.clientX, event.clientY) : event.target;
      var cellEl = el && el.closest ? el.closest('.tracker-cell') : null;
      return cellEl && grid.contains(cellEl) ? { row: Number(cellEl.getAttribute('data-row')), channel: Number(cellEl.getAttribute('data-channel')) } : null;
    }
    // Where the block's top left corner goes for the pointer over `over`: kept whole inside the pattern.
    function dropAt(over) {
      var d = blockDrag, p = gridPattern(store);
      var h = d.corners.r1 - d.corners.r0, w = d.corners.c1 - d.corners.c0;
      // Snap (interaction.md 1.12): the rows moved by the shared grid; Alt held, freely.
      var grain = d.session.free() ? 1 : ui.interact.snapSize(store.state.song, store.state.snap);
      var by = Math.round((over.row - d.from.row) / grain) * grain;
      return {
        row: Math.max(0, Math.min(p.rows - 1 - h, d.corners.r0 + by)),
        channel: Math.max(0, Math.min(p.channels.length - 1 - w, d.corners.c0 + over.channel - d.from.channel))
      };
    }
    function showDrop(to) {
      dropMarks.forEach(function (el) { el.classList.remove('ia-drop'); });
      dropMarks = [];
      if (!to) return;
      var b = blockDrag.corners;
      for (var r = to.row; r <= to.row + b.r1 - b.r0 && r < rows.length; r++) {
        for (var c = to.channel; c <= to.channel + b.c1 - b.c0 && c < rows[r].cells.length; c++) { rows[r].cells[c].el.classList.add('ia-drop'); dropMarks.push(rows[r].cells[c].el); }
      }
    }
    function endBlockDrag() { showDrop(null); if (blockDrag) blockDrag.session.end(); blockDrag = null; }
    doc.addEventListener('mousemove', function (event) {
      if (blockPress && !blockDrag) {
        var over0 = cellUnder(event);
        if (!(event.buttons & 1)) { blockPress = null; return; }
        if (!over0 || (over0.row === blockPress.at.row && over0.channel === blockPress.at.channel)) return;
        if (!store.state.editMode) { blockPress = null; return; }
        var session = ui.interact.beginDrag({ kind: 'move', copies: true, cancel: function () { showDrop(null); blockDrag = null; blockPress = null; } });
        blockDrag = { session: session, from: blockPress.at, corners: blockCorners(), to: null };
      }
      if (!blockDrag) return;
      blockDrag.session.update(event);
      var over = cellUnder(event);
      if (over) { blockDrag.to = dropAt(over); showDrop(blockDrag.to); }
    });
    doc.addEventListener('mouseup', function (event) {
      var press = blockPress;
      blockPress = null;
      if (blockDrag) {
        var d = blockDrag;
        var copying = d.session.copy();
        endBlockDrag();
        if (!d.to || (d.to.row === d.corners.r0 && d.to.channel === d.corners.c0)) return;
        var k = d.corners, to = d.to;
        var block = ui.tracker.copyBlock(gridPattern(store), { row: k.r0, channel: k.c0 }, { row: k.r1, channel: k.c1 });
        var p = store.patternIndex();
        store.edit(function (song) {
          return inView(song, p, function (v) {
            var cleared = copying ? 0 : ui.tracker.clearBlock(v, { row: k.r0, channel: k.c0 }, { row: k.r1, channel: k.c1 });
            var put = ui.tracker.pasteBlock(v, block, to, { samples: song.samples.length, ornaments: song.ornaments.length, song: song });
            return cleared > 0 || put.changed;
          });
        }, { patterns: [p] });
        // The block moved is the block chosen, where it landed.
        store.set({ anchor: { row: to.row, channel: to.channel }, row: to.row + k.r1 - k.r0, channel: to.channel + k.c1 - k.c0 });
        return;
      }
      // Let go where it was pressed: a click inside the block, as a click anywhere.
      if (press && event.button === 0) {
        if (press.ctrl) return;   // Ctrl+click inside the block: it stays chosen
        store.set({ anchor: null, row: press.at.row, channel: press.at.channel, field: press.field });
        effectPlace = 0;
        showPlace();
      }
    });

    grid.addEventListener('mousedown', function (event) {
      var target = event.target;
      var wideEl = target.closest ? target.closest('.tracker-wide') : null;
      if (wideEl) {
        // One of the row's own columns: the period unless the noise or the
        // event marker was hit.
        var hit = target.getAttribute('data-field');
        store.set({ anchor: null, row: Number(wideEl.getAttribute('data-row')), channel: 0, field: hit === 'noise' || hit === 'event' ? hit : 'period' });
        return;
      }
      var cellEl = target.closest ? target.closest('.tracker-cell') : null;
      if (!cellEl) return;
      // The part clicked; a click between parts goes to the note.
      var field = target.getAttribute('data-field') || 'note';
      if (model.TYPED.indexOf(field) === -1) field = 'note';
      var state = store.state;
      var at = { row: Number(cellEl.getAttribute('data-row')), channel: Number(cellEl.getAttribute('data-channel')) };
      // A press inside the chosen block may be the start of moving it (1.2): what it is
      // is known when the pointer leaves the cell, or is let go there.
      // A right click inside the chosen block keeps it: its menu acts on the block (Play the choice).
      if (event.button === 2 && insideBlock(at)) return;
      // Alt+click takes what the note is made with for the notes to come (interaction.md 1.10):
      // its sound, its volume and its effect.
      if (event.button === 0 && event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
        var held = gridPattern(store).channels[at.channel][at.row];
        var heldInst = held ? App.core.cellInstrument(store.state.song, held) : undefined;
        if (held && typeof held.note === 'number' && heldInst !== undefined) {
          event.preventDefault();
          store.set({ instrument: heldInst, picked: { sample: heldInst, volume: held.volume, effects: held.effects && held.effects.length ? JSON.parse(JSON.stringify(held.effects)) : null } });
          return;
        }
      }
      if (event.button === 0 && !event.shiftKey && !event.altKey && insideBlock(at)) {
        blockPress = { at: at, field: field, ctrl: event.ctrlKey || event.metaKey, x: event.clientX, y: event.clientY };
        return;
      }
      var widen = event.shiftKey || event.ctrlKey || event.metaKey || ui.interact.chooseOn();
      store.set({
        anchor: widen ? (state.anchor || { row: state.row, channel: state.channel }) : null,
        row: at.row, channel: at.channel, field: field
      });
      if (event.button === 0 && !widen) pressedAt = at;
      // A click starts the effect again at its number, even on the same cell.
      effectPlace = 0;
      showPlace();
    });

    // Hidden in Simple view the grid draws nothing (UIX-036: Simple is Pro with less on show, so
    // the grid stays built): a change it would draw is only noted, and the grid is drawn once,
    // from the song as it is then, when Pro is next shown. DRAWN: what the grid draws from.
    var DRAWN = ['song', 'proLayout', 'gridOrder', 'position', 'radix', 'noteNames', 'envPeriod', 'columns', 'channel', 'layoutClass', 'field',
      'listening', 'partListening', 'virtualListening', 'row', 'anchor', 'playRow', 'playPosition'];
    var missed = false;
    store.subscribe(function (state, changed, what) {
      if (state.view !== 'pro') {
        if (!missed) missed = changed.some(function (k) { return DRAWN.indexOf(k) !== -1; });
        return;
      }
      if (missed) { missed = false; effectPlace = 0; render(); return; }
      var song = changed.indexOf('song') !== -1;
      // One cell changed: redraw that cell if its pattern is on screen.
      // Anything wider, or another pattern coming on screen: draw again.
      var oneCell = song && !!what && typeof what.row === 'number' && typeof what.channel === 'number';
      if (changed.indexOf('proLayout') !== -1 || changed.indexOf('gridOrder') !== -1) { render(); return; }
      if (changed.indexOf('position') !== -1 || (song && !oneCell) || changed.indexOf('radix') !== -1 || changed.indexOf('noteNames') !== -1 || changed.indexOf('envPeriod') !== -1) { render(); return; }
      // A block of parts is drawn from its plan: any change there draws it again.
      if (oneCell && drawnView && what.pattern === store.patternIndex()) { render(); return; }
      if (oneCell && what.pattern === store.patternIndex() && rows[what.row]) {
        fillCell(rows[what.row].cells[what.channel], gridPattern(store).channels[what.channel][what.row]);
        fillWide(rows[what.row].wide, gridPattern(store), what.row);
      }
      // The room bars show what is there after every change (UIX-024); a
      // song-wide edit's room, kept while it was written, once it is whole.
      if (changed.indexOf('settled') !== -1 && roomStale(store)) {
        var shownPattern = gridPattern(store);
        if (shownPattern.columns && shownPattern.columns.some(function (c) { return c.virtual; })) { render(); return; }
        newHead();
      }
      if (oneCell) newHead();
      if (changed.indexOf('columns') !== -1) showColumns();
      if (changed.indexOf('channel') !== -1 || changed.indexOf('layoutClass') !== -1 || changed.indexOf('field') !== -1) showOneChannel();
      if (changed.indexOf('listening') !== -1 || changed.indexOf('partListening') !== -1 || changed.indexOf('virtualListening') !== -1) showListening();
      if (changed.indexOf('row') !== -1 || changed.indexOf('channel') !== -1 || changed.indexOf('field') !== -1) { effectPlace = 0; showCursor(true); }
      if (changed.indexOf('anchor') !== -1 || changed.indexOf('row') !== -1 || changed.indexOf('channel') !== -1) showBlock();
      if (changed.indexOf('playRow') !== -1 || changed.indexOf('playPosition') !== -1) showPlayhead(true);
    });

    // The heads again, with their room bars.
    function newHead() {
      var oldHead = grid.querySelector('.tracker-head');
      if (oldHead) { listenButtons = []; columnButtons = []; grid.replaceChild(head(store.state.song, gridPattern(store)), oldHead); }
    }

    render();
    return grid;
  }

  ui.transposeChosen = transposeChosen;
  ui.fadeChosen = fadeChosen;
  ui.swapChosen = swapChosen;
  ui.shiftRow = shiftRow;
  ui.interpolateChosen = interpolateChosen;
  ui.copyChosen = copyChosen;
  ui.cutChosen = cutChosen;
  ui.pasteAtCursor = pasteAtCursor;
  ui.createTracker = createTracker;
  // For the inspector and the touch grid, which name cells as the grid does.
  ui.gridPattern = gridPattern;
  ui.gridCuts = gridCuts;
  ui.gridCellWhat = cellWhat;
  ui.gridEdit = inView;
  ui.gridName = gridName;
  ui.gridRoom = gridRoom;
  ui.gridVirtualWhy = function (store, r) {
    var room = gridRoom(store);
    return room && room.rows[r] ? virtualWhyOf(store.state.song, room, r) : '';
  };
  ui.gridVirtualRefusal = virtualRefusal;
  ui.gridRealChannel = realChannel;
  ui.gridTypeOver = typeOver;
})();
