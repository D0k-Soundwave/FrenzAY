// SPDX-License-Identifier: GPL-3.0-or-later
// The few grid facts the first screen needs, apart from the Pro grid: how a
// number is written in hex, which key is which note, the tempo and frame
// rate as shown. The rest of the grid's rules and the grid itself load when
// Pro is first opened (tracker-model.js, tracker.js, pro-touch.js; NFR-008).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The song model's note range (docs/02): A0 to B8.
  var NOTE_MIN = 21;
  var NOTE_MAX = 119;
  // The octaves that can be chosen for typing.
  var OCTAVE_MIN = 1;
  var OCTAVE_MAX = 8;

  var LETTERS = 'ABC';
  // Which part colour a channel takes: A, B and C the first three; the
  // fourth colour is kept for extra parts, so a second chip goes on to the
  // fifth and sixth.
  var PART_OF_CHANNEL = [1, 2, 3, 5, 6, 4, 1, 2, 3];

  function channelLetter(song, channel) {
    var S = App.core.songChips;
    var letter = LETTERS[S.placeOf(channel)];
    return song.target.chips > 1 ? letter + (S.chipOf(channel) + 1) : letter;
  }

  // How numbers and notes are shown (the View menu): 'hex' or 'dec', and
  // 'tracker' (C-4) or 'music' (C4). A number of so many hex digits takes the
  // places of the largest value it could hold, so a column keeps its width.
  var display = { radix: 'hex', noteNames: 'tracker', envPeriod: 'note' };
  // The choices of Settings, Look for these two and the theme: [value, string id] (Settings, command search and
  // the phone's page all read this one list).
  ui.LOOK_CHOICES = {
    'view.note-names': [['tracker', 'menu.choice.note-names.tracker'], ['music', 'menu.choice.note-names.music']],
    'view.radix': [['hex', 'menu.choice.radix.hex'], ['dec', 'menu.choice.radix.dec']],
    'view.theme': [['dark', 'theme.dark'], ['light', 'theme.light'], ['contrast', 'theme.contrast'], ['retro', 'theme.retro']]
  };
  var ENV = ['note', 'hex'];   // the envelope period column: as a note where it is one, or always in numbers
  var RADIX = ['hex', 'dec'];
  var NAMES = ['tracker', 'music'];
  function width(digits) { return display.radix === 'dec' ? String(Math.pow(16, digits || 1) - 1).length : (digits || 1); }
  function hex(n, digits) {
    var s = n.toString(display.radix === 'dec' ? 10 : 16).toUpperCase();
    var w = width(digits);
    while (s.length < w) s = '0' + s;
    return s;
  }
  // A number typed in the shown base: -> the number, or NaN.
  function parseNumber(text, digits) {
    var t = String(text).trim();
    var dec = display.radix === 'dec';
    if (!(dec ? /^[0-9]+$/ : /^[0-9a-f]+$/i).test(t) || t.length > width(digits)) return NaN;
    return parseInt(t, dec ? 10 : 16);
  }
  function setDisplay(patch) {
    if (patch && RADIX.indexOf(patch.radix) !== -1) display.radix = patch.radix;
    if (patch && NAMES.indexOf(patch.noteNames) !== -1) display.noteNames = patch.noteNames;
  }
  // Keeps the display in step with the store's radix and noteNames, and
  // keeps them on this device with the theme. The quick copies are put in
  // place at once. -> the settings kept, [{ key, valid(value) }], for the
  // start to put the copy that stands in place a moment later.
  function bindDisplay(store, settings, quick) {
    var KEYS = { radix: 'radix', noteNames: 'noteNames', envPeriod: 'envPeriod' };
    Object.keys(KEYS).forEach(function (k) {
      var saved = quick && quick.get ? quick.get(KEYS[k]) : null;
      var patch = {};
      if ((k === 'radix' ? RADIX : k === 'envPeriod' ? ENV : NAMES).indexOf(saved) !== -1) { patch[k] = saved; store.set(patch); }
    });
    setDisplay(store.state);
    store.subscribe(function (state, changed) {
      if (changed.indexOf('radix') === -1 && changed.indexOf('noteNames') === -1 && changed.indexOf('envPeriod') === -1) return;
      setDisplay(state);
      Object.keys(KEYS).forEach(function (k) {
        if (changed.indexOf(k) === -1) return;
        if (quick && quick.set) quick.set(KEYS[k], state[k]);
        if (settings) settings.set(KEYS[k], state[k]).then(null, function () { /* kept for this visit only */ });
      });
    });
    return Object.keys(KEYS).map(function (k) {
      return { key: KEYS[k], valid: function (v) { return (k === 'radix' ? RADIX : k === 'envPeriod' ? ENV : NAMES).indexOf(v) !== -1; } };
    });
  }

  // The computer keyboard as two rows of piano keys, thirteen keys each:
  // Z to the comma is the octave chosen and the C above it, Q to I the same
  // an octave up. The row above each holds the black keys.
  var LOWER = 'zsxdcvgbhnjm,';
  var UPPER = 'q2w3er5t6y7ui';

  // The computer key printed on the on-screen key k places above the
  // octave's C (0 to 24), or '' past the two rows: the same rows as keyToNote.
  function keyLetter(k) { return k >= 0 && k < 12 ? LOWER.charAt(k) : (k >= 12 && k <= 24 ? UPPER.charAt(k - 12) : ''); }

  // A note's name as the Note names setting shows it: 'tracker' C-4,
  // 'music' C4 (60 is C-4, middle C); a note-off is written R--.
  var NOTE_NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  function noteName(note) {
    if (App.core && App.core.isNoteEnd && App.core.isNoteEnd(note)) return 'R--';
    var name = NOTE_NAMES[((note % 12) + 12) % 12];
    if (display.noteNames === 'music') name = name.replace('-', '');
    return name + (Math.floor(note / 12) - 1);
  }

  // The note a key plays, or null: not a note key, or outside the range.
  // higher: true for the same key an octave up (Shift held).
  function keyToNote(key, octave, higher) {
    var k = String(key).toLowerCase();
    var at = LOWER.indexOf(k);
    var up = 0;
    if (at === -1) { at = UPPER.indexOf(k); up = 1; }
    if (at === -1 || k.length !== 1) return null;
    var note = (octave + up + (higher ? 1 : 0) + 1) * 12 + at;
    return note >= NOTE_MIN && note <= NOTE_MAX ? note : null;
  }

  // The character a key stands for whether or not Shift is held. With Shift
  // a letter still arrives as itself, but 2 arrives as a sign that differs
  // from one keyboard to the next, so for those the key's place is read.
  function plainKey(key, code) {
    var k = String(key);
    if (k.length === 1 && /[a-z]/i.test(k)) return k.toLowerCase();
    var c = String(code || '');
    if (/^Digit[0-9]$/.test(c)) return c.charAt(5);
    if (c === 'Comma') return ',';
    return k.length === 1 ? k.toLowerCase() : k;
  }

  // Beats a minute, from the speed, the machine's real frame rate and the
  // rows in a beat.
  // A song with a tempo of its own plays it true (EDT-020).
  function tempo(song) {
    if (App.core.songPace) return Math.round(App.core.paceBpm(song, App.core.songPace(song)));
    var perBeat = song.rowsPerBeat > 0 ? song.rowsPerBeat : 4;
    return Math.round(App.core.rateOf(song) * 60 / (song.speed * perBeat));
  }

  // Where the tempo a pace holds cannot be played exactly on the song's machine (the true-tempo search fell back past
  // 0.25%, EDT-020), the words and the numbers of "About {n} bpm" and its hover (help text BO, 7 December 2026); else null.
  // `pace` is the pace in force (core.songPace, or the one at a place); a tempo made of plain speeds is exact.
  function tempoAbout(song, pace) {
    var core = App.core;
    if (!core.tempoPlayed || !pace || typeof pace.bpm !== 'number') return null;
    var played = core.tempoPlayed(song, pace.bpm);
    if (!played.about) return null;
    return { n: Math.round(core.paceBpm(song, pace)), exact: Math.round(played.bpm * 10) / 10 };
  }
  // The tempo as the boxes show it: "{n} bpm", or "About {n} bpm" where it is only approximate.
  function tempoText(song, pace, bpm) {
    var about = tempoAbout(song, pace);
    return about ? ui.t('transport.tempo-about', { n: about.n }) : ui.t('transport.tempo.value', { bpm: bpm });
  }

  // The song's real frame rate as shown: two places, as the machines are
  // told apart by them (50.02 and 48.83).
  function rateText(song) { return App.core.rateOf(song).toFixed(2); }

  // The channel's name and colour are used by the mixer and inspector.
  ui.PART_OF_CHANNEL = PART_OF_CHANNEL;
  ui.channelLetter = channelLetter;

  // An instrument's place in the song's list, the number a person sees and
  // types; the stored id where there is no song or the song lacks it.
  function placeOf(song, id) {
    if (!song || typeof id !== 'number') return id;
    var at = App.core.instrumentPlace(song, id);
    return at === -1 ? id : at;
  }
  // The id of the instrument at a place (the place itself with no song).
  function idAt(song, place) {
    if (!song) return place;
    var id = App.core.instrumentIdAt(song, place);
    return id === -1 ? place : id;
  }
  // How far the cursor may be set to move down after a note is typed: from not at all to a bar of sixteen rows.
  var STEP_MIN = 0;
  var STEP_MAX = 16;
  // The octave after a step up or down, kept in range.
  function octaveAfter(octave, by) {
    return Math.max(OCTAVE_MIN, Math.min(OCTAVE_MAX, octave + by));
  }
  // The rest is added by tracker-model.js when Pro loads (it sets `full`).
  ui.tracker = {
    full: false,
    hex: hex,
    placeOf: placeOf,
    idAt: idAt,
    width: width,
    parseNumber: parseNumber,
    display: display,
    setDisplay: setDisplay,
    bindDisplay: bindDisplay,
    NOTE_MIN: NOTE_MIN,
    NOTE_MAX: NOTE_MAX,
    OCTAVE_MIN: OCTAVE_MIN,
    OCTAVE_MAX: OCTAVE_MAX,
    STEP_MIN: STEP_MIN,
    STEP_MAX: STEP_MAX,
    octaveAfter: octaveAfter,
    keyToNote: keyToNote,
    keyLetter: keyLetter,
    noteName: noteName,
    plainKey: plainKey,
    tempo: tempo,
    tempoAbout: tempoAbout,
    tempoText: tempoText,
    rateText: rateText
  };
})();
