// SPDX-License-Identifier: GPL-3.0-or-later
// Screens and components. No framework.
// Files in this folder attach their public functions to App.ui.
'use strict';
(function () {
  var App = window.App = window.App || {};
  App.ui = App.ui || {};
  // How far a finger may move and still be a long press, in CSS px; further is a scroll or a
  // drag. One figure for every long press (help, menus, holding a note): Android's published touch
  // slop, 8 dp [P: ViewConfiguration.getScaledTouchSlop, developer.android.com, read 27 November
  // 2026], a dp being one CSS px at the density Android Chrome reports. Design ruling, 5 December 2026.
  App.ui.TOUCH_SLOP = 8;
})();
