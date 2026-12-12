// SPDX-License-Identifier: GPL-3.0-or-later
// Format audit: what the scene's PT3, STC, SQT and STP files use, against
// what the app writes and can hold. A development tool only; nothing of it ships.
//
// The scanners read the bytes themselves, from docs/specs/pt3-spec.md
// (sections 2 to 6) and docs/specs/stc-spec.md (sections 3 to 7), not
// through the app's readers, so they see every byte form a file uses
// (an envelope started with or without a sample, shape 15 beside 4,
// markers 6 and 7) before any reader maps it to the song model.
//
// Then every shipped song is exported to PT3 on the 128K and the Pentagon,
// the way the export dialog asks, and the same scanner reads those files.
// The app writes no STC. What the song model holds of each feature is
// stated in the feature list below, from the readers' own rules.
//
//   node scripts/format-audit.js <scene songs folder> <output folder>
'use strict';
const fs = require('node:fs');
const path = require('node:path');

// ------------------------------------------------------------------ PT3

const PT3_SIGNATURES = ['ProTracker 3.', 'Vortex Tracker II 1.0 module: '];
const UNSET = 0;   // a channel's line spacing before any 0xB1 (spec section 17.1)

function startsWith(b, text) {
  if (b.length < text.length) return false;
  for (let i = 0; i < text.length; i++) if (b[i] !== text.charCodeAt(i)) return false;
  return true;
}
const signed16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
const signed8 = (v) => (v >= 0x80 ? v - 0x100 : v);

// Every byte form and value a PT3 file uses, counted over the patterns its
// positions play (each pattern once) and the samples and ornaments those
// patterns choose. -> a record, or { format, error } when the bytes do not
// read as a PT3.
function scanPT3(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const rec = { format: 'PT3', size: b.length };
  try {
    if (b.length < 0xca || !PT3_SIGNATURES.some((s) => startsWith(b, s))) throw new Error('not a PT3 file');
    const at = (i) => { if (i < 0 || i >= b.length) throw new Error('ends before its data'); return b[i]; };
    const word = (i) => at(i) | (at(i + 1) << 8);
    rec.vortex = startsWith(b, PT3_SIGNATURES[1]);
    const vc = b[0x0d];
    rec.version = !rec.vortex && vc >= 0x30 && vc <= 0x39 ? vc - 0x30 : 6;
    rec.noteTable = b[0x63];
    rec.speed = b[0x64];
    rec.loopPosition = b[0x66];
    const patternTable = word(0x67);
    const positions = [];
    for (let p = 0xc9; ; p++) { const v = at(p); if (v === 0xff) break; positions.push(Math.floor(v / 3)); }
    rec.positions = positions.length;
    const order = [];
    positions.forEach((n) => { if (!order.includes(n)) order.push(n); });
    rec.patterns = order.length;

    const c = {
      notes: 0, noteMin: Infinity, noteMax: -Infinity, noteOff: 0, endLine: 0, sample: 0, ornament: 0, ornamentSample: 0,
      envSample: 0, envOnly: 0, envOffSample: 0, envOff: 0, noise: 0, noiseValues: [], volume: 0, volumeValues: [],
      spacing: 0, spacingValues: [], shapes: {}, envPeriods: [], unusedBytes: 0, midLineZero: 0,
      marker6: 0, marker7: 0, multiEffectLines: 0, reliesUnset: false, sampleZero: false
    };
    const fx = { slideDown: [], slideUp: [], portamento: [], samplePosition: [], ornamentPosition: [], onOff: [], envelopeSlide: [], speed: [] };
    const samplesUsed = new Set();
    const ornamentsUsed = new Set();
    rec.patternRows = [];
    const carried = [UNSET, UNSET, UNSET];
    for (const n of order) {
      const record = patternTable + 6 * n;
      for (let ch = 0; ch < 3; ch++) {
        let pos = word(record + ch * 2);
        let rows = 0;
        let lines = 0;
        for (;;) {
          if (at(pos) === 0x00) break;
          if (lines++ > 4096) throw new Error('a channel does not end');
          const markers = [];
          let ended = false;
          while (!ended) {
            const v = at(pos++);
            if (v === 0x00) c.midLineZero++;
            else if (v <= 0x09) markers.push(v);
            else if (v <= 0x0f) c.unusedBytes++;
            else if (v === 0x10) { c.envOffSample++; useSample(at(pos++) >> 1); }
            else if (v <= 0x1f) { c.envSample++; shape(v & 0x0f, (at(pos) << 8) | at(pos + 1)); pos += 2; useSample(at(pos++) >> 1); }
            else if (v <= 0x3f) { c.noise++; c.noiseValues.push(v - 0x20); }
            else if (v <= 0x4f) { c.ornament++; ornamentsUsed.add(v & 0x0f); }
            else if (v <= 0xaf) { c.notes++; c.noteMin = Math.min(c.noteMin, v - 0x50); c.noteMax = Math.max(c.noteMax, v - 0x50); ended = true; }
            else if (v === 0xb0) c.envOff++;
            else if (v === 0xb1) { const s = at(pos++); c.spacing++; c.spacingValues.push(s); carried[ch] = Math.max(1, s); }
            else if (v <= 0xbf) { c.envOnly++; shape(v - 0xb1, (at(pos) << 8) | at(pos + 1)); pos += 2; }
            else if (v === 0xc0) { c.noteOff++; ended = true; }
            else if (v <= 0xcf) { c.volume++; c.volumeValues.push(v & 0x0f); }
            else if (v === 0xd0) { c.endLine++; ended = true; }
            else if (v <= 0xef) { c.sample++; useSample(v - 0xd0); }
            else { c.ornamentSample++; ornamentsUsed.add(v & 0x0f); useSample(at(pos++) >> 1); }
          }
          if (markers.length > 1) c.multiEffectLines++;
          for (let m = markers.length - 1; m >= 0; m--) {
            const k = markers[m];
            if (k === 1) {
              const e = { delay: at(pos), step: signed16(at(pos + 1) | (at(pos + 2) << 8)) };
              (e.step > 0 ? fx.slideUp : fx.slideDown).push(e); pos += 3;
            } else if (k === 2) { fx.portamento.push({ delay: at(pos), step: Math.abs(signed16(at(pos + 3) | (at(pos + 4) << 8))) }); pos += 5; }
            else if (k === 3) fx.samplePosition.push({ value: at(pos++) });
            else if (k === 4) fx.ornamentPosition.push({ value: at(pos++) });
            else if (k === 5) { fx.onOff.push({ on: at(pos), off: at(pos + 1) }); pos += 2; }
            else if (k === 6) c.marker6++;
            else if (k === 7) c.marker7++;
            else if (k === 8) {
              fx.envelopeSlide.push({ delay: at(pos), step: signed16(at(pos + 1) | (at(pos + 2) << 8)) }); pos += 3;
            } else if (k === 9) fx.speed.push({ value: at(pos++) });
          }
          if (carried[ch] === UNSET) c.reliesUnset = true;
          rows += carried[ch] === UNSET ? 1 : carried[ch];
        }
        if (ch === 0) rec.patternRows.push(rows);
      }
    }
    function shape(s, period) { c.shapes[s] = (c.shapes[s] || 0) + 1; c.envPeriods.push(period); }
    function useSample(n) { if (n === 0) c.sampleZero = true; else samplesUsed.add(n); }

    rec.samples = [...samplesUsed].sort((x, y) => x - y).map((n) => readSample(word(0x69 + n * 2), at));
    rec.ornaments = [...ornamentsUsed].filter((n) => n > 0).sort((x, y) => x - y).map((n) => readOrnament(word(0xa9 + n * 2), at));
    const zero = word(0xa9);
    rec.ornamentZeroNotEmpty = zero !== 0 && (() => { const o = readOrnament(zero, at); return o.steps.some((s) => s !== 0); })();
    rec.commands = c;
    rec.effects = fx;
  } catch (e) {
    return { format: 'PT3', size: b.length, error: e.message };
  }
  return rec;
}

// A PT3 sample (spec section 3): what its lines use.
function readSample(pointer, at) {
  if (pointer === 0) return { missing: true, length: 0, loop: 0, lines: {} };
  const loop = at(pointer);
  const length = at(pointer + 1);
  const l = { tone: 0, toneOff: 0, noise: 0, env: 0, toneOffset: 0, noiseOffset: 0, envOffset: 0, accTone: 0, accOffset: 0, volUp: 0, volDown: 0, silent: 0 };
  for (let i = 0; i < length; i++) {
    const b0 = at(pointer + 2 + i * 4);
    const b1 = at(pointer + 3 + i * 4);
    const pitch = signed16(at(pointer + 4 + i * 4) | (at(pointer + 5 + i * 4) << 8));
    let offset = (b0 >> 1) & 0x1f;
    if (offset >= 16) offset -= 32;
    const noise = (b1 & 0x80) === 0;
    if ((b1 & 0x10) === 0) l.tone++; else l.toneOff++;
    if (noise) l.noise++;
    if ((b0 & 0x01) === 0) l.env++;
    if (pitch !== 0) l.toneOffset++;
    if (offset !== 0) { if (noise) l.noiseOffset++; else l.envOffset++; }
    if (b1 & 0x40) l.accTone++;
    if (b1 & 0x20) l.accOffset++;
    if (b0 & 0x80) { if (b0 & 0x40) l.volUp++; else l.volDown++; }
    if ((b1 & 0x0f) === 0) l.silent++;
  }
  return { length: length, loop: loop, lines: l };
}

// A PT3 ornament (spec section 4).
function readOrnament(pointer, at) {
  if (pointer === 0) return { missing: true, length: 0, loop: 0, steps: [] };
  const loop = at(pointer);
  const length = at(pointer + 1);
  const steps = [];
  for (let i = 0; i < length; i++) steps.push(signed8(at(pointer + 2 + i)));
  return { length: length, loop: loop, steps: steps };
}

// ------------------------------------------------------------------ STC

// The same for a compiled STC file, by the readings stc-spec.md section 10
// settled (offsets from the file's start, positions count less one,
// pattern number then transposition, skip bytes 0xA1 to 0xE0).
function scanSTC(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const rec = { format: 'STC', size: b.length };
  try {
    if (b.length < 27 + 99) throw new Error('too short for an STC file');
    const at = (i) => { if (i < 0 || i >= b.length) throw new Error('ends before its data'); return b[i]; };
    const word = (i) => at(i) | (at(i + 1) << 8);
    rec.speed = b[0];
    const positionsAt = word(1);
    const ornamentsAt = word(3);
    const patternsAt = word(5);
    const samples = {};
    for (let s = 27; s + 99 <= positionsAt; s += 99) {
      const lines = [];
      for (let l = 0; l < 32; l++) lines.push([at(s + 1 + l * 3), at(s + 2 + l * 3), at(s + 3 + l * 3)]);
      samples[at(s)] = { lines: lines, repeat: at(s + 97), length: at(s + 98) };
    }
    const count = at(positionsAt) + 1;
    const positions = [];
    for (let p = 0; p < count; p++) positions.push({ pattern: at(positionsAt + 1 + p * 2), transposition: signed8(at(positionsAt + 2 + p * 2)) });
    rec.positions = count;
    rec.transpositions = positions.filter((p) => p.transposition !== 0).map((p) => p.transposition);
    const ornaments = {};
    for (let o = ornamentsAt; o + 33 <= patternsAt; o += 33) {
      const steps = [];
      for (let i = 0; i < 32; i++) steps.push(signed8(at(o + 1 + i)));
      ornaments[at(o)] = steps;
    }
    const table = {};
    for (let e = patternsAt; ; e += 7) {
      const n = at(e);
      if (n === 255) break;
      table[n] = [word(e + 1), word(e + 3), word(e + 5)];
    }
    const order = [];
    positions.forEach((p) => { if (!order.includes(p.pattern)) order.push(p.pattern); });
    rec.patterns = order.length;
    const c = {
      notes: 0, noteMin: Infinity, noteMax: -Infinity, rest: 0, empty: 0, sample: 0, ornament: 0, ornamentOff: 0, envOff: 0,
      shapes: {}, envPeriods: [], skip: 0, skipValues: [], unusedBytes: 0, sampleZero: false
    };
    const samplesUsed = new Set();
    const ornamentsUsed = new Set();
    rec.patternRows = [];
    for (const n of order) {
      if (!table[n]) throw new Error('a position names a pattern the file does not have');
      for (let ch = 0; ch < 3; ch++) {
        let pos = table[n][ch];
        let skip = 0;
        let rows = 0;
        for (let guard = 0; ; guard++) {
          if (guard > 8192) throw new Error('a channel does not end');
          const v = at(pos++);
          if (v === 0xff) break;
          if (v <= 0x5f) { c.notes++; c.noteMin = Math.min(c.noteMin, v); c.noteMax = Math.max(c.noteMax, v); rows += 1 + skip; }
          else if (v <= 0x6f) { c.sample++; if (v === 0x60) c.sampleZero = true; else samplesUsed.add(v - 0x60); }
          else if (v <= 0x7f) { if (v === 0x70) c.ornamentOff++; else { c.ornament++; ornamentsUsed.add(v - 0x70); } }
          else if (v === 0x80) { c.rest++; rows += 1 + skip; }
          else if (v === 0x81) { c.empty++; rows += 1 + skip; }
          else if (v === 0x82) c.envOff++;
          else if (v <= 0x8e) { const s = v - 0x80; c.shapes[s] = (c.shapes[s] || 0) + 1; c.envPeriods.push(at(pos++)); }
          else if (v >= 0xa1 && v <= 0xe0) { skip = v - 0xa1; c.skip++; c.skipValues.push(skip); }
          else c.unusedBytes++;
        }
        if (ch === 0) rec.patternRows.push(rows);
      }
    }
    rec.samples = [...samplesUsed].sort((x, y) => x - y).map((n) => stcSample(samples[n]));
    rec.ornaments = [...ornamentsUsed].sort((x, y) => x - y).map((n) => ({ steps: ornaments[n] || [] }));
    rec.commands = c;
  } catch (e) {
    return { format: 'STC', size: b.length, error: e.message };
  }
  return rec;
}

// An STC sample (spec section 4): what its 32 lines use.
function stcSample(s) {
  if (!s) return { missing: true, repeat: 0, length: 0, lines: {} };
  const l = { toneOff: 0, noise: 0, noisePeriod: 0, shiftAdd: 0, shiftSub: 0, silent: 0 };
  s.lines.forEach(([x, y, z]) => {
    const shift = ((x & 0xf0) << 4) | z;
    if (y & 0x40) l.toneOff++;
    if ((y & 0x80) === 0) { l.noise++; if ((y & 0x1f) !== 0) l.noisePeriod++; }
    if (shift !== 0) { if (y & 0x20) l.shiftAdd++; else l.shiftSub++; }
    if ((x & 0x0f) === 0) l.silent++;
  });
  return { repeat: s.repeat, length: s.length, lines: l };
}

// ------------------------------------------------------------------ features

const anySample = (r, f) => (r.samples || []).some((s) => !s.missing && f(s));
const anyOrnament = (r, f) => (r.ornaments || []).some((o) => !o.missing && f(o));
const fxList = (r, k) => (r.effects ? r.effects[k] : []);
const proFits = (e) => (e.delay === undefined || e.delay <= 15) && Math.abs(e.step === undefined ? e.value : e.step) <= 255;

// What the song model holds of a feature, from the readers' own rules
// (src/formats/pt3.js, src/formats/stc.js and the specs):
//   holds        read into the song model as it is
//   equivalent   read as something that plays the same (noted)
//   cannot       the model cannot hold it; the reader repairs or drops it
//   none         has no effect on playback, nothing to hold
// pro: how the Pro grid shows it (the tracker model's effect places:
// x one hex digit, yz two).
// values: list of numbers the detail column summarises, per record.
const PT3_FEATURES = [
  // header and structure
  { id: 'pt3.vortex', kind: 'form', group: 'header', label: 'Saved by Vortex Tracker II (its signature)', has: (r) => r.vortex, model: 'equivalent', note: 'read as version 6' },
  { id: 'pt3.loop-after-start', group: 'structure', label: 'Loop position after the first position', has: (r) => r.loopPosition > 0, model: 'holds', values: (r) => [r.loopPosition] },
  { id: 'pt3.pattern-shorter-64', group: 'structure', label: 'A pattern shorter than 64 rows', has: (r) => r.patternRows.some((n) => n < 64), model: 'holds', values: (r) => r.patternRows.filter((n) => n < 64) },
  { id: 'pt3.pattern-64', group: 'structure', label: 'A pattern of exactly 64 rows', has: (r) => r.patternRows.some((n) => n === 64), model: 'holds' },
  { id: 'pt3.pattern-longer-64', group: 'structure', label: 'A pattern longer than 64 rows', has: (r) => r.patternRows.some((n) => n > 64), model: 'holds', values: (r) => r.patternRows.filter((n) => n > 64) },
  { id: 'pt3.pattern-longer-256', group: 'structure', label: 'A pattern longer than 256 rows', has: (r) => r.patternRows.some((n) => n > 256), model: 'cannot', note: 'the reader cuts it at 256 rows' },
  { id: 'pt3.spacing-over-1', kind: 'form', group: 'structure', label: 'Line spacing (B1) above 1', has: (r) => r.commands.spacingValues.some((v) => v > 1), model: 'equivalent', note: 'read as rows with empty rows between', values: (r) => r.commands.spacingValues.filter((v) => v > 1) },
  { id: 'pt3.spacing-varies', kind: 'form', group: 'structure', label: 'Line spacing set to two or more values in one song', has: (r) => new Set(r.commands.spacingValues).size > 1, model: 'equivalent', note: 'read as rows with empty rows between' },
  { id: 'pt3.spacing-unset', kind: 'form', group: 'structure', label: 'A channel ends a line before any line spacing is set', has: (r) => r.commands.reliesUnset, model: 'equivalent', note: 'read as spec 17.1 reading 14 (silent until set)' },
  // samples
  { id: 'pt3.sample-tone-offset', group: 'samples', label: 'Sample tone offset (pitch per line)', has: (r) => anySample(r, (s) => s.lines.toneOffset > 0), model: 'holds' },
  { id: 'pt3.sample-acc-tone', group: 'samples', label: 'Sample tone offset accumulates', has: (r) => anySample(r, (s) => s.lines.accTone > 0), model: 'holds' },
  { id: 'pt3.sample-noise', group: 'samples', label: 'Sample line with noise on', has: (r) => anySample(r, (s) => s.lines.noise > 0), model: 'holds' },
  { id: 'pt3.sample-noise-offset', group: 'samples', label: 'Sample noise offset', has: (r) => anySample(r, (s) => s.lines.noiseOffset > 0), model: 'holds' },
  { id: 'pt3.sample-env-offset', group: 'samples', label: 'Sample envelope offset', has: (r) => anySample(r, (s) => s.lines.envOffset > 0), model: 'holds' },
  { id: 'pt3.sample-acc-offset', group: 'samples', label: 'Sample noise or envelope offset accumulates', has: (r) => anySample(r, (s) => s.lines.accOffset > 0), model: 'holds' },
  { id: 'pt3.sample-vol-up', group: 'samples', label: 'Sample volume slide up', has: (r) => anySample(r, (s) => s.lines.volUp > 0), model: 'holds' },
  { id: 'pt3.sample-vol-down', group: 'samples', label: 'Sample volume slide down', has: (r) => anySample(r, (s) => s.lines.volDown > 0), model: 'holds' },
  { id: 'pt3.sample-tone-off', group: 'samples', label: 'Sample line with tone off', has: (r) => anySample(r, (s) => s.lines.toneOff > 0), model: 'holds' },
  { id: 'pt3.sample-env', group: 'samples', label: 'Sample line that lets the envelope through', has: (r) => anySample(r, (s) => s.lines.env > 0), model: 'holds' },
  { id: 'pt3.sample-loop-early', group: 'samples', label: 'Sample loops back before its last line', has: (r) => anySample(r, (s) => s.loop < s.length - 1), model: 'holds' },
  { id: 'pt3.sample-over-32', group: 'samples', label: 'Sample longer than 32 lines', has: (r) => anySample(r, (s) => s.length > 32), model: 'holds', values: (r) => r.samples.filter((s) => s.length > 32).map((s) => s.length) },
  { id: 'pt3.samples-over-16', group: 'samples', label: 'More than 16 samples used', has: (r) => r.samples.length > 16, model: 'holds', values: (r) => [r.samples.length] },
  { id: 'pt3.sample-zero', group: 'samples', label: 'Sample 0 chosen', has: (r) => r.commands.sampleZero, model: 'cannot', note: 'the reader uses sample 1' },
  // ornaments
  { id: 'pt3.ornament', group: 'ornaments', label: 'Ornaments used', has: (r) => r.ornaments.length > 0, model: 'holds', values: (r) => [r.ornaments.length] },
  { id: 'pt3.ornament-negative', group: 'ornaments', label: 'Ornament with a step below 0', has: (r) => anyOrnament(r, (o) => o.steps.some((s) => s < 0)), model: 'holds' },
  { id: 'pt3.ornament-wide', group: 'ornaments', label: 'Ornament step more than 12 semitones away', has: (r) => anyOrnament(r, (o) => o.steps.some((s) => Math.abs(s) > 12)), model: 'holds' },
  { id: 'pt3.ornament-loop-early', group: 'ornaments', label: 'Ornament loops back before its last step', has: (r) => anyOrnament(r, (o) => o.loop < o.length - 1), model: 'holds' },
  { id: 'pt3.ornament-over-32', group: 'ornaments', label: 'Ornament longer than 32 steps', has: (r) => anyOrnament(r, (o) => o.length > 32), model: 'holds' },
  { id: 'pt3.ornament-zero', group: 'ornaments', label: 'Ornament 0 not empty', has: (r) => r.ornamentZeroNotEmpty, model: 'cannot', note: 'the reader treats ornament 0 as no ornament' },
  // pattern commands
  { id: 'pt3.noise-base', group: 'commands', label: 'Base noise period set in a pattern (20-3F)', has: (r) => r.commands.noise > 0, model: 'holds', values: (r) => r.commands.noiseValues },
  { id: 'pt3.volume', group: 'commands', label: 'Channel volume set in a pattern (C1-CF)', has: (r) => r.commands.volume > 0, model: 'holds', values: (r) => r.commands.volumeValues },
  { id: 'pt3.env-with-sample', kind: 'form', group: 'commands', label: 'Envelope started together with a sample (11-1F)', has: (r) => r.commands.envSample > 0, model: 'holds' },
  { id: 'pt3.env-alone', kind: 'form', group: 'commands', label: 'Envelope started without a sample (B2-BF)', has: (r) => r.commands.envOnly > 0, model: 'holds' },
  { id: 'pt3.env-off', kind: 'form', group: 'commands', label: 'Envelope off alone (B0)', has: (r) => r.commands.envOff > 0, model: 'holds' },
  { id: 'pt3.env-off-sample', kind: 'form', group: 'commands', label: 'Envelope off with a sample (10)', has: (r) => r.commands.envOffSample > 0, model: 'holds' },
  { id: 'pt3.ornament-sample', kind: 'form', group: 'commands', label: 'Ornament with a sample (F0-FF)', has: (r) => r.commands.ornamentSample > 0, model: 'holds' },
  { id: 'pt3.ornament-alone', kind: 'form', group: 'commands', label: 'Ornament alone (40-4F)', has: (r) => r.commands.ornament > 0, model: 'holds' },
  { id: 'pt3.sample-alone', kind: 'form', group: 'commands', label: 'Sample alone (D1-EF)', has: (r) => r.commands.sample > 0, model: 'holds' },
  { id: 'pt3.note-off', group: 'commands', label: 'Note off (C0)', has: (r) => r.commands.noteOff > 0, model: 'holds' },
  { id: 'pt3.env-period-high', group: 'commands', label: 'Envelope period above 255', has: (r) => r.commands.envPeriods.some((p) => p > 255), model: 'holds', values: (r) => r.commands.envPeriods.filter((p) => p > 255) },
  { id: 'pt3.shape-15', kind: 'form', group: 'commands', label: 'Envelope shape 15 (same as 4 on the chip)', has: (r) => r.commands.shapes[15] > 0, model: 'equivalent', note: 'read as shape 4' },
  { id: 'pt3.unused-bytes', group: 'commands', label: 'Unused bytes 0A-0F in a pattern', has: (r) => r.commands.unusedBytes > 0, model: 'none' },
  // effects
  { id: 'pt3.fx-slide-down', group: 'effects', label: 'Tone slide, period down (pitch up)', has: (r) => fxList(r, 'slideDown').length > 0, model: 'holds', fx: 'slideDown' },
  { id: 'pt3.fx-slide-up', group: 'effects', label: 'Tone slide, period up (pitch down)', has: (r) => fxList(r, 'slideUp').length > 0, model: 'holds', fx: 'slideUp' },
  { id: 'pt3.fx-slide-delay-0', group: 'effects', label: 'Tone slide with delay 0 (plays by version)', has: (r) => fxList(r, 'slideDown').concat(fxList(r, 'slideUp')).some((e) => e.delay === 0), model: 'holds' },
  { id: 'pt3.fx-portamento', group: 'effects', label: 'Portamento (glide to the note)', has: (r) => fxList(r, 'portamento').length > 0, model: 'holds', fx: 'portamento' },
  { id: 'pt3.fx-sample-position', group: 'effects', label: 'Sample position', has: (r) => fxList(r, 'samplePosition').length > 0, model: 'holds', fx: 'samplePosition' },
  { id: 'pt3.fx-ornament-position', group: 'effects', label: 'Ornament position', has: (r) => fxList(r, 'ornamentPosition').length > 0, model: 'holds', fx: 'ornamentPosition' },
  { id: 'pt3.fx-on-off', group: 'effects', label: 'On/off (tracker vibrato)', has: (r) => fxList(r, 'onOff').length > 0, model: 'holds', fx: 'onOff' },
  { id: 'pt3.fx-envelope-slide', group: 'effects', label: 'Envelope slide', has: (r) => fxList(r, 'envelopeSlide').length > 0, model: 'holds', fx: 'envelopeSlide' },
  { id: 'pt3.fx-speed', group: 'effects', label: 'Speed change in a pattern', has: (r) => fxList(r, 'speed').length > 0, model: 'holds', fx: 'speed' },
  { id: 'pt3.fx-marker-6-7', group: 'effects', label: 'Effect markers 6 or 7 (no effect)', has: (r) => r.commands.marker6 + r.commands.marker7 > 0, model: 'none' },
  { id: 'pt3.fx-two-on-a-line', group: 'effects', label: 'Two or more effects on one line', has: (r) => r.commands.multiEffectLines > 0, model: 'holds' },
  { id: 'pt3.fx-beyond-pro', group: 'effects', label: 'Effect value beyond the Pro grid\'s places', has: (r) => Object.keys(r.effects).some((k) => k !== 'onOff' && r.effects[k].some((e) => !proFits(e))), model: 'holds', note: 'the Pro grid shows +; held in the model' }
];

const STC_FEATURES = [
  { id: 'stc.transposition', group: 'structure', label: 'Transposed position', has: (r) => r.transpositions.length > 0, model: 'equivalent', note: 'read as transposed copies of the pattern', values: (r) => r.transpositions },
  { id: 'stc.pattern-not-64', group: 'structure', label: 'A pattern not 64 rows long', has: (r) => r.patternRows.some((n) => n !== 64), model: 'holds', values: (r) => r.patternRows.filter((n) => n !== 64) },
  { id: 'stc.skip', kind: 'form', group: 'structure', label: 'Rows skipped after each note (A2-E0)', has: (r) => r.commands.skipValues.some((v) => v > 0), model: 'equivalent', note: 'read as rows with empty rows between', values: (r) => r.commands.skipValues.filter((v) => v > 0) },
  { id: 'stc.sample-repeat', group: 'samples', label: 'Sample repeats', has: (r) => anySample(r, (s) => s.repeat !== 0), model: 'equivalent', note: 'unrolled to 32 lines and the repeat' },
  { id: 'stc.sample-ends', group: 'samples', label: 'Sample ends silent (no repeat)', has: (r) => anySample(r, (s) => s.repeat === 0), model: 'holds' },
  { id: 'stc.sample-noise', group: 'samples', label: 'Sample line with noise on', has: (r) => anySample(r, (s) => s.lines.noise > 0), model: 'holds' },
  { id: 'stc.sample-noise-period', group: 'samples', label: 'Sample line with a noise period above 0', has: (r) => anySample(r, (s) => s.lines.noisePeriod > 0), model: 'holds' },
  { id: 'stc.sample-tone-off', group: 'samples', label: 'Sample line with tone off', has: (r) => anySample(r, (s) => s.lines.toneOff > 0), model: 'holds' },
  { id: 'stc.sample-shift-add', group: 'samples', label: 'Pitch shift added to the period', has: (r) => anySample(r, (s) => s.lines.shiftAdd > 0), model: 'holds' },
  { id: 'stc.sample-shift-sub', group: 'samples', label: 'Pitch shift taken from the period', has: (r) => anySample(r, (s) => s.lines.shiftSub > 0), model: 'holds' },
  { id: 'stc.sample-zero', group: 'samples', label: 'Sample 0 chosen', has: (r) => r.commands.sampleZero, model: 'cannot', note: 'the reader uses sample 1' },
  { id: 'stc.ornament', group: 'ornaments', label: 'Ornaments used', has: (r) => r.ornaments.length > 0, model: 'equivalent', note: 'unrolled with the sample\'s repeat', values: (r) => [r.ornaments.length] },
  { id: 'stc.ornament-negative', group: 'ornaments', label: 'Ornament with a step below 0', has: (r) => anyOrnament(r, (o) => o.steps.some((s) => s < 0)), model: 'holds' },
  { id: 'stc.envelope', group: 'commands', label: 'Envelope (83-8E)', has: (r) => Object.keys(r.commands.shapes).length > 0, model: 'holds', values: (r) => r.commands.envPeriods },
  { id: 'stc.env-off', kind: 'form', group: 'commands', label: 'Envelope and ornament off (82)', has: (r) => r.commands.envOff > 0, model: 'holds' },
  { id: 'stc.ornament-off', kind: 'form', group: 'commands', label: 'Ornament 0 chosen (70)', has: (r) => r.commands.ornamentOff > 0, model: 'holds' },
  { id: 'stc.rest', group: 'commands', label: 'Rest (80)', has: (r) => r.commands.rest > 0, model: 'holds' },
  { id: 'stc.unused-bytes', group: 'commands', label: 'Unused bytes in a pattern', has: (r) => r.commands.unusedBytes > 0, model: 'none' }
];

// Rows made from the values the songs hold: one row per value seen in the
// scene or in our files (version, note table, start speed, shapes).
function valueRows(records, ours, format) {
  const rows = [];
  const add = (id, group, label, pick, model, note) => {
    const seen = new Set();
    records.concat(ours).forEach((r) => pick(r).forEach((v) => seen.add(v)));
    [...seen].sort((a, b) => (typeof a === 'number' ? a - b : String(a).localeCompare(String(b)))).forEach((v) => {
      rows.push({ id: id + '.' + v, kind: 'value', group: group, label: label(v), has: (r) => pick(r).includes(v), model: typeof model === 'function' ? model(v) : model, note: note ? note(v) : '' });
    });
  };
  if (format === 'PT3') {
    add('pt3.version', 'header', (v) => 'Version 3.' + v, (r) => [r.version], 'holds', (v) => (v < 6 ? 'older glide start: the reader warns it may differ' : ''));
    add('pt3.note-table', 'header', (v) => 'Note table ' + v, (r) => [r.noteTable], 'holds');
    add('pt3.speed', 'header', (v) => 'Start speed ' + v, (r) => [r.speed], 'holds');
    add('pt3.shape', 'commands', (v) => 'Envelope shape ' + v, (r) => Object.keys(r.commands.shapes).map(Number).filter((s) => s >= 1 && s <= 14), 'holds');
  } else {
    add('stc.speed', 'header', (v) => 'Delay (speed) ' + v, (r) => [r.speed], 'holds');
    add('stc.shape', 'commands', (v) => 'Envelope shape ' + v, (r) => Object.keys(r.commands.shapes).map(Number), 'holds');
  }
  return rows;
}

// Every value a feature's records give, all records together.
function numbers(list, f) {
  if (!f) return [];
  const out = [];
  list.forEach((r) => f(r).forEach((v) => out.push(v)));
  return out;
}
function spread(values) {
  if (!values.length) return '';
  const s = values.slice().sort((a, b) => a - b);
  return s[0] + ' to ' + s[s.length - 1] + ', median ' + s[Math.floor(s.length / 2)];
}
// The effect's parameters, all records together: delay and step (or value).
function fxSpread(list, key) {
  const all = [];
  list.forEach((r) => (r.effects ? r.effects[key] : []).forEach((e) => all.push(e)));
  if (!all.length) return '';
  if (key === 'onOff') return 'on ' + spread(all.map((e) => e.on)) + '; off ' + spread(all.map((e) => e.off));
  if (all[0].delay !== undefined) return 'delay ' + spread(all.map((e) => e.delay)) + '; step ' + spread(all.map((e) => Math.abs(e.step)));
  return spread(all.map((e) => e.value));
}

// The verdict for one feature: our files write it; else the model holds
// it (we read it but never write it); else we cannot hold it.
function verdictOf(oursUsing, model) {
  if (oursUsing > 0) return 'we use it';
  if (model === 'cannot') return 'we cannot hold it';
  if (model === 'none') return 'no effect: nothing to hold';
  return 'we read it but never write it';
}

const pct = (n, d) => (d ? (100 * n / d).toFixed(1) : '0.0');

// The feature table. scene, ours: records of one format (errors left out).
// writes: false where the app writes no file of this format at all.
function featureTable(format, scene, ours, writes) {
  const fixed = format === 'PT3' ? PT3_FEATURES : STC_FEATURES;
  const features = fixed.concat(valueRows(scene, ours, format));
  return features.map((f) => {
    const sceneUsing = scene.filter(f.has);
    const oursUsing = writes ? ours.filter(f.has) : [];
    const detail = (list) => (f.fx ? fxSpread(list, f.fx) : spread(numbers(list, f.values)));
    return {
      id: f.id, format: format, kind: f.kind || 'sound', group: f.group, feature: f.label,
      sceneSongs: sceneUsing.length, sceneShare: pct(sceneUsing.length, scene.length), sceneDetail: detail(sceneUsing),
      oursFiles: oursUsing.length, oursShare: writes ? pct(oursUsing.length, ours.length) : '', oursDetail: writes ? detail(oursUsing) : '',
      ours: writes ? (oursUsing.length ? 'writes' : (f.model === 'cannot' ? 'cannot' : 'reads')) : (f.model === 'cannot' ? 'cannot' : 'reads'),
      model: f.model, note: f.note || '',
      verdict: verdictOf(oursUsing.length, f.model)
    };
  });
}

// The features the scene uses most that we never write, most used first;
// kind: only rows of that kind ('sound', 'form' or 'value'), or all.
function neverWritten(rows, top, kind) {
  return rows.filter((r) => (!kind || r.kind === kind) && r.verdict !== 'we use it' && r.verdict !== 'no effect: nothing to hold' && r.sceneSongs > 0)
    .sort((a, b) => b.sceneSongs - a.sceneSongs || a.id.localeCompare(b.id)).slice(0, top);
}

const COLUMNS = ['id', 'format', 'kind', 'group', 'feature', 'sceneSongs', 'sceneShare', 'sceneDetail', 'oursFiles', 'oursShare', 'oursDetail', 'ours', 'model', 'note', 'verdict'];
function tsvOf(rows, columns) {
  const clean = (v) => String(v === undefined ? '' : v).replace(/[\t\r\n]+/g, ' ');
  return columns.join('\t') + '\n' + rows.map((r) => columns.map((c) => clean(r[c])).join('\t')).join('\n') + '\n';
}

// One row per file: the headline numbers of each song.
const SONG_COLUMNS = ['source', 'file', 'format', 'size', 'version', 'noteTable', 'speed', 'positions', 'loopPosition', 'patterns', 'rowsMin', 'rowsMax', 'samples', 'sampleLengthMax', 'ornaments', 'ornamentLengthMax', 'effects', 'error'];
function songRow(source, file, r) {
  if (r.error) return { source: source, file: file, format: r.format, size: r.size, error: r.error };
  return {
    source: source, file: file, format: r.format, size: r.size,
    version: r.format === 'PT3' ? (r.vortex ? 'VT ' : '') + '3.' + r.version : '', noteTable: r.format === 'PT3' ? r.noteTable : '',
    speed: r.speed, positions: r.positions, loopPosition: r.format === 'PT3' ? r.loopPosition : '', patterns: r.patterns,
    rowsMin: Math.min.apply(null, r.patternRows), rowsMax: Math.max.apply(null, r.patternRows),
    samples: r.samples.length, sampleLengthMax: r.format === 'PT3' ? Math.max(0, ...r.samples.map((s) => s.length)) : 32,
    ornaments: r.ornaments.length, ornamentLengthMax: r.format === 'PT3' ? Math.max(0, ...r.ornaments.map((o) => o.length)) : (r.ornaments.length ? 32 : 0),
    effects: r.effects ? Object.keys(r.effects).reduce((n, k) => n + r.effects[k].length, 0) : '',
    error: ''
  };
}

// The numbers each song has, summarised over the scene and over ours:
// each measure's values from every song (or every sample, pattern ...).
const MEASURES = [
  { id: 'size', label: 'File size (bytes), per song', pick: (r) => [r.size] },
  { id: 'positions', label: 'Positions, per song', pick: (r) => [r.positions] },
  { id: 'loop', label: 'Loop position, per song', formats: ['PT3'], pick: (r) => [r.loopPosition] },
  { id: 'patterns', label: 'Patterns played, per song', pick: (r) => [r.patterns] },
  { id: 'rows', label: 'Rows, per pattern', pick: (r) => r.patternRows },
  { id: 'speed', label: 'Start speed, per song', pick: (r) => [r.speed] },
  { id: 'speed-changes', label: 'Speed changes, per song', formats: ['PT3'], pick: (r) => [r.effects.speed.length] },
  { id: 'speed-values', label: 'Speed set by a speed change', formats: ['PT3'], pick: (r) => r.effects.speed.map((e) => e.value) },
  { id: 'samples', label: 'Samples used, per song', pick: (r) => [r.samples.length] },
  { id: 'sample-length', label: 'Lines, per sample', formats: ['PT3'], pick: (r) => r.samples.map((s) => s.length) },
  { id: 'sample-loop-length', label: 'Lines in the loop, per sample', formats: ['PT3'], pick: (r) => r.samples.map((s) => s.length - s.loop) },
  { id: 'stc-repeat-length', label: 'Repeat length, per repeating sample', formats: ['STC'], pick: (r) => r.samples.filter((s) => s.repeat !== 0).map((s) => s.length) },
  { id: 'ornaments', label: 'Ornaments used, per song', pick: (r) => [r.ornaments.length] },
  { id: 'ornament-length', label: 'Steps, per ornament', formats: ['PT3'], pick: (r) => r.ornaments.map((o) => o.length) },
  { id: 'ornament-step', label: 'Ornament step (semitones)', pick: (r) => [].concat(...r.ornaments.map((o) => o.steps)) },
  { id: 'noise-base', label: 'Base noise period set in a pattern', formats: ['PT3'], pick: (r) => r.commands.noiseValues },
  { id: 'env-period', label: 'Envelope period', pick: (r) => r.commands.envPeriods },
  { id: 'note', label: 'Note number (0 = lowest C)', pick: (r) => (r.commands.notes ? [r.commands.noteMin, r.commands.noteMax] : []) }
];
const NUMBER_COLUMNS = ['format', 'id', 'measure', 'scene', 'ours'];

function numberTable(format, scene, ours) {
  return MEASURES.filter((m) => !m.formats || m.formats.includes(format)).map((m) => ({
    format: format, id: m.id, measure: m.label,
    scene: spread(numbers(scene, m.pick)),
    ours: format === 'PT3' ? spread(numbers(ours, m.pick)) : ''
  }));
}

// The short readable page.
function pageOf(o) {
  const lines = [];
  const table = (rows) => {
    lines.push('| Feature | Scene songs | Share [M] | Ours | Verdict |', '|---|---|---|---|---|');
    rows.forEach((r) => lines.push('| ' + r.feature + ' | ' + r.sceneSongs + ' | ' + r.sceneShare + '% | ' + (r.ours === 'writes' ? 'writes ' + r.oursFiles + ' of ' + o.oursCount : r.ours) + ' | ' + r.verdict + ' |'));
  };
  lines.push('# Format audit: the scene\'s PT3, STC, SQT and STP against what the app writes', '');
  lines.push('Measured ' + o.date + ' [M] by scripts/format-audit.js on ' + o.commit + '. Scene: ' + o.pt3Count + ' PT3 and ' + o.stcCount + ' STC files read' +
    (o.unread.length ? ' (' + o.unread.length + ' could not be read: ' + o.unread.map((u) => u.file + ', ' + u.error).join('; ') + ')' : '') +
    '. Ours: every shipped song exported to PT3 on the 128K and the Pentagon, ' + o.oursCount + ' files written, ' + o.refused.length + ' refused' +
    (o.refused.length ? ' (' + o.refused.join('; ') + ')' : '') + '. The app writes no STC.', '');
  lines.push('A share is the scene songs using the feature at least once, out of the songs of that format read [M]. "Ours" counts our exported files. Verdicts: "we use it" (some export writes it), "we read it but never write it" (the song model holds it, no export writes it), "we cannot hold it" (the reader repairs or drops it). ' +
    'A sound feature changes what plays; a byte form is another way of writing the same thing (a sample chosen with or without an ornament, an envelope started with or without a sample), so never writing it changes only the file\'s size. ' +
    'Never written means no shipped song\'s export uses it: the PT3 writer (src/formats/pt3.js) has a byte for every cell feature the song model holds, every effect, noise, volume and envelope off among them; the byte forms that set two things at once (F0-FF, 10-1F) it does not write.', '');
  lines.push('## PT3 sound features the scene uses most that we never write', '');
  table(o.pt3Never);
  lines.push('', '## PT3 byte forms the scene uses that we never write', '');
  table(o.pt3Forms);
  lines.push('', '## PT3 header values the scene uses that we never write', '');
  table(o.pt3Values);
  lines.push('', '## STC features the scene uses most', '');
  lines.push('The app reads STC and writes none, so every STC feature it holds is "read but never written"; the PT3 tables say which of the same ideas our PT3 files carry.', '');
  table(o.stcNever);
  lines.push('', '## Numbers: scene against ours', '');
  lines.push('Lowest to highest, and the median, over every value [M].', '');
  lines.push('| Format | Measure | Scene | Ours |', '|---|---|---|---|');
  o.numbers.forEach((n) => lines.push('| ' + n.format + ' | ' + n.measure + ' | ' + n.scene + ' | ' + (n.ours || '-') + ' |'));
  if (o.zx) {
    const zxTable = (rows) => {
      lines.push('| Feature | Scene songs | Share [M] | Import | Same idea in our PT3 files |', '|---|---|---|---|---|');
      rows.forEach((r) => lines.push('| ' + r.feature + ' | ' + r.sceneSongs + ' | ' + r.sceneShare + '% | ' + r.model + (r.note ? ': ' + r.note : '') + ' | ' + r.pt3Ours + ' |'));
    };
    lines.push('', '## SQT and STP: the import', '');
    o.zx.forEach((z) => lines.push('- ' + z.format + ': ' + z.read + ' of ' + z.files + ' files read by the ported decoder, ' + z.imported + ' imported and played; ' +
      z.exact + ' play every frame as the ported player; ' + z.same + ' of ' + z.frames + ' frames the same (' + pct(z.same, z.frames) + '%) [M]' +
      (z.offset ? '; ' + z.offset + ' with the module after a player' : '') + (z.loopDiffers ? '; ' + z.loopDiffers + ' where the loop starts a channel differently' : '') +
      (z.unread.length ? '; not read: ' + z.unread.join('; ') : '') + '.'));
    lines.push('', 'The app writes neither format. "Same idea in our PT3 files" says whether the PT3 feature that carries the idea is written by any export of a shipped song (the PT3 table above).', '');
    lines.push('## SQT features the scene uses that our files never carry', '');
    zxTable(o.sqtNever);
    lines.push('', '## STP features the scene uses that our files never carry', '');
    zxTable(o.stpNever);
    lines.push('', '## Every SQT feature', '');
    zxTable(o.sqtRows);
    lines.push('', '## Every STP feature', '');
    zxTable(o.stpRows);
  }
  lines.push('', '## Every PT3 feature', '');
  table(o.pt3Rows);
  lines.push('', '## Every STC feature', '');
  table(o.stcRows);
  lines.push('', 'Full table with parameter ranges: features.tsv (PT3, STC) and features-sqt-stp.tsv. Numbers: numbers.tsv. One row per file: songs.tsv; the SQT and STP import of each file: imports-sqt-stp.tsv.', '');
  return lines.join('\n');
}

// ------------------------------------------------------------------ SQT and STP

// SQT and STP have no specification of ours: they are read by the ported
// ZXTune decoders (src/formats/zxtune/), whose module holds every command a
// file uses, and imported by the app's readers, whose frame-by-frame
// comparison with the ported player says what plays differently.
let zxApp = null;
function zxFormats() {
  if (!zxApp) {
    const { load } = require('../tests/helpers/harness.js');
    load('src/formats/sqt.js');
    zxApp = load('src/formats/stp.js');
  }
  return zxApp.formats;
}
const countOf = (o, k) => { o[k] = (o[k] || 0) + 1; };

function importFacts(rec, r) {
  rec.imported = r.ok;
  if (!r.ok) { rec.importError = r.error; return; }
  rec.frames = r.report.frames.frames;
  rec.framesSame = r.report.frames.same;
  rec.loopDiffers = r.report.loopDiffers;
  rec.legatoNotes = r.report.legatoNotes;
  rec.slidesRestarted = r.report.slidesRestarted;
}

function scanSQT(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const rec = { format: 'SQT', size: b.length };
  try {
    const F = zxFormats();
    const zx = F.zxtune;
    const found = F.zxImport.findModule(b, zx.sqtCheck, zx.sqtParse);
    if (!found) throw new Error('not an SQT module');
    const m = zx.sqtParse(found.bytes);
    const C = zx.SQT_COMMANDS;
    rec.offset = found.offset;
    rec.speed = m.positions[0].tempo;
    rec.positions = m.positions.length;
    rec.loopPosition = m.loop;
    rec.tempos = [...new Set(m.positions.map((p) => p.tempo))];
    rec.transpositions = [];
    rec.positionAttenuations = [];
    rec.effectsOff = 0;
    m.positions.forEach((p) => p.channels.forEach((c) => {
      if (c.transposition) rec.transpositions.push(c.transposition);
      if (c.attenuation) rec.positionAttenuations.push(c.attenuation);
      if (!c.effects) rec.effectsOff++;
    }));
    const pats = Object.keys(m.patterns).map((k) => m.patterns[k]);
    rec.patterns = pats.length;
    rec.patternRows = pats.map((p) => p.size);
    const k = { notes: 0, noteMin: Infinity, noteMax: -Infinity, legato: 0, sampleAlone: 0, rest: 0, ornamentSet: 0, envPeriods: [], shapes: {},
      attenuation: [], attenuationAdd: [], globalAttenuation: [], globalAdd: [], tempo: [], tempoAdd: [], glissDown: [], glissUp: [] };
    pats.forEach((p) => p.lines.forEach((line) => {
      if (!line) return;
      const c = line.cell;
      if (line.tempo) k.tempo.push(line.tempo);
      if (c.note !== undefined) {
        k.notes++;
        const n = c.note >= 0x80000000 ? c.note - 0x100000000 : c.note;
        k.noteMin = Math.min(k.noteMin, n); k.noteMax = Math.max(k.noteMax, n);
        if (c.sample === undefined) k.legato++;
      } else if (c.sample !== undefined) k.sampleAlone++;
      if (c.enabled === false) k.rest++;
      if (c.ornament !== undefined) k.ornamentSet++;
      c.commands.forEach((x) => {
        if (x.type === C.ENVELOPE) { k.envPeriods.push(x.p2); countOf(k.shapes, x.p1); }
        if (x.type === C.ATTENUATION) k.attenuation.push(x.p1);
        if (x.type === C.ATTENUATION_ADDON) k.attenuationAdd.push(x.p2);
        if (x.type === C.GLOBAL_ATTENUATION) k.globalAttenuation.push(x.p1);
        if (x.type === C.GLOBAL_ATTENUATION_ADDON) k.globalAdd.push(x.p2);
        if (x.type === C.TEMPO_ADDON) k.tempoAdd.push(x.p1);
        if (x.type === C.GLISS) (x.p2 < 0 ? k.glissDown : k.glissUp).push(Math.abs(x.p2));
      });
    }));
    rec.commands = k;
    rec.samples = Object.keys(m.samples).map((n) => {
      const s = m.samples[n];
      return {
        loop: s.loop, loopLimit: s.loopLimit, length: 32,
        noise: s.lines.filter((l) => l.enableNoise).length, toneOff: s.lines.filter((l) => !l.enableTone).length,
        deviation: s.lines.filter((l) => l.toneDeviation).length, buzz: s.lines.filter((l) => l.level === 0).length
      };
    });
    rec.ornaments = Object.keys(m.ornaments).map((n) => ({ steps: m.ornaments[n].lines, ownLoop: m.ornaments[n].loop !== 32, length: 32 }));
    importFacts(rec, F.importSQT(b));
  } catch (e) {
    rec.error = e.why || e.message;
  }
  return rec;
}

function scanSTP(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const rec = { format: 'STP', size: b.length };
  try {
    const F = zxFormats();
    const zx = F.zxtune;
    const found = F.zxImport.findModule(b, zx.stpCheck, zx.stpParse);
    if (!found) throw new Error('not an STP module');
    const m = zx.stpParse(found.bytes);
    const C = zx.STP_COMMANDS;
    rec.offset = found.offset;
    rec.title = m.title;
    rec.speed = m.tempo;
    rec.positions = m.positions.length;
    rec.loopPosition = m.loop;
    rec.transpositions = m.positions.filter((p) => p.transposition).map((p) => p.transposition);
    const pats = Object.keys(m.patterns).map((n) => m.patterns[n]);
    rec.patterns = pats.length;
    rec.patternRows = pats.map((p) => p.size);
    const k = { notes: 0, noteMin: Infinity, noteMax: -Infinity, rest: 0, sampleAlone: 0, ornamentAlone: 0, envKeep: 0, envPeriods: [], shapes: {},
      gliss: [], volume: [], skipped: 0 };
    pats.forEach((p) => {
      for (let row = 0; row < p.size; row++) {
        const cells = p.lines[row];
        if (!cells) { k.skipped++; continue; }
        cells.forEach((c) => {
          if (!c) { k.skipped++; return; }
          if (c.note !== undefined) { k.notes++; k.noteMin = Math.min(k.noteMin, c.note); k.noteMax = Math.max(k.noteMax, c.note); }
          if (c.enabled === false) k.rest++;
          if (c.note === undefined && c.sample !== undefined) k.sampleAlone++;
          if (c.note === undefined && c.ornament !== undefined) k.ornamentAlone++;
          if (c.volume !== undefined) k.volume.push(c.volume);
          c.commands.forEach((x) => {
            if (x.type === C.ENVELOPE) { if (x.p1) { k.envPeriods.push(x.p2); countOf(k.shapes, x.p1); } else k.envKeep++; }
            if (x.type === C.GLISS) k.gliss.push(x.p2);
          });
        });
      }
    });
    rec.commands = k;
    rec.samples = Object.keys(m.samples).map((n) => {
      const s = m.samples[n];
      return {
        loops: s.loop < s.lines.length, length: s.lines.length, empty: s.lines.length === 0,
        vibrato: s.lines.filter((l) => l.vibrato).length, noise: s.lines.filter((l) => !l.noiseMask).length,
        toneOff: s.lines.filter((l) => l.toneMask).length, env: s.lines.filter((l) => l.envelopeMask).length
      };
    });
    rec.ornaments = Object.keys(m.ornaments).map((n) => m.ornaments[n]).filter((o) => o.lines.some((v) => v !== 0))
      .map((o) => ({ steps: o.lines, loops: o.loop < o.lines.length, length: o.lines.length }));
    importFacts(rec, F.importSTP(b));
  } catch (e) {
    rec.error = e.why || e.message;
  }
  return rec;
}

const any = (list, f) => (list || []).some(f);
const differs = (r) => r.imported && r.framesSame < r.frames;
// model as for PT3 and STC (holds, equivalent, cannot, none), from the
// import's own rules (src/formats/sqt.js, stp.js); pt3: the PT3 feature
// that carries the same idea in our PT3 files, if any.
const SQT_FEATURES = [
  { id: 'sqt.player-in-front', kind: 'form', group: 'header', label: 'Module after a player in front of it', has: (r) => r.offset > 0, model: 'none', note: 'found by the decoder check after the player' },
  { id: 'sqt.loop-after-start', group: 'structure', label: 'Loop position after the first position', has: (r) => r.loopPosition > 0, model: 'holds', pt3: 'pt3.loop-after-start', values: (r) => [r.loopPosition] },
  { id: 'sqt.pattern-not-64', group: 'structure', label: 'A pattern not 64 rows long', has: (r) => r.patternRows.some((n) => n !== 64), model: 'holds', pt3: 'pt3.pattern-shorter-64', values: (r) => r.patternRows.filter((n) => n !== 64) },
  { id: 'sqt.transposition', kind: 'form', group: 'structure', label: 'Channel transposed by its position', has: (r) => r.transpositions.length > 0, model: 'equivalent', note: 'transposed notes in the pattern; a held note moved is restarted part-way', values: (r) => r.transpositions },
  { id: 'sqt.position-attenuation', group: 'structure', label: 'Channel attenuation set by its position', has: (r) => r.positionAttenuations.length > 0, model: 'equivalent', note: 'channel volume through the volume table', pt3: 'pt3.volume', values: (r) => r.positionAttenuations },
  { id: 'sqt.effects-off', kind: 'form', group: 'structure', label: 'Effects switched off for a channel in a position', has: (r) => r.effectsOff > 0, model: 'equivalent', note: 'the attenuation and tempo effects left out there', values: (r) => [r.effectsOff] },
  { id: 'sqt.tempo-varies', group: 'structure', label: 'Positions at different tempos', has: (r) => r.tempos.length > 1, model: 'equivalent', note: 'speed changes', pt3: 'pt3.fx-speed', values: (r) => r.tempos },
  { id: 'sqt.sample-loop-limit', kind: 'form', group: 'samples', label: 'Sample loops part of itself (loop limit before line 32)', has: (r) => any(r.samples, (s) => s.loop < 32 && s.loopLimit < 32 && s.loopLimit > s.loop), model: 'equivalent', note: 'unrolled: 32 lines and the loop', pt3: 'pt3.sample-loop-early' },
  { id: 'sqt.sample-loop', group: 'samples', label: 'Sample loops to its end', has: (r) => any(r.samples, (s) => s.loop < 32 && s.loopLimit === 32), model: 'holds', pt3: 'pt3.sample-loop-early' },
  { id: 'sqt.sample-ends', kind: 'form', group: 'samples', label: 'Sample ends silent (loop at line 32)', has: (r) => any(r.samples, (s) => s.loop === 32), model: 'holds' },
  { id: 'sqt.sample-noise', group: 'samples', label: 'Sample line with noise on', has: (r) => any(r.samples, (s) => s.noise > 0), model: 'holds', pt3: 'pt3.sample-noise' },
  { id: 'sqt.sample-tone-off', group: 'samples', label: 'Sample line with tone off', has: (r) => any(r.samples, (s) => s.toneOff > 0), model: 'holds', pt3: 'pt3.sample-tone-off' },
  { id: 'sqt.sample-deviation', group: 'samples', label: 'Tone deviation on a sample line', has: (r) => any(r.samples, (s) => s.deviation > 0), model: 'holds', pt3: 'pt3.sample-tone-offset' },
  { id: 'sqt.sample-buzz', group: 'samples', label: 'Line of level 0 that lets the buzz through', has: (r) => any(r.samples, (s) => s.buzz > 0), model: 'holds', pt3: 'pt3.sample-env' },
  { id: 'sqt.ornament', group: 'ornaments', label: 'Ornaments used', has: (r) => r.ornaments.length > 0, model: 'holds', pt3: 'pt3.ornament', values: (r) => [r.ornaments.length] },
  { id: 'sqt.ornament-negative', group: 'ornaments', label: 'Ornament with a step below 0', has: (r) => any(r.ornaments, (o) => o.steps.some((s) => s < 0)), model: 'holds', pt3: 'pt3.ornament-negative' },
  { id: 'sqt.ornament-sample-loop', kind: 'form', group: 'ornaments', label: 'Ornament with no loop of its own (follows its sample\'s)', has: (r) => any(r.ornaments, (o) => !o.ownLoop), model: 'equivalent', note: 'unrolled with the sample it is used with' },
  { id: 'sqt.legato', group: 'commands', label: 'Note changed without restarting its sample', has: (r) => r.commands.legato > 0, model: 'equivalent', note: 'a note started at the sample and ornament position reached', pt3: 'pt3.fx-sample-position', values: (r) => [r.commands.legato] },
  { id: 'sqt.sample-alone', group: 'commands', label: 'Sample restarted with no new note', has: (r) => r.commands.sampleAlone > 0, model: 'holds', pt3: 'pt3.sample-alone' },
  { id: 'sqt.rest', group: 'commands', label: 'Rest', has: (r) => r.commands.rest > 0, model: 'holds', pt3: 'pt3.note-off' },
  { id: 'sqt.attenuation', group: 'commands', label: 'Attenuation set (effect 1)', has: (r) => r.commands.attenuation.length > 0, model: 'equivalent', note: 'channel volume', pt3: 'pt3.volume', values: (r) => r.commands.attenuation },
  { id: 'sqt.attenuation-add', kind: 'form', group: 'commands', label: 'Attenuation added (effect 2)', has: (r) => r.commands.attenuationAdd.length > 0, model: 'equivalent', note: 'channel volume', pt3: 'pt3.volume', values: (r) => r.commands.attenuationAdd },
  { id: 'sqt.global-attenuation', kind: 'form', group: 'commands', label: 'Attenuation of every channel set (effect 3)', has: (r) => r.commands.globalAttenuation.length > 0, model: 'equivalent', note: 'channel volume on each channel', pt3: 'pt3.volume', values: (r) => r.commands.globalAttenuation },
  { id: 'sqt.global-add', kind: 'form', group: 'commands', label: 'Attenuation of every channel added (effect 4)', has: (r) => r.commands.globalAdd.length > 0, model: 'equivalent', note: 'channel volume on each channel', pt3: 'pt3.volume', values: (r) => r.commands.globalAdd },
  { id: 'sqt.tempo', group: 'commands', label: 'Tempo set in a pattern (effect 5)', has: (r) => r.commands.tempo.length > 0, model: 'holds', pt3: 'pt3.fx-speed', values: (r) => r.commands.tempo },
  { id: 'sqt.tempo-add', kind: 'form', group: 'commands', label: 'Tempo added (effect 6)', has: (r) => r.commands.tempoAdd.length > 0, model: 'equivalent', note: 'speed changes', pt3: 'pt3.fx-speed', values: (r) => r.commands.tempoAdd },
  { id: 'sqt.gliss-up', group: 'commands', label: 'Glissando, period down (pitch up; effect 7)', has: (r) => r.commands.glissDown.length > 0, model: 'holds', pt3: 'pt3.fx-slide-down', values: (r) => r.commands.glissDown },
  { id: 'sqt.gliss-down', group: 'commands', label: 'Glissando, period up (pitch down; effect 8)', has: (r) => r.commands.glissUp.length > 0, model: 'holds', pt3: 'pt3.fx-slide-up', values: (r) => r.commands.glissUp },
  { id: 'sqt.envelope', group: 'commands', label: 'Envelope (effects 9 to 15)', has: (r) => r.commands.envPeriods.length > 0, model: 'holds', pt3: ['pt3.env-with-sample', 'pt3.env-alone'], values: (r) => r.commands.envPeriods },
  { id: 'sqt.frames-differ', kind: 'playback', group: 'playback', label: 'A frame the app plays differently from the ported player', has: differs, model: 'cannot', note: 'the noise period when two channels play noise at once (the player keeps A\'s, the app C\'s); a glissando carried through a changed note', values: (r) => [r.frames - r.framesSame] }
];
const STP_FEATURES = [
  { id: 'stp.player-in-front', kind: 'form', group: 'header', label: 'Module after a player in front of it', has: (r) => r.offset > 0, model: 'none', note: 'found by the decoder check after the player' },
  { id: 'stp.title', kind: 'form', group: 'header', label: 'Title in the compiler\'s header', has: (r) => !!r.title, model: 'holds' },
  { id: 'stp.loop-after-start', group: 'structure', label: 'Loop position after the first position', has: (r) => r.loopPosition > 0, model: 'holds', pt3: 'pt3.loop-after-start', values: (r) => [r.loopPosition] },
  { id: 'stp.pattern-not-64', group: 'structure', label: 'A pattern not 64 rows long', has: (r) => r.patternRows.some((n) => n !== 64), model: 'holds', pt3: 'pt3.pattern-shorter-64', values: (r) => r.patternRows.filter((n) => n !== 64) },
  { id: 'stp.transposition', kind: 'form', group: 'structure', label: 'Transposed position', has: (r) => r.transpositions.length > 0, model: 'equivalent', note: 'transposed notes in the pattern', values: (r) => r.transpositions },
  { id: 'stp.sample-loop', group: 'samples', label: 'Sample loops', has: (r) => any(r.samples, (s) => s.loops), model: 'holds', pt3: 'pt3.sample-loop-early' },
  { id: 'stp.sample-ends', kind: 'form', group: 'samples', label: 'Sample ends silent (no loop)', has: (r) => any(r.samples, (s) => !s.loops && !s.empty), model: 'holds' },
  { id: 'stp.sample-vibrato', group: 'samples', label: 'Pitch moved on a sample line (vibrato)', has: (r) => any(r.samples, (s) => s.vibrato > 0), model: 'holds', pt3: 'pt3.sample-tone-offset' },
  { id: 'stp.sample-noise', group: 'samples', label: 'Sample line with noise on', has: (r) => any(r.samples, (s) => s.noise > 0), model: 'holds', pt3: 'pt3.sample-noise' },
  { id: 'stp.sample-tone-off', group: 'samples', label: 'Sample line with tone off', has: (r) => any(r.samples, (s) => s.toneOff > 0), model: 'holds', pt3: 'pt3.sample-tone-off' },
  { id: 'stp.sample-env', group: 'samples', label: 'Sample line that lets the envelope through', has: (r) => any(r.samples, (s) => s.env > 0), model: 'holds', pt3: 'pt3.sample-env' },
  { id: 'stp.ornament', group: 'ornaments', label: 'Ornaments used', has: (r) => r.ornaments.length > 0, model: 'holds', pt3: 'pt3.ornament', values: (r) => [r.ornaments.length] },
  { id: 'stp.ornament-negative', group: 'ornaments', label: 'Ornament with a step below 0', has: (r) => any(r.ornaments, (o) => o.steps.some((s) => s < 0)), model: 'holds', pt3: 'pt3.ornament-negative' },
  { id: 'stp.envelope', group: 'commands', label: 'Envelope (C1-CF)', has: (r) => r.commands.envPeriods.length > 0, model: 'equivalent', note: 'the cell envelope; the ornament is held while it is on', pt3: ['pt3.env-with-sample', 'pt3.env-alone'], values: (r) => r.commands.envPeriods },
  { id: 'stp.envelope-keep', kind: 'form', group: 'commands', label: 'Envelope on with no new shape (C0)', has: (r) => r.commands.envKeep > 0, model: 'equivalent', note: 'written as the shape last written, which restarts it', values: (r) => [r.commands.envKeep] },
  { id: 'stp.gliss', group: 'commands', label: 'Glissando (F0)', has: (r) => r.commands.gliss.length > 0, model: 'equivalent', note: 'a slide, with a copy of the sample moved by its step', pt3: 'pt3.fx-slide-down', values: (r) => r.commands.gliss },
  { id: 'stp.volume', group: 'commands', label: 'Volume (F1-FF)', has: (r) => r.commands.volume.length > 0, model: 'equivalent', note: 'channel volume through the volume table', pt3: 'pt3.volume', values: (r) => r.commands.volume },
  { id: 'stp.rest', group: 'commands', label: 'Rest (D0-DF)', has: (r) => r.commands.rest > 0, model: 'holds', pt3: 'pt3.note-off' },
  { id: 'stp.sample-alone', group: 'commands', label: 'Sample changed with no new note', has: (r) => r.commands.sampleAlone > 0, model: 'holds', pt3: 'pt3.sample-alone' },
  { id: 'stp.ornament-alone', group: 'commands', label: 'Ornament chosen with no new note', has: (r) => r.commands.ornamentAlone > 0, model: 'holds', pt3: 'pt3.ornament-alone' },
  { id: 'stp.frames-differ', kind: 'playback', group: 'playback', label: 'A frame the app plays differently from the ported player', has: differs, model: 'cannot', values: (r) => [r.frames - r.framesSame] }
];

// The SQT or STP table: as featureTable (the app writes neither format),
// with the PT3 feature carrying the same idea and whether our PT3 files
// write it. pt3Rows: the PT3 table.
const ZX_COLUMNS = COLUMNS.concat(['pt3Feature', 'pt3Ours']);
function zxFeatureTable(format, scene, pt3Rows) {
  const list = format === 'SQT' ? SQT_FEATURES : STP_FEATURES;
  const values = [];
  const seen = new Set();
  scene.forEach((r) => Object.keys(r.commands.shapes).forEach((s) => seen.add(Number(s))));
  [...seen].sort((a, b) => a - b).forEach((v) => values.push({ id: format.toLowerCase() + '.shape.' + v, kind: 'value', group: 'commands', label: 'Envelope shape ' + v,
    has: (r) => !!r.commands.shapes[v], model: v === 15 ? 'equivalent' : 'holds', note: v === 15 ? 'written as shape 4, which sounds the same' : '', pt3: v === 15 ? 'pt3.shape-15' : 'pt3.shape.' + v }));
  return list.concat(values).map((f) => {
    const using = scene.filter(f.has);
    const ids = f.pt3 ? [].concat(f.pt3) : [];
    const found = pt3Rows.filter((x) => ids.includes(x.id));
    return {
      id: f.id, format: format, kind: f.kind || 'sound', group: f.group, feature: f.label,
      sceneSongs: using.length, sceneShare: pct(using.length, scene.length), sceneDetail: spread(numbers(using, f.values)),
      oursFiles: 0, oursShare: '', oursDetail: '', ours: f.model === 'cannot' ? 'cannot' : 'reads', model: f.model, note: f.note || '',
      verdict: verdictOf(0, f.model),
      pt3Feature: ids.join(' '), pt3Ours: !ids.length ? 'no PT3 feature' : found.some((x) => x.verdict === 'we use it') ? 'our PT3 files write it' : 'our PT3 files never write it'
    };
  });
}
// The sound features they use most that our files never carry: no PT3
// feature for them, or one our PT3 files never write; most used first.
// Byte forms (another way of writing the same sound) and the playback row
// are left out.
function zxNeverWritten(rows, top) {
  return rows.filter((r) => r.kind !== 'form' && r.kind !== 'playback' && r.sceneSongs > 0 && r.model !== 'none' && r.pt3Ours !== 'our PT3 files write it')
    .sort((a, b) => b.sceneSongs - a.sceneSongs || a.id.localeCompare(b.id)).slice(0, top);
}
const IMPORT_COLUMNS = ['source', 'file', 'format', 'size', 'offset', 'imported', 'frames', 'framesSame', 'sameShare', 'loopDiffers', 'legatoNotes', 'slidesRestarted', 'error'];
function importRow(source, file, r) {
  return {
    source: source, file: file, format: r.format, size: r.size, offset: r.offset, imported: r.error ? false : r.imported,
    frames: r.frames, framesSame: r.framesSame, sameShare: r.frames ? pct(r.framesSame, r.frames) : '',
    loopDiffers: r.loopDiffers, legatoNotes: r.legatoNotes, slidesRestarted: r.slidesRestarted, error: r.error || r.importError || ''
  };
}

// ------------------------------------------------------------------ run

// Every .pt3, .stc, .sqt and .stp file under the folder, one level of
// subfolders deep, and every file of a folder named for SQT or STP (some are
// named otherwise: a tune with its player), sorted.
// -> [{ source: subfolder, file, kind, bytes }]
function sceneFiles(root) {
  const out = [];
  fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort().forEach((dir) => {
    const folderKind = /sqt$/i.test(dir) ? 'sqt' : /stp$/i.test(dir) ? 'stp' : null;
    fs.readdirSync(path.join(root, dir)).sort().forEach((f) => {
      const m = /\.(pt3|stc|sqt|stp)$/i.exec(f);
      const kind = folderKind || (m ? m[1].toLowerCase() : null);
      if (!kind || !fs.statSync(path.join(root, dir, f)).isFile()) return;
      out.push({ source: dir, file: f, kind: kind, bytes: new Uint8Array(fs.readFileSync(path.join(root, dir, f))) });
    });
  });
  return out;
}

// Every shipped song exported to PT3 as the export dialog asks, on both
// machines. -> { files: [{ source, file, bytes }], refused: [text] }
function ourExports() {
  const { load } = require('../tests/helpers/harness.js');
  ['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
    'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
    'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
  const { loadApp } = require('./app-loader.js');
  const App = loadApp(['formats', 'export']);
  const S = App.ui.startModel;
  const T = App.presets.starterTunes;
  const songs = [['demo', S.buildSong(App.presets.songs.demo)]]
    .concat(App.presets.songs.examples.map((d) => [d.id, S.buildSong(d)]))
    .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => ['starter ' + d.id, S.buildStarterTune(d)])));
  const files = [];
  const refused = [];
  songs.forEach(([id, song]) => ['ZX128', 'PENTAGON'].forEach((machine) => {
    const r = App.formats.exportPT3(App.core.loopCut(App.ui.exportModel.songFor(song, machine)));
    if (r.ok) files.push({ source: 'ours-' + machine, file: id + '.pt3', bytes: r.bytes });
    else refused.push(id + ' on ' + machine + ': ' + (r.reasons ? r.reasons.map((x) => x.id).join(', ') : r.error));
  }));
  return { files: files, refused: refused };
}

function main(argv) {
  const [sceneRoot, outDir] = argv;
  if (!sceneRoot || !outDir) {
    console.error('Usage: node scripts/format-audit.js <scene songs folder> <output folder>');
    process.exit(2);
  }
  const scan = (f) => (f.kind === 'stc' ? scanSTC(f.bytes) : f.kind === 'sqt' ? scanSQT(f.bytes) : f.kind === 'stp' ? scanSTP(f.bytes) : scanPT3(f.bytes));
  const scene = sceneFiles(sceneRoot).map((f) => ({ source: f.source, file: f.file, rec: scan(f) }));
  const ours = ourExports();
  const oursScanned = ours.files.map((f) => ({ source: f.source, file: f.file, rec: scanPT3(f.bytes) }));
  const good = (list, format) => list.filter((x) => x.rec.format === format && !x.rec.error).map((x) => x.rec);
  const unread = scene.concat(oursScanned).filter((x) => x.rec.error).map((x) => ({ file: x.source + '/' + x.file, error: x.rec.error }));
  const pt3Rows = featureTable('PT3', good(scene, 'PT3'), good(oursScanned, 'PT3'), true);
  const stcRows = featureTable('STC', good(scene, 'STC'), [], false);
  const sqtRows = zxFeatureTable('SQT', good(scene, 'SQT'), pt3Rows);
  const stpRows = zxFeatureTable('STP', good(scene, 'STP'), pt3Rows);
  const numbers = numberTable('PT3', good(scene, 'PT3'), good(oursScanned, 'PT3')).concat(numberTable('STC', good(scene, 'STC'), []))
    .concat(numberTable('SQT', good(scene, 'SQT'), []), numberTable('STP', good(scene, 'STP'), []));
  const zxScene = scene.filter((x) => x.rec.format === 'SQT' || x.rec.format === 'STP');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'numbers.tsv'), tsvOf(numbers, NUMBER_COLUMNS));
  fs.writeFileSync(path.join(outDir, 'features.tsv'), tsvOf(pt3Rows.concat(stcRows), COLUMNS));
  fs.writeFileSync(path.join(outDir, 'features-sqt-stp.tsv'), tsvOf(sqtRows.concat(stpRows), ZX_COLUMNS));
  fs.writeFileSync(path.join(outDir, 'imports-sqt-stp.tsv'), tsvOf(zxScene.map((x) => importRow(x.source, x.file, x.rec)), IMPORT_COLUMNS));
  fs.writeFileSync(path.join(outDir, 'songs.tsv'), tsvOf(scene.concat(oursScanned).map((x) => songRow(x.source, x.file, x.rec)), SONG_COLUMNS));
  let commit;
  try { commit = require('node:child_process').execSync('git rev-parse --short HEAD', { cwd: path.join(__dirname, '..') }).toString().trim(); } catch { commit = 'unknown'; }
  const page = pageOf({
    date: new Date().toISOString().slice(0, 10), commit: commit,
    pt3Count: good(scene, 'PT3').length, stcCount: good(scene, 'STC').length, unread: unread,
    oursCount: oursScanned.length, refused: ours.refused,
    pt3Never: neverWritten(pt3Rows, 12, 'sound'), pt3Forms: neverWritten(pt3Rows, 12, 'form'), pt3Values: neverWritten(pt3Rows, 12, 'value'),
    stcNever: neverWritten(stcRows, 8, 'sound'), pt3Rows: pt3Rows, stcRows: stcRows, numbers: numbers,
    zx: zxSummary(zxScene.map((x) => x.rec)), sqtRows: sqtRows, stpRows: stpRows, sqtNever: zxNeverWritten(sqtRows, 12), stpNever: zxNeverWritten(stpRows, 12)
  });
  fs.writeFileSync(path.join(outDir, 'format-audit.md'), page);
  console.log('PT3 ' + good(scene, 'PT3').length + ', STC ' + good(scene, 'STC').length + ', SQT ' + good(scene, 'SQT').length + ', STP ' + good(scene, 'STP').length + ' scene files; ' + oursScanned.length + ' of ours; ' + unread.length + ' unread. Written to ' + outDir);
}

// Each format's import, all its files together.
function zxSummary(records) {
  return ['SQT', 'STP'].map((format) => {
    const all = records.filter((r) => r.format === format);
    const ok = all.filter((r) => !r.error && r.imported);
    return {
      format: format, files: all.length, read: all.filter((r) => !r.error).length, imported: ok.length,
      exact: ok.filter((r) => r.frames > 0 && r.framesSame === r.frames).length,
      frames: ok.reduce((n, r) => n + r.frames, 0), same: ok.reduce((n, r) => n + r.framesSame, 0),
      offset: all.filter((r) => r.offset > 0).length, loopDiffers: ok.filter((r) => r.loopDiffers).length,
      unread: all.filter((r) => r.error || !r.imported).map((r) => r.error || r.importError)
    };
  });
}

module.exports = { scanPT3, scanSTC, scanSQT, scanSTP, zxFeatureTable, zxNeverWritten, zxSummary, SQT_FEATURES, STP_FEATURES, ZX_COLUMNS, featureTable, neverWritten, numberTable, verdictOf, tsvOf, songRow, pageOf, sceneFiles, PT3_FEATURES, STC_FEATURES, COLUMNS };
if (require.main === module) main(process.argv.slice(2));
