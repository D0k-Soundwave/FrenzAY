// SPDX-License-Identifier: GPL-3.0-or-later
// Simple view's Write tools (slice 7, board desktop-25): the cards of the
// Write stage's side panel (play selection, play from here, move up and
// down, tidy timing, Keep my timing), the Tempo box with tap tempo, the
// metronome's click, and recording with a count-in (docs/design/simple-mode.md
// 4.4; BGN-010, BGN-011, BGN-019, EDT-009, EDT-010, EDT-011).
//
// Every change to the song is one step of undo. Every click that can make a
// sound does (BGN-005). The metronome and the count-in are made here, from
// the player's own audio clock, and are never part of the song or an export.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var PARTS = ['tune', 'chords', 'bass'];

  // ---- the click of the metronome, the count-in and the tap
  // [A: 1,500 Hz on the first beat of a bar and 1,000 Hz on the others, 40 ms
  // long: a woodblock-like tick that is plainly not the chip's sound.]
  function createClicker(transport) {
    function fire(player, accent) {
      var ctx = player && player.context;
      if (!ctx || !ctx.createOscillator) return;
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.frequency.value = accent ? 1500 : 1000;
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    }
    return function click(accent) {
      var p = transport.player();
      if (p && p.context) { fire(p, accent); return; }
      transport.prepare().then(function (made) { fire(made, accent); }, function () { /* no sound to make */ });
    };
  }

  // ---- the cards of the side panel
  // o: { transport, sound(part, note), editBlock(change), play(), click }
  function createWriteTools(doc, store, o) {
    var h = ui.h, t = ui.t, tools = ui.writeTools;
    var grid = 'half';       // the spacing tidy moves notes to [A: half a beat, as the board shows it]
    var amount = 'full';

    function song() { return store.state.song; }
    function pi() { return store.patternIndex(); }
    function chosen() { return tools.chosen(store.state); }

    function button(label, help, click, cls, icon) {
      return h(doc, 'button', {
        class: 'button ' + (cls || ''), type: 'button', 'data-help': help, on: { click: click }
      }, [icon ? ui.icon(doc, icon, 14) : null, h(doc, 'span', { text: label })]);
    }
    function segment(text, group, value, help, set) {
      var attrs = { class: 'segment', type: 'button', role: 'radio', 'data-help': help, text: text, on: { click: function () { set(value); refresh(); } } };
      attrs['data-' + group] = value;
      return h(doc, 'button', attrs);
    }

    // ---- selection header and play buttons
    var selTitle = h(doc, 'span', { class: 'tool-title' });
    var selPart = h(doc, 'span', { class: 'tool-part' });
    var head = h(doc, 'div', { class: 'tool-head', 'data-help': 'roll.selected' }, [selTitle, selPart]);
    var playSel = button(t('play.selection'), 'play.selection', function () {
      var span = tools.spanOf(song(), pi(), chosen());
      if (span) o.transport.playSpan(span.fromRow, span.toRow, store.state.loop);
    }, 'wide', 'play');
    var playHere = button(t('play.from-here'), 'play.from-here', playFromHere, 'wide', 'play');
    function playFromHere() {
      var span = tools.spanOf(song(), pi(), chosen());
      if (span) store.set({ row: span.fromRow });
      o.transport.playFromCursor();
    }
    var playCard = h(doc, 'div', { class: 'note-card tool-card tool-play' }, [head, playSel, playHere]);

    // ---- move
    function move(by, unit) {
      var picks = chosen();
      if (!picks.length) return;
      var r = tools.moveNotes(song(), pi(), picks, by, unit);
      if (r.moved) {
        o.editBlock(function (parts) {
          r.changes.forEach(function (c) { var n = parts[c.part][c.index]; if (n.note !== c.note) { n.note = c.note; delete n.fill; } });
        });
        var hear = r.changes[0];
        if (hear) o.sound(hear.part, { row: hear.row, length: hear.length, note: hear.note });
      }
      store.set({ notice: r.outOfRange ? t(r.outOfRange === 1 ? 'transpose.report.one' : 'edit.transpose.report', { n: r.outOfRange }) : '' });
    }
    var up = button(t('edit.transpose.up'), 'edit.transpose.up', function (e) { move(1, e.shiftKey ? 'octave' : 'note'); }, 'half', 'up');
    var down = button(t('edit.transpose.down'), 'edit.transpose.down', function (e) { move(-1, e.shiftKey ? 'octave' : 'note'); }, 'half', 'down');
    var moveCard = h(doc, 'div', { class: 'note-card tool-card tool-move' }, [
      h(doc, 'div', { class: 'note-card-title', text: t('tools.move') }),
      h(doc, 'div', { class: 'tool-pair' }, [up, down]),
      h(doc, 'p', { class: 'note-more', text: t('tools.move-hint') })
    ]);

    // ---- tidy timing
    var GRIDS = ['beat', 'half', 'quarter'];
    var AMOUNTS = ['full', 'half'];
    var gridButtons = GRIDS.map(function (g) {
      return segment(t('tools.grid.' + g), 'grid', g, 'edit.tidy.grid', function (v) { grid = v; });
    });
    var amountButtons = AMOUNTS.map(function (a) {
      return segment(t('tools.amount.' + a), 'amount', a, 'edit.tidy.amount', function (v) { amount = v; });
    });
    var tidyButton = h(doc, 'button', { class: 'button primary tidy-button', type: 'button', 'data-help': 'edit.tidy', on: { click: tidyNow } });
    function tidyNow() {
      var picks = chosen();
      if (!picks.length) return;
      var r = tools.tidy(song(), pi(), picks, { grid: grid, amount: amount });
      if (!r.moved) { store.set({ notice: t('tools.already-tidy') }); return; }
      o.editBlock(function (parts) {
        r.changes.forEach(function (c) { var n = parts[c.part][c.index]; n.row = c.row; n.length = c.length; delete n.fill; });
      });
      store.set({ notice: t(r.moved === 1 ? 'tools.tidied.one' : 'tools.tidied', { n: r.moved }) });
    }
    var tidyCard = h(doc, 'div', { class: 'note-card tool-card tool-tidy', 'data-help': 'edit.tidy' }, [
      h(doc, 'div', { class: 'note-card-title', text: t('edit.tidy') }),
      h(doc, 'p', { class: 'note-more', text: t('tools.tidy-hint') }),
      h(doc, 'span', { class: 'note-label', text: t('tools.grid') }),
      h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('tools.grid'), 'data-help': 'edit.tidy.grid' }, gridButtons),
      h(doc, 'span', { class: 'note-label', text: t('tools.amount') }),
      // With several notes chosen How much and the Tidy button share a row (board desktop-149: a compact panel).
      h(doc, 'div', { class: 'tidy-go' }, [
        h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('tools.amount'), 'data-help': 'edit.tidy.amount' }, amountButtons),
        tidyButton
      ])
    ]);

    // ---- recording
    var keep = h(doc, 'button', {
      class: 'pill keep-timing', type: 'button', 'aria-pressed': 'false', 'data-help': 'simple.record.keep-timing',
      on: { click: function () { store.set({ keepTiming: !store.state.keepTiming }); } }
    }, [h(doc, 'span', { text: t('simple.record.keep-timing') }), h(doc, 'span', { class: 'switch', 'aria-hidden': 'true' })]);
    var keepText = h(doc, 'p', { class: 'note-more keep-text' });
    var recordCard = h(doc, 'div', { class: 'note-card tool-card tool-record', 'data-help': 'simple.record.keep-timing' }, [
      h(doc, 'div', { class: 'note-card-title', text: t('tools.recording') }), keep, keepText
    ]);

    var element = h(doc, 'div', { class: 'write-tools' }, [playCard, moveCard, tidyCard, recordCard]);

    function refresh() { update(store.state); }
    function update(state) {
      var picks = tools.chosen(state);
      var n = picks.length;
      var d = tools.describeSelection(state.song, store.patternIndex(), picks);
      var multi = state.selection.length >= 2;
      element.classList.toggle('multi', multi);
      head.hidden = !multi;
      if (multi) {
        selTitle.textContent = t('tools.selected', { n: n });
        selPart.textContent = d.part ? t('part.' + d.part) : '';
        selPart.style.color = d.part ? ({ tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)' })[d.part] : '';
      }
      // With nothing chosen only what works on nothing is shown: Play from here and Recording.
      playSel.hidden = n === 0;
      moveCard.hidden = tidyCard.hidden = n === 0;
      playSel.disabled = n === 0;
      up.disabled = down.disabled = tidyButton.disabled = n === 0;
      tidyButton.textContent = n === 1 ? t('tools.tidy.one') : t('tools.tidy', { n: n });
      gridButtons.forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-grid') === grid)); });
      amountButtons.forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-amount') === amount)); });
      keep.setAttribute('aria-pressed', String(state.keepTiming));
      keepText.textContent = t(state.keepTiming ? 'tools.keep-on' : 'tools.keep-off');
    }

    // Arrow up and down on the chosen notes are the shared layer's keys
    // (interact.js; the roll's adapter calls move).
    return { element: element, head: head, playCard: playCard, update: update, playFromHere: playFromHere, move: move };
  }

  // ---- the Tempo box with tap tempo (EDT-010), opened from Tempo in the top bar
  function attachTempoBox(readout, root, store, o) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t, tools = ui.writeTools;
    var box = null;
    var fitBox = null;      // the keep-on-screen rule for the box, run again when its content changes
    var taps = [];
    var slider = null;

    readout.setAttribute('tabindex', '0');
    readout.classList.add('opens');
    // On a phone the box is drawn into a page (spec.into) instead of hanging from a button; closing it clears the page's
    // place and tells the page (spec.onDone).
    var into = null, onDone = null;
    function close() {
      if (!box) return;
      if (into) {
        var done = onDone;
        ui.clear(into);
        into = null; onDone = null; box = null; taps = [];
        if (done) done();
        return;
      }
      var heldFocus = box.contains(doc.activeElement);
      if (box.parentNode) box.parentNode.removeChild(box);
      box = null;
      // Closed with the focus inside it, the focus goes back to what opened it (More, when that is hidden on a phone).
      if (heldFocus) {
        var back = anchor && anchor.isConnected && anchor.getClientRects().length ? anchor : root.querySelector('.more-button');
        if (back && back.getClientRects().length) back.focus();
      }
      taps = [];
      readout.setAttribute('aria-expanded', 'false');
    }
    // What the box changes: a step of the song ({ position, row }), whole
    // song or from there on (scope), and whether a change is there to remove.
    var target = null;
    var anchor = null;
    function firstStep(tp) { return tp.position === 0 && tp.row === 0; }
    // The change a tempo makes to a song (true if it changed it): the whole
    // song's, or from the step on.
    function tempoChange(tp, bpm) {
      if (tp.scope === 'song' || firstStep(tp)) {
        return function (s) {
          var had = tools.removeTempo(s, s.positions[0], 0);
          return tools.setSongTempo(s, bpm) || had;
        };
      }
      return function (s) { tools.setTrueTempo(s, s.positions[tp.position], tp.row, bpm); return true; };
    }
    // The tempo chosen, played true (EDT-020).
    function use(bpm) {
      var tp = target;
      var speed = tools.trueTempo(store.state.song, bpm).speed;
      if (tp.scope === 'song' || firstStep(tp)) {
        store.edit(tempoChange(tp, bpm), undefined, { id: 'history.step.speed', vars: { n: speed } });
      } else {
        store.edit(tempoChange(tp, bpm), { patterns: [store.state.song.positions[tp.position]] }, { id: 'history.step.speed', vars: { n: speed } });
      }
      close();
    }
    // While the song plays, the tempo shown is planned ahead, so Use is heard
    // at once (UIX-024; the transport's planAhead). Nothing changes until Use.
    function planShown(bpm) {
      if (o.transport && o.transport.planAhead) o.transport.planAhead(tempoChange({ position: target.position, row: target.row, scope: target.scope }, bpm));
    }
    function remove() {
      var tp = target;
      store.edit(function (s) { return tools.removeTempo(s, s.positions[tp.position], tp.row); }, { patterns: [store.state.song.positions[tp.position]] });
      close();
    }
    function draw() {
      var s = store.state.song;
      var now = tools.tempoAt(s, target.position, target.row);
      // Every tempo the player can play on the song's machine, slider and field alike (D0k, 6 December 2026).
      var range = tools.tempoRange(s);
      var SLIDER_MIN = range.lowest, SLIDER_MAX = range.highest;
      ui.clear(box);
      var out = h(doc, 'span', { class: 'tempo-value', text: ui.tracker.tempoText(s, tools.paceAt(s, target.position, target.row), now) });
      // The field takes an exact tempo, typed: the slider's steps are too fine to hit by hand over the whole range.
      var field = h(doc, 'input', {
        class: 'tempo-field', type: 'number', min: String(SLIDER_MIN), max: String(SLIDER_MAX), step: '1', value: String(Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, now))),
        'aria-label': t('simple.tempo'), 'data-help': 'simple.tempo'
      });
      field.addEventListener('change', function () {
        var v = Math.round(Number(field.value));
        if (!isFinite(v) || v < SLIDER_MIN || v > SLIDER_MAX) { field.value = slider.value; return; }
        use(v);
      });
      slider = h(doc, 'input', {
        class: 'tempo-slider', type: 'range', min: String(SLIDER_MIN), max: String(SLIDER_MAX), step: '1', value: String(Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, now))),
        'aria-label': t('simple.tempo'), 'data-help': 'simple.tempo'
      });
      slider.addEventListener('input', function () {
        out.textContent = t('transport.tempo.value', { bpm: Math.round(tools.trueTempo(store.state.song, Number(slider.value)).bpm) });
        field.value = slider.value;
        planShown(tools.trueTempo(store.state.song, Number(slider.value)).bpm);
      });
      slider.addEventListener('change', function () { use(tools.trueTempo(store.state.song, Number(slider.value)).bpm); });
      var dots = [0, 1, 2, 3].map(function (i) { return h(doc, 'span', { class: 'tap-dot' + (i < Math.min(4, taps.length) ? ' on' : ''), 'aria-hidden': 'true' }); });
      var tap = h(doc, 'button', {
        class: 'tap-button', type: 'button', 'data-help': 'tempo.tap',
        'aria-label': t('tempo.tap-here') + ' · ' + t('tempo.taps', { n: Math.min(4, taps.length) }),
        on: { click: function () { taps = tools.tapsAfter(taps, doc.defaultView.performance.now()); o.click(taps.length === 1); draw(); tap2.focus(); } }
      }, [h(doc, 'span', { text: t('tempo.tap-here') }), h(doc, 'span', { class: 'tap-dots' }, dots)]);
      var tap2 = tap;
      var children = [
        h(doc, 'div', { class: 'tempo-head' }, [h(doc, 'span', { class: 'key-title', text: t('tempo.title') }), h(doc, 'span', { class: 'tempo-hint', text: t('tempo.hint') })])
      ];
      if (target.choose && !firstStepOnly()) {
        children.push(h(doc, 'div', { class: 'segments tempo-scope', role: 'radiogroup', 'aria-label': t('tempo.scope'), 'data-help': 'tempo.scope' }, ['song', 'here'].map(function (name) {
          return h(doc, 'button', {
            class: 'segment', type: 'button', role: 'radio', 'data-scope': name, 'aria-checked': String(target.scope === name),
            text: t('tempo.scope.' + name), on: { click: function () { target.scope = name; draw(); } }
          });
        })));
      }
      children.push(h(doc, 'div', { class: 'tempo-row' }, [slider, out, field]), tap);
      var tapped = tools.tapTempo(taps);
      if (tapped) {
        var near = tools.trueTempo(s, tapped.bpm);
        near.bpm = Math.round(near.bpm);
        children.push(h(doc, 'p', { class: 'tempo-result', role: 'status', 'data-help': 'tempo.tap', text: t('tempo.result', { tapped: tapped.bpm }) }));
        children.push(h(doc, 'div', { class: 'tempo-actions' }, [
          h(doc, 'button', { class: 'button', type: 'button', text: t('tempo.cancel'), on: { click: close } }),
          h(doc, 'button', { class: 'button primary use-tempo', type: 'button', text: t('tempo.use', { bpm: near.bpm }), on: { click: function () { use(near.bpm); } } })
        ]));
        planShown(near.bpm);
      }
      if (target.exists) {
        children.push(h(doc, 'button', { class: 'button tempo-remove', type: 'button', 'data-help': 'tempo.remove', text: t('tempo.remove'), on: { click: remove } }));
      }
      children.forEach(function (c) { box.appendChild(c); });
      if (fitBox) fitBox();
    }
    // On the song's first step there is only the whole song to change.
    function firstStepOnly() { return firstStep(target); }
    // spec: { position, row, anchor (the element the box hangs from), choose
    // (offer the whole song or from here on) }.
    function openAt(spec) {
      var s = store.state.song;
      if (!(spec.into && spec.into === into)) close();
      var exists = tools.changesIn(s, s.positions[spec.position]).some(function (c) { return c.row === spec.row; });
      target = { position: spec.position, row: spec.row, choose: !!spec.choose, exists: exists, scope: firstStep(spec) ? 'song' : 'here' };
      if (spec.into) {
        into = spec.into; onDone = spec.onDone || null; anchor = into; box = into; fitBox = null;
        draw();
        return;
      }
      anchor = spec.anchor;
      box = h(doc, 'div', { class: 'tempo-box', role: 'dialog', 'aria-label': t('tempo.title'), 'data-help': 'tempo.tap' });
      root.appendChild(box);
      var boxEl = box;
      function place() {
        var z = ui.zoomOf ? ui.zoomOf(boxEl) : 1;
        var r = anchor.getBoundingClientRect();
        var rr = root.getBoundingClientRect();
        // Its own width, with 8 px of air at the right: a box placed past the edge would widen a touch screen's page,
        // and the keep-on-screen rule, measuring the widened page, would then leave it there. Lengths are in the
        // app's own pixels (the root's zoom, UIX-043).
        boxEl.style.left = Math.max(0, Math.min((r.left - rr.left) / z, rr.width / z - boxEl.offsetWidth - 8)) + 'px';
        boxEl.style.top = ((r.bottom - rr.top) / z + 6) + 'px';
        boxEl.style.right = ''; boxEl.style.bottom = '';
      }
      place();
      fitBox = ui.keepOnScreen ? ui.keepOnScreen(box, place) : null;
      if (anchor === readout) readout.setAttribute('aria-expanded', 'true');
      draw();
    }
    function open() {
      if (box && anchor === readout) { close(); return; }
      openAt({ position: store.state.position, row: store.state.row, anchor: readout, choose: true });
    }
    ui.tempoBox = { openAt: openAt, close: close };
    readout.addEventListener('click', open);
    readout.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) close(); });
    doc.addEventListener('pointerdown', function (e) { if (box && !into && !box.contains(e.target) && !readout.contains(e.target) && !(anchor && anchor.contains(e.target))) close(); });
    store.subscribe(function (state, changed) {
      if (box && changed.indexOf('view') !== -1 && state.view !== 'simple') close();
    });
  }

  // ---- the tempo changes of the block, as flags on a row above the roll
  // (simple-mode.md 2.3). The row is only there when the block has one; its
  // flags line up with the roll's steps and move with its sideways scroll.
  // -> { row, update(state, changed), setWidth(px), scrollTo(x) }
  function createTempoFlags(doc, store) {
    var h = ui.h, t = ui.t, tools = ui.writeTools;
    var strip = h(doc, 'div', { class: 'tempo-strip' });
    var row = h(doc, 'div', { class: 'tempo-row-flags', hidden: true, 'data-help': 'tempo.flag' }, [
      h(doc, 'span', { class: 'tempo-flags-label', text: t('tempo.title') }),
      h(doc, 'div', { class: 'tempo-flags-view' }, [strip])
    ]);
    var width = 0, scroll = 0;
    function place() {
      if (width) row.style.setProperty('--grid-w', width + 'px');
      row.style.setProperty('--scroll', (-scroll) + 'px');
    }
    function draw(state) {
      ui.clear(strip);
      var s = state.song;
      var pi = s.positions[state.position];
      var changes = state.view === 'simple' && s.patterns[pi] ? tools.changesIn(s, pi) : [];
      // A change on the song's first step is the song's own tempo, not a flag.
      if (state.position === 0) changes = changes.filter(function (c) { return c.row !== 0; });
      row.hidden = !changes.length;
      var n = s.patterns[pi].rows;
      changes.forEach(function (c) {
        var bpm = tools.tempoAt(s, state.position, c.row);
        var flag = h(doc, 'button', {
          class: 'tempo-flag', type: 'button', 'data-row': c.row, style: 'left: ' + (100 * c.row / n) + '%', 'data-help': 'tempo.flag',
          'aria-label': t('tempo.flag.aria', { bpm: bpm }), text: t('tempo.flag', { bpm: bpm })
        });
        flag.addEventListener('click', function () { ui.tempoBox.openAt({ position: store.state.position, row: c.row, anchor: flag }); });
        strip.appendChild(flag);
      });
    }
    return {
      row: row,
      update: function (state, changed) {
        if (!changed || changed.some(function (c) { return ['song', 'position', 'view', 'stage'].indexOf(c) !== -1; })) draw(state);
      },
      setWidth: function (px) { if (px !== width) { width = px; place(); } },
      scrollTo: function (x) { if (x !== scroll) { scroll = x; place(); } }
    };
  }

  // ---- recording (simple-mode.md 4.4) and the metronome
  // o: { transport, click, win, host } host: where the Replace or Add
  // question stands (an element with a position).
  function createRecorder(doc, store, o) {
    var h = ui.h, t = ui.t, tools = ui.writeTools;
    var win = o.win || doc.defaultView;
    var timers = [];
    var played = [];        // { note, on, off } in steps from the block's start
    var open = {};          // note -> its entry in played, while held
    var t0 = null;          // when the block's first step sounded (ms)
    var mode = 'add';
    var part = 'tune';
    var target = null;      // Pro: { channel } the grid column at the cursor the notes go into; Simple: null (the part)
    var sample = null;      // Pro: the instrument chosen when the recording began
    var block = 0;          // the pattern recorded into
    var rows = 0;
    var question = null;
    function song() { return store.state.song; }
    function clearTimers() { timers.forEach(function (id) { win.clearTimeout(id); }); timers = []; }
    function now() { return win.performance.now(); }
    function stepsNow() { return t0 === null ? 0 : (now() - t0) / tools.stepMs(song()); }

    function noteOn(note) {
      if (store.state.recording !== 'on' || t0 === null || open[note]) return false;
      var entry = { note: note, on: stepsNow(), off: null };
      played.push(entry);
      open[note] = entry;
      if (target) {
        var col = App.core.gridColumns(song())[target.channel];
        o.transport.soundLive({ channel: col ? col.channel : 0 }, sample === null ? { note: note } : { note: note, sample: sample });
      } else o.transport.soundLive(part, { row: 0, length: tools.countIn(song()).beats, note: note });
      return true;
    }
    function noteOff(note) {
      var entry = open[note];
      if (!entry) return;
      entry.off = stepsNow();
      delete open[note];
    }

    // While recording, the one input path (interact.js) hands the notes of a MIDI keyboard here.
    ui.interact.takeRecording({ on: noteOn, off: noteOff });
    // Keys of the computer keyboard while recording, asked by the screen they go to (a screen with nowhere to
    // write, such as Instrument Studio or the Chords stage, only plays them, as it does a MIDI keyboard's).
    var down = {};
    doc.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || ui.interact.noteDoes(store.state, ui.interact.noteScreen(doc)) !== 'record') return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var k = ui.tracker.plainKey ? ui.tracker.plainKey(e.key, e.code) : String(e.key).toLowerCase();
      var note = ui.interact.noteOfKey(e, store.state.octave);
      if (note === null) return;
      e.preventDefault();
      down[k] = note;
      noteOn(note);
    });
    doc.addEventListener('keyup', function (e) {
      var k = ui.tracker.plainKey ? ui.tracker.plainKey(e.key, e.code) : String(e.key).toLowerCase();
      if (down[k] === undefined) return;
      noteOff(down[k]);
      delete down[k];
    });

    function closeQuestion() { if (question && question.parentNode) question.parentNode.removeChild(question); question = null; }

    function finish(reachedRow) {
      var recorded = tools.fromPlayed(played.map(function (p) { return { note: p.note, on: p.on, off: p.off === null ? null : p.off }; }), {
        rows: rows, snap: tools.gridSnap(store.state, song()), keep: store.state.keepTiming,
        scaleLock: song().scaleLock === true, key: song().key
      });
      clearTimers();
      o.transport.closeMonitor();
      var n = recorded.length;
      var span = { from: 0, to: Math.max(0, reachedRow) };
      var into = target ? t('check.channel', { letter: ui.gridName(song(), target.channel) }) : t('part.' + part);
      var refused = null;
      var left = 0;
      if (n && target && ui.gridVirtualRefusal) {
        // Pro: on the virtual channel a note where there is no room is refused, as the tracker's Write refuses it (UIX-023).
        recorded = recorded.filter(function (x) {
          var why = ui.gridVirtualRefusal(store, target.channel, x.row);
          if (why && refused === null) refused = why;
          if (why) left++;
          return !why;
        });
        n = recorded.length;
      }
      if (n && target) {
        // Pro: into the channel at the cursor, one note at a time (tracker-model.js writeRecorded), one undo step.
        var ch = target.channel;
        store.edit(function (s) {
          n = ui.gridEdit(s, block, function (v) { return ui.tracker.writeRecorded(v, ch, recorded, mode, span, { sample: sample, song: s }); });
          return n > 0;
        }, { patterns: [block] }, { id: 'history.step.add-notes', vars: { pattern: ui.tracker.hex(block, 2) } });
      } else if (n) {
        store.edit(function (s) {
          var p = s.patterns[block];
          p.parts = p.parts || {};
          p.parts[part] = tools.mergeRecorded(p.parts[part] || [], recorded, mode, span);
          return true;
        }, { patterns: [block] });
      }
      played = []; open = {}; down = {}; t0 = null;
      store.set({
        recording: null, selection: [], note: null,
        // Some written and some left out: one notice with both (help text BY); none written: the room message alone.
        // One note written or left out takes its own row (help text BY: .one-in, .one-out, .one-both).
        notice: refused && n ? t('record.some-left-out' + (n === 1 ? (left === 1 ? '.one-both' : '.one-in') : (left === 1 ? '.one-out' : '')),
          { n: n, channel: into, m: left, why: refused })
          : refused || (n ? t(n === 1 ? 'record.done.one' : 'record.done', { n: n, part: into }) : t('record.nothing'))
      });
    }

    function abort() {
      clearTimers();
      closeQuestion();
      o.transport.closeMonitor();
      played = []; open = {}; down = {}; t0 = null;
      if (store.state.recording !== null) store.set({ recording: null });
    }

    // One bar of clicks, then the block plays and the notes are written.
    function begin() {
      var s = song();
      var cin = tools.countIn(s);
      store.set({ recording: 'count', notice: '' });
      o.transport.prepare().then(function () {
        if (store.state.recording !== 'count') return;
        var i = 0;
        (function beat() {
          if (store.state.recording !== 'count') return;
          if (i >= cin.beats) { go(); return; }
          o.click(i === 0);
          store.set({ countBeat: i + 1 });
          i += 1;
          timers.push(win.setTimeout(beat, cin.beatMs));
        })();
      }, function (error) { abort(); store.set({ notice: error && error.message ? error.message : String(error) }); });
    }
    function go() {
      played = []; open = {}; t0 = null;
      block = store.patternIndex();
      rows = song().patterns[block].rows;
      store.set({ recording: 'on', position: store.state.position, row: 0, countBeat: 0 });
      // If the block cannot play, there is nothing to record against.
      o.transport.playSpan(0, rows - 1, false).then(function (ok) { if (!ok && store.state.recording === 'on') abort(); });
    }

    // The clock starts when the block's first step is heard.
    store.subscribe(function (state, changed) {
      if (state.recording === 'on' && changed.indexOf('playRow') !== -1 && state.playRow !== null && t0 === null) {
        t0 = now() - state.playRow * tools.stepMs(state.song);
      }
      if (state.recording === 'on' && changed.indexOf('playing') !== -1 && !state.playing) {
        // The block ended, or Stop was pressed: what was played is written.
        var reached = t0 === null ? 0 : Math.min(rows - 1, Math.floor(stepsNow()));
        finish(reached);
      }
      if (state.recording !== null && changed.indexOf('stage') !== -1 && state.stage !== 'write') {
        if (state.recording === 'on') o.transport.stop(); else abort();
      }
    });

    function ask() {
      var hostBox = o.host.getBoundingClientRect();
      // On a phone the Keys box shows one button, so the Record choice itself has no box: the question stands under the Keys box.
      var anchor = (o.anchor.getClientRects().length ? o.anchor : (o.host.querySelector('.keys-box') || o.anchor)).getBoundingClientRect();
      var askId = target ? 'record.ask.pro' : 'record.ask';
      question = h(doc, 'div', { class: 'record-ask', role: 'dialog', 'aria-label': t(askId) }, [
        h(doc, 'p', { text: t(askId) }),
        h(doc, 'div', { class: 'tempo-actions' }, [
          h(doc, 'button', { class: 'button', type: 'button', text: t('record.cancel'), on: { click: function () { closeQuestion(); store.set({ recording: null }); } } }),
          h(doc, 'button', { class: 'button record-add', type: 'button', text: t('record.add'), on: { click: function () { choose('add'); } } }),
          h(doc, 'button', { class: 'button primary record-replace', type: 'button', text: t('record.replace'), on: { click: function () { choose('replace'); } } })
        ])
      ]);
      o.host.appendChild(question);
      question.style.left = Math.max(8, anchor.left - hostBox.left) + 'px';
      question.style.top = (anchor.bottom - hostBox.top + 6) + 'px';
      store.set({ recording: 'asking' });
      question.querySelector('.record-add').focus();
    }
    function choose(m) { mode = m; closeQuestion(); begin(); }

    // The Record button: starts, or stops what is going on.
    function toggle() {
      var state = store.state;
      if (state.recording === 'on') { o.transport.stop(); return; }
      if (state.recording !== null) { abort(); return; }
      if (state.playing) o.transport.stop();
      var existing;
      if (state.view === 'pro' && ui.gridPattern && ui.tracker && ui.tracker.writeRecorded) {
        // Pro: the channel at the cursor takes the notes, with the instrument chosen now.
        var grid = ui.gridPattern(store);
        target = { channel: Math.max(0, Math.min(grid.channels.length - 1, state.channel)) };
        sample = state.instrument === undefined ? null : state.instrument;
        existing = grid.channels[target.channel].filter(function (c) { return c && typeof c.note === 'number'; }).length;
      } else {
        target = null;
        part = state.part === 'drums' ? 'tune' : state.part;
        if (PARTS.indexOf(part) === -1) part = 'tune';
        existing = ((song().patterns[store.patternIndex()].parts || {})[part] || []).length;
      }
      if (existing) ask(); else { mode = 'add'; begin(); }
    }

    // Esc leaves a count-in or a question.
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && (store.state.recording === 'count' || store.state.recording === 'asking')) abort();
    });
    doc.addEventListener('pointerdown', function (e) {
      if (question && !question.contains(e.target) && e.target !== o.anchor && !o.anchor.contains(e.target) && !(e.target.closest && e.target.closest('.keys-box, .keys-menu'))) abort();
    });

    return {
      toggle: toggle, noteOn: noteOn, noteOff: noteOff,
      part: function () { return part; }
    };
  }

  // ---- the metronome (BGN-010): a click on each beat while music plays
  function attachMetronome(store, click) {
    store.subscribe(function (state, changed) {
      if (!state.metronome || !state.playing || state.playRow === null || changed.indexOf('playRow') === -1) return;
      var perBeat = state.song.rowsPerBeat > 0 ? state.song.rowsPerBeat : 4;
      var perBar = perBeat * (state.song.timeSignature ? state.song.timeSignature.beats : 4);
      if (state.playRow % perBeat === 0) click(state.playRow % perBar === 0);
    });
  }

  ui.createClicker = createClicker;
  ui.createWriteTools = createWriteTools;
  ui.attachTempoBox = attachTempoBox;
  ui.createTempoFlags = createTempoFlags;
  ui.createRecorder = createRecorder;
  ui.attachMetronome = attachMetronome;
})();
