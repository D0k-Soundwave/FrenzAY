// SPDX-License-Identifier: GPL-3.0-or-later
// The instrument audition page's shared parts: a dev tool, nothing here is
// shipped. One file serves two places, as scripts/listen-songs.js does:
// scripts/audition-scene-instruments.js requires it in Node to choose each
// sound's own part and write the page, and the page loads it as a classic
// script (by relative path, from the folder) and attaches it as
// window.AuditionParts.
//
// What is here:
//   - its own part: the 8 bars of its scene song where its sample plays
//     most, on its channel, as register frames, solo or in the song;
//   - traits in plain words, and the working name from them (WORDS);
//   - the range sweep, the note keys and the command keys;
//   - the Compare ranking (a merge sort whose comparisons are picks);
//   - the status line, which says in words what plays.
'use strict';
(function (root) {
  const PART_BARS = 8;               // [A: the design's 8 bars]
  const SPEED = 6;
  const BEAT_FRAMES = SPEED * 4;     // one beat of 4 rows at speed 6 [C: 6 x 4]
  const FRAMES_READ = 50;            // the traits are read over 1 s at 50.02 frames a second, to the frame
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const CHANNELS = 'ABC';
  const DRUMS = { kick: true, snare: true, hat: true };

  // MIDI 60 is C4 (the app's C-4).
  function noteName(n) { return NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 1); }

  // ---- its own part
  // The rows of a song's first time through, in order, and per channel on
  // each row: the sample of a note starting there (or null) and the sample
  // sounding (the last note's, null after a note-off or before any note).
  function partNotes(song) {
    const state = [0, 1, 2].map(() => ({ sample: 0, sounding: null }));
    const rows = [];
    song.positions.forEach((pi) => {
      const p = song.patterns[pi];
      for (let r = 0; r < p.rows; r++) {
        const row = { row: r, starts: [null, null, null], sounding: [null, null, null] };
        for (let c = 0; c < 3; c++) {
          const s = state[c];
          const cell = (p.channels['1' + 'ABC'.charAt(c)] || [])[r];   // chip 1's A, B and C (FMT-030)
          if (cell) {
            // An imported song names each instrument by its id in the one sounds list (FMT-033).
            const core = root.App && root.App.core;
            const named = core && core.cellInstrument ? core.cellInstrument(song, cell) : cell.sample;
            if (named !== undefined) s.sample = named;
            if (cell.note === 'off') s.sounding = null;
            else if (typeof cell.note === 'number') { s.sounding = s.sample; row.starts[c] = s.sample; }
          }
          row.sounding[c] = s.sounding;
        }
        rows.push(row);
      }
    });
    return rows;
  }

  function barRows(song) { return (song.rowsPerBeat || 4) * ((song.timeSignature && song.timeSignature.beats) || 4); }

  // The 8 bars (bars of the song's rows a beat times its beats, counted
  // from its first row) where `sample` starts the most notes on one
  // channel; the whole song when it is 8 bars or shorter. Of windows that
  // hold as many, the one starting on a pattern's first row, then one
  // starting on a bar it plays in, then the earliest.
  // -> { sample, channel, fromBar, toBar (after the last), fromRow, toRow, bars, notes }
  function partWindow(song, sample) {
    const rows = partNotes(song);
    const per = barRows(song);
    const bars = Math.ceil(rows.length / per);
    const counts = [0, 1, 2].map(() => new Array(bars).fill(0));
    rows.forEach((row, i) => row.starts.forEach((s, c) => { if (s === sample) counts[c][Math.floor(i / per)] += 1; }));
    const span = Math.min(PART_BARS, bars);
    let best = null;
    for (let c = 0; c < 3; c++) {
      for (let from = 0; from + span <= bars; from++) {
        let notes = 0;
        for (let b = from; b < from + span; b++) notes += counts[c][b];
        const rank = [notes, rows[from * per].row === 0 ? 1 : 0, counts[c][from] > 0 ? 1 : 0];
        const better = !best || rank[0] > best.rank[0] || (rank[0] === best.rank[0] &&
          (rank[1] > best.rank[1] || (rank[1] === best.rank[1] && rank[2] > best.rank[2])));
        if (better) best = { channel: c, fromBar: from, rank: rank };
      }
    }
    const fromRow = best.fromBar * per;
    return {
      sample: sample, channel: best.channel, fromBar: best.fromBar, toBar: best.fromBar + span,
      fromRow: fromRow, toRow: Math.min(rows.length, fromRow + span * per), bars: bars, notes: best.rank[0]
    };
  }

  // Silences channel k of a frame: tone period 0, volume 0, tone and noise
  // off in the mixer.
  function silence(f, k) {
    f[2 * k] = 0;
    f[2 * k + 1] = 0;
    f[8 + k] = 0;
    f[7] |= (1 << k) | (1 << (k + 3));
  }

  // The window's frames from the song as sequenced (App.core.sequenceSong),
  // exactly as they play there. Solo: only the window's channel, and only
  // while the window's sample is the one sounding on it; the other
  // channels' registers silent; the noise pitch kept on the frames the
  // channel plays hiss, else 0; the buzz registers kept all through when the
  // channel uses the buzz anywhere in the window (one write starts it, so it
  // cannot be cut by frame), else 0 and unwritten.
  function partFrames(song, played, w, solo, sample) {
    const rows = partNotes(song);
    // The first time through ends where the second copy of the loop begins.
    const firstEnd = played.loop && played.loop.carried ? played.loopFrame : played.frames.length;
    const frameOf = (i) => (i < rows.length ? played.rows[i].frame : firstEnd);
    const out = [];
    const owner = [];
    for (let i = w.fromRow; i < w.toRow; i++) {
      for (let f = frameOf(i); f < frameOf(i + 1); f++) {
        out.push(Array.prototype.slice.call(played.frames[f]));
        owner.push(rows[i].sounding[w.channel]);
      }
    }
    if (!solo) return out;
    const k = w.channel;
    const want = sample === undefined ? w.sample : sample;
    const mine = (i) => want === undefined || owner[i] === want;
    const buzz = out.some((f, i) => mine(i) && (f[8 + k] & 0x10) !== 0);
    return out.map((f, i) => {
      for (let c = 0; c < 3; c++) if (c !== k || !mine(i)) silence(f, c);
      if ((f[7] & (1 << (k + 3))) !== 0) f[6] = 0;
      if (!buzz) { f[11] = 0; f[12] = 0; f[13] = 0xff; }
      return f;
    });
  }

  // ---- traits, in plain words
  // Over the first second, following the sample's loop: a frame's level is
  // its volume, or 15 with the buzz on that line.
  function linesOf(sample) {
    const out = [];
    let at = 0;
    for (let f = 0; f < FRAMES_READ; f++) {
      out.push(sample.frames[at]);
      at += 1;
      if (at >= sample.frames.length) at = sample.loop;
    }
    return out;
  }

  // entry: { sample, ornament, envelope, noteMost }.
  // -> { colour: ['tone', 'buzz', 'hiss'] (those it has), length ('very
  // short': heard above a third of its peak for 8 frames or fewer; 'short':
  // 25 or fewer; 'held'), ending ('loops': its loop is heard; 'dies away'),
  // slowStart (its peak comes after frame 4), pitch ('steady', 'falls',
  // 'rises', 'wobbles'), arpeggio (its name, or null) }
  function traitsOf(entry) {
    const buzzOn = !!entry.envelope;
    const lines = linesOf(entry.sample);
    const level = (l) => (buzzOn && l.env ? 15 : (l.volume > 0 && (l.tone || l.noise) ? l.volume : 0));
    const levels = lines.map(level);
    const peak = Math.max.apply(null, levels);
    const heard = lines.filter((l, i) => levels[i] > 0);
    const colour = [];
    if (heard.some((l) => l.tone)) colour.push('tone');
    if (buzzOn && heard.some((l) => l.env)) colour.push('buzz');
    if (heard.some((l) => l.noise)) colour.push('hiss');
    const loopLevels = entry.sample.frames.slice(entry.sample.loop).map(level);
    const ending = loopLevels.some((v) => v > 0) ? 'loops' : 'dies away';
    let last = -1;
    levels.forEach((v, i) => { if (v > peak / 3) last = i; });
    const loud = ending === 'loops' && Math.max.apply(null, loopLevels) > peak / 3;
    const frames = last + 1;
    const length = loud ? 'held' : (frames <= 8 ? 'very short' : (frames <= 25 ? 'short' : 'held'));
    const slowStart = levels.indexOf(peak) > 4;
    return { colour: colour, length: length, ending: ending, slowStart: slowStart, pitch: pitchOf(lines, levels, entry.noteMost), arpeggio: arpeggioOf(entry.ornament) };
  }

  // The pitch over the frames heard, in cents from the first: wobbles when
  // it turns 2 times or more over 10 cents or more; else falls or rises by
  // 30 cents or more; else steady [A: 10 and 30 cents, about where a turn
  // and a slide are heard].
  function pitchOf(lines, levels, noteMost) {
    const base = 1773400 / (16 * 440 * Math.pow(2, ((noteMost || 60) - 69) / 12));
    let acc = 0;
    const cents = [];
    lines.forEach((l, i) => {
      const sum = (l.pitch || 0) + acc;
      if (l.pitchAccumulates) acc = sum;
      if (levels[i] > 0) cents.push(-1200 * Math.log2(Math.max(1, base + sum) / base));
    });
    if (cents.length < 2) return 'steady';
    const span = Math.max.apply(null, cents) - Math.min.apply(null, cents);
    if (span < 10) return 'steady';
    let turns = 0;
    let dir = 0;
    for (let i = 1; i < cents.length; i++) {
      const d = Math.sign(cents[i] - cents[i - 1]);
      if (d !== 0 && dir !== 0 && d !== dir) turns += 1;
      if (d !== 0) dir = d;
    }
    if (turns >= 2) return 'wobbles';
    const net = cents[cents.length - 1] - cents[0];
    return net <= -30 ? 'falls' : (net >= 30 ? 'rises' : 'steady');
  }

  const ARPEGGIOS = {
    '0 12': 'octave', '0 12 24': 'two octaves', '0 7': 'fifth', '0 5': 'fourth', '0 7 12': 'fifth and octave',
    '0 4 7': 'major chord', '0 4 7 12': 'major chord', '0 3 7': 'minor chord', '0 3 7 12': 'minor chord',
    '0 4 7 10': 'seventh chord', '0 3 7 10': 'minor seventh chord', '0 4 7 11': 'major seventh chord'
  };
  function arpeggioOf(ornament) {
    if (!ornament) return null;
    const steps = ornament.steps.slice();
    const low = Math.min.apply(null, steps);
    const set = {};
    steps.forEach((s) => { set[s - low] = true; });
    const key = Object.keys(set).map(Number).sort((a, b) => a - b).join(' ');
    if (key === '0') return null;
    return ARPEGGIOS[key] || 'steps ' + key;
  }

  // ---- the working name: [how long] [colour] [pitch] [noun][, buzz][, arpeggio (...)]
  const WORDS = {
    // How long: by the length, the start and the ending.
    length: { tonal: { 'very short': 'Short plucked', short: 'Short' }, drum: { 'very short': 'Tight', short: 'Short' } },
    held: { slowStart: 'Swelling', loops: 'Long', 'dies away': 'Ringing' },
    // Colour: tone, hiss or both (the buzz is said at the end).
    colour: { tonal: { tone: '', hiss: 'hissy', 'tone hiss': 'breathy' }, drum: { tone: 'tonal', hiss: '', 'tone hiss': '' }, kick: { tone: '', hiss: 'noisy', 'tone hiss': 'noisy' } },
    // Pitch: a kick's pitch falls as a matter of course.
    pitch: { steady: '', falls: 'falling', rises: 'rising', wobbles: 'wobbly' },
    noun: { bass: 'bass', lead: 'lead', pad: 'pad', kick: 'kick', snare: 'snare', hat: 'closed hat', heldHat: 'open hat', effect: 'effect', unsorted: 'sound' },
    buzz: 'buzz', arpeggio: 'arpeggio'
  };
  function nameOf(t, type) {
    const drum = !!DRUMS[type];
    const start = t.length === 'held' ? WORDS.held[t.slowStart ? 'slowStart' : t.ending] : WORDS.length[drum ? 'drum' : 'tonal'][t.length];
    const key = t.colour.filter((c) => c !== 'buzz').join(' ') || 'tone';
    const colour = WORDS.colour[type === 'kick' ? 'kick' : (drum ? 'drum' : 'tonal')][key] || '';
    const pitch = type === 'kick' && t.pitch === 'falls' ? '' : WORDS.pitch[t.pitch];
    const noun = type === 'hat' && t.length === 'held' ? WORDS.noun.heldHat : (WORDS.noun[type] || WORDS.noun.unsorted);
    let name = [start, colour, pitch, noun].filter(Boolean).join(' ');
    if (t.colour.indexOf('buzz') !== -1) name += ', ' + WORDS.buzz;
    if (t.arpeggio) name += ', ' + WORDS.arpeggio + ' (' + t.arpeggio + ')';
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  // ---- the range sweep: one note a beat, C1 to C7; drums one hit a beat
  // at C2 to C6 [A: the design's ranges].
  function sweepNotes(type) {
    const from = DRUMS[type] ? 36 : 24;
    const to = DRUMS[type] ? 84 : 96;
    const out = [];
    for (let n = from; n <= to; n++) out.push(n);
    return out;
  }
  function sweepNoteAt(type, frame) {
    const notes = sweepNotes(type);
    return notes[Math.min(notes.length - 1, Math.floor(frame / BEAT_FRAMES))];
  }
  // Through the tracker as the test songs are (scripts/listen-songs.js):
  // one row a beat at speed 24.
  function sweepFrames(App, entry, type) {
    const S = root.ListenSongs || (typeof require === 'function' ? require('./listen-songs.js') : null);
    const notes = sweepNotes(type).map((n, i) => ({ row: i, note: n, rows: 1 }));
    return S.testFrames(App, entry, notes, notes.length, BEAT_FRAMES, notes.length * BEAT_FRAMES);
  }

  // ---- keys
  const LOWER = 'zsxdcvgbhnjm';
  const UPPER = 'q2w3er5t6y7u';
  function keyNote(key, base) {
    const k = String(key).toLowerCase();
    let i = LOWER.indexOf(k);
    if (i !== -1 && k.length === 1) return base + i;
    i = UPPER.indexOf(k);
    if (i !== -1 && k.length === 1) return base + 12 + i;
    return null;
  }
  function keyboardLabel(base) { return noteName(base) + ' to ' + noteName(base + 24); }

  const WAYS = { 1: 'own', 2: 'own-song', 3: 'test', 4: 'test-backing', 5: 'sweep' };
  // What a key does. mode: { noteKeys (the computer keys play notes), base
  // (the keyboard's lowest note), compare (the Compare view is open) }.
  function commandOf(ev, mode) {
    if (ev.repeat) return null;
    const key = ev.key;
    const k = key.length === 1 ? key.toLowerCase() : key;
    if (mode.compare) {
      if (k === 'a' || k === 'b') return { pick: k };
      if (k === 's') return { pick: 'same' };
      if (k === 'ArrowLeft') return { hear: 'a' };
      if (k === 'ArrowRight') return { hear: 'b' };
      if (k === 'n') return { cmd: 'compare-what' };
      if (k === ' ') return { cmd: 'toggle' };
      if (k === 'Escape') return { cmd: 'compare-off' };
      return null;
    }
    if (k === ' ') return { cmd: 'toggle' };
    if (k === 'p') return { cmd: 'note-keys' };
    if (mode.noteKeys) {
      if (k === 'Escape') return { cmd: 'note-keys-off' };
      const n = keyNote(k, mode.base);
      if (n !== null) return { note: n };
    }
    if (WAYS[k]) return { way: WAYS[k] };
    if (/^F[1-5]$/.test(key)) return { stars: Number(key.slice(1)) };
    if (k === 'ArrowDown') return { cmd: 'next' };
    if (k === 'ArrowUp') return { cmd: 'back' };
    if (k === 'k') return { choice: 'keep' };
    if (k === 'd') return { choice: 'drop' };
    if (k === 'u') return { choice: 'unsure' };
    if (k === '[') return { cmd: 'good-from' };
    if (k === ']') return { cmd: 'good-to' };
    if (k === '-') return { cmd: 'octave-down' };
    if (k === '=') return { cmd: 'octave-up' };
    if (k === 'h') return { cmd: 'hold' };
    if (k === 'c') return { cmd: 'compare' };
    return null;
  }

  // ---- Compare: a merge sort run as picks. The sounds start as runs of
  // one; the first two runs in the queue are merged by picks, and the merged
  // run goes to the back. "Same" keeps the higher-ranked of the two (the
  // one earlier in the category's order) and drops the other as its near
  // copy. state() is plain data, so the ranking can be saved and taken up
  // again at any pick.
  function createRanking(ids, saved) {
    const st = saved || { queue: ids.map((id) => [id]), merge: null, same: {}, picks: 0 };
    const rankOf = (id) => ids.indexOf(id);
    function settle() {
      for (;;) {
        const m = st.merge;
        if (m) {
          if (m.left.length && m.right.length) return;
          st.queue.push(m.out.concat(m.left, m.right));
          st.merge = null;
        }
        if (st.queue.length < 2) return;
        st.merge = { left: st.queue.shift(), right: st.queue.shift(), out: [] };
      }
    }
    settle();
    return {
      pair: () => (st.merge ? { a: st.merge.left[0], b: st.merge.right[0] } : null),
      pick: (which) => {
        const m = st.merge;
        if (!m) return;
        st.picks += 1;
        if (which === 'a') m.out.push(m.left.shift());
        else if (which === 'b') m.out.push(m.right.shift());
        else {
          const a = m.left[0];
          const b = m.right[0];
          if (rankOf(a) <= rankOf(b)) { st.same[b] = a; m.right.shift(); } else { st.same[a] = b; m.left.shift(); }
        }
        settle();
      },
      done: () => !st.merge,
      picks: () => st.picks,
      same: () => Object.assign({}, st.same),
      // The ranking so far: the longest runs first (they hold the most
      // picks), each in its own order; the run being merged as it stands.
      order: () => {
        const runs = st.queue.slice();
        if (st.merge) runs.push(st.merge.out.concat(st.merge.left, st.merge.right));
        return runs.map((r, i) => ({ r: r, i: i })).sort((x, y) => y.r.length - x.r.length || x.i - y.i)
          .reduce((all, x) => all.concat(x.r), []);
      },
      state: () => st
    };
  }

  // ---- the status line: what is playing, in words.
  const PHRASES = { bass: 'bassline', lead: 'melody', pad: 'held notes', kick: 'beat part', snare: 'beat part', hat: 'beat part', effect: 'hits', unsorted: 'melody' };
  function bars(w) { return 'bars ' + (w.fromBar + 1) + ' to ' + w.toBar; }
  function statusLine(s) {
    if (!s) return '';
    const ch = s.window ? CHANNELS[s.window.channel] : '';
    if (s.way === 'own') return 'Its own part, on its own - channel ' + ch + ' - ' + bars(s.window) + ' of ' + s.title;
    if (s.way === 'own-song') return 'Its own part, in the song - its channel ' + ch + ' - ' + bars(s.window) + ' of ' + s.title;
    if (s.way === 'test') return 'Test ' + PHRASES[s.type] + ', on its own';
    if (s.way === 'test-backing') return 'Test ' + PHRASES[s.type] + ' with backing';
    if (s.way === 'sweep') return 'Range sweep - note ' + noteName(s.note);
    if (s.way === 'note') return 'Note ' + noteName(s.note) + (s.hold ? ', held' : '');
    return '';
  }

  const api = {
    PART_BARS, SPEED, BEAT_FRAMES, CHANNELS, WORDS, ARPEGGIOS, PHRASES, WAYS,
    noteName, partNotes, partWindow, partFrames, traitsOf, nameOf, sweepNotes, sweepNoteAt, sweepFrames,
    keyNote, keyboardLabel, commandOf, createRanking, statusLine
  };
  if (typeof module !== 'undefined' && module && module.exports) module.exports = api;
  else root.AuditionParts = api;
})(globalThis.window || globalThis);
