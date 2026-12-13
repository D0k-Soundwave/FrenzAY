// SPDX-License-Identifier: GPL-3.0-or-later
// The Share stage's workings (docs/design/simple-build-plan.md slice 2,
// board desktop-26, docs/design/simple-mode.md 2.4): the .tap for the
// machine the song is made for and its size, the share of the machine's
// memory it takes, the "Get it onto your Spectrum" steps for that machine,
// the other formats offered, and the one-file choices the Save buttons
// export. Every file is made by the Export dialog's own workings
// (export-model.js), so the stage and the dialog never differ.
//
// Pure: no page. Loaded on first use with the stage.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The memory a percentage is of: a 128K's 131,072 bytes [P: ZX Spectrum
  // 128K, 128 KiB of RAM; the reference machine, ENG-010]. A Pentagon 128
  // has the same.
  var MEMORY = 131072;

  // The machines Share makes a .tap for: the listed rows of the machine
  // table (core/machines.js) that take a .tap and whose export pipeline
  // makes one (formats.PIPELINES), read when asked. The first is the
  // reference machine (ENG-010), used for any other.
  function tapMachines() {
    return App.core.machines.listed().filter(function (r) { return r.files.indexOf('tap') !== -1 && App.formats.makes(r.id, 'tap'); })
      .map(function (r) { return r.id; });
  }
  function known(m) {
    var ids = tapMachines();
    return ids.indexOf(m) !== -1 ? m : ids[0];
  }

  // The other files the Export dialog makes or will make, in the board's
  // order. MP3 is Share's own choice, so it is not repeated here.
  var MORE = ['pt3', 'asm', 'psg', 'ym', 'vgm', 'wav', 'midi'];

  function machineOf(song) {
    return known(song && song.target && song.target.machine);
  }

  // What the Share stage's WAV holds: the times through the loop and
  // whether the end fades out (EXP-014; the same two settings as Pro's
  // Export). Kept while the page is open; the stage keeps them in the
  // browser too.
  var wavHeld = { times: 1, fade: false };
  function useWav(w) {
    var c = ui.exportModel.cleanWav(w ? { times: w.times, fade: w.fade } : {});
    wavHeld = { times: c.times, fade: c.fade };
  }
  function wavNow() { return { times: wavHeld.times, fade: wavHeld.fade }; }
  // How long the Share stage's WAV will be, in seconds (import-export.md 11 point 3).
  function wavSeconds(song) { return ui.exportModel.wavSeconds(song, wavNow(), machineOf(song)); }

  // The export choice for one file: the .tap, or a WAV in 16 bits with the
  // times and fade held above, at the timing of the machine the song is made for.
  // 'project': the project file alone (Keep working on it later).
  function choiceFor(id, song) {
    var c = { target: machineOf(song), files: [id], wav: { bits: 16, times: wavHeld.times, fade: wavHeld.fade }, own: true };
    // The form taken from an offer lasts for that song only; without one
    // the form of Settings stands.
    if (forced.song && forced.song === song && forced.form) c.form = forced.form;
    return ui.exportModel.cleanChoice(c);
  }

  var forced = { song: null, form: undefined };
  function useForm(song, form) { forced = { song: song, form: form }; }

  // The .tap as Save will make it: -> { ok: true, name, bytes: its size }
  // or { ok: false, name, text: why not, in Simple view's words }.
  function tapFacts(song, untitled) {
    var model = ui.exportModel;
    var made = model.makeFiles(song, choiceFor('tap', song), { untitled: untitled });
    var name = model.fileName(song, 'tap', untitled);
    if (made.files.length) return { ok: true, name: name, bytes: made.files[0].bytes.length };
    var e = made.errors[0];
    var offer = e && e.offer ? e.offer : null;
    var text = !e ? '' : e.whole ? e.error : ui.t('export.cannot', { file: e.name, reason: model.reasonFor(e.error, 'simple') }, 'simple');
    return { ok: false, name: name, text: text, offer: offer };
  }

  function memoryPercent(bytes) { return Math.round(bytes * 100 / MEMORY); }

  function memoryWords(bytes, machine) {
    var n = memoryPercent(bytes);
    // A machine with no words of its own has the reference machine's.
    var m = known(machine);
    if (!ui.hasString('share.memory.' + m)) m = tapMachines()[0];
    return n < 1 ? ui.t('share.memory-small.' + m) : ui.t('share.memory.' + m, { n: n });
  }

  // The numbered steps for the machine (help text O.2 and V).
  function steps(machine) {
    var t = ui.t;
    var emulator = [1, 2, 3].map(function (i) { return t('share.onto.emulator.' + i); });
    var sd = [1, 2, 3, 4].map(function (i) { return t('share.onto.sd.' + i); });
    // A machine's own wording for a step, where it has one (help text O.2).
    if (ui.hasString('share.onto.emulator.2.' + machine)) emulator[1] = t('share.onto.emulator.2.' + machine);
    if (ui.hasString('share.onto.sd.3.' + machine)) sd[2] = t('share.onto.sd.3.' + machine);
    return { sd: sd, emulator: emulator };
  }

  // A format as the board shows it: an ending, or the name of a sound file.
  function formatLabel(id) {
    if (id === 'wav' || id === 'mp3' || id === 'midi') return id.toUpperCase();
    return ui.exportModel.FILES.filter(function (f) { return f.id === id; })[0].ext;
  }

  ui.shareModel = {
    MEMORY: MEMORY,
    MORE: MORE,
    machineOf: machineOf,
    choiceFor: choiceFor,
    useWav: useWav,
    wavNow: wavNow,
    wavSeconds: wavSeconds,
    useForm: useForm,
    tapFacts: tapFacts,
    memoryPercent: memoryPercent,
    memoryWords: memoryWords,
    steps: steps,
    formatLabel: formatLabel
  };
})();
