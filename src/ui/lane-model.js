// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro lane view's workings (board desktop-06-arrange; docs/design/four-parts.md 3 and 4;
// docs/design/planner-rules.md): for each position of the song, what the whole-song planner makes of
// it (which parts play, how much of each is heard, how much free space is left for the fourth part),
// and the planner's ways to make room with their switches (song.planner.ways).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var PARTS = ['tune', 'chords', 'bass', 'drums'];
  // The default part order (four-parts.md 4, planner-rules.md 1): the Tune, the Bass and the Drums are
  // placed first; the Chords are fitted around them and give way. Simple view keeps it; Pro view may
  // keep another in the song (song.planner.order).
  var ORDER = core.PART_ORDER.slice();
  var LETTER_LIST = ['A', 'B', 'C', 'D'];

  // The letter each part is drawn with (board desktop-06-arrange) in the default order: the three main
  // parts A, B and C, the virtual fourth D.
  var LETTERS = { tune: 'A', bass: 'B', drums: 'C', chords: 'D' };
  // Bars in the small activity graph of a pattern box.
  var ACTIVITY = 8;

  function copy(v) { return JSON.parse(JSON.stringify(v)); }

  // The song's part order, and the letters and the fourth part that follow from it.
  function orderOf(song) {
    var o = song.planner && song.planner.order;
    return o && !core.plannerOrderError(o) ? o.slice() : ORDER.slice();
  }
  function lettersOf(song) {
    var out = {};
    orderOf(song).forEach(function (p, i) { out[p] = LETTER_LIST[i]; });
    return out;
  }
  function fourthOf(song) { return orderOf(song)[3]; }

  // The planner field with `key` set to `value` (or removed when null); the field goes when empty.
  function setPlanner(song, key, value) {
    var pl = copy(song.planner || {});
    if (value === null) delete pl[key]; else pl[key] = value;
    if (Object.keys(pl).length) song.planner = pl; else delete song.planner;
  }

  // Moves `part` to place `to` (0 to 3) in the order; the song keeps the order only while it differs
  // from the default. False when nothing changes.
  function movePart(song, part, to) {
    var o = orderOf(song);
    var from = o.indexOf(part);
    if (from < 0 || !(to >= 0 && to < o.length) || Math.floor(to) !== to || from === to) return false;
    o.splice(from, 1);
    o.splice(to, 0, part);
    setPlanner(song, 'order', o.join() === ORDER.join() ? null : o);
    return true;
  }

  function heardOn(lanes, part, from, to) {
    var n = 0;
    for (var f = from; f < to && f < lanes.length; f++) {
      if (lanes[f].some(function (l) { return l && l.split('+').indexOf(part) !== -1; })) n++;
    }
    return n;
  }

  // One position: { position, pattern, name, parts, frames, part: { tune|chords|bass|drums: { notes,
  // written, heard } }, free, silenced }. heard is the share of the written frames the planner plays
  // on a channel (0 to 1); free is the share of frames in which a channel stands unused (null for a
  // block of cells, which the planner does not plan); silenced counts drum hits not heard at all.
  // How busy a part is across the block, in ACTIVITY bars: the notes that start in each stretch, the
  // busiest stretch being 1; all 0 when the part has nothing.
  function activity(starts, length) {
    var bars = [], max = 0, i;
    for (i = 0; i < ACTIVITY; i++) bars.push(0);
    starts.forEach(function (on) {
      var at = Math.min(ACTIVITY - 1, Math.max(0, Math.floor(on * ACTIVITY / Math.max(1, length))));
      bars[at]++;
      if (bars[at] > max) max = bars[at];
    });
    return max ? bars.map(function (v) { return v / max; }) : bars;
  }

  function entry(song, position) {
    var pattern = song.positions[position];
    var p = song.patterns[pattern];
    var out = { position: position, pattern: pattern, name: p.name || '', parts: !!p.parts, frames: 0, part: {}, free: null, silenced: 0 };
    if (!p.parts) return out;
    var input = core.blockPlan(song, pattern, core.songPace(song));
    var r = App.allocator.plan(input);
    out.frames = input.length;
    var free = 0;
    out.dropped = 0;
    for (var f = 0; f < r.lanes.length; f++) if (r.lanes[f].some(function (l) { return !l; })) free++;
    out.free = r.lanes.length ? free / r.lanes.length : 1;
    PARTS.forEach(function (part) {
      var written = 0, heard = 0, notes = 0, starts = [];
      if (part === 'drums') {
        (r.report.hits || []).forEach(function (h) { if (h) { notes++; written += h.sounding; heard += h.heard; } });
        out.silenced = (r.report.hits || []).filter(function (h) { return h && h.sounding > 0 && h.heard === 0; }).length;
        out.dropped += out.silenced;
        starts = (input.parts.drums ? input.parts.drums.hits : []).map(function (h) { return h.on; });
      } else {
        var src = input.parts[part];
        var list = !src ? [] : (part === 'chords' ? src.chords : src.notes);
        list.forEach(function (n) {
          var to = Math.min(n.off, input.length);
          notes++;
          written += Math.max(0, to - n.on);
          var got = heardOn(r.lanes, part, n.on, to);
          heard += got;
          starts.push(n.on);
          if (to > n.on && got === 0) out.dropped++;
        });
      }
      out.part[part] = { notes: notes, written: written, heard: written ? heard / written : 1, heardFrames: heard, activity: activity(starts, input.length) };
    });
    return out;
  }

  function positions(song) {
    return song.positions.map(function (_, i) { return entry(song, i); });
  }

  // The whole song: how much of the written fourth part (`part`, the Chords in the default order) is
  // placed, and how many notes; the notes and hits dropped, of all those that can be (the Chords, the
  // Drums and the fourth part).
  function totals(song) {
    var list = positions(song);
    var fourth = fourthOf(song);
    var mayDrop = ['chords', 'drums'].concat(fourth === 'chords' || fourth === 'drums' ? [] : [fourth]);
    var written = 0, heard = 0, notes = 0, silenced = 0, dropped = 0, all = 0, droppedAt = [];
    list.forEach(function (e) {
      if (!e.parts) return;
      dropped += e.dropped;
      mayDrop.forEach(function (p) { all += e.part[p].notes; });
      if (e.dropped) droppedAt.push(e.position);
      written += e.part[fourth].written;
      heard += e.part[fourth].heard * e.part[fourth].written;
      notes += e.part[fourth].notes;
      silenced += e.silenced;
    });
    return { part: fourth, positions: list.length, placed: written ? heard / written : 1, notes: notes, silenced: silenced, dropped: dropped, all: all, droppedAt: droppedAt };
  }

  // The ways that act on `part` (PLANNER_WAYS[].parts), in the planner's order: { id, piece, default, on,
  // group, own }. on: the part's own switch, else the song's, else the default; own: the part has its own.
  function partWays(song, part) {
    var pl = song.planner || {};
    var songWide = pl.ways || {};
    var mine = (pl.partWays && pl.partWays[part]) || {};
    var hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    return core.PLANNER_WAYS.filter(function (w) { return w.parts.indexOf(part) !== -1; }).map(function (w) {
      var base = hasOwn(songWide, w.id) ? songWide[w.id] : w.on;
      return { id: w.id, piece: w.piece, default: w.on, on: hasOwn(mine, w.id) ? mine[w.id] : base, group: w.on ? 'free' : 'kept-off', own: hasOwn(mine, w.id) };
    });
  }

  // Switches a way for one part; the song keeps the part's own switch only while it differs from the
  // song-wide one (or the default). False when the way does not act on that part.
  function setPartWay(song, part, id, on) {
    var def = core.PLANNER_WAYS.filter(function (w) { return w.id === id; })[0];
    if (!def || def.parts.indexOf(part) === -1) return false;
    var songWide = (song.planner && song.planner.ways) || {};
    var base = Object.prototype.hasOwnProperty.call(songWide, id) ? songWide[id] : def.on;
    var all = copy((song.planner && song.planner.partWays) || {});
    var mine = all[part] || {};
    if (on === base) delete mine[id]; else mine[id] = on;
    if (Object.keys(mine).length) all[part] = mine; else delete all[part];
    setPlanner(song, 'partWays', Object.keys(all).length ? all : null);
    return true;
  }

  // ---- mute and solo per part: a setting of the screen (state.partListening), never of the song

  var NO_PART_LISTENING = Object.freeze({ mute: Object.freeze([]), solo: Object.freeze([]), giveRoom: false });

  // kind: 'mute' or 'solo' with a part, or 'giveRoom'. -> a new setting with that one button turned over.
  function toggleListen(l, kind, part) {
    var next = { mute: l.mute.slice(), solo: l.solo.slice(), giveRoom: l.giveRoom };
    if (kind === 'giveRoom') { next.giveRoom = !l.giveRoom; return next; }
    var list = next[kind];
    var at = list.indexOf(part);
    if (at === -1) list.push(part); else list.splice(at, 1);
    return next;
  }

  // Whether a part is heard under a setting: with any solo, only the soloed; then not if muted.
  function heard(l, part) {
    if (l.solo.length && l.solo.indexOf(part) === -1) return false;
    return l.mute.indexOf(part) === -1;
  }

  // The planner's ways in its order: { id, on, default, group }. 'free' are the ways of
  // planner-rules.md section 2 (on unless switched off); 'kept-off' are section 4's (off unless a
  // song switches them on, each with the mark it got).
  function ways(song) {
    var own = (song.planner && song.planner.ways) || {};
    return core.PLANNER_WAYS.map(function (w) {
      return { id: w.id, piece: w.piece, default: w.on, on: Object.prototype.hasOwnProperty.call(own, w.id) ? own[w.id] : w.on, group: w.on ? 'free' : 'kept-off' };
    });
  }

  // Switches a way on the song given; the song keeps only the switches that differ from the default.
  function setWay(song, id, on) {
    var def = core.PLANNER_WAYS.filter(function (w) { return w.id === id; })[0];
    if (!def) return false;
    var own = copy((song.planner && song.planner.ways) || {});
    if (on === def.on) delete own[id]; else own[id] = on;
    setPlanner(song, 'ways', Object.keys(own).length ? own : null);
    return true;
  }

  // The sections row: every position in a stretch, the stretches the song names (song.sections) and the
  // open ones between them. -> [{ from, to, name|null }]
  function sectionRow(song) {
    var out = [], at = 0;
    var list = (song.sections || []).slice().sort(function (a, b) { return a.from - b.from; });
    // The stretch from..to with no section of its own shows the blocks' names: a run of
    // positions playing one pattern is one entry, named as the pattern is, or null.
    function gap(from, to) {
      var i = from;
      while (i <= to) {
        var p = song.positions[i], j = i;
        while (j + 1 <= to && song.positions[j + 1] === p) j++;
        var pat = song.patterns[p];
        var name = pat && pat.name ? pat.name : null, last = out[out.length - 1];
        if (name === null && last && last.name === null && last.to === i - 1) last.to = j;
        else out.push({ from: i, to: j, name: name });
        i = j + 1;
      }
    }
    list.forEach(function (sec) {
      if (sec.from < at) return;
      if (sec.from > at) gap(at, sec.from - 1);
      out.push({ from: sec.from, to: sec.to, name: sec.name });
      at = sec.to + 1;
    });
    if (at < song.positions.length) gap(at, song.positions.length - 1);
    return out;
  }

  // A section from `position` to the end of its block (the positions that play the same pattern in a
  // row). False when the position is in a section already.
  function addSection(song, position, name) {
    if (position < 0 || position >= song.positions.length) return false;
    var list = song.sections || [];
    if (list.some(function (sec) { return position >= sec.from && position <= sec.to; })) return false;
    var to = position;
    while (to + 1 < song.positions.length && song.positions[to + 1] === song.positions[position] &&
      !list.some(function (sec) { return sec.from === to + 1; })) to++;
    song.sections = list.concat([{ name: name, from: position, to: to }]);
    return true;
  }

  // A pattern of its own for `position` when another position plays the same one. False when it has one.
  function makeUnique(song, position) {
    var pattern = song.positions[position];
    if (pattern === undefined || song.positions.filter(function (p) { return p === pattern; }).length < 2) return false;
    var made = copy(song.patterns[pattern]);
    App.core.labels.ownBlock(song, made);
    song.patterns.push(made);
    song.positions[position] = song.patterns.length - 1;
    return true;
  }

  ui.laneModel = {
    PARTS: PARTS, ORDER: ORDER, LETTERS: LETTERS, ACTIVITY: ACTIVITY, sectionRow: sectionRow, addSection: addSection, makeUnique: makeUnique,
    positions: positions, entry: entry, totals: totals, ways: ways, setWay: setWay,
    orderOf: orderOf, lettersOf: lettersOf, fourthOf: fourthOf, movePart: movePart, partWays: partWays, setPartWay: setPartWay,
    NO_PART_LISTENING: NO_PART_LISTENING, toggleListen: toggleListen, heard: heard
  };
})();
