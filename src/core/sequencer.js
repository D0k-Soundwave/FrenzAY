// SPDX-License-Identifier: GPL-3.0-or-later
// The sequencer: a song in, chip register frames out (ENG-008). One frame is
// the 14 register values the chip is given on one player tick. Everything
// that makes sound from a song goes through here: live playback, WAV
// rendering and every export.
//
// Written from our own specification of how a PT3 song plays
// (docs/specs/pt3-spec.md, sections 5 to 9), and from nothing else. Where
// that text allows two readings, the reading taken is marked CHOICE below
// and listed in docs/02-architecture.md, so that it can be checked against
// captures of a reference player.
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var NO_WRITE = core.frame.NO_WRITE;   // register 13: "do not write the envelope shape" (core/frame.js)
  var IF = core.instrumentForm;
  // The buzz a channel would have this frame, still to take the frame's
  // buzz total (playFrame).
  var addsTotal = new WeakSet();
  // Each instrument's form, worked out once for one play of a song (a
  // song is not changed while it plays; between plays it may be, in place).
  var forms = null;
  function formOf(smp) {
    if (!forms) return IF.of(smp);
    var f = forms.get(smp);
    if (!f) { f = IF.of(smp); forms.set(smp, f); }
    return f;
  }
  // Runs `fn` with the forms kept for its length (a play inside another
  // keeps the outer one's).
  function withForms(fn) {
    if (forms) return fn();
    forms = new Map();
    try { return fn(); } finally { forms = null; }
  }
  // For each noise order (song.noiseOrder), each channel's rank in it
  // (song.js core.NOISE_RANKS).
  var NOISE_RANKS = core.NOISE_RANKS;

  // The most frames a song may come to: 64 MB of register data at 14 bytes
  // a frame, the same flat limit the file readers use, about 26.6 hours at
  // 50 frames a second [C: 4,793,490 / 50 / 3,600]. A guard against a
  // damaged or hand-made song, not a limit a real song meets: 255
  // positions of 64 rows at speed 6 are 97,920 frames.
  var MOST_FRAMES = Math.floor(64 * 1024 * 1024 / 14);

  // ---- the instrument's own envelope
  // An instrument may carry envelope: { shape, followsNote, period }. A
  // note that plays it, in a cell with no envelope setting of its own,
  // starts the envelope as a cell naming { shape, period } would: the
  // period tuned to the note (core.buzzPeriodForNote of its tone period:
  // a triangle's, shapes 10 and 14, half a saw's, so every shape sounds at
  // the note) when followsNote is on, else the instrument's own period. A
  // cell's own envelope, or its "off", wins. An instrument with no line on
  // the envelope gives none, so it never moves an envelope another channel
  // is playing.
  // The instrument's period when it names none: 256, the period the
  // Studio's Test note has always used with Follows note off.
  var INSTRUMENT_ENVELOPE_PERIOD = 256;
  // Shape 15 sounds the same on the chip as shapes 4 to 7, and a cell (and
  // PT3) holds shapes 1 to 14 only: it is played, and written, as 4.
  function cellShape(shape) { return shape === 15 ? 4 : shape; }

  // -> { shape, period } for a note played with instrument `sampleIndex`,
  // or null if the instrument gives no envelope. period: the song's note
  // to tone period function (made from the song when not given).
  function instrumentEnvelopeOf(song, sampleIndex, note, period) {
    var smp = core.instrumentOf(song, sampleIndex);
    var e = smp && smp.envelope;
    if (!e || typeof note !== 'number') return null;
    if (!core.soundUsesBuzz(smp)) return null;
    var fixed = e.period === undefined ? INSTRUMENT_ENVELOPE_PERIOD : e.period;
    var p = e.followsNote === false ? fixed : core.buzzPeriodForNote((period || periodLookup(song))(note), e.shape);
    return { shape: cellShape(e.shape), period: p };
  }

  // The song with every instrument envelope written into the cells of the
  // notes it starts on, for the exporters that write cells (PT3, the
  // compact form): the result plays every frame the same, and has no note
  // left that takes an envelope from its instrument. The song given is not
  // changed; it is given back as it is when no instrument has an envelope
  // to give. A note with no instrument number takes the channel's, which
  // depends on what was played before: a pattern played after different
  // instruments is copied for each, and a loop whose second time differs
  // from its first is written twice, the loop going to the second copy (as
  // the sequencer plays it). Blocks played from their parts are left as
  // they are: their cells are not read.
  // The song is first put in the exports' form, every instrument named by
  // its place (core.instrumentsByPlace, FMT-033).
  function withInstrumentEnvelopes(song) {
    song = core.instrumentsByPlace(song);
    var gives = song.samples.some(function (smp) { return smp.envelope && core.soundUsesBuzz(smp); });
    if (!gives) return song;
    var period = periodLookup(song);
    var count = core.songChips.channelCount(song);

    // The envelopes position by position, playing `positions` in order
    // from `cur` (the channels' instruments): one list for each position,
    // of [channel, row, envelope]. cur is left as the last position leaves it.
    function needsOf(s, from, to, cur) {
      var out = [];
      for (var at = from; at < to; at++) {
        var pattern = s.patterns[s.positions[at]];
        var list = [];
        if (!(core.hasPartNotes && core.hasPartNotes(pattern))) {
          for (var row = 0; row < pattern.rows; row++) {
            for (var c = 0; c < count; c++) {
              var cell = core.songChips.cellsOfChannel(pattern, c)[row];
              // A cell naming a song sound is written from its frames (the fitter), never as cells.
              if (!cell || cell.sound !== undefined) continue;
              if (cell.sample !== undefined) cur[c] = cell.sample;
              if (cell.envelope !== undefined || typeof cell.note !== 'number') continue;
              var e = instrumentEnvelopeOf(s, cur[c], cell.note, period);
              if (e) list.push([c, row, e]);
            }
          }
        }
        out.push(JSON.stringify(list));
      }
      return out;
    }
    function startState() { var cur = []; for (var c = 0; c < count; c++) cur.push(NO_SOUND); return cur; }

    var s = JSON.parse(JSON.stringify(song));
    var n = s.positions.length;
    var cur = startState();
    var first = needsOf(s, 0, n, cur);
    var needs = first;
    // A song with no loop point (core.playsOnce) is never played a second time.
    var again = core.playsOnce(s) ? first : needsOf(s, s.loopPosition, n, cur);
    if (!core.playsOnce(s) && again.some(function (x, i) { return x !== first[s.loopPosition + i]; })) {
      // The second time round the loop takes other instruments: the loop
      // is written twice and the loop goes to the second copy. Its third
      // time starts as its second did, so the copy plays the same each time.
      s.positions = s.positions.concat(s.positions.slice(s.loopPosition));
      s.loopPosition = n;
      needs = first.concat(again);
    }

    // Each pattern once for each different list it needs, the first in
    // place and the others as copies; then the envelopes written in.
    var made = {};
    var originals = s.patterns.map(function (p) { return JSON.stringify(p); });
    s.positions = s.positions.map(function (pi, at) {
      var key = needs[at];
      made[pi] = made[pi] || {};
      if (made[pi][key] !== undefined) return made[pi][key];
      var target = pi;
      if (Object.keys(made[pi]).length > 0) {
        s.patterns.push(JSON.parse(originals[pi]));
        target = s.patterns.length - 1;
      }
      made[pi][key] = target;
      JSON.parse(key).forEach(function (x) {
        var list = core.songChips.cellsOfChannel(s.patterns[target], x[0]);
        list[x[1]] = Object.assign({}, list[x[1]], { envelope: x[2] });
      });
      return target;
    });
    return s;
  }

  // The most frames one play of the song can come to, worked out from its
  // lengths without playing it: every row at the slowest speed the song
  // ever asks for. byBlock: each block's slowestOf, where known (a play
  // again from what an earlier play kept reads only the blocks changed).
  var mostOf = function (pace) { return Math.max.apply(null, pace.speeds); };
  function mostFrames(song, byBlock) {
    var slowest = mostOf(core.songPace(song));
    (byBlock || song.patterns.map(function (pattern) { return slowestOf(song, pattern); })).forEach(function (x) { slowest = Math.max(slowest, x); });
    var rows = 0;
    song.positions.forEach(function (p) { rows += song.patterns[p].rows; });
    return rows * slowest;
  }
  // The slowest speed a block's speed effects ask for (-Infinity: none).
  function slowestOf(song, pattern) {
    var slowest = -Infinity;
    core.songChips.forEachCells(pattern, function (list) {
      list.forEach(function (cell) {
        if (!cell || !cell.effects) return;
        cell.effects.forEach(function (fx) { if (fx.type === 'speed') slowest = Math.max(slowest, mostOf(core.effectPace(song, fx))); });
      });
    });
    return slowest;
  }

  // Channel volume (0 to 15) times a sample frame's volume (0 to 15), on the
  // chip's 0 to 15 scale: the rule for PT3 version 3.5 and later, and the
  // app's own. A song may carry a table of its own instead (song.volumeTable),
  // as one imported from an older PT3 does.
  function scaleVolume(channelVolume, lineVolume) {
    return Math.round(channelVolume * lineVolume / 15);
  }
  // The one loudness scaling (FMT-032): a channel's volume times a
  // sound's level, by the song's own table where it has one, else by the
  // rule above. Every note an instrument or a sound in the lane form plays
  // is scaled here.
  function channelLevel(song, channelVolume, lineVolume) {
    return song.volumeTable ? song.volumeTable.levels[channelVolume][lineVolume] : scaleVolume(channelVolume, lineVolume);
  }
  core.channelLevel = channelLevel;
  // The scaling as a table for the planner: 16 rows (a channel's volume) of 16 levels (a sound's), each
  // worked out by channelLevel, so a block of parts scales as a block of cells does.
  core.levelTable = function (song) {
    var rows = [];
    for (var v = 0; v < 16; v++) {
      var row = [];
      for (var l = 0; l < 16; l++) row.push(channelLevel(song, v, l));
      rows.push(row);
    }
    return rows;
  };

  // The tone period for each note the song can hold. Returns a function from
  // a note number to a period; notes outside the table are held to its ends.
  function periodLookup(song) {
    var tuning = song.tuning;
    var first;
    var periods;
    if (tuning && tuning.kind === 'table') {
      first = tuning.firstNote;
      periods = tuning.periods;
    } else {
      // The app's own tuning for the machine: equal temperament, A4 = 440 Hz,
      // moved by the song's detune in cents if it has one (OPT-001).
      var a4 = 440 * Math.pow(2, core.detuneOf(song) / 1200);
      first = core.NOTE_MIN;
      periods = [];
      for (var n = core.NOTE_MIN; n <= core.NOTE_MAX; n++) {
        periods.push(core.periodForFrequency(core.noteToFrequency(n, a4), song.target.clock));
      }
    }
    var last = periods.length - 1;
    return function (note) {
      var i = note - first;
      // CHOICE: a note pushed off the end of the table (by an ornament) is
      // held at the end, as the specification says for PT3's 96-note table.
      if (i < 0) i = 0;
      if (i > last) i = last;
      return periods[i];
    };
  }

  // A column holds no sound until a cell names one (FMT-033): its sample is -1, which no
  // instrument has, so a note before the first naming one is silent.
  var NO_SOUND = -1;
  function newChannel() {
    return {
      note: core.NOTE_MIN,
      sounding: false,
      sample: NO_SOUND,
      ornament: 0,
      ornamentPos: 0,
      // the instrument's six lane positions (core.instrumentForm)
      lanePos: IF.positions(),
      volume: 15,
      envelopeOn: false,
      // the envelope this channel's last envelope command asked for
      envelopeAsk: null,
      // running totals, cleared when a note starts
      volumeOffset: 0,
      noiseOffset: 0,
      envOffset: 0,
      toneAccumulator: 0,
      // tone slide and portamento
      slideAmount: 0,
      slideCounter: 0,
      slideDelay: 0,
      slideStep: 0,
      slideToTarget: false,
      slideDistance: 0,
      targetNote: 0,
      previousNote: core.NOTE_MIN,
      previousSlideAmount: 0,
      // on/off
      onOffCounter: 0,
      onTime: 0,
      offTime: 0,
      // the last tone period sent to the chip (kept while the channel is silent)
      tonePeriod: 0,
      // the move on the note and the move on the buzz (moves.js), or null
      moveNote: null,
      moveBuzz: null
    };
  }

  function newChip() {
    return {
      channels: [newChannel(), newChannel(), newChannel()],
      baseNoise: 0,
      frameNoiseOffset: 0,
      // each channel's rank in the song's noise order, and the rank of the
      // channel that set the noise this frame (-1: none yet)
      noiseRanks: NOISE_RANKS.ABC,
      noiseRank: -1,
      envelopePeriod: 0,
      envelopeSlideAmount: 0,
      envelopeSlideCounter: 0,
      envelopeSlideDelay: 0,
      envelopeSlideStep: 0,
      shapeToWrite: NO_WRITE,
      // the shape last written, which a lane sound's buzz restart writes again
      lastShape: 0,
      // this frame's buzz move step, from the last channel that has one
      buzzMove: 0,
      // how many channels have a buzz move this frame
      buzzMoves: 0,
      // each channel's needs this frame (see playChannel)
      wants: [null, null, null],
      // each channel's extra columns (EDT-022): their own channel states,
      // which are muted (core.columnMutes, or null), and the last frame's
      // winner and who sounded ({ win, on } or null)
      extra: [[], [], []],
      columnMute: [null, null, null],
      columnsHeard: [null, null, null],
      // the one rule of the columns (overRule): a spare note started this
      // frame, the hand-back running on each channel, and the spare column
      // heard on the last frame with its registers
      overStart: [false, false, false],
      handBack: [null, null, null],
      overLast: [null, null, null],
      // the parts muted or soloed away, over labelled cells (core.silencedParts), or null
      silenced: null
    };
  }

  // A spare column's channel state: a channel's, with its place in the
  // order its notes started (overRank, 0: none yet), whether its note was
  // handed back (its release then not heard) and a note end read this
  // frame (overRule).
  function newColumn(virtual) {
    var st = newChannel();
    st.overRank = 0;
    st.handedBack = false;
    st.overEnding = false;
    if (virtual) st.virtual = true;
    return st;
  }

  // Gives a chip's channels the extra columns the song gives them. virtual:
  // the last of each is the virtual part's (core.placeVirtual).
  function withColumns(chip, song, chipIndex, listen, virtual) {
    for (var k = 0; k < core.songChips.CHANNELS; k++) {
      var at = core.songChips.indexOf(chipIndex, k);
      var n = core.extraCount ? core.extraCount(song, at) : 0;
      chip.extra[k] = [];
      for (var j = 0; j < n; j++) chip.extra[k].push(newColumn(virtual && j === n - 1));
      chip.columnMute[k] = n ? core.columnMutes(listen, at, n) : null;
    }
    // Mute and solo per part over labelled cells (core.silencedParts).
    chip.silenced = core.silencedParts(listen);
    return chip;
  }

  // ---- notes played over other notes: the one rule of a channel's columns
  // (FMT-037, EDT-022; compact-player-spec.md 23.1). A note in a spare
  // column is an over note by where it sits. Each frame the sounding spare
  // column whose note started latest wins the channel (two on one frame:
  // the rightmost); with none, the line (the channel's own column). The
  // virtual part's column (core.placeVirtual, the last one) is not a spare
  // column: it sounds only where the line and every spare column are
  // silent, as before; in a block of parts it sounds over the planned part.

  // A copy of list with place k set to v (the chip's lists are never changed
  // in place: a kept or taken state may share them).
  function setAt(list, k, v) { var out = list.slice(); out[k] = v; return out; }
  // A column's level as the hand-back weighs it: a buzz counts as full.
  function weighed(s, k) { return (s[8 + k] & 0x10) ? 15 : s[8 + k] & 15; }

  // A cell read on spare column j of channel k: a note starts the column's
  // note as the newest (a delay counts: the cell is read on its frame); a
  // note end marks where the note's written length ends, for the hand-back.
  function overRead(chip, k, j, cell) {
    var states = chip.extra[k];
    var st = states[j];
    if (!st || st.virtual || !cell) return;
    if (typeof cell.note === 'number') {
      var top = 0;
      states.forEach(function (x) { if (x.overRank > top) top = x.overRank; });
      st.overRank = top + 1;
      // ranks kept as 1 to the count, in the order the notes started
      states.filter(function (x) { return x.overRank > 0; })
        .sort(function (a, b) { return a.overRank - b.overRank; })
        .forEach(function (x, n) { x.overRank = n + 1; });
      st.handedBack = false;
      st.overEnding = false;
      chip.overStart = setAt(chip.overStart, k, true);
    } else if (core.isNoteEnd(cell.note)) st.overEnding = true;
  }

  // Who is heard among the columns sounding (on, one a column, 0 the line).
  function pickColumn(states, on, virtualOverLine) {
    var best = -1;
    var virtual = -1;
    for (var j = 1; j < on.length; j++) {
      if (!on[j]) continue;
      if (states[j - 1].virtual) { virtual = j; continue; }
      if (best === -1 || states[j - 1].overRank >= states[best - 1].overRank) best = j;
    }
    if (best !== -1) return best;
    if (virtualOverLine) return virtual !== -1 ? virtual : on[0] ? 0 : -1;
    return on[0] ? 0 : virtual;
  }

  // The rule for channel k this frame. res: one { s, sounds, noise } a
  // column (0 the line): its registers played alone, whether it sounds
  // (not muted) and the noise period it set (-1: none). The hand-back
  // (23.1 point 7): where the heard over note's written length ends and
  // the channel goes back to what is under it, for 3 frames the over note
  // steps down from its last held level, (4 - n) / 4, and what is under it
  // steps up, n / 4, both rounded up as a release fade is; the louder is
  // heard (a tie: what is under), the over note with its last held pitch,
  // noise and mixer bits. Its own release is not played. Where what is
  // under it has the buzz on at the hand-back, none: the note's end is
  // heard as it falls. -> { win, on, over: the hand-back's over note heard
  // this frame or null, level: the level what is under is heard at, or -1 }.
  function overRule(chip, k, res, states, virtualOverLine) {
    var on = res.map(function (x, j) { return x.sounds && !(j > 0 && states[j - 1].handedBack); });
    var started = chip.overStart[k];
    if (started) {
      chip.overStart = setAt(chip.overStart, k, false);
      if (chip.handBack[k]) chip.handBack = setAt(chip.handBack, k, null);
    }
    var last = chip.overLast[k];
    for (var j = 1; j < res.length; j++) {
      var st = states[j - 1];
      if (!st.overEnding) continue;
      st.overEnding = false;
      if (started || !last || last.col !== j) continue;
      on[j] = false;
      var under = pickColumn(states, on, virtualOverLine);
      if (under !== -1 && (res[under].s[8 + k] & 0x10)) { on[j] = res[j].sounds; continue; }
      st.handedBack = true;
      chip.handBack = setAt(chip.handBack, k, { n: 0, col: j, level: last.level, s: last.s, noise: last.noise });
    }
    var win = pickColumn(states, on, virtualOverLine);
    var out = { win: win, under: win, on: on, over: null, overLevel: 0, level: -1 };
    var hb = chip.handBack[k];
    if (hb) {
      var n = hb.n + 1;
      chip.handBack = setAt(chip.handBack, k, n >= 3 ? null : { n: n, col: hb.col, level: hb.level, s: hb.s, noise: hb.noise });
      var o = Math.ceil(hb.level * (4 - n) / 4);
      var us = win === -1 ? null : res[win].s;
      var u = us ? Math.ceil(weighed(us, k) * n / 4) : 0;
      if (o > u) {
        out.over = hb;
        out.overLevel = (hb.s[8 + k] & 0x10) ? hb.s[8 + k] : o;
        on[hb.col] = true;
        out.win = hb.col;
      } else if (us && !(us[8 + k] & 0x10)) out.level = u;
    }
    var heard = out.over ? -1 : out.win;
    chip.overLast = setAt(chip.overLast, k, heard > 0 && !states[heard - 1].virtual
      ? { col: heard, s: res[heard].s, level: out.level >= 0 ? out.level : weighed(res[heard].s, k), noise: res[heard].noise } : null);
    return out;
  }

  // Channel k's tone, level and mixer bits from registers s, at level (or s's own, -1).
  function heardFrom(r, k, s, level) {
    r[k * 2] = s[k * 2];
    r[k * 2 + 1] = s[k * 2 + 1];
    r[8 + k] = level >= 0 ? level : s[8 + k];
    r[7] = (r[7] & ~(9 << k)) | (s[7] & (9 << k));
  }

  // A channel with extra columns, one frame: every column is played on its
  // own; the one rule above picks who is heard, which takes the channel's
  // registers and its share of the chip's noise and moves; a muted column
  // never sounds. With none sounding the channel's own column is written
  // (silent, or muted to silence). The chip's one buzz: a shape written
  // this frame by the heard column, else by a hidden line or spare column
  // (the line first), reaches the chip, so a hidden line's buzz is where it
  // would be when it is heard again (23.1 point 3); the buzz period a cell
  // sets reaches it when the cell is read (applyCell).
  function playColumns(chip, k, song, period, r) {
    var states = [chip.channels[k]].concat(chip.extra[k]);
    var muted = chip.columnMute[k];
    var start = { fno: chip.frameNoiseOffset, nr: chip.noiseRank, stw: chip.shapeToWrite, bm: chip.buzzMove, bms: chip.buzzMoves };
    var results = [];
    var rank = chip.noiseRanks[k];
    for (var j = 0; j < states.length; j++) {
      chip.frameNoiseOffset = start.fno;
      chip.noiseRank = start.nr;
      chip.shapeToWrite = start.stw;
      chip.buzzMove = start.bm;
      chip.buzzMoves = start.bms;
      var s = new Uint8Array(14);
      var add = playChannel(states[j], k, chip, song, period, s);
      var sounds = !(muted && muted[j]) && (s[8 + k] & 0x1f) !== 0;
      // the noise period this column set (it has noise on and the rank that sets it), or -1
      var noise = !(s[7] & (8 << k)) && chip.noiseRank === rank ? (chip.baseNoise + chip.frameNoiseOffset) & 0x1f : -1;
      results.push({ s: s, sounds: sounds, noise: noise, add: add, fno: chip.frameNoiseOffset, nr: chip.noiseRank, stw: chip.shapeToWrite, bm: chip.buzzMove, bms: chip.buzzMoves, want: chip.wants[k] });
    }
    var heard = overRule(chip, k, results, chip.extra[k], false);
    var win = heard.win;
    // the chip's shares (noise, moves, the buzz shape) are the heard column's, or under a
    // hand-back's over note those of what is under it
    var from = heard.over ? heard.under : win;
    var w = from === -1 ? 0 : from;
    var x = results[w];
    chip.frameNoiseOffset = x.fno;
    chip.noiseRank = x.nr;
    chip.shapeToWrite = x.stw;
    if (x.stw === start.stw) {
      for (j = 0; j < results.length; j++) {
        if (j > 0 && states[j].virtual) continue;
        if (results[j].stw !== start.stw) { chip.shapeToWrite = results[j].stw; break; }
      }
    }
    chip.buzzMove = x.bm;
    chip.buzzMoves = x.bms;
    chip.wants[k] = x.want;
    if (heard.over) {
      // the over note's last held pitch, mixer bits and noise; what is under it not heard
      heardFrom(r, k, heard.over.s, heard.overLevel);
      chip.frameNoiseOffset = start.fno;
      chip.noiseRank = start.nr;
      if (heard.over.noise >= 0 && rank >= start.nr) {
        chip.frameNoiseOffset = heard.over.noise - chip.baseNoise;
        chip.noiseRank = rank;
      }
    } else {
      heardFrom(r, k, x.s, heard.level);
      if (win === -1 && muted && muted[0]) r[8 + k] = 0;
    }
    chip.columnsHeard[k] = { win: win === -1 ? 0 : win, on: heard.on };
    return x.add;
  }

  // ---- the chips' state at a row (EDT-025)

  // A copy of everything a chip and its three channels carry from frame to
  // frame, so a song can be begun again from it (options.start) and a
  // screen can read it. Every field is copied as it is, so a field added
  // to a channel later is carried without a change here.
  function copyFields(from, skip) {
    var out = {};
    Object.keys(from).forEach(function (k) {
      if (skip && skip.indexOf(k) !== -1) return;
      var v = from[k];
      out[k] = Array.isArray(v) ? v.slice() : v && typeof v === 'object' ? Object.assign({}, v) : v;
    });
    return out;
  }
  var CHIP_SKIP = ['channels', 'extra', 'columnMute', 'silenced', 'columnsHeard', 'wants', 'noiseRanks', 'noiseRank', 'buzzMove', 'buzzMoves', 'frameNoiseOffset'];
  // What a song played again from a kept state (options.reuse) keeps of a
  // chip besides its channels: the noise offset carries from frame to frame
  // too (playFrame).
  var KEEP_SKIP = CHIP_SKIP.filter(function (k) { return k !== 'frameNoiseOffset'; });
  // chips: the sequencer's own; pace: the speed in force -> a state.
  function takeChipState(chips, pace) {
    return {
      pace: pace,
      chips: chips.map(function (chip) {
        var out = copyFields(chip, CHIP_SKIP);
        out.channels = chip.channels.map(function (ch) { return copyFields(ch); });
        return out;
      })
    };
  }
  function putChipState(chips, taken) {
    chips.forEach(function (chip, i) {
      var from = taken.chips[i];
      if (!from) return;
      Object.keys(from).forEach(function (k) {
        if (k === 'channels') return;
        chip[k] = from[k];
      });
      from.channels.forEach(function (ch, k) { chip.channels[k] = copyFields(ch); });
    });
  }
  core.chipState = { take: takeChipState, put: putChipState };

  // The resets that happen both when a note starts and at a note-off.
  function clearNoteState(ch) {
    ch.lanePos = IF.positions();
    ch.ornamentPos = 0;
    ch.volumeOffset = 0;
    ch.noiseOffset = 0;
    ch.envOffset = 0;
    ch.toneAccumulator = 0;
    ch.slideAmount = 0;
    ch.slideCounter = 0;
    ch.onOffCounter = 0;
    ch.release = null;
  }

  // The level k frames into a release (FMT-036; k is 1 on the release's own
  // frame, so it steps down there) from level `from`, the level the note had
  // on the frame before, before the channel volume scales it: over a whole
  // length of `frames`, `from` times what is left of it, rounded up, so the
  // note is silent on exactly its last frame; else one step down every
  // `step` frames; with neither, silent (a note off).
  function releasedLevel(from, k, step, frames) {
    if (frames) return k >= frames ? 0 : Math.ceil(from * (frames - k) / frames);
    if (!step) return 0;
    return Math.max(0, from - (Math.floor((k - 1) / step) + 1));
  }
  // A release read on a channel of the cell machine (an instrument's note):
  // the note's own fade, as the cell gives it, from the level it has; an
  // instrument holds no release of its own, so a release with none cuts as
  // a note off does. Nothing sounding: nothing to release.
  function startRelease(ch, cell) {
    if (!ch.sounding) return;
    if (!cell.release && !cell.releaseFrames) {
      clearNoteState(ch);
      ch.sounding = false;
      return;
    }
    ch.release = { from: ch.heardLevel || 0, k: 0, step: cell.release || 0, frames: cell.releaseFrames || 0 };
  }

  // The chip's one buzz as a cell sets it: its period, slide and the shape to write.
  var BUZZ_FIELDS = ['envelopePeriod', 'envelopeSlideAmount', 'envelopeSlideCounter', 'shapeToWrite'];
  function buzzOf(chip) {
    var out = {};
    BUZZ_FIELDS.forEach(function (k) { out[k] = chip[k]; });
    return out;
  }

  // One cell of a pattern, applied to its channel. The order of the fields
  // follows the order a PT3 line is read in: the commands, then the note,
  // then the effects.
  function applyCell(cell, ch, chip, state, song, period) {
    // A note naming a song sound (`sound`, layout 14): a palette instrument
    // is played as the cell's own instrument; any other sound is played as
    // the planner plays it (playFrom gives the channel the frames of its
    // run of such notes, ch.soundRun), from no move of the column's own.
    // A drum's turn (`hit`, layout 14) is played by the planner too, in the
    // run of the note it goes before (or the note the column holds). A note
    // an instrument plays with a drum's turn before it is read here as any
    // note is (asCells), and its run starts from it: the planner takes the
    // note's frames as the cells play them (soundRunOf). What the note does
    // to the chip's one buzz (its period, shape and slide) is kept for the
    // run (ch.runBuzz), which writes it where the planner does.
    var played = false;
    // An ornament on a later cell of a note naming a sound is that note's
    // (FMT-038; soundRunOf takes it): the column's own ornament, which a
    // note an instrument plays goes on with, is not changed by it.
    if (ch.soundRun && ch.soundRun.taken && ch.soundRun.taken.indexOf(cell) !== -1) {
      cell = Object.assign({}, cell);
      delete cell.ornament;
      if (!Object.keys(cell).length) return false;
    }
    if (cell.sound !== undefined && typeof cell.note === 'number') {
      var named = core.cellSoundOf(song, cell.sound, cell.note);
      if (named.sample !== undefined) {
        cell = Object.assign({}, cell, { sample: named.sample });
        delete cell.sound;
      } else played = true;
    } else if (cell.sound !== undefined && cell.note === undefined) {
      // An instrument named with no note: the instrument changes under the note held, as a cell's
      // `sample` with no note does (the song check takes no other sound without a note).
      var under = core.cellSoundOf(song, cell.sound, 60);
      if (under.sample !== undefined) {
        cell = Object.assign({}, cell, { sample: under.sample });
        delete cell.sound;
      }
    }
    var asCells = cell.hit !== undefined && !played && typeof cell.note === 'number';
    if (cell.hit !== undefined && !asCells) played = true;
    if (asCells) {
      cell = Object.assign({}, cell);
      delete cell.hit;
      var buzzBefore = buzzOf(chip);
    }
    if (played) {
      if (cell.volume !== undefined) ch.volume = cell.volume;
      if (typeof cell.note === 'number') {
        ch.previousNote = ch.note;
        ch.previousSlideAmount = ch.slideAmount;
        clearNoteState(ch);
        ch.note = cell.note;
        ch.sounding = true;
        ch.moveNote = null;
        ch.moveBuzz = null;
      }
      // A portamento beside a sound is the run's to play (soundRunOf): the glide from the note before.
      if (cell.effects) cell.effects.forEach(function (fx) { if (fx.type !== 'portamento') applyEffect(fx, ch, chip, state, song, period); });
      return true;
    }
    // Any other note ends the run (a note end only ends its note's hold: a
    // release's fade plays on in the run, FMT-036). A note with a
    // drum's turn is in the run.
    if (typeof cell.note === 'number' && !asCells) ch.soundRun = null;
    // A note with no envelope setting of its own takes its instrument's
    // envelope, if the instrument has one: read as if the cell named it.
    var envelope = cell.envelope;
    if (envelope === undefined && typeof cell.note === 'number') {
      envelope = instrumentEnvelopeOf(song, cell.sample !== undefined ? cell.sample : ch.sample, cell.note, period) || undefined;
    }
    if (envelope !== undefined) {
      if (envelope === 'off') {
        ch.envelopeOn = false;
      } else {
        chip.envelopePeriod = envelope.period;
        ch.envelopeOn = true;
        ch.envelopeAsk = { period: envelope.period, shape: envelope.shape };
        chip.shapeToWrite = envelope.shape;   // restarts the shape on this frame
        // CHOICE: "clear the envelope slide" is read as both the amount slid
        // so far and the slide itself (it stops), not the amount alone.
        chip.envelopeSlideAmount = 0;
        chip.envelopeSlideCounter = 0;
      }
      ch.ornamentPos = 0;
    }
    if (cell.sample !== undefined) ch.sample = cell.sample;
    if (cell.ornament !== undefined) {
      ch.ornament = cell.ornament;
      ch.ornamentPos = 0;
    }
    if (cell.noise !== undefined) chip.baseNoise = cell.noise;
    if (cell.volume !== undefined) ch.volume = cell.volume;

    if (cell.note !== undefined) {
      if (cell.note === 'off') {
        clearNoteState(ch);
        ch.sounding = false;
      } else if (cell.note === 'release') {
        startRelease(ch, cell);
      } else {
        // Remembered for a portamento on this same line.
        ch.previousNote = ch.note;
        ch.previousSlideAmount = ch.slideAmount;
        clearNoteState(ch);
        // Keep the slide (scene-features spec 0.2): the amount slid so far
        // stays; the slide goes on only where the cell names it again.
        if (cell.keepSlide === true) ch.slideAmount = ch.previousSlideAmount;
        ch.note = cell.note;
        ch.sounding = true;
      }
    }

    if (cell.effects) {
      for (var i = 0; i < cell.effects.length; i++) applyEffect(cell.effects[i], ch, chip, state, song, period);
    }
    if (asCells) {
      ch.runBuzz = buzzOf(chip);
      if (envelope === undefined || envelope === 'off') ch.runBuzz.shapeToWrite = NO_WRITE;
      Object.assign(chip, buzzBefore);
      return true;
    }
    return false;
  }

  function applyEffect(fx, ch, chip, state, song, period) {
    switch (fx.type) {
      case 'slide':
        ch.slideDelay = fx.delay;
        ch.slideStep = fx.step;
        // CHOICE: a delay of 0 means the slide never advances (the rule for
        // PT3 versions before 7; our exports are written as version 6).
        ch.slideCounter = fx.delay;
        ch.slideToTarget = false;
        ch.onOffCounter = 0;
        break;
      case 'portamento': {
        ch.slideDelay = fx.delay;
        ch.slideCounter = fx.delay;
        var step = Math.abs(fx.step);
        // The channel goes back to the note it had, and glides to the new one.
        ch.targetNote = ch.note;
        ch.note = ch.previousNote;
        ch.slideDistance = period(ch.targetNote) - period(ch.previousNote);
        // CHOICE: the slide left over from the previous note is the starting
        // point (the rule for PT3 version 6 and later; before that, 0).
        ch.slideAmount = ch.previousSlideAmount;
        ch.slideStep = (ch.slideDistance - ch.slideAmount) < 0 ? -step : step;
        ch.slideToTarget = true;
        ch.onOffCounter = 0;
        break;
      }
      case 'samplePosition': {
        // CHOICE: a position past the end of the sample is held at its last line.
        // (A song may have no instruments: then there is no line to go to.)
        // Every lane moves to that step together, each held at its last.
        var smp = core.instrumentOf(song, ch.sample);
        if (smp) IF.jump(formOf(smp), ch.lanePos, fx.line);
        break;
      }
      case 'ornamentPosition':
        ch.ornamentPos = Math.max(0, Math.min(fx.step, song.ornaments[ch.ornament].steps.length - 1));
        break;
      case 'onOff':
        ch.onTime = fx.on;
        ch.offTime = fx.off;
        ch.onOffCounter = fx.on;
        ch.slideCounter = 0;
        ch.slideAmount = 0;
        break;
      case 'envelopeSlide':
        chip.envelopeSlideDelay = fx.delay;
        chip.envelopeSlideStep = fx.step;
        chip.envelopeSlideCounter = fx.delay;
        break;
      case 'vibrato':
      case 'buzzVibrato':
      case 'move':
      case 'buzzMove': {
        // A move replaces any move on its target, from its step 0; a
        // depth or move of 0 stops it (EDT-021, compact-player-spec.md 19.3).
        var started = core.startMove(song, fx);
        if (core.MOVE_EFFECTS[fx.type] === 'note') ch.moveNote = started; else ch.moveBuzz = started;
        break;
      }
      case 'speed':
        // CHOICE: the new speed applies to the line it is on. The frame
        // countdown is set after the line is read (section 7, step 1), so
        // this line already lasts the new number of frames. A tempo (bpm)
        // sets its run of speeds, from its first (EDT-020, tempo.js).
        state.pace = core.effectPace(song, fx);
        break;
      default:
        break;
    }
  }

  // One frame of a run of notes naming song sounds, as the planner made it
  // (core.soundRunFrames): x = [tone period, volume register, mixer bits
  // (1 tone off, 2 noise off), noise period, buzz period, shape written,
  // shape in force]. The channel's tone, level and mixer bits are the
  // planner's; with the tone off its tone period stays the last one sent
  // (the planner's frames keep the last too). Its hiss sets the chip's one
  // noise period, by the song's noise order as any channel's does; its buzz
  // sets the chip's one buzz period, and its shape where the planner writes
  // it. Nothing is added to the buzz period from this channel.
  function playSoundFrame(ch, index, chip, x, r) {
    var toneOn = !(x[2] & 1);
    var noiseOn = !(x[2] & 2);
    if (toneOn) ch.tonePeriod = x[0];
    var noiseWant = null;
    var envelopeWant = null;
    if (noiseOn) {
      var rank = chip.noiseRanks[index];
      if (rank >= chip.noiseRank) {
        chip.frameNoiseOffset = x[3] - chip.baseNoise;
        chip.noiseRank = rank;
      }
      noiseWant = x[3] & 0x1f;
    }
    if (x[1] & 0x10) {
      chip.envelopePeriod = x[4];
      if (x[5] !== NO_WRITE) chip.shapeToWrite = x[5];
      envelopeWant = { period: x[4], shape: x[6] };
      addsTotal.add(envelopeWant);
    }
    r[index * 2] = ch.tonePeriod & 0xff;
    r[index * 2 + 1] = (ch.tonePeriod >> 8) & 0x0f;
    r[8 + index] = x[1];
    if (!toneOn) r[7] |= 1 << index;
    if (!noiseOn) r[7] |= 1 << (index + 3);
    chip.wants[index] = noiseWant === null && envelopeWant === null ? null : { noise: noiseWant, envelope: envelopeWant };
    return 0;
  }

  // The part the channel plays from a labelled cell on (for the mask of
  // labelled cells, chip.silenced): a cell with a note or a note end names
  // it by its label (a drum's cell the Drums, an echo's the echo, every
  // other its record's part); a cell with no note (a drum's turn, an
  // ornament) leaves the note held as it was; an unlabelled note none.
  function partOfCell(ch, pattern, channel, row, cell) {
    if (cell.note === undefined) return;
    var lab = core.labels.labelAt(pattern, { address: core.songChips.addressOf(channel), column: 0, row: row });
    var rec = lab && pattern.labels.notes ? pattern.labels.notes[lab.id] : null;
    ch.notePart = !lab ? null : lab.role === 'drum' ? 'drums' : lab.role === 'echo' ? 'echo' : rec ? rec.part : null;
  }

  // Works out one channel for one frame and writes its registers into r.
  // Returns the amount to add to this frame's envelope period.
  function playChannel(ch, index, chip, song, period, r) {
    // The part heard on the channel this frame, for the mask of labelled
    // cells (chip.silenced): a drum's turn of a run is the Drums', every
    // other frame the part of the labelled cell the channel plays.
    ch.heardPart = ch.notePart;
    if (ch.soundRun) {
      var run = ch.soundRun;
      if (run.drum && run.drum[run.at]) ch.heardPart = 'drums';
      if (run.at < run.frames.length) return playSoundFrame(ch, index, chip, run.frames[run.at++], r);
      // The run has played to its block's end, as a part's notes do.
      ch.soundRun = null;
      ch.sounding = false;
    }
    var envelopeAdd = 0;
    // A channel that is not sounding has volume 0 and both its mixer bits
    // clear, which the chip reads as "enabled": that is what a reference
    // player leaves there, and at volume 0 nothing is heard (section 17.2).
    var toneOn = true;
    var noiseOn = true;
    var volumeRegister = 0;
    // What this channel needs of the chip's one noise period and one
    // envelope this frame, for the sound quality check (OPT-004): the noise
    // period it would set, and the envelope period and shape it would have.
    var noiseWant = null;
    var envelopeWant = null;

    // A valid song may have no instruments at all. A note then has nothing
    // to play with, and its channel stays as silent as one not sounding.
    var sample = core.instrumentOf(song, ch.sample);
    if (ch.sounding && sample) {
      var ornament = song.ornaments[ch.ornament];
      // CHOICE: a sample can be changed in the middle of a note without the
      // note starting again, and the new sample may be shorter than the
      // place the old one had reached. The specification does not say what
      // then happens; the sample carries on from its loop line, as it would
      // after its last line. (An ornament always starts again when changed.)
      // The instrument in the one sound form (core.instrumentForm): its
      // lanes' steps this frame make the line, and move on, once a frame
      // played (compact-player-spec.md 18.3).
      var lanes = IF.frame(formOf(sample), ch.lanePos);
      if (ch.ornamentPos >= ornament.steps.length) ch.ornamentPos = ornament.loop;
      var line = lanes.line;

      // 1. tone
      var toneSum = line.pitch + ch.toneAccumulator;
      if (line.pitchAccumulates) ch.toneAccumulator = toneSum;
      // CHOICE: "kept to 12 bits" is read as wrapping (the low 12 bits), not
      // as holding at the largest period.
      // A move on the note is added after the sound, the ornament and the
      // slides (19.3 point 2).
      // (ch.arp: a chord's note in turn, above its lowest, for a chord of
      // part notes played as cells, core.cellColumn; never set on a cell.)
      ch.tonePeriod = (period(ch.note + ornament.steps[ch.ornamentPos] + (ch.arp || 0)) + toneSum + ch.slideAmount + core.moveStep(ch.moveNote)) & 0xfff;

      // 2. tone slide (takes effect from the next frame)
      if (ch.slideCounter > 0) {
        ch.slideCounter -= 1;
        if (ch.slideCounter === 0) {
          ch.slideAmount += ch.slideStep;
          ch.slideCounter = ch.slideDelay;
          if (ch.slideToTarget &&
              ((ch.slideStep < 0 && ch.slideAmount <= ch.slideDistance) ||
               (ch.slideStep >= 0 && ch.slideAmount >= ch.slideDistance))) {
            ch.note = ch.targetNote;
            ch.slideAmount = 0;
            ch.slideCounter = 0;
          }
        }
      }

      // 3. volume
      if (line.volumeSlide !== 0) {
        ch.volumeOffset += line.volumeSlide;
        if (ch.volumeOffset > 15) ch.volumeOffset = 15;
        if (ch.volumeOffset < -15) ch.volumeOffset = -15;
      }
      var lineVolume = line.volume + ch.volumeOffset;
      if (lineVolume < 0) lineVolume = 0;
      if (lineVolume > 15) lineVolume = 15;
      // A release (FMT-036) fades the level the note had, before the channel
      // volume scales it; its lines move on, without the buzz, as a song
      // sound's release plays (laneAsk).
      var releasing = ch.release;
      if (releasing) lineVolume = releasedLevel(releasing.from, ++releasing.k, releasing.step, releasing.frames);
      ch.heardLevel = lineVolume;
      volumeRegister = channelLevel(song, ch.volume, lineVolume);

      // 4. envelope flag
      if (line.env && ch.envelopeOn && !releasing) volumeRegister |= 0x10;

      // 5. noise or envelope offset
      if (line.noise) {
        var noiseSum = line.noiseOffset + ch.noiseOffset;
        if (line.offsetAccumulates) ch.noiseOffset = noiseSum;
        // CHOICE: channels are worked out in the order A, B, C, so when more
        // than one has noise on, the last of them sets the offset; a song's
        // noise order (song.noiseOrder) ranks them otherwise: the channel
        // ranked last of those with noise on this frame sets it.
        var rank = chip.noiseRanks[index];
        if (rank >= chip.noiseRank) {
          chip.frameNoiseOffset = noiseSum;
          chip.noiseRank = rank;
        }
        noiseWant = (chip.baseNoise + noiseSum) & 0x1f;
      } else {
        // CHOICE: PT3 keeps one offset per line, used for noise when noise is
        // on and for the envelope when it is off. So envOffset counts only on
        // a line with noise off, and noiseOffset only on a line with noise on.
        var envSum = (line.envOffset || 0) + ch.envOffset;
        if (line.offsetAccumulates) ch.envOffset = envSum;
        envelopeAdd = envSum;
      }
      if (line.env && ch.envelopeOn && ch.envelopeAsk && !releasing) {
        envelopeWant = { period: ch.envelopeAsk.period, shape: ch.envelopeAsk.shape };
        addsTotal.add(envelopeWant);
      }

      // 6. mixer
      toneOn = line.tone;
      noiseOn = line.noise;

      // The instrument's buzz shape, then its restart, after the note's own
      // buzz settings, on a channel whose buzz is on (18.3 point 4): a
      // restart writes the shape to be written this frame, else the one
      // last written.
      if (ch.envelopeOn && !releasing) {
        if (lanes.shape !== null) chip.shapeToWrite = lanes.shape;
        if (lanes.restart && chip.shapeToWrite === NO_WRITE) chip.shapeToWrite = chip.lastShape;
      }

      // 7. advance (the lanes moved on as they were read)
      ch.ornamentPos += 1;
      if (ch.ornamentPos >= ornament.steps.length) ch.ornamentPos = ornament.loop;
      // Faded to 0, the channel is as after a note off.
      if (releasing && lineVolume === 0) {
        clearNoteState(ch);
        ch.sounding = false;
      }
    }

    // on/off, whether sounding or not.
    // CHOICE: if the effect is cancelled while the channel is in its "off"
    // time, nothing switches the channel back on: it stays silent until the
    // next note.
    if (ch.onOffCounter > 0) {
      ch.onOffCounter -= 1;
      if (ch.onOffCounter === 0) {
        ch.sounding = !ch.sounding;
        ch.onOffCounter = ch.sounding ? ch.onTime : ch.offTime;
      }
    }

    // Moves, sounding or not: a buzz move's step this frame (the last
    // channel of A, B and C with one wins), then each move moves on.
    if (ch.moveBuzz) {
      chip.buzzMove = core.moveStep(ch.moveBuzz);
      chip.buzzMoves += 1;
    }
    core.moveOn(ch.moveNote);
    core.moveOn(ch.moveBuzz);

    r[index * 2] = ch.tonePeriod & 0xff;
    r[index * 2 + 1] = (ch.tonePeriod >> 8) & 0x0f;
    r[8 + index] = volumeRegister;
    // In register 7 a clear bit means "on", as on the chip.
    // CHOICE: its two top bits (the chip's input and output ports) are left at 0.
    if (!toneOn) r[7] |= 1 << index;
    if (!noiseOn) r[7] |= 1 << (index + 3);
    chip.wants[index] = noiseWant === null && envelopeWant === null ? null : { noise: noiseWant, envelope: envelopeWant };
    return envelopeAdd;
  }

  // ---- a run of notes naming song sounds (one song, one format; layout 14)
  // A column's notes naming a song sound (other than a palette instrument,
  // which a cell plays as its own) play as the planner plays a part's notes
  // with those sounds: from such a note, the column's following such notes
  // up to its next other note (or the block's end) are one run, planned as
  // a Tune part of those notes alone (core.soundRunFrames), and the channel
  // plays the run's frames. A note is held to the next note or note end in
  // its column; `off` cuts it, and after `release` its sound's fade (or the
  // release's own) plays on, to the next note or note end (FMT-036); the
  // block's end ends the run, as it ends a part's notes. Its
  // loudness is the cell's volume, else the column's. Cells under it that
  // hold no note leave it as it is.
  // The frames each row of a block of cells lasts from `pace`, a speed on
  // any column read as the sequencer reads it.
  function cellRowLengths(song, pattern, pace, chips, channelAt) {
    var out = [];
    var now = pace;
    var take = function (c) { if (c && c.effects) c.effects.forEach(function (fx) { if (fx.type === 'speed') now = core.effectPace(song, fx); }); };
    for (var row = 0; row < pattern.rows; row++) {
      for (var i = 0; i < chips.length; i++) {
        for (var k = 0; k < core.songChips.CHANNELS; k++) {
          take(core.songChips.cellsOfChannel(pattern, channelAt[i][k])[row]);
          for (var j = 0; j < chips[i].extra[k].length; j++) {
            var list = core.columnList(pattern, channelAt[i][k], j + 1);
            if (list) take(list[row]);
          }
        }
      }
      out.push(core.paceLength(now));
      now = core.paceNext(now);
    }
    return out;
  }
  // The frame each row starts on, and one past the last.
  function startsOf(lengths) {
    var out = [0];
    lengths.forEach(function (n) { out.push(out[out.length - 1] + n); });
    return out;
  }
  // The run from `row` of the column `list`: { frames, at, from, end (the
  // row after its last), pattern, buzz (true where it plays the buzz) }.
  // `volume`: the column's volume once the first note is read.
  // A drum's turn (`hit`) in the run plays as the planner plays a drum
  // taking turns with a part note on its channel (turnFrames, from the
  // lanes; core.soundRunFrames for a sound the lanes do not hold yet): the
  // drum from its frame, its attack only while a note is held unless it
  // holds whole: true, then the note held starts again from its attack, or
  // carries on with carryOn: true; a note started again after it has ended
  // stays silent. A kit drum named as a note's sound is a hit there at the
  // note's loudness, the note before it ended. A cell starting late (`delay`)
  // is read that many frames into its step (lateOf).
  // A note an instrument plays, with a drum's turn before it, is in the run
  // too, and so is the note the column holds where a run starts at a drum's
  // turn with no note (`asCells`: { held, note, frames }): the planner takes
  // their frames as the cells play them (asCells.frames, the column read on
  // without its hits), as it takes a part note's in an instrument
  // (core.blockPlan), so the drum takes its turn and the note goes on by the
  // hit's rules, never cut.
  // A note naming a sound with a portamento (SND-028) glides from the note
  // before on the column, as the planner glides a part note (scene-plan.js
  // portaState): the note before in the run, else `before` (the column's last
  // note before the run, { note, on (its first frame, counted from the run's
  // start, 0 or before), toneSlide, porta }, or null: then it plays its own
  // note); the run gives back its last note as the next run's (`last`).
  function soundRunOf(song, list, row, starts, volume, patternIndex, asCells, before) {
    var at = function (r) { return starts[r] + lateOf(list[r], starts[r + 1] - starts[r]); };
    var at0 = at(row);
    var notes = [];
    var hits = [];
    var open = null;
    // The last note, held or ended, which a note end after it ends again.
    var last = null;
    var end = list.length;
    var endAt = starts[list.length];
    var v = volume;
    var inCells = [];
    var taken = [];
    if (asCells && asCells.held) { open = { on: 0, note: asCells.note, loudness: v }; notes.push(open); inCells.push(open); last = open; }
    for (var r = row; r < list.length; r++) {
      var c = list[r];
      if (!c) continue;
      var named = c.sound !== undefined && typeof c.note === 'number' ? core.cellSoundOf(song, c.sound, c.note) : null;
      var plays = (!!named && (named.sound !== undefined || named.drum !== undefined)) || c.hit !== undefined;
      if (r > row && typeof c.note === 'number' && !plays) { end = r; endAt = at(r); break; }
      var here = at(r) - at0;
      if (r > row && c.volume !== undefined) v = c.volume;
      if (c.note !== undefined && open) { open.off = here; open = null; }
      // A note end (FMT-036): `off` cuts the note, `release` fades it by its
      // sound's release or the cell's own, each from its frame (noteEnds).
      if (core.isNoteEnd(c.note) && last) (last.ends = last.ends || []).push(noteEndOf(c, here));
      if (typeof c.note === 'number') last = null;
      if (named && named.sound !== undefined) {
        open = { on: here, note: c.note, loudness: v, sound: named.sound };
        if (named.form) open.form = named.form;
        if (named.lite) open.lite = named.lite;
        // The note's own ornament (FMT-038): the steps it plays in turn.
        var own = ornamentOf(song, c.ornament);
        if (own) open.ornament = [{ at: here, steps: own.steps, loop: own.loop }];
        var porta = Array.isArray(c.effects) ? c.effects.filter(function (fx) { return fx && fx.type === 'portamento'; })[0] : null;
        if (porta) open.portamento = { delay: porta.delay, step: Math.abs(porta.step) };
        notes.push(open);
        last = open;
      }
      if (named && named.drum !== undefined) hits.push({ on: here, drum: named.drum, loudness: v, whole: false, carryOn: false });
      // A later cell with no note (a drum's turn, a release, or the
      // ornament alone) changes the ornament of the note naming a sound it
      // goes on (FMT-038): from its frame, its steps from the first. The
      // run takes it (taken), so the column's own ornament stays as it was.
      if (c.note !== 'off' && typeof c.note !== 'number' && c.ornament !== undefined && (open || last) && !(open || last).played) {
        var to = open || last;
        var orn = ornamentOf(song, c.ornament);
        (to.ornament = to.ornament || []).push(orn ? { at: here, steps: orn.steps, loop: orn.loop } : { at: here, steps: [0], loop: 0 });
        taken.push(c);
      }
      if (asCells && typeof c.note === 'number' && c.hit !== undefined && !(named && (named.sound !== undefined || named.drum !== undefined))) {
        open = { on: here, note: c.note, loudness: v };
        notes.push(open);
        inCells.push(open);
        last = open;
      }
      // A roll (FMT-035): the drum from its first frame again on each frame
      // core.rollFrames spaces through the step from the hit's start (after
      // its delay), every quick hit with the written hit's drum, loudness
      // and rules; a step of one frame left plays one hit.
      if (c.hit !== undefined) {
        var h = core.cellHitOf(song, c.hit);
        var quick = core.rollFrames(starts[r + 1] - at(r), h.roll);
        for (var q = 0; q < quick.length; q++) hits.push({ on: here + quick[q], drum: h.drum, loudness: h.loudness, whole: h.whole, carryOn: h.carryOn });
      }
    }
    var length = endAt - at0;
    if (open) open.off = length;
    if (inCells.length) {
      var heard = asCells.frames(at, row, end, length);
      // A note the cells play is heard to its end, or through its release
      // (the cells play it) to the next note.
      inCells.forEach(function (n) {
        var k = notes.indexOf(n);
        var until = n.ends && n.ends.some(function (e) { return !e.cut; }) ? (k + 1 < notes.length ? notes[k + 1].on : length) : n.off;
        n.played = heard.slice(n.on, until);
      });
    }
    // One play path (FMT-032): a run whose every note's sound the lane form
    // holds (a note the cells play included, and its drums' turns) is played
    // from the lanes (laneRunFrames); the rest still by the planner (a glide
    // from the note before).
    var forms = laneFormsOf(song, notes);
    var glide = glidesOf(song, notes, before);
    // drumAt: the frames a drum takes its turn on (the mask of labelled cells reads them).
    var drumAt = forms && hits.length ? [] : null;
    var frames = forms ? laneRunFrames(song, notes, length, forms, hits, glide, drumAt) : core.soundRunFrames(song, notes, length, hits, before);
    var lastNote = notes.length ? notes[notes.length - 1] : null;
    var ends = lastNote ? { note: lastNote.note, on: lastNote.on, toneSlide: null, porta: glide && lastNote.portamento ? glide.state(notes.length - 1) : null } : null;
    return { frames: frames, drum: drumAt, at: 0, from: row, end: end, pattern: patternIndex, last: ends, taken: taken, buzz: frames.some(function (x) { return (x[1] & 0x10) !== 0; }) };
  }
  // A song ornament by its number, or null for none (0, the empty one, or
  // one that is not there).
  function ornamentOf(song, n) {
    if (typeof n !== 'number' || n <= 0 || !Array.isArray(song.ornaments)) return null;
    var o = song.ornaments[n];
    return o && Array.isArray(o.steps) && o.steps.length ? o : null;
  }
  // The semitones a run note's ornament adds `f` frames into the run, the
  // note (re)started on frame `start` (its first frame, or the frame after
  // a drum's turn it starts again from): the ornament in force there (the
  // note's own, or the last later cell's that changed it), from its first
  // step at the later of the two, on one step a frame, looping at its loop
  // (FMT-038). 0 for a note with none.
  function ornamentStep(spans, f, start) {
    if (!spans) return 0;
    var x = null;
    for (var i = 0; i < spans.length; i++) if (spans[i].at <= f) x = spans[i];
    if (!x) return 0;
    var pos = f - Math.max(start, x.at);
    var n = x.steps.length;
    return pos < n ? x.steps[pos] : x.steps[x.loop + (pos - x.loop) % (n - x.loop)];
  }
  core.ornamentStep = ornamentStep;
  // The glides of a run's notes (SND-028), by the planner's own rule
  // (allocator.scenePlan.portaState and portaAt), the periods with the song's
  // detune at its clock: { state(k), at(k, a) (the note the channel plays and
  // the amount slid at age a of note k's glide, or null) }, or null where no
  // note of the run glides.
  function glidesOf(song, notes, before) {
    var SP = App.allocator && App.allocator.scenePlan;
    if (!SP || !notes.some(function (n) { return !!n.portamento; })) return null;
    var clock = song.target.clock;
    var detune = core.detuneOf(song);
    var periodOf = function (ctx, note, cents) { return notePeriod(note, cents || 0, detune, clock); };
    var run = { notes: notes, before: before || null };
    var noteBefore = function (ctx, q, i) {
      var n = q.notes[i];
      return { note: n.note, on: n.on, toneSlide: null, porta: n.portamento ? SP.portaState(null, q, i, noteBefore, periodOf) : null };
    };
    return {
      state: function (k) { return SP.portaState(null, run, k, noteBefore, periodOf); },
      at: function (k, a) { return notes[k].portamento ? SP.portaAt(null, run, k, a, noteBefore, periodOf) : null; }
    };
  }
  // The lane form of each note's sound (core.soundForm), for the song's chip
  // clock, and of the Lite version a note names (a cell's lite: true):
  // { own (null for a note the cells play), lite (by note, where it names
  // one) }, or null where a note plays a sound the lane form does not hold yet.
  function laneFormsOf(song, notes) {
    if (!notes.length || !core.soundForm) return null;
    var clock = song.target.clock;
    var own = [];
    var lite = null;
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.played) { own.push(null); continue; }
      // The lanes the song stores the sound as (FMT-032), else (a part's
      // own sound, not in the song) its lanes written for the clock.
      var form = n.form || core.soundForm.of(n.sound, clock);
      if (!form) return null;
      own.push(form);
      if (n.lite) {
        var l = core.soundForm.of(n.lite, clock);
        if (!l) return null;
        (lite = lite || [])[i] = l;
      }
    }
    return { own: own, lite: lite };
  }
  // The frames of a run of notes in the lane form, in the run's frame form
  // (playSoundFrame), with its drums' turns (`hits`, soundRunOf). Each
  // hit's rules (whole, carryOn) hold from its frame to the next hit's (the
  // first hit's before it): the run is played under each rules in use, and
  // each frame comes from the rules in force there. A note naming its
  // sound's Lite version (another part holds the one buzz) plays the Lite
  // version on every frame its own sound would play the buzz, and its own
  // sound on the others. x[6], the shape in force, is the last shape
  // written in the run.
  var ruleKey = function (h) { return (h.whole ? 'w' : '') + (h.carryOn ? 'c' : ''); };
  function laneRunFrames(song, notes, length, forms, hits, glide, drumAt) {
    var keys = {};
    var rulesAt = new Array(length);
    var first = hits.length ? ruleKey(hits[0]) : '';
    for (var g = 0; g < length; g++) rulesAt[g] = first;
    keys[first] = true;
    hits.forEach(function (h, k) {
      var key = ruleKey(h);
      keys[key] = true;
      var end = k + 1 < hits.length ? hits[k + 1].on : length;
      for (var f = h.on; f < end && f < length; f++) rulesAt[f] = key;
    });
    var liteForms = forms.lite ? forms.own.map(function (x, k) { return forms.lite[k] || x; }) : null;
    var own = {};
    var standIn = {};
    var turnsOf = {};
    Object.keys(keys).forEach(function (key) {
      own[key] = turnFrames(song, notes, length, forms.own, hits, key, glide, turnsOf[key] = []);
      if (liteForms) standIn[key] = turnFrames(song, notes, length, liteForms, hits, key, glide);
    });
    var out = new Array(length);
    var i = -1;
    var inForce = 0;
    for (var f = 0; f < length; f++) {
      while (i + 1 < notes.length && notes[i + 1].on <= f) i++;
      var x = own[rulesAt[f]][f];
      if (liteForms && i >= 0 && notes[i].lite && (x[1] & 0x10)) x = standIn[rulesAt[f]][f];
      if (x[5] !== NO_WRITE) inForce = x[5];
      x[6] = inForce;
      out[f] = x;
      if (drumAt) drumAt[f] = turnsOf[rulesAt[f]][f] === true;
    }
    return out;
  }
  var TONE_ONLY = { tone: true };
  var NO_PITCH = {};
  // The tone period of a note with the song's detune and `cents` more.
  function notePeriod(note, cents, detune, clock) {
    return core.periodForFrequency(core.noteToFrequency(note + (cents + detune) / 100), clock);
  }
  // The way a note plays: its range's, or the Lite version for the whole
  // note where the buzz would be out of tune (more than
  // core.BUZZ_TUNING_CENTS off the note as written, with the song's
  // detune), or its formant gate would sweep too fast, and the sound marks
  // that its Lite version stands in (buzz.outOfTuneLite).
  function noteWay(form, note, clock, detune) {
    var w = core.soundForm.wayOf(form, note);
    var b = w.buzz;
    if (b && w.lite && b.outOfTuneLite) {
      var out = !b.free && Math.abs(core.buzzCentsOut(core.noteToFrequency(note + detune / 100), clock, b.shape, b.ratio || 1)) > core.BUZZ_TUNING_CENTS;
      if (out || (b.gate && noteGate(b, note, clock, detune) === null)) return w.lite;
    }
    return w;
  }
  // The formant gate of a note (core.gateTone) from its written note's
  // buzz period: { n, ... }, or null where no n sweeps slowly enough.
  function noteGate(b, note, clock, detune) {
    var ep = core.buzzPeriodForNote(notePeriod(note, 0, detune, clock), b.shape, b.ratio || 1) + (b.detune || 0);
    return core.gateTone(Math.max(1, ep), b.shape, b.gate, clock, b.gateSweep);
  }
  // What a note asks of the channel `a` frames into its sound, held for
  // `held` frames from there: { tone (or null), noise (or null), level (the
  // volume register), env ({ period, shape, restart, last }: the buzz, or
  // null), levelOnly }, or null where it is silent. Each frame reads the
  // lanes at the note's age. A cents step, with the vibrato's cents at the
  // machine's frame rate (`rate`) added before it, is worked out into a
  // period for the note (with the song's detune), a fixed period is played
  // as it is (no vibrato); the level is scaled by the cell's volume
  // (channelLevel); after the note is held it fades by its sound's release.
  // A frame at level 0 or muted (a gate's silent frame) is silent.
  // While the note is held, a frame whose buzz lane is on plays the buzz
  // with the hiss its switches give and the tone only where the buzz frame
  // says, at its pitch plus toneDetune (or, with a formant gate, n times the
  // buzz's pitch); its buzz period is the note's (ratio times the tone's, or
  // the written note's with atNote, its vibrato kept) or the fixed one,
  // with the detune and the frame's add, swept over the note; `restart` where the frame starts
  // the buzz again; `last` on the last frame of a buzz marked endLow.
  // A note end read in a run (FMT-036): { at (its frame in the run), cut
  // (off), step (the cell's own frames a step), frames (its whole length) }.
  function noteEndOf(c, at) {
    var e = { at: at };
    if (c.note === 'off') e.cut = true;
    else if (c.releaseFrames) e.frames = c.releaseFrames;
    else if (c.release) e.step = c.release;
    return e;
  }
  // The level of a note `k` frames after its hold (0 on the frame its hold
  // ends), from `held` (its level on the hold's last frame), by its note
  // ends: each fades (or cuts) from the level the note had on the frame
  // before it, by its own step or length, else the sound's release
  // (`release`). A note whose hold no note end ended fades by its sound's
  // release, as before.
  function endedLevel(n, held, k, release) {
    var ends = n.ends;
    if (!ends || !ends.length) return releasedLevel(held, k + 1, release, 0);
    var first = ends[0].at;
    var f = first + k;
    var from = held;
    var j = 0;
    while (j + 1 < ends.length && ends[j + 1].at <= f) {
      from = endFade(ends[j], from, ends[j + 1].at - ends[j].at, release);
      j++;
    }
    return endFade(ends[j], from, f - ends[j].at + 1, release);
  }
  function endFade(e, from, k, release) {
    return e.cut ? 0 : releasedLevel(from, k, e.step || release, e.frames || 0);
  }
  // `porta` (or null): the note's glide at this age ({ note, amount }): the
  // tone is heard from that note with the amount added (12 bits), the buzz
  // keeps the written note, as the planner plays a portamento.
  // `pitch` (optional): the note this frame plays (the note plus its
  // ornament's step, FMT-038), else the note's own.
  function laneAsk(song, n, w, gate, a, held, detune, rate, porta, played) {
    var at = played === undefined ? n.note : played;
    var clock = song.target.clock;
    var lanes = w.lanes;
    var step = core.soundForm.step;
    var sw = lanes.switches ? step(lanes.switches, a) : TONE_ONLY;
    var p = lanes.pitch ? step(lanes.pitch, a) : NO_PITCH;
    var bz = a < held && lanes.buzz ? step(lanes.buzz, a) : null;
    // The vibrato's cents at this age and the machine's frame rate, before
    // the lane's own cents (the slide), as the planner adds them.
    var vib = w.vibrato ? core.soundForm.vibratoCents(w.vibrato, a, rate) : 0;
    var pitchOf = function (note) { return p.fixedPeriod !== undefined ? p.fixedPeriod : notePeriod(note + (p.semitones || 0), vib + (p.cents || 0), detune, clock); };
    var pitch = function () { return pitchOf(at); };
    var gliding = !!porta;
    var heardPitch = function () { return gliding && porta.note !== n.note ? pitchOf(porta.note + at - n.note) : pitch(); };
    var slid = function (t) { return t !== null && gliding ? (t + porta.amount) & 0xfff : t; };
    var noise = sw.noise ? (lanes.noise ? step(lanes.noise, a) : 0) : null;
    if (bz && bz.shape !== undefined) {
      var b = w.buzz;
      var heard = gliding ? heardPitch() : pitch();
      var written = gliding ? pitch() : heard;
      var shape = bz.shape;
      var period = b.fixedPeriod !== undefined && (core.isOneShotShape(shape) || !core.isOneShotShape(b.shape)) ? b.fixedPeriod
        : core.buzzPeriodForNote(b.atNote ? notePeriod(at, vib, detune, clock) : written, shape, b.ratio || 1);
      period += (b.detune || 0) + (bz.add || 0);
      if (b.sweep) { var half = held / 2; period = Math.round(period * (1 + b.sweep * (a < half ? a / half : (held - a) / half))); }
      period = Math.max(1, Math.min(65535, period));
      var t = bz.tone ? Math.max(1, heard + (b.toneDetune || 0)) : null;
      if (gate) t = Math.max(1, Math.min(4095, Math.round((core.isTriangleShape(b.shape) ? 32 : 16) * period / gate.n)));
      t = slid(t);
      return { tone: t, noise: noise, level: 15, env: { period: period, shape: shape, restart: !!bz.restart, last: !!b.endLow && a === held - 1 } };
    }
    var level;
    if (a < held) level = step(lanes.volume, a);
    else level = endedLevel(n, step(lanes.volume, held - 1), a - held, w.release);
    var loud = n.loudness === undefined || n.loudness === null ? 15 : n.loudness;
    var reg = channelLevel(song, loud, level);
    if (reg <= 0 || sw.mute) return null;
    return { tone: sw.tone ? slid(heardPitch()) : null, noise: noise, level: reg, env: null, levelOnly: !!sw.levelOnly };
  }
  // The ask of a note the cells play (played: its frames as the cells play
  // them) at frame f of the run: the registers the cells give, as they are,
  // going on by the frame whatever turns are taken; silent where its volume
  // register is 0. Its tone period is written even with the tone off, and
  // its volume register and shape writes as the cells give them.
  function playedAsk(n, f) {
    var x = n.played[f - n.on];
    if (!x || (x[1] & 0x1f) === 0) return null;
    var ask = { tone: x[2] & 1 ? null : x[0], period: x[0], noise: x[2] & 2 ? null : x[3], level: x[1] & 15, vol: x[1], env: null };
    if (x[1] & 0x10) ask.env = { period: x[4], shape: x[6], restart: x[5] !== NO_WRITE, writes: x[5] };
    if (ask.tone === null && ask.noise === null && !ask.env) ask.levelOnly = true;
    return ask;
  }
  // The run's frames under one hit's rules (ruleKey). Each frame is the
  // note's ask, or the newest drum hit's while it sounds, by the turn rules
  // (planner rules, drums on a part note's channel): without `whole` (w) a
  // drum keeps only its first core.DRUM_ATTACK frames while a note is held,
  // its whole sound where none is; after a drum the note held starts again
  // from its attack, or carries on as if it had not stopped with `carryOn`
  // (c); a note started again after it has ended stays silent. Of two hits
  // on one frame the drum of higher core.DRUM_TURN_RANK plays. A drum's
  // level is its hit's loudness times its frame's level, by the plain rule.
  // Then the channel's registers: a frame with neither tone, noise, buzz
  // nor a level alone is silent; the tone, noise and buzz periods sent last
  // stay where they are; the buzz shape is written where the ask restarts
  // it, where it changes and where the buzz comes back after a frame
  // without it (a note the cells play writes it only where its cells do);
  // a buzz marked endLow ends at the low point of its wave (lowEndOf).
  // A note's glide (`glide`, glidesOf) plays from its written start only: a
  // note started again after a drum's turn plays its own note, as the
  // planner plays it.
  function turnFrames(song, notes, length, forms, hits, rules, glide, turns) {
    var clock = song.target.clock;
    var rate = core.frameRate(core.plannedMachine(song.target.machine));
    var detune = core.detuneOf(song);
    var attackOnly = rules.indexOf('w') === -1;
    var carryOn = rules.indexOf('c') !== -1;
    // The ways and gates of the notes, worked out once a note, and for a
    // note with an ornament once a pitch it plays (FMT-038: each frame
    // plays as the note plus the step would, its range, buzz and gate
    // included).
    var ways = notes.map(function (n, k) { return forms[k] ? noteWay(forms[k], n.note, clock, detune) : null; });
    var gates = ways.map(function (w, k) { return w && w.buzz && w.buzz.gate ? noteGate(w.buzz, notes[k].note, clock, detune) : null; });
    var pitched = notes.map(function () { return {}; });
    var wayAt = function (k, note) {
      var kept = pitched[k][note];
      if (!kept) {
        var w = noteWay(forms[k], note, clock, detune);
        kept = pitched[k][note] = { way: w, gate: w.buzz && w.buzz.gate ? noteGate(w.buzz, note, clock, detune) : null };
      }
      return kept;
    };
    var rank = function (h) { var r = core.DRUM_TURN_RANK[h.drum.role]; return r === undefined ? 1 : r; };
    var order = hits.map(function (h, k) { return { h: h, k: k }; });
    order.sort(function (x, y) { return x.h.on - y.h.on || rank(x.h) - rank(y.h); });
    // Each drum's frames as its lanes play them (the one sound form,
    // core.soundForm.drumPlayed), at the song's clock.
    var drumFrames = order.map(function (o) { return core.soundForm.drumPlayed(core.soundForm.drumFormOf(o.h.drum, clock)); });
    var scaled = function (loud, level) { return Math.round(loud * level / 15); };
    var ask = function (k, f, a) {
      var n = notes[k];
      var start = f - a;
      if (start >= n.off) return null;
      if (n.played) return playedAsk(n, f);
      var porta = glide && a === f - n.on ? glide.at(k, a) : null;
      var step = ornamentStep(n.ornament, f, start);
      if (step) {
        var at = wayAt(k, n.note + step);
        return laneAsk(song, n, at.way, at.gate, a, n.off - start, detune, rate, porta, n.note + step);
      }
      return laneAsk(song, n, ways[k], gates[k], a, n.off - start, detune, rate, porta);
    };
    var out = new Array(length);
    var tone = 0;
    var noise = 0;
    var buzzPeriod = 0;
    var lastShape = null;
    var i = -1;
    var d = -1;
    var back = -1;
    var wasDrum = false;
    var cut = -1;
    for (var f = 0; f < length; f++) {
      while (i + 1 < notes.length && notes[i + 1].on <= f) i++;
      while (d + 1 < order.length && order[d + 1].h.on <= f) d++;
      var x = null;
      // The newest hit, while its drum sounds and it is not cut.
      if (d >= 0 && d !== cut) {
        var hit = order[d].h;
        var age = f - hit.on;
        var fr = drumFrames[d][age];
        if (fr && attackOnly && age >= core.DRUM_ATTACK && i >= 0 && f < notes[i].off) { cut = d; fr = null; }
        // A drum frame at level 0 is no turn: the note plays there.
        var level = fr ? scaled(hit.loudness === undefined ? 15 : hit.loudness, fr.level) : 0;
        if (level > 0) {
          wasDrum = true;
          if (turns) turns[f] = true;
          out[f] = registersOf({ tone: fr.tone, noise: fr.noise, level: level, env: null });
          continue;
        }
      }
      if (wasDrum) { wasDrum = false; back = f; }
      if (i >= 0) x = carryOn ? ask(i, f, f - notes[i].on) : ask(i, f, f - Math.max(notes[i].on, back));
      out[f] = registersOf(x);
      if (x && x.env && x.env.last) lowEndOf(out, f, clock, rate);
    }
    return out;
    // One frame's registers from the ask (planner registers, one channel).
    function registersOf(a) {
      if (!a || (a.tone === null && a.noise === null && !a.env && !a.levelOnly)) {
        lastShape = null;
        return [tone, 0, 3, noise, buzzPeriod, NO_WRITE, 0];
      }
      var written = a.period !== undefined ? a.period : a.tone;
      if (written !== null) tone = written;
      if (a.noise !== null) noise = a.noise;
      var mixer = (a.tone === null ? 1 : 0) | (a.noise === null ? 2 : 0);
      if (!a.env) {
        lastShape = null;
        return [tone, a.vol !== undefined ? a.vol : a.level, mixer, noise, buzzPeriod, NO_WRITE, 0];
      }
      var e = a.env;
      var again = e.writes === undefined && lastShape !== e.shape;
      var shape = e.writes !== undefined && e.writes !== NO_WRITE ? e.writes : core.buzzWrittenShape(e.shape);
      lastShape = e.shape;
      buzzPeriod = e.period;
      return [tone, a.vol !== undefined ? a.vol : 0x10, mixer, noise, e.period, e.restart || again ? shape : NO_WRITE, 0];
    }
  }
  // The note's last buzz frame h of a sound marked endLow: its buzz period,
  // and where that is not enough the one or two frames' before it, moved
  // so its wave ends the frame as low as it can (core.soundForm.lowEndMoves,
  // as the planner moves it). Only frames after the shape was written in
  // the run, with the buzz heard, no noise and the same period, move.
  function lowEndOf(out, h, clock, rate) {
    var from = h;
    while (from >= 0 && out[from][5] === NO_WRITE) from--;
    if (from < 0) return;
    var asked = out[h][4];
    var movable = function (f) { var y = out[f]; return f > from && (y[1] & 0x10) !== 0 && (y[2] & 2) !== 0 && y[4] === asked; };
    var most = 0;
    while (most < core.soundForm.LOW_END_FRAMES && movable(h - most)) most++;
    var moved = core.soundForm.lowEndMoves(clock, rate, out[from][5], from, h, most, asked, function (f) { return out[f][4]; });
    moved.forEach(function (period, k) { out[h + 1 - moved.length + k][4] = period; });
  }
  // A cell starting late, as read on its frame: without its speed (read at
  // the step's start, speedNow) or its delay.
  function latePart(cell) {
    var out = Object.assign({}, cell);
    delete out.delay;
    if (Array.isArray(cell.effects)) {
      out.effects = cell.effects.filter(function (fx) { return !fx || fx.type !== 'speed'; });
      if (!out.effects.length) delete out.effects;
    }
    return out;
  }
  // A copy of a channel's state: its lists and objects copied, so that
  // reading it on leaves the channel as it was.
  function copyPlain(x) {
    if (Array.isArray(x)) return x.map(copyPlain);
    if (ArrayBuffer.isView(x)) return x.slice();
    if (!x || typeof x !== 'object') return x;
    var out = {};
    Object.keys(x).forEach(function (k) { out[k] = copyPlain(x[k]); });
    return out;
  }

  // ---- a song played again from what an earlier play kept (options.keep,
  // options.reuse; J6c, one-format.md 5.4, UIX-024)
  // Whether two kept values are the same: plain data compared by value, the
  // same object at once (a sound run's frames, its cells), a function by kind
  // (the state's only functions are made fresh for each note, from its data).
  // d (optional): a's frames counted d on from b's (heardFrame): a glide's
  // note before (a channel's glideFrom, SND-028), placed on that count, is
  // the same where it lies d frames later; every other value as it is.
  function sameKept(a, b, d) {
    if (a === b) return true;
    if (typeof a !== typeof b) return false;
    if (typeof a === 'function') return true;
    if (!a || !b || typeof a !== 'object') return a !== a && b !== b;
    var i;
    if (ArrayBuffer.isView(a)) {
      if (!ArrayBuffer.isView(b) || a.length !== b.length) return false;
      for (i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (i = 0; i < a.length; i++) if (!sameKept(a[i], b[i], d)) return false;
      return true;
    }
    // A field left undefined is as one not there (every read of it is the same).
    var ka = Object.keys(a).filter(function (k) { return a[k] !== undefined; });
    var kb = Object.keys(b).filter(function (k) { return b[k] !== undefined; });
    if (ka.length !== kb.length) return false;
    for (i = 0; i < ka.length; i++) {
      var x = a[ka[i]];
      var y = b[ka[i]];
      if (d && ka[i] === 'glideFrom' && x && y && typeof x === 'object' && typeof y === 'object') {
        if (x.at !== y.at + d || !sameKept(Object.assign({}, x, { at: 0 }), Object.assign({}, y, { at: 0 }))) return false;
      } else if (!sameKept(x, y, d)) return false;
    }
    return true;
  }
  // A kept state with every frame counted d on (sameKept's d): heardFrame
  // and each channel's glideFrom; the rest shared with k, which is never changed.
  function movedChannel(ch, d) {
    return ch.glideFrom ? Object.assign({}, ch, { glideFrom: Object.assign({}, ch.glideFrom, { at: ch.glideFrom.at + d }) }) : ch;
  }
  function movedKept(k, d) {
    if (!d) return k;
    var out = Object.assign({}, k, { heardFrame: k.heardFrame + d });
    out.chips = k.chips.map(function (chip) {
      var x = Object.assign({}, chip);
      x.channels = chip.channels.map(function (ch) { return movedChannel(ch, d); });
      x.extra = chip.extra.map(function (list) { return list.map(function (ch) { return movedChannel(ch, d); }); });
      return x;
    });
    return out;
  }

  // ---- a list made of stretches of other lists (a play that keeps)
  // A rope: [{ a, x, y, s }], list a from x to y, each entry as it is or,
  // where s is not 0, a copy with its frame s frames on (a row, an event).
  // A rope and the lists it names are never changed once made.
  function ropeLength(rope) {
    var n = 0;
    for (var i = 0; i < rope.length; i++) n += rope[i].y - rope[i].x;
    return n;
  }
  // A stretch put on the end of a rope being made (joined to the last where it carries it on).
  function ropePut(into, a, x, y, s) {
    if (x >= y) return;
    var last = into[into.length - 1];
    if (last && last.a === a && last.y === x && last.s === s) last.y = y;
    else into.push({ a: a, x: x, y: y, s: s });
  }
  // The part of `rope` from x to y put on the end of `into`, its frames s more on.
  function ropeAdd(into, rope, x, y, s) {
    var at = 0;
    for (var i = 0; i < rope.length && at < y; i++) {
      var g = rope[i];
      var n = g.y - g.x;
      var from = Math.max(x, at);
      var to = Math.min(y, at + n);
      if (from < to) ropePut(into, g.a, g.x + from - at, g.x + to - at, g.s + s);
      at += n;
    }
  }
  // A rope as one new plain list.
  // The list most of it lies in at its own places (a play taken from the
  // last with one block played again) is copied whole once and every other
  // stretch written over the copy.
  function ropeFlat(rope) {
    var n = 0;
    var base = null;
    var most = 0;
    var i;
    for (i = 0; i < rope.length; i++) {
      var h = rope[i];
      if (!h.s && h.x === n && h.y - h.x > most) { base = h.a; most = h.y - h.x; }
      n += h.y - h.x;
    }
    var out = base ? base.slice(0, n) : [];
    var at = 0;
    for (i = 0; i < rope.length; i++) {
      var g = rope[i];
      var len = g.y - g.x;
      var k;
      if (g.s) for (k = 0; k < len; k++) out[at + k] = Object.assign({}, g.a[g.x + k], { frame: g.a[g.x + k].frame + g.s });
      else if (g.a !== base || g.x !== at) for (k = 0; k < len; k++) out[at + k] = g.a[g.x + k];
      at += len;
    }
    return out;
  }
  function ropeOf(list) { return list.length ? [{ a: list, x: 0, y: list.length, s: 0 }] : []; }
  // The most stretches a kept time through's rope holds before it is made
  // one list again: a bound on the work of taking from it, any number
  // giving the same frames [A: a round figure; one slice adds two at most].
  var ROPE_MOST = 32;
  // What a kept time through (w) kept at a position: { pattern, kept (the
  // state it starts with), mark (where it starts on the lists) }, or
  // undefined. Where it took its tail from the first time through
  // (w.tail: { from, src, d, base, srcBase }), worked out from that one's
  // when first asked, every frame d on and the marks moved to its own.
  function keptAt(w, q) {
    var r = w.at[q];
    if (r || !w.tail || q < w.tail.from) return r;
    var t = w.tail;
    var s = t.src.at[q];
    if (!s) return s;
    var mark = {};
    Object.keys(t.base).forEach(function (k) {
      mark[k] = Array.isArray(t.base[k]) ? t.base[k].map(function (v, ci) { return v + s.mark[k][ci] - t.srcBase[k][ci]; }) : t.base[k] + s.mark[k] - t.srcBase[k];
    });
    r = { pattern: s.pattern, kept: movedKept(s.kept, t.d), mark: mark };
    w.at[q] = r;
    return r;
  }
  // The state a kept time through (w) starts position q with: the one kept
  // there, or, where it stopped at q (sequenceSong's ahead), its state at the end.
  function keptHere(w, q) {
    var r = keptAt(w, q);
    if (r) return r.kept;
    if (w.stoppedAt === q) return w.end;
    throw new RangeError('nothing kept at position ' + q);
  }
  // A channel's fields put back into the channel itself (so what holds the
  // channel holds it still), each as copyFields copies it.
  function putFields(into, from) {
    Object.keys(into).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(from, k)) delete into[k]; });
    var copied = copyFields(from);
    Object.keys(copied).forEach(function (k) { into[k] = copied[k]; });
  }
  // What a song plays besides its blocks, as text: everything but the blocks
  // and the ornaments, and each ornament (a block's writing adds ornaments
  // at the end of the list, FMT-038, which changes no other block).
  function besideBlocks(song) {
    var rest = {};
    Object.keys(song).forEach(function (k) { if (k !== 'patterns' && k !== 'ornaments' && k !== 'versions') rest[k] = song[k]; });
    return { rest: JSON.stringify(rest), ornaments: (song.ornaments || []).map(function (o) { return JSON.stringify(o); }) };
  }
  // Whether what an earlier play kept still holds for this one: the same
  // song beside its blocks (its ornaments may have grown at the end), and
  // the same way of playing it.
  function keptHolds(kept, how, beside) {
    if (!kept || kept.how !== how || kept.beside.rest !== beside.rest) return false;
    var a = kept.beside.ornaments;
    if (a.length > beside.ornaments.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== beside.ornaments[i]) return false;
    return true;
  }
  // The frame of its step a cell is read on: its `delay` (layout 14), held
  // to the step's last frame where the step is shorter; 0 without one.
  function lateOf(cell, length) {
    return cell && cell.delay !== undefined ? Math.max(0, Math.min(cell.delay, length - 1)) : 0;
  }

  // Plays the song and returns everything about it:
  //   chips      one list of register frames (Uint8Array(14)) per chip
  //   frames     the first chip's list
  //   loopFrame  the frame to go back to after the last one
  //   rows       [{ frame, position, pattern, row }]: where each row starts
  //   loop       { carried, settles }: see below
  //   lanes      for each frame, who holds the first chip's three channels
  //              in a block played from its parts (the planner's names:
  //              'tune', 'bass+drums', ...), or null in a block of cells
  //   voices     for each frame, the note heard on each of the first chip's
  //              three channels: { age (frames since it started, or null),
  //              note (its pitch, or null), layer (Thicken's second layer) }
  //              or null; in a block of cells a note starts on its cell and
  //              ends at a note-off or the next note
  //   wants      for each frame of a block of cells, what each of the first
  //              chip's channels needs of the one noise period and the one
  //              envelope: [{ noise (period, or null), envelope ({ period,
  //              shape }, or null) } or null for a channel that needs
  //              neither] (the sound quality check, OPT-004); null for each
  //              frame of a block played from its parts, where the planner
  //              shares them
  //
  // Looping (docs/specs/pt3-spec.md, section 15). A real player resets
  // nothing when a song loops: whatever is sounding or sliding carries over
  // the loop point. So the song is played once, and then the loop is played
  // a second and a third time with every channel's state kept.
  //   - If the second time through the loop gives the same frames as the
  //     first, the frames are the song played once and loopFrame is where
  //     the loop position began. loop.carried is false.
  //   - If it differs, the frames are the song played once followed by the
  //     loop played the second time, and loopFrame is the start of that
  //     second copy. loop.carried is true.
  //   - loop.settles is false if the third time differs from the second:
  //     the loop never repeats exactly, and looping on the second copy is
  //     then the nearest that can be done.
  // options (optional): { listen, virtual }: listen is mute and solo per part (core.listenOf); virtual
  // is false or 'only' for the virtual track muted or soloed (below);
  // for playing and the WAV only; every other export calls without it.
  function sequenceSong(song, options) { return withForms(function () { return core.runSteps(sequenceOnce(song, options)); }); }
  // The same as steps (UIX-023): the play yields between positions where
  // the paced run's time would be passed (core.pacedDueAhead), so a paced export or ready
  // check hands the page back in the middle of a long song. The same frames
  // as sequenceSong, frame for frame.
  function* sequenceSongSteps(song, options) {
    var mine = new Map();
    var steps = sequenceOnce(song, options);
    for (;;) {
      var outer = forms;
      if (!outer) forms = mine;
      var r;
      try { r = steps.next(); } finally { forms = outer; }
      if (r.done) return r.value;
      yield r.value;
    }
  }
  function* sequenceOnce(song, options) {
    var listen = options && options.listen ? core.listenOf(options.listen) : null;
    var keptSlides = options && Array.isArray(options.keptSlides) ? options.keptSlides : null;
    // A column that names no sound is silent (the song check elsewhere refuses it), so a song
    // that leaves one is still played.
    // options.keep: the result keeps (result.kept) each position's state as
    // it starts and the frames it gave, in each time through (the song once,
    // the loop twice more, the outro). options.reuse: { kept, blocks }, what
    // an earlier play of this song kept and the blocks (pattern numbers)
    // changed since: a position is played again only where its block is one
    // of them or the state it starts with is not the one kept; every other
    // position's frames are taken as they were. The frames are the same as a
    // play without it, frame for frame (tests/golden/sequencer-reuse.test.js);
    // only the blocks named are checked again (core.validateSong's
    // `patterns`). Kept only for a plain play: no start, watch, kept slides,
    // virtual notes or loop end.
    // options.ahead: { frames }: the song's first time through is played
    // only until `frames` frames are made, to the end of the position that
    // reaches them, and given back at once with partial: true: its frames,
    // rows and events are those a whole play gives there, frame for frame
    // (the sequencer reads only what came before), and nothing after them is
    // played (no loop, no outro; loopFrame null: where the song goes back is
    // not known until the end). With keep, what it kept carries on: a later call with
    // reuse { kept, blocks: [] } takes its frames and plays on from where it
    // stopped (UIX-024: a change while playing heard from the playing
    // place first, the rest of the song made after it).
    var aheadFrames = options && options.ahead && typeof options.ahead.frames === 'number' ? Math.max(0, options.ahead.frames) : null;
    var keep = !!(options && (options.keep || options.reuse));
    var reuseOf = options && options.reuse && options.reuse.kept ? options.reuse : null;
    if (keep && (options.start || typeof options.watch === 'function' || Array.isArray(options.keptSlides) ||
        (core.hasVirtualNotes && core.hasVirtualNotes(song)) || (core.loopPieces && core.loopPieces(song)))) { keep = false; reuseOf = null; }
    var how = keep ? JSON.stringify({ positions: song.positions, loopPosition: song.loopPosition, listen: options.listen || null, virtual: options.virtual === undefined ? null : options.virtual }) : null;
    var beside = keep ? besideBlocks(song) : null;
    var old = reuseOf && keptHolds(reuseOf.kept, how, beside) && Array.isArray(reuseOf.blocks) ? reuseOf.kept : null;
    var changedBlocks = {};
    if (old) reuseOf.blocks.forEach(function (b) { changedBlocks[b] = true; });
    var check = core.validateSong(song, old ? { firstNotes: false, patterns: reuseOf.blocks } : { firstNotes: false });
    if (!check.ok) throw new RangeError('cannot play that song: ' + check.errors[0]);
    // A song with no loop point (core.playsOnce, EXP-014) is played from its
    // first frame to its last, with no loop back: the frames are the song
    // once through and playsOnce says so. Inside, where the loop's start is
    // read, it reads the first position, as for a song looping there.
    var once = core.playsOnce(song);
    if (once) song = Object.assign({}, song, { loopPosition: 0 });
    // Refused from its lengths, before any frame is made.
    // Each block's slowest speed: an earlier play's for a block not changed
    // since (the song beside its blocks the same, keptHolds), kept with this play's.
    var slowestBy = song.patterns.map(function (pattern, pi) {
      return old && Array.isArray(old.slowest) && old.slowest.length === song.patterns.length && !changedBlocks[pi] ? old.slowest[pi] : slowestOf(song, pattern);
    });
    if (mostFrames(song, slowestBy) > MOST_FRAMES) {
      throw new RangeError('cannot play that song: it is too long (more than ' + MOST_FRAMES + ' frames)');
    }
    // The virtual channel (UIX-025, core/virtual.js): its notes played on
    // the real channels they land on, as one more extra column on each.
    // options.virtual: false plays the song without them (their track
    // muted), 'only' plays them alone (their track soloed); playing and
    // the WAV only.
    var only = !!(options && options.virtual === 'only');
    var placedVirtual = false;
    if (only && core.placeVirtual) { song = core.placeVirtual(song, { only: true }).song; placedVirtual = true; }
    else if (!(options && options.virtual === false) && core.hasVirtualNotes && core.hasVirtualNotes(song)) { song = core.placeVirtual(song).song; placedVirtual = true; }

    // The loop's start and end (EXP-014, import-export.md section 11): the
    // song is played split at them (core.loopPieces), to the loop end and
    // back to the loop start; what lies after the loop end, the outro, is
    // played once after that and given back apart. The rows name the song's
    // own positions, patterns and rows.
    var pieces = core.loopPieces ? core.loopPieces(song) : null;
    var origin = pieces ? pieces.origin : null;
    if (pieces) song = pieces.song;
    var loopEndAt = pieces ? pieces.end : song.positions.length;
    function rowOf(frame, position, patternIndex, row) {
      if (!origin) return { frame: frame, position: position, pattern: patternIndex, row: row };
      var o = origin[position];
      return { frame: frame, position: o.position, pattern: o.pattern, row: row + o.offset };
    }

    var period = periodLookup(song);
    var chipCount = core.songChips.chipCount(song);
    var chips = [];
    for (var c = 0; c < chipCount; c++) chips.push(withColumns(newChip(), song, c, listen, placedVirtual));
    // The song's channel number for each chip's channels (core.songChips)
    // and the chip the planner's parts play on.
    var CHANNELS = core.songChips.CHANNELS;
    var channelAt = [];
    for (c = 0; c < chipCount; c++) {
      channelAt.push([]);
      for (var p = 0; p < CHANNELS; p++) channelAt[c].push(core.songChips.indexOf(c, p));
    }
    var partsChip = core.songChips.PARTS_CHIP;
    // EDT-025: `start` begins the song from a state taken by `watch` (below)
    // at some row, so a note typed or clicked there sounds as the song does;
    // `watch(kind, info)` is told, on the first play of the song only, of
    // each block about to play ('block': position, pattern, pace) and of
    // each row once its line is read ('row': position, pattern, row, pace,
    // chips) and changes nothing. Playing, rendering and exports give no
    // `start` and no `watch`: their frames are as they were.
    var start = options && options.start ? options.start : null;
    var watch = options && typeof options.watch === 'function' ? options.watch : null;
    var carryNoise = false;
    if (start) { putChipState(chips, start); carryNoise = true; }
    // Each frame's winner on every channel with extra columns (EDT-022).
    var withExtra = core.hasExtraColumns ? core.hasExtraColumns(song) : false;
    function heardNow() {
      var per = [];
      for (var x = 0; x < chipCount; x++) for (var y = 0; y < CHANNELS; y++) per.push(chips[x].extra[y].length ? chips[x].columnsHeard[y] : null);
      return per;
    }
    // The speed of each line: a run of speeds that carries on across
    // patterns and the loop (true tempo, EDT-020); a plain speed is a run of one.
    var state = { pace: start && start.pace ? start.pace : core.songPace(song) };
    // The pace in force at the loop position as it first played: put back
    // at the loop where the song ends on another tempo (17.1 rule 3).
    var atLoop = null;
    // The note each of the first chip's channels plays in a block of cells.
    var cellVoice = [null, null, null];

    // A block's plan, made once in this call for each pace it starts at:
    // the song, the listen and the fixes (core.planFixes) stay the same for
    // the whole call, and the planner works from its input alone, so a
    // block played again, and the song played twice more from the loop,
    // get the same frames without planning again. The plans are only read.
    var plans = {};
    function planOf(patternIndex, pace, before) {
      var key = patternIndex + ':' + JSON.stringify(core.paceOf ? core.paceOf(pace) : pace) + (before ? ':' + JSON.stringify(before) : '');
      if (!plans[key]) plans[key] = core.planBlockFull(song, patternIndex, pace, listen, before, true);
      return plans[key];
    }
    // The Tune's and the Bass's last note so far, as the planner's `ends`
    // give it, counted from the start of the next block (SND-028, a glide
    // from the block before: the song plays on). Given to a block only for
    // a part whose first note glides, so every other block plans as before;
    // a block of cells ends it.
    var carry = {};
    // The frames played so far in this call, every stretch counted (a glide's
    // note before is placed on it: a column's glideFrom, SND-028).
    var heardFrame = 0;
    // A note an instrument plays (no sound run) is the column's note before
    // for a glide after it.
    function heardNote(st, cell, ran) {
      if (!ran && cell && typeof cell.note === 'number') st.glideFrom = { note: cell.note, at: heardFrame, toneSlide: null, porta: null };
    }
    // After a block of parts: each of the parts chip's channels takes as its
    // note before the Tune's or the Bass's last note (the planner's `ends`)
    // where that note was last heard (plan.sources), so a block of cells
    // after it glides from it as the planner's next block would; the others none.
    function glidesAfterParts(plan, length, blockStart) {
      var lead = chips[partsChip];
      for (var k = 0; k < CHANNELS; k++) lead.channels[k].glideFrom = null;
      var src = plan.sources;
      if (!src) return;
      Object.keys(plan.ends || {}).forEach(function (role) {
        var e = plan.ends[role];
        // The part's last note is its highest-numbered note heard (the planner numbers them in order).
        var most = -1;
        var on = -1;
        for (var f = 0; f < length; f++) {
          var row = src[f];
          if (!row) continue;
          for (var c = 0; c < CHANNELS; c++) {
            var key = row[c];
            if (typeof key !== 'string' || key.indexOf(role + ':') !== 0) continue;
            var i = Number(key.slice(role.length + 1));
            if (i >= most) { most = i; on = c; }
          }
        }
        if (on >= 0) lead.channels[on].glideFrom = { note: e.note, at: blockStart + length + e.on, toneSlide: e.toneSlide || null, porta: e.porta || null };
      });
    }
    function firstGlides(pattern) {
      var out = [];
      ['tune', 'bass'].forEach(function (role) {
        var list = pattern.parts && pattern.parts[role];
        if (!Array.isArray(list) || !list.length || !carry[role]) return;
        var first = list.reduce(function (a, n) { return n.row < a.row ? n : a; }, list[0]);
        if (first.portamento) out.push(role);
      });
      return out;
    }
    function carryOn(plan, length) {
      ['tune', 'bass'].forEach(function (role) {
        if (plan.ends && plan.ends[role]) carry[role] = plan.ends[role];
        else if (carry[role]) {
          var x = {};
          Object.keys(carry[role]).forEach(function (k) { x[k] = carry[role][k]; });
          x.on -= length;
          carry[role] = x;
        }
      });
    }

    // After a note naming a song sound is read on a column (st, its state;
    // list, its cells): the column's run of such notes from this row is
    // planned (soundRunOf), unless the note is in the run already playing.
    // A run that plays the buzz stops the buzz slide, as a buzz command does.
    // A drum's turn with no note while the column holds a note the cells
    // play (no run playing) takes that note into its run (held), and a
    // note an instrument plays with a drum's turn starts its run (soundRunOf).
    function startRun(st, chip, list, row, starts, patternIndex) {
      var run = st.soundRun;
      var buzz = st.runBuzz || null;
      delete st.runBuzz;
      if (run && run.pattern === patternIndex && row > run.from && row < run.end && run.at < run.frames.length) return;
      var c = list[row];
      var held = !!c && c.note === undefined && c.hit !== undefined && st.sounding && !run;
      var asCells = { held: held, note: st.note, frames: function (at, from, end, length) {
        return cellRunFrames(st, chip, list, at, from, end, length, held ? null : buzz);
      } };
      var from = st.glideFrom ? { note: st.glideFrom.note, on: Math.min(0, st.glideFrom.at - heardFrame), toneSlide: st.glideFrom.toneSlide, porta: st.glideFrom.porta } : null;
      st.soundRun = soundRunOf(song, list, row, starts, st.volume, patternIndex, asCells, from);
      // The run's last note is the column's note before for a glide after it.
      var ended = st.soundRun.last;
      if (ended) st.glideFrom = { note: ended.note, at: heardFrame + ended.on, toneSlide: ended.toneSlide, porta: ended.porta };
      if (st.soundRun.buzz) { chip.envelopeSlideAmount = 0; chip.envelopeSlideCounter = 0; }
    }

    // The frames a column plays from `from` for `length` frames as the
    // cells play them, without its drums' turns (soundRunOf): its state as
    // it stands (st, chip) read on by the cell machine, alone on a chip of
    // its own, each later cell of the run (to `end`) read on its frame
    // (at(r), its delay counted); `buzz` (or null) the chip's buzz as the
    // run's own first note set it (applyCell's runBuzz), its shape written
    // on the first frame. -> for each frame [tone period, volume register,
    // mixer bits (1 tone off, 2 noise off), noise period, buzz period, shape
    // written (or NO_WRITE), the shape in force], as core.cellColumn gives.
    function cellRunFrames(st, chip, list, at, from, end, length, buzz) {
      var own = newChip();
      ['baseNoise', 'envelopePeriod', 'envelopeSlideAmount', 'envelopeSlideCounter', 'envelopeSlideDelay', 'envelopeSlideStep', 'lastShape']
        .forEach(function (k) { own[k] = chip[k]; });
      own.shapeToWrite = NO_WRITE;
      if (buzz) Object.assign(own, buzz);
      var ch = copyPlain(Object.assign({}, st, { soundRun: null }));
      own.channels[0] = ch;
      var at0 = at(from);
      var later = {};
      for (var r = from + 1; r < end; r++) {
        if (!list[r]) continue;
        var cell = latePart(list[r]);
        delete cell.hit;
        (later[at(r) - at0] = later[at(r) - at0] || []).push(cell);
      }
      var mine = { pace: state.pace };
      var out = [];
      for (var f = 0; f < length; f++) {
        (later[f] || []).forEach(function (x) { if (Object.keys(x).length) applyCell(x, ch, own, mine, song, period); });
        var g = playFrame(own, song, period);
        out.push([g[0] | (g[1] << 8), g[8], (g[7] & 1) | ((g[7] >> 2) & 2), g[6], g[11] | (g[12] << 8), g[13], own.lastShape]);
      }
      return out;
    }

    // A cell starting late (`delay`): its speed is read at its step's start.
    function speedNow(cell, ch, chip) {
      if (Array.isArray(cell.effects)) cell.effects.forEach(function (fx) { if (fx && fx.type === 'speed') applyEffect(fx, ch, chip, state, song, period); });
      return cell;
    }

    // Everything a position starts with, kept (options.keep), and put back.
    function keepNow() {
      return {
        chips: chips.map(function (chip) {
          var x = copyFields(chip, KEEP_SKIP);
          x.channels = chip.channels.map(function (ch) { return copyFields(ch); });
          x.extra = chip.extra.map(function (list) { return list.map(function (ch) { return copyFields(ch); }); });
          return x;
        }),
        state: copyPlain(state), atLoop: copyPlain(atLoop), carry: Object.assign({}, carry), heardFrame: heardFrame,
        cellVoice: cellVoice.map(function (v) { return v ? Object.assign({}, v) : v; }), carryNoise: carryNoise
      };
    }
    // d: a's frames counted d on from b's (sameKept); 0 or left out, the same count.
    function sameAsKept(a, b, d) {
      d = d || 0;
      if (a.heardFrame !== b.heardFrame + d || a.carryNoise !== b.carryNoise) return false;
      return sameKept(a.state, b.state) && sameKept(a.atLoop, b.atLoop) && sameKept(a.carry, b.carry) && sameKept(a.cellVoice, b.cellVoice) && sameKept(a.chips, b.chips, d);
    }
    // d: put back with every frame counted d on (movedKept).
    function putKept(k, d) {
      if (d) k = movedKept(k, d);
      chips.forEach(function (chip, i) {
        var from = k.chips[i];
        Object.keys(from).forEach(function (key) { if (key !== 'channels' && key !== 'extra') chip[key] = copyFields({ v: from[key] }).v; });
        from.channels.forEach(function (ch, j) { putFields(chip.channels[j], ch); });
        from.extra.forEach(function (list, j) { list.forEach(function (ch, n) { putFields(chip.extra[j][n], ch); }); });
      });
      state = copyPlain(k.state);
      atLoop = copyPlain(k.atLoop);
      carry = Object.assign({}, k.carry);
      heardFrame = k.heardFrame;
      cellVoice = k.cellVoice.map(function (v) { return v ? Object.assign({}, v) : v; });
      carryNoise = k.carryNoise;
    }
    // played: the positions played; taken: those whose frames were taken as
    // an earlier play gave them; again: those played though their block had
    // not changed (the state they start with had).
    var kept = keep ? { how: how, beside: beside, passes: [], played: 0, taken: 0, again: 0, whole: !old, slowest: slowestBy } : null;

    // Plays positions `from` to the last, carrying on from the state as it
    // stands, and returns that stretch's frames and rows. `pass` numbers the
    // time through (0 the song once, 1 and 2 the loop, 3 the outro) for what
    // is kept.
    function* playFrom(from, to, watched, pass) {
      var upTo = to === undefined ? loopEndAt : to;
      var loopAt = null;
      var out = [];
      for (var i = 0; i < chipCount; i++) out.push([]);
      var rows = [];
      var events = [];
      var lanes = [];
      var voices = [];
      var wants = [];
      var heard = [];
      var frame = 0;
      var shared = 0;
      // What this time through keeps, and what the earlier play kept of it.
      var mine = kept ? { at: {}, out: null, end: null, endMark: null, upTo: upTo, tail: null } : null;
      var was = old && old.passes[pass] ? old.passes[pass] : null;
      // Taking the earlier play's frames: the state is then the one it kept,
      // put back when a position is played again.
      var taking = false;
      // A play that keeps makes its lists as ropes (ropeAdd): what it plays
      // goes on the open lists (out, rows, ...), shut into the ropes before
      // anything is taken; what it takes goes on as stretches of the lists
      // it is taken from, nothing copied.
      var ropes = null;
      var counted = null;
      if (mine) {
        ropes = { chips: [], rows: [], events: [], lanes: [], voices: [], wants: [], heard: [] };
        counted = { chips: [], rows: 0, events: 0, lanes: 0, voices: 0, wants: 0, heard: 0 };
        for (i = 0; i < chipCount; i++) { ropes.chips.push([]); counted.chips.push(0); }
      }
      var shut = function () {
        for (var ci = 0; ci < chipCount; ci++) {
          if (!out[ci].length) continue;
          ropePut(ropes.chips[ci], out[ci], 0, out[ci].length, 0);
          counted.chips[ci] += out[ci].length;
          out[ci] = [];
        }
        if (rows.length) { ropePut(ropes.rows, rows, 0, rows.length, 0); counted.rows += rows.length; rows = []; }
        if (events.length) { ropePut(ropes.events, events, 0, events.length, 0); counted.events += events.length; events = []; }
        if (lanes.length) { ropePut(ropes.lanes, lanes, 0, lanes.length, 0); counted.lanes += lanes.length; lanes = []; }
        if (voices.length) { ropePut(ropes.voices, voices, 0, voices.length, 0); counted.voices += voices.length; voices = []; }
        if (wants.length) { ropePut(ropes.wants, wants, 0, wants.length, 0); counted.wants += wants.length; wants = []; }
        if (heard.length) { ropePut(ropes.heard, heard, 0, heard.length, 0); counted.heard += heard.length; heard = []; }
      };
      var marksAt = function () {
        return {
          frame: frame, heard: heardFrame, shared: shared, lengths: out.map(function (l, ci) { return counted.chips[ci] + l.length; }),
          rows: counted.rows + rows.length, events: counted.events + events.length, lanes: counted.lanes + lanes.length,
          voices: counted.voices + voices.length, wants: counted.wants + wants.length, heardList: counted.heard + heard.length
        };
      };
      // The stretch of a kept time through's lists (o) from mark a to mark
      // b put on this one's, its rows and events s frames on.
      var putStretch = function (o, a, b, s) {
        shut();
        for (var ci = 0; ci < chipCount; ci++) {
          ropeAdd(ropes.chips[ci], o.chips[ci], a.lengths[ci], b.lengths[ci], 0);
          counted.chips[ci] += b.lengths[ci] - a.lengths[ci];
        }
        ropeAdd(ropes.rows, o.rows, a.rows, b.rows, s); counted.rows += b.rows - a.rows;
        ropeAdd(ropes.events, o.events, a.events, b.events, s); counted.events += b.events - a.events;
        ropeAdd(ropes.lanes, o.lanes, a.lanes, b.lanes, 0); counted.lanes += b.lanes - a.lanes;
        ropeAdd(ropes.voices, o.voices, a.voices, b.voices, 0); counted.voices += b.voices - a.voices;
        ropeAdd(ropes.wants, o.wants, a.wants, b.wants, 0); counted.wants += b.wants - a.wants;
        ropeAdd(ropes.heard, o.heard, a.heardList, b.heardList, 0); counted.heard += b.heardList - a.heardList;
        shared += b.shared - a.shared;
        frame += b.frame - a.frame;
        heardFrame += b.heard - a.heard;
      };
      var endOf = function (w, position) { var next = keptAt(w, position + 1); return next ? next.mark : w.endMark; };
      var take = function (w, position) { putStretch(w.out, keptAt(w, position).mark, endOf(w, position), 0); };
      // The loop's second and third times through (pass 1 and 2): once the
      // state at a position is the song's first time through's there (src),
      // every frame counted d on (sameAsKept's d), the rest plays as it did
      // then and is taken from it whole (the tail): its rows and events
      // moved to this time through's frames, the state at its end put back
      // d on. Tried at the first position after the loop's and after each
      // position played; a position played is a stretch the two may come
      // together in, and a try costs one state compared.
      var src = mine && (pass === 1 || pass === 2) && kept.passes[0] && kept.passes[0].upTo === upTo ? kept.passes[0] : null;
      var tryTail = !!src;
      // The state at the end, as kept, where it is known without reading it: taken to the end, or the tail's.
      var endKept = null;
      // Where the song's first time through stopped (options.ahead), or null.
      var stopped = null;
      for (var position = from; position < upTo; position++) {
        if (position > from && core.pacedDueAhead()) yield;
        if (aheadFrames !== null && pass === 0 && frame >= aheadFrames) { stopped = position; break; }
        var patternIndex = song.positions[position];
        var pattern = song.patterns[patternIndex];
        if (mine) {
          var r0 = was && was.out ? keptAt(was, position) : null;
          var w0 = r0 ? was : null;
          var unchanged = w0 && !changedBlocks[patternIndex] && r0.pattern === patternIndex;
          var mark = marksAt();
          // The state this position starts with, as kept: while taking, the earlier play's.
          var here = null;
          if (tryTail && position !== song.loopPosition && src.at[position]) {
            here = taking ? keptAt(was, position).kept : keepNow();
            var s0 = src.at[position];
            var d = here.heardFrame - s0.kept.heardFrame;
            if (sameAsKept(here, s0.kept, d)) {
              taking = false;
              mine.tail = { from: position, src: src, d: d, base: mark, srcBase: s0.mark };
              if (loopAt === null && song.loopPosition >= position && song.loopPosition < upTo) loopAt = frame + src.at[song.loopPosition].mark.frame - s0.mark.frame;
              putStretch(src.out, s0.mark, src.endMark, frame - s0.mark.frame);
              endKept = movedKept(src.end, d);
              putKept(endKept);
              kept.taken += upTo - position;
              break;
            }
            tryTail = false;
          }
          if (taking && unchanged) {
            mine.at[position] = { pattern: patternIndex, kept: r0.kept, mark: mark };
            if (position === song.loopPosition && loopAt === null) loopAt = frame;
            take(w0, position);
            kept.taken += 1;
            continue;
          }
          // Where an earlier play stopped (options.ahead) its state at the end is the state here.
          if (taking) { here = here || keptHere(was, position); putKept(here); taking = false; }
          var now = here || keepNow();
          mine.at[position] = { pattern: patternIndex, kept: now, mark: mark };
          if (unchanged && r0.mark.frame === frame && sameAsKept(now, r0.kept)) {
            taking = true;
            if (position === song.loopPosition && loopAt === null) loopAt = frame;
            take(w0, position);
            kept.taken += 1;
            continue;
          }
          kept.played += 1;
          if (old && !changedBlocks[patternIndex]) kept.again += 1;
          if (src) tryTail = true;
        }
        // Mute and solo over labelled cells (chip.silenced) read each cell's
        // label; a block of other cells is heard whole.
        var maskHere = !!chips[0].silenced && !!pattern.labels && !(core.hasPartNotes && core.hasPartNotes(pattern));
        if (chips[0].silenced && !maskHere) chips.forEach(function (chip) { chip.channels.forEach(function (ch) { ch.notePart = null; }); });
        if (position === song.loopPosition) {
          if (loopAt === null) loopAt = frame;
          if (atLoop === null) atLoop = state.pace; else state.pace = core.loopPace(song, state.pace, atLoop);
        }
        // A new pattern starts with the base noise period back at 0 (kept
        // once for a song begun from a state taken mid-pattern).
        if (carryNoise) carryNoise = false;
        else for (i = 0; i < chipCount; i++) chips[i].baseNoise = 0;
        if (watched && watch) {
          var blockAt = rowOf(0, position, patternIndex, 0);
          watch('block', { position: blockAt.position, pattern: blockAt.pattern, pace: state.pace });
        }

        // Event markers (EXP-009): each fires on its row's frame `frame` (0
        // the first), or on the row's last frame where the row is shorter
        // (compact-player-spec.md 14.1.10 point 2, as a late cell).
        var marks = {};
        (pattern.events || []).forEach(function (e) { marks[e.row] = e; });
        var fireMark = function (e, start, length) { events.push({ frame: start + Math.min(e.frame || 0, length - 1), value: e.value }); };

        // A block with notes in its parts (Simple view) is played from the
        // whole-song planner's frames for it, at the speed it starts with:
        // its cells are not read (docs/02-architecture.md, "Parts in a
        // block"). The parts' chip plays it; any other chip is silent.
        if (core.hasPartNotes && core.hasPartNotes(pattern)) {
          // A tempo change (a speed effect on a step) makes the steps after
          // it last that many frames, into the blocks that follow.
          var paced = core.blockPace(song, patternIndex, state.pace);
          var speeds = paced.speeds;
          var glides = firstGlides(pattern);
          var before = null;
          if (glides.length) { before = {}; glides.forEach(function (role) { before[role] = carry[role]; }); }
          var plan = planOf(patternIndex, state.pace, before);
          var planned = plan.frames;
          carryOn(plan, planned.length);
          var silent = playFrame(newChip(), song, period);
          var at = 0;
          // A channel's extra columns cut the part the planner put on it
          // while one of them sounds (EDT-022): the planner does not move
          // their notes, and the channel's planned part sounds underneath.
          var over = [];
          var lead = chips[partsChip];
          for (k = 0; k < CHANNELS; k++) if (lead.extra[k].length) over.push(k);
          // The frame each step starts on, for notes naming song sounds in those columns.
          var overStarts = over.length && core.patternHasSoundCells(pattern, song) ? startsOf(speeds) : null;
          for (var step = 0; step < pattern.rows; step++) {
            rows.push(rowOf(frame, position, patternIndex, step));
            if (marks[step] !== undefined) fireMark(marks[step], frame, speeds[step]);
            // A cell starting late (`delay`) is read on its frame of the step.
            var lateOver = [];
            over.forEach(function (ok) {
              lead.extra[ok].forEach(function (st, j) {
                var list = core.columnList(pattern, channelAt[partsChip][ok], j + 1);
                var read = function (cell) { var ran = applyCell(cell, st, lead, state, song, period); overRead(lead, ok, j, cell); if (ran) startRun(st, lead, list, step, overStarts, patternIndex); heardNote(st, cell, ran); };
                if (list && list[step] && list[step].delay !== undefined) lateOver.push({ cell: list[step], read: read.bind(null, latePart(list[step])) });
                else if (list && list[step]) read(list[step]);
              });
            });
            if (watched && watch) { var pr = rows[rows.length - 1]; watch('row', { position: pr.position, pattern: pr.pattern, row: pr.row, pace: state.pace, speed: speeds[step], chips: chips }); }
            for (var g = 0; g < speeds[step]; g++) {
              for (var lq = 0; lq < lateOver.length; lq++) if (lateOf(lateOver[lq].cell, speeds[step]) === g) lateOver[lq].read();
              var made = new Uint8Array(planned[at]);
              if (over.length) {
                var per = [];
                for (i = 0; i < chipCount; i++) {
                  if (i === partsChip) Array.prototype.push.apply(per, overlayColumns(lead, over, made, song, period));
                  else for (k = 0; k < CHANNELS; k++) per.push(null);
                }
                heard.push(per);
              } else if (withExtra) heard.push(heardNow().map(function () { return null; }));
              out[partsChip].push(made);
              lanes.push(plan.lanes[at] ? plan.lanes[at].slice() : [null, null, null]);
              voices.push(plan.voices && plan.voices[at] ? plan.voices[at].slice() : [null, null, null]);
              wants.push(null);
              at += 1;
              for (i = 0; i < chipCount; i++) if (i !== partsChip) out[i].push(new Uint8Array(silent));
              frame += 1;
              heardFrame += 1;
            }
          }
          state.pace = paced.end;
          cellVoice = [null, null, null];
          glidesAfterParts(plan, planned.length, heardFrame - planned.length);
          continue;
        }
        carry = {};
        // The frame each row starts on, for notes naming song sounds (their runs are planned ahead).
        var cellStarts = core.patternHasSoundCells(pattern, song) ? startsOf(cellRowLengths(song, pattern, state.pace, chips, channelAt)) : null;
        for (var row = 0; row < pattern.rows; row++) {
          rows.push(rowOf(frame, position, patternIndex, row));

          // Read the line: every channel of every chip, in order. A cell
          // starting late (`delay`, layout 14) is read on its frame of the
          // step, its speed now (a speed sets the step's length).
          var late = [];
          var readMain = function (cell, i, k) {
            var ran = applyCell(cell, chips[i].channels[k], chips[i], state, song, period);
            if (maskHere) partOfCell(chips[i].channels[k], pattern, channelAt[i][k], row, cell);
            if (ran) startRun(chips[i].channels[k], chips[i], core.songChips.cellsOfChannel(pattern, channelAt[i][k]), row, cellStarts, patternIndex);
            heardNote(chips[i].channels[k], cell, ran);
            // Each note keeping the slide, with the amount it kept and its
            // sound, for core.keptSlidesAsSounds (scene.js).
            if (keptSlides && cell.keepSlide === true) {
              var kr = rowOf(frame, position, patternIndex, row);
              keptSlides.push({ position: kr.position, pattern: kr.pattern, row: kr.row, channel: channelAt[i][k],
                amount: chips[i].channels[k].slideAmount, sample: chips[i].channels[k].sample });
            }
            if (i === partsChip && cell.note !== undefined) cellVoice[k] = core.isNoteEnd(cell.note) ? null : { age: 0, note: cell.note };
          };
          var readExtra = function (cell, i, k, j, list) {
            var ran = applyCell(cell, chips[i].extra[k][j], chips[i], state, song, period);
            overRead(chips[i], k, j, cell);
            if (ran) startRun(chips[i].extra[k][j], chips[i], list, row, cellStarts, patternIndex);
            heardNote(chips[i].extra[k][j], cell, ran);
          };
          for (i = 0; i < chipCount; i++) {
            for (var k = 0; k < CHANNELS; k++) {
              var cell = core.songChips.cellsOfChannel(pattern, channelAt[i][k])[row];
              if (cell && cell.delay !== undefined) late.push({ cell: speedNow(cell, chips[i].channels[k], chips[i]), read: readMain.bind(null, latePart(cell), i, k) });
              else if (cell) readMain(cell, i, k);
              for (var j = 0; j < chips[i].extra[k].length; j++) {
                var list = core.columnList(pattern, channelAt[i][k], j + 1);
                var xc = list && list[row];
                if (xc && xc.delay !== undefined) late.push({ cell: speedNow(xc, chips[i].extra[k][j], chips[i]), read: readExtra.bind(null, latePart(xc), i, k, j, list) });
                else if (xc) readExtra(xc, i, k, j, list);
              }
            }
          }

          if (watched && watch) { var cr = rows[rows.length - 1]; watch('row', { position: cr.position, pattern: cr.pattern, row: cr.row, pace: state.pace, speed: core.paceLength(state.pace), chips: chips }); }
          // The line lasts `speed` frames (read after the line, so a speed
          // effect on this line already counts).
          var length = core.paceLength(state.pace);
          state.pace = core.paceNext(state.pace);
          if (marks[row] !== undefined) fireMark(marks[row], frame, length);
          for (var f = 0; f < length; f++) {
            for (var q = 0; q < late.length; q++) if (lateOf(late[q].cell, length) === f) late[q].read();
            for (i = 0; i < chipCount; i++) {
              out[i].push(playFrame(chips[i], song, period));
              if (chips[i].buzzMoves > 1) shared += 1;
            }
            lanes.push(null);
            voices.push(cellVoice.map(function (v) { return v ? { age: v.age++, note: v.note, layer: false } : null; }));
            wants.push(chips[partsChip].wants.slice());
            if (withExtra) heard.push(heardNow());
            frame += 1;
            heardFrame += 1;
          }
        }
      }
      if (!mine) return { chips: out, rows: rows, events: events, lanes: lanes, voices: voices, wants: wants, heard: heard, length: frame, shared: shared, loopAt: loopAt, stopped: stopped };
      shut();
      // A rope of many stretches (a song whose loop's times through never
      // come together, written many times) is made one list again.
      if (ropes.rows.length > ROPE_MOST || ropes.chips.some(function (r) { return r.length > ROPE_MOST; })) {
        Object.keys(ropes).forEach(function (k) {
          ropes[k] = k === 'chips' ? ropes.chips.map(function (r) { return ropeOf(ropeFlat(r)); }) : ropeOf(ropeFlat(ropes[k]));
        });
      }
      var result = { chips: ropes.chips, rows: ropes.rows, events: ropes.events, lanes: ropes.lanes, voices: ropes.voices, wants: ropes.wants, heard: ropes.heard, length: frame, shared: shared, loopAt: loopAt, stopped: stopped };
      if (taking) { endKept = stopped === null ? was.end : keptHere(was, stopped); putKept(endKept); }
      mine.end = endKept || keepNow();
      mine.endMark = marksAt();
      mine.stoppedAt = stopped;
      mine.out = result;
      kept.passes[pass] = mine;
      return result;
    }
    // A time through's ropes as plain lists (a play that keeps).
    function flatOf(res) {
      var out = {};
      Object.keys(res).forEach(function (k) { out[k] = res[k]; });
      out.chips = res.chips.map(ropeFlat);
      ['rows', 'events', 'lanes', 'voices', 'wants', 'heard'].forEach(function (k) { out[k] = ropeFlat(res[k]); });
      return out;
    }

    // A song that plays once (above) is played to its last position.
    var first = yield* playFrom(0, once ? song.positions.length : undefined, true, 0);
    // A play that keeps: the song once through made plain lists (the play's
    // own), and kept as one stretch of each, the loop's times through taken
    // from it.
    var firstRopes = null;
    if (kept) {
      first = flatOf(first);
      firstRopes = { chips: first.chips.map(ropeOf) };
      ['rows', 'events', 'lanes', 'voices', 'wants', 'heard'].forEach(function (k) { firstRopes[k] = ropeOf(first[k]); });
      kept.passes[0].out = firstRopes;
    }
    // Stopped ahead of the end (options.ahead): the first time through so far.
    if (first.stopped !== null) {
      var part = {
        chips: first.chips, frames: first.chips[partsChip], loopFrame: null, rows: first.rows, events: first.events,
        lanes: first.lanes, voices: first.voices, wants: first.wants, columns: withExtra ? first.heard : null,
        loop: null, outro: null, buzzMovesShared: first.shared, extras: core.frame.NONE, partial: true
      };
      if (once) part.playsOnce = true;
      if (kept) part.kept = kept;
      return part;
    }
    var loopFrame = first.loopAt === null ? 0 : first.loopAt;
    // The song's loop back to its loop position stops every move
    // (compact-player-spec.md 19.3 point 4), in every column, the spare
    // columns' too (23.1 point 4; the virtual part's column as before);
    // everything else carries over.
    var stopMoves = function () {
      var stop = function (ch) { ch.moveNote = null; ch.moveBuzz = null; };
      chips.forEach(function (chip) {
        chip.channels.forEach(stop);
        chip.extra.forEach(function (list) { list.forEach(function (ch) { if (!ch.virtual) stop(ch); }); });
      });
    };
    stopMoves();
    var second = yield* playFrom(song.loopPosition, undefined, false, 1);
    stopMoves();
    var third = yield* playFrom(song.loopPosition, undefined, false, 2);
    // The outro: from the loop end to the song's end, after the loop.
    var outro = yield* playFrom(once ? song.positions.length : loopEndAt, song.positions.length, false, 3);
    if (kept) outro = flatOf(outro);

    var out = first.chips;
    var rows = first.rows;
    var events = first.events;
    var lanes = first.lanes;
    var voices = first.voices;
    var wants = first.wants;
    var heard = first.heard;
    var loopSame = !once && (kept ? sameRopes(second.chips, 0, firstRopes.chips, loopFrame) : yield* sameFramesSteps(second.chips, 0, first.chips, loopFrame));
    var carried = !once && !loopSame;
    var settles = kept ? sameRopes(third.chips, 0, second.chips, 0) : yield* sameFramesSteps(third.chips, 0, second.chips, 0);
    if (kept) {
      // Two times through found the same are kept as the one stretch of
      // frames (they hold the same registers), so the next play finds the
      // stretches it takes from them the same without reading them (sameRopes).
      if (loopSame) {
        kept.passes[1].out = Object.assign({}, kept.passes[1].out, { chips: firstRopes.chips.map(function (r) { var x = []; ropeAdd(x, r, loopFrame, ropeLength(r), 0); return x; }) });
      }
      if (settles) kept.passes[2].out = Object.assign({}, kept.passes[2].out, { chips: kept.passes[1].out.chips });
    }

    if (carried) {
      // Loop on the second copy.
      if (kept) second = flatOf(second);
      var offset = first.length;
      for (c = 0; c < chipCount; c++) out[c] = out[c].concat(second.chips[c]);
      rows = rows.concat(second.rows.map(function (x) {
        return { frame: x.frame + offset, position: x.position, pattern: x.pattern, row: x.row };
      }));
      lanes = lanes.concat(second.lanes);
      voices = voices.concat(second.voices);
      wants = wants.concat(second.wants);
      heard = heard.concat(second.heard);
      events = events.concat(second.events.map(function (e) { return { frame: e.frame + offset, value: e.value }; }));
      loopFrame = offset;
    }

    var result = {
      chips: out,
      frames: out[partsChip],
      loopFrame: loopFrame,
      rows: rows,
      events: events,
      lanes: lanes,
      voices: voices,
      wants: wants,
      // for each frame, on every channel with extra columns (EDT-022), the
      // column that won and which columns sounded: { win, on: [bool] }, or
      // null for a channel without; null for a song with no extra columns
      columns: withExtra ? heard : null,
      loop: { carried: carried, settles: settles },
      // what lies after the loop end, played once after the loop (the
      // sound files only; import-export.md 11 point 3): no frames when the
      // loop ends at the song's end
      outro: { chips: outro.chips, frames: outro.chips[partsChip], lanes: outro.lanes, voices: outro.voices, extras: core.frame.NONE },
      // frames of the song played once where two or more channels of a
      // chip have a buzz move (the last wins; the exporter warns, 19.3)
      buzzMovesShared: first.shared,
      // further writes inside a frame and timed voices (core/frame.js):
      // none for every song; nothing makes or plays them yet (ENG-014)
      extras: core.frame.NONE
    };
    if (once) result.playsOnce = true;
    if (kept) result.kept = kept;
    return result;
  }

  // True if stretch a (from frame aFrom to its end) holds exactly the frames
  // of stretch b from bFrom to its end, for every chip.
  function sameFrames(a, aFrom, b, bFrom) { return core.runSteps(sameFramesSteps(a, aFrom, b, bFrom)); }
  // The same in steps (UIX-023): yields every SAME_PIECE frames where the
  // paced run's time is up (core.pacedDue), so the loop's check of a long
  // song does not hold the page in one step.
  //   SAME_PIECE 2048 [A]: frames compared between asking the time, well
  //   under a millisecond.
  var SAME_PIECE = 2048;
  function* sameFramesSteps(a, aFrom, b, bFrom) {
    for (var c = 0; c < a.length; c++) {
      var x = a[c];
      var y = b[c];
      if (x.length - aFrom !== y.length - bFrom) return false;
      for (var i = aFrom; i < x.length; i++) {
        if ((i - aFrom) % SAME_PIECE === SAME_PIECE - 1 && core.pacedDue()) yield;
        var fx = x[i];
        var fy = y[i - aFrom + bFrom];
        for (var k = 0; k < 14; k++) if (fx[k] !== fy[k]) return false;
      }
    }
    return true;
  }

  // sameFrames for ropes (a play that keeps), by chip: a stretch that is
  // the same stretch of the same list on both sides holds the same frames
  // (a frame is never changed once made) and is not read; every other
  // frame is read register by register.
  function sameRopes(a, aFrom, b, bFrom) {
    for (var c = 0; c < a.length; c++) {
      var x = a[c];
      var y = b[c];
      var n = ropeLength(x) - aFrom;
      if (n !== ropeLength(y) - bFrom) return false;
      // Each side's place: its stretch i and how far into it.
      var ix = 0;
      var ox = aFrom;
      var iy = 0;
      var oy = bFrom;
      while (ix < x.length && ox >= x[ix].y - x[ix].x) { ox -= x[ix].y - x[ix].x; ix++; }
      while (iy < y.length && oy >= y[iy].y - y[iy].x) { oy -= y[iy].y - y[iy].x; iy++; }
      var d = 0;
      while (d < n) {
        var gx = x[ix];
        var gy = y[iy];
        var run = Math.min(gx.y - gx.x - ox, gy.y - gy.x - oy, n - d);
        if (gx.a !== gy.a || gx.x + ox !== gy.x + oy) {
          for (var f = 0; f < run; f++) {
            var fx = gx.a[gx.x + ox + f];
            var fy = gy.a[gy.x + oy + f];
            if (fx === fy) continue;
            for (var k = 0; k < 14; k++) if (fx[k] !== fy[k]) return false;
          }
        }
        d += run;
        ox += run;
        oy += run;
        if (ox === gx.y - gx.x) { ix++; ox = 0; }
        if (oy === gy.y - gy.x) { iy++; oy = 0; }
      }
    }
    return true;
  }

  // A frame the planner made, with the extra columns of the channels `ks`
  // of the first chip played over it (EDT-022, FMT-037): the planned part
  // is the channel's line, and the one rule (overRule, as playColumns)
  // picks who takes the channel's tone, level and mixer bits; with none
  // sounding the planned part is heard. The planned part's buzz and noise
  // are in the frame the planner made, so the hidden line's buzz reaches
  // the chip. -> the readings for the frame, as playColumns gives them,
  // one a channel.
  function overlayColumns(chip, ks, r, song, period) {
    var per = [null, null, null];
    ks.forEach(function (k) {
      var muted = chip.columnMute[k];
      var res = [{ s: r.slice(), sounds: !(muted && muted[0]) && (r[8 + k] & 0x1f) !== 0, noise: -1 }];
      chip.extra[k].forEach(function (st, j) {
        var s = new Uint8Array(14);
        playChannel(st, k, chip, song, period, s);
        res.push({ s: s, sounds: !(muted && muted[j + 1]) && (s[8 + k] & 0x1f) !== 0, noise: -1 });
      });
      var heard = overRule(chip, k, res, chip.extra[k], true);
      if (heard.over) heardFrom(r, k, heard.over.s, heard.overLevel);
      else if (heard.win > 0) heardFrom(r, k, res[heard.win].s, heard.level);
      else if (heard.win === 0 && heard.level >= 0) r[8 + k] = heard.level;
      else if (heard.win === -1 && muted && muted[0]) r[8 + k] = 0;
      per[k] = { win: heard.win === -1 ? 0 : heard.win, on: heard.on };
    });
    return per;
  }

  // One frame of one chip.
  function playFrame(chip, song, period) {
    var r = new Uint8Array(14);
    var envelopeTotal = 0;
    chip.buzzMove = 0;
    chip.buzzMoves = 0;
    chip.noiseRanks = NOISE_RANKS[song.noiseOrder || 'ABC'];
    chip.noiseRank = -1;
    for (var k = 0; k < 3; k++) {
      if (chip.extra[k].length) envelopeTotal += playColumns(chip, k, song, period, r);
      else envelopeTotal += playChannel(chip.channels[k], k, chip, song, period, r);
      // Mute and solo over labelled cells: the planner's rule (core.laneSilenced), frame by frame.
      if (chip.silenced && !chip.extra[k].length && core.laneSilenced(chip.channels[k].heardPart, chip.silenced)) r[8 + k] = 0;
    }

    // A buzz a channel would have takes the song's one buzz total of this
    // frame: every channel's buzz offset on a line with noise off, as the
    // register does (pt3-spec 7 step 5).
    for (var w = 0; w < 3; w++) {
      var want = chip.wants[w] && chip.wants[w].envelope;
      if (want && addsTotal.has(want)) { addsTotal.delete(want); want.period = (want.period + envelopeTotal) & 0xffff; }
    }
    // shared registers; a buzz move is added last (19.3 point 2)
    var envelope = (chip.envelopePeriod + envelopeTotal + chip.envelopeSlideAmount + chip.buzzMove) & 0xffff;
    r[11] = envelope & 0xff;
    r[12] = (envelope >> 8) & 0xff;
    // CHOICE: the noise offset stays as the last channel with noise on left
    // it; only the envelope total is said to start from 0 each frame.
    r[6] = (chip.baseNoise + chip.frameNoiseOffset) & 0x1f;

    if (chip.envelopeSlideCounter > 0) {
      chip.envelopeSlideCounter -= 1;
      if (chip.envelopeSlideCounter === 0) {
        chip.envelopeSlideCounter = chip.envelopeSlideDelay;
        chip.envelopeSlideAmount += chip.envelopeSlideStep;
      }
    }

    // The envelope shape is written only on a frame where an envelope
    // command was read; writing it restarts the envelope on the chip.
    r[13] = chip.shapeToWrite;
    if (chip.shapeToWrite !== NO_WRITE) chip.lastShape = chip.shapeToWrite;
    chip.shapeToWrite = NO_WRITE;
    return r;
  }

  // The register frames for one chip of the song, one per player tick: the
  // song played once (and, if the loop carries sound over, the loop a second
  // time: see sequenceSong).
  // options: { chipIndex } (default 0)
  function renderRegisterFrames(song, options) {
    var chipIndex = options && options.chipIndex !== undefined ? options.chipIndex : 0;
    var result = sequenceSong(song);
    if (!(chipIndex >= 0 && chipIndex < result.chips.length) || Math.floor(chipIndex) !== chipIndex) {
      throw new RangeError('the song has no chip ' + chipIndex);
    }
    return result.chips[chipIndex];
  }

  // A part's notes played as a tracker column plays its cells (UIX-026: a
  // part note holds everything a cell can, docs/design/every-view.md 3.4),
  // by the same channel machine as a block of cells (applyCell,
  // playChannel, playFrame), on a chip of their own. `notes`, in the order
  // they start: [{ on, off (frames), note, volume (1 to 15, the note's
  // loudness; 0: heard silent), cells ([{ frame, cell }]: the note's own
  // cell, without its note and volume, on its first frame, and the later
  // cells under it), steps (optional, a chord's: each frame's semitones
  // above `note`), played (true: the note is played as cells; a note
  // without it gives the column only its pitch, so a portamento after it
  // glides from it) }]. A note starts with its cell, ends with a note off
  // where no note starts on its end frame, and the column carries the
  // instrument, ornament, base noise and slide from note to note, as a
  // column of cells does. `under` (optional, with `played`): { sample, env }
  // the note's own sound as an instrument (core.blockPlan), played under its
  // cells: its instrument where its cell names none, from no ornament and
  // no move, its buzz as `env` ({ period, shape } or null) without a shape
  // written but the sound's own; `off` is then where the part's next note
  // starts, so the sound's fade plays. -> for each note with `played`, its
  // frames from `on` to `off`: [tone period, volume register, mixer bits (1 tone off,
  // 2 noise off), noise period, buzz period, shape written (or NO_WRITE),
  // the shape in force]. `base` (optional): the block's base noise on each
  // frame, shared by every part as the chip's one noise register is
  // (D0k, 16 December 2026), in place of the column's own.
  function cellColumn(song, notes, length, base) {
    var period = periodLookup(song);
    var chip = newChip();
    var ch = chip.channels[0];
    var state = { pace: core.songPace ? core.songPace(song) : song.speed };
    var out = notes.map(function (n) { return n.played ? [] : null; });
    var starts = {};
    var ends = {};
    var later = {};
    notes.forEach(function (n, i) {
      (starts[n.on] = starts[n.on] || []).push(i);
      (ends[n.off] = ends[n.off] || []).push(i);
      (n.cells || []).forEach(function (c) { if (c.frame > n.on && c.frame < n.off) (later[c.frame] = later[c.frame] || []).push({ i: i, cell: c.cell }); });
    });
    var now = -1;
    for (var f = 0; f < length; f++) {
      if (now >= 0 && ends[f] && ends[f].indexOf(now) !== -1 && !starts[f]) { applyCell({ note: 'off' }, ch, chip, state, song, period); now = -1; }
      (starts[f] || []).forEach(function (i) {
        var n = notes[i];
        var cell = { note: n.note };
        var under = n.played ? n.under : null;
        if (n.played) {
          var own = (n.cells || []).filter(function (c) { return c.frame === n.on; })[0];
          if (own) Object.keys(own.cell).forEach(function (k) { cell[k] = own.cell[k]; });
          cell.volume = Math.max(1, n.volume);
        }
        // A note playing its own sound under its cells starts as that
        // sound alone: its instrument, no ornament and no move but its
        // cells' own, the buzz the sound starts with (its shape written
        // where the sound writes it).
        if (under) {
          if (cell.sample === undefined) cell.sample = under.sample;
          if (cell.ornament === undefined) cell.ornament = 0;
          ch.moveNote = null;
          ch.moveBuzz = null;
        }
        applyCell(cell, ch, chip, state, song, period);
        if (under && cell.envelope === undefined) {
          ch.envelopeOn = !!under.env;
          if (under.env) {
            ch.envelopeAsk = { period: under.env.period, shape: under.env.shape };
            chip.envelopePeriod = under.env.period;
          }
        }
        now = i;
      });
      (later[f] || []).forEach(function (x) { if (x.i === now) applyCell(x.cell, ch, chip, state, song, period); });
      var n = now >= 0 ? notes[now] : null;
      ch.arp = n && n.steps ? n.steps[f - n.on] || 0 : 0;
      if (base) chip.baseNoise = base[f];
      var r = playFrame(chip, song, period);
      if (n && out[now] && f < n.off) {
        out[now].push([r[0] | (r[1] << 8), n.volume > 0 ? r[8] : 0, (r[7] & 1) | ((r[7] >> 2) & 2), r[6], r[11] | (r[12] << 8), r[13], chip.lastShape]);
      }
    }
    return out;
  }

  // How long the song plays, in seconds: its frames played once (not the
  // loop's second time through), at the target machine's real frame rate
  // (ENG-011).
  function playingSeconds(song) {
    var r = sequenceSong(song);
    var once = r.loop.carried ? r.loopFrame : r.frames.length;
    return once / core.rateOf(song);
  }

  // True when the song's noise order (song.noiseOrder) changes a frame it
  // plays, against the same song with none (A, B, C): the exports whose
  // players set the noise in that order take the song only where it does not.
  function noiseOrderMatters(song) {
    if (!song.noiseOrder || song.noiseOrder === 'ABC') return false;
    var plain = Object.assign({}, song);
    delete plain.noiseOrder;
    var a = sequenceSong(song);
    var b = sequenceSong(plain);
    var whole = function (r) { return r.chips.map(function (list, c) { return list.concat(r.outro.chips[c] || []); }); };
    return a.loopFrame !== b.loopFrame || !sameFrames(whole(a), 0, whole(b), 0);
  }

  core.noiseOrderMatters = noiseOrderMatters;
  core.MOST_FRAMES = MOST_FRAMES;
  core.playingSeconds = playingSeconds;
  core.scaleVolume = scaleVolume;
  core.sequenceSong = sequenceSong;
  core.sequenceSongSteps = sequenceSongSteps;
  core.renderRegisterFrames = renderRegisterFrames;
  core.cellColumn = function (song, notes, length, base) { return withForms(function () { return cellColumn(song, notes, length, base); }); };
  core.INSTRUMENT_ENVELOPE_PERIOD = INSTRUMENT_ENVELOPE_PERIOD;
  core.instrumentEnvelopeOf = instrumentEnvelopeOf;
  core.withInstrumentEnvelopes = withInstrumentEnvelopes;
  // A function from a note number to its tone period under the song's tuning.
  core.songPeriodLookup = periodLookup;
})();
