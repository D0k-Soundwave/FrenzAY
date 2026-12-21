// SPDX-License-Identifier: GPL-3.0-or-later
// The Song stage's workings (Simple slice 6, board desktop-21;
// docs/design/simple-mode.md 2.3; help text N.5). The row of named blocks
// is the song order read as blocks: a pattern played several times in a
// row is one block that "plays twice". Moving a block, setting how many
// times it plays, copying it, adding one and taking one out all rebuild the
// order from the blocks, so the place the song repeats from stays with its
// block and the song's sections follow their positions.
//
// Pure: no page. Each change works on the song given (the store's edit
// hands it the song) and returns whether it changed anything.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var PARTS = ['tune', 'chords', 'bass', 'drums'];
  // The most positions an order holds: PT3's 255 (pt3-spec.md section 10),
  // the smallest of the formats the song exports to, so the row never
  // makes a song longer than every export can hold.
  var MOST_POSITIONS = App.core.PT3_LIMITS.positions;

  function copy(v) { return JSON.parse(JSON.stringify(v)); }

  // The blocks of the song, left to right.
  // -> [{ pattern, start, count, name }]: start is the first position,
  //    count how many times in a row the block plays, name the pattern's
  //    name or null. Two blocks of one pattern side by side are two blocks
  //    where song.blockStarts marks the second (App.core.isBlockStart).
  function blocks(song) {
    var out = [];
    song.positions.forEach(function (p, i) {
      var last = out[out.length - 1];
      if (last && !App.core.isBlockStart(song, i)) { last.count += 1; return; }
      var name = song.patterns[p] && song.patterns[p].name;
      out.push({ pattern: p, start: i, count: 1, name: name ? name : null });
    });
    return out;
  }

  // The block's name as the row shows it: its own, or "Block n" counting
  // patterns from 1 (simple-build-plan.md 5).
  function blockName(song, block) {
    return block.name || ui.t('simple.block-default', { n: App.core.blockNumber(song, block.pattern) });
  }

  function playsWords(n) {
    if (n === 1) return ui.t('simple.block.once');
    if (n === 2) return ui.t('simple.block.twice');
    return ui.t('simple.block.times', { n: n });
  }

  // The block that position `position` is in.
  function blockAt(song, position) {
    var list = blocks(song);
    for (var i = 0; i < list.length; i++) {
      if (position < list[i].start + list[i].count) return i;
    }
    return list.length - 1;
  }

  // ---- rebuilding the order from blocks

  // The song's blocks as entries that remember the positions they came
  // from, so the loop and the sections can follow them.
  function entries(song) {
    return blocks(song).map(function (b) {
      var from = [];
      for (var i = 0; i < b.count; i++) from.push(b.start + i);
      return { pattern: b.pattern, from: from };
    });
  }

  // Writes the order from `list` (entries; from[] holds the old position
  // each new one came from, or -1 for a new one). The loop stays on the
  // position it was on, or the start of its block if that position went,
  // or the start of the song if the block went. Sections whose positions
  // are all still there, in one piece, keep them; others are let go.
  function rebuild(song, list) {
    var oldLoop = song.loopPosition;
    var loopBlock = -1;
    var positions = [];
    var newOf = {};      // old position -> new position
    var startOf = [];    // entry -> its first new position
    list.forEach(function (e, ei) {
      startOf[ei] = positions.length;
      e.from.forEach(function (old) {
        if (old >= 0) newOf[old] = positions.length;
        positions.push(e.pattern);
      });
      if (e.loop) loopBlock = ei;
    });
    var loop = newOf[oldLoop];
    if (loop === undefined) loop = loopBlock >= 0 ? startOf[loopBlock] : 0;
    if (Array.isArray(song.sections)) {
      song.sections = song.sections.filter(function (sec) {
        var at = [];
        for (var p = sec.from; p <= sec.to; p++) {
          if (newOf[p] === undefined) return false;
          at.push(newOf[p]);
        }
        var lo = Math.min.apply(null, at), hi = Math.max.apply(null, at);
        // In one piece: nothing from outside the section sits between.
        for (var q = lo; q <= hi; q++) {
          var inside = false;
          for (var k in newOf) if (newOf[k] === q) { inside = +k >= sec.from && +k <= sec.to; break; }
          if (!inside && !isNew(list, q)) return false;
        }
        sec.from = lo;
        sec.to = hi;
        return true;
      });
    }
    song.positions = positions;
    // A song with no loop point keeps none (core.playsOnce).
    if (oldLoop !== undefined) song.loopPosition = loop;
    // Each entry stays its own block: where it meets another of its pattern, its start is marked
    // (a drag moves the block dragged and changes nothing else; D0k, 5 December 2026).
    var marks = [];
    list.forEach(function (e, ei) {
      var at = startOf[ei];
      if (at > 0 && at < positions.length && positions[at - 1] === e.pattern) marks.push(at);
    });
    if (marks.length) song.blockStarts = marks; else delete song.blockStarts;
    // The loop's start row stays with its position; the loop end goes
    // with its block, to the song's end if the block went, or if it would
    // no longer come after the start (EXP-014).
    if (newOf[oldLoop] === undefined) delete song.loopRow;
    if (song.loopEnd) {
      var endAt = newOf[song.loopEnd.position];
      if (endAt === undefined) delete song.loopEnd;
      else {
        song.loopEnd.position = endAt;
        var row = song.loopRow || 0;
        var rows = song.patterns[positions[endAt]].rows;
        var endRow = song.loopEnd.row === null ? rows : song.loopEnd.row;
        if (endAt < loop || (endAt === loop && endRow <= row)) delete song.loopEnd;
        else if (endAt === positions.length - 1 && endRow >= rows) delete song.loopEnd;
      }
    }
  }
  // True if new position q was added (a repeat or a new block).
  function isNew(list, q) {
    var at = 0;
    for (var i = 0; i < list.length; i++) {
      for (var j = 0; j < list[i].from.length; j++) {
        if (at === q) return list[i].from[j] < 0;
        at += 1;
      }
    }
    return false;
  }
  // Marks the entry holding the loop, so it is kept with the block.
  function markLoop(song, list) {
    list.forEach(function (e) { if (e.from.indexOf(song.loopPosition) !== -1) e.loop = true; });
    return list;
  }
  function same(song, before) {
    return before.positions.join() === song.positions.join() && before.loop === song.loopPosition && before.end === JSON.stringify(song.loopEnd || null);
  }
  function snapshot(song) { return { positions: song.positions.slice(), loop: song.loopPosition, end: JSON.stringify(song.loopEnd || null) }; }

  // ---- the changes

  // Moves block `from` so it ends up at index `to` of the row.
  function move(song, from, to) {
    var list = markLoop(song, entries(song));
    if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return false;
    var before = snapshot(song);
    var e = list.splice(from, 1)[0];
    list.splice(to, 0, e);
    rebuild(song, list);
    return !same(song, before);
  }

  // The most times block `index` can play, the rest of the order kept.
  function mostPlays(song, index) {
    var b = blocks(song)[index];
    return MOST_POSITIONS - (song.positions.length - b.count);
  }

  // Block `index` plays `count` times in a row (1 at the least).
  function setPlays(song, index, count) {
    var list = markLoop(song, entries(song));
    var e = list[index];
    if (!e || count < 1) return false;
    count = Math.min(count, mostPlays(song, index));
    if (count === e.from.length) return false;
    if (count < e.from.length) e.from = e.from.slice(0, count);
    else while (e.from.length < count) e.from.push(-1);
    rebuild(song, list);
    return true;
  }

  function emptyPattern(like) {
    return {
      rows: like.rows,
      channels: App.core.songChips.cellsFrom(App.core.positionCells(like).map(function () { var l = []; for (var r = 0; r < like.rows; r++) l.push(null); return l; }))
    };
  }

  // A copy of block `index` that can be changed on its own, named `name`,
  // straight after the block, played once. -> the copy's index in the
  // row, or -1 when the order is full.
  function copyBlock(song, index, name) {
    var list = markLoop(song, entries(song));
    var e = list[index];
    if (!e || song.positions.length >= MOST_POSITIONS) return -1;
    var made = copy(song.patterns[e.pattern]);
    if (name) made.name = name; else delete made.name;
    App.core.labels.ownIds(song, made);
    song.patterns.push(made);
    list.splice(index + 1, 0, { pattern: song.patterns.length - 1, from: [-1] });
    rebuild(song, list);
    return index + 1;
  }

  // Blocks from the clipboard put in as new blocks before block `at` (the
  // row's length puts them at the end): items [{ pattern, count, name }],
  // each a copy that can be changed on its own (interaction.md 1.3).
  // -> `at`, or -1 when the order would be too long.
  function pasteBlocks(song, at, items) {
    var list = markLoop(song, entries(song));
    var n = 0;
    items.forEach(function (it) { n += it.count; });
    if (!items.length || song.positions.length + n > MOST_POSITIONS) return -1;
    var added = items.map(function (it) {
      var made = copy(it.pattern);
      if (it.name) made.name = it.name; else delete made.name;
      App.core.labels.ownIds(song, made);
      song.patterns.push(made);
      var from = [];
      for (var k = 0; k < it.count; k++) from.push(-1);
      return { pattern: song.patterns.length - 1, from: from };
    });
    var where = Math.max(0, Math.min(at, list.length));
    Array.prototype.splice.apply(list, [where, 0].concat(added));
    rebuild(song, list);
    return where;
  }

  // ---- the interaction standard's rules on blocks (interaction.md 1.2 to
  // 1.4), shared by every view that shows the song as blocks.

  // What the clipboard keeps of blocks `indices`: each a copy of its
  // pattern, how many times it plays and the name a copy of it takes
  // (nameOf(block)).
  function clipOfBlocks(song, indices, nameOf) {
    var list = blocks(song);
    return { blocks: indices.map(function (i) { var b = list[i]; return { pattern: copy(song.patterns[b.pattern]), count: b.count, name: nameOf(b) }; }) };
  }
  // Takes blocks `indices` out; the last block always stays.
  function removeBlocks(song, indices) {
    if (!indices.length || indices.length >= blocks(song).length) return false;
    var did = false;
    indices.slice().sort(function (a, b) { return b - a; }).forEach(function (i) { if (remove(song, i)) did = true; });
    return did;
  }
  // Blocks `indices` one place earlier (by -1) or later (by 1) together;
  // none moves if one would leave the row.
  function nudgeBlocks(song, indices, by) {
    var at = indices.slice().sort(function (a, b) { return a - b; });
    var n = blocks(song).length;
    if (!at.length || (by > 0 ? at[at.length - 1] + 1 >= n : at[0] - 1 < 0)) return false;
    (by > 0 ? at.slice().reverse() : at).forEach(function (i) { move(song, i, i + by); });
    return true;
  }
  // A copy of block `from` where a move of it to `to` would put it, the
  // block itself staying (Ctrl+drag). -> the copy's index, or -1.
  function copyBlockTo(song, from, to, name) {
    var at = copyBlock(song, from, name);
    if (at < 0) return -1;
    var final = to > from ? to + 1 : to;
    if (to === from) final = from + 1;
    if (final !== at) move(song, at, final);
    return final;
  }

  // ---- the order list's positions (interaction.md 1.2 to 1.4): each position
  // an item of its own, the loop, its end and the sections kept as `rebuild`
  // keeps them for blocks.

  function positionEntries(song) { return song.positions.map(function (p, i) { return { pattern: p, from: [i] }; }); }
  // Writes the order from one entry a position. A position that began a block of its
  // own pattern (song.blockStarts) still does where it meets that pattern again; two
  // positions of one pattern put side by side here are one block played twice.
  function rebuildPositions(song, list) {
    var wasStart = {};
    (song.blockStarts || []).forEach(function (i) { wasStart[i] = true; });
    rebuild(song, markLoop(song, list));
    var marks = [];
    list.forEach(function (e, i) { if (i > 0 && e.from[0] >= 0 && wasStart[e.from[0]] && list[i - 1].pattern === e.pattern) marks.push(i); });
    if (marks.length) song.blockStarts = marks; else delete song.blockStarts;
  }
  function sortedUnique(indices, n) {
    var out = [];
    indices.forEach(function (i) { if (i >= 0 && i < n && out.indexOf(i) === -1) out.push(i); });
    return out.sort(function (a, b) { return a - b; });
  }
  function run(from, to) { var out = []; for (var i = from; i < to; i++) out.push(i); return out; }

  // Positions `indices` moved together to place `to` of the order as it is (0 to the
  // order's length: before that position), or with `copying` new positions playing
  // the same patterns put there, the originals staying (Ctrl+drag).
  // -> the positions they now hold, or null when nothing changed or the order is full.
  function movePositions(song, indices, to, copying) {
    var list = positionEntries(song);
    var at = sortedUnique(indices, list.length);
    if (!at.length || (copying && song.positions.length + at.length > MOST_POSITIONS)) return null;
    var place = Math.max(0, Math.min(list.length, to));
    var moving = at.map(function (i) { return copying ? { pattern: list[i].pattern, from: [-1] } : list[i]; });
    var rest = copying ? list : list.filter(function (e, i) { return at.indexOf(i) === -1; });
    var where = copying ? place : place - at.filter(function (i) { return i < place; }).length;
    Array.prototype.splice.apply(rest, [where, 0].concat(moving));
    var before = snapshot(song);
    rebuildPositions(song, rest);
    if (!copying && same(song, before)) return null;
    return run(where, where + moving.length);
  }
  // New positions playing `patterns` (indices into the song) put in before place `at`.
  // -> the positions they hold, or null when the order would be too long.
  function insertPositions(song, at, patterns) {
    if (!patterns.length || song.positions.length + patterns.length > MOST_POSITIONS) return null;
    var list = positionEntries(song);
    var where = Math.max(0, Math.min(list.length, at));
    Array.prototype.splice.apply(list, [where, 0].concat(patterns.map(function (p) { return { pattern: p, from: [-1] }; })));
    rebuildPositions(song, list);
    return run(where, where + patterns.length);
  }
  // Blocks from the clipboard (from Song or the Timeline: pattern copies) put in before
  // place `at` as new patterns, each played its count of times. -> the positions, or null.
  function pastePositions(song, at, items) {
    var n = 0;
    items.forEach(function (it) { n += it.count || 1; });
    if (!items.length || song.positions.length + n > MOST_POSITIONS) return null;
    var made = [];
    items.forEach(function (it) {
      var p = copy(it.pattern);
      if (it.name) p.name = it.name; else delete p.name;
      song.patterns.push(p);
      for (var k = 0; k < (it.count || 1); k++) made.push(song.patterns.length - 1);
    });
    return insertPositions(song, at, made);
  }
  // Positions `indices` taken out of the order; one position always stays.
  function removePositions(song, indices) {
    var at = sortedUnique(indices, song.positions.length);
    if (!at.length || at.length >= song.positions.length) return false;
    rebuildPositions(song, positionEntries(song).filter(function (e, i) { return at.indexOf(i) === -1; }));
    return true;
  }
  // Position `index` plays a copy of its pattern that can be changed on its own
  // (section 2's "Make a separate copy"). -> true if made.
  function separatePosition(song, index, name) {
    if (index < 0 || index >= song.positions.length) return false;
    var made = copy(song.patterns[song.positions[index]]);
    if (name) made.name = name; else delete made.name;
    song.patterns.push(made);
    var list = positionEntries(song);
    list[index].pattern = song.patterns.length - 1;
    rebuildPositions(song, list);
    return true;
  }

  // A new empty block at the end, as long as the last block, played once.
  // -> its index in the row, or -1 when the order is full.
  function add(song) {
    if (song.positions.length >= MOST_POSITIONS) return -1;
    var list = markLoop(song, entries(song));
    var last = song.patterns[song.positions[song.positions.length - 1]];
    song.patterns.push(emptyPattern(last));
    list.push({ pattern: song.patterns.length - 1, from: [-1] });
    rebuild(song, list);
    return list.length - 1;
  }

  // Takes block `index` out of the row, every time it plays. A pattern no
  // longer in the order goes, and the others are renumbered. The last
  // block stays.
  function remove(song, index) {
    var list = markLoop(song, entries(song));
    if (list.length < 2 || !list[index]) return false;
    var gone = list.splice(index, 1)[0];
    rebuild(song, list);
    if (song.positions.indexOf(gone.pattern) === -1) {
      // A block with no name of its own shows its number; the ones after the
      // pattern going keep the number they showed, as their name. An imported
      // song's numbers count the order played (core.blockNumber), so they follow it.
      if (!song.importReport) song.patterns.forEach(function (p, i) { if (i > gone.pattern && !p.name) p.name = ui.t('simple.block-default', { n: i + 1 }); });
      song.patterns.splice(gone.pattern, 1);
      song.positions = song.positions.map(function (p) { return p > gone.pattern ? p - 1 : p; });
    }
    // Two blocks of one pattern that now meet stay two blocks (rebuild
    // marks the second); positions are not renumbered, so the mark holds.
    return true;
  }

  // The block the song goes back to after its end.
  // A song with no loop point reads its first block (core.loopOf).
  function repeatsFrom(song) { return blockAt(song, App.core.loopOf(song).start.position); }

  // The song goes back to the start of block `index`.
  function setRepeatsFrom(song, index) {
    var b = blocks(song)[index];
    if (!b || (song.loopPosition === b.start && !song.loopRow)) return false;
    return App.core.setLoopStart(song, b.start, 0).ok;
  }

  // The block the song's loop ends in (EXP-014): at its end when set on
  // a block edge, or inside it when set on the roll's ruler.
  function loopEndsAfter(song) { return blockAt(song, App.core.loopOf(song).end.position); }

  // The loop ends at the end of block `index` (its last time through).
  function setLoopEndsAfter(song, index) {
    var b = blocks(song)[index];
    if (!b) return false;
    var L = App.core.loopOf(song);
    var last = b.start + b.count - 1;
    if (L.end.position === last && L.end.row === song.patterns[song.positions[last]].rows) return false;
    return App.core.setLoopEnd(song, last, null).ok;
  }

  // Why the loop's start (kind 'start') or end ('end') cannot go to block
  // `index`'s edge, or null: 'end-before-start' (the end must come
  // after the start).
  function loopRefusal(song, kind, index) {
    var b = blocks(song)[index];
    if (!b) return null;
    var copy = { positions: song.positions, patterns: song.patterns, loopPosition: song.loopPosition, loopRow: song.loopRow, loopEnd: song.loopEnd };
    var r = kind === 'start' ? App.core.setLoopStart(copy, b.start, 0) : App.core.setLoopEnd(copy, b.start + b.count - 1, null);
    return r.ok ? null : r.why;
  }

  // ---- the parts

  // True if `part` has a note or a hit in pattern `patternIndex`.
  function partPlays(song, patternIndex, part) {
    var parts = song.patterns[patternIndex] && song.patterns[patternIndex].parts;
    return !!(parts && Array.isArray(parts[part]) && parts[part].length);
  }

  // ---- part bars (EDT-026): one part of one block, chosen on the Song stage, copied, pasted and cleared.
  // A pick: { part, block } (the block's number in blocks(song)). Drum hits go only into the drums; the notes of
  // the tune, chords and bass go into any of those three. Each call is one change (the stage makes it one undo step).
  function kindOfPart(part) { return part === 'drums' ? 'drums' : 'notes'; }
  function partsOfBlock(song, block) {
    var b = blocks(song)[block];
    var p = b ? song.patterns[b.pattern] : null;
    if (!p) return null;
    p.parts = p.parts || {};
    return p;
  }
  function copyPartBars(song, picks) {
    var list = picks.slice().sort(function (a, b) { return a.block - b.block || PARTS.indexOf(a.part) - PARTS.indexOf(b.part); });
    if (!list.length) return [];
    var first = list[0].block;
    return list.map(function (k) {
      var b = blocks(song)[k.block];
      var parts = b && song.patterns[b.pattern].parts;
      return { part: k.part, at: k.block - first, entries: JSON.parse(JSON.stringify((parts && parts[k.part]) || [])) };
    });
  }
  // The entries that fit a block of `rows` rows, cut short at its end.
  function fitEntries(entries, rows, samePart) {
    return entries.filter(function (n) { return n.row < rows; }).map(function (n) {
      var x = JSON.parse(JSON.stringify(n));
      if (typeof x.length === 'number') x.length = Math.max(1, Math.min(x.length, rows - x.row));
      if (!samePart) delete x.fill;
      return x;
    });
  }
  // One bar's part, or several of one part, go into the part chosen (D0k, 11 December 2026: a paste goes into the
  // chosen part); bars of several parts keep their own. Each bar goes to the block its place says, from the first
  // block chosen; one bar copied fills every bar chosen.
  function pastePartBars(song, targets, bars) {
    if (!targets.length || !bars || !bars.length) return false;
    var changed = false;
    function put(block, part, bar) {
      if (kindOfPart(part) !== kindOfPart(bar.part)) return;
      var p = partsOfBlock(song, block);
      if (!p) return;
      p.parts[part] = fitEntries(bar.entries, p.rows, part === bar.part);
      changed = true;
    }
    if (bars.length === 1) {
      targets.forEach(function (tg) { put(tg.block, tg.part, bars[0]); });
      return changed;
    }
    var onePart = bars.every(function (b) { return b.part === bars[0].part; });
    var from = Math.min.apply(null, targets.map(function (tg) { return tg.block; }));
    var into = targets.filter(function (tg) { return tg.block === from; })[0].part;
    bars.forEach(function (b) { put(from + b.at, onePart ? into : b.part, b); });
    return changed;
  }
  function clearPartBars(song, picks) {
    var changed = false;
    picks.forEach(function (k) {
      var p = partsOfBlock(song, k.block);
      if (p && Array.isArray(p.parts[k.part]) && p.parts[k.part].length) { p.parts[k.part] = []; changed = true; }
    });
    return changed;
  }

  // The part's sound by name: the one chosen, the part's own, or the kit.
  function partSound(song, part) {
    if (part === 'drums') return App.core.kitOf(song).name;
    return App.core.partSoundOf(song, part).name;
  }

  // ---- the words

  // "6 blocks · 2 minutes 41 seconds · repeats from Verse 1" (help text N.5).
  // seconds: how long the song plays, if already worked out.
  function summary(song, seconds) {
    var list = blocks(song);
    var from = list[repeatsFrom(song)];
    var length = ui.songLength(seconds === undefined ? App.core.playingSeconds(song) : seconds);
    var values = { n: list.length, length: length, block: blockName(song, from) };
    return ui.t(list.length === 1 ? 'simple.song-summary.one' : 'simple.song-summary', values);
  }

  // Seconds as m:ss, to the nearest second, for the This song panel.
  function clock(seconds) {
    var all = Math.round(seconds);
    var s = all % 60;
    return Math.floor(all / 60) + ':' + (s < 10 ? '0' : '') + s;
  }

  // The notes of a block for Make a sound from these (SND-029): the first part of the Tune, the Bass and
  // the Chords that has notes, as the chosen-notes list the box takes. -> { part, items } or null.
  function notesForSound(song, patternIndex) {
    var pat = song.patterns[patternIndex];
    var parts = pat && pat.parts;
    if (!parts) return null;
    var found = ['tune', 'bass', 'chords'].filter(function (name) { return (parts[name] || []).length > 0; })[0];
    if (!found) return null;
    return {
      part: found,
      items: parts[found].map(function (n) { return { note: n.note, row: n.row, length: n.length, level: n.loudness === undefined ? 15 : n.loudness, part: found }; })
    };
  }

  // Mute or Solo from the part bars' menu for the parts of the bars chosen (the Arrange stage's buttons, lane-model.js
  // toggleListen, for several parts at once): all of them turned on when any is off, all off when every one is on.
  // A setting of the screen (state.partListening), never of the song; the rest of the setting is kept.
  function toggleParts(l, kind, parts) {
    var next = {};
    Object.keys(l || {}).forEach(function (k) { next[k] = Array.isArray(l[k]) ? l[k].slice() : l[k]; });
    var list = (next[kind] || []).slice();
    var allOn = parts.length > 0 && parts.every(function (p) { return list.indexOf(p) !== -1; });
    if (allOn) list = list.filter(function (p) { return parts.indexOf(p) === -1; });
    else parts.forEach(function (p) { if (list.indexOf(p) === -1) list.push(p); });
    next[kind] = list;
    if (!next.mute) next.mute = [];
    if (!next.solo) next.solo = [];
    return next;
  }

  ui.songModel = {
    toggleParts: toggleParts,
    notesForSound: notesForSound,
    PARTS: PARTS,
    MOST_POSITIONS: MOST_POSITIONS,
    blocks: blocks,
    blockName: blockName,
    playsWords: playsWords,
    blockAt: blockAt,
    move: move,
    mostPlays: mostPlays,
    setPlays: setPlays,
    copy: copyBlock,
    pasteBlocks: pasteBlocks,
    clipOfBlocks: clipOfBlocks,
    removeBlocks: removeBlocks,
    nudgeBlocks: nudgeBlocks,
    copyBlockTo: copyBlockTo,
    movePositions: movePositions,
    insertPositions: insertPositions,
    pastePositions: pastePositions,
    removePositions: removePositions,
    separatePosition: separatePosition,
    add: add,
    remove: remove,
    repeatsFrom: repeatsFrom,
    setRepeatsFrom: setRepeatsFrom,
    loopEndsAfter: loopEndsAfter,
    setLoopEndsAfter: setLoopEndsAfter,
    loopRefusal: loopRefusal,
    partPlays: partPlays,
    copyPartBars: copyPartBars,
    pastePartBars: pastePartBars,
    clearPartBars: clearPartBars,
    partSound: partSound,
    summary: summary,
    clock: clock
  };
})();
