// SPDX-License-Identifier: GPL-3.0-or-later
// The Notation display mode (NOT-001..005; docs/15-notation-and-tab.md
// sections 1, 3 and 5; boards desktop-15-notation, desktop-17-split,
// phone-07-notation): the song as a score, drawn from the score model
// (src/notation/score.js) with the drawing library (render.js), the shared
// playhead and selection on it, and notes entered from the duration bar,
// the keys and the mouse (entry.js), each an undoable edit of the song.
// Loaded on first use with the notation group.
//
//   App.ui.createNotationView(doc, store, { linked(), fit, onNote(cell,
//     channel) }) -> { element, update(state, changed), stale(), drawing(),
//     selected() -> { staff, step, value, dots, note } or null, staves() ->
//     [{ id, clef }] of the score (hidden ones too) }
//     linked(): whether picking a note here moves the shared cursor (Split
//     view's Link selection); true when left out.
//     fit: a Split pane: no bar, and only whole staves shown (the score
//     made smaller when one line of staves is taller than the pane).
//     onNote: sounds a note entered on a channel.
//
// Our own rules:
// - The whole song once through, as the score model gives it; redrawn when
//   the song, the staves shown, the colours or the size change.
// - Staff names: a channel's is the name of the sound it plays most (its
//   letter when it names none); a part's is the part's name.
// - Each measure is labelled with its number and the block it starts in.
// - The selected note is the one sounding at the cursor on the cursor's
//   channel's staff (in a song written in parts, the first part's sounding
//   there); it is drawn in the accent colour with a ring. Picking a note
//   moves the cursor to its start (song order entry, row, and the channel
//   of a channel's staff). With Link selection off the pick stays here.
// - Typed and placed notes go to the entry staff: the one last picked or
//   moved to with Up and Down, else the cursor's channel's (the Tune in a
//   song of parts). A letter enters a note of the chosen length at the
//   cursor and moves the cursor past it; + and - raise and lower the note
//   at or before the cursor, Ctrl+Up and Ctrl+Down by an octave; 0 enters
//   a rest; T ties on the note before; Left and Right move by the chosen
//   length (Shift chooses rows as the grid does). Typing needs Edit mode,
//   as the grid does.
// - A click on an empty place of a staff enters a note of the chosen
//   length there, its start at the chosen length's step (a beat at most);
//   a note dragged up or down takes the pitch of the line it is let go on.
// - On a phone the pad under the score (the lengths, a rest, the octave's
//   keys) enters notes at the cursor, and a finger on the staff places the
//   cursor, never a note. A tablet's duration bar has 44 px buttons.
// - The playhead is drawn at the step playing, or at the cursor while
//   stopped; Follow keeps it in view.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var notation = App.notation;

  var REDRAW_PX = 24;   // a width change smaller than this keeps the drawing [A: under one note's room]
  var DRAG_PX = 4;      // a press moved further than this up or down is a drag [A: half a staff space]
  var LETTERS = ['A', 'B', 'C', 'D'];
  var PARTS = ['tune', 'chords', 'bass'];
  var HELP = { whole: 'notation.dur.whole', half: 'notation.dur.half', quarter: 'notation.dur.quarter', eighth: 'notation.dur.eighth', '16th': 'notation.dur.sixteenth' };
  var SVG = 'http://www.w3.org/2000/svg';

  // The duration bar's pictures: our own simple drawings on a 20 by 20 grid.
  var HEAD = 'M4.6 14.2c0-1.9 2.2-3.4 4.4-3.4 1.6 0 2.5.8 2.5 2 0 1.9-2.2 3.4-4.4 3.4-1.6 0-2.5-.8-2.5-2z';
  var PICTURES = {
    whole: [['path', { d: 'M3.5 11c0-2 3-3.2 6.5-3.2s6.5 1.2 6.5 3.2-3 3.2-6.5 3.2S3.5 13 3.5 11z', fill: 'none', 'stroke-width': '1.6' }]],
    half: [['path', { d: HEAD, fill: 'none', 'stroke-width': '1.4' }], ['path', { d: 'M11.4 13V2.5', 'stroke-width': '1.4' }]],
    quarter: [['path', { d: HEAD }], ['path', { d: 'M11.4 13V2.5', 'stroke-width': '1.4' }]],
    eighth: [['path', { d: HEAD }], ['path', { d: 'M11.4 13V2.5c1 2.4 4.4 3.2 3.4 7', fill: 'none', 'stroke-width': '1.4' }]],
    '16th': [['path', { d: HEAD }], ['path', { d: 'M11.4 13V2.5c1 2 4.4 2.6 3.6 5.6M11.4 6.5c1 2 4.4 2.6 3.6 5.6', fill: 'none', 'stroke-width': '1.4' }]],
    dot: [['circle', { cx: '10', cy: '12', r: '2' }]],
    sharp: [['path', { d: 'M8 3v14M12 3v14M5.5 8.5l9-2M5.5 13.5l9-2', fill: 'none', 'stroke-width': '1.4' }]],
    flat: [['path', { d: 'M7 2.5V16c3.5-1.6 6-3.4 6-5.4 0-1.8-2.6-2.2-6-.4', fill: 'none', 'stroke-width': '1.4' }]],
    natural: [['path', { d: 'M7 3v11l6-1.6M13 17V6l-6 1.6', fill: 'none', 'stroke-width': '1.4' }]],
    rest: [['path', { d: 'M8 3l4 4.5-3 3.5 4 4.5c-2-1-4-.6-3.6 1.5', fill: 'none', 'stroke-width': '1.5' }]],
    tie: [['path', { d: 'M3 9c3 5 11 5 14 0', fill: 'none', 'stroke-width': '1.6' }]]
  };

  function picture(doc, name) {
    var svg = doc.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'entry-picture');
    PICTURES[name].forEach(function (p) {
      var el = doc.createElementNS(SVG, p[0]);
      el.setAttribute('fill', 'currentColor');
      el.setAttribute('stroke', 'currentColor');
      el.setAttribute('stroke-width', '0');
      Object.keys(p[1]).forEach(function (k) { el.setAttribute(k, p[1][k]); });
      svg.appendChild(el);
    });
    return svg;
  }

  var hex2 = App.core.small.hex2;

  function createNotationView(doc, store, options) {
    var o = options || {};
    var h = ui.h, t = ui.t;
    var linked = o.linked || function () { return true; };

    // ---- the bar: the duration bar at the left, Follow and the timing at the right
    function entryButton(name, help, click, pressed) {
      var b = h(doc, 'button', {
        class: 'segment entry-button', type: 'button', 'data-help': help, 'aria-label': t(help), title: t(help),
        on: { click: function () { click(); scroller.focus(); } }
      }, [picture(doc, name)]);
      if (pressed) b.setAttribute('aria-pressed', 'false');
      return b;
    }
    var valueButtons = notation.ENTRY_VALUES.map(function (v) {
      return { value: v, button: entryButton(v, HELP[v], function () { store.set({ entryValue: v }); }, true) };
    });
    var dotButton = entryButton('dot', 'notation.dot', function () { store.set({ entryDot: !store.state.entryDot }); }, true);
    var actions = h(doc, 'div', { class: 'segments entry-actions' }, [
      dotButton,
      entryButton('sharp', 'notation.sharp', function () { alter(1); }),
      entryButton('flat', 'notation.flat', function () { alter(-1); }),
      entryButton('natural', 'notation.natural', function () { natural(); }),
      entryButton('rest', 'notation.rest', function () { rest(); }),
      entryButton('tie', 'notation.tie', function () { tie(); })
    ]);
    var lengths = h(doc, 'div', { class: 'segments entry-lengths' }, valueButtons.map(function (x) { return x.button; }));
    var entryBar = h(doc, 'div', { class: 'entry-bar', role: 'toolbar', 'aria-label': t('notation.entry') }, [lengths, actions]);

    // The shared Follow switch (NOT-002): off or on here, off or on in every view.
    var follow = ui.followSwitch(doc, store, { class: 'segment notation-follow', 'data-help': 'notation.follow' },
      [ui.icon(doc, 'tick', 12), h(doc, 'span', { text: t('notation.follow') })]);
    var timing = h(doc, 'span', { class: 'notation-timing', 'data-help': 'notation.timing' });
    var printButton = ui.print.button(doc, store);
    // The Choose switch (touch only, interaction.md section 3): every tap on a note adds it.
    var chooseSw = o.fit ? null : ui.interact.chooseSwitch(doc, store);
    // The bar folds what it has no room for into More, the last item first (UIX-039; src/ui/fold-orders.js 'pro-notation-bar').
    var fold = ui.foldMark;
    var foldMore = ui.foldMoreButton(doc);
    var bar = h(doc, 'div', { class: 'notation-bar', hidden: !!o.fit }, [fold(entryBar, 'entry'), h(doc, 'span', { class: 'grow' }), fold(chooseSw, 'choose'), fold(follow, 'follow'),
      fold(printButton, 'print'), fold(timing, 'timing'), fold(foldMore, 'more')]);
    if (!o.fit) ui.foldRow(doc, bar, 'pro-notation-bar', { more: foldMore, tools: function () { return false; }, menu: 'write-folded' });
    var host = h(doc, 'div', { class: 'score-host' });
    var playhead = h(doc, 'div', { class: 'score-playhead', hidden: true });
    var ring = h(doc, 'div', { class: 'score-ring', hidden: true });
    var snaps = h(doc, 'div', { class: 'score-snaps', 'aria-hidden': 'true' });
    var note = h(doc, 'p', { class: 'editor-note score-note', hidden: true });
    var paper = h(doc, 'div', { class: 'score-paper' }, [host, playhead, ring, snaps]);
    var scroller = h(doc, 'div', { class: 'score' + (o.fit ? ' score-fit' : ''), role: 'region', 'aria-label': t('write.mode.notation'), tabindex: '0' }, [note, paper]);
    // The bar numbers set the place; zoom in the tool row (interaction.md 1.6, 1.7; score-choice.js).
    var time = ui.scoreChoice.timeLine({
      name: 'notation', store: store, scroller: scroller, paper: paper, host: host, fit: !!o.fit,
      drawn: function () { return drawn; }, score: function () { return score; },
      redraw: function () { made.key = null; update(store.state); }
    });
    if (time.tools) bar.insertBefore(fold(time.tools, 'zoom'), follow);

    // ---- the touch pad (phone board phone-07): the lengths and a rest in a
    // row, the octave's keys under it; on a tablet the duration bar above is
    // the touch entry, its buttons 44 px (tablet.css).
    function padButton(cls, help, label, content, click) {
      return h(doc, 'button', {
        class: 'button pad-button ' + cls, type: 'button', 'data-help': help, 'aria-label': label,
        on: { click: click }
      }, content);
    }
    var padValues = ['half', 'quarter', 'eighth', '16th'].map(function (v) {
      var b = padButton('pad-length', HELP[v], t(HELP[v]), [picture(doc, v)], function () { store.set({ entryValue: v }); });
      b.setAttribute('aria-pressed', 'false');
      return { value: v, button: b };
    });
    var padOctave = function (by, id, icon) {
      return padButton('pad-octave', id, t(id), [ui.icon(doc, icon, 18)], function () {
        if (ui.tracker && ui.tracker.octaveAfter) store.set({ octave: ui.tracker.octaveAfter(store.state.octave, by) });
      });
    };
    var padKeyEls = [];
    var padKeys = h(doc, 'div', { class: 'pad-keys', role: 'group', 'aria-label': t('notation.entry') });
    notation.padKeys(4).forEach(function (k, i) {
      var el = h(doc, 'button', {
        class: 'pad-key ' + (k.black ? 'black' : 'white'), type: 'button', 'data-help': 'touch.key',
        'data-pitch': String(k.note % 12), 'data-black': k.black ? 'true' : null,
        on: { click: function () { enterPitch(Number(el.getAttribute('data-note'))); } }
      }, k.black ? [] : [h(doc, 'span', { class: 'pad-key-letter', 'aria-hidden': 'true', text: k.letter })]);
      if (k.black) el.style.left = ((k.after + 1) / 7 * 100) + '%';
      padKeyEls.push({ el: el, key: k, index: i });
      padKeys.appendChild(el);
    });
    var pad = h(doc, 'div', { class: 'entry-pad', role: 'toolbar', 'aria-label': t('notation.entry'), hidden: true }, [
      h(doc, 'div', { class: 'pad-lengths' }, [padOctave(-1, 'touch.octave-down', 'left')]
        .concat(padValues.map(function (x) { return x.button; }))
        .concat([padButton('pad-rest', 'notation.rest', t('notation.rest'), [picture(doc, 'rest')], function () { rest(); }), padOctave(1, 'touch.octave-up', 'right')])),
      padKeys
    ]);
    var element = h(doc, 'div', { class: 'notation-view' }, [bar, scroller, pad]);

    // A hand scroll while the song plays pauses following in every view
    // until Follow is pressed again or Play starts the song again (UIX-015).
    ui.onHandScroll(scroller, function () { ui.pauseFollow(store); });
    var drawn = null;       // what renderScore gave
    var score = null;
    var made = { key: null };
    var own = null;         // { staff, step } picked here with Link selection off
    var selectedEl = null;

    // ---- names, colours and labels
    function colourOf(id) {
      if (!store.state.colourNotes) return null;
      var v = doc.defaultView.getComputedStyle(element).getPropertyValue('--part-' + notation.staffPart(id)).trim();
      return v || null;
    }
    function labelOf(id) {
      var song = store.state.song;
      var ch = notation.staffChannel(id);
      if (ch === null) return t('part.' + id);
      var s = notation.channelSound(song, ch);
      var sample = s === null ? null : App.core.instrumentOf(song, s);
      return sample && sample.name ? sample.name : t('tracker.channel', { ch: id });
    }
    function measureLabel(mi) {
      var block = notation.measureBlock(store.state.song, score.rowsPerBar, mi);
      return block === null ? String(mi + 1) : t('notation.measure', { n: mi + 1, pattern: hex2(block) });
    }

    // The chord names over the score: the chord track's, and guesses for
    // the blocks without one while Guess chord names is on, in the muted
    // text colour (help text AZ).
    function chordOptions(opts, song, sc, state) {
      opts.chords = notation.chordSymbols(song, sc, { guess: state.chordGuess !== false });
      opts.guessColour = doc.defaultView.getComputedStyle(element).getPropertyValue('--text-muted').trim() || null;
      opts.help = true;
    }

    // ---- drawing
    function shownStaves(state) {
      return score.staves.map(function (s) { return s.id; }).filter(function (id) { return !state.hiddenStaves[id]; });
    }
    function draw(state) {
      var width = Math.floor(scroller.clientWidth || element.clientWidth || 0);
      var avail = o.fit ? Math.floor(element.clientHeight || 0) : 0;
      if (!width || (o.fit && !avail)) return false;
      var song = state.song;
      var key = [store.revision(), Math.round(width / REDRAW_PX), avail, JSON.stringify(state.hiddenStaves), state.colourNotes, state.chordGuess !== false, time.scale()].join(' ');
      if (drawn && made.song === song && made.key === key) return false;
      score = notation.buildScore(song, {});
      made = { song: song, key: key };
      selectedEl = null;
      if (!score.ok) {
        drawn = null;
        host.textContent = '';
        note.hidden = false;
        note.textContent = t(score.id, score.values);
        return true;
      }
      note.hidden = true;
      var opts = { width: width - 16, label: labelOf, colour: colourOf, measureLabel: measureLabel, staves: shownStaves(state) };
      if (time.scale()) opts.scale = time.scale();
      chordOptions(opts, song, score, state);
      drawn = notation.renderScore(host, score, opts);
      if (o.fit) fit(opts, avail);
      var k = ui.simpleModel.keyName(song.key);
      timing.textContent = t('notation.timing', {
        rpb: song.rowsPerBeat || 4,
        ts: score.timeSignature.beats + '/' + score.timeSignature.unit,
        key: t('simple.key.' + k.mode, { note: k.note })
      });
      return true;
    }

    // A Split pane shows whole lines of staves: the score made smaller when
    // one line is taller than the pane, the pane as tall as the whole lines
    // that fit, and scrolling that stops at a line's start.
    function fit(opts, avail) {
      var line = drawn.systemHeight;
      if (line > avail) {
        opts.scale = Math.max(0.3, avail / line);
        drawn = notation.renderScore(host, score, opts);
        line = drawn.systemHeight;
      }
      var lines = Math.max(1, Math.min(drawn.systems, Math.floor(avail / line)));
      scroller.style.height = Math.floor(lines * line) + 'px';
      snaps.textContent = '';
      for (var i = 0; i < drawn.systems; i++) snaps.appendChild(h(doc, 'div', { class: 'score-snap', style: 'top: ' + Math.round(i * line) + 'px' }));
    }

    // ---- the selection
    function selection(state) {
      if (own && !linked()) return own;
      var ch = state.channel;
      return { staff: LETTERS[ch] || null, step: notation.rowOfSong(state.song, state.position, state.row) };
    }
    function selectedNote(sel) {
      var hit = sel.staff ? drawn.noteAt(sel.staff, sel.step) : null;
      for (var i = 0; !hit && !sel.own && i < PARTS.length; i++) hit = drawn.noteAt(PARTS[i], sel.step);
      if (!hit && !sel.own) hit = drawn.noteAt('drums', sel.step);
      return hit;
    }

    function place(state) {
      if (!drawn) { playhead.hidden = true; ring.hidden = true; return; }
      var sel = selection(state);
      var hit = selectedNote(sel);
      var el = hit ? hit.element : null;
      if (el !== selectedEl) {
        if (selectedEl) selectedEl.classList.remove('selected');
        if (el) el.classList.add('selected');
        selectedEl = el;
      }
      placeRing();
      var playing = state.playRow !== null && state.playPosition !== null;
      var step = playing ? notation.rowOfSong(state.song, state.playPosition, state.playRow) : sel.step;
      var at = drawn.xOfRow(step);
      playhead.hidden = !at;
      if (!at) return;
      playhead.style.left = Math.round(at.x + 8) + 'px';
      playhead.style.top = Math.round(at.top) + 'px';
      playhead.style.height = Math.round(at.bottom - at.top) + 'px';
      playhead.classList.toggle('playing', playing);
      if (ui.following(state) && playing) {
        var top = o.fit ? Math.floor(at.top / drawn.systemHeight) * drawn.systemHeight : at.top - 24;
        if (top < scroller.scrollTop || at.bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = Math.max(0, top);
      }
    }

    // The ring round the selected note's head (the board's amber ring).
    function placeRing() {
      var head = selectedEl ? selectedEl.querySelector('.vf-notehead') : null;
      ring.hidden = !head;
      if (!head) return;
      var a = head.getBoundingClientRect();
      var b = paper.getBoundingClientRect();
      var size = Math.round(Math.max(a.width, a.height) + 8);
      ring.style.width = size + 'px';
      ring.style.height = size + 'px';
      ring.style.left = Math.round(a.left - b.left + a.width / 2 - size / 2) + 'px';
      ring.style.top = Math.round(a.top - b.top + a.height / 2 - size / 2) + 'px';
    }

    // ---- note entry
    // A song is written in parts when a block has part notes; in one that
    // is not, the empty Tune staff drawn for an empty song stands for the
    // cursor's channel.
    function inParts(song) { return song.patterns.some(function (p) { return App.core.hasPartNotes(p); }); }
    function staffFor(state, id) {
      if (PARTS.indexOf(id) !== -1 && !inParts(state.song)) return LETTERS[state.channel] || 'A';
      return id;
    }
    function entryStaff(state) {
      if (state.entryStaff && notation.staffTarget(state.entryStaff)) return staffFor(state, state.entryStaff);
      if (inParts(state.song)) {
        var ids = score && score.ok ? score.staves.map(function (s) { return s.id; }) : [];
        return ids.filter(function (id) { return PARTS.indexOf(id) !== -1; })[0] || 'tune';
      }
      return LETTERS[state.channel] || 'A';
    }
    function entryRows(state) {
      var rows = notation.entryRows(state.song, state.entryValue, state.entryDot);
      return rows || notation.entryRows(state.song, state.entryValue, false);
    }
    function here(state) { return { position: state.position, row: state.row, staff: entryStaff(state) }; }

    // One undoable edit of the block at the place; the cursor moves to `to`.
    function change(at, work, sound) {
      var state = store.state;
      if (!state.editMode) return false;
      var pi = state.song.positions[at.position];
      var next = null;
      var done = store.edit(function (song) { next = work(song); return !!next; }, { patterns: [pi] });
      if (!done) return false;
      var ch = notation.staffChannel(at.staff);
      var patch = { entryStaff: at.staff };
      if (next && next.position !== undefined) { patch.position = next.position; patch.row = next.row; }
      if (ch !== null) patch.channel = ch;
      own = null;
      store.set(patch);
      if (sound && o.onNote && ch !== null && ui.interact.hearing()) {
        // The note just written or changed: the one at or before the place.
        var nb = notation.noteBefore(store.state.song, at);
        var cell = nb ? App.core.positionCells(store.state.song.patterns[pi])[ch][nb.row] : null;
        if (cell) o.onNote(cell, ch, { position: at.position, row: nb.row });
      }
      return true;
    }
    function nearNote(state, at) {
      var before = notation.noteBefore(state.song, { position: at.position, row: Math.max(0, at.row - 1), staff: at.staff });
      return before && at.row > 0 ? before.note : (state.octave + 1) * 12 + 5;
    }
    function enterLetter(letter) {
      var state = store.state;
      var at = here(state);
      var n = notation.letterNote(letter, state.song.key ? state.song.key.fifths : 0, nearNote(state, at));
      if (n === null) return;
      var sample = state.instrument;
      change(at, function (song) { return notation.enterNote(song, at, { note: n, rows: entryRows(state), sample: sample }); }, true);
    }
    // A key of the pad: the note of the chosen octave, written at the cursor
    // with the chosen length (as a typed letter is), or only sounded when
    // the song is not open for editing.
    // does: the one input path's answer (interact.js), 'sound' or 'write'; the pad asks it itself.
    function enterPitch(n, does) {
      var state = store.state;
      var at = here(state);
      if ((does || ui.interact.noteDoes(state, 'notation')) !== 'write') {
        var ch = notation.staffChannel(at.staff);
        if (o.onNote) o.onNote({ note: n, sample: state.instrument }, ch === null ? state.channel : ch);
        return;
      }
      change(at, function (song) { return notation.enterNote(song, at, { note: n, rows: entryRows(state), sample: state.instrument }); }, true);
    }
    function rest() {
      var state = store.state;
      var at = here(state);
      change(at, function (song) { return notation.enterRest(song, at, entryRows(state)); });
    }
    function tie() {
      var state = store.state;
      var at = here(state);
      change(at, function (song) { return notation.tieOn(song, at, entryRows(state)); });
    }
    function alter(semitones) {
      var state = store.state;
      var at = here(state);
      change(at, function (song) { return notation.alterBefore(song, at, semitones) ? { position: undefined } : null; }, true);
    }
    function natural() {
      var state = store.state;
      var at = here(state);
      var fifths = state.song.key ? state.song.key.fifths : 0;
      change(at, function (song) { return notation.naturalBefore(song, at, fifths) ? { position: undefined } : null; }, true);
    }

    // Left and Right: the cursor by the chosen length, through the song order.
    function move(state, dir, select) {
      var rows = entryRows(state) || 1;
      var step = notation.rowOfSong(state.song, state.position, state.row) + dir * rows;
      var to = notation.placeOfRow(state.song, Math.max(0, step));
      if (!to) return;
      var patch = { position: to.position, row: to.row };
      if (select && !state.anchor) patch.anchor = { row: state.row, channel: state.channel };
      if (!select) patch.anchor = null;
      own = null;
      store.set(patch);
    }
    // Up and Down: the entry staff, among the staves drawn that take notes.
    function moveStaff(state, dir) {
      if (!score || !score.ok) return;
      var ids = shownStaves(state).filter(function (id) { return notation.staffTarget(id); });
      var at = ids.indexOf(entryStaff(state));
      var next = ids[Math.max(0, Math.min(ids.length - 1, at + dir))];
      if (!next) return;
      var patch = { entryStaff: next };
      var ch = notation.staffChannel(next);
      if (ch !== null) patch.channel = ch;
      store.set(patch);
    }

    // A note with no focus of its own (a MIDI keyboard), while the score has the focus or had it last: written at
    // the cursor as a key of the pad is, or only heard, by the Keys choice.
    ui.interact.takeNotes({ screen: 'notation', element: scroller, on: function (n, does) { if (store.state.view === 'pro') enterPitch(n, does); } });

    scroller.addEventListener('keydown', function (e) {
      var state = store.state;
      if (state.view !== 'pro' || e.altKey || e.metaKey) return;
      var k = e.key;
      var code = e.code || '';
      var done = true;
      if (e.ctrlKey) {
        if (k === 'ArrowUp') alter(12);
        else if (k === 'ArrowDown') alter(-12);
        else done = false;
      } else if (/^[a-g]$/i.test(k)) enterLetter(k);
      else if (/^(Digit|Numpad)[1-5]$/.test(code) && !e.shiftKey) store.set({ entryValue: notation.valueForDigit(code.slice(-1)) });
      else if (k === '.' || code === 'NumpadDecimal') store.set({ entryDot: !state.entryDot });
      else if (k === '+' || code === 'NumpadAdd') alter(1);
      else if (k === '-' || code === 'NumpadSubtract') alter(-1);
      else if ((code === 'Digit0' || code === 'Numpad0') && !e.shiftKey) rest();
      else if (k === 't' || k === 'T') tie();
      else if ((k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') && chosenIds.length) done = false;   // the chosen notes (interaction.md 1.4)
      else if (k === 'ArrowLeft' || k === 'ArrowRight') move(state, k === 'ArrowLeft' ? -1 : 1, e.shiftKey);
      else if (k === 'ArrowUp' || k === 'ArrowDown') moveStaff(state, k === 'ArrowUp' ? -1 : 1);
      else done = false;
      if (done) { e.preventDefault(); e.stopPropagation(); }
    });

    // ---- the mouse: pick a note, place one, drag one up or down
    var press = null;
    function local(event) {
      var b = host.getBoundingClientRect();
      return { x: event.clientX - b.left, y: event.clientY - b.top };
    }
    var touched = false;   // the press that makes the click was a finger's
    host.addEventListener('pointerdown', function (event) {
      touched = event.pointerType === 'touch';
      var el = event.target && event.target.closest ? event.target.closest('[data-staff]') : null;
      press = el ? { el: el, y: event.clientY, at: local(event) } : null;
    });
    host.addEventListener('pointerup', function (event) {
      var p = press;
      press = null;
      if (choice.dragging()) return;   // a drag along the staff moves the chosen notes (score-choice.js)
      if (!p || !drawn || Math.abs(event.clientY - p.y) <= DRAG_PX || !store.state.editMode) return;
      var under = drawn.placeAt(p.at.x, local(event).y);
      var staff = p.el.getAttribute('data-staff');
      var target = under && under.staff === staff ? notation.lineNote(under.line, store.state.song.key ? store.state.song.key.fifths : 0) : null;
      var start = notation.placeOfRow(store.state.song, Number(p.el.getAttribute('data-measure')) * score.rowsPerBar + Number(p.el.getAttribute('data-row')));
      if (target === null || !start || !notation.staffTarget(staff)) return;
      var at = { position: start.position, row: start.row, staff: staff };
      var was = notation.noteBefore(store.state.song, at);
      if (!was) return;
      p.el.setAttribute('data-dragged', 'true');
      change(at, function (song) { return notation.alterBefore(song, at, target - was.note) ? { position: start.position, row: start.row } : null; }, true);
    });

    host.addEventListener('click', function (event) {
      var el = event.target && event.target.closest ? event.target.closest('[data-staff]') : null;
      if (!score || !drawn) return;
      if (choice.swallow()) return;
      if (el && el.getAttribute('data-dragged')) return;
      var state = store.state;
      if (!el) {
        // An empty place of a staff: a note of the chosen length.
        var pt = local(event);
        var under = drawn.placeAt(pt.x, pt.y);
        if (!under) return;
        var rows = entryRows(state) || 1;
        var snap = Math.min(rows, state.song.rowsPerBeat > 0 ? state.song.rowsPerBeat : 4);
        var row = Math.floor(under.row / snap) * snap;
        var where = notation.placeOfRow(state.song, under.measure * score.rowsPerBar + row);
        var n = notation.lineNote(under.line, state.song.key ? state.song.key.fifths : 0);
        if (!where || n === null) return;
        var at = { position: where.position, row: where.row, staff: staffFor(state, under.staff) };
        if (touched) {
          // A finger on the staff places the cursor; the pad writes the notes.
          var tapPatch = { position: where.position, row: where.row, anchor: null };
          if (notation.staffTarget(at.staff)) {
            tapPatch.entryStaff = at.staff;
            var tapCh = notation.staffChannel(at.staff);
            if (tapCh !== null) tapPatch.channel = tapCh;
          }
          own = null;
          store.set(tapPatch);
          return;
        }
        if (!notation.staffTarget(at.staff) || !state.editMode) {
          store.set({ position: at.position, row: at.row });
          return;
        }
        change(at, function (song) { return notation.enterNote(song, at, { note: n, rows: rows, sample: state.instrument }); }, true);
        scroller.focus();
        return;
      }
      // Shift, Ctrl and the Choose switch change the choice only; a plain click chooses the note alone and picks it.
      if (pressNote(el.closest('[data-ia-item]') || el, event) !== 'only') return;
      var staff = el.getAttribute('data-staff');
      var step = Number(el.getAttribute('data-measure')) * score.rowsPerBar + Number(el.getAttribute('data-row'));
      var whereNote = notation.placeOfRow(state.song, step);
      var ch = notation.staffChannel(staff);
      if (!whereNote) return;
      if (linked()) {
        own = null;
        // A channel's staff moves the cursor to that channel; a part's keeps the channel.
        var patch = { position: whereNote.position, row: whereNote.row, entryStaff: notation.staffTarget(staff) ? staff : state.entryStaff };
        if (ch !== null) patch.channel = ch;
        store.set(patch);
      } else {
        own = { staff: staff, step: step, own: true };
        place(store.state);
      }
    });

    // ---- choosing and editing notes (docs/design/interaction.md 1.1 to 1.5, section 2; score-choice.js).
    // Each drawn note of a staff that takes notes is an item, id staff:step. A plain click still picks the
    // note (the cursor goes there) and chooses it alone; Shift+click chooses every note from the last
    // chosen to this one, on every staff; Ctrl+click and the Choose switch add or take out; Ctrl+A, Esc.
    // A drag along the staff moves the chosen notes (Ctrl copies); Copy, Paste at the cursor on the entry
    // staff, Duplicate, Delete (rests); Left and Right nudge, Shift longer or shorter; Up and Down a
    // semitone, Shift an octave. The menu: Length, Dot, Tie, an octave up or down. A double click picks the
    // note for typing its pitch. In a Split pane the choice is the 'split' view's.
    var choice = ui.scoreChoice.attach({
      name: 'notation', split: o.fit ? o.pane || null : null, store: store, root: scroller, host: host,
      drawn: function () { return drawn; }, score: function () { return score; },
      entryStaff: entryStaff, sample: function (state) { return state.instrument; },
      lengthWords: HELP, help: 'notation.selected',
      main: function (it) {
        var at = notation.placeOfRow(store.state.song, it.step);
        if (!at) return;
        var ch = notation.staffChannel(it.staff);
        var patch = { position: at.position, row: at.row, entryStaff: it.staff, editMode: true };
        if (ch !== null) patch.channel = ch;
        own = null;
        store.set(patch);
        scroller.focus();
      }
    });
    var chosenIds = { get length() { return choice.ids().length; } };
    function pressNote(el, event) { return choice.press(el, event); }
    function markChosen() { choice.mark(); }

    // ---- what the inspector's cards read
    function selected() {
      if (!drawn || !score || !score.ok) return null;
      var sel = selection(store.state);
      var hit = selectedNote(sel);
      if (!hit) return null;
      var st = score.staves.filter(function (s) { return s.id === hit.staff; })[0];
      var ev = st ? notation.eventAt(st, hit.measure, hit.row) : null;
      if (!ev) return null;
      var first = ev.event.notes[ev.event.notes.length - 1];
      return { staff: hit.staff, step: hit.measure * score.rowsPerBar + hit.row, value: ev.event.value, dots: ev.event.dots || 0, note: first.midi, drum: first.drum };
    }

    function update(state) {
      valueButtons.forEach(function (x) { x.button.setAttribute('aria-pressed', String(state.entryValue === x.value)); });
      dotButton.setAttribute('aria-pressed', String(!!state.entryDot));
      padValues.forEach(function (x) { x.button.setAttribute('aria-pressed', String(state.entryValue === x.value)); });
      pad.hidden = !!o.fit || state.layoutClass !== 'phone';
      if (!pad.hidden) {
        padKeyEls.forEach(function (x) {
          var n = notation.padKeys(state.octave)[x.index].note;
          x.el.setAttribute('data-note', String(n));
          x.el.setAttribute('aria-label', ui.tracker && ui.tracker.noteName ? ui.tracker.noteName(n) : String(n));
        });
      }
      printButton.sync();
      if (element.hidden || !element.isConnected) return;
      if (draw(state)) time.mark();
      place(state);
      markChosen();
    }

    var Observer = doc.defaultView.ResizeObserver;
    if (Observer) new Observer(function () { if (element.isConnected && !element.closest('[hidden]')) update(store.state); }).observe(o.fit ? element : scroller);

    var view = {
      element: element,
      update: update,
      stale: function () { made.key = null; },
      drawing: function () { return drawn; },
      selected: selected,
      staves: function () { return score && score.ok ? score.staves.map(function (s) { return { id: s.id, clef: s.clef }; }) : []; },
      label: labelOf,
      // The score and options Print and PDF draws again for paper, or null:
      // the staves chosen in Staves.
      printSetup: function () {
        if (!score || !score.ok) return null;
        var opts = { staves: shownStaves(store.state), label: labelOf, measureLabel: measureLabel };
        chordOptions(opts, store.state.song, score, store.state);
        return { score: score, opts: opts };
      }
    };
    if (!o.fit) { ui.mainViews = ui.mainViews || {}; ui.mainViews.notation = view; }
    return view;
  }

  ui.createNotationView = createNotationView;
  ui.notationPicture = picture;
})();
