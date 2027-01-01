// SPDX-License-Identifier: GPL-3.0-or-later
// The display modes of Pro view's Write stage (NOT-001, NOT-002, NOT-003,
// docs/15-notation-and-tab.md section 1; boards desktop-15-notation and
// desktop-17-split): Tracker, Piano roll, Notation and Split, all showing
// the same song with one cursor, one selection and one playhead (the
// store's); Tab (M4.18, NOT-006, board desktop-16-tab) the same way. Loaded
// with the Pro grid (the pro group); the notation files load the first
// time a score or a tab is shown.
//
//   App.ui.DISPLAY_MODES: the modes the switch offers, in order
//   App.ui.PANE_MODES: what a Split pane can show
//   App.ui.paneChoice(state, pane, mode) -> the store patch for choosing
//     `mode` in pane 'top' or 'bottom': the other pane's mode is swapped in
//     when it already shows that one
//   App.ui.modeForKey(event) -> the store patch a key asks for, or null:
//     Alt+1 Tracker, Alt+2 Piano roll, Alt+3 Notation, Alt+4 Split, Alt+5
//     Tab, Ctrl+\ swaps the Split panes
//   App.ui.statusHintId(mode) -> the status line's string id for a mode
//   App.ui.SCORE_KEYS: the keys the Score card offers, major then minor
//   App.ui.scoreChange(song, field, value) -> true if the song changed:
//     the Score card's settings, each kept to what the song model takes:
//     'timeSignature' { beats 1 to 32, unit 2, 4 or 8 }, 'rowsPerBeat' 1
//     to 64, 'key' { fifths -7 to 7, mode major or minor }
//   App.ui.createDisplayModes(doc, store, { tracker, onFailed }) ->
//     { element, link, update(state, changed) }: the area under the
//     toolbar, and the Link selection button for it
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var DISPLAY_MODES = ['tracker', 'roll', 'notation', 'tab', 'split'];
  // The smallest height of each Split pane, in CSS px [A: layout.md section 4 gives 320 for panes side by side; the
  // panes here are one over the other, and two of 320 do not fit a 768 high window, so this is a stand-in].
  var SPLIT_PANE_MIN = 120;
  var PANE_MODES = ['tracker', 'roll', 'notation', 'tab'];
  // Alt and a main-row digit: Chrome and Edge keep Ctrl and a digit for
  // their tabs (docs/15-notation-and-tab.md section 1).
  var KEYS = { 1: 'tracker', 2: 'roll', 3: 'notation', 4: 'split', 5: 'tab' };
  var STATUS = { notation: 'notation.status', split: 'display.status', tab: 'tab.status' };

  function paneChoice(state, pane, mode) {
    var other = pane === 'top' ? 'splitBottom' : 'splitTop';
    var mine = pane === 'top' ? 'splitTop' : 'splitBottom';
    var patch = {};
    if (state[other] === mode) patch[other] = state[mine];
    patch[mine] = mode;
    return patch;
  }

  function modeForKey(e) {
    if (e.shiftKey) return null;
    if ((e.ctrlKey || e.metaKey) && !e.altKey) return e.key === '\\' || e.code === 'Backslash' ? 'swap' : null;
    if (!e.altKey || e.ctrlKey || e.metaKey) return null;
    var digit = /^Digit([0-9])$/.exec(e.code || '');
    var n = digit ? digit[1] : e.key;
    return KEYS[n] ? { displayMode: KEYS[n] } : null;
  }

  var SCORE_KEYS = ['major', 'minor'].reduce(function (list, mode) {
    for (var f = -7; f <= 7; f++) list.push(Object.freeze({ fifths: f, mode: mode }));
    return list;
  }, []);
  var whole = function (v, lo, hi) { return typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi; };

  // The ranges are the song model's (src/core/song.js validateSong).
  function scoreChange(song, field, value) {
    var v = value;
    if (field === 'timeSignature') {
      if (!v || !whole(v.beats, 1, 32) || [2, 4, 8].indexOf(v.unit) === -1) return false;
      var ts = song.timeSignature || { beats: 4, unit: 4 };
      if (ts.beats === v.beats && ts.unit === v.unit) return false;
      song.timeSignature = { beats: v.beats, unit: v.unit };
      return true;
    }
    if (field === 'rowsPerBeat') {
      if (!whole(v, 1, 64) || (song.rowsPerBeat || 4) === v) return false;
      song.rowsPerBeat = v;
      return true;
    }
    if (field === 'key') {
      if (!v || !whole(v.fifths, -7, 7) || (v.mode !== 'major' && v.mode !== 'minor')) return false;
      var k = song.key || { fifths: 0, mode: 'major' };
      if (k.fifths === v.fifths && k.mode === v.mode && !song.keyUnknown) return false;
      song.key = { fifths: v.fifths, mode: v.mode };
      delete song.keyUnknown;
      return true;
    }
    return false;
  }

  // ---- the mode remembered per song and per layout class (NOT-001)
  // Kept in the song's meta, so it goes with the song's file; it is a view
  // setting, so it makes no undo step. A song with none takes the view's
  // default: Piano roll in Simple, Tracker in Pro.
  var LAYOUT_CLASSES = ['desktop', 'tablet', 'phone'];

  function displayModeFor(song, layoutClass, view) {
    var saved = song && song.meta && song.meta.displayModes && song.meta.displayModes[layoutClass];
    if (typeof saved === 'string' && DISPLAY_MODES.indexOf(saved) !== -1) return saved;
    return view === 'simple' ? 'roll' : 'tracker';
  }

  function rememberDisplayMode(song, layoutClass, mode) {
    if (!song || !song.meta || LAYOUT_CLASSES.indexOf(layoutClass) === -1 || DISPLAY_MODES.indexOf(mode) === -1) return false;
    var kept = song.meta.displayModes;
    if (kept && kept[layoutClass] === mode) return false;
    if (!kept || typeof kept !== 'object') kept = song.meta.displayModes = {};
    kept[layoutClass] = mode;
    return true;
  }

  // Keeps the store's mode and the song's memory of it together: a choice is
  // remembered; another song, layout class or view brings back its mode.
  function keepDisplayMode(store) {
    var applying = false;
    function bring(state) {
      if (state.view !== 'pro') return;
      var want = displayModeFor(state.song, state.layoutClass, state.view);
      if (want === state.displayMode) return;
      applying = true;
      try { store.set({ displayMode: want }); } finally { applying = false; }
    }
    var first = store.state;
    if (first.song && first.song.meta && first.song.meta.displayModes && first.song.meta.displayModes[first.layoutClass]) bring(first);
    else if (first.displayMode !== displayModeFor(first.song, first.layoutClass, first.view)) rememberDisplayMode(first.song, first.layoutClass, first.displayMode);
    store.subscribe(function (state, changed) {
      if (applying) return;
      if (changed.indexOf('song') !== -1 || changed.indexOf('layoutClass') !== -1) bring(state);
      else if (changed.indexOf('displayMode') === -1) { if (changed.indexOf('view') !== -1) bring(state); }
      else {
        rememberDisplayMode(state.song, state.layoutClass, state.displayMode);
      }
    });
  }

  function statusHintId(mode) { return STATUS[mode] || 'status.hint.write-tracker'; }

  function createDisplayModes(doc, store, options) {
    var o = options || {};
    var h = ui.h, t = ui.t;
    keepDisplayMode(store);
    var linked = function () { return store.state.displayMode !== 'split' || store.state.linkSelection; };

    // The views: one tracker grid (moved to where it is shown); a piano
    // roll and a score for each place that shows one.
    var views = { roll: {}, notation: {}, tab: {} };
    var notationLoading = null;
    function view(mode, slot) {
      if (mode === 'tracker') return { element: o.tracker, update: function () {} };
      if (views[mode][slot]) return views[mode][slot];
      if (mode === 'roll') return (views.roll[slot] = ui.createProRoll(doc, store, { linked: linked, zoom: slot === 'main' ? 'pro-roll' : null, onNote: o.onNote }));
      if (!ui.createNotationView || !ui.createTabView) { loadNotation(); return null; }
      if (mode === 'tab') {
        views.tab[slot] = ui.createTabView(doc, store, { linked: linked, fit: slot !== 'main', pane: slot !== 'main' ? split : null, onNote: o.onNote, follow: tabFollowing, pauseFollow: pauseTabFollow });
        if (views.tab[slot].cards) cards.mountTab(views.tab[slot].cards);
        return views.tab[slot];
      }
      return (views.notation[slot] = ui.createNotationView(doc, store, { linked: linked, fit: slot !== 'main', pane: slot !== 'main' ? split : null, onNote: o.onNote }));
    }
    function loadNotation() {
      if (notationLoading) return;
      notationLoading = App.load('notation').then(function () { update(store.state, null); }, function (e) {
        notationLoading = null;
        if (o.onFailed) o.onFailed(e);
      });
    }

    // The Piano roll's zoom buttons (interaction.md 1.7), in the toolbar while it is shown on its own.
    var rollZoom = ui.interact ? ui.interact.zoomTools(doc, 'pro-roll', { cls: 'proroll-zoom' }) : null;

    var link = h(doc, 'button', {
      class: 'segment split-link', type: 'button', 'data-help': 'split.link', hidden: true,
      on: { click: function () { store.set({ linkSelection: !store.state.linkSelection }); } }
    }, [ui.icon(doc, 'tick', 12), h(doc, 'span', { text: t('split.link') })]);

    // Follow, in the mode row beside New while Tab is shown (board
    // desktop-16-tab): the tab scrolls to keep the playing place in sight.
    // It is the shared Follow switch (NOT-002): a hand scroll in the tab
    // while the song plays pauses following in every view until Follow is
    // pressed again or Play starts the song again (UIX-015).
    function pauseTabFollow() { ui.pauseFollow(store); }
    function tabFollowing() { return ui.following(store.state); }
    var follow = ui.followSwitch(doc, store, { class: 'segment notation-follow tab-follow', 'data-help': 'notation.follow', hidden: true },
      [ui.icon(doc, 'tick', 12), h(doc, 'span', { text: t('notation.follow') })]);

    function paneHeader(pane) {
      var key = pane === 'top' ? 'splitTop' : 'splitBottom';
      var buttons = PANE_MODES.map(function (mode) {
        var b = h(doc, 'button', {
          class: 'segment', type: 'button', role: 'radio', 'aria-checked': 'false', 'data-help': 'split.' + pane, 'data-mode': mode,
          on: { click: function () { store.set(paneChoice(store.state, pane, mode)); } }
        }, [h(doc, 'span', { text: t('write.mode.' + mode) })]);
        return { mode: mode, button: b };
      });
      var group = h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('split.' + pane) }, buttons.map(function (x) { return x.button; }));
      var head = h(doc, 'div', { class: 'pane-head' }, [h(doc, 'span', { class: 'pane-title', text: t('split.' + pane) }), h(doc, 'span', { class: 'grow' }), group]);
      return {
        element: head,
        update: function (state) { buttons.forEach(function (x) { x.button.setAttribute('aria-checked', String(state[key] === x.mode)); }); }
      };
    }

    var main = h(doc, 'div', { class: 'mode-pane mode-main' });
    var topHead = paneHeader('top');
    var bottomHead = paneHeader('bottom');
    var topBody = h(doc, 'div', { class: 'pane-body' });
    var bottomBody = h(doc, 'div', { class: 'pane-body' });
    var top = h(doc, 'section', { class: 'mode-pane split-pane', 'aria-label': t('split.top') }, [topHead.element, topBody]);
    var bottom = h(doc, 'section', { class: 'mode-pane split-pane', 'aria-label': t('split.bottom') }, [bottomHead.element, bottomBody]);
    var handle = h(doc, 'div', { class: 'split-handle' });
    var split = h(doc, 'div', { class: 'split', hidden: true }, [top, handle, bottom]);
    // The edge between the two panes (layout.md section 4): dragged, moved by keys, double-clicked for half and half;
    // its size (the lower pane's height) is kept with the panel sizes. Each pane keeps its smallest.
    if (ui.sizeEdge) {
      var splitEdge = ui.sizeEdge(doc, doc.defaultView, store, {
        name: 'split', label: t('panel.edge.split'),
        range: function () {
          var total = split.hidden ? 0 : split.clientHeight - handle.offsetHeight;
          if (!(total > 0)) return null;
          var most = Math.max(SPLIT_PANE_MIN, total - SPLIT_PANE_MIN);
          return { min: Math.min(SPLIT_PANE_MIN, most), max: most };
        },
        now: function () { return bottom.offsetHeight; },
        show: function (px) { bottom.style.flex = px === null ? '' : '0 0 ' + px + 'px'; }
      });
      handle.appendChild(splitEdge);
    }
    var element = h(doc, 'div', { class: 'display-modes' }, [main, split]);

    // Puts the view for `mode` into `body`, alone.
    function show(body, mode, slot) {
      var v = view(mode, slot);
      var el = v ? v.element : null;
      if (el && el.parentNode !== body) body.appendChild(el);
      Array.prototype.slice.call(body.children).forEach(function (c) { c.hidden = c !== el; });
      return v;
    }

    function update(state, changed) {
      var mode = DISPLAY_MODES.indexOf(state.displayMode) === -1 ? 'tracker' : state.displayMode;
      var isSplit = mode === 'split';
      element.setAttribute('data-mode', mode);
      // The toolbar and the inspector follow the mode (display-modes.css, with the Pro view's mark).
      var app = element.closest ? element.closest('#app') : null;
      if (app) app.setAttribute('data-display', mode);
      split.hidden = !isSplit;
      main.hidden = isSplit;
      if (isSplit && splitEdge) splitEdge.show();
      link.hidden = !isSplit;
      follow.hidden = mode !== 'tab';
      if (rollZoom) rollZoom.hidden = mode !== 'roll' || state.proLayout === 'timeline';
      link.setAttribute('aria-pressed', String(!!state.linkSelection));
      var shown = [];
      if (isSplit) {
        topHead.update(state);
        bottomHead.update(state);
        shown.push(show(topBody, state.splitTop, 'top'));
        shown.push(show(bottomBody, state.splitBottom, 'bottom'));
      } else {
        shown.push(show(main, mode, 'main'));
      }
      shown.forEach(function (v) { if (v) v.update(state, changed); });
      cards.update(state, shownScore(state));
    }

    // The score on screen, if any: the main one, or a Split pane's.
    function shownScore(state) {
      var slot = state.displayMode === 'notation' ? 'main'
        : state.displayMode !== 'split' ? null
          : state.splitTop === 'notation' ? 'top' : state.splitBottom === 'notation' ? 'bottom' : null;
      return slot ? views.notation[slot] || null : null;
    }
    var cards = createCards(doc, store);

    doc.addEventListener('keydown', function (event) {
      var state = store.state;
      if (state.view !== 'pro' || state.stage !== 'write' || state.start) return;
      var want = modeForKey(event);
      if (!want) return;
      event.preventDefault();
      if (want === 'swap') {
        if (state.displayMode === 'split') store.set({ splitTop: state.splitBottom, splitBottom: state.splitTop });
        return;
      }
      store.set(want);
    });

    return { element: element, link: link, follow: follow, rollZoom: rollZoom, cards: cards.element, update: update };
  }

  // ---- the inspector's cards in Notation and Split (boards desktop-15 and
  // desktop-17): Selected note, Score and Staves; in Split, Selected note
  // with its place in each mode, and what Split does.
  function stepOf(song, position, row) {
    var step = 0;
    for (var i = 0; i < position && i < song.positions.length; i++) step += song.patterns[song.positions[i]].rows;
    return step + row;
  }
  // The note at the cursor on its channel, or the one sounding into it.
  function cursorNote(song, state) {
    var p = song.patterns[song.positions[state.position]];
    var col = p && App.core.positionCells(p)[state.channel];
    for (var r = state.row; col && r >= 0; r--) {
      var c = col[r];
      if (c && c.note !== undefined) return typeof c.note === 'number' ? { note: c.note, sample: App.core.cellInstrument(song, c), row: r } : null;
    }
    return null;
  }

  function createCards(doc, store) {
    var h = ui.h, t = ui.t;
    var hex = function (n, d) { return ui.tracker.hex(n, d); };
    function valueLine(label, help, mono) {
      var value = h(doc, 'span', { class: 'value' + (mono ? ' mono' : '') });
      return { value: value, element: h(doc, 'div', { class: 'value-line', 'data-help': help }, [h(doc, 'span', { class: 'value-label', text: label }), value]) };
    }
    function tick(label, help, onChange) {
      var input = h(doc, 'input', { type: 'checkbox', on: { change: function () { onChange(input.checked); } } });
      return { input: input, element: h(doc, 'label', { class: 'tick-line', 'data-help': help }, [input, h(doc, 'span', { text: label })]) };
    }

    // Selected note
    var noteTitle = h(doc, 'span', { class: 'card-title', 'data-help': 'notation.selected', text: t('notation.selected') });
    var noteValue = h(doc, 'span', { class: 'note-summary mono' });
    var barBeat = valueLine(t('notation.bar-beat'), 'notation.bar-beat', true);
    var tracker = valueLine(t('notation.tracker-ref'), 'notation.tracker-ref', true);
    var instrument = valueLine(t('inspector.instrument'), 'inspector.instrument', false);
    var inNotation = valueLine(t('write.mode.notation'), 'split.ref', true);
    var inTracker = valueLine(t('write.mode.tracker'), 'split.ref', true);
    var selectedCard = h(doc, 'div', { class: 'card notation-selected' }, [
      h(doc, 'div', { class: 'card-head' }, [noteTitle, noteValue]),
      barBeat.element, tracker.element, instrument.element, inNotation.element, inTracker.element
    ]);

    // Score: each setting an undoable edit of the song (ruling of 30
    // November 2026), as the tempo box and Key and time do.
    function setting(field, value) {
      return store.edit(function (song) { return scoreChange(song, field, value); });
    }
    function field(label, help, controls) {
      return h(doc, 'label', { class: 'value-line score-setting', 'data-help': help }, [h(doc, 'span', { class: 'value-label', text: label }), h(doc, 'span', { class: 'grow' })].concat(controls));
    }
    // normal: its value for Back to normal (interaction.md 1.8).
    function number(lo, hi, help, onChange, normal) {
      var input = h(doc, 'input', { class: 'score-number value-field', type: 'number', min: String(lo), max: String(hi), step: '1', 'data-normal': String(normal), 'aria-label': t(help) });
      input.addEventListener('change', function () { onChange(Number(input.value)); });
      return input;
    }
    var beatsIn = number(1, 32, 'notation.time-signature', function (v) {
      var ts = store.state.song.timeSignature || { beats: 4, unit: 4 };
      if (!setting('timeSignature', { beats: v, unit: ts.unit })) cards.refresh();
    }, 4);
    var unitIn = h(doc, 'select', { class: 'score-select mono', 'aria-label': t('notation.time-signature') }, [2, 4, 8].map(function (u) {
      return h(doc, 'option', { value: String(u), text: String(u) });
    }));
    unitIn.addEventListener('change', function () {
      var ts = store.state.song.timeSignature || { beats: 4, unit: 4 };
      setting('timeSignature', { beats: ts.beats, unit: Number(unitIn.value) });
    });
    var perBeatIn = number(1, 64, 'notation.rows-per-beat', function (v) { if (!setting('rowsPerBeat', v)) cards.refresh(); }, 4);
    var keyIn = h(doc, 'select', { class: 'score-select', 'aria-label': t('notation.key') }, SCORE_KEYS.map(function (k, i) {
      var name = ui.simpleModel.keyName(k);
      return h(doc, 'option', { value: String(i), text: t('simple.key.' + name.mode, { note: name.note }) });
    }));
    keyIn.addEventListener('change', function () { setting('key', SCORE_KEYS[Number(keyIn.value)]); });
    var timeSig = { element: field(t('notation.time-signature'), 'notation.time-signature', [beatsIn, h(doc, 'span', { class: 'score-slash', text: '/' }), unitIn]) };
    var perBeat = { element: field(t('notation.rows-per-beat'), 'notation.rows-per-beat', [perBeatIn]) };
    var key = { element: field(t('notation.key'), 'notation.key', [keyIn]) };
    var colour = tick(t('notation.colour'), 'notation.colour', function (on) { store.set({ colourNotes: on }); });
    var guess = tick(t('notation.chord-guess'), 'notation.chord-guess', function (on) { store.set({ chordGuess: on }); });
    var scoreCard = h(doc, 'div', { class: 'card notation-score' }, [
      h(doc, 'div', { class: 'card-heading', text: t('notation.score') }),
      timeSig.element, perBeat.element, key.element, colour.element, guess.element
    ]);

    // Staves
    var staffList = h(doc, 'div', { class: 'staff-list' });
    var stavesCard = h(doc, 'div', { class: 'card notation-staves', 'data-help': 'notation.staves' }, [
      h(doc, 'div', { class: 'card-heading', text: t('notation.staves') }), staffList
    ]);
    var stavesShown = null;

    var splitCard = h(doc, 'div', { class: 'card split-help', 'data-help': 'split.link' }, [h(doc, 'p', { class: 'card-text', text: t('split.help') })]);
    // Tab brings its own cards (tab-view.js), put here when it is first shown.
    var tabSlot = h(doc, 'div', { class: 'tab-slot', hidden: true });
    var element = h(doc, 'div', { class: 'notation-cards' }, [selectedCard, scoreCard, stavesCard, splitCard, tabSlot]);

    function update(state, view) {
      var isSplit = state.displayMode === 'split';
      var isTab = state.displayMode === 'tab';
      tabSlot.hidden = !isTab;
      [selectedCard, scoreCard, stavesCard, splitCard].forEach(function (c) { if (isTab) c.hidden = true; });
      if (state.displayMode !== 'notation' && !isSplit) return;
      selectedCard.hidden = false;
      var song = state.song;
      var ts = song.timeSignature && song.timeSignature.beats > 0 ? song.timeSignature : { beats: 4, unit: 4 };
      var rpb = song.rowsPerBeat > 0 ? song.rowsPerBeat : 4;
      var perBar = ts.beats * rpb;
      var picked = view ? view.selected() : null;
      var cell = cursorNote(song, state);
      var step = picked ? picked.step : stepOf(song, state.position, state.row);
      var midi = picked ? picked.note : cell ? cell.note : null;
      var name = picked && picked.drum ? t('part.drums') : midi === null || midi === undefined ? ui.tracker.EMPTY.note : ui.tracker.noteName(midi);
      var length = picked && !isSplit ? t('notation.value.' + picked.value) : null;
      if (length && picked.dots) length = t('notation.value.dotted', { value: length });
      noteValue.textContent = length ? t('notation.selected.value', { note: name, length: length }) : name;
      var where = { bar: Math.floor(step / perBar) + 1, beat: Math.floor((step % perBar) / rpb) + 1 };
      var trackerText = t('notation.tracker-ref.value', { row: hex(state.row, 2), ch: ui.channelLetter(song, state.channel) });
      barBeat.value.textContent = t('notation.bar-beat.value', where);
      tracker.value.textContent = trackerText;
      inNotation.value.textContent = t('split.where.notation', where);
      inTracker.value.textContent = trackerText;
      var cellInst = cell ? App.core.cellInstrument(song, cell) : undefined;
      var sample = typeof cellInst === 'number' ? App.core.instrumentOf(song, cellInst) : null;
      instrument.value.textContent = sample ? hex(App.core.instrumentPlace(song, cellInst), 2) + ' ' + (sample.name || '') : ui.tracker.EMPTY.instrument;
      barBeat.element.hidden = isSplit;
      tracker.element.hidden = isSplit;
      instrument.element.hidden = isSplit;
      inNotation.element.hidden = !isSplit;
      inTracker.element.hidden = !isSplit;
      scoreCard.hidden = isSplit;
      stavesCard.hidden = isSplit;
      splitCard.hidden = !isSplit;
      if (isSplit) return;

      beatsIn.value = String(ts.beats);
      unitIn.value = String(ts.unit);
      perBeatIn.value = String(rpb);
      var sk = song.key || { fifths: 0, mode: 'major' };
      keyIn.value = String((sk.mode === 'minor' ? 15 : 0) + sk.fifths + 7);
      colour.input.checked = !!state.colourNotes;
      guess.input.checked = state.chordGuess !== false;

      var staves = view ? view.staves() : [];
      var shownKey = JSON.stringify([staves, state.hiddenStaves, staves.map(function (s) { return view.label(s.id); })]);
      if (shownKey === stavesShown) return;
      stavesShown = shownKey;
      ui.clear(staffList);
      staves.forEach(function (s) {
        var ch = /^[A-D]$/.test(s.id);
        var label = ch ? t('notation.staff', { ch: s.id, part: view.label(s.id) }) : view.label(s.id);
        var line = tick(label, 'notation.staff', function (on) {
          var hidden = Object.assign({}, store.state.hiddenStaves);
          if (on) delete hidden[s.id]; else hidden[s.id] = true;
          store.set({ hiddenStaves: hidden });
        });
        line.input.checked = !state.hiddenStaves[s.id];
        line.element.style.setProperty('--part', 'var(--part-' + (App.notation && App.notation.staffPart ? App.notation.staffPart(s.id) : 1) + ')');
        line.element.appendChild(h(doc, 'span', { class: 'grow' }));
        line.element.appendChild(h(doc, 'span', { class: 'staff-clef', text: t('notation.clef.' + s.clef) }));
        staffList.appendChild(line.element);
      });
    }

    var cards = { refresh: function () { stavesShown = null; update(store.state, last); } };
    var last = null;
    return {
      element: element,
      update: function (state, view) { last = view; update(state, view); },
      mountTab: function (el) { if (el.parentNode !== tabSlot) tabSlot.appendChild(el); }
    };
  }

  ui.SCORE_KEYS = SCORE_KEYS;
  ui.scoreChange = scoreChange;
  ui.displayModeFor = displayModeFor;
  ui.rememberDisplayMode = rememberDisplayMode;
  ui.keepDisplayMode = keepDisplayMode;
  ui.DISPLAY_MODES = DISPLAY_MODES;
  ui.PANE_MODES = PANE_MODES;
  ui.paneChoice = paneChoice;
  ui.modeForKey = modeForKey;
  ui.statusHintId = statusHintId;
  ui.createDisplayModes = createDisplayModes;
})();
