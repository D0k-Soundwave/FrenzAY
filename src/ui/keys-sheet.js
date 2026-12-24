// SPDX-License-Identifier: GPL-3.0-or-later
// The keys sheet (docs/design/interaction.md 1.13): Help, Keys lists every key of the views on
// screen, the one the keys go to first, and every view's on request. A view's rows are, in order:
// its own keys, the shared layer's keys for what it answers to (interact.js caps: choose all, cut,
// copy, paste, duplicate, delete, let go, nudge, length, up and down, its item menu, zoom), then the
// keys every view has (play, undo, redo). A shared row whose key the view's own rows already give is
// left out. CAPS below is what each view answers to when it is not on screen; a test checks it
// against what the views register, so the sheet lists what the code binds.
//
// Words: the help text's (BM: help.keys.heading, help.keys.every; the commands' own words); rows
// with no words there are stand-ins (keys.does.* and keys.view.*), listed in the report.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // { keys: string id of the key text, does: string id of what it does }
  function row(keys, does) { return { keys: keys, does: does }; }

  // The tracker's and Classic's keys as the design lists them (pro-grid.md 3), then the keys the
  // interaction standard added there (1.4, 1.7) and the channel swap (EDT-023).
  var TRACKER = (function () {
    var out = [];
    for (var i = 1; i <= 30; i++) { var k = (i < 10 ? '0' : '') + i; out.push(row('menu.keys.' + k + '.keys', 'menu.keys.' + k + '.does')); }
    out.push(row('menu.key.edit.interpolate', 'edit.interpolate'));
    out.push(row('keys.key.swap', 'keys.does.swap'));
    return out;
  }());

  // Each view: its name on the sheet, what it answers to off screen, its own rows.
  var VIEWS = {
    'simple-roll': { name: 'write.roll', own: [row('keys.key.arrows', 'keys.does.cursor'), row('keys.key.pages', 'keys.does.roll.next-note')] },
    'drum-grid': { name: 'part.drums', own: [row('keys.key.drum.along', 'keys.does.drum.along'), row('keys.key.pages', 'keys.does.drum.across'), row('keys.key.up-down', 'keys.does.drum.loudness')] },
    'chord-row': { name: 'stage.chords', own: [] },
    'song-blocks': { name: 'simple.stage.song', own: [row('keys.key.alt-left-right', 'keys.does.song.move')] },
    'sounds': { name: 'simple.stage.sounds', own: [] },
    'tracker': { name: 'write.mode.tracker', own: TRACKER },
    'classic': { name: 'layout.classic', own: TRACKER },
    'pro-roll': { name: 'write.mode.roll', own: [] },
    'notation': { name: 'write.mode.notation', own: [
      row('keys.key.notation.letters', 'keys.does.notation.letter'), row('keys.key.notation.lengths', 'keys.does.notation.length'),
      row('keys.key.dot', 'keys.does.notation.dot'), row('keys.key.plus-minus', 'keys.does.notation.semitone'),
      row('keys.key.ctrl-up-down', 'keys.does.notation.octave'), row('keys.key.zero', 'keys.does.notation.rest'),
      row('keys.key.tie', 'keys.does.notation.tie'), row('keys.key.arrows', 'keys.does.cursor')] },
    'tab': { name: 'write.mode.tab', own: [
      row('keys.key.tab.frets', 'keys.does.tab.fret'), row('keys.key.tab.lengths', 'keys.does.notation.length'),
      row('keys.key.dot', 'keys.does.notation.dot'), row('keys.key.tab.slide', 'keys.does.tab.slide'),
      row('keys.key.up-down', 'keys.does.tab.string'), row('keys.key.left-right', 'keys.does.cursor'),
      row('keys.key.enter', 'keys.does.tab.next')] },
    'split': { name: 'write.mode.split', own: [] },
    'order-list': { name: 'project.song-order', own: [] },
    'timeline-tracks': { name: 'layout.timeline', own: [row('keys.key.pages', 'keys.does.timeline.next-clip')] },
    'timeline-roll': { name: 'keys.view.timeline-roll', own: [] },
    'arrange': { name: 'stage.arrange', own: [] },
    'project-lists': { name: 'project.instruments', own: [] },
    'project-arpeggios': { name: 'project.arpeggios', own: [] },
    'project-moves': { name: 'keys.view.moves', own: [] },
    'sound-editors': { name: 'stage.sound', own: [row('keys.key.arrows', 'keys.does.sound.step')] },
    'sound-lanes': { name: 'keys.view.lanes', own: [row('keys.key.arrows', 'keys.does.sound.step')] },
    'song-parts': { name: 'keys.view.song-parts', own: [] },
    'my-sounds': { name: 'keys.view.my-sounds', own: [] },
    'arp-steps': { name: 'keys.view.arp-steps', own: [] },
    'sfx-lanes': { name: 'keys.view.sfx-lanes', own: [] },
    'sfx-list': { name: 'keys.view.sfx-list', own: [] },
    'songs-list': { name: 'keys.view.songs-list', own: [] },
    'mixer': { name: 'menu.item.view.mixer', own: [] }
  };
  // What each view answers to from the shared layer (interact.js caps), for the sheet of a view
  // not on screen. Checked against the views as built (tests/e2e/keys-rules-responsive.spec.js).
  var CAPS = {
    'simple-roll': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu', 'zoom'],
    'drum-grid': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'pitch', 'menu'],
    'chord-row': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu'],
    'song-blocks': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu', 'zoom'],
    'sounds': ['selectAll', 'copy', 'paste', 'clear', 'menu'],
    'tracker': ['duplicate', 'menu', 'zoom'],
    'classic': ['duplicate', 'menu', 'zoom'],
    'pro-roll': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu', 'zoom'],
    'notation': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu', 'zoom'],
    'tab': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu', 'zoom'],
    'split': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu'],
    'order-list': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu'],
    'timeline-tracks': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu', 'zoom'],
    'timeline-roll': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'length', 'pitch', 'menu', 'zoom'],
    'arrange': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu', 'zoom'],
    'project-lists': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu'],
    'project-arpeggios': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu'],
    'project-moves': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu'],
    'sound-editors': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'pitch', 'menu', 'zoom'],
    'sound-lanes': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'pitch', 'menu', 'zoom'],
    'song-parts': ['selectAll', 'copy', 'cut', 'paste', 'remove', 'clear', 'menu'],
    'my-sounds': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'menu'],
    'arp-steps': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'menu'],
    'sfx-lanes': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'menu'],
    'sfx-list': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu'],
    'songs-list': ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'nudge', 'menu'],
    'mixer': []
  };
  var ORDER = Object.keys(VIEWS);

  // The shared layer's rows for what a view answers to. axis: 'x' or 'y'; tracker: its keys.
  function sharedRows(caps, o) {
    var has = function (c) { return caps.indexOf(c) !== -1; };
    var y = o && o.axis === 'y', tracker = !!(o && o.tracker);
    var out = [];
    if (has('selectAll')) out.push(row('menu.key.edit.select-all', 'menu.item.edit.select-all'));
    if (has('cut')) out.push(row('menu.key.edit.cut', 'menu.item.edit.cut'));
    if (has('copy')) out.push(row('menu.key.edit.copy', 'menu.item.edit.copy'));
    if (has('paste')) out.push(row('menu.key.edit.paste', 'menu.item.edit.paste'));
    if (has('duplicate')) out.push(row('menu.key.edit.duplicate', 'edit.duplicate'));
    if (has('remove')) out.push(row(tracker ? 'menu.key.edit.clear' : 'keys.key.remove', 'touch.delete'));
    if (has('clear')) out.push(row('menu.key.play.stop', 'keys.does.clear'));
    if (has('nudge') && !tracker) out.push(row(y ? 'keys.key.up-down' : 'keys.key.left-right', 'keys.does.nudge'));
    if (has('length') && !tracker) out.push(row(y ? 'keys.key.shift-up-down' : 'keys.key.shift-left-right', 'keys.does.length'));
    if (has('pitch')) out.push(row(tracker ? 'keys.key.ctrl-up-down' : (y ? 'keys.key.left-right' : 'keys.key.up-down'), 'keys.does.pitch'));
    if (has('menu')) out.push(row('keys.key.menu', 'keys.does.menu'));
    if (has('zoom')) {
      out.push(row('menu.key.view.fit', 'view.fit'));
      out.push(row('keys.key.wheel', 'keys.does.zoom'));
      out.push(row('keys.key.shift-wheel', 'keys.does.scroll'));
    }
    return out;
  }
  // The keys every view has (the Keys choice and the keyboard dock too, UIX-042).
  var EVERY = [row('menu.key.play.play', 'menu.item.play.play'), row('menu.key.edit.undo', 'menu.item.edit.undo'), row('menu.key.edit.redo', 'menu.item.edit.redo'), row('keys.key.keys-cycle', 'keys.action.keys-cycle'), row('keys.key.keyboard-show', 'keys.action.keyboard-show')];

  // The first key of a row's key text ("Ctrl+C, Ctrl+X" -> "Ctrl+C").
  function firstKey(text) { return String(text).split(/,\s*/)[0]; }

  // A view's rows: { keys, does } as text. caps: what it answers to (live where it is on screen).
  function rowsFor(name, caps) {
    var t = ui.t;
    var v = VIEWS[name] || { own: [] };
    var reg = ui.interact && ui.interact.view ? ui.interact.view(name) : null;
    var o = { axis: reg ? reg.axis : (name === 'order-list' || name.indexOf('project-') === 0 ? 'y' : 'x'), tracker: reg ? !!reg.tracker : (name === 'tracker' || name === 'classic') };
    var own = v.own.map(function (r) { return { keys: t(r.keys), does: t(r.does) }; });
    var given = own.map(function (r) { return r.keys; }).join(', ').split(/,\s*/);
    var more = sharedRows(caps || CAPS[name] || [], o).concat(EVERY).map(function (r) { return { keys: t(r.keys), does: t(r.does) }; })
      .filter(function (r) { return given.indexOf(firstKey(r.keys)) === -1; });
    return own.concat(more);
  }
  // What a view answers to: live where it is registered, else the list above.
  function capsOf(name) {
    var live = ui.interact && ui.interact.view && ui.interact.view(name) ? ui.interact.caps(name) : null;
    return live || CAPS[name] || [];
  }
  // The views whose keys the sheet shows first: those on screen, the one the keys go to first.
  function onScreen(doc) {
    var list = ui.interact && ui.interact.onScreen ? ui.interact.onScreen(doc) : [];
    return list.filter(function (n) { return !!VIEWS[n]; });
  }

  // The sheet's body: a heading "Keys for {view}" and a table for each view.
  function sections(doc, names) {
    var h = ui.h, t = ui.t;
    return names.map(function (n) {
      var rows = rowsFor(n, capsOf(n));
      return h(doc, 'section', { class: 'keys-view', 'data-keys-view': n }, [
        h(doc, 'h3', { class: 'keys-heading', text: t('help.keys.heading', { view: t(VIEWS[n].name) }) }),
        h(doc, 'table', { class: 'keys-table' }, [h(doc, 'tbody', {}, rows.map(function (r) {
          return h(doc, 'tr', { class: 'keys-row' }, [
            h(doc, 'th', { scope: 'row', class: 'keys-keys', text: r.keys }),
            h(doc, 'td', { class: 'keys-does', text: r.does })
          ]);
        }))])
      ]);
    });
  }

  ui.keysSheet = { VIEWS: VIEWS, CAPS: CAPS, ORDER: ORDER, EVERY: EVERY, sharedRows: sharedRows, rowsFor: rowsFor, capsOf: capsOf, onScreen: onScreen, sections: sections };
})();
