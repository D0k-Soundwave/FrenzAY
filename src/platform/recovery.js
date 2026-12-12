// SPDX-License-Identifier: GPL-3.0-or-later
// Recovery copies (PLT-008, PLT-018, docs/design/saving.md sections 3, 6
// and 7). While a song is worked on the app keeps automatic copies of it:
// the newest, rewritten at every autosave, and a few older ones spaced out
// in time. If the app closes with changes newer than the song's last save,
// the next start can offer "Restore your work" with the song's name and
// the time, before anything else.
//
// This file is pure logic over a storage object (see storage.js), so it runs
// in the test runner with an in-memory store.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};

  // How many copies of one song are kept, the newest included
  // (docs/design/saving.md 3; an assumption, kept from the first platform code).
  var DEFAULT_KEEP = 5;
  // How far apart the older copies are: an autosave rewrites the newest copy,
  // unless it comes more than this long after the copy before the newest
  // (or, when there is none, after the newest was first written); then the
  // newest is kept as an older copy and a new newest one is started. Five
  // copies so reach back 30 to 40 minutes [C: three full gaps of 10, and the
  // newest up to 10 past the last]. An assumption (docs/design/saving.md 3);
  // undo covers anything finer.
  var DEFAULT_SPACING = 10 * 60 * 1000;

  var STATE = 'state:';   // one record per song: its title, newest time, saves
  var COPY = 'copy:';     // the copies themselves

  function pad(n) { return ('000000000000' + n).slice(-12); }
  function copyKey(songId, seq) { return COPY + songId + ':' + pad(seq); }

  // options: { keep, spacing, now }
  function createRecovery(storage, options) {
    var o = options || {};
    var store = storage.STORES.RECOVERY;
    var keep = o.keep || DEFAULT_KEEP;
    var spacing = o.spacing === undefined ? DEFAULT_SPACING : o.spacing;
    var now = o.now || function () { return Date.now(); };
    if (!(keep >= 1)) throw new RangeError('keep must be at least 1');

    function copyKeysFor(songId) {
      var prefix = COPY + songId + ':';
      return storage.keys(store).then(function (keys) {
        return keys.filter(function (k) { return String(k).indexOf(prefix) === 0; }).sort();
      });
    }

    function getState(songId) { return storage.get(store, STATE + songId); }
    function putState(record) { return storage.set(store, STATE + record.songId, record); }

    function trim(songId) {
      return copyKeysFor(songId).then(function (keys) {
        var extra = keys.slice(0, Math.max(0, keys.length - keep));
        return Promise.all(extra.map(function (k) { return storage.remove(store, k); }));
      });
    }

    // The newest copy and the one before it, without their text.
    function lastTwo(songId) {
      return copyKeysFor(songId).then(function (keys) {
        return Promise.all(keys.slice(-2).map(function (k) { return storage.get(store, k); }));
      }).then(function (records) {
        var list = records.filter(Boolean);
        return { newest: list[list.length - 1] || null, before: list.length > 1 ? list[0] : null };
      });
    }

    // Keeps the song as it stands. `text` is the song as text (the project
    // file's JSON). The newest copy is rewritten, or kept as an older copy
    // and a new newest one started (see DEFAULT_SPACING).
    // Resolves { ok: true, kept, time } or { ok: false, error }: it never
    // rejects, because a failed autosave must not interrupt the user.
    // at (optional): when the song was as given, for a copy handed over as
    // the page went and written at the next start; now if left out.
    function autosave(songId, title, text, at) {
      if (typeof songId !== 'string' || !songId || songId.indexOf(':') !== -1) {
        return Promise.resolve({ ok: false, error: 'bad song id' });
      }
      if (typeof text !== 'string') return Promise.resolve({ ok: false, error: 'song text must be a string' });
      var time = typeof at === 'number' && at >= 0 ? at : now();
      var write = function (seq, first) {
        var record = { songId: songId, title: String(title || ''), time: time, first: first, seq: seq, text: text };
        return storage.set(store, copyKey(songId, seq), record);
      };
      return Promise.all([getState(songId), lastTwo(songId)]).then(function (got) {
        var state = got[0];
        var newest = got[1].newest;
        var seq = ((state && state.seq) || 0) + 1;
        var first = time;
        // Spacing 0 keeps every autosave as a copy of its own.
        if (newest && spacing > 0) {
          var started = newest.first === undefined ? newest.time : newest.first;
          var since = got[1].before ? got[1].before.time : started;
          if (time - since <= spacing) {
            // Not yet far enough from the copy before it: rewrite it.
            seq = newest.seq;
            first = started;
          }
        }
        return write(seq, first).catch(function () {
          // Probably full: drop this song's oldest copy and try once more.
          // Only when another copy remains: a song's one copy is never
          // given up for a write that may fail again, or the user would be
          // left with nothing at the moment storage is failing.
          return copyKeysFor(songId).then(function (keys) {
            var others = keys.filter(function (k) { return k !== copyKey(songId, seq); });
            if (keys.length < 2 || !others.length) throw new Error('storage refused the autosave');
            return storage.remove(store, others[0]).then(function () { return write(seq, first); });
          });
        }).then(function () {
          var record = { songId: songId, title: String(title || ''), time: time, seq: Math.max(seq, (state && state.seq) || 0) };
          if (state && state.savedAt !== undefined) record.savedAt = state.savedAt;
          if (state && state.declinedAt !== undefined) record.declinedAt = state.declinedAt;
          return putState(record);
        }).then(function () { return trim(songId); })
          .then(function () { return copyKeysFor(songId); })
          .then(function (keys) { return { ok: true, kept: keys.length, time: time }; });
      }).catch(function (e) {
        return { ok: false, error: (e && e.message) || String(e) };
      });
    }

    // The kept copies of one song, newest first, without their text.
    function list(songId) {
      return copyKeysFor(songId).then(function (keys) {
        return Promise.all(keys.map(function (k) { return storage.get(store, k); }));
      }).then(function (records) {
        return records.filter(Boolean)
          .sort(function (a, b) { return b.seq - a.seq; })
          .map(function (r) { return { songId: r.songId, title: r.title, time: r.time, seq: r.seq }; });
      });
    }

    // One copy with its text: the newest, or the one with the given seq.
    function load(songId, seq) {
      return list(songId).then(function (items) {
        if (items.length === 0) return null;
        var want = seq === undefined ? items[0].seq : seq;
        return storage.get(store, copyKey(songId, want));
      });
    }

    // Every song that has copies, newest first, with whether it is to be
    // offered at start: [{ songId, title, time, copies, offer }].
    function songs() {
      return storage.keys(store).then(function (keys) {
        var stateKeys = keys.filter(function (k) { return String(k).indexOf(STATE) === 0; });
        return Promise.all(stateKeys.map(function (k) { return storage.get(store, k); }));
      }).then(function (states) {
        return Promise.all(states.filter(Boolean).map(function (s) {
          return copyKeysFor(s.songId).then(function (keys) {
            // Offered when the newest copy is newer than the last save of
            // any kind, and newer than the last time the offer was refused.
            var after = Math.max(s.savedAt === undefined ? -Infinity : s.savedAt, s.declinedAt === undefined ? -Infinity : s.declinedAt);
            return { songId: s.songId, title: s.title, time: s.time, copies: keys.length, offer: s.time > after };
          });
        }));
      }).then(function (items) {
        return items.filter(function (i) { return i.copies > 0; })
          .sort(function (a, b) { return b.time - a.time; });
      });
    }
    var strip = function (i) { return { songId: i.songId, title: i.title, time: i.time, copies: i.copies }; };

    // Every song to offer at start, newest first: [{ songId, title, time,
    // copies }]. Empty when there is nothing to offer.
    function pending() {
      return songs().then(function (items) { return items.filter(function (i) { return i.offer; }).map(strip); });
    }

    // Every song kept on this computer ("Carry on", Open recent), newest first.
    function recent() { return songs().then(function (items) { return items.map(strip); }); }

    // The song was saved through a save dialog or back into its own file:
    // the file is now the real save, so its copies are dropped.
    function markSaved(songId) { return discard(songId); }

    // The song was saved as a download. The page cannot know whether the
    // file was kept, so the copies stay; but changes up to now count as
    // saved and are not offered at the next start.
    function markDownloaded(songId) { return stamp(songId, 'savedAt'); }

    // The user chose not to restore the song. Its copies stay, and it is
    // not offered again at start until it has newer changes.
    function decline(songId) { return stamp(songId, 'declinedAt'); }

    function stamp(songId, field) {
      return getState(songId).then(function (state) {
        if (!state) return undefined;
        state[field] = Math.max(now(), state.time);
        return putState(state);
      });
    }

    // The user removed the song, or its copies are no longer wanted.
    function discard(songId) {
      return copyKeysFor(songId).then(function (keys) {
        return Promise.all(keys.map(function (k) { return storage.remove(store, k); }));
      }).then(function () { return storage.remove(store, STATE + songId); });
    }

    return {
      keep: keep,
      spacing: spacing,
      autosave: autosave,
      list: list,
      load: load,
      pending: pending,
      recent: recent,
      markSaved: markSaved,
      markDownloaded: markDownloaded,
      decline: decline,
      discard: discard
    };
  }

  platform.createRecovery = createRecovery;
  platform.RECOVERY_DEFAULT_KEEP = DEFAULT_KEEP;
  platform.RECOVERY_DEFAULT_SPACING = DEFAULT_SPACING;
})();
