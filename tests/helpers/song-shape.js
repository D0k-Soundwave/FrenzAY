// SPDX-License-Identifier: GPL-3.0-or-later
// Checks that a song object has the shape set out in docs/02-architecture.md
// ("Data model"). It is written from that document, not from the app's own
// validator, so that fixture songs are checked independently of the code
// they will later be used to test.
'use strict';

const MACHINES = ['ZX128', 'PENTAGON', 'NEXT'];
const EFFECTS = {
  slide: ['delay', 'step'],
  portamento: ['delay', 'step'],
  samplePosition: ['line'],
  ornamentPosition: ['step'],
  onOff: ['on', 'off'],
  envelopeSlide: ['delay', 'step'],
  speed: ['frames'],
};
const CELL_KEYS = ['note', 'sample', 'ornament', 'volume', 'envelope', 'noise', 'effects', 'placedAt'];
const FRAME_KEYS = ['tone', 'noise', 'env', 'volume', 'pitch', 'noiseOffset', 'envOffset', 'volumeSlide',
  'pitchAccumulates', 'offsetAccumulates'];

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
// A song's channel addresses in order: 1A, 1B, 1C, then 2A ... for each further chip.
const addressesFor = (chips) => Array.from({ length: 3 * chips }, (_, n) => String(Math.floor(n / 3) + 1) + 'ABC'[n % 3]);

function checkSongShape(song) {
  const errors = [];
  const bad = (where, what) => errors.push(`${where}: ${what}`);
  if (!song || typeof song !== 'object') return ['not an object'];

  if (song.formatVersion !== 1) bad('formatVersion', 'must be 1');
  if (typeof song.title !== 'string') bad('title', 'must be text');
  if (typeof song.author !== 'string') bad('author', 'must be text');

  const t = song.target || {};
  if (!MACHINES.includes(t.machine)) bad('target.machine', 'unknown machine');
  if (![1, 3].includes(t.chips)) bad('target.chips', 'must be 1 or 3');
  if (!Array.isArray(t.chipType) || t.chipType.length !== t.chips || !t.chipType.every((c) => c === 'AY' || c === 'YM')) {
    bad('target.chipType', 'one AY or YM per chip');
  }
  if (!isInt(t.clock, 1, 1e8)) bad('target.clock', 'must be a whole number of Hz');
  if (!isInt(t.rate, 1, 1000)) bad('target.rate', 'must be a whole number');
  if (!['ABC', 'ACB', 'MONO'].includes(t.stereo)) bad('target.stereo', 'unknown stereo mode');
  if (t.stereoWidth !== undefined && !(typeof t.stereoWidth === 'number' && t.stereoWidth >= 0 && t.stereoWidth <= 1)) bad('target.stereoWidth', 'must be 0 to 1');

  if (!isInt(song.speed, 1, 255)) bad('speed', 'must be 1 to 255');
  const patterns = Array.isArray(song.patterns) ? song.patterns : [];
  const samples = Array.isArray(song.samples) ? song.samples : [];
  const ornaments = Array.isArray(song.ornaments) ? song.ornaments : [];
  if (patterns.length === 0) bad('patterns', 'at least one');
  if (!Array.isArray(song.positions) || song.positions.length === 0) bad('positions', 'at least one');
  else song.positions.forEach((p, i) => { if (!isInt(p, 0, patterns.length - 1)) bad(`positions[${i}]`, 'no such pattern'); });
  if (!isInt(song.loopPosition, 0, Math.max(0, (song.positions || []).length - 1))) bad('loopPosition', 'no such position');

  if (ornaments.length === 0 || JSON.stringify(ornaments[0] && ornaments[0].steps) !== '[0]' || ornaments[0].loop !== 0) {
    bad('ornaments[0]', 'must be the empty ornament: one step of 0, loop 0');
  }
  ornaments.forEach((o, i) => {
    const w = `ornaments[${i}]`;
    if (typeof o.name !== 'string') bad(w, 'needs a name');
    if (!Array.isArray(o.steps) || o.steps.length === 0 || !o.steps.every((s) => isInt(s, -96, 96))) bad(w, 'steps must be whole semitones');
    else if (!isInt(o.loop, 0, o.steps.length - 1)) bad(w, 'loop must point at a step');
  });

  samples.forEach((s, i) => {
    const w = `samples[${i}]`;
    if (typeof s.name !== 'string') bad(w, 'needs a name');
    // Held as stored (docs/04-file-formats.md, layout 23): its lanes and the editor it belongs to,
    // no lines; a table is five lanes (volume, switches, pitch, noise, buzz) of one length and loop.
    if (s.labels !== undefined) {
      if (s.frames !== undefined || s.loop !== undefined) bad(w, 'a stored instrument holds lanes, not lines');
      if (!s.labels || !['table', 'lanes'].includes(s.labels.editor)) { bad(w, 'labels.editor must be table or lanes'); return; }
      if (!s.lanes || typeof s.lanes !== 'object') { bad(w, 'needs its lanes'); return; }
      if (s.labels.editor !== 'table') return;
      const five = ['volume', 'switches', 'pitch', 'noise', 'buzz'].map((k) => s.lanes[k]);
      if (five.some((l) => !l || !Array.isArray(l.steps) || l.steps.length === 0)) { bad(w, 'a table holds five lanes'); return; }
      if (five.some((l) => l.steps.length !== five[0].steps.length || l.loop !== five[0].loop)) bad(w, 'a table\'s lanes share one length and loop');
      if (!isInt(five[0].loop, 0, five[0].steps.length - 1)) bad(w, 'loop must point at a step');
      s.lanes.volume.steps.forEach((v, vi) => {
        const lv = typeof v === 'number' ? v : v && v.level;
        if (!isInt(lv, 0, 15)) bad(`${w}.lanes.volume.steps[${vi}]`, 'volume must be 0 to 15');
      });
      return;
    }
    if (!Array.isArray(s.frames) || s.frames.length === 0) { bad(w, 'needs at least one frame'); return; }
    if (!isInt(s.loop, 0, s.frames.length - 1)) bad(w, 'loop must point at a frame');
    s.frames.forEach((f, fi) => {
      const fw = `${w}.frames[${fi}]`;
      for (const k of Object.keys(f)) if (!FRAME_KEYS.includes(k)) bad(fw, `unknown field ${k}`);
      for (const k of ['tone', 'noise', 'env']) if (typeof f[k] !== 'boolean') bad(fw, `${k} must be true or false`);
      if (!isInt(f.volume, 0, 15)) bad(fw, 'volume must be 0 to 15');
      if (!isInt(f.pitch, -32768, 32767)) bad(fw, 'pitch must be a whole number');
      if (!isInt(f.noiseOffset, -16, 15)) bad(fw, 'noiseOffset must be -16 to 15');
      if (f.envOffset !== undefined && !isInt(f.envOffset, -16, 15)) bad(fw, 'envOffset must be -16 to 15');
      if (![-1, 0, 1].includes(f.volumeSlide)) bad(fw, 'volumeSlide must be -1, 0 or 1');
    });
  });

  patterns.forEach((p, pi) => {
    const w = `patterns[${pi}]`;
    if (!isInt(p.rows, 1, 256)) { bad(w, 'rows must be 1 to 256'); return; }
    // The cells by address (FMT-030): exactly 1A, 1B, 1C (and 2A ... for more chips), in that order.
    const want = addressesFor(t.chips || 1);
    if (!p.channels || typeof p.channels !== 'object' || Array.isArray(p.channels) || Object.keys(p.channels).join() !== want.join()) { bad(w, 'three channels per chip, named ' + want.join(', ')); return; }
    want.map((a) => p.channels[a]).forEach((ch, ci) => {
      if (!Array.isArray(ch) || ch.length !== p.rows) { bad(`${w}.channels.${want[ci]}`, 'one entry per row'); return; }
      ch.forEach((cell, ri) => {
        if (cell === null) return;
        const cw = `${w}.channels.${want[ci]}[${ri}]`;
        if (typeof cell !== 'object') { bad(cw, 'must be null or a cell'); return; }
        const keys = Object.keys(cell);
        if (keys.length === 0) bad(cw, 'an empty row is null, not {}');
        for (const k of keys) if (!CELL_KEYS.includes(k)) bad(cw, `unknown field ${k}`);
        if (cell.note !== undefined && cell.note !== 'off' && !isInt(cell.note, 21, 119)) bad(cw, 'note must be a MIDI number 21 to 119, or "off"');
        if (cell.sample !== undefined && !isInt(cell.sample, 0, samples.length - 1)) bad(cw, 'no such sample');
        if (cell.ornament !== undefined && !isInt(cell.ornament, 0, ornaments.length - 1)) bad(cw, 'no such ornament');
        if (cell.volume !== undefined && !isInt(cell.volume, 1, 15)) bad(cw, 'volume must be 1 to 15');
        if (cell.noise !== undefined && !isInt(cell.noise, 0, 31)) bad(cw, 'noise must be 0 to 31');
        if (cell.envelope !== undefined && cell.envelope !== 'off') {
          const e = cell.envelope || {};
          if (!isInt(e.shape, 1, 14) || !isInt(e.period, 0, 65535)) bad(cw, 'envelope needs shape 1 to 14 and period 0 to 65535, or "off"');
        }
        if (cell.effects !== undefined) {
          if (!Array.isArray(cell.effects) || cell.effects.length === 0) bad(cw, 'effects must be a non-empty list');
          else cell.effects.forEach((fx) => {
            const fields = EFFECTS[fx && fx.type];
            if (!fields) { bad(cw, `unknown effect ${fx && fx.type}`); return; }
            for (const f of fields) if (!Number.isInteger(fx[f])) bad(cw, `effect ${fx.type} needs a whole number ${f}`);
            for (const k of Object.keys(fx)) if (k !== 'type' && !fields.includes(k)) bad(cw, `effect ${fx.type}: unknown field ${k}`);
          });
        }
      });
    });
  });

  return errors;
}

// Every non-empty cell of a song, with where it is.
function* cells(song) {
  for (const [pi, p] of song.patterns.entries()) {
    for (const [ci, ch] of Object.values(p.channels).entries()) {
      for (const [ri, cell] of ch.entries()) if (cell) yield { pattern: pi, channel: ci, row: ri, cell };
    }
  }
}

module.exports = { checkSongShape, cells, EFFECT_TYPES: Object.keys(EFFECTS) };
