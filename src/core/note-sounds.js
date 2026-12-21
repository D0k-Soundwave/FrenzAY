// SPDX-License-Identifier: GPL-3.0-or-later
// A sound for every note (EDT-027) and the sound palette (SND-034): a note, a
// chord or a drum hit may play in a sound of its own, from the next note on,
// while its part keeps its usual sound. The song keeps the sounds it plays in
// its palette (song.palette = { name, sounds: [...] }), so the project file is
// complete; a note names a palette sound by id (note.sound), and the planner is
// given that sound with the note, so what is heard is what every export writes.
//
// A palette sound: { id, name, kind: 'tone', sound } (a sound as a part keeps
// it) or { id, name, kind: 'drum', drum: { role, sound } } (one drum, its
// sound in the one sound form at the song's chip clock, as a kit drum is
// stored: core.soundForm.storeDrum), with a colour (a number, the lowest not in use) and `out`
// (true once taken out of the palette while notes still use it: it stays in
// the song, hidden from the palette), and `sample` (Pro: the instrument
// number the sound stands for).
//
// A palette is also a file (core.paletteFile) that loads into any song.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var isObject = core.small.isObject;
  var isInt = core.small.isInt;

  // The colours a palette sound is shown in, in the order they are given out.
  var COLOURS = Object.freeze(['#f2c94c', '#ef6fa0', '#4cd47a', '#f2874c', '#6fc3ef', '#b9a0f2', '#e8e06a', '#5fd1c0']);
  var MARK = 'ay-sound-palette';
  var MELODIC = ['tune', 'chords', 'bass'];
  var copyOf = function (v) { return JSON.parse(JSON.stringify(v)); };

  function listOf(song) { return song && isObject(song.palette) && Array.isArray(song.palette.sounds) ? song.palette.sounds : []; }
  // A sound of the list that is a part's or a kit's (FMT-033): the song's
  // own, never shown in the palette.
  // An instrument's own sound of the list (`list: true`, FMT-033) is the
  // song's too: the instrument list shows it, not the palette.
  function heldByPart(e) { return isObject(e) && (e.part !== undefined || e.kit !== undefined || e.list !== undefined); }
  // The palette's own sounds: the list but the parts' sounds and the kits' drums.
  function ownOf(song) { return listOf(song).filter(function (e) { return !heldByPart(e); }); }
  // The sounds shown in the palette (those not taken out; a part's sound
  // and a kit's drum are not shown there).
  function paletteOf(song) { return ownOf(song).filter(function (e) { return !e.out; }); }

  // ---- the parts' sounds in the song's one sounds list (FMT-033)
  //
  // The song's sounds list (song.palette.sounds) holds the parts' sounds
  // too: { id, name, kind: 'tone', part, from, sound, shape?, chord?,
  // chordSpeed?, thicken? }, `part` (tune, chords, bass or counter) the
  // label of the part whose sound it is, one sound a part, and `from` where
  // it came from (a library sound's id, a sound of My sounds, 'made').
  // Its `id` is the song's own ('#' and a number, the lowest free) and never
  // changes: a cell names the part's sound by it, and choosing another
  // sound for the part swaps the sound in place, so every note naming it
  // follows (sound-ids.md section 2).
  //
  // core.partSoundsOf(song) is the parts' sounds as the song had them kept
  // before (song.partSounds): { tune, chords, bass, counter: { id (its
  // `from`), name, sound, labels }, drums (the kit, still kept in
  // song.partSounds.drums) }. A song built by hand that keeps a part's
  // sound in song.partSounds is read as it is (the list's own wins); every
  // edit writes the list (core.setPartSounds), and the project file holds
  // the list only.
  // (The readers are in song.js: core.partSoundsOf, core.partSoundEntry.)
  var PART_KEYS = core.PART_SOUND_KEYS;
  var PART_LABELS = core.PART_SOUND_LABELS;
  var partEntryOf = function (song, part) { return core.partSoundEntry(song, part); };
  // The lowest free id of the song's own: '#1', '#2' ...
  function freeId(song) {
    var taken = {};
    listOf(song).forEach(function (e) { if (isObject(e)) taken[e.id] = true; });
    for (var n = 1; ; n++) if (!taken['#' + n]) return '#' + n;
  }
  // Gives the part `part` the sound `v` ({ id: where it came from, name,
  // sound (as the song stores it: the caller writes it so), labels }), a
  // copy of it in place of the one
  // it had (same id), or a new sound of the list; v left out: the part
  // keeps no sound of its own (a sound a note names stays in the song, out
  // of the palette). The drums' kit: setPartKit. Changes `song`.
  // -> the sound's id (the kit's: undefined)
  function setPartSound(song, part, v) {
    if (part === 'drums') { setPartKit(song, v); return undefined; }
    if (PART_KEYS.indexOf(part) === -1) throw new RangeError('there is no part ' + part);
    if (isObject(song.partSounds)) {
      delete song.partSounds[part];
      if (!Object.keys(song.partSounds).length) delete song.partSounds;
    }
    var e = partEntryOf(song, part);
    if (v === undefined) {
      if (!e) return undefined;
      if (used(song, e.id)) { delete e.part; e.out = true; return e.id; }
      song.palette.sounds = song.palette.sounds.filter(function (x) { return x !== e; });
      return undefined;
    }
    if (!isObject(v) || typeof v.id !== 'string') throw new TypeError('a part\'s sound is { id, name, sound }');
    var made = { id: e ? e.id : freeId(song), name: v.name, kind: 'tone', part: part, from: v.id, sound: copyOf(v.sound) };
    PART_LABELS.forEach(function (k) { if (v[k] !== undefined) made[k] = copyOf(v[k]); });
    var pal = ensure(song);
    if (e) pal.sounds = pal.sounds.map(function (x) { return x === e ? made : x; });
    else pal.sounds = pal.sounds.concat([made]);
    return made.id;
  }
  // ---- the kits' drums in the one list (FMT-033, layout 21; the readers
  // are in song.js: core.kitsOf, core.partKitRowOf, core.kitEntriesOf)
  //
  // A kit is a row of song.kits ({ id, name }); its drums are sounds of the
  // list with its id as their `kit` label, in the kit's order. The Drums
  // part's kit (part: 'drums', main) holds drums under the ids hits and
  // cells name them by (kick, snare ...: core.PART_DRUMS), which never
  // change; a Pro kit's drums are the instruments it names, under ids of
  // the song's own.
  function kitRowAt(song, id) {
    var rows = Array.isArray(song.kits) ? song.kits : [];
    for (var i = 0; i < rows.length; i++) if (isObject(rows[i]) && rows[i].id === id) return i;
    return -1;
  }
  // Puts the kit `row` with the drum sounds `drums` in the song in place of
  // the kit at `was` (its row's place in song.kits, -1: none): the row where
  // the old one stood, the drums where its first drum stood (else at the
  // list's end). Changes `song`.
  function putKit(song, was, row, drums) {
    var old = was === -1 ? null : song.kits[was];
    var pal = ensure(song);
    var at = -1;
    if (old) {
      pal.sounds.forEach(function (e, i) { if (at === -1 && isObject(e) && e.kit === old.id) at = i; });
      pal.sounds = pal.sounds.filter(function (e) { return !(isObject(e) && e.kit === old.id); });
    }
    if (!row) {
      song.kits.splice(was, 1);
    } else {
      if (!Array.isArray(song.kits)) song.kits = [];
      if (old) song.kits[was] = row; else song.kits.push(row);
      if (at === -1) at = pal.sounds.length;
      pal.sounds = pal.sounds.slice(0, at).concat(drums, pal.sounds.slice(at));
    }
  }
  // Gives the Drums part the kit `v` (core.kitCopy's shape: { id, name, kit:
  // { main, drums: [{ id, name, role, sound }] } }, each drum's sound as the
  // song stores it; or a kit's id, held as that kit's copy at the song's
  // clock), or none (v left out). Changes `song`.
  function setPartKit(song, v) {
    if (isObject(song.partSounds)) {
      delete song.partSounds.drums;
      if (!Object.keys(song.partSounds).length) delete song.partSounds;
    }
    if (typeof v === 'string') {
      var named;
      try { named = core.kitOf({ partSounds: { drums: v } }); } catch {
        // The kits not loaded: kept by its id, as a song built by hand keeps it.
        song.partSounds = Object.assign(isObject(song.partSounds) ? song.partSounds : {}, { drums: v });
        return;
      }
      v = core.kitCopy(named, song.target && song.target.clock);
    }
    var row = core.partKitRowOf(song);
    var was = row ? kitRowAt(song, row.id) : -1;
    if (v === undefined) { if (was !== -1) putKit(song, was, null); return; }
    if (!isObject(v) || typeof v.id !== 'string' || !isObject(v.kit) || !Array.isArray(v.kit.drums)) throw new TypeError('a kit is { id, name, kit: { main, drums } }');
    var made = { id: v.id, name: v.name, part: 'drums', main: copyOf(v.kit.main || []) };
    var drums = v.kit.drums.map(function (d) {
      return { id: d.id, name: d.name, kind: 'drum', kit: v.id, drum: { role: d.role, sound: copyOf(d.sound) } };
    });
    putKit(song, was, made, drums);
  }
  // Gives the song the Pro kit `kit` ({ id, name, drums: [{ name, sample }] },
  // as core.kitsOf gives them), in place of its kit of that id: each drum an
  // instrument of the list, keeping the ids the kit's drums had, in order.
  // Changes `song`.
  function setKit(song, kit) {
    if (!isObject(kit) || typeof kit.id !== 'string' || !kit.id || !Array.isArray(kit.drums)) throw new TypeError('a kit is { id, name, drums: [{ name, sample }] }');
    var was = kitRowAt(song, kit.id);
    if (was !== -1 && song.kits[was].part !== undefined) throw new RangeError('the kit ' + kit.id + ' is the Drums part\'s');
    var ids = was === -1 ? [] : core.kitEntriesOf(song, kit.id).map(function (e) { return e.id; });
    var taken = {};
    listOf(song).forEach(function (e) { if (isObject(e) && e.kit !== kit.id) taken[e.id] = true; });
    var drums = kit.drums.map(function (d, i) {
      var id = ids[i];
      if (id === undefined) { for (var n = 1; ; n++) if (!taken['#' + n] && ids.indexOf('#' + n) === -1) { id = '#' + n; break; } }
      taken[id] = true;
      return { id: id, name: d.name, kind: 'instrument', kit: kit.id, sample: d.sample };
    });
    putKit(song, was, { id: kit.id, name: kit.name }, drums);
  }
  // Takes the kit `id` and its drums from the song. Changes `song`.
  function removeKit(song, id) {
    var was = kitRowAt(song, id);
    if (was !== -1) putKit(song, was, null);
  }
  // Gives the parts the sounds of `map` (core.partSoundsOf's shape): each
  // part named its sound, each part left out none. Changes `song`.
  function setPartSounds(song, map) {
    var m = isObject(map) ? map : {};
    PART_KEYS.concat(['drums']).forEach(function (k) { setPartSound(song, k, m[k]); });
  }
  // The sound of the list with the id (the song model's one reader).
  function paletteEntry(song, id) { return core.listEntryOf(song, id); }
  function parts(pattern) { return pattern && isObject(pattern.parts) ? pattern.parts : {}; }
  // Every note, chord note and hit of the song (and the project's other songs) that has a sound of its own.
  function eachOwn(song, fn) {
    var lists = [song.patterns || []];
    (Array.isArray(song.subsongs) ? song.subsongs : []).forEach(function (s) { if (s && Array.isArray(s.patterns)) lists.push(s.patterns); });
    lists.forEach(function (patterns) {
      patterns.forEach(function (p) {
        var ps = parts(p);
        Object.keys(ps).forEach(function (k) {
          if (Array.isArray(ps[k])) ps[k].forEach(function (n) { if (isObject(n) && n.sound !== undefined) fn(n, k); });
        });
      });
    });
  }
  function used(song, id) {
    var found = false;
    eachOwn(song, function (n) { if (n.sound === id) found = true; });
    return found;
  }
  function hasOwnSounds(song) {
    if (!isObject(song)) return false;
    if (ownOf(song).length || beatsOf(song).length) return true;
    var any = false;
    eachOwn(song, function () { any = true; });
    return any;
  }

  // ---- the ready-made beats the palette holds (SND-034): ids of the beat library, in the order chosen
  var BEAT_MAX = 500;
  function beatsOf(song) {
    return song && isObject(song.palette) && Array.isArray(song.palette.beats) ? song.palette.beats.filter(function (x) { return typeof x === 'string'; }) : [];
  }
  // Changes `song`. -> true when the beat was not in the palette
  function beatAdd(song, id) {
    var pal = ensure(song);
    var have = beatsOf(song);
    if (have.indexOf(id) !== -1 || have.length >= BEAT_MAX) return false;
    pal.beats = have.concat([id]);
    return true;
  }
  function beatRemove(song, id) {
    var have = beatsOf(song);
    if (have.indexOf(id) === -1) return false;
    var pal = ensure(song);
    pal.beats = have.filter(function (x) { return x !== id; });
    if (!pal.beats.length) delete pal.beats;
    return true;
  }
  // The palette's options: suit (the beat that fits the tempo; off unless chosen) and keep (beats go in
  // set-ups; on unless turned off).
  function optionOf(song, name) {
    var pal = song && isObject(song.palette) ? song.palette : {};
    return name === 'suit' ? pal.suit === true : pal.keep !== false;
  }
  function setOption(song, name, on) {
    var pal = ensure(song);
    if (name === 'suit') { if (on) pal.suit = true; else delete pal.suit; }
    else if (on) delete pal.keep; else pal.keep = false;
  }
  // Empties the palette: its sounds go the way a taken-out sound does (a sound a note plays stays in the
  // song, out of the palette) and its beats go. Changes `song`.
  function paletteEmpty(song) {
    paletteOf(song).forEach(function (e) { paletteRemove(song, e.id); });
    if (isObject(song.palette)) delete song.palette.beats;
  }

  function freeColour(song) {
    var taken = listOf(song).map(function (e) { return e.colour; });
    for (var c = 0; c < COLOURS.length; c++) if (taken.indexOf(c) === -1) return c;
    return ownOf(song).length % COLOURS.length;
  }
  function ensure(song) {
    if (!isObject(song.palette) || !Array.isArray(song.palette.sounds)) song.palette = { name: '', sounds: [] };
    return song.palette;
  }

  // Puts a sound in the song's palette: entry { id, name, kind, sound | drum }.
  // A sound already there (same id) is only shown again. Changes `song`. -> the id
  function paletteAdd(song, entry) {
    var pal = ensure(song);
    var had = paletteEntry(song, entry.id);
    if (had && !heldByPart(had)) { delete had.out; return had.id; }
    // An id a part's sound or a kit's drum holds is the song's own: the sound given is another, under an id of its own.
    var made = { id: had ? freeId(song) : entry.id, name: entry.name, kind: entry.kind };
    // kind 'instrument' (Pro): an instrument of the song, named by its number; the song holds it already.
    // A drum is given as { role, sound } (written at any clock: a set-up's) or { role, frames } (as made).
    if (entry.kind === 'drum') made.drum = core.soundForm.storedDrumAt(entry.drum, song.target.clock); else if (entry.kind === 'tone') made.sound = core.soundForm.store(core.soundForm.settingsOf(entry.sound), song.target.clock);
    made.colour = freeColour(song);
    if (entry.sample !== undefined) made.sample = entry.sample;
    pal.sounds = pal.sounds.concat([made]);
    return made.id;
  }
  // Takes a sound out of the palette. A sound no note plays goes from the song;
  // one a note plays stays in the song, out of the palette. Changes `song`.
  // -> 'removed', 'kept' or 'none'
  function paletteRemove(song, id) {
    var e = paletteEntry(song, id);
    if (!e || heldByPart(e)) return 'none';
    if (used(song, id)) { e.out = true; return 'kept'; }
    song.palette.sounds = song.palette.sounds.filter(function (x) { return x.id !== id; });
    return 'removed';
  }

  // Gives the notes (targets: [{ part, index }] of the block `patternIndex`) the
  // palette sound `id`, or takes it off with null (they play the part's sound).
  // A tone sound is for the Tune, Chords and Bass, a drum for Drums.
  // Changes `song`. -> { changed, skipped }
  function setNoteSound(song, patternIndex, targets, id) {
    var ps = parts(song.patterns[patternIndex]);
    var entry = id === null ? null : paletteEntry(song, id);
    var out = { changed: 0, skipped: 0 };
    targets.forEach(function (t) {
      var n = ps[t.part] && ps[t.part][t.index];
      if (!n) { out.skipped++; return; }
      if (id === null) {
        if (n.sound !== undefined) { delete n.sound; out.changed++; }
        return;
      }
      var fits = !!entry && !heldByPart(entry) && (t.part === 'drums' ? entry.kind === 'drum' : MELODIC.indexOf(t.part) !== -1 && entry.kind === 'tone');
      if (!fits) { out.skipped++; return; }
      if (n.sound !== id) { n.sound = id; out.changed++; }
    });
    return out;
  }
  // The palette sound a note plays in, or null (its part's).
  function ownSoundOf(song, note) {
    return note && note.sound !== undefined ? paletteEntry(song, note.sound) : null;
  }

  // What is wrong with the palette and with the notes that name its sounds.
  function ownSoundErrors(song) {
    var out = [];
    var bad = function (where, what) { out.push(where + ': ' + what); };
    if (song.palette !== undefined) {
      if (!isObject(song.palette) || !Array.isArray(song.palette.sounds)) bad('palette', 'must hold a list of sounds');
      else {
        if (song.palette.name !== undefined && typeof song.palette.name !== 'string') bad('palette.name', 'must be text');
        beatErrors(song.palette.beats, 'palette.beats').forEach(function (m) { out.push(m); });
        if (song.palette.suit !== undefined && song.palette.suit !== true) bad('palette.suit', 'must be true when present');
        if (song.palette.keep !== undefined && song.palette.keep !== false) bad('palette.keep', 'must be false when present');
        var seen = {};
        var parted = {};
        var listed = {};
        var kept = isObject(song.partSounds) ? song.partSounds : {};
        song.palette.sounds.forEach(function (e, i) {
          entryErrors(e, 'palette.sounds[' + i + ']', song).forEach(function (m) { out.push(m); });
          if (isObject(e) && typeof e.id === 'string') {
            if (seen[e.id]) bad('palette.sounds[' + i + '].id', 'is used more than once: ' + e.id);
            seen[e.id] = true;
          }
          if (isObject(e) && typeof e.part === 'string') {
            if (parted[e.part]) bad('palette.sounds[' + i + '].part', 'the ' + e.part + ' has one sound');
            else if (kept[e.part] !== undefined) bad('palette.sounds[' + i + '].part', 'the ' + e.part + '\'s sound is kept twice (partSounds.' + e.part + ')');
            parted[e.part] = true;
          }
          if (isObject(e) && e.list === true && typeof e.sample === 'number') {
            if (listed[e.sample]) bad('palette.sounds[' + i + '].sample', 'instrument ' + e.sample + ' is listed more than once');
            listed[e.sample] = true;
          }
        });
      }
    }
    var lists = [['', song.patterns || []]];
    (Array.isArray(song.subsongs) ? song.subsongs : []).forEach(function (s, k) { if (s && Array.isArray(s.patterns)) lists.push(['subsongs[' + k + '].', s.patterns]); });
    lists.forEach(function (pair) {
      pair[1].forEach(function (p, pi) {
        var ps = parts(p);
        Object.keys(ps).forEach(function (k) {
          if (!Array.isArray(ps[k])) return;
          ps[k].forEach(function (n, i) {
            if (!isObject(n) || n.sound === undefined) return;
            var at = pair[0] + 'patterns[' + pi + '].parts.' + k + '[' + i + '].sound';
            var e = typeof n.sound === 'string' ? paletteEntry(song, n.sound) : null;
            if (!e || e.kit !== undefined) bad(at, 'must name a sound the song\'s palette holds');
            else if ((k === 'drums') !== (e.kind === 'drum') || k === core.COUNTER_PART) bad(at, 'a ' + e.kind + ' sound does not go on ' + k);
          });
        });
      });
    });
    return out;
  }
  function beatErrors(list, at) {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > BEAT_MAX) return [at + ': must be a list of at most ' + BEAT_MAX + ' beats'];
    var seen = {};
    var out = [];
    list.forEach(function (id, i) {
      if (typeof id !== 'string' || !id || id.length > 64) out.push(at + '[' + i + ']: must name a beat');
      else if (seen[id]) out.push(at + '[' + i + ']: is used more than once: ' + id);
      else seen[id] = true;
    });
    return out;
  }
  // `song`: the song holding the entry (its tone is the written lane form
  // at the song's chip clock, core.soundForm.storedErrors); left out for a
  // set-up file, whose tones are written forms or settings of any clock.
  function entryErrors(e, at, song) {
    var out = [];
    var bad = function (where, what) { out.push(where + ': ' + what); };
    if (!isObject(e)) return [at + ': must be a sound'];
    if (typeof e.id !== 'string' || !e.id) bad(at + '.id', 'must name the sound');
    // One id space (FMT-033): a cell names a palette sound and a kit drum
    // alike by id (core.songSoundOf), so a drum's id (core.PART_DRUMS) is
    // the Drums part's kit's drum's only.
    else if (core.PART_DRUMS && core.PART_DRUMS.indexOf(e.id) !== -1 && !(song && e.kit !== undefined && partKitOf(song, e.kit))) bad(at + '.id', 'is a kit drum\'s id: ' + e.id);
    // A kit's drum (the song's own, never a set-up's): the kit its label.
    if (e.kit !== undefined) kitEntryErrors(e, at, song).forEach(function (m) { out.push(m); });
    // An instrument's own sound in the one list (the song's, never a
    // set-up's): its instrument and id; its name is the instrument's own.
    if (e.list !== undefined) {
      if (!song) bad(at + '.list', 'a set-up holds no instrument of a song');
      if (e.list !== true) bad(at + '.list', 'must be true when present');
      if (e.kind !== 'instrument') bad(at + '.kind', 'an instrument\'s own sound is an instrument');
      // Its cells name it by the number of its id alone, so the id is '#' and a number.
      if (typeof e.id !== 'string' || !/^#[1-9][0-9]*$/.test(e.id)) bad(at + '.id', 'an instrument\'s own sound has an id of \'#\' and a number');
      ['name', 'colour', 'out', 'part', 'kit', 'from'].forEach(function (k) { if (e[k] !== undefined) bad(at + '.' + k, 'an instrument\'s own sound has none'); });
    } else if (typeof e.name !== 'string' || !e.name) bad(at + '.name', 'must be text');
    // A part's sound (the song's own, never a set-up's): its part, where it came from, its labels.
    if (e.part !== undefined) {
      if (!song) bad(at + '.part', 'a set-up holds no part\'s sound');
      else if (PART_KEYS.indexOf(e.part) === -1) bad(at + '.part', 'there is no such part');
      if (e.kind !== 'tone') bad(at + '.kind', 'a part\'s sound is a tone');
      if (typeof e.from !== 'string' || !e.from) bad(at + '.from', 'must name where the sound came from');
      ['colour', 'out', 'sample'].forEach(function (k) { if (e[k] !== undefined) bad(at + '.' + k, 'a part\'s sound has none'); });
      partLabelErrors(e, at).forEach(function (m) { out.push(m); });
    } else if (e.from !== undefined || PART_LABELS.some(function (k) { return e[k] !== undefined; })) bad(at, 'only a part\'s sound has from, shape, chord, chordSpeed or thicken');
    if (e.colour !== undefined && !isInt(e.colour, 0, 1000)) bad(at + '.colour', 'must be a number');
    if (e.out !== undefined && e.out !== true) bad(at + '.out', 'must be true when present');
    // An instrument's number counted from 0, as cells and Pro's palette list count (D0k, 16 December 2026).
    if (e.sample !== undefined && !isInt(e.sample, 0, 254)) bad(at + '.sample', 'must be an instrument number, 0 to 254');
    if (e.kind === 'instrument') { if (e.sample === undefined) bad(at + '.sample', 'must name the instrument'); }
    else if (e.kind === 'tone') {
      var tone;
      if (song) tone = core.soundForm.storedErrors(e.sound, song.target && song.target.clock, core.soundErrors);
      else {
        try { tone = core.soundErrors(core.soundForm.settingsOf(e.sound)); } catch (x) { tone = [x.message]; }
      }
      tone.forEach(function (m) { bad(at + '.sound', m); });
    }
    else if (e.kind === 'drum') {
      var d = e.drum;
      if (!isObject(d) || typeof d.role !== 'string' || !d.role) bad(at + '.drum', 'must have a role');
      // A song's drum is its lane form written at the song's chip clock; a
      // set-up's is written at any clock, or given as its frames.
      else if (song || d.sound !== undefined) {
        if (Object.keys(d).some(function (k) { return k !== 'role' && k !== 'sound'; })) bad(at + '.drum', 'must be { role, sound }');
        else core.soundForm.storedDrumErrors(d.sound, song ? song.target && song.target.clock : null).forEach(function (m) { bad(at + '.drum.sound', m); });
      }
      else if (!Array.isArray(d.frames) || !d.frames.length || d.frames.length > 256) bad(at + '.drum.frames', 'must hold 1 to 256 frames');
      else d.frames.forEach(function (f, j) {
        if (!isObject(f) || !isInt(f.level, 0, 15)) bad(at + '.drum.frames[' + j + '].level', 'must be 0 to 15');
        else if (f.hz !== null && !(typeof f.hz === 'number' && isFinite(f.hz) && f.hz > 0)) bad(at + '.drum.frames[' + j + '].hz', 'must be a pitch in Hz or null');
        else if (f.noise !== null && !isInt(f.noise, 0, 31)) bad(at + '.drum.frames[' + j + '].noise', 'must be 0 to 31 or null');
      });
    } else bad(at + '.kind', 'must be tone, drum or instrument');
    return out;
  }

  // Whether `id` names the Drums part's kit (true), another kit (false) or
  // no kit of the song (null).
  function partKitOf(song, id) {
    var row = core.kitRowOf(song, id);
    return row ? row.part === 'drums' : null;
  }
  // What is wrong with a kit's drum's own fields.
  function kitEntryErrors(e, at, song) {
    var out = [];
    var bad = function (where, what) { out.push(where + ': ' + what); };
    if (!song) return [at + '.kit: a set-up holds no kit\'s drum'];
    var mine = typeof e.kit === 'string' ? partKitOf(song, e.kit) : null;
    if (mine === null) { bad(at + '.kit', 'there is no kit ' + e.kit); return out; }
    if (mine) {
      if (e.kind !== 'drum') bad(at + '.kind', 'a drum of the Drums part\'s kit is a drum');
      if (!core.PART_DRUMS || core.PART_DRUMS.indexOf(e.id) === -1) bad(at + '.id', 'must be a drum');
    } else if (e.kind !== 'instrument') bad(at + '.kind', 'a Pro kit\'s drum is an instrument');
    ['colour', 'out', 'part'].forEach(function (k) { if (e[k] !== undefined) bad(at + '.' + k, 'a kit\'s drum has none'); });
    return out;
  }

  // What is wrong with a part's sound's labels: Shape it's sliders and Make
  // it a chord as the user left them on the Sounds stage, Thicken.
  function partLabelErrors(v, at) {
    var out = [];
    var bad = function (where, what) { out.push(where + ': ' + what); };
    if (v.shape !== undefined) {
      if (!isObject(v.shape)) bad(at + '.shape', 'must be an object');
      else Object.keys(v.shape).forEach(function (k) { if (!isInt(v.shape[k], 0, 20)) bad(at + '.shape.' + k, 'must be a slider position'); });
    }
    if (v.chord !== undefined && ['off', 'major', 'minor', 'octave'].indexOf(v.chord) === -1) bad(at + '.chord', 'must be off, major, minor or octave');
    if (v.chordSpeed !== undefined && !isInt(v.chordSpeed, 1, 3)) bad(at + '.chordSpeed', 'must be 1 to 3 frames');
    if (v.thicken !== undefined && typeof v.thicken !== 'boolean') bad(at + '.thicken', 'must be true or false');
    return out;
  }

  // ---- the palette as a file (SND-034: "Save set-up" and "Load set-up")
  var paletteFile = {
    MARK: MARK,
    VERSION: 1,
    // The song's palette as a file's text. -> { ok, text, bytes }
    write: function (song, name) {
      var sounds = paletteOf(song).map(function (e) { var c = copyOf(e); delete c.out; return c; });
      var data = { mark: MARK, version: 1, name: String(name || ''), sounds: sounds };
      // The chosen beats go in the set-up unless the palette's option "Keep beats in set-ups" is off.
      if (optionOf(song, 'keep') && beatsOf(song).length) data.beats = beatsOf(song);
      var text = JSON.stringify(data);
      return { ok: true, text: text, bytes: new TextEncoder().encode(text) };
    },
    // -> { ok, name, sounds } or { ok: false, error }
    read: function (input) {
      var text = typeof input === 'string' ? input : (input && typeof input.length === 'number' ? new TextDecoder('utf-8').decode(input instanceof Uint8Array ? input : new Uint8Array(input)) : null);
      var data = null;
      if (text !== null) { try { data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch { data = null; } }
      if (!isObject(data) || data.mark !== MARK) return { ok: false, error: 'This is not a sound set-up file.' };
      if (data.version !== 1) return { ok: false, error: 'This set-up was saved by a newer version of the app.' };
      if (!Array.isArray(data.sounds)) return { ok: false, error: 'This set-up holds no list of sounds.' };
      var errors = [];
      data.sounds.forEach(function (e, i) { entryErrors(e, 'sounds[' + i + ']').forEach(function (m) { errors.push(m); }); });
      if (errors.length) return { ok: false, error: 'This set-up cannot be read: ' + errors[0] };
      var beatBad = beatErrors(data.beats, 'beats');
      if (beatBad.length) return { ok: false, error: 'This set-up cannot be read: ' + beatBad[0] };
      var made = { ok: true, name: typeof data.name === 'string' ? data.name : '', sounds: data.sounds };
      if (data.beats !== undefined) made.beats = data.beats;
      return made;
    }
  };
  // Makes the palette of `song` the sounds of a set-up (what the palette held and the
  // set-up lacks goes the way a taken-out sound does). Changes `song`. -> the count loaded
  // `beats`, where the set-up holds them, become the palette's beats; a set-up without them leaves the beats as they are.
  function paletteLoad(song, sounds, name, beats) {
    var keep = {};
    sounds.forEach(function (e) { keep[e.id] = true; });
    paletteOf(song).forEach(function (e) { if (!keep[e.id]) paletteRemove(song, e.id); });
    sounds.forEach(function (e) { paletteAdd(song, e); });
    if (name !== undefined) ensure(song).name = name;
    if (Array.isArray(beats)) { var pal = ensure(song); if (beats.length) pal.beats = beats.slice(); else delete pal.beats; }
    return sounds.length;
  }

  core.PALETTE_COLOURS = COLOURS;
  core.setPartSound = setPartSound;
  core.setPartSounds = setPartSounds;
  core.setKit = setKit;
  core.removeKit = removeKit;
  core.partLabelErrors = partLabelErrors;
  core.paletteOf = paletteOf;
  core.paletteEntry = paletteEntry;
  core.paletteAdd = paletteAdd;
  core.paletteRemove = paletteRemove;
  core.paletteLoad = paletteLoad;
  core.paletteFile = paletteFile;
  core.paletteUsed = used;
  core.paletteBeats = beatsOf;
  core.paletteBeatAdd = beatAdd;
  core.paletteBeatRemove = beatRemove;
  core.paletteOption = optionOf;
  core.setPaletteOption = setOption;
  core.paletteEmpty = paletteEmpty;
  core.hasOwnSounds = hasOwnSounds;
  core.setNoteSound = setNoteSound;
  core.ownSoundOf = ownSoundOf;
  core.ownSoundErrors = ownSoundErrors;
})();
