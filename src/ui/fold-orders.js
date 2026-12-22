// SPDX-License-Identifier: GPL-3.0-or-later
// The written priority order of every row of controls that can run out of width (UIX-039; docs/design/layout.md
// section 3; boards desktop-190 to 193). Data only: src/ui/fold-row.js reads it.
//
//   App.ui.FOLD_ORDERS: { <row id>: { row, source, built, levels, items } }
//     row: the selector of the row's element
//     source: 'layout.md 3' (the design note gives the order) or 'proposed' (read from the row's visual order,
//       last item first, only for rows that overflow at some of the 14 window sizes of layout.md 8.1)
//     built: true when src/ui/fold-row.js folds the row today; false is a "not built yet" entry (a later job
//       builds it from this order, and the size check then covers it)
//     levels: the ways the row compacts before an item leaves, in order, each a class "fold-<name>" on the row
//       (src/ui/fold-row.css); every one keeps the targets at 28 px (mouse) and 44 px (touch), UIX-002
//     items: first stays longest; the last leaves first. { id, select, group, keep? }
//       select: where the item's elements are, inside the row (the built row marks them data-fold=<id>)
//       group: the string id of the heading its choices have in the More menu (null: none)
//       keep: never leaves the row (it is still counted)
//       built: false marks an item a later job builds (it has no element yet); width: the room it will need
//       enabled: shown only while it can act (a disabled one is left out of the row and of More, UIX-037)
//
// The overflow survey these come from was taken at 14 sizes on 16 screens [M: browser run, 22 December 2026]: the
// rows below are the ones whose items were wider than the row at one size or more; no other row overflowed.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var item = function (id, select, group, keep, enabled, more) {
    var it = { id: id, select: select, group: group || null, keep: !!keep, enabled: !!enabled, built: true };
    if (more) Object.keys(more).forEach(function (k) { it[k] = more[k]; });
    return it;
  };

  var ORDERS = {
    // layout.md 3 gives this order. The Layout and Order choices carry their words beside them.
    'pro-toolbar': {
      row: '.editor-pro > .toolbar', source: 'layout.md 3', built: true, levels: ['labels', 'icons'],
      items: [
        item('title', '[data-fold~="title"]', null, true),
        item('display', '[data-fold~="display"]', 'write.mode.label'),
        item('display-extras', '[data-fold~="display-extras"]', null),
        item('timebar', '[data-fold~="timebar"]', null),
        item('inspector', '[data-fold~="inspector"]', null),
        item('playing-here', '[data-fold~="playing-here"]', null),
        item('timeline-keys', '[data-fold~="timeline-keys"]', null),
        item('new', '[data-fold~="new"]', null),
        item('columns', '[data-fold~="columns"]', 'write.cols.label'),
        item('zoom', '[data-fold~="zoom"]', 'fold.zoom'),
        item('snap', '[data-fold~="snap"]', 'snap.label'),
        item('layout', '[data-fold~="layout"]', 'layout.label'),
        item('order', '[data-fold~="order"]', 'order.label'),
        item('spread', '[data-fold~="spread"]', 'fold.spread'),
        item('zoom-choice', '[data-fold~="zoom"] .ia-zoom-choice', 'fold.zoom', false, true),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },

    // Not built yet: each below is the visual order, last item first (it leaves first).
    // layout.md 3: block name and time; part chips; New block; the tools; zoom; Snap; Zoom to the choice. The chips
    // never fold (choosing the part is the heart of Simple): they compact first, in three steps. Only the desktop
    // layout folds; a touch layout has its own More menu for the same items.
    'simple-write-bar': {
      row: '.write-bar', source: 'layout.md 3', built: true, levels: ['editing', 'letter', 'dot'],
      items: [
        item('block', '[data-fold~="block"]', null, true), item('chips', '[data-fold~="chips"]', null, true),
        item('new-block', '[data-fold~="new-block"]', null), item('tools', '[data-fold~="tools"]', 'write.tools'),
        item('zoom', '[data-fold~="zoom"]', 'fold.zoom'), item('snap', '[data-fold~="snap"]', 'snap.label'),
        item('zoom-choice', '[data-fold~="zoom"] .ia-zoom-choice', 'fold.zoom', false, true),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // layout.md 6 item 4 (22 December 2026): on a tablet the part chips never scroll sideways. Short of room the zoom
    // controls move into the tablet's own menu first (pinch zooms on a tablet), then Choose, then Loop; the chips
    // shrink as on a desktop and never leave. The tablet's other bar items (tools, Snap, New block, Selected note)
    // already live in that menu.
    'simple-write-bar-tablet': {
      row: '.write-bar', source: 'layout.md 6', built: true, levels: ['editing', 'letter', 'dot'],
      items: [
        item('block', '[data-fold~="block"]', null, true), item('chips', '[data-fold~="chips"]', null, true),
        item('loop', '[data-fold~="loop"]', null), item('choose', '[data-fold~="choose"]', null),
        item('zoom', '[data-fold~="zoom"]', 'fold.zoom'),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // layout.md 3: Drums with its channel; Beats; Change kit; Hide drums; Show more; key items (Room by a trick, No
    // room); the help line. Desktop layout only. The help line also ends with an ellipsis before it folds.
    'simple-drum-header': {
      row: '.drum-head', source: 'layout.md 3', built: true, levels: [],
      items: [
        item('title', '[data-fold~="title"]', null, true), item('beats', '[data-fold~="beats"]', null), item('kit', '[data-fold~="kit"]', null),
        item('hide', '[data-fold~="hide"]', null), item('show-more', '[data-fold~="show-more"]', null), item('key', '[data-fold~="key"]', null),
        item('help-line', '[data-fold~="help-line"]', null), item('more', '[data-fold~="more"]', null, true)
      ]
    },
    'simple-sound-families': {
      row: '.sound-families', source: 'proposed', built: false, levels: [],
      items: [item('make', '> .make-open', null, true), item('families', '.family-list > .sound-family', null)]
    },
    'simple-song-head': {
      row: '.song-head', source: 'proposed', built: false, levels: [],
      items: [
        item('heading', '> .song-heading', null, true), item('summary', '> .song-summary', null), item('choose', '> [data-help="tool.choose"]', null),
        item('zoom', '> .ia-zoom-tools', 'fold.zoom'), item('add', '> [data-help="simple.add-block"]', null),
        item('copy', '> [data-help="simple.copy-block"]', null), item('songs', '> [data-help="songs.screen"]', null)
      ]
    },
    'pro-sound-chips': {
      row: '.studio-chips', source: 'proposed', built: false, levels: [],
      items: [item('label', '> .studio-chips-label', null, true), item('presets', '> .chip', null)]
    },
    'pro-arrange-head': {
      row: '.lanes-head', source: 'proposed', built: false, levels: [],
      items: [
        item('title', '> .lanes-title', null, true), item('add-section', '.lanes-tools > [data-help="arrange.add-section"]', null),
        item('duplicate', '.lanes-tools > [data-help="arrange.duplicate"]', null), item('give-room', '.lanes-tools > .lane-give-room', null),
        item('choose', '.lanes-tools > [data-help="tool.choose"]', null), item('zoom', '.lanes-tools > .ia-zoom-tools', 'fold.zoom')
      ]
    },
    'pro-notation-bar': {
      row: '.notation-bar', source: 'proposed', built: false, levels: [],
      items: [
        item('entry', '> .entry-bar', null, true), item('zoom', '> .ia-zoom-tools', 'fold.zoom'), item('follow', '> [data-help="notation.follow"]', null),
        item('print', '> [data-help="notation.print"]', null), item('timing', '> .notation-timing', null)
      ]
    },
    'pro-export-tiles': {
      row: '.export-files', source: 'proposed', built: false, levels: [], items: [item('tiles', '> .tile', null, true)]
    },
    'share-link-actions': {
      row: '.share-link-actions', source: 'proposed', built: false, levels: [], items: [item('actions', '> button', null, true)]
    },
    'menu-bar': {
      row: '.menubar', source: 'proposed', built: false, levels: [],
      items: [
        item('project', '> .top-button', null, true), item('logo', '> .app-name', null, true), item('menus', '> .menus', null, true),
        item('search', '> .search', null), item('title', '> .song-title', null), item('saved', '> .keeping', null)
      ]
    },
    // The play bar (layout.md 3, the transport paragraph). Nothing in it leaves into More: Play, Stop and Keys stay
    // longest, then Position and Tempo; as space runs short the `levels` apply in this order, each a class on the
    // row (src/ui/frame.css): the level meter hides, Octave and Step share one box, the chip box shows its short
    // name, the channels meter hides (both meters stay in the mixer), the word "Keys" inside its box hides, the
    // Speed readout drops its rate in Hz (still in its hover help); last, the boxes close up (smaller gaps and padding, no touch target below 44 px). The song title (the menu bar) shortens with an
    // ellipsis and shows in full on hover. Items with built: false are not built yet: Play at, Scroll and the song
    // progress bar are a later job's (they change playback); their entries hold the room they need (`width`, in CSS
    // px, { one, four } for Play at: its one button, and its four choices from `fourFrom` px of window) so the later
    // job adds them by data. Until Keys is built, its place is held by the Edit mode and Record buttons.
    'play-bar': {
      row: '.transport', source: 'layout.md 3', built: true,
      levels: ['meter', 'octave-step', 'chip-name', 'channels', 'keys-word', 'speed-hz', 'close'],
      items: [
        item('stop', '[data-help="transport.stop"]', null, true), item('play', '[data-help="transport.play"]', null, true),
        item('keys', '.keys-box, [data-help="transport.edit"], .recording-anchor', null, true),
        item('play-at', '.play-at', null, true, false, { built: false, width: { one: 96, four: 228 }, fourFrom: 1600, widthFrom: 'boards desktop-190 (366 to 461 px) and desktop-192 (421 to 649 px) [M: PNG pixels, 22 December 2026]' }),
        item('position', '.readout.position', null, true), item('tempo', '.readout.tempo, .simple-tempo', null, true),
        item('speed', '.readout.speed', null, true), item('octave-step', '.readout.octave, .readout.step, .readout.compact', null, true),
        item('chip', '.chip-button', null, true), item('channels', '.channels', null, true), item('meter', '.level', null, true),
        item('scroll', '.play-scroll', null, true, false, { built: false, width: null, widthFrom: 'layout.md 3 gives no place for Scroll yet' }),
        item('progress', '.play-progress', null, true, false, { built: false, width: null, widthFrom: 'no board draws the song progress bar' })
      ]
    }
  };

  // The rows whose overflow was measured at some size, with the size and the widths [M: survey, 22 December 2026].
  var SURVEY = {
    'pro-toolbar': 'overflows at 12 of 14 sizes (1693 px of items in 944 at 1280 x 720)',
    'simple-write-bar': 'overflows at 6 of 14 sizes (1596 in 967 at 1280 x 720); its part chips at 4 of 14 (706 in 125 at 960 x 540)',
    'simple-sound-families': 'overflows at 6 of 14 sizes (1975 in 640 at 960 x 540)',
    'simple-song-head': 'overflows at 3 of 14 sizes (964 in 960 at 960 x 540)',
    'pro-sound-chips': 'overflows at 10 of 14 sizes (541 in 275 at 1280 x 720)',
    'pro-arrange-head': 'overflows at 4 of 14 sizes (736 in 583 at 960 x 540)',
    'pro-notation-bar': 'overflows at 7 of 14 sizes (1029 in 944 at 1280 x 720)',
    'pro-export-tiles': 'overflows at 4 of 14 sizes (660 in 539 at 960 x 540)',
    'share-link-actions': 'overflows at 1 of 14 sizes (187 in 184 at 844 x 390)',
    'menu-bar': 'overflows at 1 of 14 sizes (1030 in 1024 at 1024 x 768)'
  };

  ui.FOLD_ORDERS = ORDERS;
  ui.FOLD_SURVEY = SURVEY;
})();
