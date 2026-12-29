// SPDX-License-Identifier: GPL-3.0-or-later
// The song model (EDT-001, EDT-005, FMT-016): making a new song, checking
// that a song has the shape the rest of the app relies on, and saying what
// in a song the PT3 format cannot hold.
//
// The shape is set out in docs/02-architecture.md, "Data model". A song is
// plain data (it can be saved as JSON as it stands); this file holds no
// state of its own.
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var FORMAT_VERSION = 1;
  // The machines a song may be made for: the rows of the machine table
  // (core/machines.js) for release 1 and 1.1, each once (a machine that
  // plays as another is listed under it). Read when asked, so a row added
  // to the table is a target at once.
  function machineIds() {
    return core.machines.all().filter(function (r) { return r.release !== 'later' && !r.as; }).map(function (r) { return r.id; });
  }
  // The reference machine (ENG-010): the table's first listed row.
  function reference() { return core.machines.listed()[0]; }
  var STEREO = ['ABC', 'ACB', 'MONO'];
  // A new song's spread: A left, B right, C centre (ENG-004). The spread is
  // part of the song: playing, rendering and exporting take it from here.
  var DEFAULT_STEREO = 'ACB';
  var DEFAULT_STEREO_WIDTH = 1;
  var PROFILES = ['game-safe', 'showcase'];

  // The whole-song planner's ways (VCH-010, docs/design/planner-rules.md),
  // each with whether it is on in a song that has not changed it. Section 2's
  // seven ways, in their order of use, are on; section 4's are off and are
  // used only when a song switches them on (section 6). `piece` names the
  // listening piece D0k marked it on (docs/design/four-parts-listening.md).
  // A song keeps only the switches it changes: song.planner.ways.
  // `parts`: the parts a way acts on, whose own switch decides it
  // (song.planner.partWays, over the song-wide one; four-parts.md 4).
  // chordCarriesOn acts on whichever melodic part takes turns with the
  // drums under the song's part order.
  var PLANNER_WAYS = Object.freeze([
    Object.freeze({ id: 'sharedChordNotes', on: true, piece: '13', parts: Object.freeze(['chords']) }),
    Object.freeze({ id: 'doubledNotes', on: true, piece: '', parts: Object.freeze(['chords', 'echo']) }),
    Object.freeze({ id: 'drumsAttackOnly', on: true, piece: '12', parts: Object.freeze(['drums']) }),
    Object.freeze({ id: 'echoInTails', on: true, piece: '11', parts: Object.freeze(['echo']) }),
    Object.freeze({ id: 'echoInGaps', on: true, piece: '05b', parts: Object.freeze(['echo']) }),
    Object.freeze({ id: 'echoInTuneRests', on: true, piece: '15', parts: Object.freeze(['echo']) }),
    Object.freeze({ id: 'hopMidNote', on: true, piece: '16b', parts: Object.freeze(['echo']) }),
    Object.freeze({ id: 'hissOnBass', on: false, piece: '10', parts: Object.freeze(['drums']) }),
    Object.freeze({ id: 'drumsOnBass', on: false, piece: '10b', parts: Object.freeze(['drums']) }),
    Object.freeze({ id: 'swapEveryFrame', on: false, piece: '07', parts: Object.freeze(['echo']) }),
    Object.freeze({ id: 'chordCarriesOn', on: false, piece: '10e', parts: Object.freeze(['tune', 'chords', 'bass']) }),
    Object.freeze({ id: 'buzzRestart', on: false, piece: '08b', parts: Object.freeze(['bass']) }),
    Object.freeze({ id: 'buzzSweep', on: false, piece: '08c', parts: Object.freeze(['bass']) }),
    Object.freeze({ id: 'buzzBeating', on: false, piece: '08d', parts: Object.freeze(['bass']) }),
    Object.freeze({ id: 'acid', on: false, piece: '09', parts: Object.freeze(['bass']) }),
    Object.freeze({ id: 'buzzVoice', on: false, piece: '04a', parts: Object.freeze(['bass']) }),
    // The buzz voice shared cleanly (10 December 2026): a tone under the buzz
    // only as a whole multiple of it and near the level its part asks for,
    // else the buzz alone and the tone part taking turns (planner.js).
    Object.freeze({ id: 'cleanBuzzShare', on: false, piece: '', parts: Object.freeze(['bass']) }),
    // The counter line (10 December 2026): a fifth line of its own notes,
    // played in the Tune's sound only on a channel free for a note's whole
    // length, after the four parts and the Echo (planner.js).
    Object.freeze({ id: 'counterInGaps', on: false, piece: '', parts: Object.freeze(['tune']) })
  ]);
  // The planner's part order (four-parts.md 4): the first three own a
  // channel each, the fourth takes turns with the third and gives way to
  // it. Simple view keeps this one; a song keeps another in
  // song.planner.order (Pro view).
  var PART_ORDER = Object.freeze(['tune', 'bass', 'drums', 'chords']);
  // The parts a way's switch may be kept for: the four and the Echo.
  var WAY_PARTS = ['tune', 'bass', 'drums', 'chords', 'echo'];
  // What is wrong with a part order: null when it is the four parts, each once.
  function orderError(order) {
    if (!Array.isArray(order) || order.length !== PART_ORDER.length) return 'must list the four parts';
    for (var i = 0; i < order.length; i++) {
      if (PART_ORDER.indexOf(order[i]) === -1) return 'has no part ' + order[i];
      if (order.indexOf(order[i]) !== i) return 'lists ' + order[i] + ' twice';
    }
    return null;
  }
  // What is wrong with switches kept by part: null when each part is one
  // of WAY_PARTS and each switch a way acting on it, true or false.
  function partWaysError(pw) {
    if (!isObject(pw)) return { at: '', why: 'must be an object' };
    var parts = Object.keys(pw);
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (WAY_PARTS.indexOf(part) === -1) return { at: '.' + part, why: 'there is no such part' };
      if (!isObject(pw[part])) return { at: '.' + part, why: 'must be an object' };
      var ids = Object.keys(pw[part]);
      for (var j = 0; j < ids.length; j++) {
        var w = PLANNER_WAYS.filter(function (x) { return x.id === ids[j]; })[0];
        if (!w) return { at: '.' + part + '.' + ids[j], why: 'there is no such way' };
        if (w.parts.indexOf(part) === -1) return { at: '.' + part + '.' + ids[j], why: 'does not act on that part' };
        if (typeof pw[part][ids[j]] !== 'boolean') return { at: '.' + part + '.' + ids[j], why: 'must be true or false' };
      }
    }
    return null;
  }
  // The planner's switches as a song keeps them (song.planner: ways, order,
  // partWays) or a block does (pattern.planner: ways and partWays only; the
  // part order is the song's).
  // Null when a pattern's `channels` names exactly the song's channel
  // addresses (and v1 at most besides), else what is wrong. `chips` 0: the
  // song's chips are unknown (already reported), so only the form is checked.
  function cellsProblem(map, chips) {
    var S = core.songChips;
    if (!S.isMap(map)) return 'must name each channel by its chip and letter (1A, 1B ...)';
    var want = chips ? S.addressesFor(chips) : null;
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === S.VIRTUAL) continue;
      if (want ? want.indexOf(keys[i]) === -1 : !S.isAddress(keys[i])) return 'names ' + keys[i] + ', which is no channel of the song';
    }
    if (want) for (var j = 0; j < want.length; j++) if (!has(map, want[j])) return 'has no ' + want[j];
    return null;
  }

  function validatePlanner(pl, at, withOrder, bad) {
    if (!isObject(pl)) { bad(at, 'must be an object'); return; }
    var fields = withOrder ? ['ways', 'order', 'partWays', 'channels'] : ['ways', 'partWays'];
    Object.keys(pl).forEach(function (key) { if (fields.indexOf(key) === -1) bad(at, 'unknown field ' + key); });
    if (withOrder && pl.order !== undefined && orderError(pl.order)) bad(at + '.order', orderError(pl.order));
    // Which channel each of the planner's A, B and C is played on (EDT-028):
    // the three channels of the parts' chip, by address, in some order
    // (FMT-030): ['1A', '1C', '1B'].
    if (withOrder && pl.channels !== undefined) {
      var own = core.songChips.addressesFor(core.songChips.PARTS_CHIP + 1).slice(core.songChips.PARTS_CHIP * core.songChips.CHANNELS);
      if (!(Array.isArray(pl.channels) && pl.channels.length === own.length && own.every(function (a) { return pl.channels.indexOf(a) !== -1; }))) {
        bad(at + '.channels', 'must name ' + own.join(', ') + ' in some order');
      }
    }
    var pwe = pl.partWays === undefined ? null : partWaysError(pl.partWays);
    if (pwe) bad(at + '.partWays' + pwe.at, pwe.why);
    if (pl.ways !== undefined) {
      if (!isObject(pl.ways)) bad(at + '.ways', 'must be an object');
      else {
        Object.keys(pl.ways).forEach(function (id) {
          if (!isWay(id)) bad(at + '.ways.' + id, 'there is no such way');
          else if (typeof pl.ways[id] !== 'boolean') bad(at + '.ways.' + id, 'must be true or false');
        });
      }
    }
  }
  // The staves a song's tab settings may name, and what each may say.
  var TAB_STAVES = ['A', 'B', 'C', 'D', 'tune', 'chords', 'bass'];
  var TAB_FIELDS = ['instrument', 'tuning', 'strings', 'capo', 'pins', 'show', 'chords', 'strum', 'shapes', 'slides'];
  var isWay = function (id) { return PLANNER_WAYS.some(function (w) { return w.id === id; }); };

  // Notes are MIDI numbers. The app's own 96-note table starts at A0 (21);
  // PT3's 96 notes run from C-1 (24) to B-8 (119), so the range covers both.
  var NOTE_MIN = 21;
  var NOTE_MAX = 119;

  // What a machine gives a new song: its chip count and its chip clock
  // from the table; a machine whose clock is not known yet (the Next) runs
  // at the reference machine's unless the user selects otherwise (docs/03).
  function machineDefaults(id) {
    var row = core.machines.machine(id);
    return { clock: core.machines.clockOf(id), chips: row.chips };
  }

  // Each effect's numbers and the range each may take: the lowest and the
  // highest, both whole numbers. They are what a PT3 file can hold (a byte
  // for a count of frames, a line or a step of a list; a signed 16-bit
  // number for an amount added to a period), which is also all the
  // sequencer can make sense of. A speed of 0 would give rows no frames.
  // A glide's size may be 32768: it is kept without its sign.
  var BYTE = [0, 255];
  // A tempo, beats a minute: above 0, up to 3,000 [A: past any tempo a song
  // asks for; the speeds it gives are held to 1 to 255 frames a step].
  var TEMPO_MOST = 3000;
  var TEMPO_RULE = 'must be a number of beats a minute, above 0 and up to ' + TEMPO_MOST;
  function isTempo(v) { return typeof v === 'number' && isFinite(v) && v > 0 && v <= TEMPO_MOST; }
  var EFFECT_RANGES = Object.freeze({
    slide: Object.freeze({ delay: BYTE, step: [-32768, 32767] }),
    portamento: Object.freeze({ delay: BYTE, step: [-32768, 32768] }),
    samplePosition: Object.freeze({ line: BYTE }),
    ornamentPosition: Object.freeze({ step: BYTE }),
    onOff: Object.freeze({ on: BYTE, off: BYTE }),
    envelopeSlide: Object.freeze({ delay: BYTE, step: [-32768, 32767] }),
    speed: Object.freeze({ frames: [1, 255] }),
    // Moves (EDT-021, moves.js): frames per step, and the depth or the
    // number of the move in the Moves list (from 1); 0 stops the move.
    vibrato: Object.freeze({ frames: [1, 16], depth: BYTE }),
    buzzVibrato: Object.freeze({ frames: [1, 16], depth: BYTE }),
    move: Object.freeze({ frames: [1, 16], move: BYTE }),
    buzzMove: Object.freeze({ frames: [1, 16], move: BYTE })
  });
  // keepSlide: the note starts without clearing the slide amount built up so
  // far (scene-features spec 0.2, "Keep the slide"; set by SQT import only).
  // hit: a drum's turn before the cell's note; delay: the cell is read that
  // many frames into its step (layout 14; docs/02-architecture.md, "A drum's
  // turn and a late start in a cell").
  // release, releaseFrames: a note's own fade on a release (FMT-036): one
  // step down every 1 to 15 frames, or a whole length of 1 to 65,535 frames.
  var CELL_FIELDS = ['note', 'sample', 'ornament', 'volume', 'envelope', 'noise', 'effects', 'placedAt', 'keepSlide', 'sound', 'hit', 'delay', 'release', 'releaseFrames'];
  // A cell's note end (FMT-036): 'off' silences the note at once; 'release'
  // fades it by its sound's release, or the cell's own.
  function isNoteEnd(note) { return note === 'off' || note === 'release'; }
  // The note end an edit writes after the note `cell` (FMT-036): `release`
  // after a note naming a sound, so its sound's fade plays as Simple's
  // notes fade (a sound with no release is cut by it as by `off`); `off`
  // after any other note, which cuts it as before, among them a note naming
  // an instrument by id (given the song: core.namesInstrumentById).
  function noteEndFor(cell, song) { return cell && typeof cell.note === 'number' && cell.sound !== undefined && !(song && core.namesInstrumentById(song, cell)) ? 'release' : 'off'; }
  // The note end an edit writes at `row` of the column `list`: after the
  // note sounding into it (noteEndFor), or `off` where none is.
  function noteEndAt(list, row, song) {
    for (var r = Math.min(row, list.length) - 1; r >= 0; r--) {
      var c = list[r];
      if (!c || c.note === undefined) continue;
      return noteEndFor(typeof c.note === 'number' ? c : null, song);
    }
    return 'off';
  }
  // What a sound decides, never written beside a cell's `sound`, or beside a `hit` with no note (layout 14).
  // An ornament is the note's, not the sound's (FMT-038): beside a sound it is
  // the steps the note plays in turn, and on a later cell of such a note (a
  // drum's turn included) it changes them from there.
  var SOUND_DECIDES = ['sample', 'ornament', 'envelope', 'noise', 'keepSlide'];
  var NOTE_OWNS = ['ornament'];
  // The most frames a cell starts into its step: a step lasts at most 255 frames.
  var DELAY_MAX = 254;

  // What PT3 can hold (docs/specs/pt3-spec.md, section 10).
  var PT3 = Object.freeze({
    chips: 1, rate: 50, patterns: 85, positions: 255, samples: 31, ornaments: 16,
    sampleLength: 64, ornamentLength: 64, rows: 100, speedMin: 1, speedMax: 255,
    noteMin: 24, noteMax: 119
  });
  // What a song holds of its own (the song, its project file, .xay and the compact
  // player), the one table every editor, writer and check reads (NFR-011):
  //   ornaments       255, the empty one included [P: FMT-039, D0k 22 December 2026;
  //                   ornaments 16 and up by the compact player's two-byte command]
  //   ornamentLength  255 steps an ornament [P: FMT-040, D0k 22 December 2026]
  //   samples         255 instruments [P: FMT-040]
  //   sampleLength    256 steps an instrument, the length the user sets [P: FMT-040]
  // PT3 keeps its own (PT3 above): a song past any of them is not offered as
  // PT3 (its export names the limit) and saves as .xay by default.
  var SONG = Object.freeze({ ornaments: 255, ornamentLength: 255, samples: 255, sampleLength: 256 });

  var isInt = App.core.small.isInt;
  var isObject = App.core.small.isObject;
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function emptyPattern(rows, chips) {
    var channels = [];
    for (var c = 0; c < core.songChips.channelsFor(chips); c++) {
      var rowsList = [];
      for (var r = 0; r < rows; r++) rowsList.push(null);
      channels.push(rowsList);
    }
    return { rows: rows, channels: core.songChips.cellsFrom(channels) };
  }

  // A plain square tone at full volume: what a note sounds like before the
  // user has chosen or made an instrument.
  function plainSample() {
    return {
      name: '',
      loop: 0,
      frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }]
    };
  }

  function emptyOrnament() { return { name: '', loop: 0, steps: [0] }; }

  // options: { title, author, target: { machine, chips, chipType, clock, clocks, rate, stereo, stereos, stereoWidth },
  //            speed, rows, profile }
  // Everything is optional. The default is a 128K song (ENG-010).
  function createSong(options) {
    var o = options || {};
    var t = o.target || {};
    var machine = t.machine === undefined ? reference().id : t.machine;
    if (machineIds().indexOf(machine) === -1) throw new RangeError('unknown machine: ' + machine);
    var defaults = machineDefaults(machine);
    var chips = t.chips === undefined ? defaults.chips : t.chips;
    if (!isInt(chips, 1, 3)) throw new RangeError('chips must be 1 to 3');

    var chipType;
    if (Array.isArray(t.chipType)) chipType = t.chipType.slice();
    else {
      chipType = [];
      for (var c = 0; c < chips; c++) chipType.push(t.chipType === undefined ? core.chips.reference().id : t.chipType);
    }

    var rows = o.rows === undefined ? 64 : o.rows;
    if (!isInt(rows, 1, 256)) throw new RangeError('rows must be 1 to 256');

    var song = {
      formatVersion: FORMAT_VERSION,
      title: o.title === undefined ? '' : String(o.title),
      author: o.author === undefined ? '' : String(o.author),
      target: {
        machine: machine,
        chips: chips,
        chipType: chipType,
        clock: t.clock === undefined ? defaults.clock : t.clock,
        rate: t.rate === undefined ? 50 : t.rate,
        stereo: t.stereo === undefined ? DEFAULT_STEREO : t.stereo,
        // How far apart the side channels are: 1 = fully, 0 = all in the
        // centre. Saved with the spread so that a song sounds the same
        // played, rendered and exported (ENG-004).
        stereoWidth: t.stereoWidth === undefined ? DEFAULT_STEREO_WIDTH : t.stereoWidth
      },
      // Where tone periods come from: the app's own tuning for the machine.
      // An imported song may instead carry its own table (see validateSong).
      tuning: { kind: 'machine' },
      speed: o.speed === undefined ? 6 : o.speed,
      rowsPerBeat: 4,
      timeSignature: { beats: 4, unit: 4 },
      key: { fifths: 0, mode: 'major' },
      scaleLock: false,
      positions: [0],
      loopPosition: 0,
      patterns: [emptyPattern(rows, chips)],
      samples: [plainSample()],
      ornaments: [emptyOrnament()],
      parts: [],
      kits: [],
      chordTrack: [],
      sections: [],
      sources: [],
      meta: {
        // Read from the identity file, never written here (NFR-009).
        createdWith: App.identity ? App.identity.name + ' ' + App.version : '',
        profile: o.profile === undefined ? 'game-safe' : o.profile
      }
    };

    // Every song lists its instruments in the one sounds list from the
    // start, so its cells name them by id (FMT-032, FMT-033), and holds
    // each in the stored shape (FMT-032, layout 23).
    core.listInstruments(song);
    // A clock for each chip (core.songChips.chips), only where they differ.
    if (t.clocks !== undefined) song.target.clocks = Array.isArray(t.clocks) ? t.clocks.slice() : t.clocks;
    if (t.stereos !== undefined) song.target.stereos = Array.isArray(t.stereos) ? t.stereos.slice() : t.stereos;
    core.storeInstruments(song);
    var check = validateSong(song);
    if (!check.ok) throw new RangeError('cannot make that song: ' + check.errors[0]);
    return song;
  }

  // Returns { ok, errors }. errors are plain sentences of the form
  // "where: what is wrong", most useful first. Never throws.
  // options.firstNotes: false leaves out the rule that a column's first note names its sound (the
  // sequencer, which still plays the first instrument for a column that names none).
  // options.patterns: a list of pattern numbers: only those blocks' own checks are made (the
  // sequencer playing a song again after those blocks changed, the rest as it was checked
  // before; core.sequenceSong's reuse); everything else is checked as ever.
  function validateSong(song, options) {
    var errors = [];
    var bad = function (where, what) { errors.push(where + ': ' + what); };
    if (!isObject(song)) return { ok: false, errors: ['song: must be an object'] };
    // A song using sound lanes, moves, extra columns or the virtual channel
    // is checked, played and planned only once their code has loaded (ruled
    // 9 December 2026): never with it missing.
    // With options.patterns, the other blocks were found not to need it when they were last checked.
    var only = isObject(song) && options && Array.isArray(options.patterns) && Array.isArray(song.patterns) ? options.patterns : null;
    if (!core.featureCodeLoaded()) core.needFeatureCode(core.usesFeatureCode(only ? Object.assign({}, song, { patterns: only.map(function (i) { return song.patterns[i]; }).filter(Boolean) }) : song), 'the song');

    if (song.formatVersion !== FORMAT_VERSION) bad('formatVersion', 'must be ' + FORMAT_VERSION);
    if (typeof song.title !== 'string') bad('title', 'must be text');
    if (typeof song.author !== 'string') bad('author', 'must be text');
    // The kind a song with no notes yet was started as (docs/design/every-view.md 1.2 point 3): optional.
    if (song.kind !== undefined && song.kind !== 'parts' && song.kind !== 'cells') bad('kind', 'must be parts or cells');

    // ---- target
    var t = isObject(song.target) ? song.target : {};
    if (!isObject(song.target)) bad('target', 'is missing');
    var ids = machineIds();
    if (ids.indexOf(t.machine) === -1) bad('target.machine', 'must be one of ' + ids.join(', '));
    var chips = isInt(t.chips, 1, 3) ? t.chips : 0;
    if (!chips) bad('target.chips', 'must be 1 to 3');
    if (!Array.isArray(t.chipType) || t.chipType.length !== chips ||
        !t.chipType.every(function (x) { return core.chips.playable(x); })) {
      bad('target.chipType', 'must hold AY or YM for each chip');
    }
    if (!isInt(t.clock, 1, 100000000)) bad('target.clock', 'must be a whole number of Hz');
    // A clock for each chip (ENG-016), only where the chips differ in clock: the first is target.clock.
    if (t.clocks !== undefined) {
      if (!Array.isArray(t.clocks) || t.clocks.length !== chips || !t.clocks.every(function (x) { return isInt(x, 1, 100000000); })) {
        bad('target.clocks', 'must hold a whole number of Hz for each chip');
      } else if (t.clocks[0] !== t.clock) bad('target.clocks', 'must start with target.clock');
      else if (t.clocks.every(function (x) { return x === t.clock; })) bad('target.clocks', 'is left out when every chip takes target.clock');
    }
    if (!isInt(t.rate, 1, 1000)) bad('target.rate', 'must be a whole number');
    if (STEREO.indexOf(t.stereo) === -1) bad('target.stereo', 'must be one of ' + STEREO.join(', '));
    // A stereo layout for each chip (ENG-004), only where the chips differ in layout: the first is target.stereo.
    if (t.stereos !== undefined) {
      if (!Array.isArray(t.stereos) || t.stereos.length !== chips || !t.stereos.every(function (x) { return STEREO.indexOf(x) !== -1; })) {
        bad('target.stereos', 'must hold one of ' + STEREO.join(', ') + ' for each chip');
      } else if (t.stereos[0] !== t.stereo) bad('target.stereos', 'must start with target.stereo');
      else if (t.stereos.every(function (x) { return x === t.stereo; })) bad('target.stereos', 'is left out when every chip takes target.stereo');
    }
    // Optional: a song saved before the width was kept has none, and is at full width.
    if (t.stereoWidth !== undefined && !(typeof t.stereoWidth === 'number' && t.stereoWidth >= 0 && t.stereoWidth <= 1)) {
      bad('target.stereoWidth', 'must be a number from 0 to 1');
    }

    // ---- tuning (optional; absent means the machine's own)
    if (song.tuning !== undefined) {
      var tu = song.tuning;
      if (!isObject(tu)) bad('tuning', 'must be an object');
      else if (tu.kind === 'table') {
        if (typeof tu.name !== 'string') bad('tuning.name', 'must be text');
        if (!isInt(tu.firstNote, 0, 127)) bad('tuning.firstNote', 'must be a MIDI note number');
        if (!Array.isArray(tu.periods) || tu.periods.length !== 96 ||
            !tu.periods.every(function (p) { return isInt(p, 1, 4095); })) {
          bad('tuning.periods', 'must be 96 tone periods, each 1 to 4095');
        }
      } else if (tu.kind !== 'machine') bad('tuning.kind', 'must be machine or table');
      // The app's tuning moved by whole cents (OPT-001's tuning optimiser).
      else if (tu.detune !== undefined && !isInt(tu.detune, -50, 50)) bad('tuning.detune', 'must be whole cents from -50 to 50');
    }

    // ---- volume table (optional; absent means channel volume x line volume / 15, to the nearest)
    if (song.volumeTable !== undefined) {
      var vt = song.volumeTable;
      if (!isObject(vt)) bad('volumeTable', 'must be an object');
      else {
        if (typeof vt.name !== 'string') bad('volumeTable.name', 'must be text');
        if (!Array.isArray(vt.levels) || vt.levels.length !== 16 || !vt.levels.every(function (row) {
          return Array.isArray(row) && row.length === 16 && row.every(function (v) { return isInt(v, 0, 15); });
        })) {
          bad('volumeTable.levels', 'must be 16 rows of 16 chip levels, each 0 to 15');
        }
      }
    }

    // ---- timing and key (optional)
    if (!isInt(song.speed, 1, 255)) bad('speed', 'must be 1 to 255');
    // The tempo asked for (true tempo, EDT-020): when set, the song plays at
    // it and speed is its first step's speed.
    if (song.bpm !== undefined && !isTempo(song.bpm)) bad('bpm', TEMPO_RULE);
    if (song.rowsPerBeat !== undefined && !isInt(song.rowsPerBeat, 1, 64)) bad('rowsPerBeat', 'must be 1 to 64');
    if (song.timeSignature !== undefined) {
      var ts = song.timeSignature;
      if (!isObject(ts) || !isInt(ts.beats, 1, 32) || [2, 4, 8].indexOf(ts.unit) === -1) {
        bad('timeSignature', 'must be { beats: 1 to 32, unit: 2, 4 or 8 }');
      }
    }
    if (song.key !== undefined) {
      var k = song.key;
      if (!isObject(k) || !isInt(k.fifths, -7, 7) || (k.mode !== 'major' && k.mode !== 'minor')) {
        bad('key', 'must be { fifths: -7 to 7, mode: major or minor }');
      }
    }
    if (song.scaleLock !== undefined && typeof song.scaleLock !== 'boolean') bad('scaleLock', 'must be true or false');
    if (song.keyUnknown !== undefined && song.keyUnknown !== true) bad('keyUnknown', 'must be true when present');

    // ---- what the last import did (optional; kept with the song until another file is imported)
    if (song.importReport !== undefined) {
      var ir = song.importReport;
      if (!isObject(ir)) bad('importReport', 'must be an object');
      else {
        if (typeof ir.file !== 'string') bad('importReport.file', 'must be text');
        if (typeof ir.format !== 'string') bad('importReport.format', 'must be text');
        if (ir.channels !== undefined && !isInt(ir.channels, 1, 64)) bad('importReport.channels', 'must be a whole number, 1 to 64');
        if (!Array.isArray(ir.lines)) bad('importReport.lines', 'must be a list');
        else ir.lines.forEach(function (ln, li) {
          var lw = 'importReport.lines[' + li + ']';
          if (!isObject(ln) || ['in', 'changed', 'left-out'].indexOf(ln.group) === -1 || typeof ln.id !== 'string' || (ln.values !== undefined && !isObject(ln.values))) {
            bad(lw, 'must be { group: in, changed or left-out, id: text, values?: object }');
          }
        });
        if (ir.samples !== undefined) {
          if (!Array.isArray(ir.samples)) bad('importReport.samples', 'must be a list');
          else ir.samples.forEach(function (sm, si) {
            var sw = 'importReport.samples[' + si + ']';
            if (!isObject(sm) || !isInt(sm.n, 1, 255) || typeof sm.name !== 'string' || ['tune', 'chords', 'bass', 'drums'].indexOf(sm.part) === -1) {
              bad(sw, 'must be { n, name, part: tune, chords, bass or drums, ... }');
            } else {
              if (sm.closeness !== undefined && !isInt(sm.closeness, 0, 100)) bad(sw + '.closeness', 'must be a whole number, 0 to 100');
              if (sm.note !== undefined && !isInt(sm.note, 0, 127)) bad(sw + '.note', 'must be a note number, 0 to 127');
              ['drum', 'soundName', 'pcm'].forEach(function (k) { if (sm[k] !== undefined && typeof sm[k] !== 'string') bad(sw + '.' + k, 'must be text'); });
              if (sm.sound !== undefined && !isObject(sm.sound)) bad(sw + '.sound', 'must be an object');
            }
          });
        }
      }
    }

    // ---- the lists everything else points into
    var patterns = Array.isArray(song.patterns) ? song.patterns : [];
    var samples = Array.isArray(song.samples) ? song.samples : [];
    var ornaments = Array.isArray(song.ornaments) ? song.ornaments : [];
    // The Moves list (EDT-021, moves.js), left out when empty.
    var moveCount = Array.isArray(song.moves) ? song.moves.length : 0;
    // Whether an instrument of this song has the id (FMT-033).
    var hasSample = function (n) { return instrumentPlace(song, n) !== -1; };
    // A cell naming a song sound (layout 14): its form, then the sound it
    // names in this song's one id space (core.cellSoundOf: a palette tone or
    // instrument, a kit drum, a Lite version the sound has at the cell's note).
    // A drum's turn (`hit`, layout 14): its form, then the drum it names
    // (core.cellHitOf: a kit drum, a drum of the song's palette).
    // Each answer is kept for the rest of this check, by what it reads of
    // the cell (the song does not change while it is checked): a song names
    // the same few sounds and drums in many cells.
    var soundSeen = {};
    var soundCheck = function (cell, field) {
      var key = field === 'hit' ? 'h' + JSON.stringify(cell.hit)
        : (field === 'fromCell' ? 'f' : 's') + JSON.stringify(cell.sound) + '|' + cell.note + '|' + (cell.hit !== undefined);
      if (!has(soundSeen, key)) soundSeen[key] = soundAnswer(cell, field);
      return soundSeen[key];
    };
    var soundAnswer = function (cell, field) {
      // Whether the sound takes its buzz, ornament, base noise and effects from the cell: an
      // instrument does (it plays as the cell's own instrument), a tone or a drum decides them.
      if (field === 'fromCell') {
        if (cellSoundFormError(cell.sound)) return false;
        // An instrument of the list, read here so the check holds wherever the song model is loaded.
        if (namedInstrumentEntry(song, cell)) return true;
        if (!core.cellSoundOf) return false;
        var y = core.cellSoundOf(song, cell.sound, typeof cell.note === 'number' ? cell.note : 60);
        return !y.error && y.sample !== undefined;
      }
      if (field === 'hit') {
        var hitForm = cellHitFormError(cell.hit);
        if (hitForm || !core.cellHitOf) return hitForm;
        var h = core.cellHitOf(song, cell.hit);
        return h.error || null;
      }
      var form = cellSoundFormError(cell.sound);
      if (form) return form;
      if (typeof cell.sound === 'number' && !namedInstrumentEntry(song, cell)) return 'there is no instrument listed as #' + cell.sound;
      if (isObject(cell.sound) && !cell.sound.lite) {
        var at = entryOfId(song, cell.sound.id);
        if (isObject(at) && at.list === true) return 'an instrument\'s own sound is named by its number: ' + listRef(at);
      }
      if (!core.cellSoundOf) return null;
      var x = core.cellSoundOf(song, cell.sound, typeof cell.note === 'number' ? cell.note : 60);
      if (x.error) return x.error;
      if (x.sample !== undefined && instrumentPlace(song, x.sample) === -1) return 'there is no instrument ' + x.sample;
      if (cell.hit !== undefined && x.drum !== undefined) return 'a drum\'s note takes no drum\'s turn before it';
      return null;
    };
    if (song.moves !== undefined) core.moveErrors(song.moves).forEach(function (e) { bad('moves' + e.at, e.why); });
    if (!Array.isArray(song.patterns) || patterns.length === 0) bad('patterns', 'needs at least one pattern');
    if (!Array.isArray(song.samples)) bad('samples', 'must be a list');
    if (!Array.isArray(song.ornaments)) bad('ornaments', 'must be a list');

    // ---- order list
    if (!Array.isArray(song.positions) || song.positions.length === 0) bad('positions', 'needs at least one position');
    else {
      song.positions.forEach(function (p, i) {
        if (!isInt(p, 0, patterns.length - 1)) bad('positions[' + i + ']', 'there is no pattern ' + p);
      });
      // The loop point (EXP-014; core.loopOf): left out, the song plays once
      // and stops (core.playsOnce), and holds no loop row or end either.
      var noLoop = song.loopPosition === undefined;
      if (!noLoop && !isInt(song.loopPosition, 0, song.positions.length - 1)) bad('loopPosition', 'must be one of the positions');
      if (noLoop && song.loopRow !== undefined) bad('loopRow', 'needs a loop point (loopPosition)');
      if (noLoop && song.loopEnd !== undefined && song.loopEnd !== null) bad('loopEnd', 'needs a loop point (loopPosition)');
      // There is no separate play-once setting: a song that plays once has no loop point.
      if (song.loops !== undefined) bad('loops', 'is not kept: a song that plays once has no loop point (loopPosition left out)');
      // The loop's start row and its end. A place that no longer exists
      // reads as the song's end or the block's start; an end at or before
      // the start is refused.
      if (song.loopRow !== undefined && !isInt(song.loopRow, 0, 255)) bad('loopRow', 'must be a row, 0 to 255');
      var le = song.loopEnd;
      if (le !== undefined && le !== null) {
        if (!isObject(le) || Object.keys(le).length !== 2 || !isInt(le.position, 0, 65535) || !(le.row === null || isInt(le.row, 1, 256))) {
          bad('loopEnd', 'must be { position, row: 1 to 256, or null for the block end }');
        } else if (isInt(song.loopPosition, 0, song.positions.length - 1) && le.position < song.positions.length) {
          var endPattern = patterns[song.positions[le.position]];
          var endRows = isObject(endPattern) && isInt(endPattern.rows, 1, 256) ? endPattern.rows : 256;
          var endRow = le.row === null ? endRows : Math.min(le.row, endRows);
          var startRow = isInt(song.loopRow, 0, 255) ? song.loopRow : 0;
          if (le.position < song.loopPosition || (le.position === song.loopPosition && endRow <= startRow)) bad('loopEnd', 'must come after the loop start');
        }
      }
    }

    // ---- ornaments
    if (ornaments.length === 0 || !isObject(ornaments[0]) || ornaments[0].loop !== 0 ||
        !Array.isArray(ornaments[0].steps) || ornaments[0].steps.length !== 1 || ornaments[0].steps[0] !== 0) {
      bad('ornaments[0]', 'must be the empty ornament: one step of 0, loop 0');
    }
    ornaments.forEach(function (orn, i) {
      var w = 'ornaments[' + i + ']';
      if (!isObject(orn)) { bad(w, 'must be an object'); return; }
      if (typeof orn.name !== 'string') bad(w + '.name', 'must be text');
      if (!Array.isArray(orn.steps) || orn.steps.length === 0 ||
          !orn.steps.every(function (s) { return isInt(s, -96, 96); })) {
        bad(w + '.steps', 'must be whole numbers of semitones, at least one');
      } else if (!isInt(orn.loop, 0, orn.steps.length - 1)) bad(w + '.loop', 'must point at one of its steps');
    });

    // ---- samples
    // Ids (FMT-033): on every instrument or none, each once.
    var withIds = samples.some(function (smp) { return isObject(smp) && smp.id !== undefined; });
    var idsSeen = {};
    samples.forEach(function (smp, i) {
      var w = 'samples[' + i + ']';
      if (!isObject(smp)) { bad(w, 'must be an object'); return; }
      if (withIds) {
        if (!isInt(smp.id, 0, INSTRUMENT_ID_MAX)) bad(w + '.id', 'must be a whole number, 0 to ' + INSTRUMENT_ID_MAX + ', on every instrument or on none');
        else if (has(idsSeen, smp.id)) bad(w + '.id', 'is the id of another instrument: ' + smp.id);
        else idsSeen[smp.id] = true;
      }
      if (typeof smp.name !== 'string') bad(w + '.name', 'must be text');
      // Every instrument is held as stored (FMT-032, layout 23,
      // core.instrumentForm): its form's lanes and the label naming its
      // editor. One held as the editors hold it (a table's frames and loop,
      // or a lane sound's own lanes) is refused; the app's every maker and
      // importer stores what it makes (core.storeInstruments).
      if (core.instrumentForm.isStored(smp)) core.instrumentForm.storedErrors(smp).forEach(function (e) { bad(w + e.at, e.why); });
      else bad(w, 'must be held as stored: its lanes and labels: { editor }, not frames and a loop or a lane sound\'s own lanes');
      // Library details (optional)
      if (smp.family !== undefined && typeof smp.family !== 'string') bad(w + '.family', 'must be text');
      if (smp.liteId !== undefined && typeof smp.liteId !== 'string') bad(w + '.liteId', 'must be text');
      ['usesBuzz', 'usesNoise', 'fixedPitch'].forEach(function (key) {
        if (smp[key] !== undefined && typeof smp[key] !== 'boolean') bad(w + '.' + key, 'must be true or false');
      });
      if (smp.range !== undefined) {
        var rg = smp.range;
        if (!isObject(rg) || !isInt(rg.low, NOTE_MIN, NOTE_MAX) || !isInt(rg.high, NOTE_MIN, NOTE_MAX) || rg.low > rg.high) {
          bad(w + '.range', 'must be { low, high } note numbers, low not above high');
        }
      }
      if (smp.meta !== undefined && !isObject(smp.meta)) bad(w + '.meta', 'must be an object');
      // The instrument's own envelope (optional): its shape, whether the
      // envelope period is tuned to each note, and the period used when it
      // is not (optional, 256 when not given; sequencer.js).
      if (smp.envelope !== undefined) {
        var se = smp.envelope;
        if (!isObject(se) || !isInt(se.shape, 1, 15) || typeof se.followsNote !== 'boolean' ||
            (se.period !== undefined && !isInt(se.period, 0, 65535)) ||
            Object.keys(se).some(function (k) { return k !== 'shape' && k !== 'followsNote' && k !== 'period'; })) {
          bad(w + '.envelope', 'must be { shape: 1 to 15, followsNote: true or false, period: 0 to 65535 (optional) }');
        }
      }
    });

    // ---- patterns
    var onlyPatterns = options && Array.isArray(options.patterns) ? options.patterns : null;
    patterns.forEach(function (p, pi) {
      if (onlyPatterns && onlyPatterns.indexOf(pi) === -1) return;
      var w = 'patterns[' + pi + ']';
      if (!isObject(p)) { bad(w, 'must be an object'); return; }
      if (p.name !== undefined && typeof p.name !== 'string') bad(w + '.name', 'must be text');
      if (!isInt(p.rows, 1, 256)) { bad(w + '.rows', 'must be 1 to 256'); return; }
      // Event markers (EXP-009): a value 1 to 255 on a row of the whole
      // pattern, handed to a game or demo when that row plays, on the
      // row's first frame or the frame it names (compact-player-spec.md 14.1).
      if (p.events !== undefined) {
        if (!Array.isArray(p.events)) bad(w + '.events', 'must be a list');
        else {
          var eventRows = {};
          p.events.forEach(function (e, ei) {
            var ew = w + '.events[' + ei + ']';
            eventMarkerErrors(e, p.rows).forEach(function (x) { bad(ew + x[0], x[1]); });
            if (!isObject(e) || !isInt(e.row, 0, p.rows - 1)) return;
            if (has(eventRows, e.row)) bad(ew + '.row', 'has an event marker already');
            else eventRows[e.row] = true;
          });
        }
      }
      // The block's own planner switches, over the song's (10 December 2026).
      if (p.planner !== undefined) validatePlanner(p.planner, w + '.planner', false, bad);
      // The notes of the four parts, in steps (Simple view; docs/02-architecture.md, "Parts in a block").
      if (p.parts !== undefined) validateParts(p.parts, w + '.parts', p.rows, bad, { samples: hasSample, ornaments: ornaments.length, moves: moveCount, entry: function (id) { return core.paletteEntry ? core.paletteEntry(song, id) : null; }, instrumentOfRef: function (n) { var e = namedInstrumentEntry(song, { sound: n }); return e ? e.sample : undefined; } });
      // The block's chord track: one chord a bar (Simple slice 4b; "Parts in a block").
      if (p.chords !== undefined) validateChords(p.chords, w + '.chords', p.rows, song, bad);
      // The cells, held by address (FMT-030): one list for each of the
      // song's channels (1A, 1B ...) and, when it has notes, the virtual
      // channel (v1; UIX-025, core/virtual.js); one cell or null a row.
      // Named by address: patterns[0].channels.2B[1].
      var cellsWhy = cellsProblem(p.channels, chips);
      if (cellsWhy) { bad(w + '.channels', cellsWhy); return; }
      if (p.virtual !== undefined) bad(w + '.virtual', 'is held as channels.' + core.songChips.VIRTUAL);
      Object.keys(p.channels).forEach(function (a) {
        var ch = p.channels[a];
        var chw = w + '.channels.' + a;
        if (!Array.isArray(ch) || ch.length !== p.rows) { bad(chw, 'must have one entry for each row'); return; }
        ch.forEach(function (cell, ri) {
          if (cell === null) return;
          validateCell(cell, chw + '[' + ri + ']', p.rows, hasSample, ornaments.length, bad, moveCount, soundCheck);
        });
      });
      // Extra columns (EDT-022, core/columns.js): for each channel by its
      // address, up to as many rows lists as the song gives the channel
      // extra columns.
      if (p.extra !== undefined) {
        var extraWhy = core.songChips.mapProblem(song, p.extra);
        if (extraWhy) { bad(w + '.extra', extraWhy); return; }
        Object.keys(p.extra).forEach(function (a) {
          var lists = p.extra[a];
          var ew = w + '.extra.' + a;
          var most = core.songChips.isMap(song.extraColumns) ? song.extraColumns[a] : 0;
          if (!Array.isArray(lists) || lists.length > most) { bad(ew, 'must hold no more lists than the channel has extra columns'); return; }
          lists.forEach(function (list, k) {
            var lw = ew + '[' + k + ']';
            if (!Array.isArray(list) || list.length !== p.rows) { bad(lw, 'must have one entry for each row'); return; }
            list.forEach(function (cell, ri) {
              if (cell === null) return;
              validateCell(cell, lw + '[' + ri + ']', p.rows, hasSample, ornaments.length, bad, moveCount, soundCheck);
            });
          });
        });
      }
    });
    if (song.extraColumns !== undefined) {
      // By address (FMT-030): { 1A: 0 to 4, 1B: ..., } naming every channel (four spare columns, FMT-037).
      var ecWhy = core.songChips.mapProblem(song, song.extraColumns);
      if (ecWhy) bad('extraColumns', ecWhy);
      else Object.keys(song.extraColumns).forEach(function (a) {
        if (!isInt(song.extraColumns[a], 0, 4)) bad('extraColumns.' + a, 'must be 0 to 4 extra columns');
      });
    }
    // The labels on the cells and the song's (foundation.md 1.5, core/labels.js):
    // each key names a cell the song has and that holds something, each
    // label a record, each record a cell.
    core.labels.problems(song, bad, onlyPatterns);

    // ---- the optional lists (virtual parts, kits, chord track, sections, sources)
    list(song, 'parts', bad, function (part, w) {
      if (typeof part.id !== 'string' || part.id === '') bad(w + '.id', 'must be text');
      if (typeof part.name !== 'string') bad(w + '.name', 'must be text');
      if (!isInt(part.priority, 0, 1000)) bad(w + '.priority', 'must be a whole number, 0 or more');
      if (part.colour !== undefined && typeof part.colour !== 'string') bad(w + '.colour', 'must be text');
      if (part.kitId !== undefined && typeof part.kitId !== 'string') bad(w + '.kitId', 'must be text');
    });
    unique(song.parts, 'parts', bad);
    // A kit (FMT-033, layout 21): { id, name }, the Drums part's with
    // `part: 'drums'` and `main`, the drums Change kit shows first; its drums
    // are sounds of the one list with its id as their `kit` label (checked
    // with the list, note-sounds.js).
    var partKits = 0;
    list(song, 'kits', bad, function (kit, w) {
      if (typeof kit.id !== 'string' || kit.id === '') bad(w + '.id', 'must be text');
      if (typeof kit.name !== 'string') bad(w + '.name', 'must be text');
      Object.keys(kit).forEach(function (k) {
        if (['id', 'name', 'part', 'main'].indexOf(k) === -1) bad(w + '.' + k, k === 'drums' ? 'a kit\'s drums are sounds of the sounds list (palette.sounds)' : 'is not a field of a kit');
      });
      if (kit.part !== undefined) {
        if (kit.part !== 'drums') bad(w + '.part', 'must be drums');
        else if (++partKits > 1) bad(w + '.part', 'the drums have one kit');
        if (!Array.isArray(kit.main) || !kit.main.every(function (d) { return DRUMS.indexOf(d) !== -1; })) bad(w + '.main', 'must list drums');
        else if (!kitEntriesOf(song, kit.id).length) bad(w, 'must hold at least one drum');
        if (isObject(song.partSounds) && song.partSounds.drums !== undefined) bad(w, 'the kit is kept twice (partSounds.drums)');
      } else if (kit.main !== undefined) bad(w + '.main', 'only the Drums part\'s kit has main');
    });
    unique(song.kits, 'kits', bad);
    if (Array.isArray(song.parts) && Array.isArray(song.kits)) {
      song.parts.forEach(function (part, i) {
        if (isObject(part) && part.kitId !== undefined &&
            !song.kits.some(function (kit) { return isObject(kit) && kit.id === part.kitId; })) {
          bad('parts[' + i + '].kitId', 'there is no kit ' + part.kitId);
        }
      });
    }
    list(song, 'chordTrack', bad, function (entry, w) {
      if (!isInt(entry.bar, 0, 100000)) bad(w + '.bar', 'must be a whole number, 0 or more');
      if (typeof entry.chord !== 'string' || entry.chord === '') bad(w + '.chord', 'must be text');
    });
    list(song, 'sections', bad, function (sec, w) {
      var count = Array.isArray(song.positions) ? song.positions.length : 0;
      if (typeof sec.name !== 'string') bad(w + '.name', 'must be text');
      if (!isInt(sec.from, 0, count - 1) || !isInt(sec.to, 0, count - 1) || sec.from > sec.to) {
        bad(w, 'from and to must be positions, from not after to');
      }
    });
    // Where a block starts though the position before plays the same pattern (Simple's Song stage and
    // the Timeline: two blocks of one pattern side by side stay two blocks). A mark that no longer splits
    // anything (past the end, or where the pattern changes anyway) is ignored, so it is never refused.
    if (song.blockStarts !== undefined && (!Array.isArray(song.blockStarts) ||
        !song.blockStarts.every(function (p) { return isInt(p, 1, 100000); }))) {
      bad('blockStarts', 'must be a list of positions after the first');
    }
    list(song, 'sources', bad, function (src, w) {
      if (typeof src.file !== 'string') bad(w + '.file', 'must be text');
      if (typeof src.method !== 'string') bad(w + '.method', 'must be text');
    });

    // ---- the planner's switches (optional; absent means every way as its default)
    if (song.planner !== undefined) validatePlanner(song.planner, 'planner', true, bad);

    // ---- the Echo's settings (optional; 10 December 2026): how many steps
    // late an Echo note sounds (1 to 255; a block has at most 256 steps) and
    // how many levels quieter than its note (0 to 15). Absent: ECHO_STEPS
    // late at half its note's loudness.
    if (song.echo !== undefined) {
      if (!isObject(song.echo)) bad('echo', 'must be an object');
      else {
        Object.keys(song.echo).forEach(function (key) { if (key !== 'steps' && key !== 'down') bad('echo', 'unknown field ' + key); });
        if (song.echo.steps !== undefined && !isInt(song.echo.steps, 1, 255)) bad('echo.steps', 'must be 1 to 255');
        if (song.echo.down !== undefined && !isInt(song.echo.down, 0, 15)) bad('echo.down', 'must be 0 to 15');
      }
    }

    // ---- the staves' tab settings (optional; docs/15-notation-and-tab.md
    // section 4, src/notation/tab.js): by staff (A to D, tune, chords,
    // bass), the instrument, its tuning (a preset's id, or 'custom' with
    // the open strings, highest first), the capo, the strings chosen by
    // hand by the note's step in the song (a chord's: its strings, lowest
    // note first), whether the notes are shown over
    // the tab (show: both or tab), how chords play (chords: strum or
    // power), the strum speed (strum: frames a note, 1 to 8), the chord
    // shapes typed while it plays power chords (shapes: by step), and a
    // slide typed before the note it goes to (slides: by step). Absent:
    // the default the tab view
    // works out, as for a staff with no instrument said. Nothing here
    // changes how the song sounds.
    if (song.tab !== undefined) {
      if (!isObject(song.tab)) bad('tab', 'must be an object');
      else {
        Object.keys(song.tab).forEach(function (id) {
          var tw = 'tab.' + id;
          var ts = song.tab[id];
          if (TAB_STAVES.indexOf(id) === -1) { bad(tw, 'there is no such staff'); return; }
          if (!isObject(ts)) { bad(tw, 'must be an object'); return; }
          Object.keys(ts).forEach(function (key) { if (TAB_FIELDS.indexOf(key) === -1) bad(tw, 'unknown field ' + key); });
          if (ts.instrument !== undefined && ['guitar', 'bass', 'none'].indexOf(ts.instrument) === -1) bad(tw + '.instrument', 'must be guitar, bass or none');
          if (ts.tuning !== undefined && typeof ts.tuning !== 'string') bad(tw + '.tuning', 'must be text');
          if (ts.strings !== undefined && (!Array.isArray(ts.strings) || ts.strings.length < 1 || ts.strings.length > 8 ||
              !ts.strings.every(function (m) { return isInt(m, 0, 127); }))) {
            bad(tw + '.strings', 'must be 1 to 8 notes, 0 to 127');
          }
          if (ts.capo !== undefined && !isInt(ts.capo, 0, 12)) bad(tw + '.capo', 'must be 0 to 12');
          if (ts.show !== undefined && ['both', 'tab'].indexOf(ts.show) === -1) bad(tw + '.show', 'must be both or tab');
          if (ts.chords !== undefined && ['strum', 'power'].indexOf(ts.chords) === -1) bad(tw + '.chords', 'must be strum or power');
          if (ts.strum !== undefined && !isInt(ts.strum, 1, 8)) bad(tw + '.strum', 'must be 1 to 8');
          if (ts.shapes !== undefined) {
            var oneShape = function (v) {
              return Array.isArray(v) && v.length >= 2 && v.length <= 8 && v[0] === 0 &&
                v.every(function (x, i) { return isInt(x, 0, 48) && (i === 0 || x > v[i - 1]); });
            };
            if (!isObject(ts.shapes) || !Object.keys(ts.shapes).every(function (k) { return /^\d+$/.test(k) && oneShape(ts.shapes[k]); })) {
              bad(tw + '.shapes', 'must be { step: 2 to 8 semitones over the lowest note, from 0, rising }');
            }
          }
          if (ts.slides !== undefined && (!isObject(ts.slides) || !Object.keys(ts.slides).every(function (k) { return /^\d+$/.test(k) && ts.slides[k] === 1; }))) {
            bad(tw + '.slides', 'must be { step: 1 }');
          }
          if (ts.pins !== undefined) {
            var onePin = function (v) {
              if (isInt(v, 1, 8)) return true;
              return Array.isArray(v) && v.length >= 1 && v.length <= 8 && v.every(function (x, i) { return isInt(x, 1, 8) && v.indexOf(x) === i; });
            };
            if (!isObject(ts.pins) || !Object.keys(ts.pins).every(function (k) { return /^\d+$/.test(k) && onePin(ts.pins[k]); })) {
              bad(tw + '.pins', 'must be { step: string 1 to 8, or the strings of a chord, each once }');
            }
          }
        });
      }
    }

    // ---- the parts' chosen sounds (optional): partSounds.drums names the
    // kit chosen with Change kit (Simple slice 4). Absent: the part's own
    // first sound, the Rock kit for the Drums. A name this version does not
    // know plays as that (core.kitOf).
    // A sound the song stores is its written lane form at the song's chip
    // clock (FMT-032, core.soundForm.storedErrors).
    var storedSoundErrors = function (x) {
      var own = function (s) { return soundErrors(s, false); };
      return core.soundForm ? core.soundForm.storedErrors(x, song.target && song.target.clock, own) : own(x);
    };
    if (song.partSounds !== undefined) {
      if (!isObject(song.partSounds)) bad('partSounds', 'must be an object');
      else {
        Object.keys(song.partSounds).forEach(function (key) {
          var v = song.partSounds[key];
          var at = 'partSounds.' + key;
          // The counter line's own sound (10 December 2026), kept as a part's sound is.
          if (PART_NAMES.indexOf(key) === -1 && key !== COUNTER) bad(at, 'there is no such part');
          else if (typeof v === 'string') { if (!v) bad(at, 'must name a sound'); }
          // The song's own copy of its kit (a song holds what it uses): its
          // id and name, the drums Change kit shows first, and each drum as
          // the planner takes it (src/presets/part-sounds.js).
          else if (key === 'drums' && isObject(v)) kitErrors(v, at, song.target && song.target.clock).forEach(function (e) { errors.push(e); });
          // A sound from the Sounds stage (Simple slice 5): its id and name
          // in the library, what it sounds like as the planner plays it, and
          // Shape it's sliders and Make it a chord as the user left them.
          else if (key === 'drums' || !isObject(v)) bad(at, 'must name a sound');
          else {
            if (typeof v.id !== 'string' || !v.id) bad(at + '.id', 'must name a sound');
            if (typeof v.name !== 'string' || !v.name) bad(at + '.name', 'must be text');
            storedSoundErrors(v.sound).forEach(function (e) { bad(at + '.sound', e); });
            core.partLabelErrors(v, at).forEach(function (e) { errors.push(e); });
          }
        });
      }
    }

    // ---- the noise order (optional): the order a chip's channels set its one
    // noise period in a frame of cells where more than one plays noise; the
    // last wins. Absent: A, B, C (C's wins). An SQT import names C, B, A.
    if (song.noiseOrder !== undefined && NOISE_ORDERS.indexOf(song.noiseOrder) === -1) {
      bad('noiseOrder', 'must be one of ' + NOISE_ORDERS.join(', '));
    }

    // ---- a part's own channel volume (optional; SND-028): the loudness its
    // notes play at where they have none of their own, 1 to 15 (PT3's
    // channel volume, C1-CF). Absent: 15.
    if (song.partLoudness !== undefined) {
      if (!isObject(song.partLoudness)) bad('partLoudness', 'must be an object');
      else {
        Object.keys(song.partLoudness).forEach(function (key) {
          if (MELODIC_PARTS.indexOf(key) === -1) bad('partLoudness.' + key, 'there is no such part with notes');
          else if (!isInt(song.partLoudness[key], 1, 15)) bad('partLoudness.' + key, 'must be 1 to 15');
        });
      }
    }

    // ---- what Fill for me writes (optional; Simple slice 4b): a bass line
    // and a chord part by id (src/presets/chord-sets.js). Absent: the first
    // of each. A name this version does not know writes the first.
    if (song.fill !== undefined) {
      if (!isObject(song.fill)) bad('fill', 'must be an object');
      else {
        Object.keys(song.fill).forEach(function (key) {
          if (key !== 'bass' && key !== 'chords') bad('fill.' + key, 'there is no such part to fill');
          else if (typeof song.fill[key] !== 'string' || !song.fill[key]) bad('fill.' + key, 'must name a choice');
        });
      }
    }

    // ---- meta
    if (!isObject(song.meta)) bad('meta', 'is missing');
    else {
      if (typeof song.meta.createdWith !== 'string') bad('meta.createdWith', 'must be text');
      if (PROFILES.indexOf(song.meta.profile) === -1) bad('meta.profile', 'must be one of ' + PROFILES.join(', '));
    }

    // ---- the project's other songs (EDT-013, src/core/subsongs.js)
    if (song.subsongs !== undefined) {
      if (core.subsongErrors) core.subsongErrors(song).forEach(function (e) { errors.push(e); });
      else bad('subsongs', 'cannot be read before the subsongs are loaded');
    }

    // ---- the sound palette and the notes' own sounds (EDT-027, SND-034, note-sounds.js)
    if (core.ownSoundErrors) core.ownSoundErrors(song).forEach(function (e) { errors.push(e); });
    // A palette instrument names an instrument the song has (by id, FMT-033).
    if (isObject(song.palette) && Array.isArray(song.palette.sounds)) {
      song.palette.sounds.forEach(function (e, i) {
        if (isObject(e) && e.kind === 'instrument' && isInt(e.sample, 0, 254) && instrumentPlace(song, e.sample) === -1) bad('palette.sounds[' + i + '].sample', 'there is no instrument ' + e.sample);
      });
    }

    // ---- the project's sound effects (SND-006, src/core/effects.js)
    if (song.effects !== undefined) {
      if (core.effects && core.effects.errors) core.effects.errors(song.effects).forEach(function (e) { errors.push(e); });
      else bad('effects', 'cannot be read before the effects are loaded');
    }

    // ---- a column's first note names its sound (FMT-033: a column's sound is always named)
    // (A song with no instrument has nothing to name: its notes are silent.)
    if (errors.length === 0 && samples.length > 0 && !(options && options.firstNotes === false)) {
      var unnamed;
      try { unnamed = core.unnamedFirstNotes(song); } catch { unnamed = []; }
      unnamed.forEach(function (u) {
        bad((u.subsong === null ? '' : 'subsongs[' + u.subsong + '].') + 'patterns[' + u.pattern + '] row ' + u.row, 'the first note of the column ' + u.column + ' names no sound');
      });
    }

    return { ok: errors.length === 0, errors: errors };
  }

  // ---- a column's first note names its sound (FMT-033)
  //
  // A column plays no sound until a cell names one; the song check refuses a
  // column whose first note (in the order the song plays) has none named at
  // or before it. A cell names a sound by its instrument, its own sound or
  // a drum's turn. The sequencer still starts a column on the first
  // instrument for a song written before this rule, until every writer of
  // songs names it. The virtual channel is not a column of its own: its
  // notes take the sound of the channel they land on.

  // fn(list, key) for each chip column of a pattern (each channel's own
  // cells, then its extra columns); key is the same in every pattern.
  function eachColumnList(pattern, fn) {
    core.songChips.forEachCells(pattern, function (list, address, n) {
      if (Array.isArray(list)) fn(list, n + ':0');
      var extra = pattern.extra && pattern.extra[address];
      if (Array.isArray(extra)) extra.forEach(function (l, k) { if (Array.isArray(l)) fn(l, n + ':' + (k + 1)); });
    });
  }

  // One event marker of a pattern of `rows` rows (EXP-009; compact-player-spec.md
  // 14.1.10 points 3 and 4): { row, value, frame? }, the row one of the
  // pattern's, the value 1 to 255, the frame 1 to 255 counted from the row's
  // first frame, left out for that frame (a row shorter than it fires on
  // its last frame). -> [[where ('' or '.row' ...), what is wrong]]; the
  // song check and a pasted block's check (src/ui/tracker-model.js) both
  // use it. One marker a row is the caller's to check.
  function eventMarkerErrors(e, rows) {
    if (!isObject(e)) return [['', 'must be { row, value } or { row, value, frame }']];
    var out = [];
    Object.keys(e).forEach(function (key) { if (key !== 'row' && key !== 'value' && key !== 'frame') out.push(['', 'unknown field ' + key]); });
    if (!isInt(e.row, 0, rows - 1)) out.push(['.row', 'must be a row of the pattern']);
    if (!isInt(e.value, 1, 255)) out.push(['.value', 'must be 1 to 255']);
    if (e.frame !== undefined && !isInt(e.frame, 1, 255)) out.push(['.frame', 'must be 1 to 255 (left out for the row\'s first frame)']);
    return out;
  }
  // An event marker put on another row: its value and frame kept (the
  // edits, a block cut at its loop end, bars stored once).
  function eventMoved(e, row) { return e.frame ? { row: row, value: e.value, frame: e.frame } : { row: row, value: e.value }; }
  // Whether a song, or any song of its project, has an event marker on a
  // later frame of its row (the project file's layout 24, FMT-029).
  function usesEventFrames(song) {
    return songsWithPatterns(song).some(function (one) {
      return one.s.patterns.some(function (p) { return isObject(p) && Array.isArray(p.events) && p.events.some(function (e) { return isObject(e) && e.frame !== undefined; }); });
    });
  }

  // The song and its subsongs that have patterns: [{ at: null (the song) or the subsong's number, s }].
  function songsWithPatterns(song) {
    var out = [{ at: null, s: song }];
    if (Array.isArray(song.subsongs)) song.subsongs.forEach(function (s, k) { if (isObject(s) && Array.isArray(s.patterns)) out.push({ at: k, s: s }); });
    return out;
  }

  // Every note of every column in the order played (each position once,
  // from the start): visit(info) with info { subsong, pattern, column, row,
  // cell, list, opens (the column has named no sound before it), first (none named at or before it), sample (the
  // instrument the column holds at it: the one the cell names, else the one
  // before, else the first), own (the cell names it) }.
  function walkNotes(song, visit) {
    var firstId = core.instrumentIdAt(song, 0);
    if (firstId < 0) firstId = 0;
    songsWithPatterns(song).forEach(function (one) {
      var s = one.s;
      var held = {};
      (Array.isArray(s.positions) ? s.positions : []).forEach(function (pi) {
        var pattern = s.patterns[pi];
        if (!isObject(pattern)) return;
        eachColumnList(pattern, function (list, key) {
          var st = held[key] || (held[key] = { named: false, sample: firstId });
          for (var row = 0; row < list.length; row++) {
            var cell = list[row];
            if (!cell) continue;
            var inst = core.cellInstrument(song, cell);
            var own = inst !== undefined;
            var named = own || cell.sound !== undefined || cell.hit !== undefined;
            if (own) st.sample = inst;
            if (typeof cell.note === 'number') {
              visit({ subsong: one.at, pattern: pi, column: key, row: row, cell: cell, list: list, opens: !st.named, first: !st.named && !named, sample: st.sample, own: own });
            }
            if (named) st.named = true;
          }
        });
      });
    });
  }

  // The first note of each column that names no sound: [{ subsong, pattern,
  // column, row, cell, sample }] (sample: the instrument it plays by the
  // sequencer's default).
  core.unnamedFirstNotes = function (song) {
    var out = [];
    var seen = {};
    walkNotes(song, function (n) {
      if (!n.first) return;
      var k = n.subsong + '|' + n.pattern + '|' + n.column + '|' + n.row;
      if (seen[k]) return;
      seen[k] = true;
      out.push({ subsong: n.subsong, pattern: n.pattern, column: n.column, row: n.row, cell: n.cell, sample: n.sample });
    });
    return out;
  };

  // Whether the cell at this row of this pattern (given as it stands) is the
  // first note of a column of the song.
  core.isFirstNote = function (song, pattern, row, cell) {
    var json = JSON.stringify(cell);
    var found = false;
    walkNotes(song, function (n) {
      if (!found && n.opens && n.pattern === pattern && n.row === row && JSON.stringify(n.cell) === json) found = true;
    });
    return found;
  };

  // What each note that names no sound of its own plays now, to carry across
  // an edit: { place: { sample, json } } by song, pattern, column and row.
  core.soundsPlayed = function (song) {
    var out = {};
    walkNotes(song, function (n) {
      if (n.own) return;
      var k = n.subsong + '|' + n.pattern + '|' + n.column + '|' + n.row;
      if (!out[k]) out[k] = { sample: n.sample, json: JSON.stringify(n.cell) };
    });
    return out;
  };

  // Writes the sound into each column's first note that names none: the one
  // it played before the edit (`before`, core.soundsPlayed, kept only where
  // the cell was not itself changed by the edit), else the first instrument,
  // as the sequencer plays it. Returns the notes written, as unnamedFirstNotes
  // gave them. Where the song has no instrument, nothing is written.
  core.nameFirstNotes = function (song, before) {
    var written = [];
    core.unnamedFirstNotes(song).forEach(function (u) {
      var rec = before ? before[u.subsong + '|' + u.pattern + '|' + u.column + '|' + u.row] : undefined;
      var id = rec && rec.json === JSON.stringify(u.cell) ? rec.sample : u.sample;
      if (instrumentPlace(song, id) === -1) return;
      core.setCellInstrument(song, u.cell, id);
      written.push(u);
    });
    return written;
  };

  // Runs change() (an edit of the song's cells) and then names the first note
  // of any column the edit left without a sound. Returns change()'s result.
  core.keepFirstSounds = function (song, change) {
    var before = core.soundsPlayed(song);
    var out = change();
    core.nameFirstNotes(song, before);
    return out;
  };

  // Checks an optional list of objects.
  function list(song, name, bad, each) {
    if (song[name] === undefined) return;
    if (!Array.isArray(song[name])) { bad(name, 'must be a list'); return; }
    song[name].forEach(function (item, i) {
      var w = name + '[' + i + ']';
      if (!isObject(item)) { bad(w, 'must be an object'); return; }
      each(item, w);
    });
  }

  // Ids in a list must not repeat.
  function unique(items, name, bad) {
    if (!Array.isArray(items)) return;
    var seen = {};
    items.forEach(function (item, i) {
      if (!isObject(item) || typeof item.id !== 'string') return;
      if (has(seen, item.id)) bad(name + '[' + i + '].id', 'is used more than once: ' + item.id);
      seen[item.id] = true;
    });
  }

  // The four parts of Simple view (docs/design/simple-build-plan.md section
  // 3), and what a block keeps of each: a note on the Tune, the Chords or the
  // Bass is { row, length, note, loudness, moves } (loudness and moves
  // optional); a drum hit is { row, drum, level, roll } (level optional: soft,
  // normal, strong; roll optional: ROLL_HITS quick hits in the step). A note lies inside its block. Notes of the Chords that
  // start on the same step sound together as one chord.
  // ---- the parts' sounds, read from the song's one sounds list (FMT-033;
  // note-sounds.js writes them, core.setPartSound): each a sound of
  // song.palette.sounds with its part's label. core.partSoundsOf(song) gives
  // them in the shape song.partSounds kept them before: { tune, chords,
  // bass, counter: { id (where it came from), name, sound, labels }, drums
  // (the kit, still kept in song.partSounds.drums) }; a song built by hand
  // that keeps a part's sound in song.partSounds is read as it is, the
  // list's own winning.
  var PART_SOUND_KEYS = Object.freeze(['tune', 'chords', 'bass', 'counter']);
  var PART_SOUND_LABELS = Object.freeze(['shape', 'chord', 'chordSpeed', 'thicken']);
  function soundListOf(song) { return song && isObject(song.palette) && Array.isArray(song.palette.sounds) ? song.palette.sounds : []; }
  function partEntryOf(song, part) {
    var all = soundListOf(song);
    for (var i = 0; i < all.length; i++) if (isObject(all[i]) && all[i].part === part) return all[i];
    return null;
  }
  function partView(e) {
    var v = { id: e.from, name: e.name, sound: e.sound };
    PART_SOUND_LABELS.forEach(function (k) { if (e[k] !== undefined) v[k] = e[k]; });
    return v;
  }
  function partSoundsOf(song) {
    var out = {};
    var kept = song && isObject(song.partSounds) ? song.partSounds : {};
    Object.keys(kept).forEach(function (k) { out[k] = kept[k]; });
    soundListOf(song).forEach(function (e) { if (isObject(e) && typeof e.part === 'string') out[e.part] = partView(e); });
    var kit = partKitRowOf(song);
    if (kit) out.drums = partKitView(song, kit);
    return out;
  }

  // ---- the kits (FMT-033, layout 21): song.kits is the song's kits, each
  // { id, name }; the Drums part's kit has `part: 'drums'` and `main` (the
  // drums Change kit shows first). A kit's drums are sounds of the one list
  // with its id as their `kit` label: the Drums part's are drums { id (a
  // drum, PART_DRUMS: the id hits and cells name it by), name, kind:
  // 'drum', kit, drum: { role, sound } }, a Pro kit's the instruments it
  // names { id (the song's own), name, kind: 'instrument', kit, sample }.
  function kitRowsOf(song) { return song && Array.isArray(song.kits) ? song.kits : []; }
  function partKitRowOf(song) {
    var rows = kitRowsOf(song);
    for (var i = 0; i < rows.length; i++) if (isObject(rows[i]) && rows[i].part === 'drums') return rows[i];
    return null;
  }
  function kitEntriesOf(song, id) { return soundListOf(song).filter(function (e) { return isObject(e) && e.kit === id; }); }
  // The Drums part's kit in the shape song.partSounds.drums kept it:
  // { id, name, kit: { main, drums: [{ id, name, role, sound }] } }.
  function partKitView(song, row) {
    var drums = kitEntriesOf(song, row.id).map(function (e) {
      var d = isObject(e.drum) ? e.drum : {};
      return { id: e.id, name: e.name, role: d.role, sound: d.sound };
    });
    return { id: row.id, name: row.name, kit: { main: row.main, drums: drums } };
  }
  // The song's kits other than the Drums part's, as song.kits kept them:
  // [{ id, name, drums: [{ name, sample }] }].
  function kitsOf(song) {
    return kitRowsOf(song).filter(function (k) { return isObject(k) && k.part === undefined; }).map(function (k) {
      return { id: k.id, name: k.name, drums: kitEntriesOf(song, k.id).map(function (e) { return { name: e.name, sample: e.sample }; }) };
    });
  }
  core.kitRowOf = function (song, id) {
    var rows = kitRowsOf(song);
    for (var i = 0; i < rows.length; i++) if (isObject(rows[i]) && rows[i].id === id) return rows[i];
    return null;
  };
  core.partKitRowOf = partKitRowOf;
  // The parts a planner way, mute and solo name.
  core.WAY_PARTS = Object.freeze(WAY_PARTS.slice());
  core.kitEntriesOf = kitEntriesOf;
  core.kitsOf = kitsOf;
  // Whether the song keeps a part's sound or its kit at all.
  function holdsPartSounds(song) { return Object.keys(partSoundsOf(song)).length > 0; }
  core.PART_SOUND_KEYS = PART_SOUND_KEYS;
  core.PART_SOUND_LABELS = PART_SOUND_LABELS;
  core.partSoundsOf = partSoundsOf;
  core.partSoundEntry = partEntryOf;
  core.holdsPartSounds = holdsPartSounds;

  var PART_NAMES = Object.freeze(['tune', 'chords', 'bass', 'drums']);
  // The counter line (10 December 2026): a fifth line a block may keep
  // beside the four parts, `parts.counter`, notes { row, length, note,
  // loudness } (loudness optional), one line (a note sounds until the next
  // starts), played by the planner's way counterInGaps only where a channel
  // is free for a note's whole length. Not one of the four parts: it has no
  // place in the part order. Its sound (10 December 2026) is the song's
  // partSounds.counter where it holds one, kept as a part's sound is, else
  // the Tune's (core.partSoundOf).
  var COUNTER = 'counter';
  var COUNTER_FIELDS = ['row', 'length', 'note', 'loudness', 'cells'];
  // The song's noise order, when it has one (validateSong).
  var NOISE_ORDERS = Object.freeze(['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA']);
  // For each noise order, each channel's rank in it: the channel of the
  // highest rank playing noise in a frame sets the noise (the sequencer and
  // the compact writer read this one table).
  var NOISE_RANKS = {};
  NOISE_ORDERS.forEach(function (o) {
    NOISE_RANKS[o] = Object.freeze([o.indexOf('A'), o.indexOf('B'), o.indexOf('C')]);
  });
  Object.freeze(NOISE_RANKS);
  var MELODIC_PARTS = Object.freeze(['tune', 'chords', 'bass']);
  // `fill` (optional, only ever true) marks a note Fill for me wrote that
  // the user has not changed since (Simple slice 4b).
  // `move` (optional): moves of its own on the note or the buzz (EDT-021,
  // core.ownMoveErrors in moves.js), played by the planner with the note.
  // `toneSlide` (optional, SND-028): the tone slide in period steps,
  // { delay, step } (toneSlideErrors).
  // `portamento` (optional, SND-028): the glide in period steps from the
  // note before, { delay, step } (portamentoErrors); a Tune or Bass note's.
  // Job 3 (SND-028; scene-features spec 2): `baseNoise` (0 to 31, the
  // song's base noise period from this note on), `buzzSlide` ({ delay,
  // step }, the buzz period slid song-wide), `onOff` ({ on, off } frames,
  // the note sounding and silenced in turn), `soundFrom` (1 to 255, the
  // sound starting at that frame of its volume line) and `patternFrom` (1
  // to 255, the chord pattern starting at that frame) (sceneNoteErrors).
  var PART_NOTE_FIELDS = ['row', 'length', 'note', 'loudness', 'moves', 'move', 'fill', 'toneSlide', 'portamento', 'baseNoise', 'buzzSlide', 'onOff', 'soundFrom', 'patternFrom', 'sound', 'cells'];
  // The scene's features a note may hold one of, as a tracker's one effect
  // column (scene-features spec 2): base noise is a command, not an effect,
  // and may go with any of them.
  var NOTE_EFFECTS = ['toneSlide', 'portamento', 'buzzSlide', 'onOff', 'soundFrom', 'patternFrom'];
  core.NOTE_EFFECTS = NOTE_EFFECTS;
  // The problems with job 3's fields, a tone slide and a portamento
  // (core.sceneNoteErrors, toneSlideErrors, portamentoErrors) are checked
  // in scene.js, loaded with the features group (ruled 9 December 2026).
  var sceneNoteErrors = function (n) { return core.sceneNoteErrors(n); };
  var toneSlideErrors = function (t) { return core.toneSlideErrors(t); };
  var portamentoErrors = function (t) { return core.portamentoErrors(t); };
  var MOVES = Object.freeze(['vibrato', 'slideIn', 'fadeOut', 'echo']);
  // Echo: a quieter copy of the note this many steps later [A: a little later, help id simple.move.echo].
  var ECHO_STEPS = 2;
  // The drums a hit may name (Simple slice 4): every drum of the four kits,
  // by what it is rather than by kit, so that Change kit keeps the rhythm.
  // A kit plays a drum it lacks as its nearest (core.resolveDrum).
  var DRUMS = Object.freeze(['kick', 'snare', 'hat', 'clap', 'crash', 'openHat', 'ride', 'highTom', 'lowTom', 'rim',
    'noiseSnare', 'zapTom', 'riser', 'metal', 'crackle']);
  // A hit's level (1 soft, 2 normal, 3 strong; absent: normal) as the
  // planner's loudness for it, 0 to 15 [A: strong is the drum as written;
  // normal and soft about 2 and 5 volume steps under it, for D0k's ear].
  var HIT_LOUDNESS = Object.freeze({ 1: 10, 2: 13, 3: 15 });
  // Frames a drum always keeps when it takes its turn on a channel where a
  // note is held, before the note takes the channel back (planner rules,
  // drumsAttackOnly; a cell's hit without whole) [M: D0k's marks on pieces
  // 12, 02b and 10c, planner-rules.md section 2].
  var DRUM_ATTACK = 2;
  // Which of two drums hit on the same frame keeps the channel: the Snare or
  // the Kick, not a hi-hat (the listening pieces' rule); any other drum 1.
  var DRUM_TURN_RANK = Object.freeze({ snare: 2, kick: 1, tom: 1, hat: 0, cymbal: 0 });
  // A roll (the drum menu's Roll row, 7 December 2026): a hit may play this many
  // quick hits inside its one step, `roll` on the hit (absent: one hit)
  // (two, three or four, as help text drum.roll names them; D0k's ruling of
  // 7 December 2026 took the roll of six away).
  var ROLL_HITS = Object.freeze([2, 3, 4]);
  // The frames, counted from the step's start, a roll of `hits` hits plays
  // on in a step `frames` frames long: evenly spaced, the k-th at
  // floor(k x frames / hits). A step shorter than the roll plays one hit a
  // frame, so no two hits share a frame (a hit on the frame of another
  // would never be heard).
  function rollFrames(frames, hits) {
    var f = Math.max(1, Math.floor(frames));
    var n = Math.max(1, Math.min(Math.floor(hits) || 1, f));
    var out = [];
    for (var k = 0; k < n; k++) out.push(Math.floor(k * f / n));
    return out;
  }

  // A part note holds everything a tracker cell can (UIX-026, D0k 15
  // December 2026; docs/design/every-view.md 3.4): `cells` (optional), the
  // cells of the note's own column, [{ at, ...a cell's fields but the note }]:
  // `at` the step counted from the note's own (0, its first step, to its
  // length less one), in order, one entry a step. At 0 the note's own cell:
  // its instrument (`sample`), ornament, envelope (buzz shape and period,
  // or "off"), noise, effects (every effect a cell can carry but the speed,
  // which stays the block's tempo cell, as many as a cell holds), the
  // keep-slide and placement marks; its volume is the note's loudness. At a
  // later step a cell with no note under the sounding note: an instrument,
  // ornament, volume, envelope, noise or effects from that step on. A note
  // holding cells plays as a tracker column plays them (the sequencer's own
  // cell machine, core.cellColumn), over its own sound where it names no
  // instrument; it keeps its own sound (a palette tone too), its one-effect
  // fields, its own move and its movements beside them, and both are played
  // (D0k, 16 December 2026: adding a cell field changes nothing else about
  // the note).
  function validatePartCells(n, nw, name, rows, cx, bad) {
    var list = n.cells;
    if (!Array.isArray(list) || !list.length) { bad(nw + '.cells', 'must be a list with at least one cell'); return; }
    var hit = name === 'drums';
    var length = hit ? (isInt(n.row, 0, rows - 1) ? rows - n.row : rows) : isInt(n.length, 1, rows) ? n.length : rows;
    var last = -1;
    list.forEach(function (c, i) {
      var cw = nw + '.cells[' + i + ']';
      if (!isObject(c)) { bad(cw, 'must be a cell with its step'); return; }
      if (!isInt(c.at, 0, length - 1)) bad(cw + '.at', hit ? 'must be a step of the block from the hit on' : 'must be a step of the note, 0 to its length less one');
      else if (c.at <= last) bad(cw + '.at', 'must come after the cell before');
      else last = c.at;
      var cell = {};
      Object.keys(c).forEach(function (k) { if (k !== 'at') cell[k] = c[k]; });
      // Its instrument named by id (`sound`: the number of the instrument's own sound in the one
      // list, FMT-033, D0k 21 December 2026), read as the instrument it names; no other sound.
      if (typeof cell.sound === 'number') {
        var listed = cx.instrumentOfRef ? cx.instrumentOfRef(cell.sound) : undefined;
        if (listed === undefined) bad(cw + '.sound', 'there is no instrument listed as #' + cell.sound);
        else if (cell.sample !== undefined) bad(cw + '.sample', 'is named by the sound: not written beside it');
        else cell.sample = listed;
        delete cell.sound;
      }
      if (cell.note !== undefined) bad(cw + '.note', "is the part note's own");
      if (c.at === 0 && cell.volume !== undefined) bad(cw + '.volume', hit ? "is the hit's level on its own step" : "is the note's loudness on its own step");
      if (c.at !== 0 && (cell.keepSlide !== undefined || cell.placedAt !== undefined)) bad(cw, "the keep-slide and placement marks go on the note's own step");
      if (Array.isArray(cell.effects)) cell.effects.forEach(function (fx, j) { if (isObject(fx) && fx.type === 'speed') bad(cw + '.effects[' + j + ']', "a speed is the block's tempo cell, not a note's"); });
      if (c.at === 0 && typeof n.note === 'number' && !hit) cell.note = n.note;
      if (!Object.keys(cell).length || (c.at === 0 && !hit && Object.keys(cell).length === 1)) { bad(cw, 'holds nothing'); return; }
      // A hit's own step is read as a note's (its drum is the note).
      if (c.at === 0 && hit) cell.note = 48;
      validateCell(cell, cw, rows, cx.samples, cx.ornaments, bad, cx.moves, false);
    });
  }

  function validateParts(parts, w, rows, bad, cx) {
    cx = cx || { samples: 0, ornaments: 0, moves: 0 };
    if (!isObject(parts)) { bad(w, 'must be an object'); return; }
    Object.keys(parts).forEach(function (name) {
      var pw = w + '.' + name;
      if (PART_NAMES.indexOf(name) === -1 && name !== COUNTER) { bad(pw, 'there is no such part'); return; }
      var list = parts[name];
      if (!Array.isArray(list)) { bad(pw, 'must be a list'); return; }
      list.forEach(function (n, i) {
        var nw = pw + '[' + i + ']';
        if (!isObject(n)) { bad(nw, 'must be an object'); return; }
        if (!isInt(n.row, 0, rows - 1)) bad(nw + '.row', 'must be a step of the block');
        if (name === COUNTER) {
          Object.keys(n).forEach(function (key) { if (COUNTER_FIELDS.indexOf(key) === -1) bad(nw, 'unknown field ' + key); });
          if (!isInt(n.note, NOTE_MIN, NOTE_MAX)) bad(nw + '.note', 'must be ' + NOTE_MIN + ' to ' + NOTE_MAX);
          if (!isInt(n.length, 1, rows) || (isInt(n.row, 0, rows - 1) && n.row + n.length > rows)) bad(nw + '.length', 'must end inside the block');
          if (n.loudness !== undefined && !isInt(n.loudness, 0, 15)) bad(nw + '.loudness', 'must be 0 to 15');
          if (isInt(n.row, 0, rows - 1) && list.some(function (m, j) { return j < i && isObject(m) && isInt(m.row, 0, rows - 1) && m.row === n.row; })) bad(nw + '.row', 'another counter note starts on this step');
          if (n.cells !== undefined) validatePartCells(n, nw, name, rows, cx, bad);
          return;
        }
        if (name === 'drums') {
          Object.keys(n).forEach(function (key) { if (key !== 'row' && key !== 'drum' && key !== 'level' && key !== 'roll' && key !== 'sound' && key !== 'cells') bad(nw, 'unknown field ' + key); });
          // A hit may hold cells, as any note (D0k, 16 December 2026).
          if (n.cells !== undefined) validatePartCells(n, nw, name, rows, cx, bad);
          if (DRUMS.indexOf(n.drum) === -1) bad(nw + '.drum', 'there is no such drum');
          if (n.level !== undefined && !isInt(n.level, 1, 3)) bad(nw + '.level', 'must be 1 to 3');
          if (n.roll !== undefined && ROLL_HITS.indexOf(n.roll) === -1) bad(nw + '.roll', 'must be ' + ROLL_HITS.join(', ') + ' hits');
          return;
        }
        Object.keys(n).forEach(function (key) { if (PART_NOTE_FIELDS.indexOf(key) === -1) bad(nw, 'unknown field ' + key); });
        if (!isInt(n.note, NOTE_MIN, NOTE_MAX)) bad(nw + '.note', 'must be ' + NOTE_MIN + ' to ' + NOTE_MAX);
        if (!isInt(n.length, 1, rows) || (isInt(n.row, 0, rows - 1) && n.row + n.length > rows)) bad(nw + '.length', 'must end inside the block');
        if (n.loudness !== undefined && !isInt(n.loudness, 0, 15)) bad(nw + '.loudness', 'must be 0 to 15');
        if (n.fill !== undefined && n.fill !== true) bad(nw + '.fill', 'must be true when present');
        if (n.toneSlide !== undefined) toneSlideErrors(n.toneSlide).forEach(function (e) { bad(nw + '.toneSlide', e); });
        // One effect a note, as in a tracker (scene-features spec 2); a
        // chord has no one note to glide to.
        if (n.portamento !== undefined) {
          portamentoErrors(n.portamento).forEach(function (e) { bad(nw + '.portamento', e); });
          if (n.toneSlide !== undefined) bad(nw + '.portamento', 'may not be held with a tone slide: one effect a note');
          if (name === 'chords') bad(nw + '.portamento', 'is for a Tune or Bass note: a chord has no one note to glide to');
        }
        if (NOTE_EFFECTS.some(function (k) { return n[k] !== undefined; }) || n.baseNoise !== undefined) sceneNoteErrors(n).forEach(function (e) {
          if (!(e.field === 'portamento' && n.toneSlide !== undefined && n.portamento !== undefined && NOTE_EFFECTS.filter(function (k) { return n[k] !== undefined; }).length === 2)) bad(nw + '.' + e.field, e.why);
        });
        if (n.move !== undefined) core.ownMoveErrors(n.move).forEach(function (e) { bad(nw + '.move' + e.at, e.why); });
        if (n.cells !== undefined) validatePartCells(n, nw, name, rows, cx, bad);
        if (n.moves !== undefined) {
          if (!isObject(n.moves)) bad(nw + '.moves', 'must be an object');
          else {
            Object.keys(n.moves).forEach(function (key) {
              if (MOVES.indexOf(key) === -1) bad(nw + '.moves', 'there is no movement ' + key);
              else if (typeof n.moves[key] !== 'boolean') bad(nw + '.moves.' + key, 'must be true or false');
            });
          }
        }
      });
    });
  }

  // A block's chord track (Simple slice 4b): [{ bar, root, quality }], one
  // chord a bar of the block, `root` the chord's home note as a pitch class
  // (C = 0 to B = 11), `quality` its kind: major, minor, or a seventh chord
  // (D0k, 7 December 2026): seventh (7), majorSeventh (maj7), minorSeventh (m7).
  var CHORD_FIELDS = ['bar', 'half', 'root', 'quality'];
  var CHORD_QUALITIES = Object.freeze(['major', 'minor', 'seventh', 'majorSeventh', 'minorSeventh']);
  // Each kind's notes as semitones up from its root: the three-note chord,
  // and a seventh chord's fourth note 10 or 11 semitones up.
  var CHORD_SHAPES = {
    major: [0, 4, 7], minor: [0, 3, 7],
    seventh: [0, 4, 7, 10], majorSeventh: [0, 4, 7, 11], minorSeventh: [0, 3, 7, 10]
  };
  // Every kind a chord may be (EDT-028, 13 December 2026): the five above and
  // ten more, none of more than four notes so the one channel the Chords play
  // on can turn through them quickly (planner.js chordPart). A ninth chord
  // leaves out its fifth, the usual voicing; a power chord is root and fifth.
  var MORE_SHAPES = {
    suspendedSecond: [0, 2, 7], suspendedFourth: [0, 5, 7], diminished: [0, 3, 6], augmented: [0, 4, 8],
    sixth: [0, 4, 7, 9], minorSixth: [0, 3, 7, 9], ninth: [0, 4, 10, 14], addNinth: [0, 4, 7, 14],
    power: [0, 7], minorNinth: [0, 3, 10, 14]
  };
  Object.keys(MORE_SHAPES).forEach(function (k) { CHORD_SHAPES[k] = MORE_SHAPES[k]; });
  var CHORD_KINDS = Object.freeze(CHORD_QUALITIES.concat(Object.keys(MORE_SHAPES)));
  function chordShape(quality) { return has(CHORD_SHAPES, quality) ? CHORD_SHAPES[quality].slice() : null; }
  function validateChords(list, w, rows, song, bad) {
    if (!Array.isArray(list)) { bad(w, 'must be a list'); return; }
    var perBar = (isInt(song.rowsPerBeat, 1, 256) ? song.rowsPerBeat : 4) * (isObject(song.timeSignature) && isInt(song.timeSignature.beats, 1, 64) ? song.timeSignature.beats : 4);
    var bars = Math.max(1, Math.ceil(rows / perBar));
    var seen = {};
    list.forEach(function (c, i) {
      var cw = w + '[' + i + ']';
      if (!isObject(c)) { bad(cw, 'must be { bar, root, quality }'); return; }
      Object.keys(c).forEach(function (key) { if (CHORD_FIELDS.indexOf(key) === -1) bad(cw, 'unknown field ' + key); });
      if (c.half !== undefined && c.half !== 1) bad(cw + '.half', 'must be 1 (the second half of a split bar) or left out');
      var slotKey = c.bar + ':' + (c.half === 1 ? 1 : 0);
      if (!isInt(c.bar, 0, bars - 1)) bad(cw + '.bar', 'must be a bar of the block');
      else if (has(seen, slotKey)) bad(cw + '.bar', 'has a chord already');
      else seen[slotKey] = true;
      if (!isInt(c.root, 0, 11)) bad(cw + '.root', 'must be 0 to 11');
      if (CHORD_KINDS.indexOf(c.quality) === -1) bad(cw + '.quality', 'must be ' + CHORD_KINDS.slice(0, -1).join(', ') + ' or ' + CHORD_KINDS[CHORD_KINDS.length - 1]);
    });
    list.forEach(function (c, i) {
      if (isObject(c) && c.half === 1 && !has(seen, c.bar + ':0')) bad(w + '[' + i + '].half', 'the first half of a split bar needs its own chord');
    });
  }

  // The form of a cell's `sound`: { id } (a sound of the song's one id
  // space, core.songSoundOf: a sound of its palette or a drum of its kit;
  // FMT-033), with lite: true for its Lite version (core.cellSoundOf).
  // -> why not, or null
  function cellSoundFormError(ref) {
    var form = 'must be { id }, with lite: true for its Lite version';
    // An instrument's own sound in the list is named by the number of its id alone (FMT-033).
    if (typeof ref === 'number') return isInt(ref, 1, Number.MAX_SAFE_INTEGER) ? null : 'a number names an instrument\'s own sound by its id: a whole number from 1';
    if (!isObject(ref) || Object.keys(ref).some(function (k) { return k !== 'id' && k !== 'lite'; })) return form;
    if (typeof ref.id !== 'string' || !ref.id) return 'id must name a sound of the song';
    if (ref.lite !== undefined && ref.lite !== true) return 'lite must be true, or left out';
    if (ref.lite !== undefined && DRUMS.indexOf(ref.id) !== -1) return 'a drum has no Lite version';
    return null;
  }
  // The form of a cell's `hit` (layout 14): { id } (a drum of the song's
  // one id space: a kit drum or a drum of its palette), with level 1 soft,
  // 2 normal (left out) or 3 strong as a drum grid's hit holds it, whole:
  // true (the whole drum over a held note), carryOn: true (the note
  // carries on under the drum) and roll: 2, 3 or 4 (ROLL_HITS, FMT-035:
  // that many quick hits in the step, core.rollFrames). -> why not, or null
  function cellHitFormError(ref) {
    var form = 'must be { id }, with level, whole, carryOn and roll';
    if (!isObject(ref) || Object.keys(ref).some(function (k) { return ['id', 'level', 'whole', 'carryOn', 'roll'].indexOf(k) === -1; })) return form;
    if (typeof ref.id !== 'string' || !ref.id) return 'id must name a drum of the song';
    if (ref.level !== undefined && !isInt(ref.level, 1, 3)) return 'level must be 1, 2 or 3';
    if (ref.whole !== undefined && ref.whole !== true) return 'whole must be true, or left out';
    if (ref.carryOn !== undefined && ref.carryOn !== true) return 'carryOn must be true, or left out';
    if (ref.roll !== undefined && ROLL_HITS.indexOf(ref.roll) === -1) return 'roll must be ' + ROLL_HITS.join(', ') + ' hits, or left out';
    return null;
  }
  // soundCheck: for a cell naming a song sound (`sound`) or holding a drum's
  // turn (`hit`) (layout 14), a function (cell, field) -> why it cannot, or
  // null (the song's own check); false where no cell may hold one (a part
  // note's own cells, which hold no `delay` either); left out, its form
  // alone is checked.
  function validateCell(cell, w, rows, sampleCount, ornamentCount, bad, moveCount, soundCheck) {
    if (!isObject(cell)) { bad(w, 'must be null or a cell'); return; }
    var keys = Object.keys(cell);
    if (keys.length === 0) bad(w, 'an empty row is null, not {}');
    keys.forEach(function (key) { if (CELL_FIELDS.indexOf(key) === -1) bad(w, 'unknown field ' + key); });
    if (cell.delay !== undefined) {
      if (soundCheck === false) bad(w + '.delay', 'a part note\'s cells start on their steps');
      else if (!isInt(cell.delay, 1, DELAY_MAX)) bad(w + '.delay', 'must be 1 to ' + DELAY_MAX + ' frames');
    }
    if (cell.hit !== undefined) {
      if (soundCheck === false) bad(w + '.hit', 'a part note\'s cells take no drum\'s turn');
      else {
        // A drum's turn goes before any note (one naming a sound, or one an
        // instrument plays, with everything an instrument note holds), a
        // note-off, or the note the column holds. Beside no note, nothing
        // the cell machine plays.
        if (typeof cell.note !== 'number' && cell.sound === undefined) {
          SOUND_DECIDES.forEach(function (k) { if (k !== 'keepSlide' && NOTE_OWNS.indexOf(k) === -1 && cell[k] !== undefined) bad(w + '.' + k, 'is played as cells: not written beside a drum\'s turn'); });
          if (Array.isArray(cell.effects) && cell.effects.some(function (fx) { return !isObject(fx) || fx.type !== 'speed'; })) bad(w + '.effects', 'only a speed goes beside a drum\'s turn');
        }
        var hitWhy = typeof soundCheck === 'function' ? soundCheck(cell, 'hit') : cellHitFormError(cell.hit);
        if (hitWhy) bad(w + '.hit', hitWhy);
      }
    }
    if (cell.sound !== undefined) {
      if (soundCheck === false) bad(w + '.sound', 'a part note names its sound as the note\'s own');
      else {
        // An instrument takes from the cell what a cell playing it holds (imports keep everything,
        // D0k, 20 December 2026): its buzz, ornament, base noise, the keep-slide mark, any effect, and
        // a change of instrument under a held note (named with no note). Not an instrument as well.
        var fromCell = typeof soundCheck === 'function' && soundCheck(cell, 'fromCell') === true;
        if (fromCell) {
          if (cell.note !== undefined && typeof cell.note !== 'number') bad(w + '.sound', 'goes with a note, or with none to change the instrument under the note held');
          if (cell.sample !== undefined) bad(w + '.sample', 'is named by the sound: not written beside it');
        } else {
          if (typeof cell.note !== 'number') bad(w + '.sound', 'goes with a note: the note plays in it');
          SOUND_DECIDES.forEach(function (k) { if (NOTE_OWNS.indexOf(k) === -1 && cell[k] !== undefined) bad(w + '.' + k, 'is the sound\'s own: not written beside a sound'); });
          // A portamento (SND-028) is the glide from the note before on the column, played by the sound run.
          if (Array.isArray(cell.effects) && cell.effects.some(function (fx) { return !isObject(fx) || (fx.type !== 'speed' && fx.type !== 'portamento'); })) bad(w + '.effects', 'only a speed or a portamento goes beside a sound');
        }
        var why = typeof soundCheck === 'function' ? soundCheck(cell) : cellSoundFormError(cell.sound);
        if (why) bad(w + '.sound', why);
      }
    }
    if (cell.note !== undefined && !isNoteEnd(cell.note) && !isInt(cell.note, NOTE_MIN, NOTE_MAX)) {
      bad(w + '.note', 'must be a note number ' + NOTE_MIN + ' to ' + NOTE_MAX + ', "off" or "release"');
    }
    // A release's own fade (FMT-036), one of the two, only on a release; a
    // part note ends by its length, so its own cells hold no release.
    if (cell.note === 'release' && soundCheck === false) bad(w + '.note', 'a part note ends by its length, not by a release');
    if (cell.release !== undefined && (cell.note !== 'release' || !isInt(cell.release, 1, 15))) bad(w + '.release', 'must be 1 to 15 frames a step, on a release');
    if (cell.releaseFrames !== undefined && (cell.note !== 'release' || !isInt(cell.releaseFrames, 1, 65535))) bad(w + '.releaseFrames', 'must be 1 to 65535 frames, on a release');
    if (cell.release !== undefined && cell.releaseFrames !== undefined) bad(w + '.release', 'a release has its own step or its own length, not both');
    // sampleCount: how many instruments (ids are places), or a function
    // saying whether an id names one (the song's own check, FMT-033).
    var hasSample = typeof sampleCount === 'function' ? sampleCount : function (n) { return isInt(n, 0, sampleCount - 1); };
    if (cell.sample !== undefined && !hasSample(cell.sample)) bad(w + '.sample', 'there is no sample ' + cell.sample);
    if (cell.ornament !== undefined && !isInt(cell.ornament, 0, ornamentCount - 1)) bad(w + '.ornament', 'there is no ornament ' + cell.ornament);
    if (cell.volume !== undefined && !isInt(cell.volume, 1, 15)) bad(w + '.volume', 'must be 1 to 15');
    if (cell.noise !== undefined && !isInt(cell.noise, 0, 31)) bad(w + '.noise', 'must be 0 to 31');
    if (cell.placedAt !== undefined && !isInt(cell.placedAt, 0, rows - 1)) bad(w + '.placedAt', 'must be a row of the pattern');
    if (cell.keepSlide !== undefined && (cell.keepSlide !== true || typeof cell.note !== 'number')) bad(w + '.keepSlide', 'must be true on a note, or left out');
    if (cell.envelope !== undefined && cell.envelope !== 'off') {
      var e = cell.envelope;
      if (!isObject(e) || !isInt(e.shape, 1, 14) || !isInt(e.period, 0, 65535) ||
          (e.follow !== undefined && !isInt(e.follow, -4, 4))) {
        bad(w + '.envelope', 'must be { shape: 1 to 14, period: 0 to 65535, follow: -4 to 4 (optional) } or "off"');
      }
    }
    if (cell.effects !== undefined) {
      if (!Array.isArray(cell.effects) || cell.effects.length === 0) { bad(w + '.effects', 'must be a list with at least one effect'); return; }
      cell.effects.forEach(function (fx, i) {
        var fw = w + '.effects[' + i + ']';
        var ranges = isObject(fx) && has(EFFECT_RANGES, fx.type) ? EFFECT_RANGES[fx.type] : null;
        if (!ranges) { bad(fw, 'unknown effect'); return; }
        Object.keys(ranges).forEach(function (f) {
          var range = ranges[f];
          if (!isInt(fx[f], range[0], range[1])) bad(fw + '.' + f, 'must be a whole number, ' + range[0] + ' to ' + range[1]);
        });
        // A speed effect may carry a tempo instead (true tempo, EDT-020):
        // bpm, beats a minute; frames is then its first speed.
        if (fx.type === 'speed' && fx.bpm !== undefined && !isTempo(fx.bpm)) bad(fw + '.bpm', TEMPO_RULE);
        // With a tempo, at: the speed of its run the step takes (0 to 63,
        // 0 when left out), where the tempo is put back mid-run at the loop
        // (compact-player-spec.md 17.1 rule 3).
        if (fx.type === 'speed' && fx.at !== undefined && (fx.bpm === undefined || !isInt(fx.at, 0, 63))) bad(fw + '.at', 'must be a whole number, 0 to 63, with a tempo');
        // A move effect names a move of the song's Moves list (EDT-021).
        if ((fx.type === 'move' || fx.type === 'buzzMove') && isInt(fx.move, 1, 255) && fx.move > moveCount) bad(fw + '.move', 'there is no move ' + fx.move);
        Object.keys(fx).forEach(function (key) {
          if (key !== 'type' && !has(ranges, key) && !(fx.type === 'speed' && (key === 'bpm' || key === 'at'))) bad(fw, 'unknown field ' + key);
        });
      });
    }
  }

  // What in a song stops it being saved as PT3, found where it is (EXP-012,
  // EDT-005; the live check, and the one check the exporter and
  // Pro's marks share). Each finding is
  //   { id, kind, scope, block?, row?, channel?, sound?, values, sentence? }
  // scope: 'song', 'block' (block = the pattern's index), 'cell' (block,
  // row, channel) or 'sound' (sound = the sample's or ornament's index, with
  // what = 'sample' or 'ornament').
  // kind: 'written' is something the app's own ways hold that PT3's cells
  // do not (Simple parts, extra columns, moves, lane sounds, cells naming a song sound): the song is
  // not written cell for cell, and the fitter decides from its frames
  // whether PT3 holds it (EXP-012, 17 December 2026), so these never stop a
  // song on their own and are not marked; 'limit' is a number or range
  // PT3's file cannot hold as written. sentence is the plain sentence of
  // pt3Compatibility, where it has one. The song must be valid; an invalid
  // song is one 'song' finding.
  // What the exporter can still fit exactly (a song's frames that need
  // more samples than PT3 holds once shared) is found by the fitter at
  // save time, not here.
  function pt3Findings(song) {
    var check = validateSong(song);
    if (!check.ok) return [{ id: 'invalid', kind: 'limit', scope: 'song', values: {}, sentence: 'The song is not valid: ' + check.errors[0] }];
    var out = [];
    var t = song.target;
    var add = function (id, kind, scope, where, values, sentence) {
      var f = { id: id, kind: kind, scope: scope, values: values || {} };
      Object.keys(where || {}).forEach(function (k) { f[k] = where[k]; });
      if (sentence !== undefined) f.sentence = sentence;
      out.push(f);
    };

    if (t.chips !== PT3.chips) add('chips', 'limit', 'song', null, { n: t.chips }, 'PT3 holds one chip; this song uses ' + t.chips + ' chips.');
    if (t.rate !== PT3.rate) add('rate', 'limit', 'song', null, { n: t.rate }, 'PT3 has no field for the player rate and is always 50 a second; this song has a rate of ' + t.rate + '.');
    if (song.parts && song.parts.length > 0) add('virtual-parts', 'limit', 'song', null, { n: song.parts.length }, 'PT3 has three channels and no virtual parts; the parts must be flattened to three channels first.');
    if (song.speed < PT3.speedMin || song.speed > PT3.speedMax) add('speed', 'limit', 'song', null, { n: song.speed }, 'PT3 speed is 1 to 255.');
    if (song.patterns.length > PT3.patterns) add('patterns', 'limit', 'song', null, { n: song.patterns.length, max: PT3.patterns }, 'PT3 holds ' + PT3.patterns + ' patterns; this song has ' + song.patterns.length + '.');
    if (song.positions.length > PT3.positions) add('positions', 'limit', 'song', null, { n: song.positions.length, max: PT3.positions }, 'PT3 holds ' + PT3.positions + ' positions; this song has ' + song.positions.length + '.');
    if (song.samples.length > PT3.samples) add('samples', 'limit', 'song', null, { n: song.samples.length, max: PT3.samples }, 'PT3 holds ' + PT3.samples + ' samples; this song has ' + song.samples.length + '.');
    if (song.ornaments.length > PT3.ornaments) add('ornaments', 'limit', 'song', null, { n: song.ornaments.length - 1, max: PT3.ornaments - 1 }, 'PT3 holds ' + (PT3.ornaments - 1) + ' ornaments besides the empty one; this song has ' + (song.ornaments.length - 1) + '.');

    song.samples.forEach(function (smp, i) {
      var where = { sound: i, what: 'sample' };
      // A lane sound goes to PT3 only as a table sound playing every frame
      // the same (SND-027, EXP-012).
      if (core.isLaneSound(smp)) {
        add('lane', 'written', 'sound', where, {});
        if (!core.instrumentForm.linesOf(smp)) { add('lane-unfit', 'limit', 'sound', where, {}, 'Sample ' + i + ' is a lane sound no PT3 sample plays exactly.'); return; }
      }
      var lines = core.instrumentForm.linesOf(smp);
      var frames = (lines || core.instrumentForm.tableLines(smp)).frames;
      if (frames.length > PT3.sampleLength) add('sample-length', 'limit', 'sound', where, { n: frames.length, max: PT3.sampleLength }, 'Sample ' + i + ' has ' + frames.length + ' frames; PT3 holds ' + PT3.sampleLength + '.');
    });
    // Vibrato, buzz vibrato, note and buzz moves (EDT-021, EXP-012): at the
    // cell that starts one, else (a move kept on a part's sound) the song.
    var moved = false;
    song.patterns.forEach(function (p, pi) {
      core.songChips.forEachCells(p, function (list, at, ci) {
        (list || []).forEach(function (cell, row) {
          if (cell && Array.isArray(cell.effects) && cell.effects.some(function (e) { return !!e && core.MOVE_EFFECTS[e.type] !== undefined; })) {
            moved = true;
            add('move', 'limit', 'cell', { block: pi, row: row, channel: ci }, {});
          }
        });
      });
    });
    if (!moved && core.partsUseMoves(song)) { add('move', 'limit', 'song', null, {}); }
    song.ornaments.forEach(function (orn, i) {
      if (orn.steps.length > PT3.ornamentLength) add('ornament-length', 'limit', 'sound', { sound: i, what: 'ornament' }, { n: orn.steps.length, max: PT3.ornamentLength }, 'Ornament ' + i + ' has ' + orn.steps.length + ' steps; PT3 holds ' + PT3.ornamentLength + '.');
    });

    song.patterns.forEach(function (p, pi) {
      if (p.rows > PT3.rows) add('pattern-rows', 'limit', 'block', { block: pi }, { n: p.rows, max: PT3.rows });
      // Simple's parts (the Tune, Chords, Bass, drums, the counter line and
      // the rest) are the app's own way of writing; extra columns and the
      // virtual channel too.
      if (core.hasPartNotes && core.hasPartNotes(p)) add('parts', 'written', 'block', { block: pi }, { parts: Object.keys(p.parts).filter(function (k) { return Array.isArray(p.parts[k]) && p.parts[k].length > 0; }) });
      if ((core.patternHasVirtualNotes && core.patternHasVirtualNotes(p)) || (core.patternHasColumnNotes && core.patternHasColumnNotes(song, p))) add('columns', 'written', 'block', { block: pi }, {});
      // Cells naming a song sound (layout 14): played as the planner plays the sound.
      if (core.patternHasSoundCells && core.patternHasSoundCells(p, song)) add('sounds', 'written', 'block', { block: pi }, {});
      core.songChips.forEachCells(p, function (ch, at, ci) {
        ch.forEach(function (cell, row) {
          if (!cell) return;
          var where = { block: pi, row: row, channel: ci };
          // Only below: PT3's highest note is the model's highest too.
          if (typeof cell.note === 'number' && cell.note < PT3.noteMin) add('note-low', 'limit', 'cell', where, { note: cell.note });
          if (typeof cell.note === 'number' && cell.note > PT3.noteMax) add('note-high', 'limit', 'cell', where, { note: cell.note });
          (cell.effects || []).forEach(function (fx) {
            var bad = false;
            if (fx.type === 'slide' || fx.type === 'envelopeSlide') bad = fx.delay < 0 || fx.delay > 255 || fx.step < -32768 || fx.step > 32767;
            else if (fx.type === 'portamento') bad = fx.delay < 0 || fx.delay > 255 || Math.abs(fx.step) > 32767;
            else if (fx.type === 'samplePosition') bad = fx.line < 0 || fx.line > 255;
            else if (fx.type === 'ornamentPosition') bad = fx.step < 0 || fx.step > 255;
            else if (fx.type === 'onOff') bad = fx.on < 0 || fx.on > 255 || fx.off < 0 || fx.off > 255;
            else if (fx.type === 'speed') bad = fx.frames < 1 || fx.frames > 255;
            if (bad) add('effect-value', 'limit', 'cell', where, { effect: fx.type });
          });
        });
      });
    });
    // The virtual channel's notes belong to no block.
    if (core.hasVirtualNotes && core.hasVirtualNotes(song) && !out.some(function (f) { return f.id === 'columns'; })) add('columns', 'written', 'song', null, {});
    return out;
  }
  // Says what in a song the PT3 format cannot hold (EDT-005).
  // Returns { compatible, issues }: issues are plain sentences. The song must
  // already be valid; an invalid song is reported as not compatible.
  // The numbers and ranges PT3's file holds, from pt3Findings.
  function pt3Compatibility(song) {
    var found = pt3Findings(song).filter(function (f) { return f.sentence !== undefined || f.id === 'move' || f.id === 'pattern-rows' || f.id === 'note-low'; });
    var issues = [];
    var long = 0;
    var low = 0;
    var movesSaid = false;
    found.forEach(function (f) {
      if (f.id === 'pattern-rows') long += 1;
      else if (f.id === 'note-low') low += 1;
      else if (f.id === 'move') {
        if (!movesSaid) { movesSaid = true; issues.push('PT3 cannot hold vibrato or moves on the note or the buzz.'); }
      } else issues.push(f.sentence);
    });
    if (long) issues.push(long + ' pattern(s) are longer than ' + PT3.rows + ' rows, the most PT3 holds.');
    if (low) issues.push(low + ' note(s) are below C-1, the lowest note PT3 holds.');
    return { compatible: issues.length === 0, issues: issues };
  }

  // Whether Save as PT3 is offered (EXP-012, D0k, 17 December 2026): read
  // from the fit, whichever view wrote the song. `fit` is what the PT3
  // writer gave for the song (formats.exportPT3 / exportPT3Steps): a file
  // that plays every frame exactly is offered; otherwise PT3 is not
  // offered, XAY is the default, and the reasons are the fit's own
  // ({ id: 'reason.samples' | 'reason.length' | 'reason.sample-length' |
  // 'reason.between-lines' | 'reason.showcase' | 'limit.chips' | ..., values }).
  // Tuning that comes only from PT3's note tables does not stop the offer:
  // it is reported in cents, with the warning where a note held 2 frames
  // or more is more than 50 cents away (pt3-spec.md 16.4 step 3).
  // -> { offered, reasons, tuning: null | { cents, warn, far, farCents } }
  // where offered is null while no fit is given (it is still to be made).
  function pt3Offer(fit) {
    if (!fit || fit.pending) return { offered: null, reasons: [], tuning: null };
    if (!fit.ok) return { offered: false, reasons: (fit.reasons || []).slice(), tuning: null };
    var t = fit.tuning;
    var tuning = null;
    if (t) {
      var cents = typeof t.playedCents === 'number' ? t.playedCents : t.largestCents;
      var far = (t.far || []).slice();
      tuning = { cents: cents || 0, warn: far.length > 0, far: far, farCents: t.farCents || 0 };
    }
    return { offered: true, reasons: [], tuning: tuning };
  }


  // The live check for Pro's "Keep this song PT3-compatible"
  // EXP-012): the limits PT3's cells cannot hold as written, grouped by
  // where they are, so a screen can mark a cell, a block or a sound.
  //   { ok, offered, reasons, findings, song: [...], blocks: { pi: [...] },
  //     cells: { 'pi:channel:row': [...] }, sounds: { 'sample:i' | 'ornament:i': [...] } }
  // Each finding carries words: the string id of its plain-words reason,
  // 'pt3.mark.' + id, with its values ({n}, {max}, {note}).
  // ok: nothing found. Cheap: one pass over the song, no fitting. Whether
  // PT3 is offered is the fit's answer (pt3Offer): given `fit`, offered and
  // reasons are its; without it, offered is null (not yet known).
  // What the app's own ways write (parts, extra columns, moves, lane
  // sounds) is not marked: the fit decides from the frames (EXP-012).
  function pt3Marks(song, fit) {
    var found = pt3Findings(song).filter(function (f) { return f.kind !== 'written'; });
    var out = { ok: found.length === 0, offered: null, reasons: [], findings: found, song: [], blocks: {}, cells: {}, sounds: {} };
    var offer = pt3Offer(fit);
    out.offered = offer.offered;
    out.reasons = offer.reasons;
    found.forEach(function (f) {
      f.words = 'pt3.mark.' + f.id;
      if (f.scope === 'cell') (out.cells[f.block + ':' + f.channel + ':' + f.row] = out.cells[f.block + ':' + f.channel + ':' + f.row] || []).push(f);
      else if (f.scope === 'block') (out.blocks[f.block] = out.blocks[f.block] || []).push(f);
      else if (f.scope === 'sound') (out.sounds[f.what + ':' + f.sound] = out.sounds[f.what + ':' + f.sound] || []).push(f);
      else out.song.push(f);
    });
    return out;
  }

  core.SONG_FORMAT_VERSION = FORMAT_VERSION;
  // The song's detune in cents: 0 unless its machine tuning carries one.
  core.detuneOf = function (song) {
    var t = song && song.tuning;
    return t && t.kind === 'machine' && typeof t.detune === 'number' ? t.detune : 0;
  };
  core.isNoteEnd = isNoteEnd;
  core.noteEndFor = noteEndFor;
  core.noteEndAt = noteEndAt;
  core.NOTE_MIN = NOTE_MIN;
  core.NOTE_MAX = NOTE_MAX;
  core.PT3_LIMITS = PT3;
  core.SONG_LIMITS = SONG;
  core.EFFECT_RANGES = EFFECT_RANGES;
  core.DEFAULT_STEREO = DEFAULT_STEREO;
  core.DEFAULT_STEREO_WIDTH = DEFAULT_STEREO_WIDTH;
  core.PLANNER_WAYS = PLANNER_WAYS;
  core.PART_ORDER = PART_ORDER;
  core.plannerOrderError = orderError;
  core.plannerPartWaysError = partWaysError;
  core.PART_NAMES = PART_NAMES;
  core.COUNTER_PART = COUNTER;
  core.NOISE_ORDERS = NOISE_ORDERS;
  core.NOISE_RANKS = NOISE_RANKS;
  core.CHORD_QUALITIES = CHORD_QUALITIES;
  core.CHORD_KINDS = CHORD_KINDS;
  core.chordShape = chordShape;
  core.MELODIC_PARTS = MELODIC_PARTS;
  core.PART_MOVES = MOVES;
  core.ECHO_STEPS = ECHO_STEPS;
  core.PART_DRUMS = DRUMS;
  core.HIT_LOUDNESS = HIT_LOUDNESS;
  core.DRUM_ATTACK = DRUM_ATTACK;
  core.DRUM_TURN_RANK = DRUM_TURN_RANK;
  core.ROLL_HITS = ROLL_HITS;
  core.rollFrames = rollFrames;
  // True when any block of the song holds a drum roll.
  // Whether a song uses the scene's features of SND-028 job 1 that an app
  // from before them refuses: a part's own channel volume, or a tone slide
  // in period steps on a part's note or in a part's sound (its Lite version
  // and ranges included).
  core.hasSceneFeatures = function (song) {
    var slides = function (s) {
      return isObject(s) && (s.toneSlide !== undefined || s.volumeSlide !== undefined || s.toneOffsets !== undefined || s.noiseBuzzOffsets !== undefined || slides(s.lite) ||
        (Array.isArray(s.ranges) && s.ranges.some(function (r) { return isObject(r) && slides(r.sound); })));
    };
    if (song.partLoudness !== undefined) return true;
    var ps = core.partSoundsOf(song);
    if (MELODIC_PARTS.some(function (k) { return isObject(ps[k]) && slides(storedSettings(ps[k].sound)); })) return true;
    return (song.patterns || []).some(function (p) {
      return !!(p && p.parts) && MELODIC_PARTS.some(function (k) {
        return Array.isArray(p.parts[k]) && p.parts[k].some(function (n) { return n && (NOTE_EFFECTS.some(function (f) { return n[f] !== undefined; }) || n.baseNoise !== undefined); });
      });
    });
  };
  // The settings of a sound the song stores (its labels where it is the
  // written lane form, FMT-032); null where it cannot be read.
  function storedSettings(x) {
    if (!core.soundForm) return x;
    try { return core.soundForm.settingsOf(x); } catch { return null; }
  }
  // Every sound the song holds as the planner plays it: the parts' chosen
  // sounds (the counter line's included), their Lite versions and ranges.
  function songSounds(song) {
    var out = [];
    var take = function (s) {
      if (!isObject(s)) return;
      out.push(s);
      take(s.lite);
      if (Array.isArray(s.ranges)) s.ranges.forEach(function (r) { if (isObject(r)) take(r.sound); });
    };
    var ps = core.partSoundsOf(song);
    Object.keys(ps).forEach(function (k) { if (k !== 'drums' && isObject(ps[k])) take(storedSettings(ps[k].sound)); });
    return out;
  }
  // Whether a sound holds one of the ways of the one-shot-buzz spec (8.2):
  // a buzz shape outside 8, 10, 12, 13 and 14, restarts, the tone off under
  // the buzz, the free ratio, the "struck again" switch, or level only.
  var SHAPES_BEFORE = [8, 10, 12, 13, 14];
  core.soundHoldsBuzzWays = function (s) {
    if (!isObject(s)) return false;
    if (s.levelOnly !== undefined) return true;
    var b = s.buzz;
    return isObject(b) && (SHAPES_BEFORE.indexOf(b.shape) === -1 || b.restarts !== undefined || b.toneOff !== undefined ||
      b.free !== undefined || b.strikeAgain !== undefined);
  };
  core.hasBuzzWays = function (song) { return songSounds(song).some(core.soundHoldsBuzzWays); };
  // True when a cell of the song keeps the slide (scene-features spec 0.2).
  core.hasKeptSlides = function (song) {
    return (song.patterns || []).some(function (p) {
      return !!(p && p.channels) && core.songChips.someCells(p, function (list) {
        return Array.isArray(list) && list.some(function (c) { return !!c && c.keepSlide === true; });
      });
    });
  };
  // True when a hit of the song holds a roll: a drum part's hit, or a
  // cell's (FMT-035).
  core.hasRolls = function (song) {
    var rolled = function (c) { return !!c && isObject(c.hit) && c.hit.roll !== undefined; };
    return (song.patterns || []).some(function (p) {
      if (p && p.parts && Array.isArray(p.parts.drums) && p.parts.drums.some(function (h) { return h && h.roll !== undefined; })) return true;
      return !!(p && p.channels) && core.songChips.someCells(p, function (list) { return Array.isArray(list) && list.some(rolled); });
    });
  };
  // A song's stereo settings as the engine, the player and the sound
  // exporters take them: { stereo, stereoWidth }.
  core.stereoOf = function (song) {
    var t = song.target;
    return { stereo: t.stereo, stereoWidth: t.stereoWidth === undefined ? DEFAULT_STEREO_WIDTH : t.stereoWidth };
  };
  // How many times a second the song's player really runs (ENG-011): the
  // target machine's frame rate. target.rate is the kind of player, 50 for
  // one called once a frame, so a 100 player runs at twice the frame rate.
  core.rateOf = function (song) {
    return core.frameRate(song.target.machine) * song.target.rate / PT3.rate;
  };
  // Everything about a song that decides how its register frames sound, as
  // the offline renderer and the sound exporters take it. Live playback
  // uses the same values, so all three change together.
  core.soundOf = function (song) {
    var s = core.stereoOf(song);
    return {
      clock: song.target.clock, chipClocks: core.songChips.clocks(song), rate: core.rateOf(song), chipType: song.target.chipType.slice(),
      stereo: s.stereo, chipStereo: core.songChips.stereos(song), stereoWidth: s.stereoWidth, machine: song.target.machine
    };
  };
  // What is wrong with one cell on its own, as a list of sentences; empty
  // if nothing is. limits: { rows, samples, ornaments, moves }: how many rows
  // the pattern has and how many samples, ornaments and moves the song has; one left
  // out is not checked against. Never throws.
  core.cellErrors = function (cell, limits) {
    var l = limits || {};
    var many = function (n) { return isInt(n, 0, 65535) ? n : 65536; };
    var errors = [];
    if (cell === null) return errors;
    validateCell(cell, 'cell', many(l.rows), many(l.samples), many(l.ornaments), function (where, what) { errors.push(where + ': ' + what); }, many(l.moves));
    return errors;
  };

  // What is wrong with a part's sound as the planner takes it
  // (docs/02-architecture.md, "A part's sound"; docs/design/presets/
  // real-instruments.md 3), as a list of sentences; empty if nothing is.
  // `lite` is true for a sound's Lite version, which may not have a buzz;
  // `way` for a sound inside a range (`ranges`), which may not have ranges.
  // What is wrong with a song's copy of its kit ({ id, name, kit: { main,
  // drums } }) at the song's chip `clock`, as "where what" sentences: each
  // drum a known drum id, once, with its name, its planner role and its
  // sound: a drum in the one sound form, written, at that clock
  // (core.soundForm.storedDrumErrors; docs/04-file-formats.md, "A kit
  // drum"), 1 to 256 frames.
  function kitErrors(v, at, clock) {
    var out = [];
    var bad = function (where, what) { out.push(where + ' ' + what); };
    if (typeof v.id !== 'string' || !v.id) bad(at + '.id', 'must name a kit');
    if (typeof v.name !== 'string' || !v.name) bad(at + '.name', 'must be text');
    var kit = v.kit;
    if (!isObject(kit)) { bad(at + '.kit', 'must be a kit'); return out; }
    if (!Array.isArray(kit.main) || !kit.main.every(function (d) { return DRUMS.indexOf(d) !== -1; })) bad(at + '.kit.main', 'must list drums');
    if (!Array.isArray(kit.drums) || !kit.drums.length) { bad(at + '.kit.drums', 'must hold at least one drum'); return out; }
    var seen = {};
    kit.drums.forEach(function (d, i) {
      var w = at + '.kit.drums[' + i + ']';
      if (!isObject(d)) { bad(w, 'must be a drum'); return; }
      Object.keys(d).forEach(function (k) { if (['id', 'name', 'role', 'sound'].indexOf(k) === -1) bad(w + '.' + k, 'is not a field of a kit drum'); });
      if (DRUMS.indexOf(d.id) === -1 || seen[d.id]) bad(w + '.id', 'must be a drum, once');
      seen[d.id] = true;
      if (typeof d.name !== 'string' || !d.name) bad(w + '.name', 'must be text');
      if (typeof d.role !== 'string' || !d.role) bad(w + '.role', 'must name a role');
      core.soundForm.storedDrumErrors(d.sound, clock).forEach(function (e) { bad(w + '.sound', e); });
    });
    return out;
  }

  function soundErrors(s, lite, way) {
    var out = [];
    var bad = function (where, what) { out.push(where + ' ' + what); };
    var num = function (v) { return typeof v === 'number' && isFinite(v); };
    var ints = function (list, lo, hi) { return Array.isArray(list) && list.length > 0 && list.every(function (v) { return isInt(v, lo, hi); }); };
    if (!isObject(s)) return ['the sound must be an object'];
    if (typeof s.volume !== 'string' || s.volume.split('|').length > 2 || !/^[0-9A-Fa-f]+$/.test(s.volume.replace('|', ''))) bad('volume', 'must be hex digits, with at most one |');
    if (s.fade !== undefined && !isInt(s.fade, 0, 255)) bad('fade', 'must be 0 or more frames');
    // A move of its own on every note it plays (EDT-021, moves.js).
    if (s.move !== undefined) core.ownMoveErrors(s.move).forEach(function (e) { bad('move' + e.at, e.why); });
    if (s.vibrato !== undefined && (!isObject(s.vibrato) || !num(s.vibrato.cents) || !num(s.vibrato.hz) || !isInt(s.vibrato.from, 0, 1e6))) bad('vibrato', 'must have cents, hz and a from frame');
    if (s.noise !== undefined) {
      var n = s.noise;
      if (!isObject(n) || !isInt(n.period, 0, 31)) bad('noise', 'must have a period 0 to 31');
      else if (n.all !== true && !ints(n.frames, 0, 1e6)) bad('noise', 'must list its frames, or be on all of them');
    }
    // The tone off, as noise is on: on all frames or the frames listed (a
    // drum of hiss alone, taken from a song's sample).
    var framesOn = function (v) { return isObject(v) && (v.all === true || ints(v.frames, 0, 1e6)); };
    if (s.toneOff !== undefined && !framesOn(s.toneOff)) bad('toneOff', 'must list its frames, or be on all of them');
    // Level only (one-shot-buzz spec 3.2): on these frames no tone and no
    // hiss, the volume line's level held as a steady level.
    if (s.levelOnly !== undefined && !framesOn(s.levelOnly)) bad('levelOnly', 'must list its frames, or be on all of them');
    if (s.pitch !== undefined && !ints(s.pitch, -96, 96)) bad('pitch', 'must be semitones a frame');
    if (s.slide !== undefined && (!isObject(s.slide) || !num(s.slide.cents) || !isInt(s.slide.frames, 1, 1e4))) bad('slide', 'must have cents and frames');
    if (s.glide !== undefined && !isInt(s.glide, 1, 1e4)) bad('glide', 'must be frames');
    // The slide in period steps (SND-028): the sound's slide in cents or in
    // steps, not both (scene-features spec 2, "Steps against cents").
    if (s.toneSlide !== undefined) {
      toneSlideErrors(s.toneSlide).forEach(function (e) { bad('toneSlide', e); });
      if (s.slide !== undefined) bad('toneSlide', 'may not be held with a slide in cents: one or the other');
    }
    // A volume slide, accumulating pitch and noise or buzz offsets, one a
    // frame of the volume line (SND-028): checked in scene.js.
    if (s.volumeSlide !== undefined || s.toneOffsets !== undefined || s.noiseBuzzOffsets !== undefined) core.sceneSoundErrors(s, bad);
    if (s.arp !== undefined && (!isObject(s.arp) || !ints(s.arp.steps, -48, 48) || !isInt(s.arp.speed, 1, 255) || (s.arp.frames !== undefined && !isInt(s.arp.frames, 1, 1e6)))) bad('arp', 'must have steps and a speed');
    if (s.gate !== undefined && (!isObject(s.gate) || !isInt(s.gate.on, 1, 255) || !isInt(s.gate.off, 1, 255))) bad('gate', 'must have on and off frames');
    if (s.hz !== undefined && !(num(s.hz) && s.hz > 0)) bad('hz', 'must be a frequency');
    // Thicken's second layer, when the part is marked (SND-019): cents above the part.
    if (s.thicken !== undefined && (!isObject(s.thicken) || !isInt(s.thicken.cents, 1, 50))) bad('thicken', 'must have cents, 1 to 50');
    if (s.buzz !== undefined) {
      var b = s.buzz;
      if (lite) bad('lite', 'may not have a buzz: a Lite version is tone only');
      else if (!isObject(b) || !isInt(b.shape, 0, 15)) bad('buzz', 'must have a shape: 0 to 15');
      else {
        // The buzz that plays once (one-shot-buzz spec 2.3): its length in
        // seconds, and nothing about a repeating pitch or a cycle's end. A
        // code 13 sound keeps what it could hold before (2.6).
        if (core.isOneShotShape(b.shape) && b.shape !== 13) {
          if (b.seconds === undefined) bad('buzz.seconds', 'is needed: a buzz that plays once lasts a length in seconds');
          ['ratio', 'detune', 'sweep', 'drift', 'gate', 'gateSweep', 'atNote', 'endLow'].forEach(function (k) {
            if (b[k] !== undefined) bad('buzz.' + k, 'is not for a buzz that plays once');
          });
        }
        ['strikeAgain', 'free', 'restartEvery'].forEach(function (k) { if (b[k] !== undefined && typeof b[k] !== 'boolean') bad('buzz.' + k, 'must be true or false'); });
        if (b.toneOff !== undefined && !framesOn(b.toneOff)) bad('buzz.toneOff', 'must list its frames, or be on all of them');
        // The buzz started again partway (5.2): rising frames inside from and
        // until, each with an optional shape; not with restartEvery.
        if (b.restarts !== undefined) {
          var rs = b.restarts;
          if (!Array.isArray(rs) || !rs.length) bad('buzz.restarts', 'must list at least one frame');
          else {
            rs.forEach(function (x, i) {
              var at = 'buzz.restarts[' + i + ']';
              if (!isObject(x) || !isInt(x.at, 0, 1e6)) { bad(at, 'must have a frame'); return; }
              if (i > 0 && isObject(rs[i - 1]) && !(x.at > rs[i - 1].at)) bad(at, 'must come after the one before it');
              if (x.at < (isInt(b.from, 0, 1e6) ? b.from : 0) || (isInt(b.until, 0, 1e6) && x.at >= b.until)) bad(at, 'must be inside the buzz');
              if (x.shape !== undefined && !isInt(x.shape, 0, 15)) bad(at + '.shape', 'must be 0 to 15');
              else if (x.shape !== undefined && core.isOneShotShape(x.shape) && b.seconds === undefined) bad(at + '.shape', 'needs the sound to have seconds');
            });
            if (b.restartEvery === true) bad('buzz.restarts', 'may not be held with restartEvery: one or the other');
          }
        }
        if (b.ratio !== undefined && !(num(b.ratio) && b.ratio > 0)) bad('buzz.ratio', 'must be more than 0');
        ['detune', 'toneDetune'].forEach(function (k) { if (b[k] !== undefined && !isInt(b[k], -255, 255)) bad('buzz.' + k, 'must be whole periods'); });
        ['from', 'until'].forEach(function (k) { if (b[k] !== undefined && !isInt(b[k], 0, 1e6)) bad('buzz.' + k, 'must be a frame'); });
        if (b.seconds !== undefined && !(num(b.seconds) && b.seconds > 0)) bad('buzz.seconds', 'must be more than 0');
        if (b.sweep !== undefined && !num(b.sweep)) bad('buzz.sweep', 'must be a number');
        if (b.drift !== undefined && (!isObject(b.drift) || !isInt(b.drift.by, -255, 255) || !isInt(b.drift.every, 1, 1e4))) bad('buzz.drift', 'must have by and every');
        // The buzz ends at the low point of its wave (the planner's lowEnd; D0k, 9 December 2026).
        if (b.endLow !== undefined && typeof b.endLow !== 'boolean') bad('buzz.endLow', 'must be true or false');
        // The formant gate (core.gateTone): the buzz at the note, the tone a
        // whole number of times faster near `gate` Hz, sweeping at most
        // `gateSweep` Hz.
        if (b.gate !== undefined) {
          if (!(num(b.gate) && b.gate > 0)) bad('buzz.gate', 'must be a frequency');
          if (b.ratio !== undefined && b.ratio !== 1) bad('buzz.gate', 'needs the buzz at the note (ratio 1)');
          if (b.seconds !== undefined) bad('buzz.gate', 'needs a buzz that follows the note, not one set in seconds');
        }
        if (b.gateSweep !== undefined && (b.gate === undefined || !(num(b.gateSweep) && b.gateSweep > 0))) bad('buzz.gateSweep', 'must be more than 0 Hz, with a gate');
        if (!isObject(s.lite)) bad('lite', 'is missing: a buzz sound needs its Lite version');
      }
    }
    if (s.lite !== undefined && !lite) {
      if (isObject(s.lite)) soundErrors(s.lite, true).forEach(function (e) { out.push('lite.' + e); });
      else bad('lite', 'must be a sound');
    }
    // Ways by range: from each `from` note up, `sound` plays instead (one
    // sound, one name). Rising notes; a way and a Lite version have none.
    if (s.ranges !== undefined) {
      if (lite) bad('lite', 'may not have ranges');
      else if (way) bad('ranges', 'may not be inside a range');
      else if (!Array.isArray(s.ranges) || !s.ranges.length) bad('ranges', 'must list at least one range');
      else {
        s.ranges.forEach(function (r, i) {
          var at = 'ranges[' + i + ']';
          if (!isObject(r) || !isInt(r.from, 0, 127)) { bad(at, 'must have a from note 0 to 127'); return; }
          if (i > 0 && isObject(s.ranges[i - 1]) && !(r.from > s.ranges[i - 1].from)) bad(at, 'must start above the range before it');
          if (!isObject(r.sound)) { bad(at, 'must have a sound'); return; }
          soundErrors(r.sound, false, true).forEach(function (e) { out.push(at + '.sound.' + e); });
        });
      }
    }
    return out;
  }
  core.soundErrors = function (s) { return soundErrors(s, false); };

  // Whether a buzz sound's Lite version is heard on every frame its buzz
  // plays: some level, and the tone on or the noise on. Only such a Lite
  // version stands in for a buzz that cannot be tuned (core.BUZZ_TUNING_CENTS);
  // a sound whose Lite version falls silent there (a drum's, as a song's
  // sample makes it) keeps its buzz at any tuning. Looked at over the Lite
  // version's levels and one turn of its loop, and at least the first
  // LITE_LOOK frames, where a sound taken from a song lists its noise and
  // tone frames. -> false for a sound with no buzz or no Lite version.
  var LITE_LOOK = 50;
  function liteCoversBuzz(s) {
    if (!isObject(s) || !isObject(s.buzz) || !isObject(s.lite) || typeof s.lite.volume !== 'string') return false;
    var l = s.lite;
    var levels = l.volume.replace('|', '').split('').map(function (c) { return parseInt(c, 16); });
    var loop = l.volume.indexOf('|');
    var span = loop < 0 ? 1 : levels.length - loop;
    var from = s.buzz.from || 0;
    var end = from + Math.max(levels.length, LITE_LOOK) + span;
    if (s.buzz.until !== undefined) end = Math.min(end, s.buzz.until);
    var on = function (x, a) { return !!x && (x.all === true || (Array.isArray(x.frames) && x.frames.indexOf(a) !== -1)); };
    for (var a = from; a < end; a++) {
      var level = a < levels.length ? levels[a] : loop < 0 ? levels[levels.length - 1] : levels[loop + (a - loop) % span];
      if (!(level > 0) || (on(l.toneOff, a) && !on(l.noise, a))) return false;
    }
    return true;
  }
  core.liteCoversBuzz = liteCoversBuzz;

  // True where position i starts a block of the song's blocks: the first, a change of pattern, or a
  // place marked in song.blockStarts.
  core.isBlockStart = function (song, i) {
    if (i === 0) return true;
    if (song.positions[i] !== song.positions[i - 1]) return true;
    return Array.isArray(song.blockStarts) && song.blockStarts.indexOf(i) !== -1;
  };
  // Positions put in after position `after` (by > 0) or taken out there (by < 0): the marks move with them.
  core.shiftBlockStarts = function (song, after, by) {
    if (!Array.isArray(song.blockStarts)) return;
    song.blockStarts = song.blockStarts.map(function (p) { return p > after ? p + by : p; }).filter(function (p) { return p >= 1; });
    if (!song.blockStarts.length) delete song.blockStarts;
  };
  // Takes pattern `index` out of the song (NFR-011: the one rule, for the Song
  // stage and for edit-time planning): the order's numbers after it move down
  // one, and so do the copy marks (labels.copyOf, FMT-034). A copy of the
  // block taken out loses its block: its first copy takes the block's place
  // (its mark goes) and the other copies name that one. The caller makes sure
  // no position plays it (or moves those positions first).
  core.dropBlock = function (song, index) {
    var copyOf = function (p) { return p && p.labels && typeof p.labels.copyOf === 'number' ? p.labels.copyOf : null; };
    var heir = null;
    song.patterns.forEach(function (p, i) {
      if (copyOf(p) !== index) return;
      if (heir === null) { heir = i; delete p.labels.copyOf; } else p.labels.copyOf = heir;
    });
    song.patterns.splice(index, 1);
    song.positions = song.positions.map(function (p) { return p > index ? p - 1 : p; });
    song.patterns.forEach(function (p) { var c = copyOf(p); if (c !== null && c > index) p.labels.copyOf = c - 1; });
  };
  // The number in a block's default name ("Block n") for pattern p, from 1. An imported song
  // (one carrying its importReport) counts its patterns in the order they are first played, so
  // Block 1 is the first heard and patterns never played come after, in pattern order; a song
  // made in the app counts from the pattern number.
  core.blockNumber = function (song, p) {
    if (!song.importReport) return p + 1;
    var seen = [];
    song.positions.forEach(function (x) { if (seen.indexOf(x) === -1) seen.push(x); });
    var at = seen.indexOf(p);
    if (at !== -1) return at + 1;
    var later = 0;
    for (var q = 0; q < p; q++) if (seen.indexOf(q) === -1) later++;
    return seen.length + later + 1;
  };

  // ---- instruments by id (FMT-033, one sounds list with permanent ids)
  // An instrument may carry its `id` (0 to INSTRUMENT_ID_MAX, each once, on
  // every instrument of the list or on none); in a list without ids an
  // instrument's id is its place. Everything that names an instrument (a
  // cell's `sample`, a palette instrument, a part note's own cells, a kit
  // drum, a channel's instrument in the sequencer) names its id, so the
  // list's order is only the order shown and the order the exports number
  // them in.
  var INSTRUMENT_ID_MAX = 254;
  function instrumentList(song) { return song && Array.isArray(song.samples) ? song.samples : []; }
  // The place in the list of the instrument whose id is `id`, or -1.
  function instrumentPlace(song, id) {
    var list = instrumentList(song);
    if (typeof id !== 'number' || Math.floor(id) !== id || id < 0) return -1;
    var s = list[id];
    if (s && (s.id === undefined || s.id === id)) return id;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return i;
    return -1;
  }
  core.INSTRUMENT_ID_MAX = INSTRUMENT_ID_MAX;
  core.instrumentPlace = instrumentPlace;
  // The instrument whose id is `id`, or undefined.
  core.instrumentOf = function (song, id) {
    var at = instrumentPlace(song, id);
    return at === -1 ? undefined : instrumentList(song)[at];
  };
  // The id of the instrument at `place`, or -1.
  core.instrumentIdAt = function (song, place) {
    var s = instrumentList(song)[place];
    if (!s) return -1;
    return s.id !== undefined ? s.id : place;
  };
  // The id the next instrument put at the list's end takes: its place in a
  // list without ids, else one more than the highest id (for a working
  // copy's own instruments, which may go past INSTRUMENT_ID_MAX).
  function instrumentNextId(list) {
    var ids = list.some(function (s) { return s && s.id !== undefined; });
    if (!ids) return list.length;
    return list.reduce(function (m, s) { return s && typeof s.id === 'number' && s.id > m ? s.id : m; }, -1) + 1;
  }
  core.instrumentNextId = function (song) { return instrumentNextId(instrumentList(song)); };
  // The id a new instrument of the song takes: the lowest free one (its
  // place in a list without ids); -1 when every id is taken.
  function instrumentFreeId(song) {
    var list = instrumentList(song);
    if (!list.some(function (s) { return s && s.id !== undefined; })) return list.length;
    var used = {};
    list.forEach(function (s) { if (s && typeof s.id === 'number') used[s.id] = true; });
    for (var i = 0; i <= INSTRUMENT_ID_MAX; i++) if (!used[i]) return i;
    return -1;
  }
  core.instrumentFreeId = instrumentFreeId;
  // Puts a copy of `sample` at the end of the song's list under the lowest
  // free id (a list without ids stays without: the id is its place) and
  // gives the id back. The copy is held in the stored shape, as every
  // instrument a song holds is (FMT-032). Changes `song`; call it inside an
  // edit.
  core.instrumentAdd = function (song, sample) {
    if (!Array.isArray(song.samples)) song.samples = [];
    var ids = song.samples.some(function (s) { return s && s.id !== undefined; });
    var id = instrumentFreeId(song);
    var made = JSON.parse(JSON.stringify(sample));
    delete made.id;
    if (!core.instrumentForm.isStored(made)) made = core.instrumentForm.toStored(made);
    if (ids) made.id = id;
    song.samples.push(made);
    // A song that lists its instruments in the one sounds list lists this one too (FMT-033).
    if (core.listsInstruments(song)) song.palette.sounds.push({ id: listFreeId(song), kind: 'instrument', sample: id, list: true });
    return id;
  };
  // The song with every instrument named by its place and no ids: the form
  // the machine exports write, numbering the instruments in the list's
  // order (FMT-033). A song without ids is given back as it is; otherwise a
  // copy, the song given unchanged. A reference to no instrument is left
  // as it is (the song check refuses it).
  // A cell naming an instrument of the list by id is written as naming it
  // by its place, as PT3's cells and the compact player's do.
  core.instrumentsByPlace = function (song) {
    var list = instrumentList(song);
    var byId = hasInstrumentIdCells(song);
    if (!byId && !list.some(function (s) { return isObject(s) && s.id !== undefined; })) return song;
    var out = JSON.parse(JSON.stringify(song));
    var place = function (id) { var at = instrumentPlace(song, id); return at === -1 ? id : at; };
    var cell = function (c) {
      if (!isObject(c)) return;
      if (byId && c.sample === undefined) { var e = namedInstrumentEntry(song, c); if (e) renameKey(c, 'sound', 'sample', e.sample); }
      if (typeof c.sample === 'number') c.sample = place(c.sample);
    };
    var patternsOf = [out.patterns || []];
    (Array.isArray(out.subsongs) ? out.subsongs : []).forEach(function (s) { if (s && Array.isArray(s.patterns)) patternsOf.push(s.patterns); });
    patternsOf.forEach(function (patterns) {
      patterns.forEach(function (p) {
        if (!isObject(p)) return;
        if (isObject(p.channels)) Object.keys(p.channels).forEach(function (a) { if (Array.isArray(p.channels[a])) p.channels[a].forEach(cell); });
        if (isObject(p.extra)) Object.keys(p.extra).forEach(function (a) {
          if (Array.isArray(p.extra[a])) p.extra[a].forEach(function (l) { if (Array.isArray(l)) l.forEach(cell); });
        });
        if (isObject(p.parts)) Object.keys(p.parts).forEach(function (k) {
          if (Array.isArray(p.parts[k])) p.parts[k].forEach(function (n) { if (isObject(n) && Array.isArray(n.cells)) n.cells.forEach(cell); });
        });
      });
    });
    if (isObject(out.palette) && Array.isArray(out.palette.sounds)) out.palette.sounds.forEach(function (e) { if (isObject(e) && e.kind === 'instrument') cell(e); });
    out.samples.forEach(function (s) { if (isObject(s)) delete s.id; });
    return out;
  };
  // ---- a cell naming an instrument (FMT-033)
  //
  // A cell names its instrument by `sample` (the instrument's id) or by
  // `sound: { id }`, the id of an instrument's sound in the song's one
  // sounds list: { id, kind: 'instrument', sample } (the instrument's own,
  // `list: true`, or a palette instrument). Both play the same (the
  // sequencer), export the same (instrumentsByPlace) and read the same
  // through these. An imported song lists every instrument so
  // (core.listInstruments), and a cell given an instrument there names it
  // by id.
  // The sound of the song's one list whose id is `id`, or null (core.paletteEntry).
  function entryOfId(song, id) {
    var all = isObject(song) && isObject(song.palette) && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    for (var i = 0; i < all.length; i++) if (isObject(all[i]) && all[i].id === id) return all[i];
    return null;
  }
  core.listEntryOf = entryOfId;
  // The instrument entry a cell's `sound` names, or null.
  // An instrument's own sound in the list is named by the number of its id
  // alone (`sound: 12` for '#12', the shortest form that keeps the id, D0k
  // 21 December 2026); any other sound by { id }.
  function namedInstrumentEntry(song, cell) {
    if (!isObject(cell)) return null;
    if (typeof cell.sound === 'number') {
      var own = entryOfId(song, '#' + cell.sound);
      return isObject(own) && own.list === true && own.kind === 'instrument' && typeof own.sample === 'number' ? own : null;
    }
    if (!isObject(cell.sound) || typeof cell.sound.id !== 'string' || cell.sound.lite !== undefined) return null;
    var e = entryOfId(song, cell.sound.id);
    return isObject(e) && e.kind === 'instrument' && typeof e.sample === 'number' ? e : null;
  }
  // How a cell names the instrument's own list sound `e`: the number of its id.
  function listRef(e) { return +e.id.slice(1); }
  core.instrumentRef = listRef;
  // Puts `value` under `to` where `from` stood in the object, the other keys
  // in their order. Changes `o`.
  function renameKey(o, from, to, value) {
    var keys = Object.keys(o);
    var held = {};
    keys.forEach(function (k) { held[k] = o[k]; delete o[k]; });
    var put = false;
    keys.forEach(function (k) {
      if (k === from) { o[to] = value; put = true; } else if (k !== to) o[k] = held[k];
    });
    if (!put) o[to] = value;
  }
  function eachChannelCell(song, fn) {
    var lists = [isObject(song) && Array.isArray(song.patterns) ? song.patterns : []];
    (isObject(song) && Array.isArray(song.subsongs) ? song.subsongs : []).forEach(function (s) { if (s && Array.isArray(s.patterns)) lists.push(s.patterns); });
    lists.forEach(function (patterns) {
      patterns.forEach(function (p) {
        if (!isObject(p)) return;
        if (isObject(p.channels)) Object.keys(p.channels).forEach(function (a) { if (Array.isArray(p.channels[a])) p.channels[a].forEach(function (c) { if (isObject(c)) fn(c); }); });
        if (isObject(p.extra)) Object.keys(p.extra).forEach(function (a) {
          if (Array.isArray(p.extra[a])) p.extra[a].forEach(function (l) { if (Array.isArray(l)) l.forEach(function (c) { if (isObject(c)) fn(c); }); });
        });
        // A part note's own cells name their instrument as a column's cells do (FMT-032, D0k 21 December 2026).
        if (isObject(p.parts)) Object.keys(p.parts).forEach(function (k) {
          if (Array.isArray(p.parts[k])) p.parts[k].forEach(function (n) { if (isObject(n) && Array.isArray(n.cells)) n.cells.forEach(function (c) { if (isObject(c)) fn(c); }); });
        });
      });
    });
  }
  function hasInstrumentIdCells(song) {
    if (!isObject(song) || !isObject(song.palette) || !Array.isArray(song.palette.sounds)) return false;
    if (!song.palette.sounds.some(function (e) { return isObject(e) && e.kind === 'instrument'; })) return false;
    var any = false;
    eachChannelCell(song, function (c) { if (!any && namedInstrumentEntry(song, c)) any = true; });
    return any;
  }
  // The id of the instrument a cell names (its `sample`, or the instrument
  // its `sound` names by id), or undefined.
  core.cellInstrument = function (song, cell) {
    if (!isObject(cell)) return undefined;
    if (cell.sample !== undefined) return cell.sample;
    var e = namedInstrumentEntry(song, cell);
    return e ? e.sample : undefined;
  };
  // True where the cell's `sound` names an instrument by id.
  core.namesInstrumentById = function (song, cell) { return !!namedInstrumentEntry(song, cell); };
  // The cell naming its instrument by `sample` (the instrument's id) in the
  // place its `sound` stood: a copy where it names one by id, else the cell
  // itself. For the code that plays a part note's cells as a column's.
  core.cellBySample = function (song, cell) {
    var e = namedInstrumentEntry(song, cell);
    if (!e) return cell;
    var out = Object.assign({}, cell);
    renameKey(out, 'sound', 'sample', e.sample);
    return out;
  };
  // The instrument's own sound in the one list (list: true) for the
  // instrument `id`, or null.
  function instrumentEntryOf(song, id) {
    var all = isObject(song) && isObject(song.palette) && Array.isArray(song.palette.sounds) ? song.palette.sounds : [];
    for (var i = 0; i < all.length; i++) if (isObject(all[i]) && all[i].list === true && all[i].kind === 'instrument' && all[i].sample === id) return all[i];
    return null;
  }
  core.instrumentEntryOf = instrumentEntryOf;
  // Gives the cell the instrument `id`: by its id in the one list where the
  // song lists it, else by `sample`, in the place the cell named its
  // instrument before. Changes `cell`.
  core.setCellInstrument = function (song, cell, id) {
    var byId = !!namedInstrumentEntry(song, cell);
    // A cell naming another kind of sound takes `sample`, as it always has (the song check says what is wrong).
    if (!byId && cell.sound !== undefined) { cell.sample = id; return; }
    var e = instrumentEntryOf(song, id);
    var from = byId ? 'sound' : 'sample';
    if (e) renameKey(cell, from, 'sound', listRef(e)); else renameKey(cell, from, 'sample', id);
  };
  // Takes the instrument the cell names off it. Changes `cell`.
  core.clearCellInstrument = function (song, cell) {
    if (!isObject(cell)) return;
    if (namedInstrumentEntry(song, cell)) delete cell.sound;
    delete cell.sample;
  };
  // True where the song lists its instruments in the one sounds list.
  core.listsInstruments = function (song) {
    return isObject(song) && isObject(song.palette) && Array.isArray(song.palette.sounds) && song.palette.sounds.some(function (e) { return isObject(e) && e.list === true; });
  };
  // Gives every instrument of the song its own sound in the one sounds
  // list ({ id, kind: 'instrument', sample, list: true }, an id of the
  // song's own: '#' and the lowest free number, never changing; after the
  // list's other sounds, in the instruments' order), and every cell naming
  // an instrument by `sample` names it by that id. The importers' last step
  // (imports keep everything, D0k, 20 December 2026). Changes `song`.
  core.listInstruments = function (song) {
    if (!isObject(song.palette) || !Array.isArray(song.palette.sounds)) song.palette = Object.assign({ name: '' }, isObject(song.palette) ? song.palette : {}, { sounds: [] });
    var pal = song.palette.sounds;
    instrumentList(song).forEach(function (s, place) {
      var id = core.instrumentIdAt(song, place);
      if (id < 0 || instrumentEntryOf(song, id)) return;
      pal.push({ id: listFreeId(song), kind: 'instrument', sample: id, list: true });
    });
    eachChannelCell(song, function (c) {
      if (typeof c.sample !== 'number') return;
      var e = instrumentEntryOf(song, c.sample);
      if (e && c.sound === undefined) renameKey(c, 'sample', 'sound', listRef(e));
    });
    return song;
  };
  // Holds every instrument of the song in the stored shape
  // (core.instrumentForm.toStored: the instrument's other fields, its lanes
  // and labels: { editor }), an instrument already so held left as it is.
  // Every reader and writer takes either shape (core.instrumentForm), so it
  // plays every frame and exports every byte as before. The last step of
  // every maker of a song (a new song, the lesson song) and of every
  // Pro-instrument importer, so memory and the project file hold one
  // stored form (FMT-032, layout 23; D0k 21 December 2026). Changes `song`.
  core.storeInstruments = function (song) {
    var F = core.instrumentForm;
    if (!Array.isArray(song.samples)) return song;
    song.samples = song.samples.map(function (s) { return isObject(s) && !F.isStored(s) ? F.toStored(s) : s; });
    return song;
  };
  function listFreeId(song) {
    var taken = {};
    (song.palette.sounds || []).forEach(function (e) { if (isObject(e)) taken[e.id] = true; });
    for (var n = 1; ; n++) if (!taken['#' + n]) return '#' + n;
  }
  // The list with `extra` instruments after it, each given its id where the
  // list holds ids: { samples, first } (first: the id of extra[0]). The
  // list given is not changed.
  core.instrumentsPlus = function (song, extra) {
    var list = instrumentList(song);
    var first = instrumentNextId(list);
    var ids = list.some(function (s) { return s && s.id !== undefined; });
    var F = core.instrumentForm;
    // Held stored, as every instrument of a song is (the song check refuses the editors' shape).
    return { samples: list.concat(extra.map(function (x, k) {
      var y = ids ? Object.assign({}, x, { id: first + k }) : x;
      return F.isStored(y) ? y : F.toStored(y);
    })), first: first };
  };
  core.createSong = createSong;
  core.validateSong = validateSong;
  core.eventMarkerErrors = eventMarkerErrors;
  core.usesEventFrames = usesEventFrames;
  core.eventMoved = eventMoved;
  core.pt3Compatibility = pt3Compatibility;
  core.pt3Findings = pt3Findings;
  core.pt3Offer = pt3Offer;
  core.pt3Marks = pt3Marks;
})();
