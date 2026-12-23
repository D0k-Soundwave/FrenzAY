// SPDX-License-Identifier: GPL-3.0-or-later
// The four parts in a block (Simple slice 3; docs/02-architecture.md, "Parts
// in a block"): a block keeps each part's notes in steps; this file turns
// them into the whole-song planner's input in frames (VCH-010, ADR-0014),
// so the sequencer can play the planner's frames for that block and what is
// heard is what exports (rule 6). Also the key's notes, for scale lock
// (docs/design/simple-mode.md 4.1).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // True if the block has a note or a hit in any part.
  function hasPartNotes(pattern) {
    var parts = pattern && pattern.parts;
    if (!parts) return false;
    return Object.keys(parts).some(function (name) { return Array.isArray(parts[name]) && parts[name].length > 0; });
  }

  // The part's sound before the user chooses one (src/presets/part-sounds.js).
  function soundOf(part) {
    var set = App.presets && App.presets.partSounds;
    if (!set || !set[part]) throw new Error('the part sounds are not loaded');
    return set[part];
  }

  // The sound a melodic part plays in this song: the one chosen on the
  // Sounds stage (song.partSounds[part], Simple slice 5), which the song
  // keeps whole so it plays without the library, or the part's own.
  // -> { id, name, sound }: `sound` the settings it was made with (where
  // the song holds it, its stored form's labels, FMT-032), which the planner
  // and the parts path read.
  // The counter line (core.COUNTER_PART) plays its own sound where the song
  // holds one (song.partSounds.counter, 10 December 2026), else the Tune's.
  function partSoundOf(song, part) {
    var chosen = song ? core.partSoundsOf(song)[part] : null;
    if (chosen && typeof chosen === 'object' && chosen.sound) return { id: chosen.id, name: chosen.name, sound: core.soundForm.settingsOf(chosen.sound) };
    if (part === core.COUNTER_PART) return partSoundOf(song, 'tune');
    var own = soundOf(part);
    return { id: own.id, name: own.name, sound: own.sound };
  }

  // The settings of a sound the song stores (core.soundForm.settingsOf).
  var settingsOf = function (x) { return core.soundForm.settingsOf(x); };

  // ---- the kit (Simple slice 4)

  // The song's kit: its own copy, kept with the song (its drums in the
  // song's sounds list, FMT-033: core.partSoundsOf(song).drums = { id,
  // name, kit: { main, drums } }; a song built by hand may keep it in
  // song.partSounds.drums), or a kit
  // named by id (a song made before songs held copies, or not yet saved),
  // or the default kit; a kit this version does not have plays as the
  // default kit. Each drum read (core.soundForm.drumView: { id, name,
  // role, sound, form, frames }), a preset kit's written again at the
  // song's chip clock where it is not the one the presets are stored at
  // (core.soundForm.presetClock, the 128K's).
  // -> { id, name, main, drums }
  var PRESET_CLOCK = null;
  function kitOf(song) {
    var p = App.presets;
    var v = song ? core.partSoundsOf(song).drums : undefined;
    if (v && typeof v === 'object' && v.kit && Array.isArray(v.kit.drums)) {
      return { id: v.id, name: v.name, main: v.kit.main || [], drums: v.kit.drums.map(function (d) { return core.soundForm.drumView(d); }) };
    }
    if (!p || !p.kits) throw new Error('the part sounds are not loaded');
    var kit = p.kits[v] || p.kits[soundOf('drums').kit];
    var clock = song && song.target && song.target.clock;
    if (PRESET_CLOCK === null) PRESET_CLOCK = core.soundForm.presetClock();
    if (!clock || clock === PRESET_CLOCK) return kit;
    return { id: kit.id, name: kit.name, main: kit.main, drums: kit.drums.map(function (d) { return core.soundForm.drumView(d, clock); }) };
  }

  // ---- a song holds what it uses (D0k, 5 December 2026)

  var copyOf = function (v) { return JSON.parse(JSON.stringify(v)); };
  // A kit as the song keeps its copy of it: each drum { id, name, role,
  // sound } with its sound written at the chip `clock` (left out: as the
  // kit holds it).
  function kitCopy(kit, clock) {
    var drums = kit.drums.map(function (d) {
      var sound = clock ? core.soundForm.storeDrum(core.soundForm.drumView(d).frames, clock) : copyOf(d.sound);
      return { id: d.id, name: d.name, role: d.role, sound: sound };
    });
    return { id: kit.id, name: kit.name, kit: { main: copyOf(kit.main || []), drums: drums } };
  }
  // The parts a song uses: those with a note or hit in any block, of the
  // song or of the project's other songs. -> { tune, chords, bass, drums }
  function partsUsed(song) {
    var used = { tune: false, chords: false, bass: false, drums: false };
    var lists = [song.patterns || []];
    (song.subsongs || []).forEach(function (s) { if (s && Array.isArray(s.patterns)) lists.push(s.patterns); });
    lists.forEach(function (patterns) {
      patterns.forEach(function (p) {
        var parts = p && p.parts;
        if (!parts) return;
        Object.keys(used).forEach(function (k) { if (Array.isArray(parts[k]) && parts[k].length) used[k] = true; });
      });
    });
    return used;
  }
  // True if the song has its own copy of the part's sound or kit.
  function holdsCopy(song, part) {
    var v = core.partSoundsOf(song)[part];
    if (!v || typeof v !== 'object') return false;
    return part === 'drums' ? !!(v.kit && Array.isArray(v.kit.drums)) : !!v.sound;
  }
  // The song's chosen sounds with a copy of each sound and kit its parts use
  // and it has no copy of: what it plays now (`set` absent), or the set
  // given (the earlier defaults, for a song saved before songs held copies).
  // A kit named by id is copied from the kit of that id. Does not change
  // `song`; returns the song's own object where nothing is missing, null
  // where the song has none and needs none. Needs the part sounds.
  function withCopies(song, set) {
    var p = App.presets;
    var held = core.holdsPartSounds(song) ? core.partSoundsOf(song) : null;
    if (!p || !p.kits || !p.partSounds) return held;
    var used = partsUsed(song);
    // A counter line with no sound of its own plays the Tune's, so a song
    // with counter notes holds the Tune's sound too.
    if (!used.tune && !holdsCopy(song, core.COUNTER_PART) && (song.patterns || []).some(function (p) { return !!(p && p.parts && Array.isArray(p.parts.counter) && p.parts.counter.length); })) used.tune = true;
    var missing = Object.keys(used).filter(function (k) { return used[k] && !holdsCopy(song, k); });
    if (!missing.length) return held;
    var out = held || {};
    missing.forEach(function (part) {
      if (part === 'drums') {
        var named = typeof out.drums === 'string' ? p.kits[out.drums] : null;
        var kit = named || (set ? p.kits[set.drums.kit] : kitOf(song));
        out.drums = kitCopy(kit, song.target.clock);
      } else {
        var own = set ? set[part] : partSoundOf(song, part);
        out[part] = { id: own.id, name: own.name, sound: core.soundForm.store(settingsOf(own.sound), song.target.clock) };
      }
    });
    return out;
  }
  // A song read from a file saved before songs held copies: each part it
  // uses and holds no copy of is given the earlier default (or the earlier
  // kit it names), so it sounds as it did. Changes `song`.
  function keepEarlierSounds(song) {
    var set = App.presets && App.presets.earlierPartSounds;
    if (!set) return song;
    var v = withCopies(song, set);
    if (v) core.setPartSounds(song, v);
    return song;
  }

  // Where a kit lacks a drum, the nearest it has, in this order
  // (presets/beats.md 1: ride becomes closed hat, clap becomes snare, a
  // missing low tom becomes the high tom; the rest [A], by likeness of
  // sound). Every kit has a kick and a snare, so the snare is the last.
  var NEAREST = {
    hat: ['ride', 'openHat'], openHat: ['hat', 'ride'], ride: ['hat', 'openHat'],
    clap: ['snare'], snare: ['clap', 'noiseSnare'], rim: ['snare'], noiseSnare: ['snare'],
    highTom: ['lowTom', 'zapTom', 'metal'], lowTom: ['highTom', 'zapTom', 'metal'], zapTom: ['highTom', 'lowTom'],
    crash: ['openHat', 'ride', 'riser'], riser: ['crash', 'openHat'], metal: ['rim', 'ride'], crackle: ['hat', 'ride', 'openHat'], kick: []
  };
  function hasDrum(kit, id) { return kit.drums.some(function (d) { return d.id === id; }); }
  // The id of the kit's drum that plays a hit naming `id`.
  function resolveDrum(kit, id) {
    if (hasDrum(kit, id)) return id;
    var near = NEAREST[id] || [];
    for (var i = 0; i < near.length; i++) if (hasDrum(kit, near[i])) return near[i];
    return hasDrum(kit, 'snare') ? 'snare' : kit.drums[0].id;
  }

  // A note's own sound (EDT-027): the palette sound it names, handed to the planner with the note
  // (the part keeps its usual sound; the planner plays this note in the sound given).
  function ownTone(song, n, into) {
    var e = n.sound !== undefined ? core.paletteEntry(song, n.sound) : null;
    if (e && e.kind === 'tone') into.sound = settingsOf(e.sound);
    return into;
  }

  var SCENE_NOTE = ['baseNoise', 'buzzSlide', 'onOff', 'soundFrom', 'patternFrom'];
  // A note's own loudness and movement, as the planner takes them.
  function extras(n, into) {
    if (n.loudness !== undefined) into.loudness = n.loudness;
    if (n.moves) {
      var moves = {};
      var any = false;
      Object.keys(n.moves).forEach(function (k) { if (n.moves[k]) { moves[k] = true; any = true; } });
      if (any) into.moves = moves;
    }
    // Moves of its own on the note or the buzz (EDT-021).
    if (n.move) into.move = n.move;
    // The tone slide in period steps (SND-028).
    if (n.toneSlide) into.toneSlide = n.toneSlide;
    // The portamento in period steps (SND-028; a Tune or Bass note's; an
    // Echo copy plays without it).
    if (n.portamento) into.portamento = n.portamento;
    // Job 3's (SND-028): base noise, the buzz slide, on/off and the sound's
    // or chord pattern's start (an Echo copy plays without them).
    SCENE_NOTE.forEach(function (k) { if (n[k] !== undefined) into[k] = n[k]; });
    return into;
  }
  // A part's own channel volume (SND-028; song.partLoudness), 15 where it
  // has none: the loudness of its notes that have none of their own.
  function partLoudnessOf(song, name) {
    var l = song.partLoudness && song.partLoudness[name];
    return l === undefined ? 15 : l;
  }

  // How many frames each step of a block lasts, a list with one number a
  // step: the block starts at `pace` (a plain speed, or a pace of true
  // tempo, tempo.js), and a speed effect on a step (the tempo change of
  // Simple view, Pro's B effect) sets the speed or tempo from that step on,
  // until the next one (simple-mode.md 2.3). A tempo's run of speeds
  // carries on across blocks (EDT-020).
  function blockPace(song, patternIndex, pace) {
    var pattern = song.patterns[patternIndex];
    var out = [];
    var means = [];
    var bpms = [];
    var now = core.paceOf(pace);
    // The mean depends on the run of speeds alone, the same list from step to step until a tempo change.
    var meanFor = null, mean = 0;
    for (var row = 0; row < pattern.rows; row++) {
      for (var c = 0, cn = core.songChips.cellAddresses(pattern).length; c < cn; c++) {
        var cell = core.songChips.cellsOfChannel(pattern, c)[row];
        if (cell && cell.effects) cell.effects.forEach(function (fx) { if (fx.type === 'speed') now = core.effectPace(song, fx); });
      }
      out.push(core.paceLength(now));
      if (now.speeds !== meanFor) { meanFor = now.speeds; mean = core.paceFrames(now); }
      means.push(mean);
      bpms.push(typeof now.bpm === 'number' ? now.bpm : null);
      now = core.paceNext(now);
    }
    // means: the frames a step the tempo in force averages, step by step
    // (a tempo's mark changes only where the tempo does); bpms: the tempo
    // asked for, where the speeds come from one (else null).
    return { speeds: out, means: means, bpms: bpms, end: now };
  }
  function rowSpeeds(song, patternIndex, pace) { return blockPace(song, patternIndex, pace).speeds; }
  // The pace each position of the order starts at as the song first plays
  // it (the one walk the planner's contexts and core.paceAt read): the
  // song's pace, then each block's end (blockPace) in order, read from the
  // order, the loop and the speed cells alone, with no note played. The
  // first play runs to the loop's end (core.loopOf; a song that plays once,
  // to its last position), so a position after it (the outro) is null: the
  // first play never starts it. -> [pace or null], by position
  function positionPaces(song) {
    var n = song && Array.isArray(song.positions) ? song.positions.length : 0;
    var once = core.playsOnce ? core.playsOnce(song) : true;
    var last = !once && core.loopOf && n ? core.loopOf(song).end.position : n - 1;
    var out = [];
    var pace = core.songPace(song);
    for (var i = 0; i < n; i++) {
      out.push(i <= last ? pace : null);
      if (i < last) pace = blockPace(song, song.positions[i], pace).end;
    }
    return out;
  }

  // The frame each step of a block starts on, and one past the last: a list
  // of one more than the steps.
  function rowStarts(song, patternIndex, speed) {
    var starts = [0];
    rowSpeeds(song, patternIndex, speed).forEach(function (n) { starts.push(starts[starts.length - 1] + n); });
    return starts;
  }

  // The planner's input for one block, at `speed` frames a step to begin
  // with (and as often as a tempo change says otherwise).
  // -> { machine, length, ways, parts } (docs/02-architecture.md, planner.js)
  // The machine whose timing a block is planned at: the song's own, from
  // the machine table, when the engine has its clock and frame timing (or the one it
  // plays as); otherwise the reference machine (ENG-010), the table's first.
  function plannedAs(id) {
    var row = core.machines.machine(id);
    var ids = row ? [row.id, row.as] : [];
    for (var i = 0; i < ids.length; i++) {
      var r = ids[i] ? core.machines.machine(ids[i]) : null;
      if (r && r.chipClock > 0 && r.frame) return r.id;
    }
    return core.machines.listed()[0].id;
  }

  // Thicken when there is room (SND-019): the mark on a part's chosen sound,
  // as the planner takes it: true, or the sound's own cents; null unmarked.
  function thickenOf(song, part) {
    var v = core.partSoundsOf(song)[part];
    if (!v || typeof v !== 'object' || v.thicken !== true) return null;
    var own = v.sound && settingsOf(v.sound).thicken;
    return own && typeof own === 'object' ? { cents: own.cents } : true;
  }

  function blockPlan(song, patternIndex, speed) {
    var input = blockPlanAlone(song, patternIndex, speed);
    beforeFromOrder(song, patternIndex, speed, input);
    return input;
  }
  // The same input, with the map from the planner's lists back to what is
  // written in the block (every display edits every song,
  // docs/design/every-view.md 1.2 point 1), kept apart from the input so
  // the input, and so every plan and every block's mark, is as before.
  // -> { input, written } where written, by the input's list and place:
  //   tune, bass, counter: [index in pattern.parts[part]]
  //   chords: [{ row, indexes }] (the notes of pattern.parts.chords starting on that step)
  //   echo: [the written thing it echoes: { part, index } or { part: 'chords', row, indexes }]
  //   drums: [{ index, roll }] (index in pattern.parts.drums; roll true for a roll's quick hit)
  function blockPlanWritten(song, patternIndex, speed) {
    var written = {};
    var input = blockPlanAlone(song, patternIndex, speed, written);
    beforeFromOrder(song, patternIndex, speed, input);
    return { input: input, written: written };
  }
  // A plan made block by block (the room maps, the clash list) gives a
  // Tune or Bass part whose first note glides the part's last note in the
  // block before it in the song's order as its `before` (SND-028, ruled 9
  // December 2026; core.beforeFromOrder in scene.js, loaded with the
  // features group, as a glide is one of the scene's features). Playing
  // and every export take `before` from the sequencer instead (planBlockFull).
  function beforeFromOrder(song, patternIndex, speed, input) {
    var glides = ['tune', 'bass'].filter(function (role) {
      var p = input.parts[role];
      return p && p.notes.length && p.notes.reduce(function (a, n) { return n.on < a.on ? n : a; }, p.notes[0]).portamento;
    });
    if (glides.length && App.allocator && App.allocator.partEnds) core.beforeFromOrder(song, patternIndex, speed, input, glides, blockPlanAlone);
  }

  function blockWays(input, own) {
    if (own.ways) {
      var ways = {};
      Object.keys(input.ways || {}).forEach(function (id) { ways[id] = input.ways[id]; });
      Object.keys(own.ways).forEach(function (id) { ways[id] = own.ways[id]; });
      input.ways = ways;
    }
    if (own.partWays) {
      var all = {};
      Object.keys(input.partWays || {}).forEach(function (part) { all[part] = input.partWays[part]; });
      Object.keys(own.partWays).forEach(function (part) {
        var mine = {};
        Object.keys(all[part] || {}).forEach(function (id) { mine[id] = all[part][id]; });
        Object.keys(own.partWays[part]).forEach(function (id) { mine[id] = own.partWays[part][id]; });
        all[part] = mine;
      });
      input.partWays = all;
    }
  }

  // A part's notes that hold cells (UIX-026; core.validateSong, `cells`),
  // played as a tracker column plays them (core.cellColumn), for the
  // planner to place: `list` the part's notes (each { row, length, note,
  // loudness, cells }, a chord's lowest note with `steps`), `at` a step's
  // first frame, `loud` the part's own volume. -> for each note of the list,
  // its frames as cells (core.cellColumn), or null for a note without
  // cells; null when no note of the list holds any.
  // `under` (optional): for each note of the list, its own sound as an
  // instrument (soundsUnder), for a note holding cells that names no
  // instrument: it plays that sound under its cells, at full volume (the
  // sound's frames hold its loudness), to the part's next note.
  function playedAsCells(song, list, at, loud, length, base, under) {
    if (!core.cellColumn || !list.some(function (n) { return !!cellsOf(song, n); })) return null;
    var order = list.map(function (n, i) { return i; }).sort(function (a, b) { return list[a].row - list[b].row || a - b; });
    var extra = [];
    // Each sound under its cells is a working copy's own instrument, after
    // the song's, with the next id (FMT-033).
    var firstExtra = core.instrumentNextId(song);
    var notes = order.map(function (i) {
      var n = list[i];
      var held = cellsOf(song, n);
      var u = under ? under[i] : null;
      var x = { on: at(n.row), off: at(n.row + n.length), note: n.note, volume: n.loudness === undefined ? loud : n.loudness, played: !!held };
      if (x.played) {
        // A note playing a song instrument plays its own one-effect fields
        // as its own step's cell would (they have no sound of theirs under it).
        if (!u) held = withOwnFields(n, held);
        x.cells = held.map(function (c) {
          var cell = {};
          Object.keys(c).forEach(function (k) { if (k !== 'at') cell[k] = c[k]; });
          return { frame: at(n.row + c.at), cell: cell };
        });
        if (u) {
          x.volume = 15;
          x.off = u.end;
          x.under = { sample: firstExtra + extra.length, env: u.env };
          extra.push(u.sample);
        } else if (n.steps) x.steps = n.steps;
      }
      return x;
    });
    var made = core.cellColumn(extra.length ? Object.assign({}, song, { samples: core.instrumentsPlus(song, extra).samples }) : song, notes, length, base);
    var out = list.map(function () { return null; });
    order.forEach(function (i, k) { out[i] = made[k]; });
    return out;
  }

  // How many steps a drum hit holding cells plays for: to the next step a
  // hit starts on, else the block's end.
  function hitLength(hits, h, rows) {
    var next = rows;
    hits.forEach(function (x) { if (x.row > h.row && x.row < next) next = x.row; });
    return next - h.row;
  }

  // The song instrument a note's own sound names: a palette `instrument`
  // sound, its number counted from 0 as cells and Pro's palette list count
  // (D0k, 16 December 2026), or null.
  function instrumentOf(song, n) {
    var e = n && n.sound !== undefined && core.paletteEntry ? core.paletteEntry(song, n.sound) : null;
    return e && e.kind === 'instrument' && typeof e.sample === 'number' ? e.sample : null;
  }
  // The cells a part note plays as (UIX-026): its own, with the instrument
  // its sound names on its own step (a cell's own instrument there wins),
  // so a palette instrument on a note plays exactly as the same instrument
  // in a cell; null for a note with neither. `sample`: an instrument the
  // note's own step plays where nothing names one (a drum hit's drum).
  // A cell naming its instrument by id is played as naming it by `sample`
  // (core.cellBySample), as a column's cell is.
  function cellsOf(song, n, sample) {
    var inst = sample !== undefined ? sample : instrumentOf(song, n);
    var list = Array.isArray(n.cells) ? n.cells : null;
    if (list && core.cellBySample && list.some(function (c) { return core.namesInstrumentById(song, c); })) list = list.map(function (c) { return core.cellBySample(song, c); });
    if (inst === null) return list;
    if (!list && sample !== undefined) return null;
    list = list ? list.slice() : [];
    if (list.length && list[0].at === 0) {
      if (list[0].sample === undefined) list[0] = Object.assign({ sample: inst }, list[0]);
    } else list.unshift({ at: 0, sample: inst });
    return list;
  }

  // True where a note holding cells names a song instrument (a palette
  // instrument, or its own step's cell): it plays that instrument as a cell
  // does. A note holding cells that names none plays its own sound under
  // them (D0k, 16 December 2026: adding a cell field changes nothing else
  // about the note).
  function namesInstrument(song, n) {
    if (instrumentOf(song, n) !== null) return true;
    var c = Array.isArray(n.cells) ? n.cells[0] : null;
    return !!c && c.at === 0 && core.cellInstrument(song, c) !== undefined;
  }
  // A note's one-effect fields as its own step's cell holds them (the
  // effect column's forms, every-view.md 2.3).
  var AS_CELL = {
    toneSlide: function (v) { return { effect: { type: 'slide', delay: v.delay, step: v.step } }; },
    portamento: function (v) { return { effect: { type: 'portamento', delay: v.delay, step: v.step } }; },
    onOff: function (v) { return { effect: { type: 'onOff', on: v.on, off: v.off } }; },
    buzzSlide: function (v) { return { effect: { type: 'envelopeSlide', delay: v.delay, step: v.step } }; },
    soundFrom: function (v) { return { effect: { type: 'samplePosition', line: v } }; },
    patternFrom: function (v) { return { effect: { type: 'ornamentPosition', step: v } }; },
    baseNoise: function (v) { return { noise: v }; }
  };
  core.noteFieldsAsCell = AS_CELL;
  // A note's cells with its one-effect fields put first in its own step's
  // cell (the cell's own noise wins), for a note playing a song instrument.
  function withOwnFields(n, held) {
    var keys = Object.keys(AS_CELL).filter(function (k) { return n[k] !== undefined; });
    if (!keys.length) return held;
    var list = held.slice();
    var own = list.length && list[0].at === 0 ? Object.assign({}, list[0]) : { at: 0 };
    var fx = [];
    keys.forEach(function (k) {
      var x = AS_CELL[k](n[k]);
      if (x.effect) fx.push(x.effect);
      if (x.noise !== undefined && own.noise === undefined) own.noise = x.noise;
    });
    if (fx.length) own.effects = fx.concat(own.effects || []);
    if (list.length && list[0].at === 0) list[0] = own; else list.unshift(own);
    return list;
  }

  // The sound each note of a part plays (D0k, 16 December 2026: a part note
  // holds its cells alongside its own sound, moves and movements, and both
  // are played), as an instrument the cells play over: the part planned
  // alone, as it is written, and each note's channel read frame by frame
  // from its first frame to the part's next note (its fade included), as an
  // instrument of lanes, one step a frame: its volume, tone and noise
  // switches and buzz, its tone period as a pitch from the note's own, its
  // noise period, its buzz period from its first, the buzz shape where the
  // plan writes it. `input`: the block's input with the part in it (no
  // `played` yet); `which`: [{ key (the plan's source), on, end, note }].
  // -> for each, { sample, env: { period, shape } | null (the buzz it
  // starts with), end }.
  function soundsUnder(song, input, name, which) {
    var alone = { machine: input.machine, length: input.length, parts: {} };
    ['ways', 'order', 'partWays', 'clock', 'detune'].forEach(function (k) { if (input[k] !== undefined) alone[k] = input[k]; });
    alone.parts[name] = input.parts[name];
    var plan = App.allocator.plan(alone);
    var period = core.songPeriodLookup(song);
    var lastWrite = null;
    var writes = [];
    plan.frames.forEach(function (r, f) { if (r[13] !== 0xFF) lastWrite = r[13]; writes[f] = lastWrite; });
    return which.map(function (w) {
      var steps = { volume: [], switches: [], pitch: [], noise: [], buzz: [], shape: [] };
      var env = null;
      var pitch = 0;
      for (var f = w.on; f < w.end; f++) {
        var r = plan.frames[f];
        var c = plan.sources && plan.sources[f] ? plan.sources[f].indexOf(w.key) : -1;
        if (c < 0) {
          steps.volume.push({ volume: 0 }); steps.switches.push({}); steps.pitch.push(pitch);
          steps.noise.push(0); steps.buzz.push(0); steps.shape.push(null);
          continue;
        }
        var vol = r[8 + c];
        var toneOn = !((r[7] >> c) & 1);
        var noiseOn = !((r[7] >> (c + 3)) & 1);
        var buzz = !!(vol & 0x10);
        var envPeriod = r[11] | (r[12] << 8);
        if (buzz && !env) env = { period: envPeriod, shape: r[13] !== 0xFF ? r[13] : writes[f] === null ? 0 : writes[f] };
        pitch = (r[2 * c] | (r[2 * c + 1] << 8)) - period(w.note);
        var sw = {};
        if (toneOn) sw.tone = true;
        if (noiseOn) sw.noise = true;
        if (buzz) sw.buzz = true;
        steps.volume.push({ volume: vol & 15 });
        steps.switches.push(sw);
        steps.pitch.push(pitch);
        steps.noise.push(noiseOn ? r[6] : 0);
        steps.buzz.push(buzz && !noiseOn && env ? envPeriod - env.period : 0);
        steps.shape.push(buzz && r[13] !== 0xFF ? r[13] : null);
      }
      if (!steps.pitch.length) { steps.volume.push({ volume: 0 }); steps.switches.push({}); steps.pitch.push(0); steps.noise.push(0); steps.buzz.push(0); steps.shape.push(null); }
      var lanes = {};
      Object.keys(steps).forEach(function (k) { lanes[k] = { steps: steps[k], loop: steps[k].length - 1 }; });
      return { sample: { name: '', lanes: lanes }, env: env, end: w.end };
    });
  }
  // The sound under each note of a part holding cells that names no
  // instrument (soundsUnder), or null: `list` the notes as playedAsCells
  // takes them, `keyOf(i)` the plan's source of note i, `next(i)` the frame
  // the part's next note starts (else the block's end).
  function underOf(song, input, name, list, keyOf, onOf, next) {
    var which = [];
    var at = [];
    list.forEach(function (n, i) {
      if (!Array.isArray(n.cells) || namesInstrument(song, n)) return;
      at.push(i);
      which.push({ key: keyOf(i), on: onOf(i), end: next(i), note: n.note });
    });
    if (!which.length) return null;
    var made = soundsUnder(song, input, name, which);
    var out = list.map(function () { return null; });
    at.forEach(function (i, k) { out[i] = made[k]; });
    return out;
  }
  // The sound a note of a part plays under its cells (soundsUnder), as an
  // instrument a song could hold, for the tests and the comparisons: the
  // buzz it starts with as the instrument's own envelope at a fixed period.
  // `index` counts the part's notes as written (the Chords: its chords by
  // step; the counter line: by step). -> { sample, on, end } (frames) or null.
  function soundUnder(song, patternIndex, part, index) {
    var speed = core.songPace ? core.songPace(song) : song.speed;
    var input = blockPlanAlone(song, patternIndex, speed);
    var starts = rowStarts(song, patternIndex, speed);
    var at = function (row) { return starts[Math.min(row, starts.length - 1)]; };
    var parts = song.patterns[patternIndex].parts || {};
    var list = part === 'chords'
      ? Object.keys((parts.chords || []).reduce(function (a, n) { a[n.row] = n; return a; }, {})).map(Number).sort(function (a, b) { return a - b; })
        .map(function (row) { var ns = parts.chords.filter(function (n) { return n.row === row; }); return { row: row, note: Math.min.apply(null, ns.map(function (n) { return n.note; })) }; })
      : part === 'counter' ? (parts.counter || []).slice().sort(function (a, b) { return a.row - b.row; }) : parts[part] || [];
    if (!input.parts[part] || !list[index]) return null;
    ['tune', 'bass', 'chords', 'counter'].forEach(function (k) {
      var p = input.parts[k];
      if (p) (p.notes || p.chords).forEach(function (x) { delete x.played; });
    });
    var on = at(list[index].row);
    var made = soundsUnder(song, input, part, [{ key: part + ':' + index, on: on, end: nextOn(list, at, input.length)(index), note: list[index].note }])[0];
    var sample = made.sample;
    if (made.env) sample.envelope = { shape: made.env.shape, period: made.env.period, followsNote: false };
    return { sample: sample, on: on, end: made.end };
  }
  core.soundUnder = soundUnder;

  // ---- a cell naming a song sound (one song, one format; docs/02-architecture.md,
  // "A cell naming a song sound")
  // A cell's `sound`: { id } (a sound of the song's one id space,
  // songSoundOf: a sound of its palette or a drum of its kit), with
  // `lite: true` for its Lite version (FMT-033: no part names, no second
  // palette reference).
  // The way of a sound a note plays (the last range whose note is reached,
  // else the sound), as the planner's wayOf.
  function wayFor(s, note) {
    var w = s;
    if (Array.isArray(s.ranges)) s.ranges.forEach(function (r) { if (note >= r.from) w = r.sound; });
    return w;
  }
  // The sound a cell or a drum's turn names by `id` in the song's one id
  // space (FMT-033): { entry } (a sound of the song's palette: a tone, a
  // drum or an instrument), { drum: id } (a drum of the song's kit, one of
  // core.PART_DRUMS: played as the kit's drum, or the nearest it has), or
  // null. A palette sound never takes a kit drum's id (the song check
  // refuses it), so an id names one sound.
  function songSoundOf(song, id) {
    if (typeof id !== 'string' || !id) return null;
    var e = core.listEntryOf(song, id);
    // The Drums part's kit's drum (its sound in the list, FMT-033) plays as a kit drum.
    if (e && e.kind === 'drum' && e.kit !== undefined) return { drum: id };
    if (e) return { entry: e };
    return core.PART_DRUMS && core.PART_DRUMS.indexOf(id) !== -1 ? { drum: id } : null;
  }
  // What a cell naming a sound plays at `note`: { sample } (a palette
  // instrument: the cell plays it as its own instrument), { sound, lite? }
  // (a sound as a part keeps it, for the planner, and with lite: true its
  // Lite version), { drum } (a kit drum), or { error } (why it cannot).
  function cellSoundOf(song, ref, note) {
    var isObj = core.small.isObject;
    var form = 'must be { id }, with lite: true for its Lite version';
    // An instrument's own sound in the list, named by the number of its id (FMT-033).
    if (typeof ref === 'number') {
      var own = core.listEntryOf(song, '#' + ref);
      return isObj(own) && own.list === true && own.kind === 'instrument' && typeof own.sample === 'number' ? { sample: own.sample } : { error: 'there is no instrument listed as #' + ref };
    }
    if (!isObj(ref) || typeof ref.id !== 'string' || !ref.id || Object.keys(ref).some(function (k) { return k !== 'id' && k !== 'lite'; })) return { error: form };
    if (ref.lite !== undefined && ref.lite !== true) return { error: 'lite must be true, or left out' };
    var named = songSoundOf(song, ref.id);
    if (!named) return { error: 'there is no sound ' + ref.id };
    // A kit drum (layout 14): the song's kit's drum, or the nearest it has, as a drum grid's hit plays.
    if (named.drum !== undefined) {
      if (ref.lite) return { error: 'a drum has no Lite version' };
      var kd = kitDrumOf(song, named.drum);
      return kd.error ? kd : { drum: kd };
    }
    var e = named.entry;
    if (e.kind === 'instrument') {
      if (ref.lite) return { error: 'an instrument has no Lite version' };
      return { sample: e.sample };
    }
    if (e.kind !== 'tone') return { error: 'a drum is not a note\'s sound' };
    var base = settingsOf(e.sound);
    var stored = core.soundForm.formOf(e.sound);
    // `form`: the lanes the song stores the sound as, which the sequencer plays.
    if (!ref.lite) return stored ? { sound: base, form: stored } : { sound: base };
    // The Lite version of the way the note plays, with the sound's own move
    // where it has none, as the planner plays it standing in.
    var lite = wayFor(base, note).lite;
    if (!isObj(lite)) return { error: 'the sound has no Lite version at that note' };
    if (lite.move === undefined && base.move !== undefined) lite = Object.assign({}, lite, { move: base.move });
    return { sound: base, lite: lite };
  }
  // A kit drum named `id` (one of core.PART_DRUMS) as the song plays it: the
  // song's kit's drum, or the nearest it has (resolveDrum), as a drum grid's
  // hit naming it. -> { role, form (its lanes at the song's clock) } or { error }
  function kitDrumOf(song, id) {
    if (!core.PART_DRUMS || core.PART_DRUMS.indexOf(id) === -1) return { error: 'there is no kit drum ' + id };
    var kit;
    try { kit = kitOf(song); } catch { return { error: 'the part sounds are not loaded' }; }
    var name = resolveDrum(kit, id);
    var d = kit.drums.filter(function (x) { return x.id === name; })[0];
    return { role: d.role, form: d.form };
  }
  // What a cell's drum's turn (`hit`, layout 14) plays: { drum: { role,
  // form }, loudness (core.HIT_LOUDNESS of its level), whole, carryOn,
  // roll (the hits it plays in its step: 1, or its roll) } or { error }.
  // `hit`: { id } (a drum of the song's one id space, songSoundOf: a kit
  // drum, a drum of the song's palette), level 1 to 3 (left out: 2),
  // whole: true, carryOn: true, roll: 2, 3 or 4 (FMT-035).
  function cellHitOf(song, hit) {
    if (!core.small.isObject(hit) || typeof hit.id !== 'string' || !hit.id) return { error: 'must be { id }, with level, whole, carryOn and roll' };
    var named = songSoundOf(song, hit.id);
    if (!named) return { error: 'there is no drum ' + hit.id };
    var drum;
    if (named.entry) {
      var e = named.entry;
      if (e.kind !== 'drum') return { error: 'a drum\'s turn names a drum, not a ' + e.kind };
      drum = { role: e.drum.role, form: core.soundForm.drumView(e.drum).form };
    } else {
      drum = kitDrumOf(song, named.drum);
      if (drum.error) return drum;
    }
    var level = hit.level === undefined ? 2 : hit.level;
    if (!core.HIT_LOUDNESS[level]) return { error: 'level must be 1, 2 or 3' };
    return { drum: drum, loudness: core.HIT_LOUDNESS[level], whole: hit.whole === true, carryOn: hit.carryOn === true, roll: hit.roll === undefined ? 1 : hit.roll };
  }
  // The frames a column's run of notes naming sounds plays (the sequencer's
  // cell machine, for a run with a sound the one sound form does not hold
  // yet: a vibrato, a glide from the note before; the rest it plays from the
  // lanes, laneRunFrames): the notes planned as a Tune part of them alone, the
  // song's machine, clock and detune, each note in its own sound (the
  // planner plays them so in every way), and channel A read frame by frame.
  // `notes`: [{ on, off (frames from the run's start), note, loudness,
  // sound, lite (optional: its Lite version, played as the planner plays a
  // note whose buzz another part holds: on every frame its buzz would
  // play, and its own sound on the others), or played (in place of sound:
  // a note an instrument plays, its frames as the cells play them, as
  // core.cellColumn gives them; the planner plays them as a part note's in
  // an instrument) }]; `length`: the run's
  // frames. -> for each frame [tone period, volume register, mixer bits (1
  // tone off, 2 noise off), noise period, buzz period, shape written (or
  // 255), the shape in force].
  // `hits` (optional; a drum's turn, layout 14): [{ on, drum: { role,
  // form } (a kit drum's lanes, as the planner's kit takes it), loudness (0 to
  // 15), whole (true: the whole drum over a held note), carryOn (true: the
  // note carries on under the drum) }], in order. With hits, the run is
  // planned with the drums taking turns with the Tune on its channel (the
  // part order chords, bass, drums, Tune: the last two share channel A, the
  // drums first), so the planner plays each drum and starts the note again
  // after it as it does a drum on a part note's channel; each hit's frames,
  // to the next hit, come from the plan with its own two rules.
  var TURN_ORDER = ['chords', 'bass', 'drums', 'tune'];
  var ruleKey = function (h) { return (h.whole ? 'w' : '') + (h.carryOn ? 'c' : ''); };
  // `before` (optional, SND-028): the column's note before the run, as the
  // planner's part takes it ({ note, on, toneSlide, porta }); a note's
  // `portamento` glides from the note before it, as a part note's does.
  // A note's `ornament` (FMT-038: [{ at, steps, loop }], soundRunOf's): each
  // frame plays as the note plus its step there would, so the run is planned
  // once more for each step its ornaments hold, every note with one moved by
  // that step, and each frame of such a note taken from the plan of its step
  // (core.ornamentStep, from the note's age the plan gives); a frame with its
  // tone off keeps the tone period sent last, as the chip does.
  function soundRunFrames(song, notes, length, hits, before) {
    if (!App.allocator || !App.allocator.plan) throw new Error('the planner is not loaded');
    hits = Array.isArray(hits) ? hits : [];
    var shiftBy = 0;
    var planOf = function (lite, rules) {
      var input = { machine: plannedAs(song.target.machine), length: length, parts: {} };
      if (notes.length) {
        // A note the cells play (`played`) has no sound of its own: the
        // part's is the first sound note's, else the Tune's, as a block of
        // parts gives a Tune of notes in an instrument.
        var first = notes.filter(function (n) { return !n.played; })[0];
        input.parts.tune = { sound: first ? first.sound : partSoundOf(song, 'tune').sound, notes: notes.map(function (n) {
          if (n.played) return { on: n.on, off: n.off, note: n.note, loudness: n.loudness, played: n.played };
          var x = { on: n.on, off: n.off, note: n.note + (n.ornament ? shiftBy : 0), loudness: n.loudness, sound: lite && n.lite ? n.lite : n.sound };
          if (n.portamento) x.portamento = n.portamento;
          return x;
        }) };
        if (before && notes.some(function (n) { return !!n.portamento; })) input.parts.tune.before = before;
        if (lite && first && first.lite) input.parts.tune.sound = first.lite;
      }
      if (hits.length) {
        var kit = {};
        input.parts.drums = { kit: kit, hits: hits.map(function (h, i) {
          var name = 'd' + i;
          kit[name] = h.drum.form ? { role: h.drum.role, form: h.drum.form } : { role: h.drum.role, frames: h.drum.frames };
          var x = { drum: name, on: h.on };
          if (h.loudness !== 15) x.loudness = h.loudness;
          return x;
        }) };
        input.order = TURN_ORDER.slice();
        input.partWays = { drums: { drumsAttackOnly: rules.indexOf('w') === -1 }, tune: { chordCarriesOn: rules.indexOf('c') !== -1 } };
      }
      if (song.target.clock !== core.machines.chipClock(input.machine)) input.clock = song.target.clock;
      if (core.detuneOf(song)) input.detune = core.detuneOf(song);
      // The song's own volume table, read as every other note reads it (core.channelLevel).
      if (song.volumeTable) input.levels = core.levelTable(song);
      return keptPlan(input);
    };
    // The rules in force on each frame: the last hit's from its frame on.
    var rulesAt = new Array(length);
    var keys = {};
    var first = hits.length ? ruleKey(hits[0]) : '';
    for (var g0 = 0; g0 < length; g0++) rulesAt[g0] = first;
    hits.forEach(function (h, i) {
      var k = ruleKey(h);
      keys[k] = true;
      var end = i + 1 < hits.length ? hits[i + 1].on : length;
      for (var g = h.on; g < end && g < length; g++) rulesAt[g] = k;
    });
    if (!hits.length) keys[''] = true;
    var plans = {};
    var litePlans = {};
    // The frames of the notes naming a Lite version, where the plan of
    // their own sounds plays the buzz, come from the plan of their Lite versions.
    var anyLite = notes.some(function (n) { return !!n.lite; });
    Object.keys(keys).forEach(function (k) {
      plans[k] = planOf(false, k);
      if (anyLite) litePlans[k] = planOf(true, k);
    });
    var liteAt = new Array(length);
    notes.forEach(function (n, i) {
      var end = i + 1 < notes.length ? notes[i + 1].on : length;
      for (var g = n.on; g < end; g++) liteAt[g] = !!n.lite;
    });
    // The plans of each step the ornaments hold, by step (0 is the plan above).
    var shifted = { 0: { plans: plans, lites: litePlans } };
    var steps = {};
    notes.forEach(function (n) { (n.ornament || []).forEach(function (o) { o.steps.forEach(function (x) { if (x) steps[x] = true; }); }); });
    Object.keys(steps).forEach(function (x) {
      shiftBy = Number(x);
      var own = { plans: {}, lites: {} };
      Object.keys(keys).forEach(function (k) {
        own.plans[k] = planOf(false, k);
        if (anyLite) own.lites[k] = planOf(true, k);
      });
      shifted[x] = own;
    });
    shiftBy = 0;
    var noteAt = new Array(length);
    notes.forEach(function (n, i) {
      var end = i + 1 < notes.length ? notes[i + 1].on : length;
      for (var g = n.on; g < end; g++) noteAt[g] = i;
    });
    // The step a frame of a note with an ornament plays, from the note's age
    // on the channel the plan of no step gives it (0 where none is heard).
    var stepAt = function (f) {
      var i = noteAt[f];
      if (i === undefined || !notes[i].ornament) return 0;
      var plan = plans[rulesAt[f]];
      var src = plan.sources && plan.sources[f];
      for (var c = 0; src && c < 3; c++) {
        if (typeof src[c] !== 'string' || src[c].split('+')[0] !== 'tune:' + i) continue;
        var v = plan.voices[f] && plan.voices[f][c];
        return v && typeof v.age === 'number' ? core.ornamentStep(notes[i].ornament, f, f - v.age) : 0;
      }
      return 0;
    };
    var out = new Array(length);
    var inForce = 0;
    for (var f = 0; f < length; f++) {
      var by = Object.keys(steps).length ? stepAt(f) : 0;
      var set = shifted[by] || shifted[0];
      var r = set.plans[rulesAt[f]].frames[f];
      if (anyLite && liteAt[f] && (r[8] & 0x10)) r = set.lites[rulesAt[f]].frames[f];
      if (r[13] !== 0xFF) inForce = r[13];
      out[f] = [r[0] | (r[1] << 8), r[8], (r[7] & 1) | ((r[7] >> 2) & 2), r[6], r[11] | (r[12] << 8), r[13], inForce];
      if (Object.keys(steps).length && f > 0 && (out[f][2] & 1)) out[f][0] = out[f - 1][0];
    }
    return out;
  }
  // Every cell list of a pattern: its channels, its virtual channel and its extra columns.
  function cellLists(p) {
    var lists = p.channels ? core.songChips.cellAddresses(p).map(function (at) { return core.songChips.cellsAt(p, at); }) : [];
    var v = core.songChips.cellsAt(p, core.songChips.VIRTUAL);
    if (v) lists.push(v);
    if (core.songChips.isMap(p.extra)) Object.keys(p.extra).forEach(function (a) { var x = p.extra[a]; if (Array.isArray(x)) x.forEach(function (l) { lists.push(l); }); });
    return lists;
  }
  // A cell the cell machine alone does not play (layout 14): one naming a
  // song sound, holding a drum's turn (`hit`) or starting late (`delay`).
  // Given the song, a cell naming an instrument by id is not one: it plays
  // and exports as the cell machine's instrument cell (FMT-033).
  var plannedCell = function (c, song) { return !!c && ((c.sound !== undefined && !(song && core.namesInstrumentById(song, c))) || c.hit !== undefined || c.delay !== undefined); };
  function patternHasSoundCells(p, song) {
    return !!p && cellLists(p).some(function (list) { return Array.isArray(list) && list.some(function (c) { return plannedCell(c, song); }); });
  }
  // True where any cell of the song (or the project's other songs) names a
  // sound, holds a drum's turn or starts late.
  function hasSoundCells(song) {
    var lists = [song && Array.isArray(song.patterns) ? song.patterns : []];
    (song && Array.isArray(song.subsongs) ? song.subsongs : []).forEach(function (x) { if (x && Array.isArray(x.patterns)) lists.push(x.patterns); });
    return lists.some(function (patterns) { return patterns.some(function (p) { return patternHasSoundCells(p, song); }); });
  }
  // True where any cell of the song (or the project's other songs) ends a
  // note with a release (FMT-036): until the exports carry a release as its
  // own item, such a song is written as the frames it makes.
  function hasNoteReleases(song) {
    var lists = [song && Array.isArray(song.patterns) ? song.patterns : []];
    (song && Array.isArray(song.subsongs) ? song.subsongs : []).forEach(function (x) { if (x && Array.isArray(x.patterns)) lists.push(x.patterns); });
    return lists.some(function (patterns) {
      return patterns.some(function (p) { return !!p && cellLists(p).some(function (list) { return Array.isArray(list) && list.some(function (c) { return !!c && c.note === 'release'; }); }); });
    });
  }
  core.hasNoteReleases = hasNoteReleases;
  // A part's own channel volume, 15 where it has none (the loudness of its notes that have none).
  core.partLoudnessOf = partLoudnessOf;
  // Thicken's mark on a part's sound as the planner takes it (true, { cents }, or null).
  core.thickenOf = thickenOf;
  core.songSoundOf = songSoundOf;
  core.cellSoundOf = cellSoundOf;
  core.cellHitOf = cellHitOf;
  core.soundRunFrames = soundRunFrames;
  // The machine a song is planned and played as (its own, or the one it plays as).
  core.plannedMachine = plannedAs;
  core.patternHasSoundCells = patternHasSoundCells;
  core.hasSoundCells = hasSoundCells;
  // The frame a part's next note starts after note i (sorted or not), else the block's end.
  function nextOn(list, at, length) {
    return function (i) {
      var end = length;
      list.forEach(function (m) { if (m.row > list[i].row) end = Math.min(end, at(m.row)); });
      return end;
    };
  }

  // The base noise of a block of parts (D0k, 16 December 2026): one noise
  // register for the chip, as in cells. A note's cells set it on the frame
  // they are read (its own step always; a later step while the note still
  // sounds in its column), for every part at once; the block starts at 0,
  // as cells do at each position. Parts read on one frame in the order of
  // their usual channels, A to C (the Tune and its counter line, the Chords
  // and the drums, the Bass), the last setting it, as channel C's cell does
  // after A's. `spans`: [{ rank, on, off, cells (frames) }]. -> for each
  // frame its base noise, or null where no cell sets one.
  function noiseBase(spans, length) {
    var sets = [];
    spans.forEach(function (x, seq) {
      x.cells.forEach(function (c) {
        if (c.cell.noise === undefined) return;
        if (c.frame !== x.on && !(c.frame > x.on && c.frame < x.off)) return;
        sets.push({ frame: c.frame, rank: x.rank, seq: seq, value: c.cell.noise });
      });
    });
    if (!sets.length) return null;
    sets.sort(function (a, b) { return a.frame - b.frame || a.rank - b.rank || a.seq - b.seq; });
    var base = new Array(length);
    var v = 0;
    var k = 0;
    for (var f = 0; f < length; f++) {
      while (k < sets.length && sets[k].frame <= f) v = sets[k++].value;
      base[f] = v;
    }
    return base;
  }
  var NOISE_RANK = { tune: 0, counter: 0, chords: 1, drums: 1, bass: 2 };
  // A list of a part's notes (each { row, length, cells }, sorted or not) as
  // the spans noiseBase reads: a note's column ends where its next starts.
  function noiseSpans(song, name, list, at, into) {
    var sorted = list.slice().sort(function (a, b) { return a.row - b.row; });
    sorted.forEach(function (n, i) {
      var held = n.held !== undefined ? n.held : cellsOf(song, n);
      if (!held) return;
      var next = sorted.slice(i + 1).filter(function (m) { return m.row > n.row; })[0];
      var off = at(n.row + n.length);
      if (next) off = Math.min(off, at(next.row));
      into.push({ rank: NOISE_RANK[name], on: at(n.row), off: off, cells: held.map(function (c) { return { frame: at(n.row + c.at), cell: c }; }) });
    });
  }

  // A kit drum as an instrument (D0k, 16 December 2026: a drum hit's cells
  // play on its channel like any other cell there): the frames its lanes
  // play (core.soundForm.drumPlayed) as an instrument's lines played at
  // DRUM_NOTE, each line's tone the drum's own fixed pitch (the pitch offset
  // from that note's period), its noise the drum's noise period over the
  // base noise, its volume the drum's level; then silence. `drum`: its form
  // (at the song's clock), or its frames as made. -> an instrument (not
  // stored in the song)
  var DRUM_NOTE = 48;
  function drumAsSample(song, drum) {
    var period = core.songPeriodLookup(song);
    var from = period(DRUM_NOTE);
    var form = Array.isArray(drum) ? core.soundForm.drumFormOf({ frames: drum }, song.target.clock) : drum;
    var lines = core.soundForm.drumPlayed(form).map(function (x) {
      var tone = x.tone;
      var noise = x.noise;
      return { tone: tone !== null, noise: noise !== null, env: false, volume: x.level, pitch: tone === null ? 0 : tone - from, noiseOffset: noise === null ? 0 : noise, volumeSlide: 0 };
    });
    lines.push({ tone: false, noise: false, env: false, volume: 0, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    return { name: '', loop: lines.length - 1, frames: lines };
  }
  core.drumAsSample = drumAsSample;
  core.DRUM_NOTE = DRUM_NOTE;

  function blockPlanAlone(song, patternIndex, speed, written) {
    var pattern = song.patterns[patternIndex];
    var parts = pattern.parts || {};
    var starts = rowStarts(song, patternIndex, speed);
    var at = function (row) { return starts[Math.min(row, starts.length - 1)]; };
    var input = {
      machine: plannedAs(song.target.machine),
      length: starts[starts.length - 1],
      parts: {}
    };
    // The base noise every part's cells share (noiseBase), worked out first.
    var spans = [];
    ['tune', 'bass', 'counter'].forEach(function (name) { if (parts[name] && parts[name].length) noiseSpans(song, name, parts[name], at, spans); });
    if (parts.chords && parts.chords.length) {
      var chordSpans = {};
      parts.chords.forEach(function (n) {
        var c = chordSpans[n.row] = chordSpans[n.row] || { row: n.row, length: 0, held: null };
        c.length = Math.max(c.length, n.length);
        if (!c.held) c.held = cellsOf(song, n);
      });
      noiseSpans(song, 'chords', Object.keys(chordSpans).map(function (r) { return chordSpans[r]; }), at, spans);
    }
    if (parts.drums && parts.drums.length) noiseSpans(song, 'drums', parts.drums.filter(function (h) { return Array.isArray(h.cells); }).map(function (h) { return { row: h.row, length: hitLength(parts.drums, h, pattern.rows), held: h.cells }; }), at, spans);
    var base = noiseBase(spans, input.length);
    if (song.planner && song.planner.ways) input.ways = song.planner.ways;
    // The part order and each part's own switches (four-parts.md 4), where the song has them.
    if (song.planner && song.planner.order) input.order = song.planner.order;
    if (song.planner && song.planner.partWays) input.partWays = song.planner.partWays;
    // The channels the song puts the planner's A, B and C on (EDT-028), where it has chosen.
    // Held by address (1A, 1C, 1B); the planner takes places on its chip (0 to 2).
    if (song.planner && song.planner.channels) input.channels = song.planner.channels.map(function (a) { return core.songChips.placeOf(core.songChips.indexOfAddress(a)); });
    // The block's own switches over the song's (10 December 2026): a way
    // used in some blocks only.
    if (pattern.planner) blockWays(input, pattern.planner);
    // The song's chip clock, where it is not its machine's (CNV-001).
    if (song.target.clock !== core.machines.chipClock(input.machine)) input.clock = song.target.clock;
    // The song's detune (OPT-001): every note's pitch moved by it.
    if (core.detuneOf(song)) input.detune = core.detuneOf(song);
    // The song's own volume table, read through the one loudness scaling (core.channelLevel).
    if (song.volumeTable) input.levels = core.levelTable(song);

    ['tune', 'bass'].forEach(function (name) {
      if (!parts[name] || !parts[name].length) return;
      input.parts[name] = {
        sound: partSoundOf(song, name).sound,
        notes: parts[name].map(function (n) {
          return ownTone(song, n, extras(n, { note: n.note, on: at(n.row), off: at(n.row + n.length) }));
        })
      };
      if (partLoudnessOf(song, name) !== 15) input.parts[name].loudness = partLoudnessOf(song, name);
      var thick = thickenOf(song, name);
      if (thick) input.parts[name].thicken = thick;
      // Notes holding cells are played as cells (UIX-026): their frames go
      // with them, over their own sound where they name no instrument.
      if (parts[name].some(function (n) { return !!cellsOf(song, n); })) {
        var under = underOf(song, input, name, parts[name], function (i) { return name + ':' + i; }, function (i) { return at(parts[name][i].row); }, nextOn(parts[name], at, input.length));
        var asCells = playedAsCells(song, parts[name], at, partLoudnessOf(song, name), input.length, base, under);
        input.parts[name].notes.forEach(function (x, i) { if (asCells[i]) x.played = asCells[i]; });
      }
      if (written) written[name] = parts[name].map(function (n, i) { return i; });
    });

    // Notes of the Chords that start on the same step are one chord; it
    // lasts as long as its longest note, at the loudest note's loudness.
    var chordsLoud = partLoudnessOf(song, 'chords');
    if (parts.chords && parts.chords.length) {
      var byRow = {};
      var rows = [];
      var indexesAt = {};
      parts.chords.forEach(function (n, i) {
        if (!byRow[n.row]) { byRow[n.row] = []; indexesAt[n.row] = []; rows.push(n.row); }
        byRow[n.row].push(n);
        indexesAt[n.row].push(i);
      });
      rows.sort(function (a, b) { return a - b; });
      if (written) written.chords = rows.map(function (row) { return { row: row, indexes: indexesAt[row] }; });
      // A chord whose notes hold cells (UIX-026) is played as one column of
      // cells: the cells of its first note that has them, its notes in turn
      // from the lowest, `speed` frames a note as the chord pattern turns
      // (the part's sound's, else a note a frame), each strike from its first.
      var chordCells = null;
      var chordList = null;
      if (parts.chords.some(function (n) { return !!cellsOf(song, n); })) {
        var cs = partSoundOf(song, 'chords').sound;
        var turn = cs && cs.arp && cs.arp.speed > 0 ? cs.arp.speed : 1;
        chordList = rows.map(function (row) {
          var list = byRow[row];
          var held = list.filter(function (n) { return !!cellsOf(song, n); })[0];
          var pitches = [];
          list.forEach(function (n) { if (pitches.indexOf(n.note) === -1) pitches.push(n.note); });
          pitches.sort(function (a, b) { return a - b; });
          var length = list.reduce(function (a, n) { return Math.max(a, n.length); }, 0);
          var loud = list.reduce(function (a, n) { return Math.max(a, n.loudness === undefined ? chordsLoud : n.loudness); }, 0);
          var c = { row: row, length: length, note: pitches[0], loudness: loud };
          if (held) {
            c.cells = cellsOf(song, held);
            // A chord naming an instrument turns its notes as its sound's
            // chord pattern does; one playing its own sound turns them as
            // that sound does (soundsUnder).
            if (namesInstrument(song, held)) {
              Object.keys(AS_CELL).forEach(function (k) { if (held[k] !== undefined) c[k] = held[k]; });
              var frames = at(row + length) - at(row);
              c.steps = [];
              for (var a = 0; a < frames; a++) c.steps.push(pitches[Math.floor(a / turn) % pitches.length] - pitches[0]);
            } else c.own = held;
          }
          return c;
        });
      }
      input.parts.chords = {
        sound: partSoundOf(song, 'chords').sound,
        chords: rows.map(function (row) {
          var list = byRow[row];
          var notes = [];
          var end = row;
          var loud;
          var moves = {};
          // A chord plays the move of its first note that has one (EDT-021),
          // and so its tone slide (SND-028).
          var move;
          var toneSlide;
          var scene = {};
          var own = null;
          list.forEach(function (n) {
            // A chord plays the sound of its first note that has one of its own (EDT-027).
            if (!own && n.sound !== undefined) own = n;
            if (n.move && !move) move = n.move;
            if (n.toneSlide && !toneSlide) toneSlide = n.toneSlide;
            SCENE_NOTE.forEach(function (k) { if (n[k] !== undefined && scene[k] === undefined) scene[k] = n[k]; });
            if (notes.indexOf(n.note) === -1) notes.push(n.note);
            end = Math.max(end, n.row + n.length);
            var l = n.loudness === undefined ? chordsLoud : n.loudness;
            loud = loud === undefined ? l : Math.max(loud, l);
            Object.keys(n.moves || {}).forEach(function (k) { if (n.moves[k]) moves[k] = true; });
          });
          notes.sort(function (a, b) { return a - b; });
          var chord = { notes: notes, on: at(row), off: at(end) };
          var made = extras({ loudness: loud === chordsLoud ? undefined : loud, moves: moves, move: move, toneSlide: toneSlide }, chord);
          // A chord plays the first of its notes' job 3 fields (SND-028).
          Object.keys(scene).forEach(function (k) { made[k] = scene[k]; });
          return own ? ownTone(song, own, made) : made;
        })
      };
      if (chordsLoud !== 15) input.parts.chords.loudness = chordsLoud;
      var thickChords = thickenOf(song, 'chords');
      if (thickChords) input.parts.chords.thicken = thickChords;
      if (chordList) {
        var chordUnder = underOf(song, input, 'chords', chordList.map(function (c) { return c.own ? { cells: c.own.cells, note: c.note, sound: c.own.sound } : c; }),
          function (k) { return 'chords:' + k; }, function (k) { return at(rows[k]); }, nextOn(chordList, at, input.length));
        chordCells = playedAsCells(song, chordList, at, chordsLoud, input.length, base, chordUnder);
        input.parts.chords.chords.forEach(function (x, k) { if (chordCells[k]) x.played = chordCells[k]; });
      }
    }

    // Echo (simple-mode.md 2.1): a note marked Echo has a quieter copy (half
    // its loudness) ECHO_STEPS later, for its own length up to the block's
    // end, or as the song's Echo settings say (song.echo: steps late, levels
    // down; 10 December 2026; a copy brought to level 0 is left out), in the planner's Echo part, which takes only room the other parts
    // leave. A chord echoes its top note. The copy plays in the sound of the
    // part the first echoing note is on.
    var echoNotes = [];
    // The copy carries its note's move (EDT-021).
    // And its tone slide (SND-028); its loudness is half its note's, the
    // part's own channel volume where the note has none.
    var late = song.echo && song.echo.steps !== undefined ? song.echo.steps : core.ECHO_STEPS;
    var down = song.echo ? song.echo.down : undefined;
    var asEcho = function (name, note, row, length, loudness, move, toneSlide, from) {
      if (row + late >= pattern.rows) return;
      var end = Math.min(pattern.rows, row + late + length);
      var loud = loudness === undefined ? partLoudnessOf(song, name) : loudness;
      var level = down === undefined ? Math.round(loud / 2) : loud - down;
      if (down !== undefined && level <= 0) return;
      var e = { on: at(row + late), off: at(end), note: note, loudness: level, part: name, from: from };
      if (move) e.move = move;
      if (toneSlide) e.toneSlide = toneSlide;
      echoNotes.push(e);
    };
    ['tune', 'bass'].forEach(function (name) {
      (parts[name] || []).forEach(function (n, i) { if (n.moves && n.moves.echo) asEcho(name, n.note, n.row, n.length, n.loudness, n.move, n.toneSlide, { part: name, index: i }); });
    });
    (function () {
      var byRow = {};
      var indexesAt = {};
      (parts.chords || []).forEach(function (n, i) { (byRow[n.row] = byRow[n.row] || []).push(n); (indexesAt[n.row] = indexesAt[n.row] || []).push(i); });
      Object.keys(byRow).forEach(function (r) {
        var list = byRow[r];
        if (!list.some(function (n) { return n.moves && n.moves.echo; })) return;
        var top = list.reduce(function (a, n) { return n.note > a ? n.note : a; }, 0);
        var length = list.reduce(function (a, n) { return Math.max(a, n.length); }, 0);
        var loud = list.reduce(function (a, n) { return Math.max(a, n.loudness === undefined ? chordsLoud : n.loudness); }, 0);
        var withMove = list.filter(function (n) { return !!n.move; })[0];
        var withSlide = list.filter(function (n) { return !!n.toneSlide; })[0];
        asEcho('chords', top, Number(r), length, loud, withMove ? withMove.move : undefined, withSlide ? withSlide.toneSlide : undefined, { part: 'chords', row: Number(r), indexes: indexesAt[r] });
      });
    })();
    if (echoNotes.length) {
      echoNotes.sort(function (a, b) { return a.on - b.on; });
      if (written) written.echo = echoNotes.map(function (n) { return n.from; });
      input.parts.echo = {
        sound: partSoundOf(song, echoNotes[0].part).sound,
        notes: echoNotes.map(function (n) {
          var e = { note: n.note, on: n.on, off: n.off, loudness: n.loudness };
          if (n.move) e.move = n.move;
          if (n.toneSlide) e.toneSlide = n.toneSlide;
          return e;
        })
      };
    }

    // The counter line (10 December 2026): the block's own notes, in its
    // own sound (song.partSounds.counter) or else the Tune's, each at its
    // own loudness (else the Tune's channel volume), in step order; the
    // planner places them only where a channel is free for a note's whole
    // length (way counterInGaps).
    if (parts.counter && parts.counter.length) {
      if (written) written.counter = parts.counter.map(function (n, i) { return i; }).sort(function (a, b) { return parts.counter[a].row - parts.counter[b].row; });
      input.parts.counter = {
        sound: partSoundOf(song, core.COUNTER_PART).sound,
        notes: (function () {
          return parts.counter.slice().sort(function (a, b) { return a.row - b.row; }).map(function (n) {
            var c = { note: n.note, on: at(n.row), off: at(n.row + n.length) };
            if (n.loudness !== undefined) c.loudness = n.loudness;
            return c;
          });
        })()
      };
      if (partLoudnessOf(song, 'tune') !== 15) input.parts.counter.loudness = partLoudnessOf(song, 'tune');
      var sortedCounter = parts.counter.slice().sort(function (a, b) { return a.row - b.row; });
      if (sortedCounter.some(function (n) { return !!cellsOf(song, n); })) {
        var counterUnder = underOf(song, input, 'counter', sortedCounter, function (i) { return 'counter:' + i; }, function (i) { return at(sortedCounter[i].row); }, nextOn(sortedCounter, at, input.length));
        var counterCells = playedAsCells(song, sortedCounter, at, partLoudnessOf(song, 'tune'), input.length, base, counterUnder);
        input.parts.counter.notes.forEach(function (x, i) { if (counterCells[i]) x.played = counterCells[i]; });
      }
    }

    // The hits name the song's kit's drums; a hit's level is its loudness
    // (core.HIT_LOUDNESS), none when it plays the drum as written.
    if (parts.drums && parts.drums.length) {
      var kit = kitOf(song);
      var named = {};
      // Each drum as it was made (its labels, as the planner reads a part's
      // sound by its settings); the planner reads it through its lanes,
      // which are the song's stored ones (the song check holds them equal).
      kit.drums.forEach(function (d) { named[d.id] = { role: d.role, frames: d.frames }; });
      var hits = parts.drums.map(function (h) {
        var hit = { drum: resolveDrum(kit, h.drum), on: at(h.row) };
        // A hit with a drum of its own (EDT-027) plays that drum's frames, the kit's left as it is.
        var own = h.sound !== undefined ? core.paletteEntry(song, h.sound) : null;
        if (own && own.kind === 'drum') {
          hit.drum = 'own:' + own.id;
          named[hit.drum] = { role: own.drum.role, frames: core.soundForm.drumView(own.drum).frames };
        }
        var loud = core.HIT_LOUDNESS[h.level === undefined ? 2 : h.level];
        if (loud !== 15) hit.loudness = loud;
        // A hit holding cells (D0k, 16 December 2026) plays them as cells on
        // the channel it lands on: its drum as the instrument of its own
        // step (drumAsSample) at its level as the cell's volume, until the
        // next hit's step, the shared base noise under its noise.
        if (Array.isArray(h.cells)) {
          var plus = core.instrumentsPlus(song, [drumAsSample(song, named[hit.drum].frames)]);
          var withDrum = Object.assign({}, song, { samples: plus.samples });
          var asHit = { row: h.row, length: hitLength(parts.drums, h, pattern.rows), note: DRUM_NOTE, loudness: loud, cells: cellsOf(song, h, plus.first) };
          hit.played = playedAsCells(withDrum, [asHit], at, 15, input.length, base)[0];
        }
        return hit;
      });
      // A roll (7 December 2026): the hit's other quick hits, at its loudness, on
      // the frames core.rollFrames spaces evenly through its step, put
      // after every written hit, each naming the hit it belongs to
      // (rollOf, its index), so a written hit keeps its index.
      parts.drums.forEach(function (h, i) {
        if (!h.roll) return;
        var from = at(h.row);
        var frames = (h.row + 1 < starts.length ? at(h.row + 1) : from + 1) - from;
        core.rollFrames(frames, h.roll).slice(1).forEach(function (off) {
          var extra = { drum: hits[i].drum, on: from + off, rollOf: i };
          if (hits[i].loudness !== undefined) extra.loudness = hits[i].loudness;
          hits.push(extra);
        });
      });
      input.parts.drums = { kit: named, hits: hits };
      if (written) written.drums = hits.map(function (h, i) { return h.rollOf === undefined ? { index: i, roll: false } : { index: h.rollOf, roll: true }; });
    }
    return input;
  }

  // ---- the kind of a block and of a song (every-view.md 1.1, 1.2 points 2 and 3)

  var isCellNote = function (c) { return !!c && typeof c.note === 'number'; };
  var listHasNote = function (list) { return Array.isArray(list) && list.some(isCellNote); };
  // True if any cell of the block holds a note: its channels, their extra
  // columns (EDT-022) or the virtual channel.
  function hasCellNotes(pattern) {
    if (!pattern) return false;
    if (core.songChips.someCells(pattern, function (list) { return listHasNote(list); })) return true;
    var extra = pattern.extra;
    if (core.songChips.isMap(extra) && Object.keys(extra).some(function (a) { return Array.isArray(extra[a]) && extra[a].some(listHasNote); })) return true;
    return listHasNote(core.songChips.cellsAt(pattern, core.songChips.VIRTUAL));
  }
  // What plays a block: 'parts' (any part note or hit: the planner),
  // 'cells' (no part note, a cell note: the sequencer, cell by cell) or
  // 'empty'. Every display chooses how to show a block by this, block by
  // block, never song by song.
  function blockKind(song, patternIndex) {
    var pattern = song && Array.isArray(song.patterns) ? song.patterns[patternIndex] : null;
    if (!pattern) return 'empty';
    if (hasPartNotes(pattern)) return 'parts';
    return hasCellNotes(pattern) ? 'cells' : 'empty';
  }
  // The kind an empty block takes: 'parts' where any block is a parts
  // block, else 'cells' where any block has a cell note; a song with no
  // notes at all is of the kind it was started as (song.kind, internal and
  // never a limit: D0k, 15 December 2026), 'parts' where it says none.
  function songKind(song) {
    var patterns = song && Array.isArray(song.patterns) ? song.patterns : [];
    var cells = false;
    for (var i = 0; i < patterns.length; i++) {
      if (hasPartNotes(patterns[i])) return 'parts';
      if (!cells && hasCellNotes(patterns[i])) cells = true;
    }
    if (cells) return 'cells';
    return song && song.kind === 'cells' ? 'cells' : 'parts';
  }

  // A block's mark: a string that is the same for two songs exactly when
  // the block plans the same in both, with any one note or hit added or
  // taken out of it. It holds the planner's input for the block (the
  // machine, the ways, the part sounds, the notes in frames), the frame
  // each step starts on at the song's speed and at its pace, the block's
  // own parts, the song's chosen sounds and its kit. So answers worked out
  // from a block can be kept while its mark stays the same (the room maps
  // between draws). Other blocks count only through what they change in
  // these (the tempo's run fitted to the blocks' lengths).
  // How many blocks' answers a memory of kept answers holds for this song
  // (NFR-011: one rule for every such memory, the fix list's, the lanes',
  // the drum boxes' and the heard pieces'). One pass over a song asks about
  // each block once, and about a block again at each place in the order it
  // plays (its answer can differ with the pace it starts at), so a pass
  // needs the larger of the two counts [C: max(blocks, places in the
  // order)]. Twice that is kept [C: 2 x a pass]: after a change that
  // touches every block (a sound, the tempo) the answers of the song as it
  // was are still there, so Undo finds them. A memory sized this way holds
  // a pass of any song the model can hold (at most 256 blocks and 255
  // places: 512 answers [C: 2 x 256]); it lets the oldest answer go only
  // when it holds that many, so a short song asked about meanwhile never
  // empties a long song's answers.
  function keptBlocks(song) {
    var blocks = song && Array.isArray(song.patterns) ? song.patterns.length : 0;
    var places = song && Array.isArray(song.positions) ? song.positions.length : 0;
    return 2 * Math.max(1, blocks, places);
  }

  function blockKey(song, patternIndex) {
    var pattern = song.patterns[patternIndex];
    return JSON.stringify([
      blockPlan(song, patternIndex, song.speed),
      rowStarts(song, patternIndex, song.speed),
      core.songPace ? rowStarts(song, patternIndex, core.songPace(song)) : null,
      pattern.rows,
      pattern.parts || {},
      song.partSounds || null,
      song.palette || null,
      song.kits || null,
      App.presets && App.presets.kits ? kitOf(song).id : null,
      // the channels taken by extra columns (EDT-022): the room map marks them
      core.channelsWithColumnNotes ? core.channelsWithColumnNotes(song, pattern) : null
    ]);
  }

  // The song as the planner is asked about one block of it: the block and
  // its parts object are copies, so a part's list can be replaced in it;
  // everything else, every other block among it, is the song's own, read
  // and never changed. (The room maps once copied the whole song for every
  // box they asked about, which cost more than the plan.) The part lists
  // themselves are the song's: replace a list, never change it in place.
  function blockCopy(song, patternIndex) {
    var copy = {};
    Object.keys(song).forEach(function (k) { copy[k] = song[k]; });
    copy.patterns = song.patterns.slice();
    var own = song.patterns[patternIndex];
    var pattern = {};
    Object.keys(own).forEach(function (k) { pattern[k] = own[k]; });
    var parts = {};
    Object.keys(own.parts || {}).forEach(function (k) { parts[k] = own.parts[k]; });
    pattern.parts = parts;
    copy.patterns[patternIndex] = pattern;
    return copy;
  }

  // The planner's frames for one block: one list of 14 registers a frame.
  // While core.planFixes is set (Simple view sets it, with the fixes the
  // user undid), the block plays with the clash fixes made; otherwise (Pro
  // view) it plays the notes as written (docs/design/clash-fixes.md 4).
  core.planFixes = null;
  // The planner's whole answer for a block: { frames, lanes } (lanes:
  // for each frame, who holds each channel, as the planner names them).
  // `listen` (optional): mute and solo per part, as core.listenOf gives
  // them; only playing and the WAV pass it, so no other export mutes.
  // `before` (optional, SND-028): { tune, bass }, the part's last note in
  // the blocks before, as the planner's `ends` give it (the sequencer's,
  // for a block whose first note of that part glides).
  // `kept` (optional): the caller only reads the answer, which may then be one kept (below).
  function planBlockFull(song, patternIndex, speed, listen, before, kept) {
    if (!App.allocator || !App.allocator.plan) throw new Error('the planner is not loaded');
    var input = planBlockInput(song, patternIndex, speed, listen, before);
    return kept === true ? keptPlan(input) : App.allocator.plan(input);
  }
  // Block plans kept between calls (UIX-024), for a caller that only reads
  // them (`kept`, the sequencer's): the planner works from its input alone,
  // so a block whose input is the same as one planned before gets that
  // plan, read only, as the planner would make it again. A change
  // made while the song plays is then planned for its changed blocks only,
  // and a change planned ahead (the Tempo box's, the transport's planAhead)
  // is handed over without planning. Kept by the input written out exactly
  // (undefined, NaN, the infinities and -0 apart from null and 0); an input
  // that cannot be written out is planned every time. The least recently
  // used go once more than KEPT_FRAMES frames are kept [C: five songs of
  // three minutes at 50 frames a second, 5 x 180 x 50 = 45,000; about 330
  // bytes a frame of plan, so about 16 MB at most, A: not measured].
  var KEPT_FRAMES = 45000;
  var keptPlans = new Map();
  var keptFrames = 0;
  function keyPart(k, v) {
    if (v === undefined) return { '\u0000': 'undefined' };
    if (typeof v === 'number' && (v !== v || v === Infinity || v === -Infinity || (v === 0 && 1 / v < 0))) return { '\u0000': v === 0 ? '-0' : String(v) };
    if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') throw new Error('not kept');
    return v;
  }
  function planKey(input) {
    try { return JSON.stringify(input, keyPart); } catch { return null; }
  }
  function keptPlan(input) {
    var key = planKey(input);
    var kept = key === null ? undefined : keptPlans.get(key);
    if (kept) {
      keptPlans.delete(key);
      keptPlans.set(key, kept);
      return kept;
    }
    var plan = App.allocator.plan(input);
    if (key === null) return plan;
    keptPlans.set(key, plan);
    keptFrames += plan.frames.length;
    var it = keptPlans.keys();
    while (keptFrames > KEPT_FRAMES && keptPlans.size > 1) {
      var old = it.next().value;
      keptFrames -= keptPlans.get(old).frames.length;
      keptPlans.delete(old);
    }
    return plan;
  }
  // For the tests: the key an input is kept by (null: not kept).
  core.planKeyOf = planKey;
  // For the tests: how many plans and frames are kept; reset (true) lets them go.
  core.keptPlanStats = function (reset) {
    if (reset) { keptPlans.clear(); keptFrames = 0; }
    return { plans: keptPlans.size, frames: keptFrames };
  };

  // The planner's input for that answer: the planner works from it alone.
  function planBlockInput(song, patternIndex, speed, listen, before) {
    var input = core.planFixes && App.allocator.fixedBlockPlan
      ? App.allocator.fixedBlockPlan(song, patternIndex, speed, core.planFixes)
      : blockPlan(song, patternIndex, speed);
    // The sequencer's `before` alone, as the song plays (none on the song's first pass).
    ['tune', 'bass'].forEach(function (role) { if (input.parts[role]) delete input.parts[role].before; });
    if (before) Object.keys(before).forEach(function (role) { if (input.parts[role] && before[role]) input.parts[role].before = before[role]; });
    var l = listenOf(listen);
    if (l && (l.mute.length || l.solo.length)) input.listen = { mute: l.mute, solo: l.solo, giveRoom: l.giveRoom };
    return input;
  }

  // Mute and solo per part as the planner takes them: { mute: [parts],
  // solo: [parts], giveRoom }, or null when nothing is muted or soloed
  // (giveRoom alone changes nothing).
  function listenOf(l) {
    if (!l || typeof l !== 'object') return null;
    var mute = Array.isArray(l.mute) ? l.mute.slice() : [];
    var solo = Array.isArray(l.solo) ? l.solo.slice() : [];
    // Mute and solo per extra column (EDT-022): { mute, solo } of
    // "channel.column" keys (core.columnKey); the sequencer obeys them.
    var c = l.columns && typeof l.columns === 'object' ? l.columns : null;
    var columns = c && ((Array.isArray(c.mute) && c.mute.length) || (Array.isArray(c.solo) && c.solo.length))
      ? { mute: Array.isArray(c.mute) ? c.mute.slice() : [], solo: Array.isArray(c.solo) ? c.solo.slice() : [] } : null;
    if (!mute.length && !solo.length && !columns) return null;
    var out = { mute: mute, solo: solo, giveRoom: l.giveRoom === true };
    if (columns) out.columns = columns;
    return out;
  }
  // The parts not heard under a listen (listenOf's): { part: true } for
  // each (with a solo, every part not soloed; a muted part as well, the
  // planner's rule), or null when every part is heard.
  function silencedParts(l) {
    var x = listenOf(l);
    if (!x || (!x.mute.length && !x.solo.length)) return null;
    var out = {};
    core.WAY_PARTS.forEach(function (p) { if ((x.solo.length && x.solo.indexOf(p) === -1) || x.mute.indexOf(p) !== -1) out[p] = true; });
    return out;
  }
  // Whether a frame's lane (the part heard on a channel, 'bass+drums' for
  // two at once) is silenced: every part on it is (`silenced`, silencedParts').
  // The one rule for the planner's mute (allocator silence) and the
  // sequencer's mask over labelled cells.
  function laneSilenced(lane, silenced) {
    if (!lane || !silenced) return false;
    return lane.split('+').every(function (p) { return silenced[p] === true; });
  }
  function planBlock(song, patternIndex, speed) {
    return planBlockFull(song, patternIndex, speed).frames;
  }

  // ---- the key, for scale lock (simple-mode.md 4.1)

  var MAJOR = [0, 2, 4, 5, 7, 9, 11];
  var MINOR = [0, 2, 3, 5, 7, 8, 10];
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };
  var keyOrC = function (key) { return key || { fifths: 0, mode: 'major' }; };

  // The home note's pitch class (C = 0): a major key's is 7 semitones a fifth
  // from C; a minor key's is its relative major's, a minor third down.
  function homeOf(key) {
    var k = keyOrC(key);
    return mod12(k.fifths * 7 + (k.mode === 'minor' ? 9 : 0));
  }

  // The key's seven pitch classes, from its home note up.
  function scaleOf(key) {
    var k = keyOrC(key);
    var home = homeOf(k);
    return (k.mode === 'minor' ? MINOR : MAJOR).map(function (i) { return mod12(home + i); });
  }

  function inKey(note, key) { return scaleOf(key).indexOf(mod12(note)) !== -1; }

  // The nearest note in the key; the lower one on a tie.
  function nearestInKey(note, key) {
    var scale = scaleOf(key);
    for (var d = 0; d < 12; d++) {
      if (scale.indexOf(mod12(note - d)) !== -1) return note - d;
      if (scale.indexOf(mod12(note + d)) !== -1) return note + d;
    }
    return note;
  }

  // The same home note in the other mode ("Happy" and "Sad"): a minor key
  // is three fifths flatter than the major on the same note. Kept within
  // 7 flats to 7 sharps by the same notes spelt the other way.
  function keyWithMode(key, mode) {
    var k = keyOrC(key);
    if (k.mode === mode) return { fifths: k.fifths, mode: mode };
    var f = k.fifths + (mode === 'minor' ? -3 : 3);
    if (f < -7) f += 12;
    if (f > 7) f -= 12;
    return { fifths: f, mode: mode };
  }

  core.hasPartNotes = hasPartNotes;
  core.blockPlan = blockPlan;
  core.blockPlanWritten = blockPlanWritten;
  core.blockKind = blockKind;
  core.songKind = songKind;
  core.blockKey = blockKey;
  core.keptBlocks = keptBlocks;
  core.blockCopy = blockCopy;
  core.rowSpeeds = rowSpeeds;
  core.blockPace = blockPace;
  core.positionPaces = positionPaces;
  core.rowStarts = rowStarts;
  core.kitOf = kitOf;
  core.kitCopy = kitCopy;
  core.partsUsed = partsUsed;
  core.withCopies = withCopies;
  core.keepEarlierSounds = keepEarlierSounds;
  core.partSoundOf = partSoundOf;
  core.resolveDrum = resolveDrum;
  core.planBlock = planBlock;
  core.planBlockFull = planBlockFull;
  core.planBlockInput = planBlockInput;
  core.listenOf = listenOf;
  core.laneSilenced = laneSilenced;
  core.silencedParts = silencedParts;
  core.homeOf = homeOf;
  core.scaleOf = scaleOf;
  core.inKey = inKey;
  core.nearestInKey = nearestInKey;
  core.keyWithMode = keyWithMode;
})();
