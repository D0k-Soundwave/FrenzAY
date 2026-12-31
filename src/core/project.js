// SPDX-License-Identifier: GPL-3.0-or-later
// The app's own project file (FMT-016): the lossless way to save a song. It
// holds the whole song model, including everything PT3 cannot.
//
// The layout is set out in docs/04-file-formats.md, "Project file". In short
// it is JSON text:
//
//   { "mark": "ay-song-project", "version": 16, "savedWith": "...", "song": { ... } }
//
// with every channel named by its chip and letter (FMT-030), held the same
// way in memory, so the song is written and read as it is, with no
// conversion step.
//
// A file is recognised by its mark, never by its name or extension, and the
// mark does not contain the product name (NFR-009), so files saved under an
// earlier name still open.
//
// Pure: no page, no sound output. Reading never throws.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var MARK = 'ay-song-project';
  // The layout version (FMT-029, FMT-030, FMT-032, FMT-033, FMT-036): 23, the one
  // layout of release 1, written for every song. Every channel is named by
  // its chip and letter (1A, 1B ... 2A; v1 the virtual part), in the file as
  // in memory (15, the address form), an instrument by its permanent id,
  // the list's order only the order shown (16), and every sound the song
  // holds (the parts' sounds, the palette's tones) as its written lane form
  // at the song's chip clock, its settings kept as labels, in the file as
  // in memory (17), and the kit drums of its own copy of its kit so as
  // well, each its lanes with its pitch in Hz kept as its label (18), and
  // the drums of its palette so too, { role, sound } (19), and the parts'
  // sounds in the song's one sounds list, each with its own id that never
  // changes, the part its label (20), and the kits' drums so too (21), and
  // a note may end with a release, the sound's or its own, by the frames a
  // step or as a whole length (22), and every instrument held in the
  // stored shape, its form's lanes and the label naming its editor, in the
  // file as in memory (23). A
  // file of an earlier layout is from a test version
  // before release 1: it is turned away with a plain message, never
  // converted. A song with an event marker on a later frame of its row
  // (compact-player-spec.md 14.1, EXP-009) is written at 24, the layout
  // that holds the marker's frame; every other song stays at 23, byte for
  // byte as before. Both are read.
  var VERSION = 23;
  var EVENT_FRAMES = 24;
  var LATEST = EVENT_FRAMES;
  // What the app says when it turns such a file away (a string table id).
  var BEFORE_RELEASE = 'open.before-release';

  // The song as it is saved: with its own copy of every sound and kit its
  // parts use (a song holds what it uses, D0k 5 December 2026), so a later
  // change to a default or a kit never changes it. The song itself is not
  // changed.
  // The parts' sounds and the kit's drums are held in the song's sounds
  // list (FMT-033, core.partSoundsOf; the kit a row of song.kits); a song
  // built by hand that keeps one in song.partSounds is saved with it in
  // the list.
  function asSaved(song) {
    if (!core.withCopies) return song;
    var sounds = core.withCopies(song);
    if (sounds === null) return song;
    var kept = isObject(song.partSounds) ? song.partSounds : {};
    var loose = Object.keys(kept).length > 0;
    if (!loose && JSON.stringify(sounds) === JSON.stringify(core.partSoundsOf(song))) return song;
    var out = {};
    Object.keys(song).forEach(function (k) { out[k] = song[k]; });
    if (song.palette !== undefined) out.palette = JSON.parse(JSON.stringify(song.palette));
    if (song.partSounds !== undefined) out.partSounds = Object.assign({}, song.partSounds);
    if (song.kits !== undefined) out.kits = JSON.parse(JSON.stringify(song.kits));
    core.setPartSounds(out, sounds);
    return out;
  }
  // A part's sound or the kit kept outside the sounds list: not in a project file.
  function looseErrors(song) {
    var kept = isObject(song.partSounds) ? song.partSounds : {};
    return Object.keys(kept).map(function (k) {
      return 'partSounds.' + k + ': ' + (k === 'drums' ? 'the kit\'s drums are held in the sounds list (palette.sounds) and the kit in song.kits' : 'a part\'s sound is held in the sounds list (palette.sounds)');
    });
  }

  // The largest file that will be read: a guard against being handed
  // something that is not a project at all, such as a video. The figure is
  // an assumption, not worked out from the model: a song at every PT3 limit
  // is 3.7 MB as a project (measured, 14 November 2026), so this leaves
  // room for songs more than ten times that size.
  var MAX_BYTES = 64 * 1024 * 1024;

  function fail(error, extra) {
    var r = { ok: false, error: error };
    if (extra) for (var k in extra) r[k] = extra[k];
    return r;
  }

  var isObject = App.core.small.isObject;
  core.savedSong = function (song) { return asSaved(song); };

  function toText(input) {
    if (typeof input === 'string') return input;
    if (input && typeof input.length === 'number') {
      var bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
      return new TextDecoder('utf-8').decode(bytes);
    }
    return null;
  }

  // True for bytes or text longer than a project may be. Text is counted in
  // characters, which is never more than its bytes.
  function tooLarge(input) {
    return !!input && typeof input.length === 'number' && input.length > MAX_BYTES;
  }

  function parse(input) {
    if (tooLarge(input)) return null;
    var text = toText(input);
    if (text === null) return null;
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);   // byte order mark
    try { return JSON.parse(text); } catch { return null; }
  }

  // True if the bytes (or text) are a project file, of any version.
  function isProject(input) {
    var data = parse(input);
    return isObject(data) && data.mark === MARK;
  }

  // Turns a song into a project file.
  // Returns { ok: true, text, bytes } or { ok: false, error, errors }.
  // A song that is not valid is not saved: a file that will not open again
  // is worse than an error now.
  function writeProject(song) {
    var check = core.validateSong(song);
    if (!check.ok) return fail('The song is not valid: ' + check.errors[0], { errors: check.errors });
    song = asSaved(song);
    var file = {
      mark: MARK,
      version: core.usesEventFrames && core.usesEventFrames(song) ? EVENT_FRAMES : VERSION,
      // Which app wrote the file, read from the identity file. For people
      // and for fault reports only: nothing depends on it.
      savedWith: App.identity ? App.identity.name + ' ' + App.version : '',
      song: song
    };
    var text = JSON.stringify(file);
    return { ok: true, text: text, bytes: new TextEncoder().encode(text) };
  }

  // Reads a project file from bytes or text.
  // Returns { ok: true, song, version, savedWith, warnings }
  //      or { ok: false, error } (and `errors` when the song inside is not valid).
  function readProject(input) {
    if (tooLarge(input)) return fail('The file is too large to be a project.');
    var data = parse(input);
    // notProject: the file is some other kind of file, not a damaged project.
    if (data === null) return fail('The file is not a project: it could not be read as text.', { notProject: true });
    if (!isObject(data) || data.mark !== MARK) return fail('The file is not a project.', { notProject: true });
    if (typeof data.version !== 'number' || Math.floor(data.version) !== data.version || data.version < 1) {
      return fail('The project file does not say which version of the layout it uses.');
    }
    if (data.version > LATEST) {
      return fail('The project was saved by a newer version of the app (layout ' + data.version +
        '; this app reads up to ' + LATEST + '). Opening it here could lose what the newer version added.',
      { version: data.version });
    }

    // A file from a test version before release 1 (FMT-029): turned away, never converted.
    if (data.version < VERSION) {
      return fail('The project was saved by a test version from before release 1 (layout ' + data.version + '), which this app does not open.',
        { version: data.version, beforeRelease: true, wording: BEFORE_RELEASE });
    }
    if (!isObject(data.song)) return fail('The project file holds no song.');
    // A layout 23 file saved while a song could say `loops` (true: it loops;
    // false: it and every song of its project play once, their loop points
    // unused) reads as the songs with their loop points, or with none
    // (EXP-014): each plays as it did.
    if (typeof data.song.loops === 'boolean') {
      if (data.song.loops === false && core.setPlaysOnce) {
        core.setPlaysOnce(data.song, true);
        if (Array.isArray(data.song.subsongs)) data.song.subsongs.forEach(function (x) { if (isObject(x)) core.setPlaysOnce(x, true); });
      }
      delete data.song.loops;
    }
    // A song using sound lanes, moves, extra columns or the virtual channel
    // is read once their code has loaded (readProjectReady loads it first).
    if (!core.featureCodeLoaded() && core.usesFeatureCode(data.song)) {
      return fail('The song uses features whose code has not loaded yet.', { needsFeatureCode: true });
    }
    var check = core.validateSong(data.song);
    var loose = looseErrors(data.song);
    if (loose.length) check = { ok: false, errors: loose.concat(check.errors || []) };
    if (!check.ok) {
      return fail('The song in the project is damaged: ' + check.errors[0], { errors: check.errors });
    }
    return {
      ok: true,
      song: data.song,
      version: data.version,
      savedWith: typeof data.savedWith === 'string' ? data.savedWith : '',
      warnings: []
    };
  }

  // A file the .xay writer made (FMT-042): bytes whose second and third are "A" "Y" and the first a capital
  // (the family's head, ay-family.js); a project file is text and starts with "{". The one .xay reader
  // (formats.readXayFile) is loaded with the figures group, then gives the song as readProject does.
  function isXayBytes(input) {
    return !!input && typeof input !== 'string' && typeof input.length === 'number' && input.length >= 5 &&
      input[1] === 0x41 && input[2] === 0x59 && input[0] >= 0x41 && input[0] <= 0x5a;
  }
  function readXayReady(bytes) {
    if (!App.load) return Promise.resolve(fail('The .xay reader cannot be loaded here.'));
    function once() {
      var r = App.formats.readXayFile(bytes);
      if (!r.ok) return r;
      return { ok: true, song: r.song, version: r.version, savedWith: '', warnings: [], machine: r.machine };
    }
    return App.load('figures').then(function () {
      var r = once();
      if (r.ok || !r.needsFeatureCode) return r;
      return core.loadFeatureCode().then(once);
    }, function (e) {
      return fail('The .xay reader could not be loaded: ' + (e && e.message ? e.message : String(e)));
    });
  }

  // readProject, after loading the song features' code where the song uses
  // them (ruled 9 December 2026): a promise of what readProject returns.
  function readProjectReady(input) {
    if (isXayBytes(input)) return readXayReady(input);
    var read = readProject(input);
    if (!read.needsFeatureCode) return Promise.resolve(read);
    return core.loadFeatureCode().then(function () { return readProject(input); }, function (e) {
      return fail('The song uses features whose code could not be loaded: ' + (e && e.message ? e.message : String(e)));
    });
  }

  // A file name for a song: its title made safe for every system, then the
  // project extension. `fallback` is what to call a song with no title (the
  // interface passes its "untitled" wording; nothing is hard-coded here).
  function projectFileName(song, fallback) {
    var extension = App.identity ? App.identity.fileExtension : '.json';
    var title = (song && typeof song.title === 'string' ? song.title : '').trim();
    var base = (title || String(fallback || '').trim())
      // characters that Windows, macOS or Linux refuse in a file name
      // (control characters among them, on purpose)
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[ .]+|[ .]+$/g, '')
      .slice(0, 80);
    return (base || 'song') + extension;
  }

  // The extensions to offer when opening a project: the current one, any
  // used under earlier names, and .json since the file is JSON.
  function projectFileExtensions() {
    var list = [];
    if (App.identity) {
      list.push(App.identity.fileExtension);
      (App.identity.oldFileExtensions || []).forEach(function (e) { list.push(e); });
    }
    list.push('.json');
    return list.filter(function (e, i) { return list.indexOf(e) === i; });
  }

  core.PROJECT_MARK = MARK;
  core.PROJECT_VERSION = VERSION;
  core.PROJECT_LATEST = LATEST;
  core.PROJECT_BEFORE_RELEASE = BEFORE_RELEASE;
  core.isProject = isProject;
  core.writeProject = writeProject;
  core.readProject = readProject;
  core.readProjectReady = readProjectReady;
  core.projectFileName = projectFileName;
  core.projectFileExtensions = projectFileExtensions;
  // What the Open dialog offers: the project's endings and the .xay the app writes (FMT-042; foundation 2.3).
  core.openableSongExtensions = function () { return projectFileExtensions().concat(['.xay']); };
})();
