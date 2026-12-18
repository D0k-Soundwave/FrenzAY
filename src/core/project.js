// SPDX-License-Identifier: GPL-3.0-or-later
// The app's own project file (FMT-016): the lossless way to save a song. It
// holds the whole song model, including everything PT3 cannot.
//
// The layout is set out in docs/04-file-formats.md, "Project file". In short
// it is JSON text:
//
//   { "mark": "ay-song-project", "version": 15, "savedWith": "...", "song": { ... } }
//
// with every channel named by its chip and letter (FMT-030; the adapter below).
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
  // The layout version (FMT-029, FMT-030): 15 is the address form, the one
  // layout of release 1, written for every song. Every channel is named by
  // its chip and letter (1A, 1B ... 2A; v1 the virtual part); see the
  // adapter below. A file of an earlier layout is from a test version before
  // release 1: it is turned away with a plain message, never converted.
  var VERSION = 15;
  // What the app says when it turns such a file away (a string table id).
  var BEFORE_RELEASE = 'placeholder.open.before-release';

  // ------------------------------------------------ the address adapter
  // The one place where the song in memory, which still holds its channels
  // as lists by position, meets the file, which names them by address
  // (core.songChips: position 0 is 1A, 3 is 2A). It goes when every reader
  // of the song takes addresses. Stored by address:
  //   pattern.channels   { '1A': rows, '1B': rows, ..., 'v1': rows }  (v1:
  //                      the virtual part, in memory pattern.virtual)
  //   pattern.extra      { '1A': lists, ... }
  //   song.extraColumns  { '1A': 0 to 3, ... }
  //   song.planner.channels  the channel each of the planner's A, B and C
  //                      plays on: ['1A', '1C', '1B']
  // A pattern's rows are shared, not copied: the file is text at once.
  function patternsToFile(patterns) {
    return patterns.map(function (p) {
      if (!isObject(p) || !Array.isArray(p.channels)) return p;
      var out = {};
      Object.keys(p).forEach(function (k) {
        if (k === 'virtual') return;
        if (k === 'channels') {
          var channels = {};
          p.channels.forEach(function (rows, n) { channels[core.songChips.addressOf(n)] = rows; });
          if (p.virtual !== undefined) channels[core.songChips.VIRTUAL] = p.virtual;
          out.channels = channels;
        } else if (k === 'extra' && Array.isArray(p.extra)) {
          var extra = {};
          p.extra.forEach(function (lists, n) { extra[core.songChips.addressOf(n)] = lists; });
          out.extra = extra;
        } else out[k] = p[k];
      });
      return out;
    });
  }
  function toFile(song) {
    var out = {};
    Object.keys(song).forEach(function (k) { out[k] = song[k]; });
    if (Array.isArray(song.patterns)) out.patterns = patternsToFile(song.patterns);
    if (Array.isArray(song.extraColumns)) {
      out.extraColumns = {};
      song.extraColumns.forEach(function (n, i) { out.extraColumns[core.songChips.addressOf(i)] = n; });
    }
    if (isObject(song.planner) && Array.isArray(song.planner.channels)) {
      out.planner = {};
      Object.keys(song.planner).forEach(function (k) { out.planner[k] = song.planner[k]; });
      out.planner.channels = song.planner.channels.map(function (place) {
        return typeof place === 'number' ? core.songChips.addressOf(core.songChips.indexOf(core.songChips.PARTS_CHIP, place)) : place;
      });
    }
    if (Array.isArray(song.subsongs)) {
      out.subsongs = song.subsongs.map(function (x) {
        if (!isObject(x) || !Array.isArray(x.patterns)) return x;
        var o = {};
        Object.keys(x).forEach(function (k) { o[k] = x[k]; });
        o.patterns = patternsToFile(x.patterns);
        return o;
      });
    }
    if (Array.isArray(song.versions)) {
      out.versions = song.versions.map(function (v) {
        if (!isObject(v) || !isObject(v.song)) return v;
        var o = {};
        Object.keys(v).forEach(function (k) { o[k] = v[k]; });
        o.song = toFile(v.song);
        return o;
      });
    }
    return out;
  }

  // The file's song turned into the song in memory, in place (the file was
  // just parsed). Returns null, or where the file is damaged and why.
  function fromFile(song) {
    var S = core.songChips;
    var chips = isObject(song.target) && typeof song.target.chips === 'number' ? song.target.chips : 1;
    if (!(chips >= 1 && chips <= 16 && Math.floor(chips) === chips)) return null;   // the song check says why
    var addresses = S.addressesFor(chips);
    // A keyed map with exactly the song's addresses (and v1 where allowed) as a list by position.
    function byAddress(map, at, virtual) {
      if (!isObject(map)) return { why: at + ' must name each channel by its chip and letter (1A, 1B ...)' };
      var keys = Object.keys(map);
      for (var i = 0; i < keys.length; i++) {
        if (addresses.indexOf(keys[i]) === -1 && !(virtual && keys[i] === S.VIRTUAL)) return { why: at + ' names ' + keys[i] + ', which is no channel of the song' };
      }
      for (var j = 0; j < addresses.length; j++) {
        if (map[addresses[j]] === undefined) return { why: at + ' has no ' + addresses[j] };
      }
      return { list: addresses.map(function (a) { return map[a]; }) };
    }
    function patterns(list, at) {
      if (!Array.isArray(list)) return null;
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (!isObject(p)) continue;
        var w = at + '[' + i + ']';
        var ch = byAddress(p.channels, w + '.channels', true);
        if (ch.why) return ch.why;
        var virtual = p.channels[S.VIRTUAL];
        var out = {};
        Object.keys(p).forEach(function (k) {
          if (k === 'channels') {
            out.channels = ch.list;
            if (virtual !== undefined) out.virtual = virtual;
          } else out[k] = p[k];
        });
        if (p.virtual !== undefined) return w + '.virtual is stored as channels.' + S.VIRTUAL;
        if (p.extra !== undefined) {
          var ex = byAddress(p.extra, w + '.extra', false);
          if (ex.why) return ex.why;
          out.extra = ex.list;
        }
        list[i] = out;
      }
      return null;
    }
    var why = patterns(song.patterns, 'patterns');
    if (why) return why;
    if (song.extraColumns !== undefined) {
      var ec = byAddress(song.extraColumns, 'extraColumns', false);
      if (ec.why) return ec.why;
      song.extraColumns = ec.list;
    }
    if (isObject(song.planner) && song.planner.channels !== undefined) {
      var own = S.addressesFor(1).map(function (a) { return String(S.PARTS_CHIP + 1) + a.slice(1); });
      var pc = song.planner.channels;
      if (!Array.isArray(pc) || !pc.every(function (a) { return own.indexOf(a) !== -1; })) return 'planner.channels must name channels of chip ' + (S.PARTS_CHIP + 1) + ' (1A, 1B, 1C)';
      song.planner.channels = pc.map(function (a) { return S.placeOf(S.indexOfAddress(a)); });
    }
    if (Array.isArray(song.subsongs)) {
      for (var k = 0; k < song.subsongs.length; k++) {
        var sw = isObject(song.subsongs[k]) ? patterns(song.subsongs[k].patterns, 'subsongs[' + k + '].patterns') : null;
        if (sw) return sw;
      }
    }
    if (Array.isArray(song.versions)) {
      for (var v = 0; v < song.versions.length; v++) {
        var vs = song.versions[v];
        if (!isObject(vs) || !isObject(vs.song)) continue;
        var vw = fromFile(vs.song);
        if (vw) return 'versions[' + v + '].song.' + vw;
      }
    }
    return null;
  }

  // The song as it is saved: with its own copy of every sound and kit its
  // parts use (a song holds what it uses, D0k 5 December 2026), so a later
  // change to a default or a kit never changes it. The song itself is not
  // changed.
  function asSaved(song) {
    if (!core.withCopies) return song;
    var sounds = core.withCopies(song);
    if (sounds === null || sounds === song.partSounds) return song;
    var out = {};
    Object.keys(song).forEach(function (k) { out[k] = song[k]; });
    out.partSounds = sounds;
    return out;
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
    song = toFile(asSaved(song));
    var file = {
      mark: MARK,
      version: VERSION,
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
    if (data.version > VERSION) {
      return fail('The project was saved by a newer version of the app (layout ' + data.version +
        '; this app reads up to ' + VERSION + '). Opening it here could lose what the newer version added.',
      { version: data.version });
    }

    // A file from a test version before release 1 (FMT-029): turned away, never converted.
    if (data.version < VERSION) {
      return fail('The project was saved by a test version from before release 1 (layout ' + data.version + '), which this app does not open.',
        { version: data.version, beforeRelease: true, wording: BEFORE_RELEASE });
    }
    if (!isObject(data.song)) return fail('The project file holds no song.');
    var damaged = fromFile(data.song);
    if (damaged) return fail('The song in the project is damaged: ' + damaged, { errors: [damaged] });
    // A song using sound lanes, moves, extra columns or the virtual channel
    // is read once their code has loaded (readProjectReady loads it first).
    if (!core.featureCodeLoaded() && core.usesFeatureCode(data.song)) {
      return fail('The song uses features whose code has not loaded yet.', { needsFeatureCode: true });
    }
    var check = core.validateSong(data.song);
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

  // readProject, after loading the song features' code where the song uses
  // them (ruled 9 December 2026): a promise of what readProject returns.
  function readProjectReady(input) {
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
  core.PROJECT_BEFORE_RELEASE = BEFORE_RELEASE;
  core.isProject = isProject;
  core.writeProject = writeProject;
  core.readProject = readProject;
  core.readProjectReady = readProjectReady;
  core.projectFileName = projectFileName;
  core.projectFileExtensions = projectFileExtensions;
})();
