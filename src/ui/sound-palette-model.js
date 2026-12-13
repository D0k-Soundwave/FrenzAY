// SPDX-License-Identifier: GPL-3.0-or-later
// The sound palette's workings (SND-034, EDT-027), without the page: what a library sound or a kit's drum
// becomes as a palette sound, which part a sound is usual for, how chosen notes are given a sound (a chord
// goes together), how a choice is worded in the Selected note panel and the hover help, and the parts and
// the song a preview is heard in. The song's own model is core/note-sounds.js.
//
// Pure: no page. Loaded with the Write stage, the Sounds stage and the Pro grid.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var MELODIC = ['tune', 'chords', 'bass'];
  var copy = function (v) { return JSON.parse(JSON.stringify(v)); };

  // A library sound as a palette sound.
  function fromLibrary(entry) {
    return { id: entry.id, name: entry.name, kind: 'tone', sound: copy(entry.sound) };
  }
  // One drum of a kit as a palette sound (an id naming the kit and the drum, so it is put in once).
  function fromKitDrum(kit, drum) {
    return { id: 'drum:' + kit.id + ':' + drum.id, name: drum.name, kind: 'drum', drum: { role: drum.role, frames: copy(drum.frames) } };
  }
  // The drums of the song's kit, as palette sounds.
  function kitDrums(song) {
    var kit = core.kitOf(song);
    return kit.drums.map(function (d) { return fromKitDrum(kit, d); });
  }
  // A tone sound the song's part plays in as its usual: the part's name, else ''.
  function usualFor(song, entry) {
    if (!entry || entry.kind !== 'tone') return '';
    for (var i = 0; i < MELODIC.length; i++) {
      var chosen = song.partSounds && song.partSounds[MELODIC[i]];
      var id = chosen && typeof chosen === 'object' ? chosen.id : core.partSoundOf(song, MELODIC[i]).id;
      if (id === entry.id) return MELODIC[i];
    }
    return '';
  }
  // 'buzz', 'hiss' or '' for a palette sound.
  function badgeOf(entry) {
    if (!entry || entry.kind === 'instrument') return '';
    if (entry.kind === 'drum') return 'hiss';
    return entry.sound.buzz ? 'buzz' : (entry.sound.noise ? 'hiss' : '');
  }
  function inPalette(song, id) {
    return core.paletteOf(song).some(function (e) { return e.id === id; });
  }

  // A chosen note's chord: the notes of the Chords that start on the same step go together.
  function withChords(parts, picks) {
    var out = [];
    var seen = {};
    var add = function (part, index) {
      var key = part + ':' + index;
      if (seen[key]) return;
      seen[key] = true;
      out.push({ part: part, index: index });
    };
    picks.forEach(function (c) {
      add(c.part, c.index);
      if (c.part !== 'chords') return;
      var x = (parts.chords || [])[c.index];
      if (!x) return;
      (parts.chords || []).forEach(function (y, j) { if (y.row === x.row) add('chords', j); });
    });
    return out;
  }
  // The chosen notes and the sound's kind: the ones it fits and the ones it does not.
  function fitting(song, pi, picks, id) {
    var e = core.paletteEntry(song, id);
    var parts = (song.patterns[pi] && song.patterns[pi].parts) || {};
    var all = withChords(parts, picks);
    var fits = all.filter(function (c) { return !!e && (c.part === 'drums' ? e.kind === 'drum' : e.kind === 'tone' && MELODIC.indexOf(c.part) !== -1); });
    return { entry: e, all: all, fits: fits };
  }
  // Gives the chosen notes (picks: [{ part, index }] of block `pi`) the palette sound `id`, or takes the
  // sound off with null. One step of undo. -> { changed, skipped, notice }: the words for the status line.
  function give(store, pi, picks, id) {
    var song = store.state.song;
    var t = ui.t;
    var fit = id === null ? { all: withChords((song.patterns[pi].parts || {}), picks), fits: withChords((song.patterns[pi].parts || {}), picks) } : fitting(song, pi, picks, id);
    if (!fit.fits.length) {
      var drumsOnly = fit.entry && fit.entry.kind === 'drum';
      return { changed: 0, skipped: fit.all.length, notice: t(drumsOnly ? 'spal.notice.wrong.drum' : 'spal.notice.wrong.tone') };
    }
    var result = { changed: 0, skipped: 0 };
    var done = store.edit(function (s) {
      result = core.setNoteSound(s, pi, fit.fits, id);
      return result.changed > 0;
    }, { patterns: [pi] }, 'history.step.note-sound');
    var drums = fit.fits.every(function (c) { return c.part === 'drums'; });
    var many = fit.fits.length !== 1;
    var what = t(drums ? (many ? 'spal.what.hits' : 'spal.what.hit') : (many ? 'spal.what.notes' : 'spal.what.note'));
    var notice = '';
    if (done && id !== null) notice = t(many ? 'spal.notice.given' : 'spal.notice.given.one', { n: fit.fits.length, what: what, sound: fit.entry.name });
    if (done && id === null) notice = t(many ? 'spal.notice.cleared' : 'spal.notice.cleared.one', { n: fit.fits.length, what: what, part: t('part.' + fit.fits[0].part) });
    return { changed: done ? result.changed : 0, skipped: result.skipped + (fit.all.length - fit.fits.length), notice: notice };
  }

  // The palette sound the chosen notes play in: { id } when they all have the same one of their own,
  // { none: true } when none has one, { mixed: true } otherwise.
  function soundOfPicks(song, pi, picks) {
    var parts = (song.patterns[pi] && song.patterns[pi].parts) || {};
    var seen = [];
    picks.forEach(function (c) {
      var x = (parts[c.part] || [])[c.index];
      var id = x && x.sound !== undefined ? x.sound : null;
      if (seen.indexOf(id) === -1) seen.push(id);
    });
    if (seen.length === 1) return seen[0] === null ? { none: true } : { id: seen[0] };
    return seen.length ? { mixed: true } : { none: true };
  }

  // What a note's sound is called, and what its part plays: for the panel and the hover help.
  function partSoundName(song, part) {
    if (part === 'drums') return core.kitOf(song).name;
    return core.partSoundOf(song, part).name;
  }
  function ownName(song, note) {
    var e = core.ownSoundOf(song, note);
    return e ? e.name : '';
  }

  // The parts and the song a preview is heard in (transport.soundParts / soundDrums): the notes, from the
  // first of them, each in the palette sound `id`, played once. -> { parts, hits, rows } for the notes
  // or the hits of the picks.
  function previewOf(song, pi, picks, id) {
    var fit = fitting(song, pi, picks, id);
    var src = (song.patterns[pi] && song.patterns[pi].parts) || {};
    if (!fit.entry || !fit.fits.length) return null;
    var first = Infinity;
    fit.fits.forEach(function (c) { var x = src[c.part][c.index]; if (x) first = Math.min(first, x.row); });
    var parts = {};
    var hits = [];
    var last = 0;
    fit.fits.forEach(function (c) {
      var x = src[c.part][c.index];
      if (!x) return;
      if (c.part === 'drums') {
        hits.push({ row: x.row - first, drum: x.drum, level: x.level, roll: x.roll, sound: id });
        last = Math.max(last, x.row - first + 1);
        return;
      }
      (parts[c.part] = parts[c.part] || []).push({ row: x.row - first, length: x.length, note: x.note, sound: id });
      last = Math.max(last, x.row - first + x.length);
    });
    return { parts: parts, hits: hits, rows: Math.max(1, last) };
  }

  ui.soundPaletteModel = {
    MELODIC: MELODIC,
    fromLibrary: fromLibrary,
    fromKitDrum: fromKitDrum,
    kitDrums: kitDrums,
    usualFor: usualFor,
    badgeOf: badgeOf,
    inPalette: inPalette,
    withChords: withChords,
    fitting: fitting,
    give: give,
    soundOfPicks: soundOfPicks,
    partSoundName: partSoundName,
    ownName: ownName,
    previewOf: previewOf
  };
})();
