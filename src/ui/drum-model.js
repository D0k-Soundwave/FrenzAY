// SPDX-License-Identifier: GPL-3.0-or-later
// The drum grid's workings (Simple slice 4, board desktop-19;
// docs/design/simple-mode.md 4.3): the rows from the song's kit, which
// boxes hold a hit and at what level, adding, taking away and changing a
// hit, filling the block from a beat (docs/design/presets/beats.md), and
// Change kit, which keeps the rhythm and changes only the sounds.
//
// A hit is { row, drum, level } in the block's Drums part (docs/02,
// "Parts in a block"): level 1 soft, 2 normal (written as no level), 3
// strong. A hit names a drum by what it is; the kit plays a drum it lacks
// as its nearest (core.resolveDrum), and the grid shows it on that row.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var NORMAL = 2;
  // A beat line's letters as levels.
  var LEVELS = { X: 3, x: 2, o: 1 };

  function hitsOf(song, patternIndex) {
    var parts = song.patterns[patternIndex].parts || {};
    return parts.drums || [];
  }
  function levelOf(hit) { return hit.level === undefined ? NORMAL : hit.level; }

  // The grid's rows: { id, name }. The kit's main drums, then any other
  // drum of the kit a hit in the block plays, or every drum of the kit
  // when `all` (Show more), in the kit's order.
  // `limit`, where given, keeps only that many of the kit's main drums (a
  // tablet or phone shows three; the rest are under Show more).
  function rowsFor(song, patternIndex, all, limit) {
    var kit = core.kitOf(song);
    var main = limit > 0 ? kit.main.slice(0, limit) : kit.main;
    var used = {};
    hitsOf(song, patternIndex).forEach(function (h) { used[core.resolveDrum(kit, h.drum)] = true; });
    return kit.drums.filter(function (d) { return all || main.indexOf(d.id) !== -1 || used[d.id]; })
      .map(function (d) { return { id: d.id, name: d.name }; });
  }

  // Which boxes hold a hit: 'drum:step' -> level (the loudest, where two
  // hits play the same drum of the kit at one step).
  function cells(song, patternIndex) {
    var kit = core.kitOf(song);
    var out = {};
    hitsOf(song, patternIndex).forEach(function (h) {
      var key = core.resolveDrum(kit, h.drum) + ':' + h.row;
      out[key] = Math.max(out[key] || 0, levelOf(h));
    });
    return out;
  }

  // The hits in `parts` played by the kit's drum `drum` at `step`.
  function at(parts, kit, drum, step) {
    var list = parts.drums || [];
    var out = [];
    list.forEach(function (h, i) { if (h.row === step && core.resolveDrum(kit, h.drum) === drum) out.push(i); });
    return out;
  }

  // A click on a box: takes away every hit it shows, or adds a normal hit.
  // Changes `parts` (a block's parts, inside one undo step). -> 'added' or 'removed'
  function toggle(parts, kit, drum, step) {
    parts.drums = parts.drums || [];
    var found = at(parts, kit, drum, step);
    if (found.length) {
      parts.drums = parts.drums.filter(function (h, i) { return found.indexOf(i) === -1; });
      return 'removed';
    }
    parts.drums.push({ row: step, drum: drum });
    return 'added';
  }

  // A box's level (1 to 3; normal written as no level), adding the hit
  // if the box is empty.
  function setLevel(parts, kit, drum, step, level) {
    var l = Math.max(1, Math.min(3, Math.round(level)));
    parts.drums = parts.drums || [];
    var found = at(parts, kit, drum, step);
    if (!found.length) { parts.drums.push({ row: step, drum: drum }); found = [parts.drums.length - 1]; }
    found.forEach(function (i) {
      var h = parts.drums[i];
      if (l === NORMAL) delete h.level; else h.level = l;
    });
  }

  // ---- the Roll row (7 December 2026; help text drum.roll): quick hits inside
  // the box's one step, `roll` on the hit (core.ROLL_HITS; none: one hit).

  // The box's roll: its hits' largest, or 0 when it has none (one hit) or
  // the box is empty.
  function rollAt(parts, kit, drum, step) {
    var n = 0;
    at(parts, kit, drum, step).forEach(function (i) { n = Math.max(n, parts.drums[i].roll || 0); });
    return n;
  }

  // Sets the box's roll (one of core.ROLL_HITS; 0, 1 or null takes it
  // away), adding a normal hit if the box is empty. Changes `parts` (one
  // undo step). -> false when `hits` is not a roll the song can hold.
  function setRoll(parts, kit, drum, step, hits) {
    var none = !hits || hits === 1;
    if (!none && core.ROLL_HITS.indexOf(hits) === -1) return false;
    parts.drums = parts.drums || [];
    var found = at(parts, kit, drum, step);
    if (!found.length) {
      if (none) return true;
      parts.drums.push({ row: step, drum: drum });
      found = [parts.drums.length - 1];
    }
    found.forEach(function (i) {
      var h = parts.drums[i];
      if (none) delete h.roll; else h.roll = hits;
    });
    return true;
  }

  // ---- chosen hits (docs/design/interaction.md 1.1 to 1.4): a hit chosen is
  // { drum, step }, the drum as the grid's row (the kit's own id).

  // A copied hit keeps the roll of the hit it copies.
  // A roll and a drum of its own (EDT-027) go with a hit when it moves or is copied.
  function withRoll(into, from) { if (from.roll) into.roll = from.roll; if (from.sound) into.sound = from.sound; return into; }

  // The hits at `picks` as { drum, step, level, roll }, in step order
  // (roll only where the box has one); picks with no hit are left out.
  function hitsAt(parts, kit, picks) {
    var out = [];
    picks.forEach(function (p) {
      var found = at(parts, kit, p.drum, p.step);
      if (!found.length) return;
      var level = 0;
      var roll = 0;
      found.forEach(function (i) { level = Math.max(level, levelOf(parts.drums[i])); roll = Math.max(roll, parts.drums[i].roll || 0); });
      var x = { drum: p.drum, step: p.step, level: level };
      if (roll) x.roll = roll;
      var own = found.map(function (i) { return parts.drums[i].sound; }).filter(Boolean)[0];
      if (own) x.sound = own;
      out.push(x);
    });
    out.sort(function (a, b) { return a.step - b.step; });
    return out;
  }

  // Takes away every hit at `picks`.
  function removeHits(parts, kit, picks) {
    var gone = [];
    picks.forEach(function (p) { at(parts, kit, p.drum, p.step).forEach(function (i) { if (gone.indexOf(i) === -1) gone.push(i); }); });
    parts.drums = (parts.drums || []).filter(function (h, i) { return gone.indexOf(i) === -1; });
    return gone.length;
  }

  // Puts hits ({ drum, step, level }) `at` steps later, each over what that
  // drum had at its step (as Paste overwrites); those past the block's
  // `steps` are left out. -> the picks placed.
  function putHits(parts, kit, hits, atStep, steps) {
    var placed = [];
    hits.forEach(function (x) {
      var step = x.step + (atStep || 0);
      if (step < 0 || step >= steps) return;
      removeHits(parts, kit, [{ drum: x.drum, step: step }]);
      var hit = { row: step, drum: x.drum };
      if (x.level && x.level !== NORMAL) hit.level = x.level;
      if (x.roll && core.ROLL_HITS.indexOf(x.roll) !== -1) hit.roll = x.roll;
      if (x.sound) hit.sound = x.sound;
      parts.drums.push(hit);
      if (!placed.some(function (p) { return p.drum === x.drum && p.step === step; })) placed.push({ drum: x.drum, step: step });
    });
    return placed;
  }

  // Moves (or with `copy` copies) the hits at `picks` by `by` steps, as a
  // drag or a nudge does. Nothing changes if any would leave the block.
  // -> the picks where they landed, or null.
  function moveHits(parts, kit, picks, by, copy, steps) {
    parts.drums = parts.drums || [];
    var got = hitsAt(parts, kit, picks);
    if (!got.length || !by) return null;
    if (got.some(function (x) { return x.step + by < 0 || x.step + by >= steps; })) return null;
    if (!copy) removeHits(parts, kit, picks);
    return putHits(parts, kit, got.map(function (x) { return withRoll({ drum: x.drum, step: x.step + by, level: x.level }, x); }), 0, steps);
  }

  // The hits at `picks` as the clipboard keeps them: steps counted from the
  // first. -> [{ drum, step, level }]
  function copyHits(parts, kit, picks) {
    var got = hitsAt(parts, kit, picks);
    if (!got.length) return [];
    var first = got[0].step;
    return got.map(function (x) { return withRoll({ drum: x.drum, step: x.step - first, level: x.level }, x); });
  }

  // The drum hits of tracker cells: a note on a sample that plays a drum (core.channelParts.drumOf: a kick, a
  // snare or a hat) is a hit of the kit's drum of that role; its volume is the hit's level. block: cells;
  // samples: the sample at each number, { number: sample } (the clipboard carries them). -> [{ drum, step,
  // level }], steps from the first hit.
  function hitsOfCells(kit, block, samples) {
    var hits = [];
    var kinds = App.core.channelParts;
    (block.channels || []).forEach(function (list) {
      (list || []).forEach(function (cell, row) {
        if (!cell || typeof cell.note !== 'number' || cell.sample === undefined) return;
        var role = kinds.drumOf(samples[cell.sample]);
        var drum = role && kit.drums.filter(function (d) { return d.role === role; })[0];
        if (!drum) return;
        var v = cell.volume === undefined ? 15 : cell.volume;
        hits.push({ drum: drum.id, step: row, level: v <= 10 ? 1 : (v <= 13 ? 2 : 3) });
      });
    });
    if (!hits.length) return hits;
    var first = Math.min.apply(null, hits.map(function (h) { return h.step; }));
    hits.forEach(function (h) { h.step -= first; });
    return hits;
  }

  // The bar holding `step`: { from, to } (to: the step after its last, inside the block).
  function barAt(song, patternIndex, step) {
    var per = core.small.stepsPerBar(song);
    var from = Math.floor(step / per) * per;
    return { from: from, to: Math.min(song.patterns[patternIndex].rows, from + per), per: per };
  }

  // Copy this bar's beat: every hit in the bar, steps counted from its start.
  function barBeat(parts, kit, bar) {
    var picks = [];
    (parts.drums || []).forEach(function (h) {
      if (h.row >= bar.from && h.row < bar.to) {
        var drum = core.resolveDrum(kit, h.drum);
        if (!picks.some(function (p) { return p.drum === drum && p.step === h.row; })) picks.push({ drum: drum, step: h.row });
      }
    });
    return hitsAt(parts, kit, picks).map(function (x) { return withRoll({ drum: x.drum, step: x.step - bar.from, level: x.level }, x); });
  }

  // Paste beat: the bar's hits become the beat's (one bar long; what is past
  // the bar or the block is left out). -> the picks placed.
  function pasteBeat(parts, kit, bar, hits) {
    parts.drums = (parts.drums || []).filter(function (h) { return h.row < bar.from || h.row >= bar.to; });
    return putHits(parts, kit, hits.filter(function (x) { return x.step < bar.per; }), bar.from, bar.to);
  }

  // A beat's hits over a block of `steps` steps: its lines repeated from the
  // block's start to its end, each in its own length (a 12-step beat runs
  // on every 12 steps; a 2-bar beat plays both bars). In step order.
  function beatHits(beat, steps) {
    var roles = (App.presets.beats && App.presets.beats.ROLES) || {};
    var out = [];
    var length = beat.steps * beat.bars;
    for (var row = 0; row < steps; row++) {
      Object.keys(beat.lines).forEach(function (role) {
        var c = beat.lines[role].charAt(row % length);
        if (!LEVELS[c]) return;
        var hit = { row: row, drum: roles[role] };
        if (LEVELS[c] !== NORMAL) hit.level = LEVELS[c];
        out.push(hit);
      });
    }
    return out;
  }

  function key(h) { return h.row + ':' + h.drum + ':' + levelOf(h); }

  // The id of the beat the block's drums are, exactly, or null.
  function beatOf(song, patternIndex, beats) {
    var hits = hitsOf(song, patternIndex);
    if (!hits.length || !beats) return null;
    var mine = hits.map(key).sort().join(',');
    var steps = song.patterns[patternIndex].rows;
    for (var g = 0; g < beats.groups.length; g++) {
      for (var b = 0; b < beats.groups[g].beats.length; b++) {
        var beat = beats.groups[g].beats[b];
        if (beatHits(beat, steps).map(key).sort().join(',') === mine) return beat.id;
      }
    }
    return null;
  }

  function findBeat(beats, id) {
    for (var g = 0; g < beats.groups.length; g++) {
      for (var b = 0; b < beats.groups[g].beats.length; b++) if (beats.groups[g].beats[b].id === id) return beats.groups[g].beats[b];
    }
    return null;
  }

  // Change kit (help text N.3: "Your rhythm stays the same"): the song's
  // kit becomes `id`; the hits are left as they are. The song keeps its own
  // copy of the kit, the default kit included (a song holds what it uses).
  // Changes `song`.
  function useKit(song, id) {
    var kit = App.presets.kits[id];
    if (!kit) throw new Error('there is no kit ' + id);
    core.setPartSound(song, 'drums', core.kitCopy(kit, song.target.clock));
  }

  // ---- the room map (four-parts.md 3; planner-rules.md 1 and 2)

  // What the planner does with the hit of `drum` at `step`, the box's own
  // hits taken out and one hit put back (at its own level, or normal in an
  // empty box). The Drums take turns with the Chords (way 3), so a hit
  // over a held chord is room by a trick; a hit the planner leaves not
  // heard at all, the one hiss held by a hit before it, is no room.
  // labelled: the block is a labelled block's intent held as parts
  // (core.planEdits.asParts), planned from the edits' own input. rollAs: the
  // hit asked about with that roll (1: none) instead of the box's own, and
  // the answer then says whether every quick hit is heard (`plays`).
  function probe(base, patternIndex, drum, step, work, labelled, rollAs) {
    var song = core.blockCopy(base, patternIndex);
    var kit = core.kitOf(song);
    var parts = song.patterns[patternIndex].parts;
    var level = NORMAL;
    var roll = 0;
    parts.drums = (parts.drums || []).filter(function (h) {
      var mine = h.row === step && core.resolveDrum(kit, h.drum) === drum;
      if (mine) { level = Math.max(level === NORMAL ? 0 : level, levelOf(h)); roll = Math.max(roll, h.roll || 0); }
      return !mine;
    });
    var x = { row: step, drum: drum };
    if (level !== NORMAL) x.level = level;
    // A box with a roll is asked about with its roll.
    if (rollAs !== undefined) roll = rollAs > 1 ? rollAs : 0;
    if (roll) x.roll = roll;
    parts.drums.push(x);
    var input = labelled ? core.planEdits.inputOf(song, patternIndex) : core.blockPlan(song, patternIndex, core.songPace(song));
    // The block's Tune and Bass work, shared by all its boxes' probes.
    if (work) input.share = work;
    var r = App.allocator.plan(input);
    var index = parts.drums.length - 1;
    var me = r.report.hits[index];
    var ways = [];
    r.report.decisions.forEach(function (d) {
      if (d.hit !== index) return;
      if (d.what === 'turn' && ways.indexOf('turns') === -1) ways.push('turns');
      if (d.what === 'drum-cut' && ways.indexOf('cut') === -1) ways.push('cut');
    });
    if (me.sounding > 0 && me.heard < me.sounding && ways.indexOf('turns') === -1 && ways.indexOf('cut') === -1) ways.push('hiss');
    // Not heard on any frame is no room, also when another hit on the same
    // step keeps the channel from its first frame (it never sounds at all).
    var state = me.heard === 0 ? 'none' : (ways.length ? 'trick' : 'room');
    // A channel whose extra columns hold notes in this block (EDT-022,
    // pro-grid.md section 7) is taken: a hit the planner can only put
    // there is no room.
    var taken = core.channelsWithColumnNotes ? core.channelsWithColumnNotes(song, song.patterns[patternIndex]) : [];
    if (taken.length && state !== 'none') {
      var from = core.rowStarts(song, patternIndex, core.songPace(song))[step];
      var onTaken = false;
      var elsewhere = false;
      for (var f = from; f < from + Math.max(1, me.sounding) && f < r.lanes.length; f++) {
        (r.lanes[f] || []).forEach(function (who, c) {
          if (who !== 'drums') return;
          if (taken.indexOf(c) !== -1) onTaken = true; else elsewhere = true;
        });
      }
      if (onTaken && !elsewhere) { state = 'none'; ways = []; }
    }
    if (rollAs === undefined) return Object.freeze({ state: state, ways: Object.freeze(ways), heard: me.heard, sounding: me.sounding });
    // A roll plays where the step has a frame for each quick hit
    // (core.rollFrames gives fewer on a shorter step) and each is heard.
    var quick = [];
    input.parts.drums.hits.forEach(function (h, i) { if (h.rollOf === index) quick.push(r.report.hits[i]); });
    var plays = state !== 'none' && quick.length === Math.max(1, roll) - 1 && quick.every(function (q) { return q.heard > 0; });
    return Object.freeze({ state: state, plays: plays });
  }

  // The answers already worked out, by block mark (core.blockKey): a box's
  // answer depends on nothing else, so a block drawn again unchanged (any
  // other change to the song, a stage shown again, a box pressed and let
  // go) asks the planner nothing. The blocks drawn last are kept, as many
  // as the song's own size asks for (core.keptBlocks), the one drawn
  // longest ago let go first.
  var kept = new Map();
  // The planner's share for each block's answers (App.allocator.share).
  var shares = new WeakMap();
  function shareFor(answers) {
    if (!App.allocator.share) return null;
    if (!shares.has(answers)) shares.set(answers, App.allocator.share());
    return shares.get(answers);
  }
  function answersFor(song, patternIndex, labelled) {
    var mark = (labelled ? 'labelled:' : '') + core.blockKey(song, patternIndex);
    var answers = kept.get(mark);
    if (answers) { kept.delete(mark); kept.set(mark, answers); return answers; }
    answers = {};
    if (kept.size >= core.keptBlocks(song)) kept.delete(kept.keys().next().value);
    kept.set(mark, answers);
    return answers;
  }

  // The room map for the Drums grid: -> { at(drum, step) -> { state:
  // 'room' | 'trick' | 'none', ways } }, by the planner's own answer, worked
  // out for a box when it is asked and kept (answers are read only); peek(drum, step)
  // gives a kept answer or null without asking.
  // A block with no Tune, Chords or Bass notes holds nothing to take turns
  // with and nothing to hold the hiss, so its answer is room everywhere
  // except where drums clash with each other, and the planner says so.
  //
  // A labelled block (core.planEdits.isLabelled; UIX-037, foundation 1.8)
  // is asked about as Pro's edits on it decide and plan it (its intent held
  // as parts, core.planEdits.asParts), so a box it offers, written by
  // core.planEdits and played, is heard; its map also gives rolls(drum,
  // step): the roll counts (core.ROLL_HITS) the step's frames play there,
  // every quick hit heard (no roll of 4 at speed 2). A block of parts is
  // asked as before.
  function roomMap(song, patternIndex) {
    var labelled = !!core.planEdits && core.planEdits.isLabelled(song, patternIndex);
    var base = labelled ? core.planEdits.asParts(song, patternIndex) : song;
    var cache = answersFor(base, patternIndex, labelled);
    var map = {
      // The answer if it is already worked out, else null (asks the planner nothing).
      peek: function (drum, step) { return cache[drum + ':' + step] || null; },
      at: function (drum, step) {
        var key = drum + ':' + step;
        if (!cache[key]) cache[key] = probe(base, patternIndex, drum, step, shareFor(cache), labelled);
        return cache[key];
      }
    };
    if (labelled) {
      map.rolls = function (drum, step) {
        if (map.at(drum, step).state === 'none') return [];
        return core.ROLL_HITS.filter(function (n) {
          var key = drum + ':' + step + ':roll' + n;
          if (!cache[key]) cache[key] = probe(base, patternIndex, drum, step, shareFor(cache), labelled, n);
          return cache[key].plays;
        });
      };
    }
    return map;
  }

  // The smallest changes that make room for a hit where there is none, as
  // the planner can name them: the same drum a step or two later or earlier
  // where it is heard. -> [{ kind: 'later' | 'earlier', steps, step }]
  var REACH = 4;   // steps either way to look [A: one beat]
  function suggestions(song, patternIndex, drum, step) {
    var rows = song.patterns[patternIndex].rows;
    var map = roomMap(song, patternIndex);
    var out = [];
    [['later', 1], ['earlier', -1]].forEach(function (dir) {
      for (var k = 1; k <= REACH; k++) {
        var to = step + dir[1] * k;
        if (to < 0 || to >= rows) break;
        if (map.at(drum, to).state !== 'none') { out.push({ kind: dir[0], steps: k, step: to }); break; }
      }
    });
    return out;
  }

  ui.drumModel = {
    LEVELS: LEVELS,
    NORMAL: NORMAL,
    levelOf: levelOf,
    rowsFor: rowsFor,
    cells: cells,
    at: at,
    toggle: toggle,
    setLevel: setLevel,
    rollAt: rollAt,
    setRoll: setRoll,
    hitsAt: hitsAt,
    removeHits: removeHits,
    putHits: putHits,
    moveHits: moveHits,
    copyHits: copyHits,
    hitsOfCells: hitsOfCells,
    barAt: barAt,
    barBeat: barBeat,
    pasteBeat: pasteBeat,
    beatHits: beatHits,
    beatOf: beatOf,
    findBeat: findBeat,
    useKit: useKit,
    roomMap: roomMap,
    suggestions: suggestions
  };
})();
