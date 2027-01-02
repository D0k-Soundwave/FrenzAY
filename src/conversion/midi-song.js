// SPDX-License-Identifier: GPL-3.0-or-later
// A standard MIDI file made into a song of four parts (FMT-010, roadmap
// M4.27): Tune, Chords, Bass and Drums, kept in each block as Simple view
// writes them ("Parts in a block", docs/02-architecture.md), so the
// whole-song planner fits them to the chip when the song plays and exports
// (VCH-007, VCH-010; what you hear is what exports).
//
//   App.formats.importMIDI(bytes, { machine, title }) ->
//     { ok: true, song, report: { notes: [{ id, values }], parts } }
//     or { ok: false, id, values } (the reader's refusals, midi.refuse.no-notes,
//     and song.refuse.too-long: { minutes, blocks, most } for a song longer
//     than the app holds, refused before any block is made)
//   parts: { tune, chords, bass, drums }: the file's channels (1 to 16) in each
//   App.conversion.songFromNotes(read, { machine, title, key }) -> the same,
//     from notes as the MIDI reader gives them ({ ppq, notes, tempos,
//     meters, programs, names, warnings }, each note optionally with its
//     loudness (0 to 15) and moves, and optionally bassy: channels
//     to count as a bass instrument, and roles: { channel: 'tune', 'chords',
//     'bass' or 'drums' } for channels the file names as a part, which go
//     to it before any other), with parts as the channels (0 on);
//     other readers (MusicXML) give their notes in this form
//     options.balance: false leaves the loudness balance and the stereo
//     to the caller, who runs optimise.balanceImportSteps itself (MOD
//     import does, after the parts get their fitted sounds)
//   App.conversion.songFromNotesSteps(read, options), importMidiSteps(bytes,
//     options) -> generators of the same work, yielding between steps (a
//     yielded string is the whole percent done, as text; songFromNotesSteps
//     yields { share } instead, 0 to 1, and sharedSteps(steps, from, to)
//     turns those into the words from `from` to `to` percent); songFromNotes
//     and importMIDI run them straight through (App.core.runSteps)
//
// How (our own rules, from what a General MIDI file holds):
// - Channel 10 is the Drums: each drum note becomes the kit drum of the
//   same kind; a drum General MIDI has that no kit drum is like is left out.
// - The other channels go to the three parts by role and range: the Bass is
//   the channel with a bass program (General MIDI 33 to 40) and the most
//   notes, or else the lowest channel when it lies low; the Chords the
//   channel that most often plays notes together; the Tune the busiest of
//   the highest channels. Any other channel is merged into the part nearest
//   to it in range.
// - The tempo and the time signature are taken over: a step is a sixteenth
//   (four to a quarter note, so a beat of 2/2 is 8 steps, of 6/8 2 steps),
//   its frames worked out from the tempo at the target's frame rate; a
//   later tempo is a tempo change on its step. Blocks are four bars long.
// - Notes go to the nearest step. The Tune and the Bass play one note at a
//   time (notes struck together keep the highest in the Tune, the lowest in
//   the Bass; a note still sounding ends where the next starts); a chord
//   keeps its three lowest notes (a 7, maj7 or m7 of exactly four notes is
//   kept whole) and ends where the next chord starts.
//   The other notes struck together in the Tune or the Bass (a merged
//   channel's) go to the Chords where they have room on that step: into a
//   chord starting there, up to three notes, into a chord still sounding
//   with fewer than three where they outnumber or equal its sounding notes
//   (split there, its own notes running on), or as a chord of their own
//   where none sounds; a chord of them the planner gives no frame and no
//   shared note is taken out again. The result's `kept` lists the read
//   notes so kept (a MOD's sample sets the Chords' sound by them).
//   Notes past the song's notes (21 to 119) are moved by octaves; a note
//   crossing the end of its block is cut there.
// - Range fitting (OPT-001, src/optimise/range-tuning.js): then a part with
//   notes outside the chip's good range (tone periods 16 to 4095 at the
//   target's clock) is moved by whole octaves, only as far as it must, and
//   the report says which part and how many octaves. The song's tuning is
//   left as the app's own: the import never detunes it (the gain measured
//   under 0.7 cents).
// - Loudness balance and auto stereo (OPT-003, src/optimise/balance.js),
//   after range fitting in the same import: the Tune, the Chords and the
//   Bass moved by whole levels towards the middle of the three, and the
//   report says how many parts were moved; the Bass in the centre.
//
// Pure: no page. Loaded on first use (the midi group).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var conversion = App.conversion = App.conversion || {};
  var core = App.core;

  var DRUM_CHANNEL = 9;
  var STEPS_A_BEAT = 4;
  var BARS_A_BLOCK = 4;
  var NOTE_MIN = 21;
  var NOTE_MAX = 119;
  var CHORD_MOST = 3;
  // A chord of exactly four notes that is a seventh chord, 7, maj7 or m7, in
  // any order of its notes (four different notes, no note doubled), is kept
  // whole as that chord (D0k's ruling of 7 December 2026); any other chord
  // keeps its three lowest notes.
  var SEVENTHS = ['seventh', 'majorSeventh', 'minorSeventh'];
  function isSeventhChord(same) {
    if (same.length !== 4 || !core.chordShape) return false;
    var pcs = same.map(function (n) { return n.note % 12; });
    if (pcs.some(function (c, i) { return pcs.indexOf(c) !== i; })) return false;
    return SEVENTHS.some(function (q) {
      var shape = core.chordShape(q);
      return !!shape && pcs.some(function (root) {
        return shape.every(function (up) { return pcs.indexOf((root + up) % 12) !== -1; });
      });
    });
  }
  // A tempo the song may hold, in the beats its tempo box counts (a beat of
  // 8/8 is twice the file's quarter notes, of 2/2 half): above 0 when kept to
  // two places, and no more than the box takes (src/core/song.js).
  var TEMPO_MOST = 3000;
  // A channel plays notes together this often or more to be the Chords
  // [A: a third of its notes starting with another].
  var TOGETHER = 0.3;
  // The lowest channel is the Bass without a bass program only when its
  // notes lie on average below G3 [A].
  var LOW = 55;
  // Drum velocities: below 56 soft, 112 and up strong, else normal [A: the
  // middle of MIDI's 1 to 127 kept for normal].
  var SOFT_BELOW = 56;
  var STRONG_FROM = 112;
  // General MIDI percussion (channel 10) to the kit's drums: the drum of
  // the same kind (the published key map). Keys not here are left out.
  var GM_DRUMS = {
    35: 'kick', 36: 'kick', 37: 'rim', 38: 'snare', 39: 'clap', 40: 'snare',
    41: 'lowTom', 42: 'hat', 43: 'lowTom', 44: 'hat', 45: 'lowTom', 46: 'openHat',
    47: 'highTom', 48: 'highTom', 49: 'crash', 50: 'highTom', 51: 'ride', 52: 'crash',
    53: 'ride', 55: 'crash', 57: 'crash', 59: 'ride'
  };

  function isBassProgram(p) { return p >= 32 && p <= 39; }

  // The channels' notes and what they are like.
  function channelsOf(read) {
    var by = {};
    read.notes.forEach(function (n) {
      var g = by[n.channel] || (by[n.channel] = { channel: n.channel, notes: [], program: -1 });
      g.notes.push(n);
    });
    read.programs.forEach(function (p) {
      if (by[p.channel] && by[p.channel].program === -1) by[p.channel].program = p.program;
    });
    return Object.keys(by).map(function (k) {
      var g = by[k];
      var sum = 0;
      var starts = {};
      g.notes.forEach(function (n) { sum += n.note; starts[n.tick] = (starts[n.tick] || 0) + 1; });
      g.mean = sum / g.notes.length;
      g.together = g.notes.filter(function (n) { return starts[n.tick] > 1; }).length / g.notes.length;
      return g;
    }).sort(function (a, b) { return a.channel - b.channel; });
  }

  // Which channels go to which part. -> { tune, chords, bass, drums: [groups], merged }
  function rolesOf(groups) {
    var roles = { tune: [], chords: [], bass: [], drums: [] };
    var rest = [];
    groups.forEach(function (g) { if (g.channel === DRUM_CHANNEL) roles.drums.push(g); else rest.push(g); });
    var take = function (g) { rest.splice(rest.indexOf(g), 1); return g; };
    // A channel the file names as one of the four parts goes to it first.
    var named = 0;
    rest.slice().forEach(function (g) {
      if (!g.role || !roles[g.role]) return;
      if (roles[g.role].length) named++;
      roles[g.role].push(take(g));
    });
    var most = function (list) { return list.slice().sort(function (a, b) { return b.notes.length - a.notes.length || a.channel - b.channel; })[0]; };
    // One channel left is the Tune, unless the file has named the Tune.
    var enough = roles.tune.length ? 1 : 2;
    if (rest.length >= enough && !roles.bass.length) {
      var bassy = rest.filter(function (g) { return isBassProgram(g.program); });
      if (!bassy.length) bassy = rest.filter(function (g) { return g.bassy; });
      if (bassy.length) roles.bass.push(take(most(bassy)));
      else {
        var lowest = rest.slice().sort(function (a, b) { return a.mean - b.mean; })[0];
        if (lowest.mean < LOW) roles.bass.push(take(lowest));
      }
    }
    if (rest.length >= enough && !roles.chords.length) {
      var chordy = rest.filter(function (g) { return g.together >= TOGETHER; })
        .sort(function (a, b) { return b.together - a.together || b.notes.length - a.notes.length; });
      if (chordy.length) roles.chords.push(take(chordy[0]));
    }
    if (rest.length && !roles.tune.length) {
      var top = Math.max.apply(null, rest.map(function (g) { return g.mean; }));
      roles.tune.push(take(most(rest.filter(function (g) { return g.mean >= top - 12; }))));
    }
    // The rest merged into the part nearest in range.
    var merged = rest.length;
    rest.forEach(function (g) {
      var best = null;
      ['tune', 'chords', 'bass'].forEach(function (part) {
        if (!roles[part].length) return;
        var d = Math.abs(roles[part][0].mean - g.mean);
        if (!best || d < best.d) best = { part: part, d: d };
      });
      roles[best.part].push(g);
    });
    roles.merged = merged + named;
    return roles;
  }

  // importMidiSteps: the same in steps; a yielded string is the whole
  // percent done, as text.
  function importMIDI(bytes, options) { return runSteps(importMidiSteps(bytes, options)); }
  function* importMidiSteps(bytes, options) {
    yield '0';
    var read = formats.readMIDI(bytes);
    if (!read.ok) return read;
    if (!read.notes.length) return { ok: false, id: 'midi.refuse.no-notes' };
    yield '30';
    var made = yield* sharedSteps(songFromNotesSteps(read, options), 30, 99);
    if (!made.ok) return made;
    var parts = {};
    Object.keys(made.report.parts).forEach(function (k) { parts[k] = made.report.parts[k].map(function (c) { return c + 1; }); });
    return { ok: true, song: made.song, report: { notes: made.report.notes, parts: parts } };
  }

  // songFromNotes run straight through; songFromNotesSteps yields before
  // the loudness balance and between its steps (nearly all of the time, for
  // a long piece), so a runner can hand the page back. It also yields
  // { share }, how much of its work is done (0 to 1), which sharedSteps
  // turns into the importer's progress words.
  function songFromNotes(read, options) { return runSteps(songFromNotesSteps(read, options)); }
  var runSteps = core.runSteps;

  // Steps whose { share } yields become progress words from `from` to `to`
  // percent; every other yield passes through, and what is sent back to it.
  function* sharedSteps(steps, from, to) {
    var back;
    var said = -1;
    for (;;) {
      var r = steps.next(back);
      if (r.done) return r.value;
      var v = r.value;
      if (v && typeof v.share === 'number') {
        back = undefined;
        var percent = Math.round(from + (to - from) * Math.max(0, Math.min(1, v.share)));
        if (percent !== said) { said = percent; yield String(percent); } else yield;
        continue;
      }
      back = yield v;
    }
  }

  // Steps whose { share } yields are given as a part (from to to) of a
  // larger share; every other yield passes through.
  function* shareSteps(steps, from, to) {
    var back;
    for (;;) {
      var r = steps.next(back);
      if (r.done) return r.value;
      var v = r.value;
      back = yield v && typeof v.share === 'number' ? { share: from + (to - from) * v.share } : v;
    }
  }

  // The longest song an import may make (one number, one place): as many
  // blocks as the song's order holds (PT3's 255 positions, the most the
  // editor and the exports keep), and no more frames than the sequencer
  // plays (core.MOST_FRAMES). -> null, or the refusal with the minutes the
  // file asks for.
  function tooLong(blocks, rows, slowest, rate) {
    var most = core.PT3_LIMITS.positions;
    var frames = blocks * rows * slowest;
    if (blocks <= most && frames <= core.MOST_FRAMES) return null;
    return { ok: false, id: 'song.refuse.too-long', values: { minutes: Math.ceil(frames / rate / 60), blocks: blocks, most: most } };
  }
  function* songFromNotesSteps(read, options) {
    var o = options || {};
    // The reference machine (ENG-010) where none is asked for.
    var machine = o.machine || core.machines.listed()[0].id;
    var rate = core.frameRate(machine);
    var tick = read.ppq / STEPS_A_BEAT;
    var notes = [];
    var say = function (id, values) { notes.push({ id: id, group: core.small.reportGroup(id), values: values || {} }); };
    var count = { quantised: 0, together: 0, kept: 0, chord: 0, octave: 0, drums: 0, cut: 0 };

    // A tempo the song cannot hold (0, or past what the tempo box takes) is
    // damage: it is left out and counted.
    var bpmIn = function (us) { return 60e6 / us; };
    var tempos = read.tempos.filter(function (t) { var b = bpmIn(t.usPerBeat); return isFinite(b) && b > 0 && b * 8 / 4 <= TEMPO_MOST && b * 2 / 4 >= 0.01 && t.tick >= 0 && isFinite(t.tick); });
    var tempoDropped = read.tempos.length - tempos.length;
    // The tempo: frames a step at the target's rate.
    var first = tempos.length && tempos[0].tick === 0 ? tempos[0].usPerBeat : 500000;
    // The tempo played true (EDT-020): steps take the speeds that give it on
    // the machine; speed is the first of them.
    var trueOf = function (us) { return core.speedPattern(Math.max(1, Math.min(255, rate / ((60e6 / us) / 60 * STEPS_A_BEAT)))); };
    var speed = trueOf(first)[0];
    // The time signature (the first; units of 2, 4 or 8 only).
    var m = read.meters.length && read.meters[0].tick === 0 ? read.meters[0] : { beats: 4, unit: 4 };
    if ([2, 4, 8].indexOf(m.unit) === -1 || m.beats < 1 || m.beats > 16) m = { beats: 4, unit: 4 };
    var stepsABar = m.beats * STEPS_A_BEAT * 4 / m.unit;
    var bars = Math.max(1, Math.min(BARS_A_BLOCK, Math.floor(256 / stepsABar)));
    var rows = stepsABar * bars;

    var stepOf = function (t) {
      var s = Math.round(t / tick);
      return s;
    };
    // The song ends after the last note's end, and after its start: a short
    // note rounds its end onto its start's step, which still needs a step.
    var last = 0;
    read.notes.forEach(function (n) { var e = Math.max(stepOf(n.tick) + 1, stepOf(n.tick + n.length)); if (e > last) last = e; });
    var blocks = Math.max(1, Math.ceil(Math.max(last, 1) / rows));
    // Refused before any block is made, from its length at its slowest tempo.
    var slowest = Math.max.apply(null, trueOf(first));
    tempos.forEach(function (t) { if (stepOf(t.tick) < blocks * rows) slowest = Math.max(slowest, Math.max.apply(null, trueOf(t.usPerBeat))); });
    var over = tooLong(blocks, rows, slowest, rate);
    if (over) return over;

    var song = core.createSong({ target: { machine: machine }, rows: rows, speed: speed, title: o.title || read.names.filter(Boolean)[0] || '' });
    song.timeSignature = { beats: m.beats, unit: m.unit };
    song.rowsPerBeat = STEPS_A_BEAT * 4 / m.unit;
    if (o.key) song.key = { fifths: o.key.fifths, mode: o.key.mode };
    song.scaleLock = false;
    song.patterns = [];
    song.positions = [];
    for (var b = 0; b < blocks; b++) {
      var block = { rows: rows, channels: {}, parts: { tune: [], chords: [], bass: [], drums: [] } };
      core.songChips.addresses(song).forEach(function (a) { var col = []; for (var r = 0; r < rows; r++) col.push(null); core.songChips.setCellsAt(block, a, col); });
      song.patterns.push(block);
      song.positions.push(b);
    }
    // The grid stays four steps a quarter note, and the song plays at the
    // file's tempo, true (EDT-020), in the beats the tempo box counts (the
    // time signature's unit: eighth notes a minute in 6/8, half notes in
    // 2/2), kept to two places.
    var bpmOf = function (us) { return Math.round(60e6 / us * m.unit / 4 * 100) / 100; };
    song.bpm = bpmOf(first);
    var fileBpm = Math.round(song.bpm);
    say('tempo', { bpm: fileBpm, file: fileBpm, speed: speed });

    // Later tempos: a tempo change on the block's first channel.
    var changes = 0;
    tempos.forEach(function (t) {
      if (t.tick === 0) return;
      var at = stepOf(t.tick);
      var blk = Math.floor(at / rows);
      if (blk >= blocks) return;
      core.songChips.cellsOfChannel(song.patterns[blk], 0)[at % rows] = { effects: [{ type: 'speed', frames: trueOf(t.usPerBeat)[0], bpm: bpmOf(t.usPerBeat) }] };
      changes++;
    });
    if (changes) say('tempo-changes', { n: changes });
    if (tempoDropped) say('tempo-left-out', { n: tempoDropped });
    var meterChanges = read.meters.filter(function (x) { return x.tick > 0; }).length;
    if (meterChanges) say('meter-changes', { n: meterChanges });

    var groups = channelsOf(read);
    (read.bassy || []).forEach(function (c) { groups.forEach(function (g) { if (g.channel === c) g.bassy = true; }); });
    var named = read.roles || {};
    groups.forEach(function (g) { if (named[g.channel]) g.role = named[g.channel]; });
    var roles = rolesOf(groups);
    var parts = {};
    ['tune', 'chords', 'bass', 'drums'].forEach(function (p) { parts[p] = roles[p].map(function (g) { return g.channel; }).sort(function (x, y) { return x - y; }); });

    // A note on the steps: { start, end, note }, moved into the chip's range.
    var onSteps = function (n) {
      var start = stepOf(n.tick);
      if (start * tick !== n.tick) count.quantised++;
      var end = Math.max(start + 1, stepOf(n.tick + n.length));
      var note = n.note;
      if (note < NOTE_MIN || note > NOTE_MAX) {
        count.octave++;
        // By arithmetic, not a loop: a damaged file may give any number.
        if (note < NOTE_MIN) note += 12 * Math.ceil((NOTE_MIN - note) / 12);
        if (note > NOTE_MAX) note -= 12 * Math.ceil((note - NOTE_MAX) / 12);
      }
      return { start: start, end: end, note: note, velocity: n.velocity, loudness: n.loudness, moves: n.moves, read: n };
    };
    // A reader may give a note its loudness (0 to 15) and moves (a MOD's).
    var place = function (part, start, end, note, from) {
      var blk = Math.floor(start / rows);
      var row = start % rows;
      var length = end - start;
      if (row + length > rows) { length = rows - row; count.cut++; }
      var put = { row: row, length: length, note: note };
      if (from && from.loudness !== undefined && from.loudness < 15) put.loudness = Math.max(0, from.loudness);
      if (from && from.moves) put.moves = from.moves;
      song.patterns[blk].parts[part].push(put);
    };
    var byStart = function (list) {
      var at = {};
      list.forEach(function (n) { (at[n.start] = at[n.start] || []).push(n); });
      return Object.keys(at).map(Number).sort(function (x, y) { return x - y; }).map(function (s) { return at[s]; });
    };
    var all = function (part) {
      var list = [];
      roles[part].forEach(function (g) { g.notes.forEach(function (n) { list.push(onSteps(n)); }); });
      return list;
    };

    // Between its stages the work yields where the paced run's time would be up by the next part
    // (core.pacedDueAhead, UIX-023), and before each block's room check.
    if (core.pacedDueAhead()) yield;
    // The Tune and the Bass: one note at a time. The others struck with it
    // are kept for the Chords (below); a copy of the kept note is not.
    var spare = {};
    [['tune', true], ['bass', false]].forEach(function (pair) {
      var groups = byStart(all(pair[0]));
      groups.forEach(function (same, i) {
        same.sort(function (x, y) { return pair[1] ? y.note - x.note : x.note - y.note; });
        var n = same[0];
        var next = i + 1 < groups.length ? groups[i + 1][0].start : Infinity;
        place(pair[0], n.start, Math.min(n.end, next), n.note, n);
        same.slice(1).forEach(function (x) {
          if (x.note === n.note) { count.together++; return; }
          x.end = Math.min(x.end, next);
          (spare[x.start] = spare[x.start] || []).push(x);
        });
      });
    });
    if (core.pacedDueAhead()) yield;
    // The Chords: up to three notes a chord (four for a seventh chord), each chord to the next.
    var chords = byStart(all('chords'));
    var chordAt = {};
    var spans = [];
    chords.forEach(function (same, i) {
      var seen = {};
      same = same.filter(function (n) { if (seen[n.note]) return false; seen[n.note] = true; return true; });
      same.sort(function (x, y) { return x.note - y.note; });
      if (same.length > CHORD_MOST && !isSeventhChord(same)) { count.chord += same.length - CHORD_MOST; same = same.slice(0, CHORD_MOST); }
      var next = i + 1 < chords.length ? chords[i + 1][0].start : Infinity;
      var end = same[0].start;
      same.forEach(function (n) { n.end = Math.min(n.end, next); end = Math.max(end, n.end); });
      chordAt[same[0].start] = same;
      spans.push([same[0].start, end]);
    });
    if (core.pacedDueAhead()) yield;
    // Notes struck together in the Tune or the Bass (merged channels' extra
    // notes, VCH-007, VCH-010) go to the Chords where the Chords have room
    // on that step: they join a chord starting there, up to three notes (a
    // chord keeps its three lowest), or join a chord still sounding with
    // fewer than three notes, where they are at least as many as its notes
    // still sounding (the chord is split at the step into its own notes
    // plus the kept ones, so its length and its own notes stay; a full chord
    // is never cut short or changed), or are a chord of their own
    // where no chord is sounding, lasting to the next chord or step with
    // such notes.
    // The planner then plays them as it plays any chord (its arpeggio, or
    // notes shared with the Tune or the Bass); one it gives no room is taken
    // out below. The rest are left out, as before.
    var spareSteps = Object.keys(spare).map(Number).sort(function (x, y) { return x - y; });
    var chordStarts = Object.keys(chordAt).map(Number).sort(function (x, y) { return x - y; });
    var newChords = [];
    spareSteps.forEach(function (s, k) {
      var list = spare[s].slice().sort(function (x, y) { return x.note - y.note; });
      var own = chordAt[s];
      var span = own ? null : spans.filter(function (sp) { return sp[0] < s && s < sp[1]; })[0];
      var on = [];
      if (span) {
        var was = chordAt[span[0]];
        on = was.filter(function (n) { return n.end > s; });
        var full = was.filter(function (n) { return !n.kept; }).length >= CHORD_MOST || on.length >= CHORD_MOST;
        if (full) { count.together += list.length; return; }
      }
      var notesIn = own ? own.slice() : on.slice();
      var next = Infinity;
      chordStarts.forEach(function (c) { if (c > s && c < next) next = c; });
      if (k + 1 < spareSteps.length && spareSteps[k + 1] < next) next = spareSteps[k + 1];
      // The chord's own notes stay; the lowest of these fill its room.
      list.forEach(function (x) {
        if (notesIn.length >= CHORD_MOST || notesIn.some(function (y) { return y.note === x.note; })) { count.together++; return; }
        if (!own) x.end = Math.min(x.end, next);
        x.kept = true;
        notesIn.push(x);
      });
      if (!notesIn.length) return;
      if (span) {
        // The sounding chord split at the step: its own notes run on from it,
        // struck again there. Only where the kept notes are at least as many
        // as the notes struck again; otherwise they are left out.
        var joined = notesIn.filter(function (n) { return on.indexOf(n) === -1; });
        if (!joined.length) return;
        if (joined.length < on.length) { count.together += joined.length; joined.forEach(function (n) { n.kept = false; }); return; }
        var end = s + 1;
        notesIn = notesIn.map(function (n) {
          if (on.indexOf(n) === -1) { end = Math.max(end, n.end); return n; }
          var tail = Object.assign({}, n, { start: s, kept: false });
          n.end = s;
          end = Math.max(end, tail.end);
          return tail;
        });
        spans.push([s, end]);
        span[1] = s;
      }
      notesIn.sort(function (x, y) { return x.note - y.note; });
      chordAt[s] = notesIn;
      if (!own && !span) newChords.push(s);
    });
    var keptFrom = [];
    Object.keys(chordAt).map(Number).sort(function (x, y) { return x - y; }).forEach(function (s) {
      chordAt[s].forEach(function (n) {
        if (n.kept) { count.kept++; keptFrom.push(n); }
        place('chords', n.start, n.end, n.note, n);
      });
    });
    if (core.pacedDueAhead()) yield;
    // The Drums.
    var hits = {};
    // Drum rolls (7 December 2026): where one drum's notes inside one step are 2,
    // 3 or 4 evenly spaced hits, the first on the step, they are one hit
    // with that roll (as our own MusicXML writes a roll), not hits rounded
    // onto the steps around it.
    var rolls = {};
    if (core.ROLL_HITS) {
      var inStep = {};
      roles.drums.forEach(function (g) {
        g.notes.forEach(function (n) {
          var drum = n.drum || GM_DRUMS[n.note];
          if (!drum) return;
          var k = Math.floor(n.tick / tick) + ' ' + drum;
          (inStep[k] = inStep[k] || []).push(n.tick);
        });
      });
      Object.keys(inStep).forEach(function (k) {
        var ticks = inStep[k].filter(function (t, i, all) { return all.indexOf(t) === i; }).sort(function (x, y) { return x - y; });
        var n = ticks.length;
        if (core.ROLL_HITS.indexOf(n) === -1) return;
        var from = Number(k.split(' ')[0]) * tick;
        var even = ticks.every(function (t, i) { return Math.abs(t - from - i * tick / n) <= 0.5; });
        if (even) rolls[k] = { n: n, ticks: ticks };
      });
    }
    roles.drums.forEach(function (g) {
      g.notes.forEach(function (n) {
        // A reader may name the kit's drum itself (a MusicXML file's own).
        var drum = n.drum || GM_DRUMS[n.note];
        if (!drum) { count.drums++; return; }
        var roll = rolls[Math.floor(n.tick / tick) + ' ' + drum];
        // A roll's later quick hits are in its first.
        if (roll && n.tick !== roll.ticks[0]) return;
        var at = roll ? Math.floor(n.tick / tick) : stepOf(n.tick);
        if (!roll && at * tick !== n.tick) count.quantised++;
        var key = at + ' ' + drum;
        if (hits[key]) return;
        var hit = { row: at % rows, drum: drum };
        if (roll) hit.roll = roll.n;
        if (n.velocity < SOFT_BELOW) hit.level = 1;
        else if (n.velocity >= STRONG_FROM) hit.level = 3;
        hits[key] = true;
        var blk = Math.floor(at / rows);
        if (blk < blocks) song.patterns[blk].parts.drums.push(hit);
      });
    });
    if (core.pacedDueAhead()) yield;
    song.patterns.forEach(function (p) {
      ['tune', 'chords', 'bass'].forEach(function (k) { p.parts[k].sort(function (x, y) { return x.row - y.row || x.note - y.note; }); });
      p.parts.drums.sort(function (x, y) { return x.row - y.row; });
    });

    // The planner's room: a chord made only of kept notes that the planner
    // gives no frame and no shared note is taken out again, so nothing is
    // placed where it cannot be heard (four-parts.md); its notes are left
    // out. One block a step.
    var byBlock = {};
    newChords.forEach(function (st) { (byBlock[Math.floor(st / rows)] = byBlock[Math.floor(st / rows)] || []).push(st % rows); });
    var blocksWith = Object.keys(byBlock).map(Number);
    for (var q = 0; q < blocksWith.length; q++) {
      yield { share: 0.2 * q / blocksWith.length };
      var blk = blocksWith[q];
      var gone = unheardChords(song, blk, byBlock[blk]);
      if (!gone.length) continue;
      var pp = song.patterns[blk].parts;
      pp.chords = pp.chords.filter(function (n) { return gone.indexOf(n.row) === -1; });
      keptFrom = keptFrom.filter(function (n) {
        var out = n.start >= blk * rows && n.start < (blk + 1) * rows && gone.indexOf(n.start - blk * rows) !== -1;
        if (out) { count.kept--; count.together++; }
        return !out;
      });
    }

    if (count.quantised) say('quantised', { n: count.quantised });
    if (count.together) say('together', { n: count.together });
    if (count.kept) say('together-kept', { n: count.kept });
    if (count.chord) say('chord-notes', { n: count.chord });
    if (count.octave) say('octave', { n: count.octave });
    if (count.drums) say('drums-left-out', { n: count.drums });
    if (roles.merged) say('merged', { n: roles.merged });
    if (count.cut) say('cut', { n: count.cut });
    (read.warnings || []).forEach(function (w) { say(w.id, w.values); });

    if (core.pacedDueAhead()) yield;
    // Range fitting: each melodic part moved by whole octaves where it must.
    var optimise = App.optimise;
    var fits = optimise.fitRange(song).filter(function (f) { return f.shift; });
    if (fits.length) {
      song = optimise.applyRange(song, fits);
      fits.forEach(function (f) { say(f.shift < 0 ? 'range-down' : 'range-up', { part: f.part, n: Math.abs(f.shift) }); });
    }

    // Then the loudness balance and the stereo, in the same import (one
    // undo step), unless the caller balances after it has set the sounds.
    if (o.balance !== false) {
      yield { share: 0.2 };
      var fitted = yield* shareSteps(App.optimise.balanceImportSteps(song), 0.2, 1);
      song = fitted.song;
      if (fitted.moved) say('balanced', { n: fitted.moved });
    }
    yield { share: 1 };

    var check = core.validateSong(song);
    if (!check.ok) throw new Error('the MIDI song is not valid: ' + check.errors[0]);
    return { ok: true, song: song, report: { notes: notes, parts: parts }, kept: keptFrom.map(function (n) { return n.read; }) };
  }

  // The chords of a block starting on `rows` that the planner gives no frame
  // and no shared note (the rule Fill for me keeps). Chords are the
  // planner's in step order, so a chord is found by its place in that order.
  function unheardChords(song, index, rows) {
    var input = core.blockPlan(song, index, core.songPace(song));
    if (!input.parts.chords) return [];
    var r = App.allocator.plan(input);
    var order = [];
    song.patterns[index].parts.chords.forEach(function (n) { if (order.indexOf(n.row) === -1) order.push(n.row); });
    order.sort(function (a, b) { return a - b; });
    var list = input.parts.chords.chords;
    return rows.filter(function (row) {
      var i = order.indexOf(row);
      var c = list[i];
      if (!c) return false;
      for (var f = c.on; f < c.off && f < r.lanes.length; f++) {
        if ((r.lanes[f] || []).some(function (l) { return !!l && l.split('+').indexOf('chords') !== -1; })) return false;
      }
      return !r.report.decisions.some(function (d) { return d.part === 'chords' && d.what === 'shared' && d.chord === i; });
    });
  }

  conversion.importMIDI = importMIDI;
  conversion.songFromNotes = songFromNotes;
  conversion.songFromNotesSteps = songFromNotesSteps;
  conversion.importMidiSteps = importMidiSteps;
  conversion.sharedSteps = sharedSteps;
  formats.importMIDI = importMIDI;
  formats.importMidiSteps = importMidiSteps;
})();
