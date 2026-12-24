// SPDX-License-Identifier: GPL-3.0-or-later
// The one keyboard dock (UIX-042, EDT-024, NFR-011; board desktop-215b): the
// on-screen keys under the work area, the same dock on a desktop (the bottom
// dock's Keyboard tab), a tablet and a phone (under the grid or the
// Instrument Studio) and in Simple view. Octave with its range text on the
// left, Size on a desktop, the line naming what the Keys choice does, the
// keys (keyboard.js), then Rest, Delete, Choose (touch), Step (phone) and
// Hide on the right.
//
// What a key does goes through one path: on Pro's Write stage the key is its
// computer key at the grid (o.grid(), pro-touch.js send, with hold for
// length on a touch screen); everywhere else it is a note-on through
// interact.js noteOn, which the screen shown takes (it plays, writes at the
// cursor or goes into Simple's recording, as the Keys choice says).
//
// The frame places the dock and says when it is shown; this file draws it.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The heights a desktop's Size steps through (board desktop-215b: 112, 136, 176 px of keys).
  var SIZES = [{ id: 'small', keys: 112 }, { id: 'medium', keys: 136 }, { id: 'large', keys: 176 }];
  // The size whose keys are nearest a keyboard this many px high.
  function sizeOf(px) {
    var best = 0;
    SIZES.forEach(function (s, i) { if (Math.abs(s.keys - px) < Math.abs(SIZES[best].keys - px)) best = i; });
    return best;
  }
  // Two octaves and the top C (board desktop-215b; the tablet's too).
  var COUNT = 25;

  function pad2(n) { return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }

  // o: {
  //   grid(): the grid that takes the keys now ({ send(key), hold: { begin(el, e, at), move(e), end(e, commit) } }),
  //     or null when no grid takes them (another stage, Simple view);
  //   hide(): Hide was pressed;
  //   openInspector(): the phone's sound chip;
  //   size: { keys(): the keys' height now, set(keysPx) } for Size (a desktop), or none;
  //   keysNow(state): the Keys choice in force ('try', 'write' or 'record');
  // }
  // -> { element, piano, refresh(state), placed(where) }.
  function createKeyDock(doc, store, o) {
    var h = ui.h, t = ui.t, model = ui.tracker;
    o = o || {};

    // ---- Octave, its value and the range the keys cover
    var octaveShown = h(doc, 'span', { class: 'touch-octave-value', 'aria-live': 'polite' });
    // The phone's pad names it in a word and a number between its buttons (board phone-02).
    var octaveShort = h(doc, 'span', { class: 'touch-octave-short', 'aria-hidden': 'true' });
    var range = h(doc, 'span', { class: 'key-dock-range', 'data-help': 'transport.octave' });
    function octaveButton(by, id, icon) {
      return h(doc, 'button', {
        class: 'button touch-octave-button', type: 'button', 'aria-label': t(id), title: t(id), 'data-help': id,
        on: { click: function () { store.set({ octave: model.octaveAfter(store.state.octave, by) }); } }
      }, [ui.icon(doc, icon, 16)]);
    }
    // The phone's note pad (board phone-02) adds the sound notes are written with, which opens the inspector to
    // change it, and the step: how many rows the cursor moves on after a note. Other screens leave both out.
    var soundChip = h(doc, 'button', {
      class: 'button touch-sound', type: 'button', 'data-help': 'touch.inspector',
      on: { click: function () { if (o.openInspector) o.openInspector(); } }
    }, [h(doc, 'span', { class: 'touch-sound-dot', 'aria-hidden': 'true' }), h(doc, 'span', { class: 'touch-sound-name' })]);
    var octaveBox = h(doc, 'div', { class: 'touch-octave', 'data-help': 'transport.octave' }, [
      h(doc, 'span', { class: 'touch-label', text: t('transport.octave') }),
      h(doc, 'div', { class: 'touch-octave-row' }, [octaveButton(-1, 'touch.octave-down', 'left'), octaveShown, octaveButton(1, 'touch.octave-up', 'right'), range]),
      octaveShort
    ]);

    // ---- Size (a desktop): smaller, its name, larger
    var sizeName = h(doc, 'span', { class: 'key-dock-size-name', 'aria-live': 'polite' });
    function sizeButton(by, id, icon) {
      return h(doc, 'button', {
        class: 'button key-dock-size-button', type: 'button', 'aria-label': t(id), title: t(id), 'data-help': 'keyboard.size',
        on: { click: function () {
          if (!o.size) return;
          var at = Math.max(0, Math.min(SIZES.length - 1, sizeOf(o.size.keys()) + by));
          o.size.set(SIZES[at].keys);
          showSize();
        } }
      }, [ui.icon(doc, icon, 16)]);
    }
    var smaller = sizeButton(-1, 'keyboard.size.smaller', 'minus'), larger = sizeButton(1, 'keyboard.size.larger', 'plus');
    var sizeBox = h(doc, 'div', { class: 'key-dock-size', 'data-help': 'keyboard.size' }, [
      h(doc, 'span', { class: 'touch-label', text: t('keyboard.size') }),
      h(doc, 'div', { class: 'touch-octave-row' }, [smaller, sizeName, larger])
    ]);
    function showSize() {
      if (!o.size) return;
      var at = sizeOf(o.size.keys());
      sizeName.textContent = t('keyboard.size.' + SIZES[at].id);
      smaller.disabled = at === 0;
      larger.disabled = at === SIZES.length - 1;
    }

    // ---- the line naming what the keys do (the Keys choice), on a desktop and a tablet alike
    var lineChoice = h(doc, 'span', { class: 'key-dock-choice' }, [h(doc, 'span', { class: 'keys-dot', 'aria-hidden': 'true' }), h(doc, 'span', { class: 'key-dock-choice-name' })]);
    var lineDoes = h(doc, 'span', { class: 'key-dock-does' });
    var lineComputer = h(doc, 'span', { class: 'key-dock-computer', text: t('keyboard.line.computer') });
    var line = h(doc, 'div', { class: 'key-dock-line', 'data-help': 'keys.box' }, [lineChoice, lineDoes, lineComputer]);
    // Simple's recording: where the notes go, under the keys.
    var foot = h(doc, 'div', { class: 'key-dock-foot', text: t('keyboard.line.record-part'), hidden: true });

    // ---- the keys
    var grid = function () { return o.grid ? o.grid() : null; };
    var litNote = null;     // the note shown lit (the Instrument Studio's test note), or null
    var held = null;        // the note a pointer holds down off the grid, for its note-off
    function lift() { if (held !== null) { ui.interact.noteOff(store, held); held = null; } }
    var piano = ui.keyboard.create(doc, {
      count: COUNT, label: t('transport.octave'), help: 'touch.key',
      on: {
        // pointerdown, so the note sounds as the finger lands.
        pointerdown: function (e, key) {
          if (e.button > 0) return;
          e.preventDefault();
          // While a recording runs (or counts in) the key goes through the one input path to the recorder, not the grid.
          var g = store.state.recording === null ? grid() : null;
          if (g) {
            var at = { pattern: store.patternIndex(), channel: store.state.channel, row: store.state.row, field: store.state.field, edit: store.state.editMode };
            g.send(key.letter);
            if (g.hold) g.hold.begin(key.el, e, at);
            return;
          }
          lift();
          held = key.note;
          ui.interact.noteOn(store, key.note, doc);
          piano.press(key.note);
        },
        pointermove: function (e) { var g = grid(); if (g && g.hold) g.hold.move(e); },
        pointerup: function (e) { var g = grid(); if (g && g.hold) g.hold.end(e, true); lift(); },
        pointercancel: function (e) { var g = grid(); if (g && g.hold) g.hold.end(e, false); lift(); },
        keydown: function (e, key) {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          var g = store.state.recording === null ? grid() : null;
          if (g) g.send(key.letter); else ui.interact.noteOn(store, key.note, doc);
        }
      }
    });

    // ---- the side: Rest, Delete, Choose, Step, Hide
    function sideButton(id, cls, run, icon) {
      return h(doc, 'button', { class: 'button touch-side ' + cls, type: 'button', 'data-help': id, on: { click: run } },
        (icon ? [ui.icon(doc, icon, 16)] : []).concat([h(doc, 'span', { text: t(id) })]));
    }
    var stepOptions = [];
    for (var st = model.STEP_MIN; st <= model.STEP_MAX; st++) stepOptions.push(h(doc, 'option', { value: String(st), text: t('touch.step', { n: st }) }));
    var stepBox = h(doc, 'select', {
      class: 'touch-step', 'aria-label': t('touch.step.label'), title: t('touch.step.label'), 'data-help': 'transport.step',
      on: { change: function () { store.set({ step: Number(stepBox.value) }); } }
    }, stepOptions);
    var rest = sideButton('touch.rest', 'touch-rest', function () { var g = grid(); if (g) g.send('a'); });
    var del = sideButton('touch.delete', 'touch-delete', function () { var g = grid(); if (g) g.send('Delete'); });
    var hideButton = sideButton('touch.hide', 'touch-hide', function () { if (o.hide) o.hide(); }, 'down');
    var sideCol = h(doc, 'div', { class: 'touch-side-col' }, [rest, del, ui.interact.chooseSwitch(doc, store), stepBox, hideButton]);

    var element = h(doc, 'div', { class: 'touch-dock key-dock', role: 'region', 'aria-label': t('touch.keys-show') }, [
      octaveBox,
      sizeBox,
      h(doc, 'div', { class: 'touch-main' }, [line, piano.element, foot]),
      sideCol
    ]);

    element.removeChild(sizeBox);
    // The sound and the step are the phone's alone: on other screens they are taken out of the dock, not merely
    // hidden.
    function placePhonePieces(state) {
      var phone = state.layoutClass === 'phone';
      if (phone && !soundChip.parentNode) { octaveBox.appendChild(soundChip); sideCol.insertBefore(stepBox, hideButton); }
      if (!phone && soundChip.parentNode) { octaveBox.removeChild(soundChip); sideCol.removeChild(stepBox); }
    }
    sideCol.removeChild(stepBox);

    function refresh(state) {
      var base = (state.octave + 1) * 12;
      octaveShown.textContent = String(state.octave);
      octaveShort.textContent = t('touch.octave-short', { n: state.octave });
      range.textContent = t('keyboard.range', { from: ui.keyboard.labelOf(base).full, to: ui.keyboard.labelOf(base + COUNT - 1).full });
      stepBox.value = String(state.step);
      if (state.song) {
        var n = model.placeOf ? model.placeOf(state.song, state.instrument) : 0, sample = App.core.instrumentOf(state.song, state.instrument);
        soundChip.querySelector('.touch-sound-name').textContent = pad2(n + 1) + (sample && sample.name ? ' ' + sample.name : '');
        soundChip.setAttribute('aria-label', t('touch.inspector') + ': ' + soundChip.textContent);
      }
      // Rest and Delete act at the grid's cursor: off the grid they are not shown (the dock's data-grid).
      var g = !!grid();
      element.setAttribute('data-grid', g ? 'on' : 'off');
      rest.disabled = !g;
      del.disabled = !g;
      // The line: the Keys choice and what it does here; a screen with nowhere to write only plays.
      var now = o.keysNow ? o.keysNow(state) : state.keys;
      var playsOnly = state.view === 'pro' && state.stage === 'sound';
      line.setAttribute('data-keys', playsOnly ? 'sound' : now);
      lineChoice.hidden = playsOnly;
      lineChoice.querySelector('.key-dock-choice-name').textContent = t('keys.' + now);
      // Simple's recording line names its part (Tune); Pro records into the channel at the cursor, so its line names only the choice.
      lineDoes.textContent = playsOnly ? t('keyboard.line.sound') : now === 'write' ? t('keyboard.line.write') : now === 'record' && state.view === 'simple' ? t('keyboard.line.record') : '';
      lineDoes.hidden = !lineDoes.textContent;
      lineComputer.hidden = playsOnly;
      foot.hidden = !(state.view === 'simple' && now === 'record');
      piano.draw(base, function (note) { return { lit: note === litNote }; });
      showSize();
    }
    store.subscribe(function (state, changed) {
      if (changed.indexOf('layoutClass') !== -1) placePhonePieces(state);
      if (['octave', 'step', 'instrument', 'song', 'noteNames', 'keys', 'recording', 'view', 'stage', 'layoutClass'].some(function (k) { return changed.indexOf(k) !== -1; })) refresh(state);
    });
    placePhonePieces(store.state);
    refresh(store.state);

    return {
      element: element,
      piano: piano,
      refresh: function () { refresh(store.state); },
      // One key lit (the Instrument Studio's test note), or none (null).
      light: function (note) { litNote = note; piano.light(note); },
      // The frame says where the dock now is ('dock' the bottom dock, 'grid', 'studio' or 'simple'), for the style sheet.
      // Size is the desktop dock's alone: elsewhere it is taken out, not merely hidden.
      placed: function (where) {
        element.setAttribute('data-place', where);
        if (where === 'dock' && !sizeBox.parentNode) element.insertBefore(sizeBox, octaveBox.nextSibling);
        if (where !== 'dock' && sizeBox.parentNode) element.removeChild(sizeBox);
        refresh(store.state);
      }
    };
  }

  ui.createKeyDock = createKeyDock;
  ui.keyDockSizes = SIZES;
})();
