// SPDX-License-Identifier: GPL-3.0-or-later
// The AY/YM sound engine: chip emulation, live playback on the audio thread,
// offline rendering and register streams. The only part loaded at start-up
// besides the shell (NFR-008).
// Files in this folder attach their public functions to App.engine.
'use strict';
(function () {
  var App = window.App = window.App || {};
  App.engine = App.engine || {};
})();
