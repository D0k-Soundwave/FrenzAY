// SPDX-License-Identifier: GPL-3.0-or-later
// The Songs in this project screen's workings without a page (EDT-013,
// roadmap M4.25; boards desktop-69/70, tablet-48/49, phone-46/47; menus.md
// song.list; interaction.md sections 1 and 2): the project's songs as a
// list (song 0 and each of song.subsongs, subsongs.js), which one is open,
// and the changes the list makes: add, duplicate, rename, reorder, take
// out, paste, open, and the song set (one player for all, EXP-006).
// Pure: no page. Each change is one call, so the screen makes it one undo
// step (store.edit).
//
// The open song. The screen and every other view edit the project's own
// fields, song 0's place. To open another song, its fields and song 0's
// trade places inside the project (open()); the list's numbers stay the
// songs' own, the numbers a game starts a song by, so every list change
// here puts the songs back in their numbers, does its work, and trades the
// open song in again. canonical() gives the project with the songs in their
// numbers, for the song set and for a file saved while another song is open.
//
//   ui.songsModel.MOST, FIRST_PLACE
//   .count(song)                      -> songs in the project
//   .physical(open, c)                -> the place song c is kept in while song `open` is open
//   .canonical(song, open)            -> a project (a copy) with every song in its number
//   .wholeOf(song, open, c)           -> song c as a whole song (a copy)
//   .name(song, open, c)              -> its title, or "Song n"
//   .entries(song, open)              -> [{ index, name, bars, seconds, bpm, time, positions, speed, loop, open, first }]
//   .metaSimple(e), .metaPro(e)       -> the line under a song's name
//   .shared(song)                     -> [{ label, value, colour? }] rows of the panel (what every song shares)
//   .setCheck(song)                   -> { ok } or { ok: false, id } (why the set cannot be made)
//   .open(song, open, to)             -> to (the songs traded; song `to` is now the project's own)
//   .add(song, open)                  -> { changed, open, chosen }
//   .duplicate(song, open, indices)   -> { changed, open, chosen }
//   .clipOf(song, open, indices)      -> a list of songs' own fields, for Copy and Cut
//   .paste(song, open, clip, after)   -> { changed, open, chosen, full }
//   .rename(song, open, index, title) -> { changed, open, chosen }
//   .nudge(song, open, indices, by)   -> { changed, open, chosen }
//   .moveTo(song, open, indices, to)  -> { changed, open, chosen } (to: the place among the songs left)
//   .remove(song, open, indices)      -> { changed, open, chosen, last }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // A project holds at most this many songs (a song set's limit, subsongs.js).
  var MOST = 127;

  function copy(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function count(song) { return core.subsongCount(song); }

  // The song in place c (physical) of a project in which song `open` has been traded in.
  function physical(open, c) { return c === open ? 0 : c === 0 ? open : c; }

  // Trades the own fields of the songs in places i and j.
  function swapOwn(song, i, j) {
    if (i === j) return;
    var a = core.subsongOf(song, i), b = core.subsongOf(song, j);
    core.setSubsong(song, i, b);
    core.setSubsong(song, j, a);
  }

  function canonical(song, open) {
    var out = copy(song);
    swapOwn(out, 0, open);
    return out;
  }
  function wholeOf(song, open, c) { return core.subsongOf(song, physical(open, c)); }

  function name(song, open, c) {
    var title = wholeOf(song, open, c).title;
    return title && String(title).trim() ? String(title) : ui.t('songs.untitled', { n: c + 1 });
  }

  function barsOf(whole) {
    var beats = whole.timeSignature && whole.timeSignature.beats > 0 ? whole.timeSignature.beats : 4;
    var perBar = (whole.rowsPerBeat > 0 ? whole.rowsPerBeat : 4) * beats;
    var rows = 0;
    whole.positions.forEach(function (p) { rows += whole.patterns[p].rows; });
    return Math.max(1, Math.round(rows / perBar));
  }

  function two(n) { return (n < 10 ? '0' : '') + n; }

  // How long a song plays is worked out by sequencing it, so it is kept for the songs as they were (by their own
  // fields and the machine), not worked out again at every draw.
  var seconds = {};
  var kept = 0;
  function secondsOf(whole) {
    var key = JSON.stringify([core.SUBSONG_FIELDS.map(function (k) { return whole[k]; }), whole.target, whole.rowsPerBeat]);
    if (seconds[key] === undefined) {
      if (kept >= 512) { seconds = {}; kept = 0; }
      seconds[key] = core.playingSeconds(whole);
      kept += 1;
    }
    return seconds[key];
  }

  function entries(song, open) {
    var n = count(song);
    var out = [];
    for (var c = 0; c < n; c++) {
      var whole = wholeOf(song, open, c);
      var ts = whole.timeSignature || { beats: 4, unit: 4 };
      out.push({
        index: c, name: name(song, open, c), bars: barsOf(whole), seconds: secondsOf(whole),
        bpm: ui.tracker ? ui.tracker.tempo(whole) : Math.round(core.paceBpm(whole, core.songPace(whole))),
        time: ts.beats + '/' + ts.unit, positions: whole.positions.length, speed: whole.speed,
        loop: two(whole.loopPosition || 0), open: c === open, first: c === 0
      });
    }
    return out;
  }

  function length(seconds) { return ui.songModel.clock(seconds); }
  function metaSimple(e) {
    return ui.t(e.bars === 1 ? 'songs.meta-one' : 'songs.meta', { bars: e.bars, len: length(e.seconds), bpm: e.bpm, time: e.time });
  }
  function metaPro(e) {
    return ui.t(e.positions === 1 ? 'songs.meta-pro-one' : 'songs.meta-pro',
      { positions: e.positions, speed: e.speed, bpm: e.bpm, time: e.time, len: length(e.seconds), loop: e.loop });
  }

  // What every song shares (the panel): the project's parts' sounds, the effects and the chip.
  function shared(song) {
    var m = ui.songModel;
    var rows = m.PARTS.map(function (part) { return { part: part, label: ui.t('part.' + part), value: m.partSound(song, part) }; });
    rows.push({ label: ui.t('songs.shared-effects'), value: String((song.effects || []).length) });
    var t = song.target;
    var machine = ui.hasString('simple.machine.' + t.machine) ? ui.t('simple.machine.' + t.machine, null, 'simple') : ui.t('machine.' + t.machine);
    rows.push({ label: ui.t('simple.made-for'), value: machine, simple: true });
    rows.push({ label: ui.t('top.chip'), value: ui.t('top.chip.value', { chip: ui.t('chip.' + t.chipType[0]), machine: ui.t('machine.' + t.machine) }), pro: true });
    return rows;
  }

  // The song set needs two songs at least (formats.buildProjectSet).
  function setCheck(song) {
    return count(song) >= 2 ? { ok: true } : { ok: false, id: 'songs.set-one' };
  }

  // The own fields of every song, in their numbers.
  function ownList(song, open) {
    var out = [];
    for (var c = 0; c < count(song); c++) {
      var whole = wholeOf(song, open, c);
      var mine = {};
      core.SUBSONG_FIELDS.forEach(function (k) { if (whole[k] !== undefined) mine[k] = copy(whole[k]); });
      out.push(mine);
    }
    return out;
  }
  // Writes a list of songs' own fields back as the project's songs, in that order.
  function setList(song, list) {
    if (list.length > 1) song.subsongs = list.slice(1).map(copy); else delete song.subsongs;
    core.setSubsong(song, 0, list[0]);
  }

  // Runs a change with every song in its number; `open` follows the change.
  function inNumbers(song, open, fn) {
    swapOwn(song, 0, open);
    var r;
    try { r = fn(); } catch (e) { swapOwn(song, 0, open); throw e; }
    var now = r.open === undefined ? open : r.open;
    swapOwn(song, 0, now);
    r.open = now;
    return r;
  }

  function open(song, from, to) {
    if (typeof to !== 'number' || to < 0 || to >= count(song)) throw new RangeError('there is no song ' + to);
    swapOwn(song, 0, from);
    swapOwn(song, 0, to);
    return to;
  }

  var unchanged = function (o) { return { changed: false, open: o, chosen: [] }; };

  function add(song, o) {
    if (count(song) >= MOST) return { changed: false, open: o, chosen: [], full: true };
    return inNumbers(song, o, function () { var n = core.addSubsong(song, { title: '' }); return { changed: true, chosen: [n] }; });
  }

  function sorted(indices, n) {
    var seen = {};
    return indices.filter(function (i) { return Number.isInteger(i) && i >= 0 && i < n && !seen[i] && (seen[i] = true); }).sort(function (a, b) { return a - b; });
  }

  // Songs of the list put in at place `at` of the others, titles given.
  function inserted(song, o, items, at) {
    return inNumbers(song, o, function () {
      var list = ownList(song, 0);
      var room = MOST - list.length;
      if (room <= 0) return { changed: false, chosen: [], full: true };
      var put = items.slice(0, room).map(copy);
      Array.prototype.splice.apply(list, [at, 0].concat(put));
      var keep = o >= at ? o + put.length : o;
      setList(song, list);
      var chosen = [];
      put.forEach(function (x, k) { chosen.push(at + k); });
      return { changed: true, chosen: chosen, open: keep, full: put.length < items.length };
    });
  }

  function duplicate(song, o, indices) {
    var pick = sorted(indices, count(song));
    if (!pick.length) return unchanged(o);
    var own = ownList(song, o);
    var items = pick.map(function (i) {
      var x = copy(own[i]);
      var title = x.title && String(x.title).trim() ? String(x.title) : ui.t('songs.untitled', { n: i + 1 });
      x.title = ui.t('songs.copy-name', { name: title });
      return x;
    });
    return inserted(song, o, items, pick[pick.length - 1] + 1);
  }

  function clipOf(song, o, indices) {
    var pick = sorted(indices, count(song));
    var own = ownList(song, o);
    return pick.map(function (i) { return copy(own[i]); });
  }

  function paste(song, o, clip, after) {
    if (!Array.isArray(clip) || !clip.length) return unchanged(o);
    var at = typeof after === 'number' ? Math.min(count(song), after + 1) : count(song);
    return inserted(song, o, clip, at);
  }

  function rename(song, o, index, title) {
    if (!Number.isInteger(index) || index < 0 || index >= count(song)) return unchanged(o);
    var text = String(title === undefined ? '' : title).replace(/\s+/g, ' ').trim();
    var now = wholeOf(song, o, index).title || '';
    if (text === now) return { changed: false, open: o, chosen: [index] };
    return inNumbers(song, o, function () {
      if (index === 0) { if (text) song.title = text; else delete song.title; } else song.subsongs[index - 1].title = text;
      return { changed: true, chosen: [index] };
    });
  }

  // Writes the songs in a new order (order[k] = the song now at k), keeping the open song open.
  function reordered(song, o, order, pick) {
    return inNumbers(song, o, function () {
      var own = ownList(song, 0);
      setList(song, order.map(function (c) { return own[c]; }));
      return { changed: true, open: order.indexOf(o), chosen: pick.map(function (c) { return order.indexOf(c); }) };
    });
  }
  var inOrder = function (order) { return order.every(function (v, k) { return v === k; }); };

  // Where the songs go: the chosen ones, kept in their order, put in at `to` of the songs left.
  function moveTo(song, o, indices, to) {
    var n = count(song);
    var pick = sorted(indices, n);
    if (!pick.length) return unchanged(o);
    var rest = [];
    for (var i = 0; i < n; i++) if (pick.indexOf(i) === -1) rest.push(i);
    var at = Math.max(0, Math.min(rest.length, to));
    var order = rest.slice(0, at).concat(pick, rest.slice(at));
    if (inOrder(order)) return { changed: false, open: o, chosen: pick };
    return reordered(song, o, order, pick);
  }

  // Each chosen song one place up (by -1) or down (+1); nothing moves when one is at the end it would leave.
  function nudge(song, o, indices, by) {
    var n = count(song);
    var pick = sorted(indices, n);
    if (!pick.length || (by !== 1 && by !== -1)) return unchanged(o);
    if (by < 0 && pick[0] === 0) return { changed: false, open: o, chosen: pick };
    if (by > 0 && pick[pick.length - 1] === n - 1) return { changed: false, open: o, chosen: pick };
    var order = [];
    for (var i = 0; i < n; i++) order.push(i);
    var chosen = function (c) { return pick.indexOf(c) !== -1; };
    if (by > 0) { for (var k = n - 2; k >= 0; k--) if (chosen(order[k]) && !chosen(order[k + 1])) { var a = order[k]; order[k] = order[k + 1]; order[k + 1] = a; } }
    else { for (var j = 1; j < n; j++) if (chosen(order[j]) && !chosen(order[j - 1])) { var b = order[j]; order[j] = order[j - 1]; order[j - 1] = b; } }
    return reordered(song, o, order, pick);
  }

  function remove(song, o, indices) {
    var n = count(song);
    var pick = sorted(indices, n);
    if (!pick.length) return unchanged(o);
    if (pick.length >= n) return { changed: false, open: o, chosen: pick, last: true };
    return inNumbers(song, o, function () {
      var own = ownList(song, 0);
      var left = [];
      own.forEach(function (x, i) { if (pick.indexOf(i) === -1) left.push(x); });
      setList(song, left);
      // The open song, if it went, passes to the one now in its place (or the last).
      var gone = pick.indexOf(o) !== -1;
      var before = pick.filter(function (i) { return i < o; }).length;
      var now = gone ? Math.min(o - before, left.length - 1) : o - before;
      return { changed: true, open: now, chosen: [Math.min(pick[0] - 0, left.length - 1)] };
    });
  }

  ui.songsModel = {
    MOST: MOST, count: count, physical: physical, canonical: canonical, wholeOf: wholeOf, name: name, entries: entries,
    metaSimple: metaSimple, metaPro: metaPro, shared: shared, setCheck: setCheck, open: open, add: add, duplicate: duplicate,
    clipOf: clipOf, paste: paste, rename: rename, nudge: nudge, moveTo: moveTo, remove: remove
  };
})();
