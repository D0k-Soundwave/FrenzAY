// SPDX-License-Identifier: GPL-3.0-or-later
// The measure that judges a whole-song copy (Copy a whole song, CNV-006)
// against the notes known to be in the recording: the usual note-level
// transcription scoring, our own code. A measuring tool only; nothing here
// is shipped.
//
//   noteScores(ref, est) -> { ref, est, p, r, f, fOff, fChroma }
//     ref, est: [{ on, off, pitch }] (seconds, MIDI note numbers). p, r, f:
//     precision, recall and F of notes matched by pitch and onset; fOff the
//     F where the offset must match too; fChroma the F where the note name
//     must match but the octave may not (a part moved by octaves).
//   chordOf(notes, from, to) -> 'C:maj' ... or 'N': the triad the notes
//     sounding from..to fit best, each note weighted by how long it sounds
//   chordScore(ref, est, beats) -> { share, beats }: beats named alike
//   tempoScore(refBpm, estBpm) -> { ratio, ok, octave }
//   keyScore(refKey, estKey) -> 0..1 ({ tonic 0..11, mode })
//   align(ref, est, opts) -> { notes, map, scale }: the estimate's times
//     mapped onto the known notes' (one straight line, then a shift for
//     each stretch of WINDOW_S), so a tempo off by a little or a
//     performance that speeds up and slows down does not count twice
//   warp(notes, map) -> the notes moved by an alignment's map
//   topLine(notes), bottomLine(notes) -> the line on top (the tune) and
//     the line at the foot under C4 (the bass) of a set of known notes
//   songNotes(song, grid, report) -> { tune, bass, chords, drums }: a song
//     made by Copy a whole song read back as timed notes on its own grid
//     ({ origin, step } seconds), the range fitting of its report undone
//   drumScores(ref, est) -> { kick, snare, hat }: p, r, f of each drum
//     ([{ on, drum }])
//
// Figures:
//   ONSET_S 0.05, PITCH 0.5 semitones (50 cents), OFFSET_SHARE 0.2,
//     OFFSET_MIN_S 0.05 [P: mir_eval transcription defaults,
//     https://mir-eval.readthedocs.io/stable/api/transcription.html, read
//     1 December 2026]
//   KEY weights 1, 0.5 (the fifth above), 0.3 (relative), 0.2 (parallel)
//     [P: MIREX key score, arXiv 1706.02921, read 1 December 2026]
//   TEMPO_OK 0.04 [A]: a tempo within 4% is right (the tolerance in common
//     use; not confirmed against a published source)
//   SCALE_RANGE 0.08, SCALE_STEP 0.002, MAX_SHIFT_S 5 [A]: the straight
//     line searched: a tempo up to 8% off, a start up to 5 s off
//   WINDOW_S 6, LOCAL_S 0.3, LOCAL_STEP 0.005, LOCAL_FEWEST 4 [A]: each 6 s
//     of the estimate moved by up to 0.3 s more where that matches more
//     notes, judged where it has 4 notes or more
//   TOP_TOGETHER 0.05 [A]: notes starting within 50 ms are struck together
//   BASS_UNDER 60 [A]: the bass line lies under C4
'use strict';

const ONSET_S = 0.05;
const PITCH = 0.5;
const OFFSET_SHARE = 0.2;
const OFFSET_MIN_S = 0.05;
const TEMPO_OK = 0.04;
const SCALE_RANGE = 0.08;
const SCALE_STEP = 0.002;
const MAX_SHIFT_S = 5;
const WINDOW_S = 6;
const LOCAL_S = 0.3;
const LOCAL_STEP = 0.005;
const LOCAL_FEWEST = 4;
const TOP_TOGETHER = 0.05;
const BASS_UNDER = 60;
const EPS = 1e-6;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const QUALITIES = [['maj', [0, 4, 7]], ['min', [0, 3, 7]], ['dim', [0, 3, 6]], ['aug', [0, 4, 8]]];

const pc = (p) => ((Math.round(p) % 12) + 12) % 12;
const byOn = (a, b) => a.on - b.on;

// The largest set of pairs (one estimated note to one known note) that
// `fits` allows: augmenting paths (Kuhn), the known notes searched only
// round each estimate's onset. -> how many pairs
function matchCount(ref, est, fits) {
  const r = ref.slice().sort(byOn);
  const e = est.slice().sort(byOn);
  const near = e.map((x) => {
    const out = [];
    let lo = 0;
    let hi = r.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (r[m].on < x.on - ONSET_S - EPS) lo = m + 1; else hi = m; }
    for (let i = lo; i < r.length && r[i].on <= x.on + ONSET_S + EPS; i++) if (fits(r[i], x)) out.push(i);
    return out;
  });
  const owner = new Int32Array(r.length).fill(-1);
  let count = 0;
  for (let j = 0; j < e.length; j++) {
    if (!near[j].length) continue;
    const seen = new Uint8Array(r.length);
    const tryIt = (k) => {
      for (const i of near[k]) {
        if (seen[i]) continue;
        seen[i] = 1;
        if (owner[i] < 0 || tryIt(owner[i])) { owner[i] = k; return true; }
      }
      return false;
    };
    if (tryIt(j)) count++;
  }
  return count;
}

function prf(matched, nRef, nEst) {
  if (!nRef && !nEst) return { p: 1, r: 1, f: 1 };
  const p = nEst ? matched / nEst : 0;
  const r = nRef ? matched / nRef : 0;
  return { p, r, f: p + r > 0 ? 2 * p * r / (p + r) : 0 };
}

function noteScores(ref, est) {
  const onset = (a, b) => Math.abs(a.on - b.on) <= ONSET_S + EPS;
  const pitch = (a, b) => onset(a, b) && Math.abs(a.pitch - b.pitch) <= PITCH + EPS;
  const off = (a, b) => pitch(a, b) && Math.abs(a.off - b.off) <= Math.max(OFFSET_SHARE * (a.off - a.on), OFFSET_MIN_S) + EPS;
  const chroma = (a, b) => onset(a, b) && pc(a.pitch) === pc(b.pitch);
  const main = prf(matchCount(ref, est, pitch), ref.length, est.length);
  return {
    ref: ref.length, est: est.length, p: main.p, r: main.r, f: main.f,
    fOff: prf(matchCount(ref, est, off), ref.length, est.length).f,
    fChroma: prf(matchCount(ref, est, chroma), ref.length, est.length).f
  };
}

// ---- chords ---------------------------------------------------------------

function chordOf(notes, from, to) {
  const w = new Array(12).fill(0);
  let low = null;
  for (const x of notes) {
    const d = Math.min(x.off, to) - Math.max(x.on, from);
    if (d <= EPS) continue;
    w[pc(x.pitch)] += d;
    if (low === null || x.pitch < low) low = x.pitch;
  }
  const used = w.filter((v) => v > 0).length;
  if (used < 2) return 'N';
  const all = w.reduce((a, b) => a + b, 0);
  let best = null;
  for (let root = 0; root < 12; root++) {
    QUALITIES.forEach(([q, steps], qi) => {
      let inside = 0;
      for (const s of steps) inside += w[(root + s) % 12];
      // Notes outside the triad count against it half as much; on a tie the
      // chord on the lowest note, then major before minor before the rest.
      const score = inside - 0.5 * (all - inside) + (root === pc(low) ? 1e-3 * all : 0) - 1e-6 * qi * all;
      if (w[root] > 0 && (!best || score > best.score)) best = { score, name: NAMES[root] + ':' + q };
    });
  }
  return best ? best.name : 'N';
}

function chordScore(ref, est, beats) {
  let same = 0;
  let count = 0;
  for (let i = 0; i + 1 < beats.length; i++) {
    count++;
    if (chordOf(ref, beats[i], beats[i + 1]) === chordOf(est, beats[i], beats[i + 1])) same++;
  }
  return { share: count ? same / count : 1, beats: count };
}

// ---- tempo and key --------------------------------------------------------

function tempoScore(refBpm, estBpm) {
  const ratio = estBpm / refBpm;
  const near = (x) => Math.abs(x - 1) <= TEMPO_OK + EPS;
  const ok = near(ratio);
  return { ratio, ok, octave: ok || near(ratio / 2) || near(ratio * 2) };
}

function keyScore(ref, est) {
  if (!ref || !est) return 0;
  const d = ((est.tonic - ref.tonic) % 12 + 12) % 12;
  if (ref.mode === est.mode) return d === 0 ? 1 : d === 7 ? 0.5 : 0;
  if (d === 0) return 0.2;
  if (ref.mode === 'major' && est.mode === 'minor' && d === 9) return 0.3;
  if (ref.mode === 'minor' && est.mode === 'major' && d === 3) return 0.3;
  return 0;
}

// ---- alignment ------------------------------------------------------------

function mapTime(map, t) {
  if (map.length === 1) return map[0][1] + (t - map[0][0]) * map.scale;
  if (t <= map[0][0]) return map[0][1] + (t - map[0][0]) * map.scale;
  for (let i = 1; i < map.length; i++) {
    if (t <= map[i][0]) {
      const a = map[i - 1];
      const b = map[i];
      return a[1] + (t - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
    }
  }
  const z = map[map.length - 1];
  return z[1] + (t - z[0]) * map.scale;
}

function warp(notes, map) {
  return notes.map((x) => {
    const y = Object.assign({}, x);
    y.on = mapTime(map, x.on);
    if (x.off !== undefined) y.off = Math.max(y.on + 1e-3, mapTime(map, x.off));
    return y;
  });
}

// Onsets matched with the same note name, est moved by t -> s * t + o.
function matchedAt(ref, est, s, o) {
  const moved = est.map((x) => ({ on: s * x.on + o, pitch: x.pitch }));
  return matchCount(ref, moved, (a, b) => Math.abs(a.on - b.on) <= ONSET_S + EPS && pc(a.pitch) === pc(b.pitch));
}

function align(ref, est, opts) {
  const o = opts || {};
  const range = o.scaleRange === undefined ? SCALE_RANGE : o.scaleRange;
  const maxShift = o.maxShift === undefined ? MAX_SHIFT_S : o.maxShift;
  const r = ref.slice().sort(byOn);
  const e = est.slice().sort(byOn);
  const none = () => { const map = [[0, 0]]; map.scale = 1; return { notes: est.slice(), map, scale: 1 }; };
  if (!r.length || !e.length) return none();
  // The straight line: for each scale, the offsets of every pair with the
  // same note name voted into 10 ms bins, the best 90 ms of votes taken.
  let best = null;
  const steps = Math.round(range / SCALE_STEP);
  for (let k = -steps; k <= steps; k++) {
    const s = 1 + k * SCALE_STEP;
    const votes = new Map();
    for (const x of e) {
      const at = s * x.on;
      let lo = 0;
      let hi = r.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (r[m].on < at - maxShift) lo = m + 1; else hi = m; }
      for (let i = lo; i < r.length && r[i].on <= at + maxShift; i++) {
        if (pc(r[i].pitch) !== pc(x.pitch)) continue;
        const bin = Math.round((r[i].on - at) / 0.01);
        votes.set(bin, (votes.get(bin) || 0) + 1);
      }
    }
    for (const [bin] of votes) {
      let sum = 0;
      for (let d = -4; d <= 4; d++) sum += votes.get(bin + d) || 0;
      if (!best || sum > best.sum || (sum === best.sum && Math.abs(k) < Math.abs(best.k))) best = { sum, k, s, o: bin * 0.01 };
    }
  }
  if (!best) return none();
  // The offset settled on the pairs it matches.
  let fine = { n: -1, o: best.o };
  for (let d = -0.05; d <= 0.05 + EPS; d += LOCAL_STEP) {
    const n = matchedAt(r, e, best.s, best.o + d);
    if (n > fine.n || (n === fine.n && Math.abs(d) < Math.abs(fine.o - best.o))) fine = { n, o: best.o + d };
  }
  const s = best.s;
  const o0 = fine.o;
  // Then a shift for each stretch, where it matches more.
  const knots = [];
  const end = e[e.length - 1].on;
  for (let c = e[0].on; c <= end + WINDOW_S / 2; c += WINDOW_S / 2) {
    const part = e.filter((x) => x.on >= c - WINDOW_S / 2 && x.on < c + WINDOW_S / 2);
    if (part.length < LOCAL_FEWEST) continue;
    let pick = { n: -1, d: 0 };
    for (let d = -LOCAL_S; d <= LOCAL_S + EPS; d += LOCAL_STEP) {
      const n = matchedAt(r, part, s, o0 + d);
      if (n > pick.n || (n === pick.n && Math.abs(d) < Math.abs(pick.d))) pick = { n, d };
    }
    knots.push([c, s * c + o0 + pick.d]);
  }
  const map = knots.length ? knots : [[0, o0]];
  map.scale = s;
  return { notes: warp(est, map), map, scale: s };
}

// ---- the parts of the known notes ----------------------------------------

function line(notes, pick) {
  const all = notes.slice().sort(byOn);
  const out = all.filter((x) => !all.some((y) => y !== x && pick(y.pitch, x.pitch) && y.on <= x.on + TOP_TOGETHER && y.off > x.on + TOP_TOGETHER));
  return out.map((x, i) => {
    const next = out.slice(i + 1).find((y) => y.on > x.on + EPS);
    return { on: x.on, off: next ? Math.min(x.off, next.on) : x.off, pitch: x.pitch };
  });
}
const topLine = (notes) => line(notes, (a, b) => a > b);
const bottomLine = (notes) => line(notes.filter((x) => x.pitch < BASS_UNDER), (a, b) => a < b);

// ---- a copied song -------------------------------------------------------

function songNotes(song, grid, report) {
  const shift = { tune: 0, bass: 0, chords: 0 };
  ((report && report.approximated) || []).forEach((a) => {
    if (a.id === 'range-up') shift[a.values.part] += 12 * a.values.n;
    if (a.id === 'range-down') shift[a.values.part] -= 12 * a.values.n;
  });
  const out = { tune: [], bass: [], chords: [], drums: [] };
  let base = 0;
  song.positions.forEach((at) => {
    const p = song.patterns[at];
    const time = (row) => grid.origin + (base + row) * grid.step;
    if (p.parts) {
      ['tune', 'bass', 'chords'].forEach((k) => (p.parts[k] || []).forEach((x) => out[k].push({ on: time(x.row), off: time(x.row + x.length), pitch: x.note - shift[k] })));
      (p.parts.drums || []).forEach((x) => out.drums.push({ on: time(x.row), drum: x.drum }));
    }
    base += p.rows;
  });
  return out;
}

function drumScores(ref, est) {
  const out = {};
  ['kick', 'snare', 'hat'].forEach((d) => {
    const a = ref.filter((x) => x.drum === d);
    const b = est.filter((x) => x.drum === d);
    out[d] = prf(matchCount(a, b, (x, y) => Math.abs(x.on - y.on) <= ONSET_S + EPS), a.length, b.length);
    out[d].ref = a.length;
    out[d].est = b.length;
  });
  return out;
}

module.exports = {
  noteScores, chordOf, chordScore, tempoScore, keyScore, align, warp, topLine, bottomLine, songNotes, drumScores,
  ONSET_S, NAMES
};
