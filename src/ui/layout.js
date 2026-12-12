// SPDX-License-Identifier: GPL-3.0-or-later
// Which of the three layouts a screen gets, and how each panel is shown
// (UIX-001, UIX-002, UIX-010, UIX-021). The structure of the screen always
// comes from here, so it can be tested; style sheets only dress it.
//
// The panels a user has opened or closed are remembered here too, per
// layout class, through whatever settings store it is handed (UIX-010).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // Widths in CSS pixels at which the layout changes (UIX-001).
  var BREAKPOINTS = Object.freeze({ tablet: 768, desktop: 1280 });
  // The smallest thing that can be pressed: with a mouse, and with a finger (UIX-002).
  var MIN_TARGET = Object.freeze({ fine: 28, coarse: 44 });
  // A desktop screen shorter than this starts with the mixer folded away:
  // 800 keeps it open on a 1280 x 800 laptop and folds it on 1366 x 768.
  var SHORT_DESKTOP = 800;
  // A desktop screen narrower than this starts with the project panel
  // folded to its rail. The boards show it open at 1440 wide and folded at
  // 1366; where between the two it changes is not drawn, so the wider
  // board's own width is used until the design says otherwise.
  var WIDE_DESKTOP = 1440;
  // A touch screen shorter than this is a phone on its side, however wide
  // it is (UIX-021): a phone held sideways is 360 to 430 high, the smallest
  // tablet 600, so 500 lies between them.
  var PHONE_LANDSCAPE_HEIGHT = 500;

  // env: { width, height, pointer: 'fine' | 'coarse', overrides }
  //   overrides  what the user chose for panels, per layout class:
  //              { desktop: { left: 'rail' }, ... }
  // Returns { cls, orientation ('landscape' always), upright, turn, panels: { left, right, bottom }, nav,
  //           noteEntry, defaultView, channelsVisible, minTarget }.
  function layoutFor(env) {
    var e = env || {};
    if (!(e.width > 0) || !(e.height > 0)) throw new RangeError('width and height must be above zero');
    var coarse = e.pointer === 'coarse';
    // Sideways only (UIX-021): a screen taller than it is wide is shown the turn screen over the same app, and the
    // layout under it is the one the screen has when turned, so turning back changes nothing.
    var upright = !(e.width > e.height);
    var width = upright ? e.height : e.width;
    var height = upright ? e.width : e.height;

    var cls;
    if (coarse && height < PHONE_LANDSCAPE_HEIGHT) cls = 'phone';
    else if (width >= BREAKPOINTS.desktop) cls = 'desktop';
    else if (width >= BREAKPOINTS.tablet) cls = 'tablet';
    else cls = 'phone';

    var layout;
    if (cls === 'desktop') {
      layout = {
        panels: {
          left: width < WIDE_DESKTOP ? 'rail' : 'docked',
          right: 'docked',
          bottom: height < SHORT_DESKTOP ? 'collapsed' : 'dock'
        },
        nav: 'tabs-top', noteEntry: 'computer', channelsVisible: 'all'
      };
    } else if (cls === 'tablet') {
      layout = {
        panels: { left: 'drawer', right: 'drawer', bottom: 'sheet' },
        nav: 'tabs-top', noteEntry: 'touch-keyboard', channelsVisible: 'all'
      };
    } else {
      layout = {
        panels: { left: 'sheet', right: 'sheet', bottom: 'sheet' },
        // The stage tabs are a rail on the left, keeping the height for the work.
        nav: 'rail-left',
        noteEntry: 'note-pad', channelsVisible: 1
      };
    }

    var own = e.overrides && e.overrides[cls];
    if (own) {
      ['left', 'right', 'bottom'].forEach(function (panel) {
        if (typeof own[panel] === 'string') layout.panels[panel] = own[panel];
      });
    }

    layout.cls = cls;
    layout.orientation = 'landscape';
    // The turn screen (boards phone-41, tablet-47, desktop-65; help text BN): which words, or null when sideways.
    // A touch screen is a phone or a tablet by the sideways layout it would have; a mouse screen is a window.
    layout.upright = upright;
    layout.turn = !upright ? null : (!coarse ? 'window' : (cls === 'phone' ? 'phone' : 'tablet'));
    // Simple view is where every new user starts, on every device (BGN-001).
    layout.defaultView = 'simple';
    layout.minTarget = coarse ? MIN_TARGET.coarse : MIN_TARGET.fine;
    return layout;
  }

  // The style sheets a layout class needs beyond the frame's own: none on a desktop screen, the tablet sheet on
  // a tablet, both on a phone (which builds on the tablet's shared rules). index.html's head script follows the
  // same rule to link them before the first picture; a test checks the two agree.
  function touchSheets(cls) {
    if (cls === 'tablet') return ['src/ui/tablet.css'];
    if (cls === 'phone') return ['src/ui/tablet.css', 'src/ui/phone.css'];
    return [];
  }

  // ---- panels remembered between visits (UIX-010)

  var CLASSES = ['desktop', 'tablet', 'phone'];
  var PANELS = ['left', 'right', 'bottom'];
  // The name the choices are kept under in the settings, and the version
  // of their shape: { version: 1, layouts: { desktop: { left: 'rail' }, ... } }.
  var SETTING = 'panels';
  var SETTING_VERSION = 1;

  // Whatever was read back, made safe to hand to layoutFor: only the three
  // layouts, the three panels and short plain words are kept. Never throws.
  function cleanPanelChoices(value) {
    var out = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    CLASSES.forEach(function (cls) {
      var own = value[cls];
      if (!own || typeof own !== 'object' || Array.isArray(own)) return;
      PANELS.forEach(function (panel) {
        if (typeof own[panel] === 'string' && /^[a-z]{1,16}$/.test(own[panel])) {
          out[cls] = out[cls] || {};
          out[cls][panel] = own[panel];
        }
      });
    });
    return out;
  }

  // What the user chose for each panel, per layout class, kept between
  // visits. settings: { get(key), set(key, value) }, both giving promises,
  // as the platform layer's settings do; set resolves false if the value
  // was not kept. With no settings, or a browser that keeps nothing, the
  // choices last for this visit and nothing fails.
  // quick: { get(key), set(key, value) } answering at once, not by promise
  // (the platform layer's quick settings); may be left out. With it the
  // choices of the last visit are known from the start, so the screen is
  // right in its first picture; without it they arrive with load().
  function createPanelChoices(settings, quick) {
    var chosen = {};            // made this visit: they win over what was saved
    var all = {};               // saved and chosen together: what layoutFor is given
    var lastSave = Promise.resolve(true);

    function layoutsIn(value) {
      return value && typeof value === 'object' && value.version === SETTING_VERSION ? value.layouts : null;
    }
    if (quick) {
      try { all = cleanPanelChoices(layoutsIn(quick.get(SETTING))); } catch { all = {}; }
    }

    function merged(under, over) {
      var out = cleanPanelChoices(under);
      CLASSES.forEach(function (cls) {
        if (!over[cls]) return;
        out[cls] = out[cls] || {};
        PANELS.forEach(function (panel) { if (over[cls][panel] !== undefined) out[cls][panel] = over[cls][panel]; });
      });
      return out;
    }

    function save() {
      var value = { version: SETTING_VERSION, layouts: cleanPanelChoices(all) };
      var quickKept = false;
      if (quick) {
        try { quickKept = quick.set(SETTING, value) === true; } catch { quickKept = false; }
      }
      // One after another, so the last choice is the one left in storage.
      lastSave = lastSave.then(function () {
        if (!settings) return quickKept;
        return Promise.resolve().then(function () { return settings.set(SETTING, value); })
          .then(function (kept) { return kept !== false || quickKept; }, function () { return quickKept; });
      });
      return lastSave;
    }

    return {
      // For layoutFor's `overrides`.
      overrides: function () { return cleanPanelChoices(all); },
      // The user changed panels in layout `cls`: before and after are the
      // three panel modes. Each panel that differs is recorded for that
      // layout only, so the others keep following the layout's own rule.
      // Resolves true if the choices were kept for the next visit.
      choose: function (cls, before, after) {
        var differs = false;
        if (CLASSES.indexOf(cls) === -1) return Promise.resolve(false);
        PANELS.forEach(function (panel) {
          if (before[panel] === after[panel] || typeof after[panel] !== 'string') return;
          chosen[cls] = chosen[cls] || {};
          chosen[cls][panel] = after[panel];
          differs = true;
        });
        if (!differs) return lastSave;
        all = merged(all, chosen);
        return save();
      },
      // Reads the saved choices. Resolves the overrides; never rejects.
      load: function () {
        if (!settings) return Promise.resolve(cleanPanelChoices(all));
        return Promise.resolve().then(function () { return settings.get(SETTING); }).then(function (value) {
          // The settings proper are the record: what they hold replaces
          // what the quick copy said. If they hold nothing, the quick copy
          // stands.
          var saved = layoutsIn(value);
          all = merged(saved || all, chosen);
          if (quick && saved) {
            try { quick.set(SETTING, { version: SETTING_VERSION, layouts: cleanPanelChoices(all) }); } catch { /* the record is kept; only the quick copy is not */ }
          }
          // A choice made while the saved ones were on their way was saved
          // without them: save again so both are kept.
          if (Object.keys(chosen).length) save();
          return cleanPanelChoices(all);
        }, function () { return cleanPanelChoices(all); });
      },
      // The promise of the last save: true if kept.
      saved: function () { return lastSave; }
    };
  }

  // The View choice, Simple or Pro, kept between visits (BGN-001: "the
  // choice is remembered"). Pro is the default until the piano roll is
  // built (simple-build-plan.md slice 3); then it becomes layout.defaultView.
  // settings and quick as for createPanelChoices; either may be left out.
  // Simple for every new user from the piano roll on (simple-build-plan.md slice 3).
  var DEFAULT_VIEW = 'simple';
  var VIEW_SETTING = 'view';
  function viewIn(value) {
    return value && typeof value === 'object' && value.version === SETTING_VERSION && (value.view === 'simple' || value.view === 'pro') ? value.view : null;
  }
  function createViewChoice(settings, quick) {
    var current = null;
    if (quick) {
      try { current = viewIn(quick.get(VIEW_SETTING)); } catch { current = null; }
    }
    var chosen = false;     // chosen this visit: wins over what load() finds
    var lastSave = Promise.resolve(false);
    return {
      // The view to show now: the last one chosen, or the default.
      current: function () { return current || DEFAULT_VIEW; },
      // Resolves true if the choice was kept for the next visit.
      choose: function (view) {
        if (view !== 'simple' && view !== 'pro') return Promise.resolve(false);
        current = view;
        chosen = true;
        var value = { version: SETTING_VERSION, view: view };
        var quickKept = false;
        if (quick) {
          try { quickKept = quick.set(VIEW_SETTING, value) === true; } catch { quickKept = false; }
        }
        lastSave = lastSave.then(function () {
          if (!settings) return quickKept;
          return Promise.resolve().then(function () { return settings.set(VIEW_SETTING, value); })
            .then(function (kept) { return kept !== false || quickKept; }, function () { return quickKept; });
        });
        return lastSave;
      },
      // Reads the saved choice: resolves the view to put on screen,
      // 'simple' or 'pro', or null for none; never rejects. A choice made
      // this visit stands, so then it resolves null.
      load: function () {
        if (!settings) return Promise.resolve(null);
        return Promise.resolve().then(function () { return settings.get(VIEW_SETTING); }).then(function (value) {
          var saved = viewIn(value);
          if (chosen) return null;
          if (saved) {
            current = saved;
            if (quick) {
              try { quick.set(VIEW_SETTING, { version: SETTING_VERSION, view: saved }); } catch { /* the record is kept; only the quick copy is not */ }
            }
          }
          return saved;
        }, function () { return null; });
      },
      // The promise of the last save: true if kept.
      saved: function () { return lastSave; }
    };
  }

  ui.BREAKPOINTS = BREAKPOINTS;
  ui.DEFAULT_VIEW = DEFAULT_VIEW;
  ui.createViewChoice = createViewChoice;
  ui.cleanPanelChoices = cleanPanelChoices;
  ui.createPanelChoices = createPanelChoices;
  ui.MIN_TARGET = MIN_TARGET;
  ui.layoutFor = layoutFor;
  ui.touchSheets = touchSheets;
})();
