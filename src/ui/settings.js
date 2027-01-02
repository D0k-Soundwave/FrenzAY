// SPDX-License-Identifier: GPL-3.0-or-later
// Settings, drawn as board desktop-32-settings-files.png: a dialog with
// the seven sections on the left and the one chosen on the right. Files
// holds the files to export for each machine, Made
// for and Ask where to save (help text AG, import-export.md 3.1); Saving
// holds whether My sounds is kept in this browser (my-sounds.md 2); the
// other sections have nothing to set yet. Every change is kept at once.
// The workings are in settings-model.js.
//
// Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // options: {
  //   value:   what is kept now (settingsModel.clean is applied)
  //   change:  function (value), told of every change, to keep it
  //   section: the section to open on (default 'files')
  //   mySounds: { value: 'yes', 'no' or null, change(choice) } for Saving
  //   keys:    { value: the changed Pro keys (key-bindings.js), change(map) } for Keyboard
  // }
  function showSettings(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var model = ui.settingsModel;
    var value = model.clean(options.value);
    var theme = options.theme || null;
    var section = options.section || 'files';
    var pane, navButtons = {};
    // On a phone the sections are drawn inside a page of the app (options.into, options.parts: [section, pieces] pairs);
    // `only` then names the pieces of the section drawn now, and an empty list is the whole section.
    var only = null;
    function want(name) { return !only || only.indexOf(name) !== -1; }

    function keep(next) {
      value = next;
      if (options.change) options.change(value);
      draw();
    }

    // A setting: its name and what it does on the left, its control on the right.
    function row(nameId, helpId, control, extra, dataHelp) {
      return h(doc, 'div', { class: 'settings-row', 'data-help': dataHelp || nameId }, [
        h(doc, 'div', { class: 'settings-what' }, [
          h(doc, 'div', { class: 'settings-name', text: t(nameId).split(' · ')[0] }),
          helpId ? h(doc, 'p', { class: 'settings-help', text: t(helpId) }) : null
        ]),
        h(doc, 'div', { class: 'settings-control' }, [control].concat(extra || []))
      ]);
    }
    function choices(nameId, list, current, pick) {
      return h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t(nameId).split(' · ')[0] }, list.map(function (c) {
        return h(doc, 'button', {
          class: 'segment', type: 'button', role: 'radio', 'aria-checked': String(c.id === current), text: c.name,
          on: { click: function () { pick(c.id); } }
        });
      }));
    }
    function named(nameId, ids) {
      var n = model.names(nameId);
      return ids.map(function (id, i) { return { id: id, name: n[i] || id }; });
    }

    function filesSection() {
      var grid = h(doc, 'div', { class: 'settings-files' }, model.fileRows().map(function (r) {
        return h(doc, 'div', { class: 'settings-files-row', role: 'group', 'aria-label': r.name }, [
          h(doc, 'span', { class: 'settings-machine', text: r.name })
        ].concat(r.files.map(function (f) {
          var id = 'settings-file-' + r.id + '-' + f;
          var box = h(doc, 'input', { type: 'checkbox', id: id, class: 'settings-check',
            on: { change: function () { keep(model.toggle(value, r.id, f, box.checked)); } } });
          box.checked = value.files[r.id].indexOf(f) !== -1;
          return h(doc, 'label', { class: 'settings-file', for: id }, [box, h(doc, 'span', { text: model.fileLabel(f) })]);
        })));
      }));
      var files = !want('files') ? null : row('settings.default-files', 'settings.default-files-help', grid);
      // Its ticks are wider than a control beside a label: they go under the label (the Files row at 1366 x 768).
      if (files) files.classList.add('settings-row-wide');
      var made = !want('made') ? null : row('settings.made-for', 'settings.made-for-help',
        choices('settings.made-for', model.madeForChoices(), value.madeFor, function (v) { keep(model.set(value, { madeFor: v })); }));
      var ask = !want('ask') ? null : row('settings.ask-where', 'settings.ask-where-help',
        choices('settings.ask-where', named('settings.ask-where', model.ASK), value.askWhere, function (v) { keep(model.set(value, { askWhere: v })); }));
      // The biggest tune for a game (UIX-035): the Fits in my game meter's guide; the meter never blocks anything.
      var game = null;
      if (options.game && want('game')) {
        var field = h(doc, 'input', { class: 'field settings-game-kb value-field', type: 'number', min: '1', max: '48', step: '1', inputmode: 'numeric', 'aria-label': t('settings.game'),
          on: { change: function () {
            var n = Math.round(Number(field.value));
            if (!(n >= 1 && n <= 48)) { field.value = String(options.game.value); return; }
            options.game.value = n;
            options.game.change(n);
            field.value = String(n);
          } } });
        field.value = String(options.game.value);
        game = row('settings.game', 'settings.game.help', h(doc, 'span', { class: 'settings-game-box' }, [field, h(doc, 'span', { text: t('settings.game.unit') })]));
      }
      return only ? [files, made, ask, game] : [h(doc, 'h3', { class: 'settings-title', text: t('settings.files') }), files, made, ask, game,
        h(doc, 'p', { class: 'settings-kept', text: t('settings.kept') })];
    }

    // Look: the colours, in force at once and kept for the next visit.
    function lookSection() {
      var current = model.cleanTheme(theme.value);
      var colours = !want('theme') ? null : row('look.theme', 'look.theme-help',
        choices('look.theme', model.themeChoices(), current, function (v) { theme.value = v; theme.change(v); draw(); }));
      // Note names and Numbers in (board desktop-208, moved from the View menu): the Pro grid's and the notes'
      // names, in force at once. The words, choices and hover rows are the menu items' own.
      var look = function (id, key, on) {
        return on && want(key) ? row('menu.item.' + id, null, choices('menu.item.' + id, ui.LOOK_CHOICES[id].map(function (c) { return { id: c[0], name: t(c[1]) }; }), on.value,
          function (v) { on.value = v; on.change(v); draw(); }), null, id) : null;
      };
      var noteNames = look('view.note-names', 'names', options.noteNames);
      var radix = look('view.radix', 'radix', options.radix);
      // Text size (UIX-043, board desktop-195): in force at once over the whole app, the Settings window with it; no
      // Apply. All five sizes on every screen (ruling of 22 December 2026): the rows fold further into More where a
      // size needs it, so nothing is dropped. Under it, the size it gives now (Automatic's own growth on a large
      // window) and a line of text and a grid cell at that size.
      var text = null;
      if (options.textSize && ui.TEXT_SIZES && want('text')) {
        var win = doc.defaultView;
        var stored = ui.TEXT_SIZES.some(function (x) { return x.id === options.textSize.value; }) ? options.textSize.value : ui.TEXT_SIZE_DEFAULT;
        var drawn = ui.appScale(stored, win ? win.innerWidth : 0, win ? win.innerHeight : 0);
        var sizeIds = ui.TEXT_SIZES.map(function (x) { return x.id; });
        var sizeName = named('settings.text-size', sizeIds)[sizeIds.indexOf(stored)].name;
        var percent = Math.round(drawn * 100);
        text = row('settings.text-size', 'settings.text-size.help',
          choices('settings.text-size', named('settings.text-size', sizeIds), stored,
            function (v) { options.textSize.value = v; options.textSize.change(v); draw(); }),
          [h(doc, 'p', { class: 'settings-text-preview' }, [
            h(doc, 'span', { class: 'settings-text-sample', text: t('settings.text-size.preview', { size: sizeName, n: percent }) }),
            h(doc, 'span', { class: 'settings-text-cell', text: t('settings.text-size.cell') })
          ]), h(doc, 'p', { class: 'settings-note', text: t('settings.text-size.kept') })]);
      }
      var buzz = options.envPeriod && want('buzz') ? row('settings.env-period', 'settings.env-period.help',
        choices('settings.env-period', named('settings.env-period', ['note', 'hex']), options.envPeriod.value,
          function (v) { options.envPeriod.value = v; options.envPeriod.change(v); draw(); })) : null;
      // How you like to work (UIX-026): the first-start choice again, in force at once.
      var way = options.workWay && ui.workWays && want('way') ? row('settings.work-way', 'settings.work-way.help',
        choices('settings.work-way', ui.workWays.WAYS.map(function (id) { return { id: id, name: t('start-choice.' + id + '.sub') }; }), options.workWay.value,
          function (v) { options.workWay.value = v; options.workWay.change(v); draw(); })) : null;
      // Which time leads in each view, seconds or bars (UIX-030): the View menu starts from these.
      var timeNow = options.time && want('time') ? ui.timeModel.cleanDefaults(options.time.value) : null;
      var timeRows = [];
      if (timeNow) {
        var pair = function (view) {
          return choices('settings.time.' + view, [{ id: 'seconds', name: t('settings.time.seconds') }, { id: 'bars', name: t('settings.time.bars') }], timeNow[view], function (v) {
            var next = { simple: timeNow.simple, pro: timeNow.pro };
            next[view] = v;
            options.time.value = next;
            options.time.change(next);
            draw();
          });
        };
        timeRows = [row('settings.time.simple', 'settings.time.help', pair('simple')), row('settings.time.pro', null, pair('pro'))];
      }
      // How strongly background items are drawn (UIX-030).
      var level = null;
      if (options.background && want('background')) {
        var now = ui.timeModel.cleanLevel(options.background.value);
        var v0 = function () { return now; };
        var out = h(doc, 'span', { class: 'settings-level-value', text: t('settings.background.value', { n: now }) });
        var slider = h(doc, 'input', { class: 'settings-level', type: 'range', min: String(ui.timeModel.LEVEL_MIN), max: String(ui.timeModel.LEVEL_MAX), step: '5', value: String(now),
          'aria-label': t('settings.background'), on: { input: function () {
            var v = ui.timeModel.cleanLevel(Number(slider.value));
            options.background.value = v;
            options.background.change(v);
            out.textContent = t('settings.background.value', { n: v });
          } } });
        // A live preview: a note of the part on screen beside one of a background part, drawn at the level (and the
        // rest of the app follows at once, as --bg-items is set on the root).
        var preview = h(doc, 'span', { class: 'settings-level-preview', 'aria-hidden': 'true' }, [
          h(doc, 'span', { class: 'settings-level-note this', text: t('settings.background.this') }),
          h(doc, 'span', { class: 'settings-level-note other', text: t('settings.background.other') })
        ]);
        preview.lastChild.style.opacity = String(v0() / 100);
        slider.addEventListener('input', function () { preview.lastChild.style.opacity = String(ui.timeModel.cleanLevel(Number(slider.value)) / 100); });
        level = row('settings.background', 'settings.background.help', h(doc, 'span', { class: 'settings-level-box' }, [slider, out, preview]));
      }
      // The hover text size (board desktop-195): the one stored value Help also shows (UIX-016).
      var hoverText = options.hover && want('hover-size') ? row('settings.hover-size', 'settings.hover-size.help', hoverSizes('settings.hover-size'),
        [h(doc, 'p', { class: 'settings-note', text: t('settings.hover-size.also') })]) : null;
      // Hear things as I place and change them (interaction.md 1.9).
      var hearOn = options.hear ? !!options.hear.value : false;
      var hear = options.hear && want('hear') ? row('hear.setting', null, h(doc, 'button', {
        class: 'switch settings-switch', type: 'button', role: 'switch', 'aria-checked': String(hearOn), 'aria-label': t('hear.setting'),
        on: { click: function () { options.hear.value = !hearOn; options.hear.change(!hearOn); draw(); } }
      }, [h(doc, 'span', { class: 'switch-knob', 'aria-hidden': 'true' })])) : null;
      // Remember my choice on the front page (UIX-046): the same tick and setting as on the front page itself.
      var front = null;
      if (options.front && want('front')) {
        var frontBox = h(doc, 'input', { type: 'checkbox', id: 'settings-front-remember', class: 'settings-check', 'aria-label': t('settings.front.remember'),
          on: { change: function () { options.front.value = frontBox.checked; options.front.change(frontBox.checked); } } });
        frontBox.checked = options.front.value === true;
        front = row('settings.front.remember', null, frontBox);
      }
      // Reset panel sizes (layout.md section 5): the sizes kept for this kind of screen go back to their first ones.
      var reset = null;
      if (options.panelSizes && want('panels')) {
        var resetButton = h(doc, 'button', { class: 'button settings-panel-reset', type: 'button', text: t('settings.panel-reset.button'),
          on: { click: function () { options.panelSizes.reset(); } } });
        reset = row('settings.panel-reset', 'settings.panel-reset.help', resetButton);
      }
      return only ? [way, front, hear, colours, noteNames, radix, text, hoverText].concat(timeRows, [level], [buzz, reset]) : [h(doc, 'h3', { class: 'settings-title', text: t('settings.section.look') }), way, front, hear, colours, noteNames, radix, text, hoverText].concat(timeRows, [level], [buzz, reset,
        h(doc, 'p', { class: 'settings-kept', text: t('settings.kept') })]);
    }

    // The hover text size's choices, 11, 12, 14 and 16 px at Normal: one stored value, the same control in Look and in
    // Help (UIX-016, boards desktop-195 and desktop-204).
    function hoverSizes(nameId) {
      var hv = options.hover;
      return h(doc, 'span', { class: 'settings-hover-size' }, [
        choices(nameId, ui.HOVER.SIZES.map(function (n) { return { id: n, name: String(n) }; }), hv.size, function (v) {
          hv.size = v; hv.change({ hoverSize: v }); draw();
        }),
        h(doc, 'span', { class: 'settings-unit', text: t('settings.hover-size.unit') })
      ]);
    }
    // Help: the hover help choices (UIX-016, board desktop-204), each in force at once and kept on this device.
    function helpSection() {
      var hv = options.hover;
      var mode = row('settings.hover-mode', null, choices('settings.hover-mode', named('settings.hover-mode', ui.HOVER.MODES), hv.mode, function (v) {
        hv.mode = v; hv.change({ hoverMode: v }); draw();
      }));
      // Pause: how long the pointer rests before the card opens, 1 to 10 whole seconds (D0k, 20 December 2026).
      var pause = null;
      if (options.hoverWait) {
        var wait = typeof options.hoverWait.value === 'number' ? options.hoverWait.value : 3;
        var waitSaid = h(doc, 'span', { class: 'settings-hover-value', text: t('settings.hover-wait.value', { n: wait }) });
        var waitSlider = h(doc, 'input', { class: 'settings-hover', type: 'range', min: '1', max: '10', step: '1', value: String(wait),
          'aria-label': t('settings.hover-wait'), on: { input: function () {
            var v = Math.min(10, Math.max(1, Math.round(Number(waitSlider.value))));
            options.hoverWait.value = v;
            options.hoverWait.change(v);
            waitSaid.textContent = t('settings.hover-wait.value', { n: v });
          } } });
        pause = row('settings.hover-pause', null, h(doc, 'span', { class: 'settings-level-box' }, [waitSlider, waitSaid]));
      }
      var card = row('settings.hover-card', null, choices('settings.hover-card', named('settings.hover-card', ui.HOVER.CARDS), hv.card, function (v) {
        hv.card = v; hv.change({ hoverCard: v }); draw();
      }));
      var size = row('settings.hover-size.short', null, hoverSizes('settings.hover-size.short'));
      return [h(doc, 'h3', { class: 'settings-title', text: t('settings.section.help') }), mode, pause, card, size,
        h(doc, 'p', { class: 'settings-help', text: t('settings.help.note') }),
        h(doc, 'p', { class: 'settings-kept', text: t('settings.kept') })];
    }

    // Saving: My sounds kept in this browser, or only for this visit.
    function savingSection() {
      var on = options.mySounds.value === 'yes';
      var sw = h(doc, 'button', {
        class: 'switch settings-switch', type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': t('settings.my-sounds-store'),
        on: { click: function () { options.mySounds.value = on ? 'no' : 'yes'; options.mySounds.change(options.mySounds.value); draw(); } }
      }, [h(doc, 'span', { class: 'switch-knob', 'aria-hidden': 'true' })]);
      var keepRow = row('settings.my-sounds-store', null, sw);
      // Start completely fresh (D0k, 15 December 2026): it offers to save, asks to confirm, then wipes (start.js).
      var freshRow = options.fresh ? row('settings.fresh', 'settings.fresh.help', h(doc, 'button', {
        class: 'button settings-fresh', type: 'button', text: t('settings.fresh.button'),
        on: { click: function () { options.fresh(); } }
      })) : null;
      return [h(doc, 'h3', { class: 'settings-title', text: t('settings.section.saving') }), keepRow, freshRow,
        h(doc, 'p', { class: 'settings-kept', text: t('settings.kept') })];
    }

    // Keyboard: every Pro action's key, each with Change and Reset, and
    // Reset to default for all (EDT-023). A key is taken by pressing it.
    var recording = null;     // the action being given a key, or null
    var said = '';            // what the last change or refusal said
    function stopRecording() {
      if (!recording) return;
      doc.removeEventListener('keydown', recording.listener, true);
      recording = null;
    }
    function keysSection() {
      var kb = ui.keyBindings;
      var map = kb.clean(options.keys.value);
      function keep(next, words) {
        map = next;
        options.keys.value = next;
        options.keys.change(next);
        said = words || '';
        draw();
      }
      function record(a) {
        stopRecording();
        var listener = function (e) {
          // The key pressed goes to this and nowhere else: not to a menu,
          // not to the dialog's Escape.
          e.preventDefault();
          e.stopPropagation();
          var combo = kb.comboOf(e);
          if (!combo) return;
          stopRecording();
          if (e.key === 'Escape' && combo === 'Escape' && a.key !== 'Escape') { said = ''; draw(); return; }
          var r = kb.set(map, a.id, combo);
          if (!r.ok) {
            var by = r.by ? t(kb.action(r.by).name) : '';
            said = t('keys.refused.' + r.reason, { action: by, key: kb.format(combo) });
            draw();
            return;
          }
          keep(r.map, t('keys.changed', { action: t(a.name), key: kb.format(combo) }));
        };
        recording = { id: a.id, listener: listener };
        doc.addEventListener('keydown', listener, true);
        said = t('keys.press', { action: t(a.name) });
        draw();
      }
      var rows = kb.ACTIONS.map(function (a) {
        var now = kb.keyOf(map, a.id);
        var changed = Object.prototype.hasOwnProperty.call(map, a.id);
        var on = recording && recording.id === a.id;
        return h(doc, 'div', { class: 'settings-key-row', role: 'group', 'aria-label': t(a.name), 'data-action': a.id, 'data-help': 'settings.section.keys' }, [
          h(doc, 'span', { class: 'settings-key-name', text: t(a.name) }),
          h(doc, 'kbd', { class: 'settings-key-now' + (changed ? ' changed' : ''), text: now ? kb.format(now) : t('keys.none') }),
          h(doc, 'button', { class: 'button settings-key-change', type: 'button', 'aria-pressed': String(!!on), text: t(on ? 'keys.waiting' : 'keys.change'),
            'aria-label': t('keys.change-for', { action: t(a.name) }), on: { click: function () { if (on) { stopRecording(); said = ''; draw(); } else record(a); } } }),
          h(doc, 'button', { class: 'button settings-key-reset', type: 'button', disabled: !changed, text: t('keys.reset'),
            'aria-label': t('keys.reset-for', { action: t(a.name) }), on: { click: function () { stopRecording(); keep(kb.reset(map, a.id), ''); } } })
        ]);
      });
      // Use a MIDI keyboard (EDT-007): off at first; while off, the app never asks the browser for MIDI.
      var midiOn = options.midi ? !!options.midi.value : false;
      var midiRow = options.midi ? row('settings.midi', 'settings.midi.help', h(doc, 'button', {
        class: 'switch settings-switch', type: 'button', role: 'switch', 'aria-checked': String(midiOn), 'aria-label': t('settings.midi'),
        on: { click: function () { options.midi.value = !midiOn; options.midi.change(!midiOn); draw(); } }
      }, [h(doc, 'span', { class: 'switch-knob', 'aria-hidden': 'true' })])) : null;
      return [h(doc, 'h3', { class: 'settings-title', text: t('settings.section.keys') }),
        midiRow,
        h(doc, 'p', { class: 'settings-help', text: t('keys.intro') }),
        h(doc, 'div', { class: 'settings-key-bar' }, [
          h(doc, 'button', { class: 'button settings-keys-reset-all', type: 'button', disabled: !Object.keys(map).length, text: t('keys.reset-all'),
            on: { click: function () { stopRecording(); keep(kb.reset(map), t('keys.reset-done')); } } }),
          h(doc, 'span', { class: 'settings-key-said', role: 'status', text: said })
        ]),
        h(doc, 'div', { class: 'settings-key-list' }, rows),
        h(doc, 'p', { class: 'settings-kept', text: t('settings.kept') })];
    }

    // The parts of the section chosen, as elements.
    // Whether a section has rows to show here; one with nothing on it is left out of the list until it
    // has (menus.md; UIX-037): Sound and About have none yet.
    function filled(s) {
      return s === 'files' || (s === 'look' && !!theme) || (s === 'saving' && !!options.mySounds) || (s === 'keys' && !!options.keys && !!ui.keyBindings)
        || (s === 'help' && !!options.hover && !!ui.HOVER);
    }
    function sectionParts() {
      return section === 'files' ? filesSection() : section === 'look' && theme ? lookSection() : section === 'saving' && options.mySounds ? savingSection() : section === 'keys' && options.keys && ui.keyBindings ? keysSection() : section === 'help' && options.hover && ui.HOVER ? helpSection()
        : [h(doc, 'h3', { class: 'settings-title', text: t('settings.section.' + section) }), h(doc, 'p', { class: 'settings-help', text: t('settings.empty') })];
    }
    function drawInto() {
      ui.clear(pane);
      (options.parts || []).forEach(function (p) {
        section = p[0];
        only = p[1] && p[1].length ? p[1] : null;
        sectionParts().forEach(function (el) { if (el) pane.appendChild(el); });
      });
      only = null;
    }
    function draw() {
      if (options.into) { drawInto(); return; }
      // Focus is kept on the control that was used, by its place in the pane.
      var active = doc.activeElement;
      var all = pane ? Array.prototype.slice.call(pane.querySelectorAll('button, input')) : [];
      var at = all.indexOf(active);
      ui.clear(pane);
      var parts = sectionParts();
      parts.forEach(function (p) { if (p) pane.appendChild(p); });
      Object.keys(navButtons).forEach(function (k) { navButtons[k].setAttribute('aria-current', String(k === section)); });
      if (at !== -1) {
        var again = pane.querySelectorAll('button, input')[at];
        if (again) again.focus();
      }
    }

    if (options.into) { pane = options.into; drawInto(); return { draw: drawInto, stop: stopRecording }; }
    return ui.openDialog(root, {
      name: t('settings.title'), cls: 'settings',
      closeLabel: t('common.close'), closeText: true, closeHelp: 'settings.title',
      escape: function (close) { stopRecording(); close(); },
      build: function () {
        if (!filled(section)) section = 'files';
        var nav = h(doc, 'nav', { class: 'settings-nav', 'aria-label': t('settings.title') }, model.SECTIONS.filter(filled).map(function (s) {
          var b = h(doc, 'button', { class: 'settings-section', type: 'button', 'data-help': 'settings.section.' + s, text: t('settings.section.' + s),
            on: { click: function () { stopRecording(); said = ''; section = s; draw(); } } });
          navButtons[s] = b;
          return b;
        }));
        pane = h(doc, 'div', { class: 'settings-pane' });
        draw();
        return [h(doc, 'div', { class: 'settings-body' }, [nav, pane])];
      }
    });
  }

  ui.showSettings = showSettings;
})();
