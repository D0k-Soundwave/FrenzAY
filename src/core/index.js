// SPDX-License-Identifier: GPL-3.0-or-later
// Song model, tuning, volume curves, clocks and the sequencer. Pure: no
// page, no sound output, so it also runs in the test runner.
// Files in this folder attach their public functions to App.core.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  // Work written as a generator that yields between steps: runs it straight
  // through and gives its result. Imports and the loudness balance use it;
  // a paced runner (App.analysis.runPaced) hands the page back between steps.
  core.runSteps = function (steps) {
    var r = steps.next();
    while (!r.done) r = steps.next();
    return r.value;
  };
})();
