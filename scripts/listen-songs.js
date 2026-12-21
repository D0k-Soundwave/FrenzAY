// SPDX-License-Identifier: GPL-3.0-or-later
// The songs of the scene instruments listening page, and the loop that
// plays them live. A dev tool: nothing here is shipped.
//
// One file serves two places: scripts/listen-scene-instruments.js, which
// requires it in Node to read and group the sounds and write the page; and
// the page itself, which loads it as a classic script after the app's own
// core, presets, allocator and engine files (by relative path, from the
// folder: no server, no fetch) and makes each song as it is asked for, so
// any sound can be heard in any type's song. In a page it attaches itself
// as window.ListenSongs.
//
// A song for each type, 4 bars of 16 rows at speed 6 (125.05 a minute on
// the 128K: 50.02 frames a second x 60 / (6 frames a row x 4 rows a beat)
// [C]), in C minor, as data below (SONG). The sound under test plays on
// channel A from a tracker song, as the scene song played it (its sample,
// its most used ornament, its buzz). The fixed parts are the app's own:
// the planner plays the library's Bass guitar, Electric piano and Rock kit
// on channels B and C (planner-rules.md section 1: the Chords on B with the
// Drums taking turns, the Bass on C), and channel A is left free for the
// sound under test. The frames are joined register by register: channel
// A's from the tracker, B's and C's from the planner; the one noise pitch
// goes to the sound under test on the frames it plays hiss, and the buzz
// registers to it when it uses the buzz (the fixed parts then play their
// Lite stand-in, where a fixed sound has a buzz; the three used have none).
'use strict';
(function (root) {
  const TYPES = ['bass', 'lead', 'pad', 'kick', 'snare', 'hat', 'effect'];
  const FRAMES_HELD = 50;            // 1 s at the 128K's 50.02 frames a second, to the frame
  const SPEED = 6;
  const ROWS = 64;                   // 4 bars of 16 rows
  const BAR_FRAMES = SPEED * 16;     // 96 frames a bar [C: 6 x 16]
  const MACHINE = 'ZX128';

  // ---- the songs, in C minor: C minor, A-flat, F minor, G (the minor key's
  // own V, with B natural), a bar each. Rows count from 0 at the loop's
  // start; MIDI notes (60 is C-4).
  const CHORDS = [
    { name: 'Cm', notes: [60, 63, 67], root: 36 },
    { name: 'Ab', notes: [56, 60, 63], root: 32 },
    { name: 'Fm', notes: [53, 56, 60], root: 29 },
    { name: 'G', notes: [55, 59, 62], root: 31 }
  ];
  // The bassline, each bar: [row in the bar, steps above the bar's root].
  const BASS_BAR = [[0, 0], [3, 0], [6, 12], [8, 0], [11, 0], [14, 7]];
  const BASSLINE = [];
  CHORDS.forEach((c, bar) => BASS_BAR.forEach(([r, up]) => BASSLINE.push({ row: bar * 16 + r, note: c.root + up })));
  // The tune: [row, note, rows].
  const MELODY = [[0, 67, 4], [4, 63, 2], [6, 65, 2], [8, 67, 6], [14, 72, 2],
    [16, 68, 6], [22, 67, 2], [24, 65, 4], [28, 63, 4],
    [32, 65, 4], [36, 68, 4], [40, 72, 6], [46, 70, 2],
    [48, 71, 4], [52, 74, 4], [56, 71, 4], [60, 67, 4]].map(([row, note, rows]) => ({ row, note, rows }));
  // The pad: one held chord note a bar (the third of C minor, the fifth of
  // A-flat, the root of F minor, the fifth of G), on its one channel.
  const PAD = [[0, 63], [16, 63], [32, 65], [48, 62]].map(([row, note]) => ({ row, note, rows: 16 }));
  // The beat, each bar: X loud, x soft (the library's Rock 1).
  const BEAT = { kick: 'X.......x.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' };
  const LIGHT_BEAT = { kick: 'X.......x.x.....', hat: '..x...x...x...x.' };
  // The effect: beats 1 and 3 of bars 2 and 4, 8 rows each.
  const EFFECT = [16, 24, 48, 56].map((row) => ({ row, rows: 8 }));
  // Loudness of the fixed parts (0 to 15): the quiet chord pad and the quiet
  // beat [A: set to sit under the sound under test].
  const LOUD = { bass: 13, chords: 9, drums: 15, soft: 11, lightHat: 9, quietDrums: 10 };
  // A test drum's X and x as the channel's volume (1 to 15).
  const VOLUME = { X: 15, x: 12 };

  function beatHits(pattern, bars) {
    const hits = [];
    for (let bar = 0; bar < (bars || 4); bar++) {
      for (let r = 0; r < 16; r++) {
        const c = pattern[r];
        if (c === 'X' || c === 'x') hits.push({ row: bar * 16 + r, accent: c === 'X' });
      }
    }
    return hits;
  }

  // What each type's song plays: the sound under test (`test`, its notes;
  // a note of null plays the sound at its own note) and the fixed parts.
  const SONG = {
    bass: { test: BASSLINE, fixed: { drums: BEAT, chords: true } },
    lead: { test: MELODY, fixed: { drums: BEAT, bass: true } },
    pad: { test: PAD, fixed: { drums: LIGHT_BEAT, bass: true } },
    kick: { test: 'kick', fixed: { drums: { snare: BEAT.snare, hat: BEAT.hat }, bass: true } },
    snare: { test: 'snare', fixed: { drums: { kick: BEAT.kick, hat: BEAT.hat }, bass: true } },
    hat: { test: 'hat', fixed: { drums: { kick: BEAT.kick, snare: BEAT.snare }, bass: true } },
    effect: { test: EFFECT, fixed: { drums: BEAT, quiet: true } }
  };

  // The note a type's sound is compared at, for grouping: the bass at C-2,
  // everything else at C-4, so one drum or effect played at two pitches in
  // two songs is one group.
  const COMPARE_NOTE = { bass: 36, other: 60 };
  function compareNote(entry, type) {
    return (type || entry.kind) === 'bass' ? COMPARE_NOTE.bass : COMPARE_NOTE.other;
  }

  // The note a type's sound is played at alone: the bass at C-2, the lead
  // and the pad at C-4, a drum or an effect at the note its scene song
  // played it at most (as it plays in its song).
  function playNote(entry, type) {
    const t = type || entry.kind;
    if (t === 'bass' || t === 'lead' || t === 'pad') return compareNote(entry, t);
    return entry.noteMost;
  }

  // The notes the sound under test plays in its type's song: [{ row, note,
  // rows (null: until the next note), volume }].
  function testNotes(entry, type) {
    const t = SONG[type].test;
    if (typeof t === 'string') {
      return beatHits(BEAT[t]).map((h) => ({ row: h.row, note: entry.noteMost, rows: null, volume: h.accent ? VOLUME.X : VOLUME.x }));
    }
    return t.map((n, i) => ({
      row: n.row, note: n.note === undefined ? entry.noteMost : n.note,
      rows: n.rows === undefined ? (i + 1 < t.length ? t[i + 1].row - n.row : ROWS - n.row) : n.rows
    }));
  }

  // ---- the sound under test, as a tracker song on channel A
  // The buzz period for a note: the scene song's own period against its
  // note's tone period, carried to this note (the buzz follows the note), or
  // its own period where it never named one with a note.
  function buzzPeriod(App, song, entry, note) {
    if (entry.buzzRatio === null || entry.buzzRatio === undefined) return entry.envelope.period;
    const p = Math.round(App.core.songPeriodLookup(song)(note) * entry.buzzRatio);
    return Math.max(1, Math.min(65535, p));
  }

  // entry: { sample, ornament, envelope, buzzRatio, noteMost }.
  // notes: [{ row, note, rows, volume }]; frames: how many to give.
  function testFrames(App, entry, notes, rows, speed, frames) {
    const { createSong, sequenceSong } = App.core;
    const song = createSong({ rows: rows, speed: speed });
    song.samples = [entry.sample];
    song.ornaments = [{ name: '', loop: 0, steps: [0] }];
    if (entry.ornament) song.ornaments.push(entry.ornament);
    const cells = song.patterns[0].channels['1A'];
    notes.forEach((n, i) => {
      const cell = { note: n.note, sample: 0 };
      if (entry.ornament) cell.ornament = 1;
      if (n.volume) cell.volume = n.volume;
      if (entry.envelope) cell.envelope = { shape: entry.envelope.shape, period: buzzPeriod(App, song, entry, n.note) };
      cells[n.row] = cell;
      const end = n.row + (n.rows || 0);
      const next = i + 1 < notes.length ? notes[i + 1].row : rows;
      if (n.rows && end < next && end < rows) cells[end] = { note: 'off' };
    });
    App.core.storeInstruments(song);
    const played = sequenceSong(song).frames.slice(0, frames).map((f) => Array.prototype.slice.call(f));
    while (played.length < frames) { const last = played[played.length - 1].slice(); last[8] = 0; last[13] = 0xff; played.push(last); }
    return played;
  }

  // The sound as one note held 1 s at `note`, as register frames.
  function noteFrames(App, entry, note) {
    return testFrames(App, entry, [{ row: 0, note: note, rows: null }], FRAMES_HELD, 1, FRAMES_HELD);
  }

  // ---- a type's song: the sound under test on A, the fixed parts on B and C
  function fixedSound(sound, buzzBusy) { return buzzBusy && sound.buzz && sound.lite ? sound.lite : sound; }

  function plannedParts(App, type, buzzBusy) {
    const f = SONG[type].fixed;
    const parts = {};
    const sounds = App.presets.partSounds;
    const frames = (row) => row * SPEED;
    if (f.bass) {
      parts.bass = {
        sound: fixedSound(sounds.bass.sound, buzzBusy), loudness: LOUD.bass,
        notes: BASSLINE.map((n, i) => ({ note: n.note, on: frames(n.row), off: frames(i + 1 < BASSLINE.length ? BASSLINE[i + 1].row : ROWS) }))
      };
    }
    if (f.chords) {
      parts.chords = {
        sound: fixedSound(sounds.chords.sound, buzzBusy), loudness: LOUD.chords,
        chords: CHORDS.map((c, bar) => ({ notes: c.notes, on: frames(bar * 16), off: frames(bar * 16 + 16) }))
      };
    }
    if (f.drums) {
      const rock = App.presets.kits.rock;
      const kit = {};
      const hits = [];
      Object.keys(f.drums).forEach((id) => {
        const d = rock.drums.filter((x) => x.id === id)[0];
        kit[id] = { role: d.role, frames: d.frames };
        beatHits(f.drums[id]).forEach((h) => {
          let loudness = h.accent ? LOUD.drums : LOUD.soft;
          if (f.drums === LIGHT_BEAT && id === 'hat') loudness = LOUD.lightHat;
          if (f.quiet) loudness = Math.min(loudness, LOUD.quietDrums);
          hits.push({ drum: id, on: frames(h.row), loudness: loudness });
        });
      });
      hits.sort((a, b) => a.on - b.on);
      parts.drums = { kit: kit, hits: hits };
    }
    return parts;
  }

  // The fixed parts of a type's song as register frames, from the planner.
  // cache: an object to keep them in between songs (they are the same for
  // every sound of a type that leaves the buzz free, and for every one that
  // takes it), or nothing to plan afresh.
  function fixedFrames(App, type, buzzBusy, cache) {
    const key = type + (buzzBusy ? ' buzz' : '');
    if (cache && cache[key]) return cache[key];
    const plan = App.allocator.plan({ machine: MACHINE, length: ROWS * SPEED, parts: plannedParts(App, type, buzzBusy) });
    plan.lanes.forEach((l, i) => { if (l[0] !== null) throw new Error('the fixed parts took channel A at frame ' + i); });
    const frames = plan.frames.map((f) => Array.prototype.slice.call(f));
    if (cache) cache[key] = frames;
    return frames;
  }

  // The type's song with the sound under test, as register frames.
  function songFrames(App, entry, type, cache) {
    const buzzBusy = !!entry.envelope;
    const fixed = fixedFrames(App, type, buzzBusy, cache);
    const test = testFrames(App, entry, testNotes(entry, type), ROWS, SPEED, ROWS * SPEED);
    return fixed.map((p, i) => joinFrame(test[i], p, buzzBusy));
  }

  // Channel A's registers from `a`, B's and C's from `p`; the noise pitch to
  // A on frames it plays hiss; the buzz to A when the sound uses it.
  function joinFrame(a, p, buzzBusy) {
    const out = p.slice();
    out[0] = a[0];
    out[1] = a[1];
    out[8] = a[8];
    out[7] = (a[7] & 0x09) | (p[7] & 0xf6);
    const aHiss = (a[7] & 0x08) === 0 && (a[8] & 0x1f) > 0;
    if (aHiss) out[6] = a[6];
    if (buzzBusy) { out[11] = a[11]; out[12] = a[12]; out[13] = a[13]; }
    return out;
  }

  // ---- playing live: a loop whose song can change from the next bar on
  // The loop holds one list of frames that the engine's FrameMixer plays
  // (looping to frame 0). set() asks for another song; it is copied into
  // the list just before the first frame of the next bar begins, so the bar
  // that is sounding plays to its end, the next starts with the new song,
  // and the place in the loop runs on: nothing is dropped or repeated and
  // the chip is not reset. Only the last change asked for in a bar is kept.
  function createLoop(barFrames) {
    const loop = { frames: [], pending: null, done: null };
    const copy = (from) => {
      loop.frames.length = from.length;
      for (let i = 0; i < from.length; i++) loop.frames[i] = from[i];
    };
    loop.start = (frames) => { copy(frames); loop.pending = null; loop.done = null; };
    loop.set = (frames, done) => { loop.pending = frames; loop.done = done || null; };
    // Called with the index of each frame just before it begins.
    loop.beforeFrame = (index) => {
      if (!loop.pending || index % barFrames !== 0) return;
      copy(loop.pending);
      const done = loop.done;
      loop.pending = null;
      loop.done = null;
      if (done) done(index);
    };
    return loop;
  }

  // Fills `count` samples of left (and right) from `offset` through the
  // engine's FrameMixer, calling beforeFrame(index) just before each frame
  // begins. The samples are the mixer's own: rendered in pieces that end on
  // frame boundaries, they are the ones it gives in one piece.
  function fill(mixer, left, right, count, beforeFrame, offset) {
    let at = offset || 0;
    let remaining = count;
    while (remaining > 0) {
      let step = remaining;
      if (mixer.playing) {
        if (mixer.samplesPlayed >= mixer.nextBoundary) {
          const length = mixer.chipFrames[0].length;
          beforeFrame(mixer.frameIndex >= length ? mixer.loopFrom : mixer.frameIndex);
        }
        step = Math.min(remaining, Math.max(1, mixer.nextBoundary - mixer.samplesPlayed));
      }
      mixer.render(left, right, step, at);
      at += step;
      remaining -= step;
    }
  }

  const api = {
    TYPES, FRAMES_HELD, SPEED, ROWS, BAR_FRAMES, MACHINE, SONG, CHORDS, BASSLINE, MELODY, PAD, BEAT, LIGHT_BEAT, EFFECT,
    compareNote, playNote, testNotes, testFrames, noteFrames, plannedParts, fixedFrames, songFrames, joinFrame,
    createLoop, fill
  };
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
  else root.ListenSongs = api;
})(globalThis.window || globalThis);
