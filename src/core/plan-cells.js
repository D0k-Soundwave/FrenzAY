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
//   core.planCells.write(song, pi, made) -> { unsaid: [{ key, why, ... }] }
//       made: { input, written, starts, plan? }: plans the block (or takes
//       the plan given) and writes its labelled cells piece by piece
//       (core.partColumns.piecesOf) through core.labels.writeCell; `unsaid`
//       lists each written thing the cells cannot say yet, and why
//
// How a heard piece is written (one cell a channel and step):
//   a head on a step's first frame      { note, sound: { id }, volume }
//   a drum's turn, then a head          { note, sound, volume, hit }
//   a drum's turn, then the note going on (a rest piece)  { hit }
//   a drum's turn alone                 { note: 'off', hit }  (FMT-035)
//   a late start                        `delay` frames into the step
//   a note playing its Lite version     sound: { id, lite: true }
//   a note's written end                { note: 'release' } (the part's
//                                       fade from the note's level, FMT-036)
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
  // (the song check allows only a speed beside a sound; the glide from the
  // note before is written with the cross-block decisions).
  var NOTE_ONLY = ['move', 'moves', 'toneSlide', 'portamento', 'onOff', 'buzzSlide', 'baseNoise', 'soundFrom', 'patternFrom', 'played', 'sound'];
  var ID = /^[a-z][a-z0-9]{0,15}$/;
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  // The list id of a part's sound (the one sounds list, FMT-033), or null.
  function partSoundId(song, part) {
    var all = song && song.palette && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    for (var i = 0; i < all.length; i++) if (all[i] && all[i].part === part && typeof all[i].id === 'string') return all[i].id;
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
    return { input: input, written: w.written };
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
        if (head.cell.volume !== undefined && head.cell.volume !== partLoudness(song, name)) n.loudness = head.cell.volume;
        notes.push(n);
        names.push(id);
      });
      if (!notes.length) return;
      parts[name] = { sound: core.partSoundOf(song, name).sound, notes: notes };
      if (partLoudness(song, name) !== 15) parts[name].loudness = partLoudness(song, name);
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
      written.chords = chordList.map(function (c) { return { row: c.row, indexes: [c.id || null] }; });
    }
    // The hits: every labelled cell's `hit`, by row; a roll's quick hits after them.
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
        var y = { drum: core.resolveDrum(kit, h.id), on: at(x.row) };
        if (own && own.kind === 'drum' && own.kit === undefined) {
          y.drum = 'own:' + own.id;
          named[y.drum] = { role: own.drum.role, frames: core.soundForm.drumView(own.drum).frames };
        }
        var loud = core.HIT_LOUDNESS[h.level === undefined ? 2 : h.level];
        if (loud !== 15) y.loudness = loud;
        var name = x.role === 'drum' ? x.id : core.labels.keyOf(x.address, x.column, x.row);
        hits.push(y);
        wr.push({ index: name, roll: false });
        if (h.roll) rolls.push({ hit: y, row: x.row, roll: h.roll, name: name, index: hits.length - 1 });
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
    return { input: base, written: written };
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
    if (MELODIC.concat(['chords']).some(function (k) { return inp.parts[k] && !partSoundId(song, k); })) {
      var copies = core.withCopies(song);
      if (copies) core.setPartSounds(song, copies);
    }
    // The block's labelled cells go first: the plan writes them again.
    if (pattern.labels && pattern.labels.cells) Object.keys(pattern.labels.cells).forEach(function (key) {
      var a = core.labels.parseKey(key);
      if (a) core.labels.writeCell(song, pi, a, null, null);
    });
    if (pattern.labels) delete pattern.labels.chords;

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
    song.patterns.forEach(function (p, i) { if (i !== pi && p && p.labels && p.labels.notes) Object.keys(p.labels.notes).forEach(mark); });
    keys.forEach(function (k) { if (typeof k.name === 'string' && ID.test(k.name)) mark(k.name); });
    var idOf = function (k) {
      if (!k.id) k.id = typeof k.name === 'string' && ID.test(k.name) ? k.name : 'n' + (most += 1);
      return k.id;
    };

    // A note the planner plays without its own hiss (another part holds the
    // one noise, decision no-hiss) or out of tune: no cell field says it yet.
    (plan.report && plan.report.decisions || []).forEach(function (d) {
      if (d.what !== 'no-hiss' && d.what !== 'out-of-tune' && d.what !== 'lost') return;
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
        var h = { id: hit.drum.indexOf('own:') === 0 ? hit.drum.slice(4) : hit.drum };
        var level = levelOf(hit.loudness);
        if (level === null) { say(d.key, 'a hit at a loudness no level gives', { channel: ch, row: row }); return; }
        if (level !== 2) h.level = level;
        var rolls = (w.drums || []).filter(function (x) { return x.roll && String(x.index) === String(d.source.index); }).length;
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
          NOTE_ONLY.forEach(function (f) { if (thing[f] !== undefined) say(n.key, 'a note\'s own ' + f + ' (no cell form beside a sound yet)', { channel: ch, row: row }); });
        }
        if (n.role === 'head' || !d) {
          var sid = partSoundId(song, part);
          if (!sid) { say(n.key, 'its part\'s sound is not in the song\'s sounds list', { channel: ch, row: row }); return; }
          // A chord's cell holds its lowest note heard on the channel: the
          // notes the planner shares out to the Tune or the Bass (or has twice) are not.
          cell.note = part === 'chords' ? chordNote(n) : n.note;
          if (part === 'chords' && n.role === 'head') {
            var turned = chordPitches(n.key, ch);
            if (turned.length > 1) say(n.key, 'a chord of ' + turned.length + ' notes turned on one channel: a cell beside a sound holds one note', { channel: ch, row: row });
            else if (inp.parts.chords.sound && inp.parts.chords.sound.arp) say(n.key, 'a chord whose sound turns a chord pattern: the cell plays the pattern on its one note', { channel: ch, row: row });
          }
          cell.sound = { id: sid };
          var lite = (plan.report && plan.report.decisions || []).some(function (x) { return x.what === 'lite' && x.channel === ch && x.frames[1] >= n.from && x.frames[0] < n.to; });
          if (lite) cell.sound.lite = true;
          var vol = thing.loudness !== undefined ? thing.loudness : partLoudness(song, part);
          if (n.role === 'head' || vol !== volumeNow[ch]) { cell.volume = vol; volumeNow[ch] = vol; }
          if (d && n.from !== d.to) say(n.key, 'a note starting after a gap behind the drum\'s turn', { channel: ch, row: row });
          if (!d && n.from !== stepAt) cell.delay = n.from - stepAt;
          if (n.role !== 'head') say(n.key, 'a later piece of a note, started again on its own', { channel: ch, row: row, from: n.from });
        }
        label = { key: nk, role: n.role === 'head' ? 'head' : 'rest' };
      } else if (d) cell.note = 'off';
      cellsAt[k] = cell;
      labelsAt[k] = label;
    });
    // Each Tune, Bass and Chords thing's written end, on its last piece's
    // channel, where nothing else starts on that step: a release.
    var lastPiece = {};
    pieces.forEach(function (p) { if (p.key && byKey[p.key] && p.source.part !== 'drums' && (!lastPiece[p.key] || p.to >= lastPiece[p.key].to)) lastPiece[p.key] = p; });
    keys.forEach(function (k) {
      var p = lastPiece[k.key];
      if (!p || k.thing.off >= last) return;
      if (starts.indexOf(k.thing.off) < 0) { say(k.key, 'a note ending off a step\'s first frame'); return; }
      var place = p.channel + ':' + rowOf(k.thing.off);
      if (cellsAt[place]) return;
      cellsAt[place] = { note: 'release' };
      labelsAt[place] = { key: k, role: 'rest' };
    });
    // Written cell by cell through the one writer.
    Object.keys(cellsAt).forEach(function (place) {
      var x = place.split(':').map(Number);
      var lab = labelsAt[place];
      var label = lab ? { id: idOf(lab.key), role: lab.role } : null;
      core.labels.writeCell(song, pi, { address: core.songChips.addressOf(x[0]), column: 0, row: x[1] }, cellsAt[place], label, lab ? { part: lab.key.part } : null);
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
    return { unsaid: unsaid };
  }

  core.planCells = Object.freeze({ fromParts: fromParts, input: input, write: write, recordsOf: recordsOf });
})();
