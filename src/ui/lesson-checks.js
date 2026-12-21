// SPDX-License-Identifier: GPL-3.0-or-later
// The lessons' checks (BGN-015, docs/design/lessons.md sections 3 to 5):
// how each step of a lesson is known to be done. Pure: a check reads the
// song (and, where named, a flag) and gives { done, have, need }. Every
// count is worked out afresh from the song against a copy taken when the
// step began, so it counts up as the person works and back down on Undo.
//
// A check is { kind, ...its settings }. What it reads, `at`:
//   { song, block (the block on screen when the step began), start (a copy
//     of the song when the step began), origin (a copy of the lesson song as
//     it opened), flags ({ played, stopped, saved }), beats (the Beats menu,
//     for `beat`) }
//
// The 13 skill kinds (section 4): chordOrder, loop, move, order,
// fillPattern, endsOnHome, octave, hits, beat, sound, ownNotes, sameChord,
// chordIs. The kinds of the shared steps (section 3): played, changed,
// partSound, addOwn, barChord, saved.
//
// The kinds of the Pro lessons (section 8), on channel cells, the song
// order and the signals. They look at the whole song, not one block (the
// Classic grid and the Timeline name no block on screen): cells,
// instrument, volume, vibrato, virtual, positionsPlayed, exportTap (the
// tracker); orderMoved, moreBlocks, loopMoved, playsMore, muted, layouts,
// wavTimes (the Timeline). The Pro flags: playedPositions (how many
// places the song order had when Play was last pressed since the step
// began, or absent), exportTap (a .tap saved from Save as or the Export
// stage since the step began), muted (a track muted now), layouts (the
// layouts shown since the step began, in turn, the one on screen first),
// wavTimes (the times through the loop of each WAV saved since the step
// began).
//
//   lessonChecks.check(spec, at)    -> { done, have, need }
//   lessonChecks.possible(spec, at) -> { ok } or { ok: false, what } (section 5 point 5:
//                                      the song no longer has what the step needs)
//   lessonChecks.copy(song)         -> a copy of the song for `start` and `origin`
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var SKILL_KINDS = Object.freeze(['chordOrder', 'loop', 'move', 'order', 'fillPattern', 'endsOnHome', 'octave', 'hits', 'beat', 'sound', 'ownNotes', 'sameChord', 'chordIs']);
  var STEP_KINDS = Object.freeze(['played', 'changed', 'partSound', 'hits', 'addOwn', 'barChord', 'saved']);
  var PRO_KINDS = Object.freeze(['played', 'cells', 'instrument', 'volume', 'vibrato', 'virtual', 'positionsPlayed', 'exportTap',
    'orderMoved', 'moreBlocks', 'loopMoved', 'playsMore', 'muted', 'layouts', 'wavTimes']);
  var SEVENTHS = Object.freeze(['seventh', 'majorSeventh', 'minorSeventh']);
  // A degree's semitones above the key's home note (the major scale's, as
  // Roman numerals count them; a 'b' before it lowers it a semitone).
  var DEGREES = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };

  var mod12 = function (n) { return ((n % 12) + 12) % 12; };
  function copy(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function result(done, have, need) { return { done: !!done, have: have || 0, need: need || 0 }; }
  // A count towards a need: never below 0, never past the need.
  function counted(have, need) { var n = Math.max(0, have); return result(n >= need, Math.min(n, need), need); }

  function pattern(song, block) { return (song && song.patterns && song.patterns[block]) || null; }
  function notesOf(song, block, part) {
    var p = pattern(song, block);
    return (p && p.parts && p.parts[part]) || [];
  }
  function steps(song) {
    var t = song.timeSignature || { beats: 4 };
    return (t.beats || 4) * (song.rowsPerBeat || 4);
  }
  function barCount(song, block) {
    var p = pattern(song, block);
    return p ? Math.max(1, Math.ceil(p.rows / steps(song))) : 0;
  }
  // The rows of a bar: 'last' is the block's last bar; a number counts from 0.
  function barRows(song, block, bar) {
    var size = steps(song);
    var p = pattern(song, block);
    var b = bar === 'last' ? barCount(song, block) - 1 : bar;
    return { from: b * size, to: Math.min((b + 1) * size, p ? p.rows : 0) };
  }
  function home(song) { return core.homeOf(song.key || { fifths: 0, mode: 'major' }); }
  function minorThird(quality) { var s = core.chordShape(quality) || core.chordShape('major'); return s[1] === 3; }

  // ---- chords
  // The chords of bar `bar`: its own, and the second half's where it is split.
  function chordsOfBar(song, block, bar) {
    var p = pattern(song, block);
    return ((p && p.chords) || []).filter(function (c) { return c.bar === bar; });
  }
  // A degree as written ('vi', 'IV', 'bVII', 'V'): its semitones, and
  // whether the chord is minor (lower case), major (upper case) or either
  // (`anyKind`).
  function degreeOf(text, anyKind) {
    var m = /^(b?)([ivIV]+)$/.exec(text);
    if (!m || DEGREES[m[2].toUpperCase()] === undefined) throw new Error('no such degree: ' + text);
    var up = m[2] === m[2].toUpperCase();
    return { semitones: mod12(DEGREES[m[2].toUpperCase()] - (m[1] ? 1 : 0)), minor: anyKind ? null : !up };
  }
  function onDegree(song, chord, degree) {
    if (!chord) return false;
    if (mod12(chord.root - home(song)) !== degree.semitones) return false;
    return degree.minor === null || minorThird(chord.quality) === degree.minor;
  }
  function sameChord(a, b) { return !!a && !!b && a.root === b.root && a.quality === b.quality; }

  // ---- notes
  function hasMove(n, move) {
    if (move) return !!(n.moves && n.moves[move]);
    if (n.move) return true;
    return !!n.moves && Object.keys(n.moves).some(function (k) { return !!n.moves[k]; });
  }
  function noteKey(n) { return n.row + ':' + n.note + ':' + n.length; }
  function own(n) { return n.fill !== true; }

  // ---- drums
  function drumOf(song, hit) {
    var kit = core.kitOf ? core.kitOf(song) : null;
    return kit && kit.drums && kit.drums.length ? core.resolveDrum(kit, hit.drum) : hit.drum;
  }
  function hitsMatching(song, block, spec) {
    var rows = spec.bar !== undefined && spec.bar !== null ? barRows(song, block, spec.bar) : null;
    return notesOf(song, block, 'drums').filter(function (h) {
      if (rows && (h.row < rows.from || h.row >= rows.to)) return false;
      if (spec.drum && drumOf(song, h) !== spec.drum) return false;
      if (spec.roll && !(h.roll > 1)) return false;
      return true;
    }).length;
  }

  // ---- order: the song's positions as verse and chorus
  // A block's music, without its name: a copy made from a block keeps it.
  function music(p) {
    if (!p) return '';
    var c = {};
    Object.keys(p).forEach(function (k) { if (k !== 'name') c[k] = p[k]; });
    return JSON.stringify(c);
  }
  function findNamed(song, name) {
    for (var i = 0; i < song.patterns.length; i++) if (song.patterns[i] && song.patterns[i].name === name) return i;
    return -1;
  }
  // Whether pattern `pi` of the song is the block named `name` or a copy
  // made from it (its music as the named block's is now, or as it was when
  // the lesson opened).
  function isBlock(song, origin, pi, name) {
    var p = song.patterns[pi];
    if (!p) return false;
    if (p.name === name) return true;
    var like = [];
    var now = findNamed(song, name);
    if (now !== -1) like.push(music(song.patterns[now]));
    var then = origin ? findNamed(origin, name) : -1;
    if (then !== -1) like.push(music(origin.patterns[then]));
    return like.indexOf(music(p)) !== -1;
  }

  // ---- the Fill for me choice, as the Write stage reads it (the first of
  // each list where the song names none or one not in the list)
  function fillChoice(song, part) {
    var sets = App.presets && App.presets.chordSets;
    var want = (song.fill || {})[part];
    var list = sets ? sets[part] : [];
    for (var i = 0; i < list.length; i++) if (list[i].id === want) return want;
    return list.length ? list[0].id : want;
  }

  function soundId(song, part) {
    var s = App.core.partSoundsOf(song)[part];
    if (!s) return null;
    return typeof s === 'object' ? s.id || null : s;
  }

  // The loop's place, as a text that differs when the loop moves.
  function loopText(song) {
    var l = core.loopOf(song);
    return [l.start.position, l.start.row, l.end.position, l.end.row].join(':');
  }

  // ---- channel cells (the Pro lessons)
  function same(a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); }
  // Every cell of the song's real channels beside the one in its place at
  // the step's start: fn(now, was) for each place either has a cell; a
  // block added since has nothing at its start.
  function eachCell(song, start, channel, fn) {
    song.patterns.forEach(function (p, pi) {
      var q = start.patterns[pi];
      (App.core.positionCells(p) || []).forEach(function (list, c) {
        if (channel !== undefined && c !== channel) return;
        var old = (q && App.core.positionCells(q) && App.core.positionCells(q)[c]) || [];
        for (var r = 0; r < list.length; r++) if (list[r] || old[r]) fn(list[r] || null, old[r] || null);
      });
    });
  }
  function cellsWhere(song, start, channel, test) {
    var n = 0;
    eachCell(song, start, channel, function (now, was) { if (test(now, was)) n += 1; });
    return n;
  }
  function vibratoCount(song) {
    var n = 0;
    var isVibrato = function (cell) {
      return !!cell && Array.isArray(cell.effects) && cell.effects.some(function (fx) { return fx && fx.type === 'vibrato' && fx.depth > 0; });
    };
    song.patterns.forEach(function (p) {
      (App.core.positionCells(p) || []).forEach(function (list) { list.forEach(function (cell) { if (isVibrato(cell)) n += 1; }); });
      (core.songChips.cellsAt(p, core.songChips.VIRTUAL) || []).forEach(function (cell) { if (isVibrato(cell)) n += 1; });
    });
    return n;
  }
  function virtualNotes(song) {
    var n = 0;
    song.patterns.forEach(function (p) {
      (core.songChips.cellsAt(p, core.songChips.VIRTUAL) || []).forEach(function (cell) { if (cell && typeof cell.note === 'number') n += 1; });
    });
    return n;
  }

  // ---- the song order as blocks (the Timeline's clips, ui/song-model.js)
  function blocksOf(song) {
    if (ui.songModel && ui.songModel.blocks) return ui.songModel.blocks(song);
    var out = [];
    song.positions.forEach(function (p, i) {
      var last = out[out.length - 1];
      if (last && last.pattern === p && !(core.isBlockStart && core.isBlockStart(song, i))) { last.count += 1; return; }
      out.push({ pattern: p, start: i, count: 1 });
    });
    return out;
  }
  // The most times in a row each pattern's block plays: { pattern: count }.
  function mostPlays(song) {
    var most = {};
    blocksOf(song).forEach(function (b) { most[b.pattern] = Math.max(most[b.pattern] || 0, b.count); });
    return most;
  }

  function check(spec, at) {
    var song = at.song, block = at.block || 0, start = at.start || song, origin = at.origin || start;
    var flags = at.flags || {};
    var need = spec.need || 1;
    var i, n;
    switch (spec.kind) {
      // ---- the shared steps (section 3)
      case 'played': return result(flags.played && flags.stopped);
      case 'saved': return result(flags.saved);
      case 'changed': {
        // Notes of the part that differ from the step's start, place by place.
        var was = notesOf(start, block, spec.part), now = notesOf(song, block, spec.part);
        n = 0;
        for (i = 0; i < was.length; i++) if (now[i] !== undefined && now[i].note !== was[i].note) n += 1;
        return counted(n, need);
      }
      case 'partSound': return result(soundId(song, spec.part) !== soundId(start, spec.part));
      case 'addOwn': {
        var count = function (s) { return notesOf(s, block, spec.part).filter(own).length; };
        return counted(count(song) - count(start), need);
      }
      case 'barChord': {
        var a = chordsOfBar(song, block, spec.bar)[0], b = chordsOfBar(start, block, spec.bar)[0];
        return result(!!a && !sameChord(a, b));
      }

      // ---- the skills (section 4)
      case 'chordOrder': {
        // Bars from the first, in turn, on the degrees given; a split bar
        // counts only when both its halves are.
        n = 0;
        for (i = 0; i < spec.degrees.length; i++) {
          var d = degreeOf(spec.degrees[i]);
          var all = chordsOfBar(song, block, i);
          if (all.length && all.every(function (c) { return onDegree(song, c, d); })) n += 1;
        }
        return counted(n, spec.degrees.length);
      }
      case 'loop': return result(loopText(song) !== loopText(origin));
      case 'move': {
        var moved = function (s) { return notesOf(s, block, spec.part).filter(function (x) { return hasMove(x, spec.move); }).length; };
        return counted(moved(song) - moved(start), need);
      }
      case 'order': {
        // Verse, chorus, verse, chorus one after another anywhere in the
        // song order (D0k, 10 December 2026: an Intro may come first),
        // counted as the longest start of that run found in it.
        var want = [spec.verse, spec.chorus, spec.verse, spec.chorus];
        n = 0;
        var positions = song.positions || [];
        for (var from = 0; from < positions.length && n < want.length; from++) {
          var run = 0;
          while (run < want.length && from + run < positions.length && isBlock(song, origin, positions[from + run], want[run])) run += 1;
          if (run > n) n = run;
        }
        return counted(n, want.length);
      }
      case 'fillPattern': return result(fillChoice(song, spec.part) === spec.pattern);
      case 'endsOnHome': {
        var tune = notesOf(song, block, spec.part || 'tune');
        if (!tune.length) return result(false);
        var last = tune[0];
        tune.forEach(function (x) { if (x.row > last.row || (x.row === last.row && x.note > last.note)) last = x; });
        return result(mod12(last.note - home(song)) === 0);
      }
      case 'octave': {
        // Every note of the part at the step's start is now `by` semitones
        // higher in its place, and none is left where it was.
        var by = spec.by || 12;
        var before = notesOf(start, block, spec.part), after = notesOf(song, block, spec.part);
        var there = {};
        after.forEach(function (x) { there[x.row + ':' + x.note] = true; });
        n = before.filter(function (x) { return there[x.row + ':' + (x.note + by)]; }).length;
        var left = before.some(function (x) { return there[x.row + ':' + x.note]; });
        return result(before.length > 0 && n === before.length && !left, n, before.length);
      }
      case 'hits': return counted(hitsMatching(song, block, spec) - hitsMatching(start, block, spec), need);
      case 'beat': {
        // Another beat of the style's group from the Beats menu over the
        // whole block, not the beat the lesson song's block was made with.
        var beats = at.beats || (App.presets && App.presets.beats);
        if (!beats || !ui.drumModel) return result(false);
        var id = ui.drumModel.beatOf(song, block, beats);
        if (!id) return result(false);
        var group = (beats.groups || []).filter(function (g) { return g.id === spec.group; })[0];
        var inGroup = !group || group.beats.some(function (x) { return x.id === id; });
        var was2 = (spec.starter || {})[block];
        return result(inGroup && id !== was2 && id !== ui.drumModel.beatOf(origin, block, beats));
      }
      case 'sound': return result((spec.ids || []).indexOf(soundId(song, spec.part)) !== -1);
      case 'ownNotes': {
        // Own notes (written or changed by hand) not in the part at the step's start.
        var had = {};
        notesOf(start, block, spec.part).forEach(function (x) { had[noteKey(x)] = (had[noteKey(x)] || 0) + 1; });
        n = 0;
        notesOf(song, block, spec.part).forEach(function (x) {
          if (!own(x)) return;
          if (had[noteKey(x)]) had[noteKey(x)] -= 1; else n += 1;
        });
        return counted(n, need);
      }
      case 'sameChord': {
        var first = null, ok = true;
        for (i = 0; i < spec.bars; i++) {
          var cs = chordsOfBar(song, block, i);
          if (!cs.length) { ok = false; break; }
          for (var k = 0; k < cs.length; k++) {
            if (!first) first = cs[k];
            else if (!sameChord(first, cs[k])) ok = false;
          }
        }
        return result(ok && !!first);
      }
      case 'chordIs': {
        var deg = spec.degree ? degreeOf(spec.degree, true) : null;
        var bars = spec.bar !== undefined ? [spec.bar] : (function () { var l = []; for (var b2 = 0; b2 < barCount(song, block); b2++) l.push(b2); return l; })();
        var fits = function (c) { return (!deg || onDegree(song, c, deg)) && (!spec.kinds || spec.kinds.indexOf(c.quality) !== -1); };
        return result(bars.some(function (b3) {
          var list = chordsOfBar(song, block, b3);
          // A bar is on the degree when its whole bar is (both halves of a split bar).
          return list.length && (spec.bar !== undefined ? list.every(fits) : list.some(fits));
        }));
      }

      // ---- the Pro lessons (section 8): the tracker
      case 'cells': return counted(cellsWhere(song, start, spec.channel, function (now, was) { return !same(now, was); }), need);
      case 'instrument': return counted(cellsWhere(song, start, undefined, function (now, was) {
        // Read through the one reader: a cell names its instrument by id or by `sample` (FMT-033).
        var inst = now ? App.core.cellInstrument(song, now) : undefined;
        return inst !== undefined && inst !== (was ? App.core.cellInstrument(start, was) : undefined);
      }), need);
      case 'volume': return counted(cellsWhere(song, start, undefined, function (now, was) {
        return !!now && now.volume !== undefined && now.volume !== (was ? was.volume : undefined);
      }), need);
      case 'vibrato': return counted(vibratoCount(song) - vibratoCount(start), need);
      case 'virtual': return counted(virtualNotes(song) - virtualNotes(start), need);
      case 'positionsPlayed': {
        // More places in the song order than at the step's start, then
        // Play pressed with all of them there.
        var more = song.positions.length > start.positions.length;
        return result(more && typeof flags.playedPositions === 'number' && flags.playedPositions >= song.positions.length, more ? 1 : 0, 1);
      }
      case 'exportTap': return result(flags.exportTap);
      // ---- the Timeline
      case 'orderMoved': {
        var seq = function (s) { return blocksOf(s).map(function (b) { return b.pattern + 'x' + b.count; }).join(' '); };
        return result(seq(song) !== seq(start));
      }
      case 'moreBlocks': return result(blocksOf(song).length > blocksOf(start).length);
      case 'loopMoved': return result(loopText(song) !== loopText(start));
      case 'playsMore': {
        var was3 = mostPlays(start), now3 = mostPlays(song);
        return result(Object.keys(now3).some(function (p) { return was3[p] > 0 && now3[p] > was3[p]; }));
      }
      case 'muted': return result(flags.muted);
      case 'layouts': {
        // The layout gone to, then the one come back to.
        var seen = flags.layouts || [];
        var went = seen.indexOf(spec.go);
        return result(went !== -1 && seen.lastIndexOf(spec.back) > went);
      }
      case 'wavTimes': return result((flags.wavTimes || []).indexOf(spec.times) !== -1);
      default: throw new Error('no such check: ' + spec.kind);
    }
  }

  // Whether the step can still be done on the song as it is (section 5
  // point 5). what: the thing the song no longer has, a word id's last part.
  function possible(spec, at) {
    var song = at.song, block = at.block || 0;
    if (!pattern(song, block)) return { ok: false, what: 'block' };
    var notes = function (part) { return notesOf(song, block, part).length; };
    switch (spec.kind) {
      case 'changed': return notes(spec.part) >= (spec.need || 1) ? { ok: true } : { ok: false, what: 'notes' };
      case 'move': return notes(spec.part) >= (spec.need || 1) ? { ok: true } : { ok: false, what: 'notes' };
      case 'endsOnHome': return notes(spec.part || 'tune') ? { ok: true } : { ok: false, what: 'notes' };
      case 'octave': return notesOf(at.start || song, block, spec.part).length ? { ok: true } : { ok: false, what: 'notes' };
      case 'barChord': return barCount(song, block) > spec.bar ? { ok: true } : { ok: false, what: 'bar' };
      case 'chordOrder': return barCount(song, block) >= spec.degrees.length ? { ok: true } : { ok: false, what: 'bar' };
      case 'sameChord': return barCount(song, block) >= spec.bars ? { ok: true } : { ok: false, what: 'bar' };
      case 'chordIs': return spec.bar === undefined || barCount(song, block) > spec.bar ? { ok: true } : { ok: false, what: 'bar' };
      // A row where a virtual note has a real channel to land on, in some block.
      case 'virtual': return !core.virtualRoom || song.patterns.some(function (p, pi) { return core.virtualRoom(song, pi).open > 0; }) ? { ok: true } : { ok: false, what: 'room' };
      default: return { ok: true };
    }
  }

  ui.lessonChecks = {
    SKILL_KINDS: SKILL_KINDS, STEP_KINDS: STEP_KINDS, PRO_KINDS: PRO_KINDS, SEVENTHS: SEVENTHS,
    check: check, possible: possible, copy: copy, degreeOf: degreeOf
  };
})();
