// SPDX-License-Identifier: GPL-3.0-or-later
// The ready-made beats of the sound palette (SND-034), without the page: finding them, the version of a
// beat that suits a tempo, the drum hits a beat becomes, which beat a block's drums are, and the tiny
// picture of a beat. The beats themselves are presets.beatLibrary (presets/beat-library.js); the
// palette holds their ids (core.paletteBeats).
//
// The versions that suit a tempo: a beat is written for a middling tempo. "Half-time" stretches it to
// twice as long, so the snare lands on the third beat and everything else is half as busy; "busier"
// fills the gaps of the hats or ride with soft hits and adds a soft snare before each snare hit. The
// song's tempo is never changed; the palette option "Suit the beat to the tempo" (off unless chosen)
// picks the version when a beat is used.
//
// The two tempo edges are ASSUMED figures [A], not measured or published: FAST_BPM = 160 (a sixteenth
// step is then 60000 / 160 / 4 = 93.75 ms [C]; in fast dance music the half-time feel is the usual way to
// keep a beat from sounding frantic) and SLOW_BPM = 80 (a sixteenth step is 187.5 ms [C], where a sparse
// beat starts to feel empty). They are named constants here only, for the design side to rule on.
//
// Loaded with the beats panel on first use (after presets/beat-library.js).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var FAST_BPM = 160;   // [A] from this tempo up a beat plays half-time
  var SLOW_BPM = 80;    // [A] from this tempo down a beat plays busier
  var LEVELS = { X: 3, x: 2, o: 1 };
  var NORMAL = 2;

  function lib() { return App.presets && App.presets.beatLibrary ? App.presets.beatLibrary : { ROLES: {}, groups: [] }; }
  function groups() { return lib().groups; }
  // Every beat in order, each with the group it is in.
  function all() {
    var out = [];
    groups().forEach(function (g) { g.beats.forEach(function (b) { out.push({ beat: b, group: g }); }); });
    return out;
  }
  function find(id) {
    var list = all();
    for (var i = 0; i < list.length; i++) if (list[i].beat.id === id) return list[i].beat;
    return null;
  }
  function groupOf(id) {
    var list = all();
    for (var i = 0; i < list.length; i++) if (list[i].beat.id === id) return list[i].group;
    return null;
  }
  function count() { return all().length; }

  // ---- the versions
  function copyBeat(b) {
    var lines = {};
    Object.keys(b.lines).forEach(function (k) { lines[k] = b.lines[k]; });
    return { id: b.id, name: b.name, steps: b.steps, bars: b.bars, lines: lines, fixed: b.fixed, tags: b.tags };
  }
  // Twice as long: every step is followed by a rest, so the beat plays at half the speed.
  function halfTime(b) {
    var out = copyBeat(b);
    out.bars = b.bars * 2;
    Object.keys(b.lines).forEach(function (k) { out.lines[k] = b.lines[k].split('').map(function (c) { return c + '.'; }).join(''); });
    return out;
  }
  // Busier: the hats (or the ride) fill their gaps softly, and a soft snare comes just before each
  // snare hit; a beat with neither hats nor ride gains soft hats on the off-steps.
  function busier(b) {
    var out = copyBeat(b);
    var time = out.lines.H !== undefined ? 'H' : out.lines.R !== undefined ? 'R' : null;
    var n = b.steps * b.bars;
    if (time) out.lines[time] = out.lines[time].replace(/\./g, 'o');
    else {
      var h = '';
      for (var i = 0; i < n; i++) h += i % 2 ? 'o' : '.';
      out.lines.H = h;
    }
    if (out.lines.S !== undefined) {
      var s = out.lines.S.split('');
      for (var j = 1; j < s.length; j++) if ((b.lines.S.charAt(j) === 'X' || b.lines.S.charAt(j) === 'x') && b.lines.S.charAt(j - 1) === '.') s[j - 1] = 'o';
      out.lines.S = s.join('');
    }
    // A beat whose hats were already full and whose snare has no room still gets busier: a soft kick
    // pickup at the last free step before the end.
    if (JSON.stringify(out.lines) === JSON.stringify(b.lines)) {
      var k = (out.lines.K || new Array(n + 1).join('.')).split('');
      for (var q = n - 1; q >= 0; q--) if (k[q] === '.') { k[q] = 'o'; break; }
      out.lines.K = k.join('');
    }
    return out;
  }
  // Which version suits a tempo: 'half', 'busy' or 'written' (a fill or an ending is always as written).
  function versionFor(beat, bpm) {
    if (!beat || beat.fixed || !(bpm > 0)) return 'written';
    if (bpm >= FAST_BPM) return 'half';
    if (bpm <= SLOW_BPM) return 'busy';
    return 'written';
  }
  function versionOf(beat, version) {
    return version === 'half' ? halfTime(beat) : version === 'busy' ? busier(beat) : beat;
  }
  // What the option decides for a beat at a tempo: { version, beat } (suit false: as written).
  function choose(beat, bpm, suit) {
    var version = suit ? versionFor(beat, bpm) : 'written';
    return { version: version, beat: versionOf(beat, version) };
  }

  // ---- the hits a beat makes over `steps` steps (its lines repeat from the block's start, each in its
  // own length), as drum hits in step order
  function hits(beat, steps) {
    var roles = lib().ROLES;
    var out = [];
    var length = beat.steps * beat.bars;
    for (var row = 0; row < steps; row++) {
      Object.keys(beat.lines).forEach(function (role) {
        var c = beat.lines[role].charAt(row % length);
        if (!LEVELS[c] || !roles[role]) return;
        var hit = { row: row, drum: roles[role] };
        if (LEVELS[c] !== NORMAL) hit.level = LEVELS[c];
        out.push(hit);
      });
    }
    return out;
  }
  function key(h) { return h.row + ':' + h.drum + ':' + (h.level === undefined ? NORMAL : h.level); }
  function keyOf(list) { return list.map(key).sort().join(','); }

  // Which beat, and which version of it, a block's drum hits are exactly: { beat, version } or null.
  function identify(drumHits, steps) {
    if (!drumHits || !drumHits.length) return null;
    // A hit with a sound of its own is still the beat's hit.
    var mine = keyOf(drumHits.map(function (h) { return { row: h.row, drum: h.drum, level: h.level }; }));
    var list = all();
    for (var i = 0; i < list.length; i++) {
      var b = list[i].beat;
      var versions = b.fixed ? ['written'] : ['written', 'half', 'busy'];
      for (var v = 0; v < versions.length; v++) {
        if (keyOf(hits(versionOf(b, versions[v]), steps)) === mine) return { beat: b, version: versions[v] };
      }
    }
    return null;
  }

  // ---- finding: every word typed must be in the beat's name, its style's name, or its feel words
  function words(query) { return String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); }
  function haystack(entry) { return (entry.beat.name + ' ' + entry.group.name + ' ' + entry.group.feel + ' ' + entry.beat.tags).toLowerCase(); }
  function search(query) {
    var w = words(query);
    return all().filter(function (e) { var h = haystack(e); return w.every(function (x) { return h.indexOf(x) !== -1; }); });
  }

  // ---- the tiny picture: the first bar as 16 (or 12) cells, each the loudest hit there (0 to 3)
  function picture(beat) {
    var cells = [];
    for (var i = 0; i < beat.steps; i++) {
      var top = 0;
      Object.keys(beat.lines).forEach(function (k) { top = Math.max(top, LEVELS[beat.lines[k].charAt(i)] || 0); });
      cells.push(top);
    }
    return cells;
  }

  ui.beatModel = {
    FAST_BPM: FAST_BPM, SLOW_BPM: SLOW_BPM,
    groups: groups, all: all, find: find, groupOf: groupOf, count: count,
    halfTime: halfTime, busier: busier, versionFor: versionFor, versionOf: versionOf, choose: choose,
    hits: hits, identify: identify, search: search, picture: picture
  };
})();
