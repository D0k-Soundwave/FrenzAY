// SPDX-License-Identifier: GPL-3.0-or-later
// The one on-screen keyboard (UIX-042, EDT-024, NFR-011; board desktop-215b):
// every place that shows piano keys draws them here, the dock under the work
// area, the touch dock, the Instrument Studio, the Chords stage and My sounds.
// Each key shows its note, large, in the Note names setting's form (C-4 or
// C4), and the computer key that plays it, small, in a key-cap outline (the
// rows of tracker-basics.js keyToNote). A key too narrow drops the octave,
// then the key cap, never the note (the style sheet's container sizes). Lit
// and pressed keys keep both labels. What a key does is the caller's: the
// keyboard only reports which key went down, through the one input path.
(function () {
  'use strict';
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var BLACK = [1, 3, 6, 8, 10];
  function isBlack(note) { return BLACK.indexOf(((note % 12) + 12) % 12) !== -1; }

  // The keys from `count` places above the first C: [{ k, black, left, width }]
  // in per cent of the keyboard's width, white keys first so the black ones
  // lie on top. A black key sits over the line between its two white keys.
  function layout(count) {
    var whites = [];
    for (var k = 0; k < count; k++) if (!isBlack(k)) whites.push(k);
    var w = 100 / whites.length;
    var out = whites.map(function (k, wi) { return { k: k, black: false, left: wi * w, width: w, at: wi }; });
    for (var j = 0; j < count; j++) {
      if (!isBlack(j)) continue;
      var wi = whites.indexOf(j - 1);
      out.push({ k: j, black: true, left: (wi + 1) * w - w * 0.3, width: w * 0.6, at: wi });
    }
    return out;
  }

  // A note's label in two parts, the name and the octave, so a narrow key
  // can drop the octave: 'C-4' -> { full: 'C-4', name: 'C-', octave: '4', short: 'C' }.
  function labelOf(note) {
    var full = ui.tracker.noteName(note);
    var m = /^(.*?)(\d+)$/.exec(full);
    var name = m ? m[1] : full;
    return { full: full, name: name, octave: m ? m[2] : '', short: name.replace(/-$/, '') };
  }

  // o: {
  //   count: keys from the first C (25: two octaves and the top C),
  //   label: the group's name for a screen reader,
  //   cls: a class of the place's own, on the keyboard,
  //   help: the keys' hover help id,
  //   letters: false to leave the computer keys off (default on),
  //   on: { pointerdown | pointermove | pointerup | pointercancel | keydown: fn(event, key) }, key = { note, letter, el },
  // }
  // -> { element, draw(base, marks), light(note), press(note), keys() }.
  // base: the first C's note; marks: fn(note) -> { lit, root, step } or null.
  function create(doc, o) {
    o = o || {};
    var h = ui.h;
    var count = o.count || 25;
    var element = h(doc, 'div', { class: 'keyboard' + (o.cls ? ' ' + o.cls : ''), role: 'group', 'aria-label': o.label || '' });
    var shape = layout(count);
    var base = null, marks = null;

    function keyFor(place) {
      var letter = o.letters === false ? '' : ui.tracker.keyLetter(place.k);
      var b = h(doc, 'button', {
        class: 'key ' + (place.black ? 'key-black' : 'key-white'), type: 'button', tabindex: '-1',
        'data-k': String(place.k), 'data-help': o.help || 'keyboard.key',
        // A black key is placed by its centre on the seam (the style sheet moves it back by half its width), so a
        // key made wider for touch (44 px, UIX-002) still sits over its seam.
        style: 'left: ' + (place.black ? place.left + place.width / 2 : place.left) + '%; width: ' + place.width + '%; --at: ' + place.at
      }, [
        h(doc, 'span', { class: 'key-note', 'aria-hidden': 'true' }, [h(doc, 'span', { class: 'key-name' }), h(doc, 'span', { class: 'key-octave' })]),
        letter ? h(doc, 'span', { class: 'key-cap', 'aria-hidden': 'true', text: letter.toUpperCase() }) : null
      ]);
      if (letter) b.setAttribute('data-key', letter);
      Object.keys(o.on || {}).forEach(function (type) {
        b.addEventListener(type, function (e) {
          if (base === null) return;
          o.on[type](e, { note: base + place.k, letter: letter, el: b });
        });
      });
      return b;
    }
    var els = shape.map(keyFor);
    els.forEach(function (b) { element.appendChild(b); });

    function paint() {
      els.forEach(function (b, i) {
        var note = base + shape[i].k;
        var l = labelOf(note);
        var m = marks ? marks(note) : null;
        b.setAttribute('data-note', String(note));
        b.setAttribute('aria-label', l.full);
        // The tracker form's dash goes with the octave: C-4, narrower C.
        b.querySelector('.key-name').textContent = l.short;
        b.querySelector('.key-octave').textContent = l.name.slice(l.short.length) + l.octave;
        b.classList.toggle('lit', !!(m && m.lit));
        b.classList.toggle('key-root', !!(m && m.root));
        b.classList.toggle('key-step', !!(m && m.step));
      });
    }
    function draw(first, how) {
      base = first;
      marks = how || null;
      paint();
    }
    // One key lit (the test note), or none.
    function light(note) { els.forEach(function (b) { b.classList.toggle('lit', Number(b.getAttribute('data-note')) === note); }); }
    // A key shown pressed for a moment, as a note played from the computer keys or a MIDI keyboard.
    function press(note) {
      var b = els.filter(function (x) { return Number(x.getAttribute('data-note')) === note; })[0];
      if (!b) return;
      b.classList.add('down');
      (doc.defaultView || window).setTimeout(function () { b.classList.remove('down'); }, 250);
    }
    return { element: element, draw: draw, light: light, press: press, keys: function () { return els.slice(); } };
  }

  ui.keyboard = { create: create, layout: layout, labelOf: labelOf, isBlack: isBlack };
})();
