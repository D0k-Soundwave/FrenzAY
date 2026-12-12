// SPDX-License-Identifier: GPL-3.0-or-later
// The Polish stage's wording (board desktop-08-polish; help text J), in English. The words are the help
// text's (J and BG); its hover-help rows are in its registry.
// Loaded with the stage the first time it is opened, and joined to the table (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'check.title': 'Sound check',
    'check.recheck': 'Re-check',
    'check.apply': 'Apply {n} safe fixes',
    'check.apply.one': 'Apply 1 safe fix',
    'check.summary': '{fix} to fix \u00b7 {better} better \u00b7 {idea} ideas',
    'check.summary.one': '{fix} to fix \u00b7 {better} better \u00b7 {idea} idea',
    'check.good': 'Sounds good',
    'check.look': 'Needs a look',
    'check.score': 'Score {n} out of 100',
    'check.none': 'Nothing to fix.',
    'check.checking': 'Checking...',
    'check.severity.fix': 'Fix',
    'check.severity.better': 'Better',
    'check.severity.idea': 'Idea',
    'check.compare': 'Compare',
    'check.location': '{pattern} \u00b7 {row} \u00b7 {ch}',
    'check.location.block': '{pattern} \u00b7 {row}',
    'check.step.apply': 'Sound check: safe fixes',
    'check.step.fix': 'Sound check: one fix',
    'check.applied': 'Made {n} safe fixes. Undo puts them back.',
    'check.applied.one': 'Made 1 safe fix. Undo puts it back.',
    'check.hint': 'Click a finding to jump to it \u00b7 Compare plays before and after \u00b7 every fix can be undone'
  });
})();
