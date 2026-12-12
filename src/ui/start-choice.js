// SPDX-License-Identifier: GPL-3.0-or-later
// The first-start choice "How do you like to work?" (UIX-026;
// docs/design/pro-grid.md section 9 point 1; boards desktop-55, tablet-39,
// tablet-40): three cards, the first chosen; Start opens the chosen way,
// Skip (and Escape) opens Simple view. Side by side on a wide screen, one
// under another upright (start-choice.css). Loaded on first use, once.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // root: the app's element. options: { touch (the words for a finger),
  // choose(way) with 'new', 'daw', 'trackers' or 'skip' }.
  function showStartChoice(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var ways = ui.workWays;
    var chosen = ways.FIRST;
    var cards = [];
    // The first tune's step count is the lesson's own (presets/lessons.js: the steps every Simple lesson shares).
    var lessonSteps = App.presets && App.presets.lessons && App.presets.lessons.steps ? App.presets.lessons.steps.length : 8;
    var answered = false;
    function answer(close, way) {
      if (answered) return;
      answered = true;
      close();
      options.choose(way);
    }
    function mark() {
      cards.forEach(function (c) {
        var on = c.way === chosen;
        c.el.setAttribute('aria-checked', String(on));
        c.el.tabIndex = on ? 0 : -1;
      });
    }
    function pick(way, focus) {
      chosen = way;
      mark();
      if (focus) cards[ways.WAYS.indexOf(way)].el.focus();
    }
    function card(way) {
      var base = 'start-choice.' + way;
      var points = t(base + (options.touch && ui.hasString(base + '.points.touch') ? '.points.touch' : '.points'), { n: lessonSteps }).split('|');
      var el = h(doc, 'button', {
        class: 'start-choice-card', type: 'button', role: 'radio', 'data-way': way, 'aria-checked': 'false',
        on: {
          click: function () { pick(way, false); },
          keydown: function (e) {
            var step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            var n = ways.WAYS.length;
            pick(ways.WAYS[(ways.WAYS.indexOf(way) + step + n) % n], true);
          }
        }
      }, [
        h(doc, 'span', { class: 'start-choice-title', text: t(base) }),
        h(doc, 'span', { class: 'start-choice-sub', text: t(base + '.sub') }),
        h(doc, 'ul', { class: 'start-choice-points' }, points.map(function (p) { return h(doc, 'li', { text: p }); }))
      ]);
      cards.push({ way: way, el: el });
      return el;
    }
    var shown = ui.openDialog(root, {
      name: t('start-choice.title'), cls: 'start-choice',
      escape: function (close) { answer(close, 'skip'); },
      build: function (close) {
        var group = h(doc, 'div', { class: 'start-choice-cards', role: 'radiogroup', 'aria-label': t('start-choice.title') }, ways.WAYS.map(card));
        mark();
        return [
          h(doc, 'p', { class: 'dialog-text start-choice-body', text: t('start-choice.body') }),
          group,
          h(doc, 'div', { class: 'dialog-buttons start-choice-foot' }, [
            h(doc, 'span', { class: 'start-choice-note', text: t('start-choice.skip.note') }),
            h(doc, 'button', { class: 'button', type: 'button', text: t('start-choice.skip'), on: { click: function () { answer(close, 'skip'); } } }),
            h(doc, 'button', { class: 'button primary', type: 'button', text: t('start-choice.start'), on: { click: function () { answer(close, chosen); } } })
          ])
        ];
      }
    });
    return shown;
  }

  ui.showStartChoice = showStartChoice;
})();
