// SPDX-License-Identifier: GPL-3.0-or-later
// Whether a sound is a drum sound (docs/15-notation-and-tab.md): the kits'
// own names and the names of the drums in them (presets.kits, when loaded),
// or a name that says "drum" or "kit". A channel whose most used sound is a
// drum sound is a drum part everywhere: a percussion staff in the score and
// the print, never tab. Pure; loaded with the notation group before the
// score and the tab.
//
//   App.notation.isDrumSample(sample) -> true or false
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var WORDS = /\b(drums?|kit)\b/i;

  // The names of the kit list, read when asked so a kit added later counts.
  function kitNames() {
    var names = {};
    var kits = App.presets && App.presets.kits;
    if (!kits) return names;
    Object.keys(kits).forEach(function (k) {
      var kit = kits[k];
      if (!kit) return;
      if (kit.name) names[String(kit.name).toLowerCase()] = true;
      (kit.drums || []).forEach(function (d) { if (d && d.name) names[String(d.name).toLowerCase()] = true; });
    });
    return names;
  }

  function isDrumSample(sample) {
    var name = sample && typeof sample.name === 'string' ? sample.name.trim() : '';
    if (!name) return false;
    return WORDS.test(name) || kitNames()[name.toLowerCase()] === true;
  }

  notation.isDrumSample = isDrumSample;
})();
