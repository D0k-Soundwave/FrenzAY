// SPDX-License-Identifier: GPL-3.0-or-later
// A page for each part (UIX-031): the workings behind it. Clicking a part on
// the Write page's top row opens a page for that part alone; "Back to the
// whole song" returns to the overview with the place, the chosen notes and the
// playing kept. The other parts are heard by default and can be muted for the
// visit: muting is a setting of the screen (state.partListening), never of the
// song, and what was muted before the visit comes back when it ends.
//
// Pure: no page. Each function gives a patch for store.set (or null where it
// cannot apply), so the page and its tests share one account of the state.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var PAGES = Object.freeze(['tune', 'chords', 'bass', 'drums']);
  // The movements a note can have (core MOVES), in the order of the page's buttons.
  var MOVES = Object.freeze([
    { key: 'vibrato', id: 'partpage.move.vibrato' }, { key: 'slideIn', id: 'partpage.move.slide' },
    { key: 'echo', id: 'partpage.move.echo' }, { key: 'fadeOut', id: 'partpage.move.fade' }
  ]);

  function hasPage(part) { return PAGES.indexOf(part) !== -1; }
  function othersOf(part) { return PAGES.filter(function (p) { return p !== part; }); }
  function unique(list) { return list.filter(function (p, i) { return list.indexOf(p) === i; }); }
  function listening(l, mute) { return { mute: mute, solo: l.solo.slice(), giveRoom: l.giveRoom }; }

  // The patch that opens part's page (or moves to it from another page). The part becomes the one
  // written and is shown again if it was hidden; the place, the choice and the playing are not touched.
  // While the others are muted they follow the page: the new part is heard and the rest are not.
  function open(state, part) {
    if (!hasPage(part)) return null;
    var shown = {};
    Object.keys(state.hiddenParts || {}).forEach(function (k) { if (k !== part) shown[k] = state.hiddenParts[k]; });
    var patch = { part: part, partPage: part, hiddenParts: shown };
    if (state.part !== part) patch.note = null;
    if (state.otherMuted) {
      var keep = (state.mutedBefore || []).filter(function (p) { return p !== part; });
      patch.partListening = listening(state.partListening, unique(keep.concat(othersOf(part))));
    }
    return patch;
  }

  // The patch that goes back to the whole song: the muting of the visit ends.
  function leave(state) {
    var patch = { partPage: null };
    if (state.otherMuted) {
      patch.otherMuted = false;
      patch.mutedBefore = null;
      patch.partListening = listening(state.partListening, (state.mutedBefore || []).slice());
    }
    return patch;
  }

  // The patch that mutes (or hears again) the parts other than the one on the page.
  function setMuted(state, on) {
    if (!state.partPage) return null;
    if (on === !!state.otherMuted) return null;
    var l = state.partListening;
    if (on) {
      var before = l.mute.slice();
      return { otherMuted: true, mutedBefore: before, partListening: listening(l, unique(before.concat(othersOf(state.partPage)))) };
    }
    return { otherMuted: false, mutedBefore: null, partListening: listening(l, (state.mutedBefore || []).slice()) };
  }

  // ---- the sounds a part uses in the block: the part's usual sound and each palette sound some notes have of their own
  // -> [{ id, name, count, own }], the usual sound first.
  function soundsUsed(song, pattern, part) {
    var notes = ((pattern && pattern.parts && pattern.parts[part]) || []);
    if (!notes.length) return [];
    var usual = part === 'drums' ? core.kitOf(song) : core.partSoundOf(song, part);
    var order = [{ id: usual.id, name: usual.name, count: 0, own: false }];
    notes.forEach(function (n) {
      var e = core.ownSoundOf ? core.ownSoundOf(song, n) : null;
      if (!e) { order[0].count++; return; }
      var hit = order.filter(function (o) { return o.own && o.id === e.id; })[0];
      if (!hit) { hit = { id: e.id, name: e.name, count: 0, own: true }; order.push(hit); }
      hit.count++;
    });
    return order.filter(function (o) { return o.count > 0; });
  }

  // ---- movements for the chosen notes, or the whole part where none are chosen
  // chosen: indexes into notes. -> the indexes the movement applies to.
  function targets(notes, chosen) {
    var all = notes.map(function (n, i) { return i; });
    var some = (chosen || []).filter(function (i) { return i >= 0 && i < notes.length; });
    return some.length ? some : all;
  }
  function has(note, key) { return !!(note.moves && note.moves[key]); }
  function countOn(notes, key) { return notes.filter(function (n) { return has(n, key); }).length; }

  // Turns a movement over on the targets: given to all of them unless all have it already. Changes notes in place.
  function toggleMove(notes, idx, key) {
    if (!idx.length) return { on: false, changed: 0 };
    var on = !idx.every(function (i) { return has(notes[i], key); });
    idx.forEach(function (i) {
      var moves = {};
      Object.keys(notes[i].moves || {}).forEach(function (k) { if (notes[i].moves[k]) moves[k] = true; });
      if (on) moves[key] = true; else delete moves[key];
      if (Object.keys(moves).length) notes[i].moves = moves; else delete notes[i].moves;
    });
    return { on: on, changed: idx.length };
  }

  // ---- how faint background items are drawn: the Settings level (10 to 100 percent) as a fraction
  function faint(state) {
    var tm = ui.timeModel;
    var n = tm && tm.cleanLevel ? tm.cleanLevel(state && state.backgroundLevel) : 40;
    return n / 100;
  }

  ui.partPageModel = Object.freeze({
    PAGES: PAGES, MOVES: MOVES, hasPage: hasPage, othersOf: othersOf,
    open: open, leave: leave, setMuted: setMuted,
    soundsUsed: soundsUsed, targets: targets, countOn: countOn, toggleMove: toggleMove, faint: faint
  });
})();
