// SPDX-License-Identifier: GPL-3.0-or-later
// The tab of a staff (NOT-006, NOT-007, NOT-009; docs/15-notation-and-tab.md
// section 4; boards desktop-16-tab and tablet-05-tab-fretboard): the
// tunings offered, each staff's tab setting kept in the song, the string
// and fret of each note (frets.js), notes out of reach, and what a string
// and fret play. Pure: no page. Loaded on first use (the notation group),
// after frets.js.
//
//   App.notation.TAB_TUNINGS: [{ id, instrument: 'guitar' or 'bass',
//     strings: open notes highest first, names }]
//   App.notation.CAPO_MAX: the highest capo fret offered
//   App.notation.stringNames(strings) -> each string's name
//   App.notation.tabSetting(song, staff) -> the staff's tab, or null for
//     none: { instrument, tuning (an id or 'custom'), strings, names, capo,
//     pins: { step: string } }
//   App.notation.tabOptions(song, staffId) -> { show: 'both' (its notes
//     over the tab) or 'tab' (the tab alone), chords: 'strum' or 'power',
//     strum: frames each note of a strum is held, STRUM_MIN to STRUM_MAX }
//   App.notation.setTab(song, staffId, change) -> true if the song changed.
//     change: { instrument } ('guitar', 'bass' or 'none'; takes that
//     instrument's first tuning), { tuning } (one of the instrument's, or
//     'custom' with { strings }), { capo }, { pin: { step, string } }
//     (string null takes the pin away; strings: a chord's, lowest note
//     first), { show }, { chords }, { strum }, { shape: { step, offsets } }
//     (a chord's shape kept while the part plays power chords; offsets
//     null forgets it), { shapes: null } (forgets them all), { slide:
//     { step, on } } (the note at step slides into the next one, kept
//     until that note is written)
//   App.notation.tabFrets(staff, setting, rowsPerBar, chords, key, slides)
//     -> one entry for each note event of the staff's first voice:
//     { measure, row, rows, step, midi, string, fret, shift, tied, pinned,
//     chord, name, slide }. slides: { step: true } of the notes that slide
//     into the next (tab-entry.js tabSlides); slide: this one does.
//     shift: the semitones the note is moved to be in reach (0 when it
//     is). tied: carried on from the note before, which it repeats.
//     chords: { step: semitones over the note } of a channel's chords
//     (tab-chords.js tabChords), or none. chord: null for one note, else
//     [{ midi, string, fret }] lowest first (string null for a note no
//     string is left for); midi, string and fret are then the highest
//     note's, and name the chord's name or null, spelt by key ({ fifths,
//     mode }) when one is given.
//   App.notation.chordFrets(notes, setting, hand, pins) -> [{ midi,
//     string, fret }] for notes lowest first: each on a string of its own,
//     lower notes on lower strings, near the fret `hand`; pins (strings,
//     lowest note first) kept when they all reach their notes
//   App.notation.chordName(notes, key) -> 'Am', 'C', 'G7', 'E5'... or null;
//     the root spelt by the key when one is given (Bb in F, A# with none)
//   App.notation.tabOutOfRange(frets) -> [{ step, measure, midi, shift }]
//   App.notation.tabChoices(midi, setting) -> [{ string, fret }] of every
//     string that reaches the note, highest string first
//   App.notation.fretNote(setting, string, fret) -> the note, or null when
//     there is no such string or the fret is past the neck
//   App.notation.joinFret(first, second, maxFret) -> the fret two digits
//     typed one after the other make, or null when they make none
//
// Our own rules:
// - Kept in the song as song.tab: { staffId: { instrument, tuning, strings
//   (custom only), capo, pins } }; a staff the song says nothing about
//   gets the default: a guitar in standard tuning, a 4-string bass for a
//   bass-clef staff, no tab for the drums, nor for a channel whose main
//   sound (the one its notes use most) is a drum or hiss (any frame with
//   noise). Nothing here changes a note.
// - Show and how chords play are kept for each staff too: { show: 'tab' }
//   draws the tab alone; absent is both. Cursor string and the fretboard
//   stay working settings of the page.
// - A note's string is the one kept still by assignFrets (frets.js); a
//   string picked by hand (a pin, by the note's step in the song) is kept
//   when it reaches the note, and the notes after go on from it.
// - The capo raises every string; frets are counted from it, and the neck
//   still ends 24 frets from the nut.
// - A note no string reaches is shown an octave nearer (as many octaves as
//   it takes) and marked; a chord moves as one, by its highest note.
// - A chord's frets: of the ways to put its notes on strings, lower notes
//   on lower strings, the one placing the most notes, then with the
//   fretted notes closest together, then nearest the hand; open strings
//   cost nothing. The hand is where the chord's highest note would be
//   played on its own, so chords and single notes stay together.
// - A chord's pin is its list of strings; a single note's pin is the
//   chord's highest string when one is kept.
// - Names: the open note's letter; the top string in small letters when a
//   lower string has the same letter (e B G D A E).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // [P: the standard and common alternate tunings, as guitar and bass
  // method books give them: E2 A2 D3 G3 B3 E4; drop D; DADGAD; open G
  // (D G D G B D); 7-string with low B1; 4-string bass E1 A1 D2 G2; 5-string
  // with low B0.]
  var TAB_TUNINGS = Object.freeze([
    tuning('guitar', 'guitar', [64, 59, 55, 50, 45, 40]),
    tuning('guitar-drop-d', 'guitar', [64, 59, 55, 50, 45, 38]),
    tuning('guitar-dadgad', 'guitar', [62, 57, 55, 50, 45, 38]),
    tuning('guitar-open-g', 'guitar', [62, 59, 55, 50, 43, 38]),
    tuning('guitar-7', 'guitar', [64, 59, 55, 50, 45, 40, 35]),
    tuning('bass4', 'bass', [43, 38, 33, 28]),
    tuning('bass5', 'bass', [43, 38, 33, 28, 23])
  ]);
  var INSTRUMENTS = ['guitar', 'bass'];
  var SHOWS = ['both', 'tab'];
  var CHORD_WAYS = ['strum', 'power'];
  var STRUM_FRAMES = 2;  // [A: DSK ruling, 30 November 2026: the default strum speed, frames a note]
  var STRUM_MIN = 1;     // [P: the ruling's range, 1 to 8]
  var STRUM_MAX = 8;     // [P: the same]
  var CHANNELS = { A: 0, B: 1, C: 2, D: 3 };
  var CAPO_MAX = 12;     // [A: a capo is seldom put past the 12th fret]
  var NECK = 24;         // [P: a common 24-fret neck, as frets.js]
  var STRINGS_MIN = 1;
  var STRINGS_MAX = 8;   // [A: room for an 8-string guitar as a custom tuning]
  var SPAN_COST = 4;     // a fret of stretch weighs as much as four frets of moving the hand [A]
  var SKIP_COST = 1000;  // a note left out weighs more than any stretch [A: larger than any span or move on a 24-fret neck]
  // Chords the app names, as semitones over the root, and the name's
  // ending [P: the usual chord symbols of lead sheets].
  var CHORD_KINDS = [
    [[0, 4, 7], ''], [[0, 3, 7], 'm'], [[0, 4, 7, 10], '7'], [[0, 3, 7, 10], 'm7'], [[0, 4, 7, 11], 'maj7'],
    [[0, 7], '5'], [[0, 5, 7], 'sus4'], [[0, 2, 7], 'sus2'], [[0, 3, 6], 'dim'], [[0, 4, 8], 'aug'], [[0, 4, 7, 9], '6'], [[0, 3, 7, 9], 'm6']
  ];

  function tuning(id, instrument, strings) {
    return Object.freeze({ id: id, instrument: instrument, strings: Object.freeze(strings), names: Object.freeze(stringNames(strings)) });
  }
  function tuningById(id) {
    for (var i = 0; i < TAB_TUNINGS.length; i++) if (TAB_TUNINGS[i].id === id) return TAB_TUNINGS[i];
    return null;
  }
  function firstTuning(instrument) {
    return TAB_TUNINGS.filter(function (t) { return t.instrument === instrument; })[0];
  }

  function stringNames(strings) {
    var letters = strings.map(function (m) { return LETTERS[((m % 12) + 12) % 12]; });
    return letters.map(function (l, i) {
      if (i > 0) return l;
      return letters.slice(1).indexOf(l) !== -1 ? l.toLowerCase() : l;
    });
  }

  function isNote(v) { return typeof v === 'number' && Math.floor(v) === v && v >= 0 && v <= 127; }
  function goodStrings(list) {
    return Array.isArray(list) && list.length >= STRINGS_MIN && list.length <= STRINGS_MAX && list.every(isNote);
  }

  // The sound a channel's notes use most, or null.
  function mainSample(song, staffId) {
    var ch = CHANNELS[staffId];
    if (ch === undefined || !song || !Array.isArray(song.positions) || !Array.isArray(song.patterns) || !Array.isArray(song.samples)) return null;
    var count = {};
    var best = null;
    song.positions.forEach(function (pi) {
      var p = song.patterns[pi];
      ((p && App.core.songChips.cellsOfChannel(p, ch)) || []).forEach(function (c) {
        var named = c && typeof c.note === 'number' ? App.core.cellInstrument(song, c) : undefined;
        if (typeof named !== 'number') return;
        count[named] = (count[named] || 0) + 1;
        if (best === null || count[named] > count[best]) best = named;
      });
    });
    return best === null ? null : song.samples[best] || null;
  }
  // True when that sound has noise in any frame.
  function noisyChannel(song, staffId) {
    var smp = mainSample(song, staffId);
    var sample = smp && App.core.instrumentForm.tableLines(smp);
    return !!(sample && Array.isArray(sample.frames) && sample.frames.some(function (f) { return f && f.noise; }));
  }
  // True when that sound is a drum kit's: a drum part, never tab.
  function drumChannel(song, staffId) {
    return !!notation.isDrumSample && notation.isDrumSample(mainSample(song, staffId));
  }

  function tabSetting(song, staff) {
    if (!staff || staff.kind === 'percussion' || staff.id === 'drums' || drumChannel(song, staff.id)) return null;
    var own = song && song.tab && song.tab[staff.id] ? song.tab[staff.id] : null;
    if (!(own && own.instrument) && noisyChannel(song, staff.id)) return null;
    var instrument = own && own.instrument ? own.instrument : staff.clef === 'bass' ? 'bass' : 'guitar';
    if (INSTRUMENTS.indexOf(instrument) === -1) return null;
    var id = own && own.tuning ? own.tuning : firstTuning(instrument).id;
    var strings;
    if (id === 'custom' && own && goodStrings(own.strings)) strings = own.strings.slice();
    else {
      var preset = tuningById(id);
      if (!preset || preset.instrument !== instrument) preset = firstTuning(instrument);
      id = preset.id;
      strings = preset.strings.slice();
    }
    var capo = own && typeof own.capo === 'number' ? Math.max(0, Math.min(CAPO_MAX, Math.floor(own.capo))) : 0;
    var pins = {};
    if (own && own.pins) Object.keys(own.pins).forEach(function (k) { pins[k] = own.pins[k]; });
    return { instrument: instrument, tuning: id, strings: strings, names: stringNames(strings), capo: capo, pins: pins };
  }

  function tabOptions(song, staffId) {
    var own = song && song.tab && song.tab[staffId] ? song.tab[staffId] : {};
    var strum = typeof own.strum === 'number' && own.strum >= STRUM_MIN && own.strum <= STRUM_MAX ? own.strum : STRUM_FRAMES;
    return { show: own.show === 'tab' ? 'tab' : 'both', chords: own.chords === 'power' ? 'power' : 'strum', strum: strum };
  }

  function setTab(song, staffId, change) {
    var c = change || {};
    var tab = song.tab && typeof song.tab === 'object' ? song.tab : {};
    var was = tab[staffId] ? JSON.stringify(tab[staffId]) : null;
    var own = Object.assign({}, tab[staffId] || {});
    if (c.instrument !== undefined) {
      if (c.instrument === 'none') own = { instrument: 'none' };
      else if (INSTRUMENTS.indexOf(c.instrument) !== -1) {
        if (own.instrument !== c.instrument) {
          own = { instrument: c.instrument, tuning: firstTuning(c.instrument).id, capo: typeof own.capo === 'number' ? own.capo : 0 };
        }
      } else return false;
    }
    if (c.tuning !== undefined) {
      var instrument = own.instrument && own.instrument !== 'none' ? own.instrument : 'guitar';
      if (c.tuning === 'custom') {
        if (!goodStrings(c.strings)) return false;
        own.tuning = 'custom';
        own.strings = c.strings.slice();
      } else {
        var preset = tuningById(c.tuning);
        if (!preset || preset.instrument !== instrument) return false;
        own.tuning = preset.id;
        delete own.strings;
      }
      own.instrument = instrument;
    }
    if (c.capo !== undefined) {
      if (typeof c.capo !== 'number' || isNaN(c.capo)) return false;
      own.capo = Math.max(0, Math.min(CAPO_MAX, Math.floor(c.capo)));
    }
    if (c.show !== undefined) {
      if (SHOWS.indexOf(c.show) === -1) return false;
      if (c.show === 'both') delete own.show; else own.show = c.show;
    }
    if (c.chords !== undefined) {
      if (CHORD_WAYS.indexOf(c.chords) === -1) return false;
      if (c.chords === 'strum') delete own.chords; else own.chords = c.chords;
    }
    if (c.strum !== undefined) {
      if (typeof c.strum !== 'number' || Math.floor(c.strum) !== c.strum || c.strum < STRUM_MIN || c.strum > STRUM_MAX) return false;
      if (c.strum === STRUM_FRAMES) delete own.strum; else own.strum = c.strum;
    }
    if (c.shape) {
      var shapes = Object.assign({}, own.shapes || {});
      if (Array.isArray(c.shape.offsets) && c.shape.offsets.length > 1) shapes[c.shape.step] = c.shape.offsets.slice();
      else delete shapes[c.shape.step];
      if (Object.keys(shapes).length) own.shapes = shapes; else delete own.shapes;
    }
    if (c.shapes === null) delete own.shapes;
    if (c.slide) {
      var slides = Object.assign({}, own.slides || {});
      if (c.slide.on) slides[c.slide.step] = 1; else delete slides[c.slide.step];
      if (Object.keys(slides).length) own.slides = slides; else delete own.slides;
    }
    if (c.pin) {
      var pins = Object.assign({}, own.pins || {});
      if (Array.isArray(c.pin.strings) && c.pin.strings.length > 1) pins[c.pin.step] = c.pin.strings.slice();
      else if (c.pin.string === null || c.pin.string === undefined) delete pins[c.pin.step];
      else pins[c.pin.step] = c.pin.string;
      own.pins = pins;
    }
    if (JSON.stringify(own) === was) return false;
    tab[staffId] = own;
    song.tab = tab;
    return true;
  }

  // The open notes with the capo on, and the frets left above it.
  function raised(setting) {
    return setting.strings.map(function (m) { return m + setting.capo; });
  }
  function fretsLeft(setting) { return NECK - setting.capo; }

  function reaches(setting, midi, string) {
    var open = setting.strings[string - 1];
    if (open === undefined) return null;
    var fret = midi - open - setting.capo;
    return fret >= 0 && fret <= fretsLeft(setting) ? fret : null;
  }

  // Moves a note by octaves until some string reaches it: up when it is
  // below the lowest open string, down when it is above the top fret.
  function inReach(setting, midi) {
    var open = raised(setting);
    var low = Math.min.apply(null, open);
    var high = Math.max.apply(null, open) + fretsLeft(setting);
    var shift = 0;
    while (midi + shift < low) shift += 12;
    while (midi + shift > high) shift -= 12;
    return midi + shift < low ? null : shift;
  }

  function chordName(notes, key) {
    var pcs = [];
    notes.forEach(function (m) { var pc = ((m % 12) + 12) % 12; if (pcs.indexOf(pc) === -1) pcs.push(pc); });
    var order = notes.slice().sort(function (a, b) { return a - b; }).map(function (m) { return ((m % 12) + 12) % 12; });
    for (var i = 0; i < order.length; i++) {
      var root = order[i];
      var set = pcs.map(function (pc) { return (pc - root + 12) % 12; }).sort(function (a, b) { return a - b; });
      for (var k = 0; k < CHORD_KINDS.length; k++) {
        if (JSON.stringify(CHORD_KINDS[k][0]) !== JSON.stringify(set)) continue;
        // The root spelt by the key, as the notes are (C# or Db).
        var letter = LETTERS[root];
        if (key && notation.spellPitch) {
          var sp = notation.spellPitch(60 + root, key.fifths || 0, key.mode);
          letter = sp.step + (sp.alter > 0 ? new Array(sp.alter + 1).join('#') : new Array(-sp.alter + 1).join('b'));
        }
        return letter + CHORD_KINDS[k][1];
      }
    }
    return null;
  }

  function chordFrets(notes, setting, hand, pins) {
    var open = raised(setting);
    var top = fretsLeft(setting);
    var at = hand > 0 ? hand : 0;
    var fretOf = function (midi, string) {
      var f = midi - open[string - 1];
      return string >= 1 && string <= open.length && f >= 0 && f <= top ? f : null;
    };
    if (Array.isArray(pins) && pins.length === notes.length) {
      var seen = {};
      var kept = notes.map(function (m, i) {
        var f = fretOf(m, pins[i]);
        if (f === null || seen[pins[i]]) return null;
        seen[pins[i]] = true;
        return { midi: m, string: pins[i], fret: f };
      });
      if (kept.every(Boolean)) return kept;
    }
    var best = null;
    var chosen = [];
    function cost() {
      var fretted = chosen.filter(function (c) { return c && c.fret > 0; }).map(function (c) { return c.fret; });
      var skipped = chosen.filter(function (c) { return !c; }).length;
      var low = fretted.length ? Math.min.apply(null, fretted) : at;
      var span = fretted.length ? Math.max.apply(null, fretted) - low : 0;
      return skipped * SKIP_COST + span * SPAN_COST + Math.abs(low - at);
    }
    // Note i goes on a string numbered below `below` (higher strings for higher notes), or is left out.
    function place(i, below) {
      if (i === notes.length) {
        var c = cost();
        if (!best || c < best.cost) best = { cost: c, list: chosen.slice() };
        return;
      }
      for (var str = below - 1; str >= 1; str--) {
        var f = fretOf(notes[i], str);
        if (f === null) continue;
        chosen.push({ midi: notes[i], string: str, fret: f });
        place(i + 1, str);
        chosen.pop();
      }
      chosen.push(null);
      place(i + 1, below);
      chosen.pop();
    }
    place(0, open.length + 1);
    return best.list.map(function (c, i) { return c || { midi: notes[i], string: null, fret: null }; });
  }

  function tabFrets(staff, setting, rowsPerBar, chords, key, slides) {
    var list = [];
    var shapes = chords || {};
    var sliding = slides || {};
    staff.measures.forEach(function (m, mi) {
      var v = m.voices && m.voices[0];
      if (!v) return;
      v.events.forEach(function (e) {
        if (e.kind !== 'note' || !e.notes || !e.notes.length || e.notes[0].drum) return;
        var step = mi * rowsPerBar + e.row;
        var notes = [];
        e.notes.forEach(function (p) { if (notes.indexOf(p.midi) === -1) notes.push(p.midi); });
        notes.sort(function (a, b) { return a - b; });
        if (notes.length === 1 && Array.isArray(shapes[step]) && shapes[step].length > 1) {
          notes = shapes[step].map(function (o) { return notes[0] + o; });
        }
        var midi = notes[notes.length - 1];
        list.push({ measure: mi, row: e.row, rows: e.rows, step: step, midi: midi, notes: notes, tied: !!e.tieFromPrevious });
      });
    });
    var open = raised(setting);
    var played = [];      // the notes given a fret of their own, in order
    var pinned = {};
    list.forEach(function (x) {
      x.shift = 0;
      x.pinned = false;
      if (x.tied && played.length) return;
      x.tied = false;
      var shift = inReach(setting, x.midi);
      x.shift = shift === null ? 0 : shift;
      var pin = setting.pins[x.step];
      if (Array.isArray(pin)) pin = pin[pin.length - 1];
      if (pin && reaches(setting, x.midi + x.shift, pin) !== null) {
        pinned[played.length] = { string: pin, fret: reaches(setting, x.midi + x.shift, pin) };
        x.pinned = true;
      }
      played.push(x);
    });
    var frets = notation.assignFrets(played.map(function (x) { return x.midi + x.shift; }), open, { maxFret: fretsLeft(setting), pinned: pinned });
    played.forEach(function (x, i) {
      var f = frets[i];
      x.string = f ? f.string : null;
      x.fret = f ? f.fret : null;
      x.chord = null;
      x.name = null;
      if (x.notes.length < 2) return;
      var pins = Array.isArray(setting.pins[x.step]) ? setting.pins[x.step] : null;
      x.chord = chordFrets(x.notes.map(function (m) { return m + x.shift; }), setting, x.fret, pins).map(function (c, k) {
        return { midi: x.notes[k], string: c.string, fret: c.fret };
      });
      x.name = chordName(x.notes, key);
      var placed = x.chord.filter(function (c) { return c.string !== null; });
      if (placed.length) {
        x.string = placed[placed.length - 1].string;
        x.fret = placed[placed.length - 1].fret;
      }
    });
    var last = null;
    list.forEach(function (x) {
      if (x.tied && last) { x.string = last.string; x.fret = last.fret; x.shift = last.shift; x.chord = last.chord; x.name = last.name; }
      else last = x;
    });
    return list.map(function (x) {
      return {
        measure: x.measure, row: x.row, rows: x.rows, step: x.step, midi: x.midi, string: x.string, fret: x.fret, shift: x.shift, tied: x.tied, pinned: x.pinned,
        chord: x.chord || null, name: x.name || null, slide: !x.tied && !!sliding[x.step]
      };
    });
  }

  function tabOutOfRange(frets) {
    return frets.filter(function (x) { return x.shift !== 0 && !x.tied; }).map(function (x) {
      return { step: x.step, measure: x.measure, midi: x.midi, shift: x.shift };
    });
  }

  function tabChoices(midi, setting) {
    var out = [];
    setting.strings.forEach(function (open, i) {
      var fret = reaches(setting, midi, i + 1);
      if (fret !== null) out.push({ string: i + 1, fret: fret });
    });
    return out;
  }

  function fretNote(setting, string, fret) {
    var open = setting.strings[string - 1];
    if (open === undefined || typeof fret !== 'number' || fret < 0 || fret > fretsLeft(setting)) return null;
    return open + setting.capo + fret;
  }

  function joinFret(first, second, maxFret) {
    if (first < 1) return null;
    var both = first * 10 + second;
    return both <= (maxFret > 0 ? maxFret : NECK) ? both : null;
  }

  notation.TAB_TUNINGS = TAB_TUNINGS;
  notation.CAPO_MAX = CAPO_MAX;
  notation.STRUM_FRAMES = STRUM_FRAMES;
  notation.STRUM_MIN = STRUM_MIN;
  notation.STRUM_MAX = STRUM_MAX;
  notation.stringNames = stringNames;
  notation.tabSetting = tabSetting;
  notation.noisyChannel = noisyChannel;
  notation.setTab = setTab;
  notation.tabOptions = tabOptions;
  notation.chordFrets = chordFrets;
  notation.chordName = chordName;
  notation.tabFrets = tabFrets;
  notation.tabOutOfRange = tabOutOfRange;
  notation.tabChoices = tabChoices;
  notation.fretNote = fretNote;
  notation.joinFret = joinFret;
})();
