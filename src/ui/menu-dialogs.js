// SPDX-License-Identifier: GPL-3.0-or-later
// The small dialogs of the Pro menus (docs/design/menus.md): Keys, Glossary,
// Made for, Rename, Pattern length and the question before halving a pattern.
// Plain dialogs over the editor, each closed with Escape or its button.
// Loaded with the menus on first use (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // plain: a dialog with no main action of its own (amber is for the main action only).
  function closeButton(doc, close, plain) {
    return ui.h(doc, 'div', { class: 'dialog-buttons' }, [
      ui.h(doc, 'button', { class: plain ? 'button' : 'button primary', type: 'button', text: ui.t('common.close'), on: { click: close } })
    ]);
  }
  function leave(close) { close(); }

  // The keys sheet (interaction.md 1.13): the keys of the views on screen, the one the keys go to
  // first, each under "Keys for {view}"; "Show every view's keys" adds the rest (keys-sheet.js).
  function keys(root) {
    var doc = root.ownerDocument, h = ui.h, t = ui.t;
    var sheet = ui.keysSheet;
    var here = sheet.onScreen(doc);
    if (!here.length) here = ['tracker'];
    var all = false;
    var body = h(doc, 'div', { class: 'keys-views' });
    var every = h(doc, 'button', { class: 'button keys-every', type: 'button', 'aria-pressed': 'false', text: t('help.keys.every'),
      on: { click: function () { all = !all; every.setAttribute('aria-pressed', String(all)); draw(); } } });
    function draw() {
      ui.clear(body);
      var names = here.concat(all ? sheet.ORDER.filter(function (n) { return here.indexOf(n) === -1; }) : []);
      sheet.sections(doc, names).forEach(function (el) { body.appendChild(el); });
    }
    draw();
    return ui.openDialog(root, {
      name: t('menu.item.help.keys'), cls: 'menu-dialog menu-keys', escape: leave,
      build: function (close) {
        return [
          h(doc, 'div', { class: 'menu-scroll', tabindex: '0', role: 'region', 'aria-label': t('menu.item.help.keys') }, [body]),
          h(doc, 'div', { class: 'keys-foot' }, [every, closeButton(doc, close)])
        ];
      }
    });
  }

  // The glossary: each term and what it means, in plain words.
  function glossary(root) {
    var doc = root.ownerDocument, h = ui.h, t = ui.t;
    var name = App.identity ? App.identity.name : '{app}';
    function words(s) { return String(s || '').split('{app}').join(name); }
    return ui.openDialog(root, {
      name: t('menu.item.help.glossary'), cls: 'menu-dialog menu-glossary', escape: leave,
      build: function (close) {
        var list = h(doc, 'dl', { class: 'glossary-list' });
        ((ui.help && ui.help.TERMS) || []).forEach(function (g) {
          list.appendChild(h(doc, 'dt', { text: g.term }));
          list.appendChild(h(doc, 'dd', { text: words(g.plain) + (g.more ? ' ' + words(g.more) : '') }));
        });
        return [h(doc, 'div', { class: 'menu-scroll', tabindex: '0', role: 'region', 'aria-label': t('menu.item.help.glossary') }, [list]), closeButton(doc, close)];
      }
    });
  }

  // The machine and chip the song is made for. Each choice is one undoable edit.
  function madeFor(root, store) {
    var doc = root.ownerDocument, h = ui.h, t = ui.t;
    return ui.openDialog(root, {
      name: t('song.machine'), cls: 'menu-dialog menu-made-for', escape: leave,
      build: function (close) {
        var box = h(doc, 'div', { class: 'made-for' });
        function group(name, label, choices, current, pick) {
          var id = 'made-for-' + name;
          return h(doc, 'div', { class: 'made-for-row', 'data-help': 'top.chip' }, [
            h(doc, 'span', { class: 'made-for-label', id: id, text: label }),
            h(doc, 'div', { class: 'segments made-for-group', 'data-group': name, role: 'radiogroup', 'aria-labelledby': id }, choices.map(function (c) {
              return h(doc, 'button', {
                class: 'segment', type: 'button', role: 'radio', 'aria-checked': String(c.id === current), 'data-value': c.id,
                text: c.name, on: { click: function () { if (c.id !== current) pick(c.id); } }
              });
            }))
          ]);
        }
        // Drawing again takes the focus with the old buttons; it goes back to the group just used.
        var retune = true; // keep each note's pitch when the chip clock changes (CNV-001)
        var told = null;   // what the last switch moved, told under the choices
        // One undoable edit through the chip switch: its result takes the
        // song's place (the same song object, as undo does).
        function apply(used, options, machine) {
          App.load('conversion').then(function () {
            var result = App.conversion.switchChip(store.state.song, options);
            var clock = result.report.changed.filter(function (c) { return c.what === 'clock'; })[0];
            var moved = 0, held = result.report.approximated.filter(function (a) { return a.what === 'held'; }).length;
            result.report.changed.forEach(function (c) { if (c.what === 'retuned') moved += c.count; });
            store.edit(function (s) {
              Object.keys(result.song).forEach(function (key) { s[key] = result.song[key]; });
              // The song keeps its tempo on the machine it is made for (EDT-020).
              if (machine) { var from = s.target.machine; s.target.machine = machine; App.core.keepTempo(s, from); }
              return true;
            });
            told = clock ? { from: mhz(clock.from), to: mhz(clock.to), moved: moved, held: held } : null;
            draw(used);
          }, function (e) { store.set({ notice: e && e.message ? e.message : String(e) }); });
        }
        // The speeds are written as the Chip button writes them; with nothing held the last clause goes.
        function mhz(hz) { return (hz / 1e6).toFixed(4) + ' MHz'; }
        function report(r) {
          var text = t('madefor.report', r);
          return r.held ? text : text.replace(/;[^;]*$/, '.');
        }
        function draw(used) {
          var target = store.state.song.target;
          ui.clear(box);
          box.appendChild(group('machine', t('menu.machine'), App.core.machines.listed().map(function (m) { return { id: m.id, name: t('machine.' + m.id) }; }), target.machine,
            function (id) { apply('machine', { clock: App.core.machines.chipClock(id), retune: retune }, id); }));
          box.appendChild(group('chip', t('menu.chip'), App.core.chips.live().map(function (c) { return { id: c.id, name: t(c.strings.name) }; }), target.chipType[0],
            function (id) { apply('chip', { chipType: id }); }));
          var keep = h(doc, 'input', { type: 'checkbox', id: 'made-for-retune', class: 'made-for-retune', checked: retune ? 'checked' : undefined,
            on: { change: function () { retune = keep.checked; } } });
          if (retune) keep.checked = true;
          box.appendChild(h(doc, 'div', { class: 'made-for-row made-for-retune-row', 'data-help': 'top.chip' }, [
            keep, h(doc, 'label', { for: 'made-for-retune', text: t('madefor.retune') })
          ]));
          if (told) box.appendChild(h(doc, 'p', { class: 'dialog-text made-for-report', role: 'status', text: report(told) }));
          var now = used && box.querySelector('[data-group="' + used + '"] [aria-checked="true"]');
          if (now) now.focus();
        }
        draw();
        return [box, closeButton(doc, close, true)];
      }
    });
  }

  // A line of text for a name or a number: o.ok(value) is called with what
  // was typed; it returns false to keep the box open, the field marked.
  function ask(root, o) {
    var doc = root.ownerDocument, h = ui.h, t = ui.t;
    return ui.openDialog(root, {
      name: o.title, cls: 'menu-dialog menu-ask', escape: leave,
      build: function (close) {
        var input = h(doc, 'input', {
          class: 'field', type: 'text', id: 'menu-ask-field', value: o.value, spellcheck: 'false', autocomplete: 'off',
          inputmode: o.numeric ? 'numeric' : undefined, maxlength: o.maxlength ? String(o.maxlength) : undefined, 'data-help': o.help
        });
        var note = h(doc, 'p', { class: 'dialog-text menu-ask-note', role: 'status', hidden: true });
        // ok returns false, or the words saying why the number is refused: they stay in the box.
        function go() {
          var r = o.ok(input.value);
          if (r === false || typeof r === 'string') {
            input.setAttribute('aria-invalid', 'true');
            note.textContent = typeof r === 'string' ? r : '';
            note.hidden = typeof r !== 'string';
          } else close();
        }
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        var label = h(doc, 'label', { class: 'menu-ask-label', for: 'menu-ask-field', text: o.label });
        doc.defaultView.setTimeout(function () { input.focus(); input.select(); }, 0);
        return [h(doc, 'div', { class: 'menu-ask-row' }, [label, input]), note, h(doc, 'div', { class: 'dialog-buttons' }, [
          h(doc, 'button', { class: 'button primary', type: 'button', text: t('common.ok'), on: { click: go } }),
          h(doc, 'button', { class: 'button', type: 'button', text: t('tempo.cancel'), on: { click: close } })
        ])];
      }
    });
  }

  function rename(root, current, ok) {
    return ask(root, { title: ui.t('menu.item.pattern.rename'), label: ui.t('menu.rename.label'), value: current, maxlength: 40, help: 'pattern.rename', ok: ok });
  }
  function length(root, current, ok) {
    return ask(root, { title: ui.t('menu.item.pattern.length'), label: ui.t('menu.length.label', { n: ui.patternOps.MOST_ROWS }), value: String(current), numeric: true, help: 'pattern.length', ok: ok });
  }

  // Tidy timing: the spacing (a whole, half or quarter beat) and how far (fully or part-way);
  // go({ grid, amount }) is called when Tidy is chosen.
  function tidy(root, go) {
    var doc = root.ownerDocument, h = ui.h, t = ui.t;
    var picked = { grid: 'half', amount: 'full' };
    return ui.openDialog(root, {
      name: t('menu.item.edit.tidy'), cls: 'menu-dialog menu-tidy', escape: leave,
      build: function (close) {
        function group(key, values, words, help) {
          var id = 'tidy-' + key;
          var buttons = values.map(function (v) {
            var b = h(doc, 'button', { class: 'segment', type: 'button', role: 'radio', 'aria-checked': String(picked[key] === v), 'data-value': v, text: t(words + v), 'data-help': help,
              on: { click: function () { picked[key] = v; buttons.forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); } } });
            return b;
          });
          return h(doc, 'div', { class: 'made-for-row' }, [
            h(doc, 'span', { class: 'made-for-label', id: id, text: t('tools.' + key) }),
            h(doc, 'div', { class: 'segments made-for-group', role: 'radiogroup', 'aria-labelledby': id }, buttons)
          ]);
        }
        return [
          h(doc, 'p', { class: 'dialog-text', text: t('tools.tidy-hint') }),
          group('grid', ['beat', 'half', 'quarter'], 'tools.grid.', 'edit.tidy.grid'),
          group('amount', ['full', 'half'], 'tools.amount.', 'edit.tidy.amount'),
          h(doc, 'div', { class: 'dialog-buttons' }, [
            h(doc, 'button', { class: 'button primary', type: 'button', text: t('edit.tidy'), on: { click: function () { close(); go({ grid: picked.grid, amount: picked.amount }); } } }),
            h(doc, 'button', { class: 'button', type: 'button', text: t('tempo.cancel'), on: { click: close } })
          ])
        ];
      }
    });
  }

  // Halving drops every other row: the notes on the rows that go are listed
  // first, and the rows go only when asked to.
  function halve(root, store, notes, go) {
    var doc = root.ownerDocument, h = ui.h, t = ui.t;
    return ui.openDialog(root, {
      name: t('menu.item.pattern.halve'), cls: 'menu-dialog menu-halve', escape: leave,
      build: function (close) {
        var list = h(doc, 'ul', { class: 'halve-list' }, notes.map(function (n) {
          return h(doc, 'li', { text: t('menu.halve.item', { row: ui.tracker.hex(n.row, 2), ch: ui.channelLetter(store.state.song, n.channel), note: ui.tracker.noteName(n.note) }) });
        }));
        return [
          h(doc, 'p', { class: 'dialog-text', text: t('menu.halve.body', { n: notes.length }) }),
          h(doc, 'div', { class: 'menu-scroll', tabindex: '0', role: 'region', 'aria-label': t('menu.halve.body', { n: notes.length }) }, [list]),
          h(doc, 'div', { class: 'dialog-buttons' }, [
            h(doc, 'button', { class: 'button primary', type: 'button', text: t('menu.item.pattern.halve'), on: { click: function () { close(); go(); } } }),
            h(doc, 'button', { class: 'button', type: 'button', text: t('tempo.cancel'), on: { click: close } })
          ])
        ];
      }
    });
  }

  ui.menuDialogs = { keys: keys, glossary: glossary, madeFor: madeFor, rename: rename, length: length, halve: halve, tidy: tidy };
})();
