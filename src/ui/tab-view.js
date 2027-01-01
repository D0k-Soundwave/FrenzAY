// SPDX-License-Identifier: GPL-3.0-or-later
// The Tab display mode (NOT-006, NOT-007, NOT-009; docs/15-notation-and-tab.md
// section 4; boards desktop-16-tab and tablet-05-tab-fretboard): each
// pitched staff as guitar or bass tab, with its notes over it or alone,
// drawn from the score model with the drawing library (render.js); the
// frets chosen to keep the hand still (tab.js); a fret typed on a string,
// a string changed with Up and Down, a fret tapped on the fretboard, each
// an undoable edit of the song; the instrument, tuning and capo of each
// staff, and the notes out of reach, in the inspector. Loaded on first use
// with the notation group.
//
//   App.ui.createTabView(doc, store, { linked(), fit, onNote(cell,
//     channel), follow(), pauseFollow() }) -> { element, cards, update(state, changed),
//     stale(), drawing(), selected() -> { staff, step, string, fret, note }
//     or null }
//     fit: a Split pane: no bar and no fretboard. follow: whether the view
//     scrolls to keep the playing place in sight (Follow, in the mode row);
//     pauseFollow: called when the tab is scrolled by hand.
//
// Our own rules:
// - Tab staves are the pitched staves the song draws (not the drums), each
//   with the tab its setting gives (song.tab, the default when the song
//   says nothing); a staff set to no tab is left out. Each has a header
//   line, "A . Lead -> Guitar" (tab.staff.header), over it.
// - Show (notes over the tab, or the tab alone) is each staff's own, kept
//   in the song; the buttons show and change the entry staff's, an
//   undoable edit.
// - The cursor is the shared one (song order entry, row, channel) on a
//   string of the entry staff: the staff last picked, else the cursor's
//   channel's, else the first tab staff. Landing on a fret takes its string.
// - A digit typed sets the note starting at the cursor to that fret on the
//   cursor's string, or enters a note of the chosen length there; the
//   string is kept for that note (a pin). A second digit typed within
//   JOIN_MS that makes a fret on the neck replaces the first (one step of
//   undo for both). Up and Down move the cursor to the next string.
//   Left, Right and Enter move by the chosen length; Delete takes the note
//   out. Editing needs Edit mode, as the grid does.
// - Note lengths (NOT-014): the bar's length buttons, Shift+1 to Shift+5
//   (whole to 16th) and the full stop (dotted) set the length of the
//   notes typed and the step the cursor moves; the digits stay frets.
// - Slides: / or \ on a channel's staff makes the note at the cursor
//   slide into the next one (tab-entry.js); again takes it out. A slide
//   typed before its next note is given to that note when it is written.
// - Text tab (NOT-016): pasted into the Tab it asks how many columns make
//   one beat (the guess from its bar lines filled in), writes the notes
//   from the cursor and shows a report; Copy, or the Instrument card's
//   button, puts the entry staff's tab on the clipboard as text.
// - A part's staff set to Guitar or Bass plays a guitar or bass sound of
//   the library (tab-entry.js tabSoundFor); the Instrument card offers
//   the others.
// - Chords (NOT-013, docs/design/tab-song-building.md 3 and 4): on a
//   channel's staff or the Chords part's, a fret typed on another string of a note starting at
//   the cursor adds that string to it (a fret on one of its strings
//   changes that string's note); the chord plays as the staff's "Chords
//   play as" (tab-chords.js) at the part's strum speed, and its strings
//   are kept; on the Chords part it is more notes of the part. The Tune
//   and Bass parts stay one note at a time. Delete on a string
//   of a chord takes that string out. A chord whose new shape the song has
//   no room for is not written: the notice says so and the inspector
//   offers to play the part's chords as power chords, then writes it.
// - The fretboard (tablets, unless hidden) shows the entry staff's strings
//   and frets 0 to 12; a tap is the fret typed on that string.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var notation = App.notation;

  var REDRAW_PX = 24;   // as notation-view.js [A: under one note's room]
  var JOIN_MS = 800;    // two digits within this make one fret [A: a quick second key press]
  var BOARD_FRETS = 12; // frets the fretboard shows [P: board tablet-05-tab-fretboard, 0 to 12]
  var CURSOR_PAD = 8;   // the cursor box's room round a fret, in pixels [A: a two-digit fret at 11 pt]
  var DOTS = [3, 5, 7, 9, 12];   // [P: the usual fret markers]
  var LETTERS = ['A', 'B', 'C', 'D'];

  // Working settings shared by every tab view: the string under the
  // cursor, and whether the fretboard is open.
  var working = { string: 1, fretboard: true };
  var views = [];
  function redrawAll() { views.forEach(function (v) { v.refresh(); }); }

  function createTabView(doc, store, options) {
    var o = options || {};
    var h = ui.h, t = ui.t;
    var linked = o.linked || function () { return true; };
    var following = o.follow || function () { return true; };

    // ---- the bar: Show, the typing hint and the timing
    function showButton(which, words) {
      return h(doc, 'button', {
        class: 'segment', type: 'button', role: 'radio', 'aria-checked': 'false', 'data-help': 'tab.show', 'data-show': which,
        on: { click: function () { setShow(which); scroller.focus(); } }
      }, [h(doc, 'span', { text: t(words) })]);
    }
    // Show is the entry staff's, kept in the song.
    function setShow(which) {
      var staff = entryStaff(store.state);
      var setting = staff ? tabs[staff] : null;
      if (!setting) return;
      store.edit(function (song) { return notation.setTab(song, staff, { show: which }); });
    }
    var showBoth = showButton('both', 'tab.show.both');
    var showTab = showButton('tab', 'tab.show.tab');
    var showGroup = h(doc, 'div', { class: 'segments tab-show', role: 'radiogroup', 'aria-label': t('tab.show') }, [showBoth, showTab]);
    var hint = h(doc, 'span', { class: 'tab-type-hint', 'data-help': 'tab.type-hint' }, [
      h(doc, 'span', { class: 'value-label', text: t('tab.type-hint.type') }),
      h(doc, 'span', { class: 'key-chip mono', text: t('tab.type-hint.range') }),
      h(doc, 'span', { class: 'value-label', text: t('tab.type-hint.fret') }),
      h(doc, 'span', { class: 'key-chip mono', text: t('tab.type-hint.keys') }),
      h(doc, 'span', { class: 'value-label', text: t('tab.type-hint.string') })
    ]);
    // The length of the notes typed: whole to 16th and the dot, as in
    // notation (Shift+1 to Shift+5 and the full stop).
    var LENGTH_WORDS = { whole: 'tab.dur.whole', half: 'tab.dur.half', quarter: 'tab.dur.quarter', eighth: 'tab.dur.eighth', '16th': 'tab.dur.sixteenth' };
    function lengthButton(name, words, click) {
      return h(doc, 'button', {
        class: 'segment entry-button', type: 'button', 'data-help': words, 'aria-label': t(words), title: t(words), 'aria-pressed': 'false', 'data-length': name,
        on: { click: function () { click(); scroller.focus(); } }
      }, [ui.notationPicture(doc, name)]);
    }
    var lengthButtons = notation.ENTRY_VALUES.map(function (v) {
      return { value: v, button: lengthButton(v, LENGTH_WORDS[v], function () { store.set({ entryValue: v }); }) };
    });
    var dotButton = lengthButton('dot', 'notation.dot', function () { store.set({ entryDot: !store.state.entryDot }); });
    var lengths = h(doc, 'div', { class: 'segments entry-lengths tab-lengths', role: 'toolbar', 'aria-label': t('notation.entry') },
      lengthButtons.map(function (x) { return x.button; }).concat([dotButton]));
    var boardOpen = h(doc, 'button', {
      class: 'segment tab-board-open', type: 'button', hidden: true, 'data-help': 'tab.fretboard.show',
      on: { click: function () { working.fretboard = true; redrawAll(); } }
    }, [h(doc, 'span', { text: t('tab.fretboard.show') })]);
    var timing = h(doc, 'span', { class: 'notation-timing', 'data-help': 'notation.timing' });
    var printButton = ui.print.button(doc, store);
    // The Choose switch (touch only, interaction.md section 3): every tap on a note adds it. On a tablet
    // on the fretboard's row of buttons (the bar has no room left there); on a phone in the bar, where the
    // fretboard's row has none (display-modes.css).
    var chooseSw = o.fit ? null : ui.interact.chooseSwitch(doc, store);
    var chooseBar = o.fit ? null : ui.interact.chooseSwitch(doc, store);
    // The bar folds what it has no room for into More, the last item first (UIX-039; src/ui/fold-orders.js 'pro-tab-bar').
    var fold = ui.foldMark;
    var foldMore = ui.foldMoreButton(doc);
    var bar = h(doc, 'div', { class: 'notation-bar tab-bar', hidden: !!o.fit }, [
      fold(lengths, 'lengths'), fold(h(doc, 'span', { class: 'value-label', text: t('tab.show.label') }), 'show'), fold(showGroup, 'show'), fold(hint, 'hint'), fold(boardOpen, 'board'),
      h(doc, 'span', { class: 'grow' }), fold(chooseBar, 'choose'), fold(printButton, 'print'), fold(timing, 'timing'), fold(foldMore, 'more')
    ]);
    if (!o.fit) ui.foldRow(doc, bar, 'pro-tab-bar', { more: foldMore, tools: function () { return false; }, menu: 'write-folded' });
    var host = h(doc, 'div', { class: 'score-host tab-host' });
    var playhead = h(doc, 'div', { class: 'score-playhead', hidden: true });
    var cursor = h(doc, 'div', { class: 'tab-cursor', hidden: true });
    var note = h(doc, 'p', { class: 'editor-note score-note', hidden: true });
    var paper = h(doc, 'div', { class: 'score-paper' }, [host, playhead, cursor]);
    var scroller = h(doc, 'div', { class: 'score tab-score' + (o.fit ? ' score-fit' : ''), role: 'region', 'aria-label': t('write.mode.tab'), tabindex: '0' }, [note, paper]);
    // The playhead's page turns without reading the page's layout each row (NFR-011).
    var pageFollow = ui.follower(scroller, false, doc.defaultView);
    // The bar numbers set the place; zoom in the tool row (interaction.md 1.6, 1.7; score-choice.js).
    var time = ui.scoreChoice.timeLine({
      name: 'tab', store: store, scroller: scroller, paper: paper, host: host, fit: !!o.fit,
      drawn: function () { return drawn; }, score: function () { return score; },
      redraw: function () { made.key = null; lastCursor = null; update(store.state); }
    });
    // Beside the typing hint, so on a tablet the row of lengths keeps them and the score its height.
    if (time.tools) bar.insertBefore(fold(time.tools, 'zoom'), boardOpen);
    // A hand scroll while the song plays pauses Follow (UIX-015).
    if (o.pauseFollow) ui.onHandScroll(scroller, o.pauseFollow);
    var board = createFretboard();
    var element = h(doc, 'div', { class: 'notation-view tab-view' }, [bar, scroller, board.element]);

    var drawn = null;
    var score = null;
    var made = { key: null };
    var tabs = {};          // staff id -> its setting
    var frets = {};         // staff id -> tabFrets
    var own = null;         // a pick kept here with Link selection off
    var pending = null;     // a chord refused for want of room: { at, step, list }
    var selectedEl = null;
    var typed = null;       // the last digit typed: { time, digit, key }

    // ---- names, colours, labels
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
    // The line over each staff: "A . Lead -> Guitar"; a part's staff by its name.
    function headerOf(id) {
      var setting = tabs[id];
      // A staff with no tab (a drum part printed on its own staff): its name.
      if (!setting) return labelOf(id);
      var instrument = setting ? t(headerWord(setting)) : '';
      var ch = notation.staffChannel(id) === null ? '' : id;
      var line = t('tab.staff.header', { ch: ch, part: labelOf(id), instrument: instrument });
      return ch ? line : line.replace(/^\s*\u00b7\s*/, '');
    }
    // The instrument's words in the header, by its strings.
    function headerWord(setting) {
      var n = setting.strings.length;
      if (setting.instrument === 'bass') return n === 5 ? 'tab.header.bass5' : n === 4 ? 'tab.header.bass4' : 'tab.instrument.bass';
      return n === 7 ? 'tab.header.guitar-7' : 'tab.header.guitar';
    }
    function measureLabel(mi) {
      var block = notation.measureBlock(store.state.song, score.rowsPerBar, mi);
      var hex = block === null ? null : ('0' + block.toString(16).toUpperCase()).slice(-2);
      return hex === null ? String(mi + 1) : t('notation.measure', { n: mi + 1, pattern: hex });
    }

    // ---- drawing
    function tabStaves(state) {
      if (!score || !score.ok) return [];
      return score.staves.filter(function (s) { return tabs[s.id] && !state.hiddenStaves[s.id]; }).map(function (s) { return s.id; });
    }
    // What the drawing takes besides the width and the colours (drawing
    // and printing alike): the staves, names, tab and header lines.
    function scoreOptions(song, ids) {
      return {
        label: labelOf, measureLabel: measureLabel, staves: ids,
        tab: function (id) { return tabs[id] ? { names: tabs[id].names, frets: frets[id] } : null; },
        notation: function (id) { return notation.tabOptions(song, id).show === 'both'; },
        header: headerOf
      };
    }
    function draw(state) {
      var width = Math.floor(scroller.clientWidth || element.clientWidth || 0);
      var avail = o.fit ? Math.floor(element.clientHeight || 0) : 0;
      if (!width || (o.fit && !avail)) return false;
      var song = state.song;
      var key = [store.revision(), Math.round(width / REDRAW_PX), avail, JSON.stringify(state.hiddenStaves), state.colourNotes, time.scale()].join(' ');
      if (drawn && made.song === song && made.key === key) return false;
      score = notation.buildScore(song, {});
      made = { song: song, key: key };
      selectedEl = null;
      tabs = {};
      frets = {};
      if (!score.ok) {
        drawn = null;
        host.textContent = '';
        note.hidden = false;
        note.textContent = t(score.id, score.values);
        return true;
      }
      score.staves.forEach(function (st) {
        var setting = notation.tabSetting(song, st);
        if (!setting) return;
        tabs[st.id] = setting;
        var ch = /^[A-D]$/.test(st.id) ? notation.staffChannel(st.id) : null;
        frets[st.id] = notation.tabFrets(st, setting, score.rowsPerBar, ch === null ? null : notation.tabChords(song, ch, { kept: true }), score.key,
          ch === null ? null : notation.tabSlides(song, ch));
      });
      var ids = tabStaves(state);
      note.hidden = !!ids.length;
      if (!ids.length) {
        drawn = null;
        host.textContent = '';
        note.textContent = t('tab.none');
        return true;
      }
      var well = doc.defaultView.getComputedStyle(scroller).backgroundColor;
      var opts = scoreOptions(song, ids);
      opts.width = width - 16;
      opts.colour = colourOf;
      opts.background = well;
      if (time.scale()) opts.scale = time.scale();
      drawn = notation.renderScore(host, score, opts);
      lastCursor = null;
      if (o.fit) {
        var line = drawn.systemHeight;
        if (line > avail) {
          opts.scale = Math.max(0.3, avail / line);
          drawn = notation.renderScore(host, score, opts);
        }
        scroller.style.height = Math.floor(Math.max(1, Math.min(drawn.systems, Math.floor(avail / drawn.systemHeight))) * drawn.systemHeight) + 'px';
      }
      timing.textContent = t('tab.timing', {
        rpb: song.rowsPerBeat || 4,
        ts: score.timeSignature.beats + '/' + score.timeSignature.unit
      });
      return true;
    }

    // ---- the entry staff, the cursor and the selected fret
    function entryStaff(state) {
      var ids = tabStaves(state);
      if (state.entryStaff && ids.indexOf(state.entryStaff) !== -1) return state.entryStaff;
      var letter = LETTERS[state.channel];
      if (ids.indexOf(letter) !== -1) return letter;
      return ids[0] || null;
    }
    function selection(state) {
      if (own && !linked()) return own;
      return { staff: entryStaff(state), step: notation.rowOfSong(state.song, state.position, state.row) };
    }
    function fretAt(staff, step) {
      var list = frets[staff] || [];
      var found = null;
      list.forEach(function (f) { if (f.step <= step && f.step + f.rows > step) found = f; });
      return found && found.string !== null ? found : null;
    }
    function stringCount(staff) { return tabs[staff] ? tabs[staff].strings.length : 6; }

    // tick: a play tick, where the drawing has not moved, so the cursor box
    // is measured again only when the selection is another place.
    var placedAt = null;
    function place(state, tick) {
      if (!drawn) { playhead.hidden = true; cursor.hidden = true; placedAt = null; return; }
      var sel = selection(state);
      var hit = sel.staff ? drawn.tabNoteAt(sel.staff, sel.step) : null;
      var el = hit ? hit.element : null;
      var at0 = sel.staff + ':' + sel.step;
      var moved = el !== selectedEl || at0 !== placedAt;
      if (el !== selectedEl) {
        if (selectedEl) selectedEl.classList.remove('selected');
        if (el) el.classList.add('selected');
        selectedEl = el;
      }
      placedAt = at0;
      working.string = Math.max(1, Math.min(stringCount(sel.staff), working.string));
      if (!tick || moved) placeCursor(sel);
      var playing = state.playRow !== null && state.playPosition !== null;
      var step = playing ? notation.rowOfSong(state.song, state.playPosition, state.playRow) : sel.step;
      var at = drawn.xOfRow(step);
      playhead.hidden = !at;
      if (!at) return;
      playhead.style.left = Math.round(at.x + 8) + 'px';
      playhead.style.top = Math.round(at.top) + 'px';
      playhead.style.height = Math.round(at.bottom - at.top) + 'px';
      playhead.classList.toggle('playing', playing);
      if (following() && playing) {
        var top = o.fit ? Math.floor(at.top / drawn.systemHeight) * drawn.systemHeight : at.top - 24;
        pageFollow.show(top, at.bottom, top);
      }
    }
    // The box on the cursor's string at the cursor's step.
    function placeCursor(sel) {
      var line = sel.staff ? drawn.tabLineAt(sel.staff, sel.step) : null;
      cursor.hidden = !line;
      if (!line) return;
      // Room for a two-digit fret on either side, so each fret stays readable.
      var wide = Math.round(line.spacing + CURSOR_PAD * 2);
      var tall = Math.round(line.spacing + CURSOR_PAD);
      cursor.style.width = wide + 'px';
      cursor.style.height = tall + 'px';
      // Centred on the fret drawn there, when there is one.
      var cx = line.x + 8;
      if (selectedEl) {
        var er = selectedEl.getBoundingClientRect(), pr = paper.getBoundingClientRect();
        if (er.width) cx = er.left + er.width / 2 - pr.left;
      }
      cursor.style.left = Math.round(cx - wide / 2) + 'px';
      cursor.style.top = Math.round(line.top + (working.string - 1) * line.spacing - tall / 2) + 'px';
      // Only when the cursor itself moved, so scrolling by hand or following playback is left alone.
      var key = sel.staff + ' ' + sel.step + ' ' + working.string;
      if (!o.fit && key !== lastCursor) keepPairInView(line);
      lastCursor = key;
    }
    var lastCursor = null;
    // The staves scroll above the docked fretboard and keep the cursor's pair
    // (its notation staff and its tab staff) in view as the cursor moves: the
    // whole pair when it fits, else its tab staff with as much above as fits.
    function keepPairInView(line) {
      var room = scroller.clientHeight;
      if (!room) return;
      var needTop = line.pairTop - 6;
      var needBottom = line.pairBottom;
      var from = scroller.scrollTop;
      var to = from;
      if (needBottom - needTop > room) {
        // The pair does not fit: the tab staff whole at the top of the area (its two spaces of room
        // above the top string), never a cut piece of the notation staff over it.
        to = line.top - 2 * line.spacing - 6;
      } else if (needTop < from) to = needTop;
      else if (needBottom > from + room) to = needBottom - room;
      if (to !== from) scroller.scrollTop = Math.max(0, Math.round(to));
    }

    // ---- edits
    function here(state) {
      var staff = entryStaff(state);
      return staff ? { position: state.position, row: state.row, staff: staff } : null;
    }
    function entryRows(state) {
      return notation.entryRows(state.song, state.entryValue, state.entryDot) || notation.entryRows(state.song, state.entryValue, false) || 1;
    }
    // The instrument a note written on a staff takes: the one its channel
    // already plays, else the one picked in the Project panel.
    function sampleFor(state, staff) {
      var ch = notation.staffChannel(staff);
      var own = ch === null ? null : notation.channelSound(state.song, ch);
      return own === null || own === undefined ? state.instrument : own;
    }
    // The note starting exactly at the place, from the song.
    function startingAt(song, at) {
      var nb = notation.noteBefore(song, at);
      return nb && nb.row === at.row ? nb : null;
    }
    function soundAt(at) {
      var ch = notation.staffChannel(at.staff);
      if (!o.onNote || ch === null || !ui.interact.hearing()) return;
      var p = store.state.song.patterns[store.state.song.positions[at.position]];
      var cell = p && App.core.positionCells(p)[ch] ? App.core.positionCells(p)[ch][at.row] : null;
      if (cell && typeof cell.note === 'number') o.onNote(cell, ch, { position: at.position, row: at.row });
    }
    // One undoable edit of the whole song (the notes and the strings kept).
    function change(work, at, sound) {
      var state = store.state;
      if (!state.editMode || !at) return false;
      var ch0 = notation.staffChannel(at.staff);
      var done = store.edit(function (song) {
        var did = work(song);
        if (did && ch0 !== null) notation.settleSlides(song, ch0);
        return did;
      });
      if (!done) return false;
      var patch = { entryStaff: at.staff };
      var ch = notation.staffChannel(at.staff);
      if (ch !== null) patch.channel = ch;
      own = null;
      store.set(patch);
      if (sound) soundAt(at);
      return true;
    }
    // The strings of the note starting at the step: [{ midi, string }].
    function stringsAt(f) {
      if (f.chord) return f.chord.filter(function (p) { return p.string !== null; }).map(function (p) { return { midi: p.midi, string: p.string }; });
      return f.string === null ? [] : [{ midi: f.midi, string: f.string }];
    }
    // A staff a chord can be typed on: a channel's, or the Chords part's.
    function takesChords(staff) { return /^[A-D]$/.test(staff) || notation.partTakesChords(staff); }
    // Writes the note at `at` as the chord `list` ([{ midi, string }]).
    function writeChord(at, step, list, way) {
      var ch = notation.staffChannel(at.staff);
      var sorted = list.slice().sort(function (a, b) { return a.midi - b.midi; });
      var result = null;
      if (ch === null) {
        // The Chords part: more notes of the part at that step.
        return change(function (song) {
          if (!notation.writePartChord(song, at, sorted.map(function (p) { return p.midi; }))) return false;
          var pin = sorted.length > 1 ? { step: step, strings: sorted.map(function (p) { return p.string; }) } : { step: step, string: sorted[0].string };
          notation.setTab(song, at.staff, { pin: pin });
          return true;
        }, at, true);
      }
      var done = change(function (song) {
        if (way === 'power' && notation.tabOptions(song, at.staff).chords !== 'power' && !notation.setChordWay(song, at.staff, 'power')) {
          result = { done: false, full: true };
          return false;
        }
        result = notation.writeTabChord(song, at, ch, sorted.map(function (p) { return p.midi; }), notation.tabOptions(song, at.staff).chords);
        if (!result.done) return false;
        var pin = sorted.length > 1 ? { step: step, strings: sorted.map(function (p) { return p.string; }) } : { step: step, string: sorted[0].string };
        notation.setTab(song, at.staff, { pin: pin });
        return true;
      }, at, true);
      pending = result && result.full ? { at: at, step: step, list: sorted } : null;
      if (pending) store.set({ notice: t('tab.chords.full', { max: notation.chordShapes(store.state.song).max }) });
      cards.update(store.state);
      return done;
    }
    function setFret(string, fret, at) {
      var state = store.state;
      draw(state);
      var setting = tabs[at.staff];
      var target = setting ? notation.fretNote(setting, string, fret) : null;
      if (target === null) return false;
      var step = notation.rowOfSong(state.song, at.position, at.row);
      var f = fretAt(at.staff, step);
      if (takesChords(at.staff) && f && f.step === step && state.editMode) {
        var have = stringsAt(f);
        var mine = have.filter(function (p) { return p.string === string; })[0];
        if (have.length > 1 || (have.length && !mine)) {
          var want = target - (f.shift || 0);
          working.string = string;
          return writeChord(at, step, have.filter(function (p) { return p.string !== string && p.midi !== want; }).concat([{ midi: want, string: string }]));
        }
      }
      var rows = entryRows(state);
      var sample = sampleFor(state, at.staff);
      working.string = string;
      return change(function (song) {
        var was = startingAt(song, at);
        var changed = was ? notation.alterBefore(song, at, target - was.note) : !!notation.enterNote(song, at, { note: target, rows: rows, sample: sample });
        var pinned = notation.setTab(song, at.staff, { pin: { step: step, string: string } });
        return changed || pinned;
      }, at, true);
    }
    function typeDigit(d) {
      var state = store.state;
      var at = here(state);
      if (!at) return;
      var k = [at.staff, at.position, at.row, working.string].join(' ');
      var now = Date.now();
      var setting = tabs[at.staff];
      var maxFret = setting ? 24 - setting.capo : 24;
      if (typed && typed.key === k && now - typed.time < JOIN_MS) {
        var both = notation.joinFret(typed.digit, d, maxFret);
        if (both !== null) {
          if (typed.edited) store.undo();
          typed = null;
          setFret(working.string, both, at);
          return;
        }
      }
      var edited = setFret(working.string, d, at);
      typed = { time: now, digit: d, key: k, edited: edited };
    }
    function moveString(dir) {
      var state = store.state;
      var at = here(state);
      if (!at) return;
      var next = Math.max(1, Math.min(stringCount(at.staff), working.string + dir));
      if (next === working.string) return;
      working.string = next;
      typed = null;
      place(store.state);
      cards.update(store.state);
    }
    function move(dir) {
      var state = store.state;
      var step = notation.rowOfSong(state.song, state.position, state.row) + dir * entryRows(state);
      var to = notation.placeOfRow(state.song, Math.max(0, step));
      if (!to) return;
      own = null;
      typed = null;
      pending = null;
      store.set({ position: to.position, row: to.row, anchor: null });
    }
    function removeNote() {
      var state = store.state;
      var at = here(state);
      if (!at) return;
      var step = notation.rowOfSong(state.song, at.position, at.row);
      var f = fretAt(at.staff, step);
      if (!f) return;
      var start = notation.placeOfRow(state.song, f.step);
      var from = { position: start.position, row: start.row, staff: at.staff };
      // On a string of a chord: that string comes out of it.
      var have = stringsAt(f);
      if (have.length > 1 && have.some(function (p) { return p.string === working.string; }) && takesChords(at.staff)) {
        writeChord(from, f.step, have.filter(function (p) { return p.string !== working.string; }));
        return;
      }
      change(function (song) {
        var done = !!notation.enterRest(song, from, f.rows);
        notation.setTab(song, at.staff, { pin: { step: f.step, string: null } });
        return done;
      }, from, false);
    }
    // A slide from the note at the cursor into the next one; again takes it out.
    function slide() {
      var state = store.state;
      var at = here(state);
      var ch = at ? notation.staffChannel(at.staff) : null;
      if (!at || ch === null) return;
      var step = notation.rowOfSong(state.song, at.position, at.row);
      var f = fretAt(at.staff, step);
      if (!f) return;
      var start = notation.placeOfRow(state.song, f.step);
      var from = { position: start.position, row: start.row, staff: at.staff };
      typed = null;
      change(function (song) { return notation.setTabSlide(song, from, ch, !f.slide); }, from, false);
    }
    function restHere() {
      var state = store.state;
      var at = here(state);
      if (!at) return;
      var rows = entryRows(state);
      if (change(function (song) { return !!notation.enterRest(song, at, rows); }, at, false)) move(1);
    }
    function pin(staff, step, string) {
      var start = notation.placeOfRow(store.state.song, step);
      if (!start) return;
      working.string = string;
      change(function (song) { return notation.setTab(song, staff, { pin: { step: step, string: string } }); }, { position: start.position, row: start.row, staff: staff }, false);
    }

    scroller.addEventListener('keydown', function (e) {
      var state = store.state;
      if (state.view !== 'pro' || e.altKey || e.metaKey || e.ctrlKey) return;
      var k = e.key;
      var code = e.code || '';
      var done = true;
      var digit = /^(Digit|Numpad)([0-9])$/.exec(code);
      var length = notation.lengthForKey(code, e.shiftKey);
      if (length) store.set({ entryValue: length });
      else if (digit && !e.shiftKey) typeDigit(Number(digit[2]));
      else if (k === '.' || code === 'NumpadDecimal') store.set({ entryDot: !state.entryDot });
      else if (k === '/' || k === '\\') slide();
      else if (k === 'ArrowUp' || k === 'ArrowDown') moveString(k === 'ArrowUp' ? -1 : 1);
      else if (k === 'ArrowLeft' || k === 'ArrowRight') move(k === 'ArrowLeft' ? -1 : 1);
      else if (k === 'Enter') move(1);
      else if ((k === 'Delete' || k === 'Backspace') && choice.ids().length) done = false;   // the chosen notes (interaction.md 1.3)
      else if (k === 'Delete' || k === 'Backspace') removeNote();
      else done = false;
      if (done) { e.preventDefault(); e.stopPropagation(); }
    });

    // ---- text tab (NOT-016, docs/design/tab-song-building.md 6): pasted
    // into the Tab, it asks how many columns make one beat, writes the
    // notes on the entry staff's channel from the cursor (channel A when
    // the entry staff is a part's) and shows what it read; Copy puts the
    // entry staff's tab on the clipboard as text.
    function appRoot() { return doc.getElementById('app') || doc.body; }
    function focused() { return element.isConnected && doc.activeElement === scroller; }
    doc.addEventListener('paste', function (event) {
      if (!focused()) return;
      var text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
      event.preventDefault();
      var read = notation.readTextTab(text);
      // Not text tab: the notes copied in the app, if any (here, in the rolls, the tracker or notation).
      if (!read.ok && heldNotes()) { choice.paste(ui.interact.latest()); return; }
      if (!read.ok) { store.set({ notice: t('tab.text.none') }); return; }
      askColumns(read);
    });
    doc.addEventListener('copy', function (event) {
      if (!focused()) return;
      var text = textOfEntry();
      if (!text) return;
      if (event.clipboardData) event.clipboardData.setData('text/plain', text);
      event.preventDefault();
      store.set({ notice: t('tab.text.copied') });
    });
    function textOfEntry() {
      var staff = entryStaff(store.state);
      return staff ? notation.writeTextTab(store.state.song, staff) : null;
    }
    function copyText() {
      var text = textOfEntry();
      if (!text) return;
      var nav = doc.defaultView && doc.defaultView.navigator;
      try { if (nav && nav.clipboard) nav.clipboard.writeText(text).catch(function () {}); } catch { /* the notice still says what was made */ }
      store.set({ notice: t('tab.text.copied') });
    }
    // Asks how many columns make one beat, then writes the tab: the shared
    // flow of File, Import (src/ui/text-tab-flow.js).
    function askColumns(read) {
      ui.textTab.askColumns(appRoot(), read).then(function (columns) { if (columns !== null) bringIn(read, columns); });
    }
    function bringIn(read, columns) {
      var state = store.state;
      if (!state.editMode) { store.set({ notice: t('tab.text.edit') }); return; }
      var got = ui.textTab.bringIn(store, read, columns, {
        place: function (s) { var at = here(s) || { position: s.position, row: s.row, staff: 'A' }; return { position: at.position, row: at.row, staff: notation.staffChannel(at.staff) === null ? 'A' : at.staff }; },
        sample: sampleFor
      });
      if (!got.notes) return;
      var staff = entryStaff(store.state) || 'A';
      var ch = notation.staffChannel(staff);
      own = null;
      store.set(ch === null ? { entryStaff: staff } : { entryStaff: staff, channel: ch });
      ui.showImportReport(appRoot(), t('tab.text.report'), ui.textTab.reportLines(read, got));
    }

    // ---- the mouse: a fret picks its note and string; an empty place of
    // a tab staff moves the cursor there, on that string
    function local(event) {
      var b = host.getBoundingClientRect();
      return { x: event.clientX - b.left, y: event.clientY - b.top };
    }
    host.addEventListener('click', function (event) {
      if (!score || !drawn) return;
      if (choice.swallow()) return;
      var el = event.target && event.target.closest ? event.target.closest('[data-tab]') : null;
      var state = store.state;
      var staff, step, string;
      // Shift, Ctrl and the Choose switch change the choice only; a plain click chooses the note alone and picks it.
      if (el && choice.press(el.closest('[data-ia-item]') || el, event) !== 'only') return;
      if (el) {
        staff = el.getAttribute('data-staff');
        step = Number(el.getAttribute('data-measure')) * score.rowsPerBar + Number(el.getAttribute('data-row'));
        string = Number(el.getAttribute('data-string'));
      } else {
        var pt = local(event);
        var under = drawn.tabPlaceAt(pt.x, pt.y);
        if (!under) return;
        staff = under.staff;
        step = under.measure * score.rowsPerBar + under.row;
        string = under.string;
      }
      var where = notation.placeOfRow(state.song, step);
      if (!where) return;
      working.string = string;
      typed = null;
      scroller.focus();
      // What was pressed is in view: the cursor going there scrolls nothing (a second press is then on
      // the same note, for a double click).
      lastCursor = staff + ' ' + step + ' ' + string;
      if (linked()) {
        own = null;
        var patch = { position: where.position, row: where.row, entryStaff: staff };
        var ch = notation.staffChannel(staff);
        if (ch !== null) patch.channel = ch;
        store.set(patch);
      } else {
        own = { staff: staff, step: step, own: true };
        place(store.state);
        cards.update(store.state);
      }
    });

    // ---- choosing and editing notes (docs/design/interaction.md 1.1 to 1.5, section 2; score-choice.js).
    // Each fret (a chord's frets together) is an item, id staff:step, as in Notation: a plain click still
    // picks the fret and its string and chooses that note alone; Shift+click a range of the song, Ctrl+click
    // and the Choose switch add or take out; Ctrl+A, Esc. A drag along the staff moves the chosen notes
    // (Ctrl copies). The arrows move the cursor between strings and steps, as the tracker's (section 5):
    // Ctrl+Up and Down change the chosen notes a semitone, Ctrl+Shift an octave. Delete on the one chosen
    // note at the cursor takes out the cursor's string, as before; on more notes, they all go. Copy with no
    // note chosen and Paste of text stay text tab (the browser's own copy and paste events, above): Paste
    // takes the app's notes while nothing was copied outside since.
    var outside = 0;   // the app clipboard's serial when something was last copied outside this view
    function latestSerial() { var c = ui.interact.latest(); return c ? c.serial : 0; }
    function heldNotes() { var c = ui.interact.latest(); var n = c ? ui.interact.notesOf(c) : null; return n && n.length ? n : null; }
    doc.defaultView.addEventListener('blur', function () { outside = latestSerial(); });
    doc.addEventListener('copy', function () { outside = latestSerial(); }, true);
    doc.addEventListener('cut', function () { outside = latestSerial(); }, true);
    var choice = ui.scoreChoice.attach({
      name: 'tab', tab: true, tracker: true, split: o.fit ? o.pane || null : null, store: store, root: scroller, host: host,
      drawn: function () { return drawn; }, score: function () { return score; },
      entryStaff: entryStaff, sample: sampleFor,
      settle: function (song, staff) { var ch = notation.staffChannel(staff); if (ch !== null) notation.settleSlides(song, ch); },
      lengthWords: LENGTH_WORDS, help: 'notation.selected',
      leaves: function (rule) {
        if (rule === 'copy' || rule === 'cut') return !choice.ids().length;
        if (rule === 'paste') return !heldNotes() || latestSerial() <= outside;
        return false;
      },
      removeOne: function (it) {
        var at = here(store.state);
        if (!at || at.staff !== it.staff || notation.rowOfSong(store.state.song, at.position, at.row) !== it.step || !store.state.editMode) return false;
        removeNote();
        return true;
      },
      // String: the places the one chosen note can be played (as the Selected note card).
      ownRows: function (list) {
        if (list.length !== 1) return [];
        var it = list[0];
        var f = fretAt(it.staff, it.step);
        var setting = tabs[it.staff];
        if (!f || !setting || f.chord) return [];
        return notation.tabChoices(f.midi + f.shift, setting).map(function (c) {
          return { text: t('tab.number', { s: c.string, name: setting.names[c.string - 1] }) + '  ' + t('tab.number.fret', { f: c.fret }), cmd: 'string.' + c.string, help: 'tab.number',
            run: c.string === f.string ? null : function () { pin(it.staff, it.step, c.string); } };
        });
      },
      // Edits its fret: the cursor on its string, Edit mode on, the keyboard on the tab.
      main: function (it) {
        var at = notation.placeOfRow(store.state.song, it.step);
        if (!at) return;
        var f = fretAt(it.staff, it.step);
        if (f && f.string) working.string = f.string;
        var ch = notation.staffChannel(it.staff);
        var patch = { position: at.position, row: at.row, entryStaff: it.staff, editMode: true };
        if (ch !== null) patch.channel = ch;
        own = null;
        typed = null;
        store.set(patch);
        scroller.focus();
      }
    });

    // ---- the fretboard (board tablet-05-tab-fretboard)
    function createFretboard() {
      var grid = h(doc, 'div', { class: 'fretboard-grid', role: 'grid', 'aria-label': t('tab.fretboard.show') });
      var words = h(doc, 'p', { class: 'fretboard-hint' });
      var buttons = h(doc, 'div', { class: 'fretboard-buttons' }, [
        h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'notation.rest', text: t('tab.fretboard.rest'), on: { click: function () { restHere(); } } }),
        h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'tab.fretboard.delete', text: t('tab.fretboard.delete'), on: { click: function () { removeNote(); } } }),
        h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'tab.fretboard.next', text: t('tab.fretboard.next'), on: { click: function () { move(1); } } }),
        chooseSw,
        h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'tab.fretboard.hide', on: { click: function () { working.fretboard = false; redrawAll(); } } }, [ui.icon(doc, 'down', 14), h(doc, 'span', { text: t('tab.fretboard.hide') })])
      ]);
      var el = h(doc, 'div', { class: 'fretboard', hidden: true }, [h(doc, 'div', { class: 'fretboard-main' }, [words, grid]), buttons]);
      var shownKey = null;
      function update(state, staff, marks) {
        var setting = staff ? tabs[staff] : null;
        var open = !o.fit && working.fretboard && (state.layoutClass === 'tablet' || state.layoutClass === 'phone' || state.touch === true) && !!setting;
        el.hidden = !open;
        boardOpen.hidden = o.fit || working.fretboard || !(state.layoutClass === 'tablet' || state.layoutClass === 'phone' || state.touch === true);
        if (!open) return;
        var key = JSON.stringify([staff, setting.strings, setting.capo, marks]);
        if (key === shownKey) return;
        shownKey = key;
        words.textContent = t('tab.fretboard.hint', { instrument: t('tab.instrument.' + setting.instrument), tuning: t('tab.tuning.' + setting.tuning) });
        ui.clear(grid);
        grid.style.setProperty('--frets', String(BOARD_FRETS + 1));
        setting.names.forEach(function (name, i) {
          var row = h(doc, 'div', { class: 'fretboard-string', role: 'row' }, [h(doc, 'span', { class: 'fretboard-name mono', text: name })]);
          for (var f = 0; f <= BOARD_FRETS; f++) {
            var midi = notation.fretNote(setting, i + 1, f);
            var here = marks.some(function (m) { return m.string === i + 1 && m.fret === f; });
            var cell = h(doc, 'button', {
              class: 'fretboard-cell' + (here ? ' marked' : '') + (i === Math.floor(setting.names.length / 2) && DOTS.indexOf(f) !== -1 ? ' dot' : ''),
              type: 'button', role: 'gridcell', 'data-help': 'tab.fretboard', 'data-string': String(i + 1), 'data-fret': String(f),
              'aria-label': t('tab.fretboard', { name: name, f: f }) + (midi === null ? '' : ' · ' + ui.tracker.noteName(midi))
            }, here ? [h(doc, 'span', { class: 'fretboard-mark mono', text: String(f) })] : []);
            cell.addEventListener('click', (function (s, fr) { return function () { var at = here2(); if (at) setFret(s, fr, at); }; })(i + 1, f));
            row.appendChild(cell);
          }
          grid.appendChild(row);
        });
        var numbers = h(doc, 'div', { class: 'fretboard-numbers', 'aria-hidden': 'true' }, [h(doc, 'span', { class: 'fretboard-name' })]);
        for (var n = 0; n <= BOARD_FRETS; n++) numbers.appendChild(h(doc, 'span', { class: 'mono', text: String(n) }));
        grid.appendChild(numbers);
      }
      function here2() { return here(store.state); }
      return { element: el, update: update };
    }

    // ---- the inspector's cards: Selected note with the places it can be
    // played, Instrument (each staff's instrument, the entry staff's tuning
    // and capo), and the notes out of reach.
    var cards = createCards();
    function createCards() {
      var noteValue = h(doc, 'span', { class: 'note-summary mono' });
      var choices = h(doc, 'div', { class: 'tab-choices', role: 'group', 'aria-label': t('tab.play-on') });
      var selectedCard = h(doc, 'div', { class: 'card tab-selected' }, [
        h(doc, 'div', { class: 'card-head' }, [h(doc, 'span', { class: 'card-title', 'data-help': 'notation.selected', text: t('notation.selected') }), noteValue]),
        h(doc, 'div', { class: 'card-heading', 'data-help': 'tab.number', text: t('tab.play-on') }), choices
      ]);
      var staffRows = h(doc, 'div', { class: 'tab-instruments' });
      var copyButton = h(doc, 'button', {
        class: 'button tab-copy-text', type: 'button', 'data-help': 'tab.text.copy', text: t('tab.text.copy'),
        on: { click: function () { copyText(); } }
      });
      var instrumentCard = h(doc, 'div', { class: 'card tab-instrument' }, [
        h(doc, 'div', { class: 'card-heading', text: t('tab.instrument') }), staffRows,
        h(doc, 'p', { class: 'card-text', text: t('tab.instrument.help') }), copyButton
      ]);
      var rangeTitle = h(doc, 'div', { class: 'card-heading tab-range-title', 'data-help': 'tab.range' });
      var rangeText = h(doc, 'p', { class: 'card-text' });
      var showMe = h(doc, 'button', { class: 'button tab-show-me', type: 'button', 'data-help': 'tab.show-me', text: t('tab.show-me') });
      var rangeCard = h(doc, 'div', { class: 'card tab-range', hidden: true }, [h(doc, 'div', { class: 'card-head' }, [ui.icon(doc, 'warn', 14), rangeTitle]), rangeText, showMe]);
      var firstOut = null;
      showMe.addEventListener('click', function () {
        if (!firstOut) return;
        var to = notation.placeOfRow(store.state.song, firstOut.step);
        if (!to) return;
        var patch = { position: to.position, row: to.row, entryStaff: firstOut.staff };
        var ch = notation.staffChannel(firstOut.staff);
        if (ch !== null) patch.channel = ch;
        own = null;
        store.set(patch);
      });
      var fullText = h(doc, 'p', { class: 'card-text' });
      var asPower = h(doc, 'button', {
        class: 'button tab-as-power', type: 'button', 'data-help': 'tab.chords.as-power', text: t('tab.chords.as-power'),
        on: { click: function () { if (pending) writeChord(pending.at, pending.step, pending.list, 'power'); } }
      });
      var fullCard = h(doc, 'div', { class: 'card tab-chords-full', hidden: true }, [h(doc, 'div', { class: 'card-head' }, [ui.icon(doc, 'warn', 14), fullText]), asPower]);
      var el = h(doc, 'div', { class: 'tab-cards' }, [selectedCard, instrumentCard, fullCard, rangeCard]);
      var instrumentsKey = null;

      function select(cls, help, label, values, current, onChange) {
        var s = h(doc, 'select', { class: 'score-select ' + cls, 'aria-label': label, 'data-help': help }, values.map(function (v) {
          return h(doc, 'option', { value: v.value, text: v.text });
        }));
        s.value = current;
        s.addEventListener('change', function () { onChange(s.value); });
        return s;
      }
      function strumWords(n) { return n === 1 ? t('tab.chords.strum-speed.one') : t('tab.chords.strum-speed', { n: n }); }
      // The strum speeds offered, each in its own words.
      function speeds() {
        var list = [];
        for (var n = notation.STRUM_MIN; n <= notation.STRUM_MAX; n++) list.push({ value: String(n), text: strumWords(n) });
        return list;
      }
      // Says so when an edit changed the sound a part plays (undo keeps the old one).
      function soundNotice(staff, before) {
        if (!before) return;
        var now = App.core.partSoundOf(store.state.song, staff);
        if (now && now.id !== before.id) store.set({ notice: t('tab.sound.changed', { sound: now.name }) });
      }
      function tabEdit(staff, what) {
        var before = /^[A-D]$/.test(staff) ? null : App.core.partSoundOf(store.state.song, staff);
        store.edit(function (song) {
          var did = notation.setTab(song, staff, what);
          // A part made a tab part plays a guitar or bass sound of its own.
          if (did && what.instrument && notation.TAB_SOUNDS[what.instrument]) did = chooseSound(song, staff, notation.tabSoundFor(song, staff, what.instrument)) || did;
          return did;
        });
        soundNotice(staff, before);
      }
      function chooseSound(song, part, id) {
        var lib = App.presets && App.presets.library;
        var entry = id && lib ? lib.sounds[id] : null;
        return entry ? notation.setTabSound(song, part, entry) : false;
      }

      function update(state) {
        var sel = selection(state);
        var f = sel.staff ? fretAt(sel.staff, sel.step) : null;
        var setting = sel.staff ? tabs[sel.staff] : null;
        noteValue.textContent = f ? ui.tracker.noteName(f.midi) : ui.tracker.EMPTY.note;
        ui.clear(choices);
        if (f && setting && f.chord) {
          // A chord: its name, and each of its strings; a click puts the cursor on that string.
          noteValue.textContent = f.name || f.chord.map(function (p) { return ui.tracker.noteName(p.midi); }).join(' ');
          f.chord.slice().reverse().forEach(function (c) {
            if (c.string === null) return;
            var b = h(doc, 'button', {
              class: 'tab-choice', type: 'button', 'aria-pressed': String(c.string === working.string), 'data-help': 'tab.number', 'data-string': String(c.string),
              on: { click: function () { working.string = c.string; place(store.state); update(store.state); } }
            }, [h(doc, 'span', { text: t('tab.number', { s: c.string, name: setting.names[c.string - 1] }) }), h(doc, 'span', { class: 'mono', text: t('tab.number.fret', { f: c.fret }) })]);
            choices.appendChild(b);
          });
        } else if (f && setting) {
          notation.tabChoices(f.midi + f.shift, setting).forEach(function (c) {
            var on = c.string === f.string;
            var b = h(doc, 'button', {
              class: 'tab-choice', type: 'button', 'aria-pressed': String(on), 'data-help': 'tab.number', 'data-string': String(c.string),
              on: { click: function () { pin(sel.staff, f.step, c.string); } }
            }, [h(doc, 'span', { text: t('tab.number', { s: c.string, name: setting.names[c.string - 1] }) }), h(doc, 'span', { class: 'mono', text: t('tab.number.fret', { f: c.fret }) })]);
            choices.appendChild(b);
          });
        }
        selectedCard.hidden = !f;
        copyButton.hidden = !setting;

        // Instrument: one line for each staff that can show tab.
        var song = state.song;
        var pitched = score && score.ok ? score.staves.filter(function (s) { return s.kind !== 'percussion' && s.id !== 'drums' && !state.hiddenStaves[s.id]; }) : [];
        var shapes = notation.chordShapes(song);
        var key = JSON.stringify([pitched.map(function (s) { return [s.id, labelOf(s.id)]; }), song.tab || null, sel.staff, shapes, App.core.partSoundsOf(song)]);
        if (key !== instrumentsKey) {
          instrumentsKey = key;
          ui.clear(staffRows);
          pitched.forEach(function (s) {
            var mine = notation.tabSetting(song, s);
            var ch = /^[A-D]$/.test(s.id);
            var label = ch ? t('tab.staff', { part: labelOf(s.id), ch: s.id }) : labelOf(s.id);
            // A channel that plays a drum kit (a sound with hiss) has no tab: its row says so, not "Guitar".
            var kit = !mine && notation.noisyChannel(song, s.id);
            var choices2 = ['guitar', 'bass', 'none'];
            if (kit) choices2.unshift('drums');
            var inst = select('tab-instrument-choice', 'tab.play-it-on', label, choices2.map(function (v) {
              return { value: v, text: t('tab.instrument.' + v) };
            }), mine ? mine.instrument : kit ? 'drums' : 'none', function (v) { if (v !== 'drums') tabEdit(s.id, { instrument: v }); });
            staffRows.appendChild(h(doc, 'label', { class: 'value-line score-setting', 'data-staff': s.id }, [h(doc, 'span', { class: 'value-label', text: label }), h(doc, 'span', { class: 'grow' }), inst]));
            if (s.id !== sel.staff || !mine) return;
            var tunings = notation.TAB_TUNINGS.filter(function (x) { return x.instrument === mine.instrument; }).map(function (x) {
              return { value: x.id, text: t('tab.tuning.' + x.id) };
            }).concat([{ value: 'custom', text: t('tab.tuning.custom') }]);
            var tune = select('tab-tuning', 'tab.tuning', t('tab.tuning'), tunings, mine.tuning, function (v) {
              tabEdit(s.id, v === 'custom' ? { tuning: 'custom', strings: mine.strings } : { tuning: v });
            });
            staffRows.appendChild(h(doc, 'label', { class: 'value-line score-setting tab-sub' }, [h(doc, 'span', { class: 'value-label', text: t('tab.tuning') }), h(doc, 'span', { class: 'grow' }), tune]));
            if (mine.tuning === 'custom') {
              mine.strings.forEach(function (open, i) {
                var notes = [];
                for (var m = 23; m <= 76; m++) notes.push({ value: String(m), text: ui.tracker.noteName(m) });
                var str = select('tab-string-note mono', 'tab.tuning', t('tab.number', { s: i + 1, name: mine.names[i] }), notes, String(open), function (v) {
                  var list = mine.strings.slice();
                  list[i] = Number(v);
                  tabEdit(s.id, { tuning: 'custom', strings: list });
                });
                staffRows.appendChild(h(doc, 'label', { class: 'value-line score-setting tab-sub' }, [h(doc, 'span', { class: 'value-label', text: t('tab.number', { s: i + 1, name: mine.names[i] }) }), h(doc, 'span', { class: 'grow' }), str]));
              });
            }
            var capo = h(doc, 'input', { class: 'score-number value-field tab-capo', type: 'number', min: '0', max: String(notation.CAPO_MAX), step: '1', 'data-normal': '0', 'aria-label': t('tab.capo'), 'data-help': 'tab.capo' });
            capo.value = String(mine.capo);
            capo.addEventListener('change', function () {
              var v = Number(capo.value);
              if (!(v >= 0 && v <= notation.CAPO_MAX && Math.floor(v) === v)) { capo.value = String(mine.capo); return; }
              var d = capo.ownerDocument;
              var place = d.activeElement === capo ? Array.prototype.indexOf.call(d.querySelectorAll('.tab-capo'), capo) : -1;
              tabEdit(s.id, { capo: v });
              // The card is drawn again: the new box keeps the focus, so the wheel and keys carry on (interaction.md 1.8).
              var again = place !== -1 && !capo.isConnected ? d.querySelectorAll('.tab-capo')[place] : null;
              if (again) again.focus();
            });
            staffRows.appendChild(h(doc, 'label', { class: 'value-line score-setting tab-sub' }, [h(doc, 'span', { class: 'value-label', text: t('tab.capo') }), h(doc, 'span', { class: 'grow' }), capo]));
            if (!ch) {
              // A part's tab plays a guitar or bass sound; one click changes it.
              var offered = notation.TAB_SOUNDS[mine.instrument] || [];
              var lib = App.presets && App.presets.library;
              if (!offered.length || !lib) return;
              var current = App.core.partSoundOf(song, s.id);
              var list = offered.map(function (id) { return { value: id, text: lib.sounds[id].name }; });
              if (offered.indexOf(current.id) === -1) list.unshift({ value: current.id, text: current.name });
              var sound = select('tab-sound', 'tab.sound', t('tab.sound'), list, current.id, function (v) {
                var before = App.core.partSoundOf(store.state.song, s.id);
                store.edit(function (sg) { return chooseSound(sg, s.id, v); });
                soundNotice(s.id, before);
              });
              staffRows.appendChild(h(doc, 'label', { class: 'value-line score-setting tab-sub' }, [h(doc, 'span', { class: 'value-label', text: t('tab.sound') }), h(doc, 'span', { class: 'grow' }), sound]));
              return;
            }
            // How the part's chords play, and the chord shapes against the limit.
            var way = select('tab-chord-way', 'tab.chords.play-as', t('tab.chords.play-as'), ['strum', 'power'].map(function (v) {
              return { value: v, text: t('tab.chords.' + v) };
            }), notation.tabOptions(song, s.id).chords, function (v) {
              var done = store.edit(function (sg) { return notation.setChordWay(sg, s.id, v); });
              if (!done && notation.tabOptions(store.state.song, s.id).chords !== v) {
                store.set({ notice: t('tab.chords.no-room', { max: notation.chordShapes(store.state.song).max }) });
                instrumentsKey = null;
                update(store.state);
              }
            });
            staffRows.appendChild(h(doc, 'label', { class: 'value-line score-setting tab-sub' }, [h(doc, 'span', { class: 'value-label', text: t('tab.chords.play-as') }), h(doc, 'span', { class: 'grow' }), way]));
            var speed = select('tab-strum-speed', 'tab.chords.strum-speed', strumWords(notation.tabOptions(song, s.id).strum), speeds(), String(notation.tabOptions(song, s.id).strum), function (v) {
              var done = store.edit(function (sg) { return notation.setStrumSpeed(sg, s.id, Number(v)); });
              if (!done && notation.tabOptions(store.state.song, s.id).strum !== Number(v)) {
                store.set({ notice: t('tab.chords.strum-full') });
                instrumentsKey = null;
                update(store.state);
              }
            });
            staffRows.appendChild(h(doc, 'label', { class: 'value-line score-setting tab-sub' }, [speed]));
            staffRows.appendChild(h(doc, 'p', {
              class: 'card-text tab-chord-count', 'data-help': 'tab.chords.count',
              text: t('tab.chords.count', { n: shapes.used, max: shapes.max })
            }));
          });
        }
        // A chord refused for want of room, with the way out.
        fullCard.hidden = !pending;
        if (pending) fullText.textContent = t('tab.chords.full', { max: shapes.max });

        // Out of reach: the entry staff's notes no string reaches.
        var out = sel.staff && frets[sel.staff] ? notation.tabOutOfRange(frets[sel.staff]) : [];
        rangeCard.hidden = !out.length;
        firstOut = out.length ? { staff: sel.staff, step: out[0].step } : null;
        if (out.length) {
          var inst2 = t('tab.instrument.' + (setting ? setting.instrument : 'guitar')).toLowerCase();
          rangeTitle.textContent = out.length === 1 ? t('tab.range.one', { instrument: inst2 }) : t('tab.range', { n: out.length, instrument: inst2 });
          rangeText.textContent = t('tab.range.text', { bar: out[0].measure + 1 });
        }
      }
      return { element: el, update: update };
    }

    // The strings and frets the fretboard marks for the note at the cursor: every string of a chord.
    function marksOf(f) {
      if (!f) return [];
      if (f.chord && f.chord.length) return f.chord.filter(function (p) { return p.string !== null; }).map(function (p) { return { string: p.string, fret: p.fret }; });
      return f.string === null ? [] : [{ string: f.string, fret: f.fret }];
    }

    // A play tick (ui.playTick) moves the playhead, and the selection when
    // Follow moves the place; the drawing and its marks stay as they are.
    function update(state, changed) {
      if (!state || element.hidden || !element.isConnected) return;
      var tick = !!drawn && ui.playTick(changed);
      if (tick && changed.indexOf('position') === -1) { place(state, true); return; }
      if (!tick && draw(state)) time.mark();
      var shown = notation.tabOptions(state.song, entryStaff(state) || '').show;
      showBoth.setAttribute('aria-checked', String(shown === 'both'));
      showTab.setAttribute('aria-checked', String(shown === 'tab'));
      lengthButtons.forEach(function (x) { x.button.setAttribute('aria-pressed', String(state.entryValue === x.value)); });
      dotButton.setAttribute('aria-pressed', String(!!state.entryDot));
      place(state, tick);
      if (!tick) choice.mark();
      var sel = selection(state);
      var f = drawn && sel.staff ? fretAt(sel.staff, sel.step) : null;
      board.update(state, drawn ? sel.staff : null, marksOf(f));
      if (!o.fit) cards.update(state);
      printButton.sync();
    }

    function selected() {
      if (!drawn) return null;
      var sel = selection(store.state);
      var f = sel.staff ? fretAt(sel.staff, sel.step) : null;
      return f ? { staff: sel.staff, step: f.step, string: f.string, fret: f.fret, note: f.midi } : null;
    }

    var Observer = doc.defaultView.ResizeObserver;
    if (Observer) new Observer(function () { if (element.isConnected && !element.closest('[hidden]')) { lastCursor = null; update(store.state); } }).observe(o.fit ? element : scroller);

    var view = {
      element: element,
      cards: o.fit ? null : cards.element,
      update: update,
      stale: function () { made.key = null; },
      refresh: function () { made.key = null; update(store.state); },
      drawing: function () { return drawn; },
      selected: selected,
      string: function () { return working.string; },
      // The score and options Print and PDF draws again for paper, or null.
      // The tab staves, and with them the staves that have no tab (drums,
      // and the parts Tab leaves out for their hiss) as ordinary notation.
      printSetup: function () {
        if (!score || !score.ok || !tabStaves(store.state).length) return null;
        var ids = score.staves.filter(function (s) { return !store.state.hiddenStaves[s.id]; }).map(function (s) { return s.id; });
        return { score: score, opts: scoreOptions(store.state.song, ids) };
      }
    };
    if (!o.fit) { ui.mainViews = ui.mainViews || {}; ui.mainViews.tab = view; }
    views.push(view);
    return view;
  }

  ui.createTabView = createTabView;
})();
