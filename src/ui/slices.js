// SPDX-License-Identifier: GPL-3.0-or-later
// A song-wide edit written in slices (one-format.md 5.4; UIX-024, UIX-029;
// docs/02-architecture.md, "The open step"). A song-wide edit on labelled
// blocks (core.planEdits.jobs: Tempo, Change kit, a sound of the one list,
// Swap channels) re-plans every block it reaches. Here it is one Undo step,
// made through the store's open step:
// - in the edit itself the block under the playhead (while playing) and the
//   block on screen are planned and written, then the other blocks it
//   reaches in the order they play from there;
// - if the whole would take more than LIMIT_MS by the running estimate (the
//   time the edit has taken so far, the blocks left x the mean time a block
//   of this song took, plus the last measured redraw, store.drawTime, the
//   browser's layout after it and the step's close), it is written in slices
//   in idle time, each slice as many blocks as fit in LIMIT_MS less the
//   measured redraw and layout (at LIMIT_MS or more, one block a slice; never
//   fewer than one); otherwise in the same edit. The mean counts every block
//   of the song written so far, this edit's and earlier edits'; while no
//   earlier edit of the song has measured one, there is no estimate (the
//   blocks written first are the edited ones, not a sample of the rest), and
//   the rest goes in slices;
// - each slice amends the open step and tells the store only the blocks it
//   wrote (anywhere, where a copy was taken out or the order changed);
// - while playing, the block now under the playhead is written next; a block
//   not yet written plays its old cells until it is (D0k, 23 December 2026);
// - an edit, Undo, Redo or another song while slices are pending cuts them
//   (the store's cut): what is left is kept with the step, and slicing
//   starts again from the new state (resume: the rest carried into the new
//   edit's step, or written on when the song comes back to the step); one
//   Undo step per user edit;
// - save, autosave and every export write every block left first
//   (store.finishPending, ui.finishPending).
// Nothing live calls these edits yet: the screens keep their own paths.
//
//   App.ui.createSlices(store, opts) -> slices
//     opts.clock: { now() -> ms, idle(fn) -> id, cancel(id), layout?() } (the
//       window's performance.now and requestIdleCallback, or setTimeout where
//       there is none; layout lays the page out, as the browser does before
//       its next paint, so its time is measured; none: no layout counted)
//   slices.edit(kind, args, label) -> whether anything changed: kind one of
//       core.planEdits.jobs (tempo, kit, sound, swapChannels), args its own
//       arguments after the song (tempo: [{ speed, bpm? }])
//   slices.pending() -> the block numbers still to write, in the order they will be
//   slices.finish() -> every block left written now; the step closed
//   slices.order() -> the block numbers in the order they were written for the
//       last edit (its whole plan, for checking)
//   slices.estimate() -> { perBlock (the last block), mean (null while no
//       earlier edit of the song measured one), redraw, layout, close, slice }
//       (ms) as the next slice is sized
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The time for the user to feel that the system reacted at once [P:
  // Nielsen 1993, "Usability Engineering", 5.5: 0.1 s]: the edit's visible
  // result, its drawing included.
  var LIMIT_MS = 100;

  // The clock slices are timed and run by (shared with the transport's
  // rest of a song made after a change while playing): w the window (this
  // one where none is given); idle(fn, within) runs fn in idle time, and
  // within ms at the latest where within is given.
  function windowClock(w) {
    w = w || window;
    var p = w.performance;
    return {
      now: function () { return p && p.now ? p.now() : Date.now(); },
      idle: function (fn, within) {
        if (!w.requestIdleCallback) return { timer: w.setTimeout(fn, 0) };
        return { idle: within ? w.requestIdleCallback(fn, { timeout: within }) : w.requestIdleCallback(fn) };
      },
      cancel: function (id) {
        if (!id) return;
        if (id.idle !== undefined && w.cancelIdleCallback) w.cancelIdleCallback(id.idle);
        if (id.timer !== undefined) w.clearTimeout(id.timer);
      },
      layout: function () { if (w.document && w.document.body) w.document.body.getBoundingClientRect(); }
    };
  }

  function createSlices(store, opts) {
    var o = opts || {};
    var clock = o.clock || windowClock();
    var core = App.core;
    var job = null;       // the job being written
    var handle = null;    // the open step it amends
    var waiting = null;   // the next slice's idle call
    var perBlock = null;  // ms the last block took to write
    var written = [];     // the blocks written for the last edit, in order
    // The blocks of the song written so far: their time and count, and the
    // count before this edit (an estimate needs an earlier edit's blocks).
    var pool = { song: null, sum: 0, count: 0, before: 0 };
    var layoutMs = 0;     // the browser's layout after the last redraw
    var closeMs = 0;      // the last step's close

    var songNow = function () { return store.state.song; };
    function poolFor(song) {
      if (pool.song !== song) pool = { song: song, sum: 0, count: 0, before: 0 };
      return pool;
    }
    // The mean a block of the song took; while an edit is being written, only
    // where an earlier edit measured some.
    function mean() {
      if (pool.song !== songNow() || !pool.count || (job && !pool.before)) return null;
      return pool.sum / pool.count;
    }
    function laidOut() {
      if (!clock.layout) return;
      var t = clock.now();
      clock.layout();
      layoutMs = clock.now() - t;
    }
    function stopWaiting() { if (waiting) { clock.cancel(waiting); waiting = null; } }

    // The block under the playhead (while playing) and the block on screen
    // first, then the rest in the order they play from there.
    function prioritise(song, all) {
      var s = store.state;
      var playing = !!s.playing && typeof s.playPosition === 'number' && song.positions[s.playPosition] !== undefined;
      var list = [];
      if (playing) list.push(song.positions[s.playPosition]);
      if (!all) { job.first(list); return; }
      list.push(song.positions[s.position]);
      var from = playing ? s.playPosition : s.position;
      for (var k = 0; k < song.positions.length; k++) list.push(song.positions[(from + k) % song.positions.length]);
      job.first(list.filter(function (b, i) { return typeof b === 'number' && list.indexOf(b) === i; }));
    }
    // Writes the next block, timed. -> its number then
    function writeOne() {
      var pi = job.pending()[0];
      var t = clock.now();
      job.step();
      perBlock = clock.now() - t;
      var p = poolFor(songNow());
      p.sum += perBlock;
      p.count += 1;
      written.push(pi);
      return pi;
    }
    // The blocks a slice wrote, as the store hears them: null (anywhere)
    // where a copy was taken out or the order changed.
    function wroteOf(song, list, count, order) {
      if (song.patterns.length < count || JSON.stringify(song.positions) !== order) return null;
      var out = list.slice();
      for (var i = count; i < song.patterns.length; i++) out.push(i);
      return out.filter(function (b, i) { return out.indexOf(b) === i; });
    }
    function sliceMs() { return Math.max(0, LIMIT_MS - store.drawTime() - layoutMs); }
    // Whether the rest fits in the edit: the time it has taken so far, the
    // blocks left at the mean time a block of the song took, the last redraw,
    // its layout and the step's close. No mean yet: no estimate, so it does not.
    function wholeFits(since) {
      var left = job.pending().length;
      if (!left) return true;
      var m = mean();
      return m !== null && clock.now() - since + left * m + store.drawTime() + layoutMs + closeMs <= LIMIT_MS;
    }
    function schedule() {
      stopWaiting();
      waiting = clock.idle(slice);
    }
    function done() {
      stopWaiting();
      var h = handle;
      job = null;
      handle = null;
      if (!h) return;
      var t = clock.now();
      h.close();
      closeMs = clock.now() - t;
    }
    function slice() {
      waiting = null;
      if (!job || !handle || !handle.isOpen()) return;
      var budget = sliceMs();
      handle.amend(function (song) {
        prioritise(song, false);
        var count = song.patterns.length;
        var order = JSON.stringify(song.positions);
        var list = [];
        var t0 = clock.now();
        do { list.push(writeOne()); } while (job.pending().length && clock.now() - t0 + perBlock <= budget);
        return wroteOf(song, list, count, order);
      });
      laidOut();
      if (job && job.pending().length) schedule(); else done();
    }

    // The store's work: what is left when the step is cut, taken on, written on.
    var work = {
      cut: function () {
        stopWaiting();
        var rest = job ? job.rest() : [];
        job = null;
        handle = null;
        return rest.length ? rest : null;
      },
      retake: function (rest) {
        var song = songNow();
        var out = rest.filter(function (x) { return song.patterns.indexOf(x.pattern) >= 0; })
          .map(function (x) { return { pattern: x.pattern, index: song.patterns.indexOf(x.pattern), given: x.given, was: x.was }; });
        return out.length ? out : null;
      },
      resume: function (rest, h, how) {
        var song = songNow();
        var bound = how === 'restored' ? core.planEdits.rebind(song, rest) : rest.filter(function (x) { return song.patterns.indexOf(x.pattern) >= 0; });
        handle = h;
        job = core.planEdits.songJob(song, function () { return true; }, { only: function () { return false; }, carry: bound });
        written = [];
        if (!job.pending().length) { done(); return; }
        prioritise(song, true);
        schedule();
      },
      finish: function () { finish(); }
    };
    store.setWork(work);

    function edit(kind, args, label) {
      var make = core.planEdits.jobs[kind];
      if (!make) throw new Error('no such song-wide edit: ' + kind);
      var since = clock.now();
      var h = store.open(function (song, carried) {
        job = make.apply(null, [song].concat(args || [], [{ carry: carried || undefined }]));
        written = [];
        poolFor(song).before = pool.count;
        if (!job.result.changed) { job = null; return false; }
        if (!job.pending().length) return true;
        // In the edit itself: the block under the playhead and the one on screen,
        // then the rest too where the whole fits.
        prioritise(song, true);
        var s = store.state;
        var firsts = [song.positions[s.position]];
        if (s.playing && typeof s.playPosition === 'number') firsts.unshift(song.positions[s.playPosition]);
        while (job.pending().length && firsts.indexOf(job.pending()[0]) !== -1) writeOne();
        if (!written.length) writeOne();
        if (wholeFits(since)) while (job.pending().length) writeOne();
        return true;
      }, null, label || 'history.step.song');
      if (!h) return false;
      handle = h;
      laidOut();
      if (job && job.pending().length) schedule(); else done();
      return true;
    }
    function finish() {
      if (!job || !handle || !handle.isOpen()) return;
      stopWaiting();
      handle.amend(function (song) {
        var count = song.patterns.length;
        var order = JSON.stringify(song.positions);
        var list = [];
        while (job.pending().length) list.push(writeOne());
        return wroteOf(song, list, count, order);
      });
      done();
    }

    return {
      edit: edit,
      finish: finish,
      pending: function () { return job ? job.pending() : []; },
      order: function () { return written.slice(); },
      estimate: function () { return { perBlock: perBlock, mean: mean(), redraw: store.drawTime(), layout: layoutMs, close: closeMs, slice: sliceMs() }; }
    };
  }

  ui.SLICE_LIMIT_MS = LIMIT_MS;
  ui.createSlices = createSlices;
  ui.sliceClock = windowClock;
})();
