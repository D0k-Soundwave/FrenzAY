// SPDX-License-Identifier: GPL-3.0-or-later
// The app's own project file (FMT-016): the lossless way to save a song. It
// holds the whole song model, including everything PT3 cannot.
//
// The layout is set out in docs/04-file-formats.md, "Project file". In short
// it is JSON text:
//
//   { "mark": "ay-song-project", "version": 1, "savedWith": "...", "song": { ... } }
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
  // The layout version: raised only when the layout changes in a way an
  // older app could not read. Each older version has an entry in MIGRATIONS
  // that brings a file up by one version.
  var VERSION = 14;
  var MIGRATIONS = {
    // Layout 2: an instrument's envelope is its own setting,
    // envelope: { shape, followsNote }, played and exported with its notes.
    // Layout 1 kept the Studio's shape and Follows note in the
    // instrument's meta (meta.envShape, meta.followsNote), heard only by
    // the Test note. An instrument that set either gets the envelope (shape
    // 8 and following the note where one was not set, the Studio's
    // defaults); the two meta fields go.
    1: function (data) {
      var song = data.song;
      if (isObject(song) && Array.isArray(song.samples)) {
        song.samples.forEach(function (smp) {
          var meta = isObject(smp) && isObject(smp.meta) ? smp.meta : null;
          if (!meta || (meta.envShape === undefined && meta.followsNote === undefined)) return;
          if (smp.envelope === undefined) {
            smp.envelope = { shape: meta.envShape === undefined ? 8 : meta.envShape, followsNote: meta.followsNote !== false };
          }
          delete meta.envShape;
          delete meta.followsNote;
        });
      }
      data.version = 2;
      return data;
    },
    // Layout 3: a sound may hold lanes (SND-027) in place of lines. Nothing in a layout 2 file changes;
    // the layout number is raised so an app from before lane sounds refuses a file that holds them.
    2: function (data) {
      data.version = 3;
      return data;
    }
  };
  // Layout 4: a song may give a channel extra columns (EDT-022). Nothing in a layout 3 file changes
  // and a layout 4 file is read as it is, so files are brought up only as far as layout 3.
  var BRING_UP_TO = 3;
  // The layout a song needs: 4 when a channel has extra columns, so an older app says the file is
  // newer rather than damaged; 3 for every other song, which an app from before extra columns still reads.
  // Layout 5: a song holds its own copy of its kit (partSounds.drums = { id, name, kit }), which an app
  // from before kit copies could not read; a song holding one is written in layout 5.
  // Layout 6: a block's chord track may hold a seventh chord (D0k, 7 December 2026), which an app
  // from before them refuses as not valid; a song holding one is written in layout 6 so that app
  // says the file is newer. Every other song is written as before, and earlier files open as before.
  // Layout 7: a drum hit may hold a roll (roll: quick hits in its step, 7 December 2026), which an app from
  // before rolls would refuse as a damaged hit; a song holding one is written in layout 7.
  // Layout 8: a part's note or sound may hold a tone slide in period steps, and a song its parts' own
  // channel volume (SND-028, 9 December 2026), which an app from before them would refuse as a damaged
  // song; a song holding one is written in layout 8. So is a song with a noise order (song.noiseOrder,
  // 9 December 2026), which an app from before it would play with C's noise winning.
  // So is a song with a cell keeping the slide (keepSlide, scene-features spec 0.2, 9 December 2026),
  // which an app from before it would refuse as a damaged song.
  // Layout 9: a song may keep its Echo's settings (song.echo: steps late, levels down) and a block its
  // own planner switches (pattern.planner), 10 December 2026; an app from before them would play the
  // song differently, so a song holding either is written in layout 9.
  // Layout 10: a block may keep a counter line (pattern.parts.counter, 10 December 2026), which an
  // app from before it would refuse as a damaged song; a song holding one is written in layout 10.
  // So is a song holding the counter line's own sound (partSounds.counter, 10 December 2026), which
  // an app from before it would refuse as a sound for no such part.
  // Layout 11: a song sound may hold the ways of the one-shot-buzz spec (13 December 2026): every buzz
  // shape, restarts, the tone off under the buzz, the free ratio, the "struck again" switch and level
  // only, which an app from before them would refuse or play differently; a song holding one is written
  // in layout 11. From layout 11 a sound's restartEvery other than true or false is refused; in an older
  // file it is read as false.
  // A song is written in the lowest layout that holds everything in it.
  function hasSevenths(song) {
    return (song.patterns || []).some(function (p) {
      return (p && p.chords || []).some(function (c) { return !!c && c.quality !== 'major' && c.quality !== 'minor'; });
    });
  }
  // Layout 12: a song holds a sound palette, and its notes, chords and hits may play in sounds of their
  // own (EDT-027, SND-034, 13 December 2026), which an app from before would not play; a song holding
  // either is written in layout 12. So is a song whose planner says which channel each of A, B and C
  // is played on (song.planner.channels, EDT-028, 13 December 2026), which an app from before would
  // refuse as an unknown field.
  // Layout 13: a part note may hold cells, everything a tracker cell can (UIX-026, 16 December 2026),
  // which an app from before would refuse as an unknown field; a song holding one is written in layout 13.
  function holdsNoteCells(song) {
    var lists = [song.patterns || []];
    (Array.isArray(song.subsongs) ? song.subsongs : []).forEach(function (x) { if (x && Array.isArray(x.patterns)) lists.push(x.patterns); });
    return lists.some(function (patterns) {
      return patterns.some(function (p) {
        var parts = p && isObject(p.parts) ? p.parts : {};
        return Object.keys(parts).some(function (k) { return Array.isArray(parts[k]) && parts[k].some(function (n) { return isObject(n) && n.cells !== undefined; }); });
      });
    });
  }
  // Layout 14: a tracker cell may name a song sound (`sound`: a palette sound or a part's sound, or its
  // Lite version, or a kit drum; one song, one format, 18 December 2026), hold a drum's turn (`hit`) or
  // start late (`delay`), which an app from before would refuse as unknown fields; a song holding one is
  // written in layout 14.
  function layoutOf(song) {
    if (core.hasSoundCells && core.hasSoundCells(song)) return 14;
    if (holdsNoteCells(song)) return 13;
    if ((core.hasOwnSounds && core.hasOwnSounds(song)) || (song.planner && song.planner.channels !== undefined)) return 12;
    if (core.hasBuzzWays && core.hasBuzzWays(song)) return 11;
    if ((song.patterns || []).some(function (p) { return !!(p && p.parts && p.parts.counter); })) return 10;
    if (song.partSounds && song.partSounds[core.COUNTER_PART] !== undefined) return 10;
    if (song.echo !== undefined || (song.patterns || []).some(function (p) { return !!p && p.planner !== undefined; })) return 9;
    if ((core.hasSceneFeatures && core.hasSceneFeatures(song)) || song.noiseOrder !== undefined || core.hasKeptSlides(song)) return 8;
    if (core.hasRolls && core.hasRolls(song)) return 7;
    if (hasSevenths(song)) return 6;
    var drums = song.partSounds && song.partSounds.drums;
    if (drums && typeof drums === 'object') return 5;
    return (core.hasExtraColumns && core.hasExtraColumns(song)) || (core.hasVirtualNotes && core.hasVirtualNotes(song)) ? 4 : 3;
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
    song = asSaved(song);
    var file = {
      mark: MARK,
      version: layoutOf(song),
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

    var warnings = [];
    var version = data.version;
    var from = data.version;
    while (version < BRING_UP_TO) {
      var migrate = MIGRATIONS[version];
      if (!migrate) return fail('The project uses layout ' + data.version + ', which this app can no longer read.');
      data = migrate(data);
      version += 1;
    }
    if (from < BRING_UP_TO) warnings.push('The project was saved in an older layout and has been brought up to date. Saving will write the current layout.');

    if (!isObject(data.song)) return fail('The project file holds no song.');
    // A song using sound lanes, moves, extra columns or the virtual channel
    // is read once their code has loaded (readProjectReady loads it first).
    if (!core.featureCodeLoaded() && core.usesFeatureCode(data.song)) {
      return fail('The song uses features whose code has not loaded yet.', { needsFeatureCode: true });
    }
    if (from <= 10 && core.restartEveryAsBefore) core.restartEveryAsBefore(data.song);
    var check = core.validateSong(data.song);
    if (!check.ok) {
      return fail('The song in the project is damaged: ' + check.errors[0], { errors: check.errors });
    }
    // A file from before songs held their own copies (layout 4 or older):
    // each part it uses with no copy is given the earlier default sound or
    // the earlier kit it names, so it sounds as it did.
    if (from < 5 && core.keepEarlierSounds) core.keepEarlierSounds(data.song);
    return {
      ok: true,
      song: data.song,
      version: data.version,
      savedWith: typeof data.savedWith === 'string' ? data.savedWith : '',
      warnings: warnings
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

  core.projectLayoutOf = layoutOf;
  core.PROJECT_MARK = MARK;
  core.PROJECT_VERSION = VERSION;
  core.isProject = isProject;
  core.writeProject = writeProject;
  core.readProject = readProject;
  core.readProjectReady = readProjectReady;
  core.projectFileName = projectFileName;
  core.projectFileExtensions = projectFileExtensions;
})();
