// SPDX-License-Identifier: GPL-3.0-or-later
// What is playing at a row (EDT-025): the state every channel and the chip
// carry when the song reaches a row, read from the sequencer itself, so it
// is what Play from here starts with and what the whole song has there. Used
// for the Pro readout "What is playing here" and for the sound of a note
// typed (or clicked) in the middle of a song, which starts from the same
// state (core.noteStart, core.paceAt).
//
// The song is played once through the sequencer with its `watch` hook (the
// frames are not kept); each row's state is kept with the row each setting
// was last named on. A row is read the way the song first reaches it, as
// Play from here does. The result is kept for the song object, so the cursor
// moving costs nothing; a changed song is a new object and is read again.
//
// Pure: no page, no sound.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // A row's place as one number: positions up to 255, rows up to 511.
  function key(position, row) { return position * 512 + row; }
  function place(k) { return { position: Math.floor(k / 512), row: k % 512 }; }

  // The settings a place can be named on; one slot for each on a channel.
  var CHANNEL_ORIGINS = ['note', 'sample', 'ornament', 'volume', 'glide', 'buzz', 'onOff'];
  var CHIP_ORIGINS = ['speed', 'noise', 'buzz'];

  function newOrigins(count) {
    var channels = [];
    for (var c = 0; c < count; c++) {
      var o = { volumeWas: null };
      CHANNEL_ORIGINS.forEach(function (name) { o[name] = key(0, 0); });
      channels.push(o);
    }
    var chip = {};
    CHIP_ORIGINS.forEach(function (name) { chip[name] = key(0, 0); });
    return { channels: channels, chip: chip };
  }
  function copyOrigins(o) {
    return {
      channels: o.channels.map(function (x) { return Object.assign({}, x, { volumeWas: x.volumeWas ? { value: x.volumeWas.value, at: x.volumeWas.at } : null }); }),
      chip: Object.assign({}, o.chip)
    };
  }

  var cache = typeof WeakMap === 'function' ? new WeakMap() : null;

  // The most rows kept: past it a song has no readout (a guard on memory, not
  // a limit a real song meets: 255 positions of 64 rows are 16,320 rows).
  var MOST_ROWS = 40000;

  // -> { rows: { key -> { state, speed, origins } }, blocks: { position -> pace },
  //      count, at(position, row) } for the song, or null if it cannot be played.
  function traceOf(song) {
    if (cache && cache.has(song)) return cache.get(song);
    var count = core.songChips.channelCount(song);
    var rows = {};
    var blocks = {};
    var origins = newOrigins(count);
    var asks = [];
    var kept = 0;
    // The volume each channel had after the row before, for "was".
    var lastVolume = [];
    for (var v = 0; v < count; v++) lastVolume.push(15);
    function watch(kind, info) {
      if (kind === 'block') {
        // A block played again (the loop) keeps what its first visit made.
        if (blocks[info.position] === undefined) blocks[info.position] = info.pace;
        return;
      }
      var here = key(info.position, info.row);
      var pattern = song.patterns[info.pattern];
      var cells = [];
      for (var c = 0; c < count; c++) cells.push(pattern && core.songChips.cellsOfChannel(pattern, c) ? core.songChips.cellsOfChannel(pattern, c)[info.row] || null : null);
      var speedNamed = false;
      cells.forEach(function (cell, c) {
        var o = origins.channels[c];
        if (cell) {
          if (cell.note !== undefined) o.note = here;
          if (core.cellInstrument(song, cell) !== undefined) o.sample = here;
          if (cell.ornament !== undefined) o.ornament = here;
          if (cell.volume !== undefined) {
            o.volumeWas = { value: lastVolume[c], at: o.volume };
            o.volume = here;
          }
          if (cell.noise !== undefined) origins.chip.noise = here;
          (cell.effects || []).forEach(function (fx) {
            if (fx.type === 'slide' || fx.type === 'portamento') o.glide = here;
            else if (fx.type === 'onOff') o.onOff = here;
            else if (fx.type === 'speed') speedNamed = true;
          });
        }
      });
      if (speedNamed) origins.chip.speed = here;
      // The buzz is named by a cell or by the instrument of a note: either
      // way the channel's last ask is a new object.
      var chips = info.chips;
      for (var i = 0; i < chips.length; i++) {
        for (var k = 0; k < core.songChips.CHANNELS; k++) {
          var idx = core.songChips.indexOf(i, k);
          var ch = chips[i].channels[k];
          var cell2 = cells[idx];
          if (asks[idx] !== ch.envelopeAsk || (cell2 && cell2.envelope === 'off')) {
            asks[idx] = ch.envelopeAsk;
            origins.channels[idx].buzz = here;
            origins.chip.buzz = here;
          }
          lastVolume[idx] = ch.volume;
        }
      }
      if (rows[here] !== undefined || kept >= MOST_ROWS) return;
      kept += 1;
      var taken = core.chipState.take(chips, info.pace);
      rows[here] = { state: taken, speed: info.speed, origins: copyOrigins(origins) };
    }
    try {
      core.sequenceSong(song, { watch: watch });
    } catch {
      if (cache) cache.set(song, null);
      return null;
    }
    var trace = {
      rows: rows,
      blocks: blocks,
      count: count,
      at: function (position, row) { return rows[key(position, row)] || null; }
    };
    if (cache) cache.set(song, trace);
    return trace;
  }

  // A taken state copied, so a row's own is never changed.
  function copyFields(from) {
    var out = {};
    Object.keys(from).forEach(function (k) {
      var v = from[k];
      out[k] = Array.isArray(v) ? v.slice() : v && typeof v === 'object' ? Object.assign({}, v) : v;
    });
    return out;
  }
  function cloneState(taken) {
    return {
      pace: taken.pace,
      chips: taken.chips.map(function (chip) {
        var out = copyFields(chip);
        out.channels = chip.channels.map(copyFields);
        return out;
      })
    };
  }

  // What is playing at a row of a position: { state, speed, origins } or null
  // if the song never reaches the row (or cannot be played).
  //   state: core.chipState.take of the chips as the row's line was read:
  //     { pace, chips: [{ baseNoise, envelopePeriod, ..., channels: [...] }] }
  //   origins: { channels: [{ note, sample, ornament, volume, glide, buzz,
  //     onOff (a place as core.placeOf reads it), volumeWas }], chip: { speed, noise, buzz } }
  function stateAt(song, position, row) {
    var t = traceOf(song);
    return t ? t.at(position, row) : null;
  }

  // The speed in force when a block starts, as a pace the sequencer takes in
  // options.start, or null.
  function paceAt(song, position) {
    var t = traceOf(song);
    return t && t.blocks[position] !== undefined ? t.blocks[position] : null;
  }

  // The state a note typed at a row starts from (a sequencer `start`): the
  // song's own state at the row, with every channel but `channel` silent, and
  // a row long enough to hear the note in. cell: the note's cell; whether it
  // is already in the song at that row is read: when it is, the row's state
  // has it; when it is not (edit mode off, a key tried), it starts on top of
  // the state as the row's own line left it. -> { start, cell } or null,
  // where cell is the cell still to give the one-row song (null when the
  // row's state has it).
  function noteStart(song, position, row, channel, cell, frames) {
    var rec = stateAt(song, position, row);
    if (!rec) return null;
    var state = cloneState(rec.state);
    state.chips.forEach(function (chip, ci) {
      chip.channels.forEach(function (ch, k) {
        if (core.songChips.indexOf(ci, k) === channel) return;
        ch.sounding = false;
        ch.onOffCounter = 0;
        ch.moveNote = null;
        ch.moveBuzz = null;
      });
    });
    state.pace = { speeds: [frames], at: 0 };
    // The song's own cell at that place.
    var pattern = song.patterns[song.positions[position]];
    var own = pattern && core.songChips.cellsOfChannel(pattern, channel) ? core.songChips.cellsOfChannel(pattern, channel)[row] || null : null;
    var same = own && cell && JSON.stringify(own) === JSON.stringify(cell);
    return { start: state, cell: same ? null : cell };
  }

  core.placeOf = place;
  core.placeKey = key;
  core.stateAt = stateAt;
  core.paceAt = paceAt;
  core.noteStart = noteStart;
})();
