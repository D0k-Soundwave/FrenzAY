// SPDX-License-Identifier: GPL-3.0-or-later
// Subsongs (EDT-013, roadmap M4.25): several songs in one project sharing
// its sounds, such as a title tune, a level tune and a game over, exported
// together as a song set with one player (EXP-006). Pure: no page.
//
// The project's own song is song 0. Each further song is kept in
// song.subsongs with only what is its own (SUBSONG_FIELDS: title, tempo,
// time signature, key, blocks and their order, chord track, sections, Fill
// for me); the machine, tuning, instruments, ornaments, the parts' sounds
// and kits and the planner's switches are the project's, shared by all.
//
//   App.core.SUBSONG_FIELDS
//   App.core.subsongCount(song)          -> 1 + the other songs
//   App.core.subsongOf(song, i)          -> song i as a whole song (a copy, no subsongs)
//   App.core.setSubsong(song, i, whole)  -> writes song i back (its own fields;
//                                           the shared ones go to the project)
//   App.core.addSubsong(song, { title, rows }) -> the new song's number
//   App.core.removeSubsong(song, i)      -> removing song 0 makes song 1 the project's own
//   App.core.subsongErrors(song)         -> the song check's lines for song.subsongs
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var FIELDS = Object.freeze(['title', 'speed', 'bpm', 'rowsPerBeat', 'timeSignature', 'key', 'scaleLock', 'positions', 'loopPosition', 'loopRow', 'loopEnd',
    'patterns', 'chordTrack', 'sections', 'fill', 'tab']);
  // A song set holds 1 to 127 songs (compact-player-spec.md 15.9.3).
  var MOST = 127;

  var copy = function (v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); };
  var isObject = App.core.small.isObject;
  var count = function (song) { return 1 + (Array.isArray(song.subsongs) ? song.subsongs.length : 0); };
  function own(whole) {
    var out = {};
    FIELDS.forEach(function (k) { if (whole[k] !== undefined) out[k] = copy(whole[k]); });
    return out;
  }
  function inRange(song, i) {
    if (typeof i !== 'number' || Math.floor(i) !== i || i < 0 || i >= count(song)) throw new RangeError('there is no song ' + i);
  }

  function subsongOf(song, i) {
    inRange(song, i);
    var out = {};
    Object.keys(song).forEach(function (k) { if (k !== 'subsongs') out[k] = copy(song[k]); });
    if (i === 0) return out;
    var mine = song.subsongs[i - 1];
    FIELDS.forEach(function (k) { if (mine[k] !== undefined) out[k] = copy(mine[k]); else delete out[k]; });
    return out;
  }

  function setSubsong(song, i, whole) {
    inRange(song, i);
    if (!isObject(whole)) throw new TypeError('a song must be an object');
    Object.keys(whole).forEach(function (k) { if (k !== 'subsongs' && FIELDS.indexOf(k) === -1) song[k] = copy(whole[k]); });
    if (i > 0) { song.subsongs[i - 1] = own(whole); return; }
    FIELDS.forEach(function (k) { if (whole[k] !== undefined) song[k] = copy(whole[k]); else delete song[k]; });
  }

  function addSubsong(song, options) {
    var o = options || {};
    if (count(song) >= MOST) throw new RangeError('a project holds at most ' + MOST + ' songs');
    var t = song.target;
    var rows = o.rows === undefined ? (song.patterns && song.patterns[0] ? song.patterns[0].rows : 64) : o.rows;
    var fresh = core.createSong({
      target: { machine: t.machine, chips: t.chips, chipType: t.chipType, clock: t.clock, rate: t.rate, stereo: t.stereo, stereoWidth: t.stereoWidth },
      rows: rows, speed: song.speed, title: o.title === undefined ? '' : o.title
    });
    var mine = own(fresh);
    delete mine.fill;
    song.subsongs = (Array.isArray(song.subsongs) ? song.subsongs : []).concat([mine]);
    return song.subsongs.length;
  }

  function removeSubsong(song, i) {
    inRange(song, i);
    if (count(song) === 1) throw new RangeError('the last song of a project cannot be removed');
    if (i === 0) {
      var next = song.subsongs[0];
      FIELDS.forEach(function (k) { if (next[k] !== undefined) song[k] = copy(next[k]); else delete song[k]; });
    }
    song.subsongs.splice(i === 0 ? 0 : i - 1, 1);
    if (!song.subsongs.length) delete song.subsongs;
  }

  function subsongErrors(song) {
    var list = song.subsongs;
    if (!Array.isArray(list)) return ['subsongs: must be a list'];
    if (list.length + 1 > MOST) return ['subsongs: a project holds at most ' + MOST + ' songs'];
    var out = [];
    list.forEach(function (x, n) {
      var at = 'subsongs[' + n + ']';
      if (!isObject(x)) { out.push(at + ': must be an object'); return; }
      Object.keys(x).forEach(function (k) { if (FIELDS.indexOf(k) === -1) out.push(at + '.' + k + ': is the project\'s, shared by every song'); });
      if (out.length) return;
      core.validateSong(subsongOf(song, n + 1)).errors.forEach(function (e) { out.push(at + '.' + e); });
    });
    return out;
  }

  core.SUBSONG_FIELDS = FIELDS;
  core.subsongCount = count;
  core.subsongOf = subsongOf;
  core.setSubsong = setSubsong;
  core.addSubsong = addSubsong;
  core.removeSubsong = removeSubsong;
  core.subsongErrors = subsongErrors;
})();
