// SPDX-License-Identifier: GPL-3.0-or-later
// Edit-time planning, one block (docs/design/foundation.md 1.4 and 1.5;
// docs/02-architecture.md, "A block's plan written as cells"): the
// planner's answer for one block written into real tracker cells with their
// labels, and the planner's input rebuilt from those cells and labels, so a
// block planned again with no edit is written again cell for cell. Nothing
// live calls this yet: every song users open is still a song of parts and
// plays by the parts path (until the switch-over).
//
//   core.planCells.fromParts(song, pi, pace, before) -> { input, written }
//       the input of a block of parts (core.blockPlanWritten), with the
//       sequencer's `before` for the position (core.planBlockInput's rule)
//   core.planCells.input(song, pi, pace, before) -> { input, written }
//       the input rebuilt from the block's cells and labels: a note's pitch
//       and step from its head cell, its sound from the cell's sound, its
//       length from its record or its end cell, the chords from the block's
//       chord list (labels.chords), the hits from the labelled cells' `hit`;
//       `written` names the records (by id) in the shape
//       core.partColumns.piecesOf reads
//   core.planCells.intent(song, pi) -> { parts, ids }
//       the block's written intent in the shape of a block of parts (rows
//       and lengths), with each thing's record id: what Pro's edits on a
//       labelled block decide on (core.planEdits); never stored. Fill for
//       me's mark (a record's fill, a chord list entry's fill) is the
//       note's fill, as a block of parts holds it, and writtenAt puts it
//       back on the block it writes
//   core.planCells.writtenAt(song, pi, ctx, intent?) -> the pattern written
//       for one position, from the intent where given (its record ids kept)
//   core.planCells.write(song, pi, made) -> { unsaid: [{ key, why, ... }], ids }
//       made: { input, written, starts, plan?, rolls?, drums?, held?, dry? } (dry:
//       nothing written, only what the cells cannot say given; rolls: each hit's
//       roll as written, by its written name, as fromParts and input give;
//       drums: each hit's drum as written, the same way, which its cell names;
//       held: each Tune and Bass note's cells and own tone, the same way): plans the block (or takes
//       the plan given) and writes its labelled cells piece by piece
//       (core.partColumns.piecesOf) through core.labels.writeCell; `unsaid`
//       lists each written thing the cells cannot say yet, and why; `ids` the
//       record id of each written thing by its written key (not on a dry writing)
//   writtenAt writes the block's clash fixes with it where the fixes are
//       loaded (fixPass, below; docs/02-architecture.md, "Clash fixes written
//       with the edit")
//
// How a heard piece is written (one cell a channel and step):
//   a head on a step's first frame      { note, sound: { id }, volume }
//   a drum's turn, then a head          { note, sound, volume, hit }
//   a drum's turn, then the note going on (a rest piece)  { hit }
//   a drum's turn alone                 { note: 'off', hit }  (FMT-035)
//   a late start                        `delay` frames into the step
//   a note playing its Lite version     sound: { id, lite: true }
//   a note's glide from the note before effects: [{ type: 'portamento', delay, step }] (SND-028)
//   a note's written end                { note: 'release' } (the part's
//                                       fade from the note's level, FMT-036)
//   a note playing a song instrument    { note, <instrument>, volume, and
//                                       what its own step's cell holds }; its
//                                       later cells as rest cells, its end a
//                                       note off (as core.cellColumn plays it);
//                                       its own tone in its record's `tone`
// A cell's label names the note's record (head or rest), or for a hit alone
// the drum's record ({ part: 'drums' }, role drum); a hit beside a note is
// the Drums part's by its `hit` alone (its drum, level and roll are the
// cell's, FMT-035), so one cell carries one label.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var MELODIC = ['tune', 'bass'];
  // Note fields the planner takes that a cell naming a sound cannot hold yet
  // (the song check allows only a speed and a portamento beside a sound).
  var NOTE_ONLY = ['move', 'moves', 'toneSlide', 'onOff', 'buzzSlide', 'baseNoise', 'soundFrom', 'patternFrom', 'played'];
  // A note's portamento (SND-028) as its head cell's effect: the glide from
  // the note before on its column, which the sound run plays as the planner
  // plays it (from the note before in the block, or the last note of the
  // block before; at the song's start, with none, the note's own pitch).
  var portaEffect = function (x) { return { type: 'portamento', delay: x.delay, step: x.step }; };
  var portaOf = function (cell) {
    var fx = cell && Array.isArray(cell.effects) ? cell.effects.filter(function (e) { return e && e.type === 'portamento'; })[0] : null;
    return fx ? { delay: fx.delay, step: fx.step } : null;
  };
  var ID = /^[a-z][a-z0-9]{0,15}$/;
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
  var isSpeed = function (f) { return !!f && f.type === 'speed'; };

  // The list id of a part's sound (the one sounds list, FMT-033), or null.
  function partSoundId(song, part) {
    var all = song && song.palette && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    for (var i = 0; i < all.length; i++) if (all[i] && all[i].part === part && typeof all[i].id === 'string') return all[i].id;
    return null;
  }
  // The list id of the tone sound whose settings a note's own sound is
  // (EDT-027: the planner is handed the palette sound's settings), or null.
  function toneIdOf(song, settings) {
    var all = song && song.palette && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    var want = JSON.stringify(settings);
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e && e.kind === 'tone' && e.part === undefined && typeof e.id === 'string' && JSON.stringify(core.soundForm.settingsOf(e.sound)) === want) return e.id;
    }
    return null;
  }
  // A part's own channel volume (song.partLoudness), 15 where it has none.
  function partLoudness(song, part) {
    var l = song.partLoudness && song.partLoudness[part];
    return l === undefined ? 15 : l;
  }
  // The hit level whose loudness is `loud` (core.HIT_LOUDNESS), or null.
  function levelOf(loud) {
    var L = core.HIT_LOUDNESS;
    for (var k = 1; k <= 3; k++) if (L[k] === (loud === undefined ? 15 : loud)) return k;
    return null;
  }

  // ------------------------------------------------------------ inputs
  function fromParts(song, pi, pace, before) {
    var w = core.blockPlanWritten(song, pi, pace);
    var input = w.input;
    MELODIC.forEach(function (role) { if (input.parts[role]) delete input.parts[role].before; });
    if (before) Object.keys(before).forEach(function (role) { if (input.parts[role] && before[role]) input.parts[role].before = before[role]; });
    return { input: input, written: w.written, rolls: rollsOf(song.patterns[pi]), drums: drumsOf(song.patterns[pi]), held: heldOf(song, song.patterns[pi]) };
  }
  // The cells each Tune and Bass note holds (UIX-026: a part note takes in
  // its cells what a cell holds), as written: { part: { index: { cells,
  // tone } } }, a note of pattern.parts[part] by its index; `cells` with the
  // instrument its palette sound names on its own step where its own cell
  // names none (as the parts path plays it), `tone` its own palette tone.
  function heldOf(song, pattern) {
    var out = {};
    MELODIC.forEach(function (name) {
      var list = pattern && pattern.parts && Array.isArray(pattern.parts[name]) ? pattern.parts[name] : [];
      list.forEach(function (n, i) {
        var e = n && n.sound !== undefined ? core.listEntryOf(song, n.sound) : null;
        var inst = e && e.kind === 'instrument' && typeof e.sample === 'number' ? e.sample : null;
        if (!n || (!Array.isArray(n.cells) && inst === null)) return;
        var cells = Array.isArray(n.cells) ? clone(n.cells) : [];
        if (inst !== null) {
          if (!cells.length || cells[0].at !== 0) cells.unshift({ at: 0 });
          if (core.cellInstrument(song, cells[0]) === undefined) core.setCellInstrument(song, cells[0], inst);
        }
        var x = { cells: cells };
        if (e && e.kind === 'tone') x.tone = n.sound;
        (out[name] = out[name] || {})[i] = x;
      });
    });
    return out;
  }
  // Whether a note's held cells name a song instrument on its own step: it
  // plays as a tracker cell of that instrument plays (core.cellColumn), so
  // its cells say it exactly. A note holding cells over its own tone sound
  // plays that sound as an instrument under them (core.soundUnder): the
  // planner-made instrument, not written yet.
  function namesInstrument(song, held) {
    return !!held && held.cells.length > 0 && held.cells[0].at === 0 && core.cellInstrument(song, held.cells[0]) !== undefined;
  }
  // The fields of a cell a note's held cell holds (not its pitch, end,
  // loudness, drum's turn or late start: the record and the plan say those).
  var NOT_HELD = ['at', 'note', 'volume', 'hit', 'delay', 'release', 'releaseFrames'];
  // A speed effect is the step's tempo cell (it stays on its step), never a note's.
  function heldFields(cell, keepVolume) {
    var out = {};
    Object.keys(cell || {}).forEach(function (k) { if (NOT_HELD.indexOf(k) === -1 || (keepVolume && k === 'volume')) out[k] = clone(cell[k]); });
    if (Array.isArray(out.effects)) {
      out.effects = out.effects.filter(function (f) { return !isSpeed(f); });
      if (!out.effects.length) delete out.effects;
    }
    return out;
  }
  // A note's held cells without the noise or the envelope its instrument in
  // force does not use (ruled 22 December 2026): the planner writes such a
  // register only where a channel uses it, so nothing is heard either way,
  // and the cells are smaller.
  function usedOnly(song, held) {
    var inst;
    var cells = held.cells.map(function (c) {
      var id = core.cellInstrument(song, c);
      if (id !== undefined) inst = core.instrumentOf(song, id);
      var x = Object.assign({}, c);
      if (inst && x.noise !== undefined && !core.soundUsesNoise(inst)) delete x.noise;
      if (inst && x.envelope !== undefined && !core.soundUsesBuzz(inst)) delete x.envelope;
      return x;
    });
    return Object.assign({}, held, { cells: cells });
  }
  // The roll each written hit holds, as written (FMT-035): { index: count },
  // a hit of pattern.parts.drums by its index. A roll is written as written,
  // not as the quick hits a step plays: the cell machine fits it to its step
  // (core.rollFrames), so a short step needs no other cells (ruled 22 December 2026).
  // Each hit's drum as written, by its index (a hit naming a drum the kit
  // lacks plays the kit's nearest, core.resolveDrum, and its cell keeps the
  // drum it names, so another kit plays it again: Change kit keeps the rhythm).
  function drumsOf(pattern) {
    var out = {};
    var list = pattern && pattern.parts && Array.isArray(pattern.parts.drums) ? pattern.parts.drums : [];
    list.forEach(function (h, i) { if (h && typeof h.drum === 'string') out[i] = h.drum; });
    return out;
  }
  function rollsOf(pattern) {
    var out = {};
    var list = pattern && pattern.parts && Array.isArray(pattern.parts.drums) ? pattern.parts.drums : [];
    list.forEach(function (h, i) { if (h && typeof h.roll === 'number' && h.roll > 1) out[i] = h.roll; });
    return out;
  }

  // The block's labelled cells, by record: { id: { record, cells: [{ address,
  // column, row, role, cell }] } }, each record's cells by row; and every
  // labelled cell holding a hit, by row then channel.
  function recordsOf(pattern) {
    var L = pattern.labels;
    var out = {};
    var hits = [];
    if (!L || !L.notes) return { records: out, hits: hits };
    Object.keys(L.notes).forEach(function (id) { out[id] = { record: L.notes[id], cells: [] }; });
    Object.keys(L.cells || {}).forEach(function (key) {
      var at = core.labels.parseKey(key);
      var lab = L.cells[key];
      if (!at || !has(out, lab.id)) return;
      var list = core.labels.listAt(pattern, at.address, at.column);
      var x = { address: at.address, column: at.column, row: at.row, role: lab.role, id: lab.id, cell: list ? list[at.row] : null };
      out[lab.id].cells.push(x);
      if (x.cell && x.cell.hit) hits.push(x);
    });
    Object.keys(out).forEach(function (id) { out[id].cells.sort(function (a, b) { return a.row - b.row; }); });
    var place = function (x) { return core.songChips.indexOfAddress(x.address); };
    hits.sort(function (a, b) { return a.row - b.row || place(a) - place(b); });
    return { records: out, hits: hits };
  }
  // Whether a record's head cell names a song instrument (a note playing
  // it as a tracker cell does, its fields in its cells).
  function isInstrumentRecord(song, r) {
    var h = r.cells.filter(function (c) { return c.role === 'head'; })[0];
    return !!h && !!h.cell && typeof h.cell.note === 'number' && core.cellInstrument(song, h.cell) !== undefined;
  }
  // The step a hit is written on: its cell's, less the step a clash fix
  // moved it (its record's fix, core.labels.fixOf; foundation.md 1.4).
  function hitRow(x, recs) {
    var rec = x.role === 'drum' && has(recs, x.id) ? recs[x.id].record : null;
    var m = rec && rec.fix !== undefined ? core.labels.fixOf(rec.fix) : null;
    return m && m.kind === 'moved' ? x.row + (m.direction === 'later' ? -1 : 1) : x.row;
  }
  var headOf = function (r) { return r.cells.filter(function (c) { return c.role === 'head'; })[0] || null; };
  var endOf = function (r) { return r.cells.filter(function (c) { return c.cell && core.isNoteEnd(c.cell.note); }).pop() || null; };

  // The planner's input for the block, its parts read from the cells and
  // labels in place of pattern.parts; everything else (machine, length,
  // ways, order, clock, detune, levels) as for a block of parts.
  function input(song, pi, pace, before) {
    var pattern = song.patterns[pi];
    var shell = core.blockCopy(song, pi);
    shell.patterns[pi].parts = {};
    var base = core.blockPlanWritten(shell, pi, pace).input;
    var starts = core.rowStarts(song, pi, pace);
    var at = function (row) { return starts[Math.min(row, starts.length - 1)]; };
    var got = recordsOf(pattern);
    var recs = got.records;
    var ids = Object.keys(recs);
    var written = {};
    var parts = {};
    var asParts = null;
    MELODIC.forEach(function (name) {
      var notes = [];
      var names = [];
      ids.forEach(function (id) {
        var r = recs[id];
        if (r.record.part !== name) return;
        var head = headOf(r);
        if (!head || !head.cell) return;
        var end = endOf(r);
        var length = r.record.length !== undefined ? r.record.length : end ? end.row - head.row : pattern.rows - head.row;
        var n = { note: head.cell.note, on: at(head.row), off: at(head.row + length) };
        // A note naming a sound of the list other than its part's plays it (its own sound, EDT-027).
        var sid = head.cell.sound && typeof head.cell.sound === 'object' ? head.cell.sound.id : undefined;
        var e = sid !== undefined && sid !== partSoundId(song, name) ? core.listEntryOf(song, sid) : null;
        if (e && e.kind === 'tone') n.sound = core.soundForm.settingsOf(e.sound);
        if (head.cell.volume !== undefined && head.cell.volume !== partLoudness(song, name)) n.loudness = head.cell.volume;
        var porta = portaOf(head.cell);
        if (porta) n.portamento = porta;
        notes.push(n);
        names.push(id);
      });
      if (!notes.length) return;
      // A part with a note playing a song instrument (its cells name one) is
      // read as the parts path reads the same notes (core.blockPlanWritten
      // on the block's intent): the frames its cells play go with it.
      if (names.some(function (id) { return isInstrumentRecord(song, recs[id]); })) {
        if (!asParts) {
          var sh = core.blockCopy(song, pi);
          sh.patterns[pi].parts = intent(song, pi).parts;
          asParts = core.blockPlanWritten(sh, pi, pace).input;
        }
        parts[name] = asParts.parts[name];
        written[name] = names;
        return;
      }
      parts[name] = { sound: core.partSoundOf(song, name).sound, notes: notes };
      if (partLoudness(song, name) !== 15) parts[name].loudness = partLoudness(song, name);
      // Thicken's mark on the part's sound, as a block of parts gives it (SND-019).
      if (core.thickenOf(song, name)) parts[name].thicken = core.thickenOf(song, name);
      written[name] = names;
    });
    var chordList = pattern.labels && Array.isArray(pattern.labels.chords) ? pattern.labels.chords : [];
    if (chordList.length) {
      var loudC = partLoudness(song, 'chords');
      parts.chords = { sound: core.partSoundOf(song, 'chords').sound, chords: chordList.map(function (c) {
        var x = { notes: c.notes.slice(), on: at(c.row), off: at(c.row + c.length) };
        var head = c.id && recs[c.id] ? headOf(recs[c.id]) : null;
        var loud = head && head.cell ? head.cell.volume : undefined;
        if (loud !== undefined && loud !== loudC) x.loudness = loud;
        return x;
      }) };
      if (loudC !== 15) parts.chords.loudness = loudC;
      if (core.thickenOf(song, 'chords')) parts.chords.thicken = core.thickenOf(song, 'chords');
      written.chords = chordList.map(function (c) { return { row: c.row, indexes: [c.id || null] }; });
    }
    // The hits: every labelled cell's `hit`, by row; a roll's quick hits after them.
    var asWritten = {};
    var drumNames = {};
    if (got.hits.length) {
      var kit = core.kitOf(song);
      var named = {};
      kit.drums.forEach(function (k) { named[k.id] = { role: k.role, frames: k.frames }; });
      var hits = [];
      var wr = [];
      var rolls = [];
      got.hits.forEach(function (x) {
        var h = x.cell.hit;
        var own = core.listEntryOf(song, h.id);
        var y = { drum: core.resolveDrum(kit, h.id), on: at(hitRow(x, recs)) };
        if (own && own.kind === 'drum' && own.kit === undefined) {
          y.drum = 'own:' + own.id;
          named[y.drum] = { role: own.drum.role, frames: core.soundForm.drumView(own.drum).frames };
        }
        var loud = core.HIT_LOUDNESS[h.level === undefined ? 2 : h.level];
        if (loud !== 15) y.loudness = loud;
        var name = x.role === 'drum' ? x.id : core.labels.keyOf(x.address, x.column, x.row);
        hits.push(y);
        wr.push({ index: name, roll: false });
        if (h.roll) { rolls.push({ hit: y, row: hitRow(x, recs), roll: h.roll, name: name, index: hits.length - 1 }); asWritten[name] = h.roll; }
        drumNames[name] = h.id;
      });
      rolls.forEach(function (r) {
        var from = at(r.row);
        var frames = (r.row + 1 < starts.length ? at(r.row + 1) : from + 1) - from;
        core.rollFrames(frames, r.roll).slice(1).forEach(function (off) {
          var extra = { drum: r.hit.drum, on: from + off, rollOf: r.index };
          if (r.hit.loudness !== undefined) extra.loudness = r.hit.loudness;
          hits.push(extra);
          wr.push({ index: r.name, roll: true });
        });
      });
      parts.drums = { kit: named, hits: hits };
      written.drums = wr;
    }
    // In the order blockPlanAlone writes them.
    ['tune', 'bass', 'chords', 'drums'].forEach(function (k) { if (parts[k]) base.parts[k] = parts[k]; });
    MELODIC.forEach(function (role) { if (base.parts[role]) delete base.parts[role].before; });
    if (before) Object.keys(before).forEach(function (role) { if (base.parts[role] && before[role]) base.parts[role].before = before[role]; });
    // The cells of each note playing a song instrument, by record id (fromParts' held).
    var heldNow = {};
    if (asParts) {
      var it = intent(song, pi);
      MELODIC.forEach(function (name) {
        (it.parts[name] || []).forEach(function (n, i) {
          if (!n.cells || !it.ids[name][i]) return;
          var x = { cells: n.cells };
          if (n.sound !== undefined) x.tone = n.sound;
          (heldNow[name] = heldNow[name] || {})[it.ids[name][i]] = x;
        });
      });
    }
    return { input: base, written: written, rolls: asWritten, drums: drumNames, held: heldNow };
  }

  // The written intent of a labelled block, in the shape of a block of
  // parts (pattern.parts: rows and lengths, as core.blockPlanWritten reads
  // them), so the edits of a block of parts (core.partCells) decide on it
  // as they decide on parts (core.planEdits). Read from the cells and labels
  // as input() reads them: a note from its record and head cell (pitch,
  // step, its own sound where it is not its part's, its loudness where it
  // is not its part's, its glide); a chord from the chord list (one note a
  // pitch, the loudness its cell's); a hit from each labelled cell's `hit`
  // (its drum, level and roll; a drum of the song's own list as its sound).
  // -> { parts: { tune?, bass?, chords?, drums? }, ids: { part: [record id
  // or null, by place in parts[part]] } }. Never stored: pattern.parts is
  // not written.
  function intent(song, pi) {
    var pattern = song.patterns[pi];
    var got = recordsOf(pattern);
    var recs = got.records;
    var parts = {};
    var ids = {};
    var put = function (part, x, id) {
      (parts[part] = parts[part] || []).push(x);
      (ids[part] = ids[part] || []).push(id === undefined ? null : id);
    };
    MELODIC.forEach(function (name) {
      Object.keys(recs).forEach(function (id) {
        var r = recs[id];
        if (r.record.part !== name) return;
        var head = headOf(r);
        if (!head || !head.cell) return;
        var end = endOf(r);
        var n = { row: head.row, length: r.record.length !== undefined ? r.record.length : end ? end.row - head.row : pattern.rows - head.row, note: head.cell.note };
        var sid = head.cell.sound && typeof head.cell.sound === 'object' ? head.cell.sound.id : undefined;
        var e = sid !== undefined && sid !== partSoundId(song, name) ? core.listEntryOf(song, sid) : null;
        if (e && e.kind === 'tone') n.sound = sid;
        if (head.cell.volume !== undefined && head.cell.volume !== partLoudness(song, name)) n.loudness = head.cell.volume;
        if (r.record.fill === true) n.fill = true;
        if (Array.isArray(r.record.keep)) n.keep = r.record.keep.slice();
        if (isInstrumentRecord(song, r)) {
          // A note playing a song instrument: its own step's cell and the
          // later cells of its record are the note's cells; its own tone
          // (not shown as the cell's sound) is the record's.
          n.cells = [Object.assign({ at: 0 }, heldFields(head.cell))];
          r.cells.forEach(function (c) {
            if (c.role !== 'rest' || !c.cell || c.row <= head.row || c.row >= head.row + n.length) return;
            var x = heldFields(c.cell, true);
            if (Object.keys(x).length) n.cells.push(Object.assign({ at: c.row - head.row }, x));
          });
          if (typeof r.record.tone === 'string') n.sound = r.record.tone;
          put(name, n, id);
          return;
        }
        var porta = portaOf(head.cell);
        if (porta) n.portamento = porta;
        put(name, n, id);
      });
    });
    var chordList = pattern.labels && Array.isArray(pattern.labels.chords) ? pattern.labels.chords : [];
    chordList.forEach(function (c) {
      var head = c.id && recs[c.id] ? headOf(recs[c.id]) : null;
      var loud = head && head.cell ? head.cell.volume : undefined;
      c.notes.forEach(function (note) {
        var n = { row: c.row, length: c.length, note: note };
        if (loud !== undefined && loud !== partLoudness(song, 'chords')) n.loudness = loud;
        if (c.fill === true || (Array.isArray(c.fill) && c.fill.indexOf(note) !== -1)) n.fill = true;
        if (Array.isArray(c.keep)) n.keep = c.keep.slice();
        put('chords', n, c.id);
      });
    });
    // What the cells cannot carry (labels.aside): a hit beside a note that
    // a fix moved or the user kept takes the entry's id, step and keep; a
    // thing no cell plays is read from its entry as written.
    var aside = pattern.labels && Array.isArray(pattern.labels.aside) ? pattern.labels.aside : [];
    var used = {};
    var besideOf = function (x) {
      for (var i = 0; i < aside.length; i++) {
        var e = aside[i];
        if (e.silent || e.part !== 'drums' || used[e.id] || e.drum !== x.cell.hit.id) continue;
        var m = e.fix !== undefined ? core.labels.fixOf(e.fix) : null;
        if (e.row + (m && m.kind === 'moved' ? (m.direction === 'later' ? 1 : -1) : 0) !== x.row) continue;
        used[e.id] = true;
        return e;
      }
      return null;
    };
    got.hits.forEach(function (x) {
      var h = x.cell.hit;
      var own = core.listEntryOf(song, h.id);
      var d = { row: hitRow(x, recs), drum: h.id };
      if (own && own.kind === 'drum' && own.kit === undefined) d.sound = h.id;
      if (h.level !== undefined && h.level !== 2) d.level = h.level;
      if (h.roll) d.roll = h.roll;
      var id = x.role === 'drum' ? x.id : null;
      var e = id ? null : besideOf(x);
      if (e) { id = e.id; d.row = e.row; }
      var keep = e ? e.keep : id && has(recs, id) ? recs[id].record.keep : undefined;
      if (Array.isArray(keep)) d.keep = keep.slice();
      put('drums', d, id);
    });
    aside.forEach(function (e) {
      if (!e.silent) return;
      var n = {};
      Object.keys(e).forEach(function (k) { if (ASIDE_OWN.indexOf(k) === -1) n[k] = clone(e[k]); });
      put(e.part, n, e.id);
    });
    return { parts: parts, ids: ids };
  }
  // An aside entry's own fields (the rest are the thing as written).
  var ASIDE_OWN = ['id', 'part', 'fix', 'silent', 'typed'];
  // A block of parts' input with its written names given as the record ids
  // of an intent (by place in its parts lists), so the writer keeps every
  // record's id; a thing with no id keeps its place, and the writer gives it
  // the next free id.
  function named(made, ids) {
    var w = made.written;
    var idOf = function (part, i) { var x = ids[part] && ids[part][i]; return typeof x === 'string' ? x : i; };
    MELODIC.forEach(function (name) { if (w[name]) w[name] = w[name].map(function (i) { return idOf(name, i); }); });
    if (w.chords) w.chords = w.chords.map(function (c) {
      var id = c.indexes.map(function (i) { return idOf('chords', i); }).filter(function (x) { return typeof x === 'string'; })[0];
      return id ? { row: c.row, indexes: [id] } : c;
    });
    if (w.drums) w.drums = w.drums.map(function (d) { return { index: idOf('drums', d.index), roll: d.roll }; });
    var rolls = {};
    Object.keys(made.rolls || {}).forEach(function (i) { rolls[idOf('drums', Number(i))] = made.rolls[i]; });
    made.rolls = rolls;
    var drums = {};
    Object.keys(made.drums || {}).forEach(function (i) { drums[idOf('drums', Number(i))] = made.drums[i]; });
    made.drums = drums;
    var held = {};
    Object.keys(made.held || {}).forEach(function (part) {
      held[part] = {};
      Object.keys(made.held[part]).forEach(function (i) { held[part][idOf(part, Number(i))] = made.held[part][i]; });
    });
    made.held = held;
    return made;
  }

  // ------------------------------------------------ chords played in turn
  // A chord the plan plays in turn on one channel (FMT-038; D0k, 22 December
  // 2026) is written as its cell's note plus an ornament of the chord's
  // steps, from the song's one ornaments list (the one the tracker and PT3
  // use): the same steps reuse one ornament, and the list holds at most
  // core.SONG_LIMITS.ornaments (the empty one included; FMT-039: PT3's 16
  // is PT3's own, its export says so). The steps are read
  // from the plan itself: on each frame the chord is the voice heard on its
  // channel, the pitch it plays less the cell's note (and less the step of
  // the sound's own chord pattern, which a chord part does not play: its
  // notes in turn take its place), by the place the ornament has reached
  // then (core.ornamentStep: one step a frame from the note's start, or its
  // start again after a drum's turn). Where the steps change partway (the
  // chord's notes left to the Tune or the Bass change, or the turn goes past
  // the 64 steps an ornament holds and then holds one note), a later cell
  // of the chord on the step it changes changes the ornament from there: a
  // cell of its own where none is written, else the chord's own cell there
  // (a drum's turn, its release). Nothing else changes.
  // The writer splits at PT3's 64 steps, not the song's 255 (FMT-038: "an ornament longer than 64
  // steps is split"), so a planned song stays one PT3 can hold [P: docs/specs/pt3-spec.md section 10].
  var MOST_STEPS = core.PT3_LIMITS.ornamentLength;
  // The shortest ornament ({ steps, loop }, at most MOST_STEPS steps) that
  // plays `want[p]` at every place p given (a place not given may be
  // anything), or null where none does. `from` (optional) the length to
  // start looking at: a longer list of places is never held by a shorter one.
  function loopFit(want, from) {
    var places = Object.keys(want).map(Number);
    for (var len = from || 1; len <= MOST_STEPS; len++) {
      for (var loop = 0; loop < len; loop++) {
        var steps = new Array(len);
        var ok = true;
        for (var i = 0; i < places.length && ok; i++) {
          var p = places[i];
          var q = p < len ? p : loop + (p - loop) % (len - loop);
          if (steps[q] === undefined) steps[q] = want[p];
          else if (steps[q] !== want[p]) ok = false;
        }
        if (!ok) continue;
        // A place no frame reaches takes the step before it (the first given, at the start).
        var first = 0;
        for (var j = 0; j < len; j++) if (steps[j] !== undefined) { first = steps[j]; break; }
        for (var k = 0; k < len; k++) if (steps[k] === undefined) steps[k] = k ? steps[k - 1] : first;
        return { steps: steps, loop: loop, len: len };
      }
    }
    return null;
  }
  // Whether ornament `o` ({ steps, loop }) plays `want[p]` at every place p given.
  function playsWant(o, want) {
    var n = o.steps.length;
    return Object.keys(want).every(function (k) {
      var p = Number(k);
      var q = p < n ? p : o.loop + (p - o.loop) % (n - o.loop);
      return o.steps[q] === want[p];
    });
  }
  // The ornament of the song's list playing `x` ({ steps, loop }, the
  // shortest that plays `want`): one with the same steps and loop, else one
  // already there that plays `want` at every place given (a place not given
  // is a frame the chord is not heard on its channel), else a new one at the
  // end while the list has room; with the list full
  // (core.SONG_LIMITS.ornaments), in the place of the lowest-numbered one no
  // cell names and this writing has not given (freeOrnament), so every
  // ornament a cell names keeps its number and a chord is never left
  // unwritten while one is unused; null where every one is named. `named()`
  // gives which ornaments the song's cells name (the writer's, with the
  // block's own labelled cells taken out, as it writes them again). An
  // ornament of no steps but 0 is 0.
  function ornamentFor(song, x, want, named) {
    if (x.steps.every(function (v) { return v === 0; })) return 0;
    var list = song.ornaments;
    var given = givenOf(list);
    var got = (function () {
      var i;
      for (i = 1; i < list.length; i++) {
        var o = list[i];
        if (o && o.loop === x.loop && o.steps.length === x.steps.length && o.steps.every(function (v, k) { return v === x.steps[k]; })) return i;
      }
      for (i = 1; want && i < list.length; i++) {
        if (list[i] && Array.isArray(list[i].steps) && list[i].steps.length && playsWant(list[i], want)) return i;
      }
      var made = { name: '', loop: x.loop, steps: x.steps.slice() };
      if (list.length < core.SONG_LIMITS.ornaments) { list.push(made); return list.length - 1; }
      var free = freeOrnament(named(), given);
      if (free === -1) return null;
      list[free] = made;
      return free;
    })();
    if (got) given.add(got);
    return got;
  }
  // The ornaments the writing under way has given (by the list they are in),
  // so that, with the list full, a later chord of the same writing (or a
  // later position's writing of the same place) never takes a number one
  // already holds before its cells are in the song.
  var writing = null;
  function givenOf(list) {
    if (!writing || writing.list !== list) return new Set();
    return writing.given;
  }
  // fn() run as one writing of the song's ornaments list: what it gives stays
  // taken until it ends. A writing inside another of the same list is part of it.
  function asOneWriting(list, fn) {
    if (writing && writing.list === list) return fn();
    var outer = writing;
    writing = { list: list, given: new Set() };
    try { return fn(); } finally { writing = outer; }
  }
  // The lowest-numbered ornament (from 1) not `named` (core.songWalk.ornamentsNamed's
  // shape) and not in `given`, or -1.
  function freeOrnament(named, given) {
    for (var i = 1; i < named.length; i++) if (!named[i] && !given.has(i)) return i;
    return -1;
  }
  // A copy of the song whose block pi holds no labelled cell (the writer's
  // first step, core.labels.writeCell), the song itself unchanged.
  function withoutLabelled(song, pi) {
    var s = {};
    Object.keys(song).forEach(function (k) { s[k] = song[k]; });
    s.patterns = song.patterns.slice();
    s.patterns[pi] = clone(song.patterns[pi]);
    var L = s.patterns[pi].labels;
    if (L && L.cells) Object.keys(L.cells).forEach(function (key) {
      var a = core.labels.parseKey(key);
      if (a) core.labels.writeCell(s, pi, a, null, null);
    });
    return s;
  }
  // The step of a sound's own chord pattern `a` frames into a note (the
  // lane form's rule, core.soundForm), 0 for a sound with none.
  function patternStep(s, a) {
    var x = s && s.arp;
    if (!x || (x.frames !== undefined && a >= x.frames)) return 0;
    return x.steps[Math.floor(a / x.speed) % x.steps.length];
  }
  // The ornaments a writing added (from `from` on) and left unnamed (a
  // position's result not kept) are taken out of the list, every later one
  // renumbered (core.songWalk.renumberOrnaments). An ornament the song had
  // before stays, named or not: one no cell names any more is left out
  // only by an export (FMT-038, FMT-039), so a rewrite never renumbers the
  // ornaments a song already has.
  function tidyOrnaments(song, from) {
    var named = core.songWalk.ornamentsNamed(song);
    var map = [];
    var next = 0;
    var gone = false;
    named.forEach(function (used, i) {
      var drop = i > 0 && !used && i >= from;
      map.push(drop ? -1 : next++);
      if (drop) gone = true;
    });
    if (!gone) return;
    core.songWalk.renumberOrnaments(song, map);
    song.ornaments = song.ornaments.filter(function (o, i) { return map[i] !== -1; });
  }
  // at: the writer's work so far ({ plan, input, written, starts, pieces,
  // cellsAt, labelsAt (by 'channel:row'), byKey, rows }); say(key, why,
  // extra): what the cells cannot say. Each chord cell holding a note gets
  // its ornament, and each change its cell.
  function chordTurns(song, at, say) {
    var inp = at.input;
    if (!inp.parts.chords) return;
    var plan = at.plan;
    var starts = at.starts;
    var sound = inp.parts.chords.sound;
    var chordKey = {};
    (at.written.chords || []).forEach(function (c, i) { chordKey['chords:' + i] = 'chords:' + c.row; });
    var rowOf = function (f) {
      for (var r = 0; r < starts.length - 1; r++) if (starts[r + 1] > f) return r;
      return starts.length - 2;
    };
    var labelKey = function (place) { var l = at.labelsAt[place]; return l ? l.key.key : null; };
    Object.keys(at.cellsAt).forEach(function (place) {
      var cell = at.cellsAt[place];
      var key = labelKey(place);
      if (!key || key.indexOf('chords:') !== 0 || typeof cell.note !== 'number' || cell.sound === undefined) return;
      var x = place.split(':').map(Number);
      var ch = x[0];
      var row = x[1];
      var from = starts[row] + (cell.delay || 0);
      // The note goes on to the next cell on its channel holding a note or
      // a note off, or another's note end; the steps between where its
      // ornament may change (no cell there, or the chord's own).
      var end = at.rows;
      var free = {};
      for (var r = row + 1; r < at.rows; r++) {
        var c = at.cellsAt[ch + ':' + r];
        var own = labelKey(ch + ':' + r) === key;
        if (c && (typeof c.note === 'number' || c.note === 'off' || (c.note !== undefined && !own))) { end = r; break; }
        if (!c || own) free[r] = true;
      }
      var to = starts[end];
      // The pitch each frame of it plays, by its age (the plan's voice).
      var frames = [];
      for (var f = from; f < to; f++) {
        var src = plan.sources[f] && plan.sources[f][ch];
        var v = plan.voices[f] && plan.voices[f][ch];
        if (typeof src !== 'string' || chordKey[src.split('+')[0]] !== key || !v || typeof v.note !== 'number' || typeof v.age !== 'number') continue;
        var age = Math.min(v.age, f - from);
        frames.push({ f: f, start: f - age, want: v.note - cell.note - patternStep(sound, age) });
      }
      if (!frames.some(function (y) { return y.want !== 0; })) return;
      if (sound && sound.arp && sound.ranges) { say(key, 'a chord in turn in a sound with ranges and a chord pattern', { channel: ch, row: row }); return; }
      // Spans: from the cell, and from each later step it changes on.
      var spans = [{ row: row, at: from, want: {}, fit: null }];
      var fail = null;
      var byRow = [];
      frames.forEach(function (y) {
        var r = rowOf(y.f);
        if (!byRow.length || byRow[byRow.length - 1].row !== r) byRow.push({ row: r, list: [] });
        byRow[byRow.length - 1].list.push(y);
      });
      var tryAdd = function (span, list) {
        var want = Object.assign({}, span.want);
        for (var i = 0; i < list.length; i++) {
          var p = list[i].f - Math.max(list[i].start, span.at);
          if (want[p] !== undefined && want[p] !== list[i].want) return null;
          want[p] = list[i].want;
        }
        var fit = loopFit(want, span.fit ? span.fit.len : 1);
        return fit ? { want: want, fit: fit } : null;
      };
      byRow.forEach(function (g) {
        if (fail) return;
        var cur = spans[spans.length - 1];
        var got = tryAdd(cur, g.list);
        if (!got && g.row !== cur.row && free[g.row]) {
          cur = { row: g.row, at: starts[g.row], want: {}, fit: null };
          spans.push(cur);
          got = tryAdd(cur, g.list);
        }
        if (!got) { fail = 'a chord in turn whose steps change where no cell can change them'; return; }
        cur.want = got.want;
        cur.fit = got.fit;
      });
      if (fail) { say(key, fail, { channel: ch, row: row }); return; }
      var given = spans.map(function (sp) { return sp.fit ? ornamentFor(song, sp.fit, sp.want, at.named) : 0; });
      if (given.some(function (n) { return n === null; })) { say(key, 'a chord in turn with no room in the song\'s ' + core.SONG_LIMITS.ornaments + ' ornaments', { channel: ch, row: row }); return; }
      spans.forEach(function (sp, i) {
        if (i === 0) { if (given[0]) cell.ornament = given[0]; return; }
        var place2 = ch + ':' + sp.row;
        if (at.cellsAt[place2]) at.cellsAt[place2].ornament = given[i];
        else {
          at.cellsAt[place2] = { ornament: given[i] };
          at.labelsAt[place2] = { key: at.byKey[key], role: 'rest' };
        }
      });
    });
  }

  // ------------------------------------------------------------ the writer
  function write(song, pi, made) {
    var pattern = song.patterns[pi];
    var inp = made.input;
    var w = made.written;
    var plan = made.plan || App.allocator.plan(inp);
    var starts = made.starts;
    var last = starts[starts.length - 1];
    var pieces = core.partColumns.piecesOf(plan, inp, w, starts).pieces.filter(function (p) { return p.heard; });
    var unsaid = [];
    var say = function (key, why, extra) { unsaid.push(Object.assign({ key: key, why: why }, extra || {})); };
    var rowOf = function (frame) {
      for (var r = 0; r < starts.length - 1; r++) if (starts[r + 1] > frame) return r;
      return starts.length - 2;
    };
    // The written length in steps of a thing ending on frame `off`, from `row`.
    var lengthOf = function (off, row) { var i = starts.indexOf(off); return (i < 0 ? rowOf(off) + 1 : i) - row; };

    // A cell names its part's sound by its id in the song's one sounds list
    // (FMT-033): a part playing the sound the song does not hold a copy of
    // yet (a part's default) is given its copy first, as a save does
    // (core.withCopies); nothing heard changes.
    // made.dry: nothing is written (the song, its block and its lists stay
    // as they are; the ornaments are looked for in a copy of the list):
    // only what the cells cannot say is given back (the room maps ask it).
    var dry = made.dry === true;
    if (!dry && MELODIC.concat(['chords']).some(function (k) { return inp.parts[k] && !partSoundId(song, k); })) {
      var copies = core.withCopies(song);
      if (copies) core.setPartSounds(song, copies);
    }
    // A step's tempo (a speed effect on a channel's cell) stays on its step:
    // a cell written there keeps it beside what it holds, and where none is
    // written it stays a tempo cell (the song check allows a speed beside a sound).
    var speeds = {};
    core.songChips.cellAddresses(pattern).forEach(function (a, ch) {
      core.songChips.cellsAt(pattern, a).forEach(function (c, row) {
        var sp = c && Array.isArray(c.effects) ? c.effects.filter(isSpeed) : [];
        if (sp.length) speeds[ch + ':' + row] = clone(sp);
      });
    });
    // The block's labelled cells go first: the plan writes them again. The
    // labels are tidied once at the end, as tidying after each cell leaves
    // them (cells are only taken away here, so what one tidy takes the last does).
    var untidy = { tidy: false };
    var cleared = false;
    if (!dry && pattern.labels && pattern.labels.cells) Object.keys(pattern.labels.cells).forEach(function (key) {
      var a = core.labels.parseKey(key);
      if (!a) return;
      // A key written as it is read took a label (writeCell tidied then).
      if (core.labels.writeCell(song, pi, a, null, null, null, untidy) === key) cleared = true;
      var ch = a.column === 0 ? core.songChips.indexOfAddress(a.address) : -1;
      if (ch >= 0 && speeds[ch + ':' + a.row]) core.labels.writeCell(song, pi, a, { effects: clone(speeds[ch + ':' + a.row]) }, null, null, untidy);
    });
    if (cleared && pattern.labels) core.labels.tidy(pattern);
    // The chord list and the aside list are written again with the cells (write, markFixes).
    if (!dry && pattern.labels) { delete pattern.labels.chords; delete pattern.labels.aside; }

    // Each written thing of the input by its written key (piecesOf's), in
    // the order the input lists them: { key, part, name, thing }.
    var keys = [];
    var byKey = {};
    var add = function (k) { if (!byKey[k.key]) { byKey[k.key] = k; keys.push(k); } };
    MELODIC.forEach(function (name) { (w[name] || []).forEach(function (n, i) { add({ key: name + ':' + n, part: name, name: n, thing: inp.parts[name].notes[i] }); }); });
    (w.chords || []).forEach(function (c, i) { add({ key: 'chords:' + c.row, part: 'chords', name: c.indexes.length === 1 ? c.indexes[0] : null, thing: inp.parts.chords.chords[i] }); });
    (w.drums || []).forEach(function (d, i) { if (!d.roll) add({ key: 'drums:' + d.index, part: 'drums', name: d.index, thing: inp.parts.drums.hits[i] }); });
    ['counter', 'echo'].forEach(function (k) { if (inp.parts[k]) say(k, 'the ' + k + ' part (written with the cross-part decisions)'); });
    // A record id for each: its own where the input was rebuilt from
    // records, else the next free in the song (n1, n2 ...).
    var most = 0;
    var mark = function (id) { var m = /^n([0-9]+)$/.exec(id); if (m) most = Math.max(most, Number(m[1])); };
    song.patterns.forEach(function (p, i) {
      if (i === pi || !p || !p.labels) return;
      if (p.labels.notes) Object.keys(p.labels.notes).forEach(mark);
      (p.labels.aside || []).forEach(function (e) { if (e && typeof e.id === 'string') mark(e.id); });
    });
    keys.forEach(function (k) { if (typeof k.name === 'string' && ID.test(k.name)) mark(k.name); });
    var idOf = function (k) {
      if (!k.id) k.id = typeof k.name === 'string' && ID.test(k.name) ? k.name : 'n' + (most += 1);
      return k.id;
    };

    // A note the planner plays without its own hiss (another part holds the
    // one noise, decision no-hiss) or out of tune: no cell field says it yet.
    (plan.report && plan.report.decisions || []).forEach(function (d) {
      if (d.what !== 'no-hiss' && d.what !== 'out-of-tune' && d.what !== 'lost') return;
      // A glide with no note before plays the note's own pitch: so does its cell, with no note before on its column.
      if (d.what === 'lost' && d.feature === 'portamento' && d.why === 'no-note-before') return;
      var list = w[d.part];
      var name = list && d.note !== undefined ? (d.part === 'chords' ? list[d.note] && list[d.note].row : list[d.note]) : undefined;
      say(name === undefined ? d.part : d.part + ':' + name, d.what === 'no-hiss' ? 'played without its hiss (another part holds the noise)' : d.what === 'lost' ? 'a feature its Lite version does not play' : 'played out of tune', { frames: d.frames });
    });
    // The pitches the plan plays a chord on with on a channel (its voice's notes over its pieces there).
    var chordPitches = function (key, ch) {
      var out = [];
      pieces.forEach(function (p) {
        if (p.key !== key || p.channel !== ch) return;
        for (var f = p.from; f < p.to; f++) {
          var v = plan.voices[f] && plan.voices[f][ch];
          if (v && typeof v.note === 'number' && out.indexOf(v.note) === -1) out.push(v.note);
        }
      });
      return out.sort(function (x, y) { return x - y; });
    };
    var chordNote = function (p) { var all = chordPitches(p.key, p.channel); return all.length ? all[0] : p.note; };
    var heardKeys = {};
    pieces.forEach(function (p) { if (p.key) heardKeys[p.key] = true; });
    keys.forEach(function (k) { if (!heardKeys[k.key] && k.part !== 'chords') say(k.key, 'not heard anywhere: no cell can hold it'); });

    // The pieces starting in each channel's step.
    var byPlace = {};
    pieces.forEach(function (p) {
      if (p.role === 'thicken' || p.role === 'echo' || p.role === 'counter') { say(p.key, p.role + ' (written with the cross-part decisions)', { channel: p.channel, from: p.from }); return; }
      if (!p.key) { say(null, 'a piece naming nothing written', { channel: p.channel, from: p.from }); return; }
      var k = p.channel + ':' + p.row;
      (byPlace[k] = byPlace[k] || []).push(p);
    });
    var cellsAt = {};
    var labelsAt = {};
    var volumeNow = [null, null, null];
    // The cells a Tune or Bass note holds (made.held, by its written name),
    // the later cells of notes playing a song instrument, and those notes' keys.
    var heldUsed = {};
    var heldOfKey = function (k) {
      var h = made.held && made.held[k.part];
      if (!h || !has(h, String(k.name))) return null;
      if (!has(heldUsed, k.key)) heldUsed[k.key] = namesInstrument(song, h[k.name]) ? usedOnly(song, h[k.name]) : h[k.name];
      return heldUsed[k.key];
    };
    var laterCells = [];
    var playedKeys = {};
    Object.keys(byPlace).sort(function (a, b) {
      var x = a.split(':').map(Number);
      var y = b.split(':').map(Number);
      return x[1] - y[1] || x[0] - y[0];
    }).forEach(function (k) {
      var list = byPlace[k].sort(function (a, b) { return a.from - b.from; });
      var ch = list[0].channel;
      var row = list[0].row;
      var stepAt = starts[row];
      var drums = list.filter(function (p) { return p.source.part === 'drums'; });
      var hitsHere = drums.filter(function (p) { return !p.source.roll; });
      var notes = list.filter(function (p) { return p.source.part !== 'drums'; });
      // A roll's quick hits are the written hit's, in its own cell.
      if (!hitsHere.length && !notes.length) return;
      if (hitsHere.length > 1 || notes.length > 1) { list.forEach(function (p) { say(p.key, 'two starts of one kind in one step on one channel', { channel: ch, row: row }); }); return; }
      var d = hitsHere[0];
      var n = notes[0];
      var cell = {};
      var label = null;
      if (d) {
        if (d.from !== stepAt) { say(d.key, 'a hit off its step\'s first frame', { channel: ch, row: row }); return; }
        var hk = byKey[d.key];
        var hit = hk.thing;
        // A kit drum as written (made.drums), else as the plan plays it.
        var ownDrum = hit.drum.indexOf('own:') === 0;
        var h = { id: ownDrum ? hit.drum.slice(4) : made.drums && has(made.drums, String(d.source.index)) ? made.drums[d.source.index] : hit.drum };
        var level = levelOf(hit.loudness);
        if (level === null) { say(d.key, 'a hit at a loudness no level gives', { channel: ch, row: row }); return; }
        if (level !== 2) h.level = level;
        // The roll as written (made.rolls), else as many hits as the step plays.
        var rolls = made.rolls && has(made.rolls, String(d.source.index)) ? made.rolls[d.source.index] - 1 : (w.drums || []).filter(function (x) { return x.roll && String(x.index) === String(d.source.index); }).length;
        if (rolls) h.roll = rolls + 1;
        cell.hit = h;
        label = { key: hk, role: 'drum' };
      }
      if (n) {
        var nk = byKey[n.key];
        var thing = nk.thing;
        var part = n.source.part;
        if (n.role === 'head') {
          if (rowOf(thing.on) !== row) say(n.key, 'heard first on a later step than written', { channel: ch, row: row });
          NOTE_ONLY.forEach(function (f) { if (thing[f] !== undefined && !(f === 'played' && heldOfKey(nk))) say(n.key, 'a note\'s own ' + f + ' (no cell form beside a sound yet)', { channel: ch, row: row }); });
        }
        var held = part !== 'chords' ? heldOfKey(nk) : null;
        if (held && !namesInstrument(song, held)) say(n.key, 'a note\'s own cells over its own sound (the planner-made instrument, not written yet)', { channel: ch, row: row });
        if (held && namesInstrument(song, held) && (n.role === 'head' || !d)) {
          // A note playing a song instrument: its own step's cell as it holds
          // it (the instrument, ornament, buzz, noise, effects), at its
          // loudness (core.cellColumn: 1 at the least), and its later cells
          // as its rest cells (a sounding note's later cell, one-format.md 5.1).
          if (n.role !== 'head') say(n.key, 'a later piece of a note, started again on its own', { channel: ch, row: row, from: n.from });
          Object.assign(cell, heldFields(held.cells[0]));
          cell.note = n.note;
          cell.volume = Math.max(1, thing.loudness !== undefined ? thing.loudness : partLoudness(song, part));
          volumeNow[ch] = cell.volume;
          if (d && n.from !== d.to) say(n.key, 'a note starting after a gap behind the drum\'s turn', { channel: ch, row: row });
          if (!d && n.from !== stepAt) cell.delay = n.from - stepAt;
          if (n.role === 'head') held.cells.slice(1).forEach(function (c) { laterCells.push({ channel: ch, row: row + c.at, cell: heldFields(c, true), key: nk }); });
          playedKeys[nk.key] = true;
        } else if (n.role === 'head' || !d) {
          var sid = partSoundId(song, part);
          if (!sid) { say(n.key, 'its part\'s sound is not in the song\'s sounds list', { channel: ch, row: row }); return; }
          // A chord's cell holds its lowest note heard on the channel: the
          // notes the planner shares out to the Tune or the Bass (or has twice) are not.
          cell.note = part === 'chords' ? chordNote(n) : n.note;
          // A note's own sound (EDT-027) is named by its id in the list.
          var own = part !== 'chords' && nk.thing.sound !== undefined ? toneIdOf(song, nk.thing.sound) : null;
          if (part !== 'chords' && nk.thing.sound !== undefined && !own) say(n.key, 'a note\'s own sound that is not in the song\'s sounds list', { channel: ch, row: row });
          cell.sound = { id: own || sid };
          var lite = (plan.report && plan.report.decisions || []).some(function (x) { return x.what === 'lite' && x.channel === ch && x.frames[1] >= n.from && x.frames[0] < n.to; });
          if (lite) cell.sound.lite = true;
          var vol = thing.loudness !== undefined ? thing.loudness : partLoudness(song, part);
          if (n.role === 'head' || vol !== volumeNow[ch]) { cell.volume = vol; volumeNow[ch] = vol; }
          if (d && n.from !== d.to) say(n.key, 'a note starting after a gap behind the drum\'s turn', { channel: ch, row: row });
          if (n.role === 'head' && thing.portamento) cell.effects = [portaEffect(thing.portamento)];
          if (!d && n.from !== stepAt) cell.delay = n.from - stepAt;
          if (n.role !== 'head') say(n.key, 'a later piece of a note, started again on its own', { channel: ch, row: row, from: n.from });
        }
        label = { key: nk, role: n.role === 'head' ? 'head' : 'rest' };
      } else if (d) cell.note = 'off';
      cellsAt[k] = cell;
      labelsAt[k] = label;
    });
    // A later piece of a note after a drum's turn (its cell the hit alone)
    // goes on only while the note it continues is held on its channel: where
    // a cell before it there ends that note or starts another (a drum's turn
    // alone writes a note off), the cells cannot say it.
    var ended = {};
    Object.keys(cellsAt).forEach(function (place) {
      var cell = cellsAt[place];
      var lab = labelsAt[place];
      if (!lab || lab.role !== 'rest' || cell.note !== undefined || !cell.hit || ended[lab.key.key]) return;
      var x = place.split(':').map(Number);
      var goesOn = false;
      for (var r = x[1] - 1; r >= 0; r--) {
        var c = cellsAt[x[0] + ':' + r];
        if (!c || c.note === undefined) continue;
        goesOn = typeof c.note === 'number' && !!labelsAt[x[0] + ':' + r] && labelsAt[x[0] + ':' + r].key.key === lab.key.key;
        break;
      }
      if (goesOn) return;
      ended[lab.key.key] = true;
      say(lab.key.key, 'a later piece of a note after a cell that ended it', { channel: x[0], row: x[1] });
    });
    // Each Tune, Bass and Chords thing's written end, on its last piece's
    // channel, where nothing else starts on that step: a release. Where
    // another piece plays on that channel at the thing's end (the next note
    // of its part cut it, as a moved or lengthened note can be), a release
    // would end that piece: none is written, and the record keeps the length.
    // A note playing a song instrument: its later cells, on the steps where
    // it is still heard on its channel and nothing else starts.
    laterCells.forEach(function (x) {
      var f = starts[x.row];
      var place = x.channel + ':' + x.row;
      var mine = x.row < pattern.rows && pieces.some(function (q) { return q.key === x.key.key && q.channel === x.channel && q.from <= f && f < q.to; });
      if (!mine) { say(x.key.key, 'a later cell of a note on a step it is not heard on its channel', { channel: x.channel, row: x.row }); return; }
      if (cellsAt[place]) { say(x.key.key, 'a later cell of a note on a step where another piece starts', { channel: x.channel, row: x.row }); return; }
      if (!Object.keys(x.cell).length) return;
      cellsAt[place] = x.cell;
      labelsAt[place] = { key: x.key, role: 'rest' };
    });
    var lastPiece = {};
    pieces.forEach(function (p) { if (p.key && byKey[p.key] && p.source.part !== 'drums' && (!lastPiece[p.key] || p.to >= lastPiece[p.key].to)) lastPiece[p.key] = p; });
    var playsAt = function (ch, key, f) { return pieces.some(function (q) { return q.channel === ch && q.key !== key && q.from <= f && f < q.to; }); };
    keys.forEach(function (k) {
      var p = lastPiece[k.key];
      if (!p || k.thing.off >= last || (p.cut && playsAt(p.channel, k.key, k.thing.off))) return;
      if (starts.indexOf(k.thing.off) < 0) { say(k.key, 'a note ending off a step\'s first frame'); return; }
      var place = p.channel + ':' + rowOf(k.thing.off);
      if (cellsAt[place]) return;
      // A note playing a song instrument ends as a tracker column's does (core.cellColumn): a note off.
      cellsAt[place] = { note: playedKeys[k.key] ? 'off' : 'release' };
      labelsAt[place] = { key: k, role: 'rest' };
    });
    // A chord played in turn on one channel (FMT-038): its cell's note
    // plus an ornament of the steps the plan plays it in (chordTurns).
    // With the list full, an ornament no cell names gives its place
    // (ornamentFor): named as the song stands with the block's labelled cells
    // taken out, which a writing has done above and a dry one asks of a copy.
    var turnsIn = dry ? { ornaments: song.ornaments.slice() } : song;
    var named = function () { return core.songWalk.ornamentsNamed(dry ? withoutLabelled(song, pi) : song); };
    asOneWriting(turnsIn.ornaments, function () {
      chordTurns(turnsIn, { plan: plan, input: inp, written: w, starts: starts, pieces: pieces, cellsAt: cellsAt, labelsAt: labelsAt, byKey: byKey, rows: pattern.rows, named: named }, say);
    });
    if (dry) return { unsaid: unsaid };
    // Written cell by cell through the one writer. The first labelled cell
    // tidies the labels; each later one adds a new cell with its own record
    // to tidy labels (no chord or aside list now), which leaves them tidy, so
    // it does not tidy again.
    var tidied = false;
    Object.keys(cellsAt).forEach(function (place) {
      var x = place.split(':').map(Number);
      var lab = labelsAt[place];
      if (speeds[place]) cellsAt[place].effects = (cellsAt[place].effects || []).concat(speeds[place]);
      var label = lab ? { id: idOf(lab.key), role: lab.role } : null;
      core.labels.writeCell(song, pi, { address: core.songChips.addressOf(x[0]), column: 0, row: x[1] }, cellsAt[place], label, lab ? { part: lab.key.part } : null, label && tidied ? untidy : null);
      if (label) tidied = true;
    });
    // Records in the input's order, each with its length where its cells do not give it.
    var L = pattern.labels;
    if (L) {
      var got = recordsOf(pattern).records;
      var notes = {};
      keys.forEach(function (k) {
        if (!k.id || !has(L.notes, k.id)) return;
        var rec = L.notes[k.id];
        notes[k.id] = rec;
        // A note playing a song instrument keeps its own tone in its record (not shown as its cell's sound).
        var hk2 = heldOfKey(k);
        if (playedKeys[k.key] && hk2 && typeof hk2.tone === 'string') rec.tone = hk2.tone;
        if (k.part === 'drums' || k.part === 'chords') return;
        var head = headOf(got[k.id]);
        if (!head) { say(k.key, 'heard only after a drum\'s turn: no head cell'); return; }
        var end = endOf(got[k.id]);
        var length = lengthOf(k.thing.off, head.row);
        var given = end ? end.row - head.row : pattern.rows - head.row;
        if (length !== given) rec.length = length;
      });
      Object.keys(L.notes).forEach(function (id) { if (!has(notes, id)) notes[id] = L.notes[id]; });
      L.notes = notes;
    }
    // The chord list: every chord of the input, by its step, with its notes.
    if (inp.parts.chords) {
      var chordList = (w.chords || []).map(function (c, i) {
        var x = inp.parts.chords.chords[i];
        var k = byKey['chords:' + c.row];
        var e = { row: c.row, length: lengthOf(x.off, c.row), notes: x.notes.slice() };
        if (k.id && L && has(L.notes, k.id)) e.id = k.id;
        NOTE_ONLY.forEach(function (f) { if (x[f] !== undefined) say(k.key, 'a chord\'s own ' + f + ' (no cell form beside a sound yet)'); });
        if (x.loudness !== undefined && !e.id) say(k.key, 'a chord\'s own loudness with no cell to hold it');
        return e;
      });
      if (!pattern.labels) pattern.labels = { cells: {}, notes: {} };
      pattern.labels.chords = chordList;
    }
    // The record id of each written thing, by its written key (the fix marks' way to a record, writtenAt).
    var ids = {};
    keys.forEach(function (k) { if (k.id) ids[k.key] = k.id; });
    return { unsaid: unsaid, ids: ids };
  }

  // ------------------------------------------------- copies at positions
  // A block the planner writes differently at some of the order positions
  // it plays (one-format.md 3.3; docs/02-architecture.md, "A block at several positions"): the block keeps what its
  // first position needs; each other result is one copy, the next free
  // block number, `labels.copyOf` naming the block it copies, played at
  // every position that needs that result; a position that needs the
  // block's own result again plays the block; a copy no position plays is
  // removed. Pure, on the song: a screen calls it inside the one store.edit
  // of the edit, so it is the same Undo step.
  function copiesOf(song, pi) {
    var out = [];
    song.patterns.forEach(function (p, i) { if (i !== pi && p && p.labels && p.labels.copyOf === pi) out.push(i); });
    return out;
  }
  // The pace each position playing one of the blocks `family` starts at,
  // as the song first plays it (a block played again by the loop keeps its
  // first visit's), read from the one walk of the order's paces
  // (core.positionPaces, as core.paceAt reads it: the order, the loop and
  // the speed cells, no note played). `paces` (optional): that walk taken
  // once for an edit that writes many blocks, the writing changing no speed
  // cell. -> [{ position, pace, before }]
  function contextsOf(song, family, paces) {
    var at = paces || core.positionPaces(song);
    var out = [];
    song.positions.forEach(function (b, position) {
      if (family.indexOf(b) < 0 || !at[position]) return;
      out.push({ position: position, pace: clone(core.paceOf(at[position])), before: null });
    });
    return out;
  }
  // Fill for me's mark (a note it wrote that the user has not changed,
  // ui.chordModel): a written note's record holds fill: true, a chord list
  // entry fill: true (every note of it) or the notes of it so marked, so the
  // block's intent gives the marks back (intent).
  function hasFill(pattern) {
    var L = pattern && pattern.labels;
    if (!L) return false;
    if ((L.chords || []).some(function (c) { return c.fill !== undefined; })) return true;
    return Object.keys(L.notes || {}).some(function (id) { return L.notes[id].fill === true; });
  }
  // The marks of `parts` (a block of parts' notes, the ones the block was
  // just written from) put on the records and the chord list of `pattern`.
  function markFilled(pattern, parts) {
    var L = pattern.labels;
    if (!L || !parts) return;
    var any = MELODIC.concat(['chords']).some(function (k) { return (parts[k] || []).some(function (n) { return n.fill === true; }); });
    if (!any) return;
    var heads = {};
    var got = recordsOf(pattern).records;
    Object.keys(got).forEach(function (id) {
      var head = headOf(got[id]);
      if (head && head.cell) heads[got[id].record.part + ':' + head.row + ':' + head.cell.note] = id;
    });
    MELODIC.forEach(function (name) {
      (parts[name] || []).forEach(function (n) {
        var id = n.fill === true ? heads[name + ':' + n.row + ':' + n.note] : undefined;
        if (id !== undefined && has(L.notes, id)) L.notes[id].fill = true;
      });
    });
    var filled = {};
    (parts.chords || []).forEach(function (n) { if (n.fill === true) (filled[n.row] = filled[n.row] || []).push(n.note); });
    (L.chords || []).forEach(function (c) {
      var mine = c.notes.filter(function (note) { return (filled[c.row] || []).indexOf(note) !== -1; });
      if (mine.length) c.fill = mine.length === c.notes.length ? true : mine;
    });
  }

  // ---- clash fixes written with the edit (foundation.md 1.4; one-format.md
  // 4.1; docs/design/clash-fixes.md 1 and 2, Simple's way, answers.md Q2)
  // The block's notes as written (parts, a block of parts' shape) and its
  // input (made.input) go through the gentlest-first fixes
  // (App.allocator.blockFixes); the input the cells are written from is the
  // one with the fixes made, so the cells play them. The record of each
  // fixed thing (a chord: its chord list entry) keeps it as written and
  // holds the fix (core.labels.fixOf), so every writing works the fixes out
  // again from what was written, and the list reads them from the records
  // (App.allocator.writtenFixes). hold (optional): the things a Pro edit
  // writes as typed ({ 'part:index': true, 'chords:r<step>': true }, the
  // given intent's hold, core.planEdits): never fixed, nothing fixed for
  // them, their clash shown (core.planEdits.clashes), not written.
  // -> { fixes, drop, written } or null (none,
  // or the fixes not loaded: they load with the list, app.js's `fixes`).
  function fixPass(s, pi, ctx, made, parts, hold) {
    if (!App.allocator || !App.allocator.blockFixes || !parts) return null;
    var held = {};
    Object.keys(hold || {}).forEach(function (k) { if (hold[k]) held[pi + ':' + k] = true; });
    // ctx.undone (optional): the fixes refused, as allocator.clashFixes takes them (the tests' way to the later steps).
    var fx = App.allocator.blockFixes(s, pi, ctx.pace, { input: made.input, parts: parts }, { undone: ctx.undone, kept: keptKeys(pi, parts), held: held });
    // The plan the fixes were worked out on, where they left the input as it was: the writer plays it.
    if (fx.plan) made.plan = fx.plan;
    if (!fx.fixes.length) return null;
    var out = { fixes: fx.fixes, drop: fx.drop, written: made.input, chords: made.written.chords || [] };
    made.input = fx.input;
    if (fx.drop.length) {
      made.written.chords = out.chords.filter(function (c, i) { return fx.drop.indexOf(i) < 0; });
      if (!made.written.chords.length) delete made.written.chords;
    }
    return out;
  }
  // The things kept as written (BGN-011) of a block's written notes
  // (parts), as the fixes name them (App.allocator.blockFixes' kept): a
  // note or hit by its place, a chord by its step when every note of it is kept.
  function keptKeys(pi, parts) {
    var out = {};
    ['tune', 'bass', 'drums'].forEach(function (part) {
      (parts[part] || []).forEach(function (n, i) { if (Array.isArray(n.keep)) out[pi + ':' + part + ':' + i] = true; });
    });
    var rows = {};
    (parts.chords || []).forEach(function (n) { rows[n.row] = (rows[n.row] === undefined || rows[n.row]) && Array.isArray(n.keep); });
    Object.keys(rows).forEach(function (r) { if (rows[r]) out[pi + ':chords:r' + r] = true; });
    return out;
  }
  // A chord's keep (every note of it kept: the first note's), or undefined.
  function chordKeep(parts, row) {
    var notes = (parts.chords || []).filter(function (n) { return n.row === row; });
    return notes.length && notes.every(function (n) { return Array.isArray(n.keep); }) ? notes[0].keep.slice() : undefined;
  }

  // Each fix's mark on the record (or chord list entry) of the thing it
  // changed, the thing kept as written: a note cut short its written
  // length, a chord left out its entry (no cell holds it). The first fix of
  // a thing is its mark. Then each thing's keep (parts' `keep`, BGN-011) on
  // its record or chord list entry. A thing with a mark and no record of
  // its own (a hit beside a note, whose cell carries the note's label; a
  // hit left silent; a Tune or Bass note no cell plays) is kept on the
  // block's aside list, as written (labels.aside; docs/02-architecture.md,
  // "Clash fixes written with the edit"). hold: the things a Pro edit
  // writes as typed (fixPass): one no cell plays is kept aside with no mark,
  // so it is not lost; its clash is shown, not written.
  function markFixes(s, pi, p, fixed, res, made, parts, hold) {
    var ids = res.ids;
    var fixes = fixed ? fixed.fixes : [];
    var anyKeep = Object.keys(parts || {}).some(function (k) { return (parts[k] || []).some(function (n) { return Array.isArray(n.keep); }); });
    var anyHeld = Object.keys(hold || {}).some(function (k) { return hold[k] === true; });
    if (!fixes.length && !anyKeep && !anyHeld) return;
    if (!p.labels) p.labels = { cells: {}, notes: {} };
    var L = p.labels;
    var starts = made.starts;
    var rowAt = function (frame) { var i = starts.indexOf(frame); return i < 0 ? null : i; };
    // The chords left out, back in the chord list as written.
    (fixed ? fixed.drop : []).forEach(function (d) {
      var c = fixed.written.parts.chords.chords[d];
      var row = fixed.chords[d] ? fixed.chords[d].row : rowAt(c.on);
      var end = rowAt(c.off);
      var list = L.chords = L.chords || [];
      if (list.some(function (x) { return x.row === row; })) return;
      list.push({ row: row, length: (end === null ? p.rows : end) - row, notes: c.notes.slice() });
      list.sort(function (a, b) { return a.row - b.row; });
    });
    var nameOf = function (part, i) {
      var w = made.written[part];
      return part === 'drums' ? (w && w[i] ? w[i].index : undefined) : (w ? w[i] : undefined);
    };
    var marks = {};
    fixes.forEach(function (f) {
      var mark = core.labels.fixMark(f);
      if (f.part === 'chords') {
        var e = (L.chords || []).filter(function (c) { return c.row === f.row; })[0];
        if (!e || e.fix !== undefined) return;
        e.fix = mark;
        if (f.kind === 'shortened') e.length = f.length;
        return;
      }
      var k = f.part + ':' + f.index;
      if (!has(marks, k)) marks[k] = { mark: mark, fix: f };
    });
    (L.chords || []).forEach(function (c) {
      var keep = parts ? chordKeep(parts, c.row) : undefined;
      if (keep) c.keep = keep;
    });
    var silent = {};
    (res.unsaid || []).forEach(function (u) { if (u.key && /^not heard anywhere/.test(u.why)) silent[u.key] = true; });
    var aside = [];
    var fresh = null;
    ['tune', 'bass', 'drums'].forEach(function (part) {
      (parts && parts[part] || []).forEach(function (n, i) {
        var m = has(marks, part + ':' + i) ? marks[part + ':' + i] : null;
        var keep = Array.isArray(n.keep) ? n.keep.slice() : undefined;
        var isHeld = !!hold && hold[part + ':' + i] === true;
        if (!m && !keep && !isHeld) return;
        var name = nameOf(part, i);
        var id = name === undefined ? undefined : ids[part + ':' + name];
        var rec = id !== undefined && has(L.notes, id) ? L.notes[id] : null;
        if (rec && rec.part === part) {
          if (m && rec.fix === undefined && (part !== 'drums' || m.fix.kind === 'moved' || m.fix.kind === 'choice')) {
            rec.fix = m.mark;
            if (m.fix.kind === 'shortened') rec.length = m.fix.length;
          }
          if (keep) rec.keep = keep;
          return;
        }
        var quiet = !!silent[part + ':' + name];
        // A Tune or Bass note heard on its cells has its record; one aside is one no cell plays.
        if (part !== 'drums' && !quiet) return;
        if (m && part !== 'drums' && m.fix.kind !== 'choice') m = null;
        if (!m && !keep && !(isHeld && quiet)) return;
        if (!fresh) fresh = core.labels.nextId(s);
        var e = { id: typeof name === 'string' && ID.test(name) ? name : fresh(), part: part };
        Object.keys(n).forEach(function (k) { if (k !== 'keep' && k !== 'cells') e[k] = clone(n[k]); });
        if (m) e.fix = m.mark;
        if (keep) e.keep = keep;
        if (quiet) e.silent = true;
        if (!m && !keep) e.typed = true;
        aside.push(e);
      });
    });
    if (aside.length) L.aside = aside;
  }

  // Block pi written as labelled cells for one position (its pace and
  // `before`), in a copy of the song: from `given` (an intent: { parts,
  // ids, hold? }, intent()'s shape, as an edit leaves it; hold: what a Pro
  // edit writes as typed, fixPass) where given, else from
  // its parts while it has them, else from its own cells and labels.
  // -> the written pattern
  function writtenAt(song, pi, ctx, given) {
    var s = {};
    Object.keys(song).forEach(function (k) { s[k] = song[k]; });
    s.patterns = song.patterns.slice();
    s.patterns[pi] = clone(song.patterns[pi]);
    var p = s.patterns[pi];
    // A block with things its cells cannot carry is written from its
    // intent, which reads them (labels.aside), so none is lost.
    if (!given && !core.hasPartNotes(p) && p.labels && Array.isArray(p.labels.aside) && p.labels.aside.length) given = intent(s, pi);
    if (given) p.parts = clone(given.parts);
    var fromNotes = given || core.hasPartNotes(p);
    var made = given ? named(fromParts(s, pi, ctx.pace, ctx.before), given.ids) : fromNotes ? fromParts(s, pi, ctx.pace, ctx.before) : input(s, pi, ctx.pace, ctx.before);
    made.starts = core.rowStarts(s, pi, ctx.pace);
    // Fill for me's marks, from the notes the block is written from (its own labels' where it is written from its cells).
    var marked = fromNotes ? p.parts : hasFill(p) ? intent(s, pi).parts : null;
    var written = fromNotes ? p.parts : intent(s, pi).parts;
    var fixed = fixPass(s, pi, ctx, made, written, given ? given.hold : null);
    var res = write(s, pi, made);
    markFilled(p, marked);
    markFixes(s, pi, p, fixed, res, made, written, given ? given.hold : null);
    delete p.parts;
    if (p.labels) delete p.labels.copyOf;
    return p;
  }
  // A written pattern as text, its record ids renamed in their order (so a
  // copy, whose ids are its own, compares equal to the result it holds).
  function resultKey(p) {
    var x = clone(p);
    delete x.name;
    var L = x.labels;
    if (L) {
      delete L.copyOf;
      var map = {};
      Object.keys(L.notes || {}).forEach(function (id, i) { map[id] = 'r' + i; });
      var notes = {};
      Object.keys(L.notes || {}).forEach(function (id) { notes[map[id]] = L.notes[id]; });
      L.notes = notes;
      var cells = {};
      Object.keys(L.cells || {}).sort().forEach(function (k) { cells[k] = { id: map[L.cells[k].id] || L.cells[k].id, role: L.cells[k].role }; });
      L.cells = cells;
      (L.chords || []).forEach(function (c) { if (c.id !== undefined) c.id = map[c.id] || c.id; });
    }
    return JSON.stringify(x);
  }
  // The row's blocks as they were before the positions became `now`
  // (song.positions) from `was`: where a position now plays the same block
  // as the one before it but did not before (a copy gone back to its
  // block), its start is marked (song.blockStarts), so two blocks side by
  // side stay two blocks, as the Song stage keeps them.
  function keepBlocks(song, was) {
    var now = song.positions;
    var marks = Array.isArray(song.blockStarts) ? song.blockStarts.slice() : [];
    for (var i = 1; i < now.length; i++) {
      if (now[i] === now[i - 1] && was[i] !== was[i - 1] && marks.indexOf(i) === -1) marks.push(i);
    }
    if (!marks.length) return;
    song.blockStarts = marks.sort(function (a, b) { return a - b; });
  }
  // place(song, pi, opts?) -> { copies: [block indexes made], removed: [block
  // indexes taken out], cannot: [positions], status: null | { id, block, n, m } }
  // status: the status line's id ('every-view.copied') with its {n} (the
  // first new copy's block number) and {m} (the block's), core.blockNumber's.
  // opts.contexts: the positions to plan at ([{ position, pace, before }]),
  // else every position the block or its copies play (contextsOf).
  // opts.write(song, pi, ctx) -> the pattern a position needs (writtenAt
  // by default): no cell the writer writes today differs by position (a roll
  // is written as written, a glide plays from the column's note before), so
  // the copy rules are held by tests through it until one does.
  // `cannot`: positions played twice at different paces that need two results.
  // Every position's writing is one writing of the ornaments list: with the
  // list full, no position takes a place another position's result names.
  function place(song, pi, opts) {
    return asOneWriting(song.ornaments, function () { return placeAll(song, pi, opts); });
  }
  function placeAll(song, pi, opts) {
    var family = [pi].concat(copiesOf(song, pi));
    var contexts = opts && opts.contexts ? opts.contexts : contextsOf(song, family);
    if (!contexts.length) return { copies: [], removed: [], cannot: [], status: null };
    // The list's length, so the ornaments the writing adds and leaves unnamed go (tidyOrnaments).
    var listLength = song.ornaments.length;
    // The sounds a cell names by id, given their copies in the song first (as write does), so
    // every position's writing reads the one song.
    var first = core.hasPartNotes(song.patterns[pi]) ? fromParts(song, pi, contexts[0].pace, contexts[0].before).input : null;
    if (first && MELODIC.concat(['chords']).some(function (k) { return first.parts[k] && !partSoundId(song, k); })) {
      var made = core.withCopies(song);
      if (made) core.setPartSounds(song, made);
    }
    var groups = [];
    var byKey = {};
    var groupOf = {};
    var cannot = [];
    contexts.forEach(function (ctx) {
      var p = (opts && opts.write ? opts.write : writtenAt)(song, pi, ctx);
      var k = resultKey(p);
      if (!has(byKey, k)) { byKey[k] = groups.length; groups.push({ key: k, pattern: p, positions: [] }); }
      var g = byKey[k];
      if (has(groupOf, ctx.position) && groupOf[ctx.position] !== g) { cannot.push(ctx.position); return; }
      groupOf[ctx.position] = g;
      if (groups[g].positions.indexOf(ctx.position) < 0) groups[g].positions.push(ctx.position);
    });
    // The block holds the first position's result, its name kept.
    var own = song.patterns[pi];
    var kept = groups[0].pattern;
    if (own.name !== undefined) kept.name = own.name;
    song.patterns[pi] = kept;
    // Each other result: a copy that already holds it, else a copy not
    // needed for its own result (rewritten), else a new one at the end.
    var copies = family.slice(1);
    var claimed = {};
    var blockOf = [pi];
    var fresh = [];
    var claim = function (g, at) { claimed[at] = true; blockOf[g] = at; };
    groups.forEach(function (g, gi) {
      if (gi === 0) return;
      for (var i = 0; i < copies.length; i++) if (!claimed[copies[i]] && resultKey(song.patterns[copies[i]]) === g.key) { claim(gi, copies[i]); return; }
    });
    groups.forEach(function (g, gi) {
      if (gi === 0 || blockOf[gi] !== undefined) return;
      var made = clone(g.pattern);
      if (!made.labels) made.labels = { cells: {}, notes: {} };
      core.labels.ownIds(song, made);
      made.labels.copyOf = pi;
      for (var i = 0; i < copies.length; i++) if (!claimed[copies[i]]) { song.patterns[copies[i]] = made; claim(gi, copies[i]); return; }
      song.patterns.push(made);
      claim(gi, song.patterns.length - 1);
      fresh.push(song.patterns.length - 1);
    });
    var wasAt = song.positions.slice();
    Object.keys(groupOf).forEach(function (pos) { song.positions[Number(pos)] = blockOf[groupOf[pos]]; });
    keepBlocks(song, wasAt);
    // A copy no position plays any more is taken out (the last first, so the numbers before it hold).
    var removed = copies.filter(function (c) { return !claimed[c] && song.positions.indexOf(c) < 0; }).sort(function (a, b) { return b - a; });
    removed.forEach(function (c) {
      core.dropBlock(song, c);
      fresh = fresh.map(function (f) { return f > c ? f - 1 : f; });
    });
    tidyOrnaments(song, listLength);
    return { copies: fresh, removed: removed, cannot: cannot, status: fresh.length ? { id: 'every-view.copied', block: fresh[0], n: core.blockNumber(song, fresh[0]), m: core.blockNumber(song, pi) } : null };
  }

  core.planCells = Object.freeze({ fromParts: fromParts, input: input, intent: intent, write: write, recordsOf: recordsOf, place: place, contextsOf: contextsOf, copiesOf: copiesOf, resultKey: resultKey, writtenAt: writtenAt,
    tidyOrnaments: tidyOrnaments });
})();
