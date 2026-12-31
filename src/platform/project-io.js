// SPDX-License-Identifier: GPL-3.0-or-later
// Opening, saving, autosaving and restoring songs as project files
// (FMT-016, PLT-005, PLT-008, PLT-018). This joins the project file
// (core/project.js) to the platform adapter (web.js), so the rest of the app
// deals in songs, not in bytes.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};
  var core = App.core;

  // adapter: from App.platform.ready() or createAdapter(env).
  function createProjectIO(adapter) {
    // Saves a song to a project file.
    // options: { handle, songId, untitled, description, forceDownload }
    //   startIn   the song's current file handle: Save as opens beside it
    //   handle    from an earlier open or save: writes back to the same file
    //   songId    the id this song is autosaved under: a successful save
    //             ends its "Restore your work" offer
    //   untitled  what to call a song with no title, for the file name
    //   description  what the save dialog calls this kind of file
    //   (both are wording, so they come from the caller's string table)
    // Resolves the adapter's save result, or { ok: false, error } if the
    // song is not valid.
    function saveSong(song, options) {
      var o = options || {};
      var file = core.writeProject(song);
      if (!file.ok) return Promise.resolve({ ok: false, error: file.error, errors: file.errors });
      return adapter.saveFile(core.projectFileName(song, o.untitled), file.bytes, {
        handle: o.handle,
        kind: 'project',
        startIn: o.startIn,
        songId: o.songId,
        forceDownload: o.forceDownload,
        accept: core.projectFileExtensions(),
        description: o.description
      });
    }

    // Asks for a project file and reads it.
    // Resolves null if cancelled, else { ok: true, song, name, handle, warnings }
    // or { ok: false, error, name, notProject } (notProject: some other kind of file).
    // options: { description }: what the open dialog calls this kind of file
    function openSong(options) {
      var o = options || {};
      return adapter.openFile({ accept: core.openableSongExtensions(), description: o.description, kind: 'project' }).then(function (file) {
        if (!file) return null;
        // The song features' code is loaded first where the song uses them.
        return core.readProjectReady(file.bytes).then(function (read) {
          if (!read.ok) return { ok: false, error: read.error, errors: read.errors, name: file.name, notProject: !!read.notProject, wording: read.wording };
          return { ok: true, song: read.song, name: file.name, handle: file.handle, warnings: read.warnings };
        });
      });
    }

    // Keeps a recovery copy of the song as it stands.
    // Resolves { ok, kept, time } or { ok: false, error }. Never rejects.
    function autosaveSong(songId, song) {
      var file = core.writeProject(song);
      if (!file.ok) return Promise.resolve({ ok: false, error: file.error });
      return adapter.autosave(songId, song.title, file.text);
    }

    // Reads a recovery copy back (the newest, or the one numbered `seq`).
    // Resolves { ok: true, song, title, time, seq } or { ok: false, error }.
    function restoreSong(songId, seq) {
      return adapter.loadAutosave(songId, seq).then(function (record) {
        if (!record) return { ok: false, error: 'There is no recovery copy of that song.' };
        return core.readProjectReady(record.text).then(function (read) {
          if (!read.ok) return { ok: false, error: read.error, wording: read.wording };
          return { ok: true, song: read.song, title: record.title, time: record.time, seq: record.seq };
        });
      });
    }

    // Rewrites a backup file (saving.md 9) through its handle: never a
    // dialog or a download. Resolves { ok } or { ok: false, error }.
    function writeBackup(song, handle) {
      var file = core.writeProject(song);
      if (!file.ok) return Promise.resolve({ ok: false, error: file.error });
      return adapter.writeFile(handle, file.bytes);
    }

    return { saveSong: saveSong, openSong: openSong, autosaveSong: autosaveSong, restoreSong: restoreSong, writeBackup: writeBackup };
  }

  platform.createProjectIO = createProjectIO;
})();
