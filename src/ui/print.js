// SPDX-License-Identifier: GPL-3.0-or-later
// Print and PDF (NOT-011, M4.10, docs/15-notation-and-tab.md section 6.1).
// The score is drawn again at the printable width in the Paper look (black on
// white, no channel colours, no selection or playhead), cut into one slice
// for each line of music so that no line is split across two pages, and put
// in a sheet that only the print stylesheet shows. The browser's own print
// window does the printing and the saving as PDF. Loaded on first use with
// the notation group.
//
//   App.ui.print.run(doc, store) -> a promise, kept when the print window
//     has been asked for (or at once when there is nothing to print)
//   App.ui.print.build(doc, store) -> the sheet, drawn and put in the page,
//     or null (used by run, and by the tests and the review pictures)
//
// Our own rules:
// - From Notation or Tab in Pro view, the score as that view shows it (its
//   staves, its tab staves); from anywhere else, the whole song's notation.
// - The sheet is taken out of the page when the print window closes.
// - A long score says "Getting the score ready to print..." while it is
//   drawn.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var SVG = 'http://www.w3.org/2000/svg';
  var SOURCE = 'print-source';

  var hex2 = App.core.small.hex2;

  // The score of the whole song: every staff that has notes, named as the
  // Notation view names them.
  function wholeSong(store) {
    var notation = App.notation;
    var t = ui.t;
    var song = store.state.song;
    var score = notation.buildScore(song, {});
    if (!score.ok) return null;
    return {
      score: score,
      opts: {
        staves: ui.printModel.staffIds(score, null),
        label: function (id) {
          var ch = notation.staffChannel(id);
          if (ch === null) return t('part.' + id);
          var s = notation.channelSound(song, ch);
          var sample = s === null ? null : App.core.instrumentOf(song, s);
          return sample && sample.name ? sample.name : t('tracker.channel', { ch: id });
        },
        measureLabel: function (mi) {
          var block = notation.measureBlock(song, score.rowsPerBar, mi);
          return block === null ? String(mi + 1) : t('notation.measure', { n: mi + 1, pattern: hex2(block) });
        },
        // The chord names as the Notation view shows them, guesses marked (help text AZ).
        chords: notation.chordSymbols(song, score, { guess: store.state.chordGuess !== false })
      }
    };
  }

  // What to draw: the open Notation or Tab view's own score and options in
  // Pro view, else the whole song.
  function setupFor(store) {
    var s = store.state;
    var views = ui.mainViews || {};
    var view = s.view === 'pro' && (s.displayMode === 'notation' || s.displayMode === 'tab') ? views[s.displayMode] : null;
    var own = view && view.printSetup ? view.printSetup() : null;
    return own && own.score && own.score.ok ? own : wholeSong(store);
  }

  function el(doc, ns, name, attrs) {
    var e = ns ? doc.createElementNS(ns, name) : doc.createElement(name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  function remove(node) { if (node && node.parentNode) node.parentNode.removeChild(node); }

  // Draws the score for paper and puts the sheet in the page (not shown on
  // screen). Returns { sheet, systems } or null when there is nothing.
  function build(doc, store, setup) {
    var model = ui.printModel;
    var song = store.state.song;
    var setupNow = setup || setupFor(store);
    if (!model.songHasNotes(song) || !setupNow) return null;
    Array.prototype.forEach.call(doc.querySelectorAll('.print-sheet'), remove);
    // The drawing needs a laid-out page to measure in: an off-screen box of
    // the printable width.
    var scratch = el(doc, null, 'div', { class: 'print-draw', 'aria-hidden': 'true' });
    scratch.style.width = model.PAGE_WIDTH + 'px';
    doc.body.appendChild(scratch);
    var drawing;
    try {
      drawing = App.notation.renderScore(scratch, setupNow.score, model.paperOptions(setupNow.opts));
    } finally {
      remove(scratch);
    }
    var svg = drawing.svg;
    var width = Number(svg.getAttribute('width')) || model.PAGE_WIDTH;
    var height = Number(svg.getAttribute('height')) || drawing.height;
    // The drawing's own content, in one group the slices all show.
    var group = el(doc, SVG, 'g', { id: SOURCE });
    while (svg.firstChild) group.appendChild(svg.firstChild);
    svg.appendChild(group);
    // The drawing library draws a few things (the line joining a line's
    // staves, ledger lines) in its own dark grey: on paper, black.
    Array.prototype.forEach.call(svg.querySelectorAll('[stroke="#444"], [fill="#444"]'), function (e) {
      if (e.getAttribute('stroke') === '#444') e.setAttribute('stroke', 'currentColor');
      if (e.getAttribute('fill') === '#444') e.setAttribute('fill', 'currentColor');
    });
    // What the drawing's root sets for all it holds (the font, the line
    // widths, the black); a slice that shows the group from outside needs
    // the same, as a shown copy inherits from where it stands.
    var inherited = {};
    ['font-family', 'font-size', 'font-weight', 'font-style', 'stroke-width', 'stroke-dasharray', 'fill', 'stroke'].forEach(function (a) {
      if (svg.hasAttribute(a)) inherited[a] = svg.getAttribute(a);
    });
    svg.setAttribute('class', 'print-source');
    svg.setAttribute('aria-hidden', 'true');
    svg.removeAttribute('style');

    var words = model.header(song, ui.t);
    var head = el(doc, null, 'header', { class: 'print-header' });
    var title = el(doc, null, 'h1', { class: 'print-title' });
    title.textContent = words.title;
    head.appendChild(title);
    if (words.by) {
      var by = el(doc, null, 'p', { class: 'print-by' });
      by.textContent = words.by;
      head.appendChild(by);
    }
    var sheet = el(doc, null, 'div', { class: 'print-sheet', role: 'presentation' });
    sheet.appendChild(head);
    var slices = model.slices({ systems: drawing.systems, systemHeight: drawing.systemHeight, height: height });
    slices.forEach(function (sl, i) {
      var line = el(doc, null, 'div', { class: 'print-system' });
      var pic = el(doc, SVG, 'svg', { viewBox: '0 ' + sl.y + ' ' + width + ' ' + sl.h, preserveAspectRatio: 'xMidYMin meet', 'aria-hidden': 'true', focusable: 'false' });
      Object.keys(inherited).forEach(function (a) { pic.setAttribute(a, inherited[a]); });
      pic.style.aspectRatio = width + ' / ' + sl.h;
      var use = el(doc, SVG, 'use', { href: '#' + SOURCE });
      pic.appendChild(use);
      line.appendChild(pic);
      // The first line stays with the header: no page ends between them.
      (i === 0 ? head : sheet).appendChild(line);
    });
    sheet.appendChild(svg);
    doc.body.appendChild(sheet);
    return { sheet: sheet, systems: slices.length };
  }

  // Kept when the fonts the drawing uses are loaded (or cannot be: the sheet
  // is then drawn in what there is).
  function fontsLoaded(doc) {
    var fonts = doc.fonts;
    if (!fonts || !fonts.load) return Promise.resolve();
    return Promise.all(ui.printModel.FONTS.map(function (f) { return fonts.load(f, 'A').catch(function () { return null; }); }))
      .then(function () { return fonts.ready; }).then(null, function () { return null; });
  }

  // Draws and asks for the print window. The sheet is taken out of the page
  // when the window closes.
  function run(doc, store) {
    var model = ui.printModel;
    var win = doc.defaultView;
    if (!model.songHasNotes(store.state.song)) return Promise.resolve(null);
    var setup = setupFor(store);
    if (!setup) return Promise.resolve(null);
    var long = model.isLong(setup.score);
    var say = ui.t('print.status.preparing');
    if (long) store.set({ notice: say });
    // One paint for the status line before the long drawing starts.
    var wait = long ? new Promise(function (go) { win.requestAnimationFrame(function () { win.setTimeout(go, 0); }); }) : Promise.resolve();
    return wait.then(function () { return fontsLoaded(doc); }).then(function () {
      var made = build(doc, store, setup);
      if (long && store.state.notice === say) store.set({ notice: null });
      if (!made) return null;
      var done = function () { win.removeEventListener('afterprint', done); remove(made.sheet); };
      win.addEventListener('afterprint', done);
      win.print();
      return made;
    });
  }

  // The Print / PDF button of the Notation and Tab toolbars. Switched off
  // for a song with no notes, with the reason in its hover card; sync()
  // follows the song.
  function button(doc, store) {
    var b = ui.h(doc, 'button', {
      class: 'segment notation-print', type: 'button', 'data-help': 'notation.print',
      on: { click: function () { if (b.getAttribute('aria-disabled') !== 'true') run(doc, store); } }
    }, [ui.h(doc, 'span', { text: ui.t('notation.print') })]);
    b.sync = function () {
      var off = !ui.printModel.songHasNotes(store.state.song);
      b.setAttribute('aria-disabled', String(off));
      b.setAttribute('data-help', off ? 'file.print.off' : 'notation.print');
    };
    b.sync();
    return b;
  }

  ui.print = { run: run, build: build, setupFor: setupFor, button: button };
})();
