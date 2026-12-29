// SPDX-License-Identifier: GPL-3.0-or-later
// The written priority order of every row of controls that can run out of width (UIX-039; docs/design/layout.md
// section 3; boards desktop-190 to 193). Data only: src/ui/fold-row.js reads it.
//
//   App.ui.FOLD_ORDERS: { <row id>: { row, source, built, levels, items } }
//     row: the selector of the row's element
//     source: 'layout.md 3' (the design note gives the order) or 'proposed' (read from the row's visual order,
//       last item first, only for rows that overflow at some of the 14 window sizes of layout.md 8.1)
//     built: true when src/ui/fold-row.js folds the row today (engine: false: the row needs no More, its own layout
//       fits it at every size; `how` says how); false is a "not built yet" entry (a later job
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
    // already live in that menu. Last of all, where even then the bar cannot fit on one line (Loop on, with Done, at
    // 1024 px), the Backing button leaves into that menu too, so nothing passes the edge (layout.md 3.1) and the roll
    // keeps its rows; board tablet-42 draws no Backing in the bar [draft order, for the design side to confirm].
    'simple-write-bar-tablet': {
      row: '.write-bar', source: 'layout.md 6', built: true, levels: ['editing', 'letter', 'dot'],
      items: [
        item('block', '[data-fold~="block"]', null, true), item('chips', '[data-fold~="chips"]', null, true),
        item('backing', '[data-fold~="backing"]', null),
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
    // Not built yet, and a ruling is asked: on a tablet and a phone the families are one scrolling strip of chips by
    // the boards (a scroll area, which layout.md 8.2 allows); on a desktop they are a list down the side and never
    // overflow. Folding the chips into More would change what the boards draw.
    'simple-sound-families': {
      row: '.sound-families', source: 'proposed', built: false, levels: [],
      items: [item('make', '.make-open', null, true), item('families', '.family-list > .sound-family', null)]
    },
    // The heading, then Summary; Choose; zoom; Add block; Copy block; Songs. The heading never leaves; the
    // summary shortens with an ellipsis before it leaves, so it goes last of those that leave.
    'simple-song-head': {
      row: '.song-head', source: 'proposed', built: true, levels: [],
      items: [
        item('heading', '[data-fold~="heading"]', null, true), item('summary', '[data-fold~="summary"]', null),
        item('choose', '[data-fold~="choose"]', null), item('zoom', '[data-fold~="zoom"]', 'fold.zoom'),
        item('add', '[data-fold~="add"]', null), item('copy', '[data-fold~="copy"]', null), item('songs', '[data-fold~="songs"]', null),
        item('zoom-choice', '[data-fold~="zoom"] .ia-zoom-choice', 'fold.zoom', false, true),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // The Sound stage's "Start from" presets, in the order they are drawn; the last chip leaves first. Their section
    // in More has the row's own words as its heading.
    'pro-sound-chips': {
      row: '.studio-chips', source: 'proposed', built: true, levels: [],
      items: [item('label', '[data-fold~="label"]', null, true)].concat(
        ['pluck', 'buzzBass', 'kick', 'snare', 'hat', 'tom', 'clap', 'flute', 'pad'].map(function (id) { return item('chip-' + id, '[data-fold~="chip-' + id + '"]', 'sound.start-from'); }),
        [item('more', '[data-fold~="more"]', null, true)])
    },
    // Arrange's head: the title stays; Add section, Duplicate, Give room, Choose, zoom (the last leaves first).
    'pro-arrange-head': {
      row: '.lanes-head', source: 'proposed', built: true, levels: [],
      items: [
        item('title', '[data-fold~="title"]', null, true), item('add-section', '[data-fold~="add-section"]', null),
        item('duplicate', '[data-fold~="duplicate"]', null), item('give-room', '[data-fold~="give-room"]', null),
        item('choose', '[data-fold~="choose"]', null), item('zoom', '[data-fold~="zoom"]', 'fold.zoom'),
        item('zoom-choice', '[data-fold~="zoom"] .ia-zoom-choice', 'fold.zoom', false, true),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // The notation bar: the entry (lengths, rest, tie...) stays; Choose, Follow, Print, then the timing readout leaves first.
    'pro-notation-bar': {
      row: '.notation-bar:not(.tab-bar)', source: 'proposed', built: true, levels: [],
      items: [
        item('entry', '[data-fold~="entry"]', null, true), item('zoom', '[data-fold~="zoom"]', 'fold.zoom'), item('choose', '[data-fold~="choose"]', null),
        item('follow', '[data-fold~="follow"]', null), item('print', '[data-fold~="print"]', null),
        item('timing', '[data-fold~="timing"]', null), item('zoom-choice', '[data-fold~="zoom"] .ia-zoom-choice', 'fold.zoom', false, true),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // The tab bar (the notation bar's twin in the Tab display): lengths and the Show choice stay; the fretboard
    // button, Choose, Print, the hint line, then the timing readout leave, the last first.
    'pro-tab-bar': {
      row: '.notation-bar.tab-bar', source: 'proposed', built: true, levels: [],
      items: [
        item('lengths', '[data-fold~="lengths"]', null, true), item('show', '[data-fold~="show"]', null),
        item('zoom', '[data-fold~="zoom"]', 'fold.zoom'), item('board', '[data-fold~="board"]', null), item('choose', '[data-fold~="choose"]', null),
        item('print', '[data-fold~="print"]', null), item('hint', '[data-fold~="hint"]', null),
        item('timing', '[data-fold~="timing"]', null), item('zoom-choice', '[data-fold~="zoom"] .ia-zoom-choice', 'fold.zoom', false, true),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // Rows that are fixed by their own layout and need no More (engine: false): the survey's overflow came from a
    // cell that did not give way. The tiles are a grid with as many columns as fit (a cell is at least 200 px, then
    // fewer columns); the Share link's two buttons wrap their words in their card. Tested at the 14 sizes
    // (tests/e2e/row-fold.spec.js): nothing past the edge.
    'pro-export-tiles': {
      row: '.export-files', source: 'proposed', built: true, engine: false, how: 'a grid of as many columns as fit', levels: [],
      items: [item('tiles', '.tile', null, true)]
    },
    'share-link-actions': {
      row: '.share-link-actions', source: 'proposed', built: true, engine: false, how: 'the buttons wrap their words', levels: [],
      items: [item('actions', 'button', null, true)]
    },
    // The menu bar overflowed at one size in the survey (1030 px in 1024); measured again after the play bar's
    // work no size overflows (the song title shortens with an ellipsis, the play bar's own levels act first), so it
    // needs no More [M: 14 sizes, Simple and Pro, a long title, 22 December 2026]; the test holds it.
    'menu-bar': {
      row: '.menubar', source: 'proposed', built: true, engine: false, how: 'the song title shortens with an ellipsis', levels: [],
      items: [
        item('project', '.top-button', null, true), item('logo', '.app-name', null, true), item('menus', '.menus', null, true),
        // Pro's Play at (UIX-044) sits in the menu row beside the search (board desktop-215b), not built yet: the title
        // shortens to give it room when it comes, so no room is held from the play bar.
        item('play-at', '.play-at', null, true, false, { built: false, view: 'pro', width: { one: 96, four: 228 }, fourFrom: 1600, widthFrom: 'boards desktop-190 (366 to 461 px) and desktop-192 (421 to 649 px) [M: PNG pixels, 22 December 2026]; place: board desktop-215b' }),
        item('search', '.search', null), item('title', '.song-title', null), item('saved', '.keeping', null)
      ]
    },
    // The play bar (layout.md 3, the transport paragraph). Play, Stop and Keys stay longest, then Position and Tempo.
    // As space runs short the `levels` apply first, in this order, each a class on the row (src/ui/frame.css): the
    // level meter hides, Octave and Step share one box, the chip box shows its short name, the channels meter hides
    // (both meters stay in the mixer), the word "Keys" inside its box hides, the Speed readout drops its rate in Hz
    // (still in its hover help); last, the boxes close up (smaller gaps and padding, no touch target below 44 px).
    // Then, where a Text size still needs room (ruling of 22 December 2026: every size on every screen), items leave
    // into the bar's More from the end of the order: the chip box, Octave and Step, Speed, redo, undo, Follow, Loop,
    // Tempo and Position, in that order [A: the order after the written levels is read from the board's left-to-
    // right groups, play controls kept longest; the design side may reorder it]. The song title (the menu bar)
    // shortens with an ellipsis and shows in full on hover. Items with built: false are not built yet: Scroll and the
    // song progress bar are a later job's (they change playback); the progress bar is drawn (boards desktop-175 and
    // desktop-188) as its own strip under the bar. Pro's Play at is in the menu row beside the search
    // (board desktop-215b; its entry is in 'menu-bar'), so this bar holds no room for it; Simple's sits in its play
    // bar right of Metronome (board desktop-202) and holds its room there (`width`, in CSS px, { one, four }: its one
    // button, and its four choices from `fourFrom` px of window) so the later job adds it by data.
    'play-bar': {
      row: '.transport', source: 'layout.md 3', built: true,
      levels: ['meter', 'octave-step', 'chip-name', 'channels', 'keys-word', 'speed-hz', 'close'],
      items: [
        item('stop', '[data-help="transport.stop"]', null, true), item('play', '[data-help="transport.play"]', null, true),
        item('keys', '.keys-box', null, true),
        item('position', '.readout.position', null), item('tempo', '.readout.tempo', null),
        item('loop', '[data-fold~="loop"]', null), item('follow', '[data-fold~="follow"]', null),
        item('undo', '[data-fold~="undo"]', null), item('redo', '[data-fold~="redo"]', null),
        item('speed', '.readout.speed', null), item('octave-step', '.readout.octave, .readout.step, .readout.compact', null),
        item('chip', '.chip-button', null), item('channels', '.channels', null, true), item('meter', '.level', null, true),
        item('scroll', '.play-scroll', null, true, false, { built: false, width: null, widthFrom: 'layout.md 3 gives no place for Scroll yet' }),
        item('progress', '.play-progress', null, true, false, { built: false, width: null, widthFrom: 'boards desktop-175 (Pro) and desktop-188 (Simple) draw it as a full-width strip under the play bar, so it takes no room in this row' }),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // Simple's play bar (board desktop-191; layout.md 3; no second line). The same row as Pro's, with Simple's own
    // items. First the play bar's levels that Simple holds, in their written order: the word "Keys" in its box hides,
    // then the gaps close up. Then items leave into the bar's More from the end of the order: Made for first (it is
    // also in Share), then Metronome, Key, redo, undo, Loop, Tempo and Where [A: read from board desktop-191's
    // right-to-left order, play controls kept longest]. Play at sits right of Metronome (layout.md 3), not built yet.
    'play-bar-simple': {
      row: '.transport', source: 'layout.md 3', built: true,
      levels: ['keys-word', 'close'],
      items: [
        item('stop', '[data-help="transport.stop"]', null, true), item('play', '[data-help="transport.play"]', null, true),
        item('keys', '.keys-box', null, true),
        item('play-at', '.play-at', null, true, false, { built: false, width: { one: 96, four: 228 }, fourFrom: 1600, widthFrom: 'boards desktop-190 (366 to 461 px) and desktop-192 (421 to 649 px) [M: PNG pixels, 22 December 2026]' }),
        item('position', '.simple-where', null), item('tempo', '.simple-tempo', null),
        item('loop', '[data-fold~="loop"]', null), item('undo', '[data-fold~="undo"]', null), item('redo', '[data-fold~="redo"]', null),
        item('key', '.simple-key', null), item('metronome', '.metronome', null),
        item('made-for', '.simple-made-for', null),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // A tablet's Simple play bar (ruling of 22 December 2026): Undo and Redo stay on the bar (anything of real value to
    // a beginner is never hidden in Simple). Where leaves first, then Tempo, then Key, into the tablet's own More;
    // Repeat, Metronome and Made for live in that More already. If the bar still cannot fit, the top bar takes a
    // second line (tablet.css, data-play-fits), nothing cut off.
    'play-bar-simple-tablet': {
      row: '.transport', source: 'layout.md 3', built: true,
      levels: ['keys-word', 'close'],
      items: [
        item('stop', '[data-help="transport.stop"]', null, true), item('play', '[data-help="transport.play"]', null, true),
        item('keys', '.keys-box', null, true),
        item('play-at', '.play-at', null, true, false, { built: false, width: { one: 96, four: 228 }, fourFrom: 1600, widthFrom: 'boards desktop-190 (366 to 461 px) and desktop-192 (421 to 649 px) [M: PNG pixels, 22 December 2026]' }),
        item('undo', '[data-fold~="undo"]', null, true), item('redo', '[data-fold~="redo"]', null, true),
        item('loop', '[data-fold~="loop"]', null), item('metronome', '.metronome', null), item('made-for', '.simple-made-for', null),
        item('key', '.simple-key', null), item('tempo', '.simple-tempo', null), item('position', '.simple-where', null),
        item('more', '[data-fold~="more"]', null, true)
      ]
    },
    // A phone's play controls share its top bar (layout.md 10.3): Undo, Stop, Play and the Keys button, all kept.
    // Held sideways in Pro, at a large Text size, they and the display chips cannot share one line: the bar then takes
    // a second line, the display chips under the rest, nothing cut off (ruling of 22 December 2026; phone.css). The
    // row fits the top bar's width; nothing leaves into a More.
    'play-bar-phone': {
      row: '.transport', source: 'layout.md 3', built: true, levels: [],
      items: [
        item('undo', '[data-fold~="undo"]', null, true),
        item('stop', '[data-help="transport.stop"]', null, true), item('play', '[data-help="transport.play"]', null, true),
        item('keys', '.keys-box', null, true)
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
