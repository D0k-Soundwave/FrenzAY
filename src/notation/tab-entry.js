// SPDX-License-Identifier: GPL-3.0-or-later
// Writing a song in tab (NOT-014, NOT-015, roadmap M4.20;
// docs/design/tab-song-building.md sections 4 and 5): slides typed after a
// fret, the sound a tab part chooses for itself, and the keys that set the
// length of the notes typed. Pure: no page. Loaded on first use (the
// notation group), after tab-chords.js.
//
//   App.notation.SLIDE_ROWS: the rows a slide takes to reach its note
//   App.notation.tabSlides(song, channel) -> { step: true } for each note
//     of the channel that slides into the next one (the next note glides
//     to its pitch, effect 3), and each slide typed whose next note is not
//     written yet
//   App.notation.setTabSlide(song, place, channel, on) -> true if the song
//     changed: the note starting at place ({ position, row }) slides into
//     the next note (on) or not; with no next note yet the slide is kept
//     in the part's tab setting until one is written
//   App.notation.settleSlides(song, channel) -> true if the song changed:
//     each slide kept for want of a next note given to the note written
//     since; one whose note is gone forgotten
//   App.notation.slideEffect(song, from, to) -> the glide from note `from`
//     to note `to`: { type: 'portamento', delay, step }
//   App.notation.TAB_SOUNDS: { guitar: [ids], bass: [ids] } the library
//     sounds a tab part offers, its own first
//   App.notation.tabSoundFor(song, part, instrument) -> the id of the sound
//     a part's tab chooses: the part's own when it is one the instrument
//     offers, else the instrument's first
//   App.notation.setTabSound(song, part, entry) -> true if the song changed:
//     the part plays the library sound entry ({ id, name, sound })
//   App.notation.lengthForKey(code, shift) -> a note value for Shift+1 to
//     Shift+5 (whole to 16th), else null
//
// Our own rules:
// - A slide is the next note gliding from this one's pitch to its own in
//   SLIDE_ROWS rows of the song's speed, one step a frame. The slide
//   belongs to the note it starts from: typing / or \ after a fret marks
//   it; typing it again takes it out. The direction is the notes': the
//   tab draws it up or down by the pitches.
// - Only a channel's staff has slides: the parts' notes have no effects.
// - A tab part of the Tune, the Chords or the Bass plays a library sound:
//   Clean guitar for a guitar, Bass guitar (fingered) for a bass, unless
//   the part already plays one the instrument offers. A channel plays its
//   own instrument; it is not changed.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var SLIDE_ROWS = 1;       // [A: a quick slide, under a beat at 4 rows a beat]
  var SPEED = 6;            // [P: PT3's usual speed, the song's when it says none (src/core/song.js createSong)]
  var STEP_MAX = 32768;     // [P: the glide's largest size, src/core/song.js EFFECT_RANGES]
  var LETTERS = ['A', 'B', 'C', 'D'];
  // [P: docs/design/tab-song-building.md 4, "Sound": the default first, then the one-click changes]
  var TAB_SOUNDS = Object.freeze({
    guitar: Object.freeze(['cleanGuitar', 'overdrivenGuitar', 'nylonGuitar', 'steelGuitar']),
    bass: Object.freeze(['bassFingered', 'bassPicked'])
  });
  var PARTS = ['tune', 'chords', 'bass'];

  // Each note cell of a channel in song order.
  function notesOf(song, ch) {
    var out = [];
    var step = 0;
    song.positions.forEach(function (pi, position) {
      var p = song.patterns[pi];
      var col = (p && App.core.songChips.cellsOfChannel(p, ch)) || [];
      for (var row = 0; row < p.rows; row++) {
        var cell = col[row];
        if (cell && typeof cell.note === 'number') out.push({ cell: cell, position: position, row: row, step: step + row, col: col });
      }
      step += p.rows;
    });
    return out;
  }
  function glideOf(cell) {
    return cell && Array.isArray(cell.effects) ? cell.effects.filter(function (e) { return e.type === 'portamento'; })[0] || null : null;
  }
  function pending(song, ch) {
    var own = song.tab && song.tab[LETTERS[ch]];
    return (own && own.slides) || {};
  }

  function slideEffect(song, from, to) {
    var period = App.core.songPeriodLookup(song);
    var frames = SLIDE_ROWS * (song.speed || SPEED);
    var distance = Math.abs(period(to) - period(from));
    return { type: 'portamento', delay: 1, step: Math.max(1, Math.min(STEP_MAX, Math.ceil(distance / frames))) };
  }
  function putGlide(song, from, next) {
    var cell = Object.assign({}, next.cell);
    var others = (cell.effects || []).filter(function (e) { return e.type !== 'portamento'; });
    cell.effects = others.concat([slideEffect(song, from.cell.note, cell.note)]);
    next.col[next.row] = cell;
  }
  function takeGlide(next) {
    var cell = Object.assign({}, next.cell);
    var others = (cell.effects || []).filter(function (e) { return e.type !== 'portamento'; });
    if (others.length) cell.effects = others; else delete cell.effects;
    next.col[next.row] = cell;
  }

  function tabSlides(song, ch) {
    var out = {};
    var list = notesOf(song, ch);
    list.forEach(function (n, i) { if (i + 1 < list.length && glideOf(list[i + 1].cell)) out[n.step] = true; });
    Object.keys(pending(song, ch)).forEach(function (k) { out[k] = true; });
    return out;
  }

  function setTabSlide(song, place, ch, on) {
    var list = notesOf(song, ch);
    var at = -1;
    list.forEach(function (n, i) { if (at === -1 && n.position === place.position && n.row === place.row) at = i; });
    if (at === -1) return false;
    var here = list[at], next = list[at + 1];
    var staffId = LETTERS[ch];
    var changed = false;
    if (pending(song, ch)[here.step] && (!on || next)) changed = notation.setTab(song, staffId, { slide: { step: here.step, on: false } }) || changed;
    if (next) {
      var has = !!glideOf(next.cell);
      if (on && !has) { putGlide(song, here, next); changed = true; }
      if (!on && has) { takeGlide(next); changed = true; }
    } else if (on) {
      changed = notation.setTab(song, staffId, { slide: { step: here.step, on: true } }) || changed;
    }
    return changed;
  }

  function settleSlides(song, ch) {
    var steps = Object.keys(pending(song, ch));
    if (!steps.length) return false;
    var changed = false;
    steps.forEach(function (k) {
      var list = notesOf(song, ch);
      var at = -1;
      list.forEach(function (n, i) { if (n.step === Number(k)) at = i; });
      if (at !== -1 && !list[at + 1]) return;
      if (at !== -1 && !glideOf(list[at + 1].cell)) putGlide(song, list[at], list[at + 1]);
      notation.setTab(song, LETTERS[ch], { slide: { step: k, on: false } });
      changed = true;
    });
    return changed;
  }

  // ---- the sound of a tab part
  function tabSoundFor(song, part, instrument) {
    var offered = TAB_SOUNDS[instrument];
    if (!offered || PARTS.indexOf(part) === -1) return null;
    var chosen = song.partSounds && song.partSounds[part];
    var id = chosen && typeof chosen === 'object' ? chosen.id : null;
    return id && offered.indexOf(id) !== -1 ? id : offered[0];
  }
  function setTabSound(song, part, entry) {
    if (PARTS.indexOf(part) === -1 || !entry || !entry.id || !entry.sound) return false;
    var had = song.partSounds && song.partSounds[part];
    if (had && typeof had === 'object' && had.id === entry.id) return false;
    var sounds = Object.assign({}, song.partSounds || {});
    sounds[part] = { id: entry.id, name: entry.name, sound: App.core.soundForm.store(App.core.soundForm.settingsOf(entry.sound), song.target.clock) };
    song.partSounds = sounds;
    return true;
  }

  // ---- note lengths: Shift+1 to Shift+5, as notation's 1 to 5
  function lengthForKey(code, shift) {
    var m = /^(Digit|Numpad)([1-5])$/.exec(code || '');
    return m && shift ? notation.valueForDigit(m[2]) : null;
  }

  notation.SLIDE_ROWS = SLIDE_ROWS;
  notation.TAB_SOUNDS = TAB_SOUNDS;
  notation.tabSlides = tabSlides;
  notation.setTabSlide = setTabSlide;
  notation.settleSlides = settleSlides;
  notation.slideEffect = slideEffect;
  notation.tabSoundFor = tabSoundFor;
  notation.setTabSound = setTabSound;
  notation.lengthForKey = lengthForKey;
})();
