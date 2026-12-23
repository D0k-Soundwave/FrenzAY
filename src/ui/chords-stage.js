// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro Chords stage, the Arpeggio Builder (board desktop-05-chords; help text G; SND-007): an arpeggio
// (an ornament of the song) built as steps on a grid: a chord picker that fills the steps, the notes
// edited as cells on the lines above the root, play to capture (notes played become steps), how fast
// the notes change, the steps, the loop and the direction; Hear on a note; Attach to an instrument
// (every note of it takes the arpeggio) and Insert in pattern (the note chosen in Write takes it).
// Every change is one step of undo and is heard. The stage keeps its own two-octave keyboard and the
// computer keyboard plays it. The workings are in arp-model.js. Loaded on first use (NFR-008).
//
//   App.ui.createChordsStage(doc, store, { sound(cell, channel) }) -> { element, update(state, changed), stale(), hint(), key(event) }
//   App.ui.addArpeggio(store) makes a new, empty arpeggio and chooses it (the project panel's plus button).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var small = App.core.small;

  var HEAR_DEFAULT = 57;   // A-3, the board's "Hear on A-3"
  var LOWER = 'zsxdcvgbhnjm', UPPER = 'q2w3er5t6y7ui';
  var BLACK = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  // The ornament that is chosen, or -1: the one in the store when the song has it, else the first.
  function chosenIndex(state) {
    var list = state.song.ornaments;
    var i = state.arpeggio;
    if (typeof i === 'number' && i >= 1 && i < list.length) return i;
    return list.length > 1 ? 1 : -1;
  }

  // A new empty arpeggio chosen (one undo step). Returns its number, or -1 when the song holds the most.
  function addArpeggio(store) {
    var t = ui.t;
    var at = ui.arpModel.nextFree(store.state.song);
    if (at < 0) { store.set({ notice: t('arp.full', { n: ui.arpModel.MAX_ORNAMENTS - 1 }) }); return -1; }
    store.edit(function (song) { song.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] }); return true; }, null, { id: 'arp.step.new' });
    store.set({ arpeggio: at });
    return at;
  }

  function createChordsStage(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.arpModel;
    var o = options || {};
    var stale = true;
    var direction = 'up';
    var hearNote = HEAR_DEFAULT;
    var capture = null;           // { played: [note numbers] } while playing to capture
    var cache = {};               // the speed and loop last built for an ornament, by its number: { signature, a }
    var ia = ui.interact;
    var run = null;               // the steps chosen: { i: the ornament's number, from, to }
    var runAnchor = null;         // the step a Shift+click or Shift+arrow widens the run from

    function song() { return store.state.song; }
    function noteName(n) { return ui.tracker && ui.tracker.noteName ? ui.tracker.noteName(n) : String(n); }
    function rate() { return App.core && App.core.rateOf ? App.core.rateOf(song()) : 50; }

    // The builder's view of an ornament: what was last built for it when the song still holds that, else read back.
    function viewOf(i) {
      var orn = song().ornaments[i];
      var sig = JSON.stringify([orn.loop, orn.steps]);
      var c = cache[i];
      if (c && c.signature === sig) return { steps: c.a.steps.slice(), speed: c.a.speed, loop: c.a.loop };
      return model.read(orn);
    }

    // ---- the song's side: each change is one step of undo, and is heard
    function commit(a, i, step) {
      var built = model.build(a);
      var before = song().ornaments[i];
      var signature = JSON.stringify([built.loop, built.steps]);
      // The speed and loop are kept before the song changes, so the redraw it causes reads them.
      cache[i] = { signature: signature, a: a };
      if (before.loop === built.loop && same(before.steps, built.steps)) return false;
      var done = store.edit(function (s) { s.ornaments[i] = { name: before.name, loop: built.loop, steps: built.steps }; return true; }, null,
        { id: step || 'arp.step.edit', vars: { nn: 'A' + small.hex2(i) } });
      if (done) hear();
      return done;
    }
    function hear(note) {
      var i = chosenIndex(store.state);
      if (i < 0 || !o.sound) return;
      var cell = { note: typeof note === 'number' ? note : hearNote, volume: 15, ornament: i };
      var inst = store.state.instrument;
      if (typeof inst === 'number' && App.core.instrumentOf(song(), inst)) cell.sample = inst;
      o.sound(cell, 0);
    }

    // ---- the head: the name, the chords, Hear on
    var title = h(doc, 'div', { class: 'arp-title', 'data-help': 'arp.title' });
    var chordRow = h(doc, 'div', { class: 'arp-chords', role: 'group', 'aria-label': t('arp.label') });
    var hearButton = h(doc, 'button', { class: 'button primary arp-hear', type: 'button', 'data-help': 'arp.hear-on', on: { click: function () { hear(); } } });
    var captureButton = h(doc, 'button', { class: 'button arp-capture', type: 'button', 'data-help': 'arp.capture', on: { click: function () { toggleCapture(); } } });
    var head = h(doc, 'div', { class: 'arp-head' }, [title, chordRow, captureButton, hearButton]);
    var captureNote = h(doc, 'p', { class: 'arp-capture-note', role: 'status', hidden: true });

    // ---- the grid
    var grid = h(doc, 'div', { class: 'arp-grid', role: 'grid', tabindex: '0', 'aria-label': t('arp.grid') });
    var speedBox = h(doc, 'div', { class: 'arp-speed-box', 'data-help': 'arp.speed' });
    var main = h(doc, 'div', { class: 'arp-main' }, [head, captureNote, grid, speedBox]);

    // ---- the keyboard
    var keyHost = h(doc, 'div', { class: 'arp-piano', 'data-help': 'sound.keyboard-hint' });
    var keys = h(doc, 'div', { class: 'arp-keys', role: 'group', 'aria-label': t('arp.keys') }, [
      h(doc, 'span', { class: 'arp-keys-hint', text: t('arp.keys') }), keyHost]);

    // ---- the settings at the right
    var side = h(doc, 'aside', { class: 'arp-side', role: 'document', 'aria-label': t('arp.settings') });
    var stepsBox = h(doc, 'input', { class: 'arp-input arp-steps', type: 'number', min: '1', step: '1', 'aria-label': t('arp.steps.label'), 'data-help': 'arp.steps' });
    var loopBox = h(doc, 'select', { class: 'arp-input arp-loop', 'aria-label': t('arp.loop'), 'data-help': 'arp.loop' });
    var directionBox = h(doc, 'select', { class: 'arp-input arp-direction', 'aria-label': t('arp.direction'), 'data-help': 'arp.direction' });
    model.DIRECTIONS.forEach(function (d) { directionBox.appendChild(h(doc, 'option', { value: d, text: t('arp.direction.' + d) })); });
    var speedBox2 = h(doc, 'input', { class: 'arp-input arp-speed', type: 'number', min: '1', max: String(model.MAX_SPEED), step: '1', 'aria-label': t('arp.speed'), 'data-help': 'arp.speed' });
    var playsAs = h(doc, 'p', { class: 'arp-plays-as', 'data-help': 'arp.plays-as' });
    var attach = h(doc, 'button', { class: 'button arp-attach', type: 'button', 'data-help': 'arp.attach', on: { click: function () { attachToInstrument(); } } });
    var insert = h(doc, 'button', { class: 'button primary arp-insert', type: 'button', 'data-help': 'arp.insert', text: t('arp.insert'), on: { click: function () { insertInPattern(); } } });
    function field(label, control, help) {
      return h(doc, 'label', { class: 'arp-field', 'data-help': help }, [h(doc, 'span', { class: 'arp-field-label', text: label }), control]);
    }
    side.appendChild(h(doc, 'div', { class: 'arp-card' }, [
      h(doc, 'h3', { class: 'arp-card-title', text: t('arp.group') }),
      field(t('arp.steps'), stepsBox, 'arp.steps'), field(t('arp.loop'), loopBox, 'arp.loop'),
      field(t('arp.direction'), directionBox, 'arp.direction'), field(t('arp.speed'), speedBox2, 'arp.speed'), playsAs
    ]));
    side.appendChild(h(doc, 'div', { class: 'arp-card', 'data-help': 'arp.use-hint' }, [
      h(doc, 'h3', { class: 'arp-card-title', text: t('arp.use') }), h(doc, 'div', { class: 'arp-use' }, [attach, insert])
    ]));

    var element = h(doc, 'section', { class: 'arp', 'aria-label': t('arp.label'), 'data-help': 'stage.chords' }, [h(doc, 'div', { class: 'arp-left' }, [main, keys]), side]);

    // ---- editing the arpeggio that is chosen
    function with_(fn, step) {
      var i = chosenIndex(store.state);
      if (i < 0) return false;
      var a = viewOf(i);
      var next = fn(a);
      if (!next) return false;
      return commit(next, i, step);
    }
    function pickChord(id) {
      var done = with_(function (a) {
        var steps = model.fromChord(id, direction);
        return steps ? { steps: steps, speed: a.speed, loop: 0 } : null;
      });
      // A chord that goes back to the same steps still gives a note, so a click always sounds.
      if (!done) hear();
    }
    function setCell(index, semitones) {
      with_(function (a) {
        var steps = model.setStep(a.steps, a.speed, index, semitones);
        return steps ? { steps: steps, speed: a.speed, loop: a.loop } : null;
      });
    }
    function setSteps(n) {
      with_(function (a) { var steps = model.withCount(a.steps, a.speed, n); return { steps: steps, speed: a.speed, loop: Math.min(a.loop, steps.length - 1) }; });
    }
    function setLoop(n) {
      with_(function (a) { return { steps: a.steps, speed: a.speed, loop: Math.max(0, Math.min(a.steps.length - 1, n)) }; });
    }
    function setSpeed(n) {
      with_(function (a) { return model.withSpeed(a, n); });
    }
    function setDirection(d) {
      direction = d;
      with_(function (a) { return { steps: model.fill(model.notesOf(a.steps), d, a.steps.length), speed: a.speed, loop: 0 }; });
      drawSettings();
    }
    stepsBox.addEventListener('change', function () { setSteps(Number(stepsBox.value)); drawAll(); });
    speedBox2.addEventListener('change', function () { setSpeed(Number(speedBox2.value)); drawAll(); });
    loopBox.addEventListener('change', function () { setLoop(Number(loopBox.value)); drawAll(); });
    directionBox.addEventListener('change', function () { setDirection(directionBox.value); });

    function rename(i) {
      var input = h(doc, 'input', { class: 'arp-input arp-name', type: 'text', 'aria-label': t('arp.name.label', { nn: 'A' + small.hex2(i) }), 'data-help': 'arp.title' });
      input.value = song().ornaments[i].name;
      var finished = false;
      function finish(keep) {
        if (finished) return;
        finished = true;
        var v = input.value.trim();
        if (keep && v !== song().ornaments[i].name) {
          store.edit(function (s) { s.ornaments[i] = { name: v, loop: s.ornaments[i].loop, steps: s.ornaments[i].steps }; return true; }, null,
            { id: 'arp.step.rename', vars: { nn: 'A' + small.hex2(i) } });
        } else drawTitle();
      }
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false); e.stopPropagation(); });
      input.addEventListener('blur', function () { finish(true); });
      ui.clear(title);
      title.appendChild(input);
      input.focus();
      input.select();
    }

    // ---- play to capture
    function toggleCapture() {
      var i = chosenIndex(store.state);
      if (capture) {
        var played = capture.played;
        capture = null;
        if (!played.length) { store.set({ notice: t('arp.capture.none') }); drawAll(); return; }
        with_(function (a) { var steps = model.capture(played, a.speed); return { steps: steps, speed: a.speed, loop: 0 }; });
        store.set({ notice: t('arp.capture.got', { n: Math.min(played.length, model.mostSteps(i < 0 ? 1 : viewOf(i).speed)) }) });
        drawAll();
        return;
      }
      if (i < 0) return;
      capture = { played: [] };
      drawAll();
    }

    // ---- Attach to and Insert in pattern
    function attachToInstrument() {
      var i = chosenIndex(store.state);
      var inst = store.state.instrument;
      if (i < 0 || typeof inst !== 'number') return;
      var places = model.notesOfInstrument(song(), inst);
      var vars = { nn: 'A' + small.hex2(i), inst: small.hex2(App.core.instrumentPlace(song(), inst) + 1), n: places.length };
      if (!places.length) { store.set({ notice: t('arp.attached.none', vars) }); return; }
      var done = store.edit(function (s) {
        var changed = false;
        places.forEach(function (p) {
          var cell = App.core.positionCells(s.patterns[p.pattern])[p.channel][p.row];
          if (cell && cell.ornament !== i) { cell.ornament = i; changed = true; }
        });
        return changed;
      }, { patterns: model.patternsOf(places) }, { id: 'arp.step.attach', vars: vars });
      if (done) store.set({ notice: t('arp.attached', vars) });
    }
    function insertInPattern() {
      var i = chosenIndex(store.state);
      var s = store.state;
      if (i < 0) return;
      var pi = store.patternIndex();
      var list = s.song.patterns[pi] && App.core.positionCells(s.song.patterns[pi]) && App.core.positionCells(s.song.patterns[pi])[s.channel];
      var cell = list && list[s.row];
      if (!cell || typeof cell.note !== 'number') { store.set({ notice: t('arp.insert.none') }); return; }
      var where = { pattern: pi, channel: s.channel, row: s.row };
      var vars = { nn: 'A' + small.hex2(i) };
      var done = store.edit(function (sg) {
        var c = App.core.positionCells(sg.patterns[pi])[s.channel][s.row];
        if (c.ornament === i) return false;
        c.ornament = i;
        return true;
      }, where, { id: 'arp.step.insert', vars: vars });
      if (done) store.set({ notice: t('arp.inserted', vars) });
    }

    // ---- drawing
    function drawTitle() {
      ui.clear(title);
      var i = chosenIndex(store.state);
      if (i < 0) { title.textContent = t('arp.none'); return; }
      var name = song().ornaments[i].name || t('unnamed-arpeggio', { nn: small.hex2(i) });
      title.setAttribute('data-help-values', JSON.stringify({ id: 'A' + small.hex2(i), name: name }));
      var btn = h(doc, 'button', { class: 'arp-title-button', type: 'button', text: t('arp.title', { id: 'A' + small.hex2(i), name: name }), on: { click: function () { rename(i); } } });
      title.appendChild(btn);
    }
    function sameNotes(steps, chord) {
      var a = model.notesOf(steps), b = chord.notes.slice().sort(function (x, y) { return x - y; });
      return same(a, b);
    }
    function drawChords(a) {
      ui.clear(chordRow);
      model.CHORDS.forEach(function (c) {
        var on = !!a && sameNotes(a.steps, c);
        var b = h(doc, 'button', {
          class: 'arp-chip arp-chord' + (on ? ' selected' : ''), type: 'button', 'data-chord': c.id, 'aria-pressed': String(on), 'data-help': 'arp.chord.' + c.id,
          disabled: !a, on: { click: function () { pickChord(c.id); } }
        });
        if (on) b.appendChild(ui.icon(doc, 'tick', 12));
        b.appendChild(h(doc, 'span', { text: t('arp.chord.' + c.id) }));
        chordRow.appendChild(b);
      });
    }
    function intervalWord(n) {
      var id = model.intervalId(n);
      if (!id) return '';
      var key = 'arp.row.' + id;
      return t(key);
    }
    function drawGrid(a) {
      ui.clear(grid);
      if (!a) { grid.appendChild(h(doc, 'p', { class: 'arp-empty', text: t('no-arpeggios') })); return; }
      var columns = Math.max(model.GRID_COLUMNS, a.steps.length);
      columns = Math.min(columns, model.mostSteps(a.speed));
      grid.style.setProperty('--arp-columns', String(columns));
      model.rows(a.steps).forEach(function (n) {
        var row = h(doc, 'div', { class: 'arp-row', role: 'row', 'data-semitones': n });
        var word = intervalWord(n);
        row.appendChild(h(doc, 'span', {
          class: 'arp-row-label', role: 'rowheader', 'data-help': 'arp.row',
          'data-help-values': JSON.stringify({ '+n': model.signed(n), n: String(n), interval: word || model.signed(n) }), 'data-help-spec': 'semitones:' + n
        }, [h(doc, 'span', { class: 'arp-row-name', text: word }), h(doc, 'span', { class: 'arp-row-n', text: model.signed(n) })]));
        for (var c = 0; c < columns; c++) {
          var inside = c < a.steps.length;
          var on = inside && a.steps[c] === n;
          var looped = inside && c >= a.loop;
          var cell = h(doc, 'button', {
            class: 'arp-cell' + (on ? ' on' : '') + (inside ? '' : ' beyond') + (looped ? '' : ' before-loop') + (inside && inRun(c) ? ' ia-chosen' : ''), type: 'button', role: 'gridcell',
            'data-ia-item': inside ? 's' + c : null,
            'aria-pressed': String(on), 'data-step': c, 'data-semitones': n, tabindex: '-1',
            'aria-label': t('arp.step', { s: c + 1, semitones: model.signed(n) }), 'data-help': 'arp.step',
            'data-help-values': JSON.stringify({ s: String(c + 1), '+n': model.signed(n) }),
            'data-help-spec': 'frames:' + (c * a.speed)
          });
          cell.addEventListener('click', (function (col, semis, isIn) { return function (e) { if (isIn && pressChoice(e, col)) return; setCell(col, semis); }; })(c, n, inside));
          row.appendChild(cell);
        }
        grid.appendChild(row);
      });
      var ruler = h(doc, 'div', { class: 'arp-row arp-ruler', 'aria-hidden': 'true' }, [h(doc, 'span', { class: 'arp-row-label' })]);
      for (var k = 1; k <= columns; k++) ruler.appendChild(h(doc, 'span', { class: 'arp-cell-number', text: String(k) }));
      grid.appendChild(ruler);
    }
    function drawSpeed(a) {
      ui.clear(speedBox);
      if (!a) return;
      speedBox.appendChild(h(doc, 'h3', { class: 'arp-card-title', text: t('arp.speed.title') }));
      var group = h(doc, 'div', { class: 'arp-speeds', role: 'group', 'aria-label': t('arp.speed.title') });
      var top = Math.max(4, a.speed);
      for (var n = 1; n <= top; n++) {
        group.appendChild(h(doc, 'button', {
          class: 'arp-chip arp-speed-button' + (n === a.speed ? ' selected' : ''), type: 'button', 'aria-pressed': String(n === a.speed), 'data-speed': n,
          'data-help': 'arp.speed', 'data-help-spec': 'frames:' + n, 'data-help-values': JSON.stringify({ n: String(n) }),
          text: n === 1 ? t('arp.speed.frame') : t('arp.speed.frames', { n: n }),
          on: { click: (function (v) { return function () { setSpeed(v); drawAll(); }; })(n) }
        }));
      }
      speedBox.appendChild(group);
      var r = rate();
      speedBox.appendChild(h(doc, 'p', { class: 'arp-readout', text: t(a.speed === 1 ? 'arp.speed.readout.one' : 'arp.speed.readout',
        { n: a.speed, ms: model.msOf(a.speed, r), rate: model.perSecond(a.speed, r) }) }));
      speedBox.appendChild(h(doc, 'p', { class: 'arp-readout', 'data-help': 'arp.steps', text: t('arp.cycle', { steps: a.steps.length, speed: a.speed, ms: model.msOf(model.cycleFrames(a), r) }) }));
    }
    function drawSettings() {
      var i = chosenIndex(store.state);
      var a = i < 0 ? null : viewOf(i);
      [stepsBox, loopBox, directionBox, speedBox2, attach, insert].forEach(function (c) { c.disabled = !a; });
      if (!a) { playsAs.textContent = ''; return; }
      stepsBox.max = String(model.mostSteps(a.speed));
      stepsBox.value = String(a.steps.length);
      speedBox2.value = String(a.speed);
      directionBox.value = direction;
      ui.clear(loopBox);
      loopBox.appendChild(h(doc, 'option', { value: '0', text: t('arp.loop.whole') }));
      for (var n = 1; n < a.steps.length; n++) loopBox.appendChild(h(doc, 'option', { value: String(n), text: t('arp.loop.from', { n: n + 1 }) }));
      loopBox.value = String(a.loop);
      var heard = [];
      a.steps.forEach(function (s) { var nm = noteName(hearNote + s); if (heard.indexOf(nm) === -1) heard.push(nm); });
      playsAs.textContent = t('arp.plays-as', { notes: heard.join(' ') });
      playsAs.setAttribute('data-help-values', JSON.stringify({ notes: heard.join(' '), root: noteName(hearNote) }));
      var inst = store.state.instrument;
      attach.textContent = t('arp.attach', { nn: typeof inst === 'number' ? small.hex2(App.core.instrumentPlace(song(), inst) + 1) : '' });
      attach.setAttribute('data-help-values', JSON.stringify({ nn: typeof inst === 'number' ? small.hex2(App.core.instrumentPlace(song(), inst) + 1) : '' }));
      attach.disabled = typeof inst !== 'number' || !App.core.instrumentOf(song(), inst);
    }
    function drawHear() {
      hearButton.textContent = '';
      hearButton.appendChild(ui.icon(doc, 'play', 12));
      hearButton.appendChild(h(doc, 'span', { text: t('arp.hear-on', { note: noteName(hearNote) }) }));
      hearButton.setAttribute('data-help-values', JSON.stringify({ note: noteName(hearNote) }));
      hearButton.disabled = chosenIndex(store.state) < 0;
      captureButton.textContent = t(capture ? 'arp.capture.stop' : 'arp.capture');
      captureButton.setAttribute('aria-pressed', String(!!capture));
      captureButton.classList.toggle('selected', !!capture);
      captureButton.disabled = chosenIndex(store.state) < 0;
      captureNote.hidden = !capture;
      captureNote.textContent = capture ? t('arp.capture.on') : '';
    }
    function drawKeys() {
      ui.clear(keyHost);
      var base = (store.state.octave + 1) * 12;
      var whites = [];
      for (var k = 0; k <= 24; k++) if (!BLACK[k % 12]) whites.push(k);
      var wcount = whites.length;
      var i = chosenIndex(store.state);
      var lit = {};
      if (i >= 0) viewOf(i).steps.forEach(function (s) { lit[hearNote + s] = true; });
      function key(k, colour, left, width) {
        var note = base + k;
        var letter = (k < 12 ? LOWER.charAt(k) : UPPER.charAt(k - 12)).toUpperCase();
        return h(doc, 'button', {
          class: 'arp-key arp-key-' + colour + (lit[note] ? ' lit' : ''), type: 'button', 'data-note': note, tabindex: '-1', 'aria-label': noteName(note),
          style: 'left: ' + left + '%; width: ' + width + '%',
          on: { pointerdown: function (e) { e.preventDefault(); play(note); } }
        }, [h(doc, 'span', { class: 'arp-key-letter', text: letter })]);
      }
      whites.forEach(function (k, wi) { keyHost.appendChild(key(k, 'white', wi / wcount * 100, 100 / wcount)); });
      for (var j = 0; j <= 24; j++) {
        if (!BLACK[j % 12]) continue;
        var wi = whites.indexOf(j - 1);
        keyHost.appendChild(key(j, 'black', (wi + 1) / wcount * 100 - 100 / wcount * 0.3, 100 / wcount * 0.6));
      }
    }
    function drawAll() {
      var i = chosenIndex(store.state);
      if (run && (run.i !== i || i < 0)) { run = null; runAnchor = null; }
      if (run) { var len = viewOf(i).steps.length; run.to = Math.min(run.to, len - 1); run.from = Math.min(run.from, run.to); }
      var a = i < 0 ? null : viewOf(i);
      drawTitle();
      drawChords(a);
      drawGrid(a);
      drawSpeed(a);
      drawSettings();
      drawHear();
      drawKeys();
    }

    // ---- a run of steps (interaction.md 1.1 and 1.3, EDT-026): a plain click sets a note, so steps are chosen
    // with Ctrl+click (or the Choose switch on a touch screen), widened with Shift+click or Shift+Left/Right, all
    // with Ctrl+A, by a long press then drag (the shared layer's box) or by a step's menu. Cut, Copy, Paste,
    // Duplicate and Delete act on the run, each one step of undo; a run pastes into any arpeggio.
    function inRun(c) { return !!run && c >= run.from && c <= run.to; }
    function markRun() {
      Array.prototype.forEach.call(grid.querySelectorAll('.arp-cell[data-ia-item]'), function (el) { el.classList.toggle('ia-chosen', inRun(Number(el.getAttribute('data-step')))); });
    }
    function chooseRun(a, b) {
      var i = chosenIndex(store.state);
      if (i < 0) { run = null; markRun(); return; }
      var n = viewOf(i).steps.length;
      a = Math.max(0, Math.min(n - 1, a)); b = Math.max(0, Math.min(n - 1, b));
      run = { i: i, from: Math.min(a, b), to: Math.max(a, b) };
      markRun();
    }
    // A click on a step: true when it chose (Ctrl, the Choose switch, or Shift with a step already pressed).
    function pressChoice(e, c) {
      var mode = ia.how(e, ia.chooseOn());
      if (mode === 'only') { runAnchor = c; if (run) { run = null; markRun(); } return false; }
      if (mode === 'range' && runAnchor !== null) { chooseRun(runAnchor, c); return true; }
      runAnchor = c;
      chooseRun(c, c);
      return true;
    }
    function runChange(fn) {
      var i = chosenIndex(store.state);
      if (i < 0) return false;
      var r = fn(viewOf(i));
      if (!r) return false;
      var keep = r.from !== undefined ? { from: r.from, to: r.to } : null;
      // The run is set before the change, so the redraw the change makes shows it.
      run = keep ? { i: i, from: keep.from, to: keep.to } : null;
      runAnchor = keep ? keep.from : null;
      var done = commit(r.a, i);
      if (!done) { run = null; markRun(); }
      return !!done;
    }
    function everyStep() { var i = chosenIndex(store.state); return !!run && i >= 0 && run.from === 0 && run.to >= viewOf(i).steps.length - 1; }
    ia.register('arp-steps', {
      root: grid, axis: 'x', drawsOnClick: true,
      probe: function () {
        var i = chosenIndex(store.state), items = [], ids = [];
        if (i >= 0) viewOf(i).steps.forEach(function (n, c) { items.push({ id: 's' + c, t: c, p: n, len: 1 }); });
        if (run) for (var c = run.from; c <= run.to; c++) ids.push('s' + c);
        var cell = grid.querySelector('.arp-cell');
        return { axis: 'x', unit: 1, step: cell ? cell.getBoundingClientRect().width : 0, chosen: ids, items: items };
      },
      selectAll: function () { var i = chosenIndex(store.state); if (i >= 0) { runAnchor = 0; chooseRun(0, viewOf(i).steps.length - 1); } },
      choose: function (l) {
        if (!l.length) { run = null; markRun(); return; }
        var cs = l.map(function (id) { return Number(String(id).slice(1)); });
        chooseRun(Math.min.apply(null, cs), Math.max.apply(null, cs));
        runAnchor = run ? run.from : null;
      },
      clear: function () { if (!run) return false; run = null; markRun(); return true; },
      copy: function () {
        var i = chosenIndex(store.state);
        return run && i >= 0 ? { kind: 'arp-steps', data: { steps: viewOf(i).steps.slice(run.from, run.to + 1) } } : null;
      },
      // After the run, else at the end of the arpeggio chosen.
      paste: function (c) {
        if (!c || c.kind !== 'arp-steps' || !c.data || !c.data.steps || !c.data.steps.length) return false;
        var add = c.data.steps.slice();
        return runChange(function (a) { return model.insertSteps(a, run ? run.to + 1 : a.steps.length, add); });
      },
      duplicate: function () { if (!run) return false; var x = run.from, z = run.to; return runChange(function (a) { return model.duplicateSteps(a, x, z); }); },
      remove: function () {
        if (!run || everyStep()) return false;
        var x = run.from, z = run.to;
        return runChange(function (a) { var r = model.cutSteps(a, x, z); return r ? { a: r.a } : null; });
      },
      can: function (rule) { return !((rule === 'remove' || rule === 'cut') && everyStep()); },
      openMenu: function () {
        var el = run ? grid.querySelector('.arp-cell[data-step="' + run.from + '"]') : null;
        if (!el) return false;
        return ia.openItemMenu(el, { view: 'arp-steps', label: el.getAttribute('aria-label') }) || true;
      }
    });
    ia.attachMenus(grid, {
      view: 'arp-steps',
      itemAt: function (target) {
        var el = target && target.closest ? target.closest('.arp-cell[data-ia-item]') : null;
        return el && grid.contains(el) ? { el: el, c: Number(el.getAttribute('data-step')) } : null;
      },
      current: function () {
        var el = grid.querySelector('.arp-cell[data-step="' + (run ? run.from : 0) + '"][data-ia-item]');
        return el ? { el: el, c: Number(el.getAttribute('data-step')) } : null;
      },
      menu: function (ctx) {
        if (!inRun(ctx.c)) { runAnchor = ctx.c; chooseRun(ctx.c, ctx.c); }
        return { view: 'arp-steps', label: ctx.el.getAttribute('aria-label') };
      }
    });
    // Ctrl+drag over the steps widens the run from the step pressed.
    grid.addEventListener('pointerdown', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('.arp-cell[data-ia-item]') : null;
      if (!el || e.button !== 0 || ia.how(e, ia.chooseOn()) !== 'toggle') return;
      var from = Number(el.getAttribute('data-step')), pid = e.pointerId;
      var widen = function (ev) {
        if (ev.pointerId !== pid || !ev.buttons) return;
        var over = ev.target && ev.target.closest ? ev.target.closest('.arp-cell[data-ia-item]') : null;
        if (over && grid.contains(over)) { runAnchor = from; chooseRun(from, Number(over.getAttribute('data-step'))); }
      };
      var stop = function (ev) {
        if (ev.pointerId !== pid) return;
        doc.removeEventListener('pointermove', widen, true); doc.removeEventListener('pointerup', stop, true); doc.removeEventListener('pointercancel', stop, true);
      };
      doc.addEventListener('pointermove', widen, true);
      doc.addEventListener('pointerup', stop, true);
      doc.addEventListener('pointercancel', stop, true);
    });
    grid.addEventListener('keydown', function (e) {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      var i = chosenIndex(store.state);
      if (i < 0) return;
      e.preventDefault();
      if (runAnchor === null) runAnchor = 0;
      var end = run ? (run.from === runAnchor ? run.to : run.from) : runAnchor;
      chooseRun(runAnchor, end + (e.key === 'ArrowLeft' ? -1 : 1));
    });

    // A key played: while capturing it is a step; else the arpeggio plays on it.
    function play(note) {
      if (capture) {
        capture.played.push(note);
        if (o.sound) {
          var cell = { note: note, volume: 15 };
          var inst = store.state.instrument;
          if (typeof inst === 'number' && App.core.instrumentOf(song(), inst)) cell.sample = inst;
          o.sound(cell, 0);
        }
        captureNote.textContent = t('arp.capture.got', { n: capture.played.length });
        return;
      }
      hearNote = note;
      hear(note);
      drawSettings();
      drawHear();
      drawKeys();
    }

    // The computer keyboard plays the keys while the stage is shown and no box has the focus.
    function key(event) {
      var tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (event.target && event.target.isContentEditable)) return false;
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      var n = ui.interact.noteOfKey(event, store.state.octave, { plain: false, shift: false });
      if (n === null || event.repeat) return false;
      play(n);
      return true;
    }
    // A note with no focus of its own (a MIDI keyboard) plays or captures as a key does while the stage is shown.
    ui.interact.takeNotes({ screen: 'chords', element: element, on: function (n) { play(n); } });

    return {
      element: element,
      key: key,
      update: function (state, changed) {
        var moved = !changed || ['song', 'arpeggio', 'instrument', 'octave', 'noteNames'].some(function (k) { return changed.indexOf(k) !== -1; });
        if (stale || moved) { stale = false; drawAll(); }
      },
      stale: function () { stale = true; capture = null; },
      hint: function () { return t('arp.hint'); }
    };
  }

  ui.createChordsStage = createChordsStage;
  ui.addArpeggio = addArpeggio;
})();
