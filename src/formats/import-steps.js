// SPDX-License-Identifier: GPL-3.0-or-later
// MOD, MIDI and MusicXML import paced (FMT-010, FMT-011, NOT-010): the
// importers' own steps (App.conversion.importModSteps and importMidiSteps,
// App.formats.importMusicXmlSteps, which formats.importMOD, importMIDI and
// importMusicXML run straight through) run in chunks by the one paced
// runner (App.core.runPaced), so the page stays answering. The loudness balance's
// renders are done side by side in render threads where they start
// (src/engine/threads.js), in the page where they do not.
//
//   formats.importModSteps, formats.importMidiSteps: the steps themselves,
//        given by the importers' own files
//   importPaced(kind, bytes, options, { progress(percent word), stop(), chunkMs,
//        window (where render threads start; for tests) })
//        kind 'mod', 'midi' or 'musicxml' -> a Promise of the same result, or of
//        { ok: false, stopped: true } where stop() said so (nothing is made
//        or changed: the work is only thrown away)
//
// A yielded string is a progress word: the whole percent done, as text.
// Loaded on first use with the MIDI, MOD and MusicXML readers.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  // The steps run in chunks of the one paced runner. The MIDI
  // group loads no MOD reader, so each kind is looked up when asked for.
  function importPaced(kind, bytes, options, run) {
    var r = run || {};
    var conversion = App.conversion;
    var steps = kind === 'midi' ? conversion.importMidiSteps(bytes, options)
      : kind === 'musicxml' ? formats.importMusicXmlSteps(bytes, options)
      : conversion.importModSteps(bytes, options);
    var core = App.core;
    return core.runPaced(steps, { progress: r.progress, stop: r.stop, chunkMs: r.chunkMs, window: r.window }).then(function (done) {
      return done === core.STOPPED ? { ok: false, stopped: true } : done;
    });
  }

  formats.importPaced = importPaced;
})();
