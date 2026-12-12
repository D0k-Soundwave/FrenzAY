// SPDX-License-Identifier: GPL-3.0-or-later
// Keeping the open song (PLT-008, PLT-016; docs/design/saving.md sections
// 2, 4 and 12). Watches the store for changes to the song and keeps an
// automatic copy of it a moment after each change, and tells the store how
// the song is kept, for the indicator in the top bar.
//
// Two flags:
//   unsaved  changed since the last save of any kind
//   waiting  a change not yet in an automatic copy
//
// Pure: no page. The clock and the project file layer are handed in.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var KEEPING = Object.freeze({
    // A copy is written this long after the last change [A, saving.md 2]...
    quiet: 2000,
    // ...and at least this often while changes keep coming [A, saving.md 2].
    longest: 10000,
    // The waiting song is also handed over as it changes (options.handOver):
    // at once on a change after a pause, then at most this often while
    // changes keep coming, so a drag over many frames writes it a few times
    // a second, not at every frame [A].
    handOver: 250
  });

  // A new id for the songs of this visit: copies belong to the open
  // session, not to a file (saving.md 11). Letters and digits only: the
  // copies' names use ':' to separate their parts.
  var made = 0;
  function newSongId() {
    made += 1;
    return Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36) + made.toString(36);
  }

  // store: from createStore().
  // options: {
  //   io:         function giving a promise of the project file layer
  //               (createProjectIO), whose autosaveSong is used
  //   clock:      { now, setTimeout, clearTimeout }: the window, or a fake
  //   persistent: whether the browser keeps anything; null or left out
  //               while not yet known (see setPersistent)
  //   newId:      makes a song id (newSongId if left out)
  //   tabs:       { hold(songId), drop(songId) }: the open song is held so
  //               that other tabs see it is open here (saving.md 11)
  //   leave:      function (songId, song), called at once by leaving() with
  //               a song still waiting to be kept, as the page goes
  //   handOver:   function (songId, song), the same hand-over made as the
  //               song changes (KEEPING.handOver): a page that goes may not
  //               run, or not finish, its last moment (measured
  //               7 December 2026: the next start found no hand-over and
  //               no copy, 2 of about 1,000 reloads in Chrome)
  //   forget:     function (songId), called once a copy of the song is
  //               written and nothing waits: its hand-over is no longer needed
  // }
  function createKeeper(store, options) {
    var o = options || {};
    var clock = o.clock;
    var makeId = o.newId || newSongId;
    var persistent = o.persistent === undefined ? null : o.persistent;

    var song = store.state.song;
    var songId = makeId();
    var file = null;          // { name, handle, how } once saved or opened from a file
    var unsaved = false;
    // The types the last save wrote when it left out the project file
    // (import-export.md 12.2 point 3): until a project file is saved, a
    // song changed since its project file, or with none, is only partly saved.
    var others = [];
    var waiting = false;
    var writing = 0;
    var notKept = false;      // the last copy was refused
    // A backup file the user chose because the browser keeps nothing
    // (saving.md 9): { name, handle }, rewritten at every autosave.
    var backup = null;
    var backupFailed = false; // the last rewrite of it was refused
    var firstAt = null;       // when the change that is waiting first came
    var lastAt = null;        // when the last change came
    var timer = null;
    var seen = store.revision();
    var listeners = [];
    var held = null;
    // Every song this page has had open in this visit: their changes were
    // made here, so the start offer never offers them (song-files.js).
    var had = [];

    // Holds the open song for this tab, and lets the one before go.
    function holdOpen() {
      if (had.indexOf(songId) === -1) had.push(songId);
      if (!o.tabs || held === songId) return;
      if (held !== null) o.tabs.drop(held);
      held = songId;
      o.tabs.hold(songId);
    }

    function shown() {
      var onScreenOnly = notKept || (persistent === false && unsaved);
      // A backup file that is being written keeps the song.
      if (onScreenOnly && !(backup && !backupFailed)) return 'not-kept';
      if (waiting || writing) return 'saving';
      if (file && !unsaved) return 'saved';
      if (others.length) return 'partial';
      return 'kept';
    }

    // Whether closing the tab now could lose work (saving.md 8): a copy is
    // still to be written, or the song is kept nowhere. A song saved only
    // as other types counts as not saved to a file (import-export.md 12.2
    // point 3): the user may think it is kept, and only a project file keeps it.
    function atRisk() {
      var s = shown();
      return waiting || writing > 0 || s === 'not-kept' || s === 'partial';
    }

    function publish() {
      store.set({ keeping: shown(), fileName: file ? file.name : null, savedTypes: others.slice() });
      listeners.slice().forEach(function (fn) { fn(info()); });
    }

    function info() {
      return { songId: songId, had: had.slice(), unsaved: unsaved, waiting: waiting, writing: writing > 0, notKept: notKept, file: file, backup: backup, others: others.slice() };
    }

    function stopTimer() {
      if (timer !== null) { clock.clearTimeout(timer); timer = null; }
    }

    function schedule() {
      stopTimer();
      var due = Math.min(lastAt + KEEPING.quiet, firstAt + KEEPING.longest);
      timer = clock.setTimeout(function () { timer = null; write(); }, Math.max(0, due - clock.now()));
    }

    // Writes the song as it stands now. Resolves when the copy is written
    // or refused. Never rejects.
    function write() {
      stopTimer();
      if (!waiting) return Promise.resolve();
      var id = songId;
      var forSong = song;
      waiting = false;
      firstAt = null;
      writing += 1;
      publish();
      var toBackup = backup;
      var failed = function (e) { return { ok: false, error: (e && e.message) || String(e) }; };
      var backedUp = null;
      return o.io().then(function (io) {
        return io.autosaveSong(id, forSong).then(null, failed).then(function (result) {
          if (!toBackup) return result;
          // And the backup file, through its handle: never a dialog.
          return io.writeBackup(forSong, toBackup.handle).then(null, failed).then(function (r) {
            backedUp = r.ok;
            return result;
          });
        });
      }).then(null, failed)
        .then(function (result) {
          writing -= 1;
          // Another song came in while this one was written: it is not ours to report.
          if (id !== songId) return;
          if (backedUp !== null && toBackup === backup) backupFailed = !backedUp;
          notKept = !result.ok;
          if (!result.ok && !backedUp && !waiting) {
            // Still not kept: it waits for the next change or the next flush.
            waiting = true;
          }
          // Kept, and nothing newer waits: the hand-over is not needed.
          if (result.ok && !waiting && writing === 0 && o.forget) o.forget(id);
          publish();
        });
    }

    // The waiting song handed over as it changes (options.handOver).
    var handedAt = null;
    var handTimer = null;
    function stopHandOver() {
      if (handTimer !== null) { clock.clearTimeout(handTimer); handTimer = null; }
    }
    function handOverNow() {
      stopHandOver();
      handedAt = clock.now();
      o.handOver(songId, song);
    }
    function handOverSoon() {
      if (!o.handOver) return;
      var since = handedAt === null ? Infinity : clock.now() - handedAt;
      if (since >= KEEPING.handOver) { handOverNow(); return; }
      if (handTimer !== null) return;
      handTimer = clock.setTimeout(function () {
        handTimer = null;
        if (waiting) handOverNow();
      }, KEEPING.handOver - since);
    }

    function changed() {
      var at = clock.now();
      unsaved = true;
      if (!waiting) firstAt = at;
      waiting = true;
      lastAt = at;
      schedule();
      handOverSoon();
      publish();
    }

    // Starts afresh for a song put in the store. Restoring and opening
    // (steps 2 and 3) say what the song is through adopt().
    function fresh(details) {
      var d = details || {};
      stopTimer();
      stopHandOver();
      handedAt = null;
      song = store.state.song;
      songId = d.songId || makeId();
      file = d.file || null;
      others = [];
      unsaved = !!d.unsaved;
      waiting = false;
      notKept = false;
      // A backup file belongs to the song it was chosen for.
      backup = null;
      backupFailed = false;
      firstAt = null;
      seen = store.revision();
      holdOpen();
      // A song that is new here (a copy opened from another tab's song)
      // is kept at once, as after a change.
      if (d.keepNow) { changed(); return; }
      publish();
    }

    store.subscribe(function (state, what) {
      if (what.indexOf('song') === -1) return;
      if (state.song !== song) { fresh(); return; }
      var now = store.revision();
      if (now === seen) return;
      seen = now;
      changed();
    });

    holdOpen();
    publish();

    return {
      info: info,
      shown: shown,
      atRisk: atRisk,
      // The user chose a backup file ({ name, handle }) and the song as it
      // stands is in it: later copies are written to it too (saving.md 9).
      setBackup: function (chosen) {
        backup = chosen || null;
        backupFailed = false;
        publish();
      },
      // Writes a waiting change at once: for when the tab is hidden or the
      // page is about to go.
      flush: write,
      // The page is going: a waiting change is handed over in this same
      // moment (options.leave), before flush's write, which the page may
      // not live to finish (saving.md 2). A copy whose write has begun and
      // not ended is handed over too, for the same reason.
      leaving: function () {
        if ((waiting || writing > 0) && o.leave) o.leave(songId, song);
      },
      // The storage has answered: whether the browser keeps anything.
      setPersistent: function (value) { persistent = value; publish(); },
      // The song was saved to a file: { name, handle, how }. `since` is
      // store.revision() when the save began; a change made while the save
      // dialog was open is still unsaved.
      saved: function (savedFile, since) {
        file = savedFile;
        others = [];
        if (store.revision() === since) {
          stopTimer();
          unsaved = false;
          waiting = false;
          firstAt = null;
          notKept = false;
          stopHandOver();
          if (o.forget) o.forget(songId);
        }
        publish();
      },
      // The song was saved as other types and no project file
      // (import-export.md 12.2 point 3): types, their ids ('wav', 'pt3').
      savedOthers: function (types) {
        others = (types || []).slice();
        publish();
      },
      // Puts a song in the store with what is known of it:
      // { songId, file: { name, handle, how }, unsaved, keepNow }.
      adopt: function (newSong, details) {
        stopTimer();
        song = newSong;
        store.setSong(newSong);
        fresh(details);
      },
      subscribe: function (fn) {
        listeners.push(fn);
        return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
      }
    };
  }

  ui.KEEPING = KEEPING;
  ui.createKeeper = createKeeper;
})();
