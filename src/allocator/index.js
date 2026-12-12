// SPDX-License-Identifier: GPL-3.0-or-later
// Virtual-channel voice allocator. Pure. Loaded on first use.
// Files in this folder attach their public functions to App.allocator.
'use strict';
(function () {
  var App = window.App = window.App || {};
  App.allocator = App.allocator || {};
})();
