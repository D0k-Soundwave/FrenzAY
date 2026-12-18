// SPDX-License-Identifier: GPL-3.0-or-later
// MusicXML (NOT-010, roadmap M4.10): our own reader and writer of scores in
// the published MusicXML 4.0 layout, partwise, as text (.musicxml) or in a
// zip archive (.mxl, our own zip reader in zip.js). The XML is read by the
// browser's DOMParser (a small XML reader stands in for it in the tests);
// no document type is fetched. Pure: no page. Loaded on first use (the
// musicxml group).
//
//   App.formats.isMusicXML(bytes) -> true for a zip archive or for text
//     holding a score-partwise or score-timewise root
//   App.formats.readMusicXML(bytes) -> { ok: true, title, author, key,
//     streams, ppq, notes, tempos, meters, programs, names, bassy, roles,
//     warnings } (notes in the MIDI reader's form, so the same conversion
//     fits them: a stream is one staff of one part, its channel the
//     stream's place, 9 for a drum part's staff)
//     or { ok: false, id }: musicxml.refuse.not-musicxml, .broken (the XML
//     is not well formed), .timewise (scores written measure by measure,
//     which are not read), .mxl-broken (the archive cannot be read or holds
//     no score)
//   App.formats.importMusicXML(bytes, { machine, title }) ->
//     { ok: true, song, report: { notes: [{ id, values }], parts } } or
//     { ok: false, id, values } (the refusals, musicxml.refuse.no-notes,
//     musicxml.refuse.damaged for a number no score can hold, and
//     song.refuse.too-long); importMusicXmlSteps(bytes, options) the same
//     in steps (a yielded string is the whole percent done)
//     parts: { tune, chords, bass, drums }: [{ name, staff }] of the file's
//     parts in each (staff null for a part of one staff)
//   App.formats.writeMusicXML(song, { software }) -> { text, notes: [{ id,
//     values }] }; software: the encoding line (the identity file's name
//     and the version, unless given)
//   App.formats.exportMusicXML(song, { packed, software }) -> { bytes, notes }: the
//     text as UTF-8, or packed as an .mxl archive
//
// Import, by our own rules (the four parts as MIDI import makes them,
// src/conversion/midi-song.js, with its range fitting, balance and report):
// - Each staff of each part is a stream. A part whose clef is percussion,
//   or whose notes are unpitched, or which plays on MIDI channel 10, is the
//   Drums: each note becomes the kit drum its instrument names (our own
//   files name the drum), else the drum of its General MIDI key, else the
//   drum written on that line or space.
// - A part named as one of the four (Tune, Melody, Chords, Bass, Drums,
//   in any case, or the part's name as the app shows it) goes to that part. Otherwise a staff in the bass clef, or a
//   part named for a bass instrument, counts as a bass program.
// - Ties join notes; grace and cue notes are left out; the written pitch is
//   moved by the part's transposition to the pitch heard. A tempo is the
//   sound element's (quarter notes a minute), else the metronome mark's.
//   The key and time signature are the first part's first. Repeats are
//   played once, as written. A first measure shorter than its bar is a
//   pickup: rests are added before it so the bar lines fall where the
//   score has them (the report's pickup line gives its steps).
//
// Export: a Simple song as one part per staff, Tune, Chords, Bass and
// Drums (those with notes; the Tune when none has; each named as the app
// shows it, from the string table, and each drum by its kit's name), with the tempo at its
// first step and at each tempo change (quarter notes a minute, two decimal
// places), the key, the time signature and the notes, played once through
// in the order of the blocks. Clefs as the score draws them: the Tune
// treble, the Drums percussion, any other part bass when its notes sound
// below middle C for more than half the time they sound. A note crossing a bar is tied across it; a
// length no single note value gives is written as tied notes. Drums are
// unpitched, each drum its own instrument with its General MIDI key, a
// hit as long as the gap to the next, or to the bar line. A block of cells is written as rests.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};
  var core = App.core;

  var DRUM_CHANNEL = 9;
  var MIDDLE_C = 60;   // [P: scientific pitch notation, C4; the line between the treble and bass staves]
  var VELOCITY = 90;   // MusicXML's dynamics are a percentage of this [P: MusicXML 4.0, the dynamics attribute]
  var STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var PART_IDS = { tune: 'tune', melody: 'tune', chords: 'chords', bass: 'bass', drums: 'drums' };
  // A part named as one of the four: in English, or as the app shows the
  // parts now (the string table), so a score we wrote in another language
  // reads back into the same parts.
  function roleOf(name) {
    var n = String(name || '').trim().toLowerCase();
    if (has(PART_IDS, n)) return PART_IDS[n];
    var ui = App.ui;
    if (!n || !ui || !ui.hasString) return null;
    for (var i = 0; i < PART_ORDER.length; i++) {
      var id = 'part.' + PART_ORDER[i];
      if (ui.hasString(id) && ui.t(id, null, 'pro').trim().toLowerCase() === n) return PART_ORDER[i];
    }
    return null;
  }
  var BASSY = /\b(bass|basses|tuba|contrabass|double bass|cello|violoncello|bassoon)\b/i;
  var NOT_BASSY = /\bbass drum\b/i;
  // Each kit drum written: its General MIDI key [P: General MIDI level 1
  // percussion key map], the line or space it is written on, and the head.
  var DRUM_WRITE = {
    kick: [36, 'F', 4, null], snare: [38, 'C', 5, null], hat: [42, 'G', 5, 'x'], clap: [39, 'D', 5, 'x'],
    crash: [49, 'A', 5, 'x'], openHat: [46, 'G', 5, 'circle-x'], ride: [51, 'F', 5, 'x'], highTom: [50, 'E', 5, null],
    lowTom: [45, 'A', 4, null], rim: [37, 'C', 5, 'x'], noiseSnare: [40, 'C', 5, null], zapTom: [47, 'D', 5, null],
    riser: [55, 'B', 5, 'x'], metal: [53, 'F', 5, 'diamond'],
    // [A: the Vinyl crackle as maracas, on the hat's space with a diamond head]
    crackle: [70, 'G', 5, 'diamond']
  };
  // Where a drum is written, for a note with no instrument to say (common
  // drum-set notation): its General MIDI key.
  var DRUM_PLACES = { F4: 36, E4: 36, C5: 38, G5: 42, A5: 49, F5: 51, E5: 50, D5: 47, A4: 45, B4: 45, D4: 36 };

  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  // ---- XML ---------------------------------------------------------------------

  // The text of a file: UTF-16 by its byte order mark, else UTF-8.
  function textOf(b) {
    var enc = 'utf-8';
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) enc = 'utf-16le';
    else if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) enc = 'utf-16be';
    var s = new TextDecoder(enc).decode(b);
    return s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s;
  }

  // The document as plain nodes: { name, attrs, kids, text }.
  function tree(node) {
    var out = { name: node.localName || node.nodeName, attrs: {}, kids: [], text: '' };
    var a = node.attributes || [];
    for (var i = 0; i < a.length; i++) {
      var at = a[i] || a.item(i);
      out.attrs[at.localName || at.name] = at.value;
    }
    var c = node.childNodes || [];
    for (i = 0; i < c.length; i++) {
      var k = c[i];
      if (k.nodeType === 1) out.kids.push(tree(k));
      else if (k.nodeType === 3 || k.nodeType === 4) out.text += k.nodeValue;
    }
    return out;
  }

  function parseXML(text) {
    var Parser = window.DOMParser;
    if (!Parser) throw new Error('no XML reader');
    var doc = new Parser().parseFromString(text, 'application/xml');
    var root = doc && doc.documentElement;
    if (!root) return null;
    var t = tree(root);
    // A document that is not well formed: Firefox gives a parsererror root,
    // Chrome and Edge a parsererror element inside it.
    if (t.name === 'parsererror' || t.kids.some(function (k) { return k.name === 'parsererror'; })) return null;
    return t;
  }

  var kid = function (n, name) {
    if (!n) return null;
    for (var i = 0; i < n.kids.length; i++) if (n.kids[i].name === name) return n.kids[i];
    return null;
  };
  var kids = function (n, name) { return n ? n.kids.filter(function (k) { return k.name === name; }) : []; };
  var textIn = function (n, name) { var k = kid(n, name); return k ? k.text.trim() : ''; };
  var numIn = function (n, name) { var v = parseFloat(textIn(n, name)); return isFinite(v) ? v : null; };

  // ---- reading -----------------------------------------------------------------

  function isMusicXML(b) {
    if (!b || b.length < 4) return false;
    if (formats.isZip && formats.isZip(b)) return true;
    var head = textOf(b.subarray(0, Math.min(b.length, 4096)));
    return /<score-(partwise|timewise)[\s>]/.test(head);
  }

  // The score's text: as it is, or from inside an .mxl archive.
  function scoreText(b) {
    if (!(formats.isZip && formats.isZip(b))) return { text: textOf(b) };
    var zip = formats.readZip(b);
    if (!zip.ok) return { id: 'musicxml.refuse.mxl-broken' };
    var byName = {};
    zip.entries.forEach(function (e) { byName[e.name] = e.bytes; });
    var path = null;
    if (byName['META-INF/container.xml']) {
      var c = parseXML(textOf(byName['META-INF/container.xml']));
      var files = c ? kids(kid(c, 'rootfiles'), 'rootfile') : [];
      for (var i = 0; i < files.length && !path; i++) {
        var type = files[i].attrs['media-type'];
        if (!type || type === 'application/vnd.recordare.musicxml+xml') path = files[i].attrs['full-path'];
      }
    }
    if (!path) {
      var first = zip.entries.filter(function (e) { return !/^META-INF\//.test(e.name) && /\.(musicxml|xml)$/i.test(e.name); })[0];
      path = first ? first.name : null;
    }
    if (!path || !byName[path]) return { id: 'musicxml.refuse.mxl-broken' };
    return { text: textOf(byName[path]) };
  }

  var gcd = function (a, b) { while (b) { var t = a % b; a = b; b = t; } return a; };

  function readMusicXML(bytes) {
    if (!isMusicXML(bytes)) return { ok: false, id: 'musicxml.refuse.not-musicxml' };
    var got = scoreText(bytes);
    if (got.id) return { ok: false, id: got.id };
    var root = parseXML(got.text);
    if (!root) return { ok: false, id: 'musicxml.refuse.broken' };
    if (root.name === 'score-timewise') return { ok: false, id: 'musicxml.refuse.timewise' };
    if (root.name !== 'score-partwise') return { ok: false, id: 'musicxml.refuse.not-musicxml' };

    var title = textIn(kid(root, 'work'), 'work-title') || textIn(root, 'movement-title');
    var author = '';
    kids(kid(root, 'identification'), 'creator').forEach(function (c) { if (!author && c.attrs.type === 'composer') author = c.text.trim(); });

    // The part list: names, instruments, MIDI channels and programs.
    var info = {};
    kids(kid(root, 'part-list'), 'score-part').forEach(function (sp) {
      var p = info[sp.attrs.id] = { name: textIn(sp, 'part-name'), instruments: {}, channel: null, program: null, drums: false };
      kids(sp, 'score-instrument').forEach(function (si) { p.instruments[si.attrs.id] = { name: textIn(si, 'instrument-name'), key: null }; });
      kids(sp, 'midi-instrument').forEach(function (mi) {
        var ch = numIn(mi, 'midi-channel');
        var prog = numIn(mi, 'midi-program');
        var key = numIn(mi, 'midi-unpitched');
        if (ch !== null && p.channel === null) p.channel = ch;
        if (prog !== null && p.program === null) p.program = prog - 1;
        if (key !== null && p.instruments[mi.attrs.id]) p.instruments[mi.attrs.id].key = key - 1;
      });
      if (p.channel === 10) p.drums = true;
    });

    var parts = kids(root, 'part');
    // One tick count for every part: the least that all their divisions go
    // into, four steps a quarter included.
    var ppq = 4;
    parts.forEach(function (part) {
      kids(part, 'measure').forEach(function (m) {
        kids(m, 'attributes').forEach(function (a) {
          var d = Math.round(numIn(a, 'divisions') || 0);
          if (d > 0 && ppq * d / gcd(ppq, d) <= 1 << 24) ppq = ppq * d / gcd(ppq, d);
        });
      });
    });

    var out = { ok: true, title: title, author: author, key: null, streams: [], ppq: ppq, notes: [], tempos: [], meters: [], programs: [], names: [title], bassy: [], roles: {}, warnings: [] };
    var count = { grace: 0, cue: 0, repeats: 0 };
    // A number no score can hold (a pitch outside MIDI's 0 to 127, a
    // duration below 0 or past what a double counts in steps, a backup to
    // before the score's start) is damage: the score is refused.
    var damaged = false;
    var length = function (x) {
      var d = (numIn(x, 'duration') || 0) * unit;
      if (!(d >= 0) || !isFinite(d) || d > Number.MAX_SAFE_INTEGER) { damaged = true; return 0; }
      return d;
    };
    var unit = 1;
    var nextChannel = 0;
    var tempoAt = {};
    var firstLength = 0;     // the first measure's length, the longest of any part's

    parts.forEach(function (part, partIndex) {
      var p = info[part.attrs.id] || { name: '', instruments: {}, channel: null, program: null, drums: false };
      var measures = kids(part, 'measure');
      // A drum part: by its clef, its notes or its channel.
      var drums = p.drums || measures.some(function (m) {
        return kids(m, 'note').some(function (n) { return !!kid(n, 'unpitched'); }) ||
          kids(m, 'attributes').some(function (a) { return kids(a, 'clef').some(function (c) { return textIn(c, 'sign') === 'percussion'; }); });
      });
      var role = roleOf(p.name);
      var streams = {};
      var staffCount = 1;
      var clefs = {};
      var stream = function (staff) {
        if (streams[staff]) return streams[staff];
        var ch = drums ? DRUM_CHANNEL : nextChannel++;
        if (!drums && ch === DRUM_CHANNEL) ch = nextChannel++;
        var s = streams[staff] = { channel: ch, part: partIndex, name: p.name, staff: staff };
        out.streams.push(s);
        if (!drums && p.program !== null) out.programs.push({ tick: 0, channel: ch, program: p.program });
        if (role && !drums) out.roles[ch] = role;
        return s;
      };
      var divisions = 1;
      var transpose = 0;
      var velocity = VELOCITY;
      var start = 0;           // the measure's start, in ticks
      var open = {};           // staff + voice + pitch -> a tied note waiting for its end
      var lastStart = 0;
      measures.forEach(function (m, mi) {
        var at = start;
        var far = start;
        unit = ppq / divisions;
        m.kids.forEach(function (x) {
          if (damaged) return;
          if (x.name === 'attributes') {
            var d = numIn(x, 'divisions');
            if (d) { divisions = d; unit = ppq / divisions; }
            var st = numIn(x, 'staves');
            if (st) staffCount = st;
            var k = kid(x, 'key');
            if (k && !out.key && !drums && kid(k, 'fifths')) {
              var mode = textIn(k, 'mode');
              out.key = { fifths: Math.max(-7, Math.min(7, Math.round(numIn(k, 'fifths')))), mode: mode === 'minor' ? 'minor' : 'major' };
            }
            var t = kid(x, 'time');
            if (t && partIndex === 0 && kid(t, 'beats')) {
              var beats = parseInt(textIn(t, 'beats'), 10);
              var beatType = parseInt(textIn(t, 'beat-type'), 10);
              if (beats > 0 && beatType > 0) out.meters.push({ tick: Math.round(at), beats: beats, unit: beatType });
            }
            kids(x, 'clef').forEach(function (c) { clefs[c.attrs.number || '1'] = textIn(c, 'sign'); });
            var tr = kid(x, 'transpose');
            if (tr) transpose = (numIn(tr, 'chromatic') || 0) + 12 * (numIn(tr, 'octave-change') || 0);
          } else if (x.name === 'backup') {
            at -= length(x);
            if (at < 0) damaged = true;
          } else if (x.name === 'forward') {
            at += length(x);
            far = Math.max(far, at);
          } else if (x.name === 'direction' || x.name === 'sound') {
            var sound = x.name === 'sound' ? x : kid(x, 'sound');
            var bpm = sound && sound.attrs.tempo !== undefined ? parseFloat(sound.attrs.tempo) : null;
            if (sound && sound.attrs.dynamics !== undefined && isFinite(parseFloat(sound.attrs.dynamics))) velocity = VELOCITY * parseFloat(sound.attrs.dynamics) / 100;
            if (bpm === null && x.name === 'direction') {
              kids(x, 'direction-type').forEach(function (dt) {
                var mm = kid(dt, 'metronome');
                if (!mm || bpm !== null) return;
                var per = numIn(mm, 'per-minute');
                var quarters = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 }[textIn(mm, 'beat-unit')];
                if (per && quarters) bpm = per * quarters * (kid(mm, 'beat-unit-dot') ? 1.5 : 1);
              });
            }
            if (bpm > 0) {
              var tick = Math.round(at);
              if (!has(tempoAt, tick)) { tempoAt[tick] = true; out.tempos.push({ tick: tick, usPerBeat: Math.round(60e6 / bpm) }); }
            }
          } else if (x.name === 'barline') {
            if (kid(x, 'repeat')) count.repeats++;
          } else if (x.name === 'note') {
            var chord = !!kid(x, 'chord');
            var dur = length(x);
            if (kid(x, 'grace')) { count.grace++; return; }
            var noteStart = chord ? lastStart : at;
            if (!chord) { lastStart = at; at += dur; far = Math.max(far, at); }
            if (kid(x, 'cue')) { count.cue++; return; }
            if (kid(x, 'rest')) return;
            var staff = Math.round(numIn(x, 'staff') || 1);
            var s = stream(staff);
            var note = null;
            var drum;
            var pitch = kid(x, 'pitch');
            var unpitched = kid(x, 'unpitched');
            var inst = kid(x, 'instrument');
            if (drums) {
              var ins = inst ? p.instruments[inst.attrs.id] : null;
              if (!ins) { var ids = Object.keys(p.instruments); if (ids.length === 1) ins = p.instruments[ids[0]]; }
              var own = inst ? /-([A-Za-z]+)$/.exec(inst.attrs.id) : null;
              if (own && core.PART_DRUMS.indexOf(own[1]) !== -1) drum = own[1];
              if (ins && ins.key !== null) note = ins.key;
              else if (unpitched || pitch) {
                var place = unpitched ? textIn(unpitched, 'display-step') + textIn(unpitched, 'display-octave') : textIn(pitch, 'step') + textIn(pitch, 'octave');
                note = has(DRUM_PLACES, place) ? DRUM_PLACES[place] : 0;
              }
              if (note === null) note = 0;
            } else {
              if (!pitch) return;
              var step = textIn(pitch, 'step');
              if (!has(STEPS, step)) return;
              note = 12 * ((numIn(pitch, 'octave') || 0) + 1) + STEPS[step] + Math.round(numIn(pitch, 'alter') || 0) + transpose;
              if (!(note >= 0 && note <= 127)) { damaged = true; return; }
            }
            var vel = x.attrs.dynamics !== undefined && isFinite(parseFloat(x.attrs.dynamics)) ? VELOCITY * parseFloat(x.attrs.dynamics) / 100 : velocity;
            vel = Math.max(1, Math.min(127, Math.round(vel)));
            var ties = kids(x, 'tie').map(function (t) { return t.attrs.type; });
            kids(x, 'notations').forEach(function (nt) { kids(nt, 'tied').forEach(function (t) { if (ties.indexOf(t.attrs.type) === -1) ties.push(t.attrs.type); }); });
            var key = staff + ' ' + (textIn(x, 'voice') || '1') + ' ' + note;
            var held = ties.indexOf('stop') !== -1 && open[key];
            if (held && Math.abs(held.tick + held.length - noteStart) < 1) {
              held.length += dur;
            } else {
              held = { tick: Math.round(noteStart), length: dur, note: note, velocity: vel, channel: s.channel, track: partIndex };
              if (drum) held.drum = drum;
              out.notes.push(held);
            }
            if (ties.indexOf('start') !== -1) open[key] = held; else delete open[key];
          }
        });
        start = Math.max(far, at);
        if (mi === 0) firstLength = Math.max(firstLength, start);
      });
      Object.keys(streams).forEach(function (st) {
        var s = streams[st];
        if (staffCount < 2) s.staff = null;
        var clef = clefs[st] || clefs['1'];
        if (!drums && (clef === 'F' || (BASSY.test(p.name) && !NOT_BASSY.test(p.name)))) out.bassy.push(s.channel);
      });
    });
    // A pickup: a first measure shorter than its bar. Rests are added
    // before it so the bar lines fall where the score has them; the
    // tempo and time signature at the start stay there.
    if (damaged) return { ok: false, id: 'musicxml.refuse.damaged' };
    var meter = out.meters.length && out.meters[0].tick === 0 ? out.meters[0] : { beats: 4, unit: 4 };
    var barLength = meter.beats * ppq * 4 / meter.unit;
    if (firstLength > 0 && barLength - firstLength >= 1) {
      var shift = Math.round(barLength - firstLength);
      out.notes.forEach(function (n) { n.tick += shift; });
      out.tempos.concat(out.meters).forEach(function (x) { if (x.tick > 0) x.tick += shift; });
      out.warnings.push({ id: 'pickup', values: { n: Math.round(firstLength * 4 / ppq) } });
    }
    out.notes.forEach(function (n) { n.length = Math.max(1, Math.round(n.length)); });
    out.notes.sort(function (a, b) { return a.tick - b.tick || a.track - b.track || a.channel - b.channel || a.note - b.note; });
    out.tempos.sort(function (a, b) { return a.tick - b.tick; });
    out.end = out.notes.reduce(function (e, n) { return Math.max(e, n.tick + n.length); }, 0);
    if (count.grace) out.warnings.push({ id: 'grace', values: { n: count.grace } });
    if (count.cue) out.warnings.push({ id: 'cue', values: { n: count.cue } });
    if (count.repeats) out.warnings.push({ id: 'repeats', values: { n: count.repeats } });
    return out;
  }

  // importMusicXmlSteps: the same in steps (a yielded string is the whole
  // percent done, as text), paced as MIDI import is.
  function importMusicXML(bytes, options) { return core.runSteps(importMusicXmlSteps(bytes, options)); }
  function* importMusicXmlSteps(bytes, options) {
    var o = options || {};
    yield '0';
    var read = readMusicXML(bytes);
    if (!read.ok) return read;
    if (!read.notes.length) return { ok: false, id: 'musicxml.refuse.no-notes' };
    yield '30';
    var made = yield* App.conversion.sharedSteps(App.conversion.songFromNotesSteps(read, { machine: o.machine, title: o.title || read.title, key: read.key }), 30, 99);
    if (!made.ok) return made;
    if (read.author && !made.song.author) made.song.author = read.author;
    var parts = {};
    Object.keys(made.report.parts).forEach(function (k) {
      var seen = {};
      parts[k] = [];
      made.report.parts[k].forEach(function (ch) {
        read.streams.forEach(function (s) {
          var id = s.part + ' ' + s.staff;
          if (s.channel === ch && !seen[id]) { seen[id] = true; parts[k].push({ name: s.name, staff: s.staff }); }
        });
      });
    });
    return { ok: true, song: made.song, report: { notes: made.report.notes, parts: parts } };
  }

  // ---- writing -----------------------------------------------------------------

  var esc = function (s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  };
  var SHARPS = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
  var FLATS = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
  // Note values in quarters, longest first, dotted after plain.
  var VALUES = [[4, 'whole', 0], [3, 'half', 1], [2, 'half', 0], [1.5, 'quarter', 1], [1, 'quarter', 0], [0.75, 'eighth', 1], [0.5, 'eighth', 0],
    [0.375, '16th', 1], [0.25, '16th', 0], [0.1875, '32nd', 1], [0.125, '32nd', 0], [0.0625, '64th', 0]];
  // The note values from the longest, for a roll's quick notes.
  var TYPES = ['whole', 'half', 'quarter', 'eighth', '16th', '32nd', '64th', '128th', '256th'];
  var PART_ORDER = ['tune', 'chords', 'bass', 'drums'];
  var PART_NAMES = { tune: 'Tune', chords: 'Chords', bass: 'Bass', drums: 'Drums' };
  // A part's name as the app shows it (the string table, Pro view's
  // words), else the English one.
  function partName(k) {
    var ui = App.ui;
    return ui && ui.hasString && ui.hasString('part.' + k) ? ui.t('part.' + k, null, 'pro') : PART_NAMES[k];
  }

  // A length in steps as note values that add up to it: [{ steps, type, dot }].
  // A length no value gives is written as one note without a type.
  function pieces(steps, stepsAQuarter) {
    var out = [];
    var left = steps;
    while (left > 0) {
      var found = null;
      for (var i = 0; i < VALUES.length && !found; i++) {
        var s = VALUES[i][0] * stepsAQuarter;
        if (s <= left + 1e-9 && Math.abs(s - Math.round(s)) < 1e-9 && s >= 1) found = { steps: Math.round(s), type: VALUES[i][1], dot: VALUES[i][2] };
      }
      if (!found) found = { steps: left, type: null, dot: 0 };
      out.push(found);
      left -= found.steps;
    }
    return out;
  }

  function writeMusicXML(song, options) {
    var opts = options || {};
    var notes = [];
    var rpb = song.rowsPerBeat > 0 ? song.rowsPerBeat : 4;
    var ts = song.timeSignature || { beats: 4, unit: 4 };
    var bar = ts.beats * rpb;
    // A step in quarters is 4 / (unit x rows a beat); divisions to the
    // quarter and to the step, both whole.
    var g = gcd(ts.unit * rpb, 4);
    var divisions = ts.unit * rpb / g;
    var stepDiv = 4 / g;
    var stepsAQuarter = ts.unit * rpb / 4;
    var rate = core.rateOf(song);

    // The song once through: each part's notes on one line of steps, and
    // the speed at each step that changes it.
    var line = { tune: [], chords: [], bass: [], drums: [] };
    var tempos = [];
    var total = 0;
    var cells = 0;
    var speed = core.songPace(song);
    song.positions.forEach(function (pi) {
      var p = song.patterns[pi];
      // The tempo in force (its frames a step on average: a tempo played
      // true alternates two speeds, EDT-020), marked where it changes.
      var paced = core.blockPace(song, pi, speed);
      paced.means.forEach(function (sp, row) {
        if (!tempos.length || tempos[tempos.length - 1].speed !== sp) tempos.push({ step: total + row, speed: sp, bpm: paced.bpms[row] });
      });
      speed = paced.end;
      var partsHere = p.parts && core.hasPartNotes && core.hasPartNotes(p);
      if (!partsHere && core.songChips.someCells(p, function (c) { return c.some(function (cell) { return cell && typeof cell.note === 'number'; }); })) cells++;
      if (partsHere) {
        PART_ORDER.forEach(function (k) {
          (p.parts[k] || []).forEach(function (n) {
            if (k === 'drums') line.drums.push({ step: total + n.row, drum: n.drum, level: n.level, roll: n.roll || 0 });
            else line[k].push({ step: total + n.row, length: n.length, note: n.note });
          });
        });
      }
      total += p.rows;
    });
    if (cells) notes.push({ id: 'cells-as-rests', values: { n: cells } });
    // Drum rolls (7 December 2026): a roll's quick hits are written as notes inside
    // the step, so the divisions are made fine enough to hold each roll
    // count used (2, 3, 4: at most 12 to the step); a song with no roll
    // is written as before.
    var fine = 1;
    line.drums.forEach(function (h) { if (h.roll > 1) fine = fine * h.roll / gcd(fine, h.roll); });
    divisions *= fine;
    stepDiv *= fine;
    var measures = Math.max(1, Math.ceil(total / bar));
    var used = PART_ORDER.filter(function (k) { return line[k].length; });
    if (!used.length) used = ['tune'];
    var key = song.key || { fifths: 0, mode: 'major' };
    var spell = key.fifths < 0 ? FLATS : SHARPS;

    // A drum's name as the drum grid shows it: the name of the song's
    // kit's drum that plays it, else the drum's id.
    var kit = core.kitOf && App.presets && App.presets.kits ? core.kitOf(song) : null;
    var drumName = function (d) {
      if (!kit) return d;
      var id = core.resolveDrum ? core.resolveDrum(kit, d) : d;
      var found = kit.drums.filter(function (x) { return x.id === id; })[0];
      return found && found.name ? found.name : d;
    };

    var x = [];
    var w = function (s) { x.push(s); };
    w('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
    w('<score-partwise version="4.0">');
    if (song.title) w('  <work><work-title>' + esc(song.title) + '</work-title></work>');
    var software = typeof opts.software === 'string' ? opts.software
      : App.identity && App.identity.name ? App.identity.name + (App.version ? ' ' + App.version : '') : '';
    if (song.author || software) {
      w('  <identification>');
      if (song.author) w('    <creator type="composer">' + esc(song.author) + '</creator>');
      if (software) w('    <encoding><software>' + esc(software) + '</software></encoding>');
      w('  </identification>');
    }
    w('  <part-list>');
    used.forEach(function (k, i) {
      var id = 'P' + (i + 1);
      w('    <score-part id="' + id + '">');
      w('      <part-name>' + esc(partName(k)) + '</part-name>');
      if (k === 'drums') {
        var drumsUsed = [];
        line.drums.forEach(function (h) { if (drumsUsed.indexOf(h.drum) === -1) drumsUsed.push(h.drum); });
        drumsUsed.sort(function (a, b) { return core.PART_DRUMS.indexOf(a) - core.PART_DRUMS.indexOf(b); });
        drumsUsed.forEach(function (d) { w('      <score-instrument id="' + id + '-' + d + '"><instrument-name>' + esc(drumName(d)) + '</instrument-name></score-instrument>'); });
        drumsUsed.forEach(function (d) { w('      <midi-instrument id="' + id + '-' + d + '"><midi-channel>10</midi-channel><midi-unpitched>' + (DRUM_WRITE[d][0] + 1) + '</midi-unpitched></midi-instrument>'); });
      } else {
        w('      <score-instrument id="' + id + '-I1"><instrument-name>' + esc(partName(k)) + '</instrument-name></score-instrument>');
        w('      <midi-instrument id="' + id + '-I1"><midi-channel>' + (i + 1) + '</midi-channel></midi-instrument>');
      }
      w('    </score-part>');
    });
    w('  </part-list>');

    var bpmOf = function (sp) { return Math.round(rate * 60 / (sp * stepsAQuarter) * 100) / 100; };
    var level = { 1: 40, 3: 120 };

    used.forEach(function (k, i) {
      var id = 'P' + (i + 1);
      var list = line[k];
      // The score's clef rule (src/notation/score.js): the Tune treble, the
      // Drums percussion, any other part bass when its notes sound below
      // middle C for more than half the time they sound.
      var low = 0, sounding = 0;
      list.forEach(function (n) { sounding += n.length || 0; if (n.note < MIDDLE_C) low += n.length || 0; });
      var clef = k === 'drums' ? ['percussion', null] : k !== 'tune' && low * 2 > sounding ? ['F', 4] : ['G', 2];
      // Events: { step, length, notes: [...] } grouped by start and length;
      // the drums' hits last to the next hit.
      var groups = [];
      var byKey = {};
      if (k === 'drums') {
        var starts = [];
        list.forEach(function (h) { if (starts.indexOf(h.step) === -1) starts.push(h.step); });
        starts.sort(function (a, b) { return a - b; });
        list.forEach(function (h) {
          var next = starts[starts.indexOf(h.step) + 1];
          var len = Math.max(1, Math.min(next === undefined ? total : next, (Math.floor(h.step / bar) + 1) * bar) - h.step);
          // A roll fills its one step with its quick hits.
          if (h.roll > 1) len = 1;
          var kk = h.step + ' ' + len + (h.roll > 1 ? ' r' + h.roll : '');
          if (!byKey[kk]) groups.push(byKey[kk] = { step: h.step, length: len, roll: h.roll > 1 ? h.roll : 0, notes: [] });
          byKey[kk].notes.push(h);
        });
      } else {
        list.forEach(function (n) {
          var kk = n.step + ' ' + n.length;
          if (!byKey[kk]) groups.push(byKey[kk] = { step: n.step, length: n.length, notes: [] });
          if (byKey[kk].notes.every(function (m) { return m.note !== n.note; })) byKey[kk].notes.push(n);
        });
      }
      groups.sort(function (a, b) { return a.step - b.step || a.length - b.length; });
      groups.forEach(function (gr) {
        gr.notes.sort(function (a, b) { return k === 'drums' ? core.PART_DRUMS.indexOf(a.drum) - core.PART_DRUMS.indexOf(b.drum) : a.note - b.note;
        });
      });
      // Voices: each group in the first voice free at its start.
      var voices = [];
      groups.forEach(function (gr) {
        var v = null;
        for (var j = 0; j < voices.length && !v; j++) if (voices[j].end <= gr.step) v = voices[j];
        if (!v) { v = { end: 0, groups: [] }; voices.push(v); }
        v.groups.push(gr);
        v.end = gr.step + gr.length;
      });
      if (!voices.length) voices.push({ end: 0, groups: [] });

      // A drum roll's group (one step): its quick hits, each its share of
      // the step, as notes of the next smaller values (a 16th step: 32nds
      // for 2, 64ths for 4), 3 as a triplet of those (3 in the time
      // of 2).
      var writeRoll = function (gr, vi) {
        var n = gr.roll;
        var step = pieces(1, stepsAQuarter)[0];
        var smaller = n === 2 || n === 3 ? 1 : 2;
        var t = step.type && !step.dot ? TYPES[TYPES.indexOf(step.type) + smaller] : null;
        var tuplet = n === 3 ? [3, 2] : null;
        for (var q = 0; q < n; q++) {
          gr.notes.forEach(function (h, ni) {
            var o = '      <note' + (h.level && level[h.level] ? ' dynamics="' + Math.round(level[h.level] / VELOCITY * 10000) / 100 + '"' : '') + '>';
            if (ni > 0) o += '<chord/>';
            var d = DRUM_WRITE[h.drum] || DRUM_WRITE.snare;
            o += '<unpitched><display-step>' + d[1] + '</display-step><display-octave>' + d[2] + '</display-octave></unpitched>';
            o += '<duration>' + stepDiv / n + '</duration>';
            o += '<instrument id="' + id + '-' + h.drum + '"/>';
            o += '<voice>' + (vi + 1) + '</voice>';
            if (t) o += '<type>' + t + '</type>';
            if (tuplet) o += '<time-modification><actual-notes>' + tuplet[0] + '</actual-notes><normal-notes>' + tuplet[1] + '</normal-notes></time-modification>';
            if (DRUM_WRITE[h.drum] && DRUM_WRITE[h.drum][3]) o += '<notehead>' + DRUM_WRITE[h.drum][3] + '</notehead>';
            if (tuplet && ni === 0 && (q === 0 || q === n - 1)) o += '<notations><tuplet type="' + (q === 0 ? 'start' : 'stop') + '" bracket="yes"/></notations>';
            w(o + '</note>');
          });
        }
      };

      w('  <part id="' + id + '">');
      for (var m = 0; m < measures; m++) {
        var from = m * bar;
        var to = from + bar;
        w('    <measure number="' + (m + 1) + '">');
        if (m === 0) {
          w('      <attributes>');
          w('        <divisions>' + divisions + '</divisions>');
          if (k !== 'drums') w('        <key><fifths>' + key.fifths + '</fifths><mode>' + key.mode + '</mode></key>');
          w('        <time><beats>' + ts.beats + '</beats><beat-type>' + ts.unit + '</beat-type></time>');
          w('        <clef><sign>' + clef[0] + '</sign>' + (clef[1] ? '<line>' + clef[1] + '</line>' : '') + '</clef>');
          w('      </attributes>');
        }
        if (i === 0) {
          tempos.forEach(function (t) {
            if (t.step < from || t.step >= to) return;
            // A tempo asked for is written as asked, in quarter notes.
            var bpm = t.bpm !== null && t.bpm !== undefined ? Math.round(t.bpm * (song.rowsPerBeat || 4) / stepsAQuarter * 100) / 100 : bpmOf(t.speed);
            var off = t.step - from;
            if (off) w('      <forward><duration>' + off * stepDiv + '</duration></forward>');
            w('      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' + Math.round(bpm) + '</per-minute></metronome></direction-type><sound tempo="' + bpm + '"/></direction>');
            if (off) w('      <backup><duration>' + off * stepDiv + '</duration></backup>');
          });
        }
        voices.forEach(function (v, vi) {
          if (vi > 0) w('      <backup><duration>' + bar * stepDiv + '</duration></backup>');
          var at = from;
          var rest = function (len) {
            if (len === bar) { w('      <note><rest measure="yes"/><duration>' + bar * stepDiv + '</duration><voice>' + (vi + 1) + '</voice></note>'); return; }
            pieces(len, stepsAQuarter).forEach(function (pc) {
              w('      <note><rest/><duration>' + pc.steps * stepDiv + '</duration><voice>' + (vi + 1) + '</voice>' + (pc.type ? '<type>' + pc.type + '</type>' : '') + (pc.dot ? '<dot/>' : '') + '</note>');
            });
          };
          v.groups.forEach(function (gr) {
            var s = Math.max(gr.step, from);
            var e = Math.min(gr.step + gr.length, to);
            if (e <= s) return;
            if (s > at) rest(s - at);
            if (gr.roll) {
              writeRoll(gr, vi);
              at = e;
              return;
            }
            var parts = pieces(e - s, stepsAQuarter);
            var tiedIn = gr.step < from;
            var tiedOut = gr.step + gr.length > to;
            parts.forEach(function (pc, pIndex) {
              var stop = tiedIn || pIndex > 0;
              var begin = tiedOut || pIndex < parts.length - 1;
              gr.notes.forEach(function (n, ni) {
                var o = '      <note' + (k === 'drums' && n.level && level[n.level] ? ' dynamics="' + Math.round(level[n.level] / VELOCITY * 10000) / 100 + '"' : '') + '>';
                if (ni > 0) o += '<chord/>';
                if (k === 'drums') {
                  var d = DRUM_WRITE[n.drum] || DRUM_WRITE.snare;
                  o += '<unpitched><display-step>' + d[1] + '</display-step><display-octave>' + d[2] + '</display-octave></unpitched>';
                } else {
                  var sp = spell[((n.note % 12) + 12) % 12];
                  var oct = Math.floor(n.note / 12) - 1;
                  o += '<pitch><step>' + sp[0] + '</step>' + (sp[1] ? '<alter>' + sp[1] + '</alter>' : '') + '<octave>' + oct + '</octave></pitch>';
                }
                o += '<duration>' + pc.steps * stepDiv + '</duration>';
                if (k !== 'drums' && stop) o += '<tie type="stop"/>';
                if (k !== 'drums' && begin) o += '<tie type="start"/>';
                if (k === 'drums') o += '<instrument id="' + id + '-' + n.drum + '"/>';
                o += '<voice>' + (vi + 1) + '</voice>';
                if (pc.type) o += '<type>' + pc.type + '</type>';
                if (pc.dot) o += '<dot/>';
                if (k === 'drums' && DRUM_WRITE[n.drum] && DRUM_WRITE[n.drum][3]) o += '<notehead>' + DRUM_WRITE[n.drum][3] + '</notehead>';
                if (k !== 'drums' && (stop || begin)) {
                  o += '<notations>' + (stop ? '<tied type="stop"/>' : '') + (begin ? '<tied type="start"/>' : '') + '</notations>';
                }
                w(o + '</note>');
              });
            });
            at = e;
          });
          if (at < to) rest(to - at);
        });
        w('    </measure>');
      }
      w('  </part>');
    });
    w('</score-partwise>');
    return { text: x.join('\n') + '\n', notes: notes };
  }

  function utf8(s) { return new TextEncoder().encode(s); }

  function exportMusicXML(song, options) {
    var o = options || {};
    var made = writeMusicXML(song, o);
    var bytes = utf8(made.text);
    if (o.packed) {
      var container = '<?xml version="1.0" encoding="UTF-8"?>\n<container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n';
      bytes = formats.writeZip([
        { name: 'mimetype', bytes: utf8('application/vnd.recordare.musicxml') },
        { name: 'META-INF/container.xml', bytes: utf8(container) },
        { name: 'score.musicxml', bytes: bytes }
      ]);
    }
    return { bytes: bytes, notes: made.notes };
  }

  formats.isMusicXML = isMusicXML;
  formats.readMusicXML = readMusicXML;
  formats.importMusicXML = importMusicXML;
  formats.importMusicXmlSteps = importMusicXmlSteps;
  formats.writeMusicXML = writeMusicXML;
  formats.exportMusicXML = exportMusicXML;
})();
