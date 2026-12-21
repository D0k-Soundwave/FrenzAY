// SPDX-License-Identifier: GPL-3.0-or-later
// True tempo (EDT-020): a song plays at the tempo asked for, not only at the
// nearest whole number of frames a step. Where a tempo needs it, steps take
// two neighbouring speeds in a fixed repeating order (for example 6, 6, 6,
// 7), worked out for the real frame rate of the machine the song is for
// (ENG-011), so the beat stays true (docs/specs/compact-player-spec.md
// section 17).
//
//   core.speedPattern(exact, length) -> the speeds, 1 to 64 of them, for
//     `exact` frames a step, fitted to blocks of `length` steps (17.2.1):
//     among the runs of 64 or fewer whose length divides `length` (every
//     run where it is not given), the shortest whose average is within
//     TEMPO_ERROR of it, else the shortest within TEMPO_ERROR_WIDE, else
//     the closest (the shortest of equals). Every block and the loop then
//     start at the same place in the run, so blocks stay shared.
//   core.blockLength(song) -> the greatest common divisor of the lengths
//     of the blocks the song plays (0 where it plays none). A working copy
//     an export makes in other blocks (a long block split, a song of cells
//     fitted) carries `tempoBlocks`, the block length of the song it was
//     made from, so it keeps that song's runs and plays as it does.
//   core.tempoSpeeds(song, bpm) -> the speeds for `bpm` beats a minute on
//     the song's machine, at its rows a beat, fitted to its blocks
//   core.exactFrames(song, bpm) -> frames a step that `bpm` asks for
//   core.tempoPlayed(song, bpm) -> { bpm, error, about }: the tempo the
//     speeds for `bpm` really play on the song's machine, the fraction it is
//     off by, and whether it is approximate (`about`: no run that fits the
//     blocks came within TEMPO_ERROR_WIDE, so the closest was taken; the
//     Tempo box then says "About {n} bpm", 7 December 2026)
//   core.songPace(song) -> the pace the song starts with
//   core.effectPace(song, fx) -> the pace a speed effect sets (a tempo's
//     from its first speed, or from speed `at` of its run where it has one)
//   core.paceEffect(pace) -> the speed effect that sets `pace`
//   core.paceOf(x) -> a pace from a pace or a plain speed
//   core.paceLength(pace) -> the frames of the step it is on
//   core.paceNext(pace) -> the pace of the step after
//   core.paceBpm(song, pace) -> the tempo it plays, beats a minute
//   core.sameTempo(a, b) -> true if two paces play the same from here on
//   core.sameRun(a, b) -> true if two paces are the same run of speeds,
//     wherever in it each one is
//   core.loopPace(song, end, there) -> the pace the loop starts with: the
//     one in force at the loop position (`there`, as it first played) where
//     the song ends on another tempo, else the one it ends with (`end`);
//     a song whose tempos were made of its plain speeds (`speedLoop`, set
//     by keepTempo) keeps the one it ends with, as its speeds did
//   core.keepTempo(song, from) -> the song, just moved from machine
//     `from` to the one it names, with each plain speed made the tempo it
//     played on `from` (EDT-020: every song keeps its tempo on every
//     machine); changes the song
//   core.onMachine(song, machine) -> a copy of the song on `machine`, with
//     that machine's chip clock and its tempo kept; the song itself where
//     it is on that machine already
//   core.usesTempo(song) -> true if the song asks for a tempo anywhere
//   core.explicitSpeeds(song) -> the song with its tempos as plain speeds
//     on the steps that change, or null where that cannot play the same
//
// A pace is { speeds, at }: the speeds in turn and the one the next step
// takes. A plain speed is a pace of one speed. The count of steps runs on
// across blocks, positions and the loop; only a new tempo or speed starts
// it again (compact-player-spec.md 17.1). At the loop, a song that asks
// for a tempo anywhere gets back the tempo in force at the loop position
// where it ends on another (17.1 rule 3); a song of plain speeds only
// keeps the speed it ends with, as PT3 plays it.
//
// Pure: no page, no sound.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // The error a speed pattern may leave: 0.1% of the tempo, else 0.25%
  // where no run that fits the blocks comes within 0.1% [A: the figures,
  // set by EDT-020; the shortest run under each is taken].
  var TEMPO_ERROR = 0.001;
  var TEMPO_ERROR_WIDE = 0.0025;
  // The longest run: 64 speeds, the most the compact form's speed pattern
  // item holds (compact-player-spec.md 17.1).
  var MOST_SPEEDS = 64;
  var SPEED_MIN = 1, SPEED_MAX = 255;

  // The speeds for `exact` frames a step. k long steps among n are spread
  // as evenly as they go, the long ones last (6, 6, 6, 7).
  function speedPattern(exact, length) {
    if (!(exact > 0) || !isFinite(exact)) throw new RangeError('frames a step must be above zero');
    if (exact <= SPEED_MIN) return [SPEED_MIN];
    if (exact >= SPEED_MAX) return [SPEED_MAX];
    var lo = Math.floor(exact);
    var fits = length > 0 ? Math.floor(length) : 0;
    var closest = null, wide = null, best = null;
    for (var n = 1; n <= MOST_SPEEDS; n++) {
      if (fits && fits % n) continue;
      var k = Math.round((exact - lo) * n);
      var error = Math.abs(lo + k / n - exact) / exact;
      var run = { n: n, k: k, error: error };
      if (closest === null || error < closest.error - 1e-12) closest = run;
      if (wide === null && error < TEMPO_ERROR_WIDE) wide = run;
      if (error < TEMPO_ERROR) { best = run; break; }
    }
    best = best || wide || closest;
    if (best.k === best.n) return [lo + 1];
    if (best.k === 0) return [lo];
    var out = [];
    for (var i = 0; i < best.n; i++) {
      var longer = Math.floor((i + 1) * best.k / best.n) > Math.floor(i * best.k / best.n);
      out.push(longer ? lo + 1 : lo);
    }
    return out;
  }

  var rowsPerBeat = App.core.small.rowsPerBeat;

  function exactFrames(song, bpm) { return core.rateOf(song) * 60 / (bpm * rowsPerBeat(song)); }

  function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }
  function blockLength(song) {
    if (song.tempoBlocks > 0) return song.tempoBlocks;
    var length = 0;
    var positions = song.positions || [];
    for (var i = 0; i < positions.length; i++) {
      var p = song.patterns[positions[i]];
      if (p && p.rows > 0) length = gcd(p.rows, length);
    }
    return length;
  }

  // The speeds for a tempo on the song's machine, fitted to its blocks,
  // remembered: the same tempo is asked for at every step of every block.
  var memo = new Map();
  function tempoSpeeds(song, bpm) {
    var exact = exactFrames(song, bpm);
    var length = blockLength(song);
    var key = exact + '/' + length;
    var got = memo.get(key);
    if (got) return got;
    got = Object.freeze(speedPattern(exact, length));
    if (memo.size > 256) memo.clear();
    memo.set(key, got);
    return got;
  }

  // What the speeds for a tempo really play, and whether that is only about the tempo asked for.
  function tempoPlayed(song, bpm) {
    if (!(bpm > 0) || !isFinite(bpm)) return { bpm: bpm, error: 0, about: false };
    var speeds = tempoSpeeds(song, bpm);
    var average = speeds.reduce(function (a, b) { return a + b; }, 0) / speeds.length;
    var error = Math.abs(average - exactFrames(song, bpm)) / exactFrames(song, bpm);
    return { bpm: core.rateOf(song) * 60 / (average * rowsPerBeat(song)), error: error, about: error >= TEMPO_ERROR_WIDE };
  }

  function paceOf(x) {
    if (typeof x === 'number') return { speeds: [x], at: 0 };
    return x;
  }
  // A pace from a tempo keeps it (bpm), for what shows or writes the tempo.
  function songPace(song) {
    return typeof song.bpm === 'number' ? { speeds: tempoSpeeds(song, song.bpm), at: 0, bpm: song.bpm } : { speeds: [song.speed], at: 0 };
  }
  function effectPace(song, fx) {
    if (typeof fx.bpm !== 'number') return { speeds: [fx.frames], at: 0 };
    var speeds = tempoSpeeds(song, fx.bpm);
    return { speeds: speeds, at: (fx.at || 0) % speeds.length, bpm: fx.bpm };
  }
  function paceEffect(pace) {
    var p = paceOf(pace);
    var fx = { type: 'speed', frames: p.speeds[p.at] };
    if (typeof p.bpm === 'number') { fx.bpm = p.bpm; if (p.at) fx.at = p.at; }
    return fx;
  }
  function paceLength(pace) { var p = paceOf(pace); return p.speeds[p.at]; }
  function paceNext(pace) {
    var p = paceOf(pace);
    return p.speeds.length === 1 ? p : { speeds: p.speeds, at: (p.at + 1) % p.speeds.length, bpm: p.bpm };
  }
  function paceFrames(pace) {
    var p = paceOf(pace);
    return p.speeds.reduce(function (a, b) { return a + b; }, 0) / p.speeds.length;
  }
  function paceBpm(song, pace) {
    var p = paceOf(pace);
    return typeof p.bpm === 'number' ? p.bpm : core.rateOf(song) * 60 / (paceFrames(p) * rowsPerBeat(song));
  }
  function sameTempo(a, b) {
    var x = paceOf(a), y = paceOf(b);
    if (x.speeds.length !== y.speeds.length) return false;
    for (var i = 0; i < x.speeds.length; i++) {
      if (x.speeds[(x.at + i) % x.speeds.length] !== y.speeds[(y.at + i) % y.speeds.length]) return false;
    }
    return true;
  }

  function sameRun(a, b) {
    var x = paceOf(a), y = paceOf(b);
    for (var shift = 0; shift < y.speeds.length; shift++) {
      if (sameTempo({ speeds: x.speeds, at: 0 }, { speeds: y.speeds, at: shift })) return true;
    }
    return false;
  }
  function loopPace(song, end, there) {
    if (!there || !usesTempo(song) || song.speedLoop || sameRun(end, there)) return end;
    return there;
  }

  // True if the song asks for a tempo anywhere (its own or a change's).
  function usesTempo(song) {
    if (typeof song.bpm === 'number') return true;
    return song.patterns.some(function (p) {
      return core.songChips.someCells(p, function (list) {
        return list.some(function (cell) { return !!(cell && cell.effects && cell.effects.some(function (fx) { return fx.type === 'speed' && typeof fx.bpm === 'number'; })); });
      });
    });
  }

  // The song with every tempo written out as plain speeds: a speed effect
  // on each step whose speed differs from the step before (a block's first
  // step where any way into it differs), for a format that holds only
  // speeds, such as PT3 (pt3-spec.md section 6, effect B). Every block must
  // take the same speeds each time it plays, on the first pass and every
  // pass of the loop until the run of speeds lines up again; where one does
  // not, -> null (the song cannot be written so). A song with no tempo
  // comes back as it is.
  function explicitSpeeds(song) {
    if (!usesTempo(song)) return song;
    var seen = {};
    var into = {};
    var pace = songPace(song);
    var prev = null;
    var ok = true;
    var atLoop = null;
    // A song with no loop point is read from its first position, as one looping there (core.playsOnce).
    var loopAt = core.playsOnce(song) ? 0 : song.loopPosition;
    var play = function (from) {
      for (var i = from; i < song.positions.length && ok; i++) {
        var pi = song.positions[i];
        if (i === loopAt) {
          if (atLoop === null) atLoop = pace; else pace = loopPace(song, pace, atLoop);
        }
        var bp = core.blockPace(song, pi, pace);
        var key = bp.speeds.join(',');
        if (seen[pi] !== undefined && seen[pi] !== key) { ok = false; return; }
        seen[pi] = key;
        (into[pi] = into[pi] || []).push(prev);
        if (bp.speeds.length) prev = bp.speeds[bp.speeds.length - 1];
        pace = bp.end;
      }
    };
    play(0);
    var starts = {};
    for (var pass = 0; ok && pass <= MOST_SPEEDS; pass++) {
      var at = pace.speeds.join(',') + '@' + pace.at + '@' + prev;
      if (starts[at]) break;
      starts[at] = true;
      play(loopAt);
    }
    if (!ok) return null;
    var s = JSON.parse(JSON.stringify(song));
    delete s.bpm;
    var first = seen[song.positions[0]];
    if (first) s.speed = Number(first.split(',')[0]);
    s.patterns.forEach(function (p, pi) {
      core.songChips.forEachCells(p, function (list) {
        list.forEach(function (cell, r) {
          if (!cell || !cell.effects) return;
          cell.effects.forEach(function (fx) { delete fx.bpm; });
          if (seen[pi] === undefined) return;
          var kept = cell.effects.filter(function (fx) { return fx.type !== 'speed'; });
          if (kept.length) cell.effects = kept; else delete cell.effects;
          if (!Object.keys(cell).length) list[r] = null;
        });
      });
      if (seen[pi] === undefined || !p.rows) return;
      var speeds = seen[pi].split(',').map(Number);
      for (var r = 0; r < p.rows; r++) {
        var need = r > 0 ? speeds[r] !== speeds[r - 1] : into[pi].some(function (x) { return (x === null ? s.speed : x) !== speeds[0]; });
        if (!need) continue;
        var cell = core.songChips.cellsAt(p, '1A')[r] || {};
        cell.effects = (cell.effects || []).concat([{ type: 'speed', frames: speeds[r] }]);
        core.songChips.cellsAt(p, '1A')[r] = cell;
      }
    });
    return s;
  }

  // A song moved to another machine keeps its tempo (EDT-020: every song
  // on every machine, songs set by plain speeds included): each plain
  // speed, the song's own and each change's, becomes the tempo it played
  // on the machine it came from, so it is fitted by the true-tempo rule on
  // the new one as a tempo is. A tempo already asked for stays as it is.
  // Between machines of the same frame rate nothing changes. Changes
  // `song` (already on its new machine) and returns it.
  var TEMPO_MOST = 3000;
  function keepTempo(song, from) {
    if (!from || from === song.target.machine) return song;
    var fromRate = core.frameRate(from) * core.rateOf(song) / core.frameRate(song.target.machine);
    if (fromRate === core.rateOf(song)) return song;
    var bpmOf = function (frames) { return Math.min(TEMPO_MOST, fromRate * 60 / (frames * rowsPerBeat(song))); };
    // A song of plain speeds keeps the speed it ends with at the loop, as
    // it played there; the tempos made of them do the same (loopPace).
    if (!usesTempo(song)) song.speedLoop = true;
    if (typeof song.bpm !== 'number') song.bpm = bpmOf(song.speed);
    song.patterns.forEach(function (p) {
      core.songChips.forEachCells(p, function (list) {
        list.forEach(function (cell) {
          if (!cell || !cell.effects) return;
          cell.effects.forEach(function (fx) {
            if (fx.type !== 'speed' || typeof fx.bpm === 'number') return;
            fx.bpm = bpmOf(fx.frames);
            fx.frames = tempoSpeeds(song, fx.bpm)[0];
          });
        });
      });
    });
    song.speed = tempoSpeeds(song, song.bpm)[0];
    return song;
  }
  // A copy of the song on `machine`: its chip clock from the machine table
  // and its tempo kept (keepTempo). The song itself when it is there already
  // with that clock. A PT3 import is set on the Pentagon with the 128K's
  // clock (importPT3): on the Pentagon it keeps its speeds and takes the
  // Pentagon's clock, as every export for the Pentagon has.
  function onMachine(song, machine) {
    if (!machine) return song;
    var clock = core.machines.chipClock(machine);
    if (clock === null) clock = undefined;
    if (machine === song.target.machine && song.target.clock === clock) return song;
    var s = JSON.parse(JSON.stringify(song));
    s.target.machine = machine;
    s.target.clock = clock;
    // Its stored sounds written at the new clock (FMT-032).
    if (core.soundForm) core.soundForm.songAtClock(s);
    return keepTempo(s, song.target.machine);
  }

  core.keepTempo = keepTempo;
  core.onMachine = onMachine;
  core.usesTempo = usesTempo;
  core.explicitSpeeds = explicitSpeeds;
  core.TEMPO_ERROR = TEMPO_ERROR;
  core.TEMPO_ERROR_WIDE = TEMPO_ERROR_WIDE;
  core.blockLength = blockLength;
  core.TEMPO_MOST_SPEEDS = MOST_SPEEDS;
  core.speedPattern = speedPattern;
  core.exactFrames = exactFrames;
  core.tempoSpeeds = tempoSpeeds;
  core.tempoPlayed = tempoPlayed;
  core.paceOf = paceOf;
  core.songPace = songPace;
  core.effectPace = effectPace;
  core.paceEffect = paceEffect;
  core.paceLength = paceLength;
  core.paceNext = paceNext;
  core.paceFrames = paceFrames;
  core.paceBpm = paceBpm;
  core.sameTempo = sameTempo;
  core.sameRun = sameRun;
  core.loopPace = loopPace;
})();
