// SPDX-License-Identifier: GPL-3.0-or-later
// What the SQT and STP imports share (FMT-014, FMT-022): finding the module
// in a file that has a player in front of it, the volume table that turns
// an attenuation into the app's channel volume, the empty frames, the song
// itself, and the frame-for-frame comparison of the song as the app plays it
// with the ported player's own playback (src/formats/zxtune/).
//
//   formats.zxImport.findModule(bytes, check)  -> { bytes, offset } or null
//   formats.zxImport.volumes(attenuations)     -> { table, rowFor(a), merged }
//   formats.zxImport.position(k, length, loop) -> the frame a list of that length
//        and loop plays k frames after its start
//   formats.zxImport.compare(ours, theirs, count) -> { frames, same, first }
//   formats.zxImport.song(fields)              -> a song with the fields given
//   formats.zxImport.loopCopies(first, again, most) -> { copies, back, settled }
//   formats.zxImport.withCopies(positions, loop, made) -> { positions, loop }
//   formats.zxImport.compareWithLoop(played, theirs) -> { first, loop }
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;

  // The module, at the start of the file or, in a file that has a player
  // in front of it (a compiled tune), where the decoder's check first
  // passes and the module reads [M: 2 SQT and 1 STP of the scene
  // collection, 9 December 2026, at byte 1296 and 1896].
  function findModule(bytes, check, parse) {
    if (check(bytes)) return { bytes: bytes, offset: 0 };
    for (var i = 1; i + 200 < bytes.length; i++) {
      var sub = bytes.subarray(i);
      if (!check(sub)) continue;
      try { parse(sub); return { bytes: sub, offset: i }; } catch { /* the next place */ }
    }
    return null;
  }

  // The channel volume for each attenuation the song uses (0 to 15, taken
  // from the sample's level; a cell's volume is 1 to 15, so at most fifteen
  // rows). levels[row][l] is the level less the attenuation, held at 0.
  // The attenuations used, and 0 (a channel's volume before any is set),
  // each get a row, from row 15 for attenuation 0 down, in order. played
  // (optional): played[a][l] true where a frame plays level l under
  // attenuation a. When all sixteen are used, two that give the same level
  // for every level played under either share a row; only if no two do,
  // 15 shares 14's row (merged: then a level 15 under attenuation 15 plays
  // as 1).
  function volumes(used, played) {
    var p = played || {};
    var same = function (a, b) {
      for (var l = 0; l < 16; l++) {
        if (((p[a] && p[a][l]) || (p[b] && p[b][l])) && Math.max(0, l - a) !== Math.max(0, l - b)) return false;
      }
      return true;
    };
    var heard = function (a) { return !!p[a] && Object.keys(p[a]).length > 0; };
    var groups = [];
    for (var a = 0; a <= 15; a++) if (a === 0 || used[a]) groups.push([a]);
    var merged = false;
    if (groups.length > 15) {
      var pair = null;
      for (var x = 15; x >= 1 && !pair; x--) {
        for (var y = x - 1; y >= 0 && !pair; y--) if (same(x, y)) pair = [y, x];
      }
      if (!pair) { pair = [14, 15]; merged = true; }
      groups = groups.filter(function (g) { return g[0] !== pair[1]; });
      groups.forEach(function (g) { if (g[0] === pair[0]) g.push(pair[1]); });
    }
    var rowOf = {};
    var attOfRow = [];
    for (var row = 0; row < 16; row++) attOfRow.push(15);
    groups.forEach(function (g, i) {
      g.forEach(function (att) { rowOf[att] = 15 - i; });
      // a shared row plays as the attenuation heard on it
      attOfRow[15 - i] = g.length > 1 && !heard(g[0]) ? g[1] : g[0];
    });
    var levels = attOfRow.map(function (att) {
      var out = [];
      for (var l = 0; l < 16; l++) out.push(Math.max(0, l - att));
      return out;
    });
    return { table: { name: 'Attenuation', levels: levels }, rowFor: function (v) { return rowOf[v]; }, merged: merged };
  }

  // The most copies of the loop's positions an import writes: a guard
  // against a loop that never comes round again [A: 16, a guess; the scene
  // SQT and STP songs need at most 5, M: 182 files, 9 December 2026].
  var MOST_LOOP_COPIES = 16;
  // The most positions the copies may bring a song to: the compact form's
  // and PT3's 255 (compact-player-spec.md section 3), so the copies never
  // cost a song those exports.
  var MOST_POSITIONS = 255;

  function position(k, length, loop) {
    return k < length ? k : loop + (k - length) % (length - loop);
  }

  // The same sound in two frames: for each channel that can be heard (a
  // level above 0 or the envelope), its level, envelope bit, tone and noise
  // switches, its tone period when its tone is on, the noise period when
  // its noise is on; and the envelope's period, shape and restart in a
  // frame where a channel uses it. Shapes that sound the same are the same
  // (0 to 3 and 9; 4 to 7 and 15).
  function shapeClass(s) { return s <= 3 ? 9 : s <= 7 ? 15 : s; }
  function sameFrame(a, b, aRestart, bRestart) {
    var env = false;
    for (var c = 0; c < 3; c++) {
      var va = a[8 + c], vb = b[8 + c];
      var heardA = (va & 15) > 0 || (va & 16), heardB = (vb & 15) > 0 || (vb & 16);
      if (!heardA && !heardB) continue;
      if ((va & 31) !== (vb & 31)) return false;
      var toneA = !(a[7] & (1 << c)), toneB = !(b[7] & (1 << c));
      var noiseA = !(a[7] & (8 << c)), noiseB = !(b[7] & (8 << c));
      if (toneA !== toneB || noiseA !== noiseB) return false;
      if (toneA && (((a[c * 2 + 1] & 15) << 8) | a[c * 2]) !== (((b[c * 2 + 1] & 15) << 8) | b[c * 2])) return false;
      if (noiseA && (a[6] & 31) !== (b[6] & 31)) return false;
      if (va & 16) env = true;
    }
    if (env) {
      if ((a[11] | (a[12] << 8)) !== (b[11] | (b[12] << 8))) return false;
      if (shapeClass(a[13] & 15) !== shapeClass(b[13] & 15)) return false;
      if (aRestart !== bRestart) return false;
    }
    return true;
  }

  // ours: the app's register frames (register 13 is 255 where no shape is
  // written); theirs: the ported player's frames ({ regs, written }).
  function compare(ours, theirs, count) {
    var n = Math.min(count === undefined ? Infinity : count, ours.length, theirs.length);
    var same = 0;
    var first = -1;
    var shape = 0;
    var mine = new Uint8Array(14);
    for (var i = 0; i < n; i++) {
      var o = ours[i];
      var restart = o[13] !== 255;
      if (restart) shape = o[13];
      mine.set(o);
      mine[13] = shape;
      var t = theirs[i];
      if (sameFrame(mine, t.regs, restart, (t.written & (1 << 13)) !== 0)) same += 1;
      else if (first < 0) first = i;
    }
    return { frames: n, same: same, first: first };
  }

  // The loop's second time (FMT-014; D0k, 9 December 2026: first rows that
  // do not depend on how they are entered, then copies): what the song ends
  // with goes on into the loop, so the loop's positions may be written
  // differently from how the loop is entered. firstTime: the loop's
  // positions as first written (each a JSON text); again(): writes them once
  // more, carrying on from where the player is, and gives them. Each time
  // through is kept as a copy until one is written the same as an earlier
  // time (settled: the song loops to that time, the first time's loop or a
  // copy, and from then on repeats as the player does: a held note's
  // ornament that comes round again a few times later, for one) or `most`
  // copies are made (the song then loops to the last). -> { copies:
  // [[text...]], back (0: the song's own loop, n: the n-th copy), settled }
  function loopCopies(firstTime, again, most) {
    var times = [JSON.stringify(firstTime)];
    var copies = [];
    for (;;) {
      var next = again();
      var at = times.indexOf(JSON.stringify(next));
      if (at >= 0) return { copies: copies, back: at, settled: true };
      if (copies.length === most) return { copies: copies, back: copies.length, settled: false };
      copies.push(next);
      times.push(JSON.stringify(next));
    }
  }
  // The positions with the copies after them, and the loop position: the
  // start of the time the loop goes back to (loopCopies' back).
  function withCopies(positions, loop, made) {
    var all = positions.slice();
    made.copies.forEach(function (c) { all = all.concat(c); });
    return { positions: all, loop: made.back ? positions.length + (made.back - 1) * made.copies[0].length : loop };
  }

  // Where our own sequencer finds the song's loop does not settle (its
  // third time through differs from its second: a held sound whose place
  // drifts from one time to the next), the loop's positions are written
  // again after the song, the loop going back to the same place, so one
  // time through the loop is two, three and so on of the song's, until the
  // sequencer finds it settles; `used` copies already written count
  // towards the limit (MOST_LOOP_COPIES). Where it never settles within the
  // limit the song is left as it was. -> { song (the same one, or with
  // the copies), added, played (core.sequenceSong's answer for it) }
  function settleLoop(s, used) {
    var played;
    try { played = core.sequenceSong(s); } catch { return { song: s, added: 0, played: null }; }
    if (played.loop.settles) return { song: s, added: 0, played: played };
    var part = s.positions.slice(s.loopPosition);
    var t = Object.assign({}, s);
    for (var n = 1; used + n <= MOST_LOOP_COPIES && t.positions.length + part.length <= MOST_POSITIONS; n++) {
      t = Object.assign({}, t, { positions: t.positions.concat(part) });
      var p = core.sequenceSong(t);
      if (p.loop.settles) return { song: t, added: n, played: p };
    }
    return { song: s, added: 0, played: played };
  }
  // The app's playback (core.sequenceSong's answer) against the ported
  // player's (once through, then the loop once more): the first time and
  // the loop's second time, each { frames, same, first }.
  function compareWithLoop(played, theirs) {
    var all = played.loop.carried ? played.frames : played.frames.concat(played.frames.slice(played.loopFrame));
    var first = compare(all, theirs.frames, theirs.loopFrame);
    var whole = compare(all, theirs.frames);
    var at = whole.first >= 0 && whole.first >= first.frames ? whole.first - first.frames : -1;
    return { first: first, loop: { frames: whole.frames - first.frames, same: whole.same - first.same, first: at } };
  }

  function song(f) {
    var s = {
      formatVersion: core.SONG_FORMAT_VERSION,
      title: f.title || '',
      author: '',
      // The file does not say which machine it is for: the reference machine is assumed.
      target: { machine: core.machines.listed()[0].id, chips: 1, chipType: ['AY'], clock: core.machines.listed()[0].chipClock, rate: 50, stereo: core.DEFAULT_STEREO, stereoWidth: core.DEFAULT_STEREO_WIDTH },
      tuning: { kind: 'table', name: f.tableName, firstNote: 24, periods: f.periods.slice(), source: { format: f.format } },
      volumeTable: f.volumeTable,
      speed: f.speed,
      rowsPerBeat: 4,
      timeSignature: { beats: 4, unit: 4 },
      key: { fifths: 0, mode: 'major' },
      keyUnknown: true,
      scaleLock: false,
      positions: f.positions,
      loopPosition: f.loopPosition,
      patterns: f.patterns,
      samples: f.samples,
      ornaments: f.ornaments,
      parts: [],
      kits: [],
      chordTrack: [],
      sections: [],
      sources: [],
      meta: { createdWith: f.createdWith, profile: 'game-safe' }
    };
    // The order the player sets the noise in, where it is not A, B, C.
    if (f.noiseOrder) s.noiseOrder = f.noiseOrder;
    return s;
  }

  formats.zxImport = Object.freeze({ findModule: findModule, volumes: volumes, position: position, compare: compare, sameFrame: sameFrame, song: song, shapeClass: shapeClass,
    loopCopies: loopCopies, withCopies: withCopies, settleLoop: settleLoop, compareWithLoop: compareWithLoop, MOST_LOOP_COPIES: MOST_LOOP_COPIES });
})();
