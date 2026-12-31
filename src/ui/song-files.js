// SPDX-License-Identifier: GPL-3.0-or-later
// What the app does with whole songs (docs/design/saving.md sections 5 to
// 7): "Restore your work" at start and Earlier copies. It joins the store
// and the keeper to the platform layer; the dialogs that use it are drawn
// elsewhere.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The reminder to save a file comes after this much work on a song never
  // saved to one [A, saving.md 10: 15 minutes].
  var REMIND_AFTER = 15 * 60 * 1000;

  // store: from createStore(). keeper: from createKeeper().
  // options: {
  //   adapter: function giving a promise of the platform adapter
  //   io:      function giving a promise of createProjectIO(adapter)
  // }
  //   clock:   { now } (Date if left out), for the reminder
  //   ask:     function giving a promise of 'save', 'dont' or 'cancel':
  //            the save.leave-unkept question, asked before another song
  //            takes the place of one kept nowhere (saving.md 5)
  //   confirmNew: function giving a promise of true (start it) or false:
  //            asked before a new project takes the place of the open one
  //            when there is a step of undo to lose (UIX-029)
  //   sounds: function (file: { name, bytes }) -> promise: a sounds file
  //            opened goes to My sounds (import-export.md 12.1)
  function createSongFiles(store, keeper, options) {
    var o = options || {};
    var now = o.clock ? o.clock.now : function () { return Date.now(); };

    // Copies of one song, newest first, each with its song's title.
    function copiesOf(adapter, songId) {
      return adapter.listAutosaves(songId);
    }

    // What to offer at start (saving.md 7), or null when there is nothing:
    // { first: { songId, title, time, seq }, songs: [...],
    //   older: [{ songId, seq, title, time }] }. `older` holds the older
    // copies of the first song, then the newest copy of each other song.
    // first.seconds is how long that copy plays (null if it cannot be
    // read or played), shown on the offer (saving.md 15, reading 9).
    // A song open in another tab is not offered: it is not lost. Nor is any
    // song open here in this visit: the offer can come after the first
    // changes, whose copy is then this page's own, and after another song
    // has taken that one's place (keeper info().had).
    // A lesson's own song, kept for Carry on, is not offered either
    // (lessons.md section 6): the lessons' kept record names it.
    function lessonSongs(adapter) {
      if (!adapter.getSetting) return Promise.resolve([]);
      return Promise.resolve(adapter.getSetting('lessons')).then(function (rec) {
        var ls = rec && rec.lessons && typeof rec.lessons === 'object' ? rec.lessons : {};
        return Object.keys(ls).map(function (id) { return ls[id] && ls[id].songId; }).filter(function (x) { return typeof x === 'string' && x; });
      }, function () { return []; });
    }
    function startOffer() {
      return o.adapter().then(function (adapter) {
        return Promise.all([adapter.pendingRestore(), lessonSongs(adapter)]).then(function (got) {
          var all = got[0], lessons = got[1];
          return Promise.all(all.map(function (s) { return adapter.songOpenElsewhere(s.songId); })).then(function (open) {
            var here = keeper.info().had || [keeper.info().songId];
            return all.filter(function (s, i) { return !open[i] && here.indexOf(s.songId) === -1 && lessons.indexOf(s.songId) === -1; });
          });
        }).then(function (songs) {
          if (!songs.length) return null;
          return copiesOf(adapter, songs[0].songId).then(function (copies) {
            var first = copies[0];
            var older = copies.slice(1).concat(songs.slice(1).map(function (s) {
              return { songId: s.songId, seq: undefined, title: s.title, time: s.time };
            }));
            return lengthOf(first).then(function (seconds) {
              return {
                first: { songId: first.songId, title: first.title, time: first.time, seq: first.seq, seconds: seconds },
                songs: songs,
                older: older
              };
            });
          });
        });
      });
    }

    // How long one copy plays, in seconds, or null.
    function lengthOf(copy) {
      return o.io().then(function (io) { return io.restoreSong(copy.songId, copy.seq); }).then(function (read) {
        return read.ok ? App.core.playingSeconds(read.song) : null;
      }).then(null, function () { return null; });
    }

    // Leaves the song now open: any waiting change is written, and the song
    // stays under "Carry on" without being offered at the next start.
    function leave(adapter) {
      var id = keeper.info().songId;
      return keeper.flush().then(function () { return adapter.declineRestore(id); });
    }

    // Starting a new project (UIX-029; owner's ruling of 12 December 2026): any song put in place of the project
    // open (New, Open, Open recent, a copy restored, an import that opens as a song of its own, a style, an
    // example, a lesson or the demo) clears the undo history, so when there is a step to lose the user is asked
    // first (options.confirmNew). Then the open song is left (see leave). Resolves true to go on, false to stay.
    // adapter null: nothing to leave (the open song's own newest copy carries on).
    function confirmed(adapter) {
      var lose = !!(store.canUndo && (store.canUndo() || store.canRedo()));
      var ask = lose && o.confirmNew ? o.confirmNew() : Promise.resolve(true);
      return ask.then(function (ok) {
        if (!ok) return false;
        return adapter ? leave(adapter).then(function () { return true; }) : true;
      });
    }

    // Before another song takes the place of the open one: when the open
    // song is kept nowhere, asks first (save.leave-unkept). Resolves true
    // to go on, false to stay.
    function mayLeave() {
      if (keeper.shown() !== 'not-kept' || !o.ask) return Promise.resolve(true);
      return o.ask().then(function (choice) {
        if (choice === 'dont') return true;
        if (choice !== 'save') return false;
        return saveSong(false).then(function (result) { return !!result.ok; });
      });
    }
    // Runs go() only if the open song may be left; resolves null if not.
    function leaving(go) {
      return function () {
        var args = arguments;
        return mayLeave().then(function (ok) { return ok ? go.apply(null, args) : null; });
      };
    }

    // Opens a copy: the newest of the song when seq is left out.
    // The newest carries on under its own id. An older one is given a new
    // id, so that its autosaves cannot write over the newer copies, which
    // stay listed (saving.md 7). The song that was open is left (see leave).
    // others: songs offered with it at start that were not chosen; they are
    // not offered again until they change.
    // Resolves { ok: true } or { ok: false, error }.
    function restore(songId, seq, others) {
      return Promise.all([o.adapter(), o.io()]).then(function (got) {
        var adapter = got[0], io = got[1];
        return copiesOf(adapter, songId).then(function (copies) {
          if (!copies.length) return { ok: false, error: 'no copy' };
          var newest = seq === undefined || seq === copies[0].seq;
          var open = keeper.info().songId;
          // The newest carries on under the song's own id, so it may be
          // open in one tab only (saving.md 11).
          var free = newest && open !== songId ? adapter.songOpenElsewhere(songId) : Promise.resolve(false);
          return free.then(function (elsewhere) {
            if (!elsewhere) return carryOn();
            var title = copies[0].title || ui.t('song');
            tell('save.open-elsewhere', { song: title }, { label: 'save.open-copy', run: function () { return openCopy(songId); } });
            return { ok: false, elsewhere: true };
          });

          function carryOn() {
          // Any copy takes the place of the project open: asked first when the undo history would be lost (UIX-029).
          var leaving = open !== songId || !newest ? confirmed(adapter) : confirmed(null);
          return leaving.then(function (go) { return go ? io.restoreSong(songId, newest ? copies[0].seq : seq) : null; }).then(function (read) {
            if (!read) return null;
            if (!read.ok) { if (read.wording) tell(read.wording, {}); return read; }
            keeper.adopt(read.song, newest ? { songId: songId, unsaved: true } : { unsaved: true });
            var drop = (others || []).filter(function (id) { return id !== songId; });
            if (!newest) drop.push(songId);
            return Promise.all(drop.map(function (id) { return adapter.declineRestore(id); }))
              .then(function () { return { ok: true }; });
          });
          }
        });
      });
    }

    // Open a copy (saving.md 11): the newest copy of a song open in another
    // tab, as a song of its own, named "{song} (copy)", with its own copies.
    // Resolves { ok: true } or { ok: false, error }; null if the open song
    // may not be left.
    function openCopy(songId) {
      return mayLeave().then(function (ok) {
        if (!ok) return null;
        return Promise.all([o.adapter(), o.io()]).then(function (got) {
          var adapter = got[0], io = got[1];
          return io.restoreSong(songId).then(function (read) {
            if (!read.ok) { if (read.wording) tell(read.wording, {}); return read; }
            return confirmed(adapter).then(function (go) {
              if (!go) return null;
              var song = read.song;
              song.title = ui.t('save.copy-name', { song: song.title || ui.t('song') });
              keeper.adopt(song, { unsaved: true, keepNow: true });
              store.set({ notice: '' });
              return { ok: true };
            });
          });
        });
      });
    }

    // The user chose a song in the start offer: songs offered but not
    // chosen are not offered again until they change.
    function restoreFromOffer(offer, songId, seq) {
      var others = offer.songs.map(function (s) { return s.songId; });
      return restore(songId, seq, others);
    }

    // Don't restore: every song offered keeps its copies, and none is
    // offered again until it changes (saving.md 7).
    function declineStart(offer) {
      return o.adapter().then(function (adapter) {
        return Promise.all(offer.songs.map(function (s) { return adapter.declineRestore(s.songId); }));
      });
    }

    // The copies of the song now open, newest first, after any waiting
    // change is written.
    function earlier() {
      return keeper.flush().then(function () { return o.adapter(); }).then(function (adapter) {
        return copiesOf(adapter, keeper.info().songId);
      });
    }

    // ---- Save, Save as, Open, Open recent, New song (saving.md 5 and 6)

    // What the user must be told, in the words of the view they are in.
    // action: { label, run }: a button the status bar shows beside it;
    // true for Save a file.
    function tell(key, values, action) {
      var text = ui.t(key, values, store.state.view);
      var a = action === true ? { label: 'save.panel.save-file', run: function () { return saveSong(false); } } : action;
      store.set({ notice: text, noticeAction: a ? { notice: text, label: a.label, run: a.run } : null });
    }

    // The project with its songs in their numbers: while another song of the project is open its fields are the
    // project's own (songs-model.js), so a file written from it puts them back first.
    function inItsNumbers() {
      var s = store.state;
      return s.songOpen > 0 && ui.songsModel ? ui.songsModel.canonical(s.song, s.songOpen) : s.song;
    }

    // Saves the song. asking: always ask where (Save as). Otherwise back
    // into the song's own file when the browser lets the page write to it,
    // else the save dialog, else a download (saving.md 6).
    // Resolves the platform's save result.
    function saveSong(asking, named) {
      var since = store.revision();
      var file = keeper.info().file;
      return keeper.flush().then(function () { return o.io(); }).then(function (io) {
        return io.saveSong(named || inItsNumbers(), {
          handle: asking || !file ? undefined : file.handle || undefined,
          startIn: file && file.handle ? file.handle : undefined,
          songId: keeper.info().songId,
          untitled: ui.t('song'),
          description: ui.t('file.description')
        });
      }).then(function (result) {
        if (result.ok) {
          keeper.saved({ name: result.name, handle: result.handle || null, how: result.how }, since);
          tell(result.how === 'download' ? 'save.downloaded' : 'save.saved', { file: result.name });
        } else if (!result.cancelled) {
          tell('save.failed', { reason: result.error });
        }
        return result;
      });
    }

    // Opens a song file. The song left stays under "Carry on". Never asks
    // "Save changes?": the song left is already kept (saving.md 5).
    // Resolves null if cancelled, else { ok: true } or { ok: false, error }.
    function open() {
      return Promise.all([o.adapter(), o.io()]).then(function (got) {
        var adapter = got[0], io = got[1];
        return io.openSong({ description: ui.t('file.description') }).then(function (read) {
          if (!read) return null;
          if (!read.ok) {
            if (read.notProject) tell('open.not-project', { file: read.name });
            else if (read.wording) tell(read.wording, { file: read.name });
            else tell('open.failed', { file: read.name, reason: reasonFor(read.error, store.state.view) });
            return { ok: false, error: read.error };
          }
          return adoptOpened(adapter, read.song, read.name, read.handle);
        });
      });
    }

    // A song file read: it takes the open song's place, and saves back to
    // its own file.
    function adoptOpened(adapter, song, name, handle) {
      return confirmed(adapter).then(function (go) {
        if (!go) return null;
        keeper.adopt(song, { file: { name: name, handle: handle || null, how: handle ? 'handle' : null }, unsaved: false });
        store.set({ notice: '' });
        return { ok: true };
      });
    }

    // ---- Import (docs/design/import-export.md 2, help text S)

    // The readers load on first use (NFR-008).
    var loadGroup = o.load || function (group) { return App.load(group); };

    // A reason from a reader, fitted to the sentence it goes in: after a
    // colon in Pro ("Couldn't import x: the file is ..."), as a sentence of
    // its own in Simple.
    function reasonFor(text, view) {
      var s = String(text || '');
      if (view === 'simple') return s;
      return s.charAt(0).toLowerCase() + s.slice(1).replace(/\.$/, '');
    }

    // In Pro a fresh import opens on Convert's Import report (UIX-022), where its lines are.
    function openReport(song) {
      if (store.state.view === 'pro' && song.importReport) store.set({ stage: 'convert', convertTab: 'report', start: false });
    }

    // The report stays with the song (Convert's Import report), replaced by the next import's.
    function keepReport(song, kind, file, read) {
      var kept = importReportOf(kind, file.name, read);
      if (kept) song.importReport = kept; else delete song.importReport;
    }

    // File, Open… (import-export.md 12.1): one command for every file the
    // app reads. A project file opens as it is, and saves back into itself;
    // a PT3, STC, MIDI, MOD, score or tab comes in as a new song; a sounds
    // file goes to My sounds (options.sounds); a recording (PSG, YM, VGM, a
    // sound file) is not a song and says so. The song left stays under
    // "Carry on".
    // Resolves null if cancelled; { ok: true, kind: 'pt3', name, title,
    // report: [sentences] } (the dialog's title and lines, report empty
    // when there is nothing to say); { ok: true, kind: 'project' };
    // { ok: false, recording: true } or { ok: false, error }.
    function importSong() {
      var view = store.state.view;
      return loadGroup('formats').then(function () {
        return o.adapter();
      }).then(function (adapter) {
        var accept = App.core.openableSongExtensions().concat(['.pt3', '.stc', '.sqt', '.stp', '.mid', '.midi', '.mod', '.musicxml', '.mxl', '.xml', '.txt', App.identity.soundFileExtension, '.psg', '.ym', '.vgm']);
        return adapter.openFile({ accept: accept, description: ui.t('import.formats', null, view), kind: 'open' }).then(function (file) {
          return file ? importRead(adapter, file, view) : null;
        });
      });
    }

    // A file read, by what it holds: a MIDI file, a project file, a PT3
    // (the readers are loaded). file: { name, bytes, handle }. Resolves as
    // importSong does.
    function isSoundsFile(file) {
      var ending = ((file.name || '').match(/\.[^.]*$/) || [''])[0].toLowerCase();
      return ending === String(App.identity.soundFileExtension).toLowerCase();
    }
    function soundRecording(file) {
      tell('recording.not-song', { file: file.name });
      return { ok: false, recording: true };
    }

    // Every Import ends in words: a reader that fails in a way it does not
    // name (a damaged file it did not foresee) is caught here, the status
    // bar says the file could not be brought in, and the song stays.
    function importRead(adapter, file, view) {
      var unforeseen = function () {
        var why = ui.t('importer.unforeseen', null, view);
        tell('import.failed', { file: file.name, reason: reasonFor(why, view) });
        return { ok: false, error: why };
      };
      var r;
      try { r = readByKind(adapter, file, view); } catch { return Promise.resolve(unforeseen()); }
      return Promise.resolve(r).then(null, unforeseen).then(function (result) {
        // A file opened goes on Open recent (import-export.md 12.1 point 4).
        if (!result || !result.ok || !adapter.rememberFile) return result;
        return adapter.rememberFile(file).then(function () { return result; }, function () { return result; });
      });
    }

    function readByKind(adapter, file, view) {
      var formats = App.formats;
      var bytes = file.bytes;
      // A sound recording is not a song (NOT-020): the status bar says so and
      // the song open stays.
      if (recordingByName(file)) return soundRecording(file);
      // A sounds file goes to My sounds, as Import sounds did (One Open, one Save, 5 December 2026, item 1).
      if (isSoundsFile(file) && o.sounds) return Promise.resolve(o.sounds(file)).then(function () { return { ok: true, kind: 'sounds', name: file.name }; });
      if (formats.isMIDI ? formats.isMIDI(bytes) : isMIDIFile(bytes)) return importMIDIFile(adapter, file, view);
      // A file named as MIDI that is not a PT3 inside: the MIDI reader says
      // why it cannot read it, in its own words (import-export.md 8).
      if (/\.midi?$/i.test(file.name || '') && !formats.isPT3(bytes)) return importMIDIFile(adapter, file, view);
      if (isScoreFile(file)) return importScoreFile(adapter, file, view);
      if (/\.mod$/i.test(file.name || '')) return importMODFile(adapter, file, view);
      if (/\.txt$/i.test(file.name || '')) return importTextTab(file, view);
      if (/\.stc$/i.test(file.name || '')) return importSTCFile(adapter, file, view);
      if (/\.sqt$/i.test(file.name || '')) return importSTCFile(adapter, file, view, 'sqt');
      if (/\.stp$/i.test(file.name || '')) return importSTCFile(adapter, file, view, 'stp');
      if (!formats.isPT3(bytes)) {
        // One reader for a project file and a .xay (core.readProjectReady).
        return App.core.readProjectReady(bytes).then(function (project) {
          if (project.ok) return adoptOpened(adapter, project.song, file.name, file.handle).then(function (r) { if (r) r.kind = 'project'; return r; });
          // A file named as a project says what the project reader found,
          // not that it is no PT3.
          var ending = ((file.name || '').match(/\.[^.]*$/) || [''])[0].toLowerCase();
          var projectEndings = App.core.openableSongExtensions().map(function (e) { return e.toLowerCase(); });
          if (projectEndings.indexOf(ending) !== -1) {
            if (project.wording) { tell(project.wording, { file: file.name }); return { ok: false, error: project.error }; }
            tell('import.failed', { file: file.name, reason: reasonFor(project.error, view) });
            return { ok: false, error: project.error };
          }
          if (formats.isPSG(bytes) || formats.isYM(bytes) || formats.isVGM(bytes)) {
            tell('import.recording', { file: file.name });
            return { ok: false, recording: true };
          }
          return readAsPT3(adapter, file, view, bytes);
        });
      }
      return readAsPT3(adapter, file, view, bytes);
    }

    function readAsPT3(adapter, file, view, bytes) {
      var formats = App.formats;
      if (!formats.isPT3(bytes) && recordingByStart(bytes)) return soundRecording(file);
      // A file that is no kind of song this app reads, and is not named as a
      // PT3 (which has its own reasons), says so in one sentence.
      if (!formats.isPT3(bytes) && !/\.pt3$/i.test(file.name || '')) {
        tell('import.unknown-kind', {});
        return { ok: false, error: ui.t('import.unknown-kind', null, view) };
      }
      var read = formats.importPT3(bytes);
      if (!read.ok) {
        tell('import.failed', { file: file.name, reason: reasonFor(read.error, view) });
        return { ok: false, error: read.error };
      }
      var song = read.song;
      if (!song.title) song.title = file.name.replace(/\.[^.]*$/, '');
      // Saved as PT3 again, the song comes back as this file (EXP-012):
      // byte for byte unedited, only the edited parts written again.
      if (formats.keepPT3) formats.keepPT3(bytes, song);
      keepReport(song, 'pt3', file, read);
      return confirmed(adapter).then(function (go) {
        if (!go) return null;
        keeper.adopt(song, { unsaved: true, keepNow: true });
        openReport(song);
        var report = importSentences(read.report.notes, view);
        store.set({ notice: report.length ? '' : ui.t('import.done', { file: file.name }, view), noticeAction: null });
        return { ok: true, kind: 'pt3', name: file.name, title: ui.t('import.report.title', { file: file.name }, view), report: report };
      });
    }

    // An STC song (FMT-014) comes in as a new song, as a PT3 does, with its
    // report; its reader is in the formats group. It always says the song
    // may sound slightly different: some readings of the format are still
    // to be checked against a reference player.
    // SQT and STP songs (FMT-014, FMT-022) come in the same way, read by the
    // ported ZXTune decoders; their report lines are STC's (the same events).
    function importSTCFile(adapter, file, view, kind) {
      var k = kind || 'stc';
      var formats = App.formats;
      var read = k === 'sqt' ? formats.importSQT(file.bytes) : k === 'stp' ? formats.importSTP(file.bytes) : formats.importSTC(file.bytes);
      if (!read.ok) {
        tell('import.failed', { file: file.name, reason: reasonFor(read.error, view) });
        return { ok: false, error: read.error };
      }
      var song = read.song;
      if (!song.title) song.title = file.name.replace(/\.[^.]*$/, '');
      keepReport(song, k, file, read);
      return confirmed(adapter).then(function (go) {
        if (!go) return null;
        keeper.adopt(song, { unsaved: true, keepNow: true });
        openReport(song);
        var report = sayLines(stcLines(read.report.notes, view), view);
        store.set({ notice: '', noticeAction: null });
        return { ok: true, kind: k, name: file.name, title: ui.t('import.report.title', { file: file.name }, view), report: report };
      });
    }

    // A file the desktop opened in the installed web app (PLT-006): the
    // same as File, Import for a song file or a PT3, with the file already
    // read. file: { name, bytes, handle }.
    function openLaunched(file) {
      var view = store.state.view;
      return loadGroup('formats').then(function () { return o.adapter(); }).then(function (adapter) {
        return importRead(adapter, file, view);
      });
    }

    // A MIDI file (FMT-010) becomes a song of four parts, opened straight
    // away, with its report (one conversion: the four parts the planner
    // fits); the reader loads on first use.
    function importMIDIFile(adapter, file, view) {
      return loadGroup('midi').then(function () {
        return pacedRead('midi', file, view);
      }).then(function (read) {
        if (read.stopped) return stoppedImport();
        if (!read.ok) {
          var why = ui.t(read.id, read.values || null, view);
          tell('import.failed', { file: file.name, reason: reasonFor(why, view) });
          return { ok: false, error: why };
        }
        if (!read.song.title) read.song.title = file.name.replace(/\.[^.]*$/, '');
        keepReport(read.song, 'midi', file, read);
        return confirmed(adapter).then(function (go) {
          if (!go) return null;
          keeper.adopt(read.song, { unsaved: true, keepNow: true });
          openReport(read.song);
          var report = midiSentences(read.report, view);
          store.set({ notice: '', noticeAction: null });
          return { ok: true, kind: 'midi', name: file.name, title: ui.t('import.report.title', { file: file.name }, view), report: report };
        });
      });
    }

    // A MIDI or MOD file read in chunks that hand the page back (the runner
    // Copy a whole song uses), under a small dialog with the progress line
    // and Stop (Escape stops too). Nothing is changed until the work is
    // done: Stop throws it away and the song stays as it was.
    // -> a Promise of what the importer gives, or of { ok: false, stopped: true }
    function pacedRead(kind, file, view) {
      var root = o.root();
      var doc = root.ownerDocument;
      var h = ui.h;
      var stopped = false;
      var line = h(doc, 'p', { class: 'import-progress-text', role: 'status', text: ui.t('import.progress', { percent: 0 }, view) });
      var stopButton = h(doc, 'button', { class: 'button primary import-stop', type: 'button', 'data-help': 'import.stop', text: ui.t('import.stop', null, view), on: { click: function () { stop(); } } });
      function stop() { stopped = true; stopButton.disabled = true; }
      var dialog = ui.openDialog(root, {
        name: file.name, cls: 'import-progress', icon: null,
        escape: function () { stop(); },
        build: function () {
          return [line, h(doc, 'div', { class: 'dialog-buttons end' }, [stopButton])];
        }
      });
      // MIDI and MusicXML take their own title (the work title, the first
      // track's name) and the file name only when it is empty (import-export.md 2).
      var options = kind === 'mod' ? { title: file.name.replace(/\.[^.]*$/, '') } : {};
      function end(value) { dialog.close(); return value; }
      // Paint the dialog first, then work.
      return new Promise(function (resolve) { window.setTimeout(resolve, 30); }).then(function () {
        return App.formats.importPaced(kind, file.bytes, options, {
          progress: function (percent) { line.textContent = ui.t('import.progress', { percent: percent }, view); },
          stop: function () { return stopped; }
        });
      }).then(end, function (e) { end(); throw e; });
    }

    function stoppedImport() {
      tell('import.stopped');
      return { ok: false, stopped: true };
    }

    // An Amiga MOD module (FMT-011) becomes a song of four parts, its
    // samples fitted to chip sounds and kit drums, opened straight away
    // with its report; the reader loads on first use.
    function importMODFile(adapter, file, view) {
      return loadGroup('mod').then(function () {
        return pacedRead('mod', file, view);
      }).then(function (read) {
        if (read.stopped) return stoppedImport();
        if (!read.ok) {
          var why = ui.t(ui.hasString('import.' + read.id) ? 'import.' + read.id : read.id, read.values || null, view);
          tell('import.failed', { file: file.name, reason: reasonFor(why, view) });
          return { ok: false, error: why };
        }
        keepReport(read.song, 'mod', file, read);
        return confirmed(adapter).then(function (go) {
          if (!go) return null;
          keeper.adopt(read.song, { unsaved: true, keepNow: true });
          openReport(read.song);
          var report = modSentences(read.report, view);
          store.set({ notice: '', noticeAction: null });
          return { ok: true, kind: 'mod', name: file.name, title: ui.t('import.report.title', { file: file.name }, view), report: report };
        });
      });
    }

    // A MusicXML score (NOT-010) comes in as a song of four parts the way a
    // MIDI file does, with its report; the reader loads on first use. A
    // .xml that is not a score is refused with the reason.
    // Read in chunks under the progress line and Stop, as MIDI is; where
    // there is no page to show them in, straight through.
    function importScoreFile(adapter, file, view) {
      return loadGroup('musicxml').then(function () {
        if (o.root && App.formats.importPaced) return pacedRead('musicxml', file, view);
        return App.formats.importMusicXML(file.bytes, {});
      }).then(function (read) {
        if (read.stopped) return stoppedImport();
        if (!read.ok) {
          var why = ui.t(read.id, read.values || null, view);
          tell('import.failed', { file: file.name, reason: reasonFor(why, view) });
          return { ok: false, error: why };
        }
        if (!read.song.title) read.song.title = file.name.replace(/\.[^.]*$/, '');
        keepReport(read.song, 'musicxml', file, read);
        return confirmed(adapter).then(function (go) {
          if (!go) return null;
          keeper.adopt(read.song, { unsaved: true, keepNow: true });
          openReport(read.song);
          var report = scoreSentences(read.report, view);
          store.set({ notice: report.length ? '' : ui.t('import.done', { file: file.name }, view), noticeAction: null });
          return { ok: true, kind: 'musicxml', name: file.name, title: ui.t('import.report.title', { file: file.name }, view), report: report };
        });
      });
    }

    // Text tab (NOT-016) goes into the open song from the cursor, as a
    // paste into the Tab does: the same question and report. A text file
    // that holds no tab is refused with the reason, and the song stays.
    function importTextTab(file, view) {
      return loadGroup('notation').then(function () {
        var text = new TextDecoder('utf-8').decode(file.bytes);
        if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
        var read = App.notation.readTextTab(text);
        if (!read.ok) {
          var why = ui.t('tab.text.none-file', null, view);
          tell('import.failed', { file: file.name, reason: reasonFor(why, view) });
          return { ok: false, error: why };
        }
        return ui.textTab.askColumns(o.root(), read).then(function (columns) {
          if (!columns) return null;
          var got = ui.textTab.bringIn(store, read, columns);
          if (!got.notes) {
            var none = ui.t('tab.text.none-file', null, view);
            tell('import.failed', { file: file.name, reason: reasonFor(none, view) });
            return { ok: false, error: none };
          }
          store.set({ notice: '', noticeAction: null });
          return { ok: true, kind: 'tab', name: file.name, title: ui.t('tab.text.report', null, view), report: ui.textTab.reportLines(read, got, view) };
        });
      });
    }

    // The songs kept on this computer, newest first, without the one open.
    function recent() {
      var open = keeper.info().songId;
      return o.adapter().then(function (adapter) { return adapter.listRecent(); }).then(function (list) {
        return list.filter(function (s) { return s.songId !== open; });
      });
    }

    // Opens the newest copy of a song kept on this computer.
    function openRecent(songId) { return restore(songId); }

    // Every file opened or saved, newest first (import-export.md 12.1
    // point 4): [{ id, name, time }].
    function recentFiles() {
      return o.adapter().then(function (adapter) { return adapter.listRecentFiles ? adapter.listRecentFiles() : []; });
    }

    // Opens a file from Open recent by the same route as File, Open, as it
    // is now. A file no longer there leaves the list, and the status line
    // says so in the browser's words. Resolves as importSong does.
    function openRecentFile(id) {
      var view = store.state.view;
      return loadGroup('formats').then(function () { return o.adapter(); }).then(function (adapter) {
        return adapter.readRecentFile(id).then(function (got) {
          if (got.cancelled) return null;
          if (!got.ok) {
            tell('open.failed', { file: got.name, reason: reasonFor(got.error, view) });
            return { ok: false, error: got.error };
          }
          return importRead(adapter, got.file, view);
        });
      });
    }

    // Starts an empty song. The song left stays under "Carry on".
    function newSong() {
      return o.adapter().then(function (adapter) { return confirmed(adapter); }).then(function (go) {
        if (!go) return null;
        keeper.adopt(App.ui.newSong(store.state.view), {});
        store.set({ notice: '' });
      });
    }

    // Opens a song made from a style, an example, a lesson or the demo, in
    // place of the song open (which stays under "Carry on"). how: the
    // keeper's adopt options ({ unsaved, keepNow } to keep it at once).
    function startSong(song, how) {
      return o.adapter().then(function (adapter) { return confirmed(adapter); }).then(function (go) {
        if (!go) return null;
        keeper.adopt(song, how || {});
        store.set({ notice: '' });
      });
    }

    // ---- When the browser keeps nothing (saving.md 9)

    // Keep a backup file…: asks for a file once and writes the song to it;
    // the keeper rewrites it at every autosave. Where the browser cannot
    // write to a file as it goes, says that each save is a download.
    // Resolves the save result, or { ok: false, error } with nothing asked.
    function backup() {
      return o.adapter().then(function (adapter) {
        if (!adapter.appInfo().writeAsYouGo) {
          tell('save.backup.download', null, true);
          return { ok: false, error: 'no file access' };
        }
        var since = store.revision();
        return keeper.flush().then(function () { return o.io(); }).then(function (io) {
          return io.saveSong(inItsNumbers(), { untitled: ui.t('song'), description: ui.t('file.description') });
        }).then(function (result) {
          if (!result.ok) {
            if (!result.cancelled) tell('save.failed', { reason: result.error });
            return result;
          }
          if (!result.handle) {
            // The dialog was refused and it ended as a download.
            tell('save.backup.download', null, true);
            return { ok: false, error: 'no file access' };
          }
          keeper.setBackup({ name: result.name, handle: result.handle });
          // The song is kept now: the sentence saying it is not goes.
          store.set({ notice: '', noticeAction: null });
          // A change made while the dialog was open goes in at the next autosave.
          if (store.revision() !== since) keeper.flush();
          return result;
        });
      });
    }

    // ---- Said once (saving.md 9 and 10)

    var toldNotKept = null;   // the song last told it is kept nowhere
    var reminded = false;     // the reminder is said once a session
    var workSong = null;
    var workFrom = null;      // when work on that song began, this session
    keeper.subscribe(function (info) {
      if (info.songId !== workSong) { workSong = info.songId; workFrom = null; }
      if (!info.unsaved) return;
      var at = now();
      if (workFrom === null) workFrom = at;
      var state = keeper.shown();
      if (state === 'not-kept') {
        if (toldNotKept !== info.songId) { toldNotKept = info.songId; tell('save.not-kept', null, true); }
        return;
      }
      // A song saved only as other types counts as never saved to a file (import-export.md 12.2 point 3).
      if (!reminded && (!info.file || state === 'partial') && at - workFrom >= REMIND_AFTER) {
        reminded = true;
        tell('save.reminder', null, true);
      }
    });

    return {
      startOffer: startOffer,
      restore: leaving(restore),
      restoreFromOffer: restoreFromOffer,
      declineStart: declineStart,
      earlier: earlier,
      // The project file alone: back into its own file, else the save
      // dialog, else a download (saving.md 6). named: the song as Save as
      // names it, when its file name was typed.
      save: function (named) { return saveSong(false, named); },
      saveAs: function (named) { return saveSong(true, named); },
      // One Open for every type (import-export.md 12.1); fileImport is the
      // same command, kept for the callers that named it so.
      open: leaving(importSong),
      openProject: leaving(open),
      fileImport: leaving(importSong),
      openLaunched: leaving(openLaunched),
      recent: recent,
      openRecent: leaving(openRecent),
      recentFiles: recentFiles,
      openRecentFile: leaving(openRecentFile),
      newSong: leaving(newSong),
      startSong: leaving(startSong),
      // Puts a song in place of the song open with no question (Undo of a copied song).
      replaceSong: startSong,
      backup: backup
    };
  }

  // When a copy was made, in words: "4 minutes ago" within the hour, then
  // the day and the time of day, in this computer's own time.
  function timeAgo(time, now) {
    var t = ui.t;
    var minutes = Math.floor((now - time) / 60000);
    if (minutes < 1) return t('time.now');
    if (minutes < 60) return minutes === 1 ? t('time.minute') : t('time.minutes', { n: minutes });
    var then = new Date(time);
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    var clock = two(then.getHours()) + ':' + two(then.getMinutes());
    var day = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
    var today = day(new Date(now));
    var thatDay = day(then);
    if (thatDay === today) return t('time.today', { time: clock });
    if (thatDay === day(new Date(today - 12 * 3600 * 1000))) return t('time.yesterday', { time: clock });
    var month = t('time.months').split(' · ')[then.getMonth()];
    return t('time.date', { day: then.getDate(), month: month, time: clock });
  }

  // How long a song plays, in words (help text restore.length): minutes and
  // seconds, seconds alone under a minute, minutes alone when the seconds
  // are 0, to the nearest second.
  function songLength(seconds) {
    var t = ui.t;
    var all = Math.round(seconds);
    var m = Math.floor(all / 60), s = all % 60;
    var secs = s === 1 ? t('restore.length.second') : t('restore.length.seconds', { s: s });
    if (!m) return secs;
    var mins = m === 1 ? t('restore.length.minute') : t('restore.length.minutes', { m: m });
    if (!s) return mins;
    return t('restore.length', { minutes: mins, seconds: secs });
  }

  // The sentences of a PT3 import report, in the words of the view.
  // notes: [{ id, values }] from the importer, worded from help text Q.1
  // and S.2 (pt3.import.<id>, with .one where a count of 1 has its own
  // sentence). In Simple view the reader's repairs of a damaged or unusual
  // file all give the one line pt3.import.repaired, in the place of the
  // first of them.
  var IMPORT_ONE = { 'unset-spacing': true, 'split-pattern': true, misaligned: true };
  var IMPORT_OWN = { 'unset-spacing': true, 'split-pattern': true, 'loop-differs': true };
  // A report line is { group, id, values }: the string-table id with its values, and which of the three groups
  // (in, changed, left-out) it is in. The lines are what Convert keeps in the project file; the sentences of a
  // dialog are the lines in a view's words.
  function groupOf(note) { return note.group || App.core.small.reportGroup(note.id); }
  function sayLines(lines, view) {
    return lines.map(function (ln) { return ui.t(ln.id, ln.values, view); });
  }
  function importLines(notes, view) {
    var out = [];
    var repaired = false;
    (notes || []).forEach(function (note) {
      var values = note.values || {};
      if (view === 'simple' && !IMPORT_OWN[note.id]) {
        if (!repaired) out.push({ group: 'changed', id: 'pt3.import.repaired', values: {} });
        repaired = true;
        return;
      }
      out.push({ group: groupOf(note), id: 'pt3.import.' + note.id + (IMPORT_ONE[note.id] && values.n === 1 ? '.one' : ''), values: values });
    });
    return out;
  }
  function importSentences(notes, view) { return sayLines(importLines(notes, view), view); }

  // The recordings the browser can decode (import-export.md section 10).
  var RECORDING_EXTENSIONS = ['.wav', '.mp3', '.ogg', '.flac', '.m4a'];
  function recordingByName(file) {
    var name = String((file && file.name) || '').toLowerCase();
    for (var i = 0; i < RECORDING_EXTENSIONS.length; i++) if (name.slice(-RECORDING_EXTENSIONS[i].length) === RECORDING_EXTENSIONS[i]) return true;
    return false;
  }
  function startsWith(b, at, text) {
    if (!b || b.length < at + text.length) return false;
    for (var i = 0; i < text.length; i++) if (b[at + i] !== text.charCodeAt(i)) return false;
    return true;
  }
  // By how the file starts: a WAV, an MP3 with a tag, an OGG, a FLAC, an M4A.
  function recordingByStart(b) {
    return startsWith(b, 0, 'RIFF') && startsWith(b, 8, 'WAVE') || startsWith(b, 0, 'ID3') || startsWith(b, 0, 'OggS') || startsWith(b, 0, 'fLaC') || startsWith(b, 4, 'ftyp');
  }
  function isRecordingFile(file) { return recordingByName(file) || recordingByStart(file && file.bytes); }

  // A MIDI file starts with an MThd chunk (the reader's own test, before it loads).
  function isMIDIFile(b) { return !!b && b.length >= 4 && b[0] === 0x4d && b[1] === 0x54 && b[2] === 0x68 && b[3] === 0x64; }

  // A score by its file's ending, or by starting like XML text.
  function isScoreFile(file) {
    if (/\.(musicxml|mxl|xml)$/i.test(file.name || '')) return true;
    var b = file.bytes;
    var i = b && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0;
    while (b && i < b.length && i < 64 && (b[i] === 0x20 || b[i] === 0x09 || b[i] === 0x0a || b[i] === 0x0d)) i++;
    return !!b && b[i] === 0x3c;
  }


  // The MusicXML import report: which staves went to which part, then one
  // sentence for each kind of change, as the MIDI report gives them.
  function scoreLines(report, view) {
    var none = ui.t('import.none', null, view);
    var staves = function (a) {
      if (!a || !a.length) return none;
      return a.map(function (x) { return x.staff === null || x.staff === undefined ? x.name : ui.t('musicxml.import.staff', { name: x.name, staff: x.staff }, view); }).join(', ');
    };
    var p = report.parts || {};
    var out = [{ group: 'in', id: 'musicxml.import.parts', values: { tune: staves(p.tune), chords: staves(p.chords), bass: staves(p.bass), drums: staves(p.drums) } }];
    (report.notes || []).forEach(function (note) {
      var values = note.values || {};
      if (values.part) values = Object.assign({}, values, { part: ui.t('musicxml.import.part.' + values.part, null, view) });
      var key = 'musicxml.import.' + note.id;
      if (values.n === 1 && ui.hasString(key + '.one')) key += '.one';
      out.push({ group: groupOf(note), id: key, values: values });
    });
    return out;
  }
  function scoreSentences(report, view) { return sayLines(scoreLines(report, view), view); }

  // The MIDI import report (FMT-010): which channels went to which part,
  // then one sentence for each kind of change, with its one-item form,
  // each in the view's own words.
  function midiLines(report, view) {
    var none = ui.t('midi.import.none', null, view);
    var list = function (a) { return a && a.length ? a.join(', ') : none; };
    var p = report.parts || {};
    var out = [{ group: 'in', id: 'midi.import.parts', values: { tune: list(p.tune), chords: list(p.chords), bass: list(p.bass), drums: list(p.drums) } }];
    (report.notes || []).forEach(function (note) {
      var values = note.values || {};
      // A part named in a sentence is given in the view's words.
      if (values.part) values = Object.assign({}, values, { part: ui.t('midi.import.part.' + values.part, null, view) });
      var key = 'midi.import.' + note.id;
      if (values.n === 1 && ui.hasString(key + '.one')) key += '.one';
      out.push({ group: groupOf(note), id: key, values: values });
    });
    return out;
  }
  function midiSentences(report, view) { return sayLines(midiLines(report, view), view); }

  // A MOD import's report in the view's words: the parts by the module's
  // channels, the samples, then MIDI import's sentences (the same song
  // making), and the effects kept and not followed (Pro only).
  function modLines(report, view) {
    var none = ui.t('midi.import.none', null, view);
    var list = function (a) { return a && a.length ? a.join(', ') : none; };
    var p = report.parts || {};
    var out = [{ group: 'in', id: 'import.mod.parts', values: { tune: list(p.tune), chords: list(p.chords), bass: list(p.bass), drums: list(p.drums) } }];
    var samples = report.samples || [];
    var drums = samples.filter(function (s) { return s.kind === 'drum'; }).length;
    var sounds = samples.filter(function (s) { return s.kind === 'tune' || s.kind === 'chords' || s.kind === 'bass'; }).length;
    out.push({ group: 'in', id: 'import.mod.samples', values: { n: sounds, drums: drums } });
    var effects = [];
    var rest = { notes: (report.notes || []).filter(function (n) {
      if (n.id !== 'mod-mapped' && n.id !== 'mod-dropped') return true;
      effects.push(n);
      return false;
    }), parts: {} };
    out = out.concat(midiLines(rest, view).slice(1));
    effects.forEach(function (n) {
      var values = { effect: ui.t('import.mod.effect.' + n.values.effect, null, view), n: n.values.n };
      // A line with no words in this view (the effects are Pro only) is left out.
      if (ui.t('import.mod.' + n.id, values, view)) out.push({ group: groupOf(n), id: 'import.mod.' + n.id, values: values });
    });
    return out;
  }
  function modSentences(report, view) { return sayLines(modLines(report, view), view); }

  // The STC import report's lines: the reader's repairs in Pro, the one "repaired" line in Simple.
  function stcLines(notes, view) {
    var out = [];
    var repaired = false;
    (notes || []).forEach(function (note) {
      if (view === 'simple' && note.id !== 'approx') {
        if (!repaired) out.push({ group: 'changed', id: 'pt3.import.repaired', values: {} });
        repaired = true;
        return;
      }
      var id = 'import.stc.' + note.id;
      var n = note.values && note.values.n;
      out.push({ group: groupOf(note), id: n === 1 && ui.hasString(id + '.one') ? id + '.one' : id, values: note.values || {} });
    });
    return out;
  }

  // What Convert keeps with the song (importReport in the song): the file, its kind and the report's lines in
  // Pro words, and for a MOD file the samples it fitted. kind: 'pt3', 'stc', 'sqt', 'stp', 'midi', 'musicxml' or 'mod'.
  // read: the reader's result. Nothing is kept for a kind with no report (a text tab).
  var FORMAT_NAMES = { pt3: 'PT3', stc: 'STC', sqt: 'SQT', stp: 'STP', midi: 'MIDI', musicxml: 'MusicXML', mod: 'MOD' };
  function importReportOf(kind, file, read) {
    var lines;
    var report = read.report || {};
    if (kind === 'pt3') lines = importLines(report.notes, 'pro');
    else if (kind === 'stc' || kind === 'sqt' || kind === 'stp') lines = stcLines(report.notes, 'pro');
    else if (kind === 'midi') lines = midiLines(report, 'pro');
    else if (kind === 'musicxml') lines = scoreLines(report, 'pro');
    else if (kind === 'mod') lines = modLines(report, 'pro');
    else return null;
    var out = { file: file, format: FORMAT_NAMES[kind], lines: lines.filter(function (ln) { return ln.id; }) };
    var parts = report.parts || {};
    var channels = {};
    ['tune', 'chords', 'bass', 'drums'].forEach(function (k) {
      (parts[k] || []).forEach(function (c) { channels[typeof c === 'object' ? c.name + ' ' + c.staff : c] = true; });
    });
    if (kind === 'mod' || kind === 'midi') { var n = Object.keys(channels).length; if (n) out.channels = n; }
    if (kind === 'mod') {
      out.samples = (report.samples || []).filter(function (sm) { return sm.kind === 'tune' || sm.kind === 'chords' || sm.kind === 'bass' || sm.kind === 'drum'; }).map(function (sm) {
        var one = { n: sm.n, name: sm.name || '', part: sm.kind === 'drum' ? 'drums' : sm.kind, closeness: Math.max(0, Math.min(100, Math.round(sm.closeness || 0))) };
        if (sm.drum) one.drum = sm.drum;
        if (typeof sm.note === 'number' && isFinite(sm.note)) one.note = Math.round(sm.note);
        if (sm.sound) one.sound = sm.sound;
        if (sm.pcm) one.pcm = sm.pcm;
        return one;
      });
    }
    return out;
  }

  // A file's type as Open recent shows it (import-export.md 12.1 point 4):
  // the project file in words, as Save as's first tile names it; MIDI as its
  // tile does; any other file by its ending in capitals ("PT3", "WAV").
  function fileTypeName(name) {
    var ending = (String(name || '').match(/\.[^.]*$/) || [''])[0].toLowerCase();
    var projects = App.core && App.core.projectFileExtensions ? App.core.projectFileExtensions().map(function (e) { return e.toLowerCase(); }) : [];
    if (projects.indexOf(ending) !== -1) return ui.t('save.tile.project');
    if (ending === '.mid' || ending === '.midi') return 'MIDI';
    return ending.slice(1).toUpperCase();
  }

  ui.createSongFiles = createSongFiles;
  ui.fileTypeName = fileTypeName;
  ui.modSentences = modSentences;
  ui.importReportOf = importReportOf;
  ui.isRecordingFile = isRecordingFile;
  ui.RECORDING_EXTENSIONS = RECORDING_EXTENSIONS;
  ui.midiSentences = midiSentences;
  ui.scoreSentences = scoreSentences;
  ui.importSentences = importSentences;
  ui.timeAgo = timeAgo;
  ui.songLength = songLength;
})();
