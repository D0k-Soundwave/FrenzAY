// SPDX-License-Identifier: GPL-3.0-or-later
// Measures every sound of the library (the chip library and the earlier
// style designs), so sounds can be tuned and compared by measure rather than
// by eye. A dev tool: nothing here is shipped, and its output is never
// committed.
//
//   node scripts/measure-library-sounds.js [<file.json>]
//
// Each sound is played by the app's own planner and engine as on the 128K:
// one note held 1 s (HOLD frames at 50.02 frames a second) and heard for
// TAIL frames more, so its release is measured too. A melodic sound is
// played at C4; a drum or an effect of the chip library at its own pitch
// (the note its song played it, as the library's loudness is measured:
// tests/helpers/library-loudness.js). Read from the register frames, frame
// by frame, on the channel the note was given:
//   shape      its level, one hex digit a frame ('B' where the buzz is heard)
//   pitch      the tone's distance from the note, in cents, a frame (null
//              where the tone is off)
//   tone, hiss, buzz   how many frames each is heard on
//   buzzCents  the buzz's own pitch against the note it follows (or the
//              octave its ratio asks for), the largest in the note; null
//              where there is no buzz
//   start      the level jump from silence to the first frame heard
//   jump       the largest level jump from one frame to the next while the
//              note is held
//   end        the level jump at the note's end (the last held frame to the
//              first frame after it), and the largest jump from there to
//              silence
//   buzzEnd    the buzz heard on the last held frame
//   toneTail   and a frame heard after the note without the buzz
// And from the sound as heard, rendered in mono:
//   brightness the spectral centroid of the held second, in Hz
//   loudness   the loudest 0.4 s, in dBFS (library-loudness.js's measure)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const W = require('./wave-checks.js');

const HOLD = 50;        // [P: the shortlist page's held note, 50 frames, 1 s at 50.02]
const TAIL = 50;        // [A: long enough for the library's fades to reach silence or a held floor]
const NOTE = 60;        // C4, as D0k asked (8 December 2026)
const MACHINE = 'ZX128';
const SAMPLE_RATE = 44100;
const DRUMS = ['kick', 'snare', 'hat', 'effect'];
const ENV = 0x10;

// The note a library entry is measured at: C4, or a drum's own pitch.
function noteOf(entry) {
  if (entry && DRUMS.indexOf(entry.family) !== -1 && entry.range) return entry.range[0] + 12;
  return NOTE;
}

function framesOf(App, sound, note, hold) {
  const h = hold || HOLD;
  return App.allocator.plan({ machine: MACHINE, length: h + TAIL,
    parts: { tune: { sound: sound, loudness: 15, notes: [{ note: note, on: 0, off: h }] } } }).frames
    .map((f) => Array.prototype.slice.call(f));
}

// What one channel plays on one frame.
function read(r, c) {
  const vol = r[8 + c];
  const buzz = (vol & ENV) !== 0;
  const tone = ((r[7] >> c) & 1) === 0;
  const hiss = ((r[7] >> (c + 3)) & 1) === 0;
  const level = buzz ? 15 : vol & 15;
  const heard = buzz || (level > 0 && (tone || hiss));
  return { level: heard ? level : 0, buzz: heard && buzz, tone: heard && tone, hiss: heard && hiss,
    period: r[2 * c] | ((r[2 * c + 1] & 15) << 8), envPeriod: r[11] | (r[12] << 8), noisePeriod: r[6] & 31 };
}

// The channel the note was given: the one heard on most frames.
function channelOf(frames) {
  let best = 0;
  let most = -1;
  for (let c = 0; c < 3; c++) {
    const n = frames.filter((r) => read(r, c).level > 0).length;
    if (n > most) { most = n; best = c; }
  }
  return best;
}

function centroid(x, from, to) {
  const len = to - from;
  if (len <= 0) return 0;
  const s = W.spectrum(x, from, len, SAMPLE_RATE, len);
  let num = 0;
  let den = 0;
  for (let k = 1; k < s.power.length; k++) { num += k * s.binHz * s.power[k]; den += s.power[k]; }
  return den > 0 ? num / den : 0;
}

function loudestDb(x) {
  const n = x.length;
  const win = Math.round(0.4 * SAMPLE_RATE);
  const hop = Math.round(0.1 * SAMPLE_RATE);
  const sq = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sq[i + 1] = sq[i] + x[i] * x[i];
  let best = n <= win ? sq[n] / Math.max(1, n) : 0;
  for (let s = 0; s + win <= n; s += hop) best = Math.max(best, (sq[s + win] - sq[s]) / win);
  return best > 0 ? 10 * Math.log10(best) : -Infinity;
}

// The cents the buzz is from the pitch it should sound at: its own pitch
// from its period (a saw one ramp of 16 steps, a triangle two), against
// the pitch the channel plays on that frame (its tone period, which carries
// the sound's slide, vibrato and chord steps; the note where none is
// given) over the buzz's ratio (the pitch the ratio asks for, as the
// planner's tuning limit takes it), or the octave of that nearest.
function buzzCentsOf(App, envPeriod, shape, note, tonePeriod, ratio) {
  const core = App.core;
  const clock = core.CLOCKS[MACHINE];
  const hz = clock / ((shape === 10 || shape === 14 ? 512 : 256) * envPeriod);
  const want = (tonePeriod ? clock / (16 * tonePeriod) : core.noteToFrequency(note)) / (ratio || 1);
  const c = 1200 * Math.log2(hz / want);
  return c - 1200 * Math.round(c / 1200);
}

// Measures one sound at one note. `hold` is how long the note is held, in
// frames (HOLD unless given).
function measure(App, sound, note, hold) {
  const core = App.core;
  const h = hold || HOLD;
  const frames = framesOf(App, sound, note, h);
  const c = channelOf(frames);
  const rows = frames.map((r) => read(r, c));
  const toneP = core.periodForFrequency(core.noteToFrequency(note), core.CLOCKS[MACHINE]);
  const shape = rows.map((x) => (x.buzz ? 'B' : x.level.toString(16).toUpperCase())).join('');
  const pitch = rows.map((x) => (x.tone ? Math.round(1200 * Math.log2(toneP / x.period)) : null));
  const count = (k) => rows.filter((x) => x[k]).length;
  // Level jumps: from silence to the first frame heard, while held, at the
  // note's end, and from there down to silence.
  let start = 0;
  const first = rows.findIndex((x) => x.level > 0);
  if (first !== -1) start = rows[first].level - (first > 0 ? rows[first - 1].level : 0);
  let jump = 0;
  for (let f = Math.max(1, first + 1); f < h; f++) jump = Math.max(jump, Math.abs(rows[f].level - rows[f - 1].level));
  let end = rows[h - 1].level - (rows[h] ? rows[h].level : 0);
  for (let f = h + 1; f < rows.length; f++) end = Math.max(end, rows[f - 1].level - rows[f].level);
  // A buzz on the last held frame, and a frame heard after it without the buzz.
  const buzzEnd = rows[h - 1].buzz;
  const toneTail = buzzEnd && rows.slice(h).some((x) => x.level > 0 && !x.buzz);
  // The buzz's pitch, the furthest it strays from its note.
  const shapeNo = frames.reduce((s, r) => (r[13] !== 0xff && r[13] !== undefined ? r[13] & 15 : s), 8);
  let buzzCents = null;
  rows.forEach((x) => {
    if (!x.buzz || !x.envPeriod) return;
    const ct = buzzCentsOf(App, x.envPeriod, shapeNo, note, x.period, sound.buzz && sound.buzz.ratio);
    if (buzzCents === null || Math.abs(ct) > Math.abs(buzzCents)) buzzCents = ct;
  });
  const out = App.engine.renderOffline(frames, { rate: core.frameRate(MACHINE), sampleRate: SAMPLE_RATE,
    clock: core.CLOCKS[MACHINE], chipType: 'AY', stereo: 'MONO', machine: MACHINE });
  const heldTo = Math.round((h * SAMPLE_RATE) / core.frameRate(MACHINE));
  return {
    note: note, channel: c, shape: shape, pitch: pitch,
    tone: count('tone'), hiss: count('hiss'), buzz: count('buzz'),
    buzzCents: buzzCents === null ? null : Math.round(buzzCents * 10) / 10,
    start: start, jump: jump, end: end, buzzEnd: buzzEnd, toneTail: toneTail,
    brightness: Math.round(centroid(out.left, 0, Math.min(heldTo, out.left.length))),
    loudness: Math.round(loudestDb(out.left) * 100) / 100,
    samples: out.left
  };
}

// Every library sound, measured: { id: { family, name, earlier, ...measure } }.
function measureLibrary(App) {
  const lib = App.presets.library;
  const earlier = {};
  lib.families.forEach((f) => { if (f.earlier && !f.kits) f.sounds.forEach((id) => { earlier[id] = f.id; }); });
  const out = {};
  Object.keys(lib.sounds).forEach((id) => {
    const e = lib.sounds[id];
    const m = measure(App, e.sound, noteOf(e));
    delete m.samples;
    out[id] = Object.assign({ id: id, name: e.name, family: e.family, earlier: !!earlier[id] }, m);
  });
  return out;
}

// ---- The no-distortion rules for a style design (style-palettes.md 1 and
// 6; D0k, 8 December 2026).
//
// The part each design is used on, as style-palettes.md 3 names it (its
// first use where it names more than one): the Tune's sounds are leads, the
// Chords' pads, the Bass's basses; a one-off effect is an effect.
const ROLES = {
  lead: ['softLead', 'squareLead', 'staccatoPluck', 'vibratoLead', 'slideLead', 'leadGuitar', 'flute', 'oboe', 'violin', 'fiddle',
    'tinWhistle', 'musicBox', 'celesta', 'sunsetBell', 'outrunLead', 'darkLead', 'ghostWail', 'beacon', 'tranceLead', 'trumpet',
    'saxophone', 'harmonica', 'rockOrgan', 'vibraphone', 'tubularBell', 'clavinet', 'trillTone', 'cutGrace'],
  pad: ['piano', 'electricPiano', 'majorArpeggio', 'powerChord', 'overdrivenGuitar', 'stringSection', 'pizzicatoStrings', 'accordion',
    'harp', 'neonPad', 'coldPad', 'cathedralOrgan', 'starPad', 'slowArpeggioPad', 'arpPluck', 'chordStab', 'harpsichord', 'churchOrgan',
    'tremoloOrgan', 'frenchHorn', 'trombone', 'mutedGuitar', 'honkyTonk', 'lofiKeys', 'organBubble'],
  bass: ['bassFingered', 'bassPicked', 'cello', 'steelGuitar', 'softOrgan', 'uprightBass', 'octaveBass', 'postPunkBass', 'pulseBass',
    'buzzChorus', 'sawBuzzBass', 'bassoon', 'tuba', 'slapBass', 'softBuzzBass', 'drone', 'spaceDrone', 'palmChug',
    'tunedTimpani'],
  effect: ['transmission', 'alarm', 'sweep']
  // The Vinyl crackle, a drum by design, is the Lo-fi kit's (8 December 2026);
  // the Octave buzz bass is out of the library (D0k's marks, 8 December 2026).
};
const roleOf = (id) => Object.keys(ROLES).find((r) => ROLES[r].indexOf(id) !== -1) || null;
// The note a role's level is measured at, as the chip library's families
// are (tests/helpers/library-loudness.js: lead C5, bass C2, pad C4); an
// effect at the bottom of its range and an octave up.
const ROLE_NOTE = { lead: 72, bass: 36, pad: 60 };
// Each family's level in dBFS, the chip library's [M: tests/unit/presets/
// library-loudness.test.js, measured 5 December 2026].
const FAMILY_LEVEL = { lead: -29, bass: -30, pad: -27, effect: -29 };
// No click: no level jump of more than 6 steps from one frame to the next,
// while the note is held or as it ends. D0k's rule (8 December 2026) says
// "on start or end"; the jump from silence to a note's first frame is not
// held to it here, a reading awaiting his ruling: of the chip library's
// sounds, picked by his ear, 28 of 29 leads, 24 of 25 basses and 18 of 18
// pads start more than 6 above silence [M: this helper, 8 December 2026],
// so holding the start to 6 would ramp every design in over two frames.
const CLICK_STEPS = 6;

function roleNote(entry, role) {
  if (ROLE_NOTE[role] !== undefined) return ROLE_NOTE[role];
  return entry.range ? entry.range[0] + 12 : NOTE;
}

// The furthest a sound's buzz strays, in cents, over every note of a range
// held 1 s (so a late vibrato and a slow drift are heard), where the buzz is
// heard (null where it is never heard).
function buzzAcross(App, sound, range) {
  let worst = null;
  for (let n = range[0]; n <= range[1]; n++) {
    const frames = framesOf(App, sound, n, HOLD);
    const c = channelOf(frames);
    const shape = frames.reduce((s, r) => (r[13] !== 0xff ? r[13] & 15 : s), 8);
    frames.forEach((r) => {
      const x = read(r, c);
      if (!x.buzz || !x.envPeriod) return;
      const ct = buzzCentsOf(App, x.envPeriod, shape, n, x.period, sound.buzz && sound.buzz.ratio);
      if (worst === null || Math.abs(ct) > Math.abs(worst)) worst = ct;
    });
  }
  return worst;
}

// The level step (whole steps of its own volume line) that brings a
// sound's loudness nearest its family's level, within its room.
function bestStep(App, sound, note, role) {
  const room = roomOf(sound.volume);
  const target = FAMILY_LEVEL[role];
  let best = { step: 0, loudness: measureLoudness(App, sound, note) };
  for (let s = room.down; s <= room.up; s++) {
    if (s === 0) continue;
    const l = measureLoudness(App, shiftLine(App, sound, s), note);
    if (Math.abs(l - target) < Math.abs(best.loudness - target) - 1e-9) best = { step: s, loudness: l };
  }
  return best;
}
// A sound with its own volume line moved by whole steps, its Lite's left
// as it is (each is levelled on its own).
function shiftLine(App, sound, step) {
  return Object.assign({}, sound, { volume: App.presets.shiftLevel({ volume: sound.volume }, step).volume });
}
function roomOf(volume) {
  let most = 0;
  for (const ch of volume.replace(/\|/g, '')) most = Math.max(most, parseInt(ch, 16));
  return { down: Math.min(0, -(most - 1)), up: 15 - most };
}
function measureLoudness(App, sound, note) {
  const core = App.core;
  const frames = framesOf(App, sound, note);
  const out = App.engine.renderOffline(frames, { rate: core.frameRate(MACHINE), sampleRate: SAMPLE_RATE,
    clock: core.CLOCKS[MACHINE], chipType: 'AY', stereo: 'MONO', machine: MACHINE });
  return loudestDb(out.left);
}

// What breaks the rules, as a list of words (empty where none):
//   'hiss'        a melodic sound (or its Lite) with hiss
//   'no lite'     a buzz with no tone-only version covering it
//   'buzz N'      a buzz heard N cents from its note
//   'click N'     a level jump of N steps (held or at the end), sound or Lite
//   'tail'        a buzz sound's release heard on the tone after the buzz
//   'level N'     N dB below its family's level where a whole step up would be
//                 nearer; a louder sound is no fault (loud is good: no sound is
//                 made quieter to meet a rule, D0k, 8 December 2026)
// `nearDb` is how near a level must be (half a level step at the top).
function faults(App, entry, role, nearDb) {
  const out = [];
  const sound = entry.sound;
  const note = roleNote(entry, role);
  if (sound.buzz && !sound.lite) return ['no lite'];
  const m = measure(App, sound, note);
  const lite = sound.lite ? measure(App, sound.lite, note) : null;
  if (role !== 'effect' && role !== 'drum' && (m.hiss > 0 || (lite && lite.hiss > 0))) out.push('hiss');
  if (sound.buzz) {
    if (!sound.lite || !App.core.liteCoversBuzz(sound)) out.push('no lite');
    const worst = buzzAcross(App, sound, entry.range || [note, note]);
    if (worst !== null && Math.abs(worst) > App.core.BUZZ_TUNING_CENTS) out.push('buzz ' + Math.round(worst));
  }
  [m, lite].forEach((x) => {
    if (!x) return;
    // A buzz sound's release is cut, as its design's is, or keeps the buzz
    // to the end; never played on the tone after the buzz (D0k's ruling, 8
    // December 2026): from a held last frame with the buzz, the cut is not
    // a click, and a frame heard without the buzz after it is a 'tail'.
    if (x.toneTail) out.push('tail');
    const most = x.buzzEnd ? x.jump : Math.max(x.jump, x.end);
    if (most > CLICK_STEPS) out.push('click ' + most);
  });
  // The level: the sound as heard where its volume line sets it, and the Lite.
  [[sound, m], [sound.lite, lite]].forEach((pair) => {
    if (!pair[0] || !pair[1]) return;
    if (pair[0] === sound && m.buzz > m.shape.length / 4) return;  // its buzz, not its volume line, is heard
    const target = FAMILY_LEVEL[role];
    if (target === undefined) return;
    const now = pair[1].loudness;
    if (now >= target - nearDb) return;
    const b = bestStep(App, pair[0], note, role);
    if (b.step > 0) out.push('level ' + (now - target).toFixed(1) + (pair[0] === sound ? '' : ' lite'));
  });
  return out;
}

// ---- How far apart two sounds are, from their measures: 0 the same, 1 as
// far as the measures go. The mean of four parts, each 0 to 1 [A: equal
// weights, as nothing measured says one matters more]:
//   level   the mean level difference frame by frame, over 15 (a buzz 15)
//   pitch   the mean pitch difference on the frames both play a tone, over
//           an octave, at most 1
//   mix     the difference in the shares of tone, hiss and buzz over the
//           frames heard, the three added and halved, at most 1
//   bright  the brightness difference in octaves, over 2, at most 1
function levelsOf(m) { return m.shape.split('').map((c) => (c === 'B' ? 15 : parseInt(c, 16))); }
function distance(a, b) {
  const la = levelsOf(a);
  const lb = levelsOf(b);
  const n = Math.max(la.length, lb.length);
  let level = 0;
  for (let i = 0; i < n; i++) level += Math.abs((la[i] || 0) - (lb[i] || 0));
  level /= n * 15;
  let pitch = 0;
  let both = 0;
  for (let i = 0; i < n; i++) {
    if (a.pitch[i] === null || a.pitch[i] === undefined || b.pitch[i] === null || b.pitch[i] === undefined) continue;
    pitch += Math.abs(a.pitch[i] - b.pitch[i]);
    both++;
  }
  pitch = both ? Math.min(1, pitch / both / 1200) : 0;
  const heard = (m) => Math.max(1, levelsOf(m).filter((v) => v > 0).length);
  const share = (m, k) => m[k] / heard(m);
  const mix = Math.min(1, (Math.abs(share(a, 'tone') - share(b, 'tone')) + Math.abs(share(a, 'hiss') - share(b, 'hiss')) +
    Math.abs(share(a, 'buzz') - share(b, 'buzz'))) / 2);
  const bright = a.brightness > 0 && b.brightness > 0 ? Math.min(1, Math.abs(Math.log2(a.brightness / b.brightness)) / 2) : 1;
  return (level + pitch + mix + bright) / 4;
}

// Groups by complete linkage: the two groups whose furthest members are
// nearest are joined, until `k` groups are left, or until no two groups are
// within `most`. -> { groups: [[index, ...], ...], cut } where `cut` is the
// distance of the last join made.
function cluster(items, dist, opts) {
  const o = opts || {};
  const d = items.map((a) => items.map((b) => dist(a, b)));
  let groups = items.map((x, i) => [i]);
  let cut = 0;
  const far = (g, h) => { let m = 0; g.forEach((i) => h.forEach((j) => { m = Math.max(m, d[i][j]); })); return m; };
  while (groups.length > (o.k || 1)) {
    let best = null;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const f = far(groups[i], groups[j]);
        if (!best || f < best.f) best = { i: i, j: j, f: f };
      }
    }
    if (o.most !== undefined && best.f > o.most) break;
    cut = best.f;
    groups[best.i] = groups[best.i].concat(groups[best.j]);
    groups.splice(best.j, 1);
  }
  return { groups: groups, cut: cut };
}

module.exports = { distance, cluster, measure, measureLibrary, noteOf, framesOf, read, channelOf, faults, bestStep, shiftLine, buzzAcross, roleOf, roleNote,
  ROLES, ROLE_NOTE, FAMILY_LEVEL, CLICK_STEPS, HOLD, TAIL, NOTE, MACHINE, SAMPLE_RATE };

if (require.main === module) {
  const { loadApp } = require('./app-loader.js');
  const App = loadApp();
  const run = (rel) => (0, eval)(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'));
  ['src/presets/part-sounds.js', 'src/presets/chip-library.js', 'src/presets/sound-library.js'].forEach((f) => { if (!App.files.start.includes(f)) run(f); });
  const all = measureLibrary(App);
  const file = process.argv[2] || path.join('capture-out', 'library-sounds.json');
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(all, null, 1));
  console.log(Object.keys(all).length + ' sounds measured -> ' + file);
}
