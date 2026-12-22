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

  // env: { width, height, pointer: 'fine' | 'coarse', anyFine (true when any pointer of the device is fine), overrides }
  //   overrides  what the user chose for panels, per layout class:
  //              { desktop: { left: 'rail' }, ... }
  // Returns { cls, orientation ('landscape' always), upright, turn, panels: { left, right, bottom }, nav,
  //           noteEntry, defaultView, channelsVisible, minTarget }.
  function layoutFor(env) {
    var e = env || {};
    if (!(e.width > 0) || !(e.height > 0)) throw new RangeError('width and height must be above zero');
    var coarse = e.pointer === 'coarse';
    var touchOnly = coarse && !e.anyFine;
    // Sideways only (UIX-021): a screen taller than it is wide is shown the turn screen over the same app, and the
    // layout under it is the one the screen has when turned, so turning back changes nothing.
    var upright = !(e.width > e.height);
    var width = upright ? e.height : e.width;
    var height = upright ? e.width : e.height;

    var cls;
    if (coarse && height < PHONE_LANDSCAPE_HEIGHT) cls = 'phone';
    // A touch-only screen is a tablet however wide it is (layout.md 1.4: tablet, 768 to 1279 wide, or touch).
    else if (width >= BREAKPOINTS.desktop && !touchOnly) cls = 'desktop';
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
    // The sizes of the panels, kept beside the folds (layout.md section 5), loaded with them.
    var sizes = createPanelSizes(settings, quick);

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
      // The panel sizes, from createPanelSizes().
      sizes: sizes,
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
        // The sizes are read alongside, so the order of this read and the user's first choice is unchanged.
        var sizesRead = sizes.load();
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
        }, function () { return cleanPanelChoices(all); }).then(function (r) { return sizesRead.then(function () { return r; }); });
      },
      // The promise of the last save: true if kept.
      saved: function () { return lastSave; }
    };
  }

  // ---- fitting the window (UIX-039; docs/design/layout.md sections 1, 2, 4)

  // The gentle growth of a large window (layout.md 1.6, Text size Automatic only): nothing below 2200 x 1200 CSS px,
  // then step by step (a third of the way each) to 115% at 2560 x 1440. [A: the figures are the design's, not measured.]
  var SCALE = Object.freeze({ fromWidth: 2200, fromHeight: 1200, toWidth: 2560, toHeight: 1440, max: 1.15, steps: 3 });
  function autoScale(width, height) {
    if (!(width > SCALE.fromWidth) || !(height > SCALE.fromHeight)) return 1;
    var t = Math.min((width - SCALE.fromWidth) / (SCALE.toWidth - SCALE.fromWidth),
      (height - SCALE.fromHeight) / (SCALE.toHeight - SCALE.fromHeight), 1);
    var step = Math.ceil(t * SCALE.steps - 1e-9);
    return Math.round((1 + (SCALE.max - 1) * step / SCALE.steps) * 1000) / 1000;
  }

  // Text size (layout.md 1.5, UIX-043, board desktop-195): Settings > Look, a table of constants. Automatic (the
  // default) is Normal with the gentle growth above; a chosen size is kept as chosen on any window. [A: the factors
  // are D0k's (UIX-043), tagged assumed in layout.md until the design side retags them.] The scale is the app root's
  // zoom, so every length grows by it together: text and the buttons, rows and fields that hold it.
  var TEXT_SIZES = Object.freeze([
    Object.freeze({ id: 'auto', factor: null }),
    Object.freeze({ id: 'smaller', factor: 0.9 }),
    Object.freeze({ id: 'normal', factor: 1 }),
    Object.freeze({ id: 'larger', factor: 1.15 }),
    Object.freeze({ id: 'largest', factor: 1.3 })
  ]);
  var TEXT_SIZE_DEFAULT = 'auto';
  // The scale the app is drawn at for a Text size and a window (CSS px); anything not in the table is Automatic.
  function appScale(textSize, width, height) {
    for (var i = 0; i < TEXT_SIZES.length; i++) {
      if (TEXT_SIZES[i].id === textSize && TEXT_SIZES[i].factor !== null) return TEXT_SIZES[i].factor;
    }
    return autoScale(width, height);
  }
  // Only what fits is offered (UIX-037; rulings of 22 December 2026 on layout.md 1.5): a scale above Normal is drawn
  // only where every bar fits by its fold rules on this screen. scaleSteps(wanted): the scales tried, largest first:
  // the one wanted, then each size of the table below it, down to Normal (every screen type is checked at Normal).
  function scaleSteps(wanted) {
    if (!(wanted > 1)) return [wanted];
    var out = [wanted];
    TEXT_SIZES.map(function (s) { return s.factor; }).filter(function (f) { return f !== null && f > 1 && f < wanted; })
      .sort(function (a, b) { return b - a; }).forEach(function (f) { out.push(f); });
    out.push(1);
    return out;
  }
  // The sizes Settings offers when the largest scale that fits on this screen is `fitMax`: Automatic, Smaller and
  // Normal always; a larger size only up to fitMax. A size that cannot fit is not shown at all, never greyed.
  function textSizesOffered(fitMax) {
    return TEXT_SIZES.filter(function (s) { return s.factor === null || s.factor <= 1 || s.factor <= fitMax + 1e-9; })
      .map(function (s) { return s.id; });
  }

  // The controls that are cut off (layout.md 3.1, 8.2): past the app's box (the window), or past the edge of a
  // box that clips them and does not scroll (a bar too narrow for what it holds). A list of their names, empty when
  // everything is reachable. A scrolling area (an ancestor that clips and holds more than it shows) keeps what it
  // holds reachable. A control in a closed More or a folded row is not shown, so not counted. Measured against the
  // app root's box, not the window's width: a touch page that overflows widens the window.
  var CONTROLS = 'button, input, select, [role="slider"], .readout';
  var BARS = '[role="toolbar"], [role="banner"], .topbar, .menubar, .toolbar';
  function controlsOutside(root, win) {
    var box = root.getBoundingClientRect();
    var out = [];
    function inside(r, q) { return r.left >= q.left - 0.5 && r.right <= q.right + 0.5 && r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5; }
    // 'scroll': the first clipping box it is not inside scrolls; 'cut': it does not; '' : every clipping box holds it.
    // A bar (a toolbar, the top bar, the menu bar) never scrolls (layout.md 3): what it clips is cut off.
    function clipped(e, r) {
      for (var p = e.parentElement; p && p !== root; p = p.parentElement) {
        var cs = win.getComputedStyle(p);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        if (cs.display === 'contents') continue;
        if (inside(r, p.getBoundingClientRect())) continue;
        if (p.matches(BARS)) return 'cut';
        return p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1 ? 'scroll' : 'cut';
      }
      return '';
    }
    Array.prototype.forEach.call(root.querySelectorAll(CONTROLS), function (e) {
      if (!e.getClientRects().length) return;
      var r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      if (win.getComputedStyle(e).visibility === 'hidden') return;
      var how = clipped(e, r);
      if (how === 'scroll') return;
      if (how === '' && inside(r, box)) return;
      out.push(e.getAttribute('data-help') || e.getAttribute('aria-label') || e.className);
    });
    return out;
  }

  // Panel sizes in CSS px (layout.md section 4). `auto` is the first size; below `min` a panel snaps to folded.
  // The bottom dock is from 120 px up to 45% of the window height. [A: design figures]
  var PANEL_LIMITS = Object.freeze({
    left: Object.freeze({ min: 180, max: 400, auto: 236 }),
    right: Object.freeze({ min: 240, max: 480, auto: 286, autoSimple: 300, autoLarge: 400 }),
    bottom: Object.freeze({ min: 120, maxFraction: 0.45, auto: 176 }),
    // The tablet's touch keyboard dock (6.2): resizable like the bottom dock, 136 px at first. [A: design figures]
    keys: Object.freeze({ min: 120, maxFraction: 0.45, auto: 136 })
  });
  // A tablet's side panels are drawers over the work area: 280 px up to 60% of the width; at first the size they
  // have always had (tablet.css: the project panel 264, the inspector 320). The project drawer's smallest is its first width, 264
  // (D0k, 22 December 2026). [A: design figures]
  var DRAWER_LIMITS = Object.freeze({ min: 280, maxFraction: 0.6, autoLeft: 264, autoRight: 320 });
  function drawer(panel, env) { return (panel === 'left' || panel === 'right') && env && (env.cls === 'tablet' || env.cls === 'phone'); }
  function smallest(panel, env) { return drawer(panel, env) ? (panel === 'left' ? DRAWER_LIMITS.autoLeft : DRAWER_LIMITS.min) : PANEL_LIMITS[panel].min; }
  // The width of a folded side panel: its rail (tokens.css --w-project-rail).
  var RAIL = 48;
  // The height of the rows that never give way: menu bar 34, play bar 56, stage tabs 38, toolbar 46, status 28
  // (tokens.css, Pro, desktop) = 202 [C: 34 + 56 + 38 + 46 + 28].
  var CHROME_HEIGHT = 202;
  // The tracker header and ruler above the rows [A]; the dock's own bar when it is folded [A: 34 + 26 grabber].
  var WORK_HEAD = 60;
  var DOCK_BAR = 60;
  // What the work area is always given (layout.md section 2).
  var MINIMUM = Object.freeze({ rowsDesktop: 12, rowsTouch: 8, rowHeightDesktop: 20, rowHeightTouch: 28, width: 640 });

  function largest(panel, env) {
    var lim = PANEL_LIMITS[panel];
    if (drawer(panel, env)) return Math.max(DRAWER_LIMITS.min, Math.floor(env.width * DRAWER_LIMITS.maxFraction));
    if (lim.maxFraction) return Math.max(lim.min, Math.floor(env.height * lim.maxFraction));
    return lim.max;
  }
  // The first size of a panel on this window.
  function autoPanelSize(panel, env) {
    var lim = PANEL_LIMITS[panel];
    if (drawer(panel, env)) return panel === 'left' ? DRAWER_LIMITS.autoLeft : DRAWER_LIMITS.autoRight;
    if (panel === 'right') {
      if (env.width >= SCALE.fromWidth) return lim.autoLarge;
      return env.view === 'simple' ? lim.autoSimple : lim.auto;
    }
    return lim.auto;
  }
  // A size asked for (a drag, a key, a saved one), made safe: a number between the panel's smallest and largest,
  // or 'folded' when it was dragged below the smallest (layout.md 4.5). Anything else is the automatic size.
  function clampPanelSize(panel, size, env) {
    if (!PANEL_LIMITS[panel]) return null;
    if (typeof size !== 'number' || !isFinite(size)) return autoPanelSize(panel, env);
    var min = smallest(panel, env);
    if (size < min - 24) return 'folded';
    return Math.round(Math.max(min, Math.min(size, largest(panel, env))));
  }

  // The range of a panel's size on this window: { min, max, auto } (what its edge says to a screen reader).
  function panelRange(panel, env) {
    if (!PANEL_LIMITS[panel]) return null;
    return { min: smallest(panel, env), max: largest(panel, env), auto: autoPanelSize(panel, env) };
  }

  // The edge between two parts of the work area (layout.md section 4: the Simple roll and its drum boxes, the two
  // panes of Split): `size` is the lower part's height asked for; o: { total (the two parts together), minLower,
  // minUpper }. Each part keeps its smallest; where there is not room for both, the upper part (the roll, the first
  // pane) keeps its smallest first. Nothing folds. A size that is not a number gives null: the automatic size.
  function splitSize(size, o) {
    if (typeof size !== 'number' || !isFinite(size)) return null;
    var most = Math.max(0, o.total - o.minUpper);
    return Math.round(Math.max(Math.min(o.minLower, most), Math.min(size, most)));
  }

  // The panels that fit this window, by the priority of layout.md section 2: the work area always gets its minimum
  // first; the bottom dock folds first, then the project panel, then the inspector. A panel the user opened on
  // purpose (pinned) stays open and the work area scrolls instead.
  // env: { width, height, cls, view, touchKeys, panels: {left,right,bottom}, sizes: {left,right,bottom} (any may
  //   be missing), pinned: {left,right,bottom} }
  // Returns { panels, sizes, work: { width, height }, rows, fits }: the work area is what is left, and `rows` the tracker
  // rows it shows.
  function fitPanels(env) {
    var e = env || {};
    var width = e.width, height = e.height;
    var touch = e.cls === 'tablet' || e.cls === 'phone';
    var panels = { left: e.panels.left, right: e.panels.right, bottom: e.panels.bottom };
    var pinned = e.pinned || {};
    var sizes = {};
    ['left', 'right', 'bottom'].forEach(function (p) {
      var asked = e.sizes && e.sizes[p] !== undefined ? clampPanelSize(p, e.sizes[p], e) : autoPanelSize(p, e);
      sizes[p] = asked === 'folded' ? smallest(p, e) : asked;
      if (asked === 'folded' && !pinned[p]) {
        panels[p] = p === 'bottom' ? 'collapsed' : (p === 'left' ? 'rail' : 'collapsed');
      }
    });
    var rowHeight = touch ? MINIMUM.rowHeightTouch : MINIMUM.rowHeightDesktop;
    var rows = touch ? MINIMUM.rowsTouch : MINIMUM.rowsDesktop;
    var needHeight = rows * rowHeight + WORK_HEAD;
    // On a tablet the touch keyboard is its own strip, 136 px unless its edge was dragged (layout.md 6.2).
    var keysAsked = e.sizes && e.sizes.keys !== undefined ? clampPanelSize('keys', e.sizes.keys, e) : PANEL_LIMITS.keys.auto;
    var keys = touch && e.touchKeys ? (keysAsked === 'folded' ? 0 : keysAsked) : 0;
    function measure() {
      var left = touch ? 0 : (panels.left === 'docked' ? sizes.left : RAIL);
      var right = touch ? 0 : (panels.right === 'docked' ? sizes.right : RAIL);
      var bottom = panels.bottom === 'dock' ? Math.min(sizes.bottom, Math.floor(height * PANEL_LIMITS.bottom.maxFraction)) : DOCK_BAR;
      return { width: width - left - right, height: height - CHROME_HEIGHT - keys - bottom };
    }
    var work = measure();
    // A remembered size that leaves the work area too little is shown smaller; the remembered one is not touched
    // (layout.md 4.6), so it is back when the window grows.
    if (!touch && work.width < MINIMUM.width) {
      ['right', 'left'].forEach(function (p) {
        var over = MINIMUM.width - measure().width;
        if (over > 0 && panels[p] === 'docked') sizes[p] = Math.max(PANEL_LIMITS[p].min, sizes[p] - over);
      });
      work = measure();
    }
    // 1. the bottom dock folds to its bar; on a tablet it also folds for the keyboard (6.1)
    if (work.height < needHeight && panels.bottom === 'dock' && !pinned.bottom) { panels.bottom = 'collapsed'; work = measure(); }
    if (!touch) {
      // 2. the project panel folds to its rail; 3. the inspector folds, to be opened by its button
      if (work.width < MINIMUM.width && panels.left === 'docked' && !pinned.left) { panels.left = 'rail'; work = measure(); }
      if (work.width < MINIMUM.width && panels.right === 'docked' && !pinned.right) { panels.right = 'collapsed'; work = measure(); }
    }
    return {
      panels: panels, sizes: sizes, work: work, rows: Math.max(0, Math.floor((work.height - WORK_HEAD) / rowHeight)),
      fits: work.height >= needHeight && (touch || work.width >= MINIMUM.width)
    };
  }

  // ---- panel sizes remembered between visits (layout.md section 5; UIX-040)
  // Kept beside the folded panels, in the app's settings, per layout class; never in a song, a project or an export.
  // { version: 1, layouts: { desktop: { left: 300, right: 320 }, ... } }: pixel sizes only; folds stay in 'panels'.
  var SIZES_SETTING = 'panelSizes';
  // Besides the three panels: the tablet's keyboard dock, the Simple roll's drum boxes and the Split display's
  // lower pane (layout.md sections 4 and 6.2).
  var SIZED = PANELS.concat(['keys', 'drums', 'split']);

  function cleanPanelSizes(value) {
    var out = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    CLASSES.forEach(function (cls) {
      var own = value[cls];
      if (!own || typeof own !== 'object' || Array.isArray(own)) return;
      SIZED.forEach(function (panel) {
        var n = own[panel];
        if (typeof n === 'number' && isFinite(n) && n >= 0 && n <= 4000) {
          out[cls] = out[cls] || {};
          out[cls][panel] = Math.round(n);
        }
      });
    });
    return out;
  }

  // settings, quick: as for createPanelChoices.
  function createPanelSizes(settings, quick) {
    var all = {};
    var touched = false;
    var lastSave = Promise.resolve(true);
    function inside(value) {
      return value && typeof value === 'object' && value.version === SETTING_VERSION ? cleanPanelSizes(value.layouts) : null;
    }
    if (quick) { try { all = inside(quick.get(SIZES_SETTING)) || {}; } catch { all = {}; } }
    function save() {
      var value = { version: SETTING_VERSION, layouts: cleanPanelSizes(all) };
      var quickKept = false;
      if (quick) { try { quickKept = quick.set(SIZES_SETTING, value) === true; } catch { quickKept = false; } }
      lastSave = lastSave.then(function () {
        if (!settings) return quickKept;
        return Promise.resolve().then(function () { return settings.set(SIZES_SETTING, value); })
          .then(function (kept) { return kept !== false || quickKept; }, function () { return quickKept; });
      });
      return lastSave;
    }
    return {
      // For fitPanels' `sizes`, for one layout class.
      sizes: function (cls) { return Object.assign({}, all[cls]); },
      // The user set a size (a number) or went back to the automatic one (null) for one panel of one class.
      set: function (cls, panel, size) {
        if (CLASSES.indexOf(cls) === -1 || SIZED.indexOf(panel) === -1) return Promise.resolve(false);
        touched = true;
        all[cls] = all[cls] || {};
        if (typeof size === 'number' && isFinite(size)) all[cls][panel] = Math.round(size);
        else delete all[cls][panel];
        if (!Object.keys(all[cls]).length) delete all[cls];
        return save();
      },
      // "Reset panel sizes": every panel of this class back to its first size.
      reset: function (cls) { touched = true; delete all[cls]; return save(); },
      load: function () {
        if (!settings) return Promise.resolve(cleanPanelSizes(all));
        return Promise.resolve().then(function () { return settings.get(SIZES_SETTING); }).then(function (value) {
          var saved = inside(value);
          if (saved && !touched) all = saved;
          return cleanPanelSizes(all);
        }, function () { return cleanPanelSizes(all); });
      },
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

  ui.autoScale = autoScale;
  ui.TEXT_SIZES = TEXT_SIZES;
  ui.TEXT_SIZE_DEFAULT = TEXT_SIZE_DEFAULT;
  ui.appScale = appScale;
  ui.scaleSteps = scaleSteps;
  ui.controlsOutside = controlsOutside;
  ui.textSizesOffered = textSizesOffered;
  ui.SCALE = SCALE;
  ui.PANEL_LIMITS = PANEL_LIMITS;
  ui.MINIMUM = MINIMUM;
  ui.autoPanelSize = autoPanelSize;
  ui.clampPanelSize = clampPanelSize;
  ui.splitSize = splitSize;
  ui.panelRange = panelRange;
  ui.fitPanels = fitPanels;
  ui.cleanPanelSizes = cleanPanelSizes;
  ui.createPanelSizes = createPanelSizes;
  ui.BREAKPOINTS = BREAKPOINTS;
  ui.DEFAULT_VIEW = DEFAULT_VIEW;
  ui.createViewChoice = createViewChoice;
  ui.cleanPanelChoices = cleanPanelChoices;
  ui.createPanelChoices = createPanelChoices;
  ui.MIN_TARGET = MIN_TARGET;
  ui.layoutFor = layoutFor;
  ui.touchSheets = touchSheets;
})();
