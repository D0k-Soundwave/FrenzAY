// SPDX-License-Identifier: GPL-3.0-or-later
// What the screen is showing: the song, where the cursor is, which view,
// stage, theme and panels are chosen. One place holds it, and every part of
// the screen is told when it changes, so no part keeps a copy of its own.
//
// Every change to the song goes through edit(), the one door, and undo and
// redo stand at it (EDT-002): each edit is kept as a step holding the part
// of the song it touched as it was before and as it was after. The steps
// kept hold at most UNDO_LIMIT characters of song text between them; past
// that the oldest go first (review finding 14), and the newest step is
// always kept, however large.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var THEMES = Object.freeze(['dark', 'light', 'contrast', 'retro']);
  // The parts written as notes on the roll (the Drums are written in the drum grid).
  var MELODIC = ['tune', 'chords', 'bass'];

  // How much song text the undo steps may hold between them. Measured 21
  // November 2026: the six real PT3 test songs are 49,649 to 104,091
  // characters as text, a single pattern at most 5,946 and a single note at
  // most 120. A step holds what it touched twice (before and after), so this
  // is about 96 changes to the whole of the largest song [C: 20,000,000 /
  // 208,182], about 1,680 to whole patterns [C: 20,000,000 / 11,892], or
  // about 83,000 typed notes [C: 20,000,000 / 240]. The figure itself is an
  // assumption, to be checked against the memory of a phone (finding 14).
  var UNDO_LIMIT = 20000000;

  // options: { song, layout, undoLimit, view } where layout is the result of
  // layoutFor() and undoLimit is in characters (UNDO_LIMIT if left out).
  // Calls every function of `list` with `args`, each even if one before it throws: a change
  // reaches every part of the screen in the same frame, so one part's fault never leaves the
  // others undrawn until the next change. The fault is thrown again on its own straight after,
  // so it still shows where faults show (the console, the tests).
  function each(list, args) {
    list.forEach(function (fn) {
      try { fn.apply(null, args); } catch (e) { window.setTimeout(function () { throw e; }, 0); }
    });
  }

  function createStore(options) {
    var o = options || {};
    var undoLimit = o.undoLimit === undefined ? UNDO_LIMIT : o.undoLimit;
    // Which project is open: one mark for this window and a count that goes up each time a song is put in,
    // so a copy knows whether it is being pasted into the project it came from (EDT-026).
    var windowMark = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var projectCount = 0;
    var panels = (o.layout && o.layout.panels) || { left: 'docked', right: 'docked', bottom: 'dock' };
    var state = {
      song: o.song,
      position: 0,          // which entry of the song order is shown
      row: 0,
      channel: 0,
      field: 'note',
      instrument: null,     // the instrument a typed note takes, or null if the song has none
      picked: null,         // what Alt+click took for the notes to come (interaction.md 1.10): { sample, volume, effects }
      arpeggio: 1,          // the arpeggio (ornament number) the Chords stage shows
      move: null,           // the move (index in the song's Moves list) the Sound stage edits, or null
      moveFor: null,        // the instrument that was chosen when the move was: the move shows only while it still is
      convertTab: 'report', // the Convert stage's view: report, chip or samples
      songsScreen: false,   // the Songs in this project screen is showing (Song stage in Simple, Arrange in Pro)
      sfxScreen: false,     // the sound effects designer is showing (Sounds stage in Simple, Sound stage in Pro)
      songOpen: 0,          // the song of the project open: its fields are the project's own now (songs-model.js); 0 for the first
      octave: 4,
      step: 1,              // rows the cursor moves down after a note is typed
      keys: 'try',          // what the keys do (UIX-042): 'try' (they only sound) or 'write'; Record is the recorder's own state. App state, never in a song; kept on this device (start.js), Try out on the very first visit
      editMode: false,      // typing writes into the song: true exactly while keys is 'write' (kept in step by set)
      // The view chosen (createViewChoice); Pro until the piano roll is
      // built (simple-build-plan.md slice 3), then layout.defaultView.
      view: o.view === 'simple' ? 'simple' : 'pro',
      stage: 'write',
      theme: 'dark',
      radix: 'hex',          // numbers in the grid and inspector: 'hex' or 'dec' (View menu)
      // The Pro layout (UIX-026): 'standard', 'classic' or 'timeline';
      // the grid's channel order (UIX-025): 'chip' (A B C) or 'heard'
      // (left to right as the song's spread plays them). Both remembered.
      proLayout: 'standard',
      // Time shown as (UIX-030, View menu): 'seconds' or 'bars' leads on every screen once chosen there; null until
      // then, when the user's default for the view (timeDefault, Settings) leads. backgroundLevel: how strong, 10 to
      // 100 percent, background items are drawn (Settings).
      timeFirst: null,
      timeDefault: { simple: 'seconds', pro: 'bars' },
      backgroundLevel: 40,
      // The biggest tune, in KB, that counts as fitting a game (UIX-035, Settings): only a guide, 6 by default.
      gameKb: 6,
      // How long, in whole seconds from 1 to 10, the pointer rests on an item before its hover help opens
      // (Settings, D0k, 20 December 2026): 3 by default.
      hoverWait: 3,
      // Settings > Help (UIX-016, board desktop-204; ui.HOVER in help-open.js): hover help shown after the pause or
      // only when F1 is pressed, the card short or full, and the hover text size in CSS px at Normal (it grows with
      // Text size), one value shown in Look and in Help. App state kept on the device, never in a song.
      hoverMode: 'pause',
      hoverCard: 'full',
      hoverSize: 12,
      // Text size (UIX-043, Settings > Look): an id of ui.TEXT_SIZES (layout.js), Automatic by default. App state
      // kept on the device, never in a song.
      textSize: 'auto',
      gridOrder: 'chip',
      // The tracker's typed-note switch (FMT-037, UIX-040): 'replace' (the default: a typed note goes in the line) or
      // 'over' (into a free spare column, core.overNotes.typedColumn). App state, never in a song; kept on the device.
      typedNote: 'replace',
      noteNames: 'tracker',  // 'tracker' (C-4) or 'music' (C4) (View menu)
      envPeriod: 'note',     // the Pro grid's envelope period as a 'note' where it is one, or always 'hex' (Settings)
      panels: { left: panels.left, right: panels.right, bottom: panels.bottom },
      columns: { notes: true, volumes: true, effects: true },
      // Choosing a block of rows: where the choice began ({ row, channel }),
      // or null. The block runs from there to the cursor.
      anchor: null,
      // Playing
      playing: false,
      sampling: null,       // the style sample sounding now (its id), or null
      playPosition: null,   // the song-order entry and row sounding now, or null
      playRow: null,
      loop: false,          // Play goes round the pattern on screen
      follow: true,         // the screen keeps up with the music: on when the app first starts, then as the user left it
      followPaused: false,  // following paused by a hand scroll; the next Play resumes it
      simpleFollowPaused: false, // Simple always follows (UIX-028); a hand scroll there pauses it until the next Play
      playStarts: 0,        // counts each Play, so a view can tell playback began again
      // Mute and solo (mixer-model.js): what is heard while working, never
      // part of the song, so not undone, saved or exported.
      listening: ui.mixerModel.NO_LISTENING,
      // Mute and solo per part (the Arrange stage, lane-model.js): heard
      // through the planner while playing and in the WAV; never part of
      // the song, so not undone, saved or exported to any other file.
      // giveRoom: a muted part's room goes to the others.
      partListening: Object.freeze({ mute: Object.freeze([]), solo: Object.freeze([]), giveRoom: false }),
      // Mute and solo of the virtual channel's track (the Timeline layout):
      // 'none', 'mute' (played without its notes) or 'solo' (only its notes).
      // Heard while playing; never part of the song.
      virtualListening: 'none',
      notice: '',           // something the user must be told, shown in the status bar
      // A button that goes with a notice: { notice, label, run }. The status
      // bar shows it while that notice is the one shown.
      noticeAction: null,
      // The browser has suspended sound after it started: the header says so.
      audioStopped: false,
      // How the song is kept (docs/design/saving.md 4): 'saved', 'kept',
      // 'saving' or 'not-kept', set by the keeper; and the name of the
      // song's file, or null.
      keeping: 'kept',
      fileName: null,
      // The types the last save wrote without a project file (keeper.js, saved.partial).
      savedTypes: [],
      // Simple view's Write stage (slice 3): the part new notes go to, the
      // parts not drawn (they still play), Snap, the selected note
      // ({ part, index } in the current block, or null) and the length a
      // new note takes, in steps.
      part: 'tune',
      // The melodic part last written (Tune, Chords or Bass): a click on the
      // roll while the Drums are written goes back to it (UIX-023).
      lastPart: 'tune',
      hiddenParts: {},
      // A page for each part (UIX-031): the part whose own page shows, or null for the whole song; whether the
      // other parts are muted for this visit, and what was muted before it (part-page-model.js). Never kept.
      partPage: null,
      otherMuted: false,
      mutedBefore: null,
      snap: 'step',
      drumLevel: null,      // the loudness Alt+click took for the drum hits to come (interaction.md 1.10), or normal
      // Hearing what you do (interaction.md 1.9): an item placed or changed is heard at once (Settings).
      hearAsYouGo: true,
      // A MIDI keyboard (EDT-007): off at first; while it is off the app never asks the browser for MIDI.
      useMidi: false,
      // The front page (UIX-046): the Remember my choice tick, and the card picked last ('tracker' or 'choices').
      frontRemember: false,
      frontLast: null,
      note: null,
      noteLength: 4,
      // The bar of the current block whose chord the chord panel shows
      // (slice 4b), counting from 0.
      chordBar: 0,
      // On a tablet, Simple Write's Loop button is on: the ruler with the
      // loop's Start and End handles shows in place of the chord row (EXP-014).
      loopSetting: false,
      // Which half of a split chord bar the panel shows: 0 the first (or a
      // whole bar), 1 the second.
      chordHalf: 0,
      // Simple Write's backing: the chord row is shown (Change the backing pressed) and not hidden (EDT-027).
      backingOpen: false,
      // The Write tools (slice 7): the tool in hand ('draw' or 'select'),
      // the notes chosen with it ([{ part, index }] in the current block;
      // empty means just the one in `note`), recording ('asking' Replace or
      // Add, 'count' for the count-in, 'on', or null), the metronome, and
      // Keep my timing. Working settings, not part of the song.
      tool: 'draw',
      selection: [],
      chooseAdds: false,    // touch: the Choose switch is on, so every tap adds to the choice (interaction.md 1.1)
      recording: null,
      countBeat: 0,         // the beat of the count-in sounding, from 1
      metronome: false,
      keepTiming: false,
      // The Start screen is shown (Simple view, slice 8), and the lesson
      // open: null or { id, step } (step total + 1 is the done card; step 0
      // with offer n asks Carry on from step n or Start again).
      start: o.start === true,
      // The layout class on screen ('desktop', 'tablet' or 'phone') and
      // whether the pointer is a finger, set by the frame from the window.
      layoutClass: 'desktop',
      orientation: 'landscape',
      touch: false,
      // The Simple drum boxes are a tab beside the roll (a phone, or a window under 600 px tall; UIX-039).
      drumsTab: false,
      // True while a song is put in the store behind the Start screen (the
      // demo song, opened to play it): Start stays.
      startHold: false,
      // The History panel shows in place of the inspector (Pro).
      history: false,
      lesson: null,
      // How many times a Spectrum file has been saved from Share this visit (a lesson's last step waits for it).
      spectrumSaved: 0,
      // The lessons' save signals (docs/design/lessons.md section 8): how many
      // times a .tap has been saved from Save as or the Export stage this
      // visit, and the last WAV saved there, { count, times } (its times
      // through the loop), or null.
      exportTapSaved: 0,
      wavSaved: null,
      // The margin notes of the example song open: null or { id, title, hidden }.
      notes: null,
      // The clash fixes the user undid, as { key: [kinds undone] }
      // (docs/design/clash-fixes.md 3). Not saved: the song keeps the notes
      // as written, and the fixes are worked out again from it.
      fixesUndone: {},
      // Pro's left panel shows the Library (the sound families) instead of
      // the project's lists; the Sound stage then shows the library.
      library: false,
      // Pro view's display mode (docs/15-notation-and-tab.md section 1):
      // 'tracker', 'roll', 'notation' or 'split'; what each Split pane
      // shows; and whether picking a note in one pane picks it in the other.
      displayMode: 'tracker',
      splitTop: 'notation',
      splitBottom: 'tracker',
      linkSelection: true,
      // Notation (docs/15-notation-and-tab.md sections 3 and 5): the length
      // the next note takes ('whole' to '16th') and its dot, the staff
      // typed notes go to (null: the cursor's channel), the staves not
      // drawn ({ id: true }), Colour notes by channel, and Guess chord
      // names (help text AZ). Working settings, not part of the song.
      entryValue: 'quarter',
      entryDot: false,
      entryStaff: null,
      hiddenStaves: {},
      colourNotes: true,
      chordGuess: true
    };
    var listeners = [];
    var done = [];        // steps that can be undone, oldest first
    var undone = [];      // steps that can be put back, the next one last
    var doneSize = 0;     // characters of song text the done steps hold
    var revision = 0;     // counts every change to the song: edit, undo, redo

    // A copy as a JSON round trip makes it (core.small.copyData, the same copy faster; the round
    // trip itself where the core is not loaded, as in a test of the store alone).
    function copy(value) {
      if (value === undefined || value === null) return null;
      var small = App.core && App.core.small;
      return small && small.copyData ? small.copyData(value) : JSON.parse(JSON.stringify(value));
    }

    // The part of the song an edit says it touches, held so it can be put
    // back. what: { pattern, channel, row } is one cell; { patterns: [...] }
    // is those whole patterns; anything else is the whole song.
    function isCell(what) {
      return !!what && typeof what.pattern === 'number' && typeof what.channel === 'number' && typeof what.row === 'number';
    }
    // The versions kept inside the song (UIX-034) are not part of an edit: a step puts back the song and
    // leaves the versions as they are, so Undo takes a Go back away and never a kept version.
    function withoutVersions(song) {
      if (!song.versions) return song;
      var out = {};
      Object.keys(song).forEach(function (k) { if (k !== 'versions') out[k] = song[k]; });
      return out;
    }
    function capture(what) {
      var song = state.song;
      if (isCell(what)) return copy(App.core.positionCells(song.patterns[what.pattern])[what.channel][what.row]);
      if (what && Array.isArray(what.patterns)) return what.patterns.map(function (i) { return copy(song.patterns[i]); });
      return copy(withoutVersions(song));
    }
    function restore(what, kept) {
      var song = state.song;
      if (isCell(what)) App.core.positionCells(song.patterns[what.pattern])[what.channel][what.row] = copy(kept);
      else if (what && Array.isArray(what.patterns)) what.patterns.forEach(function (i, n) { song.patterns[i] = copy(kept[n]); });
      else {
        // The same song object, made to hold what it held then.
        var fresh = copy(kept);
        var versions = song.versions;
        Object.keys(song).forEach(function (key) { delete song[key]; });
        Object.keys(fresh).forEach(function (key) { song[key] = fresh[key]; });
        if (versions) song.versions = versions;
      }
    }
    function place() {
      return { position: state.position, row: state.row, channel: state.channel, field: state.field, anchor: state.anchor };
    }

    function tell(changed, what) {
      each(listeners.slice(), [state, changed, what]);
    }

    // Keeps the cursor inside the song after anything that could move it out.
    // Whether a chosen note is in the block: a note of a part, or of an
    // imported song's channel part, counted in its channel's cells
    // (docs/design/imported-songs.md).
    function noteThere(p, pick) {
      var cp = App.core && App.core.channelParts;
      if (cp && cp.isChannelPart(pick.part)) {
        var list = App.core.positionCells(p)[cp.channelOf(pick.part)] || [];
        for (var r = 0, k = 0; r < list.length; r++) {
          if (list[r] && typeof list[r].note === 'number') { if (k === pick.index) return true; k += 1; }
        }
        return false;
      }
      return !!((p.parts && p.parts[pick.part]) || [])[pick.index];
    }
    function settle() {
      var song = state.song;
      state.position = Math.max(0, Math.min(song.positions.length - 1, state.position));
      var p = song.patterns[song.positions[state.position]];
      state.row = Math.max(0, Math.min(p.rows - 1, state.row));
      // The grid's columns: the channels, their extra columns and the virtual channel.
      var virtualShown = state.view === 'pro' && (state.proLayout === 'classic' || state.proLayout === 'timeline' || !!(App.core && App.core.hasVirtualNotes && App.core.hasVirtualNotes(song)));
      var gridCount = (App.core && App.core.gridColumns ? App.core.gridColumns(song).length : App.core.positionCells(p).length) + (virtualShown ? 1 : 0);
      state.channel = Math.max(0, Math.min(gridCount - 1, state.channel));
      // The selected note must still be there.
      var n = state.note;
      if (n && !noteThere(p, n)) state.note = null;
      if (state.selection.length) {
        var kept = state.selection.filter(function (c) { return noteThere(p, c); });
        if (kept.length !== state.selection.length) state.selection = kept;
      }
      if (!song.samples.length) state.instrument = null;
      else if (state.instrument === null || App.core.instrumentPlace(song, state.instrument) === -1) state.instrument = Math.max(0, App.core.instrumentIdAt(song, 0));
    }

    // patch: the fields to change. Listeners hear which ones did.
    function set(patch) {
      var changed = [];
      // The Keys choice and Edit mode are one thing: either named in a patch sets both (UIX-042).
      if ('keys' in patch || 'editMode' in patch) {
        var own = {};
        Object.keys(patch).forEach(function (k) { own[k] = patch[k]; });
        if ('keys' in own && ['try', 'write'].indexOf(own.keys) === -1) throw new RangeError('no such keys choice: ' + own.keys);
        if ('keys' in own) own.editMode = own.keys === 'write';
        else own.keys = own.editMode ? 'write' : 'try';
        patch = own;
      }
      Object.keys(patch).forEach(function (key) {
        if (!(key in state)) throw new RangeError('no such setting: ' + key);
        var value = patch[key];
        if (key === 'theme' && THEMES.indexOf(value) === -1) throw new RangeError('no such theme: ' + value);
        if (key === 'proLayout' && ['standard', 'classic', 'timeline'].indexOf(value) === -1) throw new RangeError('no such layout: ' + value);
        if (key === 'timeFirst' && value !== null && ['seconds', 'bars'].indexOf(value) === -1) throw new RangeError('no such time order: ' + value);
        if (key === 'timeDefault' && !(value && ['seconds', 'bars'].indexOf(value.simple) !== -1 && ['seconds', 'bars'].indexOf(value.pro) !== -1)) throw new RangeError('no such time default');
        if (key === 'gameKb' && !(typeof value === 'number' && value >= 1 && value <= 48 && Math.floor(value) === value)) throw new RangeError('no such game size: ' + value);
        if (key === 'textSize' && !(ui.TEXT_SIZES || []).some(function (x) { return x.id === value; })) throw new RangeError('no such text size: ' + value);
        if (key === 'hoverMode' && ((ui.HOVER || {}).MODES || []).indexOf(value) === -1) throw new RangeError('no such hover help: ' + value);
        if (key === 'hoverCard' && ((ui.HOVER || {}).CARDS || []).indexOf(value) === -1) throw new RangeError('no such card: ' + value);
        if (key === 'hoverSize' && ((ui.HOVER || {}).SIZES || []).indexOf(value) === -1) throw new RangeError('no such hover text size: ' + value);
        if (key === 'hoverWait' && !(typeof value === 'number' && value >= 1 && value <= 10 && Math.floor(value) === value)) throw new RangeError('no such hover wait: ' + value);
        if (key === 'backgroundLevel' && !(typeof value === 'number' && value >= 10 && value <= 100)) throw new RangeError('no such level: ' + value);
        if (key === 'virtualListening' && ['none', 'mute', 'solo'].indexOf(value) === -1) throw new RangeError('no such listening: ' + value);
        if (key === 'partPage' && value !== null && ['tune', 'chords', 'bass', 'drums'].indexOf(value) === -1) throw new RangeError('no such part page: ' + value);
        if (key === 'gridOrder' && ['chip', 'heard'].indexOf(value) === -1) throw new RangeError('no such order: ' + value);
        if (key === 'typedNote' && ['replace', 'over'].indexOf(value) === -1) throw new RangeError('no such typed-note choice: ' + value);
        if (key === 'panels' || key === 'columns') {
          var merged = {}, k, differs = false;
          for (k in state[key]) merged[k] = state[key][k];
          for (k in value) { if (merged[k] !== value[k]) differs = true; merged[k] = value[k]; }
          if (differs) { state[key] = merged; changed.push(key); }
        } else if (state[key] !== value) {
          state[key] = value;
          changed.push(key);
        }
      });
      if (changed.indexOf('part') !== -1 && MELODIC.indexOf(state.part) !== -1 && state.lastPart !== state.part) {
        state.lastPart = state.part;
        changed.push('lastPart');
      }
      if (!changed.length) return changed;
      settle();
      tell(changed);
      return changed;
    }

    // Changes the song. change(song) does the work and returns true if it
    // changed anything. what: where, for undo and for the parts of the
    // screen that can redraw just that: { pattern, channel, row } for one
    // cell, { patterns: [...] } for whole patterns, nothing for a change
    // that could be anywhere in the song. It must cover everything the
    // change touches: undo puts back that much and no more.
    // label: the id of the step's name in the History panel, or { id, vars }
    // for a name with values in it ("Add notes · Pattern 07"); left out, it
    // is worded from what the step touched.
    function edit(change, what, label) {
      var cutFrom = done[done.length - 1];
      var live = cut('edit');
      // A step that takes on an earlier step's unwritten blocks (below) holds the whole song: they may be anywhere.
      var held = live ? null : what;
      var step = newStep(held, label, what);
      var openBefore = state.songOpen;
      if (!change(state.song)) { if (live) reopen(cutFrom, live); return false; }
      step.after = capture(held);
      // A change that moves the open song to another number (Songs in this project) keeps both numbers, so
      // undo and redo put back the number with the songs.
      if (state.songOpen !== openBefore) step.songs = [openBefore, state.songOpen];
      push(step, false);
      done.push(step);
      undone = [];
      revision += 1;
      settle();
      tellSong(what);
      if (live) {
        // The rest taken on: kept with this step by the numbers of its after, then written on.
        var taken = work.retake ? work.retake(live) : live;
        if (taken) { step.rest = taken; reopen(step, taken); }
      }
      return true;
    }
    function newStep(held, label, what) {
      var named = label && typeof label === 'object' ? label : { id: label };
      return { what: held, before: capture(held), at: place(), time: Date.now(), vars: named.vars,
        label: named.id || (isCell(what) ? 'history.step.cell' : what && Array.isArray(what.patterns) ? 'history.step.pattern' : 'history.step.song') };
    }
    // The step's size counted, the oldest steps let go past the limit (the
    // step itself kept where it is in the history already).
    function push(step, inDone) {
      step.size = JSON.stringify([step.before, step.after]).length;
      doneSize += step.size;
      while (done.length > (inDone ? 1 : 0) && doneSize > undoLimit) doneSize -= done.shift().size;
    }
    // What the song's listeners hear; how long they took is the redraw
    // (drawTime: the measured redraw the slices of a song-wide edit are sized by).
    var drawn = 0;
    function tellSong(what, also) {
      var t = clock();
      tell(['song'].concat(also || []), what);
      drawn = clock() - t;
    }
    function clock() { var p = window.performance; return p && p.now ? p.now() : Date.now(); }

    // ---- the open step (one-format.md 5.4; docs/02-architecture.md, "The
    // open step"): an edit whose work is written in slices.
    // open(change, what, label) makes the edit as edit does, change(song,
    // carried, handle) given the rest an earlier open step left (below), and
    // keeps its step open: it is in the history at once (Undo takes it), and
    // each slice amends it (handle.amend(change): change(song) -> the block
    // numbers it wrote, null for anywhere, false for nothing; the listeners
    // hear only those blocks, 'slice' beside 'song', as they hear the edit
    // itself) until handle.close().
    // Anything else that changes the song while a step is open (an edit,
    // another open, Undo, Redo, a step of the History, another song) first
    // cuts it: the work (setWork) gives what it has not written, its rest
    // (cut(cause) -> rest or null; never read here), and the step keeps the
    // song as it then stands as its after, with that rest. A step with a rest
    // is that after plus the rest: whenever the song comes back to it (Undo
    // of the step above, Redo of it) the store hands the rest back
    // (resume(rest, handle, 'restored'): the song put back to that moment,
    // the same block numbers, new block objects); an edit made while a step
    // is open takes its rest on (its step holds the whole song, and keeps
    // the rest by the numbers of its after, work.retake(rest)) and the store
    // hands it on (resume(rest, handle, 'carried'): the same block objects).
    // A step cut a second time (one the song came back to) keeps its first
    // after and rest. finishPending() has the work write every block left
    // (work.finish) before a save, an autosave or an export.
    var openStep = null;
    var work = null;
    function setWork(w) { work = w || null; if (work && working.indexOf(api) === -1) working.push(api); }
    function handleOf(step) {
      return {
        amend: function (change) {
          if (openStep !== step) return false;
          var wrote = change(state.song);
          if (wrote === false) return false;
          revision += 1;
          settle();
          tellSong(Array.isArray(wrote) ? { patterns: wrote } : null, ['slice']);
          return true;
        },
        // The step closes. On top, with no step taken back above it, its
        // after is the song now and it keeps no rest; otherwise (a step the
        // song came back to under a step taken back) it keeps its after and
        // rest, so Redo and Undo still meet the song as they left it.
        close: function () {
          if (openStep !== step) return false;
          openStep = null;
          if (done[done.length - 1] === step && !undone.length) {
            doneSize -= step.size || 0;
            step.after = capture(step.what);
            delete step.rest;
            push(step, true);
          }
          // 'settled': the edit is written whole. What a screen draws from
          // the whole song (the tracker's room bars, UIX-024) and kept while
          // the step was open is worked out again now, once.
          tell(['settled']);
          return true;
        },
        isOpen: function () { return openStep === step; }
      };
    }
    function open(change, what, label) {
      var cutFrom = done[done.length - 1];
      var live = cut('open');
      var step = newStep(null, label, what);
      step.size = 0;
      openStep = step;
      var h = handleOf(step);
      done.push(step);
      var changed;
      try { changed = change(state.song, live, h); } catch (e) { done.pop(); openStep = null; throw e; }
      if (!changed) { done.pop(); openStep = null; if (live) reopen(cutFrom, live); return false; }
      undone = [];
      revision += 1;
      settle();
      // 'slice' beside 'song': the first part of an edit written in slices
      // (the transport keeps what it plays, to play the slices after it from).
      tellSong(what, ['slice']);
      return h;
    }
    // The open step ended by another change -> the work's rest (the blocks
    // as they are now), kept with the step if it had none.
    function cut(cause) {
      if (!openStep) return null;
      var step = openStep;
      openStep = null;
      var rest = work && work.cut ? work.cut(cause) : null;
      if (step.after === undefined) {
        step.after = capture(step.what);
        if (rest) step.rest = rest;
        push(step, true);
      }
      return rest;
    }
    // The work goes on, on `step`, from `rest` (the same block objects).
    function reopen(step, rest) {
      if (!step || !work || !work.resume || openStep) return;
      openStep = step;
      work.resume(rest, handleOf(step), 'carried');
    }
    // The song came back to the step on top: its rest, if any, is written on.
    function resumeTop() {
      var step = done[done.length - 1];
      if (!step || !step.rest || !work || !work.resume || openStep) return;
      openStep = step;
      work.resume(step.rest, handleOf(step), 'restored');
    }
    function finishPending() {
      if (openStep && work && work.finish) work.finish();
    }

    // Puts the song, and the cursor, back to where a step found them
    // (before) or left them (after).
    function go(step, which) {
      restore(step.what, step[which]);
      state.position = step.at.position;
      state.row = step.at.row;
      state.channel = step.at.channel;
      state.field = step.at.field;
      state.anchor = step.at.anchor;
      if (step.songs) state.songOpen = step.songs[which === 'before' ? 0 : 1];
      settle();
      var t = clock();
      tell(['song', 'position', 'row', 'channel', 'field', 'anchor'].concat(step.songs ? ['songOpen'] : []), step.what);
      drawn = clock() - t;
    }

    // Takes back the last change. Returns false if there is none. An open
    // step is cut first; the step the song comes back to writes its rest on.
    function undo() {
      if (!undoOne()) return false;
      resumeTop();
      return true;
    }
    function undoOne() {
      cut('undo');
      var step = done.pop();
      if (!step) return false;
      doneSize -= step.size;
      undone.push(step);
      revision += 1;
      go(step, 'before');
      return true;
    }

    // Puts back the change last taken back. Returns false if there is none.
    function redo() {
      if (!redoOne()) return false;
      resumeTop();
      return true;
    }
    function redoOne() {
      cut('redo');
      var step = undone.pop();
      if (!step) return false;
      done.push(step);
      doneSize += step.size;
      revision += 1;
      go(step, 'after');
      return true;
    }

    // The History panel's list: every step that can be taken back, oldest
    // first, then those taken back (the next to put back last).
    function steps() {
      var out = done.map(function (s) { return { label: s.label, vars: s.vars, time: s.time, undone: false }; });
      for (var i = undone.length - 1; i >= 0; i--) out.push({ label: undone[i].label, vars: undone[i].vars, time: undone[i].time, undone: true });
      return out;
    }
    // Returns the song to just after step `index` of steps() (-1: before
    // them all). False if there is no such step.
    function goTo(index) {
      var total = done.length + undone.length;
      if (typeof index !== 'number' || index < -1 || index >= total || index !== Math.floor(index)) return false;
      while (done.length - 1 > index) undoOne();
      while (done.length - 1 < index) redoOne();
      resumeTop();
      return true;
    }
    function clearHistory() {
      finishPending();
      done = []; undone = []; doneSize = 0;
      tell(['history']);
    }
    // Snapshots (UIX-034): named copies of the whole song, kept inside the song (song.versions) so that they
    // are saved with the project and come back when it is opened. They never leave it unless asked.
    function saveSnapshot(name) {
      finishPending();
      if (!state.song.versions) state.song.versions = [];
      state.song.versions.push({ name: String(name), time: Date.now(), song: copy(withoutVersions(state.song)) });
      tell(['history']);
      return state.song.versions.length - 1;
    }
    function restoreCopy(kept) {
      return edit(function () { restore(null, kept); return true; }, null, 'history.step.snapshot');
    }
    function restoreSnapshot(index) {
      var snap = (state.song.versions || [])[index];
      return snap ? restoreCopy(snap.song) : false;
    }

    function pattern() { return state.song.patterns[state.song.positions[state.position]]; }
    function patternIndex() { return state.song.positions[state.position]; }

    function subscribe(fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    }

    settle();
    var api = {
      state: state,
      set: set,
      edit: edit,
      open: open,
      setWork: setWork,
      finishPending: finishPending,
      // Whether a step is open (its slices still to write).
      pending: function () { return !!openStep; },
      // How long the song's listeners took the last time they heard a change (ms): the redraw.
      drawTime: function () { return drawn; },
      undo: undo,
      redo: redo,
      canUndo: function () { return done.length > 0; },
      canRedo: function () { return undone.length > 0; },
      // How many steps can be taken back and put back.
      steps: steps,
      goTo: goTo,
      clearHistory: clearHistory,
      snapshots: function () { return (state.song.versions || []).map(function (x) { return { name: x.name, time: x.time }; }); },
      // The song as it stands, without its versions, to be put back later (the phone's Flip keeps the song aside).
      copyOfSong: function () { return copy(withoutVersions(state.song)); },
      restoreCopy: restoreCopy,
      saveSnapshot: saveSnapshot,
      restoreSnapshot: restoreSnapshot,
      history: function () { return { undo: done.length, redo: undone.length }; },
      // How many characters of song text the steps to take back hold.
      undoSize: function () { return doneSize; },
      // A number that goes up with every change to the song.
      revision: function () { return revision; },
      projectToken: function () { return windowMark + ':' + projectCount; },
      subscribe: subscribe,
      pattern: pattern,
      patternIndex: patternIndex,
      setSong: function (song) {
        cut('song');
        projectCount += 1;
        state.song = song;
        state.songOpen = 0; state.songsScreen = false; state.sfxScreen = false;
        // Another song: the steps belonged to the one before.
        done = [];
        undone = [];
        doneSize = 0;
        state.position = 0; state.row = 0; state.channel = 0; state.field = 'note'; state.anchor = null;
        // A song put in the store is the one to work on: Start gives way.
        var wasStart = state.start;
        if (!state.startHold) state.start = false;
        settle();
        tell(wasStart && !state.start ? ['song', 'position', 'row', 'channel', 'field', 'instrument', 'start'] : ['song', 'position', 'row', 'channel', 'field', 'instrument']);
      }
    };
    return api;
  }

  // The stores with a work to finish (setWork): a save, an autosave or an
  // export of `song` (any song when left out) writes every block left first.
  var working = [];
  function finishPending(song) {
    working.forEach(function (s) { if (!song || s.state.song === song) s.finishPending(); });
  }

  ui.finishPending = finishPending;
  ui.THEMES = THEMES;
  ui.UNDO_LIMIT = UNDO_LIMIT;
  ui.createStore = createStore;
  ui.callEach = each;
})();
